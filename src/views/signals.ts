// The page "Test signals", only on the owner's Mac. Every signal is called "Test, not proven".
import { FEW } from '../calc/what-if';
import { EVENTS } from '../calc/what-if-events';
import {
  AFTER,
  CHECKED,
  REVIEW,
  type Condition,
  type Signal,
  type SignalCard,
  type SignalKind,
  type SignalsPage,
  type Tally,
} from '../calc/signals';
import { LARGE_SHARE } from '../calc/planner';
import type { Context } from '../state';
import { dayText, f } from '../ui/format';
import { html, type Html } from '../ui/html';
import { signed } from './what-if';

const TEST = 'Test, not proven';
const KIND: Record<SignalKind, string> = { buy: 'Check buying', sell: 'Check selling', hold: 'Hold' };
const TITLE = (c: Context): Record<Condition['id'], string> => ({
  price: 'Price at or below my lower limit',
  profit: 'Newest profit not below one year before, and no loss',
  debt: 'Debt within my limit, and dividend covered',
  event: 'The event is not expected to hurt it',
  size: `After buying: company below ${LARGE_SHARE}%, sector below ${f(c.state.reserve.sector, 0)}%`,
  cash: 'Cash reserve reaches my target',
  worse: 'Newest profit below one year before, or a loss',
  reason: 'My own reason for selling has happened',
  dear: 'Price at or above my upper limit',
  hurts: 'The event is expected to hurt it, at least “medium” sure',
});

function condition(c: Context, x: Condition): Html {
  const [sign, word, colour] =
    x.ok === undefined
      ? ['?', 'missing', 'var(--mid)']
      : x.ok
        ? ['✓', 'met', x.mark ? 'var(--mid)' : 'var(--good)']
        : ['✗', 'not met', 'var(--low)'];
  return html`<li data-condition="${x.id}" data-ok="${x.ok ?? 'missing'}">
    <b style="color:${colour}">${sign} ${word}</b> ${TITLE(c)[x.id]}<br /><span
      class="small ${x.ok === undefined || x.mark ? '' : 'dim'}"
      >${x.ok === undefined ? 'Missing: ' : ''}${x.text}${x.mark ? '. This counts as met, but look at it yourself.' : ''}</span
    >
  </li>`;
}
function conditions(c: Context, x: Pick<SignalCard, 'buy' | 'sell'>) {
  const count = (l: Condition[]) => `${l.filter((y) => y.ok).length} of ${l.length} met`;
  return html`<div class="two">
    <div>
      <h4>Check buying: all needed, ${count(x.buy)}</h4>
      <ul class="wi-list">
        ${x.buy.map((y) => condition(c, y))}
      </ul>
    </div>
    <div>
      <h4>Check selling: two needed, one of them from the first two, ${count(x.sell)}</h4>
      <ul class="wi-list">
        ${x.sell.map((y) => condition(c, y))}
      </ul>
    </div>
  </div>`;
}
const eventText = (x: { e: Signal['e']; d: string }) => `${EVENTS[x.e].name}, ${dayText(x.d)}`;

function card(c: Context, x: SignalCard) {
  const s = x.saved;
  return html`<article class="panel" data-signal-of="${x.t}" style="margin-top:14px">
    <h3 style="margin-top:0">${x.n} (${x.t})</h3>
    ${
      s
        ? html`<p data-test-signal="${s.kind}">
            <span class="tag test-tag">${TEST}</span> <b>${KIND[s.kind]}</b><br /><span class="small"
              >Close of ${dayText(s.at)}: EGP ${f(s.p)}. Event: ${eventText(s)}.</span
            >
          </p>`
        : html`<p class="dim">No test signal now.</p>`
    }
    ${x.waits ? html`<p>The test signal for “${eventText(x.waits)}” comes with the close of the third trading day after it.</p>` : ''}
    ${x.large ? html`<p style="color:var(--mid)" data-large><b>Too large:</b> ${f(x.large, 0)}% of my shares, more than ${LARGE_SHARE}%. This is a warning of its own, no signal.</p>` : ''}
    <details id="sg-${x.t}">
      <summary>${s ? `The conditions on ${dayText(s.at)}` : 'The conditions as they are today'}</summary>
      ${conditions(c, s ?? x)}
      ${
        x.reason.known
          ? html`<p style="margin-bottom:4px"><b>My own reason for selling, from the diary</b></p>
              <p style="white-space:pre-line;overflow-wrap:anywhere">${x.reason.text}</p>
              <button data-signal-reason="${x.reason.happened ? 'undo' : 'happened'}" data-t="${x.t}">
                ${x.reason.happened ? 'Take back: it has not happened' : 'Yes, this has happened'}
              </button>
              ${s ? html`<p class="small dim">Your answer counts for the next signal. A saved one never changes.</p>` : ''}`
          : html`<p class="small dim">
              No reason for selling is written in the <a href="#diary">Investment diary</a> yet.
            </p>`
      }
    </details>
  </article>`;
}

