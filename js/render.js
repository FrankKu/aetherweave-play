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
// One leaf of the woman's skirt: hung from the waist at angle a around the body, its tip flared out.
const LEAF_TILT = 0.42;
function leaf(c, a, r) {
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(-LEAF_TILT, a, 0, 'YXZ')));
  return { g: 'leaf', c, p: [Math.sin(a) * r, 0.76, Math.cos(a) * r * 0.9], r: [e.x, e.y, e.z], s: [0.225, 0.5, 0.05] };
}
const FIGURES = {
  // 行旅者, after assets/art/concept/characters/char_traveler_m_ranger-v4.png: big shapes only.
  // Facing +z, so the character's right is -x: bracer on -x, satchel on the +x hip. The long
  // ribbon is drawn apart (class Ribbon), since it trails behind the movement.
  player: { max: 1, shadow: 0.55, ribbon: [0, 1.47, -0.17], parts: [
    { g: 'halo', c: '#8fe6ff', p: [0, 0.05, 0], r: [Math.PI / 2, 0, 0], s: [0.78, 0.78, 0.78], glow: 1 },
    // boots, wrapped shins, peacock-blue trousers
    { g: 'box', c: '#5a3d30', p: [0.14, 0.08, 0.05], s: [0.15, 0.16, 0.3] },
    { g: 'box', c: '#5a3d30', p: [-0.14, 0.08, 0.05], s: [0.15, 0.16, 0.3] },
    { g: 'cyl', c: '#d8cfc4', p: [0.14, 0.27, 0], s: [0.085, 0.26, 0.085] },
    { g: 'cyl', c: '#d8cfc4', p: [-0.14, 0.27, 0], s: [0.085, 0.26, 0.085] },
    { g: 'capsule', c: '#1c6a86', p: [0.17, 0.6, 0.06], s: [0.37, 0.32, 0.42] },
    { g: 'capsule', c: '#1c6a86', p: [-0.17, 0.6, 0.06], s: [0.37, 0.32, 0.42] },
    // cloud-white short coat over a coral lining
    { g: 'flare', c: '#f0784e', p: [0, 0.93, 0], s: [0.335, 0.08, 0.265] },
    { g: 'flare', c: '#f4f6f8', p: [0, 1.14, 0], s: [0.325, 0.4, 0.255] },
    { g: 'sphere', c: '#f4f6f8', p: [0, 1.3, 0], s: [0.31, 0.17, 0.22] },
    { g: 'sphere', c: '#f4f6f8', p: [0.3, 1.32, 0], s: [0.14, 0.13, 0.14] },
    { g: 'sphere', c: '#f4f6f8', p: [-0.3, 1.32, 0], s: [0.14, 0.13, 0.14] },
    { g: 'cyl', c: '#e6edf4', p: [0.39, 1.18, 0], r: [0, 0, 0.35], s: [0.115, 0.26, 0.115] },
    { g: 'cyl', c: '#e6edf4', p: [-0.39, 1.18, 0], r: [0, 0, -0.35], s: [0.115, 0.26, 0.115] },
    { g: 'cyl', c: '#f0784e', p: [0.435, 1.05, 0], r: [0, 0, 0.35], s: [0.12, 0.04, 0.12] },
    { g: 'cyl', c: '#f0784e', p: [-0.435, 1.05, 0], r: [0, 0, -0.35], s: [0.12, 0.04, 0.12] },
    // left forearm: cloth wrap
    { g: 'cyl', c: '#e3b08c', p: [0.47, 0.96, 0.03], r: [-0.2, 0, 0.2], s: [0.06, 0.2, 0.06] },
    { g: 'cyl', c: '#5d7690', p: [0.485, 0.88, 0.05], r: [-0.2, 0, 0.2], s: [0.07, 0.11, 0.07] },
    // right forearm: the mechanism bracer, brass rims and the jade plate
    { g: 'cyl', c: '#5e4030', p: [-0.475, 0.92, 0.04], r: [-0.2, 0, -0.2], s: [0.095, 0.24, 0.095] },
    { g: 'cyl', c: '#d9a441', p: [-0.455, 1.03, 0.02], r: [-0.2, 0, -0.2], s: [0.105, 0.03, 0.105] },
    { g: 'cyl', c: '#d9a441', p: [-0.495, 0.82, 0.06], r: [-0.2, 0, -0.2], s: [0.1, 0.03, 0.1] },
    { g: 'box', c: '#7cc4a0', p: [-0.55, 0.94, 0.07], r: [-0.2, 0, -0.2], s: [0.06, 0.12, 0.11] },
    { g: 'sphere', c: '#e3b08c', p: [0.5, 0.78, 0.08], s: [0.065, 0.08, 0.065] },
    { g: 'sphere', c: '#e3b08c', p: [-0.51, 0.74, 0.08], s: [0.065, 0.08, 0.065] },
    // strap from the right shoulder to the left hip, satchel, map tube across the back
    { g: 'box', c: '#6e4630', p: [0.02, 1.15, 0.235], r: [-0.08, 0, 0.78], s: [0.065, 0.66, 0.03] },
    { g: 'box', c: '#6e4630', p: [0.02, 1.15, -0.235], r: [0.08, 0, 0.78], s: [0.065, 0.66, 0.03] },
    { g: 'box', c: '#6e4630', p: [-0.21, 1.42, 0], s: [0.075, 0.09, 0.36] },
    { g: 'box', c: '#7a4e34', p: [0.4, 0.8, 0.02], s: [0.13, 0.25, 0.32] },
    { g: 'cyl', c: '#dcc9a4', p: [0, 0.94, -0.36], r: [0, 0, Math.PI / 2], s: [0.075, 0.56, 0.075] },
    { g: 'cyl', c: '#c98f38', p: [0.3, 0.94, -0.36], r: [0, 0, Math.PI / 2], s: [0.085, 0.07, 0.085] },
    { g: 'cyl', c: '#c98f38', p: [-0.3, 0.94, -0.36], r: [0, 0, Math.PI / 2], s: [0.085, 0.07, 0.085] },
    // neckerchief, head, ink-dark hair and high ponytail
    { g: 'sphere', c: '#f0784e', p: [0, 1.46, 0], s: [0.2, 0.1, 0.19] },
    { g: 'sphere', c: '#e9b793', p: [0, 1.63, 0.05], s: [0.155, 0.17, 0.155] },
    { g: 'sphere', c: '#2b2d48', p: [0, 1.69, -0.03], s: [0.185, 0.165, 0.185] },
    { g: 'sphere', c: '#f0784e', p: [0, 1.8, -0.17], s: [0.07, 0.07, 0.06] },
    { g: 'sphere', c: '#2b2d48', p: [0, 1.82, -0.29], r: [-0.3, 0, 0], s: [0.11, 0.1, 0.15] },
    { g: 'cone', c: '#343457', p: [0, 1.68, -0.5], r: [-2.05, 0, 0], s: [0.115, 0.42, 0.09] },
  ] },
  // 行旅者, the woman, after char_traveler_f_bamboosilk_halfup-v3.png and its sheet-v3: big shapes
  // only. Her right is -x: leg wrap and the tube's gears on -x, jade on the +x hip. The ribbon is
  // tied at the back of the waist.
  playerF: { max: 1, shadow: 0.55, core: 0.36, ribbon: [0.1, 0.98, -0.2],
    ribbonLook: { len: 'ribbonLenF', width: 'ribbonWidthF', ink: 'ribbonInkF', main: ['#17665f', '#0f7d72'], end: '#6b55ab' }, parts: [
    { g: 'halo', c: '#8fe6ff', p: [0, 0.05, 0], r: [Math.PI / 2, 0, 0], s: [0.78, 0.78, 0.78], glow: 1 },
    // sandals, long bare legs, the leaf-green wrap on the right calf
    { g: 'box', c: '#7a4f26', p: [0.115, 0.03, 0.04], s: [0.12, 0.06, 0.27] },
    { g: 'box', c: '#7a4f26', p: [-0.115, 0.03, 0.04], s: [0.12, 0.06, 0.27] },
    { g: 'box', c: '#b57a34', p: [0.115, 0.1, 0.05], s: [0.105, 0.05, 0.1] },
    { g: 'box', c: '#b57a34', p: [-0.115, 0.1, 0.05], s: [0.105, 0.05, 0.1] },
    { g: 'leg', c: '#e3a884', p: [0.115, 0.08, 0], s: [1, 0.78, 1.05] },
    { g: 'leg', c: '#e3a884', p: [-0.115, 0.08, 0], s: [1, 0.78, 1.05] },
    { g: 'cyl', c: '#8fb866', p: [-0.115, 0.4, 0], r: [0, 0, 0.25], s: [0.064, 0.05, 0.068] },
    { g: 'cyl', c: '#8fb866', p: [-0.115, 0.27, 0], r: [0, 0, -0.25], s: [0.056, 0.05, 0.06] },
    // teal shorts under six big leaves, gold on her right turning to deep green
    { g: 'flare', c: '#174b48', p: [0, 0.8, 0], s: [0.25, 0.24, 0.21] },
    leaf('#cdb95a', -0.55, 0.25), leaf('#3f8a58', 0.5, 0.25), leaf('#8fae52', -1.6, 0.24),
    leaf('#1f6f5e', 1.6, 0.24), leaf('#5fa055', -2.6, 0.23), leaf('#1b5f58', 2.6, 0.23),
    // waist, wrapped cream top with a pale green fold, bare shoulders
    { g: 'cyl', c: '#e8b18d', p: [0, 1.04, 0], s: [0.135, 0.14, 0.11] },
    { g: 'cyl', c: '#17605a', p: [0, 0.955, 0], s: [0.195, 0.09, 0.165] },
    { g: 'sphere', c: '#f6f3e2', p: [0, 1.2, 0.01], s: [0.19, 0.15, 0.155] },
    { g: 'sphere', c: '#f6f3e2', p: [0, 1.32, 0], s: [0.205, 0.11, 0.13] },
    { g: 'box', c: '#b5d09f', p: [0, 1.23, 0.15], r: [-0.05, 0, 0.75], s: [0.05, 0.27, 0.03] },
    { g: 'cyl', c: '#e8b18d', p: [0, 1.45, 0.01], s: [0.055, 0.12, 0.055] },
    { g: 'sphere', c: '#e8b18d', p: [0.2, 1.35, 0], s: [0.06, 0.055, 0.06] },
    { g: 'sphere', c: '#e8b18d', p: [-0.2, 1.35, 0], s: [0.06, 0.055, 0.06] },
    { g: 'cyl', c: '#e8b18d', p: [0.295, 1.2, 0.01], r: [0, 0, 0.5], s: [0.044, 0.36, 0.044] },
    { g: 'cyl', c: '#e8b18d', p: [-0.295, 1.2, 0.01], r: [0, 0, -0.5], s: [0.044, 0.36, 0.044] },
    { g: 'cyl', c: '#e8b18d', p: [0.45, 0.94, 0.05], r: [-0.25, 0, 0.45], s: [0.038, 0.3, 0.038] },
    { g: 'cyl', c: '#e8b18d', p: [-0.45, 0.94, 0.05], r: [-0.25, 0, -0.45], s: [0.038, 0.3, 0.038] },
    { g: 'sphere', c: '#e8b18d', p: [0.52, 0.78, 0.09], s: [0.045, 0.07, 0.045] },
    { g: 'sphere', c: '#e8b18d', p: [-0.52, 0.78, 0.09], s: [0.045, 0.07, 0.045] },
    // gauze gathered on the upper arms, falling behind them
    { g: 'cyl', c: '#f4f7ea', p: [0.32, 1.17, 0], r: [0, 0, 0.5], s: [0.08, 0.12, 0.08] },
    { g: 'cyl', c: '#f4f7ea', p: [-0.32, 1.17, 0], r: [0, 0, -0.5], s: [0.08, 0.12, 0.08] },
    { g: 'leaf', c: '#dcebd8', p: [0.41, 0.87, -0.11], r: [0.3, 0, 0.12], s: [0.1, 0.68, 0.035] },
    { g: 'leaf', c: '#dcebd8', p: [-0.41, 0.87, -0.11], r: [0.3, 0, -0.12], s: [0.1, 0.68, 0.035] },
    // jade, bead and tassel on the left hip
    { g: 'sphere', c: '#d08a26', p: [0.12, 0.93, 0.19], s: [0.032, 0.032, 0.032] },
    { g: 'cyl', c: '#a5dcbb', p: [0.13, 0.82, 0.27], r: [1.25, 0, 0], s: [0.075, 0.03, 0.075] },
    { g: 'cone', c: '#f0aeb0', p: [0.14, 0.68, 0.32], s: [0.035, 0.14, 0.035] },
    // the mechanism tube across the back of the waist, geared at its right end
    { g: 'cyl', c: '#8fbf5e', p: [0, 0.98, -0.25], r: [0, 0, Math.PI / 2], s: [0.062, 0.4, 0.062] },
    { g: 'cyl', c: '#c98f38', p: [0.18, 0.98, -0.25], r: [0, 0, Math.PI / 2], s: [0.074, 0.05, 0.074] },
    { g: 'cyl', c: '#c98f38', p: [-0.13, 0.98, -0.25], r: [0, 0, Math.PI / 2], s: [0.074, 0.05, 0.074] },
    { g: 'cyl', c: '#e0a83c', p: [-0.23, 0.98, -0.25], r: [0, 0, Math.PI / 2], s: [0.1, 0.05, 0.1] },
    { g: 'box', c: '#b57c28', p: [-0.23, 0.98, -0.25], s: [0.045, 0.24, 0.05] },
    { g: 'box', c: '#b57c28', p: [-0.23, 0.98, -0.25], r: [Math.PI / 3, 0, 0], s: [0.045, 0.24, 0.05] },
    { g: 'box', c: '#b57c28', p: [-0.23, 0.98, -0.25], r: [-Math.PI / 3, 0, 0], s: [0.045, 0.24, 0.05] },
    { g: 'cyl', c: '#e0a83c', p: [-0.15, 1.08, -0.26], r: [0, 0, Math.PI / 2], s: [0.055, 0.04, 0.055] },
    // head, plum-brown hair half up: a bun with a bamboo pin, the rest long down the back
    { g: 'sphere', c: '#efbd9b', p: [0, 1.61, 0.045], s: [0.135, 0.16, 0.14] },
    { g: 'sphere', c: '#523a4a', p: [0, 1.67, -0.03], s: [0.17, 0.155, 0.17] },
    { g: 'leaf', c: '#5e4356', p: [0, 1.38, -0.19], r: [0.12, 0, 0], s: [0.19, 0.66, 0.1] },
    { g: 'leaf', c: '#765a7c', p: [0.09, 1.34, -0.21], r: [0.16, 0, 0.14], s: [0.09, 0.62, 0.08] },
    { g: 'leaf', c: '#765a7c', p: [-0.09, 1.34, -0.21], r: [0.16, 0, -0.14], s: [0.09, 0.62, 0.08] },
    { g: 'sphere', c: '#5e4356', p: [0, 1.85, -0.09], s: [0.095, 0.085, 0.095] },
    { g: 'cyl', c: '#a6cf5c', p: [0.05, 1.87, -0.09], r: [0, 0.3, -1.25], s: [0.017, 0.4, 0.017] },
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

// The traveler's ribbon: a chain of points that follows the back of the neck and always trails
// opposite the movement (art bible 3). View only: it reads positions and the game clock, so it
// holds still when the game pauses. Look values: ribbon* in config.js.
const RIB_N = 16;
// The man's: coral into ink. A figure's ribbonLook replaces it; len, width, ink name config.js keys.
const RIB_LOOK = { len: 'ribbonLen', width: 'ribbonWidth', ink: 'ribbonInk', main: ['#f0784e', '#ff5f2e'], end: '#2f3050' };
const _rc = new THREE.Color(), _ra = new THREE.Vector3(), _rb = new THREE.Vector3();
class Ribbon {
  constructor(look = RIB_LOOK) {
    this.look = look; this.main = look.main.map(C); this.end = C(look.end);
    this.g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(RIB_N * 6), 3); this.col = new THREE.BufferAttribute(new Float32Array(RIB_N * 6), 3);
    this.g.setAttribute('position', this.pos); this.g.setAttribute('color', this.col);
    const ix = []; for (let i = 0; i < RIB_N - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.g.setIndex(ix);
    this.m = new THREE.Mesh(this.g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, ...R3.figMark }));
    this.m.frustumCulled = false; R3.scene.add(this.m);
    this.P = null; this.t = 0;
  }
  // e: a figure entry {x, z, yaw, s, bob, squash}; e.vx, e.vz: treat it as moving on the spot (comparison views)
  update(e, at, t) {
    const s = e.s || 1, yaw = e.yaw || 0, sn = Math.sin(yaw), cs = Math.cos(yaw), seg = tune[this.look.len] / (RIB_N - 1);
    const ax = e.x + (at[0] * cs + at[2] * sn) * s, ay = (e.bob || 0) + at[1] * s * (e.squash || 1), az = e.z + (at[2] * cs - at[0] * sn) * s;
    if (!this.P || Math.hypot(ax - this.P[0].x, az - this.P[0].z) > 4 || t < this.t) { // first frame or a jump: lay it out behind
      this.P = []; for (let i = 0; i < RIB_N; i++) this.P.push({ x: ax - sn * seg * i * 0.5, y: Math.max(0.1, ay - seg * i * 0.86), z: az - cs * seg * i * 0.5 });
      this.t = t;
    }
    const P = this.P, dt = Math.min(t - this.t, 0.1), n = Math.ceil(dt * 60 - 1e-6), h = n ? dt / n : 0, x0 = P[0].x, y0 = P[0].y, z0 = P[0].z;
    for (let k = 1; k <= n; k++) {
      const tk = this.t + h * k, f = k / n;
      P[0].x = x0 + (ax - x0) * f; P[0].y = y0 + (ay - y0) * f; P[0].z = z0 + (az - z0) * f;
      for (let i = 1; i < RIB_N; i++) {
        // No momentum: each point sinks, drifts back on a light breeze and sways, then is pulled to the one ahead. It cannot crumple.
        const a = P[i - 1], b = P[i], wave = Math.sin(tk * 7 - i * 0.75) * 0.9 * i / RIB_N;
        b.x += (cs * wave - sn * 0.6 - (e.vx || 0)) * h; b.y -= 1.1 * h; b.z += (-sn * wave - cs * 0.6 - (e.vz || 0)) * h;
        const bx = b.x - e.x, bz = b.z - e.z, bd = Math.hypot(bx, bz), br = 0.36 * s; // stay outside the body
        if (bd < br && b.y < 1.4 * s) { const u = bd > 0.01 ? br / bd : 0; b.x = u ? e.x + bx * u : e.x - sn * br; b.z = u ? e.z + bz * u : e.z - cs * br; }
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz) || 1e-4;
        b.x = a.x + dx / l * seg; b.y = Math.max(0.08, a.y + dy / l * seg); b.z = a.z + dz / l * seg;
      }
    }
    this.t = t;
    // Drawn as a strip turned to the camera, the main colour running into the end colour, tapering like a lifted brush.
    const st = Math.round(tune.ribbonStyle), W2 = tune[this.look.width] * (st === 2 ? tune.ribbonWideMult : 1) / 2, ink = st === 3 ? tune.ribbonInkShort : tune[this.look.ink];
    for (let i = 0; i < RIB_N; i++) {
      const u = i / (RIB_N - 1), p = P[i], a = P[Math.max(0, i - 1)], b = P[Math.min(RIB_N - 1, i + 1)];
      _ra.set(b.x - a.x, b.y - a.y, b.z - a.z); _rb.copy(R3.camera.position).sub(_v.set(p.x, p.y, p.z)); _ra.cross(_rb).normalize();
      const w = W2 * (0.55 + 0.45 * Math.min(1, u * 4)) * (u > 0.75 ? 1 - (u - 0.75) / 0.25 * 0.9 : 1);
      this.pos.setXYZ(i * 2, p.x + _ra.x * w, p.y + _ra.y * w, p.z + _ra.z * w); this.pos.setXYZ(i * 2 + 1, p.x - _ra.x * w, p.y - _ra.y * w, p.z - _ra.z * w);
      const mix = Math.min(1, Math.max(0, (u - (1 - ink)) / 0.12 + 0.5)), fold = 0.9 + 0.1 * Math.sin(i * 1.3 + this.t * 3);
      _rc.copy(this.main[st === 2 ? 1 : 0]).multiplyScalar(fold).lerp(this.end, mix);
      this.col.setXYZ(i * 2, _rc.r, _rc.g, _rc.b); _rc.multiplyScalar(0.82); this.col.setXYZ(i * 2 + 1, _rc.r, _rc.g, _rc.b);
    }
    this.pos.needsUpdate = this.col.needsUpdate = true; this.m.visible = true;
  }
}

