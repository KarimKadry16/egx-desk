import { beforeEach, describe, expect, it, vi } from 'vitest';
import demo from '../../demo/data.json';
import { levels } from '../../src/calc/levels';
import type { Data, Stock } from '../../src/data/types';
import { stockFromForm } from '../../src/events';
import { createState, type Context, type ReadLength } from '../../src/state';
import { priceBars, priceLine, scatter } from '../../src/ui/charts';
import { labelTime } from '../../src/ui/format';
import { html, link, safeUrl } from '../../src/ui/html';
import { analyse } from '../../src/views/analyse';
import { groups } from '../../src/views/groups';
import { ideas } from '../../src/views/ideas';
import { cycle } from '../../src/views/cycle';
import { markets } from '../../src/views/markets';
import { myPortfolio } from '../../src/views/my-portfolio';
import { news } from '../../src/views/news';
import { overview } from '../../src/views/overview';
import { planner } from '../../src/views/planner';
import { stock } from '../../src/views/stock';
import { summary } from '../../src/views/summary';
import { watchlist } from '../../src/views/watchlist';

const saved = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => saved.get(k) ?? null,
  setItem: (k: string, v: string) => saved.set(k, v),
});
beforeEach(() => saved.clear());

const copy = () => structuredClone(demo) as unknown as Data;
const open = (data = copy()): Context => ({ data, state: createState(data) });
const VIEWS = { overview, myPortfolio, news, analyse, watchlist, groups, ideas, planner, summary, markets, cycle };
/** Every tab in every reading length, and every chart */
function everything(c: Context) {
  const out: string[] = [];
  c.state.plan.pick = c.data.ALL.slice(0, 4).map((x, i) => ({ t: x.t, G: i % 2 ? 'G' : 'I' }));
  for (const read of ['30', '3', 'full'] as ReadLength[]) {
    c.state.read = read;
    for (const view of Object.values(VIEWS)) out.push(view(c).text);
  }
  const charts = [scatter(c.data.ALL, c.state.type, c.state.watch), priceLine(c.data.INDEX, '1 Jan 2030', null, 0)];
  for (const d of Object.values(c.data.DAILY)) charts.push(priceBars(d));
  for (const s of Object.values(c.data.STOCKS)) charts.push(priceLine(s.s, '1 Jan 2030', 5));
  for (const chart of charts) if (chart) out.push(chart.draw(700).text);
  return out.join('\n');
}
/** The first demo company with changes, shown in the longest version */
function page(change: Partial<Stock>, edit: (d: Data, t: string) => void = () => {}) {
  const data = copy();
  const t = data.DEFAULT[0]!;
  Object.assign(data.STOCKS[t]!, change);
  edit(data, t);
  const c = open(data);
  c.state.read = 'full';
  return { text: stock(c, t).text, all: everything(c) };
}
const broken = /NaN|undefined|Infinity|\[object|(?<![\w-])null(?!\w)/;

describe('text from outside is shown as text', () => {
  const attack = `"><img src=x onerror='alert(1)'>&`;
  it('in every tab, reading length and chart', () => {
    const texts = (x: any): any => {
      if (typeof x === 'string') return x + attack;
      if (Array.isArray(x)) return x.map(texts);
      if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, texts(v)]));
      return x;
    };
    // Tickers stay, because they connect the parts of the data
    const d: any = copy();
    const keep = { DEFAULT: d.DEFAULT, ASKED: d.ASKED };
    const all = d.ALL.map((c: any) => ({ ...texts(c), t: c.t }));
    // The program lets in only real days for world prices
    const world = texts(d.markets);
    for (const id of Object.keys(world)) world[id].rows = d.markets[id].rows;
    world.gold.old = attack;
    world.silver = { ...world.silver, rows: [], missing: attack };
    const out = everything(open({ ...texts(d), ...keep, ALL: all, markets: world }));
    expect(out).toContain('&#60;img src=x');
    expect(out).not.toContain('<img');
    expect(out).not.toMatch(/onerror='/);
  });
  it('also as a ticker', () => {
    const d = copy();
    d.STOCKS[attack] = { ...d.STOCKS[d.DEFAULT[0]!]! };
    d.DAILY[attack] = d.DAILY[d.DEFAULT[0]!]!;
    d.ALL = [{ ...d.ALL[0]!, t: attack }, ...d.ALL];
    d.DEFAULT = [attack, 'NONE' + attack];
    d.HOLD = { [attack]: [5, 5] };
    d.ASKED = [];
    expect(everything(open(d))).not.toContain('<img');
  });
  it('escapes nested values once', () => {
    expect(html`<b>${['<', html`<i>${'&'}</i>`]}</b>`.text).toBe('<b>&#60;<i>&#38;</i></b>');
  });
});

