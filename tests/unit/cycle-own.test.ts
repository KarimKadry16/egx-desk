// Own figures on "Economic cycle": only on the owner's Mac. All figures here are invented.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import demo from '../../demo/data.json';
import { compose, forPhone } from '../../local/compose';
import {
  cheap,
  companies,
  dear,
  debt,
  dividends,
  inflation,
  parts,
  profit,
  real,
  reacts,
  reserve,
  setOwn,
  worse,
} from '../../src/calc/cycle-own';
import type { Data, Stock } from '../../src/data/types';
import { ASSUMPTIONS, type OwnCycle } from '../../src/settings';
import { createState, type Settings } from '../../src/state';
import { cycle } from '../../src/views/cycle';
import { ownCycle } from '../../src/views/cycle-own';
import { world } from '../local/world';

const stock = (x: Partial<Stock> = {}): Stock => ({
  ...{ n: 'Invented', sec: 'Banks', p: 10, d: '24 Dec 2026', g: 0.1, basis: '', src: '', why: '', risk: '' },
  ...x,
});
const mine = (list: Record<string, Partial<Stock> | undefined>, value = 100) =>
  Object.entries(list).map(([t, x]) => ({ t, ...(x ? { s: stock(x), value } : {}) }));
const found = (x: { yes: { t: string }[]; no: string[]; gaps: { t: string }[] }) => [
  x.yes.map((y) => y.t).join(),
  x.no.join(),
  x.gaps.map((y) => y.t).join(),
];

