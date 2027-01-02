// The Handbook: one topic for each part of EGX Desk
/** The owner's Mac, the copy for another person on Windows, or the public demo */
export type Copy = 'mac' | 'windows' | 'demo';
export type Chapter = 'Start' | 'My companies' | 'Compare and judge' | 'My money' | 'Privacy and help' | 'Words';

/**
 * Texts: **bold** and “name of a button or part of the page”. A test checks that everything in “ ” really exists.
 * Companies and amounts are always invented.
 */
export type Topic = {
  id: string;
  title: string;
  chapter: Chapter;
  /** The pages it explains. A copy without one of them does not show the topic. The first topic of a page gets its “?”. */
  pages: string[];
  what: string;
  steps: string[];
  read: string[];
  not: string[];
  /** Parts that only some topics have */
  more?: { title: string; list: string[] }[];
  /** Only the glossary: the words of this copy, which the other topics explain with a click */
  words?: Word[];
};

export type Word = { word: string; also?: string[]; text: string };
