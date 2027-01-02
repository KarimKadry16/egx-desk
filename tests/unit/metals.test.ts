import { request } from 'node:https';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compose, forPhone } from '../../local/compose.ts';
import { Cpi, cpiSeal, readAustria } from '../../local/cpi.ts';
import { Iphone } from '../../local/iphone.ts';
import { localServer } from '../../local/server.ts';
import { inCurrency, isPiece, items, totals, type Piece } from '../../src/calc/metals.ts';
import { OUNCE } from '../../src/calc/markets.ts';
import type { Data, Markets } from '../../src/data/types.ts';
import { addPiece, setPiece } from '../../src/metals.ts';
import { createState, type Context, type Settings } from '../../src/state.ts';
import { indexCheck } from '../../src/views/index-check.ts';
import { myPortfolio } from '../../src/views/my-portfolio.ts';
import { bars, eurostat, world } from '../local/world.ts';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
const NOW = '2026-12-26T10:00:00Z';
const TODAY = '2026-12-26';
const plain = (x: { text: string }) =>
  x.text
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))
    .replace(/\s+/g, ' ');

const DAY = '2026-12-24';
const price = (v: number | null, day = DAY) => ({
  rows: v ? [[day, v] as [string, number]] : [],
  source: ['Invented', 'https://example.com/'] as [string, string],
  ...(v ? {} : { missing: 'Not loaded yet.' }),
});
/** One gram of gold costs $60: €50 at 1.2 dollars for a euro, EGP 2,400 at 40 pounds for a dollar. Silver: $1.20. */
const market = (more: Partial<Markets> = {}): Markets => ({
  ...{ gold: price(60 * OUNCE), silver: price(1.2 * OUNCE), brent: price(50), euro: price(1.2), pound: price(40) },
  ...more,
});
const coin = (more: Partial<Piece> = {}): Piece => ({
  ...{ kind: 'coin', what: 'g24', n: 1, g: 10, cur: 'EUR', d: '2026-01-15', paid: 400 },
  ...more,
});
const AUSTRIA = { '2026-01': 100, '2026-10': 104 };
const EGYPT = { '2026-01': 100, '2026-10': 120 };
const INDEX = { EUR: AUSTRIA, EGP: EGYPT };
const one = (p: Piece, m = market(), index = INDEX) => items([p], m, index)[0]!;

