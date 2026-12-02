// Agent tools that call the existing page, comment, and access controllers.
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/server';
import { ModuleRef } from '@nestjs/core';
import { User } from '@docmost/db/types/entity.types';
import { PageController } from '../../core/page/page.controller';
import { CommentController } from '../../core/comment/comment.controller';
import { AttachmentController } from '../../core/attachment/attachment.controller';
import { PagePermissionController } from '../../lt4/page-permission/page-permission.controller';
import { SavedQueryController } from '../query/saved-query.controller';
import { propertyFilterListSchema } from '../properties/property-filter.schema';
import { errorFromUnknown, successText } from './tool-result';
import type { LeonardoMcpCaller } from './leonardo-mcp-tools';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
} from '../errors';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';

const pageId = z.string().min(1).max(64);
const limit = { limit: 50 };

function commentDoc(text: string): string {
  return JSON.stringify({
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text }] },
    ],
  });
}

function assertConfirm(confirm: boolean | undefined, tool: string) {
  if (confirm !== true) {
    throw leonardoBadRequest(
      LeonardoErrorCode.CONFIRM_REQUIRED,
      `${tool} changes or removes something. Pass confirm: true.`,
    );
  }
}

async function run(fn: () => Promise<unknown>) {
  try {
    const value = await fn();
    return successText(
      typeof value === 'string' ? value : JSON.stringify(value ?? null),
    );
  } catch (err) {
    return errorFromUnknown(err);
  }
}

function noteTool(
  moduleRef: ModuleRef,
  user: User,
  tool: string,
  resourceId?: string,
) {
  try {
    const audit = moduleRef.get<IAuditService>(AUDIT_SERVICE, {
      strict: false,
    });
    const apiKeyId = (user as { apiKey?: { id?: string } }).apiKey?.id ?? null;
    audit.log({
      event: AuditEvent.AGENT_TOOL,
      resourceType: AuditResource.PAGE,
      resourceId,
      metadata: { tool, apiKeyId },
    });
  } catch {
    // The controller already wrote its own audit line. A missing audit
    // service must not hide a successful change.
  }
}

