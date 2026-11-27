import { ACL_LEAK_PATHS } from './acl-leak.paths';

/**
 * Structural ACL leak suite.
 * Runtime measurements (cache TTL after restrict) need a live stack — see
 * deploy/acl-measure.md. This file locks the path inventory so new surfaces
 * are not forgotten.
 */
describe('ACL leak path inventory', () => {
  it('covers search, tree, MCP, properties, export, AI, and shares', () => {
    const ids = new Set(ACL_LEAK_PATHS.map((p) => p.id));
    for (const required of [
      'search',
      'sidebar-pages',
      'search_pages_mcp',
      'get_page_mcp',
      'get_properties',
      'backlinks',
      'export-md',
      'ai-chat',
      'share-links',
    ]) {
      expect(ids.has(required as any)).toBe(true);
    }
  });

  it('has unique ids', () => {
    const ids = ACL_LEAK_PATHS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
