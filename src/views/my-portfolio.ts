// "My portfolio": purchases, received dividends, and what is left after inflation. Local mode only.
import { addMonths } from '../calc/inflation';
import { entries, gains, newest, purchases, type Index, type Row, type Why } from '../calc/real';
import type { CpiPage } from '../data/types';
import type { Context } from '../state';
import { dayText, f, pc } from '../ui/format';
import { html, joinHtml, link } from '../ui/html';
import { priceDays } from './company-notes';
import { monthText } from './inflation';

/** Months the owner marked as wrong are not used */
export const usable = (c: CpiPage | undefined): Index =>
  Object.fromEntries((c?.months ?? []).filter((x) => x.answer !== 'wrong').map((x) => [x.m, x.v]));
/** Companies of the watchlist, then others with an entry */
export const companies = ({ state }: Context) => [
  ...new Set([...state.watch, ...Object.keys(state.hold), ...Object.keys(state.trades)]),
];

const WHY: Record<Why, string> = {
  date: 'date missing',
  price: 'price missing',
  new: 'bought in or after the newest month of the price index',
  index: 'no price index for a month that is needed',
};
const colour = (x: number) => (x >= 0 ? 'var(--good)' : 'var(--low)');
const money = (x: number) => `${x > 0.5 ? '+' : ''}${f(Math.abs(x) < 0.5 ? 0 : x, 0)}`;
type Gain = { egp: number; pct: number | null } | null;
const cell = (g: Gain, part = false) =>
  g
    ? html`<td style="color:${colour(g.egp)}">
        ${g.pct == null ? '–' : pc(g.pct)}<br /><span class="small">${money(g.egp)}</span
        >${part ? html`<br /><span class="small" style="color:var(--mid)">not all purchases</span>` : ''}
      </td>`
    : html`<td>–</td>`;
const tile = (name: string, g: Gain, id: string) =>
  html`<div data-total="${id}">
    <span>${name}</span><b style="${g ? `color:${colour(g.egp)}` : ''}">${g?.pct == null ? '–' : pc(g.pct)}</b
    ><span>${g ? `EGP ${money(g.egp)}` : 'not available'}</span>
  </div>`;

/** Everything that is known about the own purchases */
export function book(c: Context) {
  const { data, state } = c;
  const index = usable(data.cpi);
  const list = companies(c).flatMap((t) => {
    const e = entries(state.trades, state.hold, t);
    if (!e.buy.length && !e.div.length) return [];
    const s = state.get(t);
    const problem = !s?.p
      ? 'There is no price, so no gain is shown.'
      : data.DAILY[t]?.stop
        ? `${data.DAILY[t]!.stop} Until then no gain is shown.`
        : '';
    const { rows, unassigned } = purchases(e, s?.p ?? 0, s?.splits, index);
    return [{ t, name: s?.n ?? t, s, e, rows, unassigned, problem, sum: gains(rows) }];
  });
  const counted = list.filter((x) => !x.problem);
  const rows = counted.flatMap((x) => x.rows);
  return { list, counted, rows, index, last: newest(index), all: gains(rows) };
}
type Book = ReturnType<typeof book>;

/** Up to which month inflation is included. Missing months are named and never estimated. */
export function inflationNote(last: string, today: string) {
  if (!last)
    return html`<div class="note" id="inflation-note">
      <b>No price index is loaded yet,</b> so no real gain is shown. The program loads it by itself after your first
      entry, or with the button further down.
    </div>`;
  const missing: string[] = [];
  for (let m = addMonths(last, 1); m < today.slice(0, 7); m = addMonths(m, 1)) missing.push(monthText(m));
  const many = missing.length > 1;
  return html`<div class="note" id="inflation-note">
    <b>Inflation is included up to ${monthText(last)}.</b>
    ${missing.length ? `${missing.join(', ')} ${many ? 'are' : 'is'} still missing in the price index. ` : ''}Newer
    months are not estimated. While they are missing, the real gain looks a little too high, because prices have
    normally risen further since then.
  </div>`;
}

