// PROTOTYPE - NOT FOR PRODUCTION
// Question: 只靠走位、閃避和自動卦技，割草戰鬥好不好玩？過關時玩家看不看得懂「因為我這樣打，所以翻了這一爻、到了這個世界」？
// Date: 2026-12-22
// Game data: trigram skills, their upgrade branches, the 64-hexagram name table, worlds and the
// six exit stories out of 乾為天. Numbers live in config.js; this file holds words and structure.
'use strict';

// Trigram lines are listed bottom to top: 1 = yang (solid), 0 = yin (broken).
// hex: the trigram's colour (art bible, 八卦代表色), for its tile and its effects. color: the same hue,
// light enough for words and lines on a dark panel. Keep any two of either set well apart.
// {cd} in a text is the skill's cooldown at this moment, {key} that config.js value, {%key} the same as a percentage, {*key} grown by the
// skill's level: fillText() in hud.js.
const TRIGRAMS = {
  qian: { key: 'qian', ch: '乾', img: '天', bits: [1, 1, 1], color: '#fff2cc', hex: '#fff2cc', skill: '天行',
    what: '向最近的敵人射出劍氣，直線穿過最多 {qianPierce} 名敵人',
    when: '每 {cd} 秒一次；每第 {qianSureEvery} 次必定暴擊，前一次射完劍尖會亮起',
    limit: '{*detectRange} 公尺內沒有敵人時不射' },
  xun: { key: 'xun', ch: '巽', img: '風', bits: [0, 1, 1], color: '#27c9a5', hex: '#1fbf9c', skill: '御風',
    what: '{xunBlades} 枚風刃繞著你旋轉；風圈外有敵人時，甩出一枚飛刃，最多穿過 {xunFlyPierce} 名',
    when: '旋轉常駐，持續移動 {xunFastAfter} 秒後更快；飛刃每 {cd} 秒一枚',
    limit: '同一敵人每 {xunHitCd} 秒最多受擊一次；停步 {xunSlowAfter} 秒就復原' },
  kan: { key: 'kan', ch: '坎', img: '水', bits: [0, 1, 0], color: '#4c8dff', hex: '#1f5fd6', skill: '流轉',
    what: '從腳下推開一圈水波，命中的敵人移動與出招都慢 {%kanSlow}，持續 {kanSlowTime} 秒',
    when: '每 {cd} 秒一次，{kanRadius} 公尺內有敵人時施放',
    limit: '菁英只慢一半，守衛不受影響' },
  gen: { key: 'gen', ch: '艮', img: '山', bits: [0, 0, 1], color: '#9a9086', hex: '#7e7468', skill: '不動',
    what: '在最近的敵人腳下升起岩脊，擋住敵人的箭，也讓小怪繞路',
    when: '每 {cd} 秒一次，岩脊持續 {genTime} 秒',
    limit: '菁英與守衛能穿過；擋不住地面危險區' },
  kun: { key: 'kun', ch: '坤', img: '地', bits: [0, 0, 0], color: '#e09c22', hex: '#d6931f', skill: '厚載',
    what: '震動最近敵人腳下 {kunRadius} 公尺的地面；每命中 {kunHealHits} 次，回復最大生命的 {%kunHeal}',
    when: '每 {cd} 秒一次，範圍內有敵人時施放',
    limit: '每次施放最多計 {kunHealCap} 次命中' },
  zhen: { key: 'zhen', ch: '震', img: '雷', bits: [1, 0, 0], color: '#c45cff', hex: '#a02fdb', skill: '驚雷',
    what: '在蓄力的敵人腳下落雷，再跳向最多 {zhenJumps} 名鄰近的敵人',
    when: '每 {cd} 秒一次；沒有敵人蓄力時打最近的',
    limit: '雷圈先亮 {zhenWarn} 秒，跑得快的敵人可能躲開' },
  li: { key: 'li', ch: '離', img: '火', bits: [1, 0, 1], color: '#ff6238', hex: '#f0562b', skill: '燎原',
    what: '朝最近的敵人射出火球，撞到就爆炸，並讓敵人燃燒 {burnTime} 秒',
    when: '每 {cd} 秒一次，{*detectRange} 公尺內有敵人時施放',
    limit: '燃燒只會重新計時，不會疊加' },
  dui: { key: 'dui', ch: '兌', img: '澤', bits: [1, 1, 0], color: '#cfcbea', hex: '#c9c4e6', skill: '匯澤',
    what: '在敵人最密處展開水澤，瞬間把小怪吸到中間；澤內敵人受的直接傷害，有 {%duiShare} 會傳給另一名',
    when: '每 {cd} 秒一次，水澤持續 {duiTime} 秒',
    limit: '菁英、守衛與衝鋒中的敵人吸不動；澤內只有一名敵人時傳不出去' },
};
const TRIGRAM_ORDER = ['qian', 'xun', 'kan', 'gen', 'kun', 'zhen', 'li', 'dui'];

