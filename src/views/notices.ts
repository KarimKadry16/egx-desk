// The box "New" at the top of the first page. Local mode only.
import type { Notice, Page } from '../../local/types';
import { dayText } from '../ui/format';
import { html } from '../ui/html';

const line = (x: Notice) =>
  html`<p class="small" style="margin:8px 0 0">
    <a href="#s-${x.t}"><b>${x.t}</b></a
    >: ${x.text} <span class="dim">Noticed on ${dayText(x.at)}.</span>
  </p>`;
const KINDS = [
  ['move', 'Large price move'],
  ['signal', 'Changed signal'],
  ['report', 'Old figure or new report due'],
  ['mac', 'Mac notification after automatic loading'],
] as const;

export function noticeBox({ items, settings }: Page['notices'], mac = true) {
  const fresh = items.filter((x) => !x.read);
  const earlier = items.filter((x) => x.read);
  return html`<section class="panel" id="new" style="margin:0 0 18px">
    <h2 data-help="notices">New${fresh.length ? `: ${fresh.length}` : ''}</h2>
    ${fresh.length ? fresh.map(line) : html`<p class="dim" style="margin:0">Nothing new.</p>`}
    ${fresh.length ? html`<div class="row" style="margin-top:12px"><button data-notices="read">Mark all as read</button></div>` : ''}
    ${
      earlier.length
        ? html`<details style="margin-top:12px">
            <summary>Earlier notices: ${earlier.length}</summary>
            ${earlier.map(line)}
          </details>`
        : ''
    }
    <details style="margin-top:12px" data-notice-settings>
      <summary>Choose what I am told</summary>
      <label style="display:block;margin-top:10px"
        >Price move in a day of more than, %<input
          type="number"
          min="1"
          max="20"
          step="0.5"
          value="${settings.limit}"
          data-notice="limit"
      /></label>
      ${KINDS.filter(([k]) => mac || k !== 'mac').map(
        ([k, l]) =>
          html`<label class="chk"
            ><input type="checkbox" data-notice="${k}" ${settings[k] ? 'checked' : ''} />${l}</label
          >`,
      )}
      ${
        mac
          ? html`<p class="small dim" style="margin:10px 0 0">
                At most one Mac notification for each load, with the company and what happened. Never your holdings or
                amounts. It may appear under the name “Script Editor”.
              </p>
              <button data-notices="test" style="margin-top:8px">Show a test notification</button>`
          : ''
      }
    </details>
    <p class="small dim" style="margin:12px 0 0">Notices are information. They are no advice to buy or sell.</p>
  </section>`;
}
