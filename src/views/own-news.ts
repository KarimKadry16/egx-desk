// "News" with real headlines. Local mode only: source, date, headline and link, no copied article.
import { age } from '../calc/briefing';
import type { Context } from '../state';
import { dayText } from '../ui/format';
import { html, joinHtml, link } from '../ui/html';
import { ALL_HEADLINES, headline, long, none, problems, short, shown } from './briefing';
import { readChoice } from './widgets';

const DAYS = 7;
const SHOWN = 40;
export function ownNews(c: Context) {
  const { data, state } = c;
  const n = data.news!;
  const names = ['All', 'Market', ...state.watch];
  const chosen = names.includes(state.news) ? state.news : 'All';
  const list = n.items.filter(
    (x) => chosen === 'All' || (chosen === 'Market' ? x.market || !x.about.length : x.about.includes(chosen)),
  );
  const whose = chosen === 'All' ? '' : chosen === 'Market' ? ' about the market' : ` about ${chosen}`;
  const recent = list.filter((x) => age(x, n.today) < DAYS);
  const top = recent.slice(0, SHOWN);
  const rest = [...recent.slice(SHOWN), ...list.filter((x) => age(x, n.today) >= DAYS)];
  const all = html`<section data-all>
    <h2 style="margin-top:22px">${ALL_HEADLINES}</h2>
    <div class="tags">
      ${names.map((t) => html`<button data-f="${t}" ${t === chosen ? html`class="go"` : ''} aria-pressed="${t === chosen}">${t}</button>`)}
    </div>
    <h2 style="margin-top:26px">Last ${DAYS} days${recent.length ? `: ${recent.length}` : ''}</h2>
    ${top.length ? top.map((x) => headline(x)) : html`<p>${chosen === 'All' || !n.tried ? none(n, DAYS) : none(n, DAYS, chosen === 'Market' ? ' for the market' : ` for ${chosen}`)}</p>`}
    ${
      rest.length
        ? html`<details id="news-older" style="margin-top:18px">
            <summary>More and older headlines: ${rest.length}</summary>
            ${rest.slice(0, 200).map((x) => headline(x))}
          </details>`
        : ''
    }
  </section>`;
  return html`<div class="top">
      <h1>News</h1>
      <p class="dim">
        Headlines about your companies and the Egyptian market, in the language of the source. The article itself is
        only on the page of the source. ${n.tried ? `Last look: ${n.tried}.` : ''}
      </p>
      <p class="row"><button data-news-load>Look for news now</button></p>
    </div>
    ${readChoice(state, ALL_HEADLINES)}
    <p data-length style="margin:0 0 8px"><b>${shown(c, list, recent.length, whose)}</b></p>
    ${state.read === '30' ? '' : html`<p class="small" data-to-top style="margin:0 0 8px"><button class="link" data-read="30">The most important first</button></p>`}
    ${n.since ? html`<p class="small" data-since style="color:var(--mid)"><b>News collected only since ${dayText(n.since)}.</b> Older headlines may be missing.</p>` : ''}
    ${problems(n, true)}${state.read === '30' ? short(c) : state.read === '3' ? long(c) : all}
    <details id="news-settings" style="margin-top:22px">
      <summary>Sources and names</summary>
      <section class="panel" id="news-sources" style="margin-top:14px">
        <h2>Sources</h2>
        <p class="small dim">
          The program reads the free news feeds of these websites about every four hours while it runs. It loads the
          same feeds for everybody and finds your companies on this computer, so no website learns your watchlist.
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
          headline or in the text that the feed contains. Some websites, such as Al Borsa and Hapi Journal, put only the
          beginning of each article into the feed. After a change, the last seven days are read again within some
          minutes.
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
        <details id="news-short" style="margin-top:18px">
          <summary>Short names in headlines</summary>
          <p class="small dim" style="margin-top:10px">
            Headlines often use only a part of a name. A short name counts if the full name stands in the text of the
            same article, and if the headline names no other company that is called alike. Example: “Amber” for Amber
            Mills, but not if the headline names Amber Shipping.
          </p>
          ${state.watch.map((t) => {
            const box = (kind: 'short' | 'others', label: string) =>
              html`<label style="display:block;margin-top:6px"
                >${label}<input
                  type="text"
                  dir="auto"
                  maxlength="600"
                  data-news-short="${t}"
                  data-kind="${kind}"
                  value="${(n.shorts[t]?.[kind] ?? []).join(', ')}"
              /></label>`;
            return html`<fieldset style="border:0;padding:0;margin:14px 0 0">
              <legend><b>${t}</b></legend>
              ${box('short', 'Short names')}${box('others', 'Other companies called alike, with their full names')}
            </fieldset>`;
          })}
        </details>
      </section>
    </details>
    <div class="note">
      Headlines are written by the websites named beside them, not by EGX Desk, and are not checked. They are
      information, not advice to buy or sell.
    </div>`;
}
