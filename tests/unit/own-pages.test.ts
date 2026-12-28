import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compose } from '../../local/compose.ts';
import { figureId, seal } from '../../local/figures.ts';
import type { CompanyFigures, Status } from '../../local/types.ts';
import { leftOut, planFill, planList, planResult } from '../../src/calc/planner.ts';
import type { Row } from '../../src/calc/prices.ts';
import type { Company, Stock } from '../../src/data/types.ts';
import { GROUP_LINES, PLAN } from '../../src/settings.ts';
import { createState, type Context } from '../../src/state.ts';
import { compare } from '../../src/views/compare.ts';
import { groups } from '../../src/views/groups.ts';
import { panel } from '../../src/views/my-prices.ts';
import { overview } from '../../src/views/overview.ts';
import { planner, planWarnings } from '../../src/views/planner.ts';
import { summary } from '../../src/views/summary.ts';
import { bars, figure, invented, world } from '../local/world.ts';

const saved = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => saved.get(k) ?? null,
  setItem: (k: string, v: string) => saved.set(k, v),
});
beforeEach(() => saved.clear());

const rows = (last: string, base: number, volume = 1e6) =>
  bars(last, 80, base, volume).map((b): Row => [b.date, b.open, b.high, b.low, b.close, b.volume]);
const plain = (x: { text: string }) =>
  x.text
    .replace(/<[^>]*>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))
    .replace(/\s+/g, ' ');

/** Two invented companies with checked figures and approved rates; the second trades little */
function setup(
  change: (file: CompanyFigures) => void = () => {},
  days = { a: '2026-12-24', b: '2026-12-24', index: '2026-12-24' },
) {
  const w = world(['XAAA', 'XBBB', 'XCCC'], '2026-12-26T10:00:00Z');
  w.store.saveSymbols({ XAAA: 'Amber Mills', XBBB: 'Blue Quay', XCCC: 'Copper Lane' });
  w.store.savePrices('XAAA', { loaded: '', rows: rows(days.a, 20) });
  w.store.savePrices('XBBB', { loaded: '', rows: rows(days.b, 25, 1000) });
  w.store.savePrices('EGX30', { loaded: '', rows: rows(days.index, 9000) });
  const file = invented();
  change(file);
  w.setFigures({ XAAA: file, XBBB: invented() });
  for (const [t, c] of [['XAAA', file] as const, ['XBBB', invented()] as const])
    for (const f of c.figures) w.store.saveCheck(t, figureId(f), { answer: 'correct', seal: seal(c, f), at: '' }, DAY);
  const approved = { approved: '2026-12-20', reason: 'Invented reason.', risk: 'Invented risk.' };
  w.setGrowth({
    XAAA: { ...approved, rate: 4 },
    XBBB: {
      ...{ ...approved, rate: 3 },
      budget: { text: 'An invented lower budget.', source: ['Paper', 'https://example.com/b'] },
    },
  });
  w.setProfiles({
    XAAA: { sector: 'Mills', source: ['Exchange page', 'https://example.com/s'], confirmed: '2026-12-20' },
    XBBB: {
      ...{ sector: 'Harbours', source: ['Exchange page', 'https://example.com/t'], confirmed: '2026-12-20' },
      audit: { text: 'An invented reservation.', source: ['Report, page 3', 'https://example.com/r'] },
    },
  });
  const page = compose(w.store, w.api, w.clock.now);
  const c: Context = { data: page.data, state: createState(page.data) };
  return { w, page, c };
}
const DAY = '2026-12-25';

