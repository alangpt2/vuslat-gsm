import { $, esc, icon, GET, qs, money, num, fmtDate, modal, emptyRow, METHOD, monthStart } from '../lib.js';
import { dateFilter } from '../components.js';

export default async function ({ el, actions }) {
  actions(`<a class="btn primary" href="#/alim/yeni">${icon('plus')} Yeni Mal Alımı</a>`);
  el.innerHTML = `
    <div class="card card-b" style="padding:14px"><div data-dates></div></div>
    <div class="card mt"><div class="table-wrap"><table class="t">
      <thead><tr><th>No</th><th>Tarih</th><th>Tedarikçi</th><th class="num">Kalem</th><th class="num">Toplam</th><th class="num">Ödenen</th><th class="num hide-m">Kalan</th></tr></thead>
      <tbody data-rows></tbody><tfoot data-foot></tfoot></table></div></div>`;
  let range = {};
  const load = async () => {
    const rows = await GET('/api/purchases' + qs(range));
    $('[data-rows]', el).innerHTML = rows.length ? rows.map((p) => `
      <tr class="click" data-id="${p.id}"><td class="mono">#${p.id}</td><td class="faint nowrap">${fmtDate(p.created_at)}</td>
      <td>${esc(p.supplier_name || 'Tedarikçisiz')}<div class="sub">${esc(p.note || '')}</div></td><td class="num">${p.item_count}</td>
      <td class="num strong">${money(p.total)}</td><td class="num green">${money(p.paid)}</td>
      <td class="num hide-m ${p.total - p.paid > 0 ? 'red' : ''}">${money(p.total - p.paid)}</td></tr>`).join('') : emptyRow(7, 'Bu aralıkta mal alımı yok');
    const t = rows.reduce((s, p) => s + p.total, 0);
    const pd = rows.reduce((s, p) => s + p.paid, 0);
    $('[data-foot]', el).innerHTML = rows.length ? `<tr><td colspan="4">Toplam</td><td class="num">${money(t)}</td><td class="num">${money(pd)}</td><td class="num hide-m">${money(t - pd)}</td></tr>` : '';
  };
  range = dateFilter($('[data-dates]', el), { from: monthStart(), onChange: (r) => { range = r; load(); } }).get();
  $('[data-rows]', el).onclick = async (e) => {
    const tr = e.target.closest('[data-id]');
    if (!tr) return;
    const p = await GET(`/api/purchases/${tr.dataset.id}`);
    modal({
      title: `Mal Alımı #${p.id}`, size: 'lg',
      body: `<dl class="kv mb"><dt>Tarih</dt><dd>${fmtDate(p.created_at)}</dd><dt>Tedarikçi</dt><dd>${p.supplier_id ? `<a href="#/tedarikciler/${p.supplier_id}">${esc(p.supplier_name)}</a>` : '—'}</dd>
        <dt>Ödeme</dt><dd>${money(p.paid)}${p.method ? ' (' + METHOD[p.method] + ')' : ''}${p.total - p.paid > 0 ? ` · <span class="red">Kalan ${money(p.total - p.paid)} cariye yazıldı</span>` : ''}</dd>
        ${p.note ? `<dt>Not</dt><dd>${esc(p.note)}</dd>` : ''}<dt>Kaydeden</dt><dd>${esc(p.user_name || '')}</dd></dl>
        <div class="card"><table class="t"><thead><tr><th>Ürün</th><th class="num">Adet</th><th class="num">Birim</th><th class="num">Tutar</th></tr></thead>
        <tbody>${p.items.map((i) => `<tr><td>${esc(i.name)}</td><td class="num">${num(i.qty)}</td><td class="num">${money(i.unit_cost)}</td><td class="num strong">${money(i.total)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="3">Toplam</td><td class="num">${money(p.total)}</td></tr></tfoot></table></div>`,
    });
  };
  await load();
}
