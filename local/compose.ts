// Turns the stored files into the data of the page
import { priceEarnings, adjust, jumps, turnover, type Row } from '../src/calc/prices.ts';
import { technical } from '../src/calc/technical.ts';
import type { Company, Data, Point, Source } from '../src/data/types.ts';
import { addDays, cairo, dueDay, fullLabel, label } from './calendar.ts';
import { autoStatus } from './auto.ts';
import type { Eodhd } from './eodhd.ts';
import { cpiPage } from './cpi.ts';
import { cyclePage } from './cycle.ts';
import { worthPage } from './worth.ts';
import { whatIfPage } from './what-if.ts';
import { companyAnalysts } from './analysts.ts';
import { companyFigures } from './figures.ts';
import { gemsPage } from './gems.ts';
import { allChecked, sharedDay, usedFigures, view } from './shared.ts';
import { marketsPage } from './markets.ts';
import { newsPage } from './news.ts';
import { splitsToCheck, waiting } from './load.ts';
import { INDEX, LIMIT, type Store } from './store.ts';
import type { CompanyCheck, CompanyFigures, Page, Question, RatingCheck } from './types.ts';

/** Trading days for support and resistance, and for the index chart */
export const LEVEL_DAYS = 60;
const INDEX_DAYS = 20;
const NO_FIGURES = 'No checked company figures yet. They will come from the companies’ own reports.';
const NO_FILE = 'No company figures yet. You can open a file with figures on the page “Company figures”.';
export const NO_SECTOR = 'Sector not known';
const GROUPS_HOW = [
  'Growth uses the growth rate you approved for each company. These rates are cautious. They are not forecasts by analysts, and past growth is not used.',
  'Income uses the last dividend divided by the closing price. It looks back: if the profit falls, the next dividend can be lower.',
  'A group says where a return may mainly come from. It does not say whether a share is cheap or expensive.',
];
const GROUPS_HOW_PACK = [
  'Growth uses the growth rate you entered for each company. It is your own estimate, not a forecast by analysts, and past growth is not used.',
  ...GROUPS_HOW.slice(1),
];
const GROUPS_NOTE = 'This is a way to sort your own companies. It is information, not investment advice.';
const SOURCE: [string, string] = ['EODHD, closing prices', 'https://eodhd.com/'];

const short = (day: string) => `${label(day)} ${day.slice(2, 4)}`;
const number = (x: number, n = 2) => x.toLocaleString('en-GB', { minimumFractionDigits: n, maximumFractionDigits: n });
const percent = (x: number) => `${x >= 0.05 ? '+' : ''}${number(Math.abs(x) < 0.05 ? 0 : x, 1)}%`;
/** The last close of every month, and the last one of all */
const monthly = (rows: Row[]): Point[] =>
  rows.filter((r, i) => r[0].slice(0, 7) !== rows[i + 1]?.[0].slice(0, 7)).map((r) => [short(r[0]), r[4]]);

/** Every report that a figure of the page comes from, once */
const reportLinks = (file?: CompanyFigures): Source[] =>
  [...new Set(file?.figures.map((f) => f.report))].flatMap((id) => {
    const r = file!.reports[id];
    return r ? [[`${r.title}, published ${fullLabel(r.published)}`, r.url] as Source] : [];
  });

