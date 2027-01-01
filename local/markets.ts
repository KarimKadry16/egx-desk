// World prices of gold, silver and Brent oil, and two exchange rates.
// EODHD: one request a day for each price, always after the owner's shares, the index and Hidden gems.
// European Central Bank (euro) and U.S. Energy Information Administration (Brent, only if EODHD has none):
// free official files without a key. The requests are the same for everybody.
import type { DayValue, MarketPrices, Markets as Page, Source } from '../src/data/types.ts';
import { EVENING, nextStep, ownFirst, type Auto } from './auto.ts';
import { addDays, cairo, fullLabel } from './calendar.ts';
import { LoadError, type Eodhd } from './eodhd.ts';
import { gemsPage } from './gems.ts';
import { loadNeeds, loadProblem } from './load.ts';
import { LIMIT, type Store } from './store.ts';

const SYMBOLS = { gold: 'XAUUSD', silver: 'XAGUSD', pound: 'USDEGP', brent: 'XBRUSD' } as const;
type Paid = keyof typeof SYMBOLS;
const IDS = Object.keys(SYMBOLS) as Paid[];
const NAMES: Record<Paid, string> = { gold: 'Gold', silver: 'Silver', pound: 'Pound', brent: 'Brent' };
const EODHD: Source = ['EODHD, closing prices', 'https://eodhd.com/'];
const ECB: Source = [
  'European Central Bank, euro reference rates',
  'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html',
];
const EIA: Source = [
  'U.S. Energy Information Administration, Europe Brent spot price',
  'https://www.eia.gov/dnav/pet/hist/RBRTED.htm',
];
const RATES = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml';
const HOUR = 36e5;
/** A larger move in one day is not believed until the next day confirms it */
const JUMP = 0.2;
type Fetch = (url: string, init: RequestInit) => Promise<Response>;
class Unusable extends Error {}

const weekday = (day: string) => new Date(day + 'T00:00Z').getUTCDay();
const lastWeekday = (day: string) => {
  while ([0, 6].includes(weekday(day))) day = addDays(day, -1);
  return day;
};
const utc = (now: Date) => now.toISOString().slice(0, 10);
/** Last day whose world prices should exist: complete at midnight in Greenwich, plus some hours */
export const marketDue = (now: Date) => lastWeekday(addDays(utc(now), now.getUTCHours() < 8 ? -2 : -1));

const apart = (a: number, b: number) => Math.abs(a / b - 1) > JUMP;
/** Weekdays up to `until`, in order. Refuses what cannot be right. `held`: the newest value is not believed yet. */
export function cleanRows(list: DayValue[], until: string): { rows: DayValue[]; held: boolean } {
  const wrong = ([d, v]: DayValue, i: number) =>
    !/^\d{4}-\d\d-\d\d$/.test(d) || typeof v !== 'number' || !(v > 0 && isFinite(v)) || (i && d <= list[i - 1]![0]);
  if (list.some(wrong)) throw new Unusable('The answer has changed and cannot be read.');
  const rows = list.filter(([d]) => d <= until && ![0, 6].includes(weekday(d)));
  const jump = (i: number) => i > 0 && i < rows.length && apart(rows[i]![1], rows[i - 1]![1]);
  if (rows.some((_, i) => jump(i) && jump(i + 1)))
    throw new Unusable('Not used, because one price is far away from the days around it.');
  const held = jump(rows.length - 1);
  return { rows: held ? rows.slice(0, -1) : rows, held };
}

