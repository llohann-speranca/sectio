import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/server';
import { ModuleRef } from '@nestjs/core';
import { errorFromUnknown, successText } from '../mcp/tool-result';
import type { LeonardoMcpCaller } from '../mcp/leonardo-mcp-tools';
import { CurrentController } from './current.controller';

export function registerCurrentTools(
  server: McpServer,
  caller: LeonardoMcpCaller,
  moduleRef: ModuleRef,
) {
  const api = () => moduleRef.get(CurrentController, { strict: false });
  server.registerTool(
    'get_owner',
    {
      title: 'Effective owner',
      description:
        'The page owner, or the nearest ancestor owner the caller can read. ownerInheritedFrom is that ancestor, or null when the page has its own owner.',
      inputSchema: z.object({ pageId: z.string().uuid() }),
      annotations: { readOnlyHint: true },
    },
    async ({ pageId }) => {
      try {
        const result = await api().owner({ pageId } as any, caller.user);
        return successText(JSON.stringify(result), result as any);
      } catch (err) {
        return errorFromUnknown(err);
      }
    },
  );
}
