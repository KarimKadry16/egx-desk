// One encrypted file with the private data of this copy, and the way back
import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import type { Settings } from '../src/state.ts';
import { cairo } from './calendar.ts';
import type { Store } from './store.ts';
import type { BackupContents, BackupStatus } from './types.ts';

export const REMIND_DAYS = 30;
export const PASSWORD_MIN = 12;
/** Largest backup file that is opened */
export const BACKUP_MAX = 600e6;
/** Beginning of every backup file. The number changes if the form of the file ever changes. */
const MARK = Buffer.from('EGX Desk backup 1\n');
const [SALT, IV, TAG] = [16, 12, 16];
const START = MARK.length + SALT + IV + TAG;
const zip = promisify(gzip);
const unzip = promisify(gunzip) as (b: Buffer, o: { maxOutputLength: number }) => Promise<Buffer>;

export type Files = Map<string, Buffer>;
/** Its text is shown on the page */
export class BackupError extends Error {}

/** Slow on purpose, so that nobody can try many passwords */
const keyOf = (password: string, salt: Buffer) =>
  new Promise<Buffer>((done, fail) =>
    scrypt(password.normalize('NFC'), salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 }, (e, key) =>
      e ? fail(e) : done(key),
    ),
  );

/** Only simple paths inside the private folder: no way out, no hidden file */
export const goodPath = (path: string) =>
  path.length < 300 &&
  path.split('/').every((p) => /^[^\\/:*?"<>|\u0000-\u001f]+$/.test(p) && !p.startsWith('.') && !/[. ]$/.test(p));

export async function pack(files: Files, password: string, made: string): Promise<Buffer> {
  const list = [...files].map(([path, x]) => [path, x.length] as const);
  const head = Buffer.from(JSON.stringify({ made, files: list }));
  const size = Buffer.alloc(4);
  size.writeUInt32BE(head.length);
  const plain = await zip(Buffer.concat([size, head, ...files.values()]), { level: 1 });
  const [salt, iv] = [randomBytes(SALT), randomBytes(IV)];
  const cipher = createCipheriv('aes-256-gcm', await keyOf(password, salt), iv);
  cipher.setAAD(MARK);
  const body = [cipher.update(plain), cipher.final()];
  return Buffer.concat([MARK, salt, iv, cipher.getAuthTag(), ...body]);
}

export async function unpack(file: Buffer, password: string): Promise<{ made: string; files: Files }> {
  if (file.length < START || !file.subarray(0, MARK.length).equals(MARK))
    throw new BackupError('This is not a backup file of EGX Desk, or it comes from another version.');
  const part = (from: number, n: number) => file.subarray(MARK.length + from, MARK.length + from + n);
  const cipher = createDecipheriv('aes-256-gcm', await keyOf(password, part(0, SALT)), part(SALT, IV));
  cipher.setAAD(MARK);
  cipher.setAuthTag(part(SALT + IV, TAG));
  let plain: Buffer;
  try {
    plain = Buffer.concat([cipher.update(file.subarray(START)), cipher.final()]);
  } catch {
    throw new BackupError('The password is wrong, or the file is damaged.');
  }
  const all = await unzip(plain, { maxOutputLength: 2 * BACKUP_MAX });
  let at = 4 + all.readUInt32BE(0);
  const head = JSON.parse(all.toString('utf8', 4, at)) as { made: string; files: [string, number][] };
  const files: Files = new Map();
  for (const [path, size] of head.files) {
    if (!goodPath(path)) throw new BackupError('This backup contains a file name that is not allowed.');
    files.set(path, all.subarray(at, (at += size)));
  }
  if (at !== all.length) throw new BackupError('This backup is not complete.');
  return { made: head.made, files };
}

const json = <T>(files: Files, path: string): T | undefined => {
  const x = files.get(path);
  return x && JSON.parse(x.toString());
};
/** What the owner sees before restoring */
export function contents({ made, files }: { made: string; files: Files }, store: Store): BackupContents {
  const s = json<Partial<Settings>>(files, 'local/settings.json') ?? {};
  const count = (list: unknown[]) => list.length;
  const trades = Object.values(s.trades ?? {});
  const days = [...files]
    .filter(([p]) => p.startsWith('local/prices/'))
    .map(([, x]) => (JSON.parse(x.toString()).rows ?? []).at(-1)?.[0] ?? '');
  return {
    made,
    files: files.size,
    companies: store.tickersIn(files.get('watchlist.md')?.toString() ?? '').length,
    purchases: trades.reduce((a, t) => a + count(t.buy ?? []), 0) + count(s.metals ?? []),
    dividends: trades.reduce((a, t) => a + count(t.div ?? []), 0),
    sales: trades.reduce((a, t) => a + count(t.sell ?? []), 0),
    prices: days.reduce((a, b) => (a > b ? a : b), ''),
    different: store.differentFiles(files).length,
  };
}

/** Makes the file and opens it once more, so that a faulty backup is never handed over */
export async function makeBackup(store: Store, password: unknown, now: Date) {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN || password.length > 200)
    throw new BackupError(`Please choose a password with at least ${PASSWORD_MIN} characters.`);
  const files = store.backupFiles();
  const file = await pack(files, password, now.toISOString());
  const again = (await unpack(file, password)).files;
  if (again.size !== files.size || [...files].some(([p, x]) => !again.get(p)?.equals(x)))
    throw new BackupError('The backup could not be read again, so it was not saved.');
  return {
    file,
    name: `EGX-Desk-backup-${cairo(now).day}.egxbackup`,
    checksum: createHash('sha256').update(file).digest('hex'),
    count: files.size,
  };
}

/** On the first page: how old the last backup is */
export function backupStatus(store: Store, now: Date): BackupStatus {
  const { last, restored } = store.backupNote();
  const days = last ? Math.floor((+now - Date.parse(last)) / 864e5) : undefined;
  const something = !!store.settings() || store.watchlist().length > 0;
  return {
    ...(last ? { last, days } : {}),
    ...(restored ? { restored } : {}),
    due: days === undefined ? something : days >= REMIND_DAYS,
  };
}
