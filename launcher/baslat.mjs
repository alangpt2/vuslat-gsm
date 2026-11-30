// ============================================================================
//  VUSLAT GSM — Başlatıcı ve otomatik güncelleyici
// ----------------------------------------------------------------------------
//  Kurulu düzen (%LOCALAPPDATA%\Vuslat GSM):
//    vuslat.db, Yedekler\, pencere\        → DÜKKAN VERİSİ (güncelleme asla dokunmaz)
//    uygulama\baslat.mjs                   → bu dosya
//    uygulama\node\node.exe                → imzalı Node.js
//    uygulama\surumler\<sürüm>\            → program sürümleri (server, public, launcher)
//    uygulama\durum.json                   → etkin / önceki sürüm, bekleyen güncelleme
//
//  Akış: açılışta güncelleme var mı bak → varsa indir, imzasını ve SHA-256'sını doğrula,
//  veritabanını yedekle, yeni sürüme geç → aç. Yeni sürüm açılmazsa eski sürüme döner.
//  Gün içinde saatte bir kontrol eder, bulursa indirip hazırlar ve bir sonraki açılışta kurar.
// ============================================================================
import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';

const HERE = import.meta.dirname;
const INSTALLED = fs.existsSync(path.join(HERE, 'surumler'));
const APP = HERE;
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const DATA = INSTALLED ? path.dirname(APP) : path.join(LOCAL, 'Vuslat GSM');
const VERSIONS = path.join(APP, 'surumler');
const STATE_FILE = path.join(APP, 'durum.json');
const PROFILE = path.join(DATA, 'pencere');
const LOG = path.join(DATA, 'baslatici.log');
const PORT = Number(process.env.VUSLAT_PORT) || 8080;
const CHECK_EVERY = 60 * 60 * 1000;
const TAR = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
fs.mkdirSync(DATA, { recursive: true });

// ---------- Günlük ----------
function log(...a) {
  try {
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 1_000_000) fs.renameSync(LOG, LOG + '.eski');
    fs.appendFileSync(LOG, `[${new Date().toLocaleString('tr-TR')}] ${a.join(' ')}\n`);
  } catch {}
}

// ---------- Durum ----------
function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return {}; }
}
function saveState(s) {
  const tmp = STATE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2));
  fs.renameSync(tmp, STATE_FILE);
}

// Programın çalışacağı klasör (kurulu: etkin sürüm, geliştirme: depo kökü)
function appRoot(st = loadState()) {
  if (!INSTALLED) return path.resolve(HERE, '..');
  if (st.current && fs.existsSync(path.join(VERSIONS, st.current, 'server', 'index.js'))) return path.join(VERSIONS, st.current);
  // durum dosyası bozuksa en yeni sağlam sürümü bul
  const list = listVersions().reverse();
  if (!list.length) throw new Error('Kurulu sürüm bulunamadı. Lütfen kurulumu tekrar çalıştırın.');
  st.current = list[0];
  saveState(st);
  return path.join(VERSIONS, list[0]);
}

const cmp = (a, b) => {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0); }
  return 0;
};
function listVersions() {
  if (!fs.existsSync(VERSIONS)) return [];
  return fs.readdirSync(VERSIONS)
    .filter((d) => /^\d+\.\d+\.\d+$/.test(d) && fs.existsSync(path.join(VERSIONS, d, 'server', 'index.js')))
    .sort(cmp);
}
function readJson(f, def = null) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } }

// ---------- Güncelleme kaynağı ----------
function updateConfig(root) {
  const cfg = readJson(path.join(root, 'launcher', 'guncelleme.json'), {}) || {};
  const pub = (() => { try { return fs.readFileSync(path.join(root, 'launcher', 'imza.pub.pem'), 'utf8'); } catch { return null; } })();
  const base = process.env.VUSLAT_UPDATE_URL || cfg.url || (cfg.repo ? `https://github.com/${cfg.repo}/releases/latest/download` : null);
  return { latestUrl: base ? `${base.replace(/\/$/, '')}/latest.json` : null, pub };
}

