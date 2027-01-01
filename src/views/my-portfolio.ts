// "My portfolio": purchases, sales, received dividends, own gold and silver, and what is left after inflation
import { inCurrency } from '../calc/metals';
import { entries, gains, newest, purchases, received } from '../calc/real';
import type { Context } from '../state';
import { dayText, f, pc } from '../ui/format';
import { html, joinHtml } from '../ui/html';
import { priceDays } from './company-notes';
import { colour, inflationNote, reasons, usable, WHY } from './gain-parts';
import { monthText } from './inflation';
import { worthPart } from './worth';
import { hasMetals, metalItems, metalsPart, ownMetals, totalPanel } from './my-metals';

/** Companies of the watchlist, then others with an entry */
export const companies = ({ state }: Context) => [
  ...new Set([...state.watch, ...Object.keys(state.hold), ...Object.keys(state.trades)]),
];

const money = (x: number) => `${x > 0.5 ? '+' : ''}${f(Math.abs(x) < 0.5 ? 0 : x, 0)}`;
type Gain = { amount: number; pct: number | null } | null;
const cell = (g: Gain, part = false) =>
  g
    ? html`<td style="color:${colour(g.amount)}">
        ${g.pct == null ? '–' : pc(g.pct)}<br /><span class="small">${money(g.amount)}</span
        >${part ? html`<br /><span class="small" style="color:var(--mid)">not all purchases</span>` : ''}
      </td>`
    : html`<td>–</td>`;
const tile = (name: string, g: Gain, id: string, sold = false) =>
  html`<div ${sold ? html`data-sold-total="${id}"` : html`data-total="${id}"`}>
    <span>${name}</span><b style="${g ? `color:${colour(g.amount)}` : ''}">${g?.pct == null ? '–' : pc(g.pct)}</b
    ><span>${g ? `EGP ${money(g.amount)}` : 'not available'}</span>
  </div>`;

/** Everything that is known about the own purchases */
export function book(c: Context) {
  const { data, state } = c;
  const index = usable(data.cpi);
  const list = companies(c).flatMap((t) => {
    const e = entries(state.trades, state.hold, t);
    if (!e.buy.length && !e.div.length && !e.sell.length) return [];
    const s = state.get(t);
    const { rows, sold, unassigned, short } = purchases(e, s?.p ?? 0, s?.splits, index);
    // `both`: concerns the number of shares, so neither open nor sold ones can be calculated
    const both = data.DAILY[t]?.stop
      ? `${data.DAILY[t]!.stop} Until then no gain is shown.`
      : short
        ? 'More shares are sold than you had on that day, so no gain is shown. Please check the purchases, the sales, and splits or free shares.'
        : '';
    const problem = both || (rows.length && !s?.p ? 'There is no price, so no gain is shown.' : '');
    return [{ t, name: s?.n ?? t, s, e, rows, sold, unassigned, both, problem, sum: gains(rows), done: gains(sold) }];
  });
  const counted = list.filter((x) => !x.problem);
  const rows = counted.flatMap((x) => x.rows);
  // Realised gains need no price of today
  const sold = list.filter((x) => !x.both).flatMap((x) => x.sold);
  return { list, counted, rows, sold, index, last: newest(index), all: gains(rows), done: gains(sold) };
}
export type Book = ReturnType<typeof book>;

/** Shares still owned */
function totals({ all, rows, list, counted, last }: Book) {
  const left = list.filter((x) => x.problem);
  return html`<h3 style="margin:18px 0 8px">Shares you still own: open gains</h3>
    <div class="facts" id="totals">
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
          ${counted
            .filter((x) => x.rows.length)
            .map(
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
      the price you entered already contains them. Only if it does not, enter them at the purchase, so that nothing
      counts twice. Tax is not included.
    </p>`;
}

