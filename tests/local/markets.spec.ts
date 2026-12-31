import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.use({ baseURL: 'http://localhost:4200' });
const good = async (page: Page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const found = (await new AxeBuilder({ page }).exclude('iframe').analyze()).violations;
  expect(found.filter((v) => /serious|critical/.test(v.impact ?? '')).map((v) => v.id)).toEqual([]);
};

/** What TradingView is asked to show */
const settings = async (page: Page, at: string) => JSON.parse((await page.locator(at + ' script').textContent())!);

test('gold, silver, oil: load, calculation, reasons, chart', async ({ page }, info) => {
  const bad: string[] = [];
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  page.on('pageerror', (e) => bad.push(String(e)));
  const charts: string[] = [];
  await page.route(/tradingview/, (r) => {
    charts.push(r.request().url());
    return r.fulfill({ contentType: 'text/javascript', body: '' });
  });
  await page.goto('/#markets');
  const panel = (id: string) => page.locator(`[data-market=${id}]`);
  await expect(panel('gold')).toContainText('Not loaded yet');
  await page.getByRole('button', { name: 'Load these prices now (4 requests)' }).click();

  await expect(panel('gold')).toContainText('per ounce');
  await expect(panel('gold')).toContainText('Closing price of 4 January 2027. EODHD, closing prices');
  const [price] = (await panel('gold').innerText()).match(/\$[\d,]+\.\d\d(?= per ounce)/)!;
  const ounce = +price.replace(/[$,]/g, '');
  const text = await panel('gold').locator('[data-gram]').innerText();
  // Everybody can repeat the calculation with the numbers on the page
  const [, a, b, euro] = text.match(/([\d,.]+) ÷ ([\d.]+) ÷ ([\d.]+)\. One euro was/)!;
  const [, , , pound] = text.match(/([\d,.]+) ÷ ([\d.]+) × ([\d.]+)\. One dollar was/)!;
  expect(+a!.replace(/,/g, '')).toBe(ounce);
  const shown = [...text.matchAll(/^([\d,]+\.\d\d)$/gm)].map((m) => +m[1]!.replace(/,/g, ''));
  expect(shown[0]).toBeCloseTo(ounce / +b! / +euro!, 2);
  expect(shown[1]).toBeCloseTo((ounce / +b!) * +pound!, 2);

  await expect(panel('silver')).toContainText('Your free EODHD plan does not include this price');
  await expect(panel('brent')).toContainText('U.S. Energy Information Administration');
  await expect(panel('brent')).toContainText('per barrel');
  await expect(page.locator('#market-load')).toHaveCount(0);
  await expect(page.locator('#m-gold polyline')).toBeAttached();

  // TradingView only after the part is opened
  expect(charts).toEqual([]);
  await panel('gold').getByText('Chart from TradingView, only for viewing').click();
  await expect.poll(() => charts.length).toBe(1);
  expect((await settings(page, '#tv-gold')).symbol).toBe('TVC:GOLD');
  await panel('gold').getByText('Chart from TradingView, only for viewing').click();

  for (const width of [360, 768, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    await good(page);
    await page.screenshot({ path: info.outputPath(`markets-${width}.png`), fullPage: true });
  }
  await page.goto('/#overview');
  await expect(page.locator('#market-line')).toContainText(`Gold ${price} per ounce`);
  await expect(page.locator('#market-line')).toContainText('Silver –');
  expect(bad).toEqual([]);
});

test('today’s prices: only after a click, with the whole list, never counted, and without internet', async ({
  page,
}, info) => {
  const bad: string[] = [];
  page.on('pageerror', (e) => bad.push(String(e)));
  const loaded: string[] = [];
  let online = true;
  await page.route(/tradingview/, (r) => {
    loaded.push(r.request().url());
    return online ? r.fulfill({ contentType: 'text/javascript', body: '' }) : r.abort();
  });
  const used = async () => (await (await page.request.get('/api/page')).json()).status.used;
  const before = await used();
  await page.goto('/');
  const today = page.locator('#today');
  await expect(today).toContainText('Only for viewing');
  await today.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const table = () => loaded.filter((u) => u.includes('market-overview')).length;
  expect(table()).toBe(0);
  await expect(page.locator('#today script')).toHaveCount(0);

  await page.getByRole('button', { name: 'Show today’s prices' }).click();
  await expect.poll(table).toBe(1);
  expect((await settings(page, '#today')).tabs[0].symbols).toEqual([
    { s: 'EGX:EGX30' },
    { s: 'EGX:XAAA' },
    { s: 'EGX:XBBB' },
  ]);
  await expect(today).toContainText('Prices by TradingView');
  for (const width of [360, 768, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    await good(page);
  }
  await page.screenshot({ path: info.outputPath('today.png'), fullPage: true });

  // Another page and back: a new click is needed
  await page.goto('/#news');
  await page.goto('/#overview');
  await expect(page.getByRole('button', { name: 'Show today’s prices' })).toBeVisible();

  // The list changes, and the table with it
  await page.goto('/#watchlist');
  // The page loads again when the list is saved
  const again = page.waitForEvent('load');
  await page.click('[data-rm="XBBB"]');
  await again;
  await expect(page.locator('#a-XBBB')).toHaveCount(0);
  await page.goto('/#overview');
  await page.getByRole('button', { name: 'Show today’s prices' }).click();
  expect((await settings(page, '#today')).tabs[0].symbols).toEqual([{ s: 'EGX:EGX30' }, { s: 'EGX:XAAA' }]);

  online = false;
  await page.reload();
  await page.getByRole('button', { name: 'Show today’s prices' }).click();
  await expect(today).toContainText('TradingView cannot be reached at the moment.');
  await expect(page.locator('#ix polyline')).toBeAttached();
  expect(await used()).toBe(before);
  expect(bad).toEqual([]);
});
