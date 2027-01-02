// The private copies with invented companies, for the videos and pictures. Nothing here is real, also no headline.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ratingId, ratingSeal } from '../local/analysts.ts';
import { figureId, seal } from '../local/figures.ts';
import { Iphone } from '../local/iphone.ts';
import { Login } from '../local/login.ts';
import { localServer } from '../local/server.ts';
import type { CompanyFigures, FigureKey, GemCompany, GemPart } from '../local/types.ts';
import { addQuarters } from '../src/calc/cycle.ts';
import type { Row } from '../src/calc/prices.ts';
import type { SavedItem } from '../src/calc/what-if.ts';
import type { Analyst } from '../src/data/types.ts';
import { bars, days, figure, gem, index, weekdays, world } from '../tests/local/world.ts';

/** A Saturday: the prices of Thursday are the newest ones */
export const NOW = '2026-12-26T14:00:00Z';
/** A Friday: the day on which the prices of "Hidden gems" are loaded */
export const FRIDAY = '2027-01-01T09:00:00Z';
const LAST = '2026-12-24';
export type Kind =
  | 'portfolio'
  | 'sales'
  | 'worth'
  | 'full'
  | 'check'
  | 'split'
  | 'gems'
  | 'cycle'
  | 'signals'
  | 'metals'
  | 'late'
  | 'backup'
  | 'year'
  | 'iphone';

/** Per share in EGP; `shares` in million. Amber Mills and Blue Quay are the companies of the examples in the Handbook. */
type Company = { name: string; sector: string; price: number; eps: number; before: number; equity: number };
type More = { dps: number; cash: number; invest: number; debt: number; shares: number; rate: number; bank?: boolean };
const COMPANIES: Record<string, Company & More> = {
  XAAA: {
    ...{ name: 'Amber Mills', sector: 'Food', price: 40, eps: 8, before: 6.8, equity: 34, dps: 2.4 },
    ...{ cash: 9, invest: 3, debt: 8, shares: 100, rate: 12 },
  },
  XBBB: {
    ...{ name: 'Blue Quay', sector: 'Transport', price: 12.5, eps: 1.25, before: 1, equity: 6, dps: 0.5 },
    ...{ cash: 1.6, invest: 0.4, debt: 2.4, shares: 400, rate: 18 },
  },
  XCCC: {
    ...{ name: 'Copper Lane Bank', sector: 'Banks', price: 20, eps: 4, before: 3.5, equity: 18, dps: 1.6 },
    ...{ cash: 0, invest: 0, debt: 0, shares: 500, rate: 14, bank: true },
  },
  XDDD: {
    ...{ name: 'Delta Orchard', sector: 'Farming', price: 60, eps: 3, before: 2.5, equity: 20, dps: 0 },
    ...{ cash: 4, invest: 3, debt: 30, shares: 50, rate: 20 },
  },
};
/** A price index from June 2025 to November 2026 */
const months = (first: number, last: number) =>
  Object.fromEntries(
    Array.from({ length: 18 }, (_, i) => [
      `${2025 + Math.floor((i + 5) / 12)}-${String(((i + 5) % 12) + 1).padStart(2, '0')}`,
      first + ((last - first) * i) / 17,
    ]),
  );
const thousands = (perShare: number, shares: number) => Math.round(perShare * shares * 1000).toLocaleString('en-US');

/** Prices that end exactly at `last`. `jump`: the move of the last day in % */
function prices(last: number, end = LAST, jump = 0, count = 260): Row[] {
  const dates = days(end, count);
  return dates.map((d, i): Row => {
    const back = dates.length - 1 - i;
    const wave = Math.sin(back / 6) * 0.045 + Math.sin(back / 23) * 0.05;
    const c = +(back === 1 && jump ? last / (1 + jump / 100) : back ? last * (1 - back / 900 + wave) : last).toFixed(2);
    return [d, c, +(c * 1.008).toFixed(2), +(c * 0.992).toFixed(2), c, Math.round(4e7 / last)];
  });
}

