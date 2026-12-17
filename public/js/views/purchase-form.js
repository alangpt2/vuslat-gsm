import { $, esc, icon, GET, POST, money, parseNum, r2, toast, fail, field, sel, methodSel, moneyInp, navigate, state } from '../lib.js';
import { productSearch, loadCategories } from '../components.js';
import { productForm } from './products.js';
import { labelDialog, productLabel } from '../labels.js';

export default async function ({ el, actions }) {
  actions(`<a class="btn" href="#/alim">${icon('back')} Mal Alımları</a>`);
  const suppliers = await GET('/api/suppliers');
  let lines = [];
  el.innerHTML = `
    <div class="split">
      <div class="card">
        <div class="card-h"><h3>Alınan Ürünler</h3></div>
        <div class="card-b" style="padding-bottom:0">
          <div class="ac search">${icon('search')}<input class="input lg" data-search placeholder="Ürün ara veya barkod okut… (yoksa yeni ürün oluşturabilirsiniz)"></div>
        </div>
        <div class="table-wrap" style="margin-top:14px"><table class="t">
          <thead><tr><th>Ürün</th><th class="num" style="width:90px">Adet</th><th class="num" style="width:130px">Birim maliyet</th><th class="num hide-m" style="width:130px">Yeni satış fiyatı</th><th class="num">Tutar</th><th></th></tr></thead>
          <tbody data-lines></tbody></table></div>
      </div>
      <div class="card" style="position:sticky;top:72px">
        <div class="card-h"><h3>Fatura / Ödeme</h3></div>
        <div class="card-b stack">
          ${field('Tedarikçi', sel('supplier_id', [['', '— Tedarikçi seç —'], ...suppliers.map((s) => [s.id, s.name])], ''), { hint: '<a href="#/tedarikciler">Yeni tedarikçi ekle</a>' })}
          <div class="sum-row"><span class="strong">TOPLAM</span><span class="sum-total" data-total>${money(0)}</span></div>
          ${field('Şimdi ödenen', moneyInp('paid'), { hint: 'Kalan tutar tedarikçinin cari hesabına borç olarak yazılır' })}
          <div class="row nowrap"><button class="btn sm" data-allpaid type="button">Tamamı ödendi</button><button class="btn sm" data-nopaid type="button">Hiç ödenmedi (veresiye)</button></div>
          ${field('Ödeme yöntemi', methodSel())}
          ${field('Not', '<input class="input" name="note" placeholder="Fatura no vb.">')}
          <div class="small strong" data-rem></div>
          <button class="btn primary lg" data-save style="width:100%">${icon('check')} Alımı Kaydet ve Stoğa Ekle</button>
        </div>
      </div>
    </div>`;

  const total = () => r2(lines.reduce((s, l) => s + l.qty * l.unit_cost, 0));
  const paidInp = $('[name=paid]', el);
  const renderTotals = () => {
    $('[data-total]', el).textContent = money(total());
    const rem = r2(total() - parseNum(paidInp.value));
    $('[data-rem]', el).innerHTML = rem > 0 ? `<span class="amber">${money(rem)} tedarikçiye borç olarak yazılacak</span>` : rem < 0 ? '<span class="red">Ödenen toplamdan fazla</span>' : '';
  };
  const render = () => {
    $('[data-lines]', el).innerHTML = lines.length ? lines.map((l, i) => `
      <tr data-i="${i}"><td><div class="strong">${esc(l.name)}</div><div class="sub">Mevcut stok: ${l.stock} · Son maliyet: ${money(l.last_cost)}</div></td>
      <td><input class="input money" data-k="qty" value="${l.qty}" inputmode="decimal"></td>
      <td><input class="input money" data-k="unit_cost" value="${String(l.unit_cost).replace('.', ',')}" inputmode="decimal"></td>
      <td class="hide-m"><input class="input money" data-k="sell_price" value="${l.sell_price === '' ? '' : String(l.sell_price).replace('.', ',')}" placeholder="${String(l.cur_sell).replace('.', ',')}" inputmode="decimal"></td>
      <td class="num strong">${money(l.qty * l.unit_cost)}</td>
      <td><button class="btn ghost sm icon danger" data-rm>${icon('x')}</button></td></tr>`).join('')
      : `<tr><td colspan="6"><div class="empty">Yukarıdan ürün arayıp ekleyin</div></td></tr>`;
    renderTotals();
  };
  const add = (p) => {
    const ex = lines.find((l) => l.product_id === p.id);
    if (ex) ex.qty += 1;
    else lines.push({ product_id: p.id, name: p.name, qty: 1, unit_cost: p.buy_price || 0, last_cost: p.buy_price || 0, stock: p.stock, cur_sell: p.sell_price, sell_price: '' });
    render();
  };

  const search = $('[data-search]', el);
  productSearch(search, {
    onPick: add,
    footer: (q) => `<span class="strong" style="color:var(--primary)">${icon('plus')} Yeni ürün oluştur${q ? ': ' + esc(q) : ''}</span>`,
    onFooter: (q) => productForm(null, async (id) => { await loadCategories(state); add(await GET(`/api/products/${id}`)); }, { name: q }),
  });

  $('[data-lines]', el).addEventListener('change', (e) => {
    const tr = e.target.closest('[data-i]');
    if (!tr || !e.target.dataset.k) return;
    const l = lines[+tr.dataset.i];
    const k = e.target.dataset.k;
    l[k] = k === 'sell_price' && e.target.value.trim() === '' ? '' : Math.max(0, parseNum(e.target.value));
    render();
  });
  $('[data-lines]', el).onclick = (e) => {
    if (!e.target.closest('[data-rm]')) return;
    lines.splice(+e.target.closest('[data-i]').dataset.i, 1);
    render();
  };
  paidInp.addEventListener('input', renderTotals);
  $('[data-allpaid]', el).onclick = () => { paidInp.value = String(total()).replace('.', ','); renderTotals(); };
  $('[data-nopaid]', el).onclick = () => { paidInp.value = ''; renderTotals(); };
  $('[data-save]', el).onclick = async (e) => {
    const btn = e.currentTarget;
    if (!lines.length) return toast('Ürün ekleyin', 'err');
    btn.disabled = true;
    try {
      const { id } = await POST('/api/purchases', {
        supplier_id: $('[name=supplier_id]', el).value || null,
        items: lines.map((l) => ({ product_id: l.product_id, qty: l.qty, unit_cost: l.unit_cost, sell_price: l.sell_price })),
        paid: parseNum(paidInp.value), method: $('[name=method]', el).value, note: $('[name=note]', el).value,
      });
      toast(`Mal alımı #${id} kaydedildi, stoklar güncellendi`);
      const prods = await Promise.all(lines.map((l) => GET(`/api/products/${l.product_id}`).catch(() => null)));
      const entries = lines.map((l, i) => prods[i] && { item: productLabel(prods[i]), adet: Math.min(500, Math.ceil(l.qty)) }).filter(Boolean);
      if (entries.length) {
        labelDialog(entries, { title: 'Gelen ürünlere etiket basılsın mı?', intro: 'Adetler gelen miktar kadar dolduruldu. İstemediğin satırı 0 yap.', onClose: () => navigate('/alim') });
      } else navigate('/alim');
    } catch (err) { fail(err); btn.disabled = false; }
  };
  render();
  search.focus();
}