describe('the rules', () => {
  it('debt: above the limit, banks and unknown figures are named', () => {
    const x = mine({
      XAAA: { de: 1 },
      XBBB: { de: 1.01 },
      XCCC: { bank: 1 },
      XDDD: {},
      XEEE: { missing: 'x', de: 9 },
      XFFF: undefined,
    });
    expect(found(debt(x, 1))).toEqual(['XBBB', 'XAAA', 'XCCC,XDDD,XEEE,XFFF']);
  });
  it('dividend: above earnings or above free cash flow, never judged without the figures', () => {
    const x = dividends(
      mine({
        XAAA: { dps: 1, eps: 2, fcf: 3 },
        XBBB: { dps: 1, eps: 2, fcf: 0.5 },
        XCCC: { dps: 3, eps: 2, bank: 1 },
        XDDD: { dps: 1, eps: 2, bank: 1 },
        XEEE: { dps: 0, eps: 2 },
        // Without earnings the rule alone would say “above earnings”
        XFFF: { dps: 1 },
        XGGG: { dps: 1, eps: 2 },
        XHHH: { eps: 2 },
      }),
    );
    expect(found(x)).toEqual(['XBBB,XCCC', 'XAAA,XDDD', 'XFFF,XGGG,XHHH']);
    expect(x.none).toEqual(['XEEE']);
    expect(x.yes.map((y) => y.text)).toEqual(['above free cash flow', 'above earnings']);
  });
  it('profit: the same is neither higher nor lower, a loss that becomes smaller is higher', () => {
    const r = (now: number, before: number) => ({ result: { now, before, period: 'Year 2025' } });
    const x = mine({ XAAA: r(2, 1), XBBB: r(1, 1), XCCC: r(1, 2), XDDD: r(-1, -2), XEEE: {} });
    expect(found(profit(x))).toEqual(['XAAA,XDDD', 'XBBB,XCCC', 'XEEE']);
    expect(found(worse(x))).toEqual(['XCCC', 'XAAA,XBBB,XDDD', 'XEEE']);
  });
  it('a report in dollars counts inside the report, never beside a price', () => {
    const inside = {
      cur: 'US dollars',
      before: '2 Nov 2026',
      eps: 5,
      dps: 6,
      de: 2,
      result: { now: 2, before: 1, period: 'Year 2025' },
    };
    const x = mine({ XAAA: { missing: 'x', short: 'its reports are in US dollars', inside }, XBBB: { missing: 'x' } });
    const answers = [debt(x, 1), dividends(x), profit(x)];
    expect(answers.map(found)).toEqual(Array(3).fill(['XAAA', '', 'XBBB']));
    expect(answers.map((y) => y.yes[0]!.text)).toEqual([
      '2.00, in US dollars',
      'above earnings, in US dollars',
      'Year 2025, in US dollars',
    ]);
    expect(dear(x, ASSUMPTIONS).gaps[0]).toEqual({ t: 'XAAA', why: 'its reports are in US dollars' });
  });
  it('profit against inflation: the average of the same months one year before', () => {
    const index = { '2025-01': 100, '2025-02': 100, '2026-01': 110, '2026-02': 130, '2026-03': 200 };
    expect(inflation('2026-01-01', '2026-02-28', index)).toBeCloseTo(20, 9);
    expect(inflation('2026-01-01', '2026-03-31', index)).toBeUndefined();
    const r = (now: number, before: number, more = {}) => ({
      result: { now, before, period: '', from: '2026-01-01', to: '2026-02-28', ...more },
    });
    const x = mine({
      XAAA: r(121, 100),
      XBBB: r(119, 100),
      XCCC: r(1, -1),
      XDDD: r(200, 100, { to: '2026-03-31' }),
      XEEE: r(200, 100, { from: undefined }),
      XFFF: { missing: 'x', inside: { cur: 'US dollars', ...r(200, 100) } },
    });
    expect(found(real(x, index))).toEqual(['XAAA', 'XBBB', 'XCCC,XDDD,XEEE,XFFF']);
    expect(real(x, index).yes[0]!.text).toBe('+21.0%, prices +20.0%');
  });
  it('signals: those of the valuation, and cheap only if the profit is not falling', () => {
    const [up, down] = [{ result: { now: 2, before: 1, period: '' } }, { result: { now: 1, before: 2, period: '' } }];
    const low = { b: 100, p: 10 };
    const x = mine({
      XAAA: { ...low, ...up },
      XBBB: { ...low, ...down },
      XCCC: { b: 0.1, ...up },
      XDDD: low,
      XEEE: up,
    });
    expect(found(cheap(x, ASSUMPTIONS))).toEqual(['XAAA', 'XBBB,XCCC', 'XDDD,XEEE']);
    expect(found(dear(x, ASSUMPTIONS))).toEqual(['XCCC', 'XAAA,XBBB,XDDD', 'XEEE']);
  });
  it('one company above 25%, one sector from exactly the own limit on', () => {
    const list = [
      { t: 'XAAA', s: stock({ sec: 'Banks' }), value: 25 },
      { t: 'XBBB', s: stock({ sec: 'Banks' }), value: 15 },
      { t: 'XCCC', s: stock({ sec: 'Food' }), value: 26 },
      { t: 'XDDD', s: stock({ sec: 'Bricks' }), value: 34 },
      { t: 'XEEE', s: stock() },
      { t: 'XFFF' },
    ];
    expect(
      companies(list)
        .filter((x) => x.much)
        .map((x) => x.name),
    ).toEqual(['XDDD', 'XCCC']);
    const sectors = parts(list, { sector: 40 });
    expect(sectors.map((x) => [x.name, Math.round(x.share), x.much])).toEqual([
      ['Banks', 40, true],
      ['Bricks', 34, false],
      ['Food', 26, false],
    ]);
    expect(parts(list, { sector: 40.1 }).some((x) => x.much)).toBe(false);
    expect(parts([], { sector: 40 })).toEqual([]);
  });
  it('reserve: months, target, and what is missing', () => {
    expect(reserve({ cash: 60, spend: 12, months: 5, sector: 40 })).toEqual({ last: 5, missing: [], full: true });
    expect(reserve({ cash: 60, spend: 12, months: 6, sector: 40 }).full).toBe(false);
    expect(reserve({ cash: 0, spend: 12, sector: 40 })).toEqual({
      last: 0,
      missing: ['target in months'],
      full: undefined,
    });
    expect(reserve({ cash: 60, spend: 0, sector: 40 }).last).toBeUndefined();
  });
  it('fields: refuses what cannot be right and keeps the old value', () => {
    const x: OwnCycle = { sector: 40 };
    expect([setOwn(x, 'cash', '500'), setOwn(x, 'months', '6')]).toEqual(['', '']);
    for (const [k, v] of [
      ['cash', '-1'],
      ['cash', 'x'],
      ['months', '121'],
      ['sector', '0'],
      ['sector', ''],
      ['sector', '101'],
      ['__proto__', '1'],
    ])
      expect(setOwn(x, k!, v!)).not.toBe('');
    expect(x).toEqual({ cash: 500, months: 6, sector: 40 });
    expect(setOwn(x, 'cash', '')).toBe('');
    expect(x).toEqual({ months: 6, sector: 40 });
  });
  it('sectors with very different companies have no pattern', () => {
    expect([reacts('Banks'), reacts('Real Estate'), reacts('Health Care & Pharmaceuticals')]).toEqual([
      'strongly',
      'strongly',
      'more steadily',
    ]);
    expect([reacts('Trade & Distributors'), reacts('Bricks')]).toEqual([undefined, undefined]);
  });
});

