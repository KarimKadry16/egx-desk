// The videos of the Handbook.
//   node recording/record.ts check [DIR]   plays all steps without recording, as in every pull request.
//                                          DIR gets one picture for each step, to look at.
//                                          A third word plays only the videos with this name.
//   node recording/record.ts               records what is missing or whose page has changed. Only at GitHub.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { extname, join } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import { LIMIT, mediaProblems } from '../scripts/media-rules.mjs';
import { FRIDAY, NOW, ownSite, PAPERS } from './own.ts';
import { papers } from './paper.ts';
import { SCENES, type Scene } from './scenes.ts';
import { HEIGHT, RATE, Stage, WIDTH } from './stage.ts';

const ROOT = join(import.meta.dirname, '..');
const MEDIA = join(ROOT, 'src', 'media');
const LIST = join(MEDIA, 'list.json');
const PORTS = { demo: 4205, own: 4206 };
const [mode, pictures, only] = process.argv.slice(2);
if (mode && mode !== 'check') throw new Error('Usage: record.ts [check [DIR]]');
const recording = !mode;
if (recording && process.env.GITHUB_ACTIONS !== 'true')
  throw new Error('Videos are recorded only at GitHub, from the public code.');
if (recording && ['private', '.env'].some((x) => existsSync(join(ROOT, x))))
  throw new Error('There are private files here. Nothing is recorded.');

type Entry = { look: string; seconds?: number; text?: string; files: Record<string, string> };
const list: Record<string, Entry> = existsSync(LIST) ? JSON.parse(readFileSync(LIST, 'utf8')) : {};
const sha256 = (x: string | Buffer) => createHash('sha256').update(x).digest('hex');

const TYPES: Record<string, string> = {
  ...{ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' },
  ...{ '.woff2': 'font/woff2', '.webp': 'image/webp', '.webm': 'video/webm' },
};
const demoSite = createServer((q, r) => {
  const path = join(ROOT, 'dist', (q.url ?? '/').split('?')[0]!.replace(/^\/$/, '/index.html'));
  if (!path.startsWith(join(ROOT, 'dist')) || !existsSync(path)) return void r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'text/plain' }).end(readFileSync(path));
}).listen(PORTS.demo, '127.0.0.1');

