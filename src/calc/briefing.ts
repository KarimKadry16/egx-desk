// Which price moves and headlines belong to the short reading lengths. Fixed rules only.
import type { DailyPrices, NewsHeadline } from '../data/types';

export const RULES = { moves: 3, headlines: 5, shortDays: 2, longDays: 7, perCompany: 5 };

/** Days between the headline and today: 0 is today, 1 is yesterday */
export const age = (x: { day: string }, today: string) => (Date.parse(today) - Date.parse(x.day)) / 864e5;
export const recent = <T extends { day: string }>(list: T[], today: string, days: number) =>
  list.filter((x) => age(x, today) < days);

export interface Move {
  t: string;
  /** labels such as "27 Dec" */
  day: string;
  before: string;
  close: number;
  pct: number;
}
/** Last closing price against the one before. Nothing while a split or a large move is not explained. */
export function lastMove(t: string, d: DailyPrices | undefined): Move | null {
  const [a, b] = d?.r.slice(-2) ?? [];
  return !d || d.stop || !a || !b || !(a[3] > 0)
    ? null
    : { t, day: b[0], before: a[0], close: b[3], pct: (b[3] / a[3] - 1) * 100 };
}
/** The largest moves of the newest day, up or down. Moves that round to 0.0% are no moves. */
export const largest = (moves: (Move | null)[], day: string) =>
  moves
    .filter((m): m is Move => m?.day === day && Math.abs(m.pct) >= 0.05)
    .sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))
    .slice(0, RULES.moves);

/**
 * Order: own company in the headline, then the market. An own company only in the text: one headline at most,
 * and only if there is room. If equal: more websites, then the newer one. Every headline after the first
 * about a company must bring in another company.
 */
export function important(list: NewsHeadline[], today: string) {
  const rank = (x: NewsHeadline) => (x.named.length ? 2 : x.market || !x.about.length ? 1 : 0);
  const seen = new Set<string>();
  const sorted = recent(list, today, RULES.shortDays).sort(
    (a, b) => rank(b) - rank(a) || b.links.length - a.links.length || b.at.localeCompare(a.at),
  );
  const news = sorted.filter((x) => {
    if (rank(x) === 1) return true;
    const who = rank(x) === 2 ? x.named : x.about;
    if (who.every((t) => seen.has(t))) return false;
    who.forEach((t) => seen.add(t));
    return true;
  });
  const main = news.filter((x) => rank(x) > 0);
  return [...main, ...news.filter((x) => rank(x) === 0).slice(0, 1)].slice(0, RULES.headlines);
}
