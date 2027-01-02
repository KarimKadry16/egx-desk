import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { available, CHAPTERS, pieces, search, textsOf, topicOf, wordsOf } from '../../src/handbook';
import { demoTopics } from '../../src/handbook/demo';
import { ownTopics } from '../../src/handbook/own';
import type { Topic } from '../../src/handbook/types';
import { WORDS } from '../../src/handbook/words';
import { MAC_WORDS, OWN_WORDS } from '../../src/handbook/words-own';
import { handbook, results } from '../../src/views/handbook';

const COMMON = [
  'overview',
  'news',
  'analyse',
  'watchlist',
  'groups',
  'ideas',
  'planner',
  'summary',
  'markets',
  'cycle',
  'whatif',
  'portfolio',
  'technical',
];
const DIARY = 'diary';
// The browser tests check that every page of the menu really has its “?”
const PAGES = {
  mac: [...COMMON, DIARY, 'figures', 'share', 'signals', 'gems', 'iphone', 'backup'],
  windows: [...COMMON, 'figures', 'welcome', 'backup'],
  demo: [...COMMON, DIARY],
};
const COPIES = {
  mac: available(ownTopics('mac'), PAGES.mac),
  windows: available(ownTopics('windows'), PAGES.windows),
  demo: available(demoTopics, PAGES.demo),
};
const all = (x: Topic) => [x.title, ...textsOf(x)].join('\n');
const ids = (list: Topic[]) => list.map((x) => x.id);

describe('each copy has the topics of its own pages', () => {
  it.each(['mac', 'windows', 'demo'] as const)('%s', (copy) => {
    const list = COPIES[copy];
    const written = copy === 'demo' ? demoTopics : ownTopics(copy);
    expect(list, 'a topic for a page that does not exist').toHaveLength(written.length);
    expect(new Set(ids(list)).size).toBe(list.length);
    for (const page of PAGES[copy]) expect(topicOf(list, page), page).toBeDefined();
    for (const x of list) {
      expect(CHAPTERS).toContain(x.chapter);
      for (const part of [x.steps, x.read, x.not]) expect(part.length, x.id).toBeGreaterThan(0);
    }
    expect(ids(list).at(-1)).toBe('words');
  });
  it('the Mac has no topic about Windows, the others none about things they do not have', () => {
    expect(COPIES.mac.map(all).join()).not.toMatch(/Windows|ZIP/);
    const windows = COPIES.windows.map(all).join('\n');
    expect(windows).not.toMatch(/\bMac\b|iPhone|\.env|“private”|Hidden gems|Check figures|Share figures/);
    const demo = COPIES.demo.map(all).join('\n');
    expect(demo).not.toMatch(/\bMac\b|iPhone|Windows|EODHD|TradingView|Hidden gems|Check figures|My prices|private/i);
  });
  it('a page that is missing takes its topic away', () => {
    const phone = available(ownTopics('mac'), [...COMMON, 'figures']);
    expect(ids(phone)).not.toContain('iphone');
    expect(ids(phone)).not.toContain('gems');
    expect(ids(phone)).not.toContain('share');
  });
});

