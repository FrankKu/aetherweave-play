// PROTOTYPE - NOT FOR PRODUCTION
// Question: 只靠走位、閃避和自動卦技，割草戰鬥好不好玩？過關時玩家看不看得懂「因為我這樣打，所以翻了這一爻、到了這個世界」？
// Date: 2026-12-22
// The simulation. Runs only on the fixed step (STEP), reads tune.* each time, rolls only rng().
// Chain rule (GDD ch.05): a hit is direct, added (proc: made by another hit, such as a lightning
// jump, a shared wound or a 雷鳴 bolt) or damage over time (dot). Only a direct hit can be critical,
// be shared or call for more. In one step: direct hits, then the added ones they queued, then dot,
// then deaths.
'use strict';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const has = (k) => state.skills.some(s => s.key === k);
const skill = (k) => state.skills.find(s => s.key === k);
const br = (id) => state.skills.some(s => s.br[id]);

// ---- New run / new stage ------------------------------------------------------------------
function newRun(firstKey, artKey) {
  state.stage = 0; state.hex = [1, 1, 1, 1, 1, 1]; state.path = []; state.restLine = -1; state.flippedAt = [0, 0, 0, 0, 0, 0];
  state.skills = [{ key: firstKey, lv: 1, cd: 0.6, br: {} }];
  state.level = 1; state.xp = 0; state.need = xpNeed(1); state.pending = 0;
  state.kills = 0; state.totalTime = 0; state.combo = 0; state.comboAt = -9; state.comboBest = 0;
  state.dmgBy = {}; state.killBy = {}; state.killKind = {}; state.hurtBy = {}; // for the run's record
  state.pillAt = 0; state.boostAt = 0; state.boostN = 0;
  state.fused = null; state.shatters = 0; state.rocksMade = 0; state.rockAt = -9; // the run's own hexagram, once made
  state.shake = 0; state.stop = 0; state.stopAt = -9; state.chestReady = 0; state.chestsOpened = 0;
  state.boosts = { speed: 0, magnet: 0, haste: 0 }; state.castWait = 0;
  state.rerolls = tune.rerolls; state.prizes = []; state.rankSeen = false; // prizes: how each went, for the record
  state.art = { key: artKey, t: 0, wait: 0, held: false, x: 0, z: 0 }; state.volleyN = 0; state.volleySeen = false;
  state.player = { x: 0, z: 5, px: 0, pz: 5, face: Math.PI, hp: tune.playerHp, maxHp: tune.playerHp, shield: 0,
    inv: 0, hurt: 0, dash: 0, dx: 0, dz: 0, charges: tune.dodgeCharges, rech: 0, moveT: 0, stopT: 0, fast: false,
    critBolt: 0, bladeA: 0, dodgeN: 0, dodgeOk: false, moving: false };
  startStage(1);
}
function xpNeed(L) { return Math.round(tune.xpBase + tune.xpLin * (L - 1) + tune.xpQuad * (L - 1) * (L - 1)); }

function startStage(n) {
  state.stage = n; state.world = worldFor(state.hex); state.law = state.world.law;
  state.stageT = 0; state.phase = 'horde'; state.clearT = 0;
  state.enemies = []; state.shots = []; state.balls = []; state.bolts = []; state.gems = []; state.pills = []; state.drops = []; state.chests = []; state.rocks = []; state.falls = [];
  state.fx = []; state.pools = []; state.gusts = []; state.ridge = null; state.queue = []; state.deaths = []; state.nums = []; state.pops = []; state.hazards = []; state.toasts = []; state.banner = 0;
  state.ranks = []; state.prize = null; state.xpLeft = [];
  state.spawn = { chaser: 0.5, charger: 0, archer: 0, rank: 0, prize: false, elite: false, boss: false, minion: 0, minionA: 0 };
  state.shadowA0 = rng() * TAU; state.bossId = -1;
  state.rec = { kills: 0, dmgTaken: 0, time: 0, killAll: 0, openKills: 0, gateKills: 0, massKills: 0, roundKills: 0, counterKills: 0,
    dodges: 0, volleys: 0, volleyHits: 0, clears: 0, bossFight: 0, bossClose: 0 };
  state.recent = []; state.counterRun = 0; state.dodgedAt = -9; state.shout = null; state.shoutAt = [-99, -99, -99, -99, -99, -99];
  state.deedAt = []; state.lineAt = [-9, -9, -9, -9, -9, -9]; state.lit = [false, false, false, false, false, false]; state.bursts = 0;
  state.linkSeen = state.linkSeen || {}; state.linkLast = {};
  const p = state.player;
  if (n > 1) { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * tune.clearHeal); p.x = 0; p.z = 5; p.px = 0; p.pz = 5; }
  p.charges = dodgeMax(); p.inv = 0; p.dash = 0;
  Object.assign(state.art, { t: 0, wait: 0, held: false });
  state.wind = { t: tune.windEvery * 0.6, on: 0, dir: 0, warn: 0 };
  state.clouds = [];
  if (state.law === 'cloud') for (let i = 0; i < 3; i++) state.clouds.push({ x: (rng() - 0.5) * 30, z: (rng() - 0.5) * 30, vx: (rng() - 0.5) * 2.4, vz: (rng() - 0.5) * 2.4, r: 5 });
  if (state.law === 'plenty') for (let i = 0; i < 30; i++) { const a = i / 30 * TAU; state.gems.push({ x: Math.sin(a) * 11, z: Math.cos(a) * 11, v: 1, fly: 0 }); }
  state.radius = ARENA.outer;
  applyWorldLook(state.world);
  events.push({ type: 'stage', stage: n, world: state.world.name });
}

// ---- Geometry of the field ----------------------------------------------------------------
function onBridge(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(x, z);
  for (let k = 0; k < ARENA.bridges; k++) {
    const ba = k / ARENA.bridges * TAU + Math.PI / 6;
    if (Math.abs(r * Math.sin(angDiff(a, ba))) < ARENA.bridgeW / 2 && Math.cos(angDiff(a, ba)) > 0) return true;
  }
  return false;
}
function inGap(x, z) {
  const r = Math.hypot(x, z);
  for (const [a, b] of ARENA.gaps) if (r > a && r < b) return !onBridge(x, z);
  return false;
}
function groundSlow(x, z) { return inGap(x, z) ? (state.law === 'marsh' ? tune.marshSlow : tune.gapSlow) : 1; }
function clampToField(o, pad = 0) {
  const R = state.radius - pad, r = Math.hypot(o.x, o.z);
  if (r > R) { o.x *= R / r; o.z *= R / r; }
}
function shadowAngle() { return state.shadowA0 + state.stageT / tune.stageTime * Math.PI; }
function liveGates() {
  const sa = shadowAngle(), spread = tune.gateSpread * Math.PI / 180, out = [];
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * TAU;
    if (Math.abs(angDiff(a, sa)) <= spread) out.push(a);
    else if (state.stageT >= tune.phase3At && state.phase === 'horde' && Math.abs(angDiff(a, sa + Math.PI)) <= spread * 0.8) out.push(a);
  }
  return out;
}

// ---- 艮's ridge: a rectangle on the ground. ux, uz points along it ---------------------------------
function ridgeLocal(g, x, z) { const rx = x - g.x, rz = z - g.z; return { u: rx * g.ux + rz * g.uz, v: -rx * g.uz + rz * g.ux }; }
function ridgeDist(g, x, z) { // metres from the point to the rock, 0 inside it
  const o = ridgeLocal(g, x, z);
  return Math.hypot(Math.max(Math.abs(o.u) - g.len / 2, 0), Math.max(Math.abs(o.v) - g.wide / 2, 0));
}
function ridgeBetween(g, ax, az, bx, bz, pad = 0) { // does the straight way from a to b cross it?
  const a = ridgeLocal(g, ax, az), b = ridgeLocal(g, bx, bz);
  if ((a.v > 0) === (b.v > 0)) return false;
  return Math.abs(a.u + (b.u - a.u) * a.v / (a.v - b.v)) <= g.len / 2 + pad;
}
const passesRidge = e => e.kind === 'elite' || e.kind === 'boss';
function steerRound(e, mx, mz) { // an ordinary enemy near the rock walks round its nearer end
  const g = state.ridge, p = state.player;
  if (!g || passesRidge(e) || mx * (p.x - e.x) + mz * (p.z - e.z) <= 0 || ridgeDist(g, e.x, e.z) > e.r + 1 || !ridgeBetween(g, e.x, e.z, p.x, p.z, e.r)) return [mx, mz];
  const o = ridgeLocal(g, e.x, e.z), end = g.len / 2 + e.r + 0.05;
  const su = Math.abs(o.u) > 0.05 ? Math.sign(o.u) : (e.id % 2 ? 1 : -1);
  let u = su, v = 0;
  if (Math.abs(o.u) >= end) { u = 0; v = -Math.sign(o.v) || 1; }
  return [u * g.ux - v * g.uz, u * g.uz + v * g.ux];
}
function pushOffRidge(e) { // true when the rock stopped it
  const g = state.ridge;
  if (!g || passesRidge(e) || ridgeDist(g, e.x, e.z) >= e.r) return false;
  const o = ridgeLocal(g, e.x, e.z), hu = g.len / 2 + e.r, hv = g.wide / 2 + e.r;
  if (hu - Math.abs(o.u) < hv - Math.abs(o.v)) o.u = (o.u < 0 ? -1 : 1) * hu; else o.v = (o.v < 0 ? -1 : 1) * hv;
  e.x = g.x + o.u * g.ux - o.v * g.uz; e.z = g.z + o.u * g.uz + o.v * g.ux;
  return true;
}
function ridgeStops(owner) { // the rock took an arrow; 震返 answers the first one
  const g = state.ridge;
  state.fx.push({ type: 'blast', x: g.x, z: g.z, r: 0.6, t: 0, dur: 0.2, c: 'gen' });
  if (!br('gen_return') || g.returned || !owner || owner.dead) return;
  g.returned = true;
  state.fx.push({ type: 'shard', x: g.x, z: g.z, to: owner, t: 0, dur: 0.25 });
}

