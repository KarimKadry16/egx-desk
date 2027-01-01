// "Investment diary": own reasons for buying, and what would make me sell. In the demo with invented notes, and on the
// owner's Mac. Never on the iPhone, in the copy for another person, in notices or in shared files.
import { addNote, MAX, notes, reminder, removeNote, type DiaryNote } from '../calc/diary';
import type { Stock } from '../data/types';
import type { Context } from '../state';
import { dayText } from '../ui/format';
import { html, type Html } from '../ui/html';
import { companies } from './my-portfolio';

/** The demo and the owner's Mac have a diary, other copies do not */
export const hasDiary = ({ data }: Pick<Context, 'data'>) => data.META.demo || !!data.OWN;
const today = ({ data }: Context) => data.cpi?.today || new Date().toLocaleDateString('sv');
const names = (list: string[]) => list.join(', ');

const texts = (x: DiaryNote) =>
  html`<p class="small dim" style="margin:0 0 6px">Note of ${dayText(x.d)}</p>
    <p style="margin:0 0 4px"><b>Why I bought it</b></p>
    <p style="white-space:pre-line;overflow-wrap:anywhere">${x.why || '–'}</p>
    <p style="margin:0 0 4px"><b>What would make me sell</b></p>
    <p style="white-space:pre-line;overflow-wrap:anywhere;margin-bottom:0">${x.sell || '–'}</p>`;

/** Beside the company: the newest own reason in full if there is a reason to read it again, otherwise only a link */
export function diaryBox(c: Context, t: string, s: Stock): Html | '' {
  if (!hasDiary(c)) return '';
  const [last] = notes(c.state.diary, t);
  if (!last) return '';
  const { why } = reminder(t, s, c.state.assume);
  if (!why.length)
    return html`<p class="small" data-diary-link><a href="#diary">My reason for buying, ${dayText(last.d)}</a></p>`;
  return html`<section class="panel" data-diary-box style="margin:18px 0;border-color:var(--mid)">
    <h3 data-help="diary" style="margin-top:0">Read my own reason again</h3>
    ${why.map((x) => html`<p style="color:var(--mid);margin:0 0 6px">${x}</p>`)}
    <div style="margin-top:12px">${texts(last)}</div>
    <p class="small dim" style="margin:12px 0 0">
      This is a reminder of my own words, no advice to buy or sell. <a href="#diary">Open the diary</a>
    </p>
  </section>`;
}

function company(c: Context, t: string) {
  const list = notes(c.state.diary, t);
  const s = c.state.get(t);
  const { why, gaps } = reminder(t, s, c.state.assume);
  const one = (x: (typeof list)[number]) =>
    html`<div class="panel" style="margin-top:12px" data-note="${t}-${x.i}">
      ${texts(x)}
      <div class="row" style="margin-top:12px">
        <button data-delete-note="${t}" data-i="${x.i}" aria-label="Delete the note of ${dayText(x.d)} about ${t}">
          Delete
        </button>
      </div>
    </div>`;
  return html`<article class="art" id="d-${t}">
    <div class="row" style="justify-content:space-between;margin-bottom:10px">
      <h2>${s?.n ?? t} (${t})</h2>
      <button data-new-note="${t}">Write a new note</button>
    </div>
    ${
      why.length
        ? html`<div data-reminder="${t}">
            ${why.map((x) => html`<p style="color:var(--mid);margin:0 0 6px"><b>${x}</b></p>`)}
            <p>Read your newest note again. It also stands beside the company.</p>
          </div>`
        : ''
    }
    ${gaps.length ? html`<p class="small dim" data-gaps>Not looked at: ${gaps.join('; ')}.</p>` : ''} ${one(list[0]!)}
    ${
      list.length > 1
        ? html`<details id="older-${t}">
            <summary>Older notes: ${list.length - 1}</summary>
            ${list.slice(1).map(one)}
          </details>`
        : ''
    }
  </article>`;
}

