import { LARGE_SHARE, leftOut, planList, planResult, type Chosen } from '../calc/planner';
import { TRADE_SHARE } from '../calc/prices';
import type { Side } from '../settings';
import type { Context } from '../state';
import { f } from '../ui/format';
import { html, type Html } from '../ui/html';
import { companyNotes, isUncertain, labels, notesSection, priceDays, sizeText } from './company-notes';
import { belowMark, growthNote, inflationPanel } from './inflation';
import { planView } from './plan-result';
import { emptyPage, percent } from './widgets';

/** Local mode: how many companies the rules leave, and why the others are out */
function outcome({ data, state }: Context) {
  const reasons = data.ALL.map((c) => ({ c, why: leftOut(c, data.STOCKS[c.t], state.plan, state.type) }));
  const n = reasons.filter((x) => !x.why.length).length;
  const out = reasons.filter((x) => x.why.length);
  const few = n < 2 * state.plan.n;
  return html`<div class="panel" data-outcome style="margin-top:18px">
    <h3 style="margin-top:0">
      Your rules leave ${n ? `${few ? 'only ' : ''}${n} ${n === 1 ? 'company' : 'companies'}` : 'no company'}
    </h3>
    ${out.length ? html`<p class="small dim">Left out by your rules:</p>` : ''}
    ${out.map(
      ({ c, why }) =>
        html`<p class="small" style="margin:6px 0 0">
          <b><a href="#s-${c.t}">${c.t}</a></b
          >, ${c.n}:
          ${why.join(' ')}${isUncertain(data.STOCKS[c.t], state.assume) ? ' Also marked “Uncertain”.' : ''}${c.m == null ? '' : html` <span class="dim">${sizeText(c, data.STOCKS[c.t])}.</span>`}
        </p>`,
    )}
    <p class="small dim" style="margin:12px 0 0">
      Companies marked “Uncertain” are never filled in automatically. If they pass your rules, you can tick them
      yourself.
    </p>
  </div>`;
}

/** Local mode: warnings about the chosen companies. They change nothing. */
export function planWarnings({ data, state }: Context, result: ReturnType<typeof planResult>): Html[] {
  return result.rows.flatMap((x) => {
    const s = data.STOCKS[x.t];
    const day = s?.turnover;
    const notes = s ? companyNotes(s, state.assume) : [];
    return [
      ...(x.w > LARGE_SHARE
        ? [
            html`<b>${f(x.w, x.w % 1 ? 1 : 0)}% of the amount goes into ${x.t}.</b> More than ${LARGE_SHARE}% in one
              company means that its result decides much of the outcome.`,
          ]
        : []),
      ...(day && x.v > (day * TRADE_SHARE) / 100
        ? [
            html`<b>${x.t} trades little for this amount.</b> EGP ${f(x.v, 0)} is ${f((x.v / day) * 100, 1)}% of what is
              traded on a typical day (EGP ${f(day / 1e6, 1)} million). Above ${TRADE_SHARE}% it can be hard to buy or
              sell at the price shown.`,
          ]
        : []),
      ...notes
        .filter((n) => /^(Lower budget|Uncertain|Auditor)/.test(n.label))
        .map((n) => html`<b>${x.t}, ${n.label.toLowerCase()}.</b> ${n.text}`),
    ];
  });
}