/** The number of cases stands directly beside every result, as long as it is small */
function sum(kind: 'buy' | 'sell', x: Tally) {
  return html`<li data-tally="${kind}">
    <b>${KIND[kind]}:</b> ${
      x.n
        ? html`${signed(x.net)} on average after fees, simply holding ${signed(x.hold)}
            <b style="color:var(--mid)">(${x.n} ${x.n === 1 ? 'case' : 'cases'}${x.n < FEW ? ', too few' : ''})</b>.
            Better in ${x.better} of ${x.n}.`
        : 'no finished check yet.'
    }
  </li>`;
}
function outcome(x: SignalsPage['saved'][number]) {
  if (x.back) return 'not counted, the event was taken back';
  if (x.kind === 'hold') return 'nothing to compare';
  const once = x.again ? html`<br /><span class="small">not counted again within 20 trading days</span>` : '';
  if (!x.end) return html`open${once}`;
  const good = x.end.net > x.end.hold;
  return html`<b style="color:${good ? 'var(--good)' : 'var(--low)'}">${good ? 'better' : 'not better'}</b><br /><span
      class="small"
      >${signed(x.end.net)}, holding ${signed(x.end.hold)}, ${dayText(x.end.d)}</span
    >${once}`;
}
function checks(p: SignalsPage) {
  return html`<section class="panel" id="signals-checks" style="margin-top:18px">
    <h2>What became of the test signals</h2>
    <ul class="wi-list">
      ${sum('buy', p.buy)} ${sum('sell', p.sell)}
    </ul>
    <p data-review>
      ${
        p.review.due
          ? html`<b>The review can begin.</b> The words “${TEST}” stay until you decide.`
          : html`The rules are looked at again on ${dayText(REVIEW.day)}, or after ${REVIEW.checks} finished checks from
            at least ${REVIEW.companies} companies, whichever is later.`
      }
      So far: ${p.review.n} finished, from ${p.review.from} ${p.review.from === 1 ? 'company' : 'companies'}. Nothing
      changes by itself.
    </p>
    ${
      p.saved.length
        ? html`<details id="signals-all">
            <summary>All saved test signals: ${p.saved.length}</summary>
            <div class="scroll">
              <table>
                <thead>
                  <tr>
                    <th class="name">Company and day</th>
                    <th class="name">${TEST}</th>
                    <th class="name">After ${CHECKED} trading days</th>
                  </tr>
                </thead>
                <tbody>
                  ${[...p.saved].reverse().map(
                    (x) =>
                      html`<tr>
                        <td class="name" style="white-space:normal">
                          ${x.t}, ${dayText(x.at)}<br /><span class="small dim">EGP ${f(x.p)}. ${eventText(x)}</span>
                        </td>
                        <td class="name" style="white-space:normal">${KIND[x.kind]}</td>
                        <td class="name" style="white-space:normal">${outcome(x)}</td>
                      </tr>`,
                  )}
                </tbody>
              </table>
            </div>
          </details>`
        : html`<p class="dim">
            Nothing is saved yet. Signals come only after an event that you confirm on “What if?”.
          </p>`
    }
    <p class="small dim">
      How it is checked: the trade is counted at the next close, for ${CHECKED} trading days, with your fee for buying
      and for selling. “Check buying” is compared with the average of all periods of ${CHECKED} trading days of the same
      share, “Check selling” with the same ${CHECKED} days. Without dividends.
    </p>
  </section>`;
}

export function signals(p: SignalsPage, c: Context) {
  const own = p.cards[0]?.buy.find((x) => x.id === 'cash');
  return html`<div class="top">
      <h1>Test signals</h1>
      <p>
        <span class="tag test-tag">${TEST}</span> Signals from my own fixed rules. They can be wrong and are no advice.
      </p>
      <p class="dim">Only on this Mac. Not on the iPhone and not in notices.</p>
    </div>
    <section class="panel" id="signals-past" style="border-color:var(--mid)">
      <h2>The test with past prices</h2>
      ${p.past.length ? p.past.map((x) => html`<p>${x}</p>`) : html`<p>Its result is not stored on this computer.</p>`}
    </section>
    <section class="panel" id="signals-own" style="margin-top:18px">
      <h2>What the rules need from me</h2>
      <form data-signal-form novalidate>
        <div class="sl">
          <label
            >Amount I would buy for, in EGP<input
              name="amount"
              type="number"
              inputmode="decimal"
              min="0"
              step="any"
              value="${p.amount ?? ''}"
          /></label>
        </div>
        <div class="row" style="margin-top:12px">
          <button class="go">Save amount</button><span role="status"></span>
        </div>
      </form>
      <p style="margin-bottom:0">
        ${p.amount ? '' : html`<b style="color:var(--mid)">The amount is missing</b>, so “Check buying” cannot appear. `}
        ${own ? (own.ok === undefined ? html`<b style="color:var(--mid)">My cash reserve: ${own.text}</b>, so “Check buying” cannot appear. ` : `My cash reserve: ${own.text}. `) : ''}
        The reserve is entered on <a href="#cycle">Economic cycle</a>.
      </p>
    </section>
    <h2 style="margin-top:26px">My companies</h2>
    <p class="small dim">
      A signal is calculated once, with the close of trading day ${AFTER} after a confirmed event. If a figure is
      missing, it is “Hold”.
    </p>
    ${p.cards.length ? p.cards.map((x) => card(c, x)) : html`<p>Add a company to your watchlist first.</p>`}
    <p class="small dim" style="margin-top:14px">Gold: always “Hold”. Oil: no signal. For banks, debt is left out.</p>
    ${checks(p)}`;
}
