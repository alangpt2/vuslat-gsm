// Ortak 3D modeller: krom akıllı telefon
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

let screenTex = null;
export function screenTexture() {
  if (screenTex) return screenTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1050;
  const g = c.getContext('2d');
  roundRect(g, 0, 0, 512, 1050, 64);
  g.clip();
  const bg = g.createLinearGradient(0, 0, 512, 1050);
  bg.addColorStop(0, '#1d1d22');
  bg.addColorStop(0.5, '#040405');
  bg.addColorStop(1, '#16161a');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 1050);
  // ışık yansıması
  const sh = g.createLinearGradient(0, 0, 420, 700);
  sh.addColorStop(0, 'rgba(255,255,255,0.13)');
  sh.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.fillStyle = sh;
  g.fillRect(0, 0, 512, 1050);
  // ince çizgiler
  g.strokeStyle = 'rgba(255,255,255,0.05)';
  g.lineWidth = 1;
  for (let y = 120; y < 1050; y += 40) { g.beginPath(); g.moveTo(40, y); g.lineTo(472, y); g.stroke(); }
  // dinamik ada
  g.fillStyle = '#000';
  roundRect(g, 191, 26, 130, 38, 19);
  g.fill();
  // logo
  g.shadowColor = 'rgba(255,255,255,0.9)';
  g.shadowBlur = 30;
  g.strokeStyle = '#fff';
  g.lineWidth = 13;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  roundRect(g, 196, 340, 120, 236, 28);
  g.stroke();
  g.beginPath();
  g.moveTo(226, 412);
  g.lineTo(256, 488);
  g.lineTo(286, 412);
  g.stroke();
  g.beginPath();
  g.arc(256, 540, 9, 0, Math.PI * 2);
  g.fillStyle = '#fff';
  g.fill();
  g.shadowBlur = 18;
  g.textAlign = 'center';
  g.font = '700 46px "Segoe UI", Arial';
  if ('letterSpacing' in g) g.letterSpacing = '14px';
  g.fillText('VUSLAT', 263, 672);
  g.shadowBlur = 0;
  g.font = '500 22px "Segoe UI", Arial';
  if ('letterSpacing' in g) g.letterSpacing = '10px';
  g.fillStyle = '#8b8b93';
  g.fillText('GSM · TEKNİK SERVİS', 261, 716);
  screenTex = new THREE.CanvasTexture(c);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = 8;
  return screenTex;
}

let mats = null;
function materials() {
  if (mats) return mats;
  mats = {
    chrome: new THREE.MeshPhysicalMaterial({ color: 0xd8d8de, metalness: 1, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 }),
    dark: new THREE.MeshPhysicalMaterial({ color: 0x060607, metalness: 0.6, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0x010101, metalness: 0.9, roughness: 0.02, clearcoat: 1 }),
    screen: new THREE.MeshBasicMaterial({ map: screenTexture(), transparent: true, toneMapped: false }),
  };
  return mats;
}

/** Krom çerçeveli, ön ekranında logo olan akıllı telefon */
export function makePhone({ detail = true } = {}) {
  const m = materials();
  const W = 1, H = 2.05, D = 0.105;
  const group = new THREE.Group();
  const seg = detail ? 6 : 3;

  group.add(new THREE.Mesh(new RoundedBoxGeometry(W, H, D, seg, 0.14), m.chrome));

  const front = new THREE.Mesh(new RoundedBoxGeometry(W - 0.035, H - 0.035, 0.012, seg, 0.125), m.dark);
  front.position.z = D / 2 + 0.002;
  group.add(front);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.07, H - 0.07), m.screen);
  screen.position.z = D / 2 + 0.0095;
  group.add(screen);

  const back = new THREE.Mesh(new RoundedBoxGeometry(W - 0.035, H - 0.035, 0.012, seg, 0.125), m.dark);
  back.position.z = -D / 2 - 0.002;
  group.add(back);

  if (detail) {
    const island = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.44, 0.035, 4, 0.1), m.dark);
    island.position.set(-0.22, 0.74, -D / 2 - 0.02);
    group.add(island);
    const lensGeo = new THREE.CylinderGeometry(0.078, 0.078, 0.04, 32);
    const ringGeo = new THREE.TorusGeometry(0.082, 0.012, 8, 32);
    [[-0.32, 0.84], [-0.32, 0.64], [-0.12, 0.74]].forEach(([x, y]) => {
      const lens = new THREE.Mesh(lensGeo, m.lens);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(x, y, -D / 2 - 0.045);
      group.add(lens);
      const ring = new THREE.Mesh(ringGeo, m.chrome);
      ring.position.set(x, y, -D / 2 - 0.065);
      group.add(ring);
    });
    const btnGeo = new RoundedBoxGeometry(0.03, 0.22, 0.05, 2, 0.012);
    [[W / 2 + 0.008, 0.45], [-W / 2 - 0.008, 0.55], [-W / 2 - 0.008, 0.28]].forEach(([x, y]) => {
      const b = new THREE.Mesh(btnGeo, m.chrome);
      b.position.set(x, y, 0);
      group.add(b);
    });
  }
  return group;
}

export function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,0.8)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}
