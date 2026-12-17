import { route } from '../router.js';
import { all, get, run, tx } from '../db.js';
import {
  bad, notFound, need, str, num, r2, scrub, addCash, addLedger, method, resolveCustomer,
} from '../util.js';
import { nextLabelCode, normCode } from './labels.js';

const SELECT = `
  SELECT d.*, sc.name seller_name, sc.phone seller_phone, sc.tc_no seller_tc,
         bc.name buyer_name, bc.phone buyer_phone, sp.name supplier_name, u.name user_name
  FROM devices d
  LEFT JOIN customers sc ON sc.id=d.seller_customer_id
  LEFT JOIN customers bc ON bc.id=d.buyer_customer_id
  LEFT JOIN suppliers sp ON sp.id=d.supplier_id
  LEFT JOIN users u ON u.id=d.user_id`;

route('GET', '/api/devices', ({ query, user }) => {
  const where = [];
  const args = [];
  const status = query.status || 'stock';
  if (status !== 'all') { where.push('d.status=?'); args.push(status); }
  if (query.condition) { where.push('d.condition=?'); args.push(query.condition); }
  if (query.q) {
    for (const t of String(query.q).trim().split(/\s+/).slice(0, 5)) {
      const l = `%${t}%`;
      where.push('(d.brand LIKE ? OR d.model LIKE ? OR d.imei LIKE ? OR d.imei2 LIKE ? OR d.color LIKE ? OR sc.name LIKE ? OR bc.name LIKE ? OR d.code = ?)');
      args.push(l, l, l, l, l, l, l, normCode(t));
    }
  }
  return scrub(user, all(`${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY d.id DESC LIMIT 1000`, ...args));
});

route('GET', '/api/devices/:id', ({ params, user }) => {
  const d = get(`${SELECT} WHERE d.id=?`, params.id);
  if (!d) throw notFound();
  return scrub(user, d);
});

function deviceFields(body) {
  const imei = str(body.imei, 20)?.replace(/\s/g, '') || null;
  return {
    condition: body.condition === 'new' ? 'new' : 'used',
    brand: need(str(body.brand, 50), 'Marka'),
    model: need(str(body.model, 100), 'Model'),
    imei,
    imei2: str(body.imei2, 20)?.replace(/\s/g, '') || null,
    color: str(body.color, 40),
    storage: str(body.storage, 30),
    battery_health: str(body.battery_health, 10),
    grade: str(body.grade, 30),
    accessories: str(body.accessories, 300),
    sell_price: r2(num(body.sell_price, 'Satış fiyatı', { min: 0 })),
    notes: str(body.notes),
  };
}

function checkImei(imei, exceptId = 0) {
  if (!imei) return;
  const dup = get(`SELECT id, brand, model FROM devices WHERE (imei=? OR imei2=?) AND status='stock' AND id<>?`, imei, imei, exceptId);
  if (dup) throw bad(`Bu IMEI stokta zaten kayıtlı: ${dup.brand} ${dup.model} (#${dup.id})`);
}

// Cihaz alımı: 2. el müşteriden veya tedarikçiden
route('POST', '/api/devices', ({ body, user }) => tx(() => {
  const f = deviceFields(body);
  checkImei(f.imei);
  const buy_price = r2(num(body.buy_price, 'Alış fiyatı', { min: 0 }));
  const source = body.source === 'supplier' ? 'supplier' : 'customer';
  let supplier_id = null;
  let seller_customer_id = null;
  if (source === 'supplier') {
    supplier_id = body.supplier_id ? Number(body.supplier_id) : null;
    if (supplier_id && !get('SELECT id FROM suppliers WHERE id=?', supplier_id)) throw bad('Tedarikçi bulunamadı');
  } else {
    seller_customer_id = resolveCustomer(body.seller_customer_id, body.seller);
    if (!seller_customer_id) throw bad('2. el alımda cihazı satan kişinin bilgileri zorunludur');
    if (body.seller?.tc_no && body.seller_customer_id) {
      run('UPDATE customers SET tc_no=COALESCE(tc_no, ?) WHERE id=?', str(body.seller.tc_no, 20), seller_customer_id);
    }
  }
  const id = run(
    `INSERT INTO devices(condition, brand, model, imei, imei2, color, storage, battery_health, grade, accessories,
       buy_price, sell_price, source, supplier_id, seller_customer_id, notes, user_id, code)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    f.condition, f.brand, f.model, f.imei, f.imei2, f.color, f.storage, f.battery_health, f.grade, f.accessories,
    buy_price, f.sell_price, source, supplier_id, seller_customer_id, f.notes, user.id, nextLabelCode()
  ).id;

  const label = `${f.brand} ${f.model}${f.imei ? ' / ' + f.imei : ''}`;
  if (buy_price > 0) {
    if (body.pay_method === 'account') {
      if (!supplier_id) throw bad('Cari hesaba yazmak için tedarikçi seçin');
      addLedger({ party_type: 'supplier', party_id: supplier_id, amount: buy_price, type: 'device_purchase', ref_type: 'device', ref_id: id, note: `Cihaz alımı: ${label}`, user_id: user.id });
    } else {
      addCash({
        direction: 'out', method: method(body.pay_method || 'cash'), amount: buy_price, category: 'device_purchase',
        ref_type: 'device', ref_id: id,
        party_type: supplier_id ? 'supplier' : 'customer', party_id: supplier_id || seller_customer_id,
        note: `Cihaz alımı: ${label}`, user_id: user.id,
      });
    }
  }
  return { id, code: get('SELECT code FROM devices WHERE id=?', id).code };
}));

route('PUT', '/api/devices/:id', ({ params, body }) => {
  const d = get('SELECT * FROM devices WHERE id=?', params.id);
  if (!d) throw notFound();
  const f = deviceFields(body);
  if (d.status === 'stock') checkImei(f.imei, d.id);
  run(
    `UPDATE devices SET condition=?, brand=?, model=?, imei=?, imei2=?, color=?, storage=?, battery_health=?, grade=?,
       accessories=?, sell_price=?, notes=? WHERE id=?`,
    f.condition, f.brand, f.model, f.imei, f.imei2, f.color, f.storage, f.battery_health, f.grade, f.accessories, f.sell_price, f.notes, d.id
  );
  return { ok: true };
}, { auth: 'admin' });

// Hatalı girilen alımı geri al (sadece stoktaki cihaz)
route('DELETE', '/api/devices/:id', ({ params }) => tx(() => {
  const d = get('SELECT * FROM devices WHERE id=?', params.id);
  if (!d) throw notFound();
  if (d.status !== 'stock') throw bad('Satılmış cihaz silinemez. Önce satışı iptal edin.');
  run(`DELETE FROM cash WHERE ref_type='device' AND ref_id=?`, d.id);
  run(`DELETE FROM ledger WHERE ref_type='device' AND ref_id=?`, d.id);
  run('DELETE FROM devices WHERE id=?', d.id);
  return { ok: true };
}), { auth: 'admin' });