export function registerPageVerbs(
  server: McpServer,
  caller: LeonardoMcpCaller,
  moduleRef: ModuleRef,
) {
  const { user, workspace } = caller;
  const pages = () => moduleRef.get(PageController, { strict: false });
  const comments = () => moduleRef.get(CommentController, { strict: false });
  const attachments = () =>
    moduleRef.get(AttachmentController, { strict: false });
  const access = () =>
    moduleRef.get(PagePermissionController, { strict: false });
  const saved = () => moduleRef.get(SavedQueryController, { strict: false });

  server.registerTool(
    'get_backlinks',
    {
      title: 'Page backlinks',
      description:
        'Lists pages that link to this page, or pages this page links to.',
      inputSchema: z.object({
        pageId,
        direction: z.enum(['incoming', 'outgoing']),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ pageId: id, direction }) =>
      run(() =>
        pages().getBacklinks(
          { pageId: id, direction } as any,
          limit as any,
          user,
        ),
      ),
  );

  server.registerTool(
    'get_breadcrumbs',
    {
      title: 'Page breadcrumbs',
      description: 'Returns the ancestor chain of a page.',
      inputSchema: z.object({ pageId }),
      annotations: { readOnlyHint: true },
    },
    async ({ pageId: id }) =>
      run(() => pages().getPageBreadcrumbs({ pageId: id }, user)),
  );

  server.registerTool(
    'list_labels',
    {
      title: 'Page labels',
      description: 'Lists labels on a page.',
      inputSchema: z.object({ pageId }),
      annotations: { readOnlyHint: true },
    },
    async ({ pageId: id }) =>
      run(() => pages().getPageLabels({ pageId: id }, limit as any, user)),
  );

  server.registerTool(
    'list_recent',
    {
      title: 'Recent pages',
      description: 'Lists pages the caller recently opened.',
      inputSchema: z.object({ spaceId: z.string().uuid().optional() }),
      annotations: { readOnlyHint: true },
    },
    async ({ spaceId }) =>
      run(() =>
        pages().getRecentPages(
          { spaceId } as any,
          limit as any,
          user,
        ),
      ),
  );

  server.registerTool(
    'list_trash',
    {
      title: 'Trashed pages',
      description: 'Lists trashed pages in one space. Requires edit on that space.',
      inputSchema: z.object({ spaceId: z.string().uuid() }),
      annotations: { readOnlyHint: true },
    },
    async ({ spaceId }) =>
      run(() =>
        pages().getDeletedPages(
          { spaceId } as any,
          limit as any,
          user,
        ),
      ),
  );

  server.registerTool(
    'get_version',
    {
      title: 'One page version',
      description: 'Reads one page_history row, including its reason.',
      inputSchema: z.object({ historyId: z.string().uuid() }),
      annotations: { readOnlyHint: true },
    },
    async ({ historyId }) =>
      run(() => pages().getPageHistoryInfo({ historyId } as any, user)),
  );

  server.registerTool(
    'get_children',
    {
      title: 'Child pages',
      description: 'Lists the sidebar children of a page.',
      inputSchema: z.object({ pageId }),
      annotations: { readOnlyHint: true },
    },
    async ({ pageId: id }) =>
      run(() =>
        pages().getSidebarPages({ pageId: id } as any, limit as any, user),
      ),
  );

  server.registerTool(
    'get_page_access',
    {
      title: 'Page access',
      description: 'Reads whether a page is restricted and who the owner is.',
      inputSchema: z.object({ pageId }),
      annotations: { readOnlyHint: true },
    },
    async ({ pageId: id }) =>
      run(() => access().info({ pageId: id }, user, workspace)),
  );

  server.registerTool(
    'list_page_access',
    {
      title: 'Page access members',
      description: 'Lists people and groups granted access to a restricted page.',
      inputSchema: z.object({ pageId }),
      annotations: { readOnlyHint: true },
    },
    async ({ pageId: id }) =>
      run(() =>
        access().members({ pageId: id }, limit as any, user, workspace),
      ),
  );

  server.registerTool(
    'list_comments',
    {
      title: 'Page comments',
      description: 'Lists comments on a page.',
      inputSchema: z.object({ pageId }),
      annotations: { readOnlyHint: true },
    },
    async ({ pageId: id }) =>
      run(() =>
        comments().findPageComments(
          { pageId: id } as any,
          limit as any,
          user,
          workspace,
        ),
      ),
  );

  server.registerTool(
    'get_comment',
    {
      title: 'One comment',
      description: 'Reads one comment.',
      inputSchema: z.object({ commentId: z.string().uuid() }),
      annotations: { readOnlyHint: true },
    },
    async ({ commentId }) =>
      run(() =>
        comments().findOne({ commentId } as any, user, workspace),
      ),
  );

  server.registerTool(
    'list_attachments',
    {
      title: 'Page files',
      description: 'Lists files attached to a page.',
      inputSchema: z.object({ pageId }),
      annotations: { readOnlyHint: true },
    },
    async ({ pageId: id }) =>
      run(() =>
        attachments().getPageAttachments(
          { pageId: id },
          limit as any,
          user,
          workspace,
        ),
      ),
  );

  server.registerTool(
    'get_attachment',
    {
      title: 'File info',
      description: 'Reads the name and url of one attachment. Does not return file bytes.',
      inputSchema: z.object({ attachmentId: z.string().uuid() }),
      annotations: { readOnlyHint: true },
    },
    async ({ attachmentId }) =>
      run(() =>
        attachments().getAttachmentInfo(
          { attachmentId } as any,
          workspace,
          user,
        ),
      ),
  );

  if (!caller.canWrite) return;

  server.registerTool(
    'add_label',
    {
      title: 'Add labels',
      description: 'Adds labels to a page by name.',
      inputSchema: z.object({
        pageId,
        names: z.array(z.string().min(1).max(80)).min(1).max(20),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ pageId: id, names }) =>
      run(() =>
        pages().addPageLabels({ pageId: id, names } as any, user, workspace),
      ),
  );

  server.registerTool(
    'remove_label',
    {
      title: 'Remove a label',
      description: 'Removes one label from a page.',
      inputSchema: z.object({
        pageId,
        labelId: z.string().uuid(),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ pageId: id, labelId }) =>
      run(() => pages().removePageLabel({ pageId: id, labelId } as any, user)),
  );

  server.registerTool(
    'trash_page',
    {
      title: 'Trash a page',
      description:
        'Moves a page to the trash. Does not delete it permanently. Requires confirm: true.',
      inputSchema: z.object({ pageId, confirm: z.literal(true) }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ pageId: id, confirm }) =>
      run(async () => {
        assertConfirm(confirm, 'trash_page');
        const result = await pages().delete(
          { pageId: id, permanentlyDelete: false } as any,
          user,
          workspace,
        );
        noteTool(moduleRef, user, 'trash_page', id);
        return result;
      }),
  );

  server.registerTool(
    'restore_page',
    {
      title: 'Restore a page',
      description: 'Restores a page from the trash. Requires confirm: true.',
      inputSchema: z.object({ pageId, confirm: z.literal(true) }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ pageId: id, confirm }) =>
      run(async () => {
        assertConfirm(confirm, 'restore_page');
        const result = await pages().restore({ pageId: id }, user, workspace);
        noteTool(moduleRef, user, 'restore_page', id);
        return result;
      }),
  );

  server.registerTool(
    'move_page',
    {
      title: 'Move a page in the tree',
      description:
        'Sets the parent and the fractional-index position. Copy position from a sibling returned by get_children.',
      inputSchema: z.object({
        pageId,
        parentPageId: z.string().min(1).max(64).nullable().optional(),
        position: z.string().min(5).max(12),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ pageId: id, parentPageId, position }) =>
      run(() =>
        pages().movePage(
          { pageId: id, parentPageId: parentPageId ?? null, position } as any,
          user,
        ),
      ),
  );

  server.registerTool(
    'move_page_to_space',
    {
      title: 'Move a page to another space',
      description:
        'Moves a page into another space. Requires confirm: true and edit on both spaces.',
      inputSchema: z.object({
        pageId,
        spaceId: z.string().uuid(),
        confirm: z.literal(true),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ pageId: id, spaceId, confirm }) =>
      run(async () => {
        assertConfirm(confirm, 'move_page_to_space');
        const result = await pages().movePageToSpace(
          { pageId: id, spaceId } as any,
          user,
        );
        noteTool(moduleRef, user, 'move_page_to_space', id);
        return result;
      }),
  );

  server.registerTool(
    'duplicate_page',
    {
      title: 'Duplicate a page',
      description: 'Copies a page. Pass spaceId to copy it into another space.',
      inputSchema: z.object({
        pageId,
        spaceId: z.string().uuid().optional(),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ pageId: id, spaceId }) =>
      run(() => pages().duplicatePage({ pageId: id, spaceId } as any, user)),
  );

  server.registerTool(
    'add_comment',
    {
      title: 'Add a comment',
      description: 'Adds a page comment. The text is stored as a paragraph.',
      inputSchema: z.object({
        pageId,
        text: z.string().min(1).max(8000),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ pageId: id, text }) =>
      run(() =>
        comments().create(
          {
            pageId: id,
            content: commentDoc(text),
            type: 'page',
          } as any,
          user,
          workspace,
        ),
      ),
  );

  server.registerTool(
    'reply_comment',
    {
      title: 'Reply to a comment',
      description: 'Replies to a top-level comment. A reply cannot have a reply.',
      inputSchema: z.object({
        pageId,
        parentCommentId: z.string().uuid(),
        text: z.string().min(1).max(8000),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ pageId: id, parentCommentId, text }) =>
      run(() =>
        comments().create(
          {
            pageId: id,
            parentCommentId,
            content: commentDoc(text),
            type: 'page',
          } as any,
          user,
          workspace,
        ),
      ),
  );

  server.registerTool(
    'update_comment',
    {
      title: 'Update a comment',
      description: 'Replaces the text of a comment.',
      inputSchema: z.object({
        commentId: z.string().uuid(),
        text: z.string().min(1).max(8000),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ commentId, text }) =>
      run(() =>
        comments().update(
          { commentId, content: commentDoc(text) } as any,
          user,
          workspace,
        ),
      ),
  );

  server.registerTool(
    'resolve_comment',
    {
      title: 'Resolve a comment',
      description: 'Marks a comment resolved or reopens it.',
      inputSchema: z.object({
        commentId: z.string().uuid(),
        resolved: z.boolean(),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ commentId, resolved }) =>
      run(() =>
        comments().resolve(
          { commentId, resolved } as any,
          user,
          workspace,
        ),
      ),
  );

  server.registerTool(
    'delete_comment',
    {
      title: 'Delete a comment',
      description: 'Deletes a comment. Requires confirm: true.',
      inputSchema: z.object({
        commentId: z.string().uuid(),
        confirm: z.literal(true),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ commentId, confirm }) =>
      run(async () => {
        assertConfirm(confirm, 'delete_comment');
        const result = await comments().delete(
          { commentId } as any,
          user,
          workspace,
        );
        noteTool(moduleRef, user, 'delete_comment', commentId);
        return result;
      }),
  );

  const role = z.enum(['reader', 'writer']);

  server.registerTool(
    'restrict_page',
    {
      title: 'Restrict a page',
      description:
        'Turns on page-level access. People who are not granted access lose the page. Requires confirm: true.',
      inputSchema: z.object({ pageId, confirm: z.literal(true) }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ pageId: id, confirm }) =>
      run(async () => {
        assertConfirm(confirm, 'restrict_page');
        const result = await access().restrict({ pageId: id }, user, workspace);
        noteTool(moduleRef, user, 'restrict_page', id);
        return result;
      }),
  );

  server.registerTool(
    'unrestrict_page',
    {
      title: 'Remove a page restriction',
      description:
        'Returns a page to normal space access. Requires confirm: true.',
      inputSchema: z.object({ pageId, confirm: z.literal(true) }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ pageId: id, confirm }) =>
      run(async () => {
        assertConfirm(confirm, 'unrestrict_page');
        const result = await access().unrestrict(
          { pageId: id },
          user,
          workspace,
        );
        noteTool(moduleRef, user, 'unrestrict_page', id);
        return result;
      }),
  );

  server.registerTool(
    'grant_page_access',
    {
      title: 'Grant page access',
      description:
        'Grants reader or writer on a restricted page. Requires confirm: true.',
      inputSchema: z.object({
        pageId,
        role,
        userIds: z.array(z.string().uuid()).max(50).optional(),
        groupIds: z.array(z.string().uuid()).max(50).optional(),
        confirm: z.literal(true),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ pageId: id, role: pageRole, userIds, groupIds, confirm }) =>
      run(async () => {
        assertConfirm(confirm, 'grant_page_access');
        const result = await access().add(
          { pageId: id, role: pageRole, userIds, groupIds } as any,
          user,
          workspace,
        );
        noteTool(moduleRef, user, 'grant_page_access', id);
        return result;
      }),
  );

  server.registerTool(
    'revoke_page_access',
    {
      title: 'Revoke page access',
      description:
        'Removes one person or group from a restricted page. Requires confirm: true.',
      inputSchema: z.object({
        pageId,
        userId: z.string().uuid().optional(),
        groupId: z.string().uuid().optional(),
        confirm: z.literal(true),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ pageId: id, userId, groupId, confirm }) =>
      run(async () => {
        assertConfirm(confirm, 'revoke_page_access');
        const result = await access().remove(
          { pageId: id, userId, groupId } as any,
          user,
          workspace,
        );
        noteTool(moduleRef, user, 'revoke_page_access', id);
        return result;
      }),
  );

  server.registerTool(
    'set_page_role',
    {
      title: 'Change a page role',
      description:
        'Changes reader or writer for one person or group. Requires confirm: true.',
      inputSchema: z.object({
        pageId,
        role,
        userId: z.string().uuid().optional(),
        groupId: z.string().uuid().optional(),
        confirm: z.literal(true),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ pageId: id, role: pageRole, userId, groupId, confirm }) =>
      run(async () => {
        assertConfirm(confirm, 'set_page_role');
        const result = await access().role(
          { pageId: id, role: pageRole, userId, groupId } as any,
          user,
          workspace,
        );
        noteTool(moduleRef, user, 'set_page_role', id);
        return result;
      }),
  );

  const queryFields = {
    spaceId: z.string().uuid().optional(),
    filters: propertyFilterListSchema.optional(),
    columns: z.array(z.string()).max(40).optional(),
    sort: z
      .object({
        key: z.string().optional(),
        dir: z.enum(['asc', 'desc']).optional(),
      })
      .optional(),
  };

  server.registerTool(
    'create_saved_query',
    {
      title: 'Save a query',
      description: 'Saves a property query for the query page and the query block.',
      inputSchema: z.object({
        name: z.string().min(1).max(200),
        visibility: z.enum(['private', 'space']).optional(),
        ...queryFields,
      }),
      annotations: { readOnlyHint: false },
    },
    async (input) =>
      run(() => saved().create(user, workspace, input as any)),
  );

  server.registerTool(
    'update_saved_query',
    {
      title: 'Update a saved query',
      description: 'Updates a saved query the caller owns.',
      inputSchema: z.object({
        id: z.string().uuid(),
        name: z.string().min(1).max(200).optional(),
        visibility: z.enum(['private', 'space']).optional(),
        ...queryFields,
      }),
      annotations: { readOnlyHint: false },
    },
    async (input) =>
      run(() => saved().update(user, workspace, input as any)),
  );

  server.registerTool(
    'delete_saved_query',
    {
      title: 'Delete a saved query',
      description:
        'Deletes a saved query the caller owns. Query blocks that point at it stop resolving. Requires confirm: true.',
      inputSchema: z.object({
        id: z.string().uuid(),
        confirm: z.literal(true),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id, confirm }) =>
      run(async () => {
        assertConfirm(confirm, 'delete_saved_query');
        const result = await saved().remove(user, workspace, { id } as any);
        noteTool(moduleRef, user, 'delete_saved_query', id);
        return result;
      }),
  );
}