const REPORT = { kind: 'statement' as const, url: 'https://example.com/report.pdf', published: '2026-03-01' };
/** `parts`: what a later split makes out of one share of this report */
function report(t: string, day = '2025-12-31', year = 'Year 2025', parts = 1): CompanyFigures {
  const now = COMPANIES[t]!;
  const x = {
    ...{ ...now, shares: now.shares / parts, eps: now.eps * parts, before: now.before * parts },
    ...{ equity: now.equity * parts, dps: now.dps * parts, cash: now.cash * parts },
    ...{ invest: now.invest * parts, debt: now.debt * parts },
  };
  const list: [FigureKey, number][] = [
    ['profit', x.eps],
    ['equity', x.equity],
    ...(x.bank
      ? []
      : ([
          ['cash', x.cash],
          ['invest', x.invest],
          ['debt', x.debt],
          ['interest', 0.1],
        ] as [FigureKey, number][])),
  ];
  const base = { unit: 1000, day, period: year };
  return {
    ...(x.bank ? { bank: true } : {}),
    reports: {
      year: { ...REPORT, title: 'Invented report 2025' },
      meeting: { ...REPORT, title: 'Invented meeting 2026', kind: 'decision' },
    },
    figures: [
      ...list.map(([key, v]) =>
        figure({ ...base, key, printed: thousands(v, x.shares), page: 12, picture: `${key}.png` }),
      ),
      figure({
        ...base,
        key: 'profitBefore',
        printed: thousands(x.before, x.shares),
        period: 'Year before',
        day: '2024-12-31',
      }),
      figure({ ...base, unit: 1, key: 'eps', printed: String(x.eps), page: 12, picture: 'eps.png' }),
      figure({
        ...base,
        key: 'shares',
        printed: thousands(1, x.shares),
        currency: undefined,
        page: 14,
        picture: 'shares.png',
      }),
      figure({ ...base, unit: 1, key: 'dps', printed: String(x.dps), day: '2026-05-17', report: 'meeting', page: 1 }),
    ],
  };
}

/** What stands on the invented page of the report, with the name of its picture */
export const PAGE: [picture: string, line: string, value: string][] = [
  ['', 'Revenue', '4,100,000'],
  ['profit.png', 'Profit of the year', thousands(8, 100)],
  ['eps.png', 'Earnings per share, EGP', '8'],
  ['equity.png', 'Equity', thousands(34, 100)],
  ['cash.png', 'Cash from operations', thousands(9, 100)],
  ['invest.png', 'Investments', thousands(3, 100)],
  ['debt.png', 'Loans', thousands(8, 100)],
  ['shares.png', 'Number of shares', thousands(1, 100)],
];
/** The same for "Hidden gems": all figures of one page */
export const GEM_PAGE: [year: string, profit: string, loans: string][] = [
  ['2021', '100', '60 + 40'],
  ['2022', '150', '60 + 40'],
  ['2023', '200', '60 + 40'],
  ['2024', '250', '60 + 40'],
  ['2025', '300', '60 + 40'],
];

