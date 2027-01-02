// "What if?": published studies in own words, and the official calendars. Only for the private copies: the public demo
// contains no real source.
import type { EventId, Study } from './what-if-events.ts';

const EGYPT_NEW: Omit<Study, 'says' | 'side'> = {
  who: 'Davtyan and Elkaraksy, 2026: Egypt, 2011 to 2024',
  read: 'full',
  url: 'https://ddd.uab.cat/pub/artpub/2026/328086/woreco_a2026v0p1iENG.pdf',
};
const RATE: Study[] = [
  {
    ...{ who: 'Press report about one day in May 2017', read: 'press', side: 'for' },
    says: 'The index fell on the day after a surprising increase. On the next day it recovered a part.',
    url: 'https://www.egypttoday.com/Article/3/5545/EGX-plunges-on-interest-rates-hikes-benchmark-slumps-2-5',
  },
  { ...EGYPT_NEW, side: 'against', says: 'No reliable effect of the interest rate on the share index.' },
  {
    ...{ who: 'ElSady and others, 2025: Egypt, 2005 to 2023', read: 'summary', side: 'against' },
    says: 'Neither increases nor cuts had a reliable effect on the index.',
    url: 'https://data.mendeley.com/datasets/t6p5g8vfgd/1',
  },
];
const FED: Study[] = [
  {
    ...{ who: 'Hausman and Wongswan, 2006: 49 countries', read: 'summary', side: 'for' },
    says: 'After a surprising cut of 0.25 points, shares in other countries rose a little on average.',
    url: 'https://www.federalreserve.gov/pubs/ifdp/2006/886/ifdp886.htm',
  },
  {
    ...{ who: 'World Bank: 20 emerging countries', read: 'summary', side: 'for' },
    says: 'Clear effects of US interest rates on emerging markets.',
    url: 'https://openknowledge.worldbank.org/bitstreams/a38d14e2-6a81-5763-83c2-66b314fbed18/download',
  },
  {
    ...{ who: 'Boehm and Kroner, 2024: USA and abroad', read: 'summary', side: 'against' },
    says: 'Changes of interest rates explain only little of what shares do on such days. Only surprises count, not expected steps.',
    url: 'https://www.nber.org/papers/w32636',
  },
];
const OIL: Study[] = [
  {
    ...{ who: 'Study of 2025: countries that import oil', read: 'summary', side: 'for' },
    says: 'A higher oil price went together with lower share prices.',
    url: 'https://mdpi-res.com/d_attachment/risks/risks-13-00093/article_deploy/risks-13-00093.pdf',
  },
  {
    ...{ who: 'Bataineh, 2024: Egypt', read: 'summary', side: 'against' },
    says: 'No effect of the oil price on the Egyptian share market.',
    url: 'https://ideas.repec.org/a/eco/journ2/2024-01-41.html',
  },
  {
    ...{ who: 'Study in the journal Tanra, 2025: Egypt and three Arab countries, 1998 to 2017', read: 'summary' },
    ...{
      side: 'against',
      says: 'Not enough evidence for a connection. Egypt did not follow the pattern of the others.',
    },
    url: 'https://ojs.uomosul.edu.iq/index.php/tanra/article/view/22581',
  },
];
const REGION: Study[] = [
  {
    ...{ who: 'Caldara and Iacoviello, 2022', read: 'summary', side: 'for' },
    says: 'Share prices fall when the risk rises, but mostly only for a short time.',
    url: 'https://www.aeaweb.org/doi/10.1257/aer.20191823',
  },
  {
    ...{ who: 'International Monetary Fund, 2025', read: 'summary', side: 'for' },
    says: 'Shares lose more when important trading partners are involved.',
    url: 'https://www.imf.org/-/media/files/publications/gfsr/2025/april/english/ch2annex.pdf.md',
  },
  {
    ...{ who: 'Baur and Smales, 2020', read: 'summary', side: 'for' },
    says: 'Gold protected against such risks.',
    url: 'https://econpapers.repec.org/RePEc:eee:jbfina:v:117:y:2020:i:c:s037842662030090x',
  },
  {
    ...{ who: 'Bouras and others, 2020: 18 emerging markets', read: 'summary', side: 'against' },
    says: 'No reliable effect on the direction of share prices. Prices only moved more strongly.',
    url: 'https://econpapers.repec.org/RePEc:mes:emfitr:v:55:y:2020:i:8:p:1841-1856',
  },
  {
    ...{ who: 'Baur, 2025', read: 'summary', side: 'against' },
    says: 'Gold often falls back again after about 15 days.',
    url: 'https://www.uwa.edu.au/news/article/2025/february/the-gold-price-has-surged-to-record-highs-whats-behind-the-move',
  },
  {
    ...{ who: 'European Central Bank, 2026: oil', read: 'summary', side: 'against' },
    says: 'Oil rises if its supply is in danger. Otherwise it can also fall.',
    url: 'https://www.ecb.europa.eu/press/economic-bulletin/focus/2026/html/ecb.ebbox202604_02~7d79ce3c90.en.html',
  },
];
const INFLATION: Study[] = [
  {
    ...{ who: 'Study of 2025: Egypt, medium term', read: 'summary', side: 'for' },
    says: 'In the medium term, share prices rose together with inflation.',
    url: 'https://ideas.repec.org/a/jaf/journl/v16y2025i3n981.html',
  },
  {
    ...{ who: 'The same study: Egypt, long term', read: 'summary', side: 'against' },
    says: 'In the long term they fell.',
    url: 'https://ideas.repec.org/a/jaf/journl/v16y2025i3n981.html',
  },
];

