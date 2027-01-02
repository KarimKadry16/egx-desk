// "What if?": what studies and the stored prices say about an event, one reason for each share, and a scorecard.
// It gives no advice. Nothing here decides about buying or selling.
import { inflation as rise, real } from '../calc/cycle-own';
import {
  FEW,
  hit,
  LATE,
  RULES,
  score,
  SPANS,
  type Expectation,
  type Outcome,
  type Saved,
  type Span,
  type WhatIfPage,
} from '../calc/what-if';
import { EVENTS, IDS, isEvent, type EventId, type Study } from '../calc/what-if-events';
import type { Stock } from '../data/types';
import type { Context } from '../state';
import { dayText, f } from '../ui/format';
import { html, link, type Html } from '../ui/html';

export const signed = (x: number) => {
  const text = f(Math.abs(x), 1);
  return `${text === f(0, 1) ? '' : x > 0 ? '+' : '−'}${text}%`;
};
const days = (n: number) => `${n} trading day${n === 1 ? '' : 's'}`;
const cases = (n: number) => `${n} case${n === 1 ? '' : 's'}`;
/** A small number of cases always stands directly beside the result */
const FEWER = `fewer than ${FEW}`;
const ARROW = { up: '▲ up', down: '▼ down', unclear: '? unclear' };

const nameOf = (c: Context, x: { t: string; kind: string }, page: WhatIfPage) =>
  x.kind === 'index'
    ? page.index
    : x.kind === 'gold'
      ? 'Gold, in dollars'
      : x.kind === 'oil'
        ? 'Brent oil, in dollars'
        : `${c.state.get(x.t)?.n ?? x.t} (${x.t})`;

/** The range after the event as a bar above the usual range */
function bar({ range, usual }: Span) {
  if (!range) return '';
  const most = Math.max(...[range.low, range.high, usual?.low ?? 0, usual?.high ?? 0].map(Math.abs), 1);
  const x = (v: number) => 60 + (v / most) * 56;
  const line = (r: { low: number; high: number }, y: number, colour: string) =>
    html`<rect
      x="${x(r.low).toFixed(1)}"
      y="${y}"
      width="${Math.max(2, x(r.high) - x(r.low)).toFixed(1)}"
      height="6"
      rx="3"
      fill="${colour}"
    />`;
  return html`<svg viewBox="0 0 120 22" aria-hidden="true" class="wi-bar">
    <path d="M60 0V22" stroke="var(--line)" stroke-width="1.5" />
    ${line(range, 3, 'var(--gold)')} ${usual ? line(usual, 13, 'var(--dim)') : ''}
  </svg>`;
}
function span(x: Span, n: number) {
  const few = x.n > 0 && x.n < FEW;
  return html`<div>
    <span class="small dim">after ${days(n)}</span>
    <b>${x.range ? `${signed(x.range.low)} to ${signed(x.range.high)}` : '–'}</b>
    <span class="small" ${few ? html`style="color:var(--mid)"` : ''}
      >${!x.n ? 'no case yet' : x.range ? `${cases(x.n)}, higher in ${x.up}` : 'only 1 case, so no range'}</span
    >
    ${bar(x)}
    <span class="small dim"
      >${x.usual ? `usual: ${signed(x.usual.low)} to ${signed(x.usual.high)}` : 'usual: not enough days yet'}</span
    >
  </div>`;
}
const colour = { up: 'var(--good)', down: 'var(--low)', unclear: 'var(--mid)' };
function says(x: Expectation) {
  const limit = x.dir !== 'unclear' && x.until < SPANS.at(-1)! ? ` for up to ${days(x.until)}, then unclear` : '';
  return html`<p style="margin:0" data-expect="${x.dir}">
    Expected: <b style="color:${colour[x.dir]}">${ARROW[x.dir]}</b>${limit}. How sure: <b>${x.sure}</b>.
    ${x.against ? 'The stored prices contradict the studies.' : ''}
  </p>`;
}
function card(c: Context, page: WhatIfPage, x: Outcome, reason?: Html | '') {
  return html`<article class="panel wi" data-asset="${x.t}">
    <h3>${nameOf(c, x, page)}</h3>
    ${
      x.stop
        ? html`<p class="dim" style="margin:0">– ${x.stop}</p>`
        : html`${says(x.expect)}
            <div class="wi-spans">${x.spans.map((s, i) => span(s, SPANS[i]!))}</div>`
    }
    ${reason ?? ''}
  </article>`;
}

