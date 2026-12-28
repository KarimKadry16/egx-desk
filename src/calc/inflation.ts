/** What an amount after one year is worth in today's money; `inf` in % */
export const today = (end: number, inf: number) => end / (1 + inf / 100);
/** What is needed after one year to buy as much as today */
export const needed = (amount: number, inf: number) => amount * (1 + inf / 100);
export const belowInflation = (rate: number | null | undefined, inf: number) => rate != null && rate < inf;

export const isMonth = (x: unknown): x is string => typeof x === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(x);
/** "2026-11" and n months later or earlier */
export function addMonths(month: string, n: number) {
  const all = +month.slice(0, 4) * 12 + +month.slice(5, 7) - 1 + n;
  return `${Math.floor(all / 12)}-${String((all % 12) + 1).padStart(2, '0')}`;
}
/** The figure of November is older than two months from February on. An unreadable month counts as old. */
export const isOldMonth = (month: string, now: string) => !isMonth(month) || addMonths(month, 2) < now.slice(0, 7);
