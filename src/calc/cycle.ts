// The phase of an economy by fixed rules. Every country brings its own figures and its own limits.
import { addMonths } from './inflation.ts';
import type { Index } from './real.ts';

/** The limits. Changing one needs the owner's approval and a new `version`, so that saved results stay comparable. */
export interface CycleRules {
  version: number;
  /** "Usual" is the median of up to `most` quarters before the last two, and needs at least `least` */
  most: number;
  least: number;
  /** points: closer than this to a limit means low certainty, closer than `tie` keeps the phase of the quarter before */
  near: number;
  tie: number;
  /** a quarter that ended longer ago says nothing about today, in months */
  old: number;
  /** price pressure: inflation in %, or its rise within a year in points. One of the two is enough. */
  high: { level: number; rise: number };
  raised: { level: number; rise: number };
  /** a rise of inflation or of the interest rate by more than this in a year speaks against a good phase, in points */
  against: number;
  /** two sources of growth are joined only if they never differ by more than this, in points */
  differ: number;
  /** reminders: days after the end of a quarter without its figure, and age of the newest interest rate */
  remind: number;
  rateDays: number;
}
export const EGYPT: CycleRules = {
  ...{
    version: 1,
    most: 20,
    least: 8,
    near: 0.3,
    tie: 0.1,
    old: 7,
    against: 5,
    differ: 0.3,
    remind: 100,
    rateDays: 60,
  },
  high: { level: 20, rise: 8 },
  raised: { level: 10, rise: 3 },
};

/** "2026-Q3" */
export type Quarter = string;
/** Growth against the same quarter one year before, in % */
export type Growth = Record<Quarter, number>;
export const PHASES = ['Recovery', 'Upswing', 'Slowdown', 'Downturn'] as const;
export type Phase = (typeof PHASES)[number];
export type Certainty = 'high' | 'medium' | 'low';

export const isQuarter = (x: unknown): x is Quarter => typeof x === 'string' && /^20\d\d-Q[1-4]$/.test(x);
export function addQuarters(q: Quarter, n: number): Quarter {
  const i = +q.slice(0, 4) * 4 + +q.slice(6) - 1 + n;
  return `${Math.floor(i / 4)}-Q${(i % 4) + 1}`;
}
/** Its last day: "2026-09-30" */
export const quarterEnd = (q: Quarter) =>
  new Date(Date.UTC(+q.slice(0, 4), +q.slice(6) * 3, 0)).toISOString().slice(0, 10);
const daysSince = (day: string, today: string) => (Date.parse(today) - Date.parse(day)) / 864e5;

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
export function median(a: number[]) {
  const s = [...a].sort((x, y) => x - y);
  const i = s.length / 2;
  return i % 1 ? s[Math.floor(i)]! : (s[i - 1]! + s[i]!) / 2;
}
/** 0.1 + 0.2 is not exactly 0.3 in a computer: without this a difference of exactly 0.3 would count as smaller */
const less = (x: number, limit: number) => Math.abs(x) < limit - 1e-9;

export interface Step {
  q: Quarter;
  growth?: number;
  /** averages of the last two quarters and of the two before, and the usual level */
  now?: number;
  before?: number;
  usual?: number;
  /** missing: unclear, and `why` says the reason */
  phase?: Phase;
  why?: string;
  /** close to a limit, or kept from the quarter before */
  near?: boolean;
  kept?: boolean;
  /** output was smaller than one year before, two quarters in a row */
  recession?: boolean;
}
/** The phase of every quarter from the first to the last figure */
export function steps(growth: Growth, r: CycleRules): Step[] {
  const known = Object.keys(growth).filter(isQuarter).sort();
  const out: Step[] = [];
  for (let q = known[0]; q && q <= known.at(-1)!; q = addQuarters(q, 1)) {
    const v = (n: number) => growth[addQuarters(q!, -n)];
    const [a, b, c, d] = [v(0), v(1), v(2), v(3)];
    const x: Step = { q, ...(a !== undefined ? { growth: a } : {}) };
    if (a !== undefined && b !== undefined && a < 0 && b < 0) x.recession = true;
    const earlier = Array.from({ length: r.most }, (_, i) => v(i + 2)).filter((y) => y !== undefined);
    if (a === undefined || b === undefined || c === undefined || d === undefined)
      x.why = 'One of the last four quarters is missing.';
    else {
      Object.assign(x, { now: mean([a, b]), before: mean([c, d]) });
      if (earlier.length < r.least) x.why = `Fewer than ${r.least} earlier quarters are known.`;
      else {
        x.usual = median(earlier);
        const [level, move] = [x.now! - x.usual, x.now! - x.before!];
        const last = out.at(-1)?.phase;
        x.near = less(level, r.near) || less(move, r.near);
        if (less(move, r.tie)) {
          if (last) Object.assign(x, { phase: last, kept: true });
          else x.why = 'Growth did not change enough, and there is no phase before it.';
        } else if (less(level, r.near) && less(move, r.near)) x.why = 'Growth is close to both limits.';
        else x.phase = level > 0 ? (move > 0 ? 'Upswing' : 'Slowdown') : move > 0 ? 'Recovery' : 'Downturn';
      }
    }
    out.push(x);
  }
  return out;
}

