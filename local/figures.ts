// Figures from the companies' own reports. Only figures the owner has marked as correct are used.
import { sharesChanged, splitFactor, type PriceEvent } from '../src/calc/prices.ts';
import { above } from '../src/calc/scores.ts';
import type { Inside, Need, ReportNote, ReportRow, SharesCount, Stock } from '../src/data/types.ts';
import { addDays, fullLabel } from './calendar.ts';
import type { Answer, Checks, CompanyCheck, CompanyFigures, Figure, FigureKey, GrowthFile, YearEnd } from './types.ts';

/** What each figure is called and what it means, in simple words */
const NAMES: Record<FigureKey, [name: string, meaning: string]> = {
  profit: ['Profit', 'What was left for the owners of the company after all costs and taxes.'],
  profitBefore: ['Profit, one year earlier', 'The same figure for the same period one year earlier.'],
  eps: ['Earnings per share', 'The part of the profit that belongs to one share, as the company reports it.'],
  epsBefore: ['Earnings per share, one year earlier', 'The same figure for the same period one year earlier.'],
  equity: ['Equity', 'What belongs to the owners: everything the company has minus everything it owes.'],
  shares: ['Number of shares', 'How many shares the company has issued.'],
  capital: [
    'Number of shares, calculated',
    'The report prints no number of shares. The issued capital divided by the value of one share gives it.',
  ],
  dps: ['Dividend per share', 'Cash paid to the owner of one share.'],
  revenue: ['Revenue', 'What the company sold in the period, before any costs.'],
  cash: ['Cash from operations', 'Cash that the daily business brought in.'],
  invest: ['Investments', 'Cash spent on machines, buildings and software. Enter it without a minus sign.'],
  interest: [
    'Interest received',
    'Cash from deposits and treasury bills. The report counts it under investments. It is added to the free cash flow.',
  ],
  debt: ['Debt', 'Loans and bank credit, the same for every company. Lease obligations are shown separately.'],
  liquid: ['Cash and bank deposits', 'Money the company can use at once.'],
  staff: [
    'Part of the profit for employees and the board',
    'This part does not belong to the shareholders. It is deducted from the earnings per share.',
  ],
  staffIn: [
    'Paid to employees and the board, already taken off',
    'The report has already taken this money off the cash from operations. It is shown here as proof, and is not subtracted a second time.',
  ],
  paidOut: [
    'Total profit paid out',
    'The dividend together with the part for employees and the board. The dividend is subtracted to find that part.',
  ],
  deducted: [
    'Payouts already deducted from the equity',
    'The report has already taken the dividend and the other payouts out of the equity. They are added back, so that the equity can be compared with other companies.',
  ],
  interestIn: [
    'Interest received, already included',
    'The report counts it inside the cash from operations. It is shown here as proof, and is not added a second time.',
  ],
  leases: [
    'Lease obligations',
    'Rent the company must still pay under its lease contracts. Shown separately: it is not a part of the debt, for any company.',
  ],
  gain: [
    'One-off gain from selling fixed assets',
    'Before tax. It comes from selling buildings, land or machines, not from the daily business, and may not come again.',
  ],
  gainBefore: ['One-off gain, one year earlier', 'The same figure for the same period one year earlier.'],
  rateAverage: [
    'Exchange rate, average of the period',
    'Value of one Egyptian pound in the currency of the report. It is used for profit and cash flow.',
  ],
  rateEnd: [
    'Exchange rate, last day of the period',
    'Value of one Egyptian pound in the currency of the report. It is used for equity, debt and cash.',
  ],
  profitPlain: [
    'Profit without one-off items',
    'Stated by the company itself. It is used for the growth score, instead of the printed profit.',
  ],
};
const moneyName = (code: string) => ({ USD: 'US dollars', EUR: 'euros' })[code] ?? code;
const UNITS: Record<number, string> = { 0.01: 'piasters', 1: '', 1000: 'thousand', 1e6: 'million', 1e9: 'billion' };
const DAY = /^\d{4}-\d\d-\d\d$/;

/** A yearly report comes two to four months after the end of the year. Later than this, a newer one is due. */
const OLD_MONTHS = 15;
const months = (from: string, to: string) =>
  (+to.slice(0, 4) - +from.slice(0, 4)) * 12 + +to.slice(5, 7) - +from.slice(5, 7);