// The woman as a modeled figure (src/characters/traveler-f): one mesh with a skeleton. She is built from code while the
// title shows; until then, and if it fails, the figure of parts stands in. View only: she reads the entry's `act`.
class Hero {
  static start() {
    if (!window.TRAVELER_F || CONFIG.travelerModel.value < 1) return;
    TRAVELER_F.createCharacter({ detail: 'game', renderer: R3.renderer }).then((model) => { R3.hero = new Hero(model); }, (e) => { R3.heroFailed = String(e); console.warn('女旅人模型沒有建成，改用拼接角色：' + e); });
  }
  constructor(model) {
    this.model = model; this.t = null; this.yaw = null; this.hurt = 0; this.cast = 0; this.castAt = -9; this.dashing = false; this.pace = 1;
    model.group.traverse((o) => { if (o.isMesh) { Object.assign(o.material, R3.figMark); this.wash = o.material.uniforms.wash.value; } });
    model.group.visible = false; R3.scene.add(model.group); model.play('待機');
  }
  draw(e, t) {
    const g = this.model.group, a = e.act, dt = this.t === null || t < this.t ? 0 : Math.min(t - this.t, 0.1); if (t < this.t) this.castAt = -9; this.t = t; // a new run starts the clock again
    const want = a && a.dash !== null ? a.dash : e.yaw || 0;
    if (this.yaw === null || !a) this.yaw = want; // on show she simply stands as placed
    const turn = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)); this.yaw += turn * (1 - Math.exp(-dt * 22));
    if (a) {
      this.model.play(a.moving ? '跑步' : '待機');
      if (a.moving && a.dash === null) this.pace += (Math.min(Math.max(a.speed / tune.travelerRunSpeed, 0.5), 2) - this.pace) * (1 - Math.exp(-dt * 12));
      if (a.dash !== null && !this.dashing) this.model.play('閃避');
      else if (a.hurt > this.hurt + 0.05) this.model.play('受擊');
      else if (a.cast > this.cast + 0.02 && a.dash === null && t - this.castAt > tune.travelerCastEvery) { this.model.play('施放'); this.castAt = t; } // skills go off far more often than an arm can follow
      this.dashing = a.dash !== null; this.hurt = a.hurt; this.cast = a.cast;
    } else this.model.play('待機');
    g.position.set(e.x, 0, e.z); g.rotation.y = this.yaw; g.scale.setScalar((e.s || 1) * TRAVELER_F.scale / 1.25); g.visible = true;
    if (e.flash) this.wash.set(1, 1, 1, e.flash * 0.8); else if (e.tint) this.wash.set(...e.tint.clone().convertLinearToSRGB().toArray(), (e.tintK || 0.35) * 0.55); else this.wash.w = 0;
    this.model.update(dt, null, this.pace);
  }
}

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
    renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: !CHEAP, stencil: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  } catch (e) { R3 = { failed: String(e) }; return; }
  const touchDev = matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(CHEAP ? 0.5 : Math.min(devicePixelRatio || 1, touchDev ? 1.5 : 2));
  renderer.shadowMap.enabled = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAM.fov, W / H, 0.5, 260);
  R3 = { gl, renderer, scene, camera, geos: {}, cache: {}, t: 0 };

  // Lit, smoothly shaded: the turn from light to shade is continuous (art bible 1: no cel bands, no outlines).
  // Figures mark the stencil, and a warning's fill skips marked pixels: the fill reads as lying
  // under whoever stands in it, while its border stays on top of everything.
  const FIG = { stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp };
  R3.figMark = FIG;
  R3.lit = new THREE.MeshLambertMaterial({ color: 0xffffff, ...FIG });
  R3.glow = new THREE.MeshBasicMaterial({ color: 0xffffff, ...FIG });

  const G = R3.geos;
  G.sphere = new THREE.SphereGeometry(1, 14, 10); G.box = new THREE.BoxGeometry(1, 1, 1);
  G.cone = new THREE.ConeGeometry(1, 1, 12); G.cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
  G.flare = new THREE.CylinderGeometry(0.72, 1, 1, 14);
  // A leaf: round at the top, a point at the bottom; parts flatten it.
  G.leaf = new THREE.LatheGeometry([[0, -0.5], [0.3, -0.36], [0.68, -0.14], [0.95, 0.12], [0.9, 0.3], [0.55, 0.44], [0, 0.5]].map(v => new THREE.Vector2(v[0], v[1])), 12);
  // A slim leg in one piece, ankle to hip, unit height.
  G.leg = new THREE.LatheGeometry([[0.034, 0], [0.036, 0.1], [0.05, 0.3], [0.053, 0.4], [0.049, 0.53], [0.054, 0.62], [0.068, 0.8], [0.08, 1]].map(v => new THREE.Vector2(v[0], v[1])), 12);
  G.capsule = new THREE.CapsuleGeometry(0.5, 1, 4, 10); G.halo = new THREE.TorusGeometry(1, 0.07, 6, 36);
  G.bow = new THREE.TorusGeometry(1, 0.07, 5, 16, Math.PI); G.shoe = new THREE.TorusGeometry(1, 0.3, 6, 16, Math.PI);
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
  setTimeout(Hero.start, 200); // after the title is up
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
    R3.batches[kind] = { parts, f, ribbons: f.ribbon ? Array.from({ length: f.max }, () => new Ribbon(f.ribbonLook)) : null };
  }
  const shMat = new THREE.MeshBasicMaterial({ color: 0x241a30, transparent: true, opacity: 0.28, depthWrite: false });
  R3.shadows = new InstPool(R3.geos.disc, shMat, 420, 1);
}

