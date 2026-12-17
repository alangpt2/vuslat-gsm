import {
  $, $$, esc, icon, GET, POST, qs, money, num, parseNum, r2, toast, fail, modal, state, saleNo, debounce,
} from '../lib.js';
import { customerPicker } from '../components.js';
import { printSale } from '../print.js';
import { SCAN_ADD_KEY } from '../scan.js';
import { normCode } from '../labels.js';

const CART_KEY = 'vs_cart';

export default async function ({ el, actions }) {
  let products = await GET('/api/products?limit=2000');
  let devices = [];
  let tab = 'products';
  let cat = '';
  let cart = [];
  let discount = 0;
  let payMode = 'cash';
  try { const saved = JSON.parse(sessionStorage.getItem(CART_KEY) || 'null'); if (saved) ({ cart, discount, payMode } = saved); } catch {}
  const save = () => sessionStorage.setItem(CART_KEY, JSON.stringify({ cart, discount, payMode }));

  actions(`<a class="btn" href="#/satislar">${icon('receipt')}<span class="hide-m">Satış Geçmişi</span></a>`);

  el.innerHTML = `
    <div class="pos">
      <div class="stack">
        <div class="card card-b" style="padding:14px">
          <div class="row nowrap">
            <div class="search" style="flex:1">${icon('search')}<input class="input lg" data-q placeholder="Ürün adı, model veya barkod… (Enter ile ekle)" autocomplete="off"></div>
          </div>
          <div class="row mt" style="margin-top:12px">
            <div class="seg" data-tabs>
              <button data-t="products" class="on">${icon('box')} Ürünler</button>
              <button data-t="devices">${icon('phone')} Telefon Cihazları</button>
            </div>
          </div>
          <div class="chips" data-cats style="margin-top:12px"></div>
        </div>
        <div class="pos-products" data-grid></div>
      </div>

      <div class="card cart">
        <div class="card-h"><h3>Sepet</h3><span class="badge b-purple plain" data-count>0</span><div class="spacer"></div>
          <button class="btn ghost sm danger" data-clear>${icon('trash')} Temizle</button></div>
        <div class="cart-items" data-items></div>
        <div class="cart-sum">
          <div data-cust></div>
          <div class="sum-row"><span class="muted">Ara toplam</span><span data-sub>0</span></div>
          <div class="sum-row"><span class="muted">İndirim</span><input class="input money" data-disc style="width:120px;height:32px" placeholder="0,00"></div>
          <div class="sum-row"><span class="strong">TOPLAM</span><span class="sum-total" data-total>0</span></div>
          <div class="seg" data-pay style="width:100%;justify-content:space-between">
            <button data-m="cash">Nakit</button><button data-m="card">Kart</button><button data-m="transfer">Havale</button>
            <button data-m="split">Parçalı</button><button data-m="credit">Veresiye</button>
          </div>
          <div data-paybox></div>
          <button class="btn success lg" data-done style="width:100%">${icon('check')} Satışı Tamamla</button>
        </div>
      </div>
    </div>`;

  const q = $('[data-q]', el);
  const grid = $('[data-grid]', el);
  const disc = $('[data-disc]', el);
  if (discount) disc.value = String(discount).replace('.', ',');
  const picker = customerPicker($('[data-cust]', el), { label: 'Müşteri (isteğe bağlı)', onChange: () => renderPay() });

  // ---------- Ürün ızgarası ----------
  const renderCats = () => {
    const box = $('[data-cats]', el);
    if (tab !== 'products') { box.innerHTML = ''; return; }
    const used = new Set(products.map((p) => p.category_id));
    box.innerHTML = [`<button class="chip ${!cat ? 'on' : ''}" data-c="">Tümü</button>`,
      ...state.categories.filter((c) => used.has(c.id)).map((c) => `<button class="chip ${String(cat) === String(c.id) ? 'on' : ''}" data-c="${c.id}">${esc(c.name)}</button>`)].join('');
  };
  const match = (text, term) => term.split(/\s+/).every((t) => text.includes(t));
  const filtered = () => {
    const term = q.value.trim().toLocaleLowerCase('tr');
    if (tab === 'devices') {
      return devices.filter((d) => !term || match(`${d.brand} ${d.model} ${d.imei || ''} ${d.color || ''} ${d.storage || ''}`.toLocaleLowerCase('tr'), term));
    }
    return products.filter((p) => (!cat || String(p.category_id) === String(cat)) &&
      (!term || p.barcode === q.value.trim() || (p.code && p.code === normCode(q.value)) || match(`${p.name} ${p.brand || ''} ${p.model || ''} ${p.category_name || ''}`.toLocaleLowerCase('tr'), term)));
  };
  const renderGrid = () => {
    const list = filtered().slice(0, 120);
    if (!list.length) {
      grid.innerHTML = `<div class="card" style="grid-column:1/-1"><div class="empty">${tab === 'devices' ? 'Stokta satılabilir cihaz yok. <a href="#/cihazlar">Cihaz ekle →</a>' : 'Ürün bulunamadı. <a href="#/stok">Ürün ekle →</a>'}</div></div>`;
      return;
    }
    grid.innerHTML = list.map((it) => tab === 'devices'
      ? `<button class="pcard device" data-d="${it.id}">
          <span class="ct">${it.condition === 'used' ? '2. El' : 'Sıfır'}${it.grade ? ' · ' + esc(it.grade) : ''}</span>
          <span class="nm">${esc(it.brand)} ${esc(it.model)} ${esc(it.storage || '')}</span>
          <span class="ct mono">${esc(it.imei || '')}</span>
          <span class="bt"><span class="pr">${money(it.sell_price)}</span><span class="st">${esc(it.color || '')}</span></span></button>`
      : `<button class="pcard" data-p="${it.id}">
          <span class="ct">${esc(it.category_name || '')}</span>
          <span class="nm">${esc(it.name)}</span>
          <span class="bt"><span class="pr">${money(it.sell_price)}</span>
          ${it.track_stock ? `<span class="st ${it.stock <= it.min_stock ? 'low' : ''}">${num(it.stock)} adet</span>` : '<span class="st">∞</span>'}</span></button>`).join('');
  };

  const flashCard = (sel) => {
    const c = grid.querySelector(sel);
    if (!c) return;
    c.classList.remove('added');
    void c.offsetWidth;
    c.classList.add('added');
  };

  // ---------- Sepet ----------
  const subtotal = () => r2(cart.reduce((s, l) => s + l.qty * l.unit_price, 0));
  const total = () => r2(Math.max(0, subtotal() - discount));

  const addProduct = (p) => {
    const ex = cart.find((l) => l.product_id === p.id);
    if (ex) ex.qty += 1;
    else cart.push({ key: 'p' + p.id, product_id: p.id, name: p.name, qty: 1, unit_price: p.sell_price, stock: p.stock, track: !!p.track_stock });
    if (!p.sell_price) toast(`${p.name} için fiyat girilmemiş, sepette fiyatı yazın`, 'err');
    else window.dispatchEvent(new Event('vs:added'));
    flashCard(`[data-p="${p.id}"]`);
    renderCart(p.id);
  };
  const addDevice = (d) => {
    if (cart.some((l) => l.device_id === d.id)) return toast('Bu cihaz zaten sepette', 'err');
    window.dispatchEvent(new Event('vs:added'));
    flashCard(`[data-d="${d.id}"]`);
    cart.push({ key: 'd' + d.id, device_id: d.id, name: `${d.condition === 'used' ? '2.El ' : ''}${d.brand} ${d.model} ${d.storage || ''}`.trim(), sub: d.imei ? 'IMEI: ' + d.imei : '', qty: 1, unit_price: d.sell_price });
    renderCart();
  };

  const renderCart = (flashId) => {
    const box = $('[data-items]', el);
    $('[data-count]', el).textContent = cart.length;
    box.innerHTML = cart.length ? cart.map((l, i) => `
      <div class="cart-line" data-i="${i}">
        <div><div class="nm">${esc(l.name)}</div>${l.sub ? `<div class="small faint mono">${esc(l.sub)}</div>` : ''}
          ${l.track && l.qty > l.stock ? `<div class="small red">Stokta ${num(l.stock)} adet görünüyor</div>` : ''}</div>
        <div class="strong right">${money(l.qty * l.unit_price)}</div>
        <div class="ctl">
          ${l.device_id ? '<span class="small muted" style="width:104px">1 adet</span>' : `<div class="qty"><button data-dec>−</button><input data-qty value="${num(l.qty)}" inputmode="decimal"><button data-inc>+</button></div>`}
          <span class="small faint">×</span>
          <input class="input money" data-price value="${String(l.unit_price).replace('.', ',')}" inputmode="decimal" style="flex:1">
          <button class="btn ghost sm icon" data-rm title="Çıkar">${icon('x')}</button>
        </div>
      </div>`).join('')
      : `<div class="empty">${icon('cart')}<div>Sepet boş</div><div class="small">Soldan ürün seçin veya barkod okutun</div></div>`;
    if (flashId) box.querySelector(`[data-i="${cart.findIndex((l) => l.product_id === flashId)}"]`)?.scrollIntoView({ block: 'nearest' });
    renderTotals();
    save();
  };

  const renderTotals = () => {
    $('[data-sub]', el).textContent = money(subtotal());
    $('[data-total]', el).textContent = money(total());
    renderPay();
  };

  const renderPay = () => {
    $$('[data-pay] button', el).forEach((b) => b.classList.toggle('on', b.dataset.m === payMode));
    const box = $('[data-paybox]', el);
    const t = total();
    if (payMode === 'cash') {
      const prev = $('[data-given]', box)?.value || '';
      box.innerHTML = `<div class="row nowrap"><input class="input money" data-given placeholder="Alınan para (para üstü için)" value="${esc(prev)}" inputmode="decimal"><span class="strong nowrap" data-change></span></div>`;
      const g = $('[data-given]', box);
      const upd = () => { const v = parseNum(g.value); $('[data-change]', box).innerHTML = v > t ? `Para üstü: <span class="green">${money(v - t)}</span>` : ''; };
      g.oninput = upd; upd();
    } else if (payMode === 'split') {
      const prev = {};
      $$('[data-split]', box).forEach((i) => (prev[i.dataset.split] = i.value));
      box.innerHTML = `<div class="pay-grid">
        ${[['cash', 'Nakit'], ['card', 'Kart'], ['transfer', 'Havale']].map(([k, l]) => `<label class="field"><span>${l}</span><input class="input money" data-split="${k}" value="${esc(prev[k] || '')}" inputmode="decimal" placeholder="0,00"></label>`).join('')}
        </div><div class="small strong" data-rem style="margin-top:6px"></div>`;
      const upd = () => {
        const paid = $$('[data-split]', box).reduce((s, i) => s + parseNum(i.value), 0);
        const rem = r2(t - paid);
        $('[data-rem]', box).innerHTML = rem > 0
          ? `<span class="red">Kalan ${money(rem)} müşterinin hesabına (veresiye) yazılacak</span>`
          : rem < 0 ? `<span class="red">Fazla ödeme: ${money(-rem)}</span>` : '<span class="green">Ödeme tamam</span>';
      };
      $$('[data-split]', box).forEach((i) => (i.oninput = upd)); upd();
    } else if (payMode === 'credit') {
      box.innerHTML = `<div class="small ${picker.value() ? 'amber' : 'red'} strong">${picker.value() ? `Tutarın tamamı (${money(t)}) müşterinin hesabına yazılacak.` : 'Veresiye için yukarıdan müşteri seçin.'}</div>`;
    } else {
      box.innerHTML = `<div class="small muted">Tutarın tamamı ${payMode === 'card' ? 'kart' : 'havale/EFT'} ile alınacak.</div>`;
    }
  };

  const payments = () => {
    const t = total();
    if (payMode === 'cash') return { cash: t };
    if (payMode === 'card') return { card: t };
    if (payMode === 'transfer') return { transfer: t };
    if (payMode === 'credit') return {};
    const o = {};
    $$('[data-split]', el).forEach((i) => (o[i.dataset.split] = parseNum(i.value)));
    return o;
  };

  const complete = async () => {
    if (!cart.length) return toast('Sepet boş', 'err');
    const btn = $('[data-done]', el);
    const cust = picker.value();
    const body = {
      items: cart.map((l) => l.device_id ? { device_id: l.device_id, unit_price: l.unit_price } : { product_id: l.product_id, qty: l.qty, unit_price: l.unit_price }),
      discount, payments: payments(),
      customer_id: cust?.customer_id, customer: cust?.customer_id ? undefined : cust?.customer,
    };
    const saleTotal = total();
    btn.disabled = true;
    try {
      const { id } = await POST('/api/sales', body);
      window.dispatchEvent(new Event('vs:celebrate'));
      cart = []; discount = 0; disc.value = ''; payMode = 'cash';
      picker.set(null);
      sessionStorage.removeItem(CART_KEY);
      renderCart();
      [products, devices] = await Promise.all([GET('/api/products?limit=2000'), tab === 'devices' ? GET('/api/devices?status=stock') : Promise.resolve([])]);
      renderGrid();
      const m = modal({
        title: 'Satış tamamlandı', size: 'sm',
        body: `<div class="center"><div class="stat" style="justify-content:center"><div class="ic green">${icon('check')}</div></div>
          <div class="sum-total">${money(saleTotal)}</div>
          <div class="muted">Fiş No: <b class="mono">${saleNo(id)}</b></div></div>`,
        footer: `<button class="btn" data-print>${icon('print')} Fiş Yazdır</button><button class="btn primary" data-new>Yeni Satış</button>`,
      });
      $('[data-print]', m.el).onclick = async () => printSale(await GET(`/api/sales/${id}`));
      $('[data-new]', m.el).onclick = () => { m.close(); q.focus(); };
      $('[data-new]', m.el).focus();
    } catch (e) { fail(e); }
    finally { btn.disabled = false; }
  };

  // ---------- Olaylar ----------
  q.addEventListener('input', debounce(renderGrid, 120));
  // Barkod / etiket kodu / IMEI ile ekle. true: bulundu ve eklendi
  const addByCode = async (code) => {
    const nc = normCode(code);
    const local = products.find((p) => (p.code && p.code === nc) || (p.barcode && p.barcode === code.trim()));
    if (local) { addProduct(local); return true; }
    let r;
    try { r = await GET(`/api/scan/${encodeURIComponent(code.trim())}`); } catch { return false; }
    if (r.type === 'device') {
      if (r.item.status !== 'stock') { toast(`${r.item.brand} ${r.item.model} daha önce satılmış`, 'err'); return true; }
      addDevice(r.item); return true;
    }
    if (r.type === 'product') {
      if (!r.item.active) { toast(`${r.item.name} pasif ürün`, 'err'); return true; }
      products = await GET('/api/products?limit=2000');
      addProduct(products.find((p) => p.id === r.item.id) || r.item); return true;
    }
    return false;
  };
  q.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const code = q.value.trim();
    if (!code) return;
    const list = filtered();
    if (tab === 'products') {
      const nc = normCode(code);
      const byCode = products.find((p) => (p.barcode && p.barcode === code) || (p.code && p.code === nc));
      const pick = byCode || (list.length === 1 ? list[0] : null);
      if (pick) { addProduct(pick); q.value = ''; renderGrid(); return; }
      if (list.length) return;
    } else if (list.length === 1) { addDevice(list[0]); q.value = ''; renderGrid(); return; }
    if (await addByCode(code)) { q.value = ''; renderGrid(); }
    else toast('Ürün bulunamadı', 'err');
  });
  // Arama kutusu dışındayken okutulan kodlar (scan.js) → direkt sepete
  const onScan = async (e) => {
    e.preventDefault();
    if (!(await addByCode(e.detail.code))) toast(`"${e.detail.code}" kodlu ürün bulunamadı`, 'err');
    q.focus();
  };
  // Okutma kartındaki "Satışa Ekle"
  const takePending = async () => {
    let p;
    try { p = JSON.parse(sessionStorage.getItem(SCAN_ADD_KEY) || 'null'); } catch {}
    sessionStorage.removeItem(SCAN_ADD_KEY);
    if (!p) return;
    try {
      if (p.type === 'device') {
        const d = await GET(`/api/devices/${p.id}`);
        if (d.status === 'stock') addDevice(d); else toast('Bu cihaz daha önce satılmış', 'err');
      } else {
        const prod = products.find((x) => x.id === p.id) || await GET(`/api/products/${p.id}`);
        addProduct(prod);
      }
    } catch (err) { fail(err); }
  };
  window.addEventListener('vs:scan', onScan);
  window.addEventListener('vs:scan-add', takePending);
  $('[data-tabs]', el).onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    tab = b.dataset.t;
    $$('[data-tabs] button', el).forEach((x) => x.classList.toggle('on', x === b));
    if (tab === 'devices') devices = await GET('/api/devices?status=stock');
    renderCats(); renderGrid(); q.focus();
  };
  $('[data-cats]', el).onclick = (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    cat = b.dataset.c; renderCats(); renderGrid();
  };
  grid.onclick = (e) => {
    const p = e.target.closest('[data-p]');
    const d = e.target.closest('[data-d]');
    if (p) addProduct(products.find((x) => x.id === +p.dataset.p));
    if (d) addDevice(devices.find((x) => x.id === +d.dataset.d));
  };
  const items = $('[data-items]', el);
  items.onclick = (e) => {
    const line = e.target.closest('[data-i]');
    if (!line) return;
    const l = cart[+line.dataset.i];
    if (e.target.closest('[data-inc]')) { l.qty += 1; renderCart(); }
    else if (e.target.closest('[data-dec]')) { l.qty = Math.max(1, l.qty - 1); renderCart(); }
    else if (e.target.closest('[data-rm]')) { cart.splice(+line.dataset.i, 1); renderCart(); }
  };
  items.addEventListener('change', (e) => {
    const line = e.target.closest('[data-i]');
    if (!line) return;
    const l = cart[+line.dataset.i];
    if (e.target.matches('[data-qty]')) l.qty = Math.max(0.01, parseNum(e.target.value) || 1);
    if (e.target.matches('[data-price]')) l.unit_price = Math.max(0, r2(parseNum(e.target.value)));
    renderCart();
  });
  disc.addEventListener('input', () => { discount = Math.min(subtotal(), r2(parseNum(disc.value))); renderTotals(); save(); });
  $('[data-pay]', el).onclick = (e) => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    payMode = b.dataset.m; renderPay(); save();
  };
  $('[data-clear]', el).onclick = () => { cart = []; discount = 0; disc.value = ''; renderCart(); };
  $('[data-done]', el).onclick = complete;

  renderCats(); renderGrid(); renderCart();
  q.focus();
  takePending();
  return () => {
    window.removeEventListener('vs:scan', onScan);
    window.removeEventListener('vs:scan-add', takePending);
  };
}
