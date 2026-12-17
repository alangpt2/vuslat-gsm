import {
  $, esc, icon, GET, POST, PUT, qs, money, num, fmtDate, isAdmin, state, toast, fail, formModal, modal, field, inp,
  moneyInp, area, sel, parseNum, emptyRow, debounce, downloadCSV, STOCK_TYPE,
} from '../lib.js';
import { loadCategories } from '../components.js';
import { labelDialog, productLabel } from '../labels.js';

export default async function ({ el, actions, query }) {
  const admin = isAdmin();
  actions(`<button class="btn" data-csv>${icon('download')}<span class="hide-m">Excel</span></button>
    ${admin ? `<button class="btn" data-cats>${icon('tag')}<span class="hide-m">Kategoriler</span></button>
    <button class="btn primary" data-new>${icon('plus')} Yeni Ürün</button>` : ''}`);
  let cat = '';
  let low = query.az === '1';
  let rows = [];
  el.innerHTML = `
    <div class="card card-b" style="padding:14px">
      <div class="row">
        <div class="search" style="flex:1;min-width:220px">${icon('search')}<input class="input" data-q placeholder="Ürün adı, marka, model veya barkod…"></div>
        <select class="input" data-cat style="width:200px"></select>
        <label class="check"><input type="checkbox" data-low ${low ? 'checked' : ''}> Sadece kritik stok</label>
      </div>
    </div>
    <div class="card mt"><div class="table-wrap"><table class="t">
      <thead><tr><th>Ürün</th><th class="hide-m">Kategori</th>${admin ? '<th class="num hide-m">Alış</th>' : ''}<th class="num">Satış</th><th class="num">Stok</th><th></th></tr></thead>
      <tbody data-rows></tbody>
      <tfoot data-foot></tfoot></table></div></div>`;

  const fillCats = () => {
    $('[data-cat]', el).innerHTML = `<option value="">Tüm kategoriler</option>` +
      state.categories.map((c) => `<option value="${c.id}" ${String(cat) === String(c.id) ? 'selected' : ''}>${esc(c.name)} (${c.product_count})</option>`).join('');
  };
  const load = async () => {
    rows = await GET('/api/products' + qs({ q: $('[data-q]', el).value.trim(), category: cat, low: low ? '1' : '' }));
    $('[data-rows]', el).innerHTML = rows.length ? rows.map((p) => `
      <tr class="click" data-id="${p.id}">
        <td><div class="strong">${esc(p.name)}</div><div class="sub">${[p.code && `Kod: ${p.code}`, p.brand, p.model, p.barcode && `Barkod: ${p.barcode}`].filter(Boolean).map(esc).join(' · ')}</div></td>
        <td class="hide-m">${esc(p.category_name || '—')}</td>
        ${admin ? `<td class="num hide-m faint">${money(p.buy_price)}</td>` : ''}
        <td class="num strong">${p.sell_price ? money(p.sell_price) : '<span class="red">Fiyat yok</span>'}</td>
        <td class="num">${p.track_stock ? `<span class="badge ${p.stock <= 0 ? 'b-red' : p.stock <= p.min_stock ? 'b-amber' : 'b-green'} plain">${num(p.stock)}</span>` : '<span class="faint">Stoksuz</span>'}</td>
        <td class="right nowrap"><button class="btn ghost sm" data-lbl="${p.id}" title="Barkod etiketi bas">${icon('tag')}<span class="hide-m">Etiket</span></button>
          ${admin && p.track_stock ? `<button class="btn ghost sm" data-adj="${p.id}" title="Stok düzelt / sayım">${icon('edit')}<span class="hide-m">Stok</span></button>` : ''}</td>
      </tr>`).join('') : emptyRow(6, 'Ürün bulunamadı');
    if (admin) {
      const val = rows.reduce((s, p) => s + (p.track_stock && p.stock > 0 ? p.stock * p.buy_price : 0), 0);
      const sval = rows.reduce((s, p) => s + (p.track_stock && p.stock > 0 ? p.stock * p.sell_price : 0), 0);
      $('[data-foot]', el).innerHTML = rows.length ? `<tr><td colspan="6"><div class="row" style="justify-content:space-between">
        <span>${rows.length} ürün</span><span>Stok maliyeti: ${money(val)} · Satış değeri: ${money(sval)}</span></div></td></tr>` : '';
    }
  };

  fillCats();
  $('[data-q]', el).addEventListener('input', debounce(load, 200));
  $('[data-cat]', el).onchange = (e) => { cat = e.target.value; load(); };
  $('[data-low]', el).onchange = (e) => { low = e.target.checked; load(); };
  $('[data-rows]', el).onclick = (e) => {
    const adj = e.target.closest('[data-adj]');
    if (adj) return adjustStock(rows.find((p) => p.id === +adj.dataset.adj), load);
    const lbl = e.target.closest('[data-lbl]');
    if (lbl) return printProductLabels(rows.find((p) => p.id === +lbl.dataset.lbl));
    const tr = e.target.closest('[data-id]');
    if (tr) showProduct(+tr.dataset.id, load);
  };
  $('[data-new]')?.addEventListener('click', () => productForm(null, async (id) => {
    await loadCategories(state); fillCats(); load();
    const p = await GET(`/api/products/${id}`);
    labelDialog([{ item: productLabel(p), adet: p.track_stock && p.stock > 0 ? p.stock : 1 }],
      { title: 'Etiket basılsın mı?', intro: `<b>${esc(p.name)}</b> kaydedildi. Ürüne <b class="mono">${esc(p.code)}</b> kodu verildi. Etiket basmak istemezsen Vazgeç'e bas.` });
  }));
  $('[data-cats]')?.addEventListener('click', () => manageCategories(() => { fillCats(); load(); }));
  $('[data-csv]').onclick = () => downloadCSV('stok_listesi.csv', [
    { label: 'Ürün', key: 'name' }, { label: 'Kategori', key: 'category_name' }, { label: 'Marka', key: 'brand' },
    { label: 'Model', key: 'model' }, { label: 'Barkod', key: 'barcode' },
    ...(admin ? [{ label: 'Alış', key: 'buy_price' }] : []), { label: 'Satış', key: 'sell_price' },
    { label: 'Stok', get: (p) => (p.track_stock ? p.stock : 'Stoksuz') }, { label: 'Kritik', key: 'min_stock' },
  ], rows);
  await load();
  if (query.id) showProduct(+query.id, load);
}

