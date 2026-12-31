// The videos and pictures of the Handbook: only recordings of GitHub, only in the copies they belong to
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { partOf } from '../../local/parts.ts';
import { SCENES } from '../../recording/scenes.ts';
import { builtMediaProblems, foreignEntries, LIMIT, mediaProblems } from '../../scripts/media-rules.mjs';
import { demoTopics } from '../../src/handbook/demo';
import { ownTopics } from '../../src/handbook/own';
import { videosOf } from '../../src/handbook/videos';
import { handbook } from '../../src/views/handbook';

const sum = (x: Buffer) => createHash('sha256').update(x).digest('hex');
const webm = Buffer.from('1a45dfa3' + '00'.repeat(20), 'hex');
const webp = Buffer.from('RIFF----WEBP');
const list = (copy = 'both') => ({
  [`${copy}/planner`]: {
    ...{ look: 'a', seconds: 36 },
    files: { [`${copy}/planner.webm`]: sum(webm), [`${copy}/planner.webp`]: sum(webp) },
  },
});
const files = (more: Record<string, Buffer> = {}) =>
  new Map(Object.entries({ 'both/planner.webm': webm, 'both/planner.webp': webp, ...more }));

describe('only recordings of GitHub', () => {
  it('holds for all files of the repository', () => {
    const dir = 'src/media';
    const all = new Map(
      readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'list.json')
        .map((f) => join(f.parentPath, f.name))
        .map((p) => [relative(dir, p).split(sep).join('/'), readFileSync(p)]),
    );
    expect(mediaProblems(all, JSON.parse(readFileSync(dir + '/list.json', 'utf8')))).toEqual([]);
  });
  it('accepts a recording and stops everything else', () => {
    expect(mediaProblems(files(), list())).toEqual([]);
    for (const [more, text] of [
      [{ 'both/other.webm': webm }, 'does not come from the recording: both/other.webm'],
      [{ 'both/planner.webp': Buffer.from('RIFFother') }, 'was changed after the recording: both/planner.webp'],
      [{ 'notes.txt': webm }, 'unexpected file: notes.txt'],
      [{ 'both/planner.png': webm }, 'unexpected file: both/planner.png'],
    ] as const)
      expect(mediaProblems(files(more), list())).toEqual([text]);
    expect(mediaProblems(new Map([['both/planner.webm', webm]]), list())).toEqual(['missing: both/planner.webp']);
  });
  it('stops above 10 MB', () => {
    const large = Buffer.concat([webm, Buffer.alloc(LIMIT)]);
    const l = list();
    l['both/planner']!.files['both/planner.webm'] = sum(large);
    expect(mediaProblems(files({ 'both/planner.webm': large }), l).join()).toMatch(/^too large: 10\.0 MB/);
  });
  it('keeps the videos of the private pages out of the demo, and unknown ones out of every copy', () => {
    const page = new Map([['assets/planner-a1.webm', webm]]);
    expect(builtMediaProblems(page, list(), ['both', 'demo'])).toEqual([]);
    expect(builtMediaProblems(page, list('own'), ['both', 'own'])).toEqual([]);
    expect(builtMediaProblems(page, list('own'), ['both', 'demo'])).toHaveLength(1);
    expect(builtMediaProblems(new Map([['assets/planner-a1.webm', webp]]), {}, ['both', 'demo'])).toHaveLength(1);
  });
  it('keeps the list of the private pages out of the demo', () => {
    const page = new Map([['assets/index.js', 'x={"own/planner":{"seconds":36}}']]);
    expect(foreignEntries(page, list('own'), ['both', 'demo'])).toEqual(['entry of another copy: own/planner']);
    expect(foreignEntries(page, list('own'), ['both', 'own'])).toEqual([]);
  });
  it('is not recorded on this computer', () => {
    const env = { ...process.env, GITHUB_ACTIONS: '' };
    expect(() => execFileSync('node', ['recording/record.ts'], { env, stdio: 'pipe' })).toThrow(/only at GitHub/);
  });
});

