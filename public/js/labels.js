// Barkodlu fiyat etiketi: çizim (yazıcının 203 dpi çözünürlüğünde), önizleme ve yazdırma
import { state, $, $$, esc, icon, POST, GET, modal, toast, fail, money, num, isAdmin, navigate } from './lib.js';
import { code128Modules } from './code128.js';

export const DOTS_PER_MM = 8; // 203 dpi
const FONT = '"Arial", "Segoe UI", sans-serif';

/** Okuyucudan gelen kodu sadeleştirir (sunucudaki normCode ile aynı). */
export const normCode = (c) => String(c ?? '').trim().replace(/[İı]/g, 'I').replace(/i/g, 'I').toUpperCase();

export function labelCfg(s = state.settings) {
  const n = (k, d) => { const v = Number(String(s[k] ?? d).replace(',', '.')); return Number.isFinite(v) ? v : d; };
  return {
    w: n('label_width', 60), h: n('label_height', 40),
    dx: n('label_offset_x', 0), dy: n('label_offset_y', 0),
    header: s.label_header ?? 'DSN TEKNOLOJİ',
    thousands: String(s.label_thousands) === '1',
    upper: String(s.label_upper ?? '1') === '1',
    method: s.label_method || 'raw',
  };
}

// ---------- Etiket içeriği ----------
export const productLabel = (p) => ({ name: p.name, price: p.sell_price, code: p.code });
export function deviceName(d) {
  const brand = /^apple$/i.test(String(d.brand || '').trim()) ? '' : d.brand;
  return [brand, d.model, d.storage].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}
export const deviceLabel = (d) => ({ name: deviceName(d), price: d.sell_price, code: d.code });

// Büyük harf: Türkçe kelimeler İ ile (ALETİ, SİLİKON), marka/model kelimeleri I ile (IPHONE, MINI, MICRO).
const TR_I_WORDS = new Set(('aleti alet silikon silikonlu siyah beyaz mavi gri pembe lacivert yeşil ince kalın tipi giriş girişli temperli seramik ' +
  'dijital kilit kilitli kalem bilgisayar bileklik akıllı orijinal orjinal garanti garantili yenilenmiş ikinci pil pili şeffaf ' +
  'kılıfı kılıf koruyucu cüzdan kapaklı manyetik mıknatıslı tutucu araç için adet çift tekli ikili hızlı kablosu kablo şarjı ' +
  'kulaklığı kulaklık hafıza kartı kart bellek telefon telefonu ekran ekranı cam camı tamir parça parçası batarya bataryası ' +
  'kirmizi kırmızı altın gümüş mor yeni sıfır ikinciel eli sim simli simsiz lisanslı lisans desenli desen baskılı film filmi ' +
  'privacy hayalet hayaletli mat parlak sert yumuşak deri derili kumaş metal plastik').split(' ').filter(Boolean));
export function labelUpper(text) {
  return String(text).split(/(\s+)/).map((w) => {
    const core = w.toLocaleLowerCase('tr-TR').replace(/[^a-zçğıöşü]/g, '');
    const turkish = /[çğıöşü]/.test(core) || TR_I_WORDS.has(core);
    return turkish ? w.toLocaleUpperCase('tr-TR') : w.toUpperCase();
  }).join('');
}

function priceText(price, c) {
  const n = Number(price) || 0;
  const whole = Math.round(n * 100) % 100 === 0;
  const t = c.thousands
    ? n.toLocaleString('tr-TR', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })
    : (whole ? String(Math.round(n)) : n.toFixed(2).replace('.', ','));
  return `${t} TL`;
}

