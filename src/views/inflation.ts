// Inflation beside the planner and the growth rates. Local mode only; the public demo keeps the mockup.
import { addMonths, belowInflation, isMonth, isOldMonth, needed } from '../calc/inflation';
import type { Inflation } from '../settings';
import { f } from '../ui/format';
import { html } from '../ui/html';

const NAMES = 'January February March April May June July August September October November December'.split(' ');
export const monthText = (m: string) => (isMonth(m) ? `${NAMES[+m.slice(5) - 1]} ${m.slice(0, 4)}` : 'month missing');
const thisMonth = () => new Date().toLocaleDateString('sv').slice(0, 7);
const figure = (x: Inflation) => `${x.rate}%, ${monthText(x.month)}`;

/** Beside a growth rate that is lower than inflation */
export const belowMark = (rate: number | null | undefined, x: Inflation) =>
  belowInflation(rate, x.rate)
    ? html`<br /><span class="small" style="color:var(--mid);white-space:normal">below inflation</span>`
    : '';
/** Wherever the approved growth rates are shown */
export const growthNote = (x: Inflation, here = false) =>
  html`<p class="small dim" data-growth-note>
    Growth rates are in pounds and include inflation. “Below inflation” means lower than ${figure(x)}: at such a rate
    the profit loses buying power. It changes no model value and no signal.
    ${here ? 'The inflation figure can be changed further down.' : html`<a href="#planner">Change the inflation figure</a>`}
  </p>`;

/** The figure itself, its month and source, what it means, and whether it is still new */
export function inflationPanel(amount: number, x: Inflation, now = thisMonth()) {
  // The figure of a month is published in the next one
  const recent = Array.from({ length: 24 }, (_, i) => addMonths(now, -i - 1));
  const months = recent.includes(x.month) ? recent : [x.month, ...recent];
  return html`<div id="inflation">
    <h3 data-help="inflation" style="margin-top:22px">Worth in today’s money</h3>
    <p>
      To buy after one year as much as today with EGP ${f(amount, 0)}, you need
      <b>EGP ${f(needed(amount, x.rate), 0)}</b> at ${x.rate}% inflation. “In today’s money” is the end value divided by
      ${f(1 + x.rate / 100, 3)}.
    </p>
    <p class="small dim">
      This is past inflation (${monthText(x.month)}, ${x.source || 'source missing'}), not a forecast. Prices can rise
      faster or more slowly in the coming year.
    </p>
    ${isOldMonth(x.month, now) ? html`<p style="color:var(--mid)" data-old-inflation><b>This inflation figure is older than two months.</b> A newer one should be published. Please enter it here.</p>` : ''}
    <div class="sl">
      <label
        >Inflation to compare, %<input
          id="inflation-rate"
          type="number"
          min="0"
          max="100"
          step="0.1"
          value="${x.rate}"
          data-inflation="rate" /></label
      ><label
        >Month of this figure<select id="inflation-month" data-inflation="month">
          ${months.map((m) => html`<option value="${m}" ${m === x.month ? 'selected' : ''}>${monthText(m)}</option>`)}
        </select></label
      ><label
        >Source<input id="inflation-source" type="text" maxlength="80" value="${x.source}" data-inflation="source"
      /></label>
    </div>
  </div>`;
}