/** One reason from the confirmed figures of a company. It explains, and never changes the expectation. */
export function reasonFor(e: EventId, t: string, s: Stock | undefined, index: Record<string, number>): string {
  const none = 'No confirmed figure gives a reason.';
  if (!s) return none;
  if (e === 'rateUp' || e === 'rateDown') {
    if (s.bank || s.inside?.bank) return 'No reason from debt, because this is a bank.';
    if (!s.loans) return none;
    const { more, day } = s.loans;
    const helps = more === (e === 'rateDown');
    return `${helps ? 'May help' : 'May hurt'}: on ${dayText(day)} it had ${more ? 'more loans than cash' : 'at least as much cash as loans'}.`;
  }
  if (e === 'pound') return s.inside?.cur ? `May help: it reports in ${s.inside.cur}.` : none;
  if (e === 'cpiUp') {
    const x = real([{ t, s }], index);
    const r = s.missing ? s.inside?.result : s.result;
    if (x.yes.length) return `May help: its newest profit grew more than prices (${x.yes[0]!.text}).`;
    if (x.no.length && r?.from && r.to) {
      const grew = signed((r.now / r.before - 1) * 100);
      return `May hurt: its newest profit grew less than prices (${grew}, prices ${signed(rise(r.from, r.to, index)!)}).`;
    }
    return x.gaps.length ? `No reason: ${x.gaps[0]!.why}.` : none;
  }
  return none;
}

const READ = { full: 'Read in full', summary: 'Only the summary read', press: 'Press report, no study' };
const study = (x: Study) =>
  html`<li data-study="${x.side}" data-read="${x.read}">
    <b>${x.who}.</b> ${x.says} <span class="tag">${READ[x.read]}</span> ${link('Source', x.url)}
  </li>`;
function studies(list: Study[]) {
  const part = (side: Study['side'], title: string) => {
    const some = list.filter((x) => x.side === side);
    return html`<div data-side="${side}">
      <h3>${title}</h3>
      ${
        some.length
          ? html`<ul class="wi-list">
              ${some.map(study)}
            </ul>`
          : html`<p class="dim">None found.</p>`
      }
    </div>`;
  };
  return html`<section class="panel" id="whatif-studies">
    <h2>What studies say</h2>
    ${
      list.length
        ? html`${part('for', 'They see an effect')} ${part('against', 'They disagree, or see another effect')}`
        : html`<p>No study was found for this event. So the expectation stays unclear.</p>`
    }
  </section>`;
}

function past(c: Context, page: WhatIfPage, list: Outcome[]) {
  const some = list.filter((x) => x.cases.length);
  return html`<details id="whatif-cases">
    <summary>All past cases, one by one</summary>
    ${
      some.length
        ? some.map(
            (x) =>
              html`<h3 style="margin-top:14px">${nameOf(c, x, page)}: ${cases(x.cases.length)}</h3>
                <div class="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th class="name">First close after it was known</th>
                        ${SPANS.map((n) => html`<th>After ${n}</th>`)}
                      </tr>
                    </thead>
                    <tbody>
                      ${x.cases.map(
                        ([d, ...v]) =>
                          html`<tr>
                            <td class="name">${dayText(d)}</td>
                            ${(v as (number | null)[]).map((y) => html`<td>${y === null ? 'still open' : signed(y)}</td>`)}
                          </tr>`,
                      )}
                    </tbody>
                  </table>
                </div>`,
          )
        : html`<p>No case since ${page.since ? dayText(page.since) : 'the first stored price'}.</p>`
    }
  </details>`;
}

/** Stored headlines with one of the fixed words of this event */
function headlines({ data }: Context, e: EventId) {
  if (!data.news) return '';
  const found = data.news.items.filter((x) => EVENTS[e].words.test(x.title)).slice(0, 8);
  return html`<section class="panel" id="whatif-news">
    <h2>Headlines that may fit</h2>
    <p class="small dim">
      They contain one of the fixed words for this event. The program does not understand them. You decide whether the
      event really happened.
    </p>
    ${
      found.length
        ? html`<ul class="wi-list">
            ${found.map((x) => html`<li><span dir="auto">${link(x.title, x.links[0]?.url ?? '')}</span> <span class="small dim">${x.links[0]?.source ?? ''}, ${dayText(x.day)}</span></li>`)}
          </ul>`
        : html`<p>No stored headline has such a word.</p>`
    }
  </section>`;
}

