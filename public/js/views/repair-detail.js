import {
  $, $$, esc, icon, GET, POST, PUT, DEL, money, num, fmtDate, ago, REPAIR, repairBadge, repairNo, isAdmin, state,
  toast, fail, modal, formModal, confirmBox, field, moneyInp, methodSel, parseNum, r2, waLink, fillTemplate, METHOD, CASH_CAT,
} from '../lib.js';
import { productSearch } from '../components.js';
import { repairFieldsHtml, bindChips } from './repair-form.js';
import { printRepairIntake, printRepairDelivery } from '../print.js';
import { refreshCounts } from '../app.js';

const FLOW = ['received', 'diagnosing', 'waiting_approval', 'waiting_part', 'repairing', 'ready'];

export default async function ({ el, params, query, actions, setTitle }) {
  const admin = isAdmin();
  let r;

  const waText = (kind) => fillTemplate(state.settings[kind === 'ready' ? 'wa_ready_template' : 'wa_received_template'], {
    musteri: r.customer_name, cihaz: [r.brand, r.model].filter(Boolean).join(' '), servisNo: repairNo(r.id),
    tutar: money(r.final_price ?? r.estimated_price), dukkan: state.settings.shop_name,
  });

  const load = async () => {
    r = await GET(`/api/repairs/${params.id}`);
    setTitle(`${repairNo(r.id)} · ${r.customer_name}`);
    render();
  };

  const render = () => {
    const closed = ['delivered', 'cancelled'].includes(r.status);
    const locked = closed && !admin;
    const remaining = r2((r.final_price ?? r.estimated_price) - r.paid);
    const waReady = waLink(r.customer_phone, waText('ready'));
    const waRecv = waLink(r.customer_phone, waText('received'));
    actions(`<a class="btn" href="#/servis">${icon('back')}<span class="hide-m">Liste</span></a>
      <button class="btn" data-print>${icon('print')}<span class="hide-m">${r.status === 'delivered' ? 'Teslim Etiketi' : 'Kabul Etiketi'}</span></button>`);
    $('[data-print]').onclick = () => (r.status === 'delivered' ? printRepairDelivery(r) : printRepairIntake(r));

    el.innerHTML = `
      ${query.yeni ? `<div class="card card-b mb" style="border-color:rgba(255,255,255,.35);box-shadow:0 0 40px rgba(255,255,255,.08)"><div class="row">
        <span class="strong">${icon('check')} Servis kaydı oluşturuldu: ${repairNo(r.id)}</span><div class="spacer"></div>
        ${waRecv ? `<a class="btn wa sm" href="${waRecv}" target="_blank" rel="noopener">${icon('wa')} Müşteriye bilgi gönder</a>` : ''}
        <button class="btn sm" data-print2>${icon('print')} Kabul etiketi bas</button></div></div>` : ''}
      <div class="split">
        <div class="stack">
          <div class="card">
            <div class="card-h"><h3>Durum</h3>${repairBadge(r.status)}<div class="spacer"></div><span class="small faint">Son güncelleme ${ago(r.updated_at)}</span></div>
            <div class="card-b">
              ${closed ? `<div class="muted">${r.status === 'delivered' ? `Cihaz <b>${fmtDate(r.delivered_at)}</b> tarihinde teslim edildi.` : `Kayıt <b>${fmtDate(r.delivered_at)}</b> tarihinde iptal edildi.`}
                ${r.warranty_days && r.status === 'delivered' ? ` Garanti: ${r.warranty_days} gün.` : ''}</div>`
              : `<div class="steps">${FLOW.map((s) => `<button data-st="${s}" class="${r.status === s ? 'on' : ''}">${REPAIR[s].label}</button>`).join('')}</div>
                 ${r.status === 'ready' && waReady ? `<a class="btn wa mt" href="${waReady}" target="_blank" rel="noopener">${icon('wa')} "Cihazınız hazır" mesajı gönder</a>` : ''}`}
            </div>
          </div>

          <div class="card">
            <div class="card-h"><h3>Cihaz ve Arıza</h3><div class="spacer"></div>${locked ? '' : `<button class="btn sm" data-edit>${icon('edit')} Düzenle</button>`}</div>
            <div class="card-b"><dl class="kv">
              <dt>Cihaz</dt><dd class="strong">${esc([r.brand, r.model].filter(Boolean).join(' '))}${r.color ? ` · ${esc(r.color)}` : ''}</dd>
              ${r.imei ? `<dt>IMEI / Seri</dt><dd class="mono">${esc(r.imei)}</dd>` : ''}
              ${r.passcode ? `<dt>Ekran şifresi</dt><dd class="mono">${esc(r.passcode)}</dd>` : ''}
              ${r.accessories ? `<dt>Teslim alınanlar</dt><dd>${esc(r.accessories)}</dd>` : ''}
              <dt>Şikayet</dt><dd>${esc(r.complaint)}</dd>
              ${r.pre_damage ? `<dt>Mevcut hasar</dt><dd>${esc(r.pre_damage)}</dd>` : ''}
              ${r.diagnosis ? `<dt>Yapılan işlem</dt><dd>${esc(r.diagnosis)}</dd>` : ''}
              <dt>Teknisyen</dt><dd>${esc(r.technician_name || '—')}</dd>
              ${r.promised_date ? `<dt>Söz verilen tarih</dt><dd>${fmtDate(r.promised_date, false)}</dd>` : ''}
              <dt>Kabul</dt><dd>${fmtDate(r.created_at)} · ${esc(r.user_name || '')}</dd>
              ${r.notes ? `<dt>Dahili not</dt><dd class="amber">${esc(r.notes)}</dd>` : ''}
            </dl></div>
          </div>

          <div class="card">
            <div class="card-h"><h3>Kullanılan Parçalar</h3><span class="small faint">Stoktan otomatik düşer</span></div>
            ${locked ? '' : `<div class="card-b" style="padding-bottom:0"><div class="row nowrap">
              <div class="ac search" style="flex:1">${icon('search')}<input class="input" data-part placeholder="Stoktan parça ara (ekran, batarya…)"></div>
              <button class="btn" data-manual title="Stokta olmayan, dışarıdan alınan parça">${icon('plus')}<span class="hide-m">Stok dışı parça</span></button>
            </div></div>`}
            <div class="table-wrap" style="margin-top:12px"><table class="t">
              <thead><tr><th>Parça</th><th class="num">Adet</th>${admin ? '<th class="num">Maliyet</th>' : ''}<th class="hide-m">Ekleyen</th><th></th></tr></thead>
              <tbody>${r.parts.length ? r.parts.map((p) => `<tr><td>${esc(p.name)}${p.product_id ? '' : ' <span class="badge plain">stok dışı</span>'}</td><td class="num">${num(p.qty)}</td>
                ${admin ? `<td class="num">${money(p.qty * p.unit_cost)}</td>` : ''}<td class="hide-m faint">${esc(p.user_name || '')}</td>
                <td class="right">${locked ? '' : `<button class="btn ghost sm icon danger" data-rmpart="${p.id}" title="Çıkar (stoğa iade)">${icon('trash')}</button>`}</td></tr>`).join('')
                : `<tr><td colspan="5"><div class="empty" style="padding:18px">Parça kullanılmadı</div></td></tr>`}</tbody>
            </table></div>
          </div>

          <div class="card">
            <div class="card-h"><h3>İşlem Geçmişi</h3><div class="spacer"></div><button class="btn sm" data-note>${icon('plus')} Not ekle</button></div>
            <div class="card-b"><ul class="timeline">
              ${r.logs.map((l) => `<li class="${l.status ? 'st' : ''}">
                ${l.status ? `${repairBadge(l.status)} ` : ''}${l.note ? `<span>${esc(l.note)}</span>` : ''}
                <div class="when">${fmtDate(l.created_at)} · ${esc(l.user_name || '')}</div></li>`).join('')}
            </ul></div>
          </div>
        </div>

        <div class="stack" style="position:sticky;top:72px">
          <div class="card">
            <div class="card-h"><h3>Ücret ve Ödeme</h3></div>
            <div class="card-b">
              <dl class="kv" style="grid-template-columns:1fr auto">
                <dt>Tahmini ücret</dt><dd class="right">${money(r.estimated_price)}</dd>
                ${r.final_price != null ? `<dt>Kesin ücret</dt><dd class="right strong">${money(r.final_price)}</dd>` : ''}
                <dt>Alınan ödeme</dt><dd class="right green">${money(r.paid)}</dd>
                ${r.credit > 0 ? `<dt>Veresiye</dt><dd class="right red">${money(r.credit)}</dd>` : ''}
                ${!closed ? `<dt class="strong" style="color:var(--text)">Kalan</dt><dd class="right strong" style="font-size:18px">${money(Math.max(0, remaining))}</dd>` : ''}
                ${admin ? `<dt>Parça maliyeti</dt><dd class="right faint">${money(r.parts_cost)}</dd>
                  <dt>Tahmini kâr</dt><dd class="right ${((r.final_price ?? r.estimated_price) - r.parts_cost) >= 0 ? 'green' : 'red'}">${money((r.final_price ?? r.estimated_price) - r.parts_cost)}</dd>` : ''}
              </dl>
              ${r.payments.length ? `<hr><div class="small muted strong" style="margin-bottom:6px">Ödeme hareketleri</div>
                ${r.payments.map((p) => `<div class="row small" style="justify-content:space-between;padding:3px 0"><span>${fmtDate(p.created_at)} · ${METHOD[p.method]} · ${CASH_CAT[p.category] || ''}</span>
                <span class="${p.direction === 'in' ? 'green' : 'red'} strong">${p.direction === 'in' ? '+' : '−'}${money(p.amount)}</span></div>`).join('')}` : ''}
              ${!closed ? `<div class="stack mt">
                <button class="btn success lg" data-deliver style="width:100%">${icon('check')} Teslim Et</button>
                <div class="row nowrap"><button class="btn" data-pay style="flex:1">${icon('coins')} Ödeme / Kapora Al</button>
                <button class="btn danger" data-cancel style="flex:1">${icon('x')} İptal / İade</button></div></div>` : ''}
            </div>
          </div>
          <div class="card">
            <div class="card-h"><h3>Müşteri</h3><div class="spacer"></div><a class="small" href="#/musteriler/${r.customer_id}">Kartı aç →</a></div>
            <div class="card-b">
              <div class="strong" style="font-size:16px">${esc(r.customer_name)}</div>
              <div class="muted">${esc(r.customer_phone || 'Telefon kayıtlı değil')}</div>
              <div class="row mt">
                ${r.customer_phone ? `<a class="btn sm" href="tel:${esc(r.customer_phone)}">${icon('phone')} Ara</a>` : ''}
                ${waLink(r.customer_phone, '') ? `<a class="btn wa sm" href="${waLink(r.customer_phone, `Merhaba ${r.customer_name}, ${repairNo(r.id)} numaralı servis kaydınız hakkında yazıyoruz.`)}" target="_blank" rel="noopener">${icon('wa')} WhatsApp</a>` : ''}
              </div>
            </div>
          </div>
        </div>
      </div>`;
    bind();
  };

  const bind = () => {
    $('[data-print2]', el)?.addEventListener('click', () => printRepairIntake(r));
    $$('[data-st]', el).forEach((b) => (b.onclick = async () => {
      if (b.dataset.st === r.status) return;
      try {
        await POST(`/api/repairs/${r.id}/status`, { status: b.dataset.st });
        toast(`Durum: ${REPAIR[b.dataset.st].label}`);
        await load(); refreshCounts();
      } catch (e) { fail(e); }
    }));
    $('[data-edit]', el)?.addEventListener('click', editRepair);
    $('[data-note]', el).onclick = () => formModal({
      title: 'Not ekle', size: 'sm', body: field('Not', '<textarea class="input" name="note" rows="3"></textarea>'),
      onSubmit: async (d) => { await POST(`/api/repairs/${r.id}/note`, d); await load(); },
    });
    const partInput = $('[data-part]', el);
    if (partInput) productSearch(partInput, {
      onPick: async (p) => {
        try { await POST(`/api/repairs/${r.id}/parts`, { product_id: p.id, qty: 1 }); toast(`${p.name} eklendi`); await load(); }
        catch (e) { fail(e); }
      },
    });
    $('[data-manual]', el)?.addEventListener('click', () => formModal({
      title: 'Stok dışı parça', size: 'sm',
      body: `<div class="stack">${field('Parça adı', '<input class="input" name="name">', { req: true })}
        ${field('Adet', '<input class="input" name="qty" value="1" inputmode="decimal">')}
        ${field('Birim maliyet', moneyInp('unit_cost'), { hint: 'Dışarıdan kaça aldığınız (kâr hesabı için)' })}</div>`,
      onSubmit: async (d) => { await POST(`/api/repairs/${r.id}/parts`, { ...d, qty: parseNum(d.qty) || 1, unit_cost: parseNum(d.unit_cost) }); await load(); },
    }));
    $$('[data-rmpart]', el).forEach((b) => (b.onclick = async () => {
      if (!(await confirmBox('Parça kayıttan çıkarılacak ve stoğa geri eklenecek.', { okText: 'Çıkar' }))) return;
      try { await DEL(`/api/repairs/${r.id}/parts/${b.dataset.rmpart}`); await load(); } catch (e) { fail(e); }
    }));
    $('[data-pay]', el)?.addEventListener('click', () => formModal({
      title: 'Ödeme / Kapora Al', size: 'sm', submitText: 'Ödemeyi Kaydet', submitClass: 'success',
      body: `<div class="stack">${field('Tutar', moneyInp('amount'), { req: true })}${field('Ödeme yöntemi', methodSel())}</div>`,
      onSubmit: async (d) => { await POST(`/api/repairs/${r.id}/payment`, { ...d, amount: parseNum(d.amount) }); toast('Ödeme kaydedildi'); await load(); },
    }));
    $('[data-deliver]', el)?.addEventListener('click', deliver);
    $('[data-cancel]', el)?.addEventListener('click', cancel);
  };

  const editRepair = async () => {
    const m = formModal({
      title: 'Servis kaydını düzenle', size: 'lg', body: await repairFieldsHtml(r),
      onSubmit: async (d) => {
        await PUT(`/api/repairs/${r.id}`, { ...d, estimated_price: parseNum(d.estimated_price) });
        toast('Kaydedildi'); await load();
      },
    });
    bindChips($('form', m.el));
  };

  const deliver = () => {
    const price = r.final_price ?? r.estimated_price ?? 0;
    formModal({
      title: 'Cihazı Teslim Et', submitText: 'Teslim Et', submitClass: 'success',
      body: `<div class="stack">
        <div class="form-grid">
          ${field('Kesin ücret', moneyInp('final_price', String(price).replace('.', ',')), { req: true })}
          ${field('Garanti (gün)', `<input class="input" type="number" min="0" name="warranty_days" value="${r.warranty_days}">`)}
        </div>
        <div class="card card-b" style="background:var(--surface-2);padding:12px 14px">
          <div class="row" style="justify-content:space-between"><span class="muted">Daha önce alınan</span><b class="green">${money(r.paid)}</b></div>
          <div class="row" style="justify-content:space-between;margin-top:4px"><span class="strong">Tahsil edilecek</span><b data-rem style="font-size:18px"></b></div>
        </div>
        <div data-paybox>
          <div class="row" style="margin-bottom:8px"><span class="small strong muted">Tahsilat:</span>
            <button type="button" class="chip" data-all="cash">Tümü nakit</button><button type="button" class="chip" data-all="card">Tümü kart</button><button type="button" class="chip" data-all="transfer">Tümü havale</button></div>
          <div class="pay-grid">
            ${Object.entries(METHOD).map(([k, l]) => field(l, moneyInp('pay_' + k))).join('')}
          </div>
          <div class="small strong" data-credit style="margin-top:6px"></div>
        </div>
        <div data-refund hidden>${field('Fazla kapora iadesi yöntemi', methodSel('refund_method'))}</div>
        ${field('Yapılan işlem (fişe yazılır)', `<textarea class="input" name="diagnosis" rows="2">${esc(r.diagnosis || '')}</textarea>`)}
        <label class="check"><input type="checkbox" name="print" checked> Teslim etiketi bas</label>
      </div>`,
      onOpen: (m) => {
        const f = $('form', m);
        const upd = () => {
          const rem = r2(parseNum(f.final_price.value) - r.paid);
          $('[data-rem]', m).textContent = money(Math.max(0, rem));
          $('[data-paybox]', m).hidden = rem <= 0;
          $('[data-refund]', m).hidden = rem >= 0;
          if (rem < 0) $('[data-rem]', m).innerHTML = `<span class="red">İade: ${money(-rem)}</span>`;
          const paid = ['cash', 'card', 'transfer'].reduce((s, k) => s + parseNum(f['pay_' + k].value), 0);
          const credit = r2(rem - paid);
          $('[data-credit]', m).innerHTML = rem <= 0 ? '' : credit > 0.001 ? `<span class="red">Kalan ${money(credit)} müşterinin hesabına (veresiye) yazılacak</span>`
            : credit < -0.001 ? `<span class="red">Fazla ödeme girdiniz</span>` : '<span class="green">Ödeme tamam</span>';
        };
        f.addEventListener('input', upd);
        $$('[data-all]', m).forEach((b) => (b.onclick = () => {
          const rem = Math.max(0, r2(parseNum(f.final_price.value) - r.paid));
          ['cash', 'card', 'transfer'].forEach((k) => (f['pay_' + k].value = k === b.dataset.all ? String(rem).replace('.', ',') : ''));
          upd();
        }));
        upd();
      },
      onSubmit: async (d) => {
        if (d.diagnosis !== (r.diagnosis || '')) await PUT(`/api/repairs/${r.id}`, { ...r, diagnosis: d.diagnosis });
        await POST(`/api/repairs/${r.id}/deliver`, {
          final_price: parseNum(d.final_price), warranty_days: d.warranty_days, refund_method: d.refund_method,
          payments: { cash: parseNum(d.pay_cash), card: parseNum(d.pay_card), transfer: parseNum(d.pay_transfer) },
        });
        window.dispatchEvent(new Event('vs:celebrate'));
        toast('Cihaz teslim edildi');
        await load(); refreshCounts();
        if (d.print) printRepairDelivery(r);
      },
    });
  };

  const cancel = () => formModal({
    title: 'İptal / Tamir edilmeden iade', submitText: 'Kaydı Kapat', submitClass: 'danger solid',
    body: `<div class="stack">
      <p class="muted" style="margin:0">Cihaz tamir edilmeden müşteriye iade edilecek veya kayıt iptal edilecek. Kullanılan parça varsa önce parçalar listesinden çıkarın (stoğa döner).</p>
      ${field('Açıklama', '<textarea class="input" name="note" rows="2" placeholder="Örn: Müşteri fiyatı onaylamadı"></textarea>')}
      ${r.paid > 0 ? `<label class="check"><input type="checkbox" name="refund" checked> Alınan ${money(r.paid)} ödemeyi iade et</label>${field('İade yöntemi', methodSel('refund_method'))}` : ''}
    </div>`,
    onSubmit: async (d) => {
      await POST(`/api/repairs/${r.id}/cancel`, d);
      toast('Kayıt kapatıldı'); await load(); refreshCounts();
    },
  });

  await load();
  if (query.yazdir) printRepairIntake(r);
}
