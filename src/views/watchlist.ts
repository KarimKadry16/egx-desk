import { onlyWatching } from '../calc/watching';
import type { Context } from '../state';
import { html } from '../ui/html';
import { manual, stock } from './stock';
import { readChoice } from './widgets';

/** Own companies and companies that are only watched. It decides only about the order of loading. */
function kinds({ state }: Context) {
  const have = state.holdings();
  const option = (value: string, text: string, now: string) =>
    html`<option value="${value}" ${value === now ? 'selected' : ''}>${text}</option>`;
  return html`<details class="panel" id="watching" ${state.watchingOpen ? 'open' : ''}>
    <summary>My own companies, or only watching</summary>
    <p class="small dim">
      Each day the prices of your own companies and the index are loaded first. Companies that you only watch come last.
      By itself, a company without shares on “My portfolio” counts as only watching. Nothing else changes.
    </p>
    <div class="sl">
      ${state.watch.map((t) => {
        const chosen = Object.hasOwn(state.watching, t) ? String(state.watching[t]) : '';
        const self = onlyWatching(t, {}, have) ? 'only watching' : 'own company';
        return html`<label
          >${state.get(t)?.n ?? t}<select id="watching-${t}" data-watching="${t}">
            ${option('', `By itself: ${self}`, chosen)}${option('false', 'Own company', chosen)}${option('true', 'Only watching', chosen)}
          </select></label
        >`;
      })}
    </div>
  </details>`;
}

export function watchlist(c: Context) {
  const { data, state } = c;
  const own = !data.META.demo;
  return html`<div class="top">
      <h1>Watchlist</h1>
      <p class="dim">
        ${own ? 'My companies. The list is kept in a file on this computer.' : 'Sample companies. Replace them with your own list.'}
      </p>
    </div>
    ${c.panel?.()}${readChoice(state)}
    <form id="add" class="row">
      <input
        id="nt"
        style="flex:1 1 180px"
        maxlength="8"
        placeholder="Ticker, for example ${data.META.exampleAdd}"
        aria-label="Ticker to add"
        autocomplete="off"
      /><button class="go">Add company</button
      >${own ? '' : html`<button type="button" id="cp">Copy watchlist.json</button>`}
    </form>
    <p id="msg" class="small dim" role="status" style="margin-top:10px">
      ${own ? '' : 'Changes are saved in this browser.'}
    </p>
    ${own && state.watch.length ? kinds(c) : ''}${state.watch.length ? state.watch.map((t) => (state.get(t) ? stock(c, t, true) : manual(t, true, own, data))) : html`<p>Your watchlist is empty.</p>`}`;
}
