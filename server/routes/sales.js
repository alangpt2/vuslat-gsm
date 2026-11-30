import { route } from '../router.js';
import { all, get, run, tx } from '../db.js';
import {
  bad, notFound, str, num, r2, scrub, moveStock, addCash, addLedger, dateRange, resolveCustomer, METHODS,
} from '../util.js';

const deviceLabel = (d) =>
  `${d.condition === 'used' ? '2.El ' : ''}${d.brand} ${d.model}${d.storage ? ' ' + d.storage : ''}${d.imei ? ' (IMEI: ' + d.imei + ')' : ''}`;

route('GET', '/api/sales', ({ query, user }) => {
  const [from, to] = dateRange(query);
  const where = ['s.created_at BETWEEN ? AND ?'];
  const args = [from, to];
  if (query.q) {
    const q = String(query.q).trim();
    if (/^\d+$/.test(q)) { where.push('(s.id=? OR c.phone LIKE ?)'); args.push(Number(q), `%${q}%`); }
    else { where.push('(c.name LIKE ? OR EXISTS(SELECT 1 FROM sale_items i WHERE i.sale_id=s.id AND i.name LIKE ?))'); args.push(`%${q}%`, `%${q}%`); }
  }
  const rows = all(
    `SELECT s.*, c.name customer_name, u.name user_name,
       (SELECT GROUP_CONCAT(i.name || ' x' || i.qty, ', ') FROM sale_items i WHERE i.sale_id=s.id) items_text,
       (SELECT COALESCE(SUM(i.unit_cost*i.qty),0) FROM sale_items i WHERE i.sale_id=s.id) cost
     FROM sales s LEFT JOIN customers c ON c.id=s.customer_id LEFT JOIN users u ON u.id=s.user_id
     WHERE ${where.join(' AND ')} ORDER BY s.id DESC LIMIT 1000`,
    ...args
  );
  for (const r of rows) r.profit = r2(r.total - r.cost);
  return scrub(user, rows);
});

route('GET', '/api/sales/:id', ({ params, user }) => {
  const s = get(
    `SELECT s.*, c.name customer_name, c.phone customer_phone, u.name user_name
     FROM sales s LEFT JOIN customers c ON c.id=s.customer_id LEFT JOIN users u ON u.id=s.user_id WHERE s.id=?`,
    params.id
  );
  if (!s) throw notFound();
  s.items = all('SELECT * FROM sale_items WHERE sale_id=?', s.id);
  return scrub(user, s);
});

