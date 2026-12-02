export const REASON_MAX = 200;
export const REASON_EDIT_MS = 24 * 60 * 60 * 1000;

export type AmendReasonPolicy =
  | 'optional'
  | 'required_for_agents'
  | 'required_for_all';

export type AmendNoteInput = {
  userId: string;
  name: string;
  reason: string;
  createdAt: Date | string;
};

export function readAmendPolicy(settings: unknown): AmendReasonPolicy {
  const value = (settings as { amendReasonPolicy?: unknown } | null)
    ?.amendReasonPolicy;
  if (
    value === 'optional' ||
    value === 'required_for_agents' ||
    value === 'required_for_all'
  ) {
    return value;
  }
  return 'required_for_agents';
}

export function reasonRequired(
  policy: AmendReasonPolicy,
  isAgent: boolean,
): boolean {
  if (policy === 'required_for_all') return true;
  if (policy === 'required_for_agents') return isAgent;
  return false;
}

/** Several notes become `name: reason; name: reason`. The first author is kept. */
export function joinAmendNotes(
  notes: AmendNoteInput[],
): { reason: string; authorId: string } | null {
  if (!notes.length) return null;
  const ordered = [...notes].sort(
    (a, b) =>
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  const text = ordered
    .map((note) => `${note.name?.trim() || 'Someone'}: ${note.reason.trim()}`)
    .join('; ')
    .slice(0, REASON_MAX);
  return { reason: text, authorId: ordered[0].userId };
}

/** A restricted page never appears, even when its history row was loaded. */
export function visibleAmendments<T extends { pageId: string }>(
  rows: T[],
  allowedPageIds: Iterable<string>,
  limit: number,
): T[] {
  const allowed = new Set(allowedPageIds);
  return rows.filter((row) => allowed.has(row.pageId)).slice(0, limit);
}

export function canEditHistoryReason(input: {
  isAdmin: boolean;
  userId: string;
  contributorIds?: string[] | null;
  lastUpdatedById?: string | null;
  windowStart: Date;
  now: Date;
}): boolean {
  if (input.isAdmin) return true;
  const involved = new Set(
    [...(input.contributorIds ?? []), input.lastUpdatedById].filter(
      (id): id is string => Boolean(id),
    ),
  );
  if (!involved.has(input.userId)) return false;
  return input.now.getTime() - input.windowStart.getTime() <= REASON_EDIT_MS;
}
