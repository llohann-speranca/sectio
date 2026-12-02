import { capAllows, monthKey, tokensFromUsage } from './ai-cost';

describe('AI token cap', () => {
  it('refuses a call once the month has reached the cap', () => {
    expect(capAllows(199_999, 200_000)).toBe(true);
    expect(capAllows(200_000, 200_000)).toBe(false);
    expect(tokensFromUsage({ input_tokens: 10, output_tokens: 4 })).toBe(14);
    expect(tokensFromUsage(null)).toBe(0);
    expect(monthKey(new Date('2026-12-02T23:00:00Z'))).toBe('2026-12');
  });
});