export type Pressure = 'normal' | 'raised' | 'high';
export interface Prices {
  /** missing: unclear */
  pressure?: Pressure;
  month?: string;
  /** inflation in % and its change within a year in points */
  level?: number;
  rise?: number;
  why?: string;
}
const tenth = (x: number) => Math.round(x * 10) / 10;
/** Price pressure of the newest month. `typed`: a newer official figure entered by hand. */
export function prices(index: Index, r: CycleRules, today: string, typed?: { rate: number; month: string }): Prices {
  const year = (m: string) => {
    const [a, b] = [index[m], index[addMonths(m, -12)]];
    return a && b ? (a / b - 1) * 100 : undefined;
  };
  let month = Object.keys(index).sort().at(-1) ?? '';
  let level = month ? year(month) : undefined;
  if (typed && typed.month > month && typed.month <= today.slice(0, 7)) ({ month, rate: level } = typed);
  if (level === undefined) return { why: 'No inflation of the last 12 months is known.' };
  if (addMonths(month, 4) < today.slice(0, 7)) return { month, level, why: 'The newest inflation figure is too old.' };
  const past = year(addMonths(month, -12));
  const rise = past === undefined ? undefined : tenth(level) - tenth(past);
  const is = (x: { level: number; rise: number }) => tenth(level) >= x.level || (rise ?? 0) >= x.rise - 1e-9;
  const pressure = is(r.high) ? 'high' : rise === undefined ? undefined : is(r.raised) ? 'raised' : 'normal';
  return {
    ...{ month, level },
    ...(rise === undefined ? {} : { rise }),
    ...(pressure ? { pressure } : { why: 'Inflation of one year before is not known.' }),
  };
}

/** The deposit rate of the central bank from this day on, in %. `by`: how the decision changed it, in points */
export interface RateEntry {
  d: string;
  v: number;
  by?: number;
}
const at = (list: RateEntry[], day: string) =>
  [...list]
    .sort((a, b) => a.d.localeCompare(b.d))
    .filter((x) => x.d <= day)
    .at(-1);
const yearBefore = (day: string) => `${+day.slice(0, 4) - 1}${day.slice(4)}`.replace('-02-29', '-02-28');

export interface CycleInput {
  growth: Growth;
  index: Index;
  typed?: { rate: number; month: string };
  rates: RateEntry[];
  /** unemployment in % by quarter */
  jobs: Growth;
  today: string;
}
export interface Assessment extends Omit<Step, 'q'> {
  q?: Quarter;
  certainty: Certainty;
  prices: Prices;
  rate?: RateEntry;
  /** change of the interest rate and of unemployment within a year, in points */
  rateRise?: number;
  jobs?: { q: Quarter; v: number; rise?: number };
  /** what makes it less certain, in whole sentences */
  against: string[];
  /** what the owner should enter or check */
  todo: string[];
  all: Step[];
}
/** Unemployment counts only if it is not too old */
function jobsOf(x: CycleInput, q: Quarter, r: CycleRules) {
  const old = x.jobs[addQuarters(q, -4)];
  const recent = addMonths(quarterEnd(q).slice(0, 7), r.old) >= x.today.slice(0, 7);
  return { q, v: x.jobs[q]!, ...(old === undefined || !recent ? {} : { rise: x.jobs[q]! - old }) };
}
/** Everything about today. Growth alone decides the phase, the other figures only how certain it is. */
export function assess(x: CycleInput, r: CycleRules): Assessment {
  const all = steps(x.growth, r);
  const last = all.at(-1);
  const p = prices(x.index, r, x.today, x.typed);
  const rate = at(x.rates, x.today);
  const then = at(x.rates, yearBefore(x.today));
  const rateRise = rate && then ? rate.v - then.v : undefined;
  const q = Object.keys(x.jobs).filter(isQuarter).sort().at(-1);
  const jobs = q ? jobsOf(x, q, r) : undefined;

  const base: Step = last ? { ...last } : { q: '', why: 'No growth figures are known.' };
  if (last && addMonths(quarterEnd(last.q).slice(0, 7), r.old) < x.today.slice(0, 7)) {
    delete base.phase;
    base.why = `The newest quarter ended more than ${r.old} months ago.`;
  }
  const good = base.phase === 'Upswing' || base.phase === 'Recovery';
  // Low at once, whatever the other figures say
  const low = [
    base.kept && 'Growth has hardly changed, so the phase of the quarter before was kept.',
    base.near && !base.kept && 'Growth is close to a limit. A small correction can change the phase.',
    p.pressure === 'high' && 'Price pressure is high. It can end a good phase early.',
    !p.pressure && `Price pressure is unclear. ${p.why}`,
    jobs?.rise === undefined &&
      `Unemployment ${jobs ? 'of one year before is not known, or the newest figure is too old' : 'is not entered'}.`,
    rateRise === undefined && `The interest rate ${rate ? 'of one year before ' : ''}is not entered.`,
  ].filter((s): s is string => !!s);
  const contra = [
    good && (p.rise ?? 0) > r.against && `Inflation rose by more than ${r.against} points within a year.`,
    good && (rateRise ?? 0) > r.against && `The interest rate rose by more than ${r.against} points within a year.`,
    !!base.phase && (jobs?.rise ?? 0) * (good ? 1 : -1) > 0 && 'Unemployment moved the other way.',
  ].filter((s): s is string => !!s);

  const todo: string[] = [];
  // Also a quarter that is missing in the middle
  for (let m = all[0]?.q; m && daysSince(quarterEnd(m), x.today) > r.remind; m = addQuarters(m, 1))
    if (x.growth[m] === undefined)
      todo.push(`Growth of ${quarterText(m)} is missing. The quarter ended more than ${r.remind} days ago.`);
  if (!rate) todo.push('The interest rate of the central bank is not entered yet.');
  else if (daysSince(rate.d, x.today) > r.rateDays)
    todo.push(
      `The last interest rate decision entered is more than ${r.rateDays} days old. Please check whether there was a new one.`,
    );
  return {
    ...base,
    ...(last ? {} : { q: undefined }),
    certainty: !base.phase || low.length || contra.length > 1 ? 'low' : contra.length ? 'medium' : 'high',
    prices: p,
    ...(rate ? { rate } : {}),
    ...(rateRise === undefined ? {} : { rateRise }),
    ...(jobs ? { jobs } : {}),
    ...{ against: [...low, ...contra], todo, all },
  } as Assessment;
}

