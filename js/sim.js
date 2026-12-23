// PROTOTYPE - NOT FOR PRODUCTION
// Question: 只靠走位、閃避和自動卦技，割草戰鬥好不好玩？過關時玩家看不看得懂「因為我這樣打，所以翻了這一爻、到了這個世界」？
// Date: 2026-12-22
// The simulation. Runs only on the fixed step (STEP), reads tune.* each time, rolls only rng().
// Chain rule (brief Avoid): a hit carries proc=true when it was made by another hit (shared
// damage, 火種 blasts, 崩石); proc hits and damage-over-time never trigger on-hit effects.
'use strict';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const has = (k) => state.skills.some(s => s.key === k);
const skill = (k) => state.skills.find(s => s.key === k);
const br = (id) => state.skills.some(s => s.br[id]);

// ---- New run / new stage ------------------------------------------------------------------
function newRun(firstKey) {
  state.stage = 0; state.hex = [1, 1, 1, 1, 1, 1]; state.path = [];
  state.skills = [{ key: firstKey, lv: 1, cd: 0.6, br: {} }];
  state.level = 1; state.xp = 0; state.need = xpNeed(1); state.pending = 0;
  state.kills = 0; state.totalTime = 0;
  state.player = { x: 0, z: 5, px: 0, pz: 5, face: Math.PI, hp: tune.playerHp, maxHp: tune.playerHp, shield: 0,
    inv: 0, hurt: 0, dash: 0, dx: 0, dz: 0, charges: tune.dodgeCharges, rech: 0, moveT: 0, gust: 0,
    kanDodge: 0, burstCd: 0, joy: 0, joyT: 0, shieldT: 0, bladeA: 0, dodgeN: 0, dodged: [], moving: false };
  startStage(1);
}
function xpNeed(L) { return Math.round(tune.xpBase + tune.xpLin * (L - 1) + tune.xpQuad * (L - 1) * (L - 1)); }

function startStage(n) {
  state.stage = n; state.world = worldFor(state.hex); state.law = state.world.law;
  state.stageT = 0; state.phase = 'horde'; state.clearT = 0;
  state.enemies = []; state.shots = []; state.balls = []; state.bolts = []; state.gems = []; state.pills = [];
  state.fx = []; state.hazards = []; state.toasts = []; state.banner = 0;
  state.spawn = { chaser: 0.5, charger: 0, archer: 0, elite: false, boss: false, minion: 0, minionA: 0 };
  state.shadowA0 = rng() * TAU; state.bossId = -1;
  state.rec = { kills: 0, closeKills: 0, burstKills: 0, dodgedCharges: 0, dmgDot: 0, dmgTotal: 0, dmgTaken: 0, time: 0,
    byKind: { chaser: 0, charger: 0, archer: 0, elite: 0, boss: 0 }, archerBy: { direct: 0, area: 0, dot: 0 } };
  state.killTimes = []; state.linkSeen = state.linkSeen || {}; state.linkLast = {};
  const p = state.player;
  if (n > 1) { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * tune.clearHeal); p.x = 0; p.z = 5; p.px = 0; p.pz = 5; }
  p.charges = tune.dodgeCharges; p.inv = 0; p.dash = 0;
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
  const hp = base.hp * (kind === 'boss' ? (state.stage > 1 ? 1.5 : 1) : hpScale());
  let spd = base.spd * (0.92 + rng() * 0.16);
  if (state.law === 'wind' && kind === 'chaser') spd *= 1.15;
  const e = { id: nextId++, kind, x, z, r: base.r, hp, maxHp: hp, spd, dmg: base.dmg, xp: base.xp,
    yaw: a + Math.PI, mode: 'move', st: kind === 'archer' ? 1 + rng() * 2 : 0.5 + rng(), touch: 0, flash: 0,
    burn: 0, burnDps: 0, burnAcc: 0, burnSpread: false, wet: 0, slow: 0, slowF: 0, stun: 0, mark: 0, xunCd: 0,
    bound: false, crowd: false, dirX: 0, dirZ: 0, left: 0, credit: false, hitP: false, hz: null, combo: 0,
    atk: 0, waves: 0, waveT: 0, phase: rng() * TAU, dead: false };
  state.enemies.push(e);
  return e;
}

function spawner(dt) {
  const t = state.stageT, S = state.spawn;
  const rate = (state.stage > 1 ? tune.stage2Rate : 1) * (state.law === 'plenty' ? tune.plentyCount : 1);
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
    const chargeFrom = state.law === 'marsh' ? 15 : tune.phase2At;
    if (t >= chargeFrom) {
      S.charger -= dt * rate * (state.law === 'marsh' ? 1.4 : 1);
      if (S.charger <= 0 && alive < tune.enemyCap) {
        S.charger += tune.chargerEvery * (1 - 0.45 * clamp((t - chargeFrom) / (tune.stageTime - chargeFrom), 0, 1));
        spawnEnemy('charger', pick());
      }
    }
    if (t >= tune.archerAt) {
      S.archer -= dt * rate;
      if (S.archer <= 0 && alive < tune.enemyCap) { S.archer += tune.archerEvery; spawnEnemy('archer', pick()); }
    }
    if (!S.elite && t >= tune.eliteAt) { S.elite = true; spawnEnemy('elite', pick()); toast('精英 犀王 從日影中走出', 'warn'); }
    if (t >= tune.stageTime) {
      state.phase = 'boss';
      const b = spawnEnemy('boss', shadowAngle(), 2); state.bossId = b.id; b.st = 2.0; b.mode = 'enter';
      toast('守衛 巡天者 登場', 'warn'); sfx('boss');
      events.push({ type: 'boss' });
    }
  } else if (state.phase === 'boss') {
    S.minion -= dt;
    if (S.minion <= 0 && alive < 60) { S.minion += tune.bossMinionEvery; const a = pick(); spawnEnemy('chaser', a); spawnEnemy('chaser', a + 0.08); }
    S.minionA -= dt;
    if (S.minionA <= 0 && alive < 60) { S.minionA += 12; spawnEnemy('archer', pick()); }
  }
}

