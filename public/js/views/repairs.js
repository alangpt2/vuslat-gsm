import { $, esc, icon, GET, qs, money, ago, fmtDate, REPAIR, repairBadge, repairNo, emptyRow, debounce, navigate, } from '../lib.js';

export default async function ({ el, actions, query }) {
  actions(`<a class="btn primary" href="#/servis/yeni">${icon('plus')} Yeni Kayıt <span class="hide-m" style="opacity:.5">(F4)</span></a>`);
  let status = query.durum || 'open';
  el.innerHTML = `
    <div class="card card-b" style="padding:14px">
      <div class="row">
        <div class="seg" data-tabs></div>
        <div class="spacer"></div>
        <div class="search" style="min-width:260px">${icon('search')}<input class="input" data-q placeholder="Servis no, müşteri, telefon, model, IMEI…"></div>
      </div>
    </div>
    <div class="card mt"><div class="table-wrap"><table class="t">
      <thead><tr><th>No</th><th>Müşteri</th><th>Cihaz / Arıza</th><th>Durum</th><th class="hide-m">Teknisyen</th><th class="hide-m">Kabul</th><th class="num">Ücret</th></tr></thead>
      <tbody data-rows></tbody></table></div></div>`;

  const tabs = [['open', 'Açık İşler'], ...Object.entries(REPAIR).map(([k, v]) => [k, v.label]), ['all', 'Tümü']];
  const load = async () => {
    const q = $('[data-q]', el).value.trim();
    const d = await GET('/api/repairs' + qs({ status: q ? 'all' : status, q }));
    const cnt = Object.fromEntries(d.counts.map((c) => [c.status, c.n]));
    cnt.open = d.counts.filter((c) => !['delivered', 'cancelled'].includes(c.status)).reduce((s, c) => s + c.n, 0);
    $('[data-tabs]', el).innerHTML = tabs
      .filter(([k]) => ['open', 'all', 'delivered', 'cancelled'].includes(k) || cnt[k])
      .map(([k, l]) => `<button data-s="${k}" class="${k === status && !q ? 'on' : ''}">${l}${cnt[k] && k !== 'all' && !['delivered', 'cancelled'].includes(k) ? ` <span class="n">${cnt[k]}</span>` : ''}</button>`).join('');
    $('[data-rows]', el).innerHTML = d.rows.length ? d.rows.map((r) => `
      <tr class="click" data-id="${r.id}">
        <td class="mono nowrap strong">${repairNo(r.id)}</td>
        <td><div class="strong">${esc(r.customer_name)}</div><div class="sub">${esc(r.customer_phone || '')}</div></td>
        <td><div>${esc([r.brand, r.model].filter(Boolean).join(' '))}</div><div class="sub">${esc((r.complaint || '').slice(0, 70))}</div></td>
        <td>${repairBadge(r.status)}</td>
        <td class="hide-m">${esc(r.technician_name || '—')}</td>
        <td class="hide-m nowrap"><div>${fmtDate(r.created_at, false)}</div><div class="sub">${ago(r.created_at)}</div></td>
        <td class="num">${r.final_price != null ? `<b>${money(r.final_price)}</b>` : r.estimated_price ? `<span class="faint">~${money(r.estimated_price)}</span>` : '—'}
          ${r.credit > 0 ? `<div class="sub red">Veresiye ${money(r.credit)}</div>` : ''}</td>
      </tr>`).join('') : emptyRow(7, q ? 'Aramaya uygun kayıt yok' : 'Bu durumda servis kaydı yok');
  };

  $('[data-tabs]', el).onclick = (e) => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    status = b.dataset.s;
    $('[data-q]', el).value = '';
    history.replaceState(null, '', `#/servis?durum=${status}`);
    load();
  };
  $('[data-q]', el).addEventListener('input', debounce(load, 250));
  $('[data-rows]', el).onclick = (e) => {
    const tr = e.target.closest('[data-id]');
    if (tr) navigate(`/servis/${tr.dataset.id}`);
  };
  await load();
}
