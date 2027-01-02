import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { compose } from '../../local/compose.ts';
import { figureId, seal } from '../../local/figures.ts';
import { localServer } from '../../local/server.ts';
import { choices, FORMAT, fileText, makeFile, readFile, saveGrowth, takeFile } from '../../local/shared.ts';
import { Store } from '../../local/store.ts';
import type { CompanyFigures, SharedFile } from '../../local/types.ts';
import { findProblems } from '../../scripts/guard-rules.mjs';
import { packageProblems } from '../../scripts/package-rules.mjs';
import type { Row } from '../../src/calc/prices.ts';
import { bars, figure, gem, invented, KEY, world } from '../local/world.ts';

const TODAY = '2026-12-30';
const rows = (base: number) =>
  bars('2026-12-24', 240, base).map((b): Row => [b.date, b.open, b.high, b.low, b.close, b.volume]);
function mill(): CompanyFigures {
  const file = invented({
    eps: { remark: 'Invented one-off gain.', note: 'Invented check note.', picture: 'eps.png' },
  });
  file.bank = false;
  file.figures[0]!.from = '2025-01-01';
  file.figures.push(
    figure({ key: 'cash', printed: '6,000' }),
    figure({ key: 'invest', printed: '700' }),
    figure({ key: 'interest', printed: '500' }),
    figure({ key: 'debt', printed: '1,500' }),
  );
  return file;
}
type World = ReturnType<typeof world>;
const check = (w: World, t: string, f: CompanyFigures) =>
  f.figures.forEach((x) =>
    w.store.saveCheck(t, figureId(x), { answer: 'correct', seal: seal(f, x), at: '2026-12-01' }, TODAY),
  );
