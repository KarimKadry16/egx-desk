import { describe, expect, it } from 'vitest';
import { compose } from '../../local/compose.ts';
import {
  allowed,
  isMarket,
  isPriceList,
  isRumour,
  isShareList,
  joinSame,
  mentions,
  News,
  newsPage,
  readFeed,
  sameEvent,
  SOURCES,
  withoutPayingBanks,
} from '../../local/news.ts';
import { createState } from '../../src/state.ts';
import { news as newsView } from '../../src/views/news.ts';
import { overview } from '../../src/views/overview.ts';
import { world } from '../local/world.ts';

const NOW = '2026-12-28T18:00:00Z';
type Item = { title: string; link: string; date?: string; text?: string };
/** An invented feed */
const feed = (items: Item[]) =>
  `<?xml version="1.0"?><rss><channel><title>Invented</title>${items
    .map(
      (x) =>
        `<item><title>${x.title}</title><link>${x.link}</link><pubDate>${x.date ?? 'Mon, 28 Dec 2026 14:00:00 +0000'}</pubDate><description><![CDATA[<p>${x.text ?? 'Text.'}</p>]]></description></item>`,
    )
    .join('')}</channel></rss>`;
const quiet = (host: string) => feed([{ title: 'Something else', link: `https://${host}/else` }]);

function setup(answers: Record<string, string | number> = {}) {
  const w = world(['XAAA', 'XBBB'], NOW);
  w.store.saveSymbols({ XAAA: 'Amber Mills Company', XBBB: 'Blue Quay (BQ)' });
  w.store.saveNewsNames({ XAAA: ['Amber Mills', 'مطاحن العنبر'] });
  const asked: string[] = [];
  const news = new News(
    w.store,
    () => w.clock.now,
    async (url) => {
      asked.push(decodeURI(url));
      const host = new URL(url).hostname;
      const own = Object.entries(answers).find(([k]) => decodeURI(url).includes(k))?.[1];
      const x = own ?? (url.endsWith('robots.txt') ? 'User-agent: *\nDisallow: /wp-admin/' : quiet(host));
      return new Response(typeof x === 'string' ? x : '', { status: typeof x === 'string' ? 200 : x });
    },
    0,
  );
  const page = () => newsPage(w.store, w.clock.now);
  return { w, news, asked, page };
}
const view = (w: ReturnType<typeof world>, chosen = 'All') => {
  const { data } = compose(w.store, w.api, w.clock.now);
  const c = { data, state: createState(data) };
  c.state.news = chosen;
  c.state.read = 'full';
  return { news: newsView(c).text, first: overview(c).text };
};