// len and w feed the dodge credit (inLane). drawLen and drawW are the reach of the hit test, which
// the warning draws, so its red line shows exactly where the attack lands.
function hazardLane(e, len, w, dur, kind, drawLen, drawW) {
  const hz = { type: 'lane', x: e.x, z: e.z, dx: e.dirX, dz: e.dirZ, len, w, drawLen, drawW, t: 0, dur, owner: e.id, kind };
  state.hazards.push(hz); return hz;
}

function updateEnemy(e, dt) {
  const p = state.player;
  e.flash = Math.max(0, e.flash - dt * 6);
  e.touch = Math.max(0, e.touch - dt); e.xunCd = Math.max(0, e.xunCd - dt);
  e.wet = Math.max(0, e.wet - dt); e.mark = Math.max(0, e.mark - dt);
  if (e.slow > 0) { e.slow -= dt; if (e.slow <= 0) e.slowF = 0; }
  if (e.burn > 0) {
    e.burn -= dt; e.burnAcc += e.burnDps * dt;
    if (e.burnAcc >= 2.5 || (e.burn <= 0 && e.burnAcc > 0)) { const a = e.burnAcc; e.burnAcc = 0; damage(e, a, { src: 'li', dot: true }); if (e.dead) return; }
  }
  e.bound = false;
  const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz) || 0.001;
  const stunned = e.stun > 0; if (stunned) e.stun -= dt;
  let slowF = Math.max(e.slowF, 0);
  for (const c of state.clouds) if (dist2(e.x, e.z, c.x, c.z) < c.r * c.r) slowF = Math.max(slowF, tune.cloudShadeSlow);
  for (const f of state.fx) if (f.type === 'zone' && dist2(e.x, e.z, f.x, f.z) < f.r * f.r) {
    if (br('kun_bind')) { slowF = Math.max(slowF, e.kind === 'boss' ? 0.3 : 0.6); e.bound = true; } else slowF = Math.max(slowF, tune.kunSlow);
  }
  let spd = e.spd * (1 - slowF) * groundSlow(e.x, e.z) * (e.crowd ? 1 + tune.crowdBonus : 1);
  if (stunned && e.kind !== 'boss') spd = 0;
  let mx = 0, mz = 0;
  e.st -= dt;
  const k = e.kind;
  if (k === 'chaser') { mx = dx / d; mz = dz / d; }
  else if (k === 'archer') {
    if (e.mode === 'move') {
      const keep = tune.archerKeep;
      const side = (e.id % 2 ? 1 : -1) * 0.6;
      if (d > keep + 1) { mx = dx / d; mz = dz / d; } else if (d < keep - 1.5) { mx = -dx / d; mz = -dz / d; } else { mx = -dz / d * side; mz = dx / d * side; }
      if (e.st <= 0 && d < keep + 4 && !stunned) {
        e.mode = 'aim'; e.st = tune.archerAim; e.dirX = dx / d; e.dirZ = dz / d;
        e.hz = hazardLane(e, 14, 0.55, tune.archerAim, 'bolt', 14, 1.1);
      }
    } else if (e.mode === 'aim') {
      if (e.hz) { e.hz.x = e.x; e.hz.z = e.z; }
      if (e.st <= 0) {
        state.bolts.push({ x: e.x + e.dirX * 0.6, z: e.z + e.dirZ * 0.6, vx: e.dirX * tune.boltSpeed, vz: e.dirZ * tune.boltSpeed, life: 14 / tune.boltSpeed, dmg: e.dmg, dodged: false });
        removeHz(e); e.mode = 'move'; e.st = tune.archerEvery2 * (0.85 + rng() * 0.3); sfx('shoot');
      }
    }
  } else if (k === 'charger' || k === 'elite') {
    const windup = k === 'elite' ? tune.eliteWindup : tune.chargeWindup;
    const cdist = tune.chargeDist * (state.law === 'marsh' ? tune.marshChargeMult : 1) * (k === 'elite' ? 1.2 : 1);
    if (e.mode === 'move') {
      mx = dx / d; mz = dz / d;
      if (d < tune.chargeRange + (k === 'elite' ? 2 : 0) && e.st <= 0 && !stunned) {
        e.mode = 'wind'; e.st = windup; e.dirX = dx / d; e.dirZ = dz / d; e.credit = false; e.hitP = false;
        e.hz = hazardLane(e, cdist + e.r, e.r * 2 + 0.6, windup, 'charge', cdist + e.r + 0.45, (e.r + 0.45) * 2); sfx('warn');
      }
    } else if (e.mode === 'wind') {
      e.yaw = Math.atan2(e.dirX, e.dirZ);
      if (e.st <= 0) { e.mode = 'charge'; e.left = cdist; if (e.hz) e.hz.live = true; }
    } else if (e.mode === 'charge') {
      const step = tune.chargeSpeed * (k === 'elite' ? 1.1 : 1) * dt;
      e.x += e.dirX * step; e.z += e.dirZ * step; e.left -= step;
      if (dist2(e.x, e.z, p.x, p.z) < (e.r + 0.45) ** 2 && !e.hitP) {
        if (p.inv > 0 && p.dash > -tune.dodgeInvuln) { e.credit = true; dodgeSuccess(e); }
        else if (hurt(e.dmg, e.kind)) e.hitP = true;
      }
      if (e.left <= 0 || Math.hypot(e.x, e.z) > state.radius - 0.5) {
        if (e.hz) { state.hazards.splice(state.hazards.indexOf(e.hz), 1); e.hz = null; }
        if (e.credit && !e.hitP) { state.rec.dodgedCharges++; toast('閃過衝鋒', 'good'); events.push({ type: 'dodgedCharge' }); }
        if (k === 'elite' && e.combo === 0) { e.combo = 1; e.mode = 'move'; e.st = 0.35; }
        else { e.combo = 0; e.mode = 'rest'; e.st = tune.chargeRest; }
      }
    } else if (e.mode === 'rest') { if (e.st <= 0) { e.mode = 'move'; e.st = 0.6 + rng() * 0.8; } }
    if (e.mode === 'move' && k === 'elite' && e.combo === 1 && e.st <= 0 && !stunned) {
      e.mode = 'wind'; e.st = 0.7; e.dirX = dx / d; e.dirZ = dz / d; e.credit = false; e.hitP = false;
      e.hz = hazardLane(e, cdist + e.r, e.r * 2 + 0.6, 0.7, 'charge', cdist + e.r + 0.45, (e.r + 0.45) * 2); sfx('warn');
    }
  } else if (k === 'boss') updateBoss(e, dt, dx, dz, d);
  // Wind law moves everyone.
  if (state.wind.on > 0 && e.kind !== 'boss') { e.x += Math.sin(state.wind.dir) * tune.windPush * dt; e.z += Math.cos(state.wind.dir) * tune.windPush * dt; }
  if (e.mode !== 'charge') { e.x += mx * spd * dt; e.z += mz * spd * dt; if (mx || mz) e.yaw = Math.atan2(mx, mz); }
  clampToField(e, 0.3);
  // Contact.
  if (e.mode !== 'charge' && e.touch <= 0 && dist2(e.x, e.z, p.x, p.z) < (e.r + 0.42) ** 2) {
    if (p.inv > 0 && p.dash > -tune.dodgeInvuln) dodgeSuccess(e);
    else if (hurt(e.dmg * (k === 'boss' ? 1 : 1), e.kind)) e.touch = 0.7;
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
      if (atk === 'charge') { e.mode = 'bwind'; e.st = tune.bossWindup; e.hz = hazardLane(e, 16, 3.2, tune.bossWindup, 'charge', 16 + e.r + 1.2, (e.r + 1.2) * 2); }
      else if (atk === 'fan') {
        e.mode = 'bfan'; e.st = 1.3;
        e.hz = { type: 'wedge', x: e.x, z: e.z, dir: Math.atan2(dx, dz), arc: tune.fanAngle * Math.PI / 180, r: tune.fanRange, t: 0, dur: 1.3, owner: e.id };
        state.hazards.push(e.hz);
      } else {
        e.mode = 'bwave'; e.st = 1.0; e.waves = 0; e.waveT = 0;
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
      if (p.inv > 0 && p.dash > -tune.dodgeInvuln) { e.credit = true; dodgeSuccess(e); } else if (hurt(tune.bossChargeDmg, 'boss')) e.hitP = true;
    }
    if (e.left <= 0 || Math.hypot(e.x, e.z) > state.radius - 1) {
      removeHz(e);
      if (e.credit && !e.hitP) { state.rec.dodgedCharges++; toast('閃過巡天者的衝鋒', 'good'); }
      e.mode = 'move'; e.st = tune.bossRest;
    }
  } else if (e.mode === 'bfan') {
    if (e.st <= 0) {
      const hz = e.hz, a = Math.atan2(p.x - hz.x, p.z - hz.z), dd = Math.hypot(p.x - hz.x, p.z - hz.z);
      if (dd < hz.r && Math.abs(angDiff(a, hz.dir)) < hz.arc / 2) { if (p.inv > 0 && p.dash > -tune.dodgeInvuln) dodgeSuccess(null); else hurt(tune.bossFanDmg, 'boss'); }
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
      if (e.waveT <= 0 && e.waves < 3) { e.waves++; e.waveT = 0.65; state.hazards.push({ type: 'wave', x: e.x, z: e.z, r: 0.5, max: 14, t: 0, hit: false, owner: e.id }); sfx('wave'); }
      if (e.waves >= 3 && e.waveT <= 0) { e.mode = 'move'; e.st = tune.bossRest; }
    }
  }
}
function removeHz(e) { if (e.hz) { const i = state.hazards.indexOf(e.hz); if (i >= 0) state.hazards.splice(i, 1); e.hz = null; } }

