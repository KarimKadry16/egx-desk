import { describe, expect, it, vi } from 'vitest';
import { compose } from '../../local/compose.ts';
import { figureId, seal } from '../../local/figures.ts';
import { important, largest, lastMove } from '../../src/calc/briefing.ts';
import type { Row } from '../../src/calc/prices.ts';
import type { DailyPrices, NewsHeadline } from '../../src/data/types.ts';
import { createState, type ReadLength } from '../../src/state.ts';
import { news } from '../../src/views/news.ts';
import { overview } from '../../src/views/overview.ts';
import { invented, world } from '../local/world.ts';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
const plain = (x: { text: string }) =>
  x.text
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))
    .replace(/\s+/g, ' ');

const TODAY = '2026-12-28';
const item = (id: string, x: Partial<NewsHeadline> & { sites?: number } = {}): NewsHeadline => {
  const { sites = 1, ...rest } = x;
  const day = rest.day ?? TODAY;
  return {
    ...{ id, title: id, lang: 'en', at: `${day}T10:00:00Z`, day, about: [], named: [], market: true },
    links: Array.from({ length: sites }, (_, i) => ({
      source: 'S' + i,
      url: 'https://example.com/' + id + i,
      title: id,
    })),
    ...rest,
  };
};
const ids = (list: NewsHeadline[]) => important(list, TODAY).map((x) => x.id);

describe('the most important headlines', () => {
  it('own company in the headline, then the market, then only in the text; more websites and newer first', () => {
    const list = [
      item('market'),
      item('market-two-sites', { sites: 2, day: '2026-12-27' }),
      item('in-text', { about: ['XAAA'] }),
      item('named-older', { about: ['XBBB'], named: ['XBBB'], day: '2026-12-27' }),
      item('named-newer', { about: ['XCCC'], named: ['XCCC'] }),
    ];
    expect(ids(list)).toEqual(['named-newer', 'named-older', 'market-two-sites', 'market', 'in-text']);
  });
  it('one for each company, unless another company comes in; five at most', () => {
    const a = { about: ['XAAA'], named: ['XAAA'] };
    const list = [
      item('a1', { ...a, at: TODAY + 'T12:00:00Z' }),
      item('a2', a),
      item('ab', { about: ['XAAA', 'XBBB'], named: ['XAAA', 'XBBB'], day: '2026-12-27' }),
      ...['m1', 'm2', 'm3', 'm4', 'm5'].map((x) => item(x)),
    ];
    expect(ids(list)).toEqual(['a1', 'ab', 'm1', 'm2', 'm3']);
  });
  it('only in the text: one at most, only if there is room, and not about a company that is already there', () => {
    const text = (id: string, ...about: string[]) => item(id, { about, market: false });
    const market = (n: number) => Array.from({ length: n }, (_, i) => item('m' + i));
    const own = item('own', { about: ['XAAA', 'XBBB'], named: ['XAAA'] });
    expect(ids([text('t1', 'XAAA'), text('t2', 'XBBB')])).toEqual(['t1']);
    expect(ids([...market(4), text('t1', 'XAAA')])).toEqual(['m0', 'm1', 'm2', 'm3', 't1']);
    expect(ids([...market(5), text('t1', 'XAAA')])).toEqual(['m0', 'm1', 'm2', 'm3', 'm4']);
    expect(ids([own, text('t1', 'XAAA'), text('t2', 'XBBB')])).toEqual(['own', 't2']);
    // A market headline stays market news, also if an own company stands in its text
    expect(ids([text('t1', 'XAAA'), item('m', { about: ['XBBB'] })])).toEqual(['m', 't1']);
    // Named in a headline of its own, although it stood in the text of another one
    const next = item('next', { about: ['XBBB'], named: ['XBBB'], day: '2026-12-27' });
    expect(ids([own, next])).toEqual(['own', 'next']);
  });
  it('only today and yesterday', () => {
    const own = { about: ['XAAA'], named: ['XAAA'] };
    expect(
      ids([item('today'), item('yesterday', { day: '2026-12-27' }), item('old', { ...own, day: '2026-12-26' })]),
    ).toEqual(['today', 'yesterday']);
    expect(important([item('x', { day: '2026-12-31' })], '2027-01-01')).toHaveLength(1);
    expect(important([item('x', { day: '2026-12-30' })], '2027-01-01')).toHaveLength(0);
  });
});

