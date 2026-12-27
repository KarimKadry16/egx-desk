// Parts of a stock page that only local mode has: figures from the reports and ratings entered by hand
import { priceEarnings } from '../calc/prices';
import type { ReportRow, Stock } from '../data/types';
import type { Context } from '../state';
import { dayText, f, longDay, pc } from '../ui/format';
import { html, link } from '../ui/html';
import { NO_COVERAGE, ownRatings } from './widgets';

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
                  ${r.value ?? '–'}${r.adjusted ? html`<br /><span class="small dim">after the split: ${r.adjusted}</span>` : ''}${r.calculated ? html`<br /><span class="small" style="color:var(--mid)">calculated, ${r.calculated}</span>` : ''}${r.reason ? html`<br /><span class="small dim">${r.reason}</span>` : ''}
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
    <p style="margin:0;font-weight:700">TradingView: today, about 15 minutes delayed, only for viewing</p>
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
          : `The report prints EGP ${f(printed.asPrinted)} before this part${printed.asPrinted === printed.eps ? '' : ` (EGP ${f(printed.eps)} after the split)`}`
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
  const { old, pe = [], equity = [], yield: paid } = s.remarks ?? {};
  const basis = basisNotes(s);
  return old || pe.length || equity.length || paid || basis.length
    ? html`<div class="note" data-remarks style="margin:12px 0 0">
        ${old ? html`<p style="margin:0 0 6px"><b>${old}</b></p>` : ''}
        ${basis.map(([title, text]) => html`<p style="margin:0 0 6px"><b>${title}:</b> ${text}</p>`)}
        ${pe.map((x) => html`<p style="margin:0 0 6px"><b>P/E and profit:</b> ${x}</p>`)}
        ${equity.map((x) => html`<p style="margin:0 0 6px"><b>Equity:</b> ${x}</p>`)}
        ${paid ? html`<p style="margin:0"><b>Dividend yield:</b> ${paid}</p>` : ''}
      </div>`
    : '';
}

export const reportPanel = ({ rows, newer }: NonNullable<Stock['report']>) =>
  html`<section class="panel" style="margin:18px 0">
    <h3 style="margin-top:0">Figures from the company’s reports</h3>
    <p class="small dim">The calculations use the last full year. <a href="#figures">Check figures</a></p>
    ${table(rows)}${
      newer.length
        ? html`<details>
            <summary>Newer results, only for information</summary>
            ${table(newer)}
          </details>`
        : ''
    }
  </section>`;

export function ratingPanel(c: Context, t: string, s: Stock) {
  const all = ownRatings(c, t);
  return html`${all.length ? '' : html`<p class="dim" style="margin:0">${NO_COVERAGE}.</p>`}${all.map(
      (r, i) =>
        html`<div class="rated">
          <p style="font-size:20px;font-weight:700;margin:0 0 6px;${r.old ? 'color:var(--dim)' : ''}">
            ${r.rating}${r.old ? html` <span class="small" style="color:var(--mid)">Old: more than 3 months</span>` : ''}
          </p>
          <p class="small dim" style="margin:0 0 6px">
            ${link(r.source, r.link)}, ${dayText(r.date)}.
            ${r.now == null ? 'No price target.' : `Price target EGP ${f(r.now)}${r.split ? ` (published as ${f(r.target)}, adjusted for the split)` : ''}, ${pc((r.now / s.p - 1) * 100)} against the price shown.`}
          </p>
          <button data-unrate="${t}" data-i="${i}" aria-label="Remove rating by ${r.source}">Remove rating</button>
        </div>`,
    )}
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
    </details>`;
}
