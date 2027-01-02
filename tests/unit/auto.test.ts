import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { actHoliday, Auto, autoStatus, nextStep, suggestion, wanted } from '../../local/auto.ts';
import { atCairo, cairo } from '../../local/calendar.ts';
import { compose } from '../../local/compose.ts';
import type { AutoFile } from '../../local/types.ts';
import { bars, world } from '../local/world.ts';

type World = ReturnType<typeof world>;
const SHARES = ['XAAA', 'XBBB', 'XCCC'];
// Sunday 27 December 2026 is loaded; Monday is the first new day
const SUNDAY = '2026-12-27';
const MONDAY = '2026-12-28';
const deliver = (w: World, last: string, shares = w.store.watchlist(), index = last) => {
  // XBBB is traded most, so it is asked first
  for (const t of shares) w.answers.set(`eod/${t}.EGX`, { body: bars(last, 80, 50, t === 'XBBB' ? 9e6 : 1e6) });
  w.answers.set('eod/EGX30.INDX', { body: bars(index, 80, 9000) });
};
async function start(shares = SHARES) {
  const w = world(shares, atCairo(SUNDAY, '18:00').toISOString());
  w.store.saveSymbols(Object.fromEntries(shares.map((t) => [t, t])));
  let online = true;
  const auto = new Auto(
    w.store,
    w.api,
    () => w.clock.now,
    async () => online,
  );
  deliver(w, SUNDAY);
  await auto.tick();
  w.calls.length = 0;
  /** Lets the program run; returns the Cairo times at which something was asked */
  const run = async (
    from: [string, string],
    to: [string, string],
    change?: (time: string, day: string) => void,
    minutes = 15,
  ) => {
    const asked: string[] = [];
    for (let at = +atCairo(...from); at <= +atCairo(...to); at += minutes * 60e3) {
      w.clock.now = new Date(at);
      const { day, time } = cairo(w.clock.now);
      change?.(time, day);
      const n = w.calls.length;
      await auto.tick();
      if (w.calls.length > n) asked.push(`${day.slice(8)} ${time} ${w.calls.length - n}`);
    }
    return asked;
  };
  const last = (t: string) => w.store.prices(t)?.rows.at(-1)?.[0];
  return { w, auto, run, last, offline: (x: boolean) => (online = !x) };
}
/** Requests of the busiest day, as the provider counts them */
const busiest = (w: World) => {
  const n = new Map<string, number>();
  for (const r of w.store.requests()) n.set(r.day, (n.get(r.day) ?? 0) + 1);
  return Math.max(...n.values());
};

describe('holidays of the exchange, entered by the owner', () => {
  const holiday = (d = MONDAY) => ({ holiday: { d, name: 'Invented holiday', url: 'https://example.com/closed' } });
  it('a holiday costs no request, and no price is called old', async () => {
    const { w, run, last } = await start();
    expect(actHoliday(w.store, w.clock.now, holiday())).toBe('Saved. 28 Dec 2026 does not count as a trading day.');
    const asked = await run(
      [MONDAY, '09:00'],
      ['2026-12-29', '19:00'],
      (time, day) => {
        // From the close of the next trading day on, its own prices are awaited
        if (day === MONDAY || time < '15:00')
          expect(autoStatus(w.store, 20, w.clock.now).old, `${day} ${time}`).toBe('');
        if (day === '2026-12-29' && time === '18:00') deliver(w, '2026-12-29');
      },
      60,
    );
    expect(asked).toEqual(['29 18:00 4']);
    expect(last('XAAA')).toBe('2026-12-29');
    expect(compose(w.store, w.api, w.clock.now).status.auto.closed).toHaveLength(1);
  });
  it('without the entry the prices are called old, and after removing it again too', async () => {
    const { w } = await start();
    w.clock.now = atCairo(MONDAY, '20:00');
    const old = () => compose(w.store, w.api, w.clock.now).status.auto.old;
    expect(old()).toContain('not from 28 Dec 2026');
    actHoliday(w.store, w.clock.now, holiday());
    expect(old()).toBe('');
    expect(actHoliday(w.store, w.clock.now, { open: MONDAY })).toContain('Removed.');
    expect(old()).toContain('not from 28 Dec 2026');
    expect(actHoliday(w.store, w.clock.now, { open: MONDAY })).toBe('Not saved.');
  });
  it('refuses what cannot be a holiday or has no announcement', async () => {
    const { w } = await start();
    const act = (x: object) => actHoliday(w.store, w.clock.now, { holiday: { ...holiday().holiday, ...x } });
    expect(act({ d: '2027-01-01' })).toContain('always closed on Friday');
    expect(act({ d: '2027-02-30' })).toContain('enter a day');
    expect(act({ d: '2020-01-06' })).toContain('enter a day');
    expect(act({ name: ' ' })).toContain('enter the name');
    for (const url of ['', 'http://example.com', 'javascript:alert(1)'])
      expect(act({ url })).toContain('official announcement');
    expect(act({ d: SUNDAY })).toContain('there are prices of 27 Dec 2026');
    expect(act({ d: 5 })).toContain('Not saved');
    expect(w.store.closed()).toEqual([]);
  });
});

