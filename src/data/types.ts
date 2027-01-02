import type { Diary } from '../calc/diary';
import type { Technical } from '../calc/technical';
import type { CyclePage } from '../calc/cycle';
import type { Piece } from '../calc/metals';
import type { PriceEvent } from '../calc/prices';
import type { WhatIfPage } from '../calc/what-if';
import type { Trades } from '../calc/real';

// The shape of the data file. The public site uses demo/data.json.
// Dates are written as "24 Dec 2026", "24 Dec 26" or "24 Dec".

/** [day, high, low, close] */
export type Bar = [day: string, high: number, low: number, close: number];
/** [label, address] */
export type Source = [name: string, url: string];
export type Point = [day: string, value: number];
export type Section = [title: string, text: string];

/** One company with everything the analysis needs. Per-share figures in EGP. */
export interface Stock {
  /** name */
  n: string;
  /** sector */
  sec: string;
  /** price */
  p: number;
  /** date of the price */
  d: string;
  /** earnings per share */
  eps?: number;
  /** why there are no company figures. Then nothing that needs them is calculated. */
  missing?: string;
  /** the same in a few words, for a list */
  short?: string;
  /** comparisons inside the report that are possible although `missing` is set */
  inside?: Inside;
  /** which figure is missing for a comparison, and what the owner has to do */
  open?: Partial<Record<Need, string>>;
  /** why there is no model value although there are company figures */
  wait?: string;
  /** the interest received is already inside the cash from operations */
  interestIn?: true;
  /** The report has already taken the payments to employees and the board off the cash from operations */
  staffIn?: true;
  /** figures from the company's reports, as shown on the page */
  report?: { rows: ReportRow[]; newer: ReportRow[]; notes?: ReportNote[] };
  /** what the reader must know about P/E, dividend yield and the age of the figures */
  remarks?: { old?: string; oldSource?: Source; pe?: string[]; equity?: string[]; yield?: string };
  /** what the report prints, where a calculated figure is used instead; `eps` in today's shares, `asPrinted` as in the report, missing if it prints none */
  printed?: { eps?: number; asPrinted?: number; grow?: number; equity?: number; equityUsed?: number };
  /** the last 12 months, only for information: never used for scores or the model value */
  last12?: { eps: number; period: string; basis: string; note?: string };
  /** newest confirmed number of shares; `calculated` from the capital in the report */
  count?: { shares: number; day: string; calculated?: boolean };
  /** the figures come from a file and were checked by its sender; `splits`: not asked for yet */
  sender?: { day: string; splits?: boolean };
  /** a reservation of the auditor; `settled` if a newer report corrected it */
  audit?: { text: string; settled?: boolean; source: Source };
  /** confirmed splits, to compare older price targets with today's price */
  splits?: PriceEvent[];
  /** typical value traded a day, EGP */
  turnover?: number | null;
  /** forecast earnings per share */
  feps?: number;
  /** dividend per share */
  dps?: number;
  /** free cash flow per share */
  fcf?: number;
  /** operating cash flow per share */
  ocf?: number;
  /** book value per share (banks) */
  bv?: number;
  /** return on equity, % */
  roe?: number;
  /** debt to equity */
  de?: number;
  /** the newest checked profit and that of the same time one year before, EGP. `plain`: without a one-off gain the company states. */
  result?: Result;
  /** loans against cash at the end of the year, in the currency of the report. Only to be compared with each other. */
  loans?: { more: boolean; day: string };
  /** last profit growth, % */
  grow?: number;
  bank?: number;
  /** starting figure of the valuation, EGP a share */
  b?: number;
  /** growth in years 1 to 5, as a fraction */
  g: number;
  /** how the starting figure was chosen */
  basis: string;
  /** banks: part of the profit that stays in the bank. Without it the 66% of the mockup is used. */
  keep?: number;
  /** decimals of the figures per share, if the report prints more than two */
  digits?: { eps?: number; dps?: number; printed?: number };
  /** a growth rate the owner has approved, and what must be shown with the model value */
  approved?: Approved;
  /** published opinions, only for information: no calculation may use them */
  analysts?: Analysts;
  /** dividend source, and why */
  src: string;
  why: string;
  /** single closing prices for the long chart */
  s?: Point[];
  links?: Source[];
  risk: string;
}

