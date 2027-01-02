import { describe, expect, it } from 'vitest';
import { Auto, nextStep } from '../../local/auto.ts';
import { atCairo } from '../../local/calendar.ts';
import { compose, forPhone } from '../../local/compose.ts';
import { loadAll, ownNeeds, splitsToCheck, waiting } from '../../local/load.ts';
import { onlyWatching } from '../../src/calc/watching.ts';
import { bars, world } from '../local/world.ts';

const SHARES = ['XAAA', 'XBBB', 'XCCC', 'XDDD'];
const SUNDAY = '2026-12-27';
const MONDAY = '2026-12-28';
const buy = (n: number) => ({ buy: [{ n, p: 10, d: '2026-01-05' }], div: [] });
type World = ReturnType<typeof world>;
const deliver = (w: World, last: string) => {
  // The companies that are only watched are traded most
  for (const t of w.store.watchlist())
    w.answers.set(`eod/${t}.EGX`, { body: bars(last, 80, 50, t > 'XB' ? 9e6 : 1e6) });
  w.answers.set('eod/EGX30.INDX', { body: bars(last, 80, 9000) });
};
const asked = (w: World, from = 0) =>
  w.store
    .requests()
    .slice(from)
    .map((r) => r.name.replace('prices ', ''));
/** Loaded up to Sunday, now it is Monday evening. XAAA and XDDD have shares. */
async function start(shares = SHARES, settings: object = { trades: { XAAA: buy(5), XDDD: buy(7) } }) {
  const w = world(shares, atCairo(SUNDAY, '18:00').toISOString());
  w.store.saveSymbols(Object.fromEntries(shares.map((t) => [t, t])));
  w.store.changeSettings(settings, SUNDAY);
  deliver(w, SUNDAY);
  for (let i = 0; i < 3 && waiting(w.store, w.clock.now).shares.length; i++) {
    await loadAll(w.store, w.api, w.clock.now);
    w.store.saveRequests([]);
  }
  w.clock.now = atCairo(MONDAY, '18:00');
  return w;
}
const use = (w: World, n: number) =>
  w.store.saveRequests(
    Array.from({ length: n }, () => ({
      ...{ day: MONDAY, at: MONDAY + 'T05:00:00Z', name: 'invented', status: 200 },
    })),
  );

describe('own companies and companies that are only watched', () => {
  it('without shares a company is only watched, and the choice by hand wins', () => {
    expect(onlyWatching('XAAA', {}, {})).toBe(true);
    expect(onlyWatching('XAAA', {}, { XAAA: [0, 0] })).toBe(true);
    expect(onlyWatching('XAAA', {}, { XAAA: [5, 10] })).toBe(false);
    expect(onlyWatching('XAAA', { XAAA: true }, { XAAA: [5, 10] })).toBe(true);
    expect(onlyWatching('XAAA', { XAAA: false }, {})).toBe(false);
    // A damaged choice does not count
    expect(onlyWatching('XAAA', { XAAA: 'no' as unknown as boolean }, {})).toBe(true);
  });
  it('loads own companies first, then the index, then the watched ones', async () => {
    const w = await start();
    deliver(w, MONDAY);
    await loadAll(w.store, w.api, w.clock.now);
    expect(asked(w)).toEqual(['XDDD', 'XAAA', 'EGX30', 'XBBB', 'XCCC']);
  });
  it('a new company without any price does not come before the own ones', async () => {
    const w = await start();
    w.store.saveWatchlist(['XNEW', ...SHARES]);
    deliver(w, MONDAY);
    await loadAll(w.store, w.api, w.clock.now);
    expect(asked(w)).toEqual(['XDDD', 'XAAA', 'EGX30', 'XNEW', 'XBBB', 'XCCC']);
  });
  it('the choice by hand changes the order, and a sold company is only watched', async () => {
    const sold = { ...buy(5), sell: [{ n: 5, p: 12, d: '2026-02-02' }] };
    const w = await start(SHARES, { trades: { XAAA: sold, XDDD: buy(7) }, watching: { XBBB: false, XDDD: true } });
    deliver(w, MONDAY);
    await loadAll(w.store, w.api, w.clock.now);
    expect(asked(w).slice(0, 2)).toEqual(['XBBB', 'EGX30']);
    expect(asked(w).slice(2).sort()).toEqual(['XAAA', 'XCCC', 'XDDD']);
  });
  it('nobody has entered shares: the order is as before, with the index last', async () => {
    const w = await start(SHARES, {});
    deliver(w, MONDAY);
    await loadAll(w.store, w.api, w.clock.now);
    expect(asked(w)).toEqual(['XBBB', 'XCCC', 'XDDD', 'XAAA', 'EGX30']);
  });
  it('a day without new prices costs one request, for an own company', async () => {
    const w = await start();
    await loadAll(w.store, w.api, w.clock.now);
    expect(asked(w)).toEqual(['XDDD']);
  });
  it('few requests are left: the own ones are loaded, the watched ones wait without a failure', async () => {
    const w = await start();
    deliver(w, MONDAY);
    use(w, 16);
    expect(ownNeeds(w.store, w.clock.now)).toBe(3);
    expect(nextStep(w.store, w.api.left(), w.clock.now).why).toBe('go');
    const auto = new Auto(
      w.store,
      w.api,
      () => w.clock.now,
      async () => true,
      () => {},
    );
    await auto.tick();
    expect(asked(w, 16)).toEqual(['XDDD', 'XAAA', 'EGX30', 'XBBB']);
    expect(w.store.auto().tries.at(-1)).toMatchObject({ result: 'new' });
    // Nothing more is tried today, and it is not called a fault
    w.clock.now = atCairo(MONDAY, '20:00');
    await auto.tick();
    expect(asked(w)).toHaveLength(20);
    expect(auto.status().stopped).toBe(false);
    // The next evening brings the missing day too
    w.clock.now = atCairo('2026-12-29', '18:00');
    deliver(w, '2026-12-29');
    await auto.tick();
    expect(
      w.store
        .prices('XCCC')!
        .rows.slice(-2)
        .map((r) => r[0]),
    ).toEqual([MONDAY, '2026-12-29']);
  });
  it('too few for the own ones: the program waits for the next day', async () => {
    const w = await start();
    deliver(w, MONDAY);
    use(w, 18);
    expect(nextStep(w.store, w.api.left(), w.clock.now).why).toBe('requests');
  });
  it('splits are asked for in the same order', async () => {
    const w = await start();
    expect(splitsToCheck(w.store, w.clock.now).slice(0, 2)).toEqual(['XAAA', 'XDDD']);
  });
  it('the iPhone does not get the choice', async () => {
    const w = await start(SHARES, { watching: { XAAA: true } });
    const page = compose(w.store, w.api, w.clock.now);
    expect(JSON.stringify(page)).toContain('"watching"');
    expect(JSON.stringify(forPhone(page))).not.toContain('"watching"');
  });
});
