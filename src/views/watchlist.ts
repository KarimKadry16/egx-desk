import type { Context } from '../state';
import { html } from '../ui/html';
import { manual, stock } from './stock';
import { readChoice } from './widgets';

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
    ${state.watch.length ? state.watch.map((t) => (state.get(t) ? stock(c, t, true) : manual(t, true, own, data))) : html`<p>Your watchlist is empty.</p>`}`;
}
