import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.use({ baseURL: 'http://localhost:4208' });
test('an event is confirmed, its expectation saved, and checked after 20 trading days', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/#whatif');
  const ask = page.locator('#whatif-fresh');
  await expect(ask).toContainText('Oil jumps, 25 December 2026');
  await expect(page.locator('#whatif-score')).toContainText('Nothing is saved yet.');
  await ask.getByRole('button', { name: 'Yes, save the expectation' }).click();
  await expect(ask).toHaveCount(0);
  const card = page.locator('#whatif-score');
  await card.getByText('Oil jumps, 25 December 2026').click();
  await expect(card).toContainText('open, counted from 27 December 2026');

  // By hand: first something wrong, then a change of the US interest rate of today
  await page.getByText('Enter something by hand').click();
  const form = page.locator('#whatif-form-add');
  await form.locator('[name=d]').fill('2026-12-27');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('status')).toHaveText('Please enter the source. A link must begin with https://');
  await form.locator('[name=source]').fill('Invented office');
  await form.getByRole('button', { name: 'Save' }).click();
  // A rise was less than 20 trading days before, so only a cut is new
  await expect(form.getByRole('status')).toContainText('No expectation is offered');
  await expect(page.locator('[data-whatif=remove]')).toHaveCount(1);
  await form.locator('[name=e]').selectOption('fedDown');
  await form.locator('[name=d]').fill('2026-12-27');
  await form.locator('[name=source]').fill('Invented office');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(ask).toContainText('The US Fed cuts interest rates, 27 December 2026');
  await ask.getByRole('button', { name: 'Yes, save the expectation' }).click();
  await expect(card.locator('summary')).toHaveCount(2);

  await page.locator('[data-event=fedUp]').click();
  await expect(page.locator('[data-asset=EGX30] [data-expect]')).toContainText('down');
  await expect(page.locator('[data-asset=XAAA] [data-expect]')).toContainText('How sure: low');
  await expect(page.locator('#whatif-studies [data-side=against]')).toContainText('Only the summary read');
  for (const width of [360, 768, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.filter((v) => /serious|critical/.test(v.impact ?? '')).map((v) => v.id)).toEqual([]);
  }

  // The prepared dates; the invented world then jumps five weeks ahead
  const dates = page.locator('#whatif-dates');
  await expect(dates.locator('[data-prepared]')).toContainText('21 January 2027');
  await dates.getByRole('button', { name: 'Use these dates' }).click();
  await expect(dates.locator('[data-prepared]')).toHaveCount(0);
  await page.reload();
  await expect(card.locator('[data-score]')).toContainText(/\d of 3 finished expectations were right/);
  await expect(card.locator('[data-score]')).toContainText('so it proves nothing yet');

  page.on('dialog', (d) => void d.accept());
  await card.getByText('The US Fed cuts interest rates').click();
  await card.getByRole('button', { name: 'Take back, the event was wrong' }).last().click();
  await expect(card.locator('[data-score]')).toContainText('Taken back: 1.');
  await expect(card.locator('[data-score]')).toContainText('No expectation with a direction is finished yet.');
  // Nothing on this page tells anybody to buy or sell
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  expect(await page.locator('main').innerText()).not.toMatch(/\b(buy|sell|signal)\b/i);
  expect(errors).toEqual([]);
});