const ask = (page: WhatIfPage) =>
  page.fresh?.length
    ? html`<section class="panel" id="whatif-fresh" style="border-color:var(--gold)">
        <h2>Did this happen?</h2>
        <p>
          The stored figures point to it. With “Yes”, today’s expectation is saved and checked after ${SPANS.at(-1)}
          trading days. Please decide without waiting for the prices.
        </p>
        ${page.fresh.map(
          ({ e, d }) =>
            html`<div class="row" style="margin-top:10px">
              <b>${EVENTS[e].name}, ${dayText(d)}</b>
              <button class="go" data-whatif="yes" data-e="${e}" data-d="${d}">Yes, save the expectation</button>
              <button data-whatif="no" data-e="${e}" data-d="${d}">No, do not use it</button>
            </div>`,
        )}
      </section>`
    : '';

function result(s: Saved, x: Saved['list'][number]) {
  const right = hit(x);
  if (!x.end) return s.back ? '–' : x.start ? `open, counted from ${dayText(x.start[0])}` : 'waits for the next close';
  const v = x.end.x.map((y, i) => `${SPANS[i]}: ${signed(y)}`).join(', ');
  return html`${right === undefined ? '' : html`<b style="color:${right ? 'var(--good)' : 'var(--low)'}">${right ? '✓ right' : '✗ wrong'}</b><br />`}<span
      class="small"
      >${v}</span
    >`;
}
function scorecard(c: Context, page: WhatIfPage) {
  const all = score(page.saved);
  const back = page.saved.filter((s) => s.back).length;
  const open = page.saved.filter((s) => !s.back).flatMap((s) => s.list.filter((x) => !x.end)).length;
  const unclear = page.saved.filter((s) => !s.back).flatMap((s) => s.list.filter((x) => x.end && x.dir === 'unclear'));
  const mine = !!page.fresh;
  const one = (s: Saved) =>
    html`<details id="wi-${s.e}-${s.d}">
      <summary>
        ${EVENTS[s.e].name}, ${dayText(s.d)}${s.back ? `: taken back on ${dayText(s.back)}, not counted` : ''}
      </summary>
      <p class="small dim">Saved on ${dayText(s.at)}. Counted from the first close on or after this day.</p>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th class="name">Price</th>
              <th class="name">Expected</th>
              <th class="name">What happened, by trading days</th>
            </tr>
          </thead>
          <tbody>
            ${s.list.map(
              (x) =>
                html`<tr>
                  <td class="name" style="white-space:normal">${nameOf(c, x, page)}</td>
                  <td class="name" style="white-space:normal">
                    ${ARROW[x.dir]}${x.dir === 'unclear' ? '' : ` after ${x.until}`}<br /><span class="small dim"
                      >${x.sure}, ${cases(x.n)}</span
                    >
                  </td>
                  <td class="name" style="white-space:normal">${result(s, x)}</td>
                </tr>`,
            )}
          </tbody>
        </table>
      </div>
      ${
        mine && !s.back
          ? html`<button style="margin-top:10px" data-whatif="back" data-e="${s.e}" data-d="${s.d}">
              Take back, the event was wrong
            </button>`
          : ''
      }
    </details>`;
  return html`<section class="panel" id="whatif-score">
    <h2 tabindex="-1">Scorecard: was it right?</h2>
    <p data-score>
      ${
        all.n
          ? html`<b>${all.hits} of ${all.n} finished expectations were right.</b>
              ${all.n < FEW ? `That is ${FEWER}, so it proves nothing yet.` : 'A coin would be right in about half of them.'}`
          : 'No expectation with a direction is finished yet.'
      }
      ${open ? `Still open: ${open}.` : ''}
      ${unclear.length ? `“Unclear” is neither right nor wrong: ${unclear.length}.` : ''}
      ${back ? `Taken back: ${back}.` : ''} ${page.refused ? `Events you did not use: ${page.refused}.` : ''}
    </p>
    ${
      page.saved.length
        ? [...page.saved].reverse().map(one)
        : html`<p class="dim">
            Nothing is saved yet. An expectation is saved when an event has just happened and you confirm it.
          </p>`
    }
    <p class="small dim">
      Each one is saved as it was on that day and is never changed. After ${SPANS.at(-1)} trading days the program adds
      what happened. Prices of one event often move together, so they are not really separate cases. The scorecard
      changes no rule by itself.
    </p>
  </section>`;
}