async function fetchLatest(root, timeoutMs) {
  const { latestUrl, pub } = updateConfig(root);
  if (!latestUrl || !pub) return null;
  const r = await fetch(latestUrl, { signal: AbortSignal.timeout(timeoutMs), headers: { 'User-Agent': 'VuslatGSM-Guncelleyici' } });
  if (!r.ok) throw new Error(`Güncelleme bilgisi alınamadı (${r.status})`);
  const j = await r.json();
  const ok = crypto.verify(null, Buffer.from(j.manifest, 'utf8'), pub, Buffer.from(j.signature, 'base64'));
  if (!ok) throw new Error('GÜVENLİK: Güncelleme imzası geçersiz, yok sayıldı');
  const m = JSON.parse(j.manifest);
  if (m.app !== 'vuslat-gsm' || !/^\d+\.\d+\.\d+$/.test(m.version)) throw new Error('Geçersiz güncelleme bilgisi');
  return m;
}

/** İndirir, doğrular ve surumler\<v> klasörüne açar. Etkinleştirmez. */
async function download(m) {
  const dest = path.join(VERSIONS, m.version);
  if (fs.existsSync(path.join(dest, 'server', 'index.js'))) return dest;
  const r = await fetch(m.url, { signal: AbortSignal.timeout(180_000), headers: { 'User-Agent': 'VuslatGSM-Guncelleyici' } });
  if (!r.ok) throw new Error(`Paket indirilemedi (${r.status})`);
  const buf = Buffer.from(await r.arrayBuffer());
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  if (hash !== m.sha256) throw new Error('GÜVENLİK: Paket SHA-256 uyuşmuyor, kurulmadı');
  const dl = path.join(APP, 'indirilen');
  fs.mkdirSync(dl, { recursive: true });
  const file = path.join(dl, `vuslat-gsm-${m.version}.tar.gz`);
  fs.writeFileSync(file, buf);
  const tmp = dest + '.tmp';
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  execFileSync(TAR, ['-xzf', file, '-C', tmp], { windowsHide: true });
  const pkg = readJson(path.join(tmp, 'package.json'), {});
  if (pkg.version !== m.version || !fs.existsSync(path.join(tmp, 'server', 'index.js'))) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw new Error('Paket içeriği hatalı');
  }
  fs.renameSync(tmp, dest);
  fs.rmSync(file, { force: true });
  fs.writeFileSync(path.join(dest, 'NOTLAR.txt'), m.notes || '');
  log('İndirildi ve doğrulandı:', m.version);
  return dest;
}

// ---------- Veritabanı yedeği (güncelleme öncesi) ----------
async function backupDb(tag) {
  const db = path.join(DATA, 'vuslat.db');
  if (!fs.existsSync(db)) return;
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const dir = path.join(DATA, 'Yedekler');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
    const out = path.join(dir, `vuslat-guncelleme-oncesi_${tag}_${stamp}.db`);
    const d = new DatabaseSync(db);
    d.exec(`PRAGMA busy_timeout = 5000; VACUUM INTO '${out.replace(/'/g, "''")}'`);
    d.close();
    log('Güncelleme öncesi yedek:', out);
  } catch (e) {
    log('UYARI: Yedek alınamadı:', e.message);
    throw new Error('Yedek alınamadığı için güncelleme ertelendi');
  }
}

async function activate(version, st) {
  await backupDb(`${st.current || 'yok'}_to_${version}`);
  st.previous = st.current;
  st.current = version;
  st.pending = { version, since: Date.now() };
  st.staged = null;
  saveState(st);
  log('Yeni sürüm etkin:', version, '(önceki:', st.previous, ')');
}

function rollback(st, reason) {
  log('GERİ DÖNÜŞ:', st.current, '→', st.previous, '|', reason);
  st.failed = [...new Set([...(st.failed || []), st.current])];
  if (st.previous && fs.existsSync(path.join(VERSIONS, st.previous))) st.current = st.previous;
  st.previous = null;
  st.pending = null;
  st.staged = null;
  saveState(st);
}