describe('price moves', () => {
  const daily = (a: number, b: number, day = '24 Dec', stop?: string): DailyPrices => ({
    ...{ u: '', w: [1, 2], ...(stop ? { stop } : {}) },
    r: [
      ['23 Dec', a, a, a],
      [day, b, b, b],
    ],
  });
  it('compares the last two closing prices, and names both days', () => {
    expect(lastMove('XAAA', daily(20, 21))).toEqual({
      t: 'XAAA',
      day: '24 Dec',
      before: '23 Dec',
      close: 21,
      pct: 5.000000000000004,
    });
    expect(lastMove('XAAA', daily(20, 10, '24 Dec', 'Waiting for your decision.'))).toBeNull();
    expect(lastMove('XAAA', undefined)).toBeNull();
    expect(lastMove('XAAA', { u: '', w: [], r: [['24 Dec', 1, 1, 1]] })).toBeNull();
  });
  it('the three largest of the newest day, up or down', () => {
    const m = [
      daily(100, 101),
      daily(100, 96),
      daily(100, 103),
      daily(100, 90, '22 Dec'),
      daily(100, 102),
      daily(100, 100.01),
    ];
    const all = m.map((d, i) => lastMove('X' + i, d));
    expect(largest([...all, null], '24 Dec').map((x) => x.t)).toEqual(['X1', 'X2', 'X4']);
    expect(largest([all[5]!], '24 Dec')).toEqual([]);
  });
});

/** Two companies: one confirmed, one not; prices of 23 and 24 December */
function setup(
  list: { title: string; at: string; about: string[] }[] = [],
  tried = true,
  since = '2026-12-10T09:00:00Z',
) {
  const w = world(['XAAA', 'XBBB'], '2026-12-25T10:00:00Z');
  w.store.saveSymbols({ XAAA: 'Amber Mills', XBBB: 'Blue Quay' });
  w.store.saveNewsNames({ XAAA: ['Amber Mills'], XBBB: ['Blue Quay'] });
  const rows = (a: number, b: number): Row[] => [
    ['2026-12-23', a, a, a, a, 1e6],
    ['2026-12-24', b, b, b, b, 1e6],
  ];
  w.store.savePrices('XAAA', { loaded: '', rows: rows(20, 21) });
  w.store.savePrices('XBBB', { loaded: '', rows: rows(50, 49) });
  w.store.savePrices('EGX30', { loaded: '', rows: rows(9000, 9090) });
  const file = invented();
  w.setFigures({ XAAA: file, XBBB: invented() });
  for (const f of file.figures)
    w.store.saveCheck('XAAA', figureId(f), { answer: 'correct', seal: seal(file, f), at: '' }, '2026-12-25');
  w.store.changeNews((f) => {
    if (tried) {
      f.tried = '2026-12-25T09:00:00Z';
      f.sources = { alborsa: { tried: f.tried, ok: f.tried, from: since, left: 0 } };
    }
    f.items = list.map((x, i) => ({
      ...{ ...x, id: 'n' + i, lang: 'en' as const, market: !x.about.length },
      links: [{ source: 'alborsa', url: 'https://alborsaanews.com/' + i, title: x.title }],
    }));
  });
  const show = (read: ReadLength) => {
    const { data } = compose(w.store, w.api, w.clock.now);
    const c = { data, state: createState(data) };
    c.state.read = read;
    return { news: news(c), text: plain(news(c)), first: plain(overview(c)) };
  };
  return { w, show };
}
const NEWS = [
  { title: 'Amber Mills opens a mill', at: '2026-12-24T10:00:00Z', about: ['XAAA'] },
  { title: 'Harbour fees rise', at: '2026-12-21T10:00:00Z', about: ['XBBB'] },
  { title: 'EGX30 closes higher', at: '2026-12-20T10:00:00Z', about: [] },
  { title: 'A very old headline', at: '2026-12-01T10:00:00Z', about: ['XAAA'] },
];

