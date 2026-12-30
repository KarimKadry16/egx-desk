// World prices of gold, silver and Brent oil: a line for the first page, and a page of their own
import { gram, marketFacts, OUNCE, valueOn, type Change } from '../calc/markets';
import type { DayValue, MarketPrices, Markets, Point } from '../data/types';
import type { Context } from '../state';
import { dayText, f, pc } from '../ui/format';
import { html, link, type Html } from '../ui/html';
import { showsTradingView } from '../ui/tradingview';

const LIST = [
  { id: 'gold', name: 'Gold', more: ', 24 karat', unit: 'ounce', tv: 'TVC:GOLD' },
  { id: 'silver', name: 'Silver', more: '', unit: 'ounce', tv: 'TVC:SILVER' },
  { id: 'brent', name: 'Brent oil', more: '', unit: 'barrel', tv: 'TVC:UKOIL' },
] as const;
type Item = (typeof LIST)[number];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-12-24" as "24 Dec 26", for the chart */
const label = (d: string) => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(2, 4)}`;
export const chartPoints = (rows: DayValue[]): Point[] => rows.slice(-262).map(([d, v]) => [label(d), v]);

/** One line for the first page. The date stands only once if it is the same for all. */
export function marketLine({ data }: Context) {
  const days = new Set(LIST.map((x) => data.markets[x.id].rows.at(-1)?.[0]).filter((d) => d !== undefined));
  const one = ({ id, name, unit }: Item) => {
    const m = data.markets[id];
    const x = marketFacts(m.rows);
    if (!x) return html`<b>${name}</b> –`;
    return html`<b>${name}</b> $${f(x.last[1])} per
      ${unit}${x.day ? ` (${pc(x.day.percent)})` : ''}${days.size > 1 ? `, ${dayText(x.last[0])}` : ''}${m.old ? html` <span style="color:var(--mid)">not the newest</span>` : ''}`;
  };
  return html`<p id="market-line">
    ${days.size === 1 ? `${dayText([...days][0]!)}: ` : ''}${LIST.map((x, i) => html`${i ? ' · ' : ''}${one(x)}`)}.
    ${days.size ? '' : data.markets.gold.missing} <a href="#markets">World prices</a>
  </p>`;
}

const fact = (name: string, value: string, note: string) =>
  html`<div><span>${name}</span><b>${value}</b><span>${note}</span></div>`;
const change = (name: string, x: Change | undefined, none: string) =>
  fact(name, x ? pc(x.percent) : '–', x ? `since ${dayText(x.from[0])}` : none);

/** Price of one gram with the whole calculation, so that everybody can repeat it */
function perGram(m: Markets, id: 'gold' | 'silver', euro: boolean) {
  const last = m[id].rows.at(-1)!;
  const rates = euro ? m.euro : m.pound;
  const name = euro ? 'Euros per gram' : 'Egyptian pounds per gram';
  const rate = valueOn(rates.rows, last[0]);
  if (!rate)
    return html`<div>
      <span>${name}</span><b class="dim">–</b
      ><span>No exchange rate for this day. ${rates.missing ?? rates.old ?? ''}</span>
    </div>`;
  const shown = f(rate[1], euro ? 4 : 2);
  const meaning = euro ? `One euro was $${shown}` : `One dollar was EGP ${shown}`;
  return html`<div>
    <span>${name}</span><b>${f(gram(last[1], rate[1], euro))}</b
    ><span
      >${f(last[1])} ÷ ${OUNCE} ${euro ? '÷' : '×'} ${shown}. ${meaning} on ${dayText(rate[0])}.
      ${link(...rates.source)}</span
    >
  </div>`;
}

function prices(c: Context, { id, name, more, unit, tv }: Item) {
  const m = c.data.markets;
  const p: MarketPrices = m[id];
  const x = marketFacts(p.rows);
  const head = html`<h2>${name}${more}</h2>`;
  const live: Html | string = showsTradingView(c.data)
    ? html`<details id="tv-${id}">
        <summary>Chart from TradingView, only for viewing</summary>
        <div class="tv" data-tv="${tv}"></div>
      </details>`
    : '';
  if (!x)
    return html`<section class="panel" data-market="${id}" style="margin:18px 0">
      ${head}
      <p style="font-size:28px;font-weight:700;margin:8px 0">–</p>
      <p class="dim" style="margin-bottom:0">${p.missing}</p>
      ${live}
    </section>`;
  const span = x.short ? `since ${dayText(x.short)}` : '12 months';
  return html`<section class="panel" data-market="${id}" style="margin:18px 0">
    ${head}
    <p style="font-size:28px;font-weight:700;margin:8px 0 0">$${f(x.last[1])} per ${unit}</p>
    <p class="small dim">Closing price of ${dayText(x.last[0])}. ${link(...p.source)}. ${p.note ?? ''}</p>
    ${p.old ? html`<p style="color:var(--mid)">Not the newest price: ${p.old}</p>` : ''}
    ${id === 'brent' ? '' : html`<div class="facts" data-gram>${perGram(m, id, true)}${perGram(m, id, false)}</div>`}
    <div class="facts">
      ${change('One day', x.day, 'only one day so far')}${change('One month', x.month, 'no price from that time')}
      ${change('One year', x.year, 'no price from that time')}
      ${fact(`Highest, ${span}`, '$' + f(x.high[1]), dayText(x.high[0]))}
      ${fact(`Lowest, ${span}`, '$' + f(x.low[1]), dayText(x.low[0]))}
    </div>
    <svg class="chart" id="m-${id}" role="img" aria-label="${name}, closing prices in dollars per ${unit}"></svg>
    <p class="small dim" style="margin:8px 0 0">
      Closing prices in dollars per ${unit}. Changes, highest and lowest are in dollars too.
    </p>
    ${live}
  </section>`;
}

export function markets(c: Context) {
  const { load } = c.data.markets;
  const requests = load?.count === 1 ? 'request' : 'requests';
  return html`<div class="top"><h1>Gold, silver, oil</h1></div>
    <p>
      World price for 24 karat gold, not a shop price in Egypt. Shops add making charges, tax and their own profit, and
      usually pay less when they buy.
    </p>
    ${
      load?.count
        ? html`<div class="row" id="market-load" style="margin:0 0 12px">
            ${load.why ? html`<p class="small dim" style="margin:0">Newer prices wait: ${load.why}</p>` : html`<button data-step="markets">Load these prices now (${load.count} ${requests})</button>`}
          </div>`
        : ''
    }
    ${LIST.map((x) => prices(c, x))}
    <p class="small dim">
      One troy ounce is ${OUNCE} grams. Information only: no forecast, and no advice to buy or sell.
    </p>`;
}
