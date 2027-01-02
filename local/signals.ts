// Test signals on the owner's Mac: calculates them, saves them after an event, and checks them later.
// Never for the iPhone, the copy for Windows, the demo or a notice. No request goes out.
import type { Mine } from '../src/calc/cycle-own.ts';
import { owned } from '../src/calc/real.ts';
import {
  counted,
  due,
  finish,
  judge,
  ownReason,
  review,
  tally,
  type Input,
  type Signal,
  type SignalCard,
  type SignalsPage,
} from '../src/calc/signals.ts';
import { APART } from '../src/calc/what-if.ts';
import { FEE } from '../src/calc/technical.ts';
import type { Data } from '../src/data/types.ts';
import { ASSUMPTIONS, OWN_CYCLE, SEARCH } from '../src/settings.ts';
import { cairo } from './calendar.ts';
import type { Store } from './store.ts';
import { assets } from './what-if.ts';

const MOST = 1e12;
type Stocks = Data['STOCKS'];

/** What the rules look at for one company, as it is now */
function inputs(store: Store, stocks: Stocks) {
  const s = store.settings() ?? {};
  const file = store.signals();
  const mine: Mine[] = Object.entries(owned(s.trades ?? {}, s.hold ?? {}, (t) => stocks[t]?.splits))
    .filter(([, x]) => (x[0] ?? 0) > 0)
    .map(([t, x]) => {
      const c = stocks[t];
      return { t, ...(c ? { s: c } : {}), ...(c?.p ? { value: x[0]! * c.p } : {}) };
    });
  const limit = s.filter?.de ?? SEARCH.de;
  return (t: string, event?: Input['event']): Input => ({
    ...{ t, s: stocks[t]!, owned: mine, assume: { ...ASSUMPTIONS, ...s.assume }, debt: limit },
    ...{ reserve: { ...OWN_CYCLE, ...s.reserve }, sell: ownReason(s.diary ?? {}, file.happened, t) },
    ...(file.amount ? { amount: file.amount } : {}),
    ...(event ? { event } : {}),
  });
}
/** Confirmed events that were not taken back, newest first */
const events = (store: Store) =>
  store
    .whatIf()
    .saved.filter((x) => !x.back)
    .sort((a, b) => b.d.localeCompare(a.d));
const key = (x: { e: string; d: string }) => `${x.e} ${x.d}`;

/** Saves signals that are due and adds finished results. Writes only if there is something new. */
export function checkSignals(store: Store, stocks: () => Stocks) {
  if (store.pack) return;
  const all = events(store);
  const file = store.signals();
  if (!all.length && !file.saved.length) return;
  const list = assets(store);
  const index = list[0]!.rows;
  const shares = new Map(list.filter((a) => a.kind === 'share' && !a.stop).map((a) => [a.t, a.rows]));
  const fee = store.settings()?.tech?.fee ?? FEE;
  const open = all.flatMap((e) =>
    e.list.flatMap((x) => {
      const rows = x.kind === 'share' ? shares.get(x.t) : undefined;
      // A share whose newest price is still missing waits for it
      if (!rows?.length || rows.at(-1)![0] < (index.at(-1)?.[0] ?? '') || due(rows, e.d)) return [];
      if (file.saved.some((y) => y.t === x.t && key(y) === key(e))) return [];
      return [{ e, x, rows }];
    }),
  );
  let changed = false;
  if (open.length) {
    const input = inputs(store, stocks());
    for (const { e, x, rows } of open) {
      const { kind, buy, sell } = judge(input(x.t, { dir: x.dir, sure: x.sure }));
      const [at, p] = rows.at(-1)!;
      const again = kind !== 'hold' && counted(file.saved, x.t, at, rows);
      file.saved.push({
        ...{ t: x.t, e: e.e, d: e.d, at, p, kind: kind!, buy, sell, fee },
        ...(again ? { again: true as const } : {}),
      });
      changed = true;
    }
  }
  if (finish(file.saved, (t) => shares.get(t))) changed = true;
  if (changed) store.changeSignals((f) => (f.saved = file.saved));
}

export function signalsPage(store: Store, data: Data, now: Date): SignalsPage {
  const file = store.signals();
  const input = inputs(store, data.STOCKS);
  const all = events(store);
  const valid = new Set(all.map(key));
  const back = (x: Signal) => !valid.has(key(x));
  const rowsOf = new Map(assets(store).map((a) => [a.t, a.rows]));
  const cards = data.DEFAULT.filter((t) => data.STOCKS[t]).map((t): SignalCard => {
    const rows = rowsOf.get(t) ?? [];
    const near = (day: string) => rows.length - rows.findIndex((r) => r[0] >= day) <= APART;
    const saved = file.saved
      .filter((x) => x.t === t && !back(x) && near(x.at))
      // One that says something comes before "hold" of the same day
      .sort((a, b) => b.at.localeCompare(a.at) || +(a.kind === 'hold') - +(b.kind === 'hold'))[0];
    const waits = all.find((e) => due(rows, e.d) < 0 && e.list.some((x) => x.t === t));
    const { known, text, happened } = ownReason(store.settings()?.diary ?? {}, file.happened, t);
    return {
      ...{ t, n: data.STOCKS[t]!.n, ...judge(input(t)), reason: { known, text, happened } },
      ...(saved ? { saved } : {}),
      ...(waits ? { waits: { e: waits.e, d: waits.d } } : {}),
    };
  });
  const past = store.signalsPast().lines;
  return {
    ...(file.amount ? { amount: file.amount } : {}),
    past: Array.isArray(past) ? past.filter((x) => typeof x === 'string') : [],
    cards,
    saved: file.saved.map((x) => ({ ...x, ...(back(x) ? { back: true as const } : {}) })),
    ...{ buy: tally(file.saved, 'buy', back), sell: tally(file.saved, 'sell', back) },
    review: review(file.saved, cairo(now).day, back),
  };
}

/** What the page asks for. Returns the message for the page. */
export function actSignals(store: Store, now: Date, body: any): string {
  const { amount, happened, undo } = body ?? {};
  if (typeof amount === 'string') {
    const v = +amount;
    if (amount.trim() && !(v > 0 && v <= MOST)) return 'Enter an amount above 0, or leave the field empty.';
    store.changeSignals((f) => {
      if (amount.trim()) f.amount = v;
      else delete f.amount;
    });
    return 'Saved.';
  }
  const t = happened ?? undo;
  if (typeof t !== 'string' || !store.watchlist().includes(t)) return 'Not saved.';
  const { known, note } = ownReason(store.settings()?.diary ?? {}, {}, t);
  if (happened && !known) return 'Not saved.';
  store.changeSignals((f) => {
    if (happened) f.happened[t] = { d: cairo(now).day, note };
    else delete f.happened[t];
  });
  return 'Saved.';
}
