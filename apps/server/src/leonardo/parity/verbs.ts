// R3 verb manifest. A surface route has an agent tool, or a reason it is not
// an agent verb. Other controllers are listed by file.
import { VerbEntry } from './check';

export const SURFACE_FILES = [
  'core/page/page.controller.ts',
  'core/comment/comment.controller.ts',
  'core/attachment/attachment.controller.ts',
  'core/search/search.controller.ts',
  'lt4/page-permission/page-permission.controller.ts',
  'leonardo/query/saved-query.controller.ts',
  'leonardo/amend/amendment.controller.ts',
  'leonardo/properties/property.controller.ts',
  'leonardo/supersede/supersede.controller.ts',
  'leonardo/current/current.controller.ts',
  'leonardo/conflict/conflict.controller.ts',
];

const page = 'core/page/page.controller.ts';
const comment = 'core/comment/comment.controller.ts';
const attachment = 'core/attachment/attachment.controller.ts';
const search = 'core/search/search.controller.ts';
const access = 'lt4/page-permission/page-permission.controller.ts';
const query = 'leonardo/query/saved-query.controller.ts';
const amend = 'leonardo/amend/amendment.controller.ts';
const props = 'leonardo/properties/property.controller.ts';
const supersede = 'leonardo/supersede/supersede.controller.ts';
const current = 'leonardo/current/current.controller.ts';
const conflict = 'leonardo/conflict/conflict.controller.ts';

function tool(agent: string, file: string, path: string): VerbEntry {
  return { verb: agent, agent, ui: `${file}#${path}` };
}

function skip(verb: string, file: string, path: string, exempt: string): VerbEntry {
  return { verb, ui: `${file}#${path}`, exempt };
}

