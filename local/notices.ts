// What is new for the owner: large price moves, changed signals, old figures and reports that are due.
// Every notice appears once. A Mac notification never contains holdings or amounts of money.
import { execFile } from 'node:child_process';
import { adjust } from '../src/calc/prices.ts';
import { outlook } from '../src/calc/valuation.ts';
import type { Stock } from '../src/data/types.ts';
import { ASSUMPTIONS, type Assumptions } from '../src/settings.ts';
import { addDays, cairo, fullLabel } from './calendar.ts';
import type { Store } from './store.ts';
import { yearEnd } from './figures.ts';
import { usedFigures } from './shared.ts';
import type { CompanyFigures, Notice, NoticeSettings } from './types.ts';

const KEPT = 60;
const percent = (x: number) => `${Math.abs(x).toFixed(1)}%`;
/** The same day a year later */
const yearLater = (day: string) =>
  day.endsWith('02-29') ? `${+day.slice(0, 4) + 1}-02-28` : `${+day.slice(0, 4) + 1}${day.slice(4)}`;

export const goodSettings = (x: any): x is Partial<NoticeSettings> =>
  !!x &&
  typeof x === 'object' &&
  Object.entries(x).length > 0 &&
  Object.entries(x).every(([k, v]) =>
    k === 'limit'
      ? typeof v === 'number' && v >= 1 && v <= 20
      : ['move', 'signal', 'report', 'mac'].includes(k) && typeof v === 'boolean',
  );

/** `last`: publication one year earlier; missing for the first full year after a changed year-end */
type Due = { full: boolean; end: string; last?: string; start?: string };
/**
 * Reports that should be published by now: last year's date of publication, one year later.
 * The full year is due until its figures are entered; a later quarter does not replace it.
 * After a change of the year-end, the first full year is due when the last report to the same day is a year old.
 */
export function reportsDue(file: CompanyFigures, today: string): Due[] {
  const end = (id: string) =>
    file.figures.flatMap((f) => (f.report === id ? [f.day] : [])).reduce((a, b) => (a > b ? a : b), '');
  const year = file.reports.year?.kind === 'statement' ? end('year') : '';
  const all = Object.entries(file.reports)
    .filter(([, r]) => r.kind === 'statement')
    .map(([id, r]) => ({ id, end: end(id), published: r.published }))
    .filter((r) => r.end && (r.id === 'year' || r.end > year));
  const moved = yearEnd(file);
  const newYear = moved && year && year < moved.next.to ? moved : undefined;
  const due = all
    // The old year-end does not come again, and the report to the new one is the full year below
    .filter((r) => !newYear || (r.id !== 'year' && r.end !== newYear.short.to))
    .flatMap((r): Due[] => {
      const next = yearLater(r.end);
      const there = r.id !== 'year' && all.some((x) => x.end >= addDays(next, -10));
      return there || yearLater(r.published) > today ? [] : [{ full: r.id === 'year', end: next, last: r.published }];
    });
  if (newYear) {
    const same = all.find((r) => r.end === newYear.short.to);
    // Without such a report: three months, the time a company usually needs
    const from = same ? yearLater(same.published) : addDays(newYear.next.to, 90);
    if (from <= today) due.unshift({ full: true, start: newYear.next.from, end: newYear.next.to });
  }
  return due;
}

