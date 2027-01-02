// Loads closing prices and splits with as few requests as possible
import { jumps, turnover, type Row } from '../src/calc/prices.ts';
import { owned } from '../src/calc/real.ts';
import { onlyWatching } from '../src/calc/watching.ts';
import { addDays, dueDay, fullLabel, lastFinalDay } from './calendar.ts';
import { merge, problem, withoutRepeats } from './check.ts';
import { LoadError, type Eodhd } from './eodhd.ts';
import { INDEX, LIMIT, type Store } from './store.ts';

const lastDay = (rows: Row[] | undefined) => rows?.at(-1)?.[0] ?? '';
export const loadProblem = (e: unknown) =>
  e instanceof LoadError ? e.message : 'Something went wrong. The old prices stay.';

/** The own companies of the watchlist. The others are only watched. */
export function ownOnes(store: Store) {
  const { trades = {}, hold = {}, watching = {} } = store.settings() ?? {};
  const companies = store.companies();
  const have = owned(trades, hold, (t) => companies[t]?.events);
  return new Set(store.watchlist().filter((t) => !onlyWatching(t, watching, have)));
}

/**
 * Companies and index without the prices of the last trading day. Own companies come first, in each group the
 * oldest prices, then the most traded. `own`: so many of them belong to the user.
 */
export function waiting(store: Store, now: Date) {
  const mine = ownOnes(store);
  const due = dueDay(now, store.closed());
  const last = (t: string) => lastDay(store.prices(t)?.rows);
  const shares = store
    .watchlist()
    .map((t) => ({ t, last: last(t), traded: turnover(store.prices(t)?.rows ?? []) || 0 }))
    .filter((x) => x.last < due)
    .sort(
      (a, b) => +mine.has(b.t) - +mine.has(a.t) || (a.last < b.last ? -1 : a.last > b.last ? 1 : b.traded - a.traded),
    );
  return {
    ...{ shares, index: last(INDEX) < due, own: shares.filter((x) => mine.has(x.t)).length },
    /** nobody is an own company: then all count the same */
    ...{ same: !mine.size },
  };
}

/** Companies whose splits were not asked for in the last 30 days */
export function splitsToCheck(store: Store, now: Date) {
  const companies = store.companies();
  const limit = addDays(now.toISOString().slice(0, 10), -30);
  const mine = ownOnes(store);
  return store
    .watchlist()
    .filter((t) => store.prices(t) && (companies[t]?.checked ?? '') < limit)
    .sort((a, b) => +mine.has(b) - +mine.has(a));
}

/** Stores the reported splits as questions. Splits the owner has already decided about stay as they are. */
async function askSplits(store: Store, api: Eodhd, t: string, now: Date) {
  const today = now.toISOString().slice(0, 10);
  const found = await api.splits(t, addDays(today, -366));
  let fresh = 0;
  store.changeCompany(t, (c) => {
    c.checked = today;
    c.events ??= [];
    for (const [date, ratio] of found) {
      const near = (e: { date: string }, days: number) =>
        Math.abs(Date.parse(e.date) - Date.parse(date)) <= days * 864e5;
      // A locked event, such as a merger, also covers a split reported some days away
      if (c.events.some((e) => (e.status === 'never' && near(e, 30)) || (e.status === 'adjust' && near(e, 3))))
        continue;
      c.events = c.events.filter((e) => !(e.status === 'ask' && near(e, 3)));
      c.events.push({ date, ratio, status: 'ask' });
      fresh++;
    }
  });
  return fresh;
}

/** Large moves nobody has explained yet: first ask for splits, then ask the owner */
async function explainJumps(store: Store, api: Eodhd, t: string, rows: Row[], now: Date) {
  const open = () => {
    const events = store.companies()[t]?.events ?? [];
    return jumps(rows).filter((d) => !events.some((e) => Math.abs(Date.parse(e.date) - Date.parse(d)) <= 3 * 864e5));
  };
  if (!open().length) return;
  let failed: unknown;
  try {
    await askSplits(store, api, t, now);
  } catch (e) {
    failed = e;
  }
  const dates = open();
  if (dates.length)
    store.changeCompany(t, (c) => (c.events ??= []).push(...dates.map((date) => ({ date, status: 'ask' as const }))));
  if (failed) throw failed;
}

/** Requests a load needs at most. A long list is loaded over several days, so a full day is always enough. */
export function loadNeeds(store: Store, now: Date) {
  const { shares, index } = waiting(store, now);
  const names = !Object.keys(store.symbols()).length && shares.length > 0;
  return Math.min(LIMIT, shares.length + +index + +names);
}

/** Requests for the own companies and the index. Companies that are only watched never hold them up. */
export function ownNeeds(store: Store, now: Date) {
  const { own, index, same } = waiting(store, now);
  return same ? loadNeeds(store, now) : Math.min(LIMIT, own + +index);
}

