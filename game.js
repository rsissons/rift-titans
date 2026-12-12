// Rift Titans: giant robot vs kaiju brawler. Touch-first, Three.js, no build step.
import * as THREE from './vendor/three.module.js';

const V3 = THREE.Vector3;
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const dist2D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const srand = mulberry32(2013);
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- settings
const WORLD = 700, HALF = WORLD / 2;
const DIFFS = {
  easy: { hp: 320, kDmg: 0.5, kHp: 0.8, windMul: 1.35, autoFace: 80 },
  hard: { hp: 220, kDmg: 1.0, kHp: 1.0, windMul: 1.0, autoFace: 55 },
};
let diffName = 'easy', D = DIFFS.easy;

// ---------------------------------------------------------------- terrain: city on the south shore, bay to the north
function hash(x, z) { const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return n - Math.floor(n); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z) { let s = 0, a = 1, f = 1, t = 0; for (let i = 0; i < 4; i++) { s += a * vnoise(x * f, z * f); t += a; a *= 0.5; f *= 2; } return s / t; }

const RIFT = new V3(-20, 0, 230), START = new V3(0, 0, -150);
const ISLANDS = [{ x: -190, z: 110, r: 55, h: 16 }, { x: 200, z: 70, r: 45, h: 11 }, { x: 150, z: 255, r: 35, h: 9 }];
const CITY = { minX: -250, maxX: 250, minZ: -290, maxZ: -95 };
const SHORE_Z = -80;

function heightFn(x, z) {
  const n = fbm(x / 80 + 5, z / 80 + 5);
  let h = lerp(4 + n * 5, -3.6 + n * 1.5, smooth((z - SHORE_Z) / 55));   // shallow bay: giants wade, nobody drowns
  const ex = Math.abs(x) / HALF, es = -z / HALF;
  h += Math.pow(Math.max(0, ex - 0.78) / 0.22, 2) * 70 + Math.pow(Math.max(0, es - 0.86) / 0.14, 2) * 60;
  for (const is of ISLANDS) { const d = Math.hypot(x - is.x, z - is.z); if (d < is.r) h = Math.max(h, lerp(is.h + n * 4, h, smooth(d / is.r))); }
  // flatten the city blocks
  const inX = smooth(Math.min(x - CITY.minX, CITY.maxX - x) / 20), inZ = smooth(Math.min(z - CITY.minZ, CITY.maxZ - z) / 20);
  h = lerp(h, 5, inX * inZ);
  return h;
}
const SEG = 175, GN = SEG + 1, CELL = WORLD / SEG;
const HGRID = new Float32Array(GN * GN);
for (let iy = 0; iy < GN; iy++) for (let ix = 0; ix < GN; ix++) HGRID[iy * GN + ix] = heightFn(-HALF + ix * CELL, -HALF + iy * CELL);
function groundAt(x, z) {
  const fx = clamp((x + HALF) / CELL, 0, SEG - 0.001), fz = clamp((z + HALF) / CELL, 0, SEG - 0.001);
  const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  const a = HGRID[iz * GN + ix], b = HGRID[iz * GN + ix + 1], c = HGRID[(iz + 1) * GN + ix], d = HGRID[(iz + 1) * GN + ix + 1];
  return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
}
const WATER_Y = 0;
const inWater = (x, z) => groundAt(x, z) < WATER_Y - 1;

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(innerWidth, innerHeight);
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const SKY = new THREE.Color('#23324a');
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 130, 560);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 1, 1200);
scene.add(new THREE.HemisphereLight(0x9ab8e8, 0x3a3640, 1.7));
const moon = new THREE.DirectionalLight(0xc8dcff, 1.5); moon.position.set(-150, 220, 120); scene.add(moon);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const matCache = new Map();
function mat(c, glow) {
  const k = c + (glow ? 'g' : '');
  if (!matCache.has(k)) matCache.set(k, glow ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
  return matCache.get(k);
}
const geoBox = new THREE.BoxGeometry(1, 1, 1);
const sphGeo = new THREE.SphereGeometry(1, 12, 8);
const coneGeo = new THREE.ConeGeometry(1, 1, 6);
function box(w, h, d, m, x, y, z, parent) {
  const mesh = new THREE.Mesh(geoBox, typeof m === 'string' ? mat(m) : m);
  mesh.scale.set(w, h, d); mesh.position.set(x, y, z);
  if (parent) parent.add(mesh);
  return mesh;
}

// ---------------------------------------------------------------- AI-made textures (ChatGPT / Gemini), applied when they finish loading
const texLoader = new THREE.TextureLoader();
const TEX = {};
const skinUsers = [];   // kaiju materials waiting for the skin
function loadTex(name, repeat, cb) {
  texLoader.load('tex/' + name + '.jpg', (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    TEX[name] = t; if (cb) cb(t);
  }, undefined, () => { /* missing texture: keep the flat colors */ });
}
function applyKaijuSkin(m) {
  if (!TEX.kaiju_skin || !TEX.kaiju_veins || m.userData.skinned) return;
  m.userData.skinned = true;
  m.map = TEX.kaiju_skin; m.color.multiplyScalar(2.0);
  if (m.emissive && m.userData.veins) { m.emissiveMap = TEX.kaiju_veins; m.emissiveIntensity = 0.75; }
  m.needsUpdate = true;
}
const skinReady = () => skinUsers.forEach(applyKaijuSkin);
loadTex('kaiju_skin', 1.3, skinReady);
loadTex('kaiju_veins', 1.3, skinReady);
loadTex('sky', 1, (t) => { t.repeat.set(1, 1); t.mapping = THREE.EquirectangularReflectionMapping; scene.background = t; });
loadTex('titan_armor', 1, (t) => {
  const body = mat('#8299b2'), trim = mat('#3d4c5e');
  body.map = t; body.color.set('#ffffff').multiplyScalar(1.7); trim.map = t; trim.color.set('#8d98a6');
  body.needsUpdate = trim.needsUpdate = true;
});

// ---------------------------------------------------------------- world
const colliders = [], buildings = [];
function windowTexture(seed, lit) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d'), r = mulberry32(seed);
  g.fillStyle = lit ? '#000' : '#4a5563'; g.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 124; y += 8) for (let x = 4; x < 60; x += 8) {
    const on = r() < 0.38;
    g.fillStyle = lit ? (on ? (r() < 0.8 ? '#ffd88a' : '#9fd8ff') : '#000') : '#232a33';
    g.fillRect(x, y, 5, 5);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
  return t;
}
const BUILD_MATS = [1, 2, 3].map((s) => new THREE.MeshLambertMaterial({ map: windowTexture(s, false), emissive: 0xffffff, emissiveMap: windowTexture(s, true), emissiveIntensity: 0.85 }));

function buildWorld() {
  const geo = new THREE.PlaneGeometry(WORLD, WORLD, SEG, SEG); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, HGRID[i]);
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal, cols = new Float32Array(pos.count * 3), c = new THREE.Color();
  const C = { sand: new THREE.Color('#8f8468'), grass: new THREE.Color('#3f5236'), rock: new THREE.Color('#5d5a58'), city: new THREE.Color('#3b3f45'), seabed: new THREE.Color('#2d3b3a'), snow: new THREE.Color('#c9d2da') };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = pos.getY(i), slope = 1 - nrm.getY(i);
    c.copy(C.grass).lerp(C.rock, smooth(Math.max((h - 22) / 12, (slope - 0.25) / 0.2)));
    if (h > 50) c.lerp(C.snow, smooth((h - 50) / 10));
    if (h < 2.5) c.lerp(C.sand, smooth((2.5 - h) / 2));
    if (h < -1.5) c.lerp(C.seabed, smooth((-1.5 - h) / 3));
    if (x > CITY.minX && x < CITY.maxX && z > CITY.minZ && z < CITY.maxZ) c.lerp(C.city, 0.9);
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })));
  const water = new THREE.Mesh(new THREE.PlaneGeometry(WORLD * 2, WORLD * 2), new THREE.MeshLambertMaterial({ color: '#1f4660', transparent: true, opacity: 0.82 }));
  water.rotation.x = -Math.PI / 2; water.position.y = WATER_Y; scene.add(water);

  // city blocks
  for (let x = CITY.minX + 22; x < CITY.maxX - 10; x += 38) for (let z = CITY.minZ + 22; z < CITY.maxZ - 8; z += 38) {
    if (Math.abs(x) < 26 || Math.abs(z - START.z) < 22 || srand() < 0.18) continue;   // main avenue, cross street, plazas
    const w = 12 + srand() * 10, d = 12 + srand() * 10, h = 14 + Math.pow(srand(), 1.6) * 44;
    const g = groundAt(x, z);
    const m = box(w, h, d, BUILD_MATS[Math.floor(srand() * 3)], x, g + h / 2, z, scene);
    box(w * 0.5, 3, d * 0.5, '#2a3038', x, g + h + 1.5, z, scene);
    if (h > 40) { const bl = new THREE.Mesh(sphGeo, mat('#ff3030', true)); bl.scale.setScalar(0.6); bl.position.set(x, g + h + 4, z); scene.add(bl); }
    colliders.push({ type: 'b', minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, top: g + h });
    buildings.push({ x, z, w, d, m });
  }
  // piers
  for (const px of [-160, -60, 80, 170]) {
    box(10, 1.5, 60, '#4a4036', px, 2.5, SHORE_Z + 20, scene);
    for (let k = 0; k < 6; k++) box(1, 8, 1, '#3a3229', px + (k % 2 ? 4 : -4), -1.5, SHORE_Z + 2 + Math.floor(k / 2) * 22, scene);
  }
  // harbor cranes (landmarks)
  for (const [cx, cz] of [[-110, -92], [120, -92]]) {
    const g = groundAt(cx, cz);
    box(2, 34, 2, '#d08a2a', cx, g + 17, cz, scene); box(2, 2, 30, '#d08a2a', cx, g + 33, cz + 8, scene);
    colliders.push({ type: 'c', x: cx, z: cz, r: 2.5 });
  }
  // the Rift: glowing ring under the bay
  const rift = new THREE.Mesh(new THREE.TorusGeometry(26, 3, 8, 40), new THREE.MeshBasicMaterial({ color: '#5ff0ff', transparent: true, opacity: 0.7 }));
  rift.rotation.x = -Math.PI / 2; rift.position.set(RIFT.x, -0.9, RIFT.z); scene.add(rift);
  const riftCore = new THREE.Mesh(new THREE.CircleGeometry(24, 32), new THREE.MeshBasicMaterial({ color: '#1a8cff', transparent: true, opacity: 0.35 }));
  riftCore.rotation.x = -Math.PI / 2; riftCore.position.set(RIFT.x, -0.7, RIFT.z); scene.add(riftCore);
  // island rocks and trees
  const dummy = new THREE.Object3D(), rocks = [];
  for (let i = 0; i < 2500 && rocks.length < 120; i++) {
    const x = (srand() - 0.5) * (WORLD - 30), z = (srand() - 0.5) * (WORLD - 30), h = groundAt(x, z);
    if (h < 2 || (x > CITY.minX - 10 && x < CITY.maxX + 10 && z > CITY.minZ - 10 && z < CITY.maxZ + 10)) continue;
    rocks.push([x, h, z, 1.5 + Math.pow(srand(), 2) * 6]);
  }
  const rockMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat('#5e5a55'), rocks.length);
  rocks.forEach(([x, h, z, s], i) => {
    dummy.position.set(x, h + s * 0.2, z); dummy.rotation.set(srand() * 3, srand() * 3, srand() * 3); dummy.scale.set(s, s * 0.7, s); dummy.updateMatrix(); rockMesh.setMatrixAt(i, dummy.matrix);
  });
  scene.add(rockMesh);
}
buildWorld();

