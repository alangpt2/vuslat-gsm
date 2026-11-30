import { route } from '../router.js';
import { all, get, run, tx } from '../db.js';
import { bad, notFound, need, str, num, r2, scrub, addCash, addLedger, method, balance } from '../util.js';

// ---------- Müşteriler ----------
route('GET', '/api/customers', ({ query }) => {
  const where = [];
  const args = [];
  if (query.q) {
    const like = `%${String(query.q).trim()}%`;
    const digits = String(query.q).replace(/\D/g, '');
    where.push(`(c.name LIKE ? OR c.phone LIKE ? OR c.tc_no LIKE ?${digits.length >= 3 ? " OR REPLACE(REPLACE(c.phone,' ',''),'-','') LIKE ?" : ''})`);
    args.push(like, like, like);
    if (digits.length >= 3) args.push(`%${digits}%`);
  }
  const having = query.debt === '1' ? 'HAVING balance > 0.009' : '';
  const limit = Math.min(parseInt(query.limit, 10) || 300, 2000);
  return all(
    `SELECT c.*, COALESCE((SELECT SUM(amount) FROM ledger l WHERE l.party_type='customer' AND l.party_id=c.id),0) balance
     FROM customers c ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     GROUP BY c.id ${having} ORDER BY ${query.debt === '1' ? 'balance DESC' : 'c.id DESC'} LIMIT ${limit}`,
    ...args
  );
});

route('GET', '/api/customers/:id', ({ params, user }) => {
  const c = get('SELECT * FROM customers WHERE id=?', params.id);
  if (!c) throw notFound();
  c.balance = balance('customer', c.id);
  c.ledger = all(
    `SELECT l.*, u.name user_name FROM ledger l LEFT JOIN users u ON u.id=l.user_id
     WHERE party_type='customer' AND party_id=? ORDER BY l.id DESC LIMIT 300`, c.id
  );
  c.sales = all(`SELECT id, total, credit, status, created_at FROM sales WHERE customer_id=? ORDER BY id DESC LIMIT 100`, c.id);
  c.repairs = all(`SELECT id, brand, model, status, final_price, estimated_price, created_at FROM repairs WHERE customer_id=? ORDER BY id DESC LIMIT 100`, c.id);
  c.devices_sold = all(`SELECT id, brand, model, imei, buy_price, created_at FROM devices WHERE seller_customer_id=? ORDER BY id DESC`, c.id);
  c.devices_bought = all(`SELECT id, brand, model, imei, sold_at FROM devices WHERE buyer_customer_id=? ORDER BY id DESC`, c.id);
  return scrub(user, c);
});

function customerFields(body) {
  return {
    name: need(str(body.name, 120), 'Ad Soyad'),
    phone: str(body.phone, 30),
    tc_no: str(body.tc_no, 20),
    address: str(body.address),
    notes: str(body.notes),
  };
}

route('POST', '/api/customers', ({ body }) => {
  const f = customerFields(body);
  return { id: run('INSERT INTO customers(name, phone, tc_no, address, notes) VALUES(?,?,?,?,?)', f.name, f.phone, f.tc_no, f.address, f.notes).id };
});

route('PUT', '/api/customers/:id', ({ params, body }) => {
  const f = customerFields(body);
  const r = run('UPDATE customers SET name=?, phone=?, tc_no=?, address=?, notes=? WHERE id=?', f.name, f.phone, f.tc_no, f.address, f.notes, params.id);
  if (!r.changes) throw notFound();
  return { ok: true };
});

// Tahsilat (müşteriden borç ödemesi alma)
route('POST', '/api/customers/:id/payment', ({ params, body, user }) => tx(() => {
  const c = get('SELECT * FROM customers WHERE id=?', params.id);
  if (!c) throw notFound();
  const amount = r2(num(body.amount, 'Tutar', { min: 0.01 }));
  const m = method(body.method || 'cash');
  const note = str(body.note) || 'Tahsilat';
  addLedger({ party_type: 'customer', party_id: c.id, amount: -amount, type: 'payment', note, user_id: user.id });
  addCash({ direction: 'in', method: m, amount, category: 'collection', party_type: 'customer', party_id: c.id, note: `${c.name} - ${note}`, user_id: user.id });
  return { ok: true, balance: balance('customer', c.id) };
}));

