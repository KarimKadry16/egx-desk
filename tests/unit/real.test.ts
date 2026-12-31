import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compose } from '../../local/compose.ts';
import { Cpi, cpiSeal, readIndex } from '../../local/cpi.ts';
import { entries, gains, isDay, match, newest, owned, purchases, type Trades } from '../../src/calc/real.ts';
import type { Row } from '../../src/calc/prices.ts';
import type { Settings } from '../../src/state.ts';
import { createState, type Context } from '../../src/state.ts';
import { add, change, setField } from '../../src/trades.ts';
import { groups } from '../../src/views/groups.ts';
import { inflationNote } from '../../src/views/gain-parts.ts';
import { book, myPortfolio } from '../../src/views/my-portfolio.ts';
import { overview } from '../../src/views/overview.ts';
import { bars, world } from '../local/world.ts';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
const NOW = '2026-12-26T10:00:00Z';
const plain = (x: { text: string }) =>
  x.text
    .replace(/<[^>]*>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))
    .replace(/\s+/g, ' ');

// Index 100 in January, 110 in June, 120 in October: easy to check by hand
const INDEX = { '2026-01': 100, '2026-06': 110, '2026-10': 120 };
const SPLIT = [{ date: '2026-07-20', ratio: 2, status: 'adjust' as const }];