// ---- Spatial grid -------------------------------------------------------------------------
const CELL = 2; let grid = new Map();
function buildGrid() {
  grid = new Map();
  for (const e of state.enemies) {
    if (e.dead) continue;
    const k = Math.floor(e.x / CELL) * 4096 + Math.floor(e.z / CELL);
    let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(e);
  }
}
function near(x, z, r, fn) {
  const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
  for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
    const c = grid.get(i * 4096 + j); if (!c) continue;
    for (const e of c) if (!e.dead && dist2(x, z, e.x, e.z) <= (r + e.r) * (r + e.r)) fn(e);
  }
}
function nearest(x, z, range, skip) {
  let best = null, bd = range * range;
  for (const e of state.enemies) {
    if (e.dead || (skip && skip.includes(e))) continue;
    const d = dist2(x, z, e.x, e.z); if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function target(x, z, range, skip) { // whom a skill aims at: the nearest, an elite or the guardian counted nearer than it is
  let best = null, bd = 1e9;
  for (const e of state.enemies) {
    if (e.dead || (skip && skip.includes(e))) continue;
    const d = Math.sqrt(dist2(x, z, e.x, e.z)); if (d >= range) continue;
    const k = d - (passesRidge(e) ? tune.bigNear : 0); if (k < bd) { bd = k; best = e; }
  }
  return best;
}

// ---- Enemies ------------------------------------------------------------------------------
let nextId = 1;
function hpScale() { return (1 + tune.hpRamp * clamp(state.stageT / tune.stageTime, 0, 1)) * (state.stage > 1 ? tune.stage2Hp : 1); }
function spawnEnemy(kind, a, rOff = 0) {
  const R = state.radius - 1.2 - rOff;
  const x = Math.sin(a) * R + (rng() - 0.5) * 2.5, z = Math.cos(a) * R + (rng() - 0.5) * 2.5;
  const base = {
    chaser: { r: 0.45, hp: tune.chaserHp, spd: tune.chaserSpeed, dmg: tune.chaserDmg, xp: 1 },
    charger: { r: 0.75, hp: tune.chargerHp, spd: tune.chargerSpeed, dmg: tune.chargerDmg, xp: 3 },
    archer: { r: 0.5, hp: tune.archerHp, spd: tune.archerSpeed, dmg: tune.archerDmg, xp: 2 },
    elite: { r: 1.25, hp: tune.eliteHp, spd: tune.chargerSpeed * 0.9, dmg: tune.eliteDmg, xp: 25 },
    boss: { r: 1.4, hp: tune.bossHp, spd: tune.bossSpeed, dmg: tune.bossContact, xp: 60 },
  }[kind];
  const hp = base.hp * tune.enemyHpScale * (kind === 'boss' ? (state.stage > 1 ? tune.bossHp2 : 1) : hpScale() * (state.stage > 1 && (kind === 'charger' || kind === 'archer') ? tune.heavyHp2 : 1));
  let spd = base.spd * (0.92 + rng() * 0.16);
  if (state.law === 'wind' && kind === 'chaser') spd *= 1.15;
  const e = { id: nextId++, kind, x, z, r: base.r, hp, maxHp: hp, spd, dmg: base.dmg, xp: base.xp,
    yaw: a + Math.PI, mode: 'move', st: kind === 'archer' ? 1 + rng() * 2 : 0.5 + rng(), touch: 0, flash: 0,
    burn: 0, burnDps: 0, burnNext: 0, slow: 0, slowF: 0, slowA: 0, xunCd: 0, pack: 1, held: false, frozen: 0, frozeAt: -99, pushT: 0, pushX: 0, pushZ: 0, pushAt: -9, pool: null, yank: 0,
    rank: null, slot: 0, crowd: false, dirX: 0, dirZ: 0, left: 0, credit: false, hitP: false, hz: null, combo: 0,
    atk: 0, waves: 0, waveT: 0, phase: rng() * TAU, dead: false };
  e.counts = state.phase === 'horde'; // not the guardian nor what he calls: those never end
  state.enemies.push(e);
  return e;
}

// ---- 乾's own enemy: archers in a rank. They walk abreast, stop, draw one line each, all the same way, and
// loose together. Between two lines, or past either end, nothing lands. With under three left it is a rank no more.
function spawnRank(a) {
  const n = tune.rankN, R = state.radius - 1.2, k = { x: Math.sin(a) * R, z: Math.cos(a) * R, dx: -Math.sin(a), dz: -Math.cos(a), mode: 'march', st: 0.5, who: [] };
  for (let i = 0; i < n; i++) {
    const e = spawnEnemy('archer', a); e.rank = k; e.slot = i - (n - 1) / 2; k.who.push(e);
    [e.x, e.z] = rankSlot(k, e);
  }
  state.ranks.push(k); events.push({ type: 'rank', n });
}
const rankSlot = (k, e) => [k.x - k.dz * e.slot * tune.rankGap, k.z + k.dx * e.slot * tune.rankGap];
function updateRanks(dt) {
  const p = state.player;
  for (const k of state.ranks) {
    k.who = k.who.filter(e => !e.dead);
    if (k.who.length < 3) { for (const e of k.who) { e.rank = null; if (e.mode === 'move') e.st = 0.5 + rng(); } k.gone = true; continue; }
    k.st -= dt;
    if (k.mode === 'aim') { if (k.st <= 0) { k.mode = 'march'; k.st = tune.rankRest; } continue; }
    const dx = p.x - k.x, dz = p.z - k.z, d = Math.hypot(dx, dz) || 0.001, to = Math.atan2(dx, dz), now = Math.atan2(k.dx, k.dz), off = angDiff(to, now);
    const dir = now + clamp(off, -tune.rankTurn * dt, tune.rankTurn * dt); k.dx = Math.sin(dir); k.dz = Math.cos(dir);
    let out = 0; for (const e of k.who) { const [sx, sz] = rankSlot(k, e); out += Math.hypot(sx - e.x, sz - e.z) / k.who.length; } // how far out of line they are
    if (out < 2) { const v = (d > tune.rankKeep ? 1 : d < tune.rankKeep - 3 ? -1 : 0) * tune.archerSpeed * dt; k.x += dx / d * v; k.z += dz / d * v; clampToField(k, 1); } // they wait for those left behind
    if (k.st > 0 || d > tune.rankKeep + 2.5 || Math.abs(off) > 0.25 || (out > 0.9 && k.st > -3) || state.ranks.some(o => o !== k && o.mode === 'aim')) continue;
    k.mode = 'aim'; k.st = tune.rankAim; k.dx = dx / d; k.dz = dz / d;
    for (const e of k.who) if (e.frozen <= 0) { e.mode = 'aim'; e.st = tune.rankAim; e.dirX = k.dx; e.dirZ = k.dz; e.hz = hazardLane(e, tune.rankAim, 'bolt', 14, 1.1); }
    if (!state.rankSeen) { state.rankSeen = true; toast('列隊齊射：站到線與線之間，或隊伍側面', 'warn', 3); }
    sfx('warn');
  }
  state.ranks = state.ranks.filter(k => !k.gone);
}

// ---- The prize: once a stage, for a while, worth twice what falls in that time. No line reads it, nor the crowd that comes with it.
function openPrize() {
  const p = state.player, now = state.totalTime; let x = 0, z = 0, ok = false;
  for (let i = 0; i < 30 && !ok; i++) { // on firm ground, clear of the rim: walking there is always possible
    const a = rng() * TAU, r = tune.prizeDist * (0.85 + rng() * 0.3); x = p.x + Math.sin(a) * r; z = p.z + Math.cos(a) * r;
    ok = Math.hypot(x, z) < state.radius - 4 && !inGap(x, z);
  }
  if (!ok) { const a = Math.atan2(p.x, p.z) + Math.PI; x = Math.sin(a) * 5; z = Math.cos(a) * 5; }
  const left = state.xpLeft.reduce((s, g) => now - g.t <= tune.prizeTime ? s + g.v : s, 0);
  state.prize = { x, z, t: 0, dur: tune.prizeTime, xp: Math.round(Math.max(tune.prizeLeast, left * tune.prizeXp)), log: { stage: state.stage, end: 'up', near: 99 } };
  state.prizes.push(state.prize.log);
  for (let i = 0; i < tune.prizeFoes; i++) {
    const a = (i + rng() * 0.5) / tune.prizeFoes * TAU, r = 2.6 + rng() * 2.2, e = spawnEnemy('chaser', a);
    e.x = x + Math.sin(a) * r; e.z = z + Math.cos(a) * r; e.counts = false; clampToField(e, 0.3);
    state.pops.push({ x: e.x, z: e.z, r: e.r, kind: 'chaser', a: e.phase, t: 0, dur: 0.4 });
  }
  toast(`搶奪點出現：${tune.prizeTime} 秒內踏上去，拿大量經驗`, 'link', 3.2); sfx('reveal'); events.push({ type: 'prize', xp: state.prize.xp });
}
function updatePrize(dt) {
  const q = state.prize, p = state.player; if (!q) return;
  const d = Math.hypot(p.x - q.x, p.z - q.z); q.t += dt; q.log.near = Math.min(q.log.near, Math.round(d * 10) / 10);
  if (d < tune.prizeR) {
    q.log.end = 'got'; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; state.gems.push({ x: q.x + Math.sin(a) * 1.8, z: q.z + Math.cos(a) * 1.8, v: q.xp / 16, fly: 1 }); }
    toast(`搶到了：經驗 +${q.xp}`, 'good', 2.6); sfx('boost'); events.push({ type: 'prizeGot', xp: q.xp });
  } else if (q.t >= q.dur || state.phase === 'clear') { q.log.end = 'gone'; toast('搶奪點消失了', 'info', 1.6); events.push({ type: 'prizeGone', near: q.log.near }); } else return;
  state.prize = null;
}

function rescaleHp(k) { for (const e of state.enemies) { e.hp *= k; e.maxHp *= k; } } // the panel moved enemyHpScale: those on the field too

function spawner(dt) {
  if (state.tut) return; // the lesson brings its own enemies
  const t = state.stageT, S = state.spawn;
  const rate = tune.spawnSpeed * (state.stage > 1 ? tune.stage2Rate : 1) * (state.law === 'plenty' ? tune.plentyCount : 1);
  const alive = state.enemies.length;
  const gates = liveGates();
  const pick = () => gates[Math.floor(rng() * gates.length)] ?? shadowAngle();
  if (state.phase === 'horde') {
    S.chaser -= dt * rate;
    if (S.chaser <= 0 && alive < tune.enemyCap) {
      const every = t < tune.phase2At ? tune.chaserEvery1 : t < tune.phase3At ? tune.chaserEvery2 : tune.chaserEvery3;
      S.chaser += every;
      let n = t < tune.phase2At ? 1 + (rng() < 0.4 ? 1 : 0) : t < tune.phase3At ? 2 + (rng() < 0.5 ? 1 : 0) : 3;
      if (state.law === 'crowd') n = Math.max(n, rng() < 0.35 ? 5 : n);
      const a = pick();
      for (let i = 0; i < n; i++) spawnEnemy('chaser', a + (rng() - 0.5) * 0.12);
    }
    const later = state.stage > 1, heavy = tune.heavyShare * (later ? tune.heavyShare2 : 1);
    const chargeFrom = Math.min(state.law === 'marsh' ? 15 : 999, later ? tune.heavyAt2 : tune.phase2At);
    if (t >= chargeFrom) {
      S.charger -= dt * rate * heavy * (state.law === 'marsh' ? 1.4 : 1);
      if (S.charger <= 0 && alive < tune.enemyCap) {
        S.charger += tune.chargerEvery * (1 - 0.45 * clamp((t - chargeFrom) / (tune.stageTime - chargeFrom), 0, 1));
        spawnEnemy('charger', pick());
      }
    }
    if (t >= (later ? tune.archerAt2 : tune.archerAt)) {
      S.archer -= dt * rate * heavy;
      if (S.archer <= 0 && alive < tune.enemyCap) { S.archer += tune.archerEvery; spawnEnemy('archer', pick()); }
    }
    if (t >= (later ? tune.rankAt2 : tune.rankAt) && state.hex[0] && state.hex[1] && state.hex[2]) { // the lower trigram is 乾
      S.rank -= dt * rate * heavy;
      if (S.rank <= 0 && alive < tune.enemyCap && state.ranks.length < tune.rankMax) { S.rank += tune.rankEvery; spawnRank(pick()); }
    }
    if (!S.prize && t >= tune.prizeAt) { S.prize = true; openPrize(); }
    if (!S.elite && t >= tune.eliteAt) { S.elite = true; spawnEnemy('elite', pick()); toast('菁英 犀王 從日影中走出', 'warn'); }
    if (t >= tune.stageTime) {
      state.phase = 'boss';
      const b = spawnEnemy('boss', shadowAngle(), 2); state.bossId = b.id; b.st = 2.0; b.mode = 'enter';
      toast('守衛 巡天者 登場', 'warn'); sfx('boss');
      events.push({ type: 'boss' });
    }
  } else if (state.phase === 'boss') {
    S.minion -= dt * tune.spawnSpeed * tune.heavyShare;
    if (S.minion <= 0 && alive < 60) { S.minion += tune.bossMinionEvery; const a = pick(); spawnEnemy('chaser', a); spawnEnemy('chaser', a + 0.08); }
    S.minionA -= dt * tune.spawnSpeed * tune.heavyShare;
    if (S.minionA <= 0 && alive < 60) { S.minionA += 12; spawnEnemy('archer', pick()); }
  }
}

// drawLen and drawW are the reach of the hit test, which the warning draws, so its red line shows
// exactly where the attack lands.
function hazardLane(e, dur, kind, drawLen, drawW) {
  const hz = { type: 'lane', x: e.x, z: e.z, dx: e.dirX, dz: e.dirZ, drawLen, drawW, t: 0, dur, owner: e.id, kind };
  state.hazards.push(hz); return hz;
}

function updateEnemy(e, dt) {
  const p = state.player;
  e.flash = Math.max(0, e.flash - dt * 6);
  e.touch = Math.max(0, e.touch - dt); e.xunCd = Math.max(0, e.xunCd - dt);
  if (e.slow > 0) { e.slow -= dt; if (e.slow <= 0) e.slowF = e.slowA = 0; }
  if (e.frozen > 0) { e.frozen -= dt; if (e.hz) e.hz.rate = 0; return; } // ice: no step, no blow, no countdown
  const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz) || 0.001;
  let slowF = e.slowF;
  for (const c of state.clouds) if (dist2(e.x, e.z, c.x, c.z) < c.r * c.r) slowF = Math.max(slowF, tune.cloudShadeSlow);
  const spd = e.spd * (1 - slowF) * groundSlow(e.x, e.z) * (e.crowd ? 1 + tune.crowdBonus : 1);
  const rate = 1 - e.slowA; // attack speed: its wind-ups and rests, and the warning it owns, run at this
  if (e.hz) e.hz.rate = rate;
  let mx = 0, mz = 0;
  e.st -= dt * rate;
  const k = e.kind;
  if (k === 'chaser') { mx = dx / d; mz = dz / d; }
  else if (k === 'archer') {
    if (e.rank && e.mode === 'move') { // to its place in the rank, quicker the further off
      const [sx, sz] = rankSlot(e.rank, e), l = Math.hypot(sx - e.x, sz - e.z), v = l < 0.05 ? 0 : Math.min(1.5, l / 0.4) / l; mx = (sx - e.x) * v; mz = (sz - e.z) * v;
    } else if (e.mode === 'move') {
      const keep = tune.archerKeep;
      const side = (e.id % 2 ? 1 : -1) * 0.6;
      if (d > keep + 1) { mx = dx / d; mz = dz / d; } else if (d < keep - 1.5) { mx = -dx / d; mz = -dz / d; } else { mx = -dz / d * side; mz = dx / d * side; }
      if (e.st <= 0 && d < keep + 4) {
        e.mode = 'aim'; e.st = tune.archerAim; e.dirX = dx / d; e.dirZ = dz / d;
        e.hz = hazardLane(e, tune.archerAim, 'bolt', 14, 1.1);
      }
    } else if (e.mode === 'aim') {
      if (e.hz) { e.hz.x = e.x; e.hz.z = e.z; }
      if (e.st <= 0) {
        state.bolts.push({ x: e.x + e.dirX * 0.6, z: e.z + e.dirZ * 0.6, vx: e.dirX * tune.boltSpeed, vz: e.dirZ * tune.boltSpeed, life: 14 / tune.boltSpeed, dmg: e.dmg, dodged: false, owner: e, src: e.rank ? 'rank' : 'archer' });
        removeHz(e); e.mode = 'move'; e.st = tune.archerEvery2 * (0.85 + rng() * 0.3); sfx('shoot');
      }
    }
  } else if (k === 'charger' || k === 'elite') {
    const windup = k === 'elite' ? tune.eliteWindup : tune.chargeWindup;
    const cdist = tune.chargeDist * (state.law === 'marsh' ? tune.marshChargeMult : 1) * (k === 'elite' ? 1.2 : 1);
    if (e.mode === 'move') {
      mx = dx / d; mz = dz / d;
      if (d < tune.chargeRange + (k === 'elite' ? 2 : 0) && e.st <= 0) {
        e.mode = 'wind'; e.st = windup; e.dirX = dx / d; e.dirZ = dz / d; e.credit = false; e.hitP = false;
        e.hz = hazardLane(e, windup, 'charge', cdist + e.r + 0.45, (e.r + 0.45) * 2); sfx('warn');
      }
    } else if (e.mode === 'wind') {
      e.yaw = Math.atan2(e.dirX, e.dirZ);
      if (e.st <= 0) { e.mode = 'charge'; e.left = cdist; if (e.hz) e.hz.live = true; }
    } else if (e.mode === 'charge') {
      const step = tune.chargeSpeed * (k === 'elite' ? 1.1 : 1) * dt;
      e.x += e.dirX * step; e.z += e.dirZ * step; e.left -= step;
      if (dist2(e.x, e.z, p.x, p.z) < (e.r + 0.45) ** 2 && !e.hitP) {
        if (p.inv > 0 && p.dash > -tune.dodgeInvuln) { e.credit = true; dodgeSuccess(); }
        else if (hurt(e.dmg, e.kind)) e.hitP = true;
      }
      if (pushOffRidge(e) || e.left <= 0 || Math.hypot(e.x, e.z) > state.radius - 0.5) {
        if (e.hz) { state.hazards.splice(state.hazards.indexOf(e.hz), 1); e.hz = null; }
        if (e.credit && !e.hitP) { toast('閃過衝鋒', 'good'); events.push({ type: 'dodgedCharge' }); }
        if (k === 'elite' && e.combo === 0) { e.combo = 1; e.mode = 'move'; e.st = 0.35; }
        else { e.combo = 0; e.mode = 'rest'; e.st = tune.chargeRest; }
      }
    } else if (e.mode === 'rest') { if (e.st <= 0) { e.mode = 'move'; e.st = 0.6 + rng() * 0.8; } }
    if (e.mode === 'move' && k === 'elite' && e.combo === 1 && e.st <= 0) {
      e.mode = 'wind'; e.st = 0.7; e.dirX = dx / d; e.dirZ = dz / d; e.credit = false; e.hitP = false;
      e.hz = hazardLane(e, 0.7, 'charge', cdist + e.r + 0.45, (e.r + 0.45) * 2); sfx('warn');
    }
  } else if (k === 'boss') updateBoss(e, dt, dx, dz, d);
  // Wind law moves everyone.
  if (state.wind.on > 0 && e.kind !== 'boss') { e.x += Math.sin(state.wind.dir) * tune.windPush * dt; e.z += Math.cos(state.wind.dir) * tune.windPush * dt; }
  // 兌's pool: an ordinary enemy inside the circle, from the start or walking in later, is snatched to
  // its middle and held there. One winding up or aiming is only drawn, so its warning never leaps onto you.
  let yanked = false; e.held = false;
  if (e.mode !== 'charge' && !passesRidge(e)) for (let i = state.pools.length - 1; i >= 0; i--) { // the newest pool has it
    const b = state.pools[i]; if (!inPool(b, e)) continue;
    e.held = true;
    if (e.pool !== b) { e.pool = b; e.yank = tune.duiYank; }
    const l = Math.hypot(b.x - e.x, b.z - e.z);
    if (e.yank > 0 && !WINDING.includes(e.mode)) { e.yank -= dt; const k = Math.pow(0.15, dt / tune.duiYank); e.x = b.x + (e.x - b.x) * k; e.z = b.z + (e.z - b.z) * k; yanked = true; }
    else if (l > 0.3) { const s = Math.min(l, tune.duiPull * dt); e.x += (b.x - e.x) / l * s; e.z += (b.z - e.z) / l * s; }
    break;
  }
  e.pack = e.held ? tune.duiPack : Math.min(1, e.pack + dt); // let go, they take their room back little by little
  if (yanked) mx = mz = 0;
  if (e.pushT > 0) { e.pushT -= dt; e.x += e.pushX * dt; e.z += e.pushZ * dt; mx = mz = 0; }
  if (mx || mz) [mx, mz] = steerRound(e, mx, mz);
  if (e.mode !== 'charge') { e.x += mx * spd * dt; e.z += mz * spd * dt; if (e.rank) e.yaw = Math.atan2(e.rank.dx, e.rank.dz); else if (mx || mz) e.yaw = Math.atan2(mx, mz); }
  if (e.mode !== 'charge') pushOffRidge(e);
  clampToField(e, 0.3);
  if (e.hz && (e.mode === 'wind' || e.mode === 'aim')) { e.hz.x = e.x; e.hz.z = e.z; } // drawn into a pool, its warning comes along
  // Contact. Dashing through a body does no harm, and is no successful dodge.
  if (e.mode !== 'charge' && !yanked && e.pushT <= 0 && e.touch <= 0 && dist2(e.x, e.z, p.x, p.z) < (e.r + 0.42) ** 2) {
    if (hurt(e.dmg, e.kind)) e.touch = 0.7;
  }
}

