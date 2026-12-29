// PROTOTYPE - NOT FOR PRODUCTION
// Question: 只靠走位、閃避和自動卦技，割草戰鬥好不好玩？過關時玩家看不看得懂「因為我這樣打，所以翻了這一爻、到了這個世界」？
// Date: 2026-12-22
// The 2D layer over the 3D view: HUD, trigram and hexagram glyphs (drawn from their line data,
// never from a font), the level-up cards, the change-line screen and the menus.
'use strict';

const INK = '#1d1a2a', PAPER = '#f6f0e0', GOLD = '#e8c66a', WARN = '#ff5a3a';
function panel(x, y, w, h, a = 0.62, c = '20,16,34') {
  ctx.fillStyle = `rgba(${c},${a})`; roundRect(x, y, w, h, 10); ctx.fill();
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function bar(x, y, w, h, k, fg, bg = 'rgba(255,255,255,0.15)') {
  ctx.fillStyle = bg; ctx.fillRect(x, y, w, h); ctx.fillStyle = fg; ctx.fillRect(x, y, w * clamp(k, 0, 1), h);
}
// Lines drawn top to bottom; bits are bottom first. flip: index of a line being turned, k 0..1.
function drawLines(x, y, w, bits, color, lh, gap, flip = -1, k = 0, glowLine = -1, colors = null) {
  const n = bits.length;
  for (let i = 0; i < n; i++) {
    const b = bits[n - 1 - i], li = n - 1 - i, yy = y + i * (lh + gap);
    let c = colors ? colors[li] : color;
    if (li === glowLine) { ctx.fillStyle = 'rgba(255,230,150,0.35)'; ctx.fillRect(x - 8, yy - 4, w + 16, lh + 8); c = '#fff2c0'; }
    ctx.fillStyle = c;
    let open = b ? 0 : 1; // 1 = broken
    if (li === flip) open = b ? k : 1 - k; // the line opens or closes
    const hole = w * 0.22 * open;
    const parts = open > 0 ? [[x, (w - hole) / 2], [x + (w + hole) / 2, (w - hole) / 2]] : [[x, w]];
    for (const [px, pw] of parts) { // a resting line is only an outline
      if (c === REST) { ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.strokeRect(px + 1, yy + 1, pw - 2, lh - 2); } else ctx.fillRect(px, yy, pw, lh);
    }
  }
}
const inkOn = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return 0.3 * r + 0.59 * g + 0.11 * b > 125 ? INK : '#fff8e8'; }; // dark lines on a light tile
function drawTrigram(cx, cy, size, key, color) {
  const lh = size * 0.18, gap = size * 0.14, w = size;
  drawLines(cx - w / 2, cy - (3 * lh + 2 * gap) / 2, w, TRIGRAMS[key].bits, color || TRIGRAMS[key].color, lh, gap);
}
const REST = '#8f88a8';
// A line's colour by its brightness: dull while unlit, gold at full.
function yaoColor(r) {
  if (r.rest) return REST;
  const k = clamp(r.score, 0, 1), mix = (a, b) => Math.round(a + (b - a) * k);
  return `rgb(${mix(128, 255)},${mix(122, 222)},${mix(146, 120)})`;
}
function drawHexagram(cx, cy, size, bits, color, flip = -1, k = 0, glow = -1, colors = null) {
  const lh = size * 0.1, gap = size * 0.07, w = size;
  drawLines(cx - w / 2, cy - (6 * lh + 5 * gap) / 2, w, bits, color, lh, gap, flip, k, glow, colors);
}
function wrap(s, maxW, size) {
  ctx.font = `${size}px ${FONT}`;
  const out = []; let line = '';
  for (const ch of s.match(/[0-9.]+%?|[\s\S]/gu) || []) { // a number is never cut in two
    if (ctx.measureText(line + ch).width > maxW && line) {
      if ('，。、；：）」'.includes(ch)) { line += ch; out.push(line); line = ''; continue; }
      out.push(line); line = ch;
    } else line += ch;
  }
  if (line) out.push(line);
  return out;
}
function para(s, x, y, maxW, size, color, lh = 1.45, align = 'left') {
  const lines = wrap(s, maxW, size);
  lines.forEach((l, i) => text(l, align === 'center' ? x + maxW / 2 : x, y + i * size * lh, size, color, align));
  return y + lines.length * size * lh;
}
// Diamond pip for dodge charges (drawn, not a font symbol).
function diamond(x, y, r, fill, stroke) {
  ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.75, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.75, y); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}
