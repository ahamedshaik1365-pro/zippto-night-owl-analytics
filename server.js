const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const root = __dirname;
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  }
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
};

function resolveRequestPath(urlPath) {
  if (typeof urlPath !== 'string' || urlPath.includes('\0') || urlPath.includes('\\')) return null;
  let pathname;
  try {
    pathname = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (pathname.split('/').some(part => part === '..' || part === '.')) return null;
  if (pathname === '/') return path.join(root, 'public', 'index.html');
  if (pathname === '/api/analysis') return path.join(root, 'data', 'processed', 'analysis.json');
  if (pathname === '/api/dashboard-cube') return path.join(root, 'data', 'processed', 'dashboard-cube.json');
  if (!pathname.startsWith('/') || pathname.startsWith('//')) return null;
  const rel = pathname.slice(1);
  const file = path.resolve(root, 'public', rel);
  const relative = path.relative(path.join(root, 'public'), file);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return file;
}

function handler(req, res) {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, {
      ...SECURITY_HEADERS,
      'content-type': 'text/plain; charset=utf-8',
      allow: 'GET, HEAD',
    }).end('Method not allowed');
    return;
  }

  const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
  const file = resolveRequestPath(pathname);
  if (!file) {
    res.writeHead(404, { ...SECURITY_HEADERS, 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }

  const isDataEndpoint = pathname.startsWith('/api/') || pathname.startsWith('/data/');
  fs.readFile(file, (err, body) => {
    if (err) {
      const status = err.code === 'ENOENT' ? 404 : 500;
      const msg =
        err.code === 'ENOENT'
          ? isDataEndpoint
            ? 'Analysis not built. Run node src/ingest.js first.'
            : 'Not found'
          : 'Server error';
      res.writeHead(status, { ...SECURITY_HEADERS, 'content-type': 'text/plain; charset=utf-8' }).end(msg);
      return;
    }

    const headers = {
      ...SECURITY_HEADERS,
      'content-type': types[path.extname(file)] || 'application/octet-stream',
      'cache-control': 'no-cache',
    };

    const acceptEncoding = String(req.headers?.['accept-encoding'] || '');
    const compressible = body.length > 1024 && /\.(html|css|js|json|svg)$/.test(file);

    if (method === 'HEAD') {
      res.writeHead(200, headers).end();
      return;
    }

    if (compressible && /\bgzip\b/i.test(acceptEncoding)) {
      zlib.gzip(body, (zErr, compressed) => {
        if (zErr) {
          res.writeHead(200, headers).end(body);
          return;
        }
        res.writeHead(200, { ...headers, 'content-encoding': 'gzip', vary: 'Accept-Encoding' }).end(compressed);
      });
      return;
    }

    res.writeHead(200, headers).end(body);
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4173);
  http.createServer(handler).listen(port, '127.0.0.1', () =>
    console.log(`Zippto Intelligence running at http://127.0.0.1:${port}`)
  );
}

module.exports = { resolveRequestPath, handler };