export function compose(store: Store, api: Eodhd, now: Date, auto = autoStatus(store, api.left(), now)): Page {
  const watch = store.watchlist();
  const names = store.symbols();
  const companies = store.companies();
  const [allFigures, checks, cross, growth] = [usedFigures(store), store.checks(), store.cross(), store.growth()];
  // Only in the copy for another person: figures the sender has checked
  const sent = sharedDay(store);
  const found = store.analysts();
  const { items, done: _done, seen: _seen, ...told } = store.notices();
  const profiles = store.profiles();
  const ALL: Company[] = [];
  const figures: CompanyCheck[] = [];
  const ratings: RatingCheck[] = [];
  const due = dueDay(now, store.closed());
  const warnings: string[] = [];
  const questions: Question[] = [];
  const DAILY: Data['DAILY'] = {};
  const TECH: NonNullable<Data['TECH']> = {};
  const STOCKS: Data['STOCKS'] = {};
  const files = watch.flatMap((t) => {
    const rows = store.prices(t)?.rows;
    return rows?.length ? [{ t, rows }] : [];
  });
  const last = files.map((x) => x.rows.at(-1)![0]).reduce((a, b) => (a > b ? a : b), '');
  const days = new Set(files.flatMap((x) => x.rows.map((r) => r[0])));
  let firstDay = '';
  let [up, moved] = [0, 0];

  for (const { t, rows } of files) {
    const c = companies[t] ?? {};
    const events = c.events ?? [];
    const name = names[t] ?? t;
    const adjusted = adjust(rows, events);
    const open = events.filter((e) => e.status === 'ask');
    questions.push(...open.map((e) => ({ t, name, date: e.date, ...(e.ratio ? { ratio: e.ratio } : {}) })));
    // A move that is still there after the adjustment, unless the owner said that it was real
    const unexplained = jumps(adjusted).filter(
      (d) => !events.some((e) => e.status === 'never' && Math.abs(Date.parse(e.date) - Date.parse(d)) <= 3 * 864e5),
    );
    const stop = open.length
      ? 'Waiting for your decision about a large price move or split.'
      : unexplained.length
        ? `The price move on ${fullLabel(unexplained[0]!)} is not explained yet.`
        : '';
    const today = rows.at(-1)!;
    const recent = adjusted.slice(-LEVEL_DAYS);
    const year = adjusted.filter((r) => r[0] > addDays(today[0], -365));
    if (today[0] === last && !firstDay) firstDay = label(recent[0]![0]);
    DAILY[t] = {
      u: SOURCE[1],
      w: [Math.min(...year.map((r) => r[3])), Math.max(...year.map((r) => r[2]))],
      r: recent.map((r) => [label(r[0]), r[2], r[3], r[4]]),
      ...(stop ? { stop } : {}),
    };
    TECH[t] = technical(adjusted, stop)!;
    const own = companyFigures({
      ...{
        file: allFigures[t],
        checks: sent[t] ? allChecked(allFigures[t]!) : checks[t],
        events,
        counts: c.shares ?? [],
        stop,
        cross: cross[t]?.shares,
      },
      ...{ today: cairo(now).day, growth: growth[t], sender: !!sent[t] },
    });
    if (own.check && !sent[t]) {
      const items = own.check.items.map((x) => ({
        ...x,
        size: x.picture ? store.pictureSize(t, x.picture) : undefined,
      }));
      figures.push({ t, name, ...own.check, items });
    }
    const opinions = companyAnalysts({ file: found[t], checks: checks[t], shares: c.shares, today: cairo(now).day });
    if (opinions.items.length) ratings.push({ t, name, items: opinions.items });
    const profile = profiles[t] ?? store.shared()[t]?.company.profile;
    const s: Data['STOCKS'][string] = {
      ...{ n: name, sec: profile?.sector ?? NO_SECTOR, p: today[4], g: 0, basis: '', src: '–', why: '', risk: '–' },
      d: fullLabel(today[0]) + (today[0] < last ? ', outdated' : ''),
      ...own.stock,
      ...(sent[t] ? { sender: { day: sent[t], ...(c.checked ? {} : { splits: true }) } } : {}),
      ...(own.missing ? { missing: store.pack && !allFigures[t] ? NO_FILE : own.missing } : {}),
      analysts: opinions.analysts,
      splits: events.filter((e) => e.status === 'adjust'),
      ...(profile?.audit ? { audit: profile.audit } : {}),
      turnover: turnover(rows),
      ...(stop ? {} : { s: monthly(adjusted) }),
      links: [
        SOURCE,
        ...reportLinks(allFigures[t]),
        ...(profile ? [[`Sector: ${profile.source[0]}`, profile.source[1]] as Source] : []),
      ],
    };
    STOCKS[t] = s;
    ALL.push({
      ...{ t, n: name, sec: s.sec },
      ...(s.missing
        ? { g: null, y: null, pe: null }
        : {
            // The rate the owner has approved, not a forecast
            g: s.approved ? growth[t]!.rate : null,
            y: s.dps == null ? null : (s.dps / s.p) * 100,
            ...{ pe: priceEarnings(s), p: s.p },
            ...(s.count ? { m: (s.count.shares * s.p) / 1e9 } : {}),
          }),
    });
    const gaps = [...days].filter((d) => d > rows[0]![0] && d < today[0] && !rows.some((r) => r[0] === d));
    if (gaps.length) warnings.push(`${t}: ${gaps.length} trading days are missing.`);
    if (today[0] < last) warnings.push(`${t}: the last price is from ${fullLabel(today[0])}.`);
    if (today[0] === last && rows.length > 1) {
      moved++;
      if (adjusted.at(-1)![4] > adjusted.at(-2)![4]) up++;
    }
  }

  // Figures can be read before a price is loaded, to look at a company first. They are checked in the same way.
  const noPrice: NonNullable<Data['noPrice']> = {};
  for (const [t, file] of Object.entries(allFigures)) {
    if (sent[t] || files.some((x) => x.t === t)) continue;
    const { check } = companyFigures({ file, checks: checks[t], events: companies[t]?.events ?? [], counts: [] });
    if (!check?.items.length) continue;
    figures.push({
      ...{ t, name: names[t] ?? t, ...check },
      items: check.items.map((x) => ({ ...x, size: x.picture ? store.pictureSize(t, x.picture) : undefined })),
    });
    noPrice[t] = check.items.filter((x) => !x.problem && !x.answer).length;
  }

  const index = store.prices(INDEX)?.rows ?? [];
  const shown = index.slice(-INDEX_DAYS);
  const end = index.at(-1);
  const change = (a: Row[]) => (a.length > 1 ? percent((a.at(-1)![4] / a[0]![4] - 1) * 100) : '–');
  const daily = watch.length + 1;
  if (daily > LIMIT)
    warnings.push(
      `${watch.length} companies and the index need ${daily} requests a day, but only ${LIMIT} are free. Your own companies come first, then the oldest prices, so some prices will be older.`,
    );
  const twoDays = !!end && !!last && end[0] !== last;
  if (twoDays)
    warnings.push(
      `Two different days: ${INDEX} is from ${fullLabel(end[0])}, your companies are from ${fullLabel(last)}.`,
    );

  const noFigures = Object.values(STOCKS).some((s) => !s.missing) ? undefined : store.pack ? NO_FILE : NO_FIGURES;
  const shared = Object.entries(store.shared()).map(([t, x]) => ({
    ...{ ...view(t, names[t] ?? t, x.company), day: x.day, listed: watch.includes(t) },
    splits: watch.includes(t) && !companies[t]?.checked,
    ...(growth[t] ? { growth: growth[t] } : {}),
  }));
  const jobs = waiting(store, now);
  const noNames = !Object.keys(names).length;
  const gems = gemsPage(store, now);
  for (const c of gems?.cards ?? []) for (const p of c.parts) p.size = store.pictureSize(c.t, p.picture);
  return {
    ...(gems ? { gems } : {}),
    ...(store.pack ? { shared } : {}),
    ...{ settings: store.settings(), figures, ratings, notices: { items, settings: told } },
    data: {
      ...{
        STOCKS,
        DAILY,
        TECH,
        ALL,
        YIELD2: {},
        RATE: {},
        DEFAULT: watch,
        ...(store.pack ? {} : { noPrice }),
        ASKED: [],
        HOLD: {},
        NEWS: [],
        news: newsPage(store, now),
        cpi: cpiPage(store, now),
        cpiEuro: cpiPage(store, now, 'AT'),
        METALS: [],
        // Only the owner's own Mac asks for cash and shows own figures beside the questions
        ...(store.pack ? {} : { OWN: true as const }),
        cycle: cyclePage(store, now),
        worth: worthPage(store, now),
        whatIf: whatIfPage(store, now),
        markets: marketsPage(store, api.left(), now),
      },
      INDEX: shown.map((r) => [short(r[0]), r[4]]),
      BRIEF: {
        a: end
          ? [
              `${INDEX} closed at ${number(end[4])} on ${fullLabel(end[0])}`,
              `On ${fullLabel(end[0])} the index moved by ${change(index.slice(-2))}, and by ${change(shown)} since ${fullLabel(shown[0]![0])}. ${moved ? `On ${fullLabel(last)}, ${up} of ${moved} companies on the watchlist rose${moved < watch.length ? '. The others have no price from that day' : ''}.` : ''}`,
            ]
          : ['Welcome', 'No prices are stored yet. Add companies to the watchlist and load the prices.'],
        ...{ b: [], c: [], l: [SOURCE] },
      },
      META: {
        ...{
          demo: false,
          tradingView: true,
          ...(noFigures ? { noFigures } : {}),
          ...(store.pack ? { sender: true } : {}),
        },
        ...(twoDays ? { brief: `Market brief. Index: ${fullLabel(end[0])}. Companies: ${fullLabel(last)}` } : {}),
        source: 'Your watchlist',
        date: fullLabel(last || end?.[0] || now.toISOString().slice(0, 10)),
        ...{ day: last && label(last), firstDay },
        example: watch.slice(0, 2).join(', ') || 'ABCD',
        exampleAdd: 'ABCD',
        indexTitle: `${INDEX}, last ${INDEX_DAYS} trading days`,
        indexNote: 'Closing values from EODHD.',
        indexLevels: '',
        newsNote: '',
        ...{
          companies: 'companies',
          groupsHow: store.pack ? GROUPS_HOW_PACK : GROUPS_HOW,
          groupsNote: GROUPS_NOTE,
          priceNote: '',
        },
      },
    },
    status: {
      auto,
      ...{ key: !!store.key(), ...(store.pack ? { noKey: store.noKey('') } : {}), used: api.used(), limit: LIMIT },
      load: jobs.shares.length + +jobs.index + +(noNames && jobs.shares.length > 0),
      splits: splitsToCheck(store, now).length,
      ...{ due: fullLabel(due), last: fullLabel(last), warnings, questions },
    },
  };
}

/** The iPhone gets nothing about own gold and silver, the own cash reserve and the diary, also not that there are such parts */
export function forPhone({ signals: _test, ...page }: Page): Page {
  const { METALS: _list, cpiEuro: _index, OWN: _mac, ...rest } = page.data;
  // There is nothing to confirm on a phone that only looks
  const { proposed: _wait, ...worth } = rest.worth ?? { name: '', closes: [], older: [] };
  const { fresh: _ask, prepared: _dates, ...whatIf } = rest.whatIf!;
  const data = { ...rest, worth, whatIf };
  if (!page.settings) return { ...page, data };
  const { metals: _own, goldBox: _box, dealer: _prices, reserve: _cash, diary: _notes, ...more } = page.settings;
  const { watching: _marks, ...settings } = more;
  return { ...page, data, settings };
}
