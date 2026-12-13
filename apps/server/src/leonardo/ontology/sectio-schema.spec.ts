import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { glossaryMarkdown } from './glossary';
import { canonicalType, kindOf, ontologyDefinitionSeeds } from './ontology';
import {
  clearSchemaCache,
  loadSectioSchema,
  schemaPath,
  schemaSourceLabel,
} from './schema-loader';

const GOLDEN_RATIO_CLASSES = [
  'Event',
  'Decision',
  'Person',
  'Team',
  'Task',
  'Project',
  'Programme',
  'Service',
  'Hub',
  'Proposal',
  'Reference',
  'Contribution',
  'Log',
  'Source',
  'Alias',
  'Pin',
  'Roadmap',
  'Raw',
];

function sectioSchemaFile(): string | null {
  const candidates = [
    join(process.cwd(), 'docs/sectio/schema.yaml'),
    join(process.cwd(), '../../docs/sectio/schema.yaml'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

const sectioSchema = sectioSchemaFile();
const previousSchemaPath = process.env.SECTIO_SCHEMA_PATH;

describe('SECTIO_SCHEMA_PATH', () => {
  afterEach(() => {
    if (previousSchemaPath === undefined) delete process.env.SECTIO_SCHEMA_PATH;
    else process.env.SECTIO_SCHEMA_PATH = previousSchemaPath;
    clearSchemaCache();
  });

  it('keeps the Leonardo candidate order when the override is unset', () => {
    delete process.env.SECTIO_SCHEMA_PATH;
    clearSchemaCache();
    expect(schemaPath()).toBe(join(__dirname, 'schema.yaml'));
  });

  it('falls through a missing override to the sibling schema.yaml', () => {
    process.env.SECTIO_SCHEMA_PATH = join(
      process.cwd(),
      'docs/sectio/does-not-exist.yaml',
    );
    clearSchemaCache();
    expect(schemaPath()).toBe(join(__dirname, 'schema.yaml'));
  });

  // The Golden Ratio profile is untracked. Skip rather than fail when it is absent.
  (sectioSchema ? it : it.skip)(
    'loads docs/sectio/schema.yaml when SECTIO_SCHEMA_PATH points at it',
    () => {
      const file = sectioSchemaFile();
      if (!file) {
        throw new Error('docs/sectio/schema.yaml disappeared after the skip check');
      }
      process.env.SECTIO_SCHEMA_PATH = file;
      clearSchemaCache();

      expect(schemaPath()).toBe(file);
      const schema = loadSectioSchema();
      expect(schema.version).toBe(1);
      expect(schema.types.map((type) => type.name)).toEqual(GOLDEN_RATIO_CLASSES);
      expect(schema.types.find((type) => type.name === 'Log')?.kind).toBe('log');
      expect(schema.legacyTypes.log).toBe('Log');
      expect(schema.queryKinds.log).toEqual(['Event', 'Task', 'Log']);
      expect(schemaSourceLabel()).toBe('docs/sectio/schema.yaml');
      expect(glossaryMarkdown()).toContain(
        'Generated from `docs/sectio/schema.yaml`. Do not edit by hand.',
      );
      expect(kindOf('Log')).toBe('log');
      expect(canonicalType('log')).toBe('Log');
      const typeSeed = ontologyDefinitionSeeds().find((seed) => seed.key === 'type');
      expect(typeSeed?.options).toEqual(GOLDEN_RATIO_CLASSES);
    },
  );
});
