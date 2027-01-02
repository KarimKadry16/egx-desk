// Runs EGX Desk on this computer: page, loading and opening the browser
import { spawn } from 'node:child_process';
import { Auto } from './auto.ts';
import { Cpi } from './cpi.ts';
import { Cycle } from './cycle.ts';
import { Eodhd } from './eodhd.ts';
import { Iphone } from './iphone.ts';
import { loginHere } from './login.ts';
import { Markets } from './markets.ts';
import { News } from './news.ts';
import { localServer } from './server.ts';
import { Risk } from './risk.ts';
import type { Store } from './store.ts';
import { compose } from './compose.ts';
import { checkSignals } from './signals.ts';
import { checkWhatIf } from './what-if.ts';
import type { Pack } from './types.ts';

// Always the same address, because the browser keeps holdings and settings per address
const PORT = 4180;

function open(address: string) {
  if (process.argv.includes('--no-open')) return;
  const [cmd, ...args] =
    process.platform === 'darwin'
      ? ['open', address]
      : process.platform === 'win32'
        ? ['cmd', '/c', 'start', '', address]
        : ['xdg-open', address];
  spawn(cmd!, args, { stdio: 'ignore', detached: true })
    .on('error', () => {})
    .unref();
}

type Options = { store: Store; pages: string; port?: number; pack?: () => Omit<Pack, 'folder' | 'names'> };
export function run({ store, pages, port = PORT, pack }: Options) {
  const address = `http://localhost:${port}/`;
  const api = new Eodhd(store);
  const auto = new Auto(store, api);
  const news = new News(store);
  const cpi = new Cpi(store);
  const cpiEuro = new Cpi(store, undefined, undefined, 'AT');
  const cycle = new Cycle(store);
  const markets = new Markets(store, api, auto);
  const iphone = new Iphone(store);
  const server = localServer({
    store,
    api,
    auto,
    news,
    cpi,
    cpiEuro,
    cycle,
    markets,
    iphone,
    login: loginHere(),
    pages,
    pack,
  });
  server.on('error', (e: NodeJS.ErrnoException) => {
    if (e.code !== 'EADDRINUSE') throw e;
    console.log(`EGX Desk is already running: ${address}`);
    open(address);
  });
  // 127.0.0.1: other devices cannot reach it. The iPhone has its own locked door, see iphone.ts
  server.listen(port, '127.0.0.1', () => {
    console.log(`\nEGX Desk is running: ${address}\nKeep this window open. Close it to stop.\n`);
    if (!store.key()) console.log(store.noKey('No EODHD key found in the file .env. Stored prices still work.') + '\n');
    open(address);
    // Only the program that really runs the page also loads, never a second one
    auto.start();
    news.start();
    cpi.start();
    cpiEuro.start();
    cycle.start();
    markets.start();
    iphone.start();
    new Risk(store).start();
    const check = () => {
      try {
        checkWhatIf(store);
        checkSignals(store, () => compose(store, api, new Date(), auto.status()).data.STOCKS);
      } catch {
        // A damaged file is shown on the page
      }
    };
    check();
    setInterval(check, 10 * 60e3);
  });
}
