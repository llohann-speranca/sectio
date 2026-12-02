// Agent tools for supersession. Destructive calls need confirm: true.
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/server';
import { ModuleRef } from '@nestjs/core';
import { errorFromUnknown, successText } from '../mcp/tool-result';
import type { LeonardoMcpCaller } from '../mcp/leonardo-mcp-tools';
import { LeonardoErrorCode, leonardoBadRequest } from '../errors';
import { SupersedeController } from './supersede.controller';

function assertConfirm(confirm: boolean | undefined, tool: string) {
  if (confirm !== true) {
    throw leonardoBadRequest(
      LeonardoErrorCode.CONFIRM_REQUIRED,
      `${tool} replaces a page. Pass confirm: true.`,
    );
  }
}

async function run(fn: () => Promise<unknown>) {
  try {
    const value = await fn();
    return successText(JSON.stringify(value ?? null));
  } catch (err) {
    return errorFromUnknown(err);
  }
}

export function registerSupersedeTools(
  server: McpServer,
  caller: LeonardoMcpCaller,
  moduleRef: ModuleRef,
) {
  const { user, workspace } = caller;
  const api = () => moduleRef.get(SupersedeController, { strict: false });

  server.registerTool(
    'get_supersession_chain',
    {
      title: 'Supersession chain',
      description:
        'Oldest page first. A page the caller cannot read is titled "restricted page".',
      inputSchema: z.object({ pageId: z.string().uuid() }),
      annotations: { readOnlyHint: true },
    },
    async ({ pageId }) => run(() => api().chain({ pageId } as any, user)),
  );

  if (!caller.canWrite) return;

  server.registerTool(
    'supersede_page',
    {
      title: 'Supersede a page',
      description:
        'Marks oldPageId as replaced by an existing page or a new page. One transaction writes both sides. Requires confirm: true and a reason.',
      inputSchema: z.object({
        oldPageId: z.string().uuid(),
        existingNewPageId: z.string().uuid().optional(),
        newPage: z
          .object({
            title: z.string().min(1).max(500),
            spaceId: z.string().uuid(),
            parentPageId: z.string().min(1).max(64).optional(),
            content: z.string().max(200_000).optional(),
          })
          .optional(),
        reason: z.string().min(1).max(200),
        confirm: z.literal(true),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ oldPageId, existingNewPageId, newPage, reason, confirm }) =>
      run(async () => {
        assertConfirm(confirm, 'supersede_page');
        return api().supersedePage(
          { oldPageId, existingNewPageId, newPage, reason } as any,
          user,
          workspace,
        );
      }),
  );

  server.registerTool(
    'unsupersede_page',
    {
      title: 'Clear a supersede link',
      description:
        'Removes the successor link from both pages. Requires confirm: true and a reason.',
      inputSchema: z.object({
        oldPageId: z.string().uuid(),
        reason: z.string().min(1).max(200),
        confirm: z.literal(true),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ oldPageId, reason, confirm }) =>
      run(async () => {
        assertConfirm(confirm, 'unsupersede_page');
        return api().unsupersede(
          { oldPageId, reason } as any,
          user,
          workspace,
        );
      }),
  );
}
