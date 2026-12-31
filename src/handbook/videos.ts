// The videos and pictures of the Handbook, recorded by GitHub (recording/record.ts).
// A topic without one shows only its texts.
import list from '../media/list.json';

/** A video with its still picture, or only a picture with its description */
export type Video = { still: string } & ({ file: string; seconds: number } | { text: string });
type List = Record<string, { seconds?: number; text?: string }>;

/**
 * `files`: path below src/media to the address in the finished page. Each copy hands over only its own ones,
 * so the public demo does not contain the videos of the private pages.
 */
export function videosOf(files: Record<string, string>, all: List = list) {
  const out = new Map<string, Video>();
  for (const [path, still] of Object.entries(files)) {
    const [, copy, id] = path.match(/(both|demo|own)\/([a-z-]+)\.webp$/) ?? [];
    const known = all[`${copy}/${id}`];
    const file = files[path.replace(/webp$/, 'webm')];
    if (!id || !known) continue;
    if (known.text) out.set(id, { still, text: known.text });
    else if (file && known.seconds) out.set(id, { still, file, seconds: known.seconds });
  }
  return out;
}
