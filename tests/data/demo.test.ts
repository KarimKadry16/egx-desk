import { describe, expect, it } from 'vitest';
import data from '../../demo/data.json';

type Bar = [string, number, number, number];
const stocks = Object.entries(data.STOCKS) as [string, any][];
const daily = Object.entries(data.DAILY) as unknown as [string, { w: number[]; r: Bar[] }][];
const time = (day: string) => Date.parse(day + ' 2026 UTC');

describe('demo data', () => {
  it('is marked as demo and uses only invented tickers', () => {
    expect(data.META.demo).toBe(true);
    for (const c of data.ALL) expect(c.t).toMatch(/^X[A-Z]{3}$/);
    for (const [t] of stocks) expect(data.ALL.some((c) => c.t === t)).toBe(true);
  });
  it('has no ticker twice', () => {
    expect(new Set(data.ALL.map((c) => c.t)).size).toBe(data.ALL.length);
  });
});

describe.each(Object.entries(data.markets))('world price: %s', (_, m) => {
  const rows = m.rows as [string, number][];
  it('has an invented source, only weekdays up to the last day, and no large jump', () => {
    expect(m.source[0]).toContain('invented');
    expect(rows.at(-1)![0]).toBe('2026-12-24');
    rows.forEach(([d, v], i) => {
      expect(new Date(d).getUTCDay() % 6).not.toBe(0);
      expect(v).toBeGreaterThan(0);
      if (i) {
        expect(d > rows[i - 1]![0]).toBe(true);
        expect(Math.abs(v / rows[i - 1]![1] - 1)).toBeLessThan(0.2);
      }
    });
  });
});

describe.each(daily)('daily prices of %s', (t, d) => {
  it('low <= close <= high, all positive', () => {
    for (const [, high, low, close] of d.r) {
      expect(low).toBeGreaterThan(0);
      expect(low).toBeLessThanOrEqual(close);
      expect(close).toBeLessThanOrEqual(high);
    }
  });
  it('has no missing trading day, Sunday to Thursday', () => {
    const expected: number[] = [];
    for (let x = time(d.r[0]![0]); x <= time(d.r.at(-1)![0]); x += 864e5) {
      if (new Date(x).getUTCDay() < 5) expected.push(x);
    }
    expect(d.r.map((q) => time(q[0]))).toEqual(expected);
  });
  it('moves by at most 20% a day', () => {
    d.r.slice(1).forEach((q, i) => expect(Math.abs(q[3] / d.r[i]![3] - 1)).toBeLessThanOrEqual(0.2));
  });
  it('stays inside the 52-week range and ends at the shown price', () => {
    expect(Math.min(...d.r.map((q) => q[2]))).toBeGreaterThanOrEqual(d.w[0]!);
    expect(Math.max(...d.r.map((q) => q[1]))).toBeLessThanOrEqual(d.w[1]!);
    expect(d.r.at(-1)![3]).toBe((data.STOCKS as any)[t].p);
  });
});

describe.each(stocks)('figures of %s', (t, s) => {
  const c = data.ALL.find((x) => x.t === t)!;
  it('has a price date, sources and a risk', () => {
    expect(s.d).toMatch(/^\d+ \w{3} \d{4}$/);
    expect(s.links.length).toBeGreaterThan(0);
    expect(s.risk).toBeTruthy();
  });
  it('agrees with the company list', () => {
    expect(c.pe).toBeCloseTo(s.p / s.eps, 1);
    if (s.dps == null) expect(c.y).toBeNull();
    else expect(Math.abs(c.y! - (s.dps / s.p) * 100)).toBeLessThanOrEqual(0.051);
  });
});

it('every news item has a date and a source', () => {
  for (const n of data.NEWS) {
    expect(n.d).toMatch(/^\d+ \w+ \d{4}$/);
    expect(n.l.length).toBeGreaterThan(0);
  }
});

it('news and brief keep to the reading lengths', () => {
  const count = (x: unknown) => JSON.stringify(x).split(/\s+/).length;
  for (const n of [...data.NEWS, data.BRIEF]) {
    expect(count(n.a)).toBeLessThanOrEqual(75);
    expect(count([n.a, n.b])).toBeLessThanOrEqual(500);
  }
});
