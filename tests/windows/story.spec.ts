import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { KEY } from './provider.mjs';
import { sentFile } from './sent.ts';

const WINDOWS = process.platform === 'win32';
const PORT = '4197';
const HOME = `http://localhost:${PORT}/`;
let running: ChildProcess | undefined;

const environment = (data: string, log: string) => ({
  ...{ SystemRoot: process.env.SystemRoot, PATH: WINDOWS ? `${process.env.SystemRoot}\\System32` : process.env.PATH },
  ...{ LOCALAPPDATA: data, APPDATA: join(data, 'Roaming'), EGX_DESK_PORT: PORT, EGX_TEST_LOG: log },
  EGX_TEST_NEWER: 'windows-99.0.0',
  NODE_OPTIONS: `--import=${pathToFileURL(join(import.meta.dirname, 'provider.mjs'))}`,
});
/** Starts the program like a double-click, on a computer that has no Node.js of its own */
function start(folder: string, data: string, log: string) {
  const env = environment(data, log);
  const child = WINDOWS
    ? spawn('cmd.exe', ['/d', '/s', '/c', `""${join(folder, 'EGX Desk.cmd')}" --no-open"`], {
        ...{ env, windowsVerbatimArguments: true, stdio: ['ignore', 'pipe', 'pipe'] },
      })
    : spawn(process.execPath, [join(folder, 'program', 'local', 'windows.ts'), '--no-open'], {
        ...{ env, stdio: ['ignore', 'pipe', 'pipe'] },
      });
  const out = { text: '' };
  child.stdout!.on('data', (x) => (out.text += x));
  child.stderr!.on('data', (x) => (out.text += x));
  running = child;
  return out;
}
async function stop() {
  const child = running;
  running = undefined;
  if (!child || child.exitCode !== null) return;
  const end = new Promise((r) => child.once('exit', r));
  if (WINDOWS) execFileSync('taskkill', ['/T', '/F', '/PID', String(child.pid)]);
  else child.kill();
  await end;
}
test.afterEach(stop);

const lines = (log: string) =>
  readFileSync(log, 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l) as [string, string]);
const opened = async (page: Page, out: { text: string }) => {
  const code = async () => {
    // Without this the reason would be hidden
    if (running?.exitCode != null) throw new Error('EGX Desk has stopped: ' + out.text);
    return (await page.request.get(HOME).catch(() => undefined))?.status();
  };
  await expect.poll(code, { timeout: 30_000 }).toBe(200);
  await page.goto(HOME);
};

