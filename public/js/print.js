import { state, esc, money, num, fmtDate, saleNo, repairNo, METHOD } from './lib.js';
import { infoLabelDialog } from './labels.js';

const BASE_CSS = `
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: #000; margin: 0; font-size: 12px; }
  .doc { margin: 0 auto; }
  .hdr { text-align: center; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 10px; }
  .hdr h1 { margin: 0; font-size: 20px; letter-spacing: .02em; }
  .hdr .sub { font-size: 11px; margin-top: 2px; }
  .title { text-align: center; font-weight: 700; font-size: 14px; margin: 8px 0; letter-spacing: .04em; }
  .no { text-align: center; font-size: 22px; font-weight: 800; letter-spacing: .05em; margin: 4px 0 10px; }
  table { width: 100%; border-collapse: collapse; }
  td, th { padding: 4px 3px; vertical-align: top; }
  th { text-align: left; border-bottom: 1px solid #000; font-size: 11px; }
  .items td { border-bottom: 1px dashed #999; }
  .r { text-align: right; white-space: nowrap; }
  .tot td { font-size: 13px; }
  .grand td { font-size: 16px; font-weight: 800; border-top: 2px solid #000; padding-top: 6px; }
  .kv td:first-child { width: 34%; color: #333; }
  .kv td { border-bottom: 1px solid #ddd; }
  .box { border: 1px solid #000; padding: 6px 8px; margin: 8px 0; border-radius: 4px; }
  .box b { display: block; font-size: 11px; margin-bottom: 2px; }
  .terms { font-size: 9.5px; white-space: pre-line; line-height: 1.4; margin-top: 10px; color: #222; }
  .sign { display: flex; gap: 30px; margin-top: 26px; }
  .sign div { flex: 1; border-top: 1px solid #000; text-align: center; padding-top: 4px; font-size: 11px; }
  .foot { text-align: center; margin-top: 12px; font-size: 11px; }
  .legal { text-align: center; font-size: 9.5px; margin-top: 6px; color: #444; }
  .cut { border-top: 1px dashed #000; margin: 18px 0 8px; position: relative; }
  .cut span { position: absolute; top: -8px; left: 50%; transform: translateX(-50%); background: #fff; padding: 0 6px; font-size: 10px; }
  .label { border: 2px solid #000; padding: 8px; display: flex; justify-content: space-between; align-items: center; gap: 10px; }
  .label .big { font-size: 20px; font-weight: 800; }
`;

function sizeCss() {
  const thermal = state.settings.print_size === '80mm';
  return thermal
    ? `@page { size: 80mm auto; margin: 3mm; } .doc { width: 74mm; } body { font-size: 11px; } .sign { gap: 12px; }`
    : `@page { size: A5; margin: 10mm; } .doc { width: 100%; }`;
}

