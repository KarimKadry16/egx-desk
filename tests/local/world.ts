// An invented exchange for the tests of local mode: no real company, no real request
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Eodhd } from '../../local/eodhd.ts';
import { Store } from '../../local/store.ts';
import type {
  AnalystFile,
  CompanyFigures,
  Figure,
  FigureKey,
  GemCompany,
  GemPart,
  GemYear,
  GrowthFile,
  ProfileFile,
} from '../../local/types.ts';

export const KEY = 'invented.key.123';
type Answer = { status?: number; body?: unknown; fail?: boolean };

/** Trading days from Sunday to Thursday up to `last` */
export function days(last: string, count: number) {
  const out: string[] = [];
  for (let x = Date.parse(last + 'T00:00Z'); out.length < count; x -= 864e5)
    if (new Date(x).getUTCDay() < 5) out.unshift(new Date(x).toISOString().slice(0, 10));
  return out;
}
/** `count` days from Monday to Friday, the last one is `last` */
export function weekdays(last: string, count: number) {
  const out: string[] = [];
  for (let x = Date.parse(last + 'T00:00Z'); out.length < count; x -= 864e5)
    if (new Date(x).getUTCDay() % 6) out.unshift(new Date(x).toISOString().slice(0, 10));
  return out;
}
const wave = (day: string, base: number, n = 2) =>
  +(base + Math.sin(Date.parse(day) / 864e5 / 9) * base * 0.05).toFixed(n);
/** Invented world prices as EODHD sends them */
export const worldPrices = (last: string, base: number) =>
  weekdays(last < '2026-12-26' || new Date(last).getUTCDay() % 6 ? last : weekdays(last, 1)[0]!, 262).map((date) => ({
    ...{ date, close: wave(date, base) },
  }));
/** An invented file of the European Central Bank, newest day first */
export const euroFile = (last: string) =>
  `<gesmes:name>European Central Bank</gesmes:name><Cube>${weekdays(last, 60)
    .reverse()
    .map(
      (d) =>
        `<Cube time="${d}"><Cube currency="USD" rate="${wave(d, 1.5, 4)}"/><Cube currency="JPY" rate="99"/></Cube>`,
    )
    .join('')}</Cube>`;
/** An invented Brent table: `last` is the Monday of the last week */
export function brentFile(last: string, cells: Record<string, string> = {}) {
  const day = (x: string, i: number) => new Date(Date.parse(x + 'T00:00Z') + i * 864e5).toISOString().slice(0, 10);
  const name = (x: string) =>
    new Date(x).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }) + '-' + String(+x.slice(8)).padStart(2);
  const weeks = Array.from({ length: 60 }, (_, i) => day(last, (i - 59) * 7));
  return `<title>Europe Brent Spot Price FOB  (Dollars per Barrel)</title>
 <tr>
 <th>Mon&nbsp;</th>
 <th>Tue&nbsp;</th>
 <th>Wed&nbsp;</th>
 </tr>${weeks
   .map(
     (w) => `
 <tr>
 <td class='B6'>&nbsp;&nbsp;${w.slice(0, 4)} ${name(w)} to ${name(day(w, 4))}</td>
${[0, 1, 2, 3, 4].map((i) => ` <td class='B3'>${cells[day(w, i)] ?? wave(day(w, i), 45)}</td>`).join('\n')}
 </tr>`,
   )
   .join('')}
 </table>`;
}
/** Prices in small waves around `base`; `split`: from this day on half the price */
export function bars(last: string, count: number, base: number, volume = 1e6, split = '') {
  return days(last, count).map((date) => {
    const c = +(
      (base + Math.sin(Date.parse(date) / 864e5 / 4) * base * 0.03) /
      (split && date >= split ? 2 : 1)
    ).toFixed(2);
    return { date, open: c, high: +(c * 1.01).toFixed(2), low: +(c * 0.99).toFixed(2), close: c, volume };
  });
}

/** One figure of an invented report */
export const figure = (f: Partial<Figure> & Pick<Figure, 'key'>): Figure => ({
  ...{ printed: '1', unit: 1, currency: 'EGP', day: '2025-12-31', period: 'Year 2025', report: 'year', page: 4 },
  ...f,
});
/** An invented bank: 1,000 shares, profit 5,000, equity 20,000, dividend 2 */
export function invented(change: Partial<Record<FigureKey, Partial<Figure>>> = {}): CompanyFigures {
  const list: [FigureKey, string, Partial<Figure>?][] = [
    ['profit', '5,000'],
    ['profitBefore', '4,000', { period: 'Year 2024', day: '2024-12-31' }],
    ['eps', '5'],
    ['equity', '20,000'],
    ['shares', '1,000', { currency: undefined }],
    ['dps', '2', { day: '2026-04-19', report: 'meeting' }],
  ];
  const doc = { kind: 'statement' as const, url: 'https://example.com/report.pdf', published: '2026-03-01' };
  return {
    bank: true,
    reports: {
      year: { ...doc, title: 'Invented report 2025' },
      meeting: { ...doc, title: 'Invented meeting', kind: 'decision' },
      news: { ...doc, title: 'Invented newspaper', kind: 'press' },
    },
    figures: list.map(([key, printed, more]) => figure({ key, printed, ...more, ...change[key] })),
  };
}

