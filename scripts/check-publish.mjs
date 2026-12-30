// Stops publishing if the finished page in dist/ is anything other than the invented demo.
import { readdirSync, readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { builtMediaProblems, foreignEntries } from './media-rules.mjs';
import { publishProblems } from './publish-rules.mjs';

const files = new Map();
const media = new Map();
for (const f of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (f.isDirectory()) continue;
  const path = `${f.parentPath}/${f.name}`;
  const name = relative('dist', path);
  if (/\.(webm|webp)$/.test(name)) media.set(name, readFileSync(path));
  files.set(name, /\.(woff2|webm|webp)$/.test(name) ? '' : readFileSync(path, 'utf8'));
}
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const recordings = read('src/media/list.json');
const problems = [
  ...publishProblems(files, read('demo/data.json')),
  ...builtMediaProblems(media, recordings, ['both', 'demo']),
  ...foreignEntries(files, recordings, ['both', 'demo']),
];
if (problems.length) {
  console.error('Publishing: STOP\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log(`Publishing: ${files.size} files, only the invented demo`);
