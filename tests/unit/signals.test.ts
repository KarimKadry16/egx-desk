import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compose, forPhone } from '../../local/compose.ts';
import { actSignals, checkSignals, signalsPage } from '../../local/signals.ts';
import type { Mine } from '../../src/calc/cycle-own.ts';
import { signalOf } from '../../src/calc/cycle-own.ts';
import type { Row } from '../../src/calc/prices.ts';
import {
  counted,
  due,
  finish,
  judge,
  ownReason,
  review,
  REVIEW,
  tally,
  type Input,
  type Signal,
} from '../../src/calc/signals.ts';
import type { SavedItem } from '../../src/calc/what-if.ts';
import type { DayValue, Stock } from '../../src/data/types.ts';
import { ASSUMPTIONS } from '../../src/settings.ts';
import { createState } from '../../src/state.ts';
import { signals } from '../../src/views/signals.ts';
import { days, world } from '../local/world.ts';

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});
const result = (now: number, before: number) => ({ now, before, period: 'Year 2025' });
/** An invented company far below its model value, with everything in order */
const good = (more: object = {}) =>
  ({
    ...{ n: 'Amber Mills', sec: 'Food', p: 10, g: 0.1, b: 4, eps: 4, dps: 1, fcf: 4, de: 0.2, mode: 'fcf' },
    ...{ result: result(4, 3), ...more },
  }) as unknown as Stock;
const others: Mine[] = ['XBBB', 'XCCC', 'XDDD', 'XEEE', 'XFFF'].map((t, i) => ({
  ...{ t, value: 2000 },
  s: good({ sec: `Sector ${i}` }),
}));
const input = (more: Partial<Input> = {}): Input => ({
  ...{ t: 'XAAA', s: good(), owned: others, assume: ASSUMPTIONS, debt: 1, amount: 1000 },
  ...{ reserve: { cash: 60, spend: 10, months: 6, sector: 40 }, event: { dir: 'up', sure: 'low' } },
  ...{ sell: { known: true, happened: false }, ...more },
});
const at = (x: Partial<Input>, id: string) => {
  const j = judge(input(x));
  return [...j.buy, ...j.sell].find((c) => c.id === id)!;
};
/** A price at which the invented company is at or above the upper limit */
const dear = good({ p: 100000 });

