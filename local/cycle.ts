// The economic cycle of Egypt: growth from the International Monetary Fund (one small question a week),
// newer figures entered by the owner, and every result saved for a later check.
import {
  addQuarters,
  assess,
  EGYPT,
  isQuarter,
  join,
  quarterEnd,
  quarterText,
  type CyclePage,
  type Entries,
  type Growth,
  type SavedCycle,
  type Typed,
} from '../src/calc/cycle.ts';
import { INFLATION } from '../src/settings.ts';
import { safeUrl } from '../src/calc/url.ts';
import { cairo, fullLabel } from './calendar.ts';
import type { Store } from './store.ts';

/** Gross domestic product, constant prices, pounds */
const IMF = 'https://api.imf.org/external/sdmx/2.1/data/IMF.STA,QNEA/EGY.B1GQ.Q.NSA.XDC.Q';
const SECTORS =
  'https://www.msci.com/eqb/methodology/meth_docs/MSCI_Cyclical_and_Defensive_Sectors_Indexes_Methodology_Nov22.pdf';
const HOUR = 36e5;
/** A change in a year that is larger is no growth but a break in the series */
const BREAK = 25;
type Fetch = (url: string, init: RequestInit) => Promise<Response>;
class Unusable extends Error {}

/** Reads the answer: output by quarter. Anything unexpected is refused, so that no wrong figure is used. */
export function readOutput(text: string, today: string): Growth {
  const series = text.match(/<Series\s[^>]*>/g) ?? [];
  const want = { COUNTRY: 'EGY', INDICATOR: 'B1GQ', PRICE_TYPE: 'Q', S_ADJUSTMENT: 'NSA' };
  const more = { TYPE_OF_TRANSFORMATION: 'XDC', FREQUENCY: 'Q' };
  if (
    series.length !== 1 ||
    Object.entries({ ...want, ...more }).some(([k, v]) => !series[0]!.includes(` ${k}="${v}"`))
  )
    throw new Unusable('The answer has changed and cannot be read.');
  const out: Growth = {};
  for (const [, x] of text.matchAll(/<Obs\s([^>]*)>/g)) {
    const q = x!.match(/TIME_PERIOD="([^"]*)"/)?.[1];
    const v = Number(x!.match(/OBS_VALUE="([\d.]+(?:[eE]\+?\d+)?)"/)?.[1]);
    if (isQuarter(q) && v > 0) out[q] = v;
  }
  const all = Object.keys(out).sort();
  if (all.length < 12 || quarterEnd(all.at(-1)!) > today) throw new Unusable('The answer is not complete.');
  return Object.fromEntries(all.map((q) => [q, out[q]!]));
}
export function growthOf(output: Growth): Growth {
  const out: Growth = {};
  for (const [q, v] of Object.entries(output)) {
    const old = output[addQuarters(q, -4)];
    const change = old ? (v / old - 1) * 100 : NaN;
    if (Math.abs(change) <= BREAK) out[q] = change;
  }
  return out;
}

const number = (x: unknown, min: number, max: number): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
const isDay = (x: unknown): x is string =>
  typeof x === 'string' && /^20\d\d-\d\d-\d\d$/.test(x) && new Date(x + 'T00:00Z').toJSON()?.slice(0, 10) === x;
/** Takes over only what is complete. Returns the reason if something is not. */
export function readEntry(kind: unknown, x: any, today: string): string | ((e: Entries) => void) {
  const source = typeof x?.source === 'string' ? x.source.trim() : '';
  if (!source || source.length > 120) return 'Please enter the source.';
  if (x.url && (typeof x.url !== 'string' || x.url.length > 300 || !safeUrl(x.url)))
    return 'The link must begin with https://';
  const from = { source, ...(x.url ? { url: x.url as string } : {}) };
  if (kind === 'growth' || kind === 'jobs') {
    if (!isQuarter(x.q) || quarterEnd(x.q) >= today) return 'This quarter has not ended yet.';
    if (!(kind === 'growth' ? number(x.v, -BREAK, BREAK) : number(x.v, 0, 60)))
      return 'This percentage cannot be right.';
    return (e) => (e[kind][x.q] = { v: x.v, ...from });
  }
  if (kind !== 'rate') return 'Not saved.';
  if (!isDay(x.d) || x.d > today) return 'The day of the decision is not complete or in the future.';
  if (!number(x.v, 0, 100) || !(x.by === undefined || number(x.by, -20, 20))) return 'This percentage cannot be right.';
  const entry = { d: x.d, v: x.v, ...(x.by === undefined ? {} : { by: x.by }), ...from };
  return (e) => (e.rates = [...e.rates.filter((y) => y.d !== x.d), entry].sort((a, b) => a.d.localeCompare(b.d)));
}

