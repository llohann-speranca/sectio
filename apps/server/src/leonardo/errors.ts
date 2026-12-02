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
  return new BadRequestException({
    code,
    message,
    details,
  } satisfies LeonardoErrorBody);
}

export function leonardoForbidden(
  code: string,
  message: string,
  details?: Record<string, unknown>,
): ForbiddenException {
  return new ForbiddenException({
    code,
    message,
    details,
  } satisfies LeonardoErrorBody);
}

export const LeonardoErrorCode = {
  // Schema / properties
  UNKNOWN_TYPE: 'UNKNOWN_TYPE',
  UNKNOWN_RELATION: 'UNKNOWN_RELATION',
  /** Alias of UNKNOWN_RELATION for one release. */
  UNDECLARED_KEY: 'UNDECLARED_KEY',
  CARDINALITY: 'CARDINALITY',
  UNRESOLVED_TARGET: 'UNRESOLVED_TARGET',
  CYCLE: 'CYCLE',
  SOURCE_REQUIRED: 'SOURCE_REQUIRED',
  OWNER_REQUIRED: 'OWNER_REQUIRED',
  PERSON_CONTACT_REQUIRED: 'PERSON_CONTACT_REQUIRED',
  OWNER_NOT_PERSON: 'OWNER_NOT_PERSON',
  TASK_REF_REQUIRED: 'TASK_REF_REQUIRED',
  DECISION_GROUNDING_REQUIRED: 'DECISION_GROUNDING_REQUIRED',
  ROOT_NOT_HUB: 'ROOT_NOT_HUB',
  MISSING_PARENT: 'MISSING_PARENT',
  CROSS_SPACE_PARENT: 'CROSS_SPACE_PARENT',
  PROVENANCE_REQUIRED: 'PROVENANCE_REQUIRED',
  VERIFY_METHOD_REQUIRED: 'VERIFY_METHOD_REQUIRED',
  INVALID_MONDAY_ITEM: 'INVALID_MONDAY_ITEM',
  INVALID_REF: 'INVALID_REF',
  DUPLICATE_ID: 'DUPLICATE_ID',
  INVALID_PROPERTY_VALUE: 'INVALID_PROPERTY_VALUE',
  PROPERTY_TYPE_MISMATCH: 'PROPERTY_TYPE_MISMATCH',
  FILTER_TYPE_MISMATCH: 'FILTER_TYPE_MISMATCH',
  INVALID_FILTER_VALUE: 'INVALID_FILTER_VALUE',
  SAVED_QUERY_NOT_FOUND: 'SAVED_QUERY_NOT_FOUND',
  SAVED_QUERY_FORBIDDEN: 'SAVED_QUERY_FORBIDDEN',
  // Hub / agents
  HUB_REQUEST_REQUIRED: 'HUB_REQUEST_REQUIRED',
  AGENT_LOGIN_REFUSED: 'AGENT_LOGIN_REFUSED',
  AGENT_SCOPE_EXCEEDS_OWNER: 'AGENT_SCOPE_EXCEEDS_OWNER',
  AGENT_REQUIRED: 'AGENT_REQUIRED',
  // Write ergonomics
  REASON_REQUIRED: 'REASON_REQUIRED',
  REASON_WINDOW_CLOSED: 'REASON_WINDOW_CLOSED',
  CONFIRM_REQUIRED: 'CONFIRM_REQUIRED',
  NO_MATCH: 'NO_MATCH',
  AMBIGUOUS_MATCH: 'AMBIGUOUS_MATCH',
  RATE_LIMITED: 'RATE_LIMITED',
  STALE_WRITE: 'STALE_WRITE',
} as const;
