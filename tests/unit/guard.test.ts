import { describe, expect, it } from 'vitest';
import {
  figures,
  findProblems,
  localEntries,
  privateLinks,
  localPrices,
  privateTerms,
  watchlistTerms,
} from '../../scripts/guard-rules.mjs';

// An invented stand-in for the private files
const letters = 'ABCDEFGHIJKLMNOPQRSTUVWX'.split('');
const list = letters.map((l) => `QQQ${l}|Invented Firm ${l}|Food|1|2|3`).join('\n');
const mockup = `/* ---------- DATA */ const ALL=\`x
${list}\`; const N='This invented sentence is long enough to be recognised when somebody copies it';
const P=[61.23,71234.5];const U='https://prices.invalid/x';
/* ---------- STATE */ load('hold',{QQQA:[17,43]})`;
const terms = privateTerms(mockup, 'Reference 91.57');
const find = (text: string, file = 'a.txt') => findProblems(file, text, terms, 'me@private.invalid');

// Some tests start Git and the guard several times, which takes longer on a busy computer
describe('privacy guard', { timeout: 30_000 }, () => {
  it('accepts harmless text', () => {
    expect(find('Version 1.2.3, width 1300, amount 50,000, colour #123456')).toEqual([]);
  });
  it.each([
    ['ticker', 'Look at QQQB today'],
    ['company name', 'Invented Firm C rose'],
    ['figure', 'closed at 61.23.'],
    ['figure with comma', 'index 71,234.5'],
    ['reference result', '| 91.57 |'],
    ['holdings', 'X: [17, 43]'],
    ['source', 'https://prices.invalid/other'],
    ['sentence', 'so: this invented sentence is long enough to be recognised, yes'],
    ['email', 'Me@Private.invalid'],
    ['key', 'sk-ant-' + 'a1'.repeat(15)],
    ['GitHub token', 'ghp_' + 'a1'.repeat(18)],
  ])('finds a copied %s', (_, text) => {
    expect(find(text)).toHaveLength(1);
  });
  it('never repeats the full private text in its message', () => {
    expect(find('closed at 61.23').join()).not.toContain('61.23');
  });
  it.each(['private/index.html', '.env', '.env.local', 'node_modules/a.js'])('blocks the file %s', (file) => {
    expect(find('', file)).toHaveLength(1);
  });
  it('finds holdings and report figures from local mode', () => {
    const own = localEntries(
      { hold: { XAAA: [120, 33.5], XBBB: [0, 0] } },
      { XAAA: { figures: [{ printed: '7,654,321' }, { printed: '7.77' }] } },
    );
    expect(own.holdings).toEqual(['120,33.5']);
    const all = { ...terms, holdings: own.holdings, figures: own.figures };
    expect(findProblems('a', 'hold: [120, 33.5]', all, '')).toHaveLength(1);
    expect(findProblems('a', 'profit 7,654,321 or 7654321', all, '')).toHaveLength(1);
    expect(findProblems('a', 'version 7.77', all, '')).toEqual([]);
    expect(localEntries(null, null).holdings).toEqual([]);
    const trades = {
      XAAA: {
        buy: [
          { d: '2026-01-07', n: 70, p: 12.5 },
          { n: 5, p: 0 },
        ],
        div: [],
        sell: [{ d: '2026-08-05', n: 30, p: 17.5, fee: 4 }],
      },
      XBBB: null,
    };
    expect(localEntries({ trades }, null).holdings).toEqual(['70,12.5', '30,17.5']);
    // Own gold and silver: the pair in any spelling, and every long amount alone
    const metals = localEntries({ metals: [{ g: 20, paid: 1350, making: 123.45 }, null] }, null);
    const known = { ...terms, metals: metals.metals, figures: metals.figures };
    for (const x of ['{"what":"g21","g":20,"cur":"EUR","paid":1350}', '20 grams of gold for €1,350', 'charges 123.45'])
      expect(findProblems('a', x, known, ''), x).toHaveLength(1);
    for (const x of ['20 grams of gold for €1,200', 'width 20, height 1350'])
      expect(findProblems('a', x, known, '')).toEqual([]);
    expect(localEntries({ metals: 'x' }, null).metals).toEqual([]);
    const dealer = localEntries({ dealer: { a: { p: 1234.56 }, b: null } }, null);
    expect(findProblems('a', 'price 1234.56', { ...terms, figures: dealer.figures }, '')).toHaveLength(1);
    // Own words of the investment diary, also with other signs between them
    const mine = localEntries(
      { diary: { XAAA: [{ d: '2026-01-07', why: 'I like the quiet harbour of this firm', sell: '' }], XBBB: 'x' } },
      null,
    );
    expect(
      findProblems('a', 'He said: like the QUIET harbour, of this firm', { ...terms, diary: mine.diary }, ''),
    ).toHaveLength(1);
    expect(findProblems('a', 'the quiet harbour', { ...terms, diary: mine.diary }, '')).toEqual([]);
    // The cash reserve: both amounts together, in a text about it
    const { cash } = localEntries({ reserve: { cash: 71000, spend: 8300, sector: 40 } }, null);
    expect(findProblems('a', 'cash 71,000 and expenses of 8,300', { ...terms, cash }, '')).toHaveLength(1);
    expect(findProblems('a', 'cash 71,000 and expenses of 9,000', { ...terms, cash }, '')).toEqual([]);
    expect(localEntries({ reserve: { cash: 71000 } }, null).cash).toEqual([]);
    const links = privateLinks(
      { XAAA: { ratings: [{ link: 'https://example.com/a' }] } },
      { XAAA: { budget: { source: ['Paper', 'https://example.com/b'] } }, XBBB: {} },
      {
        XAAA: { source: ['Exchange', 'https://example.com/d'], audit: { source: ['Report', 'https://example.com/e'] } },
      },
    );
    expect(findProblems('a', 'see https://example.com/b', { ...terms, links }, '')).toHaveLength(1);
    for (const x of ['d', 'e'])
      expect(findProblems('a', 'see https://example.com/' + x, { ...terms, links }, '')).toHaveLength(1);
    expect(findProblems('a', 'see https://example.com/c', { ...terms, links }, '')).toEqual([]);
    expect(privateLinks(null, null)).toEqual([]);
    const news = { items: [{ links: [{ url: 'https://example.com/own-news' }] }] };
    expect(privateLinks(null, null, null, news)).toEqual(['https://example.com/own-news']);
  });
  it('allows the example settings file', () => {
    expect(find('', '.env.example')).toEqual([]);
  });
  it('still finds keys without the private folder', () => {
    expect(findProblems('a', 'ghp_' + 'a1'.repeat(18), null, '')).toHaveLength(1);
  });
  // Found in package 0: numbers directly after a comma or a minus sign were skipped
  it('reads numbers inside lists', () => {
    expect([...figures('[61.23,71234.5] ["a",48.17] -91.57 187.60')]).toEqual([
      '61.23',
      '71234.5',
      '48.17',
      '91.57',
      '187.6',
    ]);
  });
  it('ignores short and round numbers', () => {
    expect([...figures('12.5 2026 50,000 1.5')]).toEqual([]);
  });
  it('reads the watchlist and finds its companies in any spelling', () => {
    const watchlist = watchlistTerms('# List\n\nText ABC\n\n- ZZQ1\n- QZWX\n');
    expect([...watchlist]).toEqual(['ZZQ1', 'QZWX']);
    const look = (text: string) => findProblems('a', text, { ...terms, watchlist }, '');
    for (const text of ['QZWX', 'about qzwx today', '"EGX:QZWX"', 'x_ZZQ1', 'qzwx.json']) {
      expect(look(text)).toEqual(['a: company from the private watchlist']);
    }
    expect(look('QZWXY aqzwx')).toEqual([]);
  });
  it('finds copied closing prices from the local files', () => {
    const local = localPrices([{ rows: [['2026-01-01', 123.45, 234.56, 111.11, 12.5, 1000]] }]);
    const look = (text: string) => findProblems('a', text, { ...terms, local }, '');
    expect(look('123.45 234.56 111.11')).toEqual(['a: several prices from private/local']);
    expect(look('123.45 and 234.56 can be chance')).toEqual([]);
  });
  it('stops if the watchlist is empty', () => {
    expect(() => watchlistTerms('# List')).toThrow();
  });
  it('stops if the mockup cannot be understood', () => {
    expect(() => privateTerms('something else', '')).toThrow();
  });
});
