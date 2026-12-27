import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compose } from '../../local/compose.ts';
import { companyFigures, figureId, seal } from '../../local/figures.ts';
import type { CompanyFigures, Figure } from '../../local/types.ts';
import type { PriceEvent } from '../../src/calc/prices.ts';
import { addRating, isOld, readRating } from '../../src/calc/ratings.ts';
import { value } from '../../src/calc/valuation.ts';
import { browserSettings, compare, saver } from '../../src/own-settings.ts';
import { ASSUMPTIONS } from '../../src/settings.ts';
import { figure, invented, world } from '../local/world.ts';

const SPLIT: PriceEvent = { date: '2026-07-08', ratio: 2, status: 'adjust' };
const all = (file: CompanyFigures, answer: 'correct' | 'wrong' | 'unsure' = 'correct') =>
  Object.fromEntries(file.figures.map((f) => [figureId(f), { answer, seal: seal(file, f), at: '2026-12-27' }]));
const calc = (file: CompanyFigures, more: Partial<Parameters<typeof companyFigures>[0]> = {}) =>
  companyFigures({ file, checks: all(file), events: [], counts: [], ...more });

describe('figures from the reports', () => {
  it('calculates figures per share, only with checked figures', () => {
    const r = calc(invented());
    expect(r.missing).toBe('');
    expect(r.stock).toMatchObject({ eps: 5, bv: 20, roe: 25, dps: 2, grow: 25, bank: 1, src: 'Operational' });
    expect(calc(invented(), { checks: {} }).missing).toContain('wait for your check');
    for (const answer of ['wrong', 'unsure'] as const)
      expect(calc(invented(), { checks: all(invented(), answer) }).missing).toContain('wait for your check');
    expect(companyFigures({ events: [], counts: [] }).missing).toContain('No checked company figures yet');
  });
  // The last full year ended before a real 2-for-1 split. Today there are twice as many shares.
  it('fits the figures to the price after a confirmed split, and does not stop the valuation', () => {
    const counts = [
      { date: '2025-12-31', shares: 1000 },
      { date: '2026-07-08', shares: 2000 },
    ];
    const r = calc(invented(), { events: [SPLIT], counts });
    expect(r.missing).toBe('');
    expect(r.stock).toMatchObject({ eps: 2.5, bv: 10, dps: 1, roe: 25, grow: 25 });
    const shown = Object.fromEntries(r.stock.report!.rows.map((x) => [x.name, x.adjusted]));
    expect(shown).toMatchObject({ 'Number of shares': '2,000', 'Dividend per share': 'EGP 1', Profit: undefined });
  });
  it('without earnings per share in the report, profit and shares are used', () => {
    const file = invented();
    file.figures = file.figures.filter((f) => f.key !== 'eps');
    expect(calc(file, { events: [SPLIT] }).stock.eps).toBe(2.5);
  });
  it('does not adjust a dividend from after the split', () => {
    const file = invented({ dps: { day: '2026-07-08' } });
    expect(calc(file, { events: [SPLIT] }).stock).toMatchObject({ eps: 2.5, dps: 2 });
  });
  it('stops for any other change above 5%, also after a split', () => {
    const later = (shares: number) => ({ events: [SPLIT], counts: [{ date: '2026-09-01', shares }] });
    expect(calc(invented(), later(2100)).missing).toBe('');
    expect(calc(invented(), later(2200)).missing).toContain('changed by 10% on 1 Sep 2026');
    // Not confirmed, or decided as "not a split"
    for (const status of ['ask', 'never'] as const)
      expect(calc(invented(), { events: [{ ...SPLIT, status }], counts: later(2000).counts }).missing).toContain(
        'changed by 100%',
      );
    const newer = invented();
    newer.figures.push(
      figure({ key: 'shares', newer: true, currency: undefined, printed: '1,100', day: '2026-09-30' }),
    );
    expect(calc(newer).missing).toContain('changed by 10%');
  });
  it('waits while a large price move is not decided', () => {
    expect(calc(invented(), { stop: 'Waiting for your decision.' }).missing).toContain('Until then');
  });
  it('never uses a figure from the press', () => {
    const file = invented({ dps: { report: 'news' } });
    const r = calc(file);
    expect(r.stock.dps).toBeUndefined();
    expect(r.stock.src).toBe('Not known yet');
    expect(r.stock.report!.rows.find((x) => x.name === 'Dividend per share')).toMatchObject({
      value: null,
      reason: 'Only found in a press report, so it is not used.',
    });
    expect(r.check!.items.find((x) => x.id === 'dps')!.problem).toContain('press');
    for (const f of file.figures) f.report = 'news';
    expect(calc(file).missing).not.toBe('');
  });
  it.each<[string, Partial<Figure>]>([
    ['no source', { report: 'none' }],
    ['no currency', { currency: undefined }],
    ['no date', { day: '' }],
    ['no page', { page: 0 }],
    ['unknown unit', { unit: 500 }],
    ['unreadable figure', { printed: '5,00' }],
  ])('refuses a figure with %s', (_, change) => {
    expect(calc(invented({ eps: change })).stock.eps).toBeUndefined();
  });
  it('an unconfirmed figure is not replaced by another calculation', () => {
    const file = invented();
    const checks = all(file);
    checks.eps!.answer = 'unsure';
    const r = calc(file, { checks });
    expect(r.stock.eps).toBeUndefined();
    expect(r.stock.bv).toBe(20);
  });
  it('an answer counts only for the figure the owner saw', () => {
    const old = all(invented());
    expect(calc(invented({ eps: { printed: '6' } }), { checks: old }).stock.eps).toBeUndefined();
  });
  it('does not mix currencies', () => {
    expect(calc(invented({ profit: { currency: 'USD' } })).missing).toContain('reports in USD');
  });
  it('warns when figures do not fit together or the number of shares differs from the broker app', () => {
    const warn = (file: CompanyFigures, more = {}) => calc(file, more).check!.warnings.join();
    expect(warn(invented(), { cross: 1040 })).toBe('');
    expect(warn(invented(), { cross: 1100 })).toContain('more than 5% apart');
    expect(warn(invented(), { cross: 2000, events: [SPLIT] })).toBe('');
    expect(warn(invented({ eps: { printed: '4' } }))).toContain('5.00, but the report says 4');
    expect(warn(invented({ dps: { printed: '9' } }))).toContain('dividend is higher');
    expect(warn(invented({ profit: { unit: 1000 } }))).toContain('check the unit');
  });
  it('companies other than banks get cash flow and debt, and one dividend source', () => {
    const file = (cash: string) => {
      const x = invented();
      x.bank = false;
      x.figures.push(
        figure({ key: 'cash', printed: cash }),
        figure({ key: 'invest', printed: '1,000' }),
        figure({ key: 'debt', printed: '5,000' }),
      );
      return calc(x).stock;
    };
    expect(file('4,000')).toMatchObject({ ocf: 4, fcf: 3, de: 0.25, src: 'Operational' });
    expect(file('4,000').bank).toBeUndefined();
    expect(file('2,500').src).toBe('Operational, but not covered after investment');
    expect(file('500').src).toBe('Not covered by cash flow');
  });
  it('keeps remarks beside the figure, P/E and dividend yield, but only when these are shown', () => {
    const file = invented({ profit: { remark: 'One-off gain.' }, dps: { remark: 'Before tax.' } });
    const r = calc(file);
    expect(r.stock.remarks).toEqual({ pe: ['One-off gain.'], yield: 'Before tax.' });
    expect(r.stock.report!.rows.map((x) => x.remark)).toContain('One-off gain.');
    expect(r.check!.items[0]!.note).toBe('One-off gain.');
    const checks = all(file);
    checks.eps!.answer = checks.dps!.answer = 'unsure';
    expect(calc(file, { checks }).stock.remarks).toEqual({});
  });
  it('marks figures as old when a newer full year is due', () => {
    const old = (today: string) => calc(invented(), { today }).stock.remarks!.old;
    expect(old('2027-03-31')).toBeUndefined();
    expect(old('2027-04-01')).toContain('Old figures: Year 2025');
  });
  it('shows several newer periods; only the main one is compared', () => {
    const file = invented();
    const newer = { newer: true, day: '2026-09-30' };
    file.figures.push(
      figure({ ...newer, key: 'profit', printed: '4,000' }),
      figure({ ...newer, key: 'profit', printed: '-1,500', part: 'half', day: '2026-06-30' }),
    );
    expect(file.figures.slice(-2).map(figureId)).toEqual(['new-profit', 'new-half-profit']);
    const r = calc(file);
    expect(r.stock.report!.newer.map((x) => x.value)).toEqual(['EGP 4,000', 'EGP -1,500']);
    expect(r.stock.eps).toBe(5);
  });
  it('reads piasters and adds two printed figures', () => {
    const r = calc(invented({ dps: { printed: '30', unit: 0.01 }, equity: { printed: '15,000 + 5,000' } }));
    expect(r.stock).toMatchObject({ dps: 0.3, bv: 20 });
    expect(r.check!.items.find((x) => x.id === 'dps')).toMatchObject({ unit: 'piasters', means: 'EGP 0.3' });
    expect(calc(invented({ equity: { printed: '15,000 + ' } })).stock.bv).toBeUndefined();
  });
  it('gives no model value before the growth rate is approved', () => {
    const { stock } = calc(invented());
    expect(value(stock, ASSUMPTIONS).v).toBeNull();
    expect(value({ ...stock, wait: undefined }, ASSUMPTIONS).v).toBeGreaterThan(0);
  });
});

