import { $, esc, icon, GET, qs, debounce, money, fail } from './lib.js';

/** Basit autocomplete. fetcher(q) => [{...}], render(item) => html, onPick(item) */
export function autocomplete(input, { fetcher, render, onPick, footer, minLength = 1 }) {
  const wrap = input.closest('.ac') || input.parentElement;
  let list = null;
  let items = [];
  let hi = -1;
  let seq = 0;
  const close = () => { list?.remove(); list = null; hi = -1; };
  const draw = () => {
    if (!list) { list = document.createElement('div'); list.className = 'ac-list'; wrap.appendChild(list); }
    const f = footer ? footer(input.value.trim()) : '';
    list.innerHTML =
      items.map((it, i) => `<div class="ac-item ${i === hi ? 'hi' : ''}" data-i="${i}">${render(it)}</div>`).join('') +
      (f ? `<div class="ac-item ${hi === items.length ? 'hi' : ''}" data-f>${f}</div>` : '') ||
      '<div class="ac-item faint">Sonuç yok</div>';
    list.onmousedown = (e) => {
      e.preventDefault();
      const el = e.target.closest('.ac-item');
      if (!el) return;
      if (el.dataset.f !== undefined) { close(); footerPick(); }
      else if (el.dataset.i) { const it = items[+el.dataset.i]; close(); onPick(it); }
    };
  };
  let footerPick = () => {};
  const search = debounce(async () => {
    const q = input.value.trim();
    if (q.length < minLength) { items = []; if (footer && q) draw(); else close(); return; }
    const my = ++seq;
    try {
      const r = await fetcher(q);
      if (my !== seq) return;
      items = r.slice(0, 12);
      hi = items.length ? 0 : (footer ? 0 : -1);
      if (document.activeElement === input) draw();
    } catch (e) { fail(e); }
  }, 180);
  input.addEventListener('input', search);
  input.addEventListener('focus', () => { if (input.value.trim()) search(); });
  input.addEventListener('blur', () => setTimeout(close, 120));
  input.addEventListener('keydown', (e) => {
    const max = items.length + (footer && input.value.trim() ? 1 : 0);
    if (e.key === 'ArrowDown' && list) { e.preventDefault(); hi = Math.min(hi + 1, max - 1); draw(); }
    else if (e.key === 'ArrowUp' && list) { e.preventDefault(); hi = Math.max(hi - 1, 0); draw(); }
    else if (e.key === 'Enter' && list && hi >= 0) {
      e.preventDefault();
      if (hi < items.length) { const it = items[hi]; close(); onPick(it); }
      else { close(); footerPick(); }
    } else if (e.key === 'Escape' && list) { e.stopPropagation(); close(); }
  });
  return { close, setFooterPick: (fn) => (footerPick = fn), refresh: search };
}

/**
 * Müşteri seçici. Mevcut müşteri arar veya yeni müşteri bilgisi alır.
 * value(): { customer_id } | { customer: {name, phone, tc_no} } | null
 */
export function customerPicker(container, { initial = null, withTc = false, label = 'Müşteri', required = false, onChange } = {}) {
  let picked = initial;
  let isNew = false;

  const render = () => {
    if (picked) {
      container.innerHTML = `
        <div class="field"><span>${esc(label)}${required ? ' <em>*</em>' : ''}</span>
        <div class="picked">
          <div class="avatar" style="width:30px;height:30px;font-size:12px">${icon('user')}</div>
          <div class="grow"><div class="strong">${esc(picked.name)}</div>
            <div class="small muted">${esc(picked.phone || 'Telefon yok')}${picked.balance > 0 ? ` · <span class="red">Borç: ${money(picked.balance)}</span>` : ''}</div></div>
          <button type="button" class="btn ghost sm icon" data-clear title="Değiştir">${icon('x')}</button>
        </div></div>`;
      $('[data-clear]', container).onclick = () => { picked = null; render(); onChange?.(null); $('input', container)?.focus(); };
      return;
    }
    if (isNew) {
      container.innerHTML = `
        <div class="field"><span>Yeni ${esc(label.toLocaleLowerCase('tr'))}${required ? ' <em>*</em>' : ''}</span>
        <div class="form-grid ${withTc ? 'g3' : ''}" style="gap:8px">
          <input class="input" data-n placeholder="Ad Soyad *" autocomplete="off">
          <input class="input" data-p placeholder="Telefon (05xx...)" inputmode="tel" autocomplete="off">
          ${withTc ? '<input class="input" data-t placeholder="TC Kimlik No" inputmode="numeric" maxlength="11" autocomplete="off">' : ''}
        </div>
        <button type="button" class="btn ghost sm" data-back style="align-self:flex-start;margin-top:4px">${icon('search')} Kayıtlı müşterilerden seç</button>
        </div>`;
      $('[data-back]', container).onclick = () => { isNew = false; render(); };
      container.querySelectorAll('input').forEach((i) => i.addEventListener('input', () => onChange?.(value())));
      return;
    }
    container.innerHTML = `
      <div class="field"><span>${esc(label)}${required ? ' <em>*</em>' : ''}</span>
      <div class="ac search">${icon('search')}<input class="input" placeholder="Ad veya telefon ile ara…" autocomplete="off"></div></div>`;
    const input = $('input', container);
    const ac = autocomplete(input, {
      fetcher: (q) => GET('/api/customers' + qs({ q, limit: 12 })),
      render: (c) => `<div><div class="strong">${esc(c.name)}</div><div class="sub">${esc(c.phone || '')}</div></div>
        ${c.balance > 0 ? `<span class="badge b-red plain">${money(c.balance)}</span>` : ''}`,
      onPick: (c) => { picked = c; render(); onChange?.(value()); },
      footer: (q) => `<span class="strong" style="color:var(--primary)">${icon('plus')} Yeni müşteri${q ? ': ' + esc(q) : ''}</span>`,
      minLength: 1,
    });
    ac.setFooterPick(() => startNew(input.value.trim()));
  };

  const startNew = (q) => {
    isNew = true;
    render();
    const isPhone = /^[\d\s+()-]{5,}$/.test(q);
    $(isPhone ? '[data-p]' : '[data-n]', container).value = q;
    $(isPhone ? '[data-n]' : '[data-p]', container).focus();
    onChange?.(value());
  };

  const value = () => {
    if (picked) return { customer_id: picked.id, customer: picked };
    if (isNew) {
      const name = $('[data-n]', container)?.value.trim();
      if (!name) return null;
      return { customer: { name, phone: $('[data-p]', container)?.value.trim(), tc_no: $('[data-t]', container)?.value.trim() } };
    }
    return null;
  };

  render();
  return {
    value,
    set: (c) => { picked = c; isNew = false; render(); },
    newWith: (q) => startNew(q || ''),
  };
}

