const MONTHS: Record<string, string> = {
  ...{ Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', Jun: 'June', Jul: 'July' },
  ...{ Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December' },
};
/** "24 Dec" becomes "24 December" */
export const longDay = (d: string) => d.replace(/[A-Z][a-z]{2}/, (m) => MONTHS[m] ?? m);

/** "2026-12-24" as "24 December 2026" */
export const dayText = (d: string) =>
  new Date(d + 'T00:00Z').toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' });

/** A number with n decimals. Missing figures become a dash. */
export const f = (x: number | null | undefined, n = 2) =>
  x == null || !isFinite(x) ? '–' : x.toLocaleString('en-GB', { minimumFractionDigits: n, maximumFractionDigits: n });
/** A percentage with a sign */
export const pc = (x: number) => (x >= 0.05 ? '+' : '') + f(Math.abs(x) < 0.05 ? 0 : x, 1) + '%';

/**
 * Time of a chart label such as "24 Dec 26" or "24 Dec". A label without a year belongs to
 * the last twelve months before `today`, the date of the data.
 */
export function labelTime(label: string, today: string): number {
  if (/ \d{4}$/.test(label)) return Date.parse(label + ' UTC');
  if (/ \d\d$/.test(label)) return Date.parse(label.replace(/ (\d\d)$/, ' 20$1') + ' UTC');
  const now = Date.parse(today + ' UTC');
  const year = new Date(now).getUTCFullYear();
  const time = Date.parse(`${label} ${year} UTC`);
  return time > now ? Date.parse(`${label} ${year - 1} UTC`) : time;
}
