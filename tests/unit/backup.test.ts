import { backupDue, filesText, restoreView } from '../../src/views/backup.ts';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { backupStatus, contents, goodPath, makeBackup, pack, unpack } from '../../local/backup.ts';
import { Login, macFile, windowsFile } from '../../local/login.ts';
import { Store } from '../../local/store.ts';

vi.setConfig({ testTimeout: 30_000 });
const KEY = 'invented.key.123';
const PASSWORD = 'an invented password ä';
const NOW = new Date('2026-12-30T20:00:00Z');
const place = () => mkdtempSync(join(tmpdir(), 'egx-'));
const put = (dir: string, files: Record<string, string>) => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
};
const FILES = {
  'watchlist.md': '# List\n- XAAA\n- XBBB\n',
  'local/settings.json': JSON.stringify({
    trades: { XAAA: { buy: [{ d: '2026-03-02', n: 10, p: 5 }], div: [{ d: '2026-05-04', a: 3 }] } },
  }),
  'local/prices/XAAA.json': JSON.stringify({ rows: [['2026-12-29', 1, 1, 1, 1, 1]] }),
  'local/requests.json': JSON.stringify([{ day: '2026-12-29', at: '2026-12-29T17:00:00Z', name: 'old', status: 200 }]),
  'notes/plan ä.md': 'invented',
};
const LEFT = {
  'local/iphone.json': '{"fingerprint":"x"}',
  'local/iphone/key.pem': 'secret',
  'local/backup.json': '{}',
  'local/backup/before-restore-2026/watchlist.md': 'old',
  'gems/reports/XAAA/report.txt': 'large',
  'reports/a.txt': 'large',
  '.hidden': 'x',
  'local/news.json.new': 'half',
};
function filled(env = '') {
  const dir = place();
  put(dir, { ...FILES, ...LEFT });
  const file = env || join(dir, 'key.env');
  writeFileSync(file, `EODHD_API_KEY=${KEY}\n`);
  return new Store(dir, file);
}

describe('backup', () => {
  it('contains the own data, but no key, no access of the iPhone and no reports', () => {
    expect([...filled().backupFiles().keys()].sort()).toEqual(Object.keys(FILES).sort());
  });
  it('is never made if the key is in one of the files, or if a file is damaged', () => {
    const a = filled();
    put(a.dir, { 'notes.md': `my key is ${KEY}` });
    expect(() => a.backupFiles()).toThrow('contains your EODHD key');
    const b = filled();
    put(b.dir, { 'local/checks.json': '{"half' });
    expect(() => b.backupFiles()).toThrow('is damaged');
  });
  it('can be put back on another computer, byte for byte', async () => {
    const from = filled();
    const { file, name, count } = await makeBackup(from, PASSWORD, NOW);
    expect([name, count]).toEqual(['EGX-Desk-backup-2026-12-30.egxbackup', 5]);
    for (const word of ['XAAA', 'invented', 'watchlist', KEY]) expect(file.includes(word), word).toBe(false);
    const to = new Store(place(), 'no file');
    const found = await unpack(file, PASSWORD);
    expect(contents(found, to)).toEqual({
      ...{ made: NOW.toISOString(), files: 5, companies: 2, purchases: 1, dividends: 1, sales: 0 },
      ...{ prices: '2026-12-29', different: 5 },
    });
    expect(to.restoreFiles(found.files, NOW)).toEqual({ changed: 5, kept: '' });
    const { 'local/requests.json': _list, ...same } = FILES;
    for (const [path, text] of Object.entries(same)) expect(readFileSync(join(to.dir, path), 'utf8')).toBe(text);
    expect(to.requests()).toEqual(from.requests());
    expect(to.watchlist()).toEqual(['XAAA', 'XBBB']);
  });
  it('keeps what it replaces, newer files, and today’s requests', async () => {
    const store = filled();
    const { file } = await makeBackup(store, PASSWORD, NOW);
    put(store.dir, { 'watchlist.md': '- XCCC\n', 'local/growth.json': '{}' });
    const used = { day: '2026-12-31', at: '2026-12-31T17:00:00Z', name: 'new', status: 200 };
    store.saveRequests([...store.requests(), used]);
    const { files } = await unpack(file, PASSWORD);
    const { changed, kept } = store.restoreFiles(files, NOW);
    // The list of requests is already the complete one
    expect(changed).toBe(1);
    expect(readFileSync(join(kept, 'watchlist.md'), 'utf8')).toBe('- XCCC\n');
    expect(store.watchlist()).toEqual(['XAAA', 'XBBB']);
    expect(existsSync(join(store.dir, 'local/growth.json'))).toBe(true);
    expect(store.requests().map((x) => x.name)).toEqual(['old', 'new']);
    expect(store.key()).toBe(KEY);
    expect(readFileSync(join(store.dir, 'local/iphone/key.pem'), 'utf8')).toBe('secret');
    expect(readdirSync(store.dir, { recursive: true }).filter((f) => String(f).endsWith('.new'))).toEqual([
      join('local', 'news.json.new'),
    ]);
  });
  it('changes nothing if one file cannot be written', async () => {
    const store = filled();
    // A folder stands where the second file belongs
    mkdirSync(join(store.dir, 'zz.md.new'));
    const files = new Map([
      ['watchlist.md', Buffer.from('- XDDD\n')],
      ['zz.md', Buffer.from('x')],
    ]);
    expect(() => store.restoreFiles(files, NOW)).toThrow();
    expect(store.watchlist()).toEqual(['XAAA', 'XBBB']);
    expect(existsSync(join(store.dir, 'watchlist.md.new'))).toBe(false);
  });
  it('refuses a wrong password, a changed or cut file, and other files', async () => {
    const file = await pack(new Map([['a.md', Buffer.from('x')]]), PASSWORD, 'now');
    await expect(unpack(file, PASSWORD + 'x')).rejects.toThrow('The password is wrong, or the file is damaged.');
    const changed = Buffer.from(file);
    changed[changed.length - 1]! ^= 1;
    await expect(unpack(changed, PASSWORD)).rejects.toThrow('damaged');
    await expect(unpack(file.subarray(0, -3), PASSWORD)).rejects.toThrow('damaged');
    for (const x of [Buffer.alloc(0), Buffer.from('EGX'), Buffer.alloc(500)])
      await expect(unpack(x, PASSWORD)).rejects.toThrow('not a backup file');
    // Two files with the same content and password are different
    expect((await pack(new Map([['a.md', Buffer.from('x')]]), PASSWORD, 'now')).equals(file)).toBe(false);
  });
  it('never writes outside the private folder, also not to the key', async () => {
    for (const path of ['../x', 'a/../../x', '/etc/x', 'C:/x', 'a\\..\\x', '.env', 'a/.ssh/x', 'a//b', '', 'a.', 'x\n'])
      expect(goodPath(path), path).toBe(false);
    for (const path of Object.keys(FILES)) expect(goodPath(path), path).toBe(true);
    await expect(unpack(await pack(new Map([['../x', Buffer.from('x')]]), PASSWORD, 'now'), PASSWORD)).rejects.toThrow(
      'not allowed',
    );
    const store = filled();
    store.restoreFiles(
      new Map([...['key.env', 'local/iphone.json'].map((p) => [p, Buffer.from('bad')] as const)]),
      NOW,
    );
    expect(store.key()).toBe(KEY);
    expect(readFileSync(join(store.dir, 'local/iphone.json'), 'utf8')).toBe(LEFT['local/iphone.json']);
  });
  it('needs a long password', async () => {
    for (const x of ['', 'short', undefined, 12, 'x'.repeat(201)])
      await expect(makeBackup(filled(), x, NOW)).rejects.toThrow('at least 12 characters');
  });
  it('reminds after 30 days, and at the start only if there is something to lose', () => {
    const store = filled();
    expect(backupStatus(store, NOW)).toEqual({ due: true });
    expect(backupStatus(new Store(place(), 'no file'), NOW).due).toBe(false);
    store.noteBackup({ last: NOW.toISOString() });
    const later = (days: number) => backupStatus(store, new Date(+NOW + days * 864e5));
    expect([later(0).due, later(29.9).due, later(30).due]).toEqual([false, false, true]);
    expect(later(34).days).toBe(34);
  });
});

