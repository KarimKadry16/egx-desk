// Official consumer price index of Egypt, one free request a day to the International Monetary Fund.
// The request is the same for everybody: it contains nothing about the owner.
import { addMonths } from '../src/calc/inflation.ts';
import type { CpiPage } from '../src/data/types.ts';
import { cairo, fullLabel } from './calendar.ts';
import type { Store } from './store.ts';

const ADDRESS = 'https://api.imf.org/external/sdmx/2.1/data/IMF.STA,CPI/EGY.CPI._T.IX.M';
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
  const months = Object.keys(out).sort();
  if (months.length < 24 || months.at(-1)! > today.slice(0, 7)) throw new Unusable('The answer is not complete.');
  // Prices have never moved by more than a tenth in one month in this series
  if (months.some((m) => out[before(m, 1)] && Math.abs(out[m]! / out[before(m, 1)]! - 1) > 0.15))
    throw new Unusable('The index jumps by more than 15% in one month.');
  return Object.fromEntries(months.map((m) => [m, out[m]!]));
}

/** The figures the owner has seen: if the source changes them, the check starts again */
export const cpiSeal = (months: Record<string, number>, m: string) => `${months[m]}|${months[before(m, 12)] ?? ''}`;

export class Cpi {
  private store: Store;
  private now: () => Date;
  private fetch: Fetch;
  private busy = false;
  constructor(store: Store, now = () => new Date(), fetch: Fetch = globalThis.fetch) {
    this.store = store;
    this.now = now;
    this.fetch = fetch;
  }

  async load() {
    if (this.busy) return;
    this.busy = true;
    const at = this.now().toISOString();
    try {
      const r = await this.fetch(ADDRESS, {
        headers: { accept: 'application/xml', 'user-agent': 'EGX-Desk (personal use)' },
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw new Unusable(`The source answered with an error (${r.status}).`);
      const months = readIndex(await r.text(), cairo(this.now()).day);
      const old = this.store.cpi().months;
      if (Object.keys(old).some((m) => !months[m])) throw new Unusable('Months that were there before are missing.');
      this.store.changeCpi((f) => {
        f.months = months;
        f.tried = f.ok = at;
        delete f.error;
      });
    } catch (e) {
      const error = e instanceof Unusable ? e.message : 'The source could not be reached.';
      this.store.changeCpi((f) => Object.assign(f, { tried: at, error }));
    } finally {
      this.busy = false;
    }
  }
  private age = () => +this.now() - (Date.parse(this.store.cpi().tried ?? '') || 0);
  async tick() {
    // Only for owners who have entered purchases or dividends
    if (
      Object.keys(this.store.settings()?.trades ?? {}).length &&
      this.age() > (this.store.cpi().error ? 4 : 24) * HOUR
    )
      await this.load();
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
      return this.store.cpi().error ?? 'The newest price index is loaded.';
    }
    const { month, seal, answer } = body ?? {};
    const { months } = this.store.cpi();
    if (typeof month !== 'string' || !Object.hasOwn(months, month) || cpiSeal(months, month) !== seal)
      return 'Not saved.';
    if (!['correct', 'wrong'].includes(answer)) return 'Not saved.';
    this.store.changeCpi((f) => (f.checks[month] = { answer, seal, at: cairo(this.now()).day }));
    return 'Saved.';
  }
}

/** For the page: every month with its change in a year and the owner's answer */
export function cpiPage(store: Store, now: Date): CpiPage {
  const f = store.cpi();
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
  };
}
