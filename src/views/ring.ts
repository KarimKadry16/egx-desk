import { portfolio } from '../calc/portfolio';
import type { Context } from '../state';
import { f, pc } from '../ui/format';
import { html } from '../ui/html';

const COLOURS = ['#cc8200', '#9085e9', '#199e70', '#3987e5', '#d55181'];

/** Portfolio circle: total return in the centre, each stock's share around it */
export function ring({ state }: Context) {
  const { show, V, C, gain } = portfolio(state.watch, state.holdings(), (t) => state.get(t)?.p);
  const taken = new Set<string>();
  const parts = show.map((r) => {
    let colour = r.t === 'Other' ? '#8c847b' : COLOURS[((state.watch.indexOf(r.t) % 5) + 5) % 5]!;
    if (taken.has(colour)) colour = COLOURS.find((q) => !taken.has(q)) || colour;
    taken.add(colour);
    return { ...r, colour, change: r.c ? pc((r.v / r.c - 1) * 100) : '–' };
  });
  const R = 88;
  const L = 2 * Math.PI * R;
  const gap = parts.length > 1 ? 3 : 0;
  let off = 0;
  const arcs = parts.map((r) => {
    const w = (r.v / V) * L;
    const o = off;
    off += w;
    return html`<circle
      cx="115"
      cy="115"
      r="${R}"
      fill="none"
      stroke="${r.colour}"
      stroke-width="26"
      stroke-dasharray="${Math.max(w - gap, 1)} ${L}"
      stroke-dashoffset="${-o}"
      transform="rotate(-90 115 115)"
      data-tip="${r.t}: ${f((r.v / V) * 100, 1)}% of value, ${r.change}"
    />`;
  });
  return html`<div class="ringbox">
    <svg viewBox="0 0 230 230" role="img" aria-label="Portfolio return ${C ? pc(gain) : 'not available'}">
      <circle cx="115" cy="115" r="${R}" fill="none" stroke="#221d1c" stroke-width="26" />
      ${V ? arcs : ''}
      <text x="115" y="113" text-anchor="middle" font-size="30" font-weight="800" fill="#f6f2ec">
        ${C ? pc(gain) : '–'}
      </text>
      <text x="115" y="138" text-anchor="middle" font-size="14" fill="#b3aaa0">
        ${C ? (V >= C ? '+' : '-') + 'EGP ' + f(Math.abs(V - C), 0) : 'Add holdings'}
      </text>
    </svg>
    <table class="leg">
      <thead>
        <tr>
          <th class="name">Holding</th>
          <th>Share</th>
          <th>Return</th>
        </tr>
      </thead>
      <tbody>
        ${parts.map(
          (r) =>
            html`<tr>
              <td class="name"><span class="sw" style="background:${r.colour}"></span>${r.t}</td>
              <td>${f((r.v / V) * 100, 0)}%</td>
              <td style="color:${r.v >= r.c ? 'var(--good)' : 'var(--low)'}">${r.change}</td>
            </tr>`,
        )}
      </tbody>
    </table>
  </div>`;
}
