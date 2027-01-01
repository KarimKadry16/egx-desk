import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  actGems,
  gemId,
  gemSeal,
  gemsPage,
  goodLimits,
  judge,
  LIMITS,
  noteGems,
  partProblem,
} from '../../local/gems.ts';
import type { Answer, GemCompany } from '../../local/types.ts';
import type { Row } from '../../src/calc/prices.ts';
import { bars, gem, index, world } from '../local/world.ts';

const market = { price: 20, day: '2026-12-31', trading: 5e6 };
const answers = (c: GemCompany, answer: Answer = 'correct', only?: string) =>
  Object.fromEntries(
    (c.parts ?? []).map((p) => [
      gemId(p),
      { answer: !only || p.id === only ? answer : 'correct', seal: gemSeal(c, p) },
    ]),
  ) as Record<string, { answer: Answer; seal: string }>;
const run = (c: GemCompany, more: Partial<Parameters<typeof judge>[0]> = {}) =>
  judge({ company: c, answers: answers(c), index: index(), market, ...more });
const rule = (x: ReturnType<typeof judge>, id: string) => x.rules.find((r) => r.id === id)!;

describe('the rules', () => {
  it('a company that meets every rule, with every page checked', () => {
    const x = run(gem());
    expect(x.rules.map((r) => [r.id, r.state])).toEqual(
      ['profit', 'growth', 'return', 'loans', 'cash', 'oneOff', 'audit', 'trading', 'price'].map((id) => [id, 'met']),
    );
    expect(x.group).toBe('all');
    // 20 × 100 million shares = 2,000 million; profit 300, free cash flow 330
    expect(x.price!.pe).toBeCloseTo(2000 / 300);
    expect(x.price!.pf).toBeCloseTo(2000 / 330);
    expect(x.price!.yield).toBeCloseTo(15);
    // 2021 with the equity at its end, later years with the average
    expect(x.years[0]).toMatchObject({ return: 25, atEnd: true });
    expect(x.years[1]!.return).toBeCloseTo(150 / 4.5);
  });
  it.each([
    ['profit', { 2023: { profit: -1 } }, 'Loss in 2023.'],
    ['growth', { 2025: { profit: 150 } }, 'Prices rose by 61%'],
    ['return', { 2021: { equity: 700 } }, 'lowest 14% in 2021 (limit 15%)'],
    ['loans', { 2025: { loans: [500, 51] } }, 'Loans are 50% of equity (limit 50%).'],
    ['cash', { 2025: { cash: 20 }, 2024: { cash: 20 } }, 'positive in 3 of 5 years'],
    ['oneOff', { 2022: { gains: [90, 10] } }, 'at most 53% of the profit before tax, in 2022'],
  ] as [string, Parameters<typeof gem>[1], string][])('missed: %s', (id, change, text) => {
    const x = run(gem({}, change));
    expect(rule(x, id)).toMatchObject({ state: 'missed', text: expect.stringContaining(text) });
  });
  it('the limits themselves are still met', () => {
    expect(rule(run(gem({}, { 2025: { loans: [550] } })), 'loans').state).toBe('met');
    const x = run(gem(), { market: { ...market, price: 30, trading: 1e6 } });
    expect([rule(x, 'price').state, rule(x, 'trading').state]).toEqual(['met', 'met']);
    expect(rule(run(gem(), { market: { ...market, price: 30.1 } }), 'price').state).toBe('missed');
  });
  it('free cash flow: too small a part of the profits is missed, also when it is always positive', () => {
    const low = Object.fromEntries(['2021', '2022', '2023', '2024', '2025'].map((y, i) => [y, { cash: 60 + 40 * i }]));
    expect(rule(run(gem({}, low)), 'cash')).toMatchObject({
      state: 'missed',
      text: expect.stringContaining('positive in 5 of 5 years'),
    });
  });
  it('an average return below the limit is missed, even if no single year is too weak', () => {
    const equity = (x: number) => ({ equity: x });
    const c = gem(
      {},
      { 2021: equity(550), 2022: equity(1000), 2023: equity(1350), 2024: equity(1500), 2025: equity(1800) },
    );
    expect(rule(run(c), 'return')).toMatchObject({
      state: 'missed',
      text: expect.stringMatching(/^Average 18% .*lowest 17%/),
    });
  });
  it('real growth is not decided without the price index or in another currency', () => {
    expect(rule(run(gem(), { index: {} }), 'growth').state).toBe('open');
    expect(rule(run(gem({ currency: 'USD' })), 'growth').text).toContain('Inflation in USD is not stored.');
    expect(rule(run(gem({ currency: 'USD' })), 'price').state).toBe('open');
  });
});

