// "What if?": what studies and the stored prices say about an event, and a check of every saved expectation.
// The rules and sizes are approved by the owner. Everything uses only what was known on that day.
import type { DayValue, Source } from '../data/types.ts';
import { EVENTS, type Direction, type EventId, type Kind, type Study } from './what-if-events.ts';

/** Trading days after the event */
export const SPANS = [1, 5, 20] as const;
/** The same event counts again only after so many trading days */
export const APART = 20;
/** Under this number of cases an expectation is never more than "low" */
export const FEW = 10;
/** An expectation is only saved for an event that is not older, in trading days */
export const LATE = 3;
/** When stored prices support or contradict the studies, and when the scorecard is good enough for "high", % */
export const RULES = { medium: 65, high: 70, many: 30, against: 35, checks: 10, hits: 60 };
/** Sizes from which on an event counts, with the days they are measured over */
export const SIZES = { pound: 5, oil: 10, days: 5, inflation: 0.5, risk: 1.5 };

export type Sure = 'low' | 'medium' | 'high';
export interface Asset {
  /** name of the index, ticker, "gold" or "oil" */
  t: string;
  kind: Kind;
  /** closing prices, oldest first, already adjusted for splits */
  rows: DayValue[];
  /** why the prices cannot be used at the moment */
  stop?: string;
}
type Range = { low: number; high: number };
export interface Span {
  /** cases that are already so many days old, and in how many of them the price was higher */
  n: number;
  up: number;
  /** lowest to highest, from 10 cases on the middle 80%. Missing for a single case: one number is no range. */
  range?: Range;
  /** the same for every period of this length, whether something happened or not */
  usual?: Range;
}
export interface Expectation {
  dir: Direction;
  /** the direction counts for so many trading days. After that it is unclear. */
  until: number;
  sure: Sure;
  /** the stored prices contradict the studies */
  against?: true;
}
/** One case: day of the first close after the event was known, and the changes after 1, 5 and 20 trading days */
export type Case = [day: string, ...changes: (number | null)[]];
export interface Outcome {
  t: string;
  kind: Kind;
  expect: Expectation;
  spans: Span[];
  cases: Case[];
  stop?: string;
}

const position = (rows: DayValue[], day: string) => {
  const i = rows.findIndex((r) => r[0] >= day);
  return i < 0 ? rows.length : i;
};
/** Each spell of an event only once: [place of its first close, day of the event]. The place can be after the last close. */
export function spells(days: string[], rows: DayValue[]): [at: number, day: string][] {
  const out: [number, string][] = [];
  for (const d of [...new Set(days)].sort()) {
    const i = position(rows, d);
    // Nothing is known from before the first stored price
    if (i < 1 || (out.length && i - out.at(-1)![0] < APART)) continue;
    out.push([i, d]);
  }
  return out;
}

const change = (rows: DayValue[], i: number, n: number) =>
  i + n < rows.length ? (rows[i + n]![1] / rows[i]![1] - 1) * 100 : null;
/** Value at a part of the sorted list, between two values if necessary */
function part(sorted: number[], p: number) {
  const x = (sorted.length - 1) * p;
  const [a, b] = [sorted[Math.floor(x)]!, sorted[Math.ceil(x)]!];
  return a + (b - a) * (x - Math.floor(x));
}
const round = (x: number) => Math.round(x * 1e4) / 1e4;
function rangeOf(list: number[]): Range | undefined {
  if (list.length < 2) return undefined;
  const all = [...list].sort((a, b) => a - b);
  const few = all.length < FEW;
  return { low: round(few ? all[0]! : part(all, 0.1)), high: round(few ? all.at(-1)! : part(all, 0.9)) };
}

/** How often every saved expectation about this event and price came true */
export type Score = { n: number; hits: number };

/** Studies decide the direction. The stored prices can only take it away or make it surer. */
export function expectation(e: EventId, kind: Kind, spans: Span[], score?: Score): Expectation {
  // No study looks at one single company, so a share follows the index
  const view = EVENTS[e].view[kind === 'share' ? 'index' : kind];
  if (!view) return { dir: 'unclear', until: 0, sure: 'low' };
  const { n, up } = spans[SPANS.indexOf(view.until)]!;
  const same = n ? ((view.dir === 'up' ? up : n - up) / n) * 100 : 0;
  if (n >= FEW && same <= RULES.against) return { dir: 'unclear', until: 0, sure: 'low', against: true };
  const proven = !!score && score.n >= RULES.checks && (score.hits / score.n) * 100 >= RULES.hits;
  const sure: Sure =
    n >= RULES.many && same >= RULES.high && proven ? 'high' : n >= FEW && same >= RULES.medium ? 'medium' : 'low';
  return { dir: view.dir, until: view.until, sure };
}

