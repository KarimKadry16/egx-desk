// The economic cycle: rule, loader, entered figures and page. All figures here are invented.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join as path } from 'node:path';
import { describe, expect, it } from 'vitest';
import demo from '../../demo/data.json';
import { compose, forPhone } from '../../local/compose';
import { Cycle, cyclePage, growthOf, readOutput } from '../../local/cycle';
import {
  addQuarters,
  assess,
  check,
  EGYPT,
  join,
  median,
  prices,
  quarterEnd,
  steps,
  type CycleInput,
  type Growth,
} from '../../src/calc/cycle';
import type { Data } from '../../src/data/types';
import { createState } from '../../src/state';
import { CHECKLIST, cycle, cycleBox, QUESTIONS } from '../../src/views/cycle';
import { world } from '../local/world';

/** Quarters one after another, the last one is Q3 2026 */
const from = (list: (number | undefined)[]): Growth =>
  Object.fromEntries(
    list.flatMap((v, i) => (v === undefined ? [] : [[addQuarters('2026-Q3', i - list.length + 1), v]])),
  );
const flat = (v: number, n = 8) => Array<number>(n).fill(v);
const last = (list: (number | undefined)[]) => steps(from(list), EGYPT).at(-1)!;

describe('the phase', () => {
  it('compares now with before and with the usual level', () => {
    expect(last([...flat(3), 4, 4, 5, 5]).phase).toBe('Upswing');
    expect(last([...flat(3), 6, 6, 5, 5]).phase).toBe('Slowdown');
    expect(last([...flat(5), 2, 2, 3, 3]).phase).toBe('Recovery');
    expect(last([...flat(5), 4, 4, 3, 3]).phase).toBe('Downturn');
  });
  it('takes the median as the usual level, so one extreme quarter does not move it', () => {
    expect(median([1, 9, 2])).toBe(2);
    expect(median([1, 2, 3, 10])).toBe(2.5);
    expect(last([10, ...flat(3), 4, 4, 5, 5]).usual).toBe(3);
  });
  it('uses at most 20 and at least 8 earlier quarters', () => {
    expect(last([...flat(9, 30), ...flat(3, 18), 4, 4, 5, 5]).usual).toBe(3);
    expect(last([...flat(3, 5), 4, 4, 5, 5])).toMatchObject({ why: expect.stringContaining('Fewer than 8') });
    expect(last([...flat(3, 6), 4, 4, 5, 5]).phase).toBe('Upswing');
  });
  it('keeps the phase of the quarter before if growth hardly changed, with low certainty', () => {
    const x = last([...flat(3), 4, 4, 5, 5, 4]); // 5 and 4 against 4 and 5
    expect(x).toMatchObject({ phase: 'Upswing', kept: true, near: true });
    // Exactly 0.1 is a change, also for a computer that calculates 0.09999
    expect(last([...flat(3), 4, 4, 5, 5, 4.2])).not.toHaveProperty('kept');
    expect(last(flat(3, 12))).toMatchObject({ why: expect.stringContaining('no phase before') });
  });
  it('is unclear close to both limits, with a missing quarter, and without figures', () => {
    expect(last([...flat(3), 3, 3, 3.2, 3.2])).not.toHaveProperty('phase');
    const gap = last([...flat(3), 4, undefined, 5, 5]);
    expect(gap.phase).toBeUndefined();
    expect(gap.why).toContain('missing');
    expect(steps({}, EGYPT)).toEqual([]);
  });
  it('calls it a recession after two quarters below the year before', () => {
    expect(last([...flat(3), 1, 0.5, -0.2, -0.1])).toMatchObject({ phase: 'Downturn', recession: true });
    expect(last([...flat(3), 1, 0.5, 0.2, -0.1])).not.toHaveProperty('recession');
    expect(last([...flat(3), 1, 0.5, 0, 0])).not.toHaveProperty('recession');
  });
  it('knows the calendar', () => {
    expect([quarterEnd('2026-Q1'), quarterEnd('2024-Q4')]).toEqual(['2026-03-31', '2024-12-31']);
    expect([addQuarters('2026-Q4', 1), addQuarters('2026-Q1', -5)]).toEqual(['2027-Q1', '2024-Q4']);
  });
});

