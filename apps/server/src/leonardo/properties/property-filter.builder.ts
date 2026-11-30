import { Expression, SqlBool, sql } from 'kysely';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
} from '../errors';
import { PropertyDefinition, PropertyType } from './property.types';
import { PropertyFilter } from './property-filter.types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validate filters against workspace property definitions and return
 * Kysely boolean expressions to AND into a pages query.
 */
export function buildPropertyFilterExpressions(
  filters: PropertyFilter[] | undefined,
  definitions: PropertyDefinition[],
): Expression<SqlBool>[] {
  if (!filters?.length) return [];
  const declared = new Map(definitions.map((d) => [d.key, d]));
  const out: Expression<SqlBool>[] = [];

  for (const filter of filters) {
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
    out.push(buildOne(filter, def));
  }
  return out;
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
      assertOps(type, ['text[]', 'page[]'], filter.op);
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
