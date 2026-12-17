// Barkod etiketi (Xprinter XP-480B / TSPL) ve barkod okutma
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { route } from '../router.js';
import { all, get, run, tx, getSetting, setSetting } from '../db.js';
import { bad, notFound, scrub } from '../util.js';

// ---------- Etiket kodu (UV001, UV002…) — ürünler ve telefonlar aynı sırayı kullanır ----------
/** Okuyucudan gelen kodu sadeleştirir (Türkçe klavye İ/ı karışıklığı, boşluk). */
export const normCode = (c) => String(c ?? '').trim().replace(/[İı]/g, 'I').replace(/i/g, 'I').toUpperCase();

function codeTaken(code) {
  return !!(get('SELECT 1 FROM products WHERE code=? OR barcode=?', code, code)
    || get('SELECT 1 FROM devices WHERE code=?', code));
}
/** Yeni benzersiz kod üretir ve sırayı ilerletir. tx() içinde çağrılmalı. */
export function nextLabelCode() {
  const prefix = normCode(getSetting('label_prefix', 'UV'));
  const digits = Math.max(1, Math.min(8, parseInt(getSetting('label_digits', '3'), 10) || 3));
  let n = Math.max(1, parseInt(getSetting('label_next_no', '1'), 10) || 1);
  let code;
  do { code = `${prefix}${String(n).padStart(digits, '0')}`; n++; } while (codeTaken(code));
  setSetting('label_next_no', n);
  return code;
}

// Kodu olmayan eski kayıtlara kod ver (ilk açılışta bir kez iş görür)
tx(() => {
  for (const r of all('SELECT id FROM products WHERE code IS NULL ORDER BY id')) run('UPDATE products SET code=? WHERE id=?', nextLabelCode(), r.id);
  for (const r of all("SELECT id FROM devices WHERE code IS NULL AND status='stock' ORDER BY id")) run('UPDATE devices SET code=? WHERE id=?', nextLabelCode(), r.id);
});

// ---------- Barkod okutma: kod / fabrika barkodu / IMEI ----------
route('GET', '/api/scan/:code', ({ params, user }) => {
  const raw = String(params.code || '').trim();
  const code = normCode(raw);
  if (!code) throw bad('Kod boş');
  const p = get(
    `SELECT p.*, c.name category_name FROM products p LEFT JOIN categories c ON c.id=p.category_id
     WHERE (p.code=? OR p.barcode=? OR p.barcode=?) ORDER BY p.active DESC LIMIT 1`, code, raw, code);
  if (p) return { type: 'product', item: scrub(user, p) };
  const d = get(
    `SELECT d.* FROM devices d WHERE d.code=? OR d.imei=? OR d.imei2=?
     ORDER BY (d.status='stock') DESC, d.id DESC LIMIT 1`, code, raw, raw);
  if (d) return { type: 'device', item: scrub(user, d) };
  throw notFound(`"${raw}" koduna ait ürün veya cihaz bulunamadı`);
});

// ---------- Yazıcı ----------
const PS_ENCODED = Buffer.from(fs.readFileSync(path.join(import.meta.dirname, '..', 'yazici.ps1'), 'utf8'), 'utf16le').toString('base64');
function ps(env) {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', PS_ENCODED],
      { env: { ...process.env, ...env }, windowsHide: true, timeout: 90_000, maxBuffer: 4 << 20 },
      (err, stdout) => {
        try { resolve(JSON.parse(String(stdout).trim())); }
        catch { resolve({ ok: false, hata: err?.message || 'Yazıcıya ulaşılamadı (PowerShell yanıt vermedi)' }); }
      });
  });
}

function cfg() {
  const n = (k, d) => { const v = Number(String(getSetting(k, d)).replace(',', '.')); return Number.isFinite(v) ? v : Number(d); };
  return {
    printer: getSetting('label_printer', ''),
    method: getSetting('label_method', 'raw'),
    w: n('label_width', 60), h: n('label_height', 40), gap: n('label_gap', 2),
    density: Math.max(0, Math.min(15, Math.round(n('label_density', 8)))),
    speed: Math.max(1, Math.min(6, Math.round(n('label_speed', 4)))),
    flip: getSetting('label_flip', '0') === '1',
    invert: getSetting('label_invert', '0') === '1',
  };
}

/** Yazıcı seçilmemişse etiket yazıcısını kendisi bulur ve kaydeder. */
const LABEL_RE = /xprinter|xp-|label|etiket|tsc|tspl|zebra|godex/i;
async function autoPrinter() {
  const r = await ps({ VS_ISLEM: 'liste' });
  const list = r.ok ? r.yazicilar || [] : [];
  const p = list.find((x) => LABEL_RE.test(`${x.ad} ${x.surucu}`)) || list.find((x) => /^USB/i.test(x.port || '') && !/pdf|fax|onenote/i.test(x.ad));
  if (p) setSetting('label_printer', p.ad);
  return p?.ad || '';
}

