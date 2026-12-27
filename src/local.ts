// Start of the page in local mode: the data comes from the program on this computer
import '@fontsource-variable/cairo/wght.css';
import type { Page, Status } from '../local/types';
import { start } from './page';
import { longDay } from './ui/format';
import { html } from './ui/html';
import './styles.css';

const NOTE = 'egx-note';
const requests = (n: number) => `${n} ${n === 1 ? 'request' : 'requests'}`;

/** Sends a step to the program, then shows the page again with the result */
async function step(path: string, body: unknown = {}) {
  let messages: string[];
  try {
    const answer = await fetch('/api/' + path, {
      ...{ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    });
    messages = (await answer.json()).messages ?? ['That did not work.'];
  } catch {
    messages = ['The program does not answer. Is its window still open?'];
  }
  sessionStorage.setItem(NOTE, JSON.stringify(messages));
  location.reload();
}

function panel(s: Status, messages: string[]) {
  const left = s.limit - s.used;
  const splitDate = (d: string) => new Date(d).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
  return html`<section class="panel" id="own" style="margin:0 0 18px">
    <h2>My prices</h2>
    <p>
      ${s.last ? `Closing prices up to ${longDay(s.last)}.` : 'No prices stored yet.'} ${s.used} of ${s.limit} free
      requests used today.
    </p>
    ${s.key ? '' : html`<p style="color:var(--low)">No EODHD key found in the file .env. New prices cannot be loaded.</p>`}
    <div class="row">
      <button class="go" data-step="load" ${s.key && s.load && left ? '' : 'disabled'}>
        ${s.load ? `Load new prices (up to ${requests(s.load)})` : 'Prices are up to date'}</button
      >${s.splits ? html`<button data-step="splits" ${s.key && left ? '' : 'disabled'}>Check for splits (${requests(s.splits)})</button>` : ''}
    </div>
    ${Math.max(s.load, s.splits) > left && left ? html`<p class="small dim" style="margin:10px 0 0">Only ${requests(left)} left today. The program stops at ${s.limit} and continues tomorrow.</p>` : ''}
    <div role="status" id="own-note">
      ${messages.map((m) => html`<p style="margin:10px 0 0;color:var(--gold)">${m}</p>`)}
    </div>
    ${s.warnings.map((w) => html`<p style="margin:10px 0 0;color:var(--mid)">${w}</p>`)}
    ${s.questions.map(
      (q) =>
        html`<div class="note">
          <p>
            <b>${q.name} (${q.t}), ${splitDate(q.date)}:</b>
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

document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('button[data-step]');
  if (!b) return;
  document.querySelectorAll<HTMLButtonElement>('button[data-step]').forEach((x) => (x.disabled = true));
  b.textContent = 'Working…';
  const { step: name, t, date, split } = b.dataset;
  void step(name!, name === 'decide' ? { t, date, split: split === '1' } : {});
});

const answer = await fetch('/api/page');
const page: Page & { messages?: string[] } = await answer.json();
if (answer.ok) {
  const messages: string[] = JSON.parse(sessionStorage.getItem(NOTE) ?? '[]');
  sessionStorage.removeItem(NOTE);
  start(page.data, {
    saveWatch: (tickers) => void step('watchlist', { tickers }),
    panel: () => panel(page.status, messages),
  });
} else document.getElementById('view')!.textContent = page.messages?.[0] ?? 'The data could not be read.';
