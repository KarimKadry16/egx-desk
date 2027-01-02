// Ready-made pieces with their weight and purity, and what a dealer would pay for the own pieces. Every price is typed
// in by the user. Nothing is loaded and nothing is estimated.
import { OUNCE } from './markets';
import { KINDS, purity, type Currency, type Item, type Piece } from './metals';
import { isDay } from './real';

type Ready = { id: string; name: string } & Pick<Piece, 'kind' | 'what' | 'g'>;
const bar = (g: number): Ready => ({ ...{ id: `bar${g}`, name: `Gold bar, ${g} g` }, kind: 'bar', what: 'g24', g });
const round = (x: number) => Math.round(x * 1e4) / 1e4;
const ounces = (id: string, size: string, part: number): Ready => ({
  ...{ id, name: `Vienna Philharmonic, ${size} oz` },
  ...{ kind: 'coin', what: 'g24', g: round(OUNCE * part) },
});
/**
 * Weights as the mints publish them: the Austrian Mint gives the fine weight of the Philharmonic in ounces and the full
 * weight of the ducats, the Royal Mint the full weight of the sovereigns. The South African Mint says that a Krugerrand
 * contains exactly one ounce of gold and is 11/12 gold, so it weighs 12/11 ounces.
 */
export const READY: readonly Ready[] = [
  ...[1, 2, 5, 10, 20, 50, 100].map(bar),
  ...[ounces('phil1', '1', 1), ounces('phil2', '1/2', 1 / 2), ounces('phil4', '1/4', 1 / 4)],
  ounces('phil10', '1/10', 1 / 10),
  { id: 'kruger', name: 'Krugerrand, 1 oz', kind: 'coin', what: 'g22', g: round((OUNCE * 12) / 11) },
  { id: 'ducat1', name: '1 ducat', kind: 'coin', what: 'g986', g: 3.49 },
  { id: 'ducat4', name: '4 ducats', kind: 'coin', what: 'g986', g: 13.96 },
  { id: 'sov', name: 'Sovereign', kind: 'coin', what: 'g22', g: 7.98 },
  { id: 'sov2', name: 'Half sovereign', kind: 'coin', what: 'g22', g: 3.99 },
];
const same = (a: Pick<Piece, 'kind' | 'what' | 'g'>, b: Ready) => a.kind === b.kind && a.what === b.what && a.g === b.g;
/** The chosen ready-made piece, as long as nobody has changed its fields */
export const readyOf = (p: Partial<Piece>) =>
  READY.find((x) => x.id === p.type && p.kind && p.what && p.g && same(p as Piece, x));

/** Equal pieces have one price. Pieces entered by hand are equal if kind, purity and grams are equal. */
export const keyOf = (p: Piece) => readyOf(p)?.id ?? `${p.kind}-${p.what}-${p.g}`;
export const nameOf = (p: Piece) => readyOf(p)?.name ?? `${KINDS[p.kind]}, ${purity(p).name}, ${p.g} g`;

/** 24 karat, but the weight of a coin that is never pure. Only a hint: nothing is changed. */
export function checkPurity(p: Piece) {
  if (p.what !== 'g24') return undefined;
  // Close enough for rounded grams, but 3.5, 4, 8 and 14 g stay without a hint
  return READY.find((x) => x.what !== 'g24' && Math.abs(p.g / x.g - 1) <= 0.002);
}

/** What a dealer pays for one piece */
export interface DealerPrice {
  p: number;
  /** "2026-12-20" */
  d: string;
  source: string;
}
export type DealerPrices = Record<string, DealerPrice>;
/** Older prices are still shown, but not used */
export const OLD_DAYS = 30;
export const SOURCE_MAX = 80;
const isPrice = (x: any): x is DealerPrice =>
  !!x &&
  typeof x.p === 'number' &&
  isFinite(x.p) &&
  x.p > 0 &&
  isDay(x.d) &&
  typeof x.source === 'string' &&
  !!x.source;
/** Damaged entries must not stop the page */
export const goodPrices = (x: unknown): DealerPrices =>
  Object.fromEntries(Object.entries(x && typeof x === 'object' ? x : {}).filter(([, v]) => isPrice(v)));
export const isOld = (x: DealerPrice, today: string) => (Date.parse(today) - Date.parse(x.d)) / 864e5 > OLD_DAYS;

/** Saves or, with an empty price, removes one price. Returns what is wrong, or nothing. */
export function setPrice(all: DealerPrices, key: string, x: { p: string; d: string; source: string }, today: string) {
  if (x.p.trim() === '') {
    delete all[key];
    return '';
  }
  const next = { p: +x.p, d: x.d, source: x.source.trim() };
  if (!(next.p > 0 && isFinite(next.p))) return 'Enter a price above zero, or leave it empty to remove it.';
  if (!isDay(next.d) || next.d > today) return 'The date is not complete or in the future.';
  if (!next.source) return 'Enter where the price comes from.';
  if (next.source.length > SOURCE_MAX) return `The source can have at most ${SOURCE_MAX} letters.`;
  all[key] = next;
  return '';
}

export interface DealerLine {
  key: string;
  name: string;
  /** number of pieces in all entries of this kind */
  n: number;
  price?: DealerPrice;
  old?: true;
  /** of all these pieces, in the currency of the prices; only with a price that is not too old */
  dealer?: number;
  world?: number;
}
/** One line for each kind of piece */
export function dealerLines(list: Item[], prices: DealerPrices, cur: Currency, today: string): DealerLine[] {
  const keys = [...new Set(list.map((x) => keyOf(x.p)))];
  return keys.map((key) => {
    const mine = list.filter((x) => keyOf(x.p) === key);
    const n = mine.reduce((a, x) => a + x.p.n, 0);
    const price = Object.hasOwn(prices, key) ? prices[key] : undefined;
    const old = !!price && isOld(price, today);
    const values = mine.map((x) => x.now[cur]?.value);
    return {
      ...{ key, name: nameOf(mine[0]!.p), n },
      ...(price ? { price } : {}),
      ...(old ? { old: true as const } : {}),
      ...(price && !old ? { dealer: price.p * n } : {}),
      ...(values.every((v) => v !== undefined) ? { world: values.reduce((a: number, v) => a + v!, 0) } : {}),
    };
  });
}
/** Only kinds with a usable dealer price and a world price, so that both sums cover the same pieces */
export function dealerTotal(lines: DealerLine[]) {
  const used = lines.filter((x) => x.dealer !== undefined && x.world !== undefined);
  const sum = (k: 'dealer' | 'world') => used.reduce((a, x) => a + x[k]!, 0);
  return {
    used: used.length,
    dealer: sum('dealer'),
    world: sum('world'),
    left: lines.filter((x) => !used.includes(x)),
  };
}
