import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.use({ baseURL: 'http://localhost:4191' });

const settings = (page: Page) => page.evaluate(async () => (await (await fetch('/api/page')).json()).settings);

// One story, because every step changes the stored files
test('settings move into a file, figures are checked, ratings are entered', async ({ page, browser }, info) => {
  // 33 pages are looked at, each with the check for accessibility
  test.setTimeout(180_000);
  const bad: string[] = [];
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  page.on('pageerror', (e) => bad.push(String(e)));
  await page.route(/tradingview/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  // What an earlier version left in the browser
  await page.addInitScript(() => {
    if (localStorage.length) return;
    localStorage.setItem('egx.hold', '{"XAAA":[10,40]}');
    localStorage.setItem('egx.assume', '{"mos":30}');
    localStorage.setItem('egx.plan', '{damaged');
  });
  await page.goto('/');
  await expect(page.locator('#own')).toContainText('Your settings from this browser are now also saved in a file');
  expect(await settings(page)).toEqual({ hold: { XAAA: [10, 40] }, assume: { mos: 30 } });
  expect(await page.evaluate(() => localStorage.getItem('egx.hold'))).toBe('{"XAAA":[10,40]}');
  await page.reload();
  await expect(page.locator('#own')).not.toContainText('now also saved');

  // Another browser with other entries is asked and changes nothing before the answer
  const other = await (await browser.newContext()).newPage();
  await other.route(/tradingview/, (r) => r.abort());
  await other.goto('http://localhost:4191/');
  await other.evaluate(() => localStorage.setItem('egx.hold', '{"XAAA":[7,7]}'));
  await other.reload();
  await expect(other.locator('#differ')).toContainText('holdings and purchase prices');
  expect((await settings(other)).hold.XAAA).toEqual([10, 40]);
  await other.click('[data-settle="file"]');
  await expect(other.locator('#own')).toBeVisible();
  await expect(other.locator('#differ')).toHaveCount(0);

  // The old entry is now a purchase without a date. A change is in the file and in every browser.
  const old = (p: Page, k: string) => p.locator(`#buy-XAAA-0-${k}`);
  await page.getByRole('link', { name: 'Purchases, dividends and real gain' }).click();
  await page.locator('[data-company="XAAA"] summary').click();
  await expect(old(page, 'n')).toHaveValue('10');
  await old(page, 'n').fill('25');
  await old(page, 'n').press('Tab');
  const buys = async (p: Page) => (await settings(p)).trades?.XAAA.buy;
  await expect.poll(() => buys(page)).toEqual([{ n: 25, p: 40 }]);
  await other.goto('http://localhost:4191/#portfolio');
  await other.reload();
  await expect(old(other, 'n')).toHaveValue('25');

  // A failed save is shown on the page and repeated
  await other.route('**/api/settings', (r) => r.abort());
  await other.locator('[data-company="XAAA"] summary').click();
  await old(other, 'p').fill('41');
  await old(other, 'p').press('Tab');
  await expect(other.locator('#unsaved')).toContainText('not saved yet');
  await other.unroute('**/api/settings');
  await expect(other.locator('#unsaved')).toHaveCount(0);
  expect(await buys(other)).toEqual([{ n: 25, p: 41 }]);
  await page.goto('/#overview');
  await page.reload();

  // Notices: new ones on top, then under "Earlier notices"; the choice of the owner is kept
  const fresh = page.locator('#new');
  await page.goto('/#overview');
  await expect(fresh.locator('h2')).toHaveText('New: 1');
  await expect(fresh).toContainText('XBBB: The closing price went up 6.1% on 24 Dec 2026.');
  await fresh.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(fresh).toContainText('Nothing new.');
  await expect(fresh).toContainText('Earlier notices: 1');
  await fresh.getByText('Choose what I am told').click();
  // A slow program: the number is typed while the tick before it is still being saved, and must not get lost
  let release = () => {};
  const wait = new Promise<void>((r) => (release = r));
  await page.route('**/api/notices', async (r) => (await wait, r.continue()), { times: 1 });
  await fresh.getByLabel('Mac notification after automatic loading').uncheck();
  const number = fresh.getByLabel(/Price move in a day/);
  await number.click();
  await number.press('ControlOrMeta+a');
  await page.keyboard.type('7');
  const saved = page.waitForResponse('**/api/notices');
  release();
  await (await saved).finished();
  await page.evaluate(() => new Promise((r) => setTimeout(r, 500)));
  // Typed without looking for the field again, as a person does
  await page.keyboard.type('.5');
  await page.keyboard.press('Tab');
  const told = () => page.evaluate(async () => (await (await fetch('/api/page')).json()).notices.settings);
  await expect.poll(told).toEqual({ limit: 7.5, move: true, signal: true, report: true, mac: false });

  // Figures: nothing counts before the check
  await page.goto('/#s-XAAA');
  await expect(page.locator('#a-XAAA')).toContainText('No model value. The company figures wait for your check');
  await expect(page.locator('#a-XAAA')).toContainText('No analyst coverage found, searched on 20 December 2026.');
  await page.goto('/#figures');
  await expect(page.locator('#k-XAAA')).toContainText('0 of 8 checked');
  await expect(page.locator('#f-XAAA-dps')).toContainText('Only found in a press report, so it is not used.');
  await expect(page.locator('#f-XAAA-dps button')).toHaveCount(0);
  await expect
    .poll(() => page.locator('#f-XAAA-eps img').evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBeGreaterThan(0);
  for (const id of ['profit', 'profitBefore', 'eps', 'equity', 'shares']) {
    await page.locator(`#f-XAAA-${id}`).getByRole('button', { name: 'Correct' }).click();
    await expect(page.locator(`#f-XAAA-${id}`).getByRole('button', { name: 'Correct' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  }
  await expect(page.locator('#k-XAAA')).toContainText('5 of 8 checked');
  await page.locator('#f-XAAA-equity').getByRole('button', { name: 'Not sure' }).click();
  await expect(page.locator('#k-XAAA')).toContainText('4 correct');
  await page.locator('#f-XAAA-equity').getByRole('button', { name: 'Correct' }).click();
  await expect(page.locator('#k-XAAA')).toContainText('5 correct');

  // After a confirmed 2-for-1 split the figures fit today's price
  await page.goto('/#s-XAAA');
  const stock = page.locator('#a-XAAA');
  await expect(stock).toContainText('The growth rate for this company is not approved yet');
  await expect(stock).toContainText('after the split: EGP 2.5');
  const shown = await stock.locator('.facts').innerText();
  const price = +shown.match(/Closing price\s+([\d.]+)/)![1]!;
  await expect(stock).toContainText('Closing price of 24 December 2026, used for all calculations');
  await expect(stock).toContainText('Today, about 15 minutes delayed, only for viewing');
  await expect(stock).toContainText('The official Egyptian closing price is an average price');
  expect(shown).toContain((price / 2.5).toFixed(1));
  await expect(stock.locator('[data-remarks]')).toContainText('P/E and profit: Invented one-off gain.');
  await expect(stock.locator('[data-remarks]')).toContainText('amount is not confirmed');
  await expect(stock.locator('table').first()).toContainText('Invented one-off gain.');

  // Calculated earnings stand beside the printed ones; the last 12 months say period and basis
  await page.goto('/#figures');
  for (const id of ['staff', 'new-profit', 'new-profitBefore'])
    await page.locator(`#f-XAAA-${id}`).getByRole('button', { name: 'Correct' }).click();
  await expect(page.locator('#k-XAAA')).toContainText('8 of 8 checked');
  await page.goto('/#s-XAAA');
  await expect(stock.locator('.facts')).toContainText('P/E, calculated');
  await expect(stock.locator('.facts')).toContainText(
    'P/E 1 Oct 2025 to 30 Sep 2026, calculated, before the employees’ part',
  );
  await expect(stock.locator('.facts')).toContainText((price / 2.25).toFixed(1));
  const notes = stock.locator('[data-remarks]');
  await expect(notes).toContainText(`The report prints EGP 5.00 before this part (EGP 2.50 after the split)`);
  await expect(notes).toContainText(`the P/E would be ${(price / 2.5).toFixed(1)}`);
  await expect(notes).toContainText(`calculated: ${(price / 3).toFixed(1)}. Period: 1 Oct 2025 to 30 Sep 2026.`);
  await expect(notes).toContainText('before the part of the profit for employees and the board. Only for information');

  // An approved growth rate: all values, the reasons, and "Uncertain" because the full year is old
  await page.goto('/#s-XBBB');
  const mill = page.locator('#a-XBBB');
  await expect(mill).toContainText('This value is uncertain, see the warning below.');
  await expect(mill.locator('[data-signal]')).toContainText('Uncertain');
  const values = mill.locator('[data-values]');
  await expect(values).toContainText('Warning: the starting year is old.');
  await expect(values.locator('tbody tr')).toHaveCount(5);
  for (const text of ['Growth 0%, lower', 'Growth 5%, approved', 'Growth 10%, higher'])
    await expect(values).toContainText(text);
  await expect(values).toContainText('Other starting figure: earnings per share, EGP 5.00');
  await expect(values).toContainText('Only for information: earnings of the last 12 months');
  await expect(mill.getByText(/^\s*Sources:/)).toContainText('EODHD, closing prices');
  await expect(mill.getByText(/^\s*Sources:/).getByRole('link')).not.toHaveCount(1);
  await expect(values.getByRole('link', { name: 'Invented Paper' })).toHaveAttribute('href', /example\.com\/budget/);
  // Also on a phone nothing of the table is cut off
  await page.setViewportSize({ width: 360, height: 900 });
  expect(await values.locator('.scroll').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/#summary');
  await expect(page.locator('main')).toContainText('Uncertain: the last full year gives');
  await expect(page.locator('main')).toContainText('with earnings per share: ');
  await expect(page.locator('main')).not.toContainText('This page does not use your companies yet');
  await expect(page.locator('main')).toContainText('XBBB, risk for the model value, lower budget:');

  // The three pages that compare: the own companies, their warnings, and nothing uncertain filled in by itself
  await expect(page.locator('nav').first()).not.toContainText('Find stocks');
  await page.goto('/#ideas');
  await expect(page.locator('main h1')).toHaveText('Compare my stocks');
  await expect(page.locator('main')).toContainText('Only your own 2 companies, not the whole exchange.');
  await expect(page.locator('[data-note="XBBB"]')).toContainText('An invented reservation.');
  await page.goto('/#groups');
  await page.locator('[data-th="y"]').fill('3');
  await expect(page.locator('main')).toContainText('Growth rate approved by you');
  await expect(page.locator('main')).toContainText('Income: 1');
  await page.goto('/#planner');
  const rules = page.locator('[data-outcome]');
  await expect(rules).toContainText('Your rules leave no company');
  await expect(rules).toContainText('Smaller than EGP 10 billion.');
  await page.fill('#pl-size', '0');
  await page.press('#pl-size', 'Tab');
  await expect(rules).toContainText('Your rules leave only 1 company');
  await page.click('#plfill');
  await expect(page.locator('[data-plan-warnings]')).toHaveCount(0);
  await page.locator('.pick', { hasText: 'XBBB' }).locator('input').check();
  const warned = page.locator('[data-plan-warnings]');
  await expect(warned).toContainText('50% of the amount goes into XBBB.');
  await expect(warned).toContainText('XBBB, uncertain.');
  await expect(warned).toContainText('An invented lower budget.');
  await expect(warned).toContainText('An invented reservation.');
  // Past inflation beside the results: changed by the owner and saved
  await page.fill('#inflation-rate', '25');
  await page.press('#inflation-rate', 'Tab');
  await expect(page.locator('#inflation')).toContainText('you need EGP 62,500 at 25% inflation');
  await expect(page.locator('[data-real]')).toHaveCount(4);
  await page.selectOption('#inflation-month', { index: 23 });
  await expect(page.locator('[data-old-inflation]')).toContainText('older than two months');
  await expect.poll(async () => (await settings(page)).inflation?.rate).toBe(25);

  await page.goto('/#summary');

  // Opinions found by a search: shown only after the check, and never from sources that are not allowed
  const summary = page.locator('[data-opinions]');
  await expect(summary).toContainText('1 opinion waits for your check');
  await expect(summary).toContainText('No analyst coverage found, searched on 20 December 2026.');
  await expect(summary).not.toContainText('Invented Research');
  await page.goto('/#s-XBBB');
  const signal = await mill.locator('[data-signal]').innerText();
  await page.goto('/#figures');
  const found = page.locator('#ratings');
  await expect(found).toContainText('Fair value: EGP 44.00, as published.');
  await expect(found).toContainText('Not used: This kind of source is not allowed.');
  await found
    .getByRole('group', { name: /Invented Research/ })
    .getByRole('button', { name: 'Correct' })
    .click();
  await expect(found.getByRole('button', { name: 'Correct' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await page.goto('/#s-XBBB');
  const box = mill.locator('[data-opinions]');
  await expect(box).toContainText('Opinions of analysts, not facts');
  await expect(box).toContainText('Invented Research: Overweight');
  await expect(box).toContainText('An invented note.');
  await expect(box).not.toContainText('Invented Group');
  expect(await mill.locator('[data-signal]').innerText()).toBe(signal);

  // Ratings
  await page.goto('/#s-XAAA');
  await stock.getByText('Enter a published rating').click();
  await stock.getByRole('button', { name: 'Save rating' }).click();
  await expect(stock.locator('.rate [role=status]')).toHaveText('Enter the rating as it was published.');
  const rate = async (rating: string, target: string, date: string, source: string) => {
    if (!(await stock.locator('.rate').isVisible())) await stock.getByText('Enter a published rating').click();
    const fields = { rating, target, date, source, link: 'https://example.com/rating' };
    for (const [k, v] of Object.entries(fields)) await stock.locator(`.rate [name=${k}]`).fill(v);
    await stock.getByRole('button', { name: 'Save rating' }).click();
  };
  const today = new Date();
  await rate('Hold', '', '2026-01-07', 'Invented <b>Broker</b>');
  await rate('Buy', '30', today.toLocaleDateString('sv'), 'Invented Bank');
  await expect(stock.locator('.rated')).toHaveCount(2);
  await expect(stock.locator('.rated').first()).toContainText('Buy');
  await expect(stock.locator('.rated').first()).not.toContainText('Old');
  await expect(stock.locator('.rated').last()).toContainText('Old: more than 3 months');
  await expect(stock.locator('.rated').last()).toContainText('Invented <b>Broker</b>');
  await page.reload();
  await expect(stock.locator('.rated')).toHaveCount(2);
  await page.goto('/#summary');
  await expect(page.locator('main')).toContainText('Invented Bank: Buy');
  // On a phone nothing of an opinion is cut off
  await page.setViewportSize({ width: 360, height: 900 });
  expect(
    await page.locator('[data-opinions] .scroll').evaluate((e) => e.scrollWidth - e.clientWidth),
  ).toBeLessThanOrEqual(0);
  await expect(page.locator('main')).toContainText('XAAA: Invented one-off gain.');
  await expect(page.locator('main')).toContainText(`printed: ${(price / 2.5).toFixed(1)}`);
  await expect(page.locator('main')).toContainText('XAAA: P/E of the last 12 months, calculated');

  // Real headlines: only source, date and link; a source that failed is named
  await page.goto('/#news');
  const news = page.locator('[data-news]');
  // 24 December is three days ago: too old for the 30 seconds
  await expect(news).toHaveCount(0);
  await expect(page.locator('[data-none]')).toContainText('No headline found in the last 2 days');
  await expect(page.locator('[data-moves]')).toContainText('on 24 December');
  await page.evaluate(() => scrollTo(0, 500));
  await page.getByRole('button', { name: '3 minutes' }).click();
  // The page starts at the top, directly with the companies
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(page.getByRole('button', { name: '3 minutes' })).toBeFocused();
  await expect(page.locator('#view h2').first()).toHaveText('My companies with news in the last 7 days');
  await expect(page.locator('[data-with-news]')).toHaveCount(1);
  await expect(page.locator('[data-with-news="XBBB"]')).toContainText('Blue Quay opens a port');
  await expect(page.locator('[data-with-news="XBBB"]')).toContainText('24 December 2026');
  await page.getByRole('button', { name: 'The most important first' }).click();
  await expect(page.locator('[data-moves]')).toBeVisible();
  await expect(page.locator('[data-with-news]')).toHaveCount(0);
  await page.getByRole('button', { name: 'All headlines' }).click();
  await expect(page.locator('#view h2').first()).toHaveText('All headlines');
  await expect(page.locator('[data-length]')).toHaveText('All headlines: 3 headlines, 3 from the last 7 days.');
  const every = page.locator('[data-all] [data-news]');
  await expect(every).toHaveCount(3);
  await page.getByRole('button', { name: 'XBBB', exact: true }).click();
  await expect(every).toHaveCount(2);
  await page.getByText('Sources and names', { exact: true }).click();
  await expect(every.first().getByRole('link', { name: 'Al Borsa' })).toHaveAttribute(
    'href',
    'https://alborsaanews.com/a',
  );
  await expect(page.locator('[data-source="hapi"]')).toContainText('Did not work: Invented.');
  await page.locator('[data-news-source="hapi"]').uncheck();
  await expect(page.locator('[data-source="hapi"]')).toContainText('Switched off.');
  await page.locator('[data-news-names="XBBB"]').fill('Blue Quay, الأزرق');
  await page.locator('[data-news-names="XBBB"]').press('Tab');
  const names = () => page.evaluate(async () => (await (await fetch('/api/page')).json()).data.news.names.XBBB);
  await expect.poll(names).toEqual(['Blue Quay', 'الأزرق']);
  // Short names, and the closed list of headlines that name the company only in the text
  await page.getByText('Short names in headlines', { exact: true }).click();
  await page.locator('[data-news-short="XBBB"][data-kind="short"]').fill('Blue');
  await page.locator('[data-news-short="XBBB"][data-kind="short"]').press('Tab');
  const shorts = () => page.evaluate(async () => (await (await fetch('/api/page')).json()).data.news.shorts.XBBB);
  await expect.poll(shorts).toEqual({ short: ['Blue'], others: [] });
  await page.getByRole('button', { name: '3 minutes' }).click();
  const also = page.locator('[data-with-news="XBBB"] [data-also]');
  await expect(also).toContainText('Also mentioned in: 1 headline');
  await expect(also.getByText('Port fees rise')).toBeHidden();
  await also.locator('summary').click();
  await expect(also.getByText('Port fees rise')).toBeVisible();

  // Purchases, dividends and the real gain
  await page.goto('/#portfolio');
  await expect(page.locator('main')).toContainText('No price index is loaded yet');
  await page.locator('#index-check').getByRole('button', { name: 'Load the price index' }).click();
  await expect(page.locator('#cpi-message')).toHaveText('The newest price index is loaded.');
  await expect(page.locator('#inflation-note')).toContainText('Inflation is included up to October 2026.');
  await expect(page.locator('[data-covered]')).toContainText('1 × date missing');
  const buy = page.locator('form[data-new="buy"]');
  await buy.getByLabel('Company').selectOption('XAAA');
  await buy.getByLabel('Date, if you know it').fill('2026-02-10');
  await buy.getByLabel('Shares').fill('10');
  await buy.getByLabel(/Price paid/).fill('40');
  await buy.getByRole('button', { name: 'Add purchase' }).click();
  await expect(buy.getByRole('status')).toHaveText('Purchase of XAAA added.');
  const bought = page.locator('[data-buy="XAAA-1"]');
  // Bought before the invented split of 20 July
  await expect(bought).toContainText('these are 20 shares today');
  // Index 121 in February and 129 in October
  await expect(bought.locator('[data-result]')).toContainText(`Prices rose by ${((129 / 121 - 1) * 100).toFixed(1)}%`);
  await bought.getByLabel('Shares').fill('0');
  await bought.getByLabel('Shares').press('Tab');
  await expect(bought.getByRole('alert')).toContainText('Not saved');
  await bought.getByLabel('Shares').fill('12');
  await bought.getByLabel('Shares').press('Tab');
  await expect(bought).toContainText('these are 24 shares today');
  const received = page.locator('form[data-new="div"]');
  await received.getByLabel('Company').selectOption('XAAA');
  await received.getByLabel('Date received').fill('2026-05-04');
  await received.getByLabel(/Amount received/).fill('60');
  await received.getByRole('button', { name: 'Add dividend' }).click();
  await expect(page.locator('[data-div="XAAA-0"]')).toContainText('4 May 2026: EGP 60.00');
  const october = page.locator('[data-month="2026-10"]');
  await october.getByRole('button', { name: 'Correct' }).click();
  await expect(october.getByRole('button', { name: 'Correct' })).toHaveAttribute('aria-pressed', 'true');
  const stored = async () => (await (await page.request.get('/api/page')).json()).settings;
  await expect
    .poll(async () => (await stored()).trades)
    .toEqual({
      XAAA: {
        buy: [
          { n: 25, p: 41 },
          { d: '2026-02-10', n: 12, p: 40 },
        ],
        div: [{ d: '2026-05-04', a: 60 }],
      },
    });
  expect((await stored()).hold).toEqual({ XAAA: [10, 40] });
  await page.reload();
  await expect(page.locator('[data-gain]')).toHaveCount(1);
  await page.locator('[data-company="XAAA"] summary').click();
  // A sale: more than owned is refused, then entered with fees, and it protects its purchase
  const sell = page.locator('form[data-new="sell"]');
  await sell.getByLabel('Date of sale').fill('2026-12-01');
  await sell.getByLabel('Shares sold').fill('50');
  await sell.getByLabel(/Price received/).fill('50');
  await sell.getByRole('button', { name: 'Add sale' }).click();
  await expect(sell.getByRole('status')).toContainText('on that day you had 1 too few shares');
  await sell.getByLabel('Shares sold').fill('25');
  await sell.getByLabel(/fees and taxes/).fill('12.5');
  await sell.getByRole('button', { name: 'Add sale' }).click();
  await expect(sell.getByRole('status')).toHaveText('Sale of XAAA added.');
  await expect(page.locator('[data-sold="XAAA"]')).toContainText('1,238');
  await expect(page.locator('[data-gain="XAAA"] td').nth(1)).toHaveText('24');
  await expect(page.locator('[data-buy="XAAA-0"] [data-gone]')).toContainText('All sold.');
  const says: string[] = [];
  page.on('dialog', (d) => says.push(d.message()));
  page.once('dialog', (d) => void d.accept().then(() => page.once('dialog', (x) => void x.accept())));
  await page.getByRole('button', { name: 'Remove this purchase of XAAA' }).first().click();
  await expect.poll(() => says.at(-1)).toContain('Remove the sale first.');
  await expect(page.locator('[data-buy]')).toHaveCount(2);
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: /Remove the dividend of 4 May/ }).click();
  await expect(page.locator('[data-div]')).toHaveCount(0);

  for (const width of [360, 768, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    for (const tab of [
      'portfolio',
      'news',
      'figures',
      'watchlist',
      'summary',
      'markets',
      'cycle',
      'whatif',
      'groups',
      'ideas',
      'planner',
      'overview',
    ]) {
      await page.goto('/#' + tab);
      await expect(page.locator('main h1')).toBeVisible();
      if (tab === 'watchlist') await page.getByRole('button', { name: 'Full article', exact: true }).click();
      expect(await page.locator('body').innerText()).not.toMatch(/NaN|undefined|Infinity|\[object|\bnull\b/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), tab).toBeLessThanOrEqual(0);
      const axe = await new AxeBuilder({ page }).analyze();
      expect(
        axe.violations.filter((v) => /serious|critical/.test(v.impact ?? '')).map((v) => v.id + v.nodes[0]!.target),
        tab + width,
      ).toEqual([]);
      await page.screenshot({ path: info.outputPath(`${tab}-${width}.png`), fullPage: true });
    }
  }
  await page.goto('/#s-XAAA');
  await stock.getByRole('button', { name: /Remove rating by Invented Bank/ }).click();
  await expect(stock.locator('.rated')).toHaveCount(1);
  expect(bad).toEqual([]);
});