describe('reading a feed', () => {
  it('takes headline, link and date, without markup', () => {
    const xml = feed([
      { title: '<![CDATA[Amber &#8220;Mills&#8221; &amp; Co <b>grows</b>]]>', link: 'https://example.com/a' },
    ]);
    expect(readFeed(xml, 'example.com', new Date(NOW))).toEqual([
      {
        title: 'Amber “Mills” & Co grows',
        url: 'https://example.com/a',
        at: '2026-12-28T14:00:00.000Z',
        start: 'Text.',
        text: 'Amber “Mills” & Co grows Text.',
      },
    ]);
  });
  it('leaves out items without a date or with a link to another place', () => {
    const bad = [
      { title: 'A', link: 'https://example.com/a', date: 'soon' },
      { title: 'B', link: 'https://example.com/b', date: 'Mon, 28 Dec 2037 14:00:00 +0000' },
      { title: 'C', link: 'https://elsewhere.com/c' },
      { title: 'D', link: 'http://example.com/d' },
      { title: 'E', link: 'javascript:alert(1)' },
      { title: 'F', link: 'https://example.com@elsewhere.com/f' },
      { title: '', link: 'https://example.com/g' },
    ];
    expect(readFeed(feed(bad), 'example.com', new Date(NOW))).toEqual([]);
    expect(readFeed('<html>Attention</html>', 'example.com', new Date(NOW))).toEqual([]);
  });
  it('reads the full text, but not the lists that every article carries along', () => {
    const xml = (full: string) =>
      feed([{ title: 'Ports', link: 'https://example.com/a' }]).replace(
        '</item>',
        `<content:encoded><![CDATA[<p>${full}</p>]]></content:encoded></item>`,
      );
    const text = (full: string) => readFeed(xml(full), 'example.com', new Date(NOW))[0]!.text;
    expect(text('x '.repeat(900) + 'Amber Mills builds.')).toContain('Amber Mills builds.');
    const lists =
      'USD (AMB) Buy 12.34 Sell 12.56 In the green: AMB (+3.4%), and Blue Quay (+1.3%). In the red: Azure Port (-1.0%).';
    expect(mentions(text(lists), ['AMB', 'Blue Quay', 'Azure Port'])).toBe(false);
    expect(text(lists + ' Amber Mills builds.')).toContain('Amber Mills builds.');
  });
  it('follows robots.txt', () => {
    expect(allowed('', '/feed')).toBe(true);
    expect(allowed('User-agent: *\nDisallow:', '/feed')).toBe(true);
    expect(allowed('User-agent: *\nDisallow: /', '/feed')).toBe(false);
    expect(allowed('User-agent: *\nDisallow: /\nAllow: /feed', '/feed')).toBe(true);
    expect(allowed('User-agent: Other\nDisallow: /', '/feed')).toBe(true);
    expect(allowed('User-agent: Other\nUser-agent: *\nDisallow: */feed$', '/category/x/feed')).toBe(false);
    expect(allowed('User-agent: *\nDisallow: /\nUser-agent: Other\nAllow: /', '/feed')).toBe(false);
  });
});

