import type { Entries, SavedCycle } from '../src/calc/cycle.ts';
import type { PriceEvent, Row } from '../src/calc/prices.ts';
import type { EventId } from '../src/calc/what-if-events.ts';
import type { SignalsPage } from '../src/calc/signals.ts';
import type { Meeting, Saved, Typed } from '../src/calc/what-if.ts';
import type { Settings } from '../src/state.ts';
import type { Analyst, Data, DayValue, NewsHeadline, SharesCount, Source, Stock } from '../src/data/types.ts';

/** private/local/prices/TICKER.json */
export interface PriceFile {
  /** when the prices were loaded */
  loaded: string;
  rows: Row[];
}
/** private/local/companies.json, one entry per ticker */
export interface CompanyFile {
  /** day of the last question for splits */
  checked?: string;
  events?: PriceEvent[];
  shares?: SharesCount[];
}
/** private/local/requests.json: every request to the provider */
export type RequestEntry = { day: string; at: string; name: string; status: number | string };

export type Question = { t: string; name: string; date: string; ratio?: number };
/** What the panel on the page shows */
/** One load, by the program itself or by the button */
export interface Try {
  at: string;
  /** the day whose prices were wanted */
  day: string;
  auto: boolean;
  result: 'new' | 'none' | 'failed';
  text?: string;
}
/** private/local/auto.json */
export interface AutoFile {
  on: boolean;
  /** first try on the evening of a trading day, Cairo time */
  first: string;
  tries: Try[];
  /** when the prices of a day were seen for the first time; `notBefore`: a look before found nothing */
  arrivals: { day: string; seen: string; notBefore?: string }[];
  /** last load that brought new prices */
  loaded?: string;
  /** holidays of the exchange, entered by the owner from an official announcement */
  closed?: Holiday[];
}
export interface Holiday {
  /** "2027-03-10" */
  d: string;
  name: string;
  /** the announcement */
  url: string;
}
export interface AutoStatus {
  on: boolean;
  first: string;
  stopped: boolean;
  text: string;
  /** last day with prices */
  last: string;
  /** shown on every page while the prices are not from the last trading day */
  old: string;
  next?: string;
  loaded?: string;
  /** noted days, and after two weeks a text and perhaps a better time */
  arrival: { days: number; text?: string; time?: string };
  /** holidays of the exchange, also those of the last 30 days */
  closed: Holiday[];
}
export interface NoticeSettings {
  /** price move in a day, % */
  limit: number;
  move: boolean;
  signal: boolean;
  report: boolean;
  mac: boolean;
}
export interface Notice {
  id: string;
  kind: 'move' | 'signal' | 'report';
  t: string;
  text: string;
  /** for the Mac notification */
  short: string;
  /** "2026-12-28" */
  at: string;
  read?: boolean;
}
/** private/local/notices.json */
export interface NoticeFile extends NoticeSettings {
  items: Notice[];
  /** everything that was shown once */
  done: string[];
  /** last look at each company */
  seen: Record<string, { day: string; signal?: string }>;
}
/** private/local/news.json */
export interface NewsFile {
  /** newest first; `links[].source` is the id of the source */
  items: (Omit<NewsHeadline, 'day' | 'named' | 'links'> & {
    /** `about`: companies this website names; `short`: those whose short name stands in the headline */
    links: (NewsHeadline['links'][number] & { about?: string[]; short?: string[] })[];
  })[];
  /** sources the owner has switched off */
  off: string[];
  tried?: string;
  /** which names and feeds the stored headlines were searched with */
  searched?: string;
  /** `from`: since when the headlines of this source are complete */
  sources: Record<string, { tried: string; ok?: string; from?: string; error?: string; left: number }>;
}
/** private/local/cycle.json: output of the country by quarter, figures entered by the owner, and saved results */
export interface CycleFile extends Entries {
  output: Record<string, number>;
  tried?: string;
  ok?: string;
  error?: string;
  /** the prepared figures the owner has confirmed. They are not offered again. */
  confirmed?: string;
  saved: SavedCycle[];
}
/** private/local/cycle-proposed.json: prepared figures, not checked by the program */
export type CycleProposed = Record<
  'growth' | 'jobs' | 'rate',
  { q?: string; d?: string; v?: number; by?: number; source?: string; url?: string }[] | undefined