const BOSS_ATTACKS = ['charge', 'fan', 'wave'];
function updateBoss(e, dt, dx, dz, d) {
  const p = state.player;
  if (e.mode === 'enter') { if (e.st <= 0) { e.mode = 'move'; e.st = 1.0; } return; }
  if (e.mode === 'move') {
    if (d > 3.5) { e.x += dx / d * e.spd * dt; e.z += dz / d * e.spd * dt; e.yaw = Math.atan2(dx, dz); }
    if (e.st <= 0) {
      const atk = BOSS_ATTACKS[e.atk % 3]; e.atk += 1 + (rng() < 0.3 ? 1 : 0);
      e.dirX = dx / d; e.dirZ = dz / d; e.yaw = Math.atan2(dx, dz); e.credit = false; e.hitP = false;
      if (atk === 'charge') { e.mode = 'bwind'; e.st = tune.bossWindup; e.hz = hazardLane(e, tune.bossWindup, 'charge', 16 + e.r + 1.2, (e.r + 1.2) * 2); }
      else if (atk === 'fan') {
        e.mode = 'bfan'; e.st = 1.3;
        e.hz = { type: 'wedge', x: e.x, z: e.z, dir: Math.atan2(dx, dz), arc: tune.fanAngle * Math.PI / 180, r: tune.fanRange, t: 0, dur: 1.3, owner: e.id };
        state.hazards.push(e.hz);
      } else {
        e.mode = 'bwave'; e.st = 1.0; e.waves = 0; e.waveT = 0; e.waveSet = { over: false };
        e.hz = { type: 'circle', x: e.x, z: e.z, r: 14, t: 0, dur: 1.0, owner: e.id, outlineOnly: true };
        state.hazards.push(e.hz);
      }
      sfx('warn');
    }
  } else if (e.mode === 'bwind') {
    if (e.st <= 0) { e.mode = 'bcharge'; e.left = 16; if (e.hz) e.hz.live = true; }
  } else if (e.mode === 'bcharge') {
    const s = 18 * dt; e.x += e.dirX * s; e.z += e.dirZ * s; e.left -= s;
    if (dist2(e.x, e.z, p.x, p.z) < (e.r + 1.2) ** 2 && !e.hitP) {
      if (p.inv > 0 && p.dash > -tune.dodgeInvuln) { e.credit = true; dodgeSuccess(); } else if (hurt(tune.bossChargeDmg, 'boss')) e.hitP = true;
    }
    if (e.left <= 0 || Math.hypot(e.x, e.z) > state.radius - 1) {
      removeHz(e);
      if (e.credit && !e.hitP) { toast('閃過巡天者的衝鋒', 'good'); }
      e.mode = 'move'; e.st = tune.bossRest;
    }
  } else if (e.mode === 'bfan') {
    if (e.st <= 0) {
      const hz = e.hz, a = Math.atan2(p.x - hz.x, p.z - hz.z), dd = Math.hypot(p.x - hz.x, p.z - hz.z);
      if (state.ridge && ridgeBetween(state.ridge, hz.x, hz.z, p.x, p.z)) ridgeStops(e); // the rock stops his arrows
      else if (dd < hz.r && Math.abs(angDiff(a, hz.dir)) < hz.arc / 2) { if (p.inv > 0 && p.dash > -tune.dodgeInvuln) dodgeSuccess(); else hurt(tune.bossFanDmg, 'boss'); }
      for (let i = 0; i < 26; i++) { // the arrows land
        const aa = hz.dir + (rng() - 0.5) * hz.arc, rr = 1.5 + rng() * (hz.r - 1.5);
        state.fx.push({ type: 'rain', x: hz.x + Math.sin(aa) * rr, z: hz.z + Math.cos(aa) * rr, t: 0, dur: 0.35 + rng() * 0.2 });
      }
      removeHz(e); e.mode = 'move'; e.st = tune.bossRest; sfx('rain');
    }
  } else if (e.mode === 'bwave') {
    if (e.st <= 0) {
      if (e.hz) removeHz(e);
      e.waveT -= dt;
      if (e.waveT <= 0 && e.waves < 3) { e.waves++; e.waveT = 0.65; if (!e.waveSet.over) { state.hazards.push({ type: 'wave', x: e.x, z: e.z, r: 0.5, max: 14, t: 0, hit: false, owner: e.id, set: e.waveSet }); sfx('wave'); } }
      if (e.waves >= 3 && e.waveT <= 0) { e.mode = 'move'; e.st = tune.bossRest; }
    }
  }
}
function removeHz(e) { if (e.hz) { const i = state.hazards.indexOf(e.hz); if (i >= 0) state.hazards.splice(i, 1); e.hz = null; } }

