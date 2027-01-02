// Writes demo/data.json. Every company, price and news item here is invented.
// The random numbers are seeded, so each run gives exactly the same file.
import { writeFileSync } from 'node:fs';
import { EGYPT } from '../src/calc/cycle.ts';
import { technical } from '../src/calc/technical.ts';
import { follow, moves, outcome, usualOf } from '../src/calc/what-if.ts';
import { EVENTS, IDS } from '../src/calc/what-if-events.ts';

const iso = (x) => new Date(x + ' UTC').toISOString().slice(0, 10);
const round = (x, n = 2) => +x.toFixed(n);
const LINK = 'https://example.com/';
const src = (name) => [name + ' (invented source)', LINK];

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Prices use one decimal only, so they cannot match a real price by chance.
// 20 trading days, Sunday to Thursday
const DAYS = [];
for (let d = new Date('2026-11-29T00:00Z'); DAYS.length < 20; d.setUTCDate(d.getUTCDate() + 1)) {
  if (d.getUTCDay() < 5)
    DAYS.push(d.getUTCDate() + ' ' + d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }));
}
const LAST = DAYS.at(-1);

const STOCKS = {
  XBNK: {
    n: 'Blue Heron Bank',
    sec: 'Bank',
    p: 80,
    eps: 10,
    feps: 12,
    dps: 4,
    bv: 50,
    roe: 22,
    grow: 15,
    bank: 1,
    g: 0.2,
    basis:
      'Banks have no meaningful free cash flow, so the model values book equity (EGP 50 a share) plus the profit earned above the cost of that equity. Return on equity moves from 22% to a long-run 20%.',
    src: 'Operational',
    why: 'Paid from lending profit and fees. The payout takes 40% of earnings.',
    s: [
      ['10 Jan 25', 52],
      ['12 Aug 25', 61],
      ['15 Apr 26', 70],
    ],
    risk: 'Lower interest rates would narrow the lending margin.',
  },
  XCBL: {
    n: 'Copperline Cables',
    sec: 'Industry',
    p: 60,
    eps: 4,
    feps: 4.4,
    dps: 0.6,
    fcf: -0.8,
    ocf: 2.5,
    roe: 25,
    de: 1.2,
    grow: 5,
    b: 2.8,
    g: 0.15,
    basis:
      'Free cash flow is negative (EGP -0.80 a share) because of heavy investment. The model uses 70% of earnings per share as an assumed figure.',
    src: 'Operational, but not covered after investment',
    why: 'The dividend is small next to operating cash flow, but investment uses up all of that cash.',
    s: [
      ['20 Feb 25', 41],
      ['3 Sep 25', 48],
      ['11 May 26', 66],
    ],
    risk: 'High debt and negative free cash flow.',
  },
  XTEL: {
    n: 'Lantern Telecom',
    sec: 'Telecoms',
    p: 45,
    eps: 5,
    feps: 6,
    dps: 1,
    fcf: 2.5,
    ocf: 8,
    roe: 35,
    de: 0.9,
    grow: 50,
    b: 2.5,
    g: 0.2,
    basis: 'Uses free cash flow of EGP 2.50 a share, half of earnings per share.',
    src: 'Operational',
    why: 'Free cash flow covers the dividend two and a half times.',
    s: [
      ['5 Mar 25', 22],
      ['18 Nov 25', 30],
      ['7 Jul 26', 38],
    ],
    risk: 'Large investment needs. The last profit jump will not repeat every year.',
  },
  XSNK: {
    n: 'Amber Snacks',
    result: { now: 150e6, before: 180e6, period: 'January to September 2026' },
    sec: 'Food',
    p: 30,
    eps: 3.75,
    dps: 2.4,
    fcf: 4,
    roe: 30,
    de: 0.2,
    grow: 20,
    b: 3,
    g: 0.12,
    basis: 'Uses 80% of earnings per share, because free cash flow moves strongly from year to year.',
    src: 'Operational',
    why: 'Earnings and free cash flow both cover the dividend.',
    s: [
      ['14 Jan 25', 33],
      ['9 Oct 25', 28],
      ['2 Jun 26', 34],
    ],
    risk: 'Sugar and packaging prices can rise faster than selling prices.',
  },
  XFRT: {
    n: 'Green Delta Nutrients',
    sec: 'Fertilisers',
    p: 72,
    eps: 8,
    dps: 9,
    fcf: 12,
    roe: 38,
    de: 0,
    grow: 25,
    b: 6.8,
    g: 0.08,
    basis: 'Uses 85% of earnings per share. The unusually high free cash flow of the last year is not carried forward.',
    src: 'Mixed: operations plus cash release',
    why: 'The company paid out more than it earned. Cash left over from one strong year made up the difference.',
    s: [
      ['6 Feb 25', 55],
      ['21 Aug 25', 58],
      ['10 Mar 26', 88],
    ],
    risk: 'Gas is the main raw material, and its price is set by contract.',
  },
  XISL: {
    n: 'Harbour Savings Bank',
    sec: 'Bank',
    p: 36,
    d: '15 Oct 2026',
    eps: 6,
    feps: 5.5,
    dps: 0,
    bv: 20,
    roe: 34,
    bank: 1,
    g: 0.2,
    basis: 'Bank model: book equity (EGP 20 a share) plus profit above the cost of that equity.',
    src: 'No dividend',
    why: 'The bank keeps its profit as capital.',
    s: [
      ['4 May 25', 19],
      ['8 Feb 26', 31],
      ['15 Oct 26', 36],
    ],
    risk: 'Profit per share is expected to fall, and there is no dividend while you wait.',
  },
  XPRP: {
    n: 'Palm Court Homes',
    sec: 'Property',
    p: 50,
    eps: 5,
    feps: 6.5,
    dps: 0.2,
    fcf: 0.5,
    roe: 14,
    de: 0.5,
    b: 3,
    g: 0.15,
    basis: 'Uses 60% of earnings per share as an assumed figure. Cash flow swings with building projects.',
    src: 'Operational',
    why: 'Free cash flow covers the small dividend.',
    s: [
      ['17 Mar 25', 35],
      ['30 Oct 25', 44],
      ['22 Jun 26', 58],
    ],
    risk: 'Most of the profit is still tied up in unfinished homes.',
  },
  XGAS: {
    n: 'Red Dune Chemicals',
    sec: 'Chemicals',
    p: 28,
    eps: 4,
    feps: 3.8,
    dps: 2.5,
    fcf: 2,
    roe: 32,
    de: 0,
    b: 2,
    g: 0.06,
    basis: 'Uses free cash flow of EGP 2 a share, half of earnings per share.',
    src: 'Operational, not covered after investment',
    why: 'The dividend is above free cash flow, and savings made up the rest.',
    s: [
      ['3 Apr 25', 24],
      ['12 Jan 26', 27],
      ['19 May 26', 33],
    ],
    risk: 'Raw material supply and prices.',
  },
  XDAI: {
    n: 'Meadow Dairy',
    sec: 'Food',
    p: 18,
    d: '15 Oct 2026',
    eps: 1.2,
    feps: 1.5,
    dps: 0.2,
    fcf: -0.3,
    roe: 24,
    de: 0.95,
    b: 0.72,
    g: 0.18,
    basis: 'The dairy spends more cash than it brings in, so the model uses 60% of earnings per share.',
    src: 'Not covered by free cash flow',
    why: 'Free cash flow is negative. The accounts must show what paid the dividend.',
    s: [
      ['25 Feb 25', 21],
      ['9 Dec 25', 20],
      ['15 Oct 26', 18],
    ],
    risk: 'Debt is almost as large as equity.',
  },
  XPAY: {
    n: 'Swift Reed Payments',
    sec: 'Digital payments',
    p: 24,
    eps: 0.8,
    feps: 1.1,
    dps: 0.3,
    fcf: 0.9,
    roe: 33,
    de: 0.05,
    b: 0.9,
    g: 0.25,
    basis: 'Uses free cash flow of EGP 0.90 a share, slightly above earnings.',
    src: 'Operational',
    why: 'Free cash flow covers the dividend three times.',
    s: [
      ['11 Mar 25', 14],
      ['5 Nov 25', 17],
      ['16 Jun 26', 22],
    ],
    risk: 'A P/E of 30 already assumes years of fast growth.',
  },
  XBLD: {
    n: 'Granite Arch Builders',
    sec: 'Construction',
    p: 400,
    d: '15 Oct 2026',
    eps: 50,
    feps: 60,
    roe: 28,
    b: 30,
    g: 0.1,
    basis: 'Uses 60% of earnings per share, because contract payments make cash flow irregular.',
    src: 'Not found',
    why: 'No dividend figure is given, to show how the page handles missing data.',
    s: [
      ['28 Apr 25', 210],
      ['14 Dec 25', 280],
      ['15 Oct 26', 400],
    ],
    risk: 'Margins are thin, so a single loss-making project can wipe out the annual result.',
  },
};

