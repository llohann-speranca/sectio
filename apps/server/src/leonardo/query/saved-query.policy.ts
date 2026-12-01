export type SavedQueryVisibility = 'private' | 'space';

export type SavedQueryRow = {
  id: string;
  workspaceId: string;
  spaceId: string | null;
  name: string;
  filters: unknown;
  sort: unknown;
  columns: string[] | null;
  ownerId: string;
  visibility: SavedQueryVisibility;
};

/** Who may run or see a saved query. Page rows are still filtered by search. */
export function canReadSavedQuery(
  row: Pick<SavedQueryRow, 'ownerId' | 'visibility' | 'spaceId'>,
  userId: string,
  memberSpaceIds: ReadonlySet<string>,
): boolean {
  if (row.ownerId === userId) return true;
  if (row.visibility !== 'space') return false;
  if (!row.spaceId) return true;
  return memberSpaceIds.has(row.spaceId);
}

export function canEditSavedQuery(
  row: Pick<SavedQueryRow, 'ownerId'>,
  userId: string,
): boolean {
  return row.ownerId === userId;
}
