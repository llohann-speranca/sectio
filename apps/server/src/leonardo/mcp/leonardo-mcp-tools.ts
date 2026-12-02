// Leonardo overrides/extensions for the LT4 MCP tool surface.
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/server';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { ModuleRef } from '@nestjs/core';
import { PageController } from '../../core/page/page.controller';
import { PropertyService } from '../properties/property.service';
import { PageWriteService } from '../page-write/page-write.service';
import { TreeSyncService } from '../tree/tree-sync.service';
import { buildPageEnvelope } from './page-envelope';
import { errorFromUnknown, successText } from './tool-result';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
} from '../errors';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import { AgentService } from '../agents/agent.service';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { ONTOLOGY_GLOSSARY_ID } from '../ontology/ontology';
import {
  QueryRequest,
  SavedQueryService,
} from '../query/saved-query.service';
import { AmendmentService } from '../amend/amendment.service';
import { readAmendPolicy, reasonRequired } from '../amend/amend-reason';
import { propertyFilterListSchema } from '../properties/property-filter.schema';
import { registerPageVerbs } from './page-verb-tools';
import { registerSupersedeTools } from '../supersede/supersede-mcp';
import { registerCurrentTools } from '../current/current-mcp';
import { registerConflictTools } from '../conflict/conflict-mcp';

export type LeonardoMcpCaller = {
  user: User;
  workspace: Workspace;
  canWrite: boolean;
};

const MAX_MARKDOWN = 200_000;

const provenanceSchema = z.object({
  tool: z.string().min(1).max(64),
  host: z.string().min(1).max(200),
  workspace: z.string().min(1).max(500),
  conversationId: z.string().min(1).max(200),
  title: z.string().max(200).optional(),
});

@Injectable()
export class LeonardoMcpTools {
  private pages: PageController;

  constructor(
    private readonly moduleRef: ModuleRef,
    private readonly properties: PropertyService,
    private readonly pageWrite: PageWriteService,
    private readonly environment: EnvironmentService,
    private readonly agents: AgentService,
    private readonly treeSync: TreeSyncService,
    private readonly savedQueries: SavedQueryService,
    private readonly amendments: AmendmentService,
    @InjectKysely() private readonly db: KyselyDB,
  ) {}

  private registerSavedQueries(
    server: McpServer,
    user: User,
    workspace: Workspace,
  ) {
    const filterSchema = propertyFilterListSchema.optional();

    server.registerTool(
      'query_pages',
      {
        title: 'Query pages',
        description:
          'Lists pages by property filters. Superseded pages are left out unless includeSuperseded is true. Decisions, logs, and learned pages are left out unless kinds or scopes asks for them. Uses the same access check as search.',
        inputSchema: z.object({
          spaceId: z.string().uuid().optional(),
          filters: filterSchema,
          sort: z
            .object({
              key: z.string().optional(),
              dir: z.enum(['asc', 'desc']).optional(),
            })
            .optional(),
          columns: z.array(z.string()).max(20).optional(),
          limit: z.number().int().min(1).max(100).optional(),
          offset: z.number().int().min(0).optional(),
          includeSuperseded: z.boolean().optional(),
          includeEnded: z.boolean().optional(),
          kinds: z.array(z.enum(['page', 'decision', 'log'])).optional(),
          scopes: z.array(z.enum(['own', 'learned'])).optional(),
        }),
        annotations: { readOnlyHint: true },
      },
      async (args) => {
        try {
          const result = await this.savedQueries.query(
            user,
            workspace,
            args as QueryRequest,
          );
          return successText(formatQuery(result), result);
        } catch (err) {
          return errorFromUnknown(err);
        }
      },
    );

    server.registerTool(
      'list_saved_queries',
      {
        title: 'List saved queries',
        description:
          'Saved queries the caller owns, plus space-visible queries in spaces they belong to.',
        annotations: { readOnlyHint: true },
      },
      async () => {
        try {
          const result = await this.savedQueries.list(user, workspace);
          return successText(
            result.items
              .map(
                (item) =>
                  `- ${item.name} (${item.id}, ${item.visibility})`,
              )
              .join('\n') || 'No saved queries.',
            result,
          );
        } catch (err) {
          return errorFromUnknown(err);
        }
      },
    );

    server.registerTool(
      'run_saved_query',
      {
        title: 'Run saved query',
        description:
          'Runs a saved query the caller may read. Restricted pages are omitted.',
        inputSchema: z.object({
          id: z.string().uuid(),
          limit: z.number().int().min(1).max(100).optional(),
          offset: z.number().int().min(0).optional(),
        }),
        annotations: { readOnlyHint: true },
      },
      async ({ id, limit, offset }) => {
        try {
          const result = await this.savedQueries.run(
            user,
            workspace,
            id,
            limit,
            offset,
          );
          return successText(formatQuery(result), result);
        } catch (err) {
          return errorFromUnknown(err);
        }
      },
    );
  }

