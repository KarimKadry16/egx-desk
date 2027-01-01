import { expect, test } from '@playwright/test';

test.use({ baseURL: 'http://localhost:4207' });
test('prepared figures with one click, own entries, reminder and removal', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/#overview');
  await expect(page.locator('#cycle-box')).toContainText('Prepared figures wait for your confirmation.');
  await page.getByText('See how this is calculated').click();

  const wait = page.locator('#cycle-proposed');
  await expect(wait).toContainText('Growth, Jan to Mar 2026: 5.1%');
  await expect(wait.locator('a')).toHaveAttribute('href', 'https://example.com/a');
  await wait.getByRole('button').click();
  await expect(wait).toHaveCount(0);
  await expect(page.locator('#cycle-bars')).toContainText('5.3');
  // The interest rate of September is older than 60 days
  await expect(page.locator('[data-cycle-todo]')).toContainText('more than 60 days old');

  await page.locator('#cycle-enter > summary').click();
  const growth = page.locator('#cycle-form-growth');
  await growth.locator('[name=q]').selectOption('2026-Q3');
  await growth.locator('[name=v]').fill('80');
  await growth.locator('[name=source]').fill('Typed by hand');
  await growth.getByRole('button', { name: 'Save' }).click();
  await expect(growth.getByRole('status')).toHaveText('This percentage cannot be right.');
  await growth.locator('[name=v]').fill('6');
  await growth.getByRole('button', { name: 'Save' }).click();
  await expect(growth.getByRole('status')).toHaveText('Saved.');
  await expect(page.locator('#cycle-today')).toContainText('Today: Upswing.');

  const rate = page.locator('#cycle-form-rate');
  await rate.locator('[name=d]').fill('2026-12-20');
  await rate.locator('[name=v]').fill('9.5');
  await rate.locator('[name=by]').fill('0.5');
  await rate.locator('[name=source]').fill('Typed by hand');
  await rate.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('[data-cycle-todo]')).toHaveCount(0);
  await expect(page.locator('#cycle-prices')).toContainText('9.5%');

  await page.getByRole('button', { name: 'Downturn' }).click();
  await expect(page.locator('#cycle-check')).toContainText('Did the company get worse, or only the price?');
  await expect(page.getByRole('button', { name: 'Downturn' })).toBeFocused();

  // Own reserve and own limit: saved when the field is left, wrong entries are refused
  await expect(page.locator('[data-own=cash]')).toContainText('Not entered yet: cash reserve');
  await page.getByRole('button', { name: 'Enter my reserve' }).click();
  await expect(page.locator('#own-cash')).toBeFocused();
  await page.locator('#own-cash').fill('60000');
  await page.locator('#own-cash').press('Tab');
  await expect(page.locator('#own-spend')).toBeFocused();
  await page.locator('#own-spend').fill('12000');
  await page.locator('#own-spend').press('Tab');
  await page.locator('#own-months').fill('6');
  await page.locator('#own-months').press('Tab');
  await expect(page.locator('[data-own=cash]')).toContainText('Your reserve covers 5.0 months of expenses.');
  await page.locator('#own-sector').fill('0');
  await page.locator('#own-sector').press('Tab');
  await expect(page.locator('#own-sectors [role=alert]')).toContainText('Not saved');
  await page.locator('#own-sector').fill('55');
  await page.locator('#own-sector').press('Tab');
  await expect(page.locator('#own-sectors [role=alert]')).toHaveCount(0);

  // The dashed line runs through no number, also when the usual level is close to a bar
  const crossed = await page.locator('#cycle-bars').evaluate((box) => {
    const line = box.querySelector('path[stroke-dasharray]')!.getBoundingClientRect();
    const all = [...box.querySelectorAll('.n')].map((x) => x.getBoundingClientRect());
    return [all.length > 5, all.filter((x) => x.top + 3 < line.top && x.bottom - 4 > line.top).length];
  });
  expect(crossed).toEqual([true, 0]);

  await page.getByRole('button', { name: 'Remove: Growth, Jul to Sep 2026' }).click();
  await expect(page.locator('#cycle-enter')).not.toContainText('Growth, Jul to Sep 2026');
  await page.reload();
  await expect(page.locator('#cycle-bars')).toContainText('5.3');
  await expect(page.locator('#cycle-proposed')).toHaveCount(0);
  await expect(page.locator('#own-cash')).toHaveValue('60000');
  await expect(page.locator('#own-sector')).toHaveValue('55');
  expect(errors).toEqual([]);
});

test('investment diary on the Mac: saved in the file, and still there after a reload', async ({ page }) => {
  await page.goto('/#diary');
  const form = page.locator('[data-diary-form]');
  await expect(page.locator('main')).toContainText('The notes stay on this Mac and in the encrypted backup.');
  await form.getByLabel('Why I bought it').fill('An invented reason.');
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/settings') && r.ok());
  await form.getByRole('button', { name: 'Save note' }).click();
  await saved;
  await page.reload();
  await expect(page.locator('#d-XAAA')).toContainText('An invented reason.');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('invented reason');
});
