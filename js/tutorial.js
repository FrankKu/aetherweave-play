// PROTOTYPE - NOT FOR PRODUCTION
// Question: 靠走位、閃避、自動卦技和道器齊發，割草戰鬥好不好玩？
// Date: 2026-12-29
// The tutorial: ten short steps played on the real rules, and the handbook, which covers everything in
// the game. The handbook reads the same words and values the game uses, so it cannot fall out of date.
'use strict';
const TAUGHT_KEY = 'aetherweave.taught';
let taught = true;
try { taught = localStorage.getItem(TAUGHT_KEY) === '1'; } catch (e) { /* storage off: it is not asked each time */ }
const setTaught = () => { taught = true; try { localStorage.setItem(TAUGHT_KEY, '1'); } catch (e) { /* as above */ } };

// ---- The steps ----------------------------------------------------------------------------
const foeAt = (kind, a, d, hp) => { const p = state.player, e = spawnEnemy(kind, a); e.x = p.x + Math.sin(a) * d; e.z = p.z + Math.cos(a) * d; clampToField(e, 1); if (hp) e.hp = e.maxHp = hp; return e; };
const crowd = (n, hp) => { const a = state.tut.n++ * 2.1; for (let i = 0; i < n; i++) { const e = foeAt('chaser', a, 7, hp); e.x += Math.sin(i * 2.4) * Math.sqrt(i) * 0.35; e.z += Math.cos(i * 2.4) * Math.sqrt(i) * 0.35; } };
const clearField = () => { state.enemies = []; state.hazards = []; state.bolts = []; };
const TUTORIAL = [
  { title: '移動', mark: 'stick', text: () => touchMode ? '按住左半邊螢幕拖曳，讓行旅者走動' : '用 WASD 或方向鍵走動（手把用左搖桿）',
    done: T => T.moved > 1.5 },
  { title: '自動攻擊', mark: 'slots', text: () => '不用按攻擊鍵。敵人進入射程，卦技就會自動施放：打倒 6 隻',
    start: T => { T.k0 = state.kills; }, tick: T => { if (state.enemies.length < 3) for (let i = 0; i < 3; i++) foeAt('chaser', T.t * 2 + i * 2.1, 8); }, done: T => state.kills - T.k0 >= 6 },
  { title: '升級', mark: 'xp', text: () => '走近發光的經驗珠就會吸過來。經驗條滿了就升級，三張卡選一張',
    start: T => { clearField(); T.picks = state.tut.picks; state.need = 6; state.xp = 0; for (let i = 0; i < 9; i++) state.gems.push({ x: state.player.x + Math.sin(i * 0.7) * 6.5, z: state.player.z + Math.cos(i * 0.7) * 6.5, v: 1, fly: 0 }); },
    tick: T => { if (!state.gems.length && state.tut.picks === T.picks && !state.pending) gainXp(state.need); }, done: T => state.tut.picks > T.picks },
  { title: '閃避', mark: 'dodge', text: () => `紅色範圍是敵人要打的地方。站在裡面看到「閃！」，就${touchMode ? '按右下的閃避鈕' : '按空白鍵'}衝出去`,
    start: T => { clearField(); T.d0 = state.rec.dodges; }, tick: () => { if (!state.enemies.some(e => e.kind === 'charger')) { const e = foeAt('charger', state.tut.n++ * 1.9, 6.5, 1e7); e.st = 0.4; } }, done: T => state.rec.dodges > T.d0 },
  { title: '古鏡：齊發', mark: 'art', text: () => '你帶著古鏡：成功閃避一次，身上所有卦技就立刻各放一次，叫做「齊發」。再閃一次，看卦技欄同時亮起',
    start: T => { T.v0 = state.volleyN; state.art.wait = 0; }, tick: () => { if (!state.enemies.some(e => e.kind === 'charger')) { const e = foeAt('charger', state.tut.n++ * 1.9, 6.5, 1e7); e.st = 0.4; } }, done: T => state.volleyN > T.v0 },
  { title: '銅印：齊發', mark: 'art', text: () => '另一件道器是銅印：在腳下的圈內守住 1.5 秒就齊發，圈內可以走動。每局只能帶一件，開局時選',
    start: T => { clearField(); Object.assign(state.art, { key: 'seal', t: 0, wait: 0, held: false }); T.v0 = state.volleyN; }, tick: T => { if (state.enemies.length < 4) foeAt('chaser', T.t * 3, 9); }, done: T => state.volleyN > T.v0 },
  { title: '道具與寶箱', mark: 'boosts', text: () => '疾風羽加走速、聚靈石加撿取距離、流光沙加攻速，整局有效；紅色回復丹補滿生命。走到寶箱旁打開它',
    start: T => { clearField(); state.player.hp = state.player.maxHp * 0.5; T.c0 = state.chestsOpened; const p = state.player; BOOST_ORDER.forEach((kind, i) => state.drops.push({ kind, x: p.x - 5 + i * 5, z: p.z - 6.5, fly: 0 })); state.pills.push({ x: p.x + 6, z: p.z, t: 0 }); state.chests.push({ x: p.x - 9, z: p.z - 2 }); for (const o of [...state.drops, ...state.pills, ...state.chests]) clampToField(o, 2); },
    done: T => state.chestsOpened > T.c0 },
  { title: '六條爻', mark: 'hex', text: () => `右上的卦象有六條爻，各是一種殺法，做得越多越亮。試試二爻「一網打盡」：讓 ${tune.massN} 隻以上同時倒下`,
    start: T => { clearField(); T.m0 = state.rec.massKills; T.next = 0; for (const s of state.skills) s.cd = 0.8; }, tick: T => { T.next -= 1 / 60; if (state.enemies.length < 3 && T.next <= 0) { crowd(22, 1); T.next = 2.5; } }, done: T => state.rec.massKills > T.m0 },
  { title: '融合：本命卦', mark: 'slots', text: () => '卦技練滿 8 級，就能和道器融合成「本命卦」，每局一次。教學先幫你把乾練滿：選那張發光的卡',
    start: T => { clearField(); Object.assign(state.art, { key: 'mirror', t: 0, wait: 0, held: false }); skill('qian').lv = 8; state.pending = 1; T.after = 0; }, tick: T => { if (state.fused) { T.after += 1 / 60; if (state.enemies.length < 14) crowd(8, 420); } else if (!state.pending) state.pending = 1; }, done: T => T.after > 5 },
  { title: '過關', mark: 'hex', text: () => `每關撐過 ${tune.stageTime} 秒，再打倒守衛。結算時最亮的一條爻會翻轉，變成新的卦，也就是下一個世界`,
    start: () => clearField(), done: T => T.t > 6 },
];

