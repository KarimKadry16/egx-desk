// Loaded into the finished program before it starts (NODE_OPTIONS): an invented exchange instead of the internet.
// Every address the program calls is written down.
import { appendFileSync } from 'node:fs';
import { dueDay } from '../../local/calendar.ts';
import { bars } from '../local/world.ts';

export const KEY = 'invented.key.123';
const names = { XAAA: 'Amber Mills', XBBB: 'Blue Quay', XCCC: 'Copper Lane', XDDD: 'Delta Orchard' };
const last = dueDay(new Date());
const base = { 'XAAA.EGX': 40, 'XBBB.EGX': 80, 'EGX30.INDX': 9000 };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

if (process.env.EGX_TEST_LOG)
  globalThis.fetch = async (address, options) => {
    const url = new URL(address);
    appendFileSync(process.env.EGX_TEST_LOG, JSON.stringify([String(address), options?.body ?? '']) + '\n');
    if (url.host === 'api.github.com') {
      const tag = process.env.EGX_TEST_NEWER;
      return tag ? json({ tag_name: tag }) : json({}, 404);
    }
    if (url.host !== 'eodhd.com') throw new Error('offline');
    if (url.searchParams.get('api_token') !== KEY) return json({}, 401);
    const what = url.pathname.replace('/api/', '');
    if (what === 'exchange-symbol-list/EGX') return json(Object.entries(names).map(([Code, Name]) => ({ Code, Name })));
    if (what.startsWith('splits/')) return json([]);
    const price = base[what.replace('eod/', '')];
    return price ? json(bars(last, 240, price)) : json({}, 404);
  };
