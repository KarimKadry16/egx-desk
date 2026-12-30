import { isSpike, levels, MIN_DAYS, type Level } from '../calc/levels';
import { thin } from '../calc/prices';
import type { DailyPrices } from '../data/types';
import type { Context } from '../state';
import { f, longDay, pc } from '../ui/format';
import { html } from '../ui/html';

/** Why a company has no levels: a newly listed company, or prices that wait for a decision */
export const noLevels = (d: DailyPrices) =>
  d.stop ?? `Only ${d.r.length} trading ${d.r.length === 1 ? 'day' : 'days'} so far. Levels need at least ${MIN_DAYS}.`;

/** Warning for a share that is hardly traded */
function thinNote(x: number | null | undefined) {
  const how = thin(x);
  return how
    ? html`<p style="color:var(--mid)">
        <b>Traded ${how}:</b> typically EGP ${f(x! / 1e6, 1)} million a day over the last 20 trading days. Support and
        resistance are less reliable.
      </p>`
    : '';
}

export function levelBox({ data, state }: Context, t: string) {
  const daily = data.DAILY[t];
  const k = levels(daily);
  if (!daily || !k)
    return html`<section class="sec">
      <h3 data-help="levels" style="margin:0 0 6px">Support and resistance</h3>
      <p class="dim">
        ${daily ? '– ' + noLevels(daily) : 'Not available: no daily high and low prices for this stock yet.'}
      </p>
    </section>`;
  const away = (x: number) => pc((x / k.C - 1) * 100);
  const at = (x: Level | undefined, w: string) => (x ? `${w} EGP ${f(x.v)} (${away(x.v)})` : `no ${w} level found`);
  const row = (n: string, x: Level | undefined) =>
    x &&
    html`<tr>
      <td class="name">${n}</td>
      <td>${f(x.v)}</td>
      <td>${away(x.v)}</td>
      <td>${x.y ? '52-week ' + (n[0] === 'R' ? 'high' : 'low') : x.n + (x.n === 1 ? ' day' : ' days')}</td>
    </tr>`;
  return html`<section class="sec">
    <h3 data-help="levels" style="margin:0 0 6px">Support and resistance</h3>
    <p>
      Nearest ${at(k.S[0], 'support')}, nearest ${at(k.R[0], 'resistance')}. Performance: ${pc(k.day)} on the last day,
      ${pc(k.five)} over 5 listed days, ${pc(k.all)} since ${longDay(daily.r[0]![0])}.
    </p>
    ${thinNote(state.get(t)?.turnover)}
    <svg
      class="chart"
      style="height:280px"
      id="b-${t}"
      role="img"
      aria-label="${t} daily price ranges with support and resistance levels"
    ></svg>
    <p class="small dim">
      Each bar runs from the day’s low to its high; the tick marks the
      close.${
        k.spike
          ? ` A one-day price spike on ${daily.r
              .filter(isSpike)
              .map((q) => longDay(q[0]))
              .join(' and ')} is cut off and not used.`
          : ''
      }
    </p>
    ${
      state.read === '30'
        ? ''
        : html`<div class="two">
            <section class="panel">
              <h3 style="margin-top:0">Levels from recent turning points</h3>
              <div class="scroll">
                <table>
                  <thead>
                    <tr>
                      <th class="name">Level</th>
                      <th>EGP</th>
                      <th>From close</th>
                      <th>Touched on</th>
                    </tr>
                  </thead>
                  ${row('Resistance 2', k.R[1])}${row('Resistance 1', k.R[0])}${row('Support 1', k.S[0])}${row('Support 2', k.S[1])}
                </table>
              </div>
            </section>
            <section class="panel">
              <h3 style="margin-top:0">Levels for the next trading day</h3>
              <div class="scroll">
                <table>
                  <thead>
                    <tr>
                      <th class="name">Level</th>
                      <th>EGP</th>
                      <th>From close</th>
                    </tr>
                  </thead>
                  ${(
                    [
                      ['Resistance 2', 'R2'],
                      ['Resistance 1', 'R1'],
                      ['Pivot point', 'P'],
                      ['Support 1', 'S1'],
                      ['Support 2', 'S2'],
                    ] as const
                  ).map(
                    ([n, q]) =>
                      html`<tr>
                        <td class="name">${n}</td>
                        <td>${f(k.p[q])}</td>
                        <td>${away(k.p[q])}</td>
                      </tr>`,
                  )}
                </table>
              </div>
            </section>
          </div>`
    }
    ${
      state.read === 'full'
        ? html`<p>
              A support is a price where falls have recently stopped; a resistance is a price where rises have stopped.
              The first table groups turning points of the listed days that lie within 1% of each other and counts the
              days that came within 0.5% of the level. More touches mean more traders have reacted there.
            </p>
            <p>
              The second table uses the standard pivot formula on the last day’s high (${f(k.H)}), low (${f(k.L)}) and
              close (${f(k.C)}). It is only meant for the next session. Levels often break, above all after company news
              or an interest rate decision, and they say nothing about what the company is worth.
            </p>`
        : ''
    }
  </section>`;
}