/** Ürün etiketi: adet varsayılan olarak stoktaki miktar */
export function printProductLabels(p) {
  if (!p) return;
  labelDialog([{ item: productLabel(p), adet: p.track_stock && p.stock > 0 ? Math.min(500, Math.ceil(p.stock)) : 1, sub: p.track_stock ? `stok ${num(p.stock)}` : '' }]);
}

export function productForm(p, onSaved, prefill = {}) {
  const isNew = !p;
  p = p || { track_stock: 1, active: 1, min_stock: 2, ...prefill };
  const cats = [['', '— Kategori seç —'], ...state.categories.map((c) => [c.id, c.name])];
  return formModal({
    title: isNew ? 'Yeni Ürün' : 'Ürünü Düzenle', size: 'lg',
    body: `<div class="form-grid">
      ${field('Ürün adı', inp('name', p.name, 'placeholder="Örn: iPhone 15 Pro Max Kırılmaz Cam" autocomplete="off"'), { req: true, full: true })}
      ${field('Kategori', sel('category_id', cats, p.category_id))}
      ${field('Fabrika barkodu', inp('barcode', p.barcode, 'placeholder="Kutuda varsa okutun" autocomplete="off"'), { hint: isNew ? 'Etiket kodu (UV…) kaydedince otomatik verilir' : `Etiket kodu: ${esc(p.code || '—')}` })}
      ${field('Marka', inp('brand', p.brand, 'autocomplete="off"'))}
      ${field('Uyumlu model', inp('model', p.model, 'placeholder="Örn: iPhone 15 / Galaxy S24" autocomplete="off"'))}
      ${field('Alış fiyatı (maliyet)', moneyInp('buy_price', p.buy_price || ''))}
      ${field('Satış fiyatı', moneyInp('sell_price', p.sell_price || ''), { req: true })}
      ${isNew ? field('Mevcut stok (açılış)', '<input class="input" name="initial_stock" inputmode="decimal" placeholder="0">', { hint: 'Şu an elinizde kaç adet var' }) : ''}
      ${field('Kritik stok seviyesi', `<input class="input" name="min_stock" inputmode="decimal" value="${esc(p.min_stock)}">`, { hint: 'Bu sayının altına düşünce uyarır' })}
      <div class="full row">
        <label class="check"><input type="checkbox" name="track_stock" ${p.track_stock ? 'checked' : ''}> Stok takibi yap</label>
        <span class="small faint">(Makine kesim cam, işçilik gibi hizmetlerde kapatın)</span>
        ${!isNew ? `<label class="check" style="margin-left:auto"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> Aktif (satışta görünsün)</label>` : ''}
      </div>
      ${field('Not', area('notes', p.notes, 'rows="2"'), { full: true })}
    </div>`,
    onSubmit: async (d) => {
      const body = { ...d, buy_price: parseNum(d.buy_price), sell_price: parseNum(d.sell_price), min_stock: parseNum(d.min_stock), initial_stock: parseNum(d.initial_stock), active: isNew ? true : d.active };
      const r = isNew ? await POST('/api/products', body) : await PUT(`/api/products/${p.id}`, body);
      toast(isNew ? 'Ürün eklendi' : 'Ürün güncellendi');
      await onSaved?.(r.id || p.id, body);
    },
  });
}

