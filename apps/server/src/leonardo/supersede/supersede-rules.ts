// Pure supersession rules. The service applies them inside one transaction.
import {
  LeonardoErrorCode,
  leonardoBadRequest,
} from '../errors';

export type Props = Record<string, unknown>;

const SERVER_OWNED = ['supersededBy', 'supersedes'] as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function asIdList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  return [];
}

export function dateOf(value: unknown): string {
  return typeof value === 'string' && DATE_RE.test(value) ? value : '';
}

function normOwned(value: unknown): string {
  const ids = asIdList(value);
  return ids.length ? JSON.stringify([...ids].sort()) : '';
}

/** A direct edit of the inverse link. The supersede transaction is the writer. */
export function serverOwnedChange(
  incoming: Props,
  existing: Props,
  replace: boolean,
): string | null {
  for (const key of SERVER_OWNED) {
    const mentioned = Object.prototype.hasOwnProperty.call(incoming, key);
    if (!mentioned && !replace) continue;
    const next = mentioned ? incoming[key] : undefined;
    if (normOwned(next) !== normOwned(existing[key])) return key;
  }
  return null;
}

export function refuseServerOwnedEdit(
  incoming: Props,
  existing: Props,
  merge: boolean,
): void {
  const key = serverOwnedChange(incoming, existing, !merge);
  if (!key) return;
  throw leonardoBadRequest(
    LeonardoErrorCode.SUPERSEDED_BY_READONLY,
    `${key} is written by supersede, not by a property edit`,
    { key },
  );
}

export function isSupersedeRoot(page: {
  parentPageId?: string | null;
  properties: Props;
}): boolean {
  if (!page.parentPageId) return true;
  return String(page.properties.type ?? '') === 'Hub';
}

export function supersessionClosed(props: Props, today: string): boolean {
  if (asIdList(props.supersededBy).length > 0) return true;
  const end = dateOf(props.actualEndDate);
  return Boolean(end && end < today);
}

export function datesConflict(oldProps: Props, newProps: Props): boolean {
  const oldEnd = dateOf(oldProps.actualEndDate);
  const newStart = dateOf(newProps.actualStartDate);
  if (!oldEnd || !newStart) return false;
  return newStart < oldEnd;
}

export function endDateFor(oldProps: Props, newProps: Props, today: string): string {
  return dateOf(oldProps.actualEndDate) || dateOf(newProps.actualStartDate) || today;
}

export function linkWouldCycle(
  newSectioId: string,
  oldSectioId: string,
  supersedesOf: (id: string) => string[],
): boolean {
  if (!newSectioId || !oldSectioId || newSectioId === oldSectioId) return true;
  const seen = new Set<string>([oldSectioId]);
  const stack = [...supersedesOf(oldSectioId)];
  let guard = 0;
  while (stack.length > 0 && guard < 64) {
    guard += 1;
    const id = stack.pop() as string;
    if (id === newSectioId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...supersedesOf(id));
  }
  return false;
}

export function pageIsSuperseded(props: Props | null | undefined): boolean {
  return asIdList(props?.supersededBy).length > 0;
}

export type SupersedeSnap = {
  parentPageId?: string | null;
  properties: Props;
};

