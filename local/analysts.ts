// Published opinions of analysts: which ones may be shown, and only after the owner has confirmed them
import type { Analyst, Analysts, SharesCount } from '../src/data/types.ts';
import { addDays, fullLabel } from './calendar.ts';
import type { AnalystFile, Checks, RatingCheck } from './types.ts';

const DAY = /^\d{4}-\d\d-\d\d$/;
const real = (day: string) => DAY.test(day) && !isNaN(Date.parse(day)) && addDays(day, 0) === day;

/** Forums, social media, chats, videos, trading ideas, and data sites that show averages or model values without names */
const NOT_ALLOWED = [
  ...['facebook', 'fb', 'x', 'twitter', 'instagram', 'tiktok', 'reddit', 'linkedin', 'stocktwits', 'youtube', 'youtu'],
  ...['t', 'telegram', 'whatsapp', 'wa', 'tradingview', 'investing', 'stockanalysis', 'marketscreener', 'simplywall'],
  ...['fintel', 'alphaspread', 'arabicstock', 'tipranks', 'morningstar', 'msn'],
];
const UNNAMED = /\b(analysts?|consensus|average|experts?|market|sources?)\b|محللون|المحللين|خبراء/i;

export const ratingId = (r: Analyst) => `rating-${r.house.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${r.date}`;
/** An answer counts only for exactly what the owner saw */
export const ratingSeal = (r: Analyst) =>
  [r.house, r.rating, r.kind, r.target, r.to, r.currency, r.date, r.basis, r.link, r.saw, r.note]
    .map((x) => x ?? '')
    .join('|');

/** Why a rating must not be shown, whatever the owner answered */
export function ratingProblem(r: Analyst, today: string): string {
  if (!r.house?.trim() || UNNAMED.test(r.house)) return 'No bank, broker or research house is named.';
  if (!r.rating?.trim()) return 'The opinion is missing.';
  if (!real(r.date ?? '') || (r.basis != null && !real(r.basis))) return 'The date is missing.';
  if (r.date > today) return 'The date is in the future.';
  let host = '';
  try {
    const url = new URL(r.link);
    if (url.protocol === 'https:') host = url.hostname;
  } catch {
    // not an address
  }
  if (!host) return 'The link is missing.';
  if (NOT_ALLOWED.includes(host.split('.').at(-2) ?? '')) return 'This kind of source is not allowed.';
  if (!['original', 'article'].includes(r.saw)) return 'It is not said whether the original report was seen.';
  const amounts = [r.target, r.to].filter((x) => x != null);
  if (!amounts.every((x) => typeof x === 'number' && x > 0) || (r.to != null && !(r.target! < r.to)))
    return 'The price target cannot be read.';
  if (amounts.length && !r.currency) return 'The currency is missing.';
  return '';
}

type Input = { file?: AnalystFile; checks?: Checks[string]; shares?: SharesCount[]; today: string };

export function companyAnalysts({ file, checks = {}, shares = [], today }: Input) {
  const all = [...(file?.ratings ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const answer = (r: Analyst) => {
    const a = checks[ratingId(r)];
    return a?.seal === ratingSeal(r) ? a.answer : undefined;
  };
  const usable = all.filter((r) => !ratingProblem(r, today));
  // A change of the number of shares with a reason is never a split: older targets are for another company size
  const change = shares.filter((x) => x.reason).at(-1);
  const analysts: Analysts = {
    ...(file && real(file.searched) && file.searched <= today ? { searched: file.searched } : {}),
    list: usable.filter((r) => answer(r) === 'correct'),
    waiting: usable.filter((r) => !answer(r)).length,
    refused: usable.filter((r) => ['wrong', 'unsure'].includes(answer(r) ?? '')).length,
    ...(change
      ? { change: { date: change.date, name: /merger/i.test(change.reason!) ? 'the merger' : 'the share issue' } }
      : {}),
  };
  const items: RatingCheck['items'] = all.map((r) => ({
    ...{ ...r, id: ratingId(r), seal: ratingSeal(r), day: real(r.date) ? fullLabel(r.date) : '–' },
    ...{ problem: ratingProblem(r, today), answer: answer(r) ?? '' },
  }));
  return { analysts, items };
}
