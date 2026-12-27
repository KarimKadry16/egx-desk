import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cairo, dueDay } from '../../local/calendar.ts';
import { merge, problem, withoutRepeats } from '../../local/check.ts';
import { compose } from '../../local/compose.ts';
import { seal } from '../../local/figures.ts';
import { checkSplits, decide, loadPrices } from '../../local/load.ts';
import { localServer } from '../../local/server.ts';
import { adjust, sharesChanged, thin, turnover, type Row } from '../../src/calc/prices.ts';
import { bars, invented, KEY, world } from '../local/world.ts';

const DAY = '2026-12-27'; // a Sunday
type World = ReturnType<typeof world>;
/** Prices for every company and the index up to `last` */
function deliver(w: World, last = DAY, tickers = w.store.watchlist()) {
  for (const t of tickers) w.answers.set(`eod/${t}.EGX`, { body: bars(last, 80, 50) });
  w.answers.set('eod/EGX30.INDX', { body: bars(last, 80, 9000) });
}
const load = (w: World) => loadPrices(w.store, w.api, w.clock.now);
const page = (w: World) => compose(w.store, w.api, w.clock.now);
const last = (w: World, t: string) => w.store.prices(t)?.rows.at(-1)?.[0];

describe('trading days', () => {
  it('a day counts only after the close in Cairo, in winter and summer', () => {
    expect(cairo(new Date('2026-12-27T12:59:00Z'))).toEqual({ day: DAY, time: '14:59' });
    expect(dueDay(new Date('2026-12-27T12:59:00Z'))).toBe('2026-12-24');
    expect(dueDay(new Date('2026-12-27T13:00:00Z'))).toBe(DAY);
    expect(dueDay(new Date('2026-07-05T11:59:00Z'))).toBe('2026-07-02');
    expect(dueDay(new Date('2026-07-05T12:00:00Z'))).toBe('2026-07-05');
    expect(dueDay(new Date('2026-12-26T20:00:00Z'))).toBe('2026-12-24');
  });
});

describe('checks of a delivery', () => {
  const ok: Row[] = [
    ['2026-12-23', 10, 11, 9, 10, 5],
    ['2026-12-24', 10, 11, 9, 10, 5],
  ];
  it('accepts good prices and refuses impossible ones', () => {
    expect(problem(ok)).toBeNull();
    expect(problem([])).toContain('no prices');
    for (const bad of [
      ['2026-12-25', 10, 9, 8, 10, 5],
      ['2026-12-25', 10, 11, 0, 10, 5],
      ['2026-12-25', 10, 11, 9, null, 5],
      ['2026-12-25', 10, 11, 9, '10', 5],
      ['2026-12-24', 10, 11, 9, 10, 5],
      ['bad', 10, 11, 9, 10, 5],
    ])
      expect(problem([...ok, bad as Row]), String(bad)).not.toBeNull();
  });
  it('drops index values that only repeat the day before', () => {
    const flat: Row = ['2026-12-25', 10, 10, 10, 10, 5];
    expect(withoutRepeats([...ok, flat])).toEqual(ok);
    expect(withoutRepeats([ok[0]!, ['2026-12-24', 12, 12, 12, 12, 5]])).toHaveLength(2);
  });
  it('keeps old days, allows late corrections and reports changed history', () => {
    const old = bars('2026-12-24', 30, 50).map((b): Row => [b.date, b.open, b.high, b.low, b.close, b.volume]);
    const change = (i: number) => old.map((r, k): Row => (k === i ? [r[0], r[1], r[2], r[3], r[4] * 1.1, r[5]] : r));
    expect(merge(old, change(28))).toMatchObject({ rows: { length: 30 } });
    expect(merge(old, change(3))).toEqual({ changed: old[3]![0] });
    expect(merge(old, old.slice(-3))).toEqual({ rows: old });
  });
});

