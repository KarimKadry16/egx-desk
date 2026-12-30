// "My gold and silver" for the browser tests: invented shares, prices and price indexes
import { fileURLToPath } from 'node:url';
import { Cpi } from '../../local/cpi.ts';
import { localServer } from '../../local/server.ts';
import type { Row } from '../../src/calc/prices.ts';
import { readEuro } from '../../local/markets.ts';
import { bars, euroFile, eurostat, world, worldPrices } from './world.ts';

const w = world(['XAAA', 'XBBB']);
const rows = bars('2026-12-24', 80, 50).map((b): Row => [b.date, b.open, b.high, b.low, b.close, b.volume]);
for (const t of ['XAAA', 'XBBB']) w.store.savePrices(t, { loaded: '', rows });
w.store.changeCpi((f) => (f.months = { '2025-01': 100, '2026-10': 112, '2026-11': 113 }));
const buy = (n: number) => ({ buy: [{ d: '2025-01-15', n, p: 40 }], div: [] });
w.store.changeSettings({ trades: { XAAA: buy(1000), XBBB: buy(500) } }, '2026-12-27');
for (const [id, base] of [['gold', 1500] as const, ['silver', 15] as const, ['pound', 40] as const])
  w.store.changeMarket(id, (f) => (f.rows = worldPrices('2026-12-25', base).map((x) => [x.date, x.close])));
w.store.changeMarket('euro', (f) => (f.rows = readEuro(euroFile('2026-12-24'))));
const now = () => w.clock.now;
const cpiEuro = new Cpi(w.store, now, async () => new Response(eurostat()), 'AT');
const pages = fileURLToPath(new URL('../../dist-test', import.meta.url));
localServer({ store: w.store, api: w.api, pages, now, cpiEuro }).listen(+process.argv[2]!, '127.0.0.1');
