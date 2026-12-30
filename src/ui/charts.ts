// Each chart is a function of its width that returns the drawing. show() puts it on the page
// and draws it again when the width changes.
import { kind } from '../calc/groups';
import { isSpike, levels, type Level } from '../calc/levels';
import type { Company, DailyPrices, Point } from '../data/types';
import type { GroupLines } from '../settings';
import { f, labelTime } from './format';
import { html, type Html } from './html';

export const GROUP_COLOURS = { Growth: '#cc8200', Income: '#3987e5', Both: '#d55181' };
const GREY = '#b3aaa0';
const LIGHT = '#f6f2ec';

type Drawing = { height: number; draw: (width: number) => Html };
const redraw = new WeakMap<Element, () => void>();
let observer: ResizeObserver | undefined;

export function show(id: string, chart: Drawing | null) {
  const el = document.getElementById(id);
  if (!el || !chart) return;
  const draw = () => {
    const W = el.clientWidth;
    if (!W) return;
    el.setAttribute('viewBox', `0 0 ${W} ${chart.height}`);
    el.innerHTML = chart.draw(W).text;
  };
  draw();
  redraw.set(el, draw);
  observer ??= new ResizeObserver((entries) => entries.forEach((e) => redraw.get(e.target)?.()));
  observer.observe(el);
}

/** Daily high, low and close with support and resistance */
export function priceBars(d: DailyPrices | undefined): Drawing | null {
  const k = levels(d);
  if (!d || !k) return null;
  const R = d.r;
  const H = 280;
  const [l, r, tp, b] = [8, 112, 16, 28];
  const lines = (name: string, all: Level[], colour: string) =>
    all.filter((x) => !x.y).map((x, i) => ({ name: `${name} ${i + 1}`, v: x.v, colour }));
  const near = [...lines('Resistance', k.R, '#f08a7a'), ...lines('Support', k.S, '#5fd0a5')];
  const v = R.flatMap((q) => [isSpike(q) ? q[3] : q[1], q[2]]).concat(near.map((x) => x.v));
  let lo = Math.min(...v);
  let hi = Math.max(...v);
  const m = (hi - lo) * 0.06 || 1;
  lo -= m;
  hi += m;
  const draw = (W: number) => {
    const x = (i: number) => l + 10 + (i * (W - l - r - 20)) / (R.length - 1);
    const y = (q: number) => tp + ((hi - Math.min(q, hi)) * (H - tp - b)) / (hi - lo);
    // Labels on the right keep at least 30 px distance
    const labels = [...near, { name: 'Close', v: k.C, colour: LIGHT }]
      .map((z) => ({ ...z, at: y(z.v) }))
      .sort((a, c) => a.at - c.at);
    for (let i = 1; i < labels.length; i++) labels[i]!.at = Math.max(labels[i]!.at, labels[i - 1]!.at + 30);
    let limit = H - b;
    for (const z of [...labels].reverse()) {
      z.at = Math.min(z.at, limit);
      limit = z.at - 30;
    }
    // Up to 24 days as in the mockup; with more days only as many dates as there is room for
    const gap = (W - l - r - 20) / (R.length - 1);
    const step = R.length > 24 ? Math.ceil(58 / gap) : W < 520 ? 6 : 4;
    const [tick, touch] = R.length > 24 ? [Math.min(6, gap * 0.7), gap] : [6, 16];
    return html`${near.map((z) => html`<line x1="${l}" x2="${W - r}" y1="${y(z.v)}" y2="${y(z.v)}" stroke="${z.colour}" stroke-width="1.5" stroke-dasharray="6 5" />`)}${R.map(
      (q, i) =>
        html`<line x1="${x(i)}" x2="${x(i)}" y1="${y(q[1])}" y2="${y(q[2])}" stroke="#e08f10" stroke-width="2" /><line
            x1="${x(i)}"
            x2="${x(i) + tick}"
            y1="${y(q[3])}"
            y2="${y(q[3])}"
            stroke="#ffd38a"
            stroke-width="2.5"
          /><rect
            x="${x(i) - touch / 2}"
            y="0"
            width="${touch}"
            height="${H - b}"
            fill="transparent"
            data-tip="${q[0]}: high ${f(q[1])}, low ${f(q[2])}, close ${f(q[3])}"
          />${(R.length - 1 - i) % step ? '' : html`<text x="${x(i)}" y="${H - 6}" text-anchor="middle" font-size="13" fill="${GREY}">${q[0]}</text>`}`,
    )}${labels.map((z) => html`<text x="${W - r + 8}" y="${z.at - 2}" font-size="13" fill="${GREY}">${z.name}</text><text x="${W - r + 8}" y="${z.at + 13}" font-size="14" font-weight="700" fill="${z.colour}">${f(z.v)}</text>`)}`;
  };
  return { height: H, draw };
}

