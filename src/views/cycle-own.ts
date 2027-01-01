// "Economic cycle" on the owner's Mac: own figures beside the questions, cash reserve, and shares by sector.
// Nothing of this is in the demo, on the iPhone, in the copy for Windows, in notices or in shared files.
import {
  cheap,
  companies,
  dear,
  debt,
  dividends,
  fromInside,
  parts,
  profit,
  real,
  reacts,
  reserve,
  setOwn,
  worse,
  type Found,
  type Mine,
} from '../calc/cycle-own';
import { LARGE_SHARE } from '../calc/planner';
import type { Context, OwnCycleParts } from '../state';
import { f } from '../ui/format';
import { html, type Html } from '../ui/html';
import { priceDays } from './company-notes';
import { usable } from './gain-parts';

/** Companies of which the owner has shares now */
function owned({ state }: Context): Mine[] {
  return Object.entries(state.holdings())
    .filter(([, x]) => (x[0] ?? 0) > 0)
    .map(([t, x]) => {
      const s = state.get(t);
      return { t, ...(s ? { s } : {}), ...(s?.p ? { value: x[0]! * s.p } : {}) };
    });
}
const watched = ({ state }: Context): Mine[] => state.watch.map((t) => ({ t, s: state.get(t) }));
const names = (list: Found['yes'], show = true) =>
  list.map((x) => (x.text && show ? `${x.t} (${x.text})` : x.t)).join(', ');

/** "2 of 5 companies have …: XAAA, XBBB." and below it what is missing */
function count(x: Found, one: string, more: string, which = 'companies'): [main: string, below: string[]] {
  const known = x.yes.length + x.no.length;
  // The same reason is said once: "no confirmed figure for debt: XAAA, XBBB"
  const why = [...new Set(x.gaps.map((g) => g.why))].map(
    (w) =>
      `${w}: ${x.gaps
        .filter((g) => g.why === w)
        .map((g) => g.t)
        .join(', ')}`,
  );
  const gaps = why.length ? [`Not counted: ${why.join('; ')}.`] : [];
  if (!known) return ['No figure yet.', gaps];
  const n = x.yes.length;
  const who = known === 1 ? which.replace('companies', 'company') : which;
  return [
    `${n || 'None'} of ${known} ${who} ${n === 1 || known === 1 ? one : more}${n ? `: ${names(x.yes)}` : ''}.`,
    gaps,
  ];
}
/** Said beside an answer that counts a company with a report in another currency, or from before a merger */
const notes = (x: Found, list: Mine[]) =>
  fromInside(list)
    .filter((y) => !x.gaps.some((g) => g.t === y.t))
    .map(
      (y) =>
        `${y.t}: ${[
          ...(y.cur ? [`compared in ${y.cur}, as in its report`] : []),
          ...(y.before ? [`figures from before ${y.before}, when its number of shares changed`] : []),
        ].join('; ')}.`,
    );
const months = (x: number) => `${f(x, 1)} ${x === 1 ? 'month' : 'months'}`;

function cashAnswer({ state }: Context): [string, string[], boolean?] {
  const x = reserve(state.reserve);
  const missing = x.missing.length ? [`Not entered yet: ${x.missing.join(', ')}.`] : [];
  if (x.last === undefined) return ['No figure yet.', missing];
  const target = state.reserve.months;
  return [
    `Your reserve covers ${months(x.last)} of expenses.${target === undefined ? '' : ` Your target: ${months(target)}.`}`,
    missing,
    x.full === false,
  ];
}
function sizeAnswer(c: Context, list: Mine[]): [string, string[], boolean?] {
  const [big, sectors] = [companies(list), parts(list, { sector: c.state.reserve.sector })];
  if (!big.length) return ['No figure yet.', ['No price is loaded for your shares.']];
  const much = [...big, ...sectors].filter((x) => x.much);
  const none = list.filter((x) => !x.value).map((x) => x.t);
  return [
    much.length
      ? `Above a limit: ${much.map((x) => `${x.name} ${f(x.share, 0)}%`).join(', ')}.`
      : `No. The largest company is ${big[0]!.name} with ${f(big[0]!.share, 0)}%, the largest sector ${sectors[0]!.name} with ${f(sectors[0]!.share, 0)}%.`,
    [
      `Marked: one company above ${LARGE_SHARE}% of your shares, one sector from ${f(c.state.reserve.sector, 0)}%.`,
      ...(none.length ? [`Not counted, because no price is loaded: ${none.join(', ')}.`] : []),
    ],
    much.length > 0,
  ];
}

