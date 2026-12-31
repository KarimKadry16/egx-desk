// "iPhone at home": lets the owner's iPhone look at EGX Desk in the home network. Off until the owner switches it on.
// It answers only GET requests for the page, and signing in and out. Nothing can be changed from the iPhone.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, type Server } from 'node:https';
import type { Socket } from 'node:net';
import { extname } from 'node:path';
import { promisify } from 'node:util';
import { makeCertificate } from './certificate.ts';
import { readNetwork, sameNetwork, type Network } from './network.ts';
import { partOf } from './parts.ts';
import { signInPage } from './sign-in.ts';
import type { Store } from './store.ts';
import type { IphoneStatus } from './types.ts';

export const IPHONE_PORT = 4181;
const DAY = 864e5;
/** Signed out after this time, also when the iPhone was used every day */
export const SIGNED_IN = 30 * DAY;
export const SHORTEST = 12;
/** So many wrong passwords, then a pause that doubles each time, up to one day */
export const TRIES = 5;
const PAUSE = 15 * 60e3;
const CHECK = 10e3;
const COOKIE = '__Host-egx';

const TYPES: Record<string, string> = {
  ...{ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' },
  ...{
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.webm': 'video/webm',
  },
};
const derive = promisify<string, string, number, Buffer>(scrypt as never);
const secret = async (password: string, salt: string) => (await derive(password.normalize('NFC'), salt, 32)) as Buffer;
const print = (x: string) => createHash('sha256').update(x).digest('hex');
const icon = readFileSync(new URL('icon.png', import.meta.url));

/** What the phone may read, given by the server of the page */
export interface Content {
  files: Map<string, Buffer>;
  page: () => string;
  picture: (t: string, name: string) => Promise<Buffer>;
}

type Options = { network?: () => Promise<Network | null>; now?: () => Date; port?: number; possible?: boolean };

export class Iphone {
  private store: Store;
  private network: () => Promise<Network | null>;
  private now: () => Date;
  private port: number;
  private possible: boolean;
  private content?: Content;
  private server?: Server;
  private at = '';
  private closed = '';
  private checked = 0;
  private checking?: Promise<void>;
  private last = 0;

  constructor(store: Store, { network, now, port, possible }: Options = {}) {
    this.store = store;
    this.network = network ?? readNetwork;
    this.now = now ?? (() => new Date());
    this.port = port ?? IPHONE_PORT;
    this.possible = possible ?? process.platform === 'darwin';
  }

  offer(content: Content) {
    this.content = content;
  }
  /** Looks every ten seconds whether this is still the home network */
  start() {
    void this.check();
    setInterval(() => void this.check(), CHECK).unref();
  }

  status(): IphoneStatus {
    const f = this.store.iphone();
    const now = this.now().getTime();
    return {
      possible: this.possible,
      on: f.on,
      open: !!this.server,
      closed: this.server ? '' : this.closed,
      password: !!f.password,
      ...(f.host ? { address: this.address(f.host), until: f.until } : {}),
      signedIn: f.sessions.filter((s) => now - s.at < SIGNED_IN).length,
      ...(f.last ? { last: f.last } : {}),
      ...(f.wrong.total ? { wrong: { total: f.wrong.total, last: f.wrong.last! } } : {}),
      ...(f.wrong.pause > now ? { pause: new Date(f.wrong.pause).toISOString() } : {}),
    };
  }
  private address = (host: string) => `https://${host}:${this.port}/`;

  /** The owner's steps on the Mac. Returns the message for the page. */
  async act(body: any): Promise<string> {
    const { on, password, signOut, renew } = body ?? {};
    if (!this.possible) return 'This works only when EGX Desk runs on a Mac.';
    if (on === false) {
      this.store.changeIphone((f) => Object.assign(f, { on: false, sessions: [] }));
      this.close('');
      return 'Switched off. The iPhone is signed out.';
    }
    if (signOut === true) {
      this.store.changeIphone((f) => (f.sessions = []));
      return 'The iPhone is signed out.';
    }
    if (password !== undefined) {
      if (typeof password !== 'string' || password.length < SHORTEST || password.length > 200)
        return `Not saved. The password needs at least ${SHORTEST} characters.`;
      const salt = randomBytes(16).toString('hex');
      const hash = (await secret(password, salt)).toString('hex');
      // A new password signs out every device at once
      this.store.changeIphone((f) => {
        Object.assign(f, { password: { salt, hash }, sessions: [] });
        Object.assign(f.wrong, { count: 0, round: 0, pause: 0 });
      });
      if (on !== true) return 'New password saved. The iPhone is signed out and needs the new password.';
    }
    if (on !== true && renew !== true) return 'Not saved.';
    if (on === true && !this.store.iphone().password) return 'Please choose a password first.';
    const net = await this.network();
    if (!net)
      return 'Not possible now: the home network was not recognised. Is the Mac in your Wi-Fi? A VPN must be off.';
    const host = net.name + '.local';
    const old = this.store.iphone();
    const fresh = renew === true || old.host !== host || !(Date.parse(old.until ?? '') > this.now().getTime());
    if (fresh) {
      const c = makeCertificate(host, this.now());
      this.store.saveCertificate(c);
      this.store.changeIphone((f) => Object.assign(f, { host, until: c.until }));
      this.close('');
    }
    if (on === true) this.store.changeIphone((f) => Object.assign(f, { on: true, router: net.router }));
    await this.check();
    return fresh
      ? 'A new certificate was made. Install it on the iPhone, see the steps below.'
      : 'Switched on for this home network.';
  }

  /** Opens or closes the access, depending on the switch and the network */
  check(): Promise<void> {
    return (this.checking ??= this.look()
      .catch(() => this.close('The access could not be opened.'))
      .finally(() => (this.checking = undefined)));
  }
  private async look() {
    const before = this.store.iphone();
    if (!before.on || !this.content) return this.close('');
    const net = await this.network();
    const f = this.store.iphone(); // may have been switched off meanwhile
    if (!f.on) return this.close('');
    if (!net) return this.close('This Mac is not in a network that it recognises.');
    if (net.router !== f.router) return this.close('This Mac is not in your home network.');
    if (f.host !== net.name + '.local')
      return this.close('The name of this Mac in the network has changed. A new certificate is needed.');
    if (!(Date.parse(f.until ?? '') > this.now().getTime()))
      return this.close('The certificate has expired. A new one is needed.');
    this.checked = Date.now();
    if (this.server && this.at === net.address) return;
    this.close('');
    await this.listen(net);
  }

  private listen(net: Network) {
    const { cert, key } = this.store.certificate();
    const server = createServer({ cert, key, minVersion: 'TLSv1.2', headersTimeout: 10e3, requestTimeout: 15e3 });
    server.maxConnections = 30;
    // Devices from other networks do not even get an encrypted connection
    server.on('connection', (s: Socket) => sameNetwork(net, s.remoteAddress ?? '') || s.destroy());
    server.on('request', (req, res) => {
      this.answer(req, res).catch(() => {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
    });
    return new Promise<void>((done) => {
      server.once('error', (e: NodeJS.ErrnoException) => {
        this.closed =
          e.code === 'EADDRINUSE' ? `Another program uses the port ${this.port}.` : 'It could not be opened.';
        done();
      });
      // Only the address of this Mac in the home network, never all addresses
      server.listen(this.port, net.address, () => {
        server.on('error', () => {});
        Object.assign(this, { server, at: net.address });
        done();
      });
    });
  }
  private close(why: string) {
    this.closed = why;
    this.at = '';
    this.server?.close();
    this.server?.closeAllConnections();
    this.server = undefined;
  }
  /** Ends the access when the program ends */
  stop = () => this.close('');

  private session(req: IncomingMessage) {
    const token = (req.headers.cookie ?? '')
      .split(/;\s*/)
      .find((x) => x.startsWith(COOKIE + '='))
      ?.slice(COOKIE.length + 1);
    if (!token) return undefined;
    const id = print(token);
    const now = this.now().getTime();
    return this.store.iphone().sessions.find((s) => s.id === id && now - s.at < SIGNED_IN);
  }

  /** Right: a new secret for the cookie. Wrong: the text for the page. */
  private async signIn(password: string): Promise<{ token: string } | { text: string }> {
    const now = this.now().getTime();
    const f = this.store.iphone();
    const wait = 'Too many wrong passwords. Please try again later. The Mac shows until when.';
    if (f.wrong.pause > now || !f.password) return { text: wait };
    // Counted before the check, so that many tries at the same time do not help
    this.store.changeIphone(({ wrong }) => {
      wrong.count++;
      if (wrong.count < TRIES) return;
      wrong.pause = now + Math.min(PAUSE * 2 ** wrong.round, DAY);
      wrong.round++;
      wrong.count = 0;
    });
    const given = await secret(password, f.password.salt);
    const right = timingSafeEqual(given, Buffer.from(f.password.hash, 'hex'));
    const after = this.store.iphone();
    if (!right || !after.on || after.password?.hash !== f.password.hash) {
      this.store.changeIphone(({ wrong }) => Object.assign(wrong, { total: wrong.total + 1, last: this.iso() }));
      return { text: this.store.iphone().wrong.pause > now ? wait : 'That is not the right password.' };
    }
    const token = randomBytes(32).toString('base64url');
    this.store.changeIphone((x) => {
      Object.assign(x.wrong, { count: 0, round: 0, pause: 0 });
      x.sessions = [...x.sessions.filter((s) => now - s.at < SIGNED_IN), { id: print(token), at: now }].slice(-5);
      x.last = this.iso();
    });
    return { token };
  }
  private iso = () => this.now().toISOString();

  private async answer(req: IncomingMessage, res: ServerResponse) {
    // After sleep the Mac may be somewhere else: look first, then answer
    if (Date.now() - this.checked > CHECK / 2) await this.check();
    const f = this.store.iphone();
    if (!this.server || !f.on || !this.content) return void req.socket.destroy();

    const send = (code: number, body: string | Buffer = '', type = 'text/plain', more: Record<string, string> = {}) => {
      res.writeHead(code, {
        ...{ 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
        ...{
          'x-frame-options': 'DENY',
          'referrer-policy': 'same-origin',
          'cross-origin-resource-policy': 'same-origin',
        },
        ...more,
      });
      res.end(body);
    };
    const own = this.address(f.host!).slice(0, -1);
    if ('https://' + req.headers.host !== own) return send(403);
    const path = new URL(req.url ?? '/', own).pathname;
    const cookie = (value: string, age: number) => ({
      'set-cookie': `${COOKIE}=${value}; Max-Age=${age}; Path=/; Secure; HttpOnly; SameSite=Strict`,
    });

    if (req.method === 'POST') {
      if (req.headers.origin !== own) return send(403);
      if (path === '/sign-out') {
        const mine = this.session(req)?.id;
        this.store.changeIphone((x) => (x.sessions = x.sessions.filter((s) => s.id !== mine)));
        return send(204, '', 'text/plain', cookie('', 0));
      }
      if (path !== '/sign-in') return send(403);
      let text = '';
      for await (const part of req) if ((text += part).length > 2000) return send(413);
      const result = await this.signIn(new URLSearchParams(text).get('password') ?? '');
      if ('text' in result) return this.askPassword(send, 401, result.text);
      return send(303, '', 'text/plain', { location: '/', ...cookie(result.token, SIGNED_IN / 1000) });
    }
    if (req.method !== 'GET') return send(405);
    if (path === '/icon.png') return send(200, icon, 'image/png');
    if (!this.session(req)) return path === '/' ? this.askPassword(send, 200) : send(401);

    // Written at most once a minute
    if (this.now().getTime() - this.last > 60e3) {
      this.last = this.now().getTime();
      this.store.changeIphone((x) => (x.last = this.iso()));
    }
    if (path === '/api/page') return send(200, this.content.page(), 'application/json');
    const picture = path.match(/^\/api\/picture\/([A-Z0-9]{2,8})\/([\w-]+\.png)$/);
    if (picture) {
      const file = await this.content.picture(picture[1]!, picture[2]!).catch(() => null);
      return file ? send(200, file, 'image/png') : send(404);
    }
    const name = path === '/' ? '/index.html' : path;
    const file = this.content.files.get(name);
    if (file && name.endsWith('.webm')) {
      const { code, body, more } = partOf(req.headers.range, file);
      return send(code, body, TYPES['.webm'], more);
    }
    return file ? send(200, file, TYPES[extname(name)] ?? 'application/octet-stream') : send(404);
  }
  private askPassword(
    send: (c: number, b: string, t: string, m: Record<string, string>) => void,
    code: number,
    text = '',
  ) {
    const { page, policy } = signInPage(text);
    send(code, page, TYPES['.html']!, { 'content-security-policy': policy });
  }
}
