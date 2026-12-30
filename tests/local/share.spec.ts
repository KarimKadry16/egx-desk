import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.use({ baseURL: 'http://localhost:4199' });
test('Share figures: choose, read everything, save', async ({ page }, info) => {
  const bad: string[] = [];
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  page.on('pageerror', (e) => bad.push(String(e)));
  await page.goto('/#share');
  const show = page.getByRole('button', { name: 'Show the contents' });
  // Nothing is chosen at first, and a company with open figures cannot be chosen
  await expect(show).toBeDisabled();
  const [waiting, ready] = [page.locator('#share-XAAA'), page.locator('#share-XBBB')];
  await expect(waiting).toBeDisabled();
  await expect(page.locator('#share-choose')).toContainText('not marked “Correct” yet');
  await ready.check();
  await show.click();
  const contents = page.locator('#share-contents');
  await expect(contents.locator('[data-shared]')).toHaveCount(1);
  await expect(contents.locator('[data-shared=XBBB]')).toContainText('Earnings per share');
  await expect(contents.locator('[data-shared=XBBB]')).toContainText('An invented reservation.');
  await expect(contents).not.toContainText('Invented reason.');
  for (const width of [360, 768, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.filter((v) => /serious|critical/.test(v.impact ?? '')).map((v) => v.id)).toEqual([]);
    await page.screenshot({ path: info.outputPath(`share-${width}.png`), fullPage: true });
  }
  await contents.getByText('The exact text of the file').click();
  await expect(contents.locator('pre')).toContainText(/"format": "EGX Desk .*"checksum": "[0-9a-f]{64}"/s);
  await expect(contents.locator('pre')).not.toContainText(/growth|Invented Research|XAAA/i);
  // Another choice closes the contents, so that only what was read can be saved
  await ready.uncheck();
  await expect(contents).toHaveCount(0);
  await page.getByRole('button', { name: 'Save the file' }).waitFor({ state: 'detached' });
  await ready.check();
  await show.click();
  await page.getByRole('button', { name: 'Save the file' }).click();
  await expect(page.locator('#share-note')).toContainText(/EGX-Desk-figures-\d{4}-\d\d-\d\d\.json/);
  await expect(page.locator('#share-note')).toContainText('Nothing was sent');
  await page.screenshot({ path: info.outputPath('saved.png') });
  expect(bad).toEqual([]);
});
