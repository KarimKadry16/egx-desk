import { outlook, value } from '../calc/valuation';
import { priceEarnings } from '../calc/prices';
import type { Data, Stock } from '../data/types';
import type { Context, State } from '../state';
import { f, pc } from '../ui/format';
import { html } from '../ui/html';
import { showsTradingView } from '../ui/tradingview';
import { diaryBox } from './diary';
import { levelBox } from './levels';
import { chartPlace, priceLabel, ratingPanel, remarkBox, reportPanel, signalNotes, valuePanel } from './own';
import { senderNote } from './share';
import { kindOf, kindText, sources } from './widgets';

export function stock(c: Context, t: string, inList = false) {
  const { data, state } = c;
  const s = state.get(t)!;
  const m = value(s, state.assume);
  /** a loaded closing price, not one entered by hand */
  const own = !data.META.demo && !!data.STOCKS[t];
  const v = m.v;
  const gap = v ? (s.p / v - 1) * 100 : 0;
  const pe = priceEarnings(s);
  const dps = s.dps ?? 0;
  const cover = (
    [
      [s.printed?.eps != null ? 'of earnings (calculated)' : 'of earnings', s.eps],
      ['of free cash flow', s.fcf],
      ['of operating cash', s.ocf],
    ] as const
  ).flatMap(([l, x]) => (x == null ? [] : [{ l, x }]));
  const ratios = [...new Set([t, ...state.watch])]
    .flatMap((u) => {
      const o = state.get(u);
      return o ? [{ u, x: priceEarnings(o) ?? 0 }] : [];
    })
    .filter((r) => r.x > 0)
    .sort((a, b) => a.x - b.x);
  return html`<article class="art" id="a-${t}">
    <div class="row" style="justify-content:space-between">
      <div>
        <span class="kick small">${t}, ${s.sec}${kindOf(c, t) ? ', ' + kindText(c, t).toLowerCase() : ''}</span>
        <h2 style="font-size:26px">${s.n}</h2>
      </div>
      <div class="row">
        ${inList ? html`<button data-rm="${t}">Remove</button>` : [state.watch.includes(t) ? '' : html`<button data-addw="${t}">Add to watchlist</button>`, html`<button data-close="${t}">Close</button>`]}
      </div>
    </div>
    <p style="font-size:18px">
      ${v ? `The price is ${Math.abs(gap) < 3 ? 'close to' : f(Math.abs(gap), 0) + '% ' + (gap > 0 ? 'above' : 'below')} the model value of EGP ${f(v)}.${outlook(s, state.assume).uncertain ? ' This value is uncertain, see the warning below.' : ''}` : (s.missing ?? s.wait) ? `No model value. ${s.missing ?? s.wait}` : 'No model value, because owner earnings are missing or negative.'}
      ${s.missing ? '' : `The dividend source is: ${s.src.toLowerCase()}.`}
    </p>
    ${own ? priceLabel(s) : ''}${senderNote(s)}
    <div class="facts num">
      <div><span>${own ? 'Closing price' : `Price, ${s.d}`}</span><b>${f(s.p)}</b></div>
      <div>
        <span>Model value${outlook(s, state.assume).uncertain ? ', uncertain' : ''}</span
        ><b style="color:var(--gold)">${f(v)}</b>
      </div>
      <div>
        <span>With ${state.assume.mos}% safety margin</span><b>${f(v ? v * (1 - state.assume.mos / 100) : null)}</b>
      </div>
      <div><span>P/E${s.printed?.eps != null ? ', calculated' : ''}</span><b>${f(pe, 1)}</b></div>
      ${s.last12 && s.last12.eps > 0 ? html`<div><span>P/E ${s.last12.period}, calculated, before the employees’ part</span><b>${f(s.p / s.last12.eps, 1)}</b></div>` : ''}
      <div><span>Dividend yield</span><b>${s.dps != null ? f((s.dps / s.p) * 100, 1) + '%' : '–'}</b></div>
    </div>
    ${showsTradingView(data) ? chartPlace(t) : ''}${remarkBox(s)}${diaryBox(c, t, s)}${sigbox(c, t, s)}${valuePanel(s, state.assume, state.inflation)}${s.report ? reportPanel(s.report, !!s.sender) : ''}${data.META.demo ? '' : ratingPanel(c, t, s)}
    ${levelBox(c, t)}
    ${
      s.s && (state.read !== '30' || !data.DAILY[t])
        ? html`<h3 style="margin-top:26px">Longer price history and model value</h3>
            <svg class="chart" id="c-${t}" role="img" aria-label="${t} closing prices and model value"></svg>
            <p class="small dim">
              Single closing prices, joined by straight lines and
              ${data.META.demo ? 'not adjusted for share issues' : 'adjusted only for confirmed splits'}.${data.META.tradingView ? html` <a href="https://www.tradingview.com/symbols/EGX-${t}/" target="_blank" rel="noopener">Open the live chart on TradingView</a>` : ''}
            </p>`
        : ''
    }
    ${
      state.read === '30' || s.missing
        ? ''
        : html`<div class="two">
              <section class="panel">
                <h3 style="margin-top:0">Where the dividend comes from</h3>
                <p><b>${s.src}.</b> ${s.why}</p>
                ${
                  cover.length && dps > 0
                    ? html`<p class="small dim">Dividend of EGP ${f(dps, s.digits?.dps)} a share as a part…</p>
                        ${cover.map(({ l, x }) => {
                          const q = x > 0 ? (dps / x) * 100 : null;
                          return html`<div class="bar">
                            <span>${l}</span>
                            <div class="trk"><i style="width:${q == null ? 0 : Math.min(q, 100)}%"></i></div>
                            <em>${q == null ? 'negative' : f(q, 0) + '%'}</em>
                          </div>`;
                        })}${
                          own && s.fcf != null
                            ? html`<p class="small dim">
                                Free cash flow, EGP ${f(s.fcf)} a share, is the same figure as in the model value: cash
                                from operations
                                ${s.interestIn ? '(which already contains the interest received)' : 'plus interest received'}
                                minus
                                investments${
                                  s.staffIn
                                    ? '. The payments to employees and the board are already taken off'
                                    : s.printed?.eps != null
                                      ? ', and minus the part of the profit for employees and the board'
                                      : ''
                                }.
                              </p>`
                            : ''
                        }`
                    : ''
                }
              </section>
              <section class="panel">
                <h3 style="margin-top:0">P/E against the list</h3>
                ${ratios.map(
                  ({ u, x }) =>
                    html`<div class="bar" style="grid-template-columns:60px minmax(0,1fr) 46px">
                      <span>${u}</span>
                      <div class="trk">
                        <i style="width:${Math.min((x / 20) * 100, 100)}%;${u === t ? '' : 'background:#5b4c3c'}"></i>
                      </div>
                      <em>${f(x, 1)}</em>
                    </div>`,
                )}
                <p class="small dim">
                  Price divided by the last earnings per
                  share${s.eps ? ', here EGP ' + f(s.eps, s.digits?.eps) : ''}${s.printed?.eps != null ? ' (calculated' + (s.printed.asPrinted == null ? '' : '; the report prints ' + f(s.printed.asPrinted, s.digits?.printed)) + ')' : ''}.
                  A P/E of ${f(pe, 1)} equals an earnings yield of ${f(pe && 100 / pe, 1)}%.
                </p>
              </section>
            </div>
            <h3>Main risk</h3>
            <p>${s.risk}</p>`
    }
    ${state.read === 'full' && !s.missing && !s.wait ? full(state, s, m) : ''}${s.links ? sources(s.links) : ''}
    <p class="small dim">
      Information, not investment
      advice.${s.missing || s.wait ? '' : s.approved ? ' The required return is a sample setting until you change it.' : ' Growth and return assumptions are samples.'}
    </p>
  </article>`;
}

