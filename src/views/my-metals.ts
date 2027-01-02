// "My gold and silver" and the totals with the shares, both on "My portfolio". Never on the iPhone.
import {
  CURRENCIES,
  inCurrency,
  items,
  KINDS,
  PURITY,
  purity,
  totals,
  type Currency,
  type Item,
  type Metal,
} from '../calc/metals';
import { readyOf } from '../calc/dealer';
import { gains, newest, type Index } from '../calc/real';
import type { Context } from '../state';
import { dayText, f, pc } from '../ui/format';
import { html, link, type Html } from '../ui/html';
import { colour, inflationNote, usable, WHY } from './gain-parts';
import { dealerLine, dealerPart, purityHint, readyChoice } from './dealer';
import { monthText } from './inflation';

const LAND = { EUR: 'Austria', EGP: 'Egypt' } as const;
export const IN = { EUR: 'in euros', EGP: 'in Egyptian pounds' } as const;
/** Euros with cents, pounds without piastres */
export const sum = (x: number, cur: Currency, digits = cur === 'EUR' ? 2 : 0) =>
  (cur === 'EUR' ? '€' : 'EGP ') + f(x, digits);
export const signed = (x: number, cur: Currency) => (x > 0 ? '+' : x < 0 ? '-' : '') + sum(Math.abs(x), cur);

/** The iPhone does not get this part of the data */
export const hasMetals = ({ data }: Context) => !!data.METALS;
export const metalItems = (c: Context, index: Record<Currency, Index>) =>
  hasMetals(c) ? items(c.state.metals, c.data.markets, index) : [];

/** The own pieces with the price indexes: euros with that of Austria, once the owner has accepted it, pounds with that of Egypt */
export function ownMetals(c: Context) {
  const euro = c.data.cpiEuro;
  const waits = !euro?.approved;
  const index: Record<Currency, Index> = {
    EUR: waits || !euro ? {} : usable(euro),
    EGP: c.data.cpi ? usable(c.data.cpi) : {},
  };
  return { list: metalItems(c, index), index, last: { EUR: newest(index.EUR), EGP: newest(index.EGP) }, waits };
}

const NAMES: Record<Metal, string> = { gold: 'Gold', silver: 'Silver' };
/** One total for each currency. Pounds and euros are never added. */
export function totalPanel({ data }: Context, shares: number, list: Item[], left: string[]) {
  if (!list.length) return '';
  const m = data.markets;
  const box = ({ cur, shares, metals, sum: all }: ReturnType<typeof totals>[number]) => {
    const known = [
      ...(shares ? [{ id: 'shares', name: 'Shares', value: shares }] : []),
      ...metals.filter((x) => x.known).map((x) => ({ ...x, name: NAMES[x.id] })),
    ];
    const missing = [
      ...(cur === 'EGP' && left.length ? [`shares of ${left.join(', ')}`] : []),
      ...metals
        .filter((x) => x.missing)
        .map((x) => `${NAMES[x.id]} (${m[x.id].rows.length ? 'no exchange rate' : 'no price'})`),
    ];
    return html`<div data-sum="${cur}">
      <h3 style="margin:12px 0 0">${CURRENCIES[cur]}</h3>
      <p style="font-size:26px;font-weight:700;margin:4px 0 8px">${known.length ? sum(all, cur, 0) : '–'}</p>
      ${
        known.length > 1
          ? html`<table>
              <thead>
                <tr>
                  <th class="name">Part</th>
                  <th>Of all</th>
                  <th>${CURRENCIES[cur]}</th>
                </tr>
              </thead>
              <tbody>
                ${known.map(
                  (x) =>
                    html`<tr data-part="${x.id}">
                      <td class="name">${x.name}</td>
                      <td>${f((x.value / all) * 100, 1)}%</td>
                      <td>${f(x.value, 0)}</td>
                    </tr>`,
                )}
              </tbody>
            </table>`
          : known.length
            ? html`<p class="dim">Only ${known[0]!.name.toLowerCase()}.</p>`
            : ''
      }
      ${missing.length ? html`<p style="color:var(--mid);margin:8px 0 0" data-left>Left out of this total: ${missing.join('; ')}.</p>` : ''}
    </div>`;
  };
  return html`<section class="panel" id="all-total">
    <h2>Total in each currency</h2>
    <p class="dim">
      Pounds and euros are never added. Gold and silver count in the currency you paid in, at the world price.
    </p>
    <div class="two">${totals(shares, list, left.length > 0).map(box)}</div>
  </section>`;
}

export const pieces = (n: number) => `${n} ${n === 1 ? 'piece' : 'pieces'}`;
export const unpaidText = (n: number) =>
  `${pieces(n)} without a purchase price: counted in grams and value, not in the gain.`;
const NO_REAL = {
  date: 'without a date of purchase',
  new: 'bought in or after the newest month of the price index',
  index: 'without a price index for a month that is needed',
};
/** Which pieces are in the gain, but not in the gain after inflation. While the index waits, only the missing dates. */
export function noReal(x: ReturnType<typeof inCurrency>, waits: boolean) {
  const list = x.noReal.filter((y) => !waits || y.why === 'date');
  return list.length
    ? `Not in the gain after inflation: ${list.map((y) => `${pieces(y.n)} ${NO_REAL[y.why]}`).join('; ')}.`
    : '';
}

