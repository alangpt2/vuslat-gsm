import { state, $, $$, esc, icon, GET, POST, toast, fail, formModal, modal, field, isAdmin, initials } from './lib.js';
import { loadCategories } from './components.js';
import * as fx from './fx/index.js';
import { initScanner } from './scan.js';

const ROUTES = [
  { re: /^\/$/, view: 'dashboard', title: 'Ana Sayfa' },
  { re: /^\/satis$/, view: 'pos', title: 'Hızlı Satış' },
  { re: /^\/satislar$/, view: 'sales', title: 'Satış Geçmişi' },
  { re: /^\/servis$/, view: 'repairs', title: 'Teknik Servis' },
  { re: /^\/servis\/yeni$/, view: 'repair-form', title: 'Yeni Servis Kaydı' },
  { re: /^\/servis\/(\d+)$/, view: 'repair-detail', title: 'Servis Detayı', keys: ['id'] },
  { re: /^\/cihazlar$/, view: 'devices', title: 'Telefon Cihazları' },
  { re: /^\/stok$/, view: 'products', title: 'Ürünler & Stok' },
  { re: /^\/etiket$/, view: 'labels', title: 'Etiket Bas' },
  { re: /^\/alim$/, view: 'purchases', title: 'Mal Alımları', admin: true },
  { re: /^\/alim\/yeni$/, view: 'purchase-form', title: 'Yeni Mal Alımı', admin: true },
  { re: /^\/musteriler$/, view: 'customers', title: 'Müşteriler' },
  { re: /^\/musteriler\/(\d+)$/, view: 'customer-detail', title: 'Müşteri', keys: ['id'] },
  { re: /^\/tedarikciler$/, view: 'suppliers', title: 'Tedarikçiler', admin: true },
  { re: /^\/tedarikciler\/(\d+)$/, view: 'supplier-detail', title: 'Tedarikçi', keys: ['id'], admin: true },
  { re: /^\/kasa$/, view: 'cash', title: 'Kasa' },
  { re: /^\/raporlar$/, view: 'reports', title: 'Raporlar', admin: true },
  { re: /^\/ayarlar$/, view: 'settings', title: 'Ayarlar', admin: true },
];

const NAV = [
  { sec: 'Genel' },
  { href: '/', label: 'Ana Sayfa', icon: 'home' },
  { href: '/satis', label: 'Hızlı Satış', icon: 'cart' },
  { href: '/satislar', label: 'Satış Geçmişi', icon: 'receipt' },
  { href: '/servis', label: 'Teknik Servis', icon: 'wrench', count: 'repairs' },
  { sec: 'Stok' },
  { href: '/stok', label: 'Ürünler & Stok', icon: 'box' },
  { href: '/cihazlar', label: 'Telefon Cihazları', icon: 'phone' },
  { href: '/etiket', label: 'Etiket Bas', icon: 'tag' },
  { href: '/alim', label: 'Mal Alımı', icon: 'truck', admin: true },
  { sec: 'Cari & Finans' },
  { href: '/musteriler', label: 'Müşteriler', icon: 'users' },
  { href: '/tedarikciler', label: 'Tedarikçiler', icon: 'layers', admin: true },
  { href: '/kasa', label: 'Kasa', icon: 'wallet' },
  { href: '/raporlar', label: 'Raporlar', icon: 'chart', admin: true },
  { href: '/ayarlar', label: 'Ayarlar', icon: 'settings', admin: true },
];

const root = $('#root');
let cleanup = null;
let navSeq = 0;

