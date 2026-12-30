// "Start and key": the first page in the copy for another person on Windows
import type { Pack, Page } from '../../local/types';
import { html, link } from '../ui/html';

export const DOWNLOADS = 'https://github.com/KarimKadry16/egx-desk/releases';

export function welcome({ status: s, data }: Page, pack: Pack, messages: string[]) {
  const watch = data.DEFAULT;
  const left = Math.max(0, s.limit - s.used);
  const names = Object.entries(pack.names);
  return html`<div class="top">
      <h1>${s.key && watch.length ? 'Start and key' : 'Welcome to EGX Desk'}</h1>
      <p class="dim">Three steps, then your prices appear. Everything you enter stays on this computer.</p>
    </div>
    <div role="status" id="pack-note">${messages.map((m) => html`<p style="color:var(--gold)">${m}</p>`)}</div>
    ${pack.newer ? html`<p class="note" id="pack-newer">Version ${pack.newer} is ready. You have ${pack.version}. ${link('Open the download page', DOWNLOADS)}. The guide shows how to update. Your data stays.</p>` : ''}
    <section class="panel" id="pack-key">
      <h2>1. Your key</h2>
      <p>
        ${
          s.key
            ? 'A key is stored. It is not shown here, and only EODHD gets it.'
            : html`EGX Desk loads the prices from EODHD. For this you need your own free key. Open
              ${link('the registration page of EODHD', 'https://eodhd.com/register')}, create an account with the free
              plan, copy the “API token” there and paste it here.`
        }
      </p>
      <form data-pack-form="key" class="row">
        <input
          type="password"
          name="value"
          style="flex:1 1 220px"
          maxlength="100"
          required
          autocomplete="off"
          spellcheck="false"
          aria-label="Your EODHD key"
          placeholder="${s.key ? 'Another key' : 'Paste your key here'}"
        /><button class="${s.key ? '' : 'go'}">${s.key ? 'Replace the key' : 'Save the key'}</button>
      </form>
      ${s.key ? html`<div class="row" style="margin-top:10px"><button data-pack="remove">Remove my key from this computer</button></div>` : ''}
      <p class="small dim" style="margin:12px 0 0">
        Your key is only for you. Do not give it to anybody. If your browser offers to save it as a password, choose
        “No”.
      </p>
    </section>
    <section class="panel" id="pack-companies" style="margin-top:18px">
      <h2>2. Your companies</h2>
      <p>
        ${s.key ? 'Type a name or a ticker and choose the company from the list.' : 'First save your key. Then EGX Desk knows the names of the companies.'}
        About 8 companies are a good start, because the free plan has only ${s.limit} requests a day.
      </p>
      ${
        watch.length
          ? html`<ul>
              ${watch.map((t) => html`<li><b>${pack.names[t] ?? t}</b> (${t}) <button data-rm="${t}" aria-label="Remove ${t}">Remove</button></li>`)}
            </ul>`
          : ''
      }
      <form data-pack-form="company" class="row">
        <input
          name="value"
          list="pack-names"
          style="flex:1 1 220px"
          maxlength="120"
          required
          autocomplete="off"
          aria-label="Company to add"
          placeholder="Name or ticker"
          ${s.key ? '' : 'disabled'}
        /><button class="${s.key && !watch.length ? 'go' : ''}" ${s.key ? '' : 'disabled'}>Add company</button>
      </form>
      <datalist id="pack-names">${names.map(([t, n]) => html`<option value="${t} ${n}"></option>`)}</datalist>
    </section>
    <section class="panel" id="pack-load" style="margin-top:18px">
      <h2>3. Load the prices</h2>
      <p>
        ${s.load ? `The next load needs up to ${s.load} requests. You have ${left} of ${s.limit} left today.` : s.last ? 'Your prices are up to date.' : 'First add a company.'}
      </p>
      <div class="row">
        <button
          class="${s.key && watch.length && s.load ? 'go' : ''}"
          data-step="load"
          ${s.key && s.load && left ? '' : 'disabled'}
        >
          Load prices
        </button>
      </div>
      <p class="small dim" style="margin:12px 0 0">
        After that, EGX Desk loads new prices by itself after each trading day, as long as its small window is open.
        ${s.last ? html`<a href="#overview">Go to the overview</a>` : ''}
      </p>
    </section>
    <section class="panel" id="pack-about" style="margin-top:18px">
      <h2>Good to know</h2>
      <ul>
        <li>Prices from EODHD are only for your own private use. Do not pass them on, also not as a picture.</li>
        <li>
          Without company figures, values and scores show a dash. Prices, news and your gains work. If you received a
          file with figures, open it on the page <a href="#figures">Company figures</a>.
        </li>
        <li>EGX Desk gives information, not advice to buy or sell.</li>
        <li>Your data is in this folder: <b style="overflow-wrap:anywhere">${pack.folder}</b></li>
        <li>
          This is version ${pack.version}. Once a day EGX Desk asks GitHub whether a newer version exists. Nothing about
          you is sent. ${link('Download page', DOWNLOADS)}
        </li>
      </ul>
    </section>`;
}