describe('the groups', () => {
  const group = (c: GemCompany, more = {}) => run(c, more).group;
  it('follow the rules', () => {
    expect(group(gem(), { market: { ...market, price: 90 } })).toBe('price');
    expect(group(gem({}, { 2025: { loans: [900] } }))).toBe('one');
    expect(group(gem({ audit: { ok: false, text: 'x' } }))).toBe('one');
    expect(group(gem({ audit: { ok: false, text: 'x' } }, { 2025: { loans: [900] } }))).toBe('no');
    expect(group(gem(), { market: { ...market, trading: 9e5 } })).toBe('no');
  });
  it('an unchecked page, a missing price or a changed figure never meets all rules', () => {
    expect(group(gem(), { answers: {} })).toBe('possible');
    expect(group(gem(), { market: undefined })).toBe('possible');
    expect(group(gem({ parts: [] }))).toBe('possible');
    const now = gem({}, { 2025: { profit: 310 } });
    expect(run(now, { answers: answers(gem()) })).toMatchObject({ group: 'possible', right: 4, checked: false });
  });
  it('a figure that you call wrong or uncertain is not used', () => {
    for (const a of ['wrong', 'unsure'] as const) {
      const x = run(gem(), { answers: answers(gem(), a, 'p2025') });
      expect(x.group).toBe('missing');
      expect(x.missing).toBe('Some figures are missing or not confirmed by you.');
      expect(x.years.at(-1)).toMatchObject({ profit: undefined, loans: undefined });
      expect(x.price).toBeUndefined();
    }
  });
  it('a missing year, and a year that cannot be compared, are figures missing', () => {
    const x = run(gem({ gap: 'No report for 2022.' }, { 2022: null }));
    expect(x).toMatchObject({ group: 'missing', missing: 'No report for 2022.' });
    expect(rule(x, 'profit')).toMatchObject({
      state: 'open',
      text: 'A profit in the 4 years read. 5 years are needed.',
    });
    const merged = run(gem({}, { 2022: null, 2023: { apart: 'Merger.', profit: -500 }, 2025: { loans: [900] } }));
    expect(merged.group).toBe('missing'); // although one rule is missed
    expect(rule(merged, 'profit').text).toContain('in the 3 years read');
    expect(merged.years.find((y) => y.year === '2023')).toMatchObject({ apart: 'Merger.', profit: -5e8 });
    // The year after it starts again with the equity at its end
    expect(merged.years.find((y) => y.year === '2024')).toMatchObject({ atEnd: true });
  });
  it('years before the last five are not used', () => {
    const c = gem();
    c.years['2020'] = { day: '2020-12-31', profit: -10, equity: 350 };
    expect(run(c).group).toBe('all');
    expect(run(c).years).toHaveLength(5);
    expect(run(c).years[0]!.return).toBeCloseTo(100 / 3.75);
  });
});

it('a printed figure that is not the used one is reported and not used', () => {
  const c = gem();
  expect(c.parts!.map((p) => partProblem(c, p))).toEqual(['', '', '', '', '']);
  c.parts![4]!.values[0]![2] = ['301'];
  expect(partProblem(c, c.parts![4]!)).toBe('A figure does not fit: profit, 2025.');
  expect(run(c).group).toBe('missing');
  const plain = gem({ reports: { r: { title: 'x', url: 'http://example.com' } } });
  expect(partProblem(plain, plain.parts![0]!)).toBe('The source is missing.');
});

it('limits: only known ones inside their range', () => {
  expect(goodLimits({ pe: 12.5, cash: 0 })).toBe(true);
  for (const x of [null, {}, { pe: 0 }, { pe: '9' }, { cash: 201 }, { toString: 1 }, { pe: NaN }, { positive: 6 }])
    expect(goodLimits(x)).toBe(false);
});