function project(x, y, z) {
  if (!R3 || R3.failed) return null;
  const v = new THREE.Vector3(x, y, z).project(R3.camera);
  if (v.z > 1) return null;
  return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H };
}
const fmtTime = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ---- In-play HUD --------------------------------------------------------------------------
function drawHud() {
  const p = state.player, U = UIS;
  // Left: life, shield, dodges, level.
  panel(12, 14, 300 * U, 104 * U);
  text(`生命 ${Math.ceil(p.hp)}/${Math.round(p.maxHp)}`, 26, 32 * U, 17 * U, PAPER, 'left');
  bar(26, 44 * U, 270 * U, 14 * U, p.hp / p.maxHp, p.hp / p.maxHp < 0.3 ? '#ff6a4a' : '#7ee08a');
  if (p.shield > 0 || br('kun_shield')) {
    const cap = shieldCap();
    bar(26, 60 * U, 270 * U * Math.min(1, cap / p.maxHp), 6 * U, p.shield / cap, '#cbbca4', 'rgba(255,255,255,0.08)');
  }
  text('閃避', 26, 84 * U, 17 * U, PAPER, 'left');
  for (let i = 0; i < dodgeMax(); i++) {
    const x = 80 * U + i * 26 * U, y = 84 * U, full = i < p.charges;
    diamond(x, y, 10 * U, full ? '#9fe8ff' : null, full ? '#e8fbff' : 'rgba(255,255,255,0.4)');
    if (i === p.charges) { const k = p.rech / tune.dodgeRecharge; ctx.save(); ctx.beginPath(); ctx.rect(x - 9 * U, y + 10 * U - 20 * U * k, 18 * U, 20 * U * k); ctx.clip(); diamond(x, y, 10 * U, 'rgba(159,232,255,0.45)'); ctx.restore(); }
  }
  if (state.lawOn) text('天行健', 26, 106 * U, 16 * U, '#ffe7a0', 'left');
  drawArtifactHud(12, 14 + 104 * U + 8, 76 * U, 88 * U, U);
  // What the run's drops add up to, each with its own mark.
  BOOST_ORDER.forEach((k, i) => {
    const B = BOOSTS[k], n = state.boosts[k], x = 12, y = 14 + 104 * U + 8 + 88 * U + 6 + i * 26 * U; if (!n) return;
    panel(x, y, 108 * U, 23 * U, 0.55); drawBoostIcon(x + 14 * U, y + 11.5 * U, 7 * U, k);
    text(`${B.word} +${Math.round(boost(k) * 100)}%`, x + 27 * U, y + 12 * U, 13 * U, B.color, 'left');
  });
  // Centre: time or guardian.
  if (state.phase === 'horde') {
    panel(W / 2 - 90, 12, 180, 52 * U);
    text(fmtTime(tune.stageTime - state.stageT), W / 2, 30 * U, 28 * U, PAPER);
    text(`第 ${state.stage} 關 · 撐到守衛登場`, W / 2, 52 * U, 15 * U, '#d8d0e8');
  } else {
    const b = state.enemies.find(e => e.id === state.bossId);
    panel(W / 2 - 230, 12, 460, 52 * U);
    text(b ? '守衛 巡天者' : '守衛已倒下', W / 2, 28 * U, 19 * U, b ? '#ffd8a0' : '#b8f0c0');
    bar(W / 2 - 210, 42 * U, 420, 12 * U, b ? b.hp / b.maxHp : 0, '#ff8a4a');
  }
  // Right: the current hexagram.
  const hx = W - 108;
  panel(W - 200, 14, 188, 118 * U);
  const yr = yaoRows(), yb = brightest(yr);
  drawHexagram(hx - 54, 68 * U, 54, state.hex, PAPER, -1, 0, yb && yb.score > 0 && state.stageT > 5 ? yb.line : -1, yr.map(r => state.totalTime - state.lineAt[r.line] < 0.25 ? '#ffffff' : yaoColor(r))); // lit by how you fight; a line flares white as you do its deed
  text('本卦', hx + 30, 34 * U, 15 * U, '#c8c0d8');
  text(hexName(state.hex), hx + 30, 60 * U, 18 * U, PAPER);
  text(state.world.name, hx + 30, 86 * U, 15 * U, '#e8dcb0');
  if (touchMode) { // pause button for touch
    panel(W - 270, 16, 56, 56, 0.6);
    ctx.fillStyle = PAPER; ctx.fillRect(W - 252, 30, 7, 28); ctx.fillRect(W - 238, 30, 7, 28);
  }
  // Bottom centre: the four trigram slots.
  const n = tune.maxSlots, sw = 70 * U, gap = 10, x0 = W / 2 - (n * sw + (n - 1) * gap) / 2, y0 = H - sw - 14;
  for (let i = 0; i < n; i++) {
    const s = state.skills[i], x = x0 + i * (sw + gap);
    panel(x, y0, sw, sw, 0.55);
    if (!s) { ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; roundRect(x + 6, y0 + 6, sw - 12, sw - 12, 8); ctx.stroke(); continue; }
    const T = TRIGRAMS[s.key];
    if (s.fused) { drawHexagram(x + sw / 2, y0 + sw * 0.37, sw * 0.46, state.fused.bits, T.color); text(state.fused.name, x + sw / 2, y0 + sw * 0.82, 15 * U, '#ffd860'); }
    else { drawTrigram(x + sw / 2, y0 + sw * 0.36, sw * 0.5, s.key); text(`${T.ch} ${s.lv}`, x + sw / 2, y0 + sw * 0.8, 16 * U, PAPER); }
    if (s.cdMax) { // the cooldown sweeps closed
      const k = clamp(s.cd / s.cdMax, 0, 1);
      if (k > 0) { ctx.fillStyle = 'rgba(10,8,20,0.5)'; ctx.beginPath(); ctx.moveTo(x + sw / 2, y0 + sw / 2); ctx.arc(x + sw / 2, y0 + sw / 2, sw * 0.46, -Math.PI / 2, -Math.PI / 2 + k * TAU); ctx.closePath(); ctx.fill(); }
    }
    const vk = s.volleyAt === undefined ? 0 : clamp(1 - (state.t - s.volleyAt) / 0.4, 0, 1); // lit when a volley cast it
    if (vk > 0) { ctx.fillStyle = `rgba(255,224,138,${0.5 * vk})`; roundRect(x, y0, sw, sw, 10); ctx.fill(); }
    ctx.strokeStyle = vk > 0 || s.fused ? '#ffe08a' : T.color; ctx.lineWidth = (s.fused ? 3 : 2) + 3 * vk; roundRect(x + 1, y0 + 1, sw - 2, sw - 2, 10); ctx.stroke();
  }
  { // Experience: a wide bar over the skill slots, with the level and the numbers. It glows as you gain.
    const w = Math.max(n * sw + (n - 1) * gap, 420 * U), x = W / 2 - w / 2, h = 13 * U, y = y0 - h - 12 * U, glow = clamp(1 - (state.t - (state.xpAt ?? -9)) / 0.35, 0, 1);
    panel(x - 64 * U, y - 6 * U, w + 128 * U, h + 12 * U, 0.55);
    bar(x, y, w, h, state.xp / state.need, glow > 0 ? '#ffd98a' : '#f2b84b', 'rgba(255,255,255,0.16)');
    ctx.strokeStyle = `rgba(255,236,180,${0.35 + 0.6 * glow})`; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
    text(`Lv ${state.level}`, x - 32 * U, y + h / 2, 17 * U, GOLD);
    text(`${Math.floor(state.xp)}/${state.need}`, x + w + 32 * U, y + h / 2, 14 * U, PAPER);
  }
  // Opening banner: 世界名｜當地法則｜可行動作.
  const bt = state.banner;
  if (bt < 8) {
    const a = bt < 7 ? 1 : 8 - bt;
    ctx.globalAlpha = a;
    const w = 1000;
    panel(W / 2 - w / 2, 150, w, 96 * U, 0.72);
    text(`${state.world.name}｜${hexName(state.hex)}`, W / 2, 176 * U, 24 * U, GOLD);
    para(state.world.lawText, W / 2 - w / 2 + 30, 204 * U, w - 60, 17 * U, PAPER, 1.4, 'center');
    text(touchMode ? state.world.touchAct : state.world.act, W / 2, 236 * U, 18 * U, '#bfe8ff');
    if (state.stage > 1 && state.world.opening) text(`開場：${state.world.opening}`, W / 2, 262 * U, 16 * U, '#ffd0b0');
    ctx.globalAlpha = 1;
  } else {
    text(state.world.lawText.split('：')[0], W / 2, 80 * U, 15 * U, '#e8dcb0');
  }
  // Toasts.
  let ty = bt < 8 ? 300 * U : 130 * U;
  for (const t of state.toasts) {
    const a = Math.min(1, (t.dur - t.t) * 3);
    ctx.globalAlpha = a;
    const c = t.kind === 'link' ? '#e8c8ff' : t.kind === 'warn' ? '#ffb090' : t.kind === 'good' ? '#b8f0c8' : t.kind === 'law' ? '#bfe8ff' : PAPER;
    const size = (t.kind === 'link' && t.dur > 3 ? 22 : 18) * U;
    ctx.font = `${size}px ${FONT}`; const w = ctx.measureText(t.text).width + 34;
    panel(W / 2 - w / 2, ty - size * 0.85, w, size * 1.7, 0.6);
    text(t.text, W / 2, ty, size, c);
    ty += size * 1.9; ctx.globalAlpha = 1;
  }
  // Damage numbers: a critical is larger, gold, and stays longer.
  for (const f of state.nums) {
    const s = project(f.x + f.side, 1.8 + f.t * 2.4, f.z); if (!s) continue;
    const k = f.t / f.dur;
    ctx.globalAlpha = Math.min(1, 2 * (1 - k)); text(String(f.v), s.x, s.y, (f.crit ? 26 + 10 * Math.max(0, 1 - k * 4) : 16) * U, f.crit ? '#ffd860' : '#fdf6e6'); ctx.globalAlpha = 1;
  }
  if (state.combo >= 10 && state.totalTime - state.comboAt < tune.comboGap) { // the streak, popping at each kill
    const since = state.totalTime - state.comboAt, pop = Math.max(0, 1 - since / 0.15), x = W - 106, y = 176 * U;
    ctx.globalAlpha = Math.min(1, (tune.comboGap - since) * 2);
    text(String(state.combo), x, y, (38 + Math.min(22, state.combo / 20) + 7 * pop) * U, state.combo >= 200 ? '#ff9a5a' : state.combo >= 50 ? '#ffd860' : PAPER);
    text('連殺', x, y + 36 * U, 16 * U, '#e8dcb0'); bar(x - 45 * U, y + 50 * U, 90 * U, 4 * U, 1 - since / tune.comboGap, '#ffd860'); ctx.globalAlpha = 1;
  }
  const far = state.chests.map(c => ({ x: c.x, z: c.z, word: '寶箱', c: '#ffd860' }));
  if (p.hp < p.maxHp * 0.7) for (const q of state.pills) if (!q.fly) far.push({ x: q.x, z: q.z, word: '回復丹', c: '#ff9a8a' }); // hurt: where the pill lies
  if (state.prize) { // the prize: its seconds over it, or an arrow to it
    const q = state.prize, left = Math.ceil(q.dur - q.t), at = project(q.x, 3, q.z); far.push({ x: q.x, z: q.z, word: `搶奪點 ${left} 秒`, c: '#e0b0ff' });
    if (at && at.x > 60 && at.x < W - 60 && at.y > 0 && at.y < H - 60) text(`搶奪點 ${left}`, at.x, Math.max(at.y, 92 * U), 24 * U, left <= 3 && state.t * 4 % 2 < 1 ? '#ffffff' : '#e0b0ff');
  }
  for (const c of far) { // an arrow at the edge toward what is out of sight
    const p2 = project(c.x, 0.5, c.z); if (p2 && p2.x > 60 && p2.x < W - 60 && p2.y > 60 && p2.y < H - 60) continue;
    const a = Math.atan2(c.z - p.z, c.x - p.x), x = W / 2 + Math.cos(a) * 330, y = H / 2 + Math.sin(a) * 210;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = c.c; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(24, 0); ctx.lineTo(-12, 16); ctx.lineTo(-4, 0); ctx.lineTo(-12, -16); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
    text(c.word, x, y + 30, 15 * U, c.c);
  }
  if (state.shout) { // the deed just done, called out over the field
    const S = state.shout, k = (state.totalTime - S.t) / 0.95;
    if (k < 1) { const pop = 1 + 0.5 * Math.max(0, 1 - k * 7); ctx.globalAlpha = Math.min(1, (1 - k) * 3); text(YAO_RECORD[S.line].shout, W / 2, 212 * Math.min(U, 1.15), 42 * U * pop, ['#9fe8c8', '#ffd860', '#ff9a6a', '#9fe8ff', '#f4e0a0', '#ff8a8a'][S.line]); ctx.globalAlpha = 1; }
  }
  // Hurt and dodge flashes at the edges.
  if (state.hurtFlash > 0) edgeGlow(`rgba(255,40,30,${0.45 * state.hurtFlash})`);
  if (state.dodgeFlash > 0) edgeGlow(`rgba(160,230,255,${0.3 * state.dodgeFlash})`);
  if (canDodgeNow()) { // the moment a dodge would count: say so over the traveler
    const at = project(p.x, 2.6, p.z), beat = 1 + 0.12 * Math.sin(state.t * 30);
    if (at) text('閃！', at.x, at.y - 14 * U, 34 * U * beat, '#9fe8ff');
  }
  if (touchMode) drawTouch();
}
const canDodgeNow = () => state.player.charges >= 1 && state.player.dash <= 0 && dangerZones().length > 0;
// The artifact, drawn: 古鏡 a round mirror, 銅印 a square seal with its knob.
function drawArtifactIcon(cx, cy, s, key) {
  const A = ARTIFACTS[key];
  ctx.lineWidth = Math.max(2, s * 0.09); ctx.strokeStyle = A.color; ctx.fillStyle = A.deep;
  if (key === 'mirror') {
    ctx.beginPath(); ctx.arc(cx, cy, s * 0.5, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = A.color; ctx.globalAlpha *= 0.55; ctx.beginPath(); ctx.arc(cx, cy, s * 0.32, 0, TAU); ctx.fill(); ctx.globalAlpha /= 0.55;
    ctx.strokeStyle = '#f4fbff'; ctx.lineWidth = Math.max(2, s * 0.07); ctx.beginPath(); ctx.moveTo(cx - s * 0.16, cy + s * 0.04); ctx.lineTo(cx + s * 0.06, cy - s * 0.18); ctx.stroke();
  } else {
    roundRect(cx - s * 0.16, cy - s * 0.52, s * 0.32, s * 0.34, s * 0.1); ctx.fill(); ctx.stroke();
    roundRect(cx - s * 0.44, cy - s * 0.18, s * 0.88, s * 0.62, s * 0.08); ctx.fill(); ctx.stroke();
    ctx.lineWidth = Math.max(2, s * 0.06); ctx.strokeRect(cx - s * 0.26, cy - s * 0.02, s * 0.52, s * 0.3);
  }
}
// Its place in the HUD. The ring outside fills as the action is done, and pulses while a volley is
// held; during the wait the icon goes dark and the ring runs down.
function drawArtifactHud(x, y, w, h, U) {
  const a = state.art, A = ARTIFACTS[a.key], off = tune.volley !== 'on', waiting = a.wait > 0, cx = x + w / 2, cy = y + w * 0.47, r = w * 0.38;
  panel(x, y, w, h);
  ctx.globalAlpha = off || waiting ? 0.3 : 1; drawArtifactIcon(cx, cy, w * 0.42, a.key); ctx.globalAlpha = 1;
  const arc = (k, c, lw) => { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(k, 0, 1)); ctx.stroke(); };
  arc(1, 'rgba(255,255,255,0.18)', 5 * U);
  if (!off) {
    if (waiting) arc(a.wait / tune.volleyWait, 'rgba(190,184,210,0.55)', 5 * U);
    else if (a.held) arc(1, '#ffe08a', (6 + 2 * Math.sin(state.t * 12)) * U);
    else if (a.key === 'seal') arc(a.t / tune.sealStand, '#ffe08a', 5 * U);
    else if (state.player.charges >= 1 && dangerZones().length) arc(1, '#9fe8ff', 5 * U); // a dodge now would set it off
  }
  text(off ? '齊發關閉' : waiting ? `等待 ${Math.ceil(a.wait)}` : a.held ? '待發' : A.name, cx, y + h - 11 * U, 13 * U, off || waiting ? '#a8a0b8' : a.held ? '#ffe08a' : PAPER);
}
function drawBoostIcon(cx, cy, r, kind) { // 疾風羽 an arrow, 聚靈石 a horseshoe magnet, 流光沙 an hourglass
  ctx.fillStyle = ctx.strokeStyle = BOOSTS[kind].color; ctx.lineWidth = Math.max(2, r * 0.45); ctx.beginPath();
  if (kind === 'speed') { ctx.moveTo(cx - r, cy - r * 0.8); ctx.lineTo(cx + r, cy); ctx.lineTo(cx - r, cy + r * 0.8); ctx.lineTo(cx - r * 0.4, cy); ctx.closePath(); ctx.fill(); }
  else if (kind === 'magnet') { ctx.moveTo(cx - r * 0.7, cy + r); ctx.lineTo(cx - r * 0.7, cy); ctx.arc(cx, cy, r * 0.7, Math.PI, 0); ctx.lineTo(cx + r * 0.7, cy + r); ctx.stroke(); }
  else { ctx.moveTo(cx - r * 0.8, cy - r); ctx.lineTo(cx + r * 0.8, cy - r); ctx.lineTo(cx - r * 0.8, cy + r); ctx.lineTo(cx + r * 0.8, cy + r); ctx.closePath(); ctx.fill(); }
}
function edgeGlow(c) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, c); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function drawTouch() {
  const T = touch;
  if (T.stick) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(T.stick.ox, T.stick.oy, 70, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(T.stick.ox + T.stick.dx * 70, T.stick.oy + T.stick.dy * 70, 30, 0, TAU); ctx.fill();
  }
  const b = DODGE_BTN, p = state.player;
  ctx.fillStyle = 'rgba(120,200,255,0.18)'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
  const now = canDodgeNow(); if (now) { ctx.fillStyle = 'rgba(159,232,255,0.55)'; ctx.fill(); }
  ctx.strokeStyle = now ? '#ffffff' : 'rgba(200,240,255,0.7)'; ctx.lineWidth = now ? 7 : 3; ctx.stroke();
  text('閃避', b.x, b.y - 8, 24, PAPER);
  const nd = dodgeMax();
  for (let i = 0; i < nd; i++) diamond(b.x - 14 * (nd - 1) + i * 28, b.y + 26, 9, i < p.charges ? '#9fe8ff' : null, 'rgba(230,250,255,0.8)');
}

