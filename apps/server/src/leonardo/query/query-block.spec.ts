import type { Page } from '@docmost/db/types/entity.types';
import { normalizeQueryBlockId } from '@docmost/editor-ext';
import { jsonToNode, jsonToText } from '../../collaboration/collaboration.util';
import { ShareService } from '../../core/share/share.service';

const QUERY_ID = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';

describe('query block', () => {
  it('keeps a uuid and drops anything else', () => {
    expect(normalizeQueryBlockId(QUERY_ID)).toBe(QUERY_ID);
    expect(normalizeQueryBlockId('  ')).toBe('');
    expect(normalizeQueryBlockId('not-a-query')).toBe('');
    expect(normalizeQueryBlockId(QUERY_ID.toUpperCase())).toBe(QUERY_ID);
  });

  it('stores only the id, and a public page does not keep it', async () => {
    const node = {
      type: 'leonardoQueryBlock',
      attrs: { savedQueryId: QUERY_ID },
    };
    const content = {
      type: 'doc',
      content: [
        node,
        { type: 'paragraph', content: [{ type: 'text', text: 'Around' }] },
      ],
    };
    const stored = jsonToNode(content).toJSON();
    expect(JSON.stringify(stored)).toContain(QUERY_ID);
    expect(jsonToText(content)).not.toContain(QUERY_ID);

    const page = {
      id: 'page',
      workspaceId: 'workspace',
      content: stored,
    } as Page;
    const service = new ShareService(null, null, null, null, null, null);
    const publicContent = await service.updatePublicAttachments(page);
    const serialized = JSON.stringify(publicContent);
    expect(serialized).not.toMatch(/leonardoQueryBlock|6ba7b810/);
    expect(serialized).toContain('Around');
    expect(JSON.stringify(page.content)).toContain(QUERY_ID);
  });
});
