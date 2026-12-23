// PROTOTYPE - NOT FOR PRODUCTION
// Question: 只靠走位、閃避和自動卦技，割草戰鬥好不好玩？過關時玩家看不看得懂「因為我這樣打，所以翻了這一爻、到了這個世界」？
// Date: 2026-12-22
// Game data: trigram skills, their upgrade branches, the 64-hexagram name table, worlds and the
// six exit stories out of 乾為天. Numbers live in config.js; this file holds words and structure.
'use strict';

// Trigram lines are listed bottom to top: 1 = yang (solid), 0 = yin (broken).
const TRIGRAMS = {
  qian: { key: 'qian', ch: '乾', img: '天', bits: [1, 1, 1], color: '#f4e7b0', deep: '#b8902a', skill: '天劍',
    what: '向最近的敵人射出光劍，可穿透，容易暴擊',
    when: '每隔一段時間自動施放',
    limit: '射程內沒有敵人時不射',
    link: '連動：對暈眩的敵人必定暴擊（暈眩來自艮、震、兌）', takes: 'stun' },
  xun: { key: 'xun', ch: '巽', img: '風', bits: [0, 1, 1], color: '#6fd6a8', deep: '#1f8a62', skill: '風刃',
    what: '風刃繞著你旋轉，切過的敵人受傷並被推開',
    when: '常駐，不需冷卻',
    limit: '同一敵人短時間內只會被同一把刃切中一次',
    link: '連動：切中灼燒的敵人傷害 ×1.5（灼燒來自離）', takes: 'burn' },
  kan: { key: 'kan', ch: '坎', img: '水', bits: [0, 1, 0], color: '#6f86e8', deep: '#2b3c9e', skill: '潮汐',
    what: '以你為中心湧出一圈水環，命中的敵人減速並濕身',
    when: '每隔一段時間自動施放',
    limit: '水環外的敵人不受影響',
    link: '連動：對灼燒的敵人傷害 ×1.5 並熄滅火（灼燒來自離）', takes: 'burn' },
  gen: { key: 'gen', ch: '艮', img: '山', bits: [0, 0, 1], color: '#b9a48a', deep: '#6d5a44', skill: '山岩',
    what: '在附近敵人最密處升起岩刺，並定時給你一層石盾',
    when: '岩刺定時施放；石盾每幾秒補一層',
    limit: '石盾有上限；8 公尺內沒有敵人時不放岩刺',
    link: '連動：岩刺讓減速中的敵人暈眩時間 ×2（減速來自坎、坤）', takes: 'slow' },
  kun: { key: 'kun', ch: '坤', img: '地', bits: [0, 0, 0], color: '#e0c060', deep: '#9a7a1e', skill: '地陣',
    what: '在你腳下鋪開地陣，陣內敵人持續受傷並減速',
    when: '每隔一段時間在你當下的位置鋪開',
    limit: '地陣不會跟著你走',
    link: '連動：對濕身的敵人傷害 ×1.5（濕身來自坎）', takes: 'wet' },
  zhen: { key: 'zhen', ch: '震', img: '雷', bits: [1, 0, 0], color: '#b07cf0', deep: '#6a33b8', skill: '落雷',
    what: '雷落在你附近的敵人身上；閃避穿過的敵人也會被雷擊中',
    when: '定時落雷；每次閃避成功再落一道',
    limit: '只打 10 公尺內的敵人',
    link: '連動：對濕身的敵人傷害 ×1.5（濕身來自坎）', takes: 'wet' },
  li: { key: 'li', ch: '離', img: '火', bits: [1, 0, 1], color: '#ff7a52', deep: '#c0331c', skill: '火球',
    what: '朝最近的敵人拋出火球，落地爆開並讓敵人灼燒',
    when: '每隔一段時間自動施放',
    limit: '火球飛行要一點時間，快的敵人可能躲開',
    link: '連動：對暈眩的敵人傷害 ×1.5（暈眩來自艮、震、兌）', takes: 'stun' },
  dui: { key: 'dui', ch: '兌', img: '澤', bits: [1, 1, 0], color: '#c9b6ee', deep: '#7a5fb0', skill: '澤音',
    what: '朝你面向的方向推出一道新月音波，打退並短暫震住敵人',
    when: '每隔一段時間自動施放，方向跟著你移動的方向',
    limit: '只打前方扇形內的敵人',
    link: '連動：對灼燒的敵人傷害 ×1.5（灼燒來自離）', takes: 'burn' },
};
const TRIGRAM_ORDER = ['qian', 'xun', 'kan', 'gen', 'kun', 'zhen', 'li', 'dui'];

