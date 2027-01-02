// The economic cycle: a box for the first page, and a page of its own. All rules are in calc/cycle.ts.
import {
  assess,
  check,
  LATER,
  PHASES,
  quarterText,
  type Assessment,
  type CyclePage,
  type Phase,
  type Step,
} from '../calc/cycle';
import type { Context } from '../state';
import { dayText, f } from '../ui/format';
import { html, link, type Html } from '../ui/html';
import { monthText } from './inflation';

type Shown = Phase | 'Recession';
const percent = (x: number, n = 1) => `${f(x, n)}%`;
const signed = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${f(Math.abs(x), 1)}`;
/** Place of the dot on the wave */
const PLACE: Record<Shown, number> = {
  Recovery: 0.125,
  Upswing: 0.375,
  Slowdown: 0.6,
  Downturn: 0.86,
  Recession: 0.97,
};
const MEANING: Record<Shown, { what: string; feels: string; recession: string }> = {
  Recovery: {
    what: 'Growth is lower than usual, but rising again.',
    feels: 'Business slowly gets better.',
    recession: 'No. A recovery comes after a downturn or a recession.',
  },
  Upswing: {
    what: 'Growth is higher than usual and still rising.',
    feels: 'Companies often sell more and hire more people. Prices often rise faster.',
    recession: 'No. This is the strongest phase.',
  },
  Slowdown: {
    what: 'Growth is higher than usual, but falling.',
    feels: 'The economy still grows well, only with less speed.',
    recession: 'No. Growth is still higher than usual.',
  },
  Downturn: {
    what: 'Growth is lower than usual and falling.',
    feels: 'Companies often sell less and become careful.',
    recession: 'Not always. In a downturn the economy can still grow a little.',
  },
  Recession: {
    what: 'The economy is smaller than one year before, two quarters in a row.',
    feels: 'It is not a separate phase. The word is added to the phase when this happens.',
    recession: 'Yes.',
  },
};
type Question = 'cash' | 'debt' | 'size' | 'div' | 'cheap' | 'dear' | 'fill' | 'profit' | 'why';
export const QUESTIONS: Record<Question, [question: string, why: string]> = {
  cash: ['Do you have enough cash?', 'So you never have to sell when prices are low.'],
  debt: ['Which of your companies have a lot of debt?', 'High interest rates hurt them most.'],
  size: ['Is too much money in one company or sector?', 'One bad report would then hit you hard.'],
  div: ['Are the dividends covered by profit?', 'If not, the dividend may be cut.'],
  cheap: [
    'Which good companies are at or below my lower limit?',
    'A lower price is only good if the company is still healthy.',
  ],
  dear: ['Which of my shares are at or above my upper limit?', 'In good times people often pay too much.'],
  fill: ['Is your cash reserve full?', 'It is easier to save in good times.'],
  profit: ['Whose profit is rising again?', 'It shows which companies are really recovering.'],
  why: ['Did the company get worse, or only the price?', 'A falling price alone says little about the business.'],
};
const BAD: Question[] = ['cash', 'why', 'div', 'debt'];
export const CHECKLIST: Record<Shown, Question[]> = {
  Recovery: ['profit', 'debt', 'cheap', 'size'],
  Upswing: ['dear', 'size', 'fill', 'debt'],
  Slowdown: ['cash', 'debt', 'size', 'div', 'cheap'],
  Downturn: BAD,
  Recession: BAD,
};
const isShown = (x?: string): x is Shown => !!x && Object.hasOwn(MEANING, x);
const word = (x: string) => x[0]!.toUpperCase() + x.slice(1);

/** One wave with four phases. The colours are those of the page. */
function wave(phase: Shown | undefined, label: string) {
  const X = (x: number) => 16 + x * 448;
  const Y = (x: number) => 118 + Math.cos(2 * Math.PI * x) * 72;
  const line = Array.from(
    { length: 101 },
    (_, i) => `${i ? 'L' : 'M'}${X(i / 100).toFixed(1)} ${Y(i / 100).toFixed(1)}`,
  );
  const n = phase === 'Recession' ? 3 : phase ? PHASES.indexOf(phase) : -1;
  const at = phase ? PLACE[phase] : 0;
  // The label stands where the line is not
  const left = at < 0.5;
  const alt = phase
    ? `Wave with the phases ${PHASES.join(', ')}. ${label || 'The dot'} is in: ${PHASES[n]}`
    : `Wave with the phases ${PHASES.join(', ')}. Today is unclear.`;
  return html`<svg class="wave" viewBox="0 0 480 250" role="img" aria-label="${alt}">
    ${phase ? html`<rect x="${X(n / 4)}" y="14" width="112" height="222" rx="8" fill="var(--sel)" />` : ''}
    <path d="M16 118H464" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="5 5" />
    <path d="${line.join('')}" fill="none" stroke="var(--gold)" stroke-width="4" stroke-linecap="round" />
    ${PHASES.map((p, i) => html`<text x="${X(i / 4) + 56}" y="228" text-anchor="middle" font-size="16" font-weight="${i === n ? 700 : 400}" fill="${i === n ? 'var(--gold)' : 'var(--dim)'}">${p}</text>`)}
    <text x="20" y="110" font-size="14" fill="var(--dim)">usual level</text>
    ${phase ? html`<circle cx="${X(at)}" cy="${Y(at)}" r="10" fill="var(--ink)" stroke="var(--panel)" stroke-width="3" />` : ''}
    ${phase && label ? html`<text x="${X(at) + (left ? -16 : 16)}" y="${Y(at) - 8}" text-anchor="${left ? 'end' : 'start'}" font-size="17" font-weight="700" fill="var(--ink)">${label}</text>` : ''}
  </svg>`;
}

/** One simple sentence */
function sentence(a: Assessment) {
  if (!a.phase) return `The phase is unclear. ${a.why}`;
  if (a.kept) return `Growth has hardly changed against half a year ago, so the phase of the quarter before stays.`;
  const [high, up] = [a.now! > a.usual!, a.now! > a.before!];
  const usual = high ? 'higher' : 'lower';
  return `Growth is ${usual} than usual${high === up ? ', and' : ', but'} ${up ? 'higher' : 'lower'} than half a year ago.`;
}
const title = (a: Assessment) => `${a.phase ?? 'Unclear'}${a.recession ? ', recession' : ''}`;
const fact = (value: string, name: string) => html`<div><b>${value}</b><span>${name}</span></div>`;

export function cycleBox({ data }: Context) {
  const page = data.cycle;
  const a = assess(page.input, page.rules);
  return html`<section class="panel cycle" id="cycle-box">
    <div>
      <div class="dim">Economic cycle in ${page.place}</div>
      <h2 data-help="cycle">${title(a)}</h2>
      <p>${sentence(a)}</p>
      <div class="facts">
        ${fact(a.growth === undefined ? '–' : percent(a.growth), a.q ? `growth, ${quarterText(a.q)}` : 'growth')}
        ${fact(word(a.prices.pressure ?? 'unclear'), 'price pressure')} ${fact(word(a.certainty), 'certainty')}
      </div>
      ${page.proposed || a.todo.length ? html`<p class="small" style="color:var(--mid)" data-cycle-todo>${page.proposed ? 'Prepared figures wait for your confirmation.' : a.todo[0]}</p>` : ''}
      <p style="margin:0"><a class="go" href="#cycle">See how this is calculated</a></p>
    </div>
    ${wave(a.phase, 'Today')}
  </section>`;
}

/** Growth of every quarter as bars, also below zero */
function bars(a: Assessment) {
  const all = a.all;
  const [W, H, top] = [48, 190, 26];
  const v = all.flatMap((x) => (x.growth === undefined ? [] : [x.growth]));
  const hi = Math.max(1, ...v, a.usual ?? 0);
  const lo = Math.min(0, ...v);
  const y = (x: number) => top + ((hi - x) * H) / (hi - lo);
  const width = all.length * W;
  const bottom = top + H + (lo < 0 ? 18 : 0);
  // Where the dashed line would run through a number, the number moves to the other side of the line
  const line = a.usual === undefined ? NaN : y(a.usual);
  const place = (g?: number) => {
    const at = g === undefined ? y(0) - 6 : g < 0 ? y(g) + 15 : y(g) - 7;
    if (!(line > at - 14 && line < at + 5)) return at;
    return g !== undefined && g < 0 ? line + 16 : line - 7;
  };
  const colour = (i: number) => {
    const back = all.length - 1 - i;
    return back < 2 ? 'var(--gold)' : back < 4 ? '#a8712a' : '#6a5d53';
  };
  return html`<div class="scroll" id="cycle-bars">
    <svg
      width="${width}"
      height="${bottom + 46}"
      viewBox="0 0 ${width} ${bottom + 46}"
      role="img"
      aria-label="Growth by quarter. The same numbers are in the table “Every quarter” below."
    >
      ${all.map((x, i) => {
        const mid = i * W + W / 2;
        const g = x.growth;
        const [part, year] = [quarterText(x.q).slice(0, -5), x.q.slice(0, 4)];
        return html`${g === undefined ? '' : html`<rect x="${i * W + 4}" y="${Math.min(y(g), y(0))}" width="${W - 8}" height="${Math.max(1, Math.abs(y(g) - y(0)))}" rx="3" fill="${colour(i)}" />`}
          <text x="${mid}" y="${bottom + 16}" class="q">${part.replace(' to ', '–').split('–')[0]}–</text
          ><text x="${mid}" y="${bottom + 29}" class="q">${part.split(' to ')[1]}</text
          ><text x="${mid}" y="${bottom + 43}" class="q">${year}</text>`;
      })}
      ${lo < 0 ? html`<path d="M0 ${y(0)}H${width}" stroke="var(--dim)" />` : ''}
      ${a.usual === undefined ? '' : html`<path d="M0 ${y(a.usual)}H${width}" stroke="#d8cfc4" stroke-width="2" stroke-dasharray="6 5" />`}
      ${all.map(({ growth: g }, i) => html`<text x="${i * W + W / 2}" y="${place(g)}" class="n">${f(g, 1)}</text>`)}
    </svg>
  </div>`;
}

function growthPart(p: CyclePage, a: Assessment) {
  const typed = (q: string) => p.typed.growth[q];
  const key = (colour: string, text: string) => html`<span><i style="background:${colour}"></i>${text}</span>`;
  const last = p.loaded.last;
  const heading =
    a.now === undefined
      ? 'Growth by quarter'
      : `Growth ${Math.abs(a.now - a.before!) < 0.05 ? 'stayed at' : `${a.now > a.before! ? 'rose' : 'fell'} from ${percent(a.before!, 2)} to`} ${percent(a.now, 2)} on average`;
  return html`<section class="sec" id="cycle-growth">
    <h2>${heading}</h2>
    <p class="dim">Growth of the economy compared with the same quarter one year before, in percent.</p>
    <div class="panel">
      ${
        a.all.length
          ? html`<div class="key">
                ${a.now === undefined ? '' : html`${key('var(--gold)', `Last two quarters: ${percent(a.now, 2)}`)}${key('#a8712a', `The two before: ${percent(a.before!, 2)}`)}`}
                ${a.usual === undefined ? '' : html`<span><i class="dash"></i>Usual level: ${percent(a.usual, 2)}</span>`}
              </div>
              ${bars(a)}`
          : html`<p style="margin:0">No growth figures yet.${p.own ? ' The program loads them by itself.' : ''}</p>`
      }
    </div>
    ${
      a.all.length
        ? html`<details id="cycle-quarters">
            <summary>Every quarter</summary>
            <p class="small dim" data-corrected>
              These phases use figures that were corrected later. At the time, some figures were different or not yet
              published, so the rule would have been worse than it looks here. Until enough earlier quarters are known,
              the phase is unclear.
            </p>
            <div class="scroll">
              <table>
                <thead>
                  <tr>
                    <th class="name">Quarter</th>
                    <th>Growth, %</th>
                    <th>Usual, %</th>
                    <th>Phase</th>
                    <th>Source</th>
                  </tr>
                </thead>
                <tbody>
                  ${[...a.all].reverse().map((x: Step) => {
                    const own = last && x.q <= last ? undefined : typed(x.q);
                    return html`<tr>
                      <td class="name">${quarterText(x.q)}</td>
                      <td>${f(x.growth, 1)}</td>
                      <td>${f(x.usual, 2)}</td>
                      <td>
                        ${x.phase ?? 'unclear'}${x.recession ? ', recession' : ''}${x.kept ? ' (kept)' : x.phase && x.near ? ' (close to a limit)' : ''}
                      </td>
                      <td>
                        ${own ? html`${own.url ? link('entered', own.url) : 'entered'}` : x.growth === undefined ? 'missing' : p.own ? 'loaded' : 'invented'}
                      </td>
                    </tr>`;
                  })}
                </tbody>
              </table>
            </div>
          </details>`
        : ''
    }
  </section>`;
}

function whyPart(p: CyclePage, a: Assessment) {
  const r = p.rules;
  const [now, before, usual] = [a.now, a.before, a.usual].map((x) => (x === undefined ? '–' : percent(x, 2)));
  const last = a.all.slice(-2);
  const moved = last.length === 2 && last[0]!.growth !== undefined && last[1]!.growth !== undefined;
  const diff = moved ? last[1]!.growth! - last[0]!.growth! : 0;
  return html`<section class="panel" id="cycle-why">
    <h3>Why it says “${title(a)}”</h3>
    ${
      a.phase
        ? html`<p>
            ${now} is ${a.now! > a.usual! ? 'above' : 'below'} the usual ${usual}.
            ${a.kept ? `Against the ${before} of the two quarters before it changed by less than ${r.tie} points. That is too little for a new phase, so the phase of the quarter before stays.` : `It is ${a.now! > a.before! ? 'above' : 'below'} the ${before} of the two quarters before, so growth is ${a.now! > a.before! ? 'rising' : 'falling'}.`}
          </p>`
        : html`<p>${a.why}</p>`
    }
    ${moved && Math.abs(diff) >= 0.05 ? html`<p>The newest quarter alone went ${diff > 0 ? 'up' : 'down'}, from ${percent(last[0]!.growth!)} to ${percent(last[1]!.growth!)}.</p>` : ''}
    ${a.recession ? html`<p><b>Recession:</b> in the last two quarters the economy was smaller than one year before.</p>` : ''}
    <h3>Certainty: ${a.certainty}</h3>
    ${
      a.against.length
        ? html`<ul>
            ${a.against.map((x) => html`<li>${x}</li>`)}
          </ul>`
        : html`<p>
            ${a.phase ? 'Prices, interest rate and unemployment do not speak against it.' : 'Without a phase there is no certainty.'}
          </p>`
    }
    <details id="cycle-rule">
      <summary>The rule</summary>
      <ul>
        <li>“Now” is the average growth of the last two quarters, “before” that of the two before.</li>
        <li>
          “Usual” is the middle value (median) of up to ${r.most} quarters before the last two, and needs at least
          ${r.least}.
        </li>
        <li>
          Above usual and rising: upswing. Above and falling: slowdown. Below and rising: recovery. Below and falling:
          downturn.
        </li>
        <li>
          If now and before differ by less than ${r.tie} points, the phase of the quarter before stays, with low
          certainty.
        </li>
        <li>
          If both differences are smaller than ${r.near} points, a quarter is missing, or the newest one ended more than
          ${r.old} months ago: unclear.
        </li>
        <li>
          Certainty is low if growth is closer than ${r.near} points to a limit, if price pressure is high, if figures
          are missing, or if two figures speak against the phase. With one it is medium.
        </li>
        <li>
          Against an upswing or a recovery speak: inflation or the interest rate rose by more than ${r.against} points
          in a year. Against every phase: unemployment moved the other way.
        </li>
      </ul>
    </details>
  </section>`;
}

function pricesPart(p: CyclePage, a: Assessment) {
  const { prices: x, rate, jobs } = a;
  const r = p.rules;
  const limit = (y: { level: number; rise: number }) =>
    `${y.level}% or more, or ${y.rise} points or more above the year before`;
  return html`<section class="panel" id="cycle-prices">
    <h3>Price pressure: ${x.pressure ?? 'unclear'}</h3>
    <div class="facts">
      ${fact(x.level === undefined ? '–' : percent(x.level), `inflation${x.month ? `, ${monthText(x.month)}` : ''}`)}
      ${fact(rate ? percent(rate.v) : '–', rate ? `deposit rate of the central bank, decided on ${dayText(rate.d)}` : 'deposit rate of the central bank, not entered')}
      ${fact(jobs ? percent(jobs.v) : '–', jobs ? `unemployment, ${quarterText(jobs.q)}` : 'unemployment, not entered')}
    </div>
    ${x.pressure ? '' : html`<p>${x.why}</p>`}
    ${x.rise === undefined ? '' : html`<p>Inflation of one year before was ${Math.abs(x.rise) < 0.05 ? 'the same' : `${f(Math.abs(x.rise), 1)} points ${x.rise > 0 ? 'lower' : 'higher'}`}.</p>`}
    ${rate?.by === undefined ? '' : html`<p>With the last decision the rate ${rate.by ? `changed by ${signed(rate.by)} points` : 'stayed unchanged'}.</p>`}
    <p>High price pressure can end a good phase early. It does not change the phase, only the certainty.</p>
    <p class="small dim" style="margin:0">
      High: inflation of ${limit(r.high)}. Raised: ${limit(r.raised)}. One of the two is enough. These limits are only
      for ${p.place}.
    </p>
  </section>`;
}

const SOURCE = 'MSCI Cyclical and Defensive Sectors Indexes, method of November 2022';
/** `url`: only private copies have the link, the demo opens no other website */
const sectors = (url?: string) =>
  html`<section class="sec" id="cycle-sectors">
    <h2>Which sectors usually react strongly</h2>
    <div class="two">
      <section class="panel">
        <h3>Usually react strongly</h3>
        <ul>
          <li>Building and property</li>
          <li>Raw materials</li>
          <li>Industry</li>
          <li>Banks and other financial companies</li>
          <li>Cars, travel and other large purchases</li>
          <li>Technology, telephone and media</li>
        </ul>
      </section>
      <section class="panel">
        <h3>Usually steadier</h3>
        <ul>
          <li>Food and other daily goods</li>
          <li>Medicine and health</li>
          <li>Electricity, gas and water</li>
          <li>Energy</li>
        </ul>
      </section>
    </div>
    <p class="small dim">
      Exceptions: energy companies depend a lot on the oil price, and banks can earn more when interest rates are high.
      This is a general pattern from large stock markets. A single company, or a smaller market, can behave differently.
      Source: ${url ? link(SOURCE, url) : SOURCE}.
    </p>
  </section>`;

function savedPart(p: CyclePage, a: Assessment) {
  // Only the last result of each quarter counts
  const last = [...new Map(p.saved.map((x) => [x.q, x])).values()];
  const checked = last.flatMap((x) => {
    const later = x.phase === 'unclear' ? undefined : check(x, a.all);
    return later ? [{ x, later }] : [];
  });
  const right = checked.filter(({ x, later }) => x.phase === later).length;
  return html`<details id="cycle-saved">
    <summary>Was the rule right? Saved results</summary>
    <p>
      Every new result is saved and never changed. When ${LATER} more quarters are known, it is compared with what the
      corrected figures say then.
      <b>${checked.length ? `${right} of ${checked.length} were the same.` : 'Nothing can be compared yet.'}</b>
    </p>
    ${
      p.saved.length
        ? html`<div class="scroll">
            <table>
              <thead>
                <tr>
                  <th class="name">Saved on</th>
                  <th>Quarter</th>
                  <th>Phase</th>
                  <th>Certainty</th>
                  <th>Price pressure</th>
                  <th>With later figures</th>
                </tr>
              </thead>
              <tbody>
                ${[...p.saved].reverse().map(
                  (x) =>
                    html`<tr>
                      <td class="name">${dayText(x.at)}</td>
                      <td>${quarterText(x.q)}</td>
                      <td>${x.phase}</td>
                      <td>${x.certainty}</td>
                      <td>${x.pressure}</td>
                      <td>${check(x, a.all) ?? 'too early'}</td>
                    </tr>`,
                )}
              </tbody>
            </table>
          </div>`
        : ''
    }
  </details>`;
}

const field = (label: string, input: Html) => html`<label>${label}${input}</label>`;
/** Private copies: figures entered by hand */
function ownPart(p: CyclePage) {
  const day = p.input.today;
  // Quarters that have ended
  const ended: string[] = [];
  for (let i = +day.slice(0, 4) * 4 + Math.floor((+day.slice(5, 7) - 1) / 3) - 1; ended.length < 24; i--)
    ended.push(`${Math.floor(i / 4)}-Q${(i % 4) + 1}`);
  const quarters = html`<select name="q">
    ${ended.map((q) => html`<option value="${q}">${quarterText(q)}</option>`)}
  </select>`;
  const from = html`${field('Source', html`<input name="source" type="text" maxlength="120" required />`)}
  ${field('Link, if there is one', html`<input name="url" type="url" maxlength="300" placeholder="https://" />`)}`;
  const form = (kind: string, name: string, fields: Html) =>
    html`<form data-cycle-form="${kind}" id="cycle-form-${kind}">
      <h3>${name}</h3>
      <div class="sl">${fields}${from}</div>
      <p><button>Save</button> <span role="status"></span></p>
    </form>`;
  const value = (label: string, min: number) =>
    field(label, html`<input name="v" type="number" step="any" min="${min}" max="100" required />`);
  type Line = { kind: string; id: string; name: string; v: number; source: string; url?: string };
  const lines: Line[] = [
    ...[...p.typed.rates]
      .reverse()
      .map((x) => ({ ...x, kind: 'rate', id: x.d, name: `Deposit rate, ${dayText(x.d)}` })),
    ...(['growth', 'jobs'] as const).flatMap((kind) =>
      Object.entries(p.typed[kind])
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([q, x]) => ({
          ...x,
          kind,
          id: q,
          name: `${kind === 'growth' ? 'Growth' : 'Unemployment'}, ${quarterText(q)}`,
        })),
    ),
  ];
  return html`<details id="cycle-enter">
    <summary>Enter figures</summary>
    <p>
      Growth is loaded only up to ${p.loaded.last ? quarterText(p.loaded.last) : 'the last quarter of the source'}.
      Newer quarters, the interest rate and unemployment are entered here, each with its source. A second entry for the
      same quarter or day replaces the first one.
    </p>
    ${form('growth', 'Growth of a quarter', html`${field('Quarter', quarters)}${value('Growth against the year before, %', -25)}`)}
    ${form('rate', 'Interest rate decision', html`${field('Day of the decision', html`<input name="d" type="date" max="${day}" required />`)}${value('Deposit rate, %', 0)}${field('Changed by, points. 0 if unchanged', html`<input name="by" type="number" step="any" min="-20" max="20" />`)}`)}
    ${form('jobs', 'Unemployment of a quarter', html`${field('Quarter', quarters)}${value('Unemployment, %', 0)}`)}
    ${
      lines.length
        ? html`<h3>Entered figures</h3>
            <div class="scroll">
              <table>
                <thead>
                  <tr>
                    <th class="name">Figure</th>
                    <th>%</th>
                    <th>Source</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  ${lines.map(
                    (x) =>
                      html`<tr>
                        <td class="name">${x.name}</td>
                        <td>${f(x.v, 1)}</td>
                        <td>${x.url ? link(x.source, x.url) : x.source}</td>
                        <td>
                          <button data-cycle-remove="${x.kind}" data-id="${x.id}" aria-label="Remove: ${x.name}">
                            Remove
                          </button>
                        </td>
                      </tr>`,
                  )}
                </tbody>
              </table>
            </div>`
        : ''
    }
  </details>`;
}

function notes(p: CyclePage, a: Assessment) {
  const { most, fits, compared } = p.joined;
  const typed = Object.keys(p.typed.growth).length;
  return html`${
    p.proposed
      ? html`<section class="panel" id="cycle-proposed">
          <h2>Prepared figures: please confirm</h2>
          <p>They are used only after your click. You can remove or replace each one later under “Enter figures”.</p>
          <ul>
            ${p.proposed.list.map((x) => html`<li>${x.text} (${x.url ? link(x.source, x.url) : x.source})</li>`)}
          </ul>
          ${p.proposed.compare ? html`<p>Also ${p.proposed.compare} published growth rates of earlier quarters. They are only compared with the loaded ones.</p>` : ''}
          <p style="margin:0">
            <button data-cycle-confirm="${p.proposed.seal}">These figures are right: use them</button>
          </p>
        </section>`
      : ''
  }
  ${a.todo.map((x) => html`<p style="color:var(--mid)" data-cycle-todo>${x}</p>`)}
  ${
    fits
      ? ''
      : html`<p style="color:var(--mid)" data-cycle-differ>
          <b>The two growth sources do not fit together.</b> For ${quarterText(most!.q)} they differ by
          ${f(most!.by, 2)} points; the limit is ${p.rules.differ}. The entered quarters are not used until this is
          checked.
        </p>`
  }
  ${p.own && typed && fits ? html`<p class="small dim" data-cycle-joined>${compared ? `The entered growth rates were compared with the loaded ones in ${compared} quarters. The largest difference is ${f(most!.by, 2)} points; the limit is ${p.rules.differ}.` : 'No quarter is in both growth sources, so they could not be compared.'}</p>` : ''}`;
}

export function cycle(c: Context) {
  const { data, state } = c;
  const p = data.cycle;
  const a = assess(p.input, p.rules);
  const today: Shown | undefined = a.recession ? 'Recession' : a.phase;
  const chosen: Shown = isShown(state.phase) ? state.phase : (today ?? 'Recovery');
  const m = MEANING[chosen];
  const v = a.all.flatMap((x) => (x.growth === undefined ? [] : [x.growth]));
  const never = chosen === 'Recession' && v.length && !a.all.some((x) => x.recession);
  return html`<div class="top"><h1>Economic cycle</h1></div>
    <p>
      In which phase the economy of ${p.place} is, by a fixed rule. It describes the past months. It is no forecast and
      no advice to buy or sell.
    </p>
    ${p.own ? '' : html`<p class="note" data-invented><b>Invented country, invented figures.</b> They only show how this page works.</p>`}
    ${notes(p, a)}
    <p id="cycle-today">
      <b>Today: ${title(a)}.</b> ${sentence(a)} Price pressure: ${a.prices.pressure ?? 'unclear'}. Certainty:
      ${a.certainty}.
    </p>
    <section class="sec" id="cycle-phases">
      <h2>What each phase means</h2>
      <p class="dim">Choose a phase. The questions further down change with it.</p>
      <div class="row">
        ${(Object.keys(MEANING) as Shown[]).map((x) => html`<button data-phase="${x}" aria-pressed="${x === chosen}">${x}${x === today ? ' (today)' : ''}</button>`)}
      </div>
      <div class="panel cycle" style="margin-top:14px">
        ${wave(chosen, chosen === today ? 'Today' : '')}
        <div aria-live="polite">
          <h3 style="font-size:24px">${chosen}</h3>
          <p><b>${m.what}</b></p>
          <p>${m.feels}</p>
          <p style="margin:0">
            <b>Is it a recession?</b>
            ${m.recession}${never ? ` In the quarters shown it never happened. The lowest growth was ${percent(Math.min(...v))}.` : ''}
          </p>
        </div>
      </div>
      <p class="small dim">
        News often uses another definition of a recession: smaller than the quarter before, two quarters in a row. So
        the word can appear there earlier.
      </p>
    </section>
    ${growthPart(p, a)}
    <div class="two">${whyPart(p, a)}${pricesPart(p, a)}</div>
    <section class="sec" id="cycle-check">
      <h2>What to check: ${chosen.toLowerCase()}</h2>
      <p class="dim">Questions to think about, not advice to buy or sell.</p>
      <div class="panel ask">
        ${CHECKLIST[chosen].map(
          (q) =>
            html`<div data-question="${q}">
              <h3>${QUESTIONS[q][0]}</h3>
              <p class="dim">${QUESTIONS[q][1]}</p>
              ${c.ownCycle?.answer(c, q) ?? ''}
            </div>`,
        )}
      </div>
    </section>
    ${sectors(p.sectors)} ${c.ownCycle?.part(c, ['Recovery', 'Upswing'].includes(chosen)) ?? ''} ${savedPart(p, a)}
    ${p.own ? ownPart(p) : ''}
    <p class="small dim" id="cycle-sources" style="margin-top:18px">
      ${
        p.own
          ? html`Growth:
              ${p.loaded.source[1] ? link(p.loaded.source[0], p.loaded.source[1]) : p.loaded.source[0]}${p.loaded.last ? `, up to ${quarterText(p.loaded.last)}` : ''}${p.loaded.ok ? `, read on ${p.loaded.ok}` : ''}.
              Later quarters: entered by hand, the source is in the table “Every quarter”.
              ${p.loaded.error ? html`<b>Last look: ${p.loaded.error}</b>` : ''} Inflation: consumer price index of the
              International Monetary Fund, or your newer figure on <a href="#planner">Portfolio planner</a>. Interest
              rate and unemployment: entered by hand.`
          : p.loaded.source[0]
      }
    </p>`;
}