// list: [{kind, x, z, yaw, s, bob, flash, tint, squash}]
function drawFigures(list, t) {
  const byKind = {};
  for (const e of list) (byKind[e.kind] || (byKind[e.kind] = [])).push(e);
  R3.shadows.begin();
  const hero = R3.hero, her = hero && (byKind.playerF || [])[0];
  if (hero) { if (her) hero.draw(her, t); else hero.model.group.visible = false; }
  for (const kind in R3.batches) {
    const B = R3.batches[kind], arr = byKind[kind] || [], n = Math.min(arr.length, B.f.max);
    const modeled = kind === 'playerF' && her; // the parts give way to the model, all but the ring of light at her feet
    for (const P of B.parts) P.mesh.count = modeled && P.spec.g !== 'halo' ? 0 : n;
    if (B.ribbons) B.ribbons.forEach((rb, i) => { if (i < n && !modeled) rb.update(arr[i], B.f.ribbon, t); else rb.m.visible = false; });
    for (let i = 0; i < n; i++) {
      const e = arr[i], s = e.s || 1, sq = e.squash || 1;
      _m.copy(trs(e.x, e.bob || 0, e.z, 0, e.yaw || 0, 0, s, s * sq, s));
      R3.shadows.add(trs(e.x, 0.03, e.z, 0, 0, 0, B.f.shadow * s, 1, B.f.shadow * s));
      if (B.f.core) R3.shadows.add(trs(e.x, 0.034, e.z, 0, 0, 0, B.f.core * s, 1, B.f.core * s)); // a darker middle under pale legs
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

// Figures turning in place, each drawn into its box [{kind, x, y, w, h}] (logical pixels) over the
// finished menu view.
function drawPortraits(boxes, t) {
  if (!R3 || R3.failed) return;
  const r = R3.renderer, cam = R3.portraitCam || (R3.portraitCam = new THREE.PerspectiveCamera(30, 1, 0.5, 260)), menuCam = R3.camera;
  const at = i => (i * 2 - 1) * 5; // apart, on open ground, so one never shows in the other's box
  R3.camera = cam; r.autoClear = false; r.setScissorTest(true);
  for (const [i, b] of boxes.entries()) {
    const x = at(i), k = VIEW.s, y = H - b.y - b.h;
    cam.aspect = b.w / b.h; cam.updateProjectionMatrix();
    cam.position.set(x, 3.6, 17.4); cam.lookAt(x, 0.95, 12);
    drawFigures(boxes.map((o, j) => ({ kind: o.kind, x: at(j), z: 12, yaw: 0.4 + t * 0.6, s: 1.25 })), t);
    r.setViewport(b.x * k, y * k, b.w * k, b.h * k); r.setScissor(b.x * k, y * k, b.w * k, b.h * k);
    r.clear(); r.render(R3.scene, cam);
  }
  R3.camera = menuCam; r.autoClear = true; r.setScissorTest(false); r.setViewport(0, 0, W * VIEW.s, H * VIEW.s);
}

function buildEffects() {
  const G = R3.geos, add = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });
  // The trigrams' own shapes are mixed over the ground, not added to it: added, they all wash out to white.
  const mix = o => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o, depthWrite: false });
  const E = R3.fx = {};
  E.sword = new InstPool(G.octa, new THREE.MeshBasicMaterial({ color: 0xffffff }), 120, 3);
  E.blade = new InstPool(G.blade, mix(0.9), 48, 3);
  const drop = () => new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x303030 });
  E.rock = new InstPool(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), 100, 3);
  E.rockRim = new InstPool(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffc247, side: THREE.BackSide }), 40, 3); // a gold edge: ours, and never an enemy's red
  E.iceBox = new InstPool(G.octa, new THREE.MeshBasicMaterial({ color: 0x6fd6ff, transparent: true, opacity: 0.5, depthWrite: false }), 200, 4);
  E.ice = new InstPool(G.octa, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }), 900, 3);
  E.chest = new InstPool(G.box, drop(), 12, 3);
  E.boostSpeed = new InstPool(G.leaf, drop(), 20, 3); E.boostMagnet = new InstPool(G.shoe, drop(), 20, 3); E.boostHaste = new InstPool(G.cone, drop(), 40, 3);
  E.ball = new InstPool(G.sphere, new THREE.MeshBasicMaterial({ color: 0xffffff }), 40, 3);
  E.gem = new InstPool(G.octa, new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x303020 }), 500, 2);
  E.pill = new InstPool(G.capsule, new THREE.MeshLambertMaterial({ color: 0xffffff }), 20, 2);
  E.spike = new InstPool(G.cone, new THREE.MeshLambertMaterial({ color: 0xffffff }), 40, 2); // 艮's ridge
  E.plate = new InstPool(G.box, new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }), 8, 3);
  E.bolt = new InstPool(G.cyl, add(0xffffff, 1), 260, 4);
  E.flame = new InstPool(G.cone, add(0xffffff, 0.9), 300, 4);
  E.arrow = new InstPool(G.octa, new THREE.MeshBasicMaterial({ color: 0xffffff }), 120, 21);
  // Enemy arrows: dark core, warning-red rim (art bible 4).
  E.arrowRim = new InstPool(G.octa, new THREE.MeshBasicMaterial({ color: 0xd8112b, side: THREE.BackSide }), 120, 20);
  E.ripple = new InstPool(new THREE.RingGeometry(0.8, 1, 24).rotateX(-Math.PI / 2), mix(0.8), 200, 2); // under whoever 坎 slowed
  E.puff = new InstPool(G.sphere, new THREE.MeshLambertMaterial({ color: 0xffffff }), 300, 2); // what a fallen enemy bursts into
  // Friendly fields fade as effects pile up; enemy warnings never do.
  E.friendly = new MeshPool(mix(0.5), 2);
  E.zone = new MeshPool(new THREE.MeshBasicMaterial({ color: 0xffffff, map: makeTex(256, paintZone), transparent: true, opacity: 0.4, depthWrite: false }), 1);
  // Enemy warnings: solid outline + countdown that closes in. Drawn over everything.
  const warn = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, depthTest: false, fog: false });
  const fill = warn(0xd8112b, 0.16);
  fill.stencilWrite = true; fill.stencilRef = 1; fill.stencilFunc = THREE.NotEqualStencilFunc;
  E.warnFill = new MeshPool(fill, 19);
  E.warnLine = new InstPool(G.flat, warn(0xffffff, 1), 900, 22);
  E.warnRing = new MeshPool(warn(0xffffff, 1), 22);
  buildGuard();
}