describe('analyst ratings entered by hand', () => {
  const good = {
    rating: 'Buy',
    target: '12.5',
    source: 'Invented Bank',
    date: '2026-12-01',
    link: 'https://example.com/a',
  };
  const read = (x: Partial<typeof good> = {}) =>
    readRating((k) => ({ ...good, ...x })[k as keyof typeof good], '2026-12-27');
  it('needs rating, source, date and a safe link; the target is optional', () => {
    expect(read()).toMatchObject({ rating: 'Buy', target: 12.5 });
    expect(read({ target: '' })).toMatchObject({ target: null });
    for (const bad of [
      { rating: ' ' },
      { target: '-1' },
      { source: '' },
      { date: '' },
      { date: '2026-12-28' },
      { date: '2026-13-01' },
      { link: '' },
      { link: 'http://example.com' },
      { link: 'javascript:alert(1)' },
    ])
      expect(typeof read(bad), JSON.stringify(bad)).toBe('string');
  });
  it('is old after three calendar months', () => {
    expect(isOld('2026-09-27', '2026-12-27')).toBe(false);
    expect(isOld('2026-09-26', '2026-12-27')).toBe(true);
    expect(isOld('2026-02-28', '2026-05-31')).toBe(false);
    expect(isOld('2026-02-27', '2026-05-31')).toBe(true);
    expect(isOld('2025-11-15', '2026-02-15')).toBe(false);
  });
  it('shows the newest first and replaces the same source and date', () => {
    const a = { ...good, target: 1 };
    const list = addRating(addRating([a], { ...a, date: '2026-12-20' }), { ...a, rating: 'Hold' });
    expect(list.map((r) => r.date + r.rating)).toEqual(['2026-12-20Buy', '2026-12-01Hold']);
  });
});

