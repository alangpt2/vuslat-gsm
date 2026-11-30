import { route } from '../router.js';
import { all, get, run, tx } from '../db.js';
import {
  bad, notFound, need, str, num, int, r2, scrub, isAdmin, moveStock, addCash, addLedger, method,
  resolveCustomer, dateRange, METHODS,
} from '../util.js';

export const STATUSES = ['received', 'diagnosing', 'waiting_approval', 'waiting_part', 'repairing', 'ready', 'delivered', 'cancelled'];
const OPEN = `r.status NOT IN ('delivered','cancelled')`;

const SELECT = `
  SELECT r.*, c.name customer_name, c.phone customer_phone, t.name technician_name, u.name user_name,
    (SELECT COALESCE(SUM(p.qty*p.unit_cost),0) FROM repair_parts p WHERE p.repair_id=r.id) parts_cost
  FROM repairs r
  JOIN customers c ON c.id=r.customer_id
  LEFT JOIN users t ON t.id=r.technician_id
  LEFT JOIN users u ON u.id=r.user_id`;

function log(repair_id, status, note, user_id) {
  run('INSERT INTO repair_logs(repair_id, status, note, user_id) VALUES(?,?,?,?)', repair_id, status, note, user_id);
}
function load(id) {
  const r = get('SELECT * FROM repairs WHERE id=?', id);
  if (!r) throw notFound('Servis kaydı bulunamadı');
  return r;
}
function assertOpen(r, user) {
  if (['delivered', 'cancelled'].includes(r.status) && !isAdmin(user))
    throw bad('Kapanmış servis kaydı sadece yönetici tarafından değiştirilebilir');
}

route('GET', '/api/repairs', ({ query, user }) => {
  const where = [];
  const args = [];
  const st = query.status || 'open';
  if (st === 'open') where.push(OPEN);
  else if (st !== 'all') { where.push('r.status=?'); args.push(st); }
  if (query.from || query.to) {
    const [from, to] = dateRange(query);
    where.push('r.created_at BETWEEN ? AND ?');
    args.push(from, to);
  }
  if (query.q) {
    const q = String(query.q).trim();
    if (/^\d+$/.test(q) && q.length < 7) { where.push('r.id=?'); args.push(Number(q)); }
    else {
      const l = `%${q}%`;
      where.push('(c.name LIKE ? OR c.phone LIKE ? OR r.model LIKE ? OR r.brand LIKE ? OR r.imei LIKE ? OR r.complaint LIKE ?)');
      args.push(l, l, l, l, l, l);
    }
  }
  const rows = all(`${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY r.id DESC LIMIT 1000`, ...args);
  const counts = all(`SELECT status, COUNT(*) n FROM repairs GROUP BY status`);
  return { rows: scrub(user, rows), counts };
});

route('GET', '/api/repairs/counts', () => all(`SELECT status, COUNT(*) n FROM repairs GROUP BY status`));

route('GET', '/api/repairs/:id', ({ params, user }) => {
  const r = get(`${SELECT} WHERE r.id=?`, params.id);
  if (!r) throw notFound('Servis kaydı bulunamadı');
  r.parts = all(`SELECT p.*, u.name user_name FROM repair_parts p LEFT JOIN users u ON u.id=p.user_id WHERE repair_id=? ORDER BY p.id`, r.id);
  r.logs = all(`SELECT l.*, u.name user_name FROM repair_logs l LEFT JOIN users u ON u.id=l.user_id WHERE repair_id=? ORDER BY l.id DESC`, r.id);
  r.payments = all(`SELECT c.*, u.name user_name FROM cash c LEFT JOIN users u ON u.id=c.user_id WHERE ref_type='repair' AND ref_id=? ORDER BY c.id`, r.id);
  return scrub(user, r);
});

function editable(body) {
  return {
    brand: str(body.brand, 50),
    model: need(str(body.model, 100), 'Cihaz modeli'),
    imei: str(body.imei, 20),
    color: str(body.color, 40),
    passcode: str(body.passcode, 60),
    accessories: str(body.accessories, 300),
    complaint: need(str(body.complaint, 2000), 'Arıza / şikayet'),
    pre_damage: str(body.pre_damage, 1000),
    diagnosis: str(body.diagnosis, 2000),
    estimated_price: r2(num(body.estimated_price, 'Tahmini ücret', { min: 0 })),
    technician_id: body.technician_id ? Number(body.technician_id) : null,
    warranty_days: int(body.warranty_days, 'Garanti süresi', { min: 0 }),
    promised_date: str(body.promised_date, 20),
    notes: str(body.notes, 2000),
  };
}

