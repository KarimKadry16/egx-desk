// Small pieces that several tabs use
import { kind } from '../calc/groups';
import { badDividend } from '../calc/planner';
import { above } from '../calc/scores';
import { splitFactor } from '../calc/prices';
import { isOld } from '../calc/ratings';
import type { Source, Stock } from '../data/types';
import type { Context, State } from '../state';
import { f } from '../ui/format';
import { html, joinHtml, link } from '../ui/html';

export const tone = (x: number | null) =>
  x == null ? 'var(--dim)' : x >= 70 ? 'var(--good)' : x >= 40 ? 'var(--mid)' : 'var(--low)';
export const scoreCell = (x: number | null) => html`<td class="sc" style="color:${tone(x)}">${x ?? '–'}</td>`;

/** Slider units: only P/E and debt to equity have no percent sign */
export const unit = (k: string) => (k === 'pe' || k === 'de' ? '' : '%');
/** `group` is the setting it belongs to: a valuation, th group lines, fl find stocks */
export const slide = (k: string, l: string, min: number, max: number, group: 'a' | 'th' | 'fl', v: number) =>
  html`<label
    >${l}: <b class="num" style="color:var(--ink)">${v}${unit(k)}</b
    ><input type="range" min="${min}" max="${max}" step="${k === 'de' ? 0.1 : 1}" value="${v}" data-${group}="${k}"
  /></label>`;

const READS = [
  ['30', '30 seconds'],
  ['3', '3 minutes'],
  ['full', 'Full article'],
] as const;
export const readButtons = (state: State) =>
  READS.map(([k, l]) => html`<button data-read="${k}" aria-pressed="${state.read === k}">${l}</button>`);
/** Reading length on small screens; on wide screens it is in the menu */
export const readChoice = (state: State) =>
  html`<div class="seg" aria-label="Reading length">${readButtons(state)}</div>`;

export const sources = (l: Source[]) =>
  html`<p class="small dim">
    Sources:
    ${joinHtml(
      l.map(([name, url]) => link(name, url)),
      ', ',
    )}
  </p>`;

export const kindOf = ({ data, state }: Context, t: string) =>
  kind(
    data.ALL.find((c) => c.t === t),
    state.type,
  );
export function kindText(c: Context, t: string) {
  const k = kindOf(c, t);
  if (!k) return '–';
  return k.lean ? 'leans ' + k.k.toLowerCase() : k.k === 'Both' ? 'Growth and income' : k.k;
}

/** Ratings the owner entered, newest first. Targets from before a confirmed split are adjusted. */
export const ownRatings = ({ state }: Context, t: string) =>
  (state.ratings[t] ?? []).map((r) => {
    const k = splitFactor(r.date, state.get(t)?.splits ?? []);
    return {
      ...r,
      ...{ now: r.target == null ? null : r.target / k, split: k !== 1 },
      old: isOld(r.date, new Date().toLocaleDateString('sv')),
    };
  });
export const NO_COVERAGE = 'No analyst coverage found';

/** Pages that need company figures say why they are empty */
export const emptyPage = (title: string, reason: string) =>
  html`<div class="top"><h1>${title}</h1></div>
    <section class="panel"><p style="margin:0">– ${reason}</p></section>`;

export const percent = (x: number | null | undefined, n = 1) => (x == null ? '–' : f(x, n) + '%');
export const dividendWarning = (s: Stock | undefined) =>
  s && badDividend(s) ? ` Dividend above ${above(s.dps!, s.eps ?? 0) ? 'earnings' : 'free cash flow'}.` : '';