const tile = (name: string, big: Html | string, small: string, id: string) =>
  html`<div data-metal-total="${id}"><span>${name}</span><b>${big}</b><span>${small}</span></div>`;
type Gain = { amount: number; pct: number | null } | null;
const gainTile = (name: string, g: Gain, cur: Currency, id: string) =>
  tile(
    name,
    g ? html`<span style="color:${colour(g.amount)};font-size:inherit">${pc(g.pct ?? 0)}</span>` : '–',
    g ? signed(g.amount, cur) : 'not available',
    id,
  );

/** All purchases in one currency. Euros and pounds are never added here. */
function group(c: Context, list: Item[], cur: Currency, index: Index, waits: boolean) {
  const x = inCurrency(list, cur);
  if (!x.list.length) return '';
  const last = newest(index);
  const { all } = x;
  return html`<div data-group="${cur}">
    <h3 style="margin:18px 0 6px">Bought ${IN[cur]}</h3>
    <div class="facts">
      ${tile('Value at world price', x.list.length > x.unknown ? sum(x.value, cur) : '–', `${x.list.length} ${x.list.length === 1 ? 'entry' : 'entries'}`, 'value')}
      ${gainTile('Gain', all.price, cur, 'price')}
      ${gainTile(last ? `Real gain, in money of ${monthText(last)}` : 'Real gain after inflation', all.real, cur, 'real')}
    </div>
    ${all.price ? html`<p>Paid ${sum(all.cost, cur)}, worth ${sum(all.value, cur)} today. ${x.unpaid ? 'Only pieces with a purchase price.' : ''}</p>` : ''}
    ${x.unknown ? html`<p style="color:var(--mid)">Without a value today: ${x.unknown}. The reason is shown at the entry.</p>` : ''}
    ${x.unpaid ? html`<p style="color:var(--mid)" data-no-gain>${unpaidText(x.unpaid)}</p>` : ''}
    ${noReal(x, waits) ? html`<p style="color:var(--mid)" data-no-real>${noReal(x, waits)}${all.real ? ` The gain after inflation covers purchases for ${sum(all.covered, cur)}.` : ''}</p>` : ''}
    ${
      waits
        ? html`<div class="note" data-waits>
            <b>The price index of Austria waits for your check,</b> so no real gain in euros is shown yet. See “Price
            index of Austria to check” further down.
          </div>`
        : x.rows.length
          ? inflationNote(last, c.data.cpi?.today ?? '', LAND[cur], html`data-note="${cur}"`)
          : ''
    }
  </div>`;
}

const field = (label: string, input: Html) => html`<label>${label}${input}</label>`;
type At = { i: number } | undefined;
/** The same fields for a new entry and for changing one */
function fields(p: Partial<Item['p']>, today: string, at: At) {
  const mark = (k: string) =>
    at ? html`data-piece="${at.i}" data-k="${k}" id="piece-${at.i}-${k}"` : html`name="${k}"`;
  const options = (list: readonly (readonly [string, string])[], chosen: string) =>
    list.map(([id, name]) => html`<option value="${id}" ${id === chosen ? 'selected' : ''}>${name}</option>`);
  const number = (k: 'n' | 'g' | 'paid' | 'making' | 'tax', must = false) =>
    html`<input
      type="number"
      min="${k === 'n' ? 1 : 0}"
      step="${k === 'n' ? 1 : 'any'}"
      inputmode="decimal"
      value="${p[k] ?? ''}"
      ${mark(k)}
      ${must ? 'required' : ''}
    />`;
  return html`<div class="sl">
    ${readyChoice(p, mark('type'))}
    ${field(
      'Kind',
      html`<select ${mark('kind')}>
        ${options(Object.entries(KINDS), p.kind ?? 'coin')}
      </select>`,
    )}
    ${field(
      'Metal and purity',
      html`<select ${mark('what')}>
        ${options(
          PURITY.map((x) => [x.id, x.name]),
          p.what ?? 'g24',
        )}
      </select>`,
    )}
    ${field('Number of equal pieces', number('n', true))} ${field('Grams of one piece', number('g', true))}
    ${field(
      'Currency of the purchase',
      html`<select ${mark('cur')}>
        ${options(Object.entries(CURRENCIES), p.cur!)}
      </select>`,
    )}
    ${field('Date of purchase', html`<input type="date" min="1950-01-01" max="${today}" value="${p.d ?? ''}" ${mark('d')} />`)}
    ${field('Total paid, all pieces', number('paid'))} ${field('Of this, making charges', number('making'))}
    ${field('Of this, tax', number('tax'))}
  </div>`;
}