// rain
const RAIN_N = 1400, rainPos = new Float32Array(RAIN_N * 6);
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#9fb8d8', transparent: true, opacity: 0.45 }));
rain.frustumCulled = false; scene.add(rain);
const rainDrops = [];
for (let i = 0; i < RAIN_N; i++) rainDrops.push([rnd(-110, 110), rnd(0, 120), rnd(-110, 110)]);
function updateRain(dt) {
  const c = camera.position;
  for (let i = 0; i < RAIN_N; i++) {
    const d = rainDrops[i]; d[1] -= 90 * dt; if (d[1] < -10) { d[1] += 130; d[0] = rnd(-110, 110); d[2] = rnd(-110, 110); }
    const x = c.x + d[0], y = c.y - 40 + d[1], z = c.z + d[2];
    rainPos.set([x, y, z, x + 0.4, y + 3.2, z], i * 6);
  }
  rainGeo.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- the Titan
function buildTitan() {
  const root = new THREE.Group(), inner = new THREE.Group(); inner.scale.setScalar(2.6); root.add(inner);
  const body = '#8299b2', trim = '#3d4c5e', dark = '#262e38', glow = '#7fe8ff';
  const hips = new THREE.Group(); hips.position.y = 4.85; inner.add(hips);
  box(2.6, 1, 1.6, trim, 0, 0, 0, hips);
  const legs = [];
  for (const side of [-1, 1]) {
    const upper = new THREE.Group(); upper.position.set(side * 1.3, 0, 0); hips.add(upper);
    box(1.2, 2.4, 1.3, body, 0, -1.2, 0, upper);
    const knee = new THREE.Group(); knee.position.set(0, -2.4, 0); upper.add(knee);
    box(1.15, 2.2, 1.25, body, 0, -1.1, -0.1, knee); box(1.2, 0.7, 0.5, trim, 0, -0.2, 0.6, knee);
    const ankle = new THREE.Group(); ankle.position.set(0, -2.2, -0.1); knee.add(ankle);
    box(1.6, 0.5, 2.5, dark, 0, 0, 0.35, ankle);
    legs.push({ upper, knee, ankle, side });
  }
  const torso = new THREE.Group(); torso.position.y = 5.3; inner.add(torso);
  box(2.2, 1.2, 1.6, trim, 0, 0.6, 0, torso);
  box(4.4, 2.6, 2.6, body, 0, 2.4, 0, torso);
  box(3.4, 0.5, 2.8, trim, 0, 1.2, 0, torso);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.25, 16), mat(glow, true));
  core.rotation.x = Math.PI / 2; core.position.set(0, 2.5, 1.32); torso.add(core);
  const head = new THREE.Group(); head.position.set(0, 4.1, 0.15); torso.add(head);
  box(1.3, 1.0, 1.3, body, 0, 0, 0, head); box(1.0, 0.25, 0.1, glow, 0, 0.1, 0.68, head).material = mat(glow, true);
  box(0.4, 0.5, 1.4, trim, 0, 0.6, -0.1, head);
  const arms = [];
  for (const side of [-1, 1]) {
    box(1.9, 1.3, 2.1, trim, side * 2.95, 3.6, 0, torso);
    const shoulder = new THREE.Group(); shoulder.position.set(side * 2.95, 3.1, 0); torso.add(shoulder);
    box(1.0, 2.2, 1.0, body, 0, -1.1, 0, shoulder);
    const elbow = new THREE.Group(); elbow.position.set(0, -2.2, 0); shoulder.add(elbow);
    box(1.15, 2.0, 1.25, body, 0, -1.0, 0, elbow);
    box(1.3, 1.0, 1.3, dark, 0, -2.4, 0, elbow);
    arms.push({ shoulder, elbow, side });
  }
  // right arm (side -1) gets the sword, left arm (side +1) the ion blaster
  const sword = new THREE.Group(); sword.position.set(0, -1.6, 0.75); arms[0].elbow.add(sword);
  box(0.18, 7.5, 0.55, '#d8f6ff', 0, -3.6, 0, sword).material = mat('#bff2ff', true);
  box(0.3, 0.5, 0.9, trim, 0, 0.2, 0, sword);
  sword.scale.y = 0.01; sword.visible = false;
  box(0.7, 0.7, 1.6, '#3b4656', 0, -1.4, 0.75, arms[1].elbow);
  const orb = new THREE.Mesh(sphGeo, new THREE.MeshBasicMaterial({ color: '#b48cff', transparent: true, opacity: 0.85 }));
  orb.position.set(0, -3.1, 0); orb.scale.setScalar(0.01); arms[1].elbow.add(orb);
  const blastTip = new THREE.Object3D(); blastTip.position.set(0, -3.2, 0); arms[1].elbow.add(blastTip);
  return { root, inner, hips, torso, legs, arms, sword, orb, blastTip, head };
}
function legAnim(m, phase, amt, hipY) {
  for (const L of m.legs) {
    const p = phase + (L.side > 0 ? Math.PI : 0);
    L.upper.rotation.x = -Math.sin(p) * 0.5 * amt;
    L.knee.rotation.x = Math.max(0, Math.cos(p)) * 0.8 * amt;
    L.ankle.rotation.x = -(L.upper.rotation.x + L.knee.rotation.x) * 0.7;
  }
  m.hips.position.y = hipY + Math.abs(Math.cos(phase)) * 0.2 * amt;
}

