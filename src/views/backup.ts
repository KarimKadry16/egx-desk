// "Backup and start" in the private copies: one encrypted file with all own data, and the start at sign-in
import type { BackupContents, BackupStatus, LoginStatus } from '../../local/types';
import { dayText } from '../ui/format';
import { html } from '../ui/html';

export const PASSWORD_MIN = 12;
const day = (iso: string) => dayText(new Date(iso).toLocaleDateString('sv-SE'));

/** On the first page, only when it is time */
export const backupDue = (x: BackupStatus | undefined) =>
  x?.due
    ? html`<p class="note" id="backup-due">
        <b>${x.last ? `Your last backup is ${x.days} days old.` : 'You have no backup of your data yet.'}</b>
        If this computer breaks, everything you entered${x.last ? ' since then' : ''} is lost.
        <a href="#backup">Make a backup</a>
      </p>`
    : '';

const password = (name: string, label: string, auto: string) =>
  html`<label
    >${label}<input
      type="password"
      name="${name}"
      minlength="${PASSWORD_MIN}"
      maxlength="200"
      autocomplete="${auto}"
      required
  /></label>`;

export function backupPage(x: BackupStatus, login: LoginStatus, mac: boolean, message = '') {
  const computer = mac ? 'Mac' : 'computer';
  return html`<div class="top">
      <h1>Backup and start</h1>
      <p class="dim">One locked file with everything you entered, and the way to put it back.</p>
    </div>
    <section class="panel" id="backup">
      <h2>Make a backup</h2>
      <p data-last>
        ${x.last ? html`The last backup is from <b>${day(x.last)}</b>.` : 'There is no backup yet.'} After 30 days the
        first page reminds you.
      </p>
      <form data-backup-form="make">
        <div class="sl">
          ${password('password', `Password, at least ${PASSWORD_MIN} characters`, 'new-password')}${password('again', 'The same password again', 'new-password')}
        </div>
        <div class="row" style="margin-top:14px">
          <button class="go">Make the backup</button><span role="status"></span>
        </div>
      </form>
      <p style="margin:14px 0 0;color:var(--mid)">
        <b>Write the password down.</b> EGX Desk does not store it. Without it nobody can open the file, also not you.
      </p>
      <p class="small dim" style="margin:10px 0 0">
        Keep the file on another disk or a USB stick, because a copy on this ${computer} does not help if it breaks. Not
        in the file: your EODHD
        key${mac ? ', the password and certificate of “iPhone at home”, and the original reports of the companies, which are large and public' : ''}.
      </p>
    </section>
    <section class="panel" id="restore" style="margin-top:18px">
      <h2>Put a backup back</h2>
      <p>First you only see what is in the file. Nothing changes until you press the second button.</p>
      <form data-backup-form="look">
        <div class="sl">
          <label>Backup file<input type="file" name="file" accept=".egxbackup" required /></label>
          ${password('password', 'Password of this backup', 'off')}
        </div>
        <div class="row" style="margin-top:14px"><button>Show what is in it</button></div>
      </form>
      <div role="status" id="restore-result">
        ${message ? html`<p style="margin:14px 0 0;color:var(--gold)">${message}</p>` : ''}
      </div>
    </section>
    <section class="panel" id="login" style="margin-top:18px">
      <h2 data-help="autostart">Start by itself</h2>
      ${
        !login.possible
          ? html`<p>This is not possible on this computer.</p>`
          : html`<p>
                ${login.on ? html`<b>Switched on.</b> EGX Desk starts when you sign in to this ${computer}.` : html`<b>Switched off.</b> You start EGX Desk yourself.`}
              </p>
              ${login.other ? html`<p style="color:var(--mid)">It starts EGX Desk from another folder. If you moved it or use a new version, press “Use this folder”.</p>` : ''}
              <div class="row">
                ${login.other ? html`<button class="go" data-login="on">Use this folder</button>` : ''}
                <button data-login="${login.on ? 'off' : 'on'}">${login.on ? 'Switch off' : 'Switch on'}</button>
                <span role="status" id="login-message"></span>
              </div>
              <p class="small dim" style="margin:12px 0 0">
                It is the same as a double-click: the small window and the page open.
                ${mac ? 'The Mac may show a message that a background item was added. That is this start.' : ''}
              </p>`
      }
    </section>`;
}

/** “1 file”, “2 files” */
export const filesText = (n: number | string | null) => `${n} ${Number(n) === 1 ? 'file' : 'files'}`;
const line = (name: string, value: string | number) => html`<div><span>${name}</span><b>${value}</b></div>`;
export const restoreView = (x: BackupContents) =>
  html`<h3 style="margin:18px 0 6px">Backup of ${day(x.made)}</h3>
    <div class="facts">
      ${line('Companies on the watchlist', x.companies)}${line('Purchases', x.purchases)}${line('Dividends', x.dividends)}${line('Sales', x.sales)}${line('Newest prices', x.prices ? dayText(x.prices) : '–')}
    </div>
    ${
      x.different
        ? html`<p>
              ${x.different} of ${filesText(x.files)}
              ${x.different === 1 ? 'is different here or missing. It gets' : 'are different here or missing. They get'}
              the content of the backup, so
              <b>entries you made after ${day(x.made)} disappear from the page.</b> The files of today are kept in a
              folder beside your daily copies.
            </p>
            <div class="row"><button class="go" data-restore>Put this backup back</button></div>`
        : html`<p style="margin-bottom:0">
            All ${x.files} files are the same here. There is nothing to put back, and the backup is fine.
          </p>`
    }`;
