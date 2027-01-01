// Entering purchases, dividends and sales on "My portfolio"
import { entries, goodFee, isDay, match, type Buy, type Entry, type Sell } from './calc/real';
import type { Context } from './state';
import { f } from './ui/format';

const FIRST = '1992-01-01';
/** A complete day that is not in the future */
export const goodDay = (d: string, today: string) => isDay(d) && d >= FIRST && d <= today;

/**
 * Changes the entries of one company. The first change also takes over an old entry without dates.
 * Returns what is wrong, or nothing. More shares sold than bought is never saved.
 */
export function change({ state }: Context, t: string, edit: (e: Entry) => void): string {
  const splits = state.get(t)?.splits;
  const old = entries(state.trades, state.hold, t);
  const e = structuredClone(old);
  edit(e);
  const { short } = match(e, splits);
  if (short > match(old, splits).short)
    return `on that day you had ${f(short, short % 1 ? 2 : 0)} too few shares for the sale. Enter all purchases first, and answer open questions about splits and free shares.`;
  const { sell, ...rest } = e;
  state.trades[t] = sell.length ? e : rest;
  state.save('trades');
  return '';
}

/** One field of a purchase. Returns what is wrong, or nothing. If something is wrong, nothing is changed. */
export function setField(c: Context, t: string, i: number, k: string, text: string): string {
  const old = entries(c.state.trades, c.state.hold, t).buy[i];
  if (!old) return 'this purchase does not exist any more.';
  const next: Buy = { ...old };
  if (k === 'd') {
    if (!goodDay(text, c.data.cpi?.today ?? '')) return 'the date is not complete or in the future.';
    next.d = text;
  } else if (k === 'fee') {
    if (!text) delete next.fee;
    else if (!(+text >= 0 && isFinite(+text))) return 'the fees cannot be below zero.';
    else next.fee = +text;
  } else if (k === 'n' || k === 'p') {
    if (!(+text > 0 && isFinite(+text))) return 'enter a number above zero.';
    next[k] = +text;
  } else return 'unknown field.';
  return change(c, t, (e) => (e.buy[i] = next));
}

/** A new purchase, dividend or sale. Returns what is wrong, or nothing. */
export function add(c: Context, kind: string, read: (name: string) => string): string {
  const [t, d] = [read('t'), read('d')];
  if (!/^[A-Z0-9]{2,8}$/.test(t)) return 'Choose a company.';
  if ((d || kind !== 'buy') && !goodDay(d, c.data.cpi?.today ?? ''))
    return 'The date is not complete or in the future.';
  const good = (k: string) => +read(k) > 0 && isFinite(+read(k));
  if (kind === 'div') {
    if (!good('a')) return 'Enter an amount above zero.';
    return change(c, t, (e) => e.div.push({ d, a: +read('a') }));
  }
  if (!good('n') || !good('p')) return 'Enter shares and price above zero.';
  if (kind === 'buy') {
    const fee = read('fee') ? +read('fee') : undefined;
    if (fee !== undefined && !(fee >= 0 && isFinite(fee))) return 'The fees cannot be below zero.';
    const b: Buy = { ...(d ? { d } : {}), n: +read('n'), p: +read('p'), ...(fee === undefined ? {} : { fee }) };
    return change(c, t, (e) => e.buy.push(b));
  }
  const sale: Sell = { d, n: +read('n'), p: +read('p'), ...(read('fee') ? { fee: +read('fee') } : {}) };
  if (!goodFee(sale)) return 'The fees cannot be below zero or larger than the sale.';
  const problem = change(c, t, (e) => e.sell.push(sale));
  return problem && `Not saved: ${problem}`;
}

const WORD = { buy: 'purchase', div: 'dividend', sell: 'sale' } as const;
type Kind = keyof typeof WORD;
export function listenTrades(c: Context, render: (keep?: boolean) => void) {
  const openCompany = (t: string) =>
    document.querySelector<HTMLDetailsElement>(`[data-company="${CSS.escape(t)}"]`)?.setAttribute('open', '');
  document.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    const { trade: t, i, k } = el.dataset ?? {};
    if (!t || !k) return;
    const problem = setField(c, t, +i!, k, el.value);
    if (problem) {
      // While a date is typed it is incomplete for a moment, so the field itself stays as it is
      const box = el.closest('[data-buy]')!;
      box.querySelector('[role=alert]')?.remove();
      const note = document.createElement('p');
      note.setAttribute('role', 'alert');
      note.style.cssText = 'color:var(--mid);margin:12px 0 0';
      note.textContent = `Not saved: ${problem}`;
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
    const kind = form.dataset?.new as Kind;
    if (!Object.hasOwn(WORD, kind ?? '')) return;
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
    fresh.querySelector('[role=status]')!.textContent =
      `${WORD[kind][0]!.toUpperCase()}${WORD[kind].slice(1)} of ${t} added.`;
  });
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-remove]');
    if (!b) return;
    const { trade: t, i } = b.dataset;
    const kind = b.dataset.remove as Kind;
    if (!confirm(`Remove this ${WORD[kind]} of ${t}?`)) return;
    const problem = change(c, t!, (x) => x[kind].splice(+i!, 1));
    if (problem) return alert('Not removed: you sold shares of this purchase. Remove the sale first.');
    render(true);
    openCompany(t!);
  });
}
