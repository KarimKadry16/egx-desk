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

/** The moment of a time in Cairo, also when summer time begins or ends */
export function atCairo(day: string, time: string) {
  const target = Date.parse(`${day}T${time}Z`);
  let at = target;
  for (let i = 0; i < 2; i++) {
    const seen = cairo(new Date(at));
    at += target - Date.parse(`${seen.day}T${seen.time}Z`);
  }
  return new Date(at);
}
/** `closed`: holidays of the exchange that the owner has entered from an official announcement */
export const isTradingDay = (day: string, closed: string[] = []) => weekday(day) <= 4 && !closed.includes(day);
/** This day, or the last trading day before it */
export function tradingDay(day: string, closed: string[] = []) {
  while (!isTradingDay(day, closed)) day = addDays(day, -1);
  return day;
}

/** Last day whose closing prices are final. A weekend or holiday is not skipped here. */
export function lastFinalDay(now: Date) {
  const { day, time } = cairo(now);
  return time >= FINAL_FROM ? day : addDays(day, -1);
}
export const dueDay = (now: Date, closed: string[] = []) => tradingDay(lastFinalDay(now), closed);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-12-24" as "24 Dec" */
export const label = (day: string) => `${+day.slice(8)} ${MONTHS[+day.slice(5, 7) - 1]}`;
/** as "24 Dec 2026" */
export const fullLabel = (day: string) => (day ? `${label(day)} ${day.slice(0, 4)}` : '');