describe('splits and number of shares', () => {
  const rows: Row[] = [
    ['2026-01-01', 100, 110, 90, 100, 10],
    ['2026-01-04', 50, 55, 45, 50, 20],
  ];
  it('adjusts only for a confirmed split', () => {
    const e = { date: '2026-01-04', ratio: 2 };
    expect(adjust(rows, [{ ...e, status: 'adjust' }])).toEqual([['2026-01-01', 50, 55, 45, 50, 20], rows[1]]);
    expect(adjust(rows, [{ ...e, status: 'ask' }])).toEqual(rows);
    expect(adjust(rows, [{ ...e, status: 'never' }])).toEqual(rows);
  });
  it('stops the valuation after a change of more than 5%, until the figures are newer', () => {
    const counts = [
      { date: '2026-01-01', shares: 100 },
      { date: '2026-06-01', shares: 188, reason: 'merger' },
    ];
    expect(sharesChanged(counts)).toMatchObject({ date: '2026-06-01', reason: 'merger', change: expect.closeTo(88) });
    expect(sharesChanged(counts, { date: '2026-03-31', shares: 100 })).not.toBeNull();
    expect(sharesChanged(counts, { date: '2026-06-30', shares: 188 })).toBeNull();
    expect(sharesChanged([counts[0]!, { date: '2026-02-01', shares: 105 }])).toBeNull();
    expect(sharesChanged([counts[0]!, { date: '2026-02-01', shares: 94 }])).not.toBeNull();
    expect(sharesChanged([])).toBeNull();
  });
  it('warns at the approved limits', () => {
    expect([null, 999_999, 1e6, 4_999_999, 5e6].map(thin)).toEqual([null, 'very little', 'little', 'little', null]);
    expect(turnover([...rows, ['2026-01-05', 1, 1, 1, 1, 7]])).toBe(1000);
    expect(turnover(rows)).toBe(1000);
    expect(turnover([])).toBeNull();
  });
});

describe('loading', () => {
  it('needs one request for each company and the index, and then none', async () => {
    const w = world(['XAAA', 'XBBB']);
    w.store.saveSymbols({ XAAA: 'A' });
    deliver(w);
    expect(page(w).status.load).toBe(3);
    expect((await load(w)).join()).toContain('New prices for XAAA, XBBB, EGX30');
    expect(w.calls).toHaveLength(3);
    expect(page(w).status).toMatchObject({ used: 3, load: 0, warnings: [], questions: [] });
    expect((await load(w)).join()).toContain('up to date');
    expect(w.calls).toHaveLength(3);
  });
  it('asks only once if the new closing prices are not there yet', async () => {
    const w = world(['XAAA', 'XBBB', 'XCCC']);
    w.store.saveSymbols({ XAAA: 'A' });
    deliver(w);
    await load(w);
    w.clock.now = new Date('2026-12-28T14:00:00Z');
    expect((await load(w)).join()).toContain('No newer closing prices yet');
    expect(w.calls).toHaveLength(5); // 3 companies, index, one try
    deliver(w, '2026-12-28');
    await load(w);
    expect(last(w, 'XCCC')).toBe('2026-12-28');
    expect(w.calls).toHaveLength(9);
  });
  it('a suspended company does not keep the others from loading', async () => {
    const w = world(['XAAA', 'XBBB']);
    w.store.saveSymbols({ XAAA: 'A' });
    deliver(w);
    w.answers.set('eod/XAAA.EGX', { body: bars('2026-12-15', 80, 50) });
    await load(w);
    w.clock.now = new Date('2026-12-28T14:00:00Z');
    deliver(w, '2026-12-28', ['XBBB']);
    await load(w);
    expect(last(w, 'XBBB')).toBe('2026-12-28');
    expect(page(w).data.STOCKS.XAAA!.d).toBe('15 Dec 2026, outdated');
    expect(page(w).status.warnings.join()).toContain('XAAA: the last price is from 15 Dec 2026');
  });
  it('a running trading day is not a closing price', async () => {
    const w = world(['XAAA'], '2026-12-27T11:33:00Z');
    deliver(w);
    await load(w);
    expect(last(w, 'XAAA')).toBe('2026-12-24');
    expect(last(w, 'EGX30')).toBe('2026-12-24');
  });
  it('never sends more than 20 requests a day, also after a restart and across steps', async () => {
    const many = Array.from({ length: 25 }, (_, i) => 'XT' + String.fromCharCode(65 + i) + 'A');
    const w = world(many);
    deliver(w);
    expect(page(w).status.warnings.join()).toContain('need 26 requests a day');
    expect((await load(w)).join()).toContain('requests are used up');
    await load(w);
    await checkSplits(w.store, w.api, w.clock.now);
    expect(w.calls).toHaveLength(20);
    w.clock.now = new Date('2026-12-28T00:30:00Z');
    await load(w); // the rest, still for the same trading day
    expect(many.every((t) => last(w, t) === DAY)).toBe(true);
    expect(w.calls).toHaveLength(20 + 5 + 1 + 1);
  });
  it('counts failed requests and stops when the provider is not reachable', async () => {
    const w = world(['XAAA', 'XBBB']);
    w.answers.set('eod/XAAA.EGX', { fail: true });
    expect((await load(w)).join()).toContain('did not answer');
    expect(w.calls).toHaveLength(1);
    expect(page(w).status.used).toBe(1);
  });
  it.each([
    [401, 'did not accept the key'],
    [402, 'limit is reached'],
    [404, 'does not know this ticker'],
    [500, 'error 500'],
  ])('explains error %i and keeps the old prices', async (status, text) => {
    const w = world(['XAAA']);
    deliver(w, '2026-12-24');
    await load(w);
    w.answers.set('eod/XAAA.EGX', { status });
    expect((await load(w)).join()).toContain(text);
    expect(last(w, 'XAAA')).toBe('2026-12-24');
  });
  it('keeps the old prices if a delivery is wrong', async () => {
    const w = world(['XAAA']);
    deliver(w, '2026-12-24');
    await load(w);
    const bad = bars(DAY, 80, 50);
    bad[40]!.low = -1;
    w.answers.set('eod/XAAA.EGX', { body: bad });
    expect((await load(w)).join()).toContain('The old prices stay');
    expect(last(w, 'XAAA')).toBe('2026-12-24');
  });
  it('works without a key and without any company', async () => {
    const w = world([]);
    writeFileSync(w.env, 'EODHD_API_KEY=\n');
    expect(page(w).status.key).toBe(false);
    expect(page(w).data.DEFAULT).toEqual([]);
    expect((await load(w)).join()).toContain('No EODHD key');
    expect(w.calls).toHaveLength(0);
  });
  it('never writes or shows the key', async () => {
    const w = world(['XAAA', 'XBBB']);
    deliver(w);
    w.answers.set('eod/XBBB.EGX', { fail: true });
    const seen = [await load(w), page(w), w.store.requests(), w.store.symbols(), w.store.prices('XAAA')];
    expect(JSON.stringify(seen)).not.toContain(KEY);
  });
});