// ---- Cards --------------------------------------------------------------------------------
// {key} is that config.js value, {%key} the same as a percentage: a card always says what the fight uses.
const fillText = (s, grown = 1, key = '') => s.replace('{cd}', () => (Math.round((state && state.skills ? cdOf(key) : tune[(key === 'xun' ? 'xunFly' : key) + 'Cd'] / tune.castRate) * 10) / 10)).replace(/\{([%*]?)(\w+)\}/g, (_, p, k) => p === '%' ? `${Math.round(tune[k] * 1000) / 10}%` : String(p ? Math.round(tune[k] * grown * 10) / 10 : tune[k]));
const MORE_WORD = { qian: '劍氣', xun: '飛刃', gen: '地裂', zhen: '落雷', li: '火球' }; // what a few levels add one of
const AREA_WORD = { qian: '寬度', gen: '長度' }; // what a level widens, where it is not a circle
function cardText(c) {
  const T = TRIGRAMS[c.key];
  if (c.type === 'new') return { tag: '新卦', what: fillText(T.what), when: fillText(T.when, 1, c.key), limit: fillText(T.limit), name: `${T.ch} · ${T.skill}`, sub: 'Lv 1' };
  if (c.type === 'up') {
    const s = skill(c.key), nl = s.lv + 1, dmg = lv => Math.round(100 * lvMul({ lv })), area = lv => Math.round(100 * lvArea({ lv }));
    return { tag: '升級', what: `傷害 ${dmg(s.lv)}% → ${dmg(nl)}%，${AREA_WORD[c.key] || '範圍'} ${area(s.lv)}% → ${area(nl)}%${MORE_WORD[c.key] && manyOf({ lv: nl }) > manyOf(s) ? `；每次多一${{ qian: '道', gen: '處', zhen: '道' }[c.key] || '枚'}${MORE_WORD[c.key]}，打不同的敵人` : ''}`, when: '立即生效', limit: nl < tune.maxLevel ? `下一級（Lv ${nl + 1}）可選一項強化` : '已是最高等級', name: `${T.ch} · ${T.skill}`, sub: `Lv ${s.lv} → ${nl}` };
  }
  if (c.type === 'branch') {
    const b = BRANCHES[c.key].find(b => b.id === c.id), lv = skill(c.key).lv;
    return { tag: '強化', what: fillText(b.what, lvArea({ lv })), when: fillText(b.when), limit: fillText(b.limit), name: `${T.ch} · ${b.name}`, sub: `${T.skill}　Lv ${lv} → ${lv + 1}` };
  }
  if (c.type === 'fuse') { const F = fusionOf(state.art.key, c.key); return { tag: '融合', what: `${fillText(F.what)}${c.key === 'dui' ? '' : `。${T.skill}傷害 ${tune.fuseDmg} 倍`}`, when: `${T.ch}・${T.skill}命中時；道器照常齊發`, limit: `${fillText(F.limit)}；每局只能融合一次`, name: `本命卦 ${hexName(F.bits)}`, sub: `${ARTIFACTS[state.art.key].name} ＋ ${T.ch}・${T.skill}` }; }
  return { tag: '回復', what: '回復 30 點生命', when: '立即', limit: '不超過上限', name: '養息', sub: '' };
}
// What a card would do together with a trigram already held (GDD ch.03 連動標示), or ''. Only what the rules really
// do: evidence/volley-check.js casts every pair named here.
function linkHint(c) {
  const own = state.skills.map(s => s.key).filter(k => k !== c.key), they = `你有${own.map(k => TRIGRAMS[k].ch).join('、')}，${own.length > 1 ? '它們' : '它'}`, sure = `每第 ${tune.qianSureEvery} 次劍氣必定暴擊，會引來落雷`;
  if (!own.length) return '';
  if (c.type === 'branch') {
    if (c.id === 'li_ignite') return own.join() === 'zhen' ? '你有震，落雷也會點火' : `${they}打中也會點火`;
    if (c.id === 'zhen_crit') return own.includes('qian') ? `你有乾，${sure}` : `${they}暴擊也會引來落雷`;
    if (c.id === 'qian_crit' && br('zhen_crit')) return '你有震的「雷鳴」，暴擊變多，追加的落雷也變多';
    if (c.id === 'zhen_dodge' && br('xun_dodge')) return '你有巽的「無形」，多一格閃避，就多一次引雷的機會';
    if (c.id === 'xun_dodge' && br('zhen_dodge')) return '你有震的「驚動」，多一格閃避，就多一次引雷的機會';
    if (c.id === 'dui_share') return `${they}打中水澤裡的敵人，會多傳一些傷害給另一隻`;
  }
  if (c.type !== 'new') return '';
  if (br('li_ignite')) return c.key === 'zhen' ? '你有離的「附火」，落雷也會點火' : '你有離的「附火」，這招打中也會點火';
  if (br('zhen_crit')) return `你有震的「雷鳴」，${c.key === 'qian' ? sure : '這招暴擊也會引來落雷'}`;
  if (has('dui')) return '你有兌，這招打中水澤裡的敵人，傷害會傳給另一隻';
  return c.key === 'dui' ? `${they}打中水澤裡的敵人，傷害會傳給另一隻` : '';
}
function drawCard(x, y, w, h, c, sel, U) {
  const T = c.key ? TRIGRAMS[c.key] : { color: '#9fe8a0', hex: '#2a6a3a' };
  ctx.fillStyle = 'rgba(28,22,44,0.94)'; roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = sel ? '#fff2c0' : T.color; ctx.lineWidth = sel ? 5 : 2; roundRect(x, y, w, h, 14); ctx.stroke();
  ctx.fillStyle = T.hex; roundRect(x + 8, y + 8, w - 16, 64 * U, 10); ctx.fill();
  if (c.type === 'fuse') { drawHexagram(x + 46 * U, y + 8 + 32 * U, 46 * U, fusionOf(state.art.key, c.key).bits, inkOn(T.hex)); ctx.strokeStyle = '#ffd860'; ctx.lineWidth = 3 + 2 * Math.sin(uiT * 5); roundRect(x - 5, y - 5, w + 10, h + 10, 17); ctx.stroke(); }
  else if (c.key) drawTrigram(x + 52 * U, y + 8 + 32 * U, 46 * U, c.key, inkOn(T.hex));
  const t = cardText(c);
  ctx.font = `${20 * U}px ${FONT}`; const tagW = ctx.measureText(t.tag).width + 24 * U; // on its own dark plate: some tiles are light
  ctx.fillStyle = 'rgba(28,22,44,0.8)'; roundRect(x + w - 18 - tagW, y + 8 + 14 * U, tagW, 36 * U, 8); ctx.fill();
  text(t.tag, x + w - 18 - tagW / 2, y + 8 + 32 * U, 20 * U, '#fff8e8');
  const tx = x + 18, tw = w - 36, hint = linkHint(c); let yy = y + 96 * U, fs = 17 * U;
  const tall = f => [t.what, t.when, t.limit].reduce((a, b) => a + f * 1.35 + wrap(b, tw, f).length * f * 1.38 + 6 * U, 0) + (hint ? wrap(hint, tw - 20, f).length * f * 1.35 + f * 1.4 + 16 * U : 0);
  while (fs > 12 * U && 84 * U + tall(fs) > h - 66 * U) fs -= 0.5 * U; // a long card is set smaller, never over its name
  const row = (label, body, col) => { text(label, tx, yy, 15 * U, '#c8b8e8', 'left'); yy += fs * 1.35; yy = para(body, tx, yy, tw, fs, col || PAPER, 1.38) + 6 * U; };
  row('會發生什麼', t.what); row('觸發條件', t.when); row('限制', t.limit, '#e8dcc8');
  if (hint) { // it works together with what you hold: a gold plate under the rest
    const n = wrap(hint, tw - 20, fs).length, ph = n * fs * 1.35 + fs * 1.4 + 12 * U, py = yy - fs * 0.5;
    ctx.fillStyle = 'rgba(232,198,106,0.16)'; roundRect(tx - 6, py, tw + 12, ph, 9); ctx.fill(); ctx.strokeStyle = '#ffd860'; ctx.lineWidth = 2; roundRect(tx - 6, py, tw + 12, ph, 9); ctx.stroke();
    text('連動', tx + 6, py + fs * 0.95, fs * 0.95, '#ffd860', 'left'); para(hint, tx + 6, py + fs * 2.2, tw - 20, fs, '#fff2c0', 1.35);
  }
  text(t.name, x + w / 2, y + h - 46 * U, 24 * U, T.color);
  if (t.sub) text(t.sub, x + w / 2, y + h - 18 * U, 15 * U, '#d0c8e0');
}
function cardBoxes(n) {
  const U = UIS, w = Math.min(380, (W - 80) / n - 20) * (U > 1 ? 1.05 : 1), h = Math.min(H - 150, 470 * U), gap = 24;
  const x0 = W / 2 - (n * w + (n - 1) * gap) / 2, y = 110;
  return Array.from({ length: n }, (_, i) => ({ x: x0 + i * (w + gap), y, w, h }));
}
const REROLL_BTN = { x: 1280 - 262, y: 20, w: 238, h: 72 };
const canReroll = L => !state.tut && state.rerolls > 0 && L.cards.fresh > 0; // the lesson deals its own
function drawLevelUp(L) {
  ctx.fillStyle = 'rgba(10,8,20,0.55)'; ctx.fillRect(0, 0, W, H);
  text(`升級到 Lv ${state.level - state.pending + 1}，選一項`, W / 2, 62, 30 * UIS, GOLD);
  const boxes = cardBoxes(L.cards.length);
  L.cards.forEach((c, i) => drawCard(boxes[i].x, boxes[i].y, boxes[i].w, boxes[i].h, c, i === L.sel, UIS));
  text(touchMode ? '點一張卡選取' : '← → 選擇，Enter／空白鍵確定，或按 1 2 3', W / 2, H - 22, 17 * UIS, '#d8d0e8');
  if (state.tut) return;
  const b = REROLL_BTN, on = canReroll(L); // all three at once; it says how many are left, and goes dull when it can do nothing
  ctx.fillStyle = 'rgba(28,22,44,0.96)'; roundRect(b.x, b.y, b.w, b.h, 12); ctx.fill(); ctx.strokeStyle = on ? GOLD : '#6a6288'; ctx.lineWidth = on ? 3 : 2; roundRect(b.x, b.y, b.w, b.h, 12); ctx.stroke();
  text(touchMode ? '重抽三張' : '重抽三張（R）', b.x + b.w / 2, b.y + 25, 23, on ? PAPER : '#8f88a8'); text(state.rerolls > 0 && !on ? '沒有別的卡可換' : `這局還剩 ${state.rerolls} 次`, b.x + b.w / 2, b.y + 53, 17, on ? '#ffe08a' : '#8f88a8');
}