function adjustStock(p, onDone) {
  formModal({
    title: `Stok Düzelt: ${p.name}`, size: 'sm',
    body: `<div class="stack">
      <div class="muted">Mevcut stok: <b>${num(p.stock)}</b></div>
      <div class="seg" data-mode><button type="button" class="on" data-m="set">Sayım (yeni değer)</button><button type="button" data-m="delta">Ekle / Çıkar</button></div>
      <input type="hidden" name="mode" value="set">
      ${field('Değer', '<input class="input lg" name="value" inputmode="decimal" placeholder="Sayılan adet">', { hint: 'Ekle/Çıkar modunda eksi sayı stoktan düşer (örn: -2 kırılan ürün)' })}
      ${field('Açıklama', '<input class="input" name="note" placeholder="Örn: Ay sonu sayımı, kırıldı, fire">')}
    </div>`,
    onOpen: (m) => {
      $('[data-mode]', m).onclick = (e) => {
        const b = e.target.closest('[data-m]');
        if (!b) return;
        m.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', x === b));
        $('[name=mode]', m).value = b.dataset.m;
        $('[name=value]', m).placeholder = b.dataset.m === 'set' ? 'Sayılan adet' : 'Örn: 5 veya -2';
      };
    },
    onSubmit: async (d) => {
      await POST(`/api/products/${p.id}/adjust`, { ...d, value: parseNum(d.value) });
      toast('Stok güncellendi'); onDone();
    },
  });
}

