import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { compose, forPhone } from '../../local/compose';
import { actWorth, worthPage } from '../../local/worth';
import type { Row as Bar } from '../../src/calc/prices';
import type { Trades } from '../../src/calc/real';
import { createState, type Context } from '../../src/state';
import { myPortfolio } from '../../src/views/my-portfolio';
import { sentence } from '../../src/views/worth';
import { bars, world } from '../local/world';
import { purchases, type Buy, type Paid, type Sell } from '../../src/calc/real';
import { deposit, lines, worth, yearly, type DayValue, type Held, type Rate } from '../../src/calc/worth';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
const END = '2026-12-24';
const INDEX = { '2025-01': 100, '2025-12': 110, '2026-06': 115, '2026-11': 120 };
const held = (t: string, buy: Buy[], price: number, div: Paid[] = [], sell: Sell[] = []): Held[] => {
  const x = purchases({ buy, div, sell }, price, [], INDEX);
  return [...x.rows.map((row) => ({ t, row, end: END })), ...x.sold.map((row) => ({ t, row, end: row.sold!.sell.d }))];
};
const CLOSES: DayValue[] = [
  ['2025-01-15', 1000],
  ['2025-12-24', 1200],
  ['2026-06-10', 1260],
  ['2026-12-24', 1500],
];
const RATES: Rate[] = [{ d: '2025-01-01', v: 10 }];

describe('bank deposit', () => {
  it('interest of each night, added at the end of the month', () => {
    // 30 nights from 1 June at 36.5% a year: 0.1% a night on 1,000 = 30; from July on also on these 30
    const rates = [{ d: '2026-01-01', v: 36.5 }];
    expect(deposit(1000, '2026-06-01', '2026-06-11', rates)).toBeCloseTo(1010, 9);
    expect(deposit(1000, '2026-06-01', '2026-07-01', rates)).toBeCloseTo(1030, 9);
    expect(deposit(1000, '2026-06-01', '2026-07-11', rates)).toBeCloseTo(1030 * 1.01, 9);
    expect(deposit(1000, '2026-06-01', '2026-06-01', rates)).toBe(1000);
  });
  it('a new rate counts from its day on', () => {
    const rates = [
      { d: '2026-06-06', v: 73, by: 36.5 },
      { d: '2026-01-01', v: 36.5 },
    ];
    // Five nights at 0.1% and five at 0.2%
    expect(deposit(1000, '2026-06-01', '2026-06-11', rates)).toBeCloseTo(1015, 9);
  });
  it('without the rate of the first day, or with a missing decision in between: nothing', () => {
    expect(deposit(1000, '2025-12-31', '2026-06-11', [{ d: '2026-01-01', v: 20 }])).toBeUndefined();
    const gap = [
      { d: '2026-01-01', v: 21, by: 0 },
      { d: '2026-05-01', v: 19, by: -1 },
    ];
    expect(deposit(1000, '2026-02-01', '2026-06-01', gap)).toBeUndefined();
    expect(deposit(1000, '2026-02-01', '2026-04-01', gap)).toBeGreaterThan(1000);
    expect(deposit(1000, '2026-05-01', '2026-06-01', gap)).toBeGreaterThan(1000);
  });
});

describe('gain per year', () => {
  it('one payment, and two payments on different days', () => {
    expect(
      yearly([
        { d: '2025-01-01', a: -100 },
        { d: '2026-01-01', a: 120 },
      ]),
    ).toBeCloseTo(20, 6);
    expect(
      yearly([
        { d: '2024-01-01', a: -100 },
        { d: '2025-12-31', a: 144 },
      ]),
    ).toBeCloseTo(20, 6);
    // 100 for two years and 100 for one year, both at 10%: 121 + 110
    const two = [
      { d: '2025-01-01', a: -100 },
      { d: '2026-01-01', a: -100 },
      { d: '2027-01-01', a: 231 },
    ];
    expect(yearly(two)).toBeCloseTo(10, 6);
    // A dividend on the way: 100 at 10%, 10 after one year, 110 after two
    const paid = [
      { d: '2025-01-01', a: -100 },
      { d: '2026-01-01', a: 10 },
      { d: '2027-01-01', a: 110 },
    ];
    expect(yearly(paid)).toBeCloseTo(10, 6);
  });
  it('a loss, and a total loss', () => {
    expect(
      yearly([
        { d: '2025-01-01', a: -100 },
        { d: '2026-01-01', a: 50 },
      ]),
    ).toBeCloseTo(-50, 6);
    expect(
      yearly([
        { d: '2025-01-01', a: -100 },
        { d: '2026-01-01', a: 0 },
      ]),
    ).toBeNull();
  });
});

