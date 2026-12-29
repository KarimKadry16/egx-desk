// Local mode with one invented company whose figures are ready to be checked
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { figureId, seal } from '../../local/figures.ts';
import { Cpi } from '../../local/cpi.ts';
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
// A second company, already checked, with an approved growth rate and an old full year
const mill = invented();
mill.bank = false;
for (const f of mill.figures) f.day = f.key === 'profitBefore' ? '2023-12-31' : '2024-12-31';
mill.figures[0]!.from = '2024-01-01';
mill.figures.push(
  figure({ key: 'cash', printed: '3,000', day: '2024-12-31' }),
  figure({ key: 'invest', printed: '700', day: '2024-12-31' }),
  figure({ key: 'interest', printed: '500', day: '2024-12-31' }),
  figure({ ...nine, key: 'profit', printed: '34,200', from: '2025-01-01', day: '2025-09-30' }),
  figure({ ...nine, key: 'profitBefore', printed: '3,200', from: '2024-01-01', day: '2024-09-30' }),
);
mill.last12 = { plus: ['profit', 'new-profit'], minus: ['new-profitBefore'] };
w.setFigures({ XAAA: file, XBBB: mill });
for (const f of mill.figures)
  w.store.saveCheck('XBBB', figureId(f), { answer: 'correct', seal: seal(mill, f), at: '' }, '2026-12-27');
w.setAnalysts({
  XAAA: { searched: '2026-12-20', ratings: [] },
  XBBB: {
    searched: '2026-12-21',
    ratings: [
      {
        ...{ house: 'Invented Research', rating: 'Overweight', kind: 'Fair value', target: 44, currency: 'EGP' },
        ...{ date: '2026-01-15', link: 'https://example.com/article', saw: 'article', note: 'An invented note.' },
      },
      {
        ...{
          house: 'Invented Group',
          rating: 'Buy',
          date: '2026-01-10',
          link: 'https://t.me/invented',
          saw: 'original',
        },
      },
    ],
  },
});
w.setGrowth({
  XBBB: {
    ...{ rate: 5, approved: '2026-12-27', reason: 'Invented reason.', risk: 'Invented risk.' },
    budget: { text: 'An invented lower budget.', source: ['Invented Paper', 'https://example.com/budget'] },
  },
});
w.setProfiles({
  XBBB: {
    ...{ sector: 'Mills', source: ['Exchange page', 'https://example.com/sector'], confirmed: '2026-12-27' },
    audit: { text: 'An invented reservation.', source: ['Invented report, page 3', 'https://example.com/audit'] },
  },
});
w.store.changeNotices((f) => {
  const x = { kind: 'move' as const, t: 'XBBB', at: '2026-12-24' };
  f.items = [{ ...x, id: 'a', short: '', text: 'The closing price went up 6.1% on 24 Dec 2026.' }];
});
w.store.saveNewsNames({ XBBB: ['Blue Quay'] });
w.store.changeNews((f) => {
  const x = { lang: 'en' as const, at: '2026-12-24T10:00:00Z', market: false };
  const link = (n: string, title: string) => ({ source: 'alborsa', url: 'https://alborsaanews.com/' + n, title });
  f.tried = '2026-12-24T12:00:00Z';
  f.sources = {
    alborsa: { tried: f.tried, ok: f.tried, left: 0 },
    hapi: { tried: f.tried, error: 'Invented.', left: 0 },
  };
  f.items = [
    { ...x, id: 'a', title: 'Blue Quay opens a port', about: ['XBBB'], links: [link('a', 'Blue Quay opens a port')] },
    { ...x, id: 'c', title: 'Port fees rise', about: ['XBBB'], links: [link('c', 'Port fees rise')] },
    { ...x, id: 'b', title: 'EGX30 closes', about: [], market: true, links: [link('b', 'EGX30 closes')] },
  ];
});
// A price index that never comes from the internet
const observations = Array.from({ length: 30 }, (_, i) => {
  const n = 2024 * 12 + 4 + i;
  const month = `${Math.floor(n / 12)}-M${String((n % 12) + 1).padStart(2, '0')}`;
  return `<Obs TIME_PERIOD="${month}" OBS_VALUE="${100 + i}"/>`;
});
const cpi = new Cpi(
  w.store,
  () => w.clock.now,
  async () =>
    new Response(
      `<Series COUNTRY="EGY" INDEX_TYPE="CPI" COICOP_1999="_T" TYPE_OF_TRANSFORMATION="IX" FREQUENCY="M">${observations.join('')}</Series>`,
    ),
);
const picture = w.store.picture('XAAA', 'eps.png');
mkdirSync(dirname(picture), { recursive: true });
// The smallest possible picture
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
writeFileSync(picture, Buffer.from(PNG, 'base64'));
const pages = fileURLToPath(new URL('../../dist-test', import.meta.url));
localServer({ store: w.store, api: w.api, cpi, pages, now: () => w.clock.now }).listen(+process.argv[2]!, '127.0.0.1');