// ---------- Masaüstü başlık çubuğu ----------
function setupTitlebar() {
  if (!window.vsApp?.desktop) return;
  document.documentElement.classList.add('desktop');
  const bar = document.createElement('div');
  bar.className = 'titlebar';
  bar.innerHTML = `
    <div class="tb-brand"><img src="/img/logo.svg" alt="">Vuslat GSM</div>
    <div class="tb-title" data-tbtitle></div>
    <div class="tb-btns">
      <button data-w="min" title="Simge durumuna küçült"><svg viewBox="0 0 12 12"><path d="M1 6h10"/></svg></button>
      <button data-w="max" title="Büyüt / Geri al"><svg viewBox="0 0 12 12"><rect x="1.5" y="1.5" width="9" height="9"/></svg></button>
      <button data-w="close" class="close" title="Kapat"><svg viewBox="0 0 12 12"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9"/></svg></button>
    </div>`;
  document.body.prepend(bar);
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-w]');
    if (!b) return;
    if (b.dataset.w === 'min') vsApp.minimize();
    if (b.dataset.w === 'max') vsApp.toggleMax();
    if (b.dataset.w === 'close') vsApp.close();
  });
  bar.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) vsApp.toggleMax(); });
  const setMaxIcon = (max) => {
    $('[data-w="max"]', bar).innerHTML = max
      ? '<svg viewBox="0 0 12 12"><rect x="1.5" y="3.5" width="7" height="7"/><path d="M3.5 3.5V1.5h7v7h-2"/></svg>'
      : '<svg viewBox="0 0 12 12"><rect x="1.5" y="1.5" width="9" height="9"/></svg>';
  };
  vsApp.onMaxChange(setMaxIcon);
  vsApp.isMax().then(setMaxIcon);
}
const setTbTitle = (t) => { const el = $('[data-tbtitle]'); if (el) el.textContent = t; };

// ---------- Otomatik güncelleme ----------
let readySent = false;
function notifyReady() {
  if (readySent) return;
  readySent = true;
  POST('/api/system/ready').catch(() => {});
}

let updTimer = null;
async function watchUpdates() {
  clearTimeout(updTimer);
  updTimer = setTimeout(watchUpdates, 10 * 60 * 1000);
  if (!state.user) return;
  let u;
  try { u = await GET('/api/system/update'); } catch { return; }
  if (!u.managed) return;
  if (u.justUpdated && !document.querySelector('[data-notes-modal]')) showWhatsNew(u.justUpdated);
  const old = document.querySelector('.upd-banner');
  if (u.staged && u.staged !== u.version) {
    if (old) return;
    const b = document.createElement('div');
    b.className = 'upd-banner';
    b.innerHTML = `<div class="upd-ic">${icon('download')}</div>
      <div class="grow"><b>Yeni sürüm hazır: ${esc(u.staged)}</b>
        <div class="small muted">Program kapatıp açılınca otomatik kurulur. Verileriniz korunur.</div></div>
      <button class="btn primary sm" data-upd-now>Şimdi Güncelle</button>
      <button class="btn ghost sm icon" data-upd-x title="Sonra">${icon('x')}</button>`;
    document.body.appendChild(b);
    b.querySelector('[data-upd-x]').onclick = () => b.remove();
    b.querySelector('[data-upd-now]').onclick = restartForUpdate;
  } else old?.remove();
}

async function restartForUpdate() {
  const ov = document.createElement('div');
  ov.className = 'upd-overlay';
  ov.innerHTML = `<img src="/img/logo.svg" alt=""><div class="upd-title">Güncelleniyor…</div>
    <div class="small muted">Veritabanı yedekleniyor ve yeni sürüm kuruluyor. Program birkaç saniye içinde yeniden açılacak.</div>
    <div class="intro-bar" style="width:240px;margin-top:22px"><i></i></div>`;
  document.body.appendChild(ov);
  try { await POST('/api/system/restart'); } catch (e) { ov.remove(); fail(e); }
}

function showWhatsNew(info) {
  const m = modal({
    title: `Güncellendi: Sürüm ${info.version}`, size: 'sm',
    body: `<div data-notes-modal class="stack">
      <div class="row"><div class="stat" style="padding:0"><div class="ic">${icon('sparkle')}</div></div>
        <div class="muted small">Program otomatik olarak güncellendi. Tüm verileriniz yerinde ve güncelleme öncesinde yedeklendi.</div></div>
      ${info.notes ? `<div class="card card-b" style="white-space:pre-line;line-height:1.6">${esc(info.notes)}</div>` : ''}
    </div>`,
    footer: '<button class="btn primary" data-ok>Tamam</button>',
    onClose: () => POST('/api/system/update/notes-seen').catch(() => {}),
  });
  m.el.querySelector('[data-ok]').onclick = m.close;
  fx.celebrate();
}

// ---------- Başlatma ----------
let introPromise = null;

async function boot() {
  try {
    const s = await GET('/api/auth/state');
    if (introPromise) { await introPromise; introPromise = null; }
    if (s.needsSetup) { renderSetup(); return notifyReady(); }
    if (!s.user) { renderLogin(s.shop_name); return notifyReady(); }
    state.user = s.user;
    state.settings = await GET('/api/settings');
    await loadCategories(state);
    renderShell();
    await route();
    notifyReady();
    watchUpdates();
  } catch (e) {
    if (introPromise) { await introPromise; introPromise = null; }
    root.innerHTML = `<div class="boot"><div class="center">${icon('alert')}<p>${esc(e.message)}</p><button class="btn" onclick="location.reload()">Tekrar dene</button></div></div>`;
  }
}

