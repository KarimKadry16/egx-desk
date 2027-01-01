// Stops private content from entering this public repository.
//   node scripts/guard.mjs            all files Git would track (also used on GitHub)
//   node scripts/guard.mjs --staged   what the next commit contains (before every commit)
//   node scripts/guard.mjs --text F   one text: commit message or pull request text
//   node scripts/guard.mjs --dist     the finished page in dist/ (before publishing)
//   node scripts/guard.mjs --history  every version of every file and all commit messages
// On the owner's computer it also compares against the files in private/.
// It prints where something was found, never the full text that was found.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { findProblems, localEntries, privateLinks, localPrices, privateTerms, watchlistTerms } from './guard-rules.mjs';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
const list = (s) => s.split('\0').filter(Boolean);
const mode = process.argv[2] ?? '--files';
const problems = [];

const probes = ['private/index.html', '.env', 'node_modules/x'];
let ignored = '';
try {
  ignored = git('check-ignore', '--no-index', ...probes);
} catch {
  // git reports an error when nothing is ignored
}
for (const p of probes) if (!ignored.split('\n').includes(p)) problems.push(`${p} is not ignored`);

let hooks = '';
try {
  hooks = git('config', 'core.hooksPath').trim();
} catch {
  // git reports an error when the setting is missing
}
if (hooks !== '.githooks') problems.push('the commit guard is switched off. Run: npm run prepare');

const mockup = new URL('../private/index.html', import.meta.url);
const handoff = new URL('../private/EGX_DESK_HANDOFF.md', import.meta.url);
const hasPrivate = existsSync(mockup) && existsSync(handoff);
const terms = hasPrivate ? privateTerms(readFileSync(mockup, 'utf8'), readFileSync(handoff, 'utf8')) : null;
if (terms) {
  // Without the list the guard could not protect it, so a missing file stops the commit
  const watchlist = new URL('../private/watchlist.md', import.meta.url);
  if (existsSync(watchlist)) terms.watchlist = watchlistTerms(readFileSync(watchlist, 'utf8'));
  else problems.push('private/watchlist.md is missing, so it cannot be protected');
  const local = new URL('../private/local/', import.meta.url);
  const json = (name) => JSON.parse(readFileSync(new URL(name, local), 'utf8'));
  if (existsSync(new URL('prices/', local)))
    terms.local = localPrices(
      readdirSync(new URL('prices/', local))
        .filter((f) => f.endsWith('.json'))
        .map((f) => json('prices/' + f)),
    );
  const optional = (name) => (existsSync(new URL(name, local)) ? json(name) : null);
  const own = localEntries(optional('settings.json'), optional('figures.json'));
  terms.holdings.push(...own.holdings);
  terms.metals = own.metals;
  terms.cash = own.cash;
  terms.diary = own.diary;
  for (const x of own.figures) terms.figures.add(x);
  terms.links = privateLinks(
    optional('analysts.json'),
    optional('growth.json'),
    optional('profiles.json'),
    optional('news.json'),
  );
  if (existsSync(new URL('symbols.json', local))) {
    const names = json('symbols.json');
    for (const t of terms.watchlist ?? []) if (names[t]) terms.names.add(names[t]);
  }
}
let email = '';
try {
  email = git('config', '--global', 'user.email').trim();
} catch {
  // no global address set, as on GitHub
}
if (email.endsWith('noreply.github.com')) email = '';

const check = (name, text) => problems.push(...findProblems(name, text, terms, email));
let count = 0;
if (mode === '--staged') {
  for (const f of list(git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'))) {
    check(f, git('show', ':' + f));
    count++;
  }
  const author = git('var', 'GIT_AUTHOR_IDENT');
  if (!author.includes('noreply.github.com>')) problems.push('the commit address is not the anonymous GitHub address');
} else if (mode === '--text') {
  check('text', readFileSync(process.argv[3], 'utf8'));
  count++;
} else if (mode === '--dist') {
  for (const f of readdirSync('dist', { recursive: true, withFileTypes: true })) {
    if (!f.isFile() || f.name.endsWith('.woff2')) continue;
    const path = `${f.parentPath}/${f.name}`;
    check(path, readFileSync(path, 'utf8'));
    count++;
  }
} else if (mode === '--history') {
  for (const line of git('log', '--all', '--format=%h %ae %ce').split('\n').filter(Boolean)) {
    const [hash, ...addresses] = line.split(' ');
    if (!addresses.every((a) => /(^|[@.])noreply\.github\.com$|^noreply@github\.com$/.test(a)))
      problems.push(`commit ${hash} uses an address that is not anonymous`);
  }
  for (const line of git('rev-list', '--all', '--objects').split('\n').filter(Boolean)) {
    const [hash, ...path] = line.split(' ');
    const type = git('cat-file', '-t', hash).trim();
    if (type === 'tree') continue;
    check(path.join(' ') || `${type} ${hash.slice(0, 7)}`, git('cat-file', '-p', hash));
    count++;
  }
} else {
  for (const f of new Set(list(git('ls-files', '-z', '--cached', '--others', '--exclude-standard')))) {
    if (!existsSync(f)) continue;
    check(f, readFileSync(f, 'utf8'));
    count++;
  }
}

if (problems.length) {
  console.error('Guard: STOP\n- ' + [...new Set(problems)].join('\n- '));
  process.exit(1);
}
console.log(
  `Guard: ${count} items clean${hasPrivate ? ', compared with private/' : ' (basic checks only, no private/ folder here)'}`,
);
