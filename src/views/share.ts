// "Share figures" on the Mac: choose companies, see the whole file, save it.
// "Company figures" in the copy for another person: open such a file, and enter own growth rates.
import type { ShareChoice, SharedPage, SharedView } from '../../local/types';
import { dayText } from '../ui/format';
import { html, link } from '../ui/html';

export interface Preview {
  text: string;
  checksum: string;
  companies: SharedView[];
}
export interface ShareState {
  chosen: Set<string>;
  preview?: Preview;
  messages: string[];
  saved?: string;
}
const several = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const table = (items: SharedView['items']) =>
  html`<div class="scroll">
    <table>
      <thead>
        <tr>
          <th class="name">Figure</th>
          <th>As printed</th>
          <th style="text-align:left">Period</th>
          <th style="text-align:left">Source</th>
        </tr>
      </thead>
      <tbody>
        ${items.map(
          (x) =>
            html`<tr>
                <td class="name" style="white-space:normal;min-width:120px">${x.name}</td>
                <td>
                  ${x.printed} ${x.unit}<br /><span class="small dim" style="white-space:normal">${x.means}</span>
                </td>
                <td style="text-align:left;white-space:normal">${x.period}</td>
                <td style="text-align:left;white-space:normal">
                  ${link(`${x.report}, page ${x.page}`, x.url)}<br /><span class="small dim"
                    >${x.published}. ${x.reportNote}</span
                  >
                </td>
              </tr>
              ${
                x.remark || x.note
                  ? html`<tr>
                      <td colspan="4" class="small" style="text-align:left;white-space:normal">
                        ${x.remark ? html`<b>${x.name}:</b> ${x.remark} ` : ''}${x.note ? html`<span class="dim"><b>Note for the sender’s check, ${x.name.toLowerCase()}:</b> ${x.note}</span>` : ''}
                      </td>
                    </tr>`
                  : ''
              }`,
        )}
      </tbody>
    </table>
  </div>`;

/** Everything the file says about one company */
function contents(c: SharedView) {
  const [year, newer] = [c.items.filter((x) => !x.newer), c.items.filter((x) => x.newer)];
  const { profile: p, yearEnd: y } = c;
  return html`${p ? html`<p class="small">Sector: ${p.sector}. ${link(p.source[0], p.source[1])}${c.bank ? '. Calculated as a bank' : ''}.</p>` : ''}
  ${p?.audit ? html`<p class="small" style="color:var(--mid)"><b>${p.audit.settled ? 'Earlier reservation, corrected' : 'Auditor’s reservation'}:</b> ${p.audit.text} ${link(...p.audit.source)}.</p>` : ''}
  ${y ? html`<p class="small">The company moved the end of its year. Last full year before: to ${dayText(y.last)}. Short period: ${dayText(y.short.from)} to ${dayText(y.short.to)}. Next full year: ${dayText(y.next.from)} to ${dayText(y.next.to)}. ${link(y.source[0], y.source[1])}, ${dayText(y.published)}.</p>` : ''}
  ${c.warnings.map((w) => html`<p class="note">${w}</p>`)}
  ${
    year.length
      ? html`<h3>Last full year, used for the calculations</h3>
          ${table(year)}`
      : ''
  }
  ${
    newer.length
      ? html`<h3>Newer results, only for information</h3>
          ${table(newer)}`
      : ''
  }
  ${c.last12 ? html`<p class="small dim">Last 12 months: ${c.last12}</p>` : ''}`;
}

export function sharePage(list: ShareChoice[], s: ShareState) {
  const ready = list.filter((x) => !x.why);
  const p = s.preview;
  return html`<div class="top">
      <h1>Share figures</h1>
      <p class="dim">
        Makes a file with checked figures from company reports, for another person with an own copy of EGX Desk.
      </p>
    </div>
    <section class="panel" id="share-choose">
      <h2>1. Choose the companies</h2>
      <div role="group" aria-label="Companies for the file">
        ${list.map(
          (x) =>
            html`<label class="chk"
              ><input
                type="checkbox"
                id="share-${x.t}"
                data-share-company="${x.t}"
                ${s.chosen.has(x.t) && !x.why ? 'checked' : ''}
                ${x.why ? 'disabled' : ''}
              /><span
                ><b>${x.name}</b> (${x.t}),
                ${x.why ? html`<span style="color:var(--mid)">not ready: ${x.why}</span>` : several(x.count, 'checked figure', 'checked figures')}</span
              ></label
            >`,
        )}
      </div>
      <div class="row" style="margin-top:12px">
        <button class="${p ? '' : 'go'}" data-share="show" ${s.chosen.size ? '' : 'disabled'}>Show the contents</button
        >${ready.length > 1 ? html`<button data-share="all">Choose all ${ready.length}</button>` : ''}
      </div>
      <p class="small dim" style="margin:12px 0 0">
        Never in the file: your number of shares, purchases, dividends you received, gains, key, prices, settings,
        growth rates, opinions of analysts, Hidden gems, and companies you did not choose.
      </p>
    </section>
    <div role="status" id="share-note">
      ${s.messages.map((m) => html`<p style="color:var(--gold)">${m}</p>`)}
      ${
        s.saved
          ? html`<p class="note">
              Saved as <b style="overflow-wrap:anywhere">${s.saved}</b>. You find it in your folder “egx-desk”, there in
              “private”, then “share”. Nothing was sent: you give the file to the other person yourself.
            </p>`
          : ''
      }
    </div>
    ${
      p
        ? html`<section id="share-contents">
            <h2 style="margin-top:26px">2. Read what is in the file</h2>
            <p>
              ${several(p.companies.length, 'company', 'companies')},
              ${several(
                p.companies.reduce((n, c) => n + c.items.length, 0),
                'figure',
                'figures',
              )}.
              To leave out a company, take away its tick above.
            </p>
            ${p.companies.map(
              (c) =>
                html`<article class="art" data-shared="${c.t}">
                  <span class="kick small">${c.t}</span>
                  <h2>${c.name}</h2>
                  ${contents(c)}
                </article>`,
            )}
            <details>
              <summary>The exact text of the file</summary>
              <pre class="small" style="white-space:pre-wrap;overflow-wrap:anywhere">${p.text}</pre>
            </details>
            <h2 style="margin-top:24px">3. Save the file</h2>
            <p class="small dim">Exactly these contents are saved on this Mac, in your private folder.</p>
            <button class="go" data-share="save">Save the file</button>
          </section>`
        : ''
    }`;
}