const PART = ['Jan to Mar', 'Apr to Jun', 'Jul to Sep', 'Oct to Dec'];
export const quarterText = (q: Quarter) => `${PART[+q.slice(6) - 1]} ${q.slice(0, 4)}`;

/**
 * Adds figures of a second source after the end of the first one. Quarters that both have are compared:
 * if one differs by more than the limit, nothing is joined.
 */
export function join(first: Growth, second: Growth, r: CycleRules) {
  const both = Object.keys(first)
    .filter((q) => second[q] !== undefined)
    .map((q) => ({ q, by: Math.abs(first[q]! - second[q]!) }))
    .sort((a, b) => b.by - a.by);
  const most = both[0];
  const fits = !most || most.by <= r.differ + 1e-9;
  const end = Object.keys(first).sort().at(-1) ?? '';
  const later = Object.fromEntries(Object.entries(second).filter(([q]) => q > end));
  return {
    growth: fits ? { ...first, ...later } : { ...first },
    compared: both.length,
    fits,
    ...(most ? { most } : {}),
  };
}

/** One saved result. It is never changed later, so that it can be compared with corrected figures. */
export interface SavedCycle {
  at: string;
  version: number;
  q: Quarter;
  phase: Phase | 'unclear';
  certainty: Certainty;
  pressure: Pressure | 'unclear';
  now?: number;
  before?: number;
  usual?: number;
}
export const LATER = 2;
/** What today's corrected figures say about a saved quarter, after at least two more quarters */
export function check(x: SavedCycle, all: Step[]) {
  const i = all.findIndex((s) => s.q === x.q);
  return i >= 0 && all.length - 1 - i >= LATER ? (all[i]!.phase ?? 'unclear') : undefined;
}

/** A figure entered by hand, with its source */
export interface Typed {
  v: number;
  source: string;
  url?: string;
}
export type Entries = {
  growth: Record<Quarter, Typed>;
  jobs: Record<Quarter, Typed>;
  rates: (RateEntry & Omit<Typed, 'v'>)[];
};
/** Everything the page needs about one country */
export interface CyclePage {
  /** "Egypt" */
  place: string;
  rules: CycleRules;
  input: CycleInput;
  /** the source that is loaded, its last quarter, and how well the entered rates fit to it */
  loaded: { source: [string, string?]; last?: Quarter; ok?: string; error?: string };
  joined: { compared: number; fits: boolean; most?: { q: Quarter; by: number } };
  typed: Entries;
  /** prepared figures that wait for one click. `seal` is what the owner sees. */
  proposed?: { list: { text: string; source: string; url?: string }[]; compare: number; seal: string };
  saved: SavedCycle[];
  /** address of the source of the sectors */
  sectors?: string;
  /** a private copy, where figures can be entered */
  own?: boolean;
}