/** A price index with this inflation in the last year and this one in the year before */
function index(now: number, old: number) {
  const out: Record<string, number> = {};
  for (let i = 0; i < 25; i++) {
    const m = new Date(Date.UTC(2024, 10 + i)).toISOString().slice(0, 7);
    out[m] = i < 12 ? 100 : i < 24 ? 100 + old : (100 + old) * (1 + now / 100);
  }
  return out;
}
const TODAY = '2026-12-20';
describe('price pressure', () => {
  const p = (now: number, old: number) => prices(index(now, old), EGYPT, TODAY).pressure;
  it('needs only one of the two limits', () => {
    expect([p(5, 5), p(9.9, 9), p(10, 10), p(5, 2), p(5, 2.1)]).toEqual([
      'normal',
      'normal',
      'raised',
      'raised',
      'normal',
    ]);
    expect([p(19.9, 19), p(20, 25), p(10, 2), p(10, 2.1)]).toEqual(['raised', 'high', 'high', 'raised']);
  });
  it('takes a newer entered figure, never an older one or one of the future', () => {
    const x = index(12, 11);
    expect(prices(x, EGYPT, '2027-01-20', { rate: 21, month: '2026-12' })).toMatchObject({
      level: 21,
      pressure: 'high',
    });
    expect(prices(x, EGYPT, TODAY, { rate: 21, month: '2026-10' }).level).toBeCloseTo(12);
    expect(prices(x, EGYPT, TODAY, { rate: 21, month: '2027-01' }).level).toBeCloseTo(12);
  });
  it('is unclear without figures and with old ones', () => {
    expect(prices({}, EGYPT, TODAY)).toMatchObject({ why: expect.any(String) });
    expect(prices(index(12, 11), EGYPT, '2027-04-20').pressure).toBeUndefined();
    expect(prices(index(12, 11), EGYPT, '2027-03-20').pressure).toBe('raised');
  });
});

const input = (more: Partial<CycleInput> = {}): CycleInput => ({
  ...{ growth: from([...flat(3), 4, 4, 5, 5]), index: index(5, 5), today: TODAY },
  rates: [
    { d: '2025-10-01', v: 10 },
    { d: '2026-12-10', v: 11, by: 1 },
  ],
  jobs: { '2025-Q3': 7, '2026-Q3': 6.5 },
  ...more,
});
const sure = (more: Partial<CycleInput> = {}) => assess(input(more), EGYPT).certainty;
describe('certainty', () => {
  it('is high if nothing speaks against it, medium with one, low with two', () => {
    expect(sure()).toBe('high');
    const jobs = { '2025-Q3': 7, '2026-Q3': 7.5 };
    const rates = [
      { d: '2025-10-01', v: 10 },
      { d: '2026-12-10', v: 15.5 },
    ];
    expect([sure({ jobs }), sure({ rates }), sure({ jobs, rates })]).toEqual(['medium', 'medium', 'low']);
    // Less unemployment speaks against a downturn, a higher interest rate does not
    const growth = from([...flat(5), 4, 4, 3, 3]);
    expect([sure({ growth, rates }), sure({ growth, jobs })]).toEqual(['medium', 'high']);
  });
  it('is low with high price pressure, near a limit, after a tie and with missing figures', () => {
    expect(sure({ index: index(20, 19) })).toBe('low');
    expect(sure({ growth: from([...flat(3), 4, 4, 4.2, 4.2]) })).toBe('low');
    expect(sure({ growth: from([...flat(3), 4, 4, 5, 5, 4]) })).toBe('low');
    expect(sure({ jobs: {} })).toBe('low');
    expect(sure({ jobs: { '2023-Q3': 7, '2024-Q3': 6 } })).toBe('low');
    expect(sure({ rates: [{ d: '2026-12-10', v: 11 }] })).toBe('low');
    expect(sure({ index: {} })).toBe('low');
  });
  it('an old quarter says nothing about today', () => {
    expect(assess(input({ today: '2027-04-30' }), EGYPT).phase).toBe('Upswing');
    const old = assess(input({ today: '2027-05-01' }), EGYPT);
    expect(old).toMatchObject({ certainty: 'low', why: expect.stringContaining('more than 7 months ago') });
    expect(old.phase).toBeUndefined();
  });
});

describe('reminders', () => {
  const todo = (more: Partial<CycleInput>) => assess(input(more), EGYPT).todo.join('\n');
  it('a quarter that is missing for more than 100 days after its end', () => {
    const rates = [{ d: '2027-04-01', v: 11 }];
    expect(todo({ today: '2027-04-10', rates })).toBe('');
    expect(todo({ today: '2027-04-11', rates })).toContain('Growth of Oct to Dec 2026 is missing');
    expect(todo({ growth: from([...flat(3), 4, undefined, 5, 5]) })).toContain('Growth of Jan to Mar 2026 is missing');
  });
  it('an interest rate that is older than 60 days or missing', () => {
    expect(todo({ today: '2027-02-08' })).toBe('');
    expect(todo({ today: '2027-02-09' })).toContain('more than 60 days old');
    expect(todo({ rates: [] })).toContain('not entered yet');
  });
});