// ---- Weight: the camera shakes, the game holds still a moment. Neither changes a rule.
function shake(a) { state.shake = Math.max(state.shake, a); }
function hold(sec, small) {
  if (small && state.totalTime - state.stopAt < tune.stopEvery) return;
  state.stop = Math.max(state.stop, sec); state.stopAt = state.totalTime;
}
const COMBO_MARKS = [50, 100, 200, 300, 500, 800, 1200];
function countCombo(n) { // n fell in this instant
  if (state.totalTime - state.comboAt > tune.comboGap) state.combo = 0;
  const was = state.combo; state.combo += n; state.comboAt = state.totalTime; state.comboBest = Math.max(state.comboBest, state.combo);
  const m = COMBO_MARKS.find(x => was < x && state.combo >= x);
  if (m) sfx('combo'); // the number itself is on the right
}

// ---- Damage -------------------------------------------------------------------------------
function link(name, text) { // two trigrams worked together (through a branch, or 兌's pool): say so, first time large, then now and again
  const now = state.totalTime;
  if (!state.linkSeen[name]) { state.linkSeen[name] = true; toast(`連動：${text}`, 'link', 3.2); state.linkLast[name] = now; events.push({ type: 'link', name }); return; }
  if (now - (state.linkLast[name] || -99) > 9) { state.linkLast[name] = now; toast(`連動：${text}`, 'link', 1.8); }
}
const critChance = () => tune.baseCrit + (br('qian_crit') ? tune.qianCritUp : 0);
// o: src the trigram; proc an added hit, dot damage over time, neither a direct hit; crit a sure
// critical; bolt an added lightning bolt, the one added hit 附火 lets set fire.
function damage(e, amt, o) {
  if (e.dead) return;
  const v = o.volley || curVolley;
  if (v && !v.hit) { v.hit = true; state.rec.volleyHits++; } // a volley that met an enemy, counted once
  const direct = !o.proc && !o.dot, crit = direct && (o.crit || rng() < critChance());
  const a = amt * (e.crowd ? 1 + tune.crowdVuln : 1) * (crit ? tune.critMult : 1);
  state.dmgBy[o.src] = (state.dmgBy[o.src] || 0) + a;
  e.hp -= a; e.flash = Math.min(1, e.flash + (o.dot ? 0.25 : 0.8));
  if (!o.dot) { // a number for every blow; past the limit the oldest goes first
    state.nums.push({ x: e.x, z: e.z, side: ((e.id * 7) % 5 - 2) * 0.18, v: Math.round(a), crit, t: 0, dur: crit ? 0.7 : 0.45 });
    if (state.nums.length > tune.dmgNumbers) state.nums.shift();
  }
  if (e.hp <= 0) { e.hp = 0; e.dead = true; state.deaths.push({ e, o, v }); }
  if (direct) {
    const pool = state.pools.find(b => inPool(b, e));
    if (pool) state.queue.push(() => share(pool, e, a, o.src));
    if (!e.dead && state.fused && state.fused.key === o.src) fusedHit(e, o.from);
    if (crit && br('zhen_crit')) state.queue.push(() => critBolt(e, o.src));
  }
  if (!e.dead && o.src !== 'li' && br('li_ignite') && (direct || o.bolt)) { applyBurn(e); link('fire', '其他卦技點燃了敵人'); }
}
// Added hits wait here until the step's direct hits are done. None of them queues another.
function runQueue() { while (state.queue.length) state.queue.shift()(); }
const inPool = (b, e) => dist2(b.x, b.z, e.x, e.z) < (b.r + e.r) * (b.r + e.r);
function share(pool, from, a, src) { // 兌: part of a wound in the pool goes to one other enemy in it
  let to = null, bd = 1e9;
  for (const f of state.enemies) {
    if (f === from || f.dead || !inPool(pool, f)) continue;
    const d = dist2(from.x, from.z, f.x, f.z); if (d < bd) { bd = d; to = f; }
  }
  if (!to) return;
  state.fx.push({ type: 'share', x: from.x, z: from.z, x1: to.x, z1: to.z, t: 0, dur: 0.25 });
  damage(to, a * (br('dui_share') ? tune.duiShareUp : tune.duiShare), { src: 'dui', proc: true });
  if (src !== 'dui') link('share', '水澤把傷害傳給另一名敵人');
}
function critBolt(e, src) { // 雷鳴
  const p = state.player; if (p.critBolt > 0) return;
  const to = e.dead ? nearest(e.x, e.z, tune.zhenJumpRange) : e; if (!to) return;
  p.critBolt = tune.zhenCritEvery;
  bolt(to.x, to.z, 0.6); damage(to, pct(tune.zhenCritCoef), { src: 'zhen', proc: true, bolt: true });
  if (src !== 'zhen') link('crit', '暴擊引來一道落雷');
}
function dodgeBolt() { // 驚動
  const p = state.player, to = nearest(p.x, p.z, reach(skill('zhen'))); if (!to) return;
  bolt(to.x, to.z, 0.6); damage(to, pct(tune.zhenDodgeCoef), { src: 'zhen', proc: true, bolt: true });
  link('dodge', '閃過攻擊，落雷擊中敵人');
}
// ---- The fused skill's added effect, on its direct hits only ---------------------------------
function fuse(key) {
  const F = fusionOf(state.art.key, key), s = skill(key); if (!F || !s || state.fused) return;
  s.fused = true; state.fused = { key, art: F.art, bits: F.bits, name: hexName(F.bits), at: state.totalTime };
  hold(0.25); shake(0.6); toast(`本命卦：${state.fused.name}`, 'link', 3.6); sfx('fuse');
  if (tune.burst === 'on' && tune.volley === 'on') state.bursts++; // it announces itself: one free volley
  events.push({ type: 'fuse', key, art: F.art, name: state.fused.name });
}
function fusedHit(e, from) {
  if (state.fused.art === 'mirror') { if (state.fused.key !== 'dui') freeze(e); } // the lake freezes as it closes
  else if (state.fused.key !== 'dui') pushAway(e, from || state.player, tune.fusePush); // the lake pushes as it closes, not as it draws in
}
function pushAway(e, from, dist) { // never one winding up or charging: its warning must not leap
  if (passesRidge(e) || e.mode === 'charge' || WINDING.includes(e.mode) || state.totalTime - e.pushAt < tune.fusePushEvery) return;
  let dx = from.vx ?? e.x - from.x, dz = from.vz ?? e.z - from.z; const l = Math.hypot(dx, dz) || 1;
  e.pushAt = state.totalTime; e.pushT = PUSH_TIME; e.pushX = dx / l * dist / PUSH_TIME; e.pushZ = dz / l * dist / PUSH_TIME;
}
const PUSH_TIME = 0.15;
function freeze(e) { // 古鏡: it stops where it is, its warning with it
  if (e.kind === 'boss') return;
  if (e.kind === 'elite') { applySlow(e, 0.5, 0.5, 2); return; }
  if (state.totalTime - e.frozeAt < tune.fuseFreezeEvery) return;
  e.frozeAt = state.totalTime; e.frozen = tune.fuseFreeze;
}
// What the fused skill fells, or what falls while frozen, bursts into ice. Ice never makes more ice.
function shatter(e, o) {
  if (!state.fused || state.fused.art !== 'mirror' || o.ice || !(e.frozen > 0 || o.back || (o.src === state.fused.key && !o.proc && !o.dot))) return;
  const x = e.x, z = e.z; state.shatters++;
  state.fx.push({ type: 'ice', x, z, r: tune.fuseShatterR, a: e.phase, t: 0, dur: 0.55 }); sfx('ice');
  state.queue.push(() => near(x, z, tune.fuseShatterR, f => damage(f, pct(tune.fuseShatter, skill(state.fused.key)), { src: state.fused.key, proc: true, ice: true })));
}
// 銅印: what the fused skill fells flies off as a rock, the way it was struck. A rock never makes a rock.
function toRock(e, o) {
  if (!state.fused || state.fused.art !== 'seal' || o.rock || o.dot || o.src !== state.fused.key || o.proc || state.rocks.length >= tune.fuseRockMax || state.totalTime - state.rockAt < tune.fuseRockEvery) return;
  if (['kun', 'kan', 'zhen'].includes(o.src)) return; // these send theirs out with each cast
  const from = o.from || state.player; let dx = from.vx ?? e.x - from.x, dz = from.vz ?? e.z - from.z; const l = Math.hypot(dx, dz);
  if (l < 0.05) { dx = Math.sin(e.phase); dz = Math.cos(e.phase); } else { dx /= l; dz /= l; }
  // It rolls across, round you, through those closing in; straight on it would leave the screen at once.
  const p = state.player, ox = e.x - p.x, oz = e.z - p.z, d = Math.hypot(ox, oz) || 1, side = dx * oz - dz * ox >= 0 ? 1 : -1, turn = state.rocksMade % 2 ? side : -side;
  dx = -oz / d * turn * 0.96 - ox / d * 0.28; dz = ox / d * turn * 0.96 - oz / d * 0.28;
  state.rockAt = state.totalTime; e.rolled = true; rollRock(e.x, e.z, dx, dz);
}
const fusedAs = (art, key) => !!state.fused && state.fused.art === art && state.fused.key === key;
function ringRocks(x, z) { // every way from one spot; a turn each time, so the gaps move
  const n = Math.min(tune.fuseRing, tune.fuseRockMax - state.rocks.length), a0 = state.rocksMade * 0.7;
  for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; rollRock(x + Math.sin(a), z + Math.cos(a), Math.sin(a), Math.cos(a)); }
}
// 山水蒙: boulders out of the sky. Each picks its spot as it starts to fall: the thickest crowd in sight
// that no other boulder is on its way to.
function fallSpot() {
  const p = state.player, R = tune.fallR, taken = state.falls.filter(f => f.on); let best = null, most = 0;
  for (const e of state.enemies) {
    if (e.dead || dist2(e.x, e.z, p.x, p.z) > tune.fallRange ** 2 || e.z - p.z > tune.fallDown || taken.some(f => dist2(f.x, f.z, e.x, e.z) < R * R)) continue;
    let n = passesRidge(e) ? 3 : 0; near(e.x, e.z, R, () => { n++; }); if (n > most) { most = n; best = e; }
  }
  return best;
}
function updateFalls(dt) {
  for (const f of state.falls) {
    if (!f.on) { f.wait -= dt; if (f.wait > 0) continue; const e = fallSpot(); if (!e) { f.done = true; continue; } f.on = true; f.x = e.x; f.z = e.z; f.t = 0; state.rocksMade++; continue; }
    f.t += dt; if (f.t < tune.fallTime) continue;
    f.done = true; near(f.x, f.z, tune.fallR, e => damage(e, pct(tune.fallCoef, skill('kan')), { src: 'kan', proc: true, rock: true, volley: f.volley }));
    state.fx.push({ type: 'boulder', x: f.x, z: f.z, a: f.a, r: tune.fallR, t: 0, dur: 0.6 }); shake(0.2); sfx('fall');
  }
  state.falls = state.falls.filter(f => !f.done);
}
function rollRock(x, z, dx, dz) {
  state.rocksMade++; sfx('rock'); shake(0.12);
  state.rocks.push({ x, z, vx: dx * tune.fuseRockSpeed, vz: dz * tune.fuseRockSpeed, left: tune.fuseRockDist, far: tune.fuseRockDist, spin: 0, hit: [], dmg: pct(tune.fuseRock, skill(state.fused.key)) });
}
function updateRocks(dt) {
  for (const k of state.rocks) {
    k.x += k.vx * dt; k.z += k.vz * dt; k.left -= tune.fuseRockSpeed * dt; k.spin += dt * 14;
    near(k.x, k.z, tune.fuseRockR, e => {
      if (k.hit.length >= tune.fuseRockHits || k.hit.includes(e.id)) return;
      k.hit.push(e.id); damage(e, k.dmg, { src: state.fused.key, proc: true, rock: true }); if (!e.dead) pushAway(e, k, tune.fusePush * 1.6);
    });
    if (k.hit.length >= tune.fuseRockHits || Math.hypot(k.x, k.z) > state.radius) k.left = 0;
  }
  state.rocks = state.rocks.filter(k => k.left > 0);
}
function closeLake(b) { // 山澤損: what the lake held is blown apart
  if (!state.fused || state.fused.key !== 'dui') return;
  if (state.fused.art === 'mirror') { near(b.x, b.z, b.r, freeze); state.fx.push({ type: 'ice', x: b.x, z: b.z, r: b.r, a: 0, t: 0, dur: 0.4 }); sfx('ice'); return; }
  const hits = []; near(b.x, b.z, b.r, e => hits.push(e));
  for (const e of hits) { damage(e, pct(tune.fuseBurst, skill('dui')), { src: 'dui', proc: true }); if (!e.dead) { e.held = false; e.pushAt = -9; pushAway(e, b, tune.fuseThrow); } }
  if (hits.length) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; rollRock(b.x + Math.sin(a), b.z + Math.cos(a), Math.sin(a), Math.cos(a)); } // eight rocks, every way
  state.fx.push({ type: 'blast', x: b.x, z: b.z, r: b.r, t: 0, dur: 0.4, c: 'dui' }); sfx('blast'); if (hits.length >= 5) shake(0.2);
}
function applySlow(e, move, atk, time) {
  if (e.kind === 'boss') return;
  const k = e.kind === 'elite' ? tune.eliteSlowK : 1;
  e.slow = Math.max(e.slow, time); e.slowF = Math.max(e.slowF, move * k); e.slowA = Math.max(e.slowA, atk * k);
}
function applyBurn(e) { // a second fire only starts the time again; the next tick keeps its moment
  if (e.burn <= 0) e.burnNext = tune.dotTick;
  e.burn = tune.burnTime; e.burnDps = pct(br('li_hot') ? tune.burnCoefUp : tune.burnCoef, skill('li'));
}
function heal(v) { // what is over the maximum becomes a shield with 承載
  const p = state.player, used = Math.min(p.maxHp - p.hp, v);
  p.hp += used;
  if (v > used && br('kun_shield')) p.shield = Math.min(shieldCap(), p.shield + v - used);
}
const shieldCap = () => state.player.maxHp * tune.kunShieldCap;
// How they fell (GDD ch.07), read before the bodies are gone. list: the counted ones of this instant.
function recordKills(list) {
  const R = state.rec, p = state.player, n = list.length, now = state.totalTime;
  R.killAll += n;
  if (state.stageT < 30) {
    R.openKills += n;
    if (liveGates().some(a => dist2(Math.sin(a) * ARENA.outer, Math.cos(a) * ARENA.outer, p.x, p.z) < tune.gateNear ** 2)) { R.gateKills += n; done(0); }
  }
  for (let i = 0; i < n; i++) state.recent.push({ t: now, told: false }); // a crowd falling at once
  state.recent = state.recent.filter(k => now - k.t <= tune.massTime);
  if (state.recent.length >= tune.massN) { for (const k of state.recent) if (!k.told) { k.told = true; R.massKills++; } done(1); }
  let round = 0; for (const e of state.enemies) if (dist2(e.x, e.z, p.x, p.z) < tune.roundNear ** 2) round++; // those falling now included
  if (round >= tune.roundN) { R.roundKills += n; if (n >= 3) done(2); }
  if (now - state.dodgedAt <= tune.counterTime) { R.counterKills += n; state.counterRun += n; if (state.counterRun >= 5) done(3); }
  for (const d of list) if (d.v && !d.v.free) { d.v.kills = (d.v.kills || 0) + 1; if (d.v.kills === tune.clearN) { R.clears++; done(4); } }
}
function done(line) { // one of the six was just done: call it out, and its line flares
  if (line === state.restLine) return;
  state.lineAt[line] = state.totalTime; if (state.totalTime - (state.deedAt[line] ?? -9) >= 1) { state.deedAt[line] = state.totalTime; events.push({ type: 'deed', line: line + 1 }); }
  if (state.totalTime - state.shoutAt[line] < tune.shoutEvery || (state.shout && state.totalTime - state.shout.t < 0.7)) return;
  state.shoutAt[line] = state.totalTime; state.shout = { line, t: state.totalTime }; sfx('shout');
}
function updateLines(dt) { // the guardian's line, and the reward of a line fully lit
  const R = state.rec, p = state.player;
  if (state.phase === 'boss') {
    const b = state.enemies.find(e => e.id === state.bossId); R.bossFight += dt;
    if (b && dist2(b.x, b.z, p.x, p.z) < tune.bossNear ** 2) { R.bossClose += dt; if (R.bossClose > 2) done(5); }
  }
  if (state.phase === 'clear' || tune.burst !== 'on' || tune.volley !== 'on') return;
  for (const r of yaoRows()) if (!r.rest && r.score >= 1 && !state.lit[r.line]) {
    state.lit[r.line] = true; state.bursts++; toast(`${YAO_NAMES[r.line]}全亮：免費齊發！`, 'link', 2.4); sfx('lit');
  }
  if (state.bursts > 0 && p.dash <= 0 && fireVolley(true)) state.bursts--;
}
function resolveDeaths() {
  const all = state.deaths.splice(0); if (!all.length) return;
  countCombo(all.length);
  const counted = all.filter(d => d.e.counts); if (counted.length) recordKills(counted);
  for (const d of all) kill(d.e, d.o);
  if (all.length >= tune.manyKills) { hold(tune.stopMany, true); shake(0.14); }
}
function kill(e, o) {
  const p = state.player, R = state.rec;
  shatter(e, o); toRock(e, o);
  R.kills++; state.kills++;
  if (!e.rolled) state.pops.push({ x: e.x, z: e.z, r: e.r, kind: e.kind, a: e.phase, t: 0, dur: 0.4 });
  state.score += e.xp;
  let v = e.xp * (state.law === 'plenty' ? tune.plentyXp : 1);
  if (state.stage === 1 && state.stageT < 30) v = Math.max(v, tune.firstXp);
  state.xpLeft.push({ t: state.totalTime, v }); while (state.totalTime - state.xpLeft[0].t > tune.prizeTime) state.xpLeft.shift(); // what the prize is measured by
  if (e.kind === 'boss' || e.kind === 'elite') {
    for (let i = 0; i < 10; i++) state.gems.push({ x: e.x + (rng() - 0.5) * 3, z: e.z + (rng() - 0.5) * 3, v: v / 10, fly: 0 });
  } else state.gems.push({ x: e.x, z: e.z, v, fly: 0 });

  dropLoot(e);
  state.killBy[o.src] = (state.killBy[o.src] || 0) + 1; state.killKind[e.kind] = (state.killKind[e.kind] || 0) + 1;
  if (e.kind === 'elite') { hold(tune.stopElite); shake(0.45); sfx('blast'); toast('犀王倒下，留下一只寶箱', 'link', 2.6); }
  if (e.kind === 'boss') { hold(tune.stopBoss); shake(0.8); state.phase = 'clear'; state.clearT = 0; state.hazards = []; sfx('clear'); events.push({ type: 'bossDown' }); }
  sfx('kill');
}