/** Forecast growth against dividend yield */
/** `own`: approved growth rates of few companies, so the axes follow the values */
export function scatter(all: Company[], th: GroupLines, watch: string[], own = false): Drawing {
  const P = all.flatMap((c) => (c.g != null && c.y != null ? [{ ...c, g: c.g, y: c.y, q: kind(c, th) }] : []));
  const H = 400;
  const [l, r, t, b] = [44, 14, 22, 44];
  const [left, right] = own
    ? [Math.min(-4, ...P.map((c) => c.g - 3)), Math.max(24, th.g + 6, ...P.map((c) => c.g + 4))]
    : [-22, 78];
  const top = own ? Math.max(16, ...P.map((c) => c.y + 2)) : 16;
  const step = own && right - left <= 45 ? 5 : 20;
  const ticks = (from: number, to: number, by: number) =>
    Array.from({ length: Math.floor(to / by) - Math.ceil(from / by) + 1 }, (_, i) => (Math.ceil(from / by) + i) * by);
  const bold = html`font-weight="700"`;
  const T = (x: number, y: number, s: string, anchor = 'middle', colour = GREY, extra: Html | string = '') =>
    html`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="13" fill="${colour}" ${extra}>${s}</text>`;
  const draw = (W: number) => {
    const x = (v: number) => l + ((v - left) * (W - l - r)) / (right - left);
    const y = (v: number) => t + ((top - v) * (H - t - b)) / top;
    const h: Html[] = [
      ...ticks(0, top, top > 40 ? 20 : 5).flatMap((v) => [
        html`<line x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}" stroke="#2a2321" />`,
        T(l - 8, y(v) + 4, v + '%', 'end'),
      ]),
      ...ticks(left, right, step).map((v) => T(x(v), H - 24, v + '%')),
      T(
        W - r,
        H - 5,
        own ? 'Growth rate approved by you, including inflation' : 'Forecast profit growth a year',
        'end',
      ),
      T(4, 13, 'Dividend yield', 'start'),
      html`<line x1="${x(th.g)}" x2="${x(th.g)}" y1="${t}" y2="${H - b}" stroke="#8c7a66" stroke-dasharray="5 5" /><line
          x1="${l}"
          x2="${W - r}"
          y1="${y(th.y)}"
          y2="${y(th.y)}"
          stroke="#8c7a66"
          stroke-dasharray="5 5"
        />`,
      T(x(th.g) - 8, t + 14, 'Income', 'end', LIGHT, bold),
      T(W - r - 4, t + 14, 'Both', 'end', LIGHT, bold),
      T(W - r - 4, H - b - 12, 'Growth', 'end', LIGHT, bold),
      ...P.map(
        (c) =>
          html`<circle
            cx="${x(c.g)}"
            cy="${y(c.y)}"
            r="6"
            ${c.q && !c.q.lean ? html`fill="${GROUP_COLOURS[c.q.k]}" stroke="#141113" stroke-width="2"` : html`fill="#141113" stroke="${c.q ? GROUP_COLOURS[c.q.k] : '#8c847b'}" stroke-width="2"`}
          />`,
      ),
    ];
    // Ticker labels: the watchlist and the outer points first, each at the first free place around its dot
    type Box = [left: number, top: number, right: number, bottom: number];
    const boxes = P.map((c): Box => [x(c.g) - 6, y(c.y) - 6, x(c.g) + 6, y(c.y) + 6]);
    const rank = (c: { t: string; g: number; y: number }) =>
      (watch.includes(c.t) ? 100 : 0) + Math.abs(c.g - 15) + c.y * 3;
    for (const c of [...P].sort((a, e) => rank(e) - rank(a))) {
      const w = c.t.length * 8.4;
      const X = x(c.g);
      const Y = y(c.y);
      const places: [left: number, top: number, anchor: string, at: number][] = [
        [X + 9, Y - 8, 'start', X + 9],
        [X - 9 - w, Y - 8, 'end', X - 9],
        [X - w / 2, Y - 23, 'middle', X],
        [X - w / 2, Y + 8, 'middle', X],
      ];
      for (const [left, top, anchor, at] of places) {
        const q: Box = [left, top, left + w, top + 15];
        const outside = q[0] < l || q[2] > W - r || q[1] < t + 18 || q[3] > H - b;
        if (outside || boxes.some((o) => q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1])) continue;
        boxes.push(q);
        const mine = watch.includes(c.t);
        h.push(T(at, top + 12, c.t, anchor, mine ? LIGHT : GREY, mine ? bold : ''));
        break;
      }
    }
    return html`${h}${P.map((c) => html`<circle cx="${x(c.g)}" cy="${y(c.y)}" r="12" fill="transparent" data-tip="${c.n}: growth ${f(c.g, 1)}%, yield ${f(c.y, 1)}%" />`)}`;
  };
  return { height: H, draw };
}

