// The owner's own figures beside the questions of the economic cycle. Every rule here exists elsewhere in the
// program already, except the reserve in months and the owner's own limit for a sector.
import type { Stock } from '../data/types';
import type { Assumptions, OwnCycle } from '../settings';
import { badDividend, LARGE_SHARE } from './planner.ts';
import { above } from './scores.ts';
import type { Index } from './real';
import { addMonths } from './inflation.ts';
import { outlook } from './valuation.ts';

/** One company of the owner: with its value if there is a price */
export interface Mine {
  t: string;
  s?: Stock;
  value?: number;
}
/** `yes` meets the question, `no` does not, `gaps` says for each other company what is missing */
export interface Found {
  yes: { t: string; text?: string }[];
  no: string[];
  gaps: { t: string; why: string }[];
}
type Judge = (s: Stock) => boolean | string | { yes: string };
function sort(list: Mine[], judge: Judge): Found {
  const out: Found = { yes: [], no: [], gaps: [] };
  for (const { t, s } of list) {
    const x = !s
      ? 'no price is loaded yet'
      : s.missing
        ? (s.short ?? 'its company figures cannot be used yet')
        : judge(s);
    if (typeof x === 'string') out.gaps.push({ t, why: x });
    else if (x === false) out.no.push(t);
    else out.yes.push({ t, ...(x === true ? {} : { text: x.yes }) });
  }
  return out;
}

/**
 * For comparisons inside one report: debt with equity, dividend with profit, profit with the year before. There a
 * report in another currency is as good as one in pounds. A model value never uses this.
 */
const within = (list: Mine[]): Mine[] =>
  list.map((x) => {
    if (!x.s?.missing || !x.s.inside) return x;
    const { missing: _, ...s } = x.s;
    return { ...x, s: { ...s, ...s.inside } };
  });
/** "in US dollars", beside a figure */
const money = (s: Stock) => (s.missing === undefined && s.inside?.cur ? `in ${s.inside.cur}` : '');
const join = (...x: string[]) => x.filter(Boolean).join(', ');

/** More debt than the limit of "Compare my stocks". The debt of banks is not comparable. */
export const debt = (list: Mine[], limit: number) =>
  sort(within(list), (s) =>
    s.bank
      ? 'the debt of a bank is not comparable'
      : s.de == null
        ? (s.open?.debt ?? 'no confirmed figure for debt')
        : s.de > limit && { yes: join(s.de.toFixed(2), money(s)) },
  );

/** Paid a dividend above earnings or above free cash flow: the rule of the planner */
export function dividends(all: Mine[]) {
  const list = within(all);
  const found = sort(
    list.filter(({ s }) => s?.dps !== 0),
    (s) => {
      if (s.dps == null) return s.open?.dps ?? 'no confirmed dividend';
      if (s.eps == null) return s.open?.eps ?? 'no confirmed earnings';
      const bad = badDividend(s);
      if (!bad && !s.bank && s.fcf == null)
        return `covered by profit${money(s) && ` (${money(s)})`}, but free cash flow is not known${s.open?.fcf ? `: ${s.open.fcf}` : ''}`;
      return bad && { yes: join(above(s.dps, s.eps) ? 'above earnings' : 'above free cash flow', money(s)) };
    },
  );
  return { ...found, none: list.filter(({ s }) => s?.dps === 0).map((x) => x.t) };
}

/** The newest checked profit against the same time one year before */
const compared = (list: Mine[], is: (now: number, before: number) => boolean) =>
  sort(within(list), (s) => {
    const r = s.result;
    if (!r) return s.open?.profit ?? 'no checked profit to compare with one year before';
    return is(r.now, r.before) && { yes: join(r.period, money(s)) };
  });
export const profit = (list: Mine[]) => compared(list, (now, before) => now > before);
export const worse = (list: Mine[]) => compared(list, (now, before) => now < before);

/**
 * How much prices rose between a period and the same months one year before, in %: the average of the price index of
 * these months. Nothing if one month is missing: it is never estimated.
 */
