// Headlines from free news feeds: only source, date, headline and link, and only on this computer.
// The feeds are the same for everybody. Companies are found here, so no website learns the watchlist.
import { createHash } from 'node:crypto';
import type { NewsHeadline, NewsPage } from '../src/data/types.ts';
import { addDays, cairo, fullLabel } from './calendar.ts';
import type { Store } from './store.ts';
import type { NewsFile, NewsNames, ShortName } from './types.ts';

export interface NewsSource {
  id: string;
  name: string;
  home: string;
  /** links must lead to this website */
  host: string;
  lang: 'ar' | 'en';
  feeds: string[];
}
/** Free feeds whose rules allow automatic reading, checked on 28 December 2026. See docs/NEWS.md */
export const SOURCES: NewsSource[] = [
  {
    ...{ id: 'alborsa', name: 'Al Borsa', home: 'https://alborsaanews.com/', host: 'alborsaanews.com', lang: 'ar' },
    feeds: [
      'https://alborsaanews.com/category/البورصة-والشركات/feed',
      'https://alborsaanews.com/category/البنوك/feed',
      'https://alborsaanews.com/category/العقارات/feed',
    ],
  },
  {
    ...{ id: 'amwal', name: 'Amwal Al Ghad', home: 'https://amwalalghad.com/', host: 'amwalalghad.com' },
    lang: 'ar',
    feeds: [
      'https://amwalalghad.com/category/egyptian-stock-exchange/feed/',
      'https://amwalalghad.com/category/بنوك-ومؤسسات-مالية/feed/',
      'https://amwalalghad.com/category/طاقة/feed/',
      'https://amwalalghad.com/category/health-and-medicine/feed/',
    ],
  },
  {
    ...{ id: 'hapi', name: 'Hapi Journal', home: 'https://hapijournal.com/', host: 'hapijournal.com', lang: 'ar' },
    feeds: ['https://hapijournal.com/category/سوق-مال/feed/', 'https://hapijournal.com/category/بنوك/feed/'],
  },
  {
    ...{ id: 'enterprise', name: 'Enterprise', home: 'https://enterpriseam.com/egypt/', host: 'enterpriseam.com' },
    ...{ lang: 'en', feeds: ['https://enterpriseam.com/egypt/feed/'] },
  },
];
/** Pages without a usable feed, or whose rules do not allow it: for the reader only. Without an address only the name is shown. */
export const BY_HAND: [string, string][] = [
  ['Egyptian Exchange', 'https://www.egx.com.eg/en/NewsList.aspx'],
  ['Central Bank of Egypt', 'https://www.cbe.org.eg/en/'],
  ['Financial Regulatory Authority', ''],
  ['Mubasher', 'https://english.mubasher.info/countries/eg'],
  ['Arab Finance', ''],
];

const AGAIN_HOURS = 4;
/** Older pages of a feed are read back to the last look, at most this many days and pages */
const BACK_DAYS = 7;
const PAGES = 20;
const KEEP_DAYS = 60;
const KEEP = 1500;
const MAX_BYTES = 5e6;
const PAUSE = 1500;
const HOUR = 36e5;
/** One higher whenever the rules for finding companies change */
const RULES = 2;

// ---- Reading a feed ----

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const char = (n: number) => (n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '');
const decode = (x: string) =>
  x.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|([a-z]+));/gi, (all, hex, dec, name) =>
    hex ? char(parseInt(hex, 16)) : dec ? char(+dec) : (NAMED[name.toLowerCase()] ?? all),
  );