export function usualOf(rows: DayValue[]) {
  return SPANS.map((n) => {
    const all = rows.flatMap((_, i) => change(rows, i, n) ?? []);
    // A few periods would only look like something usual
    return all.length < 2 * FEW ? undefined : rangeOf(all);
  });
}
/** What happened to one price after an event. `usual`: from usualOf, because it is the same for every event. */
export function outcome(e: EventId, a: Asset, days: string[], usual = usualOf(a.rows), score?: Score): Outcome {
  const { t, kind, rows, stop } = a;
  const cases: Case[] = stop
    ? []
    : spells(days, rows)
        .filter(([i]) => i < rows.length)
        .map(([i]) => [rows[i]![0], ...SPANS.map((n) => change(rows, i, n))]);
  const spans = SPANS.map((_, k): Span => {
    const x = cases.flatMap((c) => (c[k + 1] as number | null) ?? []);
    const range = rangeOf(x);
    const normal = stop ? undefined : usual[k];
    return {
      ...{ n: x.length, up: x.filter((v) => v > 0).length },
      ...(range ? { range } : {}),
      ...(normal ? { usual: normal } : {}),
    };
  });
  const short = cases.map(([d, ...x]): Case => [d, ...x.map((v) => (typeof v === 'number' ? round(v) : null))]);
  return { t, kind, expect: expectation(e, kind, spans, score), spans, cases: short, ...(stop ? { stop } : {}) };
}

// ---------- when an event counts ----------

/** Days on which a price was so many percent above (or below) the one five days before */
export const moves = (rows: DayValue[], percent: number) =>
  rows.flatMap(([d, v], i) => {
    if (i < SIZES.days) return [];
    const x = (v / rows[i - SIZES.days]![1] - 1) * 100;
    // The small addition only covers rounding
    return (percent > 0 ? x >= percent - 1e-9 : x <= percent + 1e-9) ? [d] : [];
  });

const addDays = (day: string, n: number) =>
  new Date(Date.parse(day + 'T00:00Z') + n * 864e5).toISOString().slice(0, 10);
/** The risk index is published on Mondays, so a value is known on the Monday after its day */
export function knownMonday(day: string) {
  const weekday = new Date(day + 'T00:00Z').getUTCDay();
  return addDays(day, (8 - weekday) % 7 || 7);
}
const median = (x: number[]) =>
  part(
    [...x].sort((a, b) => a - b),
    0.5,
  );
/**
 * Region: the average of 7 days against that of a month before. Worse also needs 1.5 times the usual level, which is
 * the median of the ten full years before. rows: every day, without a gap.
 */
export function region(rows: DayValue[], from: string): { worse: string[]; better: string[] } {
  const out = { worse: [] as string[], better: [] as string[] };
  const usual = new Map<number, number | undefined>();
  const level = (year: number) => {
    if (!usual.has(year)) {
      const x = rows.filter(([d]) => +d.slice(0, 4) >= year - 10 && +d.slice(0, 4) < year).map((r) => r[1]);
      usual.set(year, x.length > 3600 ? median(x) : undefined);
    }
    return usual.get(year);
  };
  const week = (i: number) => rows.slice(i - 6, i + 1).reduce((a, r) => a + r[1], 0) / 7;
  for (let i = position(rows, from); i < rows.length; i++) {
    if (i < 36) continue;
    const [now, before, normal] = [week(i), week(i - 30), level(+rows[i]![0].slice(0, 4))];
    const day = knownMonday(rows[i]![0]);
    if (normal && now >= SIZES.risk * before && now >= SIZES.risk * normal) out.worse.push(day);
    if (now <= before / SIZES.risk) out.better.push(day);
  }
  return out;
}

/**
 * Inflation: the yearly rate of a month against the month before. A month counts as known on the 10th of the next one,
 * because its exact day of publication is not stored.
 */