describe('automatic loading', () => {
  it('asks with one request, the most traded company, and loads the rest once the day is there', async () => {
    const { w, run, last } = await start();
    const asked = await run([MONDAY, '09:00'], [MONDAY, '23:55'], (time) => time === '19:00' && deliver(w, MONDAY));
    expect(asked).toEqual(['28 18:00 1', '28 19:30 4']);
    expect(w.calls[0]).toBe('eod/XBBB.EGX');
    expect([...SHARES, 'EGX30'].map(last)).toEqual(Array(4).fill(MONDAY));
    expect(w.store.auto().arrivals.at(-1)).toEqual({
      ...{ day: MONDAY, seen: atCairo(MONDAY, '19:30').toISOString() },
      notBefore: atCairo(MONDAY, '18:00').toISOString(),
    });
  });
  it('gives up after four tries in the evening and two the next morning, also over a holiday', async () => {
    const { w, run, last } = await start();
    const asked = await run([MONDAY, '09:00'], ['2026-12-29', '23:55'], (time, day) => {
      if (day === '2026-12-29' && time === '18:00') deliver(w, '2026-12-29');
    });
    expect(asked).toEqual([
      ...['28 18:00 1', '28 19:30 1', '28 21:00 1', '28 22:30 1'],
      ...['29 08:00 1', '29 09:30 1', '29 18:00 4'],
    ]);
    expect(last('XAAA')).toBe('2026-12-29');
  });
  it('finds late prices the next morning', async () => {
    const { w, run, last } = await start();
    const asked = await run([MONDAY, '17:00'], ['2026-12-29', '12:00'], (_, day) => {
      if (day === '2026-12-29') deliver(w, MONDAY);
    });
    expect(asked.slice(4)).toEqual(['29 08:00 4']);
    expect(last('XAAA')).toBe(MONDAY);
  });
  it.each(['02:00', '10:00', '16:30'])('catches up at once after a pause, started at %s', async (time) => {
    const { w, run, last } = await start();
    deliver(w, '2026-12-30');
    expect(await run(['2026-12-31', time], ['2026-12-31', time])).toEqual([`31 ${time} 4`]);
    expect(last('XCCC')).toBe('2026-12-30');
    // The days between are there as well
    expect(w.store.prices('XCCC')!.rows.map((r) => r[0])).toContain(MONDAY);
  });
  it('does not ask on Friday and Saturday if Thursday is there', async () => {
    const { w, run } = await start();
    deliver(w, '2026-12-31');
    await run(['2026-12-31', '18:00'], ['2026-12-31', '18:00']);
    expect(await run(['2027-01-01', '00:00'], ['2027-01-03', '17:55'])).toEqual([]);
    // Plays through three whole days: needs more than the usual 5 seconds on a busy computer
  }, 30_000);
  it('tries the last trading day again on Friday morning, and on Saturday in the morning and in the evening', async () => {
    const { w, run, last } = await start();
    deliver(w, '2026-12-30');
    await run(['2026-12-30', '18:00'], ['2026-12-30', '18:00']);
    const shown: Record<string, string | undefined> = {};
    const asked = await run(['2026-12-31', '17:00'], ['2027-01-03', '17:45'], (time, day) => {
      if (time === '12:00') shown[day] = autoStatus(w.store, w.api.left(), w.clock.now).next;
    });
    expect(asked).toEqual([
      ...['31 18:00 1', '31 19:30 1', '31 21:00 1', '31 22:30 1', '01 08:00 1', '01 09:30 1'],
      ...['02 08:00 1', '02 09:30 1', '02 18:00 1', '02 19:30 1', '03 08:00 1', '03 09:30 1'],
    ]);
    expect(shown).toMatchObject({
      '2027-01-01': '2 Jan 2027, 08:00 Cairo time',
      '2027-01-02': '2 Jan 2027, 18:00 Cairo time',
    });
    expect(last('XAAA')).toBe('2026-12-30');
  }, 30_000);
  it('prices that arrive on Saturday afternoon are there on Saturday evening', async () => {
    const { w, run, last } = await start();
    deliver(w, '2026-12-30');
    await run(['2026-12-30', '18:00'], ['2026-12-30', '18:00']);
    const asked = await run(['2027-01-02', '07:00'], ['2027-01-02', '23:45'], (time) => {
      if (time === '15:00') deliver(w, '2026-12-31');
    });
    expect(asked).toEqual(['02 07:00 1', '02 08:30 1', '02 18:00 4']);
    expect([...SHARES, 'EGX30'].map(last)).toEqual(Array(4).fill('2026-12-31'));
  });
  it('a company without a trade on that day holds nobody up and is asked again only that evening', async () => {
    const { w, run, last } = await start();
    deliver(w, MONDAY, ['XAAA', 'XBBB']);
    const asked = await run([MONDAY, '18:00'], ['2026-12-29', '17:00']);
    expect(asked).toEqual(['28 18:00 4', '28 19:30 1', '28 21:00 1', '28 22:30 1']);
    expect([last('XAAA'), last('XCCC')]).toEqual([MONDAY, SUNDAY]);
  });
  it('an index that is a day ahead does not count as arrived', async () => {
    const { w, run, last } = await start();
    deliver(w, SUNDAY, SHARES, MONDAY);
    const asked = await run([MONDAY, '18:00'], [MONDAY, '19:30']);
    expect(asked[0]).toBe('28 18:00 1'); // without a new company the index is not needed
    expect(last('XAAA')).toBe(SUNDAY);
    expect(w.store.auto().arrivals.filter((x) => x.day === MONDAY)).toEqual([]);
  });
  it('never sends more than 20 requests a day, whatever happens', async () => {
    const many = Array.from({ length: 16 }, (_, i) => 'XT' + String.fromCharCode(65 + i) + 'A');
    const { w, run } = await start(many);
    const change = (time: string, day: string) => {
      if (time === '21:00') deliver(w, day);
      if (time === '09:00') w.answers.set('eod/XTBA.EGX', { status: 500 });
    };
    await run([MONDAY, '00:00'], ['2026-12-31', '23:30'], change, 30);
    expect(busiest(w)).toBeLessThanOrEqual(20);
    // Sixteen companies over many days: slow on a busy computer
  }, 30_000);
  it('does not start a load that cannot be finished', async () => {
    const { w, auto, run } = await start();
    w.clock.now = atCairo(MONDAY, '18:00');
    const day = w.clock.now.toISOString().slice(0, 10);
    w.store.saveRequests(Array.from({ length: 17 }, () => ({ day, at: '', name: '', status: 200 })));
    expect(await run([MONDAY, '18:00'], [MONDAY, '18:30'])).toEqual([]);
    expect(auto.status()).toMatchObject({ stopped: true, last: '27 Dec 2026' });
    expect(auto.status().text).toContain('Not enough free requests');
  });
  it('loads nothing by itself when switched off', async () => {
    const { w, auto, run } = await start();
    w.store.changeAuto((a) => (a.on = false));
    expect(await run([MONDAY, '18:00'], [MONDAY, '23:00'])).toEqual([]);
    expect(auto.status()).toMatchObject({ on: false, stopped: true });
  });
  it('one load at a time', async () => {
    const { w, auto } = await start();
    deliver(w, MONDAY);
    w.clock.now = atCairo(MONDAY, '18:00');
    await Promise.all([auto.tick(), auto.tick()]);
    expect(w.calls).toHaveLength(4);
  });
});

