// Entering purchases and dividends on "My portfolio"
import { entries, isDay, type Buy } from './calc/real';
import type { Context } from './state';

type Entry = ReturnType<typeof entries>;
const FIRST = '1992-01-01';
/** A complete day that is not in the future */
export const goodDay = (d: string, today: string) => isDay(d) && d >= FIRST && d <= today;

/** Changes the entries of one company. The first change also takes over an old entry without dates. */
export function change({ state }: Context, t: string, edit: (e: Entry) => void) {
  const e = structuredClone(entries(state.trades, state.hold, t));
  edit(e);
  state.trades[t] = e;
  state.save('trades');
}

/** One field of a purchase. Returns false if the value cannot be used; then nothing is changed. */
export function setField(c: Context, t: string, i: number, k: string, text: string) {
  const old = entries(c.state.trades, c.state.hold, t).buy[i];
  if (!old) return false;
  const next: Buy = { ...old };
  if (k === 'd') {
    if (!goodDay(text, c.data.cpi?.today ?? '')) return false;
    next.d = text;
  } else if (k === 'n' || k === 'p') {
    if (!(+text > 0 && isFinite(+text))) return false;
    next[k] = +text;
  } else return false;
  change(c, t, (e) => (e.buy[i] = next));
  return true;
}

/** A new purchase or dividend. Returns what is wrong, or nothing. */
export function add(c: Context, kind: string, read: (name: string) => string): string {
  const [t, d] = [read('t'), read('d')];
  if (!/^[A-Z0-9]{2,8}$/.test(t)) return 'Choose a company.';
  if ((d || kind === 'div') && !goodDay(d, c.data.cpi?.today ?? ''))
    return 'The date is not complete or in the future.';
  const good = (k: string) => +read(k) > 0 && isFinite(+read(k));
  if (kind === 'div') {
    if (!good('a')) return 'Enter an amount above zero.';
    change(c, t, (e) => e.div.push({ d, a: +read('a') }));
  } else {
    if (!good('n') || !good('p')) return 'Enter shares and price above zero.';
    change(c, t, (e) => e.buy.push({ ...(d ? { d } : {}), n: +read('n'), p: +read('p') }));
  }
  return '';
}

export function listenTrades(c: Context, render: (keep?: boolean) => void) {
  const openCompany = (t: string) =>
    document.querySelector<HTMLDetailsElement>(`[data-company="${CSS.escape(t)}"]`)?.setAttribute('open', '');
  document.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    const { trade: t, i, k } = el.dataset ?? {};
    if (!t || !k) return;
    if (!setField(c, t, +i!, k, el.value)) {
      // While a date is typed it is incomplete for a moment, so the field itself stays as it is
      const box = el.closest('[data-buy]')!;
      box.querySelector('[role=alert]')?.remove();
      const note = document.createElement('p');
      note.setAttribute('role', 'alert');
      note.style.cssText = 'color:var(--mid);margin:12px 0 0';
      note.textContent = `Not saved: ${k === 'd' ? 'the date is not complete or in the future' : 'enter a number above zero'}.`;
      box.querySelector('.sl')!.after(note);
      return;
    }
    const next = document.activeElement?.id;
    render(true);
    openCompany(t);
    if (next) document.getElementById(next)?.focus({ preventScroll: true });
  });
  document.addEventListener('submit', (e) => {
    const form = e.target as HTMLFormElement;
    const kind = form.dataset?.new;
    if (kind !== 'buy' && kind !== 'div') return;
    e.preventDefault();
    const read = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? '';
    const t = read('t');
    const problem = add(c, kind, read);
    if (problem) {
      form.querySelector('[role=status]')!.textContent = problem;
      return;
    }
    render(true);
    openCompany(t);
    const fresh = document.querySelector<HTMLFormElement>(`form[data-new="${kind}"]`)!;
    (fresh.elements.namedItem('t') as HTMLSelectElement).value = t;
    fresh.querySelector('[role=status]')!.textContent = `${kind === 'div' ? 'Dividend' : 'Purchase'} of ${t} added.`;
  });
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-remove]');
    if (!b) return;
    const { trade: t, i, remove } = b.dataset;
    if (!confirm(`Remove this ${remove === 'buy' ? 'purchase' : 'dividend'} of ${t}?`)) return;
    change(c, t!, (x) => x[remove as 'buy' | 'div'].splice(+i!, 1));
    render(true);
    openCompany(t!);
  });
}
