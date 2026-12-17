import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { exec } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT, DB_PATH } from './db.js';
import { match } from './router.js';
import { HttpError } from './util.js';
import { userFromToken, parseCookies, cleanupSessions } from './auth.js';
import { scheduleBackups } from './backup.js';

import './routes/admin.js';
import './routes/catalog.js';
import './routes/parties.js';
import './routes/sales.js';
import './routes/devices.js';
import './routes/repairs.js';
import './routes/cash.js';
import './routes/labels.js';

const PUBLIC = path.join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

function send(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 12_000_000) { reject(new HttpError(413, 'İstek çok büyük')); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new HttpError(400, 'Geçersiz JSON')); }
    });
    req.on('error', reject);
  });
}

function serveFile(res, base, rel, cache = 'no-cache') {
  const file = path.normalize(path.join(base, rel));
  if (!file.startsWith(base)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Bulunamadı'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': cache,
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(data);
  });
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || !path.extname(rel)) rel = '/index.html';
  serveFile(res, PUBLIC, rel);
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;

  if (!pathname.startsWith('/api/')) return serveStatic(req, res, pathname);

  try {
    const m = match(req.method, pathname);
    if (!m) throw new HttpError(404, 'Bilinmeyen adres');
    if (m.methodNotAllowed) throw new HttpError(405, 'Yöntem desteklenmiyor');

    const token = parseCookies(req.headers.cookie).vs_session;
    const user = userFromToken(token);
    const { auth } = m.route;
    if (auth !== 'none' && !user) throw new HttpError(401, 'Oturum süresi doldu, lütfen tekrar giriş yapın');
    if (auth === 'admin' && user.role !== 'admin') throw new HttpError(403, 'Bu işlem için yönetici yetkisi gerekir');

    // Basit CSRF koruması: veri değiştiren isteklerde özel başlık zorunlu
    if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'vuslat') throw new HttpError(403, 'Geçersiz istek');

    const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ? await readBody(req) : {};
    const query = Object.fromEntries(url.searchParams);
    const result = await m.route.handler({ req, res, params: m.params, query, body, user, token });
    if (result !== undefined && !res.headersSent) send(res, 200, result);
  } catch (e) {
    if (res.headersSent) return;
    if (e instanceof HttpError) return send(res, e.status, { error: e.message });
    if (String(e.message).includes('FOREIGN KEY')) return send(res, 400, { error: 'Bağlı kayıtlar olduğu için işlem yapılamadı' });
    console.error(`[HATA] ${req.method} ${pathname}:`, e);
    send(res, 500, { error: 'Beklenmeyen bir hata oluştu: ' + e.message });
  }
}

export function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  return out;
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    const onErr = (e) => { server.off('listening', onOk); reject(e); };
    const onOk = () => { server.off('error', onErr); resolve(port); };
    server.once('error', onErr);
    server.once('listening', onOk);
    server.listen(port, '0.0.0.0');
  });
}

/** Sunucuyu başlatır. Port doluysa sıradaki 10 portu dener. */
export async function startServer({ port = Number(process.env.PORT) || 8080, quiet = false } = {}) {
  const server = http.createServer(handle);
  let used = null;
  for (let p = port; p < port + 10; p++) {
    try { used = await listen(server, p); break; }
    catch (e) { if (e.code !== 'EADDRINUSE') throw e; }
  }
  if (!used) throw new Error(`${port}-${port + 9} arası portların hepsi dolu`);
  cleanupSessions();
  scheduleBackups();
  const info = { server, port: used, local: `http://localhost:${used}`, lan: lanAddresses().map((ip) => `http://${ip}:${used}`) };
  if (!quiet) {
    console.log('\n  ==============================================');
    console.log('    VUSLAT GSM - Stok & Teknik Servis Programı');
    console.log('  ==============================================');
    console.log(`  Bu bilgisayardan : ${info.local}`);
    for (const u of info.lan) console.log(`  Telefon/tabletten: ${u}`);
    console.log(`  Veritabanı       : ${DB_PATH}\n`);
  }
  return info;
}

// Doğrudan "node server/index.js" ile çalıştırıldıysa
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer().then((info) => {
    if (process.argv.includes('--open') && process.platform === 'win32') exec(`start "" ${info.local}`);
  }).catch((e) => { console.error(e.message); process.exit(1); });
}