describe('videos in the Handbook', () => {
  it('belong to a topic of their copies', () => {
    const ids = { demo: demoTopics.map((x) => x.id), own: ownTopics('mac').map((x) => x.id) };
    for (const x of SCENES) {
      if (x.copy !== 'own') expect(ids.demo).toContain(x.id);
      if (x.copy !== 'demo') expect(ids.own).toContain(x.id);
    }
    expect(new Set(SCENES.map((x) => x.copy + x.id)).size).toBe(SCENES.length);
  });
  it('are shown only if video, picture and entry in the list are there', () => {
    const f = { './media/both/planner.webm': '/a.webm', './media/both/planner.webp': '/a.webp' };
    const videos = videosOf(f, list());
    expect(videos.get('planner')).toEqual({ file: '/a.webm', still: '/a.webp', seconds: 36 });
    expect(videosOf(f, {}).size).toBe(0);
    expect(videosOf({ './media/both/planner.webm': '/a.webm' }, list()).size).toBe(0);
    expect(videosOf({ './media/both/planner.webp': '/a.webp' }, list()).size).toBe(0);
    const show = (id: string) => handbook(demoTopics, id, '', undefined, videos).text;
    expect(show('planner')).toMatch(/data-film="\/a\.webm"/);
    expect(show('planner')).toContain('Video, 36 seconds, without sound.');
    // Only a click gives the address to the video
    expect(show('planner')).not.toMatch(/<video[^>]*\ssrc=/);
    expect(show('groups')).not.toContain('<video');
  });
  it('can be a picture with a description instead', () => {
    const known = { 'both/levels': { text: 'Two lines "above" the price' } };
    const pictures = videosOf({ './media/both/levels.webp': '/l.webp' }, known);
    const text = handbook(demoTopics, 'levels', '', undefined, pictures).text;
    expect(text).toMatch(/alt="Two lines (&quot;|&#34;)above(&quot;|&#34;) the price"/);
    expect(text).not.toContain('<video');
    expect(text).toContain('Everything in it is invented');
  });
  it('are there for every topic, except those that wait or need only words', () => {
    const waiting = ['start', 'share', 'file'];
    for (const [topics, copy] of [
      [demoTopics, 'demo'],
      [ownTopics('mac'), 'own'],
    ] as const) {
      const made = SCENES.filter((x) => x.copy === copy || x.copy === 'both').map((x) => x.id);
      const none = topics.map((x) => x.id).filter((id) => !made.includes(id));
      expect(none.filter((id) => !waiting.includes(id)).sort()).toEqual(
        copy === 'demo' ? ['words'] : ['autostart', 'backup', 'today', 'words'],
      );
    }
  });
  it('the texts in pictures and captions name no real company', () => {
    for (const x of SCENES)
      for (const [word] of `${x.play} ${x.text ?? ''}`.matchAll(/\b[A-Z]{4,5}\b/g))
        if (!['FRAME', 'EODHD'].includes(word)) expect(word, x.id).toMatch(/^X/);
  });
});

describe('a file in parts, for Safari', () => {
  const file = Buffer.from('0123456789');
  const ask = (range?: string) => {
    const { code, body, more } = partOf(range, file) as { code: number; body: Buffer; more: Record<string, string> };
    return [code, body.toString(), more['content-range']];
  };
  it('answers what was asked', () => {
    expect(ask()).toEqual([200, '0123456789', undefined]);
    expect(ask('bytes=0-1')).toEqual([206, '01', 'bytes 0-1/10']);
    expect(ask('bytes=8-')).toEqual([206, '89', 'bytes 8-9/10']);
    expect(ask('bytes=5-99')).toEqual([206, '56789', 'bytes 5-9/10']);
    expect(ask('bytes=-3')).toEqual([206, '789', 'bytes 7-9/10']);
    expect(ask('bytes=-99')).toEqual([206, '0123456789', 'bytes 0-9/10']);
    expect(ask('bytes=10-')).toEqual([416, '', 'bytes */10']);
    expect(ask('bytes=5-2')).toEqual([416, '', 'bytes */10']);
    for (const odd of ['bytes=-', 'bytes=0-1,4-5', 'lines=1-2', 'bytes=a-b']) expect(ask(odd)[0], odd).toBe(200);
  });
});
