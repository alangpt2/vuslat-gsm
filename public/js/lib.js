// ---------- Genel durum ----------
export const state = { user: null, settings: {}, categories: [] };
export const isAdmin = () => state.user?.role === 'admin';
export const navigate = (path) => { location.hash = '#' + path; };

// ---------- DOM ----------
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export const debounce = (fn, ms = 250) => {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
};
export function formToObj(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
    else o[el.name] = el.value;
  }
  return o;
}

// ---------- Biçimlendirme ----------
const moneyFmt = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (n) => moneyFmt.format(Number(n) || 0);
export const num = (n) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(Number(n) || 0);
export const parseNum = (v) => {
  if (v == null || v === '') return 0;
  let s = String(v).trim().replace(/\s|₺/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 65.000 → 65000
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
};
export const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function fmtDate(s, time = true) {
  if (!s) return '';
  const [d, t = ''] = String(s).split(' ');
  const [y, m, day] = d.split('-');
  return `${day}.${m}.${y}${time && t ? ' ' + t.slice(0, 5) : ''}`;
}
export function today(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
export function monthStart() { return today().slice(0, 8) + '01'; }
export function ago(s) {
  if (!s) return '';
  const d = new Date(s.replace(' ', 'T'));
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return 'az önce';
  if (diff < 3600) return `${Math.floor(diff / 60)} dk önce`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} saat önce`;
  const days = Math.floor(diff / 86400);
  return days === 1 ? 'dün' : `${days} gün önce`;
}
export const saleNo = (id) => `S-${String(id).padStart(5, '0')}`;
export const repairNo = (id) => `SRV-${String(id).padStart(5, '0')}`;

export const METHOD = { cash: 'Nakit', card: 'Kart', transfer: 'Havale/EFT' };
export const CASH_CAT = {
  sale: 'Satış', sale_cancel: 'Satış İptali', repair: 'Servis', repair_refund: 'Servis İadesi',
  collection: 'Tahsilat', purchase: 'Mal Alımı', supplier_payment: 'Tedarikçi Ödemesi',
  device_purchase: 'Cihaz Alımı', expense: 'Gider', manual_in: 'Kasaya Para Girişi', manual_out: 'Kasadan Para Çıkışı',
};
export const REPAIR = {
  received: { label: 'Teslim Alındı', cls: 'b-gray' },
  diagnosing: { label: 'Arıza Tespiti', cls: 'b-blue' },
  waiting_approval: { label: 'Onay Bekliyor', cls: 'b-amber' },
  waiting_part: { label: 'Parça Bekliyor', cls: 'b-orange' },
  repairing: { label: 'Tamirde', cls: 'b-purple' },
  ready: { label: 'Hazır', cls: 'b-green' },
  delivered: { label: 'Teslim Edildi', cls: 'b-cyan' },
  cancelled: { label: 'İptal / İade', cls: 'b-red' },
};
export const repairBadge = (s) => `<span class="badge ${REPAIR[s]?.cls || ''}">${esc(REPAIR[s]?.label || s)}</span>`;
export const STOCK_TYPE = {
  initial: 'Açılış', purchase: 'Mal Alımı', sale: 'Satış', sale_cancel: 'Satış İptali',
  repair: 'Serviste Kullanım', repair_return: 'Servisten İade', adjust: 'Düzeltme',
};
export const LEDGER_TYPE = {
  sale: 'Veresiye Satış', sale_cancel: 'Satış İptali', repair: 'Servis Veresiye', payment: 'Ödeme',
  manual: 'Manuel Kayıt', purchase: 'Mal Alımı', device_purchase: 'Cihaz Alımı',
};

// ---------- İkonlar ----------
const P = {
  home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>',
  receipt: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  truck: '<path d="M1 3h15v13H1z"/><path d="M16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  wallet: '<path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><path d="M16 14h.01"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
  settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>',
  print: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  wa: '<path d="M21 11.5a8.4 8.4 0 0 1-12.6 7.3L3 21l2.2-5.4A8.4 8.4 0 1 1 21 11.5z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
  back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  coins: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5a3 3 0 0 0-3-1.5c-1.7 0-3 .9-3 2s1.3 1.8 3 2 3 1 3 2-1.3 2-3 2a3 3 0 0 1-3-1.5M12 6v2M12 16v2"/>',
  trend: '<path d="m23 6-9.5 9.5-5-5L1 18"/><path d="M17 6h6v6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/>',
  undo: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M17 6l3 3M15 8l2 2"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  wifi: '<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0"/><circle cx="12" cy="19.5" r="1"/>',
  play: '<path d="M7 4v16l13-8z"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
};
export const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24">${P[n] || ''}</svg>`;

// ---------- API ----------
export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'vuslat' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new Error('Sunucuya ulaşılamıyor. Program açık mı?');
  }
  let data = null;
  try { data = await res.json(); } catch {}
  if (res.status === 401 && path !== '/api/auth/login') {
    window.dispatchEvent(new Event('vs:logout'));
  }
  if (!res.ok) throw new Error(data?.error || `Hata (${res.status})`);
  return data;
}
export const GET = (p) => api(p);
export const POST = (p, body = {}) => api(p, { method: 'POST', body });
export const PUT = (p, body = {}) => api(p, { method: 'PUT', body });
export const DEL = (p) => api(p, { method: 'DELETE', body: {} });
export const qs = (o) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== '' && v != null) p.set(k, v);
  const s = p.toString();
  return s ? '?' + s : '';
};