describe('value and gain', () => {
  it('24 karat in euros, by hand', () => {
    // 10 g × €50 = €500, paid €400: +25%. Prices +4%: €416 in today's money, so +20.2%
    const x = inCurrency([one(coin())], 'EUR');
    expect(x.value).toBeCloseTo(500, 9);
    expect(x.all.price!.amount).toBeCloseTo(100, 9);
    expect(x.all.price!.pct).toBeCloseTo(25, 9);
    expect(x.all.real!.pct).toBeCloseTo((500 / 416 - 1) * 100, 9);
  });
  it('another karat, several pieces, and silver are converted', () => {
    expect(one(coin({ what: 'g21', g: 20 })).value).toBeCloseTo(20 * 0.875 * 50, 9);
    expect(one(coin({ what: 'g18', n: 3, g: 4 })).value).toBeCloseTo(9 * 50, 9);
    expect(one(coin({ what: 's925', g: 100 })).value).toBeCloseTo(92.5, 9);
  });
  it('making charges and tax are part of what was paid and never of the value', () => {
    const [a, b] = [one(coin()), one(coin({ making: 60, tax: 40 }))];
    expect(b.value).toBe(a.value);
    expect(b.row).toMatchObject({ cost: 400, value: a.value });
  });
  it('one total for each currency: the euros stay the same when only the Egyptian pound changes', () => {
    const list = [coin(), coin({ what: 's925', g: 50, paid: 30 }), coin({ cur: 'EGP', paid: 20_000 })];
    const at = (pound: number) => {
      const x = items(list, market({ pound: price(pound) }), INDEX);
      return { euro: inCurrency(x, 'EUR'), all: totals(100_000, x) };
    };
    const [before, after] = [at(40), at(80)];
    expect(after.euro.all).toEqual(before.euro.all);
    expect(before.all.map((x) => x.cur)).toEqual(['EGP', 'EUR']);
    const [pounds, euros] = before.all;
    // EGP 100,000 of shares and 10 g at EGP 2,400; 10 g gold at €50 and 46.25 g silver at €1
    expect(pounds!.sum).toBeCloseTo(124_000, 6);
    expect(euros!.sum).toBeCloseTo(546.25, 9);
    expect(euros!.shares).toBe(0);
    expect(after.all[1]).toEqual(euros);
    expect(after.all[0]!.sum).toBeCloseTo(148_000, 6);
    // Without anything in a currency there is no total for it, and what has no price is counted as missing
    expect(totals(0, items([coin()], market(), INDEX)).map((x) => x.cur)).toEqual(['EUR']);
    // Shares without a price are named, not forgotten
    expect(totals(0, [], true)).toMatchObject([{ cur: 'EGP', sum: 0 }]);
    const none = totals(5, items([coin({ cur: 'EGP' })], market({ pound: price(null) }), INDEX))[0]!;
    expect(none).toMatchObject({ sum: 5, metals: [{ known: 0, missing: 1 }, { missing: 0 }] });
  });
  it('a purchase in pounds uses the pound and the index of Egypt, one in euros never does', () => {
    const p = one(coin({ cur: 'EGP', paid: 20_000 }));
    expect(p.value).toBeCloseTo(24_000, 6);
    expect(p.row!.real!.rise).toBeCloseTo(20, 9);
    expect(one(coin()).row!.real!.rise).toBeCloseTo(4, 9);
    // Without its own index there is no real gain, although the other one is there
    expect(one(coin(), market(), { EUR: {}, EGP: EGYPT } as never).row!.real).toBeUndefined();
    expect(one(coin({ cur: 'EGP' }), market(), { EUR: AUSTRIA, EGP: {} } as never).row!.real).toBeUndefined();
    // and without its own rate no value
    expect(one(coin({ cur: 'EGP' }), market({ pound: price(null) })).value).toBeUndefined();
    expect(one(coin(), market({ pound: price(null) })).value).toBeCloseTo(500, 9);
  });
  it('missing months are never estimated', () => {
    expect(one(coin({ d: '2026-03-10' })).row).toMatchObject({ why: 'index' });
    expect(one(coin({ d: '2026-11-10' })).row).toMatchObject({ why: 'new' });
  });
  it('without amount: only in the value; without date: in the gain, not in the gain after inflation', () => {
    const list = items([coin(), coin({ d: undefined }), coin({ paid: undefined })], market(), INDEX);
    const x = inCurrency(list, 'EUR');
    expect(x).toMatchObject({ unpaid: 1, unknown: 0, noReal: [{ why: 'date', n: 1 }] });
    expect(x.value).toBeCloseTo(1500, 9);
    expect(x.all).toMatchObject({ cost: 800, covered: 400, without: 1 });
    expect(x.all.value).toBeCloseTo(1000, 9);
    // After inflation exactly as if only the piece with a date existed
    expect(x.all.real).toEqual(inCurrency([list[0]!], 'EUR').all.real);
  });
  it('never uses an exchange rate that is too old', () => {
    expect(one(coin(), market({ euro: price(1.2, '2026-12-10') })).value).toBeUndefined();
  });
  it('refuses damaged entries', () => {
    expect(isPiece(coin())).toBe(true);
    for (const bad of [
      null,
      5,
      {},
      { ...coin(), n: 1.5 },
      { ...coin(), g: 0 },
      { ...coin(), what: 'x' },
      { ...coin(), kind: 'toString' },
      { ...coin(), cur: 'USD' },
      { ...coin(), d: 'x' },
      { ...coin(), paid: 0 },
      { ...coin(), making: 300, tax: 200 },
    ])
      expect(isPiece(bad)).toBe(false);
  });
});

