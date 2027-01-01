// The page "Hidden gems": companies outside the watchlist, sorted by fixed rules. Local mode only.
import type { GemCard, GemGroup, GemLimits, GemsPage } from '../../local/types';
import type { Context } from '../state';
import { f } from '../ui/format';
import { html, link, type Html } from '../ui/html';

const GROUPS: Record<GemGroup, [title: string, text: string]> = {
  all: ['Meets all rules', 'Every rule is met, and you have checked every page.'],
  possible: ['Possible, please check', 'No rule is missed so far, but something is not checked yet.'],
  price: ['Good figures, but the price is too high', 'Only the rule for a fair price is missed.'],
  one: ['Misses only one rule', 'All five years were read, and one rule is missed.'],
  missing: ['Figures missing', 'Years or figures are missing, so the rules cannot be decided.'],
  no: ['Does not meet the rules', 'At least two rules are missed, or the share is traded too little.'],
};
const STATE = {
  met: ['Met', '--good'],
  missed: ['Missed', '--low'],
  open: ['Open', '--mid'],
} as const;
const LIMIT_TEXT: Record<keyof GemLimits, [label: string, max: number, step: number]> = {
  average: ['Return on equity, average, at least %', 100, 1],
  lowest: ['Return on equity, weakest year, at least %', 100, 1],
  loans: ['Loans, at most % of equity', 500, 5],
  positive: ['Years with positive free cash flow, at least', 5, 1],
  cash: ['Free cash flow, at least % of the profits', 200, 5],
  oneOff: ['One-off gains, at most % of the profit before tax', 100, 5],
  trading: ['Trading on a typical day, at least EGP million', 1000, 0.5],
  pe: ['Price, at most … times profit', 100, 0.5],
  pf: ['Price, at most … times free cash flow', 100, 0.5],
};
const ANSWERS = [
  ['correct', 'Correct'],
  ['wrong', 'Wrong'],
  ['unsure', 'Not sure'],
] as const;

const percent = (x?: number) => (x === undefined ? '–' : `${f(x, Math.abs(x) < 10 ? 1 : 0)}%`);
const millions = (x?: number) => (x === undefined ? '–' : f(x / 1e6, Math.abs(x) < 1e8 ? 1 : 0));

/** How far the figures of a company are checked, in words and with a colour */
function mark(c: GemCard) {
  const [colour, text] = c.checked
    ? ['--good', 'Checked by you']
    : ['--mid', `Read twice, not checked by you${c.right ? ` (${c.right} of ${c.pages} pages checked)` : ''}`];
  return html`<span class="small" data-mark style="color:var(${colour})">${text}</span>`;
}

function check(c: GemCard, p: GemCard['parts'][number]) {
  return html`<section class="panel check" id="f-${c.t}-${p.id}">
    <h4>${p.title}</h4>
    <ul class="printed">
      ${p.values.map((v) => html`<li>${v.name}${v.year ? ` ${v.year}` : ''}: <b class="num">${v.printed.length ? v.printed.join(' + ') : 'none on this page'}</b></li>`)}
    </ul>
    ${p.note ? html`<p class="small" style="color:var(--mid)">${p.note}</p>` : ''}
    <div class="scroll shot" tabindex="0" role="group" aria-label="Page ${p.page} of the report">
      <img
        src="./api/picture/${c.t}/${p.picture}"
        loading="lazy"
        ${p.size ? html`width="${p.size[0]}" height="${p.size[1]}"` : ''}
        alt="Page ${p.page} of the report. The figures are marked."
      />
    </div>
    <p class="small dim" style="margin-top:10px">${link(`${p.report}, page ${p.page} of the PDF`, p.url)}</p>
    ${
      p.problem
        ? html`<p style="color:var(--low)">Not used: ${p.problem}</p>`
        : html`<div class="row" role="group" aria-label="${p.title}">
            ${ANSWERS.map(([k, l]) => html`<button data-check="${c.t}" data-id="${p.id}" data-seal="${p.seal}" data-answer="${k}" aria-pressed="${p.answer === k}">${l}</button>`)}
          </div>`
    }
  </section>`;
}