describe('finding companies and the market', () => {
  it('finds whole names in different Arabic spellings', () => {
    const names = ['مطاحن العنبر', 'الأزرق للموانئ', 'AMB'];
    for (const x of [
      'أرباح «مطاحن العنبر» ترتفع',
      'وأرباح لمطاحن العنبر',
      'اتفاق للازرق للموانى',
      'بالأزرق للموانئ',
      'AMB grows',
    ])
      expect([x, mentions(x, names)]).toEqual([x, true]);
    for (const x of ['مطاحن العنبرية', 'AMBER grows', 'الأزرق', ''])
      expect([x, mentions(x, names)]).toEqual([x, false]);
    expect(mentions('ab grows', ['ab'])).toBe(false);
  });
  it('knows headlines about the Egyptian market, not those from abroad', () => {
    for (const x of [
      'EGX30 closes higher',
      'البورصة المصرية تغلق على ارتفاع',
      'Annual inflation in Egypt slows',
      'البنك المركزي يطرح أذون خزانة',
    ])
      expect([x, isMarket(x)]).toEqual([x, true]);
    for (const x of ['البنك المركزي الأوروبي يثبت أسعار الفائدة', 'Football results', 'الأسهم الأمريكية ترتفع'])
      expect([x, isMarket(x)]).toEqual([x, false]);
  });
  it('does not count a bank that only pays out the dividend of another company', () => {
    const names = ['Blue Quay Bank', 'بنك الرصيف'];
    for (const x of [
      'Amber Mills pays a dividend of EGP 1.5 through a number of banks, including Azure Bank, and Blue Quay Bank.',
      'The coupon can be collected at the branches of Blue Quay Bank.',
      'تصرف مطاحن العنبر التوزيعات من خلال عدد من البنوك، تشمل بنك المرفأ، وبنك الرصيف.',
      'صرف الكوبون عن طريق بنك الرصيف.',
    ])
      expect([x, mentions(withoutPayingBanks(x), names)]).toEqual([x, false]);
    for (const x of [
      'Blue Quay Bank pays its dividend through its branches.',
      'Amber Mills pays a dividend through banks. Blue Quay Bank lends it money.',
      'Amber Mills borrows through several banks, including Blue Quay Bank.',
      'بنك الرصيف يوزع أرباحا من خلال فروع البنك.',
      'أرباح بنك الرصيف ترتفع.',
      'ارتفعت الأرباح لدى بنك الرصيف.',
      'Profits at the bank rise: Blue Quay Bank earns more.',
    ])
      expect([x, mentions(withoutPayingBanks(x), names)]).toEqual([x, true]);
    expect(withoutPayingBanks('Amber Mills pays a dividend through banks.')).toContain('Amber Mills pays a dividend');
  });
  it('knows lists of active, rising and falling shares', () => {
    for (const x of [
      '«مطاحن العنبر» و«الرصيف» يتصدران أنشط 10 أسهم في البورصة',
      'مطاحن العنبر تتصدر الأسهم النشطة بالبورصة',
      'الأسهم الأكثر ارتفاعًا اليوم',
      'Amber Mills leads the most active shares',
      'Top five stocks of the day',
      'Gainers and losers: Amber Mills up 5%',
    ])
      expect([x, isShareList(x)]).toEqual([x, true]);
    for (const x of [
      'أرباح مطاحن العنبر ترتفع',
      'مطاحن العنبر تشتري أسهم خزينة',
      'Amber Mills buys its own shares',
      'Amber Mills is among the 30 strongest companies',
      'أكثر من 3 ملايين طن إنتاج مطاحن العنبر',
    ])
      expect([x, isShareList(x)]).toEqual([x, false]);
  });
  it('knows rumours and daily price lists', () => {
    for (const x of [
      'مصادر: صفقة قريبة',
      'مصادر لـ«الجريدة»',
      'مصدر مطلع يكشف',
      'Amber Mills is said to sell',
      'Sources say so',
      'شائعات البيع',
    ])
      expect([x, isRumour(x)]).toEqual([x, true]);
    for (const x of ['مصادر الطاقة المتجددة', 'مصادرة بضائع', 'Amber Mills opens a mill'])
      expect([x, isRumour(x)]).toEqual([x, false]);
    expect(isPriceList('سعر الدولار في مصر اليوم')).toBe(true);
    expect(isPriceList('Egyptian pound at 1.23/1.24 against dollar')).toBe(true);
    expect(isPriceList('سعر الدينار الكويتي مقابل الجنيه اليوم')).toBe(true);
    expect(isPriceList('أسعار الدرهم الإماراتي في البنوك')).toBe(true);
    expect(isPriceList('أسعار الفائدة في مصر')).toBe(false);
  });
  it('joins the same event only if words, figures and day fit', () => {
    const at = '2026-12-28T10:00:00Z';
    const a = { title: 'Amber Mills opens third mill in Delta city', at };
    expect(sameEvent(a, { title: 'Amber Mills opens its third mill in Delta', at })).toBe(true);
    expect(sameEvent(a, { title: a.title, at: '2026-12-26T10:00:00Z' })).toBe(false);
    expect(sameEvent({ title: 'Amber Mills profit rises 5%', at }, { title: 'Amber Mills profit rises 7%', at })).toBe(
      false,
    );
    expect(sameEvent(a, { title: 'Amber Mills appoints new chairman', at })).toBe(false);
    // The same exact amount and half of the words
    const bills = { title: 'Bank accepts bids of 123.4 million dollars for treasury bills', at };
    expect(
      sameEvent(bills, { title: 'Bank accepts offers of 123.4 million dollars for treasury bills at 4.8% yield', at }),
    ).toBe(true);
    expect(
      sameEvent(bills, { title: 'Bank accepts offers of 123.9 million dollars for treasury bills at 4.8% yield', at }),
    ).toBe(false);
    expect(sameEvent(bills, { title: 'Port earns 123.4 million', at })).toBe(false);
  });
});

