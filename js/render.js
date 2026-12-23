// PROTOTYPE - NOT FOR PRODUCTION
// Question: 只靠走位、閃避和自動卦技，割草戰鬥好不好玩？過關時玩家看不看得懂「因為我這樣打，所以翻了這一爻、到了這個世界」？
// Date: 2026-12-22
// The 3D view: a fixed top-down camera (about 60 degrees) over three ring cloud bridges, the
// sundial and its shadow gates. Figures are built from primitives with smoothly shaded lit
// materials (light and shade carry the form, no outlines), drawn instanced; effects come from
// pools. Reads the simulation's state, never writes it.
'use strict';

const ARENA = { rings: [[0, 7], [9, 16], [18, 25], [27, 33]], gaps: [[7, 9], [16, 18], [25, 27]], outer: 33, bridges: 6, bridgeW: 3 };
const CAM = { h: 21, d: 12.5, fov: 40 };
let R3 = null; // render state

function makeTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  return t;
}
// A tiny deterministic noise for textures only (never gameplay).
function texRand(s) { let x = s; return () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; }; }

// Hand-painted stone: pale base, soft overlapping strokes, faint cloud swirls. Low contrast so
// enemy warnings stay the loudest thing on the ground.
function paintStone(g, n) {
  const r = texRand(7);
  g.fillStyle = '#ece7da'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 260; i++) {
    const x = r() * n, y = r() * n, w = 20 + r() * 70, h = 8 + r() * 22, a = r() * Math.PI;
    const v = 220 + Math.floor(r() * 30);
    g.fillStyle = `rgba(${v},${v - 4},${v - 14},0.35)`;
    g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, 7); g.fill(); g.restore();
  }
  g.strokeStyle = 'rgba(190,160,90,0.18)'; g.lineWidth = 2;
  for (let i = 0; i < 10; i++) { // cloud swirls
    const x = r() * n, y = r() * n, s = 14 + r() * 20;
    g.beginPath(); g.arc(x, y, s, 0.3, 4.6); g.arc(x + s * 0.9, y + s * 0.2, s * 0.55, 3.6, 7.6); g.stroke();
  }
  g.strokeStyle = 'rgba(120,110,90,0.12)'; g.lineWidth = 1.5; // slab joints
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * n / 4 + 0.5); g.lineTo(n, i * n / 4 + 0.5); g.stroke(); }
}
function paintCloud(g, n) {
  const r = texRand(3);
  g.fillStyle = '#c9d2e6'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 160; i++) {
    const x = r() * n, y = r() * n, s = 18 + r() * 60;
    const grd = g.createRadialGradient(x, y, 0, x, y, s);
    grd.addColorStop(0, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) { g.save(); g.translate(dx, dy); g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); g.restore(); }
  }
}
function paintDial(g, n) {
  g.fillStyle = '#c8a45a'; g.fillRect(0, 0, n, n);
  const c = n / 2;
  const r = texRand(11);
  for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(255,240,200,${0.06 + r() * 0.08})`; g.beginPath(); g.ellipse(r() * n, r() * n, 30 * r() + 8, 6, r() * 3, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(80,55,20,0.55)'; g.lineWidth = 6;
  for (const rr of [0.46, 0.36, 0.2]) { g.beginPath(); g.arc(c, c, n * rr, 0, 7); g.stroke(); }
  g.lineWidth = 5;
  for (let i = 0; i < 12; i++) { // hour ticks, no characters
    const a = i / 12 * Math.PI * 2;
    g.beginPath(); g.moveTo(c + Math.cos(a) * n * 0.37, c + Math.sin(a) * n * 0.37); g.lineTo(c + Math.cos(a) * n * 0.46, c + Math.sin(a) * n * 0.46); g.stroke();
  }
}
function paintZone(g, n) { // 坤's field: pale concentric cracks, a soft texture
  g.clearRect(0, 0, n, n);
  const c = n / 2, r = texRand(5);
  const grd = g.createRadialGradient(c, c, 0, c, c, c);
  grd.addColorStop(0, 'rgba(255,240,180,0.55)'); grd.addColorStop(0.85, 'rgba(255,230,150,0.35)'); grd.addColorStop(1, 'rgba(255,230,150,0)');
  g.fillStyle = grd; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,250,220,0.8)'; g.lineWidth = 3;
  for (const rr of [0.3, 0.55, 0.8]) { g.beginPath(); g.arc(c, c, c * rr, 0, 7); g.stroke(); }
  for (let i = 0; i < 16; i++) {
    const a = r() * 7, l0 = c * (0.2 + r() * 0.3), l1 = c * (0.6 + r() * 0.35);
    g.beginPath(); g.moveTo(c + Math.cos(a) * l0, c + Math.sin(a) * l0);
    g.lineTo(c + Math.cos(a + 0.15) * (l0 + l1) / 2, c + Math.sin(a + 0.15) * (l0 + l1) / 2);
    g.lineTo(c + Math.cos(a) * l1, c + Math.sin(a) * l1); g.stroke();
  }
}
function skyTex(top, bottom) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'); const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, top); grd.addColorStop(1, bottom); g.fillStyle = grd; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function planarUV(geo, k) { // world-space UVs so the painted texture tiles evenly on rings
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / k, p.getY(i) / k);
  uv.needsUpdate = true; return geo;
}

// ---- Figures: every unit drawn from parts. Facing +z. glow: unlit.
const C = c => new THREE.Color(c);
const FIGURES = {
  player: { max: 1, shadow: 0.55, parts: [
    { g: 'halo', c: '#8fe6ff', p: [0, 0.05, 0], r: [Math.PI / 2, 0, 0], s: [0.78, 0.78, 0.78], glow: 1 },
    { g: 'cone', c: '#f4f1e8', p: [0, 0.55, 0], s: [0.5, 1.1, 0.5] },
    { g: 'cone', c: '#3d72c0', p: [0, 0.42, 0], s: [0.52, 0.5, 0.52] },
    { g: 'cyl', c: '#2f5fa8', p: [0, 0.86, 0], s: [0.31, 0.12, 0.31] },
    { g: 'sphere', c: '#3d72c0', p: [0.3, 1.16, 0], s: [0.13, 0.13, 0.13] },
    { g: 'sphere', c: '#3d72c0', p: [-0.3, 1.16, 0], s: [0.13, 0.13, 0.13] },
    { g: 'sphere', c: '#ebe5d6', p: [0, 1.15, 0], s: [0.27, 0.3, 0.23] },
    { g: 'sphere', c: '#f1d2b6', p: [0, 1.5, 0.02], s: [0.17, 0.18, 0.17] },
    { g: 'cyl', c: '#5a4a7a', p: [0, 1.64, 0], s: [0.4, 0.03, 0.4] },
    { g: 'cone', c: '#6a5a8c', p: [0, 1.76, 0], s: [0.2, 0.24, 0.2] },
    { g: 'box', c: '#4aa8e0', p: [0, 1.25, -0.42], r: [0.5, 0, 0], s: [0.09, 0.04, 0.62] },
    { g: 'box', c: '#4aa8e0', p: [0.12, 1.2, -0.38], r: [0.6, 0.3, 0], s: [0.07, 0.04, 0.5] },
  ] },
  chaser: { max: 280, shadow: 0.5, parts: [
    { g: 'sphere', c: '#c3cbe0', p: [0, 0.52, 0], s: [0.42, 0.36, 0.46] },
    { g: 'sphere', c: '#dfe4f0', p: [0.24, 0.78, -0.1], s: [0.2, 0.18, 0.2] },
    { g: 'sphere', c: '#dfe4f0', p: [-0.24, 0.78, -0.06], s: [0.2, 0.18, 0.2] },
    { g: 'sphere', c: '#e9edf6', p: [0, 0.88, -0.22], s: [0.22, 0.2, 0.22] },
    { g: 'sphere', c: '#8e98b4', p: [0, 0.82, 0.26], s: [0.23, 0.21, 0.25] },
    { g: 'sphere', c: '#ff7a36', p: [0.09, 0.86, 0.48], s: [0.055, 0.055, 0.04], glow: 1 },
    { g: 'sphere', c: '#ff7a36', p: [-0.09, 0.86, 0.48], s: [0.055, 0.055, 0.04], glow: 1 },
    { g: 'cyl', c: '#8a94b0', p: [0.44, 0.38, 0.22], r: [0.6, 0, 0.2], s: [0.07, 0.55, 0.07] },
    { g: 'cyl', c: '#8a94b0', p: [-0.44, 0.38, 0.22], r: [0.6, 0, -0.2], s: [0.07, 0.55, 0.07] },
  ] },
  charger: { max: 70, shadow: 0.85, parts: [
    { g: 'sphere', c: '#b07a3c', p: [0, 0.75, 0], s: [0.6, 0.5, 0.95] },
    { g: 'box', c: '#8c5c2a', p: [0, 0.78, 0.95], s: [0.5, 0.44, 0.5] },
    { g: 'cone', c: '#f5e6b8', p: [0, 1.02, 1.3], r: [1.15, 0, 0], s: [0.12, 0.62, 0.12] },
    { g: 'cyl', c: '#6c4820', p: [0.36, 0.3, 0.5], s: [0.13, 0.6, 0.13] },
    { g: 'cyl', c: '#6c4820', p: [-0.36, 0.3, 0.5], s: [0.13, 0.6, 0.13] },
    { g: 'cyl', c: '#6c4820', p: [0.36, 0.3, -0.5], s: [0.13, 0.6, 0.13] },
    { g: 'cyl', c: '#6c4820', p: [-0.36, 0.3, -0.5], s: [0.13, 0.6, 0.13] },
    { g: 'cone', c: '#e0ae5c', p: [0, 1.22, -0.35], s: [0.12, 0.28, 0.12] },
    { g: 'cone', c: '#e0ae5c', p: [0, 1.26, 0.05], s: [0.12, 0.28, 0.12] },
    { g: 'cone', c: '#e0ae5c', p: [0, 1.2, 0.45], s: [0.12, 0.26, 0.12] },
    { g: 'sphere', c: '#ffdd66', p: [0.2, 0.9, 1.21], s: [0.05, 0.05, 0.03], glow: 1 },
    { g: 'sphere', c: '#ffdd66', p: [-0.2, 0.9, 1.21], s: [0.05, 0.05, 0.03], glow: 1 },
  ] },
  archer: { max: 50, shadow: 0.5, parts: [
    { g: 'capsule', c: '#2e2436', p: [0, 1.05, 0], s: [0.5, 0.55, 0.44] },
    { g: 'sphere', c: '#1f1826', p: [0, 1.58, 0.02], s: [0.2, 0.2, 0.2] },
    { g: 'cone', c: '#eaa63c', p: [0, 1.55, 0.28], r: [Math.PI / 2, 0, 0], s: [0.07, 0.3, 0.07] },
    { g: 'cone', c: '#eaa63c', p: [0, 1.82, -0.05], r: [-0.4, 0, 0], s: [0.06, 0.22, 0.06] },
    { g: 'box', c: '#bf3428', p: [0.62, 1.2, -0.12], r: [0, 0.25, 0.4], s: [0.95, 0.05, 0.42] },
    { g: 'box', c: '#bf3428', p: [-0.62, 1.2, -0.12], r: [0, -0.25, -0.4], s: [0.95, 0.05, 0.42] },
    { g: 'box', c: '#8a2220', p: [0, 0.6, -0.35], r: [-0.6, 0, 0], s: [0.3, 0.04, 0.45] },
    { g: 'bow', c: '#e3c26c', p: [0, 1.05, 0.42], r: [0, 0, Math.PI / 2], s: [0.42, 0.42, 0.42] },
    { g: 'sphere', c: '#ff4a2a', p: [0.08, 1.62, 0.18], s: [0.04, 0.04, 0.03], glow: 1 },
  ] },
  elite: { max: 4, shadow: 1.4, parts: [
    { g: 'sphere', c: '#d6a83e', p: [0, 1.0, 0], s: [0.92, 0.72, 1.3] },
    { g: 'box', c: '#7d5c22', p: [0.82, 1.0, 0], s: [0.16, 0.56, 1.1] },
    { g: 'box', c: '#7d5c22', p: [-0.82, 1.0, 0], s: [0.16, 0.56, 1.1] },
    { g: 'box', c: '#a8782c', p: [0, 1.1, 1.35], s: [0.72, 0.62, 0.7] },
    { g: 'cone', c: '#fff4c8', p: [0.26, 1.42, 1.72], r: [1.0, 0, -0.25], s: [0.13, 0.75, 0.13] },
    { g: 'cone', c: '#fff4c8', p: [-0.26, 1.42, 1.72], r: [1.0, 0, 0.25], s: [0.13, 0.75, 0.13] },
    { g: 'cone', c: '#ffe27a', p: [0, 1.95, 0.2], s: [0.14, 0.45, 0.14] },
    { g: 'cone', c: '#ffe27a', p: [0.38, 1.85, 0.0], r: [0, 0, -0.3], s: [0.12, 0.38, 0.12] },
    { g: 'cone', c: '#ffe27a', p: [-0.38, 1.85, 0.0], r: [0, 0, 0.3], s: [0.12, 0.38, 0.12] },
    { g: 'cone', c: '#ffe27a', p: [0, 1.82, -0.5], r: [-0.3, 0, 0], s: [0.12, 0.36, 0.12] },
    { g: 'cyl', c: '#5e4118', p: [0.55, 0.38, 0.7], s: [0.2, 0.76, 0.2] },
    { g: 'cyl', c: '#5e4118', p: [-0.55, 0.38, 0.7], s: [0.2, 0.76, 0.2] },
    { g: 'cyl', c: '#5e4118', p: [0.55, 0.38, -0.7], s: [0.2, 0.76, 0.2] },
    { g: 'cyl', c: '#5e4118', p: [-0.55, 0.38, -0.7], s: [0.2, 0.76, 0.2] },
  ] },
  boss: { max: 1, shadow: 1.6, parts: [
    { g: 'cyl', c: '#e6dfcc', p: [0.38, 0.7, 0], s: [0.3, 1.4, 0.3] },
    { g: 'cyl', c: '#e6dfcc', p: [-0.38, 0.7, 0], s: [0.3, 1.4, 0.3] },
    { g: 'cone', c: '#d8b65a', p: [0, 1.6, 0], s: [1.05, 1.2, 1.05] },
    { g: 'box', c: '#f2ecda', p: [0, 2.55, 0], s: [1.25, 1.1, 0.72] },
    { g: 'box', c: '#2e3f82', p: [0, 2.2, -0.48], r: [0.18, 0, 0], s: [1.3, 2.3, 0.07] },
    { g: 'sphere', c: '#c99f40', p: [0.85, 2.95, 0], s: [0.42, 0.36, 0.42] },
    { g: 'sphere', c: '#c99f40', p: [-0.85, 2.95, 0], s: [0.42, 0.36, 0.42] },
    { g: 'sphere', c: '#f6f0e0', p: [0, 3.45, 0.02], s: [0.36, 0.38, 0.36] },
    { g: 'box', c: '#2a2240', p: [0, 3.45, 0.3], s: [0.42, 0.1, 0.12] },
    { g: 'halo', c: '#ffe28a', p: [0, 3.55, -0.55], s: [1.05, 1.05, 1.05], glow: 1, spin: 0.8 },
    { g: 'cyl', c: '#7e5f34', p: [1.2, 2.3, 0.35], s: [0.06, 4.2, 0.06] },
    { g: 'cone', c: '#ffd860', p: [1.2, 4.6, 0.35], s: [0.16, 0.6, 0.16] },
    { g: 'cyl', c: '#e6dfcc', p: [1.0, 2.6, 0.2], r: [0.4, 0, 0.5], s: [0.17, 0.8, 0.17] },
  ] },
};

class InstPool { // one InstancedMesh, refilled every frame
  constructor(geo, mat, max, order = 0) {
    this.m = new THREE.InstancedMesh(geo, mat, max); this.m.frustumCulled = false; this.m.renderOrder = order;
    this.m.count = 0; this.max = max; this.n = 0; this.col = new THREE.Color(1, 1, 1);
    for (let i = 0; i < max; i++) this.m.setColorAt(i, this.col);
    R3.scene.add(this.m);
  }
  begin() { this.n = 0; }
  add(mat4, color) {
    if (this.n >= this.max) return;
    this.m.setMatrixAt(this.n, mat4); if (color) this.m.setColorAt(this.n, color); this.n++;
  }
  end() { this.m.count = this.n; this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true; }
}
class MeshPool { // single meshes with their own material, for effects that need their own opacity
  constructor(mat, order = 0) { this.mat = mat; this.order = order; this.list = []; this.n = 0; }
  begin() { this.n = 0; }
  get(geo) {
    let m = this.list[this.n];
    if (!m) { m = new THREE.Mesh(geo, this.mat.clone()); m.renderOrder = this.order; m.frustumCulled = false; R3.scene.add(m); this.list.push(m); }
    if (m.geometry !== geo) m.geometry = geo;
    m.visible = true; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
    this.n++; return m;
  }
  end() { for (let i = this.n; i < this.list.length; i++) this.list[i].visible = false; }
}

const _o = new THREE.Object3D(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _c = new THREE.Color(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function trs(x, y, z, rx, ry, rz, sx, sy, sz) {
  _o.position.set(x, y, z); _o.rotation.set(rx, ry, rz); _o.scale.set(sx, sy, sz); _o.updateMatrix(); return _o.matrix;
}

function initRender(hudCanvas) {
  const gl = document.createElement('canvas'); gl.id = 'gl';
  hudCanvas.parentNode.insertBefore(gl, hudCanvas);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: !CHEAP, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  } catch (e) { R3 = { failed: String(e) }; return; }
  const touchDev = matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(CHEAP ? 0.5 : Math.min(devicePixelRatio || 1, touchDev ? 1.5 : 2));
  renderer.shadowMap.enabled = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAM.fov, W / H, 0.5, 260);
  R3 = { gl, renderer, scene, camera, geos: {}, cache: {}, t: 0 };

  // Lit, smoothly shaded: the turn from light to shade is continuous (art bible 1: no cel bands, no outlines).
  R3.lit = new THREE.MeshLambertMaterial({ color: 0xffffff });
  R3.glow = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const G = R3.geos;
  G.sphere = new THREE.SphereGeometry(1, 14, 10); G.box = new THREE.BoxGeometry(1, 1, 1);
  G.cone = new THREE.ConeGeometry(1, 1, 12); G.cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
  G.capsule = new THREE.CapsuleGeometry(0.5, 1, 4, 10); G.halo = new THREE.TorusGeometry(1, 0.07, 6, 36);
  G.bow = new THREE.TorusGeometry(1, 0.07, 5, 16, Math.PI);
  G.flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  G.disc = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  G.octa = new THREE.OctahedronGeometry(1, 0);
  G.blade = new THREE.TorusGeometry(0.55, 0.1, 4, 14, 2.2).rotateX(-Math.PI / 2);
  G.ringUnit = new THREE.RingGeometry(0.86, 1, 64).rotateX(-Math.PI / 2);

  // Lights and sky: a warm low-side key, a cool fill from sky and clouds, and a cool rim from
  // behind that lifts each figure off the ground.
  R3.hemi = new THREE.HemisphereLight(0xffffff, 0x8f9cc8, 0.85); scene.add(R3.hemi);
  R3.sun = new THREE.DirectionalLight(0xfff0d8, 1.9); R3.sun.position.set(-7, 11, 9); scene.add(R3.sun);
  R3.rim = new THREE.DirectionalLight(0xbfd4ff, 0.7); R3.rim.position.set(7, 6, -11); scene.add(R3.rim);
  scene.fog = new THREE.Fog(0xd8d4e8, 45, 110);

  buildArena();
  buildFigures();
  buildEffects();
}

function buildArena() {
  const S = R3.scene;
  R3.stoneTex = makeTex(512, paintStone);
  R3.cloudTex = makeTex(256, paintCloud, 10);
  R3.cloudTex2 = makeTex(256, paintCloud, 4);
  const groundMat = new THREE.MeshLambertMaterial({ color: 0xefe9d8, map: R3.stoneTex });
  const sideMat = new THREE.MeshLambertMaterial({ color: 0xb8b0a0, map: R3.stoneTex, side: THREE.DoubleSide });
  const trimMat = new THREE.MeshBasicMaterial({ color: 0xd9b45a });
  const seaMat = new THREE.MeshBasicMaterial({ color: 0xf6f1e6, map: R3.cloudTex, fog: true });
  const gapMat = new THREE.MeshBasicMaterial({ color: 0xf6f1e6, map: R3.cloudTex2, transparent: true, opacity: 0.92 });
  R3.mats = { groundMat, sideMat, trimMat, seaMat, gapMat };

  const sea = new THREE.Mesh(new THREE.PlaneGeometry(320, 320).rotateX(-Math.PI / 2), seaMat); sea.position.y = -5; S.add(sea);
  const gap = new THREE.Mesh(new THREE.CircleGeometry(ARENA.outer + 0.3, 96).rotateX(-Math.PI / 2), gapMat); gap.position.y = -0.22; S.add(gap);
  R3.sea = sea;

  for (const [a, b] of ARENA.rings) {
    const top = a === 0 ? new THREE.CircleGeometry(b, 96) : new THREE.RingGeometry(a, b, 128, 1);
    planarUV(top, 7); top.rotateX(-Math.PI / 2);
    S.add(new THREE.Mesh(top, groundMat));
    const so = new THREE.Mesh(new THREE.CylinderGeometry(b, b * 0.985, 1.1, 128, 1, true), sideMat); so.position.y = -0.55; S.add(so);
    if (a > 0) { const si = new THREE.Mesh(new THREE.CylinderGeometry(a, a * 1.01, 1.1, 128, 1, true), sideMat); si.position.y = -0.55; S.add(si); }
    const t1 = new THREE.Mesh(new THREE.RingGeometry(b - 0.16, b, 128).rotateX(-Math.PI / 2), trimMat); t1.position.y = 0.012; S.add(t1);
    if (a > 0) { const t2 = new THREE.Mesh(new THREE.RingGeometry(a, a + 0.16, 128).rotateX(-Math.PI / 2), trimMat); t2.position.y = 0.012; S.add(t2); }
  }
  // Six radial bridges over the cloud gaps.
  for (let k = 0; k < ARENA.bridges; k++) {
    const ang = k / ARENA.bridges * Math.PI * 2 + Math.PI / 6;
    for (const [a, b] of ARENA.gaps) {
      const len = b - a + 1.4, mid = (a + b) / 2;
      const g = new THREE.BoxGeometry(ARENA.bridgeW, 0.3, len); planarUV(g, 5);
      const m = new THREE.Mesh(g, groundMat);
      m.position.set(Math.sin(ang) * mid, -0.13, Math.cos(ang) * mid); m.rotation.y = ang; S.add(m);
      for (const side of [-1, 1]) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, len), trimMat);
        t.position.set(Math.sin(ang) * mid + Math.cos(ang) * side * (ARENA.bridgeW / 2 - 0.07), 0.04, Math.cos(ang) * mid - Math.sin(ang) * side * (ARENA.bridgeW / 2 - 0.07));
        t.rotation.y = ang; S.add(t);
      }
    }
  }
  // The sundial and its gnomon; the shadow turns with the stage clock.
  const dialMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: makeTex(256, paintDial) });
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.6, 0.35, 48), [new THREE.MeshLambertMaterial({ color: 0x9a7a3a }), dialMat, dialMat]);
  dial.position.y = 0.17; S.add(dial);
  const gshape = new THREE.Shape(); gshape.moveTo(0, 0); gshape.lineTo(2.4, 0); gshape.lineTo(0, 2.0); gshape.lineTo(0, 0);
  const gnomon = new THREE.Mesh(new THREE.ExtrudeGeometry(gshape, { depth: 0.18, bevelEnabled: false }), new THREE.MeshLambertMaterial({ color: 0xe8d090 }));
  gnomon.rotation.y = -Math.PI / 2; gnomon.position.set(-0.09, 0.34, 0); S.add(gnomon);
  const sh = new THREE.Shape(); sh.moveTo(-0.25, 0); sh.lineTo(0.25, 0); sh.lineTo(0, 3.0); sh.lineTo(-0.25, 0);
  R3.dialShadow = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a1f3a, transparent: true, opacity: 0.55, depthWrite: false }));
  R3.dialShadow.position.y = 0.36; S.add(R3.dialShadow);
  // The long shade across the field: very faint, so it never competes with warnings.
  R3.fieldShade = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x3a2a5a, transparent: true, opacity: 0.08, depthWrite: false }));
  R3.fieldShade.position.y = 0.02; R3.fieldShade.renderOrder = 1; S.add(R3.fieldShade); R3.shadeArc = -1;
  // Twelve shadow gates on the rim.
  const pillarMat = new THREE.MeshLambertMaterial({ color: 0xf2eee2 });
  const capMat = new THREE.MeshLambertMaterial({ color: 0xd2a848 });
  R3.gates = [];
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2, grp = new THREE.Group();
    for (const s of [-1.3, 1.3]) {
      const p = new THREE.Mesh(R3.geos.cyl, pillarMat); p.scale.set(0.34, 3.2, 0.34); p.position.set(s, 1.6, 0); grp.add(p);
      const c = new THREE.Mesh(R3.geos.box, capMat); c.scale.set(0.6, 0.25, 0.6); c.position.set(s, 3.25, 0); grp.add(c);
    }
    const l = new THREE.Mesh(R3.geos.box, capMat); l.scale.set(3.9, 0.36, 0.5); l.position.set(0, 3.5, 0); grp.add(l);
    const l2 = new THREE.Mesh(R3.geos.box, pillarMat); l2.scale.set(3.2, 0.2, 0.4); l2.position.set(0, 2.9, 0); grp.add(l2);
    const portal = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.7), new THREE.MeshBasicMaterial({ color: 0x4a2a7a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    portal.position.set(0, 1.4, 0); grp.add(portal);
    grp.position.set(Math.sin(a) * (ARENA.outer + 0.9), 0, Math.cos(a) * (ARENA.outer + 0.9)); grp.rotation.y = a;
    S.add(grp); R3.gates.push({ a, portal });
  }
  // The 夬 rim that falls away: a ring that hides walkable ground beyond the current radius.
  R3.voidMat = new THREE.MeshBasicMaterial({ color: 0x9a8ab8, transparent: true, opacity: 0.85, depthWrite: false });
  R3.voidRing = new THREE.Mesh(new THREE.RingGeometry(1, 1.0001, 4), R3.voidMat); R3.voidRing.visible = false; R3.voidRing.position.y = 0.03; S.add(R3.voidRing);
  R3.voidR = -1;
}

function buildFigures() {
  R3.batches = {};
  for (const kind in FIGURES) {
    const f = FIGURES[kind], parts = [];
    for (const p of f.parts) {
      const rr = p.r || [0, 0, 0];
      const local = trs(p.p[0], p.p[1], p.p[2], rr[0], rr[1], rr[2], p.s[0], p.s[1], p.s[2]).clone();
      const mesh = new THREE.InstancedMesh(R3.geos[p.g], p.glow ? R3.glow : R3.lit, f.max); mesh.frustumCulled = false; mesh.count = 0;
      const base = C(p.c);
      for (let i = 0; i < f.max; i++) mesh.setColorAt(i, base);
      R3.scene.add(mesh);
      parts.push({ spec: p, mesh, local, base });
    }
    R3.batches[kind] = { parts, f };
  }
  const shMat = new THREE.MeshBasicMaterial({ color: 0x241a30, transparent: true, opacity: 0.28, depthWrite: false });
  R3.shadows = new InstPool(R3.geos.disc, shMat, 420, 1);
}

// list: [{kind, x, z, yaw, s, bob, flash, tint, squash}]
function drawFigures(list, t) {
  const byKind = {};
  for (const e of list) (byKind[e.kind] || (byKind[e.kind] = [])).push(e);
  R3.shadows.begin();
  for (const kind in R3.batches) {
    const B = R3.batches[kind], arr = byKind[kind] || [], n = Math.min(arr.length, B.f.max);
    for (const P of B.parts) P.mesh.count = n;
    for (let i = 0; i < n; i++) {
      const e = arr[i], s = e.s || 1, sq = e.squash || 1;
      _m.copy(trs(e.x, e.bob || 0, e.z, 0, e.yaw || 0, 0, s, s * sq, s));
      R3.shadows.add(trs(e.x, 0.03, e.z, 0, 0, 0, B.f.shadow * s, 1, B.f.shadow * s));
      for (const P of B.parts) {
        let local = P.local;
        if (P.spec.spin) {
          const sp = P.spec, rr = sp.r || [0, 0, 0];
          local = trs(sp.p[0], sp.p[1], sp.p[2], rr[0], rr[1], rr[2] + t * sp.spin, sp.s[0], sp.s[1], sp.s[2]);
        }
        _m2.multiplyMatrices(_m, local); P.mesh.setMatrixAt(i, _m2);
        _c.copy(P.base);
        if (e.tint) _c.lerp(e.tint, e.tintK || 0.35);
        if (e.flash) _c.lerp(WHITE, e.flash);
        P.mesh.setColorAt(i, _c);
      }
    }
    for (const P of B.parts) {
      P.mesh.instanceMatrix.needsUpdate = true; if (P.mesh.instanceColor) P.mesh.instanceColor.needsUpdate = true;
    }
  }
  R3.shadows.end();
}
const WHITE = new THREE.Color(1, 1, 1);

function buildEffects() {
  const G = R3.geos, add = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });
  const E = R3.fx = {};
  E.sword = new InstPool(G.octa, new THREE.MeshBasicMaterial({ color: 0xffffff }), 120, 3);
  E.blade = new InstPool(G.blade, add(0xffffff, 0.9), 16, 3);
  E.ball = new InstPool(G.sphere, new THREE.MeshBasicMaterial({ color: 0xffffff }), 40, 3);
  E.gem = new InstPool(G.octa, new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x303020 }), 500, 2);
  E.pill = new InstPool(G.capsule, new THREE.MeshLambertMaterial({ color: 0xffffff }), 20, 2);
  E.spike = new InstPool(G.cone, new THREE.MeshLambertMaterial({ color: 0xffffff }), 120, 2);
  E.plate = new InstPool(G.box, new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }), 8, 3);
  E.bolt = new InstPool(G.cyl, add(0xffffff, 1), 260, 4);
  E.flame = new InstPool(G.cone, add(0xffffff, 0.9), 300, 4);
  E.arrow = new InstPool(G.octa, new THREE.MeshBasicMaterial({ color: 0xffffff }), 120, 21);
  E.arrowRim = new InstPool(G.octa, new THREE.MeshBasicMaterial({ color: 0x2a0a08, side: THREE.BackSide }), 120, 20);
  E.mark = new InstPool(G.octa, add(0xffffff, 0.9), 200, 4);
  // Friendly fields fade as effects pile up; enemy warnings never do.
  E.friendly = new MeshPool(add(0xffffff, 0.5), 2);
  E.zone = new MeshPool(new THREE.MeshBasicMaterial({ color: 0xffffff, map: makeTex(256, paintZone), transparent: true, opacity: 0.4, depthWrite: false }), 1);
  // Enemy warnings: solid outline + countdown that closes in. Drawn over everything.
  const warn = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, depthTest: false, fog: false });
  E.warnFill = new MeshPool(warn(0xd8112b, 0.16), 19);
  E.warnLine = new InstPool(G.flat, warn(0xffffff, 1), 900, 22);
  E.warnRing = new MeshPool(warn(0xffffff, 1), 22);
}

function ringGeo(r0, r1, th0 = 0, thl = Math.PI * 2) {
  const key = `${r0.toFixed(2)}|${r1.toFixed(2)}|${th0.toFixed(3)}|${thl.toFixed(3)}`;
  let g = R3.cache[key];
  if (!g) {
    g = new THREE.RingGeometry(Math.max(0, r0), r1, Math.max(12, Math.round(64 * thl / 6.283)), 1, th0, thl).rotateX(-Math.PI / 2);
    const keys = Object.keys(R3.cache); if (keys.length > 1200) { for (const k of keys.slice(0, 300)) { R3.cache[k].dispose(); delete R3.cache[k]; } }
    R3.cache[key] = g;
  }
  return g;
}
const q = v => Math.round(v * 8) / 8; // radius steps for the ring cache
// Angles: a direction a points at (sin a, cos a) on the ground; rotation.y = a turns +z to it.
// RingGeometry's theta maps to a = theta + PI/2 after rotateX(-PI/2), so a sector centred on +z
// starts at theta = -PI/2 - arc/2.
function sectorGeo(r0, r1, arc, seg) {
  return new THREE.RingGeometry(r0, r1, seg || Math.max(8, Math.round(48 * arc / 6.283)), 1, -Math.PI / 2 - arc / 2, arc).rotateX(-Math.PI / 2);
}
function sectorCached(r0, r1, arc) { return ringGeo(r0, r1, -Math.PI / 2 - arc / 2, arc); }

// A warning bar from (x0,z0) to (x1,z1), flat on the ground.
function warnBar(x0, z0, x1, z1, th, color) {
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 0.001;
  R3.fx.warnLine.add(trs((x0 + x1) / 2, 0.06, (z0 + z1) / 2, 0, Math.atan2(dx, dz), 0, th, 1, len + th), color);
}
const WARN_RED = new THREE.Color('#d8112b'), WARN_HOT = new THREE.Color('#fff0c0');
// An enemy warning's border, from outside in: dark edge, red, white liner (art bible 4). The red
// line's outer side is the exact reach of the hit; the dark edge lies outside it.
// Each band: [inset of its outer side, inset of its inner side, colour], in metres.
const WARN_BANDS = [[-0.10, 0, new THREE.Color('#1f2a36')], [0, 0.14, WARN_RED], [0.14, 0.24, new THREE.Color('#fff6ee')]];
const WARN_IN = 0.24; // where the inside of the border begins
function warnRingBand(x, z, r0, r1, color, arc, dir) {
  if (r1 <= 0.01) return;
  const m = R3.fx.warnRing.get(arc ? sectorCached(Math.max(0, r0), r1, arc) : ringGeo(Math.max(0, r0), r1));
  m.position.set(x, 0.07, z); if (arc) m.rotation.y = dir; m.material.color.copy(color); m.material.opacity = 1;
}
// A circular border at radius r. side 1: the danger is inside r; -1: the danger is outside it.
function warnCircle(x, z, r, side = 1) {
  for (const [a, b, c] of WARN_BANDS) warnRingBand(x, z, side > 0 ? r - b : r + a, side > 0 ? r - a : r + b, c);
}
// A rectangular border: from (x,z) along (dx,dz) for len, w wide.
function warnRect(x, z, dx, dz, len, w) {
  const at = (u, v) => [x + dx * u - dz * v, z + dz * u + dx * v];
  for (const [a, b, c] of WARN_BANDS) {
    const m = (a + b) / 2, th = b - a, hw = w / 2 - m;
    const P = [at(m, hw), at(len - m, hw), at(len - m, -hw), at(m, -hw)];
    for (let i = 0; i < 4; i++) { const p = P[i], n = P[(i + 1) % 4]; warnBar(p[0], p[1], n[0], n[1], th, c); }
  }
}
// A fan-shaped border: apex (x,z), radius r, arc wide, centred on dir.
function warnFan(x, z, r, arc, dir) {
  for (const [a, b, c] of WARN_BANDS) {
    const m = (a + b) / 2, u0 = m / Math.tan(arc / 2);
    for (const s of [-1, 1]) {
      const aa = dir + s * arc / 2, ux = Math.sin(aa), uz = Math.cos(aa), nx = -uz * s, nz = ux * s; // n points into the fan
      warnBar(x + ux * u0 + nx * m, z + uz * u0 + nz * m, x + ux * (r - m) + nx * m, z + uz * (r - m) + nz * m, b - a, c);
    }
    warnRingBand(x, z, r - b, r - a, c, arc - 2 * m / r, dir);
  }
}

function applyWorldLook(w) {
  if (!R3 || R3.failed) return;
  R3.scene.background = skyTex(w.sky[0], w.sky[1]);
  R3.scene.fog.color.set(w.fog);
  R3.mats.groundMat.color.set(w.ground); R3.mats.sideMat.color.set(w.side || '#b8b0a0'); R3.mats.trimMat.color.set(w.trim);
  R3.mats.seaMat.color.set(w.cloud); R3.mats.gapMat.color.set(w.cloud).lerp(new THREE.Color('#7f90c0'), 0.4);
  R3.hemi.color.set(w.light);
}

function setFieldShade(angle, spread) { // the dial's shade across the field toward the live gates
  const key = spread.toFixed(3);
  if (R3.shadeArc !== key) {
    R3.fieldShade.geometry.dispose();
    R3.fieldShade.geometry = sectorGeo(3.6, ARENA.outer, spread * 2, 48);
    R3.shadeArc = key;
  }
  R3.fieldShade.rotation.y = angle;
  R3.dialShadow.rotation.y = angle + Math.PI;
}