/** Compares with the last look, stores and returns what is new. The first look only remembers. */
export function look(store: Store, stocks: Record<string, Stock>, now: Date): Notice[] {
  const file = store.notices();
  const a: Assumptions = { ...ASSUMPTIONS, ...store.settings()?.assume };
  const figures = usedFigures(store);
  const companies = store.companies();
  const growth = store.growth();
  const today = cairo(now).day;
  const found: Omit<Notice, 'at'>[] = [];
  const seen = { ...file.seen };
  const texts = new Map<string, string>();

  for (const t of store.watchlist()) {
    const s = stocks[t];
    const events = companies[t]?.events ?? [];
    const rows = adjust(store.prices(t)?.rows ?? [], events);
    if (!s || !rows.length) continue;
    const day = rows.at(-1)![0];
    const before = file.seen[t];
    const from = before ? rows.findIndex((r) => r[0] > before.day) : -1;
    if (file.move && from > 0)
      for (let i = from; i < rows.length; i++) {
        const move = +((rows[i]![4] / rows[i - 1]![4] - 1) * 100).toFixed(2);
        if (Math.abs(move) <= file.limit) continue;
        const what = `${move > 0 ? 'up' : 'down'} ${percent(move)} on ${fullLabel(rows[i]![0])}`;
        const open = events.some(
          (e) => e.status === 'ask' && Math.abs(Date.parse(e.date) - Date.parse(rows[i]![0])) <= 3 * 864e5,
        );
        found.push({
          ...{ id: `move-${t}-${rows[i]![0]}`, kind: 'move', t, short: `price ${what}` },
          text: `The closing price went ${what}, compared with the trading day before.${open ? ' It may be a split. Please decide under “My prices”.' : ''}`,
        });
      }

    const signal = s.missing ? undefined : outlook(s, a).signal[0];
    const known = signal && signal !== 'No model value' ? signal : undefined;
    if (file.signal && known && before?.signal && before.signal !== known) {
      // What would today's limits and figures have said at the old price?
      const price = rows.findLast((r) => r[0] <= before.day)?.[4];
      const same = price ? outlook({ ...s, p: price }, a).signal[0] : undefined;
      const why =
        same === known
          ? 'The reason is a change of your limits or of the figures, not the price.'
          : same === before.signal
            ? 'The reason is the price.'
            : 'The reasons are the price and a change of your limits or of the figures.';
      found.push({
        ...{ id: `signal-${t}-${day}-${known}`, kind: 'signal', t, short: `signal now “${known}”` },
        text: `The signal from your limits was “${before.signal}” and is now “${known}”. ${why}`,
      });
    }
    seen[t] = { day, ...((known ?? before?.signal) ? { signal: known ?? before?.signal } : {}) };

    if (!file.report) continue;
    if (s.remarks?.old) {
      // Told once for each period. If only the explanation is new, the notice is corrected without a new message.
      const id = `old-${t}-${s.remarks.old.split('. ')[0]}`;
      const told = file.done.some((x) => x.startsWith(id));
      if (told) texts.set(id, s.remarks.old);
      else found.push({ ...{ id, kind: 'report', t, short: 'figures are old' }, text: s.remarks.old });
    }
    for (const r of figures[t] ? reportsDue(figures[t], today) : []) {
      const name = r.full ? `full-year report to ${fullLabel(r.end)}` : `report to ${fullLabel(r.end)}`;
      const again = r.full && growth[t] ? ' When it is out, look at your growth rate again.' : '';
      found.push({
        ...{ id: `report-${t}-${r.end}`, kind: 'report', t, short: `${name} expected` },
        text: r.last
          ? `The ${name} is expected: last year’s was published on ${fullLabel(r.last)}. The real date can differ.${again}`
          : `The full-year report from ${fullLabel(r.start!)} to ${fullLabel(r.end)} is expected ${r.end.slice(5) === '12-31' ? `in early ${+r.end.slice(0, 4) + 1}` : 'now'}, exact date not known. It is the first full year after the company changed its year-end.${again}`,
      });
    }
  }
  // A full year that the company no longer has, noticed before the change was known
  const wrong = (x: Notice) => {
    const y = yearEnd(figures[x.t]);
    return !!y && x.id === `report-${x.t}-${yearLater(y.last)}`;
  };
  const kept = file.items
    .filter((x) => !wrong(x))
    .map((x) => {
      const [, text] = [...texts].find(([id]) => x.id.startsWith(id)) ?? [];
      return text ? { ...x, text } : x;
    });
  const corrected = JSON.stringify(kept) !== JSON.stringify(file.items);
  const fresh = found.filter((x) => !file.done.includes(x.id)).map((x): Notice => ({ ...x, at: today }));
  if (fresh.length || corrected || JSON.stringify(seen) !== JSON.stringify(file.seen))
    store.changeNotices((f) => {
      f.seen = seen;
      f.items = [...fresh, ...kept].slice(0, KEPT);
      f.done = [...f.done, ...fresh.map((x) => x.id)].slice(-1000);
    });
  return fresh;
}

/** One message for everything that is new: only the company and what happened */
export function message(list: Notice[]) {
  const shown = list.slice(0, 3).map((x) => `${x.t}: ${x.short}`);
  const more = list.length - shown.length;
  return {
    title: `EGX Desk: ${list.length} new ${list.length === 1 ? 'notice' : 'notices'}`,
    body: shown.join('. ') + (more ? `. And ${more} more on the first page.` : '.'),
  };
}
export type Notify = (m: { title: string; body: string }) => void;
/** The texts are handed over as arguments, so nothing in them can be run as a command */
export const notifyMac: Notify = ({ title, body }) => {
  if (process.platform !== 'darwin') return;
  const script = ['on run a', 'display notification (item 1 of a) with title (item 2 of a)', 'end run'];
  execFile('/usr/bin/osascript', [...script.flatMap((l) => ['-e', l]), body, title], () => {});
};