describe('texts', () => {
  const every = [...COPIES.mac, ...COPIES.windows, ...COPIES.demo];
  it('name only buttons and parts that exist', () => {
    const files = (dir: string) => readdirSync(dir).flatMap((f) => (f.endsWith('.ts') ? [`${dir}/${f}`] : []));
    const program = [
      ...files('src/views'),
      ...files('src/ui'),
      ...files('src'),
      ...files('local'),
      ...files('src/calc'),
    ]
      .filter((f) => !f.endsWith('views/handbook.ts'))
      .concat('vite.config.ts', 'index.html', 'demo/data.json')
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n')
      .replace(/\s+/g, ' ')
      .replace(/'/g, '’');
    // Names outside the program, examples, and texts with a number or a changing part
    const other = [
      ...['EGX Desk.command', 'EGX Desk', 'private', 'share', '.env', 'Script Editor', 'Add to Home Screen'],
      ...['Amber', '3 of 3 known', 'Below the line, but leans to growth', 'Below the line, but leans to income'],
      ...['Switch automatic loading off', 'New'],
    ];
    const labels = new Set(every.flatMap((x) => [...all(x).matchAll(/“([^”]+)”/g)].map((m) => m[1]!)));
    expect(labels.size).toBeGreaterThan(80);
    expect([...labels].filter((l) => !other.includes(l) && !program.includes(l.replace(/\.$/, '')))).toEqual([]);
  });
  it('have complete marks and no unknown company', () => {
    for (const x of every)
      for (const t of [x.title, ...textsOf(x)]) {
        expect(t.split('**').length % 2, t).toBe(1);
        expect([...t].filter((c) => c === '“').length, t).toBe([...t].filter((c) => c === '”').length);
        for (const m of t.matchAll(/\b[A-Z]{4,5}\b/g))
          expect(['XAAA', 'XBBB', 'XPRP', 'EODHD'].concat('CAPMAS'), t).toContain(m[0]);
      }
  });
  it('fees: the page and the Handbook say the same', () => {
    const page = readFileSync('src/views/my-portfolio.ts', 'utf8').replace(/\s+/g, ' ');
    const topic = all(COPIES.mac.find((x) => x.id === 'portfolio')!);
    for (const text of [page, topic]) {
      expect(text).toContain('EGX Desk adds no fees itself');
      expect(text).toContain('if the price you entered already contains them');
      expect(text).not.toMatch(/Fees(, tax| and tax)[^.]*not included/);
    }
  });
  it('examples are calculated correctly', () => {
    expect(Math.round(1080 / 1.1)).toBe(982);
    expect((1250 + 50) / 1200).toBeCloseTo(1.083, 3);
    expect((40 * 13 - 20) / 400).toBe(1.25);
    expect(121 / 1.1).toBeCloseTo(110, 9);
    expect([20 * (21 / 24) * 50, (875 / 1000 - 1) * 100]).toEqual([875, -12.5]);
    // A gold bar of 10 g at 50 euros a gram, bought for 520, and a dealer who pays 480
    expect([10 * 50, +((500 / 520 - 1) * 100).toFixed(1), 480 - 500, (480 / 500 - 1) * 100]).toEqual([
      500,
      -3.8,
      -20,
      expect.closeTo(-4, 9),
    ]);
    expect([20 * (21 / 24), (1 - 75 / 100) * 100, 1 / 5]).toEqual([17.5, 25, 0.2]);
    expect([40 / 5, (2 / 40) * 100, (5 / 25) * 100, (8 / 40) * 100, 10 / 25]).toEqual([8, 5, 20, 20, 0.4]);
  });
});

describe('search', () => {
  const find = (q: string, list = COPIES.mac) => search(list, q);
  it('finds titles first, then texts, without capital letters', () => {
    expect(find('PLANNER').hits[0]!.topic.id).toBe('planner');
    expect(ids(find('capmas').hits.map((h) => h.topic))).toEqual(['inflation', 'portfolio']);
    expect(find('split shares').hits[0]!.topic.id).toBe('splits');
    expect(find('capmas').hits[0]!.text).toContain('CAPMAS');
  });
  it('finds words of the glossary, also without the sign', () => {
    for (const q of ['P/E', 'pe', 'p/e']) expect(find(q).words.map((w) => w.word)).toEqual(['P/E']);
    expect(find('dividend').words.map((w) => w.word)).toEqual(['Dividend']);
    expect(find('yield', COPIES.demo).words.map((w) => w.word)).toEqual(['Dividend yield']);
    expect(find('yield').words.map((w) => w.word)).toEqual(['Dividend yield', 'Earnings yield']);
    expect(find('todays money').hits[0]!.topic.id).toBe('inflation');
  });
  it('finds nothing for nothing', () => {
    for (const q of ['', '   ', '/', '“”', 'zzzz']) expect(find(q), q).toEqual({ words: [], hits: [] });
    expect(results(COPIES.demo, 'zzzz').text).toContain('Nothing found');
    expect(results(COPIES.demo, ' ').text).toBe('');
  });
  it('shows what was typed as text', () => {
    const attack = '"><img src=x onerror=alert(1)>';
    expect(handbook(COPIES.demo, '', attack).text).not.toContain('<img');
    expect(results(COPIES.demo, attack).text).not.toContain('<img');
  });
  it('finds only what this copy has', () => {
    expect(find('iphone', COPIES.demo).hits).toEqual([]);
    expect(find('iphone', COPIES.windows).hits).toEqual([]);
  });
});

describe('words of the glossary in a text', () => {
  const marked = (text: string) => pieces(text, new Set(), WORDS).flatMap((p) => (p.word ? [p.word.word] : []));
  it('the longest word counts, each only once, never inside a name or another word', () => {
    expect(marked('The dividend yield uses the dividend.')).toEqual(['Dividend yield', 'Dividend']);
    expect(marked('Equity, equity and return on equity.')).toEqual(['Equity', 'Return on equity']);
    expect(marked('Press “Support and resistance”.')).toEqual([]);
    expect(marked('The price index, indexes, supported, P/Es')).toEqual(['Price index']);
    expect(marked('A scorecard, not a score.')).toEqual(['Scorecard', 'Score']);
    expect(marked('**Split** a P/E.')).toEqual(['P/E']);
  });
  it('no text is lost', () => {
    for (const x of COPIES.mac)
      for (const t of textsOf(x))
        expect(
          pieces(t, new Set(), wordsOf(COPIES.mac))
            .map((p) => p.text)
            .join(''),
        ).toBe(t.replaceAll('**', ''));
  });
  it('is in alphabetical order and has no word twice', () => {
    for (const copy of Object.values(COPIES)) {
      const list = wordsOf(copy).map((w) => w.word);
      expect(list).toEqual([...new Set(list)].sort((a, b) => a.localeCompare(b)));
      // The same name for two words would hide one of them
      const names = wordsOf(copy).flatMap((w) => [w.word, ...(w.also ?? [])].map((x) => x.toLowerCase()));
      expect(names).toHaveLength(new Set(names).size);
    }
  });
  it('each copy explains only words of its own pages', () => {
    const names = (copy: Topic[]) => wordsOf(copy).map((w) => w.word);
    const [own, mac] = [OWN_WORDS, MAC_WORDS].map((l) => l.map((w) => w.word)) as [string[], string[]];
    expect(mac).toContain('Test signal');
    expect(names(COPIES.demo)).toEqual(WORDS.map((w) => w.word));
    expect(names(COPIES.windows)).toEqual(expect.arrayContaining(own));
    expect(names(COPIES.mac)).toEqual(expect.arrayContaining([...own, ...mac]));
    for (const copy of [COPIES.demo, COPIES.windows]) {
      for (const w of mac) expect(names(copy)).not.toContain(w);
      expect(search(copy, 'test signal').words).toEqual([]);
    }
    expect(search(COPIES.mac, 'test signal').words).toHaveLength(1);
  });
  it('explains the new words of the pages', () => {
    for (const q of ['Geopolitical Risk Index', 'ready-made piece', 'dealer price', 'scorecard', 'strategy meeting'])
      expect(
        search(COPIES.demo, q).words.map((w) => w.word.toLowerCase()),
        q,
      ).toEqual([q.toLowerCase()]);
  });
});

it('the menu and an unknown topic open the topic about the first page, “All topics” the whole list', () => {
  for (const [copy, topics] of Object.entries(COPIES)) {
    for (const id of ['', 'nothing']) {
      const page = handbook(topics, id, '').text;
      expect(page, copy).toContain('data-topic="first"');
      expect(page.match(/aria-current="true"/g), copy).toHaveLength(1);
      expect(page, copy).toContain('href="#h-all"');
      expect(page, copy).not.toContain('hb-start');
    }
    const all = handbook(topics, 'all', '').text;
    expect(all, copy).toContain('hb-start');
    expect(all, copy).not.toContain('data-topic');
    for (const x of topics) expect(all, copy).toContain(`href="#h-${x.id}"`);
    expect(all).toContain('Privacy and help');
    expect(topics.map((x) => x.id)).not.toContain('all');
  }
  expect(handbook(COPIES.demo, 'value', '', { hash: 's-XBNK', title: 'Watchlist' }).text).toContain('href="#s-XBNK"');
});