/** `note`: answer of the program, beside the place where something was done */
export interface FriendNote {
  at: string;
  messages: string[];
}
const answer = (note: FriendNote | undefined, at: string) =>
  html`<div role="status" data-answer-at="${at}">
    ${note?.at === at ? note.messages.map((m) => html`<p style="color:var(--gold);margin:10px 0 0">${m}</p>`) : ''}
  </div>`;

const growthForm = (c: SharedPage[number], note?: FriendNote) =>
  html`<section class="panel" id="growth-${c.t}" style="margin:16px 0">
    <h3 style="margin-top:0">Your growth rate</h3>
    <p class="small">
      ${c.growth ? html`You entered <b>${c.growth.rate}% a year</b> on ${dayText(c.growth.approved)}.` : 'The file contains no growth rate. Without one there is no model value.'}
      Enter how much you expect the profit to grow each year for the next five years, in Egyptian pounds, including
      inflation. It is your own estimate.
      ${c.bank ? 'The model value of a bank does not use the rate, but “Growth and income” and the planner do.' : ''}
    </p>
    <form data-pack-form="growth" data-t="${c.t}">
      <div class="sl">
        <label
          >Growth, % a year<input
            type="number"
            name="rate"
            min="-50"
            max="50"
            step="0.5"
            required
            value="${c.growth ? String(c.growth.rate) : ''}" /></label
        ><label>Why this rate?<input name="reason" maxlength="500" required value="${c.growth?.reason ?? ''}" /></label
        ><label
          >Main risk of the company (optional)<input
            name="risk"
            maxlength="500"
            value="${c.growth?.risk.startsWith('You have not') ? '' : (c.growth?.risk ?? '')}"
        /></label>
      </div>
      <div class="row" style="margin-top:12px">
        <button class="${c.growth ? '' : 'go'}">Save my growth rate</button
        >${c.growth ? html`<button type="button" data-growth-remove="${c.t}">Remove my growth rate</button>` : ''}
      </div>
    </form>
    ${answer(note, c.t)}
  </section>`;

export function companyFigures(list: SharedPage, note?: FriendNote) {
  return html`<div class="top">
      <h1>Company figures</h1>
      <p class="dim">Figures from the reports of the companies, from a file somebody has given you.</p>
    </div>
    <section class="panel" id="open-file">
      <h2>Open a file</h2>
      <p>
        Choose the file you received. EGX Desk checks it first. A damaged or changed file is refused, and nothing you
        entered is changed.
      </p>
      <form data-pack-form="file" class="row">
        <input
          type="file"
          name="file"
          accept=".json"
          required
          style="flex:1 1 220px;min-width:0"
          aria-label="File with company figures"
        /><button class="${list.length ? '' : 'go'}">Use these figures</button>
      </form>
      ${answer(note, 'file')}
      <p class="small dim" style="margin:12px 0 0">
        Only open a file that you got directly from the person you know. EGX Desk cannot see who made it.
      </p>
    </section>
    ${list.map(
      (c) =>
        html`<article class="art" id="k-${c.t}">
          <span class="kick small">${c.t}</span>
          <h2>${c.name}</h2>
          <p class="note"><b>Checked by the sender, not by you.</b> File of ${dayText(c.day)}.</p>
          ${c.listed ? '' : html`<p>This company is not on your list, so its figures are not used. <button data-shared-add="${c.t}">Add ${c.t} to my companies</button></p>`}
          ${c.splits ? html`<p style="color:var(--mid)">${SPLITS}</p>` : ''} ${c.listed ? growthForm(c, note) : ''}
          <details id="d-${c.t}">
            <summary>All ${c.items.length} figures with their sources</summary>
            ${contents(c)}
          </details>
          <p style="margin-top:12px"><button data-shared-remove="${c.t}">Remove the figures of ${c.t}</button></p>
        </article>`,
    )}`;
}
export const SPLITS =
  'EGX Desk has not asked for share splits of this company yet. Until then the figures per share may not fit the price. On the overview, under “My prices”, press “Check for splits”.';

/** Beside the figures of a company on every page that shows them in full */
export const senderNote = (s: { sender?: { day: string; splits?: boolean } }) =>
  s.sender
    ? html`<p class="note" data-sender>
        <b>Company figures: checked by the sender, not by you.</b> File of ${dayText(s.sender.day)}.
        ${s.sender.splits ? SPLITS : ''} <a href="#figures">Company figures</a>
      </p>`
    : '';
