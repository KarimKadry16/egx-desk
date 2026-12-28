// Local mode: brings settings saved in the browser into the file, and saves every change there
import type { Settings } from './state';

/** Name in the browser: what it is called on the page. Only these can make a difference worth a question. */
const PARTS = {
  ...{ hold: 'holdings and purchase prices', assume: 'limits and valuation settings', plan: 'planner' },
  ...{ type: 'lines for growth and income', filter: 'search filter', mine: 'figures entered by hand' },
} as const;
type Part = keyof typeof PARTS;
const KEYS = [...(Object.keys(PARTS) as Part[]), 'read', 'asked'] as const;
const SETTLED = 'egx-settled';

const plain = (x: unknown): string =>
  JSON.stringify(x, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );

/** Everything this browser has saved. Damaged entries are left out and stay where they are. */
export function browserSettings(store: Pick<Storage, 'getItem'>): Partial<Settings> {
  const out: Record<string, unknown> = {};
  for (const k of KEYS) {
    try {
      const x = JSON.parse(store.getItem('egx.' + k) ?? 'null');
      const kind = k === 'read' ? 'string' : 'object';
      if (x != null && typeof x === kind && Array.isArray(x) === (k === 'asked')) out[k] = x;
    } catch {
      // damaged entry
    }
  }
  return out;
}

/** Compares browser and file: take: no file yet. ask: both exist and differ, with the names of the parts. */
export function compare(browser: Partial<Settings>, file: Partial<Settings> | null, settled: boolean) {
  if (settled || !Object.keys(browser).length) return { step: 'none' as const, parts: [] };
  if (!file) return { step: 'take' as const, parts: [] };
  const parts = (Object.keys(PARTS) as Part[])
    // Purchases entered since then replace the old holdings
    .filter((k) => !(k === 'hold' && file.trades))
    .filter((k) => browser[k] !== undefined && plain(browser[k]) !== plain(file[k]))
    .map((k) => PARTS[k]);
  return { step: parts.length ? ('ask' as const) : ('none' as const), parts };
}
export const isSettled = () => localStorage.getItem(SETTLED) === '1';
export const settle = () => localStorage.setItem(SETTLED, '1');

/**
 * Sends changes one after the other and tries again until they are saved.
 * `send` returns true when the file was written; `tell` shows or hides the warning.
 */
export function saver(send: (changes: Partial<Settings>) => Promise<boolean>, tell: (failed: boolean) => void) {
  let waiting: Partial<Settings> = {};
  let running: Promise<void> | null = null;
  async function run() {
    while (Object.keys(waiting).length) {
      const now = waiting;
      waiting = {};
      const ok = await send(now).catch(() => false);
      tell(!ok);
      if (ok) continue;
      waiting = { ...now, ...waiting };
      await new Promise((r) => setTimeout(r, 2000));
    }
    running = null;
  }
  return (changes: Partial<Settings>) => {
    // A copy, because the page goes on changing its own object
    waiting = { ...waiting, ...structuredClone(changes) };
    running ??= run();
  };
}