const POUND: Study[] = [
  {
    ...EGYPT_NEW,
    ...{ side: 'for', says: 'The index rose after the pound fell. In March 2024 it rose strongly within four days.' },
  },
  {
    ...{ who: 'Elroukh, 2024: Egypt', read: 'summary', side: 'for' },
    says: 'The index rose after the falls of March and October 2022.',
    url: 'https://doi.org/10.1108/AJEMS-09-2023-0347',
  },
  {
    ...EGYPT_NEW,
    ...{ side: 'against', says: 'From February 2022 to May 2024 alone, the effect was not reliable.' },
  },
  {
    ...{ who: 'Elgharib and others, 2025: Egypt', read: 'summary', side: 'against' },
    says: 'In 2024 the effects were mostly not reliable.',
    url: 'https://www.mdpi.com/1911-8074/18/12/663',
  },
];
export const STUDIES: Record<EventId, Study[]> = {
  ...{ rateUp: RATE, rateDown: RATE, pound: POUND, fedUp: FED, fedDown: FED, oilUp: OIL, oilDown: OIL },
  // No study was found for a crisis that gets better
  ...{ worse: REGION, better: [], cpiUp: INFLATION, cpiDown: INFLATION },
};

const FED_PAGE = 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm';
const ECB_PAGE = 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html';
/** Changes of the US interest rate since December 2025. Newer ones are entered by hand. */
export const FED_CHANGES: { e: EventId; d: string }[] = [
  { e: 'fedDown', d: '2025-12-10' },
  { e: 'fedUp', d: '2026-09-16' },
  { e: 'fedUp', d: '2026-12-09' },
];
/** Official calendars, read on 2 January 2027 */
export const CALENDARS: { bank: string; source: string; url: string; days: string[]; strategy?: string[] }[] = [
  {
    ...{ bank: 'US Fed', source: 'Federal Reserve, calendar', url: FED_PAGE },
    days: '2027-01-27 2027-03-17 2027-04-28 2027-06-09 2027-07-28 2027-09-15 2027-10-27 2027-11-17'.split(' '),
    // "Monetary Policy Strategy Meeting" in the calendar of 30 December 2026
    strategy: ['2027-10-27'],
  },
  {
    ...{ bank: 'European Central Bank', source: 'calendar of the bank', url: ECB_PAGE },
    days: '2027-02-04 2027-03-18 2027-04-29 2027-06-10 2027-07-22 2027-09-09 2027-10-28 2027-12-16'.split(' '),
  },
];
export const RISK: [name: string, url: string] = [
  'Geopolitical Risk Index by Dario Caldara and Matteo Iacoviello, licence CC BY',
  'https://www.matteoiacoviello.com/gpr.htm',
];
/** Its terms do not allow copying, so the program reads nothing there */
export const READING: [name: string, url: string] = ['Asharq Business', 'https://asharqbusiness.com/'];
