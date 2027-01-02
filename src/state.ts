import type { Diary } from './calc/diary';
import { FEE } from './calc/technical';
import { isPiece, type Piece } from './calc/metals';
import { goodPrices, type DealerPrices } from './calc/dealer';
import { owned, type Row, type Trades } from './calc/real';
import type { Watching } from './calc/watching';
import type { OwnRating } from './calc/ratings';
import type { CpiPage, Data, Holdings, Stock } from './data/types';
import type { Html } from './ui/html';
import {
  ASSUMPTIONS,
  INFLATION,
  OWN_CYCLE,
  GROUP_LINES,
  PLAN,
  SEARCH,
  type Assumptions,
  type GroupLines,
  type Inflation,
  type OwnCycle,
  type PlanSettings,
  type SearchFilter,
} from './settings';

export type ReadLength = '30' | '3' | 'full';

/** What the visitor enters. Local mode keeps it in private/local/settings.json. */
export interface Settings {
  read: ReadLength;
  asked: string[];
  /** companies entered by hand */
  mine: Record<string, Stock>;
  hold: Holdings;
  /** purchases with dates and received dividends */
  trades: Trades;
  /** own gold and silver. Never sent to the iPhone. */
  metals: Piece[];
  /** “My gold” on the first page: 'hide' without grams and money. Never sent to the iPhone. */
  goldBox: 'show' | 'hide';
  /** what a dealer pays for one piece, by kind of piece */
  dealer: DealerPrices;
  assume: Assumptions;
  type: GroupLines;
  plan: PlanSettings;
  /** local mode only */
  inflation: Inflation;
  filter: SearchFilter;
  /** published analyst ratings entered by hand, local mode only */
  ratings: Record<string, OwnRating[]>;
  /** cash reserve and limit for a sector. Only on the owner's Mac, never sent to the iPhone. */
  reserve: OwnCycle;
  /** own reasons for buying and selling. Only on the owner's Mac and in the demo, never sent to the iPhone. */
  diary: Diary;
  /** “Technical check”: fee for each purchase and each sale in the test, % */
  tech: { fee: number };
  /** companies marked by hand as only watched, or as own ones. Only in the private copies, never sent to the iPhone. */
  watching: Watching;
}

/** Damaged entries must not stop the page: the shape has to match the default */
function accept<T>(saved: unknown, fallback: T): T {
  return saved == null || typeof saved !== typeof fallback || Array.isArray(saved) !== Array.isArray(fallback)
    ? structuredClone(fallback)
    : (saved as T);
}
// In the demo everything the visitor enters stays in this browser.
// The keys start with "egx." and must not change.
function fromBrowser(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem('egx.' + key) ?? 'null');
  } catch {
    return null;
  }
}

/** Local mode keeps the watchlist and the settings in files instead of the browser */
export type Files = {
  saveWatch: (list: string[]) => void;
  saved: Partial<Settings>;
  save: (changes: Partial<Settings>) => void;
};

export function createState(data: Data, files?: Files) {
  const load = <T>(key: string, fallback: T) =>
    accept(files ? files.saved[key as keyof Settings] : fromBrowser(key), fallback);
  const settings: Settings = {
    read: load<ReadLength>('read', '30'),
    asked: load<string[]>('asked', data.ASKED),
    mine: load<Record<string, Stock>>('mine', {}),
    hold: load<Holdings>('hold', data.HOLD),
    trades: load<Trades>('trades', data.TRADES ?? {}),
    metals: load<Piece[]>('metals', data.METALS ?? []).filter(isPiece),
    goldBox: load<'show' | 'hide'>('goldBox', 'show'),
    dealer: goodPrices(load('dealer', { ...data.DEALER })),
    assume: { ...ASSUMPTIONS, ...load('assume', {}) },
    type: { ...GROUP_LINES, ...load('type', {}) },
    plan: { ...structuredClone(PLAN), ...load('plan', {}) },
    inflation: { ...INFLATION, ...load('inflation', {}) },
    filter: { ...SEARCH, ...load('filter', {}) },
    ratings: load<Record<string, OwnRating[]>>('ratings', {}),
    reserve: { ...OWN_CYCLE, ...load('reserve', {}) },
    tech: { fee: FEE, ...load('tech', {}) },
    watching: load<Watching>('watching', {}),
    diary: load<Diary>('diary', structuredClone(data.DIARY ?? {})),
  };
  const state = {
    ...settings,
    watch: files ? [...data.DEFAULT] : load<string[]>('watch', data.DEFAULT),
    /** chosen ticker on the news page, not saved */
    news: 'All',
    /** the phase chosen on “Economic cycle”; empty: the one of today */
    phase: '',
    /** the list of own and watched companies is open, not saved */
    watchingOpen: false,
    /** the event chosen on “What if?” */
    event: '',
  };
  const save = (key: Exclude<keyof typeof state, 'news'>) => {
    if (files) return key === 'watch' ? files.saveWatch(state.watch) : files.save({ [key]: state[key] });
    try {
      localStorage.setItem('egx.' + key, JSON.stringify(state[key]));
    } catch {
      // private windows may not allow saving
    }
  };
  const get = (t: string): Stock | undefined => data.STOCKS[t] || state.mine[t];
  /** Shares held today and their average cost */
  const holdings = (): Holdings => owned(state.trades, state.hold, (t) => get(t)?.splits);
  return Object.assign(state, { save, get, holdings });
}
export type State = ReturnType<typeof createState>;
/** Own figures for the economic cycle: only the private copies bring this code */
export type OwnCycleParts = {
  answer: (c: Context, question: string) => Html | '';
  part: (c: Context, good: boolean) => Html | '';
  listen: (c: Context) => void;
};
/** What every view needs */
export type Context = {
  data: Data;
  state: State;
  /** local mode: loading prices, warnings and questions */
  panel?: () => Html;
  /** the owner's Mac: own figures on “Economic cycle” */
  ownCycle?: OwnCycleParts;
  /** the owner's own copy: links for looking up dealer prices by hand */
  dealers?: { name: string; url: string; what: string }[];
  /** private copies: comparing the price indexes with the official figures */
  indexCheck?: (cpi: CpiPage, used: { rows: Row[]; last: string }, austria?: boolean) => Html;
};
