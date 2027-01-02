// Words that only the private copies need. The public demo does not contain this file.
import type { Word } from './types';

/** On the Mac and on Windows */
export const OWN_WORDS: Word[] = [
  {
    word: 'Backup',
    also: ['backups'],
    text: 'A second copy of your data, in case the computer breaks.',
  },
  {
    word: 'EODHD',
    text: 'The company from which the closing prices come. Its free plan allows 20 requests a day.',
  },
  {
    word: 'Financial year',
    text: 'The twelve months for which a company counts its profit. They do not have to begin in January.',
  },
  {
    word: 'Harmonised index',
    text: 'A price index that all countries of the European Union calculate in the same way. That of Austria is used for gold and silver bought in euros.',
  },
  {
    word: 'Key',
    text: 'A long secret word that you get from EODHD. It shows that a request comes from your account. Give it to nobody.',
  },
  {
    word: 'Merger',
    also: ['mergers'],
    text: 'Two companies become one. The number of shares can change a lot, but it is not a split.',
  },
  {
    word: 'News feed',
    also: ['news feeds'],
    text: 'A list of the newest headlines that a website offers to programs.',
  },
  {
    word: 'Request',
    also: ['requests'],
    text: 'One question of the program to EODHD, for example for the prices of one company. 20 a day are free.',
  },
  {
    word: 'Treasury bills',
    text: 'Short loans to a state. Companies put cash into them and get interest.',
  },
  {
    word: 'TradingView',
    text: 'A website with charts. Here its prices are about 15 minutes delayed and only for viewing.',
  },
];
/** For pages that only the Mac has */
export const MAC_WORDS: Word[] = [
  {
    word: 'Auditor',
    also: ['auditors'],
    text: 'An independent person or firm that checks the yearly report of a company. A reservation means that the auditor does not agree with a part of it.',
  },
  {
    word: 'Certificate',
    text: 'A small file with which the iPhone can prove that it really talks to your Mac.',
  },
  {
    word: 'Earnings yield',
    text: 'The profit of one year as a part of the price. It is the P/E turned around: a P/E of 5 is an earnings yield of 20%.',
  },
  {
    word: 'Subsidiary',
    also: ['subsidiaries'],
    text: 'A company that belongs to another company.',
  },
  {
    word: 'Test signal',
    also: ['test signals'],
    text: 'Here: “Check buying”, “Check selling” or “Hold”, from your own fixed rules. It is a test and not proven, so it is no advice.',
  },
];