// A little chance, and never a long wait: each kind of drop has a longest time without one.
function dropLoot(e) {
  const now = state.totalTime, elite = e.kind === 'elite', p = state.player;
  // one lies on the ground at most: a store of them would undo every wound at once
  if (state.pills.length) { /* wait till it is taken */ } else if (rng() < tune.pillChance || now - state.pillAt >= (p.hp < p.maxHp * tune.pillLow ? tune.pillLowEvery : tune.pillEvery)) { state.pillAt = now; state.pills.push({ x: e.x + 0.3, z: e.z, t: 0 }); }
  if (elite || rng() < tune.boostChance || now - state.boostAt >= (state.boostN ? tune.boostEvery : tune.boostFirst)) { state.boostAt = now; state.boostN++; dropBoost(e); }
  if (elite) state.chests.push({ x: e.x, z: e.z });
}
function dropBoost(e) { // a kind not yet full, and not already lying there enough to fill it
  const kinds = BOOST_ORDER.filter(k => state.boosts[k] + state.drops.filter(d => d.kind === k).length < tune.boostMax);
  if (kinds.length) state.drops.push({ kind: kinds[Math.floor(rng() * kinds.length)], x: e.x - 0.3, z: e.z, fly: 0 });
}
const boost = k => state.boosts[k] * tune[BOOSTS[k].per]; // what the run's drops of this kind add up to

function hurt(amt, src) {
  const p = state.player;
  if (p.inv > 0 || p.hurt > 0 || state.phase === 'clear') return false;
  amt = Math.round(amt * tune.enemyDmgScale * (state.stage > 1 ? tune.stage2Dmg : 1));
  let a = amt;
  if (p.shield > 0) { const s = Math.min(p.shield, a); p.shield -= s; a -= s; p.shieldAt = state.totalTime; if (p.shield <= 0) p.shieldBroke = state.totalTime; } // the two times are for the view
  state.hurtBy[src] = (state.hurtBy[src] || 0) + amt;
  p.hp -= a; state.rec.dmgTaken += amt; p.hurt = tune.hurtInvuln; p.dashHurt = true; state.hurtFlash = 1; shake(0.22);
  sfx('hurt'); events.push({ type: 'hurt', amt, src, hp: Math.round(p.hp), x: Math.round(p.x), z: Math.round(p.z) });
  if (p.hp <= 0) { p.hp = 0; state.dead = true; }
  return true;
}

// ---- Dodge --------------------------------------------------------------------------------
const dodgeMax = () => tune.dodgeCharges + (br('xun_dodge') ? tune.xunDodgeUp : 0);
function tryDodge(mx, mz) {
  const p = state.player;
  if (p.charges < 1 || p.dash > 0) return;
  let dx = mx, dz = mz;
  if (!dx && !dz) { dx = Math.sin(p.face); dz = Math.cos(p.face); }
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  p.charges--; p.dash = tune.dodgeTime; p.inv = tune.dodgeInvuln; p.dx = dx; p.dz = dz; p.dodgeN++; p.dodgeOk = false; p.zones = dangerZones(); p.dashHurt = false;
  sfx('dodge'); events.push({ type: 'dodge', inWarning: p.zones.length });
  if (br('xun_gust')) state.gusts.push({ x: p.x, z: p.z, r: tune.xunGustRadius, t: 0, dur: tune.xunGustTime, next: tune.dotTick });
}
// The red warnings you stand in: a charge's lane, an archer's line of aim, the guardian's fan. They count
// from the moment they show, for where they lie never changes after that.
function dangerZones() {
  const p = state.player;
  return state.enemies.filter(e => !e.dead && e.hz && (e.hz.type === 'lane' || e.hz.type === 'wedge') && inZone(e.hz, e, p.x, p.z)).map(e => ({ e, hz: e.hz }));
}
function inZone(h, e, x, z) {
  const rx = x - h.x, rz = z - h.z;
  if (h.type === 'wedge') return Math.hypot(rx, rz) < h.r && Math.abs(angDiff(Math.atan2(rx, rz), h.dir)) < h.arc / 2;
  const u = rx * h.dx + rz * h.dz, done = h.kind === 'charge' ? (e.x - h.x) * h.dx + (e.z - h.z) * h.dz - e.r : 0; // of a lane, the part yet to be crossed
  return u > done && u < h.drawLen && Math.abs(-rx * h.dz + rz * h.dx) < h.drawW / 2;
}
// A successful dodge (GDD ch.02): while invulnerable you met an attack that would have hit: a charge,
// an arrow, the fan of arrows or a shock ring; or you dashed clear of a red warning you stood in. Never a body, never an empty dash. Once a dash.
function dodgeSuccess() {
  const p = state.player;
  if (p.dodgeOk) return;
  p.dodgeOk = true; state.rec.dodges++; state.dodgedAt = state.totalTime; state.counterRun = 0; state.dodgeFlash = 1;
  if (br('zhen_dodge')) state.queue.push(dodgeBolt);
  if (state.art.key === 'mirror') armVolley();
  events.push({ type: 'dodgeHit' });
}