  private registerAmendments(
    server: McpServer,
    user: User,
    workspace: Workspace,
  ) {
    server.registerTool(
      'list_amendments',
      {
        title: 'Amendment register',
        description:
          'Lists versions with their reasons. A page the caller cannot read is left out. Reasons are not part of the page body.',
        inputSchema: z.object({
          spaceId: z.string().uuid().optional(),
          pageId: z.string().optional(),
          userId: z.string().uuid().optional(),
          from: z.string().optional(),
          to: z.string().optional(),
          hasReason: z.boolean().optional(),
          offset: z.number().int().min(0).optional(),
          limit: z.number().int().min(1).max(100).optional(),
        }),
        annotations: { readOnlyHint: true },
      },
      async (args) => {
        try {
          const result = await this.amendments.list(user, workspace.id, args);
          return successText(JSON.stringify(result.items, null, 2), result);
        } catch (err) {
          return errorFromUnknown(err);
        }
      },
    );

    server.registerTool(
      'set_version_reason',
      {
        title: 'Set version reason',
        description:
          'Sets the reason on one version. A contributor can do this within 24 hours. Someone who can read the audit log can do it later.',
        inputSchema: z.object({
          historyId: z.string().uuid(),
          reason: z.string().min(1).max(200),
        }),
      },
      async ({ historyId, reason }) => {
        try {
          const result = await this.amendments.setHistoryReason(
            user,
            historyId,
            reason,
          );
          return successText(`Reason set on ${historyId}.`, result);
        } catch (err) {
          return errorFromUnknown(err);
        }
      },
    );
  }

  private ensurePages() {
    if (!this.pages) {
      this.pages = this.moduleRef.get(PageController, { strict: false });
    }
  }