const words = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
describe('the page', () => {
  function open(settings: Partial<Settings>, change: (d: Data) => void = () => {}) {
    const w = world(['XAAA', 'XBBB']);
    for (const [t, p] of [
      ['XAAA', 30],
      ['XBBB', 10],
    ] as const)
      w.store.savePrices(t, { loaded: '', rows: [['2026-12-24', p, p, p, p, 1]] });
    w.store.changeSettings(settings, '2026-12-27');
    const page = compose(w.store, w.api, w.clock.now);
    change(page.data);
    const draw = (data: Data, saved: Partial<Settings>, phase: string) => {
      const state = createState(data, { saved, save: () => {}, saveWatch: () => {} });
      state.phase = phase;
      return cycle({ data, state, ownCycle }).text;
    };
    return { page, w, text: (phase = 'Slowdown') => draw(page.data, page.settings!, phase), draw };
  }
  const trades = { XAAA: { buy: [{ d: '2026-01-07', n: 10, p: 20 }], div: [] } };
  const own = { trades, reserve: { cash: 60000, spend: 12000, months: 6, sector: 40 } };

  it('shows the own figure below the question, and what is missing', () => {
    const x = words(open(own).text());
    expect(x).toContain('Your reserve covers 5.0 months of expenses. Your target: 6.0 months.');
    expect(x).toContain('Above a limit: XAAA 100%');
    expect(x).toContain('Not counted: its company figures cannot be used yet: XAAA.');
    expect(x).toContain('This is my own limit, not an official one.');
    expect(x).not.toMatch(/NaN|undefined|\[object|\bsell now\b/);
    for (const phase of ['Recovery', 'Upswing', 'Downturn', 'Recession'])
      expect(words(open(own).text(phase))).not.toMatch(/NaN|undefined|\[object/);
  });
  it('counts one company in correct words', () => {
    const more = (d: Data) => {
      delete d.STOCKS.XAAA!.missing;
      Object.assign(d.STOCKS.XAAA!, { de: 0.4, dps: 1, eps: 0.5 });
    };
    const x = words(open(own, more).text());
    expect(x).toContain('None of 1 company has more debt than 1 times its equity.');
    expect(x).toContain('1 of 1 company pays more than its profit or its free cash flow: XAAA (above earnings).');
  });
  it('says “in US dollars” beside the answer, and how many grew by more than inflation', () => {
    const more = (d: Data) => {
      const result = { now: 3, before: 1, period: 'Year 2025', from: '2025-01-01', to: '2025-12-31' };
      Object.assign(d.STOCKS.XAAA!, { inside: { cur: 'US dollars', before: '2 Nov 2026', de: 0.4, result } });
    };
    const x = words(open(own, more).text());
    expect(x).toContain('None of 1 company has more debt than 1 times its equity.');
    expect(x).toContain(
      'XAAA: compared in US dollars, as in its report; figures from before 2 Nov 2026, when its number of shares changed.',
    );
    const y = ['Recovery', 'Upswing', 'Slowdown', 'Downturn'].map((p) => words(open(own, more).text(p))).join();
    expect(y).toContain('1 of 1 company has a higher profit than one year before: XAAA (Year 2025, in US dollars).');
    expect(y).toContain('More than inflation: no figure yet.');
    expect(y).toContain('Not counted: profit in US dollars, so Egyptian inflation does not fit: XAAA.');
  });
  it('invents nothing without entries', () => {
    const x = words(open({}).text());
    expect(x).toContain('Not entered yet: cash reserve, monthly expenses, target in months.');
    expect(x).toContain('No shares are entered on');
    expect(x).not.toMatch(/NaN|undefined|None of 0/);
  });
  it('is only on the Mac: not on the iPhone, not in the Windows copy, not in the demo', () => {
    const { page, draw } = open(own);
    const phone = forPhone(page);
    expect(JSON.stringify(phone)).not.toMatch(/"reserve"|"OWN"|60000/);
    expect(draw(phone.data, phone.settings!, 'Slowdown')).not.toMatch(/cycle-own|data-own|own-cash/);
    const windows = open(own, (d) => delete d.OWN).text();
    expect(windows).not.toMatch(/cycle-own|data-own|own-cash/);
    expect(readFileSync('local/compose.ts', 'utf8')).toContain('store.pack ? {} : { OWN: true as const }');
    const data = structuredClone(demo) as unknown as Data;
    expect(data.OWN).toBeUndefined();
    expect(cycle({ data, state: createState(data) }).text).not.toMatch(/cycle-own|data-own|own-cash/);
  });
});
