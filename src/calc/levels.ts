import type { DailyPrices } from '../data/types';

/** Fewer trading days than this give no levels and no five-day performance */
export const MIN_DAYS = 6;

/** v: price. n: days that came within 0.5%. y: 52-week high or low, used when no turning point exists. */
export type Level = { v: number; n?: number; y?: number };

/** A high more than 10% above the same day's close is a one-day spike and not a turning point */
export const isSpike = (bar: readonly [string, number, number, number]) => bar[1] > bar[3] * 1.1;

/** Support and resistance from recent turning points, and the pivot levels for the next trading day */
export function levels(d: DailyPrices | undefined) {
  if (!d || d.stop || d.r.length < MIN_DAYS) return null;
  const R = d.r;
  const n = R.length;
  const [, H, L, C] = R[n - 1]!;
  const P = (H + L + C) / 3;
  const spike = (i: number) => isSpike(R[i]!);
  const pts: number[] = [];
  for (let i = 1; i < n; i++) {
    const w = [i - 2, i - 1, i + 1, i + 2].filter((j) => j >= 0 && j < n);
    if (w.every((j) => R[i]![2] <= R[j]![2])) pts.push(R[i]![2]);
    if (!spike(i) && w.every((j) => spike(j) || R[i]![1] >= R[j]![1])) pts.push(R[i]![1]);
  }
  pts.sort((a, b) => a - b);
  const groups: number[][] = [];
  for (const x of pts) {
    const c = groups.at(-1);
    if (c && x / c[0]! - 1 < 0.01) c.push(x);
    else groups.push([x]);
  }
  const lv: Level[] = groups.map((c) => {
    let v = c.reduce((a, b) => a + b) / c.length;
    if (v > C && v / C - 1 < 0.003) v = C;
    const near = (x: number) => Math.abs(x / v - 1) <= 0.005;
    return { v, n: R.filter((q, i) => near(q[2]) || (!spike(i) && near(q[1]))).length };
  });
  const S = lv
    .filter((x) => x.v <= C)
    .reverse()
    .slice(0, 2);
  const Q = lv.filter((x) => x.v > C).slice(0, 2);
  const [low, high] = d.w;
  if (S.length < 2 && low! < (S.at(-1)?.v ?? C)) S.push({ v: low!, y: 1 });
  if (Q.length < 2 && high! > (Q.at(-1)?.v ?? C)) Q.push({ v: high!, y: 1 });
  const change = (k: number) => (C / R[n - 1 - k]![3] - 1) * 100;
  return {
    ...{ C, H, L, S, R: Q },
    p: { R2: P + H - L, R1: 2 * P - L, P, S1: 2 * P - H, S2: P - H + L },
    ...{ day: change(1), five: change(5), all: change(n - 1) },
    spike: R.some(isSpike),
  };
}
export type Levels = NonNullable<ReturnType<typeof levels>>;