/** `pictures`: name to picture, drawn before the first recording */
export function ownSite(port: number, kind: Kind, pictures: Map<string, Buffer>) {
  const now = kind === 'gems' ? FRIDAY : NOW;
  const few = ['portfolio', 'sales', 'worth', 'metals'].includes(kind);
  // Exactly EGP 12.50 on the last day, for examples that can be calculated in the head
  const flat = ['portfolio', 'sales', 'worth'].includes(kind);
  const tickers = few || kind === 'split' ? ['XAAA', 'XBBB'] : Object.keys(COMPANIES);
  const w = world(tickers, now);
  w.store.saveSymbols(Object.fromEntries(Object.entries(COMPANIES).map(([t, x]) => [t, x.name])));
  const end = kind === 'late' ? '2026-12-21' : kind === 'gems' ? '2026-12-31' : LAST;
  for (const t of tickers) {
    const rows = prices(COMPANIES[t]!.price, end, t === 'XBBB' && !flat ? 6.1 : 0);
    if (kind === 'split' && t === 'XBBB')
      rows.forEach(
        (r, i) => r[0] < '2026-10-13' && (rows[i] = [r[0], r[1] * 5, r[2] * 5, r[3] * 5, r[4] * 5, r[5] / 5]),
      );
    w.store.savePrices(t, { loaded: now, rows });
    w.store.changeCompany(t, (c) => {
      c.checked = '2026-12-20';
      if (kind === 'split' && t === 'XBBB') c.events = [{ date: '2026-10-13', ratio: 5, status: 'ask' }];
    });
  }
  w.store.savePrices('EGX30', { loaded: now, rows: prices(1000, end) });
  w.store.changeCpi((f) => (f.months = months(100, 120)));
  if (!few) {
    const files = Object.fromEntries(tickers.map((t) => [t, report(t)]));
    if (kind === 'year') files.XAAA = changedYear();
    if (kind === 'split') files.XBBB = report('XBBB', undefined, undefined, 5);
    w.setFigures(files);
    for (const [t, file] of Object.entries(files)) {
      if (kind === 'check' && t === 'XAAA') continue;
      for (const f of file.figures)
        // One figure is not confirmed, to show how the page names it
        if (!(kind === 'cycle' && t === 'XBBB' && f.key === 'debt'))
          w.store.saveCheck(t, figureId(f), { answer: 'correct', seal: seal(file, f), at: '' }, '2026-12-24');
    }
    for (const [name, picture] of pictures) save(w.store.picture('XAAA', name), picture);
    w.setGrowth(
      Object.fromEntries(
        tickers.map((t) => [
          t,
          { rate: COMPANIES[t]!.rate, approved: '2026-12-20', reason: 'Invented reason.', risk: 'Invented risk.' },
        ]),
      ),
    );
    const source: [string, string] = ['Invented source', 'https://example.com/sector'];
    w.setProfiles(
      Object.fromEntries(tickers.map((t) => [t, { sector: COMPANIES[t]!.sector, source, confirmed: '2026-12-20' }])),
    );
    opinions(w);
  }
  if (!flat && kind !== 'gems') news(w);
  markets(w);
  const trades = {
    XAAA: { buy: [{ d: '2025-06-15', n: 50, p: 30 }], div: [{ d: '2026-05-17', a: 120 }] },
    XBBB: { buy: [{ d: '2025-06-15', n: 100, p: 10 }], div: [] as { d: string; a: number }[] },
  };
  if (kind === 'worth') {
    trades.XBBB.div.push({ d: '2026-12-20', a: 50 });
    w.store.changeSettings({ trades: { XBBB: trades.XBBB } }, '2026-12-24');
    w.store.saveIndexOlder([{ d: '2025-06-15', v: 750, source: 'Invented source', url: 'https://example.com/index' }]);
    const rate = { v: 20, source: 'Invented bank' };
    w.store.changeCycle((f) => f.rates.push({ ...rate, d: '2025-01-15' }, { ...rate, d: '2026-12-01' }));
  } else if (kind !== 'portfolio') w.store.changeSettings({ trades }, '2026-12-24');
  // Otherwise the first page would ask for one in every video
  w.store.noteBackup({ last: w.clock.now.toISOString() });
  if (kind === 'metals')
    w.store.changeCpi((f) => Object.assign(f, { months: months(100, 103), approved: '2026-12-20' }), 'AT');
  if (kind === 'gems') gems(w, pictures);
  // Invented growth: 3% for years, then 5%, then a little less. This is a slowdown.
  if (kind === 'cycle')
    w.store.changeCycle((f) => {
      const growth = [...Array<number>(14).fill(3), 5, 5, 4.4, 4.2];
      for (let i = 0; i < growth.length; i++)
        f.growth[addQuarters('2022-Q2', i)] = { v: growth[i]!, source: 'Invented office' };
    });
  // An event two weeks ago, with a reason for selling and a reserve. So every condition has an answer.
  if (kind === 'signals') {
    w.store.changeSettings(
      {
        diary: {
          XAAA: [{ d: '2026-10-04', why: 'People always need bread.', sell: 'The mill loses its largest customer.' }],
        },
        reserve: { cash: 60000, spend: 10000, months: 6, sector: 40 },
      },
      '2026-12-24',
    );
    const list = tickers.map((t): SavedItem => ({
      ...{ t, kind: 'share', dir: 'unclear', until: 0, sure: 'low', n: 4 },
    }));
    w.store.changeWhatIf((f) => f.saved.push({ e: 'oilUp', d: '2026-12-21', at: '2026-12-21', list }));
    writeFileSync(
      join(w.dir, 'local', 'signals-past.json'),
      JSON.stringify({
        lines: ['Invented result: “Check buying” was not better than simply holding. 6 cases, too few.'],
      }),
    );
  }
  let iphone: Iphone | undefined;
  if (kind === 'iphone') {
    iphone = new Iphone(w.store, {
      ...{ now: () => w.clock.now, port: port + 2, possible: true },
      network: async () => ({ router: '02:00:00:00:00:01', address: '127.0.0.1', bits: 8, name: 'my-mac' }),
    });
  }
  const pages = join(import.meta.dirname, '..', 'dist-test');
  const server = localServer({
    ...{ store: w.store, api: w.api, pages, now: () => w.clock.now },
    ...(iphone ? { iphone } : {}),
    // Never the real folder for programs that start at sign-in
    ...(kind === 'backup' ? { login: new Login(join(w.dir, 'start.txt'), 'invented') } : {}),
  });
  iphone?.start();
  server.on('close', () => iphone?.stop());
  return server.listen(port, '127.0.0.1');
}
type World = ReturnType<typeof world>;
function save(path: string, content: Buffer) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

