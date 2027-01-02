// The owner compares each month of the price indexes with the official figure. Only in private copies.
import type { Row } from '../calc/real';
import type { CpiPage } from '../data/types';
import { f, pc } from '../ui/format';
import { html, link } from '../ui/html';
import { monthText } from './inflation';

export function indexCheck(cpi: CpiPage, { rows, last }: { rows: Row[]; last: string }, austria = false) {
  // The first figures of Austria are checked before they are used
  const first = austria && !cpi.approved;
  const land = austria ? 'AT' : 'EG';
  const newestMonth = cpi.months.at(-1);
  const used = [...new Set([...rows.flatMap((r) => r.months), last])].filter(Boolean);
  const wrong = cpi.months.filter((x) => x.answer === 'wrong').map((x) => x.m);
  const main = cpi.months
    .filter((x, i, all) => used.includes(x.m) || wrong.includes(x.m) || (first && i >= all.length - 12))
    .reverse();
  const rest = cpi.months
    .filter((x) => !main.includes(x))
    .slice(-24)
    .reverse();
  const open = main.filter((x) => !x.answer).length;
  const line = (x: CpiPage['months'][number]) =>
    html`<div
      class="row"
      style="margin-top:10px"
      role="group"
      aria-label="${austria ? 'Austria, ' : ''}${monthText(x.m)}"
      ${austria ? html`data-austria="${x.m}"` : html`data-month="${x.m}"`}
    >
      <span style="flex:1 1 230px"
        ><b>${monthText(x.m)}</b>: ${x.year == null ? 'no figure from the year before' : `${pc(x.year)} in a year`}
        <span class="small dim">(index ${f(x.v, austria ? 2 : 1)})</span></span
      >
      ${(['correct', 'wrong'] as const).map((k) => html`<button data-cpi="${x.m}" data-land="${land}" data-seal="${x.seal}" data-answer="${k}" aria-pressed="${x.answer === k}">${k === 'correct' ? 'Correct' : 'Wrong'}</button>`)}
    </div>`;
  return html`<section class="panel" id="${austria ? 'austria-check' : 'index-check'}" style="margin-top:18px">
    <h2 data-help="${austria ? 'metals' : 'portfolio'}">
      ${austria ? 'Price index of Austria to check' : 'Price index to check'}
    </h2>
    <p>
      ${
        austria
          ? 'Only for gold and silver bought in euros. Compare the change in a year with the harmonised index (HVPI) that Statistics Austria published for that month. The national index (VPI) can differ a little.'
          : 'Compare the change in a year with the urban inflation that CAPMAS or the Central Bank published for that month.'
      }
      A difference of 0.1 comes from rounding. A month marked “Wrong” is no longer used.
    </p>
    ${
      first && newestMonth
        ? html`<p style="color:var(--mid)">
              <b>These figures are not used yet.</b> Compare some months. Then press the button.
            </p>
            <div class="row" style="margin-bottom:6px">
              <button class="go" data-cpi-approve="${newestMonth.seal}">These figures are correct: use them</button>
            </div>`
        : ''
    }
    ${open && !first ? html`<p role="status" style="color:var(--mid)"><b>Months in use that you have not checked yet: ${open} of ${main.length}.</b></p>` : ''}
    ${main.map(line)}
    ${
      rest.length
        ? html`<details style="margin-top:14px">
            <summary>Other months</summary>
            ${rest.map(line)}
          </details>`
        : ''
    }
    <div class="row" style="margin-top:16px">
      <button data-cpi-load="${land}">${cpi.months.length ? 'Look for a newer month' : 'Load the price index'}</button
      ><span role="status" id="${austria ? 'cpi-message-austria' : 'cpi-message'}"></span>
    </div>
    ${cpi.error ? html`<p style="color:var(--mid);margin-top:10px">The last look did not work: ${cpi.error} ${cpi.months.length ? 'The older figures are still used.' : ''}</p>` : ''}
    <p class="small dim" style="margin:14px 0 0">
      ${
        austria
          ? html`Source: Eurostat,
            ${link('Harmonised index of consumer prices', 'https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table')}
            (PRC_HICP_MINR), Austria, all items, 2025 = 100${cpi.ok ? `, read on ${cpi.ok}` : ''}. The changes in a year
            are calculated from it.
            ${link('Statistics Austria', 'https://www.statistik.at/statistiken/volkswirtschaft-und-oeffentliche-finanzen/preise-und-preisindizes/verbraucherpreisindex-vpi/hvpi')}
            for comparing.`
          : html`Source: International Monetary Fund,
            ${link('Consumer Price Index (CPI)', 'https://data.imf.org/en/datasets/IMF.STA:CPI')}, Egypt, all
            items${cpi.ok ? `, read on ${cpi.ok}` : ''}. The IMF usually has a new month some weeks after CAPMAS.
            ${link('Central Bank of Egypt', 'https://www.cbe.org.eg/en/')} and
            ${link('CAPMAS', 'https://www.capmas.gov.eg/')} for comparing.`
      }
    </p>
  </section>`;
}