// ---------- Bildirim ----------
export function toast(msg, type = 'ok') {
  window.dispatchEvent(new CustomEvent('vs:toast', { detail: type }));
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `${icon(type === 'err' ? 'alert' : 'check')}<span>${esc(msg)}</span>`;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; }, type === 'err' ? 4500 : 2500);
  setTimeout(() => el.remove(), type === 'err' ? 4900 : 2900);
}
export const fail = (e) => toast(e.message || String(e), 'err');

// ---------- Modal ----------
export function modal({ title, body, footer = '', size = '', onClose } = {}) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `
    <div class="modal ${size}" role="dialog" aria-modal="true">
      <div class="modal-h"><h3>${esc(title)}</h3><button class="btn ghost sm icon" data-x aria-label="Kapat">${icon('x')}</button></div>
      <div class="modal-b">${body}</div>
      ${footer ? `<div class="modal-f">${footer}</div>` : ''}
    </div>`;
  document.body.appendChild(bg);
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); onClose?.(); };
  const onKey = (e) => { if (e.key === 'Escape' && document.body.lastElementChild === bg) close(); };
  document.addEventListener('keydown', onKey);
  bg.addEventListener('mousedown', (e) => { if (e.target === bg) bg.dataset.down = '1'; });
  bg.addEventListener('mouseup', (e) => { if (e.target === bg && bg.dataset.down) close(); delete bg.dataset.down; });
  $('[data-x]', bg).onclick = close;
  setTimeout(() => $('input:not([type=hidden]):not([readonly]), select, textarea', bg)?.focus(), 30);
  return { el: bg, close };
}

/** Form içeren modal. onSubmit(data, el) Promise döner; hata olursa modal açık kalır. */
export function formModal({ title, body, submitText = 'Kaydet', submitClass = 'primary', size = '', onSubmit, onOpen }) {
  const m = modal({
    title, size,
    body: `<form novalidate>${body}<button type="submit" hidden></button></form>`,
    footer: `<button class="btn" data-cancel>Vazgeç</button><button class="btn ${submitClass}" data-ok>${esc(submitText)}</button>`,
  });
  const form = $('form', m.el);
  const ok = $('[data-ok]', m.el);
  $('[data-cancel]', m.el).onclick = m.close;
  const submit = async (e) => {
    e?.preventDefault();
    if (ok.disabled) return;
    ok.disabled = true;
    try {
      const r = await onSubmit(formToObj(form), m.el);
      if (r !== false) m.close();
    } catch (err) { fail(err); }
    finally { ok.disabled = false; }
  };
  form.addEventListener('submit', submit);
  ok.onclick = submit;
  onOpen?.(m.el, m);
  return m;
}

export function confirmBox(message, { title = 'Emin misiniz?', okText = 'Evet', danger = false } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal({
      title, size: 'sm',
      body: `<p style="margin:0;line-height:1.5">${message}</p>`,
      footer: `<button class="btn" data-no>Vazgeç</button><button class="btn ${danger ? 'danger solid' : 'primary'}" data-yes>${esc(okText)}</button>`,
      onClose: () => { if (!done) resolve(false); },
    });
    $('[data-no]', m.el).onclick = () => m.close();
    $('[data-yes]', m.el).onclick = () => { done = true; m.close(); resolve(true); };
    $('[data-yes]', m.el).focus();
  });
}

// ---------- Form parçaları ----------
export function field(label, input, { req = false, full = false, hint = '' } = {}) {
  return `<label class="field ${full ? 'full' : ''}"><span>${esc(label)}${req ? ' <em>*</em>' : ''}</span>${input}${hint ? `<small class="hint">${hint}</small>` : ''}</label>`;
}
export const inp = (name, value = '', attrs = '') => `<input class="input" name="${name}" value="${esc(value)}" ${attrs}>`;
export const moneyInp = (name, value = '', attrs = '') =>
  `<input class="input money" name="${name}" inputmode="decimal" value="${value === '' || value == null ? '' : esc(value)}" placeholder="0,00" ${attrs}>`;
export const area = (name, value = '', attrs = '') => `<textarea class="input" name="${name}" ${attrs}>${esc(value)}</textarea>`;
export function sel(name, options, value, attrs = '') {
  return `<select class="input" name="${name}" ${attrs}>${options
    .map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${esc(l)}</option>`)
    .join('')}</select>`;
}
export const methodSel = (name = 'method', value = 'cash') => sel(name, Object.entries(METHOD), value);

// ---------- WhatsApp ----------
export function waPhone(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = '90' + d;
  return d.length >= 11 ? d : null;
}
export function waLink(phone, text) {
  const p = waPhone(phone);
  return p ? `https://wa.me/${p}?text=${encodeURIComponent(text)}` : null;
}
export function fillTemplate(tpl, vars) {
  return String(tpl || '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

// ---------- CSV (Excel) ----------
export function downloadCSV(filename, columns, rows) {
  const escCell = (v) => {
    const s = v == null ? '' : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.map((c) => escCell(c.label)).join(';')];
  for (const r of rows) {
    lines.push(columns.map((c) => {
      let v = typeof c.get === 'function' ? c.get(r) : r[c.key];
      if (typeof v === 'number') v = String(v).replace('.', ',');
      return escCell(v);
    }).join(';'));
  }
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const emptyRow = (cols, text = 'Kayıt bulunamadı') => `<tr><td colspan="${cols}"><div class="empty">${esc(text)}</div></td></tr>`;

export function initials(name) {
  return String(name || '?').split(/\s+/).slice(0, 2).map((s) => s[0]?.toLocaleUpperCase('tr')).join('');
}
