// Words and notes about gains, for shares and for metals
import { addMonths } from '../calc/inflation';
import type { Index, Row, Why } from '../calc/real';
import type { CpiPage } from '../data/types';
import { html } from '../ui/html';
import { monthText } from './inflation';

export const WHY: Record<Why, string> = {
  date: 'date missing',
  price: 'price missing',
  new: 'bought in or after the newest month of the price index',
  index: 'no price index for a month that is needed',
};
export const colour = (x: number) => (x >= 0 ? 'var(--good)' : 'var(--low)');

/** Up to which month inflation is included. Missing months are named and never estimated. */
export function inflationNote(last: string, today: string, land = 'Egypt', id = html`id="inflation-note"`) {
  if (!last)
    return html`<div class="note" ${id}>
      <b>No price index${land === 'Egypt' ? '' : ` of ${land}`} is loaded yet,</b> so no real gain is shown. The program
      loads it by itself after your first entry, or with the button further down.
    </div>`;
  const missing: string[] = [];
  for (let m = addMonths(last, 1); m < today.slice(0, 7); m = addMonths(m, 1)) missing.push(monthText(m));
  const many = missing.length > 1;
  return html`<div class="note" ${id}>
    <b>Inflation${land === 'Egypt' ? '' : ` in ${land}`} is included up to ${monthText(last)}.</b>
    ${missing.length ? `${missing.join(', ')} ${many ? 'are' : 'is'} still missing in the price index. ` : ''}Newer
    months are not estimated. While they are missing, the real gain looks a little too high, because prices have
    normally risen further since then.
  </div>`;
}

export const reasons = (rows: Row[]) =>
  (Object.keys(WHY) as Why[]).flatMap((w) => {
    const n = rows.filter((r) => r.why === w).length;
    return n ? [`${n} × ${WHY[w]}`] : [];
  });

/** Months the owner marked as wrong are not used */
export const usable = (c: CpiPage | undefined): Index =>
  Object.fromEntries((c?.months ?? []).filter((x) => x.answer !== 'wrong').map((x) => [x.m, x.v]));
