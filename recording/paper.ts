// Pages of an invented report, for "Check figures" and "Hidden gems". Drawn by the browser, with the figures framed.
import type { Browser } from '@playwright/test';
import { GEM_PAGE, PAGE } from './own.ts';

const STYLE = `body{margin:0;padding:22px 30px;background:#fff;color:#111;font:17px/1.5 Georgia,serif}
  h1{font-size:21px;margin:0}p{margin:2px 0 10px;color:#555;font-size:14px}table{width:100%;border-collapse:collapse}
  td,th{padding:5px 8px;border-bottom:1px solid #ccc;text-align:right}td:first-child,th:first-child{text-align:left}
  b{border:3px solid #d02020;padding:0 6px;font-weight:400}`;
const paper = (title: string, note: string, rows: string) =>
  `<style>${STYLE}</style><h1>${title}</h1><p>${note}</p><table>${rows}</table>`;

export async function papers(browser: Browser) {
  const page = await browser.newPage({ viewport: { width: 620, height: 400 } });
  const out = new Map<string, Buffer>();
  for (const [name] of PAGE.filter((x) => x[0])) {
    const rows = PAGE.map(([n, line, v]) => `<tr><td>${line}<td>${n === name ? `<b>${v}</b>` : v}</tr>`).join('');
    await page.setContent(paper('Amber Mills, invented report 2025', 'EGP thousand, year to 31 December 2025', rows));
    out.set(name, await page.screenshot());
  }
  const rows = GEM_PAGE.map(([y, p, l]) => `<tr><td>${y}<td><b>${p}</b><td><b>${l}</b></tr>`).join('');
  await page.setContent(
    paper('Amber Bricks, invented report 2025', 'EGP million', `<tr><th>Year<th>Profit<th>Loans</tr>${rows}`),
  );
  out.set('gem.png', await page.screenshot());
  await page.close();
  return out;
}
