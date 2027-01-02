// Serves the page and the owner's data on this computer only
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, relative, sep } from 'node:path';
import { actHoliday, Auto, goodTime, loadAndNote } from './auto.ts';
import { BACKUP_MAX, BackupError, backupStatus, contents, makeBackup, unpack } from './backup.ts';
import { compose, forPhone } from './compose.ts';
import type { Eodhd } from './eodhd.ts';
import { ratingId, ratingProblem, ratingSeal } from './analysts.ts';
import { checkSplits, decide, loadNeeds } from './load.ts';
import { cairo } from './calendar.ts';
import { Cpi } from './cpi.ts';
import { Cycle } from './cycle.ts';
import { actWorth } from './worth.ts';
import { actSignals, checkSignals, signalsPage } from './signals.ts';
import { actWhatIf } from './what-if.ts';
import { saveKey } from './key.ts';
import { actGems, gemId, gemSeal, noteGems, partProblem } from './gems.ts';
import { Iphone } from './iphone.ts';
import { Login } from './login.ts';
import { Markets } from './markets.ts';
import { News } from './news.ts';
import { goodSettings } from './notices.ts';
import { partOf } from './parts.ts';
import { figureId, seal, unusable } from './figures.ts';
import { choices, fileText, makeFile, MAX, saveGrowth, takeFile, view } from './shared.ts';
import { TICKER, type Store } from './store.ts';
import type { Pack, Page } from './types.ts';

const TYPES: Record<string, string> = {
  ...{ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' },
  ...{ '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.webm': 'video/webm' },
};
/** Settings the page may save, and their kind */
const SETTINGS: Record<string, 'text' | 'list' | 'object'> = {
  ...{ read: 'text', asked: 'list', mine: 'object', hold: 'object', assume: 'object' },
  ...{ type: 'object', plan: 'object', filter: 'object', ratings: 'object', inflation: 'object', trades: 'object' },
  metals: 'list',
  goldBox: 'text',
  dealer: 'object',
  reserve: 'object',
  diary: 'object',
  tech: 'object',
  watching: 'object',
};
const kind = (x: unknown) =>
  typeof x === 'string' ? 'text' : Array.isArray(x) ? 'list' : x && typeof x === 'object' ? 'object' : '';
type Options = {
  store: Store;
  api: Eodhd;
  pages: string;
  now?: () => Date;
  auto?: Auto;
  news?: News;
  cpi?: Cpi;
  cpiEuro?: Cpi;
  cycle?: Cycle;
  markets?: Markets;
  iphone?: Iphone;
  /** start at login. Without it the page says that it is not possible. */
  login?: Login;
  /** the copy for another person on Windows */
  pack?: () => Omit<Pack, 'folder' | 'names'>;
};

/** All files of the page, read once: a later build cannot change a running dashboard */
function readPages(dir: string) {
  const files = new Map<string, Buffer>();
  if (!existsSync(dir)) return files;
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const path = join(f.parentPath, f.name);
    if (f.isFile()) files.set('/' + relative(dir, path).split(sep).join('/'), readFileSync(path));
  }
  return files;
}

