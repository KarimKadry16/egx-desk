import { describe, expect, it } from 'vitest';
import raw from '../../demo/data.json';
import {
  checkPurity,
  dealerLines,
  dealerTotal,
  goodPrices,
  isOld,
  keyOf,
  READY,
  readyOf,
  setPrice,
  type DealerPrices,
} from '../../src/calc/dealer';
import { isPiece, items, purity, type Piece } from '../../src/calc/metals';
import type { Data } from '../../src/data/types';
import { addPiece, setPiece } from '../../src/metals';
import { createState, type Context } from '../../src/state';
import { myPortfolio } from '../../src/views/my-portfolio';

const TODAY = '2026-12-24';
const data = () => structuredClone(raw) as unknown as Data;
const coin = (x: Partial<Piece> = {}): Piece => ({ kind: 'coin', what: 'g24', n: 1, g: 10, cur: 'EUR', ...x });
const ready = (id: string) => READY.find((x) => x.id === id)!;
const made = (id: string, x: Partial<Piece> = {}): Piece => {
  const { kind, what, g } = ready(id);
  return { ...{ kind, what, g, type: id, n: 1, cur: 'EUR' }, ...x };
};
const list = (p: Piece[], d = data()) => items(p, d.markets, { EUR: {}, EGP: {} });
const price = (p: number, d = '2026-12-20') => ({ p, d, source: 'Invented dealer' });
function open(metals: Piece[], dealer: DealerPrices = {}, change = (_d: Data) => {}) {
  const d = data();
  change(d);
  const saved: string[] = [];
  const state = createState(d, {
    saved: { metals, dealer },
    save: (x) => void saved.push(...Object.keys(x)),
    saveWatch: () => {},
  });
  const c = { data: d, state } as unknown as Context;
  return {
    c,
    saved,
    text: () =>
      myPortfolio(c)
        .text.replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' '),
  };
}

describe('ready-made pieces', () => {
  it('has all ordered bars and coins, each a valid entry', () => {
    expect(READY.filter((x) => x.kind === 'bar').map((x) => x.g)).toEqual([1, 2, 5, 10, 20, 50, 100]);
    expect(READY.filter((x) => x.kind === 'coin').map((x) => x.id)).toEqual(
      'phil1 phil2 phil4 phil10 kruger ducat1 ducat4 sov sov2'.split(' '),
    );
    for (const x of READY) expect(isPiece(made(x.id))).toBe(true);
    expect(new Set(READY.map((x) => x.id)).size).toBe(READY.length);
  });
  it('contains the fine gold that the mints publish', () => {
    const fine = (id: string) => ready(id).g * purity(made(id)).part;
    expect(fine('phil1')).toBeCloseTo(31.1, 2);
    expect(fine('phil2')).toBeCloseTo(15.55, 2);
    expect(fine('phil4')).toBeCloseTo(7.78, 2);
    expect(fine('phil10')).toBeCloseTo(3.11, 2);
    expect(fine('ducat1')).toBeCloseTo(3.44, 2);
    expect(Math.abs(fine('ducat4') - 13.77)).toBeLessThan(0.01);
    expect(fine('kruger')).toBeCloseTo(31.1035, 3);
    expect(fine('sov')).toBeCloseTo(7.315, 2);
    expect(fine('sov2')).toBeCloseTo(7.315 / 2, 2);
  });
  it('fills in three fields, and is an own entry again after a change', () => {
    const { c } = open([coin({ paid: 300 })]);
    expect(setPiece(c, 0, 'type', 'ducat4')).toBe('');
    expect(c.state.metals[0]).toEqual(made('ducat4', { paid: 300 }));
    expect(setPiece(c, 0, 'n', '3')).toBe('');
    expect(readyOf(c.state.metals[0]!)?.id).toBe('ducat4');
    expect(setPiece(c, 0, 'g', '14')).toBe('');
    expect(c.state.metals[0]).not.toHaveProperty('type');
    setPiece(c, 0, 'type', 'sov');
    setPiece(c, 0, 'type', '');
    expect(c.state.metals[0]).toMatchObject({ what: 'g22', g: 7.98 });
    expect(c.state.metals[0]).not.toHaveProperty('type');
    const form: Record<string, string> = { type: 'sov', kind: 'coin', what: 'g22', n: '1', g: '8', cur: 'EUR' };
    expect(addPiece(c, (k) => form[k] ?? '')).toBe('');
    expect(c.state.metals[1]).not.toHaveProperty('type'); // the grams were changed by hand
  });
});

