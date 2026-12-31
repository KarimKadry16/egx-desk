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

  await page.getByRole('button', { name: 'Remove: Growth, Jul to Sep 2026' }).click();
  await expect(page.locator('#cycle-enter')).not.toContainText('Growth, Jul to Sep 2026');
  await page.reload();
  await expect(page.locator('#cycle-bars')).toContainText('5.3');
  await expect(page.locator('#cycle-proposed')).toHaveCount(0);
  expect(errors).toEqual([]);
});
