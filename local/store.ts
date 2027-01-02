// All files of one user. They are in private/, which Git ignores.
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { parseEnv } from 'node:util';
import type { SignalFile } from '../src/calc/signals.ts';
import type { Meeting } from '../src/calc/what-if.ts';
import type { Settings } from '../src/state.ts';
import type { Certificate } from './certificate.ts';
import type {
  AnalystFile,
  AutoFile,
  Checks,
  CompanyFigures,
  CompanyFile,
  CpiFile,
  CycleFile,
  CycleProposed,
  IndexValue,
  GemFile,
  GemHistory,
  GemLimits,
  GrowthFile,
  IphoneFile,
  MarketFile,
  MarketId,
  NewsFile,
  NewsNames,
  ShortNames,
  RiskFile,
  WhatIfFile,
  NoticeFile,
  PriceFile,
  RequestEntry,
  ProfileFile,
  Shared,
} from './types.ts';

export const TICKER = /^[A-Z0-9]{2,8}$/;
export const INDEX = 'EGX30';
export const LIMIT = 20;
/** Not in a backup, see backupFiles() */
const LEFT_OUT = /^(local\/(iphone(\/|$|\.json$)|backup\.json$|backup\/before-restore-)|(.*\/)?reports(\/|$))/;
export type Land = 'EG' | 'AT';
const CPI: Record<Land, string> = { EG: 'cpi.json', AT: 'cpi-austria.json' };
const WATCHLIST_START =
  '# My watchlist (private)\n\nNever share this file. EGX Desk reads the tickers from the list below.\n';

export class Store {
  dir: string;
  env: string;
  /** the copy for another person on Windows: its files are not in the program folder */
  pack: boolean;
  /** dir: the private folder; env: the file with the key */
  constructor(dir: string, env: string, pack = false) {
    this.dir = dir;
    this.env = env;
    this.pack = pack;
    mkdirSync(join(dir, 'local', 'prices'), { recursive: true });
  }
  private path = (name: string) => join(this.dir, 'local', name);

  private read<T>(name: string, fallback: T): T {
    const path = this.path(name);
    if (!existsSync(path)) return fallback;
    try {
      return JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      throw new Error(
        `The file ${this.pack ? '' : 'private/'}local/${name} is damaged. Nothing was changed. Earlier copies of your settings are in ${this.pack ? `the folder ${join(this.dir, 'local', 'backup')}` : 'private/local/backup'}.`,
      );
    }
  }
  /** First writes a second file, so that a crash cannot leave half a file */
  private replace(path: string, text: string | Uint8Array, secret = false) {
    if (secret) rmSync(path + '.new', { force: true });
    writeFileSync(path + '.new', text, secret ? { mode: 0o600 } : {});
    renameSync(path + '.new', path);
  }
  private write(name: string, value: unknown, secret = false) {
    this.replace(this.path(name), JSON.stringify(value, null, 1) + '\n', secret);
  }

  key(): string {
    if (!existsSync(this.env)) return '';
    const key = (parseEnv(readFileSync(this.env, 'utf8')).EODHD_API_KEY ?? '').trim();
    return /^[\w.-]{8,}$/.test(key) && key !== 'your-key' ? key : '';
  }

  /** `text`: for the owner's copy, where the key is written into the file by hand */
  noKey = (text: string) =>
    this.pack ? 'No EODHD key is stored yet. Please enter it on the page “Start and key”.' : text;
  /** The key is only written, never given back to the page */
  saveKey = (key: string) => this.replace(this.env, `EODHD_API_KEY=${key}\n`, true);
  removeKey = () => rmSync(this.env, { force: true });

  watchlist(): string[] {
    const path = join(this.dir, 'watchlist.md');
    return existsSync(path) ? this.tickersIn(readFileSync(path, 'utf8')) : [];
  }
  tickersIn = (text: string) => [...new Set([...text.matchAll(/^\s*[-*]\s*([A-Z0-9]{2,8})\b/gm)].map((m) => m[1]!))];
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

