import { canEditSavedQuery, canReadSavedQuery } from './saved-query.policy';

const row = {
  ownerId: 'owner',
  visibility: 'space' as const,
  spaceId: 'space-a',
};

describe('saved query visibility', () => {
  it('lets the owner read and edit a private query', () => {
    const privateRow = { ...row, visibility: 'private' as const };
    expect(canReadSavedQuery(privateRow, 'owner', new Set())).toBe(true);
    expect(canEditSavedQuery(privateRow, 'owner')).toBe(true);
    expect(canReadSavedQuery(privateRow, 'other', new Set(['space-a']))).toBe(
      false,
    );
  });

  it('lets a space member read a space query and not edit it', () => {
    expect(canReadSavedQuery(row, 'other', new Set(['space-a']))).toBe(true);
    expect(canReadSavedQuery(row, 'other', new Set(['space-b']))).toBe(false);
    expect(canEditSavedQuery(row, 'other')).toBe(false);
  });

  it('lets any workspace member read a space query with no space', () => {
    expect(
      canReadSavedQuery({ ...row, spaceId: null }, 'other', new Set()),
    ).toBe(true);
  });
});