/** First and last day of a period that is exactly 12 months long, or nothing. Periods are added and subtracted. */
function twelveMonths(plus: Figure[], minus: Figure[]) {
  const next = (day: string) => new Date(Date.parse(day) + 864e5).toISOString().slice(0, 10);
  const ends = new Map<string, number>();
  const add = (day: string, x: number) => ends.set(day, (ends.get(day) ?? 0) + x);
  for (const [list, x] of [[plus, 1] as const, [minus, -1] as const])
    for (const f of list) {
      if (!DAY.test(f.from ?? '') || !DAY.test(f.day)) return;
      add(f.from!, x);
      add(next(f.day), -x);
    }
  // A complete chain leaves one beginning and one end
  const left = [...ends].filter(([, x]) => x).sort((a, b) => a[0].localeCompare(b[0]));
  const [a, b] = left;
  if (left.length !== 2 || a![1] !== 1 || months(a![0], b![0]) !== 12 || a![0].slice(8) !== b![0].slice(8)) return;
  return { from: a![0], to: new Date(Date.parse(b![0]) - 864e5).toISOString().slice(0, 10) };
}

/** Figures of a whole year. The dividend and payouts have the day of the payment, equity and debt are of one day. */
const OF_THE_YEAR: FigureKey[] = [
  'profit',
  'profitPlain',
  'eps',
  'revenue',
  'cash',
  'invest',
  'interest',
  'interestIn',
  'staff',
  'staffIn',
  'rateAverage',
];
/** Why a figure must not stand for the last full year: a short period, or another year than the profit */
function wrongPeriod(c: CompanyFigures, f: Figure): string {
  if (f.newer) return '';
  const year = c.figures.find((x) => x.key === 'profit' && !x.newer);
  if (OF_THE_YEAR.includes(f.key)) {
    if (f.from && !twelveMonths([f], [])) return 'The period is not a full year, so it is not used.';
    if (c.yearEnd && f.key === 'profit' && !f.from)
      return 'The company changed its year-end, so the first day of the period is needed.';
    if (year && f.day !== year.day) return 'The figure is not from the same year as the profit.';
  }
  if (year && /^(profit|eps)Before$/.test(f.key) && months(f.day, year.day) !== 12)
    return 'The figure is not from the year before.';
  return '';
}
/** The change is only used if its days fit together and it has an official source */
export function yearEnd(c?: CompanyFigures): YearEnd | undefined {
  const y = c?.yearEnd;
  if (
    !y ||
    ![y.last, y.short?.from, y.short?.to, y.next?.from, y.next?.to, y.published].every((d) => DAY.test(d ?? ''))
  )
    return;
  const fits = y.short.from === addDays(y.last, 1) && y.next.from === addDays(y.short.to, 1);
  const full = !!twelveMonths([{ from: y.next.from, day: y.next.to } as Figure], []);
  return fits && full && y.short.to > y.short.from && /^https:\/\//.test(y.source?.[1] ?? '') ? y : undefined;
}

export const figureId = (f: Figure) => (f.newer ? 'new-' : '') + (f.part ? f.part + '-' : '') + f.key;
/** An answer counts only for exactly what the owner saw */
export const seal = (c: CompanyFigures, f: Figure) =>
  [f.printed, f.unit, f.currency ?? '', f.day, f.page, c.reports[f.report]?.url, ...(f.divide ? [f.divide] : [])].join(
    '|',
  );
const amount = (f: Figure) =>
  (f.printed.split(' + ').reduce((sum, x) => sum + +x.replace(/,/g, ''), 0) * f.unit) / (f.divide ?? 1);

