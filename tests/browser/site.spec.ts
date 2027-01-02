import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

type Recorded = Record<string, { seconds?: number; text?: string }>;
/** The videos and pictures of the Handbook that belong into the demo */
const recorded = Object.entries(JSON.parse(readFileSync('src/media/list.json', 'utf8')) as Recorded)
  .filter(([name]) => !name.startsWith('own/'))
  .map(([name, x]) => ({ id: name.split('/')[1]!, ...x }));

// Every test fails on a console error or on any request to another website
const test = base.extend<{ clean: void }>({
  clean: [
    async ({ page }, use) => {
      const bad: string[] = [];
      page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
      page.on('pageerror', (e) => bad.push(String(e)));
      page.on('request', (r) => {
        if (!/^(http:\/\/localhost:4173|data:|blob:)/.test(r.url())) bad.push('outside request: ' + r.url());
      });
      await use();
      expect(bad).toEqual([]);
    },
    { auto: true },
  ],
});

const TABS = [
  'overview',
  'portfolio',
  'diary',
  'news',
  'analyse',
  'watchlist',
  'groups',
  'ideas',
  'planner',
  'summary',
  'technical',
  'markets',
  'cycle',
  'whatif',
  'handbook',
];
const slide = (page: Page, selector: string, value: number) =>
  page
    .locator(selector)
    .first()
    .evaluate((el, v) => {
      (el as HTMLInputElement).value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
const read = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

for (const tab of TABS) {
  test(`tab ${tab}`, async ({ page }, info) => {
    await page.goto('/#' + tab);
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('.demo')).toBeInViewport();
    expect((await page.locator('.demo').boundingBox())!.height, 'notice fits on one line').toBeLessThan(40);
    await page.evaluate(() => document.fonts.ready);
    if (['overview', 'news', 'analyse', 'watchlist'].includes(tab)) await read(page, 'Full article');
    if (tab === 'planner') await page.click('#plfill');
    expect(await page.locator('body').innerText()).not.toMatch(/NaN|undefined|Infinity|\[object/);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(extra, 'page is wider than the screen').toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath(tab + '.png'), fullPage: true });
    const axe = await new AxeBuilder({ page }).analyze();
    expect(
      axe.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ; ')}`),
    ).toEqual([]);
  });
}

test('all tabs are reachable from the navigation', async ({ page }) => {
  await page.goto('/');
  for (const tab of TABS) {
    await page.click(`#links a[href="#${tab}"]`);
    await expect(page.locator(`#links a[href="#${tab}"]`)).toHaveAttribute('aria-current', 'page');
    // Found in package 0: on small screens the current tab was out of sight
    await expect(page.locator(`#links a[href="#${tab}"]`)).toBeInViewport({ ratio: 0.9 });
  }
});

test('reading length changes the text and is remembered', async ({ page }) => {
  await page.goto('/#news');
  const length = async () => (await page.locator('main').innerText()).length;
  await read(page, '30 seconds');
  const short = await length();
  await read(page, '3 minutes');
  const medium = await length();
  await read(page, 'Full article');
  expect(medium).toBeGreaterThan(short);
  expect(await length()).toBeGreaterThan(medium);
  await page.reload();
  await expect(page.getByText('What to check next').first()).toBeVisible();
});

test('world prices are invented, with the calculation and without TradingView', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#market-line')).toContainText('Gold $1,555.20 per ounce');
  await expect(page.locator('#today')).toHaveCount(0);
  await page.click('#market-line a');
  const gold = page.locator('[data-market=gold]');
  await expect(gold.locator('[data-gram]')).toContainText('1,555.20 ÷ 31.1035 ÷ 1.5000');
  await expect(gold.locator('[data-gram]')).toContainText((1555.2 / 31.1035 / 1.5).toFixed(2));
  await expect(gold.locator('[data-gram]')).toContainText('1,000.02');
  await expect(page.locator('main')).not.toContainText('TradingView');
  await expect(page.locator('#m-gold [data-tip]').last()).toHaveAttribute('data-tip', '24 Dec 26: 1,555.20');
});

