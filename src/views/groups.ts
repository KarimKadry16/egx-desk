import { kind, type Group } from '../calc/groups';
import { portfolio } from '../calc/portfolio';
import type { Company } from '../data/types';
import type { Context } from '../state';
import { GROUP_COLOURS } from '../ui/charts';
import { f } from '../ui/format';
import { html } from '../ui/html';
import { dividendWarning, emptyPage, kindOf, percent, slide } from './widgets';

export function groups(c: Context) {
  const { data, state } = c;
  if (data.META.noFigures) return emptyPage('Growth and income', data.META.noFigures);
  const L = data.ALL.map((x) => ({ ...x, q: kind(x, state.type) }));
  type Row = Company & { q: Group | null };
  const pick = (k: Group['k'], lean: boolean) =>
    L.filter((x) => x.q && x.q.k === k && !!x.q.lean === lean).sort((a, b) =>
      k === 'Income' ? (b.y ?? 0) - (a.y ?? 0) : (b.g ?? -99) - (a.g ?? -99),
    );
  const G = pick('Growth', false);
  const I = pick('Income', false);
  const B = pick('Both', false);
  const open = L.filter((x) => !x.q);
  const notes = (x: Row) => {
    const second = data.YIELD2[x.t];
    return (
      (second && (x.y ?? 0) < state.type.y && second >= state.type.y
        ? ` Another source shows a ${f(second, 1)}% yield.`
        : '') + (x.q?.k === 'Income' ? dividendWarning(data.STOCKS[x.t]) : '')
    );
  };
  const tb = (l: Row[]) =>
    l.length
      ? html`<div class="scroll">
          <table class="gi">
            <thead>
              <tr>
                <th class="name">Company</th>
                <th>Growth</th>
                <th>Yield</th>
                <th>P/E</th>
              </tr>
            </thead>
            <tbody>
              ${l.map(
                (c) =>
                  html`<tr>
                    <td class="name">
                      <button class="lk" data-an="${c.t}">${c.t}</button
                      >${state.watch.includes(c.t) ? html` <span class="small dim">on watchlist</span>` : ''}<br /><span
                        class="small dim"
                        style="white-space:normal"
                        >${c.n}, ${c.sec.toLowerCase()}.${notes(c)}</span
                      >
                    </td>
                    <td>${percent(c.g)}</td>
                    <td>${percent(c.y)}</td>
                    <td>${f(c.pe, 1)}</td>
                  </tr>`,
              )}
            </tbody>
          </table>
        </div>`
      : html`<p class="dim">None at these settings.</p>`;
  const col = (k: 'Growth' | 'Income', a: Row[], t: string) =>
    html`<section class="panel">
      <h2><span class="sw" style="background:${GROUP_COLOURS[k]}"></span>${k}: ${a.length}</h2>
      <p class="small dim">${t}</p>
      ${tb(a)}${
        pick(k, true).length
          ? html`<h3 style="margin-top:22px">Below the line, but leans to ${k.toLowerCase()}</h3>
              ${tb(pick(k, true))}`
          : ''
      }
    </section>`;
  const { rows, V } = portfolio(state.watch, state.hold, (t) => state.get(t)?.p);
  const sh = (k: Group['k']) =>
    f((rows.filter((x) => kindOf(c, x.t)?.k === k).reduce((a, x) => a + x.v, 0) / V) * 100, 0);
  return html`<div class="top">
      <h1>Growth and income</h1>
      <p class="dim">
        ${data.ALL.length} ${data.META.companies}, divided by where the return mainly comes from: rising profits or paid
        dividends.
      </p>
    </div>
    <section class="panel">
      <div class="sl">
        ${slide('g', 'Growth: forecast profit growth a year, at least', 5, 40, 'th', state.type.g)}${slide('y', 'Income: dividend yield, at least', 1, 15, 'th', state.type.y)}
      </div>
      <svg
        class="chart"
        style="height:400px;margin-top:10px"
        id="gi"
        role="img"
        aria-label="Scatter chart of forecast profit growth and dividend yield by company"
      ></svg>
      <p class="small dim" style="margin:0">
        Only companies with both figures are drawn. A hollow dot is below both lines and only leans to that group.
        Labels show the watchlist and the outer points; point at a dot for the rest.
      </p>
    </section>
    ${V ? html`<p style="margin-top:18px">Sample portfolio by value: ${sh('Growth')}% growth, ${sh('Income')}% income, ${sh('Both')}% both.</p>` : ''}
    <section class="panel" style="margin-top:18px">
      <h2><span class="sw" style="background:${GROUP_COLOURS.Both}"></span>Both: ${B.length}</h2>
      <p class="small dim">Growth and dividend are both above the line.</p>
      ${tb(B)}
    </section>
    <div class="two" style="align-items:start">
      ${col('Growth', G, 'Return expected mainly from rising profits and share price. Little or no dividend.')}${col('Income', I, 'Return comes mainly from dividends. Profits grow slowly, shrink or have no forecast.')}
    </div>
    ${open.length ? html`<p class="small dim">Not divided, because growth and dividend figures are missing or not positive: ${open.map((c) => c.n + ' (' + c.t + ')').join(', ')}.</p>` : ''}
    <section class="sec">
      <h2>How to read the two groups</h2>
      ${data.META.groupsHow.map((p) => html`<p>${p}</p>`)}
    </section>
    <div class="note">${data.META.groupsNote}</div>`;
}
