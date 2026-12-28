// "Compare my stocks": the filters of "Find stocks" over the owner's own companies. Local mode only.
import { priceEarnings } from '../calc/prices';
import type { Stock } from '../data/types';
import type { Context } from '../state';
import { f } from '../ui/format';
import { html } from '../ui/html';
import { labels, notesSection, priceDays } from './company-notes';
import { emptyPage, slide } from './widgets';

export const COMPARE = 'Compare my stocks';

export function compare(c: Context) {
  const { data, state } = c;
  if (data.META.noFigures) return emptyPage(COMPARE, data.META.noFigures);
  const F = state.filter;
  // [figure of the company, does it pass, how it is shown]. A loss gives no P/E that could pass.
  const rules: [(s: Stock) => number | null | undefined, (x: number) => boolean, (x: number) => string][] = [
    [priceEarnings, (x) => x > 0 && x <= F.pe, (x) => (x > 0 ? f(x, 1) : 'loss')],
    [(s) => s.roe, (x) => x >= F.roe, (x) => f(x, 0) + '%'],
    [(s) => (s.dps == null ? null : (s.dps / s.p) * 100), (x) => x >= F.dy, (x) => f(x, 1) + '%'],
    [(s) => s.de, (x) => x <= F.de, (x) => f(x, 2)],
  ];
  const list = state.watch
    .flatMap((t) => {
      const s = data.STOCKS[t];
      if (!s) return [];
      const q = rules.map(([figure, passes, show]) => {
        const x = s.missing ? null : figure(s);
        return x == null ? { h: '–', m: null } : { h: show(x), m: passes(x) };
      });
      const known = q.filter((x) => x.m !== null).length;
      return [{ t, s, q, known, n: q.filter((x) => x.m).length }];
    })
    // Unknown figures count neither for nor against a company
    .sort((a, b) => +!a.known - +!b.known || a.known - a.n - (b.known - b.n) || b.n - a.n || a.t.localeCompare(b.t));
  const noDebt = list.filter((x) => !x.s.missing && !x.s.bank && x.s.de == null).map((x) => x.t);
  const banks = list.filter((x) => x.s.bank).map((x) => x.t);
  return html`<div class="top">
      <h1>${COMPARE}</h1>
      <p class="dim">
        Set what you look for. The table shows which of your companies match. Only your own ${list.length}
        ${list.length === 1 ? 'company' : 'companies'}, not the whole exchange. ${priceDays(c)}
      </p>
    </div>
    <section class="panel">
      <div class="sl">
        ${slide('pe', 'Highest P/E', 4, 40, 'fl', F.pe)}${slide('roe', 'Lowest return on equity', 0, 40, 'fl', F.roe)}${slide('dy', 'Lowest dividend yield', 0, 12, 'fl', F.dy)}${slide('de', 'Highest debt to equity', 0, 2, 'fl', F.de)}
      </div>
    </section>
    <section class="panel scroll" style="margin-top:18px" data-compare>
      <table>
        <thead>
          <tr>
            <th class="name">Stock</th>
            <th>Filters met</th>
            <th>P/E</th>
            <th>Return on equity</th>
            <th>Dividend yield</th>
            <th>Debt to equity</th>
          </tr>
        </thead>
        <tbody>
          ${list.map(
            (x) =>
              html`<tr>
                <td class="name">
                  <a href="#s-${x.t}"><b>${x.t}</b></a
                  ><br /><span class="small dim" style="white-space:normal">${x.s.n}</span>${labels(x.s, state.assume)}
                </td>
                <td>${x.known ? `${x.n} of ${x.known} known` : '–'}</td>
                ${x.q.map((z) => html`<td style="color:${z.m === null ? 'var(--dim)' : z.m ? 'var(--good)' : 'var(--low)'}">${z.m === null ? '' : z.m ? '✓ ' : '✗ '}${z.h}</td>`)}
              </tr>`,
          )}
        </tbody>
      </table>
      <p class="small dim" style="margin:12px 0 0">
        A dash means that the figure is not known. It counts neither as met nor as missed.
        ${banks.length ? `The debt of banks is not comparable: ${banks.join(', ')}.` : ''}
        ${noDebt.length ? `No confirmed figure for debt: ${noDebt.join(', ')}.` : ''}
      </p>
    </section>
    ${notesSection(c)}
    <div class="note">
      This is a filter over your own companies, not a list of recommendations. Meeting more filters does not mean that a
      share is a good investment.
    </div>`;
}