// Daily [day, high, low, close], ending at the price above. XSNK ends at its high, so no
// recent resistance exists and the 52-week high is used. XPRP has a one-day spike.
const DAILY = {};
Object.keys(STOCKS)
  .filter((t) => !STOCKS[t].d)
  .forEach((t, k) => {
    const rnd = random(1000 + k),
      end = STOCKS[t].p,
      close = [end];
    while (close.length < DAYS.length)
      close.unshift(round(close[0] / (1 + (t === 'XSNK' ? 0.004 + rnd() * 0.008 : (rnd() - 0.48) * 0.045)), 1));
    const r = DAYS.map((day, i) => [
      day,
      round(close[i] * (1 + rnd() * 0.015), 1),
      round(close[i] * (1 - rnd() * 0.015), 1),
      close[i],
    ]);
    if (t === 'XPRP') r[5][1] = round(r[5][3] * 1.18, 1);
    const highs = r.map((q) => q[1]),
      lows = r.map((q) => q[2]);
    DAILY[t] = { u: LINK, w: [round(Math.min(...lows) * 0.7, 1), round(Math.max(...highs) * 1.15, 1)], r };
  });
// More than two invented years before these days, with trading volume, only for the technical check.
// XFRT is "newly listed", so that the page shows what is missing.
const TECH = {};
const CLOSES = {};
Object.keys(DAILY).forEach((t, k) => {
  const rnd = random(4000 + k);
  const year = (day) => iso(day + ' 2026');
  const rows = DAILY[t].r.map(([day, h, l, c]) => [year(day), c, h, l, c, 1000 * Math.round(600 + rnd() * 500)]);
  const pull = rows[0][4];
  for (
    let d = new Date('2026-11-26T00:00Z'), i = 0;
    rows.length < (t === 'XFRT' ? 130 : 560);
    d.setUTCDate(d.getUTCDate() - 1)
  ) {
    if (d.getUTCDay() > 4) continue;
    i++;
    const next = rows[0][4];
    // Around a slow wave, so that the price stays near the one of today
    const aim = pull * (0.82 + 0.18 * Math.cos(i / (38 + 9 * k)));
    const c = round(next + (aim - next) * 0.06 + next * (rnd() - 0.5) * 0.045, 1);
    const swing = [1 + rnd() * 0.015, 1 - rnd() * 0.015];
    rows.unshift([
      d.toISOString().slice(0, 10),
      c,
      round(c * swing[0], 1),
      round(c * swing[1], 1),
      c,
      1000 * Math.round(600 + rnd() * 500),
    ]);
  }
  TECH[t] = technical(rows);
  CLOSES[t] = rows.map((r) => [r[0], r[4]]);
});
for (const t in STOCKS) {
  const s = STOCKS[t];
  s.links = [src('Annual report of ' + s.n)];
  s.d ??= LAST + ' 2026';
  if (DAILY[t]) {
    s.s.push([LAST + ' 26', s.p]);
    s.links.push(src('Daily prices'));
  }
}

