import { expect, test } from '@playwright/test';

const TABS = [
  'overview',
  'portfolio',
  'news',
  'analyse',
  'watchlist',
  'groups',
  'ideas',
  'planner',
  'summary',
  'markets',
  'cycle',
  'whatif',
  'handbook',
];

test('all tabs work, show the demo notice and cause no errors', async ({ page, baseURL }) => {
  const bad: string[] = [];
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  page.on('pageerror', (e) => bad.push(String(e)));
  page.on('response', (r) => r.status() >= 400 && bad.push(`${r.status()} ${r.url()}`));
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!) && !r.url().startsWith('data:')) bad.push('outside request: ' + r.url());
  });
  await page.goto(`?check=${Date.now()}`);
  for (const tab of TABS) {
    await page.click(`#links a[href="#${tab}"]`);
    await expect(page.locator(`#links a[href="#${tab}"]`)).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('.demo')).toBeInViewport();
    await expect(page.locator('.demo')).toContainText('Demo data');
    expect((await page.locator('main').innerText()).length).toBeGreaterThan(200);
    if (tab === 'handbook') {
      await expect(page.locator('#topic')).toHaveAttribute('data-topic', 'first');
      await expect(page.locator('#topic video')).toBeVisible();
    } else expect(await page.locator('main').innerText()).toMatch(/\bX[A-Z]{3}\b|Growth|Demo World Prices/);
  }
  expect(
    await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('16px "Cairo Variable"', 'Abc'))),
  ).toBe(true);
  expect(bad).toEqual([]);
});

test('search engines are asked to stay away', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});