describe('two sources of growth', () => {
  it('are joined only if they fit together', () => {
    const first = { '2024-Q3': 3.53, '2024-Q4': 4.3 };
    const fits = join(first, { '2024-Q4': 4.6, '2025-Q1': 4 }, EGYPT);
    expect(fits).toMatchObject({ fits: true, compared: 1, growth: { ...first, '2025-Q1': 4 } });
    const no = join(first, { '2024-Q3': 3.5, '2024-Q4': 4.7, '2025-Q1': 4 }, EGYPT);
    expect(no).toMatchObject({ fits: false, compared: 2, growth: first, most: { q: '2024-Q4' } });
    expect(no.growth['2025-Q1']).toBeUndefined();
    expect(join({}, { '2025-Q1': 4 }, EGYPT).growth).toEqual({ '2025-Q1': 4 });
  });
});

describe('the past', () => {
  it('a saved result is compared only after two more quarters', () => {
    const all = steps(from([...flat(3), 4, 4, 5, 5]), EGYPT);
    const saved = { at: '', version: 1, phase: 'Upswing', certainty: 'low', pressure: 'normal' } as const;
    expect(check({ ...saved, q: '2026-Q1' }, all)).toBe(all.at(-3)!.phase ?? 'unclear');
    expect(check({ ...saved, q: '2026-Q2' }, all)).toBeUndefined();
    expect(check({ ...saved, q: '2010-Q1' }, all)).toBeUndefined();
  });
});

/** An invented answer: output grows by 1% each quarter */
function answer(first = 2019, count = 28, change: (i: number, v: number) => number = (_, v) => v, head = 'B1GQ') {
  const list = Array.from({ length: count }, (_, i) => {
    const q = addQuarters(`${first}-Q1`, i);
    return `<Obs TIME_PERIOD="${q}" OBS_VALUE="${change(i, 1000 * 1.01 ** i)}" SCALE="6"/>`;
  });
  return `<message:DataSet><Series COUNTRY="EGY" INDICATOR="${head}" PRICE_TYPE="Q" S_ADJUSTMENT="NSA" TYPE_OF_TRANSFORMATION="XDC" FREQUENCY="Q">${list.join('')}</Series></message:DataSet>`;
}
describe('loading', () => {
  const YEAR = (1.01 ** 4 - 1) * 100;
  it('reads the output and leaves out a break in the series', () => {
    const growth = growthOf(
      readOutput(
        answer(2019, 28, (i, v) => (i === 0 ? v / 2 : v)),
        TODAY,
      ),
    );
    expect(growth['2020-Q1']).toBeUndefined();
    expect(growth['2020-Q2']).toBeCloseTo(YEAR);
    expect(Object.keys(growth)).toHaveLength(23);
  });
  it('refuses an answer that has changed, is too short or knows the future', () => {
    const bad = [
      answer(2019, 28, undefined, 'B11'),
      answer() + answer(),
      answer(2019, 8),
      answer(2019, 40),
      '',
      '<html>',
    ];
    for (const text of bad) expect(() => readOutput(text, TODAY)).toThrow();
  });
  function setup(text = answer()) {
    const w = world(['XAAA'], '2026-12-20T10:00:00Z');
    const asked: string[] = [];
    const source = { text, status: 200 };
    const c = new Cycle(
      w.store,
      () => w.clock.now,
      async (url, init) => {
        asked.push(url + JSON.stringify(init));
        return new Response(source.text, { status: source.status });
      },
    );
    return { w, asked, source, c };
  }
  it('asks once a week, tells the source nothing and costs no price request', async () => {
    const { w, asked, c } = setup();
    await c.tick();
    await c.tick();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain('https://api.imf.org/');
    expect(asked[0]).not.toContain('XAAA');
    w.clock.now = new Date(+w.clock.now + 6.9 * 864e5);
    await c.tick();
    expect(asked).toHaveLength(1);
    w.clock.now = new Date(+w.clock.now + 0.2 * 864e5);
    await c.tick();
    expect(asked).toHaveLength(2);
    expect(w.calls).toEqual([]);
  });
  it('keeps the old figures if the source fails', async () => {
    const { w, source, c } = setup();
    await c.load();
    const { output } = w.store.cycle();
    for (const [status, text] of [
      [500, ''],
      [200, answer(2020, 24)], // quarters have disappeared
    ] as const) {
      Object.assign(source, { status, text });
      await c.load();
      expect(w.store.cycle().output).toEqual(output);
      expect(w.store.cycle().error).toBeTruthy();
    }
  });
  it('saves a result only when it changes, and never changes an old one', async () => {
    const { w, c } = setup();
    await c.tick();
    await c.tick();
    const [first, ...more] = w.store.cycle().saved;
    expect(more).toEqual([]);
    expect(first).toMatchObject({ at: '2026-12-20', version: EGYPT.version, q: '2025-Q4' });
    expect(c.act({ kind: 'growth', q: '2026-Q1', v: 9, source: 'Invented' })).toBe('Saved.');
    c.save();
    expect(w.store.cycle().saved).toHaveLength(2);
    expect(w.store.cycle().saved[0]).toEqual(first);
  });
});