function authPage(title, sub, formHtml, onSubmit, shopName = 'Vuslat GSM') {
  fx.setMode('auth');
  setTbTitle(title);
  root.innerHTML = `
    <div class="login-wrap"><div class="login">
      <div class="logo"><img src="/img/logo.svg" alt=""><div><h2>${esc(shopName)}</h2><div class="faint small" style="letter-spacing:.2em;text-transform:uppercase;margin-top:6px">Stok · Satış · Teknik Servis</div></div></div>
      <h3 style="font-size:15px;margin-bottom:6px">${esc(title)}</h3>
      <p class="muted small" style="margin:0 0 20px;line-height:1.5">${sub}</p>
      <form>${formHtml}<button class="btn primary lg" type="submit">${esc(title === 'Giriş Yap' ? 'Giriş Yap' : 'Kurulumu Tamamla')}</button></form>
    </div></div>`;
  const form = $('form', root);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    try {
      await onSubmit(Object.fromEntries(new FormData(form)));
      fx.sound.success();
      $('.login', root).style.cssText = 'transition:all .6s cubic-bezier(.2,.8,.2,1);opacity:0;transform:translateY(-20px) scale(.96);filter:blur(8px)';
      await new Promise((r) => setTimeout(r, 450));
      location.hash = '#/';
      boot();
    } catch (err) {
      fail(err);
      btn.disabled = false;
      const card = $('.login', root);
      card.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(0)' }], { duration: 380 });
    }
  };
  setTimeout(() => $('input', form)?.focus(), 400);
}

function renderLogin(shopName) {
  authPage('Giriş Yap', 'Devam etmek için kullanıcı bilgilerinizi girin.', `
    ${field('Kullanıcı adı', '<input class="input lg" name="username" autocomplete="username" autocapitalize="none">')}
    ${field('Şifre', '<input class="input lg" name="password" type="password" autocomplete="current-password">')}
  `, (d) => POST('/api/auth/login', d), shopName);
}

function renderSetup() {
  authPage('İlk Kurulum', 'Hoş geldiniz! Önce yönetici (patron) hesabını oluşturalım. Personel hesaplarını daha sonra Ayarlar ekranından ekleyebilirsiniz.', `
    ${field('Ad Soyad', '<input class="input" name="name" placeholder="Örn: Ahmet Yılmaz">')}
    ${field('Kullanıcı adı', '<input class="input" name="username" autocapitalize="none" placeholder="Örn: ahmet">')}
    ${field('Şifre', '<input class="input" name="password" type="password" autocomplete="new-password">', { hint: 'En az 4 karakter' })}
  `, (d) => POST('/api/auth/setup', d));
}

// ---------- İskelet ----------
function renderShell() {
  fx.setMode('app');
  const u = state.user;
  root.innerHTML = `
    <div class="app">
      <aside class="sidebar">
        <div class="brand"><img src="/img/logo.svg" alt=""><div><b>${esc(state.settings.shop_name || 'Vuslat GSM')}</b><small>Stok & Teknik Servis</small></div></div>
        <nav class="nav">
          ${NAV.filter((n) => !n.admin || isAdmin()).map((n) => n.sec
            ? `<div class="sec">${n.sec}</div>`
            : `<a href="#${n.href}" data-href="${n.href}">${icon(n.icon)}<span>${n.label}</span>${n.count ? `<span class="count" data-count="${n.count}" hidden></span>` : ''}</a>`).join('')}
        </nav>
        <div class="side-foot">
          <div class="user-chip">
            <div class="avatar">${esc(initials(u.name))}</div>
            <div class="who">${esc(u.name)}<small>${u.role === 'admin' ? 'Yönetici' : 'Personel'}</small></div>
            <button data-look title="Görünüm, efektler ve bağlantı">${icon('sparkle')}</button>
            <button data-pw title="Şifre değiştir">${icon('key')}</button>
            <button data-logout title="Çıkış yap">${icon('logout')}</button>
          </div>
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <button class="btn ghost icon menu-btn" data-menu>${icon('menu')}</button>
          <h1 data-title></h1>
          <div class="spacer"></div>
          <div class="row nowrap" data-actions></div>
        </header>
        <main class="content" data-content></main>
      </div>
    </div>`;
  const app = $('.app', root);
  $('[data-menu]', root).onclick = () => app.classList.toggle('nav-open');
  app.addEventListener('click', (e) => {
    if (app.classList.contains('nav-open') && (e.target.closest('.nav a') || !e.target.closest('.sidebar, [data-menu]'))) app.classList.remove('nav-open');
  });
  $('[data-logout]', root).onclick = async () => { await POST('/api/auth/logout').catch(() => {}); location.hash = '#/'; boot(); };
  $('[data-pw]', root).onclick = changePassword;
  $('[data-look]', root).onclick = appearance;
  refreshCounts();
}

