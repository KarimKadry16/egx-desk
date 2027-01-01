import { beforeEach, describe, expect, it, vi } from 'vitest';
import demo from '../../demo/data.json';
import { compose, forPhone } from '../../local/compose.ts';
import { adjust, type Row } from '../../src/calc/prices.ts';
import { FEE, HOLD, result, rsiLine, RULES, technical, type Past } from '../../src/calc/technical.ts';
import type { Data } from '../../src/data/types.ts';
import { createState } from '../../src/state.ts';
import { sentence, technicalPage } from '../../src/views/technical.ts';
import { world } from '../local/world.ts';

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});
const day = (i: number) => new Date(Date.UTC(2020, 0, 1) + i * 864e5).toISOString().slice(0, 10);
/** Invented days: every close with a high and low 1 above and below */
const rows = (n: number, close: (i: number) => number, volume: (i: number) => number = () => 1000): Row[] =>
  Array.from({ length: n }, (_, i) => [day(i), close(i), close(i) + 1, close(i) - 1, close(i), volume(i)]);
const wave = (i: number) => 100 + 20 * Math.sin(i / 15) + Math.sin(i * 1.7);

describe('the five facts', () => {
  it('trend: close against the average of the last 200 closes', () => {
    // 199 times 100, then 110: the average is 100.05
    const x = technical(rows(200, (i) => (i === 199 ? 110 : 100)))!.facts;
    expect(x.trend).toBeCloseTo((110 / 100.05 - 1) * 100, 10);
    expect(technical(rows(199, () => 100))!.facts.trend).toBeUndefined();
  });
  it('RSI after Wilder, calculated by hand', () => {
    // 14 days: 7 rises of 2 and 7 falls of 1, then a rise of 3
    const c = [50];
    for (let i = 0; i < 14; i++) c.push(c.at(-1)! + (i % 2 ? -1 : 2));
    c.push(c.at(-1)! + 3);
    const line = rsiLine(c);
    expect(line[13]).toBeUndefined();
    expect(line[14]).toBeCloseTo(100 - 100 / (1 + 1 / 0.5), 10);
    expect(line[15]).toBeCloseTo(100 - 100 / (1 + (13 + 3) / 14 / ((0.5 * 13) / 14)), 10);
    expect(rsiLine(Array(20).fill(5)).at(-1)).toBe(50);
    expect(technical(rows(99, wave))!.facts.rsi).toBeUndefined();
    expect(technical(rows(100, wave))!.facts.rsi).toBeGreaterThan(0);
  });
  it('volume: last 5 days against the 60 days before, and the daily swing with gaps', () => {
    const x = technical(
      rows(
        65,
        () => 100,
        (i) => (i >= 60 ? 500 : 1000),
      ),
    )!.facts;
    expect(x.volume).toBe(0.5);
    expect(x.swing).toBeCloseTo(2, 10);
    // A jump from 100 to 110: the range of that day starts at the close before
    expect(technical(rows(65, (i) => (i === 64 ? 110 : 100)))!.facts.swing).toBeCloseTo(
      (((13 * 2 + 11) / 14) * 100) / 110,
      10,
    );
    expect(
      technical(
        rows(
          65,
          () => 100,
          () => 0,
        ),
      )!.facts.volume,
    ).toBeUndefined();
    expect(technical(rows(64, () => 100))!.facts.volume).toBeUndefined();
  });
  it('a confirmed split changes no fact', () => {
    const plain = rows(260, wave);
    const split = plain.map((r, i): Row => (i < 250 ? [r[0], r[1] * 2, r[2] * 2, r[3] * 2, r[4] * 2, r[5] / 2] : r));
    const same = technical(adjust(split, [{ date: day(250), ratio: 2, status: 'adjust' }]))!;
    const want = technical(plain)!;
    for (const k of ['trend', 'rsi', 'volume', 'swing'] as const) expect(same.facts[k]).toBeCloseTo(want.facts[k]!, 8);
    expect(same.past.fast.cases.length).toBe(want.past.fast.cases.length);
  });
});

