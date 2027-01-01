// "Technical check": five facts about the price of each company, and a test of simple rules with the past.
// No forecast and no advice. The page itself says that the company figures come first.
import { FEE, FEW, HOLD, isNear, NEEDS, result, RULES, speedOf, trendOf, volumeOf } from '../calc/technical';
import type { Facts, Rule, Technical } from '../calc/technical';
import type { Context } from '../state';
import { dayText, f, pc } from '../ui/format';
import { html, type Html } from '../ui/html';

const TREND = { up: 'upward', down: 'downward', sideways: 'sideways' };
const NAMES: Record<Rule, [name: string, how: string]> = {
  up: ['Upward trend', 'Bought when the price is more than 2% above its average of 200 days'],
  down: ['Downward trend', 'Sold when the price is more than 2% below its average of 200 days'],
  fast: ['Risen fast', 'Sold when the RSI is 70 or more'],
  fell: ['Fallen fast', 'Bought when the RSI is 30 or less'],
  support: ['Near support', 'Bought when the price is at most 3% above a support level'],
};
/** The fee of the owner, % for each purchase and each sale */
const MOST = 5;
const good = (x: unknown): x is number => typeof x === 'number' && x >= 0 && x <= MOST;
const fee = ({ state }: Context) => (good(state.tech.fee) ? state.tech.fee : FEE);

/** One simple sentence from trend, nearest level and volume */
export function sentence(x: Facts) {
  const near = [isNear(x.support) ? 'support' : '', isNear(x.resistance) ? 'resistance' : ''].filter(Boolean);
  const parts = [
    ...(x.trend === undefined ? [] : [`the trend is ${TREND[trendOf(x.trend)]}`]),
    ...(x.level ? [near.length ? `the price is near ${near.join(' and ')}` : 'no support or resistance is near'] : []),
    ...(x.volume === undefined ? [] : [`trading volume is ${volumeOf(x.volume)}`]),
  ];
  if (!parts.length) return 'Not enough data.';
  const text = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts.at(-1) : parts[0]!;
  return text[0]!.toUpperCase() + text.slice(1) + '.' + (x.trend === undefined ? ' Trend: not enough data.' : '');
}

function facts(t: string, x: Facts) {
  const few = (days: number) => `Not enough data: ${x.days} of ${days} trading days`;
  const level = (k: Facts['support'], side: string) =>
    !x.level
      ? ['–', few(NEEDS.level)]
      : k
        ? [`EGP ${f(k.v)}`, `${f(k.away, 1)}% ${side} the close${isNear(k) ? ': near' : ''}`]
        : ['–', `No level found ${side} the close`];
  const rows: [string, ...string[]][] = [
    [
      'Trend',
      ...(x.trend === undefined
        ? ['–', few(NEEDS.trend)]
        : [pc(x.trend), `against the average of the last 200 days: ${TREND[trendOf(x.trend)]}`]),
    ],
    ['Nearest support', ...level(x.support, 'below')],
    ['Nearest resistance', ...level(x.resistance, 'above')],
    [
      'Speed (RSI)',
      ...(x.rsi === undefined ? ['–', few(NEEDS.rsi)] : [f(x.rsi, 0), `${speedOf(x.rsi)}, on a scale from 0 to 100`]),
    ],
    [
      'Trading volume',
      ...(x.volume === undefined
        ? ['–', x.days < NEEDS.volume ? few(NEEDS.volume) : 'No volume is known']
        : [f(x.volume * 100, 0) + '%', `last 5 days against the 60 days before: ${volumeOf(x.volume)}`]),
    ],
    [
      'Usual daily swing',
      ...(x.swing === undefined ? ['–', few(NEEDS.swing)] : [f(x.swing, 1) + '%', 'of the price, average of 14 days']),
    ],
  ];
  return html`<div class="scroll">
    <table data-facts="${t}">
      <thead>
        <tr>
          <th class="name">Fact</th>
          <th>Value</th>
          <th class="name">What it says</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(
          ([a, b, c]) =>
            html`<tr>
              <td class="name" style="white-space:normal">${a}</td>
              <td>${b}</td>
              <td class="name" style="white-space:normal">${c}</td>
            </tr>`,
        )}
      </tbody>
    </table>
  </div>`;
}

function company(c: Context, t: string, x: Technical | undefined, last: string): Html {
  return html`<article class="art" id="t-${t}">
    <h2>${c.state.get(t)?.n ?? t} (${t})</h2>
    ${
      !x
        ? html`<p class="dim">– No daily prices for this company yet.</p>`
        : x.stop
          ? html`<p class="dim">– ${x.stop}</p>`
          : html`<p style="font-size:18px" data-sentence>${sentence(x.facts)}</p>
              <p
                class="small ${x.facts.d < last ? '' : 'dim'}"
                ${x.facts.d < last ? html`style="color:var(--mid)"` : ''}
              >
                Close of ${dayText(x.facts.d)}${x.facts.d < last ? ': older than the last trading day' : ''}.
                <a href="#s-${t}">First look at the company figures</a>
              </p>
              ${facts(t, x.facts)}`
    }
  </article>`;
}