describe('questions to the owner', () => {
  const SPLIT = '2026-11-10';
  async function split(reported: boolean) {
    const w = world(['XAAA']);
    deliver(w);
    w.answers.set('eod/XAAA.EGX', { body: bars(DAY, 80, 50, 1e6, SPLIT) });
    if (reported) w.answers.set('splits/XAAA.EGX', { body: [{ date: SPLIT, split: '2.000000/1.000000' }] });
    await load(w);
    return w;
  }
  it('a halved price asks about the reported split and shows no levels until then', async () => {
    const w = await split(true);
    expect(page(w).status.questions).toEqual([{ t: 'XAAA', name: 'Amber Mills', date: SPLIT, ratio: 2 }]);
    expect(page(w).data.DAILY.XAAA!.stop).toBeTruthy();
    expect(decide(w.store, 'XAAA', SPLIT, true)).toBe(true);
    const p = page(w);
    expect(p.status.questions).toEqual([]);
    expect(p.data.DAILY.XAAA!.stop).toBeUndefined();
    expect(Math.max(...p.data.DAILY.XAAA!.r.map((r) => r[1]))).toBeLessThan(27);
    expect(w.store.prices('XAAA')!.rows[0]![4]).toBeGreaterThan(45); // stored as delivered
  });
  it('a large move without a reported split can only be confirmed as real', async () => {
    const w = await split(false);
    expect(page(w).status.questions).toEqual([{ t: 'XAAA', name: 'Amber Mills', date: SPLIT }]);
    expect(decide(w.store, 'XAAA', SPLIT, true)).toBe(false);
    expect(decide(w.store, 'XAAA', SPLIT, false)).toBe(true);
    expect(page(w).data.DAILY.XAAA!.stop).toBeUndefined();
  });
  it('a locked event such as a merger is never adjusted, even if a split is reported', async () => {
    const w = world(['XAAA']);
    deliver(w);
    w.store.changeCompany('XAAA', (c) => {
      c.events = [{ date: '2026-11-25', status: 'never', reason: 'merger' }];
      c.shares = [
        { date: '2026-11-24', shares: 100 },
        { date: '2026-11-25', shares: 188, reason: 'merger' },
      ];
    });
    w.answers.set('splits/XAAA.EGX', { body: [{ date: '2026-11-29', split: '1.88/1' }] });
    await load(w);
    const before = page(w).data.DAILY.XAAA;
    await checkSplits(w.store, w.api, w.clock.now);
    expect(page(w).status.questions).toEqual([]);
    expect(page(w).data.DAILY.XAAA).toEqual(before);
    expect(page(w).data.STOCKS.XAAA!.missing).toContain('Not reliable yet: the number of shares changed by 88%');
  });
  it('splits are checked once in 30 days', async () => {
    const w = world(['XAAA', 'XBBB']);
    deliver(w);
    await load(w);
    expect(page(w).status.splits).toBe(2);
    await checkSplits(w.store, w.api, w.clock.now);
    expect(page(w).status.splits).toBe(0);
    w.clock.now = new Date('2027-02-01T14:00:00Z');
    expect(page(w).status.splits).toBe(2);
  });
});

