// Parts of a stock page that only local mode has: figures from the reports and ratings entered by hand
import { priceEarnings } from '../calc/prices';
import { outlook, STEP, type Line } from '../calc/valuation';
import { belowInflation } from '../calc/inflation';
import { INFLATION, type Assumptions, type Inflation } from '../settings';
import type { ReportRow, Stock } from '../data/types';
import type { Context } from '../state';
import { dayText, f, longDay, pc } from '../ui/format';
import { html, link, type Html } from '../ui/html';
import { belowMark, growthNote } from './inflation';
import { amount, noOpinion, opinions, type Opinion } from './widgets';

const table = (rows: ReportRow[]) =>
  html`<div class="scroll">
    <table>
      <thead>
        <tr>
          <th class="name">Figure</th>
          <th>Value</th>
          <th style="text-align:left">Period</th>
          <th style="text-align:left">Source</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(
          (r) =>
            html`<tr>
                <td class="name" style="white-space:normal;min-width:120px">${r.name}</td>
                <td>
                  ${r.value ?? '–'}${r.adjusted ? html`<br /><span class="small dim">after the split: ${r.adjusted}</span>` : ''}${r.calculated ? html`<br /><span class="small" style="color:var(--mid)">calculated, ${r.calculated}</span>` : ''}${r.pounds ? html`<br /><span class="small dim" style="display:inline-block;white-space:normal;max-width:30ch">${r.pounds}</span>` : ''}${r.reason ? html`<br /><span class="small dim">${r.reason}</span>` : ''}
                </td>
                <td style="text-align:left;white-space:normal;min-width:150px">${r.period}</td>
                <td class="small" style="text-align:left;white-space:normal;min-width:200px">
                  ${link(...r.source)}, ${r.published}
                </td>
              </tr>
              ${
                r.remark
                  ? html`<tr>
                      <td colspan="4" class="small" style="text-align:left;white-space:normal;color:var(--mid)">
                        <div style="max-width:min(70ch,68vw)">${r.name}: ${r.remark}</div>
                      </td>
                    </tr>`
                  : ''
              }`,
        )}
      </tbody>
    </table>
  </div>`;

/** Two prices are on the page, so each one says what it is */
export const priceLabel = (s: Stock) =>
  html`<p class="small" style="margin:18px 0 -6px;color:var(--gold);font-weight:700">
    Closing price of ${longDay(s.d)}, used for all calculations
  </p>`;
export const chartPlace = (t: string) =>
  html`<div class="live">
    <p style="margin:0;font-weight:700">
      <span data-help="live">Today, about 15 minutes delayed, only for viewing</span>
    </p>
    ${t === 'EGX30' ? '' : html`<p class="small dim" style="margin:4px 0 0">The official Egyptian closing price is an average price. It can differ from the last trade shown in a broker app, especially for shares that trade little.</p>`}
    <div class="tv" data-tv="${t}"></div>
  </div>`;

/** Calculated figures beside the printed ones, and the last 12 months */
export function basisNotes(s: Stock): [title: string, text: string][] {
  const { printed = {}, last12 } = s;
  const out: [string, string][] = [];
  if (printed.eps != null && s.eps != null)
    out.push([
      'P/E, calculated',
      `Earnings per share of EGP ${f(s.eps)} are calculated: after the part of the profit for employees and the board. ${
        printed.asPrinted == null
          ? `The report prints no earnings per share. Before this part, profit divided by shares gives EGP ${f(printed.eps)}`
          : `The report prints EGP ${f(printed.asPrinted, s.digits?.printed)} before this part${printed.asPrinted === printed.eps ? '' : ` (EGP ${f(printed.eps)} after the split)`}`
      }. With this figure the P/E would be ${f(priceEarnings({ p: s.p, eps: printed.eps }), 1)}.`,
    ]);
  if (printed.equity != null && printed.equityUsed != null)
    out.push([
      'Equity, calculated',
      `EGP ${f(printed.equityUsed / 1e6, 1)} million, before the profit was paid out. This figure is used in all calculations. The report prints EGP ${f(printed.equity / 1e6, 1)} million, after the payout; that figure is not used.`,
    ]);
  if (printed.grow != null && s.grow != null)
    out.push([
      'Profit growth, calculated',
      `${pc(s.grow)}, from the profit without one-off items as the company states it. The growth score uses this figure. The printed profit changed by ${pc(printed.grow)}.`,
    ]);
  if (last12)
    out.push([
      'P/E of the last 12 months, calculated',
      `${last12.eps > 0 ? f(s.p / last12.eps, 1) : 'none, because of a loss'}. Period: ${last12.period}. Earnings per share EGP ${f(last12.eps)}, ${last12.basis}. Only for information: not used for scores or the model value.${last12.note ? ' ' + last12.note : ''}`,
    ]);
  return out;
}