// ticker | name | sector | forecast growth % | yield % | P/E | price | market value, EGP billion
const rest = `XEDU|Bright Quill Schools|Education|38||24|15|12
XCAR|Falcon Road Motors|Cars|32|2|8|20|22
XMED|Clearwater Clinics|Health|28||35|12.5|19
XPHM|Juniper Pharma|Pharma|24|1|18|9|11
XTOY|Kite Corner Stores|Retail|19|1.5|14|6.5|4
XOIL|Northwell Energy|Oil products|22|8|7|11|14
XHLD|Three Oaks Holding|Holding company|16|6.5|8|33|45
XPRT|Seagate Quays|Transport|12|7|11|29|80
XCEM|Whitestone Cement|Cement|4|10|6|54|21
XMTL|Silver Ridge Metals|Metals|3|5.5|7|260|95
XMIL|Golden Sheaf Mills|Food||9|8|350|12
XLSE|Riverbend Leasing|Finance||7.5|9|5|2
XPOU|Sunny Yard Poultry|Food|-8|6|6|7|11
XSHP|Coral Bay Shipping|Transport|-4|3|9|17|13
XHTL|Moonrise Hotels|Tourism|11|1|10|10|30
XINS|Safe Harbour Insurance|Insurance|||6||
XPLZ|Marble Plaza|Tourism|-15||20|8|3`
  .split('\n')
  .map((l) => {
    const [t, n, sec, g, y, pe, p, m] = l.split('|');
    const num = (x) => (x === '' ? null : +x);
    return { t, n, sec, g: num(g), y: num(y), pe: num(pe), ...(p ? { p: +p, m: +m } : {}) };
  });