// ---- Damage -------------------------------------------------------------------------------
function link(name, text) { // a skill link fired: say so, first time large, then now and again
  const now = state.totalTime;
  if (!state.linkSeen[name]) { state.linkSeen[name] = true; toast(`連動：${text}`, 'link', 3.2); state.linkLast[name] = now; events.push({ type: 'link', name }); return; }
  if (now - (state.linkLast[name] || -99) > 9) { state.linkLast[name] = now; toast(`連動：${text}`, 'link', 1.8); }
}
function critChance(src) {
  let c = tune.baseCrit + (src === 'qian' ? tune.qianCrit : 0);
  if (br('qian_move') && state.player.moveT >= 2) c += 0.25;
  return c;
}
function damage(e, amt, o) {
  if (e.dead) return;
  let a = amt;
  if (e.bound) a *= 1.2;
  if (e.crowd) a *= 1 + tune.crowdVuln;
  let crit = false;
  if (!o.dot && !o.proc) {
    crit = o.crit !== undefined ? o.crit : rng() < critChance(o.src);
    if (crit) a *= tune.critMult;
  }
  state.rec.dmgTotal += a; if (o.dot) state.rec.dmgDot += a;
  e.hp -= a; e.flash = Math.min(1, e.flash + (o.dot ? 0.25 : 0.8));
  if (crit) state.fx.push({ type: 'crit', x: e.x, z: e.z, t: 0, dur: 0.5, v: Math.round(a) });
  if (!o.proc && !o.dot) {
    if (o.src !== 'li' && br('li_ignite') && rng() < 0.3) applyBurn(e, true);
    if (e.mark > 0 && br('dui_share')) {
      near(e.x, e.z, 3, f => { if (f !== e && f.mark > 0) damage(f, a * 0.25, { src: 'dui', proc: true }); });
    }
  }
  if (e.hp <= 0) kill(e, o);
}
function applyBurn(e, spread) {
  e.burn = tune.burnTime; e.burnDps = tune.burnDps * (1 + tune.lvDmg * ((skill('li')?.lv || 1) - 1)); e.burnSpread = spread;
}
function kill(e, o) {
  e.dead = true; e.hp = 0;
  const p = state.player, R = state.rec;
  R.kills++; state.kills++; R.byKind[e.kind]++;
  if (dist2(e.x, e.z, p.x, p.z) < 2.6 * 2.6) R.closeKills++;
  const now = state.totalTime; state.killTimes.push(now);
  while (state.killTimes.length && now - state.killTimes[0] > 0.6) state.killTimes.shift();
  if (state.killTimes.length >= 4) R.burstKills += state.killTimes.length === 4 ? 4 : 1;
  if (e.kind === 'archer') R.archerBy[o.dot ? 'dot' : o.area ? 'area' : 'direct']++;
  state.score += e.xp;
  let v = e.xp * (state.law === 'plenty' ? tune.plentyXp : 1);
  if (state.stage === 1 && state.stageT < 30) v = Math.max(v, tune.firstXp);
  if (e.kind === 'boss' || e.kind === 'elite') {
    for (let i = 0; i < 10; i++) state.gems.push({ x: e.x + (rng() - 0.5) * 3, z: e.z + (rng() - 0.5) * 3, v: v / 10, fly: 0 });
  } else state.gems.push({ x: e.x, z: e.z, v, fly: 0 });
  if (rng() < tune.pillChance) state.pills.push({ x: e.x + 0.3, z: e.z });
  if (e.burn > 0 && br('li_seed') && !o.seed) {
    state.fx.push({ type: 'blast', x: e.x, z: e.z, r: 1.6, t: 0, dur: 0.3, c: 'li' });
    near(e.x, e.z, 1.6, f => damage(f, 12, { src: 'li', proc: true, seed: true, area: true }));
  }
  if (o.src === 'dui' && br('dui_joy') && p.joy < 3) { p.joy++; p.hp = Math.min(p.maxHp, p.hp + 1); }
  if (e.kind === 'boss') { state.phase = 'clear'; state.clearT = 0; state.hazards = []; sfx('clear'); events.push({ type: 'bossDown' }); }
  sfx('kill');
}

