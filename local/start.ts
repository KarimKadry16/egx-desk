// Starts EGX Desk with the owner's own data: npm start
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { Eodhd } from './eodhd.ts';
import { localServer } from './server.ts';
import { Store } from './store.ts';

// Always the same address, because the browser keeps holdings and settings per address
const PORT = 4180;
const address = `http://localhost:${PORT}/`;
const at = (path: string) => fileURLToPath(new URL('../' + path, import.meta.url));

function open() {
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

const store = new Store(at('private'), at('.env'));
await build({ root: at('.'), mode: 'own', logLevel: 'error' });
const server = localServer({ store, api: new Eodhd(store), pages: at('dist-local') });
server.on('error', (e: NodeJS.ErrnoException) => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.log(`EGX Desk is already running: ${address}`);
  open();
});
// 127.0.0.1: other devices cannot reach it
server.listen(PORT, '127.0.0.1', () => {
  console.log(`\nEGX Desk is running: ${address}\nKeep this window open. Close it to stop.\n`);
  if (!store.key()) console.log('No EODHD key found in the file .env. Stored prices still work.\n');
  open();
});
