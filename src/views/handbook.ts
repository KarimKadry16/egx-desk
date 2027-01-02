// The page "Handbook": contents, search, one topic at a time
import { CHAPTERS, pieces, search, wordsOf } from '../handbook';
import type { Topic, Word } from '../handbook/types';
import type { Video } from '../handbook/videos';
import { html, type Html } from '../ui/html';

/** The page from which the reader came with a “?” or the menu */
export type Back = { hash: string; title: string };
/** The words of this copy, and which of them are marked already. Null: nothing is marked. */
type Seen = { words: Word[]; seen: Set<Word> } | null;

const write = (text: string, seen: Seen): Html =>
  html`${pieces(text, seen?.seen ?? null, seen?.words ?? []).map((x) =>
    x.word
      ? html`<button class="word" data-word="${x.word.word}" aria-expanded="false">${x.text}</button>`
      : x.bold
        ? html`<b>${x.text}</b>`
        : x.text,
  )}`;
const points = (list: string[], seen: Seen) =>
  html`<ul>
    ${list.map((x) => html`<li>${write(x, seen)}</li>`)}
  </ul>`;

/** The answer to a search. Only this part changes while the reader types. */
export function results(topics: Topic[], question: string): Html {
  if (!question.trim()) return html``;
  const { words, hits } = search(topics, question);
  const n = words.length + hits.length;
  return html`<section class="panel" id="found" aria-label="Search results">
    <p role="status" class="small dim" style="margin:0">
      ${n ? `Found: ${n}` : `Nothing found for “${question.trim()}”. Try a shorter or another word.`}
    </p>
    ${words.map((w) => html`<p style="margin:12px 0 0"><b>${w.word}:</b> ${w.text}</p>`)}
    ${hits.map(
      ({ topic, text }) =>
        html`<p style="margin:12px 0 0">
          <a href="#h-${topic.id}"><b>${topic.title}</b></a
          ><br /><span class="small dim">${write(text, null)}</span>
        </p>`,
    )}
  </section>`;
}

const contents = (topics: Topic[], now?: Topic) =>
  CHAPTERS.map((chapter) => {
    const list = topics.filter((x) => x.chapter === chapter);
    return list.length
      ? html`<div>
          <h2>${chapter}</h2>
          <ul>
            ${list.map(
              (x) =>
                html`<li>
                  <a href="#h-${x.id}" ${x === now ? html`aria-current="true"` : ''}>${x.title}</a
                  >${now ? '' : html`<span class="small dim">${x.what}</span>`}
                </li>`,
            )}
          </ul>
        </div>`
      : '';
  });

/**
 * The address stands in the button, not in the video: some browsers would load it before a click.
 * Without the video, and if it does not play, the steps below say the same.
 */
const film = (x: Topic, v: Extract<Video, { file: string }>) =>
  html`<figure class="film">
    <div>
      <video muted playsinline width="720" height="540" poster="${v.still}" aria-label="Video: ${x.title}"></video>
      <button class="go" data-film="${v.file}">▶ Play the video</button>
    </div>
    <figcaption class="small dim" role="status">
      Video, ${v.seconds} seconds, without sound. Everything in it is invented. The steps below say the same.
    </figcaption>
  </figure>`;

const picture = (v: Extract<Video, { text: string }>) =>
  html`<figure class="film">
    <img src="${v.still}" width="720" height="540" alt="${v.text}" />
    <figcaption class="small dim">Example picture. Everything in it is invented.</figcaption>
  </figure>`;

/** A click on “Play the video” */
export function play(button: HTMLElement) {
  const box = button.closest('.film')!;
  const video = box.querySelector('video')!;
  video.onerror = () => {
    box.querySelector('figcaption')!.textContent =
      'The video does not play in this browser. The steps below say the same.';
  };
  video.src = button.dataset.film!;
  video.controls = true;
  button.remove();
  video.focus();
  // A refusal is not an error: the controls are there
  video.play().catch(() => undefined);
}

function card(x: Topic, topics: Topic[], video?: Video) {
  // Each word of the glossary is marked once. In the glossary itself nothing is marked.
  const seen: Seen = x.words ? null : { words: wordsOf(topics), seen: new Set() };
  const i = topics.indexOf(x);
  const [before, after] = [topics[i - 1], topics[i + 1]];
  return html`<article id="topic" data-topic="${x.id}">
    <h2>${x.title}</h2>
    <h3>What it shows</h3>
    <p>${write(x.what, seen)}</p>
    ${!video ? '' : 'file' in video ? film(x, video) : picture(video)}
    <h3>Step by step</h3>
    <ol>
      ${x.steps.map((s) => html`<li>${write(s, seen)}</li>`)}
    </ol>
    <h3>${x.id === 'words' ? 'The words' : 'How to read it'}</h3>
    ${points(x.read, seen)}${(x.more ?? []).map(
      (m) =>
        html`<h3>${m.title}</h3>
          ${points(m.list, seen)}`,
    )}
    <section class="note">
      <h3>What it does not say</h3>
      ${points(x.not, seen)}
    </section>
    <div role="navigation" class="row" aria-label="Other topics">
      ${before ? html`<a href="#h-${before.id}">← ${before.title}</a>` : ''}${after ? html`<a href="#h-${after.id}" style="margin-left:auto">${after.title} →</a>` : ''}
    </div>
  </article>`;
}

/** “All topics” on a narrow screen. A wide one has them beside every topic. */
const ALL = 'all';

/** The menu opens the topic about the first page, in every copy. So does an address without a topic. */
export function handbook(
  topics: Topic[],
  id: string,
  question: string,
  back?: Back,
  videos: Map<string, Video> = new Map(),
) {
  const topic = (id: string) => topics.find((x) => x.id === id);
  const now = id === ALL ? undefined : (topic(id) ?? topic('first') ?? topics[0]);
  return html`<div class="top">
      <h1>Handbook</h1>
      <p class="dim">
        What each page shows, how to use it, how to read it, and what it does not say. All examples are invented.
      </p>
      ${back ? html`<p style="margin:0"><a href="#${back.hash}" data-back>← Back to “${back.title}”</a></p>` : ''}
    </div>
    <label for="hb-search">Search the Handbook</label>
    <input
      id="hb-search"
      type="search"
      data-search
      maxlength="60"
      autocomplete="off"
      placeholder="For example: dividend"
      value="${question}"
    />
    <div id="hb-results">${results(topics, question)}</div>
    ${
      now
        ? html`<p class="hb-all"><a href="#h-${ALL}">All topics</a></p>
            <div class="hb">
              <div role="navigation" class="hb-list" aria-label="Topics">${contents(topics, now)}</div>
              ${card(now, topics, videos.get(now.id))}
            </div>`
        : html`<div role="navigation" class="hb-start" aria-label="Topics">${contents(topics)}</div>`
    }`;
}

/** A click on a word shows its meaning below the text, a second click takes it away */
export function meaning(button: HTMLElement, topics: Topic[]) {
  const place = button.closest('li, p')!;
  const open = button.getAttribute('aria-expanded') === 'true';
  for (const b of place.querySelectorAll('[data-word]')) b.setAttribute('aria-expanded', 'false');
  place.querySelector('.meaning')?.remove();
  if (open) return;
  const w = wordsOf(topics).find((x) => x.word === button.dataset.word);
  if (!w) return;
  button.setAttribute('aria-expanded', 'true');
  const box = document.createElement('span');
  box.className = 'meaning';
  box.setAttribute('role', 'status');
  box.innerHTML = html`<b>${w.word}:</b> ${w.text}`.text;
  place.append(box);
}