test('first start, key, companies, prices, and an update that keeps everything', async ({ page }, info) => {
  const place = mkdtempSync(join(tmpdir(), 'egx-'));
  // Folder names as they can be on a real computer
  const folder = join(place, 'Meine Dateien مجلد', 'EGX Desk');
  const data = join(place, 'Müller أحمد');
  const log = join(place, 'log.txt');
  writeFileSync(log, '');
  let from = process.env.EGX_PACKAGE;
  if (!from) {
    execFileSync(process.execPath, ['scripts/windows-package.mjs', 'stage', place]);
    from = join(place, 'EGX Desk');
  }
  cpSync(from, folder, { recursive: true });
  const { version } = JSON.parse(readFileSync(join(folder, 'program', 'package.json'), 'utf8'));

  const bad: string[] = [];
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  page.on('pageerror', (e) => bad.push(String(e)));
  await page.route(/tradingview/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  const answers: string[] = [];
  page.on('response', async (r) => {
    if (r.url().includes('/api/')) answers.push(await r.text().catch(() => ''));
  });

  // Nothing is there: no key, no companies, no figures of anybody
  const out = start(folder, data, log);
  await opened(page, out);
  await expect(page.locator('main h1')).toHaveText('Welcome to EGX Desk');
  await expect(page.locator('#pack')).toContainText(`Version ${version}`);
  await expect(page.locator('#pack-about')).toContainText(join(data, 'EGX Desk'));
  await expect(page.getByLabel('Company to add')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Load prices' })).toBeDisabled();
  await expect(page.locator('nav')).not.toContainText('Hidden gems');
  await expect(page.locator('nav')).not.toContainText('iPhone');
  expect(lines(log).filter(([u]) => u.includes('eodhd.com'))).toEqual([]);

  // A wrong key is refused and not stored
  const key = page.getByLabel('Your EODHD key');
  await expect(key).toHaveAttribute('type', 'password');
  await key.fill('another.key.999');
  await key.press('Enter');
  await expect(page.locator('#pack-note')).toContainText('EODHD does not accept this key, so it was not stored.');
  const file = join(data, 'EGX Desk', 'key.env');
  expect(existsSync(file)).toBe(false);
  await key.fill(` ${KEY} `);
  await key.press('Enter');
  await expect(page.locator('#pack-note')).toContainText('Your key works and is stored on this computer.');
  await expect(key).toHaveValue('');
  expect(readFileSync(file, 'utf8')).toContain(KEY);

  // Companies by name, from the list of the exchange
  await expect(page.locator('#pack-names option')).toHaveCount(4);
  for (const x of ['XAAA Amber Mills', 'xbbb']) {
    await page.getByLabel('Company to add').fill(x);
    await page.getByRole('button', { name: 'Add company' }).click();
    await expect(page.locator('#pack-note')).toContainText('added.');
  }
  await expect(page.locator('#pack-companies li')).toHaveText([/Amber Mills \(XAAA\)/, /Blue Quay \(XBBB\)/]);
  await page.getByRole('button', { name: 'Load prices' }).click();
  await expect(page.locator('#pack-note')).toContainText('New prices for');
  await expect(page.locator('#pack-load')).toContainText('Your prices are up to date.');
  await expect(page.locator('#pack')).toContainText('New: 99.0.0');
  for (const width of [360, 768, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.filter((v) => /serious|critical/.test(v.impact ?? '')).map((v) => v.id)).toEqual([]);
    await page.screenshot({ path: info.outputPath(`start-${width}.png`), fullPage: true });
  }

  // The other pages say nothing about a Mac or about files this person does not have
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
  ]) {
    await page.goto(`${HOME}#${tab}`);
    await expect(page.locator('main h1')).toBeVisible();
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
    expect(await page.locator('body').innerText(), tab).not.toMatch(/\bMac\b|iPhone|\.env|private\/|Hidden gems/);
    await page.screenshot({ path: info.outputPath(`${tab}.png`), fullPage: true });
  }

  // The key goes to EODHD only. It is in no answer to the page, no other address, no text of the small window.
  expect(
    lines(log)
      .filter(([u, body]) => (u + body).includes(KEY))
      .map(([u]) => new URL(u).origin),
  ).toEqual(expect.arrayContaining(['https://eodhd.com']));
  for (const [u, body] of lines(log)) if (!u.startsWith('https://eodhd.com/')) expect(u + body).not.toContain(KEY);
  expect(answers.join()).toContain('Amber Mills');
  expect(answers.join()).not.toContain(KEY);
  expect(out.text).not.toContain(KEY);
  expect(out.text).toContain(`EGX Desk ${version}`);

  // A file with company figures: a changed one is refused, the right one counts at once
  const text = sentFile();
  const send = async (content: string) => {
    await page.goto(`${HOME}#figures`);
    const buffer = Buffer.from(content);
    await page
      .getByLabel('File with company figures', { exact: true })
      .setInputFiles({ name: 'EGX-Desk-figures.json', mimeType: 'application/json', buffer });
    await page.getByRole('button', { name: 'Use these figures' }).click();
  };
  const said = page.locator('[data-answer-at=file]');
  await send(text.replace('"5,000"', '"9,000"'));
  await expect(said).toContainText('This file is damaged or was changed.');
  await expect(said).toContainText('Nothing was changed.');
  await expect(page.locator('#k-XAAA')).toHaveCount(0);
  await send(text);
  await expect(said).toContainText('Figures added: XAAA.');
  const card = page.locator('#k-XAAA');
  await expect(card).toContainText('Checked by the sender, not by you.');
  await page.goto(`${HOME}#s-XAAA`);
  await expect(page.locator('#a-XAAA [data-sender]')).toContainText('checked by the sender, not by you');
  await expect(page.locator('#a-XAAA')).toContainText('You have not entered a growth rate for this company yet.');
  // An own growth rate gives a model value
  await page.goto(`${HOME}#figures`);
  await card.getByLabel('Growth, % a year').fill('6');
  await card.getByLabel('Why this rate?').fill('My invented reason');
  await card.getByRole('button', { name: 'Save my growth rate' }).click();
  await expect(card).toContainText('Your growth rate is saved.');
  await card.getByText(/^All 9 figures/).click();
  for (const width of [360, 768, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.filter((v) => /serious|critical/.test(v.impact ?? '')).map((v) => v.id)).toEqual([]);
    await page.screenshot({ path: info.outputPath(`company-figures-${width}.png`), fullPage: true });
  }
  await page.goto(`${HOME}#s-XAAA`);
  await expect(page.locator('#a-XAAA [data-values]')).toContainText('Growth rate entered by you');
  await expect(page.locator('#a-XAAA [data-values]')).toContainText('My invented reason');
  for (const tab of ['s-XAAA', 'figures', 'summary', 'groups', 'news', 'planner', 'ideas']) {
    await page.goto(`${HOME}#${tab}`);
    await expect(page.locator('main h1, main h2').first()).toBeVisible();
    const words = await page.locator('body').innerText();
    expect(words, tab).not.toMatch(/\bMac\b|iPhone|\.env|private\/|Hidden gems|Check figures/);
    await page.screenshot({ path: info.outputPath(`with-figures-${tab}.png`), fullPage: true });
  }

  // The Handbook of this copy: every page has its “?”, and no topic is about somebody else's copy
  for (const href of await page.locator('#links a').evaluateAll((l) => l.map((a) => a.getAttribute('href')!))) {
    await page.goto(HOME + href);
    if (href !== '#handbook') await expect(page.locator('main h1 + .help'), href).toHaveCount(1);
  }
  await page.goto(`${HOME}#handbook`);
  await expect(page.locator('#topic h2')).toHaveText('Start and first page');
  await expect(page.locator('#topic video')).toBeVisible();
  await page.screenshot({ path: info.outputPath('handbook.png'), fullPage: true });
  await page.goto(`${HOME}#h-all`);
  const topics = await page.locator('.hb-start a').evaluateAll((l) => l.map((a) => a.getAttribute('href')!));
  expect(topics).toEqual(expect.arrayContaining(['#h-start', '#h-file']));
  for (const t of topics) {
    await page.goto(HOME + t);
    await expect(page.locator('#topic')).toHaveAttribute('data-topic', t.slice(3));
    const words = await page.locator('body').innerText();
    expect(words, t).not.toMatch(
      /\bMac\b|iPhone|\.env|private\/|Hidden gems|Check figures|Share figures|Test signals|not proven/,
    );
  }

  // A backup without the key, and what is in it
  await page.addInitScript(() => delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker);
  await page.goto(`${HOME}#backup`);
  await page.reload();
  const make = page.locator('[data-backup-form=make]');
  await make.locator('[name=password]').fill('an invented password');
  await make.locator('[name=again]').fill('an invented password');
  const saving = page.waitForEvent('download');
  await make.getByRole('button').click();
  const backup = await (await saving).path();
  await expect(make.getByRole('status')).toContainText('Backup made:');
  expect(readFileSync(backup).includes(KEY)).toBe(false);
  const look = page.locator('[data-backup-form=look]');
  await look.locator('[name=file]').setInputFiles(backup);
  await look.locator('[name=password]').fill('an invented password');
  await look.getByRole('button', { name: 'Show what is in it' }).click();
  await expect(page.locator('#restore-result')).toContainText('the backup is fine');
  await page.screenshot({ path: info.outputPath('backup.png'), fullPage: true });

  // Start at sign-in: Windows opens every file in this folder. Here the test does it.
  if (WINDOWS) {
    const startup = join(data, 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
    expect(existsSync(startup)).toBe(false);
    await page.locator('[data-login=on]').click();
    await expect(page.locator('#login')).toContainText('Switched on.');
    expect(readdirSync(startup)).toEqual(['EGX Desk.cmd']);
    await stop();
    await expect.poll(() => page.request.get(HOME).catch(() => 'stopped')).toBe('stopped');
    const env = { ...environment(data, log), ComSpec: process.env.ComSpec };
    spawn('cmd.exe', ['/d', '/s', '/c', `""${join(startup, 'EGX Desk.cmd')}""`], {
      ...{ env, windowsVerbatimArguments: true, stdio: 'ignore' },
    });
    await expect
      .poll(async () => (await page.request.get(HOME).catch(() => undefined))?.status(), { timeout: 40_000 })
      .toBe(200);
    const find = `(Get-NetTCPConnection -LocalPort ${PORT} -State Listen).OwningProcess`;
    const shell = `${process.env.SystemRoot}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`;
    const id = String(execFileSync(shell, ['-NoProfile', '-Command', find])).trim();
    execFileSync('taskkill', ['/T', '/F', '/PID', id]);
    await opened(page, start(folder, data, log));
    await page.goto(`${HOME}#backup`);
    await page.locator('[data-login=off]').click();
    await expect(page.locator('#login')).toContainText('Switched off.');
    expect(readdirSync(startup)).toEqual([]);
  }

  // Nothing is written into the program folder
  const names = (d: string) => readdirSync(d, { recursive: true }).map(String).sort();
  expect(names(folder)).toEqual(names(from));

  // An update: another program folder, the same data
  await stop();
  const next = join(place, 'EGX Desk new', 'EGX Desk');
  cpSync(from, next, { recursive: true });
  writeFileSync(join(next, 'program', 'package.json'), '{"private":true,"type":"module","version":"98.7.6"}');
  await opened(page, start(next, data, log));
  await expect(page.locator('#pack')).toContainText('Version 98.7.6');
  await page.goto(`${HOME}#watchlist`);
  await expect(page.locator('#a-XAAA')).toBeVisible();
  await expect(page.locator('#a-XAAA')).toContainText('My invented reason');
  await page.goto(`${HOME}#welcome`);
  await expect(page.locator('#pack-key')).toContainText('A key is stored.');

  // The key can be removed
  await page.getByRole('button', { name: 'Remove my key from this computer' }).click();
  await expect(page.locator('#pack-note')).toContainText('Your key is removed from this computer.');
  expect(existsSync(file)).toBe(false);
  expect(bad).toEqual([]);
});

test('opened inside the ZIP without unpacking, the start file explains what to do', () => {
  test.skip(!WINDOWS, 'only on Windows');
  const place = mkdtempSync(join(tmpdir(), 'egx-'));
  cpSync('windows/EGX Desk.cmd', join(place, 'EGX Desk.cmd'));
  let text = '';
  try {
    execFileSync('cmd.exe', ['/d', '/s', '/c', `""${join(place, 'EGX Desk.cmd')}""`], {
      ...{ windowsVerbatimArguments: true, stdio: ['ignore', 'pipe', 'pipe'] },
    });
  } catch (e) {
    text = String((e as { stdout: Buffer }).stdout);
  }
  expect(text).toContain('Please unpack the whole ZIP file first');
});
