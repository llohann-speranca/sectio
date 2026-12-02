// Ended pages and inherited owners. Search uses the same date rule.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATE_TOKENS = new Set(['status', 'state', 'stage']);

export function dateOf(value: unknown): string {
  return typeof value === 'string' && DATE_RE.test(value) ? value : '';
}

export function isStateKey(key: string): boolean {
  const tokens = key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z]+/)
    .map((part) => part.toLowerCase())
    .filter(Boolean);
  return tokens.some((token) => STATE_TOKENS.has(token));
}

/** An end date before today has passed. Today is still current. */
export function pageIsEnded(
  props: { actualEndDate?: unknown } | null | undefined,
  today: string,
): boolean {
  const end = dateOf(props?.actualEndDate);
  return Boolean(end && end < today);
}

export function endsOn(
  props: { actualEndDate?: unknown } | null | undefined,
  day: string,
): boolean {
  return dateOf(props?.actualEndDate) === day;
}

export type OwnerLink = {
  id: string;
  owner?: string;
  canView: boolean;
};

/** Self first, then parents. A hidden ancestor does not lend its owner. */
export function inheritedOwner(chain: OwnerLink[]): {
  owner: string | null;
  ownerInheritedFrom: string | null;
} {
  const self = chain[0]?.id;
  for (const page of chain) {
    if (!page.canView || !page.owner) continue;
    return {
      owner: page.owner,
      ownerInheritedFrom: page.id === self ? null : page.id,
    };
  }
  return { owner: null, ownerInheritedFrom: null };
}

export function duePageIds(
  pages: { id: string; actualEndDate?: unknown }[],
  today: string,
  alreadyNotified: Set<string>,
): string[] {
  return pages
    .filter((page) => endsOn(page, today) && !alreadyNotified.has(page.id))
    .map((page) => page.id);
}