function startTutorial() {
  recordEnd('left'); LOG = null; // a lesson is no run
  seed = 7; artSel = ARTIFACT_ORDER.indexOf('mirror'); state = { t: 0, score: 0, gained: '' }; newRun('qian', 'mirror');
  state.banner = 99; state.toasts = []; state.tut = { i: -1, n: 0, picks: 0, T: null, rest: 0 }; scene = 'play'; nextStep();
}
function nextStep() {
  const U = state.tut; U.i++; U.rest = 0;
  if (U.i >= TUTORIAL.length) { endTutorial(true); return; }
  U.T = { t: 0, moved: 0 }; const s = TUTORIAL[U.i]; if (s.start) s.start(U.T);
}
function endTutorial(all) { setTaught(); touch.stick = null; state.tut = null; scene = all ? 'taught' : 'title'; if (!all) sfx('pick'); else sfx('clear'); }
function tutorialStep(dt) { // after each step of play. Nothing here can kill, and the clock stands still
  const U = state.tut, T = U.T, s = TUTORIAL[U.i], p = state.player;
  state.stageT = 40; state.pillAt = state.boostAt = state.totalTime; p.hp = Math.max(p.hp, p.maxHp * 0.45);
  if (U.rest > 0) { U.rest -= dt; if (U.rest <= 0) nextStep(); return; }
  T.t += dt; if (p.moving) T.moved += dt; if (s.tick) s.tick(T);
  if (T.t > 0.6 && s.done(T)) { U.rest = 1.3; sfx('level'); }
}
const TUT_FIRST = () => [{ type: 'new', key: 'kun' }, { type: 'new', key: 'dui' }, { type: 'new', key: 'li' }]; // three that strike a crowd, for the lesson of the lines
function tutorialCards() { state.tut.picks++; return state.tut.picks === 1 ? TUT_FIRST() : genCards(); }

