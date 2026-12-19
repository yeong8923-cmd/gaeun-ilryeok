#!/usr/bin/env node
/* =========================================================================
   개운일력 · 로컬 개발 서버 (Node 18+)
   -------------------------------------------------------------------------
   public/ 정적 파일 + Cloudflare Pages Functions(functions/api/*) 를 로컬에서 실행.
   KV 바인딩은 메모리 Map 으로 흉내 내며, 환경변수로 모드를 바꿀 수 있습니다.

     node scripts/dev-server.mjs
     LAUNCH_MODE=paid_toss node scripts/dev-server.mjs
     PORT=8788 LAUNCH_MODE=paid_toss TOSS_SECRET_KEY=test_sk_... node scripts/dev-server.mjs
   ========================================================================= */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleOrders } from '../functions/api/orders.js';
import { handleConfirm } from '../functions/api/confirm.js';
import { handleReport } from '../functions/api/report.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(HERE, '..', 'public');
const PORT = Number(process.env.PORT || 8788);

/* 메모리 KV (Cloudflare KV 대체) */
function memoryKV() {
  const map = new Map();
  return {
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
    async delete(k) { map.delete(k); },
    _map: map
  };
}

const env = {
  LAUNCH_MODE: process.env.LAUNCH_MODE || undefined,
  REPORT_HMAC_SECRET: process.env.REPORT_HMAC_SECRET || undefined,
  TOSS_SECRET_KEY: process.env.TOSS_SECRET_KEY || undefined,
  GAEUN_KV: process.env.USE_KV === '0' ? undefined : memoryKV()
};

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost:' + PORT);
    const pathname = decodeURIComponent(url.pathname);

    if (pathname.startsWith('/api/')) {
      const init = { method: req.method, headers: { 'Content-Type': req.headers['content-type'] || 'application/json' } };
      if (req.method !== 'GET' && req.method !== 'HEAD') init.body = await readBody(req);
      const request = new Request(url.toString(), init);
      const context = { request, env };
      let response;
      if (pathname === '/api/orders') response = await handleOrders(context);
      else if (pathname === '/api/confirm') response = await handleConfirm(context);
      else if (pathname === '/api/report') response = await handleReport(context);
      else response = new Response(JSON.stringify({ ok: false, code: 'NOT_FOUND' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
      res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
      res.end(await response.text());
      return;
    }

    /* 정적 파일 */
    let rel = pathname === '/' ? '/index.html' : pathname;
    if (!path.extname(rel)) rel += '.html';
    const filePath = path.join(PUBLIC_DIR, path.normalize(rel));
    if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error(err);
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, code: 'DEV_SERVER_ERROR', message: String(err && err.message || err) }));
  }
});

server.listen(PORT, () => {
  const mode = env.LAUNCH_MODE || (env.TOSS_SECRET_KEY ? 'paid_toss' : 'free_viral');
  console.log(`[개운일력 dev] http://localhost:${PORT}  ·  mode≈${mode}  ·  KV=${env.GAEUN_KV ? 'memory' : 'off'}`);
});
