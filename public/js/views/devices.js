import {
  $, esc, icon, GET, POST, PUT, DEL, qs, money, fmtDate, isAdmin, toast, fail, formModal, modal, field, inp, moneyInp,
  area, sel, parseNum, emptyRow, debounce, confirmBox, METHOD, downloadCSV, saleNo,
} from '../lib.js';
import { customerPicker } from '../components.js';
import { BRANDS } from './repair-form.js';
import { labelDialog, deviceLabel } from '../labels.js';

export default async function ({ el, actions, query }) {
  const admin = isAdmin();
  actions(`<button class="btn" data-csv>${icon('download')}<span class="hide-m">Excel</span></button>
    <button class="btn primary" data-new>${icon('plus')} Cihaz Alımı</button>`);
  let status = 'stock';
  let rows = [];
  el.innerHTML = `
    <div class="card card-b" style="padding:14px"><div class="row">
      <div class="seg" data-st><button data-s="stock" class="on">Stokta</button><button data-s="sold">Satılan</button><button data-s="all">Tümü</button></div>
      <select class="input" data-cond style="width:150px"><option value="">Sıfır + 2. El</option><option value="new">Sıfır</option><option value="used">2. El</option></select>
      <div class="spacer"></div>
      <div class="search" style="min-width:260px">${icon('search')}<input class="input" data-q placeholder="Marka, model, IMEI, kişi…"></div>
    </div></div>
    <div class="card mt"><div class="table-wrap"><table class="t">
      <thead><tr><th>Cihaz</th><th>IMEI</th><th class="hide-m">Durum</th><th class="hide-m">Kimden</th>${admin ? '<th class="num hide-m">Alış</th>' : ''}<th class="num">Satış</th><th class="hide-m">Tarih</th></tr></thead>
      <tbody data-rows></tbody></table></div></div>`;

  const load = async () => {
    rows = await GET('/api/devices' + qs({ status, condition: $('[data-cond]', el).value, q: $('[data-q]', el).value.trim() }));
    $('[data-rows]', el).innerHTML = rows.length ? rows.map((d) => `
      <tr class="click ${d.status === 'sold' ? 'dim' : ''}" data-id="${d.id}">
        <td><div class="strong">${esc(d.brand)} ${esc(d.model)}</div><div class="sub">${[d.code, d.storage, d.color, d.grade, d.battery_health && 'Pil %' + d.battery_health].filter(Boolean).map(esc).join(' · ')}</div></td>
        <td class="mono small">${esc(d.imei || '—')}</td>
        <td class="hide-m"><span class="badge ${d.condition === 'new' ? 'b-blue' : 'b-purple'} plain">${d.condition === 'new' ? 'Sıfır' : '2. El'}</span>
          ${d.status === 'sold' ? '<span class="badge b-gray plain">Satıldı</span>' : ''}</td>
        <td class="hide-m small">${esc(d.seller_name || d.supplier_name || '—')}</td>
        ${admin ? `<td class="num hide-m faint">${money(d.buy_price)}</td>` : ''}
        <td class="num strong">${money(d.sell_price)}</td>
        <td class="hide-m small faint nowrap">${fmtDate(d.status === 'sold' ? d.sold_at : d.created_at, false)}</td>
      </tr>`).join('') : emptyRow(7, status === 'stock' ? 'Stokta cihaz yok' : 'Kayıt yok');
  };

  $('[data-st]', el).onclick = (e) => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    status = b.dataset.s;
    el.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x === b));
    load();
  };
  $('[data-cond]', el).onchange = load;
  $('[data-q]', el).addEventListener('input', debounce(load, 250));
  $('[data-rows]', el).onclick = (e) => { const tr = e.target.closest('[data-id]'); if (tr) showDevice(+tr.dataset.id, load); };
  $('[data-new]').onclick = () => buyDevice(load);
  $('[data-csv]').onclick = () => downloadCSV('cihazlar.csv', [
    { label: 'Durum', get: (d) => (d.status === 'sold' ? 'Satıldı' : 'Stokta') }, { label: 'Tip', get: (d) => (d.condition === 'new' ? 'Sıfır' : '2. El') },
    { label: 'Marka', key: 'brand' }, { label: 'Model', key: 'model' }, { label: 'Hafıza', key: 'storage' }, { label: 'Renk', key: 'color' },
    { label: 'IMEI', key: 'imei' }, { label: 'IMEI 2', key: 'imei2' }, { label: 'Alınan Kişi/Firma', get: (d) => d.seller_name || d.supplier_name },
    { label: 'Satıcı TC', key: 'seller_tc' }, ...(admin ? [{ label: 'Alış', key: 'buy_price' }] : []), { label: 'Satış Fiyatı', key: 'sell_price' },
    { label: 'Alış Tarihi', get: (d) => fmtDate(d.created_at) }, { label: 'Satış Tarihi', get: (d) => fmtDate(d.sold_at) }, { label: 'Alıcı', key: 'buyer_name' },
  ], rows);
  await load();
  if (query.id) showDevice(+query.id, load);
}