const growth = {
  XBNK: 18,
  XCBL: 9,
  XTEL: 20,
  XSNK: 17,
  XFRT: 6,
  XISL: 16,
  XPRP: 26,
  XGAS: -5,
  XDAI: 27,
  XPAY: 30,
  XBLD: 14,
};
const size = {
  XBNK: 300,
  XCBL: 180,
  XTEL: 200,
  XSNK: 90,
  XFRT: 85,
  XISL: 60,
  XPRP: 150,
  XGAS: 70,
  XDAI: 25,
  XPAY: 65,
  XBLD: 40,
};
const ALL = Object.entries(STOCKS)
  .map(([t, s]) => ({
    t,
    n: s.n,
    sec: s.sec,
    g: growth[t],
    y: s.dps == null ? null : round((s.dps / s.p) * 100, 1),
    pe: round(s.p / s.eps, 1),
    p: s.p,
    m: size[t],
  }))
  .concat(rest);

const RATE = {
  XBNK: ['Buy', 96, 6, '10 Dec 2026'],
  XCBL: ['Hold', 63, 3, '10 Dec 2026'],
  XTEL: ['Strong Buy', 58, 5, '10 Dec 2026'],
  XSNK: ['Buy', 35, 4, '10 Dec 2026'],
  XFRT: ['Hold', 70, 3, '10 Dec 2026'],
  XPAY: ['Buy', 27, 4, '10 Dec 2026'],
};

