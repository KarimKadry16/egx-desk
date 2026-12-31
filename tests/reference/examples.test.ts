// Runs only on the owner's computer: no example may have a date or an event of a real company of the watchlist.
// A failure says only which file and which day of the example, never which company.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { CompanyFigures } from '../../local/types.ts';
import type { PriceEvent } from '../../src/calc/prices.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const from = join(root, 'private/local');
const read = (x: string) => JSON.parse(readFileSync(join(from, x + '.json'), 'utf8'));
const DAY = /20\d\d-\d\d-\d\d/g;
/** The last or first day of a quarter belongs to every company */
const common = (d: string) => /-(03-31|06-30|09-30|12-31|01-01|04-01|07-01|10-01)$/.test(d);

// Even a skipped group is prepared by the test program. So nothing is read here, only inside the tests.
describe.skipIf(!existsSync(join(from, 'figures.json')))('the examples', () => {
  const figures = () => Object.values(read('figures') as Record<string, CompanyFigures>);
  const events = () =>
    Object.values(read('companies') as Record<string, { events?: PriceEvent[] }>).flatMap((x) => x.events ?? []);
  const folders = ['recording', 'src/handbook', 'tests/local'];
  const files = folders.flatMap((f) => readdirSync(join(root, f)).map((x) => `${f}/${x}`));
  const text = (f: string) => readFileSync(join(root, f), 'utf8');

  it('have no day on which something happened at a real company', () => {
    const own = [figures().map((x) => [x.reports, x.yearEnd, x.figures.map((f) => f.day)]), events()];
    const trades = JSON.stringify(read('settings').trades ?? {});
    const ratings = JSON.stringify(read('analysts')).match(/"date":\s*"[^"]*"/g) ?? [];
    const real = new Set((JSON.stringify(own) + trades + ratings.join()).match(DAY));
    expect(real.size).toBeGreaterThan(20);
    const same = files.flatMap((f) =>
      [...new Set(text(f).match(DAY))].filter((d) => real.has(d) && !common(d)).map((d) => `${f}: ${d}`),
    );
    expect(same).toEqual([]);
  });
  it('have no real change of a financial year and no real split', () => {
    const recorded = text('recording/own.ts');
    for (const { yearEnd: y } of figures()) {
      if (y) expect(recorded.includes(y.last), 'the same last year').toBe(false);
    }
    const shown = [...recorded.matchAll(/ratio: ([\d.]+)/g)].map((x) => +x[1]!);
    expect(shown.length).toBeGreaterThan(0);
    for (const e of events())
      if ('ratio' in e && e.ratio) expect(shown.includes(e.ratio), 'the same split').toBe(false);
  });
});
