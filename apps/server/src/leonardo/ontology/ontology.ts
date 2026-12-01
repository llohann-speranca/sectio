// Sectio ontology helpers: kindOf, cardinality, catalog for property definitions.
import {
  loadSectioSchema,
  SchemaCardinality,
  SchemaRelation,
  SchemaRelationKind,
  sprint1Relations,
  typeNames,
} from './schema-loader';
import { PropertyType } from '../properties/property.types';

export type QueryKind = 'page' | 'decision' | 'log';

const MONDAY_ITEM_RE =
  /^https:\/\/[A-Za-z0-9.-]+\.monday\.com\/boards\/\d+\/pulses\/\d+/;

/** Derive query kind from Sectio type using schema query_kinds. */
export function kindOf(type: string): QueryKind {
  const schema = loadSectioSchema();
  if (schema.queryKinds.decision.includes(type)) return 'decision';
  if (schema.queryKinds.log.includes(type)) return 'log';
  return 'page';
}

export function isKnownType(type: string): boolean {
  return typeNames().includes(type);
}

export function isMondayItemUrl(value: string): boolean {
  return MONDAY_ITEM_RE.test(value.trim());
}

export function cardinalityMax(c: SchemaCardinality): number {
  switch (c) {
    case '1':
    case '0..1':
      return 1;
    case '2..many':
      return Number.POSITIVE_INFINITY;
    case 'many':
    case '0..many':
      return Number.POSITIVE_INFINITY;
    default:
      return Number.POSITIVE_INFINITY;
  }
}

export function cardinalityMin(c: SchemaCardinality): number {
  switch (c) {
    case '1':
      return 1;
    case '2..many':
      return 2;
    case '0..1':
    case '0..many':
    case 'many':
      return 0;
    default:
      return 0;
  }
}

/** Map schema relation kind → Leonardo property type. */
export function propertyTypeFor(rel: SchemaRelation): PropertyType {
  switch (rel.kind) {
    case 'date':
      return 'date';
    case 'url':
      return rel.cardinality === '1' || rel.cardinality === '0..1'
        ? 'url'
        : 'url[]';
    case 'enum':
      return 'text';
    case 'object':
    case 'ref':
      return rel.cardinality === '1' || rel.cardinality === '0..1'
        ? 'ref'
        : 'ref[]';
    case 'list':
      // sources / asserts / between — free text lists for Sprint 1
      return 'text[]';
    case 'literal':
    default:
      if (rel.key === 'id') return 'id';
      if (rel.key === 'altLabel') return 'text[]';
      return 'text';
  }
}

export function labelFor(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());
}

export type OntologyDefinitionSeed = {
  key: string;
  label: string;
  type: PropertyType;
  required: boolean;
  sortOrder: number;
  options: string[] | null;
};

/** Build property-definition seeds from Sprint-1 schema relations. */
export function ontologyDefinitionSeeds(): OntologyDefinitionSeed[] {
  const rels = sprint1Relations();
  return rels.map((rel, i) => ({
    key: rel.key,
    label: labelFor(rel.key),
    type: propertyTypeFor(rel),
    required: cardinalityMin(rel.cardinality) >= 1,
    sortOrder: i,
    options: rel.kind === 'enum' && rel.values ? [...rel.values] : null,
  }));
}

/** Keys retired by the Sectio cutover (no longer declared). */
export const RETIRED_KEYS = ['hub', 'repo', 'date', 'kind'] as const;

export function schemaRelationKind(key: string): SchemaRelationKind | undefined {
  return sprint1Relations().find((r) => r.key === key)?.kind;
}
