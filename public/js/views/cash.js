import {
  $, esc, icon, GET, POST, DEL, qs, money, fmtDate, isAdmin, toast, fail, formModal, field, moneyInp, methodSel, sel,
  parseNum, emptyRow, confirmBox, METHOD, CASH_CAT, downloadCSV,
} from '../lib.js';
import { dateFilter } from '../components.js';

const EXPENSES = ['Kira', 'Elektrik / Su / Doğalgaz', 'İnternet / Telefon', 'Personel maaşı', 'Yemek / Çay', 'Vergi / Muhasebe', 'Kargo', 'Temizlik', 'Diğer'];

export default async function ({ el, actions }) {
  const admin = isAdmin();
  actions(`${admin ? `<button class="btn" data-csv>${icon('download')}<span class="hide-m">Excel</span></button>` : ''}
    <button class="btn" data-io>${icon('wallet')}<span class="hide-m">Para Giriş/Çıkış</span></button>
    <button class="btn primary" data-exp>${icon('minus')} Gider Ekle</button>`);
  el.innerHTML = `
    ${admin ? '<div class="card card-b" style="padding:14px"><div class="row"><div data-dates></div><div class="spacer"></div><select class="input" data-m style="width:150px"><option value="">Tüm yöntemler</option>' + Object.entries(METHOD).map(([k, l]) => `<option value="${k}">${l}</option>`).join('') + '</select></div></div>' : '<div class="card card-b small muted" style="padding:12px 16px">Bugünün kasa hareketleri gösteriliyor.</div>'}
    <div class="grid g4 mt" data-stats></div>
    <div class="card mt"><div class="table-wrap"><table class="t">
      <thead><tr><th>Saat</th><th>İşlem</th><th>Açıklama</th><th class="hide-m">Yöntem</th><th class="hide-m">Kullanıcı</th><th class="num">Giriş</th><th class="num">Çıkış</th><th></th></tr></thead>
      <tbody data-rows></tbody></table></div></div>`;

  let range = {};
  let data;
  const load = async () => {
    data = await GET('/api/cash' + qs({ ...range, method: $('[data-m]', el)?.value }));
    const t = data.totals;
    const net = (k) => t[k].in - t[k].out;
    const totalIn = t.cash.in + t.card.in + t.transfer.in;
    const totalOut = t.cash.out + t.card.out + t.transfer.out;
    $('[data-stats]', el).innerHTML = `
      <div class="card stat"><div class="ic green">${icon('wallet')}</div><div><div class="lbl">Kasadaki Nakit (şu an)</div><div class="val">${money(data.drawer_cash)}</div><div class="sub">Tüm zamanlar nakit bakiye</div></div></div>
      <div class="card stat"><div class="ic purple">${icon('coins')}</div><div><div class="lbl">Nakit (dönem)</div><div class="val">${money(net('cash'))}</div><div class="sub">+${money(t.cash.in)} / −${money(t.cash.out)}</div></div></div>
      <div class="card stat"><div class="ic blue">${icon('receipt')}</div><div><div class="lbl">Kart + Havale (dönem)</div><div class="val">${money(net('card') + net('transfer'))}</div><div class="sub">Kart ${money(net('card'))} · Havale ${money(net('transfer'))}</div></div></div>
      <div class="card stat"><div class="ic ${totalIn - totalOut >= 0 ? 'green' : 'red'}">${icon('trend')}</div><div><div class="lbl">Dönem Net</div><div class="val">${money(totalIn - totalOut)}</div><div class="sub">Giriş ${money(totalIn)} · Çıkış ${money(totalOut)}</div></div></div>`;
    $('[data-rows]', el).innerHTML = data.rows.length ? data.rows.map((c) => `
      <tr><td class="nowrap faint">${range.from === range.to || !admin ? c.created_at.slice(11, 16) : fmtDate(c.created_at)}</td>
        <td><span class="badge ${c.direction === 'in' ? 'b-green' : 'b-red'} plain">${CASH_CAT[c.category] || c.category}</span></td>
        <td>${refLink(c)}${c.party_name ? `<div class="sub">${esc(c.party_name)}</div>` : ''}</td>
        <td class="hide-m">${METHOD[c.method]}</td><td class="hide-m small faint">${esc(c.user_name || '')}</td>
        <td class="num green strong">${c.direction === 'in' ? money(c.amount) : ''}</td>
        <td class="num red strong">${c.direction === 'out' ? money(c.amount) : ''}</td>
        <td class="right">${admin && ['expense', 'manual_in', 'manual_out'].includes(c.category) ? `<button class="btn ghost sm icon danger" data-del="${c.id}" title="Sil">${icon('trash')}</button>` : ''}</td></tr>`).join('')
      : emptyRow(8, 'Bu aralıkta kasa hareketi yok');
  };
  const refLink = (c) => {
    const n = esc(c.note || '');
    if (c.ref_type === 'repair') return `<a href="#/servis/${c.ref_id}">${n}</a>`;
    return n;
  };

  if (admin) {
    range = dateFilter($('[data-dates]', el), { onChange: (r) => { range = r; load(); } }).get();
    $('[data-m]', el).onchange = load;
  }
  $('[data-rows]', el).onclick = async (e) => {
    const b = e.target.closest('[data-del]');
    if (!b) return;
    if (!(await confirmBox('Bu kasa hareketi silinecek.', { danger: true, okText: 'Sil' }))) return;
    try { await DEL(`/api/cash/${b.dataset.del}`); toast('Silindi'); load(); } catch (err) { fail(err); }
  };
  $('[data-exp]').onclick = () => formModal({
    title: 'Gider Ekle', size: 'sm', submitText: 'Gideri Kaydet',
    body: `<div class="stack">
      ${field('Gider türü', sel('type', EXPENSES.map((x) => [x, x]), 'Kira'))}
      ${field('Tutar', moneyInp('amount'), { req: true })}
      ${field('Ödeme yöntemi', methodSel())}
      ${field('Açıklama', '<input class="input" name="detail" placeholder="İsteğe bağlı detay">')}</div>`,
    onSubmit: async (d) => {
      await POST('/api/cash', { category: 'expense', amount: parseNum(d.amount), method: d.method, note: d.detail ? `${d.type} - ${d.detail}` : d.type });
      toast('Gider kaydedildi'); load();
    },
  });
  $('[data-io]').onclick = () => formModal({
    title: 'Kasaya Para Giriş / Çıkış', size: 'sm',
    body: `<div class="stack">
      <p class="small muted" style="margin:0">Açılış bakiyesi, patronun kasadan para alması, bozuk para eklenmesi gibi satış dışı hareketler için.</p>
      ${field('İşlem', sel('category', [['manual_in', 'Kasaya para girişi'], ['manual_out', 'Kasadan para çıkışı']], 'manual_in'))}
      ${field('Tutar', moneyInp('amount'), { req: true })}
      ${field('Yöntem', methodSel())}
      ${field('Açıklama', '<input class="input" name="note" placeholder="Örn: Açılış bakiyesi / Patron aldı">', { req: true })}</div>`,
    onSubmit: async (d) => { await POST('/api/cash', { ...d, amount: parseNum(d.amount) }); toast('Kaydedildi'); load(); },
  });
  $('[data-csv]')?.addEventListener('click', () => downloadCSV(`kasa_${range.from}_${range.to}.csv`, [
    { label: 'Tarih', get: (c) => fmtDate(c.created_at) }, { label: 'İşlem', get: (c) => CASH_CAT[c.category] || c.category },
    { label: 'Açıklama', key: 'note' }, { label: 'Kişi/Firma', key: 'party_name' }, { label: 'Yöntem', get: (c) => METHOD[c.method] },
    { label: 'Giriş', get: (c) => (c.direction === 'in' ? c.amount : '') }, { label: 'Çıkış', get: (c) => (c.direction === 'out' ? c.amount : '') },
    { label: 'Kullanıcı', key: 'user_name' },
  ], data.rows));
  await load();
}
