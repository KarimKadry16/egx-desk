// Topics of the private copies: the owner's Mac and the copy for another person on Windows.
// The public demo does not contain this file.
import { both } from './both';
import { diaryTopic } from './diary';
import type { Copy, Topic, Word } from './types';
import { WORDS } from './words';
import { MAC_WORDS, OWN_WORDS } from './words-own';

const MAC: Topic[] = [
  {
    id: 'reserve',
    title: 'My reserve and my sectors',
    chapter: 'Compare and judge',
    // A part of “Economic cycle”, whose own topic comes first
    pages: ['cycle'],
    what: 'Your own figures on “Economic cycle”: the answer to each question under “What to check”, how long your cash lasts, and your shares by sector.',
    steps: [
      'Open “Economic cycle” and go to “My cash reserve”.',
      'Enter “Cash reserve” and “Expenses of one month” in the same currency, and “My target, in months”. Each field is saved when you leave it.',
      'Look at “My shares by sector”. Under “Mark a sector from, %” you can choose your own limit.',
      'Go to “What to check” and read your figure below each question. Another phase has other questions.',
    ],
    read: [
      'Example: a reserve of 60,000 and expenses of 12,000 a month last 5 months. With a target of 6 months the line is marked.',
      'Example: 2 of 3 companies means that only 3 have the checked figures for this question. “Not counted” names the others and says what is missing.',
      'The limits are those you know: debt from “Compare my stocks”, one company above 25% as in the planner, your lower and upper limit from the valuation. Only the limit for a sector is new. It is your own, not an official one.',
      '“Strongly” in the table: such companies often move more than the whole market, up in good phases and down in bad ones. No general pattern means that the sector contains very different companies.',
    ],
    not: [
      'It is no advice to buy or sell. A marked line is only a reason to look closer.',
      'Your amounts stay on this Mac. They are not on the iPhone, not in notices and not in “Share figures”. A backup contains them, protected by your password.',
    ],
  },
  {
    id: 'signals',
    title: 'Test signals',
    chapter: 'Compare and judge',
    pages: ['signals'],
    what: 'Signals from your own fixed rules: “Check buying”, “Check selling” or “Hold”. They are a test and not proven. The page shows every condition and later checks itself.',
    steps: [
      'Enter “Amount I would buy for, in EGP” and press “Save amount”.',
      'Enter your cash reserve on “Economic cycle”.',
      'Write on “Investment diary” what would make you sell.',
      'Confirm an event on “What if?”. The signals are calculated with the close of the third trading day after it.',
      'Open “The conditions” of a company. If your own reason for selling has happened, press “Yes, this has happened”.',
    ],
    read: [
      'A tick means met, a cross not met, a question mark that something is missing. The text below says what.',
      '“Check buying” needs all six conditions. “Check selling” needs two, and one of them must be the lower profit or your own reason. Everything else is “Hold”, also when a figure is missing.',
      'An unclear event counts as met, but it is marked.',
      'Example with invented numbers: you have shares for EGP 9,000 and would buy for EGP 1,000. Then the company is 1,000 of 10,000, which is 10%.',
      '“Too large” beside a company is a warning of its own and no signal: it is more than 25% of your shares.',
      'After 20 trading days a signal is compared with simply holding, after your fees. Several signals of one share within 20 trading days count once.',
      'Under “What became of the test signals” stands when the rules are looked at again.',
    ],
    not: [
      'It is no advice. In the test with past prices the rules were not proven.',
      'Nothing is bought or sold, and no rule changes by itself. The page is only on this Mac.',
    ],
  },
  {
    id: 'check',
    title: 'Check figures',
    chapter: 'My companies',
    pages: ['figures'],
    what: 'Each figure from a company report, many of them beside a picture of the place in the report.',
    steps: [
      'Open “Check figures” and choose a company.',
      'Compare the figure with the marked place in the picture, or open the report with the link.',
      'Check the unit and the period too: thousands or millions, a full year or only some months.',
      'Press “Correct”, “Wrong” or “Not sure”.',
    ],
    read: [
      'Only figures marked “Correct” are used in the calculations.',
      'If a figure changes later, it has to be checked again.',
      'A debt of 0 is never printed. The picture shows everything the company owes, so that you can see that no loan is among it.',
      '“Debt” means loans and bank credit, for every company. “Lease obligations” have their own line and are not a part of it.',
      '“Interest received” is added to the free cash flow once. Some reports count it inside the cash from operations already. Then it is called “Interest received, already included”, and nothing is added.',
      'The part of the profit for employees and the board is taken off the free cash flow once. Some reports have already taken it off. Then the amount is called “Paid to employees and the board, already taken off”, and nothing is subtracted again.',
      'A report in dollars can print its own exchange rates. Then pounds stand beside the dollars: profit and cash flow with the average rate, equity and debt with the rate of the last day. Without a printed rate there is a dash.',
      'After a one-off gain the page also shows the profit without it. Example with invented numbers: a profit of EGP 12 million with a gain of EGP 2 million becomes EGP 10.45 million, because 22.5% tax is taken off the gain first.',
      'If a company issued new shares after its last report, P/E and model value stay empty until a yearly report includes them.',
    ],
    not: [
      '“Correct” means that the figure was copied correctly. It does not mean that the report is right or that the company is good.',
    ],
  },
  {
    id: 'gems',
    title: 'Hidden gems',
    chapter: 'Compare and judge',
    pages: ['gems'],
    what: 'Companies outside your watchlist, sorted by strict rules about profit, debt, cash, auditor and price. Each company shows which rules it meets and misses.',
    steps: [
      'Open “Hidden gems” and read the groups from the top.',
      'Open “All rules and figures” of a company.',
      'Open “Check the figures” and compare every framed figure with the list above the picture.',
      'Press “Correct” only if all figures of the page are right. One wrong figure makes the whole page “Wrong”.',
      'On Friday or Saturday load the prices under “Price and trading value”, after your own prices are complete. If these are late, two tries on the same day without newer ones are enough.',
      'Under “Change the limits” you can make the rules stricter or less strict. “What changed” shows which company moved to another group, and why.',
    ],
    read: [
      '“Misses only one rule” names the rule. “Figures missing” means that nothing can be decided yet.',
      'The earnings yield is the profit divided by the price. Example: Amber Mills costs EGP 40 and earns EGP 8 a share, so it is 20%. Compare it with the interest for a deposit beside it.',
    ],
    not: [
      'Good companies without complete reports on their own website are missing.',
      'The figures describe the past. No rule can tell whether the managers are good, or whether people will still need the products.',
      'It is no advice to buy or sell.',
    ],
  },
  {
    id: 'share',
    title: 'Send company figures to another person',
    chapter: 'Privacy and help',
    pages: ['share'],
    what: 'Makes a file with your checked figures from company reports, for a person with an own copy of EGX Desk.',
    steps: [
      'Open “Share figures” and tick the companies.',
      'Press “Show the contents” and read everything. If you do not want to send a company, take its tick away.',
      'Press “Save the file”.',
      'Take the file from the folder “private”, “share” and give it to the person yourself. EGX Desk sends nothing.',
    ],
    read: [
      'A company is ready when all its usable figures are marked “Correct”.',
      'The other person sees “Checked by the sender, not by you”, and each figure links to its report.',
    ],
    not: [
      'The file contains nothing about your number of shares, cash, purchases, dividends you received, gains, key, prices, settings, growth rates, opinions of analysts or Hidden gems.',
    ],
  },
  {
    id: 'iphone',
    title: 'iPhone at home',
    chapter: 'Privacy and help',
    pages: ['iphone'],
    what: 'The same pages on your iPhone, in your own Wi-Fi, only for looking.',
    steps: [
      'On the Mac open “iPhone at home”, choose a password with at least 12 characters and press “Switch on”.',
      'If the Mac asks whether incoming connections are allowed, allow them.',
      'Save the certificate on this Mac with the button there, and send the file to the iPhone with AirDrop.',
      'iPhone: Settings, General, VPN & Device Management. Install the certificate.',
      'iPhone: Settings, General, About, Certificate Trust Settings. Switch it on.',
      'Open the address in Safari and enter the password.',
      'Tap Share, then “Add to Home Screen”. The icon asks for the password once more.',
    ],
    read: [
      'The line at the top of the Mac page says that it is on, and when an iPhone was last here.',
      '“Switched on, but closed” means that the Mac is not in your home network.',
    ],
    not: [
      'The iPhone cannot change anything.',
      'Your gold and silver, diary, cash reserve and test signals are not on the iPhone.',
      'Whoever holds your unlocked iPhone can see your holdings.',
    ],
    more: [
      {
        title: 'If the page does not load',
        list: [
          'Is the Mac awake, and is EGX Desk running?',
          'Are both in the same Wi-Fi? Is a VPN switched on?',
          'To keep the Mac awake, look in System Settings, Battery, Options (on a desktop Mac: Energy) for the setting that prevents automatic sleeping on the power adapter. It helps only with the power adapter connected and the lid open.',
        ],
      },
    ],
  },
];