/** A Mac with something of every private kind. Every private word and number is easy to find. */
function mac() {
  const w = world(['XAAA', 'XBBB', 'XCCC']);
  const files = { XAAA: mill(), XBBB: invented(), XCCC: invented() };
  // Something that was written by hand beside the known fields
  Object.assign(files.XAAA, { mine: 'PRIVATE-FIELD-1' });
  Object.assign(files.XAAA.figures[0]!, { mine: 'PRIVATE-FIELD-2', hold: 987654 });
  Object.assign(files.XAAA.reports.year!, { mine: 'PRIVATE-FIELD-3' });
  w.setFigures(files);
  check(w, 'XAAA', files.XAAA);
  check(w, 'XBBB', files.XBBB);
  w.setProfiles({
    XAAA: {
      ...{ sector: 'Mills', source: ['Exchange page', 'https://example.com/sector'], confirmed: '2026-11-11' },
      audit: { text: 'An invented reservation.', source: ['Invented report, page 3', 'https://example.com/audit'] },
    },
  });
  w.setGrowth({
    XAAA: {
      ...{ rate: 13.57, approved: '2026-11-12', reason: 'PRIVATE-GROWTH-1', risk: 'PRIVATE-GROWTH-2' },
      budget: { text: 'PRIVATE-GROWTH-3', source: ['PRIVATE-GROWTH-4', 'https://example.com/PRIVATE-GROWTH-5'] },
    },
  });
  w.setAnalysts({
    XAAA: {
      searched: '2026-11-13',
      ratings: [
        {
          ...{ house: 'PRIVATE-RATING-1', rating: 'PRIVATE-RATING-2', target: 97531, date: '2026-12-01' },
          ...{ link: 'https://example.com/PRIVATE-RATING-3', saw: 'original' },
        },
      ],
    },
  });
  w.setGems({ XGAA: gem({ name: 'PRIVATE-GEM-1' }), XAAA: gem({ name: 'PRIVATE-GEM-2' }) });
  w.store.saveGemLimits({ average: 24.68 });
  w.store.saveGemHistory([{ day: '2026-11-14', t: 'XGAA', to: 'possible', why: 'PRIVATE-GEM-3' }]);
  w.store.savePrices('XAAA', {
    loaded: '2026-11-15',
    rows: [['2025-12-01', 43.21, 43.21, 43.21, 43.21, 1], ...rows(43)],
  });
  w.store.savePrices('EGX30', { loaded: '', rows: [['2025-12-01', 8642, 8642, 8642, 8642, 1], ...rows(8600)] });
  w.store.changeCompany('XAAA', (c) => (c.shares = [{ date: '2025-12-31', shares: 1000, reason: 'PRIVATE-SHARES-1' }]));
  writeFileSync(join(w.dir, 'local', 'cross.json'), '{"XAAA":{"shares":1001}}');
  w.store.changeSettings(
    {
      ...{ hold: { XAAA: [765432, 12.34] }, read: 'PRIVATE-SETTING-1', asked: ['PRIVATE-SETTING-2'] },
      trades: { XAAA: { buy: [{ n: 765432, p: 12.34, day: '2026-11-16' }], div: [{ a: 55667, day: '2026-11-17' }] } },
      metals: [{ kind: 'coin', what: 'g24', n: 3, g: 61.25, cur: 'EUR', d: '2026-11-18', paid: 86420.5 }],
      plan: { sum: 7654321 },
      goldBox: 'hide',
      dealer: { 'coin-g24-61.25': { p: 29753.5, d: '2026-11-18', source: 'PRIVATE-DEALER' } },
      reserve: { cash: 445566, spend: 33221, months: 7, sector: 41 },
      diary: { XAAA: [{ d: '2026-11-19', why: 'PRIVATE-DIARY-1', sell: 'PRIVATE-DIARY-2' }] },
      ratings: { XAAA: 'PRIVATE-RATING-4' },
      assume: { mos: 37.5 },
    } as any,
    TODAY,
  );
  w.store.changeNotices((f) => {
    f.items = [{ id: 'a', kind: 'move', t: 'XAAA', text: 'PRIVATE-NOTICE-1', short: 'PRIVATE-NOTICE-2', at: TODAY }];
  });
  w.store.saveNewsNames({ XAAA: ['PRIVATE-NEWS-1'] });
  w.store.saveSymbols({ XAAA: 'Amber Mills', XBBB: 'Blue Quay', XCCC: 'Copper Lane' });
  return w;
}
const PRIVATE = [
  ...['PRIVATE', KEY, '987654', '13.57', '97531', '24.68', '43.21', '8642', '1001', '765432', '12.34', '55667'],
  ...[
    '61.25',
    '86420',
    'metals',
    'goldBox',
    'dealer',
    '29753',
    'reserve',
    'diary',
    '445566',
    '33221',
    'g24',
    '37.5',
    'XBBB',
    'XCCC',
    'XGAA',
    'Blue Quay',
    'eps.png',
    '2026-11-',
    '2026-12-01',
    'correct',
  ],
];
/** Every name of a field that may stand in the file. A new one must be a decision, not an accident. */
const FIELDS = [
  ...['format', 'version', 'created', 'checksum', 'companies', 'XAAA', 'bank', 'profile', 'sector', 'source', 'audit'],
  ...['text', 'settled', 'reports', 'year', 'meeting', 'title', 'kind', 'url', 'published', 'note', 'figures', 'key'],
  ...['newer', 'part', 'printed', 'unit', 'divide', 'currency', 'day', 'from', 'period', 'report', 'page', 'remark'],
  ...['yearEnd', 'last', 'short', 'next', 'to', 'gap', 'last12', 'plus', 'minus'],
];
const names = (x: unknown): string[] =>
  Array.isArray(x)
    ? x.flatMap(names)
    : x && typeof x === 'object'
      ? Object.entries(x).flatMap(([k, y]) => [k, ...names(y)])
      : [];
