import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { db, DATA_DIR, getSetting, setSetting } from './db.js';
import { localDate } from './util.js';

export function backupDirs() {
  const dirs = [path.join(DATA_DIR, 'Yedekler')];
  // Varsayılan ek yedek yeri (örn. OneDrive\Belgeler\Vuslat GSM Yedekler)
  const auto = (process.env.VUSLAT_EXTRA_BACKUP_DIR || '').trim();
  if (auto) dirs.push(auto);
  const extra = (getSetting('backup_dir') || '').trim();
  if (extra && !dirs.some((d) => path.resolve(d) === path.resolve(extra))) dirs.push(extra);
  return dirs;
}

function stamp() {
  const d = new Date();
  const z = (n) => String(n).padStart(2, '0');
  return `${localDate(d)}_${z(d.getHours())}-${z(d.getMinutes())}-${z(d.getSeconds())}`;
}

function vacuumInto(file) {
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
}

/** Veritabanının tutarlı bir kopyasını tüm yedek klasörlerine yazar */
export function backupNow() {
  const name = `vuslat-yedek_${stamp()}.db`;
  const results = [];
  let first = null;
  for (const dir of backupDirs()) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, name);
      if (!first) {
        vacuumInto(file);
        first = file;
      } else {
        fs.copyFileSync(first, file);
      }
      prune(dir);
      results.push({ dir, ok: true });
    } catch (e) {
      results.push({ dir, ok: false, error: e.message });
    }
  }
  if (first) setSetting('last_backup', new Date().toISOString());
  return { file: name, results };
}

function prune(dir) {
  const keep = Math.max(3, parseInt(getSetting('backup_keep', '30'), 10) || 30);
  const files = fs
    .readdirSync(dir)
    .filter((f) => /^vuslat-yedek_.*\.db$/.test(f))
    .sort()
    .reverse();
  for (const f of files.slice(keep)) {
    try { fs.unlinkSync(path.join(dir, f)); } catch {}
  }
}

/** İndirme için geçici kopya oluşturur */
export function tempBackupFile() {
  const file = path.join(os.tmpdir(), `vuslat-indir_${stamp()}.db`);
  vacuumInto(file);
  return file;
}

/** Bugün yedek alınmadıysa alır. Program açılışında ve saatte bir çalışır. */
export function scheduleBackups() {
  const check = () => {
    try {
      const last = getSetting('last_backup');
      const lastDay = last ? localDate(new Date(last)) : null;
      if (lastDay !== localDate()) {
        const r = backupNow();
        console.log(`  [yedek] Günlük yedek alındı: ${r.file}`);
      }
    } catch (e) {
      console.error('  [yedek] HATA:', e.message);
    }
  };
  check();
  setInterval(check, 60 * 60 * 1000).unref();
}
