// The rules behind guard.mjs, kept separate so that they can be tested.

const KEYS = [
  /sk-ant-[\w-]{20,}/,
  /\bsk-[A-Za-z0-9]{32,}/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/,
  /github_pat_\w{30,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[\w-]{35}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:api[_-]?key|token|secret|password)\b["']?\s*[:=]\s*["'][^"'\s]{12,}["']/i,
];

/**
 * Numbers specific enough to recognise a copied figure: 4+ digits with decimals, or 5+ digits.
 * "12,345.6" can be one number or two in a list, so both readings are checked.
 */
export function figures(text) {
  const found = new Set();
  const add = (s) => {
    const x = String(+s);
    const digits = x.replace('.', '').replace(/^0+/, '');
    if (x.includes('.') ? digits.length >= 4 : digits.length >= 5 && !x.endsWith('00')) found.add(x);
  };
  for (const m of text.matchAll(/(?<![\w.#])(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?!\w|\.\d)/g)) {
    add(m[0].replace(/,/g, ''));
    if (m[0].includes(',')) m[0].split(',').forEach(add);
  }
  return found;
}

const words = (text) => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
function phrases(text, n = 8) {
  const w = words(text);
  const out = new Set();
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(' '));
  return out;
}

/** What must never leave the private folder. Read at run time, so it is not written down here. */
export function privateTerms(mockup, handoff) {
  const start = mockup.indexOf('/* ---------- DATA');
  const end = mockup.indexOf('/* ---------- STATE');
  if (start < 0 || end < start) throw new Error('Guard: the data section of the mockup was not found');
  const data = mockup.slice(start, end);
  const holdings = mockup.match(/load\('hold',\{(.*?)\}\)/)?.[1] ?? '';
  const tickers = new Set([...data.matchAll(/^([A-Z]{4,5})(?:\||:\{)/gm)].map((m) => m[1]));
  const names = new Set();
  for (const m of data.matchAll(/^[A-Z]{4,5}\|([^|]+)\|/gm)) names.add(m[1]);
  for (const m of data.matchAll(/^[A-Z]{4,5}:\{n:'([^']+)'/gm)) names.add(m[1]);
  const hosts = new Set([...data.matchAll(/https?:\/\/([^/'"\s]+)/g)].map((m) => m[1]));
  if (tickers.size < 20 || names.size < 20) throw new Error('Guard: the mockup could not be read');
  const quoted = [...data.matchAll(/'((?:[^'\\]|\\.){40,})'/g)].map((m) => m[1]).join(' | ');
  return {
    tickers,
    names,
    hosts,
    holdings: [...holdings.matchAll(/\[(\d+,\d+)\]/g)].map((m) => m[1]),
    figures: new Set([...figures(data), ...figures(handoff)]),
    phrases: phrases(quoted),
  };
}

/** Tickers from the owner's private watchlist: list items such as "- ABCD". */
export function watchlistTerms(text) {
  const found = [...text.matchAll(/^\s*[-*]\s*([A-Z0-9]{2,8})\b/gm)].map((m) => m[1]);
  if (!found.length) throw new Error('Guard: private/watchlist.md contains no tickers');
  return new Set(found);
}

/** Holdings and figures from the files of local mode */
export function localEntries(settings, figuresFile) {
  const bought = Object.values(settings?.trades ?? {}).flatMap((x) =>
    [...(x?.buy ?? []), ...(x?.sell ?? [])].map((b) => [b.n, b.p]),
  );
  const pairs = [...Object.values(settings?.hold ?? {}), ...bought].filter((x) => x?.[0] > 0 && x?.[1] > 0);
  const printed = Object.values(figuresFile ?? {}).flatMap((c) => c.figures.map((f) => f.printed));
  const metals = (Array.isArray(settings?.metals) ? settings.metals : []).filter(Boolean);
  const dealer = Object.values(settings?.dealer ?? {}).map((x) => x?.p);
  const amounts = [...metals.flatMap((x) => [x.g, x.paid, x.making, x.tax]), ...dealer].filter((x) => x > 0);
  return {
    holdings: pairs.map((x) => x.slice(0, 2).join(',')),
    figures: figures([...printed, ...amounts].join(' ; ')),
    // Own words of the investment diary
    diary: phrases(
      Object.values(settings?.diary ?? {})
        .flatMap((x) => (Array.isArray(x) ? x : []).flatMap((n) => [n?.why, n?.sell]))
        .filter(Boolean)
        .join(' | '),
      6,
    ),
    cash: [settings?.reserve ?? {}].flatMap((x) => (x.cash > 0 && x.spend > 0 ? [[x.cash, x.spend]] : [])),
    metals: metals.flatMap((x) => (x.g > 0 && x.paid > 0 ? [[x.g, x.paid]] : [])),
  };
}

/** Links to published opinions, budgets, sectors and reservations of auditors: they would show which companies the owner follows */
export const privateLinks = (analysts, growth, profiles, news) =>
  [
    ...Object.values(analysts ?? {}).flatMap((x) => x.ratings.map((r) => r.link)),
    ...Object.values(growth ?? {}).flatMap((x) => (x.budget ? [x.budget.source[1]] : [])),
    ...Object.values(profiles ?? {}).flatMap((x) => [x.source[1], ...(x.audit ? [x.audit.source[1]] : [])]),
    ...(news?.items ?? []).flatMap((x) => x.links.map((l) => l.url)),
  ].filter(Boolean);

/** Rare closing prices from the local files: three in one file mean that real prices were copied */
export const localPrices = (files) =>
  new Set(
    files.flatMap((f) => f.rows.flatMap((r) => [...figures(r.slice(1, 5).join(' '))].filter((x) => x.length >= 6))),
  );

export function findProblems(file, text, terms, email) {
  const out = [];
  if (/^(private\/|\.env$|\.env\.(?!example$)|node_modules\/)/.test(file))
    out.push(`${file}: this file must stay private`);
  if (/"format"\s*:\s*"EGX Desk company figures"/.test(text))
    out.push(`${file}: a file with company figures must stay private`);
  if (KEYS.some((k) => k.test(text))) out.push(`${file}: looks like a key or password`);
  if (email && text.toLowerCase().includes(email.toLowerCase()))
    out.push(`${file}: contains the private email address`);
  if (!terms || file === 'package-lock.json') return out;

  if (terms.links?.some((x) => text.includes(x))) out.push(`${file}: link from the private files`);

  // The watchlist counts in any spelling, also in small letters
  const all = new Set(text.toUpperCase().match(/(?<![A-Z0-9])[A-Z0-9]{2,8}(?![A-Z0-9])/g) ?? []);
  for (const t of terms.watchlist ?? []) if (all.has(t)) out.push(`${file}: company from the private watchlist`);

  const caps = new Set(text.match(/\b[A-Z]{4,5}\b/g) ?? []);
  for (const t of terms.tickers) if (caps.has(t)) out.push(`${file}: real ticker (${t[0]}…)`);
  const flat = text.replace(/\s+/g, ' ');
  for (const n of terms.names) if (flat.includes(n)) out.push(`${file}: real company name (${n.slice(0, 3)}…)`);
  for (const h of terms.hosts) if (text.includes(h)) out.push(`${file}: link to a source used in the mockup`);
  if (terms.local && [...figures(text)].filter((x) => terms.local.has(x)).length >= 3)
    out.push(`${file}: several prices from private/local`);
  const compact = text.replace(/\s+/g, '');
  // Weight and amount of one purchase of gold or silver, however they are written
  const numbers =
    terms.metals?.length || terms.cash?.length
      ? new Set((text.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) ?? []).map((x) => String(+x.replace(/,/g, ''))))
      : new Set();
  const about = /\b(gold|silver|metals?|karat|EUR)\b|€/i.test(text);
  for (const pair of terms.metals ?? [])
    if (about && pair.every((x) => numbers.has(String(x)))) out.push(`${file}: a purchase from the private files`);
  if (/\b(cash|reserve|expenses|spend)\b/i.test(text))
    for (const pair of terms.cash ?? [])
      if (pair.every((x) => numbers.has(String(x)))) out.push(`${file}: the cash reserve from the private files`);
  for (const h of terms.holdings) if (compact.includes(`[${h}]`)) out.push(`${file}: holdings from the mockup`);
  for (const x of figures(text))
    if (terms.figures.has(x)) out.push(`${file}: figure from the private files (${x.slice(0, 2)}…)`);
  if (terms.diary?.size && [...phrases(text, 6)].some((p) => terms.diary.has(p)))
    out.push(`${file}: words of the investment diary`);
  for (const p of phrases(text)) {
    if (terms.phrases.has(p)) {
      out.push(`${file}: sentence from the mockup (“${p.split(' ').slice(0, 4).join(' ')}…”)`);
      break;
    }
  }
  return out;
}