  /** One copy a day of what the owner entered, from before the first change of that day. 30 are kept. */
  private backup(name: string, day: string, extra = '') {
    const path = this.path(name + '.json');
    if (!existsSync(path)) return;
    const dir = this.path('backup');
    mkdirSync(dir, { recursive: true });
    const copy = join(dir, `${name}-${day}${extra}.json`);
    if (existsSync(copy)) return;
    this.replace(copy, readFileSync(path, 'utf8'));
    const daily = readdirSync(dir).filter((f) => f.startsWith(name + '-') && /^[a-z]+-\d{4}-\d\d-\d\d\.json$/.test(f));
    for (const f of daily.sort().slice(0, -30)) rmSync(join(dir, f));
  }

  settings = () => this.read<Partial<Settings> | null>('settings.json', null);
  /** `time`: set when another browser replaces the settings, which needs its own copy */
  changeSettings(changes: Partial<Settings>, day: string, time = '') {
    const all = { ...this.settings(), ...changes };
    this.backup('settings', day);
    if (time) this.backup('settings', day, '-' + time);
    this.write('settings.json', all);
  }

  figures = () => this.read<Record<string, CompanyFigures>>('figures.json', {});
  /** numbers of shares from another place. Only for comparing, never used as a figure. */
  cross = () => this.read<Record<string, { shares: number }>>('cross.json', {});
  /** growth rates the owner has approved */
  growth = () => this.read<Record<string, GrowthFile>>('growth.json', {});
  /** growth rates that are entered on the page, in the copy for another person */
  changeGrowth(change: (all: Record<string, GrowthFile>) => void, day: string) {
    const all = this.growth();
    change(all);
    this.backup('growth', day);
    this.write('growth.json', all);
  }
  /** figures from a file of the sender. The owner's own copy never has them. */
  shared = (): Shared => (this.pack ? this.read<Shared>('shared.json', {}) : {});
  saveShared(all: Shared, day: string) {
    this.backup('shared', day);
    this.write('shared.json', all);
  }
  /** Saves a file for another person in the private folder. An earlier file is never replaced. */
  saveShareFile(day: string, text: string): string {
    const dir = join(this.dir, 'share');
    mkdirSync(dir, { recursive: true });
    for (let i = 1; ; i++) {
      const name = `EGX-Desk-figures-${day}${i > 1 ? `-${i}` : ''}.json`;
      const path = join(dir, name);
      if (!existsSync(path)) this.replace(path, text);
      else if (readFileSync(path, 'utf8') !== text) continue;
      return name;
    }
  }
  /** sectors and auditors' reservations */
  profiles = () => this.read<Record<string, ProfileFile>>('profiles.json', {});
  /** published opinions of analysts, found by a search */
  analysts = () => this.read<Record<string, AnalystFile>>('analysts.json', {});
  checks = () => this.read<Checks>('checks.json', {});
  saveCheck(t: string, id: string, check: Checks[string][string], day: string) {
    const all = this.checks();
    (all[t] ??= {})[id] = check;
    this.backup('checks', day);
    this.write('checks.json', all);
  }
  picture = (t: string, name: string) => this.path(join('pictures', t, name));
  /** Width and height from the beginning of the file, so that the page can keep the place free */
  pictureSize(t: string, name: string): [number, number] | undefined {
    let file: number | undefined;
    try {
      file = openSync(this.picture(t, name), 'r');
      const b = Buffer.alloc(24);
      if (readSync(file, b, 0, 24, 0) < 24 || b.toString('latin1', 1, 4) !== 'PNG') return;
      return [b.readUInt32BE(16), b.readUInt32BE(20)];
    } catch {
      return;
    } finally {
      if (file !== undefined) closeSync(file);
    }
  }

  /** hidden gems: figures from reports, the owner's limits, and when a company changed its group */
  gems = () => this.read<GemFile | null>('gems.json', null);
  gemLimits = () => this.read<Partial<GemLimits>>('gems-limits.json', {});
  saveGemLimits = (x: Partial<GemLimits>) => this.write('gems-limits.json', x);
  gemHistory = () => this.read<GemHistory>('gems-history.json', []);
  saveGemHistory = (x: GemHistory) => this.write('gems-history.json', x.slice(-500));

  /** ticker: name, from the provider's list of the exchange */
  symbols = () => this.read<Record<string, string>>('symbols.json', {});
  saveSymbols = (list: Record<string, string>) => this.write('symbols.json', list);

  /** automatic loading: switch, time, tries and arrival times */
  auto = (): AutoFile => ({ on: true, first: '18:00', tries: [], arrivals: [], ...this.read('auto.json', {}) });
  /** days on which the exchange is closed */
  closed = () => (this.auto().closed ?? []).map((x) => x.d);
  changeAuto(change: (a: AutoFile) => void) {
    const a = this.auto();
    change(a);
    this.write('auto.json', a);
  }

