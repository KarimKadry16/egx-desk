import { levels } from '../calc/levels';
import { priceEarnings } from '../calc/prices';
import { scores } from '../calc/scores';
import { outlook, value } from '../calc/valuation';
import type { Stock } from '../data/types';
import type { Context } from '../state';
import { dayText, f, longDay, pc } from '../ui/format';
import { html, link } from '../ui/html';
import { noLevels } from './levels';
import { basisNotes, marks, recentBasis, signalNotes } from './own';
import { amount, kindText, noOpinion, opinions, scoreCell, slide, tone } from './widgets';

export function summary(c: Context) {
  const { data, state } = c;
  const all = [...new Set([...state.watch, ...state.asked])],
    k = all
      .filter((t) => state.get(t))
      .map((t) => ({ t, s: state.get(t)!, v: value(state.get(t)!, state.assume).v, c: scores(state.get(t)!) }))
      .sort((a, b) => (b.c.all ?? -1) - (a.c.all ?? -1)),
    wait = all.filter((t) => !state.get(t));
  /** demo only: rating and average target */
  const rated = (t: string): { text: string; target: number | null } => {
    const a = data.RATE[t];
    return a ? { text: `${a[0]} (${a[2]})`, target: a[1] } : { text: '–', target: null };
  };
  /** lower and higher value beside the model value */
  const range = (s: Stock) => {
    const { low, high, second, uncertain, last } = outlook(s, state.assume);
    return low && high
      ? html`<br /><span class="small dim">${f(low.v)} to ${f(high.v)}</span
          >${uncertain ? html`<br /><span class="small" style="color:var(--mid)">uncertain${last ? html`<br />last 12 months: ${f(last.v)}${recentBasis(s) ? html`,<br />before the employees’ part` : ''}` : ''}</span>` : ''}${s.bank ? html`<br /><span class="small dim">growth rate not used</span>` : ''}${second ? html`<br /><span class="small dim">with ${s.approved!.other!.name}: ${f(second.v)}</span>` : ''}`
      : '';
  };
  /** Local mode: the day of a price that is not from the day in the heading */
  const otherDay = (t: string) => {
    const day = data.DAILY[t]?.r.at(-1)?.[0];
    return !data.META.demo && day && day !== data.META.day ? longDay(day) : '';
  };
  const nm = (x: { t: string }) => html`<td class="name"><a href="#s-${x.t}">${x.t}</a></td>`;
  return html`<div class="top">
      <h1>Summary table</h1>
      <p class="dim">All watchlist and analysed stocks, sorted by score.</p>
    </div>
    <section class="panel scroll">
      <table>
        <thead>
          <tr>
            <th class="name">Stock</th>
            <th style="text-align:left">Type</th>
            <th>P/E</th>
            <th>Forward P/E</th>
            <th>Value</th>
            <th>Growth</th>
            <th>Quality</th>
            <th>Safety</th>
            <th>Capital return</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          ${k.map(
            (x) =>
              html`<tr>
                ${nm(x)}
                <td style="text-align:left">${kindText(c, x.t)}</td>
                <td>
                  ${f(priceEarnings(x.s), 1)}${x.s.eps != null && x.s.remarks?.old ? html` <span class="small" style="color:var(--mid)">old</span>` : ''}${x.s.printed?.eps != null ? html`<br /><span class="small" style="color:var(--mid)">calculated</span><br /><span class="small dim">${x.s.printed.asPrinted == null ? 'before the employees’ part' : 'printed'}: ${f(priceEarnings({ p: x.s.p, eps: x.s.printed.eps }), 1)}</span>` : ''}
                </td>
                <td>${x.s.feps ? f(x.s.p / x.s.feps, 1) : '–'}</td>
                ${[x.c.value, x.c.growth, x.c.quality, x.c.safety, x.c.ret].map(scoreCell)}
                <td class="sc" style="color:${tone(x.c.all)}">
                  ${x.c.all ?? '–'}${x.c.all != null && x.c.n < 4 ? '*' : ''}<span class="pill"
                    ><i style="width:${x.c.all || 0}%;background:${tone(x.c.all)}"></i
                  ></span>
                </td>
              </tr>`,
          )}
        </tbody>
      </table>
      ${k.flatMap((x) => [...basisNotes(x.s).map((n) => n.join(': ')), ...(x.s.remarks?.pe ?? []), ...(x.s.remarks?.equity ?? []).map((r) => `Equity: ${r}`)].map((r) => html`<p class="small dim" style="margin:8px 0 0"><b>${x.t}:</b> ${r}</p>`))}
    </section>
    <section class="sec">
      <h2 data-help="value">${data.META.demo ? 'Signals and ratings' : 'Signals'}</h2>
      <div class="panel">
        <div class="sl">
          ${slide('mos', 'Lower limit, below model value', 0, 50, 'a', state.assume.mos)}${slide('up', 'Upper limit, above model value', 0, 80, 'a', state.assume.up)}
        </div>
        <div class="scroll" style="margin-top:14px">
          <table>
            <thead>
              <tr>
                <th class="name">Stock</th>
                <th>Price against value</th>
                <th style="text-align:left">Signal from my limits</th>
                ${
                  data.META.demo
                    ? html`<th style="text-align:left">Analyst rating</th>
                        <th>Average target</th>
                        <th>Target against price</th>`
                    : ''
                }
              </tr>
            </thead>
            <tbody>
              ${k.map((x) => {
                const g = outlook(x.s, state.assume).signal,
                  notes = signalNotes(x.s, state.assume),
                  a = rated(x.t);
                return html`<tr>
                  ${nm(x)}
                  <td>${x.v ? pc((x.s.p / x.v - 1) * 100) : '–'}</td>
                  <td
                    style="text-align:left;${notes.length ? 'white-space:normal;min-width:230px;' : ''}color:${g[1]};font-weight:700"
                  >
                    ${g[0]}${notes.map((n) => html`<br /><span class="small dim" style="font-weight:400">${n}</span>`)}
                  </td>
                  ${
                    data.META.demo
                      ? html`<td style="text-align:left">${a.text}</td>
                          <td>${f(a.target)}</td>
                          <td>${a.target ? pc((a.target / x.s.p - 1) * 100) : '–'}</td>`
                      : ''
                  }
                </tr>`;
              })}
            </tbody>
          </table>
        </div>
        <p class="small dim" style="margin:12px 0 0">
          The limits are sample settings until you change them. The signal compares two numbers and knows nothing about
          your situation. ${data.META.demo ? 'The number of analysts is in brackets.' : ''}
        </p>
      </div>
    </section>
    ${
      data.META.demo
        ? ''
        : html`<section class="sec">
            <h2 data-help="opinions">Opinions of analysts, not facts</h2>
            <div class="panel" data-opinions>
              <p class="small dim">They never change the model value, the scores or my signal.</p>
              <div class="scroll">
                <table>
                  <thead>
                    <tr>
                      <th class="name">Stock</th>
                      <th style="text-align:left">Opinion</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${k.map((x) => {
                      const all = opinions(c, x.t);
                      if (!all.length)
                        return html`<tr>
                          ${nm(x)}
                          <td class="dim" style="text-align:left;white-space:normal">${noOpinion(x.s)}</td>
                        </tr>`;
                      return all.map(
                        (r) =>
                          html`<tr>
                            ${nm(x)}
                            <td style="text-align:left;white-space:normal;min-width:170px">
                              <b>${r.house}: ${r.rating}</b
                              ><br />${r.target == null ? 'No price target' : `${r.kind ?? 'Price target'} ${amount(r.target, r.to, r.currency)}${r.split ? ', adjusted for the split' : ''}`},
                              ${link(dayText(r.date), r.link)}${marks(r).map((m) => html`<br /><span class="small" style="color:var(--mid)">${m}</span>`)}
                            </td>
                          </tr>`,
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>`
    }
    <section class="sec">
      <h2 data-help="levels">Support and resistance</h2>
      <div class="panel scroll">
        <table>
          <thead>
            <tr>
              <th class="name">Stock</th>
              <th>Close, ${data.META.day}</th>
              <th>Day</th>
              <th>Support 2</th>
              <th>Support 1</th>
              <th>Resistance 1</th>
              <th>Resistance 2</th>
              <th>Pivot, next day</th>
            </tr>
          </thead>
          <tbody>
            ${k.map((x) => {
              const q = levels(data.DAILY[x.t]);
              return q
                ? html`<tr>
                    ${nm(x)}
                    <td>
                      ${f(q.C)}${otherDay(x.t) ? html`<br /><span class="small" style="color:var(--mid)">of ${otherDay(x.t)}</span>` : ''}
                    </td>
                    <td style="color:${q.day < 0 ? 'var(--low)' : 'var(--good)'}">${pc(q.day)}</td>
                    ${[q.S[1], q.S[0], q.R[0], q.R[1]].map((z) => html`<td>${z ? f(z.v) + (z.y ? '*' : '') : '–'}</td>`)}
                    <td>${f(q.p.P)}</td>
                  </tr>`
                : html`<tr>
                    ${nm(x)}
                    <td colspan="7" class="dim" style="text-align:left">
                      ${data.DAILY[x.t] ? '– ' + noLevels(data.DAILY[x.t]!) : 'No daily prices yet'}
                    </td>
                  </tr>`;
            })}
          </tbody>
        </table>
        <p class="small dim" style="margin:12px 0 0">
          Levels come from turning points between ${longDay(data.META.firstDay)} and ${longDay(data.META.day)}. A star
          marks a 52-week high or low, used when no recent turning point exists.
        </p>
      </div>
    </section>
    <section class="sec">
      <h2>Value and dividend</h2>
      <div class="panel scroll">
        <table>
          <thead>
            <tr>
              <th class="name">Stock</th>
              <th>Price, EGP</th>
              <th>Price date</th>
              <th>Model value</th>
              <th>Price against value</th>
              <th>Dividend yield</th>
              <th style="text-align:left">Dividend source</th>
            </tr>
          </thead>
          <tbody>
            ${k.map(
              (x) =>
                html`<tr>
                  ${nm(x)}
                  <td>${f(x.s.p)}</td>
                  <td>${x.s.d}</td>
                  <td>${f(x.v)}${range(x.s)}</td>
                  <td>${x.v ? pc((x.s.p / x.v - 1) * 100) : '–'}</td>
                  <td>${x.s.dps != null ? f((x.s.dps / x.s.p) * 100, 1) + '%' : '–'}</td>
                  <td style="text-align:left;white-space:normal;min-width:190px">${x.s.src}</td>
                </tr>`,
            )}
          </tbody>
        </table>
      </div>
      ${data.META.sender && k.some((x) => x.s.sender) ? html`<p class="small dim">Company figures come from a file. They were checked by the sender, not by you.</p>` : ''}${data.META.noFigures && k.every((x) => x.s.missing) ? html`<p class="small dim">– ${data.META.noFigures}</p>` : ''}${wait.length ? html`<p class="small dim">Waiting for data: ${wait.join(', ')}</p>` : ''}
    </section>
    ${k.filter((x) => x.s.approved?.budget && x.v).map((x) => html`<p class="small" style="color:var(--mid)"><b>${x.t}, risk for the model value, lower budget:</b> ${x.s.approved!.budget!.text} Source: ${link(...x.s.approved!.budget!.source)}.</p>`)}
    <div class="note">
      Scores run from 0 to 100 and use draft formulas. A dash means the figure was not found. A star means that only
      three of the five measures were available, so the score is less reliable. A score is a sorting aid, not a buy or
      sell recommendation.
    </div>`;
}