// ---------------------------------------------------------------- kaiju
// Pacific Rim style: hulking, armor-plated, bioluminescent veins, glowing mouths. Each type gets its own head.
const KTYPES = {
  crawler: { name: 'RAZORBACK', s: 2.4, hp: 120, speed: 18, reach: 19, dmg: 12, wind: 0.65, body: '#5d7c80', plate: '#33474b', glow: '#40e0ff', head: 'frill' },
  brute: { name: 'BLADEHEAD', s: 3.2, hp: 260, speed: 12, reach: 24, dmg: 20, wind: 0.8, charge: true, body: '#8a7650', plate: '#4a3f2a', glow: '#8aff5a', head: 'blade' },
  spitter: { name: 'VENOMOUTH', s: 2.8, hp: 180, speed: 13, reach: 20, dmg: 12, wind: 0.7, spit: true, keep: 70, body: '#776a92', plate: '#3e3552', glow: '#c06aff', head: 'sac' },
  boss: { name: 'LEVIATHAN', s: 4.8, hp: 900, speed: 11, reach: 36, dmg: 24, wind: 0.9, spit: true, tail: true, body: '#6e584c', plate: '#3a2c25', glow: '#ff8a3a', head: 'horns' },
};
const KAIJU_HIP = 4.3;
function buildKaiju(o) {
  const root = new THREE.Group(), inner = new THREE.Group(); inner.scale.setScalar(o.s); root.add(inner);
  const glowMat = new THREE.MeshBasicMaterial({ color: o.glow });
  const skinMat = new THREE.MeshLambertMaterial({ color: o.body, emissive: o.glow, emissiveIntensity: 0, flatShading: true });
  const plateMat = new THREE.MeshLambertMaterial({ color: o.plate, flatShading: true });
  skinMat.userData.veins = true;
  skinUsers.push(skinMat, plateMat); applyKaijuSkin(skinMat); applyKaijuSkin(plateMat);
  const sph = (sx, sy, sz, x, y, z, p, m = skinMat) => { const s = new THREE.Mesh(sphGeo, m); s.scale.set(sx, sy, sz); s.position.set(x, y, z); p.add(s); return s; };
  const cone = (sx, sy, x, y, z, rx, rz, p, m = glowMat) => { const c = new THREE.Mesh(coneGeo, m); c.scale.set(sx, sy, sx); c.position.set(x, y, z); c.rotation.set(rx, 0, rz); p.add(c); return c; };
  const hips = new THREE.Group(); hips.position.y = KAIJU_HIP; inner.add(hips);
  sph(2.0, 1.4, 1.8, 0, 0.2, -0.2, hips);
  const torso = new THREE.Group(); torso.position.set(0, 0.6, 0.3); torso.rotation.x = 0.5; hips.add(torso);
  sph(2.8, 2.3, 3.2, 0, 1.6, 0.9, torso);
  sph(2.0, 1.6, 2.2, 0, 0.6, 1.9, torso);
  for (let i = 0; i < 4; i++) {
    const pl = box(2.6 - i * 0.3, 0.6, 1.5, plateMat, 0, 3.5 - i * 0.28, 2.1 - i * 1.1, torso); pl.rotation.x = -0.3;
    cone(0.32, 1.5 - i * 0.2, 0, 4.1 - i * 0.3, 2.0 - i * 1.1, -0.6, 0, torso);
  }
  for (const side of [-1, 1]) { const sp = box(1.9, 1.1, 2.3, plateMat, side * 2.5, 2.9, 1.6, torso); sp.rotation.z = side * -0.35; cone(0.28, 1.1, side * 2.9, 3.6, 1.6, 0, side * -0.5, torso); }
  // head
  const head = new THREE.Group(); head.position.set(0, 2.5, 3.8); torso.add(head);
  let jawW = 1.6;
  if (o.head === 'blade') {
    box(1.6, 1.1, 2.4, skinMat, 0, 0, 0.8, head);
    const blade = box(0.4, 1.7, 4.6, plateMat, 0, 1.0, 0.7, head); blade.rotation.x = -0.22;
    const edge = box(0.45, 0.16, 4.3, glowMat, 0, 1.85, 0.75, head); edge.rotation.x = -0.22;
  } else if (o.head === 'frill') {
    box(1.3, 0.9, 3.0, skinMat, 0, 0, 1.0, head); jawW = 1.2;
    for (let i = -2; i <= 2; i++) { cone(0.35, 2.0, i * 0.6, 0.8, -0.4, -1.1, -i * 0.35, head, plateMat); cone(0.12, 0.5, i * 0.75, 1.7, -0.9, -1.1, -i * 0.35, head); }
  } else if (o.head === 'sac') {
    box(1.9, 1.0, 2.1, skinMat, 0, 0, 0.8, head); jawW = 1.7;
    for (const side of [-1, 1]) sph(0.75, 0.75, 0.9, side * 0.6, -1.0, 0.9, head, glowMat);
    for (let i = -1; i <= 1; i++) cone(0.3, 1.2, i * 0.7, 0.8, 0.2, -0.9, -i * 0.4, head, plateMat);
  } else {   // horns: the boss
    box(2.3, 1.5, 2.5, skinMat, 0, 0, 0.8, head); jawW = 2.1;
    for (const side of [-1, 1]) { cone(0.4, 2.6, side * 1.0, 1.2, 0.2, -0.9, side * -0.6, head, plateMat); cone(0.3, 1.8, side * 1.4, 0.6, -0.2, -0.5, side * -1.2, head, plateMat); }
    cone(0.35, 1.6, 0, 1.2, 1.3, -0.4, 0, head, plateMat);
  }
  const eyes = o.head === 'horns' || o.head === 'sac' ? [-0.65, -0.3, 0.3, 0.65] : [-0.5, 0.5];
  for (const ex of eyes) box(0.28, 0.2, 0.2, glowMat, ex, 0.25, 2.0, head);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.5, 0.1); head.add(jaw);
  box(jawW, 0.45, 2.2, skinMat, 0, -0.2, 0.9, jaw);
  box(jawW * 0.75, 0.12, 1.8, glowMat, 0, 0.08, 0.9, jaw);   // glowing mouth, shows when the jaw opens
  for (let i = 0; i < 5; i++) cone(0.09, 0.4, -jawW / 2 + 0.15 + i * (jawW - 0.3) / 4, 0.2, 1.85, 0, 0, jaw, mat('#ece6d4'));
  // long gorilla arms with armored forearms and glowing claws
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group(); shoulder.position.set(side * 2.5, 2.2, 1.9); torso.add(shoulder);
    box(1.3, 3.4, 1.3, skinMat, 0, -1.7, 0, shoulder);
    const forearm = new THREE.Group(); forearm.position.set(0, -3.4, 0); shoulder.add(forearm);
    box(1.6, 3.0, 1.6, skinMat, 0, -1.5, 0, forearm);
    box(0.5, 2.6, 1.9, plateMat, side * 0.9, -1.4, 0, forearm);
    for (let c = -1; c <= 1; c++) cone(0.25, 1.4, c * 0.45, -3.4, 0.3, Math.PI - 0.3, 0, forearm);
    shoulder.rotation.x = -0.5; forearm.rotation.x = -0.5;
    arms.push({ shoulder, forearm, side });
  }
  const legs = [];
  for (const side of [-1, 1]) {
    const upper = new THREE.Group(); upper.position.set(side * 1.7, 0, -0.4); hips.add(upper);
    box(1.8, 2.5, 2.0, skinMat, 0, -1.1, 0, upper);
    const knee = new THREE.Group(); knee.position.set(0, -2.3, 0); upper.add(knee);
    box(1.2, 1.8, 1.2, skinMat, 0, -0.8, -0.2, knee);
    const ankle = new THREE.Group(); ankle.position.set(0, -1.7, -0.2); knee.add(ankle);
    box(1.8, 0.55, 2.5, plateMat, 0, 0, 0.45, ankle);
    for (let c = -1; c <= 1; c++) cone(0.16, 0.7, c * 0.55, -0.05, 1.75, Math.PI / 2, 0, ankle);
    legs.push({ upper, knee, ankle, side });
  }
  const tail = []; let parent = hips;
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Group(); seg.position.set(0, i === 0 ? 0.3 : 0, i === 0 ? -1.7 : -1.8); parent.add(seg);
    box(1.6 - i * 0.2, 1.3 - i * 0.16, 2.0, skinMat, 0, 0, -0.9, seg);
    cone(0.25, 0.9 - i * 0.09, 0, 0.8 - i * 0.08, -0.9, -0.4, 0, seg);
    tail.push(seg); parent = seg;
  }
  return { root, inner, hips, torso, head, jaw, arms, legs, tail, glowMat, skinMat, baseGlow: new THREE.Color(o.glow) };
}
const RED = new THREE.Color('#ff2020');
function setKaijuGlow(m, color) { m.glowMat.color.copy(color); m.skinMat.emissive.copy(color); }

// ---------------------------------------------------------------- state
const P = {
  pos: new V3(), yaw: 0, hp: 300, maxHp: 300, energy: 100, vel: new V3(), kb: new V3(), r: 7, cy: 24,
  m: buildTitan(), act: null, comboStep: 0, comboT: 0, blocking: false, charging: 0, dead: false, phase: 0, lastStep: 0,
  cores: 0, kills: 0, dmgMul: 1, stun: 0,
};
scene.add(P.m.root);
let kaiju = [], shots = [], particles = [], pickups = [], cores = [];
let state = 'menu', wave = 0, waveBreak = 0, bossBeaten = false;
let camYaw = 0, camPitch = 0.36, lastDrag = -10, shake = 0, dmgFlash = 0, toastTimer = 0, hitStop = 0, clock = 0;
const input = { mx: 0, my: 0, dx: 0, dy: 0, punch: false, sword: false, blast: false, block: false, keys: {} };

// ---------------------------------------------------------------- sound
const Snd = {
  ctx: null,
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    this.ctx = new C();
    const len = this.ctx.sampleRate, b = this.ctx.createBuffer(1, len, len), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = b; this.master = this.ctx.createGain(); this.master.gain.value = 0.6; this.master.connect(this.ctx.destination);
  },
  tone(type, f0, f1, dur, vol) {
    const c = this.ctx; if (!c || vol < 0.005) return;
    const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  },
  burst(dur, vol, f0, f1, type = 'lowpass') {
    const c = this.ctx; if (!c || vol < 0.005) return;
    const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.02);
  },
  vol(p) { return clamp(1 - p.distanceTo(P.pos) / 400, 0, 1); },
  whoosh() { this.burst(0.25, 0.25, 700, 2600, 'bandpass'); },
  punch() { this.burst(0.3, 0.55, 700, 60); this.tone('sine', 130, 45, 0.3, 0.5); },
  slash() { this.burst(0.35, 0.35, 3000, 600, 'bandpass'); this.tone('sawtooth', 900, 300, 0.25, 0.12); },
  clang() { this.tone('square', 760, 640, 0.25, 0.15); this.burst(0.2, 0.3, 4000, 1500, 'highpass'); },
  zap() { this.tone('sawtooth', 2200, 220, 0.4, 0.22); this.burst(0.3, 0.2, 3000, 800, 'bandpass'); },
  charge() { this.tone('sine', 200, 900, 1.0, 0.1); },
  roar(p) { const v = this.vol(p); this.tone('sawtooth', 150, 60, 1.4, 0.32 * v); this.tone('sawtooth', 155, 58, 1.4, 0.2 * v); this.burst(1.4, 0.35 * v, 900, 150); },
  step(v = 0.3) { this.tone('sine', 60, 30, 0.22, v); this.burst(0.15, v * 0.4, 300, 60); },
  splash(v = 0.2) { this.burst(0.4, v, 2500, 500, 'bandpass'); },
  hurt() { this.tone('square', 180, 80, 0.2, 0.15); this.burst(0.3, 0.35, 900, 80); },
  pickup() { [523, 659, 784].forEach((f, i) => setTimeout(() => this.tone('triangle', f, f, 0.12, 0.2), i * 80)); },
  core() { [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => this.tone('triangle', f, f, 0.18, 0.22), i * 90)); },
  alarm() { this.tone('square', 880, 880, 0.15, 0.12); setTimeout(() => this.tone('square', 660, 660, 0.15, 0.12), 180); },
};