export function planner(c: Context) {
  const { data, state } = c;
  if (data.META.noFigures) return emptyPage('Portfolio planner', data.META.noFigures);
  const own = !data.META.demo;
  const pl = state.plan;
  const L = planList(data.ALL, data.STOCKS, pl, state.type);
  const find = (t: string) => data.ALL.find((c) => c.t === t);
  // A saved company may have left the list since
  const chosen = pl.pick.map((x) => ({ ...find(x.t), G: x.G })).filter((c): c is Chosen => !!c.p);
  const result = planResult(chosen, pl);
  const list = (G: Side, title: string, sub: string) => {
    const mine = pl.pick.filter((x) => x.G === G).flatMap((x) => find(x.t) ?? []);
    const shown = [...new Map([...L[G].slice(0, 10), ...mine].map((c) => [c.t, c])).values()];
    return html`<section class="panel">
      <h2>${title}: EGP ${f((pl.amt * (G === 'G' ? pl.gp : 100 - pl.gp)) / 100, 0)}</h2>
      <p class="small dim">${sub}</p>
      <div class="pick small dim" style="min-height:30px;color:var(--dim)">
        <span></span><span>Company</span><span>Growth</span><span>Yield</span>
      </div>
      ${
        shown.length
          ? shown.map((c) => {
              const on = pl.pick.some((x) => x.t === c.t && x.G === G),
                other = pl.pick.some((x) => x.t === c.t && x.G !== G);
              return html`<label class="pick"
                ><input
                  type="checkbox"
                  id="pk-${G}-${c.t}"
                  data-pk="${c.t}"
                  data-g="${G}"
                  ${on ? 'checked' : ''}
                  ${other ? 'disabled' : ''}
                /><span
                  >${c.n}
                  <span class="small dim">${c.t}${other ? ', used in the other group' : ''}</span
                  >${own ? html`<br /><span class="small dim">${sizeText(c, data.STOCKS[c.t])}</span>${labels(data.STOCKS[c.t], state.assume)}` : ''}</span
                ><span>${percent(c.g, 0)}${own ? belowMark(c.g, state.inflation) : ''}</span
                ><span>${percent(c.y)}</span></label
              >`;
            })
          : html`<p class="dim">No company passes these rules.</p>`
      }
    </section>`;
  };
  const sel = (id: string, v: string, o: string[][]) =>
    html`<select id="${id}" data-pl="${id.slice(3)}">
      ${o.map(([k, l]) => html`<option value="${k}" ${v === k ? 'selected' : ''}>${l}</option>`)}
    </select>`;
  return html`<div class="top">
      <h1>Portfolio planner</h1>
      <p class="dim">
        Enter an amount and a mix. Your rules sort the companies, you choose, and the planner calculates the split and
        three possible results after one year.${own ? html` Only your own companies. ${priceDays(c)}` : ''}
      </p>
    </div>
    <section class="panel">
      <div class="sl">
        <label
          >Amount to invest, EGP<input
            id="pl-amt"
            data-pl="amt"
            type="number"
            min="0"
            step="1000"
            value="${pl.amt}" /></label
        ><label
          >Growth <b class="num" style="color:var(--ink)">${pl.gp}%</b>, income
          <em class="num" style="color:var(--ink);font-style:normal;font-weight:700">${100 - pl.gp}%</em
          ><input id="pl-gp" data-pl="gp" type="range" min="0" max="100" step="5" value="${pl.gp}" /></label
        ><label
          >Gain I hope for in one year, %<input
            id="pl-goal"
            data-pl="goal"
            type="number"
            min="0"
            max="500"
            value="${pl.goal}"
        /></label>
      </div>
    </section>
    <section class="sec">
      <h2>1. My selection rules</h2>
      <div class="panel">
        <div class="sl">
          <label
            >Sort growth companies
            by${sel('pl-rg', pl.rg, [
              ['m', 'Largest company'],
              ['g', own ? 'Highest approved growth rate' : 'Highest forecast growth'],
              ['pe', 'Lowest P/E'],
            ])}</label
          ><label
            >Sort income companies
            by${sel('pl-ri', pl.ri, [
              ['m', 'Largest company'],
              ['y', 'Highest dividend yield'],
              ['pe', 'Lowest P/E'],
            ])}</label
          ><label
            >Companies per group<input id="pl-n" data-pl="n" type="number" min="1" max="8" value="${pl.n}" /></label
          ><label
            >Smallest company size, EGP billion<input
              id="pl-size"
              data-pl="size"
              type="number"
              min="0"
              max="200"
              value="${pl.size}"
          /></label>
        </div>
        <label class="chk"
          ><input id="pl-sec" data-pl="sec" type="checkbox" ${pl.sec ? 'checked' : ''} />When filling, take only one
          company per sector in each group</label
        ><label class="chk"
          ><input id="pl-avoid" data-pl="avoid" type="checkbox" ${pl.avoid ? 'checked' : ''} />Leave out dividends known
          to exceed earnings or free cash flow</label
        >
        <div class="row" style="margin-top:8px">
          <button class="go" id="plfill">Fill with the top matches</button><button id="plclear">Clear</button>
        </div>
      </div>
      ${own ? outcome(c) : ''}
    </section>
    <section class="sec">
      <h2>2. My companies</h2>
      ${own ? growthNote(state.inflation, true) : ''}
      <div class="two" style="margin-top:0;align-items:start">
        ${list('G', 'Growth', 'Companies in the groups Growth and Both.')}${list('I', 'Income', 'Companies in the groups Income and Both.')}
      </div>
    </section>
    ${
      chosen.length
        ? planView(result, pl, own ? planWarnings(c, result) : undefined, state.inflation)
        : html`<section class="sec">
            <h2>3. Split and possible results</h2>
            <p>Tick companies above, or fill the lists with the top matches of your rules.</p>
            ${own ? html`<div class="panel">${inflationPanel(pl.amt, state.inflation)}</div>` : ''}
          </section>`
    }
    ${own ? notesSection(c) : ''}
    <div class="note">
      This is a calculator, not investment advice. The planner does not know your income, debts, tax or how much loss
      you can bear. The companies follow only from the rules on this page. Speak to a licensed adviser before you
      invest.
    </div>`;
}
