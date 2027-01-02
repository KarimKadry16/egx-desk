import { isDay } from './real.ts';

const FIRST = '1992-01-01';
/** A complete day that is not in the future */
export const goodDay = (d: string, today: string) => isDay(d) && d >= FIRST && d <= today;
