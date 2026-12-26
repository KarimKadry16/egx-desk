import { describe, expect, it, vi } from 'vitest';
import demo from '../../demo/data.json';
import { restore } from '../../scripts/pages-restore.mjs';
import { publishProblems } from '../../scripts/publish-rules.mjs';

const page = '<meta name="robots" content="noindex, nofollow"><p class="demo">Demo data: x</p>';
const site = (extra: Record<string, string> = {}) =>
  new Map(Object.entries({ 'index.html': page, 'assets/index-a1.js': JSON.stringify(demo), ...extra }));
const change = (f: (d: any) => void) => {
  const d = structuredClone(demo);
  f(d);
  return d;
};

describe('only the demo may be published', () => {
  it('accepts the demo', () => expect(publishProblems(site(), demo)).toEqual([]));
  it.each([
    ['data without the demo mark', change((d) => (d.META.demo = false))],
    ['another company in the list', change((d) => (d.ALL[0].t = 'QQQQ'))],
    ['another company in the analysis', change((d) => (d.STOCKS.QQQQ = d.STOCKS.XBNK))],
    ['another company in the holdings', change((d) => (d.HOLD.QQQQ = [1, 2]))],
    ['another company in the news', change((d) => d.NEWS[0].t.push('QQQQ'))],
    ['no companies', { META: demo.META }],
  ])('stops %s', (_, data) => expect(publishProblems(site(), data)).not.toEqual([]));
  it.each([
    ['an unexpected file', { 'notes.txt': '' }],
    ['a source map', { 'assets/index-a1.js.map': '' }],
    ['a page without the notice', { 'index.html': page.replace('Demo data', '') }],
    ['a page open to search engines', { 'index.html': page.replace('noindex', 'all') }],
    ['an unknown company in the program', { 'assets/index-b.js': 'x={QQQQ:{n:1}}' }],
    ['an unknown address', { 'assets/index-b.js': '"https://prices.invalid/"' }],
    ['a page built from other data', { 'assets/index-a1.js': '' }],
  ])('stops %s', (_, extra) => expect(publishProblems(site(extra), demo)).not.toEqual([]));
});

describe('putting the last good version back', () => {
  const env = {
    ACTIONS_ID_TOKEN_REQUEST_URL: 'https://id.invalid',
    ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'a',
    GITHUB_API_URL: 'https://api.invalid',
    GITHUB_REPOSITORY: 'o/r',
    GITHUB_RUN_ID: '7',
    GITHUB_RUN_ATTEMPT: '1',
    GITHUB_TOKEN: 'b',
    GOOD_SHA: 'abc',
    ARTIFACT_ID: '42',
  };
  const setup = (answers: any[]) => {
    const fetch = vi.fn(async (..._: any[]) => {
      const a = answers.shift();
      return { ok: a !== 403, status: a === 403 ? 403 : 200, json: async () => a };
    });
    const log = vi.fn();
    return { fetch, log, run: () => restore({ env, fetch, wait: async () => {}, log }) };
  };
  it('sends the earlier version under a new name and waits until it is online', async () => {
    const t = setup([{ value: 'secret-id' }, { id: 5 }, { status: 'syncing_files' }, { status: 'succeed' }]);
    await t.run();
    expect(JSON.parse(t.fetch.mock.calls[1][1].body)).toEqual({
      artifact_id: 42,
      pages_build_version: 'abc-restored-7-1',
      oidc_token: 'secret-id',
    });
    expect(t.fetch.mock.calls[3][0]).toBe('https://api.invalid/repos/o/r/pages/deployments/5');
    expect(JSON.stringify(t.log.mock.calls)).not.toContain('secret-id');
  });
  it.each([
    ['refuses', [{ value: 'x' }, 403]],
    ['reports a failure', [{ value: 'x' }, { id: 5 }, { status: 'deployment_failed' }]],
    ['never finishes', [{ value: 'x' }, { id: 5 }, ...Array(60).fill({ status: 'queued' })]],
  ])('fails loudly if GitHub %s', async (_, answers) => {
    await expect(setup(answers).run()).rejects.toThrow();
  });
});