function fitSize(g, text, maxW, maxH, weight) {
  let size = Math.max(8, Math.floor(maxH));
  g.font = `${weight} ${size}px ${FONT}`;
  while (size > 8 && g.measureText(text).width > maxW) { size -= 1; g.font = `${weight} ${size}px ${FONT}`; }
  return size;
}
function fitText(g, text, cx, cy, maxW, maxH, weight = 'bold') {
  const size = fitSize(g, text, maxW, maxH, weight);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, cx, cy + size * 0.04);
  return size;
}
/** Uzun ürün adı: tek satırda çok küçülecekse iki satıra böler. */
function fitName(g, text, cx, top, bottom, maxW) {
  const h = bottom - top;
  const one = fitSize(g, text, maxW, h * 0.68, 'bold');
  const words = text.split(' ');
  if (one >= h * 0.55 || words.length < 2) return fitText(g, text, cx, (top + bottom) / 2, maxW, h * 0.68);
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const size = Math.min(fitSize(g, a, maxW, h * 0.47, 'bold'), fitSize(g, b, maxW, h * 0.47, 'bold'));
    g.font = `bold ${size}px ${FONT}`;
    const diff = Math.abs(g.measureText(a).width - g.measureText(b).width);
    if (!best || size > best.size || (size === best.size && diff < best.diff)) best = { a, b, size, diff };
  }
  if (best.size <= one) return fitText(g, text, cx, (top + bottom) / 2, maxW, h * 0.68);
  g.font = `bold ${best.size}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(best.a, cx, top + h * 0.25 + best.size * 0.04);
  g.fillText(best.b, cx, top + h * 0.75 + best.size * 0.04);
}

/** @returns {{canvas, bits:Uint8Array, widthBytes, width, height}} bits: 1 = siyah */
export function renderLabel(item, c = labelCfg(), { test = false } = {}) {
  const W = Math.round(c.w * DOTS_PER_MM), H = Math.round(c.h * DOTS_PER_MM);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.save();
  g.translate(Math.round(c.dx * DOTS_PER_MM), Math.round(c.dy * DOTS_PER_MM));
  g.fillStyle = '#000';
  if (test) drawTest(g, W, H, c); else if (item.rows) drawInfo(g, W, H, item); else if (item.sale) drawSale(g, W, H, item); else drawLabel(g, W, H, item, c);
  g.restore();

  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  const widthBytes = Math.ceil(W / 8);
  const bits = new Uint8Array(widthBytes * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const black = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114 < 140;
      if (black) bits[y * widthBytes + (x >> 3)] |= 0x80 >> (x & 7);
      d[i] = d[i + 1] = d[i + 2] = black ? 0 : 255; d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return { canvas: cv, bits, widthBytes, width: W, height: H };
}

function drawLabel(g, W, H, item, c) {
  const mx = Math.round(W * 0.035);
  const innerW = W - mx * 2;
  const y = (f) => Math.round(H * f);
  // Siyah başlık bandı + beyaz firma adı
  const hTop = y(0.04), hBot = y(0.25);
  g.fillRect(mx, hTop, innerW, hBot - hTop);
  g.fillStyle = '#fff';
  fitText(g, String(c.header || '').trim(), W / 2, (hTop + hBot) / 2, innerW * 0.92, (hBot - hTop) * 0.74);
  g.fillStyle = '#000';
  // Ürün adı
  let name = String(item.name || '').trim();
  if (c.upper) name = labelUpper(name);
  fitName(g, name, W / 2, y(0.265), y(0.425), innerW);
  // Fiyat
  fitText(g, priceText(item.price, c), W / 2, y(0.495), innerW, H * 0.11);
  // Barkod (tam sayı modül genişliği → keskin)
  const code = String(item.code || '');
  if (!code) return;
  const mods = code128Modules(code);
  const total = mods.reduce((a, b) => a + b, 0);
  const mw = Math.max(1, Math.min(4, Math.floor((innerW * 0.9) / (total + 20))));
  let x = Math.round((W - total * mw) / 2);
  const bTop = y(0.575), bH = y(0.845) - bTop;
  let black = true;
  for (const m of mods) { if (black) g.fillRect(x, bTop, m * mw, bH); x += m * mw; black = !black; }
  fitText(g, code, W / 2, y(0.905), innerW, H * 0.085, '600');
}

/** Üst bant: solda dükkan adı, sağda kayıt numarası. */
function drawHead(g, W, H, item) {
  const mx = Math.round(W * 0.035);
  const innerW = W - mx * 2;
  const hTop = Math.round(H * 0.04), hBot = Math.round(H * 0.19);
  g.fillRect(mx, hTop, innerW, hBot - hTop);
  g.fillStyle = '#fff';
  g.textBaseline = 'middle';
  const cy = (hTop + hBot) / 2 + 1;
  const pad = Math.round(W * 0.02);
  const rs = fitSize(g, item.right, innerW * 0.5, (hBot - hTop) * 0.72, 'bold');
  g.textAlign = 'right';
  g.fillText(item.right, W - mx - pad, cy);
  const rw = g.measureText(item.right).width;
  fitSize(g, item.left, innerW - rw - pad * 4, rs, 'bold');
  g.textAlign = 'left';
  g.fillText(item.left, mx + pad, cy);
  g.fillStyle = '#000';
  return { mx, innerW, hBot };
}

/** Yazıyı kelimelerden böler (seçili fontla). maxLines'a sığmazsa sonu "…" olur. */
function wrapText(g, text, firstW, restW, maxLines) {
  const lines = [''];
  const room = () => (lines.length === 1 ? firstW : restW);
  let cut = false;
  for (let word of text.split(' ')) {
    const joined = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (g.measureText(joined).width <= room()) { lines[lines.length - 1] = joined; continue; }
    if (lines.at(-1)) { if (lines.length >= maxLines) { cut = true; break; } lines.push(''); }
    while (g.measureText(word).width > room()) { // boşluksuz çok uzun yazı
      let n = word.length;
      while (n > 1 && g.measureText(word.slice(0, n)).width > room()) n--;
      if (n >= word.length) break;
      lines[lines.length - 1] = word.slice(0, n);
      word = word.slice(n);
      if (lines.length >= maxLines) { cut = true; break; }
      lines.push('');
    }
    if (cut) break;
    lines[lines.length - 1] = word;
  }
  if (cut) {
    let t = lines.at(-1);
    while (t && g.measureText(t + '…').width > room()) t = t.slice(0, -1);
    lines[lines.length - 1] = t.trimEnd() + '…';
  }
  lines.cut = cut;
  return lines;
}

/**
 * Satırları alana sığdırır. wrap(row, size, maxLines) → wrapText sonucu.
 * Önce yazıyı küçültür (hiçbir şey kesilmeden), yetmezse en küçük yazıda en uzun satırlardan kısaltır.
 * @returns {{ size, blocks }} veya hiç sığmıyorsa null
 */
function fitBlocks(rows, wrap, max, min, avail) {
  const height = (bl, z) => bl.reduce((n, l) => n + l.length, 0) * z * LINE_H;
  for (let z = max; z >= min; z--) {
    const blocks = rows.map((r) => wrap(r, z, 9));
    if (blocks.every((l) => !l.cut) && height(blocks, z) <= avail) return { size: z, blocks };
  }
  const blocks = rows.map((r) => wrap(r, min, 9));
  while (height(blocks, min) > avail) {
    let k = 0;
    blocks.forEach((l, i) => { if (l.length >= blocks[k].length) k = i; });
    if (blocks[k].length === 1) return null;
    blocks[k] = wrap(rows[k], min, blocks[k].length - 1);
  }
  return { size: min, blocks };
}
const LINE_H = 1.18;

/**
 * Bilgi etiketi (servis fişi): üstte dükkan adı + numara, altında "Başlık: değer" satırları.
 * Yazı boyutu tüm bilgi TEK etikete sığana kadar küçülür; yine sığmazsa uzun değerler "…" ile kısalır.
 * item: { left, right, rows: [[başlık, değer]] }
 */
function drawInfo(g, W, H, item) {
  const { mx, innerW, hBot } = drawHead(g, W, H, item);
  const top = hBot + Math.round(H * 0.025), bottom = Math.round(H * 0.965);
  const rows = item.rows.filter(([, v]) => String(v ?? '').trim()).map(([k, v]) => [k, String(v).replace(/\s+/g, ' ').trim()]);
  const font = (size, bold) => { g.font = `${bold ? 'bold' : '600'} ${size}px ${FONT}`; };

  const labelW = (k, size) => { if (!k) return 0; font(size, false); return g.measureText(`${k}: `).width; };
  const wrap = ([k, v], size, maxLines) => {
    const lw = labelW(k, size);
    font(size, true);
    return wrapText(g, v, innerW - lw, innerW, maxLines);
  };
  const max = Math.round(H * 0.095), min = Math.min(18, Math.round(H * 0.056));
  const small = Math.max(8, Math.floor((bottom - top) / rows.length / LINE_H));
  const { size, blocks } = fitBlocks(rows, wrap, max, min, bottom - top)
    || { size: small, blocks: rows.map((r) => wrap(r, small, 1)) };
  const lines = blocks.flatMap((l, n) => l.map((text, i) => ({
    text, label: !i && rows[n][0] ? `${rows[n][0]}: ` : '', x: i ? 0 : labelW(rows[n][0], size),
  })));
  const step = Math.min(size * 1.5, (bottom - top) / lines.length);
  g.textAlign = 'left';
  lines.forEach((l, i) => {
    const y = top + step * (i + 0.5);
    if (l.label) { font(size, false); g.fillText(l.label, mx, y); }
    font(size, true);
    g.fillText(l.text, mx + l.x, y);
  });
}

/**
 * Satış fişi etiketi: ürünler + tutarlar üstte, TOPLAM ve ödeme altta sabit.
 * Ürün çoksa yazı küçülür; yine sığmazsa kalanlar "+ N ürün daha" satırında toplanır (toplam hep doğru kalır).
 * item: { left, right, sale: { info, items: [{ name, total }], total, pays: [], note, legal } }
 */
function drawSale(g, W, H, item) {
  const { mx, innerW, hBot } = drawHead(g, W, H, item);
  const s = item.sale;
  const u = H / 320; // 40 mm etikete göre ölçek
  const px = (n) => Math.max(9, Math.round(n * u));
  const R = W - mx;
  const tl = (n) => priceText(n, { thousands: true });
  const font = (size, w = 'bold') => { g.font = `${w} ${size}px ${FONT}`; };
  const one = (text, size, y, w = 'bold') => {
    const z = fitSize(g, text, innerW, size, w); // önce küçült, hâlâ sığmıyorsa kısalt
    if (z < size * 0.75) { font(Math.round(size * 0.75), w); text = wrapText(g, text, innerW, innerW, 1)[0]; }
    g.textAlign = 'left'; g.fillText(text, mx, y);
  };
  g.fillStyle = '#000';
  g.textBaseline = 'middle';

  // Alttan yukarı: yasal not, ödeme satırları, TOPLAM
  let y = Math.round(H * 0.975);
  if (s.legal) { y -= px(16); g.textAlign = 'center'; fitText(g, s.legal, W / 2, y + px(8), innerW, px(15), '600'); }
  for (const p of [...s.pays].reverse()) { y -= px(23); one(p, px(20), y + px(11)); }
  y -= px(34);
  g.textAlign = 'right'; const tot = tl(s.total); const ts = fitSize(g, tot, innerW * 0.68, px(31), 'bold');
  g.fillText(tot, R, y + px(18));
  g.textAlign = 'left'; font(Math.min(ts, px(25))); g.fillText(s.note || 'TOPLAM', mx, y + px(18));
  y -= px(4);
  g.fillRect(mx, y, innerW, 2);
  const bottom = y - px(3);

  let top = hBot + px(7);
  one(s.info, px(19), top + px(10), '600');
  top += px(25);

  const wrap = (it, size, maxLines) => {
    font(size);
    const nameW = innerW - g.measureText(tl(it.total)).width - size * 0.6;
    return wrapText(g, it.name, nameW, nameW, maxLines);
  };
  const min = px(17);
  let items = s.items;
  let fit = fitBlocks(items, wrap, px(27), min, bottom - top);
  if (!fit) {
    const n = Math.max(1, Math.floor((bottom - top) / (min * LINE_H)));
    const rest = items.slice(n - 1);
    items = [...items.slice(0, n - 1), { name: `+ ${rest.length} ürün daha`, total: rest.reduce((a, i) => a + i.total, 0) }];
    fit = { size: min, blocks: items.map((i) => wrap(i, min, 1)) };
  }
  const { size } = fit;
  const lines = fit.blocks.flatMap((l, n) => l.map((text, i) => ({ text, amount: i ? '' : tl(items[n].total) })));
  font(size);
  const step = Math.min(size * 1.4, (bottom - top) / lines.length);
  lines.forEach((l, i) => {
    const ly = top + step * (i + 0.5);
    g.textAlign = 'left'; g.fillText(l.text, mx, ly);
    if (l.amount) { g.textAlign = 'right'; g.fillText(l.amount, R, ly); }
  });
}

function drawTest(g, W, H, c) {
  const lw = 3;
  g.fillRect(0, 0, W, lw); g.fillRect(0, H - lw, W, lw); g.fillRect(0, 0, lw, H); g.fillRect(W - lw, 0, lw, H);
  g.fillRect(W / 2 - 1, 0, 2, H); g.fillRect(0, H / 2 - 1, W, 2);
  g.fillStyle = '#fff'; g.fillRect(W * 0.18, H * 0.3, W * 0.64, H * 0.4); g.fillStyle = '#000';
  fitText(g, 'TEST ETİKETİ', W / 2, H * 0.42, W * 0.6, H * 0.11);
  fitText(g, `${c.w} x ${c.h} mm`, W / 2, H * 0.58, W * 0.6, H * 0.09, '600');
}

// ---------- Yazdırma ----------
function b64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
/** list: [{ item, adet }] */
export async function printLabels(list, { test = false, cfg = labelCfg() } = {}) {
  const labels = list.filter((x) => (Number(x.adet) || 0) > 0).map(({ item, adet }) => {
    const r = renderLabel(item, cfg, { test });
    return cfg.method === 'gdi'
      ? { png: r.canvas.toDataURL('image/png'), adet }
      : { bits: b64(r.bits), widthBytes: r.widthBytes, height: r.height, adet };
  });
  if (!labels.length) throw new Error('Basılacak etiket yok');
  await POST('/api/labels/print', { labels });
  return labels.reduce((s, l) => s + Number(l.adet), 0);
}

/**
 * Etiket basma penceresi.
 * entries: [{ item:{name,price,code}, adet, sub? }]
 */
export function labelDialog(entries, { title = 'Etiket Bas', intro = '', onClose } = {}) {
  entries = entries.filter((e) => e.item?.code);
  if (!entries.length) { toast('Bu kayıt için etiket kodu yok', 'err'); onClose?.(); return null; }
  const printer = state.settings.label_printer;
  const m = modal({
    title, size: entries.length > 1 ? 'lg' : '', onClose,
    body: `<div class="stack">
      ${intro ? `<div class="muted small">${intro}</div>` : ''}
      <div class="lbl-list">${entries.map((e, i) => `
        <div class="lbl-row" data-i="${i}">
          <canvas class="lbl-prev"></canvas>
          <div class="grow"><div class="strong">${esc(e.item.name)}</div>
            <div class="small muted"><span class="mono">${esc(e.item.code)}</span> · ${money(e.item.price)}${e.sub ? ' · ' + esc(e.sub) : ''}</div></div>
          <label class="field lbl-qty"><span>Adet</span><input class="input" type="number" min="0" max="500" data-adet value="${esc(e.adet ?? 1)}"></label>
        </div>`).join('')}</div>
      <div class="small faint row">${icon('print')} ${printer ? `Yazıcı: <b>${esc(printer)}</b>` : 'Yazıcı seçilmemiş, etiket yazıcısı otomatik bulunacak.'}
        ${isAdmin() ? '<a href="#/ayarlar" data-set style="margin-left:auto">Etiket ayarları</a>' : ''}</div>
    </div>`,
    footer: `<button class="btn" data-cancel>Vazgeç</button><button class="btn primary" data-print>${icon('print')} <span data-ptext>Yazdır</span></button>`,
  });
  const cfg = labelCfg();
  $$('.lbl-row', m.el).forEach((row) => {
    const r = renderLabel(entries[+row.dataset.i].item, cfg);
    const cv = $('canvas', row);
    cv.width = r.width; cv.height = r.height;
    cv.getContext('2d').drawImage(r.canvas, 0, 0);
  });
  const total = () => $$('[data-adet]', m.el).reduce((s, i) => s + Math.max(0, parseInt(i.value, 10) || 0), 0);
  const upd = () => { $('[data-ptext]', m.el).textContent = `Yazdır (${num(total())} etiket)`; };
  m.el.addEventListener('input', upd); upd();
  $('[data-cancel]', m.el).onclick = m.close;
  $('[data-set]', m.el)?.addEventListener('click', () => m.close());
  const btn = $('[data-print]', m.el);
  btn.onclick = async () => {
    const list = entries.map((e, i) => ({ item: e.item, adet: Math.min(500, Math.max(0, parseInt($$('[data-adet]', m.el)[i].value, 10) || 0)) }));
    btn.disabled = true;
    try {
      const n = await printLabels(list);
      toast(`${n} etiket yazıcıya gönderildi`);
      if (!state.settings.label_printer) GET('/api/settings').then((s) => (state.settings = s)).catch(() => {});
      m.close();
    } catch (e) { fail(e); btn.disabled = false; }
  };
  setTimeout(() => { const f = $('[data-adet]', m.el); f?.focus(); f?.select(); }, 40);
  return m;
}

/**
 * Tek etiketlik fiş penceresi (servis kabul / teslim, satış).
 * make({ extra }) → renderLabel öğesi. extra: isteğe bağlı kutucuk, full: uzun formu normal yazıcıdan basar.
 */
export function infoLabelDialog(make, { title, extra = '', full } = {}) {
  const m = modal({
    title,
    body: `<div class="stack">
      <div class="lbl-list"><div class="lbl-row">
        <canvas class="lbl-prev"></canvas>
        <label class="field lbl-qty"><span>Adet</span><input class="input" type="number" min="1" max="20" data-adet value="1"></label>
      </div></div>
      ${extra ? `<label class="check"><input type="checkbox" data-extra> ${esc(extra)}</label>` : ''}
    </div>`,
    footer: `${full ? `<button class="btn" data-full title="Uzun form, normal yazıcı içindir">A5 form</button><div class="spacer"></div>` : ''}
      <button class="btn" data-cancel>Vazgeç</button><button class="btn primary" data-print>${icon('print')} <span data-ptext></span></button>`,
  });
  const cfg = labelCfg();
  const item = () => make({ extra: !!$('[data-extra]', m.el)?.checked });
  const qty = () => Math.min(20, Math.max(1, parseInt($('[data-adet]', m.el).value, 10) || 1));
  const upd = () => {
    const r = renderLabel(item(), cfg);
    const cv = $('canvas', m.el);
    cv.width = r.width; cv.height = r.height;
    cv.getContext('2d').drawImage(r.canvas, 0, 0);
    $('[data-ptext]', m.el).textContent = `Yazdır (${qty()} etiket)`;
  };
  m.el.addEventListener('input', upd); upd();
  $('[data-cancel]', m.el).onclick = m.close;
  $('[data-full]', m.el)?.addEventListener('click', () => { m.close(); full(); });
  const btn = $('[data-print]', m.el);
  const go = async () => {
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const n = await printLabels([{ item: item(), adet: qty() }], { cfg });
      toast(`${n} etiket yazıcıya gönderildi`);
      m.close();
    } catch (e) { fail(e); btn.disabled = false; }
  };
  btn.onclick = go;
  $('[data-adet]', m.el).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  return m;
}
