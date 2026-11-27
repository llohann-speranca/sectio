export const PROPERTY_TYPES = [
  'text',
  'text[]',
  'date',
  'page',
  'page[]',
  'url',
  'bool',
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
};

export type PageProperties = Record<string, unknown>;

export function isPropertyType(value: unknown): value is PropertyType {
  return typeof value === 'string' && (PROPERTY_TYPES as readonly string[]).includes(value);
}
