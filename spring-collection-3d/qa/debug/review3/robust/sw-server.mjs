// tiny static server with the headers netlify.toml asks for; the folder it serves can be switched while it runs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = new URL('./sw/', import.meta.url).pathname; let cur = 'v1'; const hits = [];
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json; charset=utf-8' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__switch') { cur = u.searchParams.get('to'); hits.length = 0; res.end('now ' + cur); return; }
  if (u.pathname === '/__hits') { res.end(JSON.stringify(hits)); return; }
  let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, cur, p); const ok = f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile();
  hits.push((ok ? 200 : 404) + ' ' + p + ' [' + cur + ']');
  if (!ok) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
  const h = { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' };
  if (p.startsWith('/assets/')) h['Cache-Control'] = 'public, max-age=31536000, immutable'; else if (p.startsWith('/icons/')) h['Cache-Control'] = 'public, max-age=86400'; else h['Cache-Control'] = 'no-cache';
  res.writeHead(200, h); fs.createReadStream(f).pipe(res);
}).listen(4314, '127.0.0.1', () => console.log('sw-server on 4314'));