const TUT_SKIP = { x: 640 + 205, y: 14, w: 150, h: 52 };
function drawTutorial() {
  const U = state.tut, s = TUTORIAL[U.i]; if (!s) return;
  const ok = U.rest > 0, k = UIS, y0 = H - 70 * k - 14 - 25 * k, w = 800, x = W / 2 - w / 2, h = 112, y = y0 - h - 22;
  const pulse = 0.55 + 0.45 * Math.sin(uiT * 6);
  for (const m of markOf(s.mark)) { ctx.strokeStyle = `rgba(255,224,138,${pulse})`; ctx.lineWidth = 5; if (m.r) { ctx.beginPath(); ctx.arc(m.x, m.y, m.r + 8, 0, TAU); ctx.stroke(); } else { roundRect(m.x - 5, m.y - 5, m.w + 10, m.h + 10, 12); ctx.stroke(); } }
  panel(x, y, w, h, 0.86); ctx.strokeStyle = ok ? '#7ee08a' : GOLD; ctx.lineWidth = 2; roundRect(x, y, w, h, 10); ctx.stroke();
  text(`${U.i + 1}／${TUTORIAL.length}　${s.title}`, x + 22, y + 25, 22, ok ? '#7ee08a' : GOLD, 'left'); if (ok) text('做到了！', x + w - 22, y + 25, 22, '#7ee08a', 'right');
  para(s.text(), x + 22, y + 58, w - 44, 20, PAPER, 1.35);
  const B = TUT_SKIP; panel(B.x, B.y, B.w, B.h, 0.85); text(touchMode ? '略過教學' : '略過教學（K）', B.x + B.w / 2, B.y + B.h / 2, 18, PAPER);
}
function markOf(id) { // where on the screen a step points
  const U = UIS, sw = 70 * U, n = tune.maxSlots, sx = W / 2 - (n * sw + (n - 1) * 10) / 2;
  if (id === 'stick') return touchMode ? [{ x: 250, y: H - 220, r: 90 }] : [];
  if (id === 'dodge') return touchMode ? [DODGE_BTN] : [{ x: 16, y: 66 * U, w: 150 * U, h: 36 * U }];
  if (id === 'slots') return [{ x: sx, y: H - sw - 14, w: n * sw + (n - 1) * 10, h: sw }];
  if (id === 'xp') return [{ x: W / 2 - 274 * U, y: H - sw - 14 - 31 * U, w: 548 * U, h: 25 * U }];
  if (id === 'art') return [{ x: 12, y: 14 + 104 * U + 8, w: 76 * U, h: 88 * U }];
  if (id === 'boosts') return [{ x: 12, y: 14 + 104 * U + 8 + 88 * U + 6, w: 108 * U, h: 78 * U }];
  return [{ x: W - 200, y: 14, w: 188, h: 118 * U }];
}

// ---- Asked once, the first time; and the end of the lesson ----------------------------------
const ASK_BTNS = [{ x: 640 - 330, y: 380, w: 310, h: 90, label: '開始教學', sub: '邊玩邊學，約兩分鐘', go: startTutorial }, { x: 640 + 20, y: 380, w: 310, h: 90, label: '直接開始', sub: '之後可在標題畫面再看', go: () => { setTaught(); scene = 'traveler'; } }];
const TAUGHT_BTNS = [{ x: 640 - 480, y: 560, w: 300, h: 76, label: '開始第一局', go: () => { scene = 'traveler'; } }, { x: 640 - 150, y: 560, w: 300, h: 76, label: '看說明手冊', go: () => openHandbook('taught') }, { x: 640 + 180, y: 560, w: 300, h: 76, label: '再上一次教學', go: startTutorial }];
let btnSel = 0;
function btnScene(list, back) { // a row of buttons: keys, taps, clicks
  uiT += STEP; const n = navX(); if (n) { btnSel = (btnSel + n + list.length) % list.length; sfx('pick'); }
  let b = confirmKey() ? list[btnSel % list.length] : null; for (const p of touch.taps) b = list.find(q => inBox(p, q)) || b; touch.taps.length = 0;
  if (!b && back && pressed('Escape')) { back(); return; } if (b) { btnSel = 0; sfx('pick'); b.go(); }
}
function drawBtns(list) {
  list.forEach((b, i) => { const on = i === btnSel % list.length; ctx.fillStyle = 'rgba(28,22,44,0.94)'; roundRect(b.x, b.y, b.w, b.h, 14); ctx.fill(); ctx.strokeStyle = on ? '#fff2c0' : '#8a80a4'; ctx.lineWidth = on ? 5 : 2; roundRect(b.x, b.y, b.w, b.h, 14); ctx.stroke();
    text(b.label, b.x + b.w / 2, b.y + b.h / 2 - (b.sub ? 13 : 0), 26, PAPER); if (b.sub) text(b.sub, b.x + b.w / 2, b.y + b.h / 2 + 22, 16, '#c8c0d8'); });
}
function drawAsk() { ctx.fillStyle = 'rgba(16,12,30,0.7)'; ctx.fillRect(0, 0, W, H); text('第一次來到雲橋？', W / 2, 220, 48, GOLD); text('教學會帶你把每個動作都做一次，過程中不會輸，隨時可以略過', W / 2, 296, 22, '#e8e2f2'); drawBtns(ASK_BTNS); }
function drawTaught() {
  ctx.fillStyle = 'rgba(14,10,26,0.88)'; ctx.fillRect(0, 0, W, H); text('教學完成', W / 2, 84, 46, GOLD); text('上場前再記住五件事', W / 2, 142, 22, '#d8d0e8');
  ['紅色一定是敵人的攻擊；你的招式沒有紅框', '撐不住就往外圈繞，怪會排成一串，最好一次清掉', '同一卦技練到 4 級、8 級會變強很多，不要每種都只練一點', '打倒菁英「犀王」一定有寶箱，畫面外會有箭頭指路', '忘了怎麼讓爻變亮，按暫停就看得到；全部介紹在說明手冊'].forEach((s, i) => { panel(W / 2 - 440, 184 + i * 68, 880, 56, 0.6); text(`${i + 1}`, W / 2 - 408, 212 + i * 68, 26, GOLD); text(s, W / 2 - 376, 212 + i * 68, 21, PAPER, 'left'); });
  drawBtns(TAUGHT_BTNS);
}