  notices = (): NoticeFile => ({
    ...{ limit: 5, move: true, signal: true, report: true, mac: true, items: [], done: [], seen: {} },
    ...this.read('notices.json', {}),
  });
  changeNotices(change: (f: NoticeFile) => void) {
    const f = this.notices();
    change(f);
    this.write('notices.json', f);
  }

  /** headlines from free feeds */
  news = (): NewsFile => ({ items: [], off: [], sources: {}, ...this.read('news.json', {}) });
  changeNews(change: (f: NewsFile) => void) {
    const f = this.news();
    change(f);
    this.write('news.json', f);
  }
  newsNames = () => this.read<NewsNames>('names.json', {});
  saveNewsNames = (names: NewsNames) => this.write('names.json', names);
  shortNames = () => this.read<ShortNames>('short-names.json', {});
  saveShortNames = (names: ShortNames) => this.write('short-names.json', names);

  /** official consumer price indexes of Egypt and Austria */
  cpi = (land: Land = 'EG'): CpiFile => ({ months: {}, checks: {}, ...this.read(CPI[land], {}) });
  changeCpi(change: (f: CpiFile) => void, land: Land = 'EG') {
    const f = this.cpi(land);
    change(f);
    this.write(CPI[land], f);
  }

  /** economic cycle */
  cycle = (): CycleFile => ({
    ...{ output: {}, growth: {}, jobs: {}, rates: [], saved: [] },
    ...this.read<Partial<CycleFile>>('cycle.json', {}),
  });
  changeCycle(change: (f: CycleFile) => void) {
    const f = this.cycle();
    change(f);
    this.write('cycle.json', f);
  }
  /** closing values of the index from before the stored prices, confirmed by the owner */
  indexOlder = () => this.read<IndexValue[]>('index-older.json', []);
  saveIndexOlder = (x: IndexValue[]) => this.write('index-older.json', x);
  worthProposed = () => this.read<{ index?: IndexValue[] }>('worth-proposed.json', {});
  cycleProposed = () => this.read<Partial<CycleProposed>>('cycle-proposed.json', {});

  /** “What if?”: events entered by hand, saved expectations, and the risk index */
  whatIf = (): WhatIfFile => ({
    ...{ typed: [], meetings: [], refused: [], saved: [] },
    ...this.read<Partial<WhatIfFile>>('what-if.json', {}),
  });
  changeWhatIf(change: (f: WhatIfFile) => void) {
    const f = this.whatIf();
    change(f);
    this.write('what-if.json', f);
  }
  /** Test signals, only on the owner's Mac */
  signals = (): SignalFile => ({
    ...{ happened: {}, saved: [] },
    ...this.read<Partial<SignalFile>>('signals.json', {}),
  });
  changeSignals(change: (f: SignalFile) => void) {
    const f = this.signals();
    change(f);
    this.write('signals.json', f);
  }
  /** The result of the test with past prices, written by hand */
  signalsPast = () => this.read<{ lines?: string[] }>('signals-past.json', {});
  whatIfPrepared = () => this.read<{ meetings?: Meeting[] }>('what-if-proposed.json', {});
  risk = (): RiskFile => ({ rows: [], ...this.read<Partial<RiskFile>>('risk-index.json', {}) });
  saveRisk = (f: RiskFile) => this.replace(this.path('risk-index.json'), JSON.stringify(f));

  /** world prices of gold, silver and oil, and two exchange rates */
  markets = (): Partial<Record<MarketId, MarketFile>> => this.read('markets.json', {});
  changeMarket(id: MarketId, change: (f: MarketFile) => void) {
    const all = this.markets();
    change((all[id] ??= { rows: [] }));
    this.write('markets.json', all);
  }

