import { $, $$, esc, icon, GET, POST, field, inp, moneyInp, area, sel, methodSel, parseNum, toast, fail, state, navigate, today } from '../lib.js';
import { customerPicker } from '../components.js';

export const BRANDS = ['Apple', 'Samsung', 'Xiaomi', 'Redmi', 'Huawei', 'Oppo', 'Realme', 'Vivo', 'Honor', 'General Mobile', 'Tecno', 'Infinix', 'Nokia', 'Motorola', 'OnePlus', 'Google', 'TCL', 'Reeder', 'Casper'];
const ACCESSORIES = ['Kılıf', 'SIM Kart', 'Hafıza Kartı', 'Şarj Aleti', 'Kablo', 'Kutu', 'Kalem'];
const COMPLAINTS = ['Ekran kırık', 'Dokunmatik çalışmıyor', 'Batarya şişmiş / çabuk bitiyor', 'Şarj olmuyor (soket)', 'Açılmıyor', 'Sıvı teması', 'Hoparlör / mikrofon', 'Kamera arızası', 'Arka cam kırık', 'Yazılım / format', 'Face ID / parmak izi', 'Şebeke / sinyal yok'];
const DAMAGES = ['Kasa çizik', 'Köşe ezik', 'Ekran çizik', 'Arka cam çatlak', 'Kamera camı kırık', 'Tuş arızalı', 'Daha önce açılmış'];

/** Servis formu alanları (yeni kayıt ve düzenleme için ortak) */
export async function repairFieldsHtml(r = {}) {
  const users = await GET('/api/users/active');
  const chips = (list, target) => `<div class="chips" style="margin-top:6px">${list.map((t) => `<button type="button" class="chip" data-add="${target}" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
  return `
    <datalist id="brands">${BRANDS.map((b) => `<option value="${b}">`).join('')}</datalist>
    <div class="form-grid">
      ${field('Marka', inp('brand', r.brand, 'list="brands" placeholder="Örn: Apple" autocomplete="off"'))}
      ${field('Model', inp('model', r.model, 'placeholder="Örn: iPhone 13 Pro" autocomplete="off"'), { req: true })}
      ${field('IMEI / Seri No', inp('imei', r.imei, 'inputmode="numeric" autocomplete="off" placeholder="*#06# ile öğrenilir"'))}
      ${field('Renk', inp('color', r.color, 'autocomplete="off"'))}
      ${field('Ekran şifresi / desen', inp('passcode', r.passcode, 'autocomplete="off" placeholder="Şifre veya desen sırası (örn: L şekli 1-4-7-8-9)"'))}
      <div class="field">${field('Teslim alınanlar', inp('accessories', r.accessories, 'placeholder="Cihazla birlikte bırakılanlar" autocomplete="off"'))}${chips(ACCESSORIES, 'accessories')}</div>
      <div class="field full">${field('Arıza / müşteri şikayeti', area('complaint', r.complaint, 'rows="3" placeholder="Müşterinin anlattığı arıza"'), { req: true })}${chips(COMPLAINTS, 'complaint')}</div>
      <div class="field full">${field('Cihazdaki mevcut hasarlar', area('pre_damage', r.pre_damage, 'rows="2" placeholder="Teslim alırken gözle görülen çizik, kırık vb."'))}${chips(DAMAGES, 'pre_damage')}</div>
      ${r.id ? field('Yapılan işlem / tespit', area('diagnosis', r.diagnosis, 'rows="2"'), { full: true }) : ''}
      ${field('Tahmini ücret', moneyInp('estimated_price', r.estimated_price || ''))}
      ${field('Tahmini teslim tarihi', `<input type="date" class="input" name="promised_date" value="${esc(r.promised_date || '')}" min="${r.id ? '' : today()}">`)}
      ${field('Teknisyen', sel('technician_id', [['', '— Seçilmedi —'], ...users.map((u) => [u.id, u.name])], r.technician_id ?? ''))}
      ${field('Garanti (gün)', `<input class="input" name="warranty_days" type="number" min="0" value="${esc(r.warranty_days ?? state.settings.default_warranty_days ?? 30)}">`)}
      ${field('Dahili not', area('notes', r.notes, 'rows="2" placeholder="Sadece dükkan içi görünür, fişe basılmaz"'), { full: true })}
    </div>`;
}

export function bindChips(root) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]');
    if (!b) return;
    const t = root.querySelector(`[name="${b.dataset.add}"]`);
    const parts = t.value.split(/,\s*/).map((s) => s.trim()).filter(Boolean);
    const i = parts.indexOf(b.dataset.v);
    if (i >= 0) parts.splice(i, 1); else parts.push(b.dataset.v);
    t.value = parts.join(', ');
    b.classList.toggle('on', i < 0);
  });
  $$('[data-add]', root).forEach((b) => {
    const t = root.querySelector(`[name="${b.dataset.add}"]`);
    if (t.value.split(/,\s*/).includes(b.dataset.v)) b.classList.add('on');
  });
}

export default async function ({ el, actions, query }) {
  actions(`<a class="btn" href="#/servis">${icon('back')} Servis Listesi</a>`);
  el.innerHTML = `
    <form class="split" novalidate>
      <div class="stack">
        <div class="card"><div class="card-h"><h3>1. Müşteri</h3></div><div class="card-b" data-cust></div></div>
        <div class="card"><div class="card-h"><h3>2. Cihaz ve Arıza</h3></div><div class="card-b" data-fields></div></div>
      </div>
      <div class="card" style="position:sticky;top:72px">
        <div class="card-h"><h3>3. Kapora</h3></div>
        <div class="card-b stack">
          ${field('Alınan kapora / ön ödeme', moneyInp('deposit', ''), { hint: 'Kapora alınmadıysa boş bırakın' })}
          ${field('Ödeme yöntemi', methodSel('deposit_method'))}
          <label class="check"><input type="checkbox" name="print" checked> Kayıttan sonra kabul fişini yazdır</label>
          <button class="btn primary lg" type="submit" style="width:100%">${icon('check')} Servis Kaydını Oluştur</button>
          <p class="small faint" style="margin:0">Kayıt sonrası müşteriye WhatsApp ile bilgi mesajı gönderebilirsiniz.</p>
        </div>
      </div>
    </form>`;
  const form = $('form', el);
  const picker = customerPicker($('[data-cust]', el), { required: true });
  $('[data-fields]', el).innerHTML = await repairFieldsHtml({});
  bindChips(form);
  if (query.musteri) {
    try { picker.set(await GET(`/api/customers/${query.musteri}`)); } catch {}
  }

  form.onsubmit = async (e) => {
    e.preventDefault();
    const cust = picker.value();
    if (!cust) return toast('Müşteri seçin veya yeni müşteri bilgisi girin', 'err');
    const d = Object.fromEntries(new FormData(form));
    const body = {
      ...d,
      customer_id: cust.customer_id, customer: cust.customer_id ? undefined : cust.customer,
      estimated_price: parseNum(d.estimated_price), deposit: parseNum(d.deposit),
    };
    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    try {
      const { id } = await POST('/api/repairs', body);
      toast('Servis kaydı oluşturuldu');
      navigate(`/servis/${id}?yeni=1${form.elements.print.checked ? '&yazdir=1' : ''}`);
    } catch (err) { fail(err); btn.disabled = false; }
  };
}
