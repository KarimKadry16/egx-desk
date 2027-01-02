// "What if?" for the browser tests: invented prices, a jump of the oil price yesterday, and prepared dates
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localServer } from '../../local/server.ts';
import { checkWhatIf } from '../../local/what-if.ts';
import type { Row } from '../../src/calc/prices.ts';
import { bars, world, worldPrices } from './world.ts';

const w = world(['XAAA', 'XBBB'], '2026-12-27T15:00:00Z');
const load = (last: string, count: number) => {
  for (const [t, base] of [['XAAA', 50] as const, ['XBBB', 80] as const, ['EGX30', 9000] as const])
    w.store.savePrices(t, {
      loaded: '',
      rows: bars(last, count, base).map((b): Row => [b.date, b.open, b.high, b.low, b.close, b.volume]),
    });
};
load('2026-12-27', 240);
w.store.changeMarket('gold', (f) => (f.rows = worldPrices('2026-12-25', 1500).map((x) => [x.date, x.close])));
w.store.changeMarket('brent', (f) => {
  f.rows = worldPrices('2026-12-25', 45).map((x) => [x.date, x.close]);
  f.rows.at(-1)![1] = 60;
});
writeFileSync(
  join(w.dir, 'local', 'what-if-proposed.json'),
  JSON.stringify({ meetings: [{ d: '2027-01-21', source: 'Invented office', url: 'https://example.com/dates' }] }),
);
const pages = fileURLToPath(new URL('../../dist-test', import.meta.url));
// The second part of the test happens five weeks later
const later = () => {
  if (!w.store.whatIf().confirmed) return w.clock.now;
  load('2027-02-01', 265);
  checkWhatIf(w.store);
  return new Date('2027-02-01T15:00:00Z');
};
localServer({ store: w.store, api: w.api, pages, now: later }).listen(+process.argv[2]!, '127.0.0.1');
