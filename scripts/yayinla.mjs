// ============================================================================
//  Yeni sürüm yayınla:  npm run yayinla -- <patch|minor|major|x.y.z> "Yenilik notları"
//  Seçenekler:
//    --yerel                 GitHub'a yüklemez, sadece dist/release içine hazırlar (test için)
//    --url=http://...        Paket adresini bu taban adrese göre yazar (yerel test sunucusu)
//  İmza anahtarı: %USERPROFILE%\.vuslat-gsm\imza-anahtari.pem  (YEDEKLEYİN, kaybolursa
//  kurulu programlar yeni güncellemeleri kabul etmez)
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const [bump = 'patch', notes = ''] = args.filter((a) => !a.startsWith('--'));
const KEY_DIR = path.join(os.homedir(), '.vuslat-gsm');
const KEY = path.join(KEY_DIR, 'imza-anahtari.pem');
const PUB = path.join(ROOT, 'launcher', 'imza.pub.pem');
const CFG = path.join(ROOT, 'launcher', 'guncelleme.json');
const TAR = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
const sh = (cmd, a, opts = {}) => execFileSync(cmd, a, { cwd: ROOT, stdio: 'inherit', ...opts });
const die = (m) => { console.error('\n  HATA: ' + m + '\n'); process.exit(1); };

// --- Anahtar
if (!fs.existsSync(KEY)) {
  if (fs.existsSync(PUB)) die(`İmza anahtarı bulunamadı: ${KEY}\n  Yedekten geri koyun. Yeni anahtar üretilirse kurulu programlar güncellemeyi reddeder.`);
  fs.mkdirSync(KEY_DIR, { recursive: true });
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(KEY, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  fs.writeFileSync(PUB, publicKey.export({ type: 'spki', format: 'pem' }));
  console.log(`  Yeni imza anahtarı oluşturuldu: ${KEY}\n  >>> Bu dosyayı güvenli bir yere yedekleyin! <<<`);
}
const privateKey = crypto.createPrivateKey(fs.readFileSync(KEY));
const derivedPub = crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' });
if (fs.readFileSync(PUB, 'utf8').trim() !== String(derivedPub).trim()) die('launcher/imza.pub.pem ile özel anahtar uyuşmuyor');

// --- Sürüm
const pkgFile = path.join(ROOT, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
const cur = pkg.version.split('.').map(Number);
let next;
if (/^\d+\.\d+\.\d+$/.test(bump)) next = bump;
else if (bump === 'major') next = `${cur[0] + 1}.0.0`;
else if (bump === 'minor') next = `${cur[0]}.${cur[1] + 1}.0`;
else next = `${cur[0]}.${cur[1]}.${cur[2] + 1}`;
const cmpv = (a, b) => a.split('.').map(Number).reduce((r, x, i) => r || x - b.split('.').map(Number)[i], 0);
if (cmpv(next, pkg.version) <= 0 && !flags.ayni) die(`Yeni sürüm (${next}) mevcut sürümden (${pkg.version}) büyük olmalı`);

// --- Güvenlik kontrolleri: göçler veri silmesin
const dbSrc = fs.readFileSync(path.join(ROOT, 'server', 'db.js'), 'utf8');
const mig = /const MIGRATIONS = \[([\s\S]*?)\n\];/.exec(dbSrc)?.[1] || '';
if (/DROP\s+(TABLE|COLUMN)|DELETE\s+FROM|TRUNCATE/i.test(mig.replace(/\/\/.*$/gm, ''))) die('Veritabanı göçünde veri silen komut var (DROP/DELETE). Yayın durduruldu.');

// --- Sözdizimi kontrolü
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (e.name === 'vendor' ? [] : walk(path.join(d, e.name))) : e.name.endsWith('.js') || e.name.endsWith('.mjs') ? [path.join(d, e.name)] : []);
for (const f of [...walk(path.join(ROOT, 'server')), ...walk(path.join(ROOT, 'public', 'js')), ...walk(path.join(ROOT, 'launcher'))]) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { die(`Sözdizimi hatası: ${f}\n${e.stderr}`); }
}