describe('loading news', () => {
  const [first, second] = [SOURCES[0]!, SOURCES[1]!];
  const mine = (host: string, n = 1, title = 'Amber Mills opens third mill in Delta') => ({
    title,
    link: `https://${host}/${n}`,
  });
  it('keeps headlines about own companies and the market, with source, date and link', async () => {
    const { w, news, page, asked } = setup({
      [first.host + '/category']: feed([
        mine(first.host),
        { title: 'EGX30 closes higher', link: `https://${first.host}/2`, date: 'Sun, 27 Dec 2026 23:30:00 +0000' },
        { title: 'Nothing of interest', link: `https://${first.host}/3` },
        { title: 'Sources say Amber Mills is for sale', link: `https://${first.host}/4` },
      ]),
    });
    await news.tick();
    const p = page();
    expect(p.items.map((x) => [x.about, x.market, x.day, x.links[0]!.source])).toEqual([
      [['XAAA'], false, '2026-12-28', 'Al Borsa'],
      // After midnight in Cairo
      [[], true, '2026-12-28', 'Al Borsa'],
    ]);
    expect(p.sources[0]).toMatchObject({ left: 1, ok: '28 Dec 2026, 20:00 Cairo time' });
    // Nobody learns the watchlist, and the text of the article is not stored
    expect(asked.join()).not.toMatch(/XAAA|XBBB|Amber|Blue|العنبر/);
    expect(JSON.stringify(w.store.news())).not.toContain('Text.');
    const text = view(w);
    for (const page of [text.news, text.first]) {
      expect(page).toContain('Amber Mills opens third mill in Delta');
      expect(page).toContain(`href="https://${first.host}/1"`);
    }
    expect(text.news).toContain('28 December 2026');
    expect(view(w, 'XBBB').news).toContain(
      'News collected only since 28 December 2026. No headline found since then for XBBB. That does not mean that nothing happened.',
    );
    expect(view(w, 'Market').news.split('data-all')[1]).not.toContain('Amber Mills opens');
  });
  /** The first source has one article with this headline and text */
  const one = (title: string, text: string) => ({
    [first.host + '/category']: feed([{ ...mine(first.host, 1, title), text }]),
  });
  it('a short name counts with the full name in the text and no company called alike in the headline', async () => {
    const full = 'Amber Mills builds.';
    const cases: [title: string, text: string, named: string[]][] = [
      ['Amber gets more room to invest', full, ['XAAA']],
      ['«العنبر» تستثمر', 'مطاحن العنبر تبني.', ['XAAA']],
      ['Amber gets more room to invest', 'Amber Shipping builds.', []],
      ['Amber and Amber Shipping sign a contract', full, []],
      ['Harbour fees rise', full, []],
      // Also with a short name it is only a list
      ['Amber leads the most active shares', full, []],
    ];
    for (const [title, text, named] of cases) {
      const { news, page } = setup(one(title, text));
      expect(await news.act({ t: 'XAAA', short: 'Amber، العنبر' })).toBe('Saved.');
      expect(await news.act({ t: 'XAAA', others: 'Amber Shipping' })).toBe('Saved.');
      expect(page().shorts).toEqual({ XAAA: { short: ['Amber', 'العنبر'], others: ['Amber Shipping'] } });
      await news.tick();
      expect([title, text, page().items.map((x) => x.named)]).toEqual([
        title,
        text,
        text.includes('Shipping') ? [] : [named],
      ]);
      expect(page().names['XAAA']).toEqual(['Amber Mills', 'مطاحن العنبر']);
    }
  });
  it('without a short name the headline does not count, and a new one is searched for soon', async () => {
    const { w, news, page } = setup(one('Amber gets more room', 'Amber Mills builds.'));
    await news.tick();
    expect(page().items[0]).toMatchObject({ about: ['XAAA'], named: [] });
    for (const bad of [
      { t: 'XZZZ', short: 'a' },
      { t: 'XAAA', short: 5 },
      { t: 'XAAA', others: 'x'.repeat(90) },
    ])
      expect(await news.act(bad)).toBe('Not saved.');
    await news.act({ t: 'XAAA', short: 'Amber' });
    w.clock.now = new Date('2026-12-28T18:11:00Z');
    await news.tick();
    expect(page().items[0]).toMatchObject({ about: ['XAAA'], named: ['XAAA'] });
    expect(page().items).toHaveLength(1);
  });
  it('leaves out a paying bank and a court, also in headlines stored before the rule existed', async () => {
    const title = 'Azure Port pays a coupon';
    const { w, news, page } = setup(one(title, 'The dividend is paid through several banks, such as Blue Quay.'));
    const link = { source: first.id, url: `https://${first.host}/1`, title };
    w.store.changeNews((f) => {
      f.tried = '2026-12-28T17:00:00Z';
      f.searched = 'older rules';
      const at = '2026-12-28T14:00:00.000Z';
      f.items = [{ ...{ id: 'a', title, lang: 'ar', at, about: ['XBBB'], market: false }, links: [link] }];
    });
    expect(page().items).toHaveLength(1);
    await news.tick();
    expect(page().items).toEqual([]);
    const court = setup(one('حكم جديد', 'أمام مركز المدينة للتحكيم التجاري الدولي.'));
    court.w.store.saveNewsNames({ XAAA: ['التجاري الدولي'] });
    await court.news.tick();
    expect(court.page().items).toEqual([]);
  });
  it('shows one event once with all its links, and nothing twice after the next look', async () => {
    const { w, news, page } = setup({
      [first.host + '/category']: feed([mine(first.host)]),
      [second.host + '/category']: feed([mine(second.host, 1, 'Amber Mills opens its third mill in Delta')]),
    });
    await news.tick();
    expect(page().items).toHaveLength(1);
    expect(page().items[0]!.links.map((l) => l.source)).toEqual(['Al Borsa', 'Amwal Al Ghad']);
    await news.tick(); // too early
    w.clock.now = new Date('2026-12-28T22:30:00Z');
    await news.tick();
    expect(page().items).toHaveLength(1);
    expect(page().items[0]!.links).toHaveLength(2);
  });
  it('joins headlines that were already stored twice', () => {
    const item = (source: string, title: string, at: string, about: string[] = []) => ({
      ...{ id: source, title, lang: 'en' as const, at, about, market: true },
      links: [{ source, url: `https://example.com/${source}`, title }],
    });
    const two = [
      item('hapi', 'Bank accepts bids of 123.4 million dollars for treasury bills', '2026-12-28T20:00:00Z', ['XAAA']),
      item('amwal', 'Bank accepts offers of 123.4 million dollars for treasury bills at 4.8%', '2026-12-28T15:00:00Z'),
    ];
    const [one, ...more] = joinSame(two);
    expect(more).toEqual([]);
    expect(one).toMatchObject({ id: 'amwal', about: ['XAAA'] });
    expect(one!.links.map((l) => l.source)).toEqual(['amwal', 'hapi']);
    expect(joinSame([one!, two[0]!])).toHaveLength(2);
  });
  /** A feed with one article a day, ten days back, three on a page */
  const paged = (w: { now: Date }, host: string) => (url: string) => {
    const page = +(new URL(url).searchParams.get('paged') ?? 1);
    const day = (n: number) => new Date(+w.now - n * 864e5 - 36e5);
    const list = [0, 1, 2].map((k) => (page - 1) * 3 + k).filter((n) => n < 10);
    return list.length
      ? feed(
          list.map((n) => ({
            title: `Amber Mills day ${day(n).toISOString().slice(0, 10)}`,
            link: `https://${host}/${day(n).toISOString().slice(0, 10)}`,
            date: day(n).toUTCString(),
          })),
        )
      : 404;
  };
  it('reads older pages: seven days at the first start, then only back to the last look', async () => {
    const { w, asked } = setup();
    const ask = paged(w.clock, second.host);
    const news = new News(
      w.store,
      () => w.clock.now,
      async (url) => {
        asked.push(url);
        const x = url.endsWith('robots.txt')
          ? ''
          : url.includes('//' + second.host)
            ? ask(url)
            : quiet(new URL(url).hostname);
        return new Response(typeof x === 'string' ? x : '', { status: typeof x === 'string' ? 200 : x });
      },
      0,
    );
    const pages = () =>
      asked.splice(0).filter((x) => x.includes('//' + second.host) && x.includes('/feed')).length / second.feeds.length;
    w.store.changeNews((f) => (f.off = SOURCES.filter((s) => s !== second).map((s) => s.id)));
    await news.tick();
    expect(pages()).toBe(3);
    const since = () => newsPage(w.store, w.clock.now).since;
    expect(newsPage(w.store, w.clock.now).items.length).toBeGreaterThanOrEqual(7);
    expect(since()).toBeUndefined();
    // Four hours later: one page is enough
    w.clock.now = new Date('2026-12-28T22:30:00Z');
    await news.tick();
    expect(pages()).toBe(1);
    // After five days of pause: back to the last look, without a gap
    w.clock.now = new Date('2027-01-02T22:30:00Z');
    await news.tick();
    expect(pages()).toBe(2);
    expect(since()).toBeUndefined();
    const days = newsPage(w.store, w.clock.now).items.map((x) => x.title.slice(-10));
    for (const d of ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']) expect(days).toContain(d);
    // A new name is searched for in all seven days, soon
    w.store.saveNewsNames({ XAAA: ['Amber'] });
    w.clock.now = new Date('2027-01-02T22:35:00Z');
    await news.tick();
    expect(pages()).toBe(0);
    w.clock.now = new Date('2027-01-02T22:45:00Z');
    await news.tick();
    expect(pages()).toBe(3);
    // robots.txt also counts for older pages, and an article is never opened
    expect(asked.some((x) => /\/2026-|\/2027-/.test(new URL(x).pathname))).toBe(false);
  });
  it('goes on if two pages end at the same time, as with a newspaper that dates all articles alike', async () => {
    const { w } = setup();
    const dates = [
      'Sun, 27 Dec 2026 22:00:00 +0000',
      'Sun, 27 Dec 2026 22:00:00 +0000',
      'Fri, 18 Dec 2026 22:00:00 +0000',
    ];
    const news = new News(
      w.store,
      () => w.clock.now,
      async (url) => {
        const u = new URL(url);
        const n = +(u.searchParams.get('paged') ?? 1);
        const item = { title: `Amber Mills part ${n}`, link: `https://${second.host}/${n}`, date: dates[n - 1] };
        return new Response(u.pathname === '/robots.txt' ? '' : feed([item]));
      },
      0,
    );
    w.store.changeNews((f) => (f.off = SOURCES.filter((s) => s !== second).map((s) => s.id)));
    await news.tick();
    const p = newsPage(w.store, w.clock.now);
    expect(p.items).toHaveLength(3);
    expect(p.since).toBeUndefined();
  });
  it('says since when the news are complete if older pages cannot be read', async () => {
    const { w } = setup();
    const ask = paged(w.clock, second.host);
    const news = new News(
      w.store,
      () => w.clock.now,
      async (url) => {
        const x = url.endsWith('robots.txt') ? 'User-agent: *\nDisallow: /*paged=' : ask(url);
        return new Response(typeof x === 'string' ? x : '', { status: typeof x === 'string' ? 200 : x });
      },
      0,
    );
    w.store.changeNews((f) => (f.off = SOURCES.filter((s) => s !== second).map((s) => s.id)));
    await news.tick();
    const p = newsPage(w.store, w.clock.now);
    expect(p.since).toBe('2026-12-28');
    expect(p.sources[1]!.error).toContain('does not allow');
    expect(p.items.length).toBe(3);
  });
  it('a source that fails keeps its old headlines and never stops the others', async () => {
    const answers: Record<string, string | number> = {
      [first.host + '/category']: feed([mine(first.host)]),
      [second.host + '/category']: feed([mine(second.host, 2, 'Amber Mills appoints a chairman')]),
    };
    const { w, news, page } = setup(answers);
    await news.tick();
    answers[first.host + '/category'] = 403;
    w.clock.now = new Date('2026-12-29T06:00:00Z');
    await news.tick();
    const p = page();
    expect(p.items).toHaveLength(2);
    expect(p.sources[0]).toMatchObject({
      error: 'The website does not allow automatic reading at the moment.',
      ok: '28 Dec 2026, 20:00 Cairo time',
    });
    expect(p.sources[1]!.error).toBeUndefined();
    expect(view(w).news).toContain('Last success: 28 Dec 2026, 20:00 Cairo time.');
    expect(view(w).first).toMatch(/1 of 4\s+sources did not work at the last look/);
  });
  it('a block, an empty feed and robots.txt are respected', async () => {
    const { news, page, asked } = setup({
      [first.host + '/robots.txt']: 'User-agent: *\nDisallow: /category/',
      ['//' + second.host + '/robots.txt']: '<html>Attention Required</html>',
      [SOURCES[2]!.host + '/category']: '<rss></rss>',
      [SOURCES[3]!.host + '/robots.txt']: 404,
    });
    await news.tick();
    expect(page().sources.map((s) => !!s.error)).toEqual([true, true, true, false]);
    expect(asked.filter((x) => x.includes(first.host) || x.includes('//' + second.host))).toHaveLength(2);
  });
  it('can be switched off by source, looks at most every ten minutes by hand, and takes names', async () => {
    const { w, news, asked, page } = setup({
      [first.host + '/category']: feed([mine(first.host, 1, 'Azure Port grows')]),
    });
    expect(await news.act({ source: second.id, on: false })).toBe('Saved.');
    expect(await news.act({ load: true })).toBe('Looked for news.');
    expect(asked.some((x) => x.includes('//' + second.host))).toBe(false);
    expect(page().sources[1]).toMatchObject({ on: false });
    expect(await news.act({ load: true })).toContain('less than ten minutes ago');
    expect(page().names).toEqual({ XAAA: ['Amber Mills', 'مطاحن العنبر'], XBBB: ['Blue Quay'] });
    expect(page().items).toEqual([]);
    expect(await news.act({ t: 'XBBB', names: 'Blue Quay، Azure Port, ab' })).toBe('Saved.');
    w.clock.now = new Date('2026-12-28T18:11:00Z');
    await news.act({ load: true });
    expect(page().items[0]!.about).toEqual(['XBBB']);
    for (const bad of [{}, null, { t: 'XZZZ', names: 'a' }, { t: 'XAAA', names: 5 }, { source: 'x', on: true }])
      expect(await news.act(bad)).toBe('Not saved.');
  });
  it('forgets headlines after 60 days and companies that left the watchlist', async () => {
    const { w, news, page } = setup({ [first.host + '/category']: feed([mine(first.host)]) });
    await news.tick();
    w.store.saveWatchlist(['XBBB']);
    expect(page().items).toEqual([]);
    w.clock.now = new Date('2027-03-15T10:00:00Z');
    await news.tick();
    expect(w.store.news().items).toEqual([]);
  });
  it('shows text from outside only as text', async () => {
    const { w, news } = setup({
      [first.host + '/category']: feed([mine(first.host, 1, 'Amber Mills &lt;img src=x onerror=alert(1)&gt; grows')]),
    });
    await news.tick();
    expect(view(w).news).not.toContain('<img');
  });
});