// ---- The handbook -------------------------------------------------------------------------
let BOOK = { tab: 0, sub: 0, back: 'title' };
const openHandbook = back => { BOOK = { tab: 0, sub: 0, back }; scene = 'handbook'; };
const BOOK_CLOSE = { x: 1280 - 176, y: 14, w: 152, h: 56 };
const bookTabs = () => PAGES.map((p, i) => ({ x: 20, y: 84 + i * 68, w: 186, h: 60, i }));
const bookSubs = () => { const n = (PAGES[BOOK.tab].subs || []).length, w = Math.min(124, 1010 / Math.max(1, n) - 8); return Array.from({ length: n }, (_, i) => ({ x: 232 + i * (w + 8), y: 96, w, h: 60, i })); };
function updateHandbook() {
  uiT += STEP; const P = PAGES[BOOK.tab], ns = (P.subs || []).length, ny = navY(), nx = navX();
  if (ny) { BOOK.tab = (BOOK.tab + ny + PAGES.length) % PAGES.length; BOOK.sub = 0; sfx('pick'); } if (nx && ns) { BOOK.sub = (BOOK.sub + nx + ns) % ns; sfx('pick'); }
  let shut = pressed('Escape') || pressed('KeyH') || pressed('PadY');
  for (const p of touch.taps) { const t = bookTabs().find(b => inBox(p, b)), s = bookSubs().find(b => inBox(p, b)); if (t) { BOOK.tab = t.i; BOOK.sub = 0; sfx('pick'); } else if (s) { BOOK.sub = s.i; sfx('pick'); } else if (inBox(p, BOOK_CLOSE)) shut = true; }
  touch.taps.length = 0; if (shut) scene = BOOK.back;
}
function drawHandbook() {
  ctx.fillStyle = 'rgba(14,10,26,0.94)'; ctx.fillRect(0, 0, W, H); text('說明手冊', 232, 44, 32, GOLD, 'left');
  text(touchMode ? '點左邊換主題' : '↑↓ 換主題　←→ 換項目　Esc 關閉', 400, 46, 17, '#b8b0cc', 'left');
  panel(BOOK_CLOSE.x, BOOK_CLOSE.y, BOOK_CLOSE.w, BOOK_CLOSE.h, 0.9, '60,44,90'); text('關閉', BOOK_CLOSE.x + BOOK_CLOSE.w / 2, BOOK_CLOSE.y + BOOK_CLOSE.h / 2, 22, PAPER);
  for (const b of bookTabs()) { const on = b.i === BOOK.tab; panel(b.x, b.y, b.w, b.h, on ? 0.95 : 0.6, on ? '92,66,130' : '40,32,60'); if (on) { ctx.strokeStyle = GOLD; ctx.lineWidth = 3; roundRect(b.x, b.y, b.w, b.h, 10); ctx.stroke(); } text(PAGES[b.i].name, b.x + b.w / 2, b.y + b.h / 2, 22, on ? '#fff2c0' : PAPER); }
  panel(222, 84, 1038, 612, 0.55, '40,32,60'); const P = PAGES[BOOK.tab];
  for (const b of bookSubs()) { const S = P.subs[b.i], on = b.i === BOOK.sub; ctx.fillStyle = S.hex || '#4a3c70'; roundRect(b.x, b.y, b.w, b.h, 10); ctx.fill(); if (on) { ctx.strokeStyle = '#fff2c0'; ctx.lineWidth = 5; roundRect(b.x, b.y, b.w, b.h, 10); ctx.stroke(); } const ink = S.hex ? inkOn(S.hex) : PAPER;
    if (S.tri) { drawTrigram(b.x + 34, b.y + 30, 36, S.tri, ink); ctx.font = `26px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = ink; ctx.fillText(S.name, b.x + 86, b.y + 31); } else text(S.name, b.x + b.w / 2, b.y + 30, 20, PAPER); }
  P.draw(246, P.subs ? 176 : 104, 990, P.subs ? P.subs[BOOK.sub] : null);
}
// Rows of a name and what it does. size: the words; gap: between two rows.
function rows(list, x, y, w, size = 20, gap = 12, nameW = 170) {
  for (const [name, body, c] of list) { text(name, x, y + size * 0.7, size + 1, c || GOLD, 'left'); y = para(body, x + nameW, y + size * 0.7, w - nameW, size, PAPER, 1.38) - size * 0.38 + gap; }
  return y;
}
const cdBase = key => Math.round(tune[(key === 'xun' ? 'xunFly' : key) + 'Cd'] / tune.castRate * 10) / 10;
const PAGES = [
  { name: '操作', draw(x, y, w) { y = rows([
    ['移動', touchMode ? '按住左半邊螢幕拖曳，按下的地方就是搖桿中心' : 'WASD 或方向鍵；手把用左搖桿'],
    ['攻擊', '全部自動。卦技各有冷卻，敵人進入射程就會施放，移動中也照樣打'],
    ['閃避', `${touchMode ? '右下的大按鈕' : '空白鍵；手把 A 鍵'}。衝刺 ${tune.dodgeDist} 公尺，前 ${tune.dodgeInvuln} 秒不會受傷，每 ${tune.dodgeRecharge} 秒恢復一格`],
    ['成功閃避', '站在紅色預警裡時衝到外面，或在攻擊碰到你的瞬間閃過。穿過敵人身體、沒有攻擊時的空閃都不算'],
    ['升級', touchMode ? `時間會暫停，點一張卡選取。不滿意可點右上的「重抽」，一次換掉三張，每局 ${tune.rerolls} 次，融合卡會留著` : `時間會暫停。滑鼠點選，或用 ←→ 加 Enter，或按 1 2 3。不滿意按 R 重抽，一次換掉三張，每局 ${tune.rerolls} 次，融合卡會留著`],
    ['暫停', touchMode ? '右上的暫停鈕，可看六爻說明、手冊、全螢幕、震動開關與紀錄匯出' : 'P 或 Esc，可看六爻說明、手冊、全螢幕（F）、震動開關（V）與紀錄匯出（E、C）；M 靜音'],
    ['一局流程', `選行旅者（男女只有外觀不同）、道器、起手卦技，接著打兩關。每關撐過 ${tune.stageTime} 秒後守衛登場，打倒他就過關。生命歸零這局就結束`],
    ['升級重點', `卦技最多帶 ${tune.maxSlots} 種，每種 ${tune.maxLevel} 級。2、4、6、8 級加傷害與範圍，3、5、7 級各選一項強化。全部卦技的攻速也會隨角色等級變快。卡上有金色「連動」框，代表它能和你手上的卦技互相配合`],
  ], x, y, w); } },
  { name: '畫面', draw(x, y, w) { // a small picture of the screen, numbered
    const S = { x, y: y + 4, w: 560, h: 315 }, at = (a, b) => [S.x + a * S.w, S.y + b * S.h]; ctx.fillStyle = '#5d7078'; roundRect(S.x, S.y, S.w, S.h, 10); ctx.fill();
    const L = [[0.13, 0.09, 0.24, 0.15, '生命、護盾、閃避格'], [0.05, 0.31, 0.08, 0.17, '道器與齊發進度：外圈滿就會齊發，變暗是等待中'], [0.06, 0.53, 0.1, 0.17, '走速、撿取、攻速道具的累計'], [0.5, 0.07, 0.24, 0.11, '倒數時間；守衛登場後是他的生命'], [0.91, 0.1, 0.16, 0.17, '本卦的六條爻，越亮代表做得越多；有框的一條目前最亮'], [0.91, 0.36, 0.12, 0.14, `連殺數，${tune.comboGap} 秒沒打倒敵人就中斷`], [0.5, 0.83, 0.42, 0.06, '等級與經驗條'], [0.5, 0.93, 0.3, 0.1, '四個卦技欄，暗色掃過的是冷卻'], [0.9, 0.8, 0.13, 0.22, '閃避鈕（手機）；發亮代表現在閃會成功']];
    L.forEach(([a, b, c, d], i) => { const [cx, cy] = at(a, b); panel(cx - c * S.w / 2, cy - d * S.h / 2, c * S.w, d * S.h, 0.8); text(String(i + 1), cx, cy, 20, GOLD); });
    let yy = y + 8; L.slice(0, 6).forEach((l, i) => { text(String(i + 1), x + 590, yy + 12, 21, GOLD); yy = para(l[4], x + 612, yy + 12, w - 616, 18, PAPER, 1.35) + 6; });
    yy = y + 340; L.slice(6).forEach((l, i) => { text(String(i + 7), x + 12, yy + 12, 21, GOLD); text(l[4], x + 36, yy + 12, 19, PAPER, 'left'); yy += 32; });
    rows([['紅色外框', '敵人的攻擊範圍，內側的亮線縮到底就會打下來。你自己的招式不會有紅框', '#ff8a7a'], ['黃色箭頭', '指向畫面外的寶箱；受傷時，粉紅箭頭指向回復丹'], ['地上的圈', '帶銅印時腳下的圈，守在裡面就會累積']], x, yy + 14, w, 19, 10, 130); } },
  { name: '道器', draw(x, y, w) { text('開局選一件，整局不換。做到它要求的動作，身上所有卦技立刻各放一次，叫做「齊發」', x, y + 14, 20, '#d8d0e8', 'left'); y += 50;
    for (const k of ARTIFACT_ORDER) { const A = ARTIFACTS[k]; drawArtifactIcon(x + 56, y + 78, 84, k); text(A.name, x + 56, y + 150, 24, A.color); y = Math.max(y + 184, rows([['怎麼觸發', fillText(A.when)], ['訣竅', fillText(A.tip)], ['限制', fillText(A.limit)], ['適合', k === 'mirror' ? '喜歡在預警裡穿梭的玩家；整局不閃避就不會齊發' : '想要穩定齊發的玩家；邊打邊在小範圍繞圈就好']], x + 140, y + 6, w - 150, 19, 10, 110)) + 14; }
    text(`齊發後要等 ${tune.volleyWait} 秒才能再觸發，不會改變卦技原本的冷卻。任一條爻全亮時，也會免費齊發一次`, x, y + 12, 19, '#c8b8e8', 'left'); } },
  { name: '卦技', subs: TRIGRAM_ORDER.map(k => ({ name: TRIGRAMS[k].ch, tri: k, hex: TRIGRAMS[k].hex })), draw(x, y, w, S) { const k = S.tri, T = TRIGRAMS[k], cd = s => s.replace('{cd}', cdBase(k));
    text(`${T.ch}・${T.skill}`, x, y + 18, 30, T.color, 'left'); text(`象徵${T.img}`, x + 190, y + 20, 18, '#c8c0d8', 'left');
    y = rows([['效果', fillText(cd(T.what))], ['何時施放', fillText(cd(T.when))], ['限制', fillText(cd(T.limit))], ['升級', `2、4、6、8 級各加傷害 ${Math.round(tune.lvDmg * 100)}%、${AREA_WORD[k] || '範圍'} ${Math.round(tune.lvArea * 100)}%、射程 ${Math.round(tune.lvReach * 100)}%${MORE_WORD[k] ? `；4 級和 8 級各多一發${MORE_WORD[k]}，打不同的敵人` : ''}`]], x, y + 52, w, 19, 8, 110) + 6;
    text('三項強化，3、5、7 級各選一項', x, y + 12, 20, GOLD, 'left'); y += 36;
    for (const b of BRANCHES[k]) { panel(x - 6, y, w + 6, 74, 0.6); text(b.name, x + 10, y + 37, 23, T.color, 'left'); text(fillText(b.what), x + 90, y + 24, 18, PAPER, 'left'); text(`${fillText(b.when)}；${fillText(b.limit)}`, x + 90, y + 52, 16, '#b8b0cc', 'left'); y += 82; } } },
  { name: '融合', subs: TRIGRAM_ORDER.map(k => ({ name: TRIGRAMS[k].ch, tri: k, hex: TRIGRAMS[k].hex })), draw(x, y, w, S) { const k = S.tri, T = TRIGRAMS[k];
    y = para(`卦技練滿 ${tune.fuseLevel} 級後，下次升級固定出現發光的融合卡。道器當上卦、卦技當下卦，合成你的「本命卦」。每局一次，等級、強化與道器都保留，融合當下立刻齊發一次`, x, y + 14, w - 24, 19, '#d8d0e8', 1.4) + 8;
    for (const a of ARTIFACT_ORDER) { const F = fusionOf(a, k); panel(x - 6, y, w + 6, 178, 0.6); drawHexagram(x + 66, y + 74, 92, F.bits, T.color); text(hexName(F.bits), x + 66, y + 146, 23, T.color); text(`${ARTIFACTS[a].name} ＋ ${T.ch}・${T.skill}`, x + 156, y + 30, 22, GOLD, 'left');
      rows([['效果', `${fillText(F.what)}${k === 'dui' ? '' : `。${T.skill}傷害 ${tune.fuseDmg} 倍`}`], ['限制', fillText(F.limit)]], x + 156, y + 58, w - 176, 19, 10, 70); y += 190; } } },
  { name: '六爻', draw(x, y, w) { y = para('一個卦由六條線組成，最下面是初爻，最上面是上爻。每條爻各看一種殺法，做得越多越亮。過關時最亮的一條翻轉，陽變陰、陰變陽，成為新的卦，就是下一個世界。上一關變過的爻，這關休息', x, y + 14, w - 24, 19, '#d8d0e8', 1.4) + 6;
    [...YAO_RECORD].map((r, i) => [r, i]).reverse().forEach(([r, i]) => { panel(x - 6, y, w + 6, 58, 0.6); ctx.fillStyle = '#ffde78'; ctx.fillRect(x + 8, y + 23, 54, 12); text(YAO_NAMES[i], x + 78, y + 29, 21, GOLD, 'left'); text(r.label, x + 146, y + 29, 21, '#fff2c0', 'left'); text(fillText(r.how), x + 280, y + 29, 19, PAPER, 'left'); y += 64; });
    text('做到的當下會喊出招名。任一條爻全亮，立刻免費齊發一次，每關每條一次。只看你怎麼打，不看你帶什麼', x, y + 18, 18, '#c8b8e8', 'left'); } },
  { name: '敵人', draw(x, y, w) { const E = [
    ['chaser', '數量最多，直直走向你。碰到就會受傷，引成一團再清掉', null], ['charger', '停下來畫出紅色長條，接著沿著它衝刺。往旁邊閃出長條', 'lane'], ['archer', '保持距離，畫出細紅線後放箭。艮的岩脊能擋箭', 'line'], ['rank', `下卦是乾的世界才有：${tune.rankN} 名日鴉排成一列，同時畫線、同時放箭。站到線與線之間，或隊伍側面`, 'ranks'],
    ['elite', '每關約 100 秒出現一隻，連續衝刺兩次，拉不動也推不動。打倒必有寶箱與道具', 'lane'], ['boss', `撐過 ${tune.stageTime} 秒後登場，有三招：直線衝鋒、扇形箭雨、三圈地面震波。震波一出現就往外走，或在紅圈碰到你的瞬間閃過；閃過或被打中一圈，其餘就會消失`, 'fan']];
    for (const [k, body, mark] of E) { const N = k === 'rank' ? ['列隊齊射', '乾的特色敵人'] : KIND_NAMES[k]; panel(x - 6, y, w + 6, 78, 0.6); warnIcon(x + 50, y + 39, mark, k); text(N[0], x + 108, y + 26, 23, GOLD, 'left'); text(N[1], x + 108, y + 55, 16, '#c8c0d8', 'left'); para(body, x + 226, y + (body.length > 80 ? 16 : 26), w - 236, 18, PAPER, 1.32); y += 84; }
    para(`怪潮會越來越密：第一關 ${tune.phase2At} 秒後出現衝鋒怪，第二關幾乎一開場就有，怪也來得快 ${tune.stage2Rate} 倍。${tune.phase3At} 秒後兩側夾擊。敵人的生命會隨時間增加，第二關的衝鋒怪、射手與守衛特別耐打`, x, y + 12, w, 18, '#c8b8e8', 1.35); } },
  { name: '寶物', draw(x, y, w) { const gem = (c, f) => { ctx.fillStyle = c; f(); };
    const L = [[() => diamond(x + 34, y + 32, 16, '#fff0a8', '#e8c66a'), '經驗珠', `走近 ${tune.magnetRadius} 公尺內會自動飛來，累積滿就升級`],
      [() => { ctx.fillStyle = '#ff6a5a'; roundRect(x + 14, y + 23, 40, 18, 9); ctx.fill(); }, '回復丹', `一次補滿生命，受傷時會自動飛來。地上最多一顆，放 ${tune.pillLast} 秒就消失；生命低時掉得更快`],
      ...BOOST_ORDER.map(k => [() => drawBoostIcon(x + 34, y + 32, 15, k), BOOSTS[k].name, `${BOOSTS[k].word} +${Math.round(tune[BOOSTS[k].per] * 100)}%，整局有效，最多 ${tune.boostMax} 個`, BOOSTS[k].color]),
      [() => { ctx.fillStyle = '#b5622c'; roundRect(x + 12, y + 18, 44, 30, 5); ctx.fill(); ctx.fillStyle = '#ffd860'; ctx.fillRect(x + 30, y + 18, 8, 30); }, '寶箱', '打倒菁英必定留下，走過去才會打開。隨機替已有的卦技升 1、3 或 5 級；過關時沒撿的會自己飛來'],
      [() => { ctx.fillStyle = '#b070ff'; ctx.beginPath(); ctx.arc(x + 34, y + 29, 17, 0, TAU); ctx.fill(); diamond(x + 34, y + 29, 11, '#f0dcff'); }, '搶奪點', `每關約第 ${tune.prizeAt} 秒出現，只留 ${tune.prizeTime} 秒，旁邊會冒出一群敵人。踏上去得到大量經驗；沒搶到就消失，沒有懲罰`, '#e0b0ff'],
      [() => { ctx.strokeStyle = '#cbbca4'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x + 34, y + 32, 15, 0, TAU); ctx.stroke(); }, '護盾', '坤的強化「承載」會把多出來的治療變成護盾，受傷時先扣護盾']];
    for (const [icon, name, body, c] of L) { const y0 = y; panel(x - 6, y0, w + 6, 60, 0.6); icon(); text(name, x + 80, y0 + 30, 22, c || GOLD, 'left'); para(body, x + 200, y0 + (body.length > 42 ? 18 : 30), w - 214, 18, PAPER, 1.35); y = y0 + 65; }
    text('道具有保底：等太久沒掉，下一隻一定會掉。每局掉落都不同', x, y + 14, 18, '#c8b8e8', 'left'); } },
  { name: '世界', draw(x, y, w) { y = para('你是行旅者，看得見常人看不見的路。雲橋通往哪裡，要到一場戰鬥結束才落定：每局從乾為天開始，翻動哪一條爻，就走進哪一個世界。每個世界有自己的法則', x, y + 14, w - 24, 19, '#d8d0e8', 1.4) - 4;
    for (const b of Object.keys(WORLDS).sort((p, q) => p.indexOf('0') - q.indexOf('0'))) { const B = [...b].map(Number), D = WORLDS[b], f = B.indexOf(0), [n, ...r] = D.lawText.split('：'); panel(x - 6, y, w + 6, 66, 0.6); drawHexagram(x + 30, y + 33, 42, B, PAPER, -1, 0, f); text(hexName(B), x + 68, y + 23, 20, GOLD, 'left'); text(f < 0 ? '起點' : `翻${YAO_NAMES[f]}`, x + 68, y + 49, 16, '#c8c0d8', 'left'); text(`${D.name}・${n}`, x + 190, y + 23, 19, '#bfe8ff', 'left'); text(r.join('：') + (D.opening ? `　開場：${D.opening}` : ''), x + 190, y + 49, 16.5, PAPER, 'left'); y += 71; } } },
];
function warnIcon(cx, cy, kind, who) { // the warning each enemy draws; a dot of the enemy's colour is where it stands
  ctx.fillStyle = 'rgba(216,17,43,0.28)'; ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 3;
  if (kind === 'lane') { ctx.fillRect(cx - 14, cy - 13, 54, 26); ctx.strokeRect(cx - 14, cy - 13, 54, 26); } else if (kind === 'line') { ctx.fillRect(cx - 14, cy - 5, 54, 10); ctx.strokeRect(cx - 14, cy - 5, 54, 10); }
  else if (kind === 'ranks') for (const d of [-22, 0, 22]) { ctx.fillRect(cx - 14, cy + d - 4, 54, 8); ctx.strokeRect(cx - 14, cy + d - 4, 54, 8); ctx.save(); ctx.fillStyle = '#c23a34'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx - 20, cy + d, 8, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore(); }
  else if (kind === 'fan') { ctx.beginPath(); ctx.moveTo(cx - 18, cy); ctx.arc(cx - 18, cy, 58, -0.6, 0.6); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  if (who === 'rank') return;
  ctx.fillStyle = { chaser: '#e9e4da', charger: '#c08a3e', archer: '#c23a34', elite: '#e0a83a', boss: '#f0cf70' }[who]; ctx.beginPath(); ctx.arc(cx - 20, cy, who === 'elite' || who === 'boss' ? 17 : 12, 0, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
}