describe('entered figures', () => {
  const setup = () => {
    const w = world([], '2026-12-20T10:00:00Z');
    return {
      w,
      c: new Cycle(
        w.store,
        () => w.clock.now,
        async () => new Response('', { status: 500 }),
      ),
    };
  };
  const source = 'Invented source';
  it('are saved with their source, replaced and removed', () => {
    const { w, c } = setup();
    expect(c.act({ kind: 'growth', q: '2026-Q3', v: 4, source, url: 'https://example.com/a' })).toBe('Saved.');
    expect(c.act({ kind: 'growth', q: '2026-Q3', v: 4.1, source })).toBe('Saved.');
    expect(c.act({ kind: 'jobs', q: '2026-Q3', v: 6, source })).toBe('Saved.');
    expect(c.act({ kind: 'rate', d: '2026-12-10', v: 9, by: 0, source })).toBe('Saved.');
    expect(c.act({ kind: 'rate', d: '2026-10-10', v: 9, by: 1, source })).toBe('Saved.');
    const f = w.store.cycle();
    expect(f.growth).toEqual({ '2026-Q3': { v: 4.1, source } });
    expect(f.rates.map((x) => x.d)).toEqual(['2026-10-10', '2026-12-10']);
    expect(c.act({ remove: { kind: 'rate', id: '2026-10-10' } })).toBe('Removed.');
    expect(c.act({ remove: { kind: 'growth', id: '2026-Q3' } })).toBe('Removed.');
    expect(w.store.cycle()).toMatchObject({ growth: {}, rates: [{ d: '2026-12-10' }] });
  });
  it.each([
    [{ kind: 'growth', q: '2026-Q4', v: 4, source }, 'not ended'],
    [{ kind: 'growth', q: '__proto__', v: 4, source }, 'not ended'],
    [{ kind: 'growth', q: '2026-Q3', v: 400, source }, 'cannot be right'],
    [{ kind: 'growth', q: '2026-Q3', v: null, source }, 'cannot be right'],
    [{ kind: 'growth', q: '2026-Q3', v: 4, source: ' ' }, 'enter the source'],
    [{ kind: 'growth', q: '2026-Q3', v: 4, source, url: 'javascript:alert(1)' }, 'https://'],
    [{ kind: 'rate', d: '2026-12-21', v: 9, source }, 'in the future'],
    [{ kind: 'rate', d: '2026-02-30', v: 9, source }, 'not complete'],
    [{ kind: 'rate', d: '2026-12-10', v: 9, by: 50, source }, 'cannot be right'],
    [{ kind: 'x', source }, 'Not saved.'],
    [{ remove: { kind: 'saved', id: '0' } }, 'Not saved.'],
    [{ confirm: '[]' }, 'Not saved.'],
    [null, 'enter the source'],
  ])('refuses %j', (body, reason) => {
    const { w, c } = setup();
    expect(c.act(body)).toContain(reason);
    expect(existsSync(path(w.dir, 'local', 'cycle.json'))).toBe(false);
  });
  it('prepared figures count only after the click, for exactly what was shown, and are offered once', () => {
    const { w, c } = setup();
    const page = () => cyclePage(w.store, w.clock.now);
    const file = path(w.dir, 'local', 'cycle-proposed.json');
    const write = (v: number) =>
      writeFileSync(
        file,
        JSON.stringify({
          growth: [
            { q: '2026-Q2', v, source },
            { q: '2027-Q2', v, source },
          ],
          rate: [{ d: '2026-12-10', v: 9, by: 0, source }],
        }),
      );
    expect(page().proposed).toBeUndefined();
    write(4);
    const seen = page().proposed!;
    // The quarter of the future is left out
    expect(seen.list.map((x) => x.text)).toEqual([
      'Growth, Apr to Jun 2026: 4%',
      'Deposit rate, decided on 10 Dec 2026: 9%, unchanged',
    ]);
    expect(page().input.growth).toEqual({});
    write(5);
    expect(c.act({ confirm: seen.seal })).toBe('Not saved.');
    expect(c.act({ confirm: page().proposed!.seal })).toBe('Saved.');
    expect(page().input.growth).toEqual({ '2026-Q2': 5 });
    expect(page().proposed).toBeUndefined();
    c.act({ remove: { kind: 'growth', id: '2026-Q2' } });
    expect(page().proposed).toBeUndefined();
    c.act({ kind: 'growth', q: '2026-Q2', v: 5, source });
    // A longer list later shows only what is new
    writeFileSync(
      file,
      JSON.stringify({ growth: [{ q: '2026-Q2', v: 5, source }], jobs: [{ q: '2025-Q3', v: 7, source }] }),
    );
    expect(page().proposed!.list.map((x) => x.text)).toEqual(['Unemployment, Jul to Sep 2025: 7%']);
  });
});