const NEWS = [
  {
    t: ['Market'],
    h: 'Demo index ends the week almost unchanged',
    d: '24 December 2026',
    a: 'The invented index closed at 10,150 points, down 0.2%. Smaller companies rose a little.',
    b: [
      'Trading was thin before the weekend.',
      'With so few trades, the closing price says little about what most investors think.',
    ],
    c: [
      ['Effect on value', 'None. One quiet session changes nothing in a ten-year forecast.'],
      ['What to check next', 'Turnover on Sunday, when trading resumes.'],
    ],
    l: [src('Demo Market Daily')],
  },
  {
    t: ['XCBL'],
    h: 'Copperline Cables wins a grid contract',
    d: '21 December 2026',
    a: 'The invented company will supply cables for a power line over three years. The contract value was not given.',
    b: ['Deliveries start in the spring.', 'The company has to buy copper in advance, which ties up cash.'],
    c: [
      ['Effect on value', 'Open. More sales help only if they turn into cash.'],
      ['What to check next', 'Free cash flow in the annual results.'],
    ],
    l: [src('Company notice')],
  },
  {
    t: ['Market', 'XBNK'],
    h: 'Interest rates stay where they are in this demo',
    d: '17 December 2026',
    a: 'The invented central bank made no change. High rates remain the strongest competitor for shares.',
    b: ['A high deposit rate sets a high bar for any stock.', 'Banks earn more on lending while rates are high.'],
    c: [
      [
        'Effect on value',
        'If rates stay high for longer, every model value on this site falls. The sliders in each analysis show the size of the effect.',
      ],
      ['What to check next', 'The next inflation figure.'],
    ],
    l: [src('Demo Central Bank')],
  },
  {
    t: ['XFRT'],
    h: 'Green Delta pays more for gas until spring',
    d: '9 December 2026',
    a: 'The invented fertiliser maker faces a temporary price increase for its main raw material.',
    b: ['While it lasts, every tonne sold brings in less profit.'],
    c: [
      ['Effect on value', 'A few months barely move a ten-year valuation. A permanent increase would.'],
      ['What to check next', 'A notice that confirms the end date.'],
    ],
    l: [src('Company notice')],
  },
  {
    t: ['XTEL'],
    h: 'Lantern Telecom plans a wider network',
    d: '2 December 2026',
    a: 'The invented operator wants to connect more small towns over the next two years.',
    b: ['Investment will stay high, so less cash is left for dividends.'],
    c: [
      ['Effect on value', 'Lower cash flow now for a chance of higher cash flow later.'],
      ['What to check next', 'The investment budget for the new year.'],
    ],
    l: [src('Demo Business News')],
  },
];

const BRIEF = {
  a: [
    'A quiet week on the demo market',
    'The demo index ended the week at 10,150 points. Interest rates did not change. With high deposit rates, a cheap share alone is not enough. Its profits also have to rise.',
  ],
  b: [
    ['Prices', 'The index dipped in the middle of the month and then recovered most of the loss.'],
    ['Interest rates', 'No change in this demo. A deposit remains the simple alternative to shares.'],
    ['Who is trading', 'Mostly local investors, in this invented example.'],
  ],
  c: [
    [
      'When a low P/E is not a bargain',
      'At a P/E of 10, one year of profit equals 10% of the share price. If a deposit pays more than that, the share needs years of rising profit to catch up.',
    ],
    ['Currency', 'All returns on this site are in EGP. Measured in another currency they can look very different.'],
    ['The week ahead', 'Trading resumes on Sunday.'],
  ],
  l: [src('Demo Market Daily'), src('Demo Central Bank')],
};

// World prices, Monday to Friday, for a little more than a year. All of them are far away from real ones.
function worldPrice(seed, start, end, wave, n = 1) {
  const next = random(seed);
  const days = [];
  for (let d = Date.parse('2025-12-15T00:00Z'); d <= Date.parse('2026-12-24T00:00Z'); d += 864e5)
    if (![0, 6].includes(new Date(d).getUTCDay())) days.push(new Date(d).toISOString().slice(0, 10));
  return days.map((d, i) => {
    const part = i / (days.length - 1);
    const swing = Math.sin(part * 9) * wave * (1 - part) + (next() - 0.5) * wave * 0.25;
    return [d, round(start + (end - start) * part + (i === days.length - 1 ? 0 : swing), n)];
  });
}
const market = (rows) => ({ rows, source: src('Demo World Prices') });
const markets = {
  gold: market(worldPrice(11, 1300, 1555.2, 90)),
  silver: market(worldPrice(12, 14, 15.5, 1.2)),
  brent: market(worldPrice(13, 48, 42.5, 4)),
  pound: market(worldPrice(14, 21, 20, 0.5).slice(-10)),
  euro: market(worldPrice(15, 1.4, 1.5, 0.02, 2).slice(-10)),
};

