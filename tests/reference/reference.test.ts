// Runs only on the owner's computer. It reads the original mockup and the expected results
// from private/ at run time, so no private figure is written in this file.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { program } from '../program';

const from = new URL('../../private/', import.meta.url);
// The names of the tests come from the files, so without the folder nothing of it may run.
// If only a file is missing, it still fails.
if (existsSync(from)) compare();
else describe.skip('the original mockup', () => it('is only on the computer of the owner', () => {}));

function compare() {
  const read = (f: string) => readFileSync(new URL(f, from), 'utf8');
  const html = read('index.html');
  const handoff = read('EGX_DESK_HANDOFF.md');

  // Everything in the mockup's script before it draws the page
  const body = html.slice(html.indexOf('/* ---------- DATA'), html.indexOf('/* ---------- RENDER AND EVENTS'));
  const names =
    'STOCKS,DAILY,ALL,YIELD2,RATE,DEFAULT,INDEX,NEWS,BRIEF,value,scores,signal,levels,kind,cases,planList,planFill,plan,ring';
  const old = new Function('ResizeObserver', `${body};return{${names},getPlan:()=>PL,asked,hold}`)(class {});

  const { STOCKS, DAILY, ALL, YIELD2, RATE, DEFAULT, INDEX, NEWS, BRIEF } = old;
  const app: any = program(
    structuredClone({
      ...{ STOCKS, DAILY, ALL, YIELD2, RATE, DEFAULT, INDEX, NEWS, BRIEF },
      ...{ ASKED: old.asked, HOLD: old.hold, META: {} as any, markets: {} as any, cycle: {} as any },
    }),
  );
  const tickers = Object.keys(STOCKS);
  // Line breaks and spaces between tags are not visible
  const plain = (page: string) =>
    page
      .replace(/\s*\/?>\s*/g, '>')
      .replace(/\s*</g, '<')
      .replace(/\s+/g, ' ')
      .trim();
  const num = (s: string) => +s.replace(/,/g, '');

  describe('new code gives exactly the results of the mockup', () => {
    it.each(tickers)('%s', (t) => {
      for (const o of [{}, { r0: 30 }, { r1: 12 }, { gt: 10 }, { dg: 0.05 }, { r0: 20, dg: -0.05 }]) {
        expect(app.value(STOCKS[t], o)).toEqual(old.value(STOCKS[t], o));
      }
      expect(app.scores(STOCKS[t])).toEqual(old.scores(STOCKS[t]));
      expect(app.signal(STOCKS[t])).toEqual(old.signal(STOCKS[t]));
      expect(app.levels(t)).toEqual(old.levels(t));
    });
    it('groups, planner cases and portfolio circle', () => {
      for (const c of ALL) {
        expect(app.kind(c)).toEqual(old.kind(c));
        expect(app.cases(c)).toEqual(old.cases(c));
      }
      expect(app.planList()).toEqual(old.planList());
      expect(plain(app.ring())).toBe(plain(old.ring()));
    });
  });

  const rows = handoff
    .split('\n')
    .map((l) => l.split('|').map((x) => x.trim()))
    .filter((c) => c.length === 10 && /^[A-Z]{4}$/.test(c[1]!));

  describe('new code gives the reference results of the handoff file', () => {
    it('finds all five reference stocks', () => expect(rows).toHaveLength(5));
    it.each(rows)('%s %s', (_, t: any, price, pe, value, score, supports, resistances, pivot) => {
      const s = STOCKS[t];
      const l = app.levels(t);
      const two = (x: number) => x.toFixed(2);
      expect(two(s.p)).toBe(price);
      expect(two(s.p / s.eps)).toBe(pe);
      expect(two(app.value(s).v)).toBe(value);
      expect(app.scores(s).all).toBe(+score);
      expect(l.S.map((x: any) => two(x.v)).join(' / ')).toBe(supports);
      expect(l.R.map((x: any) => two(x.v)).join(' / ')).toBe(resistances);
      expect(two(l.p.P)).toBe(pivot);
    });
    it('group counts', () => {
      const count = (k: string, lean: boolean) =>
        ALL.filter((c: any) => app.kind(c)?.k === k && !!app.kind(c).lean === lean).length;
      const m = handoff.match(
        /over (\d+) companies: (\d+) Growth, (\d+) Income, (\d+) Both, (\d+) lean to Growth, (\d+) lean to Income, (\d+) not/,
      )!;
      expect([
        ALL.length,
        ...[count('Growth', false), count('Income', false), count('Both', false)],
        ...[count('Growth', true), count('Income', true)],
        ALL.filter((c: any) => !app.kind(c)).length,
      ]).toEqual(m.slice(1).map(Number));
    });
    it('planner', () => {
      const m = handoff.match(/weak ([\d,]+), middle ([\d,]+), strong ([\d,]+), deposit at 20% ([\d,]+)/)!;
      app.planFill();
      old.planFill();
      expect(app.state.plan).toEqual(old.getPlan());
      const chosen = old.getPlan().pick.map((x: any) => ({ ...ALL.find((c: any) => c.t === x.t), G: x.G }));
      const nG = chosen.filter((c: any) => c.G === 'G').length;
      const page: string = app.planPage();
      // The last paragraph has a neutral wording in the new code
      const text = (x: string) =>
        plain(x)
          .replace(/<[^>]*>/g, '|')
          .replace(/\|+/g, '|')
          .split('Not included:')[0];
      expect(text(page)).toBe(text(old.plan(chosen, nG, chosen.length - nG)));
      const ends = [...plain(page).matchAll(/<b>EGP ([\d,]+)<\/b><span class="small"/g)].map((x) => num(x[1]!));
      expect(ends).toEqual(m.slice(1).map(num));
    });
  });
}
