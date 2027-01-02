// Loads new prices by itself while the program is running. All times are times in Cairo.
import { lookup } from 'node:dns/promises';
import { safeUrl } from '../src/calc/url.ts';
import { isDay } from '../src/calc/real.ts';
import { addDays, atCairo, cairo, dueDay, FINAL_FROM, fullLabel, isTradingDay, tradingDay } from './calendar.ts';
import type { Eodhd } from './eodhd.ts';
import { compose } from './compose.ts';
import { loadAll, loadNeeds, ownNeeds, waiting } from './load.ts';
import { look, message, notifyMac, type Notify } from './notices.ts';
import { INDEX, LIMIT, type Store } from './store.ts';
import type { AutoFile, AutoStatus, Holiday, Try } from './types.ts';

/** Tries on the evening of a trading day, tries on a later day, and the time between two */
export const EVENING = 4;
export const LATER = 2;
const GAP = 90 * 60e3;
const MORNING = '08:00';
/** Trading days until a better time is suggested: two weeks */
export const DAYS = 10;
/** The latest first try, so that at least two tries fit into the evening */
const LATEST = '22:00';

export const goodTime = (x: unknown): x is string =>
  typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x) && x >= FINAL_FROM && x <= LATEST;

const weekday = (day: string) => new Date(day).getUTCDay();
const FRIDAY = 5;
const SATURDAY = 6;
/** So many tries without anything newer on a Friday or Saturday, and the other prices no longer wait */
const ENOUGH = 2;

const lastOf = (store: Store, t: string) => store.prices(t)?.rows.at(-1)?.[0] ?? '';
const newest = (store: Store) =>
  store
    .watchlist()
    .map((t) => lastOf(store, t))
    .reduce((a, b) => (a > b ? a : b), '');
/** The day whose prices are wanted: today only from the first try on, before that the trading day before */
export function wanted(now: Date, first: string, closed: string[]) {
  const { day, time } = cairo(now);
  return tradingDay(time >= first ? day : addDays(day, -1), closed);
}
function nextEvening(now: Date, first: string, closed: string[]) {
  let { day } = cairo(now);
  while (!isTradingDay(day, closed) || atCairo(day, first) <= now) day = addDays(day, 1);
  return atCairo(day, first);
}

export type Step = {
  why: 'off' | 'empty' | 'key' | 'done' | 'wait' | 'requests' | 'go';
  next?: Date;
  /** tries made and possible in this part of the day */
  tries?: [number, number];
};
/** What to do now. Sends nothing. */
export function nextStep(store: Store, left: number, now: Date): Step {
  const a = store.auto();
  const watch = store.watchlist();
  if (!a.on) return { why: 'off' };
  if (!watch.length) return { why: 'empty' };
  if (!store.key()) return { why: 'key' };
  const { day: today, time } = cairo(now);
  const closed = store.closed();
  const day = wanted(now, a.first, closed);
  const later = nextEvening(now, a.first, closed);
  const index = lastOf(store, INDEX);
  if (index >= day && watch.every((t) => lastOf(store, t) >= day)) return { why: 'done', next: later };

  const evening = day === today;
  const tries = a.tries.filter((x) => x.day === day);
  const last = tries.at(-1);
  // The day has arrived. A company without a price of that day is only asked for again on the same evening.
  if (!evening && newest(store) >= day && index >= day && last?.result !== 'failed')
    return { why: 'done', next: later };

  // On a Saturday there is a second part of the day, from the time of the first try on. A press of the button counts too.
  const saturday = !evening && weekday(today) === SATURDAY;
  const mine = tries.map((x) => ({ ...x, c: cairo(new Date(x.at)) })).filter((x) => x.c.day === today);
  const late = saturday && time >= a.first;
  const part = saturday ? mine.filter((x) => x.c.time >= a.first === late) : mine.filter((x) => x.auto);
  const own = part.length;
  const most = evening ? EVENING : LATER;
  const count: [number, number] = saturday ? [mine.length, mine.length - own + most + (late ? 0 : LATER)] : [own, most];
  const morning = (d: string) => new Date(Math.min(+atCairo(d, MORNING), +later));
  if (own >= most) {
    const next = evening || weekday(today) === FRIDAY ? morning(addDays(today, 1)) : later;
    return { why: 'wait', next: saturday && !late ? atCairo(today, a.first) : next, tries: count };
  }
  // Somebody who starts the program at night after a pause does not wait for the morning
  if (!evening && last && time < MORNING) return { why: 'wait', next: morning(today), tries: count };
  if (last && +now - Date.parse(last.at) < GAP) {
    const next = new Date(Date.parse(last.at) + GAP);
    const tomorrow = addDays(today, 1);
    return { why: 'wait', next: cairo(next).day !== today ? morning(tomorrow) : next, tries: count };
  }
  // A long list is loaded over several days. Companies that are only watched wait for what is left.
  const needs = ownNeeds(store, now);
  if (!needs && !left) return { why: 'done', next: later };
  if (left < Math.min(Math.max(1, needs), LIMIT - EVENING)) {
    const reset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    return { why: 'requests', next: reset, tries: count };
  }
  return { why: 'go', tries: count };
}

