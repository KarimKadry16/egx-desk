// Dates of the Egyptian exchange. It trades from Sunday to Thursday and closes at 14:30 in Cairo.

/** Prices of a day count only from this time on, half an hour after the close */
export const FINAL_FROM = '15:00';

export function cairo(now: Date) {
  const text = now.toLocaleString('sv-SE', { timeZone: 'Africa/Cairo' });
  return { day: text.slice(0, 10), time: text.slice(11, 16) };
}
export const addDays = (day: string, n: number) =>
  new Date(Date.parse(day + 'T00:00Z') + n * 864e5).toISOString().slice(0, 10);
const weekday = (day: string) => new Date(day + 'T00:00Z').getUTCDay();

/** Last day whose closing prices are final. Public holidays are not known here. */
export function lastFinalDay(now: Date) {
  const { day, time } = cairo(now);
  return time >= FINAL_FROM ? day : addDays(day, -1);
}
export function dueDay(now: Date) {
  let day = lastFinalDay(now);
  while (weekday(day) > 4) day = addDays(day, -1);
  return day;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-12-24" as "24 Dec" */
export const label = (day: string) => `${+day.slice(8)} ${MONTHS[+day.slice(5, 7) - 1]}`;
/** as "24 Dec 2026" */
export const fullLabel = (day: string) => (day ? `${label(day)} ${day.slice(0, 4)}` : '');
