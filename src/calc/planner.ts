import type { Company, Stock } from '../data/types';
import type { GroupLines, PlanSettings, Side } from '../settings';
import { kind, type Group } from './groups.ts';
import { above } from './scores.ts';

export type Listed = Company & { p: number };
export type Chosen = Listed & { G: Side };
/** price change and dividend, both as a part of the price */
type Case = [price: number, dividend: number];
export type CaseName = 'weak' | 'mid' | 'strong';
export const CASES: CaseName[] = ['weak', 'mid', 'strong'];

/** Dividend above earnings or above free cash flow */
export const badDividend = (s: Stock | undefined) =>
  !!s && s.dps != null && (above(s.dps, s.eps ?? 0) || above(s.dps, s.fcf ?? 1e9));

/** Why the owner's rules leave a company out. Empty if it passes. */
export function leftOut(c: Company, s: Stock | undefined, pl: PlanSettings, lines: GroupLines): string[] {
  if (s?.missing) return [s.missing];
  if (!c.p) return ['No price.'];
  const q = kind(c, lines);
  if (!q) return ['Growth and dividend are missing or not positive.'];
  return [
    ...(q.lean ? [`Below both lines: growth ${lines.g}%, dividend yield ${lines.y}%.`] : []),
    ...(c.m == null ? ['Company size not known.'] : c.m >= pl.size ? [] : [`Smaller than EGP ${pl.size} billion.`]),
    ...(pl.avoid && badDividend(s)
      ? [`Dividend above ${above(s!.dps!, s!.eps ?? 0) ? 'earnings' : 'free cash flow'}.`]
      : []),
  ];
}

/** Companies that pass the owner's rules, sorted by them. Those that only lean to a group are left out. */
export function planList(all: Company[], stocks: Record<string, Stock>, pl: PlanSettings, lines: GroupLines) {
  const ok = all
    .filter((c) => !leftOut(c, stocks[c.t], pl, lines).length)
    .map((c) => ({ ...c, q: kind(c, lines) }) as Listed & { q: Group });
  const by = (k: string) => (a: Company, b: Company) => {
    if (k === 'pe') return (a.pe ?? 1e9) - (b.pe ?? 1e9);
    const key = k as 'm' | 'g' | 'y';
    return (b[key] ?? -1e9) - (a[key] ?? -1e9);
  };
  return {
    G: ok.filter((c) => c.q.k !== 'Income').sort(by(pl.rg)),
    I: ok.filter((c) => c.q.k !== 'Growth').sort(by(pl.ri)),
  };
}

/** "Fill with the top matches": income first, no company twice. `skip`: companies the owner can only tick by hand. */
export function planFill(
  lists: ReturnType<typeof planList>,
  pl: PlanSettings,
  skip: (t: string) => boolean = () => false,
): PlanSettings['pick'] {
  const out: PlanSettings['pick'] = [];
  for (const G of ['I', 'G'] as const) {
    const sectors = new Set<string>();
    let n = 0;
    for (const c of lists[G]) {
      if (n >= pl.n) break;
      if (skip(c.t) || out.some((x) => x.t === c.t) || (pl.sec && sectors.has(c.sec))) continue;
      sectors.add(c.sec);
      out.push({ t: c.t, G });
      n++;
    }
  }
  return out;
}

/**
 * One-year cases per company. Weak: no profit growth, price falls by `fall` %, half the dividend.
 * Middle: half the forecast growth, full dividend. Strong: full forecast growth up to 40%, full dividend.
 * A forecast decline counts in full in every case.
 */
export function cases(c: Pick<Company, 'g' | 'y'>, fall: number): Record<CaseName, Case> {
  const g = c.g ?? 0;
  const y = (c.y ?? 0) / 100;
  const neg = Math.min(g, 0) / 100;
  return {
    weak: [(1 + neg) * (1 - fall / 100) - 1, y / 2],
    mid: [g > 0 ? g / 200 : neg, y],
    strong: [g > 0 ? Math.min(g, 40) / 100 : neg, y],
  };
}

/** One company with more than this part of the amount gets a warning, %. Approved by the owner. */
export const LARGE_SHARE = 25;

/** Split of the amount into whole shares, and the result of the three cases */
export function planResult(chosen: Chosen[], pl: PlanSettings) {
  const nG = chosen.filter((c) => c.G === 'G').length;
  const nI = chosen.length - nG;
  const rows = chosen
    .map((c) => {
      const base = c.G === 'G' ? pl.gp / nG : (100 - pl.gp) / nI;
      const w = pl.w[c.t] ?? base;
      const n = Math.floor((pl.amt * w) / 100 / c.p + 1e-9);
      return { ...c, w, n, v: n * c.p, k: cases(c, pl.fall) };
    })
    .sort((a, b) => (a.G === b.G ? b.w - a.w : a.G === 'G' ? -1 : 1));
  const result = (k: CaseName) => {
    const pr = rows.reduce((a, x) => a + x.v * x.k[k][0], 0);
    const dv = rows.reduce((a, x) => a + x.v * x.k[k][1], 0);
    return { pr, dv, end: pl.amt + pr + dv, pc: pl.amt ? ((pr + dv) / pl.amt) * 100 : 0 };
  };
  const cash = pl.amt - rows.reduce((a, x) => a + x.v, 0);
  return {
    ...{ rows, nG, nI, cash },
    /** what the cash would earn at the deposit interest. The three cases do not contain it. */
    interest: (Math.max(cash, 0) * pl.dep) / 100,
    tot: rows.reduce((a, x) => a + x.w, 0),
    R: { weak: result('weak'), mid: result('mid'), strong: result('strong') },
    dep: pl.amt * (1 + pl.dep / 100),
    goal: pl.amt * (1 + pl.goal / 100),
  };
}
