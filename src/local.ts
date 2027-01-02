// Start of the page in local mode: the data comes from the program on this computer
import '@fontsource-variable/cairo/wght.css';
import type { NoticeSettings, Page } from '../local/types';
import { listenBackup } from './backup';
import { browserSettings, compare, isSettled, saver, settle } from './own-settings';
import { ownTopics } from './handbook/own';
import { videosOf } from './handbook/videos';
import { start } from './page';
import type { Context, Settings } from './state';
import { html } from './ui/html';
import { figures } from './views/figures';
import { gems } from './views/gems';
import { indexCheck } from './views/index-check';
import { iphonePage, onText } from './views/iphone';
import { panel } from './views/my-prices';
import { noticeBox } from './views/notices';
import { backupDue, backupPage } from './views/backup';
import { companyFigures, sharePage, type FriendNote, type ShareState } from './views/share';
import { welcome } from './views/welcome';
import { DEALERS } from './dealers';
import { ownCycle } from './views/cycle-own';
import { signals } from './views/signals';
import './styles.css';
import './own.css';

const videos = videosOf(
  import.meta.glob<string>(['./media/both/*', './media/own/*'], { eager: true, query: '?url', import: 'default' }),
);
const NOTE = 'egx-note';
const PUT_BACK = 'egx-put-back';
/** How often the page asks the program for news */
const CHECK = 60e3;
const VERSION = document.querySelector<HTMLMetaElement>('meta[name=version]')!.content;
/** Changes when a backup was put back. Then a page from before must not save its old entries. */
let dataFrom = '';
const post = (path: string, body: unknown, keepalive = false, more: Record<string, string> = {}) =>
  fetch('/api/' + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-egx-version': VERSION, 'x-egx-data': dataFrom, ...more },
    ...{ body: body instanceof Blob ? body : JSON.stringify(body), keepalive },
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

/** On every page: these prices are not the newest ones, or the program does not run */
function bar(text: string) {
  let box = document.getElementById('stale');
  if (!text) return box?.remove();
  if (!box) {
    box = document.createElement('p');
    box.id = 'stale';
    box.setAttribute('role', 'status');
    document.querySelector('.demo')!.after(box);
  }
  if (box.textContent !== text) box.textContent = text;
}

/** On every page of the Mac: other devices can look at this program */
function iphoneOn(text: string) {
  let box = document.getElementById('iphone-on');
  if (!text) return box?.remove();
  if (!box) {
    box = document.createElement('p');
    box.id = 'iphone-on';
    box.innerHTML = html`<span></span> <a href="#iphone">Show</a>`.text;
    document.querySelector('.demo')!.after(box);
  }
  box.firstElementChild!.textContent = text;
}

/** Small screens show wide tables as cards, so every cell gets the name of its column */
function labels() {
  for (const table of document.querySelectorAll<HTMLTableElement>('#view .scroll table')) {
    const names = [...(table.tHead?.rows[0]?.cells ?? [])].map((x) => x.textContent!.trim());
    // My gains, and the figures from the reports
    if (table.id !== 'gains' && names.at(-1) !== 'Source') continue;
    table.classList.add('cards');
    for (const row of table.tBodies[0]!.rows)
      if (row.cells.length === names.length)
        [...row.cells].forEach((cell, i) => cell.setAttribute('data-label', names[i]!));
  }
}
/** The iPhone only looks: fields show their value but cannot be used, and buttons are hidden by own.css */
function onlyLooking() {
  document.documentElement.dataset.look = '';
  document.querySelector('.demo')!.textContent = 'Private: from my Mac, only for looking';
  const out = document.createElement('button');
  out.textContent = 'Sign out';
  out.addEventListener('click', () => void fetch('/sign-out', { method: 'POST' }).then(() => location.replace('/')));
  document.querySelector('.brand')!.append(out);
}
/** Runs after every change of the page */
function prepare(phone: boolean) {
  const done = () => {
    labels();
    if (phone)
      document
        .querySelectorAll<HTMLInputElement>('#view :is(input, select, textarea):not([data-search])')
        .forEach((x) => (x.disabled = true));
  };
  new MutationObserver(done).observe(document.getElementById('view')!, { childList: true });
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
  // Signed out: the program shows the page that asks for the password
  if (answer.status === 401) return location.reload();
  const page: Page & { messages?: string[] } = await answer.json();
  if (!answer.ok) {
    document.getElementById('view')!.textContent = page.messages?.[0] ?? 'The data could not be read.';
    return;
  }
  if (page.version !== VERSION)
    return restart('The page and the running program are from different versions and do not fit together.');
  dataFrom = page.backup?.restored ?? '';
  const messages: string[] = JSON.parse(sessionStorage.getItem(NOTE) ?? '[]');
  sessionStorage.removeItem(NOTE);
  const putBack = sessionStorage.getItem(PUT_BACK) ?? '';
  sessionStorage.removeItem(PUT_BACK);

  const phone = page.phone === true;
  if (phone) onlyLooking();
  prepare(phone);
  // Settings of a browser matter only on the computer itself
  const browser = phone ? {} : browserSettings(localStorage);
  const { step: first, parts } = compare(browser, page.settings, isSettled());
  let saved = page.settings ?? {};
  const save = phone ? () => {} : saver(sendSettings, unsaved);
  if (first === 'take') {
    saved = browser;
    if (await sendSettings(browser).catch(() => false)) {
      settle();
      messages.push('Your settings from this browser are now also saved in a file on this computer.');
    } else save(browser);
  }

  const pack = page.pack;
  if (pack) {
    const box = document.createElement('p');
    box.id = 'pack';
    box.innerHTML = html`<a href="#welcome"
      >Version ${pack.version}${pack.newer ? `. New: ${pack.newer}` : ''}</a
    >`.text;
    document.querySelector('.stick')!.append(box);
    // Nothing to see yet: the first start begins with the key
    if (!location.hash && (!page.status.key || !page.data.DEFAULT.length))
      history.replaceState(null, '', location.pathname + '#welcome');
  }
  bar(page.status.auto.old);
  let list = page.figures;
  let ratings = page.ratings;
  const openRatings = () => ratings.flatMap((c) => c.items).filter((x) => !x.problem && !x.answer).length;
  const waiting = () => list.flatMap((c) => c.items).filter((x) => !x.problem && !x.answer).length;
  let iphone = page.iphone;
  let iphoneMessage = '';
  let gemsMessage = '';
  let note: FriendNote | undefined;
  let sharing: ShareState = { chosen: new Set(), messages: [] };
  iphoneOn(onText(iphone));
  const topics = ownTopics(pack ? 'windows' : 'mac').filter(
    (x) =>
      (page.data.METALS || x.id !== 'metals') &&
      (page.data.OWN || x.id !== 'reserve') &&
      (page.signals || x.id !== 'signals'),
  );
  const show = start(page.data, topics, videos, {
    files: { saveWatch: (tickers) => (phone ? undefined : void step('watchlist', { tickers })), saved, save },
    panel: () =>
      html`${backupDue(page.backup)}${noticeBox(page.notices, !pack)}${panel(page.status, messages, parts, waiting(), openRatings())}`,
    indexCheck,
    ownCycle,
    ...(pack || phone ? {} : { dealers: DEALERS }),
    tabs: [
      ...(pack ? [{ id: 'welcome', title: 'Start and key', view: () => welcome(page, page.pack!, messages) }] : []),
      pack
        ? { id: 'figures', title: 'Company figures', view: () => companyFigures(page.shared ?? [], note) }
        : { id: 'figures', title: 'Check figures', view: () => figures(list, ratings) },
      ...(page.share?.length
        ? [{ id: 'share', title: 'Share figures', view: () => sharePage(page.share ?? [], sharing) }]
        : []),
      ...(page.signals
        ? [{ id: 'signals', title: 'Test signals', view: (c: Context) => signals(page.signals!, c) }]
        : []),
      ...(page.gems
        ? [{ id: 'gems', title: 'Hidden gems', view: (c: Context) => gems(page.gems!, gemsMessage, c) }]
        : []),
      ...(iphone ? [{ id: 'iphone', title: 'iPhone at home', view: () => iphonePage(iphone!, iphoneMessage) }] : []),
      ...(page.backup
        ? [
            {
              id: 'backup',
              title: 'Backup and start',
              view: () => backupPage(page.backup!, page.login!, !pack, putBack),
            },
          ]
        : []),
    ],
  });

  // New prices appear by themselves, and a program that has stopped is noticed
  // The time of the last access changes often: it redraws only the page that shows it, the line on top is always new
  const seen = (p: Page) => {
    const last = location.hash === '#iphone' ? p.iphone?.last : '';
    return JSON.stringify([
      p.data,
      p.status,
      p.notices,
      p.gems,
      p.signals,
      p.pack,
      p.shared,
      p.share,
      { ...p.iphone, last },
      p.backup,
      p.login,
    ]);
  };
  let shown = seen(page);
  let silent = 0;
  setInterval(async () => {
    let fresh: Page;
    try {
      const r = await fetch('/api/page', { signal: AbortSignal.timeout(20000) });
      if (r.status === 401) return location.reload();
      fresh = await r.json();
      // The program runs, but for example a file is damaged
      if (!r.ok) return bar((fresh as { messages?: string[] }).messages?.[0] ?? 'The data could not be read.');
    } catch {
      if (++silent > 1)
        bar(
          `EGX Desk is not running, so no new prices are loaded. The prices on this page are from ${page.data.META.date}. Please start EGX Desk again.`,
        );
      return;
    }
    silent = 0;
    if (fresh.version !== VERSION) return bar('EGX Desk was updated. Please reload this page.');
    if ((fresh.backup?.restored ?? '') !== dataFrom) return bar('A backup was put back. Please reload this page.');
    bar(fresh.status.auto.old);
    iphoneOn(onText(fresh.iphone));
    // Not while the owner is typing
    const typed = [
      ...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        'form:is([data-new], [data-iphone-form], [data-pack-form], [data-backup-form], [data-cycle-form], [data-diary-form], [data-whatif-form], [data-dealer-form], [data-signal-form], [data-holiday-form]) :is(input, textarea)',
      ),
    ].some((x) => x.value !== x.defaultValue);
    if (seen(fresh) === shown || typed || document.activeElement?.matches('input, select, textarea')) return;
    take(fresh);
  }, CHECK);
  const take = (fresh: Page) => {
    shown = seen(fresh);
    list = fresh.figures;
    ratings = fresh.ratings;
    page.status = fresh.status;
    page.notices = fresh.notices;
    if (fresh.gems) page.gems = fresh.gems;
    if (fresh.signals) page.signals = fresh.signals;
    if (fresh.pack) page.pack = fresh.pack;
    page.shared = fresh.shared;
    page.share = fresh.share;
    page.backup = fresh.backup;
    page.login = fresh.login;
    iphone = fresh.iphone;
    iphoneOn(onText(iphone));
    Object.assign(page.data, fresh.data);
    // A company can move to another group, so its open parts are found by their names
    const parts = () => [...document.querySelectorAll<HTMLDetailsElement>('#view details[id]')];
    const open = new Map(parts().map((d) => [d.id, d.open]));
    show(true);
    parts().forEach((d) => (d.open = open.get(d.id) ?? d.open));
  };
  listenBackup({
    post: (path, body, more) => post(path, body, false, more),
    refresh: async () => take(await (await fetch('/api/page')).json()),
    restored: (text) => {
      sessionStorage.setItem(PUT_BACK, text);
      // The files count now, not what this browser had saved long ago
      settle();
      location.reload();
    },
  });
  /** After an answer the same button stays at the same place of the screen, wherever it moved on the page */
  const stay = (top: number, button: string) => {
    const b = document.querySelector<HTMLElement>(button);
    if (!b) return;
    scrollBy(0, b.getBoundingClientRect().top - top);
    b.focus({ preventScroll: true });
  };
  /** The cursor is in the number of the notices: a new drawing of the page would take it away and lose the number */
  const typing = () => !!document.activeElement?.matches('[data-notice=limit]');
  let later = false;
  /** Notices: read, settings, test. The page stays where it is. */
  const notices = async (body: { set?: Partial<NoticeSettings>; [step: string]: unknown }) => {
    try {
      const done = await post('notices', body);
      if (!done.ok || (await done.json()).messages?.[0] !== 'Saved.') throw new Error();
      if (body.set) {
        // Nothing else on the page depends on these settings, so it is not drawn again
        page.notices = { ...page.notices, settings: { ...page.notices.settings, ...body.set } };
      } else later = true;
      if (later && !typing()) {
        const fresh = await (await fetch('/api/page')).json();
        // Typing can also begin while the page is on its way
        if (!typing()) {
          later = false;
          take(fresh);
        }
      }
      unsaved(false);
    } catch {
      unsaved(true);
    }
  };
  /** News: look now, switch a source, names of a company. The page stays where it is. */
  const news = async (body: unknown) => {
    try {
      const done = await post('news', body);
      const message = (await done.json()).messages?.[0];
      if (!done.ok || message === 'Not saved.') throw new Error();
      take(await (await fetch('/api/page')).json());
      unsaved(false);
      return message as string;
    } catch {
      unsaved(true);
      return '';
    }
  };
  /** Price index: look for a newer month, or the owner's answer about one month */
  const cpi = async (body: unknown) => {
    try {
      const done = await post('cpi', body);
      const message: string = (await done.json()).messages?.[0] ?? '';
      if (!done.ok || message === 'Not saved.') throw new Error();
      take(await (await fetch('/api/page')).json());
      unsaved(false);
      return message;
    } catch {
      unsaved(true);
      return '';
    }
  };
  /** Economic cycle and “Was it worth it?”: a figure entered, removed or confirmed */
  const cycle = async (body: unknown, part = 'cycle') => {
    try {
      const done = await post(part, body);
      const message: string = (await done.json()).messages?.[0] ?? '';
      if (!done.ok || message === 'Not saved.') throw new Error();
      if (/^(Saved|Removed)/.test(message)) take(await (await fetch('/api/page')).json());
      unsaved(false);
      return message;
    } catch {
      unsaved(true);
      return '';
    }
  };
  document.addEventListener('submit', async (e) => {
    const form = (e.target as Element).closest<HTMLFormElement>('[data-cycle-form]');
    if (!form) return;
    e.preventDefault();
    const x = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const { v, by, ...text } = x;
    const body = { kind: form.dataset.cycleForm, ...text, v: +v!, ...(by ? { by: +by } : {}) };
    const message = await cycle(body);
    const place = document.querySelector(`#${form.id} [role="status"]`);
    if (place) place.textContent = message;
  });
  /** What if?: yes or no to an event, entries by hand. The page stays where it is. */
  document.addEventListener('submit', async (e) => {
    const form = (e.target as Element).closest<HTMLFormElement>('[data-whatif-form]');
    if (!form) return;
    e.preventDefault();
    const message = await cycle({ [form.dataset.whatifForm!]: Object.fromEntries(new FormData(form)) }, 'whatif');
    const place = document.querySelector(`#${form.id} [role="status"]`);
    if (place) place.textContent = message;
  });
  document.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-whatif]');
    if (!b) return;
    const { whatif, e: event, d, seal } = b.dataset;
    if (whatif === 'back' && !confirm('Take this expectation back? It stays in the list, but it is not counted.'))
      return;
    const body = whatif === 'confirm' ? seal : whatif === 'removeDate' ? d : { e: event, d };
    b.disabled = true;
    await cycle({ [whatif!]: body }, 'whatif');
    b.disabled = false; // after a failure the old button is still there
    const next = document.getElementById(whatif === 'yes' || whatif === 'back' ? 'whatif-score' : 'whatif-enter');
    if (!document.contains(b)) next?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: whatif !== 'yes' });
  });
  /** Test signals: the amount, and whether the own reason for selling has happened */
  document.addEventListener('submit', async (e) => {
    const form = (e.target as Element).closest<HTMLFormElement>('[data-signal-form]');
    if (!form) return;
    e.preventDefault();
    const message = await cycle(Object.fromEntries(new FormData(form)), 'signals');
    const place = document.querySelector('[data-signal-form] [role="status"]');
    if (place) place.textContent = message;
  });
  document.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-signal-reason]');
    if (!b) return;
    const { signalReason, t } = b.dataset;
    b.disabled = true;
    await cycle({ [signalReason!]: t }, 'signals');
    b.disabled = false; // after a failure the old button is still there
    document.querySelector<HTMLElement>(`[data-signal-reason][data-t="${t}"]`)?.focus({ preventScroll: true });
  });
  /** iPhone at home: switch, password, certificate. Only on the Mac. */
  const phoneStep = async (body: unknown) => {
    try {
      const done = await post('iphone', body);
      if (!done.ok) throw new Error();
      iphoneMessage = (await done.json()).messages?.[0] ?? '';
      take(await (await fetch('/api/page')).json());
      unsaved(false);
    } catch {
      unsaved(true);
    }
  };
  /** Hidden gems: limits and prices */
  const gemStep = async (body: unknown) => {
    try {
      const done = await post('gems', body);
      const message: string = (await done.json()).messages?.[0] ?? '';
      if (!done.ok || message === 'Not saved.') throw new Error();
      gemsMessage = message === 'Saved.' ? '' : message;
      take(await (await fetch('/api/page')).json());
      unsaved(false);
    } catch {
      unsaved(true);
    }
  };
  /** In the copy for another person: a file with figures, and own growth rates */
  const friendStep = async (at: string, path: string, body: unknown) => {
    try {
      const done = await post(path, body);
      const messages: string[] | undefined = (await done.json()).messages;
      if (!done.ok || !messages) throw new Error();
      note = { at, messages };
      take(await (await fetch('/api/page')).json());
      unsaved(false);
    } catch {
      unsaved(true);
    }
  };
  async function openFile(file: File | null) {
    if (!file) return;
    if (file.size > 3e6) {
      note = { at: 'file', messages: ['This file is too large. Nothing was changed.'] };
      return show(true);
    }
    await friendStep('file', 'shared', { text: await file.text() });
  }
  /** On the Mac: the file for another person */
  const shareStep = async (save: boolean) => {
    const tickers = [...sharing.chosen];
    try {
      const done = await post('share', { tickers, ...(save ? { save, checksum: sharing.preview?.checksum } : {}) });
      if (!done.ok) throw new Error();
      const { messages, preview, saved } = await done.json();
      sharing = { ...sharing, messages, saved, preview: preview ?? (saved ? sharing.preview : undefined) };
      show(true);
      document.getElementById(saved || !preview ? 'share-note' : 'share-contents')?.scrollIntoView();
      unsaved(false);
    } catch {
      unsaved(true);
    }
  };
  document.addEventListener('change', (e) => {
    const x = e.target as HTMLInputElement;
    const t = x.dataset?.shareCompany;
    if (!t) return;
    const chosen = new Set(sharing.chosen);
    if (x.checked) chosen.add(t);
    else chosen.delete(t);
    // The contents shown before do not fit any more
    sharing = { chosen, messages: [] };
    show(true);
    document.getElementById(x.id)?.focus({ preventScroll: true });
  });
  document.addEventListener('change', async (e) => {
    const x = e.target as HTMLInputElement;
    const k = x.dataset?.gemLimit;
    if (!k) return;
    if (!x.checkValidity() || !x.value) return void x.reportValidity();
    await gemStep({ limits: { [k]: +x.value } });
    // Tab may already have moved on to the next field
    if (document.activeElement === document.body) document.getElementById(x.id)?.focus({ preventScroll: true });
  });
  document.addEventListener('submit', (e) => {
    const form = e.target as HTMLFormElement;
    const field = String(new FormData(form).get('value') ?? '').trim();
    if (form.dataset.holidayForm !== undefined) {
      e.preventDefault();
      return void step('auto', { holiday: Object.fromEntries(new FormData(form)) });
    }
    if (form.dataset.packForm === 'key') return void step('key', { key: field });
    if (form.dataset.packForm === 'company')
      return void step('watchlist', { tickers: [...page.data.DEFAULT, field.toUpperCase().split(' ')[0]!] });
    const all = new FormData(form);
    if (form.dataset.packForm === 'file') return void openFile(all.get('file') as File | null);
    if (form.dataset.packForm === 'growth') {
      const t = form.dataset.t!;
      const [rate, reason, risk] = ['rate', 'reason', 'risk'].map((k) => String(all.get(k) ?? ''));
      return void friendStep(t, 'growth', { t, rate: +rate!, reason, risk });
    }
    const what = form.dataset.iphoneForm;
    if (!what) return;
    const password = new FormData(form).get('password');
    void phoneStep({ ...(what === 'on' ? { on: true } : {}), ...(password === null ? {} : { password }) });
  });
  document.addEventListener('change', (e) => {
    const { newsSource, newsNames, newsShort, kind } = (e.target as HTMLElement).dataset;
    if (newsSource) void news({ source: newsSource, on: (e.target as HTMLInputElement).checked });
    if (newsNames) void news({ t: newsNames, names: (e.target as HTMLInputElement).value });
    if (newsShort && kind) void news({ t: newsShort, [kind]: (e.target as HTMLInputElement).value });
  });
  document.addEventListener('change', (e) => {
    const x = e.target as HTMLInputElement;
    const k = x.dataset?.notice;
    if (!k) return;
    if (k === 'limit' && !(x.checkValidity() && x.value)) return void x.reportValidity();
    void notices({ set: { [k]: k === 'limit' ? +x.value : x.checked } });
  });

  document.addEventListener('click', async (e) => {
    const jump = (e.target as Element).closest<HTMLElement>('[data-jump]');
    if (jump) {
      e.preventDefault();
      return document.getElementById(jump.dataset.jump!)?.scrollIntoView();
    }
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    const d = b.dataset;
    if (d.pack) void step('key', { remove: true });
    else if (d.share === 'all') {
      sharing = { chosen: new Set((page.share ?? []).filter((x) => !x.why).map((x) => x.t)), messages: [] };
      show(true);
    } else if (d.share) void shareStep(d.share === 'save');
    else if (d.sharedAdd) void step('watchlist', { tickers: [...page.data.DEFAULT, d.sharedAdd] });
    else if (d.sharedRemove) void friendStep('file', 'shared', { remove: d.sharedRemove });
    else if (d.growthRemove) void friendStep(d.growthRemove, 'growth', { t: d.growthRemove, remove: true });
    else if (d.iphone) void phoneStep(d.iphone === 'off' ? { on: false } : { [d.iphone]: true });
    else if (d.gems) {
      b.disabled = true;
      await gemStep({ [d.gems]: true });
      b.disabled = false; // after a failure the old button is still there
    } else if ('cpiLoad' in d) {
      b.disabled = true;
      const at = `[data-cpi-load="${d.cpiLoad}"]`;
      const message = await cpi({ load: true, land: d.cpiLoad });
      const again = document.querySelector<HTMLButtonElement>(at);
      if (!again) return;
      again.disabled = false;
      again.nextElementSibling!.textContent = message;
      again.focus({ preventScroll: true });
    } else if (d.cpi) {
      const { top } = b.getBoundingClientRect();
      await cpi({ month: d.cpi, seal: d.seal, answer: d.answer, land: d.land });
      stay(top, `[data-cpi="${d.cpi}"][data-land="${d.land}"][data-answer="${d.answer}"]`);
    } else if (d.cpiApprove) {
      await cpi({ approve: d.cpiApprove, land: 'AT' });
    } else if (d.cycleConfirm) {
      await cycle({ confirm: d.cycleConfirm });
      document.getElementById('cycle-today')?.scrollIntoView({ block: 'center' });
    } else if (d.worthConfirm) {
      await cycle({ confirm: d.worthConfirm }, 'worth');
      const part = document.getElementById('worth');
      part?.scrollIntoView();
      part?.querySelector('h2')?.focus({ preventScroll: true });
    } else if (d.cycleRemove) {
      await cycle({ remove: { kind: d.cycleRemove, id: d.id } });
      document.querySelector<HTMLElement>('#cycle-enter summary')?.focus({ preventScroll: true });
    } else if ('newsLoad' in d) {
      b.disabled = true;
      b.textContent = 'Looking, this takes about half a minute…';
      const message = await news({ load: true });
      const again = document.querySelector<HTMLButtonElement>('[data-news-load]');
      if (!again) return;
      again.disabled = false;
      again.textContent = 'Look for news now';
      if (message) again.insertAdjacentHTML('afterend', html`<span class="small" role="status">${message}</span>`.text);
      again.focus({ preventScroll: true });
    } else if (d.notices) void notices({ [d.notices]: true });
    else if (d.step) {
      document.querySelectorAll<HTMLButtonElement>('button[data-step]').forEach((x) => (x.disabled = true));
      b.textContent = 'Working…';
      void step(
        d.step,
        d.step === 'decide'
          ? { t: d.t, date: d.date, split: d.split === '1' }
          : d.step === 'auto'
            ? { ...(d.open ? { open: d.open } : {}), ...(d.on ? { on: d.on === 'true' } : {}), first: d.first }
            : {},
      );
    } else if (d.settle) {
      if (d.settle === 'browser' && !(await sendSettings(browser, true).catch(() => false))) return unsaved(true);
      settle();
      location.reload();
    } else if (d.check) {
      const { top } = b.getBoundingClientRect();
      try {
        const done = await post('check', { t: d.check, id: d.id, seal: d.seal, answer: d.answer });
        if (!done.ok) throw new Error();
        const fresh: Page = await (await fetch('/api/page')).json();
        take(fresh);
        unsaved(false);
        stay(top, `[data-check="${d.check}"][data-id="${d.id}"][data-answer="${d.answer}"]`);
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
