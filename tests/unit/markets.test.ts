import { describe, expect, it } from 'vitest';
import { Auto } from '../../local/auto.ts';
import { addDays, atCairo, cairo } from '../../local/calendar.ts';
import { compose } from '../../local/compose.ts';
import { actGems } from '../../local/gems.ts';
import { cleanRows, marketDue, Markets, marketsPage, readBrent, readEuro } from '../../local/markets.ts';
import { gram, marketFacts, monthsBefore, OUNCE, valueOn } from '../../src/calc/markets';
import type { DayValue } from '../../src/data/types';
import { createState } from '../../src/state';
import { marketLine, markets } from '../../src/views/markets';
import { bars, brentFile, euroFile, gem, weekdays, world, worldPrices } from '../local/world.ts';

const SYMBOLS = ['XAUUSD', 'XAGUSD', 'USDEGP', 'XBRUSD'];
type World = ReturnType<typeof world>;
/** All own prices are there, and EODHD has the four world prices */
function deliver(w: World, own: string, last: string) {
  for (const t of w.store.watchlist()) w.answers.set(`eod/${t}.EGX`, { body: bars(own, 80, 50) });
  w.answers.set('eod/EGX30.INDX', { body: bars(own, 80, 9000) });
  for (const s of SYMBOLS) w.answers.set(`eod/${s}.FOREX`, { body: worldPrices(last, s === 'USDEGP' ? 40 : 1500) });
}
function start(shares: string[], now: string) {
  const w = world(shares, now);
  w.store.saveSymbols(Object.fromEntries(shares.map((t) => [t, t])));
  const auto = new Auto(
    w.store,
    w.api,
    () => w.clock.now,
    async () => true,
    () => {},
  );
  const free: [string, unknown][] = [];
  let official: (url: string) => Response = (url) =>
    new Response(url.includes('ecb') ? euroFile('2026-12-31') : brentFile('2026-12-28'));
  const fetch = async (url: string, init: unknown) => {
    free.push([url, init]);
    return official(url);
  };
  const m = new Markets(w.store, w.api, auto, () => w.clock.now, fetch);
  const run = async (from: string, to: string, minutes = 30, change?: (day: string, time: string) => void) => {
    for (let at = Date.parse(from); at <= Date.parse(to); at += minutes * 60e3) {
      w.clock.now = new Date(at);
      const { day, time } = cairo(w.clock.now);
      change?.(day, time);
      await auto.tick();
      await m.tick();
    }
  };
  const page = () => marketsPage(w.store, w.api.left(), w.clock.now);
  const asked = () => w.calls.filter((c) => c.endsWith('.FOREX'));
  return { ...w, auto, m, run, page, free, asked, answer: (f: typeof official) => (official = f) };
}

describe('calculation', () => {
  it('one gram in euros and pounds, as in the Handbook', () => {
    expect(OUNCE).toBe(31.1035);
    expect(gram(3110.35, 1.25, true)).toBeCloseTo(80, 9);
    expect(gram(3110.35, 50, false)).toBeCloseTo(5000, 9);
    expect((21 / 24) * 100).toBe(87.5);
  });
  it('a month and a year earlier, also at the end of a month', () => {
    expect(monthsBefore('2026-12-24', 1)).toBe('2026-11-24');
    expect(monthsBefore('2026-12-31', 1)).toBe('2026-11-30');
    expect(monthsBefore('2027-01-15', 1)).toBe('2026-12-15');
    expect(monthsBefore('2028-02-29', 12)).toBe('2027-02-28');
  });
  it('a rate is taken from the same day or shortly before, never from later', () => {
    const rows: DayValue[] = [
      ['2026-12-18', 1.4],
      ['2026-12-23', 1.5],
    ];
    expect(valueOn(rows, '2026-12-24')).toEqual(['2026-12-23', 1.5]);
    expect(valueOn(rows, '2026-12-22')).toEqual(['2026-12-18', 1.4]);
    expect(valueOn(rows, '2026-12-17')).toBeUndefined();
    expect(valueOn(rows, '2026-12-29')).toBeUndefined();
  });
  it('changes, highest and lowest of twelve months only', () => {
    const x = marketFacts([
      ['2025-12-01', 900],
      ['2025-12-24', 100],
      ['2026-05-05', 80],
      ['2026-11-24', 110],
      ['2026-12-23', 125],
      ['2026-12-24', 120],
    ])!;
    expect(x.day!.percent).toBeCloseTo(-4, 9);
    expect(x.month!.percent).toBeCloseTo((120 / 110 - 1) * 100, 9);
    expect(x.year!.percent).toBeCloseTo(20, 9);
    expect([x.high, x.low]).toEqual([
      ['2026-12-23', 125],
      ['2026-05-05', 80],
    ]);
    expect(x.short).toBeUndefined();
  });
  it('less than a year: no change over a year, and the first day is named', () => {
    const x = marketFacts([
      ['2026-10-01', 90],
      ['2026-12-24', 100],
    ])!;
    expect([x.year, x.month, x.short]).toEqual([undefined, undefined, '2026-10-01']);
    expect(marketFacts([])).toBeUndefined();
  });
});