const years = (c: GemCard) =>
  html`<div class="scroll">
      <table>
        <thead>
          <tr>
            <th class="name">Year</th>
            <th>Profit</th>
            <th>Free cash</th>
            <th>Return</th>
            <th>Loans</th>
          </tr>
        </thead>
        <tbody>
          ${c.years.map(
            (y) =>
              html`<tr>
                <td class="name">${y.year}${y.apart ? ' *' : ''}</td>
                <td>${millions(y.profit)}</td>
                <td>${millions(y.free)}</td>
                <td>${percent(y.return)}</td>
                <td>${percent(y.loans)}</td>
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p class="small dim">
      Profit and free cash flow in ${c.currency} million, return on equity, loans as a part of equity.
      ${c.years.length ? `The newest year ended on ${c.years.at(-1)!.end}.` : ''}
      ${c.years.some((y) => y.atEnd && !y.apart) ? 'For a first year the return uses the equity at its end.' : ''}
      ${c.years.filter((y) => y.apart).map((y) => html`<br />* ${y.year}: ${y.apart} It is not used for the rules.`)}
    </p>`;

/** P/E and the yield of the profit, beside the interest for a deposit from the planner */
function price(c: GemCard, deposit: number) {
  const p = c.price;
  const none = html`<b class="dim">–</b><span>Not checked yet</span>`;
  return html`<div class="facts" data-price>
    <div>
      <span>P/E</span
      >${p ? html`<b>${p.pe === null ? '–' : f(p.pe, 1)}</b><span>price / profit, ${p.day}</span>` : none}
    </div>
    <div>
      <span>Earnings yield</span
      >${p ? html`<b>${f(p.yield, 1)}%</b><span>last profit divided by the price</span>` : none}
    </div>
    <div><span>Deposit interest</span><b>${f(deposit, 1)}%</b><span>from your portfolio planner</span></div>
  </div>`;
}

function card(c: GemCard, deposit: number): Html {
  const missed = c.rules.filter((r) => r.state === 'missed');
  const done = c.parts.filter((p) => p.answer || p.problem).length;
  return html`<article class="panel gem" id="g-${c.t}">
    <h3>${c.name} <span class="dim">(${c.t})</span></h3>
    <p class="small dim">${c.sector}. ${c.business}</p>
    <p>${mark(c)}</p>
    ${missed.map((r) => html`<p data-missed><b style="color:var(--low)">Missed: ${r.name}.</b> ${r.text}</p>`)}
    ${c.missing ? html`<p><b style="color:var(--mid)">Missing:</b> ${c.missing}</p>` : ''}
    ${c.notes.map((n) => html`<p class="small" style="color:var(--mid)">${n}</p>`)}
    ${c.group === 'no' ? '' : price(c, deposit)}
    <details id="gem-all-${c.t}">
      <summary>All rules and figures</summary>
      ${c.stopped ? html`<p class="small dim">Not all years were read, because rules were already missed.</p>` : ''}
      <ul class="rules">
        ${c.rules.map(
          (r) =>
            html`<li data-rule="${r.id}">
              <b style="color:var(${STATE[r.state][1]})">${STATE[r.state][0]}</b> <b>${r.name}.</b> ${r.text}
            </li>`,
        )}
      </ul>
      ${years(c)}
      <p class="small">Sources: ${c.reports.map(([n, u], i) => html`${i ? ', ' : ''}${link(n, u)}`)}.</p>
    </details>
    ${
      c.parts.length
        ? html`<details data-checks id="gem-check-${c.t}">
            <summary>Check the figures: ${done} of ${c.parts.length} pages done</summary>
            <p class="small dim" style="margin-top:10px">
              Compare every figure with the marked place. One wrong figure makes the whole page “Wrong”: then none of
              its figures is used.
            </p>
            ${c.parts.map((p) => check(c, p))}
          </details>`
        : ''
    }
  </article>`;
}

export function gems(page: GemsPage, message: string, { state }: Context) {
  const of = (g: GemGroup) => page.cards.filter((c) => c.group === g);
  const deposit = state.plan.dep;
  const { list, why, note } = page.load;
  return html`<div class="top">
      <h1>Hidden gems</h1>
      <p class="dim">
        Companies outside your watchlist, sorted by fixed rules. It is information, not advice to buy, sell or hold.
      </p>
    </div>
    <p class="note" id="gems-limits-note">
      Only companies that publish complete reports on their own website. Good companies without such reports are missing
      here.
    </p>
    <p id="gems-count">
      ${(Object.keys(GROUPS) as GemGroup[]).map((g, i) => html`${i ? ' · ' : ''}<a href="#gems" data-jump="gems-${g}">${GROUPS[g][0]}: <b>${of(g).length}</b></a>`)}
    </p>
    ${(Object.keys(GROUPS) as GemGroup[]).map((g) => {
      const cards = of(g);
      return html`<section class="art" id="gems-${g}">
        <h2>${GROUPS[g][0]}: ${cards.length}</h2>
        <p class="dim">${GROUPS[g][1]}</p>
        ${g === 'all' && !cards.length ? html`<p>No company meets all rules. The rules stay as strict as you set them.</p>` : ''}
        ${cards.map((c) => card(c, deposit))}
      </section>`;
    })}
    <section class="panel" id="gems-prices">
      <h2>Price and trading value</h2>
      <p>
        ${list.length ? `${list.length} ${list.length === 1 ? 'company has' : 'companies have'} no new price yet. Each needs one of your 20 free requests.` : ''}
        ${why}
      </p>
      ${note ? html`<p data-late style="color:var(--mid)">${note}</p>` : ''}
      ${why ? '' : html`<button class="go" data-gems="load">Load ${list.length} ${list.length === 1 ? 'price' : 'prices'}</button>`}
      <p role="status" id="gems-message" style="margin:10px 0 0;color:var(--gold)">${message}</p>
    </section>
    <details class="panel" id="gems-limits" style="margin-top:18px">
      <summary>Change the limits</summary>
      <div class="sl" style="margin-top:14px">
        ${(Object.keys(LIMIT_TEXT) as (keyof GemLimits)[]).map((k) => {
          const [label, max, step] = LIMIT_TEXT[k];
          return html`<label
            >${label}<input
              type="number"
              min="${k === 'pe' || k === 'pf' ? 1 : 0}"
              max="${max}"
              step="${step}"
              value="${page.limits[k]}"
              data-gem-limit="${k}"
              id="gem-${k}"
            /><span class="small dim">At the start: ${page.start[k]}</span></label
          >`;
        })}
      </div>
      <div class="row" style="margin-top:14px"><button data-gems="reset">Back to the limits at the start</button></div>
    </details>
    <details class="panel" style="margin-top:18px" id="gems-how">
      <summary>How it is calculated, and what it cannot tell</summary>
      <ul style="margin-top:12px">
        <li>
          Figures: the audited yearly reports of the last five years, for the whole group if such a report exists. If a
          newer report corrects an older figure, the newer one counts.
        </li>
        <li>
          Free cash flow: cash from operations minus investments in machines, buildings and software. Interest that a
          company books under investments is not added.
        </li>
        <li>Return on equity: profit divided by the average equity of the beginning and the end of the year.</li>
        <li>Real growth: the profit compared with the average price index of the same twelve months.</li>
        <li>Profit and equity include the part that belongs to other owners of subsidiaries.</li>
        <li>
          “Read twice” means: read from the report, compared by a second text recognition, and with the sums of the
          report. It does not replace your check.
        </li>
      </ul>
      <p style="margin:0">
        <b>Questions that no figure answers:</b> Will people still need its products in ten years? What protects it from
        competitors? Does it depend on one customer, one raw material or a price set by the state? Did the managers
        treat small shareholders fairly?
      </p>
    </details>
    <details class="panel" style="margin-top:18px" id="gems-left">
      <summary>Companies without usable reports: ${page.left.length}</summary>
      <ul style="margin-top:12px">
        ${page.left.map((x) => html`<li><b>${x.name}</b>: ${x.why}</li>`)}
      </ul>
    </details>
    <details class="panel" style="margin-top:18px" id="gems-history">
      <summary>What changed</summary>
      <ul style="margin-top:12px">
        ${page.history.map((h) => html`<li>${h.day}: ${h.name}, ${h.from ? `from “${GROUPS[h.from][0]}” to ` : 'first result: '}“${GROUPS[h.to][0]}”${h.from ? ` (${h.why})` : ''}.</li>`)}
      </ul>
    </details>
    <p class="small dim" style="margin-top:14px">Reports read on ${page.read}.</p>`;
}