describe('the test with the past', () => {
  const all = rows(400, wave);
  const full = technical(all)!;
  it('uses only what was known on that day: later days change no earlier case', () => {
    for (const cut of [230, 275, 331]) {
      const early = technical(all.slice(0, cut))!;
      for (const r of RULES)
        expect(full.past[r].cases.slice(0, early.past[r].cases.length)).toEqual(early.past[r].cases);
    }
    // Other prices afterwards, the same signals before
    const other = technical(all.map((r, i): Row => (i < 300 ? r : [r[0], 9, 10, 8, 9, 1])))!;
    const before = (x: typeof full, r: (typeof RULES)[number]) =>
      x.past[r].cases.map((c) => c[0]).filter((d) => d < day(279));
    for (const r of RULES) expect(before(other, r)).toEqual(before(full, r));
  });
  it('trades at the next close and looks 20 trading days ahead', () => {
    const index = new Map(all.map((r, i) => [r[0], i]));
    for (const r of RULES)
      for (const [d, from, to] of full.past[r].cases) {
        const i = index.get(d)!;
        expect([from, to]).toEqual([all[i + 1]![4], all[i + 1 + HOLD]![4]]);
      }
    expect(full.past.fast.cases.length).toBeGreaterThan(2);
  });
  it('cases of the same share within the 20 days count once', () => {
    // Rises every day: the RSI is 100 on each day from day 99 on
    const x = technical(rows(200, (i) => 100 + i))!.past.fast;
    expect(x).toMatchObject({ days: 80, on: 80 });
    expect(x.cases.map((c) => c[0])).toEqual([99, 120, 141, 162].map(day));
  });
  const past = (cases: [number, number][], usual = 1): Past => ({
    ...{ cases: cases.map(([a, b]) => ['2020-01-01', a, b]), usual, days: 10, on: 5 },
  });
  it('takes the fee twice', () => {
    const buy = result([past([[100, 104]])], 'up', 0.5);
    expect(buy.rule).toBeCloseTo(((104 * 0.995) / (100 * 1.005) - 1) * 100, 10);
    expect(buy).toMatchObject({ n: 1, keep: 1, better: 1, enough: false, on: 50 });
    // Selling: nothing is earned for 20 days, both fees are paid, and the share moved by -10% meanwhile
    const sell = result([past([[100, 90]])], 'down', 1);
    expect(sell.rule).toBeCloseTo((0.99 / 1.01 - 1) * 100, 10);
    expect(sell.keep).toBeCloseTo(-10, 10);
    expect(sell.better).toBe(1);
    expect(result([past([[100, 104]])], 'up', 0).rule).toBeCloseTo(4, 10);
    expect(result([], 'up', 0.5)).toEqual({ n: 0, better: 0, enough: false });
  });
  it('30 cases are needed', () => {
    const of = (n: number) => result([past(Array.from({ length: n }, () => [100, 110]))], 'up', FEE).enough;
    expect([of(29), of(30)]).toEqual([false, true]);
  });
  it('prices that wait for a decision are not tested', () => {
    const x = technical(all, 'Waiting for your decision.')!;
    expect(RULES.every((r) => !x.past[r].cases.length)).toBe(true);
    expect(technical([])).toBeUndefined();
  });
});

describe('the page', () => {
  const draw = (change: (d: Data) => void = () => {}) => {
    const data = structuredClone(demo) as unknown as Data;
    change(data);
    return technicalPage({ data, state: createState(data) }).text;
  };
  it('one sentence, and what is missing', () => {
    const base = { d: '2026-12-24', days: 300 };
    expect(sentence({ ...base, trend: -5, level: true, support: { v: 9, away: 2 }, volume: 0.5 })).toBe(
      'The trend is downward, the price is near support and trading volume is low.',
    );
    expect(sentence({ ...base, days: 70, level: true, volume: 1 })).toBe(
      'No support or resistance is near and trading volume is normal. Trend: not enough data.',
    );
    expect(sentence({ ...base, days: 5 })).toBe('Not enough data.');
  });
  it('the company figures come first, and it never says that somebody should buy or sell', () => {
    const text = draw();
    expect(text).toContain('First the company figures, then this page.');
    expect(text).toContain('never the only reason for a decision');
    expect(text).toContain('Too few cases: this proves nothing');
    expect(text).not.toMatch(/\b(you should|buy now|sell now|recommend|will rise|will fall)\b/i);
  });
  it('old prices, stopped prices and companies without prices', () => {
    const text = draw((d) => {
      d.TECH!.XBNK!.facts.d = '2026-12-20';
      d.TECH!.XTEL!.stop = 'Waiting for your decision.';
      delete d.TECH!.XSNK;
    });
    expect(text).toContain('older than the last trading day');
    expect(text).toContain('– Waiting for your decision.');
    expect(text).toContain('No daily prices for this company yet.');
  });
  it('comes from the stored prices without a request, also on the iPhone', () => {
    const w = world(['XAAA']);
    const used = w.api.used();
    const page = compose(w.store, w.api, w.clock.now);
    expect(w.api.used()).toBe(used);
    expect(forPhone(page).data.TECH).toEqual(page.data.TECH);
  });
});