/** Beside P/E and dividend yield: what these two figures do not say themselves */
export function remarkBox(s: Stock) {
  const { old, oldSource, pe = [], equity = [], yield: paid } = s.remarks ?? {};
  const basis = basisNotes(s);
  return old || pe.length || equity.length || paid || basis.length
    ? html`<div class="note" data-remarks style="margin:12px 0 0">
        ${old ? html`<p style="margin:0 0 6px"><b data-help="year">${old} Newer results are listed below.</b>${oldSource ? html` Source: ${link(...oldSource)}` : ''}</p>` : ''}
        ${basis.map(([title, text]) => html`<p style="margin:0 0 6px"><b>${title}:</b> ${text}</p>`)}
        ${pe.map((x) => html`<p style="margin:0 0 6px"><b>P/E and profit:</b> ${x}</p>`)}
        ${equity.map((x) => html`<p style="margin:0 0 6px"><b>Equity:</b> ${x}</p>`)}
        ${paid ? html`<p style="margin:0"><b>Dividend yield:</b> ${paid}</p>` : ''}
      </div>`
    : '';
}

/** A signal in the middle of a sentence. The words themselves never change. */
const words = (x: Line) => `“${x.signal[0]}”`;
const rate = (x: number) => f(x * 100, 0) + '%';

/** Says beside a signal what would change it */
export function signalNotes(s: Stock, a: Assumptions): string[] {
  const o = outlook(s, a);
  const { recent, other } = s.approved ?? {};
  if (!s.approved || !o.main.v || !o.low || !o.high) return [];
  const [down, up] = s.bank
    ? ['a return on equity 2.5 points lower', 'one 2.5 points higher']
    : [`${rate(s.g - STEP)} growth`, `${rate(s.g + STEP)}`];
  return [
    ...(o.uncertain
      ? [
          o.last
            ? `Uncertain: the last full year gives ${words(o.main)}, the last 12 months give ${words(o.last)}.`
            : `Uncertain: the last full year gives ${words(o.main)}, but it is old and the last 12 months cannot be calculated.`,
        ]
      : recent
        ? ['The last full year is old. The last 12 months give the same signal.']
        : []),
    ...(o.changes
      ? [`The signal depends on the assumption: with ${down} it is ${words(o.low)}, with ${up} ${words(o.high)}.`]
      : []),
    ...(o.otherChanges && other ? [`With ${other.name} as the starting figure it would be ${words(o.second!)}.`] : []),
  ];
}

/** The value of the last 12 months contains the part for employees and the board, the yearly one does not */
export const recentBasis = (s: Stock) =>
  s.approved?.recent?.b != null && s.printed?.eps != null && s.eps != null
    ? `the value from the last 12 months uses earnings before the part of the profit for employees and the board. The yearly model value is after this part, which was EGP ${f(s.printed.eps - s.eps)} a share in the last full year. After this part, the value from the last 12 months would be lower.`
    : '';

/** Model value with everything that belongs beside it */
export function valuePanel(s: Stock, a: Assumptions, inflation: Inflation = INFLATION) {
  const o = outlook(s, a);
  const { approved } = s;
  if (!approved || !o.main.v || !o.low || !o.high) return '';
  const label = (d: number) =>
    s.bank
      ? `Return on equity ${d ? (d > 0 ? '2.5 points higher' : '2.5 points lower') : `as in the last full year, ${f(s.roe, 1)}%`}`
      : html`Growth ${rate(s.g + d)},
        ${d ? (d > 0 ? 'higher' : 'lower') : s.sender ? 'as entered' : 'approved'}${belowMark((s.g + d) * 100, inflation)}`;
  const row = (name: string | Html, x: Line, main = false) =>
    html`<tr>
      <td class="name" style="white-space:normal">${name}</td>
      <td style="white-space:normal">
        <span ${main ? html`style="color:var(--gold);font-weight:700"` : ''}>${f(x.v)}</span><br /><span
          class="small dim"
          >${x.signal[0]}</span
        >
      </td>
    </tr>`;
  return html`<section class="panel" data-values style="margin:18px 0">
    <h3 data-help="value" style="margin-top:0">Model value and what changes it</h3>
    ${
      approved.recent
        ? html`<p style="color:var(--mid)">
              <b>Warning: the starting year is old.</b>
              ${o.uncertain ? 'Do not rely on this model value or on one signal.' : ''}
              ${approved.recent.b != null ? `The starting year earned EGP ${f(s.printed?.eps ?? s.eps)} a share, the last 12 months EGP ${f(approved.recent.b)}, both ${approved.recent.basis}. The value from the last 12 months is only for information.` : ''}
            </p>
            ${o.last && recentBasis(s) ? html`<p style="color:var(--mid)"><b>Not on the same basis:</b> ${recentBasis(s)}</p>` : ''}`
        : ''
    }
    <div class="scroll">
      <table>
        <thead>
          <tr>
            <th class="name">Assumption</th>
            <th style="white-space:normal">Model value, EGP, and what my limits say</th>
          </tr>
        </thead>
        <tbody>
          ${row(label(-STEP), o.low)}${row(label(0), o.main, true)}${row(label(STEP), o.high)}
          ${approved.other && o.second ? row(`Other starting figure: ${approved.other.name}, EGP ${f(approved.other.b, approved.other.digits)}`, o.second) : ''}
          ${o.last ? row(`Only for information: earnings of the last 12 months (${approved.recent!.period}), EGP ${f(approved.recent!.b)}, ${approved.recent!.basis}`, o.last) : ''}
        </tbody>
      </table>
    </div>
    <p class="small">${s.basis}</p>
    ${s.bank ? html`<p class="small"><b>The growth rate of ${rate(s.g)} is not used in the formula for banks.</b> Lower and higher values come from the return on equity.</p>` : ''}
    <p class="small dim">
      Growth rate ${s.sender ? 'entered' : 'approved'} by you on ${dayText(approved.day)}:
      ${rate(s.g)}${belowInflation(s.g * 100, inflation.rate) ? ', below inflation' : ''}. ${approved.reason}
    </p>
    ${growthNote(inflation)}
    ${approved.budget ? html`<p class="small" style="color:var(--mid)"><b>Risk, lower budget:</b> ${approved.budget.text} Source: ${link(...approved.budget.source)}.</p>` : ''}
    <p class="small dim" style="margin-bottom:0"><b>Main risk:</b> ${s.risk}</p>
  </section>`;
}