>;
/** private/local/what-if.json */
export interface WhatIfFile {
  typed: Typed[];
  meetings: Meeting[];
  /** events the owner did not want to use */
  refused: { e: EventId; d: string }[];
  saved: Saved[];
  /** the prepared dates the owner has confirmed. They are not offered again. */
  confirmed?: string;
}
/** private/local/risk-index.json: Geopolitical Risk Index, one value for each day */
export interface RiskFile {
  rows: DayValue[];
  tried?: string;
  ok?: string;
  error?: string;
}
/** One closing value of the index from before the stored prices. private/local/index-older.json, worth-proposed.json */
export interface IndexValue {
  d: string;
  v: number;
  source: string;
  url: string;
}
/** private/local/cpi.json: consumer price index by month, and what the owner has compared */
export interface CpiFile {
  months: Record<string, number>;
  tried?: string;
  ok?: string;
  error?: string;
  /** Austria: day on which the owner accepted the first figures. Before that they are not used. */
  approved?: string;
  checks: Record<string, { answer: 'correct' | 'wrong'; seal: string; at: string }>;
}
/** private/local/markets.json: world prices and exchange rates */
export type MarketId = 'gold' | 'silver' | 'brent' | 'pound' | 'euro';
export interface MarketFile {
  rows: DayValue[];
  /** last question, and what went wrong */
  tried?: string;
  error?: string;
  /** day on which EODHD said that the free plan does not include it. Then it is never asked for again. */
  none?: string;
  /** Brent from the U.S. Energy Information Administration: its own question, because EODHD has no Brent price */
  official?: { tried: string; error?: string };
}
/** private/local/names.json: how the news call each company */
export type NewsNames = Record<string, string[]>;
/** private/local/short-names.json: short names for headlines, and other companies that are called alike */
export type ShortName = { short: string[]; others: string[] };
export type ShortNames = Record<string, ShortName>;
/** private/local/iphone.json */
export interface IphoneFile {
  on: boolean;
  /** hardware address of the router at home */
  router?: string;
  /** name of this Mac in the network, and until when its certificate is valid */
  host?: string;
  until?: string;
  password?: { salt: string; hash: string };
  /** fingerprints of the cookies, never the cookies themselves */
  sessions: { id: string; at: number }[];
  /** count: wrong passwords in a row; round: pauses so far; pause: until when; total and last: shown on the Mac */
  wrong: { count: number; round: number; pause: number; total: number; last?: string };
  /** last time a signed-in iPhone was here */
  last?: string;
}
/** What the Mac shows about "iPhone at home" */
export interface IphoneStatus {
  possible: boolean;
  on: boolean;
  /** the access is really open now; `closed`: why not */
  open: boolean;
  closed: string;
  password: boolean;
  address?: string;
  until?: string;
  signedIn: number;
  last?: string;
  wrong?: { total: number; last: string };
  pause?: string;
}
export interface Status {
  auto: AutoStatus;
  key: boolean;
  used: number;
  limit: number;
  /** what to do without a key, in the copy for another person */
  noKey?: string;
  /** requests the next load needs at most */
  load: number;
  /** companies whose splits were not checked in the last 30 days */
  splits: number;
  /** last day whose closing prices should exist */
  due: string;
  last: string;
  warnings: string[];
  questions: Question[];
}
export interface GemLimits {
  /** return on equity, %: on average, and in the weakest year */
  average: number;
  lowest: number;
  /** loans, % of equity */
  loans: number;
  /** years with a positive free cash flow, of five */
  positive: number;
  /** free cash flow of all years, % of the profits */
  cash: number;
  /** one-off gains, % of the profit before tax of a year */
  oneOff: number;
  /** EGP million on a typical day */
  trading: number;
  /** price divided by profit, and by free cash flow */
  pe: number;
  pf: number;
}
/** One year from a report, in the unit of the report */
export interface GemYear {
  /** last day of the year */
  day: string;
  profit?: number;
  before?: number;
  equity?: number;
  loans?: number[];
  cash?: number;
  /** without a minus sign */
  invest?: number[];
  gains?: number[];
  /** why this year cannot be compared with the others */
  apart?: string;
}
/** One page of a report for the owner to check: every figure used from it */
export interface GemPart {
  id: string;
  title: string;
  report: string;
  page: number;
  picture: string;
  note?: string;
  values: [year: string, key: Exclude<keyof GemYear, 'day' | 'apart'> | 'shares' | 'audit', printed: string[]][];
}
export interface GemCompany {
  name: string;
  sector: string;
  business: string;
  unit: number;
  currency: string;
  reports: Record<string, { title: string; url: string }>;
  years: Record<string, GemYear>;
  audit?: { ok: boolean; text: string };
  /** `printed`: the figure in the report, which can be the capital */
  shares?: { number: number; printed: number; day: string };
  parts?: GemPart[];
  /** why years are missing */
  gap?: string;
  kind?: 'developer' | 'holding';
  kindMore?: string;
  unclear?: string[];
  /** not all years were read, because rules were clearly missed */
  stopped?: boolean;
}
/** private/local/gems.json */
export interface GemFile {
  /** day of the reading */
  read: string;
  companies: Record<string, GemCompany>;
  /** companies without usable reports */
  left: { name: string; why: string }[];
}
export type GemGroup = 'all' | 'possible' | 'price' | 'one' | 'missing' | 'no';
export interface GemRule {
  id: 'profit' | 'growth' | 'return' | 'loans' | 'cash' | 'oneOff' | 'audit' | 'trading' | 'price';
  name: string;
  state: 'met' | 'missed' | 'open';
  text: string;
}
export type GemHistory = { day: string; t: string; from?: GemGroup; to: GemGroup; why: string }[];
export interface GemCard {
  t: string;
  name: string;
  sector: string;
  business: string;
  group: GemGroup;
  rules: GemRule[];
  /** all pages confirmed by the owner */
  checked: boolean;
  right: number;
  pages: number;
  currency: string;
  missing: string;
  notes: string[];
  stopped: boolean;
  price?: { price: number; day: string; trading: number | null; pe: number | null; pf: number | null; yield: number };
  years: {
    year: string;
    end: string;
    profit?: number;
    free?: number;
    return?: number;
    /** return on the equity at the end of the year, because the year before is not known */
    atEnd: boolean;
    loans?: number;
    apart?: string;
  }[];
  parts: {
    id: string;
    title: string;
    page: number;
    picture: string;
    size?: [number, number];
    note?: string;
    seal: string;
    problem: string;
    answer?: Answer;
    report: string;
    url: string;
    values: { year: string; name: string; printed: string[] }[];
  }[];
  reports: [string, string][];
}
export interface GemsPage {
  read: string;
  limits: GemLimits;
  /** the limits at the start */
  start: GemLimits;
  cards: GemCard[];
  left: GemFile['left'];
  history: (GemHistory[number] & { name: string })[];
  /** companies without a new price, and why they cannot be loaded now */
  /** `room`: requests that are free for this. `note`: the own prices are late, so older ones are used. */
  load: { list: string[]; why: string; room: number; note: string };
}
export type Page = {
  /** hidden gems, if there is a file with companies */
  gems?: GemsPage;
  /** of the running program; the page compares it with its own */
  version?: string;
  /** only in the copy for another person on Windows */
  pack?: Pack;
  /** only there: figures from a file */
  shared?: SharedPage;
  /** only on the Mac: companies for a file */
  share?: ShareChoice[];
  /** only for the page on the Mac */
  iphone?: IphoneStatus;
  /** never for the iPhone */
  backup?: BackupStatus;
  /** test signals: only for the page on the owner's Mac, added by the server and not by `compose` */
  signals?: SignalsPage;
  login?: LoginStatus;
  /** this page is shown on the iPhone: only for looking */
  phone?: true;
  data: Data;
  notices: { items: Notice[]; settings: NoticeSettings };
  /** opinions of analysts to be checked */
  ratings: RatingCheck[];
  status: Status;
  /** private/local/settings.json; null before the first save */
  settings: Partial<Settings> | null;
  figures: CompanyCheck[];
};

