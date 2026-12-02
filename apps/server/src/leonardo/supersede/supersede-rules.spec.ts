import { BadRequestException } from '@nestjs/common';
import {
  datesConflict,
  linkWouldCycle,
  maskChain,
  orderChain,
  pageIsSuperseded,
  planSupersede,
  planUnsupersede,
  serverOwnedChange,
} from './supersede-rules';

function codeOf(err: unknown): string {
  return (err as BadRequestException).getResponse()['code'];
}

const today = '2026-12-02';

function snap(
  id: string,
  props: Record<string, unknown>,
  parentPageId: string | null = 'parent',
) {
  return { parentPageId, properties: { id, ...props } };
}

describe('supersede rules', () => {
  it('refuses a root, a closed page, a date clash, and a loop', () => {
    const successor = snap('decision:new', {});
    expect(() =>
      planSupersede({
        oldPage: snap('decision:old', {}, null),
        newPage: successor,
        today,
        supersedesOf: () => [],
      }),
    ).toThrow(BadRequestException);
    try {
      planSupersede({
        oldPage: snap('decision:old', {}, null),
        newPage: successor,
        today,
        supersedesOf: () => [],
      });
    } catch (err) {
      expect(codeOf(err)).toBe('UNRESOLVED_TARGET');
    }

    expect(() =>
      planSupersede({
        oldPage: snap('decision:old', { supersededBy: 'decision:other' }),
        newPage: successor,
        today,
        supersedesOf: () => [],
      }),
    ).toThrow(BadRequestException);
    try {
      planSupersede({
        oldPage: snap('decision:old', { actualEndDate: '2026-01-01' }),
        newPage: successor,
        today,
        supersedesOf: () => [],
      });
    } catch (err) {
      expect(codeOf(err)).toBe('SUPERSEDES_CLOSED');
    }

    try {
      planSupersede({
        oldPage: snap('decision:old', { actualEndDate: '2026-12-20' }),
        newPage: snap('decision:new', { actualStartDate: '2026-12-01' }),
        today,
        supersedesOf: () => [],
      });
    } catch (err) {
      expect(codeOf(err)).toBe('SUPERSEDES_DATE_CONFLICT');
    }
    expect(datesConflict({ actualEndDate: '2026-12-20' }, { actualStartDate: '2026-12-01' })).toBe(
      true,
    );

    expect(
      linkWouldCycle('decision:new', 'decision:old', (id) =>
        id === 'decision:old' ? ['decision:mid'] : id === 'decision:mid' ? ['decision:new'] : [],
      ),
    ).toBe(true);
    try {
      planSupersede({
        oldPage: snap('decision:old', {}),
        newPage: successor,
        today,
        supersedesOf: (id) => (id === 'decision:old' ? ['decision:new'] : []),
      });
    } catch (err) {
      expect(codeOf(err)).toBe('CYCLE');
    }
  });

  it('lets the first claim win and closes the second', () => {
    const old = snap('decision:old', {});
    const successor = snap('decision:new', { actualStartDate: '2026-12-10' });
    const first = planSupersede({
      oldPage: old,
      newPage: successor,
      today,
      supersedesOf: () => [],
    });
    expect(first.oldProps.supersededBy).toBe('decision:new');
    expect(first.oldProps.actualEndDate).toBe('2026-12-10');
    expect(first.newProps.supersedes).toEqual(['decision:old']);
    expect(pageIsSuperseded(first.oldProps)).toBe(true);

    expect(() =>
      planSupersede({
        oldPage: { ...old, properties: first.oldProps },
        newPage: snap('decision:later', {}),
        today,
        supersedesOf: () => [],
      }),
    ).toThrow(BadRequestException);
  });

  it('keeps an existing end date and clears only the link', () => {
    const planned = planSupersede({
      oldPage: snap('decision:old', { actualEndDate: '2026-12-20' }),
      newPage: snap('decision:new', { actualStartDate: '2026-12-20' }),
      today,
      supersedesOf: () => [],
    });
    expect(planned.endDate).toBe('2026-12-20');
    const undone = planUnsupersede(planned.oldProps, planned.newProps);
    expect(undone.oldProps.supersededBy).toBeUndefined();
    expect(undone.oldProps.actualEndDate).toBe('2026-12-20');
    expect(undone.newProps.supersedes).toEqual([]);
  });

  it('orders the chain and hides a restricted title', () => {
    const pages = [
      {
        pageId: 'c',
        sectioId: 'page:c',
        title: 'Current',
        canView: true,
        supersedes: ['page:b'],
      },
      {
        pageId: 'b',
        sectioId: 'page:b',
        title: 'Middle',
        canView: false,
        supersededBy: 'page:c',
        supersedes: ['page:a'],
        endedOn: '2026-06-01',
      },
      {
        pageId: 'a',
        sectioId: 'page:a',
        title: 'Oldest',
        canView: true,
        supersededBy: 'page:b',
      },
    ];
    const ordered = orderChain('page:b', pages);
    expect(ordered.map((page) => page.sectioId)).toEqual(['page:a', 'page:b', 'page:c']);
    expect(maskChain(ordered).map((page) => page.title)).toEqual([
      'Oldest',
      'restricted page',
      'Current',
    ]);
    expect(maskChain(ordered)[1]).toEqual({
      pageId: 'b',
      title: 'restricted page',
    });
  });

  it('refuses a direct edit of the inverse and allows the same value', () => {
    expect(
      serverOwnedChange({ title: 'x' }, { supersededBy: 'page:new' }, false),
    ).toBeNull();
    expect(
      serverOwnedChange(
        { supersededBy: 'page:new' },
        { supersededBy: 'page:new' },
        false,
      ),
    ).toBeNull();
    expect(
      serverOwnedChange({ supersededBy: 'page:other' }, { supersededBy: 'page:new' }, false),
    ).toBe('supersededBy');
    expect(serverOwnedChange({}, { supersedes: ['page:old'] }, true)).toBe('supersedes');
  });
});
