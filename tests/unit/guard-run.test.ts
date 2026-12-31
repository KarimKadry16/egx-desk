// Runs the real guard in a throwaway repository
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let dir = '';
const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
for (const k of Object.keys(env))
  if (/^GIT_(DIR|INDEX_FILE|WORK_TREE|AUTHOR|COMMITTER)/.test(k)) delete (env as any)[k];
const run = (cmd: string, ...args: string[]) => {
  const r = spawnSync(cmd, args, { cwd: dir, env, encoding: 'utf8' });
  return { code: r.status, text: r.stdout + r.stderr };
};
const guard = (...a: string[]) => run('node', 'scripts/guard.mjs', ...a);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'guard-'));
  for (const f of ['scripts', '.githooks', '.gitignore']) cpSync(f, join(dir, f), { recursive: true });
  run('git', 'init', '-q');
  run('git', 'config', 'user.name', 'Test');
  run('git', 'config', 'user.email', '1+test@users.noreply.github.com');
  run('git', 'config', 'core.hooksPath', '.githooks');
  run('git', 'add', '.');
});
// Each test starts several programs, which takes long on a busy computer
vi.setConfig({ testTimeout: 30_000 });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

it('accepts a clean commit', () => {
  expect(run('git', 'commit', '-m', 'ok').code).toBe(0);
  expect(guard('--history').code).toBe(0);
});
it('stops when the hook is switched off', () => {
  run('git', 'config', '--unset', 'core.hooksPath');
  expect(guard()).toMatchObject({ code: 1, text: expect.stringContaining('switched off') });
});
it('the hook blocks a commit with a private file, even if it was added by force', () => {
  writeFileSync(join(dir, '.env'), 'X=1');
  run('git', 'add', '-f', '.env');
  expect(run('git', 'commit', '-m', 'bad').text).toContain('must stay private');
  expect(run('git', 'log').code).not.toBe(0);
});
it('the hook blocks a commit with a normal email address', () => {
  run('git', 'config', 'user.email', 'me@private.invalid');
  expect(run('git', 'commit', '-m', 'bad').text).toContain('anonymous');
  expect(run('git', 'log').code).not.toBe(0);
});
it('the hook also reads the commit message', () => {
  const key = 'ghp_' + 'a1'.repeat(18);
  expect(run('git', 'commit', '-m', 'message with ' + key).text).toContain('looks like a key');
  expect(run('git', 'log').code).not.toBe(0);
});
it('finds a private address in the history', () => {
  run('git', '-c', 'core.hooksPath=/dev/null', '-c', 'user.email=me@private.invalid', 'commit', '-m', 'old');
  expect(guard('--history').text).toContain('not anonymous');
});