describe('the three views', () => {
  it('30 seconds: index, moves, notices and new headlines, each with its date', () => {
    const { w, show } = setup(NEWS);
    w.store.changeNotices((f) => {
      const x = { kind: 'move' as const, short: '', at: '2026-12-24' };
      f.items = [
        { ...x, id: 'a', t: 'XAAA', text: 'An unread notice.' },
        { ...x, id: 'b', t: 'XBBB', text: 'A read notice.', read: true },
      ];
    });
    const { text, first } = show('30');
    expect(text).toContain('EGX30 closed 1.0% higher at 9,090 on 24 December 2026, compared with 23 December 2026.');
    expect(text).toContain('XAAA closed 5.0% higher at EGP 21.00 on 24 December, compared with 23 December');
    expect(text).toContain('XBBB closed 2.0% lower at EGP 49.00 on 24 December, compared with 23 December');
    expect(text).toContain('The most important first');
    expect(text).toContain('30 seconds: 1 headline of today and yesterday, the most important first.');
    expect(text).toContain('An unread notice. Noticed on 24 December 2026.');
    expect(text).not.toContain('A read notice.');
    expect(text).toContain('24 December 2026 Amber Mills opens a mill');
    for (const x of ['Harbour fees rise', 'EGX30 closes higher', 'My companies with news'])
      expect(text).not.toContain(x);
    // The first page shows the same, whatever length was chosen
    for (const x of [first, show('full').first]) {
      expect(x).toContain('XAAA closed 5.0% higher');
      expect(x).toContain('Amber Mills opens a mill');
      expect(x).not.toContain('Harbour fees rise');
    }
  });
  it('each view starts with its own content and says how much it shows', () => {
    const { show } = setup(NEWS);
    /** The first heading below the buttons, and the sentence between them */
    const start = (read: ReadLength) => {
      const [, rest] = show(read).news.text.split('data-length');
      return { heading: plain({ text: rest!.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)![1]! }).trim(), rest: rest! };
    };
    const views = (['30', '3', 'full'] as const).map(start);
    expect(views.map((x) => x.heading)).toEqual([
      'The most important first',
      'My companies with news in the last 7 days',
      'All headlines',
    ]);
    // Nothing of the other two views, only the way back
    const parts = ['data-short', 'data-long', 'data-all'];
    views.forEach(({ rest }, i) => {
      expect(parts.filter((x) => rest.includes(x + '>'))).toEqual([parts[i]]);
      expect(rest.includes('data-to-top')).toBe(i > 0);
    });
    expect(show('3').text).toContain('3 minutes: 2 companies with news in the last 7 days.');
    expect(show('full').text).toContain('All headlines: 4 headlines, 3 from the last 7 days.');
    expect(setup().show('full').text).toContain('All headlines: no headlines.');
    expect(setup().show('3').text).toContain('3 minutes: no companies with news in the last 7 days.');
    expect(show('full').text).not.toContain('Full article');
  });
  it('3 minutes: companies with news of 7 days, their move and only confirmed figures', () => {
    const { show } = setup(NEWS);
    const { news, text } = show('3');
    const part = (t: string) => plain({ text: news.text.split(`data-with-news="${t}"`)[1]!.split('</section>')[0]! });
    const a = part('XAAA');
    expect(a).toContain('The share closed 5.0% higher at EGP 21.00 on 24 December');
    expect(a).toContain('Profit EGP 5,000 Year 2025');
    expect(a).toContain('Earnings per share EGP 5.00 Year 2025');
    expect(a).toContain('P/E 4.2 Price of 24 December 2026, earnings of Year 2025.');
    expect(a).not.toContain('A very old headline');
    const b = part('XBBB');
    expect(b).toContain('No headline names this company. Also mentioned in: 1 headline');
    expect(b).toContain('Named only in the text or in a list of shares Harbour fees rise');
    expect(a).not.toContain('Named only in the text');
    expect(b).toMatch(/Profit – \S/);
    expect(b).toMatch(/P\/E – \S/);
    expect(b).not.toContain('5,000');
    expect(news.text).not.toContain('data-all>');
    expect(text).not.toMatch(/NaN|undefined|Infinity/);
    expect(show('full').text).toContain('EGX30 closes higher');
  });
  it('puts headlines that name the company before those that name it only in the text', () => {
    const { text } = setup([
      { title: 'Harbour fees rise', at: '2026-12-24T10:00:00Z', about: ['XAAA'] },
      { title: 'Amber Mills opens a mill', at: '2026-12-22T10:00:00Z', about: ['XAAA'] },
    ]).show('3');
    const part = text.split('My companies with news')[1]!;
    expect(part.indexOf('Amber Mills opens')).toBeLessThan(part.indexOf('Also mentioned in: 1 headline'));
    expect(part.indexOf('Also mentioned in: 1 headline')).toBeLessThan(part.indexOf('Harbour fees rise'));
    expect(part).not.toContain('No headline names this company');
  });
  it('without headlines it never says that nothing happened', () => {
    const { text, first } = setup().show('3');
    for (const x of [setup().show('30').text, first])
      expect(x).toContain('No headline found in the last 2 days. That does not mean that nothing happened.');
    expect(text).toContain('No headline found in the last 7 days for XAAA, XBBB.');
    // Not complete: it says since when, instead of "in the last 7 days"
    const part = setup([], true, '2026-12-24T09:00:00Z').show('3').text;
    expect(part).toContain('News collected only since 24 December 2026. Older headlines may be missing.');
    expect(part).toContain('No headline found since then for XAAA, XBBB.');
    expect(part).not.toContain('last 7 days for');
    expect(setup([], false).show('30').text).toContain('The program has not looked for news yet.');
  });
  it('shows no move while a split is not decided, and works without any prices', () => {
    const { w, show } = setup([{ ...NEWS[0]! }]);
    w.store.changeCompany('XAAA', (c) => (c.events = [{ date: '2026-12-24', ratio: 2, status: 'ask' }]));
    const { text } = show('30');
    expect(text).not.toContain('XAAA closed');
    expect(text).toContain('Without a usable price move on 24 December: XAAA.');
    expect(show('3').text).toContain('Price move: – Waiting for your decision');
    const empty = world(['XAAA'], '2026-12-25T10:00:00Z');
    const { data } = compose(empty.store, empty.api, empty.clock.now);
    const c = { data, state: createState(data) };
    expect(plain(news(c))).toContain('No prices are stored yet.');
    for (const read of ['30', '3', 'full'] as const) {
      c.state.read = read;
      expect(plain(news(c)) + plain(overview(c))).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
});
