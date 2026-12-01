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

export type RefKind =
  | 'monday'
  | 'github-repo'
  | 'github-skill'
  | 'box'
  | 'chat'
  | 'other';

/** Map a retired class name onto the v4 class. Unknown names pass through. */
export function canonicalType(type: string): string {
  const schema = loadSectioSchema();
  return schema.legacyTypes[type] ?? type;
}

export function typeDef(type: string) {
  const name = canonicalType(type);
  return loadSectioSchema().types.find((t) => t.name === name);
}

/** Derive query kind from the class. Legacy names resolve first. */
export function kindOf(type: string): QueryKind {
  const def = typeDef(type);
  if (def?.kind === 'decision' || def?.kind === 'log' || def?.kind === 'page') {
    return def.kind;
  }
  const schema = loadSectioSchema();
  const name = canonicalType(type);
  if (
    schema.queryKinds.decision.includes(type) ||
    schema.queryKinds.decision.includes(name)
  ) {
    return 'decision';
  }
  if (
    schema.queryKinds.log.includes(type) ||
    schema.queryKinds.log.includes(name)
  ) {
    return 'log';
  }
  return 'page';
}

export function isKnownType(type: string): boolean {
  return typeNames().includes(canonicalType(type));
}

export function ownerRequired(type: string): boolean {
  return typeDef(type)?.ownerRequired === true;
}

export function isRootClass(type: string): boolean {
  return typeDef(type)?.root === true;
}

const BOX_REF_RE = /^box · /;
const CHAT_REF_RE = /^chat · /;
const GITHUB_REF_RE = /^https?:\/\/([^/]*\.)?github\.com\//i;

/** Derived kind of one externalRefs entry. Never stored. */
export function refKindOf(value: string): RefKind {
  const s = value.trim();
  if (BOX_REF_RE.test(s)) return 'box';
  if (CHAT_REF_RE.test(s)) return 'chat';
  if (isMondayItemUrl(s)) return 'monday';
  if (GITHUB_REF_RE.test(s)) {
    const path = s.split('?')[0].replace(/\/$/, '');
    if (path.endsWith('/SKILL.md')) return 'github-skill';
    return 'github-repo';
  }
  return 'other';
}

export function looksLikeMondayUrl(value: string): boolean {
  return /monday\.com\/boards\//i.test(value);
}

/** Keys a Task must not carry. Status and dates live in Monday. */
export const TASK_REFUSED_KEYS = [
  'status',
  'date',
  'actualStartDate',
  'actualEndDate',
] as const;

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
  const rel = loadSectioSchema().relations.find((r) => r.key === key);
  if (rel?.label) return rel.label;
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
  const typeOptions = classOptions();
  return rels.map((rel, i) => ({
    key: rel.key,
    label: labelFor(rel.key),
    type: propertyTypeFor(rel),
    required: cardinalityMin(rel.cardinality) >= 1,
    sortOrder: i,
    options:
      rel.key === 'type'
        ? typeOptions
        : rel.kind === 'enum' && rel.values
          ? [...rel.values]
          : null,
  }));
}

/** Keys retired by the Sectio / v4 cutover (no longer declared). */
export const RETIRED_KEYS = [
  'hub',
  'repo',
  'date',
  'kind',
  'sources',
  'mondayItem',
  'scope',
  'conformsTo',
] as const;

/** Glossary page stable id (seeded on deploy). */
export const ONTOLOGY_GLOSSARY_ID = 'reference:ontology-glossary';

export function classOptions(): string[] {
  return typeNames();
}

export function classOptionLabels(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of loadSectioSchema().types) {
    out[t.name] = t.label ?? t.name;
  }
  return out;
}

export function schemaRelationKind(key: string): SchemaRelationKind | undefined {
  return sprint1Relations().find((r) => r.key === key)?.kind;
}
