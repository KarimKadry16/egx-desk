// The videos and pictures of the Handbook. Each one has the name of its topic. The captions appear in the picture.
import type { Page } from '@playwright/test';
import type { Kind } from './own.ts';
import type { Stage } from './stage.ts';

export interface Scene {
  /** the topic of the Handbook */
  id: string;
  /** for the public demo, for the private copies, or for both */
  copy: 'both' | 'demo' | 'own';
  /** which program is recorded: the public demo, or a private copy with invented companies */
  site: 'demo' | 'own';
  /** which invented private copy */
  kind?: Kind;
  hash: string;
  /** parts that this video is not about */
  hide?: string;
  /** a picture instead of a video, described for people who cannot see it */
  text?: string;
  /** the bar at the top stays as it is, below the label */
  keepBar?: boolean;
  /** a picture of a wide table: more of the page, smaller letters */
  wide?: boolean;
  /** changes what the private copy sends to its page */
  change?: (page: string) => string;
  play: (s: Stage, page: Page) => Promise<void>;
}
const FRAME = { frame: true };

/** Later something is missing: the purchase of Amber Mills */
const loseAmber = (page: Page) =>
  page.evaluate(async () => {
    const { settings } = await (await fetch('/api/page')).json();
    const { XAAA: _lost, ...trades } = settings.trades;
    const body = JSON.stringify({ changes: { trades } });
    const answer = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    });
    if (!answer.ok) throw new Error('The purchase is still there.');
  });