describe('conditions', () => {
  it('the invented company is below the lower and above the upper limit', () => {
    expect(signalOf(good(), ASSUMPTIONS)).toBe('At or below my lower limit');
    expect(signalOf(dear, ASSUMPTIONS)).toBe('At or above my upper limit');
  });
  it('Check buying needs all six', () => {
    expect(judge(input()).kind).toBe('buy');
    const wrong: [string, Partial<Input>][] = [
      ['price', { s: dear }],
      ['profit', { s: good({ result: result(2, 3) }) }],
      ['profit', { s: good({ result: result(-1, -2) }) }],
      ['debt', { s: good({ de: 1.01 }) }],
      ['debt', { s: good({ dps: 5 }) }],
      ['event', { event: { dir: 'down', sure: 'low' } }],
      ['size', { amount: 4000 }],
      ['cash', { reserve: { cash: 59, spend: 10, months: 6, sector: 40 } }],
    ];
    for (const [id, x] of wrong) {
      expect(at(x, id).ok, id).toBe(false);
      expect(judge(input(x)).kind, id).not.toBe('buy');
    }
  });
  it('a missing figure means Hold, and says what is missing', () => {
    const open: [string, Partial<Input>, string][] = [
      ['price', { s: good({ missing: 'x', short: 'no checked figures' }) }, 'no checked figures'],
      ['profit', { s: good({ result: undefined }) }, 'no checked profit'],
      ['debt', { s: good({ de: undefined }) }, 'no confirmed figure for debt'],
      ['debt', { s: good({ dps: undefined }) }, 'no confirmed dividend'],
      ['size', { amount: undefined }, 'enter the amount'],
      ['size', { owned: [...others, { t: 'XGGG' }] }, 'no price is loaded for XGGG'],
      ['cash', { reserve: { sector: 40 } }, 'cash reserve, monthly expenses, target in months'],
    ];
    for (const [id, x, text] of open) {
      expect(at(x, id).ok, id).toBeUndefined();
      expect(at(x, id).text).toContain(text);
      expect(judge(input(x)).kind, id).toBe('hold');
    }
  });
  it('unclear counts as met and is marked; without an event there is no signal at all', () => {
    const x = { event: { dir: 'unclear', sure: 'low' } } as const;
    expect(at(x, 'event')).toMatchObject({ ok: true, mark: true });
    expect(judge(input(x)).kind).toBe('buy');
    expect(judge(input({ event: undefined })).kind).toBeUndefined();
  });
  it('a company must stay below 25% and a sector below 40%: exactly 25% is too much', () => {
    // 10,000 in other shares: 3,333.33 more would be a quarter
    expect(at({ amount: 3300 }, 'size').ok).toBe(true);
    expect(at({ amount: 10000 / 3 }, 'size').ok).toBe(false);
    const sector = others.map((x, i) => (i < 2 ? { ...x, s: good({ sec: 'Food' }) } : x));
    expect(at({ owned: sector }, 'size').ok).toBe(false);
    expect(at({ owned: sector, amount: 1 }, 'size').text).toBe('after buying: company 0.0%, sector 40.0%');
    // What is there already counts too
    expect(at({ owned: [...others, { t: 'XAAA', s: good(), value: 2000 }], amount: 2000 }, 'size').ok).toBe(false);
  });
  it('a bank: debt is left out, and the page says so', () => {
    const x = at({ s: good({ bank: 1, de: undefined, fcf: undefined }) }, 'debt');
    expect(x.ok).toBe(true);
    expect(x.text).toContain('debt is left out, because this is a bank');
  });
  it('Check selling needs two, and one of them is the lower profit or the own reason', () => {
    const less = good({ result: result(2, 3), p: 100000 });
    const told = { known: true, happened: true };
    const hurts = { dir: 'down', sure: 'medium' } as const;
    expect(judge(input({ s: less })).kind).toBe('sell');
    expect(judge(input({ s: dear, sell: told })).kind).toBe('sell');
    expect(judge(input({ event: hurts, sell: told })).kind).toBe('sell');
    // Only one
    expect(judge(input({ s: good({ result: result(2, 3) }) })).kind).toBe('hold');
    expect(judge(input({ sell: told, s: good({ de: 9 }) })).kind).toBe('hold');
    // Two, but neither of the first two
    expect(judge(input({ s: dear, event: hurts })).kind).toBe('hold');
    // "Low" is not enough
    expect(at({ event: { dir: 'down', sure: 'low' } }, 'hurts').ok).toBe(false);
    expect(at({ sell: { known: false, happened: false } }, 'reason').ok).toBeUndefined();
  });
  it('too large is a warning of its own', () => {
    const owned = [{ t: 'XAAA', s: good(), value: 5000 }, ...others];
    expect(judge(input({ owned })).large).toBeCloseTo(33.3, 1);
    expect(judge(input({ owned: others })).large).toBeUndefined();
  });
  it('a tick belongs to one note. A newer note needs its own answer.', () => {
    const diary = { XAAA: [{ d: '2026-10-01', why: '', sell: 'The mill closes.' }] };
    const { note } = ownReason(diary, {}, 'XAAA');
    const ticked = { XAAA: { d: '2026-11-01', note } };
    expect(ownReason(diary, ticked, 'XAAA').happened).toBe(true);
    diary.XAAA.push({ d: '2026-12-01', why: '', sell: 'The boss leaves.' });
    expect(ownReason(diary, ticked, 'XAAA')).toMatchObject({ known: true, happened: false, text: 'The boss leaves.' });
    expect(ownReason({}, ticked, 'XAAA')).toMatchObject({ known: false, happened: false });
  });
});

const line = (last: string, n: number, price = (i: number) => 100 + i): DayValue[] =>
  days(last, n).map((d, i) => [d, price(i)]);
