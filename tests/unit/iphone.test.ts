// "iPhone at home": invented Mac, invented router, no real network is read
import { execFileSync } from 'node:child_process';
import { createPrivateKey, X509Certificate } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer as plainServer } from 'node:http';
import { request } from 'node:https';
import { connect } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { makeCertificate } from '../../local/certificate.ts';
import { Iphone, SIGNED_IN, TRIES } from '../../local/iphone.ts';
import { hardware, isPrivate, sameNetwork, type Network } from '../../local/network.ts';
import { localServer } from '../../local/server.ts';
import { onText } from '../../src/views/iphone.ts';
import { bars, KEY, world } from '../local/world.ts';

const PORT = 4195;
const HOST = 'my-mac.local';
const OWN = `https://${HOST}:${PORT}`;
const PASSWORD = 'four invented words here';
const HOME: Network = { router: '02:00:00:00:00:01', address: '127.0.0.1', bits: 8, name: 'my-mac' };

const open: Iphone[] = [];
afterEach(() => open.splice(0).forEach((x) => x.stop()));

async function setup(on = true) {
  const w = world(['XAAA']);
  w.store.savePrices('XAAA', {
    loaded: '2026-12-27T14:00:00Z',
    rows: bars('2026-12-27', 30, 50).map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume]) as never,
  });
  const net = { now: HOME as Network | null };
  const phone = new Iphone(w.store, {
    ...{ network: async () => net.now, now: () => w.clock.now, port: PORT, possible: true },
  });
  open.push(phone);
  localServer({ store: w.store, api: w.api, pages: 'does-not-exist', now: () => w.clock.now, iphone: phone });
  if (on) expect(await phone.act({ on: true, password: PASSWORD })).toContain('new certificate was made');
  const pass = (ms: number) => (w.clock.now = new Date(w.clock.now.getTime() + ms));
  return { ...w, phone, net, pass };
}
type Ask = { method?: string; headers?: Record<string, string>; body?: string; ca?: string };
function ask(s: { store: { certificateForPhone: () => Uint8Array } }, path: string, x: Ask = {}) {
  const ca = x.ca ?? new X509Certificate(s.store.certificateForPhone()).toString();
  return new Promise<{ code: number; text: string; headers: Record<string, any> }>((done, fail) => {
    const r = request(
      {
        ...{ host: '127.0.0.1', port: PORT, servername: HOST, path, ca, agent: false },
        ...{ method: x.method ?? 'GET', headers: { host: `${HOST}:${PORT}`, ...x.headers } },
      },
      async (a) => {
        let text = '';
        for await (const part of a) text += part;
        done({ code: a.statusCode!, text, headers: a.headers });
      },
    );
    r.on('error', fail);
    r.end(x.body);
  });
}
const form = (password: string, origin = OWN): Ask => ({
  method: 'POST',
  headers: { origin, 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ password }).toString(),
});
async function signIn(s: Awaited<ReturnType<typeof setup>>) {
  const a = await ask(s, '/sign-in', form(PASSWORD));
  expect(a.code).toBe(303);
  return { cookie: String(a.headers['set-cookie']![0]).split(';')[0]! };
}
/** Does anything answer at this address? */
const answers = (host: string, port = PORT) =>
  new Promise<boolean>((done) => {
    const s = connect({ host, port, timeout: 1500 });
    const end = (x: boolean) => (s.destroy(), done(x));
    s.on('connect', () => end(true)).on('error', () => end(false));
    s.on('timeout', () => end(false));
  });

describe('the certificate can prove one address and nothing else', () => {
  const c = makeCertificate(HOST, new Date());
  const root = new X509Certificate(c.root);
  const cert = new X509Certificate(c.cert);
  it('fits to the one name', () => {
    expect(cert.verify(root.publicKey)).toBe(true);
    expect(cert.checkHost(HOST)).toBe(HOST);
    for (const other of ['example.com', 'other.local', 'local', 'sub.' + HOST])
      expect(cert.checkHost(other)).toBe(undefined);
    expect(cert.checkIP('127.0.0.1')).toBe(undefined);
  });
  it('contains the limit to this name and is not valid too long for an iPhone', () => {
    const hex = Buffer.from(c.root).toString('hex');
    expect(hex).toContain('0603551d1e0101ff'); // name constraints, marked as critical
    expect(cert.ca).toBe(false);
    const days = (Date.parse(cert.validTo) - Date.parse(cert.validFrom)) / 864e5;
    expect(days).toBeLessThanOrEqual(825);
  });
  it('gives out no key that could sign another certificate', () => {
    expect(Object.keys(c).sort()).toEqual(['cert', 'key', 'root', 'until']);
    expect(cert.checkPrivateKey(createPrivateKey(c.key))).toBe(true);
    expect(root.checkPrivateKey(createPrivateKey(c.key))).toBe(false);
  });
  it.runIf(process.platform === 'darwin')('is accepted by the strict checker of openssl', async () => {
    const s = await setup();
    const dir = join(s.dir, 'local', 'iphone');
    execFileSync('/usr/bin/openssl', [
      'x509',
      '-inform',
      'der',
      '-in',
      join(dir, 'EGX-Desk.cer'),
      '-out',
      join(dir, 'r'),
    ]);
    const out = execFileSync('/usr/bin/openssl', ['verify', '-CAfile', join(dir, 'r'), join(dir, 'cert.pem')]);
    expect(String(out)).toContain('OK');
  });
});

