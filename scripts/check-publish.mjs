// Stops publishing if the finished page in dist/ is anything other than the invented demo.
import { readdirSync, readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { publishProblems } from './publish-rules.mjs';

const files = new Map();
for (const f of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (f.isDirectory()) continue;
  const path = `${f.parentPath}/${f.name}`;
  files.set(relative('dist', path), f.name.endsWith('.woff2') ? '' : readFileSync(path, 'utf8'));
}
const problems = publishProblems(files, JSON.parse(readFileSync('demo/data.json', 'utf8')));
if (problems.length) {
  console.error('Publishing: STOP\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log(`Publishing: ${files.size} files, only the invented demo`);
