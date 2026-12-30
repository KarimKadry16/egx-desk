// Topics as they are in the public demo
import { both } from './both';
import type { Topic } from './types';

export const demoTopics: Topic[] = [
  {
    id: 'first',
    title: 'The first page',
    chapter: 'Start',
    pages: ['overview'],
    what: 'A short report about the invented market, a sample portfolio, a chart of the index and the latest news.',
    steps: [
      'Look at the date at the top.',
      'Choose “30 seconds”, “3 minutes” or “Full article”. The longer versions add more explanations.',
      'Open “Enter my holdings” and type a number of shares and what you paid for one share. The ring changes at once.',
      'Click a company in the menu for its own page.',
    ],
    read: [
      'The ring shows how much of the portfolio each company is. The number in the middle is the gain or loss since the purchase, without dividends.',
    ],
    not: ['It does not say why a price moved, or what will happen next.'],
  },
  {
    id: 'news',
    title: 'News in three lengths',
    chapter: 'Start',
    pages: ['news'],
    what: 'Invented news as examples. They show how news with an explanation can look.',
    steps: [
      'Choose “30 seconds”, “3 minutes” or “Full article”.',
      'Press a ticker to see only the news about this company. “Market” shows news about the whole market.',
      'In the longest version read “Effect on value” and “What to check next”.',
    ],
    read: [
      'All three lengths tell the same facts. The longer ones explain more.',
      'What happened and what it may mean are kept apart.',
    ],
    not: ['Nothing here really happened.', 'News about a company does not say whether its price will rise or fall.'],
  },
  {
    id: 'stock',
    title: 'Watchlist and analysing a stock',
    chapter: 'My companies',
    pages: ['watchlist', 'analyse'],
    what: 'One part for each company: price, model value, P/E, dividend, signal, levels and the main risk.',
    steps: [
      'Type a ticker on “Watchlist” and press “Add company”. Try XPRP. It is one of the invented companies.',
      'On “Analyse stocks” you look at a company without adding it.',
      'Choose “30 seconds”, “3 minutes” or “Full article”.',
      'For a ticker that the demo does not know, enter the figures yourself and press “Calculate”.',
    ],
    read: [
      'A P/E of 8 means that you pay eight years of today’s earnings.',
      'A dash means that a figure is missing.',
      '“Where the dividend comes from” compares the dividend with the earnings and with the cash of the company.',
    ],
    not: ['A low P/E alone does not make a share cheap. Earnings can fall or contain a one-off gain.'],
  },
  {
    id: 'opinions',
    title: 'Opinions of analysts',
    chapter: 'Compare and judge',
    pages: [],
    what: 'Invented ratings: the opinion, the number of analysts and their average price target.',
    steps: [
      'Open a company and read “Published analyst rating”.',
      'On “Summary table” compare them under “Signals and ratings”. The number of analysts is in brackets.',
    ],
    read: [
      '“Target against price” shows how far the average price target is above or below the price.',
      'Look at the number of analysts and the date. One opinion says less than several.',
    ],
    not: ['They are opinions, not facts. They never change the model value, the scores or your signal.'],
  },
  {
    id: 'find',
    title: 'Find stocks',
    chapter: 'Compare and judge',
    pages: ['ideas'],
    what: 'Which invented companies outside the watchlist meet your filters for P/E, return on equity, dividend yield and debt.',
    steps: [
      'Move the four sliders.',
      'Read “Filters met”.',
      'Look at each tick, cross and dash.',
      'Read “What to check first”: the main risk of the first companies.',
      'Press “Analyse” to open a company.',
    ],
    read: [
      'A dash means that the figure is missing. Here it does not count as met.',
      'The debt of banks cannot be compared with that of other companies, so it stays empty.',
    ],
    not: ['Meeting more filters does not make a share a good investment.'],
  },
  {
    id: 'privacy',
    title: 'What the public demo is',
    chapter: 'My copy',
    pages: [],
    what: 'The orange bar at the top says “Demo data”. All companies, prices, news and ratings are invented.',
    steps: [
      'Try everything: nothing can be damaged.',
      'To start again, delete the data of this website in your browser.',
    ],
    read: ['What you enter stays in your own browser. It is not sent to anybody.'],
    not: ['Nothing in the demo is about a real company, even if a name sounds familiar.'],
  },
  ...both(false),
];
