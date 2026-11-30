import {
  $, esc, icon, GET, POST, money, fmtDate, isAdmin, toast, formModal, field, moneyInp, methodSel, parseNum,
  repairBadge, repairNo, saleNo, LEDGER_TYPE, waLink, emptyRow, state,
} from '../lib.js';
import { customerForm } from './customers.js';
import { showSale } from './sales.js';

export default async function ({ el, params, actions, setTitle }) {
  const admin = isAdmin();
  const load = async () => {
    const c = await GET(`/api/customers/${params.id}`);
    setTitle(c.name);
    actions(`<a class="btn" href="#/musteriler">${icon('back')}<span class="hide-m">Müşteriler</span></a>
      <a class="btn" href="#/servis/yeni?musteri=${c.id}">${icon('wrench')}<span class="hide-m">Servis Kaydı</span></a>
      <button class="btn" data-edit>${icon('edit')}<span class="hide-m">Düzenle</span></button>`);
    $('[data-edit]').onclick = () => customerForm(c, load);
    const debtMsg = waLink(c.phone, `Merhaba ${c.name}, ${state.settings.shop_name} olarak hesabınızda ${money(c.balance)} tutarında bakiye bulunmaktadır. Bilginize sunarız.`);

    el.innerHTML = `
      <div class="split">
        <div class="stack">
          <div class="card">
            <div class="card-h"><h3>Cari Hesap Hareketleri</h3></div>
            <div class="table-wrap"><table class="t">
              <thead><tr><th>Tarih</th><th>İşlem</th><th class="hide-m">Açıklama</th><th class="num">Borç</th><th class="num">Ödeme</th></tr></thead>
              <tbody>${c.ledger.length ? c.ledger.map((l) => `<tr><td class="faint nowrap">${fmtDate(l.created_at)}</td>
                <td>${refLink(l)}</td><td class="hide-m small">${esc(l.note || '')}</td>
                <td class="num red">${l.amount > 0 ? money(l.amount) : ''}</td><td class="num green">${l.amount < 0 ? money(-l.amount) : ''}</td></tr>`).join('')
                : emptyRow(5, 'Veresiye / cari hareket yok')}</tbody></table></div>
          </div>
          <div class="card">
            <div class="card-h"><h3>Servis Kayıtları</h3><span class="badge plain">${c.repairs.length}</span></div>
            <div class="table-wrap"><table class="t"><tbody>${c.repairs.length ? c.repairs.map((r) => `
              <tr class="click" onclick="location.hash='#/servis/${r.id}'"><td class="mono">${repairNo(r.id)}</td><td>${esc([r.brand, r.model].filter(Boolean).join(' '))}</td>
              <td>${repairBadge(r.status)}</td><td class="faint hide-m">${fmtDate(r.created_at, false)}</td><td class="num">${money(r.final_price ?? r.estimated_price)}</td></tr>`).join('')
              : emptyRow(5, 'Servis kaydı yok')}</tbody></table></div>
          </div>
          <div class="card">
            <div class="card-h"><h3>Satışlar</h3><span class="badge plain">${c.sales.length}</span></div>
            <div class="table-wrap"><table class="t"><tbody data-sales>${c.sales.length ? c.sales.map((s) => `
              <tr class="click ${s.status === 'cancelled' ? 'dim' : ''}" data-sale="${s.id}"><td class="mono">${saleNo(s.id)}</td><td class="faint">${fmtDate(s.created_at)}</td>
              <td>${s.credit > 0 ? `<span class="badge b-red plain">Veresiye ${money(s.credit)}</span>` : ''}</td><td class="num strong">${money(s.total)}</td></tr>`).join('')
              : emptyRow(4, 'Satış yok')}</tbody></table></div>
          </div>
          ${c.devices_sold.length || c.devices_bought.length ? `<div class="card">
            <div class="card-h"><h3>Cihaz Alım / Satımları</h3></div>
            <div class="table-wrap"><table class="t"><tbody>
              ${c.devices_sold.map((d) => `<tr class="click" onclick="location.hash='#/cihazlar?id=${d.id}'"><td><span class="badge b-amber plain">Bize sattı</span></td><td>${esc(d.brand)} ${esc(d.model)}</td><td class="mono small">${esc(d.imei || '')}</td><td class="faint">${fmtDate(d.created_at, false)}</td>${admin ? `<td class="num">${money(d.buy_price)}</td>` : ''}</tr>`).join('')}
              ${c.devices_bought.map((d) => `<tr class="click" onclick="location.hash='#/cihazlar?id=${d.id}'"><td><span class="badge b-blue plain">Bizden aldı</span></td><td>${esc(d.brand)} ${esc(d.model)}</td><td class="mono small">${esc(d.imei || '')}</td><td class="faint">${fmtDate(d.sold_at, false)}</td>${admin ? '<td></td>' : ''}</tr>`).join('')}
            </tbody></table></div></div>` : ''}
        </div>

        <div class="stack" style="position:sticky;top:72px">
          <div class="card card-b center">
            <div class="lbl muted">Güncel Bakiye</div>
            <div class="sum-total ${c.balance > 0.009 ? 'red' : c.balance < -0.009 ? 'green' : ''}" style="margin:6px 0">${money(Math.abs(c.balance))}</div>
            <div class="small muted">${c.balance > 0.009 ? 'Müşteri size borçlu' : c.balance < -0.009 ? 'Müşterinin alacağı var' : 'Borç yok'}</div>
            <div class="stack mt">
              <button class="btn success lg" data-pay style="width:100%">${icon('coins')} Tahsilat Al</button>
              ${admin ? `<button class="btn" data-debt style="width:100%">${icon('plus')} Manuel Borç Kaydı</button>` : ''}
              ${c.balance > 0.009 && debtMsg ? `<a class="btn wa" href="${debtMsg}" target="_blank" rel="noopener" style="width:100%">${icon('wa')} Borç Hatırlat</a>` : ''}
            </div>
          </div>
          <div class="card"><div class="card-h"><h3>Bilgiler</h3></div><div class="card-b">
            <dl class="kv" style="grid-template-columns:90px 1fr">
              <dt>Telefon</dt><dd>${c.phone ? `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : '—'}</dd>
              ${c.tc_no ? `<dt>TC</dt><dd class="mono">${esc(c.tc_no)}</dd>` : ''}
              ${c.address ? `<dt>Adres</dt><dd>${esc(c.address)}</dd>` : ''}
              ${c.notes ? `<dt>Not</dt><dd>${esc(c.notes)}</dd>` : ''}
              <dt>Kayıt</dt><dd>${fmtDate(c.created_at, false)}</dd>
            </dl></div></div>
        </div>
      </div>`;

    $('[data-sales]', el).onclick = (e) => { const tr = e.target.closest('[data-sale]'); if (tr) showSale(+tr.dataset.sale, load); };
    $('[data-pay]', el).onclick = () => formModal({
      title: `Tahsilat: ${c.name}`, size: 'sm', submitText: 'Tahsil Et', submitClass: 'success',
      body: `<div class="stack">${field('Tutar', moneyInp('amount', c.balance > 0 ? String(c.balance).replace('.', ',') : ''), { req: true })}
        ${field('Ödeme yöntemi', methodSel())}${field('Açıklama', '<input class="input" name="note" placeholder="Tahsilat">')}</div>`,
      onSubmit: async (d) => { await POST(`/api/customers/${c.id}/payment`, { ...d, amount: parseNum(d.amount) }); toast('Tahsilat kaydedildi'); load(); },
    });
    $('[data-debt]', el)?.addEventListener('click', () => formModal({
      title: 'Manuel Borç Kaydı', size: 'sm',
      body: `<div class="stack"><p class="small muted" style="margin:0">Deftere yazılı eski veresiyeleri aktarmak için kullanın. Eksi değer borcu azaltır (kasaya para girmez).</p>
        ${field('Tutar', moneyInp('amount'), { req: true })}${field('Açıklama', '<input class="input" name="note" placeholder="Örn: Eski defterden devir">')}</div>`,
      onSubmit: async (d) => { await POST(`/api/customers/${c.id}/debt`, { ...d, amount: parseNum(d.amount) }); toast('Kaydedildi'); load(); },
    }));
  };
  await load();
}

function refLink(l) {
  const t = LEDGER_TYPE[l.type] || l.type;
  if (l.ref_type === 'repair') return `<a href="#/servis/${l.ref_id}">${t}</a>`;
  return t;
}
