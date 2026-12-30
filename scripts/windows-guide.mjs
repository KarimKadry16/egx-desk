// Makes the guide for Windows as a PDF. The pictures come from the staged program with an invented exchange.
//   node scripts/windows-guide.mjs DIR   DIR: made before by "windows-package.mjs stage DIR"
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { sentFile } from '../tests/windows/sent.ts';

const dir = resolve(process.argv[2]);
const program = join(dir, 'EGX Desk', 'program');
const { version } = JSON.parse(readFileSync(join(program, 'package.json'), 'utf8'));
const PORT = 4198;
const place = mkdtempSync(join(tmpdir(), 'egx-guide-'));
const server = spawn(process.execPath, [join(program, 'local', 'windows.ts'), '--no-open'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    ...{ LOCALAPPDATA: place, EGX_DESK_PORT: String(PORT), EGX_TEST_LOG: join(place, 'log.txt') },
    NODE_OPTIONS: `--import=${pathToFileURL(resolve('tests/windows/provider.mjs'))}`,
  },
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: 2 });
  await page.route(/tradingview/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  const home = `http://localhost:${PORT}/`;
  for (let i = 0; ; i++) {
    const ok = await fetch(home).then(
      (r) => r.ok,
      () => false,
    );
    if (ok) break;
    if (i > 60 || server.exitCode !== null) throw new Error('EGX Desk did not start');
    await new Promise((r) => setTimeout(r, 500));
  }
  const shots = {};
  /** From the top of the page down to the end of one part */
  const shot = async (name, until, more = 14) => {
    await page.evaluate(() => scrollTo(0, 0));
    const box = await page.locator(until).boundingBox();
    const clip = { x: 0, y: 0, width: 1000, height: Math.ceil(box.y + box.height + more) };
    shots[name] = `data:image/png;base64,${(await page.screenshot({ clip, fullPage: true })).toString('base64')}`;
  };
  await page.goto(home);
  await page.locator('#pack-key').waitFor();
  await shot('key', '#pack-companies');
  await page.getByLabel('Your EODHD key').fill('invented.key.123');
  await page.getByRole('button', { name: 'Save the key' }).click();
  for (const name of ['XAAA Amber Mills', 'XBBB Blue Quay']) {
    await page.getByLabel('Company to add').and(page.locator(':enabled')).fill(name);
    await page.getByRole('button', { name: 'Add company' }).click();
    await page.locator('#pack-note', { hasText: name.slice(0, 4) }).waitFor();
  }
  await shot('companies', '#pack-load');
  await page.getByRole('button', { name: 'Load prices' }).click();
  await page.locator('#pack-note', { hasText: 'New prices' }).waitFor();
  await page.goto(home + '#overview');
  await page.reload();
  await page.locator('#own').waitFor();
  await shot('overview', '#own');
  await page.goto(home + '#figures');
  await page.reload();
  await page.locator('#open-file').waitFor();
  await page
    .getByLabel('File with company figures', { exact: true })
    .setInputFiles({ name: 'EGX-Desk-figures.json', mimeType: 'application/json', buffer: Buffer.from(sentFile()) });
  await page.getByRole('button', { name: 'Use these figures' }).click();
  await page.locator('#k-XAAA').waitFor();
  await shot('figures', '#growth-XAAA');

  const text = readFileSync('windows/guide.html', 'utf8')
    .replaceAll('{{version}}', version)
    .replace(/shot:(\w+)/g, (_, name) => {
      if (!shots[name]) throw new Error('No picture: ' + name);
      return shots[name];
    });
  await page.setContent(text);
  await page.pdf({
    ...{ path: join(dir, 'Guide.pdf'), format: 'A4', printBackground: true, tagged: true, displayHeaderFooter: true },
    margin: { top: '18mm', bottom: '18mm', left: '18mm', right: '18mm' },
    headerTemplate: '<span></span>',
    footerTemplate:
      '<div style="width:100%;text-align:center;font:9px Arial;color:#555">EGX Desk on Windows, page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
  });
} finally {
  await browser.close();
  server.kill();
}