// Purchases: for each company they add up to the simple table on the first page
// Invented reasons for buying. The profit of Amber Snacks is falling, so its note appears beside the company.
const DIARY = {
  XSNK: [
    {
      d: '2026-01-12',
      why: 'People buy snacks in good and in bad years.',
      sell: 'If sugar gets dear and the company cannot raise its prices.',
    },
    {
      d: '2026-06-03',
      why: 'The profit has grown every year, and the debt is small.',
      sell: 'If the profit falls and the company does not explain why.',
    },
  ],
  XBNK: [
    {
      d: '2026-02-16',
      why: 'It earns well and pays a dividend from its own profit.',
      sell: 'If it pays more than it earns.',
    },
  ],
};
const TRADES = {
  XBNK: {
    buy: [
      { d: '2025-03-10', n: 60, p: 63 },
      { d: '2026-02-16', n: 40, p: 68 },
    ],
    div: [{ d: '2026-04-20', a: 350 }],
  },
  XCBL: { buy: [{ d: '2025-06-02', n: 100, p: 50 }], div: [{ d: '2026-05-11', a: 200 }] },
  XTEL: { buy: [{ d: '2025-09-15', n: 200, p: 30 }], div: [] },
  XSNK: { buy: [{ d: '2026-01-12', n: 250, p: 32 }], div: [] },
  // The oldest 80 shares are sold, so that the 50 of the second purchase are left
  XFRT: {
    buy: [
      { d: '2025-04-14', n: 80, p: 55 },
      { d: '2025-11-17', n: 50, p: 60 },
    ],
    div: [{ d: '2026-06-08', a: 468 }],
    sell: [{ d: '2026-09-14', n: 80, p: 66, fee: 40 }],
  },
};
const METALS = [
  { kind: 'coin', what: 'g24', n: 2, g: 10, cur: 'EUR', d: '2025-05-12', paid: 590, making: 24 },
  { kind: 'jewellery', what: 'g18', n: 1, g: 14, cur: 'EUR', d: '2026-03-09', paid: 440, making: 95, tax: 70 },
  { kind: 'bar', what: 's999', n: 1, g: 250, cur: 'EUR' },
];
// Invented prices of an invented dealer: one is used, one is too old, and one is missing
const DEALER = {
  'coin-g24-10': { p: 322, d: '2026-12-21', source: 'Invented dealer' },
  'bar-s999-250': { p: 140, d: '2026-10-05', source: 'Invented dealer' },
};
// Price indexes that rise by the same percentage each month, January 2025 to November 2026
const priceIndex = (percent) => ({
  today: '2026-12-24',
  months: Array.from({ length: 23 }, (_, i) => ({
    m: `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`,
    v: round(1000 * (1 + percent / 100) ** i, 0), // whole numbers cannot match a real index
    seal: '',
  })),
});

const META = {
  demo: true,
  tradingView: false, // invented tickers have no TradingView chart
  date: '24 December 2026',
  day: LAST,
  firstDay: DAYS[0],
  example: 'XTEL, XCBL',
  exampleAdd: 'XPRP',
  indexTitle: 'Demo index, last four weeks',
  indexNote: 'Invented closing values, not every trading day.',
  indexLevels: 'Invented levels: support at 10,000 points, resistance at 10,300.',
  newsNote: 'Invented examples. They show how the finished news page will look.',
  companies: 'invented companies',
  source: 'This demo',
  groupsHow: [
    'A company whose profit grows more slowly than inflation is shrinking in real terms, so the growth line starts well above zero.',
    'If a dividend yield is below the deposit rate, an income stock also needs a stable or rising dividend. A very high yield is often a warning that the price has fallen or that the payment will not be repeated.',
  ],
  groupsNote:
    'All growth, dividend and P/E figures on this page are invented. A dash means no figure is given. A group describes a company; it is not a recommendation.',
  priceNote: 'All prices are invented.',
};

