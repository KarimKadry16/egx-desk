import { describe, expect, it } from 'vitest';
import { companyAnalysts, ratingId, ratingProblem, ratingSeal } from '../../local/analysts.ts';
import type { AnalystFile, Checks } from '../../local/types.ts';
import { scores } from '../../src/calc/scores.ts';
import { ASSUMPTIONS } from '../../src/settings.ts';
import { outlook } from '../../src/calc/valuation.ts';
import type { Analyst, Stock } from '../../src/data/types.ts';
import type { Context } from '../../src/state.ts';
import { ratingPanel } from '../../src/views/own.ts';

// Everything here is invented
const TODAY = '2026-12-27';
const rating = (x: Partial<Analyst> = {}): Analyst => ({
  ...{ house: 'Invented Securities', rating: 'Buy', kind: 'Price target', target: 40, currency: 'EGP' },
  ...{ date: '2026-12-01', link: 'https://example.com/report', saw: 'original', ...x },
});
const correct = (...list: Analyst[]): Checks[string] =>
  Object.fromEntries(list.map((r) => [ratingId(r), { answer: 'correct', seal: ratingSeal(r), at: '' }]));
const file = (...ratings: Analyst[]): AnalystFile => ({ searched: TODAY, ratings });
const stock = (x: Partial<Stock> = {}) =>
  ({
    n: 'Invented',
    sec: '',
    p: 50,
    d: '',
    b: 5,
    g: 0.05,
    eps: 5,
    basis: '',
    src: '',
    why: '',
    risk: '',
    ...x,
  }) as Stock;
const page = (s: Stock) =>
  String(ratingPanel({ state: { get: () => s, ratings: {} } } as unknown as Context, 'XAAA', s));

describe('opinions of analysts', () => {
  it('need a named house, an opinion, a date and a link', () => {
    expect(ratingProblem(rating(), TODAY)).toBe('');
    expect(ratingProblem(rating({ target: undefined, currency: undefined }), TODAY)).toBe('');
    for (const x of [
      ...[{ house: '' }, { house: 'Analysts' }, { house: 'Market consensus' }, { house: 'متوسط توقعات المحللين' }],
      ...[{ rating: ' ' }, { date: '' }, { date: '2026-02-31' }, { date: '2026-12-28' }, { basis: 'June' }],
      ...[{ link: '' }, { link: 'http://example.com/x' }, { link: 'report' }, { saw: 'heard' as 'article' }],
      ...[{ target: 0 }, { target: 40, to: 30 }, { target: undefined, to: 30 }, { currency: '' }],
    ])
      expect(ratingProblem(rating(x), TODAY), JSON.stringify(x)).not.toBe('');
  });
  it('are never taken from forums, social media, chats, videos or sites without names', () => {
    for (const host of [
      'www.facebook.com',
      'x.com',
      't.me',
      'wa.me',
      'youtu.be',
      'ar.tradingview.com',
      'sa.investing.com',
    ])
      expect(ratingProblem(rating({ link: `https://${host}/a` }), TODAY), host).toContain('not allowed');
    expect(ratingProblem(rating({ link: 'https://research.example.com/a' }), TODAY)).toBe('');
  });
  it('appear only after the owner has confirmed exactly this rating', () => {
    const r = rating();
    const show = (checks: Checks[string], x = r) => companyAnalysts({ file: file(x), checks, today: TODAY }).analysts;
    expect(show({})).toMatchObject({ list: [], waiting: 1 });
    expect(show(correct(r))).toMatchObject({ list: [r], waiting: 0 });
    // A changed target must be checked again
    expect(show(correct(r), rating({ target: 41 }))).toMatchObject({ list: [], waiting: 1 });
    const id = ratingId(r);
    for (const answer of ['wrong', 'unsure'] as const)
      expect(show({ [id]: { answer, seal: ratingSeal(r), at: '' } })).toMatchObject({ list: [], waiting: 0 });
    // Not even a confirmed one, if it breaks the rules
    const bad = rating({ link: 'https://t.me/x' });
    expect(show(correct(bad), bad)).toMatchObject({ list: [], waiting: 0 });
  });
  it('say whether somebody has searched', () => {
    const text = (f?: AnalystFile) => page(stock({ analysts: companyAnalysts({ file: f, today: TODAY }).analysts }));
    expect(text()).toContain('Not searched yet.');
    expect(text(file())).toContain('No analyst coverage found, searched on 27 December 2026.');
    expect(text(file(rating()))).toContain('1 opinion waits');
    expect(text(file(rating()))).not.toContain('Invented Securities');
    const refused = { [ratingId(rating())]: { answer: 'wrong' as const, seal: ratingSeal(rating()), at: '' } };
    const { analysts } = companyAnalysts({ file: file(rating()), checks: refused, today: TODAY });
    expect(page(stock({ analysts }))).toContain('No opinion that you have confirmed, searched on 27 December 2026.');
    expect(text({ ...file(), searched: '2027-01-01' })).toContain('Not searched yet.');
  });
  it('are adjusted only for confirmed splits, by the day of the prices in the report', () => {
    const splits = [{ date: '2026-11-08', status: 'adjust' as const, ratio: 2 }];
    const text = (r: Analyst, x: Partial<Stock> = {}) =>
      page(stock({ splits, analysts: { list: [r], waiting: 0, searched: TODAY }, ...x }));
    expect(text(rating({ date: '2026-11-12' }))).toContain('Price target: EGP 40.00,');
    const before = text(rating({ date: '2026-11-12', basis: '2026-10-31' }));
    expect(before).toContain('EGP 20.00, adjusted for the split (published as EGP 40.00)');
    expect(text(rating({ date: '2026-11-01', to: 60 }))).toContain('EGP 20.00 to 30.00, adjusted for the split');
  });
  it('from before a merger are marked and not adjusted', () => {
    const shares = [
      { date: '2026-11-20', shares: 100 },
      { date: '2026-11-21', shares: 160, reason: 'merger with an invented company' },
    ];
    const old = rating({ date: '2026-11-20' });
    const fresh = rating({ house: 'Second House', target: 45 });
    const { analysts } = companyAnalysts({ file: file(old, fresh), checks: correct(old, fresh), shares, today: TODAY });
    expect(analysts.list.map((r) => r.house)).toEqual(['Second House', 'Invented Securities']);
    const text = page(stock({ analysts }));
    expect(text.match(/Before the merger/g)).toHaveLength(1);
    expect(text).toContain('EGP 40.00. Published for the number of shares before the merger, not adjusted.');
  });
  it('never change the model value, the scores or the signal', () => {
    const s = stock({ approved: { day: TODAY, reason: '', other: { name: 'x', b: 6 } }, roe: 20, grow: 5, dps: 2 });
    const with_ = { ...s, analysts: { list: [rating({ target: 9000 })], waiting: 0, searched: TODAY } };
    expect(outlook(with_, ASSUMPTIONS)).toEqual(outlook(s, ASSUMPTIONS));
    expect(scores(with_)).toEqual(scores(s));
  });
  it('are shown as text, in a box that says what they are', () => {
    const list = [rating({ house: 'Invented <b>House</b>', saw: 'article', date: '2020-01-02' })];
    const text = page(stock({ analysts: { list, waiting: 0, searched: TODAY } }));
    expect(text).toContain('Opinions of analysts, not facts');
    expect(text).toContain('Invented &#60;b&#62;House&#60;/b&#62;');
    expect(text).toContain('News article about the report');
    expect(text).toContain('the original was not seen');
    expect(text).toContain('Old: more than 3 months');
  });
});
