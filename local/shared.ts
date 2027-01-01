// The file with company figures. The owner makes it on the Mac and gives it to another person, who opens it in the
// copy for Windows. Only the fields listed here can get into the file or out of it: everything private stays outside.
import { createHash } from 'node:crypto';
import { addDays } from './calendar.ts';
import { companyFigures, figureId, seal, unusable, yearEnd } from './figures.ts';
import type { Store } from './store.ts';
import { TICKER } from './store.ts';
import type { Checks, CompanyFigures, Shared, SharedCompany, SharedFile, SharedView, ShareChoice } from './types.ts';

export const FORMAT = 'EGX Desk company figures';
const VERSION = 1;
/** Characters of a whole file. Eight companies need about 50,000. */
export const MAX = 1e6;

type Spec =
  | { is: (x: unknown) => boolean }
  | { fields: Record<string, Spec>; needed: string[] }
  | { list: Spec; max: number }
  | { keys: RegExp; values: Spec; max: number }
  | { row: Spec[] };

const DAY = /^\d{4}-\d\d-\d\d$/;
/** Neither control characters nor signs that turn the reading direction around */
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;
const text = (max: number): Spec => ({
  is: (x) => typeof x === 'string' && x.trim() !== '' && x.length <= max && !HIDDEN.test(x),
});
const day: Spec = {
  is: (x) => typeof x === 'string' && DAY.test(x) && new Date(x + 'T00:00Z').toJSON()?.slice(0, 10) === x,
};
const yes: Spec = { is: (x) => typeof x === 'boolean' };
const number = (low: number, high: number): Spec => ({ is: (x) => typeof x === 'number' && x >= low && x <= high });
const word = (...list: string[]): Spec => ({ is: (x) => list.includes(x as string) });
const id: Spec = { is: (x) => typeof x === 'string' && /^[a-z][\w-]{0,39}$/i.test(x) };
const address: Spec = {
  is: (x) => typeof x === 'string' && x.length <= 600 && /^https:\/\/[^\s"'<>]+$/.test(x) && URL.canParse(x),
};
const source: Spec = { row: [text(300), address] };

const COMPANY: Spec = {
  needed: ['reports', 'figures'],
  fields: {
    bank: yes,
    profile: {
      needed: ['sector', 'source'],
      fields: {
        ...{ sector: text(100), source },
        audit: { needed: ['text', 'source'], fields: { text: text(1500), settled: yes, source } },
      },
    },
    reports: {
      ...{ keys: /^[a-z][\w-]{0,39}$/i, max: 30 },
      values: {
        needed: ['title', 'kind', 'url', 'published'],
        fields: {
          ...{ title: text(300), kind: word('statement', 'decision'), url: address, published: day },
          note: text(1500),
        },
      },
    },
    figures: {
      max: 80,
      list: {
        needed: ['key', 'printed', 'unit', 'day', 'period', 'report', 'page'],
        fields: {
          ...{
            key: id,
            newer: yes,
            fresh: yes,
            part: id,
            printed: text(100),
            unit: number(0.01, 1e9),
            divide: number(1e-6, 1e6),
          },
          ...{ currency: { is: (x) => typeof x === 'string' && /^[A-Z]{3}$/.test(x) }, day, from: day },
          ...{ period: text(200), report: id, page: number(1, 9999), remark: text(1500), note: text(1500) },
        },
      },
    },
    yearEnd: {
      needed: ['last', 'short', 'next', 'source', 'published'],
      fields: {
        ...{ last: day, source, published: day },
        short: { needed: ['from', 'to'], fields: { from: day, to: day } },
        next: { needed: ['from', 'to'], fields: { from: day, to: day } },
      },
    },
    gap: text(1500),
    last12: {
      needed: ['plus', 'minus'],
      fields: { plus: { list: id, max: 10 }, minus: { list: id, max: 10 }, note: text(1500) },
    },
  },
};
const FILE: Spec = {
  needed: ['format', 'version', 'created', 'checksum', 'companies'],
  fields: {
    ...{ format: word(FORMAT), version: number(VERSION, VERSION), created: day },
    checksum: { is: (x) => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x) },
    companies: { keys: TICKER, values: COMPANY, max: 100 },
  },
};

