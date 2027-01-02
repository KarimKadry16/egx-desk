// The investment diary: why a share was bought, and what would be a reason to sell. Older notes are never changed.
import type { Stock } from '../data/types';
import type { Assumptions } from '../settings';
import { signalOf, SIGNALS, worse } from './cycle-own.ts';
import { goodDay } from './days.ts';

export interface DiaryNote {
  /** "2026-12-24" */
  d: string;
  /** why I bought it */
  why: string;
  /** what would make me sell */
  sell: string;
}
export type Diary = Record<string, DiaryNote[]>;
export const MAX = 1000;

const note = (x: unknown): x is DiaryNote =>
  !!x && ['d', 'why', 'sell'].every((k) => typeof (x as Record<string, unknown>)[k] === 'string');
/** Newest first. Damaged entries are left out, and a later note of the same day comes first. */
export const notes = (diary: Diary, t: string): (DiaryNote & { i: number })[] =>
  (Array.isArray(diary[t]) ? diary[t] : [])
    .map((x, i) => ({ ...x, i }))
    .filter(note)
    .sort((a, b) => b.d.localeCompare(a.d) || b.i - a.i);

/** Adds a note. Returns what is wrong, or nothing. */
export function addNote(diary: Diary, t: string, x: DiaryNote, today: string): string {
  const next = { d: x.d, why: x.why.trim(), sell: x.sell.trim() };
  if (!/^[A-Z0-9]{2,8}$/.test(t)) return 'Choose a company.';
  if (!goodDay(next.d, today)) return 'The date is not complete or in the future.';
  if (!next.why && !next.sell) return 'Write at least one of the two texts.';
  if (next.why.length > MAX || next.sell.length > MAX) return `A text can have at most ${MAX} letters.`;
  const last = notes(diary, t)[0];
  if (last && last.why === next.why && last.sell === next.sell) return 'This is the same text as in your newest note.';
  diary[t] = [...(Array.isArray(diary[t]) ? diary[t] : []), next];
  return '';
}
export function removeNote(diary: Diary, t: string, i: number) {
  const left = (diary[t] ?? []).filter((_, k) => k !== i);
  if (left.length) diary[t] = left;
  else delete diary[t];
}

/**
 * When the own reason is shown beside the company: the price is at or below the own lower limit, or the newest checked
 * profit is smaller than one year before, or a loss. `gaps`: what cannot be looked at, and why.
 */
export function reminder(t: string, s: Stock | undefined, a: Assumptions) {
  const why: string[] = [];
  const gaps: string[] = [];
  if (!s) return { why, gaps: ['no price is loaded yet'] };
  const signal = s.missing ? (s.short ?? 'its company figures cannot be used yet') : signalOf(s, a);
  if (signal === SIGNALS[0]) why.push('The price is at or below my lower limit.');
  else if (!SIGNALS.includes(signal)) gaps.push(`the lower limit (${signal})`);
  const profit = worse([{ t, s }]);
  const result = s.missing ? s.inside?.result : s.result;
  if (profit.yes.length) why.push(`The profit is lower than one year before (${profit.yes[0]!.text}).`);
  else if (result && result.now < 0) why.push(`The company made a loss (${result.period}).`);
  else if (profit.gaps.length) gaps.push(`the profit (${profit.gaps[0]!.why})`);
  return { why, gaps };
}
