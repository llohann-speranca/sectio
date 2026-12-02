export type PropertyFilter =
  | { key: string; op: 'eq' | 'neq'; value: string | boolean }
  | { key: string; op: 'in'; value: string[] }
  | { key: string; op: 'contains'; value: string }
  | { key: string; op: 'between'; value: { from?: string; to?: string } }
  | { key: string; op: 'exists' | 'missing' };

/** A list of clauses is AND. `any` is OR. `not` is NOT (AND of the leaves). */
export type PropertyClause =
  | PropertyFilter
  | { any: PropertyFilter[] }
  | { not: PropertyFilter[] };
