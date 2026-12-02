import {
  conflictFieldChange,
  contradictTargets,
  isOpenConflict,
  pairKey,
  planResolve,
  samePair,
} from './conflict-rules';

describe('conflict rules', () => {
  it('treats a pair as the same in either order', () => {
    expect(pairKey('decision:a', 'decision:b')).toBe(pairKey('decision:b', 'decision:a'));
    expect(samePair(['decision:b', 'decision:a'], 'decision:a', 'decision:b')).toBe(true);
  });

  it('refuses a page that contradicts itself', () => {
    expect(contradictTargets('decision:a', ['decision:a', 'decision:b'])).toEqual({
      targets: ['decision:b'],
      self: true,
    });
  });

  it('an open conflict has both pages and no resolved date', () => {
    expect(
      isOpenConflict({ between: ['decision:a', 'decision:b'], detectedBy: 'declared' }),
    ).toBe(true);
    expect(
      isOpenConflict({
        between: ['decision:a', 'decision:b'],
        detectedBy: 'declared',
        resolvedOn: '2026-12-02',
      }),
    ).toBe(false);
  });

  it('refuses a direct edit of the close fields', () => {
    const existing = { between: ['decision:a', 'decision:b'], detectedBy: 'declared' };
    expect(conflictFieldChange({ resolvedOn: '2026-12-02' }, existing, false)).toBe(
      'resolvedOn',
    );
    expect(conflictFieldChange({ title: 'Note' }, existing, false)).toBeNull();
  });

  it('an agent cannot close a conflict without a person asking', () => {
    expect(() =>
      planResolve({ open: true, viaAgent: true, reason: 'I prefer the newer page' }),
    ).toThrow(/requested_by/);
  });

  it('a person closes with a reason, and a second close is refused', () => {
    const planned = planResolve({ open: true, viaAgent: false, reason: 'Walter confirmed A' });
    expect(planned.reason).toBe('Walter confirmed A');
    expect(() => planResolve({ open: false, viaAgent: false, reason: 'again' })).toThrow(
      /already closed/,
    );
  });
});