export function inflationMoves(months: Record<string, number>) {
  const out = { up: [] as string[], down: [] as string[] };
  const shift = (m: string, n: number) => {
    const x = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n;
    return `${Math.floor(x / 12)}-${String((x % 12) + 1).padStart(2, '0')}`;
  };
  const rate = (m: string) => (months[m]! / months[shift(m, -12)]! - 1) * 100;
  for (const m of Object.keys(months).sort()) {
    const x = rate(m) - rate(shift(m, -1));
    // A missing month is never estimated
    if (!isFinite(x)) continue;
    const day = shift(m, 1) + '-10';
    if (x >= SIZES.inflation - 1e-9) out.up.push(day);
    if (x <= -SIZES.inflation + 1e-9) out.down.push(day);
  }
  return out;
}

// ---------- scorecard ----------

export interface SavedItem {
  t: string;
  kind: Kind;
  dir: Direction;
  until: number;
  sure: Sure;
  /** cases behind it on that day */
  n: number;
  /** first close on or after the day of saving */
  start?: DayValue;
  /** day of the check, and the changes after 1, 5 and 20 trading days */
  end?: { d: string; x: number[] };
}
/** One saved expectation. It is never changed afterwards, only its result is added. */
export interface Saved {
  e: EventId;
  /** day of the event, and day of saving */
  d: string;
  at: string;
  list: SavedItem[];
  /** taken back by the owner on this day: still shown, but not counted */
  back?: string;
}

/** Adds what has become known since then. Returns whether something is new. */
export function follow(saved: Saved[], assets: Asset[]): boolean {
  let news = false;
  const last = SPANS.at(-1)!;
  for (const s of saved)
    for (const x of s.list) {
      const a = x.end || s.back ? undefined : assets.find((y) => y.t === x.t && y.kind === x.kind);
      if (!a || a.stop) continue;
      // Counted from the first close after saving, so that nothing is counted that was known already
      const i = position(a.rows, x.start?.[0] ?? (s.at > s.d ? s.at : s.d));
      if (i >= a.rows.length) continue;
      if (!x.start) {
        x.start = [a.rows[i]![0], round(a.rows[i]![1])];
        news = true;
      }
      if (i + last >= a.rows.length) continue;
      x.end = { d: a.rows[i + last]![0], x: SPANS.map((n) => round(change(a.rows, i, n)!)) };
      news = true;
    }
  return news;
}
/** Right or wrong, or nothing if it was unclear or is still open */
export function hit(x: SavedItem): boolean | undefined {
  if (!x.end || x.dir === 'unclear') return undefined;
  const v = x.end.x[SPANS.findIndex((n) => n === x.until)];
  return v === undefined ? undefined : x.dir === 'up' ? v > 0 : v < 0;
}
export function score(saved: Saved[], of: (s: Saved, x: SavedItem) => boolean = () => true): Score {
  const all = saved.filter((s) => !s.back).flatMap((s) => s.list.filter((x) => of(s, x)).map(hit));
  const known = all.filter((x) => x !== undefined);
  return { n: known.length, hits: known.filter(Boolean).length };
}
/** An event of the last days that is not saved yet, and no repetition of one that is */
export function isFresh(d: string, rows: DayValue[], today: string, old: string[]) {
  const at = position(rows, d);
  const after = rows.length - at - (rows[at]?.[0] === d ? 1 : 0);
  return (
    d <= today &&
    after <= LATE &&
    Date.parse(today) - Date.parse(d) <= 7 * 864e5 &&
    !old.some((x) => Math.abs(at - position(rows, x)) < APART)
  );
}

// ---------- the page ----------

export type Typed = { e: EventId; d: string; source: string; url?: string };
/** `strategy`: a meeting about the strategy of the bank, without a planned rate decision */
export type Meeting = { bank: string; d: string; source: string; url?: string; strategy?: true };
export interface WhatIfPage {
  today: string;
  /** name of the index, and the first stored day */
  index: string;
  since: string;
  events: Partial<Record<EventId, Outcome[]>>;
  studies: Partial<Record<EventId, Study[]>>;
  saved: Saved[];
  /** events that wait for a yes or no. Only where something can be saved. */
  fresh?: { e: EventId; d: string }[];
  /** how many of them were not used */
  refused: number;
  typed: Typed[];
  meetings: Meeting[];
  /** dates that were prepared and wait for the owner */
  prepared?: { seal: string; list: Meeting[] };
  /** the risk index: where it comes from, its last day and what went wrong */
  risk: { source?: Source; last?: string; error?: string };
  /** a website that is only for reading */
  reading?: Source;
}
