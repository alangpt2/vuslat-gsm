// Efekt yöneticisi: 3D arka plan, açılış, etkileşim efektleri ve sesler
import { prefs } from './prefs.js';
import { sound } from './sound.js';

let backdrop = null;
let mode = 'auth';
const canvas = () => document.getElementById('bg3d');

function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

export async function startBackdrop() {
  stopBackdrop();
  const level = prefs.fx;
  document.documentElement.classList.toggle('fx-off', level === 'off');
  document.documentElement.classList.toggle('fx-lite', level === 'lite');
  const cv = canvas();
  if (level === 'off' || !webglOk()) { if (cv) cv.style.display = 'none'; return; }
  try {
    const { Backdrop } = await import('./backdrop.js');
    cv.style.display = '';
    backdrop = new Backdrop(cv, level);
    backdrop.setMode(mode);
  } catch (e) {
    console.warn('3D arka plan başlatılamadı:', e);
    if (cv) cv.style.display = 'none';
  }
}

export function stopBackdrop() {
  if (backdrop) { backdrop.dispose(); backdrop = null; }
  // Yeni WebGL bağlamı için tuvali yenile
  const old = canvas();
  if (old) { const fresh = old.cloneNode(); old.replaceWith(fresh); }
}

export function setMode(m) { mode = m; backdrop?.setMode(m); document.body.classList.toggle('auth', m === 'auth'); }
export function pulse() { backdrop?.pulse(); }
export function celebrate() { backdrop?.burst(); sound.success(); }

export async function intro(opts = {}) {
  const level = prefs.fx === 'off' || !webglOk() ? 'off' : prefs.fx;
  try {
    const { playIntro } = await import('./intro.js');
    return playIntro({ level, ...opts });
  } catch (e) {
    console.warn('Açılış oynatılamadı:', e);
  }
}

// ---------- Etkileşim efektleri ----------
let raf = 0;
let lastEvt = null;
function onMove(e) {
  lastEvt = e;
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    const ev = lastEvt;
    const target = ev.target instanceof Element ? ev.target : null;
    const card = target?.closest('.card, .pcard');
    if (card) {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${ev.clientX - r.left}px`);
      card.style.setProperty('--my', `${ev.clientY - r.top}px`);
    }
    if (prefs.fx === 'off') return;
    const tilt = target?.closest('.stat, .pcard, .login');
    document.querySelectorAll('[data-tilting]').forEach((el) => {
      if (el !== tilt) { el.style.transform = ''; delete el.dataset.tilting; }
    });
    if (tilt) {
      const r = tilt.getBoundingClientRect();
      const px = (ev.clientX - r.left) / r.width - 0.5;
      const py = (ev.clientY - r.top) / r.height - 0.5;
      const max = tilt.classList.contains('login') ? 5 : 9;
      tilt.style.transform = `perspective(900px) rotateX(${(-py * max).toFixed(2)}deg) rotateY(${(px * max).toFixed(2)}deg) translateZ(0)`;
      tilt.dataset.tilting = '1';
    }
  });
}

function onDown(e) {
  sound.unlock();
  const btn = e.target.closest?.('.btn, .nav a, .seg button, .steps button, .chip');
  if (!btn) return;
  if (btn.matches('.btn') && prefs.fx !== 'off') {
    const r = btn.getBoundingClientRect();
    const size = Math.max(r.width, r.height);
    const s = document.createElement('span');
    s.className = 'ripple';
    s.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
    btn.appendChild(s);
    setTimeout(() => s.remove(), 650);
  }
  sound.tick();
}

// Sayıları yukarı doğru sayarak göster
const moneyFmt = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', minimumFractionDigits: 2, maximumFractionDigits: 2 });
function countUp(el) {
  if (el.dataset.counted) return;
  el.dataset.counted = '1';
  const txt = el.textContent.trim();
  let target, fmt;
  if (/^-?₺[\d.]+,\d{2}$/.test(txt)) {
    target = Number(txt.replace(/[₺.]/g, '').replace(',', '.'));
    fmt = (v) => moneyFmt.format(v);
  } else {
    const m = /^(\d+)(.*)$/.exec(txt);
    if (!m) return;
    target = Number(m[1]);
    fmt = (v) => Math.round(v) + m[2];
  }
  if (!target) return;
  const start = performance.now();
  const dur = 1100;
  const step = (now) => {
    const p = Math.min(1, (now - start) / dur);
    const e = 1 - Math.pow(1 - p, 4);
    el.textContent = fmt(target * e);
    if (p < 1) requestAnimationFrame(step);
    else el.textContent = txt;
  };
  requestAnimationFrame(step);
}

export function initInteractions() {
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerdown', onDown, { passive: true });
  addEventListener('vs:toast', (e) => (e.detail === 'err' ? sound.error() : null));
  addEventListener('vs:celebrate', celebrate);
  addEventListener('vs:added', () => sound.add());
  const mo = new MutationObserver(() => {
    if (prefs.fx === 'off') return;
    document.querySelectorAll('.stat .val:not([data-counted])').forEach(countUp);
  });
  mo.observe(document.getElementById('root'), { childList: true, subtree: true });
}

export { prefs, sound };