/** Sold shares, never added to the open ones */
function realised({ list, sold, done, last }: Book) {
  const some = list.filter((x) => !x.both && x.sold.length);
  if (!some.length) return '';
  const fees = some.flatMap((x) => x.e.sell).reduce((a, s) => a + (s.fee ?? 0), 0);
  return html`<section id="realised">
    <h3 style="margin:26px 0 8px">Shares you sold: realised gains</h3>
    <div class="facts">
      ${tile('Price gain, after fees', done.price, 'price', true)}${tile('Gain with dividends', done.total, 'total', true)}${tile(
        last ? `Real gain, in money of ${monthText(last)}` : 'Real gain after inflation',
        done.real,
        'real',
        true,
      )}
    </div>
    <p>
      Paid EGP ${f(done.cost, 0)}, received EGP ${f(done.value, 0)} after fees and taxes of EGP ${f(fees, 0)}, dividends
      while you owned them EGP ${f(done.div, 0)}.
      ${done.without ? html`<span data-covered style="color:var(--mid)">The real gain covers only shares bought for EGP ${f(done.covered, 0)}. Left out: ${reasons(sold).join(', ')}.</span>` : ''}
    </p>
    <div class="scroll">
      <table id="sold">
        <thead>
          <tr>
            <th class="name">Company</th>
            <th>Shares sold</th>
            <th>Paid</th>
            <th>Received</th>
            <th>Price gain</th>
            <th>With dividends</th>
            <th>Real gain</th>
          </tr>
        </thead>
        <tbody>
          ${some.map(
            (x) =>
              html`<tr data-sold="${x.t}">
                <td class="name"><a href="#s-${x.t}">${x.t}</a></td>
                <td>
                  ${f(
                    x.sold.reduce((a, r) => a + r.shares, 0),
                    0,
                  )}
                </td>
                <td>${f(x.done.cost, 0)}</td>
                <td>${f(x.done.value, 0)}</td>
                ${cell(x.done.price)}${cell(x.done.total)}${cell(x.done.real, x.done.without > 0)}
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p class="small dim" style="margin-top:10px">
      Amounts in EGP. The oldest shares count as sold first. Your broker or the tax office may count differently.
      Realised and open gains are never added.
    </p>
  </section>`;
}

const field = (label: string, input: unknown) => html`<label>${label}${input as never}</label>`;
const closed = (d?: string) => !!d && [5, 6].includes(new Date(d).getUTCDay());

function purchase(x: Book['list'][number], i: number, today: string) {
  const { t, problem } = x;
  const buy = x.e.buy[i]!;
  const r = x.rows.find((y) => y.i === i);
  const gone = x.sold.filter((y) => y.i === i).reduce((a, y) => a + y.shares, 0);
  const at = html`data-trade="${t}" data-i="${i}"`;
  const g = r && gains([r]);
  const count = (n: number) => f(n, n % 1 ? 2 : 0);
  const now = (r?.shares ?? 0) + gone;
  return html`<div class="panel" style="margin-top:12px" data-buy="${t}-${i}">
    <div class="sl">
      ${field('Date of purchase', html`<input type="date" min="1992-01-01" max="${today}" value="${buy.d ?? ''}" ${at} data-k="d" id="buy-${t}-${i}-d" />`)}
      ${field('Shares', html`<input type="number" min="0" step="any" value="${buy.n}" ${at} data-k="n" id="buy-${t}-${i}-n" />`)}
      ${field('Price paid for a share, EGP', html`<input type="number" min="0" step="any" value="${buy.p || ''}" ${at} data-k="p" id="buy-${t}-${i}-p" />`)}
      ${field('Fees, EGP, if not in the price', html`<input type="number" min="0" step="any" value="${buy.fee ?? ''}" ${at} data-k="fee" id="buy-${t}-${i}-fee" />`)}
    </div>
    ${buy.d ? '' : html`<p style="color:var(--mid);margin:12px 0 0"><b>Date missing.</b> No real gain for this purchase. The number is taken as today’s shares. When you add the date, enter shares and price as they were on that day.</p>`}
    ${closed(buy.d) ? html`<p style="color:var(--mid);margin:12px 0 0">This day was a Friday or Saturday, when the exchange is closed. Please check the date.</p>` : ''}
    ${Math.abs(now - buy.n) > 1e-6 ? html`<p style="margin:12px 0 0">After confirmed splits and free shares these are <b>${count(now)} shares</b> today.</p>` : ''}
    ${gone ? html`<p style="margin:12px 0 0" data-gone>${r ? html`Sold: ${count(gone)}. Still yours: <b>${count(r.shares)}</b>. The line below is only about these.` : html`<b>All sold.</b> The gain is under “Sales” below.`}</p>` : ''}
    ${
      problem || !r || !g
        ? ''
        : html`<p style="margin:12px 0 0" data-result>
            Paid EGP ${f(r.cost, 0)}, ${buy.fee ? 'with the fees you entered' : 'fees included in the price'}, worth EGP
            ${f(r.value, 0)}.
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

/** One sale with what it brought */
function sale(x: Book['list'][number], j: number) {
  const s = x.e.sell[j]!;
  const rows = x.sold.filter((r) => r.sold!.j === j);
  const g = gains(rows);
  const from = [...new Set(rows.map((r) => (r.buy.d ? dayText(r.buy.d) : 'a purchase without a date')))];
  return html`<div class="panel" style="margin-top:12px" data-sale="${x.t}-${j}">
    <p style="margin:0">
      <b>${dayText(s.d)}: ${f(s.n, s.n % 1 ? 2 : 0)} shares at EGP ${f(s.p)}</b>, fees and taxes EGP ${f(s.fee ?? 0)},
      received EGP ${f(received(s))}.
    </p>
    ${closed(s.d) ? html`<p style="color:var(--mid);margin:12px 0 0">This day was a Friday or Saturday, when the exchange is closed. Please check the date.</p>` : ''}
    ${
      x.both
        ? ''
        : html`<p style="margin:12px 0 0" data-result>
            Bought: ${from.join(', ')}.
            ${g.price ? html`Price gain <b>${pc(g.price.pct!)}</b> (EGP ${money(g.price.amount)}), with dividends <b>${pc(g.total!.pct!)}</b>, ` : ''}real
            gain
            ${g.real ? html`<b>${pc(g.real.pct!)}</b>` : html`<b>–</b>`}${g.without ? ` (left out: ${reasons(rows).join(', ')})` : ''}.
          </p>`
    }
    <div class="row" style="margin-top:12px">
      <button data-remove="sell" data-trade="${x.t}" data-i="${j}" aria-label="Remove the sale of ${dayText(s.d)}">
        Remove
      </button>
    </div>
  </div>`;
}

function company(x: Book['list'][number], today: string) {
  return html`<details data-company="${x.t}">
    <summary>
      ${x.name} (${x.t}): ${x.e.buy.length} ${x.e.buy.length === 1 ? 'purchase' : 'purchases'}, ${x.e.div.length}
      ${x.e.div.length === 1 ? 'dividend' : 'dividends'}${x.e.sell.length ? `, ${x.e.sell.length} ${x.e.sell.length === 1 ? 'sale' : 'sales'}` : ''}
    </summary>
    ${x.problem ? html`<p style="color:var(--mid)">${x.problem}</p>` : ''}
    ${x.e.buy.map((_, i) => purchase(x, i, today))}
    ${
      x.e.sell.length
        ? html`<h3 style="margin:18px 0 6px">Sales</h3>
            ${x.e.sell.map((_, j) => sale(x, j))}`
        : ''
    }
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
  const number = (name: string, must = true) =>
    html`<input name="${name}" type="number" min="0" step="any" inputmode="decimal" ${must ? 'required' : ''} />`;
  return html`<div class="two">
    <form class="panel" data-new="buy">
      <h2>Add a purchase</h2>
      <p class="small dim">
        Enter shares and price as they were on that day. Confirmed splits and free shares are added by the program.
      </p>
      <div class="sl">
        ${field('Company', choose)}${field('Date, if you know it', date(''))}${field('Shares', number('n'))}${field('Price paid for a share, EGP', number('p'))}${field('Fees, EGP, if not in the price', number('fee', false))}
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
    <form class="panel" data-new="sell">
      <h2 data-help="sales">Add a sale</h2>
      <p class="small dim">
        Do not change the purchase. Enter shares and price as they were on that day. The oldest shares count as sold
        first.
      </p>
      <div class="sl">
        ${field('Company', choose)}${field('Date of sale', date('must'))}${field('Shares sold', number('n'))}${field('Price received for a share, EGP', number('p'))}${field('All fees and taxes taken off, EGP', number('fee', false))}
      </div>
      <div class="row" style="margin-top:14px"><button class="go">Add sale</button><span role="status"></span></div>
    </form>
  </div>`;
}

export function myPortfolio(c: Context) {
  const cpi = c.data.cpi ?? { today: '', months: [] };
  const b = book(c);
  const { demo, sender } = c.data.META;
  const euro = c.data.cpiEuro ?? { today: '', months: [] };
  const waits = !euro.approved;
  // `seen`: also before the first check, to know which months will be needed
  const seen = usable(euro);
  // The same calculation as in the box “My gold” on the first page
  const { list, index } = ownMetals(c);
  const inEuro = inCurrency(metalItems(c, { EUR: seen, EGP: {} }), 'EUR');
  // Every share with a price counts, also without the price paid
  const shares = b.rows.reduce((a, r) => a + r.value, 0);
  const metals = hasMetals(c);
  const pounds = { ...b, rows: [...b.rows, ...b.sold, ...inCurrency(list, 'EGP').rows] };
  return html`<div class="top">
      <h1>My portfolio</h1>
      <p class="dim">
        What your purchases gained: by price, with dividends, and after inflation. Your entries stay
        ${demo ? 'in this browser' : 'on this computer'}. ${priceDays(c, (t) => b.counted.some((x) => x.t === t))}
      </p>
    </div>
    ${totalPanel(
      c,
      shares,
      list,
      b.list.filter((x) => x.problem).map((x) => x.t),
    )}
    ${list.length ? html`<h2 style="margin:30px 0 8px">My shares</h2>` : ''}
    ${
      b.list.length
        ? html`${b.rows.length || b.sold.length ? html`${inflationNote(b.last, cpi.today)}${b.rows.length ? totals(b) : ''}${realised(b)}${worthPart(c, b)}` : ''}
            <h2 style="margin:26px 0 8px">Purchases, dividends and sales</h2>
            ${b.list.map((x) => company(x, cpi.today))}`
        : html`<p>You have not entered a purchase yet.</p>`
    }
    ${forms(c, cpi.today)}${metals ? metalsPart(c, list, index, waits) : ''}
    ${
      !c.indexCheck
        ? html`<p class="small dim" style="margin-top:18px">The price indexes in this demo are invented too.</p>`
        : html`${c.indexCheck(cpi, pounds)}${metals && (!sender || inEuro.list.length) ? c.indexCheck(euro, { rows: inEuro.rows, last: newest(seen) }, true) : ''}`
    }
    <section class="panel" style="margin-top:18px">
      <h2>How it is calculated</h2>
      <p><b>Price gain:</b> worth today compared with the price paid.</p>
      <p><b>Gain with dividends:</b> the same, plus the dividends you received since the purchase.</p>
      <p>
        <b>Real gain:</b> what you paid and what you received are first turned into the money of the newest index month.
        ${b.last ? `Example: EGP 1,000 are multiplied by the index of ${monthText(b.last)} and divided by the index of the month of purchase.` : ''}
        Above zero means that you can buy more than before; below zero, less.
      </p>
      ${
        metals
          ? html`<p>
              <b>Gold and silver:</b> grams × purity × world price, in the currency of the purchase. Purchases in euros
              use the price index of Austria, purchases in pounds that of Egypt. They are never mixed.
            </p>`
          : ''
      }
      <p>
        <b>Sold shares:</b> what you received after fees takes the place of the value today. For the real gain it is
        also turned into the money of the newest index month.
      </p>
      <p style="margin:0">
        A dividend is divided equally among all shares you held on that day.
        ${joinHtml([html`This is information`, html`not investment advice.`], ', ')}
      </p>
    </section>`;
}
