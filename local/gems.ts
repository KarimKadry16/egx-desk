// "Hidden gems": fixed rules for companies outside the watchlist. No language model, no advice.
// The figures come from private/local/gems.json, read from the companies' own yearly reports.
import { jumps, turnover } from '../src/calc/prices.ts';
import { ownFirst } from './auto.ts';
import { cairo, fullLabel } from './calendar.ts';
import { usedToday, type Eodhd } from './eodhd.ts';
import { loadOne, loadProblem } from './load.ts';
import { LIMIT, type Store } from './store.ts';
import type { Answer, GemCard, GemCompany, GemGroup, GemLimits, GemPart, GemRule, GemsPage, GemYear } from './types.ts';

export const YEARS = 5;
/** Limits approved by the owner. Each can be changed on the page. */
export const LIMITS: GemLimits = {
  ...{ average: 20, lowest: 15, loans: 50, positive: 4, cash: 70, oneOff: 50 },
  ...{ trading: 1, pe: 10, pf: 10 },
};
const RANGE: Record<keyof GemLimits, [number, number]> = {
  ...{ average: [0, 100], lowest: [0, 100], loans: [0, 500], positive: [0, YEARS], cash: [0, 200] },
  ...{ oneOff: [0, 100], trading: [0, 1000], pe: [1, 100], pf: [1, 100] },
};
export const goodLimits = (x: unknown): x is Partial<GemLimits> =>
  !!x &&
  typeof x === 'object' &&
  Object.keys(x).length > 0 &&
  Object.entries(x).every(([k, v]) => {
    const r = Object.hasOwn(RANGE, k) ? RANGE[k as keyof GemLimits] : undefined;
    return !!r && typeof v === 'number' && v >= r[0] && v <= r[1];
  });

