import {
  cardinalityMax,
  cardinalityMin,
  canonicalType,
  isKnownType,
  isMondayItemUrl,
  kindOf,
  ontologyDefinitionSeeds,
  ownerRequired,
  refKindOf,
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

  it('loads schema v4 classes and externalRefs', () => {
    const schema = loadSectioSchema(readFileSync(schemaFile(), 'utf8'));
    expect(schema.version).toBe(4);
    expect(schema.types.map((t) => t.name)).toEqual(
      expect.arrayContaining([
        'Hub',
        'Team',
        'Programme',
        'Project',
        'Service',
        'Task',
        'Reference',
        'Proposal',
        'Decision',
        'Event',
        'Person',
      ]),
    );
    expect(schema.types.map((t) => t.name)).not.toContain('SourceDocument');
    expect(schema.relations.map((r) => r.key)).toContain('externalRefs');
    expect(schema.relations.map((r) => r.key)).not.toContain('mondayItem');
    expect(schema.relations.map((r) => r.key)).not.toContain('sources');
    expect(schema.legacyTypes.Determination).toBe('Decision');
  });

  it('kindOf covers class kind, including retired names', () => {
    expect(kindOf('Decision')).toBe('decision');
    expect(kindOf('Determination')).toBe('decision');
    expect(kindOf('Agreement')).toBe('decision');
    expect(kindOf('Event')).toBe('log');
    expect(kindOf('Task')).toBe('log');
    expect(kindOf('Reference')).toBe('page');
    expect(kindOf('KnowledgeConcept')).toBe('page');
    expect(kindOf('System')).toBe('page');
    expect(canonicalType('System')).toBe('Service');
    expect(ownerRequired('Task')).toBe(true);
    expect(ownerRequired('Reference')).toBe(false);
  });

  it('derives externalRefs kind', () => {
    expect(
      refKindOf(
        'https://leonardo-centre.monday.com/boards/1990090750/pulses/1991976138',
      ),
    ).toBe('monday');
    expect(
      refKindOf(
        'https://github.com/lsperanca-imperial/leonardo-wiki/blob/leonardo/.cursor/skills/x/SKILL.md',
      ),
    ).toBe('github-skill');
    expect(refKindOf('https://github.com/lsperanca-imperial/leonardo-wiki')).toBe(
      'github-repo',
    );
    expect(
      refKindOf('box · imperialcollegelondon · 1 · Leonardo Data/x · v1 · 2026-12-01'),
    ).toBe('box');
    expect(
      refKindOf(
        'chat · cursor · package-3 · 2026-12-01 · session abc · title "Package 3"',
      ),
    ).toBe('chat');
    expect(refKindOf('https://example.com/x')).toBe('other');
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
    expect(keys).toContain('externalRefs');
    expect(keys).not.toContain('mondayItem');
    expect(keys).not.toContain('sources');
    expect(keys).not.toContain('hub');
    expect(keys).not.toContain('repo');
    const owner = seeds.find((s) => s.key === 'owner');
    expect(owner?.type).toBe('ref');
    expect(owner?.label).toBe('Owner');
    const refs = seeds.find((s) => s.key === 'externalRefs');
    expect(refs?.type).toBe('text[]');
    expect(refs?.label).toBe('External references');
    const klass = seeds.find((s) => s.key === 'type');
    expect(klass?.label).toBe('Class');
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