/** Amber Mills moved the end of its year from March to September: the example of the Handbook */
function changedYear() {
  const x = report('XAAA', '2025-03-31', 'Year to 31 March 2025');
  for (const f of x.figures) {
    if (f.key === 'profitBefore') f.day = '2024-03-31';
    if (f.unit === 1000 && f.key !== 'shares' && f.key !== 'equity' && f.key !== 'debt')
      f.from = f.key === 'profitBefore' ? '2023-04-01' : '2024-04-01';
  }
  x.yearEnd = {
    last: '2025-03-31',
    short: { from: '2025-04-01', to: '2025-09-30' },
    next: { from: '2025-10-01', to: '2026-09-30' },
    source: ['Invented decision', 'https://example.com/decision'],
    published: '2025-03-11',
  };
  const part = { unit: 1000, newer: true, day: '2025-09-30', from: '2025-04-01', period: 'Six months to 30 Sep 2025' };
  x.figures.push(figure({ ...part, key: 'profit', printed: '430,000' }));
  return x;
}

function opinions(w: World) {
  const x = { currency: 'EGP', saw: 'original' as const, link: 'https://example.com/opinion' };
  const ratings: Analyst[] = [
    { ...x, house: 'Invented Research', rating: 'Buy', kind: 'Fair value', target: 52, date: '2026-11-30' },
    { ...x, house: 'Example Bank', rating: 'Hold', kind: 'Price target', target: 41, date: '2026-07-12' },
  ];
  w.setAnalysts({ XAAA: { searched: '2026-12-20', ratings } });
  for (const x of ratings)
    w.store.saveCheck('XAAA', ratingId(x), { answer: 'correct', seal: ratingSeal(x), at: '' }, '2026-12-24');
}

