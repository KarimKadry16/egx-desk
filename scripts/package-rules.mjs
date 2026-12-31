// What may be in the ZIP for Windows. Kept separate so that it can be tested.
import { createHash } from 'node:crypto';
import { findProblems } from './guard-rules.mjs';
import { builtMediaProblems } from './media-rules.mjs';

export const sha256 = (x) => createHash('sha256').update(x).digest('hex');
/** Files of the program that are copied from the repository without a change */
export const COPIED = /^(local\/(?!start\.)[\w-]+\.ts|local\/icon\.png|src\/(settings|(calc|data)\/[\w-]+)\.ts)$/;
const MADE = [
  /^EGX Desk\.cmd$/,
  /^Guide\.pdf$/,
  /^program\/(node\.exe|package\.json)$/,
  /^program\/licences\/(Node\.js|Cairo font)\.txt$/,
  /^program\/page\/(index\.html|favicon\.svg)$/,
  /^program\/page\/assets\/(index-[\w-]+\.(js|css)|cairo-[a-z-]+-wght-normal-[\w-]+\.woff2)$/,
  /^program\/page\/assets\/[a-z-]+-[\w-]+\.(webm|webp)$/,
];
const NEEDED = ['EGX Desk.cmd', 'Guide.pdf', 'program/node.exe', 'program/licences/Node.js.txt'];
const BINARY = /\.(exe|pdf|png|woff2|webm|webp)$/;

/**
 * @param {Map<string, Buffer>} files
 * @param {{ source: Map<string, Buffer>, node: string, secrets?: string[], media?: object }} known
 * @returns {string[]}
 * files: path in the ZIP to its content; source: path in the repository to its content;
 * media: the list of the recordings (src/media/list.json); node: checksum of node.exe from the checked download; secrets: words from private/ and .env of this computer
 */
export function packageProblems(files, { source, node, secrets = [], media = {} }) {
  const out = [];
  for (const need of [...NEEDED, 'program/local/windows.ts', 'program/page/index.html'])
    if (!files.has(need)) out.push(`missing: ${need}`);
  for (const [path, content] of files) {
    const copied = path.startsWith('program/') && COPIED.test(path.slice(8)) ? path.slice(8) : '';
    if (copied) {
      if (!source.has(copied)) out.push(`not in the public code: ${path}`);
      else if (!Buffer.from(source.get(copied)).equals(content)) out.push(`differs from the public code: ${path}`);
    } else if (!MADE.some((r) => r.test(path))) out.push(`unexpected file: ${path}`);
    for (const word of secrets)
      if (content.includes(word) || path.includes(word)) out.push(`private content in: ${path}`);
    if (!BINARY.test(path)) out.push(...findProblems(path, content.toString('utf8'), null, ''));
  }
  const recorded = new Map([...files].filter(([path]) => /\.(webm|webp)$/.test(path)));
  out.push(...builtMediaProblems(recorded, media, ['both', 'own']));
  const exe = files.get('program/node.exe');
  if (exe && sha256(exe) !== node) out.push('node.exe is not the one from the official download');
  const info = files.get('program/package.json');
  if (info && Object.keys(JSON.parse(info.toString())).sort().join() !== 'private,type,version')
    out.push('package.json contains more than the version');
  return [...new Set(out)];
}

/** Words long enough to recognise private content, from the text files of private/ and from .env */
export const secretWords = (texts) => [...new Set(texts.flatMap((t) => t.match(/[^\s"'=:,{}[\]()<>|`]{16,}/g) ?? []))];
