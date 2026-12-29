// PROTOTYPE - NOT FOR PRODUCTION
// Question: 靠走位、閃避、自動卦技和道器齊發，割草戰鬥好不好玩？
// Date: 2026-12-28
// The record of a run: every input, choice, event and a sample each second, kept on this device only
// and written out when the player asks. Nothing is ever sent anywhere. evidence/read-record.js reads it.
// The inputs and the seed are enough to play the run again step by step.
'use strict';
const RECORD_BUILD = 'iteration-27';
const RUNS_KEY = 'aetherweave.runs', RUNS_MAX = 8;
let LOG = null, logged = 0; // the run being recorded; how far into events it has read
const r2 = v => Math.round(v * 100) / 100;
const quant = v => Math.round(v * 16) / 16; // the stick in sixteenths, so what is written is what was played

function recordStart(key) {
  const conf = {}; for (const k in CONFIG) if (CONFIG[k] && CONFIG[k].value !== undefined && CONFIG_BASE[k] !== CONFIG[k].value) conf[k] = CONFIG[k].value;
  LOG = { build: RECORD_BUILD, at: new Date().toISOString().slice(0, 16), seed: seedUsed, art: state.art.key, key, traveler: tune.traveler === 2 ? 'f' : 'm',
    device: { touch: touchMode, w: innerWidth, h: innerHeight, dpr: devicePixelRatio || 1 }, conf, steps: 0,
    input: [], // [steps, x, z, dodge]: how many steps in a row were played with this
    picks: [], // [step, offered, taken]; taken -1: all three dealt again
    samples: [], // each second: see SAMPLE
    events: [], stages: [], fps: [], end: '' };
  logged = events.length;
}
const SAMPLE = ['t', 'stage', 'x', 'z', 'hp', 'enemies', 'kills', 'level', 'combo', 'dodges', 'volleys', 'gemsLying'];
function recordStep(mx, mz, dodge) { // before each step of play
  if (!LOG) return;
  const I = LOG.input, last = I[I.length - 1], d = dodge ? 1 : 0;
  if (last && last[1] === mx && last[2] === mz && last[3] === d) last[0]++; else I.push([1, mx, mz, d]);
  LOG.steps++;
}
function recordAfter() { // after it: what happened, and a sample each second
  if (!LOG) return;
  if (events.length < logged) logged = 0; // a check emptied it
  for (; logged < events.length; logged++) { const { type, ...rest } = events[logged]; LOG.events.push([r2(state.totalTime), type, rest]); }
  if (LOG.steps % 60 === 0) {
    const p = state.player;
    LOG.samples.push([r2(state.totalTime), state.stage, r2(p.x), r2(p.z), Math.round(p.hp), state.enemies.length, state.kills, state.level, state.combo, state.rec.dodges, state.rec.volleys, state.gems.length]);
  }
}
const cardId = c => c.id || (c.type === 'heal' ? 'heal' : `${c.type}:${c.key}`);
function recordPick(cards, i) { if (LOG) LOG.picks.push([LOG.steps, cards.map(cardId), i]); }
function recordStage(E) { // at a settlement
  if (LOG) LOG.stages.push({ stage: E.stage, from: E.fromName, to: E.toName, line: E.line + 1, time: E.time, kills: E.kills, lines: E.rows.map(r => ({ v: r2(r.v), light: r2(r.score), rest: r.rest })),
    raw: { ...state.rec }, damage: roundAll(state.dmgBy), felledBy: { ...state.killBy }, felled: { ...state.killKind }, hurtBy: roundAll(state.hurtBy), boosts: { ...state.boosts }, skills: state.skills.map(s => `${s.key}${s.lv}`), comboBest: state.comboBest });
}
const roundAll = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));
let frames = { n: 0, slow: 0, worst: 0, t: 0 };
function recordFrame(dt) { // how smooth it ran: every ten seconds of play, frames a second, slow ones, the worst in ms
  if (!LOG || LOG.end) return;
  frames.n++; frames.t += dt; if (dt > 0.034) frames.slow++; frames.worst = Math.max(frames.worst, dt);
  if (frames.t >= 10) { LOG.fps.push([Math.round(frames.n / frames.t), frames.slow, Math.round(frames.worst * 1000), state.enemies.length]); frames = { n: 0, slow: 0, worst: 0, t: 0 }; }
}
function recordEnd(how) { // the run is over: keep it on this device
  if (!LOG || LOG.end) return;
  LOG.end = how; LOG.total = { time: r2(state.totalTime), kills: state.kills, level: state.level, comboBest: state.comboBest, chests: state.chestsOpened, rerolls: tune.rerolls - state.rerolls, prizes: state.prizes, fused: state.fused ? { name: state.fused.name, at: r2(state.fused.at), shatters: state.shatters, rocks: state.rocksMade } : null,
    damage: roundAll(state.dmgBy), felledBy: { ...state.killBy }, felled: { ...state.killKind }, hurtBy: roundAll(state.hurtBy), boosts: { ...state.boosts }, skills: state.skills.map(s => ({ key: s.key, lv: s.lv, br: Object.keys(s.br) })) };
  if (how !== 'finished' && how !== 'died' && LOG.steps < 300) return; // left within five seconds: nothing to learn
  let all = storedRuns(); all.push(LOG);
  for (all = all.slice(-RUNS_MAX); all.length; all.shift()) try { localStorage.setItem(RUNS_KEY, JSON.stringify(all)); return; } catch (e) { /* full: the oldest goes */ }
}
function storedRuns() { try { return JSON.parse(localStorage.getItem(RUNS_KEY)) || []; } catch (e) { return []; } }
function allRuns() { // the stored ones, and the one still being played
  const all = storedRuns(); if (LOG && !LOG.end && LOG.steps > 60) all.push({ ...LOG, end: 'playing' });
  return all;
}

