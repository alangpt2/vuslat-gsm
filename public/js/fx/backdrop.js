// Uygulamanın arkasında sürekli çalışan 3D sahne
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makePhone, dotTexture } from './models.js';

const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;

export class Backdrop {
  constructor(canvas, level = 'full') {
    this.canvas = canvas;
    this.level = level;
    this.full = level === 'full';
    this.mode = 'auth';
    this.mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    this.kick = 0;
    this.bursts = [];
    this.clock = new THREE.Clock();
    this.last = 0;
    this._init();
  }

  _init() {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: this.full, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, this.full ? 1.6 : 1));
    r.setSize(innerWidth, innerHeight, false);
    r.setClearColor(0x000000, 1);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;

    const s = (this.scene = new THREE.Scene());
    s.fog = new THREE.FogExp2(0x000000, 0.042);
    const pmrem = new THREE.PMREMGenerator(r);
    s.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const cam = (this.camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 200));
    cam.position.set(0, 0.4, 10);

    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(5, 6, 8);
    s.add(key);
    this.spot = new THREE.PointLight(0xffffff, 40, 30, 1.6);
    s.add(this.spot);

    // Yüzen krom telefonlar
    this.phones = [];
    const n = this.full ? 8 : 3;
    for (let i = 0; i < n; i++) {
      const p = makePhone({ detail: this.full && i < 5 });
      const side = i % 2 ? 1 : -1;
      p.userData = {
        base: new THREE.Vector3(side * rand(4.5, 11), rand(-3.2, 3.6), rand(-16, -3)),
        spin: new THREE.Vector3(rand(-0.25, 0.25), rand(0.15, 0.45) * (Math.random() < 0.5 ? -1 : 1), rand(-0.15, 0.15)),
        phase: rand(0, Math.PI * 2),
        amp: rand(0.15, 0.45),
      };
      p.position.copy(p.userData.base);
      p.rotation.set(rand(-0.6, 0.6), rand(0, Math.PI * 2), rand(-0.4, 0.4));
      p.scale.setScalar(rand(0.8, 1.25));
      s.add(p);
      this.phones.push(p);
    }

    // Giriş ekranındaki ana telefon
    this.hero = makePhone({ detail: true });
    this.hero.scale.setScalar(1.55);
    this.hero.position.set(14, 0, 1);
    s.add(this.hero);

    // Yıldız tozu
    const count = this.full ? 2200 : 600;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rand(-30, 30);
      pos[i * 3 + 1] = rand(-16, 16);
      pos[i * 3 + 2] = rand(-40, 8);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dot = dotTexture();
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.07, map: this.dot, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff,
    }));
    s.add(this.dust);

    // Zemin ızgarası (sonsuza akan)
    this.grid = new THREE.GridHelper(160, 80, 0x3a3a3f, 0x161618);
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.55;
    this.grid.position.y = -5.2;
    s.add(this.grid);

    // Arka plandaki halkalar ve tel kafes küre
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, toneMapped: false });
    this.rings = [7.5, 9.5].map((rad, i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(rad, i ? 0.01 : 0.018, 8, 240), ringMat);
      m.position.set(0, 1, -22);
      m.rotation.x = 1.25 + i * 0.25;
      s.add(m);
      return m;
    });
    this.ico = new THREE.Mesh(
      new THREE.IcosahedronGeometry(3.6, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.07 })
    );
    this.ico.position.set(0, 1, -22);
    s.add(this.ico);

    if (this.full) {
      this.composer = new EffectComposer(r);
      this.composer.addPass(new RenderPass(s, cam));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.55, 0.78);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }

    this._onResize = () => this.resize();
    this._onMove = (e) => {
      this.mouse.tx = (e.clientX / innerWidth) * 2 - 1;
      this.mouse.ty = (e.clientY / innerHeight) * 2 - 1;
    };
    addEventListener('resize', this._onResize);
    addEventListener('pointermove', this._onMove, { passive: true });
    this._loop = this._loop.bind(this);
    this.raf = requestAnimationFrame(this._loop);
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.composer?.setSize(innerWidth, innerHeight);
  }

  setMode(mode) { this.mode = mode; }
  pulse() { this.kick = 1; }

  /** Başarılı işlemde ortadan saçılan parlak parçacıklar */
  burst() {
    const n = this.full ? 420 : 140;
    const pos = new Float32Array(n * 3);
    const vel = [];
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(3, 9));
      vel.push(v);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.14, map: this.dot, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    pts.position.set(0, 0, 2);
    this.scene.add(pts);
    this.bursts.push({ pts, vel, t: 0 });
    this.kick = 1.4;
  }

  _loop(now) {
    this.raf = requestAnimationFrame(this._loop);
    if (document.hidden) return;
    // Hafif modda 30 FPS
    if (!this.full && now - this.last < 32) return;
    this.last = now;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;
    const m = this.mouse;
    m.x = lerp(m.x, m.tx, 0.04);
    m.y = lerp(m.y, m.ty, 0.04);
    this.kick = lerp(this.kick, 0, 0.06);

    const auth = this.mode === 'auth';
    const cam = this.camera;
    cam.position.x = lerp(cam.position.x, m.x * 0.9, 0.05);
    cam.position.y = lerp(cam.position.y, 0.4 - m.y * 0.55, 0.05);
    cam.position.z = lerp(cam.position.z, (auth ? 8.6 : 10) - this.kick * 0.9, 0.06);
    cam.lookAt(0, 0, -6);

    for (const p of this.phones) {
      const u = p.userData;
      p.rotation.x += u.spin.x * dt;
      p.rotation.y += u.spin.y * dt;
      p.rotation.z += u.spin.z * dt * 0.5;
      p.position.y = u.base.y + Math.sin(t * 0.6 + u.phase) * u.amp;
      p.position.x = u.base.x + Math.cos(t * 0.3 + u.phase) * 0.2;
    }

    // Ana telefon: girişte sağda büyük, uygulamada sahneden çıkar
    const h = this.hero;
    const narrow = innerWidth < 1000;
    const hx = auth ? (narrow ? 0 : 4.3) : 16;
    const hz = auth ? (narrow ? -4 : 0.6) : -6;
    const hs = auth ? 0.035 : 0.09;
    h.position.x = lerp(h.position.x, hx, hs);
    h.position.z = lerp(h.position.z, hz, hs);
    h.visible = h.position.x < 15;
    h.position.y = Math.sin(t * 0.8) * 0.12;
    h.rotation.y = Math.sin(t * 0.35) * 0.55 - 0.35 + m.x * 0.25;
    h.rotation.x = Math.sin(t * 0.5) * 0.06 + m.y * 0.12;
    h.rotation.z = Math.sin(t * 0.4) * 0.03;

    this.spot.position.set(Math.sin(t * 0.5) * 8, 3 + Math.cos(t * 0.7) * 2, 4);

    this.dust.rotation.y = t * 0.012;
    this.dust.position.z = (t * 0.6) % 8;
    this.grid.position.z = (t * 1.6) % 2;
    this.rings[0].rotation.z = t * 0.08;
    this.rings[1].rotation.z = -t * 0.05;
    this.ico.rotation.y = t * 0.06;
    this.ico.rotation.x = t * 0.03;

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.t += dt;
      const arr = b.pts.geometry.attributes.position.array;
      b.vel.forEach((v, k) => {
        arr[k * 3] += v.x * dt; arr[k * 3 + 1] += v.y * dt; arr[k * 3 + 2] += v.z * dt;
        v.multiplyScalar(0.965);
      });
      b.pts.geometry.attributes.position.needsUpdate = true;
      b.pts.material.opacity = Math.max(0, 1 - b.t / 1.6);
      if (b.t > 1.6) {
        this.scene.remove(b.pts);
        b.pts.geometry.dispose();
        b.pts.material.dispose();
        this.bursts.splice(i, 1);
      }
    }

    if (this.bloom) this.bloom.strength = 0.55 + this.kick * 0.35;
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, cam);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this._onResize);
    removeEventListener('pointermove', this._onMove);
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) [].concat(o.material).forEach((m) => m.dispose());
    });
    this.composer?.dispose?.();
    this.renderer.dispose();
  }
}