test('news filter', async ({ page }) => {
  await page.goto('/#news');
  await page.click('[data-f="XCBL"]');
  await expect(page.locator('main article')).toHaveCount(1);
  await page.click('[data-f="XSNK"]');
  await expect(page.getByText('No news for XSNK')).toBeVisible();
});

test('analyse known, invalid and unknown tickers', async ({ page }) => {
  await page.goto('/#analyse');
  await page.fill('#q', 'xpay, <b>');
  await page.press('#q', 'Enter');
  await expect(page.locator('#a-XPAY')).toBeVisible();
  await expect(page.locator('#msg')).toHaveText('Not a valid ticker: <B>');
  await page.fill('#q', 'NEW1');
  await page.press('#q', 'Enter');
  const form = page.locator('form.man');
  for (const [k, v] of Object.entries({ p: 20, eps: 2, fcf: 1.5, dps: 1, g: 10 }))
    await form.locator(`[name=${k}]`).fill(String(v));
  await form.getByRole('button', { name: 'Calculate' }).click();
  await expect(page.locator('#a-NEW1')).toContainText('model value of EGP');
  await page.reload();
  await expect(page.locator('#a-NEW1')).toBeVisible();
  await page.click('[data-close="NEW1"]');
  await expect(page.locator('#a-NEW1')).toHaveCount(0);
});

test('watchlist: add, remove, copy', async ({ page }) => {
  await page.goto('/#watchlist');
  await page.fill('#nt', 'xprp');
  await page.click('text=Add company');
  await expect(page.locator('#a-XPRP')).toBeVisible();
  await page.fill('#nt', 'xprp');
  await page.click('text=Add company');
  await expect(page.locator('#msg')).toContainText('already on the list');
  await page.click('[data-rm="XPRP"]');
  await expect(page.locator('#a-XPRP')).toHaveCount(0);
  await page.click('#cp');
  await expect(page.locator('#msg')).toContainText(/Copied|tickers/);
});

test('assumption sliders and reloading', async ({ page }) => {
  await page.goto('/#analyse');
  await read(page, 'Full article');
  const value = page.locator('.facts b').nth(1);
  const before = await value.innerText();
  await slide(page, '[data-a="r0"]', 34);
  await expect(value).not.toHaveText(before);
  const after = await value.innerText();
  await page.reload();
  await expect(value).toHaveText(after);
  await page.locator('summary', { hasText: 'Year by year' }).click();
  await expect(page.getByRole('columnheader', { name: 'Worth today, EGP' })).toBeVisible();
});

test('holdings change the portfolio circle', async ({ page }) => {
  await page.goto('/');
  const ring = page.locator('.ringbox svg');
  const before = await ring.innerHTML();
  await page.click('#hd summary');
  await page.fill('[data-h="XBNK"][data-i="0"]', '900');
  await page.press('[data-h="XBNK"][data-i="0"]', 'Tab');
  await expect.poll(() => ring.innerHTML()).not.toBe(before);
});

