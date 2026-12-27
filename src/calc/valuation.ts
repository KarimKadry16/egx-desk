import type { Stock } from '../data/types';
import type { Assumptions } from '../settings';

/** [year, growth or return on equity, owner earnings or excess profit, required return, worth today] */
export type ValueRow = [year: number, rate: number, amount: number, required: number, today: number];
type Figures = Partial<Pick<Stock, 'bank' | 'bv' | 'roe' | 'b' | 'wait'>> & { g?: number };

/**
 * Discounted owner earnings, or for banks book value plus excess return.
 * Growth holds for five years and then falls to the long-term rate; the required return falls over ten years.
 * `change.dg` shifts the growth rate, for the table "If the assumptions are wrong".
 */
export function value(s: Figures, settings: Assumptions, change: Partial<Assumptions> & { dg?: number } = {}) {
  const a = { ...settings, ...change };
  const dg = change.dg || 0;
  const r0 = a.r0 / 100;
  const r1 = Math.min(a.r1, a.r0) / 100;
  const gt = Math.min(a.gt / 100, r1 - 0.02);
  const g = s.g! + dg;
  const rows: ValueRow[] = [];
  let d = 1;
  let v = 0;
  // The growth rate of this company is not approved yet
  if (s.wait) return { v: null, rows };
  if (s.bank) {
    // A bank without book value or return on equity has no model value
    if (s.bv == null || s.roe == null) return { v: null, rows };
    let b = s.bv;
    v = b;
    for (let y = 1; y <= 10; y++) {
      const r = r0 + ((r1 - r0) * (y - 1)) / 9;
      const q = s.roe / 100 + ((0.2 - s.roe / 100) * (y - 1)) / 9 + dg / 2;
      d *= 1 + r;
      const e = (q - r) * b;
      v += e / d;
      rows.push([y, q, e, r, e / d]);
      b *= 1 + q * 0.66;
    }
    return { v: v + ((0.2 + dg / 2 - r1) * b) / (r1 - gt) / d, rows };
  }
  if (!(s.b! > 0)) return { v: null, rows };
  let c = s.b!;
  for (let y = 1; y <= 10; y++) {
    const q = y < 6 ? g : g + ((gt - g) * (y - 5)) / 5;
    const r = r0 + ((r1 - r0) * (y - 1)) / 9;
    c *= 1 + q;
    d *= 1 + r;
    v += c / d;
    rows.push([y, q, c, r, c / d]);
  }
  return { v: v + (c * (1 + gt)) / (r1 - gt) / d, rows };
}

/** Compares the price with the limits the owner sets. It is not a recommendation. */
export function signal(
  s: { p: number },
  v: number | null,
  a: Assumptions,
): [text: string, colour: string, low?: number, high?: number] {
  if (!v) return ['No model value', 'var(--dim)'];
  const lo = v * (1 - a.mos / 100);
  const hi = v * (1 + a.up / 100);
  if (s.p <= lo) return ['At or below my lower limit', 'var(--good)', lo, hi];
  if (s.p >= hi) return ['At or above my upper limit', 'var(--low)', lo, hi];
  return ['Between my limits', 'var(--mid)', lo, hi];
}
