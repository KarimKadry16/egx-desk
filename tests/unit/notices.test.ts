import { describe, expect, it } from 'vitest';
import { Auto } from '../../local/auto.ts';
import { compose } from '../../local/compose.ts';
import { figureId, seal, yearEnd } from '../../local/figures.ts';
import { goodSettings, look, message, reportsDue } from '../../local/notices.ts';
import type { CompanyFigures } from '../../local/types.ts';
import type { Row } from '../../src/calc/prices.ts';
import { outlook } from '../../src/calc/valuation.ts';
import { ASSUMPTIONS } from '../../src/settings.ts';
import { noticeBox } from '../../src/views/notices.ts';
import { bars, figure, invented, world } from '../local/world.ts';

const DAY = '2026-12-27';
/** One company with a model value; the price is set day by day */
function start(price: number) {
  const w = world(['XAAA'], DAY + 'T17:00:00Z');
  w.store.saveSymbols({ XAAA: 'Amber Mills' });
  const file = invented();
  w.setFigures({ XAAA: file });
  for (const f of file.figures)
    w.store.saveCheck('XAAA', figureId(f), { answer: 'correct', seal: seal(file, f), at: '' }, DAY);
  w.setGrowth({ XAAA: { rate: 3, approved: DAY, reason: 'Invented.', risk: 'Invented.' } });
  const rows: Row[] = bars(DAY, 80, price).map((b) => [b.date, price, price, price, price, 1e6]);
  const save = () => w.store.savePrices('XAAA', { loaded: '', rows });
  save();
  const add = (day: string, p: number) => {
    rows.push([day, p, p, p, p, 1e6]);
    save();
  };
  const see = (now = w.clock.now) => look(w.store, compose(w.store, w.api, now).data.STOCKS, now);
  return { w, add, see };
}
/** The model value of this company */
const model = () => {
  const { w } = start(20);
  return outlook(compose(w.store, w.api, w.clock.now).data.STOCKS.XAAA!, ASSUMPTIONS).main.v!;
};

describe('notices', () => {
  it('the first look only remembers', () => {
    const { see, w } = start(20);
    expect(see()).toEqual([]);
    expect(w.store.notices().seen.XAAA).toMatchObject({ day: DAY });
  });
  it('a price move above the limit appears once, also for days that were caught up', () => {
    const { see, add, w } = start(20);
    see();
    add('2026-12-28', 21); // exactly 5%
    expect(see()).toEqual([]);
    add('2026-12-29', 22.5);
    add('2026-12-30', 20.9);
    expect(see().map((x) => x.text)).toEqual([
      'The closing price went up 7.1% on 29 Dec 2026, compared with the trading day before.',
      'The closing price went down 7.1% on 30 Dec 2026, compared with the trading day before.',
    ]);
    expect(see()).toEqual([]);
    w.store.changeNotices((f) => (f.limit = 2));
    expect(see()).toEqual([]); // a new limit does not bring back old days
    add('2026-12-31', 21.5);
    expect(see().filter((x) => x.kind === 'move')).toHaveLength(1);
  });
  it('a confirmed split is no price move', () => {
    const { see, add, w } = start(20);
    see();
    w.store.changeCompany('XAAA', (c) => (c.events = [{ date: '2026-12-28', ratio: 2, status: 'adjust' }]));
    add('2026-12-28', 10);
    expect(see().filter((x) => x.kind === 'move')).toEqual([]);
  });
  it('a changed signal says from what, to what and why', () => {
    const v = model();
    const { see, add, w } = start(+(v * 0.8).toFixed(2));
    see();
    add('2026-12-28', +(v * 0.74).toFixed(2));
    const [x] = see().filter((n) => n.kind === 'signal');
    expect(x!.text).toBe(
      'The signal from your limits was “Between my limits” and is now “At or below my lower limit”. The reason is the price.',
    );
    // The owner moves the limit: the price is not the reason
    w.store.changeSettings({ assume: { ...ASSUMPTIONS, mos: 40 } }, DAY);
    const [y] = see().filter((n) => n.kind === 'signal');
    expect(y!.text).toContain('is now “Between my limits”. The reason is a change of your limits or of the figures');
    expect(see()).toEqual([]);
  });
  it('a kind that is switched off stays silent, and does not come back later', () => {
    const { see, add, w } = start(20);
    see();
    w.store.changeNotices((f) => Object.assign(f, { move: false, signal: false }));
    add('2026-12-28', 30);
    expect(see()).toEqual([]);
    w.store.changeNotices((f) => Object.assign(f, { move: true, signal: true }));
    expect(see()).toEqual([]);
  });
});