test('the ring and its table stay inside their panel at every width', async ({ page }) => {
  await page.goto('/');
  for (const width of [360, 640, 720, 768, 900, 1024, 1300]) {
    await page.setViewportSize({ width, height: 800 });
    const over = await page.locator('.ringbox').evaluate((x) => {
      const panel = x.closest('.panel')!.getBoundingClientRect();
      return Math.round(x.querySelector('.leg')!.getBoundingClientRect().right - panel.right);
    });
    expect(over, `${width} px`).toBeLessThan(0);
  }
});
test('my portfolio: invented purchases, gold in euros, and changes that stay', async ({ page }) => {
  await page.goto('/#portfolio');
  await expect(page.locator('[data-total="real"] b')).toHaveText(/%$/);
  await expect(page.locator('[data-metal-total="real"] b')).toHaveText(/%$/);
  // One total for each currency, never one of both
  await expect(page.locator('#all-total [data-sum]')).toHaveCount(2);
  await expect(page.locator('[data-sum=EUR] [data-part]')).toHaveCount(2);
  await expect(page.locator('[data-sum=EUR]')).not.toContainText('EGP');
  await expect(page.locator('[data-sold=XFRT] td').nth(1)).toHaveText('80');
  await expect(page.locator('[data-gain=XFRT] td').nth(1)).toHaveText('50');
  await expect(page.locator('main')).toContainText('The price indexes in this demo are invented too.');
  await page.locator('#piece-0 summary').click();
  await page.fill('#piece-0-g', '25');
  await page.press('#piece-0-g', 'Tab');
  await page.reload();
  await expect(page.locator('#piece-0 summary')).toContainText('2 × 25 g');
  // The simple table on the first page shows the same shares, and replaces them
  await page.goto('/');
  await page.click('#hd summary');
  await expect(page.locator('[data-h="XBNK"][data-i="0"]')).toHaveValue('100');
  await expect(page.locator('[data-h="XBNK"][data-i="1"]')).toHaveValue('65');
  await page.fill('[data-h="XBNK"][data-i="0"]', '900');
  await page.press('[data-h="XBNK"][data-i="0"]', 'Tab');
  await page.goto('/#portfolio');
  await expect(page.locator('[data-gain="XBNK"] td').nth(1)).toHaveText('900');
});

test('limits, group lines and filters react', async ({ page }) => {
  await page.goto('/#summary');
  await slide(page, '[data-a="mos"]', 0);
  await slide(page, '[data-a="up"]', 0);
  await expect(page.getByText('Between my limits')).toHaveCount(0);
  await page.goto('/#groups');
  await slide(page, '[data-th="g"]', 40);
  await expect(page.getByRole('heading', { name: 'Both: 0' })).toBeVisible();
  await page.goto('/#ideas');
  for (const [k, v] of [
    ['pe', 40],
    ['roe', 0],
    ['dy', 0],
    ['de', 2],
  ] as const)
    await slide(page, `[data-fl="${k}"]`, v);
  await expect(page.getByText('4 of 4').first()).toBeVisible();
  await page.locator('main [data-an]').first().click();
  await expect(page.locator('main h1')).toHaveText('Analyse stocks');
});

test('planner: nothing chosen at first, then fill, change and clear', async ({ page }) => {
  await page.goto('/#planner');
  await expect(page.locator('[data-pk]:checked')).toHaveCount(0);
  await page.click('#plfill');
  await expect(page.locator('[data-pk]:checked')).toHaveCount(6);
  await expect(page.getByText(/^Middle case/)).toBeVisible();
  const share = page.locator('[data-w]').first();
  await share.fill('90');
  await share.press('Tab');
  await expect(page.getByText('The shares should add up to 100%.')).toBeVisible();
  await page.click('#plequal');
  await expect(page.getByText('The shares should add up to 100%.')).toHaveCount(0);
  await page.fill('#pl-amt', '100000');
  await page.press('#pl-amt', 'Tab');
  await expect(page.getByText('Split of EGP 100,000')).toBeVisible();
  await slide(page, '#pl-fall', 50);
  await expect(page.getByText('prices fall by 50%')).toBeVisible();
  for (const [id, v] of [
    ['#pl-rg', 'pe'],
    ['#pl-ri', 'y'],
  ] as const)
    await page.selectOption(id, v);
  await page.click('#pl-avoid');
  await page.click('#plclear');
  await expect(page.locator('[data-pk]:checked')).toHaveCount(0);
});

// Found in package 0: the planner page stayed empty when a saved company had left the list
test('planner survives a saved company that no longer exists', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('egx.plan', JSON.stringify({ pick: [{ t: 'GONE', G: 'G' }], w: {} })),
  );
  await page.goto('/#planner');
  await expect(page.locator('main h1')).toHaveText('Portfolio planner');
});

