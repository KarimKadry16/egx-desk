// The glossary. Every topic uses the words in this meaning. All companies and amounts are invented.
import type { Word } from './types';

export const WORDS: Word[] = [
  {
    word: 'Analyst',
    also: ['analysts'],
    text: 'A person whose job is to study companies, for example at a bank. Analysts publish ratings and price targets. They can be wrong.',
  },
  {
    word: 'Average of 200 days',
    text: 'The average of the last 200 closing prices. It shows the direction of a whole year and hardly moves in a day. If the price is above it, the share has risen compared with the past months.',
  },
  {
    word: 'Brent oil',
    text: 'Oil from the North Sea. Its price is used in many parts of the world. It is given for a barrel, which is about 159 litres.',
  },
  {
    word: 'Buying power',
    text: 'What you can buy with your money. If prices rise and your money stays the same, its buying power falls.',
  },
  {
    word: 'Capital return',
    text: 'Here: one of the five scores. It compares the dividend with the price, and takes points away if the dividend is higher than the profit.',
  },
  {
    word: 'Cash from operations',
    text: 'The cash that the daily business brought in. A sale counts in the profit at once, but the customer may pay later. So cash and profit can differ.',
  },
  {
    word: 'Central bank',
    also: ['central banks'],
    text: 'The bank that decides about the interest rates and the money of a country. If it raises the rates, deposits bring more and loans cost more.',
  },
  {
    word: 'Closing price',
    also: ['closing prices'],
    text: 'The official price of a share at the end of a trading day. In Egypt it is an average price, so it can differ from the last trade.',
  },
  {
    word: 'Dealer price',
    also: ['dealer prices'],
    text: 'What a dealer pays you for a piece of gold or silver. It is usually lower than the world price. You type it in yourself. After 30 days it is not used any more.',
  },
  {
    word: 'Debt to equity',
    text: 'The debt of a company compared with its equity. Debt means loans and bank credit, without lease obligations. Debt of EGP 10 million and equity of EGP 25 million give 0.4.',
  },
  {
    word: 'Deposit rate',
    text: 'The interest for money in a bank. EGX Desk uses the rate of the central bank for banks. At 20% a year, EGP 1,000 bring about EGP 200 in a year. Your own bank may pay less.',
  },
  {
    word: 'Dividend',
    also: ['dividends'],
    text: 'Money that a company pays to its owners, for each share. With a dividend of EGP 2 a share, 100 shares bring EGP 200 before tax.',
  },
  {
    word: 'Dividend yield',
    text: 'The dividend of one year as a part of the price. A dividend of EGP 2 at a price of EGP 40 is a yield of 5%.',
  },
  {
    word: 'Downturn',
    text: 'A phase of the economy: growth is lower than usual and still falling. The economy can still grow a little. If it shrinks, it is a recession.',
  },
  {
    word: 'Earnings per share',
    text: 'The profit of one year divided by the number of shares. A profit of EGP 5 million and 1 million shares give EGP 5 a share.',
  },
  {
    word: 'Equity',
    text: 'What would be left for the owners if the company paid all its debts, by the figures in its report. Blue Quay has EGP 60 million and owes EGP 35 million, so its equity is EGP 25 million.',
  },
  {
    word: 'Fine gold',
    also: ['pure gold'],
    text: 'The gold in a piece without the other metals. A 21 karat bracelet of 20 grams contains 17.5 grams of fine gold.',
  },
  {
    word: 'Forward P/E',
    text: 'The price of a share divided by the earnings that are expected for the next year. It is an estimate. Amber Mills costs EGP 40 and is expected to earn EGP 8 a share, so it is 5.',
  },
  {
    word: 'Free cash flow',
    text: 'The money that the business brought in, minus what it spent on machines and buildings. EGP 6 million came in and EGP 2 million were spent, so EGP 4 million are free.',
  },
  {
    word: 'Free shares',
    text: 'The company gives new shares to its owners without payment, usually from its reserves. The price normally falls in step, so you are not richer. With one free share for four, 100 shares become 125.',
  },
  {
    word: 'Geopolitical Risk Index',
    also: ['risk index'],
    text: 'A number made by two economists. A program looks how many newspaper articles are about wars, threats and tensions. The more there are, the higher it is. It looks at the whole world, not at one country.',
  },
  {
    word: 'Growth rate',
    also: ['growth rates'],
    text: 'How much something grows in a year, for example the profit of a company. At 10%, EGP 100 million become EGP 110 million. For the future it is an assumption, not a promise.',
  },
  {
    word: 'Holdings',
    text: 'The shares you own now, and how many of each.',
  },
  {
    word: 'Index',
    text: 'One number for the prices of many shares together. If it rises, most of the large shares in it have usually risen. A single share can still have fallen.',
  },
  {
    word: 'Inflation',
    text: 'How much prices rose, usually within a year. At 10%, what cost EGP 100 now costs EGP 110.',
  },
  {
    word: 'Karat',
    text: 'How much of a piece is gold, in 24 parts. 24 karat is almost pure gold. 21 karat is 21 / 24, which is 87.5%.',
  },
  {
    word: 'Lease obligations',
    text: 'The rent a company must still pay under contracts for shops, land or machines. They are shown beside the debt, never as a part of it. Blue Quay has loans of EGP 8 million and lease obligations of EGP 1 million, so its debt is EGP 8 million.',
  },
  {
    word: 'Lower limit',
    also: ['upper limit'],
    text: 'Your own two limits around the model value. With a model value of EGP 100 and 25% for both, the lower limit is EGP 75 and the upper limit is EGP 125.',
  },
  {
    word: 'Making charges',
    text: 'What you pay for the work on a coin, a bar or a piece of jewellery. A dealer normally does not pay it back.',
  },
  {
    word: 'Model value',
    text: 'What a share is worth by a formula and its assumptions. With other assumptions it is another number, so it is an estimate and no price target.',
  },
  {
    word: 'One-off gain',
    also: ['one-off gains'],
    text: 'A gain that does not come from the daily business and may not come again, for example from selling a building. Amber Mills earns EGP 12 million, and EGP 2 million of it come from a sold building. Without this gain it is EGP 10 million.',
  },
  {
    word: 'Open gain',
    also: ['open gains'],
    text: 'A gain with shares you still own. You paid EGP 10 and the price is EGP 12, so it is 20%. It changes with the price.',
  },
  {
    word: 'Ounce',
    also: ['troy ounce'],
    text: 'The unit for world prices of gold and silver. This troy ounce is 31.1035 grams, a little more than the ounce in a kitchen.',
  },
  {
    word: 'P/E',
    text: 'The price of a share divided by the earnings per share. Amber Mills costs EGP 40 and earns EGP 5 a share, so the P/E is 8.',
  },
  {
    word: 'Pivot',
    text: 'A middle price for the next trading day: the highest, the lowest and the closing price of the last day, added and divided by three. It says nothing about what the company is worth.',
  },
  {
    word: 'Portfolio',
    text: 'All your shares together.',
  },
  {
    word: 'Price index',
    also: ['price indexes'],
    text: 'One number for the prices of many goods, for example food and rent. If it rises from 100 to 110, prices have risen by 10%. Inflation is calculated from it.',
  },
  {
    word: 'Price pressure',
    text: 'Here: how strongly prices rise in a country. It is high if inflation is high, or if inflation rose a lot within a year.',
  },
  {
    word: 'Price target',
    also: ['price targets'],
    text: 'The price that an analyst expects, usually within a year. It is an opinion, not a promise.',
  },
  {
    word: 'Purity',
    text: 'Which part of a piece is pure metal. Silver with 925 of 1,000 is 92.5% silver. For gold it is often given in karat.',
  },
  {
    word: 'Quarter',
    also: ['quarters'],
    text: 'Three months. A year has four of them. Many figures of companies and countries are published for each quarter.',
  },
  {
    word: 'Ready-made piece',
    also: ['ready-made pieces'],
    text: 'Here: a common bar or coin from a list, for example a gold bar of 10 g. The program knows its weight and purity, so you have to type less.',
  },
  {
    word: 'Real gain',
    text: 'The gain after inflation. If EGP 100 become EGP 121 while prices rise by 10%, the real gain is 10%, because 121 / 1.10 is 110.',
  },
  {
    word: 'Realised gain',
    also: ['realised gains'],
    text: 'A gain with shares you sold. You paid EGP 10 and received EGP 12, so it is 20%. Later prices do not change it.',
  },
  {
    word: 'Recession',
    text: 'Here: the economy is smaller than one year before, two quarters in a row. News often compare with the quarter before instead and can use the word earlier.',
  },
  {
    word: 'Required return',
    text: 'What a share should bring in a year, so that it is worth its risk to you. If you ask for more, the model value becomes lower.',
  },
  {
    word: 'Resistance',
    text: 'A price at which rises have stopped before. It can break.',
  },
  {
    word: 'Return on equity',
    text: 'The profit of one year as a part of the equity. A profit of EGP 5 million on equity of EGP 25 million is 20%.',
  },
  {
    word: 'RSI',
    text: 'A number from 0 to 100 that compares the rises and falls of the last days. 70 or more: the price has risen fast. 30 or less: it has fallen fast. It says nothing about what the company is worth.',
  },
  {
    word: 'Safety margin',
    text: 'How far the price should be below the model value, in case the estimate is wrong. With a model value of EGP 100 and a margin of 25%, this is EGP 75.',
  },
  {
    word: 'Score',
    also: ['scores'],
    text: 'A number from 0 to 100 from a simple formula. It helps you to sort companies and is no advice.',
  },
  {
    word: 'Scorecard',
    text: 'A list of saved expectations. Later it shows which were right and which were wrong. An expectation is never changed afterwards.',
  },
  {
    word: 'Sector',
    also: ['sectors'],
    text: 'A group of companies with a similar business, for example banks or food.',
  },
  {
    word: 'Split',
    also: ['splits'],
    text: 'One share becomes several, and the price falls in step. 100 shares at EGP 40 become 500 shares at EGP 8. You own as much as before.',
  },
  {
    word: 'Strategy meeting',
    also: ['strategy meetings'],
    text: 'A meeting of a central bank about its plans for a longer time. No decision about interest rates is planned on this day.',
  },
  {
    word: 'Support',
    text: 'A price at which falls have stopped before. It can break too.',
  },
  {
    word: 'Ticker',
    also: ['tickers'],
    text: 'The short name of a share at the exchange, only letters. In this Handbook XAAA stands for Amber Mills and XBBB for Blue Quay.',
  },
  {
    word: 'Trading volume',
    text: 'How many shares changed hands. If usually 100,000 shares are traded a day and now 50,000, the volume is low: few people took part in the newest price.',
  },
  {
    word: 'Usual daily swing',
    text: 'How far a price normally moves in one day. If it is 2% and the share costs EGP 50, a move of EGP 1 is an ordinary day.',
  },
  {
    word: 'Usual level',
    text: 'Here: the middle one of up to 20 earlier growth figures. Half of them are higher and half are lower. It is also called the median.',
  },
  {
    word: 'Watchlist',
    text: 'Your list of companies that you want to follow. You do not have to own them.',
  },
  {
    word: 'World price',
    also: ['world prices'],
    text: 'The price of pure gold, silver or oil on the large markets of the world, in US dollars. Shops and dealers have other prices.',
  },
];