  /** the switch, the password (only its fingerprint) and the signed-in devices of "iPhone at home" */
  iphone = (): IphoneFile => ({
    ...{ on: false, sessions: [], wrong: { count: 0, round: 0, pause: 0, total: 0 } },
    ...this.read<Partial<IphoneFile>>('iphone.json', {}),
  });
  changeIphone(change: (f: IphoneFile) => void) {
    const f = this.iphone();
    change(f);
    this.write('iphone.json', f, true);
  }
  /** The key stays in this file, readable only by the owner. The file for the iPhone contains no secret. */
  saveCertificate({ cert, key, root }: Certificate) {
    mkdirSync(this.path('iphone'), { recursive: true, mode: 0o700 });
    this.replace(this.path('iphone/key.pem'), key, true);
    this.replace(this.path('iphone/cert.pem'), cert);
    this.replace(this.path('iphone/EGX-Desk.cer'), root);
  }
  certificate = () => ({
    cert: readFileSync(this.path('iphone/cert.pem'), 'utf8'),
    key: readFileSync(this.path('iphone/key.pem'), 'utf8'),
  });
  certificateForPhone = () => readFileSync(this.path('iphone/EGX-Desk.cer'));

  /** when the last backup was made, and when one was put back */
  backupNote = () => this.read<{ last?: string; restored?: string }>('backup.json', {});
  noteBackup = (x: { last?: string; restored?: string }) => this.write('backup.json', { ...this.backupNote(), ...x });

  /**
   * Everything in the private folder, except: the key, the access of the iPhone, hidden files,
   * the companies' reports (large, and public anyway) and what was replaced by an earlier backup.
   */
  backupFiles(): Map<string, Buffer> {
    const out = new Map<string, Buffer>();
    const key = this.key();
    const walk = (folder: string) => {
      for (const f of readdirSync(join(this.dir, folder), { withFileTypes: true })) {
        const path = folder + f.name;
        if (f.name.startsWith('.') || f.name.endsWith('.new') || LEFT_OUT.test(path)) continue;
        if (f.isDirectory()) walk(path + '/');
        else if (f.isFile() && join(this.dir, path) !== this.env) {
          const x = readFileSync(join(this.dir, path));
          if (key && x.includes(key)) throw new Error(`The file ${path} contains your EODHD key. No backup was made.`);
          // A damaged file must not get into a backup
          if (/^local\/[^/]+\.json$/.test(path)) this.read(path.slice(6), null);
          out.set(path, x);
        }
      }
    };
    walk('');
    return out;
  }
  private inBackup = (path: string) => !LEFT_OUT.test(path) && join(this.dir, path) !== this.env;
  /** Files of a backup that are missing here or have another content */
  differentFiles = (files: Map<string, Buffer>) =>
    [...files.keys()].filter((path) => {
      const here = join(this.dir, path);
      return this.inBackup(path) && !(existsSync(here) && readFileSync(here).equals(files.get(path)!));
    });
  /**
   * Puts the files of a backup back. What is replaced is kept in a folder of its own. Newer files stay.
   * First everything is written beside the old files, so that a full disk changes nothing.
   */
  restoreFiles(files: Map<string, Buffer>, now: Date): { changed: number; kept: string } {
    const all = new Map(files);
    // Requests already used today stay counted
    const old = all.get('local/requests.json');
    if (old) {
      const list = [...(JSON.parse(old.toString()) as RequestEntry[]), ...this.requests()];
      const one = new Map(list.map((x) => [`${x.at} ${x.name}`, x]));
      const sorted = [...one.values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
      all.set('local/requests.json', Buffer.from(JSON.stringify(sorted.slice(-2000), null, 1) + '\n'));
    }
    const list = this.differentFiles(all);
    const stamp = now.toISOString().slice(0, 19).replace(/[T:]/g, '-');
    const kept = join('local', 'backup', 'before-restore-' + stamp);
    const written: string[] = [];
    try {
      for (const path of list) {
        const here = join(this.dir, path);
        mkdirSync(dirname(here), { recursive: true });
        written.push(here + '.new');
        writeFileSync(here + '.new', all.get(path)!);
        if (!existsSync(here)) continue;
        const copy = join(this.dir, kept, path);
        mkdirSync(dirname(copy), { recursive: true });
        writeFileSync(copy, readFileSync(here));
      }
    } catch (e) {
      for (const x of written) rmSync(x, { force: true });
      throw e;
    }
    for (const path of list) renameSync(join(this.dir, path) + '.new', join(this.dir, path));
    return { changed: list.length, kept: existsSync(join(this.dir, kept)) ? join(this.dir, kept) : '' };
  }

  requests = () => this.read<RequestEntry[]>('requests.json', []);
  saveRequests = (list: RequestEntry[]) => this.write('requests.json', list.slice(-2000));
}