/** Invented: 24 months up to November 2026 */
const answer = eurostat();
describe('the price index of Austria', () => {
  it('is read, and anything unexpected is refused', () => {
    const x = readAustria(answer, TODAY);
    expect([Object.keys(x).length, x['2024-12'], x['2026-11']]).toEqual([24, 90, 101.5]);
    const change = (edit: (j: any) => void) => {
      const j = JSON.parse(answer);
      edit(j);
      return JSON.stringify(j);
    };
    for (const bad of [
      ...['', '<html>Blocked</html>', '{}', '[]', 'null'],
      change((j) => (j.dimension.geo.category.index = { DE: 0 })),
      change((j) => (j.dimension.coicop18.category.index = { CP01: 0 })),
      change((j) => (j.dimension.unit.category.index = { I15: 0, RCH_A: 1 })),
      change((j) => j.size.reverse()),
      change((j) => delete j.value[5] && delete j.value[6]),
      change((j) => (j.value[10] *= 1.2)),
      change((j) => (j.value[47] = 9)),
    ])
      expect(() => readAustria(bad, TODAY)).toThrow();
    expect(() => readAustria(answer, '2026-10-26')).toThrow('not complete');
  });

  function setup(metals: unknown) {
    const w = world(['XAAA'], NOW);
    w.store.changeSettings({ metals } as Partial<Settings>, TODAY);
    const asked: string[] = [];
    const get = async (url: string, init: RequestInit) => {
      asked.push(url + JSON.stringify(init));
      return new Response(answer);
    };
    return {
      w,
      asked,
      cpi: new Cpi(w.store, () => w.clock.now, get, 'AT'),
    };
  }
  it('is loaded once a day and only for purchases in euros; the request tells nothing', async () => {
    for (const none of [undefined, [], [coin({ cur: 'EGP' })], 'x', [null]]) {
      const s = setup(none);
      await s.cpi.tick();
      expect(s.asked).toEqual([]);
    }
    const { w, asked, cpi } = setup([coin({ paid: 7654 })]);
    await cpi.tick();
    await cpi.tick();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain('https://ec.europa.eu/eurostat/');
    expect(asked[0]).not.toMatch(/7654|gold|2026/);
    expect(w.store.cpi('AT').months['2026-11']).toBe(101.5);
    // Two separate files: the index of Egypt is untouched
    expect(w.store.cpi().months).toEqual({});
    expect(w.calls).toEqual([]);
  });
  it('is not used before the owner has accepted exactly the figures that were shown', async () => {
    const { w, cpi } = setup([coin({ d: '2025-01-10' })]);
    await cpi.load();
    const months = w.store.cpi('AT').months;
    const page = () => compose(w.store, w.api, w.clock.now).data.cpiEuro!;
    expect(page().approved).toBeUndefined();
    for (const approve of ['', 'x', cpiSeal(months, '2026-10'), true, null])
      expect(await cpi.act({ approve })).toBe('Not saved.');
    expect(page().approved).toBeUndefined();
    expect(await cpi.act({ approve: cpiSeal(months, '2026-11') })).toBe('Saved.');
    expect(page().approved).toBe(true);
    expect(await cpi.act({ month: '2026-11', seal: cpiSeal(months, '2026-11'), answer: 'wrong' })).toBe('Saved.');
    expect(page().months.at(-1)!.answer).toBe('wrong');
  });
});

function open(settings: Partial<Settings> = {}, change: (d: Data) => void = () => {}) {
  const w = world(['XAAA'], NOW);
  w.store.savePrices('XAAA', {
    loaded: '',
    rows: bars(DAY, 80, 20).map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume]),
  });
  w.store.changeSettings(settings, TODAY);
  const { data, settings: saved } = compose(w.store, w.api, w.clock.now);
  data.markets = market();
  data.cpiEuro = {
    today: TODAY,
    months: Object.entries(AUSTRIA).map(([m, v]) => ({ m, v, seal: 's' + v })),
    approved: true,
  };
  change(data);
  const files = {
    saved: saved!,
    saveWatch: () => {},
    save: (x: Partial<Settings>) => w.store.changeSettings(structuredClone(x), TODAY),
  };
  const c: Context = { data, state: createState(data, files), indexCheck };
  return { w, c, text: () => plain(myPortfolio(c)) };
}
const form = (x: Record<string, string>) => (k: string) =>
  ({ kind: 'coin', what: 'g24', n: '1', g: '10', cur: 'EUR', ...x })[k] ?? '';