route('POST', '/api/sales', ({ body, user }) => tx(() => {
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) throw bad('Sepet boş');

  const lines = items.map((it) => {
    if (it.device_id) {
      const d = get('SELECT * FROM devices WHERE id=?', it.device_id);
      if (!d) throw bad('Cihaz bulunamadı');
      if (d.status !== 'stock') throw bad(`${d.brand} ${d.model} zaten satılmış`);
      const unit_price = r2(num(it.unit_price, 'Fiyat', { min: 0 }));
      return { device: d, name: deviceLabel(d), qty: 1, unit_price, unit_cost: d.buy_price, total: unit_price };
    }
    const p = get('SELECT * FROM products WHERE id=?', it.product_id);
    if (!p) throw bad('Ürün bulunamadı');
    const qty = num(it.qty, 'Adet', { min: 0.0001 });
    const unit_price = r2(num(it.unit_price, 'Fiyat', { min: 0 }));
    return { product: p, name: p.name, qty, unit_price, unit_cost: p.buy_price, total: r2(qty * unit_price) };
  });
  const deviceIds = lines.filter((l) => l.device).map((l) => l.device.id);
  if (new Set(deviceIds).size !== deviceIds.length) throw bad('Aynı cihaz sepete iki kez eklenmiş');

  const subtotal = r2(lines.reduce((s, l) => s + l.total, 0));
  const discount = r2(num(body.discount, 'İndirim', { min: 0 }));
  if (discount > subtotal) throw bad('İndirim toplam tutardan büyük olamaz');
  const total = r2(subtotal - discount);

  const pay = {};
  for (const m of METHODS) pay[m] = r2(num(body.payments?.[m], 'Ödeme', { min: 0 }));
  const paid = r2(pay.cash + pay.card + pay.transfer);
  if (paid > total + 0.001) throw bad('Alınan ödeme toplamdan fazla. Para üstünü düşerek girin.');
  const credit = r2(total - paid);

  const customer_id = resolveCustomer(body.customer_id, body.customer);
  if (credit > 0 && !customer_id) throw bad('Eksik ödeme (veresiye) için müşteri seçmelisiniz');

  const id = run(
    `INSERT INTO sales(customer_id, user_id, subtotal, discount, total, paid_cash, paid_card, paid_transfer, credit, note)
     VALUES(?,?,?,?,?,?,?,?,?,?)`,
    customer_id, user.id, subtotal, discount, total, pay.cash, pay.card, pay.transfer, credit, str(body.note)
  ).id;

  for (const l of lines) {
    run(
      `INSERT INTO sale_items(sale_id, product_id, device_id, name, qty, unit_price, unit_cost, total) VALUES(?,?,?,?,?,?,?,?)`,
      id, l.product?.id, l.device?.id, l.name, l.qty, l.unit_price, l.unit_cost, l.total
    );
    if (l.product) moveStock(l.product.id, -l.qty, 'sale', { ref_type: 'sale', ref_id: id, user_id: user.id });
    if (l.device) {
      run(
        `UPDATE devices SET status='sold', sale_id=?, buyer_customer_id=?, sold_at=datetime('now','localtime') WHERE id=?`,
        id, customer_id, l.device.id
      );
    }
  }
  for (const m of METHODS) {
    addCash({ direction: 'in', method: m, amount: pay[m], category: 'sale', ref_type: 'sale', ref_id: id, party_type: customer_id ? 'customer' : null, party_id: customer_id, note: `Satış #${id}`, user_id: user.id });
  }
  if (credit > 0) {
    addLedger({ party_type: 'customer', party_id: customer_id, amount: credit, type: 'sale', ref_type: 'sale', ref_id: id, note: `Satış #${id} veresiye`, user_id: user.id });
  }
  return { id };
}));

route('POST', '/api/sales/:id/cancel', ({ params, body, user }) => tx(() => {
  const s = get('SELECT * FROM sales WHERE id=?', params.id);
  if (!s) throw notFound();
  if (s.status !== 'done') throw bad('Bu satış zaten iptal edilmiş');
  const reason = str(body.reason) || 'Satış iptali';
  for (const it of all('SELECT * FROM sale_items WHERE sale_id=?', s.id)) {
    if (it.product_id) moveStock(it.product_id, it.qty, 'sale_cancel', { ref_type: 'sale', ref_id: s.id, note: reason, user_id: user.id });
    if (it.device_id) run(`UPDATE devices SET status='stock', sale_id=NULL, buyer_customer_id=NULL, sold_at=NULL WHERE id=?`, it.device_id);
  }
  for (const c of all(`SELECT * FROM cash WHERE ref_type='sale' AND ref_id=? AND direction='in'`, s.id)) {
    addCash({ direction: 'out', method: c.method, amount: c.amount, category: 'sale_cancel', ref_type: 'sale', ref_id: s.id, party_type: c.party_type, party_id: c.party_id, note: `Satış #${s.id} iptal - ${reason}`, user_id: user.id });
  }
  if (s.credit > 0 && s.customer_id) {
    addLedger({ party_type: 'customer', party_id: s.customer_id, amount: -s.credit, type: 'sale_cancel', ref_type: 'sale', ref_id: s.id, note: `Satış #${s.id} iptal`, user_id: user.id });
  }
  run(`UPDATE sales SET status='cancelled', cancelled_at=datetime('now','localtime'), cancelled_by=?, note=COALESCE(note || ' | ','') || ? WHERE id=?`, user.id, `İPTAL: ${reason}`, s.id);
  return { ok: true };
}), { auth: 'admin' });