// ---------------------------------------------------------------- helpers
function resolveCollision(pos, r) {
  pos.x = clamp(pos.x, -HALF + 15, HALF - 15); pos.z = clamp(pos.z, -HALF + 15, HALF - 15);
  for (const c of colliders) {
    if (c.type === 'c') {
      const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), m = r + c.r;
      if (d < m && d > 0.001) { pos.x = c.x + dx / d * m; pos.z = c.z + dz / d * m; }
    } else {
      const nx = clamp(pos.x, c.minX, c.maxX), nz = clamp(pos.z, c.minZ, c.maxZ), dx = pos.x - nx, dz = pos.z - nz, d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 0.001) { pos.x = nx + dx / d * r; pos.z = nz + dz / d * r; }
        else { const o = [[pos.x - c.minX, -1, 0], [c.maxX - pos.x, 1, 0], [pos.z - c.minZ, 0, -1], [c.maxZ - pos.z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; pos.x += o[1] * (o[0] + r); pos.z += o[2] * (o[0] + r); }
      }
    }
  }
}
const center = (e) => new V3(e.pos.x, e.pos.y + e.cy, e.pos.z);
const alive = () => kaiju.filter((k) => k.alive);
function nearestKaiju(maxD) { let best = null, bd = maxD; for (const k of alive()) { if (k.state === 'rise') continue; const d = dist2D(k.pos, P.pos) - k.r; if (d < bd) { bd = d; best = k; } } return best; }
function toast(msg, secs = 3) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); toastTimer = secs; }

const fx = {
  flash: new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
  spark: new THREE.MeshBasicMaterial({ color: '#fff6c0' }),
  spray: new THREE.MeshBasicMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.6, depthWrite: false }),
  smoke: new THREE.MeshLambertMaterial({ color: '#4a4f57', transparent: true, opacity: 0.5, depthWrite: false }),
};
function particle(geo, material, pos, vel, life, size, o = {}) {
  const m = new THREE.Mesh(geo, material); m.position.copy(pos); m.scale.setScalar(size); scene.add(m);
  particles.push({ m, vel, life, grow: o.grow || 0, grav: o.grav || 0, spin: o.spin || 0 });
}
function impact(pos, size, color) {
  particle(sphGeo, fx.flash, pos, new V3(), 0.18, size, { grow: size * 10 });
  const cm = color ? new THREE.MeshBasicMaterial({ color }) : fx.spark;
  for (let i = 0; i < 10; i++) particle(geoBox, cm, pos.clone(), new V3(rnd(-20, 20), rnd(5, 25), rnd(-20, 20)), 0.6, rnd(0.4, 1.0) * size / 2, { grav: 40, spin: 10 });
  shake = Math.max(shake, clamp(size / 6, 0.2, 1));
}
function splash(pos, size) { for (let i = 0; i < 8; i++) particle(sphGeo, fx.spray, new V3(pos.x + rnd(-3, 3), WATER_Y, pos.z + rnd(-3, 3)), new V3(rnd(-6, 6), rnd(10, 20), rnd(-6, 6)), 0.8, size * rnd(0.4, 0.9), { grav: 35, grow: -size * 0.5 }); }

// ---------------------------------------------------------------- player combat
const ACTS = {
  jab: { dur: 0.36, hit: 0.45, dmg: 10, reach: 20, arc: 1.4, kb: 6, stun: 0.15, arm: 1 },
  cross: { dur: 0.38, hit: 0.45, dmg: 11, reach: 20, arc: 1.4, kb: 8, stun: 0.15, arm: 0 },
  upper: { dur: 0.6, hit: 0.5, dmg: 20, reach: 21, arc: 1.5, kb: 28, stun: 0.9, arm: 0 },
  sword: { dur: 0.72, hit: 0.5, dmg: 32, reach: 32, arc: 2.4, kb: 18, stun: 0.7, cost: 20 },
};
function faceTarget() {
  const k = nearestKaiju(D.autoFace);
  if (k) P.yaw = Math.atan2(k.pos.x - P.pos.x, k.pos.z - P.pos.z);
}
function startAct(name) {
  const A = ACTS[name];
  if (A.cost && P.energy < A.cost) { toast('Not enough power! Punch to charge it.', 1.5); return; }
  if (A.cost) P.energy -= A.cost;
  faceTarget();
  // lunge toward a kaiju that's just out of reach, so taps from a bit away still connect
  const k = nearestKaiju(D.autoFace);
  const gap = k ? dist2D(k.pos, P.pos) - k.r - (A.reach - 4) : 0;
  P.act = { name, A, t: 0, hitDone: false, lunge: clamp(gap, 0, 32) };
  if (name === 'sword') { P.m.sword.visible = true; Snd.whoosh(); } else Snd.whoosh();
}
function pressPunch() {
  if (P.dead || P.stun > 0) return;
  if (P.act && P.act.name !== 'jab' && P.act.name !== 'cross') return;
  if (P.act) { if (P.act.t / P.act.A.dur > 0.45) P.queued = true; return; }
  const seq = ['jab', 'cross', 'upper'];
  if (clock - P.comboT > 0.55) P.comboStep = 0;
  startAct(seq[P.comboStep]);
  P.comboStep = (P.comboStep + 1) % 3;
}
function pressSword() { if (P.dead || P.stun > 0 || P.act) return; startAct('sword'); }
function resolveHit(A) {
  let any = false;
  for (const k of alive()) {
    if (k.state === 'rise') continue;
    const d = dist2D(k.pos, P.pos) - k.r, a = Math.atan2(k.pos.x - P.pos.x, k.pos.z - P.pos.z);
    if (d < A.reach && Math.abs(angDiff(P.yaw, a)) < A.arc / 2) {
      const dir = new V3(Math.sin(a), 0, Math.cos(a));
      hurtKaiju(k, A.dmg * P.dmgMul, dir.multiplyScalar(A.kb), A.stun);
      const hp = center(k).lerp(center(P), 0.45);
      impact(hp, A === ACTS.sword ? 4 : 3, A === ACTS.sword ? '#bff2ff' : null);
      any = true;
    }
  }
  if (any) { hitStop = A === ACTS.upper || A === ACTS.sword ? 0.09 : 0.05; if (A === ACTS.sword) Snd.slash(); else Snd.punch(); if (!A.cost) P.energy = Math.min(100, P.energy + 6); }
}
function updateAct(dt) {
  const a = P.act; if (!a) return;
  a.t += dt;
  const p = a.t / a.A.dur;
  if (a.lunge > 0 && p < a.A.hit) { const step = a.lunge * dt / (a.A.hit * a.A.dur); P.pos.x += Math.sin(P.yaw) * step; P.pos.z += Math.cos(P.yaw) * step; }
  if (!a.hitDone && p >= a.A.hit) { a.hitDone = true; resolveHit(a.A); }
  if (p >= 1) {
    if (a.name === 'sword') P.m.sword.visible = false;
    P.act = null; P.comboT = clock;
    if (P.queued) { P.queued = false; pressPunch(); }
  }
}
function fireBlast() {
  const ch = P.charging; P.charging = 0;
  if (ch < 0.15) return;
  if (P.energy < 25) { toast('Not enough power for the ion blast!', 1.5); return; }
  P.energy -= 25;
  faceTarget();
  P.m.root.updateMatrixWorld();
  const from = P.m.blastTip.getWorldPosition(new V3());
  const k = nearestKaiju(260);
  const dir = k ? center(k).sub(from).normalize() : new V3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  const size = 1.5 + ch * 3;
  const m = new THREE.Mesh(sphGeo, new THREE.MeshBasicMaterial({ color: '#c9a8ff' })); m.scale.setScalar(size); m.position.copy(from); scene.add(m);
  const glowM = new THREE.Mesh(sphGeo, new THREE.MeshBasicMaterial({ color: '#7a4dff', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false })); glowM.scale.setScalar(2); m.add(glowM);
  shots.push({ m, pos: from.clone(), dir, speed: 130, life: 3, mine: true, dmg: (16 + ch * 40) * P.dmgMul, size, target: k });
  Snd.zap(); shake = Math.max(shake, 0.3);
}

function hurtPlayer(dmg, fromPos, kbStr) {
  if (P.dead) return;
  const a = Math.atan2(fromPos.x - P.pos.x, fromPos.z - P.pos.z);
  const blocked = P.blocking && Math.abs(angDiff(P.yaw, a)) < 1.3;
  const dir = new V3(-Math.sin(a), 0, -Math.cos(a));
  if (blocked) {
    dmg *= 0.15; P.kb.addScaledVector(dir, kbStr * 0.3); P.energy = Math.min(100, P.energy + 8);
    Snd.clang(); impact(center(P).addScaledVector(dir, -8), 2.5, '#bfe8ff');
  } else {
    P.kb.addScaledVector(dir, kbStr); Snd.hurt(); dmgFlash = Math.min(1, dmgFlash + 0.6); shake = Math.max(shake, 0.8);
    if (kbStr > 15) P.stun = 0.35;
  }
  P.hp -= dmg * D.kDmg;
  if (P.hp <= P.maxHp * 0.25 && P.hp + dmg * D.kDmg > P.maxHp * 0.25) toast('HULL CRITICAL! Find a green repair beam!', 3);
  if (P.hp <= 0) {
    P.hp = 0; P.dead = true; P.act = null;
    impact(center(P), 8, '#5a6f86'); toast('TITAN DOWN!', 2);
    setTimeout(() => { if (state === 'play') { state = 'dead'; $('deadMenu').classList.remove('hidden'); } }, 2200);
  }
}

