// "Check figures": every figure beside a picture of its place in the report. Local mode only.
import type { CompanyCheck, RatingCheck } from '../../local/types';
import { html, link } from '../ui/html';
import { amount } from './widgets';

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
              ${x.size ? html`width="${x.size[0]}" height="${x.size[1]}"` : ''}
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

type Found = RatingCheck['items'][number];
const opinion = (t: string, x: Found) =>
  html`<section class="panel check" id="f-${t}-${x.id}">
    <h3 style="margin-top:0">${x.house}</h3>
    <p style="font-size:20px;font-weight:700;margin:0 0 6px">${x.rating}</p>
    <p style="margin:0 0 6px">
      ${x.target == null ? 'No price target.' : `${x.kind ?? 'Price target'}: ${amount(x.target, x.to, x.currency)}, as published.`}
    </p>
    ${x.note ? html`<p class="small">${x.note}</p>` : ''}
    <p class="small dim">
      ${x.day}.
      ${link(x.saw === 'original' ? 'Open the original report' : 'Open the news article about the report', x.link)}${x.saw === 'original' ? '' : '. The original report was not seen'}.
    </p>
    ${
      x.problem
        ? html`<p style="color:var(--low)">Not used: ${x.problem}</p>`
        : html`<div class="row" role="group" aria-label="Opinion of ${x.house}, ${x.day}">
            ${ANSWERS.map(([k, l]) => html`<button data-check="${t}" data-id="${x.id}" data-seal="${x.seal}" data-answer="${k}" aria-pressed="${x.answer === k}">${l}</button>`)}
          </div>`
    }
  </section>`;

/** Opinions of analysts wait for the owner's check in the same way as figures */
function ratingChecks(list: RatingCheck[]) {
  if (!list.length) return '';
  return html`<article class="art" id="ratings">
    <h2 data-help="opinions">Opinions of analysts</h2>
    <p class="dim">
      Open each link and compare house, opinion, price target and date. Only what you mark “Correct” appears, in its own
      box. It never changes the model value, the scores or your signal.
    </p>
    ${list.map(
      (c) =>
        html`<h3>${c.name} (${c.t})</h3>
          ${c.items.map((x) => opinion(c.t, x))}`,
    )}
  </article>`;
}

export function figures(list: CompanyCheck[], ratings: RatingCheck[] = []) {
  const open = ratings.flatMap((c) => c.items).filter((x) => !x.problem && !x.answer).length;
  return html`<div class="top">
      <h1>Check figures</h1>
      <p class="dim">
        Compare each figure with the marked place in the original report. Only figures marked “Correct” are used.
      </p>
      ${open ? html`<p><b>${open} ${open === 1 ? 'opinion' : 'opinions'} of analysts</b> to check: see the first part of this page.</p>` : ''}
    </div>
    ${ratingChecks(ratings)}${list.length ? '' : html`<p>No figures are ready to be checked yet.</p>`}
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
