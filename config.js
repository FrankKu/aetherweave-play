// PROTOTYPE - NOT FOR PRODUCTION
// Question: 只靠走位、閃避和自動卦技，割草戰鬥好不好玩？過關時玩家看不看得懂「因為我這樣打，所以翻了這一爻、到了這個世界」？
// Date: 2026-12-22
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
// Units: m = metres, s = seconds, dmg = hit points. Values marked (guessed) are first-pass
// numbers for the prototype; GDD ch.04 values were not available to this build.
(function () {
  const R = (value, min, max, step) => ({ value, min, max, step });
  window.CONFIG = {
    seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
    volume: R(0.5, 0, 1, 0.05),

    // ---- Player: movement and dodge (brief: dash 3 m, 0.2 s invulnerable, 2.5 s per charge)
    moveSpeed: R(5.2, 2, 10, 0.1),          // m/s
    playerHp: R(100, 20, 400, 5),
    hurtInvuln: R(0.5, 0, 2, 0.05),         // s of grace after a hit
    dodgeDist: R(3, 1, 6, 0.1),             // m
    dodgeTime: R(0.16, 0.05, 0.5, 0.01),    // s the dash takes
    dodgeInvuln: R(0.2, 0, 0.6, 0.01),      // s invulnerable from the dash start
    dodgeCharges: R(2, 1, 4, 1),
    dodgeRecharge: R(2.5, 0.5, 6, 0.1),     // s per charge
    traveler: R(1, 1, 2, 1),                // view only. 1: the man, 2: the woman; ?traveler=m or f in the address overrides it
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
    magnetRadius: R(3.2, 1, 10, 0.1),       // m: a gem this close flies to you
    magnetSpeed: R(13, 4, 30, 1),           // m/s
    baseCrit: R(0.05, 0, 0.5, 0.01),        // chance on every hit
    critMult: R(1.8, 1, 4, 0.1),
    gapSlow: R(0.65, 0.3, 1, 0.05),         // speed factor in the cloud gaps between bridges

    // ---- XP: need(L) = xpBase + xpLin*(L-1) + xpQuad*(L-1)^2
    xpBase: R(5, 2, 20, 1),
    xpLin: R(4, 0, 20, 0.5),
    xpQuad: R(0.6, 0, 3, 0.05),
    firstXp: R(2, 1, 5, 1),                 // xp a gem gives in the first 30 s (首批經驗集中)
    pillChance: R(0.012, 0, 0.1, 0.002),    // chance a kill drops a healing pill
    pillHeal: R(15, 0, 50, 1),
    clearHeal: R(0.4, 0, 1, 0.05),          // share of max HP restored between stages

    // ---- The stage clock (brief Challenge)
    stageTime: R(150, 30, 300, 5),          // s of horde before the guardian
    phase2At: R(30, 5, 120, 5),             // s: chargers join
    phase3At: R(90, 30, 200, 5),            // s: two-sided encirclement + elite
    eliteAt: R(100, 30, 200, 5),
    archerAt: R(70, 20, 200, 5),
    enemyCap: R(170, 40, 300, 10),
    hpRamp: R(0.8, 0, 3, 0.05),             // enemy HP grows by this share over a stage
    stage2Hp: R(1.7, 1, 4, 0.05),           // enemy HP multiplier in the second world
    stage2Rate: R(1.15, 1, 3, 0.05),        // spawn-rate multiplier in the second world
    chaserEvery1: R(1.3, 0.2, 5, 0.05),     // s between chaser groups, 0-30 s
    chaserEvery2: R(0.85, 0.2, 5, 0.05),    // 30-90 s
    chaserEvery3: R(0.6, 0.2, 5, 0.05),     // 90-150 s
    chargerEvery: R(4.2, 0.5, 10, 0.1),     // s between chargers at 30 s, falls to 55% by 150 s
    archerEvery: R(6, 1, 15, 0.5),
    bossMinionEvery: R(3, 0.5, 10, 0.5),
    gateSpread: R(55, 20, 120, 5),          // degrees either side of the sundial shadow that spawn

    // ---- Enemies
    chaserHp: R(20, 5, 100, 1), chaserSpeed: R(3.0, 1, 7, 0.1), chaserDmg: R(8, 1, 40, 1),
    chargerHp: R(50, 10, 300, 5), chargerSpeed: R(2.3, 0.5, 6, 0.1), chargerDmg: R(18, 1, 60, 1),
    chargeRange: R(8, 3, 15, 0.5), chargeWindup: R(1.1, 0.3, 3, 0.05),
    chargeSpeed: R(15, 5, 30, 0.5), chargeDist: R(11, 4, 20, 0.5), chargeRest: R(1.3, 0.2, 4, 0.1),
    archerHp: R(26, 5, 150, 1), archerSpeed: R(2.6, 0.5, 6, 0.1), archerDmg: R(10, 1, 40, 1),
    archerKeep: R(9, 4, 14, 0.5), archerEvery2: R(2.6, 0.8, 6, 0.1), archerAim: R(0.75, 0.2, 2, 0.05),
    boltSpeed: R(10, 3, 25, 0.5),
    eliteHp: R(520, 100, 3000, 20), eliteDmg: R(24, 5, 80, 1), eliteWindup: R(0.95, 0.3, 3, 0.05),
    bossHp: R(2200, 300, 10000, 100), bossSpeed: R(2.2, 0.5, 6, 0.1), bossContact: R(14, 1, 60, 1),
    bossChargeDmg: R(25, 5, 80, 1), bossFanDmg: R(18, 5, 80, 1), bossWaveDmg: R(20, 5, 80, 1),
    bossRest: R(1.3, 0.3, 5, 0.1), bossWindup: R(1.25, 0.4, 3, 0.05),
    waveSpeed: R(7, 2, 20, 0.5), fanAngle: R(70, 20, 140, 5), fanRange: R(12, 5, 20, 0.5),

    // ---- 乾 天劍 (light swords at the nearest enemy; crits)
    qianCd: R(0.95, 0.2, 4, 0.05), qianDmg: R(14, 1, 100, 1), qianSpeed: R(18, 5, 40, 1),
    qianPierce: R(1, 0, 10, 1), qianRange: R(14, 5, 30, 1), qianCrit: R(0.2, 0, 1, 0.01),
    // ---- 巽 風刃 (orbiting wind blades, always on)
    xunBlades: R(2, 1, 8, 1), xunRadius: R(2.3, 1, 6, 0.1), xunSpin: R(3.2, 0.5, 10, 0.1),
    xunDmg: R(9, 1, 60, 1), xunHitCd: R(0.45, 0.1, 2, 0.05), xunPush: R(0.6, 0, 3, 0.1),
    // ---- 坎 潮汐 (expanding water ring: slows and soaks)
    kanCd: R(2.6, 0.5, 8, 0.1), kanRadius: R(4.5, 1, 10, 0.1), kanDmg: R(13, 1, 80, 1),
    kanSlow: R(0.4, 0, 0.9, 0.05), kanSlowTime: R(1.5, 0, 5, 0.1), wetTime: R(3, 0, 8, 0.5),
    // ---- 艮 山岩 (rock spike at the densest group + a stone shield)
    genCd: R(2.8, 0.5, 8, 0.1), genRadius: R(1.8, 0.5, 5, 0.1), genDmg: R(28, 1, 150, 1),
    genStun: R(0.5, 0, 2, 0.05), genShieldGain: R(6, 0, 30, 1), genShieldEvery: R(3, 0.5, 10, 0.5),
    genShieldCap: R(18, 0, 100, 1),
    // ---- 坤 地陣 (a ground field where you stand)
    kunCd: R(4, 1, 10, 0.1), kunRadius: R(3, 1, 8, 0.1), kunTime: R(3.5, 1, 10, 0.5),
    kunTick: R(0.5, 0.1, 2, 0.05), kunDmg: R(7, 1, 50, 1), kunSlow: R(0.25, 0, 0.9, 0.05),
    // ---- 震 落雷 (lightning on random enemies near you; lightning on whoever you dodge past)
    zhenCd: R(1.7, 0.3, 6, 0.1), zhenTargets: R(2, 1, 8, 1), zhenRange: R(10, 3, 20, 0.5),
    zhenDmg: R(20, 1, 120, 1), zhenRadius: R(1.2, 0.3, 4, 0.1), zhenStun: R(0.25, 0, 2, 0.05),
    // ---- 離 火球 (lobbed fireball: blast + burn)
    liCd: R(1.4, 0.3, 5, 0.1), liDmg: R(16, 1, 100, 1), liRadius: R(1.9, 0.5, 5, 0.1),
    liRange: R(11, 4, 20, 0.5), burnDps: R(5, 0, 40, 0.5), burnTime: R(3, 0.5, 8, 0.5),
    // ---- 兌 澤音 (a crescent wave the way you face)
    duiCd: R(1.8, 0.3, 6, 0.1), duiRange: R(5.5, 2, 12, 0.1), duiArc: R(140, 40, 360, 5),
    duiDmg: R(15, 1, 100, 1), duiPush: R(1.0, 0, 4, 0.1), duiStun: R(0.3, 0, 2, 0.05),

    // ---- Levels and links
    lvDmg: R(0.22, 0, 1, 0.01),             // damage per skill level above 1
    lvCd: R(0.06, 0, 0.3, 0.01),            // cooldown cut per skill level above 1
    maxLevel: R(5, 2, 10, 1),
    maxSlots: R(4, 1, 8, 1),
    linkMult: R(1.5, 1, 3, 0.05),           // a skill on the status its link reads (連動)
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

    // ---- Change-line (變爻) targets: each record line is scored value / target; the top score flips
    yao1Target: R(45, 5, 200, 5),           // kills within 2.6 m of you
    yao2Target: R(70, 5, 300, 5),           // kills in bursts of 4+ within 0.6 s
    yao3Target: R(6, 1, 30, 1),             // charges dodged
    yao4Target: R(0.3, 0.05, 1, 0.05),      // share of damage dealt over time (burn, fields)
    yao5Target: R(90, 10, 300, 5),          // kills per minute
    yao6Target: R(140, 10, 600, 10),        // damage taken
  };
})();