// Three branches per trigram. Each card: what happens, what triggers it, its limit; name last.
const BRANCHES = {
  qian: [
    { id: 'qian_more', name: '劍雨', what: '每次多射兩把劍，排成扇形', when: '天劍每次施放', limit: '多出的劍傷害相同，不額外暴擊' },
    { id: 'qian_pierce', name: '貫日', what: '暴擊的劍變大，再多穿透 3 名敵人', when: '天劍暴擊時', limit: '只有暴擊的那一把' },
    { id: 'qian_move', name: '剛健', what: '所有卦技暴擊率 +25%', when: '連續移動 2 秒以上時', limit: '停下就失效' },
  ],
  xun: [
    { id: 'xun_more', name: '增刃', what: '多兩把風刃', when: '常駐', limit: '刃越多，每把轉得一樣快' },
    { id: 'xun_gust', name: '疾風', what: '風刃半徑 ×1.6、轉速 ×1.8', when: '閃避後 2.5 秒內', limit: '再次閃避只會重新計時，不會疊加' },
    { id: 'xun_fire', name: '風助火', what: '把灼燒傳給 2.5 公尺內另一名敵人', when: '風刃切中灼燒的敵人時', limit: '傳出去的火不會再傳' },
  ],
  kan: [
    { id: 'kan_big', name: '大潮', what: '水環半徑 +45%', when: '潮汐每次施放', limit: '水環擴散的時間不變' },
    { id: 'kan_pull', name: '回流', what: '把命中的敵人往你這邊拉 1.2 公尺', when: '潮汐命中時', limit: '守衛不會被拉動' },
    { id: 'kan_dodge', name: '水鏡', what: '立即湧出一次潮汐', when: '閃避時', limit: '每 1.5 秒最多一次' },
  ],
  gen: [
    { id: 'gen_more', name: '重巒', what: '多升一根岩刺，範圍 +40%', when: '山岩每次施放', limit: '第二根落在第二密的敵群' },
    { id: 'gen_armor', name: '石甲', what: '石盾上限 +18，每層多 4 點', when: '石盾補層時', limit: '石盾不會超過上限' },
    { id: 'gen_burst', name: '崩石', what: '石盾碎時，身邊炸開碎石（3 公尺）', when: '石盾被打破時', limit: '每 4 秒最多一次' },
  ],
  kun: [
    { id: 'kun_big', name: '厚土', what: '地陣半徑 +40%，持續 +2 秒', when: '地陣每次鋪開', limit: '同時最多兩個地陣' },
    { id: 'kun_gems', name: '載物', what: '吸取經驗的距離 +60%，陣內經驗珠直接飛向你', when: '常駐', limit: '不影響回復丹' },
    { id: 'kun_bind', name: '地縛', what: '陣內敵人減速 60%，受到所有傷害 +20%', when: '敵人站在地陣內時', limit: '守衛減速減半' },
  ],
  zhen: [
    { id: 'zhen_more', name: '雷群', what: '每次多落兩道雷', when: '落雷每次施放', limit: '目標不足時不重複打同一名' },
    { id: 'zhen_wet', name: '雷澤', what: '對濕身的敵人改為傷害 ×2，並暈眩 0.6 秒', when: '雷擊中濕身的敵人時', limit: '取代一般的濕身連動，不疊加' },
    { id: 'zhen_dodge', name: '驚雷', what: '閃避落雷改為 2.5 公尺範圍、傷害 ×2.5', when: '閃避成功時', limit: '每次閃避最多三道' },
  ],
  li: [
    { id: 'li_big', name: '烈焰', what: '爆炸範圍 +50%，多拋一顆火球', when: '火球每次施放', limit: '第二顆飛向第二近的敵人' },
    { id: 'li_ignite', name: '附火', what: '其他卦技命中時 30% 機率讓敵人灼燒', when: '任何非離的卦技命中時', limit: '追加的爆炸與分攤傷害不會附火' },
    { id: 'li_seed', name: '火種', what: '灼燒中的敵人死亡時炸開（1.6 公尺）', when: '灼燒的敵人被擊倒時', limit: '火種爆炸擊倒的敵人不會再炸' },
  ],
  dui: [
    { id: 'dui_echo', name: '回音', what: '同時向身後推出第二道音波', when: '澤音每次施放', limit: '第二道傷害相同' },
    { id: 'dui_share', name: '共鳴', what: '命中的敵人帶印記 3 秒；印記敵人受傷時，25% 分給 3 公尺內其他印記敵人', when: '印記敵人受到卦技傷害時', limit: '分出去的傷害不會再分' },
    { id: 'dui_joy', name: '悅', what: '澤音每擊倒一名敵人，回復 1 點生命', when: '澤音擊倒敵人時', limit: '每秒最多回復 3 點' },
  ],
};

// Trigram by bits, bottom to top.
const TRI_BY_BITS = {};
for (const k of TRIGRAM_ORDER) TRI_BY_BITS[TRIGRAMS[k].bits.join('')] = k;

