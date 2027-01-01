// The box "My gold" on the first page. All pieces and prices here are invented.
import { describe, expect, it } from 'vitest';
import demo from '../../demo/data.json';
import type { Piece } from '../../src/calc/metals';
import type { Data } from '../../src/data/types';
import { createState } from '../../src/state';
import { goldBox } from '../../src/views/gold-box';
import { metalsPart, ownMetals } from '../../src/views/my-metals';
import { overview } from '../../src/views/overview';

const words = (s: string) =>
  s
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,)])/g, '$1');
const row = (d: string, v: number): [string, number] => [d, v];
/** 1 g of gold costs 50 euros or 2,500 pounds; 1 g of silver 1 euro */
function data(change: (d: Data) => void = () => {}) {
  const d = structuredClone(demo) as unknown as Data;
  const m = d.markets;
  Object.assign(m.gold, {
    rows: [row('2025-12-23', 1555.175), row('2026-11-23', 2073.5667), row('2026-12-23', 1943.96875)],
  });
  Object.assign(m.silver, { rows: [row('2026-12-23', 38.879375)] });
  Object.assign(m.euro, { rows: [row('2026-12-23', 1.25)] });
  Object.assign(m.pound, { rows: [row('2026-12-23', 40)] });
  delete m.gold.old;
  delete m.silver.old;
  d.cpiEuro = {
    today: '2026-12-24',
    months: [
      { m: '2026-01', v: 100, seal: '' },
      { m: '2026-11', v: 110, seal: '' },
    ],
    approved: true,
  };
  change(d);
  return d;
}
const piece = (x: Partial<Piece> = {}): Piece => ({
  kind: 'coin',
  what: 'g24',
  n: 1,
  g: 10,
  cur: 'EUR',
  d: '2026-01-10',
  paid: 400,
  ...x,
});
function box(metals: Piece[], d = data(), hide = false) {
  const state = createState(d, {
    saved: { metals, goldBox: hide ? 'hide' : 'show' },
    save: () => {},
    saveWatch: () => {},
  });
  const out = goldBox({ data: d, state });
  return out ? words(out.text) : '';
}

function page(metals: Piece[], d = data()) {
  const state = createState(d, { saved: { metals }, save: () => {}, saveWatch: () => {} });
  const c = { data: d, state };
  const { list, index, waits } = ownMetals(c);
  return words(metalsPart(c, list, index, waits).text);
}

