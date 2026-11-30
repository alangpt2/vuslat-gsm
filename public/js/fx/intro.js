// Açılış gösterisi: ışık hızı tüneli → dönerek gelen krom telefon → şok dalgası → logo yazısı
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makePhone } from './models.js';
import { sound } from './sound.js';

const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

function overlay(title, sub) {
  const el = document.createElement('div');
  el.id = 'intro';
  el.innerHTML = `
    <div class="flash"></div>
    <div class="intro-text">
      <div class="intro-title">${[...title].map((ch, i) => `<span style="animation-delay:${(2.05 + i * 0.075).toFixed(3)}s">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('')}</div>
      <div class="intro-sub">${sub}</div>
      <div class="intro-bar"><i></i></div>
    </div>
    <div class="intro-skip">Geçmek için tıklayın</div>`;
  document.body.appendChild(el);
  return el;
}

/** Açılışı oynatır. Çıkış animasyonu başladığında Promise çözülür. */
export function playIntro({ level = 'full', title = 'VUSLAT GSM', sub = 'Telefon · Aksesuar · Teknik Servis' } = {}) {
  return new Promise((resolve) => {
    const el = overlay(title.toLocaleUpperCase('tr'), sub);
    let finished = false;
    let renderer, composer, raf;

    const finish = () => {
      if (finished) return;
      finished = true;
      el.classList.add('out');
      resolve();
      setTimeout(() => {
        cancelAnimationFrame(raf);
        renderer?.dispose();
        composer?.dispose?.();
        el.remove();
      }, 1000);
    };
    el.addEventListener('click', finish);
    const onKey = () => { finish(); removeEventListener('keydown', onKey); };
    addEventListener('keydown', onKey);

    if (level === 'off') {
      el.insertAdjacentHTML('afterbegin', '<img class="css-logo" src="/img/logo.svg" alt="">');
      el.querySelectorAll('.intro-title span').forEach((s, i) => (s.style.animationDelay = `${0.5 + i * 0.05}s`));
      el.querySelector('.intro-sub').style.animationDelay = '1.2s';
      requestAnimationFrame(() => el.classList.add('play'));
      setTimeout(finish, 2600);
      return;
    }

    const full = level === 'full';
    const canvas = document.createElement('canvas');
    el.prepend(canvas);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, full ? 1.75 : 1));
    renderer.setSize(innerWidth, innerHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    pmrem.dispose();
    const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 300);
    cam.position.set(0, 0.25, 6.2);

    const key = new THREE.DirectionalLight(0xffffff, 2.5);
    key.position.set(3, 4, 6);
    scene.add(key);
    const sweep = new THREE.PointLight(0xffffff, 0, 20, 1.5);
    scene.add(sweep);

    // Işık hızı tüneli
    const N = full ? 900 : 350;
    const lines = new Float32Array(N * 6);
    const speeds = new Float32Array(N);
    const reset = (i, zStart) => {
      const a = Math.random() * Math.PI * 2;
      const r = 1.2 + Math.random() * 14;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      const z = zStart ?? -150 - Math.random() * 150;
      lines.set([x, y, z, x, y, z - 1], i * 6);
      speeds[i] = 0.6 + Math.random() * 0.8;
    };
    for (let i = 0; i < N; i++) reset(i, -Math.random() * 300);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(lines, 3));
    const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, toneMapped: false, blending: THREE.AdditiveBlending });
    const warp = new THREE.LineSegments(lg, lineMat);
    scene.add(warp);

    const phone = makePhone({ detail: true });
    phone.position.set(0, 0.3, -60);
    scene.add(phone);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 128), ringMat);
    ring.position.set(0, 0.3, -0.5);
    scene.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 128), ringMat.clone());
    ring2.position.copy(ring.position);
    scene.add(ring2);

    if (full) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, cam));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.85, 0.5, 0.72));
      composer.addPass(new OutputPass());
    }

    const flash = el.querySelector('.flash');
    let boomed = false;
    let shimmered = false;
    const start = performance.now();
    requestAnimationFrame(() => el.classList.add('play'));
    sound.whoosh(1.8);

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const t = (now - start) / 1000;

      // Tünel: başta hızlanır, telefon gelince yavaşlar
      const warpSpeed = t < 1.7 ? 40 + t * 160 : Math.max(4, 300 * Math.pow(0.12, t - 1.7));
      const stretch = Math.min(40, warpSpeed * 0.12);
      for (let i = 0; i < N; i++) {
        const o = i * 6;
        lines[o + 2] += warpSpeed * speeds[i] * 0.016;
        lines[o + 5] = lines[o + 2] - stretch * speeds[i];
        if (lines[o + 5] > 8) reset(i);
      }
      lg.attributes.position.needsUpdate = true;
      lineMat.opacity = t < 1.7 ? 0.9 : Math.max(0.12, 0.9 - (t - 1.7) * 0.6);

      // Telefon: dönerek yaklaşır
      const p = clamp01((t - 0.55) / 1.25);
      const e = easeOutExpo(p);
      phone.position.z = -60 + 60 * e;
      phone.rotation.y = (1 - e) * Math.PI * 6 + Math.sin(t * 0.8) * 0.28 * e - 0.2 * e;
      phone.rotation.x = (1 - e) * 0.8 + Math.sin(t * 0.6) * 0.05;
      phone.rotation.z = (1 - e) * -0.6;
      phone.position.y = 0.3 + Math.sin(t * 1.1) * 0.05 * e;

      if (!boomed && t > 1.75) {
        boomed = true;
        sound.boom();
        flash.classList.add('go');
      }
      // Şok dalgası halkaları
      const rp = clamp01((t - 1.75) / 1.1);
      ring.scale.setScalar(1 + easeOutExpo(rp) * 9);
      ringMat.opacity = rp > 0 && rp < 1 ? (1 - rp) * 0.9 : 0;
      const rp2 = clamp01((t - 1.95) / 1.3);
      ring2.scale.setScalar(1 + easeOutExpo(rp2) * 13);
      ring2.material.opacity = rp2 > 0 && rp2 < 1 ? (1 - rp2) * 0.5 : 0;

      // Kromda gezinen ışık
      const sp = clamp01((t - 2.1) / 1.4);
      sweep.intensity = sp > 0 && sp < 1 ? Math.sin(sp * Math.PI) * 60 : 0;
      sweep.position.set(-4 + easeInOut(sp) * 8, 1.5, 2.5);
      if (!shimmered && t > 2.1) { shimmered = true; sound.shimmer(); }

      // Kamera hafif dolly
      cam.position.z = 6.2 - easeInOut(clamp01((t - 1.8) / 3)) * 0.6;
      cam.lookAt(0, 0.1, 0);

      if (composer) composer.render();
      else renderer.render(scene, cam);
      if (t > 4.6) finish();
    };
    raf = requestAnimationFrame(frame);
  });
}