/** The computer of the other person, with own entries */
function friend() {
  const w = world([]);
  const store = new Store(join(w.dir, 'mine'), join(w.dir, 'mine', 'key.env'), true);
  store.saveKey(KEY);
  store.saveWatchlist(['XAAA', 'XDDD']);
  for (const t of ['XAAA', 'XDDD']) store.savePrices(t, { loaded: '', rows: rows(40) });
  store.changeSettings({ trades: { XAAA: { buy: [{ n: 5, p: 30, day: '2026-06-01' }] } } } as any, TODAY);
  store.changeGrowth((all) => (all.XAAA = { rate: 7, approved: TODAY, reason: 'Mine.', risk: 'Mine too.' }), TODAY);
  const page = () => compose(store, w.api, new Date(TODAY + 'T10:00:00Z'));
  /** Every file of this person except the shared figures */
  const own = () =>
    Object.fromEntries(
      readdirSync(store.dir, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && !f.name.startsWith('shared'))
        .map((f) => join(f.parentPath, f.name))
        .sort()
        .map((f) => [f, readFileSync(f, 'utf8') + statSync(f).mtimeMs]),
    );
  return { w, store, page, own };
}
const make = (tickers = ['XAAA']) => makeFile(mac().store, tickers, TODAY)!;

describe('the file contains only company figures', () => {
  it('nothing private is in it, whatever is stored on the Mac', () => {
    const w = mac();
    // The words are really there, so the search below means something
    const everything = readdirSync(w.dir, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => readFileSync(join(f.parentPath, f.name), 'utf8'))
      .join();
    for (const x of PRIVATE) expect(everything, x).toContain(x);
    const text = fileText(makeFile(w.store, ['XAAA'], TODAY)!);
    for (const x of PRIVATE) expect(text, x).not.toContain(x);
    for (const x of ['5,000', 'Invented one-off gain.', 'Invented check note.', 'An invented reservation.', 'Mills'])
      expect(text).toContain(x);
  });
  it('only listed fields are in it', () => {
    expect(names(make()).filter((k) => !FIELDS.includes(k))).toEqual([]);
  });
  it('only chosen companies whose figures are all confirmed', () => {
    const w = mac();
    expect(choices(w.store)).toEqual([
      { t: 'XAAA', name: 'Amber Mills', count: 10, why: '' },
      { t: 'XBBB', name: 'Blue Quay', count: 6, why: '' },
      { t: 'XCCC', name: 'Copper Lane', count: 0, why: '6 figures are not marked “Correct” yet.' },
    ]);
    expect(Object.keys(makeFile(w.store, ['XBBB', 'XAAA', 'XAAA'], TODAY)!.companies)).toEqual(['XAAA', 'XBBB']);
    for (const list of [[], ['XCCC'], ['XAAA', 'XCCC'], ['XZZZ'], ['__proto__'], ['constructor']])
      expect(makeFile(w.store, list, TODAY)).toBeUndefined();
    const file = mill();
    w.store.saveCheck('XAAA', 'eps', { answer: 'wrong', seal: seal(file, file.figures[2]!), at: '' }, TODAY);
    expect(choices(w.store)[0]!.why).toBe('1 figure is not marked “Correct” yet.');
  });
  it('leaves out press reports, and refuses a company whose results would change', () => {
    const w = mac();
    const change = (more: Parameters<typeof invented>[0]) => {
      const f = invented(more);
      w.setFigures({ XBBB: f });
      check(w, 'XBBB', f);
      return choices(w.store)[0]!.why;
    };
    expect(change({ profitBefore: { report: 'news' } })).toBe('');
    expect(fileText(makeFile(w.store, ['XBBB'], TODAY)!)).not.toContain('newspaper');
    // Without the printed figure the program would calculate another one
    expect(change({ eps: { report: 'news' } })).toContain('the results would differ');
  });
});

