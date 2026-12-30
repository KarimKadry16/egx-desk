// Official consumer price indexes, one free request a day for each: Egypt from the International Monetary Fund,
// Austria from Eurostat, the statistical office of the European Union.
// The requests are the same for everybody: they contain nothing about the owner.
import { addMonths } from '../src/calc/inflation.ts';
import type { CpiPage } from '../src/data/types.ts';
import { cairo, fullLabel } from './calendar.ts';
import type { Land, Store } from './store.ts';

const EGYPT = 'https://api.imf.org/external/sdmx/2.1/data/IMF.STA,CPI/EGY.CPI._T.IX.M';
/** Harmonised index of consumer prices, all items, 2025 = 100, and its official change in a year */
const AUSTRIA =
  'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?freq=M&unit=I25&unit=RCH_A&coicop18=TOTAL&geo=AT';
const HOUR = 36e5;
type Fetch = (url: string, init: RequestInit) => Promise<Response>;
class Unusable extends Error {}

const before = (m: string, n: number) => addMonths(m, -n);

/** Reads the answer. Anything unexpected is refused, so that no wrong figure is used. */
export function readIndex(text: string, today: string): Record<string, number> {
  const series = text.match(/<Series\s[^>]*>/g) ?? [];
  const is = (k: string, v: string) => series[0]?.includes(` ${k}="${v}"`);
  if (
    series.length !== 1 ||
    ![is('COUNTRY', 'EGY'), is('INDEX_TYPE', 'CPI'), is('FREQUENCY', 'M')].every(Boolean) ||
    ![is('COICOP_1999', '_T'), is('TYPE_OF_TRANSFORMATION', 'IX')].every(Boolean)
  )
    throw new Unusable('The answer has changed and cannot be read.');
  const out: Record<string, number> = {};
  for (const [, x] of text.matchAll(/<Obs\s([^>]*)>/g)) {
    const [, y, m] = x!.match(/TIME_PERIOD="(\d{4})-M(\d\d)"/) ?? [];
    const v = Number(x!.match(/OBS_VALUE="([\d.]+)"/)?.[1]);
    if (y && m && v > 0) out[`${y}-${m}`] = v;
  }
  // Prices have never moved by more than a tenth in one month in this series
  return complete(out, today, 15);
}
function complete(out: Record<string, number>, today: string, jump: number) {
  const months = Object.keys(out).sort();
  if (months.length < 24 || months.at(-1)! > today.slice(0, 7)) throw new Unusable('The answer is not complete.');
  if (months.some((m) => out[before(m, 1)] && Math.abs(out[m]! / out[before(m, 1)]! - 1) > jump / 100))
    throw new Unusable(`The index jumps by more than ${jump}% in one month.`);
  return Object.fromEntries(months.map((m) => [m, out[m]!]));
}

/** Austria. The changes in a year that Eurostat calculated itself must fit to the index. */
export function readAustria(text: string, today: string): Record<string, number> {
  let j: any;
  try {
    j = JSON.parse(text);
  } catch {
    // refused below
  }
  const keys = (k: string) => Object.keys(j?.dimension?.[k]?.category?.index ?? {}).join();
  const months = j?.dimension?.time?.category?.index ?? {};
  const units = j?.dimension?.unit?.category?.index ?? {};
  const size = Object.keys(months).length;
  if (
    j?.id?.join() !== 'freq,unit,coicop18,geo,time' ||
    j.size?.join() !== `1,2,1,1,${size}` ||
    [keys('freq'), keys('coicop18'), keys('geo')].join('|') !== 'M|TOTAL|AT' ||
    ![0, 1].includes(units.I25) ||
    units.I25 + units.RCH_A !== 1
  )
    throw new Unusable('The answer has changed and cannot be read.');
  const out: Record<string, number> = {};
  const official: Record<string, number> = {};
  for (const [m, i] of Object.entries<number>(months)) {
    const [v, year] = [j.value[units.I25 * size + i], j.value[units.RCH_A * size + i]];
    if (!/^\d{4}-\d\d$/.test(m)) throw new Unusable('The answer has changed and cannot be read.');
    if (typeof v === 'number' && v > 0) out[m] = v;
    if (typeof year === 'number') official[m] = year;
  }
  const all = complete(out, today, 5);
  // Only the last two years: older ones were rounded on an older basis
  for (const m of Object.keys(all).slice(-24)) {
    const old = all[before(m, 12)];
    if (old && official[m] !== undefined && Math.abs((all[m]! / old - 1) * 100 - official[m]!) > 0.16)
      throw new Unusable('The index and its official change in a year do not fit together.');
  }
  return all;
}

