import {
  $, esc, icon, GET, POST, PUT, state, toast, fail, formModal, field, inp, area, sel, emptyRow,
} from '../lib.js';
import { renderLabel, labelCfg, printLabels } from '../labels.js';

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

    <form class="card mt" data-label>
      <div class="card-h"><h3>${icon('tag')} Etiket Yazıcısı</h3><span class="small faint">Barkodlu fiyat etiketi · Xprinter XP-480B (TSPL)</span></div>
      <div class="card-b lbl-set">
        <div class="form-grid g3">
          ${field('Yazıcı', `<div class="row nowrap"><select class="input" name="label_printer" data-printers><option value="${esc(s.label_printer)}">${esc(s.label_printer || 'Yükleniyor…')}</option></select>
            <button type="button" class="btn icon" data-reload title="Yazıcıları yenile">${icon('undo')}</button></div>`, { full: true })}
          ${field('Yazdırma yöntemi', sel('label_method', [['raw', 'Doğrudan (TSPL) — önerilen'], ['gdi', 'Windows sürücüsü üzerinden']], s.label_method))}
          ${field('Koyuluk (0-15)', `<input class="input" type="number" min="0" max="15" name="label_density" value="${esc(s.label_density)}">`)}
          ${field('Hız (1-6)', `<input class="input" type="number" min="1" max="6" name="label_speed" value="${esc(s.label_speed)}">`)}
          ${field('Etiket genişliği (mm)', `<input class="input" type="number" step="0.5" min="10" max="110" name="label_width" value="${esc(s.label_width)}">`)}
          ${field('Etiket yüksekliği (mm)', `<input class="input" type="number" step="0.5" min="10" max="300" name="label_height" value="${esc(s.label_height)}">`)}
          ${field('Etiketler arası boşluk (mm)', `<input class="input" type="number" step="0.5" min="0" max="20" name="label_gap" value="${esc(s.label_gap)}">`)}
          ${field('Sağa kaydır (mm)', `<input class="input" type="number" step="0.5" min="-20" max="20" name="label_offset_x" value="${esc(s.label_offset_x)}">`)}
          ${field('Aşağı kaydır (mm)', `<input class="input" type="number" step="0.5" min="-20" max="20" name="label_offset_y" value="${esc(s.label_offset_y)}">`)}
          ${field('Başlık (firma adı)', inp('label_header', s.label_header, 'maxlength="40"'))}
          ${field('Kod ön eki', inp('label_prefix', s.label_prefix, 'maxlength="8"'))}
          ${field('Basamak', `<input class="input" type="number" min="1" max="8" name="label_digits" value="${esc(s.label_digits)}">`)}
          ${field('Sıradaki numara', `<input class="input" type="number" min="1" name="label_next_no" value="${esc(s.label_next_no)}">`, { hint: 'Yeni ürün/cihaza verilecek bir sonraki kod' })}
        </div>
        <div class="row" style="gap:18px;margin-top:6px;flex-wrap:wrap">
          <label class="check"><input type="checkbox" name="label_upper" ${s.label_upper === '1' ? 'checked' : ''}> Ürün adını BÜYÜK HARF yap</label>
          <label class="check"><input type="checkbox" name="label_thousands" ${s.label_thousands === '1' ? 'checked' : ''}> Fiyatta binlik ayırıcı (65.000 TL)</label>
          <label class="check"><input type="checkbox" name="label_flip" ${s.label_flip === '1' ? 'checked' : ''}> Etiketi 180° çevir</label>
          <label class="check"><input type="checkbox" name="label_invert" ${s.label_invert === '1' ? 'checked' : ''}> Renkleri ters çevir (simsiyah çıkıyorsa)</label>
        </div>
        <div class="lbl-preview"><canvas data-lprev></canvas><small class="faint">Önizleme — yazıcıya birebir bu görüntü gider</small></div>
      </div>
      <div class="modal-f" style="border-radius:0 0 12px 12px">
        <button type="button" class="btn" data-test>${icon('print')} Test etiketi</button>
        <button type="button" class="btn" data-sample>${icon('tag')} Örnek etiket</button>
        <button type="button" class="btn" data-calib title="Yazıcı etiket boşluğunu yeniden ölçer, birkaç boş etiket ilerletir">Kağıdı tanıt (kalibrasyon)</button>
        <div class="spacer"></div><button class="btn primary">Kaydet</button>
      </div>
    </form>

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
  setupLabelCard($('[data-label]', el));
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

// ---------- Etiket yazıcısı ----------
const LABEL_CHECKS = ['label_upper', 'label_thousands', 'label_flip', 'label_invert'];
function setupLabelCard(form) {
  const values = () => {
    const o = Object.fromEntries(new FormData(form));
    for (const k of LABEL_CHECKS) o[k] = form.elements[k].checked ? '1' : '0';
    return o;
  };
  const sample = () => ({ name: 'iPhone - 15 128 GB', price: 65000, code: `${(form.elements.label_prefix.value || '').toUpperCase()}${String(form.elements.label_next_no.value || 1).padStart(Number(form.elements.label_digits.value) || 1, '0')}` });
  const preview = () => {
    try {
      const r = renderLabel(sample(), labelCfg(values()));
      const cv = $('[data-lprev]', form);
      cv.width = r.width; cv.height = r.height;
      cv.getContext('2d').drawImage(r.canvas, 0, 0);
    } catch {}
  };
  const loadPrinters = async () => {
    const selEl = $('[data-printers]', form);
    const cur = selEl.value;
    try {
      const r = await GET('/api/labels/printers');
      const names = (r.yazicilar || []).map((p) => p.ad);
      const pick = cur || r.oneri || '';
      if (pick && !names.includes(pick)) names.unshift(pick);
      selEl.innerHTML = `<option value="">— Yazıcı seç —</option>` + names.map((n) => {
        const p = (r.yazicilar || []).find((x) => x.ad === n);
        return `<option value="${esc(n)}" ${n === pick ? 'selected' : ''}>${esc(n)}${p ? ` (${esc(p.port)})` : ' (bulunamadı)'}</option>`;
      }).join('');
      if (!cur && r.oneri) toast(`Etiket yazıcısı bulundu: ${r.oneri} — Kaydet'e basın`);
      if (!names.length) toast('Hiç yazıcı bulunamadı. Etiket yazıcısı Windows\'a tanıtılmamış olabilir.', 'err');
    } catch (e) { fail(e); }
  };
  const save = async () => {
    await PUT('/api/settings', values());
    state.settings = await GET('/api/settings');
  };
  const busy = (btn, fn) => async () => {
    btn.disabled = true;
    try { await fn(); } catch (e) { fail(e); } finally { btn.disabled = false; }
  };
  form.addEventListener('input', preview);
  form.addEventListener('change', preview);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await save(); toast('Etiket ayarları kaydedildi'); } catch (err) { fail(err); }
  });
  $('[data-reload]', form).onclick = loadPrinters;
  const t = $('[data-test]', form);
  t.onclick = busy(t, async () => { await save(); await printLabels([{ item: {}, adet: 1 }], { test: true }); toast('Test etiketi gönderildi'); });
  const sm = $('[data-sample]', form);
  sm.onclick = busy(sm, async () => { await save(); await printLabels([{ item: sample(), adet: 1 }]); toast('Örnek etiket gönderildi'); });
  const c = $('[data-calib]', form);
  c.onclick = busy(c, async () => { await save(); await POST('/api/labels/calibrate'); toast('Kalibrasyon gönderildi, yazıcı birkaç etiket ilerletecek'); });
  preview();
  loadPrinters();
}
