import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import demo from '../../demo/data.json';
import { compose, forPhone } from '../../local/compose.ts';
import { readRisk, Risk } from '../../local/risk.ts';
import { actWhatIf, checkWhatIf, whatIfPage } from '../../local/what-if.ts';
import type { Row } from '../../src/calc/prices.ts';
import {
  expectation,
  follow,
  hit,
  inflationMoves,
  isFresh,
  knownMonday,
  moves,
  outcome,
  region,
  score,
  spells,
  type Asset,
  type Saved,
  type SavedItem,
  type Span,
} from '../../src/calc/what-if.ts';
import { IDS } from '../../src/calc/what-if-events.ts';
import { STUDIES } from '../../src/calc/what-if-sources.ts';
import type { Data, DayValue, Stock } from '../../src/data/types.ts';
import { createState } from '../../src/state.ts';
import { reasonFor, whatIf } from '../../src/views/what-if.ts';
import { days, weekdays, world } from '../local/world.ts';

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});
/** `n` trading days up to the last one, one point more each day */
const line = (last: string, n: number, price = (i: number) => 100 + i): DayValue[] =>
  days(last, n).map((d, i) => [d, price(i)]);
const share = (rows: DayValue[], more: Partial<Asset> = {}): Asset => ({ t: 'XAAA', kind: 'share', rows, ...more });
const spans = (n: number, up: number): Span[] => [1, 5, 20].map(() => ({ n, up }));

describe('cases', () => {
  it('count from the first close at which the event was known, and only once in 20 trading days', () => {
    const rows = line('2026-12-24', 60);
    const day = (i: number) => rows[i]![0];
    expect(spells([day(5), day(6), day(24), day(25), day(44), day(45)], rows).map(([i]) => i)).toEqual([5, 25, 45]);
    // A Friday belongs to the next Sunday; from before the first price nothing is known
    expect(spells(['2026-12-18'], rows)).toEqual([[rows.findIndex((r) => r[0] === '2026-12-20'), '2026-12-18']]);
    expect(spells(['2020-01-01', day(0)], rows)).toEqual([]);
  });
  it('a single case has no range, a few have the lowest and highest, from 10 on the middle 80%', () => {
    const rows = line('2026-12-24', 400, (i) => 100 + (i % 7));
    const at = (n: number) =>
      outcome('oilUp', share(rows), rows.flatMap((r, i) => (i && i % 23 === 0 ? [r[0]] : [])).slice(0, n));
    expect(at(1).spans[0]).toMatchObject({ n: 1 });
    expect(at(1).spans[0]!.range).toBeUndefined();
    const few = at(5);
    const all = few.cases.map((c) => c[2] as number);
    expect(few.spans[1]!.range).toEqual({ low: Math.min(...all), high: Math.max(...all) });
    const many = at(15);
    const wide = many.cases.map((c) => c[2] as number);
    expect(many.spans[1]!.n).toBe(15);
    expect(many.spans[1]!.range!.high - many.spans[1]!.range!.low).toBeLessThanOrEqual(
      Math.max(...wide) - Math.min(...wide),
    );
  });
  it('an unfinished case stays open and does not count after 20 days', () => {
    const rows = line('2026-12-24', 30);
    const x = outcome('oilUp', share(rows), [rows[20]![0]]);
    expect(x.cases[0]!.slice(1)).toEqual([expect.any(Number), expect.any(Number), null]);
    expect(x.spans.map((s) => s.n)).toEqual([1, 1, 0]);
  });
  it('a share with an unexplained price shows nothing', () => {
    const rows = line('2026-12-24', 60);
    const x = outcome('oilUp', share(rows, { stop: 'Not explained.' }), [rows[20]![0]]);
    expect([x.cases, x.spans[0]]).toEqual([[], { n: 0, up: 0 }]);
  });
});

