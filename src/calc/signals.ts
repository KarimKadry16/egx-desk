// Test signals from fixed rules, only on the owner's own Mac. They are not proven, and no rule here changes by itself.
// Every condition is either met, not met, or cannot be decided because something is missing.
import type { DayValue, Stock } from '../data/types.ts';
import type { Assumptions, OwnCycle } from '../settings.ts';
import {
  debt,
  dividends,
  parts,
  profit,
  reserve,
  signalOf,
  SIGNALS,
  worse,
  type Found,
  type Mine,
} from './cycle-own.ts';
import { notes, type Diary } from './diary.ts';
import { LARGE_SHARE } from './planner.ts';
import { APART, type Sure } from './what-if.ts';
import type { Direction, EventId } from './what-if-events.ts';

/** The signal counts for the close of this trading day after the event */
export const AFTER = 3;
/** After how many trading days a signal is checked */
export const CHECKED = 20;
/** The review needs so many finished checks from so many companies, and not before this day */
export const REVIEW = { checks: 20, companies: 5, day: '2027-06-30' };

export type SignalKind = 'buy' | 'sell' | 'hold';
export interface Condition {
  id: 'price' | 'profit' | 'debt' | 'event' | 'size' | 'cash' | 'worse' | 'reason' | 'dear' | 'hurts';
  /** missing: cannot be decided */
  ok?: boolean;
  /** the figures behind it, or what is missing */
  text: string;
  /** met, but to be looked at: the event is "unclear" */
  mark?: true;
}
/** The expectation about this share, as it was saved when the event was confirmed */
export type Expected = { dir: Direction; sure: Sure };
export interface Input {
  t: string;
  s?: Stock;
  /** every company the owner has shares of, with its value */
  owned: Mine[];
  assume: Assumptions;
  /** highest debt to equity, from "Compare my stocks" */
  debt: number;
  reserve: OwnCycle;
  /** EGP the owner would buy for */
  amount?: number;
  event?: Expected;
  /** the newest own reason for selling, and whether the owner says that it has happened */
  sell: { known: boolean; happened: boolean };
}

/** The answer about one company, and what is missing */
const only = (x: Found) => (x.gaps[0] ? undefined : x.yes.length > 0);
const gap = (x: Found) => x.gaps[0]?.why ?? '';
const percent = (x: number) => `${x.toFixed(1)}%`;

function price({ s, assume }: Input): { at?: string; text: string } {
  if (!s) return { text: 'no price is loaded yet' };
  if (s.missing) return { text: s.short ?? 'its company figures cannot be used yet' };
  const x = signalOf(s, assume);
  return SIGNALS.includes(x) ? { at: x, text: x.toLowerCase() } : { text: x };
}
function result({ t, s }: Input) {
  const list = [{ t, ...(s ? { s } : {}) }];
  const [less, more] = [worse(list), profit(list)];
  const r = s?.missing ? s.inside?.result : s?.result;
  return { known: !!r && !less.gaps.length, less: less.yes.length > 0, loss: !!r && r.now <= 0, r, why: gap(more) };
}
function money(x: Input): Condition {
  const list = [{ t: x.t, ...(x.s ? { s: x.s } : {}) }];
  const loans = debt(list, x.debt);
  const paid = dividends(list);
  const bank = !!x.s?.bank;
  const no: string[] = [];
  const open: string[] = [];
  const yes: string[] = [];
  if (bank) yes.push('debt is left out, because this is a bank');
  else if (only(loans) === undefined) open.push(gap(loans));
  else if (only(loans)) no.push(`debt is more than ${x.debt} times equity`);
  else yes.push(`debt is at most ${x.debt} times equity`);
  if (paid.none.length) yes.push('no dividend is paid');
  else if (only(paid) === undefined) open.push(gap(paid));
  else if (only(paid)) no.push(`the dividend is ${paid.yes[0]!.text}`);
  else yes.push('the dividend is covered');
  const text = [...no, ...open, ...yes].join('; ');
  return { id: 'debt', text, ...(no.length ? { ok: false } : open.length ? {} : { ok: true }) };
}
function size({ t, s, owned, amount, reserve }: Input): Condition {
  const id = 'size';
  if (!amount) return { id, text: 'enter the amount you would buy for' };
  if (!s?.p) return { id, text: 'no price is loaded yet' };
  const none = owned.filter((x) => !x.value).map((x) => x.t);
  if (none.length) return { id, text: `no price is loaded for ${none.join(', ')}` };
  const has = owned.some((x) => x.t === t);
  const after = [
    ...owned.map((x) => (x.t === t ? { ...x, value: x.value! + amount } : x)),
    ...(has ? [] : [{ t, s, value: amount }]),
  ];
  const company = parts(after, { company: LARGE_SHARE }).find((x) => x.name === t)!.share;
  const sector = parts(after, { sector: reserve.sector }).find((x) => x.name === s.sec)!.share;
  return {
    id,
    ok: company < LARGE_SHARE && sector < reserve.sector,
    text: `after buying: company ${percent(company)}, sector ${percent(sector)}`,
  };
}
function cash({ reserve: own }: Input): Condition {
  const x = reserve(own);
  if (x.full === undefined) return { id: 'cash', text: `not entered yet: ${x.missing.join(', ')}` };
  return { id: 'cash', ok: x.full, text: `${x.last!.toFixed(1)} of ${own.months} months` };
}