const cfg = JSON.parse(fs.readFileSync(CFG, 'utf8'));
if (!flags.yerel && !cfg.repo) die('launcher/guncelleme.json içinde "repo" ayarlı değil');

// --- Kurulum betiğine depo adresini ve açık anahtarı işle
const kurFile = path.join(ROOT, 'launcher', 'kur.ps1');
let kur = fs.readFileSync(kurFile, 'utf8');
kur = kur
  .replace(/^\$Repo = '.*'$/m, () => `$Repo = '${cfg.repo || ''}'`)
  .replace(/\$PubKey = @'\r?\n[\s\S]*?'@/, () => `$PubKey = @'\n${fs.readFileSync(PUB, 'utf8').trim()}\n'@`);
if (cfg.repo) kur = kur.replace(/raw\.githubusercontent\.com\/\S+?\/main\/launcher\/kur\.ps1/, () => `raw.githubusercontent.com/${cfg.repo}/main/launcher/kur.ps1`);
fs.writeFileSync(kurFile, kur);

pkg.version = next;
fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');
console.log(`\n  Sürüm: ${pkg.version}`);

// --- Paket
sh(process.execPath, ['build/vendor-three.cjs']);
fs.copyFileSync(path.join(ROOT, 'build', 'icon.ico'), path.join(ROOT, 'launcher', 'simge.ico'));
const outDir = path.join(ROOT, 'dist', 'release');
fs.mkdirSync(outDir, { recursive: true });
const file = `vuslat-gsm-${next}.tar.gz`;
const tarball = path.join(outDir, file);
sh(TAR, ['-czf', tarball, 'server', 'public', 'launcher', 'package.json']);
const buf = fs.readFileSync(tarball);
const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
const url = flags.url ? `${String(flags.url).replace(/\/$/, '')}/${file}` : `https://github.com/${cfg.repo}/releases/download/v${next}/${file}`;
const manifest = JSON.stringify({ app: 'vuslat-gsm', version: next, file, url, sha256, size: buf.length, notes, date: new Date().toISOString() });
const signature = crypto.sign(null, Buffer.from(manifest, 'utf8'), privateKey).toString('base64');
fs.writeFileSync(path.join(outDir, 'latest.json'), JSON.stringify({ manifest, signature }, null, 2));
fs.copyFileSync(path.join(ROOT, 'launcher', 'kur.ps1'), path.join(outDir, 'kur.ps1'));
console.log(`  Paket: ${tarball} (${(buf.length / 1024 / 1024).toFixed(2)} MB)`);

if (flags.yerel) { console.log('  Yerel paket hazır (GitHub\'a yüklenmedi).\n'); process.exit(0); }

// --- GitHub
const gh = fs.existsSync('C:\\Program Files\\GitHub CLI\\gh.exe') ? 'C:\\Program Files\\GitHub CLI\\gh.exe' : 'gh';
const git = fs.existsSync('C:\\Program Files\\Git\\cmd\\git.exe') ? 'C:\\Program Files\\Git\\cmd\\git.exe' : 'git';
sh(git, ['add', '-A']);
try { sh(git, ['commit', '-m', `Sürüm ${next}${notes ? ': ' + notes : ''}`]); } catch {}
sh(git, ['tag', `v${next}`]);
sh(git, ['push', 'origin', 'HEAD', '--tags']);
sh(gh, ['release', 'create', `v${next}`, tarball, path.join(outDir, 'latest.json'), path.join(outDir, 'kur.ps1'),
  '--repo', cfg.repo, '--title', `Vuslat GSM ${next}`, '--notes', notes || `Sürüm ${next}`]);
console.log(`\n  Yayınlandı: v${next}. Dükkandaki programlar bir sonraki kontrolde otomatik güncellenecek.\n`);