const STAGE = readFileSync(join(import.meta.dirname, 'stage.ts'), 'utf8');
/** Capital letters that are no company */
const WORDS = new Set(['EODHD', 'CAPMAS', 'HVPI', 'HICP']);
async function play(browser: Browser, x: Scene, keep?: (picture: Buffer) => void) {
  // Every pass starts with an empty copy: what an earlier one entered is gone
  const own = x.site === 'own' ? ownSite(PORTS.own, x.kind ?? 'full', drawn) : undefined;
  if (own) await once(own, 'listening');
  const page = await browser.newPage({
    ...{ viewport: x.wide ? { width: 1080, height: 810 } : { width: WIDTH, height: HEIGHT } },
    ...{ deviceScaleFactor: x.wide ? 1 : 1.5 },
    ...{ locale: 'en-GB', timezoneId: 'Africa/Cairo', reducedMotion: 'reduce' },
  });
  const wrong: string[] = [];
  page.on('pageerror', (e) => wrong.push(String(e)));
  // No internet: neither a real price nor a TradingView chart can appear
  const home = `http://localhost:${PORTS[x.site]}/`;
  await page.route(
    (url) => !url.href.startsWith(home) && url.protocol.startsWith('http'),
    (r) => (wrong.push('outside: ' + r.request().url()), r.abort()),
  );
  // The chart of TradingView stays an empty box
  await page.route(/^https:\/\/s3\.tradingview\.com\//, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  if (own)
    await page.route(home + 'api/page', async (r) => {
      const answer = await r.fetch();
      const text = PAPERS.reduce(
        (t, [real, invented]) => t.replaceAll(`"${real}"`, `"${invented}"`),
        await answer.text(),
      );
      await r.fulfill({ response: answer, body: x.change ? x.change(text) : text });
    });
  await page.clock.setFixedTime(x.kind === 'gems' ? FRIDAY : NOW);
  const s = new Stage(page, keep);
  await s.prepare(x.hide, x.keepBar);
  // After a link to a company the page jumps once more when its font is there. Scrolling before that would be undone.
  const open = page.goto.bind(page);
  page.goto = async (...to) => {
    const answer = await open(...to);
    await page.evaluate(async () => {
      await document.fonts.load('16px "Cairo Variable"');
      for (let i = 0; i < 3; i++) await new Promise((ok) => requestAnimationFrame(ok));
    });
    return answer;
  };
  await page.goto(`${home}#${x.hash}`);
  await page.locator('main h1').first().waitFor();
  // A picture shows only the page: no caption, no pointer
  if (x.text) await page.addStyleTag({ content: '#rec-say, #rec-point { display: none !important; }' });
  await page.evaluate(() => document.fonts.ready);
  await s.remember();
  const say = s.say;
  let n = 0;
  if (pictures)
    s.say = async (text, seconds) => {
      if (n++)
        await page.screenshot({ path: join(pictures, `${x.copy}-${x.id}-${String(n - 1).padStart(2, '0')}.png`) });
      await say.call(s, text, seconds);
    };
  await x.play(s, page);
  if (pictures) await page.screenshot({ path: join(pictures, `${x.copy}-${x.id}-${String(n).padStart(2, '0')}.png`) });
  await s.remember();
  for (const [t] of s.texts.join('\n').matchAll(/\b[A-Z]{4,5}\b/g))
    if (!/^X[A-Z]{3}$/.test(t) && !WORDS.has(t)) wrong.push(`not an invented company: ${t}`);
  const seconds = Math.round(s.frames / RATE);
  if (!x.text && (seconds < 15 || seconds > 50)) wrong.push(`${seconds} seconds, planned are 20 to 45`);
  if (wrong.length) throw new Error(`${x.copy}/${x.id}: ${[...new Set(wrong)].join('; ')}`);
  // A changed scene, or another pointer or caption bar, is recorded again too
  const look = sha256([...s.looks, x.play.toString(), x.text ?? '', STAGE, still.toString()].join('\n---\n')).slice(
    0,
    16,
  );
  const end = async () => {
    await page.close();
    own?.closeAllConnections();
    if (own) await new Promise((ok) => own.close(ok));
  };
  return { look, seconds, page, end };
}

/** The free program that Playwright brings along */
function encoder() {
  const dir = join(process.env.PLAYWRIGHT_BROWSERS_PATH || join(homedir(), '.cache', 'ms-playwright'));
  const folder = readdirSync(dir).find((f) => f.startsWith('ffmpeg-'));
  if (!folder) throw new Error('ffmpeg is missing: npx playwright install ffmpeg');
  return join(dir, folder, 'ffmpeg-linux');
}
/** The page as it is now, without caption and pointer */
async function still(page: Page) {
  await page.addStyleTag({ content: '#rec-say, #rec-point { display: none !important; }' });
  const png = (await page.screenshot({ type: 'png' })).toString('base64');
  // All points of the screen, so that text stays sharp. An empty page turns it into the smaller format.
  const empty = await page.context().browser()!.newPage();
  const url = await empty.evaluate(async (png) => {
    const i = new Image();
    i.src = 'data:image/png;base64,' + png;
    await i.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [i.naturalWidth, i.naturalHeight];
    c.getContext('2d')!.drawImage(i, 0, 0);
    return c.toDataURL('image/webp', 0.8);
  }, png);
  await empty.close();
  return Buffer.from(url.split(',')[1]!, 'base64');
}
async function saveStill(page: Page, x: Scene) {
  const picture = await still(page);
  writeFileSync(join(MEDIA, x.copy, `${x.id}.webp`), picture);
  return { [`${x.copy}/${x.id}.webp`]: sha256(picture) };
}
const kb = (file: string) => `${Math.round(readFileSync(join(MEDIA, file)).length / 1000)} KB`;
async function record(browser: Browser, x: Scene): Promise<Entry> {
  const name = `${x.copy}/${x.id}`;
  mkdirSync(join(MEDIA, x.copy), { recursive: true });
  if (x.text) {
    const { look, page, end } = await play(browser, x);
    const files = await saveStill(page, x);
    await end();
    console.log(`${name}: picture ${kb(name + '.webp')}`);
    return { look, text: x.text, files };
  }
  const video = join(MEDIA, name + '.webm');
  const input = ['-f', 'image2pipe', '-framerate', String(RATE), '-c:v', 'mjpeg', '-i', 'pipe:0'];
  const output = ['-c:v', 'libvpx-vp9', '-crf', '40', '-b:v', '0', '-g', '999', '-pix_fmt', 'yuv420p', video];
  const f = spawn(encoder(), ['-loglevel', 'error', '-y', ...input, ...output], {
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  const done = new Promise<void>((ok, fail) =>
    f.on('close', (code) => (code ? fail(new Error(`ffmpeg: ${code}`)) : ok())).on('error', fail),
  );
  const { look, seconds, page, end } = await play(browser, x, (picture) => f.stdin.write(picture));
  f.stdin.end();
  await done;
  const files = { [name + '.webm']: sha256(readFileSync(video)), ...(await saveStill(page, x)) };
  await end();
  console.log(`${name}: ${seconds} seconds, ${kb(name + '.webm')}, picture ${kb(name + '.webp')}`);
  return { look, seconds, files };
}

const chosen = SCENES.filter((x) => !only || x.id === only);
const browser = await chromium.launch({ args: ['--lang=en-GB'], env: { ...process.env, LANGUAGE: 'en_GB' } });
if (pictures) mkdirSync(pictures, { recursive: true });
const drawn = await papers(browser);
let changed = 0;
const names = SCENES.map((x) => `${x.copy}/${x.id}`);
// A video that is no longer made leaves the list. Its files are then reported below.
for (const name of Object.keys(list)) if (!names.includes(name)) delete list[name];
try {
  for (const x of chosen) {
    const name = `${x.copy}/${x.id}`;
    const { look, seconds, end } = await play(browser, x);
    await end();
    const there = Object.keys(list[name]?.files ?? {}).every((f) => existsSync(join(MEDIA, f)));
    const same = list[name]?.look === look && there;
    console.log(
      `${name}: all steps work, ${seconds} seconds, look ${look}${same ? ', video is up to date' : ', has to be recorded'}`,
    );
    if (same) continue;
    if (!recording) {
      // The comparison is only worth something if two passes look the same
      const again = await play(browser, x);
      if (pictures) writeFileSync(join(pictures, `${x.copy}-${x.id}.webp`), await still(again.page));
      await again.end();
      if (again.look !== look) throw new Error(`${x.copy}/${x.id}: looks different each time.`);
      continue;
    }
    list[name] = await record(browser, x);
    if (list[name]!.look !== look)
      throw new Error(`${x.copy}/${x.id}: looks different each time, so it cannot be compared later.`);
    changed++;
  }
  if (changed) writeFileSync(LIST, JSON.stringify(list, null, 1) + '\n');
  if (recording) {
    const files = new Map(
      readdirSync(MEDIA, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'list.json')
        .map((f) => join(f.parentPath, f.name))
        .map((p) => [p.slice(MEDIA.length + 1), readFileSync(p)]),
    );
    const problems = mediaProblems(files, list);
    if (problems.length) throw new Error(problems.join('\n'));
    const all = [...files.values()].reduce((a, b) => a + b.length, 0);
    console.log(`Together ${(all / 1e6).toFixed(2)} of at most ${LIMIT / 1e6} MB. New recordings: ${changed}`);
    if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`, { flag: 'a' });
  }
} finally {
  await browser.close();
  demoSite.close();
  demoSite.closeAllConnections();
}
