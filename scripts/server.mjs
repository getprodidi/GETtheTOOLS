// Zero-dependency static server for GETtheTOOLS. Run with: node scripts/server.mjs
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1';
const OPEN_BROWSER = process.argv.includes('--open');
const URL_ROOT = `http://${HOST}:${PORT}/`;

function openBrowser(url) {
  try {
    const child = process.platform === 'win32'
      ? spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' })
      : process.platform === 'darwin'
        ? spawn('open', [url], { detached: true, stdio: 'ignore' })
        : spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
    child.unref();
  } catch {
    // Non-fatal: the URL is still printed to stdout.
  }
}

const TYPES = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
}));

const statOrNull = (path) => {
  try { return statSync(path); } catch { return null; }
};

const sendText = (res, status, body, headers = {}) => {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...headers,
  });
  res.end(body);
};

createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendText(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    return sendText(res, 400, 'Bad request');
  }

  // Never serve anything outside the project, or dot-folders such as .git.
  const target = resolve(ROOT, '.' + pathname);
  if (target !== ROOT && !target.startsWith(ROOT + sep)) return sendText(res, 403, 'Forbidden');
  if (pathname.split('/').some((part) => part.startsWith('.') && part.length > 1)) {
    return sendText(res, 404, 'Not found');
  }

  let file = target;
  let stat = statOrNull(file);
  if (stat?.isDirectory()) {
    file = join(file, 'index.html');
    stat = statOrNull(file);
  }

  let status = 200;
  if (!stat?.isFile()) {
    status = 404;
    file = join(ROOT, '404.html');
    stat = statOrNull(file);
    if (!stat) return sendText(res, 404, 'Not found');
  }

  res.writeHead(status, {
    'Content-Type': TYPES.get(extname(file).toLowerCase()) || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
}).on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    if (OPEN_BROWSER) {
      console.log(`GETtheTOOLS is already running at ${URL_ROOT}`);
      openBrowser(URL_ROOT);
      process.exit(0);
    }
    console.error(`Port ${PORT} is already in use. Is another copy of GETtheTOOLS running? Set PORT to use a different one.`);
  } else {
    console.error(err);
  }
  process.exit(1);
}).listen(PORT, HOST, () => {
  console.log(`GETtheTOOLS is running at ${URL_ROOT}`);
  if (OPEN_BROWSER) openBrowser(URL_ROOT);
});
