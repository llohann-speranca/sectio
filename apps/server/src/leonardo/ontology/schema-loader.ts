// Load the vendored Sectio schema into typed catalogues.
import { readFileSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import { parse as parseYaml } from 'yaml';

export type SchemaCardinality = '1' | 'many' | '0..1' | '0..many' | '2..many';

export type SchemaRelationKind =
  | 'literal'
  | 'object'
  | 'ref'
  | 'date'
  | 'enum'
  | 'list'
  | 'url';

export type SchemaRelation = {
  key: string;
  vocab: string;
  kind: SchemaRelationKind;
  cardinality: SchemaCardinality;
  target?: 'any' | string[];
  values?: string[];
  note?: string;
  label?: string;
  inverseOf?: string;
  super?: string;
};

export type SchemaQueryKind = 'page' | 'decision' | 'log';

export type SchemaType = {
  name: string;
  label?: string;
  idPrefix?: string;
  kind?: SchemaQueryKind;
  pickWhen?: string;
  root?: boolean;
  ownerRequired?: boolean;
  super?: string;
  note?: string;
};

export type SectioSchema = {
  version: number;
  types: SchemaType[];
  relations: SchemaRelation[];
  /** Old class name → current class name. Rewritten on write, never stored. */
  legacyTypes: Record<string, string>;
  writeParameters: string[];
  queryKinds: {
    page: true | string;
    decision: string[];
    log: string[];
  };
  queryScopes: string[];
};

const SPRINT1_KEYS = new Set([
  'id',
  'type',
  'title',
  'altLabel',
  'isPartOf',
  'isAbout',
  'scope',
  'owner',
  'email',
  'actualStartDate',
  'actualEndDate',
  'decidedOn',
  'supersedes',
  'supersededBy',
  'externalRefs',
  'contradicts',
  'between',
  'detectedBy',
  'resolvedOn',
  'resolvedBy',
]);

/** Still deferred. Keyed comparison of asserts is a later step. */
const DEFERRED_KEYS = new Set(['asserts']);

let cached: SectioSchema | null = null;
/** File that produced `cached`. Null when the cache came from a raw string. */
let cachedPath: string | null = null;

export function schemaPath(): string {
  // Prepend only. The Leonardo candidate order stays so a fork override
  // cannot hide a newer vendored schema when the override file is missing.
  const override = process.env.SECTIO_SCHEMA_PATH?.trim();
  const candidates = [
    ...(override ? [override] : []),
    join(__dirname, 'schema.yaml'),
    join(process.cwd(), 'docs/leonardo/schema.yaml'),
    join(process.cwd(), '../../docs/leonardo/schema.yaml'),
    join(__dirname, '../../../../../docs/leonardo/schema.yaml'),
  ];
  for (const p of candidates) {
    try {
      readFileSync(p);
      return p;
    } catch {
      /* try next */
    }
  }
  return candidates[0];
}

/** Repo-relative label for whichever file `schemaPath` actually loaded. */
export function schemaSourceLabel(): string {
  return displaySchemaPath(cachedPath ?? schemaPath());
}

function displaySchemaPath(resolved: string): string {
  const normalized = resolved.replace(/\\/g, '/');
  const docsAt = normalized.lastIndexOf('/docs/');
  if (docsAt >= 0) return normalized.slice(docsAt + 1);
  if (normalized.startsWith('docs/')) return normalized;
  if (isAbsolute(resolved)) {
    const rel = relative(process.cwd(), resolved).replace(/\\/g, '/');
    if (rel && !rel.startsWith('..')) return rel;
  }
  return normalized;
}

export function loadSectioSchema(raw?: string, opts?: { cache?: boolean }): SectioSchema {
  if (!raw && cached) return cached;
  const fromPath = raw ? null : schemaPath();
  const text = raw ?? readFileSync(fromPath as string, 'utf8');
  const doc = parseYaml(text) as any;
  const types: SchemaType[] = Object.entries(doc.types ?? {}).map(
    ([name, v]: [string, any]) => ({
      name,
      label: v?.label,
      idPrefix: v?.id_prefix,
      kind: v?.kind,
      pickWhen: v?.pick_when,
      root: v?.root === true,
      ownerRequired: v?.owner_required === true,
      super: v?.super,
      note: v?.note,
    }),
  );
  const legacyTypes: Record<string, string> = {};
  for (const [from, to] of Object.entries(doc.legacy_types ?? {})) {
    if (typeof to === 'string') legacyTypes[from] = to;
  }
  const relations: SchemaRelation[] = Object.entries(doc.relations ?? {}).map(
    ([key, v]: [string, any]) => ({
      key,
      vocab: String(v?.vocab ?? ''),
      kind: v?.kind as SchemaRelationKind,
      cardinality: String(v?.cardinality ?? '0..1') as SchemaCardinality,
      target: v?.target,
      values: v?.values,
      note: v?.note,
      label: v?.label,
      inverseOf: v?.inverseOf,
      super: v?.super,
    }),
  );
  const queryKindsRaw = doc.query_kinds ?? [];
  let decision: string[] = [];
  let log: string[] = [];
  for (const entry of queryKindsRaw) {
    if (entry && typeof entry === 'object') {
      if (Array.isArray(entry.decision)) decision = entry.decision;
      if (Array.isArray(entry.log)) log = entry.log;
    }
  }
  const schema: SectioSchema = {
    version: Number(doc.version ?? 0),
    types,
    relations,
    legacyTypes,
    writeParameters: Object.keys(doc.write_parameters ?? {}),
    queryKinds: { page: true, decision, log },
    queryScopes: Array.isArray(doc.query_scopes) ? doc.query_scopes : [],
  };
  if (!raw || opts?.cache) {
    cached = schema;
    cachedPath = fromPath;
  }
  return schema;
}

export function clearSchemaCache() {
  cached = null;
  cachedPath = null;
}

/** Test helper: parse and pin a schema as the process cache. */
export function setSchemaCache(raw: string): SectioSchema {
  clearSchemaCache();
  return loadSectioSchema(raw, { cache: true });
}

/** Relations active for Sprint 1 (excludes R6 deferred). */
export function sprint1Relations(schema?: SectioSchema): SchemaRelation[] {
  const s = schema ?? loadSectioSchema();
  return s.relations.filter(
    (r) => SPRINT1_KEYS.has(r.key) && !DEFERRED_KEYS.has(r.key),
  );
}

export function typeNames(schema?: SectioSchema): string[] {
  return (schema ?? loadSectioSchema()).types.map((t) => t.name);
}

export function relationByKey(
  key: string,
  schema?: SectioSchema,
): SchemaRelation | undefined {
  return (schema ?? loadSectioSchema()).relations.find((r) => r.key === key);
}