it('the watchlist file keeps its other text', () => {
  const w = world(['XAAA']);
  const path = join(w.dir, 'watchlist.md');
  writeFileSync(path, '# Mine\r\n\r\nMy note.\r\n\r\n- XAAA\r\n');
  expect(w.store.watchlist()).toEqual(['XAAA']);
  w.store.saveWatchlist(['XBBB', 'XAAA']);
  expect(readFileSync(path, 'utf8')).toBe('# Mine\n\nMy note.\n\n- XBBB\n- XAAA\n');
});
it('a damaged file is reported and not overwritten', () => {
  const w = world(['XAAA']);
  writeFileSync(join(w.dir, 'local', 'companies.json'), '{');
  expect(() => page(w)).toThrow('private/local/companies.json is damaged');
});

describe('the program on this computer', () => {
  let close = () => {};
  afterEach(() => close());
  async function open(w: World) {
    const server = localServer({ store: w.store, api: w.api, pages: join(w.dir, 'pages'), now: () => w.clock.now });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    close = () => server.close();
    const port = (server.address() as { port: number }).port;
    return (path: string, headers: Record<string, string> = {}, body?: string, method = body ? 'POST' : 'GET') =>
      new Promise<{ code: number; text: string }>((done, fail) => {
        const req = request({
          port,
          host: '127.0.0.1',
          path,
          method,
          headers: { host: `localhost:${port}`, ...headers },
        });
        req.on('error', fail).on('response', async (res) => {
          let text = '';
          for await (const part of res) text += part;
          done({ code: res.statusCode!, text });
        });
        req.end(body);
      }).then((r) => ({ ...r, own: { origin: `http://localhost:${port}`, 'content-type': 'application/json' } }));
  }
  it('answers only its own page', async () => {
    const w = world(['XAAA']);
    const ask = await open(w);
    const { own, code } = await ask('/api/page');
    expect(code).toBe(200);
    expect((await ask('/api/page', { host: 'other.invalid' })).code).toBe(403);
    expect((await ask('/api/load', { ...own, origin: 'https://other.invalid' }, '{}')).code).toBe(403);
    expect((await ask('/api/load', { 'content-type': 'application/json' }, '{}')).code).toBe(403);
    expect((await ask('/api/load', { ...own, 'content-type': 'text/plain' }, '{}')).code).toBe(403);
    expect((await ask('/api/load')).code).toBe(403);
    expect(w.calls).toHaveLength(0);
  });
  it('never hands out other files', async () => {
    const ask = await open(world(['XAAA']));
    for (const path of ['/.env', '/../.env', '/..%2f.env', '/%2e%2e/.env', '/..%5c.env', '/../watchlist.md', '/%00']) {
      const r = await ask(path);
      expect(r.code, path).not.toBe(200);
      expect(r.text).not.toContain(KEY);
    }
  });
  it('saves a changed watchlist and refuses unknown or invalid tickers', async () => {
    const w = world(['XAAA']);
    w.store.saveSymbols({ XAAA: 'A', XBBB: 'B' });
    const ask = await open(w);
    const { own } = await ask('/api/page');
    const send = async (tickers: unknown) => (await ask('/api/watchlist', own, JSON.stringify({ tickers }))).text;
    expect(await send(['XBBB', 'XAAA'])).toContain('XBBB added');
    expect(await send(['XZZZ', 'XAAA'])).toContain('no such company');
    expect(await send(['../x'])).toContain('not saved');
    expect(await send('XAAA')).toContain('not saved');
    expect(w.store.watchlist()).toEqual(['XBBB', 'XAAA']);
  });
  it('saves settings and answers only from its own page and only in the right shape', async () => {
    const w = world(['XAAA']);
    const file = invented();
    w.setFigures({ XAAA: file });
    const ask = await open(w);
    const { own } = await ask('/api/page');
    const send = async (path: string, body: unknown, headers: Record<string, string> = own) =>
      (await ask('/api/' + path, headers, JSON.stringify(body))).code;
    expect(await send('settings', { changes: { hold: { XAAA: [5, 10] } } })).toBe(200);
    expect(await send('settings', { changes: { hold: {} } }, { ...own, origin: 'https://other.invalid' })).toBe(403);
    for (const changes of [{}, null, { hold: [] }, { hold: null }, { other: {} }, { watch: ['X'] }, { read: 3 }])
      expect(await send('settings', { changes }), JSON.stringify(changes)).toBe(400);
    expect(w.store.settings()).toEqual({ hold: { XAAA: [5, 10] } });
    const right = { t: 'XAAA', id: 'eps', answer: 'correct', seal: seal(file, file.figures[2]!) };
    for (const wrong of [{ seal: 'x' }, { answer: 'maybe' }, { id: 'none' }, { t: '__proto__' }, { t: 'XBBB' }])
      expect(await send('check', { ...right, ...wrong }), JSON.stringify(wrong)).toBe(400);
    expect(w.store.checks()).toEqual({});
    expect(await send('check', right)).toBe(200);
    expect(w.store.checks().XAAA!.eps!.answer).toBe('correct');
  });
  it('hands out only pictures of reports', async () => {
    const w = world(['XAAA']);
    mkdirSync(join(w.dir, 'local', 'pictures', 'XAAA'), { recursive: true });
    writeFileSync(w.store.picture('XAAA', 'eps.png'), 'picture');
    const ask = await open(w);
    expect(await ask('/api/picture/XAAA/eps.png')).toMatchObject({ code: 200, text: 'picture' });
    for (const p of ['XAAA/none.png', 'XAAA/..%2f..%2frequests.json', 'XAAA/../../settings.json', '../x.png'])
      expect((await ask('/api/picture/' + p)).code, p).not.toBe(200);
  });
  // Found by the owner on 27 December 2026: a test build had emptied the page of the running dashboard
  it('a later build cannot change or empty a running dashboard', async () => {
    const w = world(['XAAA']);
    const dir = join(w.dir, 'pages');
    mkdirSync(join(dir, 'assets'), { recursive: true });
    writeFileSync(join(dir, 'index.html'), '<meta name="version" content="one" />');
    writeFileSync(join(dir, 'assets', 'a.js'), 'first');
    const ask = await open(w);
    writeFileSync(join(dir, 'index.html'), '<meta name="version" content="two" />');
    rmSync(join(dir, 'assets'), { recursive: true });
    expect((await ask('/')).text).toContain('one');
    expect((await ask('/assets/a.js')).text).toBe('first');
    const { own, text } = await ask('/api/page');
    expect(JSON.parse(text).version).toBe('one');
    const save = (version: string) =>
      ask('/api/settings', { ...own, 'x-egx-version': version }, '{"changes":{"read":"3"}}');
    expect(await save('two')).toMatchObject({ code: 409, text: expect.stringContaining('reload this page') });
    expect(w.store.settings()).toBeNull();
    expect((await save('one')).code).toBe(200);
  });
  it('tests never use the folder or port of the dashboard', () => {
    const read = (f: string) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
    expect(JSON.parse(read('package.json')).scripts['test:local']).toContain('--outDir dist-test');
    for (const f of ['tests/local/serve.ts', 'tests/local/serve-figures.ts', 'playwright.local.config.ts'])
      expect(read(f), f).not.toMatch(/dist-local|4180|private\//);
  });
});