export function inflation(from: string, to: string, index: Index) {
  const months: string[] = [];
  for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = addMonths(m, 1)) months.push(m);
  const sum = (shift: number) => months.reduce((a, m) => a + (index[addMonths(m, shift)] ?? NaN), 0);
  const x = (sum(0) / sum(-12) - 1) * 100;
  return months.length && isFinite(x) ? x : undefined;
}
const percent = (x: number) => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(1)}%`;
/** Profit that grew by more than prices. Profits in another currency do not fit to the inflation of Egypt. */
export const real = (list: Mine[], index: Index) =>
  sort(within(list), (s) => {
    const r = s.result;
    if (!r) return s.open?.profit ?? 'no checked profit to compare with one year before';
    if (s.inside?.cur) return `profit in ${s.inside.cur}, so Egyptian inflation does not fit`;
    if (!(r.before > 0)) return 'a loss one year before, so there is no percentage';
    if (!r.from || !r.to) return 'the first day of the period is not known';
    const rise = inflation(r.from, r.to, index);
    if (rise === undefined) return 'the price index has no figure yet for a month that is needed';
    const grow = (r.now / r.before - 1) * 100;
    return grow > rise && { yes: `${percent(grow)}, prices ${percent(rise)}` };
  });
/** Companies counted although their figures cannot be used beside a price */
export const fromInside = (list: Mine[]) =>
  list.flatMap(({ t, s }) => (s?.missing && s.inside ? [{ t, ...s.inside }] : []));

export const signalOf = (s: Stock, a: Assumptions) => {
  const { main, signal, uncertain } = outlook(s, a);
  return !main.v ? 'no model value' : uncertain ? 'the signal is uncertain' : signal[0];
};
export const SIGNALS = ['At or below my lower limit', 'At or above my upper limit', 'Between my limits'];
/** At or above the upper limit */
export const dear = (list: Mine[], a: Assumptions) =>
  sort(list, (s) => {
    const x = signalOf(s, a);
    return SIGNALS.includes(x) ? x === SIGNALS[1] : x;
  });
/** At or below the lower limit, and profit not falling */
export const cheap = (list: Mine[], a: Assumptions) =>
  sort(list, (s) => {
    const x = signalOf(s, a);
    if (!SIGNALS.includes(x)) return x;
    if (x !== SIGNALS[0]) return false;
    return s.result ? s.result.now >= s.result.before : 'at or below my lower limit, but its profit cannot be compared';
  });

export interface Part {
  name: string;
  value: number;
  /** % of all shares with a price */
  share: number;
  /** more than the limit */
  much: boolean;
}
/** Shares by company or by sector, largest first. Only companies with a price. */
export function parts(list: Mine[], limit: { company: number } | { sector: number }): Part[] {
  const sum = new Map<string, number>();
  for (const { t, s, value } of list) {
    if (!s || !value) continue;
    const name = 'company' in limit ? t : s.sec;
    sum.set(name, (sum.get(name) ?? 0) + value);
  }
  const all = [...sum.values()].reduce((a, b) => a + b, 0);
  return [...sum]
    .map(([name, value]) => {
      const share = (value / all) * 100;
      // One company: above the limit of the planner. A sector: from the owner's own limit on.
      return { name, value, share, much: 'company' in limit ? share > limit.company : share >= limit.sector - 1e-9 };
    })
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
}
export const companies = (list: Mine[]) => parts(list, { company: LARGE_SHARE });

/** How many months the reserve lasts, and what is still to enter */
export function reserve({ cash, spend, months }: OwnCycle) {
  const missing = [
    cash === undefined && 'cash reserve',
    !spend && 'monthly expenses',
    months === undefined && 'target in months',
  ].filter((x): x is string => !!x);
  const last = cash !== undefined && spend ? cash / spend : undefined;
  return { last, missing, full: last === undefined || months === undefined ? undefined : last >= months - 1e-9 };
}

/**
 * How the sectors of the Egyptian exchange usually behave, after the method of MSCI. Sectors that contain very
 * different companies are left out: for them the page says that there is no general pattern.
 */
const STRONG =
  /^(banks|basic resources|building materials|contracting|industrial goods|non-bank financial|real estate|travel|it,|paper|shipping|textile)/i;
const STEADY = /^(food|health|utilities|energy)/i;
export const reacts = (sector: string) =>
  STRONG.test(sector) ? 'strongly' : STEADY.test(sector) ? 'more steadily' : undefined;

export const FIELDS = { cash: [0, 1e12], spend: [0, 1e12], months: [0, 120], sector: [1, 100] } as const;
/** Takes over one field. An empty one is deleted, only the limit of a sector always has a number. */
export function setOwn(x: OwnCycle, k: string, text: string): string {
  if (!Object.hasOwn(FIELDS, k)) return 'Not found.';
  const key = k as keyof typeof FIELDS;
  if (text.trim() === '') {
    if (key === 'sector') return 'Enter a number from 1 to 100.';
    delete x[key];
    return '';
  }
  const [min, max] = FIELDS[key];
  const v = +text;
  if (!(v >= min && v <= max)) return `Enter a number from ${min} to ${max.toLocaleString('en-US')}.`;
  x[key] = v;
  return '';
}
