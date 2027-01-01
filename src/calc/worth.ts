// "Was it worth it?": the own purchases beside the same money on the same days in the index and in a bank deposit.
// Everything is calculated, nothing is estimated: a purchase without a needed value is left out and named.
import { valueOn } from './markets';
import type { Row } from './real';

export type DayValue = [day: string, value: number];
/** A decision of the central bank: the deposit rate from this day on, and by how many points it changed */
export type Rate = { d: string; v: number; by?: number };
const DAY = 864e5;
const YEAR = 365;
const time = (d: string) => Date.parse(d + 'T00:00Z');
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((time(b) - time(a)) / DAY);

/**
 * What an amount in a bank deposit becomes. Interest of each night at the rate valid on that day, 365 days a year,
 * added to the deposit at the end of each month. Nothing if the rate of a day is not known, also if a decision
 * in between is missing: then the change does not fit to the rate before.
 */
export function deposit(amount: number, from: string, to: string, rates: Rate[]): number | undefined {
  const list = [...rates].sort((a, b) => a.d.localeCompare(b.d));
  let i = list.findLastIndex((r) => r.d <= from);
  if (i < 0) return;
  let [sum, interest] = [amount, 0];
  for (let at = time(from); at < time(to); at += DAY) {
    const next = list[i + 1];
    if (next && next.d <= dayOf(at)) {
      if (next.by !== undefined && Math.abs(next.v - next.by - list[i]!.v) > 0.005) return;
      i++;
    }
    interest += (sum * list[i]!.v) / 100 / YEAR;
    if (new Date(at + DAY).getUTCDate() === 1) [sum, interest] = [sum + interest, 0];
  }
  return sum + interest;
}

type Flow = { d: string; a: number };
/** The one yearly rate, in percent, at which all payments on their days give what came back. Nothing if there is none. */
export function yearly(flows: Flow[]): number | null {
  const first = Math.min(...flows.map((x) => time(x.d)));
  const sum = (rate: number) => flows.reduce((a, x) => a + x.a / rate ** ((time(x.d) - first) / DAY / YEAR), 0);
  let [low, high] = [1e-4, 1e3];
  if (!(sum(low) > 0) || !(sum(high) < 0)) return null;
  for (let i = 0; i < 100; i++) {
    const middle = Math.sqrt(low * high);
    if (sum(middle) > 0) low = middle;
    else high = middle;
  }
  return (low - 1) * 100;
}

/** One purchase, or the sold part of one, until `end`: the day of its price, or of the sale */
export type Held = { t: string; row: Row; end: string };
export type Result = { amount: number; pct: number; year: number | null };
export type Both = Result & { real: Result | null };
export type Side = 'price' | 'total' | 'index' | 'deposit';

type Kept = Held & { d: string; values: Partial<Record<Side, number>> };
/** Payments of one purchase in one of the four lines; in the money of the newest index month with `real` */
function flows({ row, d, end, values }: Kept, side: Side, real: boolean): Flow[] {
  const back = real ? row.real!.value / row.value : 1;
  const own = side === 'total' ? row.paid.map((x) => ({ d: x.d, a: real ? x.real! : x.a })) : [];
  // A dividend can arrive after the sale
  return [{ d, a: -(real ? row.real!.cost : row.cost) }, ...own, { d: end, a: values[side]! * back }];
}
function result(list: Kept[], side: Side, real = false): Result | null {
  if (!list.length || list.some((x) => x.values[side] === undefined)) return null;
  const all = list.flatMap((x) => flows(x, side, real));
  const cost = -all.reduce((a, x) => a + Math.min(0, x.a), 0);
  const amount = all.reduce((a, x) => a + x.a, 0);
  return { amount, pct: (amount / cost) * 100, year: heldDays(list) >= YEAR ? yearly(all) : null };
}
/** How long the money was invested on average: each purchase counts as much as it cost */
export const heldDays = (list: { row: Row; d: string; end: string }[]) =>
  list.reduce((a, x) => a + x.row.cost * daysBetween(x.d, x.end), 0) / list.reduce((a, x) => a + x.row.cost, 0);

/** The four lines for the same purchases. After inflation: only those of them for which the price index has the months. */
export function lines(list: Kept[]) {
  const real = list.filter((x) => x.row.real && x.row.value > 0);
  const both = (side: Side): Both | null => {
    const r = result(list, side);
    return r && { ...r, real: result(real, side, true) };
  };
  return {
    ...{ count: list.length, days: list.length ? heldDays(list) : 0, real: real.length },
    ...{ price: both('price'), total: both('total'), index: both('index'), deposit: both('deposit') },
  };
}
export type Lines = ReturnType<typeof lines>;

export type Out = 'date' | 'price' | 'new' | 'index' | 'deposit';
/**
 * `all`: every purchase with a date and a price. `same`: those that can be compared with the index and the deposit,
 * so that all lines are about the same money. If nothing at all can be compared with one of them, that one is missing.
 */
export function worth(held: Held[], closes: DayValue[], rates: Rate[]) {
  const out: { t: string; d?: string; why: Out }[] = [];
  const all: Kept[] = [];
  for (const x of held) {
    const { d } = x.row.buy;
    const why = x.row.why === 'price' ? 'price' : !d ? 'date' : d > x.end ? 'new' : undefined;
    if (why || !d) {
      out.push({ t: x.t, ...(d ? { d } : {}), why: why ?? 'date' });
      continue;
    }
    const [a, b] = [valueOn(closes, d)?.[1], valueOn(closes, x.end)?.[1]];
    const bank = deposit(x.row.cost, d, x.end, rates);
    all.push({
      ...{ ...x, d },
      values: {
        ...{ price: x.row.value, total: x.row.value },
        ...(a && b ? { index: (x.row.cost * b) / a } : {}),
        ...(bank === undefined ? {} : { deposit: bank }),
      },
    });
  }
  const sides = (['index', 'deposit'] as const).filter((s) => all.some((x) => x.values[s] !== undefined));
  const same = all.filter((x) => sides.every((s) => x.values[s] !== undefined));
  for (const x of all) for (const s of sides) if (x.values[s] === undefined) out.push({ t: x.t, d: x.d, why: s });
  return { all, same: sides.length ? same : [], out, sides };
}