function sigbox(c: Context, t: string, s: Stock) {
  const { data, state } = c;
  const g = outlook(s, state.assume).signal,
    a = data.RATE[t];
  return html`<div class="${data.META.demo ? 'two' : 'one'}" data-signal>
    <section class="panel">
      <h3 data-help="value" style="margin-top:0">Signal from my limits</h3>
      <p style="font-size:20px;font-weight:700;margin:0 0 6px;color:${g[1]}">${g[0]}</p>
      ${g[2] ? html`<p class="small dim" style="margin:0">Lower limit EGP ${f(g[2])}, upper limit EGP ${f(g[3])}. <a href="#summary">Change my limits</a></p>` : ''}${signalNotes(s, state.assume).map((x) => html`<p class="small" style="margin:8px 0 0;color:var(--mid)">${x}</p>`)}
    </section>
    ${
      data.META.demo
        ? html`<section class="panel">
            <h3 data-help="opinions" style="margin-top:0">Published analyst rating</h3>
            ${
              a
                ? html`<p style="font-size:20px;font-weight:700;margin:0 0 6px">${a[0]}</p>
                    <p class="small dim" style="margin:0">
                      ${a[2]} analysts, read for ${a[3]}. Average target EGP ${f(a[1])}, ${pc((a[1] / s.p - 1) * 100)}
                      against the price shown.
                    </p>`
                : html`<p class="dim" style="margin:0">No rating found.</p>`
            }
          </section>`
        : ''
    }
  </div>`;
}

/** From the growth of the first five years to the long-term rate */
export const toLongRate = (g: number, long: number) =>
  Math.abs(g - long) < 0.05 ? 'stays at' : g < long ? 'rises to' : 'slows to';