function news(w: World) {
  w.store.changeNotices((f) => {
    const x = { short: '', at: LAST };
    f.items = [
      { ...x, id: 'a', kind: 'move', t: 'XBBB', text: 'The closing price went up 6.1% on 24 Dec 2026.' },
      { ...x, id: 'b', kind: 'report', t: 'XDDD', text: 'The report for the third quarter should come soon.' },
    ];
    f.done = ['a', 'b'];
  });
  w.store.saveNewsNames({
    XAAA: ['Amber Mills'],
    XBBB: ['Blue Quay'],
    XCCC: ['Copper Lane Bank'],
    XDDD: ['Delta Orchard'],
  });
  const tried = '2026-12-26T13:30:00Z';
  const item = (id: string, at: string, title: string, about: string[], source: string) => ({
    ...{ id, at, title, about, lang: 'en' as const, market: !about.length },
    links: [{ source, url: 'https://example.com/' + id, title, about }],
  });
  w.store.changeNews((f) => {
    f.tried = tried;
    f.sources = Object.fromEntries(
      ['alborsa', 'amwal', 'hapi', 'enterprise'].map((s) => [
        s,
        { tried, ok: tried, from: '2026-12-01T00:00:00Z', left: 0 },
      ]),
    );
    f.items = [
      item('n1', '2026-12-26T10:00:00Z', 'Blue Quay opens a second port', ['XBBB'], 'enterprise'),
      item('n2', '2026-12-26T08:00:00Z', 'Amber Mills buys a new mill', ['XAAA'], 'alborsa'),
      item('n3', '2026-12-25T12:00:00Z', 'The exchange ends the week higher', [], 'hapi'),
      item('n4', '2026-12-23T09:00:00Z', 'Delta Orchard reports a larger harvest', ['XDDD'], 'enterprise'),
      item('n5', '2026-12-21T09:00:00Z', 'Copper Lane Bank opens ten branches', ['XCCC'], 'amwal'),
    ];
  });
}
/** Names of real newspapers must not stand beside invented headlines */
export const PAPERS: [real: string, invented: string][] = [
  ['Al Borsa', 'Example Paper'],
  ['Amwal Al Ghad', 'Example Weekly'],
  ['Hapi Journal', 'Example Journal'],
  ['Enterprise', 'Example Daily'],
];

/** The numbers of the example in the Handbook: 1 g of gold costs 50 euros, one euro is $1.25, one dollar is EGP 50 */
function markets(w: World) {
  const rows = (last: number, digits: number) => {
    const dates = weekdays('2026-12-25', 262);
    return dates.map((d, i): [string, number] => {
      const back = dates.length - 1 - i;
      return [d, +(last * (1 - back / 1500 + Math.sin(back / 11) * 0.03)).toFixed(digits)];
    });
  };
  const list = [['gold', 1943.97, 2] as const, ['silver', 38.88, 2] as const, ['brent', 60, 2] as const];
  for (const [id, last, digits] of [...list, ['pound', 50, 2] as const, ['euro', 1.25, 4] as const])
    w.store.changeMarket(id, (f) => {
      f.rows = rows(last, digits);
      f.tried = NOW.slice(0, 10);
    });
}

function gems(w: World, pictures: Map<string, Buffer>) {
  /** One page of the report with all figures of the company */
  const paged = (x: GemCompany): GemCompany => {
    const values = Object.entries(x.years).flatMap(([y, v]): GemPart['values'] => [
      [y, 'profit', [String(v.profit)]],
      [y, 'loans', (v.loans ?? []).map(String)],
    ]);
    return {
      ...x,
      parts: [{ ...{ id: 'p1', title: 'Five years at a glance', report: 'r', page: 8, picture: 'gem.png' }, values }],
    };
  };
  w.store.changeCpi((f) => (f.months = index(2020, 2026)));
  w.setGems(
    {
      XGAA: paged(gem()),
      XGBB: paged(gem({ name: 'Blue Bricks', business: 'Makes invented tiles.' })),
      XGCC: paged(gem({ name: 'Copper Bricks' }, { 2025: { loans: [900] } })),
      XGDD: paged(gem({ name: 'Delta Bricks', gap: 'The invented report of 2022 is missing.' }, { 2022: null })),
    },
    [{ name: 'Fig Bricks', why: 'An invented reason.' }],
  );
  for (const [t, price] of [
    ['XGAA', 20] as const,
    ['XGBB', 90] as const,
    ['XGCC', 20] as const,
    ['XGDD', 20] as const,
  ]) {
    w.answers.set(`eod/${t}.EGX`, { body: bars('2026-12-31', 80, price) });
    save(w.store.picture(t, 'gem.png'), pictures.get('gem.png')!);
  }
}
