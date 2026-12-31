// "My gold" on the first page. All figures come from "My gold and silver" on "My portfolio". Never on the iPhone.
import { inCurrency, type Currency, type Item, type Metal } from '../calc/metals';
import { marketFacts, type Change } from '../calc/markets';
import type { Context } from '../state';
import { dayText, f, pc } from '../ui/format';
import { html, type Html } from '../ui/html';
import { colour, reasons } from './gain-parts';
import { monthText } from './inflation';
import { hasMetals, IN, ownMetals, signed, sum } from './my-metals';

const grams = (x: number) => `${f(x, x % 1 ? 2 : 0)} g`;
/** Shown instead of grams and money. Percentages stay. */
const HIDDEN = '•••';
const line = (name: string, value: Html | string) =>
  html`<div>
    <dt>${name}</dt>
    <dd>${value}</dd>
  </div>`;
const pieces = (n: number) => `${n} ${n === 1 ? 'piece' : 'pieces'}`;

/** One metal in one currency. Pounds and euros are never added. */
function group(c: Context, x: ReturnType<typeof inCurrency>, hide: boolean, last: string, waits: boolean) {
  const { cur, all, list } = x;
  const m = c.data.markets;
  const known = list.filter((y) => y.value !== undefined);
  const metal = list[0]!.now.metal;
  const day = known[0]?.now.price?.[0];
  const money = (v: number) => (hide ? HIDDEN : sum(v, cur));
  const why = !list[0]!.now.price
    ? m[metal].missing
    : `No exchange rate for ${dayText(list[0]!.now.price[0])}. ${(cur === 'EUR' ? m.euro : m.pound).missing ?? ''}`;
  const count = (test: (y: Item) => boolean) => list.filter(test).reduce((a, y) => a + y.p.n, 0);
  // A gift has no price. A piece with a price but without its date has no gain either.
  const [unpaid, undated] = [count((y) => !y.p.paid), count((y) => !!y.p.paid && !y.p.d)];
  const gain = (g: { amount: number; pct: number | null } | null | undefined, none: string) =>
    g
      ? html`<span style="color:${colour(g.amount)}">${pc(g.pct ?? 0)}</span>
          (${hide ? HIDDEN : signed(g.amount, cur)})`
      : html`– <span class="small dim">${none}</span>`;
  const left = all.real && all.without ? reasons(x.rows).join(', ') : '';
  const none = 'no price and date of purchase';
  const real = gain(
    all.real,
    waits ? 'the price index waits for your check' : all.price ? reasons(x.rows).join(', ') : none,
  );
  if (metal === 'silver')
    return html`<p style="margin:4px 0 0" data-gold="silver-${cur}">
      ${
        known.length
          ? html`Worth <b>${money(x.value)}</b> on ${dayText(day!)}.
              ${all.price ? html`Gain ${gain(all.price, none)}, after inflation ${real}.` : 'No gain, because price or date of purchase is missing.'}
              ${unpaid ? `${pieces(unpaid)} without a purchase price: not in the gain.` : ''}`
          : html`– <span class="small" style="color:var(--mid)">${why}</span>`
      }
    </p>`;
  return html`<div data-gold="${metal}-${cur}">
    <dl>
      ${line(day ? `Value on ${dayText(day)}` : 'Value today', known.length ? html`<b>${money(x.value)}</b>` : html`– <span class="small" style="color:var(--mid)">${why}</span>`)}
      ${
        known.length
          ? html`${line('Gain', gain(all.price, none))}
            ${line(last ? `Gain after inflation, up to ${monthText(last)}` : 'Gain after inflation', real)}`
          : ''
      }
    </dl>
    ${unpaid ? html`<p class="small dim" data-unpaid>${pieces(unpaid)} without a purchase price: counted in grams and value, not in the gain.</p>` : ''}
    ${undated ? html`<p class="small dim">${pieces(undated)} without a date of purchase: also not counted in the gain.</p>` : ''}
    ${left ? html`<p class="small dim">The gain after inflation leaves out some purchases: ${left}.</p>` : ''}
  </div>`;
}