route('POST', '/api/repairs', ({ body, user }) => tx(() => {
  const customer_id = resolveCustomer(body.customer_id, body.customer);
  if (!customer_id) throw bad('Müşteri bilgisi zorunludur');
  const f = editable(body);
  const deposit = r2(num(body.deposit, 'Kapora', { min: 0 }));
  const id = run(
    `INSERT INTO repairs(customer_id, brand, model, imei, color, passcode, accessories, complaint, pre_damage, diagnosis,
       estimated_price, technician_id, warranty_days, promised_date, notes, paid, user_id)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    customer_id, f.brand, f.model, f.imei, f.color, f.passcode, f.accessories, f.complaint, f.pre_damage, f.diagnosis,
    f.estimated_price, f.technician_id, f.warranty_days, f.promised_date, f.notes, deposit, user.id
  ).id;
  log(id, 'received', 'Cihaz teslim alındı', user.id);
  if (deposit > 0) {
    addCash({ direction: 'in', method: method(body.deposit_method || 'cash'), amount: deposit, category: 'repair', ref_type: 'repair', ref_id: id, party_type: 'customer', party_id: customer_id, note: `Servis #${id} kapora`, user_id: user.id });
    log(id, null, `Kapora alındı: ${deposit} ₺`, user.id);
  }
  return { id };
}));

route('PUT', '/api/repairs/:id', ({ params, body, user }) => {
  const r = load(params.id);
  assertOpen(r, user);
  const f = editable(body);
  run(
    `UPDATE repairs SET brand=?, model=?, imei=?, color=?, passcode=?, accessories=?, complaint=?, pre_damage=?, diagnosis=?,
       estimated_price=?, technician_id=?, warranty_days=?, promised_date=?, notes=?, updated_at=datetime('now','localtime') WHERE id=?`,
    f.brand, f.model, f.imei, f.color, f.passcode, f.accessories, f.complaint, f.pre_damage, f.diagnosis,
    f.estimated_price, f.technician_id, f.warranty_days, f.promised_date, f.notes, r.id
  );
  if (body.customer_id && Number(body.customer_id) !== r.customer_id) {
    if (!get('SELECT id FROM customers WHERE id=?', body.customer_id)) throw bad('Müşteri bulunamadı');
    run('UPDATE repairs SET customer_id=? WHERE id=?', body.customer_id, r.id);
  }
  return { ok: true };
});

route('POST', '/api/repairs/:id/status', ({ params, body, user }) => {
  const r = load(params.id);
  assertOpen(r, user);
  const status = body.status;
  if (!STATUSES.includes(status) || ['delivered', 'cancelled'].includes(status)) throw bad('Geçersiz durum');
  run(
    `UPDATE repairs SET status=?, updated_at=datetime('now','localtime'),
       ready_at=CASE WHEN ?='ready' THEN datetime('now','localtime') ELSE ready_at END,
       delivered_at=NULL WHERE id=?`,
    status, status, r.id
  );
  log(r.id, status, str(body.note), user.id);
  return { ok: true };
});

route('POST', '/api/repairs/:id/note', ({ params, body, user }) => {
  const r = load(params.id);
  log(r.id, null, need(str(body.note, 2000), 'Not'), user.id);
  return { ok: true };
});

// Kullanılan parça (stoktan düşer)
route('POST', '/api/repairs/:id/parts', ({ params, body, user }) => tx(() => {
  const r = load(params.id);
  assertOpen(r, user);
  const qty = num(body.qty || 1, 'Adet', { min: 0.0001 });
  let name, unit_cost, product_id = null;
  if (body.product_id) {
    const p = get('SELECT * FROM products WHERE id=?', body.product_id);
    if (!p) throw bad('Ürün bulunamadı');
    product_id = p.id; name = p.name; unit_cost = p.buy_price;
  } else {
    name = need(str(body.name, 150), 'Parça adı');
    unit_cost = r2(num(body.unit_cost, 'Maliyet', { min: 0 }));
  }
  const pid = run(
    'INSERT INTO repair_parts(repair_id, product_id, name, qty, unit_cost, user_id) VALUES(?,?,?,?,?,?)',
    r.id, product_id, name, qty, unit_cost, user.id
  ).id;
  if (product_id) moveStock(product_id, -qty, 'repair', { ref_type: 'repair', ref_id: r.id, note: `Servis #${r.id}`, user_id: user.id });
  log(r.id, null, `Parça eklendi: ${name} x${qty}`, user.id);
  return { id: pid };
}));

route('DELETE', '/api/repairs/:id/parts/:pid', ({ params, user }) => tx(() => {
  const r = load(params.id);
  assertOpen(r, user);
  const p = get('SELECT * FROM repair_parts WHERE id=? AND repair_id=?', params.pid, r.id);
  if (!p) throw notFound();
  if (p.product_id) moveStock(p.product_id, p.qty, 'repair_return', { ref_type: 'repair', ref_id: r.id, note: `Servis #${r.id} parça iadesi`, user_id: user.id });
  run('DELETE FROM repair_parts WHERE id=?', p.id);
  log(r.id, null, `Parça çıkarıldı (stoğa iade): ${p.name} x${p.qty}`, user.id);
  return { ok: true };
}));

