import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import demo from '../../demo/data.json';
import { compose, forPhone } from '../../local/compose.ts';
import { addNote, notes, reminder, removeNote, type Diary } from '../../src/calc/diary.ts';
import type { Data, Stock } from '../../src/data/types.ts';
import { ASSUMPTIONS } from '../../src/settings.ts';
import { createState, type Settings } from '../../src/state.ts';
import { diary, diaryBox, hasDiary } from '../../src/views/diary.ts';
import { world } from '../local/world.ts';

const TODAY = '2026-12-27';
const note = (d: string, why = 'It grows.', sell = 'It shrinks.') => ({ d, why, sell });
beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});

describe('notes', () => {
  it('a change is a new note, the older ones stay', () => {
    const d: Diary = {};
    expect(addNote(d, 'XAAA', note('2026-01-07'), TODAY)).toBe('');
    expect(addNote(d, 'XAAA', note('2026-01-07', ' It grows fast. '), TODAY)).toBe('');
    expect(addNote(d, 'XAAA', note('2025-12-01', 'First thought.'), TODAY)).toBe('');
    expect(notes(d, 'XAAA').map((x) => x.why)).toEqual(['It grows fast.', 'It grows.', 'First thought.']);
    expect(d.XAAA![0]).toEqual(note('2026-01-07'));
    removeNote(d, 'XAAA', 1);
    expect(notes(d, 'XAAA').map((x) => x.why)).toEqual(['It grows.', 'First thought.']);
    removeNote(d, 'XAAA', 0);
    removeNote(d, 'XAAA', 0);
    expect(d).toEqual({});
  });
  it('says what is wrong and saves nothing', () => {
    const d: Diary = { XAAA: [note('2026-01-07')] };
    const wrong = (t: string, x: ReturnType<typeof note>) => addNote(d, t, x, TODAY);
    expect(wrong('', note('2026-01-07'))).toContain('company');
    expect(wrong('XAAA', note('2026-12-28'))).toContain('future');
    expect(wrong('XAAA', note('2026-02-30'))).toContain('date');
    expect(wrong('XAAA', note('2026-01-07', ' ', ''))).toContain('at least one');
    expect(wrong('XAAA', note('2026-01-07', 'x'.repeat(1001)))).toContain('1000');
    expect(wrong('XAAA', note('2026-02-01'))).toContain('same text');
    expect(d.XAAA).toHaveLength(1);
  });
  it('a damaged entry does not stop the page', () => {
    expect(notes({ XAAA: [null, 5, note('2026-01-07')] } as never, 'XAAA')).toHaveLength(1);
    expect(notes({ XAAA: 'x' } as never, 'XAAA')).toEqual([]);
  });
});

describe('when the own reason appears again', () => {
  const stock = (more: Partial<Stock>) =>
    ({
      ...structuredClone((demo.STOCKS as unknown as Record<string, Stock>).XSNK!),
      result: undefined,
      ...more,
    }) as Stock;
  const result = (now: number, before: number) => ({ now, before, period: 'Year 2025' });
  const see = (more: Partial<Stock>) => reminder('XAAA', stock(more), ASSUMPTIONS);
  it('price at or below the lower limit', () => {
    expect(see({ p: 1, result: result(5, 4) })).toEqual({
      why: ['The price is at or below my lower limit.'],
      gaps: [],
    });
    expect(see({ p: 500, result: result(5, 4) })).toEqual({ why: [], gaps: [] });
  });
  it('profit lower than one year before, or a loss', () => {
    expect(see({ p: 500, result: result(4, 5) }).why).toEqual([
      'The profit is lower than one year before (Year 2025).',
    ]);
    expect(see({ p: 500, result: result(5, 5) }).why).toEqual([]);
    // A smaller loss is still a loss
    expect(see({ p: 500, result: result(-1, -5) }).why).toEqual(['The company made a loss (Year 2025).']);
  });
  it('stays silent without figures and says what is missing', () => {
    expect(reminder('XAAA', undefined, ASSUMPTIONS)).toEqual({ why: [], gaps: ['no price is loaded yet'] });
    const x = see({ missing: 'No figures.' });
    expect(x.why).toEqual([]);
    expect(x.gaps).toHaveLength(2);
    expect(see({ p: 1, b: undefined, eps: undefined, fcf: undefined, wait: 'x' }).why).toEqual([]);
  });
  it('a report in dollars still shows a falling profit', () => {
    const x = see({ missing: 'In dollars.', inside: { cur: 'US dollars', result: result(4, 5) } });
    expect(x.why[0]).toContain('in US dollars');
  });
});

describe('where the diary is', () => {
  const SECRET = { XAAA: [note('2026-01-07', 'PRIVATE-WHY <b>', 'PRIVATE-SELL')] };
  const open = () => {
    const w = world(['XAAA']);
    w.store.changeSettings({ diary: SECRET } as Partial<Settings>, TODAY);
    return { w, page: compose(w.store, w.api, w.clock.now) };
  };
  const draw = (data: Data, saved: Partial<Settings>) => ({
    data,
    state: createState(data, { saved, save: () => {}, saveWatch: () => {} }),
  });
  it('on the Mac: page and box, with every sign as text', () => {
    const { page } = open();
    const c = draw(page.data, page.settings!);
    expect(hasDiary(c)).toBe(true);
    const text = diary(c).text;
    expect(text).toContain('PRIVATE-WHY &#60;b&#62;');
    expect(text).toContain('They are not on the iPhone');
    const s = { ...page.data.STOCKS.XAAA!, missing: undefined, result: { now: 1, before: 2, period: 'Year 2025' } };
    const box = String((diaryBox(c, 'XAAA', s) as { text: string }).text);
    expect(box).toContain('Read my own reason again');
    expect(box).toContain('PRIVATE-SELL');
    expect(box).toContain('no advice to buy or sell');
    expect(diaryBox(c, 'XBBB', s)).toBe('');
  });
  it('never on the iPhone, in the copy for another person, or in a notice', () => {
    const { page } = open();
    const phone = forPhone(page);
    expect(JSON.stringify(phone)).not.toMatch(/PRIVATE|diary/i);
    expect(hasDiary(draw(phone.data, phone.settings!))).toBe(false);
    expect(diaryBox(draw(phone.data, { diary: SECRET }), 'XAAA', page.data.STOCKS.XAAA!)).toBe('');
    const windows = structuredClone(page.data);
    delete windows.OWN;
    expect(hasDiary(draw(windows, {}))).toBe(false);
    expect(JSON.stringify(page.notices)).not.toMatch(/PRIVATE/);
    // Notices are made without any look at the diary
    expect(readFileSync('local/notices.ts', 'utf8')).not.toMatch(/diary/i);
  });
  it('is in the backup', () => {
    const { w } = open();
    const file = w.store.backupFiles().get('local/settings.json')!;
    expect(String(file)).toContain('PRIVATE-WHY');
  });
  it('the demo has invented notes, and one of them appears again', () => {
    const data = structuredClone(demo) as unknown as Data;
    const c = { data, state: createState(data) };
    expect(notes(c.state.diary, 'XSNK')).toHaveLength(2);
    expect(diary(c).text).toContain('Older notes: 1');
    expect((diaryBox(c, 'XSNK', data.STOCKS.XSNK!) as { text: string }).text).toContain('Read my own reason again');
    expect((diaryBox(c, 'XBNK', data.STOCKS.XBNK!) as { text: string }).text).toContain('My reason for buying');
  });
});