/** Ürün arama kutusu */
export function productSearch(input, { onPick, footer, onFooter }) {
  const ac = autocomplete(input, {
    fetcher: (q) => GET('/api/products' + qs({ q, limit: 15 })),
    render: (p) => `<div><div class="strong">${esc(p.name)}</div><div class="sub">${esc(p.category_name || '')}${p.track_stock ? ` · Stok: ${p.stock}` : ' · Stoksuz'}</div></div>
      <span class="strong">${money(p.sell_price)}</span>`,
    onPick: (p) => { input.value = ''; onPick(p); },
    footer,
  });
  if (onFooter) ac.setFooterPick(() => onFooter(input.value.trim()));
  return ac;
}

/** Tarih aralığı seçici (hazır aralıklar + özel) */
export function dateFilter(container, { from, to, onChange }) {
  const z = (n) => String(n).padStart(2, '0');
  const fmt = (d) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  const now = new Date();
  const day = (o) => { const d = new Date(now); d.setDate(d.getDate() + o); return fmt(d); };
  const weekStart = () => { const d = new Date(now); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return fmt(d); };
  const presets = {
    today: ['Bugün', day(0), day(0)],
    yesterday: ['Dün', day(-1), day(-1)],
    week: ['Bu Hafta', weekStart(), day(0)],
    month: ['Bu Ay', fmt(new Date(now.getFullYear(), now.getMonth(), 1)), day(0)],
    lastmonth: ['Geçen Ay', fmt(new Date(now.getFullYear(), now.getMonth() - 1, 1)), fmt(new Date(now.getFullYear(), now.getMonth(), 0))],
  };
  const cur = { from: from || day(0), to: to || day(0) };
  const render = () => {
    const active = Object.entries(presets).find(([, p]) => p[1] === cur.from && p[2] === cur.to)?.[0];
    container.innerHTML = `<div class="row">
      <div class="seg">${Object.entries(presets).map(([k, p]) => `<button type="button" data-p="${k}" class="${k === active ? 'on' : ''}">${p[0]}</button>`).join('')}</div>
      <div class="row nowrap" style="gap:6px"><input type="date" class="input" data-f value="${cur.from}" style="width:150px"><span class="faint">–</span><input type="date" class="input" data-t value="${cur.to}" style="width:150px"></div>
    </div>`;
    container.querySelector('.seg').onclick = (e) => {
      const b = e.target.closest('[data-p]');
      if (!b) return;
      [, cur.from, cur.to] = presets[b.dataset.p];
      render(); onChange({ ...cur });
    };
    container.querySelector('[data-f]').onchange = (e) => { cur.from = e.target.value; if (cur.to < cur.from) cur.to = cur.from; render(); onChange({ ...cur }); };
    container.querySelector('[data-t]').onchange = (e) => { cur.to = e.target.value; if (cur.to < cur.from) cur.from = cur.to; render(); onChange({ ...cur }); };
  };
  render();
  return { get: () => ({ ...cur }) };
}

export async function loadCategories(state) {
  state.categories = await GET('/api/categories');
  return state.categories;
}