/**
 * May other prices be loaded on a Friday or Saturday? Yes, if the own ones are complete. Also if they were tried
 * twice on this day and nothing newer was there, or if only companies without a trade on the last day are missing.
 * `keep`: requests that stay free, for the tries still to come and for loading all own prices once on the same day.
 */
export function ownFirst(store: Store, left: number, now: Date) {
  const { day: today } = cairo(now);
  const due = dueDay(now, store.closed());
  const last = newest(store);
  const { shares, index } = waiting(store, now);
  if (!shares.length && !index) return { ready: true, keep: 0, day: due, due };
  const step = nextStep(store, left, now);
  const empty = store.auto().tries.filter((x) => x.result === 'none' && cairo(new Date(x.at)).day === today).length;
  const weekend = [FRIDAY, SATURDAY].includes(weekday(today));
  const [made, most] = step.tries ?? [0, 0];
  return {
    ready: weekend && !!last && (empty >= ENOUGH || step.why === 'done'),
    keep: loadNeeds(store, now) + Math.max(0, most - made - 1),
    ...{ day: last, due },
  };
}

/** Loads, and notes the result and when the prices of a day were seen for the first time */
export async function loadAndNote(store: Store, api: Eodhd, now: Date, auto: boolean): Promise<string[]> {
  const before = newest(store);
  const day = auto ? wanted(now, store.auto().first, store.closed()) : dueDay(now, store.closed());
  const r = await loadAll(store, api, now);
  if (!r.asked) return r.messages;
  const after = newest(store);
  const at = now.toISOString();
  const entry: Try = {
    ...{ at, day, auto, result: r.failed.length ? 'failed' : after > before ? 'new' : 'none' },
    ...(r.failed.length ? { text: r.failed.join(' ') } : {}),
  };
  store.changeAuto((a) => {
    if (after > before && before) {
      const empty = a.tries.findLast((x) => x.result === 'none' && Date.parse(x.at) >= +atCairo(after, FINAL_FROM));
      a.arrivals = [...a.arrivals, { day: after, seen: at, ...(empty ? { notBefore: empty.at } : {}) }].slice(-60);
    }
    a.tries = [...a.tries, entry].slice(-200);
    if (after > before) a.loaded = at;
  });
  return r.messages;
}

