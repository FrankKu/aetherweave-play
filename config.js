// PROTOTYPE - NOT FOR PRODUCTION
// Question: 只靠走位、閃避和自動卦技，割草戰鬥好不好玩？過關時玩家看不看得懂「因為我這樣打，所以翻了這一爻、到了這個世界」？
// Date: 2026-12-22
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
// Units: m = metres, s = seconds, dmg = hit points. A ...Coef value is a share of baseDmg (B).
// Skill, branch and shared combat values are the first-test numbers of GDD ch.04 and ch.05
// (design/reference/aetherweave-gdd.md). (provisional) marks a number the GDD does not give.
(function () {
  const R = (value, min, max, step) => ({ value, min, max, step });
  window.CONFIG = {
    seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
    volume: R(0.5, 0, 1, 0.05),

    // ---- Player: movement and dodge (dash 4.5 m, 0.3 s invulnerable since the playtest of 12-28, 2.5 s per charge)
    moveSpeed: R(5.2, 2, 10, 0.1),          // m/s
    playerHp: R(100, 20, 400, 5),
    hurtInvuln: R(0.5, 0, 2, 0.05),         // s of grace after a hit
    dodgeDist: R(4.5, 1, 8, 0.1),            // m
    dodgeTime: R(0.2, 0.05, 0.5, 0.01),    // s the dash takes
    dodgeInvuln: R(0.3, 0, 0.6, 0.01),      // s invulnerable from the dash start
    dodgeCharges: R(1, 1, 4, 1),            // GDD ch.02: one; 巽's 無形 adds xunDodgeUp
    dodgeRecharge: R(2.5, 0.5, 6, 0.1),     // s per charge
    traveler: R(1, 1, 2, 1),                // view only. 1: the man, 2: the woman; ?traveler=m or f in the address overrides it
    travelerModel: R(1, 0, 1, 1),           // view only. 1: the woman as the modeled figure; 0: the older figure of parts
    travelerCastEvery: R(0.8, 0, 3, 0.1),   // s between two casting gestures
    travelerRunSpeed: R(5.2, 2, 10, 0.1),   // m/s at which her run was made; she steps faster or slower with the real speed
    // ---- The traveler's ribbon (view only). Style 1: as the concept; 2: wider and more vivid; 3: short ink tail
    ribbonStyle: R(1, 1, 3, 1),             // ?ribbon=1..3 in the address overrides it
    ribbonLen: R(1.9, 0.5, 4, 0.1),         // m
    ribbonWidth: R(0.26, 0.05, 0.8, 0.01),  // m
    ribbonWideMult: R(1.6, 1, 3, 0.1),      // style 2: times the width
    ribbonInk: R(0.3, 0, 1, 0.05),          // share of the length that is ink
    ribbonInkShort: R(0.1, 0, 1, 0.05),     // style 3: the same, shorter
    ribbonLenF: R(2.1, 0.5, 4, 0.1),        // m: the woman's, tied at the waist, so it is longer
    ribbonWidthF: R(0.34, 0.05, 0.8, 0.01), // m
    ribbonInkF: R(0.4, 0, 1, 0.05),         // share of the length that is violet
    pickupRadius: R(0.9, 0.3, 3, 0.1),      // m: a gem this close is taken
    magnetRadius: R(5, 1, 10, 0.1),       // m: a gem this close flies to you
    magnetSpeed: R(13, 4, 30, 1),           // m/s
    gapSlow: R(0.65, 0.3, 1, 0.05),         // speed factor in the cloud gaps between bridges

    // ---- XP: need(L) = xpBase + xpLin*(L-1) + xpQuad*(L-1)^2
    xpBase: R(5, 2, 20, 1),
    xpLin: R(9, 0, 20, 0.5),
    xpQuad: R(0.6, 0, 3, 0.05),
    firstMagnet: R(14, 1, 30, 1),           // m: in the first 30 s gems come from this far, so the first level-up is never late
    firstXp: R(2, 1, 5, 1),                 // xp a gem gives in the first 30 s (首批經驗集中)
    pillChance: R(0.002, 0, 0.1, 0.001),    // chance a kill drops a healing pill
    pillEvery: R(35, 5, 300, 5),            // s: with none for this long, the next kill drops one
    pillLowEvery: R(15, 3, 120, 1), pillLow: R(0.4, 0, 1, 0.05), // the same while you are under this share of HP
    pillLast: R(25, 5, 300, 5),            // s one lies before it fades, so a far one cannot keep the next from coming
    pillHeal: R(1, 0.1, 1, 0.05),           // share of max HP; it flies to you like a gem, and only once you are hurt
    // ---- Drops that last the run, each kind up to boostMax. A kill drops one by chance, an elite always
    boostChance: R(0.002, 0, 0.1, 0.001),
    boostFirst: R(6, 0, 120, 1), boostEvery: R(12, 3, 300, 1), // s: the first of a run, and the longest wait for the next
    boostMax: R(8, 0, 20, 1),
    boostSpeed: R(0.06, 0, 0.5, 0.01),      // walking speed, share added by each
    boostMagnet: R(0.25, 0, 1, 0.05),       // pickup distance, share added by each
    boostHaste: R(0.06, 0, 0.5, 0.01),      // attack speed added by each
    // ---- The elite's chest: it raises 1, 3 or 5 levels among the skills you hold
    chest3: R(0.35, 0, 1, 0.05),            // chance of three
    chest5: R(0.12, 0, 1, 0.01),            // chance of five
    clearHeal: R(0.4, 0, 1, 0.05),          // share of max HP restored between stages

    // ---- The stage clock (brief Challenge)
    stageTime: R(150, 30, 300, 5),          // s of horde before the guardian
    phase2At: R(30, 5, 120, 5),             // s: chargers join
    phase3At: R(90, 30, 200, 5),            // s: two-sided encirclement + elite
    eliteAt: R(100, 30, 200, 5),
    archerAt: R(70, 20, 200, 5),
    spawnSpeed: R(3.5, 0.2, 6, 0.1),          // times how fast every kind of enemy comes; enemyCap still holds
    heavyShare: R(0.55, 0.1, 1, 0.05),      // chargers, archers and the guardian's company come at this share of that, so red lanes stay few enough to read
    enemyCap: R(170, 40, 300, 10),
    hpRamp: R(2.8, 0, 5, 0.05),             // enemy HP grows by this share over a stage
    stage2Hp: R(2.2, 1, 4, 0.05),           // enemy HP multiplier in the second world
    stage2Rate: R(2, 1, 3, 0.05),           // spawn-rate multiplier in the second world: a fused skill clears them as they come
    // Chargers and archers in the second world. With a full build they fell before they could strike: in
    // a real run no red warning came near for 114 s, so nothing hurt and 古鏡 had nothing to dodge.
    heavyAt2: R(5, 0, 120, 5), archerAt2: R(20, 0, 200, 5), // s: when each kind joins there
    heavyShare2: R(1.2, 0.5, 4, 0.1),         // times as many of them
    heavyHp2: R(1.8, 1, 10, 0.1),             // times their HP, over stage2Hp
    bossHp2: R(2, 1, 8, 0.1),             // the second guardian's HP, times the first's
    chaserEvery1: R(1.3, 0.2, 5, 0.05),     // s between chaser groups, 0-30 s
    chaserEvery2: R(0.85, 0.2, 5, 0.05),    // 30-90 s
    chaserEvery3: R(0.6, 0.2, 5, 0.05),     // 90-150 s
    chargerEvery: R(4.2, 0.5, 10, 0.1),     // s between chargers at 30 s, falls to 55% by 150 s
    archerEvery: R(6, 1, 15, 0.5),
    // 乾's own enemy, a rank of archers, where the lower trigram is 乾. It comes at archerEvery's rate, so one in
    // five of the enemies that warn (chargers, archers, ranks) is in one; of all enemies it would bury the field in lanes.
    rankAt: R(40, 5, 200, 5), rankAt2: R(15, 0, 200, 5), // s: the first, and in the second world
    rankEvery: R(42, 5, 200, 1), rankMax: R(2, 0, 5, 1), // s between two, before spawnSpeed and heavyShare; on the field at once
    rankN: R(5, 3, 9, 1), rankGap: R(2.6, 1.6, 5, 0.1), // archers, m between two: a lane is 1.1 wide, so 1.5 m lies clear between lanes
    rankAim: R(1.1, 0.3, 3, 0.05), rankRest: R(3.5, 0.5, 10, 0.1), // s they aim, s before they aim again
    rankKeep: R(9.5, 4, 14, 0.5), rankTurn: R(1.2, 0.1, 4, 0.1), // m they stop from you; rad/s the rank wheels round
    // ---- The prize (GDD ch.08 限時搶奪點): once a stage, a while only; step on it for experience
    prizeAt: R(60, 5, 999, 5), prizeTime: R(12, 3, 60, 1), // s into the stage, s it stays
    prizeXp: R(2, 0, 10, 0.1), prizeLeast: R(30, 0, 500, 5), // times what the fallen left in the last prizeTime s; and never less than this
    prizeDist: R(12, 5, 20, 0.5), prizeR: R(1.6, 0.5, 4, 0.1), // m from you, m round it that counts
    prizeFoes: R(12, 0, 40, 1),             // chasers that come up round it
    bossMinionEvery: R(3, 0.5, 10, 0.5),
    gateSpread: R(55, 20, 120, 5),          // degrees either side of the sundial shadow that spawn

    // ---- Enemies
    // (provisional) every enemy's HP below is multiplied by this; the GDD gives no enemy HP. At 4 a
    // chaser has 80, so 乾, 坎, 艮, 坤, 震 and 離 fell one with a single hit at the start. It was 7.1
    // until the first playtest: hits felt weak.
    enemyHpScale: R(4, 0.5, 20, 0.1),
    enemyDmgScale: R(1.6, 0.2, 5, 0.1), stage2Dmg: R(1.6, 1, 4, 0.05), // times every blow you take, and again in the second world
    eliteSlowK: R(0.5, 0, 1, 0.05),         // an elite takes this share of a slow; it cannot be pulled
    chaserHp: R(20, 5, 100, 1), chaserSpeed: R(3.0, 1, 7, 0.1), chaserDmg: R(8, 1, 40, 1),
    chargerHp: R(50, 10, 300, 5), chargerSpeed: R(2.3, 0.5, 6, 0.1), chargerDmg: R(18, 1, 60, 1),
    chargeRange: R(8, 3, 15, 0.5), chargeWindup: R(1.1, 0.3, 3, 0.05),
    chargeSpeed: R(15, 5, 30, 0.5), chargeDist: R(11, 4, 20, 0.5), chargeRest: R(1.3, 0.2, 4, 0.1),
    archerHp: R(26, 5, 150, 1), archerSpeed: R(2.6, 0.5, 6, 0.1), archerDmg: R(10, 1, 40, 1),
    archerKeep: R(9, 4, 14, 0.5), archerEvery2: R(2.6, 0.8, 6, 0.1), archerAim: R(0.75, 0.2, 2, 0.05),
    boltSpeed: R(10, 3, 25, 0.5),
    eliteHp: R(520, 100, 3000, 20), eliteDmg: R(24, 5, 80, 1), eliteWindup: R(0.95, 0.3, 3, 0.05),
    bossHp: R(4600, 300, 12000, 100), bossSpeed: R(2.2, 0.5, 6, 0.1), bossContact: R(14, 1, 60, 1),
    bossChargeDmg: R(25, 5, 80, 1), bossFanDmg: R(18, 5, 80, 1), bossWaveDmg: R(20, 5, 80, 1),
    bossRest: R(1.3, 0.3, 5, 0.1), bossWindup: R(1.25, 0.4, 3, 0.05),
    waveSpeed: R(7, 2, 20, 0.5), fanAngle: R(70, 20, 140, 5), fanRange: R(12, 5, 20, 0.5),

    // ---- Shared combat rules (GDD ch.05)
    baseDmg: R(100, 10, 400, 5),            // B: every ...Coef below multiplies it
    baseCrit: R(0.05, 0, 0.5, 0.01),        // chance on every direct hit
    critMult: R(1.5, 1, 4, 0.1),
    detectRange: R(9, 4, 24, 0.5),          // m: how far a skill finds a target at level 1
    lvReach: R(0.08, 0, 0.5, 0.01),         // added to that at levels 2, 4, 6 and 8: 12 m at the last. The screen shows 16 to each side, 13 up, 8.5 down; at 16 all fell out of sight
    dotTick: R(1, 0.2, 2, 0.1),             // s between two ticks of damage over time
    lvDmg: R(0.4, 0, 1, 0.01),              // added to a skill's own damage at levels 2, 4, 6 and 8
    lvArea: R(0.2, 0, 0.5, 0.01),          // added to its radius, length or width at the same levels
    moreEvery: R(4, 1, 9, 1),               // levels between one more sword, blade, bolt, fireball or ridge-quake a cast, each at another enemy: 乾, 巽, 震, 離, 艮
    castRate: R(1.4, 0.5, 3, 0.05),         // attack speed of every skill: a cooldown is its own seconds divided by this and what follows
    lvHaste: R(0.03, 0, 0.2, 0.005),        // attack speed added by each character level
    castSpace: R(0.12, 0, 0.5, 0.02),       // s between two skills that come ready together, so they follow on instead of all at once
    bigNear: R(5, 0, 16, 0.5),              // m: an elite or the guardian counts as this much nearer when a skill picks its target
    maxLevel: R(8, 2, 10, 1),               // levels 3, 5 and 7 each take one branch instead
    maxSlots: R(4, 1, 8, 1),
    rerolls: R(2, 0, 10, 1),                // times a run the three cards can be dealt again; a stage gives none back

    // ---- Artifacts and the volley (GDD ch.05): do the artifact's action and every skill casts once
    volley: { value: 'on', options: ['on', 'off'] }, // off: no volley at all, to compare; ?volley=off in the address overrides it
    volleyWait: R(5, 0, 20, 0.5),           // s after a volley before the next; what you do meanwhile does not count
    sealStand: R(1.5, 0.3, 5, 0.1),         // s 銅印 asks you to hold your ground
    sealRadius: R(5, 0, 8, 0.25),         // m: moving, or one dodge from the middle, still counts; leave it and it starts again round you
    volleyXunCoef: R(0.5, 0.1, 3, 0.05),    // 巽 in a volley: one sweep over its whole circle

    // ---- Fusion (GDD ch.05): a skill at full level and the artifact make a hexagram of your own, once a run
    fuseLevel: R(8, 2, 8, 1),
    fuseDmg: R(1.5, 1, 4, 0.1),             // (provisional, not in the GDD's first table) times the fused skill's own damage: it must feel like a reward
    fuseDmgDui: R(1, 1, 4, 0.1),            // 兌 is strong as it is: its reward is what the lake does as it closes
    fuseFreeze: R(0.9, 0, 4, 0.1), fuseFreezeEvery: R(3, 0.5, 20, 0.5), // 古鏡: s an ordinary enemy is frozen, and before it can be again
    fuseShatter: R(0.4, 0, 3, 0.05), fuseShatterR: R(2.2, 0.5, 6, 0.1), // a frozen one, or one the fused skill fells, shatters: share of B, m
    fusePush: R(1.5, 0, 6, 0.1), fusePushEvery: R(2, 0.2, 10, 0.1), // 銅印: m, s before the same enemy again
    fuseRock: R(0.6, 0, 3, 0.05), fuseRockDist: R(15, 1, 30, 0.5), fuseRockHits: R(14, 1, 20, 1), // 銅印: what the fused skill fells flies off as a rock: share of B, m, enemies one rock strikes
    fuseRockSpeed: R(12, 3, 40, 1), fuseRockR: R(1.2, 0.2, 2, 0.05), fuseRockMax: R(10, 1, 100, 1), // m/s, m, rocks at once
    fuseRockEvery: R(0.3, 0, 3, 0.05),      // s between two rocks: few and large are seen, many and small were not (1403 in one run went unnoticed)
    fuseBurst: R(0.8, 0, 4, 0.05), fuseThrow: R(3, 0, 8, 0.1), // 山澤損: as the lake closes, share of B, m thrown out

    fuseRing: R(6, 0, 10, 1),               // 山地剝: rocks a cast sends out, every way; 艮為山: as the ridge breaks
    fallN: R(8, 0, 20, 1), fallGap: R(0.15, 0, 0.5, 0.01), // 山水蒙: boulders that fall with each wave, s between two (rocks rolling off at its edge went unfelt)
    fallTime: R(0.38, 0.1, 1.5, 0.02),      // s one takes to come down
    fallCoef: R(1.2, 0, 4, 0.05), fallR: R(3.4, 0.5, 6, 0.1), // share of B, m it strikes round it
    fallRange: R(13, 4, 16, 0.5), fallDown: R(5.5, 2, 12, 0.5), // m from you at most, and less towards the foot of the screen: they must land in sight
    fuseBack: R(1, 0, 3, 0.05),             // 坎為水: the water comes back, at this share of the wave's damage
    fuseLong: R(2, 1, 4, 0.1),              // 艮為山: times the ridge's length

    // ---- 乾 天行 (sword light through a line of enemies)
    qianCd: R(1.2, 0.2, 4, 0.05), qianCoef: R(1, 0.1, 4, 0.05), qianPierce: R(5, 1, 20, 1),
    qianSureEvery: R(4, 2, 10, 1),          // every n-th cast is a sure critical
    qianSpeed: R(18, 5, 40, 1), qianHitR: R(0.5, 0.1, 1.5, 0.05), // m/s, m (provisional)
    qianPierceUp: R(9, 1, 20, 1),           // 貫日
    qianCritUp: R(0.1, 0, 1, 0.01),         // 剛健: every direct hit
    qianSideN: R(2, 1, 6, 1), qianSideCoef: R(0.45, 0.1, 2, 0.05), // 分光
    qianSideAngle: R(0.2, 0.05, 0.8, 0.05), // rad between swords (provisional)
    // ---- 巽 御風 (wind blades round you)
    xunBlades: R(2, 1, 8, 1), xunRadius: R(2.6, 1, 6, 0.1), xunCoef: R(0.5, 0.1, 3, 0.05), xunHitCd: R(0.6, 0.1, 2, 0.05),
    xunFastAfter: R(2, 0.5, 8, 0.5), xunFastCd: R(0.4, 0.1, 2, 0.05), // moving this long: faster blades, shorter gap
    xunSlowAfter: R(1, 0.1, 5, 0.1),        // s standing still before they slow again
    xunSpin: R(5.2, 0.5, 12, 0.1), xunFastSpin: R(1.5, 1, 3, 0.05), // rad/s, times (provisional): two blades come round about once per gap
    xunHitR: R(0.55, 0.1, 1.5, 0.05),       // m (provisional)
    xunFlyCd: R(1.5, 0.3, 6, 0.1), xunFlyCoef: R(0.5, 0.1, 3, 0.05), xunFlyPierce: R(5, 1, 20, 1), // a blade thrown at an enemy outside the circle
    xunFlySpeed: R(16, 5, 40, 1), // m/s (provisional)
    xunMoreN: R(1, 1, 6, 1), xunMoreRadius: R(0.25, 0, 1, 0.05), // 旋陣
    xunGustTime: R(2, 0.5, 8, 0.5), xunGustCoef: R(0.4, 0.1, 2, 0.05), // 留風: per second
    xunGustRadius: R(1.5, 0.5, 5, 0.1),     // m (provisional)
    xunDodgeUp: R(1, 1, 3, 1),              // 無形: dodge charges added
    // ---- 坎 流轉 (a ring of water from your feet)
    kanCd: R(2.4, 0.5, 8, 0.1), kanRadius: R(5.5, 1, 14, 0.1), kanCoef: R(0.85, 0.1, 3, 0.05),
    kanSlow: R(0.25, 0, 0.9, 0.05), kanSlowAtk: R(0.25, 0, 0.9, 0.05), kanSlowTime: R(2, 0, 5, 0.1), // move, attack speed
    kanSpread: R(0.5, 0.1, 2, 0.05),        // s the ring takes to its edge (provisional)
    kanDeepSlow: R(0.4, 0, 0.9, 0.05),      // 深淵: move only
    kanBigRadius: R(7.7, 1, 18, 0.1),         // 漫潮
    kanEchoDelay: R(0.6, 0.1, 2, 0.05), kanEchoMult: R(0.5, 0.1, 1, 0.05), // 疊浪
    // ---- 艮 不動 (a ridge of rock that stops arrows)
    genCd: R(3, 0.5, 8, 0.1), genCoef: R(1.2, 0.1, 4, 0.05), genLen: R(4, 1, 8, 0.1), genWide: R(0.5, 0.2, 2, 0.05), genQuake: R(1.5, 0, 5, 0.1), // m round the rising rock that is struck too
    genTime: R(2, 0.5, 8, 0.1),
    genMinLen: R(1, 0.5, 3, 0.1),           // m: at the rim it is cut short; shorter than this, only the hit is left (provisional)
    genLenUp: R(0.35, 0, 1, 0.05),          // 山壁
    genReturnCoef: R(0.7, 0.1, 3, 0.05),    // 震返
    genBurstCoef: R(0.8, 0.1, 3, 0.05),     // 崩山
    genBurstR: R(1.5, 0.5, 5, 0.1),         // m from the ridge (provisional)
    // ---- 坤 厚載 (the ground shakes round you; hits heal)
    kunCd: R(2, 0.5, 10, 0.1), kunRadius: R(4.5, 1, 10, 0.1), kunCoef: R(1, 0.1, 4, 0.05),
    kunHealHits: R(10, 1, 50, 1), kunHealCap: R(5, 1, 20, 1), kunHeal: R(0.02, 0, 0.2, 0.005), // hits per heal, hits counted per cast, share of max HP
    kunHpUp: R(0.2, 0, 1, 0.05),            // 厚土
    kunHealUp: R(0.03, 0, 0.2, 0.005),      // 滋養
    kunShieldCap: R(0.2, 0, 1, 0.05),       // 承載: share of max HP
    // ---- 震 驚雷 (lightning that jumps)
    zhenCd: R(2, 0.3, 6, 0.1), zhenWarn: R(0.25, 0, 2, 0.05), zhenRadius: R(2, 0.3, 5, 0.1), zhenCoef: R(1.1, 0.1, 4, 0.05),
    zhenJumps: R(2, 0, 10, 1), zhenJumpRange: R(4, 1, 10, 0.5), zhenJumpCoef: R(0.55, 0.05, 2, 0.05),
    zhenJumpsUp: R(2, 1, 10, 1),            // 連雷
    zhenCritCoef: R(0.65, 0.05, 3, 0.05), zhenCritEvery: R(0.8, 0.1, 5, 0.1), // 雷鳴
    zhenDodgeCoef: R(0.9, 0.05, 3, 0.05),   // 驚動
    // ---- 離 燎原 (a fireball that bursts on what it meets, and burns)
    liCd: R(1.8, 0.3, 5, 0.1), liCoef: R(0.8, 0.1, 4, 0.05), liRadius: R(2.4, 0.5, 6, 0.1),
    burnCoef: R(0.2, 0, 2, 0.05), burnTime: R(4, 0.5, 10, 0.5), // per second, s
    liSpeed: R(14, 4, 30, 1), liHitR: R(0.3, 0.1, 1, 0.05), // m/s, m (provisional)
    liRadiusUp: R(3.6, 0.5, 8, 0.1),          // 普照
    burnCoefUp: R(0.3, 0, 2, 0.05),         // 烈焰
    // ---- 兌 匯澤 (a pool that draws enemies in and shares their wounds)
    duiCd: R(3, 0.3, 8, 0.1), duiRadius: R(3.5, 1, 8, 0.1), duiTime: R(2, 1, 8, 0.5), duiCoef: R(0.5, 0.1, 3, 0.05), duiTickCoef: R(0.1, 0, 2, 0.05),
    duiShare: R(0.15, 0, 1, 0.01),
    duiYank: R(0.15, 0.05, 1, 0.05),           // s: an ordinary enemy inside the circle is snatched to its middle in this time
    duiPack: R(0.45, 0.2, 1, 0.05),         // share of their own room they keep while held in it, so a crowd fits
    duiKeep: R(3.5, 0, 8, 0.5),             // m: its middle is never nearer to you than this
    duiBig: R(4, 1, 20, 1),                 // an elite or the guardian counts as this many when it looks for the thickest crowd
    duiPull: R(8, 0, 15, 0.5),              // m/s (provisional): how hard it holds them there after that
    duiRadiusUp: R(4.7, 1, 10, 0.1),          // 匯流
    duiShareUp: R(0.25, 0, 1, 0.01),        // 共鳴
    duiTimeUp: R(1, 0.5, 5, 0.5),           // 留澤

    // ---- Weight of a blow (view only, but for the freeze, which holds the game still a moment)
    shakeAmount: R(1, 0, 3, 0.1),           // times every camera shake; the pause screen turns it off
    stopElite: R(0.12, 0, 0.5, 0.01), stopBoss: R(0.35, 0, 1, 0.05), // s the game freezes as one falls
    stopMany: R(0.05, 0, 0.3, 0.01), manyKills: R(8, 2, 40, 1), // s, when this many fall in one instant
    stopEvery: R(0.7, 0, 5, 0.1),           // s at least between two small freezes
    comboGap: R(2, 0.5, 6, 0.1),            // s without a kill before the streak ends
    dmgNumbers: R(24, 0, 80, 2),            // view only: damage numbers on screen at most, 0 for none
    killPuffs: R(7, 0, 12, 1),              // view only: puffs an enemy bursts into
    friendlyFade: R(40, 5, 200, 5),         // friendly effects fade toward 35% as their count nears this

    // ---- World laws (thin stand-ins)
    lawMoveAfter: R(3, 0.5, 8, 0.5),        // 乾: s of moving before 天行健
    lawMoveBonus: R(0.15, 0, 1, 0.05),      // 乾: speed bonus
    lawDodgeBonus: R(0.4, 0, 2, 0.05),      // 乾: dodge recharge speed bonus
    windEvery: R(8, 2, 20, 0.5), windTime: R(3, 0.5, 8, 0.5), windPush: R(2.2, 0, 6, 0.1),
    crowdBonus: R(0.2, 0, 1, 0.05), crowdVuln: R(0.25, 0, 1, 0.05),
    marshSlow: R(0.45, 0.2, 1, 0.05), marshChargeMult: R(1.3, 1, 2, 0.05),
    cloudCdMult: R(1.15, 1, 2, 0.05), cloudDmgMult: R(1.25, 1, 2, 0.05), cloudShadeSlow: R(0.3, 0, 0.9, 0.05),
    plentyXp: R(1.5, 1, 3, 0.1), plentyCount: R(1.3, 1, 3, 0.1),
    crumbleTo: R(18, 10, 33, 1),            // m: 夬's walkable radius at the stage's end

    // ---- The six lines (GDD ch.07): six ways to kill. Each is a share, so neither the artifact nor how
    // strong you are decides it: brightness is what you did / its target, and the brightest line flips.
    // (provisional) targets set on ten real stages of one player, so that no line takes more than two of them; set them again from 10 or more real ones.
    yao1Target: R(0.7, 0.02, 1, 0.01),      // share of the first 30 s's kills made up at a lit gate
    gateNear: R(16, 4, 30, 1),              // m from a lit gate, for that
    yao2Target: R(0.72, 0.02, 1, 0.01),      // share of the fallen that fell in a crowd at once
    massN: R(10, 3, 40, 1), massTime: R(0.3, 0.05, 2, 0.05), // that many, within this many s
    yao3Target: R(0.48, 0.02, 1, 0.01),      // share of the fallen that fell while you were surrounded
    roundN: R(8, 2, 40, 1), roundNear: R(10, 2, 15, 0.5), // that many enemies, within this many m of you
    yao4Target: R(0.17, 0.02, 1, 0.01),      // share of the fallen that fell just after a successful dodge
    counterTime: R(2, 0.5, 6, 0.1),         // s, for that
    yao5Target: R(0.55, 0.02, 1, 0.01),      // share of volleys that cleared a crowd
    clearN: R(5, 1, 30, 1),                 // kills that make one do so
    yao6Target: R(0.16, 0.02, 1, 0.01),      // share of the guardian fight spent close to him
    bossNear: R(6, 2, 12, 0.5),             // m, for that
    yaoLeast: R(100, 10, 400, 10),          // kills a share is measured against at least, so the first few cannot light a line
    burst: { value: 'on', options: ['on', 'off'] }, // a line fully lit sets off one free volley, once a stage each
    shoutEvery: R(3, 0.5, 20, 0.5),         // s between two shouts of the same kind
  };
})();
