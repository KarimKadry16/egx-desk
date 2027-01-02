import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compose } from '../../local/compose.ts';
import { figureId, seal } from '../../local/figures.ts';
import type { CompanyFigures, Status } from '../../local/types.ts';
import { addMonths, belowInflation, isOldMonth, needed, today } from '../../src/calc/inflation.ts';
import { leftOut, planFill, planList, planResult } from '../../src/calc/planner.ts';
import type { Row } from '../../src/calc/prices.ts';
import type { Company, Stock } from '../../src/data/types.ts';
import { inflationSetting } from '../../src/events.ts';
import { GROUP_LINES, INFLATION, PLAN } from '../../src/settings.ts';
import { createState, type Context } from '../../src/state.ts';
import { compare } from '../../src/views/compare.ts';
import { groups } from '../../src/views/groups.ts';
import { panel } from '../../src/views/my-prices.ts';
import { inflationPanel } from '../../src/views/inflation.ts';
import { overview } from '../../src/views/overview.ts';
import { planner, planWarnings } from '../../src/views/planner.ts';
import { planView } from '../../src/views/plan-result.ts';
import { reportPanel } from '../../src/views/own.ts';
import { companyNotes } from '../../src/views/company-notes.ts';
import { ASSUMPTIONS } from '../../src/settings.ts';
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
  it('an uncertain company says so once, and points to nothing that is not there', () => {
    const { page } = setup();
    const s = { ...page.data.STOCKS.XAAA!, bank: 0, eps: 5, b: 5, bv: 20 } as Stock;
    s.remarks = { old: 'Old figures: July 2024 to June 2025. Until the next full year.' };
    s.approved = { ...s.approved!, recent: { b: 0.5 } } as Stock['approved'];
    const note = companyNotes(s, ASSUMPTIONS)[0]!;
    expect(note.label).toBe('Uncertain');
    expect(note.text).toMatch(/^Old figures: July 2024 to June 2025\. .* The last full year gives /);
    expect(note.text).not.toMatch(/uncertain|below\./i);
    // Old, but not uncertain: the label is not repeated either
    delete s.approved;
    expect(companyNotes(s, ASSUMPTIONS)[0]).toMatchObject({
      label: 'Old figures',
      text: expect.stringMatching(/^July 2024/),
    });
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

describe('the cash part and the deposit', () => {
  // Invented: 100 shares at 25, dividend 10%, growth 8%. The rest of the 5,000 stays in cash.
  const c = { t: 'XAAA', n: 'X', sec: 'X', g: 8, y: 10, pe: 5, p: 25, m: 20, G: 'I' as const };
  const view = (pl: Partial<typeof PLAN>) => {
    const all = { ...PLAN, amt: 5000, gp: 50, dep: 20, fall: 30, ...pl };
    const r = planResult([c], all);
    return { r, text: plain(planView(r, all, [])) };
  };
  it('the cases stay as they were; the interest on the cash is a second value', () => {
    const { r, text } = view({});
    expect(r.cash).toBe(2500);
    expect(r.interest).toBe(500);
    // Weak: -750 + 125, middle: +100 + 250, strong: +200 + 250
    expect([r.R.weak.end, r.R.mid.end, r.R.strong.end].map(Math.round)).toEqual([4375, 5350, 5450]);
    for (const x of ['4,875 (-2.5%)', '5,850 (+17.0%)', '5,950 (+19.0%)'])
      expect(text).toContain(`If the cash also earned the deposit interest: EGP ${x}`);
    expect(text).toContain(
      'EGP 2,500 stays in cash. In the three cases this cash earns nothing, but the deposit earns 20% on the full amount.',
    );
  });
  it('the comparison with the deposit names both values, whichever is higher', () => {
    const both =
      'In the middle case you end with EGP 5,350, or EGP 5,850 if the cash also earned the deposit interest.';
    expect(view({}).text).toContain(
      `${both} With the deposit it is EGP 6,000. The deposit ends higher, and without the risk of loss in EGP, compared with both values.`,
    );
    expect(view({ dep: 10 }).text).toContain(
      'The deposit is higher than the first value, but not higher than the second.',
    );
    expect(view({ dep: 2 }).text).toMatch(/The deposit ends lower, .* compared with both values\./);
  });
  it('the hoped gain says so if the interest makes a difference', () => {
    expect(view({ goal: 8 }).text).toContain(
      'is above the middle case, and needs the full growth you approved. If the cash also earned the deposit interest, it would be within the middle case.',
    );
    expect(view({ goal: 50 }).text).not.toContain('it would be');
  });
  it('without cash there is only one value, and spending too much earns no interest', () => {
    const { r, text } = view({ gp: 0 });
    expect(r.cash).toBe(0);
    expect(text).not.toContain('also earned');
    expect(view({ gp: 0, w: { XAAA: 120 } }).r.interest).toBe(0);
  });
});

describe('inflation', () => {
  const c = { t: 'XAAA', n: 'X', sec: 'X', g: 8, y: 10, pe: 5, p: 25, m: 20, G: 'I' as const };
  const view = (rate = 14.3, own = true) => {
    const pl = { ...PLAN, amt: 5000, gp: 50, dep: 20, fall: 30 };
    return plain(planView(planResult([c], pl), pl, own ? [] : undefined, { ...INFLATION, rate }, '2026-12'));
  };
  it('gives the value in today’s money and the amount that keeps the buying power', () => {
    expect([54622, 59623, 60000].map((x) => Math.round(today(x, 14.3)))).toEqual([47788, 52164, 52493]);
    expect(Math.round(needed(50000, 14.3))).toBe(57150);
    expect(today(100, 0)).toBe(100);
  });
  it('stands beside the three cases, their second values and the deposit', () => {
    const text = view();
    for (const x of [
      'In today’s money: EGP 3,828 (-23.4%), with interest on the cash EGP 4,265 (-14.7%)',
      'In today’s money: EGP 4,681 (-6.4%), with interest on the cash EGP 5,118 (+2.4%)',
      'In today’s money: EGP 4,768 (-4.6%), with interest on the cash EGP 5,206 (+4.1%)',
      'In today’s money: EGP 5,249 (+5.0%)',
      'as much as today with EGP 5,000, you need EGP 5,715 at 14.3% inflation',
      'This is past inflation (November 2026, CAPMAS, annual urban inflation, Egypt), not a forecast.',
    ])
      expect(text).toContain(x);
    // The results themselves stay as they were
    expect(text).toContain('EGP 5,350+7.0%');
    expect(view(10)).toContain('you need EGP 5,500 at 10% inflation');
  });
  it('is not in the public demo', () => {
    expect(view(14.3, false)).not.toMatch(/inflation|today’s money/);
  });
  it('says when the figure is older than two months', () => {
    expect(['2026-12', '2027-01', '2027-02'].map((now) => isOldMonth('2026-11', now))).toEqual([false, false, true]);
    expect(isOldMonth('damaged', '2026-12')).toBe(true);
    expect([addMonths('2026-12', 1), addMonths('2027-01', -1)]).toEqual(['2027-01', '2026-12']);
    expect(plain(inflationPanel(1, INFLATION, '2027-01'))).not.toContain('older than two months');
    expect(plain(inflationPanel(1, INFLATION, '2027-02'))).toContain('This inflation figure is older than two months.');
    // A month that is no longer in the list stays chosen
    expect(inflationPanel(1, { ...INFLATION, month: '2020-01' }, '2027-02').text).toMatch(/value="2020-01"\s+selected/);
    expect(inflationPanel(1, { ...INFLATION, source: '<img src=x>' }, '2027-02').text).not.toContain('<img');
  });
  it('can be changed with month and source, within limits', () => {
    const x = { ...INFLATION };
    inflationSetting(x, 'rate', '12.5');
    inflationSetting(x, 'month', '2027-01');
    inflationSetting(x, 'source', ' CAPMAS ');
    expect(x).toEqual({ rate: 12.5, month: '2027-01', source: 'CAPMAS' });
    inflationSetting(x, 'rate', '900');
    inflationSetting(x, 'month', '2027-13');
    expect(x).toMatchObject({ rate: 100, month: '2027-01' });
  });
  it('is named beside the approved growth rates, which are marked if they are lower', () => {
    expect([14.2, 14.3, null, -2].map((g) => belowInflation(g, 14.3))).toEqual([true, false, false, true]);
    const { c } = setup();
    c.state.plan.size = 0;
    for (const page of [groups(c), planner(c)]) {
      expect(plain(page)).toContain('Growth rates are in pounds and include inflation.');
      expect(plain(page)).toMatch(/4(\.0)?% ?below inflation/);
    }
    // The figure can be changed before a company is chosen
    expect(planner(c).text).toContain('data-inflation="rate"');
    c.state.inflation.rate = 3.5;
    expect(plain(groups(c))).toMatch(/3\.0% ?below inflation/);
    expect(plain(groups(c))).not.toMatch(/4\.0% ?below inflation/);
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
      auto: { on: true, first: '18:00', stopped: false, text: '', last: '', old: '', arrival: { days: 0 }, closed: [] },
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

it('the figures of a company show pounds, and notes with a link to the page that proves them', () => {
  const row = { name: 'Profit', value: 'USD 5', pounds: 'about EGP 250', reason: '', period: '2025', published: '' };
  const source: [string, string] = ['Invented report, page 14', 'https://example.com/a.pdf'];
  const page = String(
    reportPanel({ rows: [{ ...row, source }], newer: [], notes: [{ text: '<b>Counted once:</b>', source }] }),
  );
  expect(page).toContain('about EGP 250');
  expect(page).toContain('&#60;b&#62;Counted once');
  expect(page).toMatch(/data-notes[^]*href="https:\/\/example\.com\/a\.pdf"[^>]*>Invented report, page 14/);
  expect(String(reportPanel({ rows: [], newer: [] }))).not.toContain('data-notes');
});
