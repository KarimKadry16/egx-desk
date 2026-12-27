import type { PriceEvent, Row } from '../src/calc/prices.ts';
import type { Data, SharesCount } from '../src/data/types.ts';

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
export interface Status {
  key: boolean;
  used: number;
  limit: number;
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
export type Page = { data: Data; status: Status };
