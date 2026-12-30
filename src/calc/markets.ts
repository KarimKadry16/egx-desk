// World prices of gold, silver and oil: changes, highest and lowest, and the price of one gram
import type { DayValue } from '../data/types.ts';

/** Grams in one troy ounce, the unit of the world price */
export const OUNCE = 31.1035;
/** A rate this many days older than the price is not used */
const RATE_DAYS = 5;
const DAY = 864e5;
const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / DAY;

/** The same day some months earlier, or the last day of that month */
export function monthsBefore(day: string, n: number) {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 - n, Math.min(d, last))).toISOString().slice(0, 10);
}
/** The value of that day, or the last one before it, but not an older one than allowed */
export const valueOn = (rows: DayValue[], day: string, most = RATE_DAYS) => {
  const found = rows.findLast((r) => r[0] <= day);
  return found && days(found[0], day) <= most ? found : undefined;
};

/** One gram. The euro rate says how many dollars one euro is, the pound rate how many pounds one dollar is. */
export const gram = (ounce: number, rate: number, euro: boolean) =>
  euro ? ounce / OUNCE / rate : (ounce / OUNCE) * rate;

export type Change = { from: DayValue; percent: number };
export function marketFacts(rows: DayValue[]) {
  const last = rows.at(-1);
  if (!last) return;
  const since = (from: DayValue | undefined): Change | undefined =>
    from && from[0] < last[0] ? { from, percent: (last[1] / from[1] - 1) * 100 } : undefined;
  const start = monthsBefore(last[0], 12);
  const year = rows.filter((r) => r[0] >= start);
  // A free plan can begin a few days later than a full year ago
  const early = valueOn(rows, start) ?? (days(start, rows[0]![0]) <= 7 ? rows[0] : undefined);
  return {
    ...{ last, day: since(rows.at(-2)), month: since(valueOn(rows, monthsBefore(last[0], 1))), year: since(early) },
    high: year.reduce((a, b) => (b[1] > a[1] ? b : a)),
    low: year.reduce((a, b) => (b[1] < a[1] ? b : a)),
    /** first day of the highest and lowest, if there is less than a year */
    short: early ? undefined : rows[0]![0],
  };
}