const WINDOWS: Topic[] = [
  {
    id: 'start',
    title: 'Start, key and updates',
    chapter: 'Start',
    pages: ['welcome'],
    what: 'Your key, your companies and the first prices. It also shows the version of your copy and where your data is.',
    steps: [
      'Double-click the file “EGX Desk”. Keep the small text window open, because closing it stops EGX Desk.',
      'Paste your own free key of EODHD on “Start and key” and press “Save the key”.',
      'Type the name of a company, choose it from the list and press “Add company”.',
      'Press “Load prices”.',
      '**When a new version is ready,** this page says so. Close the small window, download the new ZIP file, unblock it, delete the old program folder and unpack the new file at the same place. Your data stays.',
    ],
    read: [
      'The version number is under the menu.',
      'The key is stored only on this computer, is never shown again, and only EODHD gets it.',
    ],
    not: [
      'Your key is only for you. Do not give it to anybody.',
      'The prices are only for your own use. Do not pass them on, also not as a picture.',
      'Never switch off the protection of Windows for EGX Desk. If a warning comes again after unblocking the file: stop and ask.',
    ],
  },
  {
    id: 'file',
    title: 'A file with company figures',
    chapter: 'My companies',
    pages: ['figures'],
    what: 'Figures from company reports that another person has checked and given to you as a file.',
    steps: [
      'Open “Company figures”, choose the file and press “Use these figures”.',
      'If a company is not on your list yet, add it with the button beside it and load the prices.',
      'Press “Check for splits” on “Overview”, so that the figures fit the prices.',
      'Enter your own growth rate for each company under “Your growth rate”, with your reason. The file contains none.',
    ],
    read: [
      '“Checked by the sender, not by you” means that another person compared the figures with the reports. Each figure links to its report, so you can compare it yourself.',
      'A damaged or changed file is refused. Then nothing is changed.',
    ],
    not: [
      'The program cannot prove who made a file. Open only files that you got directly from a person you know.',
      'The file never changes your key, your companies, your purchases or your growth rates.',
    ],
  },
];

