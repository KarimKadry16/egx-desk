// "What if?": the events of a place, when they count, and what the studies agree on. The studies themselves are in
// what-if-sources.ts, which only the private copies have. The public demo has invented ones.
export type EventId =
  | 'rateUp'
  | 'rateDown'
  | 'pound'
  | 'fedUp'
  | 'fedDown'
  | 'oilUp'
  | 'oilDown'
  | 'worse'
  | 'better'
  | 'cpiUp'
  | 'cpiDown';
export type Kind = 'index' | 'share' | 'gold' | 'oil';
export type Direction = 'up' | 'down' | 'unclear';
type View = { dir: 'up' | 'down'; until: 5 | 20 };

/** `full`: all of it was read. `summary`: only its summary. */
export interface Study {
  who: string;
  says: string;
  /** `press`: a report about one single day, no study */
  read: 'full' | 'summary' | 'press';
  /** whether it supports an effect, or finds none or another one */
  side: 'for' | 'against';
  url: string;
}
export interface EventInfo {
  name: string;
  /** when it counts */
  when: string;
  /** fixed words that mark a headline */
  words: RegExp;
  /** what most of the studies agree on. Everything else is unclear. */
  view: { index?: View; gold?: View; oil?: View };
  /** entered by hand, because the program does not see it itself */
  byHand?: true;
}

const RATE_WORDS = /central bank of egypt|\bcbe\b|interest rate|أسعار الفائدة|سعر الفائدة|البنك المركزي المصر/i;
const FED_WORDS = /federal reserve|\bthe fed\b|\bfed\b|fomc|الفيدرالي|الفدرالي/i;
const OIL_WORDS = /\bbrent\b|\bcrude\b|oil prices?|opec|أسعار النفط|خام برنت|أوبك/i;
const REGION_WORDS =
  /\bwar\b|cease-?fire|missile|air ?strikes?|truce|red sea|حرب|هدنة|وقف إطلاق النار|صواريخ|البحر الأحمر/i;
const INFLATION_WORDS = /\binflation\b|consumer prices?|التضخم/i;
const RATE_WHEN = 'The central bank of Egypt changes its deposit rate. The decisions come from “Economic cycle”.';
const FED_WHEN = 'The central bank of the USA changes its interest rate.';

/** The order is that of the buttons */
export const EVENTS: Record<EventId, EventInfo> = {
  rateUp: { name: 'Egypt raises interest rates', when: RATE_WHEN, words: RATE_WORDS, view: {} },
  rateDown: { name: 'Egypt cuts interest rates', when: RATE_WHEN, words: RATE_WORDS, view: {} },
  pound: {
    name: 'The pound falls strongly',
    when: 'One US dollar costs at least 5% more pounds than 5 days before.',
    words: /devalu|currency float|exchange rate|pound (falls|slides|drops|weakens)|تعويم|سعر الدولار|سعر الصرف/i,
    view: { index: { dir: 'up', until: 20 } },
  },
  fedUp: {
    ...{ name: 'The US Fed raises interest rates', when: FED_WHEN, words: FED_WORDS, byHand: true },
    view: { index: { dir: 'down', until: 20 }, gold: { dir: 'down', until: 20 } },
  },
  fedDown: {
    ...{ name: 'The US Fed cuts interest rates', when: FED_WHEN, words: FED_WORDS, byHand: true },
    view: { index: { dir: 'up', until: 20 }, gold: { dir: 'up', until: 20 } },
  },
  oilUp: {
    ...{ name: 'Oil jumps', when: 'Brent oil costs at least 10% more than 5 days before.' },
    ...{ words: OIL_WORDS, view: {} },
  },
  oilDown: {
    ...{ name: 'Oil falls', when: 'Brent oil costs at least 10% less than 5 days before.' },
    ...{ words: OIL_WORDS, view: {} },
  },
  worse: {
    name: 'A crisis in the region gets worse',
    when: 'The Geopolitical Risk Index, average of 7 days, is at least 1.5 times as high as a month before, and at least 1.5 times its usual level. It looks at the whole world, not only at this region.',
    words: REGION_WORDS,
    view: { index: { dir: 'down', until: 5 }, gold: { dir: 'up', until: 5 } },
  },
  better: {
    name: 'A crisis in the region gets better',
    when: 'The Geopolitical Risk Index, average of 7 days, is at least a third lower than a month before. It looks at the whole world, not only at this region.',
    ...{ words: REGION_WORDS, view: {} },
  },
  cpiUp: {
    ...{ name: 'Inflation is higher than before', words: INFLATION_WORDS, view: {} },
    when: 'The yearly inflation of a month is at least 0.5 points higher than that of the month before.',
  },
  cpiDown: {
    ...{ name: 'Inflation is lower than before', words: INFLATION_WORDS, view: {} },
    when: 'The yearly inflation of a month is at least 0.5 points lower than that of the month before.',
  },
};
export const IDS = Object.keys(EVENTS) as EventId[];
export const isEvent = (x: unknown): x is EventId => typeof x === 'string' && Object.hasOwn(EVENTS, x);
