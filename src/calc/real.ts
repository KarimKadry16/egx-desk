// Gains of the own purchases and sales: by price, with dividends, and after inflation.
import type { Holdings } from '../data/types';
import { isMonth } from './inflation.ts';
import { splitFactor, type PriceEvent } from './prices.ts';

/** One purchase, as it was on that day: number of shares and price per share in EGP */
export interface Buy {
  /** "2026-03-15", missing in old entries */
  d?: string;
  n: number;
  p: number;
  /** all fees of the purchase in EGP, only if the price does not contain them already */
  fee?: number;
}
/** What a purchase cost. Without a price the fee alone says nothing. */
export const costOf = (b: Buy) => (b.p > 0 ? b.n * b.p + (b.fee ?? 0) : 0);
/** A dividend as it was received, in EGP */
export interface Paid {
  d: string;
  a: number;
}
/** One sale, as it was on that day. `fee`: all fees and taxes that were taken off, in EGP */
export interface Sell {
  d: string;
  n: number;
  p: number;
  fee?: number;
}
export type Trades = Record<string, { buy: Buy[]; div: Paid[]; sell?: Sell[] }>;
export type Entry = { buy: Buy[]; div: Paid[]; sell: Sell[] };
/** Consumer price index by month: { "2026-10": 100.5 } */
export type Index = Record<string, number>;

export const isDay = (x: unknown): x is string =>
  typeof x === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(x) &&
  !isNaN(Date.parse(x)) &&
  new Date(x).toISOString().startsWith(x);
const positive = (x: unknown): x is number => typeof x === 'number' && isFinite(x) && x > 0;

/** Purchases, dividends and sales of one company. An entry from before the dates existed counts as one purchase. */
export function entries(trades: Trades, hold: Holdings, t: string): Entry {
  const x = Object.hasOwn(trades, t) ? trades[t] : undefined;
  if (!x) {
    const [n = 0, p = 0] = (Object.hasOwn(hold, t) && hold[t]) || [];
    return { buy: positive(n) ? [{ n, p: positive(p) ? p : 0 }] : [], div: [], sell: [] };
  }
  return {
    buy: (Array.isArray(x.buy) ? x.buy : []).filter(
      (b) => positive(b?.n) && b.p >= 0 && (b.d == null || isDay(b.d)) && (b.fee === undefined || b.fee >= 0),
    ),
    div: (Array.isArray(x.div) ? x.div : []).filter((b) => positive(b?.a) && isDay(b.d)),
    sell: (Array.isArray(x.sell) ? x.sell : []).filter(
      (s) => positive(s?.n) && positive(s.p) && isDay(s.d) && goodFee(s),
    ),
  };
}
/** What came in after fees and taxes */
export const received = (s: Sell) => s.n * s.p - (s.fee ?? 0);
export const goodFee = (s: Sell) =>
  s.fee === undefined || (typeof s.fee === 'number' && s.fee >= 0 && received(s) >= 0);
/** Confirmed splits and free shares turn old shares into today's shares. A purchase without a date is taken as it is. */
export const sharesToday = (b: Buy, splits: PriceEvent[] = []) => b.n * (b.d ? splitFactor(b.d, splits) : 1);

/** Shares of one purchase that were sold together */
type Part = { buy: number; sell: number; shares: number };
const TINY = 1e-6;
/**
 * Which shares were sold: always the oldest ones first. A purchase without a date counts as the oldest.
 * All numbers are today's shares. `short`: shares that were sold but never bought until that day.
 */
export function match({ buy, sell }: Pick<Entry, 'buy' | 'sell'>, splits: PriceEvent[] = []) {
  const left = buy.map((b) => sharesToday(b, splits));
  const oldest = buy.map((_, i) => i).sort((a, b) => (buy[a]!.d ?? '').localeCompare(buy[b]!.d ?? '') || a - b);
  const parts: Part[] = [];
  let short = 0;
  const order = sell.map((_, j) => j).sort((a, b) => sell[a]!.d.localeCompare(sell[b]!.d) || a - b);
  for (const j of order) {
    const s = sell[j]!;
    const mine = oldest.filter((i) => left[i]! > 0 && (buy[i]!.d ?? '') <= s.d);
    const had = mine.reduce((a, i) => a + left[i]!, 0);
    let open = s.n * splitFactor(s.d, splits);
    if (open > had + TINY) short += open - had;
    // Free shares can leave a part of one share that nobody received: it goes with the last whole share
    const rest = had - open;
    if (rest < TINY || (rest < 1 && had - Math.floor(had + TINY) > TINY)) open = had;
    for (const i of mine) {
      if (open <= 0) break;
      const shares = Math.min(left[i]!, open);
      parts.push({ buy: i, sell: j, shares });
      left[i] = left[i]! - shares < TINY ? 0 : left[i]! - shares;
      open -= shares;
    }
  }
  return { left, parts, short };
}

