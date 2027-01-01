// The topic of the investment diary: for the demo and for the owner's Mac. Other copies do not have this page.
import type { Topic } from './types';

export const diaryTopic = (mac: boolean): Topic => ({
  id: 'diary',
  title: 'Investment diary',
  chapter: 'My money',
  pages: ['diary'],
  what: 'Your own reasons for buying a share, and what would make you sell it. The program shows them again when it matters.',
  steps: [
    'Open “Investment diary” and choose a company and a date.',
    'Write under “Why I bought it” what you expect from the company. One or two sentences are enough.',
    'Write under “What would make me sell” something you can check later, for example that the profit falls two years in a row.',
    'Press “Save note”.',
    'If you think differently later, press “Write a new note”. The older note stays under “Older notes”.',
  ],
  read: [
    'The box “Read my own reason again” appears beside a company when its price is at or below your lower limit, or when its newest checked profit is lower than one year before. A loss counts too.',
    'Example: you bought Amber Mills because its profit rose every year. Now the profit of nine months is EGP 8 million, after EGP 10 million one year before. Your own sentence appears again beside the company.',
    '“Not looked at” names what is missing, for example a model value. Then the program stays silent instead of guessing.',
    'A note is only deleted after a question.',
    ...(mac
      ? [
          'The notes are on this Mac and in the encrypted backup. They are not on the iPhone, not in notices and not in “Share figures”.',
        ]
      : ['The notes at the beginning are invented. What you write stays in this browser.']),
  ],
  not: [
    'It is no advice. The program does not judge whether your reason is good, and never says that you should buy or sell.',
    'It does not understand your words. It cannot notice that your own condition for selling has come true.',
  ],
});
