// An invented exchange for the tests of local mode: no real company, no real request
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Eodhd } from '../../local/eodhd.ts';
import { Store } from '../../local/store.ts';

export const KEY = 'invented.key.123';
type Answer = { status?: number; body?: unknown; fail?: boolean };

/** Trading days from Sunday to Thursday up to `last` */
export function days(last: string, count: number) {
  const out: string[] = [];
  for (let x = Date.parse(last + 'T00:00Z'); out.length < count; x -= 864e5)
    if (new Date(x).getUTCDay() < 5) out.unshift(new Date(x).toISOString().slice(0, 10));
  return out;
}
/** Prices in small waves around `base`; `split`: from this day on half the price */
export function bars(last: string, count: number, base: number, volume = 1e6, split = '') {
  return days(last, count).map((date) => {
    const c = +(
      (base + Math.sin(Date.parse(date) / 864e5 / 4) * base * 0.03) /
      (split && date >= split ? 2 : 1)
    ).toFixed(2);
    return { date, open: c, high: +(c * 1.01).toFixed(2), low: +(c * 0.99).toFixed(2), close: c, volume };
  });
}

export function world(watch: string[], now = '2026-12-27T14:00:00Z') {
  const dir = mkdtempSync(join(tmpdir(), 'egx-'));
  const env = join(dir, '.env');
  writeFileSync(env, `EODHD_API_KEY=${KEY}\n`);
  const store = new Store(dir, env);
  if (watch.length) store.saveWatchlist(watch);
  const calls: string[] = [];
  const answers = new Map<string, Answer>();
  const clock = { now: new Date(now) };
  const fetch = async (address: string) => {
    const url = new URL(address);
    const path = url.pathname.replace('/api/', '');
    calls.push(path);
    const a = answers.get(path) ?? (path.startsWith('splits/') ? { body: [] } : { status: 404 });
    if (a.fail) throw new Error('failed: ' + address);
    return new Response(JSON.stringify(a.body ?? {}), { status: a.status ?? 200 });
  };
  const api = new Eodhd(store, fetch, () => clock.now);
  const names = { XAAA: 'Amber Mills', XBBB: 'Blue Quay', XCCC: 'Copper Lane', XDDD: 'Delta Orchard' };
  answers.set('exchange-symbol-list/EGX', { body: Object.entries(names).map(([Code, Name]) => ({ Code, Name })) });
  return { dir, env, store, api, calls, answers, clock };
}
