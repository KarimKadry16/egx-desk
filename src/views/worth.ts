// "Was it worth it?" on "My portfolio": own shares beside the index and a bank deposit, for the same purchases
import { daysBetween, lines, worth, type Held, type Lines, type Out, type Result, type Side } from '../calc/worth';
import type { Context } from '../state';
import { dayText, f, labelTime, pc } from '../ui/format';
import { html, link } from '../ui/html';
import { colour } from './gain-parts';
import { monthText } from './inflation';
import { hasMetals } from './my-metals';
import type { Book } from './my-portfolio';

/** After so many days without a new decision the page asks whether there was one. The bank decides about every 45 days. */
const OLD_RATE = 60;
const WHY: Record<Out, string> = {
  date: 'the date is missing',
  price: 'the price paid is missing',
  new: 'bought after the last stored price',
  index: 'no index value of that day',
  deposit: 'no confirmed deposit rate for the whole time',
};
const round = (x: number) => Math.round(x * 10) / 10;
type Word = 'less than' | 'more than' | 'about as much as';
const compare = (own: number, other: number): Word =>
  round(own) === round(other) ? 'about as much as' : own > other ? 'more than' : 'less than';

/** The result in one sentence. With dividends against the deposit, without them against the index, which has none. */
export function sentence(x: Lines, index: string): string {
  const { price, total, deposit } = x;
  if (!price || !total) return '';
  const two: [Word, string][] = [
    ...(deposit ? [[compare(total.pct, deposit.pct), 'a bank deposit'] as [Word, string]] : []),
    ...(x.index ? [[compare(price.pct, x.index.pct), `the ${index}`] as [Word, string]] : []),
  ];
  const [a, b] = two;
  if (!a) return '';
  // “Lost less than a deposit” would be wrong: a deposit does not lose
  const loss = total.pct < 0;
  const say = (w: Word) => (loss ? LOSS[w] : w);
  const list =
    b && a[0] === b[0] ? `${say(a[0])} ${a[1]} and ${b[1]}` : two.map(([w, n]) => `${say(w)} ${n}`).join(', but ');
  return loss ? `Your shares lost money: ${list}.` : `Your shares gained ${list}.`;
}
const LOSS: Record<Word, string> = {
  ...{ 'less than': 'worse than', 'more than': 'better than', 'about as much as': 'about the same as' },
};

const NAME = (index: string): Record<Side, string> => ({
  ...{ total: 'My shares, with dividends', deposit: 'Bank deposit' },
  ...{ price: 'My shares, without dividends', index: `${index[0]!.toUpperCase()}${index.slice(1)}, without dividends` },
});
const percent = (r: Result | null | undefined, n: 'pct' | 'year' = 'pct') =>
  r?.[n] == null ? html`<td>–</td>` : html`<td style="color:${colour(r[n]!)}">${pc(r[n]!)}</td>`;

function table(x: Lines, index: string, id: string, sides: Side[]) {
  return html`<div class="scroll">
    <table id="${id}">
      <thead>
        <tr>
          <th class="name">Same money, same days</th>
          <th>Gain</th>
          <th>Gain, EGP</th>
          <th>Per year</th>
          <th>After inflation</th>
        </tr>
      </thead>
      <tbody>
        ${sides.map((s) => {
          const r = x[s];
          return html`<tr data-side="${s}">
            <td class="name">${NAME(index)[s]}</td>
            ${percent(r)}
            <td>${r ? f(Math.abs(r.amount) < 0.5 ? 0 : r.amount, 0) : '–'}</td>
            ${percent(r, 'year')}${percent(r?.real)}
          </tr>`;
        })}
      </tbody>
    </table>
  </div>`;
}
const many = (n: number) => `${n} ${n === 1 ? 'purchase' : 'purchases'}`;