export function printHTML(inner, title = 'Yazdır') {
  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  doc.open();
  doc.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(title)}</title>
    <style>${BASE_CSS}${sizeCss()}</style></head><body><div class="doc">${inner}</div></body></html>`);
  doc.close();
  setTimeout(() => {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => iframe.remove(), 1500);
  }, 150);
}

function header() {
  const s = state.settings;
  return `<div class="hdr"><h1>${esc(s.shop_name || 'Vuslat GSM')}</h1>
    ${s.shop_subtitle ? `<div class="sub">${esc(s.shop_subtitle)}</div>` : ''}
    ${s.shop_address ? `<div class="sub">${esc(s.shop_address)}</div>` : ''}
    ${s.shop_phone ? `<div class="sub">Tel: ${esc(s.shop_phone)}</div>` : ''}</div>`;
}

// ---------- Satış fişi: tek etiket (60x40) ----------
export function printSale(sale) {
  const pays = Object.entries(METHOD).filter(([k]) => sale['paid_' + k] > 0).map(([k, l]) => `${l.split('/')[0]} ${tl(sale['paid_' + k])}`);
  infoLabelDialog(() => ({
    left: state.settings.shop_name || 'Vuslat GSM',
    right: saleNo(sale.id),
    sale: {
      info: [fmtDate(sale.created_at), sale.customer_name].filter(Boolean).join(' - '),
      items: sale.items.map((i) => ({ name: `${i.qty !== 1 ? `${num(i.qty)} x ` : ''}${i.name}`, total: i.total })),
      total: sale.total,
      note: sale.status === 'cancelled' ? 'İPTAL' : '',
      pays: [
        [sale.discount > 0 && `İndirim ${tl(sale.discount)}`, sale.credit > 0 && `Kalan (Veresiye) ${tl(sale.credit)}`].filter(Boolean).join(' / '),
        pays.join(' / '),
      ].filter(Boolean),
      legal: 'Bilgi fişidir, mali değeri yoktur.',
    },
  }), { title: 'Satış Fişi', full: () => printSaleForm(sale) });
}

// ---------- Satış fişi: uzun form (normal yazıcı) ----------
function printSaleForm(sale) {
  const payments = Object.entries(METHOD)
    .map(([k, l]) => [l, sale['paid_' + k]])
    .filter(([, v]) => v > 0);
  printHTML(`
    ${header()}
    <div class="title">SATIŞ FİŞİ</div>
    <table class="kv"><tr><td>Fiş No</td><td><b>${saleNo(sale.id)}</b></td></tr>
      <tr><td>Tarih</td><td>${fmtDate(sale.created_at)}</td></tr>
      ${sale.customer_name ? `<tr><td>Müşteri</td><td>${esc(sale.customer_name)}</td></tr>` : ''}
      <tr><td>Satıcı</td><td>${esc(sale.user_name || '')}</td></tr></table>
    <table class="items" style="margin-top:8px">
      <tr><th>Ürün</th><th class="r">Adet</th><th class="r">Tutar</th></tr>
      ${sale.items.map((i) => `<tr><td>${esc(i.name)}<br><small>${num(i.qty)} x ${money(i.unit_price)}</small></td><td class="r">${num(i.qty)}</td><td class="r">${money(i.total)}</td></tr>`).join('')}
    </table>
    <table class="tot" style="margin-top:6px">
      ${sale.discount > 0 ? `<tr><td>Ara Toplam</td><td class="r">${money(sale.subtotal)}</td></tr><tr><td>İndirim</td><td class="r">-${money(sale.discount)}</td></tr>` : ''}
      <tr class="grand"><td>TOPLAM</td><td class="r">${money(sale.total)}</td></tr>
      ${payments.map(([l, v]) => `<tr><td>${l}</td><td class="r">${money(v)}</td></tr>`).join('')}
      ${sale.credit > 0 ? `<tr><td><b>Kalan (Veresiye)</b></td><td class="r"><b>${money(sale.credit)}</b></td></tr>` : ''}
    </table>
    ${sale.status === 'cancelled' ? '<div class="no">İPTAL EDİLDİ</div>' : ''}
    <div class="foot">${esc(state.settings.receipt_footer || '')}</div>
    <div class="legal">Bu belge bilgi fişidir, mali değeri yoktur.</div>
  `, saleNo(sale.id));
}

// ---------- Servis fişi: tek etiket (60x40) ----------
const tl = (n) => { const v = Math.round((Number(n) || 0) * 100) / 100; return `${v.toLocaleString('tr-TR', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })} TL`; };
const deviceLine = (r) => [[r.brand, r.model].filter(Boolean).join(' '), r.color].filter(Boolean).join(' - ');
const warrantyEnd = (r) => {
  if (!(r.warranty_days > 0 && r.delivered_at)) return null;
  const d = new Date(r.delivered_at.replace(' ', 'T'));
  d.setDate(d.getDate() + r.warranty_days);
  return d.toLocaleDateString('tr-TR');
};
const labelHead = (r) => ({ left: state.settings.shop_name || 'Vuslat GSM', right: repairNo(r.id) });

export function printRepairIntake(r) {
  infoLabelDialog(({ extra }) => ({
    ...labelHead(r),
    rows: [
      ['Müşteri', r.customer_name],
      ['Tel', r.customer_phone],
      ['Cihaz', deviceLine(r)],
      ['IMEI', r.imei],
      ['Şikayet', r.complaint],
      ['Hasar', r.pre_damage],
      ['Alınan', r.accessories],
      ['Şifre', extra ? r.passcode : ''],
      ['Ücret', [r.estimated_price > 0 && tl(r.estimated_price), r.paid > 0 && `Kapora ${tl(r.paid)}`].filter(Boolean).join(' / ')],
      ['Kabul', fmtDate(r.created_at)],
      ['Söz verilen', r.promised_date ? fmtDate(r.promised_date, false) : ''],
    ],
  }), { title: 'Kabul Etiketi', extra: r.passcode ? 'Ekran şifresini de yaz (müşteriye verilecekse kapalı kalsın)' : '', full: () => printIntakeForm(r) });
}

export function printRepairDelivery(r) {
  infoLabelDialog(() => ({
    ...labelHead(r),
    rows: [
      ['Müşteri', r.customer_name],
      ['Tel', r.customer_phone],
      ['Cihaz', deviceLine(r)],
      ['IMEI', r.imei],
      ['İşlem', r.diagnosis || r.complaint],
      ['Parça', (r.parts || []).map((p) => p.name + (p.qty > 1 ? ` x${num(p.qty)}` : '')).join(', ')],
      ['Ücret', [tl(r.final_price || 0), r.credit > 0 && `Kalan ${tl(r.credit)}`].filter(Boolean).join(' / ')],
      ['Teslim', fmtDate(r.delivered_at || '')],
      ['Garanti', warrantyEnd(r) ? `${r.warranty_days} gün (${warrantyEnd(r)})` : ''],
    ],
  }), { title: 'Teslim Etiketi', full: () => printDeliveryForm(r) });
}

// ---------- Servis fişi: uzun form (normal yazıcı) ----------
function printIntakeForm(r) {
  printHTML(`
    ${header()}
    <div class="title">TEKNİK SERVİS KABUL FORMU</div>
    <div class="no">${repairNo(r.id)}</div>
    <table class="kv">
      <tr><td>Kabul Tarihi</td><td>${fmtDate(r.created_at)}</td></tr>
      <tr><td>Müşteri</td><td><b>${esc(r.customer_name)}</b></td></tr>
      <tr><td>Telefon</td><td>${esc(r.customer_phone || '')}</td></tr>
      <tr><td>Cihaz</td><td><b>${esc([r.brand, r.model].filter(Boolean).join(' '))}</b>${r.color ? ' · ' + esc(r.color) : ''}</td></tr>
      ${r.imei ? `<tr><td>IMEI / Seri</td><td>${esc(r.imei)}</td></tr>` : ''}
      ${r.accessories ? `<tr><td>Teslim Alınanlar</td><td>${esc(r.accessories)}</td></tr>` : ''}
      ${r.promised_date ? `<tr><td>Tahmini Teslim</td><td>${fmtDate(r.promised_date, false)}</td></tr>` : ''}
    </table>
    <div class="box"><b>Arıza / Şikayet</b>${esc(r.complaint)}</div>
    ${r.pre_damage ? `<div class="box"><b>Cihazdaki Mevcut Hasarlar</b>${esc(r.pre_damage)}</div>` : ''}
    <table class="tot">
      ${r.estimated_price > 0 ? `<tr><td>Tahmini Ücret</td><td class="r">${money(r.estimated_price)}</td></tr>` : ''}
      ${r.paid > 0 ? `<tr><td>Alınan Kapora</td><td class="r">${money(r.paid)}</td></tr>` : ''}
    </table>
    <div class="terms">${esc(state.settings.service_terms || '')}</div>
    <div class="sign"><div>Teslim Eden (Müşteri)<br>${esc(r.customer_name)}</div><div>Teslim Alan<br>${esc(r.user_name || '')}</div></div>
    <div class="cut"><span>✂ cihaz etiketi</span></div>
    <div class="label"><div><div class="big">${repairNo(r.id)}</div>${esc(r.customer_name)} · ${esc(r.customer_phone || '')}</div>
      <div style="text-align:right">${esc([r.brand, r.model].filter(Boolean).join(' '))}<br>${fmtDate(r.created_at, false)}</div></div>
  `, repairNo(r.id));
}

function printDeliveryForm(r) {
  const until = warrantyEnd(r);
  printHTML(`
    ${header()}
    <div class="title">SERVİS TESLİM FİŞİ</div>
    <div class="no">${repairNo(r.id)}</div>
    <table class="kv">
      <tr><td>Teslim Tarihi</td><td>${fmtDate(r.delivered_at || '')}</td></tr>
      <tr><td>Müşteri</td><td><b>${esc(r.customer_name)}</b> · ${esc(r.customer_phone || '')}</td></tr>
      <tr><td>Cihaz</td><td>${esc([r.brand, r.model].filter(Boolean).join(' '))}${r.imei ? ' · ' + esc(r.imei) : ''}</td></tr>
    </table>
    <div class="box"><b>Şikayet</b>${esc(r.complaint)}</div>
    ${r.diagnosis ? `<div class="box"><b>Yapılan İşlem</b>${esc(r.diagnosis)}</div>` : ''}
    ${r.parts?.length ? `<div class="box"><b>Değişen Parçalar</b>${r.parts.map((p) => esc(p.name) + (p.qty > 1 ? ' x' + num(p.qty) : '')).join(', ')}</div>` : ''}
    <table class="tot">
      <tr class="grand"><td>ÜCRET</td><td class="r">${money(r.final_price)}</td></tr>
      <tr><td>Ödenen</td><td class="r">${money(r.paid)}</td></tr>
      ${r.credit > 0 ? `<tr><td><b>Kalan (Veresiye)</b></td><td class="r"><b>${money(r.credit)}</b></td></tr>` : ''}
    </table>
    ${until ? `<div class="box"><b>Garanti</b>Yapılan işlem ${r.warranty_days} gün garantilidir (${until} tarihine kadar). Sıvı teması, darbe ve kullanıcı hatası garanti kapsamı dışındadır.</div>` : ''}
    <div class="sign"><div>Teslim Alan (Müşteri)</div><div>Teslim Eden</div></div>
    <div class="foot">${esc(state.settings.receipt_footer || '')}</div>
    <div class="legal">Bu belge bilgi fişidir, mali değeri yoktur.</div>
  `, repairNo(r.id));
}