function tsplHead(c) {
  return [
    `SIZE ${c.w} mm,${c.h} mm`, `GAP ${c.gap} mm,0 mm`, `DIRECTION ${c.flip ? 0 : 1},0`,
    'REFERENCE 0,0', 'OFFSET 0 mm', `SPEED ${c.speed}`, `DENSITY ${c.density}`, 'SET TEAR ON',
  ];
}

function tempDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'vs-etiket-')); }
const later = (dir) => setTimeout(() => fs.rmSync(dir, { recursive: true, force: true }), 60_000);

async function sendRaw(c, buf) {
  const dir = tempDir();
  try {
    const f = path.join(dir, 'etiket.prn');
    fs.writeFileSync(f, buf);
    return await ps({ VS_ISLEM: 'ham', VS_YAZICI: c.printer, VS_DOSYA: f });
  } finally { later(dir); }
}

function check(r) { if (!r.ok) throw bad(r.hata || 'Yazdırılamadı'); return { ok: true }; }

// Liste: [{ bits(base64, 1=siyah), widthBytes, height, png(dataURL, sürücü modu), adet }]
route('POST', '/api/labels/print', async ({ body }) => {
  const c = cfg();
  if (process.platform !== 'win32') throw bad('Etiket yazdırma sadece Windows bilgisayarda çalışır');
  if (!c.printer) c.printer = await autoPrinter();
  if (!c.printer) throw bad('Etiket yazıcısı bulunamadı. Yazıcıyı takıp Ayarlar > Etiket Yazıcısı bölümünden seçin.');
  const labels = Array.isArray(body.labels) ? body.labels : [];
  if (!labels.length) throw bad('Basılacak etiket yok');
  if (labels.reduce((s, l) => s + (Number(l.adet) || 1), 0) > 2000) throw bad('Tek seferde en fazla 2000 etiket basılabilir');

  if (c.method === 'gdi') {
    const dir = tempDir();
    try {
      const jobs = labels.map((l, i) => {
        const f = path.join(dir, `e${i}.png`);
        fs.writeFileSync(f, Buffer.from(String(l.png || '').replace(/^data:image\/png;base64,/, ''), 'base64'));
        return { png: f, adet: Math.max(1, Math.min(500, Number(l.adet) || 1)) };
      });
      const jf = path.join(dir, 'isler.json');
      fs.writeFileSync(jf, JSON.stringify(jobs));
      return check(await ps({ VS_ISLEM: 'gdi', VS_YAZICI: c.printer, VS_DOSYA: jf, VS_GEN_MM: String(c.w), VS_YUK_MM: String(c.h) }));
    } finally { later(dir); }
  }

  const parts = [Buffer.from(tsplHead(c).join('\r\n') + '\r\n', 'latin1')];
  for (const l of labels) {
    const wb = Number(l.widthBytes), h = Number(l.height);
    const data = Buffer.from(String(l.bits || ''), 'base64');
    if (!wb || !h || data.length !== wb * h) throw bad('Etiket görüntüsü hatalı');
    if (!c.invert) for (let i = 0; i < data.length; i++) data[i] = ~data[i] & 0xff; // TSPL: 0 = nokta bas
    parts.push(Buffer.from(`CLS\r\nBITMAP 0,0,${wb},${h},0,`, 'latin1'), data,
      Buffer.from(`\r\nPRINT 1,${Math.max(1, Math.min(500, Number(l.adet) || 1))}\r\n`, 'latin1'));
  }
  return check(await sendRaw(c, Buffer.concat(parts)));
});

route('POST', '/api/labels/calibrate', async () => {
  const c = cfg();
  if (!c.printer) c.printer = await autoPrinter();
  if (!c.printer) throw bad('Önce etiket yazıcısını seçin');
  return check(await sendRaw(c, Buffer.from([...tsplHead(c), 'GAPDETECT', ''].join('\r\n'), 'latin1')));
}, { auth: 'admin' });

route('GET', '/api/labels/printers', async () => {
  if (process.platform !== 'win32') return { ok: true, yazicilar: [] };
  const r = await ps({ VS_ISLEM: 'liste' });
  if (!r.ok) throw bad(r.hata || 'Yazıcılar okunamadı');
  r.oneri = (r.yazicilar || []).find((x) => LABEL_RE.test(`${x.ad} ${x.surucu}`))?.ad || '';
  return r;
});