describe('off by default', () => {
  it('opens nothing before the owner switches it on, and nothing after switching it off', async () => {
    const s = await setup(false);
    await s.phone.check();
    expect(s.phone.status()).toMatchObject({ on: false, open: false });
    expect(await answers('127.0.0.1')).toBe(false);
    expect(await s.phone.act({ on: true })).toBe('Please choose a password first.');
    expect(await s.phone.act({ on: true, password: 'too short' })).toContain('at least 12');
    expect(s.store.iphone().on).toBe(false);

    await s.phone.act({ on: true, password: PASSWORD });
    expect(await answers('127.0.0.1')).toBe(true);
    const me = await signIn(s);
    await s.phone.act({ on: false });
    expect(await answers('127.0.0.1')).toBe(false);
    // Switched on again: the old sign-in no longer counts
    await s.phone.act({ on: true });
    expect((await ask(s, '/api/page', { headers: me })).code).toBe(401);
  });
  it('shows on the Mac that it is on, and the last access', async () => {
    const s = await setup();
    const now = s.clock.now;
    expect(onText(s.phone.status(), now)).toBe('iPhone at home is switched on. Last access: none yet.');
    await signIn(s);
    expect(onText(s.phone.status(), now)).toMatch(/^iPhone at home is switched on\. Last access: today, \d\d:\d\d\.$/);
    expect(onText({ ...s.phone.status(), on: false }, now)).toBe('');
  });
  it('keeps the port of the page on the Mac closed for the name in the network', async () => {
    const s = await setup();
    const mac = localServer({ store: s.store, api: s.api, pages: 'none', now: () => s.clock.now, iphone: s.phone });
    await new Promise<void>((r) => mac.listen(0, '127.0.0.1', r));
    const port = (mac.address() as { port: number }).port;
    const res = await fetch(`http://127.0.0.1:${port}/api/page`);
    expect((await res.json()).iphone).toMatchObject({ on: true, open: true });
    const { get } = await import('node:http');
    const code = await new Promise((r) =>
      get({ host: '127.0.0.1', port, path: '/api/page', headers: { host: `${HOST}:${port}` } }, (a) => r(a.statusCode)),
    );
    expect(code).toBe(403);
    mac.close();
  });
});