// 坤's shield, round the traveler: a clear amber shell, bright at its edge, with bands broken like 坤's lines. As many
// bands are lit as there is shield left. It shows through a crowd, and lies under every enemy warning.
function buildGuard() {
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false,
    uniforms: { hue: { value: new THREE.Color('#ff9a08') }, lit: { value: 3 }, fade: { value: 1 }, flash: { value: 0 }, turn: { value: 0 } },
    vertexShader: 'varying vec3 vN, vV, vP; void main() { vP = position; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform vec3 hue; uniform float lit, fade, flash, turn; varying vec3 vN, vV, vP;
      void main() {
        float edge = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2), a = 0.13 + 1.05 * edge, band = 0.0;
        for (int i = 0; i < 3; i++) if (float(i) < lit) {
          float gap = step(0.16, fract((atan(vP.x, vP.z) + turn * (mod(float(i), 2.0) < 0.5 ? 1.0 : -1.0)) / 6.28318 * 4.0));
          band = max(band, gap * smoothstep(0.075, 0.045, abs(vP.y + 0.08 - float(i) * 0.34)));
        }
        vec3 c = mix(mix(hue, vec3(1.0, 0.72, 0.22), clamp(edge * 0.4 + band * 0.8, 0.0, 1.0)), vec3(1.0, 0.92, 0.7), flash);
        gl_FragColor = vec4(c, clamp((a + band * 0.85 + flash * 0.5) * fade, 0.0, 1.0));
        #include <colorspace_fragment>
      }` });
  R3.guard = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), mat); R3.guard.renderOrder = 18; R3.guard.frustumCulled = false; R3.guard.visible = false; R3.scene.add(R3.guard);
}
function drawGuard(x, z, t, p, share) { // share: how full it is, 0 to 1
  const m = R3.guard, u = m.material.uniforms, hit = clamp(1 - (t - (p.shieldAt ?? -9)) / 0.3, 0, 1), gone = (t - (p.shieldBroke ?? -9)) / 0.45, burst = share <= 0 && gone < 1;
  m.visible = share > 0 || burst; if (!m.visible) return;
  const s = burst ? 1 + 0.7 * gone : 1 + 0.12 * hit;
  m.position.set(x, 1.2, z); m.scale.set(1.12 * s, 1.5 * s, 1.12 * s);
  u.lit.value = burst ? 3 : Math.ceil(share * 3); u.fade.value = burst ? 1 - gone : 0.75 + 0.25 * share; u.flash.value = burst ? 0.8 * (1 - gone) : hit * 0.8; u.turn.value = t * 0.9;
  if (burst) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.3, d = 1 + 1.7 * gone, k = 1 - gone * 0.6; R3.fx.plate.add(trs(x + Math.sin(a) * d, 1.1 + 2.2 * gone * (1 - gone) + (i % 2) * 0.4, z + Math.cos(a) * d, gone * 6 + i, a, gone * 4, 0.36 * k, 0.42 * k, 0.09), _c.set('#ffc247')); }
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
