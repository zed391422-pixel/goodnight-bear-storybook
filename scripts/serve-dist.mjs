import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
};

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg']);
const compressedCache = new Map();

function getCompressed(fullPath, ext) {
  let entry = compressedCache.get(fullPath);
  if (entry) return entry;
  const raw = fs.readFileSync(fullPath);
  entry = {
    raw,
    br: zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } }),
    gzip: zlib.gzipSync(raw, { level: 6 })
  };
  compressedCache.set(fullPath, entry);
  return entry;
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let rel = decodeURIComponent(urlPath === '/' ? '/index.html' : urlPath);
  const fullPath = path.resolve(DIST_DIR, '.' + rel);

  if (!fullPath.startsWith(DIST_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME[ext] || 'application/octet-stream';
  const stat = fs.statSync(fullPath);
  const isHashedAsset = rel.startsWith('/assets/') && /-[A-Za-z0-9_-]{6,}\.(js|css)$/.test(rel);
  const cacheControl =
    ext === '.html'
      ? 'no-cache'
      : isHashedAsset
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=86400';

  // Compress text assets with Brotli / Gzip
  if (COMPRESSIBLE.has(ext)) {
    const ae = String(req.headers['accept-encoding'] || '');
    const entry = getCompressed(fullPath, ext);
    let body = entry.raw;
    let enc = null;
    if (ae.includes('br')) {
      body = entry.br;
      enc = 'br';
    } else if (ae.includes('gzip')) {
      body = entry.gzip;
      enc = 'gzip';
    }
    const headers = {
      'Content-Type': contentType,
      'Content-Length': body.length,
      'Cache-Control': cacheControl,
      'Vary': 'Accept-Encoding'
    };
    if (enc) headers['Content-Encoding'] = enc;
    res.writeHead(200, headers);
    if (req.method === 'HEAD') res.end();
    else res.end(body);
    return;
  }

  // Range streaming for MP4 / MP3 / media
  const range = req.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
      if (start <= end && start < stat.size) {
        res.writeHead(206, {
          'Content-Type': contentType,
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Cache-Control': cacheControl
        });
        if (req.method === 'HEAD') res.end();
        else fs.createReadStream(fullPath, { start, end }).pipe(res);
        return;
      }
    }
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheControl
  });
  if (req.method === 'HEAD') res.end();
  else fs.createReadStream(fullPath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`Fast Brotli/Gzip preview listening on http://${HOST}:${server.address().port}/`);
});