describe('gains of purchases', () => {
  it('one purchase: by price, with dividends and after inflation', () => {
    // Paid 100 × 10 = 1,000. Worth 100 × 15 = 1,500. Dividend 110 in June.
    const buy = [{ d: '2026-01-15', n: 100, p: 10 }];
    const { rows } = purchases({ buy, div: [{ d: '2026-06-10', a: 110 }] }, 15, [], INDEX);
    const g = gains(rows);
    expect(g.price).toEqual({ amount: 500, pct: 50 });
    expect(g.total!.amount).toBe(610);
    expect(g.total!.pct).toBeCloseTo(61);
    // In money of October: cost 1,000 × 1.2 = 1,200; dividend 110 × 120 / 110 = 120; gain 1,500 + 120 - 1,200 = 420
    expect(g.real!.amount).toBeCloseTo(420);
    expect(g.real!.pct).toBeCloseTo(35);
    expect(rows[0]!.real!.rise).toBeCloseTo(20);
    expect(rows[0]!.months).toEqual(['2026-01', '2026-10', '2026-06']);
  });
  it('a gain by price can be a loss after inflation', () => {
    const { rows } = purchases({ buy: [{ d: '2026-01-15', n: 10, p: 10 }], div: [] }, 11, [], INDEX);
    const g = gains(rows);
    expect(g.price!.pct).toBeCloseTo(10);
    expect(g.real!.amount).toBeCloseTo(-10);
    expect(g.real!.pct).toBeCloseTo(-100 / 12);
  });
  it('confirmed splits change only purchases before that day; the price paid stays', () => {
    const buy = [
      { d: '2026-07-19', n: 100, p: 40 },
      { d: '2026-07-20', n: 100, p: 20 },
      { n: 100, p: 20 },
    ];
    const { rows } = purchases({ buy, div: [] }, 25, SPLIT, INDEX);
    expect(rows.map((r) => [r.shares, r.cost, r.value])).toEqual([
      [200, 4000, 5000],
      [100, 2000, 2500],
      [100, 2000, 2500],
    ]);
    // Not confirmed, or decided as no split
    for (const status of ['ask', 'never'] as const)
      expect(purchases({ buy, div: [] }, 25, [{ ...SPLIT[0]!, status }]).rows[0]!.shares).toBe(100);
  });
  it('a dividend is divided among the shares held on that day, in shares of today', () => {
    const buy = [
      { d: '2026-01-15', n: 100, p: 10 }, // 200 shares today
      { d: '2026-07-20', n: 100, p: 5 },
      { d: '2026-09-01', n: 500, p: 5 },
    ];
    const { rows, unassigned } = purchases(
      {
        buy,
        div: [
          { d: '2026-08-01', a: 300 },
          { d: '2025-12-31', a: 7 },
        ],
      },
      6,
      SPLIT,
      INDEX,
    );
    expect(rows.map((r) => r.div)).toEqual([200, 100, 0]);
    expect(unassigned).toBe(7);
  });
  it('never estimates: date, price, a new month or a missing month give no real gain', () => {
    const buy = [
      { n: 10, p: 10 },
      { d: '2026-01-15', n: 10, p: 0 },
      { d: '2026-10-02', n: 10, p: 10 },
      { d: '2026-12-02', n: 10, p: 10 },
      { d: '2026-03-02', n: 10, p: 10 },
      { d: '2026-01-02', n: 10, p: 10 },
    ];
    const { rows } = purchases({ buy, div: [] }, 20, [], INDEX);
    expect(rows.map((r) => r.why)).toEqual(['date', 'price', 'new', 'new', 'index', undefined]);
    const g = gains(rows);
    // The purchase without a price is in no gain; the real gain covers only the last one
    expect(g.price).toEqual({ amount: 500, pct: 100 });
    expect([g.covered, g.without]).toEqual([100, 5]);
    expect(g.real!.amount).toBeCloseTo(80);
    // A dividend from a month without index: no real gain, but a gain with dividends
    const one = purchases({ buy: [buy[5]!], div: [{ d: '2026-04-01', a: 5 }] }, 20, [], INDEX).rows;
    expect(one[0]!.why).toBe('index');
    expect(gains(one)).toMatchObject({ real: null, total: { amount: 105 } });
    // After the newest month: counted as received
    const late = purchases({ buy: [buy[5]!], div: [{ d: '2026-12-01', a: 5 }] }, 20, [], INDEX).rows;
    expect(gains(late).real!.amount).toBeCloseTo(85);
    expect(purchases({ buy: [buy[5]!], div: [] }, 20).rows[0]!.why).toBe('index');
    expect(gains([])).toMatchObject({ price: null, total: null, real: null });
    expect(newest({})).toBe('');
  });
  it('an old entry counts as one purchase without a date; damaged ones are left out', () => {
    const hold = { XAAA: [50, 12], XBBB: [0, 0], XCCC: [5, 0] };
    expect(entries({}, hold, 'XAAA')).toEqual({ buy: [{ n: 50, p: 12 }], div: [], sell: [] });
    expect(entries({}, hold, 'XBBB').buy).toEqual([]);
    expect(entries({}, hold, 'constructor').buy).toEqual([]);
    expect(entries({ XAAA: { buy: [], div: [] } }, hold, 'XAAA').buy).toEqual([]);
    const bad = { XAAA: { buy: [{ d: '2026-02-30', n: 1, p: 1 }, { n: -1, p: 1 }, null], div: [{ a: 1 }] } };
    expect(entries(bad as unknown as Trades, hold, 'XAAA')).toEqual({ buy: [], div: [], sell: [] });
    const trades = {
      XAAA: {
        buy: [
          { d: '2026-01-07', n: 10, p: 40 },
          { d: '2026-08-05', n: 20, p: 25 },
        ],
        div: [],
      },
    };
    // 20 + 20 shares for 400 + 500
    expect(owned(trades, hold, () => SPLIT)).toEqual({ XAAA: [40, 22.5], XCCC: [5, 0] });
    expect([isDay('2026-02-29'), isDay('2024-02-29'), isDay('0002-01-01x')]).toEqual([false, true, false]);
  });
});

