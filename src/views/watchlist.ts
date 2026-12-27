import type { Context } from '../state';
import { html } from '../ui/html';
import { manual, stock } from './stock';
import { readChoice } from './widgets';

export function watchlist(c: Context) {
  const { data, state } = c;
  return html`<div class="top">
      <h1>Watchlist</h1>
      <p class="dim">Sample companies. Replace them with your own list.</p>
    </div>
    ${readChoice(state)}
    <form id="add" class="row">
      <input
        id="nt"
        style="flex:1 1 180px"
        maxlength="8"
        placeholder="Ticker, for example ${data.META.exampleAdd}"
        aria-label="Ticker to add"
        autocomplete="off"
      /><button class="go">Add company</button><button type="button" id="cp">Copy watchlist.json</button>
    </form>
    <p id="msg" class="small dim" role="status" style="margin-top:10px">Changes are saved in this browser.</p>
    ${state.watch.length ? state.watch.map((t) => (state.get(t) ? stock(c, t, true) : manual(t, true))) : html`<p>Your watchlist is empty.</p>`}`;
}
