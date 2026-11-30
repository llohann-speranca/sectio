// Leonardo Wiki typed errors (AGPL-3.0 fork of Docmost LT4).
import { BadRequestException, ForbiddenException } from '@nestjs/common';

export type LeonardoErrorBody = {
  code: string;
  message: string;
  details?: Record<string, unknown>;
};

export function leonardoBadRequest(
  code: string,
  message: string,
  details?: Record<string, unknown>,
): BadRequestException {
  return new BadRequestException({ code, message, details } satisfies LeonardoErrorBody);
}

export function leonardoForbidden(
  code: string,
  message: string,
  details?: Record<string, unknown>,
): ForbiddenException {
  return new ForbiddenException({ code, message, details } satisfies LeonardoErrorBody);
}

export const LeonardoErrorCode = {
  UNDECLARED_KEY: 'UNDECLARED_KEY',
  HUB_REQUEST_REQUIRED: 'HUB_REQUEST_REQUIRED',
  INVALID_PROPERTY_VALUE: 'INVALID_PROPERTY_VALUE',
  PROPERTY_TYPE_MISMATCH: 'PROPERTY_TYPE_MISMATCH',
  FILTER_TYPE_MISMATCH: 'FILTER_TYPE_MISMATCH',
  INVALID_FILTER_VALUE: 'INVALID_FILTER_VALUE',
} as const;
