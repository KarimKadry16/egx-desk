// Start of the copy for another person on Windows. The page is already built, and everything this person enters is kept
// outside the program folder, so that a new version cannot delete it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './run.ts';
import { Store } from './store.ts';
import { Update } from './update.ts';

const base = process.env.LOCALAPPDATA;
if (!base) {
  console.log('EGX Desk did not find the folder for your data. Please ask the person who gave you EGX Desk.');
  process.exit(1);
}
const dir = join(base, 'EGX Desk');
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  version: string;
};
const update = new Update(version);
update.start();
console.log(`EGX Desk ${version}`);
run({
  store: new Store(dir, join(dir, 'key.env'), true),
  pages: fileURLToPath(new URL('../page', import.meta.url)),
  // Another port only for the tests
  port: Number(process.env.EGX_DESK_PORT) || undefined,
  pack: () => ({ version, newer: update.newer }),
});