test('text saved in the browser or typed in is never run as code', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const bad = '"><img src=x onerror="document.title=\'run\'">';
    const figures = { p: 5, eps: 1, g: 0.1, b: 1, fcf: 1, dps: 1 };
    const company = { ...figures, n: bad, sec: bad, d: bad, basis: bad, src: bad, why: bad, risk: bad };
    localStorage.setItem('egx.mine', JSON.stringify({ ABCD: { ...company, links: [[bad, 'javascript:alert(1)']] } }));
    localStorage.setItem('egx.watch', JSON.stringify(['ABCD', bad]));
    localStorage.setItem('egx.read', JSON.stringify('full'));
  });
  for (const tab of TABS) {
    await page.goto('/?' + tab + '#' + tab);
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('main img, nav img, [href^="javascript"]')).toHaveCount(0);
    await expect(page).not.toHaveTitle('run');
  }
});

test('Handbook: every page has a “?” that opens its topic, and the way back', async ({ page }) => {
  await page.goto('/');
  for (const tab of TABS.filter((x) => x !== 'handbook')) {
    await page.goto('/#' + tab);
    await page.locator('main h1 + .help').click();
    await expect(page.locator('#topic')).toBeVisible();
    await page.click('[data-back]');
    await expect(page.locator(`#links a[href="#${tab}"]`)).toHaveAttribute('aria-current', 'page');
  }
  await page.goto('/#summary');
  await expect(page.locator('#view [data-help="levels"] + .help')).toBeVisible();
  // The boxes of the first page have their own topics
  for (const [box, topic] of [
    ['cycle-box', 'cycle'],
    ['gold-box', 'metals'],
  ]) {
    await page.goto('/#overview');
    await page.locator(`#${box} .help`).click();
    await expect(page.locator('#topic')).toHaveAttribute('data-topic', topic!);
  }
  await page.goto('/#h-words');
  await expect(page.locator('#topic')).toContainText('Ready-made piece:');
  await expect(page.locator('#topic')).not.toContainText(/test signal|EODHD/i);
});

test('Handbook: all topics open, fit the screen and are accessible', async ({ page }) => {
  await page.goto('/#h-all');
  const topics = await page.locator('.hb-start a').evaluateAll((l) => l.map((a) => a.getAttribute('href')!));
  expect(topics.length).toBe(21);
  for (const t of topics) {
    await page.goto('/' + t);
    await expect(page.locator('#topic')).toHaveAttribute('data-topic', t.slice(3));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), t).toBeLessThanOrEqual(0);
  }
  const word = page.locator('[data-word]');
  await page.goto('/#h-value');
  await word.first().click();
  await expect(page.locator('.meaning')).toContainText('it is an estimate');
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.filter((v) => /serious|critical/.test(v.impact ?? '')).map((v) => v.id)).toEqual([]);
  await word.first().click();
  await expect(page.locator('.meaning')).toHaveCount(0);
  // A topic that this copy does not have
  await page.goto('/#h-gems');
  await expect(page.locator('#topic')).toHaveAttribute('data-topic', 'first');
});

test('Handbook: the menu opens the first topic, with all topics beside it or behind “All topics”', async ({ page }) => {
  await page.goto('/#planner');
  await page.locator('#links a[href="#handbook"]').click();
  const topic = page.locator('#topic');
  await expect(topic).toHaveAttribute('data-topic', 'first');
  await expect(topic.locator('video')).toBeVisible();
  await expect(page.locator('.hb-start')).toHaveCount(0);
  const list = page.locator('.hb-list');
  const all = page.getByRole('link', { name: 'All topics' });
  if (page.viewportSize()!.width > 900) {
    await expect(all).toBeHidden();
    await expect(list.locator('a')).toHaveCount(21);
    await expect(list.locator('[aria-current]')).toHaveText('The first page');
    await list.getByRole('link', { name: 'News in three lengths' }).click();
  } else {
    await expect(list).toBeHidden();
    await all.click();
    await expect(page.locator('.hb-start a')).toHaveCount(21);
    await expect(topic).toHaveCount(0);
    await page.locator('.hb-start').getByRole('link', { name: 'News in three lengths' }).click();
  }
  await expect(topic).toHaveAttribute('data-topic', 'news');
  // Search and “Back” also from the first topic
  await page.locator('#links a[href="#handbook"]').click();
  await expect(topic).toHaveAttribute('data-topic', 'first');
  await page.getByLabel('Search the Handbook').fill('deposit');
  await page.locator('#found a', { hasText: 'Portfolio planner' }).click();
  await expect(topic).toHaveAttribute('data-topic', 'planner');
  await page.goBack();
  await expect(topic).toHaveAttribute('data-topic', 'first');
  await page.click('[data-back]');
  await expect(page.locator('#links a[href="#planner"]')).toHaveAttribute('aria-current', 'page');
});

