import { CASES, type CaseName, type planResult } from '../calc/planner';
import { today } from '../calc/inflation';
import { INFLATION, type Inflation, type PlanSettings } from '../settings';
import { f, pc } from '../ui/format';
import { html, type Html } from '../ui/html';
import { inflationPanel } from './inflation';

/** `warnings`: local mode, where growth is a rate the owner has approved */
export function planView(
  result: ReturnType<typeof planResult>,
  pl: PlanSettings,
  warnings?: Html[],
  inflation: Inflation = INFLATION,
  month?: string,
) {
  const own = !!warnings;
  /** The public demo keeps the text of the mockup */
  const twoValues = own && result.cash >= 1;
  const { rows, tot, cash, interest, R, dep, goal, nG, nI } = result;
  const mx = Math.max(goal, dep, R.strong.end, pl.amt) * 1.02 || 1;
  const bar = (l: string, sub: string, v: number, c: string, more: Html | string = '') =>
    html`<div class="out" ${more ? html`style="margin-bottom:0"` : ''}>
        <span>${l}<br /><span class="small dim">${sub}</span></span>
        <div class="t">
          <i style="width:${Math.max(0, (v / mx) * 100)}%;background:${c}"></i
          ><u style="left:${(pl.amt / mx) * 100}%" data-tip="Amount invested: EGP ${f(pl.amt, 0)}"></u>
        </div>
        <span class="num"
          ><b>EGP ${f(v, 0)}</b
          ><span class="small" style="color:${v >= pl.amt ? 'var(--good)' : 'var(--low)'}"
            >${pc((v / pl.amt - 1) * 100)}</span
          ></span
        >
      </div>
      ${more ? html`<p class="small" style="margin:4px 0 18px">${more}</p>` : ''}`;
  const amount = (x: number) => `EGP ${f(x, 0)} (${pc((x / pl.amt - 1) * 100)})`;
  /** end values in today's money; local mode only */
  const real = (first: number, second?: number) =>
    own && pl.amt
      ? html`<span data-real
          ><b>In today’s money: ${amount(today(first, inflation.rate))}</b
          >${second == null ? '' : `, with interest on the cash ${amount(today(second, inflation.rate))}`}</span
        >`
      : '';
  /** the second value of each case, and both in today's money */
  const plus = (k: CaseName) => {
    const second = twoValues ? R[k].end + interest : undefined;
    return own
      ? html`${second == null ? '' : html`If the cash also earned the deposit interest: ${amount(second)}<br />`}${real(R[k].end, second)}`
      : '';
  };
  const ds = (k: CaseName) => `price ${R[k].pr < 0 ? '-' : '+'}${f(Math.abs(R[k].pr), 0)}, dividends +${f(R[k].dv, 0)}`;
  const extra = (x: number) => (pl.amt ? (x / pl.amt) * 100 : 0);
  /** `x`: interest on the cash */
  const gt = (x: number) =>
    pl.goal <= R.mid.pc + extra(x)
      ? 'within the middle case'
      : pl.goal <= R.strong.pc + extra(x)
        ? own
          ? 'above the middle case, and needs the full growth you approved'
          : 'above the middle case, and needs forecasts to come close to true'
        : 'above even the strong case. It would need prices to rise much faster than profits, or a lot of luck';
  const [mid, midPlus] = [R.mid.end, R.mid.end + interest];
  const higher = 'The deposit ends higher, and without the risk of loss in EGP';
  const lower = 'The deposit ends lower, but without the risk shown in the weak case';
  const against = !own
    ? mid < dep
      ? 'In the middle case the deposit ends higher, and without the risk of loss in EGP.'
      : 'In the middle case the shares end higher than the deposit, but with the risk shown in the weak case.'
    : !twoValues
      ? `In the middle case you end with EGP ${f(mid, 0)}, with the deposit EGP ${f(dep, 0)}. ${mid < dep ? higher : lower}.`
      : `In the middle case you end with EGP ${f(mid, 0)}, or EGP ${f(midPlus, 0)} if the cash also earned the deposit interest. With the deposit it is EGP ${f(dep, 0)}. ${
          midPlus < dep
            ? `${higher}, compared with both values`
            : mid >= dep
              ? `${lower}, compared with both values`
              : 'The deposit is higher than the first value, but not higher than the second. It has no risk of loss in EGP'
        }.`;
  const miss = [
    [pl.gp > 0 && !nG, 'growth'],
    [pl.gp < 100 && !nI, 'income'],
  ]
    .filter((x) => x[0])
    .map((x) => x[1]);
  return html`<section class="sec">
      <h2>3. Split of EGP ${f(pl.amt, 0)}</h2>
      <div class="panel">
        <div class="scroll">
          <table class="pl">
            <thead>
              <tr>
                <th class="name">Company</th>
                <th>Share, %</th>
                <th>Price</th>
                <th>Shares</th>
                <th>Cost, EGP</th>
                <th>Weak</th>
                <th>Middle</th>
                <th>Strong</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(
                (x) =>
                  html`<tr>
                    <td class="name">
                      <button class="lk" data-an="${x.t}">${x.t}</button><br /><span
                        class="small dim"
                        style="white-space:normal"
                        >${x.G === 'G' ? 'Growth' : 'Income'}, ${x.sec.toLowerCase()}</span
                      >
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        id="w-${x.t}"
                        data-w="${x.t}"
                        aria-label="Share of ${x.t} in percent"
                        value="${Math.round(x.w * 10) / 10}"
                      />
                    </td>
                    <td>${f(x.p)}</td>
                    <td>${f(x.n, 0)}</td>
                    <td>${f(x.v, 0)}</td>
                    ${CASES.map((k) => {
                      const z = (x.k[k][0] + x.k[k][1]) * 100;
                      return html`<td style="color:${z < 0 ? 'var(--low)' : 'var(--good)'}">${pc(z)}</td>`;
                    })}
                  </tr>`,
              )}
            </tbody>
          </table>
        </div>
        <p class="small" style="margin:14px 0 0">
          Total ${f(tot, 1)}%.
          ${Math.abs(tot - 100) > 0.35 && !(own && miss.length && tot < 100) ? html`<b style="color:var(--low)">The shares should add up to 100%.</b> ` : ''}${miss.length ? html`<b style="color:var(--low)">No ${miss.join(' or ')} company chosen, so that money stays in cash.</b> ` : ''}${cash < -1 ? `This costs EGP ${f(-cash, 0)} more than you have.` : `Only whole shares are bought; EGP ${f(Math.max(cash, 0), 0)} stays in cash.`}${!own && pl.gp && rows.some((x) => x.w > 25) ? ' At least one company holds more than a quarter of the money, so its result decides much of the outcome.' : ''}
          <button class="lk" id="plequal">Split equally again</button>
        </p>
      </div>
      ${
        warnings?.length
          ? html`<div class="note" data-plan-warnings>
              <p style="margin:0 0 6px"><b style="color:var(--low)">Warnings for this split</b></p>
              ${warnings.map((w) => html`<p style="margin:0 0 6px">${w}</p>`)}
            </div>`
          : ''
      }
    </section>
    ${
      tot > 100.35
        ? html`<section class="sec">
            <h2>4. Possible value after one year</h2>
            <p>Bring the shares down to 100% to see the results.</p>
          </section>`
        : html`<section class="sec">
              <h2>4. Possible value after one year</h2>
              <div class="panel">
                ${bar('Weak case', ds('weak'), R.weak.end, '#8c6a4a', plus('weak'))}${bar('Middle case', ds('mid'), R.mid.end, '#cc8200', plus('mid'))}${bar('Strong case', ds('strong'), R.strong.end, '#f5a02c', plus('strong'))}${bar('Deposit', 'at ' + pl.dep + '% interest', dep, '#3987e5', real(dep))}
                <p class="small dim">The white line marks the amount you put in.</p>
                ${twoValues ? html`<p data-cash><b>EGP ${f(cash, 0)} stays in cash.</b> In the three cases this cash earns nothing, but the deposit earns ${pl.dep}% on the full amount. The second value of each case shows the result if the cash also earned the deposit interest (EGP ${f(interest, 0)}).</p>` : ''}
                <p style="margin-top:14px">
                  <b>My hoped gain of ${f(pl.goal, 0)}%</b> (EGP ${f(goal, 0)}) is
                  ${gt(0)}.${twoValues && gt(interest) !== gt(0) ? ` If the cash also earned the deposit interest, it would be ${gt(interest)}.` : ''}
                </p>
                <p data-deposit>${against}</p>
                <div class="sl">
                  <label
                    >Price fall in the weak case: <b class="num" style="color:var(--ink)">${pl.fall}%</b
                    ><input
                      id="pl-fall"
                      type="range"
                      min="10"
                      max="60"
                      step="5"
                      value="${pl.fall}"
                      data-pl="fall" /></label
                  ><label
                    >Deposit interest to compare, %<input
                      id="pl-dep"
                      type="number"
                      min="0"
                      max="50"
                      step="0.5"
                      value="${pl.dep}"
                      data-pl="dep"
                  /></label>
                </div>
                ${own ? inflationPanel(pl.amt, inflation, month) : ''}
              </div>
            </section>
            <section class="sec">
              <h2>How the three cases are calculated</h2>
              <p>
                <b>Weak:</b> profits do not grow, prices fall by ${pl.fall}% and half the dividend is paid.
                ${own ? html`<b>Middle:</b> half of the growth rate you approved arrives and the full dividend is paid. <b>Strong:</b> the full rate arrives, counted up to 40%.` : html`<b>Middle:</b> half of the forecast profit growth arrives and the full dividend is paid. <b>Strong:</b> the full forecast arrives, counted up to 40%.`}
              </p>
              <p>
                In the middle and strong cases the price moves in step with profit, so the P/E stays the same. Real
                prices do not follow profits this closely in a single year. The cases are examples, not limits: losses
                can be larger than in the weak
                case.${own ? ' A lower budget of a company is not contained in any case.' : ''}
              </p>
              <p>
                Not included: trading fees, tax and changes in the value of the
                pound.${own ? ' Past inflation is shown beside each result.' : ''} The deposit rate is only a starting
                value; your bank will offer a different rate.
              </p>
            </section>`
    }`;
}
