// All files of one user. They are in private/, which Git ignores.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import type { CompanyFile, PriceFile, RequestEntry } from './types.ts';

export const TICKER = /^[A-Z0-9]{2,8}$/;
export const INDEX = 'EGX30';
export const LIMIT = 20;
const WATCHLIST_START =
  '# My watchlist (private)\n\nNever share this file. EGX Desk reads the tickers from the list below.\n';

export class Store {
  dir: string;
  env: string;
  /** dir: the private folder; env: the file with the key */
  constructor(dir: string, env: string) {
    this.dir = dir;
    this.env = env;
    mkdirSync(join(dir, 'local', 'prices'), { recursive: true });
  }
  private path = (name: string) => join(this.dir, 'local', name);

  private read<T>(name: string, fallback: T): T {
    const path = this.path(name);
    if (!existsSync(path)) return fallback;
    try {
      return JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      throw new Error(`The file private/local/${name} is damaged. Nothing was changed.`);
    }
  }
  /** First writes a second file, so that a crash cannot leave half a file */
  private replace(path: string, text: string) {
    writeFileSync(path + '.new', text);
    renameSync(path + '.new', path);
  }
  private write(name: string, value: unknown) {
    this.replace(this.path(name), JSON.stringify(value, null, 1) + '\n');
  }

  key(): string {
    if (!existsSync(this.env)) return '';
    const key = (parseEnv(readFileSync(this.env, 'utf8')).EODHD_API_KEY ?? '').trim();
    return /^[\w.-]{8,}$/.test(key) && key !== 'your-key' ? key : '';
  }

  watchlist(): string[] {
    const path = join(this.dir, 'watchlist.md');
    if (!existsSync(path)) return [];
    const found = [...readFileSync(path, 'utf8').matchAll(/^\s*[-*]\s*([A-Z0-9]{2,8})\b/gm)].map((m) => m[1]!);
    return [...new Set(found)];
  }
  saveWatchlist(list: string[]) {
    const path = join(this.dir, 'watchlist.md');
    const old = existsSync(path) ? readFileSync(path, 'utf8') : WATCHLIST_START;
    // Everything the owner wrote around the list stays
    const text = old
      .split(/\r?\n/)
      .filter((l) => !/^\s*[-*]\s*[A-Z0-9]{2,8}\b/.test(l))
      .join('\n')
      .trimEnd();
    this.replace(path, `${text}\n\n${list.map((t) => `- ${t}\n`).join('')}`);
  }

  prices = (t: string) => this.read<PriceFile | null>(`prices/${t}.json`, null);
  savePrices = (t: string, file: PriceFile) => this.replace(this.path(`prices/${t}.json`), JSON.stringify(file));
  loaded = () => readdirSync(this.path('prices')).flatMap((f) => (f.endsWith('.json') ? [f.slice(0, -5)] : []));

  companies = () => this.read<Record<string, CompanyFile>>('companies.json', {});
  changeCompany(t: string, change: (c: CompanyFile) => void) {
    const all = this.companies();
    change((all[t] ??= {}));
    this.write('companies.json', all);
  }

  /** ticker: name, from the provider's list of the exchange */
  symbols = () => this.read<Record<string, string>>('symbols.json', {});
  saveSymbols = (list: Record<string, string>) => this.write('symbols.json', list);

  requests = () => this.read<RequestEntry[]>('requests.json', []);
  saveRequests = (list: RequestEntry[]) => this.write('requests.json', list.slice(-2000));
}