// An invented country with its own invented figures. The rules are the real ones.
const output = [1.9, 2.6, 3.4, 3.9, 4.1, 3.7, 3.2, 2.7, 1.8, 0.9, -0.4, -0.7, 0.6, 1.5, 2.2, 3.1, 3.6, 4.2];
const quarter = (i) => `${2022 + Math.floor((i + 1) / 4)}-Q${((i + 1) % 4) + 1}`;
const cycle = {
  place: 'Demoland (invented country)',
  rules: EGYPT,
  input: {
    growth: Object.fromEntries(output.map((v, i) => [quarter(i), v])),
    index: Object.fromEntries(
      Array.from({ length: 30 }, (_, i) => [
        `${2024 + Math.floor((i + 5) / 12)}-${String(((i + 5) % 12) + 1).padStart(2, '0')}`,
        +(100 * 1.0055 ** i).toFixed(3),
      ]),
    ),
    rates: [
      { d: '2024-11-14', v: 6, by: 0 },
      { d: '2025-09-11', v: 6.5, by: 0.5 },
      { d: '2026-12-10', v: 7, by: 0.5 },
    ],
    jobs: { '2025-Q3': 8.1, '2026-Q3': 7.4 },
    today: '2026-12-24',
  },
  loaded: { source: ['All figures of this page are invented.'] },
  joined: { compared: 0, fits: true },
  typed: { growth: {}, jobs: {}, rates: [] },
  saved: [
    { at: '2026-05-20', version: 1, q: quarter(15), phase: 'Upswing', certainty: 'medium', pressure: 'normal' },
    { at: '2026-08-19', version: 1, q: quarter(16), phase: 'Upswing', certainty: 'high', pressure: 'normal' },
  ],
};

// The invented index once a week, and at the end the values of the picture on the first page
const closes = Array.from({ length: 91 }, (_, i) => {
  const day = new Date(Date.UTC(2025, 2, 6) + i * 7 * 864e5).toISOString().slice(0, 10);
  return [day, Math.round(8600 + i * 15 + 260 * Math.sin(i / 7) + 90 * Math.sin(i / 2.3))];
}).filter(([d]) => d < '2026-11-29');
const INDEX = [
  ['29 Nov 26', 10080],
  ['3 Dec 26', 10240],
  ['8 Dec 26', 10190],
  ['14 Dec 26', 9960],
  ['17 Dec 26', 10050],
  ['22 Dec 26', 10170],
  ['24 Dec 26', 10150],
];