// ---------------------------------------------------------------- kaiju logic
function spawnKaiju(type, x, z) {
  const T = KTYPES[type], m = buildKaiju(T);
  const k = {
    type, T, m, pos: new V3(x, -20 * T.s, z), yaw: Math.atan2(P.pos.x - x, P.pos.z - z), hp: T.hp * D.kHp, maxHp: T.hp * D.kHp,
    r: 3.2 * T.s, cy: 5 * T.s, alive: true, state: 'rise', t: 0, atk: null, cool: rnd(1, 2), stun: 0, kb: new V3(), phase: 0, lastStep: 0, dying: 0,
  };
  scene.add(m.root); kaiju.push(k);
  Snd.roar(k.pos);
  return k;
}
function hurtKaiju(k, dmg, kb, stun) {
  if (!k.alive) return;
  k.hp -= dmg; k.kb.add(kb);
  if (stun > 0.3 && k.atk) k.atk = null;   // big hits interrupt attacks
  k.stun = Math.max(k.stun, stun);
  if (k.hp <= 0) {
    k.alive = false; k.dying = 3; P.kills++;
    impact(center(k), 3 * k.T.s, k.T.glow);
    Snd.roar(k.pos);
    if (k.type === 'boss') { bossBeaten = true; toast('LEVIATHAN DEFEATED! The city is safe!', 5); }
  }
}
function kaijuAttack(k) {
  const T = k.T, d = dist2D(k.pos, P.pos) - k.r - P.r;
  let kind = 'swipe';
  if (T.tail && d < T.reach * 1.1 && Math.random() < 0.35) kind = 'tail';
  else if (T.spit && d > T.reach && d < 160 && Math.random() < 0.7) kind = 'spit';
  else if (T.charge && d > 30 && d < 110 && Math.random() < 0.6) kind = 'charge';
  else if (d > T.reach) return false;
  const wind = T.wind * D.windMul * (kind === 'tail' ? 1.3 : 1);
  k.atk = { kind, t: 0, wind, dur: kind === 'charge' ? 1.1 : 0.45, hit: false };
  return true;
}
function updateKaiju(k, dt) {
  const T = k.T, m = k.m;
  if (!k.alive) {
    k.dying -= dt; k.pos.y -= 5 * dt; m.root.rotation.z += 0.25 * dt;
    setKaijuGlow(m, m.baseGlow.clone().multiplyScalar(Math.random() < 0.5 ? 0.2 : 1));
    if (Math.random() < 0.3) particle(sphGeo, new THREE.MeshBasicMaterial({ color: T.glow, transparent: true, opacity: 0.7 }), center(k).add(new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(k.r)), new V3(0, rnd(4, 10), 0), 1, rnd(0.5, 1.2) * T.s);
    m.root.position.copy(k.pos);
    if (k.dying <= 0) { scene.remove(m.root); kaiju.splice(kaiju.indexOf(k), 1); }
    return;
  }
  const g = groundAt(k.pos.x, k.pos.z);
  const toP = new V3(P.pos.x - k.pos.x, 0, P.pos.z - k.pos.z), dist = toP.length(), want = Math.atan2(toP.x, toP.z);
  k.t += dt;
  if (k.state === 'rise') {
    k.pos.y = Math.min(g, k.pos.y + 7 * dt * T.s);
    m.jaw.rotation.x = 0.5;
    if (Math.random() < 0.4) splash(k.pos, 3 * T.s);
    if (k.pos.y >= g) { k.state = 'hunt'; m.jaw.rotation.x = 0; }
    m.root.position.copy(k.pos); m.root.rotation.y = k.yaw;
    return;
  }
  let speed = 0;
  // knockback
  k.pos.addScaledVector(k.kb, dt); k.kb.multiplyScalar(Math.pow(0.02, dt));
  if (k.stun > 0) { k.stun -= dt; m.torso.rotation.x = 0.1; }
  else if (k.atk) {
    const a = k.atk; a.t += dt;
    const w = clamp(a.t / a.wind, 0, 1);
    const glowing = a.t < a.wind;
    setKaijuGlow(m, m.baseGlow.clone().lerp(RED, glowing ? 0.5 + 0.5 * Math.sin(a.t * 30) : 0));
    if (a.kind === 'swipe') {
      if (glowing) { k.yaw += clamp(angDiff(k.yaw, want), -3 * dt, 3 * dt); for (const ar of m.arms) { ar.shoulder.rotation.x = -0.4 - 2.0 * w; } m.jaw.rotation.x = 0.4 * w; }
      else { const s = clamp((a.t - a.wind) / a.dur, 0, 1); for (const ar of m.arms) ar.shoulder.rotation.x = lerp(-2.4, 0.3, smooth(s * 2)); if (!a.hit && s > 0.3) { a.hit = true; const ang = Math.abs(angDiff(k.yaw, want)); if (dist - k.r - P.r < T.reach && ang < 1.3) hurtPlayer(T.dmg, k.pos, 14); } }
    } else if (a.kind === 'tail') {
      if (glowing) { m.torso.rotation.x = 0.35 - 0.2 * w; }
      else { const s = clamp((a.t - a.wind) / a.dur, 0, 1); m.root.rotation.y = k.yaw + s * Math.PI * 2; if (!a.hit && s > 0.4) { a.hit = true; if (dist - k.r - P.r < T.reach * 1.25) hurtPlayer(T.dmg * 1.2, k.pos, 26); } }
    } else if (a.kind === 'spit') {
      if (glowing) { k.yaw += clamp(angDiff(k.yaw, want), -3 * dt, 3 * dt); m.jaw.rotation.x = 0.7 * w; m.head.rotation.x = -0.4 * w; }
      else if (!a.hit) {
        a.hit = true; m.root.updateMatrixWorld();
        const from = m.jaw.getWorldPosition(new V3());
        const dir = center(P).sub(from).normalize();
        const s = new THREE.Mesh(sphGeo, new THREE.MeshBasicMaterial({ color: T.glow })); s.scale.setScalar(1.4 * T.s / 2); s.position.copy(from); scene.add(s);
        shots.push({ m: s, pos: from, dir, speed: 70, life: 4, mine: false, dmg: T.dmg * 0.8, size: 1.4 * T.s / 2, owner: k });
        Snd.burst(0.5, 0.3 * Snd.vol(k.pos), 1500, 300, 'bandpass');
      }
    } else if (a.kind === 'charge') {
      if (glowing) { k.yaw += clamp(angDiff(k.yaw, want), -4 * dt, 4 * dt); m.torso.rotation.x = 0.35 + 0.3 * w; }
      else {
        speed = T.speed * 3.2; m.torso.rotation.x = 0.7;
        k.pos.x += Math.sin(k.yaw) * speed * dt; k.pos.z += Math.cos(k.yaw) * speed * dt;
        if (!a.hit && dist < k.r + P.r + 4) { a.hit = true; hurtPlayer(T.dmg * 1.3, k.pos, 30); a.t = a.wind + a.dur; }
      }
    }
    if (a.t > a.wind + a.dur) {
      k.atk = null; k.cool = rnd(1.2, 2.4) * (D === DIFFS.easy ? 1.3 : 1);
      setKaijuGlow(m, m.baseGlow); m.jaw.rotation.x = 0; m.head.rotation.x = 0; m.torso.rotation.x = 0.5; m.root.rotation.y = k.yaw;
      for (const ar of m.arms) ar.shoulder.rotation.x = -0.4;
    }
  } else {
    k.cool -= dt;
    m.torso.rotation.x = 0.5;
    k.yaw += clamp(angDiff(k.yaw, want), -2.2 * dt, 2.2 * dt);
    const keep = T.keep || 0;
    const gap = dist - k.r - P.r;
    if (!P.dead) {
      if (k.cool <= 0 && kaijuAttack(k)) { /* attack started */ }
      else if (gap > T.reach * 0.8 && gap > keep) speed = T.speed;
      else if (keep && gap < keep * 0.6) speed = -T.speed * 0.6;
    }
    k.pos.x += Math.sin(k.yaw) * speed * dt; k.pos.z += Math.cos(k.yaw) * speed * dt;
    for (const ar of m.arms) ar.shoulder.rotation.x = -0.4 + Math.sin(k.phase + (ar.side > 0 ? Math.PI : 0)) * 0.3;
  }
  if (inWater(k.pos.x, k.pos.z)) speed *= 0.8;
  resolveCollision(k.pos, k.r * 0.8);
  k.pos.y = groundAt(k.pos.x, k.pos.z);
  k.phase += Math.abs(speed) * dt * 0.35 / T.s;
  legAnim(m, k.phase, clamp(Math.abs(speed) / 6, 0, 1), KAIJU_HIP);
  m.tail.forEach((s, i) => { s.rotation.y = Math.sin(clock * 2.2 - i * 0.7) * 0.22; s.rotation.x = -0.09; });
  const st = Math.sign(Math.sin(k.phase * 2));
  if (st !== k.lastStep && Math.abs(speed) > 2) { k.lastStep = st; const v = Snd.vol(k.pos); Snd.step(0.25 * v); if (inWater(k.pos.x, k.pos.z)) splash(k.pos, 2 * T.s); shake = Math.max(shake, 0.25 * v * T.s / 3); }
  if (!k.atk || k.atk.kind !== 'tail') m.root.rotation.y = k.yaw;
  m.root.position.copy(k.pos);
}