const signal = (more: Partial<Signal> = {}): Signal => ({
  ...{ t: 'XAAA', e: 'oilUp', d: '2026-10-01', at: '2026-10-06', p: 1, kind: 'buy', buy: [], sell: [], fee: 0.5 },
  ...more,
});
describe('saving and checking', () => {
  it('is due with the close of the third trading day, and not much later', () => {
    const rows = line('2026-12-24', 40);
    const day = (back: number) => rows.at(-1 - back)![0];
    expect([2, 3, 6, 7].map((b) => due(rows, day(b)))).toEqual([-1, 0, 0, 1]);
    expect(due(rows, '2027-01-03')).toBe(-1);
    expect(due(rows, '2020-01-01')).toBe(1);
  });
  it('is checked after 20 trading days from the next close, after fees', () => {
    const rows = line('2026-12-24', 60);
    const i = 30;
    const both = () => [signal({ at: rows[i]![0] }), signal({ at: rows[i]![0], kind: 'sell' })];
    const early = both();
    expect(finish(early, () => rows.slice(0, i + 21))).toBe(false);
    const x = both();
    expect(finish(x, () => rows.slice(0, i + 22))).toBe(true);
    const [a, b] = [rows[i + 1]![1], rows[i + 21]![1]];
    const usual = Array.from({ length: i + 2 }, (_, k) => 2000 / (100 + k)).reduce((p, q) => p + q, 0) / (i + 2);
    expect(x[0]!.end!.d).toBe(rows[i + 21]![0]);
    expect(x[0]!.end!.net).toBeCloseTo(((b * 0.995) / (a * 1.005) - 1) * 100, 3);
    expect(x[0]!.end!.hold).toBeCloseTo(usual, 3);
    expect(x[1]!.end!.net).toBeCloseTo((0.995 / 1.005 - 1) * 100, 3);
    expect(x[1]!.end!.hold).toBeCloseTo((b / a - 1) * 100, 3);
    expect(finish(x, () => rows)).toBe(false);
  });
  it('several signals of a share within 20 trading days count once, Hold never blocks', () => {
    const rows = line('2026-12-24', 60);
    const day = (i: number) => rows[i]![0];
    const saved = [signal({ at: day(10) })];
    expect(counted(saved, 'XAAA', day(29), rows)).toBe(true);
    expect(counted(saved, 'XAAA', day(30), rows)).toBe(false);
    expect(counted(saved, 'XBBB', day(11), rows)).toBe(false);
    expect(counted([signal({ at: day(10), kind: 'hold' })], 'XAAA', day(11), rows)).toBe(false);
    const end = { d: day(40), net: 2, hold: 1 };
    const all = [signal({ end }), signal({ end, again: true }), signal({ end: { ...end, net: 0 } }), signal()];
    expect(tally(all, 'buy', () => false)).toEqual({ n: 2, better: 1, net: 1, hold: 1 });
    expect(tally(all, 'buy', () => true).n).toBe(0);
  });
  it('the review: the later of the day and of 20 checks from 5 companies', () => {
    const end = { d: '', net: 1, hold: 0 };
    const many = (n: number, from: number) => Array.from({ length: n }, (_, i) => signal({ t: 'X' + (i % from), end }));
    const no = () => false;
    expect(review(many(20, 5), REVIEW.day, no)).toEqual({ n: 20, from: 5, due: true });
    expect(review(many(20, 5), '2027-06-29', no).due).toBe(false);
    expect(review(many(19, 5), '2027-12-01', no).due).toBe(false);
    expect(review(many(30, 4), '2027-12-01', no).due).toBe(false);
  });
});

