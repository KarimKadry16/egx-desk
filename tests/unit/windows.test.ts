import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Eodhd } from '../../local/eodhd.ts';
import { saveKey } from '../../local/key.ts';
import { localServer } from '../../local/server.ts';
import { Store } from '../../local/store.ts';
import { isNewer, Update } from '../../local/update.ts';
import { packageProblems, secretWords, sha256 } from '../../scripts/package-rules.mjs';
import { KEY, world } from '../local/world.ts';

describe('the ZIP contains only public code, Node.js and the guide', () => {
  const buf = (x: string) => Buffer.from(x);
  const source = new Map([
    ['local/windows.ts', buf('start')],
    ['local/store.ts', buf('store')],
    ['src/calc/prices.ts', buf('prices')],
  ]);
  const good = () =>
    new Map([
      ['EGX Desk.cmd', buf('@echo off')],
      ['Guide.pdf', buf('%PDF')],
      ['program/node.exe', buf('node')],
      ['program/package.json', buf('{"private":true,"type":"module","version":"1.0.0"}')],
      ['program/licences/Node.js.txt', buf('licence')],
      ['program/page/index.html', buf('<p>')],
      ['program/page/assets/index-Ab_1.js', buf('page')],
      ...[...source].map(([k, v]) => ['program/' + k, v] as [string, Buffer]),
    ]);
  const secrets = secretWords(['EODHD_API_KEY=INVENTED-PRIVATE-KEY-0001', '{"hold":"INVENTED-PRIVATE-HOLDINGS"}']);
  const check = (files: Map<string, Buffer>) => packageProblems(files, { source, node: sha256(buf('node')), secrets });

  it('accepts the finished folder', () => expect(check(good())).toEqual([]));
  it.each([
    '.env',
    'key.env',
    'program/.env',
    'private/watchlist.md',
    'program/private/local/settings.json',
    'program/local/settings.json',
    'program/local/prices/XAAA.json',
    'program/local/pictures/XAAA/a.png',
    'program/page/figures.json',
    'watchlist.md',
  ])('stops at %s', (path) => {
    expect(check(good().set(path, buf('x')))).toContain(`unexpected file: ${path}`);
  });
  it('stops at private words, also inside an allowed file, and at every key', () => {
    for (const word of ['INVENTED-PRIVATE-KEY-0001', 'INVENTED-PRIVATE-HOLDINGS'])
      for (const path of ['program/page/index.html', 'Guide.pdf', 'program/page/assets/index-Ab_1.js'])
        expect(check(good().set(path, buf('a ' + word + ' b')))).toEqual([`private content in: ${path}`]);
    const key = ['api_token', '"abcdefgh12345678"'].join(' = ').replace('api_token', 'token');
    expect(check(good().set('program/page/index.html', buf(key)))).toHaveLength(1);
  });
  it('stops at changed or unknown code, another Node.js and missing parts', () => {
    expect(check(good().set('program/local/store.ts', buf('other')))).toEqual([
      'differs from the public code: program/local/store.ts',
    ]);
    expect(check(good().set('program/local/new.ts', buf('x')))).toEqual([
      'not in the public code: program/local/new.ts',
    ]);
    expect(check(good().set('program/node.exe', buf('other')))).toHaveLength(1);
    const files = good();
    files.delete('program/licences/Node.js.txt');
    expect(check(files)).toEqual(['missing: program/licences/Node.js.txt']);
  });
});