const WORDS: Record<Direction, string> = { up: 'expected up', down: 'expected down', unclear: 'the effect is unclear' };
export interface Judged {
  /** missing without an event */
  kind?: SignalKind;
  buy: Condition[];
  sell: Condition[];
  /** % of all shares, if it is more than the limit. A warning of its own, no signal. */
  large?: number;
}
export function judge(x: Input): Judged {
  const { event } = x;
  const at = price(x);
  const r = result(x);
  const lower = at.at && { ok: at.at === SIGNALS[0] };
  const upper = at.at && { ok: at.at === SIGNALS[1] };
  const compared = r.r
    ? `${r.r.period}: ${r.loss ? 'a loss' : r.less ? 'lower than one year before' : 'not lower than one year before'}`
    : r.why;
  const none = 'no confirmed event';
  const buy: Condition[] = [
    { id: 'price', text: at.text, ...lower },
    { id: 'profit', text: compared, ...(r.known ? { ok: !r.less && !r.loss } : {}) },
    money(x),
    {
      ...{ id: 'event', text: event ? WORDS[event.dir] : none },
      ...(event ? { ok: event.dir !== 'down' } : {}),
      ...(event?.dir === 'unclear' ? { mark: true as const } : {}),
    },
    size(x),
    cash(x),
  ];
  const sell: Condition[] = [
    { id: 'worse', text: compared, ...(r.known ? { ok: r.less || r.loss } : {}) },
    {
      id: 'reason',
      text: !x.sell.known
        ? 'no reason for selling is written in the diary'
        : x.sell.happened
          ? 'you said yes'
          : 'you did not say so',
      ...(x.sell.known ? { ok: x.sell.happened } : {}),
    },
    { id: 'dear', text: at.text, ...upper },
    {
      id: 'hurts',
      text: event ? `${WORDS[event.dir]}, ${event.sure}` : none,
      ...(event ? { ok: event.dir === 'down' && event.sure !== 'low' } : {}),
    },
  ];
  const met = sell.filter((c) => c.ok).map((c) => c.id);
  const kind: SignalKind =
    met.length >= 2 && (met.includes('worse') || met.includes('reason'))
      ? 'sell'
      : buy.every((c) => c.ok)
        ? 'buy'
        : 'hold';
  const large = parts(x.owned, { company: LARGE_SHARE }).find((p) => p.name === x.t && p.much)?.share;
  return { ...(event ? { kind } : {}), buy, sell, ...(large ? { large } : {}) };
}

// ---------- saved signals ----------

/** private/local/signals.json */
export interface SignalFile {
  /** EGP the owner would buy for */
  amount?: number;
  /** the own reason for selling has happened: day of the answer, and the note it belongs to */
  happened: Record<string, { d: string; note: string }>;
  saved: Signal[];
}
export interface Signal {
  t: string;
  e: EventId;
  /** day of the event, and of the close the signal belongs to, with its price */
  d: string;
  at: string;
  p: number;
  kind: SignalKind;
  buy: Condition[];
  sell: Condition[];
  /** % for each trade, as it was then */
  fee: number;
  /** another signal of this share within 20 trading days counts already */
  again?: true;
  /** after 20 trading days, %: following the signal after fees, and simply holding */
  end?: { d: string; net: number; hold: number };
}
const marks = (x: { d: string; sell: string }) => `${x.d} ${x.sell}`;
/** The newest note decides. A tick that belongs to an older note does not count any more. */
export function ownReason(diary: Diary, happened: SignalFile['happened'], t: string) {
  const last = notes(diary, t)[0];
  const known = !!last?.sell.trim();
  const note = known ? marks(last!) : '';
  return { known, note, text: known ? last!.sell : '', happened: known && happened[t]?.note === note };
}