test('Handbook: a video loads only after a click, plays, and has a picture', async ({ page }) => {
  const loaded: string[] = [];
  page.on('request', (r) => r.url().includes('.webm') && loaded.push(r.url()));
  const videos = recorded.filter((x) => !x.text);
  expect(videos.length).toBeGreaterThan(8);
  test.setTimeout(90_000);
  for (const { id } of videos) {
    await page.goto('/#h-' + id);
    const video = page.locator('#topic video');
    await expect(video).toHaveAttribute('aria-label', /^Video: /);
    const still = await video.evaluate((v: HTMLVideoElement) => {
      const i = new Image();
      i.src = v.poster;
      return i.decode().then(() => i.naturalWidth);
    });
    expect(still).toBeGreaterThanOrEqual(720);
    expect(loaded).toEqual([]);
    await page.getByRole('button', { name: 'Play the video' }).click();
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.3);
    expect(loaded.length).toBeGreaterThan(0);
    const seconds = await video.evaluate((v: HTMLVideoElement) => v.duration);
    await expect(page.locator('.film figcaption')).toContainText(`Video, ${Math.round(seconds)} seconds`);
    await video.evaluate((v: HTMLVideoElement) => v.pause());
    loaded.length = 0;
  }
  // A video that cannot be played says so
  await page.route('**/*.webm', (r) => r.fulfill({ contentType: 'video/webm', body: 'no video' }));
  await page.goto('/#h-planner');
  await page.getByRole('button', { name: 'Play the video' }).click();
  await expect(page.locator('.film figcaption')).toContainText('does not play in this browser');
});

test('Handbook: a topic without a video has a picture with a description', async ({ page }) => {
  for (const { id, text } of recorded.filter((x) => x.text)) {
    await page.goto('/#h-' + id);
    const picture = page.locator('#topic .film img');
    await expect(picture).toHaveAttribute('alt', text!);
    await expect.poll(() => picture.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1080);
  }
});

test('Handbook: search while typing', async ({ page }) => {
  await page.goto('/#handbook');
  const field = page.getByLabel('Search the Handbook');
  await field.pressSequentially('p/e');
  await expect(page.locator('#found')).toContainText('the P/E is 8');
  await expect(field).toBeFocused();
  await field.fill('zzzz');
  await expect(page.locator('#found')).toContainText('Nothing found');
  await field.fill('deposit');
  await page.locator('#found a', { hasText: 'Portfolio planner' }).click();
  await expect(page.locator('#topic h2')).toHaveText('Portfolio planner');
});

test('Handbook: nothing typed or opened is lost on the way there and back', async ({ page }) => {
  await page.goto('/#analyse');
  await page.fill('#q', 'NEW1');
  await page.press('#q', 'Enter');
  const form = page.locator('form.man');
  await form.locator('[name=eps]').fill('2.5');
  // Very fast there and back: the browser tells the page about it only when the old address is back
  await page.evaluate(() => dispatchEvent(new HashChangeEvent('hashchange')));
  await expect(form.locator('[name=eps]')).toHaveValue('2.5');
  await page.locator('main h1 + .help').click();
  await page.goBack();
  await expect(form.locator('[name=eps]')).toHaveValue('2.5');
  await page.goto('/#watchlist');
  await page.evaluate(() => scrollTo(0, 900));
  await page.locator('#a-XBNK [data-help="levels"] + .help').evaluate((a) => (a as HTMLElement).click());
  await expect(page.locator('#topic')).toBeVisible();
  await page.click('[data-back]');
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(900);
});