describe('start at sign-in', () => {
  it('is off at first, writes one file and takes only this one away', () => {
    const dir = join(place(), 'a', 'b');
    const file = join(dir, 'start.txt');
    const login = new Login(file, 'text');
    expect(login.status()).toEqual({ possible: true, on: false });
    expect(existsSync(dir)).toBe(false);
    login.set(true);
    writeFileSync(join(dir, 'other.txt'), 'x');
    expect(login.status()).toEqual({ possible: true, on: true });
    expect(new Login(file, 'moved').status()).toEqual({ possible: true, on: true, other: true });
    login.set(false);
    expect(readdirSync(dir)).toEqual(['other.txt']);
    expect(new Login().status()).toEqual({ possible: false, on: false });
    expect(new Login().set(true)).toContain('not possible');
  });
  it('opens the same file as a double-click, also in folders with special names', () => {
    expect(macFile('/Users/a/R&D <x>/EGX Desk.command')).toContain(
      '<string>/Users/a/R&amp;D &lt;x&gt;/EGX Desk.command</string>',
    );
    expect(windowsFile('C:\\100% مجلد\\EGX Desk.cmd')).toBe(
      '@echo off\r\nchcp 65001 >nul\r\nstart "EGX Desk" /min "C:\\100%% مجلد\\EGX Desk.cmd"\r\n',
    );
  });
});

it('the reminder says “since then” only when there is an older backup', () => {
  const text = (x: object) =>
    String((backupDue({ due: true, ...x } as never) as { text: string }).text)
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ');
  expect(text({})).toContain('everything you entered is lost.');
  expect(text({ last: '2026-11-01T10:00:00Z', days: 60 })).toContain('everything you entered since then is lost.');
});

it('the page counts one file as “1 file”', () => {
  expect([filesText(1), filesText('1'), filesText(2), filesText(0)]).toEqual([
    '1 file',
    '1 file',
    '2 files',
    '0 files',
  ]);
  const x = {
    ...{ made: NOW.toISOString(), files: 28, companies: 2, purchases: 1 },
    dividends: 1,
    sales: 0,
    prices: '',
  };
  const text = (different: number) => restoreView({ ...x, different }).text.replace(/\s+/g, ' ');
  expect(text(1)).toContain('1 of 28 files is different here or missing. It gets the content');
  expect(text(2)).toContain('2 of 28 files are different here or missing. They get the content');
});