function hurt(amt, src) {
  const p = state.player;
  if (p.inv > 0 || p.hurt > 0 || state.phase === 'clear') return false;
  let a = amt;
  if (p.shield > 0) {
    const s = Math.min(p.shield, a); p.shield -= s; a -= s;
    if (p.shield <= 0 && br('gen_burst') && p.burstCd <= 0) {
      p.burstCd = 4; state.fx.push({ type: 'blast', x: p.x, z: p.z, r: 3, t: 0, dur: 0.35, c: 'gen' });
      near(p.x, p.z, 3, f => damage(f, 35, { src: 'gen', proc: true, area: true }));
    }
  }
  p.hp -= a; state.rec.dmgTaken += amt; p.hurt = tune.hurtInvuln; state.hurtFlash = 1;
  sfx('hurt'); events.push({ type: 'hurt', amt, src });
  if (p.hp <= 0) { p.hp = 0; state.dead = true; }
  return true;
}

// ---- Dodge --------------------------------------------------------------------------------
function tryDodge(mx, mz) {
  const p = state.player;
  if (p.charges < 1 || p.dash > 0) return;
  let dx = mx, dz = mz;
  if (!dx && !dz) { dx = Math.sin(p.face); dz = Math.cos(p.face); }
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  p.charges--; p.dash = tune.dodgeTime; p.inv = tune.dodgeInvuln; p.dx = dx; p.dz = dz; p.dodgeN++; p.dodged = [];
  sfx('dodge'); events.push({ type: 'dodge' });
  // Dash out of a charge lane that is about to fire, or firing: credit for the dodge.
  for (const e of state.enemies) {
    if (e.dead || !e.hz || e.hz.kind !== 'charge') continue;
    if ((e.mode === 'wind' || e.mode === 'bwind') && e.st > 0.5) continue;
    if (inLane(e.hz, p.x, p.z, 0.4)) e.credit = true;
  }
  if (br('xun_gust')) p.gust = 2.5;
  if (br('kan_dodge') && p.kanDodge <= 0 && has('kan')) { p.kanDodge = 1.5; castKan(); }
}
function inLane(hz, x, z, pad) {
  const rx = x - hz.x, rz = z - hz.z, along = rx * hz.dx + rz * hz.dz, across = Math.abs(-rx * hz.dz + rz * hz.dx);
  return along > -1 && along < hz.len + 0.5 && across < hz.w / 2 + pad;
}
function dodgeSuccess(e) {
  const p = state.player;
  if (e && p.dodged.includes(e.id)) return;
  if (e) p.dodged.push(e.id);
  state.dodgeFlash = 1;
  if (e && has('zhen') && p.dodged.length <= 3) {
    const big = br('zhen_dodge');
    strike(e.x, e.z, big ? 2.5 : tune.zhenRadius, zhenDmg() * (big ? 2.5 : 1), true);
    link('dodgeZhen', '閃避穿過敵人，落雷擊中它');
  }
  events.push({ type: 'dodgeHit' });
}

