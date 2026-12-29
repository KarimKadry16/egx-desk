// The copy for another person asks GitHub once a day for the number of the newest version. Nothing about this person is
// sent, and nothing is loaded or installed by itself.
const LATEST = 'https://api.github.com/repos/KarimKadry16/egx-desk/releases/latest';
const DAY = 864e5;

const parts = (v: string) => /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(v)?.slice(1).map(Number);
export function isNewer(a: string, b: string) {
  const [x, y] = [parts(a), parts(b)];
  if (!x || !y) return false;
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i]! > y[i]!;
}

export class Update {
  newer = '';
  private version: string;
  private fetch: typeof globalThis.fetch;
  constructor(version: string, fetch = globalThis.fetch) {
    this.version = version;
    this.fetch = fetch;
  }
  async look() {
    try {
      const r = await this.fetch(LATEST, {
        ...{ headers: { accept: 'application/vnd.github+json', 'user-agent': 'EGX-Desk' }, redirect: 'error' },
        signal: AbortSignal.timeout(20000),
      });
      const tag = r.ok ? String(((await r.json()) as { tag_name?: unknown }).tag_name) : '';
      const found = tag.replace(/^windows-/, '');
      if (isNewer(found, this.version)) this.newer = found;
    } catch {
      // Without an answer the page simply says nothing
    }
  }
  start() {
    void this.look();
    setInterval(() => void this.look(), DAY).unref();
  }
}