describe('the key of another person', () => {
  function ready() {
    const w = world([]);
    const store = new Store(join(w.dir, 'mine'), join(w.dir, 'mine', 'key.env'), true);
    const sent: string[] = [];
    let status = 200;
    const api = new Eodhd(store, async (url) => {
      sent.push(url);
      if (!status) throw new Error('offline ' + url);
      return new Response(JSON.stringify([{ Code: 'XAAA', Name: 'Amber Mills' }]), { status });
    });
    return {
      store,
      sent,
      api,
      save: (body: unknown) => saveKey(store, api, body),
      answer: (x: number) => (status = x),
    };
  }
  it('is stored, tried once and never repeated in a message', async () => {
    const w = ready();
    const text = await w.save({ key: ` ${KEY}\n` });
    expect(text.join()).toContain('Your key works');
    expect(text.join()).not.toContain(KEY);
    expect(w.store.key()).toBe(KEY);
    expect(w.sent.map((u) => new URL(u).origin)).toEqual(['https://eodhd.com']);
    expect(w.store.symbols()).toEqual({ XAAA: 'Amber Mills' });
    if (process.platform !== 'win32') expect(statSync(w.store.env).mode & 0o77).toBe(0);
    // It is in this one file only
    const files = readdirSync(w.store.dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
    const found = files.map((f) => join(f.parentPath, f.name)).filter((f) => readFileSync(f, 'utf8').includes(KEY));
    expect(found).toEqual([w.store.env]);
  });
  it('a refused key is not kept, and an earlier one stays', async () => {
    const w = ready();
    w.answer(401);
    expect((await w.save({ key: 'another.key.999' })).join()).toContain('it was not stored');
    expect(existsSync(w.store.env)).toBe(false);
    w.store.saveKey(KEY);
    expect((await w.save({ key: 'another.key.999' })).join()).toContain('Your earlier key is still used');
    expect(w.store.key()).toBe(KEY);
  });
  it('without internet the key is kept and the message does not contain it', async () => {
    const w = ready();
    w.answer(0);
    const text = (await w.save({ key: KEY })).join();
    expect(text).toContain('could not be tried out yet');
    expect(text).not.toContain(KEY);
    expect(w.store.key()).toBe(KEY);
  });
  it('refuses what is no key, and can remove it', async () => {
    const w = ready();
    for (const key of ['', 'short', 'two words here', 'a\nOTHER=1234567', 'x'.repeat(101), 5, undefined])
      expect((await w.save({ key })).join()).toContain('does not look like a key');
    expect(w.sent).toEqual([]);
    w.store.saveKey(KEY);
    await w.save({ remove: true });
    expect(w.store.key()).toBe('');
  });
});

describe('the server', () => {
  const open: ReturnType<typeof localServer>[] = [];
  afterEach(() => open.splice(0).forEach((s) => s.close()));
  async function ask(pack: boolean) {
    const w = world(['XAAA']);
    const more = pack ? { pack: () => ({ version: '1.0.0', newer: '' }) } : {};
    const s = localServer({ store: w.store, api: w.api, pages: join(w.dir, 'none'), now: () => w.clock.now, ...more });
    open.push(s);
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    const { port } = s.address() as { port: number };
    const call = (path: string, body?: string) =>
      new Promise<{ code: number; text: string }>((done) => {
        const headers = { origin: `http://localhost:${port}`, host: `localhost:${port}` };
        const r = request(
          {
            ...{ port, path, host: '127.0.0.1', method: body ? 'POST' : 'GET' },
            headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) },
          },
          (a) => {
            let text = '';
            a.on('data', (x) => (text += x)).on('end', () => done({ code: a.statusCode!, text }));
          },
        );
        r.end(body);
      });
    return { w, call };
  }
  it('the copy on the Mac has no page for the key and refuses to change it', async () => {
    const { w, call } = await ask(false);
    const page = await call('/api/page');
    expect(JSON.parse(page.text).pack).toBeUndefined();
    expect(JSON.parse(page.text).status.noKey).toBeUndefined();
    expect((await call('/api/key', '{"remove":true}')).code).toBe(405);
    expect(w.store.key()).toBe(KEY);
  });
  it('the copy for another person never gives the key back', async () => {
    const { w, call } = await ask(true);
    const page = await call('/api/page');
    expect(JSON.parse(page.text).pack).toMatchObject({ version: '1.0.0', folder: w.dir });
    expect(page.text).not.toContain(KEY);
    expect((await call('/api/key', '{"remove":true}')).code).toBe(200);
    expect(w.store.key()).toBe('');
  });
});

describe('a newer version', () => {
  it('compares the numbers', () => {
    expect(isNewer('1.0.10', '1.0.9')).toBe(true);
    expect(isNewer('2.0.0', '1.9.9')).toBe(true);
    for (const [a, b] of [
      ['1.0.0', '1.0.0'],
      ['1.0.9', '1.0.10'],
      ['<b>9.0.0', '1.0.0'],
      ['9.0', '1.0.0'],
    ] as const)
      expect(isNewer(a, b)).toBe(false);
  });
  it('is only a number on the page, and without an answer nothing happens', async () => {
    const look = async (answer: () => Response) => {
      const u = new Update('1.0.0', async () => answer());
      await u.look();
      return u.newer;
    };
    const tag = (x: unknown) => () => new Response(JSON.stringify({ tag_name: x }));
    expect(await look(tag('windows-1.1.0'))).toBe('1.1.0');
    expect(await look(tag('windows-1.0.0'))).toBe('');
    expect(await look(tag('<script>'))).toBe('');
    expect(await look(() => new Response('{}', { status: 404 }))).toBe('');
    expect(
      await look(() => {
        throw new Error('offline');
      }),
    ).toBe('');
  });
});