function deviceFieldsHtml(d = {}) {
  return `
    <datalist id="dbrands">${BRANDS.map((b) => `<option value="${b}">`).join('')}</datalist>
    <div class="form-grid g3">
      ${field('Marka', inp('brand', d.brand, 'list="dbrands" autocomplete="off"'), { req: true })}
      ${field('Model', inp('model', d.model, 'placeholder="Örn: iPhone 13" autocomplete="off"'), { req: true })}
      ${field('Hafıza', inp('storage', d.storage, 'placeholder="Örn: 128 GB" autocomplete="off"'))}
      ${field('IMEI 1', inp('imei', d.imei, 'inputmode="numeric" maxlength="20" autocomplete="off"'))}
      ${field('IMEI 2', inp('imei2', d.imei2, 'inputmode="numeric" maxlength="20" autocomplete="off"'))}
      ${field('Renk', inp('color', d.color, 'autocomplete="off"'))}
      ${field('Pil sağlığı (%)', inp('battery_health', d.battery_health, 'inputmode="numeric" autocomplete="off"'))}
      ${field('Kozmetik durum', sel('grade', [['', '—'], ['A+ (Kusursuz)', 'A+ (Kusursuz)'], ['A (Çok iyi)', 'A (Çok iyi)'], ['B (İyi)', 'B (İyi)'], ['C (Orta)', 'C (Orta)'], ['Hasarlı', 'Hasarlı']], d.grade))}
      ${field('Yanındakiler', inp('accessories', d.accessories, 'placeholder="Kutu, şarj aleti, fatura…" autocomplete="off"'))}
      ${field('Not', area('notes', d.notes, 'rows="2" placeholder="Değişen parça, yurt dışı kayıtlı mı vb."'), { full: true })}
    </div>`;
}

function buyDevice(onDone) {
  let picker;
  formModal({
    title: 'Cihaz Alımı (Stoğa Giriş)', size: 'lg', submitText: 'Cihazı Kaydet',
    body: `<div class="stack">
      <div class="seg" data-cond><button type="button" class="on" data-c="used">2. El (müşteriden)</button><button type="button" data-c="new">Sıfır (tedarikçiden)</button></div>
      <input type="hidden" name="condition" value="used">
      <div data-seller></div>
      <div data-supplier hidden></div>
      ${deviceFieldsHtml()}
      <div class="form-grid g3">
        ${field('Alış fiyatı', moneyInp('buy_price'), { req: true })}
        ${field('Ödeme', `<select class="input" name="pay_method">${Object.entries(METHOD).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}<option value="account" data-acc hidden>Cari hesaba yaz (veresiye)</option></select>`)}
        ${field('Satış fiyatı (etiket)', moneyInp('sell_price'))}
      </div>
      <div class="small faint" data-legal>2. el alımlarda satan kişinin kimlik bilgileri ve IMEI kaydı yasal olarak tutulmalıdır. Cihazın IMEI kaydını (e-Devlet / BTK) kontrol etmeyi unutmayın.</div>
    </div>`,
    onOpen: async (m) => {
      picker = customerPicker($('[data-seller]', m), { label: 'Satan kişi', withTc: true, required: true });
      const sups = isAdmin() ? await GET('/api/suppliers').catch(() => []) : [];
      $('[data-supplier]', m).innerHTML = field('Tedarikçi', sel('supplier_id', [['', '— Seçilmedi —'], ...sups.map((s) => [s.id, s.name])], ''));
      $('[data-cond]', m).onclick = (e) => {
        const b = e.target.closest('[data-c]');
        if (!b) return;
        m.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b));
        const used = b.dataset.c === 'used';
        $('[name=condition]', m).value = b.dataset.c;
        $('[data-seller]', m).hidden = !used;
        $('[data-supplier]', m).hidden = used;
        $('[data-legal]', m).hidden = !used;
        $('[data-acc]', m).hidden = used;
        if (used && $('[name=pay_method]', m).value === 'account') $('[name=pay_method]', m).value = 'cash';
      };
    },
    onSubmit: async (d) => {
      const used = d.condition === 'used';
      const seller = picker.value();
      if (used && !seller) throw new Error('Cihazı satan kişinin bilgilerini girin');
      if (d.imei && !/^\d{15}$/.test(d.imei.replace(/\s/g, '')) && !confirm('IMEI 15 haneli görünmüyor. Yine de kaydedilsin mi?')) return false;
      const r = await POST('/api/devices', {
        ...d, source: used ? 'customer' : 'supplier',
        seller_customer_id: used ? seller.customer_id : undefined,
        seller: used ? (seller.customer_id ? { tc_no: seller.customer?.tc_no } : seller.customer) : undefined,
        buy_price: parseNum(d.buy_price), sell_price: parseNum(d.sell_price),
      });
      toast('Cihaz stoğa eklendi'); onDone();
      labelDialog([{ item: deviceLabel({ ...d, sell_price: parseNum(d.sell_price), code: r.code }), adet: 1 }],
        { title: 'Etiket basılsın mı?', intro: `Cihaza <b class="mono">${esc(r.code)}</b> kodu verildi. Kutusuna yapıştırmak için etiket bas, istemezsen Vazgeç'e bas.` });
    },
  });
}