/** Single closing values joined by a line, with the model value if there is one */
export function priceLine(pts: Point[] | undefined, today: string, fair: number | null, decimals = 2): Drawing | null {
  if (!pts || pts.length < 2) return null;
  const H = 270;
  const [l, r, t, b] = [8, 64, 22, 30];
  const v = pts.map((p) => p[1]).concat(fair || []);
  let lo = Math.min(...v);
  let hi = Math.max(...v);
  const m = (hi - lo) * 0.12 || 1;
  lo -= m;
  hi += m;
  const time = pts.map((p) => labelTime(p[0], today));
  const [first, last] = [time[0]!, time.at(-1)!];
  // A year of days: only the last one gets a dot, and each day its own narrow place to touch
  const many = pts.length > 60;
  const draw = (W: number) => {
    const x = (i: number) => l + 14 + ((time[i]! - first) * (W - l - r - 28)) / (last - first || 1);
    const y = (q: number) => t + ((hi - q) * (H - t - b)) / (hi - lo);
    const gap = (W - l - r - 28) / (pts.length - 1);
    // Dates from right to left, only where there is room
    const dated = new Set([pts.length - 1]);
    let edge = x(pts.length - 1);
    for (let i = pts.length - 2; i >= 0; i--)
      if (edge - x(i) > 82) {
        dated.add(i);
        edge = x(i);
      }
    return html`${[0, 1, 2, 3].map((i) => {
        const q = lo + ((hi - lo) * i) / 3;
        return html`<line x1="${l}" x2="${W - r}" y1="${y(q)}" y2="${y(q)}" stroke="#2a2321" /><text
            x="${W - r + 8}"
            y="${y(q) + 4}"
            fill="${GREY}"
            font-size="13"
            >${f(q, decimals > 1 && hi < 1000 ? 1 : 0)}</text
          >`;
      })}${
        fair
          ? html`<line
                x1="${l}"
                x2="${W - r}"
                y1="${y(fair)}"
                y2="${y(fair)}"
                stroke="#5fd0a5"
                stroke-width="2"
                stroke-dasharray="6 5"
              /><text x="${l + 4}" y="${y(fair) - 7}" fill="${LIGHT}" font-size="13">Model value ${f(fair)}</text>`
          : ''
      }<polyline
        points="${pts.map((p, i) => x(i) + ',' + y(p[1])).join(' ')}"
        fill="none"
        stroke="#e08f10"
        stroke-width="2"
      />${pts.map(
        (p, i) =>
          html`${many && i < pts.length - 1 ? '' : html`<circle cx="${x(i)}" cy="${y(p[1])}" r="5" fill="#e08f10" stroke="#141113" stroke-width="2" />`}<rect
              x="${x(i) - (many ? gap / 2 : 22)}"
              y="0"
              width="${many ? gap : 44}"
              height="${H}"
              fill="transparent"
              data-tip="${p[0]}: ${f(p[1], decimals)}"
            />${dated.has(i) ? html`<text x="${x(i)}" y="${H - 8}" fill="${GREY}" font-size="13" text-anchor="${i && x(i) > 40 ? 'middle' : 'start'}">${p[0]}</text>` : ''}`,
      )}`;
  };
  return { height: H, draw };
}