describe('sales', () => {
  const buy = [
    { d: '2026-06-10', n: 100, p: 12 },
    { d: '2026-01-15', n: 100, p: 10 },
  ];
  const run = (e: Parameters<typeof purchases>[0], price = 15, splits: typeof SPLIT = []) =>
    purchases(e, price, splits, INDEX);
  it('the oldest shares go first; open and realised gains are separate and complete', () => {
    // 100 of January at 10 and 20 of June at 12 are sold for 120 × 14 - 80 = 1,600
    const x = run({ buy, div: [], sell: [{ d: '2026-10-05', n: 120, p: 14, fee: 80 }] });
    expect(x.short).toBe(0);
    expect(x.rows.map((r) => [r.i, r.shares, r.cost, r.value])).toEqual([[0, 80, 960, 1200]]);
    expect(x.sold.map((r) => [r.i, r.shares, r.cost])).toEqual([
      [1, 100, 1000],
      [0, 20, 240],
    ]);
    const done = gains(x.sold);
    expect(done.value).toBeCloseTo(1600, 9);
    expect(done.price!.amount).toBeCloseTo(360, 9);
    expect(done.cost + gains(x.rows).cost).toBeCloseTo(2200, 9);
    expect(gains(x.rows).price!.pct).toBeCloseTo(25, 9);
    // In money of October: 1,000 × 1.2 and 240 × 120 / 110
    expect(done.real!.amount).toBeCloseTo(1600 - 1200 - (240 * 120) / 110, 9);
  });
  it('after inflation: the money received counts from the month of the sale', () => {
    const at = (d: string) => run({ buy: [buy[1]!], div: [], sell: [{ d, n: 100, p: 11 }] }, 99).sold[0]!;
    // 1,100 in June are 1,200 in October: exactly the 1,200 that the 1,000 of January are
    expect(at('2026-06-20').real).toMatchObject({ cost: 1200, value: 1200 });
    expect(at('2026-06-20').months).toEqual(['2026-01', '2026-10', '2026-06']);
    // After the newest month nothing is estimated; a missing month gives no real gain
    expect(at('2026-12-01').real!.value).toBe(1100);
    expect(at('2026-07-01')).toMatchObject({ why: 'index' });
    expect(at('2026-07-01').real).toBeUndefined();
  });
  it('dividends go to the shares held on that day, and after a full sale to the ones sold last', () => {
    const sell = [{ d: '2026-07-01', n: 100, p: 14 }];
    const x = run({
      buy,
      sell,
      div: [
        { d: '2026-06-20', a: 100 },
        { d: '2026-08-01', a: 30 },
        { d: '2025-01-01', a: 7 },
      ],
    });
    expect([x.sold[0]!.div, x.rows[0]!.div, x.unassigned]).toEqual([50, 80, 7]);
    const all = run({ buy: [buy[1]!], sell, div: [{ d: '2026-07-20', a: 60 }] });
    expect([all.rows.length, all.sold[0]!.div, all.unassigned]).toEqual([0, 60, 0]);
  });
  it('splits: shares of the day become shares of today, before and after', () => {
    const one = [{ d: '2026-01-15', n: 100, p: 10 }]; // 200 today
    const before = run({ buy: one, div: [], sell: [{ d: '2026-07-19', n: 50, p: 12 }] }, 6, SPLIT);
    expect([before.rows[0]!.shares, before.sold[0]!.shares, before.sold[0]!.value]).toEqual([100, 100, 600]);
    const after = run({ buy: one, div: [], sell: [{ d: '2026-07-20', n: 50, p: 6 }] }, 6, SPLIT);
    expect([after.rows[0]!.shares, after.sold[0]!.cost]).toEqual([150, 250]);
    // One free share for three: 133.33 on paper, 133 in the account
    const third = [{ ...SPLIT[0]!, ratio: 4 / 3 }];
    const x = run({ buy: one, div: [], sell: [{ d: '2026-08-02', n: 133, p: 9 }] }, 9, third);
    expect([x.rows.length, x.short, Math.round(x.sold[0]!.cost)]).toEqual([0, 0, 1000]);
    // but whole shares are never lost
    expect(run({ buy: one, div: [], sell: [{ d: '2026-08-02', n: 99, p: 9 }] }).rows[0]!.shares).toBe(1);
  });
  it('more than owned on that day is noticed; a purchase without date is the oldest', () => {
    expect(match({ buy, sell: [{ d: '2026-03-01', n: 150, p: 1 }] }).short).toBe(50);
    expect(match({ buy: [], sell: [{ d: '2026-03-01', n: 5, p: 1 }] }).short).toBe(5);
    const x = match({ buy: [...buy, { n: 30, p: 5 }], sell: [{ d: '2026-02-01', n: 40, p: 1 }] });
    expect(x).toMatchObject({ left: [100, 90, 0], short: 0 });
    // The order of entering does not matter
    const sell = [
      { d: '2026-07-01', n: 100, p: 1 },
      { d: '2026-02-01', n: 100, p: 1 },
    ];
    expect(match({ buy, sell })).toMatchObject({ left: [0, 0], short: 0 });
  });
  it('the other pages see only what is left; damaged sales are left out', () => {
    const trades = { XAAA: { buy, div: [], sell: [{ d: '2026-10-05', n: 120, p: 14 }] } };
    expect(owned(trades, {}, () => [])).toEqual({ XAAA: [80, 12] });
    expect(owned({ XAAA: { ...trades.XAAA, sell: [{ d: '2026-10-05', n: 200, p: 1 }] } }, {}, () => [])).toEqual({});
    const bad = [
      null,
      { d: 'x', n: 1, p: 1 },
      { d: '2026-10-05', n: 1, p: 1, fee: 2 },
      { d: '2026-10-05', n: 1, p: 1, fee: 'x' },
    ];
    expect(entries({ XAAA: { buy, div: [], sell: bad as never } }, {}, 'XAAA').sell).toEqual([]);
  });
});

