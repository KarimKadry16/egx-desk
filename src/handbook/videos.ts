// The videos of the Handbook, recorded by GitHub (recording/record.ts). A topic without one shows only its texts.
import list from '../media/list.json';

export type Video = { file: string; still: string; seconds: number };
type List = Record<string, { seconds: number }>;

/**
 * `files`: path below src/media to the address in the finished page. Each copy hands over only its own ones,
 * so the public demo does not contain the videos of the private pages.
 */
export function videosOf(files: Record<string, string>, all: List = list) {
  const out = new Map<string, Video>();
  for (const [path, file] of Object.entries(files)) {
    const [, copy, id] = path.match(/(both|demo|own)\/([a-z-]+)\.webm$/) ?? [];
    const still = files[path.replace(/webm$/, 'webp')];
    const known = all[`${copy}/${id}`];
    if (id && still && known) out.set(id, { file, still, seconds: known.seconds });
  }
  return out;
}