describe('the same money on the same days', () => {
  it('shares, index and deposit, before and after inflation', () => {
    // Paid 1,000, worth 1,300, dividend 115 in June 2026. The index rose by 50%.
    const list = held('XAAA', [{ d: '2025-01-15', n: 100, p: 10 }], 13, [{ d: '2026-06-10', a: 115 }]);
    const x = lines(worth(list, CLOSES, RATES).same);
    expect(x.price).toMatchObject({ amount: 300, pct: 30 });
    expect(x.total!.pct).toBeCloseTo(41.5, 9);
    expect(x.index!.pct).toBeCloseTo(50, 9);
    expect(x.deposit!.amount).toBeCloseTo(deposit(1000, '2025-01-15', END, RATES)! - 1000, 9);
    // In the money of November 2026: paid 1,200; dividend 115 × 120 / 115 = 120
    expect(x.price!.real!.pct).toBeCloseTo((1300 / 1200 - 1) * 100, 9);
    expect(x.total!.real!.pct).toBeCloseTo((1420 / 1200 - 1) * 100, 9);
    expect(x.index!.real!.pct).toBeCloseTo((1500 / 1200 - 1) * 100, 9);
    // 708 days
    expect(x.days).toBe(708);
    expect(x.price!.year).toBeCloseTo((1.3 ** (365 / 708) - 1) * 100, 6);
  });
  it('less than one year on average, counted by amount: no figure per year', () => {
    const day = (d: string, n: number): Buy => ({ d, n, p: 10 });
    const few = lines(worth(held('XAAA', [day('2025-01-15', 1), day('2026-06-10', 99)], 12), CLOSES, RATES).same);
    expect([few.price!.year, few.index!.year, few.deposit!.year, few.total!.real!.year]).toEqual([
      null,
      null,
      null,
      null,
    ]);
    expect(few.price!.pct).toBeCloseTo(20, 9);
    const many = lines(worth(held('XAAA', [day('2025-01-15', 99), day('2026-06-10', 1)], 12), CLOSES, RATES).same);
    expect(many.price!.year).toBeGreaterThan(9);
  });
  it('all lines use the same purchases; the others are named; all together stand separately', () => {
    const list = held(
      'XAAA',
      [
        { d: '2024-11-20', n: 100, p: 5 },
        { d: '2025-01-15', n: 100, p: 10 },
      ],
      13,
    );
    const x = worth(list, CLOSES, [{ d: '2024-01-01', v: 10 }]);
    expect(x.out).toEqual([{ t: 'XAAA', d: '2024-11-20', why: 'index' }]);
    expect(lines(x.same)).toMatchObject({ count: 1, price: { amount: 300 } });
    expect(lines(x.all)).toMatchObject({ count: 2, price: { amount: 1100 }, index: null });
  });
  it('the day before counts for five days, not longer', () => {
    const on = (d: string) => worth(held('XAAA', [{ d, n: 1, p: 10 }], 13), CLOSES, []);
    expect(on('2025-01-20').same).toHaveLength(1);
    expect(on('2025-01-21').same).toHaveLength(0);
  });
  it('without any rate only the index is compared, without both nothing', () => {
    const list = held('XAAA', [{ d: '2025-01-15', n: 100, p: 10 }], 13);
    expect(worth(list, CLOSES, []).sides).toEqual(['index']);
    expect(lines(worth(list, CLOSES, []).same)).toMatchObject({ count: 1, deposit: null });
    expect(worth(list, [], []).same).toEqual([]);
  });
  it('sold shares count until the sale, and the same part of the index is sold', () => {
    const buy = [{ d: '2025-01-15', n: 100, p: 10 }];
    const list = held('XAAA', buy, 13, [], [{ d: '2025-12-24', n: 40, p: 12, fee: 20 }]);
    const x = lines(worth(list, CLOSES, RATES).same);
    // 60 shares: 780. 40 shares: 460 after fees. Index: 600 × 1.5 and 400 × 1.2
    expect(x.price!.amount).toBeCloseTo(780 + 460 - 1000, 9);
    expect(x.index!.amount).toBeCloseTo(900 + 480 - 1000, 9);
  });
  it('fees of a purchase count once, and only if they were entered', () => {
    const one = (fee?: number) =>
      lines(worth(held('XAAA', [{ d: '2025-01-15', n: 100, p: 10, ...(fee ? { fee } : {}) }], 13), CLOSES, RATES).same);
    expect(one().price!.pct).toBeCloseTo(30, 9);
    expect(one(40).price!.pct).toBeCloseTo((1300 / 1040 - 1) * 100, 9);
    // The same money, so also in the index
    expect(one(40).index!.amount).toBeCloseTo(520, 9);
  });
  it('no date, no price, bought after the last price: left out with the reason', () => {
    const list = [
      ...held(
        'XAAA',
        [
          { n: 1, p: 10 },
          { d: '2025-01-15', n: 1, p: 0 },
          { d: '2026-12-27', n: 1, p: 10 },
        ],
        13,
      ),
    ];
    expect(worth(list, CLOSES, RATES).out.map((x) => x.why)).toEqual(['date', 'price', 'new']);
  });
});