export const VERBS: VerbEntry[] = [
  tool('get_page', page, 'pages/info'),
  tool('list_labels', page, 'pages/labels'),
  tool('add_label', page, 'pages/labels/add'),
  tool('remove_label', page, 'pages/labels/remove'),
  skip(
    'backlinks-count',
    page,
    'pages/backlinks-count',
    'The backlink count is a badge on the page. get_backlinks returns the pages.',
  ),
  tool('get_backlinks', page, 'pages/backlinks'),
  tool('create_page', page, 'pages/create'),
  tool('update_page', page, 'pages/update'),
  tool('trash_page', page, 'pages/delete'),
  tool('restore_page', page, 'pages/restore'),
  skip(
    'recently-updated',
    page,
    'pages/recently-updated',
    'The recently updated block is an editor widget. list_recent is the agent list.',
  ),
  tool('list_recent', page, 'pages/recent'),
  skip(
    'created-by-user',
    page,
    'pages/created-by-user',
    'A profile lists pages one person created. list_recent is the agent list.',
  ),
  tool('list_trash', page, 'pages/trash'),
  tool('get_history', page, 'pages/history'),
  tool('get_version', page, 'pages/history/info'),
  tool('get_children', page, 'pages/sidebar-pages'),
  tool('list_pages', page, 'pages/sidebar-pages'),
  tool('move_page_to_space', page, 'pages/move-to-space'),
  tool('duplicate_page', page, 'pages/duplicate'),
  tool('move_page', page, 'pages/move'),
  tool('get_breadcrumbs', page, 'pages/breadcrumbs'),

  tool('add_comment', comment, 'comments/create'),
  tool('reply_comment', comment, 'comments/create'),
  tool('list_comments', comment, 'comments'),
  tool('get_comment', comment, 'comments/info'),
  tool('update_comment', comment, 'comments/update'),
  tool('resolve_comment', comment, 'comments/resolve'),
  tool('delete_comment', comment, 'comments/delete'),

  skip(
    'files-upload',
    attachment,
    'files/upload',
    'Uploading a file is binary and is not an agent verb in this package. list_attachments lists files.',
  ),
  skip(
    'upload-image',
    attachment,
    'attachments/upload-image',
    'Uploading an image is binary and is not an agent verb in this package.',
  ),
  tool('get_attachment', attachment, 'files/info'),
  tool('list_attachments', attachment, 'pages/attachments'),
  skip(
    'delete-attachment',
    attachment,
    'attachments/delete',
    'Deleting a file is not an agent verb in this package. list_attachments lists the files.',
  ),
  skip(
    'remove-icon',
    attachment,
    'attachments/remove-icon',
    'The page icon is a decoration a person sets in the editor.',
  ),

  tool('search_pages', search, 'search'),
  skip(
    'search-suggest',
    search,
    'search/suggest',
    'Search suggest is the typeahead in the human search box. search_pages is the agent search.',
  ),
  skip(
    'share-search',
    search,
    'search/share-search',
    'Share search is for someone opening a public share link, not for an API key.',
  ),
  skip(
    'public-space-search',
    search,
    'search/public-space-search',
    'Public space search is for an anonymous reader of the published docs.',
  ),

  tool('get_page_access', access, 'page-permissions/info'),
  tool('list_page_access', access, 'page-permissions/members'),
  tool('restrict_page', access, 'page-permissions/restrict'),
  tool('unrestrict_page', access, 'page-permissions/unrestrict'),
  tool('grant_page_access', access, 'page-permissions/add'),
  tool('revoke_page_access', access, 'page-permissions/remove'),
  tool('set_page_role', access, 'page-permissions/role'),

  tool('query_pages', query, 'pages/query'),
  tool('create_saved_query', query, 'saved-queries/create'),
  tool('update_saved_query', query, 'saved-queries/update'),
  tool('delete_saved_query', query, 'saved-queries/delete'),
  tool('list_saved_queries', query, 'saved-queries/list'),
  tool('run_saved_query', query, 'saved-queries/run'),

  skip(
    'amend-note',
    amend,
    'pages/amend-note',
    'A person describes a change in the browser. An agent sends reason on create_page and update_page.',
  ),
  tool('set_version_reason', amend, 'pages/history/reason'),
  tool('list_amendments', amend, 'amendments/list'),

  tool('list_property_definitions', props, 'leonardo/properties/definitions/list'),
  skip(
    'definition-create',
    props,
    'leonardo/properties/definitions/create',
    'Changing a property definition edits the ontology. Agents use the keys that are already declared.',
  ),
  skip(
    'definition-update',
    props,
    'leonardo/properties/definitions/update',
    'Changing a property definition edits the ontology. Agents use the keys that are already declared.',
  ),
  skip(
    'definition-delete',
    props,
    'leonardo/properties/definitions/delete',
    'Changing a property definition edits the ontology. Agents use the keys that are already declared.',
  ),
  tool('get_properties', props, 'leonardo/properties/get'),
  tool('set_properties', props, 'leonardo/properties/set'),

  tool('supersede_page', supersede, 'pages/supersede'),
  tool('unsupersede_page', supersede, 'pages/unsupersede'),
  tool('get_supersession_chain', supersede, 'pages/supersession-chain'),

  tool('get_owner', current, 'pages/owner'),

  tool('list_conflicts', conflict, 'pages/conflicts/for-page'),
  tool('list_conflicts', conflict, 'pages/conflicts/list'),
  tool('open_conflict', conflict, 'pages/conflicts/open'),
  tool('resolve_conflict', conflict, 'pages/conflicts/resolve'),

  {
    verb: 'get_tree',
    agent: 'get_tree',
    exempt:
      'get_tree is the ontology outline. The sidebar route is get_children and list_pages.',
  },
  {
    verb: 'verify_page',
    agent: 'verify_page',
    exempt:
      'verify_page checks ontology grounding. It is not the LT4 official-page review workflow.',
  },
  {
    verb: 'list_spaces',
    agent: 'list_spaces',
    exempt:
      'list_spaces returns spaces the caller belongs to. Space administration stays on the spaces screens.',
  },
];