function figure(c: Context, q: string): [main: string, below: string[], mark?: boolean] | undefined {
  if (q === 'cash' || q === 'fill') return cashAnswer(c);
  if (q === 'cheap') {
    const x = count(
      cheap(watched(c), c.state.assume),
      'is at or below my lower limit with a profit that is not falling',
      'are at or below my lower limit with a profit that is not falling',
      'companies on your watchlist',
    );
    return x;
  }
  const list = owned(c);
  if (!list.length) return ['No figure yet.', ['No shares are entered on “My portfolio”.']];
  const { assume, filter } = c.state;
  if (q === 'size') return sizeAnswer(c, list);
  if (q === 'debt') {
    const x = debt(list, filter.de);
    const much = `more debt than ${filter.de} times`;
    const [main, below] = count(x, `has ${much} its equity`, `have ${much} their equity`);
    return [
      main,
      ['The limit is the one you chose on “Compare my stocks”.', ...notes(x, list), ...below],
      x.yes.length > 0,
    ];
  }
  if (q === 'div') {
    const x = dividends(list);
    const [main, below] = count(
      x,
      'pays more than its profit or its free cash flow',
      'pay more than their profit or their free cash flow',
    );
    const none = x.none.length ? [`No dividend: ${x.none.join(', ')}.`] : [];
    return [main, [...none, ...notes(x, list), ...below], x.yes.length > 0];
  }
  if (q === 'dear') return count(dear(list, assume), 'is at or above my upper limit', 'are at or above my upper limit');
  const nominal = 'In the currency of the report, not adjusted for inflation.';
  if (q === 'profit') {
    const x = profit(list);
    const grown = real(list, c.data.cpi ? usable(c.data.cpi) : {});
    const [more, left] = count(grown, 'grew by more than inflation', 'grew by more than inflation');
    const [main, below] = count(
      x,
      'has a higher profit than one year before',
      'have a higher profit than one year before',
    );
    return [
      main,
      [
        nominal,
        ...notes(x, list),
        ...below,
        ...(more === 'No figure yet.' ? ['More than inflation: no figure yet.'] : [more]),
        ...left,
        'Inflation: average of the price index in the months of the report, against the same months one year before.',
      ],
    ];
  }
  // “Did the company get worse, or only the price?”
  const x = worse(list);
  const [main, below] = count(x, 'has a lower profit than one year before', 'have a lower profit than one year before');
  return [main, [nominal, ...notes(x, list), ...below], x.yes.length > 0];
}

const answer: OwnCycleParts['answer'] = (c, q) => {
  const x = c.data.OWN && figure(c, q);
  if (!x) return '';
  const [main, below, mark] = x;
  return html`<div data-own="${q}">
    <p style="margin:0"><b ${mark ? html`style="color:var(--mid)"` : ''}>${main}</b></p>
    ${below.map((y) => html`<p class="small dim" style="margin:4px 0 0">${y}</p>`)}
    ${(q === 'cash' || q === 'fill') && reserve(c.state.reserve).missing.length ? html`<p class="small" style="margin:4px 0 0"><button class="link" data-to-reserve>Enter my reserve</button></p>` : ''}
  </div>`;
};

function sectorTable(c: Context, good: boolean): Html {
  const list = owned(c);
  const limit = c.state.reserve.sector;
  const all = parts(list, { sector: limit });
  const none = list.filter((x) => !x.value).map((x) => x.t);
  const of = (sector: string) => list.filter((x) => x.value && x.s!.sec === sector).map((x) => x.t);
  return html`${
    all.length
      ? html`<div class="scroll">
            <table>
              <thead>
                <tr>
                  <th class="name">Sector</th>
                  <th style="white-space:normal">Part of my shares</th>
                  <th class="name" style="white-space:normal">Usually reacts</th>
                </tr>
              </thead>
              <tbody>
                ${all.map(
                  (x) =>
                    html`<tr data-sector="${x.name}">
                      <td class="name" style="white-space:normal">
                        ${x.name}<br /><span class="small dim">${of(x.name).join(', ')}</span>
                      </td>
                      <td>
                        ${f(x.share, 1)}%${x.much ? html`<br /><span class="small" style="color:var(--mid)">from my limit on</span>` : ''}
                      </td>
                      <td class="name" style="white-space:normal">${reacts(x.name) ?? 'no general pattern'}</td>
                    </tr>`,
                )}
              </tbody>
            </table>
          </div>
          <p class="small dim">
            ${priceDays(c, (t) => list.some((x) => x.t === t))}
            ${none.length ? `Not counted, because no price is loaded: ${none.join(', ')}.` : ''} “Strongly” means in
            this phase: often more ${good ? 'upwards' : 'downwards'} than the whole market. It is a general pattern from
            large stock markets with the exceptions named above, not a forecast.
          </p>`
      : html`<p class="dim">
          ${list.length ? 'No price is loaded for your shares yet.' : html`No shares are entered on <a href="#portfolio">My portfolio</a> yet.`}
        </p>`
  }`;
}

