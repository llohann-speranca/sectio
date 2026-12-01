/**
 * Every read path that must refuse a restricted page for a non-granted reader.
 * Used by the ACL leak suite (manual + automated).
 */
export const ACL_LEAK_PATHS = [
  { id: 'search', surface: 'POST /search', notes: 'tsvector searchPage' },
  { id: 'sidebar-pages', surface: 'POST /pages/sidebar-pages', notes: 'tree' },
  { id: 'list_pages_mcp', surface: 'MCP list_pages', notes: 'agent tree' },
  { id: 'search_pages_mcp', surface: 'MCP search_pages', notes: 'agent search' },
  { id: 'get_page_mcp', surface: 'MCP get_page', notes: 'agent read' },
  { id: 'get_properties', surface: 'POST /leonardo/properties/get', notes: 'properties' },
  { id: 'get_properties_mcp', surface: 'MCP get_properties', notes: 'agent properties' },
  { id: 'backlinks', surface: 'POST /pages/backlinks', notes: 'backlinks list' },
  { id: 'recent', surface: 'POST /pages/recent', notes: 'recent pages' },
  { id: 'recently-updated', surface: 'POST /pages/recently-updated', notes: 'recently updated' },
  { id: 'page-stats', surface: 'LT4 page stats', notes: 'views' },
  { id: 'export-md', surface: 'export markdown', notes: 'export' },
  { id: 'export-pdf', surface: 'export pdf', notes: 'export' },
  { id: 'export-docx', surface: 'LT4 docx export', notes: 'export' },
  { id: 'attachment-search', surface: 'LT4 attachment search', notes: 'attachments' },
  { id: 'notifications', surface: 'notification digests', notes: 'must not title-leak' },
  { id: 'share-links', surface: 'POST /shares/create', notes: 'gated by LEONARDO_DISABLE_PUBLIC_SHARES (currently false / shares on)' },
  { id: 'templates', surface: 'templates from restricted page', notes: 'no copy-out' },
  { id: 'audit-log', surface: 'LT4 audit log UI', notes: 'reader must not see restricted resource titles unless permitted' },
  { id: 'ai-chat', surface: 'AI chat / generative', notes: 'must not quote restricted page content' },
  { id: 'property-ref-picker', surface: 'page property page-picker', notes: 'must not list restricted pages' },
  { id: 'ref-chip', surface: 'property panel ref chip', notes: 'restricted target shows "restricted page"' },
  { id: 'agents-list', surface: 'POST /agents/list', notes: 'no cross-owner agent leakage' },
  { id: 'set_properties_mcp', surface: 'MCP set_properties', notes: 'agent write ACL' },
  { id: 'update_page_mcp', surface: 'MCP update_page', notes: 'agent write ACL' },
] as const;

export type AclLeakPathId = (typeof ACL_LEAK_PATHS)[number]['id'];
