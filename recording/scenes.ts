// The videos of the Handbook. Each one has the name of its topic. The texts below appear in the picture.
import type { Page } from '@playwright/test';
import type { Stage } from './stage.ts';

export interface Scene {
  /** the topic of the Handbook */
  id: string;
  /** for the public demo, for the private copies, or for both */
  copy: 'both' | 'demo' | 'own';
  /** which program is recorded: the public demo, or the private copy with invented companies */
  site: 'demo' | 'own';
  hash: string;
  /** parts that this video is not about */
  hide?: string;
  seconds: [least: number, most: number];
  play: (s: Stage, page: Page) => Promise<void>;
}

export const SCENES: Scene[] = [
  {
    ...{ id: 'planner', copy: 'both', site: 'demo', hash: 'planner', seconds: [35, 50] },
    async play(s, page) {
      await s.say('The planner divides an amount among companies. It buys nothing.', 3.5);
      await s.say('1. Enter the amount.', 1);
      await s.type(page.locator('#pl-amt'), '100000');
      await page.locator('#pl-amt').blur();
      await s.wait(0.8);
      await s.remember();
      await s.say('2. Choose the mix of growth and income.', 1);
      await s.slide(page.locator('#pl-gp'), 70);
      await s.remember();
      await s.wait(1);
      await s.say('3. Set your rules: what comes first, how many companies, and more.', 1);
      await s.show(page.locator('.sec').first());
      await s.choose(page.locator('#pl-rg'), 'pe');
      await s.wait(1);
      await s.remember();
      await s.say('4. Press “Fill with the top matches”, or tick companies yourself.', 1);
      await s.show(page.locator('.chk').first(), 130);
      await s.click(page.locator('#plfill'));
      await s.show(page.locator('.sec').nth(1));
      await s.wait(2);
      await s.remember();
      const split = page.locator('.sec').nth(2);
      await s.say('5. Look at the split: whole shares only. The rest stays in cash.', 0.5);
      await s.show(split);
      await s.wait(3.5);
      await s.remember();
      await s.say('6. Compare three examples after one year with a bank deposit.', 0.5);
      await s.show(page.locator('.sec', { hasText: '4. Possible value after one year' }).last(), 38);
      await s.wait(4);
      await s.remember();
      await s.say('They are examples, not limits. A loss can be larger. This is no advice.', 4);
    },
  },
  {
    ...{ id: 'portfolio', copy: 'both', site: 'own', hash: 'portfolio', seconds: [35, 50] },
    // Gold and silver have their own topic
    hide: '#metals, #austria-check',
    async play(s, page) {
      const buy = page.locator('form[data-new="buy"]');
      const div = page.locator('form[data-new="div"]');
      await s.say('“My portfolio” shows what your purchases really gained.', 3);
      await s.say('1. Enter a purchase as it was on that day.', 0.8);
      await s.show(buy);
      await s.choose(buy.locator('[name=t]'), 'XBBB');
      await s.type(buy.locator('[name=d]'), '2025-06-15');
      await s.type(buy.locator('[name=n]'), '100');
      await s.type(buy.locator('[name=p]'), '10');
      await s.remember();
      await s.click(buy.locator('button'), 0.5, page.locator('[data-gain=XBBB]'));
      await s.say('2. Enter the dividends you received: the whole amount.', 0.8);
      await s.show(div);
      await s.choose(div.locator('[name=t]'), 'XBBB');
      await s.type(div.locator('[name=d]'), '2026-12-20');
      await s.type(div.locator('[name=a]'), '50');
      await s.click(div.locator('button'), 0.5, page.getByText('dividends received EGP 50.'));
      await s.show(page.locator('#inflation-note'));
      const tile = (id: string) => page.locator(`[data-total="${id}"]`);
      await s.say('Paid EGP 1,000, worth EGP 1,250 today: the price gain is 25%.', 0.5);
      await s.mark(tile('price'));
      await s.wait(4);
      await s.remember();
      await s.say('With the dividend of EGP 50 it is 30%.', 0.5);
      await s.mark(tile('total'));
      await s.wait(3);
      await s.say('But prices rose by 20% meanwhile. The real gain is only about 8%.', 0.5);
      await s.mark(tile('real'));
      await s.wait(5);
      await s.mark();
      await s.say('Months without an official figure are never estimated. This is no advice.', 4);
    },
  },
];