export function diary(c: Context) {
  const { data, state } = c;
  const all = [...new Set([...companies(c), ...Object.keys(state.diary)])];
  const written = all.filter((t) => notes(state.diary, t).length);
  const open = all.filter((t) => !written.includes(t));
  return html`<div class="top">
      <h1>Investment diary</h1>
      <p class="dim">
        Why I bought a share, and what would make me sell. My own words, no advice.
        ${data.META.demo ? 'The notes here are invented. What you write stays in this browser.' : 'The notes stay on this Mac and in the encrypted backup. They are not on the iPhone, not in notices and not in “Share figures”.'}
      </p>
    </div>
    ${
      all.length
        ? html`<form class="panel" data-diary-form novalidate>
            <h2>Write a note</h2>
            <p class="small dim">A note is never changed. If you think differently later, write a new one.</p>
            <div class="sl">
              <label
                >Company<select name="t">
                  ${all.map((t) => html`<option value="${t}">${t}</option>`)}
                </select></label
              >
              <label
                >Date<input name="d" type="date" min="1992-01-01" max="${today(c)}" value="${today(c)}" required
              /></label>
            </div>
            <label class="long">Why I bought it<textarea name="why" rows="3" maxlength="${MAX}"></textarea></label>
            <label class="long"
              >What would make me sell<textarea name="sell" rows="3" maxlength="${MAX}"></textarea>
            </label>
            <div class="row" style="margin-top:14px">
              <button class="go">Save note</button><span role="status"></span>
            </div>
          </form>`
        : html`<p>Add a company to your watchlist first.</p>`
    }
    ${written.map((t) => company(c, t))}
    ${open.length ? html`<p class="small dim" style="margin-top:18px" data-no-note>No note yet: ${names(open)}.</p>` : ''}
    <p class="small dim">
      A reminder appears when the price is at or below my lower limit, or when the newest checked profit is lower than
      one year before. Otherwise the page stays silent.
    </p>`;
}

export function listenDiary(c: Context, render: (keep?: boolean) => void) {
  const { state } = c;
  const form = () => document.querySelector<HTMLFormElement>('[data-diary-form]');
  const field = (f: HTMLFormElement, k: string) => f.elements.namedItem(k) as HTMLInputElement;
  const say = (text: string) => (form()!.querySelector('[role=status]')!.textContent = text);
  document.addEventListener('submit', (e) => {
    const f = e.target as HTMLFormElement;
    if (!f.matches('[data-diary-form]')) return;
    e.preventDefault();
    if (!hasDiary(c)) return;
    const read = (k: string) => field(f, k).value;
    const t = read('t');
    const wrong = addNote(state.diary, t, { d: read('d'), why: read('why'), sell: read('sell') }, today(c));
    if (wrong) return say(wrong);
    state.save('diary');
    render(true);
    field(form()!, 't').value = t;
    say(`Saved: a note about ${t}.`);
  });
  document.addEventListener('click', (e) => {
    const el = e.target as Element;
    const fresh = el.closest<HTMLElement>('[data-new-note]');
    if (fresh) {
      const t = fresh.dataset.newNote!;
      const f = form()!;
      if ((read(f, 'why') || read(f, 'sell')) && !confirm('Replace what you have typed in the form?')) return;
      const last = notes(state.diary, t)[0]!;
      field(f, 't').value = t;
      field(f, 'd').value = today(c);
      field(f, 'why').value = last.why;
      field(f, 'sell').value = last.sell;
      f.scrollIntoView({ block: 'start' });
      field(f, 'why').focus({ preventScroll: true });
      return say('Change the text and save it. The older note stays.');
    }
    const gone = el.closest<HTMLElement>('[data-delete-note]');
    if (!gone || !hasDiary(c)) return;
    const t = gone.dataset.deleteNote!;
    if (!confirm(`Delete this note about ${t}? It cannot be brought back, except from a backup.`)) return;
    removeNote(state.diary, t, +gone.dataset.i!);
    state.save('diary');
    render(true);
    say(`Deleted: one note about ${t}.`);
  });
  const read = (f: HTMLFormElement, k: string) => field(f, k).value;
}