// ---- Skills -------------------------------------------------------------------------------
const lvMul = s => 1 + tune.lvDmg * (s.lv - 1);
const sizeMul = s => 1 + 0.15 * ((s.lv >= 3) + (s.lv >= 5));
const extra = s => (s.lv >= 3) + (s.lv >= 5);
const worldDmg = () => state.law === 'cloud' ? tune.cloudDmgMult : 1;
const zhenDmg = () => tune.zhenDmg * lvMul(skill('zhen') || { lv: 1 }) * worldDmg();
function cdOf(key, s) {
  const base = { qian: tune.qianCd, kan: tune.kanCd, gen: tune.genCd, kun: tune.kunCd, zhen: tune.zhenCd, li: tune.liCd, dui: tune.duiCd }[key] || 1;
  return base * (1 - tune.lvCd * (s.lv - 1)) * (state.law === 'cloud' ? tune.cloudCdMult : 1);
}

function castQian(s) {
  const p = state.player, t = nearest(p.x, p.z, tune.qianRange);
  if (!t) return false;
  const n = 1 + extra(s) + (br('qian_more') ? 2 : 0), base = Math.atan2(t.x - p.x, t.z - p.z);
  for (let i = 0; i < n; i++) {
    const a = base + (i - (n - 1) / 2) * 0.16, crit = i === 0 ? rng() < critChance('qian') : false;
    const big = crit && br('qian_pierce');
    state.shots.push({ x: p.x, z: p.z, vx: Math.sin(a) * tune.qianSpeed, vz: Math.cos(a) * tune.qianSpeed, life: tune.qianRange / tune.qianSpeed + 0.1,
      dmg: tune.qianDmg * lvMul(s) * worldDmg(), pierce: tune.qianPierce + (big ? 3 : 0), hit: [], crit, big });
  }
  sfx('sword'); return true;
}
function castKan() {
  const s = skill('kan'), p = state.player;
  const R = tune.kanRadius * sizeMul(s) * (br('kan_big') ? 1.45 : 1);
  state.fx.push({ type: 'tide', x: p.x, z: p.z, r: 0.3, R, t: 0, dur: 0.5, hit: [], dmg: tune.kanDmg * lvMul(s) * worldDmg() });
  sfx('tide'); return true;
}
function castGen(s) {
  const p = state.player, cands = [];
  near(p.x, p.z, 8, e => cands.push(e));
  if (!cands.length) return false;
  const R = tune.genRadius * sizeMul(s) * (br('gen_more') ? 1.4 : 1);
  const score = c => { let n = 0; near(c.x, c.z, R, () => n++); return n; };
  const sample = cands.slice(0, 30).map(c => ({ c, n: score(c) })).sort((a, b) => b.n - a.n);
  const spots = [sample[0].c];
  if (br('gen_more')) { const s2 = sample.find(o => dist2(o.c.x, o.c.z, spots[0].x, spots[0].z) > R * R * 2); if (s2) spots.push(s2.c); }
  for (const c of spots) {
    const offs = []; for (let i = 0; i < 6; i++) { const a = rng() * TAU, r = rng() * R * 0.8; offs.push([Math.sin(a) * r, Math.cos(a) * r, 0.6 + rng() * 0.6]); }
    state.fx.push({ type: 'spike', x: c.x, z: c.z, r: R, t: 0, dur: 0.6, offs });
    near(c.x, c.z, R, e => {
      let st = tune.genStun;
      if (e.slow > 0) { st *= 2; link('genSlow', '岩刺讓減速的敵人暈眩加倍'); }
      e.stun = Math.max(e.stun, e.kind === 'boss' ? 0 : st);
      damage(e, tune.genDmg * lvMul(s) * worldDmg(), { src: 'gen', area: true });
    });
  }
  sfx('rock'); return true;
}
function castKun(s) {
  const p = state.player, zones = state.fx.filter(f => f.type === 'zone');
  const max = br('kun_big') ? 2 : 1;
  while (zones.length >= max) { const z = zones.shift(); z.t = z.dur; }
  const R = tune.kunRadius * sizeMul(s) * (br('kun_big') ? 1.4 : 1);
  state.fx.push({ type: 'zone', x: p.x, z: p.z, r: R, t: 0, dur: tune.kunTime + (br('kun_big') ? 2 : 0), tick: 0, dmg: tune.kunDmg * lvMul(s) * worldDmg() });
  sfx('earth'); return true;
}
function castZhen(s) {
  const p = state.player, n = tune.zhenTargets + extra(s) + (br('zhen_more') ? 2 : 0), picks = [];
  const cands = []; for (const e of state.enemies) if (!e.dead && dist2(e.x, e.z, p.x, p.z) < tune.zhenRange * tune.zhenRange) cands.push(e);
  if (!cands.length) return false;
  for (let i = 0; i < n && cands.length; i++) picks.push(cands.splice(Math.floor(rng() * cands.length), 1)[0]);
  for (const e of picks) strike(e.x, e.z, tune.zhenRadius, zhenDmg(), false);
  return true;
}
function strike(x, z, r, dmg, fromDodge) {
  const pts = []; let px = x + (rng() - 0.5) * 2, pz = z + (rng() - 0.5) * 2;
  for (let i = 0; i <= 7; i++) { const y = 13 - i * 13 / 7; pts.push([i === 7 ? x : px, y, i === 7 ? z : pz]); px = x + (rng() - 0.5) * 1.2 * (7 - i) / 7; pz = z + (rng() - 0.5) * 1.2 * (7 - i) / 7; }
  state.fx.push({ type: 'bolt', x, z, r, t: 0, dur: 0.28, pts });
  near(x, z, r, e => {
    let d = dmg, st = tune.zhenStun;
    if (e.wet > 0) {
      if (br('zhen_wet')) { d *= 2; st = 0.6; link('zhenWet', '雷擊濕身 ×2，暈眩'); }
      else { d *= tune.linkMult; link('zhenWet', '雷擊濕身 ×1.5'); }
    }
    if (e.kind !== 'boss') e.stun = Math.max(e.stun, st);
    damage(e, d, { src: 'zhen', area: true });
  });
  sfx('thunder');
}
function castLi(s) {
  const p = state.player, t1 = nearest(p.x, p.z, tune.liRange);
  if (!t1) return false;
  const targets = [t1];
  if (br('li_big')) { const t2 = nearest(p.x, p.z, tune.liRange, [t1]); if (t2) targets.push(t2); }
  for (const t of targets) {
    const lead = 0.45; const tx = t.x + (t.mode === 'charge' ? t.dirX * 0 : 0), tz = t.z;
    state.balls.push({ x0: p.x, z0: p.z, x1: tx, z1: tz, t: 0, dur: lead, r: tune.liRadius * sizeMul(s) * (br('li_big') ? 1.5 : 1), dmg: tune.liDmg * lvMul(s) * worldDmg() });
  }
  sfx('fire'); return true;
}
function castDui(s) {
  const p = state.player, dmg = tune.duiDmg * lvMul(s) * worldDmg(), R = tune.duiRange * sizeMul(s), arc = tune.duiArc * Math.PI / 180;
  state.fx.push({ type: 'wave', x: p.x, z: p.z, dir: p.face, arc, r: 0.4, R, t: 0, dur: 0.35, hit: [], dmg });
  if (br('dui_echo')) state.fx.push({ type: 'wave', x: p.x, z: p.z, dir: p.face + Math.PI, arc, r: 0.4, R, t: 0, dur: 0.35, hit: [], dmg });
  sfx('dui'); return true;
}