describe('reports that are due', () => {
  const file = () => {
    const f = invented();
    f.reports.new = { ...f.reports.year!, title: 'Q3', published: '2026-11-08' };
    f.figures.push(figure({ key: 'profit', newer: true, report: 'new', day: '2026-09-30' }));
    return f;
  };
  it('are expected a year after the last ones', () => {
    expect(reportsDue(file(), '2027-02-28')).toEqual([]);
    expect(reportsDue(file(), '2027-03-01')).toEqual([{ full: true, end: '2026-12-31', last: '2026-03-01' }]);
    expect(reportsDue(file(), '2027-11-08').map((x) => x.end)).toEqual(['2026-12-31', '2027-09-30']);
  });
  it('a later quarter does not replace a missing full year', () => {
    const f = file();
    f.figures.push(figure({ key: 'equity', newer: true, report: 'new', day: '2027-03-31' }));
    expect(reportsDue(f, '2027-04-01').map((x) => x.end)).toContain('2026-12-31');
  });
  it('are told once and marked as expected', () => {
    const { see } = start(20);
    see();
    const due = see(new Date('2027-03-02T10:00:00Z')).filter((x) => x.id.startsWith('report-'));
    expect(due[0]!.text).toBe(
      'The full-year report to 31 Dec 2026 is expected: last year’s was published on 1 Mar 2026. The real date can differ. When it is out, look at your growth rate again.',
    );
    expect(see(new Date('2027-03-03T10:00:00Z'))).toEqual([]);
  });
  it('without a growth rate the notice does not speak of it', () => {
    const { w, see } = start(20);
    w.setGrowth({});
    see();
    const due = see(new Date('2027-03-02T10:00:00Z')).find((x) => x.id === 'report-XAAA-2026-12-31');
    expect(due!.text).not.toContain('growth rate');
  });
});

describe('a company that moved the end of its year', () => {
  // The year ended on 31 December 2025, then a short period to 30 June 2026
  const moved = (change: Partial<CompanyFigures['yearEnd']> = {}) => {
    const f = invented();
    f.yearEnd = {
      ...{ last: '2025-12-31', short: { from: '2026-01-01', to: '2026-06-30' } },
      next: { from: '2026-07-01', to: '2027-06-30' },
      ...{ source: ['Invented decision', 'https://example.com/year'], published: '2026-04-14', ...change },
    };
    f.figures[0]!.from = '2025-01-01';
    const short = { ...f.reports.year!, title: 'Short period', published: '2026-08-15' };
    f.reports.half = short;
    f.figures.push(figure({ key: 'profit', newer: true, part: 'half', report: 'half', day: '2026-06-30' }));
    return f;
  };
  it('expects no report to the old year-end, and the first full year only when it is due', () => {
    expect(reportsDue(moved(), '2027-03-02')).toEqual([]);
    expect(reportsDue(moved(), '2027-08-14')).toEqual([]);
    expect(reportsDue(moved(), '2027-08-15')).toEqual([{ full: true, start: '2026-07-01', end: '2027-06-30' }]);
  });
  it('waits three months if there is no report about the short period', () => {
    const f = moved();
    f.figures.pop();
    expect(reportsDue(f, '2027-09-27')).toEqual([]);
    expect(reportsDue(f, '2027-09-28')).toHaveLength(1);
  });
  it('is a normal company again when the first full year is entered', () => {
    const f = moved();
    Object.assign(f.figures[0]!, { from: '2026-07-01', day: '2027-06-30' });
    f.reports.year!.published = '2027-08-20';
    expect(reportsDue(f, '2028-08-19')).toEqual([]);
    expect(reportsDue(f, '2028-08-20')).toEqual([{ full: true, end: '2028-06-30', last: '2027-08-20' }]);
  });
  it('is ignored when its days do not fit together or the source is missing', () => {
    expect(yearEnd(moved())).toBeDefined();
    expect(yearEnd(moved({ next: { from: '2026-07-01', to: '2026-12-31' } }))).toBeUndefined();
    expect(yearEnd(moved({ short: { from: '2026-02-01', to: '2026-06-30' } }))).toBeUndefined();
    expect(yearEnd(moved({ source: ['x', 'http://example.com'] }))).toBeUndefined();
    expect(yearEnd(invented())).toBeUndefined();
  });
  it('removes the wrong notice and corrects the text about old figures without a new message', () => {
    const { w, see } = start(20);
    w.store.changeNotices((f) => (f.signal = false));
    see();
    const later = new Date('2027-04-02T10:00:00Z');
    expect(see(later).map((x) => x.short)).toEqual(['figures are old', 'full-year report to 31 Dec 2026 expected']);
    w.store.changeNotices((f) => (f.items[0]!.read = true));
    w.setFigures({ XAAA: moved() });
    expect(see(later)).toEqual([]);
    const { items } = w.store.notices();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ short: 'figures are old', read: true });
    expect(items[0]!.text).toBe(
      'Old figures: Year 2025. The company moved the end of its year from 31 Dec to 30 Jun, with a short period from 1 Jan 2026 to 30 Jun 2026, which is not used as a year. The calculations use the old figures until the next full year, 1 Jul 2026 to 30 Jun 2027, is published.',
    );
    const due = see(new Date('2027-08-16T10:00:00Z'));
    expect(due).toHaveLength(1);
    expect(due[0]!.text).toBe(
      'The full-year report from 1 Jul 2026 to 30 Jun 2027 is expected now, exact date not known. It is the first full year after the company changed its year-end. When it is out, look at your growth rate again.',
    );
  });
  it('says "early" for a year that ends in December', () => {
    const { w, see } = start(20);
    see();
    const f = moved({
      ...{ last: '2025-03-31', short: { from: '2025-04-01', to: '2025-12-31' } },
      next: { from: '2026-01-01', to: '2026-12-31' },
    });
    for (const x of f.figures) if (x.day === '2025-12-31') x.day = '2025-03-31';
    f.figures[0]!.from = '2024-04-01';
    Object.assign(f.figures.at(-1)!, { day: '2025-12-31' });
    f.reports.half!.published = '2026-02-19';
    w.setFigures({ XAAA: f });
    const due = (day: string) => see(new Date(day + 'T10:00:00Z')).filter((x) => x.id.startsWith('report-'));
    expect(due('2027-02-18')).toEqual([]);
    expect(due('2027-02-19')[0]!.text).toContain(
      '1 Jan 2026 to 31 Dec 2026 is expected in early 2027, exact date not known',
    );
  });
});

