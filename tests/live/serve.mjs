// Serves dist/ in a sub-folder like GitHub Pages; everything outside it is "not found"
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
createServer(async (req, res) => {
  const path = normalize(new URL(req.url, 'http://localhost').pathname);
  try {
    if (!path.startsWith('/egx-desk/')) throw new Error('outside');
    const file = path === '/egx-desk/' ? 'index.html' : path.slice('/egx-desk/'.length);
    const body = await readFile(join('dist', file));
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(Number(process.argv[2]), 'localhost');
