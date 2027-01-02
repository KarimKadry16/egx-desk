// Own gold and silver: value at the world price, gains in the currency of the purchase, and one total for each currency
import type { MarketPrices, Markets } from '../data/types';
import { gram, valueOn } from './markets';
import { gains, isDay, purchases, type Index, type Row } from './real';

/** How much of the weight is gold or silver. 24 karat counts as pure. */
export const PURITY = [
  { id: 'g24', metal: 'gold', name: 'Gold, 24 karat', part: 1 },
  { id: 'g986', metal: 'gold', name: 'Gold, 986 of 1,000 (ducat)', part: 0.986 },
  { id: 'g22', metal: 'gold', name: 'Gold, 22 karat', part: 22 / 24 },
  { id: 'g21', metal: 'gold', name: 'Gold, 21 karat', part: 21 / 24 },
  { id: 'g18', metal: 'gold', name: 'Gold, 18 karat', part: 18 / 24 },
  { id: 'g14', metal: 'gold', name: 'Gold, 14 karat', part: 14 / 24 },
  { id: 'g9', metal: 'gold', name: 'Gold, 9 karat', part: 9 / 24 },
  { id: 's999', metal: 'silver', name: 'Silver, 999 of 1,000', part: 0.999 },
  { id: 's925', metal: 'silver', name: 'Silver, 925 of 1,000', part: 0.925 },
  { id: 's900', metal: 'silver', name: 'Silver, 900 of 1,000', part: 0.9 },
  { id: 's835', metal: 'silver', name: 'Silver, 835 of 1,000', part: 0.835 },
  { id: 's800', metal: 'silver', name: 'Silver, 800 of 1,000', part: 0.8 },
] as const;
export const KINDS = { coin: 'Coin', bar: 'Bar', jewellery: 'Jewellery' } as const;
export const CURRENCIES = { EUR: 'Euros', EGP: 'Egyptian pounds' } as const;
export type Currency = keyof typeof CURRENCIES;
export type Metal = 'gold' | 'silver';

/** One purchase of equal pieces. The amounts are for all pieces together, in the currency of the purchase. */
export interface Piece {
  kind: keyof typeof KINDS;
  what: (typeof PURITY)[number]['id'];
  /** a ready-made piece of dealer.ts, as long as kind, purity and grams are not changed */
  type?: string;
  /** number of pieces, and grams of one piece without stones */
  n: number;
  g: number;
  cur: Currency;
  /** "2026-03-15" */
  d?: string;
  /** everything that was paid; making charges and tax are parts of it */
  paid?: number;
  making?: number;
  tax?: number;
}

const positive = (x: unknown) => typeof x === 'number' && isFinite(x) && x > 0;
const amount = (x: unknown) => x === undefined || (typeof x === 'number' && isFinite(x) && x >= 0);
export const purity = (p: Piece) => PURITY.find((x) => x.id === p.what)!;
/** Damaged entries must not stop the page */
export const isPiece = (x: any): x is Piece =>
  !!x &&
  typeof x === 'object' &&
  Object.hasOwn(KINDS, x.kind) &&
  PURITY.some((p) => p.id === x.what) &&
  Object.hasOwn(CURRENCIES, x.cur) &&
  positive(x.n) &&
  Number.isInteger(x.n) &&
  positive(x.g) &&
  (x.type === undefined || typeof x.type === 'string') &&
  (x.d === undefined || isDay(x.d)) &&
  (x.paid === undefined || positive(x.paid)) &&
  amount(x.making) &&
  amount(x.tax) &&
  !(x.paid !== undefined && (x.making ?? 0) + (x.tax ?? 0) > x.paid);

/** Value at the world price. Each currency has its own exchange rate, so neither value depends on the other rate. */
export function worth(p: Piece, m: Markets) {
  const { metal, part } = purity(p);
  const pure = p.n * p.g * part;
  const price = m[metal].rows.at(-1);
  const at = (rates: MarketPrices, euro: boolean) => {
    const rate = price && valueOn(rates.rows, price[0]);
    return rate && { value: pure * gram(price[1], rate[1], euro), one: gram(price[1], rate[1], euro), rate };
  };
  return { metal: metal as Metal, pure, price, EUR: at(m.euro, true), EGP: at(m.pound, false) };
}

export interface Item {
  p: Piece;
  /** its place in the list of entries */
  i: number;
  now: ReturnType<typeof worth>;
  /** in the currency of the purchase */
  value?: number;
  /** only with a value and an amount paid. Without a date it has a gain, but none after inflation. */
  row?: Row;
}
/** Purchases in euros use the price index of Austria, purchases in pounds that of Egypt. They are never mixed. */
export function items(list: Piece[], m: Markets, index: Record<Currency, Index>): Item[] {
  return list.map((p, i) => {
    const now = worth(p, m);
    const value = now[p.cur]?.value;
    const row =
      value !== undefined && p.paid
        ? purchases({ buy: [{ ...(p.d ? { d: p.d } : {}), n: 1, p: p.paid }], div: [] }, value, [], index[p.cur])
            .rows[0]
        : undefined;
    return { p, i, now, ...(value === undefined ? {} : { value }), ...(row ? { row } : {}) };
  });
}
/** Equal pieces bought together are one entry, so entries and pieces are not the same number */
const count = (list: Item[]) => list.reduce((a, x) => a + x.p.n, 0);
/** All purchases in one currency */
export function inCurrency(list: Item[], cur: Currency) {
  const mine = list.filter((x) => x.p.cur === cur);
  const rows = mine.flatMap((x) => x.row ?? []);
  return {
    ...{ cur, list: mine, rows, all: gains(rows) },
    value: mine.reduce((a, x) => a + (x.value ?? 0), 0),
    /** entries without a value today */
    unknown: mine.filter((x) => x.value === undefined).length,
    /** pieces with a value, but without a purchase price: not in the gain */
    unpaid: count(mine.filter((x) => x.value !== undefined && !x.p.paid)),
    /** pieces in the gain, but not in the gain after inflation, by reason */
    noReal: (['date', 'new', 'index'] as const).flatMap((why) => {
      const n = count(mine.filter((x) => x.row?.why === why));
      return n ? [{ why, n }] : [];
    }),
  };
}

/**
 * What there is in each currency: shares only in pounds, metals in the currency of their purchase.
 * Pounds and euros are never added or turned into each other.
 * `noPrice`: there are shares without a price, so the pounds are shown to name what is missing.
 */
export function totals(shares: number, list: Item[], noPrice = false) {
  return (Object.keys(CURRENCIES) as Currency[]).reverse().flatMap((cur) => {
    const mine = list.filter((x) => x.p.cur === cur);
    const metal = (id: Metal) => {
      const all = mine.filter((x) => x.now.metal === id);
      const known = all.filter((x) => x.value !== undefined);
      return {
        id,
        value: known.reduce((a, x) => a + x.value!, 0),
        known: known.length,
        missing: all.length - known.length,
      };
    };
    const own = cur === 'EGP' ? shares : 0;
    const metals = [metal('gold'), metal('silver')];
    if (!own && !mine.length && !(cur === 'EGP' && noPrice)) return [];
    return [{ cur, shares: own, metals, sum: metals.reduce((a, x) => a + x.value, own) }];
  });
}