const tried = (w: ReturnType<typeof world>, ...at: string[]) =>
  w.store.changeAuto((a) => {
    a.tries = at.map((x) => ({ at: x, day: '2026-12-31', auto: true, result: 'none' as const }));
  });

describe('stored on the computer', () => {
  const LAST = '2026-12-31';
  const rows = (price: number, split = '') =>
    bars(LAST, 80, price, 1e6, split).map((b): Row => [b.date, b.open, b.high, b.low, b.close, b.volume]);
  function ready(now = '2027-01-01T09:00:00Z') {
    const w = world(['XAAA'], now);
    w.store.savePrices('XAAA', { loaded: '', rows: rows(50) });
    w.store.savePrices('EGX30', { loaded: '', rows: rows(9000) });
    w.store.changeCpi((f) => (f.months = index()));
    w.setGems({ XGAA: gem(), XGBB: gem({ audit: { ok: false, text: 'x' } }, { 2025: { loans: [900] } }) });
    w.answers.set('eod/XGAA.EGX', { body: bars(LAST, 80, 20) });
    const act = (body: unknown) => actGems(w.store, w.api, w.clock.now, body);
    return { ...w, act, page: () => gemsPage(w.store, w.clock.now)! };
  }
  it('no file, no page', () => {
    const w = world(['XAAA']);
    expect(gemsPage(w.store, w.clock.now)).toBeUndefined();
  });
  it('prices only on Friday and Saturday, after the own ones, and only for companies still in question', async () => {
    const w = ready();
    expect(await w.act({ load: true })).toBe('Prices loaded: 1 of 1.');
    expect(w.calls).toEqual(['eod/XGAA.EGX']);
    expect(w.page().cards[0]).toMatchObject({ price: { day: '31 Dec 2026' }, group: 'possible' });
    expect(await w.act({ load: true })).toBe('All prices that are needed are loaded.');
    expect(w.calls).toHaveLength(1);

    const thursday = ready('2026-12-31T20:00:00Z');
    expect(await thursday.act({ load: true })).toContain('only on Friday and Saturday');
    const early = ready();
    early.store.savePrices('XAAA', { loaded: '', rows: rows(50).slice(0, -1) });
    expect(await early.act({ load: true })).toContain('Your own prices come first');
    expect([...thursday.calls, ...early.calls]).toEqual([]);
  });
  describe('the own prices of Thursday are late', () => {
    const [ONE, TWO] = ['2027-01-01T06:00:00Z', '2027-01-01T07:30:00Z'];
    function late() {
      const w = ready();
      w.store.saveSymbols({ XAAA: 'XAAA' });
      w.store.savePrices('XAAA', { loaded: '', rows: rows(50).slice(0, -1) });
      w.store.savePrices('EGX30', { loaded: '', rows: rows(9000).slice(0, -1) });
      w.answers.set('eod/XGAA.EGX', { body: bars('2026-12-30', 80, 20) });
      return w;
    }
    const used = (w: ReturnType<typeof late>, n: number) =>
      w.store.saveRequests(Array.from({ length: n }, () => ({ day: '2027-01-01', at: '', name: 'x', status: 200 })));

    it('after two tries on the same day the newest prices that exist are used, with their date', async () => {
      const w = late();
      tried(w, '2026-12-31T16:00:00Z', '2026-12-31T20:30:00Z', ONE);
      expect(await w.act({ load: true })).toContain('Those of 31 Dec 2026 are not complete yet.');
      expect(w.calls).toEqual([]);
      tried(w, ONE, TWO);
      expect(w.page().load.note).toContain('normally of 30 Dec 2026');
      expect(await w.act({ load: true })).toBe('Prices loaded: 1 of 1.');
      expect(w.page().cards[0]!.price!.day).toBe('30 Dec 2026');
      // The same prices are not asked for again
      expect(await w.act({ load: true })).toBe('All prices that are needed are loaded.');
      expect(w.calls).toHaveLength(1);
    });
    it('a try that failed says nothing about the prices, and on a Sunday the rule does not hold', async () => {
      const w = late();
      tried(w, ONE, TWO);
      w.store.changeAuto((a) => (a.tries[1]!.result = 'failed'));
      expect(await w.act({ load: true })).toContain('Your own prices come first');
      w.clock.now = new Date('2027-01-03T08:00:00Z');
      tried(w, '2027-01-03T06:00:00Z', '2027-01-03T07:30:00Z');
      expect(await w.act({ load: true })).toContain('only on Friday and Saturday');
      expect(w.calls).toEqual([]);
    });
    it('keeps the requests for loading the own prices once', async () => {
      const w = late();
      tried(w, ONE, TWO);
      used(w, 18); // one company and the index need the other two
      expect(await w.act({ load: true })).toContain('Not enough free requests');
      expect(w.calls).toEqual([]);
      used(w, 17);
      expect(await w.act({ load: true })).toBe('Prices loaded: 1 of 1.');
    });
    it('asks again once the own prices have arrived', async () => {
      const w = late();
      tried(w, ONE, TWO);
      await w.act({ load: true });
      w.store.savePrices('XAAA', { loaded: '', rows: rows(50) });
      w.store.savePrices('EGX30', { loaded: '', rows: rows(9000) });
      w.store.changeAuto((a) => (a.loaded = '2027-01-01T12:00:00Z'));
      w.answers.set('eod/XGAA.EGX', { body: bars(LAST, 80, 20) });
      expect(w.page().load).toMatchObject({ list: ['XGAA'], why: '', note: '' });
      await w.act({ load: true });
      expect(w.page().cards[0]!.price!.day).toBe('31 Dec 2026');
    });
    it('one own company without a trade on the last day does not block the weekend', () => {
      const w = late();
      w.store.savePrices('EGX30', { loaded: '', rows: rows(9000) });
      w.store.saveWatchlist(['XAAA', 'XBBB']);
      w.store.savePrices('XBBB', { loaded: '', rows: rows(50) });
      tried(w, '2026-12-31T20:30:00Z');
      w.store.changeAuto((a) => (a.tries[0]!.result = 'new'));
      expect(w.page().load.why).toBe('');
    });
  });
  it('a price jump after the day of the number of shares stops the price', () => {
    const w = ready();
    w.store.savePrices('XGAA', { loaded: '', rows: rows(40, '2026-12-01') });
    const card = w.page().cards[0]!;
    expect(card.price).toBeUndefined();
    expect(card.rules.find((r) => r.id === 'price')!.text).toBe(
      'Not used: the price jumped on 1 Dec 2026. It may be a split or free shares.',
    );
  });
  it('limits are saved, can be taken back, and each change of a group is written down', async () => {
    const w = ready();
    noteGems(w.store, w.clock.now, 'new figures');
    noteGems(w.store, w.clock.now, 'new figures');
    expect(w.store.gemHistory()).toHaveLength(2);
    expect(await w.act({ limits: { loans: 5 } })).toBe('Saved.');
    expect(await w.act({ limits: { loans: -5 } })).toBe('Not saved.');
    expect(w.page().limits).toEqual({ ...LIMITS, loans: 5 });
    expect(w.page().cards[0]!.group).toBe('one');
    expect(w.page().history[0]).toMatchObject({
      name: 'Amber Bricks',
      from: 'possible',
      to: 'one',
      why: 'limits changed',
    });
    await w.act({ reset: true });
    expect(w.page().limits).toEqual(LIMITS);
    expect(w.store.gemHistory()).toHaveLength(4);
  });
  it('the size of a picture comes from its first bytes', () => {
    const w = ready();
    const file = w.store.picture('XGAA', 'a.png');
    mkdirSync(dirname(file), { recursive: true });
    const size = () => w.store.pictureSize('XGAA', 'a.png');
    expect(size()).toBeUndefined();
    writeFileSync(file, 'no picture, only a longer text');
    expect(size()).toBeUndefined();
    const head = Buffer.alloc(24);
    head.write('PNG', 1);
    head.writeUInt32BE(1240, 16);
    head.writeUInt32BE(1754, 20);
    writeFileSync(file, head);
    expect(size()).toEqual([1240, 1754]);
  });
});