// ---------------------------------------------------------------- shots
function updateShots(dt) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]; s.life -= dt;
    if (s.mine && s.target && s.target.alive) s.dir.lerp(center(s.target).sub(s.pos).normalize(), clamp(2.5 * dt, 0, 1)).normalize();
    s.pos.addScaledVector(s.dir, s.speed * dt); s.m.position.copy(s.pos);
    if (Math.random() < 0.6) particle(sphGeo, fx.flash, s.pos.clone(), new V3(), 0.15, s.size * 0.6, { grow: -s.size * 3 });
    let boom = s.life <= 0 || s.pos.y < groundAt(s.pos.x, s.pos.z) - 2;
    if (s.mine) {
      for (const k of alive()) { if (k.state !== 'rise' && center(k).distanceTo(s.pos) < k.r * 1.3 + s.size) { hurtKaiju(k, s.dmg, s.dir.clone().setY(0).multiplyScalar(14 + s.size * 4), 0.5); boom = true; break; } }
    } else if (!P.dead && center(P).distanceTo(s.pos) < P.r * 1.4 + s.size) {
      hurtPlayer(s.dmg, s.owner ? s.owner.pos : s.pos, 10); boom = true;
    }
    if (boom) { impact(s.pos, s.mine ? 2 + s.size : 2, s.mine ? '#c9a8ff' : null); scene.remove(s.m); shots.splice(i, 1); }
  }
}

// ---------------------------------------------------------------- pickups and power cores
const PICK = { repair: { color: '#5be08a', label: '+80 HULL REPAIR' }, power: { color: '#5aa8ff', label: 'POWER FULL' } };
const PICK_SPOTS = [['repair', 0, -120], ['repair', -150, -40], ['repair', 160, -60], ['power', -60, -100], ['power', 60, -230], ['repair', -190, 110], ['repair', 200, 70], ['power', 0, 60], ['repair', -230, -250], ['power', 230, -250]];
const CORE_SPOTS = [[-200, 130], [215, 80], [150, 262], [-238, -275], [238, -110], [-20, -282]];
const octGeo = new THREE.OctahedronGeometry(2.4, 0), beamGeo = new THREE.CylinderGeometry(0.9, 0.9, 90, 6, 1, true);
function makeBeacon(color, x, z, big) {
  const p = new V3(x, 0, z); resolveCollision(p, 4); p.y = Math.max(groundAt(p.x, p.z), WATER_Y) + 4;
  const g = new THREE.Group(); g.position.copy(p);
  const gem = new THREE.Mesh(big ? new THREE.IcosahedronGeometry(3.2, 0) : octGeo, mat(color, true)); g.add(gem);
  const bc = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: big ? 0.3 : 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
  bc.position.y = 45; g.add(bc); scene.add(g);
  return { pos: p, g };
}
for (const [type, x, z] of PICK_SPOTS) pickups.push({ type, ...makeBeacon(PICK[type].color, x, z, false), cool: 0 });
for (const [x, z] of CORE_SPOTS) cores.push({ ...makeBeacon('#ffd54a', x, z, true), taken: false });
function updatePickups(dt) {
  for (const k of pickups) {
    if (k.cool > 0) { k.cool -= dt; if (k.cool <= 0) k.g.visible = true; continue; }
    k.g.children[0].rotation.y = clock * 1.5;
    if (!P.dead && dist2D(P.pos, k.pos) < 12) {
      if (k.type === 'repair') { if (P.hp >= P.maxHp) continue; P.hp = Math.min(P.maxHp, P.hp + 80); } else { if (P.energy >= 99) continue; P.energy = 100; }
      toast(PICK[k.type].label, 1.6); Snd.pickup(); k.cool = 40; k.g.visible = false;
    }
  }
  for (const c of cores) {
    if (c.taken) continue;
    c.g.children[0].rotation.y = clock; c.g.children[0].rotation.x = clock * 0.6;
    if (!P.dead && dist2D(P.pos, c.pos) < 12) {
      c.taken = true; c.g.visible = false; P.cores++; P.dmgMul = 1 + P.cores * 0.15;
      toast(`POWER CORE ${P.cores}/6! Your Titan hits harder.`, 3); Snd.core();
    }
  }
}

// ---------------------------------------------------------------- waves
const WAVES = [['crawler'], ['crawler', 'crawler'], ['brute', 'crawler'], ['spitter', 'brute'], ['boss']];
function spawnWave() {
  const list = wave < WAVES.length ? WAVES[wave] : (() => { const pool = ['crawler', 'brute', 'spitter']; const n = Math.min(4, 2 + Math.floor((wave - WAVES.length) / 2)); const l = []; for (let i = 0; i < n; i++) l.push(pool[Math.floor(Math.random() * 3)]); if ((wave - WAVES.length) % 4 === 3) l.push('boss'); return l; })();
  list.forEach((t, i) => spawnKaiju(t, RIFT.x + (i - (list.length - 1) / 2) * 30, RIFT.z + rnd(-10, 10)));
  wave++;
  if (list.includes('boss')) { toast('THE LEVIATHAN IS RISING!', 4); Snd.alarm(); }
  else toast(`WAVE ${wave}: ${list.length === 1 ? 'A kaiju is' : list.length + ' kaiju are'} coming out of the Rift!`, 3.5);
}
function updateWaves(dt) {
  if (kaiju.length > 0) return;
  if (waveBreak <= 0) { waveBreak = wave === 0 ? 6 : 9; if (wave > 0) toast(bossBeaten && wave === WAVES.length ? 'Endless waves now. Hunt for power cores between fights!' : 'Wave cleared! Grab repairs before the next one.', 3.5); }
  waveBreak -= dt;
  if (waveBreak <= 0) spawnWave();
}

// ---------------------------------------------------------------- player update
function updatePlayer(dt) {
  if (P.dead) return;
  const k = input.keys;
  let mx = input.mx, my = input.my;
  if (k.KeyW || k.ArrowUp) my = -1; if (k.KeyS || k.ArrowDown) my = 1;
  if (k.KeyA || k.ArrowLeft) mx = -1; if (k.KeyD || k.ArrowRight) mx = 1;
  const mag = Math.min(1, Math.hypot(mx, my));
  P.blocking = (input.block || k.KeyB) && !P.act;
  // charge ion blast
  if ((input.blast || k.KeyE) && !P.act && P.stun <= 0) { if (P.charging === 0) Snd.charge(); P.charging = Math.min(1, P.charging + dt / 1.1); }
  else if (P.charging > 0) fireBlast();
  P.m.orb.scale.setScalar(0.01 + P.charging * 1.3);
  let speed = 0;
  if (P.stun > 0) P.stun -= dt;
  else if (mag > 0.15 && (!P.act || P.act.t / P.act.A.dur > 0.8)) {
    const fx_ = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
    const dx = fx_ * -my + rx * mx, dz = fz * -my + rz * mx;
    const want = Math.atan2(dx, dz);
    P.yaw += clamp(angDiff(P.yaw, want), -5 * dt, 5 * dt);
    speed = 18 * mag * (P.blocking ? 0.35 : 1) * (P.charging > 0 ? 0.5 : 1) * (inWater(P.pos.x, P.pos.z) ? 0.8 : 1);
    P.pos.x += Math.sin(P.yaw) * speed * dt; P.pos.z += Math.cos(P.yaw) * speed * dt;
  }
  P.pos.addScaledVector(P.kb, dt); P.kb.multiplyScalar(Math.pow(0.03, dt));
  resolveCollision(P.pos, P.r);
  for (const q of alive()) { if (q.state === 'rise') continue; const dx = P.pos.x - q.pos.x, dz = P.pos.z - q.pos.z, d = Math.hypot(dx, dz), m = P.r + q.r * 0.9; if (d < m && d > 0.01) { P.pos.x = q.pos.x + dx / d * m; P.pos.z = q.pos.z + dz / d * m; } }
  P.pos.y = groundAt(P.pos.x, P.pos.z);
  P.energy = Math.min(100, P.energy + 3 * dt);
  P.phase += speed * dt * 0.16;
  legAnim(P.m, P.phase, clamp(speed / 6, 0, 1), 4.85);
  const st = Math.sign(Math.sin(P.phase * 2));
  if (st !== P.lastStep && speed > 2) { P.lastStep = st; Snd.step(0.35); shake = Math.max(shake, 0.15); if (inWater(P.pos.x, P.pos.z)) { splash(P.pos, 3); Snd.splash(); } }
  updateAct(dt);
  poseArms(dt, speed);
  P.m.root.position.copy(P.pos); P.m.root.rotation.y = P.yaw;
}
function poseArms(dt, speed) {
  const [R, L] = P.m.arms;   // R = side -1 (sword arm), L = side +1 (blaster arm)
  const tgt = { R: [-0.15, 0, -0.3], L: [-0.15, 0, -0.3], twist: 0 };   // shoulder x, shoulder z, elbow x
  const sw = Math.sin(P.phase) * 0.35 * clamp(speed / 6, 0, 1);
  tgt.R[0] += sw; tgt.L[0] -= sw;
  const a = P.act;
  if (a) {
    const p = a.t / a.A.dur, hit = a.A.hit;
    const strike = smooth((p - hit * 0.6) / (hit * 0.6));
    if (a.name === 'jab' || a.name === 'cross') {
      const arm = a.name === 'jab' ? 'L' : 'R';
      tgt[arm] = p < hit * 0.6 ? [-0.6, 0, -1.7] : [lerp(-0.6, -1.6, strike), 0, lerp(-1.7, -0.05, strike)];
      tgt.twist = (a.name === 'jab' ? -0.25 : 0.3) * (p < hit ? 1 : 1 - p);
    } else if (a.name === 'upper') {
      tgt.R = p < hit * 0.6 ? [-0.2, 0, -2.0] : [lerp(-0.2, -2.7, strike), 0, lerp(-2.0, -0.5, strike)];
      tgt.twist = 0.35 * (1 - p);
    } else if (a.name === 'sword') {
      tgt.R = p < hit * 0.7 ? [-3.0, 0.3, -0.2] : [lerp(-3.0, -0.7, smooth((p - hit * 0.7) / 0.25)), 0.3, -0.1];
      P.m.sword.scale.y = clamp(p * 4, 0.01, 1);
    }
  }
  if (P.charging > 0) tgt.L = [-1.55, 0, 0];
  if (P.blocking) { tgt.R = [-1.35, 0.4, -1.5]; tgt.L = [-1.35, -0.4, -1.5]; }
  const k = clamp(dt * 20, 0, 1);
  R.shoulder.rotation.x = lerp(R.shoulder.rotation.x, tgt.R[0], k); R.shoulder.rotation.z = lerp(R.shoulder.rotation.z, tgt.R[1], k); R.elbow.rotation.x = lerp(R.elbow.rotation.x, tgt.R[2], k);
  L.shoulder.rotation.x = lerp(L.shoulder.rotation.x, tgt.L[0], k); L.shoulder.rotation.z = lerp(L.shoulder.rotation.z, tgt.L[1], k); L.elbow.rotation.x = lerp(L.elbow.rotation.x, tgt.L[2], k);
  P.m.torso.rotation.y = lerp(P.m.torso.rotation.y, tgt.twist, k);
}

