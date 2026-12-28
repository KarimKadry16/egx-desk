// Start of the page in local mode: the data comes from the program on this computer
import '@fontsource-variable/cairo/wght.css';
import type { Page } from '../local/types';
import { browserSettings, compare, isSettled, saver, settle } from './own-settings';
import { start } from './page';
import type { Settings } from './state';
import { html } from './ui/html';
import { figures } from './views/figures';
import { panel } from './views/my-prices';
import './styles.css';

const NOTE = 'egx-note';
const VERSION = document.querySelector<HTMLMetaElement>('meta[name=version]')!.content;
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
