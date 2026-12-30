// Gains of the own purchases: by price, with dividends, and after inflation. Local mode only.
import type { Holdings } from '../data/types';
import { isMonth } from './inflation';
import { splitFactor, type PriceEvent } from './prices';

/** One purchase, as it was on that day: number of shares and price per share in EGP */
export interface Buy {
  /** "2026-03-15", missing in old entries */
  d?: string;
  n: number;
  p: number;
}
/** A dividend as it was received, in EGP */
export interface Paid {
  d: string;
  a: number;
}
export type Trades = Record<string, { buy: Buy[]; div: Paid[] }>;
/** Consumer price index by month: { "2026-10": 100.5 } */
export type Index = Record<string, number>;

export const isDay = (x: unknown): x is string =>
  typeof x === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(x) &&
  !isNaN(Date.parse(x)) &&
  new Date(x).toISOString().startsWith(x);
const positive = (x: unknown): x is number => typeof x === 'number' && isFinite(x) && x > 0;

/** Purchases and dividends of one company. An entry from before the dates existed counts as one purchase. */
export function entries(trades: Trades, hold: Holdings, t: string): { buy: Buy[]; div: Paid[] } {
  const x = Object.hasOwn(trades, t) ? trades[t] : undefined;
  if (!x) {
    const [n = 0, p = 0] = (Object.hasOwn(hold, t) && hold[t]) || [];
    return { buy: positive(n) ? [{ n, p: positive(p) ? p : 0 }] : [], div: [] };
  }
  return {
    buy: (Array.isArray(x.buy) ? x.buy : []).filter((b) => positive(b?.n) && b.p >= 0 && (b.d == null || isDay(b.d))),
    div: (Array.isArray(x.div) ? x.div : []).filter((b) => positive(b?.a) && isDay(b.d)),
  };
}
/** Confirmed splits and free shares turn old shares into today's shares. A purchase without a date is taken as it is. */
export const sharesToday = (b: Buy, splits: PriceEvent[] = []) => b.n * (b.d ? splitFactor(b.d, splits) : 1);

/** Number of today's shares and average cost, for the pages that only need these two */
export function owned(trades: Trades, hold: Holdings, splits: (t: string) => PriceEvent[] | undefined): Holdings {
  return Object.fromEntries(
    [...new Set([...Object.keys(hold), ...Object.keys(trades)])].flatMap((t) => {
      const { buy } = entries(trades, hold, t);
      const n = buy.reduce((a, b) => a + sharesToday(b, splits(t)), 0);
      return n ? [[t, [n, buy.reduce((a, b) => a + b.n * b.p, 0) / n]]] : [];
    }),
  );
}

export const newest = (index: Index) => Object.keys(index).filter(isMonth).sort().at(-1) ?? '';

/** Why there is no real gain for a purchase */
export type Why = 'date' | 'price' | 'new' | 'index';
export interface Row {
  buy: Buy;
  shares: number;
  cost: number;
  value: number;
  /** its part of the dividends */
  div: number;
  /** cost and dividends in the money of the newest index month, and the rise of prices since the purchase */
  real?: { cost: number; div: number; rise: number };
  why?: Why;
  /** months of the index that were used */
  months: string[];
}

/**
 * Real gain = value today + dividends - cost, all in the money of the newest index month:
 * an amount of an earlier month is multiplied by newest index / index of that month.
 * Later months are missing in the index. They are not estimated.
 */
export function purchases(
  { buy, div }: { buy: Buy[]; div: Paid[] },
  price: number,
  splits: PriceEvent[] = [],
  index: Index = {},
) {
  const last = newest(index);
  const rows = buy.map((b): Row => {
    const shares = sharesToday(b, splits);
    const cost = b.n * b.p;
    const m = b.d?.slice(0, 7) ?? '';
    const x: Row = { buy: b, shares, cost, value: shares * price, div: 0, months: [] };
    if (!cost) x.why = 'price';
    else if (!b.d) x.why = 'date';
    else if (!last) x.why = 'index';
    else if (m >= last) x.why = 'new';
    else if (!index[m]) x.why = 'index';
    else {
      const rise = index[last]! / index[m]!;
      x.real = { cost: cost * rise, div: 0, rise: (rise - 1) * 100 };
      x.months = [m, last];
    }
    return x;
  });
  // A dividend belongs to the shares held on that day, each share the same part
  let unassigned = 0;
  for (const d of div) {
    const held = rows.filter((r) => !r.buy.d || r.buy.d <= d.d);
    const all = held.reduce((a, r) => a + r.shares, 0);
    if (!all) unassigned += d.a;
    const m = d.d.slice(0, 7);
    for (const r of held) {
      const part = (d.a * r.shares) / all;
      r.div += part;
      if (!r.real) continue;
      if (m >= last) r.real.div += part;
      else if (index[m]) {
        r.real.div += (part * index[last]!) / index[m]!;
        r.months.push(m);
      } else {
        delete r.real;
        r.why = 'index';
        r.months = [];
      }
    }
  }
  return { rows, unassigned };
}

const gain = (end: number, cost: number) => ({ amount: end - cost, pct: cost ? (end / cost - 1) * 100 : null });
/** Adds up purchases of one company or of all. The real gain covers only the purchases that have one. */
export function gains(rows: Row[]) {
  // Without a price paid there is no gain
  const priced = rows.filter((r) => r.why !== 'price');
  const sum = (list: Row[], get: (r: Row) => number) => list.reduce((a, r) => a + get(r), 0);
  const real = priced.filter((r) => r.real);
  const cost = sum(priced, (r) => r.cost);
  const value = sum(priced, (r) => r.value);
  const div = sum(priced, (r) => r.div);
  return {
    ...{ cost, value, div },
    price: priced.length ? gain(value, cost) : null,
    total: priced.length ? gain(value + div, cost) : null,
    real: real.length
      ? gain(
          sum(real, (r) => r.value + r.real!.div),
          sum(real, (r) => r.real!.cost),
        )
      : null,
    /** what was paid for the purchases with a real gain, and how many have none */
    covered: sum(real, (r) => r.cost),
    without: rows.length - real.length,
  };
}