// ---------------------------------------------------------------- camera
let menuT = 0;
function updateCamera(dt) {
  if (state === 'menu') {
    menuT += dt * 0.1;
    const c = P.pos;
    camera.position.set(c.x + Math.sin(menuT) * 70, c.y + 26, c.z + Math.cos(menuT) * 70);
    camera.lookAt(c.x, c.y + 22, c.z);
    return;
  }
  camYaw -= input.dx * 0.005; camPitch = clamp(camPitch + input.dy * 0.003, 0.05, 0.9);
  if (input.dx || input.dy) lastDrag = clock;
  input.dx = 0; input.dy = 0;
  // when a kaiju is close and he isn't steering the camera, swing it to keep both in view
  const k = nearestKaiju(140);
  if (k && clock - lastDrag > 1.5 && !P.dead) {
    const mid = Math.atan2(k.pos.x - P.pos.x, k.pos.z - P.pos.z);
    camYaw += angDiff(camYaw, mid + 0.42) * clamp(dt * 1.6, 0, 1);   // angled so the robot sits left and the kaiju right
  } else if (clock - lastDrag > 3 && Math.hypot(input.mx, input.my) > 0.2 && !P.dead) {
    camYaw += angDiff(camYaw, P.yaw) * clamp(dt * 0.6, 0, 1);
  }
  // over-the-right-shoulder camera so the robot never hides the monster
  const dist = 92, f = new V3(Math.sin(camYaw), 0, Math.cos(camYaw)), right = new V3(-Math.cos(camYaw), 0, Math.sin(camYaw));
  const look = P.pos.clone().add(new V3(0, 20, 0)).addScaledVector(right, 22).addScaledVector(f, 18);
  const pos = look.clone().addScaledVector(f, -dist * Math.cos(camPitch)); pos.y += dist * Math.sin(camPitch);
  pos.y = Math.max(pos.y, groundAt(pos.x, pos.z) + 6, WATER_Y + 4);
  camera.position.copy(pos);
  if (shake > 0) { camera.position.add(new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(shake * 1.2)); shake = Math.max(0, shake - dt * 2.5); }
  camera.lookAt(look);
}

// ---------------------------------------------------------------- HUD
const radarCtx = $('radar').getContext('2d');
const _v = new V3();
function project(p) { _v.copy(p).project(camera); return { x: (_v.x + 1) / 2 * innerWidth, y: (1 - _v.y) / 2 * innerHeight, behind: _v.z > 1 }; }
function objectiveTarget() {
  const k = nearestKaiju(1e9) || alive()[0];
  if (k) return k.pos;
  const c = cores.filter((x) => !x.taken).sort((a, b) => dist2D(a.pos, P.pos) - dist2D(b.pos, P.pos))[0];
  return c ? c.pos : null;
}
function drawRadar() {
  const c = radarCtx, R = 70, range = 260, a = camYaw;
  c.clearRect(0, 0, 150, 150);
  c.fillStyle = 'rgba(6,14,26,.65)'; c.strokeStyle = 'rgba(120,220,255,.55)'; c.lineWidth = 1.5;
  c.beginPath(); c.arc(75, 75, R, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.arc(75, 75, R / 2, 0, 7); c.stroke();
  const fx_ = Math.sin(a), fz = Math.cos(a), rx = -Math.cos(a), rz = Math.sin(a);
  const dot = (x, z, col, size) => {
    const dx = x - P.pos.x, dz = z - P.pos.z;
    let sx = (dx * rx + dz * rz) / range * R, sy = -(dx * fx_ + dz * fz) / range * R;
    const L = Math.hypot(sx, sy); if (L > R - 3) { sx *= (R - 3) / L; sy *= (R - 3) / L; }
    c.fillStyle = col; c.beginPath(); c.arc(75 + sx, 75 + sy, size, 0, 7); c.fill();
  };
  for (const k of pickups) if (k.g.visible) dot(k.pos.x, k.pos.z, PICK[k.type].color, 2);
  for (const k of cores) if (!k.taken) dot(k.pos.x, k.pos.z, '#ffd54a', 3);
  dot(RIFT.x, RIFT.z, '#5ff0ff', 3);
  for (const k of alive()) dot(k.pos.x, k.pos.z, '#ff4b3a', k.type === 'boss' ? 6 : 4);
  c.save(); c.translate(75, 75); c.rotate(-angDiff(camYaw, P.yaw));
  c.fillStyle = '#7fd8ff'; c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 5); c.lineTo(-5, 5); c.fill(); c.restore();
}
const mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = 320;
(function renderMapBase() {
  const c = mapBase.getContext('2d'), img = c.createImageData(320, 320);
  for (let py = 0; py < 320; py++) for (let px = 0; px < 320; px++) {
    const x = HALF - (px + 0.5) / 320 * WORLD, z = HALF - (py + 0.5) / 320 * WORLD, h = groundAt(x, z);
    const shade = clamp(1 + (groundAt(x + 3, z + 3) - h) * 0.1, 0.6, 1.3);
    let r, g, b;
    if (h < WATER_Y - 0.3) { r = 30; g = 70; b = 100; } else if (h > 40) { r = 150; g = 150; b = 155; } else { r = 70 + h; g = 90 + h; b = 70; }
    const i = (py * 320 + px) * 4; img.data[i] = r * shade; img.data[i + 1] = g * shade; img.data[i + 2] = b * shade; img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const s = 320 / WORLD; c.fillStyle = '#55606c';
  for (const b of buildings) c.fillRect((HALF - b.x - b.w / 2) * s, (HALF - b.z - b.d / 2) * s, b.w * s, b.d * s);
})();
function drawMap() {
  const cv = $('mapCanvas'), c = cv.getContext('2d'), S = cv.width, k = S / WORLD, mx = (x) => (HALF - x) * k, my = (z) => (HALF - z) * k;
  c.drawImage(mapBase, 0, 0, S, S);
  c.font = 'bold 15px Segoe UI, Roboto, sans-serif'; c.textAlign = 'center';
  const label = (t, x, z) => { c.fillStyle = 'rgba(0,0,0,.6)'; c.fillText(t, mx(x) + 1, my(z) + 1); c.fillStyle = '#fff'; c.fillText(t, mx(x), my(z)); };
  label('THE RIFT', RIFT.x, RIFT.z - 40); label('CITY', 0, -200); label('HARBOR', 0, -70);
  c.strokeStyle = '#5ff0ff'; c.lineWidth = 3; c.beginPath(); c.arc(mx(RIFT.x), my(RIFT.z), 26 * k, 0, 7); c.stroke();
  for (const p of pickups) if (p.g.visible) { c.fillStyle = PICK[p.type].color; c.beginPath(); c.arc(mx(p.pos.x), my(p.pos.z), 5, 0, 7); c.fill(); }
  for (const p of cores) if (!p.taken) { c.fillStyle = '#ffd54a'; c.beginPath(); c.arc(mx(p.pos.x), my(p.pos.z), 8, 0, 7); c.fill(); }
  for (const q of alive()) { c.fillStyle = '#ff4b3a'; c.beginPath(); c.arc(mx(q.pos.x), my(q.pos.z), q.type === 'boss' ? 11 : 7, 0, 7); c.fill(); }
  c.save(); c.translate(mx(P.pos.x), my(P.pos.z)); c.rotate(Math.PI - P.yaw);
  c.fillStyle = '#7fd8ff'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 13); c.lineTo(9, -9); c.lineTo(-9, -9); c.closePath(); c.fill(); c.stroke(); c.restore();
}
function updateHUD(dt) {
  $('hpFill').style.width = (P.hp / P.maxHp * 100) + '%';
  $('hpFill').style.background = P.hp / P.maxHp < 0.3 ? '#ff5a45' : '#5be08a';
  $('enFill').style.width = P.energy + '%';
  $('cores').textContent = P.cores + '/6'; $('kills').textContent = P.kills;
  $('btnSword').classList.toggle('off', P.energy < ACTS.sword.cost);
  $('btnBlast').classList.toggle('off', P.energy < 25);
  $('chargeRing').style.height = (P.charging * 100) + '%';
  dmgFlash = Math.max(0, dmgFlash - dt * 1.5); $('vignette').style.opacity = Math.max(dmgFlash, P.hp / P.maxHp < 0.25 ? 0.35 : 0);
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').classList.remove('show'); }
  const winding = alive().some((k) => k.atk && k.atk.t < k.atk.wind && dist2D(k.pos, P.pos) < k.T.reach * 1.6 + k.r + P.r && k.atk.kind !== 'spit');
  $('warn').classList.toggle('hidden', !winding || P.dead);
  const boss = alive().find((k) => k.type === 'boss' && k.state !== 'rise');
  $('bossBar').classList.toggle('hidden', !boss);
  if (boss) $('bossFill').style.width = (boss.hp / boss.maxHp * 100) + '%';
  const near = nearestKaiju(120);
  $('targetInfo').classList.toggle('hidden', !near || !!boss);
  if (near && !boss) { $('tName').textContent = near.T.name; $('tFill').style.width = clamp(near.hp / near.maxHp * 100, 0, 100) + '%'; }
  const live = alive().length;
  $('objText').textContent = live ? `Wave ${wave}: stop the kaiju (${live} left)` : (wave === 0 ? 'Get ready: something is stirring in the Rift' : 'Next wave coming. Explore for power cores!');
  const mk = objectiveTarget(), mEl = $('marker');
  if (mk && !P.dead) {
    const p = project(new V3(mk.x, Math.max(mk.y, WATER_Y) + 30, mk.z));
    let x = p.x, y = p.y; if (p.behind) { x = innerWidth - x; y = innerHeight - 60; }
    x = clamp(x, 40, innerWidth - 40); y = clamp(y, 100, innerHeight - 60);
    mEl.style.display = 'block'; mEl.style.left = x + 'px'; mEl.style.top = y + 'px';
    mEl.querySelector('.dia').style.borderColor = live ? '#ff5a45' : '#ffd54a';
    const d = Math.round(dist2D(P.pos, mk)); $('markerDist').textContent = d + 'm'; $('objDist').textContent = '';
  } else mEl.style.display = 'none';
  drawRadar();
}