// Manuel borç kaydı (eski veresiyeleri aktarmak vb.)
route('POST', '/api/customers/:id/debt', ({ params, body, user }) => {
  const c = get('SELECT id FROM customers WHERE id=?', params.id);
  if (!c) throw notFound();
  const amount = r2(num(body.amount, 'Tutar'));
  if (!amount) throw bad('Tutar girin');
  addLedger({ party_type: 'customer', party_id: c.id, amount, type: 'manual', note: str(body.note) || 'Manuel borç kaydı', user_id: user.id });
  return { ok: true, balance: balance('customer', c.id) };
}, { auth: 'admin' });

// ---------- Tedarikçiler ----------
route('GET', '/api/suppliers', ({ query }) => {
  const args = [];
  let where = '';
  if (query.q) { where = 'WHERE s.name LIKE ? OR s.phone LIKE ? OR s.contact LIKE ?'; const l = `%${query.q}%`; args.push(l, l, l); }
  return all(
    `SELECT s.*, COALESCE((SELECT SUM(amount) FROM ledger l WHERE l.party_type='supplier' AND l.party_id=s.id),0) balance
     FROM suppliers s ${where} ORDER BY s.name`,
    ...args
  );
}, { auth: 'admin' });

route('GET', '/api/suppliers/:id', ({ params }) => {
  const s = get('SELECT * FROM suppliers WHERE id=?', params.id);
  if (!s) throw notFound();
  s.balance = balance('supplier', s.id);
  s.ledger = all(
    `SELECT l.*, u.name user_name FROM ledger l LEFT JOIN users u ON u.id=l.user_id
     WHERE party_type='supplier' AND party_id=? ORDER BY l.id DESC LIMIT 300`, s.id
  );
  s.purchases = all('SELECT id, total, paid, created_at FROM purchases WHERE supplier_id=? ORDER BY id DESC LIMIT 100', s.id);
  return s;
}, { auth: 'admin' });

function supplierFields(body) {
  return {
    name: need(str(body.name, 120), 'Firma adı'),
    phone: str(body.phone, 30),
    contact: str(body.contact, 120),
    address: str(body.address),
    notes: str(body.notes),
  };
}
route('POST', '/api/suppliers', ({ body }) => {
  const f = supplierFields(body);
  return { id: run('INSERT INTO suppliers(name, phone, contact, address, notes) VALUES(?,?,?,?,?)', f.name, f.phone, f.contact, f.address, f.notes).id };
}, { auth: 'admin' });
route('PUT', '/api/suppliers/:id', ({ params, body }) => {
  const f = supplierFields(body);
  run('UPDATE suppliers SET name=?, phone=?, contact=?, address=?, notes=? WHERE id=?', f.name, f.phone, f.contact, f.address, f.notes, params.id);
  return { ok: true };
}, { auth: 'admin' });

// Tedarikçiye ödeme
route('POST', '/api/suppliers/:id/payment', ({ params, body, user }) => tx(() => {
  const s = get('SELECT * FROM suppliers WHERE id=?', params.id);
  if (!s) throw notFound();
  const amount = r2(num(body.amount, 'Tutar', { min: 0.01 }));
  const m = method(body.method || 'cash');
  const note = str(body.note) || 'Ödeme';
  addLedger({ party_type: 'supplier', party_id: s.id, amount: -amount, type: 'payment', note, user_id: user.id });
  addCash({ direction: 'out', method: m, amount, category: 'supplier_payment', party_type: 'supplier', party_id: s.id, note: `${s.name} - ${note}`, user_id: user.id });
  return { ok: true, balance: balance('supplier', s.id) };
}), { auth: 'admin' });

route('POST', '/api/suppliers/:id/debt', ({ params, body, user }) => {
  const s = get('SELECT id FROM suppliers WHERE id=?', params.id);
  if (!s) throw notFound();
  const amount = r2(num(body.amount, 'Tutar'));
  if (!amount) throw bad('Tutar girin');
  addLedger({ party_type: 'supplier', party_id: s.id, amount, type: 'manual', note: str(body.note) || 'Manuel borç kaydı', user_id: user.id });
  return { ok: true };
}, { auth: 'admin' });
