// Local mode: what the reader must know about each company, the same on every page that compares companies
import { badDividend } from '../calc/planner';
import { thin } from '../calc/prices';
import { outlook } from '../calc/valuation';
import type { Company, Stock } from '../data/types';
import type { Assumptions } from '../settings';
import type { Context } from '../state';
import { dayText, f, longDay } from '../ui/format';
import { html, link, type Html } from '../ui/html';
import { signalNotes } from './own';
import { dividendWarning } from './widgets';

type Note = { label: string; text: Html | string };
export const isUncertain = (s: Stock | undefined, a: Assumptions) => !!s?.approved && outlook(s, a).uncertain;

export function companyNotes(s: Stock, a: Assumptions): Note[] {
  if (s.missing)
    return [
      {
        label: s.missing.startsWith('Not reliable') ? 'Not reliable yet' : 'Figures missing',
        text: s.missing.replace(/^Not reliable yet: /, ''),
      },
    ];
  const old = s.remarks?.old;
  const uncertain = isUncertain(s, a);
  const how = thin(s.turnover);
  const { last12, audit, approved } = s;
  return [
    ...(uncertain || old
      ? [
          {
            label: uncertain ? 'Uncertain' : 'Old figures',
            // The label already says "Uncertain" or "Old figures"
            text: [
              uncertain ? old : old?.replace(/^Old figures: /, ''),
              uncertain ? signalNotes(s, a)[0]?.replace(/^Uncertain: t/, 'T') : '',
              last12
                ? `Last 12 months (${last12.period}): earnings EGP ${f(last12.eps)} a share${last12.eps > 0 ? `, P/E ${f(s.p / last12.eps, 1)}` : ''}, ${last12.basis}.`
                : '',
            ]
              .filter(Boolean)
              .join(' '),
          },
        ]
      : []),
    ...(how
      ? [
          {
            label: `Traded ${how}`,
            text: `Typically EGP ${f(s.turnover! / 1e6, 1)} million a day over the last 20 trading days. It can be hard to buy or sell at the price shown.`,
          },
        ]
      : []),
    ...(audit
      ? [
          {
            label: audit.settled ? 'Earlier reservation, corrected' : 'Auditor’s reservation',
            text: html`${audit.text} Source: ${link(...audit.source)}.`,
          },
        ]
      : []),
    ...(approved?.budget
      ? [
          {
            label: 'Lower budget',
            text: html`${approved.budget.text} Growth, yield and P/E on this page do not contain this. Source:
            ${link(...approved.budget.source)}.`,
          },
        ]
      : []),
    ...(s.src === 'Mixed' ? [{ label: 'Dividend source: mixed', text: s.why }] : []),
    ...(badDividend(s) ? [{ label: dividendWarning(s).trim().replace(/\.$/, ''), text: s.why }] : []),
    ...(s.wait ? [{ label: s.sender ? 'No growth rate entered' : 'No approved growth rate', text: s.wait }] : []),
  ];
}

/** "Size EGP 12.0 billion (shares of 30 September 2026, calculated from the capital)" */
export const sizeText = (c: Company, s: Stock | undefined) =>
  c.m == null
    ? ''
    : `Size EGP ${f(c.m, 1)} billion${s?.count ? ` (shares of ${dayText(s.count.day)}${s.count.calculated ? ', calculated from the capital' : ''})` : ''}`;

export const labels = (s: Stock | undefined, a: Assumptions) =>
  s
    ? companyNotes(s, a).map(
        (n) => html`<br /><span class="small" style="color:var(--mid);white-space:normal">${n.label}</span>`,
      )
    : '';

/** Closing prices of one day, or of several, which is then said */
export function priceDays(c: Context, only: (t: string) => boolean = () => true) {
  const days = new Map<string, string[]>();
  for (const t of c.state.watch) {
    const s = c.state.get(t);
    const day = s?.d.split(',')[0];
    if (day && only(t)) days.set(day, [...(days.get(day) ?? []), t]);
  }
  const list = [...days].sort((a, b) => b[1].length - a[1].length);
  if (list.length < 2) return list[0] ? `Closing prices of ${longDay(list[0][0])}.` : '';
  return `Closing prices of different days: ${list.map(([day, t]) => `${longDay(day)} (${t.join(', ')})`).join('; ')}.`;
}

/** The full text for every label, with the main risk */
export function notesSection(c: Context) {
  const list = c.state.watch.flatMap((t) => {
    const s = c.state.get(t);
    return s ? [{ t, s, notes: companyNotes(s, c.state.assume) }] : [];
  });
  return html`<section class="sec" data-notes>
    <h2>What to know about each company</h2>
    ${list.map(
      ({ t, s, notes }) =>
        html`<div class="art" style="padding:14px 0" data-note="${t}">
          <b><a href="#s-${t}">${t}</a>, ${s.n}</b>
          ${notes.map(
            (n) =>
              html`<p class="small" style="margin:4px 0 0"><b style="color:var(--mid)">${n.label}:</b> ${n.text}</p>`,
          )}
          ${s.missing || s.risk === '–' ? '' : html`<p class="small" style="margin:4px 0 0"><b>Main risk:</b> ${s.risk}</p>`}
        </div>`,
    )}
    ${c.data.META.sender ? html`<p class="small dim">Company figures come from a file. They were checked by the sender, not by you.</p>` : ''}
  </section>`;
}
