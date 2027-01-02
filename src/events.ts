// What happens when the visitor clicks, types or moves a slider
import { isMonth } from './calc/inflation';
import { planFill, planList } from './calc/planner';
import { addRating, readRating } from './calc/ratings';
import type { Stock } from './data/types';
import type { Inflation, PlanSettings, Side } from './settings';
import type { Context, ReadLength } from './state';
import type { Render } from './page';
import { isUncertain } from './views/company-notes';
import { FIELDS } from './views/stock';
import { unit } from './views/widgets';

const tickers = (text: string) =>
  text
    .toUpperCase()
    .split(/[\s,;]+/)
    .filter(Boolean);
const valid = (t: string) => /^[A-Z0-9]{2,8}$/.test(t);
const say = (text: string) => {
  const place = document.getElementById('msg');
  if (place) place.textContent = text;
};
const field = (id: string) => document.getElementById(id) as HTMLInputElement;
const focus = (selector: string) => document.querySelector<HTMLElement>(selector)?.focus();

/** An analysis from figures the visitor entered by hand */
export function stockFromForm(t: string, read: (key: string) => string): Stock {
  const o: Record<string, number> = {};
  for (const [k] of FIELDS) if (read(k) !== '') o[k] = +read(k);
  const { p = NaN, eps = NaN, dps, fcf, ocf, g = NaN } = o;
  const covered = !!dps && fcf! >= dps;
  return {
    ...{ n: t, sec: 'your figures', d: 'entered by you' },
    basis: 'Uses the free cash flow per share you entered.',
    risk: 'Not assessed. The agent adds this after reading the filings.',
    ...o,
    ...{ p, eps, g: g / 100, b: fcf },
    src: !dps
      ? 'No dividend'
      : covered
        ? 'Operational'
        : ocf! >= dps
          ? 'Operational, but not covered after investment'
          : 'Not covered by cash flow',
    why: !dps
      ? 'The company pays no dividend.'
      : covered
        ? 'Free cash flow covers the dividend.'
        : 'Free cash flow does not cover the dividend. Asset sales, debt or reserves may have filled the gap; the filings show which.',
  };
}

/** Takes one setting of the planner from its field and keeps it within the allowed range */
export function planSetting(pl: PlanSettings, key: string, el: HTMLInputElement | HTMLSelectElement) {
  if (key === 'rg' || key === 'ri') {
    pl[key] = el.value;
    return;
  }
  const k = key as 'amt' | 'gp' | 'n' | 'size' | 'sec' | 'avoid' | 'goal' | 'dep' | 'fall';
  const { type, checked, min, max, value } = el as HTMLInputElement;
  if (type === 'checkbox') pl[k] = +checked;
  else pl[k] = Math.max(+min || 0, Math.min(max === '' ? 1e12 : +max, +value || 0));
  if (k === 'n') pl.n = Math.round(pl.n);
  if (k === 'gp') pl.w = {};
}

/** Takes the inflation figure, its month or its source */
export function inflationSetting(x: Inflation, key: string, value: string) {
  if (key === 'rate') x.rate = Math.max(0, Math.min(100, +value || 0));
  else if (key === 'month' && isMonth(value)) x.month = value;
  else if (key === 'source') x.source = value.trim().slice(0, 80);
}