const numbers = (x: Record<string, Typed>): Growth => Object.fromEntries(Object.entries(x).map(([q, y]) => [q, y.v]));

/** Prepared figures: a private file. They are used only after the owner has seen and confirmed them. */
function proposal(store: Store, today: string) {
  const file = store.cycleProposed();
  const all = (['growth', 'jobs', 'rate'] as const).flatMap((kind) =>
    (Array.isArray(file[kind]) ? file[kind] : []).map((x) => ({ kind, x, save: readEntry(kind, x, today) })),
  );
  const list = all.filter((y) => typeof y.save === 'function');
  const seal = JSON.stringify(list.map((y) => [y.kind, y.x]));
  if (!list.length || store.cycle().confirmed === seal) return undefined;
  const end = Object.keys(growthOf(store.cycle().output)).at(-1) ?? '';
  // What is already there is not shown again. A click replaces an entry that differs.
  const have = store.cycle();
  const same = ({ kind, x }: (typeof list)[number]) => {
    const old = kind === 'rate' ? have.rates.find((r) => r.d === x.d) : have[kind][x.q!];
    return old?.v === x.v && old?.source === x.source!.trim() && (old && 'by' in old ? old.by : undefined) === x.by;
  };
  const fresh = list.filter((y) => !same(y));
  if (!fresh.length) return undefined;
  const older = (y: (typeof list)[number]) => y.kind === 'growth' && y.x.q! <= end;
  const text = ({ kind, x }: (typeof list)[number]) => {
    const points = Math.abs(x.by ?? 0) === 1 ? 'point' : 'points';
    const by = x.by ? `, ${x.by > 0 ? 'up' : 'down'} by ${Math.abs(x.by)} ${points}` : x.by === 0 ? ', unchanged' : '';
    const name =
      kind === 'rate'
        ? `Deposit rate, decided on ${fullLabel(x.d!)}`
        : `${kind === 'growth' ? 'Growth' : 'Unemployment'}, ${quarterText(x.q!)}`;
    return { text: `${name}: ${x.v}%${by}`, source: x.source!, ...(x.url ? { url: x.url } : {}) };
  };
  return { seal, list, texts: fresh.filter((y) => !older(y)).map(text), compare: fresh.filter(older).length };
}

export function cyclePage(store: Store, now: Date): CyclePage {
  const f = store.cycle();
  const today = cairo(now).day;
  const cpi = store.cpi();
  const index = Object.entries(cpi.months).filter(([m]) => cpi.checks[m]?.answer !== 'wrong');
  const inflation = { ...INFLATION, ...(store.settings()?.inflation ?? {}) };
  const first = growthOf(f.output);
  const { growth, ...joined } = join(first, numbers(f.growth), EGYPT);
  const wait = proposal(store, today);
  const last = Object.keys(first).at(-1);
  return {
    ...{ place: 'Egypt', rules: EGYPT, own: true, sectors: SECTORS, joined, saved: f.saved },
    input: {
      ...{
        growth,
        today,
        jobs: numbers(f.jobs),
        rates: f.rates.map(({ d, v, by }) => ({ d, v, ...(by === undefined ? {} : { by }) })),
      },
      index: Object.fromEntries(index.slice(-30)),
      ...(number(inflation.rate, -50, 500) ? { typed: { rate: inflation.rate, month: inflation.month } } : {}),
    },
    loaded: {
      source: [
        'International Monetary Fund, Quarterly National Accounts',
        'https://data.imf.org/en/datasets/IMF.STA:QNEA',
      ],
      ...(last ? { last } : {}),
      ...(f.ok ? { ok: fullLabel(cairo(new Date(f.ok)).day) } : {}),
      ...(f.error ? { error: f.error } : {}),
    },
    typed: { growth: f.growth, jobs: f.jobs, rates: f.rates },
    ...(wait ? { proposed: { list: wait.texts, compare: wait.compare, seal: wait.seal } } : {}),
  };
}