describe('the hint for the purity', () => {
  it('appears for 24 karat with the weight of a coin that is not pure', () => {
    for (const [g, id] of [
      ...[[3.49, 'ducat1'] as const, [13.96, 'ducat4'] as const, [7.98, 'sov'] as const, [7.99, 'sov'] as const],
      ...[[3.99, 'sov2'] as const, [33.95, 'kruger'] as const, [33.91, 'kruger'] as const],
    ])
      expect(checkPurity(coin({ g }))?.id, String(g)).toBe(id);
  });
  it('stays away from everything else, and changes nothing', () => {
    for (const g of [1, 2, 3.11, 3.5, 4, 5, 8, 10, 14, 20, 31.1, 34, 50])
      expect(checkPurity(coin({ g }))).toBeUndefined();
    expect(checkPurity(coin({ g: 3.49, what: 'g986' }))).toBeUndefined();
    const { text, c, saved } = open([coin({ g: 7.98 })]);
    expect(text()).toContain('Please check the purity.');
    expect(text()).toContain('this coin: Sovereign. It is not pure gold, but 22 karat. Nothing was changed.');
    expect(c.state.metals).toEqual([coin({ g: 7.98 })]);
    expect(saved).toEqual([]);
  });
});

describe('what a dealer would pay', () => {
  it('counts equal pieces together and compares the same pieces', () => {
    const d = data();
    const all = list([made('bar10', { n: 2 }), made('bar10'), made('sov')], d);
    const world = all[0]!.now.EUR!.value * 1.5;
    const lines = dealerLines(all, { bar10: price(320) }, 'EUR', TODAY);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ key: 'bar10', n: 3, dealer: 960 });
    expect(lines[0]!.world).toBeCloseTo(world, 6);
    expect(lines[1]!.dealer).toBeUndefined();
    const t = dealerTotal(lines);
    expect(t).toMatchObject({ used: 1, dealer: 960 });
    expect(t.world).toBeCloseTo(world, 6); // the sovereign without a price is in neither sum
    expect(t.left.map((x) => x.key)).toEqual(['sov']);
  });
  it('uses a price of 30 days, but not of 31', () => {
    expect(isOld(price(1, '2026-11-24'), TODAY)).toBe(false);
    expect(isOld(price(1, '2026-11-23'), TODAY)).toBe(true);
    const [x] = dealerLines(list([made('sov')]), { sov: price(200, '2026-11-23') }, 'EUR', TODAY);
    expect(x).toMatchObject({ old: true });
    expect(x!.dealer).toBeUndefined();
  });
  it('never invents a world price', () => {
    const d = data();
    d.markets.gold.rows = [];
    const lines = dealerLines(list([made('sov')], d), { sov: price(200) }, 'EUR', TODAY);
    expect(lines[0]!.dealer).toBe(200);
    expect(lines[0]).not.toHaveProperty('world');
    expect(dealerTotal(lines)).toMatchObject({ used: 0, dealer: 0 });
  });
  it('keeps own entries with other grams apart', () => {
    expect(keyOf(coin())).toBe('coin-g24-10');
    expect(keyOf(coin({ g: 11 }))).not.toBe(keyOf(coin()));
    expect(keyOf(made('bar10'))).toBe('bar10');
  });
  it('refuses a price without date or source, and removes an empty one', () => {
    const all: DealerPrices = {};
    const x = { p: '300', d: '2026-12-20', source: ' Invented dealer ' };
    expect(setPrice(all, 'sov', { ...x, source: ' ' }, TODAY)).toContain('where the price comes from');
    expect(setPrice(all, 'sov', { ...x, d: '' }, TODAY)).toContain('date');
    expect(setPrice(all, 'sov', { ...x, d: '2026-12-25' }, TODAY)).toContain('future');
    expect(setPrice(all, 'sov', { ...x, p: '-1' }, TODAY)).toContain('above zero');
    expect(all).toEqual({});
    expect(setPrice(all, 'sov', x, TODAY)).toBe('');
    expect(all).toEqual({ sov: price(300) });
    expect(setPrice(all, 'sov', { ...x, p: '' }, TODAY)).toBe('');
    expect(all).toEqual({});
  });
  it('drops damaged saved prices', () => {
    expect(goodPrices({ a: null, b: { p: 'x' }, c: { ...price(5), d: 'x' }, d: price(5) })).toEqual({ d: price(5) });
    for (const x of [null, 'x', 5, []]) expect(goodPrices(x)).toEqual({});
  });
  it('shows both lines, the difference, the total and what is missing', () => {
    const t = open([coin(), made('sov'), made('ducat1')], {
      'coin-g24-10': price(320),
      sov: price(200, '2026-10-01'),
    }).text();
    expect(t).toContain('Value at world price: €333.34.');
    expect(t).toMatch(/What a dealer would pay: €320\.00 , -€13\.34 \(-4\.0%\) against the world price/);
    expect(t).toContain('Invented dealer, 20 December 2026');
    expect(t).toMatch(
      /Left out of both sums: Sovereign \(the price of 1 October 2026 is older than 30 days\); 1 ducat \(no dealer price entered\)\./,
    );
    expect(t).not.toMatch(/NaN|undefined|Infinity|\[object/);
    expect(t).not.toMatch(/Ögussa|Schelhammer|Münze/); // real links only in the owner's own copy
  });
  it('escapes the source', () => {
    const { c } = open([coin()], { 'coin-g24-10': { ...price(320), source: '<img src=x>"' } });
    expect(myPortfolio(c).text).not.toContain('<img src=x>');
  });
});
