import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.use({ baseURL: 'http://localhost:4201' });

test('gold in "My portfolio": enter, check the index, gains, total, change and remove', async ({ page }, info) => {
  const bad: string[] = [];
  page.on('pageerror', (e) => bad.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  page.on('request', (r) => r.url().startsWith('http') && !/localhost|tradingview/.test(r.url()) && bad.push(r.url()));
  // The chart of the index on the first page, as before
  await page.route(/tradingview/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.goto('/#portfolio');
  await expect(page.locator('#all-total')).toHaveCount(0);
  const form = page.locator('form[data-new="metal"]');
  await expect(form.getByLabel('Currency of the purchase')).toHaveValue('EUR');
  await expect(form.getByLabel('Metal and purity')).toHaveValue('g24');
  await form.getByLabel('Grams of one piece').fill('10');
  await form.getByLabel('Number of equal pieces').fill('2');
  await form.getByLabel('Date of purchase').fill('2025-06-10');
  await form.getByLabel('Total paid, all pieces').fill('500');
  await form.getByLabel('Of this, making charges').fill('600');
  await form.getByRole('button', { name: 'Add this' }).click();
  await expect(form.getByRole('status')).toContainText('cannot be larger');
  await form.getByLabel('Of this, making charges').fill('40');
  await form.getByRole('button', { name: 'Add this' }).click();
  await expect(form.getByRole('status')).toHaveText('Added.');
  const first = page.locator('#piece-0');
  await expect(first.locator('[data-gain-text]')).toContainText('Paid €500.00, of this making charges €40.00');

  // The Austrian figures: loaded, shown, and used only after the button
  const check = page.locator('#austria-check');
  await expect(page.locator('[data-metal-total="real"] b')).toHaveText('–');
  await check.getByRole('button', { name: 'Load the price index' }).click();
  await expect(check.getByRole('status')).toHaveText('The newest price index is loaded.');
  await expect(check).toContainText('These figures are not used yet.');
  await expect(check.locator('> [data-austria]')).toHaveCount(13);
  await expect(page.locator('[data-waits]')).toBeVisible();
  await expect(page.locator('[data-metal-total="real"] b')).toHaveText('–');
  await check.getByRole('button', { name: 'These figures are correct: use them' }).click();
  await expect(page.locator('[data-waits]')).toHaveCount(0);
  await expect(page.locator('[data-metal-total="real"] b')).toHaveText(/^[+-]\d+\.\d%$/);
  // Index 93 in June 2025 and 101.5 in November 2026
  await expect(first.locator('[data-gain-text]')).toContainText(`rose by ${((101.5 / 93 - 1) * 100).toFixed(1)}%`);
  await check.locator('[data-austria="2026-11"]').getByRole('button', { name: 'Correct' }).click();
  await expect(check.locator('[data-austria="2026-11"]').getByRole('button', { name: 'Correct' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('#index-check [data-month="2026-11"] [aria-pressed="true"]')).toHaveCount(0);

  // A second purchase in pounds, and silver without a price paid
  await form.getByLabel('Kind').selectOption('jewellery');
  await form.getByLabel('Metal and purity').selectOption('g21');
  await form.getByLabel('Grams of one piece').fill('8.5');
  await form.getByLabel('Currency of the purchase').selectOption('EGP');
  await form.getByLabel('Date of purchase').fill('2025-01-20');
  await form.getByLabel('Total paid, all pieces').fill('9000');
  await form.getByRole('button', { name: 'Add this' }).click();
  await form.getByLabel('Metal and purity').selectOption('s925');
  await form.getByLabel('Grams of one piece').fill('200');
  await form.getByRole('button', { name: 'Add this' }).click();
  await expect(page.locator('[data-group="EGP"]')).toContainText('Bought in Egyptian pounds');
  await expect(page.locator('[data-group="EUR"] [data-no-gain]')).toContainText('1 piece without a purchase price');
  const euros = page.locator('#all-total [data-sum="EUR"]');
  await expect(euros.locator('[data-part]')).toHaveCount(2);
  await expect(euros).not.toContainText(/EGP|pound/i);
  await expect(page.locator('#all-total [data-sum="EGP"]')).toContainText('EGP');
  await expect(page.locator('#all-total')).toContainText('Pounds and euros are never added.');

  // Change, refuse, reload, remove
  const grams = page.locator('#piece-0-g');
  await grams.fill('0');
  await grams.press('Tab');
  await expect(first.getByRole('alert')).toContainText('Not saved');
  await grams.fill('12');
  await grams.press('Tab');
  await expect(first.locator('summary')).toContainText('2 × 12 g');
  await page.reload();
  await expect(page.locator('#piece-0 summary')).toContainText('2 × 12 g');
  const settings = await (await page.request.get('/api/page')).json();
  expect(settings.settings.metals).toHaveLength(3);
  for (const width of [360, 768, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
    expect(await page.locator('body').innerText()).not.toMatch(/NaN|undefined|Infinity|\[object|\bnull\b/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const axe = await new AxeBuilder({ page }).analyze();
    expect(
      axe.violations.filter((v) => /serious|critical/.test(v.impact ?? '')).map((v) => v.id + v.nodes[0]!.target),
    ).toEqual([]);
    await page.screenshot({ path: info.outputPath(`gold-${width}.png`), fullPage: true });
  }
  // A ready-made piece fills in three fields, and a later change makes it an own entry
  await form.getByLabel('Ready-made piece').selectOption({ label: '4 ducats' });
  await expect(form.getByLabel('Grams of one piece')).toHaveValue('13.96');
  await expect(form.getByLabel('Metal and purity')).toHaveValue('g986');
  await form.getByLabel('Grams of one piece').fill('14');
  await form.getByLabel('Grams of one piece').press('Tab');
  await expect(form.getByLabel('Ready-made piece')).toHaveValue('');
  // What a dealer would pay: refused without a source, then saved, compared and kept
  const dealer = page.locator('#dealer form').first();
  await dealer.getByLabel('Price for one piece').fill('410');
  await dealer.getByRole('button', { name: /Save price/ }).click();
  await expect(dealer.getByRole('status')).toContainText('Not saved: Enter where the price comes from.');
  await expect(dealer.getByLabel('Price for one piece')).toHaveValue('410');
  await dealer.getByLabel('Dealer or source').fill('Invented dealer');
  await dealer.getByRole('button', { name: /Save price/ }).click();
  await expect(dealer.getByRole('status')).toHaveText('Saved.');
  await expect(page.locator('[data-dealer-total]')).toContainText('€820.00');
  await page.reload();
  await expect(page.locator('#piece-0 [data-dealer]')).toContainText('€820.00');
  await expect(page.locator('#dealer a[href^="https://www.oegussa.at/"]')).toHaveCount(1);
  await page.locator('#piece-2 summary').click();
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: /Remove entry 3/ }).click();
  await expect(page.locator('#metals details')).toHaveCount(2);
  // Help beside the title of this part
  await page.locator('#metals .help').click();
  await expect(page.locator('#topic')).toHaveAttribute('data-topic', 'metals');
  // The box on the first page: same value, hidden amounts stay hidden, a click opens the part
  const total = await (async () => {
    await page.goto('/#portfolio');
    return page.locator('[data-group="EUR"] [data-metal-total="value"] b').innerText();
  })();
  await page.goto('/#overview');
  const box = page.locator('#gold-box');
  await expect(box.locator('[data-gold="gold-EUR"]')).toContainText(total);
  await box.getByRole('button', { name: 'Hide amounts' }).click();
  await expect(box.getByRole('button', { name: 'Hide amounts' })).toBeFocused();
  await expect(box).not.toContainText('€');
  await expect.poll(async () => (await (await page.request.get('/api/page')).json()).settings.goldBox).toBe('hide');
  await page.reload();
  await expect(box.getByRole('button', { name: 'Hide amounts' })).toHaveAttribute('aria-pressed', 'true');
  await expect(box).not.toContainText('€');
  for (const width of [360, 768, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await box.locator('dl').first().click();
  await expect(page).toHaveURL(/#portfolio$/);
  await expect(page.locator('#metals')).toBeInViewport();
  // Nothing about it on the other pages
  for (const tab of ['watchlist', 'news', 'analyse', 'planner', 'cycle', 'whatif']) {
    await page.goto('/#' + tab);
    await expect(page.locator('main h1')).toBeVisible();
    expect(await page.locator('main').innerText()).not.toMatch(/my gold|making charges|karat|dealer/i);
  }
  expect(bad).toEqual([]);
});
