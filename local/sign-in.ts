// The page that asks the iPhone for the password. It needs no program code and tells nothing about the content.
import { createHash } from 'node:crypto';

const STYLE = `:root{color-scheme:dark}body{margin:0;min-height:90vh;display:grid;place-items:center;background:#0c0a0b;color:#f6f2ec;font:17px/1.5 system-ui,sans-serif}
main{width:min(100% - 40px,360px)}h1{font-size:26px;margin:0 0 6px}p{color:#b3aaa0;margin:0 0 18px}
label{display:block}input,button{box-sizing:border-box;width:100%;min-height:48px;font:inherit;border-radius:8px;margin-top:8px}
input{background:#0a0809;color:inherit;border:1px solid #5a4a3a;padding:6px 12px}
button{background:#f5a02c;color:#1a1002;border:0;font-weight:700;margin-top:14px}
[role=alert]{color:#f08a7a;margin:0 0 12px}:focus-visible{outline:2px solid #f5a02c;outline-offset:2px}`;
const policy =
  "default-src 'none'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; style-src " +
  `'sha256-${createHash('sha256').update(STYLE).digest('base64')}'`;

/** `text` is always one of the program's own sentences, never something that was sent in */
export const signInPage = (text: string) => ({
  policy,
  page: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>EGX Desk</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<meta name="apple-mobile-web-app-title" content="EGX Desk"><meta name="apple-mobile-web-app-capable" content="yes">
<link rel="apple-touch-icon" href="/icon.png"><link rel="icon" href="/icon.png"><style>${STYLE}</style></head>
<body><main><h1>EGX Desk</h1><p>Only for looking, only at home.</p>${text ? `<p role="alert">${text}</p>` : ''}
<form method="post" action="/sign-in"><label>Password<input type="password" name="password" autocomplete="current-password" required autofocus></label>
<button>Sign in</button></form></main></body></html>`,
});
