import {
  canEditHistoryReason,
  joinAmendNotes,
  readAmendPolicy,
  reasonRequired,
  REASON_EDIT_MS,
  visibleAmendments,
} from './amend-reason';

describe('amend reasons', () => {
  it('joins two editors and keeps the first author', () => {
    const joined = joinAmendNotes([
      {
        userId: 'b',
        name: 'Marina',
        reason: 'second',
        createdAt: '2026-12-02T10:00:00Z',
      },
      {
        userId: 'a',
        name: 'Walter',
        reason: 'first',
        createdAt: '2026-12-02T09:00:00Z',
      },
    ]);
    expect(joined).toEqual({
      reason: 'Walter: first; Marina: second',
      authorId: 'a',
    });
  });

  it('defaults the policy to required for agents', () => {
    expect(readAmendPolicy(undefined)).toBe('required_for_agents');
    expect(reasonRequired('required_for_agents', true)).toBe(true);
    expect(reasonRequired('required_for_agents', false)).toBe(false);
    expect(reasonRequired('optional', true)).toBe(false);
    expect(reasonRequired('required_for_all', false)).toBe(true);
  });

  it('lets a contributor edit for 24 hours and an admin after that', () => {
    const start = new Date('2026-12-01T00:00:00Z');
    const inside = new Date(start.getTime() + REASON_EDIT_MS);
    const outside = new Date(start.getTime() + REASON_EDIT_MS + 1);
    const base = {
      isAdmin: false,
      userId: 'a',
      contributorIds: ['a'],
      windowStart: start,
    };
    expect(canEditHistoryReason({ ...base, now: inside })).toBe(true);
    expect(canEditHistoryReason({ ...base, now: outside })).toBe(false);
    expect(
      canEditHistoryReason({ ...base, userId: 'z', now: inside }),
    ).toBe(false);
    expect(
      canEditHistoryReason({ ...base, isAdmin: true, userId: 'z', now: outside }),
    ).toBe(true);
  });

  it('drops a restricted page from the register', () => {
    const rows = [
      { pageId: 'open', reason: 'shown' },
      { pageId: 'closed', reason: 'secret' },
    ];
    expect(visibleAmendments(rows, ['open'], 25)).toEqual([
      { pageId: 'open', reason: 'shown' },
    ]);
  });
});
