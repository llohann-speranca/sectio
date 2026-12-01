export const PROPERTY_TYPES = [
  'text',
  'text[]',
  'date',
  'page',
  'page[]',
  'url',
  'url[]',
  'bool',
  'ref',
  'ref[]',
  'id',
] as const;

export type PropertyType = (typeof PROPERTY_TYPES)[number];

export type PropertyDefinition = {
  id: string;
  workspaceId: string;
  key: string;
  label: string;
  type: PropertyType;
  required: boolean;
  sortOrder: number;
  /** Closed value list for text / text[] keys. Null means free text. */
  options?: string[] | null;
};

export type PageProperties = Record<string, unknown>;

export function isPropertyType(value: unknown): value is PropertyType {
  return (
    typeof value === 'string' &&
    (PROPERTY_TYPES as readonly string[]).includes(value)
  );
}