// 64 names by [upper][lower].
const HEX_NAMES = {
  qian: { qian: '乾為天', dui: '天澤履', li: '天火同人', zhen: '天雷無妄', xun: '天風姤', kan: '天水訟', gen: '天山遯', kun: '天地否' },
  dui: { qian: '澤天夬', dui: '兌為澤', li: '澤火革', zhen: '澤雷隨', xun: '澤風大過', kan: '澤水困', gen: '澤山咸', kun: '澤地萃' },
  li: { qian: '火天大有', dui: '火澤睽', li: '離為火', zhen: '火雷噬嗑', xun: '火風鼎', kan: '火水未濟', gen: '火山旅', kun: '火地晉' },
  zhen: { qian: '雷天大壯', dui: '雷澤歸妹', li: '雷火豐', zhen: '震為雷', xun: '雷風恆', kan: '雷水解', gen: '雷山小過', kun: '雷地豫' },
  xun: { qian: '風天小畜', dui: '風澤中孚', li: '風火家人', zhen: '風雷益', xun: '巽為風', kan: '風水渙', gen: '風山漸', kun: '風地觀' },
  kan: { qian: '水天需', dui: '水澤節', li: '水火既濟', zhen: '水雷屯', xun: '水風井', kan: '坎為水', gen: '水山蹇', kun: '水地比' },
  gen: { qian: '山天大畜', dui: '山澤損', li: '山火賁', zhen: '山雷頤', xun: '山風蠱', kan: '山水蒙', gen: '艮為山', kun: '山地剝' },
  kun: { qian: '地天泰', dui: '地澤臨', li: '地火明夷', zhen: '地雷復', xun: '地風升', kan: '地水師', gen: '地山謙', kun: '坤為地' },
};
function hexName(bits) { // bits: 6 lines, bottom first
  const lower = TRI_BY_BITS[bits.slice(0, 3).join('')], upper = TRI_BY_BITS[bits.slice(3, 6).join('')];
  return HEX_NAMES[upper][lower];
}
const YAO_NAMES = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];

// Worlds. 乾為天 is the mother scene; the six exits out of it share the scene with their own
// name, law, palette and opening. law: the key the simulation reads.
const WORLDS = {
  '111111': { name: '九霄天域', law: 'qian', lawText: '天行健：連續移動 3 秒後，移速 +15%、閃避恢復加快',
    act: '移動清怪，按空白鍵閃避', touchAct: '左側拖曳移動，右下按鈕閃避',
    sky: ['#2a3f7a', '#f3d79a'], ground: '#b5d6fb', side: '#8aa3b8', trim: '#d9b45a', cloud: '#f6f1e6', light: '#fff4dc', fog: '#d8d4e8' },
  '011111': { name: '風起之野', law: 'wind', lawText: '風遇：每 8 秒颳 3 秒強風，地面箭頭指出風向，人和怪都被吹動',
    act: '迎風走位，別被吹進怪群', touchAct: '迎風走位，別被吹進怪群',
    sky: ['#1f5a5a', '#c8f0d8'], ground: '#e2efe2', trim: '#5fbf90', cloud: '#e6f6ee', light: '#efffef', fog: '#cfe6dc', opening: '追兵順風而來，移速 +15%' },
  '101111': { name: '同火營地', law: 'crowd', lawText: '同群：三隻以上擠在一起的敵人移速 +20%，但受到傷害 +25%',
    act: '把怪聚成一團再打', touchAct: '把怪聚成一團再打',
    sky: ['#5a2a1a', '#ffc890'], ground: '#f2e3d2', trim: '#e0784a', cloud: '#fbe9dc', light: '#ffe8d0', fog: '#ecd2c4', opening: '敵人五隻一群出現' },
  '110111': { name: '虎尾澤徑', law: 'marsh', lawText: '履險：雲隙化為澤面，減速加重；衝鋒距離 +30%',
    act: '走雲橋，在橋上閃過衝鋒', touchAct: '走雲橋，在橋上閃過衝鋒',
    sky: ['#203a48', '#bfe0e6'], ground: '#e4ece8', trim: '#7fb8b8', cloud: '#a9cbc8', light: '#eefaf8', fog: '#c4dad8', opening: '衝鋒的金犀從 15 秒起就出現' },
  '111011': { name: '密雲原', law: 'cloud', lawText: '密雲：卦技冷卻 +15%、傷害 +25%；雲影下的敵人減速 30%',
    act: '把怪引進雲影裡打', touchAct: '把怪引進雲影裡打',
    sky: ['#3a4048', '#cfd6d0'], ground: '#e6e8e2', trim: '#9fb0a0', cloud: '#dfe4de', light: '#f2f4f0', fog: '#cdd2cc', opening: '三片雲影在場上緩緩飄移' },
  '111101': { name: '大有金庭', law: 'plenty', lawText: '大有：經驗珠價值 ×1.5，敵人數量 +30%',
    act: '邊撿邊打，別貪太深', touchAct: '邊撿邊打，別貪太深',
    sky: ['#5a4010', '#ffe8a0'], ground: '#f4ead0', trim: '#f0c040', cloud: '#fff3d0', light: '#fff2c8', fog: '#eee0b8', opening: '開場地上就散著一圈經驗珠' },
  '111110': { name: '斷崖天沿', law: 'crumble', lawText: '崩緣：外圈雲橋隨時間崩落，可走範圍由 33 公尺縮到 18 公尺',
    act: '往中間退，崩落前紅框會倒數', touchAct: '往中間退，崩落前紅框會倒數',
    sky: ['#30284a', '#e8d8f0'], ground: '#eee8f0', trim: '#b89ad8', cloud: '#ece4f2', light: '#f8f0ff', fog: '#ddd2e8', opening: '外緣邊上的紅框開始倒數' },
};
function worldFor(bits) {
  return WORLDS[bits.join('')] || { name: '未開之境', law: 'none', lawText: '此世界的法則尚未開放', act: '移動清怪', touchAct: '移動清怪',
    sky: ['#2a2a3a', '#d0d0e0'], ground: '#e8e8ee', trim: '#b0b0c8', cloud: '#eeeef4', light: '#f4f4ff', fog: '#d4d4e0' };
}

