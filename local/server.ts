// Serves the page and the owner's data on this computer only
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { compose } from './compose.ts';
import type { Eodhd } from './eodhd.ts';
import { checkSplits, decide, loadPrices } from './load.ts';
import { TICKER, type Store } from './store.ts';

const TYPES: Record<string, string> = {
  ...{ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' },
  ...{ '.svg': 'image/svg+xml', '.woff2': 'font/woff2' },
};
type Options = { store: Store; api: Eodhd; pages: string; now?: () => Date };

export function localServer({ store, api, pages, now = () => new Date() }: Options) {
  let busy = false;

  /** Answers a request that changes something. Returns the messages for the page. */
  async function act(path: string, body: any): Promise<string[]> {
    if (path === '/api/load') return loadPrices(store, api, now());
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
    return added.length ? [`${added.join(', ')} added. Load the prices next.`] : ['Watchlist saved.'];
  }

  async function answer(req: IncomingMessage, res: ServerResponse) {
    const port = (server.address() as { port: number }).port;
    const send = (code: number, body: string | Buffer, type = 'application/json') => {
      res.writeHead(code, {
        ...{ 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
        'x-frame-options': 'DENY',
      });
      res.end(body);
    };
    const hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
    // Other websites in the same browser must neither read nor change anything
    if (!hosts.includes(req.headers.host ?? '')) return send(403, '{}');
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (path === '/api/page' && req.method === 'GET') return send(200, JSON.stringify(compose(store, api, now())));
    if (['/api/load', '/api/splits', '/api/decide', '/api/watchlist'].includes(path)) {
      const own = hosts.some((h) => req.headers.origin === 'http://' + h);
      if (req.method !== 'POST' || !own || req.headers['content-type'] !== 'application/json') return send(403, '{}');
      let text = '';
      for await (const part of req) if ((text += part).length > 1e5) return send(413, '{}');
      if (busy) return send(200, JSON.stringify({ messages: ['Still working on the last step.'] }));
      busy = true;
      try {
        return send(200, JSON.stringify({ messages: await act(path, JSON.parse(text || '{}')) }));
      } finally {
        busy = false;
      }
    }
    if (req.method !== 'GET') return send(405, '{}');
    const file = normalize(join(pages, path === '/' ? 'index.html' : decodeURIComponent(path)));
    if (!file.startsWith(normalize(pages) + sep)) return send(404, '{}');
    try {
      return send(200, await readFile(file), TYPES[extname(file)] ?? 'application/octet-stream');
    } catch {
      return send(404, '{}');
    }
  }

  const server = createServer((req, res) => {
    answer(req, res).catch((e) => {
      const message = e instanceof Error && e.message.startsWith('The file private') ? e.message : 'Internal error.';
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ messages: [message] }));
    });
  });
  return server;
}