function full(state: State, s: Stock, m: ReturnType<typeof value>) {
  const lab = s.bank ? ['Return on equity', 'Excess profit'] : ['Growth', 'Owner earnings'];
  return html`<section class="panel" style="margin:20px 0">
    <h3 style="margin-top:0">How the model value is built</h3>
    <p>${s.basis}</p>
    <p>
      Ten years are forecast.
      ${s.bank ? (s.approved ? 'The growth rate is not used for banks. ' : '') : `Growth starts at ${f(s.g * 100, 0)}% a year${s.approved ? ' (in pounds, including inflation)' : ''} for five years and then ${toLongRate(s.g * 100, state.assume.gt)} ${state.assume.gt}%. `}The
      required return starts at ${state.assume.r0}% and falls to ${state.assume.r1}%, on the assumption that Egyptian
      interest rates come down over the decade.
    </p>
    <div class="sl">
      ${(
        [
          ['r0', 'Required return today', 16, 34],
          ['r1', 'Required return in 10 years', 12, 24],
          ['gt', 'Growth after year 10', 2, 10],
          ['mos', 'Safety margin (my lower limit)', 0, 50],
        ] as const
      ).map(
        ([k, l, a, b]) =>
          html`<label
            >${l}: <b class="num" style="color:var(--ink)">${state.assume[k]}%</b
            ><input type="range" min="${a}" max="${b}" value="${state.assume[k]}" data-a="${k}"
          /></label>`,
      )}
    </div>
    <h3>If the assumptions are wrong</h3>
    <div class="scroll">
      <table>
        <thead>
          <tr>
            <th class="name">Required return today</th>
            ${[-5, 0, 5].map((d) => html`<th>${s.bank ? 'Return on equity' : 'Growth'} ${d ? (d > 0 ? '+' : '') + (s.bank ? d / 2 : d) + ' pts' : 'as set'}</th>`)}
          </tr>
        </thead>
        ${[-3, 0, 3].map(
          (d) =>
            html`<tr>
              <td class="name">${state.assume.r0 + d}%</td>
              ${[-0.05, 0, 0.05].map((g) => html`<td ${d || g ? '' : html`style="color:var(--gold);font-weight:700"`}>${f(value(s, state.assume, { r0: state.assume.r0 + d, dg: g }).v)}</td>`)}
            </tr>`,
        )}
      </table>
    </div>
    <details>
      <summary>Year by year</summary>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th class="name">Year</th>
              <th>${lab[0]}</th>
              <th>${lab[1]}, EGP</th>
              <th>Required return</th>
              <th>Worth today, EGP</th>
            </tr>
          </thead>
          ${m.rows.map(
            (r) =>
              html`<tr>
                <td class="name">${r[0]}</td>
                <td>${f(r[1] * 100, 1)}%</td>
                <td>${f(r[2])}</td>
                <td>${f(r[3] * 100, 1)}%</td>
                <td>${f(r[4])}</td>
              </tr>`,
          )}
        </table>
      </div>
    </details>
  </section>`;
}

/** Figures a visitor can enter by hand: [key, label, needed] */
export const FIELDS = [
  ['p', 'Price', true],
  ['eps', 'Earnings per share', true],
  ['fcf', 'Free cash flow per share', true],
  ['ocf', 'Operating cash flow per share', false],
  ['dps', 'Dividend per share', true],
  ['roe', 'Return on equity, %', false],
  ['de', 'Debt to equity', false],
  ['g', 'Growth years 1-5, %', true],
] as const;

/** `own`: local mode, where prices are loaded for the watchlist */
export function manual(t: string, inList = false, own = false, { noPrice, META }: Partial<Data> = {}) {
  const open = noPrice?.[t];
  const load = inList ? 'press “Load new prices”' : 'add it to the watchlist and press “Load new prices”';
  const missing = META?.sender
    ? `The price and the company figures of ${t} are missing: for the price ${load}, for the figures open a file on “Company figures”.`
    : open === undefined
      ? `The price and the company figures of ${t} are missing: for the price ${load}; the figures must first be read from its reports, then you confirm them on “Check figures”.`
      : `${open ? `The price of ${t} and your check of ${open} ${open === 1 ? 'figure' : 'figures'} are` : `Only the price of ${t} is`} missing: for the price ${load}${open ? ', for the figures open “Check figures”' : ''}.`;
  return html`<article class="art">
    <div class="row" style="justify-content:space-between">
      <h2>${t}</h2>
      <button ${inList ? 'data-rm' : 'data-close'}="${t}">${inList ? 'Remove' : 'Close'}</button>
    </div>
    <p>
      ${own ? html`<span data-missing>${missing}</span>` : 'No data for this ticker yet. The finished dashboard fills it on the next agent run.'}
      To see the analysis now, enter the figures in EGP.
    </p>
    <form class="man" data-t="${t}">
      <div class="sl">
        ${FIELDS.map(([k, l, r]) => html`<label>${l}${r ? '' : ' (optional)'}<input type="number" step="any" name="${k}" ${r ? 'required' : ''} /></label>`)}
      </div>
      <p style="margin-top:14px"><button class="go">Calculate</button></p>
    </form>
  </article>`;
}
