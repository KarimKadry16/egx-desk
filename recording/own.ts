// The private copy with invented companies, for the videos. Its numbers are those of the example in the Handbook:
// bought for EGP 1,000, worth EGP 1,250, a dividend of EGP 50, and prices that rose by 20%.
import { join } from 'node:path';
import { localServer } from '../local/server.ts';
import type { Row } from '../src/calc/prices.ts';
import { days, world } from '../tests/local/world.ts';

export const NOW = '2026-12-27T14:00:00Z';
export function ownSite(port: number) {
  const w = world(['XAAA', 'XBBB'], NOW);
  w.store.saveSymbols({ XAAA: 'Amber Mills', XBBB: 'Blue Quay' });
  const dates = days('2026-12-24', 120);
  for (const [t, last] of [['XAAA', 40] as const, ['XBBB', 12.5] as const]) {
    const rows = dates.map((d, i): Row => {
      const back = dates.length - 1 - i;
      const c = +(last * (1 - back / 1200 + Math.sin(back / 5) * 0.02)).toFixed(2);
      return [d, c, c, c, c, 1e6];
    });
    w.store.savePrices(t, { loaded: NOW, rows });
  }
  w.store.changeCpi((f) => (f.months = { '2025-06': 100, '2026-11': 120 }));
  const pages = join(import.meta.dirname, '..', 'dist-test');
  return localServer({ store: w.store, api: w.api, pages, now: () => w.clock.now }).listen(port, '127.0.0.1');
}