/** Why a figure must not be used, whatever the owner answered */
export function unusable(c: CompanyFigures, f: Figure): string {
  const r = c.reports[f.report];
  if (!r) return 'No source is given.';
  if (r.kind === 'press') return 'Only found in a press report, so it is not used.';
  if (!['statement', 'decision'].includes(r.kind)) return 'The source is not an official document.';
  if (!/^https:\/\//.test(r.url) || !DAY.test(r.published) || !DAY.test(f.day) || !(f.page > 0))
    return 'Source, page or date is missing.';
  if (
    !f.printed.split(' + ').every((x) => /^-?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(x)) ||
    !(f.unit in UNITS) ||
    !Object.hasOwn(NAMES, f.key)
  )
    return 'The figure cannot be read.';
  if (f.key === 'capital' && !f.divide) return 'The value of one share is missing.';
  if (f.divide != null && !(f.key === 'capital' && f.divide > 0)) return 'The figure cannot be read.';
  if (RATES.includes(f.key) && !(amount(f) > 0 && f.currency !== 'EGP')) return 'The figure cannot be read.';
  if (f.fresh && f.key !== 'shares') return 'The figure cannot be read.';
  if (f.key !== 'shares' && !f.currency) return 'The currency is missing.';
  return wrongPeriod(c, f);
}

const big = (x: number) => {
  const [n, word] = Math.abs(x) >= 1e9 ? [x / 1e9, ' billion'] : Math.abs(x) >= 1e6 ? [x / 1e6, ' million'] : [x, ''];
  return (x < 0 ? '-' : '') + Math.abs(n).toLocaleString('en-GB', { maximumFractionDigits: word ? 3 : 2 }) + word;
};
/** Figures per share: two decimals, or three if the report prints them */
const digits = (f: Figure) =>
  Math.max(2, Math.min(3, (f.printed.split('.')[1]?.length ?? 0) + (f.unit === 0.01 ? 2 : 0)));
const PER_SHARE: FigureKey[] = ['eps', 'epsBefore', 'dps'];
const RATES: FigureKey[] = ['rateAverage', 'rateEnd'];
/** Of one day, not of a period */
const OF_ONE_DAY: FigureKey[] = ['equity', 'debt', 'leases', 'liquid', 'deducted'];
/** Income tax of companies in Egypt, for a one-off gain whose own tax the report does not print */
export const TAX = 0.225;
const show = (f: Figure) =>
  RATES.includes(f.key)
    ? `EGP 1 = ${f.currency} ${f.printed}, so ${f.currency} 1 is about EGP ${(1 / amount(f)).toFixed(2)}`
    : PER_SHARE.includes(f.key)
      ? `${f.currency} ${amount(f).toFixed(digits(f))}`
      : total(f);
const total = (f: Figure) =>
  f.divide
    ? `${amount(f).toLocaleString('en-GB', { maximumFractionDigits: 0 })} shares, calculated: the capital divided by ${f.currency} ${f.divide} a share`
    : `${f.currency ? f.currency + ' ' : ''}${big(amount(f))}`;
const dayMonth = (day: string) => fullLabel(day).slice(0, -5);
const off = (a: number, b: number) => Math.abs(a / b - 1);
const pct = (x: number) => (x * 100).toFixed(1) + '%';

const RISK_LATER = 'Not assessed yet. It follows together with the growth rate.';
const NO_CHAIN = 'The periods for the last 12 months do not fit together, so this P/E is not shown.';

type Input = {
  file?: CompanyFigures;
  checks?: Checks[string];
  events: PriceEvent[];
  counts: SharesCount[];
  /** why prices and figures cannot be compared at the moment */
  stop?: string;
  /** number of shares from another place, only to compare */
  cross?: number;
  /** the growth rate the owner has approved */
  growth?: GrowthFile;
  /** the figures come from a file and were checked by somebody else */
  sender?: boolean;
  /** to mark old figures */
  today?: string;
};
type Result = {
  /** figures per share, adjusted for splits, so that they fit today's price */
  stock: Partial<Stock>;
  /** why nothing is calculated */
  missing: string;
  check?: Omit<CompanyCheck, 't' | 'name'>;
};

export function companyFigures({
  file,
  checks = {},
  events,
  counts,
  stop,
  cross,
  today = '',
  growth,
  sender,
}: Input): Result {
  const answer = (f: Figure): Answer | undefined => {
    const a = checks[figureId(f)];
    return file && a?.seal === seal(file, f) ? a.answer : undefined;
  };
  const list = file?.figures ?? [];
  const usable = (f: Figure) => !unusable(file!, f) && answer(f) === 'correct';
  const find = (key: FigureKey, newer = false) => list.find((f) => f.key === key && !!f.newer === newer && !f.part);
  const good = (key: FigureKey, newer = false) => {
    const f = find(key, newer);
    return f && usable(f) ? f : undefined;
  };
  const num = (key: FigureKey) => {
    const f = good(key);
    return f && amount(f);
  };
  /** Shares after a split, for a figure from before it */
  const factor = (f: Figure) => splitFactor(f.day, events);

  // A real split is taken into account; any other change above 5% stops the valuation
  const base = good('shares') ?? good('capital');
  const later = good('shares', true) ?? good('capital', true);
  const all = [...counts, ...(later ? [{ date: later.day, shares: amount(later) }] : [])].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  // New shares after the last report stop the comparison however few they are, also before the owner has checked them
  const fresh = list.find(
    (f) => f.fresh && !unusable(file!, f) && answer(f) !== 'wrong' && !(base && base.day >= f.day),
  );
  const then = base && amount(base) * factor(base);
  const changed =
    sharesChanged(all, base && { date: base.day, shares: amount(base) }, events) ??
    (fresh && {
      change: then ? ((amount(fresh) * factor(fresh)) / then - 1) * 100 : undefined,
      ...{ date: fresh.day, reason: 'new shares' },
    });

  const shares = base && amount(base) * factor(base);
  const newest = later && (!base || later.day >= base.day) ? later : base;
  const epsFigure = good('eps');
  const profit = num('profit');
  // All companies on the same basis: equity before the profit of the year is paid out
  const ownEquity = num('equity');
  const deducted = num('deducted');
  const addBack = ownEquity != null && deducted != null && deducted > 0;
  const equity = addBack ? ownEquity + deducted : ownEquity;
  const before = num('profitBefore');
  const paid = good('dps');
  const per = (x?: number) => (x != null && shares ? x / shares : undefined);
  // The company's own figure comes first. If it exists but is not confirmed, nothing replaces it.
  const ownEps = epsFigure ? amount(epsFigure) / factor(epsFigure) : find('eps') ? undefined : per(profit);
  const dps = paid && amount(paid) / factor(paid);
  // All companies on the same basis: without the part of the profit for employees and the board
  const allPaidOut = num('paidOut');
  const staff = num('staff') ?? (allPaidOut != null && dps != null && shares ? allPaidOut - dps * shares : undefined);
  const deduct = staff != null && profit != null && staff > 0 && staff < profit;
  const eps = ownEps != null && deduct ? per(profit - staff) : ownEps;
  const calculated = eps !== ownEps;
  const staffWaits = eps != null && !calculated && !!(find('staff') ?? find('paidOut'));
  const bv = per(equity);
  const [cash, invest, debt] = [num('cash'), num('invest'), num('debt')];
  const ocf = per(cash);
  // Some reports count the interest received inside the cash from operations already. Then nothing is added.
  const inside = find('interestIn');
  const received = num(inside ? 'interestIn' : 'interest');
  const interest = inside ? (received == null ? undefined : 0) : received;
  // Some reports take the payments to employees and the board off the cash from operations already. Then nothing is subtracted.
  const staffInside = find('staffIn');
  const taken = num('staffIn');
  const staffOff = !!staffInside && taken != null && taken > 0;
  const minus = staffInside && taken == null ? undefined : staffOff ? 0 : staffWaits ? undefined : deduct ? staff : 0;
  // One definition everywhere: with interest received once, without the part for employees and the board, also once
  const fcf =
    cash != null && invest != null && interest != null && minus != null
      ? per(cash + interest - invest - minus)
      : undefined;
  const epsDigits = epsFigure && !calculated ? digits(epsFigure) : 2;
  const dpsDigits = paid ? digits(paid) : 2;
  const foreign = list.find((f) => usable(f) && !RATES.includes(f.key) && f.currency && f.currency !== 'EGP');

  const inDollars = foreign
    ? `The company reports in ${foreign.currency}. ${
        list.some((f) => RATES.includes(f.key) && usable(f))
          ? 'The values in pounds, with the rates printed in its report, are only for information.'
          : 'An exchange rate with a source is needed first.'
      }`
    : '';
  const missing = changed
    ? `Not reliable yet: the number of shares changed${changed.change == null ? '' : ` by ${changed.change.toFixed(Math.abs(changed.change) < 9.5 ? 1 : 0)}%`} on ${fullLabel(changed.date)}${changed.reason ? ` (${changed.reason})` : ''}. The company figures must include this first.${foreign ? ` ${inDollars}` : ''}`
    : !list.length
      ? 'No checked company figures yet. They will come from the companies’ own reports.'
      : foreign
        ? inDollars
        : eps == null && bv == null && dps == null
          ? 'The company figures wait for your check on the page “Check figures”.'
          : stop
            ? `${stop} Until then the figures per share may not fit the price.`
            : '';

  const short = [
    ...(foreign ? [`its reports are in ${moneyName(foreign.currency!)}`] : []),
    ...(changed ? [`the number of shares changed on ${fullLabel(changed.date)}, after its last report`] : []),
  ].join(', and ');
  /** Which figure is missing, and what the owner has to do. Nothing if all can be used. */
  const need = (...keys: [FigureKey, boolean?][]) => {
    for (const [key, newer = false] of keys) {
      if (good(key, newer)) continue;
      const f = find(key, newer);
      const name = `“${NAMES[key][0]}”`;
      if (!f) return `${name} is not among the figures taken from its reports`;
      const wrong = unusable(file!, f);
      if (wrong) return `${name} cannot be used: ${wrong[0]!.toLowerCase()}${wrong.slice(1).replace(/\.$/, '')}`;
      return answer(f)
        ? `you marked ${name} (${f.period}) as not correct`
        : `please check ${name} (${f.period}, page ${f.page}) on the page “Check figures”`;
    }
    return undefined;
  };

  const source = (): Pick<Stock, 'src' | 'why'> => {
    const facts = (x?: number) => (dps && x && x > 0 ? `${((dps / x) * 100).toFixed(0)}%` : '');
    if (dps == null) return { src: 'Not known yet', why: 'No confirmed dividend.' };
    if (dps === 0) return { src: 'No dividend', why: 'The company paid no dividend.' };
    if (file!.bank)
      return eps == null
        ? { src: 'Not known yet', why: 'The earnings are not confirmed.' }
        : !above(dps, eps)
          ? { src: 'Operational', why: `The dividend is ${facts(eps)} of the earnings per share of the year.` }
          : { src: 'Reserves', why: 'The dividend is higher than the earnings of the year.' };
    if (fcf != null && !above(dps, fcf))
      return above(dps, fcf - per(received)!)
        ? {
            src: 'Mixed',
            why: `Free cash flow covers the dividend only together with the interest received (EGP ${per(received)!.toFixed(2)} a share). The rest comes from operations.`,
          }
        : {
            src: 'Operational',
            why:
              dps > fcf
                ? `Free cash flow is practically equal to the dividend (${((fcf / dps) * 100).toFixed(1)}% of it).`
                : 'Free cash flow covers the dividend.',
          };
    if (ocf == null || fcf == null)
      return { src: 'Not known yet', why: 'The cash flow, with investments and interest received, is not confirmed.' };
    if (!above(dps, ocf))
      return {
        src: 'Operational, but not covered after investment',
        why: `Cash from operations covers the dividend, but free cash flow does not${fcf > 0 ? `: it is ${((fcf / dps) * 100).toFixed(0)}% of the dividend` : ''}. Investments${deduct && !staffOff ? ' and the part of the profit for employees and the board are' : ' are'} deducted from it.`,
      };
    return {
      src: 'Not covered by cash flow',
      why: 'Asset sales, debt or reserves may have filled the gap. The reports show which.',
    };
  };

  const sourceOf = (f: Figure): [string, string] => {
    const r = file!.reports[f.report];
    return [`${r?.title ?? 'No source'}, page ${f.page}`, r?.url ?? ''];
  };
  /** In pounds, only with the rate printed in the same report, and only for the period of that rate */
  const pounds = (f: Figure) => {
    if (!f.currency || f.currency === 'EGP' || RATES.includes(f.key)) return;
    const key = OF_ONE_DAY.includes(f.key) ? 'rateEnd' : 'rateAverage';
    const rate = list.find((r) => r.key === key && r.report === f.report && r.day === f.day && usable(r));
    if (f.key === 'dps') return 'in pounds: –, the report prints no rate for the day of the payment';
    if (!rate || rate.currency !== f.currency) return 'in pounds: –, no confirmed rate for this period';
    const x = amount(f) / amount(rate);
    return `about EGP ${PER_SHARE.includes(f.key) ? x.toFixed(2) : big(+x.toPrecision(3))}, with the ${key === 'rateEnd' ? 'rate of the last day' : 'average rate'} in the same report (page ${rate.page})`;
  };
  /** Facts about the figures, each with the page that proves it. They do not need a price. */
  const notes = (): ReportNote[] => {
    if (!file) return [];
    const found: ReportNote[] = [];
    const proof = good('interestIn') ?? good('interest') ?? good('interestIn', true);
    if (!file.bank && proof)
      found.push({
        text:
          proof.key === 'interestIn'
            ? 'Interest received is already inside the cash from operations, so it is not added again:'
            : 'The report shows the interest received under investments, not inside the cash from operations. So it is added once:',
        source: sourceOf(proof),
      });
    const staffProof = good('staffIn') ?? good('staffIn', true);
    if (!file.bank && staffProof && amount(staffProof) > 0)
      found.push({
        text: 'Payments to employees and the board are already taken off the cash from operations, so they are not subtracted again:',
        source: sourceOf(staffProof),
      });
    const loans = good('debt');
    if (!file.bank && loans) {
      const leases = good('leases');
      found.push({
        text: `Debt means loans and bank credit, for every company. ${leases ? `Lease obligations are not in it. They are ${show(leases)} on ${fullLabel(leases.day)}:` : 'Lease obligations, if there are any, are not in it:'}`,
        source: sourceOf(leases ?? loans),
      });
    }
    const [gain, gainBefore] = [good('gain', true), good('gainBefore', true)];
    const [now, then] = [good('profit', true), good('profitBefore', true)];
    if (gain && gainBefore && now && then && gain.day === now.day && gainBefore.day === then.day) {
      const plainNow = amount(now) - amount(gain) * (1 - TAX);
      const plainThen = amount(then) - amount(gainBefore) * (1 - TAX);
      const growth = (a: number, b: number) =>
        b > 0 ? `${a >= b ? '+' : '-'}${pct(Math.abs(a / b - 1))}` : 'no growth rate, because of the loss before';
      found.push({
        text: `Calculated: without the one-off gain from selling fixed assets, the profit is ${now.currency} ${big(plainNow)} after tax in ${now.period}, one year earlier ${now.currency} ${big(plainThen)}: ${growth(plainNow, plainThen)}. The printed profit changed by ${growth(amount(now), amount(then))}. The report does not print the tax on the gain, so the usual ${TAX * 100}% is used, and all of the gain is counted for the shareholders of the company:`,
        source: sourceOf(gain),
      });
    }
    return found;
  };

  const rows = (newer: boolean): ReportRow[] =>
    list
      .filter((f) => !!f.newer === newer)
      .map((f) => {
        const r = file!.reports[f.report];
        const k = splitFactor(f.day, events);
        const perShare = PER_SHARE.includes(f.key);
        const reason = unusable(file!, f) || (usable(f) ? '' : answer(f) ? 'Not confirmed by you' : 'Not checked yet');
        return {
          name: NAMES[f.key]?.[0] ?? f.key,
          value: reason ? null : show(f),
          ...(!reason && k !== 1 && (perShare || f.key === 'shares' || f.key === 'capital')
            ? {
                adjusted: `${f.currency && !f.divide ? f.currency + ' ' : ''}${perShare ? (amount(f) / k).toFixed(digits(f)) : big(amount(f) * k)}`,
              }
            : {}),
          ...(f.key === 'eps' && !newer && calculated && !reason
            ? { calculated: `after the part for employees and the board: ${f.currency} ${eps!.toFixed(2)}` }
            : {}),
          ...(f.key === 'equity' && !newer && addBack && !reason
            ? { calculated: `before the payout: ${f.currency} ${big(equity!)}. This one is used, not the printed one` }
            : {}),
          ...(pounds(f) && !reason ? { pounds: pounds(f) } : {}),
          ...(f.remark ? { remark: f.remark } : {}),
          ...{ reason, period: f.period, published: DAY.test(r?.published ?? '') ? fullLabel(r!.published) : '–' },
          source: [`${r?.title ?? 'No source'}, page ${f.page}`, r?.url ?? ''],
        };
      });

  const warnings: string[] = [];
  const raw = (key: FigureKey, newer = false) => {
    const f = find(key, newer);
    return f && !unusable(file!, f) ? amount(f) : undefined;
  };
  for (const newer of [false, true]) {
    const [p, n, e] = [raw('profit', newer), raw('shares', newer), raw('eps', newer)];
    const when = newer ? 'Newer results: ' : '';
    if (p && n && e && off(p / n, e) > 0.02)
      warnings.push(
        `${when}Profit divided by shares gives ${(p / n).toFixed(2)}, but the report says ${e}. ${(!newer && file!.gap) || `That is a difference of ${pct(off(p / n, e))}. A common reason: part of the profit goes to employees. The program uses the figure from the report.`}`,
      );
    const b = raw('profitBefore', newer);
    if (p && b && off(p, b) > 1)
      warnings.push(
        `${when}Profit more than doubled or turned into a loss. Please check the unit (thousand, million).`,
      );
    const s = find('shares', newer);
    if (s && n && cross && off(n * splitFactor(s.day, events), cross) > 0.05)
      warnings.push(
        `${when}The report says ${big(n * splitFactor(s.day, events))} shares, your broker app gives ${big(cross)}. That is more than 5% apart.`,
      );
  }
  if (above(raw('dps')!, raw('eps')!)) warnings.push('The dividend is higher than the earnings per share.');
  if (raw('equity')! <= 0) warnings.push('The equity is not positive.');

  const year = find('profit') ?? find('equity');
  const moved = yearEnd(file);
  // Until the first full year after the change is entered
  const newYear = moved && year && year.day < moved.next.to ? moved : undefined;
  const fromTo = (a: string, b: string) => `${fullLabel(a)} to ${fullLabel(b)}`;
  const old =
    year && today && months(year.day, today) > OLD_MONTHS
      ? `Old figures: ${year.period}. ${
          newYear
            ? `The company moved the end of its year from ${dayMonth(newYear.last)} to ${dayMonth(newYear.next.to)}, with a short period from ${fromTo(newYear.short.from, newYear.short.to)}, which is not used as a year. The calculations use the old figures until the next full year, ${fromTo(newYear.next.from, newYear.next.to)}, is published.`
            : 'The calculations use them until the next full year is published.'
        }`
      : '';
  const said = (key: FigureKey) => find(key)?.remark;
  const pe = [
    staffWaits
      ? 'The earnings per share still contain the part of the profit for employees and the board, because that amount is not confirmed on the page “Check figures”.'
      : undefined,
    said('eps'),
    said('profit'),
  ].filter((x) => x != null);
  // Exactly all of the profit: no warning, but the reader must know it
  const allPaid =
    dps && eps && !above(dps, eps) && !above(eps, dps)
      ? `The company pays out all of its profit (dividend EGP ${dps.toFixed(dpsDigits)}, earnings per share EGP ${eps.toFixed(epsDigits)}).`
      : undefined;
  const equityNotes = [
    ownEquity != null && !addBack && find('deducted')
      ? 'The dividend and the other payouts are already deducted from the equity. The amount is not confirmed on the page “Check figures”, so return on equity and the quality score look too high.'
      : undefined,
    said('equity'),
  ].filter((x) => x != null);
  const paidOut = [allPaid, said('dps')].filter((x) => x != null).join(' ');

  const last12 = (): Stock['last12'] => {
    const plan = file?.last12;
    const now = later ? amount(later) * factor(later) : shares;
    if (!plan || !now) return;
    const pick = (ids: string[]) => ids.map((id) => list.find((f) => figureId(f) === id));
    const [plus, minus] = [pick(plan.plus), pick(plan.minus)];
    const parts = [...plus, ...minus];
    if (!parts.every((f) => f && /^profit(Before)?$/.test(f.key))) return void warnings.push(NO_CHAIN);
    const span = twelveMonths(plus as Figure[], minus as Figure[]);
    if (!span) return void warnings.push(NO_CHAIN);
    if (!parts.every((f) => usable(f!))) return;
    const sum = (fs: typeof plus) => fs.reduce((x, f) => x + amount(f!), 0);
    return {
      eps: (sum(plus) - sum(minus)) / now,
      period: `${fullLabel(span.from)} to ${fullLabel(span.to)}`,
      basis: 'before the part of the profit for employees and the board',
      ...(plan.note ? { note: plan.note } : {}),
    };
  };
  const recent = last12();
  const remarks: Stock['remarks'] = {
    ...(old ? { old } : {}),
    ...(old && newYear
      ? { oldSource: [`${newYear.source[0]}, ${fullLabel(newYear.published)}`, newYear.source[1]] }
      : {}),
    ...(eps != null && pe.length ? { pe } : {}),
    ...(bv != null && equityNotes.length ? { equity: equityNotes } : {}),
    ...(dps != null && paidOut ? { yield: paidOut } : {}),
  };

  /** What the approved growth rate needs: starting figure, or for banks the part of the profit that is kept */
  const valuation = (): Partial<Stock> => {
    const none = (wait: string) => ({
      risk: growth?.risk ?? (sender ? 'You have not entered a main risk yet.' : RISK_LATER),
      wait,
    });
    if (!growth || !DAY.test(growth.approved) || !(Math.abs(growth.rate) <= 50))
      return none(
        sender
          ? 'You have not entered a growth rate for this company yet. You can do that on the page “Company figures”.'
          : 'The growth rate for this company is not approved yet.',
      );
    const g = growth.rate / 100;
    const approved = {
      ...{ day: growth.approved, reason: growth.reason },
      ...(growth.budget ? { budget: growth.budget } : {}),
      ...(old
        ? { recent: recent && !file!.bank ? { b: recent.eps, period: recent.period, basis: recent.basis } : {} }
        : {}),
    };
    const open = (what: string) =>
      none(
        sender
          ? `Not in the file with the company figures: ${what[0]!.toLowerCase()}${what.slice(1)}.`
          : `${what} must first be confirmed on the page “Check figures”.`,
      );
    if (staffWaits) return open('The part of the profit for employees and the board');
    if (eps == null) return open('The earnings per share');
    if (file!.bank) {
      if (bv == null || (find('deducted') && !addBack)) return open('The equity');
      if (dps == null) return open('The dividend');
      if (!(eps > 0)) return none('The bank made a loss, so the formula for banks does not fit.');
      const keep = Math.max(0, Math.min(1, 1 - dps / eps));
      const basis = `Bank formula: equity of EGP ${bv.toFixed(2)} a share, plus the profit above the required return. The approved growth rate is not used in this formula. The bank kept ${(keep * 100).toFixed(0)}% of its profit in the last full year (${epsFigure?.period ?? year!.period}: earnings EGP ${eps.toFixed(epsDigits)}, dividend EGP ${dps.toFixed(dpsDigits)} a share). The formula assumes the same share for every year.`;
      return { g, keep, basis, approved, risk: growth.risk };
    }
    if (fcf == null)
      return open(
        `Cash from operations, investments${staffInside ? ', interest received and the payments to employees and the board' : ' and interest received'}`,
      );
    const names = ['earnings per share', 'free cash flow per share'] as const;
    const [b, other] = eps <= fcf ? [eps, fcf] : [fcf, eps];
    const [bDigits, otherDigits] = eps <= fcf ? [epsDigits, 2] : [2, epsDigits];
    const [used, left] = eps <= fcf ? names : [names[1], names[0]];
    const basis = `Starting figure: ${used}, EGP ${b.toFixed(bDigits)}. It is the lower one; ${left} would be EGP ${other.toFixed(otherDigits)}. Free cash flow is cash from operations ${inside ? '(which already contains the interest received)' : 'plus interest received'} minus investments${staffOff ? '. The payments to employees and the board are already taken off' : deduct ? ', and minus the part of the profit for employees and the board' : ''}.`;
    return {
      g,
      b,
      basis,
      approved: { ...approved, other: { name: left, b: other, digits: otherDigits } },
      risk: growth.risk,
    };
  };

  const stock: Partial<Stock> = file
    ? { report: { rows: rows(false), newer: rows(true), ...(notes().length ? { notes: notes() } : {}) } }
    : {};
  const [owed, atHand] = [good('debt'), good('liquid')];
  if (file && !file.bank && owed && atHand && owed.day === atHand.day && owed.currency === atHand.currency)
    stock.loans = { more: amount(owed) > amount(atHand), day: owed.day };
  // A company that states a one-off gain itself: growth without it
  const change = (x?: number) => (x != null && before! > 0 ? (x / before! - 1) * 100 : undefined);
  const plain = num('profitPlain');
  const newProfit = good('profit', true);
  const newBefore = good('profitBefore', true);
  const days = (f: Figure) => (f.from ? { from: f.from, to: f.day } : {});
  const result = (): Stock['result'] => {
    if (newProfit && newBefore)
      return { now: amount(newProfit), before: amount(newBefore), period: newProfit.period, ...days(newProfit) };
    const now = plain ?? profit;
    if (now == null || before == null) return undefined;
    const year = find('profit')!;
    return { now, before, period: year.period, ...days(year), ...(plain == null ? {} : { plain: true as const }) };
  };
  const printed = {
    ...(calculated ? { eps: ownEps, ...(epsFigure ? { asPrinted: amount(epsFigure) } : {}) } : {}),
    ...(addBack ? { equity: ownEquity, equityUsed: equity } : {}),
    ...(plain != null && change(profit) != null ? { grow: change(profit) } : {}),
  };
  const de = !file?.bank && debt != null && equity! > 0 ? debt / equity! : undefined;
  if (file && list.length) {
    const hasNewer = !!(find('profit', true) && find('profitBefore', true));
    const open: Record<Need, string | undefined> = {
      debt: file.bank ? undefined : need(['debt'], ['equity']),
      dps: need(['dps']),
      eps: need(['eps']),
      fcf: file.bank
        ? undefined
        : need(
            ['cash'],
            ['invest'],
            [inside ? 'interestIn' : 'interest'],
            ...(staffInside ? [['staffIn'] as [FigureKey]] : []),
          ),
      profit: need(['profit', hasNewer], ['profitBefore', hasNewer]),
    };
    const left = Object.entries(open).filter(([, x]) => x);
    if (left.length) stock.open = Object.fromEntries(left);
  }
  // Inside one report the currency and today's number of shares do not matter, if all figures are in one currency
  const money = new Set(list.filter((f) => usable(f) && f.currency && !RATES.includes(f.key)).map((f) => f.currency));
  if (short && !stop) {
    stock.short = short;
    if (money.size === 1) {
      const inside: Inside = {
        ...(foreign ? { cur: moneyName(foreign.currency!) } : {}),
        ...(changed ? { before: fullLabel(changed.date) } : {}),
        ...{ eps, dps, fcf: file!.bank ? undefined : fcf, de, result: result() },
        ...(file!.bank ? { bank: 1 } : {}),
      };
      stock.inside = inside;
    }
  }
  if (!missing)
    Object.assign(stock, {
      ...{ eps, dps, bv, remarks, ...source() },
      digits: { eps: epsDigits, dps: dpsDigits, printed: epsFigure ? digits(epsFigure) : 2 },
      // Same definition as in the mockup: earnings per share divided by equity per share
      roe: eps != null && bv! > 0 ? (eps / bv!) * 100 : undefined,
      grow: change(plain ?? profit),
      result: result(),
      ...(Object.keys(printed).length ? { printed } : {}),
      ...(recent ? { last12: recent } : {}),
      ...(newest
        ? {
            count: {
              ...{ shares: amount(newest) * factor(newest), day: newest.day },
              ...(newest.divide ? { calculated: true } : {}),
            },
          }
        : {}),
      ...(file!.bank
        ? { bank: 1 }
        : {
            ocf,
            fcf,
            de,
            ...(inside ? { interestIn: true as const } : {}),
            ...(staffOff ? { staffIn: true as const } : {}),
          }),
      ...valuation(),
    });
  if (!file) return { stock, missing };
  return {
    ...{ stock, missing },
    check: {
      warnings,
      items: list.map((f) => {
        const r = file.reports[f.report];
        return {
          ...{ id: figureId(f), seal: seal(file, f), newer: !!f.newer, printed: f.printed },
          name: NAMES[f.key]?.[0] ?? f.key,
          meaning: NAMES[f.key]?.[1] ?? '',
          unit: [UNITS[f.unit], f.unit < 1 ? '' : (f.currency ?? (f.key === 'shares' ? 'shares' : ''))]
            .filter(Boolean)
            .join(' '),
          means: show(f),
          ...{
            period: f.period,
            page: f.page,
            note: [f.remark, f.note].filter(Boolean).join(' '),
            problem: unusable(file, f),
          },
          report: r?.title ?? 'No source',
          url: r ? `${r.url}#page=${f.page}` : '',
          ...{ published: DAY.test(r?.published ?? '') ? fullLabel(r!.published) : '–', reportNote: r?.note ?? '' },
          picture: f.picture ?? '',
          answer: answer(f) ?? '',
        };
      }),
    },
  };
}
