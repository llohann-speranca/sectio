import { Expression, SqlBool, sql } from 'kysely';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
} from '../errors';
import { PropertyDefinition, PropertyType } from './property.types';
import { PropertyClause, PropertyFilter } from './property-filter.types';
import { loadSectioSchema } from '../ontology/schema-loader';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Virtual filter keys — derived, never stored on the page. */
const VIRTUAL_KEYS = new Set(['kind', 'refKind']);

const MAX_CLAUSES = 20;

function isAnyGroup(clause: PropertyClause): clause is { any: PropertyFilter[] } {
  return 'any' in clause;
}

function isNotGroup(clause: PropertyClause): clause is { not: PropertyFilter[] } {
  return 'not' in clause;
}

function combine(
  op: 'and' | 'or',
  parts: Expression<SqlBool>[],
): Expression<SqlBool> {
  if (parts.length === 1) return parts[0];
  const glue = op === 'and' ? sql` AND ` : sql` OR `;
  return sql<SqlBool>`(${sql.join(parts, glue)})`;
}

/**
 * Validate filters against workspace property definitions and return
 * Kysely boolean expressions to AND into a pages query.
 * A clause may be one filter, `{ any: [...] }` (OR), or `{ not: [...] }`.
 */
export function buildPropertyFilterExpressions(
  filters: PropertyClause[] | undefined,
  definitions: PropertyDefinition[],
): Expression<SqlBool>[] {
  if (!filters?.length) return [];
  if (filters.length > MAX_CLAUSES) {
    throw leonardoBadRequest(
      LeonardoErrorCode.INVALID_FILTER_VALUE,
      `At most ${MAX_CLAUSES} filter clauses`,
      { count: filters.length },
    );
  }
  const declared = new Map(definitions.map((d) => [d.key, d]));
  const out: Expression<SqlBool>[] = [];

  const leaf = (filter: PropertyFilter): Expression<SqlBool> => {
    if (VIRTUAL_KEYS.has(filter.key)) return buildVirtual(filter);
    const def = declared.get(filter.key);
    if (!def) {
      throw leonardoBadRequest(
        LeonardoErrorCode.UNDECLARED_KEY,
        'One or more filter keys are not declared for this workspace',
        {
          key: filter.key,
          declared: definitions.map((d) => d.key),
        },
      );
    }
    return buildOne(filter, def);
  };

  const group = (items: PropertyFilter[], op: 'and' | 'or') => {
    if (!Array.isArray(items) || items.length === 0 || items.length > MAX_CLAUSES) {
      throw leonardoBadRequest(
        LeonardoErrorCode.INVALID_FILTER_VALUE,
        'A filter group needs between 1 and 20 filters',
        { count: Array.isArray(items) ? items.length : 0 },
      );
    }
    for (const item of items) {
      if (!item || typeof item !== 'object' || !('key' in item)) {
        throw leonardoBadRequest(
          LeonardoErrorCode.INVALID_FILTER_VALUE,
          'A filter group contains only single filters',
          {},
        );
      }
    }
    return combine(op, items.map(leaf));
  };

  for (const clause of filters) {
    if (isAnyGroup(clause)) {
      out.push(group(clause.any, 'or'));
      continue;
    }
    if (isNotGroup(clause)) {
      const inner = group(clause.not, 'and');
      out.push(sql<SqlBool>`NOT (${inner})`);
      continue;
    }
    out.push(leaf(clause));
  }
  return out;
}

function filterValue(filter: PropertyFilter): unknown {
  return 'value' in filter ? filter.value : undefined;
}

function buildVirtual(filter: PropertyFilter): Expression<SqlBool> {
  if (filter.key === 'kind') {
    const schema = loadSectioSchema();
    const wanted = String(filterValue(filter) ?? '');
    let types: string[] = [];
    if (wanted === 'decision') types = [...schema.queryKinds.decision];
    else if (wanted === 'log') types = [...schema.queryKinds.log];
    else if (wanted === 'page') {
      types = schema.types
        .filter((t) => (t.kind ?? 'page') === 'page')
        .map((t) => t.name);
    } else {
      throw leonardoBadRequest(
        LeonardoErrorCode.INVALID_FILTER_VALUE,
        'kind filter must be page, decision, or log',
        { value: wanted },
      );
    }
    if (filter.op === 'eq' || filter.op === 'in') {
      return sql<SqlBool>`pages.properties->>'type' = ANY(${types}::text[])`;
    }
    throw leonardoBadRequest(
      LeonardoErrorCode.FILTER_TYPE_MISMATCH,
      `Operator "${filter.op}" is not valid for virtual key "kind"`,
      { op: filter.op },
    );
  }
  if (filter.key === 'refKind') {
    const wanted = String(filterValue(filter) ?? '');
    // Derived from externalRefs entries. Approximate with URL / form prefixes.
    const patterns: Record<string, string> = {
      monday: 'monday.com/boards/',
      'github-repo': 'github.com/',
      'github-skill': 'SKILL.md',
      box: 'box · ',
      chat: 'chat · ',
    };
    const needle = patterns[wanted];
    if (!needle && wanted !== 'other') {
      throw leonardoBadRequest(
        LeonardoErrorCode.INVALID_FILTER_VALUE,
        'refKind must be monday, github-repo, github-skill, box, chat, or other',
        { value: wanted },
      );
    }
    if (wanted === 'other') {
      return sql<SqlBool>`EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(COALESCE(pages.properties->'externalRefs', '[]'::jsonb)) AS elem(v)
        WHERE elem.v NOT ILIKE '%monday.com/boards/%'
          AND elem.v NOT ILIKE '%github.com/%'
          AND elem.v NOT ILIKE 'box · %'
          AND elem.v NOT ILIKE 'chat · %'
      )`;
    }
    return sql<SqlBool>`EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(COALESCE(pages.properties->'externalRefs', '[]'::jsonb)) AS elem(v)
      WHERE elem.v ILIKE ${'%' + needle + '%'}
    )`;
  }
  throw leonardoBadRequest(
    LeonardoErrorCode.UNDECLARED_KEY,
    `Unknown virtual filter key "${filter.key}"`,
    { key: filter.key },
  );
}