/** The figures the owner has seen: if the source changes them, the check starts again */
export const cpiSeal = (months: Record<string, number>, m: string) => `${months[m]}|${months[before(m, 12)] ?? ''}`;

export class Cpi {
  private store: Store;
  private now: () => Date;
  private fetch: Fetch;
  private busy = false;
  private land: Land;
  constructor(store: Store, now = () => new Date(), fetch: Fetch = globalThis.fetch, land: Land = 'EG') {
    this.land = land;
    this.store = store;
    this.now = now;
    this.fetch = fetch;
  }

  async load() {
    if (this.busy) return;
    this.busy = true;
    const at = this.now().toISOString();
    try {
      const austria = this.land === 'AT';
      const r = await this.fetch(austria ? AUSTRIA : EGYPT, {
        headers: { accept: austria ? 'application/json' : 'application/xml', 'user-agent': 'EGX-Desk (personal use)' },
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw new Unusable(`The source answered with an error (${r.status}).`);
      const months = (austria ? readAustria : readIndex)(await r.text(), cairo(this.now()).day);
      const old = this.store.cpi(this.land).months;
      if (Object.keys(old).some((m) => !months[m])) throw new Unusable('Months that were there before are missing.');
      this.store.changeCpi((f) => {
        f.months = months;
        f.tried = f.ok = at;
        delete f.error;
      }, this.land);
    } catch (e) {
      const error = e instanceof Unusable ? e.message : 'The source could not be reached.';
      this.store.changeCpi((f) => Object.assign(f, { tried: at, error }), this.land);
    } finally {
      this.busy = false;
    }
  }
  private age = () => +this.now() - (Date.parse(this.store.cpi(this.land).tried ?? '') || 0);
  async tick() {
    // Only for owners who have entered something that needs this index
    const s = this.store.settings();
    const metals = Array.isArray(s?.metals) ? s.metals : [];
    const needed =
      this.land === 'AT'
        ? metals.some((x) => x?.cur === 'EUR')
        : Object.keys(s?.trades ?? {}).length || metals.some((x) => x?.cur === 'EGP');
    if (needed && this.age() > (this.store.cpi(this.land).error ? 4 : 24) * HOUR) await this.load();
  }
  start() {
    const look = () => void this.tick().catch(() => {});
    look();
    return setInterval(look, 60e3);
  }

  /** What the page asks for. Returns the message for the page. */
  async act(body: any): Promise<string> {
    if (body?.load === true) {
      if (this.age() < HOUR / 6) return 'The last look was less than ten minutes ago.';
      await this.load();
      return this.store.cpi(this.land).error ?? 'The newest price index is loaded.';
    }
    const { month, seal, answer, approve } = body ?? {};
    const { months } = this.store.cpi(this.land);
    if (approve !== undefined) {
      // Only the figures the owner has just seen
      const last = Object.keys(months).sort().at(-1);
      if (this.land !== 'AT' || !last || cpiSeal(months, last) !== approve) return 'Not saved.';
      this.store.changeCpi((f) => (f.approved = cairo(this.now()).day), this.land);
      return 'Saved.';
    }
    if (typeof month !== 'string' || !Object.hasOwn(months, month) || cpiSeal(months, month) !== seal)
      return 'Not saved.';
    if (!['correct', 'wrong'].includes(answer)) return 'Not saved.';
    this.store.changeCpi((f) => (f.checks[month] = { answer, seal, at: cairo(this.now()).day }), this.land);
    return 'Saved.';
  }
}

/** For the page: every month with its change in a year and the owner's answer */
export function cpiPage(store: Store, now: Date, land: Land = 'EG'): CpiPage {
  const f = store.cpi(land);
  const when = (iso: string) => fullLabel(cairo(new Date(iso)).day);
  return {
    today: cairo(now).day,
    months: Object.keys(f.months)
      .sort()
      .map((m) => {
        const seal = cpiSeal(f.months, m);
        const year = f.months[before(m, 12)];
        const check = f.checks[m];
        return {
          ...{ m, v: f.months[m]!, seal },
          ...(year ? { year: (f.months[m]! / year - 1) * 100 } : {}),
          ...(check?.seal === seal ? { answer: check.answer } : {}),
        };
      }),
    ...(f.ok ? { ok: when(f.ok) } : {}),
    ...(f.error ? { error: f.error } : {}),
    ...(f.approved ? { approved: true } : {}),
  };
}