describe('settings in a file', () => {
  const browser = (x: Record<string, string>) => browserSettings({ getItem: (k) => x[k] ?? null });
  it('takes valid entries from the browser and leaves damaged ones', () => {
    expect(
      browser({
        'egx.hold': '{"XAAA":[5,10]}',
        'egx.plan': '{',
        'egx.asked': '{}',
        'egx.read': '"3"',
        'egx.watch': '["X"]',
      }),
    ).toEqual({ hold: { XAAA: [5, 10] }, read: '3' });
  });
  it('asks only if browser and file really differ', () => {
    const hold = { XAAA: [5, 10], XBBB: [1, 2] };
    expect(compare({}, null, false).step).toBe('none');
    expect(compare({ hold }, null, false).step).toBe('take');
    expect(compare({ hold }, { hold: { XBBB: [1, 2], XAAA: [5, 10] } }, false).step).toBe('none');
    expect(compare({ hold, read: '3' }, { hold: {} }, false)).toEqual({
      step: 'ask',
      parts: ['holdings and purchase prices'],
    });
    expect(compare({ hold }, { hold: {} }, true).step).toBe('none');
  });
  it('keeps one copy a day from before the first change, 30 in all', () => {
    const w = world([]);
    const dir = join(w.dir, 'local', 'backup');
    const day = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    w.store.changeSettings({ hold: { XAAA: [0, 1] } }, day(0));
    expect(existsSync(dir)).toBe(false);
    for (let i = 1; i <= 40; i++)
      for (const n of [i, i + 0.5]) w.store.changeSettings({ hold: { XAAA: [n, 1] } }, day(i));
    expect(readdirSync(dir)).toHaveLength(30);
    expect(JSON.parse(readFileSync(join(dir, `settings-${day(40)}.json`), 'utf8')).hold.XAAA[0]).toBe(39.5);
    w.store.changeSettings({ hold: {} }, day(40), '1430');
    expect(JSON.parse(readFileSync(join(dir, `settings-${day(40)}-1430.json`), 'utf8')).hold.XAAA[0]).toBe(40.5);
    w.store.changeSettings({ read: '3' }, day(40));
    expect(w.store.settings()).toEqual({ hold: {}, read: '3' });
  });
  afterEach(() => vi.useRealTimers());
  it('tries again until a change is saved, and loses nothing in between', async () => {
    vi.useFakeTimers();
    const sent: unknown[] = [];
    const told: boolean[] = [];
    let ok = false;
    const save = saver(
      async (x) => (sent.push(x), ok),
      (failed) => told.push(failed),
    );
    const hold = { XAAA: [1, 2] };
    save({ hold });
    hold.XAAA[0] = 9; // later changes on the page do not change what is being sent
    save({ read: '3' });
    await vi.advanceTimersByTimeAsync(2100);
    ok = true;
    await vi.advanceTimersByTimeAsync(2100);
    expect(sent[0]).toEqual({ hold: { XAAA: [1, 2] } });
    expect(sent.at(-1)).toEqual({ hold: { XAAA: [1, 2] }, read: '3' });
    expect(told).toEqual([true, true, false]);
  });
});

it('compose shows checked figures and the reason for missing ones', () => {
  const w = world(['XAAA', 'XBBB']);
  for (const t of ['XAAA', 'XBBB']) w.store.savePrices(t, { loaded: '', rows: [['2026-12-24', 50, 51, 49, 50, 1e6]] });
  w.setFigures({ XAAA: invented() });
  const page = () => compose(w.store, w.api, w.clock.now);
  expect(page().figures[0]).toMatchObject({ t: 'XAAA', items: { length: 6 } });
  expect(page().data.STOCKS.XAAA!.missing).toContain('wait for your check');
  for (const [id, check] of Object.entries(all(invented()))) w.store.saveCheck('XAAA', id, check, '2026-12-27');
  expect(page().data.STOCKS.XAAA).toMatchObject({ p: 50, eps: 5, dps: 2 });
  expect(page().data.STOCKS.XAAA!.missing).toBeUndefined();
  expect(page().data.STOCKS.XBBB!.missing).toContain('No checked company figures yet');
});