// ---- The chest ----------------------------------------------------------------------------
const chestAt = i => 0.9 + i * 0.4; // s when the i-th prize stops turning
function drawChest(C) {
  const n = C.got.length, t = C.t, U = Math.min(UIS, 1.15), open = clamp((t - 0.3) / 0.4, 0, 1), cx = W / 2, cy = 256;
  ctx.fillStyle = 'rgba(10,8,20,0.72)'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 300); g.addColorStop(0, `rgba(255,216,96,${0.55 * open})`); g.addColorStop(1, 'rgba(255,216,96,0)'); ctx.fillStyle = g; ctx.fillRect(cx - 320, 0, 640, 540);
  ctx.lineWidth = 5; ctx.strokeStyle = '#ffd860';
  ctx.fillStyle = '#8a3f1e'; roundRect(cx - 80, cy - 10, 160, 88, 10); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.translate(cx - 84, cy - 12); ctx.rotate(-0.75 * open); ctx.fillStyle = '#b5622c'; roundRect(0, -46, 168, 46, 14); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.fillStyle = '#ffd860'; ctx.fillRect(cx - 14, cy + 8, 28, 30);
  text(`寶箱：${n} 項升級`, cx, 44, 34, GOLD);
  const w = Math.min(232, (W - 60) / n - 14), h = 236, x0 = cx - (n * w + (n - 1) * 14) / 2, y = 366;
  C.got.forEach((c, i) => {
    const x = x0 + i * (w + 14), done = i < C.shown, k = done ? c.key : TRIGRAM_ORDER[Math.floor(t * 16 + i * 3) % 8], T = TRIGRAMS[k] || { color: '#9fe8a0', hex: '#2a6a3a' };
    ctx.fillStyle = 'rgba(28,22,44,0.95)'; roundRect(x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = done ? '#fff2c0' : '#6a6288'; ctx.lineWidth = done ? 4 : 2; roundRect(x, y, w, h, 12); ctx.stroke();
    ctx.fillStyle = T.hex; roundRect(x + 8, y + 8, w - 16, 66, 8); ctx.fill();
    if (k) drawTrigram(x + w / 2, y + 41, 46, k, inkOn(T.hex));
    if (!done) return;
    text(c.text.name, x + w / 2, y + 100, 21, T.color); if (c.text.sub) text(c.text.sub, x + w / 2, y + 126, 14, '#d0c8e0');
    para(c.text.what, x + 12, y + 154, w - 24, 15 * U, PAPER, 1.35);
  });
  if (C.shown >= n) text(touchMode ? '點一下繼續' : 'Enter／空白鍵／點擊 繼續', cx, H - 40, 22, GOLD);
}