function updateSkills(dt) {
  const p = state.player;
  for (const s of state.skills) {
    if (s.key === 'xun') continue;
    s.cd -= dt;
    if (s.cd <= 0) {
      let ok = false;
      if (s.key === 'qian') ok = castQian(s);
      else if (s.key === 'kan') ok = castKan();
      else if (s.key === 'gen') ok = castGen(s);
      else if (s.key === 'kun') ok = castKun(s);
      else if (s.key === 'zhen') ok = castZhen(s);
      else if (s.key === 'li') ok = castLi(s);
      else if (s.key === 'dui') ok = castDui(s);
      s.cd = ok ? cdOf(s.key, s) : 0.15;
      s.cdMax = cdOf(s.key, s);
    }
  }
  // 艮's stone shield fills on its own clock.
  if (has('gen')) {
    p.shieldT -= dt;
    if (p.shieldT <= 0) {
      p.shieldT = tune.genShieldEvery;
      const cap = tune.genShieldCap + (br('gen_armor') ? 18 : 0);
      p.shield = Math.min(cap, p.shield + tune.genShieldGain + (br('gen_armor') ? 4 : 0));
    }
  }
  // 巽's blades.
  const xs = skill('xun');
  if (xs) {
    const gust = p.gust > 0, n = tune.xunBlades + extra(xs) + (br('xun_more') ? 2 : 0);
    p.bladeA += tune.xunSpin * (gust ? 1.8 : 1) * dt;
    const R = tune.xunRadius * (gust ? 1.6 : 1), dmg = tune.xunDmg * lvMul(xs) * worldDmg();
    state.bladeN = n; state.bladeR = R;
    for (let i = 0; i < n; i++) {
      const a = p.bladeA + i / n * TAU, bx = p.x + Math.sin(a) * R, bz = p.z + Math.cos(a) * R;
      near(bx, bz, 0.55, e => {
        if (e.xunCd > 0) return;
        e.xunCd = tune.xunHitCd;
        let d = dmg;
        if (e.burn > 0) {
          d *= tune.linkMult; link('xunBurn', '風刃切中灼燒 ×1.5');
          if (br('xun_fire') && e.burnSpread) {
            let other = null; near(e.x, e.z, 2.5, f => { if (!other && f !== e && f.burn <= 0) other = f; });
            if (other) { other.burn = e.burn; other.burnDps = e.burnDps; other.burnSpread = false; }
          }
        }
        if (e.kind !== 'boss') { const l = Math.hypot(e.x - p.x, e.z - p.z) || 1; e.x += (e.x - p.x) / l * tune.xunPush; e.z += (e.z - p.z) / l * tune.xunPush; }
        damage(e, d, { src: 'xun' });
      });
    }
  }
}

