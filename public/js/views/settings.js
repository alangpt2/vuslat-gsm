import {
  $, esc, icon, GET, POST, PUT, state, toast, fail, formModal, field, inp, area, sel, emptyRow,
} from '../lib.js';

export default async function ({ el }) {
  const s = await GET('/api/settings');
  el.innerHTML = `
    <div class="grid g2">
      <form class="card" data-shop>
        <div class="card-h"><h3>Dükkan Bilgileri</h3><span class="small faint">Fişlerde görünür</span></div>
        <div class="card-b form-grid">
          ${field('Dükkan adı', inp('shop_name', s.shop_name), { full: true })}
          ${field('Alt başlık', inp('shop_subtitle', s.shop_subtitle), { full: true })}
          ${field('Telefon', inp('shop_phone', s.shop_phone))}
          ${field('Varsayılan servis garantisi (gün)', `<input class="input" type="number" min="0" name="default_warranty_days" value="${esc(s.default_warranty_days)}">`)}
          ${field('Adres', area('shop_address', s.shop_address, 'rows="2"'), { full: true })}
          ${field('Fiş alt yazısı', inp('receipt_footer', s.receipt_footer), { full: true })}
          ${field('Yazdırma boyutu', sel('print_size', [['a5', 'A5 / A4 (normal yazıcı)'], ['80mm', '80mm termal fiş yazıcısı']], s.print_size), { full: true })}
        </div>
        <div class="modal-f" style="border-radius:0 0 12px 12px"><button class="btn primary">Kaydet</button></div>
      </form>

      <form class="card" data-texts>
        <div class="card-h"><h3>Servis Metinleri</h3></div>
        <div class="card-b stack">
          ${field('Servis kabul formu şartları', area('service_terms', s.service_terms, 'rows="6"'))}
          ${field('WhatsApp: Cihaz teslim alındı mesajı', area('wa_received_template', s.wa_received_template, 'rows="3"'))}
          ${field('WhatsApp: Cihaz hazır mesajı', area('wa_ready_template', s.wa_ready_template, 'rows="3"'), { hint: 'Kullanılabilir: {musteri} {cihaz} {servisNo} {tutar} {dukkan}' })}
        </div>
        <div class="modal-f" style="border-radius:0 0 12px 12px"><button class="btn primary">Kaydet</button></div>
      </form>
    </div>

    <div class="grid g2 mt">
      <div class="card">
        <div class="card-h"><h3>Kullanıcılar</h3><div class="spacer"></div><button class="btn sm primary" data-adduser>${icon('plus')} Kullanıcı Ekle</button></div>
        <div class="table-wrap"><table class="t"><thead><tr><th>Ad</th><th>Kullanıcı adı</th><th>Yetki</th><th></th></tr></thead><tbody data-users></tbody></table></div>
        <div class="card-b small muted" style="border-top:1px solid var(--border)"><b>Yönetici:</b> her şeyi görür. <b>Personel:</b> satış, servis, müşteri ve tahsilat yapar; alış fiyatlarını, kârı, raporları, mal alımlarını ve tedarikçileri göremez.</div>
      </div>

      <form class="card" data-backup>
        <div class="card-h"><h3>Yedekleme</h3></div>
        <div class="card-b stack">
          <div class="row"><span class="badge b-green">Otomatik</span><span class="small muted">Program her gün kendiliğinden yedek alır.</span></div>
          <dl class="kv"><dt>Son yedek</dt><dd>${s.last_backup ? new Date(s.last_backup).toLocaleString('tr-TR') : 'Henüz yok'}</dd>
            <dt>Yedek klasörleri</dt><dd class="small mono">${(s.backup_dirs || []).map(esc).join('<br>')}</dd></dl>
          ${field('Ek yedek klasörü (önerilir)', inp('backup_dir', s.backup_dir, 'placeholder="Örn: D:\\Yedek veya Google Drive klasörü"'), { hint: 'Google Drive / OneDrive klasörü veya USB bellek yazarsanız yedekler oraya da kopyalanır. Bilgisayar bozulursa veriniz kurtulur.' })}
          ${field('Saklanacak yedek sayısı', `<input class="input" type="number" min="3" name="backup_keep" value="${esc(s.backup_keep)}">`)}
          <div class="row"><button class="btn primary">Kaydet</button><div class="spacer"></div>
            <button type="button" class="btn" data-now>${icon('database')} Şimdi Yedekle</button>
            <a class="btn" href="/api/backup/download">${icon('download')} Yedeği İndir</a></div>
        </div>
      </form>
    </div>`;

  const saveForm = (form) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await PUT('/api/settings', Object.fromEntries(new FormData(form)));
      state.settings = await GET('/api/settings');
      toast('Ayarlar kaydedildi');
    } catch (err) { fail(err); }
  });
  saveForm($('[data-shop]', el));
  saveForm($('[data-texts]', el));
  saveForm($('[data-backup]', el));
  $('[data-now]', el).onclick = async () => {
    try {
      const r = await POST('/api/backup');
      const bad = r.results.filter((x) => !x.ok);
      if (bad.length) toast('Bazı klasörlere yedek alınamadı: ' + bad.map((b) => b.dir + ' (' + b.error + ')').join(', '), 'err');
      else toast('Yedek alındı: ' + r.file);
    } catch (e) { fail(e); }
  };

  const loadUsers = async () => {
    const users = await GET('/api/users');
    $('[data-users]', el).innerHTML = users.length ? users.map((u) => `
      <tr class="${u.active ? '' : 'dim'}"><td class="strong">${esc(u.name)}</td><td class="mono">${esc(u.username)}</td>
      <td><span class="badge ${u.role === 'admin' ? 'b-purple' : 'b-gray'} plain">${u.role === 'admin' ? 'Yönetici' : 'Personel'}</span>${u.active ? '' : ' <span class="badge b-red plain">Pasif</span>'}</td>
      <td class="right"><button class="btn ghost sm" data-u="${u.id}">${icon('edit')} Düzenle</button></td></tr>`).join('') : emptyRow(4);
    $('[data-users]', el).onclick = (e) => {
      const b = e.target.closest('[data-u]');
      if (b) userForm(users.find((x) => x.id === +b.dataset.u), loadUsers);
    };
  };
  $('[data-adduser]', el).onclick = () => userForm(null, loadUsers);
  await loadUsers();
}

function userForm(u, onSaved) {
  const isNew = !u;
  u = u || { role: 'staff', active: 1 };
  formModal({
    title: isNew ? 'Yeni Kullanıcı' : 'Kullanıcıyı Düzenle', size: 'sm',
    body: `<div class="stack">
      ${field('Ad Soyad', inp('name', u.name), { req: true })}
      ${isNew ? field('Kullanıcı adı', inp('username', '', 'autocapitalize="none" autocomplete="off"'), { req: true }) : ''}
      ${field(isNew ? 'Şifre' : 'Yeni şifre (değiştirmek için)', '<input class="input" type="password" name="password" autocomplete="new-password">', { req: isNew })}
      ${field('Yetki', sel('role', [['staff', 'Personel'], ['admin', 'Yönetici']], u.role))}
      ${isNew ? '' : `<label class="check"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}> Aktif (giriş yapabilir)</label>`}
    </div>`,
    onSubmit: async (d) => {
      if (isNew) await POST('/api/users', d);
      else await PUT(`/api/users/${u.id}`, d);
      toast('Kaydedildi'); onSaved();
    },
  });
}
