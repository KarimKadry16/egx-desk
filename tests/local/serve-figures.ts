// Local mode with one invented company whose figures are ready to be checked
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localServer } from '../../local/server.ts';
import type { Row } from '../../src/calc/prices.ts';
import { bars, figure, invented, world } from './world.ts';

const w = world(['XAAA', 'XBBB']);
const SPLIT = '2026-07-08';
for (const [t, split] of [
  ['XAAA', SPLIT],
  ['XBBB', ''],
] as const) {
  const rows = bars('2026-12-24', 240, 50, 1e6, split).map((b): Row => [
    b.date,
    b.open,
    b.high,
    b.low,
    b.close,
    b.volume,
  ]);
  w.store.savePrices(t, { loaded: '', rows });
}
w.store.changeCompany('XAAA', (c) => {
  c.events = [{ date: SPLIT, ratio: 2, status: 'adjust' }];
});
const file = invented({ eps: { picture: 'eps.png', remark: 'Invented one-off gain.' }, dps: { report: 'news' } });
// Checked in the test after the others: calculated earnings and the last 12 months
const nine = { newer: true, day: '2026-09-30', from: '2026-01-01' };
file.figures.find((f) => f.key === 'profit')!.from = '2025-01-01';
file.figures.push(
  figure({ key: 'staff', printed: '500' }),
  figure({ ...nine, key: 'profit', printed: '4,200' }),
  figure({ ...nine, key: 'profitBefore', printed: '3,200', from: '2025-01-01', day: '2025-09-30' }),
);
file.last12 = { plus: ['profit', 'new-profit'], minus: ['new-profitBefore'] };
w.setFigures({ XAAA: file });
const picture = w.store.picture('XAAA', 'eps.png');
mkdirSync(dirname(picture), { recursive: true });
// The smallest possible picture
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
writeFileSync(picture, Buffer.from(PNG, 'base64'));
const pages = fileURLToPath(new URL('../../dist-test', import.meta.url));
localServer({ store: w.store, api: w.api, pages, now: () => w.clock.now }).listen(+process.argv[2]!, '127.0.0.1');