describe('official files', () => {
  it('euro rates of the European Central Bank', () => {
    const rows = readEuro(euroFile('2026-12-29'));
    expect(rows).toHaveLength(60);
    expect(rows.at(-1)![0]).toBe('2026-12-29');
    expect(rows[0]![0] < rows[1]![0]).toBe(true);
    for (const bad of ['', '<html>Error</html>', euroFile('2026-12-29').replace(/USD/g, 'CHF')])
      expect(() => readEuro(bad)).toThrow();
  });
  it('Brent: weeks as rows, empty cells, and a week that ends in the next year', () => {
    const rows = readBrent(brentFile('2026-12-28', { '2026-12-30': '', '2026-12-31': '- ' }), '2025-01-01');
    expect(rows.slice(-3).map((r) => r[0])).toEqual(['2026-12-28', '2026-12-29', '2027-01-01']);
    expect(rows.every((r) => new Date(r[0]).getUTCDay() % 6 !== 0)).toBe(true);
    expect(() => readBrent(brentFile('2026-12-28').replace(/Tue/g, 'Sat'), '2025-01-01')).toThrow();
    expect(() => readBrent(brentFile('2026-12-28').replaceAll('Dollars', 'Euros'), '2025-01-01')).toThrow();
    expect(() => readBrent(brentFile('2026-12-29'), '2025-01-01')).toThrow(); // a week that begins on Tuesday
  });
});

describe('only believable prices are used', () => {
  const row = (d: string, v: number): DayValue => [d, v];
  it('no weekend, nothing after the last complete day', () => {
    const list = [row('2026-12-24', 100), row('2026-12-26', 101), row('2026-12-27', 101), row('2026-12-28', 102)];
    expect(cleanRows(list, '2026-12-27').rows).toEqual([row('2026-12-24', 100)]);
  });
  it('a jump of more than 20% waits for the next day; a lonely wrong price is refused', () => {
    const [a, b] = [row('2026-12-22', 100), row('2026-12-23', 130)];
    expect(cleanRows([a, b], '2026-12-29')).toEqual({ rows: [a], held: true });
    expect(cleanRows([a, b, row('2026-12-24', 131)], '2026-12-29')).toMatchObject({ held: false });
    expect(() => cleanRows([a, b, row('2026-12-24', 101)], '2026-12-29')).toThrow('far away');
  });
  it('wrong order, zero and text are refused', () => {
    for (const bad of [[row('2026-12-23', 0)], [row('2026-12-23', 5), row('2026-12-22', 5)], [row('soon', 5)]])
      expect(() => cleanRows(bad, '2027-12-31')).toThrow();
    expect(() => cleanRows([['2026-12-23', '5' as never]], '2027-12-31')).toThrow();
  });
  it('the last complete day', () => {
    expect(marketDue(new Date('2027-01-01T09:00Z'))).toBe('2026-12-31');
    expect(marketDue(new Date('2027-01-01T07:00Z'))).toBe('2026-12-30');
    expect(marketDue(new Date('2027-01-03T12:00Z'))).toBe('2027-01-01'); // Sunday: Friday
  });
});

