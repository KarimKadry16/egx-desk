// Small pieces that several tabs use
import { kind } from '../calc/groups';
import { badDividend } from '../calc/planner';
import { above } from '../calc/scores';
import { splitFactor } from '../calc/prices';
import { isOld } from '../calc/ratings';
import type { Analyst, Source, Stock } from '../data/types';
import type { Context, State } from '../state';
import { dayText, f } from '../ui/format';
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
/** `full`: another name for the third one, where there is no full article */
export const readButtons = (state: State, full?: string) =>
  READS.map(
    ([k, l]) =>
      html`<button data-read="${k}" aria-pressed="${state.read === k}">${k === 'full' && full ? full : l}</button>`,
  );
/** Reading length on small screens; on wide screens it is in the menu */
export const readChoice = (state: State, full?: string) =>
  html`<div class="seg" aria-label="Reading length">${readButtons(state, full)}</div>`;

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

/**
 * Published opinions, newest first: confirmed by the owner after a search, or entered by hand.
 * Targets from before a confirmed split are adjusted. Nothing here is used in a calculation.
 */
export function opinions({ state }: Context, t: string) {
  const s = state.get(t);
  const today = new Date().toLocaleDateString('sv');
  const change = s?.analysts?.change;
  const own = (state.ratings[t] ?? []).map((r, i) => ({
    ...{ house: r.source, rating: r.rating, kind: 'Price target', date: r.date, link: r.link, own: i as number | null },
    ...(r.target == null ? {} : { target: r.target, currency: 'EGP' }),
  }));
  const found = (s?.analysts?.list ?? []).map((r) => ({ ...r, own: null as number | null }));
  return [...found, ...own]
    .map((r: Omit<Analyst, 'saw' | 'kind'> & { saw?: string; kind?: string; own: number | null }) => {
      const day = r.basis ?? r.date;
      const k = splitFactor(day, s?.splits ?? []);
      const shown = (x?: number) => (x == null ? null : x / k);
      return {
        ...{ ...r, target: shown(r.target), to: shown(r.to), printed: r.target, printedTo: r.to, split: k !== 1 },
        old: isOld(r.date, today),
        before: change && day < change.date ? change.name : '',
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}
export type Opinion = ReturnType<typeof opinions>[number];

/** Why there is no opinion */
export function noOpinion(s: Stock | undefined) {
  const { searched, waiting = 0, refused } = s?.analysts ?? {};
  if (waiting)
    return html`${waiting} ${waiting === 1 ? 'opinion waits' : 'opinions wait'} for your check on the page
      <a href="#figures">Check figures</a>. ${searched ? `Searched on ${dayText(searched)}.` : ''}`;
  if (searched && refused) return html`No opinion that you have confirmed, searched on ${dayText(searched)}.`;
  return searched ? html`No analyst coverage found, searched on ${dayText(searched)}.` : html`Not searched yet.`;
}
export const amount = (a: number | null | undefined, to: number | null | undefined, currency = 'EGP') =>
  a == null ? '–' : `${currency} ${f(a)}${to == null ? '' : ` to ${f(to)}`}`;

/** Pages that need company figures say why they are empty */
export const emptyPage = (title: string, reason: string) =>
  html`<div class="top"><h1>${title}</h1></div>
    <section class="panel"><p style="margin:0">– ${reason}</p></section>`;

export const percent = (x: number | null | undefined, n = 1) => (x == null ? '–' : f(x, n) + '%');
export const dividendWarning = (s: Stock | undefined) =>
  s && badDividend(s) ? ` Dividend above ${above(s.dps!, s.eps ?? 0) ? 'earnings' : 'free cash flow'}.` : '';
