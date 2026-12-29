// "Hidden gems" for the browser tests: invented companies, one for each group. The clock stands on a Friday.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { localServer } from '../../local/server.ts';
import type { Row } from '../../src/calc/prices.ts';
import { bars, gem, index, world } from './world.ts';

const w = world(['XAAA'], '2027-01-01T09:00:00Z');
const LAST = '2026-12-31';
const rows = (price: number) =>
  bars(LAST, 80, price).map((b): Row => [b.date, b.open, b.high, b.low, b.close, b.volume]);
w.store.savePrices('XAAA', { loaded: '', rows: rows(50) });
w.store.savePrices('EGX30', { loaded: '', rows: rows(9000) });
w.store.changeCpi((f) => (f.months = index(2020, 2026)));
w.setGems(
  {
    XGAA: gem(),
    XGBB: gem({ name: 'Blue Bricks' }),
    XGCC: gem({ name: 'Copper Bricks', kind: 'developer' }, { 2025: { loans: [900] } }),
    XGDD: gem({ name: 'Delta Bricks', gap: 'The invented report of 2022 is missing.' }, { 2022: null }),
    XGEE: gem(
      {
        ...{ name: 'Elm Holding', kind: 'holding', stopped: true, parts: [] },
        audit: { ok: false, text: 'An invented reservation.' },
      },
      { 2024: { profit: -5 } },
    ),
  },
  [{ name: 'Fig Bricks', why: 'An invented reason.' }],
);
w.answers.set('eod/XGAA.EGX', { body: bars(LAST, 80, 20) });
w.answers.set('eod/XGBB.EGX', { body: bars(LAST, 80, 90) });
w.answers.set('eod/XGCC.EGX', { body: bars(LAST, 80, 20) });
w.answers.set('eod/XGDD.EGX', { body: bars(LAST, 80, 20) });

/** An empty picture as large as a page of a report */
function png(width: number, height: number) {
  const table = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  const part = (name: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(name), data]);
    const out = Buffer.alloc(8);
    out.writeUInt32BE(data.length);
    let c = 0xffffffff;
    for (const x of body) c = table[(c ^ x) & 255]! ^ (c >>> 8);
    out.writeUInt32BE((c ^ 0xffffffff) >>> 0, 4);
    return Buffer.concat([out.subarray(0, 4), body, out.subarray(4)]);
  };
  const head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 0, 0, 0, 0]);
  head.writeUInt32BE(width);
  head.writeUInt32BE(height, 4);
  const lines = Buffer.alloc((width + 1) * height, 255);
  for (let y = 0; y < height; y++) lines[y * (width + 1)] = 0;
  const start = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([start, part('IHDR', head), part('IDAT', deflateSync(lines)), part('IEND', Buffer.alloc(0))]);
}
for (const t of ['XGAA', 'XGBB', 'XGCC', 'XGDD']) {
  const file = w.store.picture(t, 'a.png');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, png(1240, 1754));
}
const pages = fileURLToPath(new URL('../../dist-test', import.meta.url));
localServer({ store: w.store, api: w.api, pages, now: () => w.clock.now }).listen(+process.argv[2]!, '127.0.0.1');