/** private/local/growth.json, one entry per ticker: rates the owner has approved */
export interface GrowthFile {
  /** % a year, for years 1 to 5 */
  rate: number;
  /** day of the approval */
  approved: string;
  reason: string;
  /** the main risk of the company */
  risk: string;
  /** the company's own budget, if it is lower than the last profit */
  budget?: { text: string; source: [name: string, url: string] };
}

/** private/local/analysts.json, one entry per ticker. How to search: docs/ANALYST_SEARCH.md */
export interface AnalystFile {
  /** day of the last search, also if nothing was found */
  searched: string;
  ratings: Analyst[];
}
export interface RatingCheck {
  t: string;
  name: string;
  items: (Analyst & { id: string; seal: string; day: string; problem: string; answer: Answer | '' })[];
}

/** private/local/profiles.json, one entry per ticker, confirmed by the owner */
export interface ProfileFile {
  /** as the exchange names it */
  sector: string;
  source: Source;
  /** "2026-12-28" */
  confirmed: string;
  audit?: Stock['audit'];
}

export type FigureKey =
  | 'profit'
  | 'profitBefore'
  | 'eps'
  | 'epsBefore'
  | 'equity'
  | 'shares'
  | 'capital'
  | 'dps'
  | 'revenue'
  | 'cash'
  | 'invest'
  | 'interest'
  | 'interestIn'
  | 'debt'
  | 'leases'
  | 'liquid'
  | 'staff'
  | 'staffIn'
  | 'paidOut'
  | 'deducted'
  | 'profitPlain'
  | 'gain'
  | 'gainBefore'
  | 'rateAverage'
  | 'rateEnd';