/** Text of one field without markup */
const field = (item: string, name: string) => {
  const raw = item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`))?.[1] ?? '';
  const inner = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return decode(decode(inner).replace(/<[^>]*>/g, ' '))
    .replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};
export interface FeedItem {
  title: string;
  url: string;
  /** exact time, ISO */
  at: string;
  /** beginning of the text, to recognise rumours; it is not stored */
  start: string;
  /** everything the feed contains, only to find companies; it is not stored */
  text: string;
}
const DIVIDEND = /توزيع|كوبون|dividend|coupon/i;
/** "through a number of banks", "at the branches of ..." */
const PAID_AT =
  /(?<!\p{L})(?:من خلال|عبر|عن طريق|لد[ىي]|بواسطة)\s+(?:[^\s.]+\s+){0,3}?(?:ال)?(?:بنوك|بنك|فروع)(?!\p{L})|\b(?:through|via|at)\s+(?:[^\s.]+\s+){0,6}?(?:banks?|branches)\b/iu;
/** A bank that only pays out the dividend of another company: the list of places is cut off, the rest of the sentence stays */
export const withoutPayingBanks = (x: string) =>
  x
    .split(/(?<=[.!?؛])\s+/)
    .map((sentence) => {
      const at = sentence.search(PAID_AT);
      return at >= 0 && DIVIDEND.test(sentence.slice(0, at)) ? sentence.slice(0, at) + '.' : sentence;
    })
    .join(' ');
/**
 * Parts that name companies without being about them: exchange rates of a bank, risers and fallers of the day,
 * places where a dividend is paid, and courts for "commercial arbitration", which sound like a bank.
 */
const withoutLists = (x: string) =>
  withoutPayingBanks(x)
    .replace(/(?:ال|لل)?تحكيم التجاري \S+/g, ' ')
    .replace(/\([^()]{2,20}\)\s*Buy\s*[\d.]+\s*Sell\s*[\d.]+/g, ' ')
    .replace(/In the (?:green|red): (?:[^.]|\.(?=\d))*\./g, ' ');
const onHost = (url: string, host: string) => {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.username && !u.port && [host, 'www.' + host].includes(u.hostname);
  } catch {
    return false;
  }
};
/** Items with headline, date and a link to the same website. Anything else is left out. */
export function readFeed(xml: string, host: string, now: Date): FeedItem[] {
  return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const title = field(item!, 'title').slice(0, 300);
    const url = field(item!, 'link');
    const time = Date.parse(field(item!, 'pubDate'));
    if (!title || !onHost(url, host) || !(time > 0) || time > +now + 24 * HOUR) return [];
    const [short, full] = [field(item!, 'description'), field(item!, 'content:encoded')];
    const text = withoutLists(`${title} ${short} ${full}`).trim();
    return [{ title, url, at: new Date(time).toISOString(), start: (short || full).slice(0, 400), text }];
  });
}
/** What robots.txt says for programs without a rule of their own: the longest matching line counts */
export function allowed(robots: string, path: string) {
  let mine = false;
  let naming = false;
  let best = { length: -1, ok: true };
  for (const line of robots.split(/\r?\n/)) {
    const [, key, value] = line.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) ?? [];
    if (!key) continue;
    const k = key.toLowerCase();
    if (k === 'user-agent') {
      mine = (naming && mine) || value === '*';
      naming = true;
      continue;
    }
    naming = false;
    if (!mine || !value || (k !== 'allow' && k !== 'disallow')) continue;
    const pattern = value.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    const ok = k === 'allow';
    if (new RegExp('^' + pattern).test(path) && (value.length > best.length || (value.length === best.length && ok)))
      best = { length: value.length, ok };
  }
  return best.ok;
}

// ---- Which headlines belong to the owner ----

/** Different spellings of the same Arabic letters become one */
export const plain = (x: string) =>
  x
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ة/g, 'ه')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
const escaped = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The name as whole words. Arabic writes "and", "for", "with" and "the" together with the next word. */
export function mentions(text: string, names: string[]) {
  const t = plain(text);
  return names.some((name) => {
    const n = plain(name).trim();
    if (n.length < 3) return false;
    const words = /^ال/.test(n)
      ? `(?:[وفبك]{0,2}${escaped(n)}|و?ل${escaped(n.slice(1))})`
      : `[وفبلك]{0,2}${escaped(n)}`;
    return new RegExp(`(?<![\\p{L}\\p{N}])${words}(?![\\p{L}\\p{N}])`, 'u').test(t);
  });
}
const words = (list: string) => new RegExp(list, 'u');
/** Unnamed sources and rumours. Better one headline too few. */
const RUMOUR = words(
  'reportedly|rumou?rs?\\b|speculat|unnamed|anonymous|(?:is|are) said to|\\bsources (?:say|said|told|close)|source (?:said|told|close)|people familiar|(?<!\\p{L})مصادر(?!\\p{L}| (?:الطاقه|طاقه|التمويل|تمويل|الدخل|دخل|المياه|الايرادات|متجدده|متنوعه|مختلفه))|مصدر (?:مطلع|مسوول|مقرب)|شايعات|شايعه|يتردد|تكهن|انباء عن',
);
export const isRumour = (text: string) => RUMOUR.test(plain(text));
const MARKET = words(
  '\\begx ?\\d*\\b|egyptian exchange|central bank of egypt|\\bcbe\\b|egypt[^.]{0,40}(?:inflation|interest rate|bourse|stock|pound|t-bill|treasury|reserves)|(?:inflation|interest rates?|stocks|pound)[^.]{0,30}egypt|البورصه المصريه|بالبورصه|المركزي المصري|البنك المركزي|الرقابه الماليه|التضخم|سعر الفايده|اسعار الفايده|اذون الخزانه|الموشر الرييسي|راس المال السوقي',
);
const ABROAD = words(
  'اوروب|امريك|الفيدرالي|تركي|اليابان|الصين|الكويت|السعودي|الامارات|دبي|ابوظبي|قطر|بريطان|انجلترا|كوبا|روسي|الهند|البحرين|عمان',
);
/** Daily lists of currency and gold prices name many banks, but are no news about them */
const PRICE_LIST = words(
  '^\\W*(?:سعر|اسعار) (?:صرف )?(?:الدولار|اليورو|العملات|الذهب|الريال|الاسترليني|الجنيه|الدرهم|الدينار)|egyptian pound at \\d|gold prices? in egypt',
);
export const isPriceList = (title: string) => PRICE_LIST.test(plain(title));
/** Lists of active, rising or falling shares: whoever stands there is not what the headline is about */
const SHARE_LIST = words(
  'انشط (?:\\S+ ){0,2}(?:ال)?(?:اسهم|سهما?|شركات)|(?:ال)?اسهم (?:ال)?(?:نشطه|رابحه|خاسره|مرتفعه|منخفضه|متراجعه|صاعده|هابطه)|اكثر (?:نشاط|ارتفاع|انخفاض|تراجع|صعود|هبوط|تداول)ا?(?!\\p{L})|most[- ](?:active|traded)|(?:top|biggest) (?:\\S+ ){0,2}(?:stocks|shares)\\b|\\b(?:gainers|losers|risers|fallers)\\b',
);
export const isShareList = (title: string) => SHARE_LIST.test(plain(title));
/** A short name in the headline counts if the full name stands in the text and no company with a similar name in the headline */
export const byShortName = (title: string, text: string, names: string[], s?: ShortName) =>
  !!s && mentions(title, s.short) && !mentions(title, s.others) && mentions(text, names);
export const isMarket = (title: string) => {
  const t = plain(title);
  return MARKET.test(t) && (!ABROAD.test(t) || /مصر/.test(t));
};

// ---- The same event once ----

const FILL = new Set('the and for with from its into على الى عن مع في من خلال بعد قبل'.split(' '));
const tokens = (title: string) =>
  new Set(
    plain(title)
      .split(/[^\p{L}\p{N}]+/u)
      .map((x) => x.replace(/^(?:وال|بال|لل|ال)(?=.{3})/, ''))
      .filter((x) => x.length > 2 && !FILL.has(x)),
  );
const numbers = (title: string) => (title.match(/\d+(?:[.,]\d+)?/g) ?? []).sort().join(' ');
/** Exact amounts such as 123.4: two headlines hardly share one by chance */
const amounts = (title: string) => (title.match(/\d+[.,]\d+/g) ?? []).filter((x) => x.replace(/\D/g, '').length > 3);
/** Less than a day apart, and nearly the same words and figures, or half of the words and the same exact amount */
export function sameEvent(a: Pick<NewsHeadline, 'title' | 'at'>, b: Pick<NewsHeadline, 'title' | 'at'>) {
  if (Math.abs(Date.parse(a.at) - Date.parse(b.at)) > 20 * HOUR) return false;
  const [x, y] = [tokens(a.title), tokens(b.title)];
  const both = [...x].filter((w) => y.has(w)).length;
  if (both >= 5 && both / Math.min(x.size, y.size) >= 0.5 && amounts(a.title).some((n) => amounts(b.title).includes(n)))
    return true;
  const [na, nb] = [numbers(a.title), numbers(b.title)];
  if (na && nb && na !== nb) return false;
  return both >= 3 && both / (x.size + y.size - both) >= 0.6;
}

type Stored = NewsFile['items'][number];
/** Joins stored headlines of different websites about the same event. The first report stays, with all links. */
export function joinSame(items: Stored[]) {
  const out: Stored[] = [];
  for (const x of [...items].sort((a, b) => a.at.localeCompare(b.at))) {
    const same = out.find(
      (y) => y.lang === x.lang && !y.links.some((l) => x.links.some((m) => m.source === l.source)) && sameEvent(x, y),
    );
    if (!same) out.push(x);
    else {
      same.links = [...same.links, ...x.links];
      same.about = [...new Set([...same.about, ...x.about])];
      same.market ||= x.market;
    }
  }
  return out;
}

// ---- Loading ----

/** English names from the provider's list, without additions such as "Company" or "SAE" */
const listed = (name = '') =>
  name
    .replace(/\(.*?\)/g, ' ')
    .replace(/[-,. ]+(?:egypt|sae|s\.a\.e|plc|co|company)\.?$/i, '')
    .trim();
/** Names to look for: the owner's own list, otherwise the name of the provider */
export const namesOf = (store: Store): NewsNames => {
  const own = store.newsNames();
  const symbols = store.symbols();
  return Object.fromEntries(
    store.watchlist().map((t) => [t, own[t]?.length ? own[t] : [listed(symbols[t])].filter((x) => x.length > 2)]),
  );
};

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
/** Known reasons are shown to the owner in plain words */
class Refused extends Error {}
const REFUSED = 'The website does not allow automatic reading at the moment.';

export class News {
  busy = false;
  private store: Store;
  private now: () => Date;
  private fetch: Fetch;
  private pause: number;
  constructor(store: Store, now = () => new Date(), fetch: Fetch = globalThis.fetch, pause = PAUSE) {
    this.store = store;
    this.now = now;
    this.fetch = fetch;
    this.pause = pause;
  }

  private async get(url: string, host: string, missing?: string) {
    if (this.pause) await new Promise((r) => setTimeout(r, this.pause));
    const r = await this.fetch(url, {
      headers: { 'user-agent': 'EGX-Desk (personal feed reader)', accept: 'application/rss+xml, text/xml, text/plain' },
      signal: AbortSignal.timeout(20000),
    });
    if (r.url && !onHost(r.url, host)) throw new Refused('The address now leads to another website.');
    if (missing !== undefined && (r.status === 404 || r.status === 410)) return missing;
    if ([401, 403, 429, 451].includes(r.status)) throw new Refused(REFUSED);
    if (!r.ok) throw new Refused(`The website answered with an error (${r.status}).`);
    const text = await r.text();
    if (text.length > MAX_BYTES) throw new Refused('The answer was too large.');
    return text;
  }

  /** Changes with a name, a company, a feed or the rules: then the last days are searched again */
  private search() {
    const text = JSON.stringify([RULES, namesOf(this.store), this.store.shortNames(), SOURCES.map((s) => s.feeds)]);
    return createHash('sha256').update(text).digest('hex').slice(0, 12);
  }

  /** One feed, page by page, back to `until`. Returns since when it is complete. */
  private async read(s: NewsSource, feed: string, robots: string, until: number, found: FeedItem[]) {
    let oldest = +this.now();
    /** of this feed only: another section of the website may show the same articles */
    const seen = new Set<string>();
    for (let page = 1; page <= PAGES; page++) {
      const u = new URL(feed);
      if (page > 1) u.searchParams.set('paged', String(page));
      if (!allowed(robots, u.pathname + u.search) || !allowed(robots, decodeURI(u.pathname) + u.search))
        throw new Refused(REFUSED);
      // After the last page the website answers "not found"
      const xml = await this.get(u.href, s.host, page > 1 ? '' : undefined);
      if (!xml && page > 1) return until;
      const items = readFeed(xml, s.host, this.now());
      if (!items.length) {
        if (page === 1) throw new Refused('The feed was empty or has changed.');
        return oldest;
      }
      const fresh = page === 1 || items.some((x) => !seen.has(x.url));
      items.forEach((x) => seen.add(x.url));
      found.push(...items);
      oldest = Math.min(oldest, ...items.map((x) => Date.parse(x.at)));
      if (oldest <= until) return until;
      // The website ignores the page number
      if (!fresh) return oldest;
    }
    return oldest;
  }

  /** One source after another, slowly. A source that fails never stops the others, and a block is respected. */
  async load() {
    if (this.busy) return;
    this.busy = true;
    try {
      const names = Object.entries(namesOf(this.store));
      const search = this.search();
      const again = this.store.news().searched !== search;
      const week = +this.now() - BACK_DAYS * 24 * HOUR;
      for (const s of SOURCES) {
        if (this.store.news().off.includes(s.id)) continue;
        const found: FeedItem[] = [];
        let error = '';
        const last = this.store.news().sources[s.id];
        // An hour more, because articles can appear a little later than their time says
        const known = !again && last?.from && last.ok ? Date.parse(last.ok) - HOUR : 0;
        const until = Math.max(week, known);
        let from = until;
        try {
          const robots = await this.get(`https://${s.host}/robots.txt`, s.host, '');
          // A page with markup is a refusal, not a list of rules
          if (/<html/i.test(robots)) throw new Refused(REFUSED);
          for (const feed of s.feeds) {
            from = Math.max(from, await this.read(s, feed, robots, until, found));
          }
        } catch (e) {
          error = e instanceof Refused ? e.message : 'The website could not be reached.';
        }
        // Without a gap to the last look, the older headlines are still complete
        if (known && from <= Date.parse(last!.ok!)) from = Math.min(from, Date.parse(last!.from!));
        this.keep(s, found, error, names, new Date(from).toISOString());
      }
      this.store.changeNews((f) => {
        f.tried = this.now().toISOString();
        f.searched = search;
      });
    } finally {
      this.busy = false;
    }
  }

  private keep(s: NewsSource, found: FeedItem[], error: string, names: [string, string[]][], from: string) {
    const now = this.now();
    const shorts = this.store.shortNames();
    this.store.changeNews((f) => {
      const known = new Map(f.items.flatMap((x) => x.links.map((l) => [l.url, x] as const)));
      const namesFor = (t: string) => names.find(([x]) => x === t)?.[1] ?? [];
      let left = 0;
      for (const x of new Map(found.map((y) => [y.url, y])).values()) {
        if (isPriceList(x.title)) continue;
        const about = names.filter(([, list]) => mentions(x.text, list)).map(([t]) => t);
        const market = isMarket(x.title);
        const short = about.filter((t) => byShortName(x.title, x.text, namesFor(t), shorts[t]));
        const old = known.get(x.url);
        // Names or rules may have changed since. What other websites wrote about the same event stays.
        if (old) {
          old.links.forEach((l) => l.url === x.url && Object.assign(l, { about, short }));
          const all = old.links.every((l) => l.about);
          old.about = [...new Set([...(all ? [] : old.about), ...old.links.flatMap((l) => l.about ?? [])])];
        }
        if (old || (!about.length && !market)) continue;
        if (isRumour(`${x.title} ${x.start}`)) {
          left++;
          continue;
        }
        const link = { source: s.id, url: x.url, title: x.title, about, short };
        const id = createHash('sha256').update(x.url).digest('hex').slice(0, 12);
        const item = { ...{ id, title: x.title, lang: s.lang, at: x.at, about, market }, links: [link] };
        known.set(x.url, item);
        f.items.push(item);
      }
      const oldest = addDays(cairo(now).day, -KEEP_DAYS);
      f.items = joinSame(f.items)
        .filter((x) => x.at.slice(0, 10) >= oldest)
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, KEEP);
      const before = f.sources[s.id];
      f.sources[s.id] = {
        tried: now.toISOString(),
        ...(error
          ? { ...(before?.ok ? { ok: before.ok } : {}), ...(before?.from ? { from: before.from } : {}), error }
          : { ok: now.toISOString(), from }),
        left,
      };
    });
  }

  async tick() {
    if (!this.store.watchlist().length) return;
    const { tried, searched } = this.store.news();
    const since = +this.now() - (Date.parse(tried ?? '') || 0);
    // New names or feeds do not wait for four hours
    if (since >= AGAIN_HOURS * HOUR || (searched !== this.search() && since >= 10 * 60e3)) await this.load();
  }
  start() {
    // A damaged file is shown by the page; the next look tries again
    const look = () => void this.tick().catch(() => {});
    look();
    return setInterval(look, 5 * 60e3);
  }

  /** What the page asks for. Returns the message for the page. */
  async act(body: any): Promise<string> {
    if (body?.load === true) {
      if (this.busy) return 'The program is already looking for news.';
      const { tried } = this.store.news();
      if (Date.parse(tried ?? '') > +this.now() - 10 * 60e3)
        return 'The last look was less than ten minutes ago. Please wait a little, so that the websites are not disturbed.';
      await this.load();
      return 'Looked for news.';
    }
    const source = SOURCES.find((s) => s.id === body?.source);
    if (source && typeof body.on === 'boolean') {
      this.store.changeNews((f) => {
        f.off = f.off.filter((x) => x !== source.id);
        if (!body.on) f.off.push(source.id);
      });
      return 'Saved.';
    }
    const { t, names, short, others } = body ?? {};
    if (typeof t !== 'string' || !this.store.watchlist().includes(t)) return 'Not saved.';
    const read = (text: unknown) => {
      if (typeof text !== 'string') return undefined;
      const list = [...new Set(text.split(/[,،;\n]/).map((x) => x.trim()))].filter((x) => x.length > 2);
      return list.length > 10 || list.some((x) => x.length > 80) ? undefined : list;
    };
    const [a, b, c] = [read(names), read(short), read(others)];
    if (a) this.store.saveNewsNames({ ...this.store.newsNames(), [t]: a });
    else if (b || c) {
      const all = this.store.shortNames();
      const old = Object.hasOwn(all, t) ? all[t]! : { short: [], others: [] };
      this.store.saveShortNames({ ...all, [t]: { short: b ?? old.short, others: c ?? old.others } });
    } else return 'Not saved.';
    return 'Saved.';
  }
}

