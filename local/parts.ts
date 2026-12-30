// Safari on the iPhone plays a video only if it can ask for parts of the file
type Part = { code: number; body: Buffer | string; more: Record<string, string> };

export function partOf(range: string | undefined, file: Buffer): Part {
  const whole = { code: 200, body: file, more: { 'accept-ranges': 'bytes' } };
  // Several parts at once, or something else: the whole file is always a right answer
  const m = range?.match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (!m[1] && !m[2])) return whole;
  const last = file.length - 1;
  // “-500” means the last 500 bytes
  const from = m[1] ? +m[1] : Math.max(0, file.length - +m[2]!);
  const to = m[1] && m[2] ? Math.min(+m[2], last) : last;
  if (from > last || (m[1] && m[2] && +m[2] < from))
    return { code: 416, body: '', more: { 'content-range': `bytes */${file.length}` } };
  return {
    code: 206,
    body: file.subarray(from, to + 1),
    more: { 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${file.length}` },
  };
}
