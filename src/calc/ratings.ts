/** A published analyst rating the owner entered by hand. Nothing in it is ever estimated. */
export interface OwnRating {
  rating: string;
  /** price target in EGP, if one was published */
  target: number | null;
  source: string;
  /** "2026-12-24" */
  date: string;
  link: string;
}

/** Older than three calendar months */
export function isOld(date: string, today: string) {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  // The 31st minus three months may not exist: then the last day of that month counts
  const last = new Date(Date.UTC(y, m - 3, 0)).getUTCDate();
  const limit = new Date(Date.UTC(y, m - 4, Math.min(d, last))).toISOString().slice(0, 10);
  return date < limit;
}

/** Checks the form. Returns the rating or what is wrong with it. */
export function readRating(read: (key: string) => string, today: string): OwnRating | string {
  const [rating, target, source, date, link] = ['rating', 'target', 'source', 'date', 'link'].map((k) =>
    read(k).trim(),
  ) as [string, string, string, string, string];
  if (!rating || rating.length > 40) return 'Enter the rating as it was published.';
  if (target && !(+target > 0)) return 'The price target must be a number above 0. Leave it empty if there is none.';
  if (!source || source.length > 80) return 'Enter who published the rating.';
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || isNaN(Date.parse(date))) return 'Enter the date of the rating.';
  if (date > today) return 'The date is in the future.';
  let ok = false;
  try {
    ok = new URL(link).protocol === 'https:';
  } catch {
    // not an address
  }
  if (!ok) return 'Enter the full link to the rating. It must start with https://';
  return { rating, target: target ? +target : null, source, date, link };
}

/** Adds a rating, newest first. The same source and date replaces the old entry. */
export const addRating = (list: OwnRating[], r: OwnRating) =>
  [r, ...list.filter((x) => x.source !== r.source || x.date !== r.date)].sort((a, b) => b.date.localeCompare(a.date));