// Sağlam açılıştan sonra: başlatıcıyı ve simgeyi güncelle, eski sürümleri temizle
function finalize(st, root) {
  try {
    for (const [from, to] of [['launcher/baslat.mjs', 'baslat.mjs'], ['launcher/simge.ico', 'simge.ico']]) {
      const src = path.join(root, from);
      const dst = path.join(APP, to);
      if (fs.existsSync(src) && (!fs.existsSync(dst) || !fs.readFileSync(src).equals(fs.readFileSync(dst)))) {
        fs.copyFileSync(src, dst + '.yeni');
        fs.renameSync(dst + '.yeni', dst);
        log('Güncellendi:', to);
      }
    }
    const keep = new Set([st.current, st.previous, st.staged].filter(Boolean));
    for (const v of listVersions()) if (!keep.has(v)) fs.rmSync(path.join(VERSIONS, v), { recursive: true, force: true });
  } catch (e) { log('Temizlik uyarısı:', e.message); }
}

// ---------- Pencere ----------
function edgePath() {
  return [
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(LOCAL, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ].find((p) => fs.existsSync(p));
}
function openWindow(url) {
  if (process.env.VUSLAT_PENCERE === '0') return null; // test modu: pencere açma
  const edge = edgePath();
  if (!edge) {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    return null;
  }
  return spawn(edge, [
    `--app=${url}`, `--user-data-dir=${PROFILE}`, '--no-first-run', '--no-default-browser-check', '--start-maximized',
    '--autoplay-policy=no-user-gesture-required', '--hide-crash-restore-bubble', '--disable-session-crashed-bubble',
    '--disable-features=Translate,msEdgeSidebarV2,msHubApps',
  ], { stdio: 'ignore' });
}
async function alive(port) {
  try { return (await fetch(`http://127.0.0.1:${port}/api/auth/state`, { signal: AbortSignal.timeout(1200) })).ok; }
  catch { return false; }
}
function documentsDir() {
  try {
    const out = execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders', '/v', 'Personal'], { encoding: 'utf8', windowsHide: true });
    const m = /Personal\s+REG_\w+\s+(.+)/.exec(out);
    if (m) return m[1].trim().replace(/%([^%]+)%/g, (_, k) => process.env[k] || '');
  } catch {}
  return path.join(os.homedir(), 'Documents');
}
function spawnSelf(args) {
  spawn(process.execPath, [path.join(APP, 'baslat.mjs'), ...args], {
    detached: true, windowsHide: true, stdio: 'ignore', env: process.env, cwd: APP,
  }).unref();
}

// ============================================================================
//  Ana süreç: güncelle → arka plan sürecini başlat → çık
// ============================================================================
async function main() {
  const waitPid = Number((process.argv.find((a) => a.startsWith('--wait=')) || '').slice(7));
  if (waitPid) {
    for (let i = 0; i < 100; i++) { try { process.kill(waitPid, 0); await new Promise((r) => setTimeout(r, 150)); } catch { break; } }
  }
  for (let p = PORT; p < PORT + 10; p++) {
    if (await alive(p)) { openWindow(`http://localhost:${p}`); return setTimeout(() => process.exit(0), 300); }
  }

  if (INSTALLED) {
    const st = loadState();
    try {
      // Önceki denemede açılmayan sürüm → geri dön
      if (st.pending?.failed) rollback(st, 'yeni sürüm düzgün açılmadı');
      // Gün içinde indirilmiş güncelleme → kur
      if (st.staged && st.staged !== st.current && fs.existsSync(path.join(VERSIONS, st.staged, 'server', 'index.js'))) {
        await activate(st.staged, st);
      } else if (!st.pending) {
        // Açılışta hızlı kontrol (internet yoksa birkaç saniyede vazgeçer)
        const m = await fetchLatest(appRoot(st), 4000).catch((e) => { log('Kontrol atlandı:', e.message); return null; });
        st.lastCheck = Date.now();
        saveState(st);
        if (m && cmp(m.version, st.current) > 0 && !(st.failed || []).includes(m.version)) {
          await download(m);
          await activate(m.version, st);
        }
      }
    } catch (e) { log('Güncelleme hatası (eski sürümle devam):', e.message); }
  }
  spawnSelf(['--child']);
  setTimeout(() => process.exit(0), 200);
}

// ============================================================================
//  Arka plan süreci: sunucuyu çalıştırır, pencereyi izler, saatte bir kontrol eder
// ============================================================================
async function child() {
  const st = loadState();
  let root;
  try { root = appRoot(st); } catch (e) { log('HATA:', e.message); process.exit(1); }
  const version = readJson(path.join(root, 'package.json'), {}).version || '?';
  process.env.VUSLAT_DATA_DIR ||= DATA;
  process.env.VUSLAT_EXTRA_BACKUP_DIR ||= path.join(documentsDir(), 'Vuslat GSM Yedekler');

  const status = { checking: false, lastCheck: st.lastCheck || null, staged: st.staged || null, error: null, notes: null, justUpdated: st.showNotes || null };
  let win = null;
  let readyTimer = null;

  const checkNow = async () => {
    if (!INSTALLED || status.checking) return;
    status.checking = true;
    try {
      const s = loadState();
      const m = await fetchLatest(root, 15000);
      s.lastCheck = status.lastCheck = Date.now();
      if (m && cmp(m.version, s.current) > 0 && !(s.failed || []).includes(m.version)) {
        await download(m);
        s.staged = status.staged = m.version;
        status.notes = m.notes || '';
      }
      saveState(s);
      status.error = null;
    } catch (e) { status.error = e.message; log('Kontrol hatası:', e.message); }
    finally { status.checking = false; }
  };

  const restart = () => {
    log('Yeniden başlatılıyor (güncelleme için)');
    spawnSelf([`--wait=${process.pid}`]);
    try { win?.kill(); } catch {}
    setTimeout(() => process.exit(0), 200);
  };

  globalThis.__vsHost = {
    status: () => ({ installed: INSTALLED, ...status, staged: status.staged }),
    checkNow,
    restart,
    notesSeen: () => { const s = loadState(); delete s.showNotes; saveState(s); status.justUpdated = null; },
    ready: () => {
      const s = loadState();
      if (!s.pending) return;
      clearTimeout(readyTimer);
      log('Sürüm sağlam açıldı:', s.current);
      const notes = (() => { try { return fs.readFileSync(path.join(root, 'NOTLAR.txt'), 'utf8'); } catch { return ''; } })();
      s.showNotes = status.justUpdated = { version: s.current, notes };
      s.pending = null;
      saveState(s);
      finalize(s, root);
    },
  };

  try {
    const { startServer } = await import(pathToFileURL(path.join(root, 'server', 'index.js')).href);
    const info = await startServer({ port: PORT, quiet: true });
    log(`Sürüm ${version} çalışıyor:`, info.local, ...info.lan);
    win = openWindow(info.local);
    if (win) win.on('exit', () => { log('Pencere kapandı'); setTimeout(() => process.exit(0), 300); });
  } catch (e) {
    log('BAŞLATMA HATASI:', e?.stack || e);
    const s = loadState();
    if (INSTALLED && s.pending) { rollback(s, e.message); spawnSelf([]); }
    setTimeout(() => process.exit(1), 300);
    return;
  }

  if (INSTALLED) {
    // Yeni sürüm 2 dakika içinde arayüzden "hazırım" demezse eski sürüme dön
    if (st.pending) {
      readyTimer = setTimeout(() => {
        const s = loadState();
        if (s.pending) { s.pending.failed = true; saveState(s); log('Arayüz açılmadı, geri dönülüyor'); restart(); }
      }, 120_000);
    } else finalize(st, root);
    setTimeout(checkNow, 60_000);
    setInterval(checkNow, CHECK_EVERY);
  }
}

process.on('uncaughtException', (e) => log('Beklenmeyen hata:', e?.stack || e));
if (process.argv.includes('--child')) child();
else main();