const fromAToZ = (list: Word[]) => list.sort((a, b) => a.word.localeCompare(b.word));

/** Topics for one private copy. The page leaves out those whose page this copy does not have. */
export function ownTopics(copy: Exclude<Copy, 'demo'>): Topic[] {
  const mac = copy === 'mac';
  const computer = mac ? 'Mac' : 'computer';
  const program = mac ? '“EGX Desk.command”' : 'the file “EGX Desk”';
  const some = (yes: boolean, ...x: string[]) => (yes ? x : []);
  return [
    ...(mac ? [...MAC, diaryTopic(true)] : WINDOWS),
    {
      id: 'first',
      title: 'Start and first page',
      chapter: 'Start',
      pages: ['overview'],
      what: 'New notices, the state of the prices, the economic cycle, world prices, the largest price moves, the most important headlines, your portfolio and a chart of the index.',
      steps: [
        `Open ${program}.`,
        'Keep the small text window open, because closing it stops EGX Desk.',
        'Read the first page from top to bottom.',
        'Click a company in the menu for its own page.',
        'Press a “?” beside a title. It opens the right topic of this Handbook.',
      ],
      read: [
        'Look at the dates first. The index and the companies can be from different days. The page then says so.',
        'The box “My gold” appears as soon as you enter gold or silver on “My portfolio”. “Hide amounts” hides grams and money there.',
      ],
      not: ['It does not say why a price moved, or what will happen next.'],
    },
    {
      id: 'prices',
      title: 'Loading prices and the red bar',
      chapter: 'Start',
      pages: [],
      what: 'The part “My prices” says up to which day prices are stored, how many of the 20 free requests of today are used, and when the next try is.',
      steps: [
        'Leave EGX Desk running in the evening. After each trading day it looks for new prices by itself, normally from 18:00 Cairo time on. What is missing is tried again the next morning, on Saturday also in the evening.',
        'If something is missing, press “Load new prices”.',
        'If not enough requests are left, wait until the time shown there.',
        '“Switch automatic loading off” stops the automatic loading.',
        'When a holiday of the exchange is announced, open “Holidays of the exchange”. Enter the day, its name and the link to the announcement, then press “Save holiday”. The program then expects no prices of that day.',
      ],
      read: [
        'The red bar “Old prices” means that newer prices should exist, but are not stored. It gives the day of your prices and the reason: loading has stopped, the prices are late, or the exchange was closed.',
        'One request loads one company or the index. The count starts again at midnight in Greenwich, which is at night in Cairo.',
      ],
      not: ['A red bar does not mean that the stored prices are wrong. They are only from an earlier day.'],
    },
    {
      id: 'live',
      title: 'Two prices on one page',
      chapter: 'Start',
      pages: [],
      what: 'The closing price, used for all calculations, and a chart from TradingView, about 15 minutes delayed, only for viewing.',
      steps: [
        'Use “Closing price” with its date for every comparison.',
        'Use the chart “Today, about 15 minutes delayed, only for viewing” only to see the day.',
      ],
      read: [
        'The official Egyptian closing price is an average price. It can differ from the last trade in a broker app, above all for shares that trade little.',
        'Without internet the chart stays empty. The closing prices are still there.',
      ],
      not: ['Neither price promises that you can buy or sell at it.'],
    },
    {
      id: 'today',
      title: 'Today’s prices of the whole watchlist',
      chapter: 'Start',
      pages: [],
      what: 'A table from TradingView with the index EGX30 and all companies of your watchlist: price and change today, about 15 minutes delayed.',
      steps: [
        'Open “Overview” and go to “Today, about 15 minutes delayed”.',
        'Press “Show today’s prices”. The table loads only after this click.',
        'If you change your watchlist, press the button again. The table then shows the new list.',
      ],
      read: [
        'The change compares the price now with the closing price of the trading day before.',
        'Before the click TradingView learns nothing from this table. After it, TradingView sees all companies of your watchlist at once, but not how many shares you have.',
        'Without internet the table stays away. Everything else works as usual.',
      ],
      not: [
        'It is only for viewing. All values, gains and signals still use the closing prices.',
        'It uses none of the 20 free requests, and EGX Desk reads nothing out of it.',
      ],
    },
    {
      id: 'notices',
      title: mac ? 'The box “New” and Mac notifications' : 'The box “New”',
      chapter: 'Start',
      pages: [],
      what: 'Large price moves, changed signals, old figures and reports that should come soon.',
      steps: [
        'Read the box “New” at the top of the first page.',
        'Press “Mark all as read”. The notices stay under “Earlier notices”.',
        'Open “Choose what I am told” to choose the kinds and the size of a price move.',
        ...some(
          mac,
          'Press “Show a test notification”.',
          'If nothing appears, open System Settings, Notifications, “Script Editor”, and allow notifications. The Mac shows them under this name. Also check that no Focus is on.',
        ),
      ],
      read: [
        'Each notice appears once and has a date.',
        'For a changed signal it says whether the price or your own limits were the reason.',
        ...some(!mac, 'Notices appear only on this page. Windows itself shows nothing.'),
      ],
      not: [
        'A notice is no advice to buy or sell.',
        'A date for a report is only expected, from the date of last year.',
        ...some(mac, 'A Mac notification never contains your holdings or amounts.'),
      ],
    },
    {
      id: 'news',
      title: 'News in three views',
      chapter: 'Start',
      pages: ['news'],
      what: 'Headlines about your companies and the Egyptian market, with a link to the article. Each of the three buttons shows something else.',
      steps: [
        'Choose a view. **“30 seconds”:** index, three largest price moves, new notices, up to five headlines of today and yesterday. **“3 minutes”:** each company with news in the last seven days, with its headlines, price move and figures. **“All headlines”:** every headline, with filters.',
        'Read the sentence below the buttons: it says what is shown and how much.',
        'Read headline, date and source. Click the source to read the article there.',
        'Press “Look for news now” to look again.',
        'To correct the name of a company, open “Sources and names”. Separate several names with commas, also in Arabic.',
        'If headlines use only a part of a name, open “Short names in headlines” and enter it. Example: “Amber” for Amber Mills. Enter other companies that are called alike with their full names, for example Amber Shipping.',
      ],
      read: [
        'Headlines that name your company come first, then news about the market.',
        'Articles under “Also mentioned in” name your company only in the text. They may be mainly about another company.',
        '“News collected only since” with a date means that not all of the last seven days could be read yet.',
      ],
      not: [
        '“No headline found” does not mean that nothing happened. Some websites give only the beginning of an article, and a source may have failed.',
        'The articles are not checked. A price move beside a headline does not mean that the news caused it.',
      ],
    },
    {
      id: 'stock',
      title: 'Watchlist and analysing a stock',
      chapter: 'My companies',
      pages: ['watchlist', 'analyse'],
      what: 'One part for each company: price, figures, model value, dividend, signal, levels and the main risk.',
      steps: [
        'Type a ticker on “Watchlist” and press “Add company”. Example: XAAA.',
        'Open “My own companies, or only watching” on “Watchlist”. A company without shares counts as only watching by itself. You can change it for each company.',
        'Click the company in the menu.',
        'Choose “30 seconds”, “3 minutes” or “Full article”.',
        'On “Analyse stocks” you look at a company without adding it. If something is missing, one sentence says what it is and how you get it. You can also enter the figures yourself and press “Calculate”.',
        ...some(
          mac,
          'Figures from the reports of a company can be ready before its price is loaded. Then you confirm them first, on “Check figures”.',
        ),
      ],
      read: [
        'A dash means that a figure is missing. The reason is beside it.',
        'A P/E of 8 means that you pay eight years of today’s earnings.',
        'Prices of your own companies and the index are loaded first, those you only watch last. If the requests of a day are used up, a watched company waits for another day.',
        ...some(!mac, 'Values need company figures. You get them with a file, or you enter them yourself.'),
      ],
      not: ['A low P/E alone does not make a share cheap. Earnings can fall or contain a one-off gain.'],
    },
    {
      id: 'year',
      title: 'A changed financial year and old figures',
      chapter: 'My companies',
      pages: [],
      what: 'A warning when the last full year of a company is old, for example because it moved the end of its year.',
      steps: [
        'Read the period beside each figure.',
        'Read the warning “Old figures”.',
        'Open “Newer results, only for information”.',
        'Wait for the next full year. A notice tells you when the report is expected.',
      ],
      read: [
        'Example: Amber Mills ended its year in March and now ends it in September. Between them is a period of only six months. It is never used as a year, because half a year of profit would make the P/E look twice as high.',
        'The last full year stays in use and is marked as old.',
      ],
      not: [
        'It does not say how the business did since then. For that, look at the newer results and the last 12 months. They are only for information.',
      ],
    },
    {
      id: 'splits',
      title: 'Splits and free shares',
      chapter: 'My companies',
      pages: [],
      what: 'A question when a price jumps or a split is reported.',
      steps: [
        'Press “Check for splits” under “My prices” from time to time.',
        'If there is a question, look for the announcement of the company at the exchange or on its website.',
        'If it was a split, press “Real split: adjust older prices”. If not, press “Not a split: never adjust”.',
        'If only the price jumped and the move was real, press “Real price move: use the prices”.',
      ],
      read: [
        'At a split of 5 for 1 you have five times as many shares, each at a fifth of the price. Your wealth is the same. After your answer, older prices are divided by 5, so that they can be compared.',
      ],
      not: [
        'Until you decide, there are no levels, no price move and no gain for this company.',
        'A merger is not a split.',
      ],
    },
    {
      id: 'opinions',
      title: 'Opinions of analysts',
      chapter: 'Compare and judge',
      pages: [],
      what: 'Published ratings and price targets with the house, the date and a link.',
      steps: mac
        ? [
            'Open “Check figures” and look at “Opinions of analysts”.',
            'Open the link and compare house, opinion, price target and date.',
            'Press “Correct”. Then the opinion appears on the page of the company.',
            'You can also add one yourself: open a company, then “Enter a published rating”.',
          ]
        : [
            'Open a company, then “Enter a published rating”.',
            'Enter the rating, who published it, the date and the link. The price target is optional.',
            'Press “Save rating”. EGX Desk does not look for opinions by itself in this copy.',
          ],
      read: [
        'Look at the date. Opinions older than three months are marked “Old”.',
        'A price target from before a split is adjusted, and the page says so.',
      ],
      not: [
        'They are opinions, not facts. They never change the model value, the scores or your signal.',
        'That there is no opinion is neither good nor bad.',
      ],
    },
    {
      id: 'compare',
      title: 'Compare my stocks',
      chapter: 'Compare and judge',
      pages: ['ideas'],
      what: 'Which of your companies meet your filters for P/E, return on equity, dividend yield and debt.',
      steps: ['Move the four sliders.', 'Read “Filters met”.', 'Look at each tick, cross and dash.'],
      read: [
        '“3 of 3 known” means that one figure is missing and three filters are met. A dash counts neither for nor against a company.',
        'The debt of banks cannot be compared with that of other companies.',
      ],
      not: ['Meeting more filters does not make a share a good investment.'],
    },
    {
      id: 'inflation',
      title: 'Inflation and “In today’s money”',
      chapter: 'My money',
      pages: [],
      what: 'What a later amount could buy at today’s prices, and which growth rates are below inflation.',
      steps: [
        'Open “Portfolio planner”, choose companies and read “In today’s money” under each case.',
        'Once a month look up the new annual urban inflation of CAPMAS.',
        'Enter the figure, its month and its source under “Worth in today’s money”. The page reminds you when the figure is older than two months.',
      ],
      read: [
        'Example with 10% inflation: EGP 1,000 become EGP 1,080. That looks like a gain of 8%. But what cost EGP 1,000 now costs EGP 1,100. In today’s money you have about EGP 982. So a gain below inflation is a loss in buying power.',
        '“Below inflation” beside a growth rate means the same for a company: its profit grows in pounds, but buys less each year.',
      ],
      not: ['The figure is past inflation, not a forecast. It changes no model value and no signal.'],
    },
    {
      id: 'portfolio',
      title: 'My portfolio',
      chapter: 'My money',
      pages: ['portfolio'],
      what: 'For each purchase, each company and all together: price gain, gain with dividends, and real gain after inflation.',
      steps: [
        'Under “Add a purchase” enter company, date, number of shares and price as they were on that day.',
        'Under “Add a dividend” enter the whole amount you received and the date.',
        'If you sold shares, use “Add a sale”. Do not change the purchase.',
        'Under “Price index to check” compare “in a year” of each month with the annual urban inflation of CAPMAS for the same month. Press “Correct” or “Wrong”. A difference of 0.1 comes from rounding.',
      ],
      read: [
        'Example: 100 shares of Blue Quay for EGP 1,000 are worth EGP 1,250 today. The price gain is 25%.',
        'You received a dividend of EGP 50 just now, so the gain with dividends is 30%.',
        'Prices rose by 20% since the purchase, so the EGP 1,000 you paid are EGP 1,200 in today’s money. (1,250 + 50) / 1,200 is 1.083, so the real gain is only about 8%.',
        '“Date missing” means that EGX Desk cannot know how much inflation to count. Then it shows no real gain for that purchase.',
      ],
      not: [
        'The newest months of inflation are missing, because the price index is published some weeks later. They are never estimated. Until they arrive, the real gain looks a little too high.',
        'EGX Desk adds no fees itself. They are included if the price you entered already contains them. Only if it does not, enter them under “Fees, EGP, if not in the price”.',
        'Tax is not included, and gains are not per year.',
      ],
    },
    {
      id: 'backup',
      title: 'Backup, and putting it back',
      chapter: 'Privacy and help',
      pages: ['backup'],
      what: 'One locked file with everything you entered, for example companies, purchases, sales, dividends, gold and silver, settings and checked figures. The stored prices are in it too.',
      steps: [
        'Open “Backup and start”, choose a password with at least 12 characters, type it twice and press “Make the backup”.',
        'Write the password down and keep it away from the file.',
        'Chrome and Edge ask for the place. Other browsers save the file in the folder for downloads. Move it from there to another disk or a USB stick.',
        '**To put it back:** choose the file under “Put a backup back”, enter its password and press “Show what is in it”.',
        'Compare the date and the number of purchases, then press “Put this backup back”.',
        'On a new computer install EGX Desk first, then do the same there. Enter your EODHD key again.',
      ],
      read: [
        'After 30 days the first page reminds you.',
        'A good test: open your new file with “Show what is in it”. “There is nothing to put back, and the backup is fine.” means that it is complete.',
        'Putting it back replaces what you entered after the day of the backup. The files of today are kept in a folder of their own, so a mistake can be undone.',
      ],
      not: [
        'Nobody can open the file without the password, and EGX Desk cannot find it out.',
        mac
          ? 'Your EODHD key, the access of “iPhone at home” and the original reports of the companies are not in the file.'
          : 'Your EODHD key is not in the file.',
        'A backup on the same computer does not help if this computer breaks.',
      ],
    },
    {
      id: 'autostart',
      title: 'Start by itself',
      chapter: 'Privacy and help',
      pages: ['backup'],
      what: `Starts EGX Desk when you sign in to this ${computer}, so that no evening with new prices is missed. It is off until you switch it on.`,
      steps: [
        'Open “Backup and start”, go to “Start by itself” and press “Switch on”.',
        ...some(mac, 'If the Mac shows a message about a new background item, this is EGX Desk.'),
        'At the next sign-in the small text window and the page open by themselves. Keep the window open.',
        'To stop this, press “Switch off”.',
      ],
      read: ['If you moved the program to another folder, the page says so. Then press “Use this folder”.'],
      not: [`It does not wake a sleeping ${computer}. While it sleeps, no prices are loaded.`],
    },
    {
      id: 'privacy',
      title: 'Privacy',
      chapter: 'Privacy and help',
      pages: [],
      what: 'The green bar at the top says “Private: real data, only on this computer”.',
      steps: mac
        ? [
            'Look at the bar at the top before you type anything.',
            'Enter holdings only in your own copy.',
            'Never send anybody the folder “private” or the file “.env”.',
          ]
        : [
            'Look at the bar at the top before you type anything.',
            '“Start and key” shows the folder with your data. Give it to nobody, because it contains your purchases and your key.',
            'If you ask for help, send no key and no pictures with prices or purchases.',
          ],
      read: [
        'Everything you enter stays in files on this computer.',
        'The public website of EGX Desk looks the same, but its companies and figures are invented.',
      ],
      not: ['A private copy does not protect you from people who can use your computer or have a copy of your files.'],
    },
    {
      id: 'problems',
      title: 'When something does not work',
      chapter: 'Privacy and help',
      pages: [],
      what: 'The most common problems and what to do. Your data is safe in all these cases, because it stays in the files on your computer.',
      steps: [
        `**The page does not open.** Open ${program} and wait until the small window says that EGX Desk is running. The page then opens by itself.${mac ? ' If the window says that Node.js is missing, install it from the address shown.' : ' If it does not, type http://localhost:4180 into your browser.'}`,
        `**The small text window was closed.** EGX Desk has stopped. Open it again, then reload the page. While it is closed or the ${computer} sleeps, no prices and no news arrive.`,
        '**“Your last change is not saved yet.”** EGX Desk is not running or was restarted. Open it if needed, reload the page and check your last entry.',
        '**“Please restart EGX Desk”.** The page and the program are from different versions, or the page could not be shown. Close the small window, open EGX Desk again, then reload the page.',
        '**The red bar “Old prices”.** Read the reason in the bar and under “My prices”. If the prices are late, wait for the next try. On a holiday of the exchange nothing is wrong: enter it under “My prices”, and the bar goes away.',
        '**No internet.** Stored prices and figures still work. EGX Desk tries again by itself when the connection is back.',
        ...some(
          !mac,
          '**“EODHD does not accept this key”.** Copy the API token again, without a space before or after it.',
          '**“This file is damaged or was changed.”** Nothing was changed on your computer. Ask the sender to send the file again.',
        ),
      ],
      read: ['If a message names a next try, you can simply wait. If it names none, follow its text.'],
      not: [
        'If a problem comes back after a restart, note the exact words of the message.',
        mac
          ? 'Do not delete files in the folder “private” to repair something.'
          : 'Do not delete files in the folder with your data to repair something.',
      ],
    },
    ...both(true, fromAToZ([...WORDS, ...OWN_WORDS, ...(mac ? MAC_WORDS : [])])),
  ];
}
