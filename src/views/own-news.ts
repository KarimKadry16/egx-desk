// "News" with real headlines. Local mode only: source, date, headline and link, no copied article.
import type { NewsHeadline, NewsPage } from '../data/types';
import type { Context } from '../state';
import { dayText } from '../ui/format';
import { html, joinHtml, link } from '../ui/html';

const DAYS = 7;
const SHOWN = 40;
const age = (x: NewsHeadline, today: string) => (Date.parse(today) - Date.parse(x.day)) / 864e5;

const item = (x: NewsHeadline) =>
  html`<article class="art" data-news>
    <span class="kick small">${x.about.length ? x.about.join(', ') : 'Market'}</span>
    <span class="small dim">${dayText(x.day)}</span>
    <h3 dir="auto" lang="${x.lang}" style="margin:2px 0 6px;color:var(--ink);font-size:18px">${x.title}</h3>
    <p class="small dim">
      Read at the source:
      ${joinHtml(
        x.links.map((l) => link(l.source, l.url)),
        ', ',
      )}
    </p>
    ${x.links.slice(1).map((l) => html`<p class="small dim" dir="auto" lang="${x.lang}">${l.source}: ${l.title}</p>`)}
  </article>`;

/** The newest headlines for the first page */
export const latestNews = (n: NewsPage) =>
  html`${n.items.length ? n.items.slice(0, 3).map(item) : html`<p class="dim">${none(n)}</p>`}${problems(n)}`;

const none = (n: NewsPage) =>
  n.tried
    ? 'No headline found. That does not mean that nothing happened.'
    : 'The program has not looked for news yet. It does so when it starts.';

/** Sources that did not work must be seen on both pages */
function problems(n: NewsPage) {
  const bad = n.sources.filter((s) => s.on && s.error);
  return bad.length
    ? html`<p class="small" data-news-problems style="color:var(--mid)">
        ${bad.length} of ${n.sources.filter((s) => s.on).length} sources did not work at the last look:
        ${bad.map((s) => s.name).join(', ')}. News may be missing. <a href="#news">Details</a>
      </p>`
    : '';
}

export function ownNews({ data, state }: Context) {
  const n = data.news!;
  const names = ['All', 'Market', ...state.watch];
  const chosen = names.includes(state.news) ? state.news : 'All';
  const list = n.items.filter(
    (x) => chosen === 'All' || (chosen === 'Market' ? x.market || !x.about.length : x.about.includes(chosen)),
  );
  const recent = list.filter((x) => age(x, n.today) < DAYS);
  const top = recent.slice(0, SHOWN);
  const rest = [...recent.slice(SHOWN), ...list.filter((x) => age(x, n.today) >= DAYS)];
  return html`<div class="top">
      <h1>News</h1>
      <p class="dim">
        Headlines about your companies and the Egyptian market, in the language of the source. The article itself is
        only on the page of the source. ${n.tried ? `Last look: ${n.tried}.` : ''}
      </p>
    </div>
    <div class="tags">
      ${names.map((t) => html`<button data-f="${t}" ${t === chosen ? html`class="go"` : ''} aria-pressed="${t === chosen}">${t}</button>`)}
    </div>
    ${problems(n)}
    <h2 style="margin-top:26px">Last ${DAYS} days${recent.length ? `: ${recent.length}` : ''}</h2>
    ${top.length ? top.map(item) : html`<p>${chosen === 'All' || !n.tried ? none(n) : `No headline found for ${chosen}. That does not mean that nothing happened.`}</p>`}
    ${
      rest.length
        ? html`<details style="margin-top:18px">
            <summary>More and older headlines: ${rest.length}</summary>
            ${rest.slice(0, 200).map(item)}
          </details>`
        : ''
    }
    <section class="panel" id="news-sources" style="margin-top:22px">
      <h2>Sources</h2>
      <p class="small dim">
        The program reads the free news feeds of these websites about every four hours while it runs. It loads the same
        feeds for everybody and finds your companies on this computer, so no website learns your watchlist.
      </p>
      ${n.sources.map(
        (s) =>
          html`<div style="margin:12px 0 0" data-source="${s.id}">
            <label class="chk"
              ><input type="checkbox" data-news-source="${s.id}" ${s.on ? 'checked' : ''} />${s.name}</label
            >
            <p
              class="small ${s.on && s.error ? '' : 'dim'}"
              style="margin:0 0 0 30px${s.on && s.error ? ';color:var(--mid)' : ''}"
            >
              ${!s.on ? 'Switched off.' : s.error ? `Did not work: ${s.error} ${s.ok ? `Last success: ${s.ok}.` : 'It has not worked yet.'} The program tries again at the next look.` : s.ok ? `Worked on ${s.ok}.` : 'Not read yet.'}
              ${s.on && s.left ? `${s.left} ${s.left === 1 ? 'headline was' : 'headlines were'} left out because of unnamed sources or rumours.` : ''}
              ${link('Open the website', s.home)}
            </p>
          </div>`,
      )}
      <div class="row" style="margin-top:14px"><button data-news-load>Look for news now</button></div>
      <p class="small dim" style="margin:14px 0 0">
        These have no feed that the program may read. Open them yourself:
        ${joinHtml(
          n.byHand.map(([name, url]) => link(name, url)),
          ', ',
        )}.
        Official announcements appear there first, so some of them are missing on this page.
      </p>
    </section>
    <section class="panel" id="news-names" style="margin-top:18px">
      <h2>Names the program looks for</h2>
      <p class="small dim">
        Separate several names with a comma, also in Arabic. A company is found only if one of its names stands in the
        headline or at the beginning of the text.
      </p>
      ${state.watch.map(
        (t) =>
          html`<label style="display:block;margin-top:10px"
            >${t}<input
              type="text"
              dir="auto"
              maxlength="600"
              data-news-names="${t}"
              value="${(n.names[t] ?? []).join(', ')}"
          /></label>`,
      )}
    </section>
    <div class="note">
      Headlines are written by the websites named beside them, not by EGX Desk, and are not checked. They are
      information, not advice to buy or sell.
    </div>`;
}