// ---- The artifact and its volley (GDD ch.05) ------------------------------------------------
// The action arms a volley; it goes off once you are not dashing and any skill has a target, and is
// held until then. Then the wait runs, and nothing done during it counts. Only the player's action
// arms one, never a hit or a kill, so a volley cannot call the next.
let curVolley = null; // the volley whose casts are being made now; what they throw carries it
function armVolley() { const a = state.art; if (tune.volley === 'on' && a.wait <= 0) a.held = true; }
function updateArtifact(dt) {
  const a = state.art, p = state.player;
  if (tune.volley !== 'on') { a.t = 0; a.wait = 0; a.held = false; return; }
  if (a.wait > 0) { a.wait = Math.max(0, Math.min(a.wait, tune.volleyWait) - dt); if (a.wait < EPS) a.wait = 0; a.t = 0; return; }
  if (a.key === 'seal') { // hold your ground: a circle round where you were; leave it and it starts again round you
    if (a.t > 0 && dist2(p.x, p.z, a.x, a.z) <= tune.sealRadius * tune.sealRadius + EPS) a.t += dt;
    else { a.x = p.x; a.z = p.z; a.t = dt; }
    if (a.t >= tune.sealStand - EPS) armVolley();
  }
  if (a.held && p.dash <= 0) fireVolley();
}
// free: the gift of a line fully lit. It counts for no line and leaves the artifact's wait alone.
function fireVolley(free = false) { // a normal cast of each skill, its own cooldown left alone; false: no target at all
  const a = state.art, v = { hit: free, free }; let n = 0;
  curVolley = v;
  for (const s of state.skills) if ((s.key === 'xun' && sweepXun(s)) | CASTS[s.key](s)) { n++; s.volleyAt = state.t; }
  curVolley = null;
  if (!n) return false;
  if (!free) { a.held = false; a.t = 0; a.wait = tune.volleyWait; state.volleyN++; state.rec.volleys++; }
  state.fx.push({ type: 'volley', x: state.player.x, z: state.player.z, r: free ? 6 : 2.6, t: 0, dur: 0.4 });
  if (!state.volleySeen && !free) { state.volleySeen = true; toast(`${ARTIFACTS[a.key].name}：所有卦技齊發`, 'link', 3.2); }
  sfx('volley'); shake(free ? 0.3 : 0.1); events.push({ type: free ? 'burst' : 'volley', n });
  return true;
}
function sweepXun(s) { // 巽: the blades sweep out once over all they can reach, whatever the gap between touches
  const p = state.player, r = bladeRadius() + tune.xunHitR * lvArea(s), hits = []; near(p.x, p.z, r, e => hits.push(e));
  if (!hits.length) return false;
  for (const e of hits) damage(e, pct(tune.volleyXunCoef, s), { src: 'xun' });
  state.fx.push({ type: 'sweep', x: p.x, z: p.z, r, t: 0, dur: 0.3 });
  return true;
}

// ---- Skills -------------------------------------------------------------------------------
const lvMul = s => (1 + tune.lvDmg * Math.floor(s.lv / 2)) * (s.fused ? (s.key === 'dui' ? tune.fuseDmgDui : tune.fuseDmg) : 1); // levels 2, 4, 6 and 8 raise a skill's own damage
const lvArea = s => 1 + tune.lvArea * Math.floor(s.lv / 2); // and its reach: a radius, 艮's length, 乾's width
const reach = s => tune.detectRange * (1 + tune.lvReach * Math.floor(s.lv / 2)); // how far it finds a target, and flies: it grows with the skill
const manyOf = s => 1 + Math.floor(s.lv / tune.moreEvery); // how many a cast sends, for the trigrams that aim
function targets(range, n, skip = []) { // that many enemies to aim at, never one twice
  const p = state.player, out = [];
  while (out.length < n) { const t = target(p.x, p.z, range, [...skip, ...out]); if (!t) break; out.push(t); }
  return out;
}
const worldDmg = () => state.law === 'cloud' ? tune.cloudDmgMult : 1;
// A share of the base damage. With a skill, its level counts; without (a branch's added hit), not.
const pct = (coef, s) => tune.baseDmg * coef * (s ? lvMul(s) : 1) * worldDmg();
const attackSpeed = () => tune.castRate + tune.lvHaste * (state.level - 1) + boost('haste');
const cdOf = key => tune[(key === 'xun' ? 'xunFly' : key) + 'Cd'] * (state.law === 'cloud' ? tune.cloudCdMult : 1) / attackSpeed();
const anyWithin = r => { const p = state.player; let y = false; near(p.x, p.z, r, () => { y = true; }); return y; };
const qianSureNext = s => ((s.casts || 0) + 1) % tune.qianSureEvery === 0;

function castQian(s) {
  const p = state.player, all = targets(reach(s), manyOf(s));
  if (!all.length) return false;
  const crit = qianSureNext(s), base = Math.atan2(all[0].x - p.x, all[0].z - p.z);
  s.casts = (s.casts || 0) + 1;
  const sword = (a, dmg) => state.shots.push({ x: p.x, z: p.z, vx: Math.sin(a) * tune.qianSpeed, vz: Math.cos(a) * tune.qianSpeed,
    life: reach(s) / tune.qianSpeed, dmg, wide: lvArea(s), pierce: s.fused ? Infinity : br('qian_pierce') ? tune.qianPierceUp : tune.qianPierce, hit: [], crit, volley: curVolley });
  for (const e of all) sword(Math.atan2(e.x - p.x, e.z - p.z), pct(tune.qianCoef, s));
  if (br('qian_side')) for (let i = 0; i < tune.qianSideN; i++) sword(base + (i % 2 ? -1 : 1) * tune.qianSideAngle * (1 + Math.floor(i / 2)), pct(tune.qianSideCoef));
  sfx('sword'); return true;
}
function castKan(s) {
  const p = state.player, R = (br('kan_big') ? tune.kanBigRadius : tune.kanRadius) * lvArea(s);
  if (!anyWithin(R)) return false;
  const ring = { type: 'tide', x: p.x, z: p.z, r: 0.3, R, t: 0, dur: tune.kanSpread, hit: [], dmg: pct(tune.kanCoef, s), volley: curVolley };
  state.fx.push(ring);
  if (br('kan_echo')) state.fx.push({ ...ring, hit: [], dmg: ring.dmg * tune.kanEchoMult, proc: true, delay: tune.kanEchoDelay });
  if (fusedAs('mirror', 'kan')) state.fx.push({ ...ring, hit: [], r: R, dmg: ring.dmg * tune.fuseBack, proc: true, back: true, delay: tune.kanSpread });
  if (fusedAs('seal', 'kan')) for (let i = 0; i < tune.fallN; i++) state.falls.push({ on: false, wait: i * tune.fallGap, // the first come down before the water gets there, the rest between two waves
     a: i * 2.4, volley: curVolley });
  sfx('tide'); return true;
}
function castXun(s) { // the blade that flies: at an enemy the circle does not reach
  const p = state.player, r = bladeRadius() + tune.xunHitR * lvArea(s), inside = state.enemies.filter(e => dist2(p.x, p.z, e.x, e.z) < (r + e.r) * (r + e.r));
  const all = targets(reach(s), manyOf(s), inside); if (!all.length) return false;
  for (const t of all) { const a = Math.atan2(t.x - p.x, t.z - p.z);
  state.shots.push({ src: 'xun', x: p.x, z: p.z, vx: Math.sin(a) * tune.xunFlySpeed, vz: Math.cos(a) * tune.xunFlySpeed, life: reach(s) / tune.xunFlySpeed,
    dmg: pct(tune.xunFlyCoef, s), wide: lvArea(s), pierce: tune.xunFlyPierce, hit: [], volley: curVolley }); }
  sfx('sword'); return true;
}
function castGen(s) {
  const p = state.player, all = targets(reach(s), manyOf(s)), t = all[0];
  if (!t) return false;
  const l = Math.hypot(t.x - p.x, t.z - p.z) || 1, ux = -(t.z - p.z) / l, uz = (t.x - p.x) / l; // across the way to you
  const g = { x: t.x, z: t.z, ux, uz, len: tune.genLen * (br('gen_long') ? 1 + tune.genLenUp : 1) * lvArea(s) * (fusedAs('seal', 'gen') ? tune.fuseLong : 1), wide: tune.genWide, t: 0, dur: tune.genTime, returned: false };
  const hits = new Set(), quake = tune.genQuake * lvArea(s);
  for (const o of all) { // the rock rises under the first; under the others the ground only breaks
    const at = { ...g, x: o.x, z: o.z }; near(at.x, at.z, g.len / 2 + quake + 1, e => { if (ridgeDist(at, e.x, e.z) <= e.r + quake) hits.add(e); });
    for (const k of [-0.35, 0, 0.35]) state.fx.push({ type: 'blast', x: o.x + ux * g.len * k, z: o.z + uz * g.len * k, r: quake + 0.4, t: 0, dur: 0.3, c: 'gen' });
  }
  for (const e of hits) damage(e, pct(tune.genCoef, s), { src: 'gen' });
  const out = k => Math.hypot(g.x + k * g.len / 2 * ux, g.z + k * g.len / 2 * uz) > state.radius;
  while (g.len >= tune.genMinLen && (out(1) || out(-1))) g.len -= 0.25; // at the rim: shorter, or only the hit
  if (state.ridge) endRidge();
  if (g.len >= tune.genMinLen) state.ridge = g;
  state.fx.push({ type: 'blast', x: g.x, z: g.z, r: 1, t: 0, dur: 0.25, c: 'gen' });
  sfx('rock'); return true;
}
function endRidge() {
  const g = state.ridge; state.ridge = null;
  if (fusedAs('seal', 'gen')) for (let i = 0; i < tune.fuseRing && state.rocks.length < tune.fuseRockMax; i++) { // 艮為山: the whole ridge breaks into rocks, half to each side
    const k = (i + 0.5) / tune.fuseRing - 0.5, side = i % 2 ? 1 : -1; rollRock(g.x + g.ux * g.len * k, g.z + g.uz * g.len * k, -g.uz * side, g.ux * side);
  }
  if (!br('gen_burst')) return;
  for (const k of [-0.35, 0, 0.35]) state.fx.push({ type: 'blast', x: g.x + g.ux * g.len * k, z: g.z + g.uz * g.len * k, r: tune.genBurstR, t: 0, dur: 0.35, c: 'gen' });
  state.queue.push(() => near(g.x, g.z, g.len / 2 + tune.genBurstR + 1, e => { if (ridgeDist(g, e.x, e.z) <= tune.genBurstR + e.r) damage(e, pct(tune.genBurstCoef), { src: 'gen', proc: true }); }));
}
function castKun(s) {
  const p = state.player, t = target(p.x, p.z, reach(s)); if (!t) return false;
  const r = tune.kunRadius * lvArea(s), hits = []; near(t.x, t.z, r, e => hits.push(e)); // under them, so it reaches as far as you see
  for (const e of hits) damage(e, pct(tune.kunCoef, s), { src: 'kun' });
  s.count = (s.count || 0) + Math.min(hits.length, tune.kunHealCap);
  while (s.count >= tune.kunHealHits) { s.count -= tune.kunHealHits; heal(p.maxHp * (br('kun_heal') ? tune.kunHealUp : tune.kunHeal)); }
  if (fusedAs('seal', 'kun')) ringRocks(t.x, t.z);
  if (fusedAs('mirror', 'kun')) state.fx.push({ type: 'ice', x: t.x, z: t.z, r, a: s.count, t: 0, dur: 0.4 });
  state.fx.push({ type: 'quake', x: t.x, z: t.z, r, t: 0, dur: 0.45 });
  sfx('earth'); return true;
}
const WINDING = ['wind', 'aim', 'bwind', 'bfan', 'bwave'];
function castZhen(s) {
  const p = state.player, R = reach(s);
  const calm = state.enemies.filter(e => !(WINDING.includes(e.mode) && e.st > 0));
  const all = targets(R, manyOf(s), calm); if (all.length < manyOf(s)) all.push(...targets(R, manyOf(s) - all.length, all));
  if (!all.length) return false;
  for (const t of all) state.fx.push({ type: 'zmark', x: t.x, z: t.z, r: tune.zhenRadius * lvArea(s), t: 0, dur: tune.zhenWarn, volley: curVolley });
  return true;
}
function zhenFall(x, z, volley) { // the bolt lands where the ring was drawn, then jumps from whoever was nearest it
  const s = skill('zhen'), r = tune.zhenRadius * lvArea(s), hits = []; near(x, z, r, e => hits.push(e));
  bolt(x, z, r);
  for (const e of hits) damage(e, pct(tune.zhenCoef, s), { src: 'zhen', volley });
  if (!hits.length) return;
  if (fusedAs('seal', 'zhen') && state.rocks.length < tune.fuseRockMax) { // 山雷頤: every bolt splits a rock from the ground; it rolls across, round you
    const p = state.player, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1, turn = state.rocksMade % 2 ? 1 : -1; rollRock(x, z, -dz / d * turn, dx / d * turn);
  }
  let from = hits[0]; for (const e of hits) if (dist2(x, z, e.x, e.z) < dist2(x, z, from.x, from.z)) from = e;
  state.queue.push(() => {
    const done = hits.slice(), n = tune.zhenJumps + (br('zhen_more') ? tune.zhenJumpsUp : 0);
    for (let i = 0; i < n; i++) {
      const to = nearest(from.x, from.z, tune.zhenJumpRange, done); if (!to) return;
      state.fx.push({ type: 'arc', x: from.x, z: from.z, x1: to.x, z1: to.z, k: rng() - 0.5, t: 0, dur: 0.22 });
      damage(to, pct(tune.zhenJumpCoef, s), { src: 'zhen', proc: true }); done.push(to); from = to;
    }
  });
}
function bolt(x, z, r) { // the look of one lightning bolt
  const pts = []; let px = x + (rng() - 0.5) * 2, pz = z + (rng() - 0.5) * 2;
  for (let i = 0; i <= 7; i++) { const y = 13 - i * 13 / 7; pts.push([i === 7 ? x : px, y, i === 7 ? z : pz]); px = x + (rng() - 0.5) * 1.2 * (7 - i) / 7; pz = z + (rng() - 0.5) * 1.2 * (7 - i) / 7; }
  state.fx.push({ type: 'bolt', x, z, r, t: 0, dur: 0.28, pts }); sfx('thunder');
}
function castLi(s) {
  const p = state.player, all = targets(reach(s), manyOf(s));
  if (!all.length) return false;
  for (const t of all) { const l = Math.hypot(t.x - p.x, t.z - p.z) || 1;
  state.balls.push({ x: p.x, z: p.z, vx: (t.x - p.x) / l * tune.liSpeed, vz: (t.z - p.z) / l * tune.liSpeed, left: reach(s), r: (br('li_big') ? tune.liRadiusUp : tune.liRadius) * lvArea(s), dmg: pct(tune.liCoef, s), volley: curVolley }); }
  sfx('fire'); return true;
}
function castDui(s) {
  const p = state.player, r = (br('dui_big') ? tune.duiRadiusUp : tune.duiRadius) * lvArea(s), cands = [];
  for (const e of state.enemies) if (!e.dead && dist2(p.x, p.z, e.x, e.z) < reach(s) ** 2) cands.push(e);
  if (!cands.length) return false;
  let at = null, best = 0;
  for (const c of cands) { let n = 0; near(c.x, c.z, r, e => { n += passesRidge(e) ? tune.duiBig : 1; }); if (n > best) { best = n; at = c; } }
  let x = 0, z = 0; const hits = []; near(at.x, at.z, r, e => { const k = (passesRidge(e) ? tune.duiBig : 1) / best; x += e.x * k; z += e.z * k; }); // the middle of that crowd, not one of its members
  { // never at your feet: round you on all sides, the crowd would be snatched onto you
    let dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d < tune.duiKeep) { if (d < 0.5) { dx = at.x - p.x; dz = at.z - p.z; d = Math.hypot(dx, dz) || 1; } x = p.x + dx / d * tune.duiKeep; z = p.z + dz / d * tune.duiKeep; }
  }
  state.fx.push({ type: 'gulp', x, z, r, t: 0, dur: Math.max(0.15, tune.duiYank + 0.05) });
  near(x, z, r, e => hits.push(e));
  for (const e of hits) damage(e, pct(tune.duiCoef, s), { src: 'dui', from: { x, z } });
  state.pools.push({ x, z, r, t: 0, dur: tune.duiTime + (br('dui_long') ? tune.duiTimeUp : 0), next: tune.dotTick, dmg: pct(tune.duiTickCoef, s) });
  sfx('dui'); return true;
}
const CASTS = { xun: castXun, qian: castQian, kan: castKan, gen: castGen, kun: castKun, zhen: castZhen, li: castLi, dui: castDui };

