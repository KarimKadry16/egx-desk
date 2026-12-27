import { describe, expect, it } from 'vitest';
import data from '../../demo/data.json';
import type { Data } from '../../src/data/types';
import { program } from '../program';

const app: any = program(structuredClone(data) as unknown as Data);
const stocks = data.STOCKS as Record<string, any>;
const round = (x: unknown): unknown =>
  JSON.parse(JSON.stringify(x, (_, v) => (typeof v === 'number' ? +v.toFixed(6) : v)));

// Expected results for the demo data. They were saved after the same code had reproduced the
// owner's private reference results, and must only change together with an approved formula change.
it('demo results stay the same', async () => {
  const result = {
    stocks: Object.fromEntries(
      Object.entries(stocks).map(([t, s]) => [
        t,
        round({ value: app.value(s).v, scores: app.scores(s), signal: app.signal(s)[0], levels: app.levels(t) }),
      ]),
    ),
    groups: Object.fromEntries(data.ALL.map((c) => [c.t, app.kind(c)])),
  };
  await expect(JSON.stringify(result, null, 1) + '\n').toMatchFileSnapshot('./demo-expected.json');
});

describe('results worked out by hand', () => {
  it('pivot levels of the next day', () => {
    const [, h, l, c] = data.DAILY.XBNK.r.at(-1) as [string, number, number, number];
    const p = (h + l + c) / 3;
    const got = app.levels('XBNK').p;
    expect(got.P).toBeCloseTo(p, 9);
    expect(got.R1).toBeCloseTo(2 * p - l, 9);
    expect(got.S1).toBeCloseTo(2 * p - h, 9);
    expect(got.R2).toBeCloseTo(p + (h - l), 9);
    expect(got.S2).toBeCloseTo(p - (h - l), 9);
  });
  it('constant growth and return equal the textbook formula', () => {
    // 10% growth, 20% return, for ever: value = b * 1.1 / (0.2 - 0.1)
    expect(app.value({ b: 1, g: 0.1 }, { r0: 20, r1: 20, gt: 10 }).v).toBeCloseTo(11, 9);
  });
  it('scores', () => {
    const s = app.scores({ p: 80, eps: 10, grow: 15, roe: 22, dps: 4, de: 1 });
    expect(s).toMatchObject({ value: 76, growth: 52, quality: 48, safety: 55, ret: 35, all: 53, n: 5 });
  });
  it('planner cases', () => {
    const x = app.cases({ g: 60, y: 4 });
    expect(x.weak[0]).toBeCloseTo(-0.3);
    expect(x.weak[1]).toBeCloseTo(0.02);
    expect(x.mid).toEqual([0.3, 0.04]);
    expect(x.strong).toEqual([0.4, 0.04]);
    expect(app.cases({ g: -10, y: null }).mid).toEqual([-0.1, 0]);
  });
});

describe('special cases', () => {
  it('no model value without positive owner earnings', () => {
    expect(app.value({ b: -1, g: 0.1 }).v).toBeNull();
    expect(app.value({ g: 0.1 }).v).toBeNull();
    expect(app.signal({ p: 10, g: 0.1 })[0]).toBe('No model value');
  });
  it('no total from fewer than three scores', () => {
    expect(app.scores({ p: 10, eps: 1, roe: 20 }).all).toBeNull();
  });
  it('a one-day spike is not a resistance', () => {
    const l = app.levels('XPRP');
    const spike = Math.max(...data.DAILY.XPRP.r.map((q) => q[1] as number));
    expect(l.spike).toBe(true);
    for (const r of l.R) if (!r.y) expect(r.v).toBeLessThan(spike * 0.95);
  });
  it('uses the 52-week high when no recent resistance exists', () => {
    expect(app.levels('XSNK').R.at(-1)).toEqual({ v: data.DAILY.XSNK.w[1], y: 1 });
  });
  it('group lines: 15% growth and 5% yield count as reached', () => {
    expect(app.kind({ g: 15, y: 5 })).toEqual({ k: 'Both' });
    expect(app.kind({ g: 14.9, y: 0 })).toEqual({ k: 'Growth', lean: 1 });
    expect(app.kind({ g: null, y: null })).toBeNull();
  });
  it('the demo covers every group', () => {
    const seen = data.ALL.map((c) => app.kind(c)).map((k) => (k ? k.k + (k.lean ? ' lean' : '') : 'none'));
    expect(new Set(seen).size).toBe(6);
  });
});
