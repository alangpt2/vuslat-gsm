import { route } from '../router.js';
import { all, get, run, tx } from '../db.js';
import {
  bad, notFound, need, str, num, r2, scrub, moveStock, addCash, addLedger, method, dateRange,
} from '../util.js';
import { nextLabelCode, normCode } from './labels.js';

// ---------- Kategoriler ----------
route('GET', '/api/categories', () =>
  all(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id=c.id AND p.active=1) product_count
       FROM categories c ORDER BY sort, name`)
);
route('POST', '/api/categories', ({ body }) => {
  const name = need(str(body.name, 60), 'Kategori adı');
  if (get('SELECT id FROM categories WHERE name=?', name)) throw bad('Bu kategori zaten var');
  const sort = get('SELECT COALESCE(MAX(sort),0)+1 s FROM categories').s;
  return { id: run('INSERT INTO categories(name, sort) VALUES(?,?)', name, sort).id };
}, { auth: 'admin' });
route('PUT', '/api/categories/:id', ({ params, body }) => {
  run('UPDATE categories SET name=? WHERE id=?', need(str(body.name, 60), 'Kategori adı'), params.id);
  return { ok: true };
}, { auth: 'admin' });
route('DELETE', '/api/categories/:id', ({ params }) => {
  if (get('SELECT COUNT(*) n FROM products WHERE category_id=?', params.id).n > 0)
    throw bad('Bu kategoride ürün var. Önce ürünleri başka kategoriye taşıyın.');
  run('DELETE FROM categories WHERE id=?', params.id);
  return { ok: true };
}, { auth: 'admin' });

// ---------- Ürünler ----------
const PRODUCT_SELECT = `
  SELECT p.*, c.name category_name FROM products p LEFT JOIN categories c ON c.id=p.category_id`;

route('GET', '/api/products', ({ query, user }) => {
  const where = [];
  const args = [];
  if (query.active !== 'all') where.push('p.active=1');
  if (query.category) { where.push('p.category_id=?'); args.push(query.category); }
  if (query.low === '1') where.push('p.track_stock=1 AND p.stock <= p.min_stock');
  if (query.q) {
    const terms = String(query.q).trim().split(/\s+/).slice(0, 5);
    for (const t of terms) {
      where.push(`(p.name LIKE ? OR p.brand LIKE ? OR p.model LIKE ? OR p.barcode = ? OR p.code = ? OR c.name LIKE ?)`);
      const like = `%${t}%`;
      args.push(like, like, like, t, normCode(t), like);
    }
  }
  const limit = Math.min(parseInt(query.limit, 10) || 500, 2000);
  const rows = all(
    `${PRODUCT_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY c.sort, p.name LIMIT ${limit}`,
    ...args
  );
  return scrub(user, rows);
});

route('GET', '/api/products/barcode/:code', ({ params, user }) => {
  const p = get(`${PRODUCT_SELECT} WHERE (p.barcode=? OR p.code=?) AND p.active=1`, params.code, normCode(params.code));
  if (!p) throw notFound('Bu barkoda ait ürün yok');
  return scrub(user, p);
});

route('GET', '/api/products/:id', ({ params, user }) => {
  const p = get(`${PRODUCT_SELECT} WHERE p.id=?`, params.id);
  if (!p) throw notFound();
  p.movements = all(
    `SELECT m.*, u.name user_name FROM stock_movements m LEFT JOIN users u ON u.id=m.user_id
     WHERE m.product_id=? ORDER BY m.id DESC LIMIT 200`,
    p.id
  );
  return scrub(user, p);
});

function productFields(body) {
  return {
    name: need(str(body.name, 150), 'Ürün adı'),
    category_id: body.category_id ? Number(body.category_id) : null,
    brand: str(body.brand, 60),
    model: str(body.model, 120),
    barcode: str(body.barcode, 60),
    buy_price: r2(num(body.buy_price, 'Alış fiyatı', { min: 0 })),
    sell_price: r2(num(body.sell_price, 'Satış fiyatı', { min: 0 })),
    min_stock: num(body.min_stock, 'Kritik stok', { min: 0 }),
    track_stock: body.track_stock === false || body.track_stock === 0 || body.track_stock === '0' ? 0 : 1,
    active: body.active === false || body.active === 0 || body.active === '0' ? 0 : 1,
    notes: str(body.notes),
  };
}

function checkBarcode(barcode, exceptId = 0) {
  if (!barcode) return;
  if (get('SELECT id FROM products WHERE barcode=? AND id<>? AND active=1', barcode, exceptId))
    throw bad('Bu barkod başka bir üründe kayıtlı');
  if (get('SELECT id FROM products WHERE code=? AND id<>?', normCode(barcode), exceptId) || get('SELECT id FROM devices WHERE code=?', normCode(barcode)))
    throw bad('Bu barkod dükkanın etiket kodlarından biriyle aynı. Fabrika barkodunu okutun ya da boş bırakın.');
}

route('POST', '/api/products', ({ body, user }) => tx(() => {
  const f = productFields(body);
  checkBarcode(f.barcode);
  const id = run(
    `INSERT INTO products(name, category_id, brand, model, barcode, buy_price, sell_price, min_stock, track_stock, active, notes, code)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
    f.name, f.category_id, f.brand, f.model, f.barcode, f.buy_price, f.sell_price, f.min_stock, f.track_stock, f.active, f.notes, nextLabelCode()
  ).id;
  const initial = num(body.initial_stock, 'Başlangıç stoğu');
  if (initial && f.track_stock) moveStock(id, initial, 'initial', { note: 'Açılış stoğu', user_id: user.id });
  return { id };
}), { auth: 'admin' });