const bladeRadius = () => tune.xunRadius * (br('xun_more') ? 1 + tune.xunMoreRadius : 1) * lvArea(skill('xun'));
function updateSkills(dt) {
  const p = state.player;
  p.critBolt = Math.max(0, p.critBolt - dt);
  state.castWait = Math.max(0, state.castWait - dt);
  for (const s of [...state.skills].sort((a, b) => a.cd - b.cd)) { // the one ready longest goes first
    s.cdMax = cdOf(s.key); s.cd = Math.max(-1, Math.min(s.cd, s.cdMax) - dt); // min: a cooldown tuned down counts at once
    if (s.cd <= 0 && p.dash <= 0 && state.castWait <= 0 && CASTS[s.key](s)) { s.cd = Math.max(0, s.cdMax + Math.max(s.cd, -tune.castSpace * 3)); state.castWait = tune.castSpace; } // no target, or in a dash: it stays ready
  }
  // 巽's blades.
  const xs = skill('xun');
  if (xs) {
    const more = br('xun_more'), n = tune.xunBlades + (more ? tune.xunMoreN : 0), R = bladeRadius();
    p.bladeA += tune.xunSpin * (p.fast ? tune.xunFastSpin : 1) * dt;
    state.bladeN = n; state.bladeR = R;
    for (let i = 0; i < n; i++) {
      const a = p.bladeA + i / n * TAU;
      near(p.x + Math.sin(a) * R, p.z + Math.cos(a) * R, tune.xunHitR * lvArea(xs), e => {
        if (e.xunCd > 0) return;
        e.xunCd = p.fast ? tune.xunFastCd : tune.xunHitCd;
        damage(e, pct(tune.xunCoef, xs), { src: 'xun' });
      });
    }
  }
}

function updateEffects(dt) {
  const p = state.player;
  // Swords.
  for (const s of state.shots) {
    s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt;
    near(s.x, s.z, (s.src === 'xun' ? tune.xunHitR : tune.qianHitR) * s.wide, e => {
      if (s.hit.length >= s.pierce || s.hit.includes(e.id)) return;
      s.hit.push(e.id);
      damage(e, s.dmg, { src: s.src || 'qian', crit: s.crit, volley: s.volley, from: s });
    });
    if (s.hit.length >= s.pierce) s.life = 0;
  }
  state.shots = state.shots.filter(s => s.life > 0);
  // Fireballs: they burst on the first enemy they meet, or where they run out.
  for (const b of state.balls) {
    b.x += b.vx * dt; b.z += b.vz * dt; b.left -= tune.liSpeed * dt;
    let met = false; near(b.x, b.z, tune.liHitR, () => { met = true; });
    if (!met && b.left > 0) continue;
    b.done = true;
    const r = b.r;
    state.fx.push({ type: 'blast', x: b.x, z: b.z, r, t: 0, dur: 0.35, c: 'li' });
    near(b.x, b.z, r, e => { damage(e, b.dmg, { src: 'li', volley: b.volley, from: { x: b.x, z: b.z } }); if (!e.dead) applyBurn(e); });
    sfx('blast');
  }
  state.balls = state.balls.filter(b => !b.done);
  if (state.rocks.length) updateRocks(dt); updateFalls(dt);
  // The ridge, rings of water, lightning marks, stones on their way back.
  if (state.ridge) { state.ridge.t += dt; if (state.ridge.t >= state.ridge.dur) endRidge(); }
  for (const f of state.fx) {
    if (f.delay > 0) { f.delay -= dt; f.x = p.x; f.z = p.z; continue; } // 疊浪 starts from where you are by then
    f.t += dt;
    if (f.type === 'tide') {
      const k = Math.min(1, f.t / f.dur); f.r = 0.3 + (f.R - 0.3) * (f.back ? 1 - k : k); // 坎為水 comes home from the edge
      near(f.x, f.z, f.back ? f.R : f.r, e => {
        if (f.hit.includes(e.id) || (f.back && Math.hypot(e.x - f.x, e.z - f.z) < f.r)) return;
        f.hit.push(e.id);
        damage(e, f.dmg, { src: 'kan', proc: f.proc, back: f.back, volley: f.volley });
        if (!e.dead) applySlow(e, br('kan_deep') ? tune.kanDeepSlow : tune.kanSlow, tune.kanSlowAtk, tune.kanSlowTime);
      });
    } else if (f.type === 'zmark') { if (f.t >= f.dur && !f.done) { f.done = true; zhenFall(f.x, f.z, f.volley); }
    } else if (f.type === 'shard') { if (f.t >= f.dur && !f.done) { f.done = true; const to = f.to; state.queue.push(() => damage(to, pct(tune.genReturnCoef), { src: 'gen', proc: true })); }
    }
  }
  state.fx = state.fx.filter(f => f.t < f.dur);
  for (const f of state.nums) f.t += dt;
  for (const f of state.pops) f.t += dt;
  state.nums = state.nums.filter(f => f.t < f.dur); state.pops = state.pops.filter(f => f.t < f.dur);
  // Enemy bolts.
  for (const b of state.bolts) {
    b.x += b.vx * dt; b.z += b.vz * dt; b.life -= dt;
    if (state.ridge && ridgeDist(state.ridge, b.x, b.z) < 0.15) { b.life = 0; ridgeStops(b.owner); continue; }
    if (dist2(b.x, b.z, p.x, p.z) < 0.55 * 0.55) {
      if (p.inv > 0 && p.dash > -tune.dodgeInvuln) { if (!b.dodged) { b.dodged = true; dodgeSuccess(); } }
      else if (hurt(b.dmg, b.src || 'archer')) b.life = 0;
    }
  }
  state.bolts = state.bolts.filter(b => b.life > 0);
  // Hazards: countdowns and the boss's shock rings.
  for (const h of state.hazards) {
    h.t += dt * (h.rate ?? 1);
    if (h.type === 'wave') {
      h.r += tune.waveSpeed * dt;
      const d = Math.hypot(p.x - h.x, p.z - h.z);
      if (!h.hit && Math.abs(d - h.r) < 0.55) {
        if (p.inv > 0 && p.dash > -tune.dodgeInvuln) { h.hit = true; dodgeSuccess(); } else if (hurt(tune.bossWaveDmg, 'boss')) h.hit = true;
        if (h.hit && h.set) h.set.over = true; // one attack, one blow: met or dodged, its other rings are gone. Two of them killed from full HP in 1.2 s
      }
    }
  }
  state.hazards = state.hazards.filter(h => h.type !== 'wave' || (h.r < h.max && !(h.set && h.set.over)));
  // Gems and pills.
  const mag = Math.max(tune.magnetRadius * (1 + boost('magnet')), state.stage === 1 && state.stageT < 30 ? tune.firstMagnet : 0);
  for (const g of state.gems) {
    const d = Math.hypot(p.x - g.x, p.z - g.z);
    if (d < mag || state.phase === 'clear') g.fly = 1;
    if (g.fly) { const s = Math.min(d, (tune.magnetSpeed + (state.phase === 'clear' ? 20 : 0)) * dt); g.x += (p.x - g.x) / (d || 1) * s; g.z += (p.z - g.z) / (d || 1) * s; }
    if (d < tune.pickupRadius) { g.taken = true; gainXp(g.v); }
  }
  state.gems = state.gems.filter(g => !g.taken);
  if (state.gems.length > 450) { const extra = state.gems.splice(0, state.gems.length - 450); for (const g of extra) gainXp(g.v); }
  for (const q of state.pills) { // it waits on the ground while you are unhurt, then comes from as far as a gem does
    const d = Math.hypot(p.x - q.x, p.z - q.z);
    q.t += dt;
    if (p.hp >= p.maxHp || (d >= mag && !q.fly)) { q.fly = 0; if (q.t >= tune.pillLast) { q.taken = true; state.pillAt = state.totalTime - tune.pillEvery + tune.pillLowEvery; } continue; } // faded: the next comes soon
    q.fly = 1; const s = Math.min(d, tune.magnetSpeed * dt); q.x += (p.x - q.x) / (d || 1) * s; q.z += (p.z - q.z) / (d || 1) * s;
    if (d < tune.pickupRadius) { q.taken = true; state.pillAt = state.totalTime; heal(p.maxHp * tune.pillHeal); toast(p.hp >= p.maxHp ? '回復丹：生命補滿' : '回復丹：回復生命', 'good'); sfx('pill'); events.push({ type: 'pill' }); }
  }
  state.pills = state.pills.filter(q => !q.taken);
  for (const q of state.drops) {
    const d = Math.hypot(p.x - q.x, p.z - q.z);
    if (d < mag || state.phase === 'clear') q.fly = 1;
    if (q.fly) { const s = Math.min(d, (tune.magnetSpeed + (state.phase === 'clear' ? 20 : 0)) * dt); q.x += (p.x - q.x) / (d || 1) * s; q.z += (p.z - q.z) / (d || 1) * s; }
    if (d < tune.pickupRadius) {
      q.taken = true; state.boosts[q.kind]++; const B = BOOSTS[q.kind];
      toast(`${B.name}：${B.word} +${Math.round(tune[B.per] * 100)}%（共 +${Math.round(boost(q.kind) * 100)}%）`, 'good', 2.6); sfx('boost'); events.push({ type: 'boost', kind: q.kind });
    }
  }
  state.drops = state.drops.filter(q => !q.taken);
  for (const q of state.chests) { // it opens when you reach it; what is left at the end of a stage comes to you
    const d = Math.hypot(p.x - q.x, p.z - q.z);
    if (state.phase === 'clear' && d > 0) { const s = Math.min(d, 34 * dt); q.x += (p.x - q.x) / d * s; q.z += (p.z - q.z) / d * s; }
    if (d < 1.4) { q.taken = true; state.chestReady++; }
  }
  state.chests = state.chests.filter(q => !q.taken);
  updatePrize(dt);
}
// Damage over time: fire, 兌's pools, 巽's whirlwinds. It ticks once every dotTick; a tick that falls
// on the last moment still counts. EPS takes up the rounding of adding steps.
const EPS = 1e-6;
function updateDots(dt) {
  for (const e of state.enemies) {
    if (e.dead || e.burn <= 0) continue;
    e.burn -= dt; e.burnNext -= dt;
    if (e.burnNext <= EPS) { e.burnNext += tune.dotTick; damage(e, e.burnDps * tune.dotTick, { src: 'li', dot: true }); }
    if (e.burn <= EPS) e.burn = 0;
  }
  const field = (b, dmg, src) => {
    b.t += dt; b.next -= dt;
    if (b.next <= EPS) { b.next += tune.dotTick; near(b.x, b.z, b.r, e => damage(e, dmg, { src, dot: true })); }
    return b.t < b.dur - EPS;
  };
  state.pools = state.pools.filter(b => { const on = field(b, b.dmg * tune.dotTick, 'dui'); if (!on) closeLake(b); return on; });
  state.gusts = state.gusts.filter(b => field(b, pct(tune.xunGustCoef) * tune.dotTick, 'xun'));
}
function gainXp(v) {
  state.xp += v; state.xpAt = state.t;
  while (state.xp >= state.need) { state.xp -= state.need; state.level++; state.need = xpNeed(state.level); state.pending++; sfx('level'); }
}