/** Fine metal of all entries, then each currency on its own */
function part(c: Context, all: Item[], metal: Metal, hide: boolean, last: Record<Currency, string>, waits: boolean) {
  const list = all.filter((x) => x.now.metal === metal);
  if (!list.length) return '';
  const pure = list.reduce((a, x) => a + x.now.pure, 0);
  const groups = (['EUR', 'EGP'] as const).map((cur) => inCurrency(list, cur)).filter((x) => x.list.length);
  return html`<div data-metal-box="${metal}">
    <p style="margin:12px 0 4px">
      Fine ${metal}:
      <b style="font-size:22px">${hide ? HIDDEN : grams(pure)}</b
      >${groups.length === 1 ? ` · bought ${IN[groups[0]!.cur]}` : ''}
    </p>
    ${groups.map(
      (x) =>
        html`${groups.length > 1 ? html`<h3 style="margin:10px 0 0">Bought ${IN[x.cur]}</h3>` : ''}${group(c, x, hide, last[x.cur], waits && x.cur === 'EUR')}`,
    )}
  </div>`;
}

export function goldBox(c: Context) {
  if (!hasMetals(c) || !c.state.metals.length) return '';
  const { list, last, waits } = ownMetals(c);
  const hide = c.state.goldBox === 'hide';
  const gold = c.data.markets.gold;
  const x = marketFacts(gold.rows);
  const moved = (name: string, y?: Change) => `${name} ${y ? pc(y.percent) : '–'}`;
  const hasGold = list.some((y) => y.now.metal === 'gold');
  return html`<section class="panel" id="gold-box">
    <div class="row" style="justify-content:space-between;align-items:center">
      <h2 style="margin:0">${hasGold ? 'My gold' : 'My silver'}</h2>
      <button data-gold-hide aria-pressed="${hide}">Hide amounts</button>
    </div>
    ${part(c, list, 'gold', hide, last, waits)}
    ${
      hasGold
        ? html`<p class="small dim" data-gold-move>
            ${x ? html`Gold price in dollars, up to ${dayText(x.last[0])}: ${moved('one month', x.month)}, ${moved('one year', x.year)}.${x.month && x.year ? '' : ' A dash means that no price from that time is stored.'}` : ''}
            ${gold.old ? html`<span style="color:var(--mid)">Not the newest price: ${gold.old}</span>` : ''}
          </p>`
        : ''
    }
    ${part(c, list, 'silver', hide, last, waits)}
    ${list.some((y) => y.now.metal === 'silver') && c.data.markets.silver.old ? html`<p class="small" style="color:var(--mid)">Silver, not the newest price: ${c.data.markets.silver.old}</p>` : ''}
    <p style="margin:14px 0 0"><a href="#portfolio" data-to-metals>My gold and silver</a></p>
  </section>`;
}

/** The switch, and the way to the part "My gold and silver" from the link or any free place of the box */
export function listenGold({ state }: Context, render: (keep?: boolean) => void) {
  document.addEventListener('click', (e) => {
    const at = e.target as Element;
    if (at.closest('[data-gold-hide]')) {
      state.goldBox = state.goldBox === 'hide' ? 'show' : 'hide';
      state.save('goldBox');
      render(true);
      document.querySelector<HTMLElement>('[data-gold-hide]')?.focus({ preventScroll: true });
      return;
    }
    const link = at.closest('[data-to-metals]');
    if (!at.closest('#gold-box') || (!link && (at.closest('a, button') || getSelection()?.toString()))) return;
    e.preventDefault();
    addEventListener('hashchange', () => document.getElementById('metals')?.scrollIntoView(), { once: true });
    location.hash = 'portfolio';
  });
}
