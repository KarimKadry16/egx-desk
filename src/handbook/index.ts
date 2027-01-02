// Order, search and the marks inside the texts of the Handbook
import type { Chapter, Topic, Word } from './types';

const ORDER =
  'start first prices live today notices news stock check file year splits value opinions levels technical summary groups compare find gems markets cycle whatif signals reserve planner inflation portfolio worth sales diary metals share iphone backup autostart privacy problems words'.split(
    ' ',
  );
export const CHAPTERS: Chapter[] = [
  'Start',
  'My companies',
  'Compare and judge',
  'My money',
  'Privacy and help',
  'Words',
];

/** The topics this copy really has: every page they explain must exist */
export const available = (topics: Topic[], pages: string[]) =>
  topics
    .filter((x) => x.pages.every((p) => pages.includes(p)))
    .sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));

export const topicOf = (topics: Topic[], page: string) => topics.find((x) => x.pages.includes(page));

/** The words of this copy, from its glossary */
export const wordsOf = (topics: Topic[]) => topics.find((x) => x.words)?.words ?? [];

/** All texts of a topic, without its title */
export const textsOf = (x: Topic) => [
  ...[x.what, ...x.steps, ...x.read, ...x.not],
  ...(x.more ?? []).flatMap((m) => [m.title, ...m.list]),
];

const plain = (s: string) => s.replace(/\*\*/g, '');
const simple = (s: string) => s.toLowerCase().replace(/[’']/g, '').normalize('NFD').replace(/\p{M}/gu, '');
const letters = (s: string) => simple(s).replace(/[^\p{L}\p{N}]/gu, '');

export type Hit = { topic: Topic; text: string };
/** Every word of the question must begin a word of the topic. Titles come first. */
export function search(topics: Topic[], question: string): { words: Word[]; hits: Hit[] } {
  const parts = simple(question)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  if (!parts.length) return { words: [], hits: [] };
  const begins = (text: string, part: string) =>
    (' ' + simple(text).replace(/[^\p{L}\p{N}]+/gu, ' ')).includes(' ' + part);
  const all = (text: string) => parts.every((p) => begins(text, p));
  // “pe” is meant as P/E, not as the beginning of “per”
  const known = wordsOf(topics);
  const same = known.filter((w) => letters(w.word) === letters(question));
  const words = same.length ? same : known.filter((w) => all(w.word));
  const hits = topics.flatMap((topic) => {
    // The words themselves are shown above the topics
    const texts = topic.id === 'words' ? [topic.what] : textsOf(topic).map(plain);
    if (!all([topic.title, ...texts].join(' '))) return [];
    const count = (s: string) => parts.filter((p) => begins(s, p)).length;
    const best = texts.reduce((a, b) => (count(b) > count(a) ? b : a), count(topic.title) ? topic.what : '');
    return [{ topic, text: best || topic.what, title: count(topic.title) }];
  });
  return { words, hits: hits.sort((a, b) => b.title - a.title).map(({ topic, text }) => ({ topic, text })) };
}

export type Piece = { text: string; bold: boolean; word?: Word };
/** What to look for in a text: made once for each list of words */
const made = new WeakMap<Word[], { names: Map<string, Word>; pattern: RegExp }>();
function marksOf(words: Word[]) {
  const known = made.get(words);
  if (known) return known;
  const names = new Map(words.flatMap((w) => [w.word, ...(w.also ?? [])].map((x) => [x.toLowerCase(), w] as const)));
  // The longest first, so that “price index” is not found as “index”
  const list = [...names.keys()].sort((a, b) => b.length - a.length).map((x) => x.replace('/', '\\/'));
  const x = { names, pattern: new RegExp(`(?<![\\w-])(${list.join('|') || '(?!)'})(?![\\w-])`, 'gi') };
  made.set(words, x);
  return x;
}
/** Cuts a text at **bold** and at the words of the glossary. Each word is marked once in a topic (`seen`). */
export function pieces(text: string, seen: Set<Word> | null, words: Word[]): Piece[] {
  const { names, pattern } = marksOf(words);
  return text.split('**').flatMap((part, i) => {
    const bold = i % 2 === 1;
    if (bold || !seen) return part ? [{ text: part, bold }] : [];
    const out: Piece[] = [];
    let from = 0;
    for (const m of part.matchAll(pattern)) {
      const word = names.get(m[0].toLowerCase())!;
      // Not inside the name of a button
      const before = part.slice(0, m.index);
      const quoted = before.lastIndexOf('“') > before.lastIndexOf('”');
      if (seen.has(word) || quoted) continue;
      seen.add(word);
      out.push({ text: before.slice(from), bold }, { text: m[0], bold, word });
      from = m.index + m[0].length;
    }
    return [...out, { text: part.slice(from), bold }].filter((x) => x.text);
  });
}