/** `from` and `to`: first and last day, if the report says them */
export interface Result {
  now: number;
  before: number;
  period: string;
  plain?: true;
  from?: string;
  to?: string;
}
/**
 * Figures that are only compared with each other, inside the same report. They need no exchange rate and no number of
 * shares of today. Never used beside a price.
 */
export interface Inside {
  /** not Egyptian pounds */
  cur?: string;
  /** the number of shares changed on this day, after the report */
  before?: string;
  eps?: number;
  dps?: number;
  fcf?: number;
  de?: number;
  bank?: number;
  result?: Result;
}
export type Need = 'debt' | 'dps' | 'eps' | 'fcf' | 'profit';

/** A published opinion of a named bank, broker or research house */
export interface Analyst {
  house: string;
  /** as published */
  rating: string;
  /** what the house calls its value */
  kind?: 'Price target' | 'Fair value';
  target?: number;
  /** if a range was published */
  to?: number;
  currency?: string;
  /** "2026-12-24" */
  date: string;
  /** day of the prices the report uses, if it is known and differs: decides whether a split comes later */
  basis?: string;
  link: string;
  /** what was read: the report itself, or a news article about it */
  saw: 'original' | 'article';
  /** what the reader must know, from the source */
  note?: string;
}
export interface Analysts {
  /** day of the last search; missing if nobody has searched yet */
  searched?: string;
  /** confirmed by the owner, newest first */
  list: Analyst[];
  /** found, but not checked yet */
  waiting: number;
  /** checked, but not confirmed by the owner */
  refused?: number;
  /** last change of the number of shares that was no split */
  change?: { date: string; name: string };
}

export interface Approved {
  /** "2026-12-27" */
  day: string;
  reason: string;
  /** the starting figure that is not used: its name and value a share */
  other?: { name: string; b: number; digits?: number };
  /** The full year is old. Without a figure for the last 12 months the signal cannot be tested. */
  recent?: { b?: number; period?: string; basis?: string };
  /** the company's own budget, if it is lower than the last profit */
  budget?: { text: string; source: Source };
}

/** What the reader must know about the figures of a company, with the page of the report that proves it */
export interface ReportNote {
  text: string;
  source?: Source;
}

/** One figure from a report. Without a value the reason says why. */
export interface ReportRow {
  name: string;
  value: string | null;
  /** the same figure in today's shares, after a split */
  adjusted?: string;
  /** what the program uses instead, for example after the employees' part of the profit */
  calculated?: string;
  /** a figure in another currency, in pounds, with the rate printed in the same report */
  pounds?: string;
  reason: string;
  /** a fact that belongs to the figure, for example a one-off gain */
  remark?: string;
  period: string;
  published: string;
  source: Source;
}

/** Number of shares from a given day on */
export interface SharesCount {
  date: string;
  shares: number;
  reason?: string;
}

export interface DailyPrices {
  /** why the prices cannot be used for levels at the moment */
  stop?: string;
  u: string;
  /** 52-week low and high */
  w: number[];
  /** oldest day first */
  r: Bar[];
}

/** One line of the company list */
export interface Company {
  t: string;
  n: string;
  sec: string;
  /** forecast profit growth a year, % */
  g: number | null;
  /** dividend yield, % */
  y: number | null;
  pe: number | null;
  /** price in EGP and market value in EGP billion; without a price the figures cannot be used yet */
  p?: number;
  m?: number;
}

/** [rating, average target, number of analysts, date] */
export type Rating = [rating: string, target: number, analysts: number, date: string];

export interface NewsItem {
  t: string[];
  h: string;
  d: string;
  /** 30 seconds; 3 minutes adds b; the full article adds c */
  a: string;
  b: string[];
  c: Section[];
  l: Source[];
}

/** A real headline, local mode only. No text of the article is stored. */
export interface NewsHeadline {
  id: string;
  title: string;
  lang: 'ar' | 'en';
  /** exact time, and the day in Cairo */
  at: string;
  day: string;
  /** companies of the watchlist */
  about: string[];
  /** those the headline itself is about; not the companies in a list of active shares */
  named: string[];
  /** about the Egyptian market */
  market: boolean;
  /** all websites that report the same event */
  links: { source: string; url: string; title: string }[];
}
export interface NewsPage {
  items: NewsHeadline[];
  /** notices the owner has not read yet */
  notices: { t: string; text: string; at: string }[];
  today: string;
  /** last look, as text */
  tried?: string;
  /** the first day with complete news, if that is less than a week ago */
  since?: string;
  sources: { id: string; name: string; home: string; on: boolean; ok?: string; error?: string; left: number }[];
  byHand: Source[];
  /** names that are looked for, by ticker */
  names: Record<string, string[]>;
  /** short names for headlines, and other companies that are called alike */
  shorts: Record<string, { short: string[]; others: string[] }>;
}

