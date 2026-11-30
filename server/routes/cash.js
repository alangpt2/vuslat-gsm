import { route } from '../router.js';
import { all, get, run } from '../db.js';
import { bad, notFound, str, num, r2, isAdmin, addCash, method, dateRange, localDate } from '../util.js';

const MANUAL = ['expense', 'manual_in', 'manual_out'];

// ---------- Kasa ----------
route('GET', '/api/cash', ({ query, user }) => {
  // Personel sadece bugünü görebilir
  const q = isAdmin(user) ? query : { from: localDate(), to: localDate() };
  const [from, to] = dateRange(q);
  const args = [from, to];
  let extra = '';
  if (query.method) { extra += ' AND c.method=?'; args.push(query.method); }
  if (query.category) { extra += ' AND c.category=?'; args.push(query.category); }
  const rows = all(
    `SELECT c.*, u.name user_name,
       CASE c.party_type WHEN 'customer' THEN (SELECT name FROM customers WHERE id=c.party_id)
                         WHEN 'supplier' THEN (SELECT name FROM suppliers WHERE id=c.party_id) END party_name
     FROM cash c LEFT JOIN users u ON u.id=c.user_id
     WHERE c.created_at BETWEEN ? AND ? ${extra} ORDER BY c.id DESC`,
    ...args
  );
  const totals = { cash: { in: 0, out: 0 }, card: { in: 0, out: 0 }, transfer: { in: 0, out: 0 } };
  for (const r of rows) totals[r.method][r.direction] = r2(totals[r.method][r.direction] + r.amount);
  const drawer = get(
    `SELECT COALESCE(SUM(CASE direction WHEN 'in' THEN amount ELSE -amount END),0) v FROM cash WHERE method='cash'`
  ).v;
  return { rows, totals, drawer_cash: r2(drawer), from: from.slice(0, 10), to: to.slice(0, 10) };
});

route('POST', '/api/cash', ({ body, user }) => {
  const category = MANUAL.includes(body.category) ? body.category : null;
  if (!category) throw bad('Geçersiz kategori');
  const direction = category === 'manual_in' ? 'in' : 'out';
  const amount = r2(num(body.amount, 'Tutar', { min: 0.01 }));
  const note = str(body.note, 300);
  if (!note) throw bad('Açıklama girin');
  addCash({ direction, method: method(body.method || 'cash'), amount, category, note, user_id: user.id });
  return { ok: true };
});

route('DELETE', '/api/cash/:id', ({ params }) => {
  const c = get('SELECT * FROM cash WHERE id=?', params.id);
  if (!c) throw notFound();
  if (!MANUAL.includes(c.category)) throw bad('Sadece manuel girilen kasa hareketleri silinebilir. Satış/servis kayıtlarını kendi ekranlarından iptal edin.');
  run('DELETE FROM cash WHERE id=?', c.id);
  return { ok: true };
}, { auth: 'admin' });

