// "What if?": finds events in the stored prices, keeps the saved expectations and checks them. No request to EODHD.
import { adjust, jumps } from '../src/calc/prices.ts';
import { safeUrl } from '../src/calc/url.ts';
import {
  expectation,
  follow,
  inflationMoves,
  isFresh,
  moves,
  outcome,
  region,
  score,
  SIZES,
  spells,
  usualOf,
  type Asset,
  type Meeting,
  type Outcome,
  type WhatIfPage,
} from '../src/calc/what-if.ts';
import { EVENTS, IDS, isEvent, type EventId } from '../src/calc/what-if-events.ts';
import { CALENDARS, FED_CHANGES, READING, RISK, STUDIES } from '../src/calc/what-if-sources.ts';
import { cairo, fullLabel } from './calendar.ts';
import { INDEX, type Store } from './store.ts';

const isDay = (x: unknown): x is string =>
  typeof x === 'string' && /^20\d\d-\d\d-\d\d$/.test(x) && new Date(x + 'T00:00Z').toJSON()?.slice(0, 10) === x;

/** The index, gold, oil and every company of the watchlist, with closing prices adjusted for splits */
export function assets(store: Store): Asset[] {
  const world = store.markets();
  const shares = store.watchlist().map((t): Asset => {
    const events = store.companies()[t]?.events ?? [];
    const rows = adjust(store.prices(t)?.rows ?? [], events);
    // The same reasons as everywhere: an open question, or a large move that nobody has explained
    const open =
      events.some((e) => e.status === 'ask') ||
      jumps(rows).some(
        (d) => !events.some((e) => e.status === 'never' && Math.abs(Date.parse(e.date) - Date.parse(d)) <= 3 * 864e5),
      );
    return {
      ...{ t, kind: 'share', rows: rows.map((r) => [r[0], r[4]]) },
      ...(!rows.length ? { stop: 'No price is loaded yet.' } : {}),
      ...(rows.length && open ? { stop: 'A large price move or split is not explained yet.' } : {}),
    };
  });
  const index = (store.prices(INDEX)?.rows ?? []).map((r): [string, number] => [r[0], r[4]]);
  const none = (rows: unknown[]) => (rows.length ? {} : { stop: 'No price is loaded yet.' });
  const [gold, oil] = [world.gold?.rows ?? [], world.brent?.rows ?? []];
  return [
    { t: INDEX, kind: 'index', rows: index, ...none(index) },
    { t: 'gold', kind: 'gold', rows: gold, ...none(gold) },
    { t: 'oil', kind: 'oil', rows: oil, ...none(oil) },
    ...shares,
  ];
}

/** Every day on which an event was true, from what is stored */
function days(store: Store, from: string): Record<EventId, string[]> {
  const world = store.markets();
  const cpi = store.cpi();
  const months = Object.fromEntries(Object.entries(cpi.months).filter(([m]) => cpi.checks[m]?.answer !== 'wrong'));
  const inflation = inflationMoves(months);
  const risk = region(store.risk().rows, from);
  const rates = store.cycle().rates;
  const steps = rates.map((r, i) => ({ d: r.d, by: r.by ?? (i ? r.v - rates[i - 1]!.v : 0) }));
  const by = (e: EventId) => [...FED_CHANGES, ...store.whatIf().typed].filter((x) => x.e === e).map((x) => x.d);
  const pound = world.pound?.rows ?? [];
  const oil = world.brent?.rows ?? [];
  return {
    rateUp: steps.filter((x) => x.by > 0).map((x) => x.d),
    rateDown: steps.filter((x) => x.by < 0).map((x) => x.d),
    pound: moves(pound, SIZES.pound),
    ...{ fedUp: by('fedUp'), fedDown: by('fedDown') },
    ...{ oilUp: moves(oil, SIZES.oil), oilDown: moves(oil, -SIZES.oil) },
    ...{ worse: risk.worse, better: risk.better, cpiUp: inflation.up, cpiDown: inflation.down },
  };
}

/** Everything that is calculated, once for the page and for saving */
function look(store: Store, now: Date) {
  const today = cairo(now).day;
  const list = assets(store);
  const file = store.whatIf();
  const index = list[0]!.rows;
  const first = list.map((a) => a.rows[0]?.[0] ?? '9').reduce((a, b) => (a < b ? a : b));
  const found = days(store, first);
  const usual = new Map(list.map((a) => [a, usualOf(a.rows)]));
  const events = Object.fromEntries(
    IDS.map((e) => [
      e,
      list.map((a): Outcome => {
        const known = score(file.saved, (s, x) => s.e === e && x.t === a.t && x.kind === a.kind);
        return outcome(e, a, found[e], usual.get(a), known);
      }),
    ]),
  ) as Record<EventId, Outcome[]>;
  const done = (e: EventId) => [
    ...file.saved.filter((s) => s.e === e && !s.back).map((s) => s.d),
    ...file.refused.filter((x) => x.e === e).map((x) => x.d),
  ];
  const fresh = IDS.flatMap((e) =>
    spells(found[e], index)
      .filter(([, d]) => isFresh(d, index, today, done(e)))
      .map(([, d]) => ({ e, d })),
  );
  return { today, list, file, index, events, fresh };
}

