import type { Context } from '../state';
import { html } from '../ui/html';
import { manual, stock } from './stock';
import { readChoice } from './widgets';

export function analyse(c: Context) {
  const { data, state } = c;
  return html`<div class="top">
      <h1>Analyse stocks</h1>
      <p class="dim">
        Enter one or more tickers. The analysis covers fair value, dividend source, P/E and the price chart.
      </p>
    </div>
    ${readChoice(state)}
    <form id="ask" class="row">
      <input
        id="q"
        style="flex:1 1 220px"
        placeholder="For example ${data.META.example}"
        aria-label="Tickers"
        autocomplete="off"
      /><button class="go">Analyse</button>
    </form>
    <p id="msg" class="small dim" style="margin-top:10px">
      ${data.META.source} holds data for ${Object.keys(data.STOCKS).join(', ') || 'no company yet'}. For any other
      ticker you can enter the figures yourself.
    </p>
    ${state.asked.map((t) => (state.get(t) ? stock(c, t) : manual(t, false, !data.META.demo, data)))}`;
}