// ---- The record's buttons, on whichever screen has them, and the word after a tap ------------------
function drawExport() {
  for (const b of exportBtns()) {
    ctx.fillStyle = 'rgba(28,22,44,0.92)'; roundRect(b.x, b.y, b.w, b.h, 12); ctx.fill(); ctx.strokeStyle = '#9fc4e8'; ctx.lineWidth = 2; roundRect(b.x, b.y, b.w, b.h, 12); ctx.stroke();
    text(b.label + (touchMode ? '' : `（${b.key}）`), b.x + b.w / 2, b.y + b.h / 2, 20, PAPER);
  }
  if (exportNoteT > 0) { ctx.font = `20px ${FONT}`; const w = ctx.measureText(exportNote).width + 50; panel(W / 2 - w / 2, H - 110, w, 44, 0.9); text(exportNote, W / 2, H - 88, 20, '#bfe8ff'); }
}

// ---- Menus --------------------------------------------------------------------------------
function drawFsBtn(hintY) { // the full-screen button, or the line that stands in for it
  if (FS_OK) {
    const b = fsBtn();
    ctx.fillStyle = 'rgba(28,22,44,0.92)'; roundRect(b.x, b.y, b.w, b.h, 12); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; roundRect(b.x, b.y, b.w, b.h, 12); ctx.stroke();
    text((fsOn() ? '離開全螢幕' : '全螢幕') + (touchMode ? '' : '（F）'), b.x + b.w / 2, b.y + b.h / 2, 22, PAPER);
  } else if (FS_HINT) text(FS_HINT, W / 2, hintY, 20, '#bfe8ff');
}
function drawTitle() {
  ctx.fillStyle = 'rgba(16,12,30,0.45)'; ctx.fillRect(0, 0, W, H);
  drawHexagram(W / 2, 150, 120, [1, 1, 1, 1, 1, 1], 'rgba(255,240,200,0.9)');
  text('天衍四九', W / 2, 300, 92, '#fff4d0');
  text('Aetherweave: The Fiftieth', W / 2, 368, 28, '#e8dcb0');
  text('天衍四九，逆命為一。', W / 2, 414, 24, '#d8d0f0');
  const lines = touchMode ? ['左半螢幕拖曳：移動', '右下按鈕：閃避（前 0.3 秒無敵）', '卦技自動施放；升級時點卡片三選一'] : CONTROLS;
  panel(W / 2 - 330, 448, 660, 40 + lines.length * 32, 0.6);
  lines.forEach((c, i) => text(c, W / 2, 476 + i * 32, 19, '#e8e2f2'));
  const blink = 0.6 + 0.4 * Math.sin(uiT * 4);
  ctx.globalAlpha = blink; text(touchMode ? '點一下開始' : 'Enter／點擊 開始', W / 2, H - 40, 26, '#fff'); ctx.globalAlpha = 1;
  drawFsBtn(616);
  for (const b of TITLE_BTNS) { ctx.fillStyle = 'rgba(28,22,44,0.92)'; roundRect(b.x, b.y, b.w, b.h, 12); ctx.fill(); ctx.strokeStyle = GOLD; ctx.lineWidth = 2; roundRect(b.x, b.y, b.w, b.h, 12); ctx.stroke(); text(b.label + (touchMode ? '' : `（${b.key}）`), b.x + b.w / 2, b.y + b.h / 2, 22, PAPER); }
}
function artifactBoxes() { // the artifacts, then a random one
  const n = ARTIFACT_ORDER.length + 1, w = 370, h = 492, g = 28, x0 = W / 2 - (n * w + (n - 1) * g) / 2;
  return Array.from({ length: n }, (_, i) => ({ x: x0 + i * (w + g), y: 110, w, h }));
}
function drawArtifact(sel) {
  ctx.fillStyle = 'rgba(16,12,30,0.6)'; ctx.fillRect(0, 0, W, H);
  text('選一件道器，整局不換：它決定怎麼齊發，也決定融合成什麼', W / 2 + 60, 54, 26, GOLD);
  panel(BACK_BTN.x, BACK_BTN.y, BACK_BTN.w, BACK_BTN.h, 0.7); text('← 換行旅者', BACK_BTN.x + BACK_BTN.w / 2, BACK_BTN.y + BACK_BTN.h / 2, 20, PAPER);
  for (const [i, b] of artifactBoxes().entries()) {
    const A = ARTIFACTS[ARTIFACT_ORDER[i]], on = i === sel, c = A ? A.color : '#c8b8e8', mx = b.x + b.w / 2;
    ctx.fillStyle = 'rgba(28,22,44,0.92)'; roundRect(b.x, b.y, b.w, b.h, 14); ctx.fill();
    ctx.strokeStyle = on ? '#fff2c0' : c; ctx.lineWidth = on ? 5 : 2; roundRect(b.x, b.y, b.w, b.h, 14); ctx.stroke();
    if (!A) { text('？', mx, b.y + 100, 90, c); text('隨機', mx, b.y + 196, 34, c); para('從左邊兩件道器裡隨機帶一件', b.x + 24, b.y + 250, b.w - 48, 21, '#e8e2f2', 1.45, 'center'); continue; }
    drawArtifactIcon(mx - 62, b.y + 66, 92, A.key);
    text(A.name, mx + 42, b.y + 66, 36, c);
    let y = b.y + 138;
    for (const [label, body, col] of [['齊發', A.cast, '#ffe08a'], [`融合：卦技練滿 ${tune.fuseLevel} 級後`, A.fuse, '#ffe08a'], ['適合', A.fits, PAPER]]) {
      text(label, b.x + 24, y, 18, '#c8b8e8', 'left'); y = para(fillText(body), b.x + 24, y + 29, b.w - 48, 22, col, 1.35) + 12;
    }
    para(A.note, b.x + 24, b.y + b.h - 26, b.w - 48, 18, '#d8d0e8', 1.3);
  }
  text(touchMode ? '點一件道器' : '左右鍵或 A、D 選擇，Enter／空白鍵確定；也可用滑鼠點選；Esc 換行旅者', W / 2, H - 58, 18, '#d8d0e8');
}
function pickBoxes() {
  const cols = 4, w = 280, h = 232 * (UIS > 1 ? 1.12 : 1), gx = 18, gy = 18, x0 = W / 2 - (cols * w + (cols - 1) * gx) / 2, y0 = 100;
  return TRIGRAM_ORDER.map((k, i) => ({ key: k, x: x0 + (i % cols) * (w + gx), y: y0 + Math.floor(i / cols) * (h + gy), w, h }));
}
// The two travelers, side by side; v is config.js's traveler value. The 3D view shows through.
function travelerBoxes() {
  const w = 400, h = 520, g = 40, y = 104;
  return [{ v: 1, kind: 'player', name: '行旅者　男' }, { v: 2, kind: 'playerF', name: '行旅者　女' }]
    .map((b, i) => ({ ...b, x: W / 2 - w - g / 2 + i * (w + g), y, w, h }));
}
const BACK_BTN = { x: 52, y: 26, w: 170, h: 56 };
function drawTraveler() {
  const B = travelerBoxes(), a = B[0], z = B[1];
  ctx.fillStyle = 'rgba(16,12,30,0.6)'; ctx.fillRect(0, 0, W, H);
  text('選一位行旅者', W / 2, 54, 30, GOLD);
  for (const b of [a, z]) {
    const on = tune.traveler === b.v;
    if (R3 && !R3.failed) ctx.clearRect(b.x, b.y, b.w, b.h);
    if (!on) { ctx.fillStyle = 'rgba(16,12,30,0.25)'; ctx.fillRect(b.x, b.y, b.w, b.h); }
    ctx.fillStyle = 'rgba(28,22,44,0.85)'; ctx.fillRect(b.x, b.y + b.h - 60, b.w, 60);
    ctx.strokeStyle = on ? '#fff2c0' : '#8a80a4'; ctx.lineWidth = on ? 6 : 2; ctx.strokeRect(b.x, b.y, b.w, b.h);
    text(b.name, b.x + b.w / 2, b.y + b.h - 30, 28, on ? '#fff2c0' : '#c8c0d8');
  }
  text(touchMode ? '點一位行旅者' : '左右鍵或 A、D 選擇，Enter／空白鍵確定；也可用滑鼠點選', W / 2, H - 58, 18, '#d8d0e8');
  text('兩位能力相同，只有外觀不同', W / 2, H - 28, 16, '#b8b0cc');
}
function drawPick(sel) {
  ctx.fillStyle = 'rgba(16,12,30,0.6)'; ctx.fillRect(0, 0, W, H);
  text(`道器 ${ARTIFACTS[ARTIFACT_ORDER[artSel]].name}　選一種卦技，踏上九霄天域的雲橋`, W / 2 + 60, 54, 28, GOLD);
  panel(BACK_BTN.x, BACK_BTN.y, BACK_BTN.w, BACK_BTN.h, 0.7); text('← 換道器', BACK_BTN.x + BACK_BTN.w / 2, BACK_BTN.y + BACK_BTN.h / 2, 20, PAPER);
  for (const [i, b] of pickBoxes().entries()) {
    const T = TRIGRAMS[b.key], on = i === sel;
    ctx.fillStyle = 'rgba(28,22,44,0.92)'; roundRect(b.x, b.y, b.w, b.h, 12); ctx.fill();
    ctx.strokeStyle = on ? '#fff2c0' : T.color; ctx.lineWidth = on ? 5 : 2; roundRect(b.x, b.y, b.w, b.h, 12); ctx.stroke();
    ctx.fillStyle = T.hex; roundRect(b.x + 8, b.y + 8, 86, 76, 8); ctx.fill();
    drawTrigram(b.x + 51, b.y + 46, 56, b.key, inkOn(T.hex));
    text(T.ch, b.x + 112, b.y + 34, 30, T.color, 'left');
    text(T.skill, b.x + 162, b.y + 34, 24, PAPER, 'left');
    text(T.img, b.x + 112, b.y + 68, 17, '#c8c0d8', 'left');
    para(fillText(T.what), b.x + 14, b.y + 108, b.w - 28, 16 * (UIS > 1 ? 1.12 : 1), '#e8e2f2', 1.4);
  }
  text(touchMode ? '點一張卡開始' : '方向鍵或 WASD 選擇，Enter／空白鍵開始；也可用滑鼠點選；Esc 換道器', W / 2, H - 26, 18, '#d8d0e8');
}
function drawPause() {
  ctx.fillStyle = 'rgba(10,8,20,0.6)'; ctx.fillRect(0, 0, W, H);
  text('暫停', W / 2, 200, 56, PAPER);
  (touchMode ? ['左半螢幕拖曳：移動', `右下按鈕：閃避（衝刺 ${tune.dodgeDist} 公尺，前 ${tune.dodgeInvuln} 秒無敵）`, '卦技自動施放；升級時點卡片三選一', '看到「閃！」時閃避，就算成功'] : CONTROLS).forEach((c, i) => text(c, W / 2 - 40, 290 + i * 34, 20, '#d8d0e8'));
  drawFsBtn(528);
  { const b = BOOK_BTN; ctx.fillStyle = 'rgba(28,22,44,0.92)'; roundRect(b.x, b.y, b.w, b.h, 12); ctx.fill(); ctx.strokeStyle = GOLD; ctx.lineWidth = 2; roundRect(b.x, b.y, b.w, b.h, 12); ctx.stroke(); text('說明手冊' + (touchMode ? '' : '（H）'), b.x + b.w / 2, b.y + b.h / 2, 20, PAPER); }
  { const b = SHAKE_BTN; panel(b.x, b.y, b.w, b.h, 0.7); text(`畫面震動：${shakeOn ? '開' : '關'}${touchMode ? '' : '（V）'}`, b.x + b.w / 2, b.y + b.h / 2, 19, PAPER); }
  { // what lights each line
    const x = 890, y = 190, rows = state.rec ? yaoRows() : [];
    panel(x, y, 386, 296, 0.7); text('六條爻：最亮的一條會變', x + 193, y + 26, 19, GOLD); text('任一條全亮，立刻免費齊發一次', x + 193, y + 272, 15, '#c8b8e8');
    [...rows].reverse().forEach((r, i) => { const yy = y + 64 + i * 34, c = r.rest ? '#8a84a0' : PAPER; ctx.fillStyle = yaoColor(r); ctx.fillRect(x + 16, yy - 5, 34, 10); text(YAO_NAMES[r.line], x + 62, yy, 17, c, 'left'); text(r.rest ? '上一關變過，休息' : fillText(YAO_RECORD[r.line].how), x + 112, yy, 17, c, 'left'); });
  }
  text(touchMode ? '點一下繼續' : 'P／Esc 繼續', W / 2, H - 80, 24, GOLD);
}

