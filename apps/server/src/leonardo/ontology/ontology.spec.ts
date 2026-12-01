import {
  cardinalityMax,
  cardinalityMin,
  isKnownType,
  isMondayItemUrl,
  kindOf,
  ontologyDefinitionSeeds,
} from './ontology';
import { loadSectioSchema, setSchemaCache } from './schema-loader';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

function schemaFile(): string {
  const candidates = [
    join(process.cwd(), 'docs/leonardo/schema.yaml'),
    join(process.cwd(), '../../docs/leonardo/schema.yaml'),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error('docs/leonardo/schema.yaml not found');
}

describe('ontology', () => {
  beforeAll(() => {
    setSchemaCache(readFileSync(schemaFile(), 'utf8'));
  });

  it('loads schema with mondayItem and known types', () => {
    const schema = loadSectioSchema(readFileSync(schemaFile(), 'utf8'));
    expect(schema.version).toBeGreaterThanOrEqual(3);
    expect(schema.types.map((t) => t.name)).toContain('SourceDocument');
    expect(schema.relations.map((r) => r.key)).toContain('mondayItem');
  });

  it('kindOf covers query_kinds', () => {
    expect(kindOf('Determination')).toBe('decision');
    expect(kindOf('Agreement')).toBe('decision');
    expect(kindOf('Event')).toBe('log');
    expect(kindOf('KnowledgeConcept')).toBe('page');
    expect(kindOf('System')).toBe('page');
  });

  it('isKnownType rejects unknowns', () => {
    expect(isKnownType('Person')).toBe(true);
    expect(isKnownType('Widget')).toBe(false);
  });

  it('validates Monday item URLs', () => {
    expect(
      isMondayItemUrl(
        'https://leonardo-centre.monday.com/boards/1990090750/pulses/1991976138',
      ),
    ).toBe(true);
    expect(isMondayItemUrl('https://example.com/x')).toBe(false);
    expect(isMondayItemUrl('not-a-url')).toBe(false);
  });

  it('cardinality helpers', () => {
    expect(cardinalityMin('1')).toBe(1);
    expect(cardinalityMax('1')).toBe(1);
    expect(cardinalityMin('0..1')).toBe(0);
    expect(cardinalityMin('2..many')).toBe(2);
  });

  it('seeds include Sectio keys and map owner to ref', () => {
    const seeds = ontologyDefinitionSeeds();
    const keys = seeds.map((s) => s.key);
    expect(keys).toContain('isPartOf');
    expect(keys).toContain('mondayItem');
    expect(keys).not.toContain('hub');
    expect(keys).not.toContain('repo');
    const owner = seeds.find((s) => s.key === 'owner');
    expect(owner?.type).toBe('ref');
    const monday = seeds.find((s) => s.key === 'mondayItem');
    expect(monday?.type).toBe('url[]');
  });

  it('picks up a relation added to a fixture schema without code changes', () => {
    const fixture = `
version: 99
types:
  Widget:
    super: x
relations:
  id:
    vocab: sectio:id
    kind: literal
    cardinality: 1
  type:
    vocab: sectio:type
    kind: literal
    cardinality: 1
  title:
    vocab: dcterms:title
    kind: literal
    cardinality: 1
  isPartOf:
    vocab: gist:isPartOf
    kind: object
    cardinality: 1
    target: any
  isAbout:
    vocab: gist:isAbout
    kind: object
    cardinality: many
    target: any
  owner:
    vocab: sectio:owner
    kind: ref
    cardinality: 0..1
  sources:
    vocab: sectio:sources
    kind: list
    cardinality: 0..many
  scope:
    vocab: sectio:scope
    kind: enum
    values: [own, learned]
    cardinality: 0..1
  actualStartDate:
    vocab: gist:actualStartDate
    kind: date
    cardinality: 0..1
  actualEndDate:
    vocab: gist:actualEndDate
    kind: date
    cardinality: 0..1
  decidedOn:
    vocab: sectio:decidedOn
    kind: date
    cardinality: 0..1
  supersedes:
    vocab: sectio:supersedes
    kind: object
    cardinality: many
  supersededBy:
    vocab: sectio:supersededBy
    kind: object
    cardinality: 0..1
  conformsTo:
    vocab: gist:conformsTo
    kind: object
    cardinality: many
  mondayItem:
    vocab: sectio:mondayItem
    kind: url
    cardinality: many
  brandNewKey:
    vocab: sectio:brandNewKey
    kind: literal
    cardinality: 0..1
query_kinds:
  - page: everything
  - decision: [Determination]
  - log: [Event]
query_scopes: [own, learned]
`;
    // brandNewKey is not in SPRINT1_KEYS — prove loader surfaces it on the schema object.
    const schema = loadSectioSchema(fixture);
    expect(schema.relations.map((r) => r.key)).toContain('brandNewKey');
    expect(schema.types.map((t) => t.name)).toContain('Widget');
  });
});
