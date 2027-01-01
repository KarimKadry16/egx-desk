// The technical check: five facts about the price of a share, and an honest test of simple rules with the past.
// The rules are approved by the owner. Nothing here is a forecast or advice.
// Everything uses only what was known at the close of that day.
import { levels } from './levels.ts';
import type { Row } from './prices.ts';

/** Days that a fact needs before it is shown */
export const NEEDS = { trend: 200, level: 60, rsi: 100, volume: 65, swing: 15 };
/** Trading days between buying and selling in the test */
export const HOLD = 20;
/** Fewer cases than this prove nothing */
export const FEW = 30;
/** Fee for each purchase and each sale, %. An example, the owner can change it. */
export const FEE = 0.5;

type Near = { v: number; away: number };
export interface Facts {
  /** day of the last close, "2026-12-24" */
  d: string;
  days: number;
  /** distance from the average of 200 closes, % */
  trend?: number;
  /** nearest support below and resistance above: price, and distance in % of the close */
  support?: Near;
  resistance?: Near;
  /** there are enough days, but no level on this side */
  level?: true;
  rsi?: number;
  /** last 5 days against the 60 days before */
  volume?: number;
  /** usual move in a day, % of the close */
  swing?: number;
}
export type Rule = 'up' | 'down' | 'fast' | 'fell' | 'support';
/** One case: day of the signal, price at the next close, price 20 trading days later */
export type Case = [day: string, from: number, to: number];
export interface Past {
  cases: Case[];
  /** average change over 20 trading days of this share, for every day on which the rule could be looked at, % */
  usual?: number;
  /** days on which the rule could be looked at, and on how many of them it gave a signal */
  days: number;
  on: number;
}
export interface Technical {
  /** why the prices cannot be used at the moment */
  stop?: string;
  facts: Facts;
  past: Record<Rule, Past>;
}

const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
const close = (r: Row) => r[4];

/** RSI after Wilder for each day, from the 15th on */
export function rsiLine(closes: number[], n = 14): (number | undefined)[] {
  const out: (number | undefined)[] = closes.map(() => undefined);
  let [up, down] = [0, 0];
  for (let i = 1; i < closes.length; i++) {
    const x = closes[i]! - closes[i - 1]!;
    const [u, d] = [Math.max(x, 0), Math.max(-x, 0)];
    if (i <= n) [up, down] = [up + u / n, down + d / n];
    else [up, down] = [(up * (n - 1) + u) / n, (down * (n - 1) + d) / n];
    // A price that never moved is neither strong nor weak
    if (i >= n) out[i] = up + down === 0 ? 50 : (100 * up) / (up + down);
  }
  return out;
}

/** The facts as they were at the close of day i. Later days are never looked at. */
function look(rows: Row[], i: number, rsi: (number | undefined)[]): Facts {
  const now = rows.slice(0, i + 1);
  const n = now.length;
  const C = close(now[i]!);
  const out: Facts = { d: now[i]![0], days: n };
  if (n >= NEEDS.trend) out.trend = (C / mean(now.slice(-200).map(close)) - 1) * 100;
  if (n >= NEEDS.level) {
    const year = now.slice(-250);
    const k = levels({
      u: '',
      w: [Math.min(...year.map((r) => r[3])), Math.max(...year.map((r) => r[2]))],
      r: now.slice(-NEEDS.level).map((r) => [r[0], r[2], r[3], r[4]]),
    })!;
    const near = (v: number): Near => ({ v, away: (Math.abs(C - v) / C) * 100 });
    out.level = true;
    if (k.S[0]) out.support = near(k.S[0].v);
    if (k.R[0]) out.resistance = near(k.R[0].v);
  }
  if (n >= NEEDS.rsi) out.rsi = rsi[i];
  if (n >= NEEDS.volume) {
    const before = mean(now.slice(-65, -5).map((r) => r[5]));
    if (before > 0) out.volume = mean(now.slice(-5).map((r) => r[5])) / before;
  }
  if (n >= NEEDS.swing)
    out.swing =
      (mean(
        now.slice(-14).map((r, j) => {
          const last = close(now[n - 15 + j]!);
          return Math.max(r[2], last) - Math.min(r[3], last);
        }),
      ) /
        C) *
      100;
  return out;
}

