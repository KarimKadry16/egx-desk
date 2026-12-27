import type { Data, Holdings, Stock } from './data/types';
import { ASSUMPTIONS, GROUP_LINES, PLAN, SEARCH } from './settings';

export type ReadLength = '30' | '3' | 'full';

// Everything the visitor enters stays in this browser. The keys start with "egx." and must not change.
function load<T>(key: string, fallback: T): T {
  try {
    const saved = JSON.parse(localStorage.getItem('egx.' + key) ?? 'null');
    // Damaged entries must not stop the page
    if (saved == null || typeof saved !== typeof fallback || Array.isArray(saved) !== Array.isArray(fallback))
      return structuredClone(fallback);
    return saved;
  } catch {
    return structuredClone(fallback);
  }
}

export function createState(data: Data) {
  const state = {
    read: load<ReadLength>('read', '30'),
    watch: load<string[]>('watch', data.DEFAULT),
    asked: load<string[]>('asked', data.ASKED),
    /** companies entered by hand */
    mine: load<Record<string, Stock>>('mine', {}),
    hold: load<Holdings>('hold', data.HOLD),
    assume: { ...ASSUMPTIONS, ...load('assume', {}) },
    type: { ...GROUP_LINES, ...load('type', {}) },
    plan: { ...structuredClone(PLAN), ...load('plan', {}) },
    filter: { ...SEARCH, ...load('filter', {}) },
    /** chosen ticker on the news page, not saved */
    news: 'All',
  };
  const save = (key: Exclude<keyof typeof state, 'news'>) => {
    try {
      localStorage.setItem('egx.' + key, JSON.stringify(state[key]));
    } catch {
      // private windows may not allow saving
    }
  };
  const get = (t: string): Stock | undefined => data.STOCKS[t] || state.mine[t];
  return Object.assign(state, { save, get });
}
export type State = ReturnType<typeof createState>;
/** What every view needs */
export type Context = { data: Data; state: State };