const plain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** Exactly the known fields, each of the right kind. One unknown field is enough for a no. */
function fits(x: unknown, s: Spec): boolean {
  if ('is' in s) return s.is(x);
  if ('row' in s) return Array.isArray(x) && x.length === s.row.length && s.row.every((r, i) => fits(x[i], r));
  if ('list' in s) return Array.isArray(x) && x.length <= s.max && x.every((y) => fits(y, s.list));
  if (!plain(x)) return false;
  const all = Object.entries(x);
  if ('keys' in s) return all.length <= s.max && all.every(([k, y]) => s.keys.test(k) && fits(y, s.values));
  return (
    s.needed.every((k) => Object.hasOwn(x, k)) &&
    all.every(([k, y]) => Object.hasOwn(s.fields, k) && fits(y, s.fields[k]!))
  );
}
/** Copies the known fields and nothing else */
function copy(x: any, s: Spec): any {
  if ('is' in s || x == null) return x;
  if ('row' in s) return s.row.map((r, i) => copy(x[i], r));
  if ('list' in s) return x.map((y: unknown) => copy(y, s.list));
  if ('keys' in s) return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, copy(y, s.values)]));
  return Object.fromEntries(Object.entries(s.fields).flatMap(([k, f]) => (x[k] == null ? [] : [[k, copy(x[k], f)]])));
}

/** The parts must also fit together, as far as the program can know it */
function sound(c: SharedCompany) {
  const ids = c.figures.map(figureId);
  const used = new Set(c.figures.map((f) => f.report));
  return (
    ids.length > 0 &&
    new Set(ids).size === ids.length &&
    c.figures.every((f) => Object.hasOwn(c.reports, f.report) && Number.isInteger(f.page) && !unusable(c, f)) &&
    Object.keys(c.reports).every((r) => used.has(r)) &&
    [...(c.last12?.plus ?? []), ...(c.last12?.minus ?? [])].every((x) => ids.includes(x)) &&
    (!c.yearEnd || !!yearEnd(c))
  );
}
const checksum = (x: Omit<SharedFile, 'checksum'>) =>
  createHash('sha256')
    .update(JSON.stringify([x.format, x.version, x.created, x.companies]))
    .digest('hex');

/** All figures of a file count as checked, because the sender has checked them */
export const allChecked = (c: CompanyFigures): Checks[string] =>
  Object.fromEntries(c.figures.map((f) => [figureId(f), { answer: 'correct' as const, seal: seal(c, f), at: '' }]));

/** The checked figures of one company, or why they cannot be shared */
function prepare(store: Store, t: string): { company?: SharedCompany; why: string } {
  const all = store.figures();
  const file = Object.hasOwn(all, t) ? all[t]! : undefined;
  if (!file) return { why: 'No figures are stored.' };
  if (!store.watchlist().includes(t)) return { why: 'The company is not on the watchlist.' };
  const checks = store.checks()[t] ?? {};
  const figures = file.figures.filter((f) => !unusable(file, f));
  const open = figures.filter((f) => {
    const a = checks[figureId(f)];
    return a?.answer !== 'correct' || a.seal !== seal(file, f);
  }).length;
  if (open) return { why: `${open} ${open === 1 ? 'figure is' : 'figures are'} not marked “Correct” yet.` };
  const ids = new Set(figures.map(figureId));
  const { last12, ...rest } = file;
  const whole = last12 && [...last12.plus, ...last12.minus].every((x) => ids.has(x));
  const profile = store.profiles()[t];
  const company: SharedCompany = copy(
    {
      ...{ ...rest, figures, ...(whole ? { last12 } : {}), ...(profile ? { profile } : {}) },
      reports: Object.fromEntries(Object.entries(file.reports).filter(([r]) => figures.some((f) => f.report === r))),
    },
    COMPANY,
  );
  if (!fits(company, COMPANY) || !sound(company)) return { why: 'A text or a source does not fit into the file.' };
  // The other person must get the same results as the owner
  const { events = [], shares: counts = [] } = store.companies()[t] ?? {};
  const result = (c: CompanyFigures, known: Checks[string]) => {
    const { missing, stock: s } = companyFigures({ file: c, checks: known, events, counts });
    return JSON.stringify([missing, s.eps, s.dps, s.bv, s.ocf, s.fcf, s.de, s.roe, s.grow, s.count, s.last12, s.src]);
  };
  if (result(file, checks) !== result(company, allChecked(company)))
    return { why: 'A figure that cannot be used would be missing, and the results would differ.' };
  return { company, why: '' };
}

/** What the owner can choose from */
export function choices(store: Store): ShareChoice[] {
  const names = store.symbols();
  // A company that is only looked at is nobody else's business: it is not offered
  const mine = new Set(store.watchlist());
  return Object.keys(store.figures())
    .filter((t) => mine.has(t))
    .map((t) => {
      const { company, why } = prepare(store, t);
      return { t, name: names[t] ?? t, count: company?.figures.length ?? 0, why };
    });
}

/** The exact text of the file for the chosen companies */
export function makeFile(store: Store, tickers: string[], today: string): SharedFile | undefined {
  const companies: SharedFile['companies'] = {};
  for (const t of [...new Set(tickers)].sort()) {
    const { company } = prepare(store, t);
    if (!company) return;
    companies[t] = company;
  }
  if (!Object.keys(companies).length) return;
  const file = { format: FORMAT, version: VERSION, created: today, companies };
  return { ...file, checksum: checksum(file) };
}
export const fileText = (file: SharedFile) => JSON.stringify(file, null, 1) + '\n';

