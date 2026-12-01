// Leonardo overrides/extensions for the LT4 MCP tool surface.
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/server';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { ModuleRef } from '@nestjs/core';
import { PageController } from '../../core/page/page.controller';
import { PropertyService } from '../properties/property.service';
import { PageWriteService } from '../page-write/page-write.service';
import { buildPageEnvelope } from './page-envelope';
import { errorFromUnknown, successText } from './tool-result';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
} from '../errors';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import { AgentService } from '../agents/agent.service';

export type LeonardoMcpCaller = {
  user: User;
  workspace: Workspace;
  canWrite: boolean;
};

const MAX_MARKDOWN = 200_000;

@Injectable()
export class LeonardoMcpTools {
  private pages: PageController;

  constructor(
    private readonly moduleRef: ModuleRef,
    private readonly properties: PropertyService,
    private readonly pageWrite: PageWriteService,
    private readonly environment: EnvironmentService,
    private readonly agents: AgentService,
  ) {}

  private ensurePages() {
    if (!this.pages) {
      this.pages = this.moduleRef.get(PageController, { strict: false });
    }
  }

  /** Register/override Leonardo MCP tools on an existing server. */
  register(server: McpServer, caller: LeonardoMcpCaller) {
    this.ensurePages();
    const { user, workspace } = caller;

    server.registerTool(
      'get_page',
      {
        title: 'Read page',
        description:
          'Returns editable markdown (YAML frontmatter + body) and a separate JSON envelope with pageId/url/updatedAt/sha/canEdit/properties. Never put envelope fields into update_page.',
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

    if (!caller.canWrite) return;

    server.registerTool(
      'update_page',
      {
        title: 'Update page',
        description:
          'Changes title and/or markdown. Modes: append, prepend, replace, str_replace. Frontmatter in markdown is applied to properties. Agents must pass reason. Optional expectedSha for stale-write checks.',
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
          expectedSha: z.string().optional(),
          determination: z.string().optional(),
        }),
        annotations: { readOnlyHint: false, destructiveHint: true },
      },
      async (args) => {
        try {
          await this.assertAgentWrite(caller, args.reason);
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
            } as any,
            user,
          );

          return successText(
            `Updated page "${page.title ?? existing.title}" (pageId: ${existing.id}).`,
            {
              pageId: existing.id,
              determination: args.determination,
              reason: args.reason,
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
          'Creates a page. Markdown frontmatter is applied to properties. Agents must pass reason. Creating a hub requires requested_by and request.',
        inputSchema: z.object({
          spaceId: z.string().uuid(),
          title: z.string().min(1).max(500),
          markdown: z.string().max(MAX_MARKDOWN).optional(),
          parentPageId: z.string().uuid().optional(),
          requested_by: z.string().min(1).max(320).optional(),
          request: z.string().min(1).max(2000).optional(),
          reason: z.string().min(1).max(200).optional(),
          determination: z.string().optional(),
        }),
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async (args) => {
        try {
          await this.assertAgentWrite(caller, args.reason);
          let content = args.markdown;
          if (content) {
            const prepared = await this.pageWrite.prepareMarkdownWrite(
              user,
              workspace.id,
              content,
              { merge: false, requireSources: false, checkIsPartOfChain: false },
            );
            content = prepared.body;
            // Properties applied after create via page controller path when content has FM —
            // pass original markdown so create() can strip + set.
            content = args.markdown;
          }
          const page: any = await this.pages.create(
            {
              spaceId: args.spaceId,
              title: args.title,
              parentPageId: args.parentPageId,
              requestedBy: args.requested_by,
              request: args.request,
              ...(content !== undefined
                ? { content, format: 'markdown' }
                : {}),
              ...(args.reason ? { reason: args.reason } : {}),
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
          'Sets structured frontmatter properties. Keys must be declared. Agents must pass reason. Optional expectedSha.',
        inputSchema: z.object({
          pageId: z.string().min(1).max(64),
          properties: z.record(z.string(), z.unknown()),
          merge: z.boolean().optional(),
          reason: z.string().min(1).max(200).optional(),
          expectedSha: z.string().optional(),
        }),
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async ({ pageId, properties, merge, reason, expectedSha }) => {
        try {
          await this.assertAgentWrite(caller, reason);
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
          });
        } catch (err) {
          return errorFromUnknown(err);
        }
      },
    );
  }

  private async assertAgentWrite(caller: LeonardoMcpCaller, reason?: string) {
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
    if (isAgent && !reason?.trim()) {
      throw leonardoBadRequest(
        LeonardoErrorCode.REASON_REQUIRED,
        'Agent writes require a reason',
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
