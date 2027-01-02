// Topics that every copy has. `own`: a private copy with real companies, not the public demo.
import type { Topic, Word } from './types';

/** `words`: the glossary of this copy, from A to Z */
export const both = (own: boolean, words: Word[]): Topic[] => [
  {
    id: 'value',
    title: 'Model value and my signal',
    chapter: 'Compare and judge',
    pages: [],
    what: 'An estimate of what a share is worth under certain assumptions, and whether the price is below, between or above your limits.',
    steps: [
      'Open a company on “Watchlist”.',
      own
        ? 'Read “Model value and what changes it”: the starting figure, the growth rate and its reason, and the values with lower and higher growth.'
        : 'Read the sentence below its name: how far the price is above or below the model value.',
      'Press “Full article” to see “How the model value is built” and the table “If the assumptions are wrong”.',
      'Move the sliders there to change the required return. On “Summary table” you change your lower and upper limit.',
    ],
    read: [
      'Example: the model value is EGP 100, and both limits are 25%. At EGP 75 or less the signal is “At or below my lower limit”. At EGP 125 or more it is “At or above my upper limit”. Between them it is “Between my limits”.',
      ...(own
        ? ['“Uncertain” means that older and newer figures lead to different signals. Then read the reason beside it.']
        : []),
      'Banks have their own formula, because free cash flow says little about a bank.',
    ],
    not: [
      'The model value is not a price target. A small change of the growth rate can change it a lot.',
      'The signal only compares two numbers. It knows nothing about you and is no advice.',
    ],
  },
  {
    id: 'levels',
    title: 'Support and resistance',
    chapter: 'Compare and judge',
    pages: [],
    what: 'Prices where the share has turned before, and levels for the next trading day.',
    steps: [
      'Open a company and go to “Support and resistance”.',
      'Read the nearest support below the price and the nearest resistance above it.',
      'See under “Touched on” how many days came close to the level.',
      'Compare all companies in the table “Support and resistance” on “Summary table”.',
    ],
    read: [
      'Support is a price where falls have stopped, resistance a price where rises have stopped. More touches make a level more noticeable.',
      'A star marks the highest or lowest price of 52 weeks. It is used when there is no newer turning point.',
      'If a share trades little, levels are less reliable.',
    ],
    not: [
      'Levels say nothing about what the company is worth.',
      'Nobody knows whether a level will hold. Levels often break after news.',
    ],
  },
  {
    id: 'technical',
    title: 'Technical check',
    chapter: 'Compare and judge',
    pages: ['technical'],
    what: 'Five facts about the price of each company, one simple sentence, and a test whether such rules helped in the past.',
    steps: [
      'First look at the company figures: profit, debt and model value.',
      'Then open “Technical check” and read the sentence of the company.',
      'Look at the table: trend, support and resistance, speed, trading volume and the usual daily swing.',
      'Go to “Did such rules help in the past?” and read how many cases there are.',
      'Enter your own fee under “Fee for each purchase and each sale, %”. The result changes at once.',
    ],
    read: [
      'Trend: the price against its average of the last 200 trading days. More than 2% above is upward, more than 2% below is downward.',
      'Example: the average of Amber Mills is EGP 50 and the price is EGP 55. That is 10% above, so the trend is upward.',
      'Near means at most 3% away. “Risen fast” is an RSI of 70 or more, “Fallen fast” one of 30 or less.',
      'The test trades at the close of the day after the signal and looks 20 trading days ahead. It uses only what was known on that day.',
      'Example: bought at EGP 100 and sold at EGP 104. With a fee of 0.5% each time, about EGP 3 are left, not 4.',
      'Fewer than 30 cases prove nothing. Cases of the same share within 20 days count only once.',
      '“Not enough data” says how many days are still missing. Nothing is estimated.',
    ],
    not: [
      'It is no forecast and no advice, and never the only reason for a decision.',
      'A rule that was better in the past can fail tomorrow. With five rules, one often looks good by chance.',
      'In real life you do not get exactly the closing price, and little traded shares cost more than the fee.',
    ],
  },
  {
    id: 'summary',
    title: 'Summary table and scores',
    chapter: 'Compare and judge',
    pages: ['summary'],
    what: 'All companies in one place: scores, signals, opinions of analysts, levels, model value and dividend.',
    steps: [
      'Read the total in the column “Score”.',
      'Look at its five parts: value, growth, quality, safety and capital return.',
      'If a number surprises you, click the ticker and read the page of the company.',
      'Move the two sliders to change your limits for the signals.',
    ],
    read: [
      'Scores run from 0 to 100. The total is the average of the known parts and needs at least three of them. A star means that only three were known.',
      'A dash means that a figure is missing. It does not mean zero.',
    ],
    not: ['A high score is no advice to buy. The formulas are simple and only help you to sort.'],
  },
  {
    id: 'groups',
    title: 'Growth and income',
    chapter: 'Compare and judge',
    pages: ['groups'],
    what: 'The companies in groups: growth, income, both, or not divided.',
    steps: [
      'Set the two lines with the sliders: the growth a year and the dividend yield.',
      'Read the chart: growth goes to the right, dividend yield goes up.',
      'Read the lists and the warnings beside the companies.',
    ],
    read: [
      '“Growth” means that a return should come mainly from rising profits, “Income” mainly from dividends.',
      'A company below both lines is listed under the group to which it is closer: “Below the line, but leans to growth” or “Below the line, but leans to income”.',
      ...(own
        ? [
            'The growth rate is the one you approved or entered. It includes inflation. “Below inflation” means that the profit grows in pounds, but buys less each year.',
          ]
        : []),
    ],
    not: [
      'The yield uses the last dividend. The next one can be lower.',
      'A group does not say whether a share is cheap or expensive.',
    ],
  },
  {
    id: 'planner',
    title: 'Portfolio planner',
    chapter: 'My money',
    pages: ['planner'],
    what: 'How an amount could be divided among companies, and three examples of its value after one year beside a bank deposit.',
    steps: [
      'Enter the amount and the mix of growth and income.',
      'Set “1. My selection rules”.',
      'Tick companies yourself under “2. My companies”, or press “Fill with the top matches”. Nothing is chosen before you do this.',
      'Change the part of each company in percent if you want. “Split equally again” takes this back.',
      'Read the warnings first, then “4. Possible value after one year”.',
    ],
    read: [
      '**Weak case:** no growth, a falling price and half the dividend. **Middle case:** half of the growth. **Strong case:** the full growth, but at most 40%.',
      'Only whole shares are counted. The rest stays in cash.',
      ...(own ? ['If cash is left, a second value shows the result with interest on it.'] : []),
    ],
    not: [
      'The three cases are examples, not limits. A loss can be larger than in the weak case.',
      'Fees, tax and changes of the pound are not included.',
      'The planner buys nothing.',
    ],
  },
  {
    id: 'markets',
    title: 'Gold, silver, oil',
    chapter: 'Compare and judge',
    pages: ['markets'],
    what: `${own ? 'World' : 'Invented'} prices of gold (24 karat), silver and Brent oil: the last closing price, its changes, the highest and lowest of the past 12 months, and a chart.`,
    steps: [
      'Read the line with the three prices on “Overview”, or open “Gold, silver, oil”.',
      'Look at the date of each price first.',
      'For gold and silver, read “Euros per gram” and “Egyptian pounds per gram”. The calculation stands below each number.',
      'Touch the chart to see the price of one day.',
      ...(own ? ['Open “Chart from TradingView, only for viewing” to see the price of today.'] : []),
    ],
    read: [
      'Example with invented numbers: gold costs $3,110.35 per ounce. Divided by 31.1035 this is $100 per gram. If one euro is $1.25, it is 80 euros. If one dollar is EGP 50, it is EGP 5,000.',
      'The price in pounds can rise although gold itself does not: then the pound has become weaker.',
      'Gold with 21 karat contains 21 of 24 parts gold, so its gold is worth 21 / 24 of this price.',
      ...(own
        ? [
            'The program loads these prices once a day by itself. Your own shares and the index always come first. If too few of the 20 free requests are left, these prices wait. “Not the newest price” then gives the reason.',
            'The euro rate is the reference rate of the European Central Bank. It is published only for information.',
            'A dash means that there is no price or no exchange rate. The reason stands beside it.',
          ]
        : []),
    ],
    not: [
      'It is no shop price. Shops add making charges, tax and their own profit, and usually pay less when they buy.',
      'It is no forecast and no advice to buy or sell.',
    ],
  },
  {
    id: 'cycle',
    title: 'Economic cycle',
    chapter: 'Compare and judge',
    pages: ['cycle'],
    what: `In which phase the economy of ${own ? 'Egypt' : 'an invented country'} is: recovery, upswing, slowdown or downturn. A fixed rule decides it from the growth of the last quarters.`,
    steps: [
      'Read the box “Economic cycle” on “Overview”: the phase, the latest growth, price pressure and certainty.',
      'Press “See how this is calculated”. Under “What each phase means” you can choose every phase.',
      'Read “Why it says” with the numbers, and “Certainty” with everything that speaks against it.',
      'Go through the questions under “What to check”. They change with the phase you choose.',
      ...(own
        ? [
            'Open “Enter figures” after each decision of the central bank and when a new quarter is published. Enter the figure and its source.',
          ]
        : []),
    ],
    read: [
      'Example with invented numbers: growth was 3% and 3.4% in the last two quarters, on average 3.2%. In the two before it was 3.8%, and usual is 2.5%. So growth is higher than usual but falling: a slowdown.',
      '“Usual level” is the middle one of up to 20 earlier quarters. One extreme quarter hardly changes it.',
      '**Downturn or recession?** In a downturn, growth is lower than usual and falling, but the economy can still grow a little. In a recession it is smaller than one year before, two quarters in a row. Then the box also says “recession”.',
      '“Price pressure” is a separate line, made from inflation and its change in a year. If it is high, or if growth is close to a limit, certainty is always low.',
      '“Unclear” means that figures are missing, too old or too close to both limits. The program does not guess.',
      ...(own
        ? [
            'Growth figures appear about three months after the end of a quarter. If one is still missing after 100 days, or the interest rate is older than 60 days, a line reminds you.',
            'Below some questions stands the answer for your own shares. Example with invented numbers: 2 of 3 companies have a higher profit than one year before. The companies that are not counted are named with the reason.',
            'A report in US dollars counts where figures of the same report are compared, for example debt with equity. The currency stands beside it. Pounds are only shown with the rate printed in the same report. P/E and model value stay empty.',
            'Profit and inflation: the page compares the growth of the profit with the rise of the average price index in the same months.',
            'If growth rates you entered differ too much from the loaded ones, they are not used, and the page says so.',
          ]
        : []),
      '“Was the rule right?” compares every saved result with the figures known later.',
    ],
    not: [
      'It is no forecast. It says where the economy was in the last quarters, not what comes next.',
      'Share prices often move before the economy does. A phase is no reason to buy or sell.',
      'The past looks better than it was: the page uses figures that were corrected later.',
    ],
  },
  {
    id: 'whatif',
    title: 'What if?',
    chapter: 'Compare and judge',
    pages: ['whatif'],
    what: 'What happened to the index, your companies, gold and oil after an event, for example when interest rates rise, and what studies say about it.',
    steps: [
      'Open “What if?” and choose an event.',
      'Read “Counts when”. The sizes are fixed, so that not every small change is an event.',
      'Look at each price: expected up, down or unclear, how sure, and the range after 1, 5 and 20 trading days.',
      'Read the number of cases beside each range before you believe it.',
      'Go to “What studies say”. Studies that disagree stand there too, and each one says whether all of it was read or only its summary.',
      ...(own
        ? [
            'If “Did this happen?” appears, check the event and press “Yes, save the expectation” or “No, do not use it”.',
            'Look at “Scorecard: was it right?” after 20 trading days.',
            'Go to “Next dates of the central banks”. If dates were prepared for you, compare them with their source, then press “Use these dates”.',
          ]
        : ['Look at “Scorecard: was it right?”. It shows what was right and what was wrong.']),
    ],
    read: [
      'Example: −4.0% to +3.0% with 4 cases means that the worst of four cases was 4% lower after this time, and the best one 3% higher. The next case can lie outside.',
      'The grey bar shows what is usual without looking at events. If both bars look alike, the event changed little.',
      'With fewer than 10 cases, “How sure” is always low. With a single case there is no range.',
      '“Unclear” is a real answer. It means that the studies disagree, or that there are none.',
      'The reason beside a company comes only from confirmed figures, for example more loans than cash. It does not change the expectation.',
      'The scorecard keeps every expectation as it was on its day. One that is taken back stays in the list.',
      ...(own
        ? [
            'The program sees oil, pound, inflation and the risk index by itself. Changes of the US interest rate you enter under “Enter something by hand”, those of Egypt on “Economic cycle”.',
            'The risk index is the Geopolitical Risk Index. It looks at the whole world, not only at one region.',
            'On the day of a strategy meeting no decision about interest rates is planned.',
            'Each price that is loaded is kept, so the number of cases grows with time.',
          ]
        : []),
    ],
    not: [
      'It is no forecast and no advice to buy or sell. Nobody knows what happens next time.',
      'Oil, pound and crises often move together. The program cannot say which of them moved a price.',
      'It does not understand headlines. It only looks for fixed words, and you decide.',
    ],
  },
  {
    id: 'worth',
    title: 'Was it worth it?',
    chapter: 'My money',
    // A part of “My portfolio”, whose own topic comes first
    pages: ['portfolio'],
    what: 'Your shares beside the same money on the same days in the share index and in a bank deposit.',
    steps: [
      'Open “My portfolio” and go to “Was it worth it?”.',
      ...(own
        ? [
            'If prepared figures are shown, open their links, compare them, and press “These figures are right: use them”.',
          ]
        : []),
      'Read the sentence at the top, then the table.',
      'Compare “My shares, with dividends” with “Bank deposit”, and “My shares, without dividends” with the index below it.',
      'Open “Each company” to see one line for every company.',
      'Enter the fees of a purchase only if they are not in the price already. Then nothing counts twice.',
    ],
    read: [
      'Example: you paid EGP 1,000 for Amber Mills. The shares are worth EGP 1,300 today, so the gain without dividends is 30%. With a dividend of EGP 100 it is 40%.',
      'If the index rose from 1,000 to 1,500 points since that day, the same EGP 1,000 would have gained 50% there. The shares gained less than the index.',
      'The index contains no dividends. That is why your gain without dividends stands beside it.',
      '**Per year:** the one yearly rate that fits to all your payments and their days. It is shown only if your money was invested for 365 days or longer on average.',
      'All four lines are about the same purchases. A purchase without an index value or a deposit rate is left out of all four and named. All purchases together then stand in a second table.',
    ],
    not: [
      'It does not say what comes next. A good or bad result of the past can turn.',
      'A normal bank account may pay less than the deposit rate of the central bank. Tax is not counted.',
      'Gold and silver are not part of it.',
      'It is no advice to buy or sell.',
    ],
  },
  {
    id: 'sales',
    title: 'Sold shares',
    chapter: 'My money',
    // A part of “My portfolio”, whose own topic comes first
    pages: ['portfolio'],
    what: 'What you gained with shares you sold, separate from the shares you still own.',
    steps: [
      'Open “My portfolio” and go to “Add a sale”.',
      'Enter company, date, number of shares and price as they were on that day. Do not change the purchase.',
      'Under “All fees and taxes taken off, EGP” enter what was taken off in total. Empty means zero.',
      'Read “Shares you sold: realised gains”. Each sale is also listed at its company, with a button to remove it.',
    ],
    read: [
      '**Open gain:** shares you still own, at today’s price. It changes every day. **Realised gain:** shares you sold. It changes only after inflation is counted.',
      'Example: you bought 100 shares of Blue Quay for EGP 1,000 and sold 40 of them at EGP 13, with fees of EGP 20. You received EGP 500. These 40 shares cost EGP 400, so the realised gain is 25%.',
      'The other 60 shares stay under “Shares you still own: open gains”, with EGP 600 paid.',
      'The oldest shares count as sold first. A purchase without a date counts as the oldest.',
      'If a dividend arrives after you sold everything, it still belongs to the shares you sold last.',
    ],
    not: [
      'Realised and open gains are never added.',
      'It is no tax calculation. Your broker or the tax office may count the shares differently.',
      'What you did with the money afterwards is not known.',
    ],
  },
  {
    id: 'metals',
    title: 'My gold and silver',
    chapter: 'My money',
    // The part is on the page “My portfolio”, whose own topic comes first
    pages: ['portfolio'],
    what: 'What your coins, bars and jewellery are worth at the world price, and what you gained in the currency you paid in.',
    steps: [
      'Open “My portfolio” and go to “Add gold or silver”.',
      'For a common bar or coin choose a “Ready-made piece”. It fills in kind, purity and grams. You can still change everything.',
      'For all other pieces choose the kind, and the metal and purity. Then enter the grams of one piece. For jewellery leave out the stones.',
      'Enter the number of equal pieces.',
      own
        ? 'Choose the currency you paid in. It decides which price index is used.'
        : 'Choose the currency you paid in. Euros are already chosen.',
      'Enter the date and the total paid, with making charges and tax. Write these two also in their own fields if you know them. Then press “Add this”.',
      'For the second line go to “What a dealer would pay”. Enter the price for one piece, its date and the dealer, then press “Save price”.',
      'The box “My gold” on “Overview” then shows the same figures. “Hide amounts” hides grams and money there; the percentages stay.',
      ...(own
        ? [
            'For purchases in euros compare some months under “Price index of Austria to check”, then press “These figures are correct: use them”. Before that no real gain in euros is shown.',
          ]
        : []),
    ],
    read: [
      'Example: a 21 karat bracelet of 20 grams contains 20 × 87.5% = 17.5 grams of pure gold. At €50 a gram the value at world price is €875.',
      'You paid €1,000, of this €150 making charges. The gain is −12.5%. The making charges are part of what you paid, but not of the value.',
      'Purchases in euros use the price index of Austria, purchases in pounds that of Egypt. The two are never mixed.',
      'The gain in euros does not change when only the Egyptian pound moves.',
      '“Total in each currency” adds shares and what you bought in pounds, and separately what you bought in euros. Pounds and euros are never added.',
      'Without the total paid, for example a gift, you see only the value. It is counted in the total, but not in the gain.',
      'Example for the second line: at the world price a gold bar is worth €500, and a dealer pays €480. The difference is −€20 or −4%.',
      'A dealer price older than 30 days, or a missing one, is left out and named. It is never estimated.',
      '“Please check the purity” appears if an entry says 24 karat but has the weight of a ducat, a sovereign or a Krugerrand. Nothing is changed.',
      'Without the date of purchase a piece is in the gain, but not in the gain after inflation. The page and the box “My gold” say how many pieces are missing there and why. A date is never estimated.',
    ],
    not: [
      'It is no offer of a dealer. The second line is only as good as the price you entered, and a dealer may pay less for damaged pieces.',
      'A collector may pay more for a rare coin. EGX Desk does not know that.',
      'It is no forecast and no advice to buy or sell.',
    ],
    ...(own
      ? {
          more: [
            {
              title: 'Where it appears',
              list: [
                'Here, on “My portfolio”, and in the box “My gold” on “Overview”, only on this computer. It is in no notice and in no file for another person, and no other device gets it.',
              ],
            },
          ],
        }
      : {}),
  },
  {
    id: 'words',
    title: 'Glossary',
    chapter: 'Words',
    pages: [],
    what: 'The most important words in one or two simple sentences. All companies and amounts are invented.',
    steps: [
      'In the other topics these words are underlined with dots. Click one to read its meaning there.',
      'Here you find all of them from A to Z.',
    ],
    read: words.map((w) => `**${w.word}:** ${w.text}`),
    words,
    not: ['No single figure shows whether a share is a good investment.'],
  },
];