/** An invented answer of the source: 2024-11 to 2026-10, one point more each month */
const months = Array.from({ length: 24 }, (_, i) => {
  const n = 2024 * 12 + 10 + i;
  return [Math.floor(n / 12), String((n % 12) + 1).padStart(2, '0'), 200 + i] as const;
});
const HEAD = '<Series COUNTRY="EGY" INDEX_TYPE="CPI" COICOP_1999="_T" TYPE_OF_TRANSFORMATION="IX" FREQUENCY="M">';
const answer = (list: readonly (readonly [number, string, number])[] = months, head = HEAD) =>
  `<x>${head}${list.map(([y, m, v]) => `<Obs TIME_PERIOD="${y}-M${m}" OBS_VALUE="${v}"/>`).join('')}</Series></x>`;

describe('the price index', () => {
  it('is read, and anything unexpected is refused', () => {
    const x = readIndex(answer(), '2026-12-26');
    expect([Object.keys(x).length, x['2024-11'], x['2026-10']]).toEqual([24, 200, 223]);
    for (const bad of [
      '',
      '<html>Blocked</html>',
      answer(months, HEAD.replace('EGY', 'XYZ')),
      answer(months, HEAD.replace('"IX"', '"PC"')),
      answer(months.slice(1)),
      answer(months.map(([y, m, v], i) => [y, m, i === 9 ? v * 2 : v] as const)),
      answer() + answer(),
    ])
      expect(() => readIndex(bad, '2026-12-26')).toThrow();
    expect(() => readIndex(answer(), '2026-09-26')).toThrow('not complete'); // months from the future
  });

  function setup(settings: Partial<Settings> = {}) {
    const w = world(['XAAA'], NOW);
    w.store.changeSettings(settings, '2026-12-26');
    const asked: string[] = [];
    const source = { text: answer(), status: 200 };
    const cpi = new Cpi(
      w.store,
      () => w.clock.now,
      async (url, init) => {
        asked.push(url + JSON.stringify(init.headers));
        return new Response(source.text, { status: source.status });
      },
    );
    return { w, asked, source, cpi };
  }
  const trades = { XAAA: { buy: [{ d: '2026-01-07', n: 70, p: 12.5 }], div: [] } };
  it('is loaded once a day, only when it is needed, and tells the source nothing', async () => {
    const none = setup();
    await none.cpi.tick();
    expect(none.asked).toEqual([]);
    const { w, asked, cpi } = setup({ trades });
    await cpi.tick();
    await cpi.tick();
    expect(asked).toHaveLength(1);
    expect(asked[0]).not.toMatch(/XAAA|12\.5|2026-01/);
    w.clock.now = new Date('2026-12-27T10:01:00Z');
    await cpi.tick();
    expect(asked).toHaveLength(2);
    expect(await cpi.act({ load: true })).toContain('less than ten minutes');
  });
  it('keeps the old figures if the source fails, and tries again after four hours', async () => {
    const { w, asked, source, cpi } = setup({ trades });
    await cpi.tick();
    for (const [status, text] of [
      [503, ''],
      [200, answer([...months.slice(1), [2026, '11', 224]])], // an old month has disappeared
    ] as const) {
      Object.assign(source, { status, text });
      w.clock.now = new Date(+w.clock.now + 25 * 36e5);
      await cpi.tick();
      expect(w.store.cpi().error).toBeTruthy();
      expect(w.store.cpi().months['2026-10']).toBe(223);
    }
    Object.assign(source, { text: answer([...months, [2026, '11', 224]]) });
    w.clock.now = new Date(+w.clock.now + 5 * 36e5);
    await cpi.tick();
    expect(asked).toHaveLength(4);
    expect(w.store.cpi()).toMatchObject({ months: { '2026-11': 224 } });
    expect(w.store.cpi().error).toBeUndefined();
  });
  it('the owner’s answer belongs to the figures that were shown', async () => {
    const { w, cpi } = setup({ trades });
    await cpi.load();
    const seal = cpiSeal(w.store.cpi().months, '2026-10');
    const page = () => compose(w.store, w.api, w.clock.now).data.cpi!.months.at(-1)!;
    expect(page().year).toBeCloseTo((223 / 211 - 1) * 100);
    expect(await cpi.act({ month: '2026-10', seal, answer: 'correct' })).toBe('Saved.');
    expect(page().answer).toBe('correct');
    for (const bad of [
      {},
      null,
      { month: '2026-10', seal: 'x', answer: 'correct' },
      { month: '2026-10', seal, answer: 'yes' },
      { month: 'constructor', seal, answer: 'wrong' },
    ])
      expect(await cpi.act(bad)).toBe('Not saved.');
    w.store.changeCpi((f) => (f.months['2026-10'] = 224));
    expect(page().answer).toBeUndefined();
  });
});