/** After two weeks: a better time for the first try, from what was really seen */
export function suggestion(a: AutoFile): AutoStatus['arrival'] {
  // Prices found the next day say nothing about their arrival if nobody looked on the evening before
  const seen = a.arrivals
    .filter((x) => cairo(new Date(x.seen)).day === x.day || x.notBefore)
    .slice(-DAYS)
    .map((x) => {
      const { day, time } = cairo(new Date(x.seen));
      return day === x.day ? time : '24:00';
    })
    .sort();
  if (seen.length < DAYS) return { days: seen.length };
  // On at least eight of ten days the prices were there at this time, rounded to half an hour
  const at = seen[Math.ceil(DAYS * 0.8) - 1]!;
  const days = seen.length;
  if (at === '24:00')
    return {
      days,
      text: `On ${seen.filter((x) => x === '24:00').length} of the last ${days} trading days the prices came only after the evening. The try on the next morning is the important one. Another time would not help.`,
    };
  const half = Math.round((+at.slice(0, 2) * 60 + +at.slice(3)) / 30) * 30;
  const time = `${String(Math.floor(half / 60)).padStart(2, '0')}:${String(half % 60).padStart(2, '0')}`;
  const there = `On ${seen.filter((x) => x <= at).length} of the last ${days} trading days the prices were there by ${at}, Cairo time.`;
  return goodTime(time) && time !== a.first
    ? { days, time, text: `${there} A first try at ${time} would fit better than ${a.first} and save requests.` }
    : { days, text: `${there} The first try at ${a.first} fits.` };
}

const when = (d: Date | undefined) => {
  if (!d) return '';
  const { day, time } = cairo(d);
  return `${fullLabel(day)}, ${time} Cairo time`;
};

/** What the first page says about automatic loading. `fault`: why the running program cannot load. */
export function autoStatus(store: Store, left: number, now: Date, fault = ''): AutoStatus {
  const a = store.auto();
  const s = nextStep(store, left, now);
  const last = newest(store);
  const lastTry = a.tries.at(-1);
  const failed = s.why !== 'done' && lastTry?.result === 'failed' ? lastTry : undefined;
  const reason =
    s.why === 'off'
      ? 'It is switched off.'
      : s.why === 'key'
        ? store.noKey('No EODHD key was found in the file .env.')
        : s.why === 'empty'
          ? 'The watchlist is empty.'
          : fault ||
            (failed ? `The last try on ${when(new Date(failed.at))} did not work: ${failed.text}` : '') ||
            (s.why === 'requests' ? 'Not enough free requests are left today.' : '');
  const due = dueDay(now, store.closed());
  const day = wanted(now, a.first, store.closed());
  // Somebody looked after the close and found nothing newer: then the exchange may have been closed
  const looked = a.tries.findLast((x) => x.result === 'none' && Date.parse(x.at) >= +atCairo(due, FINAL_FROM));
  let old = '';
  if (last && last < due)
    old =
      `Old prices: your companies are from ${fullLabel(last)}, not from ${fullLabel(due)}. ` +
      (reason
        ? `Automatic loading has stopped.`
        : looked
          ? `At the last look, ${when(new Date(looked.at))}, there were no newer ones. They may arrive late, or the exchange was closed.`
          : day < due
            ? `Today’s prices usually arrive in the evening.`
            : `The program is about to look for newer ones.`);
  return {
    ...{ on: a.on, first: a.first, stopped: !!reason, last: fullLabel(last), old },
    text: reason
      ? `Automatic loading has stopped. ${reason}`
      : s.why === 'done'
        ? 'Automatic loading is on. All expected prices are there.'
        : `Automatic loading is on. ${s.tries?.[0] ? `Tried ${s.tries[0]} of ${s.tries[1]} times today without all prices.` : 'New prices are not loaded yet.'}`,
    ...(s.next && !['off', 'key', 'empty'].includes(s.why) ? { next: when(s.next) } : {}),
    ...(a.loaded ? { loaded: when(new Date(a.loaded)) } : {}),
    arrival: suggestion(a),
    closed: (a.closed ?? []).filter((x) => x.d >= addDays(cairo(now).day, -30)),
  };
}

