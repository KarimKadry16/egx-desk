// The Geopolitical Risk Index (Caldara and Iacoviello, licence CC BY): one free file, new every Monday.
// The file is an old Excel file (.xls). Only its numbers are read, so no library is needed.
import type { DayValue } from '../src/data/types.ts';
import { addDays, cairo } from './calendar.ts';
import type { Store } from './store.ts';

const FILE = 'https://www.matteoiacoviello.com/gpr_files/data_gpr_daily_recent.xls';
const HOUR = 36e5;
/** Columns: index, day as a number, and the average of 7 days, which proves that the columns are the right ones */
const [INDEX, DAY, WEEK] = [2, 5, 7];
/** Older values are not needed: ten full years give the usual level */
const KEEP = 12 * 366;
type Fetch = (url: string, init: RequestInit) => Promise<Response>;
class Unusable extends Error {}
const wrong = () => new Unusable('The file of the risk index has changed and cannot be read.');

/** The part “Workbook” of an old Office file, which is a small file system of its own */
function workbook(b: Buffer): Buffer {
  if (b.length < 512 || b.readUInt32BE(0) !== 0xd0cf11e0) throw wrong();
  const size = 1 << b.readUInt16LE(30);
  const sector = (n: number) => b.subarray((n + 1) * size, (n + 2) * size);
  const tables = b.readUInt32LE(44);
  // A larger file would need a second list, which this index does not have
  if (size !== 512 || tables > 109) throw wrong();
  const next: number[] = [];
  for (let i = 0; i < tables; i++) {
    const s = sector(b.readUInt32LE(76 + 4 * i));
    for (let k = 0; k + 4 <= s.length; k += 4) next.push(s.readUInt32LE(k));
  }
  const chain = (start: number) => {
    const out: Buffer[] = [];
    for (let n = start; n < next.length; n = next[n]!) {
      // A damaged file could otherwise run in a circle
      if (out.length > next.length) throw wrong();
      out.push(sector(n));
    }
    return Buffer.concat(out);
  };
  const list = chain(b.readUInt32LE(48));
  for (let i = 0; i + 128 <= list.length; i += 128) {
    const name = list.toString('utf16le', i, i + Math.max(0, list.readUInt16LE(i + 64) - 2));
    if (name === 'Workbook') return chain(list.readUInt32LE(i + 116)).subarray(0, list.readUInt32LE(i + 120));
  }
  throw wrong();
}
/** A number in the short form of Excel */
function short(x: number) {
  const b = Buffer.alloc(8);
  b.writeInt32LE(x & ~3, 4);
  const v = x & 2 ? x >> 2 : b.readDoubleLE(0);
  return x & 1 ? v / 100 : v;
}
/** Every number of the first sheet, by row and column */
function numbers(b: Buffer) {
  const rows = new Map<number, Map<number, number>>();
  const put = (r: number, c: number, v: number) => {
    if (!rows.has(r)) rows.set(r, new Map());
    rows.get(r)!.set(c, v);
  };
  for (let i = 0; i + 4 <= b.length;) {
    const [kind, size] = [b.readUInt16LE(i), b.readUInt16LE(i + 2)];
    const x = b.subarray(i + 4, i + 4 + size);
    if (kind === 0x0203) put(x.readUInt16LE(0), x.readUInt16LE(2), x.readDoubleLE(6));
    if (kind === 0x027e) put(x.readUInt16LE(0), x.readUInt16LE(2), short(x.readInt32LE(6)));
    if (kind === 0x00bd)
      for (let k = 0; 4 + 6 * k + 6 <= size - 2; k++)
        put(x.readUInt16LE(0), x.readUInt16LE(2) + k, short(x.readInt32LE(6 + 6 * k)));
    i += 4 + size;
  }
  return rows;
}

/** One value for every day, without a gap. Anything unexpected is refused, so that no wrong figure is used. */
export function readRisk(file: Buffer, today: string): DayValue[] {
  let all: { day: string; v: number; week: number }[];
  try {
    all = [...numbers(workbook(file))]
      .sort((a, b) => a[0] - b[0])
      .flatMap(([, r]) => {
        const [v, d, week] = [r.get(INDEX), r.get(DAY), r.get(WEEK)];
        if (v === undefined || d === undefined || week === undefined) return [];
        return [{ day: addDays('1899-12-30', d), v, week }];
      });
  } catch {
    throw wrong();
  }
  if (all.length < 11 * 365) throw wrong();
  all.forEach((x, i) => {
    if (i && x.day !== addDays(all[i - 1]!.day, 1)) throw wrong();
    if (!(x.v >= 0 && isFinite(x.v)) || x.day > today) throw wrong();
    if (i < 6) return;
    const week = all.slice(i - 6, i + 1).reduce((a, y) => a + y.v, 0) / 7;
    if (Math.abs(week - x.week) > 0.01) throw wrong();
  });
  return all.slice(-KEEP).map((x): DayValue => [x.day, Math.round(x.v * 100) / 100]);
}

/** Loads the file when a new one can be there: after a Monday, at most once a day */
export class Risk {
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
    const tried = this.now().toISOString();
    const old = this.store.risk();
    try {
      const r = await this.fetch(FILE, {
        headers: { 'user-agent': 'EGX-Desk (personal use)' },
        signal: AbortSignal.timeout(60000),
      });
      if (!r.ok) throw new Unusable(`The source of the risk index answered with an error (${r.status}).`);
      const rows = readRisk(Buffer.from(await r.arrayBuffer()), cairo(this.now()).day);
      this.store.saveRisk({ rows, tried, ok: tried });
    } catch (e) {
      const error = e instanceof Unusable ? e.message : 'The source of the risk index could not be reached.';
      this.store.saveRisk({ ...old, tried, error });
    } finally {
      this.busy = false;
    }
  }
  async tick() {
    const { rows, tried } = this.store.risk();
    const today = cairo(this.now()).day;
    const weekday = new Date(today + 'T00:00Z').getUTCDay();
    const monday = addDays(today, -((weekday + 6) % 7));
    const due = (rows.at(-1)?.[0] ?? '') < monday;
    const age = +this.now() - (Date.parse(tried ?? '') || 0);
    if (due && age > 24 * HOUR) await this.load();
  }
  start() {
    const look = () => void this.tick().catch(() => {});
    look();
    return setInterval(look, 10 * 60e3);
  }
}
