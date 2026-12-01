// Map Nest/Leonardo errors to MCP tool results with { code, message, details }.
import {
  ForbiddenException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { LeonardoErrorBody } from '../errors';

export type McpToolResult = {
  content: { type: 'text'; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

export function successText(
  text: string,
  structured?: Record<string, unknown>,
): McpToolResult {
  return {
    content: [{ type: 'text', text }],
    ...(structured ? { structuredContent: structured } : {}),
  };
}

export function errorFromUnknown(err: unknown): McpToolResult {
  const body = extractErrorBody(err);
  return {
    content: [{ type: 'text', text: JSON.stringify(body) }],
    structuredContent: body,
    isError: true,
  };
}

export function extractErrorBody(err: unknown): LeonardoErrorBody {
  if (err && typeof err === 'object' && 'getResponse' in (err as any)) {
    const http = err as HttpException;
    const res: any = http.getResponse();
    if (res && typeof res === 'object' && res.code) {
      return {
        code: String(res.code),
        message: String(res.message ?? http.message),
        details: res.details,
      };
    }
    const msg = typeof res === 'string' ? res : res?.message;
    const message = Array.isArray(msg)
      ? msg.join(', ')
      : String(msg ?? http.message);
    if (err instanceof ForbiddenException) {
      return { code: 'FORBIDDEN', message };
    }
    if (err instanceof NotFoundException) {
      return { code: 'NOT_FOUND', message };
    }
    return { code: 'HTTP_ERROR', message };
  }
  if (err instanceof Error) {
    return { code: 'INTERNAL', message: err.message };
  }
  return { code: 'INTERNAL', message: 'Internal error' };
}