  /** Register/override Leonardo MCP tools on an existing server. */
  register(server: McpServer, caller: LeonardoMcpCaller) {
    this.ensurePages();
    const { user, workspace } = caller;
    this.registerSavedQueries(server, user, workspace);
    this.registerAmendments(server, user, workspace);
    registerPageVerbs(server, caller, this.moduleRef);
    registerSupersedeTools(server, caller, this.moduleRef);
    registerCurrentTools(server, caller, this.moduleRef);
    registerConflictTools(server, caller, this.moduleRef);

    server.registerTool(
      'get_page',
      {
        title: 'Read page',
        description:
          'Returns editable markdown (YAML frontmatter + body) and a separate JSON envelope with pageId/url/updatedAt/sha/canEdit/properties/kind. Never put envelope fields into update_page. Ontology: ' +
          ONTOLOGY_GLOSSARY_ID,
        inputSchema: z.object({
          pageId: z.string().min(1).max(64),
        }),
        annotations: { readOnlyHint: true },
      },
      async ({ pageId }) => {
        try {
          const page: any = await this.pages.getPage(
            { pageId, format: 'markdown' } as any,
            user,
          );
          if (page.deletedAt) {
            throw leonardoBadRequest('NOT_FOUND', 'Page not found');
          }
          const defs = await this.properties.listDefinitions(workspace.id);
          const props = (page.properties ?? {}) as Record<string, unknown>;
          const body =
            typeof page.content === 'string' ? page.content : '';
          const url = this.pageUrl(page.space?.slug, page.slugId);
          const { envelope, markdown } = buildPageEnvelope({
            pageId: page.id,
            url,
            space: page.space
              ? {
                  id: page.spaceId,
                  name: page.space.name,
                  slug: page.space.slug,
                }
              : { id: page.spaceId },
            updatedAt: page.updatedAt,
            canEdit: caller.canWrite && page.permissions?.canEdit === true,
            properties: props,
            definitions: defs,
            body,
          });
          return successText(markdown, envelope as any);
        } catch (err) {
          return errorFromUnknown(err);
        }
      },
    );

    server.registerTool(
      'get_tree',
      {
        title: 'Space outline',
        description:
          'Returns the page tree for a space (Docmost parent = isPartOf). Depth defaults to 3.',
        inputSchema: z.object({
          spaceId: z.string().uuid(),
          depth: z.number().int().min(0).max(12).optional(),
        }),
        annotations: { readOnlyHint: true },
      },
      async ({ spaceId, depth }) => {
        try {
          const tree = await this.treeSync.getTree(
            workspace.id,
            spaceId,
            depth ?? 3,
          );
          return successText(JSON.stringify(tree, null, 2), { tree });
        } catch (err) {
          return errorFromUnknown(err);
        }
      },
    );

    server.registerTool(
      'get_history',
      {
        title: 'Page write history',
        description:
          'Lists recent page_history rows with reason and provenance (conversations that touched the page).',
        inputSchema: z.object({
          pageId: z.string().min(1).max(64),
          limit: z.number().int().min(1).max(100).optional(),
        }),
        annotations: { readOnlyHint: true },
      },
      async ({ pageId, limit }) => {
        try {
          const result = await this.amendments.historyForPage(
            user,
            pageId,
            limit ?? 20,
          );
          return successText(JSON.stringify(result.items, null, 2), result);
        } catch (err) {
          return errorFromUnknown(err);
        }
      },
    );

    if (!caller.canWrite) return;

    server.registerTool(
      'update_page',
      {
        title: 'Update page',
        description:
          'Changes title and/or markdown. Modes: append, prepend, replace, str_replace. Frontmatter in markdown is applied to properties. Agents must pass reason and provenance.',
        inputSchema: z.object({
          pageId: z.string().min(1).max(64),
          title: z.string().min(1).max(500).optional(),
          markdown: z.string().max(MAX_MARKDOWN).optional(),
          mode: z
            .enum(['append', 'prepend', 'replace', 'str_replace'])
            .default('append'),
          old_string: z.string().optional(),
          new_string: z.string().optional(),
          reason: z.string().min(1).max(200).optional(),
          provenance: provenanceSchema.optional(),
          expectedSha: z.string().optional(),
          determination: z.string().optional(),
        }),
        annotations: { readOnlyHint: false, destructiveHint: true },
      },
      async (args) => {
        try {
          await this.assertAgentWrite(caller, args.reason, args.provenance);
          const existing: any = await this.pages.getPage(
            { pageId: args.pageId, format: 'markdown' } as any,
            user,
          );
          const defs = await this.properties.listDefinitions(workspace.id);
          const currentProps = (existing.properties ?? {}) as Record<
            string,
            unknown
          >;
          const currentBody =
            typeof existing.content === 'string' ? existing.content : '';
          const { markdown: currentMd } = buildPageEnvelope({
            pageId: existing.id,
            updatedAt: existing.updatedAt,
            canEdit: true,
            properties: currentProps,
            definitions: defs,
            body: currentBody,
          });
          if (
            args.expectedSha &&
            this.pageWrite.markdownSha(currentMd) !== args.expectedSha
          ) {
            throw leonardoBadRequest(
              LeonardoErrorCode.STALE_WRITE,
              'Page changed since expectedSha',
              {
                currentSha: this.pageWrite.markdownSha(currentMd),
              },
            );
          }

          let contentMarkdown = args.markdown;
          let operation: 'append' | 'prepend' | 'replace' = 'replace';
          let title = args.title;

          if (args.mode === 'str_replace') {
            if (!args.old_string) {
              throw leonardoBadRequest(
                LeonardoErrorCode.NO_MATCH,
                'old_string is required for str_replace',
              );
            }
            const replaced = this.pageWrite.strReplace(
              currentBody,
              args.old_string,
              args.new_string ?? '',
            );
            contentMarkdown = replaced.body;
            operation = 'replace';
          } else if (args.markdown !== undefined) {
            const prepared = await this.pageWrite.prepareMarkdownWrite(
              user,
              workspace.id,
              args.markdown,
              {
                merge: args.mode !== 'replace',
                existing: currentProps,
                requireSources: false,
              },
            );
            if (Object.keys(prepared.properties).length) {
              await this.properties.setProperties(
                user,
                existing.id,
                prepared.properties,
                { merge: args.mode !== 'replace' },
              );
            }
            contentMarkdown = prepared.body;
            operation = args.mode as 'append' | 'prepend' | 'replace';
          }

          if (title === undefined && contentMarkdown === undefined) {
            throw leonardoBadRequest(
              LeonardoErrorCode.INVALID_PROPERTY_VALUE,
              'Pass title and/or markdown (or str_replace).',
            );
          }

          // Title from frontmatter
          if (
            args.markdown !== undefined &&
            args.mode !== 'str_replace' &&
            title === undefined
          ) {
            const props = (
              await this.properties.getProperties(user, existing.id)
            ).properties;
            if (typeof props.title === 'string' && props.title) {
              title = props.title;
            }
          }

          const page: any = await this.pages.update(
            {
              pageId: existing.id,
              ...(title !== undefined ? { title } : {}),
              ...(contentMarkdown !== undefined
                ? {
                    content: contentMarkdown,
                    format: 'markdown',
                    operation,
                  }
                : {}),
              ...(args.reason ? { reason: args.reason } : {}),
              ...(args.provenance ? { provenance: args.provenance } : {}),
            } as any,
            user,
          );

          return successText(
            `Updated page "${page.title ?? existing.title}" (pageId: ${existing.id}).`,
            {
              pageId: existing.id,
              determination: args.determination,
              reason: args.reason,
              provenance: args.provenance,
            },
          );
        } catch (err) {
          return errorFromUnknown(err);
        }
      },
    );

    server.registerTool(
      'create_page',
      {
        title: 'Create page',
        description:
          'Creates a page. Markdown frontmatter is applied to properties. Agents must pass reason and provenance. Creating a hub requires requested_by and request. Only Hub may omit isPartOf.',
        inputSchema: z.object({
          spaceId: z.string().uuid(),
          title: z.string().min(1).max(500),
          markdown: z.string().max(MAX_MARKDOWN).optional(),
          parentPageId: z.string().uuid().optional(),
          requested_by: z.string().min(1).max(320).optional(),
          request: z.string().min(1).max(2000).optional(),
          reason: z.string().min(1).max(200).optional(),
          provenance: provenanceSchema.optional(),
          determination: z.string().optional(),
        }),
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async (args) => {
        try {
          await this.assertAgentWrite(caller, args.reason, args.provenance);
          let content = args.markdown;
          let parentPageId = args.parentPageId;
          if (content) {
            const prepared = await this.pageWrite.prepareMarkdownWrite(
              user,
              workspace.id,
              content,
              { merge: false, requireSources: false, checkIsPartOfChain: false },
            );
            // Properties applied after create via page controller path when content has FM —
            // pass original markdown so create() can strip + set.
            content = args.markdown;
            if (!parentPageId && prepared.properties) {
              parentPageId =
                (await this.treeSync.resolveParentPageId(
                  workspace.id,
                  args.spaceId,
                  String(prepared.properties.type ?? 'Reference'),
                  prepared.properties.isPartOf,
                  {
                    pageSectioId:
                      typeof prepared.properties.id === 'string'
                        ? prepared.properties.id
                        : undefined,
                  },
                )) ?? undefined;
            }
          }
          const page: any = await this.pages.create(
            {
              spaceId: args.spaceId,
              title: args.title,
              parentPageId,
              requestedBy: args.requested_by,
              request: args.request,
              ...(content !== undefined
                ? { content, format: 'markdown' }
                : {}),
              ...(args.reason ? { reason: args.reason } : {}),
              ...(args.provenance ? { provenance: args.provenance } : {}),
            } as any,
            user,
            workspace,
          );
          const url = this.pageUrl(
            (await this.spaceSlug(user, page.spaceId)) ?? undefined,
            page.slugId,
          );
          return successText(
            `Created page "${page.title}" (pageId: ${page.id}${url ? `, ${url}` : ''}).`,
            {
              pageId: page.id,
              determination: args.determination,
              reason: args.reason,
              provenance: args.provenance,
            },
          );
        } catch (err) {
          return errorFromUnknown(err);
        }
      },
    );

    server.registerTool(
      'set_properties',
      {
        title: 'Set page properties',
        description:
          'Sets structured frontmatter properties. Keys must be declared. Agents must pass reason and provenance. Optional expectedSha.',
        inputSchema: z.object({
          pageId: z.string().min(1).max(64),
          properties: z.record(z.string(), z.unknown()),
          merge: z.boolean().optional(),
          reason: z.string().min(1).max(200).optional(),
          provenance: provenanceSchema.optional(),
          expectedSha: z.string().optional(),
        }),
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async ({ pageId, properties, merge, reason, provenance, expectedSha }) => {
        try {
          await this.assertAgentWrite(caller, reason, provenance);
          if (expectedSha) {
            const existing: any = await this.pages.getPage(
              { pageId, format: 'markdown' } as any,
              user,
            );
            const defs = await this.properties.listDefinitions(workspace.id);
            const { markdown } = buildPageEnvelope({
              pageId: existing.id,
              updatedAt: existing.updatedAt,
              canEdit: true,
              properties: (existing.properties ?? {}) as any,
              definitions: defs,
              body:
                typeof existing.content === 'string' ? existing.content : '',
            });
            if (this.pageWrite.markdownSha(markdown) !== expectedSha) {
              throw leonardoBadRequest(
                LeonardoErrorCode.STALE_WRITE,
                'Page changed since expectedSha',
                { currentSha: this.pageWrite.markdownSha(markdown) },
              );
            }
          }
          if ('kind' in (properties as any)) {
            throw leonardoBadRequest(
              LeonardoErrorCode.UNKNOWN_RELATION,
              'kind is derived from type and cannot be set',
              { keys: ['kind'] },
            );
          }
          const result = await this.properties.setProperties(
            user,
            pageId,
            properties as Record<string, unknown>,
            { merge: merge ?? true },
          );
          return successText(JSON.stringify(result, null, 2), {
            ...result,
            reason,
            provenance,
          });
        } catch (err) {
          return errorFromUnknown(err);
        }
      },
    );

    server.registerTool(
      'verify_page',
      {
        title: 'Verify page',
        description:
          'Marks a page verified. Agents must name method (what was checked) and optionally a check skill URL. Requires reason and provenance.',
        inputSchema: z.object({
          pageId: z.string().min(1).max(64),
          method: z.string().min(1).max(500),
          check: z.string().max(1000).optional(),
          reason: z.string().min(1).max(200).optional(),
          provenance: provenanceSchema.optional(),
        }),
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async (args) => {
        try {
          await this.assertAgentWrite(caller, args.reason, args.provenance);
          if (!args.method?.trim()) {
            throw leonardoBadRequest(
              LeonardoErrorCode.VERIFY_METHOD_REQUIRED,
              'Agent verification requires method (what was checked)',
              { glossary: ONTOLOGY_GLOSSARY_ID },
            );
          }
          const page = await this.db
            .selectFrom('pages')
            .select(['id', 'spaceId', 'workspaceId'])
            .where('id', '=', args.pageId)
            .where('deletedAt', 'is', null)
            .executeTakeFirst();
          if (!page) {
            throw leonardoBadRequest('NOT_FOUND', 'Page not found');
          }
          const now = new Date();
          const expires = new Date(now);
          expires.setDate(expires.getDate() + 90);
          const existing = await this.db
            .selectFrom('pageVerifications')
            .select(['id'])
            .where('pageId', '=', page.id)
            .executeTakeFirst();
          const data = {
            method: args.method,
            check: args.check ?? null,
            agent: true,
            reason: args.reason ?? null,
            provenance: args.provenance ?? null,
          };
          if (existing) {
            await this.db
              .updateTable('pageVerifications')
              .set({
                type: 'expiring',
                verifiedAt: now,
                verifiedById: user.id,
                expiresAt: expires,
                invalidatedAt: null,
                invalidatedById: null,
                data: data as any,
                updatedAt: now,
              } as any)
              .where('id', '=', existing.id)
              .execute();
          } else {
            await this.db
              .insertInto('pageVerifications')
              .values({
                pageId: page.id,
                workspaceId: page.workspaceId,
                spaceId: page.spaceId,
                type: 'expiring',
                periodAmount: 90,
                periodUnit: 'day',
                verifiedAt: now,
                verifiedById: user.id,
                expiresAt: expires,
                creatorId: user.id,
                data: data as any,
              } as any)
              .execute();
          }
          return successText(
            `Verified page ${args.pageId} (${args.method}).`,
            { pageId: args.pageId, method: args.method, verifiedAt: now },
          );
        } catch (err) {
          return errorFromUnknown(err);
        }
      },
    );
  }

  private async assertAgentWrite(
    caller: LeonardoMcpCaller,
    reason?: string,
    provenance?: z.infer<typeof provenanceSchema>,
  ) {
    const requireAgent = this.agents.writesRequireAgent(caller.workspace);
    const isAgent = await this.agents.isAgentUserId(caller.user.id);
    if (requireAgent && !isAgent) {
      // API-key path stamps authType; personal keys blocked when setting on.
      const u = caller.user as any;
      if (u?.authType === 'api_key' || u?.apiKey) {
        throw leonardoBadRequest(
          LeonardoErrorCode.AGENT_REQUIRED,
          'API writes require a commissioned agent key',
        );
      }
    }
    const policy = readAmendPolicy(caller.workspace.settings);
    if (reasonRequired(policy, isAgent) && !reason?.trim()) {
      throw leonardoBadRequest(
        LeonardoErrorCode.REASON_REQUIRED,
        'This write needs a reason',
      );
    }
    if (isAgent && !provenance?.conversationId) {
      throw leonardoBadRequest(
        LeonardoErrorCode.PROVENANCE_REQUIRED,
        'Agent writes require provenance {tool, host, workspace, conversationId}',
        { glossary: ONTOLOGY_GLOSSARY_ID },
      );
    }
  }

  private pageUrl(spaceSlug: string | undefined, slugId: string | undefined) {
    if (!spaceSlug || !slugId) return undefined;
    return `${this.environment.getAppUrl()}/s/${spaceSlug}/p/${slugId}`;
  }

  private async spaceSlug(user: User, spaceId: string) {
    try {
      const { SpaceMemberService } = await import(
        '../../core/space/services/space-member.service'
      );
      const svc = this.moduleRef.get(SpaceMemberService, { strict: false });
      const result = await svc.getUserSpaces(user.id, { limit: 100 } as any);
      const hit = (result.items ?? []).find((s: any) => s.id === spaceId);
      return hit?.slug;
    } catch {
      return undefined;
    }
  }
}

function formatQuery(result: { items: any[] }): string {
  if (!result.items?.length) return 'No pages.';
  return result.items
    .map((item) => `- ${item.title} (pageId: ${item.id})`)
    .join('\n');
}