export function localServer({
  store,
  api,
  pages,
  now = () => new Date(),
  auto = new Auto(store, api, now),
  news = new News(store, now),
  cpi = new Cpi(store, now),
  cpiEuro = new Cpi(store, now, undefined, 'AT'),
  cycle = new Cycle(store, now),
  markets = new Markets(store, api, auto, now),
  iphone = new Iphone(store, { now }),
  login = new Login(),
  pack,
}: Options) {
  const files = readPages(pages);
  const version =
    files
      .get('/index.html')
      ?.toString()
      .match(/name="version" content="([^"]*)"/)?.[1] ?? '';
  const all = () => compose(store, api, now(), auto.status());
  const page = (more: Partial<Page>) => JSON.stringify({ version, ...more, ...all() });
  const safety = () => ({ backup: backupStatus(store, now()), login: login.status() });
  // Test signals are added here and nowhere else, so that no other copy of the page can contain them
  const ownPage = () => {
    const x = all();
    const more = { ...safety(), iphone: iphone.status(), share: choices(store) };
    return JSON.stringify({ version, ...more, ...x, signals: signalsPage(store, x.data, now()) });
  };
  iphone.offer({
    files,
    page: () => JSON.stringify({ version, phone: true, ...forPhone(all()) }),
    picture: (t, name) => readFile(store.picture(t, name)),
  });

  noteGems(store, now(), 'new figures');

  /** Answers a request that changes something. Returns the messages for the page. */
  async function act(path: string, body: any): Promise<string[]> {
    if (path === '/api/load') {
      const messages = await loadAndNote(store, api, now(), false);
      auto.look();
      return messages;
    }
    if (path === '/api/notices') {
      if (body?.test === true) auto.test();
      else if (body?.read === true) store.changeNotices((f) => f.items.forEach((x) => (x.read = true)));
      else if (goodSettings(body?.set)) store.changeNotices((f) => Object.assign(f, body.set));
      else return ['Not saved.'];
      return ['Saved.'];
    }
    if (path === '/api/auto') {
      if (body?.holiday !== undefined || body?.open !== undefined) return [actHoliday(store, now(), body)];
      const { on, first } = body ?? {};
      if (typeof on !== 'boolean' && !goodTime(first)) return ['Not saved.'];
      store.changeAuto((a) => {
        if (typeof on === 'boolean') a.on = on;
        if (goodTime(first)) a.first = first;
      });
      if (goodTime(first)) return [`Saved. The first try is now at ${first}, Cairo time.`];
      return [on ? 'Automatic loading is on.' : 'Automatic loading is off. The button still works.'];
    }
    if (path === '/api/key' && pack) {
      const messages = await saveKey(store, api, body);
      auto.look();
      return messages;
    }
    if (path === '/api/gems') return [await actGems(store, api, now(), body)];
    if (path === '/api/markets') return markets.load();
    if (path === '/api/splits') return checkSplits(store, api, now());
    if (path === '/api/decide')
      return [decide(store, String(body.t), String(body.date), body.split === true) ? 'Saved.' : 'Nothing to decide.'];
    const list: unknown = body.tickers;
    if (!Array.isArray(list) || list.length > 300 || !list.every((t) => typeof t === 'string' && TICKER.test(t)))
      return ['The watchlist was not saved.'];
    const old = store.watchlist();
    const known = store.symbols();
    const unknown = list.filter((t) => !old.includes(t) && Object.keys(known).length && !Object.hasOwn(known, t));
    if (unknown.length) return [`${unknown.join(', ')}: EODHD has no such company on the Egyptian exchange.`];
    store.saveWatchlist([...new Set(list as string[])]);
    const added = list.filter((t) => !old.includes(t));
    if (!added.length) return ['Watchlist saved.'];
    const enough = api.left() >= loadNeeds(store, now());
    return [
      `${added.join(', ')} added. ${enough ? 'Load the prices next.' : 'Not enough requests are left today. The prices can be loaded tomorrow.'}`,
    ];
  }

  /** What the owner entered. Works also while prices are loading. */
  function keep(path: string, body: any): boolean {
    const { day, time } = cairo(now());
    if (path === '/api/settings') {
      const all = Object.entries(body?.changes ?? {});
      if (!all.length || !all.every(([k, x]) => Object.hasOwn(SETTINGS, k) && kind(x) === SETTINGS[k])) return false;
      store.changeSettings(body.changes, day, body.replace === true ? time.replace(':', '') : '');
      return true;
    }
    const { t, id, answer } = body ?? {};
    if (typeof t === 'string' && typeof id === 'string' && id.startsWith('rating-')) {
      const found = store.analysts();
      const r = Object.hasOwn(found, t) ? found[t]!.ratings.find((x) => ratingId(x) === id) : undefined;
      if (!r || ratingProblem(r, day) || ratingSeal(r) !== body.seal) return false;
      if (!['correct', 'wrong', 'unsure'].includes(answer)) return false;
      store.saveCheck(t, id, { answer, seal: body.seal, at: day }, day);
      return true;
    }
    if (typeof t === 'string' && typeof id === 'string' && id.startsWith('gem-')) {
      const list = store.gems()?.companies ?? {};
      const c = Object.hasOwn(list, t) ? list[t]! : undefined;
      const p = c?.parts?.find((x) => gemId(x) === id);
      if (!c || !p || partProblem(c, p) || gemSeal(c, p) !== body.seal) return false;
      if (!['correct', 'wrong', 'unsure'].includes(answer)) return false;
      store.saveCheck(t, id, { answer, seal: body.seal, at: day }, day);
      noteGems(store, now(), 'your check');
      return true;
    }
    const all = store.figures();
    const file = typeof t === 'string' && Object.hasOwn(all, t) ? all[t] : undefined;
    const figure = file?.figures.find((f) => figureId(f) === id);
    // The figure must still be the one the owner saw
    if (!file || !figure || unusable(file, figure) || seal(file, figure) !== body.seal) return false;
    if (!['correct', 'wrong', 'unsure'].includes(answer)) return false;
    store.saveCheck(t, id, { answer, seal: body.seal, at: day }, day);
    return true;
  }

  /** The file for another person: first its contents, then exactly the same is saved in the private folder */
  function share(body: any) {
    const list: unknown = body?.tickers;
    const file = Array.isArray(list) && list.length <= 100 && makeFile(store, list.map(String), cairo(now()).day);
    if (!file) return { messages: ['Please choose at least one company that is ready.'] };
    const text = fileText(file);
    if (body.save !== true) {
      const names = store.symbols();
      const companies = Object.entries(file.companies).map(([t, c]) => view(t, names[t] ?? t, c));
      return { messages: [], preview: { text, checksum: file.checksum, companies } };
    }
    // Only what the owner has just seen
    if (body.checksum !== file.checksum)
      return { messages: ['Not saved: the figures have changed since you looked. Please show the contents again.'] };
    return { messages: [], saved: store.saveShareFile(file.created, text) };
  }
  /** Puts a backup back, or only shows what is in it */
  async function restore(req: IncomingMessage): Promise<object> {
    const parts: Buffer[] = [];
    let size = 0;
    for await (const x of req) {
      if ((size += x.length) > BACKUP_MAX) return { messages: ['This file is too large. Nothing was changed.'] };
      parts.push(x as Buffer);
    }
    try {
      const found = await unpack(Buffer.concat(parts), decodeURIComponent(String(req.headers['x-egx-password'] ?? '')));
      const shown = contents(found, store);
      if (req.headers['x-egx-step'] !== 'restore') return { messages: [], contents: shown };
      if (auto.busy) return { messages: ['Still working on the last step. Please try again in a moment.'] };
      const at = now();
      const { changed, kept } = store.restoreFiles(found.files, at);
      store.noteBackup({ last: found.made, restored: at.toISOString() });
      return { messages: [], restored: { changed, kept } };
    } catch (e) {
      const text = e instanceof BackupError ? e.message : 'This backup could not be read or written.';
      return { messages: [`${text} Nothing was changed.`] };
    }
  }
  function received(body: any, day: string): string[] {
    if (typeof body?.remove !== 'string') return takeFile(store, body?.text, day);
    const all = store.shared();
    if (!Object.hasOwn(all, body.remove)) return ['Not saved.'];
    delete all[body.remove];
    store.saveShared(all, day);
    return [`The figures of ${body.remove} are removed. Your own entries stay.`];
  }

  async function answer(req: IncomingMessage, res: ServerResponse) {
    const port = (server.address() as { port: number }).port;
    const send = (code: number, body: string | Buffer, type = 'application/json', more = {}) => {
      res.writeHead(code, {
        ...{ 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
        'x-frame-options': 'DENY',
        ...more,
      });
      res.end(body);
    };
    const hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
    // Other websites in the same browser must neither read nor change anything
    if (!hosts.includes(req.headers.host ?? '')) return send(403, '{}');
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (path === '/api/page' && req.method === 'GET')
      return send(
        200,
        pack ? page({ ...safety(), pack: { ...pack(), folder: store.dir, names: store.symbols() } }) : ownPage(),
      );
    if (
      [
        '/api/load',
        '/api/splits',
        '/api/decide',
        '/api/watchlist',
        '/api/settings',
        '/api/check',
        '/api/auto',
        '/api/notices',
        '/api/news',
        '/api/cpi',
        '/api/cycle',
        '/api/worth',
        '/api/whatif',
        '/api/iphone',
        '/api/gems',
        '/api/markets',
        '/api/backup',
        '/api/restore',
        '/api/login',
        ...(pack ? ['/api/key', '/api/shared', '/api/growth'] : ['/api/share', '/api/signals']),
      ].includes(path)
    ) {
      const own = hosts.some((h) => req.headers.origin === 'http://' + h);
      const type = path === '/api/restore' ? 'application/x-egx-backup' : 'application/json';
      if (req.method !== 'POST' || !own || req.headers['content-type'] !== type) return send(403, '{}');
      // A page that was still open when a newer version was started
      const other = req.headers['x-egx-version'];
      if (other !== undefined && other !== version)
        return send(409, JSON.stringify({ messages: ['EGX Desk was updated. Please reload this page.'] }));
      // A page that was open while a backup was put back still has the old entries
      const data = req.headers['x-egx-data'];
      if (data !== undefined && data !== (store.backupNote().restored ?? ''))
        return send(409, JSON.stringify({ messages: ['A backup was put back. Please reload this page.'] }));
      if (path === '/api/restore') return send(200, JSON.stringify(await restore(req)));
      let text = '';
      // A letter must not be cut in two between two parts
      req.setEncoding('utf8');
      for await (const part of req)
        if ((text += part).length > (path === '/api/shared' ? 3 * MAX : 1e5)) return send(413, '{}');
      if (path === '/api/settings' || path === '/api/check') {
        const ok = keep(path, JSON.parse(text || '{}'));
        return send(ok ? 200 : 400, JSON.stringify({ messages: [ok ? 'Saved.' : 'Not saved.'] }));
      }
      if (path === '/api/login')
        return send(200, JSON.stringify({ messages: [login.set(JSON.parse(text || '{}').on === true)] }));
      if (path === '/api/backup') {
        const body = JSON.parse(text || '{}');
        if (body.saved === true) {
          store.noteBackup({ last: now().toISOString() });
          return send(200, JSON.stringify({ messages: ['Saved.'] }));
        }
        try {
          const x = await makeBackup(store, body.password, now());
          const more = { 'x-egx-name': x.name, 'x-egx-checksum': x.checksum, 'x-egx-files': x.count };
          return send(200, x.file, 'application/x-egx-backup', more);
        } catch (e) {
          if (!(e instanceof BackupError)) throw e;
          return send(200, JSON.stringify({ messages: [e.message] }));
        }
      }
      if (path === '/api/share') return send(200, JSON.stringify(share(JSON.parse(text || '{}'))));
      if (path === '/api/shared' || path === '/api/growth') {
        const body = JSON.parse(text || '{}');
        const { day } = cairo(now());
        return send(
          200,
          JSON.stringify({ messages: path === '/api/growth' ? [saveGrowth(store, body, day)] : received(body, day) }),
        );
      }
      // Reading feeds takes a while and must not keep the prices waiting
      if (path === '/api/news')
        return send(200, JSON.stringify({ messages: [await news.act(JSON.parse(text || '{}'))] }));
      if (path === '/api/cpi') {
        const body = JSON.parse(text || '{}');
        return send(200, JSON.stringify({ messages: [await (body?.land === 'AT' ? cpiEuro : cpi).act(body)] }));
      }
      if (path === '/api/cycle') return send(200, JSON.stringify({ messages: [cycle.act(JSON.parse(text || '{}'))] }));
      if (path === '/api/worth')
        return send(200, JSON.stringify({ messages: [actWorth(store, now(), JSON.parse(text || '{}'))] }));
      if (path === '/api/whatif') {
        const messages = [actWhatIf(store, now(), JSON.parse(text || '{}'))];
        // An event confirmed on its third day has its signal at once
        checkSignals(store, () => all().data.STOCKS);
        return send(200, JSON.stringify({ messages }));
      }
      if (path === '/api/signals')
        return send(200, JSON.stringify({ messages: [actSignals(store, now(), JSON.parse(text || '{}'))] }));
      if (path === '/api/iphone')
        return send(200, JSON.stringify({ messages: [await iphone.act(JSON.parse(text || '{}'))] }));
      if (auto.busy)
        return send(
          200,
          JSON.stringify({ messages: ['Still working on the last step. Please try again in a moment.'] }),
        );
      auto.busy = true;
      try {
        return send(200, JSON.stringify({ messages: await act(path, JSON.parse(text || '{}')) }));
      } finally {
        auto.busy = false;
      }
    }
    if (req.method !== 'GET') return send(405, '{}');
    // For AirDrop to the iPhone. The file contains no secret.
    if (path === '/api/EGX-Desk.cer')
      try {
        return send(200, store.certificateForPhone(), 'application/x-x509-ca-cert');
      } catch {
        return send(404, '{}');
      }
    const picture = path.match(/^\/api\/picture\/([A-Z0-9]{2,8})\/([\w-]+\.png)$/);
    if (picture)
      try {
        return send(200, await readFile(store.picture(picture[1]!, picture[2]!)), 'image/png');
      } catch {
        return send(404, '{}');
      }
    const file = path === '/' ? '/index.html' : path;
    const content = files.get(file);
    if (content && file.endsWith('.webm')) {
      const { code, body, more } = partOf(req.headers.range, content);
      return send(code, body, TYPES['.webm'], more);
    }
    return content ? send(200, content, TYPES[extname(file)] ?? 'application/octet-stream') : send(404, '{}');
  }

  const server = createServer((req, res) => {
    answer(req, res).catch((e) => {
      const message = e instanceof Error && e.message.startsWith('The file ') ? e.message : 'Internal error.';
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ messages: [message] }));
    });
  });
  return server;
}