describe('the program', () => {
  const NOTE = { d: '2026-10-01', why: '', sell: 'PRIVATE-REASON <b>x</b>' };
  const open = () => {
    const w = world(['XAAA', 'XBBB'], '2026-12-27T15:00:00Z');
    const load = (last: string, n: number, some = ['XAAA', 'XBBB', 'EGX30']) => {
      for (const t of some)
        w.store.savePrices(t, { loaded: '', rows: line(last, n).map(([d, v]): Row => [d, v, v, v, v, 1]) });
    };
    load('2026-12-27', 100);
    w.store.changeSettings(
      {
        diary: { XAAA: [NOTE] },
        trades: { XAAA: { buy: [{ d: '2026-01-07', n: 10, p: 20 }], div: [] } },
        reserve: { cash: 654321, spend: 10, months: 6, sector: 40 },
      },
      '2026-12-27',
    );
    const item = (t: string) => ({ ...{ t, kind: 'share', dir: 'unclear', until: 0, sure: 'low', n: 0 } }) as SavedItem;
    const event = (d: string) =>
      w.store.changeWhatIf((f) => f.saved.push({ e: 'oilUp', d, at: d, list: [item('XAAA'), item('XBBB')] }));
    const all = () => compose(w.store, w.api, w.clock.now);
    const check = () => checkSignals(w.store, () => all().data.STOCKS);
    return { w, load, event, all, check, page: () => signalsPage(w.store, all().data, w.clock.now) };
  };
  it('saves once, with day and price, and a later check changes nothing else', () => {
    const { w, event, check, load } = open();
    check();
    expect(w.store.signals().saved).toEqual([]);
    event('2026-12-22');
    check();
    check();
    const { saved } = w.store.signals();
    expect(saved.map((x) => [x.t, x.at, x.p, x.kind, x.fee])).toEqual([
      ['XAAA', '2026-12-27', 199, 'hold', 0.5],
      ['XBBB', '2026-12-27', 199, 'hold', 0.5],
    ]);
    load('2027-02-25', 140);
    check();
    expect(w.store.signals().saved).toEqual(saved);
    expect(w.calls).toEqual([]);
  });
  it('waits for the newest price of a share, and for the third day', () => {
    const { w, event, check, load } = open();
    event('2026-12-24');
    check();
    expect(w.store.signals().saved).toEqual([]);
    load('2026-12-29', 102, ['XBBB', 'EGX30']);
    check();
    expect(w.store.signals().saved.map((x) => x.t)).toEqual(['XBBB']);
  });
  it('an event that was taken back does not count, but its signals stay in sight', () => {
    const { w, event, check, page } = open();
    event('2026-12-22');
    check();
    expect(page().cards[0]!.saved).toBeDefined();
    w.store.changeWhatIf((f) => (f.saved[0]!.back = '2026-12-27'));
    expect(page().cards[0]!.saved).toBeUndefined();
    expect(page().saved.every((x) => x.back)).toBe(true);
  });
  it('takes the amount and the answer about the own reason, and nothing else', () => {
    const { w, page } = open();
    const act = (x: unknown) => actSignals(w.store, w.clock.now, x);
    expect(act({ amount: '-5' })).toContain('above 0');
    expect(act({ amount: 'x' })).toContain('above 0');
    expect(act({ amount: '5000' })).toBe('Saved.');
    expect(page().amount).toBe(5000);
    expect(act({ amount: '' })).toBe('Saved.');
    expect(page().amount).toBeUndefined();
    for (const x of [{}, { happened: 'XBBB' }, { happened: 'XZZZ' }, { happened: '__proto__' }, { saved: [] }])
      expect(act(x)).toBe('Not saved.');
    expect(act({ happened: 'XAAA' })).toBe('Saved.');
    expect(page().cards[0]!.reason.happened).toBe(true);
    expect(act({ undo: 'XAAA' })).toBe('Saved.');
    expect(page().cards[0]!.reason.happened).toBe(false);
  });
  it('the page calls every signal a test, shows each condition, and says what is missing', () => {
    const { w, event, check, all, page } = open();
    event('2026-12-22');
    check();
    writeFileSync(join(w.dir, 'local', 'signals-past.json'), JSON.stringify({ lines: ['Invented <i>result</i>.'] }));
    const data = all().data;
    const state = createState(data, { saved: w.store.settings()!, save: () => {}, saveWatch: () => {} });
    const text = signals(page(), { data, state }).text;
    const plain = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(plain).toContain('Signals from my own fixed rules. They can be wrong and are no advice.');
    expect(plain.indexOf('The test with past prices')).toBeLessThan(plain.indexOf('My companies'));
    expect(text).toContain('Invented &#60;i&#62;result');
    expect(text).toContain('PRIVATE-REASON &#60;b&#62;x');
    for (const [, before] of text.matchAll(/data-test-signal="\w+">([\s\S]{0,200})/g))
      expect(before).toContain('Test, not proven');
    expect(text.match(/data-condition=/g)).toHaveLength(20);
    expect(plain).toContain('The amount is missing');
    expect(plain).toContain('30 June 2027');
    expect(plain).toContain('Gold: always “Hold”. Oil: no signal.');
    expect(plain).not.toMatch(/NaN|undefined|\[object/);
  });
});

describe('only on the owner’s Mac', () => {
  it('not for the iPhone, not in the normal page data', () => {
    const w = world(['XAAA'], '2026-12-27T15:00:00Z');
    w.store.changeSignals((f) => {
      f.amount = 765432;
      f.saved.push(signal({ text: 'PRIVATE-SIGNAL' } as never));
    });
    const page = compose(w.store, w.api, w.clock.now);
    for (const x of [
      page,
      forPhone(page),
      forPhone({ ...page, signals: signalsPage(w.store, page.data, w.clock.now) }),
    ])
      expect(JSON.stringify(x)).not.toMatch(/765432|PRIVATE-SIGNAL|"signals"/);
  });
  it('the copy for Windows calculates, saves and sends nothing', () => {
    const w = world(['XAAA']);
    Object.defineProperty(w.store, 'pack', { value: true });
    w.store.changeWhatIf((f) => f.saved.push({ e: 'oilUp', d: '2026-12-22', at: '2026-12-22', list: [] }));
    checkSignals(w.store, () => {
      throw new Error('nothing may be calculated');
    });
    expect(w.store.signals().saved).toEqual([]);
    const server = readFileSync('local/server.ts', 'utf8');
    expect(server.match(/signalsPage\(/g)).toHaveLength(1);
    expect(server).toContain("['/api/share', '/api/signals']");
  });
  it('notices, shared figures and the demo know nothing about it', () => {
    for (const f of ['notices.ts', 'share.ts', 'iphone.ts', 'compose.ts'].filter((x) =>
      readdirSync('local').includes(x),
    ))
      expect(readFileSync(`local/${f}`, 'utf8').replace(/signals: _\w+/g, ''), f).not.toMatch(
        /signals(Page|Past)?\(|signals\.ts|signals\.json/,
      );
    for (const f of ['page.ts', 'demo.ts', 'views/what-if.ts', 'handbook/both.ts', 'handbook/demo.ts'])
      if (existsSync(`src/${f}`))
        expect(readFileSync(`src/${f}`, 'utf8'), f).not.toMatch(/calc\/signals|views\/signals|Test signals/);
  });
});
