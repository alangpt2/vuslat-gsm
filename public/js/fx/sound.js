// Dosya gerektirmeyen, anlık sentezlenen arayüz sesleri (Web Audio)
import { prefs } from './prefs.js';

let ctx = null;
let master = null;
let noiseBuf = null;

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.32;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone({ freq = 440, to, type = 'sine', dur = 0.15, vol = 0.3, delay = 0, attack = 0.005 }) {
  const c = ac();
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise({ dur = 1, vol = 0.3, from = 200, to = 4000, q = 1.2, delay = 0, type = 'bandpass' }) {
  const c = ac();
  const t = c.currentTime + delay;
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + dur + 0.05);
}

const on = () => prefs.sound;

export const sound = {
  tick() { if (on()) tone({ freq: 1800, to: 1200, type: 'triangle', dur: 0.04, vol: 0.06 }); },
  hover() { if (on()) tone({ freq: 2400, type: 'sine', dur: 0.025, vol: 0.015 }); },
  add() { if (on()) { tone({ freq: 880, to: 1320, type: 'sine', dur: 0.09, vol: 0.12 }); } },
  success() {
    if (!on()) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ freq: f, type: 'sine', dur: 0.5, vol: 0.13, delay: i * 0.07 }));
    tone({ freq: 2093, type: 'triangle', dur: 0.6, vol: 0.03, delay: 0.28 });
  },
  error() { if (on()) { tone({ freq: 220, to: 140, type: 'sawtooth', dur: 0.18, vol: 0.08 }); tone({ freq: 180, to: 110, type: 'square', dur: 0.2, vol: 0.04, delay: 0.09 }); } },
  whoosh(dur = 1.4) { if (on()) noise({ dur, vol: 0.22, from: 120, to: 6000, q: 0.9 }); },
  boom() {
    if (!on()) return;
    tone({ freq: 90, to: 32, type: 'sine', dur: 1.6, vol: 0.55, attack: 0.01 });
    noise({ dur: 0.9, vol: 0.25, from: 3000, to: 120, q: 0.6, type: 'lowpass' });
  },
  shimmer() {
    if (!on()) return;
    for (let i = 0; i < 9; i++) tone({ freq: 1400 + i * 260, type: 'sine', dur: 0.4, vol: 0.025, delay: i * 0.06 });
  },
  unlock() { try { ac(); } catch {} },
};