describe('only in the home network', () => {
  it('closes in another network and opens again at home', async () => {
    const s = await setup();
    const me = await signIn(s);
    for (const other of [{ ...HOME, router: '02:00:00:00:00:99' }, null, { ...HOME, name: 'renamed' }]) {
      s.net.now = other;
      await s.phone.check();
      expect(s.phone.status()).toMatchObject({ on: true, open: false });
      expect(s.phone.status().closed).not.toBe('');
      expect(await answers('127.0.0.1')).toBe(false);
      s.net.now = HOME;
      await s.phone.check();
      expect((await ask(s, '/api/page', { headers: me })).code).toBe(200);
    }
  });
  it('looks at the network again before it answers after a pause, for example after sleep', async () => {
    const s = await setup();
    const me = await signIn(s);
    s.net.now = { ...HOME, router: '02:00:00:00:00:99' };
    (s.phone as any).checked = 0;
    await expect(ask(s, '/api/page', { headers: me })).rejects.toThrow();
    expect(s.phone.status().open).toBe(false);
  });
  it('listens on one address only', async () => {
    const s = await setup();
    expect(await answers('127.0.0.1')).toBe(true);
    expect(await answers('::1')).toBe(false);
    for (const x of Object.values(networkInterfaces()).flat())
      if (x && !x.internal && x.family === 'IPv4') expect(await answers(x.address)).toBe(false);
    expect((s.phone as any).server.address().address).toBe('127.0.0.1');
  });
  it('knows which devices belong to the network, and which addresses are never on the internet', () => {
    const net = { address: '192.168.7.20', bits: 24 };
    expect(sameNetwork(net, '192.168.7.99')).toBe(true);
    for (const x of ['192.168.8.1', '10.0.0.1', '203.0.113.5', '::ffff:203.0.113.5', '::1', ''])
      expect(sameNetwork(net, x)).toBe(false);
    for (const x of ['192.168.7.20', '10.1.2.3', '172.16.0.1', '172.31.255.1']) expect(isPrivate(x)).toBe(true);
    for (const x of ['203.0.113.5', '172.32.0.1', '100.64.0.1', '169.254.1.1', 'x']) expect(isPrivate(x)).toBe(false);
  });
  it('reads the hardware address of the router, also without leading zeros', () => {
    expect(hardware('? (192.168.7.1) at 0:1a:b:2:3:4 on en0 ifscope [ethernet]')).toBe('00:1a:0b:02:03:04');
    for (const x of ['? (192.168.7.1) at (incomplete) on en0', 'at ff:ff:ff:ff:ff:ff on en0', ''])
      expect(hardware(x)).toBe('');
  });
  it('says so when another program uses the port', async () => {
    const other = plainServer().listen(PORT, '127.0.0.1');
    await new Promise((r) => other.once('listening', r));
    const s = await setup();
    expect(s.phone.status()).toMatchObject({ open: false, closed: `Another program uses the port ${PORT}.` });
    other.close();
  });
});

describe('signing in', () => {
  it('shows nothing without the password', async () => {
    const s = await setup();
    const first = await ask(s, '/');
    expect(first.code).toBe(200);
    expect(first.text).toContain('Password');
    expect(first.text).not.toMatch(/XAAA|Amber|portfolio|price/i);
    for (const x of ['/api/page', '/index.html', '/assets/x.js', '/api/picture/XAAA/a.png', '/api/EGX-Desk.cer'])
      expect((await ask(s, x)).code).toBe(401);
    expect((await ask(s, '/api/page', { headers: { cookie: '__Host-egx=invented' } })).code).toBe(401);
  });
  it('gives a cookie that scripts and other websites cannot use', async () => {
    const s = await setup();
    const a = await ask(s, '/sign-in', form(PASSWORD));
    const cookie = String(a.headers['set-cookie']);
    for (const x of ['__Host-egx=', 'Secure', 'HttpOnly', 'SameSite=Strict', 'Path=/', 'Max-Age=2592000'])
      expect(cookie).toContain(x);
    const page = JSON.parse((await ask(s, '/api/page', { headers: { cookie: cookie.split(';')[0]! } })).text);
    expect(page.phone).toBe(true);
    expect(page.iphone).toBe(undefined);
    expect(page.data.STOCKS.XAAA).toBeTruthy();
    // Neither the cookie nor the password is stored, only fingerprints
    const file = readFileSync(join(s.dir, 'local', 'iphone.json'), 'utf8');
    expect(file).not.toContain(cookie.split(';')[0]!.split('=')[1]);
    expect(file).not.toContain(PASSWORD);
  });
  it('signs out after 30 days, also with daily use', async () => {
    const s = await setup();
    const me = { headers: await signIn(s) };
    for (let i = 0; i < 29; i++) {
      s.pass(864e5);
      expect((await ask(s, '/api/page', me)).code).toBe(200);
    }
    s.pass(864e5 - 1000);
    expect((await ask(s, '/api/page', me)).code).toBe(200);
    s.pass(1000);
    expect((await ask(s, '/api/page', me)).code).toBe(401);
    expect(SIGNED_IN).toBe(30 * 864e5);
  });
  it('signs out at once when the password changes, and with the buttons', async () => {
    const s = await setup();
    let me = { headers: await signIn(s) };
    await s.phone.act({ password: 'another invented password' });
    expect((await ask(s, '/api/page', me)).code).toBe(401);
    expect((await ask(s, '/sign-in', form(PASSWORD))).code).toBe(401);
    await s.phone.act({ password: PASSWORD });
    me = { headers: await signIn(s) };
    await s.phone.act({ signOut: true });
    expect((await ask(s, '/api/page', me)).code).toBe(401);
    me = { headers: await signIn(s) };
    expect((await ask(s, '/sign-out', { method: 'POST', headers: { origin: OWN, ...me.headers } })).code).toBe(204);
    expect((await ask(s, '/api/page', me)).code).toBe(401);
  });
  it('makes a pause after wrong passwords, also when many arrive at once', async () => {
    const s = await setup();
    const me = { headers: await signIn(s) };
    const all = await Promise.all(Array.from({ length: 12 }, () => ask(s, '/sign-in', form('wrong password here'))));
    expect(all.every((x) => x.code === 401)).toBe(true);
    // Only the first ones were compared at all
    expect(s.store.iphone().wrong.total).toBe(TRIES);
    // During the pause even the right password does not help; a signed-in iPhone is not disturbed
    expect((await ask(s, '/sign-in', form(PASSWORD))).code).toBe(401);
    expect((await ask(s, '/api/page', me)).code).toBe(200);
    s.pass(15 * 60e3 + 1);
    for (let i = 0; i < TRIES; i++) await ask(s, '/sign-in', form('wrong password here'));
    s.pass(16 * 60e3); // the second pause is twice as long
    expect((await ask(s, '/sign-in', form(PASSWORD))).code).toBe(401);
    s.pass(15 * 60e3);
    expect((await ask(s, '/sign-in', form(PASSWORD))).code).toBe(303);
  });
});

