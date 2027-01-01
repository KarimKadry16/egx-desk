// Runs only on the owner's computer: the real figures, read from private/ at run time. Nothing is written there.
import { cpSync, existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { companyFigures } from '../../local/figures.ts';
import { allChecked, choices, fileText, makeFile, readFile } from '../../local/shared.ts';
import { Store } from '../../local/store.ts';

const from = fileURLToPath(new URL('../../private/local/', import.meta.url));

describe.skipIf(!existsSync(join(from, 'figures.json')))('the file with the real figures', () => {
  const dir = mkdtempSync(join(tmpdir(), 'egx-'));
  const store = new Store(dir, join(dir, '.env'));
  for (const x of ['figures', 'checks', 'profiles', 'companies', 'growth', 'settings', 'symbols', 'analysts', 'gems'])
    if (existsSync(join(from, x + '.json'))) cpSync(join(from, x + '.json'), join(dir, 'local', x + '.json'));
  // Only companies of the watchlist can be shared
  cpSync(join(from, '../watchlist.md'), join(dir, 'watchlist.md'));
  const list = choices(store);
  const file = makeFile(
    store,
    list.filter((x) => !x.why).map((x) => x.t),
    '2026-12-30',
  )!;
  const text = fileText(file);

  it('contains every checked company and is accepted', () => {
    // New figures wait for the owner's check; until then such a company is left out, which is right
    expect(list.filter((x) => x.why && !x.why.includes('not marked “Correct” yet'))).toEqual([]);
    expect(readFile(text, '2026-12-30').why).toBe('');
    for (const [t, c] of Object.entries(file.companies)) {
      const { events = [], shares: counts = [] } = store.companies()[t] ?? {};
      const mine = companyFigures({ file: store.figures()[t], checks: store.checks()[t], events, counts });
      const other = companyFigures({ file: c, checks: allChecked(c), events, counts, sender: true });
      const pick = ({ stock: s, missing }: typeof mine) => [
        missing,
        s.eps,
        s.dps,
        s.bv,
        s.ocf,
        s.fcf,
        s.de,
        s.roe,
        s.grow,
        s.count,
        s.last12,
        s.src,
        s.why,
        s.remarks,
      ];
      expect(JSON.stringify(pick(other)) === JSON.stringify(pick(mine))).toBe(true);
    }
  });
  it('contains no growth text, opinion, gem or amount of the owner', () => {
    const s: any = store.settings() ?? {};
    const buys = Object.values<any>(s.trades ?? {}).flatMap((x) => Object.values<any>(x).flat());
    const words = [
      ...Object.values(store.growth()).flatMap((x) => [x.reason, x.risk, x.budget?.text]),
      ...Object.values(store.analysts()).flatMap((x) => x.ratings.flatMap((r) => [r.house, r.link])),
      ...Object.values(store.gems()?.companies ?? {}).map((x) => x.name),
    ].filter((x): x is string => !!x);
    // Never print what was found
    expect(words.filter((x) => text.includes(x)).length).toBe(0);
    expect(buys.filter((b) => text.includes(JSON.stringify(b))).length).toBe(0);
    expect(readFileSync(join(from, 'figures.json'), 'utf8')).toContain('picture');
    expect(text).not.toMatch(/"(picture|growth|rate|risk|trades|hold|price|answer|mine)"/);
  });
});