describe('the page and the click', () => {
  const NOW = '2026-12-26T10:00:00Z';
  const url = 'https://example.com/index';
  function copy(files: { index?: unknown[]; rate?: unknown[] } = {}, trades: Trades = TRADES) {
    const w = world(['XAAA', 'XBBB'], NOW);
    const rows = (v: number) => bars(END, 80, 50).map((b): Bar => [b.date, v, v, v, v, 1e6]);
    for (const t of ['XAAA', 'XBBB']) w.store.savePrices(t, { loaded: '', rows: rows(13) });
    w.store.savePrices('EGX30', { loaded: '', rows: rows(1500) });
    w.store.changeCpi((f) => (f.months = INDEX));
    w.store.changeSettings({ trades }, '2026-12-26');
    const save = (name: string, x: unknown) => writeFileSync(join(w.dir, 'local', name), JSON.stringify(x));
    save('worth-proposed.json', { index: files.index ?? [] });
    save('cycle-proposed.json', { rate: files.rate ?? [] });
    const part = () => {
      const { data, settings } = compose(w.store, w.api, w.clock.now);
      const html = myPortfolio({
        data,
        state: createState(data, { saved: settings!, save: () => {}, saveWatch: () => {} }),
      } as unknown as Context).text;
      const from = html.indexOf('<section id="worth"');
      return html
        .slice(from, html.indexOf('</section>', from))
        .replace(/<[^>]*>/g, ' ')
        .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))
        .replace(/\s+/g, ' ')
        .replace(/ ([.,;)])/g, '$1');
    };
    const wait = () => worthPage(w.store, w.clock.now).proposed;
    return { ...w, part, wait, confirm: (seal?: string) => actWorth(w.store, w.clock.now, { confirm: seal }) };
  }
  const TRADES: Trades = {
    XAAA: { buy: [{ d: '2025-01-15', n: 100, p: 10 }], div: [{ d: '2026-06-10', a: 115 }] },
    XBBB: { buy: [{ d: '2025-01-15', n: 100, p: 10 }], div: [] },
  };
  const VALUE = { d: '2025-01-15', v: 1000, source: 'Invented paper', url };
  const RATE = { d: '2025-01-01', v: 20, by: 0, source: 'Invented bank', url };

  it('nothing is used before the click, only what was seen is saved, and it is not offered again', () => {
    const w = copy({ index: [VALUE], rate: [RATE] });
    expect(w.part()).toContain('No purchase can be compared yet.');
    expect(w.part()).toContain('EGX30 on 15 Jan 2025: 1,000.00');
    expect(w.confirm('something else')).toBe('Not saved.');
    expect(w.confirm()).toBe('Not saved.');
    expect([w.store.indexOlder(), w.store.cycle().rates]).toEqual([[], []]);
    expect(w.confirm(w.wait()!.seal)).toBe('Saved.');
    expect(w.store.indexOlder()).toEqual([VALUE]);
    expect(w.store.cycle().rates).toEqual([RATE]);
    expect(w.wait()).toBeUndefined();
    expect(w.part()).toContain('Your shares gained less than a bank deposit and the EGX30.');
    expect(w.part()).toContain('All 2 purchases are compared, in all four lines.');
    const one = copy({ index: [VALUE], rate: [RATE] }, { XAAA: TRADES.XAAA! });
    one.confirm(one.wait()!.seal);
    expect(one.part()).toContain('Your one purchase is compared, in all four lines.');
  });
  it('a wrong day, a day that is stored already, no source or no safe link is never offered', () => {
    const bad = [
      { ...VALUE, d: '2025-02-30' },
      { ...VALUE, d: '2025-01-17' }, // a Friday
      { ...VALUE, d: END },
      { ...VALUE, d: '2027-01-03' },
      { ...VALUE, v: 0 },
      { ...VALUE, source: ' ' },
      { ...VALUE, url: 'javascript:alert(1)' },
      { ...VALUE, url: undefined },
    ];
    expect(copy({ index: bad, rate: [{ ...RATE, d: '2027-02-01' }] }).wait()).toBeUndefined();
  });
  it('only the index, only the deposit: the missing one is named and nothing is estimated', () => {
    const a = copy({ index: [VALUE] });
    a.confirm(a.wait()!.seal);
    expect(a.part()).toContain('Your shares gained less than the EGX30.');
    expect(a.part()).toContain('The bank deposit is missing');
    const b = copy({ rate: [RATE] });
    b.confirm(b.wait()!.seal);
    expect(b.part()).toContain('Your shares gained less than a bank deposit.');
    expect(b.part()).toContain('The EGX30 is missing');
  });
  it('a purchase without an index value is named, and all purchases stand in a second table', () => {
    const w = copy(
      { index: [VALUE], rate: [RATE] },
      { ...TRADES, XBBB: { buy: [{ d: '2025-06-15', n: 100, p: 10 }], div: [] } },
    );
    w.confirm(w.wait()!.seal);
    expect(w.part()).toContain(
      '1 of 2 purchases are compared. All four lines are only about these. Left out: XBBB of 15 June 2025 (no index value of that day).',
    );
    expect(w.part()).toContain('All 2 purchases together, without a comparison');
  });
  it('the phone gets no prepared figures', () => {
    const w = copy({ index: [VALUE], rate: [RATE] });
    const page = compose(w.store, w.api, w.clock.now);
    expect(page.data.worth!.proposed).toBeDefined();
    expect(JSON.stringify(forPhone(page).data.worth)).not.toContain('Invented');
  });
});

describe('the sentence', () => {
  const r = (pct: number) => ({ amount: 1, pct, year: null, real: null });
  const say = (total: number, deposit: number | null, price: number, index: number | null) =>
    sentence(
      {
        ...{ count: 1, days: 400, real: 0, total: r(total), price: r(price) },
        ...{ deposit: deposit == null ? null : r(deposit), index: index == null ? null : r(index) },
      },
      'EGX30',
    );
  it('compares the right lines in plain words, and never advises', () => {
    expect(say(10, 20, 8, 5)).toBe('Your shares gained less than a bank deposit, but more than the EGX30.');
    expect(say(30, 20, 28, 5)).toBe('Your shares gained more than a bank deposit and the EGX30.');
    expect(say(20.04, 20, 8, 5)).toBe('Your shares gained about as much as a bank deposit, but more than the EGX30.');
    expect(say(-5, 20, -6, -9)).toBe('Your shares lost money: worse than a bank deposit, but better than the EGX30.');
    expect(say(-5, 20, -6, 9)).toBe('Your shares lost money: worse than a bank deposit and the EGX30.');
    expect(say(5, null, 5, 9)).toBe('Your shares gained less than the EGX30.');
    expect(say(5, null, 5, null)).toBe('');
  });
});
