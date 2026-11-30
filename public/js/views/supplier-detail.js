import { $, esc, icon, GET, POST, money, fmtDate, toast, formModal, field, moneyInp, methodSel, parseNum, LEDGER_TYPE, emptyRow } from '../lib.js';
import { supplierForm } from './suppliers.js';

export default async function ({ el, params, actions, setTitle }) {
  const load = async () => {
    const s = await GET(`/api/suppliers/${params.id}`);
    setTitle(s.name);
    actions(`<a class="btn" href="#/tedarikciler">${icon('back')}<span class="hide-m">Tedarikçiler</span></a>
      <a class="btn" href="#/alim/yeni">${icon('truck')}<span class="hide-m">Mal Alımı</span></a>
      <button class="btn" data-edit>${icon('edit')}<span class="hide-m">Düzenle</span></button>`);
    $('[data-edit]').onclick = () => supplierForm(s, load);
    el.innerHTML = `
      <div class="split">
        <div class="card">
          <div class="card-h"><h3>Cari Hesap Hareketleri</h3></div>
          <div class="table-wrap"><table class="t">
            <thead><tr><th>Tarih</th><th>İşlem</th><th class="hide-m">Açıklama</th><th class="num">Borç</th><th class="num">Ödeme</th></tr></thead>
            <tbody>${s.ledger.length ? s.ledger.map((l) => `<tr><td class="faint nowrap">${fmtDate(l.created_at)}</td><td>${LEDGER_TYPE[l.type] || l.type}</td>
              <td class="hide-m small">${esc(l.note || '')}</td><td class="num red">${l.amount > 0 ? money(l.amount) : ''}</td><td class="num green">${l.amount < 0 ? money(-l.amount) : ''}</td></tr>`).join('')
              : emptyRow(5, 'Hareket yok')}</tbody></table></div>
        </div>
        <div class="stack">
          <div class="card card-b center">
            <div class="lbl muted">Tedarikçiye Borcumuz</div>
            <div class="sum-total ${s.balance > 0.009 ? 'red' : ''}" style="margin:6px 0">${money(Math.max(0, s.balance))}</div>
            ${s.balance < -0.009 ? `<div class="small green">Fazla ödeme / alacak: ${money(-s.balance)}</div>` : ''}
            <div class="stack mt">
              <button class="btn primary lg" data-pay style="width:100%">${icon('coins')} Ödeme Yap</button>
              <button class="btn" data-debt style="width:100%">${icon('plus')} Manuel Borç / Devir</button>
            </div>
          </div>
          <div class="card"><div class="card-h"><h3>Bilgiler</h3></div><div class="card-b"><dl class="kv" style="grid-template-columns:90px 1fr">
            <dt>Telefon</dt><dd>${s.phone ? `<a href="tel:${esc(s.phone)}">${esc(s.phone)}</a>` : '—'}</dd>
            <dt>Yetkili</dt><dd>${esc(s.contact || '—')}</dd>
            ${s.address ? `<dt>Adres</dt><dd>${esc(s.address)}</dd>` : ''}${s.notes ? `<dt>Not</dt><dd>${esc(s.notes)}</dd>` : ''}
          </dl></div></div>
          <div class="card"><div class="card-h"><h3>Son Alımlar</h3></div>
            ${s.purchases.length ? s.purchases.slice(0, 10).map((p) => `<div class="list-item"><div class="grow">#${p.id} · <span class="faint">${fmtDate(p.created_at, false)}</span></div><b>${money(p.total)}</b></div>`).join('') : '<div class="empty" style="padding:20px">Alım yok</div>'}
          </div>
        </div>
      </div>`;
    $('[data-pay]', el).onclick = () => formModal({
      title: `Ödeme: ${s.name}`, size: 'sm', submitText: 'Ödemeyi Kaydet',
      body: `<div class="stack">${field('Tutar', moneyInp('amount', s.balance > 0 ? String(s.balance).replace('.', ',') : ''), { req: true })}${field('Ödeme yöntemi', methodSel())}
        ${field('Açıklama', '<input class="input" name="note" placeholder="Ödeme">')}</div>`,
      onSubmit: async (d) => { await POST(`/api/suppliers/${s.id}/payment`, { ...d, amount: parseNum(d.amount) }); toast('Ödeme kaydedildi, kasadan düşüldü'); load(); },
    });
    $('[data-debt]', el).onclick = () => formModal({
      title: 'Manuel Borç / Devir', size: 'sm',
      body: `<div class="stack"><p class="small muted" style="margin:0">Programa geçmeden önceki borcunuzu aktarmak için kullanın. Eksi değer borcu azaltır.</p>
        ${field('Tutar', moneyInp('amount'), { req: true })}${field('Açıklama', '<input class="input" name="note" placeholder="Örn: Devir bakiyesi">')}</div>`,
      onSubmit: async (d) => { await POST(`/api/suppliers/${s.id}/debt`, { ...d, amount: parseNum(d.amount) }); toast('Kaydedildi'); load(); },
    });
  };
  await load();
}