export const reportPanel = ({ rows, newer, notes }: NonNullable<Stock['report']>, sender = false) =>
  html`<section class="panel" style="margin:18px 0">
    <h3 style="margin-top:0">Figures from the company’s reports</h3>
    <p class="small dim">
      The calculations use the last full year. <a href="#figures">${sender ? 'Company figures' : 'Check figures'}</a>
    </p>
    ${
      notes?.length
        ? html`<ul class="small" data-notes>
            ${notes.map((n) => html`<li>${n.text}${n.source ? html` ${link(...n.source)}.` : ''}</li>`)}
          </ul>`
        : ''
    }${table(rows)}${
      newer.length
        ? html`<details>
            <summary>Newer results, only for information</summary>
            ${table(newer)}
          </details>`
        : ''
    }
  </section>`;

/** Marks that belong beside an opinion */
export const marks = (r: Opinion) => [
  ...(r.old ? ['Old: more than 3 months'] : []),
  ...(r.before ? [`Before ${r.before}`] : []),
];

export function ratingPanel(c: Context, t: string, s: Stock) {
  const all = opinions(c, t);
  const { waiting = 0, searched } = s.analysts ?? {};
  return html`<section class="panel" data-opinions style="margin:18px 0">
    <h3 data-help="opinions" style="margin-top:0">Opinions of analysts, not facts</h3>
    <p class="small dim">They never change the model value, the scores or my signal.</p>
    ${!all.length || waiting ? html`<p class="dim">${noOpinion(s)}</p>` : ''}${all.map(
      (r) =>
        html`<div class="rated">
          <p style="font-weight:700;margin:0 0 4px">
            ${r.house}:
            ${r.rating}${marks(r).map((m) => html` <span class="small" style="color:var(--mid)">${m}.</span>`)}
          </p>
          <p class="small" style="margin:0 0 4px">
            ${r.target == null ? 'No price target.' : `${r.kind ?? 'Price target'}: ${amount(r.target, r.to, r.currency)}${r.split ? `, adjusted for the split (published as ${amount(r.printed, r.printedTo, r.currency)})` : ''}${r.before ? `. Published for the number of shares before ${r.before}, not adjusted` : (r.currency ?? 'EGP') === 'EGP' && r.to == null ? `, ${pc((r.target / s.p - 1) * 100)} against the price shown` : ''}.`}
          </p>
          <p class="small dim" style="margin:0 0 6px">
            ${dayText(r.date)}.
            ${link(r.saw === 'original' ? 'Original report' : r.saw ? 'News article about the report' : 'Link', r.link)}${r.saw === 'article' ? ', the original was not seen' : ''}${r.own == null ? '' : ', entered by you'}.
            ${r.note ?? ''}
          </p>
          ${r.own == null ? '' : html`<button data-unrate="${t}" data-i="${r.own}" aria-label="Remove rating by ${r.house}">Remove rating</button>`}
        </div>`,
    )}
    ${all.length && !waiting && searched ? html`<p class="small dim">Last search: ${dayText(searched)}.</p>` : ''}
    <details>
      <summary>Enter a published rating</summary>
      <form class="rate own-form" data-t="${t}" novalidate>
        <p class="small dim">Only what an analyst has published. Nothing is estimated.</p>
        <label>Rating, for example Buy or Hold<input name="rating" maxlength="40" autocomplete="off" /></label>
        <label>Price target in EGP (optional)<input name="target" type="number" step="any" min="0" /></label>
        <label>Published by<input name="source" maxlength="80" autocomplete="off" /></label>
        <label>Date<input name="date" type="date" /></label>
        <label>Link<input name="link" type="url" placeholder="https://" autocomplete="off" /></label>
        <p role="status" style="color:var(--low);margin:10px 0"></p>
        <button class="go">Save rating</button>
      </form>
    </details>
  </section>`;
}