// ---------- Ana sayfa ----------
route('GET', '/api/dashboard', ({ user }) => {
  const today = localDate();
  const [from, to] = [`${today} 00:00:00`, `${today} 23:59:59`];
  const sales = get(
    `SELECT COUNT(*) cnt, COALESCE(SUM(total),0) total FROM sales WHERE status='done' AND created_at BETWEEN ? AND ?`, from, to
  );
  const salesCost = get(
    `SELECT COALESCE(SUM(i.unit_cost*i.qty),0) v FROM sale_items i JOIN sales s ON s.id=i.sale_id
     WHERE s.status='done' AND s.created_at BETWEEN ? AND ?`, from, to
  ).v;
  const repairsDone = get(
    `SELECT COUNT(*) cnt, COALESCE(SUM(final_price),0) total,
       COALESCE(SUM((SELECT SUM(p.qty*p.unit_cost) FROM repair_parts p WHERE p.repair_id=r.id)),0) parts
     FROM repairs r WHERE status='delivered' AND delivered_at BETWEEN ? AND ?`, from, to
  );
  const cashIn = get(
    `SELECT COALESCE(SUM(CASE direction WHEN 'in' THEN amount ELSE -amount END),0) v FROM cash WHERE created_at BETWEEN ? AND ?`, from, to
  ).v;
  const repairCounts = all(`SELECT status, COUNT(*) n FROM repairs WHERE status NOT IN ('delivered','cancelled') GROUP BY status`);
  const lowStock = all(
    `SELECT id, name, stock, min_stock FROM products WHERE active=1 AND track_stock=1 AND stock <= min_stock ORDER BY stock - min_stock LIMIT 15`
  );
  const lowStockCount = get(`SELECT COUNT(*) n FROM products WHERE active=1 AND track_stock=1 AND stock <= min_stock`).n;
  const receivables = get(`SELECT COALESCE(SUM(amount),0) v FROM ledger WHERE party_type='customer'`).v;
  const readyRepairs = all(
    `SELECT r.id, r.brand, r.model, r.ready_at, r.estimated_price, c.name customer_name, c.phone customer_phone
     FROM repairs r JOIN customers c ON c.id=r.customer_id WHERE r.status='ready' ORDER BY r.ready_at LIMIT 10`
  );
  const recentSales = all(
    `SELECT s.id, s.total, s.created_at, s.status, c.name customer_name,
       (SELECT GROUP_CONCAT(i.name, ', ') FROM sale_items i WHERE i.sale_id=s.id) items_text
     FROM sales s LEFT JOIN customers c ON c.id=s.customer_id ORDER BY s.id DESC LIMIT 8`
  );
  const deviceStock = get(`SELECT COUNT(*) n FROM devices WHERE status='stock'`).n;
  const out = {
    today,
    sales_count: sales.cnt,
    sales_total: r2(sales.total),
    repairs_delivered: repairsDone.cnt,
    repairs_total: r2(repairsDone.total),
    net_cash_today: r2(cashIn),
    repair_counts: repairCounts,
    low_stock: lowStock,
    low_stock_count: lowStockCount,
    receivables: r2(receivables),
    ready_repairs: readyRepairs,
    recent_sales: recentSales,
    device_stock: deviceStock,
  };
  if (isAdmin(user)) {
    out.profit_today = r2(sales.total - salesCost + repairsDone.total - repairsDone.parts);
    out.payables = r2(get(`SELECT COALESCE(SUM(amount),0) v FROM ledger WHERE party_type='supplier'`).v);
    out.stock_value = r2(get(`SELECT COALESCE(SUM(stock*buy_price),0) v FROM products WHERE active=1 AND track_stock=1 AND stock>0`).v);
    out.device_value = r2(get(`SELECT COALESCE(SUM(buy_price),0) v FROM devices WHERE status='stock'`).v);
  }
  return out;
});

