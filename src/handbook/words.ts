// The glossary. Every topic uses the words in this meaning. All companies and amounts are invented.
import type { Word } from './types';

export const WORDS: Word[] = [
  {
    word: 'Average of 200 days',
    text: 'The average of the last 200 closing prices. It shows the direction of a whole year and hardly moves in a day. If the price is above it, the share has risen compared with the past months.',
  },
  {
    word: 'Closing price',
    also: ['closing prices'],
    text: 'The official price of a share at the end of a trading day. In Egypt it is an average price, so it can differ from the last trade.',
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
    word: 'Free cash flow',
    text: 'The money that the business brought in, minus what it spent on machines and buildings. EGP 6 million came in and EGP 2 million were spent, so EGP 4 million are free.',
  },
  {
    word: 'Free shares',
    text: 'The company gives new shares to its owners without payment, usually from its reserves. The price normally falls in step, so you are not richer. With one free share for four, 100 shares become 125.',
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
    word: 'Model value',
    text: 'What a share is worth by a formula and its assumptions. With other assumptions it is another number, so it is an estimate and no price target.',
  },
  {
    word: 'One-off gain',
    also: ['one-off gains'],
    text: 'A gain that does not come from the daily business and may not come again, for example from selling a building. Amber Mills earns EGP 12 million, and EGP 2 million of it come from a sold building. Without this gain it is EGP 10 million.',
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
    word: 'Price target',
    also: ['price targets'],
    text: 'The price that an analyst expects, usually within a year. It is an opinion, not a promise.',
  },
  {
    word: 'Real gain',
    text: 'The gain after inflation. If EGP 100 become EGP 121 while prices rise by 10%, the real gain is 10%, because 121 / 1.10 is 110.',
  },
  {
    word: 'Recession',
    text: 'Here: the economy is smaller than one year before, two quarters in a row. News often compare with the quarter before instead and can use the word earlier.',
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
    word: 'Split',
    also: ['splits'],
    text: 'One share becomes several, and the price falls in step. 100 shares at EGP 40 become 500 shares at EGP 8. You own as much as before.',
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
];