const reasons = (rows: Row[]) =>
  (Object.keys(WHY) as Why[]).flatMap((w) => {
    const n = rows.filter((r) => r.why === w).length;
    return n ? [`${n} × ${WHY[w]}`] : [];
  });

function totals({ all, rows, list, counted, last }: Book) {
  const left = list.filter((x) => x.problem);
  return html`<div class="facts" id="totals">
      ${tile('Price gain', all.price, 'price')}${tile('Gain with dividends', all.total, 'total')}${tile(
        last ? `Real gain, in money of ${monthText(last)}` : 'Real gain after inflation',
        all.real,
        'real',
      )}
    </div>
    <p>
      Paid EGP ${f(all.cost, 0)}, worth EGP ${f(all.value, 0)} today, dividends received EGP ${f(all.div, 0)}.
      ${all.without ? html`<span data-covered style="color:var(--mid)">The real gain covers only purchases for EGP ${f(all.covered, 0)}. Left out: ${reasons(rows).join(', ')}.</span>` : ''}
    </p>
    ${left.length ? html`<p style="color:var(--mid)">Not in the totals: ${left.map((x) => x.t).join(', ')}. The reason is shown at the company.</p>` : ''}
    <div class="scroll">
      <table id="gains">
        <thead>
          <tr>
            <th class="name">Company</th>
            <th>Shares today</th>
            <th>Paid</th>
            <th>Worth</th>
            <th>Price gain</th>
            <th>With dividends</th>
            <th>Real gain</th>
          </tr>
        </thead>
        <tbody>
          ${counted.map(
            (x) =>
              html`<tr data-gain="${x.t}">
                <td class="name"><a href="#s-${x.t}">${x.t}</a></td>
                <td>
                  ${f(
                    x.rows.reduce((a, r) => a + r.shares, 0),
                    0,
                  )}
                </td>
                <td>${f(x.sum.cost, 0)}</td>
                <td>${f(x.sum.value, 0)}</td>
                ${cell(x.sum.price)}${cell(x.sum.total)}${cell(x.sum.real, x.sum.without > 0)}
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p class="small dim" style="margin-top:10px">
      Amounts in EGP. Gains are since each purchase, not per year. EGX Desk adds no fees itself: they are included if
      the price you entered already contains them. Tax and sales are not included: if you sold shares, lower the number
      of that purchase.
    </p>`;
}

const field = (label: string, input: unknown) => html`<label>${label}${input as never}</label>`;
const closed = (d?: string) => !!d && [5, 6].includes(new Date(d).getUTCDay());

function purchase(t: string, r: Row, i: number, today: string, problem: string) {
  const { buy } = r;
  const at = html`data-trade="${t}" data-i="${i}"`;
  const g = gains([r]);
  return html`<div class="panel" style="margin-top:12px" data-buy="${t}-${i}">
    <div class="sl">
      ${field('Date of purchase', html`<input type="date" min="1992-01-01" max="${today}" value="${buy.d ?? ''}" ${at} data-k="d" id="buy-${t}-${i}-d" />`)}
      ${field('Shares', html`<input type="number" min="0" step="any" value="${buy.n}" ${at} data-k="n" id="buy-${t}-${i}-n" />`)}
      ${field('Price paid for a share, EGP', html`<input type="number" min="0" step="any" value="${buy.p || ''}" ${at} data-k="p" id="buy-${t}-${i}-p" />`)}
    </div>
    ${buy.d ? '' : html`<p style="color:var(--mid);margin:12px 0 0"><b>Date missing.</b> No real gain for this purchase. The number is taken as today’s shares. When you add the date, enter shares and price as they were on that day.</p>`}
    ${closed(buy.d) ? html`<p style="color:var(--mid);margin:12px 0 0">This day was a Friday or Saturday, when the exchange is closed. Please check the date.</p>` : ''}
    ${r.shares !== buy.n ? html`<p style="margin:12px 0 0">After confirmed splits and free shares these are <b>${f(r.shares, r.shares % 1 ? 2 : 0)} shares</b> today.</p>` : ''}
    ${
      problem
        ? ''
        : html`<p style="margin:12px 0 0" data-result>
            Paid EGP ${f(r.cost, 0)}, worth EGP ${f(r.value, 0)}.
            ${g.price ? html`Price gain <b>${pc(g.price.pct!)}</b>, with dividends <b>${pc(g.total!.pct!)}</b>, ` : ''}real
            gain
            ${g.real ? html`<b>${pc(g.real.pct!)}</b>. Prices rose by ${f(r.real!.rise, 1)}% since the purchase.` : html`<b>–</b> (${WHY[r.why!]}).`}
          </p>`
    }
    <div class="row" style="margin-top:12px">
      <button data-remove="buy" ${at} aria-label="Remove this purchase of ${t}">Remove</button>
    </div>
  </div>`;
}

function company(x: Book['list'][number], today: string) {
  return html`<details data-company="${x.t}">
    <summary>
      ${x.name} (${x.t}): ${x.e.buy.length} ${x.e.buy.length === 1 ? 'purchase' : 'purchases'}, ${x.e.div.length}
      ${x.e.div.length === 1 ? 'dividend' : 'dividends'}
    </summary>
    ${x.problem ? html`<p style="color:var(--mid)">${x.problem}</p>` : ''}
    ${x.rows.map((r, i) => purchase(x.t, r, i, today, x.problem))}
    ${x.unassigned ? html`<p style="color:var(--mid);margin-top:12px">Dividends of EGP ${f(x.unassigned, 0)} are not counted: on that day you had no shares yet. Please check the dates.</p>` : ''}
    ${
      x.e.div.length
        ? html`<h3 style="margin:18px 0 6px">Dividends received</h3>
            ${x.e.div.map(
              (d, i) =>
                html`<div class="row" style="margin-top:8px" data-div="${x.t}-${i}">
                  <span>${dayText(d.d)}: EGP ${f(d.a)}</span>
                  <button
                    data-remove="div"
                    data-trade="${x.t}"
                    data-i="${i}"
                    aria-label="Remove the dividend of ${dayText(d.d)}"
                  >
                    Remove
                  </button>
                </div>`,
            )}`
        : ''
    }
  </details>`;
}

function forms(c: Context, today: string) {
  const list = companies(c);
  if (!list.length) return html`<p>Add a company to your watchlist first.</p>`;
  const choose = html`<select name="t">
    ${list.map((t) => html`<option value="${t}">${t}</option>`)}
  </select>`;
  const date = (must: string) =>
    html`<input name="d" type="date" min="1992-01-01" max="${today}" ${must ? 'required' : ''} />`;
  const number = (name: string) =>
    html`<input name="${name}" type="number" min="0" step="any" inputmode="decimal" required />`;
  return html`<div class="two">
    <form class="panel" data-new="buy">
      <h2>Add a purchase</h2>
      <p class="small dim">
        Enter shares and price as they were on that day. Confirmed splits and free shares are added by the program.
      </p>
      <div class="sl">
        ${field('Company', choose)}${field('Date, if you know it', date(''))}${field('Shares', number('n'))}${field('Price paid for a share, EGP', number('p'))}
      </div>
      <div class="row" style="margin-top:14px"><button class="go">Add purchase</button><span role="status"></span></div>
    </form>
    <form class="panel" data-new="div">
      <h2>Add a dividend</h2>
      <p class="small dim">Enter the whole amount that you received for all your shares of the company.</p>
      <div class="sl">
        ${field('Company', choose)}${field('Date received', date('must'))}${field('Amount received, EGP', number('a'))}
      </div>
      <div class="row" style="margin-top:14px"><button class="go">Add dividend</button><span role="status"></span></div>
    </form>
  </div>`;
}

function indexCheck(cpi: CpiPage, { rows, last }: Book) {
  const used = [...new Set([...rows.flatMap((r) => r.months), last])].filter(Boolean);
  const wrong = cpi.months.filter((x) => x.answer === 'wrong').map((x) => x.m);
  const main = cpi.months.filter((x) => used.includes(x.m) || wrong.includes(x.m)).reverse();
  const rest = cpi.months
    .filter((x) => !main.includes(x))
    .slice(-24)
    .reverse();
  const open = main.filter((x) => !x.answer).length;
  const line = (x: CpiPage['months'][number]) =>
    html`<div class="row" style="margin-top:10px" role="group" aria-label="${monthText(x.m)}" data-month="${x.m}">
      <span style="flex:1 1 230px"
        ><b>${monthText(x.m)}</b>: ${x.year == null ? 'no change in a year' : `${pc(x.year)} in a year`}
        <span class="small dim">(index ${f(x.v, 1)})</span></span
      >
      ${(['correct', 'wrong'] as const).map((k) => html`<button data-cpi="${x.m}" data-seal="${x.seal}" data-answer="${k}" aria-pressed="${x.answer === k}">${k === 'correct' ? 'Correct' : 'Wrong'}</button>`)}
    </div>`;
  return html`<section class="panel" id="index-check" style="margin-top:18px">
    <h2>Price index to check</h2>
    <p>
      Compare the change in a year with the urban inflation that CAPMAS or the Central Bank published for that month. A
      difference of 0.1 comes from rounding. A month marked “Wrong” is no longer used.
    </p>
    ${open ? html`<p role="status" style="color:var(--mid)"><b>Months in use that you have not checked yet: ${open} of ${main.length}.</b></p>` : ''}
    ${main.map(line)}
    ${
      rest.length
        ? html`<details style="margin-top:14px">
            <summary>Other months</summary>
            ${rest.map(line)}
          </details>`
        : ''
    }
    <div class="row" style="margin-top:16px">
      <button data-cpi-load>Look for a newer month</button><span role="status" id="cpi-message"></span>
    </div>
    ${cpi.error ? html`<p style="color:var(--mid);margin-top:10px">The last look did not work: ${cpi.error} ${cpi.months.length ? 'The older figures are still used.' : ''}</p>` : ''}
    <p class="small dim" style="margin:14px 0 0">
      Source: International Monetary Fund,
      ${link('Consumer Price Index (CPI)', 'https://data.imf.org/en/datasets/IMF.STA:CPI')}, Egypt, all
      items${cpi.ok ? `, read on ${cpi.ok}` : ''}. The IMF usually has a new month some weeks after CAPMAS.
      ${link('Central Bank of Egypt', 'https://www.cbe.org.eg/en/')} and ${link('CAPMAS', 'https://www.capmas.gov.eg/')}
      for comparing.
    </p>
  </section>`;
}

export function myPortfolio(c: Context) {
  const cpi = c.data.cpi ?? { today: '', months: [] };
  const b = book(c);
  return html`<div class="top">
      <h1>My portfolio</h1>
      <p class="dim">
        What your purchases gained: by price, with dividends, and after inflation. Your entries stay on this computer.
        ${priceDays(c, (t) => b.counted.some((x) => x.t === t))}
      </p>
    </div>
    ${
      b.list.length
        ? html`${b.rows.length ? html`${inflationNote(b.last, cpi.today)}${totals(b)}` : ''}
            <h2 style="margin:26px 0 8px">Purchases and dividends</h2>
            ${b.list.map((x) => company(x, cpi.today))}`
        : html`<p>You have not entered a purchase yet.</p>`
    }
    ${forms(c, cpi.today)}${indexCheck(cpi, b)}
    <section class="panel" style="margin-top:18px">
      <h2>How it is calculated</h2>
      <p><b>Price gain:</b> worth today compared with the price paid.</p>
      <p><b>Gain with dividends:</b> the same, plus the dividends you received since the purchase.</p>
      <p>
        <b>Real gain:</b> what you paid and what you received are first turned into the money of the newest index month.
        ${b.last ? `Example: EGP 1,000 are multiplied by the index of ${monthText(b.last)} and divided by the index of the month of purchase.` : ''}
        Above zero means that you can buy more than before; below zero, less.
      </p>
      <p style="margin:0">
        A dividend is divided equally among all shares you held on that day.
        ${joinHtml([html`This is information`, html`not investment advice.`], ', ')}
      </p>
    </section>`;
}