describe('opening a file', () => {
  it('the figures count at once, with the note about the sender, and only own growth rates are used', () => {
    const f = friend();
    f.store.changeGrowth((all) => delete all.XAAA, TODAY);
    expect(f.page().data.STOCKS.XAAA!.missing).toContain('You can open a file with figures');
    expect(takeFile(f.store, fileText(make()), TODAY)[0]).toBe('Figures added: XAAA.');
    const p = f.page();
    const s = p.data.STOCKS.XAAA!;
    expect(s).toMatchObject({
      eps: 5,
      dps: 2,
      sec: 'Mills',
      sender: { day: TODAY, splits: true },
      risk: expect.any(String),
    });
    expect(s.wait).toContain('You have not entered a growth rate');
    expect(s.approved).toBeUndefined();
    expect(p.figures).toEqual([]);
    expect(p.shared).toMatchObject([{ t: 'XAAA', day: TODAY, listed: true, splits: true }]);
    expect(p.data.STOCKS.XDDD!.sender).toBeUndefined();
    expect(saveGrowth(f.store, { t: 'XAAA', rate: 9, reason: ' My reason ' }, TODAY)).toBe(
      'Your growth rate is saved.',
    );
    expect(f.page().data.STOCKS.XAAA).toMatchObject({ g: 0.09, approved: { reason: 'My reason' } });
    f.store.changeCompany('XAAA', (c) => (c.checked = TODAY));
    expect(f.page().data.STOCKS.XAAA!.sender).toEqual({ day: TODAY });
  });
  it('gives the same results as on the Mac', () => {
    const w = mac();
    w.store.changeCompany('XAAA', (c) => delete c.shares);
    const pick = (x: any) => [x.eps, x.dps, x.bv, x.ocf, x.fcf, x.de, x.roe, x.grow, x.count, x.src, x.why, x.audit];
    const mine = compose(w.store, w.api, new Date(TODAY + 'T10:00:00Z')).data.STOCKS.XAAA;
    const f = friend();
    takeFile(f.store, fileText(makeFile(w.store, ['XAAA'], TODAY)!), TODAY);
    expect(pick(f.page().data.STOCKS.XAAA)).toEqual(pick(mine));
  });
  it('changes none of the own entries', () => {
    const f = friend();
    const before = f.own();
    takeFile(f.store, fileText(make(['XAAA', 'XBBB'])), TODAY);
    expect(f.own()).toEqual(before);
    expect(f.page().data.DEFAULT).toEqual(['XAAA', 'XDDD']);
    expect(f.page().shared!.map((x) => [x.t, x.listed])).toEqual([
      ['XAAA', true],
      ['XBBB', false],
    ]);
  });
  it('a newer file replaces only its companies, an older one nothing', () => {
    const f = friend();
    const w = mac();
    takeFile(f.store, fileText(makeFile(w.store, ['XAAA', 'XBBB'], '2026-12-20')!), TODAY);
    expect(takeFile(f.store, fileText(makeFile(w.store, ['XAAA'], '2026-12-22')!), TODAY)[0]).toBe(
      'Figures replaced: XAAA.',
    );
    expect(takeFile(f.store, fileText(makeFile(w.store, ['XAAA'], '2026-12-21')!), TODAY)[0]).toContain('Not changed');
    expect(Object.values(f.store.shared()).map((x) => x.day)).toEqual(['2026-12-22', '2026-12-20']);
  });

  /** A changed file whose checksum was made to fit again, so that only the strict check can stop it */
  const again = (change: (x: any) => void) => {
    const x: any = structuredClone(make());
    change(x);
    return sealed(x);
  };
  const sealed = (x: SharedFile) => {
    const text = JSON.stringify([x.format, x.version, x.created, x.companies]);
    return JSON.stringify({ ...x, checksum: sha(text) });
  };
  const sha = (x: string) => createHash('sha256').update(x).digest('hex');
  const good = () => fileText(make());
  const a = (x: any) => x.companies.XAAA;
  const BAD: [string, () => unknown][] = [
    ['nothing', () => ''],
    ['no text', () => ({ a: 1 })],
    ['another file', () => '{"name":"x"}'],
    ['a list', () => '[]'],
    ['cut off', () => good().slice(0, -200)],
    ['one changed digit', () => good().replace('"5,000"', '"6,000"')],
    ['a changed word', () => good().replace('Mills', 'Banks')],
    ['too large', () => good() + ' '.repeat(1e6)],
    ['very deep', () => `{"format":"${FORMAT}","companies":${'['.repeat(2e5)}${']'.repeat(2e5)}}`],
    ['no companies', () => again((x) => (x.companies = {}))],
    ['a newer format', () => again((x) => (x.version = 2))],
    ['a day in the future', () => again((x) => (x.created = '2027-03-01'))],
    ['a day that does not exist', () => again((x) => (x.created = '2026-02-31'))],
    ['an unknown field', () => again((x) => (x.settings = {}))],
    ['a growth rate', () => again((x) => (a(x).growth = { rate: 5 }))],
    ['an unknown field of a figure', () => again((x) => (a(x).figures[0].picture = '../../key.env'))],
    ['a wrong ticker', () => again((x) => (x.companies['../x'] = a(x)))],
    ['a prototype', () => sealed(JSON.parse(good().replace('"XAAA"', '"__proto__"')))],
    ['a text as number', () => again((x) => (a(x).figures[0].unit = '1000'))],
    ['an unknown unit', () => again((x) => (a(x).figures[0].unit = 7))],
    ['an unknown figure', () => again((x) => (a(x).figures[0].key = 'constructor'))],
    ['a printed figure that is no number', () => again((x) => (a(x).figures[0].printed = '5,000<b>'))],
    ['a figure twice', () => again((x) => a(x).figures.push(a(x).figures[0]))],
    ['a missing report', () => again((x) => delete a(x).reports.meeting)],
    ['a report nobody uses', () => again((x) => (a(x).reports.other = a(x).reports.year))],
    ['a press report', () => again((x) => (a(x).reports.year.kind = 'press'))],
    ['a dangerous link', () => again((x) => (a(x).reports.year.url = 'javascript:alert(1)'))],
    ['a link without protection', () => again((x) => (a(x).profile.source[1] = 'http://example.com/'))],
    ['a hidden sign', () => again((x) => (a(x).profile.sector = 'Mills\u202e'))],
    ['a very long text', () => again((x) => (a(x).figures[0].remark = 'x'.repeat(1501)))],
    ['last 12 months without their figures', () => again((x) => (a(x).last12 = { plus: ['new-profit'], minus: [] }))],
    [
      'a new year-end that does not fit',
      () => {
        const span = { from: '2026-01-01', to: '2026-02-01' };
        return again(
          (x) =>
            (a(x).yearEnd = {
              ...{ last: '2025-06-30', short: span, next: span, published: '2026-01-01' },
              source: ['x', 'https://example.com/'],
            }),
        );
      },
    ],
  ];
  it.each(BAD)('refuses %s and changes nothing', (_, content) => {
    const f = friend();
    takeFile(f.store, fileText(make()), TODAY);
    const [own, shared] = [f.own(), f.store.shared()];
    const messages = takeFile(f.store, content(), TODAY);
    expect(messages).toHaveLength(2);
    expect(messages[1]).toBe('Nothing was changed.');
    expect(f.own()).toEqual(own);
    expect(f.store.shared()).toEqual(shared);
    expect(f.page().data.STOCKS.XAAA!.eps).toBe(5);
  });
  it('the helper of the test above makes files that would be accepted', () => {
    expect(
      readFile(
        again(() => {}),
        TODAY,
      ).why,
    ).toBe('');
    expect(
      readFile(
        again((x) => (x.version = 2)),
        TODAY,
      ).why,
    ).toContain('Please update EGX Desk first');
  });
});