const meeting = (x: Partial<Meeting> | undefined): Meeting | undefined => {
  const source = typeof x?.source === 'string' ? x.source.trim() : '';
  if (!isDay(x?.d) || !source || source.length > 120) return undefined;
  if (x.url && (typeof x.url !== 'string' || x.url.length > 300 || !safeUrl(x.url))) return undefined;
  return { bank: 'Central Bank of Egypt', d: x.d, source, ...(x.url ? { url: x.url } : {}) };
};
/** Prepared dates: a private file. They are used only after the owner has seen and confirmed them. */
function prepared(store: Store) {
  const all = store.whatIfPrepared().meetings;
  const list = (Array.isArray(all) ? all : []).flatMap((x) => meeting(x) ?? []);
  const seal = JSON.stringify(list);
  return list.length && store.whatIf().confirmed !== seal ? { seal, list } : undefined;
}

export function whatIfPage(store: Store, now: Date): WhatIfPage {
  const { today, file, index, events, fresh } = look(store, now);
  const { rows, error } = store.risk();
  const wait = prepared(store);
  return {
    ...{ today, index: INDEX, since: index[0]?.[0] ?? '', events, saved: file.saved, fresh },
    ...{ refused: file.refused.length, typed: file.typed },
    meetings: [
      ...file.meetings,
      ...CALENDARS.flatMap(({ bank, source, url, days, strategy }) =>
        days.map((d) => ({ bank, d, source, url, ...(strategy?.includes(d) ? { strategy: true as const } : {}) })),
      ),
    ]
      .filter((x) => x.d >= today)
      .sort((a, b) => a.d.localeCompare(b.d)),
    ...(wait ? { prepared: wait } : {}),
    ...{ studies: STUDIES, reading: READING },
    risk: {
      source: RISK,
      ...(rows.length ? { last: fullLabel(rows.at(-1)![0]) } : {}),
      ...(error ? { error } : {}),
    },
  };
}

/** Adds the results that have become known. Writes only if there is something new. */
export function checkWhatIf(store: Store) {
  const file = store.whatIf();
  if (file.saved.some((s) => !s.back && s.list.some((x) => !x.end)) && follow(file.saved, assets(store)))
    store.changeWhatIf((f) => (f.saved = file.saved));
}

/** Saves what the page says about an event today. The program never changes it afterwards. */
function save(store: Store, now: Date, e: EventId, d: string) {
  const { today, list, events } = look(store, now);
  const items = events[e]
    .filter((_, i) => !list[i]!.stop)
    .map((o) => ({ t: o.t, kind: o.kind, ...pick(o), n: o.cases.length }));
  store.changeWhatIf((f) => f.saved.push({ e, d, at: today, list: items }));
  checkWhatIf(store);
}
const pick = ({ expect: { dir, until, sure } }: { expect: ReturnType<typeof expectation> }) => ({ dir, until, sure });

/** What the page asks for. Returns the message for the page. */
export function actWhatIf(store: Store, now: Date, body: any): string {
  const { yes, no, back, add, remove, date, removeDate, confirm } = body ?? {};
  const same = (a: { e: string; d: string }) => (b: { e: string; d: string }) => a.e === b.e && a.d === b.d;
  if (yes ?? no) {
    const x = yes ?? no;
    const { fresh, today } = look(store, now);
    const found = isEvent(x?.e) && isDay(x?.d) && x.d <= today && fresh.find(same(x));
    if (!found) return 'Not saved.';
    if (yes) save(store, now, found.e, found.d);
    else store.changeWhatIf((f) => f.refused.push(found));
    return 'Saved.';
  }
  if (back) {
    const old = store.whatIf().saved.find((s) => same(back)(s) && !s.back);
    if (!old) return 'Not saved.';
    store.changeWhatIf((f) => (f.saved.find((s) => same(back)(s) && !s.back)!.back = cairo(now).day));
    return 'Saved.';
  }
  if (add) {
    const today = cairo(now).day;
    const entry = meeting(add);
    if (!isEvent(add.e) || !EVENTS[add.e as EventId].byHand) return 'Not saved.';
    if (!isDay(add.d) || add.d > today) return 'The date is not complete or in the future.';
    if (!entry) return 'Please enter the source. A link must begin with https://';
    const known = [...FED_CHANGES, ...store.whatIf().typed].some(same(add));
    if (known) return 'This event is already there.';
    const { bank: _, ...rest } = entry;
    store.changeWhatIf((f) => f.typed.push({ e: add.e, ...rest }));
    return look(store, now).fresh.some(same(add))
      ? 'Saved.'
      : 'Saved as a past event. No expectation is offered: it is too old, or the same event was less than 20 trading days before.';
  }
  if (remove) {
    if (!store.whatIf().typed.some(same(remove))) return 'Not saved.';
    store.changeWhatIf((f) => {
      f.typed = f.typed.filter((x) => !same(remove)(x));
      // An expectation about something that did not happen does not count, but it stays in sight
      for (const s of f.saved) if (same(remove)(s) && !s.back) s.back = cairo(now).day;
    });
    return 'Removed.';
  }
  if (date) {
    const entry = meeting(date);
    if (!entry) return 'Please enter a complete date and the source. A link must begin with https://';
    store.changeWhatIf((f) => (f.meetings = [...f.meetings.filter((x) => x.d !== entry.d), entry]));
    return 'Saved.';
  }
  if (removeDate) {
    if (!store.whatIf().meetings.some((x) => x.d === removeDate)) return 'Not saved.';
    store.changeWhatIf((f) => (f.meetings = f.meetings.filter((x) => x.d !== removeDate)));
    return 'Removed.';
  }
  const wait = prepared(store);
  if (!wait || confirm !== wait.seal) return 'Not saved.';
  store.changeWhatIf((f) => {
    const own = new Set(wait.list.map((x) => x.d));
    f.meetings = [...f.meetings.filter((x) => !own.has(x.d)), ...wait.list];
    f.confirmed = wait.seal;
  });
  return 'Saved.';
}