describe('own shares and the index always come first', () => {
  const FRIDAY = '2027-01-01T09:00:00Z';
  it('the first test: only on Friday or Saturday, after the own prices and Hidden gems, one request each', async () => {
    const w = start(['XAAA'], '2026-12-31T10:00:00Z');
    w.setGems({ XGAA: gem() });
    deliver(w, '2026-12-30', '2026-12-30');
    await w.run('2026-12-31T10:00:00Z', '2026-12-31T11:00:00Z'); // Thursday
    expect(w.asked()).toEqual([]);
    expect(w.page().load!.why).toContain('Friday or Saturday, after your own prices and Hidden gems');
    deliver(w, '2026-12-31', '2026-12-31');
    await w.run('2026-12-31T17:00:00Z', '2027-01-01T09:00:00Z');
    expect(w.asked()).toEqual([]); // the prices for Hidden gems are not there yet
    w.store.savePrices('XGAA', { loaded: '', rows: [['2026-12-31', 1, 1, 1, 1, 1]] });
    await w.run(FRIDAY, '2027-01-01T20:00:00Z');
    expect(w.asked().sort()).toEqual(SYMBOLS.map((s) => `eod/${s}.FOREX`).sort());
    expect(w.page().gold.rows.at(-1)![0]).toBe('2026-12-31');
    // From now on also on other days
    deliver(w, '2027-01-04', '2027-01-04');
    w.calls.length = 0;
    await w.run('2027-01-05T06:00:00Z', '2027-01-05T10:00:00Z');
    expect(w.asked()).toHaveLength(4);
  });
  it.each(['never', 'on Saturday evening'])(
    'eight companies, the prices of Thursday arrive %s: Hidden gems and the first test still run, at most 20 requests',
    async (arrive) => {
      const shares = Array.from({ length: 8 }, (_, i) => 'XA' + String.fromCharCode(65 + i) + 'A');
      const gems = ['XGAA', 'XGBB', 'XGCC', 'XGDD'];
      const w = start(shares, '2026-12-30T17:00:00Z');
      w.setGems(Object.fromEntries(gems.map((t) => [t, gem()])));
      const give = (day: string) => {
        deliver(w, day, '2026-12-31');
        for (const t of gems) w.answers.set(`eod/${t}.EGX`, { body: bars(day, 80, 20) });
      };
      give('2026-12-30');
      await w.run('2026-12-30T17:00:00Z', '2027-01-02T07:00:00Z'); // one try on Saturday
      expect(await actGems(w.store, w.api, w.clock.now, { load: true })).toContain('Your own prices come first');
      expect(w.asked()).toEqual([]);
      expect(w.page().load!.why).toContain('waits for your own prices of 31 Dec 2026');
      await w.run('2027-01-02T07:30:00Z', '2027-01-02T09:00:00Z');
      expect(w.asked()).toEqual([]); // Hidden gems first
      expect(await actGems(w.store, w.api, w.clock.now, { load: true })).toBe('Prices loaded: 4 of 4.');
      await w.run('2027-01-02T09:30:00Z', '2027-01-02T12:00:00Z');
      expect(w.asked()).toHaveLength(4);
      // Enough is left for loading all own prices on the last try
      await w.run('2027-01-02T12:30:00Z', '2027-01-02T21:30:00Z', 30, (_, time) => {
        if (arrive !== 'never' && time === '19:00') give('2026-12-31');
      });
      const day = arrive === 'never' ? '2026-12-30' : '2026-12-31';
      for (const t of [...shares, 'EGX30']) expect(w.store.prices(t)!.rows.at(-1)![0]).toBe(day);
      expect(w.api.used()).toBeLessThanOrEqual(20);
      expect(w.asked()).toHaveLength(4);
    },
    30_000,
  );
  it('a price that failed on the day of the test does not hold up the others', async () => {
    const w = start(['XAAA'], FRIDAY);
    w.setGems({});
    deliver(w, '2026-12-31', '2026-12-31');
    w.answers.set('eod/XAGUSD.FOREX', { status: 500 });
    await w.run(FRIDAY, '2027-01-01T12:00:00Z');
    expect(w.page().gold.missing).toBeUndefined();
    expect(w.page().silver.missing).toBe('EODHD answered with error 500.');
    deliver(w, '2027-01-04', '2027-01-04');
    w.calls.length = 0;
    await w.run('2027-01-05T06:00:00Z', '2027-01-05T10:00:00Z'); // Tuesday
    expect(w.asked()).toHaveLength(3);
    expect(w.asked()).not.toContain('eod/XAGUSD.FOREX');
  });
  it('waits while own prices can still need the requests', () => {
    const w = start(['XAAA', 'XBBB', 'XCCC'], '2026-12-29T09:00:00Z');
    deliver(w, '2026-12-28', '2026-12-28');
    const own = () => marketsPage(w.store, 20, w.clock.now).load!;
    expect(own().why).toBe('Your own prices come first.');
    for (const t of ['XAAA', 'XBBB', 'XCCC', 'EGX30'])
      w.store.savePrices(t, { loaded: '', rows: [['2026-12-28', 1, 1, 1, 1, 1]] });
    expect(own()).toEqual({ count: 4, why: '' });
    // Three companies, the index and four tries stay free for this evening: 8, and 4 are needed here
    expect(marketsPage(w.store, 12, w.clock.now).load!.why).toBe('');
    expect(marketsPage(w.store, 11, w.clock.now).load!.why).toContain('Not enough free requests');
  });
  it.each([1, 8, 15, 19])(
    'nine days with %i companies: never more than 20 requests a day',
    async (n) => {
      const shares = Array.from({ length: n }, (_, i) => 'XA' + String.fromCharCode(65 + i) + 'A');
      const plain = start(shares, '2026-12-27T06:00:00Z');
      const w = start(shares, '2026-12-27T06:00:00Z');
      // New prices arrive at 19:00
      const day = (x: World) => {
        let state = '';
        return (d: string, time: string) => {
          const fresh = d + (time >= '19:00');
          if (state !== fresh) deliver(x, time >= '19:00' ? d : addDays(d, -1), addDays(d, -1));
          state = fresh;
        };
      };
      const [from, to] = ['2026-12-27T06:00:00Z', '2027-01-04T22:00:00Z'];
      await w.run(from, to, 100, day(w));
      const change = day(plain);
      for (let at = Date.parse(from); at <= Date.parse(to); at += 6e6) {
        plain.clock.now = new Date(at);
        const c = cairo(plain.clock.now);
        change(c.day, c.time);
        await plain.auto.tick();
      }
      const count = new Map<string, number>();
      for (const r of w.store.requests()) count.set(r.day, (count.get(r.day) ?? 0) + 1);
      expect(Math.max(...count.values())).toBeLessThanOrEqual(20);
      expect(w.asked().length).toBeGreaterThan(0);
      // The own prices are exactly as they would be without the world prices
      for (const t of [...shares, 'EGX30']) expect(w.store.prices(t)?.rows).toEqual(plain.store.prices(t)?.rows);
    },
    30_000,
  );
  it('one question a day for each price, also after a failure, and none while loading is switched off', async () => {
    const w = start([], '2027-01-05T09:00:00Z');
    w.store.changeAuto((a) => (a.on = false));
    await w.run('2027-01-05T09:00:00Z', '2027-01-05T12:00:00Z');
    expect(w.asked()).toEqual([]);
    w.store.changeAuto((a) => (a.on = true));
    for (const s of SYMBOLS) w.answers.set(`eod/${s}.FOREX`, { status: 500 });
    await w.run('2027-01-05T12:00:00Z', '2027-01-05T23:00:00Z');
    expect(w.asked()).toHaveLength(4);
    expect(w.page().gold.missing).toBe('EODHD answered with error 500.');
    deliver(w, '2027-01-05', '2027-01-05');
    await w.run('2027-01-06T09:00:00Z', '2027-01-06T10:00:00Z');
    expect(w.page().gold.missing).toBeUndefined();
  });
});

