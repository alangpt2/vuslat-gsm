import {
  $, esc, icon, GET, POST, qs, money, num, fmtDate, saleNo, isAdmin, modal, toast, fail, confirmBox, emptyRow,
  debounce, downloadCSV, METHOD,
} from '../lib.js';
import { dateFilter } from '../components.js';
import { printSale } from '../print.js';

export default async function ({ el, actions }) {
  const admin = isAdmin();
  actions(`<button class="btn" data-csv>${icon('download')}<span class="hide-m">Excel</span></button>
           <a class="btn primary" href="#/satis">${icon('plus')}<span class="hide-m">Yeni Satış</span></a>`);
  el.innerHTML = `
    <div class="card card-b" style="padding:14px"><div class="row">
      <div data-dates></div><div class="spacer"></div>
      <div class="search" style="min-width:240px">${icon('search')}<input class="input" data-q placeholder="Fiş no, müşteri veya ürün…"></div>
    </div></div>
    <div class="grid g4 mt" data-stats></div>
    <div class="card mt"><div class="table-wrap"><table class="t">
      <thead><tr><th>Fiş</th><th>Tarih</th><th>Ürünler</th><th class="hide-m">Müşteri</th><th class="hide-m">Ödeme</th><th class="num">Tutar</th>${admin ? '<th class="num hide-m">Kâr</th>' : ''}</tr></thead>
      <tbody data-rows></tbody></table></div></div>`;

  let range = {};
  let rows = [];
  const load = async () => {
    rows = await GET('/api/sales' + qs({ ...range, q: $('[data-q]', el).value.trim() }));
    const done = rows.filter((r) => r.status === 'done');
    const sum = (k) => done.reduce((s, r) => s + (r[k] || 0), 0);
    $('[data-stats]', el).innerHTML = [
      ['Satış Adedi', done.length], ['Toplam Ciro', money(sum('total'))],
      ['Nakit / Kart', `${money(sum('paid_cash'))} / ${money(sum('paid_card'))}`],
      admin ? ['Brüt Kâr', money(sum('profit'))] : ['Veresiye', money(sum('credit'))],
    ].map(([l, v]) => `<div class="card stat"><div><div class="lbl">${l}</div><div class="val" style="font-size:19px">${v}</div></div></div>`).join('');
    $('[data-rows]', el).innerHTML = rows.length ? rows.map((r) => `
      <tr class="click ${r.status === 'cancelled' ? 'dim' : ''}" data-id="${r.id}">
        <td class="mono nowrap">${saleNo(r.id)}${r.status === 'cancelled' ? ' <span class="badge b-red plain">İptal</span>' : ''}</td>
        <td class="nowrap faint">${fmtDate(r.created_at)}</td>
        <td>${esc((r.items_text || '').slice(0, 90))}<div class="sub">${esc(r.user_name || '')}</div></td>
        <td class="hide-m">${esc(r.customer_name || '—')}</td>
        <td class="hide-m small">${payText(r)}</td>
        <td class="num strong">${money(r.total)}</td>
        ${admin ? `<td class="num hide-m ${r.profit >= 0 ? 'green' : 'red'}">${money(r.profit)}</td>` : ''}
      </tr>`).join('') : emptyRow(7, 'Bu aralıkta satış yok');
  };
  const payText = (r) => [
    r.paid_cash > 0 && 'Nakit', r.paid_card > 0 && 'Kart', r.paid_transfer > 0 && 'Havale',
    r.credit > 0 && `<span class="red">Veresiye ${money(r.credit)}</span>`,
  ].filter(Boolean).join(' · ');

  range = dateFilter($('[data-dates]', el), { onChange: (r) => { range = r; load(); } }).get();
  $('[data-q]', el).addEventListener('input', debounce(load, 250));
  $('[data-rows]', el).onclick = (e) => {
    const tr = e.target.closest('[data-id]');
    if (tr) showSale(+tr.dataset.id, load);
  };
  $('[data-csv]').onclick = () => downloadCSV(`satislar_${range.from}_${range.to}.csv`, [
    { label: 'Fiş No', get: (r) => saleNo(r.id) }, { label: 'Tarih', get: (r) => fmtDate(r.created_at) },
    { label: 'Durum', get: (r) => (r.status === 'done' ? 'Tamam' : 'İptal') }, { label: 'Ürünler', key: 'items_text' },
    { label: 'Müşteri', key: 'customer_name' }, { label: 'Satıcı', key: 'user_name' },
    { label: 'İndirim', key: 'discount' }, { label: 'Toplam', key: 'total' },
    { label: 'Nakit', key: 'paid_cash' }, { label: 'Kart', key: 'paid_card' }, { label: 'Havale', key: 'paid_transfer' },
    { label: 'Veresiye', key: 'credit' }, ...(admin ? [{ label: 'Kâr', key: 'profit' }] : []),
  ], rows);
  await load();
}

