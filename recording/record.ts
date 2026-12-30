// The videos of the Handbook.
//   node recording/record.ts check [DIR]   plays all steps without recording, as in every pull request.
//                                          DIR gets one picture for each step, to look at.
//   node recording/record.ts               records what is missing or whose page has changed. Only at GitHub.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { extname, join } from 'node:path';
import { chromium, type Browser } from '@playwright/test';
import { LIMIT, mediaProblems } from '../scripts/media-rules.mjs';
import { NOW, ownSite } from './own.ts';
import { SCENES, type Scene } from './scenes.ts';
import { HEIGHT, RATE, Stage, WIDTH } from './stage.ts';

const ROOT = join(import.meta.dirname, '..');
const MEDIA = join(ROOT, 'src', 'media');
const LIST = join(MEDIA, 'list.json');
const PORTS = { demo: 4205, own: 4206 };
const [mode, pictures] = process.argv.slice(2);
if (mode && mode !== 'check') throw new Error('Usage: record.ts [check [DIR]]');
const recording = !mode;
if (recording && process.env.GITHUB_ACTIONS !== 'true')
  throw new Error('Videos are recorded only at GitHub, from the public code.');
if (recording && ['private', '.env'].some((x) => existsSync(join(ROOT, x))))
  throw new Error('There are private files here. Nothing is recorded.');

type Entry = { look: string; seconds: number; files: Record<string, string> };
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

/** Capital letters that are no company */
const WORDS = new Set(['EODHD']);
async function play(browser: Browser, x: Scene, keep?: (picture: Buffer) => void) {
  // Every pass starts with an empty copy: what an earlier one entered is gone
  const own = x.site === 'own' ? ownSite(PORTS.own) : undefined;
  if (own) await once(own, 'listening');
  const page = await browser.newPage({
    ...{ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1.5 },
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
  await page.clock.setFixedTime(NOW);
  const s = new Stage(page, keep);
  await s.prepare(x.hide);
  await page.goto(`${home}#${x.hash}`);
  await page.locator('main h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await s.remember();
  const say = s.say;
  let n = 0;
  if (pictures)
    s.say = async (text, seconds) => {
      if (n++) await page.screenshot({ path: join(pictures, `${x.id}-${String(n - 1).padStart(2, '0')}.png`) });
      await say.call(s, text, seconds);
    };
  await x.play(s, page);
  if (pictures) await page.screenshot({ path: join(pictures, `${x.id}-${String(n).padStart(2, '0')}.png`) });
  await s.remember();
  for (const [t] of s.texts.join('\n').matchAll(/\b[A-Z]{4,5}\b/g))
    if (!/^X[A-Z]{3}$/.test(t) && !WORDS.has(t)) wrong.push(`not an invented company: ${t}`);
  const seconds = Math.round(s.frames / RATE);
  if (seconds < x.seconds[0] || seconds > x.seconds[1])
    wrong.push(`${seconds} seconds, planned are ${x.seconds.join(' to ')}`);
  if (wrong.length) throw new Error(`${x.id}: ${[...new Set(wrong)].join('; ')}`);
  // A changed scene is recorded again too
  const look = sha256([...s.looks, x.play.toString()].join('\n---\n')).slice(0, 16);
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
async function record(browser: Browser, x: Scene): Promise<Entry> {
  const folder = join(MEDIA, x.copy);
  mkdirSync(folder, { recursive: true });
  const video = join(folder, `${x.id}.webm`);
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
  // Still picture for the page: the last one, without caption and pointer
  await page.addStyleTag({ content: '#rec-say, #rec-point { display: none !important; }' });
  const cdp = await page.context().newCDPSession(page);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'webp', quality: 80 });
  const still = Buffer.from(data, 'base64');
  writeFileSync(join(folder, `${x.id}.webp`), still);
  await end();
  const files = { [`${x.copy}/${x.id}.webm`]: sha256(readFileSync(video)), [`${x.copy}/${x.id}.webp`]: sha256(still) };
  console.log(
    `${x.id}: ${seconds} seconds, ${Math.round(readFileSync(video).length / 1000)} KB, picture ${Math.round(still.length / 1000)} KB`,
  );
  return { look, seconds, files };
}

const browser = await chromium.launch({ args: ['--lang=en-GB'], env: { ...process.env, LANGUAGE: 'en_GB' } });
if (pictures) mkdirSync(pictures, { recursive: true });
let changed = 0;
const names = SCENES.map((x) => `${x.copy}/${x.id}`);
// A video that is no longer made leaves the list. Its files are then reported below.
for (const name of Object.keys(list)) if (!names.includes(name)) delete list[name];
try {
  for (const x of SCENES) {
    const name = `${x.copy}/${x.id}`;
    const { look, seconds, end } = await play(browser, x);
    await end();
    const there = Object.keys(list[name]?.files ?? {}).every((f) => existsSync(join(MEDIA, f)));
    const same = list[name]?.look === look && there;
    console.log(
      `${x.id}: all steps work, ${seconds} seconds, look ${look}${same ? ', video is up to date' : ', has to be recorded'}`,
    );
    if (same) continue;
    if (!recording) {
      // The comparison is only worth something if two passes look the same
      const again = await play(browser, x);
      await again.end();
      if (again.look !== look) throw new Error(`${x.id}: looks different each time.`);
      continue;
    }
    list[name] = await record(browser, x);
    if (list[name]!.look !== look)
      throw new Error(`${x.id}: looks different each time, so it cannot be compared later.`);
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
