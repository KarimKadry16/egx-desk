import type { SharesCount } from '../data/types';

/** One trading day as delivered: date as "2026-12-24" */
export type Row = [date: string, open: number, high: number, low: number, close: number, volume: number];

/**
 * A split or another jump. adjust: a confirmed split, older prices are divided by the ratio.
 * never: not a split, prices stay as they are. ask: the owner has to decide.
 */
export type PriceEvent = { date: string; ratio?: number; status: 'adjust' | 'never' | 'ask'; reason?: string };

const real = (events: PriceEvent[]) => events.filter((e) => e.status === 'adjust' && e.ratio);
/** How many of today's shares one share of that day has become through confirmed splits */
export const splitFactor = (date: string, events: PriceEvent[]) =>
  real(events)
    .filter((e) => date < e.date)
    .reduce((a, e) => a * e.ratio!, 1);

/** Divides the prices before each confirmed split by its ratio. Nothing else changes a price. */
export function adjust(rows: Row[], events: PriceEvent[]): Row[] {
  return rows.map(([date, o, h, l, c, v]) => {
    const k = splitFactor(date, events);
    return [date, o / k, h / k, l / k, c / k, v * k];
  });
}

/** Moves of more than 20% in a day. The exchange normally stops earlier, so they need an explanation. */
export const jumps = (rows: Row[]) =>
  rows.filter((r, i) => i > 0 && Math.abs(r[4] / rows[i - 1]![4] - 1) > 0.201).map((r) => r[0]);

/** Typical (median) value traded a day, EGP, over the last `days` trading days */
export function turnover(rows: Row[], days = 20): number | null {
  const v = rows
    .slice(-days)
    .map((r) => r[4] * r[5])
    .sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
}

/** Limits approved by the owner, EGP a day */
export const THIN = { little: 5e6, veryLittle: 1e6 };
/** A planned amount above this part of a typical day's trading gets a warning, %. Approved by the owner. */
export const TRADE_SHARE = 5;
export const thin = (x: number | null | undefined) =>
  x == null || x >= THIN.little ? null : x < THIN.veryLittle ? 'very little' : 'little';

/**
 * The valuation stops when the number of shares has changed by more than 5% since the company figures.
 * Confirmed splits do not count as a change.
 * `counts`: known numbers of shares, oldest first. Without figures the first known number counts.
 */
export function sharesChanged(
  known: SharesCount[],
  figures?: { date: string; shares: number },
  events: PriceEvent[] = [],
) {
  const today = <T extends { date: string; shares: number }>(c: T): T => ({
    ...c,
    shares: c.shares * splitFactor(c.date, events),
  });
  const counts = known.map(today);
  const base = (figures && today(figures).shares) ?? counts[0]?.shares;
  const from = figures?.date ?? '';
  // The small addition only covers rounding, so that exactly 5% is still allowed
  const large = (x: number) => Math.abs(x / base! - 1) > 0.05 + 1e-9;
  if (!base) return null;
  const later = counts.filter((c) => c.date > from);
  const last = later.at(-1);
  if (!last || !large(last.shares)) return null;
  const since = later.find((c) => large(c.shares))!;
  return { change: (last.shares / base - 1) * 100, date: since.date, reason: since.reason };
}

/** Price against earnings; empty without earnings */
export const priceEarnings = (s: { p: number; eps?: number }) => (s.eps == null ? null : s.p / s.eps);
