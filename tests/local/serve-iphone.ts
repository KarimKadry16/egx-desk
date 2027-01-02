// "iPhone at home" for the browser tests: invented companies, an invented router, only this computer
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Iphone } from '../../local/iphone.ts';
import { localServer } from '../../local/server.ts';
import { readEuro } from '../../local/markets.ts';
import { bars, euroFile, gem, invented, world, worldPrices } from './world.ts';

const port = +process.argv[2]!;
const w = world(['XAAA', 'XBBB']);
const rows = (base: number) =>
  bars('2026-12-27', 240, base).map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume]) as never;
w.store.savePrices('XAAA', { loaded: '2026-12-27T14:00:00Z', rows: rows(50) });
w.store.savePrices('XBBB', { loaded: '2026-12-27T14:00:00Z', rows: rows(80) });
w.setFigures({ XAAA: invented() });
w.setGems({ XGAA: gem(), XGBB: gem({ name: 'Blue Bricks', kind: 'developer' }, { 2025: { loans: [900] } }) });
// The smallest possible picture
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
for (const t of ['XGAA', 'XGBB']) {
  const file = w.store.picture(t, 'a.png');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(PNG, 'base64'));
}
w.store.changeCpi((f) => (f.months = { '2025-01': 100, '2026-10': 112, '2026-11': 113 }));
w.store.changeCpi(
  (f) => Object.assign(f, { months: { '2025-02': 100, '2026-11': 103 }, approved: '2026-12-27' }),
  'AT',
);
w.store.changeSettings(
  {
    trades: {
      XAAA: { buy: [{ d: '2025-01-15', n: 12500, p: 40 }], div: [{ d: '2026-05-17', a: 25000 }] },
      XBBB: { buy: [{ d: '2026-10-08', n: 300, p: 95.5 }], div: [] },
    },
    // Must never arrive on the iPhone
    dealer: { 'bar-g24-77.75': { p: 2345.67, d: '2026-12-20', source: 'NEVER-ON-DEALER' } },
    metals: [{ kind: 'bar', what: 'g24', n: 1, g: 77.75, cur: 'EUR', d: '2025-02-03', paid: 3456.78 }],
    reserve: { cash: 98765.4, spend: 4321.5, months: 6, sector: 40 },
    diary: { XAAA: [{ d: '2026-10-08', why: 'NEVER-ON-THE-IPHONE', sell: '' }] },
  },
  '2026-12-27',
);
for (const [id, base] of [
  ['gold', 1500] as const,
  ['silver', 15] as const,
  ['brent', 45] as const,
  ['pound', 40] as const,
])
  w.store.changeMarket(id, (f) => (f.rows = worldPrices('2026-12-25', base).map((x) => [x.date, x.close])));
w.store.changeMarket('euro', (f) => (f.rows = readEuro(euroFile('2026-12-24'))));
const now = () => w.clock.now;
const iphone = new Iphone(w.store, {
  ...{ now, port: port + 2, possible: true },
  network: async () => ({ router: '02:00:00:00:00:01', address: '127.0.0.1', bits: 8, name: 'my-mac' }),
});
const pages = fileURLToPath(new URL('../../dist-test', import.meta.url));
localServer({ store: w.store, api: w.api, pages, now, iphone }).listen(port, '127.0.0.1');
iphone.start();