function buildOne(
  filter: PropertyFilter,
  def: PropertyDefinition,
): Expression<SqlBool> {
  const key = def.key;
  const type = def.type;

  switch (filter.op) {
    case 'exists':
      return sql<SqlBool>`(pages.properties ? ${key})`;
    case 'missing':
      return sql<SqlBool>`NOT (pages.properties ? ${key})`;
    case 'eq':
      assertOps(type, ['text', 'bool', 'url', 'page', 'date'], filter.op);
      if (type === 'bool') {
        const b = coerceBool(filter.value, key);
        return sql<SqlBool>`(pages.properties->>${key})::boolean = ${b}`;
      }
      return sql<SqlBool>`pages.properties->>${key} = ${String(filter.value)}`;
    case 'neq':
      assertOps(type, ['text', 'bool', 'url', 'page', 'date'], filter.op);
      if (type === 'bool') {
        const b = coerceBool(filter.value, key);
        return sql<SqlBool>`(pages.properties->>${key})::boolean IS DISTINCT FROM ${b}`;
      }
      return sql<SqlBool>`pages.properties->>${key} IS DISTINCT FROM ${String(filter.value)}`;
    case 'in': {
      assertOps(type, ['text', 'page', 'text[]'], filter.op);
      if (!Array.isArray(filter.value) || filter.value.length === 0) {
        throw leonardoBadRequest(
          LeonardoErrorCode.INVALID_FILTER_VALUE,
          `Filter "in" on "${key}" needs a non-empty array`,
          { key },
        );
      }
      if (type === 'text[]') {
        // any overlap between page array and filter values
        return sql<SqlBool>`EXISTS (
          SELECT 1 FROM jsonb_array_elements_text(COALESCE(pages.properties->${key}, '[]'::jsonb)) AS elem(v)
          WHERE elem.v = ANY(${filter.value}::text[])
        )`;
      }
      return sql<SqlBool>`pages.properties->>${key} = ANY(${filter.value}::text[])`;
    }
    case 'contains':
      assertOps(type, ['text[]', 'page[]', 'ref[]'], filter.op);
      return sql<SqlBool>`(pages.properties->${key}) ? ${String(filter.value)}`;
    case 'between': {
      assertOps(type, ['date'], filter.op);
      const from = filter.value?.from;
      const to = filter.value?.to;
      if (!from && !to) {
        throw leonardoBadRequest(
          LeonardoErrorCode.INVALID_FILTER_VALUE,
          `Filter "between" on "${key}" needs from and/or to`,
          { key },
        );
      }
      if (from && !DATE_RE.test(from)) {
        throw leonardoBadRequest(
          LeonardoErrorCode.INVALID_FILTER_VALUE,
          `Filter "between.from" must be YYYY-MM-DD`,
          { key, from },
        );
      }
      if (to && !DATE_RE.test(to)) {
        throw leonardoBadRequest(
          LeonardoErrorCode.INVALID_FILTER_VALUE,
          `Filter "between.to" must be YYYY-MM-DD`,
          { key, to },
        );
      }
      if (from && to) {
        return sql<SqlBool>`(pages.properties->>${key})::date BETWEEN ${from}::date AND ${to}::date`;
      }
      if (from) {
        return sql<SqlBool>`(pages.properties->>${key})::date >= ${from}::date`;
      }
      return sql<SqlBool>`(pages.properties->>${key})::date <= ${to!}::date`;
    }
    default:
      throw leonardoBadRequest(
        LeonardoErrorCode.INVALID_FILTER_VALUE,
        `Unknown filter operator`,
        { op: (filter as any).op },
      );
  }
}

function assertOps(
  type: PropertyType,
  allowed: PropertyType[],
  op: string,
) {
  if (!allowed.includes(type)) {
    throw leonardoBadRequest(
      LeonardoErrorCode.FILTER_TYPE_MISMATCH,
      `Operator "${op}" is not valid for property type "${type}"`,
      { type, op, allowed },
    );
  }
}

function coerceBool(value: string | boolean, key: string): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw leonardoBadRequest(
    LeonardoErrorCode.INVALID_FILTER_VALUE,
    `Filter value for "${key}" must be boolean`,
    { key, value },
  );
}
