// Checks every delivery before it replaces stored prices
import type { Row } from '../src/calc/prices.ts';

/** The first problem, or null if the prices can be used */
export function problem(rows: Row[]): string | null {
  if (!rows.length) return 'no prices were delivered';
  let before = '';
  for (const [date, o, h, l, c, v] of rows) {
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || isNaN(Date.parse(date))) return 'a date is unreadable';
    if (date <= before) return `the days are not in order (${date})`;
    before = date;
    if (![o, h, l, c, v].every((x) => typeof x === 'number' && isFinite(x)) || l <= 0 || v < 0)
      return `a price is missing or not positive (${date})`;
    // Rounding differences of the provider are allowed
    const e = c * 1e-4;
    if (l > c + e || c > h + e || l > o + e || o > h + e) return `low, close and high do not fit together (${date})`;
  }
  return null;
}

/** On days without trading the index repeats the last value. Such rows are not trading days. */
export const withoutRepeats = (rows: Row[]) =>
  rows.filter((r, i) => !(i && r[1] === r[4] && r[2] === r[4] && r[3] === r[4] && r[4] === rows[i - 1]![4]));

/**
 * Adds new days to the stored ones. The last five stored days may still be corrected by the provider.
 * Older prices must not change; if they do, the stored prices stay and the day is reported.
 */
export function merge(stored: Row[], fresh: Row[]): { rows: Row[] } | { changed: string } {
  const all = new Map(stored.map((r) => [r[0], r]));
  const settled = new Set(stored.slice(0, -5).map((r) => r[0]));
  for (const r of fresh) {
    const old = all.get(r[0]);
    if (old && settled.has(r[0])) {
      if (Math.abs(r[4] / old[4] - 1) > 0.005) return { changed: r[0] };
    } else all.set(r[0], r);
  }
  return { rows: [...all.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1)) };
}