/** Dollars for one euro, from the file of the European Central Bank */
export function readEuro(text: string): DayValue[] {
  if (!text.includes('European Central Bank')) throw new Unusable('The answer has changed and cannot be read.');
  const out = text.split('<Cube time="').flatMap((part, i): DayValue[] => {
    const rate = Number(part.match(/currency="USD" rate="([\d.]+)"/)?.[1]);
    return i && rate > 0 ? [[part.slice(0, 10), rate]] : [];
  });
  if (out.length < 20) throw new Unusable('The answer is not complete.');
  return out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Brent from the official table: one row for each week, Monday to Friday. An empty cell has no price. */
export function readBrent(text: string, from: string): DayValue[] {
  if (!text.includes('Europe Brent Spot Price FOB  (Dollars per Barrel)') || !/Mon.*\s.*Tue.*\s.*Wed/.test(text))
    throw new Unusable('The answer has changed and cannot be read.');
  const out: DayValue[] = [];
  for (const row of text.split('<tr>')) {
    const [, y, m, d] = row.match(/'B6'>(?:&nbsp;)*(\d{4}) ([A-Z][a-z]{2})-\s*(\d{1,2}) to /) ?? [];
    if (!y || !m || !d) continue;
    const monday = `${y}-${String(MONTHS.indexOf(m) + 1).padStart(2, '0')}-${d.padStart(2, '0')}`;
    if (monday < from) continue;
    const cells = [...row.matchAll(/'B3'>([^<]*)</g)].map((x) => x[1]!.trim());
    if (weekday(monday) !== 1 || cells.length !== 5) throw new Unusable('The answer has changed and cannot be read.');
    cells.forEach((x, i) => /^\d+(\.\d+)?$/.test(x) && out.push([addDays(monday, i), +x]));
  }
  if (out.length < 200) throw new Unusable('The answer is not complete.');
  return out;
}

const lastOf = (rows: DayValue[] | undefined) => rows?.at(-1)?.[0] ?? '';

/** Which prices are needed now, and why they have to wait. Sends nothing. */
export function marketsState(store: Store, left: number, now: Date): { list: Paid[]; why: string } {
  const files = store.markets();
  const due = marketDue(now);
  let list = IDS.filter((id) => {
    const f = files[id];
    // One question a day, also after a failure
    return !f?.none && lastOf(f?.rows) < due && f?.tried?.slice(0, 10) !== utc(now);
  });
  if (!list.length) return { list, why: '' };
  if (!store.key()) return { list, why: store.noKey('No EODHD key was found in the file .env.') };
  const weekend = [5, 6].includes(weekday(cairo(now).day));
  const gems = weekend && store.gems() ? (gemsPage(store, now)?.load.list.length ?? 0) : 0;
  const own = ownFirst(store, left, now);
  const step = nextStep(store, left, now);
  // The very first questions show whether the free plan has these prices. They wait for a quiet day.
  if (store.gems() && (!weekend || !own.ready || gems)) {
    const known = list.filter((id) => files[id]?.rows.length);
    if (!known.length)
      return {
        list,
        why:
          weekend && !own.ready
            ? `The first test waits for your own prices of ${fullLabel(own.due)}. If two tries on the same day find nothing newer, it starts anyway.`
            : 'The first test is on a Friday or Saturday, after your own prices and Hidden gems.',
      };
    // A price that failed on the day of the test does not hold up the others
    list = known;
  }
  if (step.why === 'go') return { list, why: 'Your own prices come first.' };
  // What the owner's prices can still need today, with all tries
  const midnight = Date.parse(addDays(utc(now), 1) + 'T00:00Z');
  const later = !!step.next && +step.next < midnight;
  const kept =
    weekend && own.ready && step.why !== 'requests'
      ? own.keep
      : step.why === 'off'
        ? loadNeeds(store, now)
        : step.why === 'requests'
          ? LIMIT
          : later
            ? store.watchlist().length + 1 + EVENING
            : 0;
  if (left < list.length + kept + gems)
    return { list, why: 'Not enough free requests are left today. Your own prices come first.' };
  return { list, why: '' };
}

export class Markets {
  private store: Store;
  private api: Eodhd;
  private auto: Auto;
  private now: () => Date;
  private fetch: Fetch;
  private reading = false;
  constructor(store: Store, api: Eodhd, auto: Auto, now = () => new Date(), fetch: Fetch = globalThis.fetch) {
    this.store = store;
    this.api = api;
    this.auto = auto;
    this.now = now;
    this.fetch = fetch;
  }

  /** The prices from EODHD. The caller has made sure that nothing else is loading. */
  async load(): Promise<string[]> {
    const now = this.now();
    const { list, why } = marketsState(this.store, this.api.left(), now);
    if (why) return [why];
    if (!list.length) return ['These prices are up to date, or were already asked for today.'];
    const out: string[] = [];
    let done = 0;
    for (const id of list) {
      const tried = now.toISOString();
      try {
        const found = await this.api.market(SYMBOLS[id], addDays(utc(now), -366));
        if (!found.length) throw new LoadError('EODHD has no prices for this.', false, false, 404);
        const { rows, held } = cleanRows(found, addDays(utc(now), -1));
        if (!rows.length) throw new Unusable('EODHD sent no usable price.');
        this.store.changeMarket(id, (f) => {
          const old = f.rows.filter((r) => r[0] < rows[0]![0]);
          Object.assign(f, { rows: [...old, ...rows], tried, error: held ? HELD : undefined });
        });
        done++;
      } catch (e) {
        const none = e instanceof LoadError && [403, 404].includes(e.status);
        const error = e instanceof Unusable ? e.message : loadProblem(e);
        out.push(`${NAMES[id]}: ${none ? NONE : error}`);
        this.store.changeMarket(id, (f) => {
          // A price that was there before is not gone for ever after one refusal
          Object.assign(f, { tried, error, ...(none && !f.rows.length ? { none: utc(now) } : {}) });
        });
        if (e instanceof LoadError && e.stop && !none) break;
      }
    }
    // EODHD has just said that it has no Brent price: the official table follows at once
    if (this.store.markets().brent?.none && !this.store.markets().brent?.official) await this.free();
    return [`Loaded: ${done} of ${list.length} prices.`, ...out];
  }

  /** The two official files without a key: a new look after a day, after a failure or a missing day after four hours */
  async free() {
    if (this.reading) return;
    this.reading = true;
    try {
      const now = this.now();
      const { euro, brent } = this.store.markets();
      const age = (tried?: string) => +now - (Date.parse(tried ?? '') || 0);
      // The rates of a day appear at about 16:00 in Frankfurt
      const due = lastWeekday(now.getUTCHours() < 16 ? addDays(utc(now), -1) : utc(now));
      if ((euro?.error || lastOf(euro?.rows) < due) && age(euro?.tried) > 4 * HOUR) {
        const r = await this.read(RATES, 'application/xml', readEuro);
        this.store.changeMarket('euro', (f) => {
          const start = r.rows?.[0]?.[0] ?? '';
          if (r.rows) f.rows = [...f.rows.filter((x) => x[0] < start), ...r.rows];
          Object.assign(f, { tried: now.toISOString(), error: r.error });
        });
      }
      if (brent?.none && age(brent.official?.tried) > (brent.official?.error ? 4 : 24) * HOUR) {
        const from = addDays(utc(now), -400);
        const r = await this.read(EIA[1], 'text/html', (text) => readBrent(text, from));
        this.store.changeMarket('brent', (f) => {
          if (r.rows) f.rows = r.rows;
          f.official = { tried: now.toISOString(), ...(r.error ? { error: r.error } : {}) };
        });
      }
    } finally {
      this.reading = false;
    }
  }
  private async read(url: string, accept: string, change: (text: string) => DayValue[]) {
    try {
      const r = await this.fetch(url, {
        headers: { accept, 'user-agent': 'EGX-Desk (personal use)' },
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw new Unusable(`The source answered with an error (${r.status}).`);
      const { rows, held } = cleanRows(change(await r.text()), utc(this.now()));
      return { rows, error: held ? HELD : undefined };
    } catch (e) {
      return { error: e instanceof Unusable ? e.message : 'The source could not be reached.' };
    }
  }

  async tick() {
    await this.free();
    if (this.auto.busy || !this.store.auto().on) return;
    const { list, why } = marketsState(this.store, this.api.left(), this.now());
    if (!list.length || why) return;
    this.auto.busy = true;
    try {
      // Asks only for the address of EODHD, so that a computer without internet loses no request
      if (await this.auto.isOnline()) await this.load();
    } finally {
      this.auto.busy = false;
    }
  }
  start() {
    const look = () => void this.tick().catch(() => {});
    look();
    return setInterval(look, 60e3);
  }
}
const HELD = 'The newest price moved by more than 20% in one day. It is not used until the next day confirms it.';
const NONE = 'Your free EODHD plan does not include this price.';

/** For the page */
export function marketsPage(store: Store, left: number, now: Date): Page {
  const files = store.markets();
  const { list, why } = marketsState(store, left, now);
  const due = marketDue(now);
  const price = (id: Paid): MarketPrices => {
    const f = files[id];
    const rows = f?.rows ?? [];
    if (f?.none && id === 'brent') {
      const { error } = f.official ?? {};
      const late = rows.length && lastOf(rows) < addDays(utc(now), -12);
      return {
        ...{ rows, source: EIA, note: 'Spot price. It is published once a week, so it is some days old.' },
        ...(rows.length ? {} : { missing: error ?? 'Not loaded yet.' }),
        ...(rows.length && (error || late) ? { old: error ?? 'The source has published nothing newer.' } : {}),
      };
    }
    if (!rows.length)
      return {
        ...{ rows, source: EODHD },
        missing: f?.none
          ? `${NONE} Another free source is needed first.`
          : f?.error || why || 'Not loaded yet. The program is about to do it.',
      };
    const old =
      lastOf(rows) < due
        ? f?.error ||
          (list.includes(id) ? why || 'A newer one is loaded soon.' : 'No newer one was there at the last look.')
        : undefined;
    return { rows, source: EODHD, ...(old ? { old } : {}) };
  };
  const { rows = [], error } = files.euro ?? {};
  return {
    ...{ gold: price('gold'), silver: price('silver'), brent: price('brent'), pound: price('pound') },
    euro: {
      ...{ rows, source: ECB },
      ...(rows.length ? (error ? { old: error } : {}) : { missing: error ?? 'Not loaded yet.' }),
    },
    load: { count: list.length, why },
  };
}
