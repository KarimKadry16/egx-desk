import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import demo from '../../demo/data.json';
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
    ['another company in the purchases', change((d) => (d.TRADES.QQQQ = d.TRADES.XBNK))],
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
    ['the private local version', { 'assets/index-b.js': 'fetch("/api/page")' }],
    ['a page built from other data', { 'assets/index-a1.js': '' }],
  ])('stops %s', (_, extra) => expect(publishProblems(site(extra), demo)).not.toEqual([]));
});

// Found by the first fire drill: the restore step used its own request, which GitHub refused
it('the last good version goes back the same way as every normal version', () => {
  const file = readFileSync('.github/workflows/publish.yml', 'utf8');
  const job = (name: string) => file.split(/^  (?=[\w-]+:\n)/m).find((x) => x.startsWith(name + ':'))!;
  const action = /actions\/deploy-pages@\w{40}/;
  expect(job('restore').match(action)![0]).toBe(job('deploy').match(action)![0]);
  expect(job('restore')).toContain('artifact_name: last-good-version');
  expect(job('rebuild')).toContain('name: last-good-version');
  // The test must look for the mark of the restored copy
  const mark = '-restored-${{ github.run_id }}';
  expect(
    job('rebuild')
      .match(/VITE_VERSION: .*/)![0]
      .endsWith(mark),
  ).toBe(true);
  expect(
    job('restore')
      .match(/EXPECTED_VERSION: .*/)![0]
      .endsWith(mark),
  ).toBe(true);
});