describe('own growth rates', () => {
  it('need a number, a reason and figures', () => {
    const f = friend();
    takeFile(f.store, fileText(make()), TODAY);
    const before = f.store.growth();
    const x = { t: 'XAAA', rate: 5, reason: 'Because.' };
    for (const more of [{ rate: 51 }, { rate: NaN }, { rate: '5' }, { reason: ' ' }, { reason: 5 }, { t: 'XDDD' }])
      expect(saveGrowth(f.store, { ...x, ...more }, TODAY)).toContain('Not saved');
    for (const body of [null, {}, { t: '__proto__', rate: 1, reason: 'x' }, { ...x, risk: 'x'.repeat(501) }])
      expect(saveGrowth(f.store, body, TODAY)).toContain('Not saved');
    expect(f.store.growth()).toEqual(before);
    saveGrowth(f.store, { t: 'XAAA', remove: true }, TODAY);
    expect(f.store.growth()).toEqual({});
  });
});

describe('the server', () => {
  const open: ReturnType<typeof localServer>[] = [];
  afterEach(() => open.splice(0).forEach((s) => s.close()));
  async function start(store: Store, api: World['api'], pack: boolean) {
    const now = () => new Date(TODAY + 'T10:00:00Z');
    const more = pack ? { pack: () => ({ version: '1.0.0', newer: '' }) } : {};
    const s = localServer({ store, api, pages: join(store.dir, 'none'), now, ...more });
    open.push(s);
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    const home = `http://localhost:${(s.address() as { port: number }).port}`;
    return async (path: string, body?: unknown) => {
      const headers = { origin: home, 'content-type': 'application/json' };
      const r = await fetch(home + path, body ? { method: 'POST', headers, body: JSON.stringify(body) } : {});
      return { code: r.status, body: await r.json() };
    };
  }
  it('on the Mac: shows the contents, and saves exactly these in the private folder', async () => {
    const w = mac();
    const ask = await start(w.store, w.api, false);
    expect((await ask('/api/page')).body.share).toHaveLength(3);
    expect((await ask('/api/page')).body.shared).toBeUndefined();
    const { preview } = (await ask('/api/share', { tickers: ['XAAA'] })).body;
    expect(preview.companies[0]).toMatchObject({ t: 'XAAA', name: 'Amber Mills' });
    expect(existsSync(join(w.dir, 'share'))).toBe(false);
    // Another choice than the one that was shown
    const other = { tickers: ['XAAA', 'XBBB'], save: true, checksum: preview.checksum };
    expect((await ask('/api/share', other)).body.messages[0]).toContain('Not saved');
    expect(existsSync(join(w.dir, 'share'))).toBe(false);
    const { saved } = (await ask('/api/share', { ...other, tickers: ['XAAA'] })).body;
    expect(saved).toBe(`EGX-Desk-figures-${TODAY}.json`);
    expect(readFileSync(join(w.dir, 'share', saved), 'utf8')).toBe(preview.text);
    // Another file on the same day does not replace it, the same contents need no second one
    expect(w.store.saveShareFile(TODAY, 'other')).toBe(`EGX-Desk-figures-${TODAY}-2.json`);
    expect(w.store.saveShareFile(TODAY, preview.text)).toBe(saved);
    for (const path of ['/api/shared', '/api/growth']) expect((await ask(path, { a: 1 })).code).toBe(405);
  });
  it('in the other copy: opens a file, removes figures, and makes no file', async () => {
    const f = friend();
    const ask = await start(f.store, f.w.api, true);
    expect((await ask('/api/share', { tickers: ['XAAA'] })).code).toBe(405);
    expect((await ask('/api/page')).body.share).toBeUndefined();
    // Longer than all other requests may be
    const text = fileText(make()).trimEnd() + ' '.repeat(2e5);
    expect((await ask('/api/shared', { text })).body.messages[0]).toBe('Figures added: XAAA.');
    expect((await ask('/api/growth', { t: 'XAAA', rate: 4, reason: 'x' })).body.messages[0]).toContain('is saved');
    expect((await ask('/api/shared', { remove: 'XAAA' })).body.messages[0]).toContain('are removed');
    expect((await ask('/api/shared', { remove: '__proto__' })).body.messages[0]).toBe('Not saved.');
    expect(f.store.growth().XAAA!.rate).toBe(4);
    expect(f.store.shared()).toEqual({});
  });
});

describe('the file never gets into the public repository or the ZIP', () => {
  const text = fileText(make());
  it('the guard stops it under every name, also in one line', () => {
    for (const x of [text, JSON.stringify(JSON.parse(text))])
      expect(findProblems('docs/example.json', x, null, '').join()).toContain('must stay private');
    expect(readFileSync('.gitignore', 'utf8')).toContain('EGX-Desk-figures-*.json');
  });
  it('the check of the ZIP stops it', () => {
    for (const path of ['EGX-Desk-figures-2026-12-30.json', 'program/page/index.html', 'program/local/shared.ts']) {
      const known = { source: new Map(), node: '' };
      expect(packageProblems(new Map([[path, Buffer.from(text)]]), known).join()).toContain('must stay private');
    }
  });
});
