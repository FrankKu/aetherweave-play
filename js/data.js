// PROTOTYPE - NOT FOR PRODUCTION
// Question: 只靠走位、閃避和自動卦技，割草戰鬥好不好玩？過關時玩家看不看得懂「因為我這樣打，所以翻了這一爻、到了這個世界」？
// Date: 2026-12-22
// Game data: trigram skills, their upgrade branches, the 64-hexagram name table, worlds and the
// six exit stories out of 乾為天. Numbers live in config.js; this file holds words and structure.
'use strict';

// Trigram lines are listed bottom to top: 1 = yang (solid), 0 = yin (broken).
// hex: the trigram's colour (art bible, 八卦代表色), for its tile and its effects. color: the same hue,
// light enough for words and lines on a dark panel. Keep any two of either set well apart.
// {key} in a text is that config.js value, {%key} the same as a percentage, {*key} grown by the
// skill's level: fillText() in hud.js.
const TRIGRAMS = {
  qian: { key: 'qian', ch: '乾', img: '天', bits: [1, 1, 1], color: '#fff2cc', hex: '#fff2cc', skill: '天行',
    what: '向最近的敵人射出劍氣，直線穿過最多 {qianPierce} 名敵人',
    when: '每 {qianCd} 秒一次；每第 {qianSureEvery} 次必定暴擊，前一次射完劍尖會亮起',
    limit: '{qianRange} 公尺內沒有敵人時不射' },
  xun: { key: 'xun', ch: '巽', img: '風', bits: [0, 1, 1], color: '#27c9a5', hex: '#1fbf9c', skill: '御風',
    what: '{xunBlades} 枚風刃繞著你旋轉，切過的敵人受傷',
    when: '常駐；持續移動 {xunFastAfter} 秒後轉得更快',
    limit: '同一敵人每 {xunHitCd} 秒最多受擊一次；停步 {xunSlowAfter} 秒就復原' },
  kan: { key: 'kan', ch: '坎', img: '水', bits: [0, 1, 0], color: '#4c8dff', hex: '#1f5fd6', skill: '流轉',
    what: '從腳下推開一圈水波，命中的敵人移動與出招都慢 {%kanSlow}，持續 {kanSlowTime} 秒',
    when: '每 {kanCd} 秒一次，{kanRadius} 公尺內有敵人時施放',
    limit: '菁英只慢一半，守衛不受影響' },
  gen: { key: 'gen', ch: '艮', img: '山', bits: [0, 0, 1], color: '#9a9086', hex: '#7e7468', skill: '不動',
    what: '在最近的敵人腳下升起岩脊，擋住敵人的箭，也讓小怪繞路',
    when: '每 {genCd} 秒一次，岩脊持續 {genTime} 秒',
    limit: '菁英與守衛能穿過；擋不住地面危險區' },
  kun: { key: 'kun', ch: '坤', img: '地', bits: [0, 0, 0], color: '#e09c22', hex: '#d6931f', skill: '厚載',
    what: '震動身邊 {kunRadius} 公尺的地面；每命中 {kunHealHits} 次，回復最大生命的 {%kunHeal}',
    when: '每 {kunCd} 秒一次，範圍內有敵人時施放',
    limit: '每次施放最多計 {kunHealCap} 次命中' },
  zhen: { key: 'zhen', ch: '震', img: '雷', bits: [1, 0, 0], color: '#c45cff', hex: '#a02fdb', skill: '驚雷',
    what: '在蓄力的敵人腳下落雷，再跳向最多 {zhenJumps} 名鄰近的敵人',
    when: '每 {zhenCd} 秒一次；沒有敵人蓄力時打最近的',
    limit: '雷圈先亮 {zhenWarn} 秒，跑得快的敵人可能躲開' },
  li: { key: 'li', ch: '離', img: '火', bits: [1, 0, 1], color: '#ff6238', hex: '#f0562b', skill: '燎原',
    what: '朝最近的敵人射出火球，撞到就爆炸，並讓敵人燃燒 {burnTime} 秒',
    when: '每 {liCd} 秒一次，{liRange} 公尺內有敵人時施放',
    limit: '燃燒只會重新計時，不會疊加' },
  dui: { key: 'dui', ch: '兌', img: '澤', bits: [1, 1, 0], color: '#cfcbea', hex: '#c9c4e6', skill: '匯澤',
    what: '在敵人最密處展開水澤，瞬間把小怪吸到中間；澤內敵人受的直接傷害，有 {%duiShare} 會傳給另一名',
    when: '每 {duiCd} 秒一次，水澤持續 {duiTime} 秒',
    limit: '菁英、守衛與衝鋒中的敵人吸不動；澤內只有一名敵人時傳不出去' },
};
const TRIGRAM_ORDER = ['qian', 'xun', 'kan', 'gen', 'kun', 'zhen', 'li', 'dui'];