const text = (x: unknown, most: number) => (typeof x === 'string' && x.trim().length <= most ? x.trim() : '');
/** Saves or removes a holiday of the exchange. Nothing is known in advance: the owner enters what is announced. */
export function actHoliday(store: Store, now: Date, body: { holiday?: unknown; open?: unknown }): string {
  const list = store.auto().closed ?? [];
  const keep = (closed: Holiday[]) => store.changeAuto((a) => (a.closed = closed));
  if (body.open !== undefined) {
    if (!list.some((x) => x.d === body.open)) return 'Not saved.';
    keep(list.filter((x) => x.d !== body.open));
    return 'Removed. The day counts as a trading day again.';
  }
  const x = (body.holiday ?? {}) as Partial<Holiday>;
  const d = text(x.d, 10);
  const today = cairo(now).day;
  if (!isDay(d) || d < addDays(today, -30) || d > addDays(today, 400))
    return 'Not saved: enter a day of the last 30 days or of the next year.';
  if (!isTradingDay(d)) return 'Not saved: the exchange is always closed on Friday and Saturday.';
  const name = text(x.name, 60);
  if (!name) return 'Not saved: enter the name of the holiday.';
  const url = text(x.url, 300);
  if (!safeUrl(url)) return 'Not saved: enter the address of the official announcement. It begins with https://.';
  if (store.watchlist().some((t) => store.prices(t)?.rows.some((r) => r[0] === d)))
    return `Not saved: there are prices of ${fullLabel(d)}, so the exchange was open.`;
  keep([...list.filter((y) => y.d !== d), { d, name, url }].sort((a, b) => a.d.localeCompare(b.d)));
  return `Saved. ${fullLabel(d)} does not count as a trading day.`;
}

/** Is the provider reachable? Asks only for its address, which costs no request. */
const reachable = () =>
  lookup('eodhd.com').then(
    () => true,
    () => false,
  );

export class Auto {
  fault = '';
  /** one load at a time, also when the owner presses the button */
  busy = false;
  private store: Store;
  private api: Eodhd;
  private now: () => Date;
  private online: () => Promise<boolean>;
  private notify: Notify;
  /** Cairo day of the last look at the notices */
  private looked = '';
  constructor(store: Store, api: Eodhd, now = () => new Date(), online = reachable, notify = notifyMac) {
    this.notify = notify;
    this.store = store;
    this.api = api;
    this.now = now;
    this.online = online;
  }
  status = () => autoStatus(this.store, this.api.left(), this.now(), this.fault);

  isOnline = () => this.online();

  /** Notes what is new. `tell`: also as one Mac notification, only after an automatic load. */
  look(tell = false) {
    const now = this.now();
    this.looked = cairo(now).day;
    const fresh = look(this.store, compose(this.store, this.api, now).data.STOCKS, now);
    if (tell && fresh.length && this.store.notices().mac) this.notify(message(fresh));
  }
  test = () =>
    this.notify({ title: 'EGX Desk: test', body: 'Notifications work. This is what a notice will look like.' });

  /** Called every minute. Looks at the clock, so it also catches up after a sleep. */
  async tick() {
    if (this.busy) return;
    this.busy = true;
    try {
      // Before the first load, so that there is something to compare with, and once a day for reports that are due
      if (this.looked !== cairo(this.now()).day) this.look();
      if (nextStep(this.store, this.api.left(), this.now()).why === 'go') {
        if (!(await this.online())) {
          this.fault = 'This computer has no connection to the internet. The program tries again every minute.';
          return;
        }
        await loadAndNote(this.store, this.api, this.now(), true);
        this.look(true);
      }
      this.fault = '';
    } catch (e) {
      const known = e instanceof Error && e.message.startsWith('The file private');
      this.fault = known ? (e as Error).message : 'An unexpected error. The program tries again every minute.';
    } finally {
      this.busy = false;
    }
  }
  start() {
    void this.tick();
    return setInterval(() => void this.tick(), 60e3);
  }
}
