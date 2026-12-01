import { buildPageEnvelope } from './page-envelope';

describe('page envelope', () => {
  it('keeps metadata out of editable markdown', () => {
    const { envelope, markdown } = buildPageEnvelope({
      pageId: 'p1',
      url: 'https://example/s/x/p/y',
      updatedAt: new Date('2026-12-01T00:00:00Z'),
      canEdit: true,
      properties: { id: 'hub:x', type: 'KnowledgeConcept' },
      definitions: [
        {
          id: '1',
          workspaceId: 'w',
          key: 'id',
          label: 'Id',
          type: 'id',
          required: true,
          sortOrder: 0,
        },
        {
          id: '2',
          workspaceId: 'w',
          key: 'type',
          label: 'Type',
          type: 'text',
          required: true,
          sortOrder: 1,
        },
      ],
      body: '# Hello\n\nBody.',
    });
    expect(envelope.pageId).toBe('p1');
    expect(envelope.sha).toMatch(/^[a-f0-9]{64}$/);
    expect(envelope.kind).toBe('page');
    expect(markdown.startsWith('---\n')).toBe(true);
    expect(markdown).toContain('id: hub:x');
    expect(markdown).toContain('# Hello');
    expect(markdown).not.toMatch(/^kind:/m);
    // Metadata header fields must not appear before the frontmatter fence as a header block
    expect(markdown.startsWith('# ')).toBe(false);
    expect(markdown.includes('pageId:')).toBe(false);
  });

  it('strips stored kind from editable markdown', () => {
    const { markdown } = buildPageEnvelope({
      pageId: 'p1',
      updatedAt: '2026-12-01T00:00:00Z',
      canEdit: true,
      properties: {
        id: 'hub:x',
        type: 'KnowledgeConcept',
        kind: 'page',
      },
      definitions: [
        {
          id: '1',
          workspaceId: 'w',
          key: 'id',
          label: 'Id',
          type: 'id',
          required: true,
          sortOrder: 0,
        },
      ],
      body: 'Body',
    });
    expect(markdown).not.toMatch(/^kind:/m);
  });
});
