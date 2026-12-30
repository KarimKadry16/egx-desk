// "Gold, silver, oil" for the browser tests: invented prices, an invented bank file and an invented Brent table.
// Automatic loading is switched off, so that the test presses the button.
import { fileURLToPath } from 'node:url';
import { Auto } from '../../local/auto.ts';
import { Markets } from '../../local/markets.ts';
import { localServer } from '../../local/server.ts';
import type { Row } from '../../src/calc/prices.ts';
import { bars, brentFile, euroFile, world, worldPrices } from './world.ts';

const w = world(['XAAA', 'XBBB'], '2027-01-05T09:00:00Z');
const rows = (base: number) =>
  bars('2027-01-04', 80, base).map((b): Row => [b.date, b.open, b.high, b.low, b.close, b.volume]);
for (const [t, base] of [['XAAA', 50] as const, ['XBBB', 80] as const, ['EGX30', 9000] as const])
  w.store.savePrices(t, { loaded: '', rows: rows(base) });
w.store.changeAuto((a) => (a.on = false));
w.answers.set('eod/XAUUSD.FOREX', { body: worldPrices('2027-01-04', 1500) });
w.answers.set('eod/USDEGP.FOREX', { body: worldPrices('2027-01-04', 40) });
w.answers.set('eod/XAGUSD.FOREX', { status: 403 });
w.answers.set('eod/XBRUSD.FOREX', { status: 404 });
const now = () => w.clock.now;
const auto = new Auto(w.store, w.api, now, async () => true);
const markets = new Markets(
  w.store,
  w.api,
  auto,
  now,
  async (url) => new Response(url.includes('ecb') ? euroFile('2027-01-04') : brentFile('2026-12-28')),
);
await markets.free();
const pages = fileURLToPath(new URL('../../dist-test', import.meta.url));
localServer({ store: w.store, api: w.api, pages, now, auto, markets }).listen(+process.argv[2]!, '127.0.0.1');