// ---------- Raporlar ----------
route('GET', '/api/reports', ({ query }) => {
  const [from, to] = dateRange(query);
  const sales = get(
    `SELECT COUNT(*) cnt, COALESCE(SUM(total),0) revenue, COALESCE(SUM(discount),0) discount, COALESCE(SUM(credit),0) credit
     FROM sales WHERE status='done' AND created_at BETWEEN ? AND ?`, from, to
  );
  const split = all(
    `SELECT CASE WHEN i.device_id IS NOT NULL THEN 'device' ELSE 'product' END kind,
       COALESCE(SUM(i.total),0) gross, COALESCE(SUM(i.unit_cost*i.qty),0) cost
     FROM sale_items i JOIN sales s ON s.id=i.sale_id WHERE s.status='done' AND s.created_at BETWEEN ? AND ? GROUP BY kind`, from, to
  );
  const salesCost = split.reduce((s, r) => s + r.cost, 0);
  const repairs = get(
    `SELECT COUNT(*) cnt, COALESCE(SUM(final_price),0) revenue,
       COALESCE(SUM((SELECT SUM(p.qty*p.unit_cost) FROM repair_parts p WHERE p.repair_id=r.id)),0) parts_cost
     FROM repairs r WHERE status IN ('delivered','cancelled') AND delivered_at BETWEEN ? AND ?`, from, to
  );
  const expenses = get(
    `SELECT COALESCE(SUM(amount),0) v FROM cash WHERE category='expense' AND created_at BETWEEN ? AND ?`, from, to
  ).v;
  const expenseList = all(
    `SELECT note, amount, created_at FROM cash WHERE category='expense' AND created_at BETWEEN ? AND ? ORDER BY id DESC`, from, to
  );
  const byCategory = all(
    `SELECT COALESCE(CASE WHEN i.device_id IS NOT NULL THEN 'Telefon Cihazı' END, c.name, 'Kategorisiz') name,
       SUM(i.qty) qty, SUM(i.total) revenue, SUM(i.total - i.unit_cost*i.qty) profit
     FROM sale_items i JOIN sales s ON s.id=i.sale_id
     LEFT JOIN products p ON p.id=i.product_id LEFT JOIN categories c ON c.id=p.category_id
     WHERE s.status='done' AND s.created_at BETWEEN ? AND ? GROUP BY 1 ORDER BY revenue DESC`, from, to
  );
  const topProducts = all(
    `SELECT i.name, SUM(i.qty) qty, SUM(i.total) revenue, SUM(i.total - i.unit_cost*i.qty) profit
     FROM sale_items i JOIN sales s ON s.id=i.sale_id
     WHERE s.status='done' AND s.created_at BETWEEN ? AND ? AND i.device_id IS NULL
     GROUP BY i.product_id ORDER BY qty DESC LIMIT 20`, from, to
  );
  const byUser = all(
    `SELECT u.name, COUNT(*) cnt, SUM(s.total) revenue FROM sales s LEFT JOIN users u ON u.id=s.user_id
     WHERE s.status='done' AND s.created_at BETWEEN ? AND ? GROUP BY s.user_id ORDER BY revenue DESC`, from, to
  );
  const daily = all(
    `SELECT d, SUM(sales) sales, SUM(repairs) repairs FROM (
       SELECT date(created_at) d, total sales, 0 repairs FROM sales WHERE status='done' AND created_at BETWEEN ? AND ?
       UNION ALL
       SELECT date(delivered_at) d, 0, final_price FROM repairs WHERE status IN ('delivered','cancelled') AND delivered_at BETWEEN ? AND ?
     ) GROUP BY d ORDER BY d`, from, to, from, to
  );
  const cashByMethod = all(
    `SELECT method, direction, SUM(amount) total FROM cash WHERE created_at BETWEEN ? AND ? GROUP BY method, direction`, from, to
  );
  const cashByCategory = all(
    `SELECT category, direction, SUM(amount) total, COUNT(*) cnt FROM cash WHERE created_at BETWEEN ? AND ? GROUP BY category, direction ORDER BY total DESC`, from, to
  );
  const devicesBought = get(
    `SELECT COUNT(*) cnt, COALESCE(SUM(buy_price),0) total FROM devices WHERE created_at BETWEEN ? AND ?`, from, to
  );
  const salesProfit = r2(sales.revenue - salesCost);
  const repairProfit = r2(repairs.revenue - repairs.parts_cost);
  return {
    from: from.slice(0, 10), to: to.slice(0, 10),
    sales: { count: sales.cnt, revenue: r2(sales.revenue), discount: r2(sales.discount), credit: r2(sales.credit), cost: r2(salesCost), profit: salesProfit },
    split,
    repairs: { count: repairs.cnt, revenue: r2(repairs.revenue), parts_cost: r2(repairs.parts_cost), profit: repairProfit },
    expenses: r2(expenses),
    expense_list: expenseList,
    net_profit: r2(salesProfit + repairProfit - expenses),
    by_category: byCategory,
    top_products: topProducts,
    by_user: byUser,
    daily,
    cash_by_method: cashByMethod,
    cash_by_category: cashByCategory,
    devices_bought: devicesBought,
  };
}, { auth: 'admin' });