/** Reads a file somebody has sent. Either everything in it is good, or nothing of it is used. */
export function readFile(content: unknown, today: string): { file?: SharedFile; why: string } {
  const damaged = 'This file is damaged or was changed. Please ask the sender for a new one.';
  const other = 'This is not a file with company figures from EGX Desk.';
  if (typeof content !== 'string' || !content) return { why: other };
  if (content.length > MAX) return { why: 'This file is too large. ' + other };
  let x: any;
  try {
    x = JSON.parse(content);
  } catch {
    return { why: content.includes(FORMAT) ? damaged : other };
  }
  try {
    if (!plain(x) || x.format !== FORMAT) return { why: other };
    if (typeof x.version === 'number' && x.version > VERSION)
      return { why: 'This file needs a newer version of EGX Desk. Please update EGX Desk first.' };
    if (!fits(x, FILE) || !Object.keys(x.companies as object).length) return { why: damaged };
    const file = x as unknown as SharedFile;
    if (checksum(file) !== file.checksum || !Object.values(file.companies).every(sound)) return { why: damaged };
    // A day in the future would keep every later file out
    if (file.created > addDays(today, 1)) return { why: 'The date of this file is in the future. ' + damaged };
    return { file, why: '' };
  } catch {
    return { why: damaged };
  }
}

/** Stores the figures of a file beside everything this person has entered, never instead of it */
export function takeFile(store: Store, content: unknown, today: string): string[] {
  const { file, why } = readFile(content, today);
  if (!file) return [why, 'Nothing was changed.'];
  const old = store.shared();
  const next: Shared = { ...old };
  const [fresh, replaced, kept]: string[][] = [[], [], []];
  for (const [t, company] of Object.entries(file.companies)) {
    const before = old[t];
    if (before && before.day > file.created) {
      kept!.push(t);
      continue;
    }
    (before ? replaced! : fresh!).push(t);
    next[t] = { day: file.created, company };
  }
  if (fresh!.length + replaced!.length) store.saveShared(next, today);
  return [
    ...(fresh!.length ? [`Figures added: ${fresh!.join(', ')}.`] : []),
    ...(replaced!.length ? [`Figures replaced: ${replaced!.join(', ')}.`] : []),
    ...(kept!.length ? [`Not changed, because you already have newer figures: ${kept!.join(', ')}.`] : []),
    'Your key, companies, purchases, growth rates and settings were not changed.',
  ];
}

/** Figures for the calculations: own ones first, then those from a file */
export function usedFigures(store: Store): Record<string, CompanyFigures> {
  const shared = Object.entries(store.shared()).map(([t, x]) => [t, x.company] as const);
  return { ...Object.fromEntries(shared), ...store.figures() };
}
/** Day of the file, for a company whose figures come from one */
export const sharedDay = (store: Store, own = store.figures()) =>
  Object.fromEntries(Object.entries(store.shared()).flatMap(([t, x]) => (Object.hasOwn(own, t) ? [] : [[t, x.day]])));

/** One company of a file, ready to be shown in full */
export function view(t: string, name: string, c: SharedCompany): SharedView {
  const { check } = companyFigures({ file: c, checks: allChecked(c), events: [], counts: [] });
  return {
    ...{ t, name, bank: !!c.bank, warnings: check!.warnings },
    ...(c.profile ? { profile: c.profile } : {}),
    ...(c.yearEnd ? { yearEnd: c.yearEnd } : {}),
    ...(c.last12?.note ? { last12: c.last12.note } : {}),
    items: check!.items.map((x, i) => ({ ...x, remark: c.figures[i]!.remark ?? '', note: c.figures[i]!.note ?? '' })),
  };
}

/** The growth rate this person has entered for a company with figures from a file */
export function saveGrowth(store: Store, body: any, today: string): string {
  const { t, rate, reason, risk = '', remove } = body ?? {};
  if (typeof t !== 'string' || !TICKER.test(t)) return 'Not saved.';
  if (remove === true) {
    store.changeGrowth((all) => delete all[t], today);
    return 'Your growth rate is removed.';
  }
  if (!Object.hasOwn(usedFigures(store), t)) return 'Not saved.';
  if (typeof rate !== 'number' || !(Math.abs(rate) <= 50)) return 'Not saved. The rate must be between -50 and 50.';
  const words = (x: unknown) => typeof x === 'string' && x.length <= 500;
  if (!words(reason) || !reason.trim()) return 'Not saved. Please write why you chose this rate.';
  if (!words(risk)) return 'Not saved. The text is too long.';
  store.changeGrowth((all) => {
    all[t] = {
      ...{ rate, approved: today, reason: reason.trim() },
      risk: risk.trim() || 'You have not entered a main risk yet.',
    };
  }, today);
  return 'Your growth rate is saved.';
}
