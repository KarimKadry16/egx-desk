// "Check figures": every figure beside a picture of its place in the report. Local mode only.
import type { CompanyCheck } from '../../local/types';
import { html, link } from '../ui/html';

type Item = CompanyCheck['items'][number];
const ANSWERS = [
  ['correct', 'Correct'],
  ['wrong', 'Wrong'],
  ['unsure', 'Not sure'],
] as const;

const item = (t: string, x: Item) =>
  html`<section class="panel check" id="f-${t}-${x.id}">
    <h3 style="margin-top:0">${x.name}</h3>
    <p class="small dim">${x.meaning}</p>
    <p class="num" style="font-size:26px;font-weight:800;margin:0;line-height:1.25">
      ${x.printed} <span class="small dim" style="font-weight:400">${x.unit}</span>
    </p>
    <p class="dim">That is ${x.means}. <b>${x.period}.</b></p>
    ${x.note ? html`<p style="color:var(--mid)">${x.note}</p>` : ''}
    ${
      x.picture
        ? html`<div class="scroll shot" tabindex="0" role="group" aria-label="Page ${x.page} of the report">
            <img
              src="./api/picture/${t}/${x.picture}"
              loading="lazy"
              alt="Page ${x.page} of the report. The figure ${x.printed} is marked."
            />
          </div>`
        : ''
    }
    <p class="small dim" style="margin-top:10px">
      ${link(`${x.report}, page ${x.page} of the PDF`, x.url)}. Approved or published on ${x.published}. ${x.reportNote}
    </p>
    ${
      x.problem
        ? html`<p style="color:var(--low)">Not used: ${x.problem}</p>`
        : html`<div class="row" role="group" aria-label="${x.name}, ${x.period}">
            ${ANSWERS.map(([k, l]) => html`<button data-check="${t}" data-id="${x.id}" data-seal="${x.seal}" data-answer="${k}" aria-pressed="${x.answer === k}">${l}</button>`)}
          </div>`
    }
  </section>`;

export function figures(list: CompanyCheck[]) {
  return html`<div class="top">
      <h1>Check figures</h1>
      <p class="dim">
        Compare each figure with the marked place in the original report. Only figures marked “Correct” are used.
      </p>
    </div>
    ${list.length ? '' : html`<p>No figures are ready to be checked yet.</p>`}
    ${list.map((c) => {
      const open = c.items.filter((x) => !x.problem);
      const parts = [
        ['Last full year, used for the calculations', c.items.filter((x) => !x.newer)],
        ['Newer results, only for information', c.items.filter((x) => x.newer)],
      ] as const;
      return html`<article class="art" id="k-${c.t}">
        <span class="kick small">${c.t}</span>
        <h2>${c.name}</h2>
        <p role="status">
          <b>${open.filter((x) => x.answer).length} of ${open.length} checked</b>,
          ${open.filter((x) => x.answer === 'correct').length} correct.
        </p>
        ${c.warnings.map((w) => html`<p class="note">${w}</p>`)}
        ${parts.map(([title, items]) =>
          items.length
            ? html`<h3>${title}</h3>
                ${items.map((x) => item(c.t, x))}`
            : '',
        )}
      </article>`;
    })}`;
}
