import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const DATA_DIR = process.env.VUSLAT_DATA_DIR || path.join(ROOT, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
export const DB_PATH = path.join(DATA_DIR, 'vuslat.db');

export const db = new DatabaseSync(DB_PATH);
db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;`);

const NOW = `(datetime('now','localtime'))`;

db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff' CHECK(role IN ('admin','staff')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT ${NOW}
);
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT ${NOW},
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS categories(
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS products(
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category_id INTEGER REFERENCES categories(id),
  brand TEXT,
  model TEXT,
  barcode TEXT,
  buy_price REAL NOT NULL DEFAULT 0,
  sell_price REAL NOT NULL DEFAULT 0,
  stock REAL NOT NULL DEFAULT 0,
  min_stock REAL NOT NULL DEFAULT 0,
  track_stock INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT ${NOW},
  updated_at TEXT NOT NULL DEFAULT ${NOW}
);
CREATE INDEX IF NOT EXISTS ix_products_barcode ON products(barcode);
CREATE INDEX IF NOT EXISTS ix_products_category ON products(category_id);

CREATE TABLE IF NOT EXISTS stock_movements(
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id),
  qty REAL NOT NULL,
  type TEXT NOT NULL,
  ref_type TEXT, ref_id INTEGER,
  note TEXT,
  user_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT ${NOW}
);
CREATE INDEX IF NOT EXISTS ix_stockmov_product ON stock_movements(product_id);

CREATE TABLE IF NOT EXISTS customers(
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  tc_no TEXT,
  address TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT ${NOW}
);
CREATE INDEX IF NOT EXISTS ix_customers_phone ON customers(phone);

CREATE TABLE IF NOT EXISTS suppliers(
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  contact TEXT,
  address TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT ${NOW}
);

-- Cari hareketler. amount > 0: borç artar (müşteri bize borçlu / biz tedarikçiye borçluyuz)
CREATE TABLE IF NOT EXISTS ledger(
  id INTEGER PRIMARY KEY,
  party_type TEXT NOT NULL CHECK(party_type IN ('customer','supplier')),
  party_id INTEGER NOT NULL,
  amount REAL NOT NULL,
  type TEXT NOT NULL,
  ref_type TEXT, ref_id INTEGER,
  note TEXT,
  user_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT ${NOW}
);
CREATE INDEX IF NOT EXISTS ix_ledger_party ON ledger(party_type, party_id);

-- Kasa hareketleri
CREATE TABLE IF NOT EXISTS cash(
  id INTEGER PRIMARY KEY,
  direction TEXT NOT NULL CHECK(direction IN ('in','out')),
  method TEXT NOT NULL CHECK(method IN ('cash','card','transfer')),
  amount REAL NOT NULL CHECK(amount > 0),
  category TEXT NOT NULL,
  ref_type TEXT, ref_id INTEGER,
  party_type TEXT, party_id INTEGER,
  note TEXT,
  user_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT ${NOW}
);
CREATE INDEX IF NOT EXISTS ix_cash_date ON cash(created_at);
CREATE INDEX IF NOT EXISTS ix_cash_ref ON cash(ref_type, ref_id);

CREATE TABLE IF NOT EXISTS sales(
  id INTEGER PRIMARY KEY,
  customer_id INTEGER REFERENCES customers(id),
  user_id INTEGER REFERENCES users(id),
  subtotal REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  paid_cash REAL NOT NULL DEFAULT 0,
  paid_card REAL NOT NULL DEFAULT 0,
  paid_transfer REAL NOT NULL DEFAULT 0,
  credit REAL NOT NULL DEFAULT 0,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'done' CHECK(status IN ('done','cancelled')),
  cancelled_at TEXT, cancelled_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT ${NOW}
);
CREATE INDEX IF NOT EXISTS ix_sales_date ON sales(created_at);

CREATE TABLE IF NOT EXISTS sale_items(
  id INTEGER PRIMARY KEY,
  sale_id INTEGER NOT NULL REFERENCES sales(id),
  product_id INTEGER REFERENCES products(id),
  device_id INTEGER REFERENCES devices(id),
  name TEXT NOT NULL,
  qty REAL NOT NULL,
  unit_price REAL NOT NULL,
  unit_cost REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_saleitems_sale ON sale_items(sale_id);

CREATE TABLE IF NOT EXISTS purchases(
  id INTEGER PRIMARY KEY,
  supplier_id INTEGER REFERENCES suppliers(id),
  user_id INTEGER REFERENCES users(id),
  total REAL NOT NULL DEFAULT 0,
  paid REAL NOT NULL DEFAULT 0,
  method TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT ${NOW}
);
CREATE TABLE IF NOT EXISTS purchase_items(
  id INTEGER PRIMARY KEY,
  purchase_id INTEGER NOT NULL REFERENCES purchases(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  name TEXT NOT NULL,
  qty REAL NOT NULL,
  unit_cost REAL NOT NULL,
  total REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS devices(
  id INTEGER PRIMARY KEY,
  condition TEXT NOT NULL CHECK(condition IN ('new','used')),
  brand TEXT NOT NULL,
  model TEXT NOT NULL,
  imei TEXT,
  imei2 TEXT,
  color TEXT,
  storage TEXT,
  battery_health TEXT,
  grade TEXT,
  accessories TEXT,
  buy_price REAL NOT NULL DEFAULT 0,
  sell_price REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'stock' CHECK(status IN ('stock','sold')),
  source TEXT NOT NULL CHECK(source IN ('customer','supplier')),
  supplier_id INTEGER REFERENCES suppliers(id),
  seller_customer_id INTEGER REFERENCES customers(id),
  buyer_customer_id INTEGER REFERENCES customers(id),
  sale_id INTEGER REFERENCES sales(id),
  notes TEXT,
  user_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT ${NOW},
  sold_at TEXT
);
CREATE INDEX IF NOT EXISTS ix_devices_imei ON devices(imei);

CREATE TABLE IF NOT EXISTS repairs(
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  brand TEXT,
  model TEXT NOT NULL,
  imei TEXT,
  color TEXT,
  passcode TEXT,
  accessories TEXT,
  complaint TEXT NOT NULL,
  pre_damage TEXT,
  diagnosis TEXT,
  estimated_price REAL NOT NULL DEFAULT 0,
  final_price REAL,
  paid REAL NOT NULL DEFAULT 0,
  credit REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'received',
  technician_id INTEGER REFERENCES users(id),
  warranty_days INTEGER NOT NULL DEFAULT 0,
  promised_date TEXT,
  notes TEXT,
  user_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT ${NOW},
  updated_at TEXT NOT NULL DEFAULT ${NOW},
  ready_at TEXT,
  delivered_at TEXT
);
CREATE INDEX IF NOT EXISTS ix_repairs_status ON repairs(status);

CREATE TABLE IF NOT EXISTS repair_parts(
  id INTEGER PRIMARY KEY,
  repair_id INTEGER NOT NULL REFERENCES repairs(id),
  product_id INTEGER REFERENCES products(id),
  name TEXT NOT NULL,
  qty REAL NOT NULL,
  unit_cost REAL NOT NULL DEFAULT 0,
  user_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT ${NOW}
);
CREATE TABLE IF NOT EXISTS repair_logs(
  id INTEGER PRIMARY KEY,
  repair_id INTEGER NOT NULL REFERENCES repairs(id),
  status TEXT,
  note TEXT,
  user_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT ${NOW}
);
`);

