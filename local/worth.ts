// "Was it worth it?": closing values of the index, also those before the stored prices, and deposit rates.
// Prepared figures are a private file. They are used only after the owner has seen and confirmed them. No request.
import type { WorthPage } from '../src/data/types.ts';
import { safeUrl } from '../src/calc/url.ts';
import { cairo, fullLabel, isTradingDay } from './calendar.ts';
import { readEntry } from './cycle.ts';
import { INDEX, type Store } from './store.ts';
import type { IndexValue } from './types.ts';

const isDay = (x: unknown): x is string =>
  typeof x === 'string' && /^20\d\d-\d\d-\d\d$/.test(x) && new Date(x + 'T00:00Z').toJSON()?.slice(0, 10) === x;
const good = (x: Partial<IndexValue>, today: string): x is IndexValue =>
  isDay(x?.d) &&
  isTradingDay(x.d) &&
  x.d < today &&
  typeof x.v === 'number' &&
  x.v > 0 &&
  isFinite(x.v) &&
  typeof x.source === 'string' &&
  !!x.source.trim() &&
  typeof x.url === 'string' &&
  !!safeUrl(x.url);

/** What waits for the click: older index values, and deposit rates that are not entered yet */
function proposal(store: Store, today: string) {
  const own = store.indexOlder();
  const stored = new Set((store.prices(INDEX)?.rows ?? []).map((r) => r[0]));
  const { index } = store.worthProposed();
  const values = (Array.isArray(index) ? index : []).filter(
    (x): x is IndexValue => good(x, today) && !stored.has(x.d) && !own.some((y) => y.d === x.d && y.v === x.v),
  );
  const { rate } = store.cycleProposed();
  const have = store.cycle().rates;
  const rates = (Array.isArray(rate) ? rate : []).flatMap((x) => {
    const save = readEntry('rate', x, today);
    return typeof save === 'string' || have.some((y) => y.d === x.d) ? [] : [{ x, save }];
  });
  if (!values.length && !rates.length) return;
  return { values, rates, seal: JSON.stringify([values, rates.map((y) => y.x)]) };
}

export function worthPage(store: Store, now: Date): WorthPage {
  const wait = proposal(store, cairo(now).day);
  const rows = store.prices(INDEX)?.rows ?? [];
  const first = rows[0]?.[0] ?? '9999';
  const older = store.indexOlder().filter((x) => x.d < first);
  return {
    name: INDEX,
    closes: [...older.map((x): [string, number] => [x.d, x.v]), ...rows.map((r): [string, number] => [r[0], r[4]])],
    older,
    ...(wait
      ? {
          proposed: {
            seal: wait.seal,
            list: [
              ...wait.values.map((x) => ({
                ...{
                  text: `${INDEX} on ${fullLabel(x.d)}: ${x.v.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`,
                },
                ...{ source: x.source, url: x.url },
              })),
              ...wait.rates.map(({ x }) => ({
                text: `Deposit rate from ${fullLabel(x.d!)}: ${x.v}%`,
                source: x.source!,
                ...(x.url ? { url: x.url } : {}),
              })),
            ],
          },
        }
      : {}),
  };
}

/** Saves only what the owner has just seen */
export function actWorth(store: Store, now: Date, body: any): string {
  const wait = proposal(store, cairo(now).day);
  if (!wait || typeof body?.confirm !== 'string' || body.confirm !== wait.seal) return 'Not saved.';
  const days = new Set(wait.values.map((x) => x.d));
  if (wait.values.length)
    store.saveIndexOlder(
      [
        ...store.indexOlder().filter((x) => !days.has(x.d)),
        ...wait.values.map(({ d, v, source, url }) => ({ d, v, source, url })),
      ].sort((a, b) => a.d.localeCompare(b.d)),
    );
  if (wait.rates.length) store.changeCycle((f) => wait.rates.forEach((y) => y.save(f)));
  return 'Saved.';
}