// “What if?”: two invented years of daily prices, and invented events and studies. Only the rules are the real ones.
const walk = (seed, end, swing, open) => {
  const rnd = random(seed);
  const rows = [['2026-12-24', end]];
  for (let d = new Date('2026-12-23T00:00Z'); rows.length < 560; d.setUTCDate(d.getUTCDate() - 1))
    if (open(d.getUTCDay()))
      // Pulled back to the last price, so that the series stays near it
      rows.unshift([
        d.toISOString().slice(0, 10),
        round(rows[0][1] + (end - rows[0][1]) * 0.03 + rows[0][1] * (rnd() - 0.5) * swing, 1),
      ]);
  return rows;
};
const week = (d) => d > 0 && d < 6;
const oil = walk(7003, 42.5, 0.09, week);
const ASSETS = [
  { t: 'demo index', kind: 'index', rows: walk(7001, 10150, 0.03, (d) => d < 5) },
  { t: 'gold', kind: 'gold', rows: walk(7002, 1555.2, 0.025, week) },
  { t: 'oil', kind: 'oil', rows: oil },
  ...Object.keys(CLOSES).map((t) => ({ t, kind: 'share', rows: CLOSES[t] })),
];
const HAPPENED = {
  rateUp: ['2025-09-11', '2026-12-10'],
  rateDown: ['2025-02-06', '2025-05-15'],
  pound: ['2025-03-17', '2026-04-20'],
  fedUp: ['2026-06-10'],
  fedDown: ['2025-04-30', '2025-07-16', '2025-10-08'],
  ...{ oilUp: moves(oil, 10), oilDown: moves(oil, -10) },
  worse: ['2025-06-02', '2025-11-10', '2026-03-16', '2026-10-12'],
  better: ['2025-08-04', '2026-01-19', '2026-05-18'],
  cpiUp: ['2025-06-10', '2026-02-10'],
  cpiDown: ['2025-12-10'],
};
const before = (day) => ASSETS.map((a) => ({ ...a, rows: a.rows.filter((r) => r[0] <= day) }));
const savedOn = (e, d) => ({
  ...{ e, d, at: d },
  list: before(d)
    .map((a) =>
      outcome(
        e,
        a,
        HAPPENED[e].filter((x) => x < d),
      ),
    )
    .map(({ t, kind, expect: { dir, until, sure }, cases }) => ({ t, kind, dir, until, sure, n: cases.length })),
});
const saved = [savedOn('fedUp', '2026-06-10'), savedOn('worse', '2026-10-12'), savedOn('rateUp', '2026-12-10')];
follow(saved, ASSETS);
const whatIf = {
  ...{ today: '2026-12-24', index: 'Demo index', since: ASSETS[0].rows[0][0], saved, refused: 1, typed: [], risk: {} },
  events: Object.fromEntries(IDS.map((e) => [e, ASSETS.map((a) => outcome(e, a, HAPPENED[e], usualOf(a.rows)))])),
  // Invented studies. Where the real ones agree on a direction, these do too.
  studies: Object.fromEntries(
    IDS.map((e) => [
      e,
      e === 'better'
        ? []
        : [
            {
              ...{ who: 'Invented study A', read: 'full', side: 'for', url: LINK },
              says: EVENTS[e].view.index
                ? `Share prices mostly went ${EVENTS[e].view.index.dir} afterwards.`
                : 'Share prices moved a little afterwards.',
            },
            {
              ...{ who: 'Invented study B', read: 'summary', side: 'against', url: LINK },
              says: 'No reliable effect on share prices.',
            },
          ],
    ]),
  ),
  meetings: [
    { bank: 'Demo bank', d: '2027-01-14', source: 'Invented calendar', url: LINK },
    { bank: 'Another demo bank', d: '2027-02-11', source: 'Invented calendar', url: LINK },
  ],
};

const data = {
  STOCKS,
  DAILY,
  TECH,
  ALL,
  YIELD2: { XPRT: 9.5, XCAR: 6.2 },
  RATE,
  DEFAULT: ['XBNK', 'XCBL', 'XTEL', 'XSNK', 'XFRT'],
  ASKED: ['XTEL'],
  HOLD: { XBNK: [100, 65], XCBL: [100, 50], XTEL: [200, 30], XSNK: [250, 32], XFRT: [50, 60] },
  INDEX,
  worth: {
    name: 'demo index',
    closes: [...closes, ...INDEX.map(([d, v]) => [iso(d.replace(/ (\d\d)$/, ' 20$1')), v])],
    older: [],
  },
  NEWS,
  BRIEF,
  markets,
  cpi: priceIndex(0.8),
  cpiEuro: { ...priceIndex(0.2), approved: true },
  TRADES,
  DIARY,
  METALS,
  DEALER,
  cycle,
  whatIf,
  META,
};
writeFileSync(new URL('../demo/data.json', import.meta.url), JSON.stringify(data, null, 1) + '\n');