async function showDevice(id, onChange) {
  const d = await GET(`/api/devices/${id}`);
  const admin = isAdmin();
  const m = modal({
    title: `${d.brand} ${d.model} ${d.storage || ''}`, size: 'lg',
    body: `
      <div class="row mb"><span class="badge ${d.condition === 'new' ? 'b-blue' : 'b-purple'}">${d.condition === 'new' ? 'Sıfır' : '2. El'}</span>
        <span class="badge ${d.status === 'sold' ? 'b-gray' : 'b-green'}">${d.status === 'sold' ? 'Satıldı' : 'Stokta'}</span></div>
      <div class="grid g2">
        <dl class="kv">
          ${d.code ? `<dt>Etiket kodu</dt><dd class="mono">${esc(d.code)}</dd>` : ''}
          <dt>IMEI 1</dt><dd class="mono">${esc(d.imei || '—')}</dd>
          ${d.imei2 ? `<dt>IMEI 2</dt><dd class="mono">${esc(d.imei2)}</dd>` : ''}
          <dt>Renk</dt><dd>${esc(d.color || '—')}</dd>
          <dt>Kozmetik</dt><dd>${esc(d.grade || '—')}</dd>
          <dt>Pil sağlığı</dt><dd>${d.battery_health ? '%' + esc(d.battery_health) : '—'}</dd>
          <dt>Yanındakiler</dt><dd>${esc(d.accessories || '—')}</dd>
          ${d.notes ? `<dt>Not</dt><dd>${esc(d.notes)}</dd>` : ''}
        </dl>
        <dl class="kv">
          <dt>Alış tarihi</dt><dd>${fmtDate(d.created_at)}</dd>
          <dt>Kimden</dt><dd>${d.seller_customer_id ? `<a href="#/musteriler/${d.seller_customer_id}">${esc(d.seller_name)}</a><div class="small faint">${esc(d.seller_phone || '')}${d.seller_tc ? ' · TC: ' + esc(d.seller_tc) : ''}</div>` : esc(d.supplier_name || '—')}</dd>
          ${admin ? `<dt>Alış fiyatı</dt><dd>${money(d.buy_price)}</dd>` : ''}
          <dt>Satış fiyatı</dt><dd class="strong">${money(d.sell_price)}</dd>
          ${d.status === 'sold' ? `<dt>Satış</dt><dd>${fmtDate(d.sold_at)} · <span class="mono">${saleNo(d.sale_id)}</span></dd>
            <dt>Alıcı</dt><dd>${d.buyer_customer_id ? `<a href="#/musteriler/${d.buyer_customer_id}">${esc(d.buyer_name)}</a>` : '—'}</dd>` : ''}
          <dt>Kaydeden</dt><dd>${esc(d.user_name || '')}</dd>
        </dl>
      </div>`,
    footer: `${admin && d.status === 'stock' ? `<button class="btn danger" data-del>${icon('trash')} Alımı Geri Al</button><div class="spacer"></div>` : ''}
      ${d.status === 'stock' && d.code ? `<button class="btn" data-lbl>${icon('tag')} Etiket Bas</button>` : ''}
      ${admin ? `<button class="btn" data-edit>${icon('edit')} Düzenle</button>` : ''}
      ${d.status === 'stock' ? `<button class="btn primary" data-sell>${icon('cart')} Satışa Ekle</button>` : ''}`,
  });
  $('[data-lbl]', m.el)?.addEventListener('click', () => labelDialog([{ item: deviceLabel(d), adet: 1 }]));
  $('[data-sell]', m.el)?.addEventListener('click', () => {
    sessionStorage.setItem('vs_scan_add', JSON.stringify({ type: 'device', id: d.id }));
    m.close(); location.hash = '#/satis';
  });
  $('[data-edit]', m.el)?.addEventListener('click', () => {
    m.close();
    formModal({
      title: 'Cihazı düzenle', size: 'lg',
      body: `<input type="hidden" name="condition" value="${d.condition}">${deviceFieldsHtml(d)}<div class="form-grid mt">${field('Satış fiyatı', moneyInp('sell_price', String(d.sell_price).replace('.', ',')))}</div>`,
      onSubmit: async (f) => { await PUT(`/api/devices/${d.id}`, { ...f, sell_price: parseNum(f.sell_price) }); toast('Kaydedildi'); onChange(); },
    });
  });
  $('[data-del]', m.el)?.addEventListener('click', async () => {
    if (!(await confirmBox('Bu cihaz kaydı ve alımına ait kasa/cari hareketleri silinecek. Sadece hatalı girişler için kullanın.', { danger: true, okText: 'Sil' }))) return;
    try { await DEL(`/api/devices/${d.id}`); toast('Silindi'); m.close(); onChange(); } catch (e) { fail(e); }
  });
}