const meetings = (page: WhatIfPage) =>
  html`<section class="panel" id="whatif-dates">
    <h2>Next dates of the central banks</h2>
    ${
      page.prepared
        ? html`<div style="margin-bottom:14px" data-prepared>
            <p>These dates were prepared for you. Compare them with the source before you use them.</p>
            <ul class="wi-list">
              ${page.prepared.list.map((x) => html`<li>${x.bank}, ${dayText(x.d)} (${x.url ? link(x.source, x.url) : x.source})</li>`)}
            </ul>
            <button class="go" data-whatif="confirm" data-seal="${page.prepared.seal}">Use these dates</button>
          </div>`
        : ''
    }
    ${
      page.meetings.length
        ? html`<ul class="wi-list">
            ${page.meetings
              .slice(0, 8)
              .map(
                (x) =>
                  html`<li>
                    <b>${dayText(x.d)}</b>: ${x.bank}${x.strategy ? ', strategy meeting, no rate decision planned' : ''}
                    (${x.url ? link(x.source, x.url) : x.source})
                  </li>`,
              )}
          </ul>`
        : html`<p>No date is known. Please look at the calendars of the central banks.</p>`
    }
    <p class="small dim">A date can still be moved by the bank.</p>
  </section>`;

function enter(page: WhatIfPage) {
  const field = (name: string, title: string, more: Html) =>
    html`<label>${title}<input name="${name}" ${more} /></label>`;
  const source = html`${field('source', 'Source', html`maxlength="120" required`)}
  ${field('url', 'Link, if there is one', html`type="url" maxlength="300" placeholder="https://"`)}`;
  const save = html`<div class="row" style="margin-top:12px">
    <button class="go">Save</button><span role="status"></span>
  </div>`;
  return html`<details id="whatif-enter">
    <summary>Enter something by hand</summary>
    <h3 style="margin-top:14px">The US Fed changed its interest rate</h3>
    <p class="small dim">
      If it is not older than ${LATE} trading days, the program then asks whether to save the expectation. An older one
      only counts as a past case. Decisions of the central bank of Egypt are entered on
      <a href="#cycle">Economic cycle</a>.
    </p>
    <form id="whatif-form-add" data-whatif-form="add" novalidate>
      <div class="sl">
        <label
          >What happened<select name="e">
            ${IDS.filter((e) => EVENTS[e].byHand).map((e) => html`<option value="${e}">${EVENTS[e].name}</option>`)}
          </select></label
        >
        ${field('d', 'Date', html`type="date" max="${page.today}" required`)} ${source}
      </div>
      ${save}
    </form>
    ${page.typed.map(
      (x) =>
        html`<div class="row" style="margin-top:10px">
          ${EVENTS[x.e].name}, ${dayText(x.d)} (${x.url ? link(x.source, x.url) : x.source})
          <button data-whatif="remove" data-e="${x.e}" data-d="${x.d}">Remove</button>
        </div>`,
    )}
    <h3 style="margin-top:22px">Next meeting of the Central Bank of Egypt</h3>
    <form id="whatif-form-date" data-whatif-form="date" novalidate>
      <div class="sl">${field('d', 'Date', html`type="date" required`)} ${source}</div>
      ${save}
    </form>
    ${page.meetings
      .filter((x) => x.bank === 'Central Bank of Egypt')
      .map(
        (x) =>
          html`<div class="row" style="margin-top:10px">
            ${dayText(x.d)} <button data-whatif="removeDate" data-d="${x.d}">Remove</button>
          </div>`,
      )}
  </details>`;
}

