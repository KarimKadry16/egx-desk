// Tools for the videos of the Handbook: a pointer that moves, typing, captions, and one picture for every tenth of a second
import type { Locator, Page } from '@playwright/test';

export const WIDTH = 720;
export const HEIGHT = 540;
/** Pictures in a second */
export const RATE = 10;
const LABEL = 'Example: everything here is invented';

/** Drawn over the page: label, pointer, frame around a part, caption */
function overlay([label, hide]: [string, string]) {
  const draw = () => {
    const style = document.createElement('style');
    style.textContent = `
      nav, .help, #stale, #iphone-on, #pack ${hide ? ', ' + hide : ''} { display: none !important; }
      .app { display: block !important; }
      ::-webkit-scrollbar { display: none; }
      *, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; }
      body { padding-bottom: 260px; }
      #rec-say { position: fixed; inset: auto 0 0 0; z-index: 90; min-height: 84px; display: flex; align-items: center;
        justify-content: center; padding: 8px 28px; background: #0b0908; border-top: 3px solid #f5a02c; color: #fff;
        font: 600 21px/1.35 'Cairo Variable', sans-serif; text-align: center; }
      #rec-mark { position: fixed; z-index: 91; border: 3px solid #f5a02c; border-radius: 12px; pointer-events: none; display: none; }
      #rec-point { position: fixed; z-index: 92; left: 0; top: 0; width: 30px; height: 30px; pointer-events: none;
        transform: translate(560px, 400px); }
      #rec-ring { position: fixed; z-index: 91; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%;
        border: 4px solid #f5a02c; pointer-events: none; display: none; }`;
    document.head.append(style);
    const bar = document.querySelector<HTMLElement>('.demo')!;
    bar.classList.remove('own');
    bar.textContent = label;
    const boxes = document.createElement('div');
    boxes.innerHTML = `<div id="rec-say"></div><div id="rec-mark"></div><div id="rec-ring"></div>
      <svg id="rec-point" viewBox="0 0 24 24"><path d="M4 2l15 12-7 1 4 7-3 1.5-4-7-5 5z" fill="#fff" stroke="#111" stroke-width="1.6"/></svg>`;
    document.body.append(boxes);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draw);
  else draw();
}

/** What is in sight: text, place and colours of every part. Another result means that the page looks different now. */
function look() {
  const out: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>('#view *')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue;
    const s = getComputedStyle(el);
    const own = [...el.childNodes].map((n) => (n.nodeType === 3 ? n.textContent!.trim() : '')).join(' ');
    const value = (el as HTMLInputElement).value ?? '';
    const place = [r.left, r.top, r.width, r.height].map((x) => Math.round(x / 2)).join();
    out.push([el.tagName, own.trim(), value, place, s.color, s.backgroundColor, s.borderColor, s.fontSize].join('|'));
  }
  return out.join('\n');
}

export class Stage {
  readonly page: Page;
  readonly looks: string[] = [];
  /** all words of the page at these moments, for the check that only invented companies appear */
  readonly texts: string[] = [];
  frames = 0;
  private keep?: (picture: Buffer) => void;
  private last?: Buffer;
  private at = { x: 560, y: 400 };
  /** `keep` gets every picture. Without it the same steps run fast, as a check. */
  constructor(page: Page, keep?: (picture: Buffer) => void) {
    this.page = page;
    this.keep = keep;
  }
  prepare = (hide = '') => this.page.addInitScript(overlay, [LABEL, hide] as [string, string]);

  picture = (): Promise<Buffer> => this.page.screenshot({ type: 'jpeg', quality: 95 });
  /** One new picture */
  private async frame() {
    this.frames++;
    if (this.keep) this.keep((this.last = await this.picture()));
  }
  /** Nothing moves: the same picture again */
  async wait(seconds: number) {
    await this.frame();
    for (let i = 1; i < seconds * RATE; i++) {
      this.frames++;
      if (this.keep) this.keep(this.last!);
    }
  }

  /** Caption, and how the page looks at this moment */
  async say(text: string, seconds = 2) {
    if (text.length > 105) throw new Error(`Caption too long: ${text}`);
    await this.page.evaluate((x) => (document.getElementById('rec-say')!.textContent = x), text);
    await this.wait(seconds);
  }
  /** Until the page has stopped changing, for example after saving */
  private async settle() {
    for (let before = '', same = 0, n = 0; same < 2; n++) {
      if (n > 50) throw new Error('The page does not stop changing.');
      const now = await this.page.evaluate(look);
      same = now === before ? same + 1 : 0;
      before = now;
      await new Promise((ok) => setTimeout(ok, 80));
    }
  }
  async remember() {
    await this.settle();
    this.looks.push(await this.page.evaluate(look));
    this.texts.push(await this.page.locator('main').innerText());
  }