export async function showSale(id, onChange) {
  const s = await GET(`/api/sales/${id}`);
  const admin = isAdmin();
  const m = modal({
    title: `Satış ${saleNo(s.id)}`, size: 'lg',
    body: `
      ${s.status === 'cancelled' ? `<div class="badge b-red mb">İptal edildi · ${fmtDate(s.cancelled_at)}</div>` : ''}
      <dl class="kv mb"><dt>Tarih</dt><dd>${fmtDate(s.created_at)}</dd>
        <dt>Satıcı</dt><dd>${esc(s.user_name || '')}</dd>
        <dt>Müşteri</dt><dd>${s.customer_id ? `<a href="#/musteriler/${s.customer_id}">${esc(s.customer_name)}</a> ${esc(s.customer_phone || '')}` : '—'}</dd>
        ${s.note ? `<dt>Not</dt><dd>${esc(s.note)}</dd>` : ''}</dl>
      <div class="card"><table class="t">
        <thead><tr><th>Ürün</th><th class="num">Adet</th><th class="num">Birim</th><th class="num">Tutar</th>${admin ? '<th class="num">Maliyet</th>' : ''}</tr></thead>
        <tbody>${s.items.map((i) => `<tr><td>${i.device_id ? `<a href="#/cihazlar?id=${i.device_id}">${esc(i.name)}</a>` : esc(i.name)}</td><td class="num">${num(i.qty)}</td><td class="num">${money(i.unit_price)}</td><td class="num strong">${money(i.total)}</td>${admin ? `<td class="num faint">${money(i.unit_cost * i.qty)}</td>` : ''}</tr>`).join('')}</tbody>
        <tfoot>
          ${s.discount > 0 ? `<tr><td colspan="3">İndirim</td><td class="num">-${money(s.discount)}</td>${admin ? '<td></td>' : ''}</tr>` : ''}
          <tr><td colspan="3">Toplam</td><td class="num">${money(s.total)}</td>${admin ? `<td class="num green">Kâr: ${money(s.total - s.items.reduce((a, i) => a + i.unit_cost * i.qty, 0))}</td>` : ''}</tr>
        </tfoot></table></div>
      <div class="row mt">${Object.entries(METHOD).filter(([k]) => s['paid_' + k] > 0).map(([k, l]) => `<span class="badge b-green plain">${l}: ${money(s['paid_' + k])}</span>`).join('')}
        ${s.credit > 0 ? `<span class="badge b-red plain">Veresiye: ${money(s.credit)}</span>` : ''}</div>`,
    footer: `${admin && s.status === 'done' ? `<button class="btn danger" data-cancel>${icon('undo')} Satışı İptal Et</button><div class="spacer"></div>` : ''}
      <button class="btn" data-print>${icon('print')} Fiş Yazdır</button>`,
  });
  $('[data-print]', m.el).onclick = () => printSale(s);
  const c = $('[data-cancel]', m.el);
  if (c) c.onclick = async () => {
    const ok = await confirmBox(`<b>${saleNo(s.id)}</b> iptal edilecek. Ürünler stoğa geri eklenir, alınan ödemeler kasadan çıkış olarak düşülür, veresiye silinir.`, { danger: true, okText: 'İptal Et' });
    if (!ok) return;
    try { await POST(`/api/sales/${s.id}/cancel`, { reason: 'İade / iptal' }); toast('Satış iptal edildi'); m.close(); onChange?.(); }
    catch (e) { fail(e); }
  };
}
