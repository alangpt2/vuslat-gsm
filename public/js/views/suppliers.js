import { $, esc, icon, GET, POST, PUT, money, toast, formModal, field, inp, area, emptyRow, navigate } from '../lib.js';

export function supplierForm(s, onSaved) {
  const isNew = !s;
  s = s || {};
  formModal({
    title: isNew ? 'Yeni Tedarikçi' : 'Tedarikçiyi Düzenle',
    body: `<div class="form-grid">
      ${field('Firma adı', inp('name', s.name, 'autocomplete="off"'), { req: true, full: true })}
      ${field('Telefon', inp('phone', s.phone, 'inputmode="tel" autocomplete="off"'))}
      ${field('Yetkili kişi', inp('contact', s.contact, 'autocomplete="off"'))}
      ${field('Adres', area('address', s.address, 'rows="2"'), { full: true })}
      ${field('Not', area('notes', s.notes, 'rows="2"'), { full: true })}
    </div>`,
    onSubmit: async (d) => {
      const r = isNew ? await POST('/api/suppliers', d) : await PUT(`/api/suppliers/${s.id}`, d);
      toast('Kaydedildi');
      onSaved?.(r.id || s.id);
    },
  });
}

export default async function ({ el, actions }) {
  actions(`<button class="btn primary" data-new>${icon('plus')} Yeni Tedarikçi</button>`);
  const rows = await GET('/api/suppliers');
  const total = rows.reduce((s, r) => s + Math.max(0, r.balance), 0);
  el.innerHTML = `
    <div class="card"><div class="table-wrap"><table class="t">
      <thead><tr><th>Firma</th><th>Telefon</th><th class="hide-m">Yetkili</th><th class="num">Borcumuz</th></tr></thead>
      <tbody>${rows.length ? rows.map((s) => `<tr class="click" data-id="${s.id}"><td class="strong">${esc(s.name)}</td><td>${esc(s.phone || '—')}</td>
        <td class="hide-m">${esc(s.contact || '—')}</td><td class="num">${s.balance > 0.009 ? `<span class="badge b-red plain">${money(s.balance)}</span>` : s.balance < -0.009 ? `<span class="badge b-green plain">Alacak ${money(-s.balance)}</span>` : '<span class="faint">—</span>'}</td></tr>`).join('')
        : emptyRow(4, 'Henüz tedarikçi eklenmemiş')}</tbody>
      ${rows.length ? `<tfoot><tr><td colspan="3">Toplam borç</td><td class="num red">${money(total)}</td></tr></tfoot>` : ''}
    </table></div></div>`;
  el.onclick = (e) => { const tr = e.target.closest('[data-id]'); if (tr) navigate(`/tedarikciler/${tr.dataset.id}`); };
  $('[data-new]').onclick = () => supplierForm(null, (id) => navigate(`/tedarikciler/${id}`));
}