export async function refreshCounts() {
  try {
    const counts = await GET('/api/repairs/counts');
    const open = counts.filter((c) => !['delivered', 'cancelled'].includes(c.status)).reduce((s, c) => s + c.n, 0);
    const el = $('[data-count="repairs"]');
    if (el) { el.textContent = open; el.hidden = !open; }
  } catch {}
}

function changePassword() {
  formModal({
    title: 'Şifre Değiştir', size: 'sm', submitText: 'Değiştir',
    body: `<div class="stack">
      ${field('Mevcut şifre', '<input class="input" type="password" name="current" autocomplete="current-password">')}
      ${field('Yeni şifre', '<input class="input" type="password" name="password" autocomplete="new-password">')}
      ${field('Yeni şifre (tekrar)', '<input class="input" type="password" name="password2" autocomplete="new-password">')}</div>`,
    onSubmit: async (d) => {
      if (d.password !== d.password2) throw new Error('Yeni şifreler eşleşmiyor');
      await POST('/api/auth/password', d);
      toast('Şifreniz değiştirildi');
    },
  });
}

async function appearance() {
  const p = fx.prefs;
  const sys = await GET('/api/system').catch(() => ({ lan: [] }));
  const upd = await GET('/api/system/update').catch(() => ({ managed: false }));
  const info = window.vsApp ? await vsApp.info().catch(() => null) : null;
  const m = modal({
    title: 'Görünüm ve Bağlantı',
    body: `<div class="stack">
      <div class="field"><span>Görsel efektler</span>
        <div class="seg" data-fx>
          <button data-v="full" class="${p.fx === 'full' ? 'on' : ''}">${icon('sparkle')} Tam şölen</button>
          <button data-v="lite" class="${p.fx === 'lite' ? 'on' : ''}">Hafif</button>
          <button data-v="off" class="${p.fx === 'off' ? 'on' : ''}">Kapalı (performans)</button>
        </div>
        <small class="hint">Bilgisayar yavaşlarsa "Hafif" veya "Kapalı" seçin. Ayar bu cihaza özeldir.</small></div>
      <label class="check"><input type="checkbox" data-sound ${p.sound ? 'checked' : ''}> Arayüz sesleri</label>
      <div class="row"><label class="check"><input type="checkbox" data-intro ${p.intro ? 'checked' : ''}> Açılışta 3D gösteri oynat</label>
        <div class="spacer"></div><button class="btn sm" data-replay>${icon('play')} Şimdi izle</button></div>
      <hr style="margin:4px 0">
      <div class="field"><span>${icon('wifi')} Telefondan bağlanma</span>
        <div class="small muted" style="line-height:1.6">Telefon veya tablet aynı Wi-Fi ağındayken tarayıcıya şu adresi yazın:</div>
        ${sys.lan.length ? sys.lan.map((u) => `<div class="mono" style="font-size:15px;padding:8px 12px;border:1px solid var(--border-strong);border-radius:10px;user-select:all">${esc(u)}</div>`).join('') : '<div class="small faint">Ağ bağlantısı bulunamadı.</div>'}
      </div>
      <hr style="margin:4px 0">
      <div class="row"><div class="small"><b>Sürüm ${esc(sys.version || '')}</b>
        <span class="faint" data-upd-info>${upd.managed ? ` · Otomatik güncelleme açık${upd.lastCheck ? ' · son kontrol ' + new Date(upd.lastCheck).toLocaleString('tr-TR') : ''}` : ' · Geliştirme modu'}</span></div>
        <div class="spacer"></div>${upd.managed ? `<button class="btn sm" data-check>${icon('undo')} Güncellemeleri kontrol et</button>` : ''}</div>
      ${info ? `<div class="row"><div class="small faint">Veriler: <span class="mono">${esc(info.dataDir)}</span></div>
        <div class="spacer"></div><button class="btn sm" data-folder>${icon('folder')} Veri klasörünü aç</button></div>` : ''}
    </div>`,
  });
  $('[data-check]', m.el)?.addEventListener('click', async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try {
      const r = await POST('/api/system/update/check');
      if (r.error) toast(r.error, 'err');
      else if (r.staged && r.staged !== r.version) { toast(`Yeni sürüm indirildi: ${r.staged}`); watchUpdates(); }
      else toast('Program güncel');
      $('[data-upd-info]', m.el).textContent = ` · Otomatik güncelleme açık · son kontrol ${new Date().toLocaleString('tr-TR')}`;
    } catch (err) { fail(err); }
    finally { b.disabled = false; }
  });
  $('[data-fx]', m.el).onclick = async (e) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    p.fx = b.dataset.v;
    $$('[data-fx] button', m.el).forEach((x) => x.classList.toggle('on', x === b));
    await fx.startBackdrop();
    toast(`Efektler: ${b.textContent.trim()}`);
  };
  $('[data-sound]', m.el).onchange = (e) => { p.sound = e.target.checked; if (p.sound) fx.sound.success(); };
  $('[data-intro]', m.el).onchange = (e) => { p.intro = e.target.checked; };
  $('[data-replay]', m.el).onclick = () => { m.close(); fx.intro({ title: state.settings.shop_name || 'Vuslat GSM' }); };
  $('[data-folder]', m.el)?.addEventListener('click', () => vsApp.openDataDir());
}