describe('the own companies on the pages that compare', () => {
  it('use the approved rate, the last dividend, the sector and the size', () => {
    const { page } = setup();
    const a = page.data.ALL.find((x) => x.t === 'XAAA')!;
    expect(a).toMatchObject({ sec: 'Mills', g: 4, p: page.data.STOCKS.XAAA!.p });
    expect(a.y).toBeCloseTo((2 / a.p!) * 100);
    expect(a.m).toBeCloseTo((1000 * a.p!) / 1e9);
  });
  it('without checked figures a company stays visible and cannot be planned', () => {
    const { w } = setup();
    w.store.savePrices('XCCC', { loaded: '', rows: rows('2026-12-24', 30) });
    const { data } = compose(w.store, w.api, w.clock.now);
    expect(data.ALL.find((x) => x.t === 'XCCC')).toEqual({
      ...{ t: 'XCCC', n: 'Copper Lane', sec: 'Sector not known', g: null, y: null, pe: null },
    });
    const c = { data, state: createState(data) };
    expect(plain(groups(c))).toContain('Not divided: 1');
    expect(plain(planner(c))).toContain('XCCC, Copper Lane: No checked company figures yet');
    expect(plain(compare(c))).toMatch(/Copper Lane ?Figures missing (– ?){5}/);
  });
  it('say everything the reader must know, on all three pages', () => {
    const { c } = setup();
    for (const view of [groups, compare, planner]) {
      const text = plain(view(c));
      expect(text).toContain('nly your own');
      expect(text).toContain('Closing prices of 24 December 2026.');
      expect(text).toContain('Traded very little');
      expect(text).toContain('Auditor’s reservation: An invented reservation. Source: Report, page 3.');
      expect(text).toContain('Lower budget: An invented lower budget.');
      expect(text).toContain('Main risk: Invented risk.');
      expect(text).not.toMatch(/NaN|undefined|\[object|sample|forecast by|Demo/);
    }
  });
  it('name each day if the prices are from different days', () => {
    const { c } = setup(undefined, { a: '2026-12-24', b: '2026-12-22', index: '2026-12-24' });
    expect(plain(groups(c))).toMatch(/Closing prices of different days: .*24 December 2026.*22 December 2026/);
    expect(plain(summary(c))).toContain('of 22 December');
  });
  it('a bank’s debt is not known, so three figures count', () => {
    expect(plain(compare(setup().c))).toMatch(/\d of 3 known/);
  });
});

describe('number of shares calculated from the capital', () => {
  const capital = { newer: true, key: 'capital' as const, day: '2026-09-30' };
  it('is used for the size after the check, and marked', () => {
    const { page, c } = setup((f) => f.figures.push(figure({ ...capital, printed: '10,200', unit: 1, divide: 10 })));
    // 1,020 shares; the figures per share keep the number of their own year
    expect(page.data.STOCKS.XAAA).toMatchObject({ eps: 5, bv: 20 });
    expect(page.data.STOCKS.XAAA!.count).toEqual({ shares: 1020, day: '2026-09-30', calculated: true });
    expect(plain(planner(c))).toContain('(shares of 30 September 2026, calculated from the capital)');
    const item = page.figures.find((x) => x.t === 'XAAA')!.items.find((x) => x.id === 'new-capital')!;
    expect(item.means).toContain('1,020 shares, calculated: the capital divided by EGP 10 a share');
  });
  it('waits for the owner: before the check the last confirmed number is used', () => {
    const { w } = setup();
    const file = invented();
    file.figures.push(figure({ ...capital, printed: '10,200', divide: 10 }));
    w.setFigures({ XAAA: file });
    const { data } = compose(w.store, w.api, w.clock.now);
    expect(data.STOCKS.XAAA!.count).toEqual({ shares: 1000, day: '2025-12-31' });
  });
  it('is refused without the value of one share, and an answer belongs to this value', () => {
    const { page } = setup((f) => f.figures.push(figure({ ...capital, printed: '10,200' })));
    expect(page.data.STOCKS.XAAA!.count!.shares).toBe(1000);
    const f = figure({ ...capital, printed: '10,200', divide: 10 });
    expect(seal(invented(), f)).not.toBe(seal(invented(), { ...f, divide: 5 }));
  });
});

describe('planner rules', () => {
  const company = (t: string, x: Partial<Company> = {}): Company => ({
    ...{ t, n: t, sec: t, g: 5, y: 8, pe: 5, p: 10, m: 20 },
    ...x,
  });
  const why = (x: Partial<Company>, s?: Partial<Stock>) =>
    leftOut(company('XAAA', x), s as Stock | undefined, PLAN, GROUP_LINES);
  it('name every rule that leaves a company out', () => {
    expect(why({})).toEqual([]);
    expect(why({ y: 2, m: 3 }, { dps: 3, eps: 5, fcf: 2 })).toEqual([
      'Below both lines: growth 15%, dividend yield 5%.',
      'Smaller than EGP 10 billion.',
      'Dividend above free cash flow.',
    ]);
    expect(why({}, { dps: 3, eps: 2 })).toEqual(['Dividend above earnings.']);
    expect(why({}, { missing: 'Not reliable yet: reason.' })).toEqual(['Not reliable yet: reason.']);
    expect(why({ m: undefined })).toEqual(['Company size not known.']);
  });
  it('never fill in an uncertain company, but keep it in the list', () => {
    const lists = planList([company('XAAA'), company('XBBB')], {}, PLAN, GROUP_LINES);
    expect(lists.I.map((x) => x.t)).toEqual(['XAAA', 'XBBB']);
    expect(planFill(lists, PLAN, (t) => t === 'XAAA')).toEqual([{ t: 'XBBB', G: 'I' }]);
  });
  it('do not ask for 100% where a group is empty and its part stays in cash', () => {
    const { c } = setup();
    c.state.plan.pick = [{ t: 'XBBB', G: 'I' }];
    const text = plain(planner(c));
    expect(text).toContain('No growth company chosen, so that money stays in cash.');
    expect(text).not.toContain('should add up to 100%');
  });
  it('warn above a quarter of the amount and above 5% of a typical day', () => {
    const { c } = setup();
    const warnings = (amt: number, share: number) => {
      const pl = { ...PLAN, amt, w: { XBBB: share }, pick: [{ t: 'XBBB', G: 'I' as const }] };
      const chosen = [{ ...c.data.ALL.find((x) => x.t === 'XBBB')!, G: 'I' as const }];
      return planWarnings(c, planResult(chosen as never, pl))
        .map(plain)
        .join(' ');
    };
    // A typical day is about EGP 25,000: 5% are about EGP 1,250
    expect(warnings(4000, 25)).not.toMatch(/goes into|trades little/);
    expect(warnings(4000, 26)).toContain('26% of the amount goes into XBBB.');
    expect(warnings(10000, 25)).toContain('XBBB trades little for this amount.');
    expect(warnings(4000, 25)).toContain('XBBB, lower budget. An invented lower budget.');
  });
});

describe('two different days', () => {
  it('the index and the companies each show their own', () => {
    const { page, c } = setup(undefined, { a: '2026-12-23', b: '2026-12-23', index: '2026-12-24' });
    const text = plain(overview(c));
    expect(text).toContain('Market brief. Index: 24 Dec 2026. Companies: 23 Dec 2026');
    expect(text).toMatch(/EGX30 closed at [\d,.]+ on 24 Dec 2026/);
    expect(text).toMatch(/On 23 Dec 2026, \d of 2 companies/);
    expect(page.status.warnings.join()).toContain(
      'Two different days: EGX30 is from 24 Dec 2026, your companies are from 23 Dec 2026.',
    );
  });
  it('one day needs only one date', () => {
    expect(plain(overview(setup().c))).toContain('Market brief, 24 Dec 2026');
  });
});

describe('requests left today', () => {
  const status = (x: Partial<Status>): Status => ({
    ...{
      key: true,
      used: 16,
      limit: 20,
      load: 8,
      splits: 0,
      due: '',
      auto: { on: true, first: '18:00', stopped: false, text: '', last: '', old: '', arrival: { days: 0 } },
      last: '27 Dec 2026',
      warnings: [],
      questions: [],
    },
    ...x,
  });
  const show = (x: Partial<Status>) => plain(panel(status(x), [], [], 0, 0, new Date('2026-12-28T16:00:00Z')));
  it('loading is not offered if they are not enough', () => {
    expect(show({})).not.toContain('Load new prices');
    expect(show({})).toContain('Not enough requests left today: 4 left, new prices need up to 8.');
    expect(show({ used: 12 })).toContain('Load new prices (up to 8 requests)');
    expect(show({ used: 12 })).not.toContain('Not enough');
  });
  it('the same for the check for splits; a small step stays possible', () => {
    expect(show({ load: 1, splits: 7 })).toContain('Load new prices (up to 1 request)');
    expect(show({ load: 1, splits: 7 })).not.toContain('Check for splits');
  });
  it('a long watchlist needs several days and starts with a full day', () => {
    expect(show({ used: 0, load: 26 })).toContain('Load new prices');
    expect(show({ used: 1, load: 26 })).not.toContain('Load new prices');
  });
});