export function listen({ data, state }: Context, render: Render) {
  const ask = (add: string[]) => {
    state.asked = [...new Set([...add, ...state.asked])];
    state.save('asked');
  };
  const planned = () => {
    state.save('plan');
    render(true);
  };

  addEventListener('hashchange', () => render());

  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.read) {
      state.read = d.read as ReadLength;
      state.save('read');
      render(true);
      // On the page with real headlines each length begins with something else, so it starts at the top
      if (data.news && location.hash === '#news') {
        scrollTo(0, 0);
        [...document.querySelectorAll<HTMLElement>(`[data-read="${d.read}"][aria-pressed]`)]
          .find((x) => x.offsetParent)
          ?.focus({ preventScroll: true });
      }
    } else if (d.f) {
      state.news = d.f;
      render(true);
    } else if (d.rm) {
      state.watch = state.watch.filter((t) => t !== d.rm);
      state.save('watch');
      render(true);
      say(d.rm + ' removed. Add it again with its ticker.');
    } else if (d.an) {
      ask([d.an]);
      location.hash = 's-' + d.an;
    } else if (d.unrate) {
      state.ratings[d.unrate] = (state.ratings[d.unrate] ?? []).filter((_, i) => i !== +d.i!);
      state.save('ratings');
      render(true);
    } else if (d.close) {
      state.asked = state.asked.filter((t) => t !== d.close);
      state.save('asked');
      render(true);
    } else if (d.addw) {
      state.watch.push(d.addw);
      state.save('watch');
      render(true);
    } else if (b.id === 'plfill') {
      state.plan.pick = planFill(planList(data.ALL, data.STOCKS, state.plan, state.type), state.plan, (t) =>
        isUncertain(data.STOCKS[t], state.assume),
      );
      state.plan.w = {};
      planned();
    } else if (b.id === 'plclear') {
      state.plan.pick = [];
      state.plan.w = {};
      planned();
    } else if (b.id === 'plequal') {
      state.plan.w = {};
      planned();
    } else if (b.id === 'cp') {
      const list = { updated: new Date().toLocaleDateString('sv'), tickers: state.watch };
      const text = JSON.stringify(list, null, 2);
      navigator.clipboard?.writeText(text).then(
        () => say('Copied. Paste it into data/watchlist.json in your repository.'),
        () => say(text),
      );
    }
  });

  document.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    if (form.id === 'ask') {
      const all = tickers(field('q').value);
      const good = all.filter(valid);
      const bad = all.filter((t) => !valid(t));
      const complaint = 'Not a valid ticker: ' + bad.join(', ');
      if (!good.length) return say(bad.length ? complaint : 'Enter a ticker first.');
      ask(good);
      render(true);
      if (bad.length) say(complaint);
    } else if (form.id === 'add') {
      const t = tickers(field('nt').value)[0] || '';
      if (!valid(t)) return say('Enter a ticker with 2 to 8 letters or digits.');
      if (state.watch.includes(t)) return say(t + ' is already on the list.');
      state.watch.unshift(t);
      state.save('watch');
      render(true);
      say(t + ' added.');
    } else if (form.matches('.man')) {
      const t = form.dataset.t!;
      state.mine[t] = stockFromForm(t, (k) => (form.elements.namedItem(k) as HTMLInputElement).value);
      state.save('mine');
      render(true);
    } else if (form.matches('.rate')) {
      const t = form.dataset.t!;
      const today = new Date().toLocaleDateString('sv');
      const r = readRating((k) => (form.elements.namedItem(k) as HTMLInputElement).value, today);
      const place = form.querySelector<HTMLElement>('[role=status]')!;
      if (typeof r === 'string') place.textContent = r;
      else {
        state.ratings[t] = addRating(state.ratings[t] ?? [], r);
        state.save('ratings');
        render(true);
      }
    }
  });

  // While a slider moves, only its number changes
  document.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    const { a, fl, th } = el.dataset;
    const key = a || fl || th;
    const number = el.parentElement?.querySelector('b');
    if (!number) return;
    if (el.id === 'pl-gp') {
      number.textContent = el.value + '%';
      el.parentElement!.querySelector('em')!.textContent = 100 - +el.value + '%';
    } else if (el.id === 'pl-fall') number.textContent = el.value + '%';
    else if (key) number.textContent = el.value + unit(key);
  });

  document.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    const d = el.dataset;
    if (d.pl || d.pk || d.w) {
      const pl = state.plan;
      if (d.pl) planSetting(pl, d.pl, el);
      else if (d.pk) {
        pl.pick = pl.pick.filter((x) => x.t !== d.pk);
        if (el.checked) pl.pick.push({ t: d.pk, G: d.g as Side });
        pl.w = {};
      } else pl.w[d.w!] = Math.max(0, Math.min(100, +el.value || 0));
      planned();
      document.getElementById(el.id)?.focus({ preventScroll: true });
    } else if (d.inflation) {
      inflationSetting(state.inflation, d.inflation, el.value);
      state.save('inflation');
      render(true);
      document.getElementById(el.id)?.focus({ preventScroll: true });
    } else if (d.watching) {
      if (el.value) state.watching[d.watching] = el.value === 'true';
      else delete state.watching[d.watching];
      state.save('watching');
      state.watchingOpen = true;
      render(true);
      document.getElementById(el.id)?.focus({ preventScroll: true });
    } else if (d.a) {
      state.assume[d.a as keyof typeof state.assume] = +el.value;
      state.save('assume');
      const article = el.closest('article')?.id;
      render(true);
      focus(`${article ? '#' + CSS.escape(article) + ' ' : ''}[data-a="${d.a}"]`);
    } else if (d.th) {
      state.type[d.th as 'g' | 'y'] = +el.value;
      state.save('type');
      render(true);
      focus(`[data-th="${d.th}"]`);
    } else if (d.fl) {
      state.filter[d.fl as keyof typeof state.filter] = +el.value;
      state.save('filter');
      render(true);
      focus(`[data-fl="${d.fl}"]`);
    } else if (d.h) {
      // The simple table of the demo replaces the single purchases of this company
      const now = [...(state.holdings()[d.h] ?? state.hold[d.h] ?? [0, 0])];
      now[+d.i!] = Math.max(0, +el.value || 0);
      state.hold[d.h] = now;
      delete state.trades[d.h];
      state.save('hold');
      state.save('trades');
      render(true);
      focus(`[data-h="${d.h}"][data-i="${d.i}"]`);
    }
  });

  document.addEventListener('pointermove', (e) => {
    const target = (e.target as Element | null)?.closest?.<HTMLElement>('[data-tip]');
    const tip = document.getElementById('tip')!;
    if (!target) {
      tip.style.display = 'none';
      return;
    }
    tip.textContent = target.dataset.tip!;
    tip.style.display = 'block';
    tip.style.left = Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8) + 'px';
    tip.style.top = e.clientY - 42 + 'px';
  });
}
