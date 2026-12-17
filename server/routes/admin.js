import fs from 'node:fs';
import os from 'node:os';
import { route } from '../router.js';
import { all, get, run, getSetting, setSetting, SCHEMA_VERSION } from '../db.js';
import { APP_VERSION } from '../version.js';
import { hashPassword, verifyPassword, createSession, destroySession, sessionCookie } from '../auth.js';
import { bad, need, str, HttpError, notFound } from '../util.js';
import { backupNow, tempBackupFile, backupDirs } from '../backup.js';

// ---------- Oturum ----------
route('GET', '/api/auth/state', ({ user }) => ({
  needsSetup: get('SELECT COUNT(*) n FROM users').n === 0,
  user,
  shop_name: getSetting('shop_name'),
}), { auth: 'none' });

route('POST', '/api/auth/setup', ({ body, res }) => {
  if (get('SELECT COUNT(*) n FROM users').n > 0) throw bad('Kurulum zaten yapılmış');
  const name = need(str(body.name, 80), 'Ad Soyad');
  const username = need(str(body.username, 40), 'Kullanıcı adı');
  validatePassword(body.password);
  const id = run(
    `INSERT INTO users(username, name, password_hash, role) VALUES(?,?,?, 'admin')`,
    username, name, hashPassword(body.password)
  ).id;
  res.setHeader('Set-Cookie', sessionCookie(createSession(id)));
  return { ok: true };
}, { auth: 'none' });

const failed = new Map();
route('POST', '/api/auth/login', async ({ body, res, req }) => {
  const ip = req.socket.remoteAddress;
  const f = failed.get(ip) || { n: 0, t: 0 };
  if (f.n >= 5 && Date.now() - f.t < 60_000) throw new HttpError(429, 'Çok fazla hatalı deneme. 1 dakika bekleyin.');
  const u = get('SELECT * FROM users WHERE username=? AND active=1', str(body.username, 40) || '');
  if (!u || !verifyPassword(body.password || '', u.password_hash)) {
    failed.set(ip, { n: f.n + 1, t: Date.now() });
    await new Promise((r) => setTimeout(r, 400));
    throw new HttpError(401, 'Kullanıcı adı veya şifre hatalı');
  }
  failed.delete(ip);
  res.setHeader('Set-Cookie', sessionCookie(createSession(u.id)));
  return { ok: true };
}, { auth: 'none' });

route('POST', '/api/auth/logout', ({ res, token }) => {
  destroySession(token);
  res.setHeader('Set-Cookie', sessionCookie('', 0));
  return { ok: true };
}, { auth: 'none' });

route('POST', '/api/auth/password', ({ body, user }) => {
  const u = get('SELECT * FROM users WHERE id=?', user.id);
  if (!verifyPassword(body.current || '', u.password_hash)) throw bad('Mevcut şifre hatalı');
  validatePassword(body.password);
  run('UPDATE users SET password_hash=? WHERE id=?', hashPassword(body.password), user.id);
  return { ok: true };
});

function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < 4) throw bad('Şifre en az 4 karakter olmalı');
}

// ---------- Kullanıcılar ----------
route('GET', '/api/users', () =>
  all('SELECT id, username, name, role, active, created_at FROM users ORDER BY active DESC, name')
);
// Teknisyen seçimi için herkes aktif kullanıcı listesini görebilir
route('GET', '/api/users/active', () =>
  all('SELECT id, name FROM users WHERE active=1 ORDER BY name')
);

route('POST', '/api/users', ({ body }) => {
  const username = need(str(body.username, 40), 'Kullanıcı adı');
  if (get('SELECT id FROM users WHERE username=?', username)) throw bad('Bu kullanıcı adı zaten var');
  validatePassword(body.password);
  const role = body.role === 'admin' ? 'admin' : 'staff';
  return {
    id: run(
      'INSERT INTO users(username, name, password_hash, role) VALUES(?,?,?,?)',
      username, need(str(body.name, 80), 'Ad Soyad'), hashPassword(body.password), role
    ).id,
  };
}, { auth: 'admin' });

