import { clausesMention, matchesKind, matchesScope, normalizeKinds } from './kind-scope';

describe('kind and scope', () => {
  it('keeps ordinary pages and leaves decisions, logs, and learned material out', () => {
    expect(matchesKind(null, ['page'])).toBe(true);
    expect(matchesKind('Reference', ['page'])).toBe(true);
    expect(matchesKind('Decision', ['page'])).toBe(false);
    expect(matchesKind('Determination', ['page'])).toBe(false);
    expect(matchesKind('Event', ['page'])).toBe(false);
    expect(matchesKind('Task', ['page'])).toBe(false);
    expect(matchesScope(null, ['own'])).toBe(true);
    expect(matchesScope('own', ['own'])).toBe(true);
    expect(matchesScope('learned', ['own'])).toBe(false);
  });

  it('returns a kind only when it was asked for', () => {
    expect(matchesKind('Decision', ['decision'])).toBe(true);
    expect(matchesKind('Reference', ['decision'])).toBe(false);
    expect(matchesKind('Event', ['page', 'log'])).toBe(true);
    expect(matchesKind('Decision', [])).toBe(false);
    expect(matchesScope('learned', ['own', 'learned'])).toBe(true);
    expect(matchesScope('learned', [])).toBe(false);
  });

  it('does not add the default when the caller already filtered on that key', () => {
    expect(clausesMention([{ key: 'type' }], 'kind')).toBe(false);
    expect(clausesMention([{ any: [{ key: 'kind' }] }], 'kind')).toBe(true);
    expect(normalizeKinds(undefined)).toEqual(['page']);
  });
});
