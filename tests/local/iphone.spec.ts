import AxeBuilder from '@axe-core/playwright';
import { chromium, expect, test, type Page } from '@playwright/test';

const MAC = 'http://localhost:4192';
const PHONE = 'https://my-mac.local:4194';
const PASSWORD = 'four invented words here';
test.use({ baseURL: MAC });

const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).analyze()).violations
    .filter((v) => /serious|critical/.test(v.impact ?? ''))
    .map((v) => v.id + v.nodes[0]!.target);

test('iPhone at home: switch on, sign in, look, and switch off', async ({ page }, info) => {
  const bad: string[] = [];
  const watch = (p: Page) => {
    p.on('pageerror', (e) => bad.push(String(e)));
    p.on('console', (m) => m.type() === 'error' && !/401/.test(m.text()) && bad.push(m.text()));
  };
  watch(page);
  await page.route(/tradingview/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));

  // Off by default
  await page.goto('/#iphone');
  await expect(page.locator('#iphone h2')).toHaveText('Switched off');
  await expect(page.locator('#iphone-on')).toHaveCount(0);
  await page.getByLabel('Password, at least 12 characters').fill(PASSWORD);
  await page.getByRole('button', { name: 'Switch on' }).click();
  await expect(page.locator('#iphone h2')).toHaveText('Switched on');
  await expect(page.locator('[data-address]')).toHaveText(PHONE + '/');
  await page.goto('/#watchlist');
  await expect(page.locator('#iphone-on')).toContainText('iPhone at home is switched on. Last access: none yet.');
  const file = await page.request.get('/api/EGX-Desk.cer');
  expect(file.headers()['content-type']).toBe('application/x-x509-ca-cert');

  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP my-mac.local 127.0.0.1'] });
  // The certificate itself is tested in tests/unit/iphone.test.ts
  const context = await browser.newContext({
    ...{ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  });
  const phone = await context.newPage();
  watch(phone);
  await phone.route(/tradingview/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await phone.goto(PHONE);
  await expect(phone.locator('h1')).toHaveText('EGX Desk');
  expect(await serious(phone)).toEqual([]);
  await phone.screenshot({ path: info.outputPath('sign-in.png') });
  await phone.getByLabel('Password').fill('not the password');
  await phone.getByRole('button', { name: 'Sign in' }).click();
  await expect(phone.getByRole('alert')).toHaveText('That is not the right password.');
  await phone.getByLabel('Password').fill(PASSWORD);
  await phone.getByRole('button', { name: 'Sign in' }).click();
  await expect(phone.locator('.demo')).toHaveText('Private: from my Mac, only for looking');

  // Own gold and silver are only on the Mac: neither the entries nor the part of the page reach the iPhone
  const sent = await phone.evaluate(async () => (await fetch('/api/page')).text());
  expect(sent).toContain('12500');
  expect(sent).not.toMatch(/metals|dealer|2345\.67|cpiEuro|3456\.78|"g24"|"reserve"|98765|4321\.5|diary|NEVER-ON/i);
  expect(sent).not.toContain('"OWN"');
  await page.goto('/#overview');
  await expect(page.locator('#gold-box')).toContainText('77.75 g');
  await phone.goto(PHONE + '/#overview');
  await expect(phone.locator('main h1')).toBeVisible();
  await expect(phone.locator('#gold-box')).toHaveCount(0);
  // The same for the cash reserve and the own figures on "Economic cycle"
  await page.goto('/#cycle');
  await expect(page.locator('#own-cash')).toHaveValue('98765.4');
  await phone.goto(PHONE + '/#cycle');
  await expect(phone.locator('#cycle-check')).toBeVisible();
  await expect(phone.locator('#cycle-own, [data-own]')).toHaveCount(0);
  // And for the investment diary
  await page.goto('/#diary');
  await expect(page.locator('#d-XAAA')).toContainText('NEVER-ON-THE-IPHONE');
  await expect(phone.locator('#links a', { hasText: 'Investment diary' })).toHaveCount(0);
  // And for the test signals
  await expect(page.locator('#links a', { hasText: 'Test signals' })).toHaveCount(1);
  await expect(phone.locator('#links a', { hasText: 'Test signals' })).toHaveCount(0);
  expect(sent).not.toMatch(/"signals"|not proven/);
  await page.goto('/#portfolio');
  await expect(page.locator('#piece-0')).toContainText('77.75 g');
  await phone.goto(PHONE + '/#h-all');
  await expect(phone.locator('main h1')).toBeVisible();
  expect(await phone.locator('main').innerText()).not.toMatch(/My gold and silver|Test signals/);

  const posts: string[] = [];
  phone.on('request', (r) => r.method() !== 'GET' && posts.push(r.url()));
  await expect(phone.locator('#links a', { hasText: 'iPhone at home' })).toHaveCount(0);
  for (const tab of [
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
    'figures',
    'gems',
  ])
    for (const width of [360, 390]) {
      await phone.setViewportSize({ width, height: 844 });
      await phone.goto(`${PHONE}/#${tab}`);
      await expect(phone.locator('main h1')).toBeVisible();
      if (await phone.getByRole('button', { name: 'Full article', exact: true }).isVisible())
        await phone.getByRole('button', { name: 'Full article', exact: true }).click();
      if (tab === 'news') await phone.getByRole('button', { name: 'All headlines', exact: true }).click();
      await phone.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
      expect(await wide(phone), tab).toBeLessThanOrEqual(0);
      const left = await phone.evaluate(() => ({
        buttons: [...document.querySelectorAll<HTMLElement>('#view button')]
          .filter(
            (b) =>
              b.offsetParent &&
              !b.dataset.read &&
              !b.dataset.f &&
              !('today' in b.dataset) &&
              !b.dataset.phase &&
              !b.dataset.event,
          )
          .map((b) => b.textContent),
        fields: [...document.querySelectorAll<HTMLInputElement>('#view :is(input, select)')].filter((x) => !x.disabled)
          .length,
        small: [...document.querySelectorAll('#view *')].filter(
          (x) =>
            !x.closest('svg') &&
            [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) &&
            parseFloat(getComputedStyle(x).fontSize) < 14,
        ).length,
      }));
      expect(left, tab).toEqual({ buttons: [], fields: 0, small: 0 });
      if (tab === 'markets') {
        await expect(phone.locator('[data-gram]').first()).toContainText('Euros per gram');
        expect(await serious(phone)).toEqual([]);
        await phone.screenshot({ path: info.outputPath(`phone-markets-${width}.png`), fullPage: true });
      }
      if (tab === 'cycle') {
        await phone.getByRole('button', { name: 'Upswing' }).click();
        await expect(phone.locator('#cycle-check h2')).toHaveText('What to check: upswing');
        await expect(phone.locator('#view')).not.toContainText('please confirm', { useInnerText: true });
        await expect(phone.locator('#cycle-enter')).toBeHidden();
      }
      if (tab === 'whatif') {
        await phone.getByRole('button', { name: 'Oil jumps' }).click();
        await expect(phone.locator('#whatif-event h2').first()).toHaveText('Oil jumps');
        await expect(phone.locator('#whatif-enter, #whatif-fresh')).toHaveCount(0);
      }
      if (tab === 'portfolio') expect(await phone.locator('main').innerText()).not.toMatch(/gold|silver|Austria|€/i);
      if (['watchlist', 'portfolio'].includes(tab)) {
        // The tables of these two pages need no scrolling sideways
        const over = await phone.evaluate(
          () => [...document.querySelectorAll('#view .scroll')].filter((x) => x.scrollWidth > x.clientWidth + 1).length,
        );
        expect(over, `${tab} at ${width}`).toBe(0);
        expect(await serious(phone)).toEqual([]);
        await phone.screenshot({ path: info.outputPath(`phone-${tab}-${width}.png`), fullPage: true });
      }
    }
  // The Handbook: search and words work, and it has only the topics of the iPhone
  await phone.goto(`${PHONE}/#watchlist`);
  await phone.locator('main h1 + .help').click();
  await expect(phone.locator('#topic')).toHaveAttribute('data-topic', 'stock');
  await phone.getByLabel('Search the Handbook').fill('dividend');
  await expect(phone.locator('#found')).toContainText('Money that a company pays');
  await phone.locator('#topic [data-word]').first().click();
  await expect(phone.locator('.meaning')).toBeVisible();
  expect(await wide(phone)).toBeLessThanOrEqual(0);
  expect(await serious(phone)).toEqual([]);
  await phone.screenshot({ path: info.outputPath('phone-handbook.png'), fullPage: true });
  await phone.click('[data-back]');
  await expect(phone.locator('main h1')).toHaveText('Watchlist');
  await expect(phone.locator('#links')).not.toContainText('Backup');
  // A video in parts, as Safari on an iPhone asks for it
  await phone.goto(`${PHONE}/#h-planner`);
  const video = phone.locator('#topic video');
  const play = phone.getByRole('button', { name: 'Play the video' });
  const part = await play.evaluate(async (b) => {
    const r = await fetch(b.dataset.film!, { headers: { range: 'bytes=0-1' } });
    return [r.status, r.headers.get('content-type'), (await r.arrayBuffer()).byteLength];
  });
  expect(part).toEqual([206, 'video/webm', 2]);
  await play.click();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.3);
  await phone.goto(`${PHONE}/#handbook`);
  await expect(phone.locator('#topic')).toHaveAttribute('data-topic', 'first');
  await expect(phone.locator('.hb-list')).toBeHidden();
  await phone.screenshot({ path: info.outputPath('phone-first-topic.png') });
  await phone.getByRole('link', { name: 'All topics' }).click();
  await expect(phone.locator('.hb-start')).not.toContainText('iPhone at home');
  await phone.goto(`${PHONE}/#portfolio`);
  await expect(phone.locator('[data-gain=XAAA] td').nth(2)).toHaveAttribute('data-label', 'Paid');
  expect(posts).toEqual([]); // looking sends nothing

  // The Mac shows the access. A new password signs the iPhone out at once.
  await page.goto('/#iphone');
  await page.reload();
  await expect(page.locator('#iphone-on')).toContainText('Last access: ');
  await expect(page.locator('#iphone-on')).not.toContainText('none yet');
  await expect(page.locator('#iphone')).toContainText('Signed in: 1 device.');
  await expect(page.locator('#iphone')).toContainText('Wrong passwords so far: 1');
  for (const width of [360, 768, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
    expect(await wide(page)).toBeLessThanOrEqual(0);
    expect(await serious(page)).toEqual([]);
    await page.screenshot({ path: info.outputPath(`mac-${width}.png`), fullPage: true });
  }
  await page.getByLabel('New password, at least 12 characters').fill('another invented password');
  await page.getByRole('button', { name: 'Save the new password' }).click();
  await expect(page.locator('#iphone-message')).toContainText('The iPhone is signed out');
  await phone.reload();
  await expect(phone.getByLabel('Password')).toBeVisible();
  await phone.getByLabel('Password').fill('another invented password');
  await phone.getByRole('button', { name: 'Sign in' }).click();
  await phone.getByRole('button', { name: 'Sign out' }).click();
  await expect(phone.getByLabel('Password')).toBeVisible();

  await page.getByRole('button', { name: 'Switch off', exact: true }).click();
  await expect(page.locator('#iphone h2')).toHaveText('Switched off');
  await expect(page.locator('#iphone-on')).toHaveCount(0);
  await expect(phone.goto(PHONE)).rejects.toThrow();
  await browser.close();
  expect(bad).toEqual([]);
});
