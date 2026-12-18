// Etiket Bas: ürün / telefon seç ya da serbest yaz, yazıyı ve fiyatı istediğin gibi düzelt, toplu bas
import { $, $$, esc, icon, GET, qs, money, num, parseNum, toast, fail, debounce, isAdmin, state } from '../lib.js';
import { renderLabel, printLabels, labelCfg, productLabel, deviceLabel, normCode } from '../labels.js';

const KEY = 'vs_label_queue';
let seq = 0;

export default async function ({ el, actions }) {
  /** queue: [{ k, item:{name,price,code}, adet, from }] */
  let queue = [];
  try { queue = JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch {}
  queue.forEach((q) => (q.k = ++seq));
  const save = () => sessionStorage.setItem(KEY, JSON.stringify(queue.map(({ k, ...r }) => r)));

  actions(isAdmin() ? `<a class="btn" href="#/ayarlar">${icon('settings')}<span class="hide-m">Etiket ayarları</span></a>` : '');
  el.innerHTML = `
    <div class="grid g2 lbl-page">
      <div class="stack">
        <div class="card">
          <div class="card-h"><h3>Ürün / telefon seç</h3></div>
          <div class="card-b stack">
            <div class="search">${icon('search')}<input class="input" data-q placeholder="Ürün adı, telefon modeli, kod (UV001) veya barkod…"></div>
            <div class="muted small">Etiketi okutursan da listeye eklenir.</div>
            <div class="lbl-results" data-res></div>
            <button class="btn" data-allstock>${icon('box')} Stoktaki tüm ürünleri ekle</button>
          </div>
        </div>
        <div class="card">
          <div class="card-h"><h3>Serbest etiket yaz</h3></div>
          <form class="card-b form-grid" data-free autocomplete="off">
            <label class="field full"><span>Etikette yazacak ad</span><input class="input" name="name" placeholder="Örn: iPhone 15 128 GB" required></label>
            <label class="field"><span>Fiyat (TL)</span><input class="input" name="price" inputmode="decimal" placeholder="65000"></label>
            <label class="field"><span>Barkod kodu (isteğe bağlı)</span><input class="input mono" name="code" placeholder="Boş = barkodsuz"></label>
            <div class="full small faint">Serbest etikette yazdığın kod programda bir ürüne bağlı değilse okutunca bir şey bulunmaz. Satılacak ürünler için yukarıdan seç.</div>
            <div class="full"><button class="btn primary" type="submit">${icon('plus')} Listeye ekle</button></div>
          </form>
        </div>
      </div>
      <div class="card lbl-q-card">
        <div class="card-h"><h3>Basılacak etiketler</h3><span class="spacer"></span>
          <button class="btn ghost sm" data-clear>${icon('trash')}<span class="hide-m">Temizle</span></button></div>
        <div class="card-b stack">
          <div class="small muted">Ad ve fiyatı burada değiştirirsen sadece etikete yazar, ürünün kaydı değişmez.</div>
          <div class="lbl-queue" data-queue></div>
        </div>
        <div class="card-b lbl-q-foot row">
          <span class="small faint" data-printer></span><span class="spacer" style="flex:1"></span>
          <button class="btn primary lg" data-print>${icon('print')} <span data-ptext>Yazdır</span></button>
        </div>
      </div>
    </div>`;

  const printer = state.settings.label_printer;
  $('[data-printer]', el).innerHTML = `${icon('print')} ${printer ? esc(printer) : 'Etiket yazıcısı otomatik bulunacak'}`;

  // ---------- Kuyruk ----------
  const cfg = labelCfg();
  const draw = (row, item) => {
    const r = renderLabel(item, cfg);
    const cv = $('canvas', row);
    cv.width = r.width; cv.height = r.height;
    cv.getContext('2d').drawImage(r.canvas, 0, 0);
  };
  const total = () => queue.reduce((s, q) => s + Math.max(0, parseInt(q.adet, 10) || 0), 0);
  const updTotal = () => {
    const n = total();
    $('[data-ptext]', el).textContent = n ? `Yazdır (${num(n)} etiket)` : 'Yazdır';
    $('[data-print]', el).disabled = !n;
  };
  const renderQueue = () => {
    const box = $('[data-queue]', el);
    box.innerHTML = queue.length ? queue.map((q) => `
      <div class="lbl-qrow" data-k="${q.k}">
        <canvas class="lbl-prev"></canvas>
        <div class="lbl-qform">
          <input class="input" data-f="name" value="${esc(q.item.name)}" placeholder="Ad">
          <div class="row">
            <input class="input" data-f="price" inputmode="decimal" value="${esc(q.item.price ?? '')}" placeholder="Fiyat" style="flex:1">
            <input class="input" data-f="adet" type="number" min="0" max="500" value="${esc(q.adet)}" title="Adet" style="width:84px">
            <button class="btn ghost sm icon" data-del title="Listeden çıkar">${icon('x')}</button>
          </div>
          <div class="small faint">${q.item.code ? `<span class="mono">${esc(q.item.code)}</span>` : 'Barkodsuz'}${q.from ? ' · ' + esc(q.from) : ''}</div>
        </div>
      </div>`).join('') : '<div class="empty">Liste boş. Soldan ürün seç ya da serbest etiket yaz.</div>';
    $$('.lbl-qrow', box).forEach((row) => draw(row, queue.find((q) => q.k === +row.dataset.k).item));
    updTotal();
    save();
  };
  const add = (item, adet = 1, from = '') => {
    const same = item.code && queue.find((q) => q.item.code === item.code);
    if (same) { same.adet = Math.min(500, (parseInt(same.adet, 10) || 0) + adet); toast(`${item.name}: adet ${same.adet}`); }
    else queue.push({ k: ++seq, item: { ...item }, adet, from });
    renderQueue();
  };

  const qbox = $('[data-queue]', el);
  const redraw = new Map();
  qbox.addEventListener('input', (e) => {
    const row = e.target.closest('[data-k]');
    if (!row) return;
    const q = queue.find((x) => x.k === +row.dataset.k);
    const f = e.target.dataset.f;
    if (f === 'adet') { q.adet = Math.min(500, Math.max(0, parseInt(e.target.value, 10) || 0)); updTotal(); save(); return; }
    if (f === 'name') q.item.name = e.target.value;
    if (f === 'price') q.item.price = parseNum(e.target.value);
    save();
    clearTimeout(redraw.get(q.k));
    redraw.set(q.k, setTimeout(() => draw(row, q.item), 120));
  });
  qbox.addEventListener('click', (e) => {
    const row = e.target.closest('[data-k]');
    if (row && e.target.closest('[data-del]')) { queue = queue.filter((q) => q.k !== +row.dataset.k); renderQueue(); }
  });
  $('[data-clear]', el).onclick = () => { queue = []; renderQueue(); };

  // ---------- Arama ----------
  let found = [];
  const search = async () => {
    const q = $('[data-q]', el).value.trim();
    const [ps, ds] = await Promise.all([
      GET('/api/products' + qs({ q, limit: 40 })),
      GET('/api/devices' + qs({ q, status: 'stock' })),
    ]);
    found = [
      ...ps.map((p) => ({ type: 'p', id: p.id, item: productLabel(p), sub: p.track_stock ? `stok ${num(p.stock)}` : 'stoksuz', stock: p.track_stock ? p.stock : 0 })),
      ...ds.slice(0, 40).map((d) => ({ type: 'd', id: d.id, item: deviceLabel(d), sub: ['Telefon', d.color, d.imei].filter(Boolean).join(' · '), stock: 1 })),
    ];
    $('[data-res]', el).innerHTML = found.length ? found.map((f, i) => `
      <button class="list-item lbl-hit" data-i="${i}">
        <div class="grow"><div class="strong">${esc(f.item.name)}</div>
          <div class="small muted"><span class="mono">${esc(f.item.code || '—')}</span> · ${money(f.item.price)} · ${esc(f.sub)}</div></div>
        ${icon('plus')}
      </button>`).join('') : `<div class="empty">${q ? 'Bulunamadı' : 'Henüz ürün yok'}</div>`;
  };
  $('[data-q]', el).addEventListener('input', debounce(() => search().catch(fail), 200));
  $('[data-q]', el).addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const c = normCode(e.target.value);
    const hit = found.find((f) => normCode(f.item.code) === c) || (found.length === 1 ? found[0] : null);
    if (hit) { add(hit.item, 1, hit.sub); e.target.value = ''; search().catch(fail); }
  });
  $('[data-res]', el).onclick = (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    const f = found[+b.dataset.i];
    add(f.item, f.type === 'p' && f.stock > 0 ? Math.min(500, Math.ceil(f.stock)) : 1, f.sub);
  };
  $('[data-allstock]', el).onclick = async () => {
    try {
      const ps = (await GET('/api/products' + qs({ limit: 2000 }))).filter((p) => p.track_stock && p.stock > 0 && p.code);
      if (!ps.length) return toast('Stokta ürün yok', 'err');
      for (const p of ps) if (!queue.some((q) => q.item.code === p.code)) queue.push({ k: ++seq, item: productLabel(p), adet: Math.min(500, Math.ceil(p.stock)), from: `stok ${num(p.stock)}` });
      renderQueue();
      toast(`${ps.length} ürün eklendi`);
    } catch (e) { fail(e); }
  };

  // ---------- Serbest etiket ----------
  const free = $('[data-free]', el);
  free.onsubmit = (e) => {
    e.preventDefault();
    const name = free.elements.name.value.trim();
    if (!name) return;
    add({ name, price: parseNum(free.elements.price.value), code: normCode(free.elements.code.value) }, 1, 'Serbest');
    free.reset();
    free.elements.name.focus();
  };

  // ---------- Okutma: bu sayfada etiketi okutunca listeye ekle ----------
  const onScan = async (e) => {
    e.preventDefault();
    try {
      const r = await GET('/api/scan/' + encodeURIComponent(e.detail.code));
      if (r.type === 'product') add(productLabel(r.item), 1, r.item.track_stock ? `stok ${num(r.item.stock)}` : '');
      else add(deviceLabel(r.item), 1, 'Telefon');
    } catch (err) { fail(err); }
  };
  window.addEventListener('vs:scan', onScan);

  // ---------- Yazdır ----------
  const pbtn = $('[data-print]', el);
  pbtn.onclick = async () => {
    const list = queue.filter((q) => q.adet > 0 && String(q.item.name || '').trim());
    if (!list.length) return toast('Basılacak etiket yok', 'err');
    pbtn.disabled = true;
    try {
      const n = await printLabels(list.map((q) => ({ item: q.item, adet: q.adet })));
      toast(`${n} etiket yazıcıya gönderildi`);
      if (!state.settings.label_printer) GET('/api/settings').then((s) => (state.settings = s)).catch(() => {});
    } catch (err) { fail(err); }
    updTotal();
  };

  renderQueue();
  search().catch(fail);
  setTimeout(() => $('[data-q]', el).focus(), 50);
  return () => window.removeEventListener('vs:scan', onScan);
}