test('investment diary: a new note, a changed one, the reminder beside the company, delete after a question', async ({
  page,
}) => {
  await page.goto('/#diary');
  const form = page.locator('[data-diary-form]');
  await form.getByRole('button', { name: 'Save note' }).click();
  await expect(form.getByRole('status')).toHaveText('Write at least one of the two texts.');
  await form.getByLabel('Company').selectOption('XTEL');
  await form.getByLabel('Why I bought it').fill('Steady <b>customers</b>.');
  // On the way to the Handbook and back nothing is lost
  await page.locator('#view h1 + .help, #view h1 .help').first().click();
  await expect(page.locator('main h1')).toBeVisible();
  await page.goBack();
  await expect(form.getByLabel('Why I bought it')).toHaveValue('Steady <b>customers</b>.');
  await form.getByRole('button', { name: 'Save note' }).click();
  await expect(form.getByRole('status')).toHaveText('Saved: a note about XTEL.');
  const mine = page.locator('#d-XTEL');
  await expect(mine).toContainText('Steady <b>customers</b>.');
  await mine.getByRole('button', { name: 'Write a new note' }).click();
  await expect(form.getByLabel('Why I bought it')).toBeFocused();
  await form.getByLabel('What would make me sell').fill('Debt doubles.');
  await form.getByRole('button', { name: 'Save note' }).click();
  await page.reload();
  await expect(mine.locator('summary')).toHaveText('Older notes: 1');
  page.once('dialog', (d) => d.dismiss());
  await mine
    .getByRole('button', { name: /^Delete/ })
    .first()
    .click();
  await expect(mine.locator('summary')).toHaveText('Older notes: 1');
  page.once('dialog', (d) => d.accept());
  await mine
    .getByRole('button', { name: /^Delete/ })
    .first()
    .click();
  await expect(mine.locator('summary')).toHaveCount(0);
  await page.goto('/#s-XSNK');
  await expect(page.locator('#a-XSNK [data-diary-box]')).toContainText('Read my own reason again');
  await expect(page.locator('#a-XTEL [data-diary-link]')).toBeVisible();
});

test('technical check: facts, missing days, and a fee that changes the past test', async ({ page }) => {
  await page.goto('/#technical');
  await expect(page.locator('main')).toContainText('First the company figures, then this page.');
  await expect(page.locator('#t-XBNK [data-sentence]')).toContainText('The trend is');
  await expect(page.locator('#t-XFRT [data-facts]')).toContainText('Not enough data: 130 of 200 trading days');
  const cell = page.locator('[data-rule=support] td').nth(2);
  const before = await cell.innerText();
  const fee = page.getByLabel('Fee for each purchase and each sale, %');
  await expect(fee).toHaveValue('0.5');
  await fee.fill('2');
  await fee.blur();
  await expect(cell).not.toHaveText(before);
  await fee.fill('50');
  await fee.blur();
  await expect(page.locator('#tech-wrong')).toContainText('Not saved');
  await page.reload();
  await expect(fee).toHaveValue('2');
  await page.locator('#t-XBNK').getByRole('link', { name: 'First look at the company figures' }).click();
  await expect(page.locator('#a-XBNK')).toBeVisible();
});

test('What if? shows an event with its cases and studies, and saves nothing', async ({ page }) => {
  await page.goto('/#whatif');
  await page.getByRole('button', { name: 'The pound falls strongly' }).click();
  await expect(page.locator('#whatif-event h2').first()).toHaveText('The pound falls strongly');
  await expect(page.locator('[data-asset="demo index"]')).toContainText(/How sure: (low|medium)/);
  await expect(page.locator('#whatif-studies [data-side=against]')).toContainText('Only the summary read');
  await expect(page.locator('#whatif-score')).toContainText(/\d+ of \d+ finished expectations were right/);
  await expect(page.locator('#whatif-enter, #whatif-fresh')).toHaveCount(0);
});
