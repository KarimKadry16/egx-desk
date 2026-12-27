// Local mode with invented companies for the browser tests. Every start has fresh data.
import { fileURLToPath } from 'node:url';
import { localServer } from '../../local/server.ts';
import { bars, world } from './world.ts';

const w = world(['XAAA', 'XBBB', 'XCCC']);
w.answers.set('eod/XAAA.EGX', { body: bars('2026-12-27', 240, 50) });
w.answers.set('eod/XBBB.EGX', { body: bars('2026-12-27', 240, 80, 1e6, '2026-11-10') });
w.answers.set('splits/XBBB.EGX', { body: [{ date: '2026-11-10', split: '2.000000/1.000000' }] });
w.answers.set('eod/XCCC.EGX', { body: bars('2026-12-27', 240, 20, 9000) });
w.answers.set('eod/XDDD.EGX', { body: bars('2026-12-27', 4, 20) });
w.answers.set('eod/EGX30.INDX', { body: bars('2026-12-27', 240, 9000) });
w.store.changeCompany('XAAA', (c) => {
  c.shares = [
    { date: '2026-01-01', shares: 100 },
    { date: '2026-06-01', shares: 200, reason: 'merger' },
  ];
});
const pages = fileURLToPath(new URL('../../dist-local', import.meta.url));
localServer({ store: w.store, api: w.api, pages, now: () => w.clock.now }).listen(+process.argv[2]!, '127.0.0.1');