  /** Scrolls slowly until the part is in the upper half */
  async show(part: Locator, top = 70) {
    const y = await part.evaluate(
      (el, top) =>
        Math.max(
          0,
          Math.min(scrollY + el.getBoundingClientRect().top - top, document.documentElement.scrollHeight - innerHeight),
        ),
      top,
    );
    const from = await this.page.evaluate(() => scrollY);
    const steps = Math.min(12, Math.ceil(Math.abs(y - from) / 40));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      await this.page.evaluate((y) => scrollTo(0, y), Math.round(from + (y - from) * t * t * (3 - 2 * t)));
      await this.frame();
    }
  }
  async mark(part?: Locator) {
    const r = part && (await part.boundingBox());
    if (part && !r) throw new Error('The part to mark is not there.');
    await this.page.evaluate((r) => {
      const m = document.getElementById('rec-mark')!;
      m.style.display = r ? 'block' : 'none';
      if (r)
        Object.assign(m.style, {
          left: r.x - 8 + 'px',
          top: r.y - 8 + 'px',
          width: r.width + 16 + 'px',
          height: r.height + 16 + 'px',
        });
    }, r ?? null);
    await this.frame();
  }

  private async place(x: number, y: number, ring = false) {
    this.at = { x, y };
    await this.page.evaluate(
      ([x, y, ring]) => {
        document.getElementById('rec-point')!.style.transform = `translate(${x}px, ${y}px)`;
        const r = document.getElementById('rec-ring')!;
        Object.assign(r.style, { display: ring ? 'block' : 'none', left: x + 'px', top: y + 'px' });
      },
      [x, y, ring] as [number, number, boolean],
    );
  }
  /** Moves the pointer to a part. If the caption hides it, the page scrolls first. */
  async point(part: Locator, side = 0.5) {
    const now = await part.boundingBox();
    if (now && (now.y < 40 || now.y + now.height > HEIGHT - 100)) await this.show(part, 220);
    const r = await part.boundingBox();
    if (!r) throw new Error('The part to point at is not there.');
    const [x, y] = [r.x + r.width * side, r.y + r.height / 2];
    if (y < 34 || y > HEIGHT - 90) throw new Error(`The part to point at is out of sight (${Math.round(y)}).`);
    const from = { ...this.at };
    for (let i = 1; i <= 6; i++) {
      const t = i / 6;
      const k = t * t * (3 - 2 * t);
      await this.place(from.x + (x - from.x) * k, from.y + (y - from.y) * k);
      await this.frame();
    }
  }
  private async press() {
    await this.place(this.at.x, this.at.y, true);
    await this.wait(0.3);
    await this.place(this.at.x, this.at.y);
  }
  /** `result`: what must be there before the video goes on, if the page needs a moment */
  async click(part: Locator, side = 0.5, result?: Locator) {
    await this.point(part, side);
    await this.press();
    await part.click();
    await result?.waitFor();
    await this.settle();
    await this.wait(0.5);
  }
  async type(part: Locator, text: string) {
    await this.point(part, 0.3);
    await this.press();
    // A date has its own small fields, so it appears at once
    const parts = (await part.getAttribute('type')) === 'date' ? [text] : [...text].map((_, i) => text.slice(0, i + 1));
    for (const x of parts) {
      await part.fill(x);
      await this.wait(0.2);
    }
  }
  async choose(part: Locator, value: string) {
    await this.point(part);
    await this.press();
    await part.selectOption(value);
    await this.wait(0.4);
  }
  async slide(part: Locator, to: number) {
    const now = await part.evaluate((el) => {
      const x = el as HTMLInputElement;
      return { value: +x.value, min: +x.min, max: +x.max, step: +x.step || 1 };
    });
    const side = (v: number) => (v - now.min) / (now.max - now.min);
    await this.point(part, side(now.value));
    const n = Math.round(Math.abs(to - now.value) / now.step);
    for (let i = 1; i <= n; i++) {
      const v = now.value + ((to - now.value) * i) / n;
      await part.evaluate((el, v) => {
        (el as HTMLInputElement).value = String(v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, v);
      const r = (await part.boundingBox())!;
      await this.place(r.x + r.width * side(v), r.y + r.height / 2);
      await this.wait(0.2);
    }
    await part.evaluate((el) => el.dispatchEvent(new Event('change', { bubbles: true })));
    await this.wait(0.4);
  }
}
