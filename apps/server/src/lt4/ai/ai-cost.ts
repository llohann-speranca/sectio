// A workspace may spend a fixed number of Claude tokens each calendar month.
export const DEFAULT_MONTHLY_TOKEN_CAP = 200_000;

export function monthKey(date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

export function capAllows(used: number, cap: number): boolean {
  return used < cap;
}

export function tokensFromUsage(usage: {
  input_tokens?: number;
  output_tokens?: number;
} | null | undefined): number {
  const input = usage?.input_tokens ?? 0;
  const output = usage?.output_tokens ?? 0;
  if (!Number.isFinite(input) || !Number.isFinite(output)) return 0;
  return Math.max(0, Math.floor(input) + Math.floor(output));
}