const YEARS = ['2021', '2022', '2023', '2024', '2025'];
/** An invented company for "Hidden gems" that meets every rule at a price of 20. Figures in EGP million. */
export function gem(more: Partial<GemCompany> = {}, change: Record<string, Partial<GemYear> | null> = {}): GemCompany {
  const equity = [400, 500, 700, 900, 1100];
  const years: Record<string, GemYear> = {};
  YEARS.forEach((year, i) => {
    const profit = 100 + 50 * i;
    if (change[year] === null) return;
    years[year] = {
      ...{ day: `${year}-12-31`, profit, before: profit * 1.25, equity: equity[i], loans: [60, 40] },
      ...{ cash: profit * 1.2, invest: [profit * 0.1], gains: [5], ...change[year] },
    };
  });
  return {
    ...{ name: 'Amber Bricks', sector: 'Bricks', business: 'Makes invented bricks.', unit: 1e6, currency: 'EGP' },
    reports: { r: { title: 'Invented report', url: 'https://example.com/report.pdf' } },
    ...{ years, audit: { ok: true, text: 'The auditor has no reservation.' } },
    shares: { number: 1e8, printed: 1e8, day: '2025-12-31' },
    parts: Object.entries(years).map(([y, v], i): GemPart => ({
      ...{ id: 'p' + y, title: `Invented page ${y}`, report: 'r', page: i + 3, picture: 'a.png' },
      values: [
        [y, 'profit', [String(v.profit)]],
        [y, 'loans', (v.loans ?? []).map(String)],
        ...(y === '2025' ? ([['', 'shares', ['100 000 000']]] as GemPart['values']) : []),
      ],
    })),
    ...more,
  };
}
/** An invented answer of Eurostat: December 2024 to November 2026, half a point more each month */
export function eurostat() {
  const months = Array.from(
    { length: 24 },
    (_, i) => `${2024 + Math.floor((i + 11) / 12)}-${String(((i + 11) % 12) + 1).padStart(2, '0')}`,
  );
  const values = months.map((_, i) => 90 + i / 2);
  const years = values.map((v, i) => [24 + i, +((v / (values[i - 12] ?? v) - 1) * 100).toFixed(1)] as const);
  const of = (...keys: string[]) => ({ category: { index: Object.fromEntries(keys.map((k, i) => [k, i])) } });
  return JSON.stringify({
    ...{ id: ['freq', 'unit', 'coicop18', 'geo', 'time'], size: [1, 2, 1, 1, 24] },
    value: { ...values, ...Object.fromEntries(years.slice(12)) },
    dimension: { freq: of('M'), unit: of('I25', 'RCH_A'), coicop18: of('TOTAL'), geo: of('AT'), time: of(...months) },
  });
}
/** A price index that rises by 1% each month */
export const index = (from = 2020, to = 2025) =>
  Object.fromEntries(
    Array.from({ length: (to - from + 1) * 12 }, (_, i) => [
      `${from + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`,
      100 * 1.01 ** i,
    ]),
  );

export function world(watch: string[], now = '2026-12-27T14:00:00Z') {
  const dir = mkdtempSync(join(tmpdir(), 'egx-'));
  const env = join(dir, '.env');
  writeFileSync(env, `EODHD_API_KEY=${KEY}\n`);
  const store = new Store(dir, env);
  if (watch.length) store.saveWatchlist(watch);
  const calls: string[] = [];
  const answers = new Map<string, Answer>();
  const clock = { now: new Date(now) };
  const fetch = async (address: string) => {
    const url = new URL(address);
    const path = url.pathname.replace('/api/', '');
    calls.push(path);
    const a = answers.get(path) ?? (path.startsWith('splits/') ? { body: [] } : { status: 404 });
    if (a.fail) throw new Error('failed: ' + address);
    return new Response(JSON.stringify(a.body ?? {}), { status: a.status ?? 200 });
  };
  const api = new Eodhd(store, fetch, () => clock.now);
  const names = { XAAA: 'Amber Mills', XBBB: 'Blue Quay', XCCC: 'Copper Lane', XDDD: 'Delta Orchard' };
  answers.set('exchange-symbol-list/EGX', { body: Object.entries(names).map(([Code, Name]) => ({ Code, Name })) });
  const setFigures = (x: Record<string, CompanyFigures>) =>
    writeFileSync(join(dir, 'local', 'figures.json'), JSON.stringify(x));
  const setGrowth = (x: Record<string, GrowthFile>) =>
    writeFileSync(join(dir, 'local', 'growth.json'), JSON.stringify(x));
  const setAnalysts = (x: Record<string, AnalystFile>) =>
    writeFileSync(join(dir, 'local', 'analysts.json'), JSON.stringify(x));
  const setProfiles = (x: Record<string, ProfileFile>) =>
    writeFileSync(join(dir, 'local', 'profiles.json'), JSON.stringify(x));
  const setGems = (companies: Record<string, GemCompany>, left: { name: string; why: string }[] = []) =>
    writeFileSync(join(dir, 'local', 'gems.json'), JSON.stringify({ read: '2026-12-29', companies, left }));
  return { dir, env, store, api, calls, answers, clock, setFigures, setGrowth, setAnalysts, setProfiles, setGems };
}