function updateEffects(dt) {
  const p = state.player;
  // Swords.
  for (const s of state.shots) {
    s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt;
    near(s.x, s.z, s.big ? 0.6 : 0.35, e => {
      if (s.life <= 0 || s.hit.includes(e.id)) return;
      s.hit.push(e.id);
      let crit = s.crit;
      if (e.stun > 0) { crit = true; link('qianStun', '天劍對暈眩的敵人必定暴擊'); }
      damage(e, s.dmg, { src: 'qian', crit });
      if (s.hit.length > s.pierce) s.life = 0;
    });
  }
  state.shots = state.shots.filter(s => s.life > 0);
  // Fireballs.
  for (const b of state.balls) {
    b.t += dt;
    if (b.t >= b.dur && !b.done) {
      b.done = true;
      state.fx.push({ type: 'blast', x: b.x1, z: b.z1, r: b.r, t: 0, dur: 0.35, c: 'li' });
      near(b.x1, b.z1, b.r, e => {
        let d = b.dmg; if (e.stun > 0) { d *= tune.linkMult; link('liStun', '火球對暈眩的敵人 ×1.5'); }
        applyBurn(e, true); damage(e, d, { src: 'li', area: true });
      });
      sfx('blast');
    }
  }
  state.balls = state.balls.filter(b => !b.done);
  // Fields and waves.
  for (const f of state.fx) {
    f.t += dt;
    if (f.type === 'tide') {
      f.r = 0.3 + (f.R - 0.3) * Math.min(1, f.t / f.dur);
      if (f.t <= f.dur + 0.05) near(f.x, f.z, f.r + 0.4, e => {
        if (f.hit.includes(e.id)) return;
        if (Math.hypot(e.x - f.x, e.z - f.z) < f.r - 1.2) return;
        f.hit.push(e.id);
        let d = f.dmg;
        if (e.burn > 0) { d *= tune.linkMult; e.burn = 0; link('kanBurn', '潮汐澆熄灼燒 ×1.5'); }
        e.wet = tune.wetTime; e.slow = tune.kanSlowTime; e.slowF = Math.max(e.slowF, tune.kanSlow);
        if (br('kan_pull') && e.kind !== 'boss') { const l = Math.hypot(e.x - p.x, e.z - p.z) || 1; const m = Math.min(1.2, l - 0.8); e.x -= (e.x - p.x) / l * m; e.z -= (e.z - p.z) / l * m; }
        damage(e, d, { src: 'kan', area: true });
      });
    } else if (f.type === 'zone') {
      f.tick -= dt;
      if (f.tick <= 0 && f.t < f.dur) {
        f.tick = tune.kunTick;
        near(f.x, f.z, f.r, e => {
          let d = f.dmg; if (e.wet > 0) { d *= tune.linkMult; link('kunWet', '地陣對濕身的敵人 ×1.5'); }
          if (e.kind !== 'boss' || !br('kun_bind')) { e.slow = Math.max(e.slow, 0.6); e.slowF = Math.max(e.slowF, br('kun_bind') ? 0.6 : tune.kunSlow); }
          damage(e, d, { src: 'kun', dot: true });
        });
      }
      if (br('kun_gems')) for (const g of state.gems) if (dist2(g.x, g.z, f.x, f.z) < f.r * f.r) g.fly = 1;
    } else if (f.type === 'wave') {
      f.r = 0.4 + (f.R - 0.4) * Math.min(1, f.t / f.dur);
      if (f.t <= f.dur + 0.05) near(f.x, f.z, f.r + 0.3, e => {
        if (f.hit.includes(e.id)) return;
        const dd = Math.hypot(e.x - f.x, e.z - f.z); if (dd < f.r - 1.2) return;
        if (Math.abs(angDiff(Math.atan2(e.x - f.x, e.z - f.z), f.dir)) > f.arc / 2) return;
        f.hit.push(e.id);
        let d = f.dmg; if (e.burn > 0) { d *= tune.linkMult; link('duiBurn', '澤音對灼燒的敵人 ×1.5'); }
        if (e.kind !== 'boss') { e.x += (e.x - f.x) / (dd || 1) * tune.duiPush; e.z += (e.z - f.z) / (dd || 1) * tune.duiPush; e.stun = Math.max(e.stun, tune.duiStun); }
        if (br('dui_share')) e.mark = 3;
        damage(e, d, { src: 'dui', area: true });
      });
    }
  }
  state.fx = state.fx.filter(f => f.t < f.dur + (f.type === 'zone' ? 0.4 : 0));
  // Enemy bolts.
  for (const b of state.bolts) {
    b.x += b.vx * dt; b.z += b.vz * dt; b.life -= dt;
    if (dist2(b.x, b.z, p.x, p.z) < 0.55 * 0.55) {
      if (p.inv > 0 && p.dash > -tune.dodgeInvuln) { if (!b.dodged) { b.dodged = true; dodgeSuccess(null); } }
      else if (hurt(b.dmg, 'archer')) b.life = 0;
    }
  }
  state.bolts = state.bolts.filter(b => b.life > 0);
  // Hazards: countdowns and the boss's shock rings.
  for (const h of state.hazards) {
    h.t += dt;
    if (h.type === 'wave') {
      h.r += tune.waveSpeed * dt;
      const d = Math.hypot(p.x - h.x, p.z - h.z);
      if (!h.hit && Math.abs(d - h.r) < 0.55) {
        if (p.inv > 0 && p.dash > -tune.dodgeInvuln) { h.hit = true; dodgeSuccess(null); } else if (hurt(tune.bossWaveDmg, 'boss')) h.hit = true;
      }
    }
  }
  state.hazards = state.hazards.filter(h => h.type !== 'wave' || h.r < h.max);
  // Gems and pills.
  const mag = tune.magnetRadius * (br('kun_gems') ? 1.6 : 1);
  for (const g of state.gems) {
    const d = Math.hypot(p.x - g.x, p.z - g.z);
    if (d < mag || state.phase === 'clear') g.fly = 1;
    if (g.fly) { const s = Math.min(d, (tune.magnetSpeed + (state.phase === 'clear' ? 20 : 0)) * dt); g.x += (p.x - g.x) / (d || 1) * s; g.z += (p.z - g.z) / (d || 1) * s; }
    if (d < tune.pickupRadius) { g.taken = true; gainXp(g.v); }
  }
  state.gems = state.gems.filter(g => !g.taken);
  if (state.gems.length > 450) { const extra = state.gems.splice(0, state.gems.length - 450); for (const g of extra) gainXp(g.v); }
  for (const q of state.pills) if (dist2(q.x, q.z, p.x, p.z) < 1.0) { q.taken = true; p.hp = Math.min(p.maxHp, p.hp + tune.pillHeal); toast(`回復丹 +${tune.pillHeal}`, 'good'); sfx('pill'); }
  state.pills = state.pills.filter(q => !q.taken);
}
function gainXp(v) {
  state.xp += v;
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
  p.hurt = Math.max(0, p.hurt - dt); p.gust = Math.max(0, p.gust - dt); p.kanDodge = Math.max(0, p.kanDodge - dt);
  p.burstCd = Math.max(0, p.burstCd - dt);
  p.joyT += dt; if (p.joyT >= 1) { p.joyT = 0; p.joy = 0; }
  const moving = Math.hypot(mx, mz) > 0.15;
  p.moving = moving;
  p.moveT = moving ? p.moveT + dt : 0;
  const lawOn = state.law === 'qian' && p.moveT >= tune.lawMoveAfter;
  state.lawOn = lawOn;
  if (p.charges < tune.dodgeCharges) {
    p.rech += dt * (lawOn ? 1 + tune.lawDodgeBonus : 1);
    if (p.rech >= tune.dodgeRecharge) { p.rech = 0; p.charges++; }
  } else p.rech = 0;
  if (p.inv > 0) p.inv -= dt;
  if (p.dash > 0) {
    const v = tune.dodgeDist / tune.dodgeTime;
    p.x += p.dx * v * dt; p.z += p.dz * v * dt; p.dash -= dt;
    if (p.dash <= 0) p.dash = -0.0001;
  } else {
    if (p.dash < 0) p.dash -= dt;
    if (moving) {
      const l = Math.max(1, Math.hypot(mx, mz));
      const spd = tune.moveSpeed * (lawOn ? 1 + tune.lawMoveBonus : 1) * groundSlow(p.x, p.z);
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
  state.banner += dt;
  if (state.phase !== 'clear') { state.stageT += dt; state.rec.time += dt; }
  for (const t of state.toasts) t.t += dt;
  state.toasts = state.toasts.filter(t => t.t < t.dur);
  if (dodge) tryDodge(mx, mz);
  updatePlayer(dt, mx, mz);
  buildGrid();
  updateLaw(dt);
  spawner(dt);
  for (const e of state.enemies) if (!e.dead) updateEnemy(e, dt);
  // Separation: enemies push apart, the boss pushes all.
  buildGrid();
  for (const e of state.enemies) {
    if (e.dead || e.mode === 'charge' || e.mode === 'bcharge') continue;
    near(e.x, e.z, e.r, f => {
      if (f === e || f.mode === 'charge') return;
      const dx = e.x - f.x, dz = e.z - f.z, d = Math.hypot(dx, dz) || 0.01, o = e.r + f.r - d;
      if (o > 0) { const w = f.kind === 'boss' ? 1 : e.kind === 'boss' ? 0 : 0.5; e.x += dx / d * o * w; e.z += dz / d * o * w; }
    });
  }
  updateSkills(dt);
  updateEffects(dt);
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
function changeLine() {
  const R = state.rec;
  const rows = YAO_RECORD.map(y => {
    const v = y.value(R), score = v / tune[y.target];
    return { line: y.line, label: y.label, unit: y.unit, v, shown: y.fmt ? y.fmt(v) : Math.round(v), score, why: y.why(y.fmt ? y.fmt(v) : Math.round(v)) };
  });
  let best = rows[0]; for (const r of rows) if (r.score > best.score + 1e-9) best = r;
  const from = state.hex.slice(), to = from.slice(); to[best.line] = 1 - to[best.line];
  let main = 'chaser', mk = -1; for (const k in R.byKind) if (k !== 'boss' && R.byKind[k] > mk) { mk = R.byKind[k]; main = k; }
  const fromName = hexName(from), toName = hexName(to), toWorld = worldFor(to);
  const reason = `${best.why}，是六項紀錄中最突出的一項。`;
  const story = state.stage === 1 && from.join('') === '111111' ? EXIT_STORIES[best.line] : LATER_STORY;
  const entry = { stage: state.stage, from, to, line: best.line, fromName, toName, fromWorld: state.world.name, toWorld: toWorld.name,
    reason, story, rows, main, kills: R.kills, time: Math.round(R.time) };
  state.path.push(entry); state.hex = to;
  events.push({ type: 'changeLine', line: best.line, to: toName });
  return entry;
}