const demoData = () => structuredClone(demo) as unknown as Data;
const show = (data: Data, phase = '') => {
  const state = createState(data);
  state.phase = phase;
  return cycle({ data, state }).text;
};
const words = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
describe('the page', () => {
  it('the demo is clearly invented and has nothing to enter', () => {
    const text = show(demoData());
    expect(text).toContain('data-invented');
    expect(words(text)).toContain('Invented country, invented figures.');
    expect(text).not.toMatch(/<form|<input|data-cycle-/);
    expect(words(cycleBox({ data: demoData(), state: createState(demoData()) }).text)).toContain('invented country');
  });
  it('has three to five questions for every phase, and never says buy or sell', () => {
    for (const [phase, list] of Object.entries(CHECKLIST)) {
      expect(list.length).toBeGreaterThanOrEqual(3);
      expect(list.length).toBeLessThanOrEqual(5);
      const text = show(demoData(), phase);
      for (const q of list) expect(text).toContain(QUESTIONS[q][0]);
      expect(text.match(/data-question/g)).toHaveLength(list.length);
    }
    expect(JSON.stringify(QUESTIONS)).not.toMatch(/\bbuy\b/i);
    expect(QUESTIONS.cheap[0]).toContain('at or below my lower limit');
    expect(QUESTIONS.dear[0]).toContain('at or above my upper limit');
  });
  it('shows an empty, an unclear and a shrinking economy without broken numbers', () => {
    const shapes = [
      {},
      from([3, 3]),
      from([...flat(3), 1, 0, -2, -3]),
      from([...flat(3), 4, undefined, 5, 5]),
      from(flat(0, 12)),
    ];
    for (const growth of shapes) {
      const data = demoData();
      data.cycle.input.growth = growth;
      for (const phase of ['', 'Recession']) expect(show(data, phase)).not.toMatch(/NaN|undefined|Infinity|\[object/);
    }
    const data = demoData();
    data.cycle.input.growth = shapes[2]!;
    expect(show(data)).toContain('Downturn, recession');
    data.cycle.input.growth = {};
    expect(words(show(data))).toContain('Today: Unclear.');
  });
  it('says when two sources do not fit, and escapes entered text', () => {
    const { store, clock } = world([], '2026-12-20T10:00:00Z');
    const c = new Cycle(
      store,
      () => clock.now,
      async () => new Response(answer(2019, 24)),
    );
    return c.load().then(() => {
      for (const [q, v] of [['2024-Q4', 8] as const, ['2026-Q3', 5] as const])
        c.act({ kind: 'growth', q, v, source: '<img src=x>' });
      const data = { ...demoData(), cycle: cyclePage(store, clock.now) };
      const text = show(data);
      expect(text).toContain('data-cycle-differ');
      expect(data.cycle.input.growth['2026-Q3']).toBeUndefined();
      expect(text).not.toContain('<img');
    });
  });
});

describe('where it appears', () => {
  it('the iPhone gets the page, and the result contains nothing about own shares', () => {
    const w = world(['XAAA'], '2026-12-20T10:00:00Z');
    w.store.changeSettings(
      { trades: { XAAA: { buy: [{ d: '2026-01-07', n: 777, p: 12.5 }], div: [] } } },
      '2026-12-20',
    );
    const page = forPhone(compose(w.store, w.api, w.clock.now, { old: '' } as never));
    expect(page.data.cycle.place).toBe('Egypt');
    expect(JSON.stringify(page.data.cycle)).not.toMatch(/XAAA|777/);
  });
  it('the public repository contains no entered figures', () => {
    const demoText = readFileSync('demo/data.json', 'utf8');
    expect(demoText).not.toContain('Egypt","rules');
    expect((demo as unknown as Data).cycle.typed).toEqual({ growth: {}, jobs: {}, rates: [] });
  });
});