describe('Cairo time', () => {
  // Egypt changed to summer time on 24 April 2026 and back at the end of 29 October 2026
  it.each([
    ['2026-04-23', '16:00'],
    ['2026-04-26', '15:00'],
    ['2026-10-29', '15:00'],
    ['2026-11-01', '16:00'],
  ])('18:00 on %s is %s in Greenwich', (day, utc) => {
    expect(atCairo(day, '18:00').toISOString()).toBe(`${day}T${utc}:00.000Z`);
    expect(wanted(new Date(`${day}T${utc}:00Z`), '18:00', [])).toBe(day);
    expect(wanted(new Date(Date.parse(`${day}T${utc}:00Z`) - 60e3), '18:00', [])).not.toBe(day);
  });
});

describe('a stop is said clearly', () => {
  const at = async (time: string, change: (x: Awaited<ReturnType<typeof start>>) => void) => {
    const x = await start();
    change(x);
    await x.run([MONDAY, time], [MONDAY, time]);
    return { ...x, s: x.auto.status() };
  };
  it('without internet no request is used, and it goes on as soon as there is one', async () => {
    const x = await at('18:00', (x) => x.offline(true));
    expect(x.w.calls).toEqual([]);
    expect(x.s.text).toContain('Automatic loading has stopped. This computer has no connection');
    expect(x.s.old).toBe(
      'Old prices: your companies are from 27 Dec 2026, not from 28 Dec 2026. Automatic loading has stopped.',
    );
    x.offline(false);
    deliver(x.w, MONDAY);
    await x.run([MONDAY, '18:05'], [MONDAY, '18:05']);
    expect(x.auto.status()).toMatchObject({ stopped: false, old: '', last: '28 Dec 2026' });
  });
  it('with a refused key, without a key, and with a damaged file', async () => {
    const refused = await at('18:00', (x) => x.w.answers.set('eod/XBBB.EGX', { status: 403 }));
    expect(refused.s.text).toContain('EODHD did not accept the key');
    expect(refused.s.next).toBe('28 Dec 2026, 19:30 Cairo time');
    const none = await at('18:00', (x) => writeFileSync(x.w.env, ''));
    expect(none.s.text).toContain('No EODHD key');
    const damaged = await start();
    writeFileSync(join(damaged.w.dir, 'local/prices/XBBB.json'), '{');
    await damaged.run([MONDAY, '18:00'], [MONDAY, '18:00']);
    expect(damaged.auto.fault).toContain('prices/XBBB.json is damaged');
  });
  it('if one company fails, the others load, and the reason is shown until it works', async () => {
    const x = await at('18:00', (x) => {
      deliver(x.w, MONDAY);
      x.w.answers.set('eod/XCCC.EGX', { status: 500 });
    });
    expect(x.last('XAAA')).toBe(MONDAY);
    expect(x.s.text).toContain('XCCC: EODHD answered with error 500.');
    deliver(x.w, MONDAY);
    await x.run([MONDAY, '19:30'], [MONDAY, '19:30']);
    expect(x.auto.status()).toMatchObject({ stopped: false });
  });
  it('old prices are called old on every page, and a normal wait says why', async () => {
    const x = await at('17:00', () => {});
    expect(x.s).toMatchObject({ stopped: false, next: '28 Dec 2026, 18:00 Cairo time' });
    expect(x.s.old).toContain('Today’s prices usually arrive in the evening.');
    await x.run([MONDAY, '18:00'], [MONDAY, '18:00']);
    expect(x.auto.status().old).toContain('At the last look, 28 Dec 2026, 18:00 Cairo time, there were no newer ones.');
    expect(compose(x.w.store, x.w.api, x.w.clock.now).status.auto.old).toContain('Old prices');
    // Before the close nothing is missing
    expect(autoStatus(x.w.store, 20, atCairo(MONDAY, '14:00')).old).toBe('');
  });
  it('a new user without prices sees no alarm about old prices', () => {
    const w = world(['XAAA']);
    expect(autoStatus(w.store, 20, w.clock.now).old).toBe('');
    expect(nextStep(w.store, 20, w.clock.now).why).toBe('go');
    expect(nextStep(world([]).store, 20, w.clock.now).why).toBe('empty');
  });
});