function test(c: Context): Html {
  const list = c.state.watch.flatMap((t) => {
    const x = c.data.TECH?.[t];
    return x && !x.stop ? [x] : [];
  });
  const row = (rule: Rule) => {
    const r = result(
      list.map((x) => x.past[rule]),
      rule,
      fee(c),
    );
    const says = !r.n
      ? 'No case yet'
      : !r.enough
        ? 'Too few cases: this proves nothing'
        : r.rule! > r.keep!
          ? 'In this past better than keeping. That can be chance'
          : 'In this past not better than keeping';
    return html`<tr data-rule="${rule}">
      <td class="name" style="white-space:normal;min-width:150px">
        <b>${NAMES[rule][0]}</b><br /><span class="small dim"
          >${NAMES[rule][1]}${r.on === undefined ? '' : `. True on ${f(r.on, 0)}% of the days`}</span
        >
      </td>
      <td>${r.n}</td>
      <td>${r.n ? pc(r.rule!) : '–'}</td>
      <td>${r.n ? pc(r.keep!) : '–'}</td>
      <td>${r.n ? `${r.better} of ${r.n}` : '–'}</td>
      <td class="name" style="white-space:normal;min-width:150px">${says}</td>
    </tr>`;
  };
  return html`<div class="scroll">
    <table>
      <thead>
        <tr>
          <th class="name">Rule</th>
          <th>Cases</th>
          <th style="white-space:normal">Rule, after fees</th>
          <th style="white-space:normal">Keeping the share</th>
          <th style="white-space:normal">Rule was better</th>
          <th class="name">What it shows</th>
        </tr>
      </thead>
      <tbody>
        ${RULES.map(row)}
      </tbody>
    </table>
  </div>`;
}

export function technicalPage(c: Context) {
  const { data, state } = c;
  const last = state.watch.map((t) => data.TECH?.[t]?.facts.d ?? '').reduce((a, b) => (a > b ? a : b), '');
  return html`<div class="top">
      <h1>Technical check</h1>
      <p class="dim">
        First the company figures, then this page. It only describes the price of the past. It is no forecast and no
        advice, and never the only reason for a decision. ${data.META.demo ? 'All prices here are invented.' : ''}
      </p>
    </div>
    ${state.watch.length ? state.watch.map((t) => company(c, t, data.TECH?.[t], last)) : html`<p>Add a company to your watchlist first.</p>`}
    <section class="sec" id="past-test">
      <h2 data-help="technical">Did such rules help in the past?</h2>
      <p>
        The test trades at the close of the day after the signal and looks at the result ${HOLD} trading days later. It
        uses only what was known on that day. All companies of the watchlist are counted together.
      </p>
      <div class="sl" style="max-width:360px">
        <label
          >Fee for each purchase and each sale, %<input
            id="tech-fee"
            type="number"
            min="0"
            max="${MOST}"
            step="0.05"
            value="${fee(c)}"
        /></label>
      </div>
      <p role="alert" id="tech-wrong" style="color:var(--mid);margin:8px 0 0"></p>
      <div id="tech-result" style="margin-top:14px">${test(c)}</div>
      <p class="small dim">
        Fewer than ${FEW} cases prove nothing. Cases of the same share within the ${HOLD} days count only once. Several
        companies often move together, so even ${FEW} cases say less than they seem to. Dividends and taxes are not
        included. Prices before a confirmed split are adjusted.
      </p>
      <p class="small dim">
        “Keeping the share” is the share’s average change over ${HOLD} trading days for the rules that buy, and its
        change in exactly the same days for the rules that sell. A rule that sells earns nothing meanwhile and pays both
        fees.
      </p>
    </section>`;
}

/** Saves the fee as soon as the field is left. Only the table is drawn again. */
export function listenTechnical(c: Context) {
  document.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id !== 'tech-fee') return;
    const x = el.value.trim() === '' ? NaN : +el.value;
    const wrong = !good(x);
    document.getElementById('tech-wrong')!.textContent = wrong
      ? `Not saved: enter a number from 0 to ${MOST}, for example ${FEE}.`
      : '';
    if (wrong) return;
    c.state.tech.fee = x;
    c.state.save('tech');
    document.getElementById('tech-result')!.innerHTML = test(c).text;
  });
}