export const EXEMPT_FILES: Record<string, string> = {
  'leonardo/agents/agent.controller.ts':
    'Creating an agent login is a workspace admin action. An agent does not create agents.',
  'lt4/mcp/mcp.controller.ts':
    'Turning the MCP server on is an admin setting. An agent does not enable its own server.',
  'lt4/integrations/lt4-integrations.controller.ts':
    'Third-party connection settings are a workspace admin screen.',
  'lt4/webhooks/webhook.controller.ts':
    'Outbound webhooks are a workspace admin screen.',
  'lt4/tasks/task.controller.ts':
    'These are editor checkboxes. A Leonardo Task is a page class, not this controller.',
  'lt4/template/template.controller.ts':
    'Page templates are a human editor feature.',
  'lt4/security/security-settings.controller.ts':
    'Workspace security settings are an admin screen.',
  'lt4/sessions/session-name.controller.ts':
    'Naming a browser session is a human convenience.',
  'lt4/share-guard/share-guard.controller.ts':
    'Share-link guard settings are an admin screen.',
  'lt4/sso/sso.controller.ts':
    'SSO provider setup is an admin screen. Imperial Entra is a morning decision.',
  'lt4/roles/role.controller.ts':
    'Custom workspace roles are an admin screen.',
  'lt4/scim/scim-settings.controller.ts':
    'SCIM provisioning settings are an admin screen.',
  'lt4/scim/scim.controller.ts':
    'SCIM is the directory protocol, not an agent verb.',
  'lt4/page-stats/page-stats.controller.ts':
    'Page view statistics are a human analytics screen.',
  'lt4/page-verification/page-verification.controller.ts':
    'This is the LT4 official-page review. Leonardo verify_page is a different check.',
  'lt4/personal-space/personal-space.controller.ts':
    'Creating a personal space is a human account action.',
  'lt4/read-confirmation/read-confirmation.controller.ts':
    'Read receipts are a human confirmation, not an agent verb.',
  'lt4/ldap/ldap.controller.ts':
    'LDAP directory setup is an admin screen.',
  'lt4/mfa/mfa.controller.ts':
    'Multi-factor login is a human sign-in step. An agent uses an API key.',
  'lt4/docx-export/docx-export.controller.ts':
    'A Word download is a human export of a page.',
  'lt4/assignment/assignment.controller.ts':
    'Assigning a person in the editor is a human action on that control.',
  'lt4/attachment-search/attachment-search.controller.ts':
    'This is the attachment search box. Page files use list_attachments.',
  'lt4/audit/audit-log.controller.ts':
    'Reading the audit log is an admin screen.',
  'lt4/backup/backup.controller.ts':
    'Workspace backup and restore are an admin screen.',
  'lt4/base/base.controller.ts':
    'Database-style bases are a human editor feature.',
  'lt4/accounts/join-code.controller.ts':
    'Invite links are a human account action.',
  'lt4/ai/ai.controller.ts':
    'In-editor AI is a human writing aid. The cost cap is a later roadmap item.',
  'lt4/announcement/announcement.controller.ts':
    'Workspace announcements are an admin screen.',
  'lt4/api-key/api-key.controller.ts':
    'Creating an API key is a human settings screen. An agent does not mint keys.',
  'integrations/unsplash/unsplash.controller.ts':
    'Stock photo search is a human editor feature.',
  'integrations/security/robots.txt.controller.ts':
    'robots.txt is a public crawler file, not an agent verb.',
  'integrations/security/version.controller.ts':
    'The version probe is an operations check, not an agent verb.',
  'integrations/import/file-task.controller.ts':
    'Import job status is part of a human import.',
  'integrations/import/import.controller.ts':
    'Importing a dump is a human admin action.',
  'integrations/export/export.controller.ts':
    'Exporting a workspace is a human admin action.',
  'integrations/health/health.controller.ts':
    'The health check is an operations probe, not an agent verb.',
  'core/user/user.controller.ts':
    'Profile, avatar, and password are the human account. An agent uses an API key.',
  'core/watcher/space-watcher.controller.ts':
    'Following a space is a human notification preference.',
  'core/watcher/watcher.controller.ts':
    'Following a page is a human notification preference.',
  'core/workspace/controllers/workspace.controller.ts':
    'Workspace settings and invites are an admin screen.',
  'core/space/space.controller.ts':
    'Creating and configuring spaces is an admin screen. list_spaces is the agent membership list.',
  'core/session/session.controller.ts':
    'Browser sessions are the human login. An agent uses an API key.',
  'core/share/share-seo.controller.ts':
    'Public share HTML is for a browser, not an agent key.',
  'core/share/share.controller.ts':
    'Managing a share link is a human publishing action.',
  'core/public-space/public-space-seo.controller.ts':
    'Public docs HTML is for a browser, not an agent key.',
  'core/public-space/public-space.controller.ts':
    'Publishing a space to the web is a human admin action.',
  'core/page/transclusion/transclusion.controller.ts':
    'An embedded page include is an editor feature.',
  'core/label/label.controller.ts':
    'The label catalogue is a workspace screen. Page labels use list_labels.',
  'core/notification/notification.controller.ts':
    'The notification inbox is a human screen.',
  'core/integration/unfurl/unfurl.controller.ts':
    'Link unfurl is an editor preview, not an agent verb.',
  'core/integration/integration.controller.ts':
    'Connected apps are a workspace admin screen.',
  'core/integration/oauth/oauth.controller.ts':
    'OAuth grants for connected apps are a human consent screen.',
  'core/group/group.controller.ts':
    'User groups are a workspace admin screen.',
  'core/favorite/favorite.controller.ts':
    'Starring a page is a personal human preference.',
  'core/auth/auth.controller.ts':
    'Password login and cookies are the human sign-in. An agent uses an API key.',
  'collaboration/server/collaboration.controller.ts':
    'The realtime editor token is for the browser editor.',
  'app.controller.ts':
    'The app shell is the human web client, not an agent verb.',
};