// Artifacts (GDD ch.05): one a run, no levels, no button. Do its action and every skill casts once.
const ARTIFACTS = {
  mirror: { key: 'mirror', name: '古鏡', color: '#9fc4e8', deep: '#2f4f78',
    when: '成功閃過一次攻擊：衝鋒、箭、扇形箭雨或震波', tip: '看準預警，在攻擊碰到你的瞬間閃避',
    limit: '空閃和穿過敵人身體都不算；齊發後等 {volleyWait} 秒' },
  seal: { key: 'seal', name: '銅印', color: '#e0a868', deep: '#7a4a22',
    when: '在腳下的圈內守住 {sealStand} 秒', tip: '不用停步，在圈內繞著走就算',
    limit: '圈的半徑 {sealRadius} 公尺，離開就重新計時；齊發後等 {volleyWait} 秒' },
};
const ARTIFACT_ORDER = ['mirror', 'seal'];

// Three of the GDD's six branches per trigram, one taken at levels 3, 5 and 7. Each card: what
// happens, what triggers it, its limit; name last. others: offered only beside another trigram.
const BRANCHES = {
  qian: [
    { id: 'qian_pierce', name: '貫日', what: '劍氣最多穿過的敵人，由 {qianPierce} 名增加到 {qianPierceUp} 名', when: '天行每次施放', limit: '側劍也適用' },
    { id: 'qian_crit', name: '剛健', what: '所有卦技的直接命中，暴擊率增加 {%qianCritUp}', when: '常駐', limit: '持續傷害與追加傷害不會暴擊' },
    { id: 'qian_side', name: '分光', what: '多射 {qianSideN} 道扇開的側劍，每道傷害 {%qianSideCoef}', when: '天行每次施放', limit: '側劍傷害不隨等級提高' },
  ],
  xun: [
    { id: 'xun_more', name: '旋陣', what: '多 {xunMoreN} 枚風刃，旋轉半徑擴大 {%xunMoreRadius}', when: '常駐', limit: '所有風刃共用受擊間隔' },
    { id: 'xun_gust', name: '留風', what: '在原地留下旋風 {xunGustTime} 秒，每秒造成 {%xunGustCoef} 傷害', when: '每次閃避時', limit: '旋風不會移動，也不會暴擊' },
    { id: 'xun_dodge', name: '無形', what: '閃避上限增加 {xunDodgeUp} 格', when: '常駐', limit: '一次只恢復一格' },
  ],
  kan: [
    { id: 'kan_big', name: '漫潮', what: '水波半徑由 {*kanRadius} 公尺擴大到 {*kanBigRadius} 公尺', when: '流轉每次施放', limit: '傷害不變' },
    { id: 'kan_deep', name: '深淵', what: '移動緩速由 {%kanSlow} 提高到 {%kanDeepSlow}', when: '水波命中時', limit: '出招速度仍只慢 {%kanSlowAtk}' },
    { id: 'kan_echo', name: '疊浪', what: '再推出一圈水波，傷害為 {%kanEchoMult}', when: '流轉施放 {kanEchoDelay} 秒後', limit: '第二圈不會暴擊，也不會引發其他效果' },
  ],
  gen: [
    { id: 'gen_long', name: '山壁', what: '岩脊加長 {%genLenUp}', when: '不動每次施放', limit: '靠近場邊時會縮短，不會封住路' },
    { id: 'gen_return', name: '震返', what: '向放箭的敵人射回碎石，傷害 {%genReturnCoef}', when: '岩脊第一次擋下箭時', limit: '每道岩脊只有一次' },
    { id: 'gen_burst', name: '崩山', what: '岩脊在原地爆開，傷害 {%genBurstCoef}', when: '岩脊消失時', limit: '只傷到岩脊旁 {genBurstR} 公尺內的敵人' },
  ],
  kun: [
    { id: 'kun_hp', name: '厚土', what: '最大生命增加 {%kunHpUp}，現有生命按比例調整', when: '立即生效', limit: '只生效一次' },
    { id: 'kun_heal', name: '滋養', what: '每次地脈回復提高到最大生命的 {%kunHealUp}', when: '厚載累計命中 {kunHealHits} 次時', limit: '每次施放仍最多計 {kunHealCap} 次命中' },
    { id: 'kun_shield', name: '承載', what: '多出來的治療變成護盾', when: '生命已滿又得到治療時', limit: '護盾最多為最大生命的 {%kunShieldCap}' },
  ],
  zhen: [
    { id: 'zhen_more', name: '連雷', what: '落雷最多再多跳 {zhenJumpsUp} 名敵人', when: '驚雷命中時', limit: '不會跳回已命中的敵人' },
    { id: 'zhen_crit', name: '雷鳴', what: '追加一道落雷，傷害 {%zhenCritCoef}', when: '任何卦技的直接攻擊暴擊時', limit: '每 {zhenCritEvery} 秒最多一次；追加的雷不會暴擊' },
    { id: 'zhen_dodge', name: '驚動', what: '對最近的敵人追加一道落雷，傷害 {%zhenDodgeCoef}', when: '成功閃過攻擊時', limit: '每次閃避最多一道；空閃和穿過敵人身體都不算' },
  ],
  li: [
    { id: 'li_big', name: '普照', what: '火球爆炸半徑由 {*liRadius} 公尺擴大到 {*liRadiusUp} 公尺', when: '燎原每次爆炸', limit: '傷害不變' },
    { id: 'li_ignite', name: '附火', what: '其他卦技也能讓敵人燃燒', when: '其他卦技直接命中，或追加落雷擊中時', limit: '持續傷害、分傷與碎石不能點火', others: true },
    { id: 'li_hot', name: '烈焰', what: '燃燒每秒傷害由 {%burnCoef} 提高到 {%burnCoefUp}', when: '敵人燃燒時', limit: '燃燒仍不會疊加' },
  ],
  dui: [
    { id: 'dui_big', name: '匯流', what: '水澤半徑由 {*duiRadius} 公尺擴大到 {*duiRadiusUp} 公尺', when: '匯澤每次施放', limit: '持續時間不變' },
    { id: 'dui_share', name: '共鳴', what: '傳給另一名敵人的傷害，由 {%duiShare} 提高到 {%duiShareUp}', when: '澤內敵人受到直接傷害時', limit: '每次只傳一名，傳出去的傷害不會再傳' },
    { id: 'dui_long', name: '留澤', what: '水澤延長 {duiTimeUp} 秒，多傷害一次', when: '匯澤每次施放', limit: '吸怪的力道不變' },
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
    fmt: v => Math.round(v * 100), why: v => `你造成的傷害有 ${v}% 是燃燒、水澤與旋風慢慢磨出來的` },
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
  '你讓火與澤慢慢磨掉敵人，雲層也學著慢慢堆積。走出日影時，天上壓著一片厚雲，悶著，不肯下雨。',
  '九霄的敵人還沒喘口氣就倒下了。日晷的影子被你的速度推過了頭，指向一座堆滿金光的庭院，那裡寶物多，來搶的人更多。',
  '你帶著一身傷撐到最後，雲橋外緣在腳下一塊塊剝落。最高那一階裂開了，下一個世界的邊緣正在崩塌，只能往中間走。',
];
const LATER_STORY = '影子再轉了一格。前方的世界還在雲裡，這次的路就走到這裡。';

// Enemy kinds for names in HUD, record and the figures scene.
const KIND_NAMES = {
  player: ['行者', '你'], chaser: ['雲傀', '近身追兵'], charger: ['金犀', '衝鋒敵人'],
  archer: ['日鴉', '遠程射手'], elite: ['犀王', '菁英'], boss: ['巡天者', '守衛'],
};
