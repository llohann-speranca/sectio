import {
  duePageIds,
  inheritedOwner,
  isStateKey,
  pageIsEnded,
} from './current-rules';

describe('current records', () => {
  const today = '2026-12-02';

  it('hides a page that ended before today and keeps today', () => {
    expect(pageIsEnded({ actualEndDate: '2026-12-01' }, today)).toBe(true);
    expect(pageIsEnded({ actualEndDate: '2026-12-02' }, today)).toBe(false);
    expect(pageIsEnded({ actualEndDate: '2027-01-01' }, today)).toBe(false);
    expect(pageIsEnded({}, today)).toBe(false);
    expect(pageIsEnded({ actualEndDate: 'soon' }, today)).toBe(false);
  });

  it('refuses a key that names a state', () => {
    expect(isStateKey('status')).toBe(true);
    expect(isStateKey('pageStatus')).toBe(true);
    expect(isStateKey('workflow_state')).toBe(true);
    expect(isStateKey('reviewStage')).toBe(true);
    expect(isStateKey('statement')).toBe(false);
    expect(isStateKey('owner')).toBe(false);
  });

  it('inherits the nearest visible ancestor and skips a hidden one', () => {
    expect(
      inheritedOwner([
        { id: 'child', canView: true },
        { id: 'parent', owner: 'person:ada', canView: true },
      ]),
    ).toEqual({ owner: 'person:ada', ownerInheritedFrom: 'parent' });
    expect(
      inheritedOwner([{ id: 'self', owner: 'person:ada', canView: true }]),
    ).toEqual({ owner: 'person:ada', ownerInheritedFrom: null });
    expect(
      inheritedOwner([
        { id: 'child', canView: true },
        { id: 'hidden', owner: 'person:secret', canView: false },
        { id: 'root', owner: 'person:ada', canView: true },
      ]),
    ).toEqual({ owner: 'person:ada', ownerInheritedFrom: 'root' });
  });

  it('notifies a page once on the day it ends', () => {
    const pages = [
      { id: 'today', actualEndDate: today },
      { id: 'yesterday', actualEndDate: '2026-12-01' },
      { id: 'again', actualEndDate: today },
    ];
    expect(duePageIds(pages, today, new Set(['again']))).toEqual(['today']);
  });
});
