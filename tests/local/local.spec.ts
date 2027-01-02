import AxeBuilder from '@axe-core/playwright';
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
];

// One story from the first start on, because every step changes the stored files
test('page and program that do not fit together give a clear message', async ({ page }) => {
  await page.route(/tradingview/, (r) => r.abort());
  const answers = [
    '{"data":{},"status":{}}', // the version of 27 December 2026, without a version number
    '{"version":"older","data":{},"status":{},"figures":[],"settings":null}',
    'not readable',
  ];
  let posts = 0;
  page.on('request', (r) => (posts += +(r.method() === 'POST')));
  await page.addInitScript(() => localStorage.setItem('egx.hold', '{"XAAA":[1,2]}'));
  for (const body of answers) {
    await page.route('**/api/page', (r) => r.fulfill({ contentType: 'application/json', body }));
    await page.goto('/');
    await page.reload();
    await expect(page.locator('main h1')).toHaveText('Please restart EGX Desk');
    await page.unroute('**/api/page');
  }
  expect(posts).toBe(0); // nothing is sent to a program that does not fit
});

test('load prices, decide about a split, change the watchlist', async ({ page }, info) => {
  const bad: string[] = [];
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  page.on('pageerror', (e) => bad.push(String(e)));
  const charts: string[] = [];
  await page.route(/tradingview/, (r) => {
    charts.push(r.request().url());
    return r.fulfill({ contentType: 'text/javascript', body: '' });
  });
  await page.goto('/');
  await expect(page.locator('.demo')).toHaveText('Private: real data, only on this computer');
  await expect(page.locator('main h1')).toHaveText('Welcome');
  await page.getByRole('button', { name: 'Load new prices (up to 5 requests)' }).click();

  // Several requests with pauses between them: slow on a busy computer
  await expect(page.locator('#own')).toContainText('New prices for XAAA, XBBB, XCCC, EGX30.', { timeout: 20_000 });
  await expect(page.locator('#own')).toContainText('6 of 20 free requests used today');
  await expect(page.locator('#own')).toContainText('a share split of 2 for 1');
  // A holiday of the exchange: saved with its announcement, and removed again
  const holidays = page.locator('#holidays');
  await holidays.locator('summary').click();
  await holidays.getByLabel('Day').fill('2027-01-12');
  await holidays.getByLabel('Name').fill('Invented holiday');
  await holidays.getByLabel('Link to the announcement').fill('https://example.com/closed');
  for (const width of [360, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await holidays.screenshot({ path: info.outputPath(`holidays-${width}.png`) });
  }
  await holidays.getByRole('button', { name: 'Save holiday' }).click();
  await expect(page.locator('#own-note')).toContainText('12 Jan 2027 does not count as a trading day.');
  await expect(holidays.locator('summary')).toContainText('1 entered');
  await holidays.locator('summary').click();
  await holidays.getByRole('button', { name: /Remove Invented holiday/ }).click();
  await expect(holidays.locator('summary')).toContainText('none entered');
  await page.goto('/#s-XBBB');
  await expect(page.locator('#a-XBBB')).toContainText('– Waiting for your decision');
  await page.getByRole('button', { name: 'Real split: adjust older prices' }).click();
  await expect(page.locator('#own')).toContainText('Saved.');
  await expect(page.locator('#a-XBBB #b-XBBB line').first()).toBeAttached();
  await expect(page.locator('#a-XBBB')).toContainText('No checked company figures yet');
  await expect(page.locator('#a-XAAA')).toContainText('Not reliable yet: the number of shares changed by 100%');
  await expect(page.locator('#a-XCCC')).toContainText('Traded very little: typically EGP 0.2 million a day');

  for (const width of [360, 768, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    for (const tab of TABS) {
      await page.goto('/#' + tab);
      await expect(page.locator('main h1')).toBeVisible();
      if (['news', 'analyse', 'watchlist'].includes(tab))
        await page
          .getByRole('button', { name: tab === 'news' ? 'All headlines' : 'Full article', exact: true })
          .click();
      const text = await page.locator('body').innerText();
      expect(text).not.toMatch(/NaN|undefined|Infinity|\[object/); // "Finance" contains "nan"
      expect(text).not.toMatch(/\bnull\b|\bdemo\b|sample (compan|holding)/i);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), tab).toBeLessThanOrEqual(0);
      const axe = await new AxeBuilder({ page }).analyze();
      expect(
        axe.violations.filter((v) => /serious|critical/.test(v.impact ?? '')).map((v) => v.id + v.nodes[0]!.target),
      ).toEqual([]);
      await page.screenshot({ path: info.outputPath(`${tab}-${width}.png`), fullPage: true });
    }
  }
  // TradingView sets the size of its own box; the place around it has to keep its height
  await page.goto('/#watchlist');
  await page.locator('.tv').first().scrollIntoViewIfNeeded();
  await page
    .locator('.tv > .tradingview-widget-container')
    .first()
    .evaluate((e) => (e.style.height = '10px'));
  expect((await page.locator('.tv').first().boundingBox())!.height).toBe(480);
  expect(charts[0]).toBe('https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js');

  await page.goto('/#watchlist');
  await page.fill('#nt', 'xzzz');
  await page.click('#add .go');
  await expect(page.locator('#own')).toContainText('XZZZ: EODHD has no such company');
  await page.fill('#nt', 'xddd');
  await page.click('#add .go');
  await expect(page.locator('#own')).toContainText('XDDD added. Load the prices next.');
  await page.getByRole('button', { name: 'Load new prices (up to 1 request)' }).click();
  await expect(page.locator('#a-XDDD')).toContainText('– Only 4 trading days so far.');
  // Without shares a company is only watched by itself. The choice by hand stays after a reload.
  await page.locator('#watching summary').click();
  const choice = page.locator('#watching-XDDD');
  await expect(choice.locator('option:checked')).toHaveText('By itself: only watching');
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/settings'));
  await choice.selectOption('Own company');
  expect((await saved).ok()).toBe(true);
  await expect(choice).toBeFocused();
  const axe = await new AxeBuilder({ page }).include('#watching').analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  await page.locator('#watching').screenshot({ path: info.outputPath('watching.png') });
  await page.reload();
  await expect(page.locator('#watching-XDDD option:checked')).toHaveText('Own company');
  await page.locator('#watching summary').click();
  await page.locator('#watching-XDDD').selectOption('By itself: only watching');
  await page.click('[data-rm="XDDD"]');
  await expect(page.locator('#own')).toContainText('Watchlist saved.');
  await page.reload();
  await expect(page.locator('#a-XDDD')).toHaveCount(0);
  await page.getByRole('button', { name: 'Check for splits (2 requests)' }).click();
  await expect(page.locator('#own')).toContainText('nothing new');
  await expect(page.getByRole('button', { name: 'Prices are up to date' })).toBeDisabled();
  expect(bad).toEqual([]);
});

test('automatic loading: switch, new prices without a reload, and a program that has stopped', async ({ page }) => {
  await page.clock.install();
  await page.route(/tradingview/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.goto('/');
  const auto = page.locator('[data-auto]');
  await expect(auto).toContainText('Automatic loading is on.');
  await auto.getByRole('button', { name: 'Switch automatic loading off' }).click();
  await expect(auto).toContainText('Automatic loading has stopped. It is switched off.');
  await expect(auto).toContainText('Last successful day:');
  await auto.getByRole('button', { name: 'Switch automatic loading on' }).click();
  await expect(auto).toContainText('Automatic loading is on.');

  // The program loads something while the page is open
  const answer = await (await page.request.get('/api/page')).json();
  answer.data.BRIEF.a[0] = 'A new closing value';
  answer.status.auto.old = 'Old prices: invented.';
  await page.route('**/api/page', (r) => r.fulfill({ json: answer }));
  // A half-filled form is not emptied by the automatic refresh
  await page.evaluate(() => (location.hash = 'portfolio'));
  const shares = page.locator('form[data-new="buy"] input[name="n"]');
  await shares.fill('5');
  await shares.blur();
  await page.clock.fastForward(61_000);
  await expect(page.locator('#stale')).toHaveText('Old prices: invented.');
  await expect(shares).toHaveValue('5');
  await shares.fill('');
  await shares.blur();
  await page.evaluate(() => (location.hash = 'overview'));
  await page.clock.fastForward(61_000);
  await expect(page.locator('main h1')).toHaveText('A new closing value');
  await expect(page.locator('#stale')).toHaveText('Old prices: invented.');
  await page.goto('/#summary');
  await expect(page.locator('#stale')).toBeVisible();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(page.locator('#stale')).toBeInViewport();

  await page.unroute('**/api/page');
  await page.route('**/api/page', (r) => r.abort());
  await page.clock.fastForward(61_000);
  await page.clock.fastForward(61_000);
  await expect(page.locator('#stale')).toContainText('EGX Desk is not running');
  await page.unroute('**/api/page');
  await page.clock.fastForward(61_000);
  await expect(page.locator('#stale')).toHaveCount(0);
});