const VIDEOS: Scene[] = [
  {
    ...{ id: 'planner', copy: 'both', site: 'demo', hash: 'planner' },
    async play(s, page) {
      await s.say('The planner divides an amount among companies. It buys nothing.', 3.5);
      await s.say('1. Enter the amount.', 1);
      await s.type(page.locator('#pl-amt'), '100000');
      await page.locator('#pl-amt').blur();
      await s.wait(0.8);
      await s.say('2. Choose the mix of growth and income.', 1);
      await s.slide(page.locator('#pl-gp'), 70);
      await s.remember();
      await s.wait(1);
      await s.say('3. Set your rules: what comes first, how many companies, and more.', 1);
      await s.show(page.locator('.sec').first());
      await s.choose(page.locator('#pl-rg'), 'pe');
      await s.wait(1);
      await s.say('4. Press “Fill with the top matches”, or tick companies yourself.', 1);
      await s.show(page.locator('.chk').first(), 130);
      await s.click(page.locator('#plfill'));
      await s.explain(
        'These companies fit your rules best. You can change every tick.',
        page.locator('.sec').nth(1),
        2.5,
      );
      await s.explain('5. Look at the split: whole shares only. The rest stays in cash.', page.locator('.sec').nth(2));
      const result = page.locator('.sec', { hasText: '4. Possible value after one year' }).last();
      await s.explain('6. Compare three examples after one year with a bank deposit.', result, 3.5, { top: 38 });
      await s.explain('The white line in each bar marks the amount you put in.', result, 3.5, { top: 38 });
      await s.say('They are examples, not limits. A loss can be larger. This is no advice.', 4);
    },
  },
  {
    ...{ id: 'portfolio', copy: 'both', site: 'own', kind: 'portfolio', hash: 'portfolio' },
    // Gold and silver have their own video
    hide: '#metals, #austria-check, #index-check',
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
      await s.click(buy.locator('button'), 0.5, page.locator('[data-gain=XBBB]'));
      await s.say('2. Enter the dividends you received: the whole amount.', 0.8);
      await s.show(div);
      await s.choose(div.locator('[name=t]'), 'XBBB');
      await s.type(div.locator('[name=d]'), '2026-12-20');
      await s.type(div.locator('[name=a]'), '50');
      await s.click(div.locator('button'), 0.5, page.getByText('dividends received EGP 50.'));
      const tile = (id: string) => page.locator(`[data-total="${id}"]`);
      const high = { frame: true, top: 170 };
      await s.explain('Paid EGP 1,000, worth EGP 1,250 today: the price gain is 25%.', tile('price'), 4, high);
      await s.explain('With the dividend of EGP 50 it is 30%.', tile('total'), 3, high);
      await s.explain('But prices rose by 20% meanwhile. The real gain is only about 8%.', tile('real'), 5, high);
      await s.explain('Months without an official figure are never estimated. This is no advice.', undefined, 3.5);
    },
  },
  {
    ...{ id: 'worth', copy: 'both', site: 'own', kind: 'worth', hash: 'portfolio' },
    hide: '#metals, #austria-check, #index-check',
    async play(s, page) {
      const line = (side: string) => page.locator(`#worth-table [data-side=${side}]`);
      const high = { frame: true, top: 190 };
      await s.say('Was it worth it? The same money in shares, in the index, and in the bank.', 3.5);
      const part = page.locator('#worth');
      await s.explain('You paid EGP 1,000 in June 2025. The answer stands at the top.', part, 4.5, { top: 90 });
      await s.explain('1. With the dividend of EGP 50 your shares gained 30%.', line('total'), 4, high);
      await s.explain('2. A bank deposit would have gained more on the same days.', line('deposit'), 4, high);
      await s.explain(
        '3. The index has no dividends. So compare it with your gain without them: 25%.',
        line('price'),
        5,
        high,
      );
      await s.explain('The index gained more as well.', line('index'), 3.5, high);
      await s.say('4. Open “How this is calculated” for the rules.', 0.6);
      await s.click(part.getByText('How this is calculated'), 0.5);
      await s.wait(3);
      await s.explain('This is about the past. It is no advice to buy or sell.', undefined, 3.5);
    },
  },
  {
    ...{ id: 'sales', copy: 'both', site: 'own', kind: 'sales', hash: 'portfolio' },
    hide: '#metals, #austria-check, #index-check',
    async play(s, page) {
      const form = page.locator('form[data-new="sell"]');
      const field = (name: string) => form.locator(`[name=${name}]`);
      await s.say('You sold some of your shares. Leave the purchase as it is.', 3);
      await s.say('1. Enter the sale as it was on that day.', 0.8);
      await s.show(form);
      await s.choose(field('t'), 'XBBB');
      await s.type(field('d'), '2026-12-20');
      await s.type(field('n'), '40');
      await s.type(field('p'), '13');
      await s.say('2. Enter all fees and taxes that were taken off.', 0.8);
      await s.type(field('fee'), '20');
      await s.click(form.locator('button'), 0.5, page.locator('[data-sold=XBBB]'));
      const high = { frame: true, top: 170 };
      const tile = page.locator('[data-sold-total=price]');
      await s.explain('40 shares cost EGP 400. You received EGP 500 after fees: a gain of 25%.', tile, 5, high);
      const line = page.locator('[data-gain=XBBB]');
      await s.explain('The other 60 shares stay in the table of the shares you still own.', line, 4, high);
      await s.explain('The two gains are never added. The oldest shares count as sold first.', undefined, 4);
      await s.say('This is no tax calculation and no advice.', 3);
    },
  },
  {
    ...{ id: 'diary', copy: 'both', site: 'demo', hash: 'diary' },
    async play(s, page) {
      const form = page.locator('[data-diary-form]');
      const field = (name: string) => form.locator(`[name=${name}]`);
      await s.say('The investment diary keeps your own reasons.', 3);
      await s.say('1. Choose a company.', 0.8);
      await s.choose(field('t'), 'XTEL');
      await s.say('2. Write why you bought it.', 0.8);
      await s.type(field('why'), 'Steady customers.');
      await s.say('3. Write what would make you sell.', 0.8);
      await s.type(field('sell'), 'If debt doubles.');
      await s.say('4. Press “Save note”.', 0.8);
      await s.click(form.locator('button'), 0.5, page.locator('#d-XTEL'));
      await s.explain('Your note stays. A later thought becomes a new note.', page.locator('#d-XTEL'), 4, FRAME);
      await s.explain(
        'Here the profit is lower than one year before, so the reason appears again.',
        page.locator('[data-reminder=XSNK]'),
        5,
        FRAME,
      );
      await s.explain('It also appears beside the company. This is a reminder, no advice.', undefined, 4);
    },
  },
  {
    ...{ id: 'technical', copy: 'both', site: 'demo', hash: 'technical' },
    async play(s, page) {
      const one = page.locator('#t-XBNK');
      await s.say('First look at the company figures. Then at the technical check.', 3.5);
      await s.explain('One sentence says what the price has done.', one.locator('[data-sentence]'), 4, FRAME);
      await s.explain('The table shows each fact with its number.', one.locator('table'), 5, FRAME);
      await s.explain('If days are missing, it says so.', page.locator('#t-XFRT table'), 4, FRAME);
      await s.explain('Did such rules help? Read the number of cases first.', page.locator('#tech-result'), 5, FRAME);
      await s.say('Enter your own fee.', 0.8);
      await s.type(page.locator('#tech-fee'), '1');
      await page.locator('#tech-fee').blur();
      await s.explain(
        'The result changes at once. Fewer than 30 cases prove nothing.',
        page.locator('#tech-result'),
        5,
        FRAME,
      );
      await s.say('This is no forecast and no advice.', 3);
    },
  },
  {
    ...{ id: 'metals', copy: 'both', site: 'own', kind: 'metals', hash: 'portfolio' },
    // The links to real dealers
    hide: '#dealer ul',
    async play(s, page) {
      const form = page.locator('form[data-new="metal"]');
      const field = (name: string) => form.locator(`[name=${name}]`);
      await s.explain('“My gold and silver” is a part of “My portfolio”.', page.locator('#metals h2').first(), 2);
      await s.say('1. For a common bar or coin choose a ready-made piece.', 0.8);
      await s.show(form);
      await s.choose(field('type'), 'bar10');
      await s.explain('It fills in kind, purity and grams. You can still change them.', form.locator('.sl'), 3, FRAME);
      await s.say('2. Enter the date and the total you paid, with making charges and tax.', 0.8);
      await s.type(field('d'), '2025-06-15');
      await s.type(field('paid'), '520');
      await s.click(form.locator('button'), 0.5, page.locator('[data-group=EUR]'));
      const high = { frame: true, top: 150 };
      await s.explain(
        'At €50 a gram the bar is worth €500. You paid €520, so the gain is −3.8%.',
        page.locator('[data-group=EUR] .facts'),
        5,
        high,
      );
      await s.say('3. What would a dealer pay? Enter the price for one piece and the dealer.', 0.8);
      const dealer = page.locator('[data-dealer-form]');
      await s.show(page.locator('#dealer'));
      await s.type(dealer.locator('[name=p]'), '480');
      await s.type(dealer.locator('[name=source]'), 'Shop');
      await s.click(dealer.locator('button'), 0.5, page.locator('[data-dealer-total] b').nth(1));
      const total = page.locator('[data-dealer-total]');
      await s.say('The dealer pays €20 or 4% less than the world price.', 0.5);
      await s.show(total, 150);
      // Close to the line, so that the frame does not cut through the heading above it
      await s.mark(total, 1);
      await s.wait(4.5);
      await s.remember();
      await s.say('4. Jewellery is in no list. Choose kind and purity, and enter the grams.', 0.8);
      await s.show(form);
      await s.choose(field('kind'), 'jewellery');
      await s.choose(field('what'), 'g21');
      await s.type(field('g'), '20');
      await s.explain('20 g of 21 karat contain 17.5 g of pure gold. This is no advice.', undefined, 3.5);
    },
  },
  {
    ...{ id: 'markets', copy: 'both', site: 'demo', hash: 'markets' },
    async play(s, page) {
      const gold = page.locator('[data-market=gold]');
      await s.say('World prices of gold, silver and Brent oil.', 3);
      await s.explain('1. Look at the date first. The gold price is for 24 karat, per ounce.', gold, 4, { top: 90 });
      await s.explain(
        '2. The same price per gram, in euros and in pounds, with the calculation.',
        gold.locator('[data-gram]'),
        5,
        {
          frame: true,
          top: 120,
        },
      );
      await s.explain(
        '3. Changes over a day, a month and a year, and the highest and lowest price.',
        gold.locator('.facts').nth(1),
        4.5,
        {
          frame: true,
          top: 80,
        },
      );
      const chart = page.locator('#m-gold');
      await s.say('4. Touch the chart to see the price of one day.', 0.8);
      await s.show(chart, 100);
      const day = chart.locator('[data-tip]').nth(130);
      await s.point(day);
      await day.hover({ force: true });
      await page.locator('#tip:visible').waitFor();
      await s.remember();
      await s.wait(3);
      await page.mouse.move(0, 0);
      await s.explain('Silver and Brent oil stand below, in the same form.', page.locator('[data-market=brent]'), 3);
      await s.say('It is no shop price: shops add charges and pay less. No forecast, no advice.', 4);
    },
  },
  {
    ...{ id: 'whatif', copy: 'both', site: 'demo', hash: 'whatif' },
    async play(s, page) {
      const index = page.locator('[data-asset="demo index"]');
      await s.say('What happened after an event before? 1. Choose an event.', 1);
      await s.click(page.locator('[data-event=worse]'), 0.5, page.locator('#whatif-event'));
      await s.explain('2. Up, down or unclear, and how sure.', index.locator('[data-expect]'), 4.5, FRAME);
      await s.explain(
        '3. The range after 1, 5 and 20 trading days. Only 4 cases prove little.',
        index.locator('.wi-spans'),
        5.5,
        FRAME,
      );
      await s.explain('4. Studies that disagree stand there too.', page.locator('[data-side=against]'), 5, FRAME);
      await s.explain('5. The scorecard shows what was right and wrong.', page.locator('#whatif-score'), 5, {
        top: 70,
      });
      await s.say('Nobody knows what happens next time. This is no forecast and no advice.', 4);
    },
  },
  {
    ...{ id: 'cycle', copy: 'both', site: 'demo', hash: 'overview', hide: '#cycle-sectors' },
    async play(s, page) {
      const box = page.locator('#cycle-box');
      await s.explain('1. The box shows the phase of the economy by a fixed rule.', box, 4.5, { top: 90 });
      await s.click(box.getByText('See how this is calculated'));
      await page.locator('#cycle-phases').waitFor();
      await s.say('2. Choose a phase to see what it means.', 1.5);
      await s.show(page.locator('#cycle-phases'), 90);
      await s.click(page.getByRole('button', { name: 'Downturn' }));
      await s.wait(3);
      await s.click(page.getByRole('button', { name: 'Upswing' }));
      await s.wait(1.5);
      await s.explain(
        '3. The last two quarters are compared with the two before and with the usual level.',
        page.locator('#cycle-growth .panel'),
        5.5,
        { frame: true, top: 100 },
      );
      await s.explain('4. Here is the reason, and what speaks against it.', page.locator('#cycle-why'), 4.5, {
        frame: true,
        top: 90,
      });
      await s.explain('5. Questions to think about in this phase.', page.locator('#cycle-check'), 4.5, { top: 90 });
      await s.say('The past months, not a forecast. No advice to buy or sell.', 3.5);
    },
  },
  {
    ...{ id: 'stock', copy: 'both', site: 'demo', hash: 'watchlist' },
    async play(s, page) {
      await s.say('The watchlist has one part for each of your companies.', 3);
      await s.say('1. Type a ticker and press “Add company”.', 0.8);
      await s.type(page.locator('#nt'), 'XPRP');
      const part = page.locator('#a-XPRP');
      await s.click(page.locator('#add button').first(), 0.5, part);
      await s.explain('2. Price, model value, P/E and dividend stand at the top.', part, 4);
      await s.explain(
        'A P/E of 10 means: you pay ten years of today’s earnings.',
        part.locator('.facts > div', { hasText: 'P/E' }),
        4,
        {
          frame: true,
          top: 150,
        },
      );
      await s.say('3. Choose how much you want to read.', 0.8);
      await s.click(page.locator('#view [data-read="3"]').first());
      await s.explain('“3 minutes” also shows where the dividend comes from …', part.locator('.two').last(), 4);
      await s.explain('… and the main risk of the company.', part.getByRole('heading', { name: 'Main risk' }), 3.5, {
        top: 200,
      });
      await s.say('A low P/E alone does not make a share cheap. Earnings can fall.', 3.5);
    },
  },
  {
    ...{ id: 'value', copy: 'both', site: 'demo', hash: 's-XCBL' },
    async play(s, page) {
      const part = page.locator('#a-XCBL');
      await s.explain('The model value is an estimate of what a share is worth.', part, 3.5);
      await s.explain('1. This sentence compares the price with the model value.', part.locator('p').first(), 3.5, {
        frame: true,
        top: 120,
      });
      await s.explain(
        '2. The signal says whether the price is below, between or above your limits.',
        part.locator('[data-signal] section').first(),
        4.5,
        {
          frame: true,
          top: 120,
        },
      );
      await s.say('3. “Full article” shows how the value is built.', 0.5);
      const full = page.locator('#view [data-read="full"]').first();
      await s.click(full);
      const built = part.getByRole('heading', { name: 'How the model value is built' });
      await s.show(built);
      await s.wait(1);
      await s.say('4. Change the required return, and the value changes at once.', 0.8);
      const range = part.locator('[data-a=r0]');
      await s.show(range, 150);
      const now = Number(await range.inputValue());
      await s.slide(range, now + 4);
      await s.explain(
        '5. This table shows how much the value depends on the assumptions.',
        part.getByRole('heading', { name: 'If the assumptions are wrong' }),
        4.5,
      );
      await s.say('It is no price target. The signal only compares two numbers and is no advice.', 4);
    },
  },
  {
    ...{ id: 'groups', copy: 'both', site: 'demo', hash: 'groups' },
    async play(s, page) {
      const chart = page.locator('#gi');
      await s.say('Where should the return come from: rising profits, or dividends?', 3.5);
      await s.explain('Each dot is a company. Growth goes to the right, dividend yield goes up.', chart, 4.5, {
        top: 60,
      });
      await s.say('1. Set the line for growth.', 0.6);
      await s.slide(page.locator('[data-th=g]'), 20);
      await s.say('2. Set the line for the dividend yield.', 0.6);
      await s.slide(page.locator('[data-th=y]'), 7);
      await s.explain('The groups change at once. Hollow dots only lean to a group.', chart, 4, { top: 60 });
      await s.explain(
        '3. Read the lists. “Both” means above both lines.',
        page.locator('#view section.panel').nth(1),
        4,
      );
      await s.explain('The yield uses the last dividend. The next one can be lower. This is no advice.', undefined, 4);
    },
  },
  {
    ...{ id: 'first', copy: 'demo', site: 'demo', hash: 'overview' },
    async play(s, page) {
      await s.say('The first page is a short report about the market.', 3);
      await s.say('1. Choose how much you want to read.', 0.8);
      await s.click(page.locator('#view [data-read="3"]').first());
      await s.explain('The longer versions explain more.', page.locator('#view [data-read]').first(), 3);
      const box = page.locator('.two .panel').first();
      // Half of the ring and the whole list below it
      const list = page.locator('.two .leg').first();
      await s.explain('2. The ring shows how much of the portfolio each company is.', list, 3.5, { top: 170 });
      await s.explain('3. In the middle: gain or loss since the purchase, without dividends.', box, 3.5);
      await s.say('4. Open “Enter my holdings” and type your own number.', 0.6);
      await s.click(page.locator('#hd summary'), 0.3);
      await s.type(page.locator('#hd input').first(), '500');
      await page.locator('#hd input').first().blur();
      await s.explain('The ring changes at once. Your number stays in your browser.', box, 3.5);
      await s.say('The page does not say what will happen next. This is no advice.', 3.5);
    },
  },
  {
    ...{ id: 'news', copy: 'demo', site: 'demo', hash: 'news' },
    async play(s, page) {
      const read = (n: string) => page.locator(`#view [data-read="${n}"]`).first();
      const first = page.locator('#view article').first();
      await s.say('The same news in three lengths. All of them tell the same facts.', 3.5);
      await s.explain('“30 seconds”: headline, one sentence and the source.', first, 3.5, { top: 120 });
      await s.say('Now “3 minutes”.', 0.6);
      await s.click(read('3'));
      await s.explain('“3 minutes” explains what happened.', first, 3.5, { top: 120 });
      await s.say('And “Full article”.', 0.6);
      await s.click(read('full'));
      await s.explain('The longest version adds “Effect on value” and “What to check next”.', first, 5);
      await s.say('Press a ticker to see only the news about this company.', 0.6);
      await s.click(page.locator('[data-f=XCBL]'));
      await s.wait(2);
      await s.explain('News does not say whether a price will rise or fall. This is no advice.', undefined, 3.5);
    },
  },
  {
    ...{ id: 'find', copy: 'demo', site: 'demo', hash: 'ideas' },
    async play(s, page) {
      const table = page.locator('#view table').first();
      await s.say('Find companies outside your watchlist that fit your filters.', 3.5);
      await s.say('1. Move the sliders. Here: the highest P/E …', 0.6);
      await s.slide(page.locator('[data-fl=pe]'), 8);
      await s.say('… and the lowest dividend yield.', 0.6);
      await s.slide(page.locator('[data-fl=dy]'), 5);
      await s.explain('2. “Filters met” counts the ticks. The best matches stand first.', table, 4);
      await s.explain('A cross means not met. A dash means that the figure is missing.', table, 4);
      await s.explain(
        '3. “What to check first” names the main risks.',
        page.getByRole('heading', { name: 'What to check first' }),
        4,
      );
      await s.say('Meeting more filters does not make a share a good investment.', 3.5);
    },
  },
  {
    ...{ id: 'first', copy: 'own', site: 'own', kind: 'full', hash: 'overview' },
    async play(s, page) {
      const head = (name: string) => page.getByRole('heading', { name }).first();
      await s.say('The first page: what is new, and how your companies are doing.', 3.5);
      await s.explain('1. “New” shows what happened since you last looked.', page.locator('#new'), 3.5, FRAME);
      await s.explain(
        '2. “My prices” says up to which day prices are stored. They load by themselves in the evening.',
        page.locator('#own'),
        5,
        FRAME,
      );
      await s.explain('3. The largest price moves. Look at the dates.', head('Largest price moves of my companies'), 4);
      await s.explain('4. The most important headlines, each with its source.', head('Most important headlines'), 4);
      const box = page.locator('.two .panel');
      await s.explain(
        '5. Your portfolio: the part of each company, and the gain without dividends.',
        page.locator('.two .leg').first(),
        4.5,
        { ...FRAME, top: 230 },
      );
      await s.explain('6. The index over the last 20 trading days.', box.nth(1), 3.5, FRAME);
      await s.explain('It does not say why a price moved, or what happens next. This is no advice.', undefined, 3.5);
    },
  },
  {
    ...{ id: 'notices', copy: 'own', site: 'own', kind: 'full', hash: 'overview' },
    async play(s, page) {
      const box = page.locator('#new');
      await s.explain('The box “New” stands at the top of the first page.', box, 3);
      await s.explain('Each notice appears once: here a large price move and an expected report.', box, 4, FRAME);
      await s.say('1. Press “Mark all as read”.', 0.6);
      await s.click(page.locator('[data-notices=read]'), 0.5, box.getByText('Nothing new.'));
      await s.say('The notices stay under “Earlier notices”.', 0.6);
      await s.click(box.getByText('Earlier notices'), 0.3);
      await s.wait(1.5);
      await s.say('2. Under “Choose what I am told” you set the size of a price move.', 0.6);
      await s.click(box.getByText('Choose what I am told'), 0.3);
      await s.type(box.locator('[data-notice=limit]'), '7');
      await s.explain(
        'Take a tick away, and you hear nothing more about this kind.',
        box.locator('.chk').first(),
        3.5,
        { top: 200 },
      );
      await s.say('A notice is no advice to buy or sell.', 3);
    },
  },
  {
    ...{ id: 'news', copy: 'own', site: 'own', kind: 'full', hash: 'news' },
    async play(s, page) {
      const read = (n: string) => page.locator(`#view [data-read="${n}"]`).first();
      const head = (name: string) => page.getByRole('heading', { name }).first();
      await s.say('Headlines about your companies and the market, in three views.', 3.5);
      await s.explain('“30 seconds” shows only the most important.', head('The most important first'), 4);
      await s.explain(
        'Each headline has its date and its source. A click opens the article there.',
        head('Most important headlines'),
        4.5,
      );
      await s.say('“3 minutes” shows each company with news in the last seven days.', 0.6);
      await s.click(read('3'));
      await s.explain('For each company: its headlines, beside its own figures.', page.locator('[data-long]'), 4);
      await s.say('“All headlines” shows every headline. Press a ticker to filter them.', 0.6);
      await s.click(read('full'));
      await s.click(page.locator('[data-all] [data-f=XBBB]'));
      await s.explain('Now you see only this company.', page.locator('[data-all]'), 3);
      await s.say('The articles are not checked. News may not be the reason for a price move.', 4);
    },
  },
  {
    ...{ id: 'check', copy: 'own', site: 'own', kind: 'check', hash: 'figures', hide: '#ratings' },
    async play(s, page) {
      const item = page.locator('#k-XAAA .check');
      await s.say('Only figures that you have checked are used in the calculations.', 3.5);
      await s.explain('1. Read the figure, its unit and its period.', item.first(), 4);
      await s.explain(
        '2. Compare it with the framed place in the picture of the report.',
        item.first().locator('.shot'),
        4.5,
        {
          frame: true,
          top: 70,
        },
      );
      await s.say('3. If both are the same, press “Correct”.', 0.6);
      await s.click(
        item.first().getByRole('button', { name: 'Correct' }),
        0.5,
        item.first().locator('[aria-pressed=true]'),
      );
      await s.wait(0.8);
      await s.explain('4. Go on with the next figure.', item.nth(1), 3);
      await s.say('“Wrong” or “Not sure”: then the figure is not used.', 0.6);
      await s.show(item.nth(1).locator('.shot'), 70);
      await s.point(item.nth(1).getByRole('button', { name: 'Not sure' }));
      await s.wait(2);
      await s.explain('“Correct” means: copied correctly. It does not mean that the company is good.', undefined, 4);
    },
  },
  {
    ...{ id: 'splits', copy: 'own', site: 'own', kind: 'split', hash: 'overview' },
    async play(s, page) {
      const ask = page.locator('#own .note').first();
      await s.explain('Sometimes “My prices” asks about a split.', ask, 3.5, { frame: true, top: 150 });
      await s.explain('A split of 5 for 1: five times as many shares, each at a fifth of the price.', ask, 4, {
        frame: true,
        top: 150,
      });
      await s.explain('1. First look for the announcement of the company or the exchange.', ask, 3.5, {
        frame: true,
        top: 150,
      });
      await s.say('2. If it was a real split, press this button.', 0.8);
      await s.click(page.locator('[data-step=decide][data-split]'), 0.5, page.getByText('Saved.'));
      await s.explain('Saved. Older prices are now divided by 5.', page.locator('#own'), 3);
      await page.goto(page.url().replace(/#.*/, '#s-XBBB'));
      await s.explain(
        'All prices fit together again, and support and resistance are shown.',
        page.locator('#a-XBBB [data-help=levels]'),
        4.5,
      );
      await s.explain('Your wealth is the same. If you are not sure, answer later.', undefined, 3.5);
    },
  },
  {
    ...{ id: 'compare', copy: 'own', site: 'own', kind: 'full', hash: 'ideas' },
    async play(s, page) {
      const table = page.locator('[data-compare]');
      await s.say('Which of your companies fit what you look for?', 3);
      await s.say('1. Move the sliders. Here: the highest P/E …', 0.6);
      await s.slide(page.locator('[data-fl=pe]'), 8);
      await s.say('… and the lowest dividend yield.', 0.6);
      await s.slide(page.locator('[data-fl=dy]'), 5);
      await s.explain('2. A tick means that a filter is met, a cross that it is not.', table, 4);
      await s.explain(
        '3. “3 of 3 known”: one figure is missing, the other three filters are met.',
        table.locator('tr', { hasText: 'XCCC' }),
        4.5,
        {
          frame: true,
          top: 200,
        },
      );
      await s.explain('Meeting more filters does not make a share a good investment.', undefined, 3.5);
    },
  },
  {
    // The program must not contain the name of the source of the sectors in a recording
    ...{ id: 'reserve', copy: 'own', site: 'own', kind: 'cycle', hash: 'cycle', hide: '#cycle-sectors' },
    async play(s, page) {
      const own = page.locator('#own-reserve');
      await s.explain('“Economic cycle” can also show your own figures.', page.locator('#cycle-own h2'), 3);
      await s.say('1. Enter your cash reserve and the expenses of one month.', 0.8);
      await s.show(own);
      await s.type(page.locator('#own-cash'), '60000');
      await s.type(page.locator('#own-spend'), '12000');
      await s.say('2. Choose your own target, in months.', 0.5);
      await s.type(page.locator('#own-months'), '6');
      await page.locator('#own-months').blur();
      await s.explain('60,000 divided by 12,000 is 5 months. That is below the target.', own, 4.5, FRAME);
      await s.explain(
        '3. Your shares by sector. A sector from your own limit on is marked.',
        page.locator('#own-sectors'),
        5,
        {
          top: 60,
        },
      );
      const ask = (q: string) => page.locator(`[data-question=${q}]`);
      await s.explain('4. Below each question under “What to check” stands your figure.', ask('cash'), 4, FRAME);
      await s.explain('“Not counted” says for which company a figure is missing.', ask('debt'), 4.5, FRAME);
      await s.explain('These amounts stay on this Mac. This is no advice to buy or sell.', undefined, 4);
    },
  },
  {
    ...{ id: 'signals', copy: 'own', site: 'own', kind: 'signals', hash: 'signals' },
    async play(s, page) {
      const card = page.locator('[data-signal-of=XAAA]');
      await s.explain(
        'These signals are a test and not proven. First comes the result of the past.',
        page.locator('#signals-past'),
        4.5,
      );
      await s.say('1. Enter the amount you would buy for, and press “Save amount”.', 0.8);
      await s.show(page.locator('#signals-own'));
      await s.type(page.locator('[name=amount]'), '1000');
      await s.click(page.getByRole('button', { name: 'Save amount' }), 0.5);
      await s.say('2. Open “The conditions” of a company.', 0.6);
      await s.click(card.locator('summary'), 0.5);
      await s.explain('A tick means met, a cross not met, a question mark missing.', card.locator('details'), 5);
      const reason = card.locator('[data-signal-reason]');
      await s.say('3. Has your own reason from the diary happened? Then say so.', 0.8);
      await s.click(reason, 0.5, card.locator('[data-signal-reason=undo]'));
      await s.explain('Later the page compares every signal with simply holding.', page.locator('#signals-checks'), 5);
      await s.explain('The signals can be wrong and are no advice. Nothing is bought or sold.', undefined, 4);
    },
  },
  {
    ...{ id: 'backup', copy: 'own', site: 'own', kind: 'backup', hash: 'backup' },
    async play(s, page) {
      const invented = 'twelve invented words';
      // No window for choosing a place, no name of a file, and no name of the folder with the earlier files
      await page.evaluate(() => {
        const w = window as unknown as { saved: Blob; showSaveFilePicker: unknown };
        w.showSaveFilePicker = async () => ({
          createWritable: async () => ({ write: async (x: Blob) => void (w.saved = x), close: async () => {} }),
          getFile: async () => w.saved,
        });
      });
      await page.addStyleTag({
        content:
          'input[type=file] { color: transparent !important; } ::file-selector-button { color: #111 !important; }',
      });
      await page.route('**/api/restore', async (r) => {
        const answer = await r.fetch();
        const x = (await answer.json()) as { restored?: { kept: string } };
        if (x.restored) x.restored.kept = '';
        await r.fulfill({ response: answer, json: x });
      });
      const make = page.locator('[data-backup-form=make]');
      const look = page.locator('[data-backup-form=look]');
      await s.say('1. Choose a password with at least 12 characters and type it twice.', 1);
      await s.show(page.locator('#backup'));
      for (const name of ['password', 'again']) {
        await s.point(make.locator(`[name=${name}]`), 0.3);
        await make.locator(`[name=${name}]`).fill(invented);
        await s.wait(0.6);
      }
      await s.say('2. Press “Make the backup” and choose a place, for example a USB stick.', 1);
      await s.click(make.locator('button'), 0.5, make.getByText('Backup made:'));
      await s.explain(
        'Write the password down. Without it nobody can open the file, also not you.',
        page.locator('#backup'),
        4.5,
      );
      const file = await page.evaluate(async () =>
        Array.from(new Uint8Array(await (window as unknown as { saved: Blob }).saved.arrayBuffer())),
      );
      await loseAmber(page);
      await s.say('Something was lost? 3. Choose the file, type its password and look into it.', 1);
      await s.show(page.locator('#restore'));
      await s.point(look.locator('[name=file]'), 0.2);
      await look
        .locator('[name=file]')
        .setInputFiles({ name: 'invented.egxbackup', mimeType: '', buffer: Buffer.from(file) });
      await s.wait(0.6);
      await s.point(look.locator('[name=password]'), 0.3);
      await look.locator('[name=password]').fill(invented);
      await s.wait(0.6);
      const result = page.locator('#restore-result');
      await s.click(look.locator('button'), 0.5, result.locator('.facts'));
      await s.explain(
        '4. Compare the date and the number of purchases. Nothing has changed yet.',
        result.locator('.facts'),
        5,
        { frame: true, top: 120 },
      );
      await s.say('5. Press “Put this backup back”. Entries made after that day disappear.', 1.5);
      await s.click(result.locator('[data-restore]'), 0.5, page.getByText('The backup is back:'));
      await s.explain('Everything in the backup is there again.', page.locator('#restore'), 3.5);
    },
  },
  {
    ...{ id: 'autostart', copy: 'own', site: 'own', kind: 'backup', hash: 'backup' },
    async play(s, page) {
      const box = page.locator('#login');
      const button = (name: string) => box.getByRole('button', { name });
      await s.explain('“Start by itself” is off until you switch it on.', box, 3.5, FRAME);
      await s.say('1. Press “Switch on”.', 0.8);
      await s.click(button('Switch on'), 0.5, box.getByText('Switched on.').first());
      await s.explain('From the next sign-in on, EGX Desk starts by itself.', box, 4.5, FRAME);
      await s.say('2. Keep the small text window open. Closing it stops EGX Desk.', 4);
      await s.say('While the computer sleeps, no prices are loaded.', 3.5);
      await s.say('3. To stop this, press “Switch off”.', 0.8);
      await s.click(button('Switch off'), 0.5, box.getByText('Switched off.').first());
      await s.explain('Now you start EGX Desk yourself again.', box, 3, FRAME);
    },
  },
  {
    ...{ id: 'gems', copy: 'own', site: 'own', kind: 'gems', hash: 'gems' },
    async play(s, page) {
      const card = page.locator('#g-XGAA');
      await s.say('“Hidden gems” sorts companies outside your watchlist by strict rules.', 3.5);
      await s.explain('1. Read the groups from the top.', page.locator('#gems-count'), 2, FRAME);
      await s.say('2. Open “All rules and figures” of a company.', 0.6);
      await s.click(card.getByText('All rules and figures'), 0.3);
      await s.explain('Each rule says whether it is met, and why.', card.locator('.rules'), 4.5);
      await s.say('3. Open “Check the figures” and compare every framed figure.', 0.6);
      await s.click(card.locator('[data-checks] summary'), 0.3);
      await s.explain('One wrong figure makes the whole page “Wrong”.', card.locator('[data-checks] .shot'), 4.5);
      await s.say('If all figures are right, press “Correct”.', 0.6);
      await s.click(card.getByRole('button', { name: 'Correct' }), 0.5, card.locator('[aria-pressed=true]'));
      await s.say('4. On Friday or Saturday load the prices.', 0.6);
      await s.click(page.locator('[data-gems=load]'), 0.5, page.locator('#gems-all #g-XGAA'));
      await s.explain('Now this company meets all rules. That is no advice to buy.', page.locator('#gems-all'), 4.5);
      await s.explain('The figures describe the past. No rule sees whether the managers are good.', undefined, 4);
    },
  },
];

const PICTURES: Scene[] = [
  {
    ...{ id: 'prices', copy: 'own', site: 'own', kind: 'late', hash: 'overview', keepBar: true },
    text: 'The red bar “Old prices” at the top gives the day of the stored prices and the reason. Below it stands the part “My prices” with the button “Load new prices”.',
    async play(s, page) {
      await s.showBar();
      await s.show(page.locator('#own'), 152);
      await s.mark(page.locator('#own'));
      await s.remember();
    },
  },
  {
    ...{ id: 'live', copy: 'own', site: 'own', kind: 'full', hash: 's-XAAA' },
    text: 'The closing price with its date stands at the top. Below it an empty box marks the place of the TradingView chart of today, which is only for viewing.',
    async play(s, page) {
      const live = page.locator('#a-XAAA .live');
      await live.locator('.tv').evaluate((x) => {
        x.style.cssText = 'height:130px;border:2px dashed #6b5a48;border-radius:12px;display:grid;place-items:center';
        x.textContent = 'Here is the chart of TradingView';
      });
      await s.show(page.locator('#a-XAAA .facts').first(), 90);
      await s.mark(page.locator('#a-XAAA .facts > div').first());
      await s.remember();
    },
  },
  {
    ...{ id: 'year', copy: 'own', site: 'own', kind: 'year', hash: 's-XAAA' },
    text: 'The warning “Old figures” says which year is used, that the company moved the end of its year, and when the next full year is over. The signal below says “Uncertain”.',
    async play(s, page) {
      const warning = page.locator('#a-XAAA .note', { hasText: 'Old figures' }).first();
      await s.show(warning, 90);
      await s.mark(warning);
      await s.remember();
    },
  },
  {
    ...{ id: 'opinions', copy: 'own', site: 'own', kind: 'full', hash: 's-XAAA' },
    text: 'Two invented opinions with the house, the rating, the price target against the price, the date and a link. The older one is marked “Old: more than 3 months”.',
    async play(s, page) {
      const box = page.locator('#a-XAAA section.panel', { hasText: 'Opinions of analysts, not facts' });
      await s.show(box, 80);
      await s.mark(box);
      await s.remember();
    },
  },
  {
    ...{ id: 'opinions', copy: 'demo', site: 'demo', hash: 's-XBNK' },
    text: 'The box “Published analyst rating” shows an invented rating, the number of analysts, the date, and the average target against the price.',
    async play(s, page) {
      const box = page.locator('#a-XBNK [data-signal] section').nth(1);
      await s.show(box, 200);
      await s.mark(box);
      await s.remember();
    },
  },
  {
    ...{ id: 'levels', copy: 'both', site: 'demo', hash: 's-XCBL' },
    text: 'A chart of the last weeks with two dashed lines above the price, called resistance, and two below it, called support. The numbers stand at the right.',
    async play(s, page) {
      await s.show(page.locator('#a-XCBL [data-help=levels]'), 60);
      await s.remember();
    },
  },
  {
    ...{ id: 'summary', copy: 'both', site: 'demo', hash: 'summary' },
    wide: true,
    text: 'The summary table: one line for each company with the five parts and the total score. Below it are the two sliders for the limits of the signals.',
    async play(s) {
      await s.remember();
    },
  },
  {
    ...{ id: 'inflation', copy: 'own', site: 'own', kind: 'full', hash: 'planner' },
    text: 'The three cases of the planner. Under each amount stands what it is worth in today’s money, after inflation.',
    async play(s, page) {
      await page.locator('#plfill').click();
      const result = page.locator('.sec', { hasText: '4. Possible value after one year' }).last();
      await s.show(result, 40);
      await s.mark(page.locator('[data-real]').first(), 3);
      await s.remember();
    },
  },
  {
    ...{ id: 'privacy', copy: 'own', site: 'own', kind: 'full', hash: 'portfolio', keepBar: true },
    text: 'The green bar at the top of a private copy says: “Private: real data, only on this computer”. The companies in this picture are invented.',
    async play(s) {
      await s.remember();
    },
  },
  {
    ...{ id: 'privacy', copy: 'demo', site: 'demo', hash: 'overview', keepBar: true },
    text: 'The orange bar at the top of the public demo says: “Demo data: everything here is invented”.',
    async play(s) {
      await s.remember();
    },
  },
  {
    ...{ id: 'problems', copy: 'own', site: 'own', kind: 'full', hash: 'overview' },
    text: 'The page “Please restart EGX Desk” gives the reason, says what to do, and that your data is safe.',
    change: (page) => page.replace(/"version":"[^"]*"/, '"version":"older"'),
    async play(s) {
      await s.remember();
    },
  },
  {
    ...{ id: 'iphone', copy: 'own', site: 'own', kind: 'iphone', hash: 'iphone' },
    text: 'The page “iPhone at home” on the Mac: switched on, with the address for Safari.',
    async play(s, page) {
      await page.locator('#iphone input[type=password]').fill('invented words here');
      await page.getByRole('button', { name: 'Switch on' }).click();
      await page.locator('[data-address]').waitFor();
      await s.remember();
    },
  },
];
export const SCENES = [...VIDEOS, ...PICTURES];