// ---------- Yönlendirme ----------
export const navigate = (path) => { location.hash = '#' + path; };

async function route() {
  if (!state.user) return;
  const path = (location.hash.slice(1) || '/').split('?')[0];
  const seq = ++navSeq;
  let r = ROUTES.find((x) => x.re.test(path));
  if (!r || (r.admin && !isAdmin())) r = ROUTES[0];
  const m = r.re.exec(path) || [];
  const params = {};
  (r.keys || []).forEach((k, i) => (params[k] = m[i + 1]));
  const query = Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));

  if (typeof cleanup === 'function') { try { cleanup(); } catch {} }
  cleanup = null;
  $$('.nav a').forEach((a) => {
    const h = a.dataset.href;
    a.classList.toggle('active', h === '/' ? path === '/' : path === h || path.startsWith(h + '/'));
  });
  const content = $('[data-content]');
  const actions = $('[data-actions]');
  const title = $('[data-title]');
  const setTitle = (t) => { title.textContent = t; document.title = `${t} · ${state.settings.shop_name || 'Vuslat GSM'}`; setTbTitle(t); };
  setTitle(r.title);
  actions.innerHTML = '';
  content.innerHTML = '';
  content.classList.remove('page-enter');
  window.scrollTo(0, 0);
  fx.pulse();
  try {
    const mod = await import(`./views/${r.view}.js`);
    if (seq !== navSeq) return;
    const p = mod.default({
      el: content, params, query, setTitle,
      actions: (html) => { actions.innerHTML = html; return actions; },
      isCurrent: () => seq === navSeq,
    });
    // İlk içerik çizilir çizilmez giriş animasyonu
    requestAnimationFrame(() => { void content.offsetWidth; content.classList.add('page-enter'); });
    cleanup = await p;
  } catch (e) {
    console.error(e);
    if (seq === navSeq) content.innerHTML = `<div class="card"><div class="empty">${icon('alert')}<p>${esc(e.message)}</p></div></div>`;
  }
}

window.addEventListener('hashchange', route);
window.addEventListener('vs:logout', () => { if (state.user) { state.user = null; boot(); } });
document.addEventListener('keydown', (e) => {
  if (!state.user || document.querySelector('.modal-bg, #intro')) return;
  if (e.key === 'F2') { e.preventDefault(); navigate('/satis'); }
  if (e.key === 'F4') { e.preventDefault(); navigate('/servis/yeni'); }
});

// ---------- Açılış ----------
setupTitlebar();
initScanner();
fx.initInteractions();
fx.startBackdrop();
if (fx.prefs.intro && !sessionStorage.getItem('vs_intro_played')) {
  sessionStorage.setItem('vs_intro_played', '1');
  introPromise = fx.intro();
}
boot();
