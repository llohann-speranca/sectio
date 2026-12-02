// Everyday answers are ordinary own pages. Kind is derived from the class.
import { Expression, SqlBool, sql } from 'kysely';
import { loadSectioSchema, SectioSchema } from '../ontology/schema-loader';
import { LeonardoErrorCode, leonardoBadRequest } from '../errors';

export const QUERY_KINDS = ['page', 'decision', 'log'] as const;
export const QUERY_SCOPES = ['own', 'learned'] as const;

export type QueryKindName = (typeof QUERY_KINDS)[number];
export type QueryScopeName = (typeof QUERY_SCOPES)[number];

type Clause = { key?: string; any?: { key?: string }[]; not?: { key?: string }[] };

export function typeNamesForKind(
  kind: QueryKindName,
  schema: SectioSchema = loadSectioSchema(),
): string[] {
  const names = new Set<string>();
  for (const type of schema.types) {
    if ((type.kind ?? 'page') === kind) names.add(type.name);
  }
  for (const [from, to] of Object.entries(schema.legacyTypes)) {
    const target = schema.types.find((type) => type.name === to);
    if ((target?.kind ?? 'page') === kind) names.add(from);
  }
  return [...names];
}

export function derivedKind(
  type: string | null | undefined,
  schema: SectioSchema = loadSectioSchema(),
): QueryKindName {
  const value = (type ?? '').trim();
  if (!value) return 'page';
  if (typeNamesForKind('decision', schema).includes(value)) return 'decision';
  if (typeNamesForKind('log', schema).includes(value)) return 'log';
  return 'page';
}

export function normalizeKinds(kinds?: string[] | null): QueryKindName[] {
  if (kinds == null) return ['page'];
  const out: QueryKindName[] = [];
  for (const kind of kinds) {
    if (!QUERY_KINDS.includes(kind as QueryKindName)) {
      throw leonardoBadRequest(
        LeonardoErrorCode.INVALID_FILTER_VALUE,
        'kinds must be page, decision, or log',
        { value: kind },
      );
    }
    if (!out.includes(kind as QueryKindName)) out.push(kind as QueryKindName);
  }
  return out;
}

export function normalizeScopes(scopes?: string[] | null): QueryScopeName[] {
  if (scopes == null) return ['own'];
  const out: QueryScopeName[] = [];
  for (const scope of scopes) {
    if (!QUERY_SCOPES.includes(scope as QueryScopeName)) {
      throw leonardoBadRequest(
        LeonardoErrorCode.INVALID_FILTER_VALUE,
        'scopes must be own or learned',
        { value: scope },
      );
    }
    if (!out.includes(scope as QueryScopeName)) out.push(scope as QueryScopeName);
  }
  return out;
}

export function clausesMention(filters: Clause[] | undefined, key: string): boolean {
  if (!filters) return false;
  for (const clause of filters) {
    if (!clause || typeof clause !== 'object') continue;
    if (clause.key === key) return true;
    if (clause.any?.some((leaf) => leaf?.key === key)) return true;
    if (clause.not?.some((leaf) => leaf?.key === key)) return true;
  }
  return false;
}

export function matchesKind(
  type: string | null | undefined,
  kinds: QueryKindName[],
  schema?: SectioSchema,
): boolean {
  if (kinds.length === 0) return false;
  return kinds.includes(derivedKind(type, schema));
}

export function matchesScope(
  scope: string | null | undefined,
  scopes: QueryScopeName[],
): boolean {
  if (scopes.length === 0) return false;
  const learned = (scope ?? '').trim() === 'learned';
  return learned ? scopes.includes('learned') : scopes.includes('own');
}

export function kindSql(
  kinds?: string[] | null,
  filters?: Clause[],
): Expression<SqlBool> {
  if (kinds == null && clausesMention(filters, 'kind')) return sql<SqlBool>`true`;
  return kindListSql(normalizeKinds(kinds));
}

export function scopeSql(
  scopes?: string[] | null,
  filters?: Clause[],
): Expression<SqlBool> {
  if (scopes == null && clausesMention(filters, 'scope')) return sql<SqlBool>`true`;
  return scopeListSql(normalizeScopes(scopes));
}

export function kindListSql(kinds: QueryKindName[]): Expression<SqlBool> {
  if (kinds.length === 0) return sql<SqlBool>`false`;
  if (kinds.length === QUERY_KINDS.length) return sql<SqlBool>`true`;
  const schema = loadSectioSchema();
  if (kinds.includes('page')) {
    const hidden = QUERY_KINDS.filter((kind) => !kinds.includes(kind)).flatMap((kind) =>
      typeNamesForKind(kind, schema),
    );
    if (hidden.length === 0) return sql<SqlBool>`true`;
    return sql<SqlBool>`coalesce(pages.properties->>'type', '') <> ALL(${hidden}::text[])`;
  }
  const include = kinds.flatMap((kind) => typeNamesForKind(kind, schema));
  return sql<SqlBool>`pages.properties->>'type' = ANY(${include}::text[])`;
}

export function scopeListSql(scopes: QueryScopeName[]): Expression<SqlBool> {
  if (scopes.length === 0) return sql<SqlBool>`false`;
  const own = scopes.includes('own');
  const learned = scopes.includes('learned');
  if (own && learned) return sql<SqlBool>`true`;
  if (learned) return sql<SqlBool>`pages.properties->>'scope' = 'learned'`;
  return sql<SqlBool>`coalesce(pages.properties->>'scope', '') <> 'learned'`;
}