export function worthPart(c: Context, b: Book) {
  const page = c.data.worth;
  if (!page) return '';
  const day = (d: string) => new Date(labelTime(d.split(',')[0]!, c.data.META.date)).toISOString().slice(0, 10);
  const held: Held[] = [
    ...b.counted.flatMap((x) => x.rows.map((row) => ({ t: x.t, row, end: day(x.s!.d) }))),
    ...b.list.filter((x) => !x.both).flatMap((x) => x.sold.map((row) => ({ t: x.t, row, end: row.sold!.sell.d }))),
  ];
  if (!held.length) return '';
  const { rates } = c.data.cycle.input;
  const { all, same, out, sides } = worth(held, page.closes, rates);
  const main = lines(same);
  const whole = lines(all);
  const last = same.reduce((a, x) => (x.end > a ? x.end : a), '');
  const rate = rates.reduce((a, r) => (r.d > a && r.d <= last ? r.d : a), '');
  const text = sentence(main, page.name);
  const problems = b.list.filter((x) => x.problem);
  const missing = (['index', 'deposit'] as const).filter((s) => !sides.includes(s));
  const short = (x: Lines) => x.days < 365;
  const companies = [...new Set(same.map((x) => x.t))].map((t) => ({ t, x: lines(same.filter((y) => y.t === t)) }));
  const { total } = main;
  return html`<section id="worth" class="panel" style="margin:26px 0 0">
    <h2 data-help="worth" tabindex="-1">Was it worth it?</h2>
    ${
      page.proposed
        ? html`<div class="note" id="worth-proposed">
            <b>Prepared figures: please confirm.</b> They are used only after your click.
            <ul>
              ${page.proposed.list.map((x) => html`<li>${x.text} (${x.url ? link(x.source, x.url) : x.source})</li>`)}
            </ul>
            <button data-worth-confirm="${page.proposed.seal}">These figures are right: use them</button>
          </div>`
        : ''
    }
    ${
      !text
        ? html`<p>No purchase can be compared yet. The reasons are below.</p>`
        : html`<p style="font-size:20px" data-worth-result><b>${text}</b></p>
            <p>
              ${
                total?.real
                  ? html`After inflation up to ${monthText(b.last)}
                    ${main.real < main.count ? `(${main.real} of these purchases)` : ''} your shares with dividends
                    ${round(total.real.pct) >= 0 ? 'gained' : 'lost'}
                    ${f(Math.abs(total.real.pct), 1)}%${round(total.real.pct) < 0 ? ', so you can buy less than before' : ''}.`
                  : 'After inflation nothing can be said yet: the price index has no newer month than the purchases.'
              }
            </p>
            ${table(main, page.name, 'worth-table', ['total', 'deposit', 'price', 'index'])}
            <p class="small dim" style="margin-top:10px">
              Compare the first line with the second, and the third with the fourth: the ${page.name} does not contain
              dividends.
              ${short(main) ? html`<span data-short>Your money was invested for ${f(main.days, 0)} days on average. A gain per year is shown only from 365 days on.</span>` : `Your money was invested for ${f(main.days, 0)} days on average.`}
              A normal bank account may pay less than the deposit rate of the central bank.
            </p>`
    }
    ${missing.length && text ? html`<p style="color:var(--mid)" data-worth-missing>${missing.includes('deposit') ? 'The bank deposit is missing: no confirmed deposit rate for the time of a purchase.' : `The ${page.name} is missing: no value of the days of your purchases.`}</p>` : ''}
    ${rate && daysBetween(rate, last) > OLD_RATE ? html`<p style="color:var(--mid)" data-worth-old>The last deposit rate is the decision of ${dayText(rate)}. Please check whether there was a newer one, and enter it on <a href="#cycle">Economic cycle</a>.</p>` : ''}
    <p data-worth-count>
      ${
        out.length
          ? html`<b>${same.length} of ${held.length} purchases are compared.</b> All four lines are only about these.
              Left out: ${out.map((x) => `${x.t}${x.d ? ` of ${dayText(x.d)}` : ''} (${WHY[x.why]})`).join('; ')}.`
          : held.length === 1
            ? 'Your one purchase is compared, in all four lines.'
            : html`All ${many(held.length)} are compared, in all four lines.`
      }
      ${problems.length ? `Without ${problems.map((x) => x.t).join(', ')}: the reason is shown at the company.` : ''}
    </p>
    ${
      out.length && whole.count > main.count
        ? html`<h3 style="margin:18px 0 6px">All ${many(whole.count)} together, without a comparison</h3>
            ${table(whole, page.name, 'worth-all', ['total', 'price'])}`
        : ''
    }
    ${
      companies.length > 1
        ? html`<details style="margin-top:14px">
            <summary>Each company</summary>
            <div class="scroll">
              <table id="worth-companies">
                <thead>
                  <tr>
                    <th class="name">Company</th>
                    <th>Days</th>
                    <th>With dividends</th>
                    <th>Bank deposit</th>
                    <th>Without dividends</th>
                    <th>${page.name[0]!.toUpperCase() + page.name.slice(1)}</th>
                  </tr>
                </thead>
                <tbody>
                  ${companies.map(
                    ({ t, x }) =>
                      html`<tr data-worth="${t}">
                        <td class="name"><a href="#s-${t}">${t}</a></td>
                        <td>${f(x.days, 0)}</td>
                        ${(['total', 'deposit', 'price', 'index'] as const).map((s) =>
                          x[s]
                            ? html`<td style="color:${colour(x[s]!.pct)}">
                                ${pc(x[s]!.pct)}${x[s]!.year == null ? '' : html`<br /><span class="small">${pc(x[s]!.year!)} a year</span>`}
                              </td>`
                            : html`<td>–</td>`,
                        )}
                      </tr>`,
                  )}
                </tbody>
              </table>
            </div>
          </details>`
        : ''
    }
    <details style="margin-top:14px">
      <summary>How this is calculated</summary>
      <p>
        <b>Index:</b> each amount you paid buys the ${page.name} at the closing value of the same day, or of the last
        trading day up to five days before. If you sold shares, the same part of the index is sold on that day. No fees.
      </p>
      <p>
        <b>Bank deposit:</b> the same amounts on the same days at the deposit rate of the central bank. Each day has the
        rate valid on it. Interest is added at the end of each month.
      </p>
      <p>
        <b>Per year:</b> the one yearly rate at which all your payments, on their real days, give what you have today. A
        purchase counts as much as it cost. Dividends count on the day you received them.
      </p>
      <p>
        <b>After inflation:</b> as in “Real gain”. Purchases for which the price index has no month yet are left out of
        this column in all four lines.
      </p>
      <p>
        ${hasMetals(c) ? 'Gold and silver are not part of it. ' : ''}Shares you sold count until the day of the sale.
      </p>
      ${
        page.older.length
          ? html`<p>
              Index values from before the stored prices:
              ${page.older.map((x, i) => html`${i ? '; ' : ''}${dayText(x.d)} ${f(x.v)} (${link(x.source, x.url)})`)}.
            </p>`
          : ''
      }
      <p style="margin:0">This is information about the past, not investment advice.</p>
    </details>
  </section>`;
}
