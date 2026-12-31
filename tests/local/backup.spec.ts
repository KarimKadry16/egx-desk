import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// The key of the file is slow to calculate on purpose
const slow = expect.configure({ timeout: 20_000 });
const [OLD, NEW] = ['http://localhost:4202', 'http://localhost:4203'];
const PASSWORD = 'an invented password';

const make = async (page: Page, password = PASSWORD, again = password) => {
  const form = page.locator('[data-backup-form=make]');
  await form.locator('[name=password]').fill(password);
  await form.locator('[name=again]').fill(again);
  await form.getByRole('button', { name: 'Make the backup' }).click();
};
const look = async (page: Page, file: Buffer, password = PASSWORD) => {
  const form = page.locator('[data-backup-form=look]');
  await form.locator('[name=file]').setInputFiles({ name: 'a.egxbackup', mimeType: '', buffer: file });
  await form.locator('[name=password]').fill(password);
  await form.getByRole('button', { name: 'Show what is in it' }).click();
};
const watch = (page: Page) => {
  const bad: string[] = [];
  page.on('pageerror', (e) => bad.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  return bad;
};

test('a backup is made, and put back on an empty computer and on the same one', async ({ page, browser }, info) => {
  const bad = watch(page);
  await page.route(/tradingview/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  // A browser that cannot ask for the place, like Safari
  await page.addInitScript(() => delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker);
  await page.goto(OLD + '/');
  await expect(page.locator('#backup-due')).toContainText(
    'You have no backup of your data yet. If this computer breaks, everything you entered is lost.',
  );
  await page.locator('#backup-due a').click();
  await expect(page.locator('main h1')).toHaveText('Backup and start');

  const said = page.locator('[data-backup-form=make] [role=status]');
  await make(page, PASSWORD, PASSWORD + 'x');
  await slow(said).toHaveText('The two passwords are not the same.');
  const saving = page.waitForEvent('download');
  await make(page);
  const download = await saving;
  expect(download.suggestedFilename()).toMatch(/^EGX-Desk-backup-\d{4}-\d\d-\d\d\.egxbackup$/);
  await slow(said).toContainText('Backup made:');
  await expect(page.locator('#backup [data-last]')).toContainText('The last backup is from');
  const file = readFileSync(await download.path());
  expect(file.includes('XAAA')).toBe(false);

  // The empty computer: a wrong password and a wrong file change nothing
  const other = await (await browser.newContext()).newPage();
  const bad2 = watch(other);
  await other.route(/tradingview/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await other.goto(NEW + '/');
  await expect(other.locator('main h1')).toBeVisible();
  await expect(other.locator('#backup-due')).toHaveCount(0);
  await other.goto(NEW + '/#backup');
  const result = other.locator('#restore-result');
  await look(other, file, 'another password 1');
  await slow(result).toContainText('The password is wrong, or the file is damaged. Nothing was changed.');
  await look(other, Buffer.from('a holiday picture'));
  await slow(result).toContainText('This is not a backup file of EGX Desk');
  await look(other, file);
  await expect(result.locator('.facts div')).toHaveText([
    'Companies on the watchlist2',
    'Purchases1',
    'Dividends1',
    'Sales0',
    /Newest prices27 Dec/,
  ]);
  await expect(other.locator('#links a[href="#s-XAAA"]')).toHaveCount(0);
  for (const width of [360, 768, 1300]) {
    await other.setViewportSize({ width, height: 900 });
    expect(await other.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const axe = await new AxeBuilder({ page: other }).analyze();
    expect(axe.violations.filter((v) => /serious|critical/.test(v.impact ?? '')).map((v) => v.id)).toEqual([]);
    await other.screenshot({ path: info.outputPath(`backup-${width}.png`), fullPage: true });
  }
  await other.getByRole('button', { name: 'Put this backup back' }).click();
  await slow(result).toContainText('The backup is back:');
  await other.goto(NEW + '/#portfolio');
  await expect(other.locator('[data-gain=XAAA]')).toContainText('4,000');

  // The same computer: a later purchase disappears again, and a page that was open before saves nothing old
  const before = await page.context().newPage();
  await before.goto(OLD + '/#portfolio');
  await expect(before.locator('[data-gain=XAAA]')).toContainText('4,000');
  await page.goto(OLD + '/#portfolio');
  const form = page.locator('form[data-new=buy]');
  await form.getByLabel('Shares').fill('7');
  await form.getByLabel('Price paid for a share, EGP').fill('10');
  await form.getByRole('button', { name: 'Add purchase' }).click();
  await expect(page.locator('[data-gain=XAAA]')).toContainText('4,070');
  await page.goto(OLD + '/#backup');
  await look(page, file);
  await page.getByRole('button', { name: 'Put this backup back' }).click();
  await slow(page.locator('#restore-result')).toContainText('The earlier files are in');
  const old = before.locator('form[data-new=buy]');
  await old.getByLabel('Shares').fill('9');
  await old.getByLabel('Price paid for a share, EGP').fill('10');
  await old.getByRole('button', { name: 'Add purchase' }).click();
  await expect(before.locator('#unsaved')).toBeVisible();
  await before.close();
  await page.goto(OLD + '/#portfolio');
  await expect(page.locator('[data-gain=XAAA] td').nth(2)).toHaveText('4,000');
  await page.goto(OLD + '/#backup');
  await look(page, file);
  await slow(page.locator('#restore-result')).toContainText('There is nothing to put back, and the backup is fine.');
  await other.context().close();
  expect([...bad, ...bad2]).toEqual([]);
});

test('Chrome: the place is asked for first, and the saved file is read again', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { saved?: Blob; mode: string; showSaveFilePicker: unknown };
    w.mode = 'good';
    w.showSaveFilePicker = async () => {
      if (w.mode === 'cancel') throw new DOMException('', 'AbortError');
      return {
        createWritable: async () => ({ write: async (x: Blob) => void (w.saved = x), close: async () => {} }),
        getFile: async () => (w.mode === 'broken' ? new Blob(['half']) : w.saved),
      };
    };
  });
  const mode = (m: string) => page.evaluate((x) => void ((window as unknown as { mode: string }).mode = x), m);
  await page.goto(NEW + '/#backup');
  const said = page.locator('[data-backup-form=make] [role=status]');
  await mode('cancel');
  await make(page);
  await slow(said).toHaveText('Not saved, because no place was chosen.');
  await mode('broken');
  await make(page);
  await slow(said).toContainText('The file was not written correctly.');
  await mode('good');
  await make(page);
  await slow(said).toContainText('It was read again after saving and is complete.');
});

test('start at sign-in is off, and can be switched on and off', async ({ page }) => {
  await page.goto(NEW + '/#backup');
  const box = page.locator('#login');
  await expect(box).toContainText('Switched off. You start EGX Desk yourself.');
  await box.getByRole('button', { name: 'Switch on' }).click();
  await expect(box).toContainText('Switched on. EGX Desk starts when you sign in');
  await expect(page.locator('#login-message')).toContainText('From the next sign-in on');
  await box.getByRole('button', { name: 'Switch off' }).click();
  await expect(box).toContainText('Switched off. You start EGX Desk yourself.');
});

test('other websites get and change nothing', async ({ request }) => {
  const type = 'application/x-egx-backup';
  for (const [path, headers] of [
    ['backup', { origin: 'https://example.com', 'content-type': 'application/json' }],
    ['login', { origin: 'https://example.com', 'content-type': 'application/json' }],
    ['restore', { origin: 'https://example.com', 'content-type': type }],
    ['restore', { origin: OLD, 'content-type': 'text/plain' }],
  ] as const)
    expect((await request.post(`${OLD}/api/${path}`, { headers, data: '{}' })).status(), path).toBe(403);
});
