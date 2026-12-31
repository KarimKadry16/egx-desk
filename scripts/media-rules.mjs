// Which videos and pictures may be in the repository. Kept separate so that it can be tested.
import { createHash } from 'node:crypto';

const sha256 = (x) => createHash('sha256').update(x).digest('hex');
/** All videos and pictures of the Handbook together, in bytes */
export const LIMIT = 10e6;
const NAME = /^(both|demo|own)\/[a-z-]+\.(webm|webp)$/;
const START = { webm: '1a45dfa3', webp: '52494646' };

/**
 * files: Map of path in src/media to content; list: src/media/list.json, written by the recording at GitHub.
 * A file that did not come from there has no entry, or another checksum.
 */
export function mediaProblems(files, list) {
  const out = [];
  const known = Object.assign({}, ...Object.values(list).map((x) => x.files));
  for (const [path, content] of files) {
    if (!NAME.test(path)) out.push(`unexpected file: ${path}`);
    else if (!Object.hasOwn(known, path)) out.push(`does not come from the recording: ${path}`);
    else if (sha256(content) !== known[path]) out.push(`was changed after the recording: ${path}`);
    else if (content.subarray(0, 4).toString('hex') !== START[path.split('.').pop()])
      out.push(`is not what its name says: ${path}`);
  }
  for (const path of Object.keys(known)) if (!files.has(path)) out.push(`missing: ${path}`);
  const all = [...files.values()].reduce((a, b) => a + b.length, 0);
  if (all > LIMIT) out.push(`too large: ${(all / 1e6).toFixed(1)} MB, at most ${LIMIT / 1e6} MB`);
  return out;
}

/** The same for a finished page: files is a Map of path to content. Only recordings for this copy, unchanged. */
export function builtMediaProblems(files, list, copies) {
  const known = Object.entries(list)
    .filter(([name]) => copies.includes(name.split('/')[0]))
    .flatMap(([, x]) => Object.values(x.files));
  return [...files]
    .filter(([, content]) => !known.includes(sha256(content)))
    .map(([path]) => `no recording for this copy: ${path}`);
}

/** Entries of the list that belong to other copies. `texts`: Map of path to the text of a finished page. */
export function foreignEntries(texts, list, copies) {
  const foreign = Object.keys(list).filter((name) => !copies.includes(name.split('/')[0]));
  return foreign
    .filter((name) => [...texts.values()].some((t) => t.includes(name)))
    .map((x) => `entry of another copy: ${x}`);
}
