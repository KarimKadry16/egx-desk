import type { Stock } from '../data/types';

const clamp = (x: number | null) => (x == null || !isFinite(x) ? null : Math.max(0, Math.min(100, Math.round(x))));

/** More than, but a difference of up to 1% counts as equal: it only comes from rounding */
export const above = (a: number, b: number) => a > b + Math.abs(b) * 0.01;

/** Five scores from 0 to 100. The total is their average and needs at least three of them. */
export function scores(s: Pick<Stock, 'p' | 'eps' | 'grow' | 'roe' | 'de' | 'dps'>) {
  const eps = s.eps ?? 0;
  const o = {
    value: eps > 0 ? clamp(100 - (s.p / eps - 4) * 6) : null,
    growth: s.grow == null ? null : clamp(40 + s.grow * 0.8),
    quality: s.roe ? clamp(s.roe * 2.2) : null,
    safety: s.de == null ? null : clamp(100 - s.de * 45),
    ret: s.dps == null ? null : clamp((s.dps / s.p) * 700 - (above(s.dps, eps) ? 30 : 0)),
  };
  const known = Object.values(o).filter((x) => x != null);
  const all = known.length > 2 ? Math.round(known.reduce((a, b) => a + b) / known.length) : null;
  return { ...o, n: known.length, all };
}