const sum = (x: number[]) => x.reduce((a, b) => a + b, 0);
const pct = (x: number) => `${x.toFixed(x < 10 && x > -10 ? 1 : 0)}%`;
const list = (x: (string | number)[]) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x.at(-1)}` : `${x[0]}`);
const NOTES = {
  developer:
    'Property developer: customers pay years in advance and flats are booked as profit at handover, so cash and profit of one year fit together less well.',
  holding: 'Holding company: loans and cash of very different businesses are added together.',
};

/** An answer counts only for exactly what the owner saw */
export const gemSeal = (c: GemCompany, p: GemPart) =>
  [p.page, c.reports[p.report]?.url, ...p.values.map(([y, k, printed]) => [y, k, ...printed].join(' '))].join('|');
export const gemId = (p: GemPart) => 'gem-' + p.id;

const read = (x: string) => {
  const n = +x.replace(/[ ,()]/g, '');
  return /^\([^()]+\)$/.test(x) ? -n : n;
};
/** The printed figures on the page to check must be the ones that are used */
export function partProblem(c: GemCompany, p: GemPart): string {
  if (!/^https:\/\//.test(c.reports[p.report]?.url ?? '')) return 'The source is missing.';
  for (const [y, k, printed] of p.values) {
    if (k === 'audit') continue;
    const total = sum(printed.map(read));
    const used = k === 'shares' ? c.shares?.printed : (c.years[y]?.[k] as number | number[] | undefined);
    const value = Array.isArray(used) ? sum(used) : used;
    if (value === undefined || !Number.isFinite(total) || Math.abs(Math.abs(total) - Math.abs(value)) > 0.5)
      return `A figure does not fit: ${k}, ${y}.`;
  }
  return '';
}

type Input = {
  company: GemCompany;
  answers?: Record<string, { answer: Answer; seal: string }>;
  limits?: GemLimits;
  /** consumer price index by month */
  index?: Record<string, number>;
  /** price of one share, its day, and the typical trading value of a day in EGP */
  market?: { price: number; day: string; trading: number | null };
  /** why a stored price is not used */
  noPrice?: string;
};
type Known = Omit<GemYear, 'loans' | 'invest' | 'gains'> & {
  year: string;
  loans?: number;
  invest?: number;
  gains?: number;
};

const NOT_YET = 'Not checked yet.';

export function judge({ company: c, answers = {}, limits = LIMITS, index = {}, market, noPrice }: Input) {
  const parts = (c.parts ?? []).map((p) => {
    const problem = partProblem(c, p);
    const a = answers[gemId(p)];
    return { p, problem, answer: !problem && a?.seal === gemSeal(c, p) ? a.answer : undefined };
  });
  // What the owner did not confirm, or what does not fit, is not used at all
  const out = new Set(
    parts
      .filter((x) => x.problem || x.answer === 'wrong' || x.answer === 'unsure')
      .flatMap((x) => x.p.values.map(([y, k]) => (k === 'shares' || k === 'audit' ? k : `${y} ${k}`))),
  );
  const all: Known[] = Object.entries(c.years)
    .map(([year, y]) => {
      const get = (k: 'profit' | 'before' | 'equity' | 'cash') => (out.has(`${year} ${k}`) ? undefined : y[k]);
      const added = (k: 'loans' | 'invest' | 'gains') =>
        out.has(`${year} ${k}`) || !y[k] ? undefined : sum(y[k]) * c.unit;
      const one = (k: 'profit' | 'before' | 'equity' | 'cash') => {
        const v = get(k);
        return v === undefined ? undefined : v * c.unit;
      };
      return {
        ...{ year, day: y.day, apart: y.apart, profit: one('profit'), before: one('before'), equity: one('equity') },
        ...{ cash: one('cash'), loans: added('loans'), invest: added('invest'), gains: added('gains') },
      } as Known;
    })
    .sort((a, b) => a.year.localeCompare(b.year));
  const newest = all.at(-1);
  const first = newest ? +newest.year - YEARS + 1 : 0;
  const window = all.filter((y) => +y.year >= first);
  // A year that cannot be compared, for example because of a merger, is shown but not used
  const years = window.filter((y) => !y.apart);
  const has = (...k: (keyof Known)[]) => years.filter((y) => k.every((x) => y[x] !== undefined));
  const money = (x: number) =>
    `${c.currency} ${(x / 1e6).toLocaleString('en-GB', { maximumFractionDigits: Math.abs(x) < 1e8 ? 1 : 0 })} million`;
  const names = (x: Known[]) => list(x.map((y) => y.year));
  const partly = (x: Known[]) =>
    x.length < YEARS ? ` in the ${x.length} ${x.length === 1 ? 'year' : 'years'} read` : '';

  const before = (y: Known) => {
    const last = all.find((x) => +x.year === +y.year - 1);
    return last && !last.apart ? last.equity : undefined;
  };
  const returns = has('profit', 'equity').map((y) => {
    const b = before(y);
    return { y, atEnd: b === undefined, v: (100 * y.profit!) / (b === undefined ? y.equity! : (y.equity! + b) / 2) };
  });
  const free = has('cash', 'invest', 'profit').map((y) => ({ y, v: y.cash! - y.invest! }));
  const rules: GemRule[] = [];
  const rule = (id: GemRule['id'], name: string, state: GemRule['state'], text: string) =>
    rules.push({ id, name, state, text });

  // 1 Profit in each year
  const withProfit = has('profit');
  const losses = withProfit.filter((y) => y.profit! <= 0);
  if (losses.length) rule('profit', 'Steady profits', 'missed', `Loss in ${names(losses)}.`);
  else if (withProfit.length === YEARS)
    rule('profit', 'Steady profits', 'met', `A profit in each of the ${YEARS} years.`);
  else
    rule(
      ...(['profit', 'Steady profits', 'open'] as const),
      withProfit.length ? `A profit${partly(withProfit)}. ${YEARS} years are needed.` : 'No usable profit.',
    );

  // 2 Higher profit than at the start, after inflation
  const old = years.find((y) => +y.year === first);
  const level = (y: Known) => {
    const [Y, M] = y.day.split('-').map(Number) as [number, number];
    const months = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(Y, M - 1 - i, 1)).toISOString().slice(0, 7));
    const v = months.flatMap((m) => index[m] ?? []);
    return v.length === 12 ? sum(v) / 12 : undefined;
  };
  if (newest && !newest.apart && newest.profit !== undefined && old?.profit !== undefined && old.profit > 0) {
    const [a, b] = [level(old), level(newest)];
    const text = `Profit ${old.year}: ${money(old.profit)}, ${newest.year}: ${money(newest.profit)}.`;
    if (c.currency !== 'EGP')
      rule('growth', 'Real growth', 'open', `${text} Inflation in ${c.currency} is not stored.`);
    else if (!a || !b) rule('growth', 'Real growth', 'open', `${text} The price index for these years is missing.`);
    else
      rule(
        ...(['growth', 'Real growth', newest.profit / old.profit > b / a ? 'met' : 'missed'] as const),
        `${text} Prices rose by ${pct((b / a - 1) * 100)} in that time.`,
      );
  } else rule('growth', 'Real growth', 'open', `Needs the profits of ${first || 'the first'} and of the newest year.`);

  // 3 Return on equity
  const average = returns.length ? sum(returns.map((r) => r.v)) / returns.length : 0;
  const weak = returns.filter((r) => r.v < limits.lowest);
  const returnText = returns.length
    ? `Average ${pct(average)}${partly(returns.map((r) => r.y))} (limit ${limits.average}%), lowest ${pct(Math.min(...returns.map((r) => r.v)))} in ${returns.reduce((a, b) => (b.v < a.v ? b : a)).y.year} (limit ${limits.lowest}%).`
    : 'No usable figures.';
  rule(
    ...(['return', 'Return on equity'] as const),
    returns.length && (weak.length || average < limits.average) ? 'missed' : returns.length === YEARS ? 'met' : 'open',
    returnText,
  );

  // 4 Loans, newest year
  const ratio =
    newest && !newest.apart && newest.loans !== undefined && newest.equity! > 0
      ? (100 * newest.loans) / newest.equity!
      : undefined;
  if (ratio === undefined) rule('loans', 'Low debt', 'open', 'No usable figures of the newest year.');
  else
    rule(
      ...(['loans', 'Low debt', ratio > limits.loans ? 'missed' : 'met'] as const),
      ratio ? `Loans are ${pct(ratio)} of equity (limit ${limits.loans}%).` : 'No loans.',
    );

  // 5 Free cash flow
  if (!free.length) rule('cash', 'Free cash flow', 'open', 'Investments were not read.');
  else {
    const minus = free.filter((x) => x.v <= 0);
    const profits = sum(free.map((x) => x.y.profit!));
    const part = profits > 0 ? (100 * sum(free.map((x) => x.v))) / profits : -Infinity;
    const missed = minus.length > YEARS - limits.positive || part < limits.cash;
    rule(
      ...(['cash', 'Free cash flow', missed ? 'missed' : free.length === YEARS ? 'met' : 'open'] as const),
      `${Number.isFinite(part) ? `${pct(part)} of the profits` : 'No profits to compare with'}${partly(free.map((x) => x.y))} (limit ${limits.cash}%), positive in ${free.length - minus.length} of ${free.length} years (limit ${limits.positive} of ${YEARS}).`,
    );
  }

  // 6 One-off gains
  const gains = has('gains', 'before').filter((y) => y.before! > 0);
  if (!gains.length) rule('oneOff', 'Honest profit', 'open', 'One-off gains were not looked at.');
  else {
    const parts6 = gains.map((y) => ({ y, v: Math.max(0, (100 * y.gains!) / y.before!) }));
    const most = parts6.reduce((a, b) => (b.v > a.v ? b : a));
    rule(
      ...(['oneOff', 'Honest profit'] as const),
      most.v > limits.oneOff ? 'missed' : gains.length === YEARS ? 'met' : 'open',
      most.v
        ? `One-off gains, mostly from currencies, are at most ${pct(most.v)} of the profit before tax, in ${most.y.year}${gains.length > 1 ? partly(gains) : ''} (limit ${limits.oneOff}%).`
        : `No one-off gains${partly(gains)}.`,
    );
  }

  // 7 Auditor
  if (!c.audit || out.has('audit')) rule('audit', 'Auditor', 'open', 'No usable opinion of the auditor.');
  else rule('audit', 'Auditor', c.audit.ok ? 'met' : 'missed', c.audit.text);

  // 8 and 9 Market
  const trading = market?.trading;
  if (trading == null) rule('trading', 'Trading', 'open', noPrice ?? NOT_YET);
  else
    rule(
      ...(['trading', 'Trading', trading < limits.trading * 1e6 ? 'missed' : 'met'] as const),
      `Typically EGP ${(trading / 1e6).toFixed(1)} million a day (limit ${limits.trading} million).`,
    );
  const shares = c.shares && !out.has('shares') ? c.shares.number : undefined;
  const lastFree = newest && free.find((x) => x.y === newest)?.v;
  let price: GemCard['price'];
  if (!market || noPrice || c.currency !== 'EGP') rule('price', 'Fair price', 'open', noPrice ?? NOT_YET);
  else if (!shares || !newest || newest.apart || !newest.profit || lastFree === undefined)
    rule('price', 'Fair price', 'open', 'The number of shares, the profit or the free cash flow is missing.');
  else {
    const value = market.price * shares;
    const pe = newest.profit > 0 ? value / newest.profit : null;
    const pf = lastFree > 0 ? value / lastFree : null;
    price = { ...market, day: fullLabel(market.day), pe, pf, yield: (100 * newest.profit) / value };
    rule(
      ...([
        'price',
        'Fair price',
        pe !== null && pf !== null && pe <= limits.pe && pf <= limits.pf ? 'met' : 'missed',
      ] as const),
      `${pe === null ? 'No profit' : `${pe.toFixed(1)} times profit`} (limit ${limits.pe}), ${pf === null ? 'no free cash flow' : `${pf.toFixed(1)} times free cash flow`} (limit ${limits.pf}). Price of ${fullLabel(market.day)}.`,
    );
  }

  const missed = rules.filter((r) => r.state === 'missed');
  const complete = has('profit', 'equity', 'loans', 'cash', 'invest').length === YEARS;
  const usable = parts.filter((x) => !x.problem);
  const right = usable.filter((x) => x.answer === 'correct').length;
  const checked = parts.length > 0 && right === parts.length;
  const group: GemGroup =
    missed.length > 1 || missed[0]?.id === 'trading'
      ? 'no'
      : !complete
        ? 'missing'
        : missed[0]?.id === 'price'
          ? 'price'
          : missed.length
            ? 'one'
            : checked && rules.every((r) => r.state === 'met')
              ? 'all'
              : 'possible';
  return {
    ...{ group, rules, price, checked, right, pages: usable.length, currency: c.currency },
    missing: complete || group === 'no' ? '' : (c.gap ?? 'Some figures are missing or not confirmed by you.'),
    years: window.map((y) => {
      const r = returns.find((x) => x.y === y);
      const cash = y.cash !== undefined && y.invest !== undefined ? y.cash - y.invest : undefined;
      return {
        ...{ year: y.year, end: fullLabel(y.day), profit: y.profit, free: cash, apart: y.apart },
        ...{ return: r?.v, atEnd: !!r?.atEnd },
        loans: y.loans !== undefined && y.equity! > 0 ? (100 * y.loans) / y.equity! : undefined,
      };
    }),
    parts: parts.map(({ p, problem, answer }) => {
      const r = c.reports[p.report];
      return {
        ...{ id: gemId(p), title: p.title, page: p.page, note: p.note, seal: gemSeal(c, p), problem, answer },
        ...{ picture: p.picture, report: r?.title ?? '', url: r?.url ?? '' },
        values: p.values.map(([y, k, printed]) => ({ year: y, name: NAMES[k], printed })),
      };
    }),
  };
}
const NAMES: Record<GemPart['values'][number][1], string> = {
  ...{ profit: 'Profit', before: 'Profit before tax', equity: 'Equity' },
  ...{ loans: 'Loans', cash: 'Cash from operations', invest: 'Investments', gains: 'One-off gains' },
  ...{ shares: 'Number of shares', audit: 'Auditor' },
};

/** The stored price, if it can be compared with the reports */
function marketOf(store: Store, t: string, c: GemCompany): Pick<Input, 'market' | 'noPrice'> {
  const rows = store.prices(t)?.rows;
  const last = rows?.at(-1);
  if (!rows || !last) return {};
  const from = c.shares?.day ?? '';
  const jump = jumps(rows).find((d) => d > from);
  if (jump) return { noPrice: `Not used: the price jumped on ${fullLabel(jump)}. It may be a split or free shares.` };
  return { market: { price: last[4], day: last[0], trading: turnover(rows) } };
}

export function gemsPage(store: Store, now: Date): GemsPage | undefined {
  const file = store.gems();
  if (!file) return;
  const limits = { ...LIMITS, ...store.gemLimits() };
  const checks = store.checks();
  const cpi = store.cpi();
  const index = Object.fromEntries(Object.entries(cpi.months).filter(([m]) => cpi.checks[m]?.answer !== 'wrong'));
  const cards = Object.entries(file.companies).map(([t, c]): GemCard => {
    const found = judge({ company: c, answers: checks[t], limits, index, ...marketOf(store, t, c) });
    return {
      ...{ t, name: c.name, sector: c.sector, business: c.business, ...found },
      notes: [...(c.kind ? [NOTES[c.kind] + (c.kindMore ? ` ${c.kindMore}` : '')] : []), ...(c.unclear ?? [])],
      stopped: !!c.stopped,
      reports: Object.values(c.reports).map((r) => [r.title, r.url]),
    };
  });
  return {
    ...{ read: fullLabel(file.read), limits, start: LIMITS, cards, left: file.left },
    history: store
      .gemHistory()
      .slice(-30)
      .reverse()
      .map((h) => ({ ...h, day: fullLabel(h.day), name: file.companies[h.t]?.name ?? h.t })),
    load: loadState(store, now, cards),
  };
}

/**
 * Prices are only loaded on Friday and Saturday, after the owner's own prices, one request for each company.
 * If the own ones are late, the newest day that exists is enough.
 */
function loadState(store: Store, now: Date, cards: GemCard[]) {
  const today = cairo(now).day;
  const left = Math.max(0, LIMIT - usedToday(store, now));
  const own = ownFirst(store, left, now);
  // Already asked for today, and the own prices did not get newer since: another request would bring the same
  const asked = (t: string) => {
    const loaded = store.prices(t)?.loaded;
    return !!loaded && cairo(new Date(loaded)).day === today && loaded >= (store.auto().loaded ?? '');
  };
  const day = own.ready ? own.day : own.due;
  const list = cards
    .filter((c) => c.group !== 'no')
    .map((c) => c.t)
    .filter((t) => (store.prices(t)?.rows.at(-1)?.[0] ?? '') < day && !asked(t));
  const weekday = new Date(today).getUTCDay();
  const room = Math.max(0, left - own.keep);
  const why = !list.length
    ? 'All prices that are needed are loaded.'
    : ![5, 6].includes(weekday)
      ? 'Prices are loaded only on Friday and Saturday, after your own.'
      : !own.ready
        ? `Your own prices come first. Those of ${fullLabel(own.due)} are not complete yet. If two tries on the same day find nothing newer, you can load here anyway.`
        : !store.key()
          ? store.noKey('No EODHD key found in the file .env.')
          : !room
            ? 'Not enough free requests are left today. Your own prices come first.'
            : '';
  const late = own.day < own.due && own.ready;
  const note = late
    ? `Your own prices of ${fullLabel(own.due)} have not arrived yet. So the newest prices that exist are used here, normally of ${fullLabel(own.day)}. Each company shows the day of its price.`
    : '';
  return { list, why, room, note };
}

/** Writes down when a company changes its group, so that the owner can see it later */
export function noteGems(store: Store, now: Date, why: string) {
  const page = gemsPage(store, now);
  if (!page) return;
  const old = store.gemHistory();
  const fresh = page.cards.flatMap((c) => {
    const last = old.findLast((h) => h.t === c.t)?.to;
    return last === c.group ? [] : [{ day: cairo(now).day, t: c.t, ...(last ? { from: last } : {}), to: c.group, why }];
  });
  if (fresh.length) store.saveGemHistory([...old, ...fresh]);
}

export async function actGems(store: Store, api: Eodhd, now: Date, body: any): Promise<string> {
  if (!store.gems()) return 'Not saved.';
  if (body?.reset === true || goodLimits(body?.limits)) {
    store.saveGemLimits(body.reset === true ? {} : { ...store.gemLimits(), ...body.limits });
    noteGems(store, now, 'limits changed');
    return body.reset === true ? 'The limits are as at the start.' : 'Saved.';
  }
  if (body?.load !== true) return 'Not saved.';
  const { list, why, room } = gemsPage(store, now)!.load;
  if (why) return why;
  const done: string[] = [];
  const failed: string[] = [];
  for (const [i, t] of list.entries()) {
    if (i >= room || !api.left()) {
      failed.push('No more free requests are left for this today.');
      break;
    }
    try {
      await loadOne(store, api, t, now, false);
      done.push(t);
    } catch (e) {
      failed.push(`${t}: ${loadProblem(e)}`);
    }
  }
  noteGems(store, now, 'new prices');
  return [`Prices loaded: ${done.length} of ${list.length}.`, ...failed].join(' ');
}
