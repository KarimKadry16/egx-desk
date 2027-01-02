// Topics as they are in the public demo
import { both } from './both';
import { diaryTopic } from './diary';
import type { Topic } from './types';
import { WORDS } from './words';

export const demoTopics: Topic[] = [
  {
    id: 'first',
    title: 'The first page',
    chapter: 'Start',
    pages: ['overview'],
    what: 'A short report about the invented market: the economic cycle, world prices, a sample portfolio, invented gold, a chart of the index and the latest news.',
    steps: [
      'Look at the date at the top.',
      'Choose “30 seconds”, “3 minutes” or “Full article”. The longer versions add more explanations.',
      'Open “Enter my holdings” and type a number of shares and what you paid for one share. The ring changes at once.',
      'Click a company in the menu for its own page.',
      'Press a “?” beside a title. It opens the right topic of this Handbook.',
    ],
    read: [
      'The ring shows how much of the portfolio each company is. The number in the middle is the gain or loss since the purchase, without dividends.',
      'In the box “My gold” the button “Hide amounts” hides grams and money. The percentages stay.',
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
    id: 'portfolio',
    title: 'My portfolio',
    chapter: 'My money',
    pages: ['portfolio'],
    what: 'Invented purchases: price gain, gain with dividends, and real gain after inflation.',
    steps: [
      'Read the three gains of the shares still owned, then the table with one line for each company.',
      'Open a company under “Purchases, dividends and sales” and change a number. All gains change at once.',
      'Under “Add a purchase” and “Add a dividend” enter your own examples.',
    ],
    read: [
      'Example: 100 shares of Blue Quay for EGP 1,000 are worth EGP 1,250 today. The price gain is 25%.',
      'You received a dividend of EGP 50 just now, so the gain with dividends is 30%.',
      'Prices rose by 20% since the purchase, so the EGP 1,000 you paid are EGP 1,200 in today’s money. (1,250 + 50) / 1,200 is 1.083, so the real gain is only about 8%.',
      'If you change “Enter my holdings” on “Overview”, that number replaces the single purchases of this company.',
    ],
    not: ['The price indexes in this demo are invented too.', 'Gains are not per year, and tax is not included.'],
  },
  {
    id: 'privacy',
    title: 'What the public demo is',
    chapter: 'Privacy and help',
    pages: [],
    what: 'The orange bar at the top says “Demo data”. All companies, prices, news and ratings are invented.',
    steps: [
      'Try everything: nothing can be damaged.',
      'To start again, delete the data of this website in your browser.',
    ],
    read: ['What you enter stays in your own browser. It is not sent to anybody.'],
    not: ['Nothing in the demo is about a real company, even if a name sounds familiar.'],
  },
  diaryTopic(false),
  ...both(false, WORDS),
];