describe('links from outside data', () => {
  it('open only https addresses', () => {
    expect(safeUrl('https://example.com/a?b=1')).toBe('https://example.com/a?b=1');
    for (const bad of [
      ...['http://example.com', 'javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'data:text/html,x', '//example.com'],
      ...['ftp://example.com', 'example.com', '', 'https://', 'https://bank.example@evil.example/'],
    ]) {
      expect(safeUrl(bad), bad).toBeNull();
      expect(link('Source', bad).text, bad).toBe('Source');
    }
  });
  it('a news item with a bad link shows only its name', () => {
    const d = copy();
    d.NEWS[0]!.l = [['Bad source', 'javascript:alert(1)']];
    const text = news(open(d)).text;
    expect(text).toContain('Bad source');
    expect(text).not.toContain('javascript:');
  });
});

describe('special cases show no broken figures', () => {
  it('the demo as it is', () => expect(everything(open())).not.toMatch(broken));
  it('missing data', () => {
    const none = { fcf: undefined, ocf: undefined, b: undefined, dps: undefined, roe: undefined, de: undefined };
    const p = page({ ...none, grow: undefined, feps: undefined, links: undefined, s: undefined, bank: undefined });
    expect(p.text).toContain('No model value');
    expect(p.all).not.toMatch(broken);
  });
  it('negative free cash flow', () => {
    const p = page({ fcf: -2, b: -2, dps: 1, bank: undefined });
    expect(p.text).toContain('No model value');
    expect(p.text).toContain('negative');
    expect(p.all).not.toMatch(broken);
  });
  it('a loss', () => expect(page({ eps: -1 }).all).not.toMatch(broken));
  it('no dividend', () => {
    const p = page({ dps: 0, src: 'No dividend' });
    expect(p.text).not.toContain('a share as a part');
    expect(p.all).not.toMatch(broken);
  });
  it('a bank, also without its book value', () => {
    expect(page({ bank: 1, bv: 20, roe: 25 }).text).toContain('Excess profit');
    const p = page({ bank: 1, bv: undefined, roe: undefined });
    expect(p.text).toContain('No model value');
    expect(p.all).not.toMatch(broken);
  });
  it.each([0, 1, 2, 5])('a newly listed company with %i trading days shows a dash and the reason', (n) => {
    const p = page({}, (d, t) => (d.DAILY[t]!.r = d.DAILY[t]!.r.slice(-n || Infinity)));
    expect(p.text).toContain(`– Only ${n} trading ${n === 1 ? 'day' : 'days'} so far.`);
    expect(p.text).not.toContain('id="b-');
    expect(p.all).not.toMatch(broken);
  });
  it('six trading days are enough', () => {
    const r = copy().DAILY.XBNK!;
    expect(levels({ ...r, r: r.r.slice(-6) })).not.toBeNull();
    expect(levels({ ...r, r: r.r.slice(-5) })).toBeNull();
  });
  it('a price that did not move, and two prices on one day', () => {
    const p = page({ s: [...['24 Dec', '24 Dec'].map((d): [string, number] => [d, 5])] }, (d, t) => {
      d.DAILY[t] = { u: '', w: [5, 5], r: d.DAILY[t]!.r.map((q) => [q[0], 5, 5, 5]) };
    });
    expect(p.all).not.toMatch(broken);
  });
  it('an empty watchlist and no holdings', () => {
    const d = copy();
    Object.assign(d, { DEFAULT: [], ASKED: [], HOLD: {}, NEWS: [] });
    expect(everything(open(d))).not.toMatch(broken);
  });
});

it('dates without a year take it from the date of the data', () => {
  const day = (l: string, today: string) => new Date(labelTime(l, today)).toISOString().slice(0, 10);
  expect(day('24 Dec', '27 Dec 2026')).toBe('2026-12-24');
  expect(day('24 Dec', '3 Jan 2027')).toBe('2026-12-24');
  expect(day('3 Jan', '3 Jan 2028')).toBe('2028-01-03');
  expect(day('24 Dec 25', '3 Jan 2028')).toBe('2025-12-24');
  expect(day('24 Dec 2025', '3 Jan 2028')).toBe('2025-12-24');
});

describe('entries saved in the browser', () => {
  it('from earlier versions still work', () => {
    const t = demo.ALL[2]!.t;
    const entries = {
      ...{ read: 'full', watch: [t, 'ABCDE'], asked: [demo.ALL[3]!.t], hold: { [t]: [10, 20] } },
      ...{ assume: { r0: 30 }, type: { g: 20 }, plan: { amt: 999, pick: [{ t, G: 'G' }] }, filter: { pe: 9 } },
      mine: { ABCDE: { n: 'ABCDE', sec: 'x', d: 'y', p: 5, eps: 1, g: 0.1, b: 1, src: 's', why: 'w', risk: 'r' } },
    };
    for (const [k, v] of Object.entries(entries)) saved.set('egx.' + k, JSON.stringify(v));
    const { data, state } = open();
    expect(state).toMatchObject(entries);
    expect(state.assume).toEqual({ r0: 30, r1: 16, gt: 7, mos: 25, up: 25 });
    expect(state.plan.gp).toBe(50);
    expect(state.type.y).toBe(5);
    expect(everything({ data, state })).not.toMatch(broken);
  });
  it('that are damaged are replaced by the defaults', () => {
    for (const k of ['read', 'watch', 'asked', 'hold', 'assume', 'type', 'plan', 'filter', 'mine'])
      for (const bad of ['{', 'null', '5', k === 'watch' || k === 'asked' ? '{}' : '[]']) {
        saved.clear();
        saved.set('egx.' + k, bad);
        expect(JSON.stringify(open().state), `${k}: ${bad}`).toBe(JSON.stringify(createStateClean()));
      }
  });
  it('are written under the same names', () => {
    const { state } = open();
    for (const k of ['read', 'watch', 'asked', 'hold', 'assume', 'type', 'plan', 'filter', 'mine'] as const) {
      state.save(k);
      expect(JSON.parse(saved.get('egx.' + k)!)).toEqual(state[k]);
    }
  });
  it('changes of the visitor never change the default settings', () => {
    open().state.plan.pick.push({ t: 'X', G: 'G' });
    expect(open().state.plan.pick).toEqual([]);
  });
});
function createStateClean() {
  saved.clear();
  return open().state;
}

it('figures entered by hand give the dividend source', () => {
  const s = (o: Record<string, string>) =>
    stockFromForm('ABCD', (k) => ({ p: '10', eps: '1', g: '12', ...o })[k] ?? '');
  expect(s({ fcf: '2', dps: '1' })).toMatchObject({ src: 'Operational', g: 0.12, b: 2 });
  expect(s({ fcf: '1', dps: '2', ocf: '3' }).src).toBe('Operational, but not covered after investment');
  expect(s({ fcf: '1', dps: '2' }).src).toBe('Not covered by cash flow');
  expect(s({ fcf: '1', dps: '0' }).src).toBe('No dividend');
});