// ---------------------------------------------------------------- loop
function update(dt) {
  clock += dt;
  updatePlayer(dt);
  for (const k of kaiju.slice()) updateKaiju(k, dt);
  updateShots(dt);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]; p.life -= dt; p.vel.y -= p.grav * dt; p.m.position.addScaledVector(p.vel, dt);
    p.m.rotation.x += p.spin * dt; p.m.rotation.y += p.spin * dt;
    if (p.grow) p.m.scale.setScalar(Math.max(0.01, p.m.scale.x + p.grow * dt));
    if (p.life <= 0) { scene.remove(p.m); particles.splice(i, 1); }
  }
  updatePickups(dt);
  updateWaves(dt);
}
let last = performance.now();
function frame(nowMs) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs;
  if (hitStop > 0) { hitStop -= dt; dt *= 0.08; }
  if (state === 'play') update(dt);
  else if (state === 'menu') { clock += dt; legAnim(P.m, clock * 1.5, 0.1, 4.85); }
  updateRain(dt);
  updateCamera(dt);
  renderer.render(scene, camera);
  if (state === 'play' || state === 'pause' || state === 'map') updateHUD(state === 'play' ? dt : 0);
  if (state === 'map') drawMap();
}

// ---------------------------------------------------------------- input
const touchEl = $('touch'), stick = { id: null, cx: 0, cy: 0 };
let aimId = null, aimLast = { x: 0, y: 0 };
touchEl.addEventListener('pointerdown', (e) => {
  e.preventDefault(); if (state !== 'play') return;
  if (e.clientX < innerWidth * 0.42 && stick.id === null) {
    stick.id = e.pointerId; stick.cx = e.clientX; stick.cy = e.clientY;
    const b = $('stickBase'); b.style.display = 'block'; b.style.left = e.clientX + 'px'; b.style.top = e.clientY + 'px'; $('stickHint').style.display = 'none';
  } else if (aimId === null) { aimId = e.pointerId; aimLast = { x: e.clientX, y: e.clientY }; $('aimHint').style.display = 'none'; }
  try { touchEl.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
});
touchEl.addEventListener('pointermove', (e) => {
  if (e.pointerId === stick.id) {
    const dx = e.clientX - stick.cx, dy = e.clientY - stick.cy, L = Math.hypot(dx, dy), m = Math.min(L, 60);
    const nx = L > 0 ? dx / L * m : 0, ny = L > 0 ? dy / L * m : 0;
    input.mx = nx / 60; input.my = ny / 60; $('stickKnob').style.transform = `translate(${nx}px,${ny}px)`;
  } else if (e.pointerId === aimId) { input.dx += e.clientX - aimLast.x; input.dy += e.clientY - aimLast.y; aimLast = { x: e.clientX, y: e.clientY }; }
});
function endPointer(e) {
  if (e.pointerId === stick.id) { stick.id = null; input.mx = 0; input.my = 0; $('stickBase').style.display = 'none'; $('stickKnob').style.transform = ''; }
  if (e.pointerId === aimId) aimId = null;
}
touchEl.addEventListener('pointerup', endPointer); touchEl.addEventListener('pointercancel', endPointer);
function holdButton(el, onDown, onUp) {
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } onDown(); });
  const up = () => { if (!el.classList.contains('down')) return; el.classList.remove('down'); onUp(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
holdButton($('btnPunch'), () => { if (state === 'play') pressPunch(); }, () => {});
holdButton($('btnSword'), () => { if (state === 'play') pressSword(); }, () => {});
holdButton($('btnBlast'), () => { input.blast = true; }, () => { input.blast = false; });
holdButton($('btnBlock'), () => { input.block = true; }, () => { input.block = false; });
function tap(el, fn) { el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); }); }
tap($('btnMap'), () => openMap()); tap($('btnPause'), () => pause()); tap($('mapOverlay'), () => closeMap());
function openMap() { if (state !== 'play') return; state = 'map'; clearInputs(); $('mapOverlay').classList.remove('hidden'); }
function closeMap() { if (state !== 'map') return; state = 'play'; $('mapOverlay').classList.add('hidden'); }
function pause() { if (state !== 'play') return; state = 'pause'; clearInputs(); $('pauseMenu').classList.remove('hidden'); }
function clearInputs() {
  input.blast = input.block = false; input.mx = input.my = 0; stick.id = null; aimId = null; P.charging = 0;
  $('stickBase').style.display = 'none'; document.querySelectorAll('.act').forEach((b) => b.classList.remove('down'));
}
addEventListener('keydown', (e) => {
  if (e.repeat) { input.keys[e.code] = true; return; }
  input.keys[e.code] = true;
  if (state === 'play') { if (e.code === 'KeyJ' || e.code === 'Space') pressPunch(); if (e.code === 'KeyK') pressSword(); }
  if (e.code === 'KeyM') state === 'map' ? closeMap() : openMap();
  if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'play') pause(); else if (state === 'pause') resume(); }
  if (e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => { input.keys[e.code] = false; });
addEventListener('blur', () => { input.keys = {}; if (state === 'play') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });
addEventListener('contextmenu', (e) => e.preventDefault());

// ---------------------------------------------------------------- menus and flow
document.querySelectorAll('.diff button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.diff button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); diffName = b.dataset.d;
}));
function goFullscreen() {
  const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (req && !document.fullscreenElement && !document.webkitFullscreenElement) {
    try { const r = req.call(el, { navigationUI: 'hide' }); if (r && r.then) r.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); } catch (_) { /* ignore */ }
  }
}
function clearWorld() {
  for (const k of kaiju) scene.remove(k.m.root); for (const s of shots) scene.remove(s.m); for (const p of particles) scene.remove(p.m);
  kaiju = []; shots = []; particles = [];
}
function resetPlayer() {
  P.pos.copy(START); P.pos.y = groundAt(START.x, START.z); P.yaw = 0; camYaw = 0; camPitch = 0.36;
  P.maxHp = D.hp; P.hp = D.hp; P.energy = 100; P.kb.set(0, 0, 0); P.dead = false; P.act = null; P.charging = 0; P.stun = 0; P.blocking = false;
  P.m.sword.visible = false; P.m.root.visible = true;
  P.m.root.position.copy(P.pos); P.m.root.rotation.y = P.yaw;
}
function newGame() {
  D = DIFFS[diffName]; clearWorld();
  wave = 0; waveBreak = 0; bossBeaten = false; P.kills = 0; P.cores = 0; P.dmgMul = 1;
  for (const k of pickups) { k.cool = 0; k.g.visible = true; } for (const c of cores) { c.taken = false; c.g.visible = true; }
  resetPlayer();
  toast('Walk to the harbor. Something is coming out of the Rift!', 4.5);
}
function retry() {
  clearWorld(); resetPlayer();
  wave = Math.max(0, wave - 1); waveBreak = 3;
}
$('btnPlay').addEventListener('click', () => {
  Snd.init(); goFullscreen();
  $('menu').classList.add('hidden'); $('hud').classList.remove('hidden'); $('stickHint').style.display = ''; $('aimHint').style.display = '';
  newGame(); state = 'play';
});
function resume() { $('pauseMenu').classList.add('hidden'); state = 'play'; Snd.init(); }
$('btnResume').addEventListener('click', resume);
$('btnQuit').addEventListener('click', () => { $('pauseMenu').classList.add('hidden'); $('hud').classList.add('hidden'); $('menu').classList.remove('hidden'); clearWorld(); resetPlayer(); state = 'menu'; });
$('btnRetry').addEventListener('click', () => { $('deadMenu').classList.add('hidden'); retry(); state = 'play'; });

resetPlayer();
requestAnimationFrame(frame);

// test hook for automated checks
window.__RT = { P, input, get kaiju() { return kaiju; }, get state() { return state; }, get wave() { return wave; }, spawnKaiju, pressPunch, pressSword, hurtKaiju, groundAt };