// ---------- Yardımcılar ----------
const clean = (params) =>
  params.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));

export const all = (sql, ...p) => db.prepare(sql).all(...clean(p));
export const get = (sql, ...p) => db.prepare(sql).get(...clean(p));
export const run = (sql, ...p) => {
  const r = db.prepare(sql).run(...clean(p));
  return { changes: Number(r.changes), id: Number(r.lastInsertRowid) };
};

let depth = 0;
export function tx(fn) {
  if (depth > 0) return fn();
  db.exec('BEGIN IMMEDIATE');
  depth++;
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    depth--;
  }
}

export function getSetting(key, def = null) {
  const r = get('SELECT value FROM settings WHERE key=?', key);
  return r ? r.value : def;
}
export function setSetting(key, value) {
  run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, value == null ? null : String(value));
}

// ---------- Veritabanı göçleri (sürüm yükseltmeleri) ----------
// KURAL: Göçler yalnızca EKLER (yeni tablo / sütun / indeks / varsayılan ayar).
// Asla tablo silmez, sütun kaldırmaz, veri silmez. Böylece güncelleme veya geri dönüş
// sırasında dükkan verisi kaybolmaz. Yeni göçü listenin SONUNA, bir sonraki numarayla ekleyin.
export function addColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}
const MIGRATIONS = [
  // Örnek: { v: 2, up: () => addColumn('products', 'image', 'TEXT') },
  // v2: barkod etiket sistemi — ürün ve cihazlara dükkanın kendi kodu (UV001…)
  { v: 2, up: () => {
    addColumn('products', 'code', 'TEXT');
    addColumn('devices', 'code', 'TEXT');
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS ux_products_code ON products(code);
             CREATE UNIQUE INDEX IF NOT EXISTS ux_devices_code ON devices(code);`);
  } },
];
export const SCHEMA_VERSION = MIGRATIONS.reduce((m, x) => Math.max(m, x.v), 1);

function migrate() {
  let v = db.prepare('PRAGMA user_version').get().user_version;
  if (v === 0) { db.exec('PRAGMA user_version = 1'); v = 1; }
  for (const m of MIGRATIONS.sort((a, b) => a.v - b.v)) {
    if (m.v <= v) continue;
    db.exec('BEGIN IMMEDIATE');
    try {
      m.up();
      db.exec(`PRAGMA user_version = ${m.v}`);
      db.exec('COMMIT');
      v = m.v;
    } catch (e) {
      db.exec('ROLLBACK');
      throw new Error(`Veritabanı güncellemesi (${m.v}) başarısız: ${e.message}`);
    }
  }
}
migrate();

// ---------- İlk kurulum verileri ----------
const DEFAULT_SETTINGS = {
  shop_name: 'Vuslat GSM',
  shop_subtitle: 'Telefon · Aksesuar · Teknik Servis',
  shop_phone: '',
  shop_address: '',
  receipt_footer: 'Bizi tercih ettiğiniz için teşekkür ederiz.',
  service_terms:
    '1. Cihazınız arıza tespiti için teslim alınmıştır. Onayınız alınmadan ücretli işlem yapılmaz.\n' +
    '2. Teslim alınan cihazdaki veri kaybından servisimiz sorumlu değildir. Lütfen yedeğinizi alınız.\n' +
    '3. Sıvı temaslı, darbe görmüş veya başka serviste açılmış cihazlarda işlem sırasında ek arızalar oluşabilir.\n' +
    '4. Hazır olduğu bildirilen ve 90 gün içinde teslim alınmayan cihazlardan servisimiz sorumlu değildir.\n' +
    '5. Cihaz bu fiş ile teslim edilir. Lütfen fişinizi saklayınız.',
  wa_ready_template:
    'Merhaba {musteri}, {cihaz} cihazınızın işlemi tamamlanmıştır. Servis No: {servisNo}. Ücret: {tutar}. Teslim almak için mağazamıza bekleriz. {dukkan}',
  wa_received_template:
    'Merhaba {musteri}, {cihaz} cihazınız servisimize teslim alınmıştır. Servis No: {servisNo}. Durum hakkında sizi bilgilendireceğiz. {dukkan}',
  default_warranty_days: '30',
  print_size: 'a5',
  backup_dir: '',
  backup_keep: '30',
  // Barkod etiketi (Xprinter XP-480B, TSPL)
  label_printer: '',
  label_method: 'raw',
  label_width: '60',
  label_height: '40',
  label_gap: '2',
  label_header: 'DSN TEKNOLOJİ',
  label_prefix: 'UV',
  label_digits: '3',
  label_next_no: '1',
  label_density: '8',
  label_speed: '4',
  label_offset_x: '0',
  label_offset_y: '0',
  label_flip: '0',
  label_invert: '0',
  label_thousands: '0',
  label_upper: '1',
};

function seed() {
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    run('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)', k, v);
  }
  const c = get('SELECT COUNT(*) n FROM categories').n;
  if (c === 0) {
    const cats = [
      'Kırılmaz Cam', 'Makine Kesim Cam', 'Kılıf', 'Şarj Aleti', 'Kablo', 'Powerbank',
      'Kulaklık', 'Araç Aksesuarı', 'Hafıza Kartı / USB', 'Yedek Parça', 'Hizmet', 'Diğer',
    ];
    // Sadece boş kategori başlıkları; ürün, fiyat ve stokları kullanıcı kendisi girer
    cats.forEach((name, i) => run('INSERT INTO categories(name, sort) VALUES(?,?)', name, i));
  }
}
seed();
