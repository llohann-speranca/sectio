import { emitFrontmatter, parseFrontmatter } from './frontmatter';
import { PropertyDefinition } from './property.types';

const defs: PropertyDefinition[] = [
  {
    id: '1',
    workspaceId: 'w',
    key: 'owner',
    label: 'Owner',
    type: 'text',
    required: false,
    sortOrder: 0,
  },
  {
    id: '2',
    workspaceId: 'w',
    key: 'tags',
    label: 'Tags',
    type: 'text[]',
    required: false,
    sortOrder: 1,
  },
];

describe('frontmatter codec', () => {
  it('parses YAML frontmatter and strips it from the body', () => {
    const md = `---
owner: Lian
tags:
  - a
  - b
---
# Hello

Body.`;
    const { properties, body } = parseFrontmatter(md);
    expect(properties.owner).toBe('Lian');
    expect(properties.tags).toEqual(['a', 'b']);
    expect(body.startsWith('# Hello')).toBe(true);
  });

  it('emits frontmatter from properties', () => {
    const out = emitFrontmatter({ owner: 'Lian', tags: ['a', 'b'] }, defs);
    expect(out.startsWith('---\n')).toBe(true);
    expect(out).toContain('owner: Lian');
    expect(out).toContain('  - a');
  });

  it('round-trips', () => {
    const emitted = emitFrontmatter({ owner: 'x', tags: ['y'] }, defs);
    const { properties } = parseFrontmatter(emitted + 'body');
    expect(properties.owner).toBe('x');
    expect(properties.tags).toEqual(['y']);
  });
});