const place = (rows: DayValue[], day: string) => rows.findIndex((r) => r[0] >= day);
/**
 * Whether the signal for an event can be saved now: -1 too early, 0 now, 1 too late. Only the newest close counts,
 * because the other conditions are those of today.
 */
export function due(rows: DayValue[], event: string): -1 | 0 | 1 {
  const i = place(rows, event);
  // The first stored day says nothing about what was before
  if (i < 1) return i < 0 ? -1 : 1;
  const late = rows.length - 1 - (i + AFTER);
  return late < 0 ? -1 : late > AFTER ? 1 : 0;
}
/** A signal to buy or sell of the same share less than 20 trading days before */
export const counted = (saved: Signal[], t: string, at: string, rows: DayValue[]) =>
  saved.some((x) => x.t === t && x.kind !== 'hold' && !x.again && place(rows, at) - place(rows, x.at) < APART);

const change = (a: number, b: number) => (b / a - 1) * 100;
const round = (x: number) => Math.round(x * 1e4) / 1e4;
/** Adds finished results: trade at the next close, 20 trading days, a fee for each of the two trades */
export function finish(saved: Signal[], rowsOf: (t: string) => DayValue[] | undefined): boolean {
  let changed = false;
  for (const x of saved) {
    if (x.end || x.kind === 'hold') continue;
    const rows = rowsOf(x.t);
    const from = rows ? rows.findIndex((r) => r[0] > x.at) : -1;
    const to = from + CHECKED;
    if (!rows || from < 0 || to >= rows.length) continue;
    const k = x.fee / 100;
    const [a, b] = [rows[from]![1], rows[to]![1]];
    // Buying is compared with holding the same share at any time: all periods of 20 trading days up to that day
    const all = rows.slice(0, to + 1 - CHECKED).map((r, i) => change(r[1], rows[i + CHECKED]![1]));
    const usual = all.reduce((p, q) => p + q, 0) / all.length;
    x.end = {
      d: rows[to]![0],
      net: round(x.kind === 'buy' ? change(a * (1 + k), b * (1 - k)) : change(1 + k, 1 - k)),
      hold: round(x.kind === 'buy' ? usual : change(a, b)),
    };
    changed = true;
  }
  return changed;
}

export interface Tally {
  n: number;
  better: number;
  net: number;
  hold: number;
}
/** Finished checks that count. `back`: events that were taken back. */
export function tally(saved: Signal[], kind: SignalKind, back: (x: Signal) => boolean): Tally {
  const all = saved.filter((x) => x.kind === kind && x.end && !x.again && !back(x)).map((x) => x.end!);
  const mean = (k: 'net' | 'hold') => (all.length ? all.reduce((a, x) => a + x[k], 0) / all.length : 0);
  return { n: all.length, better: all.filter((x) => x.net > x.hold).length, net: mean('net'), hold: mean('hold') };
}
/** When the owner looks at the rules again: on the day, or after enough checks, whichever is later */
export function review(saved: Signal[], today: string, back: (x: Signal) => boolean) {
  const all = saved.filter((x) => x.kind !== 'hold' && x.end && !x.again && !back(x));
  const from = new Set(all.map((x) => x.t)).size;
  return { n: all.length, from, due: today >= REVIEW.day && all.length >= REVIEW.checks && from >= REVIEW.companies };
}

// ---------- the page ----------

export interface SignalCard extends Judged {
  t: string;
  n: string;
  /** the own reason for selling, in the owner's words */
  reason: { known: boolean; text: string; happened: boolean };
  /** the newest saved signal of the last 20 trading days. Its conditions are shown instead of those of today. */
  saved?: Signal;
  /** an event whose signal comes later */
  waits?: { e: EventId; d: string };
}
export interface SignalsPage {
  amount?: number;
  /** result of the test with past prices: a private file, never a part of the program */
  past: string[];
  cards: SignalCard[];
  saved: (Signal & { back?: true })[];
  buy: Tally;
  sell: Tally;
  review: { n: number; from: number; due: boolean };
}