// ---- Change-line screen -------------------------------------------------------------------
const SETTLE_AT = { why: 1.0, flip: 2.0, story: 3.1 }; // s: the lines side by side, why, the turn, what comes next
const DETAIL_BTN = { x: 1030, y: 158, w: 200, h: 44 };
function drawSettle(S) {
  const E = S.entry, t = S.t, k = clamp((t - SETTLE_AT.flip) / 0.9, 0, 1), top = Math.max(...E.rows.map(r => r.score), 0.01);
  ctx.fillStyle = 'rgba(14,10,26,0.86)'; ctx.fillRect(0, 0, W, H);
  text(`第 ${E.stage} 關結算：變爻`, W / 2, 44, 30, GOLD);
  // Left: the six lines at their last brightness; then the brightest turns.
  drawHexagram(250, 250, 190, k >= 1 ? E.to : E.from, PAPER, k > 0 && k < 1 ? E.line : -1, k, t > SETTLE_AT.why ? E.line : -1, k >= 1 ? null : E.rows.map(yaoColor));
  if (t > SETTLE_AT.flip) {
    text(`${YAO_NAMES[E.line]}${E.from[E.line] ? '由陽轉陰' : '由陰轉陽'}`, 250, 400, 22, '#fff2c0');
    text(E.fromName, 150, 446, 22, '#d8d0e8'); text('→', 250, 446, 22, GOLD); text(E.toName, 352, 446, 24, '#fff4d0');
    text(`前往：${E.toWorld}`, 250, 484, 20, '#bfe8ff');
  }
  const x = 500, w = 730; let y = 180;
  if (t > SETTLE_AT.why) para(E.reason, x, 96, w, 23, '#fff4d0', 1.4);
  text('六條爻的亮度（只看你怎麼打，不看帶了什麼）', x, y, 16, '#c8b8e8', 'left');
  const B = DETAIL_BTN; panel(B.x, B.y, B.w, B.h, 0.6); text(`${S.detail ? '收起' : '看'}數字${touchMode ? '' : '（Tab）'}`, B.x + B.w / 2, B.y + B.h / 2, 17, PAPER);
  y = 226;
  for (const r of [...E.rows].reverse()) { // the top line first, as in the figure
    const on = r.line === E.line && t > SETTLE_AT.why, c = on ? '#fff2c0' : r.rest ? '#8a84a0' : '#e8e2f2';
    if (on) { ctx.fillStyle = 'rgba(255,226,140,0.16)'; ctx.fillRect(x - 6, y - 17, w + 12, 34); }
    text(YAO_NAMES[r.line], x, y, 18, c, 'left'); text(r.label, x + 66, y, 18, c, 'left');
    if (r.rest) text('上一關變過，這關休息', x + 170, y, 16, c, 'left');
    else if (r.score <= 0) text(r.line === 4 && !state.rec.volleys && state.art.key === 'mirror' ? '沒有齊發：古鏡要成功閃避才會觸發' : fillText(YAO_RECORD[r.line].none), x + 170, y, 16, '#a8a0c0', 'left');
    else bar(x + 170, y - 7, S.detail ? 440 : 550, 14, r.score / top, on ? '#ffd870' : yaoColor(r));
    if (S.detail && !r.rest) text(r.shown, x + w, y, 17, c, 'right');
    y += 36;
  }
  if (S.detail) text(`擊倒 ${E.kills}　用時 ${fmtTime(E.time)}`, x, y + 4, 16, '#c8c0d8', 'left');
  if (t > SETTLE_AT.story) {
    ctx.globalAlpha = clamp((t - SETTLE_AT.story) * 2, 0, 1);
    const next = E.stage === 1 && worldFor(E.to).opening;
    panel(x - 12, 474, w + 24, 156, 0.5, '60,44,90');
    const yy = para(E.story, x, 504, w, 20, '#f2ead8', 1.5);
    if (next) text(`下一關：${next}`, x, yy + 16, 18, '#ffd0b0', 'left');
    ctx.globalAlpha = 1;
  }
  if (t > S.minT) {
    const blink = 0.65 + 0.35 * Math.sin(t * 4); ctx.globalAlpha = blink;
    text(E.stage === 1 ? `${touchMode ? '點一下' : 'Enter／點擊'}：前往 ${E.toName} · ${E.toWorld}` : `${touchMode ? '點一下' : 'Enter／點擊'}：看這一局的見聞`, W / 2, H - 30, 22, GOLD);
    ctx.globalAlpha = 1;
  }
}