describe('on the page', () => {
  it('adds, changes and refuses', () => {
    const { w, c } = open();
    expect(addPiece(c, form({ d: '2026-01-15', paid: '400', making: '20' }))).toBe('');
    expect(w.store.settings()!.metals).toEqual([coin({ making: 20 })]);
    for (const [bad, why] of [
      [{ n: '1.5' }, 'whole number'],
      [{ n: '' }, 'whole number'],
      [{ g: '' }, 'grams'],
      [{ g: '-1' }, 'grams'],
      [{ d: '2026-12-27' }, 'future'],
      [{ d: '0026-01-01' }, 'date'],
      [{ paid: '0' }, 'above zero'],
      [{ paid: '100', making: '80', tax: '30' }, 'cannot be larger'],
      [{ making: '-5' }, 'check the fields'],
      [{ what: 'x' }, 'check the fields'],
    ] as const)
      expect(addPiece(c, form(bad as Record<string, string>)), JSON.stringify(bad)).toContain(why);
    expect(setPiece(c, 0, 'making', '500')).toContain('cannot be larger');
    expect(setPiece(c, 0, '__proto__', '1')).toBe('Not found.');
    expect(setPiece(c, 7, 'n', '1')).toBe('Not found.');
    expect(w.store.settings()!.metals).toHaveLength(1);
    expect(setPiece(c, 0, 'what', 'g21')).toBe('');
    expect(setPiece(c, 0, 'making', '')).toBe('');
    expect(w.store.settings()!.metals).toEqual([coin({ what: 'g21' })]);
  });
  it('shows value, gain, real gain and one total for each currency', () => {
    const trades = { XAAA: { buy: [{ d: '2026-01-07', n: 100, p: 10 }], div: [] } };
    const { c, text } = open({ trades, metals: [coin({ making: 20 })] });
    const t = text();
    expect(t).toContain('Value at world price: €500.00.');
    expect(t).toContain('Paid €400.00, of this making charges €20.00: these are not part of the value.');
    expect(t).toMatch(/Gain \+25\.0% \(\+€100\.00\), real gain \+20\.2% ?\. Prices in Austria rose by 4\.0%/);
    expect(t).toContain('Pounds and euros are never added.');
    expect(t).toContain('A dealer usually pays less');
    const shares = 100 * c.data.STOCKS.XAAA!.p;
    expect(t).toMatch(new RegExp(`Egyptian pounds EGP ${Math.round(shares).toLocaleString('en-GB')} .*Euros €500 `));
    // Not one number that mixes both
    expect(t).not.toContain(Math.round(shares / 48 + 500).toLocaleString('en-GB'));
    expect(t).not.toContain(Math.round(shares + 500 * 48).toLocaleString('en-GB'));
    expect(t).not.toMatch(/NaN|undefined|Infinity|\[object/);
  });
  it('waits for the check of the Austrian figures and says so', () => {
    const { text, c } = open({ metals: [coin()] }, (d) => delete d.cpiEuro!.approved);
    expect(text()).toContain('The price index of Austria waits for your check');
    expect(text()).toContain('These figures are not used yet.');
    expect(text()).toContain('real gain – (the price index waits for your check)');
    c.data.cpiEuro!.approved = true;
    expect(text()).not.toContain('waits for your check');
    c.data.cpiEuro!.months.at(-1)!.answer = 'wrong';
    expect(text()).toContain('bought in or after the newest month');
  });
  it('names what is missing instead of guessing', () => {
    const trades = { XAAA: { buy: [{ n: 100, p: 10 }], div: [] } };
    const none = open(
      { trades, metals: [coin(), coin({ what: 's925' })] },
      (d) => (d.markets = market({ gold: price(null) })),
    ).text();
    expect(none).toContain('Left out of this total: Gold (no price).');
    expect(none).toContain('No value today. Not loaded yet.');
    const rate = open({ trades, metals: [coin()] }, (d) => (d.markets = market({ pound: price(null) }))).text();
    // The rate of the pound does not matter for gold bought in euros
    expect(rate).toContain('Euros €500 Only gold.');
    expect(rate).toContain('Value at world price: €500.00.');
    const old = open({ metals: [coin()] }, (d) => (d.markets.gold.old = 'Invented reason.')).text();
    expect(old).toContain('Not the newest price: Invented reason.');
    for (const t of [none, rate, old]) expect(t).not.toMatch(/NaN|undefined|Infinity/);
  });
  it('starts with euros, and empty and with pounds in the copy for another person', () => {
    const chosen = (c: Context) => myPortfolio(c).text.match(/<option value="(EUR|EGP)" selected/)?.[1];
    expect(chosen(open().c)).toBe('EUR');
    const other = open({}, (d) => (d.META.sender = true));
    expect(chosen(other.c)).toBe('EGP');
    expect(other.text()).not.toContain('Price index of Austria to check');
    expect(other.c.state.metals).toEqual([]);
    expect(open({ metals: [coin()] }, (d) => (d.META.sender = true)).text()).toContain(
      'Price index of Austria to check',
    );
  });
});

describe('the iPhone gets nothing about it', () => {
  const phones: Iphone[] = [];
  afterEach(() => phones.splice(0).forEach((p) => p.stop()));
  const trades = { XAAA: { buy: [{ d: '2026-01-07', n: 100, p: 10 }], div: [] } };
  const secret = coin({ g: 43.21, paid: 7654.32, making: 123.45 });

  it('what it receives is letter by letter the same with and without entries', () => {
    const page = (metals?: Piece[]) => {
      const { w } = open({
        trades,
        ...(metals
          ? {
              metals,
              goldBox: 'hide' as const,
              dealer: { 'coin-g24-43.21': { p: 2468.13, d: TODAY, source: 'PRIVATE-DEALER' } },
              reserve: { cash: 8765.43, spend: 987.65, months: 6, sector: 41 },
              diary: { XAAA: [{ d: '2026-01-07', why: 'PRIVATE-WHY', sell: 'PRIVATE-SELL' }] },
            }
          : {}),
      });
      if (metals)
        w.store.changeCpi((f) => Object.assign(f, { months: AUSTRIA, approved: TODAY, tried: NOW, error: 'x' }), 'AT');
      return JSON.stringify(forPhone(compose(w.store, w.api, w.clock.now)));
    };
    expect(page([secret])).toBe(page());
    expect(page([secret])).not.toMatch(
      /metals|cpiEuro|7654|43\.21|goldBox|dealer|2468|reserve"|8765|987\.65|diary|PRIVATE-/i,
    );
    expect(page([secret])).not.toContain('"OWN"');
    const mac = open({ metals: [secret] }).w;
    expect(JSON.stringify(compose(mac.store, mac.api, mac.clock.now))).toContain('7654.32');
  });
  it('also not over the real connection, and the page there has no such part', async () => {
    const { w } = open({ trades, metals: [secret] });
    const port = 43917;
    const network = async () => ({ router: '02:00:00:00:00:01', address: '127.0.0.1', bits: 8, name: 'my-mac' });
    const iphone = new Iphone(w.store, { now: () => w.clock.now, port, possible: true, network });
    phones.push(iphone);
    localServer({ store: w.store, api: w.api, pages: 'does-not-exist', now: () => w.clock.now, iphone });
    await iphone.act({ on: true, password: 'four invented words here' });
    const ask = (path: string, headers: Record<string, string> = {}, body = '') =>
      new Promise<{ text: string; cookie: string }>((done, fail) => {
        const host = `my-mac.local:${port}`;
        const r = request(
          {
            host: '127.0.0.1',
            port,
            path,
            method: body ? 'POST' : 'GET',
            rejectUnauthorized: false,
            headers: { host, origin: `https://${host}`, ...headers },
          },
          (res) => {
            let text = '';
            res
              .on('data', (x) => (text += x))
              .on('end', () => done({ text, cookie: String(res.headers['set-cookie']).split(';')[0]! }));
          },
        );
        r.on('error', fail).end(body);
      });
    const { cookie } = await ask(
      '/sign-in',
      { 'content-type': 'application/x-www-form-urlencoded' },
      'password=four+invented+words+here',
    );
    const { text } = await ask('/api/page', { cookie });
    const got = JSON.parse(text);
    expect(got.phone).toBe(true);
    expect(got.settings.trades).toEqual(trades);
    expect(text).not.toMatch(/metals|cpiEuro|7654|43\.21|123\.45/i);
    const c: Context = {
      data: got.data,
      indexCheck,
      state: createState(got.data, { saved: got.settings, save: () => {}, saveWatch: () => {} }),
    };
    expect(plain(myPortfolio(c))).not.toMatch(/gold|silver|Austria|euro/i);
  });
});
