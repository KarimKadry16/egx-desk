// The only place that talks to the data provider. Another provider would replace this file.
import type { Row } from '../src/calc/prices.ts';
import { INDEX, LIMIT, type Store } from './store.ts';

export class LoadError extends Error {
  /** true: further requests are useless today */
  stop: boolean;
  /** true: the provider does not know the key */
  refused: boolean;
  /** number of the answer */
  status: number;
  constructor(message: string, stop = false, refused = false, status = 0) {
    super(message);
    this.status = status;
    this.stop = stop;
    this.refused = refused;
  }
}
type Fetch = (url: string, options: RequestInit) => Promise<Response>;

/** Requests of today. The provider counts by the day in Greenwich time. */
export function usedToday(store: Store, now: Date) {
  const day = now.toISOString().slice(0, 10);
  return store.requests().filter((r) => r.day === day).length;
}

export class Eodhd {
  private store: Store;
  private fetch: Fetch;
  private now: () => Date;
  constructor(store: Store, fetch: Fetch = globalThis.fetch, now = () => new Date()) {
    this.store = store;
    this.fetch = fetch;
    this.now = now;
  }

  used = () => usedToday(this.store, this.now());
  left = () => Math.max(0, LIMIT - this.used());

  private async get(name: string, path: string, params: Record<string, string> = {}): Promise<unknown> {
    const key = this.store.key();
    if (!key) throw new LoadError(this.store.noKey('No EODHD key found in the file .env.'), true);
    if (!this.left()) throw new LoadError(`Today's ${LIMIT} requests are used up. Please continue tomorrow.`, true);
    const at = this.now().toISOString();
    const entry = { day: at.slice(0, 10), at, name, status: 'no answer' as number | string };
    // Counted before it is sent, so that a crash can never lead to too many requests
    const log = [...this.store.requests(), entry];
    this.store.saveRequests(log);
    const query = new URLSearchParams({ ...params, fmt: 'json', api_token: key });
    let answer: Response;
    try {
      answer = await this.fetch(`https://eodhd.com/api/${path}?${query}`, {
        signal: AbortSignal.timeout(20000),
        redirect: 'error',
      });
    } catch {
      // The original message could contain the address and with it the key
      throw new LoadError('EODHD did not answer. Is this computer online?', true);
    }
    entry.status = answer.status;
    this.store.saveRequests(log);
    if (answer.status === 401 || answer.status === 403)
      throw new LoadError(
        'EODHD did not accept the key, or the free plan does not include this.',
        true,
        answer.status === 401,
        answer.status,
      );
    if (answer.status === 402 || answer.status === 429)
      throw new LoadError('EODHD says that the limit is reached. Please continue tomorrow.', true);
    if (answer.status === 404) throw new LoadError('EODHD does not know this ticker.', false, false, 404);
    if (!answer.ok) throw new LoadError(`EODHD answered with error ${answer.status}.`);
    try {
      return await answer.json();
    } catch {
      throw new LoadError('EODHD sent an unreadable answer.');
    }
  }

  async prices(t: string, from: string): Promise<Row[]> {
    const list = await this.get(`prices ${t}`, `eod/${t}.${t === INDEX ? 'INDX' : 'EGX'}`, { from });
    if (!Array.isArray(list)) throw new LoadError('EODHD sent no list of prices.');
    return list.map((x) => [String(x?.date), x?.open, x?.high, x?.low, x?.close, x?.volume ?? 0]);
  }
  /** Closing values of gold, silver, oil or a currency. One request, like any other price. */
  async market(symbol: string, from: string): Promise<[string, number][]> {
    const list = await this.get(`prices ${symbol}`, `eod/${symbol}.FOREX`, { from });
    if (!Array.isArray(list)) throw new LoadError('EODHD sent no list of prices.');
    return list.flatMap((x): [string, number][] => (x?.date ? [[String(x.date), x.close]] : []));
  }
  /** Splits as [date, ratio]; 2 means one old share became two */
  async splits(t: string, from: string): Promise<[string, number][]> {
    const list = await this.get(`splits ${t}`, `splits/${t}.EGX`, { from });
    if (!Array.isArray(list)) throw new LoadError('EODHD sent no list of splits.');
    return list.flatMap((x): [string, number][] => {
      const [a, b] = String(x?.split).split('/').map(Number);
      const ratio = a! / b!;
      return /^\d{4}-\d\d-\d\d$/.test(x?.date) && ratio > 0 && isFinite(ratio) ? [[x.date, ratio]] : [];
    });
  }
  async symbols(): Promise<Record<string, string>> {
    const list = await this.get('list of companies', 'exchange-symbol-list/EGX');
    if (!Array.isArray(list) || !list.length) throw new LoadError('EODHD sent no list of companies.');
    return Object.fromEntries(list.map((x) => [String(x?.Code), String(x?.Name)]));
  }
}
