// Entering own gold and silver on "My portfolio"
import { READY, readyOf, setPrice } from './calc/dealer';
import { isPiece, type Piece } from './calc/metals';
import { isDay } from './calc/real';
import type { Context } from './state';

const FIRST = '1950-01-01';
const NUMBERS = ['n', 'g', 'paid', 'making', 'tax'];
const EMPTY = ['d', 'paid', 'making', 'tax'];

/** What is wrong with a piece, in words, or nothing */
function problem(p: Record<string, unknown>, today: string) {
  if (p.d !== undefined && !(isDay(p.d) && p.d >= FIRST && p.d <= today))
    return 'The date is not complete or in the future.';
  if (!Number.isInteger(p.n) || (p.n as number) < 1) return 'Enter a whole number of pieces.';
  if (!((p.g as number) > 0)) return 'Enter the grams of one piece.';
  if (p.paid !== undefined && !((p.paid as number) > 0)) return 'Enter an amount above zero, or leave it empty.';
  if (p.paid !== undefined && ((p.making as number) || 0) + ((p.tax as number) || 0) > (p.paid as number))
    return 'Making charges and tax are parts of the total paid, so they cannot be larger.';
  return isPiece(p) ? '' : 'This cannot be saved. Please check the fields.';
}
const put = (p: Record<string, unknown>, k: string, text: string) => {
  if (text === '' && EMPTY.includes(k)) delete p[k];
  else p[k] = NUMBERS.includes(k) ? (text === '' ? NaN : +text) : text;
};
/** A ready-made piece fills in three fields. If one of them is changed later, it is an own entry again. */
function fill(p: Record<string, unknown>, k: string) {
  const x = READY.find((r) => r.id === p.type);
  if (k === 'type' && x) Object.assign(p, { kind: x.kind, what: x.what, g: x.g });
  if (!readyOf(p)) delete p.type;
}
const FIELDS = ['type', 'kind', 'what', 'n', 'g', 'cur', 'd', 'paid', 'making', 'tax'];
const day = (c: Context) => c.data.cpi?.today ?? '';

/** Both return what is wrong. Then nothing is changed. */
export function addPiece(c: Context, read: (name: string) => string) {
  const p: Record<string, unknown> = {};
  for (const k of FIELDS) put(p, k, read(k));
  fill(p, '');
  const wrong = problem(p, day(c));
  if (wrong) return wrong;
  c.state.metals.push(p as unknown as Piece);
  c.state.save('metals');
  return '';
}
export function setPiece(c: Context, i: number, k: string, text: string) {
  const old = c.state.metals[i];
  if (!old || !FIELDS.includes(k)) return 'Not found.';
  const p: Record<string, unknown> = { ...old };
  put(p, k, text);
  fill(p, k);
  const wrong = problem(p, day(c));
  if (wrong) return wrong;
  c.state.metals[i] = p as unknown as Piece;
  c.state.save('metals');
  return '';
}

export function listenMetals(c: Context, render: (keep?: boolean) => void) {
  const open = (i: number) => document.getElementById('piece-' + i)?.setAttribute('open', '');
  document.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    // In the form for a new entry the choice only fills in the fields, where everything can still be changed
    const form = el.closest<HTMLFormElement>('form[data-new="metal"]');
    const ready = form && el.name === 'type' && READY.find((x) => x.id === el.value);
    if (ready)
      for (const k of ['kind', 'what', 'g'] as const)
        (form.elements.namedItem(k) as HTMLInputElement).value = String(ready[k]);
    else if (form && ['kind', 'what', 'g'].includes(el.name))
      (form.elements.namedItem('type') as HTMLSelectElement).value = '';
    const { piece, k } = el.dataset ?? {};
    if (piece === undefined || !k) return;
    // An incomplete number is empty for the program, which would delete the old one
    const wrong = el.validity.badInput ? 'This is not a number.' : setPiece(c, +piece, k, el.value);
    if (wrong) {
      const box = el.closest('.sl')!;
      box.parentElement!.querySelector('[role=alert]')?.remove();
      const note = document.createElement('p');
      note.setAttribute('role', 'alert');
      note.style.cssText = 'color:var(--mid);margin:12px 0 0';
      note.textContent = `Not saved: ${wrong}`;
      box.after(note);
      return;
    }
    const next = document.activeElement?.id;
    render(true);
    open(+piece);
    if (next) document.getElementById(next)?.focus({ preventScroll: true });
  });
  document.addEventListener('submit', (e) => {
    const form = e.target as HTMLFormElement;
    const key = form.dataset?.dealerForm;
    if (!key) return;
    e.preventDefault();
    const field = (k: string) => form.elements.namedItem(k) as HTMLInputElement;
    const wrong = field('p').validity.badInput
      ? 'This is not a number.'
      : setPrice(
          c.state.dealer,
          key,
          { p: field('p').value, d: field('d').value, source: field('source').value },
          day(c),
        );
    if (!wrong) {
      c.state.save('dealer');
      render(true);
    }
    const now = document.querySelector<HTMLElement>(`[data-dealer-form="${CSS.escape(key)}"]`);
    now?.querySelector('button')?.focus({ preventScroll: true });
    const status = now?.querySelector('[role=status]');
    if (status) status.textContent = wrong ? `Not saved: ${wrong}` : 'Saved.';
  });
  document.addEventListener('submit', (e) => {
    const form = e.target as HTMLFormElement;
    if (form.dataset?.new !== 'metal') return;
    e.preventDefault();
    const wrong = addPiece(c, (k) => (form.elements.namedItem(k) as HTMLInputElement | null)?.value ?? '');
    if (wrong) {
      form.querySelector('[role=status]')!.textContent = wrong;
      return;
    }
    render(true);
    open(c.state.metals.length - 1);
    document.querySelector('form[data-new="metal"] [role=status]')!.textContent = 'Added.';
  });
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-remove-piece]');
    if (!b || !confirm('Remove this entry?')) return;
    c.state.metals.splice(+b.dataset.removePiece!, 1);
    c.state.save('metals');
    render(true);
  });
}