export const trendOf = (x: number) => (x > 2 ? 'up' : x < -2 ? 'down' : 'sideways');
export const speedOf = (x: number) => (x >= 70 ? 'risen fast' : x <= 30 ? 'fallen fast' : 'normal');
export const volumeOf = (x: number) => (x < 0.7 ? 'low' : x > 1.5 ? 'high' : 'normal');
export const isNear = (x: Near | undefined) => !!x && x.away <= 3;

/** What each rule looks at, and when it gives a signal. undefined: not enough data on that day. */
const SIGNAL: Record<Rule, (f: Facts) => boolean | undefined> = {
  up: (f) => (f.trend === undefined ? undefined : trendOf(f.trend) === 'up'),
  down: (f) => (f.trend === undefined ? undefined : trendOf(f.trend) === 'down'),
  fast: (f) => (f.rsi === undefined ? undefined : f.rsi >= 70),
  fell: (f) => (f.rsi === undefined ? undefined : f.rsi <= 30),
  support: (f) => (f.level ? isNear(f.support) : undefined),
};
export const RULES = Object.keys(SIGNAL) as Rule[];
/** After these signals the test sells and buys back. After the others it buys and sells. */
export const SELLS: Rule[] = ['down', 'fast'];

/** rows: oldest first, already adjusted for confirmed splits */
export function technical(rows: Row[], stop = ''): Technical | undefined {
  if (!rows.length) return undefined;
  const rsi = rsiLine(rows.map(close));
  const all = rows.map((_, i) => look(rows, i, rsi));
  const past = {} as Technical['past'];
  for (const rule of RULES) {
    const cases: Case[] = [];
    const usual: number[] = [];
    let free = 0;
    let on = 0;
    // The trade starts at the next close and needs 20 more days
    for (let i = 0; !stop && i + 1 + HOLD < rows.length; i++) {
      const signal = SIGNAL[rule](all[i]!);
      if (signal === undefined) continue;
      const [from, to] = [close(rows[i + 1]!), close(rows[i + 1 + HOLD]!)];
      usual.push((to / from - 1) * 100);
      if (signal) on++;
      if (!signal || i < free) continue;
      cases.push([rows[i]![0], from, to]);
      // The next case of this share starts after this one has ended
      free = i + 1 + HOLD;
    }
    past[rule] = { cases, days: usual.length, on, ...(usual.length ? { usual: mean(usual) } : {}) };
  }
  return { ...(stop ? { stop } : {}), facts: all.at(-1)!, past };
}

export interface Result {
  n: number;
  /** average result of the rule after fees, and of keeping the share, % */
  rule?: number;
  keep?: number;
  /** cases in which the rule was better */
  better: number;
  /** part of the days with a signal, % */
  on?: number;
  enough: boolean;
}
/**
 * Buying rules: bought at the next close, sold 20 trading days later, both with fee. Keeping the share: its average
 * change over 20 trading days in the same time.
 * Selling rules: sold at the next close, bought back 20 trading days later. Out of the share nothing is gained, and
 * both fees are paid. Keeping the share: its change in exactly these 20 days.
 */
export function result(list: Past[], rule: Rule, fee: number): Result {
  const k = fee / 100;
  const pairs = list.flatMap((p) =>
    p.cases.map(([, from, to]) =>
      SELLS.includes(rule)
        ? [((1 - k) / (1 + k) - 1) * 100, (to / from - 1) * 100]
        : [((to * (1 - k)) / (from * (1 + k)) - 1) * 100, p.usual!],
    ),
  );
  const n = pairs.length;
  const days = list.reduce((a, p) => a + p.days, 0);
  return {
    n,
    ...(n ? { rule: mean(pairs.map((x) => x[0]!)), keep: mean(pairs.map((x) => x[1]!)) } : {}),
    better: pairs.filter(([a, b]) => a! > b!).length,
    ...(days ? { on: (list.reduce((a, p) => a + p.on, 0) / days) * 100 } : {}),
    enough: n >= FEW,
  };
}