/** What the page shows. Companies that left the watchlist are no longer named. */
export function newsPage(store: Store, now: Date): NewsPage {
  const f: NewsFile = store.news();
  const watch = store.watchlist();
  const names = namesOf(store);
  const when = (iso?: string) => {
    if (!iso) return undefined;
    const c = cairo(new Date(iso));
    return `${fullLabel(c.day)}, ${c.time} Cairo time`;
  };
  const today = cairo(now).day;
  /** the latest first complete day of all sources that work */
  const since = SOURCES.filter((s) => !f.off.includes(s.id))
    .flatMap((s) => f.sources[s.id]?.from ?? [])
    .map((x) => cairo(new Date(x)).day)
    .reduce((a, b) => (a > b ? a : b), '');
  // Headlines from the time before the program noted this
  const unknown = !since && f.tried ? cairo(new Date(f.tried)).day : '';
  const name = (id: string) => SOURCES.find((s) => s.id === id)?.name ?? id;
  return {
    items: f.items.flatMap((x) => {
      const about = x.about.filter((t) => watch.includes(t));
      return about.length || x.market
        ? [
            {
              ...x,
              about,
              named: about.filter((t) =>
                x.links.some(
                  (l) => !isShareList(l.title) && (mentions(l.title, names[t] ?? []) || l.short?.includes(t)),
                ),
              ),
              day: cairo(new Date(x.at)).day,
              links: x.links.map(({ source, url, title }) => ({ source: name(source), url, title })),
            },
          ]
        : [];
    }),
    notices: store
      .notices()
      .items.filter((x) => !x.read)
      .map(({ t, text, at }) => ({ t, text, at })),
    today,
    ...(f.tried ? { tried: when(f.tried) } : {}),
    ...((since || unknown) > addDays(today, 1 - BACK_DAYS) ? { since: since || unknown } : {}),
    sources: SOURCES.map((s) => {
      const x = f.sources[s.id];
      return {
        ...{ id: s.id, name: s.name, home: s.home, on: !f.off.includes(s.id) },
        ...(x?.ok ? { ok: when(x.ok) } : {}),
        ...(x?.error ? { error: x.error } : {}),
        left: x?.left ?? 0,
      };
    }),
    byHand: BY_HAND,
    names,
    shorts: Object.fromEntries(Object.entries(store.shortNames()).filter(([t]) => watch.includes(t))),
  };
}