describe('a price that is not there', () => {
  it('not in the free plan: a dash with the reason, never asked again, and Brent from the official table', async () => {
    const w = start([], '2027-01-02T09:00:00Z');
    deliver(w, '2026-12-31', '2027-01-01');
    w.answers.set('eod/XAGUSD.FOREX', { status: 403 });
    w.answers.set('eod/XBRUSD.FOREX', { body: [] });
    await w.run('2027-01-02T09:00:00Z', '2027-01-03T12:00:00Z');
    expect(w.asked().filter((c) => /XAG|XBR/.test(c))).toHaveLength(2);
    const p = w.page();
    expect(p.silver.missing).toBe(
      'Your free EODHD plan does not include this price. Another free source is needed first.',
    );
    expect(p.brent.source[0]).toContain('Energy Information Administration');
    expect(p.brent.rows.at(-1)![0]).toBe('2027-01-01');
    // The official files are the same request for everybody
    expect(new Set(w.free.map(([u]) => new URL(u).host))).toEqual(new Set(['www.ecb.europa.eu', 'www.eia.gov']));
    expect(JSON.stringify(w.free)).not.toMatch(/invented|api_token|@/);
    expect(w.free.length).toBeLessThan(10);
  });
  it('Brent from EODHD: the official table is never read', async () => {
    const w = start([], '2027-01-02T09:00:00Z');
    deliver(w, '2026-12-31', '2027-01-01');
    await w.run('2027-01-02T09:00:00Z', '2027-01-03T12:00:00Z');
    expect(w.free.some(([u]) => u.includes('eia.gov'))).toBe(false);
  });
  it('one refusal does not take away a price that was there before', async () => {
    const w = start([], '2027-01-05T09:00:00Z');
    deliver(w, '2027-01-04', '2027-01-04');
    await w.run('2027-01-05T09:00:00Z', '2027-01-05T10:00:00Z');
    w.answers.set('eod/XAUUSD.FOREX', { status: 403 });
    await w.run('2027-01-06T09:00:00Z', '2027-01-06T10:00:00Z');
    expect(w.page().gold).toMatchObject({ old: expect.stringContaining('EODHD did not accept') });
    expect(w.page().gold.rows.at(-1)![0]).toBe('2027-01-04');
    deliver(w, '2027-01-06', '2027-01-06');
    await w.run('2027-01-07T09:00:00Z', '2027-01-07T10:00:00Z');
    expect(w.page().gold.rows.at(-1)![0]).toBe('2027-01-06');
    expect(w.page().gold.old).toBeUndefined();
  });
  it('a damaged official file changes nothing, and an older rate is not used', async () => {
    const w = start([], '2027-01-05T09:00:00Z');
    deliver(w, '2027-01-04', '2027-01-04');
    await w.run('2027-01-05T09:00:00Z', '2027-01-05T10:00:00Z');
    const before = w.store.markets().euro!.rows;
    w.answer(() => new Response('<html>Maintenance</html>'));
    deliver(w, '2027-01-14', '2027-01-14');
    await w.run('2027-01-15T09:00:00Z', '2027-01-15T10:00:00Z');
    expect(w.store.markets().euro!.rows).toEqual(before);
    const { data } = compose(w.store, w.api, w.clock.now);
    const text = markets({ data, state: createState(data, { saved: {}, save() {}, saveWatch() {} }) }).text;
    expect(text).toContain('No exchange rate for this day. The answer has changed and cannot be read.');
    expect(text).toContain('Egyptian pounds per gram');
    expect(text).not.toMatch(/NaN|undefined|Infinity/);
  });
  it('before the first load the first page says why there is a dash', () => {
    const w = start(['XAAA'], '2026-12-30T09:00:00Z');
    w.setGems({ XGAA: gem() });
    const { data } = compose(w.store, w.api, w.clock.now);
    const text = marketLine({ data, state: createState(data, { saved: {}, save() {}, saveWatch() {} }) }).text;
    expect(text).toContain('<b>Gold</b> –');
    expect(text).toContain('The first test is on a Friday or Saturday');
  });
});

it('the invented files of these tests have only weekdays', () => {
  expect(weekdays('2027-01-04', 3)).toEqual(['2026-12-31', '2027-01-01', '2027-01-04']);
  expect(atCairo('2027-01-01', '11:00').toISOString()).toBe('2027-01-01T09:00:00.000Z');
});