describe('a better time after two weeks', () => {
  const file = (times: (string | null)[], first = '18:00'): AutoFile => ({
    ...{ on: true, first, tries: [] },
    arrivals: times.map((t, i) => {
      const day = `2026-12-${String(i + 1).padStart(2, '0')}`;
      const next = `2026-12-${String(i + 2).padStart(2, '0')}`;
      return t
        ? { day, seen: atCairo(day, t).toISOString() }
        : { day, seen: atCairo(next, '08:00').toISOString(), notBefore: atCairo(day, '22:30').toISOString() };
    }),
  });
  it('is suggested only from ten noted days on', () => {
    expect(suggestion(file(Array(9).fill('19:30')))).toEqual({ days: 9 });
    expect(suggestion(file([...Array(8).fill('19:31'), '21:00', null]))).toMatchObject({ days: 10, time: '19:30' });
  });
  it('says so if the time fits, or if the prices come only the next day', () => {
    const fits = suggestion(file(Array(10).fill('18:00')));
    expect(fits.time).toBeUndefined();
    expect(fits.text).toContain('The first try at 18:00 fits.');
    const late = suggestion(file([...Array(5).fill('19:30'), ...Array(5).fill(null)]));
    expect(late.time).toBeUndefined();
    expect(late.text).toContain('came only after the evening');
  });
  it('ignores days on which nobody looked in the evening', () => {
    const a = file(Array(10).fill('18:00'));
    a.arrivals[0] = { day: '2026-12-01', seen: atCairo('2026-12-03', '09:00').toISOString() };
    expect(suggestion(a)).toEqual({ days: 9 });
  });
});
