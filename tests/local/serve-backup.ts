// Two computers for the backup: one with invented entries, and an empty one
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Login } from '../../local/login.ts';
import { localServer } from '../../local/server.ts';
import { bars, world } from './world.ts';

const [, , port, kind] = process.argv;
const w = world(kind === 'filled' ? ['XAAA', 'XBBB'] : []);
if (kind === 'filled') {
  for (const [t, base] of [
    ['XAAA', 50],
    ['XBBB', 80],
  ] as const)
    w.store.savePrices(t, {
      loaded: '',
      rows: bars('2026-12-27', 240, base).map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume]),
    });
  const trades = { XAAA: { buy: [{ d: '2026-03-02', n: 100, p: 40 }], div: [{ d: '2026-05-04', a: 90 }] } };
  w.store.changeSettings({ trades }, '2026-12-27');
}
// Never the real folder for programs that start at sign-in
const login = new Login(join(mkdtempSync(join(tmpdir(), 'egx-')), 'start.txt'), 'invented');
const pages = fileURLToPath(new URL('../../dist-test', import.meta.url));
localServer({ store: w.store, api: w.api, pages, login, now: () => w.clock.now }).listen(+port!, '127.0.0.1');