function entry(c: Context, item: Item, waits: boolean, list: Item[]) {
  const { p, i, now, value, row } = item;
  const m = c.data.markets;
  const { cur } = p;
  const { name, part } = purity(p);
  const at = now[cur];
  const g = row && gains([row]);
  const extra = [p.making && `making charges ${sum(p.making, cur)}`, p.tax && `tax ${sum(p.tax, cur)}`].filter(Boolean);
  const why = !now.price
    ? m[now.metal].missing
    : `No exchange rate for ${dayText(now.price[0])}. ${(cur === 'EUR' ? m.euro : m.pound).missing ?? ''}`;
  const real =
    g?.real && row?.real
      ? html`<b>${pc(g.real.pct!)}</b>. Prices in ${LAND[cur]} rose by ${f(row.real.rise, 1)}% since the purchase.`
      : html`<b>–</b> (${waits && p.d ? 'the price index waits for your check' : WHY[row?.why ?? 'index']}).`;
  return html`<details id="piece-${i}">
    <summary>
      ${readyOf(p)?.name ?? `${KINDS[p.kind]}, ${name}`}, ${p.n > 1 ? `${p.n} × ` : ''}${f(p.g, p.g % 1 ? 2 : 0)} g:
      ${value === undefined ? '–' : sum(value, cur)}${g?.price ? ` (${pc(g.price.pct!)})` : ''}
    </summary>
    <div class="panel" style="margin-top:12px">
      ${fields(p, c.data.cpi?.today ?? '', { i })}
      <p style="margin:12px 0 0" data-result>
        ${
          at && value !== undefined
            ? html`<b>Value at world price: ${sum(value, cur)}.</b> ${f(p.n * p.g)}
                g${part === 1 ? '' : ` × ${f(part * 100, 1)}% = ${f(now.pure)} g of pure ${now.metal}`} ×
                ${f(at.one, at.one < 10 ? 4 : 2)} ${cur === 'EUR' ? 'euros' : 'pounds'} per gram, price of
                ${dayText(now.price![0])}.`
            : html`<b>No value today.</b> ${why}`
        }
      </p>
      ${dealerLine(c, item, list)} ${purityHint(p)}
      ${
        g?.price && row
          ? html`<p style="margin:12px 0 0" data-gain-text>
              Paid
              ${sum(row.cost, cur)}${extra.length ? `, of this ${extra.join(' and ')}: these are not part of the value` : ''}.
              Gain <b>${pc(g.price.pct!)}</b> (${signed(g.price.amount, cur)}), real gain ${real}
            </p>`
          : value === undefined
            ? ''
            : html`<p style="color:var(--mid);margin:12px 0 0">
                Total paid missing. Only the value is shown, no gain.
              </p>`
      }
      <div class="row" style="margin-top:12px">
        <button data-remove-piece="${i}" aria-label="Remove entry ${i + 1}: ${name}">Remove</button>
      </div>
    </div>
  </details>`;
}

export function metalsPart(c: Context, list: Item[], index: Record<Currency, Index>, waits: boolean) {
  const m = c.data.markets;
  const used = [...new Set(list.map((x) => x.now.metal))];
  const today = c.data.cpi?.today ?? '';
  const rate = list.find((x) => x.p.cur === 'EUR' && x.now.EUR)?.now.EUR?.rate;
  const cur: Currency = c.data.META.sender ? 'EGP' : 'EUR';
  return html`<section id="metals" style="margin-top:30px">
    <h2 data-help="metals" style="display:inline-block;margin:0 0 8px">My gold and silver</h2>
    <p class="dim">
      “Value at world price” is what the pure metal costs on the world market. A dealer usually pays less, and making
      charges are not paid back.
    </p>
    ${used.map((id) =>
      m[id].rows.length
        ? html`<p class="small dim" data-price="${id}">
            ${NAMES[id]}: $${f(m[id].rows.at(-1)![1])} per ounce, closing price of ${dayText(m[id].rows.at(-1)![0])}.
            ${link(...m[id].source)}.
            ${m[id].old ? html`<span style="color:var(--mid)">Not the newest price: ${m[id].old}</span>` : ''}
          </p>`
        : html`<p style="color:var(--mid)" data-price="${id}">${NAMES[id]}: –. ${m[id].missing}</p>`,
    )}
    ${rate ? html`<p class="small dim" data-euro>One euro was $${f(rate[1], 4)} on ${dayText(rate[0])}. ${link(...m.euro.source)}.</p>` : ''}
    ${group(c, list, 'EUR', index.EUR, waits)} ${group(c, list, 'EGP', index.EGP, false)}
    ${list.length ? html`<h3 style="margin:18px 0 6px">Entries</h3>` : ''}${list.map((x) => entry(c, x, waits && x.p.cur === 'EUR', list))}
    ${dealerPart(c, list)}
    <form class="panel" data-new="metal" style="margin-top:18px">
      <h2>Add gold or silver</h2>
      <p class="small dim">
        Equal pieces bought together are one entry. For jewellery enter the grams without stones. The total paid
        includes making charges and tax. Without the total you see only the value today. Without the date there is no
        gain after inflation.
      </p>
      ${fields({ n: 1, cur }, today, undefined)}
      <div class="row" style="margin-top:14px"><button class="go">Add this</button><span role="status"></span></div>
    </form>
  </section>`;
}
