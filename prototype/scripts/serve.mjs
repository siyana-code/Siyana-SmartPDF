// Serves the page that would carry ads and the PDF workspace on two separate origins.
// Local only by default. Pass --lan to open it on a phone on the same network.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const HOST_PORT = 4173;
const WORKSPACE_PORT = 4174;
const bind = process.argv.includes('--lan') ? '0.0.0.0' : '127.0.0.1';
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json',
};

const workspaceHeaders = (hostname) => ({
  'Content-Security-Policy': [
    "default-src 'none'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "worker-src 'self'",
    "connect-src 'self'",
    "img-src 'self' blob: data:",
    "style-src 'self'",
    "font-src 'self' data: blob:",
    "form-action 'none'",
    "base-uri 'none'",
    `frame-ancestors http://${hostname}:${HOST_PORT}`,
  ].join('; '),
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
});

function serve(root, port, headersFor) {
  const base = resolve(root);
  createServer(async (req, res) => {
    // The workspace has nothing to receive: only plain reads are accepted.
    if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405).end();
    try {
      const url = new URL(req.url, 'http://x');
      const path = decodeURIComponent(url.pathname);
      const file = resolve(base, '.' + (path.endsWith('/') ? path + 'index.html' : path));
      if (!file.startsWith(base + sep)) return void res.writeHead(403).end();
      const body = await readFile(file);
      const hostname = new URL(`http://${req.headers.host}`).hostname;
      res.writeHead(200, {
        'Content-Type': types[extname(file)] ?? 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        ...headersFor(hostname),
      }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  }).listen(port, bind, () => console.log(`${root}: http://localhost:${port}`));
}

serve('host', HOST_PORT, () => ({}));
serve('dist', WORKSPACE_PORT, workspaceHeaders);