/** Dated or version-specific texts, so that none are written into the program */
export interface Meta {
  demo: boolean;
  /** why groups, planner and search are empty */
  noFigures?: string;
  /** the copy for another person, whose company figures come from a file */
  sender?: boolean;
  tradingView: boolean;
  /** line above the headline, if the index and the companies are from different days */
  brief?: string;
  source: string;
  date: string;
  day: string;
  firstDay: string;
  example: string;
  exampleAdd: string;
  indexTitle: string;
  indexNote: string;
  indexLevels: string;
  newsNote: string;
  companies: string;
  groupsHow: string[];
  groupsNote: string;
  priceNote: string;
}

/** Consumer price index of Egypt or Austria */
export interface CpiPage {
  today: string;
  /** oldest first; `year`: change in a year, %; `seal`: what the owner sees when answering */
  months: { m: string; v: number; year?: number; seal: string; answer?: 'correct' | 'wrong' }[];
  /** day of the last success, as text, and what went wrong since */
  ok?: string;
  error?: string;
  /** Austria: the owner has checked the first figures. Before that they are not used. */
  approved?: boolean;
}

/** ["2026-12-24", value] */
export type DayValue = [day: string, value: number];
/** One world price or exchange rate */
export interface MarketPrices {
  /** oldest first */
  rows: DayValue[];
  source: Source;
  /** why there is no price */
  missing?: string;
  /** why the newest price is not from the last day */
  old?: string;
  /** what kind of price it is */
  note?: string;
}
/** World prices: gold, silver and Brent in dollars, pounds for one dollar, dollars for one euro */
export interface Markets extends Record<'gold' | 'silver' | 'brent' | 'pound' | 'euro', MarketPrices> {
  /** private copies only: requests that are needed now, and why they wait */
  load?: { count: number; why: string };
}

/** Closing values of the index, oldest first. `older`: confirmed values from before the stored ones, with their source */
export interface WorthPage {
  name: string;
  closes: DayValue[];
  older: { d: string; v: number; source: string; url: string }[];
  /** prepared figures the owner has not confirmed yet */
  proposed?: { seal: string; list: { text: string; source: string; url?: string }[] };
}

/** ticker: [number of shares, average cost] */
export type Holdings = Record<string, number[]>;

export interface Data {
  STOCKS: Record<string, Stock>;
  DAILY: Record<string, DailyPrices>;
  ALL: Company[];
  /** dividend yield from a second source */
  YIELD2: Record<string, number>;
  RATE: Record<string, Rating>;
  /** first watchlist, analysed stocks and holdings of a new visitor */
  /** companies without a price whose figures were read already: how many still wait for the owner's check */
  noPrice?: Record<string, number>;
  DEFAULT: string[];
  ASKED: string[];
  HOLD: Holdings;
  INDEX: Point[];
  NEWS: NewsItem[];
  /** real headlines, local mode only */
  news?: NewsPage;
  cpi?: CpiPage;
  /** price index of Austria, for purchases in euros. Never sent to the iPhone. */
  cpiEuro?: CpiPage;
  /** first purchases and pieces of gold of a new visitor. Without METALS the page has no such part, as on the iPhone. */
  TRADES?: Trades;
  METALS?: Piece[];
  /** facts about the price and the test of simple rules, for each company with daily prices */
  TECH?: Record<string, Technical>;
  /** invented notes of the demo */
  DIARY?: Diary;
  /** only on the owner's Mac: own figures on “Economic cycle” and the investment diary */
  OWN?: true;
  /** only in the demo: invented prices of a dealer */
  DEALER?: Record<string, { p: number; d: string; source: string }>;
  markets: Markets;
  cycle: CyclePage;
  /** “Was it worth it?”: what the own purchases are compared with */
  worth?: WorthPage;
  /** “What if?”: events, past cases and saved expectations */
  whatIf?: WhatIfPage;
  BRIEF: { a: Section; b: Section[]; c: Section[]; l: Source[] };
  META: Meta;
}
