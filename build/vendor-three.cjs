// three.js ve kullanılan eklentileri public/vendor/three altına kopyalar (bağımlılıklarıyla birlikte).
// Çalıştırma: node build/vendor-three.cjs   (npm run dist öncesi otomatik çalışır)
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'node_modules', 'three');
const OUT = path.join(ROOT, 'public', 'vendor', 'three');
const ENTRY = [
  'build/three.module.js',
  'examples/jsm/environments/RoomEnvironment.js',
  'examples/jsm/geometries/RoundedBoxGeometry.js',
  'examples/jsm/postprocessing/EffectComposer.js',
  'examples/jsm/postprocessing/RenderPass.js',
  'examples/jsm/postprocessing/UnrealBloomPass.js',
  'examples/jsm/postprocessing/OutputPass.js',
];

fs.rmSync(OUT, { recursive: true, force: true });
const seen = new Set();
const queue = [...ENTRY];
while (queue.length) {
  const rel = queue.shift();
  if (seen.has(rel)) continue;
  seen.add(rel);
  const src = path.join(SRC, rel);
  const code = fs.readFileSync(src, 'utf8');
  const dst = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, code);
  for (const m of code.matchAll(/(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]/g)) {
    const spec = m[1];
    if (spec === 'three') continue;
    if (spec.startsWith('.')) queue.push(path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec)));
  }
}
fs.copyFileSync(path.join(SRC, 'LICENSE'), path.join(OUT, 'LICENSE'));
console.log(`three.js: ${seen.size} dosya public/vendor/three klasörüne kopyalandı`);