async function showProduct(id, onChange) {
  const p = await GET(`/api/products/${id}`);
  const admin = isAdmin();
  const m = modal({
    title: p.name, size: 'lg',
    body: `
      <div class="grid g3 mb">
        <div class="card stat"><div><div class="lbl">Satış fiyatı</div><div class="val" style="font-size:19px">${money(p.sell_price)}</div></div></div>
        ${admin ? `<div class="card stat"><div><div class="lbl">Alış (ort. maliyet)</div><div class="val" style="font-size:19px">${money(p.buy_price)}</div>
          <div class="sub">Kâr marjı: ${p.buy_price ? '%' + Math.round(((p.sell_price - p.buy_price) / p.buy_price) * 100) : '—'}</div></div></div>` : ''}
        <div class="card stat"><div><div class="lbl">Stok</div><div class="val" style="font-size:19px">${p.track_stock ? num(p.stock) + ' adet' : 'Stoksuz'}</div><div class="sub">Kritik: ${num(p.min_stock)}</div></div></div>
      </div>
      <dl class="kv mb"><dt>Kategori</dt><dd>${esc(p.category_name || '—')}</dd>
        ${p.brand ? `<dt>Marka</dt><dd>${esc(p.brand)}</dd>` : ''}${p.model ? `<dt>Uyumlu model</dt><dd>${esc(p.model)}</dd>` : ''}
        ${p.code ? `<dt>Etiket kodu</dt><dd class="mono">${esc(p.code)}</dd>` : ''}
        ${p.barcode ? `<dt>Fabrika barkodu</dt><dd class="mono">${esc(p.barcode)}</dd>` : ''}${p.notes ? `<dt>Not</dt><dd>${esc(p.notes)}</dd>` : ''}</dl>
      <h4 style="margin-bottom:8px">Stok hareketleri</h4>
      <div class="card"><div class="table-wrap" style="max-height:300px;overflow-y:auto"><table class="t">
        <thead><tr><th>Tarih</th><th>İşlem</th><th class="num">Miktar</th><th class="hide-m">Açıklama</th><th class="hide-m">Kullanıcı</th></tr></thead>
        <tbody>${p.movements.length ? p.movements.map((mv) => `<tr><td class="nowrap faint">${fmtDate(mv.created_at)}</td>
          <td>${linkRef(mv)}</td><td class="num strong ${mv.qty > 0 ? 'green' : 'red'}">${mv.qty > 0 ? '+' : ''}${num(mv.qty)}</td>
          <td class="hide-m small">${esc(mv.note || '')}</td><td class="hide-m small faint">${esc(mv.user_name || '')}</td></tr>`).join('') : emptyRow(5, 'Hareket yok')}</tbody>
      </table></div></div>`,
    footer: `<button class="btn" data-lbl>${icon('tag')} Etiket Bas</button>${admin ? `<button class="btn primary" data-edit>${icon('edit')} Düzenle</button>` : ''}`,
  });
  $('[data-edit]', m.el)?.addEventListener('click', () => { m.close(); productForm(p, onChange); });
  $('[data-lbl]', m.el).onclick = () => printProductLabels(p);
}

function linkRef(mv) {
  const label = STOCK_TYPE[mv.type] || mv.type;
  if (mv.ref_type === 'repair') return `<a href="#/servis/${mv.ref_id}">${label} #${mv.ref_id}</a>`;
  if (mv.ref_type === 'sale') return `${label} <span class="faint mono">S-${String(mv.ref_id).padStart(5, '0')}</span>`;
  if (mv.ref_type === 'purchase') return `${label} #${mv.ref_id}`;
  return label;
}

function manageCategories(onChange) {
  const m = modal({ title: 'Kategoriler', size: 'sm', body: '<div data-list></div>', footer: `<input class="input" data-name placeholder="Yeni kategori adı" style="flex:1"><button class="btn primary" data-add>${icon('plus')} Ekle</button>` });
  const render = async () => {
    await loadCategories(state);
    $('[data-list]', m.el).innerHTML = state.categories.map((c) => `
      <div class="row nowrap" style="padding:6px 0;border-bottom:1px solid var(--border)">
        <span style="flex:1">${esc(c.name)} <span class="faint small">(${c.product_count})</span></span>
        <button class="btn ghost sm icon" data-ren="${c.id}" title="Yeniden adlandır">${icon('edit')}</button>
        <button class="btn ghost sm icon danger" data-del="${c.id}" title="Sil">${icon('trash')}</button></div>`).join('');
  };
  m.el.addEventListener('click', async (e) => {
    try {
      const ren = e.target.closest('[data-ren]');
      const del = e.target.closest('[data-del]');
      if (ren) {
        const c = state.categories.find((x) => x.id === +ren.dataset.ren);
        const name = prompt('Yeni ad', c.name);
        if (name) { await PUT(`/api/categories/${c.id}`, { name }); await render(); onChange(); }
      } else if (del) {
        await (await import('../lib.js')).DEL(`/api/categories/${del.dataset.del}`);
        await render(); onChange();
      } else if (e.target.closest('[data-add]')) {
        const inp = $('[data-name]', m.el);
        if (!inp.value.trim()) return;
        await POST('/api/categories', { name: inp.value });
        inp.value = ''; await render(); onChange();
      }
    } catch (err) { fail(err); }
  });
  render();
}
