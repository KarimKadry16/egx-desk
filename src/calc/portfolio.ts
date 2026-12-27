import type { Holdings } from '../data/types';

/** Value and cost of each holding, largest first. From the sixth on they are added up as "Other". */
export function portfolio(watch: string[], hold: Holdings, price: (t: string) => number | undefined) {
  const rows = watch
    .filter((t) => price(t) != null && hold[t]?.[0]! > 0)
    .map((t) => ({ t, v: hold[t]![0]! * price(t)!, c: hold[t]![0]! * hold[t]![1]! }));
  const sum = (a: typeof rows, k: 'v' | 'c') => a.reduce((x, r) => x + r[k], 0);
  const V = sum(rows, 'v');
  const C = sum(rows, 'c');
  const sorted = [...rows].sort((a, b) => b.v - a.v);
  const show = sorted.slice(0, 5);
  const rest = sorted.slice(5);
  if (rest.length) show.push({ t: 'Other', v: sum(rest, 'v'), c: sum(rest, 'c') });
  return { rows, show, V, C, gain: C ? (V / C - 1) * 100 : 0 };
}