// Artifacts (GDD ch.05): one a run, no levels, no button. Do its action and every skill casts once.
// cast, fuse, fits and note: the choice screen, short. when, tip, limit and fits: the handbook, in full.
const ARTIFACTS = {
  mirror: { key: 'mirror', name: '古鏡', color: '#9fc4e8', deep: '#2f4f78',
    when: '成功閃過一次攻擊：衝鋒、箭、箭雨或震波', tip: '站在紅色預警裡時，閃到外面就算',
    limit: '空閃和穿過敵人身體都不算；齊發後等 {volleyWait} 秒',
    cast: '成功閃過攻擊，所有卦技立刻各放一次', fuse: '敵人結冰，打倒就碎裂，傷到旁邊的敵人', fits: '喜歡在紅色預警裡穿梭的玩家；整局不閃避就不會齊發',
    note: '從紅色預警裡閃到外面就算；空閃不算' },
  seal: { key: 'seal', name: '銅印', color: '#e0a868', deep: '#7a4a22',
    when: '在腳下的圈內守住 {sealStand} 秒', tip: '不用停步，在圈內繞著走就算',
    limit: '圈的半徑 {sealRadius} 公尺，離開就重新計時；齊發後等 {volleyWait} 秒',
    cast: '在腳下的圈內守住 {sealStand} 秒，所有卦技立刻各放一次', fuse: '放出巨石，輾過或砸中成群的敵人', fits: '想要穩定齊發的玩家；邊打邊在小範圍繞圈就好',
    note: '圈內可以走動；離開圈就重新計時' },
};
const ARTIFACT_ORDER = ['mirror', 'seal'];

// Drops that last the run (config.js boost...). Each kind has its own shape, never only a colour.
const BOOSTS = {
  speed: { name: '疾風羽', word: '走速', color: '#5fe0c0', per: 'boostSpeed' },
  magnet: { name: '聚靈石', word: '撿取', color: '#ff8fb0', per: 'boostMagnet' },
  haste: { name: '流光沙', word: '攻速', color: '#ffd860', per: 'boostHaste' },
};
const BOOST_ORDER = ['speed', 'magnet', 'haste'];

// Fusions (GDD ch.05): the artifact is the upper trigram, the skill the lower. All eight skills with the first two artifacts.
const ART_TRI = { mirror: 'kan', seal: 'gen' };
const FUSIONS = {
  mirror: { zhen: { what: '被落雷劈中的敵人結冰 {fuseFreeze} 秒；打倒的敵人碎裂，傷到旁邊的敵人', limit: '菁英只會變慢，守衛不受影響；碎冰不會再引發碎裂' },
    kun: { what: '地面震裂成冰，圈內敵人結冰 {fuseFreeze} 秒；打倒的敵人碎裂，傷到旁邊的敵人', limit: '菁英只會變慢，守衛不受影響；碎冰不會再引發碎裂' },
    xun: { what: '風刃碰到的敵人結冰 {fuseFreeze} 秒；打倒的敵人碎裂，傷到旁邊的敵人', limit: '菁英只會變慢，守衛不受影響；碎冰不會再引發碎裂' },
    kan: { what: '水波到底後倒捲回來，再打一次；敵人結冰 {fuseFreeze} 秒，打倒就碎裂，傷到旁邊的敵人', limit: '菁英只會變慢，守衛不受影響；碎冰不會再引發碎裂' },
    gen: { what: '岩脊立起時，震到的敵人結冰 {fuseFreeze} 秒；打倒的敵人碎裂，傷到旁邊的敵人', limit: '菁英只會變慢，守衛不受影響；碎冰不會再引發碎裂' },
    qian: { what: '劍氣不限穿透人數，命中的敵人結冰 {fuseFreeze} 秒；打倒的敵人碎裂，傷到旁邊的敵人', limit: '菁英只會變慢，守衛不受影響；碎冰不會再引發碎裂' },
    li: { what: '火球炸到的敵人結冰 {fuseFreeze} 秒；打倒的敵人碎裂，傷到旁邊的敵人', limit: '菁英只會變慢，守衛不受影響；碎冰不會再引發碎裂' },
    dui: { what: '水澤消失時，圈內敵人全部結冰 {fuseFreeze} 秒；結冰時被打倒就碎裂，傷到旁邊的敵人', limit: '菁英只會變慢，守衛不受影響；碎冰不會再引發碎裂' } },
  seal: { zhen: { what: '每道落雷都從地上劈出一顆巨大滾石，輾過一路上的敵人', limit: '一顆最多輾過 {fuseRockHits} 名；被滾石打倒的不會再變成滾石' },
    kun: { what: '地面每次震動，{fuseRing} 顆巨大滾石向四面滾出，輾過一路上的敵人', limit: '一顆最多輾過 {fuseRockHits} 名；被滾石打倒的不會再變成滾石' },
    xun: { what: '被風刃打倒的敵人化成巨大滾石滾出去，輾過一路上的敵人', limit: '一顆最多輾過 {fuseRockHits} 名；被滾石打倒的不會再變成滾石' },
    kan: { what: '水波湧出時，{fallN} 顆巨石接連從天而降，砸進怪最多的地方', limit: '每顆砸中 {fallR} 公尺內的所有敵人；附近沒有敵人就不落下' },
    gen: { what: '岩脊長度變成 {fuseLong} 倍，消失時整道崩成 {fuseRing} 顆巨大滾石，向兩側滾出', limit: '一顆最多輾過 {fuseRockHits} 名；被滾石打倒的不會再變成滾石' },
    qian: { what: '劍氣不限穿透人數；被打倒的敵人化成巨大滾石滾出去，輾過一路上的敵人', limit: '一顆最多輾過 {fuseRockHits} 名；被滾石打倒的不會再變成滾石' },
    li: { what: '被火球打倒的敵人化成巨大滾石，從爆炸中心向外滾，輾過一路上的敵人', limit: '一顆最多輾過 {fuseRockHits} 名；被滾石打倒的不會再變成滾石' },
    dui: { what: '水澤消失時炸開，傷害 {%fuseBurst}；八顆巨大滾石向四面滾出，輾過一路上的敵人', limit: '一顆最多輾過 {fuseRockHits} 名；被滾石打倒的不會再變成滾石' } },
};
const fusionOf = (art, key) => FUSIONS[art] && FUSIONS[art][key] ? { ...FUSIONS[art][key], art, key, bits: [...TRIGRAMS[key].bits, ...TRIGRAMS[ART_TRI[art]].bits] } : null;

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

