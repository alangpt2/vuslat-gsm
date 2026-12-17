// Barkod okuyucu: programın her yerinde okutulan kodu yakalar ve ürün/cihaz kartını açar.
// Okuyucu klavye gibi çok hızlı yazıp Enter'a basar; elle yazımdan hızından ayırt edilir.
import { state, $, esc, icon, GET, modal, money, num, fmtDate, isAdmin, navigate, toast, fail } from './lib.js';
import { labelDialog, productLabel, deviceLabel, deviceName } from './labels.js';

export const SCAN_ADD_KEY = 'vs_scan_add';
const MAX_GAP = 60; // ms — okuyucu tuşları arası

let buf = '';
let last = 0;
let fastCount = 0;

function isEditable(t) {
  return !!t?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
}

export function initScanner() {
  document.addEventListener('keydown', (e) => {
    if (!state.user || document.querySelector('#intro')) return;
    if (isEditable(e.target)) { buf = ''; return; }
    const now = performance.now();
    const gap = now - last;
    last = now;
    if (gap > MAX_GAP * 4) { buf = ''; fastCount = 0; }
    if (e.key === 'Enter') {
      const code = buf.trim();
      const looksScanned = code.length >= 3 && fastCount >= code.length - 2;
      buf = ''; fastCount = 0;
      if (looksScanned) { e.preventDefault(); e.stopPropagation(); handleScan(code); }
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (buf && gap <= MAX_GAP) fastCount++;
      buf += e.key;
    }
  }, true);
}

/** Okutulan kod. Önce açık ekrana (ör. Hızlı Satış) sorar; o almazsa kart açar. */
export async function handleScan(code) {
  const ev = new CustomEvent('vs:scan', { detail: { code }, cancelable: true });
  if (!window.dispatchEvent(ev)) return;
  try {
    const r = await GET(`/api/scan/${encodeURIComponent(code)}`);
    showScanCard(r);
  } catch (e) {
    window.dispatchEvent(new CustomEvent('vs:toast', { detail: 'err' }));
    fail(e);
  }
}

let openCard = null;
export function showScanCard({ type, item }) {
  openCard?.close();
  const admin = isAdmin();
  const isP = type === 'product';
  const stockHtml = isP
    ? (item.track_stock
      ? `<div class="scan-stock ${item.stock <= 0 ? 'red' : item.stock <= item.min_stock ? 'amber' : 'green'}"><b>${num(item.stock)}</b><span>adet stokta</span></div>`
      : '<div class="scan-stock"><b>∞</b><span>stok takibi yok</span></div>')
    : `<div class="scan-stock ${item.status === 'sold' ? 'red' : 'green'}"><b>${item.status === 'sold' ? 'Satıldı' : 'Stokta'}</b><span>${item.condition === 'new' ? 'Sıfır' : '2. El'} cihaz</span></div>`;
  const rows = isP
    ? [['Kod', `<span class="mono">${esc(item.code || '—')}</span>`], item.barcode && ['Fabrika barkodu', `<span class="mono">${esc(item.barcode)}</span>`],
      ['Kategori', esc(item.category_name || '—')], item.brand && ['Marka', esc(item.brand)], item.model && ['Uyumlu model', esc(item.model)],
      admin && ['Alış (maliyet)', money(item.buy_price)], item.track_stock && ['Kritik stok', num(item.min_stock)]]
    : [['Kod', `<span class="mono">${esc(item.code || '—')}</span>`], ['IMEI', `<span class="mono">${esc(item.imei || '—')}</span>`],
      item.color && ['Renk', esc(item.color)], item.grade && ['Kozmetik', esc(item.grade)], item.battery_health && ['Pil sağlığı', '%' + esc(item.battery_health)],
      admin && ['Alış', money(item.buy_price)], item.status === 'sold' && ['Satış tarihi', fmtDate(item.sold_at)]];
  const canSell = isP ? !!item.active : item.status === 'stock';
  const m = modal({
    title: isP ? item.name : deviceName(item), size: 'sm',
    body: `<div class="scan-card">
      <div class="scan-top"><div class="scan-price">${money(item.sell_price)}</div>${stockHtml}</div>
      <dl class="kv">${rows.filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
      ${isP && !item.active ? '<div class="small red">Bu ürün pasif (satışta görünmüyor).</div>' : ''}
    </div>`,
    footer: `<button class="btn" data-lbl>${icon('tag')} Etiket</button>
      <button class="btn" data-open>${icon(isP ? 'box' : 'phone')} Detay</button>
      <div class="spacer"></div>
      ${canSell ? `<button class="btn primary" data-sell>${icon('cart')} Satışa Ekle</button>` : ''}`,
    onClose: () => { if (openCard === m) openCard = null; },
  });
  openCard = m;
  $('[data-lbl]', m.el).onclick = () => labelDialog([{ item: isP ? productLabel(item) : deviceLabel(item), adet: 1 }]);
  $('[data-open]', m.el).onclick = () => { m.close(); navigate(isP ? `/stok?id=${item.id}` : `/cihazlar?id=${item.id}`); };
  const sell = $('[data-sell]', m.el);
  if (sell) {
    sell.onclick = () => {
      sessionStorage.setItem(SCAN_ADD_KEY, JSON.stringify({ type, id: item.id }));
      m.close();
      if ((location.hash.slice(1) || '/').split('?')[0] === '/satis') window.dispatchEvent(new Event('vs:scan-add'));
      else navigate('/satis');
    };
    setTimeout(() => sell.focus(), 40);
  } else if (!isP) toast('Bu cihaz daha önce satılmış', 'err');
}