route('PUT', '/api/products/:id', ({ params, body }) => {
  const p = get('SELECT id FROM products WHERE id=?', params.id);
  if (!p) throw notFound();
  const f = productFields(body);
  checkBarcode(f.barcode, p.id);
  run(
    `UPDATE products SET name=?, category_id=?, brand=?, model=?, barcode=?, buy_price=?, sell_price=?, min_stock=?,
       track_stock=?, active=?, notes=?, updated_at=datetime('now','localtime') WHERE id=?`,
    f.name, f.category_id, f.brand, f.model, f.barcode, f.buy_price, f.sell_price, f.min_stock, f.track_stock, f.active, f.notes, p.id
  );
  return { ok: true };
}, { auth: 'admin' });

// Stok düzeltme / sayım
route('POST', '/api/products/:id/adjust', ({ params, body, user }) => tx(() => {
  const p = get('SELECT * FROM products WHERE id=?', params.id);
  if (!p) throw notFound();
  if (!p.track_stock) throw bad('Bu ürün için stok tutulmuyor');
  let delta;
  if (body.mode === 'set') delta = num(body.value, 'Yeni stok') - p.stock;
  else delta = num(body.value, 'Miktar');
  if (!delta) throw bad('Stokta değişiklik yok');
  moveStock(p.id, delta, 'adjust', { note: str(body.note) || (body.mode === 'set' ? 'Sayım düzeltmesi' : 'Manuel düzeltme'), user_id: user.id });
  return { ok: true, stock: p.stock + delta };
}), { auth: 'admin' });

// ---------- Mal alımı (tedarikçiden) ----------
route('GET', '/api/purchases', ({ query }) => {
  const [from, to] = dateRange(query);
  const args = [from, to];
  let extra = '';
  if (query.supplier_id) { extra = ' AND p.supplier_id=?'; args.push(query.supplier_id); }
  return all(
    `SELECT p.*, s.name supplier_name, u.name user_name,
       (SELECT COUNT(*) FROM purchase_items i WHERE i.purchase_id=p.id) item_count
     FROM purchases p LEFT JOIN suppliers s ON s.id=p.supplier_id LEFT JOIN users u ON u.id=p.user_id
     WHERE p.created_at BETWEEN ? AND ? ${extra} ORDER BY p.id DESC`,
    ...args
  );
}, { auth: 'admin' });

