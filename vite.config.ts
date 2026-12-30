import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// Written into the page, so that the live test knows which version is online
process.env.VITE_VERSION ||= 'local';

const project = (name: string) => ({
  extends: true as const,
  test: { name, include: [`tests/${name}/**/*.test.ts`] },
});

/** Local mode ("npm start"): the same page with the owner's data and the TradingView charts */
const OWN: [string, string][] = [
  ['./src/main.ts', './src/local.ts'],
  [
    '<p class="demo">Demo data: everything here is invented</p>',
    '<p class="demo own">Private: real data, only on this computer</p>',
  ],
  ['EGX Desk (Demo data)', 'EGX Desk (private)'],
  ['Demo of a stock market dashboard. All companies and figures are invented.', 'Private stock market dashboard.'],
  // Name and picture for the Home Screen of an iPhone
  [
    '<link rel="icon"',
    '<meta name="apple-mobile-web-app-title" content="EGX Desk" /><meta name="apple-mobile-web-app-capable" content="yes" /><link rel="apple-touch-icon" href="/icon.png" /><link rel="icon"',
  ],
  [
    "default-src 'self';",
    "default-src 'self'; script-src 'self' https://s3.tradingview.com; frame-src https://*.tradingview.com https://*.tradingview-widget.com;",
  ],
];
/** Changes with every change of the program, so that page and program can compare it */
function programVersion() {
  const root = fileURLToPath(new URL('.', import.meta.url));
  const hash = createHash('sha256').update(readFileSync(join(root, 'index.html')));
  for (const folder of ['local', 'src']) {
    const files = readdirSync(join(root, folder), { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
    for (const path of files.map((f) => join(f.parentPath, f.name)).sort()) hash.update(readFileSync(path));
  }
  return hash.digest('hex').slice(0, 12);
}
const ownPage: Plugin = {
  name: 'own-page',
  transformIndexHtml: {
    order: 'pre',
    handler: (page) =>
      [...OWN, ['%VITE_VERSION%', programVersion()] as const].reduce((text, [a, b]) => {
        if (!text.includes(a)) throw new Error('index.html has changed, please adapt OWN in vite.config.ts: ' + a);
        return text.replace(a, b);
      }, page),
  },
};

/** Each copy gets only the list of its own videos and pictures, without checksums */
const ownRecordings = (copies: string[]): Plugin => ({
  name: 'own-recordings',
  enforce: 'pre',
  transform(text, id) {
    if (!id.replaceAll('\\', '/').endsWith('/src/media/list.json')) return;
    const all = Object.entries(JSON.parse(text) as Record<string, { seconds?: number; text?: string }>);
    const own = all.filter(([name]) => copies.includes(name.split('/')[0]!));
    return JSON.stringify(Object.fromEntries(own.map(([name, { seconds, text }]) => [name, { seconds, text }])));
  },
});

export default defineConfig(({ mode }) => ({
  base: './',
  // The file .env holds the owner's key. The page never needs it.
  envDir: false,
  resolve: { alias: { '@data': fileURLToPath(new URL('demo/data.json', import.meta.url)) } },
  plugins: mode === 'own' ? [ownPage, ownRecordings(['both', 'own'])] : [ownRecordings(['both', 'demo'])],
  ...(mode === 'own' ? { build: { outDir: 'dist-local' } } : {}),
  test: { projects: [project('unit'), project('data'), project('reference')] },
}));