// Ek ödeme / kapora
route('POST', '/api/repairs/:id/payment', ({ params, body, user }) => tx(() => {
  const r = load(params.id);
  if (['delivered', 'cancelled'].includes(r.status)) throw bad('Kapanmış kayda ödeme alınamaz. Müşteri tahsilatını kullanın.');
  const amount = r2(num(body.amount, 'Tutar', { min: 0.01 }));
  const m = method(body.method || 'cash');
  run('UPDATE repairs SET paid=paid+? WHERE id=?', amount, r.id);
  addCash({ direction: 'in', method: m, amount, category: 'repair', ref_type: 'repair', ref_id: r.id, party_type: 'customer', party_id: r.customer_id, note: `Servis #${r.id} ödeme`, user_id: user.id });
  log(r.id, null, `Ödeme alındı: ${amount} ₺`, user.id);
  return { ok: true };
}));

// Teslim et
route('POST', '/api/repairs/:id/deliver', ({ params, body, user }) => tx(() => {
  const r = load(params.id);
  if (['delivered', 'cancelled'].includes(r.status)) throw bad('Bu kayıt zaten kapanmış');
  const final_price = r2(num(body.final_price, 'Ücret', { min: 0 }));
  const remaining = r2(final_price - r.paid);
  const pay = {};
  for (const m of METHODS) pay[m] = r2(num(body.payments?.[m], 'Ödeme', { min: 0 }));
  const paysum = r2(pay.cash + pay.card + pay.transfer);

  let credit = 0;
  if (remaining < 0) {
    // Kapora ücretten fazla: farkı iade et
    addCash({ direction: 'out', method: method(body.refund_method || 'cash'), amount: -remaining, category: 'repair_refund', ref_type: 'repair', ref_id: r.id, party_type: 'customer', party_id: r.customer_id, note: `Servis #${r.id} fazla kapora iadesi`, user_id: user.id });
    run('UPDATE repairs SET paid=? WHERE id=?', final_price, r.id);
  } else {
    if (paysum > remaining + 0.001) throw bad('Alınan ödeme kalan tutardan fazla');
    credit = r2(remaining - paysum);
    for (const m of METHODS) {
      addCash({ direction: 'in', method: m, amount: pay[m], category: 'repair', ref_type: 'repair', ref_id: r.id, party_type: 'customer', party_id: r.customer_id, note: `Servis #${r.id} teslim ödemesi`, user_id: user.id });
    }
    if (credit > 0) addLedger({ party_type: 'customer', party_id: r.customer_id, amount: credit, type: 'repair', ref_type: 'repair', ref_id: r.id, note: `Servis #${r.id} veresiye`, user_id: user.id });
    run('UPDATE repairs SET paid=paid+? WHERE id=?', paysum, r.id);
  }
  const warranty = body.warranty_days !== undefined ? int(body.warranty_days, 'Garanti', { min: 0 }) : r.warranty_days;
  run(
    `UPDATE repairs SET status='delivered', final_price=?, credit=?, warranty_days=?, delivered_at=datetime('now','localtime'),
       updated_at=datetime('now','localtime') WHERE id=?`,
    final_price, credit, warranty, r.id
  );
  log(r.id, 'delivered', str(body.note) || `Teslim edildi. Ücret: ${final_price} ₺${credit ? `, veresiye: ${credit} ₺` : ''}`, user.id);
  return { ok: true };
}));

// İptal / tamir edilmeden iade
route('POST', '/api/repairs/:id/cancel', ({ params, body, user }) => tx(() => {
  const r = load(params.id);
  if (['delivered', 'cancelled'].includes(r.status)) throw bad('Bu kayıt zaten kapanmış');
  if (body.refund && r.paid > 0) {
    addCash({ direction: 'out', method: method(body.refund_method || 'cash'), amount: r.paid, category: 'repair_refund', ref_type: 'repair', ref_id: r.id, party_type: 'customer', party_id: r.customer_id, note: `Servis #${r.id} iptal - kapora iadesi`, user_id: user.id });
    run('UPDATE repairs SET paid=0 WHERE id=?', r.id);
  }
  run(`UPDATE repairs SET status='cancelled', final_price=paid, credit=0, delivered_at=datetime('now','localtime'), updated_at=datetime('now','localtime') WHERE id=?`, r.id);
  log(r.id, 'cancelled', str(body.note) || 'İptal edildi / tamir edilmeden iade', user.id);
  return { ok: true };
}));