/** Returns the two property objects to write, or throws a typed refusal. */
export function planSupersede(input: {
  oldPage: SupersedeSnap;
  newPage: SupersedeSnap | null;
  today: string;
  supersedesOf: (id: string) => string[];
}): { oldProps: Props; newProps: Props; endDate: string } {
  if (!input.newPage) {
    throw leonardoBadRequest(
      LeonardoErrorCode.UNRESOLVED_TARGET,
      'The successor page does not exist',
    );
  }
  if (isSupersedeRoot(input.oldPage)) {
    throw leonardoBadRequest(
      LeonardoErrorCode.UNRESOLVED_TARGET,
      'A hub or root page cannot be superseded',
    );
  }
  const oldId = asIdList(input.oldPage.properties.id)[0] ?? '';
  const newId = asIdList(input.newPage.properties.id)[0] ?? '';
  if (!oldId || !newId) {
    throw leonardoBadRequest(
      LeonardoErrorCode.UNRESOLVED_TARGET,
      'Both pages need a stable id before one can supersede the other',
    );
  }
  if (supersessionClosed(input.oldPage.properties, input.today)) {
    throw leonardoBadRequest(
      LeonardoErrorCode.SUPERSEDES_CLOSED,
      'This page already has a successor or has already ended',
    );
  }
  if (datesConflict(input.oldPage.properties, input.newPage.properties)) {
    throw leonardoBadRequest(
      LeonardoErrorCode.SUPERSEDES_DATE_CONFLICT,
      'The successor starts before the page it replaces ends',
    );
  }
  if (linkWouldCycle(newId, oldId, input.supersedesOf)) {
    throw leonardoBadRequest(
      LeonardoErrorCode.CYCLE,
      'Supersede links must not loop',
      { id: newId },
    );
  }
  const endDate = endDateFor(
    input.oldPage.properties,
    input.newPage.properties,
    input.today,
  );
  const supersedes = asIdList(input.newPage.properties.supersedes);
  if (!supersedes.includes(oldId)) supersedes.push(oldId);
  return {
    endDate,
    oldProps: {
      ...input.oldPage.properties,
      supersededBy: newId,
      actualEndDate: dateOf(input.oldPage.properties.actualEndDate) || endDate,
    },
    newProps: { ...input.newPage.properties, supersedes },
  };
}

export function planUnsupersede(oldProps: Props, successorProps: Props | null): {
  oldProps: Props;
  newProps: Props;
} {
  const successor = asIdList(oldProps.supersededBy)[0] ?? '';
  if (!successor) {
    throw leonardoBadRequest(
      LeonardoErrorCode.NO_MATCH,
      'This page has no successor',
    );
  }
  if (!successorProps || asIdList(successorProps.id)[0] !== successor) {
    throw leonardoBadRequest(
      LeonardoErrorCode.UNRESOLVED_TARGET,
      'The successor page does not exist',
    );
  }
  const oldId = asIdList(oldProps.id)[0] ?? '';
  const nextOld = { ...oldProps };
  delete nextOld.supersededBy;
  return {
    oldProps: nextOld,
    newProps: {
      ...successorProps,
      supersedes: asIdList(successorProps.supersedes).filter((id) => id !== oldId),
    },
  };
}

export type ChainPage = {
  pageId: string;
  sectioId: string;
  title: string;
  canView: boolean;
  supersededBy?: string;
  supersedes?: string[];
  endedOn?: string;
};

/** Oldest first, along the successor line through the start page. */
export function orderChain(startSectioId: string, pages: ChainPage[]): ChainPage[] {
  const byId = new Map(pages.map((page) => [page.sectioId, page]));
  const newer: ChainPage[] = [];
  const seen = new Set<string>();
  let cursor = byId.get(startSectioId);
  while (cursor && !seen.has(cursor.sectioId)) {
    seen.add(cursor.sectioId);
    newer.push(cursor);
    const next = cursor.supersededBy;
    if (!next) break;
    cursor = byId.get(next);
  }
  const older: ChainPage[] = [];
  cursor = byId.get(startSectioId);
  while (cursor) {
    const prev = cursor.supersedes?.[0];
    if (!prev || seen.has(prev)) break;
    const page = byId.get(prev);
    if (!page) break;
    seen.add(prev);
    older.push(page);
    cursor = page;
  }
  return [...older.reverse(), ...newer];
}

export function maskChain(pages: ChainPage[]): {
  pageId: string;
  title: string;
  endedOn?: string;
}[] {
  return pages.map((page) =>
    page.canView
      ? { pageId: page.pageId, title: page.title, endedOn: page.endedOn }
      : { pageId: page.pageId, title: 'restricted page' },
  );
}
