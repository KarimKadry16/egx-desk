// "Economic cycle" of a private copy for the browser tests: invented output, invented prepared figures
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localServer } from '../../local/server.ts';
import { addQuarters } from '../../src/calc/cycle.ts';
import { index, world } from './world.ts';

const w = world(['XAAA']);
w.store.changeCpi((f) => (f.months = index(2024, 2025)));
w.store.changeCycle((f) => {
  for (let i = 0; i < 28; i++) f.output[addQuarters('2019-Q1', i)] = 1000 * 1.01 ** i;
});
const source = 'Invented office';
const growth = [
  { q: '2026-Q1', v: 5.1, source, url: 'https://example.com/a' },
  { q: '2026-Q2', v: 5.3, source },
];
const rate = [{ d: '2026-09-10', v: 9, by: 0, source }];
writeFileSync(join(w.dir, 'local', 'cycle-proposed.json'), JSON.stringify({ growth, rate }));
const pages = fileURLToPath(new URL('../../dist-test', import.meta.url));
localServer({ store: w.store, api: w.api, pages, now: () => w.clock.now }).listen(+process.argv[2]!, '127.0.0.1');
