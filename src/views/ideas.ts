import { priceEarnings } from '../calc/prices';
import type { Stock } from '../data/types';
import type { Context } from '../state';
import { f } from '../ui/format';
import { html } from '../ui/html';
import { emptyPage, slide } from './widgets';

export function ideas({ data, state }: Context) {
  if (data.META.noFigures) return emptyPage('Find stocks', data.META.noFigures);
  const F = state.filter;
  // [figure of the company, does it pass, how it is shown]
  const rules: [(s: Stock) => number | null | undefined, (x: number) => boolean, (x: number) => string][] = [
    [priceEarnings, (x) => x <= F.pe, (x) => f(x, 1)],
    [(s) => s.roe, (x) => x >= F.roe, (x) => f(x, 0) + '%'],
    [(s) => (s.dps == null ? null : (s.dps / s.p) * 100), (x) => x >= F.dy, (x) => f(x, 1) + '%'],
    [(s) => s.de, (x) => x <= F.de, (x) => f(x, 2)],
  ];
  const l = Object.entries(data.STOCKS)
    .filter(([t]) => !state.watch.includes(t))
    .map(([t, s]) => {
      const q = rules.map(([figure, passes, show]) => {
        const x = figure(s);
        return x == null ? { h: '–', m: null } : { h: show(x), m: passes(x) };
      });
      return { t, s, q, n: q.filter((x) => x.m).length };
    })
    .sort((a, b) => b.n - a.n || a.t.localeCompare(b.t));
  return html`<div class="top">
      <h1>Find stocks</h1>
      <p class="dim">Set what you look for. The table shows which companies outside your watchlist match.</p>
    </div>
    <section class="panel">
      <div class="sl">
        ${slide('pe', 'Highest P/E', 4, 40, 'fl', F.pe)}${slide('roe', 'Lowest return on equity', 0, 40, 'fl', F.roe)}${slide('dy', 'Lowest dividend yield', 0, 12, 'fl', F.dy)}${slide('de', 'Highest debt to equity', 0, 2, 'fl', F.de)}
      </div>
    </section>
    <section class="panel scroll" style="margin-top:18px">
      <table>
        <thead>
          <tr>
            <th class="name">Stock</th>
            <th>Filters met</th>
            <th>P/E</th>
            <th>Return on equity</th>
            <th>Dividend yield</th>
            <th>Debt to equity</th>
            <th style="text-align:left">Analyst rating</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${l.map(
            (x) =>
              html`<tr>
                <td class="name">
                  <b>${x.t}</b><br /><span class="small dim" style="white-space:normal">${x.s.n}</span>
                </td>
                <td>${x.n} of 4</td>
                ${x.q.map((z) => html`<td style="color:${z.m === null ? 'var(--dim)' : z.m ? 'var(--good)' : 'var(--low)'}">${z.m === null ? '' : z.m ? '✓ ' : '✗ '}${z.h}</td>`)}
                <td style="text-align:left">${data.RATE[x.t]?.[0] ?? '–'}</td>
                <td><button data-an="${x.t}">Analyse</button></td>
              </tr>`,
          )}
        </tbody>
      </table>
      ${l.length ? '' : html`<p>All companies with data are on your watchlist.</p>`}
    </section>
    <section class="sec">
      <h2>What to check first</h2>
      ${l.map(
        (x) =>
          html`<div class="art" style="padding:14px 0">
            <b>${x.t}, ${x.s.n}</b>
            <p style="margin:4px 0 0">${x.s.risk}</p>
          </div>`,
      )}
    </section>
    <div class="note">
      This is a filter over the few companies ${data.META.source.toLowerCase()} has data for, not over the whole
      exchange, and not a list of recommendations. A dash means the figure was not found and does not count as met. Bank
      debt is not comparable, so it stays blank. ${data.META.priceNote}
    </div>`;
}