// The six lines (GDD ch.07): six ways to kill. Each reads only what happened in the fight, never what is
// held. shout: called out the moment it is done; how and why tell the player before and after.
const partOf = (a, b) => b > 0 ? a / b : 0, pc = v => `${Math.round(v * 100)}%`;
const YAO_RECORD = [
  { label: '殺進出兵口', shout: '殺進出兵口！', how: '開場 30 秒，衝到亮起的出兵口殺敵', none: '開場 30 秒沒有殺進出兵口', target: 'yao1Target', value: r => partOf(r.gateKills, Math.max(10, r.openKills)), why: v => `開場 30 秒，你有 ${pc(v)} 的擊倒是殺進出兵口打下的` },
  { label: '一網打盡', shout: '一網打盡！', how: '引怪成群，讓 {massN} 隻以上同時倒下', none: '沒有一次打倒 {massN} 隻以上', target: 'yao2Target', value: r => partOf(r.massKills, Math.max(tune.yaoLeast, r.killAll)), why: v => `有 ${pc(v)} 的敵人是成群同時倒下的` },
  { label: '被圍反殺', shout: '重圍反殺！', how: '身邊有 {roundN} 隻以上時殺敵', none: '沒有在重圍中殺敵', target: 'yao3Target', value: r => partOf(r.roundKills, Math.max(tune.yaoLeast, r.killAll)), why: v => `有 ${pc(v)} 的敵人是在你被圍住時打倒的` },
  { label: '閃避反擊', shout: '閃避反擊！', how: '成功閃避後，{counterTime} 秒內殺敵', none: '沒有在成功閃避後反擊', target: 'yao4Target', value: r => partOf(r.counterKills, Math.max(tune.yaoLeast, r.killAll)), why: v => `有 ${pc(v)} 的敵人倒在你閃避後的反擊` },
  { label: '齊發清場', shout: '齊發清場！', how: '一次齊發打倒 {clearN} 隻以上', none: '沒有一次齊發打倒 {clearN} 隻以上', target: 'yao5Target', value: r => partOf(r.clears, Math.max(6, r.volleys)), why: v => `你的齊發有 ${pc(v)} 清出了一片空地` },
  { label: '貼身猛攻', shout: '貼身猛攻！', how: '守衛登場後，貼近他打', none: '沒有貼近守衛打', target: 'yao6Target', value: r => partOf(r.bossClose, Math.max(8, r.bossFight)), why: v => `守衛戰有 ${pc(v)} 的時間，你都貼著他猛攻` },
];

// Exit stories out of 乾為天, by the line that flipped (GDD ch.07).
const EXIT_STORIES = [
  '你在開場就殺進出兵口，追兵還沒列陣就潰散。一名逆風而來的使者穿過空門。',
  '你把怪群引成一團，一口氣打散。火光沖天，失散的守卒循著光，在橋頭重新合隊。',
  '你被層層圍住，反把敵群殺穿。雲橋承受不住，裂開後露出深澤上的棧道。',
  '你一次次閃開重擊，回身就殺。巡天者撞斷橋索，守橋人收起風帆，等下一陣風。',
  '你的卦技接連齊發，把橋面清得一乾二淨。光芒照出了藏在雲中的庫房。',
  '你貼著守衛猛攻，他來不及退回水閘。蓄水從高處湧出。',
];
const LATER_STORY = '影子再轉了一格。前方的世界還在雲裡，這次的路就走到這裡。';

// Enemy kinds for names in HUD, record and the figures scene.
const KIND_NAMES = {
  player: ['行者', '你'], chaser: ['雲傀', '近身追兵'], charger: ['金犀', '衝鋒敵人'],
  archer: ['日鴉', '遠程射手'], elite: ['犀王', '菁英'], boss: ['巡天者', '守衛'],
};