/** `ask`: a large price move becomes a question to the owner */
export async function loadOne(store: Store, api: Eodhd, t: string, now: Date, ask = true) {
  const final = lastFinalDay(now);
  let rows = await api.prices(t, addDays(final, -366));
  const bad = problem(rows);
  if (bad) throw new LoadError(`not used, because ${bad}. The old prices stay.`);
  // Before the close the last value is not a closing price yet
  rows = rows.filter((r) => r[0] <= final);
  if (t === INDEX) rows = withoutRepeats(rows);
  const stored = store.prices(t)?.rows ?? [];
  const merged = merge(stored, rows);
  if ('changed' in merged)
    throw new LoadError(
      `not used, because the price of ${fullLabel(merged.changed)} has changed. The old prices stay.`,
    );
  store.savePrices(t, { loaded: now.toISOString(), rows: merged.rows });
  if (ask && t !== INDEX) await explainJumps(store, api, t, merged.rows, now);
  return { last: lastDay(merged.rows), fresh: lastDay(merged.rows) > lastDay(stored) };
}

export const loadPrices = async (store: Store, api: Eodhd, now: Date) => (await loadAll(store, api, now)).messages;

export async function loadAll(store: Store, api: Eodhd, now: Date) {
  const failed: string[] = [];
  const before = api.used();
  const { shares, index, own, same } = waiting(store, now);
  if (!shares.length && !index)
    return { messages: ['All prices are up to date. No request was needed.'], failed, asked: false };
  const out: string[] = [];
  const updated: string[] = [];
  const newest = store
    .watchlist()
    .map((t) => lastDay(store.prices(t)?.rows))
    .reduce((a, b) => (a > b ? a : b), '');
  let nothingNew = false;
  let stopped = false;
  // First the own companies, then the index, then those that are only watched
  const first = same ? shares.length : own;
  const jobs = [
    ...shares.slice(0, first),
    ...(index ? [{ t: INDEX, last: lastDay(store.prices(INDEX)?.rows) }] : []),
    ...shares.slice(first),
  ];
  const watched = new Set(shares.slice(first).map((x) => x.t));
  for (const [i, { t, last }] of jobs.entries()) {
    // One up-to-date share had nothing new: the others would not have either, so save the requests
    if (nothingNew && last >= newest) continue;
    if (watched.has(t) && !api.left()) {
      const rest = jobs.slice(i).map((x) => x.t);
      out.push(`Not loaded today: ${rest.join(', ')}. You only watch them, and today’s requests are used up.`);
      stopped = true;
      break;
    }
    try {
      const r = await loadOne(store, api, t, now);
      if (r.fresh) updated.push(t);
      // A share without a trade on that day says nothing about the others once one had new prices
      else if (t !== INDEX && last && last === newest && !updated.length) nothingNew = true;
    } catch (e) {
      failed.push(`${t}: ${loadProblem(e)}`);
      out.push(`${t}: ${loadProblem(e)}`);
      if (e instanceof LoadError && e.stop) {
        const rest = jobs.slice(i).map((x) => x.t);
        out.push(`Not finished: ${rest.join(', ')}.`);
        stopped = true;
        break;
      }
    }
  }
  if (!Object.keys(store.symbols()).length && !stopped && api.left())
    try {
      store.saveSymbols(await api.symbols());
    } catch (e) {
      out.push(loadProblem(e));
    }
  if (updated.length) out.unshift(`New prices for ${updated.join(', ')}.`);
  else if (nothingNew)
    out.unshift('No newer closing prices yet. They may arrive later today, or the exchange was closed.');
  return { messages: [...out, `Requests used now: ${api.used() - before}.`], failed, asked: true };
}

export async function checkSplits(store: Store, api: Eodhd, now: Date): Promise<string[]> {
  const out: string[] = [];
  const before = api.used();
  let found = 0;
  let done = 0;
  for (const t of splitsToCheck(store, now)) {
    try {
      found += await askSplits(store, api, t, now);
      done++;
    } catch (e) {
      out.push(`${t}: ${loadProblem(e)}`);
      if (e instanceof LoadError && e.stop) break;
    }
  }
  const result = found ? `${found} reported. Please decide below.` : 'nothing new.';
  return [`Splits checked for ${done} companies: ${result}`, ...out, `Requests used now: ${api.used() - before}.`];
}

/** The owner's answer to a question */
export function decide(store: Store, t: string, date: string, split: boolean) {
  let done = false;
  store.changeCompany(t, (c) => {
    const e = c.events?.find((x) => x.date === date && x.status === 'ask');
    if (!e || (split && !e.ratio)) return;
    e.status = split ? 'adjust' : 'never';
    done = true;
  });
  return done;
}
