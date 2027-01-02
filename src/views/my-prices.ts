// The panel "My prices" on the first page. Local mode only.
import type { Holiday, Status } from '../../local/types';
import { dayText, longDay } from '../ui/format';
import { html, link } from '../ui/html';

const requests = (n: number) => `${n} ${n === 1 ? 'request' : 'requests'}`;

/** The provider counts by the day in Greenwich time. Shown in the time of this computer. */
function nextRequests(now: Date) {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const time = next.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return `${next.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}, ${time}`;
}

/** Only announced holidays, entered by the owner. So no price is called old because of one. */
const holidays = (list: Holiday[]) =>
  html`<details id="holidays" style="margin:14px 0 0">
    <summary>Holidays of the exchange: ${list.length || 'none'} entered</summary>
    ${
      list.length
        ? html`<ul class="wi-list">
            ${list.map(
              (x) =>
                html`<li>
                  <b>${dayText(x.d)}</b>, ${x.name} (${link('announcement', x.url)})
                  <button data-step="auto" data-open="${x.d}" aria-label="Remove ${x.name}, ${dayText(x.d)}">
                    Remove
                  </button>
                </li>`,
            )}
          </ul>`
        : ''
    }
    <p class="small dim">
      Enter a day only when the exchange or the government has announced it. Then the program expects no prices of that
      day. Without an entry it says that the exchange may have been closed.
    </p>
    <form class="sl" data-holiday-form style="align-items:end">
      <label>Day<input type="date" name="d" required /></label>
      <label>Name<input name="name" maxlength="60" required /></label>
      <label
        >Link to the announcement<input name="url" type="url" maxlength="300" placeholder="https://" required
      /></label>
      <button>Save holiday</button>
    </form>
  </details>`;

export function panel(
  s: Status,
  messages: string[],
  parts: string[],
  waiting: number,
  ratings: number,
  now = new Date(),
) {
  const left = Math.max(0, s.limit - s.used);
  // A step that cannot be finished today is not offered. A long list needs several days, so a full day is enough.
  const enough = (n: number) => left >= Math.min(n, s.limit);
  const short = [
    ...(s.load && !enough(s.load) ? [`new prices need up to ${s.load}`] : []),
    ...(s.splits && !enough(s.splits) ? [`the check for splits needs ${s.splits}`] : []),
  ];
  const splitDate = (d: string) => new Date(d).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
  return html`<section class="panel" id="own" style="margin:0 0 18px">
    <h2 data-help="prices">My prices</h2>
    <p>
      ${s.last ? `Closing prices up to ${longDay(s.last)}.` : 'No prices stored yet.'} ${s.used} of ${s.limit} free
      requests used today.
    </p>
    ${s.key ? '' : html`<p style="color:var(--low)">${s.noKey ?? 'No EODHD key found in the file .env. New prices cannot be loaded.'}</p>`}
    <div class="row">
      ${s.load && !enough(s.load) ? '' : html`<button class="go" data-step="load" ${s.key && s.load ? '' : 'disabled'}>${s.load ? `Load new prices (up to ${requests(s.load)})` : 'Prices are up to date'}</button>`}${s.splits && enough(s.splits) ? html`<button data-step="splits" ${s.key ? '' : 'disabled'}>Check for splits (${requests(s.splits)})</button>` : ''}
    </div>
    ${short.length ? html`<p class="small dim" style="margin:10px 0 0" data-short>Not enough requests left today: ${left} left, ${short.join(', ')}. The next ${s.limit} are free from ${nextRequests(now)}.</p>` : ''}
    <div data-auto style="margin:14px 0 0">
      <p style="margin:0;color:var(${s.auto.stopped ? '--low' : '--ink'})">
        ${s.auto.stopped ? html`<b>${s.auto.text}</b>` : s.auto.text}
        ${s.auto.stopped ? `Last successful day: ${s.auto.last ? longDay(s.auto.last) : 'none yet'}.` : ''}
      </p>
      <p class="small dim" style="margin:4px 0 0">
        ${s.auto.next ? `Next try: ${s.auto.next}. ` : ''}${s.auto.loaded ? `Last load with new prices: ${s.auto.loaded}. ` : ''}${s.auto.arrival.text ?? (s.auto.arrival.days ? `Arrival of the prices noted on ${s.auto.arrival.days} of 10 trading days.` : '')}
      </p>
      <div class="row" style="margin-top:8px">
        <button data-step="auto" data-on="${!s.auto.on}">Switch automatic loading ${s.auto.on ? 'off' : 'on'}</button
        >${s.auto.arrival.time ? html`<button data-step="auto" data-first="${s.auto.arrival.time}">Use ${s.auto.arrival.time} from now on</button>` : ''}
      </div>
    </div>
    ${holidays(s.auto.closed)}
    <div role="status" id="own-note">
      ${messages.map((m) => html`<p style="margin:10px 0 0;color:var(--gold)">${m}</p>`)}
    </div>
    ${waiting ? html`<p style="margin:10px 0 0"><a href="#figures">${waiting} company ${waiting === 1 ? 'figure waits' : 'figures wait'} for your check</a></p>` : ''}
    ${ratings ? html`<p style="margin:10px 0 0"><a href="#figures">${ratings} ${ratings === 1 ? 'opinion of an analyst waits' : 'opinions of analysts wait'} for your check</a></p>` : ''}
    ${
      parts.length
        ? html`<div class="note" id="differ">
            <p>
              <b>This browser has other settings than the file on your computer:</b> ${parts.join(', ')}. Which ones do
              you want to use? Nothing is lost: the browser keeps its own, and the file is copied before it changes.
            </p>
            <div class="row">
              <button data-settle="file">Use the file</button><button data-settle="browser">Use this browser</button>
            </div>
          </div>`
        : ''
    }
    ${s.warnings.map((w) => html`<p style="margin:10px 0 0;color:var(--mid)">${w}</p>`)}
    ${s.questions.map(
      (q) =>
        html`<div class="note">
          <p>
            <b data-help="splits">${q.name} (${q.t}), ${splitDate(q.date)}:</b>
            ${q.ratio ? `EODHD reports a share split of ${+q.ratio.toFixed(4)} for 1.` : 'The price moved by more than 20% in one day, and no split was reported.'}
            ${q.ratio ? 'Was it a real split? Then older prices are divided by this number.' : 'Was it a real price move?'}
            Until you decide, support and resistance are not shown.
          </p>
          <div class="row">
            ${q.ratio ? html`<button data-step="decide" data-t="${q.t}" data-date="${q.date}" data-split="1">Real split: adjust older prices</button>` : ''}<button
              data-step="decide"
              data-t="${q.t}"
              data-date="${q.date}"
            >
              ${q.ratio ? 'Not a split: never adjust' : 'Real price move: use the prices'}
            </button>
          </div>
        </div>`,
    )}
  </section>`;
}