describe('the page My portfolio', () => {
  function setup(saved: Partial<Settings>, index = true) {
    const w = world(['XAAA', 'XBBB'], NOW);
    w.store.saveSymbols({ XAAA: 'Amber Mills', XBBB: 'Blue Quay' });
    const rows = bars('2026-12-24', 80, 20).map((b): Row => [b.date, b.open, b.high, b.low, b.close, b.volume]);
    w.store.savePrices('XAAA', { loaded: '', rows });
    w.store.savePrices('XBBB', { loaded: '', rows });
    if (index) w.store.changeCpi((f) => (f.months = { ...INDEX }));
    const make = (): Context => {
      const { data } = compose(w.store, w.api, w.clock.now);
      const files = {
        ...{ saved: structuredClone(saved), saveWatch: () => {} },
        save: (x: Partial<Settings>) => void Object.assign(saved, structuredClone(x)),
      };
      return { data, state: createState(data, files) };
    };
    return { w, make, saved };
  }
  it('keeps an old entry, adds to it, and never touches the old field', () => {
    const { make, saved } = setup({ hold: { XAAA: [50, 12] } });
    let c = make();
    expect(plain(myPortfolio(c))).toContain('Date missing.');
    expect(plain(myPortfolio(c))).toContain('Left out: 1 × date missing');
    const values: Record<string, string> = { t: 'XAAA', d: '2026-01-07', n: '100', p: '10' };
    expect(add(c, 'buy', (k) => values[k] ?? '')).toBe('');
    expect(add(c, 'div', (k) => ({ t: 'XAAA', d: '2026-06-01', a: '30' })[k] ?? '')).toBe('');
    c = make();
    expect(saved.hold).toEqual({ XAAA: [50, 12] });
    expect(saved.trades).toEqual({
      XAAA: {
        buy: [
          { n: 50, p: 12 },
          { d: '2026-01-07', n: 100, p: 10 },
        ],
        div: [{ d: '2026-06-01', a: 30 }],
      },
    });
    const { all } = book(c);
    const price = c.data.STOCKS.XAAA!.p;
    expect(all.cost).toBe(1600);
    expect(all.value).toBeCloseTo(150 * price);
    // Only the second purchase, with 100 of 150 shares and 20 of the dividend
    expect(all.real!.amount).toBeCloseTo(100 * price + (20 * 120) / 110 - 1200);
    expect(plain(myPortfolio(c))).toContain('not all purchases');
    // The first page and the groups use the same number of shares
    expect(c.state.holdings()).toEqual({ XAAA: [150, 1600 / 150] });
    expect(overview(c).text).toContain('href="#portfolio"');
    expect(overview(c).text).not.toContain('data-h=');
    expect(groups(c).text).not.toContain('NaN');
  });
  it('a sale: entered, shown apart from the open gains, and never more than owned', () => {
    const { make, saved } = setup({ trades: { XAAA: { buy: [{ d: '2026-01-07', n: 100, p: 10 }], div: [] } } });
    let c = make();
    const enter = (x: Record<string, string>) => add(c, 'sell', (k) => ({ t: 'XAAA', ...x })[k] ?? '');
    expect(enter({ n: '40', p: '13' })).toContain('date');
    expect(enter({ d: '2026-12-27', n: '40', p: '13' })).toContain('future');
    expect(enter({ d: '2026-12-01', n: '40', p: '13', fee: '-1' })).toContain('fees');
    expect(enter({ d: '2026-12-01', n: '40', p: '13', fee: '600' })).toContain('fees');
    expect(enter({ d: '2026-12-01', n: '101', p: '13' })).toContain('1 too few shares');
    expect(enter({ d: '2026-01-06', n: '1', p: '13' })).toContain('too few shares');
    expect(saved.trades!.XAAA).not.toHaveProperty('sell');
    expect(enter({ d: '2026-12-01', n: '40', p: '13', fee: '20' })).toBe('');
    c = make();
    expect(saved.trades!.XAAA!.sell).toEqual([{ d: '2026-12-01', n: 40, p: 13, fee: 20 }]);
    const b = book(c);
    expect(b.done.price).toEqual({ amount: 100, pct: 25 });
    expect(b.all.cost).toBe(600);
    expect(c.state.holdings()).toEqual({ XAAA: [60, 10] });
    const text = plain(myPortfolio(c));
    expect(text).toContain('Paid EGP 400, received EGP 500 after fees and taxes of EGP 20');
    expect(text).toContain('Sold: 40. Still yours: 60.');
    // Neither lowering nor removing the purchase may leave a sale without shares
    expect(setField(c, 'XAAA', 0, 'n', '39')).toContain('too few shares');
    expect(setField(c, 'XAAA', 0, 'd', '2026-12-10')).toContain('too few shares');
    expect(change(c, 'XAAA', (e) => e.buy.splice(0, 1))).toContain('too few shares');
    expect(saved.trades!.XAAA!.buy).toHaveLength(1);
    // Everything sold: no price of today is needed, and no open gain is left
    expect(enter({ d: '2026-12-02', n: '60', p: '12' })).toBe('');
    const last = book(make());
    expect([last.rows.length, last.sold.length]).toEqual([0, 2]);
    expect(plain(myPortfolio(make()))).toContain('All sold.');
    expect(myPortfolio(make()).text).not.toMatch(/id="totals"|NaN|undefined|Infinity/);
    expect(change(c, 'XAAA', (e) => e.sell.splice(0, 2))).toBe('');
    expect(saved.trades!.XAAA).not.toHaveProperty('sell');
  });
  it('refuses incomplete and future entries', () => {
    const { make, saved } = setup({ hold: { XAAA: [50, 12] } });
    const c = make();
    for (const x of [
      { t: 'XAAA', d: '2026-12-27', n: '1', p: '1' },
      { t: 'XAAA', d: '0026-01-01', n: '1', p: '1' },
      { t: 'XAAA', n: '0', p: '1' },
      { t: 'XAAA', n: '1', p: 'Infinity' },
      { t: '<b>', n: '1', p: '1' },
    ] as Record<string, string>[])
      expect(add(c, 'buy', (k) => x[k] ?? '')).not.toBe('');
    expect(add(c, 'div', (k) => ({ t: 'XAAA', a: '5' })[k] ?? '')).toContain('date');
    for (const [k, v] of [
      ['d', ''],
      ['d', '0202-01-01'],
      ['n', '-1'],
      ['p', ''],
      ['x', '1'],
    ] as const)
      expect(setField(c, 'XAAA', 0, k, v)).not.toBe('');
    expect(setField(c, 'XAAA', 5, 'n', '1')).not.toBe('');
    expect(saved.trades).toBeUndefined();
    expect(setField(c, 'XAAA', 0, 'd', '2026-01-07')).toBe('');
    change(c, 'XAAA', (e) => e.buy.splice(0, 1));
    // Removed means removed: the old entry does not come back
    expect(book(make()).list).toEqual([]);
  });
  it('says up to which month inflation is included and what is missing', () => {
    const text = plain(inflationNote('2026-10', '2026-12-26'));
    expect(text).toContain('Inflation is included up to October 2026.');
    expect(text).toContain('November 2026 is still missing in the price index.');
    expect(text).toContain('not estimated');
    expect(text).toContain('the real gain looks a little too high');
    expect(plain(inflationNote('2026-09', '2027-01-02'))).toContain('October 2026, November 2026, December 2026 are');
    expect(plain(inflationNote('', '2026-12-26'))).toContain('No price index is loaded yet');
  });
  it('a month marked as wrong is not used, and the newest correct one counts', () => {
    const trades = { XAAA: { buy: [{ d: '2026-01-07', n: 100, p: 10 }], div: [] } };
    const { w, make } = setup({ trades });
    const mark = (m: string) =>
      w.store.changeCpi((f) => (f.checks[m] = { answer: 'wrong', seal: cpiSeal(f.months, m), at: '2026-12-26' }));
    mark('2026-10');
    expect(book(make()).last).toBe('2026-06');
    expect(plain(myPortfolio(make()))).toContain('Inflation is included up to June 2026.');
    mark('2026-01');
    expect(book(make()).all.real).toBeNull();
  });
  it('shows no gain while a split is not decided, or without a price', () => {
    const buy = [{ d: '2026-01-07', n: 100, p: 10 }];
    const { w, make } = setup({ trades: { XAAA: { buy, div: [] }, XZZZ: { buy, div: [] }, XBBB: { buy, div: [] } } });
    w.store.changeCompany('XAAA', (c) => (c.events = [{ date: '2026-11-08', ratio: 2, status: 'ask' }]));
    const text = plain(myPortfolio(make()));
    expect(text).toContain('Not in the totals: XAAA, XZZZ.');
    expect(text).toContain('Waiting for your decision');
    expect(text).toContain('There is no price');
    expect(text).not.toMatch(/NaN|undefined|Infinity/);
  });
  it('works empty and without a price index', () => {
    const trades = { XAAA: { buy: [{ d: '2026-01-07', n: 100, p: 10 }], div: [] } };
    for (const c of [setup({}).make(), setup({ trades }, false).make()])
      expect(plain(myPortfolio(c))).not.toMatch(/NaN|undefined|Infinity/);
    expect(plain(myPortfolio(setup({ trades }, false).make()))).toContain('no real gain is shown');
  });
});
beforeEach(() => vi.clearAllMocks());
