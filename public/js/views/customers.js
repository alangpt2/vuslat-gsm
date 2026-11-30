import { $, esc, icon, GET, POST, PUT, qs, money, fmtDate, toast, formModal, field, inp, area, emptyRow, debounce, navigate, downloadCSV } from '../lib.js';

export function customerForm(c, onSaved) {
  const isNew = !c;
  c = c || {};
  formModal({
    title: isNew ? 'Yeni Müşteri' : 'Müşteriyi Düzenle',
    body: `<div class="form-grid">
      ${field('Ad Soyad', inp('name', c.name, 'autocomplete="off"'), { req: true, full: true })}
      ${field('Telefon', inp('phone', c.phone, 'inputmode="tel" placeholder="05xx xxx xx xx" autocomplete="off"'))}
      ${field('TC Kimlik No', inp('tc_no', c.tc_no, 'inputmode="numeric" maxlength="11" autocomplete="off"'), { hint: '2. el cihaz alımlarında gerekli' })}
      ${field('Adres', area('address', c.address, 'rows="2"'), { full: true })}
      ${field('Not', area('notes', c.notes, 'rows="2"'), { full: true })}
    </div>`,
    onSubmit: async (d) => {
      const r = isNew ? await POST('/api/customers', d) : await PUT(`/api/customers/${c.id}`, d);
      toast(isNew ? 'Müşteri eklendi' : 'Kaydedildi');
      onSaved?.(r.id || c.id);
    },
  });
}

export default async function ({ el, actions, query }) {
  actions(`<button class="btn" data-csv>${icon('download')}<span class="hide-m">Excel</span></button>
    <button class="btn primary" data-new>${icon('plus')} Yeni Müşteri</button>`);
  let debt = query.borclu === '1';
  let rows = [];
  el.innerHTML = `
    <div class="card card-b" style="padding:14px"><div class="row">
      <div class="search" style="flex:1;min-width:240px">${icon('search')}<input class="input" data-q placeholder="Ad, telefon veya TC ile ara…"></div>
      <div class="seg" data-f><button data-d="0" class="${debt ? '' : 'on'}">Tümü</button><button data-d="1" class="${debt ? 'on' : ''}">Borçlular</button></div>
    </div></div>
    <div class="card mt"><div class="table-wrap"><table class="t">
      <thead><tr><th>Müşteri</th><th>Telefon</th><th class="hide-m">Kayıt</th><th class="num">Bakiye</th></tr></thead>
      <tbody data-rows></tbody><tfoot data-foot></tfoot></table></div></div>`;
  const load = async () => {
    rows = await GET('/api/customers' + qs({ q: $('[data-q]', el).value.trim(), debt: debt ? '1' : '' }));
    $('[data-rows]', el).innerHTML = rows.length ? rows.map((c) => `
      <tr class="click" data-id="${c.id}"><td class="strong">${esc(c.name)}${c.notes ? `<div class="sub">${esc(c.notes.slice(0, 60))}</div>` : ''}</td>
      <td>${esc(c.phone || '—')}</td><td class="hide-m faint">${fmtDate(c.created_at, false)}</td>
      <td class="num">${c.balance > 0.009 ? `<span class="badge b-red plain">Borç ${money(c.balance)}</span>` : c.balance < -0.009 ? `<span class="badge b-green plain">Alacak ${money(-c.balance)}</span>` : '<span class="faint">—</span>'}</td></tr>`).join('')
      : emptyRow(4, debt ? 'Borçlu müşteri yok' : 'Müşteri bulunamadı');
    const totalDebt = rows.reduce((s, c) => s + Math.max(0, c.balance), 0);
    $('[data-foot]', el).innerHTML = debt && rows.length ? `<tr><td colspan="3">${rows.length} borçlu müşteri</td><td class="num red">${money(totalDebt)}</td></tr>` : '';
  };
  $('[data-q]', el).addEventListener('input', debounce(load, 250));
  $('[data-f]', el).onclick = (e) => {
    const b = e.target.closest('[data-d]');
    if (!b) return;
    debt = b.dataset.d === '1';
    el.querySelectorAll('[data-d]').forEach((x) => x.classList.toggle('on', x === b));
    load();
  };
  $('[data-rows]', el).onclick = (e) => { const tr = e.target.closest('[data-id]'); if (tr) navigate(`/musteriler/${tr.dataset.id}`); };
  $('[data-new]').onclick = () => customerForm(null, (id) => navigate(`/musteriler/${id}`));
  $('[data-csv]').onclick = () => downloadCSV('musteriler.csv', [
    { label: 'Ad Soyad', key: 'name' }, { label: 'Telefon', key: 'phone' }, { label: 'TC', key: 'tc_no' },
    { label: 'Adres', key: 'address' }, { label: 'Bakiye (Borç)', key: 'balance' }, { label: 'Kayıt', get: (c) => fmtDate(c.created_at) },
  ], rows);
  await load();
}