export class Cycle {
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
      const r = await this.fetch(IMF, {
        headers: { accept: 'application/xml', 'user-agent': 'EGX-Desk (personal use)' },
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw new Unusable(`The source answered with an error (${r.status}).`);
      const output = readOutput(await r.text(), cairo(this.now()).day);
      if (Object.keys(this.store.cycle().output).some((q) => !output[q]))
        throw new Unusable('Quarters that were there before are missing.');
      this.store.changeCycle((f) => {
        Object.assign(f, { output, tried: at, ok: at });
        delete f.error;
      });
    } catch (e) {
      const error = e instanceof Unusable ? e.message : 'The source could not be reached.';
      this.store.changeCycle((f) => Object.assign(f, { tried: at, error }));
    } finally {
      this.busy = false;
    }
  }
  /** Saves today's result if it differs from the last one. Saved results are never changed. */
  save() {
    const page = cyclePage(this.store, this.now());
    const a = assess(page.input, page.rules);
    if (!a.q) return;
    const round = (x?: number) => (x === undefined ? {} : +x.toFixed(2));
    const result = {
      ...{ version: page.rules.version, q: a.q, phase: a.phase ?? 'unclear', certainty: a.certainty },
      pressure: a.prices.pressure ?? 'unclear',
      ...(a.now === undefined ? {} : { now: round(a.now), before: round(a.before) }),
      ...(a.usual === undefined ? {} : { usual: round(a.usual) }),
    } as Omit<SavedCycle, 'at'>;
    const { at: _day, ...last } = page.saved.at(-1) ?? { at: '' };
    if (JSON.stringify(last) !== JSON.stringify(result))
      this.store.changeCycle((f) => f.saved.push({ at: page.input.today, ...result }));
  }
  async tick() {
    const f = this.store.cycle();
    const age = +this.now() - (Date.parse(f.tried ?? '') || 0);
    if (age > (f.error ? 12 : 7 * 24) * HOUR) await this.load();
    this.save();
  }
  start() {
    const look = () => void this.tick().catch(() => {});
    look();
    return setInterval(look, 60e3);
  }

  /** What the page asks for. Returns the message for the page. */
  act(body: any): string {
    const today = cairo(this.now()).day;
    if (body?.confirm !== undefined) {
      // Only the figures the owner has just seen
      const wait = proposal(this.store, today);
      if (!wait || wait.seal !== body.confirm) return 'Not saved.';
      this.store.changeCycle((f) => {
        for (const y of wait.list) if (typeof y.save === 'function') y.save(f);
        f.confirmed = wait.seal;
      });
      return 'Saved.';
    }
    if (body?.remove) {
      const { kind, id } = body.remove;
      const f = this.store.cycle();
      const known =
        kind === 'rate'
          ? f.rates.some((x) => x.d === id)
          : ['growth', 'jobs'].includes(kind) && isQuarter(id) && Object.hasOwn(f[kind as 'growth'], id);
      if (!known) return 'Not saved.';
      this.store.changeCycle((e) => {
        if (kind === 'rate') e.rates = e.rates.filter((x) => x.d !== id);
        else delete e[kind as 'growth'][id];
      });
      return 'Removed.';
    }
    const save = readEntry(body?.kind, body, today);
    if (typeof save === 'string') return save;
    this.store.changeCycle(save);
    return 'Saved.';
  }
}
