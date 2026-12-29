// Starts EGX Desk with the owner's own data: npm start
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { run } from './run.ts';
import { Store } from './store.ts';

const at = (path: string) => fileURLToPath(new URL('../' + path, import.meta.url));

const store = new Store(at('private'), at('.env'));
await build({ root: at('.'), mode: 'own', logLevel: 'error' });
run({ store, pages: at('dist-local') });
