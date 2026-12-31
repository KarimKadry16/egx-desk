// Default settings. Changing one needs the owner's approval.

/** Valuation: required return today and in ten years, long-term growth, lower and upper limit. All in %. */
export interface Assumptions {
  r0: number;
  r1: number;
  gt: number;
  mos: number;
  up: number;
}
export const ASSUMPTIONS: Assumptions = { r0: 24, r1: 16, gt: 7, mos: 25, up: 25 };

/** Lines between growth and income, in % */
export interface GroupLines {
  g: number;
  y: number;
}
export const GROUP_LINES: GroupLines = { g: 15, y: 5 };

export type Side = 'G' | 'I';
export interface PlanSettings {
  /** amount in EGP */
  amt: number;
  /** growth part, % */
  gp: number;
  /** companies per group */
  n: number;
  /** sorting of growth and income companies: m size, g growth, y yield, pe P/E */
  rg: string;
  ri: string;
  /** smallest company, EGP billion */
  size: number;
  /** one company per sector */
  sec: number;
  /** leave out uncovered dividends */
  avoid: number;
  /** hoped gain, deposit rate and price fall in the weak case, % */
  goal: number;
  dep: number;
  fall: number;
  /** chosen companies and own weights */
  pick: { t: string; G: Side }[];
  w: Record<string, number>;
}
export const PLAN: PlanSettings = {
  ...{ amt: 50000, gp: 50, n: 3, rg: 'm', ri: 'm', size: 10, sec: 1, avoid: 1 },
  ...{ goal: 50, dep: 20, fall: 30, pick: [], w: {} },
};

/** Past inflation to compare with, %, its month ("2026-11") and source. Local mode only. */
export interface Inflation {
  rate: number;
  month: string;
  source: string;
}
export const INFLATION: Inflation = {
  ...{ rate: 14.3, month: '2026-11', source: 'CAPMAS, annual urban inflation, Egypt' },
};

/** Find stocks: highest P/E, lowest return on equity, lowest yield, highest debt to equity */
export interface SearchFilter {
  pe: number;
  roe: number;
  dy: number;
  de: number;
}
export const SEARCH: SearchFilter = { pe: 12, roe: 20, dy: 0, de: 1 };

/** "Economic cycle", only on the owner's Mac: cash reserve, expenses of a month, wanted months, and the owner's own limit for one sector, % */
export interface OwnCycle {
  cash?: number;
  spend?: number;
  months?: number;
  sector: number;
}
export const OWN_CYCLE: OwnCycle = { sector: 40 };
