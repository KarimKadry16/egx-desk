import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.use({ baseURL: 'http://localhost:4196' });

const openAll = (page: Page) =>
  page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));

// One story, because every step changes the stored files
test('Hidden gems: groups, checks, prices, limits', async ({ page }, info) => {
  const bad: string[] = [];
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  page.on('pageerror', (e) => bad.push(String(e)));
  await page.route(/tradingview/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.goto('/#gems');
  const group = (id: string) => page.locator(`#gems-${id} > article h3`);
  const card = (t: string) => page.locator('#g-' + t);

  await expect(page.locator('main h1')).toHaveText('Hidden gems');
  await expect(page.locator('#gems-limits-note')).toHaveText(
    'Only companies that publish complete reports on their own website. Good companies without such reports are missing here.',
  );
  await expect(page.locator('main')).toContainText('not advice to buy, sell or hold');
  await expect(group('all')).toHaveCount(0);
  await expect(group('possible')).toHaveText(['Amber Bricks (XGAA)', 'Blue Bricks (XGBB)']);
  await expect(group('one')).toHaveText(['Copper Bricks (XGCC)']);
  await expect(card('XGCC').locator('[data-missed]')).toHaveText(
    'Missed: Low debt. Loans are 82% of equity (limit 50%).',
  );
  await expect(card('XGCC')).toContainText('Property developer: customers pay years in advance');
  await expect(group('missing')).toHaveText(['Delta Bricks (XGDD)']);
  await expect(card('XGDD')).toContainText('The invented report of 2022 is missing.');
  await expect(group('no')).toHaveText(['Elm Holding (XGEE)']);
  await expect(card('XGEE')).toContainText('Holding company: loans and cash of very different businesses');
  await expect(card('XGEE')).toContainText('An invented reservation.');
  await expect(card('XGAA').locator('[data-price]')).toContainText('Not checked yet');
  await expect(card('XGAA').locator('[data-rule=trading]')).toHaveText('Open Trading. Not checked yet.');
  await page.locator('[data-jump=gems-no]').click();
  await expect(page.locator('#gems-no')).toBeInViewport();
  expect(page.url()).toContain('#gems');

  // Prices: one request for each company still in question
  await page.getByRole('button', { name: 'Load 4 prices' }).click();
  await expect(page.locator('#gems-message')).toHaveText('Prices loaded: 4 of 4.');
  await expect(card('XGAA').locator('[data-price]')).toContainText('Earnings yield');
  await expect(card('XGAA').locator('[data-price]')).not.toContainText('Not checked yet');
  await expect(card('XGAA').locator('[data-price]')).toContainText('20.0%from your portfolio planner');
  await expect(card('XGAA').locator('[data-price]')).toContainText('price / profit, 31 Dec 2026');
  await expect(group('price')).toHaveText(['Blue Bricks (XGBB)']);

  // Every page is answered. The button stays at its place, looks chosen, and the list stays open.
  await expect(card('XGAA').locator('[data-mark]')).toHaveText('Read twice, not checked by you');
  await card('XGAA').getByText('Check the figures: 0 of 5 pages done').click();
  const press = async (t: string, year: number, answer: string) => {
    const b = page.locator(`[data-check="${t}"][data-id="gem-p${year}"][data-answer="${answer}"]`);
    await b.scrollIntoViewIfNeeded();
    const before = (await b.boundingBox())!.y;
    await b.click();
    await expect(b).toHaveAttribute('aria-pressed', 'true');
    await expect(b).toBeFocused();
    await expect.poll(async () => Math.abs((await b.boundingBox())!.y - before)).toBeLessThan(3);
    const look = (x: typeof b) => x.evaluate((e) => getComputedStyle(e).backgroundColor);
    expect(await look(b)).not.toBe(
      await look(page.locator(`[data-check="${t}"][data-id="gem-p${year}"][aria-pressed=false]`).first()),
    );
  };
  for (const y of [2021, 2022, 2023, 2024]) await press('XGAA', y, 'correct');
  await expect(card('XGAA').locator('[data-mark]')).toHaveText('Read twice, not checked by you (4 of 5 pages checked)');
  await expect(group('possible')).toHaveText(['Amber Bricks (XGAA)']);
  await press('XGAA', 2025, 'wrong');
  await expect(group('missing')).toHaveText(['Amber Bricks (XGAA)', 'Delta Bricks (XGDD)']);
  await press('XGAA', 2025, 'correct'); // the company moves from one group to another
  await expect(group('all')).toHaveText(['Amber Bricks (XGAA)']);
  await expect(card('XGAA').locator('[data-mark]')).toHaveText('Checked by you');
  await page.reload();
  await expect(group('all')).toHaveText(['Amber Bricks (XGAA)']);

  // Limits
  await page.getByText('Change the limits').click();
  await page.locator('#gem-loans').fill('90');
  await page.locator('#gem-loans').press('Tab');
  await expect(group('one')).toHaveCount(0);
  await expect(group('possible')).toHaveText(['Copper Bricks (XGCC)']);
  await page.locator('#gem-pe').fill('0');
  await page.locator('#gem-pe').press('Tab');
  await page.reload();
  await page.getByText('Change the limits').click();
  await expect(page.locator('#gem-pe')).toHaveValue('10');
  await expect(page.locator('#gem-loans')).toHaveValue('90');
  await page.getByRole('button', { name: 'Back to the limits at the start' }).click();
  await expect(page.locator('#gem-loans')).toHaveValue('50');
  await expect(group('one')).toHaveText(['Copper Bricks (XGCC)']);
  await page.getByText('What changed').click();
  await expect(page.locator('#gems-history li').first()).toContainText(
    'Copper Bricks, from “Possible, please check” to “Misses only one rule” (limits changed)',
  );
  await page.getByText('Companies without usable reports: 1').click();
  await expect(page.locator('#gems-left')).toContainText('Fig Bricks: An invented reason.');

  for (const width of [360, 390, 768, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    await openAll(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const small = await page.evaluate(
      () =>
        [...document.querySelectorAll('#view *')].filter(
          (x) =>
            [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) &&
            parseFloat(getComputedStyle(x).fontSize) < 14,
        ).length,
    );
    expect(small).toBe(0);
    const found = (await new AxeBuilder({ page }).analyze()).violations;
    expect(found.filter((v) => /serious|critical/.test(v.impact ?? '')).map((v) => v.id)).toEqual([]);
    await page.screenshot({ path: info.outputPath(`gems-${width}.png`), fullPage: true });
  }

  // The same buttons for the price index in "My portfolio" look chosen too
  await page.goto('/#portfolio');
  await openAll(page);
  const cpi = page.locator('[data-cpi][data-answer=correct]').first();
  await cpi.scrollIntoViewIfNeeded();
  await cpi.click();
  await expect(cpi).toHaveAttribute('aria-pressed', 'true');
  await expect(cpi).toHaveCSS('font-weight', '700');
  expect(bad).toEqual([]);
});
