import type { Holdings } from '../data/types';

/** What the user has chosen by hand, by ticker. true: only watching, false: an own company */
export type Watching = Record<string, boolean>;

/** A company without shares is only watched, unless the user says something else */
export const onlyWatching = (t: string, chosen: Watching, have: Holdings) =>
  Object.hasOwn(chosen, t) && typeof chosen[t] === 'boolean' ? chosen[t] : !((have[t]?.[0] ?? 0) > 0);
