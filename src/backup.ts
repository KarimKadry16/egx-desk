// Buttons of "Backup and start". The password goes only to the program on this computer and is never stored.
import type { BackupContents } from '../local/types';
import { html, type Html } from './ui/html';
import { filesText, restoreView } from './views/backup';

type Tools = {
  post: (path: string, body: unknown, more?: Record<string, string>) => Promise<Response>;
  /** draws the page again with fresh data and shows this text */
  refresh: () => Promise<void>;
  restored: (text: string) => void;
};
type Handle = {
  createWritable: () => Promise<{ write: (x: Blob) => Promise<void>; close: () => Promise<void> }>;
  getFile: () => Promise<File>;
  remove?: () => Promise<void>;
};
type Picker = (o: object) => Promise<Handle>;

const NO_ANSWER = 'The program does not answer. Is its window still open?';
const hash = async (x: Blob) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', await x.arrayBuffer()))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
const messageOf = async (r: Response) => ((await r.json()) as { messages?: string[] }).messages?.[0] ?? '';

export function listenBackup({ post, refresh, restored }: Tools) {
  let open: { file: File; password: string } | undefined;
  const result = (x: Html) => {
    const box = document.getElementById('restore-result');
    if (box) box.innerHTML = x.text;
  };
  const note = (text: string) => html`<p style="margin:14px 0 0;color:var(--mid)">${text}</p>`;

  async function make(form: HTMLFormElement) {
    const say = (text: string) => (form.querySelector('[role=status]')!.textContent = text);
    const [password, again] = ['password', 'again'].map((k) => String(new FormData(form).get(k)));
    if (password !== again) return say('The two passwords are not the same.');
    const button = form.querySelector('button')!;
    const name = `EGX-Desk-backup-${new Date().toLocaleDateString('sv-SE')}.egxbackup`;
    let handle: Handle | undefined;
    // The browser asks for the place only directly after the click. Safari and Firefox cannot ask.
    const ask = (window as { showSaveFilePicker?: Picker }).showSaveFilePicker;
    try {
      handle = await ask?.({ suggestedName: name });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return say('Not saved, because no place was chosen.');
    }
    button.disabled = true;
    say('Working…');
    try {
      const r = await post('backup', { password });
      if (r.headers.get('content-type') !== 'application/x-egx-backup') throw new Error(await messageOf(r));
      const file = await r.blob();
      const right = r.headers.get('x-egx-checksum');
      const count = r.headers.get('x-egx-files');
      let where = 'Your browser saved it, normally in the folder “Downloads”. Please move it to another disk.';
      if (handle) {
        const out = await handle.createWritable();
        await out.write(file);
        await out.close();
        if ((await hash(await handle.getFile())) !== right)
          throw new Error('The file was not written correctly. Please try again at another place.');
        where = 'It was read again after saving and is complete.';
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
      }
      await post('backup', { saved: true });
      form.reset();
      await refresh();
      const status = document.querySelector('[data-backup-form=make] [role=status]');
      if (status) status.textContent = `Backup made: ${filesText(count)}. ${where}`;
    } catch (e) {
      await handle?.remove?.().catch(() => {});
      say(e instanceof TypeError ? NO_ANSWER : (e as Error).message || 'The backup was not saved.');
    } finally {
      button.disabled = false;
    }
  }

  async function send(step: 'look' | 'restore') {
    const r = await post('restore', open!.file, {
      'content-type': 'application/x-egx-backup',
      'x-egx-password': encodeURIComponent(open!.password),
      'x-egx-step': step,
    });
    return (await r.json()) as {
      messages?: string[];
      contents?: BackupContents;
      restored?: { changed: number; kept: string };
    };
  }
  async function look(form: HTMLFormElement) {
    const all = new FormData(form);
    open = { file: all.get('file') as File, password: String(all.get('password')) };
    result(note('Working…'));
    try {
      const x = await send('look');
      result(x.contents ? restoreView(x.contents) : note(x.messages?.[0] ?? 'That did not work.'));
    } catch {
      result(note(NO_ANSWER));
    }
  }
  async function put(button: HTMLButtonElement) {
    if (!open) return;
    button.disabled = true;
    try {
      const x = await send('restore');
      if (!x.restored) return result(note(x.messages?.[0] ?? 'That did not work.'));
      restored(
        `The backup is back: ${filesText(x.restored.changed)}. ${x.restored.kept ? `The earlier files are in ${x.restored.kept}.` : ''}`,
      );
    } catch {
      result(note(NO_ANSWER));
    }
  }

  document.addEventListener('submit', (e) => {
    const form = e.target as HTMLFormElement;
    if (form.dataset.backupForm === 'make') void make(form);
    if (form.dataset.backupForm === 'look') void look(form);
  });
  // Another file or password: what is shown below does not belong to it any more
  document.addEventListener('input', (e) => {
    if (!(e.target as Element).closest('[data-backup-form=look]')) return;
    open = undefined;
    result(html``);
  });
  document.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-restore], [data-login]');
    if (!b) return;
    if ('restore' in b.dataset) return void put(b);
    let text = NO_ANSWER;
    try {
      text = await messageOf(await post('login', { on: b.dataset.login === 'on' }));
      await refresh();
    } catch {
      // the text says it
    }
    const box = document.getElementById('login-message');
    if (box) box.textContent = text;
  });
}
