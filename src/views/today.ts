// Today's prices of the whole watchlist from TradingView. Only after a click, because TradingView then sees the list.
import type { Context } from '../state';
import { html } from '../ui/html';
import { loadToday, showsTradingView } from '../ui/tradingview';

let open = false;
/** Another page was opened: the next look needs a new click */
export const closeToday = () => void (open = false);

const symbols = ({ state }: Context) => ['EGX30', ...state.watch.filter((t) => t !== 'EGX30')].map((t) => 'EGX:' + t);

export const todayPanel = (c: Context) =>
  showsTradingView(c.data)
    ? html`<section class="panel" id="today" style="margin:18px 0">
        <h2 data-help="today">Today, about 15 minutes delayed</h2>
        <p class="small dim">
          Only for viewing. All values, gains and signals still use the closing prices.
          ${open ? '' : 'After the click TradingView sees all companies of your watchlist at once.'}
        </p>
        ${open ? html`<div id="today-table"></div>` : html`<button data-today>Show today’s prices</button>`}
      </section>`
    : '';

/** After every drawing of the page: puts the table in if it was asked for */
export function fillToday(c: Context) {
  const place = document.getElementById('today-table');
  if (place) loadToday(place, symbols(c));
}
export function listenToday(render: (keep: boolean) => void) {
  document.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('[data-today]')) return;
    open = true;
    render(true);
  });
}