// ---- Results and game over ----------------------------------------------------------------
function drawJourney(title, sub, won) {
  ctx.fillStyle = 'rgba(14,10,26,0.86)'; ctx.fillRect(0, 0, W, H);
  text(title, W / 2, 60, 40, won ? GOLD : '#ffb0a0');
  text(sub, W / 2, 104, 20, '#d8d0e8');
  let y = 150;
  text('走過的卦', 120, y, 20, '#c8b8e8', 'left'); y += 36;
  const path = state.path;
  drawHexagram(150, y + 34, 60, [1, 1, 1, 1, 1, 1], PAPER);
  text('乾為天 · 九霄天域', 200, y + 34, 20, PAPER, 'left');
  y += 90;
  for (const E of path) {
    drawHexagram(150, y + 34, 60, E.to, '#fff4d0', -1, 0, E.line);
    text(`${E.toName} · ${E.toWorld}`, 200, y + 18, 20, '#fff4d0', 'left');
    para(`第 ${E.stage} 關翻動${YAO_NAMES[E.line]}：因為${E.reason}`, 200, y + 46, 900, 16, '#d8d0e8', 1.35);
    y += 96;
  }
  if (!won && state.stage) { text(`倒在 ${hexName(state.hex)} · ${state.world.name}，本關不翻爻`, 200, y + 10, 18, '#ffb0a0', 'left'); y += 40; }
  const held = state.skills.map(s => `${TRIGRAMS[s.key].ch}${TRIGRAMS[s.key].skill} Lv${s.lv}`).join('、');
  text(`道器：${ARTIFACTS[state.art.key].name}（${tune.volley === 'on' ? `齊發 ${state.volleyN} 次` : '齊發關閉'}）　${state.fused ? `本命卦：${state.fused.name}　` : ''}卦技：${held}`, 120, H - 110, 18, '#e8e2f2', 'left');
  text(`擊倒 ${state.kills}　最高連殺 ${state.comboBest}　等級 ${state.level}　時間 ${fmtTime(state.totalTime)}　種子 ${seedUsed}`, 120, H - 80, 18, '#c8c0d8', 'left');
  const blink = 0.65 + 0.35 * Math.sin(uiT * 4); ctx.globalAlpha = blink;
  text(touchMode ? '點一下：再開一局' : 'Enter／R：再開一局', W / 2, H - 34, 24, GOLD); ctx.globalAlpha = 1;
}
