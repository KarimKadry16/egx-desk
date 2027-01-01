// What may be published while the site shows only the demo. Kept separate so that it can be tested.

const FILES = [
  /^index\.html$/,
  /^favicon\.svg$/,
  /^assets\/index-[\w-]+\.(js|css)$/,
  /^assets\/cairo-[a-z-]+-wght-normal-[\w-]+\.woff2$/,
  // Only the recordings of GitHub, see media-rules.mjs
  /^assets\/[a-z-]+-[\w-]+\.(webm|webp)$/,
];
const INVENTED = /^X[A-Z]{3}$/;
// example.com: invented sources. The others are addresses inside the program, not data.
const HOSTS = new Set(['example.com', 'www.w3.org', 'www.tradingview.com', 's3.tradingview.com']);

/** files: Map of path to text (empty text for fonts, videos and pictures); data: the content of demo/data.json */
export function publishProblems(files, data) {
  const out = [];
  for (const f of files.keys()) if (!FILES.some((r) => r.test(f))) out.push(`unexpected file: ${f}`);

  if (data.META?.demo !== true) out.push('the data is not marked as demo');
  if (data.META?.tradingView !== false) out.push('TradingView must stay off in the demo');
  const tickers = [
    ...['STOCKS', 'DAILY', 'YIELD2', 'RATE', 'HOLD', 'TRADES', 'DIARY', 'TECH'].flatMap((k) =>
      Object.keys(data[k] ?? {}),
    ),
    ...(data.ALL ?? []).map((c) => c.t),
    ...(data.DEFAULT ?? []),
    ...(data.ASKED ?? []),
    ...(data.NEWS ?? []).flatMap((n) => n.t).filter((t) => t !== 'Market'),
  ];
  if (!tickers.length) out.push('no companies found in the data');
  for (const t of new Set(tickers)) if (!INVENTED.test(t)) out.push(`not an invented ticker: ${t}`);

  if ([...files.values()].some((t) => /Private: real data|\/api\/page/.test(t)))
    out.push('this is the private local version, not the demo');

  const page = files.get('index.html') ?? '';
  if (!/class="demo"[^>]*>\s*Demo data/.test(page)) out.push('the page has no "Demo data" notice');
  if (!/name="robots" content="noindex/.test(page)) out.push('the page does not ask search engines to stay away');

  // The finished program must contain this data and no other company
  const code = [...files].filter(([f]) => f.endsWith('.js')).map(([, text]) => text);
  const all = code.join('\n');
  for (const s of Object.values(data.STOCKS ?? {}))
    if (!all.includes(s.n)) out.push(`the page was not built from the demo data: ${s.n} is missing`);
  for (const m of all.matchAll(/(?:\bt["']?:\s*|[{,]["']?)["'`]?([A-Z]{4,5})["'`]?(?=\s*[,:}])/g))
    if (!INVENTED.test(m[1]) && !PROGRAM.has(m[1])) out.push(`unknown name that looks like a ticker: ${m[1]}`);
  for (const text of files.values())
    for (const m of text.matchAll(/https?:\/\/([\w.-]+)/g)) if (!HOSTS.has(m[1])) out.push(`unknown address: ${m[1]}`);
  return [...new Set(out)];
}
// Capital-letter names that belong to the program
const PROGRAM = new Set([
  'STOCKS',
  'DAILY',
  'RATE',
  'ASKED',
  'HOLD',
  'INDEX',
  'NEWS',
  'BRIEF',
  'META',
  'DIARY',
  'TECH',
]);
