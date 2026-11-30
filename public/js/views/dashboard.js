import { GET, esc, icon, money, isAdmin, fmtDate, ago, REPAIR, repairBadge, repairNo, saleNo, state, waLink, fillTemplate } from '../lib.js';

export default async function ({ el, actions }) {
  actions(`<a class="btn" href="#/servis/yeni">${icon('wrench')}<span class="hide-m">Servis Kaydı</span></a>
           <a class="btn primary" href="#/satis">${icon('cart')}<span class="hide-m">Hızlı Satış</span></a>`);
  const d = await GET('/api/dashboard');
  const admin = isAdmin();
  const openRepairs = d.repair_counts.reduce((s, c) => s + c.n, 0);
  const stat = (ic, color, lbl, val, sub = '', href = '') => `
    <${href ? `a href="${href}" style="text-decoration:none;color:inherit"` : 'div'} class="card stat">
      <div class="ic ${color}">${icon(ic)}</div>
      <div><div class="lbl">${lbl}</div><div class="val">${val}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
    </${href ? 'a' : 'div'}>`;

  el.innerHTML = `
    <div class="grid g4">
      ${stat('cart', 'purple', 'Bugünkü Satış', money(d.sales_total), `${d.sales_count} satış`, '#/satislar')}
      ${stat('wrench', 'blue', 'Bugün Teslim Edilen Servis', money(d.repairs_total), `${d.repairs_delivered} cihaz`)}
      ${admin
        ? stat('trend', 'green', 'Bugünkü Brüt Kâr', money(d.profit_today), 'Satış + servis')
        : stat('wallet', 'green', 'Bugünkü Net Kasa', money(d.net_cash_today), 'Giriş - çıkış', '#/kasa')}
      ${stat('coins', 'amber', 'Müşteri Alacakları', money(d.receivables), 'Toplam veresiye', '#/musteriler?borclu=1')}
    </div>
    ${admin ? `<div class="grid g4 mt">
      ${stat('wallet', 'green', 'Bugünkü Net Kasa', money(d.net_cash_today), 'Tüm ödeme yöntemleri', '#/kasa')}
      ${stat('box', 'purple', 'Stok Değeri (Maliyet)', money(d.stock_value), 'Aksesuar ve parça')}
      ${stat('phone', 'blue', 'Stoktaki Cihazlar', d.device_stock + ' adet', money(d.device_value) + ' maliyet', '#/cihazlar')}
      ${stat('truck', 'red', 'Tedarikçilere Borç', money(d.payables), '', '#/tedarikciler')}
    </div>` : ''}

    <div class="grid g3 mt">
      <div class="card">
        <div class="card-h"><h3>Servisteki Cihazlar</h3><span class="badge b-purple plain">${openRepairs}</span><div class="spacer"></div><a class="small" href="#/servis">Tümü →</a></div>
        <div class="card-b">
          ${openRepairs ? Object.entries(REPAIR).filter(([k]) => !['delivered', 'cancelled'].includes(k)).map(([k, v]) => {
            const n = d.repair_counts.find((c) => c.status === k)?.n || 0;
            return `<a href="#/servis?durum=${k}" class="row" style="justify-content:space-between;padding:7px 0;color:inherit;text-decoration:none;border-bottom:1px solid var(--border)">
              ${repairBadge(k)}<b>${n}</b></a>`;
          }).join('') : `<div class="empty" style="padding:20px">Serviste bekleyen cihaz yok</div>`}
        </div>
      </div>

      <div class="card">
        <div class="card-h"><h3>Teslime Hazır</h3><span class="badge b-green plain">${d.ready_repairs.length}</span></div>
        ${d.ready_repairs.length ? d.ready_repairs.map((r) => {
          const wa = waLink(r.customer_phone, fillTemplate(state.settings.wa_ready_template, {
            musteri: r.customer_name, cihaz: [r.brand, r.model].filter(Boolean).join(' '), servisNo: repairNo(r.id),
            tutar: money(r.estimated_price), dukkan: state.settings.shop_name,
          }));
          return `<div class="list-item">
            <div class="grow"><a class="title" href="#/servis/${r.id}" style="color:inherit;display:block">${esc(r.customer_name)}</a>
              <div class="small muted">${esc([r.brand, r.model].filter(Boolean).join(' '))} · ${ago(r.ready_at)}</div></div>
            ${wa ? `<a class="btn wa sm icon" href="${wa}" target="_blank" rel="noopener" title="WhatsApp ile haber ver">${icon('wa')}</a>` : ''}
          </div>`;
        }).join('') : '<div class="empty" style="padding:28px">Hazır bekleyen cihaz yok</div>'}
      </div>

      <div class="card">
        <div class="card-h"><h3>Kritik Stok</h3><span class="badge ${d.low_stock_count ? 'b-red' : 'b-green'} plain">${d.low_stock_count}</span><div class="spacer"></div><a class="small" href="#/stok?az=1">Tümü →</a></div>
        ${d.low_stock.length ? d.low_stock.map((p) => `
          <div class="list-item"><div class="grow"><div class="title">${esc(p.name)}</div><div class="small faint">Kritik seviye: ${p.min_stock}</div></div>
          <span class="badge ${p.stock <= 0 ? 'b-red' : 'b-amber'} plain">${p.stock} adet</span></div>`).join('')
          : '<div class="empty" style="padding:28px">Tüm ürünlerde stok yeterli</div>'}
      </div>
    </div>

    <div class="card mt">
      <div class="card-h"><h3>Son Satışlar</h3><div class="spacer"></div><a class="small" href="#/satislar">Satış geçmişi →</a></div>
      <div class="table-wrap"><table class="t">
        <thead><tr><th>Fiş</th><th>Ürünler</th><th class="hide-m">Müşteri</th><th class="hide-m">Zaman</th><th class="num">Tutar</th></tr></thead>
        <tbody>${d.recent_sales.length ? d.recent_sales.map((s) => `
          <tr class="${s.status === 'cancelled' ? 'dim' : ''}"><td class="mono">${saleNo(s.id)}</td>
          <td>${esc((s.items_text || '').slice(0, 80))}</td><td class="hide-m">${esc(s.customer_name || '—')}</td>
          <td class="hide-m faint">${fmtDate(s.created_at)}</td><td class="num strong">${money(s.total)}</td></tr>`).join('')
          : '<tr><td colspan="5"><div class="empty">Henüz satış yok. <a href="#/satis">İlk satışı yapın →</a></div></td></tr>'}
        </tbody></table></div>
    </div>`;
}