route('PUT', '/api/users/:id', ({ params, body, user }) => {
  const u = get('SELECT * FROM users WHERE id=?', params.id);
  if (!u) throw notFound();
  const role = body.role === 'admin' ? 'admin' : 'staff';
  const active = body.active ? 1 : 0;
  if (u.id === user.id && (role !== 'admin' || !active)) throw bad('Kendi yönetici yetkinizi kaldıramazsınız');
  if (u.role === 'admin' && (role !== 'admin' || !active)) {
    const admins = get(`SELECT COUNT(*) n FROM users WHERE role='admin' AND active=1 AND id<>?`, u.id).n;
    if (admins === 0) throw bad('En az bir aktif yönetici olmalı');
  }
  run('UPDATE users SET name=?, role=?, active=? WHERE id=?', need(str(body.name, 80), 'Ad Soyad'), role, active, u.id);
  if (body.password) {
    validatePassword(body.password);
    run('UPDATE users SET password_hash=? WHERE id=?', hashPassword(body.password), u.id);
    run('DELETE FROM sessions WHERE user_id=? ', u.id);
  }
  if (!active) run('DELETE FROM sessions WHERE user_id=?', u.id);
  return { ok: true };
}, { auth: 'admin' });

// ---------- Ayarlar ----------
const PUBLIC_SETTINGS = [
  'shop_name', 'shop_subtitle', 'shop_phone', 'shop_address', 'receipt_footer', 'service_terms',
  'wa_ready_template', 'wa_received_template', 'default_warranty_days', 'print_size',
  'label_printer', 'label_method', 'label_width', 'label_height', 'label_gap', 'label_header', 'label_prefix',
  'label_digits', 'label_next_no', 'label_density', 'label_speed', 'label_offset_x', 'label_offset_y',
  'label_flip', 'label_invert', 'label_thousands', 'label_upper',
];
const ADMIN_SETTINGS = ['backup_dir', 'backup_keep', 'last_backup'];

route('GET', '/api/settings', ({ user }) => {
  const keys = user.role === 'admin' ? [...PUBLIC_SETTINGS, ...ADMIN_SETTINGS] : PUBLIC_SETTINGS;
  const out = {};
  for (const k of keys) out[k] = getSetting(k, '');
  if (user.role === 'admin') out.backup_dirs = backupDirs();
  return out;
});

route('PUT', '/api/settings', ({ body }) => {
  for (const k of [...PUBLIC_SETTINGS, 'backup_dir', 'backup_keep']) {
    if (k in body) setSetting(k, str(body[k], 5000) ?? '');
  }
  return { ok: true };
}, { auth: 'admin' });

route('POST', '/api/backup', () => backupNow(), { auth: 'admin' });

// Telefon/tabletten bağlanma adresleri
route('GET', '/api/system', ({ req }) => {
  const port = req.socket.localPort;
  const lan = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) lan.push(`http://${a.address}:${port}`);
  }
  return { port, lan, version: APP_VERSION, schema: SCHEMA_VERSION };
});

// ---------- Otomatik güncelleme (başlatıcı ile iletişim) ----------
// Başlatıcı globalThis.__vsHost nesnesini sağlar; geliştirme modunda yoktur.
const host = () => globalThis.__vsHost || null;

route('POST', '/api/system/ready', () => { host()?.ready?.(); return { ok: true }; }, { auth: 'none' });

route('GET', '/api/system/update', () => {
  const h = host();
  return h ? { managed: true, version: APP_VERSION, ...h.status() } : { managed: false, version: APP_VERSION };
});

route('POST', '/api/system/update/check', async () => {
  const h = host();
  if (!h) throw bad('Geliştirme modunda otomatik güncelleme kapalı');
  await h.checkNow();
  return { ok: true, ...h.status() };
});

route('POST', '/api/system/update/notes-seen', () => { host()?.notesSeen?.(); return { ok: true }; });

route('POST', '/api/system/restart', () => {
  const h = host();
  if (!h) throw bad('Geliştirme modunda yeniden başlatma yok');
  setTimeout(() => h.restart(), 300);
  return { ok: true };
});

route('GET', '/api/backup/download', ({ res }) => {
  const file = tempBackupFile();
  const name = file.split(/[\\/]/).pop().replace('vuslat-indir', 'vuslat-yedek');
  res.writeHead(200, {
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': `attachment; filename="${name}"`,
  });
  const s = fs.createReadStream(file);
  s.pipe(res);
  s.on('close', () => fs.unlink(file, () => {}));
  return undefined; // yanıt stream ile gönderildi
}, { auth: 'admin' });
