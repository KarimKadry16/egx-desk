import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Only looks, so it can use the programs of other tests. Together they have every page that the Mac can have.
for (const port of [4196, 4199])
  test(`Handbook on the Mac, program ${port}`, async ({ page }, info) => {
    const home = `http://localhost:${port}/`;
    const bad: string[] = [];
    page.on('pageerror', (e) => bad.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
    await page.route(/tradingview/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
    await page.goto(home);
    await expect(page.locator('main h1')).toBeVisible();
    const menu = await page.locator('#links a').evaluateAll((l) => l.map((a) => a.getAttribute('href')!));
    expect(menu).toContain(port === 4196 ? '#gems' : '#share');
    for (const href of menu.filter((x) => x !== '#handbook')) {
      await page.goto(home + href);
      await page.locator('main h1 + .help').click();
      await expect(page.locator('#topic'), href).toBeVisible();
      await page.click('[data-back]');
      await expect(page.locator(`#links a[href="${href}"]`)).toHaveAttribute('aria-current', 'page');
    }
    // Parts of a page have their own topics
    await page.goto(home + '#overview');
    for (const t of ['prices', 'notices', 'cycle'])
      await expect(page.locator(`[data-help=${t}] + .help`)).toBeVisible();

    await page.goto(home + '#handbook');
    await expect(page.locator('#topic h2')).toHaveText('Start and first page');
    await expect(page.locator('#topic video')).toBeVisible();
    await expect(page.locator('.hb-list')).toContainText('Privacy and help');
    await page.goto(home + '#h-all');
    const topics = await page.locator('.hb-start a').evaluateAll((l) => l.map((a) => a.getAttribute('href')!));
    expect(topics.includes('#h-gems')).toBe(menu.includes('#gems'));
    expect(topics.includes('#h-share')).toBe(menu.includes('#share'));
    for (const width of [360, 1300]) {
      await page.setViewportSize({ width, height: 900 });
      for (const t of ['#handbook', '#h-all', ...topics]) {
        await page.goto(home + t);
        await expect(page.locator(t === '#h-all' ? '.hb-start' : '#topic')).toBeVisible();
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect(wide, `${t} at ${width}`).toBeLessThanOrEqual(0);
        expect(await page.locator('body').innerText(), t).not.toMatch(/Windows|\bZIP\b|undefined/);
      }
      const axe = await new AxeBuilder({ page }).analyze();
      expect(axe.violations.filter((v) => /serious|critical/.test(v.impact ?? '')).map((v) => v.id)).toEqual([]);
      await page.screenshot({ path: info.outputPath(`words-${width}.png`), fullPage: true });
    }

    // A purchase that is only half typed is still there after a look into the Handbook
    await page.goto(home + '#portfolio');
    const form = page.locator('form[data-new=buy]');
    await form.getByLabel('Shares').fill('12');
    await form.getByLabel('Price paid for a share, EGP').fill('3.5');
    await page.locator('main h1 + .help').click();
    await expect(page.locator('#topic')).toHaveAttribute('data-topic', 'portfolio');
    await page.click('[data-back]');
    await expect(form.getByLabel('Shares')).toHaveValue('12');
    await expect(form.getByLabel('Price paid for a share, EGP')).toHaveValue('3.5');
    expect(bad).toEqual([]);
  });
