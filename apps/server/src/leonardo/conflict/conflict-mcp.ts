// Agents may open a conflict. They close one only when a person asked.
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/server';
import { ModuleRef } from '@nestjs/core';
import { errorFromUnknown, successText } from '../mcp/tool-result';
import type { LeonardoMcpCaller } from '../mcp/leonardo-mcp-tools';
import { ConflictController } from './conflict.controller';

async function run(fn: () => Promise<unknown>) {
  try {
    const value = await fn();
    return successText(JSON.stringify(value ?? null));
  } catch (err) {
    return errorFromUnknown(err);
  }
}

export function registerConflictTools(
  server: McpServer,
  caller: LeonardoMcpCaller,
  moduleRef: ModuleRef,
) {
  const { user } = caller;
  const api = () => moduleRef.get(ConflictController, { strict: false });

  server.registerTool(
    'list_conflicts',
    {
      title: 'List conflicts',
      description:
        'Conflict pages in one space. Resolved pages are left out unless includeResolved is true. A conflict page does not say which page is right.',
      inputSchema: z.object({
        spaceId: z.string().uuid(),
        includeResolved: z.boolean().optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ spaceId, includeResolved }) =>
      run(() => api().list({ spaceId, includeResolved } as any, user)),
  );

  if (!caller.canWrite) return;

  server.registerTool(
    'open_conflict',
    {
      title: 'Open a conflict',
      description:
        'Records that this page contradicts the named pages. Opens a conflict page under the space Conflicts hub. Detecting a disagreement does not need a person to ask. The tool does not decide which page is right.',
      inputSchema: z.object({
        pageId: z.string().uuid(),
        contradicts: z.array(z.string().min(1)).min(1).max(20),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ pageId, contradicts }) =>
      run(() => api().open({ pageId, contradicts } as any, user)),
  );

  server.registerTool(
    'resolve_conflict',
    {
      title: 'Resolve a conflict',
      description:
        'Closes a conflict page. Requires requested_by (the person who asked) and request (their words). An agent does not resolve a conflict on its own.',
      inputSchema: z.object({
        pageId: z.string().uuid(),
        requested_by: z.string().min(1).max(320),
        request: z.string().min(1).max(2000),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ pageId, requested_by, request }) =>
      run(() =>
        api().resolve(
          {
            pageId,
            requestedBy: requested_by,
            request,
            reason: request,
          } as any,
          user,
        ),
      ),
  );
}