describe('the Mac notification', () => {
  it('is one message for each automatic load, without holdings or amounts', async () => {
    const { w, add } = start(20);
    w.store.changeSettings({ hold: { XAAA: [12345, 17.5] } }, DAY);
    const sent: { title: string; body: string }[] = [];
    const auto = new Auto(
      ...([w.store, w.api, () => w.clock.now, async () => true] as const),
      (m) => void sent.push(m),
    );
    w.answers.set('eod/EGX30.INDX', { body: bars('2026-12-28', 80, 9000) });
    const old = w.store.prices('XAAA')!.rows;
    const body = [...old, ['2026-12-28', 30, 30, 30, 30, 1e6] as Row].map(([date, open, high, low, close, volume]) => ({
      ...{ date, open, high, low, close, volume },
    }));
    w.answers.set('eod/XAAA.EGX', { body });
    w.clock.now = new Date('2026-12-28T10:00:00Z');
    w.store.savePrices('EGX30', { loaded: '', rows: bars(DAY, 80, 9000).map((b) => [b.date, 1, 1, 1, 1, 1]) });
    await auto.tick(); // remembers
    expect(sent).toEqual([]);
    w.answers.set('eod/EGX30.INDX', { status: 404 });
    w.clock.now = new Date('2026-12-28T16:00:00Z');
    await auto.tick();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toContain('XAAA: price up 50.0% on 28 Dec 2026');
    expect(JSON.stringify(sent)).not.toMatch(/EGP|12345|12,345|17\.5|\b30\.0/);
    // Switched off: the page still knows, the Mac stays silent
    w.store.changeNotices((f) => (f.mac = false));
    add('2026-12-28', 30);
    add('2026-12-29', 20);
    auto.look(true);
    expect(sent).toHaveLength(1);
    expect(w.store.notices().items.length).toBeGreaterThan(1);
  });
  it('names at most three and says how many more', () => {
    const list = ['XA', 'XB', 'XC', 'XD', 'XE'].map((t) => ({
      ...{ id: t, kind: 'move' as const, t, text: '', short: 'price up 6.0% on 28 Dec 2026', at: DAY },
    }));
    const m = message(list);
    expect(m.title).toBe('EGX Desk: 5 new notices');
    expect(m.body).toMatch(/^XA: .*XC: price up 6\.0% on 28 Dec 2026\. And 2 more on the first page\.$/);
  });
});

it('settings and texts from outside are checked', () => {
  for (const x of [{ limit: 5 }, { move: false, mac: true }]) expect(goodSettings(x)).toBe(true);
  for (const x of [null, {}, { limit: 0 }, { limit: '5' }, { items: [] }, { mac: 1 }, { done: true }])
    expect(goodSettings(x)).toBe(false);
  const settings = { limit: 5, move: true, signal: true, report: true, mac: true };
  const bad = { id: 'x', kind: 'report' as const, t: 'XA', text: '<img src=x>', short: '', at: DAY };
  expect(noticeBox({ items: [bad], settings }).text).not.toContain('<img');
});
