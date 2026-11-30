import { $, esc, icon, GET, qs, money, num, fmtDate, monthStart, emptyRow, METHOD, CASH_CAT, downloadCSV } from '../lib.js';
import { dateFilter } from '../components.js';

export default async function ({ el, actions }) {
  actions(`<button class="btn" data-csv>${icon('download')}<span class="hide-m">Excel</span></button>
    <button class="btn" onclick="window.print()">${icon('print')}<span class="hide-m">Yazdır</span></button>`);
  el.innerHTML = `<div class="card card-b" style="padding:14px"><div data-dates></div></div><div data-body class="mt"></div>`;
  let range = {};
  let d;
  const load = async () => {
    d = await GET('/api/reports' + qs(range));
    const dev = d.split.find((s) => s.kind === 'device') || { gross: 0, cost: 0 };
    const acc = d.split.find((s) => s.kind === 'product') || { gross: 0, cost: 0 };
    const maxDay = Math.max(1, ...d.daily.map((x) => x.sales + x.repairs));
    const stat = (ic, color, lbl, val, sub = '') => `<div class="card stat"><div class="ic ${color}">${icon(ic)}</div><div><div class="lbl">${lbl}</div><div class="val">${val}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div></div>`;
    $('[data-body]', el).innerHTML = `
      <div class="grid g4">
        ${stat('cart', 'purple', 'Satış Cirosu', money(d.sales.revenue), `${d.sales.count} satış · İndirim ${money(d.sales.discount)}`)}
        ${stat('wrench', 'blue', 'Servis Cirosu', money(d.repairs.revenue), `${d.repairs.count} cihaz teslim`)}
        ${stat('minus', 'red', 'Giderler', money(d.expenses), 'Kira, fatura vb.')}
        ${stat('trend', d.net_profit >= 0 ? 'green' : 'red', 'NET KÂR', money(d.net_profit), 'Satış kârı + servis kârı − gider')}
      </div>

      <div class="grid g2 mt">
        <div class="card"><div class="card-h"><h3>Kâr Dağılımı</h3></div><div class="table-wrap"><table class="t">
          <thead><tr><th>Kalem</th><th class="num">Ciro</th><th class="num">Maliyet</th><th class="num">Kâr</th><th class="num">Marj</th></tr></thead>
          <tbody>
            ${row('Aksesuar / Ürün satışı', acc.gross, acc.cost)}
            ${row('Telefon cihazı satışı', dev.gross, dev.cost)}
            ${d.sales.discount ? `<tr><td>Satış indirimleri</td><td class="num red">−${money(d.sales.discount)}</td><td></td><td class="num red">−${money(d.sales.discount)}</td><td></td></tr>` : ''}
            ${row('Teknik servis', d.repairs.revenue, d.repairs.parts_cost)}
            <tr><td>Giderler</td><td></td><td class="num">${money(d.expenses)}</td><td class="num red">−${money(d.expenses)}</td><td></td></tr>
          </tbody>
          <tfoot><tr><td>Net</td><td class="num">${money(d.sales.revenue + d.repairs.revenue)}</td><td></td><td class="num ${d.net_profit >= 0 ? 'green' : 'red'}">${money(d.net_profit)}</td><td></td></tr></tfoot>
        </table></div></div>

        <div class="card"><div class="card-h"><h3>Günlük Ciro</h3><div class="spacer"></div>
          <div class="legend"><span><i style="background:#fff"></i>Satış</span><span><i style="background:rgba(255,255,255,.28)"></i>Servis</span></div></div>
          <div class="card-b">${d.daily.length ? `
            <div class="bars">${d.daily.map((x) => `<div class="bar" data-tip="${fmtDate(x.d, false)}\nSatış: ${money(x.sales)}\nServis: ${money(x.repairs)}">
              <span class="r" style="height:${(x.repairs / maxDay) * 100}%"></span><span class="s" style="height:${(x.sales / maxDay) * 100}%"></span></div>`).join('')}</div>
            <div class="bar-labels">${d.daily.map((x) => `<span>${x.d.slice(8, 10)}</span>`).join('')}</div>` : '<div class="empty">Veri yok</div>'}
          </div></div>
      </div>

      <div class="grid g2 mt">
        <div class="card"><div class="card-h"><h3>Kategori Bazında Satış</h3></div><div class="table-wrap"><table class="t">
          <thead><tr><th>Kategori</th><th class="num">Adet</th><th class="num">Ciro</th><th class="num">Kâr</th></tr></thead>
          <tbody>${d.by_category.length ? d.by_category.map((c) => `<tr><td>${esc(c.name)}</td><td class="num">${num(c.qty)}</td><td class="num">${money(c.revenue)}</td><td class="num green">${money(c.profit)}</td></tr>`).join('') : emptyRow(4, 'Satış yok')}</tbody></table></div></div>
        <div class="card"><div class="card-h"><h3>En Çok Satan Ürünler</h3></div><div class="table-wrap"><table class="t">
          <thead><tr><th>Ürün</th><th class="num">Adet</th><th class="num">Ciro</th><th class="num">Kâr</th></tr></thead>
          <tbody>${d.top_products.length ? d.top_products.map((p) => `<tr><td>${esc(p.name)}</td><td class="num">${num(p.qty)}</td><td class="num">${money(p.revenue)}</td><td class="num green">${money(p.profit)}</td></tr>`).join('') : emptyRow(4, 'Satış yok')}</tbody></table></div></div>
      </div>

      <div class="grid g3 mt">
        <div class="card"><div class="card-h"><h3>Ödeme Yöntemleri</h3></div><div class="table-wrap"><table class="t">
          <thead><tr><th>Yöntem</th><th class="num">Giriş</th><th class="num">Çıkış</th></tr></thead>
          <tbody>${Object.entries(METHOD).map(([k, l]) => {
            const i = d.cash_by_method.find((c) => c.method === k && c.direction === 'in')?.total || 0;
            const o = d.cash_by_method.find((c) => c.method === k && c.direction === 'out')?.total || 0;
            return `<tr><td>${l}</td><td class="num green">${money(i)}</td><td class="num red">${money(o)}</td></tr>`;
          }).join('')}</tbody></table></div></div>
        <div class="card"><div class="card-h"><h3>Personel Satışları</h3></div><div class="table-wrap"><table class="t">
          <thead><tr><th>Personel</th><th class="num">Adet</th><th class="num">Ciro</th></tr></thead>
          <tbody>${d.by_user.length ? d.by_user.map((u) => `<tr><td>${esc(u.name || '—')}</td><td class="num">${u.cnt}</td><td class="num">${money(u.revenue)}</td></tr>`).join('') : emptyRow(3, 'Satış yok')}</tbody></table></div></div>
        <div class="card"><div class="card-h"><h3>Kasa Hareket Özeti</h3></div><div class="table-wrap"><table class="t">
          <tbody>${d.cash_by_category.length ? d.cash_by_category.map((c) => `<tr><td>${CASH_CAT[c.category] || c.category} <span class="faint small">(${c.cnt})</span></td>
            <td class="num ${c.direction === 'in' ? 'green' : 'red'}">${c.direction === 'in' ? '+' : '−'}${money(c.total)}</td></tr>`).join('') : emptyRow(2, 'Hareket yok')}</tbody></table></div></div>
      </div>

      ${d.expense_list.length ? `<div class="card mt"><div class="card-h"><h3>Gider Listesi</h3></div><div class="table-wrap"><table class="t">
        <tbody>${d.expense_list.map((x) => `<tr><td class="faint nowrap">${fmtDate(x.created_at)}</td><td>${esc(x.note)}</td><td class="num red">${money(x.amount)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
      <p class="small faint mt">Not: Kâr hesabı, ürünlerin ortalama alış maliyeti üzerinden yapılır. Veresiye satışlar satış anında ciroya dahil edilir. 2. el cihaz alımları cihaz satılana kadar kâra yansımaz (dönemde ${d.devices_bought.cnt} cihaz, ${money(d.devices_bought.total)} alım).</p>`;
  };
  const row = (l, g, c) => `<tr><td>${l}</td><td class="num">${money(g)}</td><td class="num faint">${money(c)}</td><td class="num green">${money(g - c)}</td><td class="num faint">${g ? '%' + Math.round(((g - c) / g) * 100) : '—'}</td></tr>`;

  range = dateFilter($('[data-dates]', el), { from: monthStart(), onChange: (r) => { range = r; load(); } }).get();
  $('[data-csv]').onclick = () => downloadCSV(`rapor_${range.from}_${range.to}.csv`, [
    { label: 'Kalem', key: 'k' }, { label: 'Tutar', key: 'v' },
  ], [
    { k: 'Satış cirosu', v: d.sales.revenue }, { k: 'Satış maliyeti', v: d.sales.cost }, { k: 'Satış kârı', v: d.sales.profit },
    { k: 'İndirimler', v: d.sales.discount }, { k: 'Veresiye satış', v: d.sales.credit },
    { k: 'Servis cirosu', v: d.repairs.revenue }, { k: 'Servis parça maliyeti', v: d.repairs.parts_cost }, { k: 'Servis kârı', v: d.repairs.profit },
    { k: 'Giderler', v: d.expenses }, { k: 'NET KÂR', v: d.net_profit },
    ...d.by_category.map((c) => ({ k: 'Kategori: ' + c.name, v: c.revenue })),
  ]);
  await load();
}