describe('only looking', () => {
  it('refuses every change, also from a signed-in iPhone', async () => {
    const s = await setup();
    const me = await signIn(s);
    const files = () =>
      readdirSync(join(s.dir, 'local'))
        .filter((f) => f.endsWith('.json') && f !== 'iphone.json')
        .sort();
    const before = files();
    const list = s.store.watchlist();
    for (const x of [
      'load',
      'splits',
      'decide',
      'watchlist',
      'settings',
      'check',
      'auto',
      'notices',
      'news',
      'cpi',
      'gems',
      'iphone',
    ])
      for (const method of ['POST', 'PUT', 'DELETE']) {
        const a = await ask(s, '/api/' + x, {
          ...{ method, headers: { ...me, origin: OWN, 'content-type': 'application/json' } },
          body: '{"tickers":[],"on":false,"changes":{"read":"3"}}',
        });
        expect([403, 405]).toContain(a.code);
      }
    expect(files()).toEqual(before);
    expect(s.store.watchlist()).toEqual(list);
    expect(s.store.iphone().on).toBe(true);
    expect(s.calls).toEqual([]);
  });
  it('refuses other names and other websites', async () => {
    const s = await setup();
    expect((await ask(s, '/', { headers: { host: 'example.com' } })).code).toBe(403);
    expect((await ask(s, '/', { headers: { host: `127.0.0.1:${PORT}` } })).code).toBe(403);
    expect((await ask(s, '/sign-in', form(PASSWORD, 'https://example.com'))).code).toBe(403);
    expect((await ask(s, '/sign-in', form(PASSWORD, 'null'))).code).toBe(403);
  });
  it('never sends a secret: no key of the provider, no private key', async () => {
    const s = await setup();
    const text = (await ask(s, '/api/page', { headers: await signIn(s) })).text;
    expect(text).not.toContain(KEY);
    expect(text).not.toContain('PRIVATE KEY');
    expect(text).not.toContain(s.store.iphone().password!.hash);
  });
  it('a device that does not know the certificate refuses the connection', async () => {
    const s = await setup();
    const other = new X509Certificate(makeCertificate(HOST, new Date()).root).toString();
    await expect(ask(s, '/', { ca: other })).rejects.toThrow();
  });
});

describe('files', () => {
  it('keeps the key readable for the owner only, and the file for the iPhone without a secret', async () => {
    const s = await setup();
    const dir = join(s.dir, 'local', 'iphone');
    expect(readdirSync(dir).sort()).toEqual(['EGX-Desk.cer', 'cert.pem', 'key.pem']);
    if (process.platform !== 'win32') {
      expect(statSync(join(dir, 'key.pem')).mode & 0o077).toBe(0);
      expect(statSync(join(s.dir, 'local', 'iphone.json')).mode & 0o077).toBe(0);
    }
    expect(readFileSync(join(dir, 'EGX-Desk.cer')).toString('latin1')).not.toContain('PRIVATE');
    expect(existsSync(join(dir, 'key.pem.new'))).toBe(false);
  });
  it('makes a new certificate only when needed', async () => {
    const s = await setup();
    const first = s.store.certificate().cert;
    await s.phone.act({ on: false });
    expect(await s.phone.act({ on: true })).toBe('Switched on for this home network.');
    expect(s.store.certificate().cert).toBe(first);
    s.pass(801 * 864e5);
    await s.phone.check();
    expect(s.phone.status().closed).toContain('expired');
    await s.phone.act({ renew: true });
    expect(s.store.certificate().cert).not.toBe(first);
  });
});
