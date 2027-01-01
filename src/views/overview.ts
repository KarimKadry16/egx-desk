import type { Context } from '../state';
import { html } from '../ui/html';
import { showsTradingView } from '../ui/tradingview';
import { priceDays } from './company-notes';
import { chartPlace } from './own';
import { short } from './briefing';
import { cycleBox } from './cycle';
import { goldBox } from './gold-box';
import { marketLine } from './markets';
import { ring } from './ring';
import { todayPanel } from './today';
import { readChoice, sources } from './widgets';

/** The demo keeps the simple table of the mockup */
function enter({ state }: Context) {
  const s = state.watch.filter((t) => state.get(t));
  const have = state.holdings();
  const value = (t: string, i: number) => +((have[t] ?? state.hold[t])?.[i] ?? NaN).toFixed(4) || '';
  return html`<details id="hd">
    <summary>Enter my holdings</summary>
    <table>
      <thead>
        <tr>
          <th class="name">Stock</th>
          <th>Shares</th>
          <th>Average cost, EGP</th>
        </tr>
      </thead>
      ${s.map(
        (t) =>
          html`<tr>
            <td class="name">${t}</td>
            ${[0, 1].map((i) => html`<td><input type="number" min="0" step="any" data-h="${t}" data-i="${i}" aria-label="${t} ${i ? 'average cost' : 'shares'}" value="${value(t, i)}" /></td>`)}
          </tr>`,
      )}
    </table>
  </details>`;
}

/** Demo: the newest invented news */
const latest = ({ data }: Context) =>
  html`<section class="sec">
    <h2>Latest news</h2>
    ${data.NEWS.length ? '' : html`<p class="dim">${data.META.newsNote}</p>`}${data.NEWS.slice(0, 3).map(
      (n) =>
        html`<div class="art">
          <span class="kick small">${n.t.join(', ')}</span> <span class="small dim">${n.d}</span>
          <h3 style="margin:2px 0 6px;color:var(--ink);font-size:18px">${n.h}</h3>
          <p>${n.a}</p>
        </div>`,
    )}
    <p style="margin-top:16px"><a href="#news">All news</a></p>
  </section>`;

export function overview(c: Context) {
  const { data, state } = c;
  return html`<div class="hero">
      <svg viewBox="0 0 1000 330" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="sky" x2="0" y2="1">
            <stop stop-color="#1a0805" />
            <stop offset=".55" stop-color="#8c2f07" />
            <stop offset="1" stop-color="#f0861a" />
          </linearGradient>
          <radialGradient id="sun">
            <stop stop-color="#fff0b8" />
            <stop offset=".25" stop-color="#ffc24a" />
            <stop offset="1" stop-color="#ff7a00" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="au" x2="0" y2="1">
            <stop stop-color="#ffe49a" />
            <stop offset=".5" stop-color="#dc921d" />
            <stop offset="1" stop-color="#6b3606" />
          </linearGradient>
          <linearGradient id="au2" x2="0" y2="1">
            <stop stop-color="#b96a12" />
            <stop offset="1" stop-color="#3a1b04" />
          </linearGradient>
        </defs>
        <rect width="1000" height="330" fill="url(#sky)" />
        <circle cx="640" cy="150" r="230" fill="url(#sun)" />
        <g fill="#2a0d04" opacity=".5">
          <path
            d="M0 70q180-34 380 4t620-20v18q-300 40-560 22T0 92zM240 128q220-22 420 4t340-8v12q-260 22-420 12t-340 2z"
          />
        </g>
        ${[1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1].map((step, i) => {
          const h = step * 27;
          return html`<rect x="${430 + i * 28}" y="${300 - h}" width="24" height="${h}" fill="url(#au)" /><path
              d="M${454 + i * 28} ${300 - h}l5-5v${h}l-5 5z"
              fill="#5a2c05"
            /><path d="M${430 + i * 28} ${300 - h}l5-5h24l-5 5z" fill="#fff0bb" />`;
        })}
        ${[1, 2, 3, 4, 5, 4, 3, 2, 1].map((step, i) => {
          const h = step * 24;
          return html`<rect x="${790 + i * 22}" y="${300 - h}" width="19" height="${h}" fill="url(#au2)" />`;
        })}
        <path d="M0 300q300-24 520-6t480-4v40H0z" fill="#1c0b04" />
      </svg>
      <div class="shade"></div>
      <div>
        <span class="kick">${data.META.brief ?? `Market brief, ${data.META.date}`}</span>
        <h1>${data.BRIEF.a[0]}</h1>
      </div>
    </div>
    ${c.panel?.()}${cycleBox(c)}${data.news ? '' : readChoice(state)}
    <p>${data.BRIEF.a[1]}</p>
    ${marketLine(c)}
    ${
      data.news
        ? html`${short(c, true)}
            <p style="margin:16px 0"><a href="#news">3 minutes and all headlines</a></p>
            ${sources(data.BRIEF.l)}`
        : ''
    }
    ${
      !data.news && state.read !== '30'
        ? data.BRIEF.b.map(
            (x) =>
              html`<h3 class="kick">${x[0]}</h3>
                <p>${x[1]}</p>`,
          )
        : ''
    }${
      !data.news && state.read === 'full'
        ? [
            data.BRIEF.c.map(
              (x) =>
                html`<h3 class="kick">${x[0]}</h3>
                  <p>${x[1]}</p>`,
            ),
            sources(data.BRIEF.l),
          ]
        : ''
    }
    <div class="two">
      <section class="panel">
        <h2>Portfolio</h2>
        <p class="small dim">
          ${data.META.demo ? 'Sample holdings, valued at the latest price found.' : `My holdings. ${priceDays(c, (t) => state.holdings()[t]?.[0]! > 0)}`}
          Returns exclude dividends.
        </p>
        ${ring(c)} ${data.META.demo ? enter(c) : ''}
        <p style="margin:14px 0 0"><a href="#portfolio">Purchases, dividends and real gain</a></p>
      </section>
      ${goldBox(c)}
      <section class="panel">
        <h2>${data.META.indexTitle}</h2>
        <p class="small dim">${data.META.indexNote}</p>
        <svg class="chart" id="ix" role="img" aria-label="${data.META.indexTitle}, closing values"></svg>
        <p class="small dim" style="margin:8px 0 0">${data.META.indexLevels}</p>
      </section>
    </div>
    ${todayPanel(c)} ${showsTradingView(data) ? chartPlace('EGX30') : ''} ${data.news ? '' : latest(c)}`;
}