/** private/local/figures.json, one entry per ticker */
export interface CompanyFigures {
  bank?: boolean;
  /** press: found only in the press, never used */
  reports: Record<
    string,
    { title: string; kind: 'statement' | 'decision' | 'press'; url: string; published: string; note?: string }
  >;
  figures: Figure[];
  /** the company moved the end of its financial year */
  yearEnd?: YearEnd;
  /** why profit divided by shares differs from the printed earnings per share */
  gap?: string;
  /** which profits give the last 12 months: ids of figures to add and to subtract */
  last12?: { plus: string[]; minus: string[]; note?: string };
}
/** A changed end of the financial year. All days as "2026-12-31". */
export interface YearEnd {
  /** last day of the last full year before the change */
  last: string;
  /** the short period in between. It is never used as a year. */
  short: { from: string; to: string };
  /** first full year after the change */
  next: { from: string; to: string };
  /** official source, and the day it was published */
  source: Source;
  published: string;
}
export interface Figure {
  key: FigureKey;
  /** from newer results: shown beside the last full year, not used for the valuation */
  newer?: boolean;
  /** a second newer period, for example "half": shown, but the main newer results are the ones without it */
  part?: string;
  /**
   * only for a number of shares: new shares that came after the last report. However few they are, nothing is compared
   * with the price until a yearly report includes them. Counts before the owner has checked it, to be careful.
   */
  fresh?: boolean;
  /** a fact that must stay visible beside the figure, for example a one-off gain */
  remark?: string;
  /** exactly as printed, for example "1,234,000". Two printed figures can be added: "1,000 + 200" */
  printed: string;
  /** 0.01 (piasters), 1, 1000, 1000000 or 1000000000, as the report says */
  unit: number;
  /** only for `capital`: the value of one share, by which the capital is divided */
  divide?: number;
  currency?: string;
  /** the day whose number of shares the figure is based on: end of the period, or the day of the dividend */
  day: string;
  period: string;
  /** first day of the period, only needed for the last 12 months */
  from?: string;
  report: string;
  page: number;
  /** in private/local/pictures/ */
  picture?: string;
  note?: string;
}
/** One company in the file with company figures: never pictures, answers, growth rates or anything of the owner */
export interface SharedCompany extends CompanyFigures {
  profile?: Omit<ProfileFile, 'confirmed'>;
}
/** The file the owner gives to another person */
export interface SharedFile {
  format: string;
  version: number;
  created: string;
  checksum: string;
  companies: Record<string, SharedCompany>;
}
/** local/shared.json in the copy for another person; `day`: when the sender made the file */
export type Shared = Record<string, { day: string; company: SharedCompany }>;
/** A company the owner can put into a file, or why not */
export type ShareChoice = { t: string; name: string; count: number; why: string };
/** Everything a file says about one company */
export interface SharedView {
  t: string;
  name: string;
  bank: boolean;
  warnings: string[];
  profile?: SharedCompany['profile'];
  yearEnd?: YearEnd;
  last12?: string;
  items: (CompanyCheck['items'][number] & { remark: string })[];
}
/** The same on the page of the other person */
export type SharedPage = (SharedView & {
  day: string;
  /** on the watchlist */
  listed: boolean;
  /** the program has not asked for splits yet */
  splits: boolean;
  growth?: GrowthFile;
})[];
export type Answer = 'correct' | 'wrong' | 'unsure';
/** private/local/checks.json: ticker, figure, answer of the owner */
export type Checks = Record<string, Record<string, { answer: Answer; seal: string; at: string }>>;
/** What the page "Check figures" shows */
export interface CompanyCheck {
  t: string;
  name: string;
  warnings: string[];
  items: {
    id: string;
    seal: string;
    newer: boolean;
    name: string;
    meaning: string;
    printed: string;
    unit: string;
    means: string;
    period: string;
    report: string;
    reportNote: string;
    url: string;
    page: number;
    published: string;
    picture: string;
    /** width and height of the picture */
    size?: [number, number];
    note: string;
    problem: string;
    answer: Answer | '';
  }[];
}

/** What the copy for another person on Windows shows about itself. Never the key. */
/** The encrypted file with the private data */
export interface BackupStatus {
  last?: string;
  days?: number;
  /** when a backup was put back: a page that was open before must not save its old entries */
  restored?: string;
  /** time for a new one */
  due: boolean;
}
export interface BackupContents {
  made: string;
  files: number;
  companies: number;
  purchases: number;
  dividends: number;
  sales: number;
  /** newest day of all prices in it */
  prices: string;
  /** files that are different here, or missing */
  different: number;
}
export interface LoginStatus {
  possible: boolean;
  on: boolean;
  /** it is on, but starts a program in another folder */
  other?: boolean;
}
export interface Pack {
  version: string;
  /** a newer version on the download page */
  newer: string;
  /** where the files of this person are */
  folder: string;
  /** ticker: name, for adding companies */
  names: Record<string, string>;
}
