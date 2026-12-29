// The page "iPhone at home" on the Mac, and the line that is on every page while the access is on. Local mode only.
import type { IphoneStatus } from '../../local/types';
import { html } from '../ui/html';

/** "today, 14:32" or "28 December 2026, 14:32", in the time of this computer */
export function moment(iso: string, now = new Date()) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const day = d.toDateString() === now.toDateString() ? 'today' : d.toLocaleDateString('en-GB', { dateStyle: 'long' });
  return `${day}, ${time}`;
}
const lastText = (x: IphoneStatus, now?: Date) => `Last access: ${x.last ? moment(x.last, now) : 'none yet'}.`;

/** Empty while it is switched off */
export const onText = (x: IphoneStatus | undefined, now?: Date) =>
  !x?.on ? '' : `iPhone at home is switched on${x.open ? '.' : ', but closed. ' + x.closed} ${lastText(x, now)}`;

const password = (label: string) =>
  html`<label
    >${label}<input type="password" name="password" minlength="12" maxlength="200" autocomplete="new-password" required
  /></label>`;

export function iphonePage(x: IphoneStatus, message: string) {
  const top = html`<div class="top">
    <h1>iPhone at home</h1>
    <p class="dim">Look at EGX Desk on your iPhone while it is in the same Wi-Fi as this Mac. Only for looking.</p>
  </div>`;
  if (!x.possible)
    return html`${top}
      <p>This works only when EGX Desk runs on a Mac.</p>`;
  const soon = x.until && Date.parse(x.until) - Date.now() < 30 * 864e5;
  return html`${top}
    <section class="panel" id="iphone">
      <h2>${x.on ? (x.open ? 'Switched on' : 'Switched on, but closed') : 'Switched off'}</h2>
      ${x.on && !x.open ? html`<p style="color:var(--mid)"><b>${x.closed}</b> Nothing is reachable at the moment.</p>` : ''}
      ${
        x.on
          ? html`<p>Address for the iPhone: <b data-address style="overflow-wrap:anywhere">${x.address}</b></p>
              <p data-last>
                ${lastText(x)}
                ${x.signedIn ? `Signed in: ${x.signedIn} ${x.signedIn === 1 ? 'device' : 'devices'}. Safari and the icon on the Home Screen count separately.` : 'No device is signed in.'}
              </p>`
          : html`<p>No other device can reach this program.</p>`
      }
      ${x.wrong ? html`<p style="color:var(--mid)">Wrong passwords so far: ${x.wrong.total}, the last one ${moment(x.wrong.last)}.</p>` : ''}
      ${x.pause ? html`<p style="color:var(--mid)">After too many wrong passwords nobody can sign in until ${moment(x.pause)}.</p>` : ''}
      ${
        x.on
          ? html`<div class="row">
              <button data-iphone="off" class="go">Switch off</button
              >${x.signedIn ? html`<button data-iphone="signOut">Sign out the iPhone</button>` : ''}${x.open && !soon ? '' : html`<button data-iphone="renew">Make a new certificate</button>`}
            </div>`
          : html`<form data-iphone-form="on" class="sl" style="align-items:end">
              ${x.password ? '' : password('Password, at least 12 characters')}<button class="go">Switch on</button>
            </form>`
      }
      ${soon ? html`<p style="color:var(--mid);margin-top:10px">The certificate is valid until ${moment(x.until!)}. Please make a new one and install it on the iPhone.</p>` : ''}
      <p role="status" id="iphone-message" style="margin:12px 0 0;color:var(--gold)">${message}</p>
    </section>
    ${
      x.password
        ? html`<details class="panel" style="margin-top:18px">
            <summary>Change the password</summary>
            <p class="small dim" style="margin-top:10px">
              The iPhone is signed out at once and needs the new password.
            </p>
            <form data-iphone-form="password" class="sl" style="align-items:end">
              ${password('New password, at least 12 characters')}<button>Save the new password</button>
            </form>
          </details>`
        : ''
    }
    <section class="panel" style="margin-top:18px">
      <h2>Steps on the iPhone, only once</h2>
      <ol>
        <li>
          ${x.address ? html`<a href="/api/EGX-Desk.cer" download="EGX-Desk.cer">Save the certificate on this Mac</a>` : 'Switch it on first. Then save the certificate here'},
          open the Finder, and send the file to the iPhone with AirDrop.
        </li>
        <li>
          iPhone: Settings, General, VPN &amp; Device Management. Install “EGX Desk, only for …”. The name behind it
          must be the address above.
        </li>
        <li>iPhone: Settings, General, About, Certificate Trust Settings. Switch on “EGX Desk”.</li>
        <li>Open the address above in Safari and enter the password.</li>
        <li>Tap Share, then “Add to Home Screen”. The new icon asks for the password once more.</li>
      </ol>
      <p style="margin:0">
        If you stop using it: switch it off here, and delete the certificate on the iPhone under VPN &amp; Device
        Management.
      </p>
    </section>
    <section class="panel" style="margin-top:18px">
      <h2>How it is protected</h2>
      <ul>
        <li>It opens only in the network of your own router. In any other network it stays closed.</li>
        <li>The connection is encrypted. The certificate can prove only this one address, no other website.</li>
        <li>The key that could make more certificates was thrown away right after this one was made.</li>
        <li>After 5 wrong passwords there is a pause of 15 minutes, then longer ones.</li>
        <li>The iPhone is signed out after 30 days, and at once when you change the password or switch this off.</li>
        <li>From the iPhone nothing can be changed.</li>
      </ul>
      <p style="margin:0">
        Not protected: someone who has your unlocked iPhone sees the page, and so does someone in your Wi-Fi who knows
        the password. While the Mac sleeps, the iPhone gets no answer.
      </p>
    </section>`;
}