/** Number of today's shares and average cost, for the pages that only need these two */
export function owned(trades: Trades, hold: Holdings, splits: (t: string) => PriceEvent[] | undefined): Holdings {
  return Object.fromEntries(
    [...new Set([...Object.keys(hold), ...Object.keys(trades)])].flatMap((t) => {
      const e = entries(trades, hold, t);
      const { left } = match(e, splits(t));
      const n = left.reduce((a, x) => a + x, 0);
      const cost = e.buy.reduce((a, b, i) => a + costOf(b) * (left[i]! / sharesToday(b, splits(t))), 0);
      return n ? [[t, [n, cost / n]]] : [];
    }),
  );
}

export const newest = (index: Index) => Object.keys(index).filter(isMonth).sort().at(-1) ?? '';

/** Why there is no real gain for a purchase */
export type Why = 'date' | 'price' | 'new' | 'index';
export interface Row {
  buy: Buy;
  /** its place in the list of purchases, and for sold shares the sale and its place */
  i: number;
  sold?: { sell: Sell; j: number };
  shares: number;
  cost: number;
  /** worth today, or for sold shares what came in after fees */
  value: number;
  /** its part of the dividends, and each one with its day; `real`: in the money of the newest index month */
  div: number;
  paid: { d: string; a: number; real?: number }[];
  /** the same in the money of the newest index month, and the rise of prices since the purchase */
  real?: { cost: number; value: number; div: number; rise: number };
  why?: Why;
  /** months of the index that were used */
  months: string[];
}

/**
 * Real gain = value today + dividends - cost, all in the money of the newest index month:
 * an amount of an earlier month is multiplied by newest index / index of that month.
 * Later months are missing in the index. They are not estimated.
 * For sold shares the money received takes the place of the value today, also in the money of that month.
 * `rows`: shares still owned. `sold`: shares sold. No share is in both.
 */
export function purchases(
  { buy, div, sell = [] }: { buy: Buy[]; div: Paid[]; sell?: Sell[] },
  price: number,
  splits: PriceEvent[] = [],
  index: Index = {},
) {
  const last = newest(index);
  const { left, parts, short } = match({ buy, sell }, splits);
  const row = (i: number, shares: number, value: number, sold?: Row['sold']): Row => {
    const b = buy[i]!;
    const cost = costOf(b) * (shares / sharesToday(b, splits));
    const m = b.d?.slice(0, 7) ?? '';
    const x: Row = { buy: b, i, ...(sold ? { sold } : {}), shares, cost, value, div: 0, paid: [], months: [] };
    const end = sold?.sell.d.slice(0, 7) ?? last;
    if (!cost) x.why = 'price';
    else if (!b.d) x.why = 'date';
    else if (!last) x.why = 'index';
    else if (m >= last) x.why = 'new';
    else if (!index[m] || (end < last && !index[end])) x.why = 'index';
    else {
      const rise = index[last]! / index[m]!;
      const since = end < last ? index[last]! / index[end]! : 1;
      x.real = { cost: cost * rise, value: value * since, div: 0, rise: (rise - 1) * 100 };
      x.months = [...new Set([m, last, ...(end < last ? [end] : [])])];
    }
    return x;
  };
  const rows = left.flatMap((n, i) => (n ? [row(i, n, n * price)] : []));
  const sold = parts.map((x) => {
    const all = parts.reduce((a, y) => a + (y.sell === x.sell ? y.shares : 0), 0);
    const s = sell[x.sell]!;
    return row(x.buy, x.shares, (received(s) * x.shares) / all, { sell: s, j: x.sell });
  });
  // A dividend belongs to the shares held on that day, each share the same part.
  // If all were sold shortly before, it belongs to the ones sold last: the money often comes some weeks later.
  let unassigned = 0;
  for (const d of div) {
    const bought = [...rows, ...sold].filter((r) => !r.buy.d || r.buy.d <= d.d);
    const owned = bought.filter((r) => !r.sold || r.sold.sell.d >= d.d);
    const final = bought.reduce((a, r) => (r.sold && r.sold.sell.d > a ? r.sold.sell.d : a), '');
    const held = owned.length ? owned : bought.filter((r) => r.sold?.sell.d === final);
    const all = held.reduce((a, r) => a + r.shares, 0);
    if (!all) unassigned += d.a;
    const m = d.d.slice(0, 7);
    for (const r of held) {
      const part = (d.a * r.shares) / all;
      r.div += part;
      const paid: Row['paid'][number] = { d: d.d, a: part };
      r.paid.push(paid);
      if (!r.real) continue;
      if (m >= last) r.real.div += paid.real = part;
      else if (index[m]) {
        r.real.div += paid.real = (part * index[last]!) / index[m]!;
        r.months.push(m);
      } else {
        delete r.real;
        r.why = 'index';
        r.months = [];
      }
    }
  }
  return { rows, sold, unassigned, short };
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
          sum(real, (r) => r.real!.value + r.real!.div),
          sum(real, (r) => r.real!.cost),
        )
      : null,
    /** what was paid for the purchases with a real gain, and how many have none */
    covered: sum(real, (r) => r.cost),
    without: rows.length - real.length,
  };
}
