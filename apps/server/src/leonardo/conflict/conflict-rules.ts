// A conflict page records a disagreement. It never says which page is right.
import { LeonardoErrorCode, leonardoBadRequest } from '../errors';

export type Props = Record<string, unknown>;

const OWNED = ['between', 'detectedBy', 'resolvedOn', 'resolvedBy'] as const;

export function asIdList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).map((id) => id.trim()).filter(Boolean);
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  return [];
}

export function pairKey(left: string, right: string): string {
  return [left, right].sort().join('\0');
}

export function sectioId(props: Props | null | undefined): string {
  const id = props?.id;
  return typeof id === 'string' ? id.trim() : '';
}

/** Targets other than the page itself. A self-reference is refused. */
export function contradictTargets(
  selfId: string,
  ids: string[],
): { targets: string[]; self: boolean } {
  const targets: string[] = [];
  let self = false;
  for (const id of ids) {
    if (id === selfId) {
      self = true;
      continue;
    }
    if (!targets.includes(id)) targets.push(id);
  }
  return { targets, self };
}

export function isConflictPage(props: Props | null | undefined): boolean {
  return asIdList(props?.between).length >= 2 && !!String(props?.detectedBy ?? '').trim();
}

export function isOpenConflict(props: Props | null | undefined): boolean {
  return isConflictPage(props) && !String(props?.resolvedOn ?? '').trim();
}

export function samePair(between: unknown, left: string, right: string): boolean {
  const ids = asIdList(between);
  return ids.includes(left) && ids.includes(right);
}

function norm(value: unknown): string {
  const ids = asIdList(value);
  if (ids.length) return JSON.stringify([...ids].sort());
  return typeof value === 'string' ? value.trim() : '';
}

/** between, detectedBy, resolvedOn, and resolvedBy are written by the conflict transaction. */
export function conflictFieldChange(
  incoming: Props,
  existing: Props,
  replace: boolean,
): string | null {
  for (const key of OWNED) {
    const mentioned = Object.prototype.hasOwnProperty.call(incoming, key);
    if (!mentioned && !replace) continue;
    const next = mentioned ? incoming[key] : undefined;
    if (norm(next) !== norm(existing[key])) return key;
  }
  return null;
}

export function refuseConflictFieldEdit(
  incoming: Props,
  existing: Props,
  merge: boolean,
): void {
  const key = conflictFieldChange(incoming, existing, !merge);
  if (!key) return;
  throw leonardoBadRequest(
    LeonardoErrorCode.CONFLICT_FIELDS_READONLY,
    'A conflict page is opened and closed by its own action. Those fields cannot be edited directly.',
    { key },
  );
}

export function planResolve(input: {
  open: boolean;
  viaAgent: boolean;
  requestedBy?: string;
  request?: string;
  reason?: string;
}): { requestedBy: string; request: string; reason: string } {
  if (!input.open) {
    throw leonardoBadRequest(
      LeonardoErrorCode.CONFLICT_CLOSED,
      'This conflict is already closed, or it is not a conflict page.',
    );
  }
  const requestedBy = (input.requestedBy ?? '').trim();
  const request = (input.request ?? '').trim();
  const reason = (input.reason ?? '').trim() || request;
  if (input.viaAgent && (!requestedBy || !request)) {
    throw leonardoBadRequest(
      LeonardoErrorCode.CONFLICT_REQUEST_REQUIRED,
      'An agent closes a conflict only when a person asked. Pass requested_by and request. The agent does not decide which page is right.',
      { fields: ['requested_by', 'request'] },
    );
  }
  if (!reason) {
    throw leonardoBadRequest(
      LeonardoErrorCode.REASON_REQUIRED,
      'Closing a conflict needs a reason.',
    );
  }
  return { requestedBy, request, reason };
}
