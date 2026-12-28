import type { Context } from '../state';
import { html } from '../ui/html';
import { ownNews } from './own-news';
import { readChoice, sources } from './widgets';

export function news(c: Context) {
  const { data, state } = c;
  if (data.news) return ownNews(c);
  const ts = ['All', 'Market', ...state.watch],
    l = data.NEWS.filter((n) => state.news === 'All' || n.t.includes(state.news));
  return html`<div class="top">
      <h1>News</h1>
      <p class="dim">${data.META.newsNote}</p>
    </div>
    ${readChoice(state)}
    <div class="tags">
      ${ts.map((t) => html`<button data-f="${t}" ${t === state.news ? html`class="go"` : ''} aria-pressed="${t === state.news}">${t}</button>`)}
    </div>
    ${
      l.length
        ? l.map(
            (n) =>
              html`<article class="art">
                <span class="kick small">${n.t.join(', ')}</span> <span class="small dim">${n.d}</span>
                <h2>${n.h}</h2>
                <p>${n.a}</p>
                ${state.read !== '30' ? n.b.map((p) => html`<p>${p}</p>`) : ''}${
                  state.read === 'full'
                    ? n.c.map(
                        (x) =>
                          html`<h3>${x[0]}</h3>
                            <p>${x[1]}</p>`,
                      )
                    : ''
                }${sources(n.l)}
              </article>`,
          )
        : html`<p style="margin-top:24px">No news for ${state.news} in this run.</p>`
    }`;
}