// The battle record lines (變爻). Each reads only what happened in the fight, never what is held.
// value(rec) -> number; the score is value / target, and the top score's line flips.
const YAO_RECORD = [
  { line: 0, label: '近身擊殺', unit: '名', target: 'yao1Target', value: r => r.closeKills,
    why: v => `你有 ${v} 名敵人是在身邊 2.6 公尺內擊倒的` },
  { line: 1, label: '群殺', unit: '名', target: 'yao2Target', value: r => r.burstKills,
    why: v => `你有 ${v} 名敵人是成群一起倒下的（0.6 秒內 4 名以上）` },
  { line: 2, label: '閃過衝鋒', unit: '次', target: 'yao3Target', value: r => r.dodgedCharges,
    why: v => `你閃過了 ${v} 次衝鋒` },
  { line: 3, label: '持續傷害', unit: '%', target: 'yao4Target', value: r => r.dmgTotal > 0 ? r.dmgDot / r.dmgTotal : 0,
    fmt: v => Math.round(v * 100), why: v => `你造成的傷害有 ${v}% 是灼燒與地陣慢慢磨出來的` },
  { line: 4, label: '擊殺速度', unit: '名/分', target: 'yao5Target', value: r => r.time > 0 ? r.kills / (r.time / 60) : 0,
    fmt: v => Math.round(v), why: v => `你每分鐘擊倒 ${v} 名敵人` },
  { line: 5, label: '涉險', unit: '點', target: 'yao6Target', value: r => r.dmgTaken,
    fmt: v => Math.round(v), why: v => `你承受了 ${v} 點傷害仍撐到最後` },
];

// Exit stories out of 乾為天, by the line that flipped. Original text; no classical line texts.
const EXIT_STORIES = [
  '你在雲橋上與追兵貼身纏鬥，袖口沾滿它們散出的冷霧。日晷最低的一道刻痕被風吹開，一陣陌生的風把你帶下雲階，那裡的草原只聽風的。',
  '怪潮一批批在你身邊化成光塵，光塵聚成一團不肯散的火。火光照出一條小路，盡頭是一片營火，許多影子圍著它，等你加入，也等你犯錯。',
  '金犀一次次從你身側擦過，雲橋上留下兩道焦黑蹄痕。蹄痕積了水，化成一條窄窄的澤徑：走錯一步，就會踩上沉睡巨獸的尾巴。',
  '你讓火與地慢慢磨掉敵人，雲層也學著慢慢堆積。走出日影時，天上壓著一片厚雲，悶著，不肯下雨。',
  '九霄的敵人還沒喘口氣就倒下了。日晷的影子被你的速度推過了頭，指向一座堆滿金光的庭院，那裡寶物多，來搶的人更多。',
  '你帶著一身傷撐到最後，雲橋外緣在腳下一塊塊剝落。最高那一階裂開了，下一個世界的邊緣正在崩塌，只能往中間走。',
];
const LATER_STORY = '影子再轉了一格。前方的世界還在雲裡，這次的路就走到這裡。';

// Enemy kinds for names in HUD, record and the figures scene.
const KIND_NAMES = {
  player: ['行者', '你'], chaser: ['雲傀', '近身追兵'], charger: ['金犀', '衝鋒敵人'],
  archer: ['日鴉', '遠程射手'], elite: ['犀王', '精英'], boss: ['巡天者', '守衛'],
};
