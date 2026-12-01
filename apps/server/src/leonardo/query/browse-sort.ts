import { sql, SqlBool } from 'kysely';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
} from '../errors';
import { PropertyDefinition } from '../properties/property.types';

export type QuerySort = { key?: string; dir?: 'asc' | 'desc' };

export type BrowseOrder =
  | { kind: 'column'; column: 'updatedAt' | 'title' | 'createdAt'; dir: 'asc' | 'desc' }
  | { kind: 'property'; key: string; cast: 'date' | 'text'; dir: 'asc' | 'desc' };

const COLUMNS = new Set(['updatedAt', 'title', 'createdAt']);
const KEY_RE = /^[A-Za-z][A-Za-z0-9]*$/;

export function resolveBrowseSort(
  sort: QuerySort | undefined,
  definitions: PropertyDefinition[],
): BrowseOrder {
  const dir = sort?.dir === 'asc' ? 'asc' : 'desc';
  const key = sort?.key || 'updatedAt';
  if (COLUMNS.has(key)) {
    return { kind: 'column', column: key as 'updatedAt' | 'title' | 'createdAt', dir };
  }
  if (!KEY_RE.test(key)) {
    throw leonardoBadRequest(
      LeonardoErrorCode.INVALID_FILTER_VALUE,
      'Sort key must be updatedAt, title, createdAt, or a declared property',
      { key },
    );
  }
  const def = definitions.find((d) => d.key === key);
  if (!def || (def.type !== 'text' && def.type !== 'date' && def.type !== 'bool')) {
    throw leonardoBadRequest(
      LeonardoErrorCode.FILTER_TYPE_MISMATCH,
      'Only text, date, and bool properties can be sorted',
      { key },
    );
  }
  return {
    kind: 'property',
    key,
    cast: def.type === 'date' ? 'date' : 'text',
    dir,
  };
}

/** SQL fragment for a property sort. The key is a bound parameter, not an identifier. */
export function propertySortExpr(order: Extract<BrowseOrder, { kind: 'property' }>) {
  if (order.cast === 'date') {
    return sql<SqlBool>`(pages.properties->>${order.key})::date`;
  }
  return sql<SqlBool>`pages.properties->>${order.key}`;
}
