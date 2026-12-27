// Text safety. html`...` escapes every inserted value, so text from outside is always shown as text
// and never run as code. Only other html`...` pieces are inserted as they are.

export class Html {
  constructor(readonly text: string) {}
  toString() {
    return this.text;
  }
}
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

type Part = Html | string | number | boolean | null | undefined | readonly Part[];
const write = (x: Part): string => {
  if (x == null) return '';
  if (x instanceof Html) return x.text;
  if (Array.isArray(x)) return x.map(write).join('');
  return esc(x);
};
export const html = (text: TemplateStringsArray, ...parts: Part[]) =>
  new Html(text.reduce((out, t, i) => out + write(parts[i - 1]) + t));

export const joinHtml = (parts: Html[], between: string) => new Html(parts.map((p) => p.text).join(esc(between)));

/** Only complete https addresses may become links */
export function safeUrl(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.username && !u.password ? url : null;
  } catch {
    return null;
  }
}
/** A link that opens in a new tab, or only its text if the address is not allowed */
export const link = (name: string, url: string) =>
  safeUrl(url) ? html`<a href="${url}" target="_blank" rel="noopener">${name}</a>` : html`${name}`;