const rules = (page: WhatIfPage) =>
  html`<details id="whatif-rules">
    <summary>Rules and sources</summary>
    <ul class="wi-list" style="margin-top:12px">
      <li>
        “Up” or “down” only if most studies agree, and the stored prices do not clearly disagree. Everything else is
        “unclear”.
      </li>
      <li>
        Clearly disagree: at least ${FEW} cases, and only ${RULES.against}% or fewer of them went in the direction of
        the studies.
      </li>
      <li>No study looks at one single company. So a share gets the direction of the index, but its own past cases.</li>
      <li>
        Low: ${FEWER} cases, or not clear enough. Medium: at least ${FEW} cases, and ${RULES.medium}% of them went in
        this direction. High: at least ${RULES.many} cases, ${RULES.high}%, and ${RULES.checks} finished checks of this
        expectation with ${RULES.hits}% right.
      </li>
      <li>
        Range: with ${FEWER} cases from the lowest to the highest result, otherwise the middle 80%. “Usual” is the
        middle 80% of all periods of the same length, whether something happened or not. Closing prices, without
        dividends and fees.
      </li>
      <li>The same event counts again only after 20 trading days. Otherwise one crisis would look like many cases.</li>
      <li>
        A month of inflation counts as known on the 10th of the next month. That is an assumption, because the exact day
        is not stored.
      </li>
      <li>Oil, pound and crises often move together. The program cannot say which of them moved a share.</li>
      <li>
        Region: ${page.risk.source ? link(...page.risk.source) : 'an invented risk index'}.
        ${page.risk.last ? `Last value: ${page.risk.last}.` : page.fresh ? 'Not loaded yet.' : ''}
        ${page.risk.error ? html`<span style="color:var(--mid)">${page.risk.error}</span>` : ''}
      </li>
      ${page.reading ? html`<li>Only for reading: ${link(...page.reading)}. Its terms do not allow copying, so the program reads nothing there.</li>` : ''}
    </ul>
  </details>`;

export function whatIf(c: Context) {
  const { data, state } = c;
  const page = data.whatIf;
  const top = html`<div class="top">
    <h1>What if?</h1>
    <p class="dim">
      What happened after such events before, and what studies say. Nobody knows what happens next time. This is
      information and no advice.
      ${data.META.demo ? 'All prices, dates, studies and results on this page are invented.' : ''}
    </p>
  </div>`;
  if (!page)
    return html`${top}
      <p>There is nothing to show here yet.</p>`;
  const e: EventId = isEvent(state.event) ? state.event : 'rateUp';
  const info = EVENTS[e];
  const list = page.events[e] ?? [];
  const index = Object.fromEntries((data.cpi?.months ?? []).filter((x) => x.answer !== 'wrong').map((x) => [x.m, x.v]));
  const shares = list.filter((x) => x.kind === 'share' && state.watch.includes(x.t));
  return html`${top} ${ask(page)}
    <div class="row wi-events" role="group" aria-label="Choose an event">
      ${IDS.map((x) => html`<button data-event="${x}" aria-pressed="${x === e}">${EVENTS[x].name}</button>`)}
    </div>
    <section id="whatif-event">
      <h2>${info.name}</h2>
      <p><b>Counts when</b>: ${info.when}</p>
      <p class="small dim">
        The gold bar shows the lowest and highest result after the event, the grey bar what is usual without looking at
        events. The line between them is
        zero.${page.since ? ` Stored prices of the index begin on ${dayText(page.since)}.` : ''}
      </p>
      <div class="wi-grid">${list.filter((x) => x.kind !== 'share').map((x) => card(c, page, x))}</div>
      <h2 style="margin-top:24px">Companies of the watchlist</h2>
      ${
        shares.length
          ? html`<div class="wi-grid">
              ${shares.map((x) => card(c, page, x, html`<p class="small" style="margin:10px 0 0" data-reason>${reasonFor(e, x.t, state.get(x.t), index)}</p>`))}
            </div>`
          : html`<p>Add a company to your watchlist first.</p>`
      }
      <p class="small dim">
        The reason comes only from confirmed figures. It explains something, but it does not change the expectation.
      </p>
      ${past(c, page, list)}
    </section>
    ${studies(page.studies[e] ?? [])} ${headlines(c, e)} ${scorecard(c, page)} ${meetings(page)}
    ${page.fresh ? enter(page) : ''} ${rules(page)}`;
}

export function listenWhatIf({ state }: Context, render: (keep?: boolean) => void) {
  document.addEventListener('click', (e) => {
    const event = (e.target as Element).closest<HTMLElement>('[data-event]')?.dataset.event;
    if (!event) return;
    state.event = event;
    render(true);
    document.querySelector<HTMLElement>(`[data-event="${event}"]`)?.focus({ preventScroll: true });
  });
}
