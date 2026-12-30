// The copy for another person on Windows.
//   node scripts/windows-package.mjs stage DIR   the program folder without Node.js, for the tests
//   node scripts/windows-package.mjs zip DIR     the finished ZIP. Runs only on GitHub, from the public code.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { build } from 'vite';
import { COPIED, packageProblems, secretWords, sha256 } from './package-rules.mjs';

const [, , mode, folder] = process.argv;
if (!['stage', 'zip'].includes(mode) || !folder) throw new Error('Usage: windows-package.mjs stage|zip DIR');
if (mode === 'zip' && process.env.GITHUB_ACTIONS !== 'true') {
  console.error('The ZIP is only built by GitHub, never on a computer with private data.');
  process.exit(1);
}
const dir = resolve(folder);
const git = (...a) => execFileSync('git', a, { maxBuffer: 1 << 28 });
const ROOT = join(dir, 'EGX Desk');
const put = (path, content) => {
  mkdirSync(dirname(join(ROOT, path)), { recursive: true });
  writeFileSync(join(ROOT, path), content);
};
const readAll = (folder) =>
  new Map(
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => join(f.parentPath, f.name))
      .map((path) => [relative(folder, path).split(sep).join('/'), readFileSync(path)]),
  );

// Only files that Git knows, in the version that Git knows. private/ and .env are never among them.
const source = new Map(
  git('ls-files', '-z')
    .toString()
    .split('\0')
    .filter((f) => COPIED.test(f))
    .map((f) => [f, git('show', ':' + f)]),
);
rmSync(ROOT, { recursive: true, force: true });
for (const [path, content] of source) put('program/' + path, content);
await build({ mode: 'own', logLevel: 'error', build: { outDir: join(dir, 'page'), emptyOutDir: true } });
cpSync(join(dir, 'page'), join(ROOT, 'program', 'page'), { recursive: true });
rmSync(join(dir, 'page'), { recursive: true });
const { version } = JSON.parse(git('show', ':package.json').toString());
put('program/package.json', JSON.stringify({ private: true, type: 'module', version }) + '\n');
put('program/licences/Cairo font.txt', readFileSync('node_modules/@fontsource-variable/cairo/LICENSE'));
put('EGX Desk.cmd', git('show', ':windows/EGX Desk.cmd').toString().replace(/\r?\n/g, '\r\n'));
if (mode === 'stage') process.exit(0);

// The official Node.js. Its checksum is compared with the published list and with the one reviewed in this repository.
const wanted = JSON.parse(git('show', ':windows/node.json').toString());
const from = `https://nodejs.org/dist/v${wanted.version}/`;
const load = async (file) => {
  const r = await fetch(from + file, { redirect: 'error' });
  if (!r.ok) throw new Error(`${file}: error ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
};
const published = (await load('SHASUMS256.txt'))
  .toString()
  .split('\n')
  .find((l) => l.endsWith('  ' + wanted.file))
  ?.split(' ')[0];
const archive = await load(wanted.file);
if (published !== wanted.sha256 || sha256(archive) !== published)
  throw new Error('The checksum of Node.js does not fit. Nothing is built.');
console.log(`Node.js ${wanted.version}: checksum ${published} fits the published one.`);
const TAR = join(process.env.SystemRoot, 'System32', 'tar.exe');
writeFileSync(join(dir, 'node.zip'), archive);
const inside = wanted.file.replace('.zip', '');
execFileSync(TAR, ['-xf', 'node.zip', `${inside}/node.exe`, `${inside}/LICENSE`], { cwd: dir });
const exe = readFileSync(join(dir, inside, 'node.exe'));
put('program/node.exe', exe);
put('program/licences/Node.js.txt', readFileSync(join(dir, inside, 'LICENSE')));
put('Guide.pdf', readFileSync(join(dir, 'Guide.pdf')));

const name = `EGX-Desk-Windows-${version}.zip`;
execFileSync(TAR, ['-a', '-c', '-f', name, 'EGX Desk'], { cwd: dir });
// What is checked is the finished ZIP, unpacked again
const again = join(dir, 'unpacked');
mkdirSync(again, { recursive: true });
execFileSync(TAR, ['-xf', join('..', name)], { cwd: again });
const texts = [
  ...(existsSync('.env') ? [readFileSync('.env', 'utf8')] : []),
  ...(existsSync('private') ? [...readAll('private').values()].map(String) : []),
];
const files = readAll(join(again, 'EGX Desk'));
const problems = packageProblems(files, {
  ...{ source, node: sha256(exe), secrets: secretWords(texts) },
  media: JSON.parse(git('show', ':src/media/list.json').toString()),
});
if (readdirSync(again).length !== 1) problems.push('more than one folder in the ZIP');
if (problems.length) {
  rmSync(join(dir, name));
  console.error('Windows ZIP: STOP\n- ' + problems.join('\n- '));
  process.exit(1);
}
const sum = sha256(readFileSync(join(dir, name)));
writeFileSync(join(dir, 'checksum.txt'), sum + '\n');
for (const [path, content] of [...files].sort()) console.log(String(content.length).padStart(10), path);
console.log(`\n${name}: ${files.size} files, only public code, the guide and Node.js.\nSHA-256 ${sum}`);