describe('My gold', () => {
  it('shows grams, value with its day, gain, gain after inflation and the change of the price', () => {
    const x = box([piece()]);
    expect(x).toContain('Fine gold: 10 g · bought in euros');
    expect(x).toContain('Value on 23 December 2026 €500.00');
    expect(x).toContain('Gain +25.0% (+€100.00)');
    // 400 euros of January are 440 of November
    expect(x).toContain('Gain after inflation, up to November 2026 +13.6% (+€60.00)');
    expect(x).toMatch(/Gold price in dollars, up to 23 December 2026: one month [-−]6\.3%, one year \+25\.0%\./);
  });
  it('a gift counts in grams and value, not in the gain, and is named', () => {
    const x = box([piece(), piece({ n: 3, g: 2, d: undefined, paid: undefined })]);
    expect(x).toContain('Fine gold: 16 g');
    expect(x).toContain('€800.00');
    expect(x).toContain('Gain +25.0% (+€100.00)');
    expect(x).toContain('3 pieces without a purchase price: counted in grams and value, not in the gain.');
    const gift = box([piece({ d: undefined, paid: undefined })]);
    expect(gift).toContain('1 piece without a purchase price');
    expect(gift).toContain('Gain – no purchase price');
  });
  it('a piece without a date is in the gain, not in the gain after inflation, and both pages say so alike', () => {
    const list = [piece(), piece({ n: 2, g: 5, paid: 300, d: undefined }), piece({ paid: undefined })];
    const x = box(list);
    // 500 + 500 euros, paid 400 + 300; after inflation only the first: 440
    expect(x).toContain('Gain +42.9% (+€300.00)');
    expect(x).toContain('Gain after inflation, up to November 2026 +13.6% (+€60.00)');
    const left = 'Not in the gain after inflation: 2 pieces without a date of purchase.';
    const gift = '1 piece without a purchase price: counted in grams and value, not in the gain.';
    for (const text of [left, gift]) {
      expect(x).toContain(text);
      expect(page(list)).toContain(text);
    }
    expect(page(list)).toContain('+42.9%');
    expect(page(list)).toContain('Paid €700.00, worth €1,000.00 today. Only pieces with a purchase price.');
    const only = box([piece({ d: undefined })]);
    expect(only).toContain('Gain +25.0% (+€100.00)');
    expect(only).toContain('Gain after inflation, up to November 2026 – the reason is below');
    expect(only).toContain('1 piece without a date of purchase');
    // Silver too, and while the price index waits for the check only the missing date is named
    expect(box([piece({ what: 's999', g: 1000, paid: 500, d: undefined })])).toMatch(
      /Gain \+99\.8% .*after inflation – .*1 piece without a date of purchase/,
    );
    const waits = data((d) => (d.cpiEuro!.approved = false));
    expect(box(list, waits)).toContain('the price index waits for your check');
    expect(box(list, waits)).toContain(left);
  });
  it('never adds pounds and euros, and silver has its own line', () => {
    const x = box([piece(), piece({ cur: 'EGP', paid: 20000 }), piece({ what: 's999', g: 100, paid: 80 })]);
    expect(x).toContain('Fine gold: 20 g Bought in euros');
    expect(x).toContain('Bought in Egyptian pounds');
    expect(x).toContain('EGP 25,000');
    expect(x).toContain('Fine silver: 99.90 g');
    expect(x).toContain('Worth €99.90 on 23 December 2026.');
    const gift = box([piece({ what: 's999', paid: undefined })]);
    expect(gift).toContain('No gain, because the purchase price is missing. 1 piece without a purchase price');
    expect(box([piece({ what: 's999' })])).toMatch(/^ ?My silver/);
  });
  it('without price or exchange rate: the grams and the reason, nothing estimated', () => {
    const no = data((d) => Object.assign(d.markets.gold, { rows: [], missing: 'Invented reason.' }));
    const x = box([piece()], no);
    expect(x).toContain('Fine gold: 10 g');
    expect(x).toContain('Value today – Invented reason.');
    expect(x).not.toMatch(/€|%|NaN|undefined/);
    const rate = box(
      [piece()],
      data((d) => (d.markets.euro.rows = [])),
    );
    expect(rate).toContain('No exchange rate for 23 December 2026.');
    expect(rate).not.toMatch(/€|NaN|undefined/);
    const short = box(
      [piece()],
      data((d) => d.markets.gold.rows.splice(0, 2)),
    );
    expect(short).toContain('one month –, one year –. A dash means that no price from that time is stored.');
    expect(
      box(
        [piece()],
        data((d) => delete d.cpiEuro!.approved),
      ),
    ).toContain('the price index waits for your check');
  });
  it('“Hide amounts” leaves no gram and no amount in the page, only percentages', () => {
    const x = box([piece({ g: 12.34, paid: 432.1 }), piece({ what: 's999', g: 77 })], data(), true);
    expect(x).toContain('%');
    expect(x).not.toMatch(/€|EGP|\d g\b|12\.34|432|76\.92/);
  });
  it('no entries or no such part, as on the iPhone: no box', () => {
    expect(box([])).toBe('');
    expect(
      box(
        [piece()],
        data((d) => delete d.METALS),
      ),
    ).toBe('');
    const d = data((x) => delete x.METALS);
    expect(overview({ data: d, state: createState(d) }).text).not.toMatch(/gold-box|My gold/);
    // The demo has invented pieces
    const shown = structuredClone(demo) as unknown as Data;
    expect(overview({ data: shown, state: createState(shown) }).text).toContain('id="gold-box"');
  });
});