route('GET', '/api/purchases/:id', ({ params }) => {
  const p = get(
    `SELECT p.*, s.name supplier_name, u.name user_name FROM purchases p
     LEFT JOIN suppliers s ON s.id=p.supplier_id LEFT JOIN users u ON u.id=p.user_id WHERE p.id=?`,
    params.id
  );
  if (!p) throw notFound();
  p.items = all('SELECT * FROM purchase_items WHERE purchase_id=?', p.id);
  return p;
}, { auth: 'admin' });

route('POST', '/api/purchases', ({ body, user }) => tx(() => {
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) throw bad('En az bir ürün ekleyin');
  const supplier_id = body.supplier_id ? Number(body.supplier_id) : null;
  if (supplier_id && !get('SELECT id FROM suppliers WHERE id=?', supplier_id)) throw bad('Tedarikçi bulunamadı');

  const lines = items.map((it) => {
    const p = get('SELECT * FROM products WHERE id=?', it.product_id);
    if (!p) throw bad('Ürün bulunamadı');
    const qty = num(it.qty, 'Adet', { min: 0.0001 });
    const unit_cost = r2(num(it.unit_cost, 'Birim maliyet', { min: 0 }));
    return { p, qty, unit_cost, total: r2(qty * unit_cost), sell_price: it.sell_price };
  });
  const total = r2(lines.reduce((s, l) => s + l.total, 0));
  const paid = r2(num(body.paid, 'Ödenen', { min: 0 }));
  if (paid > total) throw bad('Ödenen tutar toplamdan büyük olamaz');
  if (paid < total && !supplier_id) throw bad('Veresiye (kalan borç) için tedarikçi seçmelisiniz');
  const m = paid > 0 ? method(body.method || 'cash') : null;

  const id = run(
    'INSERT INTO purchases(supplier_id, user_id, total, paid, method, note) VALUES(?,?,?,?,?,?)',
    supplier_id, user.id, total, paid, m, str(body.note)
  ).id;

  for (const l of lines) {
    run(
      'INSERT INTO purchase_items(purchase_id, product_id, name, qty, unit_cost, total) VALUES(?,?,?,?,?,?)',
      id, l.p.id, l.p.name, l.qty, l.unit_cost, l.total
    );
    // Ağırlıklı ortalama maliyet
    const cur = get('SELECT stock, buy_price FROM products WHERE id=?', l.p.id);
    const newCost = cur.stock > 0 && cur.buy_price > 0
      ? r2((cur.stock * cur.buy_price + l.qty * l.unit_cost) / (cur.stock + l.qty))
      : l.unit_cost;
    run(`UPDATE products SET buy_price=? WHERE id=?`, newCost, l.p.id);
    if (l.sell_price !== undefined && l.sell_price !== '' && l.sell_price !== null) {
      run('UPDATE products SET sell_price=? WHERE id=?', r2(num(l.sell_price, 'Satış fiyatı', { min: 0 })), l.p.id);
    }
    moveStock(l.p.id, l.qty, 'purchase', { ref_type: 'purchase', ref_id: id, user_id: user.id });
  }

  if (supplier_id) {
    addLedger({ party_type: 'supplier', party_id: supplier_id, amount: total, type: 'purchase', ref_type: 'purchase', ref_id: id, note: `Mal alımı #${id}`, user_id: user.id });
    if (paid > 0) addLedger({ party_type: 'supplier', party_id: supplier_id, amount: -paid, type: 'payment', ref_type: 'purchase', ref_id: id, note: `Mal alımı #${id} peşin ödeme`, user_id: user.id });
  }
  addCash({ direction: 'out', method: m, amount: paid, category: 'purchase', ref_type: 'purchase', ref_id: id, party_type: supplier_id ? 'supplier' : null, party_id: supplier_id, note: `Mal alımı #${id}`, user_id: user.id });
  return { id };
}), { auth: 'admin' });