describe('expectation', () => {
  it('under 10 cases always low, even if all of them fit', () => {
    expect(expectation('fedUp', 'index', spans(9, 0))).toEqual({ dir: 'down', until: 20, sure: 'low' });
    expect(expectation('fedUp', 'share', spans(9, 0)).dir).toBe('down');
  });
  it('medium from 10 cases and 65%, high only with a good scorecard too', () => {
    expect(expectation('fedUp', 'index', spans(10, 3)).sure).toBe('medium');
    expect(expectation('fedUp', 'index', spans(10, 4)).sure).toBe('low');
    expect(expectation('fedUp', 'index', spans(30, 9)).sure).toBe('medium');
    expect(expectation('fedUp', 'index', spans(30, 9), { n: 10, hits: 6 }).sure).toBe('high');
    expect(expectation('fedUp', 'index', spans(30, 9), { n: 9, hits: 9 }).sure).toBe('medium');
  });
  it('stored prices that clearly disagree make it unclear, a few cases do not', () => {
    expect(expectation('fedUp', 'index', spans(10, 7))).toMatchObject({ dir: 'unclear', against: true });
    expect(expectation('fedUp', 'index', spans(9, 9)).dir).toBe('down');
  });
  it('without agreeing studies it is always unclear, whatever the prices did', () => {
    for (const e of ['rateUp', 'rateDown', 'oilUp', 'oilDown', 'better', 'cpiUp', 'cpiDown'] as const)
      for (const kind of ['index', 'share', 'gold', 'oil'] as const)
        expect(expectation(e, kind, spans(50, 50), { n: 50, hits: 50 })).toEqual({
          dir: 'unclear',
          until: 0,
          sure: 'low',
        });
  });
  it('a crisis: only for 5 trading days', () => {
    expect(expectation('worse', 'gold', spans(1, 1))).toMatchObject({ dir: 'up', until: 5 });
    expect(expectation('worse', 'index', spans(1, 1))).toMatchObject({ dir: 'down', until: 5 });
    expect(expectation('worse', 'oil', spans(1, 1)).dir).toBe('unclear');
  });
  it('every study says how much was read and has a safe link', () => {
    for (const e of IDS)
      for (const s of STUDIES[e]) {
        expect(['full', 'summary', 'press']).toContain(s.read);
        expect(s.url).toMatch(/^https:\/\//);
      }
    // Only one study was read completely
    const full = IDS.flatMap((e) => STUDIES[e].filter((s) => s.read === 'full').map((s) => s.url));
    expect(new Set(full).size).toBe(1);
  });
});

describe('when an event counts', () => {
  it('a move of exactly 10% in 5 days counts, a little less does not', () => {
    const rows = (v: number): DayValue[] => weekdays('2026-12-24', 6).map((d, i) => [d, i === 5 ? v : 50]);
    expect(moves(rows(55), 10)).toEqual(['2026-12-24']);
    expect(moves(rows(54.9), 10)).toEqual([]);
    expect(moves(rows(45), -10)).toEqual(['2026-12-24']);
    expect(moves(rows(45.1), -10)).toEqual([]);
  });
  it('inflation: half a point, known in the next month, never across a missing month', () => {
    const months: Record<string, number> = {};
    for (let i = 0; i < 12; i++) months[`2025-${String(i + 1).padStart(2, '0')}`] = 10;
    Object.assign(months, { '2026-01': 13, '2026-02': 13.1, '2026-03': 13.13, '2026-04': 13.07 });
    expect(inflationMoves(months)).toEqual({ up: ['2026-03-10'], down: ['2026-05-10'] });
    delete months['2026-02'];
    expect(inflationMoves(months)).toEqual({ up: [], down: ['2026-05-10'] });
  });
  it('region: 1.5 times a month before and 1.5 times the usual level', () => {
    const rows = (high: number): DayValue[] =>
      Array.from({ length: 4100 }, (_, i) => [
        new Date(Date.UTC(2015, 9, 15) + i * 864e5).toISOString().slice(0, 10),
        i > 4080 ? high : 100,
      ]);
    expect(region(rows(151), '2026-12-01').worse.length).toBeGreaterThan(0);
    expect(region(rows(149), '2026-12-01').worse).toEqual([]);
    expect(region(rows(60), '2026-12-01').better.length).toBeGreaterThan(0);
    expect(region(rows(68), '2026-12-01').better).toEqual([]);
    expect(region(rows(151).slice(1500), '2026-12-01').worse, 'no usual level without ten years').toEqual([]);
    expect(['2026-12-27', '2026-12-28', '2026-12-29'].map(knownMonday)).toEqual([
      '2026-12-28',
      '2027-01-04',
      '2027-01-04',
    ]);
  });
});

describe('scorecard', () => {
  const item = (more: Partial<SavedItem> = {}): SavedItem => ({
    ...{ t: 'XAAA', kind: 'share', dir: 'up', until: 20, sure: 'low', n: 3 },
    ...more,
  });
  const saved = (list: SavedItem[], more: Partial<Saved> = {}): Saved => ({
    ...{ e: 'pound', d: '2026-11-01', at: '2026-11-03', list },
    ...more,
  });
  it('counts from the first close after saving and is checked after exactly 20 trading days', () => {
    const rows = line('2026-12-24', 60);
    const i = rows.findIndex((r) => r[0] === '2026-11-03');
    const s = [saved([item()])];
    follow(s, [share(rows.slice(0, i))]);
    expect(s[0]!.list[0]).toEqual(item());
    expect(follow(s, [share(rows.slice(0, i + 20))])).toBe(true);
    expect(s[0]!.list[0]!.start).toEqual(rows[i]);
    expect(s[0]!.list[0]!.end).toBeUndefined();
    expect(follow(s, [share(rows.slice(0, i + 20))])).toBe(false);
    follow(s, [share(rows.slice(0, i + 21))]);
    expect(s[0]!.list[0]!.end!.d).toBe(rows[i + 20]![0]);
    const done = structuredClone(s);
    // Later prices change nothing any more
    expect(follow(s, [share(rows.map(([d]): DayValue => [d, 1]))])).toBe(false);
    expect(s).toEqual(done);
  });
  it('right, wrong and unclear; a crisis is judged after 5 days', () => {
    const end = { d: '2026-12-01', x: [1, -2, 3] };
    expect(hit(item({ end }))).toBe(true);
    expect(hit(item({ end, until: 5 }))).toBe(false);
    expect(hit(item({ end, dir: 'down' }))).toBe(false);
    expect(hit(item({ end, dir: 'unclear', until: 0 }))).toBeUndefined();
    expect(hit(item())).toBeUndefined();
    const all = [
      saved([item({ end }), item({ end, dir: 'down' }), item()]),
      saved([item({ end })], { back: '2026-11-05' }),
    ];
    expect(score(all)).toEqual({ n: 2, hits: 1 });
  });
  it('an event is only offered while it is new, and not again within 20 trading days', () => {
    const rows = line('2026-12-24', 60);
    const d = (i: number) => rows.at(-i)![0];
    expect(isFresh(d(4), rows, '2026-12-24', [])).toBe(true);
    expect(isFresh(d(5), rows, '2026-12-24', [])).toBe(false);
    expect(isFresh(d(1), rows, '2026-12-24', [d(20)])).toBe(false);
    expect(isFresh(d(1), rows, '2026-12-24', [d(21)])).toBe(true);
    expect(isFresh('2026-12-25', rows, '2026-12-24', []), 'in the future').toBe(false);
    expect(isFresh(d(1), rows, '2027-01-03', []), 'old prices').toBe(false);
  });
});

describe('the program', () => {
  const NOW = '2026-12-27T15:00:00Z';
  const prepare = () => {
    const w = world(['XAAA'], NOW);
    const save = (last: string, n: number) => {
      for (const t of ['XAAA', 'EGX30'])
        w.store.savePrices(t, { loaded: '', rows: line(last, n).map(([d, v]): Row => [d, v, v, v, v, 1]) });
    };
    save('2026-12-27', 100);
    const oil = weekdays('2026-12-25', 60).map((d, i): DayValue => [d, i === 59 ? 60 : 45]);
    w.store.changeMarket('brent', (f) => (f.rows = oil));
    return { ...w, save, act: (body: unknown) => actWhatIf(w.store, w.clock.now, body) };
  };
  const event = { e: 'oilUp', d: '2026-12-25' };
  it('saves nothing without a yes, and only what it has found itself', () => {
    const w = prepare();
    expect(whatIfPage(w.store, w.clock.now).fresh).toEqual([event]);
    checkWhatIf(w.store);
    expect(w.store.whatIf().saved).toEqual([]);
    for (const yes of [
      { e: 'oilDown', d: '2026-12-25' },
      { e: 'oilUp', d: '2026-12-24' },
      { e: 'toString', d: '2026-12-25' },
      {},
    ])
      expect(w.act({ yes })).toBe('Not saved.');
    expect(w.act({ yes: event })).toBe('Saved.');
    expect(w.act({ yes: event }), 'twice').toBe('Not saved.');
    const [s] = w.store.whatIf().saved;
    expect(s).toMatchObject({ ...event, at: '2026-12-27' });
    // Gold has no stored price here, so nothing is expected from it
    expect(s!.list.map((x) => x.t)).toEqual(['EGX30', 'oil', 'XAAA']);
    expect(s!.list[0]).toMatchObject({ dir: 'unclear', start: ['2026-12-27', 199] });
  });
  it('checks later and keeps what was saved; taken back stays in sight', () => {
    const w = prepare();
    w.act({ yes: event });
    w.save('2027-01-24', 120);
    checkWhatIf(w.store);
    const x = w.store.whatIf().saved[0]!.list[0]!;
    expect(x.end).toEqual({
      d: '2027-01-24',
      x: [expect.closeTo(0.5025, 3), expect.closeTo(2.5126, 3), expect.closeTo(10.0503, 3)],
    });
    expect(w.act({ back: event })).toBe('Saved.');
    expect(w.act({ back: event })).toBe('Not saved.');
    expect(w.store.whatIf().saved).toHaveLength(1);
  });
  it('a no is remembered and counted', () => {
    const w = prepare();
    expect(w.act({ no: event })).toBe('Saved.');
    expect(whatIfPage(w.store, w.clock.now)).toMatchObject({ fresh: [], refused: 1, saved: [] });
  });
  it('by hand only the US interest rate, with date and source', () => {
    const w = prepare();
    const add = { e: 'fedUp', d: '2026-12-27', source: 'Invented office', url: '' };
    expect(w.act({ add: { ...add, e: 'oilUp' } })).toBe('Not saved.');
    expect(w.act({ add: { ...add, d: '2026-12-28' } })).toContain('future');
    expect(w.act({ add: { ...add, source: ' ' } })).toContain('source');
    expect(w.act({ add: { ...add, url: 'javascript:alert(1)' } })).toContain('https://');
    expect(w.act({ add })).toContain('No expectation is offered');
    expect(w.act({ add })).toBe('This event is already there.');
    // The change of 9 December is less than 20 trading days ago, so this is no new event
    expect(whatIfPage(w.store, w.clock.now).fresh).toEqual([event]);
    expect(w.act({ remove: add })).toBe('Removed.');
    expect(w.store.whatIf().typed).toEqual([]);
  });
  it('prepared dates only after the click, and exactly those that were shown', () => {
    const w = prepare();
    const file = (d: string) =>
      writeFileSync(
        join(w.dir, 'local', 'what-if-proposed.json'),
        JSON.stringify({ meetings: [{ d, source: 'Invented' }, { d: 'x' }] }),
      );
    file('2027-02-04');
    const { seal } = whatIfPage(w.store, w.clock.now).prepared!;
    file('2027-02-11');
    expect(w.act({ confirm: seal })).toBe('Not saved.');
    expect(w.act({ confirm: whatIfPage(w.store, w.clock.now).prepared!.seal })).toBe('Saved.');
    const page = whatIfPage(w.store, w.clock.now);
    expect(page.prepared).toBeUndefined();
    expect(page.meetings.filter((x) => x.bank === 'Central Bank of Egypt').map((x) => x.d)).toEqual(['2027-02-11']);
    expect(w.act({ removeDate: '2027-02-11' })).toBe('Removed.');
  });
  it('knows the meetings of 2027 from the official calendars, and marks the one about the strategy', () => {
    const w = prepare();
    const of = (bank: string) => whatIfPage(w.store, w.clock.now).meetings.filter((x) => x.bank === bank);
    expect(of('European Central Bank').at(-1)).toMatchObject({ d: '2027-12-16' });
    expect(of('European Central Bank')).toHaveLength(8);
    expect(
      of('US Fed')
        .filter((x) => x.strategy)
        .map((x) => x.d),
    ).toEqual(['2027-10-27']);
  });
  it('the iPhone can look, but is asked nothing; no request to EODHD', () => {
    const w = prepare();
    const page = compose(w.store, w.api, w.clock.now);
    expect(page.data.whatIf!.fresh).toHaveLength(1);
    const phone = forPhone(page).data.whatIf!;
    expect(Object.keys(phone)).not.toContain('fresh');
    expect(Object.keys(phone)).not.toContain('prepared');
    expect(w.calls).toEqual([]);
  });
});

/** An invented file in the old form of Excel: a small file system with one part “Workbook” */
function excel(rows: number[][]) {
  const record = (kind: number, body: Buffer) => {
    const head = Buffer.alloc(4);
    head.writeUInt16LE(kind, 0);
    head.writeUInt16LE(body.length, 2);
    return Buffer.concat([head, body]);
  };
  const book = Buffer.concat(
    rows.flatMap((r, i) =>
      [2, 5, 7].map((column, k) => {
        const b = Buffer.alloc(k === 1 ? 10 : 14);
        b.writeUInt16LE(i, 0);
        b.writeUInt16LE(column, 2);
        // The day in the short form for whole numbers
        if (k === 1) b.writeInt32LE((r[1]! << 2) | 2, 6);
        else b.writeDoubleLE(r[k]!, 6);
        return record(k === 1 ? 0x027e : 0x0203, b);
      }),
    ),
  );
  const parts = Math.ceil(book.length / 512);
  const tables = Math.ceil((parts + 20) / 127);
  const file = Buffer.alloc((1 + tables + 1 + parts) * 512, 0);
  file.writeUInt32BE(0xd0cf11e0, 0);
  file.writeUInt16LE(9, 30);
  file.writeUInt32LE(tables, 44);
  file.writeUInt32LE(tables, 48);
  const next = Array.from({ length: tables * 128 }, () => 0xffffffff);
  next[tables] = 0xfffffffe;
  for (let i = 0; i < parts; i++) next[tables + 1 + i] = i === parts - 1 ? 0xfffffffe : tables + 2 + i;
  for (let i = 0; i < tables; i++) file.writeUInt32LE(i, 76 + 4 * i);
  next.forEach((x, i) => file.writeUInt32LE(x, 512 + 4 * i));
  const list = (1 + tables) * 512;
  file.write('Workbook', list, 'utf16le');
  file.writeUInt16LE(18, list + 64);
  file.writeUInt32LE(tables + 1, list + 116);
  file.writeUInt32LE(book.length, list + 120);
  book.copy(file, list + 512);
  return file;
}
describe('risk index', () => {
  const LAST = 46384; // 28 December 2026
  const rows = (change: (r: number[], i: number) => void = () => {}) => {
    const v = Array.from({ length: 4100 }, (_, i) => 100 + (i % 9));
    return v.map((x, i) => {
      const week = v.slice(Math.max(0, i - 6), i + 1);
      const r = [x, LAST - 4099 + i, week.reduce((a, b) => a + b, 0) / week.length];
      change(r, i);
      return r;
    });
  };
  it('reads every day', () => {
    const x = readRisk(excel(rows()), '2026-12-29');
    expect([x.length, x.at(-1)]).toEqual([4100, ['2026-12-28', 100 + (4099 % 9)]]);
  });
  it('refuses a changed, short or damaged file', () => {
    const bad = (file: Buffer) => expect(() => readRisk(file, '2026-12-29')).toThrow('cannot be read');
    bad(excel(rows((r, i) => i === 3000 && (r[1]! += 1))));
    bad(excel(rows((r, i) => i === 3000 && (r[2] = 50))));
    bad(excel(rows().slice(200)));
    bad(Buffer.from('<html>not found</html>'));
    bad(excel(rows()).subarray(0, 9000));
    expect(() => readRisk(excel(rows()), '2026-12-27')).toThrow();
  });
  it('asks once a week, after a failure once a day, and keeps the old values', async () => {
    const w = world([], '2026-12-29T09:00:00Z');
    const asked: [string, RequestInit][] = [];
    let status = 200;
    const risk = new Risk(
      w.store,
      () => w.clock.now,
      async (url, init) => {
        asked.push([url, init]);
        return new Response(new Uint8Array(excel(rows())), { status });
      },
    );
    await risk.tick();
    await risk.tick();
    w.clock.now = new Date('2027-01-03T09:00:00Z');
    await risk.tick();
    expect(asked).toHaveLength(1);
    expect(JSON.stringify(asked)).not.toMatch(/key|XAAA/i);
    status = 500;
    w.clock.now = new Date('2027-01-04T09:00:00Z');
    await risk.tick();
    await risk.tick();
    expect(asked).toHaveLength(2);
    expect(w.store.risk()).toMatchObject({ error: expect.stringContaining('500'), rows: { length: 4100 } });
  });
});

describe('the page', () => {
  const stock = (more: Partial<Stock>) => ({ n: 'Amber Mills', p: 1, g: 0, ...more }) as Stock;
  it('one reason from confirmed figures', () => {
    const say = (e: Parameters<typeof reasonFor>[0], more: Partial<Stock>) => reasonFor(e, 'XAAA', stock(more), {});
    const loans = { more: true, day: '2025-12-31' };
    expect(say('rateUp', { loans })).toBe('May hurt: on 31 December 2025 it had more loans than cash.');
    expect(say('rateDown', { loans })).toMatch(/^May help/);
    expect(say('rateUp', { loans: { ...loans, more: false } })).toMatch(/^May help/);
    expect(say('rateUp', { bank: 1 })).toContain('this is a bank');
    expect(say('pound', { inside: { cur: 'US dollars' } })).toBe('May help: it reports in US dollars.');
    for (const e of ['fedUp', 'oilUp', 'worse'] as const)
      expect(say(e, { loans })).toBe('No confirmed figure gives a reason.');
  });
  const open = (event: string, change: (d: Data) => void = () => {}) => {
    // A flat copy is enough, because the changes only replace whole parts
    const data = { ...demo } as unknown as Data;
    change(data);
    const state = createState(data);
    state.event = event;
    return whatIf({ data, state }).text;
  };
  it('shows the number of cases directly beside every result of fewer than 10 cases', () => {
    for (const e of IDS) {
      const text = open(e);
      const few = (demo.whatIf.events as unknown as Record<string, { t: string; spans: Span[] }[]>)
        [e]!.filter((x) => !/^X/.test(x.t) || demo.DEFAULT.includes(x.t))
        .flatMap((x) => x.spans)
        .filter((s) => s.range && s.n < 10).length;
      expect(
        text.match(/<b>[−+]?[\d.]+% to [−+]?[\d.]+%<\/b>\s*<span class="small" style="color:var\(--mid\)"\s*>\d cases/g)
          ?.length ?? 0,
        e,
      ).toBe(few);
    }
  });
  it('shows studies that disagree and how much was read, and gives no advice', () => {
    const text = open('pound');
    expect(text).toContain('Read in full');
    expect(text).toContain('Only the summary read');
    expect(text).toMatch(/data-side="against"[\s\S]*data-read/);
    expect(open('better')).toContain('No study was found for this event.');
    for (const e of IDS) expect(open(e).replace(/<[^>]+>/g, ' ')).not.toMatch(/\b(buy|sell|signals?)\b/i);
  });
  it('the demo and the iPhone cannot save anything, and a page without data stays readable', () => {
    expect(open('pound')).not.toMatch(/data-whatif(=|-form)/);
    expect(open('pound', (d) => delete d.whatIf)).toContain('There is nothing to show here yet.');
  });
  it('the demo shows no real source, the private copies show them all', () => {
    for (const e of IDS)
      for (const [, url] of open(e).matchAll(/href="(http[^"]+)"/g)) expect(url).toContain('example.com');
    const w = world(['XAAA']);
    const page = whatIfPage(w.store, w.clock.now);
    const text = open('pound', (d) => (d.whatIf = page));
    for (const s of STUDIES.pound) expect(text).toContain(s.url);
    expect(text).toContain('matteoiacoviello.com');
  });
  it('marks headlines by fixed words and shows them as text', () => {
    const item = (title: string) => ({
      id: title,
      title,
      lang: 'en',
      at: '',
      day: '2026-12-24',
      about: [],
      named: [],
      market: true,
      links: [{ source: 'Invented', url: 'https://example.com/a', title }],
    });
    const text = open('oilUp', (d) => {
      d.news = {
        items: [item('Oil prices <b>jump</b>'), item('Bank opens a branch')],
        notices: [],
        today: '',
        sources: [],
        byHand: [],
        names: {},
        shorts: {},
      } as never;
    });
    expect(text).toContain('Oil prices &#60;b&#62;jump');
    expect(text).not.toContain('Bank opens a branch');
  });
});
