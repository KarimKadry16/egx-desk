// Start of the page in local mode: the data comes from the program on this computer
import '@fontsource-variable/cairo/wght.css';
import type { Page, Status } from '../local/types';
import { browserSettings, compare, isSettled, saver, settle } from './own-settings';
import { start } from './page';
import type { Settings } from './state';
import { longDay } from './ui/format';
import { html } from './ui/html';
import { figures } from './views/figures';
import './styles.css';

const NOTE = 'egx-note';
const VERSION = document.querySelector<HTMLMetaElement>('meta[name=version]')!.content;
const requests = (n: number) => `${n} ${n === 1 ? 'request' : 'requests'}`;
const post = (path: string, body: unknown, keepalive = false) =>
  fetch('/api/' + path, {
    ...{ method: 'POST', headers: { 'content-type': 'application/json', 'x-egx-version': VERSION } },
    ...{ body: JSON.stringify(body), keepalive },
  });

/** Sends a step to the program, then shows the page again with the result */
async function step(path: string, body: unknown = {}) {
  let messages: string[];
  try {
    messages = (await (await post(path, body)).json()).messages ?? ['That did not work.'];
  } catch {
    messages = ['The program does not answer. Is its window still open?'];
  }
  sessionStorage.setItem(NOTE, JSON.stringify(messages));
  location.reload();
}

/** A warning that stays in sight on every page until everything is saved */
function unsaved(failed: boolean) {
  document.getElementById('unsaved')?.remove();
  if (!failed) return;
  const box = document.createElement('p');
  box.id = 'unsaved';
  box.setAttribute('role', 'alert');
  box.textContent =
    'Your last change is not saved yet. Is the window of EGX Desk still open? If it was restarted, reload this page.';
  document.body.append(box);
}
const sendSettings = async (changes: Partial<Settings>, replace = false) =>
  (await post('settings', { changes, replace }, true)).ok;

function panel(s: Status, messages: string[], parts: string[], waiting: number, ratings: number) {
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

/** Instead of an empty page */
function restart(reason: string) {
  document.getElementById('view')!.innerHTML = html`<div class="top"><h1>Please restart EGX Desk</h1></div>
    <section class="panel" id="restart">
      <p>${reason}</p>
      <p>Close the small text window of EGX Desk, open EGX Desk again, and then reload this page.</p>
      <p style="margin:0">Your data is safe. It stays in the files on this computer.</p>
    </section>`.text;
}

async function run() {
  const answer = await fetch('/api/page');
  const page: Page & { messages?: string[] } = await answer.json();
  if (!answer.ok) {
    document.getElementById('view')!.textContent = page.messages?.[0] ?? 'The data could not be read.';
    return;
  }
  if (page.version !== VERSION)
    return restart('The page and the running program are from different versions and do not fit together.');
  const messages: string[] = JSON.parse(sessionStorage.getItem(NOTE) ?? '[]');
  sessionStorage.removeItem(NOTE);

  const browser = browserSettings(localStorage);
  const { step: first, parts } = compare(browser, page.settings, isSettled());
  let saved = page.settings ?? {};
  const save = saver(sendSettings, unsaved);
  if (first === 'take') {
    saved = browser;
    if (await sendSettings(browser).catch(() => false)) {
      settle();
      messages.push('Your settings from this browser are now also saved in a file on this computer.');
    } else save(browser);
  }

  let list = page.figures;
  let ratings = page.ratings;
  const openRatings = () => ratings.flatMap((c) => c.items).filter((x) => !x.problem && !x.answer).length;
  const waiting = () => list.flatMap((c) => c.items).filter((x) => !x.problem && !x.answer).length;
  const show = start(page.data, {
    files: { saveWatch: (tickers) => void step('watchlist', { tickers }), saved, save },
    panel: () => panel(page.status, messages, parts, waiting(), openRatings()),
    tabs: [{ id: 'figures', title: 'Check figures', view: () => figures(list, ratings) }],
  });

  document.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    const d = b.dataset;
    if (d.step) {
      document.querySelectorAll<HTMLButtonElement>('button[data-step]').forEach((x) => (x.disabled = true));
      b.textContent = 'Working…';
      void step(d.step, d.step === 'decide' ? { t: d.t, date: d.date, split: d.split === '1' } : {});
    } else if (d.settle) {
      if (d.settle === 'browser' && !(await sendSettings(browser, true).catch(() => false))) return unsaved(true);
      settle();
      location.reload();
    } else if (d.check) {
      try {
        const done = await post('check', { t: d.check, id: d.id, seal: d.seal, answer: d.answer });
        if (!done.ok) throw new Error();
        const fresh: Page = await (await fetch('/api/page')).json();
        list = fresh.figures;
        ratings = fresh.ratings;
        Object.assign(page.data, fresh.data);
        unsaved(false);
        show(true);
        document
          .querySelector<HTMLElement>(`[data-check="${d.check}"][data-id="${d.id}"][data-answer="${d.answer}"]`)
          ?.focus({ preventScroll: true });
      } catch {
        unsaved(true);
      }
    }
  });
}
run().catch((e) => {
  console.error(e);
  restart('The page could not be shown.');
});