// ---- The world's law ----------------------------------------------------------------------
function updateLaw(dt) {
  const w = state.wind;
  if (state.law === 'wind') {
    if (w.on > 0) { w.on -= dt; if (w.on <= 0) w.t = tune.windEvery; }
    else { w.t -= dt; if (w.t <= 1.6 && w.warn <= 0) { w.warn = 1.6; w.dir = rng() * TAU; toast('強風將起，看地上的箭頭', 'law', 1.6); } if (w.t <= 0) { w.on = tune.windTime; w.warn = 0; } }
    if (w.warn > 0) w.warn -= dt;
  }
  if (state.law === 'cloud') for (const c of state.clouds) {
    c.x += c.vx * dt; c.z += c.vz * dt;
    const r = Math.hypot(c.x, c.z); if (r > 24) { c.vx = -c.vx; c.vz = -c.vz; c.x *= 24 / r; c.z *= 24 / r; }
  }
  if (state.law === 'crumble' && state.phase === 'horde') {
    state.radius = ARENA.outer - (ARENA.outer - tune.crumbleTo) * clamp(state.stageT / tune.stageTime, 0, 1);
  }
  if (state.law === 'crowd') {
    for (const e of state.enemies) { let n = 0; near(e.x, e.z, 1.6, () => n++); e.crowd = n >= 4; }
  }
}

// ---- Player -------------------------------------------------------------------------------
function updatePlayer(dt, mx, mz) {
  const p = state.player;
  p.px = p.x; p.pz = p.z;
  p.hurt = Math.max(0, p.hurt - dt);
  const moving = Math.hypot(mx, mz) > 0.15;
  p.moving = moving;
  p.moveT = moving ? p.moveT + dt : 0; p.stopT = moving ? 0 : p.stopT + dt;
  if (p.moveT >= tune.xunFastAfter) p.fast = true; else if (p.stopT >= tune.xunSlowAfter) p.fast = false;
  const lawOn = state.law === 'qian' && p.moveT >= tune.lawMoveAfter;
  state.lawOn = lawOn;
  if (p.charges < dodgeMax()) {
    p.rech += dt * (lawOn ? 1 + tune.lawDodgeBonus : 1);
    if (p.rech >= tune.dodgeRecharge) { p.rech = 0; p.charges++; }
  } else p.rech = 0;
  if (p.inv > 0) p.inv -= dt;
  if (p.dash > 0) {
    const v = tune.dodgeDist / tune.dodgeTime;
    p.x += p.dx * v * dt; p.z += p.dz * v * dt; p.dash -= dt;
    if (p.dash <= 0) {
      p.dash = -0.0001;
      for (const { e, hz } of p.zones || []) if (!e.dead && !p.dashHurt && !inZone(hz, e, p.x, p.z)) { if (hz.kind === 'charge') e.credit = true; dodgeSuccess(); }
      p.zones = null;
    }
  } else {
    if (p.dash < 0) p.dash -= dt;
    if (moving) {
      const l = Math.max(1, Math.hypot(mx, mz));
      const spd = tune.moveSpeed * (1 + boost('speed')) * (lawOn ? 1 + tune.lawMoveBonus : 1) * groundSlow(p.x, p.z);
      p.x += mx / l * spd * dt; p.z += mz / l * spd * dt;
      p.face = Math.atan2(mx, mz);
    }
  }
  if (state.wind.on > 0) { p.x += Math.sin(state.wind.dir) * tune.windPush * dt; p.z += Math.cos(state.wind.dir) * tune.windPush * dt; }
  clampToField(p, 0.4);
}

// ---- One step of play ---------------------------------------------------------------------
function simStep(dt, mx, mz, dodge) {
  state.t += dt; state.totalTime += dt;
  state.hurtFlash = Math.max(0, (state.hurtFlash || 0) - dt * 3);
  state.dodgeFlash = Math.max(0, (state.dodgeFlash || 0) - dt * 4);
  state.banner += dt; state.shake = Math.max(0, state.shake - state.shake * 9 * dt - 0.02 * dt);
  if (state.phase !== 'clear') { state.stageT += dt; state.rec.time += dt; }
  for (const t of state.toasts) t.t += dt;
  state.toasts = state.toasts.filter(t => t.t < t.dur);
  if (dodge) tryDodge(mx, mz);
  updatePlayer(dt, mx, mz);
  buildGrid();
  updateLaw(dt);
  spawner(dt);
  updateRanks(dt);
  for (const e of state.enemies) if (!e.dead) updateEnemy(e, dt);
  // Separation: enemies push apart, the boss pushes all.
  buildGrid();
  for (const e of state.enemies) {
    if (e.dead || e.mode === 'charge' || e.mode === 'bcharge') continue;
    near(e.x, e.z, e.r, f => {
      if (f === e || f.mode === 'charge') return;
      const dx = e.x - f.x, dz = e.z - f.z, d = Math.hypot(dx, dz) || 0.01, o = (e.r + f.r) * Math.max(e.pack, f.pack) - d;
      if (o > 0) { const w = f.kind === 'boss' ? 1 : e.kind === 'boss' ? 0 : 0.5; e.x += dx / d * o * w; e.z += dz / d * o * w; }
    });
  }
  updateArtifact(dt);
  updateLines(dt);
  updateSkills(dt);
  updateEffects(dt);
  runQueue();
  updateDots(dt);
  resolveDeaths();
  for (const h of state.hazards) if (h.owner) { const o = state.enemies.find(e => e.id === h.owner); if (!o || o.dead) h.dead = true; }
  state.hazards = state.hazards.filter(h => !h.dead);
  state.enemies = state.enemies.filter(e => !e.dead);
  if (state.phase === 'clear') state.clearT += dt;
}

function toast(text, kind = 'info', dur = 2.2) {
  if (state.toasts.some(t => t.text === text && t.t < 0.8)) return;
  state.toasts.push({ text, kind, t: 0, dur });
  if (state.toasts.length > 4) state.toasts.shift();
}

// ---- Change-line: read the record, flip one line ------------------------------------------
// Brightness of the six lines now. The line that flipped last stage rests.
function yaoRows() {
  return YAO_RECORD.map((y, line) => { const v = y.value(state.rec), rest = line === state.restLine; return { line, label: y.label, v, rest, score: rest ? 0 : v / tune[y.target] }; });
}
function brightest(rows) { // equal: the line longest unturned, then the lower one
  let best = null;
  for (const r of rows) {
    if (r.rest) continue;
    if (!best || r.score > best.score + 1e-9 || (Math.abs(r.score - best.score) <= 1e-9 && state.flippedAt[r.line] < state.flippedAt[best.line])) best = r;
  }
  return best;
}
function changeLine() {
  const R = state.rec, rows = yaoRows(), best = brightest(rows), y = YAO_RECORD[best.line];
  for (const r of rows) r.shown = pc(r.v);
  const from = state.hex.slice(), to = from.slice(); to[best.line] = 1 - to[best.line];
  const fromName = hexName(from), toName = hexName(to), toWorld = worldFor(to);
  const reason = best.score > 0 ? `${y.why(best.v)}，${YAO_NAMES[best.line]}最亮。` : '六條爻都沒有亮起，由最久沒變的一爻翻轉。';
  const story = state.stage === 1 && from.join('') === '111111' ? EXIT_STORIES[best.line] : LATER_STORY;
  const entry = { stage: state.stage, from, to, line: best.line, fromName, toName, fromWorld: state.world.name, toWorld: toWorld.name,
    reason, story, rows, kills: R.kills, time: Math.round(R.time) };
  state.path.push(entry); state.hex = to; state.restLine = best.line; state.flippedAt[best.line] = state.stage;
  events.push({ type: 'changeLine', line: best.line, to: toName });
  return entry;
}
