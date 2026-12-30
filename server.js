import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.xml', '.txt']);

function resolveStaticPath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }

  const normalized = path.posix.normalize(decoded);
  if (normalized.includes('..')) {
    return null;
  }

  const candidates = [];
  if (normalized === '/' || normalized === '') {
    candidates.push('index.html');
  } else if (normalized.endsWith('/')) {
    candidates.push(path.join(normalized.slice(1), 'index.html'));
  } else {
    candidates.push(normalized.slice(1));
    candidates.push(path.join(normalized.slice(1), 'index.html'));
  }

  for (const rel of candidates) {
    const abs = path.resolve(DIST_DIR, rel);
    if (!abs.startsWith(DIST_DIR)) continue;
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      return abs;
    }
  }

  return null;
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  if (pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ status: 'ok', service: 'teaprice' }));
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  if (pathname === '/en' || pathname === '/zh') {
    const target = `${pathname}/${reqUrl.search}`;
    res.writeHead(301, { Location: target });
    res.end();
    return;
  }

  let filePath = resolveStaticPath(pathname);
  if (!filePath) {
    // Clean URL fallback for SPA routes without file extensions
    const ext = path.extname(pathname);
    if (!ext) {
      filePath = pathname.startsWith('/zh')
        ? path.join(DIST_DIR, 'zh', 'index.html')
        : pathname.startsWith('/en')
          ? path.join(DIST_DIR, 'en', 'index.html')
          : path.join(DIST_DIR, 'index.html');
    }
  }

  if (!filePath || !fs.existsSync(filePath)) {
    const notFoundPath = path.join(DIST_DIR, '404.html');
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    if (fs.existsSync(notFoundPath)) {
      fs.createReadStream(notFoundPath).pipe(res);
    } else {
      res.end('404 Not Found');
    }
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const isImmutableAsset = pathname.includes('/assets/');
  const cacheControl = isImmutableAsset
    ? 'public, max-age=31536000, immutable'
    : ext === '.jpg' || ext === '.png' || ext === '.webp' || ext === '.svg'
      ? 'public, max-age=86400'
      : 'public, max-age=300, stale-while-revalidate=600';

  const headers = {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
  };

  if (req.method === 'HEAD') {
    res.writeHead(200, headers);
    res.end();
    return;
  }

  const acceptEncoding = req.headers['accept-encoding'] || '';
  if (COMPRESSIBLE.has(ext) && /\bgzip\b/.test(acceptEncoding)) {
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(zlib.createGzip()).pipe(res);
    return;
  }

  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`TeaPrice server listening at http://localhost:${PORT}`);
});
