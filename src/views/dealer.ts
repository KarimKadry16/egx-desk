// "What a dealer would pay": a second line below the world price, only a part of "My gold and silver"
import {
  checkPurity,
  dealerLines,
  dealerTotal,
  keyOf,
  OLD_DAYS,
  READY,
  readyOf,
  SOURCE_MAX,
  type DealerLine,
} from '../calc/dealer';
import { purity, type Currency, type Item, type Piece } from '../calc/metals';
import type { Context } from '../state';
import { dayText, f, pc } from '../ui/format';
import { html, link, type Html } from '../ui/html';
import { pieces, signed, sum } from './my-metals';

/** The copy for another person counts in pounds, all others in euros */
export const dealerCurrency = ({ data }: Context): Currency => (data.META.sender ? 'EGP' : 'EUR');
const today = ({ data }: Context) => data.cpi?.today ?? '';
const WORD = { EUR: 'euros', EGP: 'pounds' } as const;

/** Choice of a ready-made piece. It fills in kind, purity and grams. */
export const readyChoice = (p: Partial<Piece>, mark: Html) => {
  const chosen = readyOf(p)?.id;
  const group = (title: string, kind: Piece['kind']) =>
    html`<optgroup label="${title}">
      ${READY.filter((x) => x.kind === kind).map((x) => html`<option value="${x.id}" ${x.id === chosen ? 'selected' : ''}>${x.name}</option>`)}
    </optgroup>`;
  return html`<label
    >Ready-made piece<select ${mark}>
      <option value="">No, I enter it myself</option>
      ${group('Bars', 'bar')} ${group('Coins', 'coin')}
    </select></label
  >`;
};

export function purityHint(p: Piece): Html | '' {
  const x = checkPurity(p);
  if (!x) return '';
  return html`<p style="color:var(--mid);margin:12px 0 0" data-purity>
    <b>Please check the purity.</b> ${f(p.g)} g is the weight of this coin: ${x.name}. It is not pure gold, but
    ${purity(x as unknown as Piece).name.replace('Gold, ', '')}. Nothing was changed.
  </p>`;
}

const difference = (dealer: number, world: number, cur: Currency) =>
  html`<b>${signed(dealer - world, cur)}</b> (${pc((dealer / world - 1) * 100)}) against the world price`;
const missing = (x: DealerLine) =>
  x.old
    ? `the price of ${dayText(x.price!.d)} is older than ${OLD_DAYS} days`
    : x.price
      ? 'no world price'
      : 'no dealer price entered';

/** The second line of one entry */
export function dealerLine(c: Context, item: Item, list: Item[]) {
  const cur = dealerCurrency(c);
  const x = dealerLines(list, c.state.dealer, cur, today(c)).find((y) => y.key === keyOf(item.p))!;
  const world = item.now[cur]?.value;
  const all = x.dealer === undefined ? undefined : x.price!.p * item.p.n;
  return html`<p style="margin:12px 0 0" data-dealer>
    What a dealer would pay:
    ${
      all === undefined
        ? html`<b>–</b> (${missing(x)})`
        : html`<b>${sum(all, cur)}</b
            >${world === undefined ? ' (no world price to compare)' : html`, ${difference(all, world, cur)}`}.
            <span class="small dim">${x.price!.source}, ${dayText(x.price!.d)}</span>`
    }
  </p>`;
}

/** One price for each kind of piece, the total, and the links */
export function dealerPart(c: Context, list: Item[]) {
  if (!list.length) return '';
  const cur = dealerCurrency(c);
  const lines = dealerLines(list, c.state.dealer, cur, today(c));
  const t = dealerTotal(lines);
  const row = (x: DealerLine) =>
    html`<form class="sl" data-dealer-form="${x.key}" id="dealer-${x.key}" novalidate style="margin-top:16px">
      <p style="grid-column:1/-1;margin:0">
        <b>${x.name}</b>, ${pieces(x.n)}:
        ${x.dealer === undefined ? html`– <span style="color:var(--mid)">(${missing(x)})</span>` : sum(x.dealer, cur)}${x.dealer !== undefined && x.world !== undefined ? html`, ${difference(x.dealer, x.world, cur)}` : ''}
      </p>
      <label
        >Price for one piece, in ${WORD[cur]}<input
          name="p"
          type="number"
          min="0"
          step="any"
          inputmode="decimal"
          value="${x.price?.p ?? ''}"
      /></label>
      <label>Date of the price<input name="d" type="date" max="${today(c)}" value="${x.price?.d ?? today(c)}" /></label>
      <label>Dealer or source<input name="source" maxlength="${SOURCE_MAX}" value="${x.price?.source ?? ''}" /></label>
      <div class="row" style="align-self:end">
        <button aria-label="Save price: ${x.name}">Save price</button><span role="status"></span>
      </div>
    </form>`;
  return html`<section class="panel" id="dealer" style="margin-top:18px">
    <h3 style="margin-top:0">What a dealer would pay</h3>
    <p data-dealer-total>
      ${
        t.used
          ? html`<b style="font-size:20px">${sum(t.dealer, cur)}</b>, world price ${sum(t.world, cur)}:
              ${difference(t.dealer, t.world, cur)}.`
          : html`<b>–</b> No usable price is entered yet.`
      }
      ${t.left.length ? html`<br /><span style="color:var(--mid)">Left out of both sums: ${t.left.map((x) => `${x.name} (${missing(x)})`).join('; ')}.</span>` : ''}
    </p>
    <p class="small dim">
      Enter what a dealer pays for one piece (“Ankauf”). One price counts for all your pieces of the same kind. After
      ${OLD_DAYS} days it is not used any more. The comparison uses the newest world price, which can be from another
      day. An empty price removes the entry.
    </p>
    ${
      c.dealers?.length
        ? html`<ul class="wi-list">
            ${c.dealers.map((x) => html`<li>${link(x.name, x.url)}: ${x.what}</li>`)}
          </ul>`
        : ''
    }
    ${lines.map(row)}
  </section>`;
}
