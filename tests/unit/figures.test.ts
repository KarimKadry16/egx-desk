import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compose } from '../../local/compose.ts';
import { companyFigures, figureId, seal } from '../../local/figures.ts';
import type { CompanyFigures, Figure, GrowthFile } from '../../local/types.ts';
import type { PriceEvent } from '../../src/calc/prices.ts';
import { addRating, isOld, readRating } from '../../src/calc/ratings.ts';
import { badDividend } from '../../src/calc/planner.ts';
import { scores } from '../../src/calc/scores.ts';
import { outlook, value } from '../../src/calc/valuation.ts';
import type { Stock } from '../../src/data/types.ts';
import { choices, makeFile } from '../../local/shared.ts';
import { manual, toLongRate } from '../../src/views/stock.ts';
import { basisNotes, signalNotes, valuePanel } from '../../src/views/own.ts';
import { browserSettings, compare, saver } from '../../src/own-settings.ts';
import { ASSUMPTIONS } from '../../src/settings.ts';
import { figure, invented, world } from '../local/world.ts';

const SPLIT: PriceEvent = { date: '2026-07-20', ratio: 2, status: 'adjust' };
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
      { date: '2026-07-20', shares: 2000 },
    ];
    const r = calc(invented(), { events: [SPLIT], counts });
    expect(r.missing).toBe('');
    expect(r.stock).toMatchObject({ eps: 2.5, bv: 10, dps: 1, roe: 25, grow: 25 });
    const shown = Object.fromEntries(r.stock.report!.rows.map((x) => [x.name, x.adjusted]));
    expect(shown).toMatchObject({ 'Number of shares': '2,000', 'Dividend per share': 'EGP 1.00', Profit: undefined });
  });
  it('without earnings per share in the report, profit and shares are used', () => {
    const file = invented();
    file.figures = file.figures.filter((f) => f.key !== 'eps');
    expect(calc(file, { events: [SPLIT] }).stock.eps).toBe(2.5);
  });
  it('does not adjust a dividend from after the split', () => {
    const file = invented({ dps: { day: '2026-07-20' } });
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
    const mixed = calc(invented({ profit: { currency: 'USD' } }));
    expect(mixed.missing).toContain('reports in USD');
    // Two currencies in one report: nothing is compared
    expect(mixed.stock.inside).toBeUndefined();
  });
  it('a report in dollars, or from before a merger: only comparisons inside the report, and no figure beside a price', () => {
    const dollars = Object.fromEntries(
      (['profit', 'profitBefore', 'eps', 'equity', 'dps'] as const).map((k) => [k, { currency: 'USD' }]),
    );
    const file = { ...invented(dollars), bank: false };
    file.figures.push(figure({ key: 'debt', printed: '5,000', currency: 'USD' }));
    const r = calc(file);
    expect(r.stock.inside).toMatchObject({
      cur: 'US dollars',
      eps: 5,
      dps: 2,
      de: 0.25,
      result: { now: 5000, before: 4000 },
    });
    expect(r.stock.short).toBe('its reports are in US dollars');
    for (const k of ['eps', 'dps', 'bv', 'de', 'b', 'count', 'result'] as const) expect(r.stock[k], k).toBeUndefined();
    const merged = calc(file, { counts: [{ date: '2026-11-02', shares: 1900 }] });
    expect(merged.missing).toMatch(/changed by 90% on 2 Nov 2026.*reports in USD/);
    expect(merged.stock.short).toBe(
      'its reports are in US dollars, and the number of shares changed on 2 Nov 2026, after its last report',
    );
    expect(merged.stock.inside).toMatchObject({ before: '2 Nov 2026', de: 0.25 });
    // While a split is not decided, nothing is compared
    expect(calc(file, { stop: 'Waiting for your decision.' }).stock.inside).toBeUndefined();
    expect(calc(invented()).stock.inside).toBeUndefined();
  });
  it('says which figure is missing and what to do', () => {
    const file = { ...invented(), bank: false };
    const checks = all(file);
    checks.eps!.answer = 'wrong';
    delete checks.profit;
    const { open } = calc(file, { checks }).stock;
    expect(open).toMatchObject({
      debt: '“Debt” is not among the figures taken from its reports',
      eps: expect.stringMatching(/^you marked “Earnings per share” \(.*\) as not correct$/),
      profit: expect.stringMatching(/^please check “Profit” \(.*, page \d+\) on the page “Check figures”$/),
    });
    expect(open).not.toHaveProperty('dps');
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
    const file = (cash: string, interest = '0') => {
      const x = invented();
      x.bank = false;
      x.figures.push(
        figure({ key: 'cash', printed: cash }),
        figure({ key: 'invest', printed: '1,000' }),
        figure({ key: 'debt', printed: '5,000' }),
        ...(interest ? [figure({ key: 'interest', printed: interest })] : []),
      );
      return calc(x).stock;
    };
    expect(file('4,000')).toMatchObject({ ocf: 4, fcf: 3, de: 0.25, src: 'Operational' });
    expect(file('4,000').bank).toBeUndefined();
    expect(file('2,500').src).toBe('Operational, but not covered after investment');
    expect(file('500').src).toBe('Not covered by cash flow');
    // Interest received is a part of free cash flow, and the page says when the dividend needs it
    expect(file('2,500', '600')).toMatchObject({ fcf: 2.1, ocf: 2.5, src: 'Mixed' });
    expect(file('2,500', '600').why).toContain('only together with the interest received (EGP 0.60 a share)');
    expect(file('4,000', '600').src).toBe('Operational');
    expect(file('4,000', '600').why).not.toContain('interest');
    // Without the interest nobody knows whether the dividend is covered after investment
    expect(file('2,500', '')).toMatchObject({ fcf: undefined, src: 'Not known yet' });
  });
  describe('details from the reports', () => {
    const firm = (...more: Figure[]) => {
      const x = invented();
      x.bank = false;
      x.figures.push(figure({ key: 'cash', printed: '2,500' }), figure({ key: 'invest', printed: '1,000' }), ...more);
      return x;
    };
    const noted = (r: ReturnType<typeof calc>) => r.stock.report!.notes!.map((n) => n.text).join(' | ');
    it('never adds interest a second time, and names the page that proves it', () => {
      const r = calc(firm(figure({ key: 'interestIn', printed: '600', page: 14 })));
      expect(r.stock).toMatchObject({ fcf: 1.5, ocf: 2.5, interestIn: true });
      expect(r.stock.open?.fcf).toBeUndefined();
      expect(r.stock.report!.notes![0]).toEqual({
        text: 'Interest received is already inside the cash from operations, so it is not added again:',
        source: ['Invented report 2025, page 14', 'https://example.com/report.pdf'],
      });
      const added = calc(firm(figure({ key: 'interest', printed: '600', page: 9 })));
      expect(added.stock.fcf).toBe(2.1);
      expect(added.stock.interestIn).toBeUndefined();
      expect(noted(added)).toContain('under investments');
      // Both entered by mistake: never twice. Not confirmed: no free cash flow, and the reason
      const both = firm(figure({ key: 'interest', printed: '600' }), figure({ key: 'interestIn', printed: '600' }));
      expect(calc(both).stock.fcf).toBe(1.5);
      const checks = all(both);
      delete checks.interestIn;
      const open = calc(both, { checks });
      expect(open.stock.fcf).toBeUndefined();
      expect(open.stock.open!.fcf).toContain('please check “Interest received, already included”');
    });
    it('never subtracts the part for employees a second time, and names the page that proves it', () => {
      const more = (...x: Figure[]) =>
        firm(figure({ key: 'interest', printed: '0' }), figure({ key: 'staff', printed: '500' }), ...x);
      const inside = (x: Partial<Figure> = {}) => more(figure({ key: 'staffIn', printed: '450', page: 12, ...x }));
      // 2,500 - 1,000 and, only if the report has not done it yet, - 500
      expect(calc(more()).stock).toMatchObject({ eps: 4.5, fcf: 1 });
      expect(calc(more()).stock.staffIn).toBeUndefined();
      const r = calc(inside());
      expect(r.stock).toMatchObject({ eps: 4.5, fcf: 1.5, staffIn: true });
      expect(r.stock.open?.fcf).toBeUndefined();
      expect(r.stock.report!.notes!.find((n) => n.text.includes('not subtracted again'))!.source).toEqual([
        'Invented report 2025, page 12',
        'https://example.com/report.pdf',
      ]);
      // Not confirmed, or of another period: no free cash flow, and the reason
      const checks = all(inside());
      delete checks.staffIn;
      const open = calc(inside(), { checks }).stock;
      expect(open.fcf).toBeUndefined();
      expect(open.open!.fcf).toContain('please check “Paid to employees and the board, already taken off”');
      expect(calc(inside({ day: '2024-12-31' })).stock.fcf).toBeUndefined();
      // Nothing was taken off: the usual rule
      expect(calc(inside({ printed: '0' })).stock).toMatchObject({ fcf: 1 });
      // The free cash flow no longer waits for the other amount, the earnings per share do
      const waits = all(inside());
      delete waits.staff;
      expect(calc(inside(), { checks: waits }).stock).toMatchObject({ eps: 5, fcf: 1.5 });
    });
    it('says that the dividend needs the interest, also if it is already inside', () => {
      const file = firm(figure({ key: 'interestIn', printed: '600' }));
      file.figures.find((f) => f.key === 'cash')!.printed = '3,100';
      expect(calc(file).stock).toMatchObject({ fcf: 2.1, src: 'Mixed' });
    });
    it('debt is zero only with a page, and leases stay outside the debt', () => {
      expect(calc(firm()).stock.de).toBeUndefined();
      const none = calc(firm(figure({ key: 'debt', printed: '0' })));
      expect(none.stock.de).toBe(0);
      expect(none.stock.open?.debt).toBeUndefined();
      const r = calc(firm(figure({ key: 'debt', printed: '5,000' }), figure({ key: 'leases', printed: '300 + 200' })));
      expect(r.stock.de).toBe(0.25);
      expect(noted(r)).toContain('Lease obligations are not in it. They are EGP 500 on 31 Dec 2025');
    });
    it('shows pounds beside dollars only with the rate of the same report', () => {
      const file = firm(
        figure({ key: 'rateAverage', printed: '0.0200', currency: 'USD', page: 33 }),
        figure({ key: 'rateEnd', printed: '0.0250', currency: 'USD', page: 33 }),
      );
      for (const f of file.figures) if (f.currency) f.currency = 'USD';
      const r = calc(file);
      const shown = Object.fromEntries(r.stock.report!.rows.map((x) => [x.name, x.pounds]));
      expect(shown.Profit).toBe('about EGP 250,000, with the average rate in the same report (page 33)');
      expect(shown.Equity).toBe('about EGP 800,000, with the rate of the last day in the same report (page 33)');
      expect(shown['Earnings per share']).toContain('about EGP 250.00');
      // No rate for the year before or for the day of the payment: a dash, never a guess
      expect(shown['Profit, one year earlier']).toContain('–');
      expect(shown['Dividend per share']).toContain('–, the report prints no rate');
      expect(r.missing).toContain('only for information');
      for (const k of ['eps', 'dps', 'bv', 'fcf', 'g', 'b'] as const) expect(r.stock[k]).toBeUndefined();
      const checks = all(file);
      delete checks.rateAverage;
      const open = calc(file, { checks }).stock.report!.rows.find((x) => x.name === 'Profit')!;
      expect(open.pounds).toContain('no confirmed rate');
    });
    it('shows the profit without a one-off gain after tax, and its growth', () => {
      const nine = { newer: true, day: '2026-09-30', period: 'January to September 2026' };
      const before = { newer: true, day: '2025-09-30' };
      const file = firm(
        figure({ ...nine, key: 'profit', printed: '5,000' }),
        figure({ ...before, key: 'profitBefore', printed: '3,000' }),
        figure({ ...nine, key: 'gain', printed: '1,000', page: 5 }),
        figure({ ...before, key: 'gainBefore', printed: '100' }),
      );
      // 5,000 - 775 = 4,225; 3,000 - 77.5 = 2,922.5
      const text = noted(calc(file));
      expect(text).toContain('the profit is EGP 4,225 after tax in January to September 2026');
      expect(text).toContain('one year earlier EGP 2,922.5: +44.6%. The printed profit changed by +66.7%');
      expect(text).toContain('22.5%');
      const checks = all(file);
      delete checks['new-gain'];
      expect(calc(file, { checks }).stock.report!.notes).toBeUndefined();
    });
    it('a few new shares after the last report stop every comparison with the price', () => {
      const added = { key: 'shares', newer: true, currency: undefined, printed: '1,042', day: '2026-11-02' } as const;
      const file = invented();
      file.figures.push(figure(added));
      expect(calc(file).missing).toBe('');
      file.figures.at(-1)!.fresh = true;
      const r = calc(file);
      expect(r.missing).toContain('Not reliable yet: the number of shares changed by 4.2% on 2 Nov 2026 (new shares)');
      expect(r.stock.eps).toBeUndefined();
      expect(r.stock.inside!.before).toBe('2 Nov 2026');
      // Before the check as well. Over when a yearly report includes them.
      const checks = all(file);
      delete checks['new-shares'];
      expect(calc(file, { checks }).missing).toContain('4.2%');
      const next = invented(Object.fromEntries(file.figures.map((f) => [f.key, { day: '2026-12-31' }])));
      next.figures.push(figure({ ...added, fresh: true }));
      expect(calc(next).missing).not.toContain('number of shares changed');
    });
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
  it('never uses a short period or another year as the last full year', () => {
    const problem = (change: Parameters<typeof invented>[0], id: string) =>
      calc(invented(change)).check!.items.find((x) => x.id === id)!.problem;
    expect(problem({ profit: { from: '2025-01-01' } }, 'profit')).toBe('');
    expect(problem({ profit: { from: '2025-07-01' } }, 'profit')).toContain('not a full year');
    expect(problem({ eps: { day: '2025-06-30' } }, 'eps')).toContain('not from the same year');
    expect(problem({ profitBefore: { day: '2025-06-30' } }, 'profitBefore')).toContain('not from the year before');
    expect(calc(invented({ profit: { from: '2025-07-01' } })).stock.grow).toBeUndefined();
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
    expect(r.check!.items.find((x) => x.id === 'dps')).toMatchObject({ unit: 'piasters', means: 'EGP 0.30' });
    expect(calc(invented({ equity: { printed: '15,000 + ' } })).stock.bv).toBeUndefined();
  });
  it('takes the part for employees and the board off the earnings per share, and keeps the printed figure', () => {
    const file = invented();
    file.figures.push(figure({ key: 'staff', printed: '400 + 100' }));
    const { stock } = calc(file);
    // (5,000 - 500) / 1,000 shares
    expect(stock).toMatchObject({ eps: 4.5, printed: { eps: 5, asPrinted: 5 }, roe: 22.5, grow: 25 });
    expect(stock.report!.rows.find((x) => x.name === 'Earnings per share')).toMatchObject({
      value: 'EGP 5.00',
      calculated: 'after the part for employees and the board: EGP 4.50',
    });
    expect(calc(file, { events: [SPLIT] }).stock).toMatchObject({ eps: 2.25, printed: { eps: 2.5, asPrinted: 5 } });
    // A report without earnings per share: nothing may be called printed
    const none = { ...file, figures: file.figures.filter((f) => f.key !== 'eps') };
    expect(calc(none).stock).toMatchObject({ eps: 4.5, printed: { eps: 5 } });
    expect(calc(none).stock.printed!.asPrinted).toBeUndefined();
    const text = (x: CompanyFigures) => basisNotes({ ...calc(x).stock, p: 45 } as Stock)[0]![1];
    expect(text(none)).toContain('The report prints no earnings per share. Before this part');
    expect(text(file)).toContain('The report prints EGP 5.00 before this part. With this figure the P/E would be 9.0.');
    // Not confirmed: the printed figure, and the page says so
    const checks = all(file);
    checks.staff!.answer = 'unsure';
    const open = calc(file, { checks }).stock;
    expect(open.eps).toBe(5);
    expect(open.printed).toBeUndefined();
    expect(open.remarks!.pe!.join()).toContain('still contain the part of the profit for employees');
    // Nothing replaces earnings per share that are not confirmed
    checks.staff!.answer = 'correct';
    checks.eps!.answer = 'wrong';
    expect(calc(file, { checks }).stock.eps).toBeUndefined();
  });
  it('finds that part from the total paid out, also when the dividend was paid after a split', () => {
    // 1,000 shares with 2 each, together 2,000; 300 are left for the employees
    const file = (dps = {}) => {
      const x = invented({ dps });
      x.figures.push(figure({ key: 'paidOut', printed: '2,300' }));
      return x;
    };
    expect(calc(file()).stock.eps).toBeCloseTo(4.7, 9);
    expect(calc(file(), { events: [SPLIT] }).stock.eps).toBeCloseTo(2.35, 9);
    const after = { printed: '1', day: '2026-08-01' };
    expect(calc(file(after), { events: [SPLIT] }).stock.eps).toBeCloseTo(2.35, 9);
    // More paid to shareholders than in total: not possible, so nothing is deducted
    expect(calc(file({ printed: '3' })).stock).toMatchObject({ eps: 5 });
  });
  it('adds payouts back that the report has already taken out of the equity, and keeps the printed figure', () => {
    const file = invented({ equity: { remark: 'An invented reservation of the auditor.' } });
    file.figures.push(figure({ key: 'deducted', printed: '5,000' }));
    const { stock } = calc(file);
    // (20,000 + 5,000) / 1,000 shares
    expect(stock).toMatchObject({ bv: 25, roe: 20, printed: { equity: 20000, equityUsed: 25000 } });
    expect(stock.report!.rows.find((x) => x.name === 'Equity')).toMatchObject({
      value: 'EGP 20,000',
      calculated: 'before the payout: EGP 25,000. This one is used, not the printed one',
    });
    expect(basisNotes({ ...stock, p: 45 } as Stock)[0]!.join()).toContain('that figure is not used');
    expect(stock.remarks!.equity).toEqual(['An invented reservation of the auditor.']);
    expect(calc(file, { events: [SPLIT] }).stock).toMatchObject({ bv: 12.5, roe: 20 });
    // Not confirmed: the printed figure is used, and the page says what is wrong with it
    const checks = all(file);
    checks.deducted!.answer = 'unsure';
    const open = calc(file, { checks }).stock;
    expect(open).toMatchObject({ bv: 20, roe: 25 });
    expect(open.printed).toBeUndefined();
    expect(open.remarks!.equity![0]).toContain('already deducted from the equity');
    // Without confirmed equity nothing is added to it
    checks.deducted!.answer = 'correct';
    checks.equity!.answer = 'wrong';
    expect(calc(file, { checks }).stock.bv).toBeUndefined();
  });
  it('uses the growth without a one-off gain, if the company states it, and keeps the printed growth', () => {
    const file = invented();
    file.figures.push(figure({ key: 'profitPlain', printed: '0.0000044', unit: 1e9 }));
    const { stock } = calc(file);
    expect(stock.grow).toBeCloseTo(10, 9);
    expect(stock.printed).toEqual({ grow: 25 });
    expect(stock.eps).toBe(5);
  });
  describe('approved growth rates', () => {
    const growth: GrowthFile = { rate: 5, approved: '2026-12-27', reason: 'Invented reason.', risk: 'Invented risk.' };
    /** no bank: 1,000 shares, earnings 5; cash 3,000 + interest 500 - investments 700 = 2.80 a share */
    const mill = (interest = '500') => {
      const x = invented();
      x.bank = false;
      x.figures.push(
        figure({ key: 'cash', printed: '3,000' }),
        figure({ key: 'invest', printed: '700' }),
        figure({ key: 'interest', printed: interest }),
      );
      return x;
    };
    const at = (file: CompanyFigures, p: number, more: Parameters<typeof calc>[1] = {}) =>
      ({ ...calc(file, { growth, ...more }).stock, p }) as Stock;

    it('shows no model value without an approved rate', () => {
      expect(calc(mill()).stock.wait).toContain('not approved yet');
      for (const change of [{ approved: '' }, { rate: NaN }, { rate: 80 }])
        expect(calc(mill(), { growth: { ...growth, ...change } }).stock.wait).toContain('not approved yet');
      expect(value(at(mill(), 10), ASSUMPTIONS).v).toBeGreaterThan(0);
    });
    it('starts from the lower of earnings and free cash flow, and keeps the other one', () => {
      const low = at(mill(), 10);
      expect(low).toMatchObject({ b: 2.8, g: 0.05, risk: 'Invented risk.' });
      expect(low.approved!.other).toMatchObject({ name: 'earnings per share', b: 5 });
      expect(low.basis).toContain('Starting figure: free cash flow per share, EGP 2.80');
      const high = at(mill('9,000'), 10);
      expect(high.b).toBe(5);
      expect(high.approved!.other).toMatchObject({ name: 'free cash flow per share', b: 11.3 });
      // The employees' part is taken off both, and a split changes both
      const file = mill();
      file.figures.push(figure({ key: 'staff', printed: '500' }));
      expect(at(file, 10)).toMatchObject({ eps: 4.5, b: 2.3 });
      expect(at(file, 10, { events: [SPLIT] })).toMatchObject({ eps: 2.25, b: 1.15 });
      expect(outlook(low, ASSUMPTIONS).second!.v).toBeCloseTo((value(low, ASSUMPTIONS).v! * 5) / 2.8, 9);
    });
    it('uses the same free cash flow for the dividend and for the model value', () => {
      const file = mill();
      file.figures.push(figure({ key: 'staff', printed: '500' }));
      const s = at(file, 10);
      expect(s.fcf).toBe(s.b);
      expect(s).toMatchObject({ b: 2.3, fcf: 2.3 });
    });
    it('shows three decimals only for figures that are printed with them', () => {
      const x = mill('9,000');
      Object.assign(
        x.figures.find((f) => f.key === 'eps')!,
        { printed: '4.895' },
      );
      Object.assign(
        x.figures.find((f) => f.key === 'dps')!,
        { printed: '2.71234567' },
      );
      const r = calc(x, { growth });
      const shown = Object.fromEntries(r.stock.report!.rows.map((y) => [y.name, y.value]));
      expect(shown).toMatchObject({ 'Earnings per share': 'EGP 4.895', 'Dividend per share': 'EGP 2.712' });
      expect(r.stock.digits).toEqual({ eps: 3, dps: 3, printed: 3 });
      expect(r.stock.basis).toContain('earnings per share, EGP 4.895');
      // Calculated earnings are not more exact than two decimals
      x.figures.push(figure({ key: 'staff', printed: '500' }));
      expect(calc(x, { growth }).stock.digits).toEqual({ eps: 2, dps: 3, printed: 3 });
    });
    it('says rises, slows or stays for the way to the long-term rate', () => {
      expect([toLongRate(2, 7), toLongRate(8, 7), toLongRate(7.000001, 7)]).toEqual([
        'rises to',
        'slows to',
        'stays at',
      ]);
    });
    it('waits until every figure it needs is confirmed', () => {
      for (const id of ['cash', 'invest', 'interest']) {
        const checks = all(mill());
        checks[id]!.answer = 'unsure';
        expect(calc(mill(), { growth, checks }).stock.wait).toContain('must first be confirmed');
      }
      const bank = all(invented());
      bank.dps!.answer = 'wrong';
      expect(calc(invented(), { growth, checks: bank }).stock.wait).toContain('The dividend must first');
    });
    it('uses the part of the profit a bank keeps, and never its growth rate', () => {
      const s = at(invented(), 25);
      // earnings 5, dividend 2
      expect(s.keep).toBeCloseTo(0.6, 9);
      expect(s.basis).toContain('kept 60% of its profit in the last full year (Year 2025');
      const other = at(invented(), 25, { growth: { ...growth, rate: 20 } });
      expect(value(other, ASSUMPTIONS).v).toBe(value(s, ASSUMPTIONS).v);
      expect(value(s, ASSUMPTIONS).v).toBeLessThan(value({ ...s, keep: undefined }, ASSUMPTIONS).v!);
      expect(String(valuePanel(s, ASSUMPTIONS))).toContain('is not used in the formula for banks');
    });
    it('says when the lower or higher rate, or the other starting figure, leads to another signal', () => {
      const v = value(at(mill(), 1), ASSUMPTIONS).v!;
      const s = at(mill(), v * 1.3);
      const o = outlook(s, ASSUMPTIONS);
      expect([o.low!, o.main, o.high!].map((x) => x.signal[0])).toEqual([
        'At or above my upper limit',
        'At or above my upper limit',
        'Between my limits',
      ]);
      expect(o).toMatchObject({ changes: true, otherChanges: true, uncertain: false });
      const notes = signalNotes(s, ASSUMPTIONS).join(' ');
      expect(notes).toContain('with 0% growth it is “At or above my upper limit”, with 10% “Between my limits”');
      expect(notes).toContain('With earnings per share as the starting figure it would be');
      expect(signalNotes(at(mill(), v * 9), ASSUMPTIONS)).toEqual([]);
    });
    it('writes "Uncertain" instead of a signal if an old year and the last 12 months disagree', () => {
      const file = mill();
      file.figures[0]!.from = '2025-01-01';
      const nine = { newer: true, day: '2026-09-30' };
      file.figures.push(
        figure({ ...nine, key: 'profit', printed: '24,200', from: '2026-01-01' }),
        figure({ ...nine, key: 'profitBefore', printed: '3,200', from: '2025-01-01', day: '2025-09-30' }),
      );
      const late = { today: '2027-06-01' };
      // Without the last 12 months an old year alone gives no signal
      const alone = outlook(at(file, 30, late), ASSUMPTIONS);
      expect([alone.uncertain, alone.signal[0]]).toEqual([true, 'Uncertain']);
      file.last12 = { plus: ['profit', 'new-profit'], minus: ['new-profitBefore'] };
      const s = at(file, 30, late);
      const o = outlook(s, ASSUMPTIONS);
      expect([o.main.signal[0], o.last!.signal[0]]).toEqual([
        'At or above my upper limit',
        'At or below my lower limit',
      ]);
      expect(o.signal[0]).toBe('Uncertain');
      expect(String(valuePanel(s, ASSUMPTIONS))).toContain('Warning: the starting year is old.');
      // Two values after and before the part for employees: the page must say so
      expect(String(valuePanel(s, ASSUMPTIONS))).not.toContain('Not on the same basis');
      const withStaff = structuredClone(file);
      withStaff.figures.push(figure({ key: 'staff', printed: '500' }));
      const mixed = String(valuePanel(at(withStaff, 30, late), ASSUMPTIONS));
      expect(mixed).toContain('Not on the same basis');
      expect(mixed).toContain('which was EGP 0.50 a share');
      // The model value itself does not change, and a year that is not old needs no warning
      expect(o.main.v).toBe(outlook(at(file, 30), ASSUMPTIONS).main.v);
      expect(outlook(at(file, 30), ASSUMPTIONS).signal[0]).toBe('At or above my upper limit');
      expect(outlook(at(file, 900, late), ASSUMPTIONS).uncertain).toBe(false);
    });
    it('shows a lower budget with its source, as text', () => {
      const budget: GrowthFile['budget'] = {
        text: 'Invented <b>budget</b>.',
        source: ['Paper', 'https://example.com/x'],
      };
      const page = String(valuePanel(at(mill(), 10, { growth: { ...growth, budget } }), ASSUMPTIONS));
      expect(page).toContain('Invented &#60;b&#62;budget&#60;/b&#62;.');
      expect(page).toContain('href="https://example.com/x"');
    });
    it('gives no value to a company whose number of shares changed', () => {
      const counts = [{ date: '2026-11-21', shares: 1600 }];
      const s = calc(mill(), { growth, counts });
      expect(s.missing).toContain('Not reliable yet');
      expect(s.stock.approved).toBeUndefined();
      expect(value(s.stock, ASSUMPTIONS).v).toBeNull();
    });
  });
  describe('last 12 months', () => {
    const file = (from = '2025-01-01') => {
      const x = invented({ profit: { from: '2025-01-01' } });
      const nine = { newer: true, currency: 'EGP' };
      x.figures.push(
        figure({ ...nine, key: 'profit', printed: '4,200', from: '2026-01-01', day: '2026-09-30' }),
        figure({ ...nine, key: 'profitBefore', printed: '3,200', from, day: '2025-09-30' }),
      );
      x.last12 = { plus: ['profit', 'new-profit'], minus: ['new-profitBefore'] };
      return x;
    };
    it('adds and subtracts printed profits, with period and basis', () => {
      const r = calc(file());
      expect(r.stock.last12).toEqual({
        eps: 6,
        period: '1 Oct 2025 to 30 Sep 2026',
        basis: 'before the part of the profit for employees and the board',
      });
      expect(r.stock.eps).toBe(5);
      expect(calc(file(), { events: [SPLIT] }).stock.last12!.eps).toBe(3);
    });
    it('changes neither scores nor model value', () => {
      const { last12, ...without } = calc(file()).stock;
      expect(last12).toBeDefined();
      const p = { p: 50, wait: undefined };
      const all = { ...calc(file()).stock, ...p };
      expect(scores({ ...without, ...p })).toEqual(scores(all));
      expect(value({ ...without, ...p }, ASSUMPTIONS)).toEqual(value(all, ASSUMPTIONS));
    });
    it('is missing when a figure is not confirmed', () => {
      const x = file();
      const checks = all(x);
      checks['new-profitBefore']!.answer = 'unsure';
      expect(calc(x, { checks }).stock.last12).toBeUndefined();
    });
    it('is refused when the periods do not make 12 months', () => {
      for (const from of ['2025-02-01', '']) {
        const r = calc(file(from));
        expect(r.stock.last12).toBeUndefined();
        expect(r.check!.warnings.join()).toContain('do not fit together');
      }
      const x = file();
      x.last12!.minus = [];
      expect(calc(x).stock.last12).toBeUndefined();
    });
    it('also after a change of the financial year', () => {
      // Year to March, then nine months to December, then calendar years
      const x = invented({ profit: { from: '2024-04-01', day: '2025-03-31' } });
      const n = { newer: true, currency: 'EGP' };
      x.figures.push(
        figure({ ...n, key: 'profit', printed: '4,000', from: '2026-01-01', day: '2026-09-30' }),
        figure({ ...n, key: 'profitBefore', printed: '3,500', from: '2025-01-01', day: '2025-09-30' }),
        figure({ ...n, part: 'half', key: 'profit', printed: '2,600', from: '2025-04-01', day: '2025-12-31' }),
        figure({ ...n, part: 'half', key: 'profitBefore', printed: '2,400', from: '2024-04-01', day: '2024-12-31' }),
      );
      x.last12 = {
        plus: ['new-profit', 'new-half-profit', 'profit'],
        minus: ['new-profitBefore', 'new-half-profitBefore'],
      };
      expect(calc(x).stock.last12).toMatchObject({ eps: 5.7, period: '1 Oct 2025 to 30 Sep 2026' });
    });
  });
  it('treats a difference of up to 1% as equal, and still says that all of the profit is paid out', () => {
    const bank = calc(invented({ dps: { printed: '5.01' } }));
    expect(bank.check!.warnings).toEqual([]);
    expect(bank.stock).toMatchObject({ src: 'Operational' });
    expect(bank.stock.remarks!.yield).toContain('pays out all of its profit');
    expect(badDividend(bank.stock as Stock)).toBe(false);
    const p = { ...bank.stock, p: 50 };
    expect(scores(p).ret).toBe(scores({ ...p, dps: 5 }).ret);
    const more = calc(invented({ dps: { printed: '5.06' } }));
    expect(more.check!.warnings.join()).toContain('dividend is higher');
    expect(more.stock.src).toBe('Reserves');
    expect(more.stock.remarks!.yield).toBeUndefined();
    expect(badDividend(more.stock as Stock)).toBe(true);
    expect(calc(invented({ dps: { printed: '4.9' } })).stock.remarks!.yield).toBeUndefined();
    const other = invented({ dps: { printed: '5.01' } });
    other.bank = false;
    other.figures.push(
      figure({ key: 'cash', printed: '5,000' }),
      figure({ key: 'invest', printed: '10' }),
      figure({ key: 'interest', printed: '0' }),
    );
    expect(calc(other).stock).toMatchObject({ src: 'Operational', why: expect.stringContaining('practically equal') });
  });
  it('explains a difference in the words written for this company', () => {
    const file = invented({ eps: { printed: '4' } });
    file.gap = 'An invented reason.';
    expect(calc(file).check!.warnings).toEqual([
      'Profit divided by shares gives 5.00, but the report says 4. An invented reason.',
    ]);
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
    expect(compare({ hold }, { hold: {}, trades: {} }, false).step).toBe('none');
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

it('figures can be checked before a price is loaded, and one sentence says what is missing', () => {
  const w = world(['XAAA']);
  w.store.savePrices('XAAA', { loaded: '', rows: [['2026-12-24', 30, 30, 30, 30, 1]] });
  const file = invented();
  writeFileSync(join(w.dir, 'local', 'figures.json'), JSON.stringify({ XBBB: file }));
  const page = () => compose(w.store, w.api, w.clock.now);
  const text = (t: string, inList = false) =>
    manual(t, inList, true, page().data)
      .text.replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ');
  expect(page().figures.map((x) => [x.t, x.items.length])).toEqual([['XBBB', file.figures.length]]);
  expect(Object.keys(page().data.STOCKS)).toEqual(['XAAA']);
  expect(text('XBBB')).toContain(
    'The price of XBBB and your check of 6 figures are missing: for the price add it to the watchlist and press “Load new prices”, for the figures open “Check figures”.',
  );
  for (const [id, x] of Object.entries(all(file))) w.store.saveCheck('XBBB', id, x, '2026-12-27');
  expect(text('XBBB', true)).toContain('Only the price of XBBB is missing: for the price press “Load new prices”.');
  expect(text('XCCC')).toContain('The price and the company figures of XCCC are missing');
  // Nobody else learns which company is only looked at
  expect(choices(w.store)).toEqual([]);
  expect(makeFile(w.store, ['XBBB'], '2026-12-27')).toBeUndefined();
  expect(w.calls).toEqual([]);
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
