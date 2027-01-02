import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.use({ baseURL: 'http://localhost:4209' });
test('test signals: amount, conditions, own reason, and a signal after the third day', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/#signals');
  await expect(page.locator('#signals-past')).toContainText('Invented result');
  await expect(page.locator('#signals-own')).toContainText('The amount is missing');
  await page.locator('[name=amount]').fill('-1');
  await page.getByRole('button', { name: 'Save amount' }).click();
  await expect(page.locator('[data-signal-form] [role=status]')).toContainText('above 0');
  await page.locator('[name=amount]').fill('100');
  await page.getByRole('button', { name: 'Save amount' }).click();
  await expect(page.locator('#signals-own')).not.toContainText('The amount is missing');

  const card = page.locator('[data-signal-of=XAAA]');
  await expect(card).toContainText('No test signal now.');
  await card.locator('summary').click();
  await expect(card.locator('[data-condition=size]')).toContainText('after buying: company');
  await expect(card.locator('[data-condition=event]')).toContainText('Missing: no confirmed event');
  await card.getByRole('button', { name: 'Yes, this has happened' }).click();
  await expect(card.locator('[data-condition=reason]')).toHaveAttribute('data-ok', 'true');
  await expect(card.locator('[data-signal-reason]')).toBeFocused();

  // Any answer on “What if?” makes the program look for signals that are due: here the event of 21 December
  await page.evaluate(() =>
    fetch('/api/whatif', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }),
  );
  await page.reload();
  await expect(page.locator('[data-test-signal]')).toHaveCount(4);
  for (const x of await page.locator('[data-test-signal]').all()) await expect(x).toContainText('Test, not proven');
  await expect(card.locator('[data-test-signal]')).toContainText('Close of 24 December 2026');
  for (const width of [360, 768, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results-local/signals-${width}.png`, fullPage: true });
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.filter((v) => /serious|critical/.test(v.impact ?? '')).map((v) => v.id)).toEqual([]);
  }
  expect(errors).toEqual([]);
});
