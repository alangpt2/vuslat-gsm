import { get, run } from './db.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const bad = (m) => new HttpError(400, m);
export const notFound = (m = 'Kayıt bulunamadı') => new HttpError(404, m);

export const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function num(v, label = 'Değer', { min = -Infinity, def = 0 } = {}) {
  if (v === '' || v == null) return def;
  const n = Number(String(v).replace(',', '.'));
  if (!Number.isFinite(n)) throw bad(`${label} geçerli bir sayı olmalı`);
  if (n < min) throw bad(`${label} ${min} değerinden küçük olamaz`);
  return n;
}
export const int = (v, label, opts) => Math.trunc(num(v, label, opts));

export const str = (v, max = 1000) => {
  if (v == null) return null;
  const s = String(v).trim().slice(0, max);
  return s || null;
};
export function need(v, label) {
  if (v == null || (typeof v === 'string' && !v.trim())) throw bad(`${label} zorunludur`);
  return typeof v === 'string' ? v.trim() : v;
}

export const isAdmin = (u) => u?.role === 'admin';
export function requireAdmin(u) {
  if (!isAdmin(u)) throw new HttpError(403, 'Bu işlem için yönetici yetkisi gerekir');
}

const COST_FIELDS = ['buy_price', 'unit_cost', 'cost', 'profit', 'parts_cost'];
/** Personelden maliyet/kâr bilgilerini gizler */
export function scrub(user, data) {
  if (isAdmin(user) || data == null) return data;
  const f = (o) => {
    if (o == null || typeof o !== 'object') return o;
    const c = { ...o };
    for (const k of COST_FIELDS) delete c[k];
    for (const k of Object.keys(c)) if (Array.isArray(c[k])) c[k] = c[k].map(f);
    return c;
  };
  return Array.isArray(data) ? data.map(f) : f(data);
}

export function localDate(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export function dateRange(q) {
  const today = localDate();
  const from = DATE_RE.test(q.from || '') ? q.from : today;
  const to = DATE_RE.test(q.to || '') ? q.to : today;
  return [`${from} 00:00:00`, `${to} 23:59:59`];
}

export const METHODS = ['cash', 'card', 'transfer'];
export function method(v) {
  if (!METHODS.includes(v)) throw bad('Geçersiz ödeme yöntemi');
  return v;
}

// ---------- Ortak kayıt işlemleri ----------
export function addCash({ direction, method: m, amount, category, ref_type, ref_id, party_type, party_id, note, user_id }) {
  amount = r2(amount);
  if (amount <= 0) return;
  run(
    `INSERT INTO cash(direction, method, amount, category, ref_type, ref_id, party_type, party_id, note, user_id)
     VALUES(?,?,?,?,?,?,?,?,?,?)`,
    direction, m, amount, category, ref_type, ref_id, party_type, party_id, note, user_id
  );
}

export function addLedger({ party_type, party_id, amount, type, ref_type, ref_id, note, user_id }) {
  amount = r2(amount);
  if (amount === 0) return;
  run(
    `INSERT INTO ledger(party_type, party_id, amount, type, ref_type, ref_id, note, user_id) VALUES(?,?,?,?,?,?,?,?)`,
    party_type, party_id, amount, type, ref_type, ref_id, note, user_id
  );
}

export function moveStock(product_id, qty, type, { ref_type, ref_id, note, user_id } = {}) {
  const p = get('SELECT id, track_stock FROM products WHERE id=?', product_id);
  if (!p) throw bad('Ürün bulunamadı');
  if (!p.track_stock || !qty) return;
  run(`UPDATE products SET stock = stock + ?, updated_at = datetime('now','localtime') WHERE id=?`, qty, product_id);
  run(
    `INSERT INTO stock_movements(product_id, qty, type, ref_type, ref_id, note, user_id) VALUES(?,?,?,?,?,?,?)`,
    product_id, qty, type, ref_type, ref_id, note, user_id
  );
}

export function balance(party_type, party_id) {
  return r2(get('SELECT COALESCE(SUM(amount),0) b FROM ledger WHERE party_type=? AND party_id=?', party_type, party_id).b);
}

/** Müşteri id'si veya {name, phone, tc_no} ile müşteri bul/oluştur */
export function resolveCustomer(customer_id, customer) {
  if (customer_id) {
    const c = get('SELECT id FROM customers WHERE id=?', customer_id);
    if (!c) throw bad('Müşteri bulunamadı');
    return c.id;
  }
  if (customer && str(customer.name)) {
    const phone = str(customer.phone, 30);
    return run(
      'INSERT INTO customers(name, phone, tc_no, address) VALUES(?,?,?,?)',
      str(customer.name, 120), phone, str(customer.tc_no, 20), str(customer.address)
    ).id;
  }
  return null;
}
