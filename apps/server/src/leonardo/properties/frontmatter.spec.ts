import { emitFrontmatter, parseFrontmatter } from './frontmatter';
import { PropertyDefinition } from './property.types';

const defs: PropertyDefinition[] = [
  {
    id: '1',
    workspaceId: 'w',
    key: 'owner',
    label: 'Owner',
    type: 'ref',
    required: false,
    sortOrder: 0,
  },
  {
    id: '2',
    workspaceId: 'w',
    key: 'isAbout',
    label: 'Is About',
    type: 'ref[]',
    required: false,
    sortOrder: 1,
  },
  {
    id: '3',
    workspaceId: 'w',
    key: 'actualStartDate',
    label: 'Actual Start Date',
    type: 'date',
    required: false,
    sortOrder: 2,
  },
];

describe('frontmatter codec (yaml)', () => {
  it('parses YAML frontmatter and strips it from the body', () => {
    const md = `---
owner: person:llohann
isAbout:
  - system:leonardo-eda
  - hub:megazord
---
# Hello

Body.`;
    const { properties, body } = parseFrontmatter(md);
    expect(properties.owner).toBe('person:llohann');
    expect(properties.isAbout).toEqual([
      'system:leonardo-eda',
      'hub:megazord',
    ]);
    expect(body.startsWith('# Hello')).toBe(true);
  });

  it('parses block-style lists (fixes empty-string bug)', () => {
    const md = `---
isAbout:
  - leonardo-core
  - leonardo-data-lake
---
body
`;
    const { properties } = parseFrontmatter(md);
    expect(properties.isAbout).toEqual([
      'leonardo-core',
      'leonardo-data-lake',
    ]);
  });

  it('keeps booleans and numbers typed', () => {
    const md = `---
count: 3
ok: true
---
x
`;
    const { properties } = parseFrontmatter(md);
    expect(properties.count).toBe(3);
    expect(properties.ok).toBe(true);
  });

  it('emits frontmatter from properties', () => {
    const out = emitFrontmatter(
      { owner: 'person:lian', isAbout: ['a', 'b'] },
      defs,
    );
    expect(out.startsWith('---\n')).toBe(true);
    expect(out).toContain('owner: person:lian');
    expect(out).toContain('isAbout:');
  });

  it('round-trips emit(parse(x)) for lists and dates', () => {
    const original = `---
owner: person:x
isAbout:
  - hub:a
  - system:b
actualStartDate: 2026-12-01
---
`;
    const { properties } = parseFrontmatter(original + 'body');
    const emitted = emitFrontmatter(properties, defs);
    const again = parseFrontmatter(emitted + 'body');
    expect(again.properties.owner).toBe('person:x');
    expect(again.properties.isAbout).toEqual(['hub:a', 'system:b']);
    expect(String(again.properties.actualStartDate)).toContain('2026-12-01');
  });

  it('returns empty properties when no fence', () => {
    const { properties, body } = parseFrontmatter('just body');
    expect(properties).toEqual({});
    expect(body).toBe('just body');
  });
});