const cashText = (c: Context) => {
  const [main, below, mark] = cashAnswer(c);
  return html`<b ${mark ? html`style="color:var(--mid)"` : ''}>${main}</b> ${below.join(' ')}`;
};
const part: OwnCycleParts['part'] = (c, good) => {
  if (!c.data.OWN) return '';
  const r = c.state.reserve;
  const field = (k: 'cash' | 'spend' | 'months', label: string) =>
    html`<label
      >${label}<input
        id="own-${k}"
        data-reserve="${k}"
        type="number"
        inputmode="decimal"
        min="0"
        step="any"
        value="${r[k] ?? ''}"
    /></label>`;
  return html`<section class="sec" id="cycle-own" ${good ? html`data-good` : ''}>
    <h2 data-help="reserve" style="display:inline-block">My reserve and my sectors</h2>
    <p class="dim">
      Only on this Mac. Not on the iPhone, not in notices and not in “Share figures”. A backup contains it, protected by
      your password.
    </p>
    <div class="two">
      <section class="panel" id="own-reserve">
        <h3>My cash reserve</h3>
        <div class="sl">
          ${field('cash', 'Cash reserve')}${field('spend', 'Expenses of one month')}${field('months', 'My target, in months')}
        </div>
        <p class="small dim">Enter both amounts in the same currency. The target is your own choice.</p>
        <p style="margin-bottom:0" aria-live="polite" id="own-result">${cashText(c)}</p>
      </section>
      <section class="panel" id="own-sectors">
        <h3>My shares by sector</h3>
        <div id="own-table">${sectorTable(c, good)}</div>
        <div class="sl">
          <label
            >Mark a sector from, %<input
              id="own-sector"
              data-reserve="sector"
              type="number"
              inputmode="decimal"
              min="1"
              max="100"
              step="any"
              value="${r.sector}"
          /></label>
        </div>
        <p class="small dim" style="margin-bottom:0">This is my own limit, not an official one.</p>
      </section>
    </div>
  </section>`;
};
/** Saves a field as soon as it is left. What is wrong is said beside it, and the old value stays saved. */
const listen: OwnCycleParts['listen'] = (c) => {
  const { data, state } = c;
  document.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('[data-to-reserve]')) return;
    const at = document.getElementById('own-reserve');
    at?.scrollIntoView({ block: 'center' });
    at?.querySelector('input')?.focus({ preventScroll: true });
  });
  document.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    const k = el.dataset?.reserve;
    if (!k || !data.OWN) return;
    const wrong = el.validity.badInput ? 'This is not a number.' : setOwn(state.reserve, k, el.value);
    const box = el.closest('.sl')!;
    box.parentElement!.querySelector('[role=alert]')?.remove();
    if (wrong) {
      const note = document.createElement('p');
      note.setAttribute('role', 'alert');
      note.style.cssText = 'color:var(--mid);margin:12px 0 0';
      note.textContent = `Not saved: ${wrong}`;
      box.after(note);
      return;
    }
    state.save('reserve');
    // Only the results are drawn again: the next field keeps its focus, and a button just pressed stays there
    for (const x of document.querySelectorAll<HTMLElement>('[data-own]'))
      x.outerHTML = html`${answer(c, x.dataset.own!)}`.text;
    document.getElementById('own-result')!.innerHTML = cashText(c).text;
    const table = document.getElementById('own-table')!;
    table.innerHTML = sectorTable(c, !!table.closest('[data-good]')).text;
  });
};
export const ownCycle: OwnCycleParts = { answer, part, listen };