// ---- Out of the device, only by the player's own tap ------------------------------------------
let exportNote = '', exportNoteT = 0;
const say = s => { exportNote = s; exportNoteT = 4; };
async function exportRuns() {
  const runs = allRuns(); if (!runs.length) { say('還沒有紀錄：先打一局'); return; }
  const name = `aetherweave-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.json`, text = JSON.stringify({ format: 'aetherweave-runs/1', sample: SAMPLE, runs });
  const file = typeof File === 'function' ? new File([text], name.replace('.json', '.txt'), { type: 'text/plain' }) : null; // as text: every phone lets that be shared
  if (touchMode && file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); say('已分享紀錄檔'); return; } catch (e) { if (e && e.name === 'AbortError') { say('已取消'); return; } }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  say(`已下載 ${name}`);
}
function summary(L) { // one run in a few lines, short enough to paste
  const S = L.stages.map(s => `第${s.stage}關 ${s.from}→${s.to} ${s.line}爻 ${s.time}秒 擊倒${s.kills} 六爻[${s.lines.map(l => l.rest ? '休' : `${Math.round(l.v * 100)}%`).join(' ')}] 閃${s.raw.dodges} 齊${s.raw.volleys}`);
  const T = L.total || {}, n = L.events.reduce((o, e) => { o[e[1]] = (o[e[1]] || 0) + 1; return o; }, {}), low = L.fps.length ? Math.min(...L.fps.map(f => f[0])) : '-';
  return [`#${L.build} ${L.at} ${L.end} 種子${L.seed} ${L.art} 起手${L.key} ${L.device.touch ? '觸控' : '鍵鼠'}${L.device.w}x${L.device.h}`, ...S,
    T.time ? `總計 ${T.time}秒 擊倒${T.kills} Lv${T.level} 連殺${T.comboBest} 寶箱${T.chests} ${T.prizes ? `重抽${T.rerolls} 搶奪點[${T.prizes.map(q => `第${q.stage}關 ${{ got: '搶到', gone: '沒搶到', up: '還在' }[q.end]} 最近${q.near}公尺`).join('，')}] ` : ''}${T.fused ? `本命卦${T.fused.name}@${T.fused.at} ` : ''}掉落${JSON.stringify(T.boosts)}` : '', T.damage ? `傷害${JSON.stringify(T.damage)} 受傷${JSON.stringify(T.hurtBy)}` : '',
    T.skills ? `卦技 ${T.skills.map(s => `${s.key}${s.lv}(${s.br.join(',')})`).join(' ')}` : '', `事件 閃避${n.dodge || 0}/成功${n.dodgeHit || 0} 受傷${n.hurt || 0} 回復丹${n.pill || 0} 齊發${n.volley || 0} 全亮${n.burst || 0} 最低每秒畫格${low}`].filter(Boolean).join('\n');
}
async function copySummary() {
  const runs = allRuns(); if (!runs.length) { say('還沒有紀錄：先打一局'); return; }
  const text = runs.map(summary).join('\n\n');
  try { await navigator.clipboard.writeText(text); say(`已複製 ${runs.length} 局摘要，可以直接貼上`); return; } catch (e) { /* an old browser: the way below */ }
  const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.appendChild(t); t.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } t.remove(); say(ok ? `已複製 ${runs.length} 局摘要，可以直接貼上` : '這個瀏覽器不讓複製，請改用匯出檔案');
}
