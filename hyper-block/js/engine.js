(function (global) {
  'use strict';
  const HB = (global.HB = global.HB || {});
  const BN = HB.BN;
  const { BigInt, Math, Number, Object, Float64Array, Map, Set, WeakMap } = global;

  const SAVE_KEY = 'hyper_block_save_v1';
  const MAX_OFFLINE_SEC = 7 * 24 * 60 * 60;
  const OFFLINE_STEP_SEC = 10;
  const UPGRADE_RATIO = 1.16;
  const UPGRADE_LOG10 = Math.log10(UPGRADE_RATIO);
  const MAX_EXACT_UPGRADE_LEVEL = Math.ceil(18 / UPGRADE_LOG10);
  const MAX_UPGRADES = 200;
  const upgradePowers = [{ numerator: 1n, denominator: 1n }];
  const autoUpgradePowers = [];
  const upgradePrices = new Map();
  const EXPAND_RATIO = 8;
  const MS_LAYER_BONUS_PERCENT = 4;
  const PARENT_PER_COUNT_PERCENT = 12;
  const PARENT_PER_5_LV_PERCENT = 4;
  const LEVEL_MILESTONES = [10, 25, 50, 100];
  const BUY_AMOUNT_UNLOCK_ERA = { '1': 1, '10': 2, max: 3, milestone: 4 };

  function createInitialState() {
    const layers = {};
    for (const l of HB.LAYERS) {
      layers[l.id] = {
        unlocked: l.id === 1,
        currency: { m: 0, e: 0 },
        runEarned: { m: 0, e: 0 },
        totalEarned: { m: 0, e: 0 },
        collapseCount: 0,
        ratePerSec: { m: 0, e: 0 }
      };
    }

    const blocks = {};
    for (const b of HB.BLOCK_LIST) {
      blocks[b.id] = {
        unlocked: b.id === 'b001',
        count: b.id === 'b001' ? 1 : 0,
        level: 0,
        progress: 0
      };
    }

    const civBlocks = {};
    for (const cid of Object.keys(HB.CIV_BLOCKS)) {
      civBlocks[cid] = {
        unlocked: false,
        stacks: 0,
        techLevel: 0,
        level: 0,
        progress: 0,
        automations: {
          auto_click: false,
          auto_upgrade: false,
          auto_expand: false,
          auto_unlock: false,
          hyper_boost: false,
          auto_loop: false
        },
        loopTimer: 0
      };
    }

    return {
      version: 1,
      saveRev: 0,
      activeLayer: 1,
      selectedId: 'b001',
      buyAmount: 1, // 1, 10, 'max'
      autoTimer: 0,
      discovered: { b001: true },
      layers,
      blocks,
      civBlocks,
      stats: {
        totalClicks: 0,
        totalCollapses: 0,
        playTimeSec: 0
      },
      lastSaveTime: Date.now()
    };
  }

  let state = createInitialState();
  const listeners = {
    produce: [],
    stackUp: [],
    collapse: [],
    unlock: []
  };

  function on(event, fn) {
    if (listeners[event]) listeners[event].push(fn);
  }

  function emit(event, payload) {
    const arr = listeners[event];
    if (!arr) return;
    for (let i = 0; i < arr.length; i++) {
      arr[i](payload);
    }
  }

  function getState() {
    return state;
  }

  let benchmarkBlocks = null;
  let benchmarkLayerBlocks = null;

  function getBlockDef(id) {
    return benchmarkBlocks?.[id] || HB.BLOCKS[id];
  }

  function getLayerBlocks(layerId) {
    return (benchmarkLayerBlocks || HB.BLOCKS_BY_LAYER)[layerId] || [];
  }

  function getLayerDef(layerId) {
    return HB.LAYERS[layerId - 1];
  }

  function getCivBlockForLayer(sourceLayerId) {
    if (sourceLayerId === 1) return HB.CIV_BLOCKS.civ_l1;
    if (sourceLayerId === 2) return HB.CIV_BLOCKS.civ_l2;
    if (sourceLayerId === 3) return HB.CIV_BLOCKS.civ_l3;
    return null;
  }

  function getOriginIdOfLayer(layerId) {
    if (layerId === 1) return 'b001';
    if (layerId === 2) return 'civ_l1';
    if (layerId === 3) return 'civ_l2';
    if (layerId === 4) return 'civ_l3';
    return 'b001';
  }

  function isNodeUnlocked(id) {
    if (HB.CIV_BLOCKS[id]) return state.civBlocks[id].unlocked;
    if (getBlockDef(id)) return state.blocks[id].unlocked;
    return false;
  }

  function isBlockVisible(id) {
    const def = getBlockDef(id);
    if (!def) return false;
    if (!state.layers[def.layer].unlocked) return false;
    if (state.blocks[id].unlocked) return true;
    // Fog of war: visible as locked outline if ALL parents are unlocked (or at least one parent unlocked? Requirement: parent unlocked reveals adjacent locked node)
    // For single parent, parent unlocked => visible; for convergence nodes (2 parents), either parent unlocked shows it, both unlocked allows unlocking.
    for (const pid of def.parents) {
      if (isNodeUnlocked(pid)) return true;
    }
    return false;
  }

  const convergenceBonusesByTier = [];

  function getConvergenceBonuses(layerId, targetState = state) {
    const civDef = getCivBlockForLayer(layerId);
    const cState = targetState.civBlocks[civDef?.id];
    const unlockedTier = cState?.unlocked ? cState.techLevel : 0;
    if (typeof unlockedTier === 'number' && convergenceBonusesByTier[unlockedTier]) {
      return convergenceBonusesByTier[unlockedTier];
    }
    const tier = Math.min(10, Math.max(0, Number(unlockedTier) || 0));
    if (convergenceBonusesByTier[tier]) return convergenceBonusesByTier[tier];
    const base = {
      tier,
      freeLevel: 0,
      freeCount: 0,
      upgradeCostMult: 1,
      blockCostMult: 1,
      chainMult: 1,
      speedMult: 1
    };
    if (tier >= 1) { base.freeLevel = 5; }
    if (tier >= 2) { base.upgradeCostMult = 0.75; base.speedMult *= 1.12; }
    if (tier >= 3) { base.freeLevel = 10; }
    if (tier >= 4) { base.freeCount = 1; }
    if (tier >= 5) { base.blockCostMult = 0.75; base.speedMult *= 1.15; }
    if (tier >= 6) { base.freeLevel = 18; base.chainMult = 1.5; }
    if (tier >= 7) { base.freeLevel = 25; }
    if (tier >= 8) {
      base.freeCount = 2;
      base.upgradeCostMult = 0.55;
      base.blockCostMult = 0.55;
      base.speedMult *= 1.35;
    }
    if (tier >= 9) {
      base.freeLevel = 35;
      base.chainMult = 2.0;
      base.speedMult *= 1.25;
    }
    return convergenceBonusesByTier[tier] = Object.freeze(base);
  }

  function getEffectiveBlockStats(id) {
    const def = getBlockDef(id);
    const bState = state.blocks[id];
    if (!def || !bState || !bState.unlocked) {
      return { count: 0, level: 0, freeCount: 0, freeLevel: 0, effCount: 0, effLevel: 0 };
    }
    const conv = getConvergenceBonuses(def.layer);
    const freeCount = id === 'b001' ? 0 : conv.freeCount;
    const freeLevel = conv.freeLevel;
    return {
      count: bState.count,
      level: bState.level,
      freeCount,
      freeLevel,
      effCount: bState.count + freeCount,
      effLevel: bState.level + freeLevel
    };
  }

  function getBlockUnlockCost(id) {
    const def = getBlockDef(id);
    if (!def) return BN.from(0);
    const conv = getConvergenceBonuses(def.layer);
    const raw = BN.from(def.baseCost);
    if (conv.blockCostMult >= 1) return raw;
    return BN.ceil(BN.mul(raw, BN.from(conv.blockCostMult)));
  }

  function canUnlockBlock(id) {
    const def = getBlockDef(id);
    if (!def) return false;
    return canReachLockedBlock(def) && BN.gte(state.layers[def.layer].currency, getBlockUnlockCost(id));
  }

  function canReachLockedBlock(def) {
    if (state.blocks[def.id].unlocked) return false;
    if (!state.layers[def.layer].unlocked) return false;
    for (const pid of def.parents) {
      if (!isNodeUnlocked(pid)) return false;
      // Blocks attached directly to a compressed civilization block require completing all 10 convergence techs first
      if (HB.CIV_BLOCKS[pid] && state.civBlocks[pid].techLevel < 10) {
        return false;
      }
    }
    return true;
  }

  function getExpandCost(id) {
    const def = getBlockDef(id);
    const bState = state.blocks[id];
    if (!def || !bState) return BN.from(0);
    // First unlock = discounted baseCost; count k -> k+1 = discounted baseCost * EXPAND_RATIO^k
    if (bState.count === 0) return getBlockUnlockCost(id);
    const conv = getConvergenceBonuses(def.layer);
    const raw = BN.mul(BN.from(def.baseCost), BN.pow(EXPAND_RATIO, bState.count));
    if (conv.blockCostMult >= 1) return raw;
    return BN.ceil(BN.mul(raw, BN.from(conv.blockCostMult)));
  }

  function getSingleUpgradeCost(base, level) {
    if (level === 0) return BN.from(base);
    let prices = upgradePrices.get(base);
    if (prices?.[level]) return prices[level];
    // Keep the exact ceiling near the boundary. Clearly larger costs already use the mantissa path.
    if (Number.isSafeInteger(base) && level <= MAX_EXACT_UPGRADE_LEVEL &&
        Math.log10(base) + level * UPGRADE_LOG10 < 18 + 1e-12) {
      if (!prices) upgradePrices.set(base, prices = []);
      while (upgradePowers.length <= level) {
        const prev = upgradePowers[upgradePowers.length - 1];
        upgradePowers.push({ numerator: prev.numerator * 29n, denominator: prev.denominator * 25n });
      }
      const { numerator, denominator } = upgradePowers[level];
      const exact = (BigInt(base) * numerator + denominator - 1n) / denominator;
      if (exact <= 999999999999999999n) return prices[level] = Object.freeze(BN.from(exact));
    }
    const power = level < 100
      ? (autoUpgradePowers[level] ??= BN.pow(UPGRADE_RATIO, level))
      : BN.pow(UPGRADE_RATIO, level);
    const rounded = BN.ceil(BN.mul(BN.from(base), power));
    if (level >= 100) return rounded;
    if (!prices) upgradePrices.set(base, prices = []);
    return prices[level] = Object.freeze(rounded);
  }

  function getGeometricUpgradeCost(base, level, limit, budget) {
    let cost = BN.from(0);
    let count = 0;
    for (; count < limit; count++) {
      const next = BN.add(cost, getSingleUpgradeCost(base, level + count));
      if (budget && BN.gt(next, budget)) {
        if (count === 0) return { count: 1, cost: next, affordable: false };
        break;
      }
      cost = next;
    }
    return { count, cost, affordable: !!budget };
  }

  function isEraEverUnlocked(eraId, targetState = state) {
    if (eraId <= 1) return true;
    if (targetState.layers[2]?.unlocked && eraId <= 4) return true;
    for (let i = 0; i < HB.BLOCK_LIST.length; i++) {
      const b = HB.BLOCK_LIST[i];
      if (b.era >= eraId && (targetState.discovered[b.id] === true || targetState.blocks[b.id]?.unlocked === true)) {
        return true;
      }
    }
    return false;
  }

  function isBuyAmountUnlocked(amount, targetState = state) {
    const key = String(amount);
    const reqEra = BUY_AMOUNT_UNLOCK_ERA[key];
    if (!reqEra) return false;
    return isEraEverUnlocked(reqEra, targetState);
  }

  function getBlockEffectiveLevel(id) {
    const def = getBlockDef(id);
    if (!def) return 0;
    const bState = state.blocks[id];
    if (bState && bState.unlocked) {
      return getEffectiveBlockStats(id).effLevel;
    }
    const conv = getConvergenceBonuses(def.layer);
    return (bState ? bState.level : 0) + conv.freeLevel;
  }

  function getNextLevelMilestone(id) {
    if (HB.CIV_BLOCKS[id]) return null;
    const def = getBlockDef(id);
    if (!def) return null;
    const effLevel = getBlockEffectiveLevel(id);
    for (let i = 0; i < LEVEL_MILESTONES.length; i++) {
      if (LEVEL_MILESTONES[i] > effLevel) return LEVEL_MILESTONES[i];
    }
    return null;
  }

  function getUpgradeCost(id, amount) {
    let base, level, layerId;
    if (HB.CIV_BLOCKS[id]) {
      base = HB.CIV_BLOCKS[id].upgradeBase;
      level = state.civBlocks[id].level;
      layerId = HB.CIV_BLOCKS[id].layer;
    } else {
      const def = getBlockDef(id);
      if (!def) return { count: 0, cost: BN.from(0), affordable: false };
      const conv = getConvergenceBonuses(def.layer);
      base = Math.max(1, Math.round(def.upgradeBase * conv.upgradeCostMult));
      level = state.blocks[id].level;
      layerId = def.layer;
    }

    const cur = state.layers[layerId].currency;
    const limit = Math.min(MAX_UPGRADES, Number.MAX_SAFE_INTEGER - level);
    if (limit === 0) return { count: 0, cost: BN.from(0), affordable: false };

    if (amount === 'max') {
      return getGeometricUpgradeCost(base, level, limit, cur);
    }

    if (amount === 'milestone') {
      const targetLevel = getNextLevelMilestone(id);
      if (targetLevel != null) {
        const effLevel = getBlockEffectiveLevel(id);
        const needed = Math.max(1, targetLevel - effLevel);
        const n = Math.min(limit, needed);
        const quote = getGeometricUpgradeCost(base, level, n);
        quote.affordable = BN.gte(cur, quote.cost);
        quote.targetLevel = targetLevel;
        return quote;
      }
      const n = Math.min(limit, 1);
      const quote = getGeometricUpgradeCost(base, level, n);
      quote.affordable = BN.gte(cur, quote.cost);
      quote.targetLevel = null;
      return quote;
    }

    const n = Math.min(limit, Math.max(1, Math.floor(Number(amount) || 1)));
    const quote = getGeometricUpgradeCost(base, level, n);
    quote.affordable = BN.gte(cur, quote.cost);
    return quote;
  }

  function getBlockMilestoneCount(bState, effCount, effLevel) {
    if (!bState || !bState.unlocked) return 0;
    const c = effCount != null ? effCount : bState.count;
    const lv = effLevel != null ? effLevel : bState.level;
    let count = 0;
    if (c >= 2) count++;
    if (c >= 3) count++;
    if (c >= 5) count++;
    if (lv >= 10) count++;
    if (lv >= 25) count++;
    if (lv >= 50) count++;
    if (lv >= 100) count++;
    return count;
  }

  // Milestones give permanent multiplier to that block
  function getMilestoneMultiplier(bState, effCount, effLevel) {
    if (!bState) return 1;
    const c = effCount != null ? effCount : bState.count;
    const lv = effLevel != null ? effLevel : bState.level;
    const countPercent = c >= 5 ? 720 : c >= 3 ? 288 : c >= 2 ? 160 : 100;
    const levelMultiplier = lv >= 100 ? 60 : lv >= 50 ? 15 : lv >= 25 ? 5 : lv >= 10 ? 2 : 1;
    return countPercent * levelMultiplier / 100;
  }

  function getParentChainBonus(id) {
    return getParentChainBonusPercent(getBlockDef(id)) / 100;
  }

  function getParentChainBonusPercent(def) {
    if (!def || !def.parents || def.parents.length === 0) return 0;
    const conv = getConvergenceBonuses(def.layer);
    let bonus = 0;
    for (let i = 0; i < def.parents.length; i++) {
      const pid = def.parents[i];
      if (HB.CIV_BLOCKS[pid]) continue;
      const ps = state.blocks[pid];
      if (ps && ps.unlocked && ps.count > 0) {
        const parentLayer = getBlockDef(pid).layer;
        const parentConv = parentLayer === def.layer ? conv : getConvergenceBonuses(parentLayer);
        const count = ps.count + (pid === 'b001' ? 0 : parentConv.freeCount);
        const level = ps.level + parentConv.freeLevel;
        bonus += Math.max(0, count - 1) * PARENT_PER_COUNT_PERCENT +
          Math.floor(level / 5) * PARENT_PER_5_LV_PERCENT;
      }
    }
    return bonus * conv.chainMult;
  }

  // Compressed Civilization Block boost (only gentle scaling from post-convergence level upgrades, NO crude tier table)
  function getCompressedBoost(layerId, targetState = state) {
    const civDef = getCivBlockForLayer(layerId);
    if (!civDef) return BN.from(1);
    const cState = targetState.civBlocks[civDef.id];
    if (!cState || !cState.unlocked || cState.stacks <= 0) return BN.from(1);
    if (cState.level > 0) {
      return BN.from(1 + 0.15 * cState.level);
    }
    return BN.from(1);
  }

  function getConvergenceTechList(civId) {
    return (HB.CONVERGENCE_TECHS && HB.CONVERGENCE_TECHS[civId]) || [];
  }

  function formatConvSummary(bonuses) {
    const parts = [];
    if (bonuses.freeLevel > 0) parts.push(`免费 Lv.+${bonuses.freeLevel}`);
    if (bonuses.freeCount > 0) parts.push(`免费扩建 +${bonuses.freeCount}`);
    if (bonuses.upgradeCostMult < 1) parts.push(`升级 -${Math.round((1 - bonuses.upgradeCostMult) * 100)}%`);
    if (bonuses.blockCostMult < 1) parts.push(`建造 -${Math.round((1 - bonuses.blockCostMult) * 100)}%`);
    if (bonuses.chainMult > 1) parts.push(`产业链 ×${bonuses.chainMult}`);
    if (bonuses.speedMult > 1) parts.push(`速度 ×${bonuses.speedMult.toFixed(2)}`);
    return parts.length > 0 ? parts.join(' · ') : '尚未点亮收敛科技';
  }

  function getIterTechPreview(civId) {
    const cDef = HB.CIV_BLOCKS[civId];
    const cState = state.civBlocks[civId];
    const list = getConvergenceTechList(civId);
    if (!cDef || !cState) return null;
    const lv = Math.min(10, Math.max(0, cState.techLevel || 0));
    const bonuses = getConvergenceBonuses(cDef.sourceLayer);
    const nextTech = lv < 10 ? list[lv] : null;
    return {
      level: lv,
      maxLevel: 10,
      nextName: nextTech ? nextTech.name : '已全部收敛',
      nextDesc: nextTech ? nextTech.desc : '已达成全自动收敛，每次循环自动产出货币并解锁后续方块。',
      bonuses,
      summary: formatConvSummary(bonuses),
      cost: 1
    };
  }

  function canBuyConvergenceTech(civId) {
    const cDef = HB.CIV_BLOCKS[civId];
    const cState = state.civBlocks[civId];
    if (!cDef || !cState || !cState.unlocked) return { ok: false, reason: '未解锁' };
    if (cState.techLevel >= 10) return { ok: false, reason: '已满级' };
    if (!BN.gte(state.layers[cDef.layer].currency, BN.from(1))) {
      return { ok: false, reason: '货币不足' };
    }
    return { ok: true, reason: '' };
  }

  function buyConvergenceTech(civId) {
    const check = canBuyConvergenceTech(civId);
    if (!check.ok) return false;
    const cDef = HB.CIV_BLOCKS[civId];
    const cState = state.civBlocks[civId];
    const list = getConvergenceTechList(civId);
    const tech = list[cState.techLevel];

    state.layers[cDef.layer].currency = BN.sub(state.layers[cDef.layer].currency, BN.from(1));
    cState.techLevel += 1;
    if (tech && tech.grantAuto) {
      cState.automations[tech.grantAuto] = true;
    }
    invalidateMods(cDef.sourceLayer);
    invalidateMods(cDef.layer);

    if (cState.techLevel === 10) {
      emit('unlock', { id: civId, layer: cDef.layer });
    }
    return true;
  }

  let cachedMods = { 1: null, 2: null, 3: null, 4: null };
  let cachedTickPlan = { 1: null, 2: null, 3: null, 4: null };

  function invalidateMods(layerId) {
    if (layerId) {
      cachedMods[layerId] = null;
      cachedTickPlan[layerId] = null;
      if (layerId === 4) {
        cachedMods[1] = null; // b107 boosts layer 1
        cachedTickPlan[1] = null;
      }
    } else {
      cachedMods[1] = cachedMods[2] = cachedMods[3] = cachedMods[4] = null;
      cachedTickPlan[1] = cachedTickPlan[2] = cachedTickPlan[3] = cachedTickPlan[4] = null;
    }
  }

  function getLayerModifiers(layerId, targetState = state) {
    const active = targetState === state;
    if (active && cachedMods[layerId]) return cachedMods[layerId];
    if (active) cachedTickPlan[layerId] = null;

    let externalMult = getCompressedBoost(layerId, targetState);

    // Capstone b107 ("原初指尖") in Layer 4 boosts Layer 1 too
    if (layerId === 1 && targetState.blocks.b107?.unlocked) {
      externalMult = BN.mul(externalMult, BN.pow(10, Math.min(targetState.blocks.b107.count, 20)));
    }

    let auraAdd = 0;
    let speedAdd = 0;
    let totalMilestones = 0;
    const conv = getConvergenceBonuses(layerId, targetState);
    const list = getLayerBlocks(layerId);
    for (let i = 0; i < list.length; i++) {
      const def = list[i];
      const bState = targetState.blocks[def.id];
      if (!bState.unlocked || bState.count <= 0) continue;
      const effCount = bState.count + (def.id === 'b001' ? 0 : conv.freeCount);
      totalMilestones += getBlockMilestoneCount(bState, effCount, bState.level + conv.freeLevel);
      if (!def.trait) continue;
      const t = def.trait;
      if (t.type === 'global_mult') {
        const w = t.mode === 'mul' ? (t.val - 1) : t.val;
        auraAdd += w * (1 + 0.5 * Math.log2(effCount));
      } else if (t.type === 'global_speed') {
        speedAdd += t.val * (1 + 0.45 * Math.log2(effCount));
      }
    }

    // Bounded additive aura pool + milestone foundation multiplier
    const auraMult = BN.from(1 + auraAdd);
    const msLayerMult = BN.from((100 + totalMilestones * MS_LAYER_BONUS_PERCENT) / 100);
    const internalMult = BN.mul(auraMult, msLayerMult);

    const internalSpeed = Math.min(3.0, 1 + speedAdd);
    const speedMult = Math.min(40, internalSpeed * conv.speedMult);

    const prodMult = BN.mul(externalMult, internalMult);
    const res = { prodMult, speedMult, auraMult, msLayerMult, totalMilestones, yields: Object.create(null) };
    if (active) cachedMods[layerId] = res;
    return res;
  }

  function getCachedMods(layerId) {
    return cachedMods[layerId] || getLayerModifiers(layerId);
  }

  const blockYieldInputs = new WeakMap();

  function getBlockYield(id, mods) {
    if (HB.CIV_BLOCKS[id]) {
      const cDef = HB.CIV_BLOCKS[id];
      const cState = state.civBlocks[id];
      if (!cState.unlocked || cState.techLevel < 10) {
        return { click: BN.from(0), auto: BN.from(0) };
      }
      const lMods = mods || getLayerModifiers(cDef.layer);
      // Scales gently after convergence (post techLevel 10)
      const postStacks = Math.max(1, cState.stacks - 9);
      const stackFactor = BN.from(1 + (postStacks - 1) * 0.25);
      const lvFactor = BN.from(1 + cState.level * 0.5);
      const click = BN.mul(BN.mul(BN.from(cDef.baseClick + cState.level), stackFactor), lMods.prodMult);
      const auto = BN.mul(BN.mul(BN.mul(BN.from(cDef.baseAuto), stackFactor), lvFactor), lMods.prodMult);
      return { click, auto };
    }

    const def = getBlockDef(id);
    const bState = state.blocks[id];
    if (!def || !bState || !bState.unlocked || bState.count <= 0) return BN.from(0);

    const lMods = mods || getLayerModifiers(def.layer);
    const plan = cachedTickPlan[def.layer];
    if (plan && lMods === plan.mods && plan.yieldById[id]) {
      return plan.yieldById[id];
    }
    const eff = getEffectiveBlockStats(id);
    const parentBonus = getParentChainBonusPercent(def);
    const synergy = def.trait?.type === 'synergy' && state.blocks[def.trait.target]?.unlocked
      ? def.trait.perCount * getEffectiveBlockStats(def.trait.target).effCount : 0;
    const cached = lMods.yields?.[id];
    if (cached && cached.level === eff.effLevel && cached.count === eff.effCount &&
        cached.parentBonus === parentBonus && cached.synergy === synergy) return cached.total;

    const milestone = getMilestoneMultiplier(bState, eff.effCount, eff.effLevel);
    const nativeCountYield = (def.baseYield + def.upgradeDelta * eff.effLevel) * eff.effCount;
    const nativeBase = nativeCountYield * milestone;
    const exactCountYield = Number.isSafeInteger(nativeCountYield) && Number.isSafeInteger(def.baseYield) &&
      Number.isSafeInteger(def.upgradeDelta);
    const exactBase = exactCountYield && Number.isSafeInteger(nativeBase) && Number.isSafeInteger(milestone);
    let total;
    if (exactCountYield) {
      const value = exactBase ? nativeBase : nativeCountYield;
      // An integral parent bonus in hundredths can stay native when the full
      // product is safe and the division is exact.
      const parentUnits = value * (100 + parentBonus);
      if (parentBonus > 0 && parentBonus < 1e6 && Number.isInteger(parentBonus) &&
          Number.isSafeInteger(parentUnits) && parentUnits % 100 === 0) {
        total = BN.from(parentUnits / 100);
      } else {
        total = BN.from(value);
        if (parentBonus > 0) total = BN.mul(total, BN.from((100 + parentBonus) / 100));
      }
    } else {
      let inputs = blockYieldInputs.get(def);
      if (!inputs) {
        inputs = { base: BN.from(def.baseYield), delta: BN.from(def.upgradeDelta) };
        blockYieldInputs.set(def, inputs);
      }
      const perUnit = BN.add(inputs.base, BN.mul(inputs.delta, BN.from(eff.effLevel)));
      total = BN.mul(perUnit, BN.from(eff.effCount));
      if (parentBonus > 0) total = BN.mul(total, BN.from((100 + parentBonus) / 100));
    }
    if (synergy > 0) total = BN.mul(total, BN.from(1 + synergy));
    if (!exactBase) total = BN.mul(total, BN.from(milestone));
    total = BN.mul(total, lMods.prodMult);
    if (lMods.yields) lMods.yields[id] = { level: eff.effLevel, count: eff.effCount, parentBonus, synergy, total };
    return total;
  }

  function getBlockCycle(id, mods) {
    if (HB.CIV_BLOCKS[id]) {
      const cDef = HB.CIV_BLOCKS[id];
      const lMods = mods || getLayerModifiers(cDef.layer);
      return Math.max(0.35, cDef.cycle / lMods.speedMult);
    }
    const def = getBlockDef(id);
    if (!def || def.cycle <= 0) return 0;
    const lMods = mods || getLayerModifiers(def.layer);
    return Math.max(0.25, def.cycle / lMods.speedMult);
  }

  function getDiscoveredCount() {
    let count = 0;
    for (const b of HB.BLOCK_LIST) {
      if (state.discovered[b.id]) count++;
    }
    return count;
  }

  function addCurrency(layerId, amount) {
    if (BN.isZero(amount)) return;
    const l = state.layers[layerId];
    const { currency, runEarned, totalEarned } = l;
    l.currency = BN.add(currency, amount);
    l.runEarned = runEarned === currency ? l.currency : BN.add(runEarned, amount);
    l.totalEarned = totalEarned === runEarned ? l.runEarned : BN.add(totalEarned, amount);
  }

  function addCounter(value, amount) {
    return Math.min(Number.MAX_SAFE_INTEGER, value + amount);
  }

  function getExpectedTraitMult(trait) {
    if (!trait) return 1;
    if (trait.type === 'crit') {
      return 1 + trait.chance * (trait.mult - 1);
    }
    if (trait.type === 'surge') {
      const denom = Math.max(0.1, 1 - trait.chance * (trait.refund || 0));
      return (1 + trait.chance * (trait.mult - 1)) / denom;
    }
    return 1;
  }

  function clickBlock(id, isAuto, times, opts) {
    const count = Math.max(1, addCounter(0, Math.floor(Number(times) || 1)));
    const offline = !!(opts && opts.offline);

    if (HB.CIV_BLOCKS[id]) {
      const cDef = HB.CIV_BLOCKS[id];
      const cState = state.civBlocks[id];
      if (!cState.unlocked || cState.techLevel < 10) return;
      const y = BN.mul(getBlockYield(id).click, BN.from(count));
      addCurrency(cDef.layer, y);
      if (!isAuto) state.stats.totalClicks = addCounter(state.stats.totalClicks, count);
      if (!offline) {
        emit('produce', { id, layer: cDef.layer, amount: y, kind: 'click', isAuto: !!isAuto });
      }
      return;
    }

    const def = getBlockDef(id);
    if (!def || id !== 'b001') return;
    const y = BN.mul(getBlockYield(id), BN.from(count));
    addCurrency(def.layer, y);
    if (!isAuto) state.stats.totalClicks = addCounter(state.stats.totalClicks, count);

    // Clicker trait accelerates adjacent unlocked blocks by 0.2s per click
    if (def.trait && def.trait.type === 'clicker') {
      const children = HB.CHILDREN[id] || [];
      for (const cid of children) {
        const cState = state.blocks[cid];
        if (cState && cState.unlocked) {
          const cyc = getBlockCycle(cid);
          if (cyc > 0) {
            const child = getBlockDef(cid);
            const accelProgress = def.trait.accelSec * count / cyc;
            const baseY = getBlockYield(cid);
            if (offline && child.trait?.type === 'surge') {
              advanceSurge({ def: child, bState: cState, cyc, baseY }, 0, count);
            } else {
              advanceBlockProduction({ def: child, bState: cState, cyc, baseY }, accelProgress, offline);
            }
          }
        }
      }
    }

    if (!offline) {
      emit('produce', { id, layer: def.layer, amount: y, kind: 'click', isAuto: !!isAuto });
    }
  }

  function unlockOrExpandBlock(id, opts) {
    const def = getBlockDef(id);
    if (!def) return false;
    const bState = state.blocks[id];
    const offline = !!(opts && opts.offline);
    if (!bState.unlocked) {
      if (!canUnlockBlock(id)) return false;
      const cost = getBlockUnlockCost(id);
      state.layers[def.layer].currency = BN.sub(state.layers[def.layer].currency, cost);
      bState.unlocked = true;
      bState.count = 1;
      bState.progress = 0;
      state.discovered[id] = true;
      invalidateMods(def.layer);
      if (!offline) {
        emit('unlock', { id, layer: def.layer });
      }
      return true;
    }

    if (id === 'b001' || bState.count >= Number.MAX_SAFE_INTEGER) return false;

    // Expand existing block (cost * 10)
    const cost = getExpandCost(id);
    if (!BN.gte(state.layers[def.layer].currency, cost)) return false;
    state.layers[def.layer].currency = BN.sub(state.layers[def.layer].currency, cost);
    bState.count += 1;
    invalidateMods(def.layer);
    return true;
  }

  function upgradeBlock(id, amountOverride) {
    const amt = amountOverride != null ? amountOverride : state.buyAmount;
    const info = getUpgradeCost(id, amt);
    if (!info.affordable || info.count <= 0) return false;

    if (HB.CIV_BLOCKS[id]) {
      const cDef = HB.CIV_BLOCKS[id];
      const cState = state.civBlocks[id];
      if (!cState.unlocked) return false;
      state.layers[cDef.layer].currency = BN.sub(state.layers[cDef.layer].currency, info.cost);
      cState.level += info.count;
      invalidateMods(cDef.sourceLayer);
      invalidateMods(cDef.layer);
      return true;
    }

    const def = getBlockDef(id);
    const bState = state.blocks[id];
    if (!def || !bState.unlocked) return false;
    applyBlockUpgrade(def, info.cost, info.count);
    return true;
  }

  function applyBlockUpgrade(def, cost, count) {
    const layerId = def.layer;
    state.layers[layerId].currency = BN.sub(state.layers[layerId].currency, cost);
    const block = state.blocks[def.id];
    const previousLevel = block.level;
    block.level += count;
    if (cachedMods[layerId]) {
      const { freeLevel } = getConvergenceBonuses(layerId);
      const before = previousLevel + freeLevel;
      const after = block.level + freeLevel;
      for (const milestone of LEVEL_MILESTONES) {
        if (before < milestone && after >= milestone) {
          invalidateMods(layerId);
          return;
        }
      }
      invalidateBlockYield(def);
      if (Math.floor(before / 5) !== Math.floor(after / 5)) {
        for (const id of HB.CHILDREN[def.id]) invalidateBlockYield(getBlockDef(id));
      }
    }
  }

  function invalidateBlockYield(def) {
    const plan = cachedTickPlan[def.layer];
    if (!plan?.yieldById[def.id]) return;
    delete plan.yieldById[def.id];
    plan.dirtyYields.add(def.id);
    plan.rateById = null;
    plan.totalRate = null;
  }

  function canCollapse(layerId) {
    const lDef = getLayerDef(layerId);
    if (!lDef || !lDef.collapseTarget) return false;
    const lState = state.layers[layerId];
    if (!lState.unlocked) return false;
    const capState = state.blocks[lDef.capstoneId];
    if (!capState || !capState.unlocked) return false;
    return BN.gte(lState.runEarned, BN.from(lDef.collapseTarget));
  }

  function getCollapseProgress(layerId) {
    const lDef = getLayerDef(layerId);
    if (!lDef || !lDef.collapseTarget) return 1;
    const lState = state.layers[layerId];
    const targetLog = BN.log10(BN.from(lDef.collapseTarget));
    const curLog = BN.isZero(lState.runEarned) ? 0 : Math.max(0, BN.log10(lState.runEarned));
    return Math.max(0, Math.min(1, curLog / targetLog));
  }

  function doCollapse(layerId, options) {
    const opts = options || {};
    if (!opts.force && !canCollapse(layerId)) return false;
    const lDef = getLayerDef(layerId);
    const nextLayerId = layerId + 1;
    const civDef = getCivBlockForLayer(layerId);
    if (!lDef || !civDef || !state.layers[nextLayerId]) return false;

    const cState = state.civBlocks[civDef.id];
    const firstCollapse = !cState.unlocked;

    // Reset lower layer blocks & run currency
    state.layers[layerId].currency = { m: 0, e: 0 };
    state.layers[layerId].runEarned = { m: 0, e: 0 };
    state.layers[layerId].collapseCount = addCounter(state.layers[layerId].collapseCount, 1);

    const originId = getOriginIdOfLayer(layerId);
    for (const b of getLayerBlocks(layerId)) {
      if (b.layer !== layerId) continue;
      state.blocks[b.id] = {
        unlocked: b.id === originId,
        count: b.id === originId ? 1 : 0,
        level: 0,
        progress: 0
      };
    }

    // Unlock upper layer & increment stacks; every collapse grants exact +1 upper currency
    state.layers[nextLayerId].unlocked = true;
    cState.unlocked = true;
    cState.stacks = addCounter(cState.stacks, 1);
    state.stats.totalCollapses = addCounter(state.stats.totalCollapses, 1);

    addCurrency(nextLayerId, BN.from(1));
    if (firstCollapse && !opts.silent) {
      state.activeLayer = nextLayerId;
      state.selectedId = civDef.id;
    }

    emit('stackUp', { civId: civDef.id, layer: nextLayerId, stacks: cState.stacks });
    invalidateMods(layerId);
    invalidateMods(nextLayerId);
    emit('collapse', { fromLayer: layerId, toLayer: nextLayerId, firstCollapse, stacks: cState.stacks });
    return true;
  }

  // Run lower-layer automation protocols driven by its compressed block
  const AUTO_INTERVAL = 0.25;
  const LOOP_INTERVAL = 6;
  const EXPAND_BUDGET = BN.from(0.35);
  const UPGRADE_BUDGET = BN.from(0.15);
  const TIME_EPSILON = 1e-9;
  const civDefs = Object.values(HB.CIV_BLOCKS);
  const layerIds = HB.LAYERS.map(layer => layer.id);
  function advanceAutomationClock(dt) {
    state.autoTimer += dt;
    const batchCount = Math.floor((state.autoTimer + TIME_EPSILON) / AUTO_INTERVAL);
    if (batchCount > 0) state.autoTimer = Math.max(0, state.autoTimer - batchCount * AUTO_INTERVAL);
    return batchCount;
  }

  function runAutomations(dt, opts, batchCount, scanPurchases, bulk = null, flushAll = false) {
    const offline = !!opts.offline;
    let purchased = false;
    let looped = false;

    for (const cDef of civDefs) {
      const cid = cDef.id;
      const cState = state.civBlocks[cid];
      if (!cState.unlocked) continue;
      const srcLayer = cDef.sourceLayer;
      const autos = cState.automations;
      const srcBlocks = getLayerBlocks(srcLayer);
      const scanLayer = scanPurchases === true || (scanPurchases && scanPurchases.has(srcLayer));
      const quotes = bulk?.minimumsByLayer[srcLayer];
      let boughtInLayer = false;

      if (batchCount > 0) {
        // 1. Auto clicker: 4 clicks/sec on lower origin
        if (autos.auto_click && !bulk) {
          const originId = getOriginIdOfLayer(srcLayer);
          clickBlock(originId, true, batchCount, opts);
        }

        // 2. Auto unlock adjacent lower blocks
        if (scanLayer && autos.auto_unlock && (!quotes || quotes.unlock)) {
          for (let i = 0; i < srcBlocks.length; i++) {
            const b = srcBlocks[i];
            if (!state.blocks[b.id].unlocked && canUnlockBlock(b.id)) {
              if (unlockOrExpandBlock(b.id, opts)) boughtInLayer = true;
            }
          }
        }

        // 3. Auto expand lower blocks from frontline backward (keep 65% reserve so unlocking next block isn't starved)
        if (scanLayer && autos.auto_expand && (!quotes || quotes.expand || boughtInLayer)) {
          let budget = BN.mul(state.layers[srcLayer].currency, EXPAND_BUDGET);
          for (let i = srcBlocks.length - 1; i >= 0; i--) {
            const b = srcBlocks[i];
            const bState = state.blocks[b.id];
            if (!bState.unlocked || b.id === 'b001' || bState.count >= 8) continue;
            const cost = getExpandCost(b.id);
            if (BN.gte(budget, cost) && unlockOrExpandBlock(b.id, opts)) {
              boughtInLayer = true;
              budget = BN.sub(budget, cost);
              if (BN.isZero(budget)) break;
            }
          }
        }

        // 4. Auto upgrade lower blocks from frontline backward (use at most 15% of currency per batch)
        if (scanLayer && autos.auto_upgrade && (!quotes || quotes.upgrade || boughtInLayer)) {
          let upBudget = BN.mul(state.layers[srcLayer].currency, UPGRADE_BUDGET);
          for (let i = srcBlocks.length - 1; i >= 0; i--) {
            const b = srcBlocks[i];
            const bState = state.blocks[b.id];
            if (!bState.unlocked || bState.level >= 100) continue;
            const cost = quotes?.upgradeCosts[b.id] || getUpgradeCost(b.id, 1).cost;
            if (BN.lte(cost, upBudget)) {
              applyBlockUpgrade(b, cost, 1);
              if (quotes) delete quotes.upgradeCosts[b.id];
              boughtInLayer = true;
              upBudget = BN.sub(upBudget, cost);
              if (BN.isZero(upBudget)) break;
            }
          }
        }
      }
      if (boughtInLayer) {
        purchased = true;
        if (quotes) quotes.dirty = true;
      }

      // 5. Auto-loop protocol: continuously evolve and add +1 stack + 1 currency every 6s without switching back!
      // A loop's currency and core yield belong to the upper layer. Settle its
      // clock after production and before the next civ scans that layer.
      const loopDt = bulk
        ? (flushAll || scanPurchases.has(cDef.layer) ? bulk.pending[cDef.layer].dt : 0)
        : dt;
      if (autos.auto_loop && loopDt > 0) {
        cState.loopTimer += loopDt;
        const gains = Math.floor((cState.loopTimer + TIME_EPSILON) / LOOP_INTERVAL);
        if (gains > 0) {
          cState.loopTimer = Math.max(0, cState.loopTimer - gains * LOOP_INTERVAL);
          const boostStarted = cState.stacks === 0 && cState.level > 0;
          cState.stacks = addCounter(cState.stacks, gains);
          addCurrency(cDef.layer, BN.from(gains));
          state.layers[srcLayer].collapseCount = addCounter(state.layers[srcLayer].collapseCount, gains);
          state.stats.totalCollapses = addCounter(state.stats.totalCollapses, gains);
          if (boostStarted) invalidateMods(srcLayer);
          looped = true;
          if (!offline) {
            emit('stackUp', { civId: cid, layer: cDef.layer, stacks: cState.stacks, auto: true });
          }
        }
      }
    }
    if (!bulk) return { purchased, looped };
  }

  function getAutomationMinimums(layerId, autos, previous) {
    if (!autos.auto_unlock && !autos.auto_expand && !autos.auto_upgrade) return {};
    const upgradeCosts = previous?.upgradeCosts ?? Object.create(null);
    const { upgradeCostMult } = getConvergenceBonuses(layerId);
    let unlock, expand, upgrade;
    for (const def of getLayerBlocks(layerId)) {
      const block = state.blocks[def.id];
      if (!block.unlocked) {
        if (autos.auto_unlock && canReachLockedBlock(def)) {
          const cost = getBlockUnlockCost(def.id);
          unlock = unlock ? BN.min(unlock, cost) : cost;
        }
        continue;
      }
      if (autos.auto_expand && def.id !== 'b001' && block.count < 8) {
        const cost = getExpandCost(def.id);
        expand = expand ? BN.min(expand, cost) : cost;
      }
      if (autos.auto_upgrade && block.level < 100) {
        const cost = upgradeCosts[def.id] ??= getSingleUpgradeCost(
          Math.max(1, Math.round(def.upgradeBase * upgradeCostMult)), block.level);
        upgrade = upgrade ? BN.min(upgrade, cost) : cost;
      }
    }
    let target = unlock;
    if (expand) {
      const required = BN.div(expand, EXPAND_BUDGET);
      target = target ? BN.min(target, required) : required;
    }
    if (upgrade) {
      const required = BN.div(upgrade, UPGRADE_BUDGET);
      target = target ? BN.min(target, required) : required;
    }
    const quotes = previous ?? { upgradeCosts };
    quotes.unlock = unlock;
    quotes.expand = expand;
    quotes.upgrade = upgrade;
    quotes.target = target;
    quotes.dirty = false;
    return quotes;
  }

  function canSpend(balance, { unlock, expand, upgrade }) {
    return (unlock && BN.gte(balance, unlock)) ||
      (expand && BN.gte(BN.mul(balance, EXPAND_BUDGET), expand)) ||
      (upgrade && BN.gte(BN.mul(balance, UPGRADE_BUDGET), upgrade));
  }

  function projectedBalance(layerId, plan, dt, clicks, firstClick) {
    let production = BN.from(0);
    let surgeProduction = BN.from(0);
    const clickCount = plan.autoClick ? clicks : 0;
    const origin = getOriginIdOfLayer(layerId);
    if (clickCount) production = getAutoClickIncome(origin, clickCount, firstClick, plan);
    if (plan.civEntry) {
      const { cState, cyc, autoY } = plan.civEntry;
      const completions = Math.floor(cState.progress + dt / cyc + TIME_EPSILON);
      if (completions > 0) {
        const factors = totalStackFactors(cState, completions, (1 - cState.progress) * cyc, cyc, false);
        production = BN.add(production, BN.mul(autoY, BN.from(factors / civStackFactor(cState.stacks))));
      }
    }
    for (const entry of plan.entries) {
      const { def, bState, cyc, baseY, expectedMult } = entry;
      const work = dt + entry.clickAccel * clickCount;
      if (def.trait?.type === 'surge') {
        const tracked = getTrackedSurge(bState);
        const active = sameSurgeProduction(tracked, entry);
        if (tracked && !active) surgeProduction = BN.add(surgeProduction, pendingSurgeIncome(tracked));
        const end = active ? surgeProgress(tracked, dt, clickCount) : bState.progress + work / cyc;
        const completed = getSurgeExpectation(entry.surge, end).completions - (active ? tracked.paid : 0);
        surgeProduction = BN.add(surgeProduction, surgeIncome(def.trait, baseY, completed));
      } else {
        const completed = Math.floor(bState.progress + work / cyc + TIME_EPSILON);
        if (completed > 0) production = BN.add(production, BN.mul(baseY, BN.from(completed * expectedMult)));
      }
    }
    const balance = BN.add(state.layers[layerId].currency, BN.add(production, surgeProduction));
    return BN.add(balance, BN.from(countLoops(state.civBlocks[origin], dt)));
  }

  function findPurchaseTick(layerId, quotes, firstClick, first, last, entries) {
    const currency = state.layers[layerId].currency;
    const target = quotes.target.m;
    const exponent = quotes.target.e;
    const margin = target * 1e-12;
    let initial = currency.m * 10 ** (currency.e - exponent);
    if (initial >= target - margin && canSpend(currency, quotes)) return first;
    const plan = getLayerTickPlan(layerId);
    const { origin, civEntry } = plan;
    const core = state.civBlocks[origin];
    const originClick = origin === 'b001' ? plan.yieldById.b001 : civEntry?.clickY;
    const clickYield = plan.autoClick && originClick ? originClick.m * 10 ** (originClick.e - exponent) : 0;
    const civFactor = civEntry ? civStackFactor(civEntry.cState.stacks) : 0;
    const civYield = civEntry ? civEntry.autoY.m * 10 ** (civEntry.autoY.e - exponent) : 0;
    const clickFactor = core && clickYield > 0 ? civStackFactor(core.stacks) : 1;
    const count = plan.entries.length;
    for (let i = 0; i < count; i++) {
      const entry = plan.entries[i];
      const tracked = entry.surge && getTrackedSurge(entry.bState);
      const active = sameSurgeProduction(tracked, entry);
      if (tracked && !active) {
        const income = pendingSurgeIncome(tracked);
        initial += income.m * 10 ** (income.e - exponent);
      }
      const probe = entries[i] ??= {};
      probe.cyc = entry.cyc;
      probe.surge = entry.surge;
      probe.paid = active ? tracked.paid : 0;
      probe.accel = plan.autoClick ? entry.clickAccel : 0;
      probe.time = active ? tracked.time : 0;
      probe.clicks = active ? tracked.clicks : 0;
      probe.progress = active ? tracked.progress + tracked.carry : entry.bState.progress;
      probe.yield = entry.baseY.m * 10 ** (entry.baseY.e - exponent) * entry.purchaseMult;
    }
    const loopYield = 10 ** -exponent;
    let sampledBalance;
    const sample = (index, exactSurges = false) => {
      const dt = firstClick + index * AUTO_INTERVAL;
      const clicks = index + 1;
      let balance = initial;
      let surgeUncertainty = 0;
      if (clickYield > 0) {
        const factors = core ? totalStackFactors(core, clicks, firstClick, AUTO_INTERVAL, true) / clickFactor : clicks;
        balance += clickYield * factors;
      }
      if (civEntry) {
        const ce = civEntry;
        const completed = Math.floor(ce.cState.progress + dt / ce.cyc + TIME_EPSILON);
        if (completed > 0) {
          const factors = totalStackFactors(ce.cState, completed, (1 - ce.cState.progress) * ce.cyc, ce.cyc, false);
          balance += civYield * factors / civFactor;
        }
      }
      for (let i = 0; i < count; i++) {
        const entry = entries[i];
        const progress = entry.progress + (entry.time + dt + entry.accel * (entry.clicks + clicks)) / entry.cyc;
        let completed;
        const model = entry.surge;
        if (model) {
          if (progress < 1 - TIME_EPSILON) continue;
          const work = Math.floor((progress + TIME_EPSILON) * model.unit);
          if (!exactSurges && model.known && work >= model.size && work < model.limitAt) {
            // The recurrence is a weighted average of the starting offsets.
            // Its upper bound is zero and its lower bound is the smallest seed.
            completed = work / model.mean - entry.paid;
            surgeUncertainty += entry.yield * (model.unit - 1) / model.mean;
          } else {
            completed = work / model.mean + getSurgeOffset(model, work) - entry.paid;
          }
        } else {
          completed = Math.floor(progress + TIME_EPSILON);
        }
        if (completed > 0) balance += entry.yield * completed;
      }
      balance += countLoops(core, dt) * loopYield;
      sampledBalance = balance;
      if (balance < target - margin) return false;
      if (balance - surgeUncertainty > target + margin) return true;
      return surgeUncertainty ? sample(index, true)
        : canSpend(projectedBalance(layerId, plan, dt, clicks, firstClick), quotes);
    };
    let low = first;
    if (sample(low)) return low;
    let lowerBalance = sampledBalance;
    if (last === low) return Infinity;
    let blockIncome = 0;
    for (let i = 0; i < count; i++) {
      const entry = entries[i];
      blockIncome += entry.yield * (1 + entry.accel / AUTO_INTERVAL) / entry.cyc;
    }
    const incomePerTick = clickYield + (AUTO_INTERVAL * (
      blockIncome + (civEntry ? civYield / civEntry.cyc : 0) +
      (core?.unlocked && core.automations.auto_loop ? loopYield / LOOP_INTERVAL : 0)
    ));
    const estimate = incomePerTick > 0 ? Math.ceil((target - lowerBalance) / incomePerTick) : last;
    let high = Math.min(last, low + Math.max(1, estimate));
    let affordable = sample(high);
    while (!affordable && high < last) {
      low = high;
      lowerBalance = sampledBalance;
      high = Math.min(last, first + (high - first) * 2);
      affordable = sample(high);
    }
    if (!affordable) return Infinity;
    let upperBalance = sampledBalance;

    // Interpolate the affordability crossing, then bracket it on the automation clock.
    // Periodic income is a staircase, so limit each probe away from a bracket endpoint.
    while (high - low > 1) {
      const width = high - low;
      const fraction = (target - lowerBalance) / (upperBalance - lowerBalance);
      const guard = Math.max(1, Math.floor(width / 8));
      const offset = Math.min(width - guard, Math.max(guard, Math.ceil(width * fraction)));
      const probe = low + offset;
      if (sample(probe)) {
        high = probe;
        upperBalance = sampledBalance;
      } else {
        low = probe;
        lowerBalance = sampledBalance;
      }
    }
    return high;
  }

  function refreshPlanYield(plan, id) {
    const yieldAmount = getBlockYield(id, plan.mods);
    plan.yieldById[id] = yieldAmount;
    const entry = plan.entryById[id];
    if (entry) entry.baseY = yieldAmount;
    plan.dirtyYields.delete(id);
  }

  function getLayerTickPlan(layerId, refreshYields = true) {
    const autoClick = hasAutoClick(layerId);
    const cached = cachedTickPlan[layerId];
    if (cached?.autoClick === autoClick) {
      if (refreshYields) {
        for (const id of cached.dirtyYields) refreshPlanYield(cached, id);
      }
      refreshCorePlan(cached);
      return cached;
    }

    const mods = getLayerModifiers(layerId);
    const entries = [];
    const yieldById = Object.create(null);
    const entryById = Object.create(null);

    const layerBlocks = getLayerBlocks(layerId);
    for (let i = 0; i < layerBlocks.length; i++) {
      const def = layerBlocks[i];
      const bState = state.blocks[def.id];
      if (!bState.unlocked) continue;
      const baseY = getBlockYield(def.id, mods);
      yieldById[def.id] = baseY;
      if (def.cycle <= 0) continue;
      const cyc = getBlockCycle(def.id, mods);
      const trait = def.trait;
      const expectedMult = getExpectedTraitMult(trait);
      const surge = trait?.type === 'surge' ? getSurgeModel(trait) : null;
      const purchaseMult = surge ? 1 + trait.chance * (trait.mult - 1) : expectedMult;
      const entry = { def, bState, cyc, baseY, expectedMult, surge, purchaseMult, clickAccel: getClickAcceleration(def, 1) };
      entries.push(entry);
      entryById[def.id] = entry;
    }

    const origin = getOriginIdOfLayer(layerId);
    const plan = { mods, origin, civEntry: null, entries, yieldById, entryById, dirtyYields: new Set(), autoClick };
    refreshCorePlan(plan);
    cachedTickPlan[layerId] = plan;
    return plan;
  }

  function refreshCorePlan(plan) {
    const { origin } = plan;
    const core = state.civBlocks[origin];
    if (!core) return;
    const active = core.unlocked && core.techLevel >= 10;
    const loop = core.unlocked && core.automations.auto_loop;
    if (plan.coreActive === active && plan.coreLoop === loop &&
        plan.coreStacks === core.stacks && plan.coreLevel === core.level) return;
    plan.coreActive = active;
    plan.coreLoop = loop;
    plan.coreStacks = core.stacks;
    plan.coreLevel = core.level;
    plan.totalRate = null;
    if (active) {
      const entry = plan.civEntry ??= {};
      entry.cState = core;
      entry.cyc = getBlockCycle(origin, plan.mods);
      const { auto: autoY, click: clickY } = getBlockYield(origin, plan.mods);
      entry.autoY = autoY;
      entry.clickY = clickY;
    } else {
      plan.civEntry = null;
    }
  }

  function getLayerRates(layerId, plan = getLayerTickPlan(layerId)) {
    if (!plan.rateById) {
      const rateById = Object.create(null);
      let blockRate = BN.from(0);
      if (plan.autoClick && plan.yieldById.b001) {
        blockRate = rateById.b001 = BN.mul(plan.yieldById.b001, BN.from(1 / AUTO_INTERVAL));
      }
      for (const { def, baseY, expectedMult, cyc, clickAccel } of plan.entries) {
        const timeRate = 1 + (plan.autoClick ? clickAccel * (1 / AUTO_INTERVAL) : 0);
        const rate = BN.mul(baseY, BN.from(expectedMult * timeRate / cyc));
        rateById[def.id] = rate;
        blockRate = BN.add(blockRate, rate);
      }
      plan.rateById = rateById;
      plan.blockRate = blockRate;
    }
    if (!plan.totalRate) {
      const coreId = plan.origin;
      let rate = BN.from(plan.coreLoop ? 1 / LOOP_INTERVAL : 0);
      const core = plan.civEntry;
      if (core) {
        rate = BN.add(rate, BN.div(core.autoY, BN.from(core.cyc)));
        if (plan.autoClick) rate = BN.add(rate, BN.mul(core.clickY, BN.from(1 / AUTO_INTERVAL)));
      }
      if (layerId > 1) plan.rateById[coreId] = rate;
      plan.totalRate = BN.add(plan.blockRate, rate);
    }
    return plan;
  }
  function hasAutoClick(layerId) {
    const civ = state.civBlocks[getCivBlockForLayer(layerId)?.id];
    return !!(civ?.unlocked && civ.automations.auto_click);
  }

  function getClickAcceleration(def, clicks) {
    return clicks && def.parents.includes('b001') ? HB.BLOCKS.b001.trait.accelSec * clicks : 0;
  }

  function civStackFactor(stacks) {
    return 1 + Math.max(0, stacks - 10) * 0.25;
  }

  function countLoops(civ, dt) {
    return civ?.unlocked && civ.automations.auto_loop
      ? Math.floor((civ.loopTimer + dt + TIME_EPSILON) / LOOP_INTERVAL) : 0;
  }

  function sumFloors(count, divisor, stride, start) {
    // Scale the binary floating-point clock values without rounding them to decimal ticks.
    const scale = 2 ** 58;
    let n = BigInt(count), m = BigInt(divisor * scale);
    let a = BigInt(stride * scale), b = BigInt(Math.round(start * scale));
    let sum = 0n;
    if (b < 0n) {
      const shift = (-b + m - 1n) / m;
      sum -= n * shift;
      b += m * shift;
    }
    // Remove the integer parts, then swap axes to count the remaining floor sum.
    while (true) {
      sum += (a / m) * n * (n - 1n) / 2n + (b / m) * n;
      a %= m;
      b %= m;
      const top = a * n + b;
      if (top < m) return Number(sum);
      n = top / m;
      b = top % m;
      [a, m] = [m, a];
    }
  }

  function totalStackFactors(civ, count, firstAt, interval, includeTies) {
    const base = count * civStackFactor(civ.stacks);
    if (count === 0 || !civ.automations.auto_loop) return base;
    const floor = Math.floor;
    const lastAt = firstAt + (count - 1) * interval;
    const priorLoops = Math.min(floor((lastAt + civ.loopTimer + (includeTies ? TIME_EPSILON : -TIME_EPSILON)) / LOOP_INTERVAL),
      Number.MAX_SAFE_INTEGER - civ.stacks);
    const skipped = Math.max(0, 10 - civ.stacks);
    const loops = priorLoops - skipped;
    if (loops <= 0) return base;
    const firstLoop = (skipped + 1) * LOOP_INTERVAL - civ.loopTimer;
    const offset = includeTies ? -TIME_EPSILON : TIME_EPSILON;
    const stride = LOOP_INTERVAL / interval;
    // Each loop contributes +0.25 to each later event. Aligned periods form an arithmetic series.
    if (Number.isInteger(stride)) {
      const first = Math.max(0, includeTies
        ? Math.ceil((firstLoop - firstAt + offset) / interval)
        : floor((firstLoop - firstAt + offset) / interval) + 1);
      return base + 0.25 * (loops * (count - first) - stride * loops * (loops - 1) / 2);
    }
    // Clicks always take the aligned branch. For production, exclude ties at the loop boundary.
    const earlierEvents = loops + sumFloors(loops, interval, LOOP_INTERVAL, firstLoop - firstAt + offset);
    const laterEvents = loops * count - earlierEvents;
    return base + 0.25 * laterEvents;
  }

  function getAutoClickIncome(origin, clicks, firstClick, plan) {
    if (origin === 'b001') return BN.mul(plan ? plan.yieldById.b001 : getBlockYield(origin), clicks);
    const civ = state.civBlocks[origin];
    const clickYield = plan ? plan.civEntry?.clickY : getBlockYield(origin).click;
    if (!clickYield) return BN.from(0);
    const factors = totalStackFactors(civ, clicks, firstClick, AUTO_INTERVAL, true);
    return BN.mul(clickYield, factors / civStackFactor(civ.stacks));
  }

  function tick(dt, options) {
    const opts = options || {};
    if (!Number.isFinite(dt) || dt <= 0) return;
    if (dt > OFFLINE_STEP_SEC && !opts.bulk) {
      advanceElapsed(dt, opts);
      return;
    }

    const duration = Math.min(dt, MAX_OFFLINE_SEC);
    if (opts.offline && opts.bulk) {
      tickBulk(duration, opts);
      return;
    }

    const activeAutos = Object.values(state.civBlocks).filter(c => c.unlocked &&
      Object.keys(c.automations).some(key => key !== 'hyper_boost' && c.automations[key]));
    let remaining = duration;
    let productionChanged = false;
    while (remaining > 0) {
      let step = remaining;
      const scanPurchases = activeAutos.length > 0;
      if (scanPurchases) {
        let untilLoop = Infinity;
        for (const c of activeAutos) {
          if (c.automations.auto_loop) {
            untilLoop = Math.min(untilLoop, Math.max(TIME_EPSILON, LOOP_INTERVAL - c.loopTimer));
          }
        }
        step = Math.min(step, untilLoop, Math.max(TIME_EPSILON, AUTO_INTERVAL - state.autoTimer));
      }
      advanceProduction(step, opts);
      const changes = runAutomations(step, opts, advanceAutomationClock(step), scanPurchases);
      if (changes.purchased || changes.looped) productionChanged = true;
      remaining -= step;
    }

    if (productionChanged) refreshLayerRates();
  }

  function tickBulk(duration, opts) {
    const bulk = opts.bulk;
    const finalPlayTime = state.stats.playTimeSec + duration;
    const pending = [];
    for (const id of layerIds) {
      pending[id] = { elapsed: 0, ticks: 0, dt: 0, firstClick: AUTO_INTERVAL - state.autoTimer };
    }
    const buyers = [];
    const boosts = [];
    for (const { id, layer, sourceLayer } of civDefs) {
      const civ = state.civBlocks[id];
      if (!civ.unlocked) continue;
      const autos = civ.automations;
      if (autos.auto_unlock || autos.auto_expand || autos.auto_upgrade) buyers.push(sourceLayer, autos);
      if (civ.stacks === 0 && autos.auto_loop) boosts.push(layer, civ);
    }
    const minimumsByLayer = [];
    const nextPurchases = [];
    const purchaseEntries = [];
    const surges = [];
    bulk.pending = pending;
    bulk.minimumsByLayer = minimumsByLayer;
    bulk.surges = surges;
    bulk.gains = [];
    const scanPurchases = new Set();
    // A supplied Set can retain batches for observation after the tick.
    const reuseScan = Object.getPrototypeOf(Set.prototype) === Object.prototype;

    let elapsed = 0;
    let remaining = duration;
    let ticks = 0;
    while (remaining > 0) {
      const purchaseBatch = reuseScan ? scanPurchases : new Set();
      purchaseBatch.clear();
      let boostBoundary = Infinity;
      for (let i = 0; i < boosts.length; i += 2) {
        const layer = boosts[i], civ = boosts[i + 1];
        if (civ.stacks === 0) {
          const untilLoop = LOOP_INTERVAL - civ.loopTimer - (elapsed - pending[layer].elapsed);
          boostBoundary = Math.min(boostBoundary, Math.max(TIME_EPSILON, untilLoop));
        }
      }

      let step = Math.min(remaining, boostBoundary);
      const firstClick = Math.max(TIME_EPSILON, AUTO_INTERVAL - state.autoTimer);
      const last = Math.floor((state.autoTimer + step + TIME_EPSILON) / AUTO_INTERVAL) - 1;
      if (last >= 0) {
        let next = Infinity;
        for (let i = 0; i < buyers.length; i += 2) {
          const sourceLayer = buyers[i], autos = buyers[i + 1];
          let absolute = nextPurchases[sourceLayer];
          if (absolute === undefined) {
            let quotes = minimumsByLayer[sourceLayer];
            if (!quotes || quotes.dirty) {
              quotes = minimumsByLayer[sourceLayer] = getAutomationMinimums(sourceLayer, autos, quotes);
            }
            const clock = pending[sourceLayer];
            const pendingClicks = ticks - clock.ticks;
            // Forecast from this layer's last flush and cache on the shared click clock.
            absolute = nextPurchases[sourceLayer] = quotes.target ? clock.ticks +
              findPurchaseTick(sourceLayer, quotes, clock.firstClick, pendingClicks,
                pendingClicks + last, purchaseEntries) : Infinity;
          }
          const index = absolute - ticks;
          if (index > last) continue;
          if (index < next) {
            next = index;
            purchaseBatch.clear();
          }
          if (index === next) purchaseBatch.add(sourceLayer);
        }
        if (purchaseBatch.size) step = Math.min(step, firstClick + next * AUTO_INTERVAL);
      }

      const clicks = advanceAutomationClock(step);
      const startsBoost = step + TIME_EPSILON >= boostBoundary;
      const flushAll = startsBoost || step === remaining;
      const flushLayers = flushAll ? layerIds : purchaseBatch;

      // Offline purchases act on their own layer. Civ upgrades, convergence and
      // collapse are synchronous player actions, so all layers are settled before them.
      for (const id of flushLayers) {
        const clock = pending[id];
        clock.dt = (elapsed - clock.elapsed) + step;
        surges.length = 0;
        advanceLayerProduction(id, clock.dt, true, bulk, ticks - clock.ticks + clicks, clock.firstClick);
        for (const tracked of surges) paySurge(tracked);
      }

      runAutomations(step, opts, clicks, purchaseBatch, bulk, flushAll);
      elapsed += step;
      ticks += clicks;
      for (const id of flushLayers) {
        const clock = pending[id];
        clock.elapsed = elapsed;
        clock.ticks = ticks;
        clock.firstClick = AUTO_INTERVAL - state.autoTimer;
        nextPurchases[id] = undefined;
      }
      remaining -= step;
    }
    state.stats.playTimeSec = finalPlayTime;
    refreshLayerRates();
  }

  function refreshLayerRates() {
    for (const { id } of HB.LAYERS) {
      if (state.layers[id].unlocked) state.layers[id].ratePerSec = getLayerRates(id).totalRate;
    }
  }

  const surgeModels = new WeakMap();
  const surgeModelsByOdds = new Map();
  const trackedSurges = new WeakMap();

  // First checkpoint with a spread below 1e-13 and its exact recurrence offset.
  // Requests past that checkpoint need no finite recurrence work.
  const surgeLimits = {
    '0.15:0.3': [10112, -0.48847345193391734],
    '0.18:0.35': [64704, -0.5302579020444386],
    '0.2:0.25': [576, -0.4155124653739655],
    '0.2:0.3': [7648, -0.5024898143956558],
    '0.25:0.4': [800, -0.4814814814814636],
    '0.22:0.35': [53152, -0.5440007324554119],
    '0.25:0.45': [42208, -0.57448918865301],
    '0.28:0.45': [37472, -0.5888390262293394],
    '0.3:0.45': [34880, -0.5987503758895298]
  };

  function getSurgeModel(trait) {
    let model = surgeModels.get(trait);
    if (model) return model;
    const key = trait.chance + ':' + trait.refund;
    model = surgeModelsByOdds.get(key);
    if (!model) {
      // Current refunds are exact hundredths. Reduce to the smallest work unit for this trait.
      const refund = Math.round(trait.refund * 100);
      let divisor = 100, remainder = refund;
      while (remainder) [divisor, remainder] = [remainder, divisor % remainder];
      const unit = 100 / divisor;
      const assisted = unit - refund / divisor;
      const mean = unit - trait.chance * (unit - assisted);
      const known = surgeLimits[key];
      const limitAt = known?.[0] ?? Infinity;
      const limit = known?.[1] ?? null;
      model = { unit, assisted, mean, offsets: null, size: unit, chance: trait.chance, limitAt, limit, known };
      surgeModelsByOdds.set(key, model);
    }
    surgeModels.set(trait, model);
    return model;
  }

  const SURGE_WINDOW = 1024;

  function getSurgeOffset(model, work) {
    if (model.limit !== null && work >= model.limitAt) return model.limit;
    if (!model.known) return extendSurgeUntilConverged(model, work);
    const { unit, assisted, chance } = model;
    if (work < unit) return -work / model.mean;

    // A checkpoint holds only the last unit offsets, which are all the recurrence
    // needs to replay a window. Large, converged requests bypass both buffers.
    const offsets = model.offsets ??= new Float64Array(SURGE_WINDOW + unit);
    const target = Math.floor(work / SURGE_WINDOW) * SURGE_WINDOW;
    let base = Math.min(target, Math.floor(model.size / SURGE_WINDOW) * SURGE_WINDOW);
    let size = model.windowSize;
    if (base !== model.windowBase) {
      if (base === 0) {
        for (let i = 0; i < unit; i++) offsets[unit + i] = -i / model.mean;
        size = unit;
      } else {
        const checkpoint = (base / SURGE_WINDOW - 1) * unit;
        for (let i = 0; i < unit; i++) offsets[i] = model.checkpoints[checkpoint + i];
        size = base;
      }
    }
    const noRefund = 1 - chance;
    while (true) {
      const start = base - unit;
      const end = Math.min(work + 1, base + SURGE_WINDOW);
      for (let i = size - start; i < end - start; i++) {
        offsets[i] = noRefund * offsets[i - unit] + chance * offsets[i - assisted];
      }
      if (end > model.size) {
        if (end === base + SURGE_WINDOW) {
          const checkpoints = model.checkpoints ??= new Float64Array(Math.floor(model.limitAt / SURGE_WINDOW) * unit);
          const checkpoint = base / SURGE_WINDOW * unit;
          for (let i = 0; i < unit; i++) checkpoints[checkpoint + i] = offsets[SURGE_WINDOW + i];
        }
        model.size = end;
      }
      if (base === target) {
        model.windowBase = base;
        model.windowSize = Math.max(size, end);
        return offsets[work - start];
      }
      offsets.copyWithin(0, SURGE_WINDOW);
      base += SURGE_WINDOW;
      size = base;
    }
  }

  function extendSurgeUntilConverged(model, work) {
    // E[N(w)] - w/mean follows a bounded recurrence that converges to a constant.
    const { unit, assisted, chance } = model;
    let { offsets, size } = model;
    if (!offsets) {
      model.offsets = offsets = new Float64Array(64);
      for (let i = 0; i < unit; i++) offsets[i] = -i / model.mean;
    }
    const noRefund = 1 - chance;
    while (size <= work) {
      if (size === offsets.length) {
        const larger = new Float64Array(size * 2);
        larger.set(offsets);
        model.offsets = offsets = larger;
      }
      const checkpoint = Math.ceil(size / 32) * 32;
      const end = Math.min(checkpoint, work, offsets.length - 1);
      for (; size <= end; size++) {
        offsets[size] = noRefund * offsets[size - unit] + chance * offsets[size - assisted];
      }
      if (end !== checkpoint) continue;
      let min = offsets[end], max = min;
      for (let j = end - unit + 1; j < end; j++) {
        if (offsets[j] < min) min = offsets[j];
        if (offsets[j] > max) max = offsets[j];
      }
      if (max - min < 1e-13) {
        model.limit = offsets[end];
        model.limitAt = end;
        break;
      }
    }
    model.size = size;
    return work < size ? offsets[work] : model.limit;
  }

  function getSurgeExpectation(model, progress, expected = {}) {
    if (progress < 1 - TIME_EPSILON) {
      expected.completions = 0;
      expected.progress = progress;
    } else {
      const { unit, mean } = model;
      const work = Math.floor((progress + TIME_EPSILON) * unit);
      const offset = getSurgeOffset(model, work);
      expected.completions = work / mean + offset;
      expected.progress = Math.max(0, progress - work / unit - offset * mean / unit);
    }
    return expected;
  }

  function sameSurgeProduction(tracked, { cyc, baseY }) {
    return tracked && tracked.cyc === cyc && BN.cmp(tracked.baseY, baseY) === 0;
  }

  function getTrackedSurge(block) {
    const tracked = trackedSurges.get(block);
    return tracked && tracked.expected.progress + tracked.carry === block.progress ? tracked : null;
  }

  function surgeProgress(tracked, dt, clicks) {
    const work = tracked.time + dt + getClickAcceleration(tracked.def, tracked.clicks + clicks);
    return tracked.progress + tracked.carry + work / tracked.cyc;
  }

  function surgeIncome(trait, baseY, completions) {
    if (completions <= 0) return BN.from(0);
    // The expectation is calculated with floats. Remove their last-digit noise before crediting it as a decimal.
    const multiplier = completions * (1 + trait.chance * (trait.mult - 1));
    return BN.mul(baseY, BN.from(Number(multiplier.toPrecision(15))));
  }

  function pendingSurgeIncome(tracked) {
    return surgeIncome(tracked.def.trait, tracked.baseY, tracked.expected.completions - tracked.paid);
  }

  const surgeLedgerFields = ['currency', 'runEarned', 'totalEarned'];

  function matchesSurgeCredit(credit, layer) {
    return credit && credit.currency === layer.currency &&
      credit.runEarned === layer.runEarned && credit.totalEarned === layer.totalEarned;
  }

  function paySurge(tracked) {
    if (tracked.expected.completions === tracked.paid) return;
    const layer = state.layers[tracked.layerId];
    let credit = tracked.credit;
    if (!matchesSurgeCredit(credit, layer)) {
      // Reuse the ledger baseline while this surge is its only writer, so posting
      // the same work in many ticks rounds exactly like posting it once.
      credit = tracked.credit ??= { base: {} };
      credit.completed = tracked.paid;
      credit.base.currency = layer.currency;
      credit.base.runEarned = layer.runEarned;
      credit.base.totalEarned = layer.totalEarned;
    }
    const gained = surgeIncome(tracked.def.trait, tracked.baseY, tracked.expected.completions - credit.completed);
    const { currency, runEarned, totalEarned } = credit.base;
    layer.currency = credit.currency = BN.add(currency, gained);
    layer.runEarned = credit.runEarned = runEarned === currency ? layer.currency : BN.add(runEarned, gained);
    layer.totalEarned = credit.totalEarned = totalEarned === runEarned ? layer.runEarned : BN.add(totalEarned, gained);
    tracked.paid = tracked.expected.completions;
  }

  function advanceSurge(entry, dt, clicks = 0, bulk) {
    const { def, bState, cyc, baseY } = entry;
    let tracked = getTrackedSurge(bState);
    if (!sameSurgeProduction(tracked, entry)) {
      if (tracked) paySurge(tracked);
      tracked = { def, layerId: def.layer, cyc, baseY, progress: bState.progress, time: 0, clicks: 0, carry: 0, paid: 0 };
      trackedSurges.set(bState, tracked);
    }
    tracked.expected = getSurgeExpectation(entry.surge, surgeProgress(tracked, dt, clicks), tracked.expected);
    tracked.progress += tracked.carry;
    tracked.carry = 0;
    tracked.time += dt;
    tracked.clicks += clicks;
    bState.progress = tracked.expected.progress;
    if (bulk) bulk.surges.push(tracked);
    else paySurge(tracked);
  }

  function advanceBlockProduction(entry, progress, offline) {
    const { def, bState: block, baseY } = entry;
    const trait = def.trait;
    let tracked = trait?.type === 'surge' && getTrackedSurge(block);
    if (tracked && !sameSurgeProduction(tracked, entry)) {
      paySurge(tracked);
      trackedSurges.delete(block);
      tracked = null;
    }
    block.progress = tracked ? tracked.expected.progress + (tracked.carry + progress) : block.progress + progress;
    const completions = Math.floor(block.progress + TIME_EPSILON);
    if (tracked) {
      if (!completions) {
        // Realign only when online production actually completes an RNG cycle.
        tracked.carry += progress;
      } else {
        trackedSurges.delete(block);
      }
    }
    if (completions === 0) return;
    let multiplier = completions;
    let remaining = Math.max(0, block.progress - completions);
    let fxKind = 'auto';
    if (trait?.type === 'surge' && (offline || completions > 1)) {
      const expected = getSurgeExpectation(entry.surge ?? getSurgeModel(trait), block.progress);
      multiplier = expected.completions * (1 + trait.chance * (trait.mult - 1));
      remaining = expected.progress;
    } else if (trait?.type === 'crit' && (offline || completions > 1)) {
      multiplier *= getExpectedTraitMult(trait);
    } else if (trait && completions === 1) {
      if (trait.type === 'crit' && Math.random() < trait.chance) {
        multiplier = trait.mult;
        fxKind = 'crit';
      } else if (trait.type === 'surge' && Math.random() < trait.chance) {
        multiplier = trait.mult;
        remaining = Math.min(0.95, remaining + trait.refund);
        fxKind = 'surge';
      }
    }
    block.progress = remaining;
    const gained = multiplier === 1 ? baseY : BN.mul(baseY, BN.from(multiplier));
    addCurrency(def.layer, gained);
    if (!offline) emit('produce', { id: def.id, layer: def.layer, amount: gained, kind: fxKind });
  }

  function advanceProduction(dt, opts) {
    state.stats.playTimeSec += dt;
    const rates = {};
    for (const { id } of HB.LAYERS) rates[id] = advanceLayerProduction(id, dt, opts.offline);
    for (const { id } of HB.LAYERS) state.layers[id].ratePerSec = rates[id];
    if (!opts.offline) sampleIncomeHistory(dt, rates);
  }

  function advanceLayerProduction(layerId, clampedDt, offline, bulk = null, clicks = 0, firstClick = 0) {
    let production = BN.from(0);
    const plan = state.layers[layerId].unlocked ? getLayerTickPlan(layerId, !bulk) : null;
    const dirty = plan?.dirtyYields.size ? plan.dirtyYields : null;
    const autoClick = clicks > 0 && (plan?.autoClick ?? hasAutoClick(layerId));
    const autoClicks = autoClick ? clicks : 0;
    if (autoClick) {
      const origin = plan?.origin ?? getOriginIdOfLayer(layerId);
      if (dirty?.has(origin)) refreshPlanYield(plan, origin);
      production = getAutoClickIncome(origin, clicks, firstClick, plan);
    }
    if (!plan) {
      if (autoClick) addCurrency(layerId, production);
      return BN.from(0);
    }
    const rate = bulk ? null : getLayerRates(layerId, plan).totalRate;

    const gains = bulk ? bulk.gains : null;
    if (gains) gains.length = 0;
    const ce = plan.civEntry;
    if (ce) {
      const cState = ce.cState;
      const firstAt = (1 - cState.progress) * ce.cyc;
      cState.progress += clampedDt / ce.cyc;
      const completions = Math.floor(cState.progress + TIME_EPSILON);
      if (completions > 0) {
        cState.progress = Math.max(0, cState.progress - completions);
        const factors = bulk
          ? totalStackFactors(cState, completions, firstAt, ce.cyc, false) / civStackFactor(cState.stacks) : completions;
        if (bulk) {
          gains.push(ce.autoY, factors);
        } else {
          const gained = factors === 1 ? ce.autoY : BN.mul(ce.autoY, factors);
          addCurrency(layerId, gained);
          if (!offline) emit('produce', { id: plan.origin, layer: layerId, amount: gained, kind: 'auto' });
        }
      }
    }

    const entries = plan.entries;
    for (let i = 0; i < entries.length; i++) {
      const en = entries[i];
      if (offline && en.surge) {
        if (dirty?.has(en.def.id)) refreshPlanYield(plan, en.def.id);
        advanceSurge(en, clampedDt, autoClicks, bulk);
      } else {
        const work = clampedDt + en.clickAccel * autoClicks;
        const progress = work / en.cyc;
        if (bulk) {
          const elapsed = en.bState.progress + progress;
          const completed = Math.floor(elapsed + TIME_EPSILON);
          en.bState.progress = completed ? Math.max(0, elapsed - completed) : elapsed;
          if (completed) {
            if (dirty?.has(en.def.id)) refreshPlanYield(plan, en.def.id);
            gains.push(en.baseY, completed * en.expectedMult);
          }
        } else {
          advanceBlockProduction(en, progress, offline);
        }
      }
    }
    if (bulk) addCurrency(layerId, BN.sumProducts(production, gains));
    return rate;
  }

  // 60-second ring buffer for live waveform chart
  let incomeHistory = { 1: [], 2: [], 3: [], 4: [] };
  let historySampleTimer = 0;

  function sampleIncomeHistory(dt, rates) {
    historySampleTimer += dt;
    if (historySampleTimer < 1.0) return;
    historySampleTimer -= 1.0;
    if (historySampleTimer > 1.0) historySampleTimer = 0;

    for (const l of HB.LAYERS) {
      if (!state.layers[l.id].unlocked) continue;
      const r = rates[l.id];
      const logVal = BN.isZero(r) ? 0 : Math.max(0, BN.log10(BN.add(r, BN.from(1))));
      const arr = incomeHistory[l.id];
      arr.push({ logVal, rate: BN.clone(r) });
      if (arr.length > 60) arr.shift();
    }
  }

  function getLayerIncomeBreakdown(layerId) {
    const lState = state.layers[layerId];
    const { mods, rateById, totalRate } = getLayerRates(layerId);
    const compressedBoost = getCompressedBoost(layerId);
    const items = [];

    // Check compressed origin block in this layer
    for (const cid of Object.keys(HB.CIV_BLOCKS)) {
      const cDef = HB.CIV_BLOCKS[cid];
      const cState = state.civBlocks[cid];
      if (cDef.layer === layerId && cState.unlocked) {
        items.push({
          id: cid,
          name: cDef.name,
          icon: cDef.icon,
          isCiv: true,
          count: cState.stacks,
          level: cState.level,
          rate: rateById[cid] || BN.from(0)
        });
      }
    }

    // Check normal blocks in this layer
    const layerBlocks = getLayerBlocks(layerId);
    for (let i = 0; i < layerBlocks.length; i++) {
      const def = layerBlocks[i];
      const bState = state.blocks[def.id];
      const rate = rateById[def.id];
      if (!bState.unlocked || !rate) continue;

      const eff = getEffectiveBlockStats(def.id);
      items.push({
        id: def.id,
        name: def.name,
        icon: def.icon,
        isCiv: false,
        count: eff.effCount,
        level: eff.effLevel,
        rate
      });
    }

    for (const it of items) {
      if (BN.isZero(totalRate)) {
        it.pct = 0;
      } else {
        const ratio = BN.toNumber(BN.div(it.rate, totalRate));
        it.pct = Number.isFinite(ratio) ? Math.max(0, Math.min(100, ratio * 100)) : 0;
      }
    }

    items.sort((a, b) => BN.cmp(b.rate, a.rate));

    return {
      totalRate,
      perMin: BN.mul(totalRate, BN.from(60)),
      runEarned: lState.runEarned,
      totalEarned: lState.totalEarned,
      mods: {
        prodMult: mods.prodMult,
        speedMult: mods.speedMult,
        auraMult: mods.auraMult,
        msLayerMult: mods.msLayerMult,
        totalMilestones: mods.totalMilestones,
        compressedBoost
      },
      history: incomeHistory[layerId] || [],
      items
    };
  }

  function getChainEdgePercent(sourceId, targetId) {
    const source = getBlockDef(sourceId);
    const target = getBlockDef(targetId);
    if (!source || !target?.parents.includes(sourceId)) return 0;
    const { effCount, effLevel } = getEffectiveBlockStats(sourceId);
    return (Math.max(0, effCount - 1) * PARENT_PER_COUNT_PERCENT +
      Math.floor(effLevel / 5) * PARENT_PER_5_LV_PERCENT) * getConvergenceBonuses(target.layer).chainMult;
  }

  function getAuraContribution(trait, count) {
    if (count <= 0) return 0;
    if (trait.type === 'global_speed') return trait.val * (1 + 0.45 * Math.log2(count));
    const weight = trait.mode === 'mul' ? trait.val - 1 : trait.val;
    return weight * (1 + 0.5 * Math.log2(count));
  }

  function getLayerAuraBreakdown(layerId) {
    const production = [];
    const speed = [];
    let nearest = null;
    const conv = getConvergenceBonuses(layerId);
    for (const def of getLayerBlocks(layerId)) {
      const { id, name, trait } = def;
      const { unlocked, count } = state.blocks[id];
      const { effCount, effLevel } = getEffectiveBlockStats(id);
      if (trait?.type === 'global_mult' || trait?.type === 'global_speed') {
        const current = getAuraContribution(trait, effCount);
        const next = getAuraContribution(trait, unlocked ? effCount + 1 : 1 + conv.freeCount);
        const entries = trait.type === 'global_speed' ? speed : production;
        entries.push({ id, name, unlocked, expansions: Math.max(0, count - 1), current, delta: next - current });
      }
      if (!unlocked) continue;
      const level = getNextLevelMilestone(id);
      if (level != null && (!nearest || level - effLevel < nearest.remaining)) {
        nearest = { id, name, level, remaining: level - effLevel };
      }
    }
    const mods = getCachedMods(layerId);
    return {
      production, speed, nearest,
      speedPool: Math.min(3, 1 + speed.reduce((sum, item) => sum + item.current, 0)),
      milestoneCount: mods.totalMilestones,
      milestonePercent: mods.totalMilestones * MS_LAYER_BONUS_PERCENT
    };
  }

  function getBlockYieldBreakdown(id) {
    const civ = HB.CIV_BLOCKS[id];
    if (civ) {
      const block = state.civBlocks[id];
      const mods = getCachedMods(civ.layer);
      return {
        stacks: 1 + (Math.max(1, block.stacks - 9) - 1) * 0.25,
        automatic: 1 + block.level * 0.5,
        production: mods.prodMult,
        speed: mods.speedMult
      };
    }
    const def = getBlockDef(id);
    if (!def) return null;
    const eff = getEffectiveBlockStats(id);
    const synergy = def.trait?.type === 'synergy' ? def.trait : null;
    const mods = getCachedMods(def.layer);
    return {
      ...eff,
      parent: 1 + getParentChainBonus(id),
      milestone: getMilestoneMultiplier(state.blocks[id], eff.effCount, eff.effLevel),
      synergy: synergy ? 1 + synergy.perCount * getEffectiveBlockStats(synergy.target).effCount : 1,
      trait: getExpectedTraitMult(def.trait),
      production: mods.prodMult,
      speed: mods.speedMult
    };
  }

  function getPurchasePreview(id, action, levels = 1) {
    const def = getBlockDef(id);
    const civ = HB.CIV_BLOCKS[id];
    if ((!def && !civ) || levels <= 0) return null;
    const layerId = (def || civ).layer;
    const plan = getLayerRates(layerId);
    if (civ) {
      const core = state.civBlocks[id];
      if (core.techLevel < 10 || action !== 'upgrade') return null;
      const { stacks, production } = getBlockYieldBreakdown(id);
      const factor = BN.mul(production, BN.from(stacks * levels));
      const extra = civ.baseAuto * 0.5 / getBlockCycle(id, plan.mods) + (plan.autoClick ? 1 / AUTO_INTERVAL : 0);
      return { rate: BN.mul(factor, BN.from(extra)), perClick: factor };
    }

    const block = state.blocks[id];
    if (action === 'expand' && block.count >= Number.MAX_SAFE_INTEGER) return null;
    const projected = { ...block, unlocked: true,
      count: block.count + (action === 'upgrade' ? 0 : 1),
      level: block.level + (action === 'upgrade' ? levels : 0) };
    const future = getLayerModifiers(layerId, { ...state, blocks: { ...state.blocks, [id]: projected } });
    const conv = getConvergenceBonuses(layerId);
    const count = projected.count + (id === 'b001' ? 0 : conv.freeCount);
    const level = projected.level + conv.freeLevel;
    const detail = getBlockYieldBreakdown(id);
    const base = BN.add(BN.from(def.baseYield), BN.mul(BN.from(def.upgradeDelta), BN.from(level)));
    const factor = count * getMilestoneMultiplier(projected, count, level) * detail.parent * detail.synergy;
    const yieldAmount = BN.mul(BN.mul(base, BN.from(factor)), future.prodMult);
    const cycle = getBlockCycle(id, future);
    const clickRate = plan.autoClick ? 1 / AUTO_INTERVAL : 0;
    const frequency = cycle > 0 ? detail.trait * (1 + getClickAcceleration(def, 1) * clickRate) / cycle : clickRate;
    return {
      rate: BN.sub(BN.mul(yieldAmount, BN.from(frequency)), plan.rateById[id] || BN.from(0)),
      perClick: cycle === 0 ? BN.sub(yieldAmount, getBlockYield(id, plan.mods)) : null,
      auraPoints: 100 * BN.toNumber(BN.sub(future.auraMult, plan.mods.auraMult)),
      speed: future.speedMult - plan.mods.speedMult,
      milestonePoints: (future.totalMilestones - plan.mods.totalMilestones) * MS_LAYER_BONUS_PERCENT
    };
  }

  const SAVE_STORE = 'saves';
  let storageDatabase;
  let storageSnapshot = null;
  let corruptSnapshot = null;
  let saveStatus = 'pending';
  let persistQueue = Promise.resolve();
  let benchmarkMode = false;

  function getSaveStatus() { return saveStatus; }
  function getCorruptSave() { return corruptSnapshot?.raw ?? null; }

  function openSaveDatabase() {
    storageDatabase ??= new Promise((resolve, reject) => {
      const request = global.indexedDB.open(SAVE_KEY, 1);
      let blocked = false;
      request.onupgradeneeded = () => request.result.createObjectStore(SAVE_STORE);
      request.onblocked = () => {
        blocked = true;
        reject(new Error('Save database blocked'));
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) {
          db.close();
          return;
        }
        db.onversionchange = () => {
          db.close();
          storageDatabase = undefined;
        };
        resolve(db);
      };
    });
    return storageDatabase;
  }

  function readStorageSnapshot(record) {
    if (record !== undefined) {
      const raw = typeof record?.raw === 'string' ? record.raw : JSON.stringify(record);
      const epoch = record?.epoch ?? '0';
      return { raw, rev: isCounter(record?.rev) ? record.rev : null, epoch: isEpoch(epoch) ? epoch : null,
        legacy: false, legacyPending: record?.legacyPending === true };
    }
    try {
      return readBackup();
    } catch {
      return { raw: null, rev: null, epoch: '0', legacy: true, backupUnreadable: true };
    }
  }

  function isEpoch(value) {
    return typeof value === 'string' && /^(?:0|[1-9]\d*)$/.test(value);
  }

  function readBackup() {
    const raw = global.localStorage?.getItem(SAVE_KEY) ?? null;
    try {
      const record = JSON.parse(raw);
      if (typeof record?.raw === 'string' && isCounter(record.rev) && isEpoch(record.epoch)) {
        return { raw: record.raw, rev: record.rev, epoch: record.epoch, legacy: true };
      }
    } catch { /* Preserve a broken legacy save for export. */ }
    return { raw, rev: null, epoch: '0', legacy: true };
  }

  function checkPendingBackup(primary) {
    try {
      const backup = readBackup();
      const matched = backup.raw === primary.raw && backup.rev === primary.rev && backup.epoch === primary.epoch;
      return { backup, matched, conflict: backup.raw !== null && !matched };
    } catch {
      return null;
    }
  }

  function updateBackup(written, checkedBackup) {
    try {
      const backup = checkedBackup ?? readBackup();
      if (backup.rev !== null && (BigInt(backup.epoch) > BigInt(written.epoch) ||
          (backup.epoch === written.epoch && (backup.rev > written.rev ||
            (backup.rev === written.rev && backup.raw === written.raw))))) return;
      try {
        global.localStorage?.setItem(SAVE_KEY, JSON.stringify({ raw: written.raw, rev: written.rev, epoch: written.epoch }));
      } catch {
        // If the new backup cannot fit, prevent fallback to a superseded revision.
        global.localStorage?.removeItem(SAVE_KEY);
      }
    } catch { /* IndexedDB already committed and remains authoritative. */ }
  }

  async function withSaveTransaction(mode, action, signal) {
    signal?.throwIfAborted();
    const db = await openSaveDatabase();
    signal?.throwIfAborted();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(SAVE_STORE, mode);
      const store = tx.objectStore(SAVE_STORE);
      const request = store.get(SAVE_KEY);
      let result, error;
      const abort = () => {
        try { tx.abort(); } catch { /* The transaction has already finished. */ }
      };
      tx.oncomplete = () => {
        signal?.removeEventListener('abort', abort);
        resolve(result);
      };
      tx.onabort = () => {
        signal?.removeEventListener('abort', abort);
        reject(error || tx.error || new DOMException('Save cancelled', 'AbortError'));
      };
      signal?.addEventListener('abort', abort, { once: true });
      request.onsuccess = () => {
        try {
          signal?.throwIfAborted();
          result = action(readStorageSnapshot(request.result), store);
        } catch (err) {
          error = err;
          abort();
        }
      };
    });
  }

  function sameSnapshot(a, b) {
    return a.legacy === b.legacy && a.epoch === b.epoch && Object.is(a.rev, b.rev) && a.raw === b.raw;
  }

  function exportSave() {
    const json = serializeSave(state, Date.now());
    try {
      return btoa(unescape(encodeURIComponent(json)));
    } catch (e) {
      return json;
    }
  }

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function isCounter(value) {
    return Number.isSafeInteger(value) && value >= 0;
  }

  function isNonnegative(value) {
    return Number.isFinite(value) && value >= 0;
  }

  function readSavedAmount(value) {
    const validParts = isRecord(value) && Number.isFinite(value.m) && Number.isInteger(value.e) &&
      ((value.m === 0 && value.e === 0) ||
       (value.m >= 1 && value.m < 10 && value.e >= -300 && value.e <= 1e9));
    if (validParts) {
      if (Object.hasOwn(value, 'd') || Object.hasOwn(value, 's')) {
        if (Object.hasOwn(value, 'i') || Object.hasOwn(value, 'x') || Object.hasOwn(value, 'n')) {
          throw new Error('Conflicting exact save amount');
        }
        const amount = BN.from(value);
        if (amount.d !== undefined && amount.d === value.d && amount.s === value.s) return amount;
        throw new Error('Invalid exact save amount');
      }
      const amount = BN.from(value);
      if (Object.hasOwn(value, 'x') || Object.hasOwn(value, 'n')) {
        if (!Object.hasOwn(value, 'i') && amount.x === value.x && amount.n === value.n &&
            (amount.x !== undefined || amount.n !== undefined)) return amount;
        throw new Error('Invalid exact save amount');
      }
      if (!Object.hasOwn(value, 'i')) return amount;
      const exact = isCounter(value.i) ? BN.from(value.i) : null;
      if (exact && exact.m === value.m && exact.e === value.e) return exact;
      throw new Error('Invalid exact save amount');
    }
    if (isNonnegative(value)) {
      const amount = BN.from(value);
      if (value === 0 || !BN.isZero(amount)) return amount;
    }
    if (typeof value === 'string') {
      const decimal = /^\+?(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(value);
      if (decimal && (decimal[1] || decimal[2])) {
        const digits = decimal[1] + (decimal[2] ?? '');
        const first = digits.search(/[1-9]/);
        const exponent = Number(decimal[3] ?? 0);
        const normalizedExponent = decimal[1].length - first - 1 + exponent;
        if (Number.isFinite(exponent) && (first === -1 || (normalizedExponent >= -300 && normalizedExponent <= 1e9))) {
          const amount = BN.from(value);
          if (first === -1 || !BN.isZero(amount)) return amount;
        }
      }
    }
    throw new Error('Invalid save amount');
  }

  function readSavedSurge(def, block, layer, saved, cycle) {
    if (def.trait?.type !== 'surge' || !block.unlocked || !isRecord(saved) ||
        saved.cyc !== cycle ||
        !isNonnegative(saved.progress) || !isNonnegative(saved.time) || !isCounter(saved.clicks) ||
        !isNonnegative(saved.carry) || saved.carry >= 1 || saved.carry > block.progress) return false;
    const baseY = readSavedAmount(saved.baseY);
    if (BN.isZero(baseY)) return false;
    const { cyc, progress, time, clicks, carry } = saved;
    const tracked = { def, layerId: def.layer, cyc, baseY, progress, time, clicks, carry: 0 };
    const work = surgeProgress(tracked, 0, 0);
    if (!isCounter(Math.floor(work * 100))) return false;
    const expected = getSurgeExpectation(getSurgeModel(def.trait), work);
    if (expected.progress + carry !== block.progress) return false;
    tracked.carry = carry;
    tracked.expected = expected;
    tracked.paid = expected.completions;
    if (Object.hasOwn(saved, 'credit')) {
      const credit = saved.credit;
      if (!isRecord(credit) || !isNonnegative(credit.completed) || credit.completed > tracked.paid) return false;
      const gained = surgeIncome(def.trait, baseY, tracked.paid - credit.completed);
      const restored = { completed: credit.completed, base: {} };
      for (const field of surgeLedgerFields) {
        const base = readSavedAmount(credit[field]);
        if (BN.cmp(BN.add(base, gained), layer[field]) !== 0) return false;
        restored[field] = layer[field];
        restored.base[field] = base;
      }
      tracked.credit = restored;
    }
    trackedSurges.set(block, tracked);
    return true;
  }

  function readSave(parsed) {
    if (!isRecord(parsed) || parsed.version !== 1 ||
        !isCounter(parsed.lastSaveTime) || parsed.lastSaveTime === 0 ||
        (Object.hasOwn(parsed, 'saveRev') && !isCounter(parsed.saveRev)) ||
        !isRecord(parsed.discovered) || parsed.discovered.b001 !== true || !isRecord(parsed.stats) ||
        !isRecord(parsed.layers) || !isRecord(parsed.blocks) || !isRecord(parsed.civBlocks)) return null;
    if (!isCounter(parsed.stats.totalClicks) || !isCounter(parsed.stats.totalCollapses) ||
        !isNonnegative(parsed.stats.playTimeSec)) return null;

    const fresh = createInitialState();
    fresh.saveRev = parsed.saveRev ?? 0;
    if (Object.hasOwn(parsed, 'autoTimer')) {
      if (!isNonnegative(parsed.autoTimer) || parsed.autoTimer >= AUTO_INTERVAL) return null;
      fresh.autoTimer = parsed.autoTimer;
    }
    fresh.lastSaveTime = parsed.lastSaveTime;
    fresh.stats.totalClicks = parsed.stats.totalClicks;
    fresh.stats.totalCollapses = parsed.stats.totalCollapses;
    fresh.stats.playTimeSec = parsed.stats.playTimeSec;
    for (const [id, discovered] of Object.entries(parsed.discovered)) {
      if (!Object.hasOwn(HB.BLOCKS, id) || typeof discovered !== 'boolean') return null;
      fresh.discovered[id] = discovered;
    }
    for (const l of HB.LAYERS) {
      const src = parsed.layers[l.id];
      if (!isRecord(src) || typeof src.unlocked !== 'boolean' || !isCounter(src.collapseCount) ||
          (l.id === 1 && !src.unlocked)) return null;
      fresh.layers[l.id].unlocked = src.unlocked;
      fresh.layers[l.id].currency = readSavedAmount(src.currency);
      fresh.layers[l.id].runEarned = readSavedAmount(src.runEarned);
      fresh.layers[l.id].totalEarned = readSavedAmount(src.totalEarned);
      fresh.layers[l.id].collapseCount = src.collapseCount;
      if (Object.hasOwn(src, 'ratePerSec')) readSavedAmount(src.ratePerSec);
    }

    for (const b of HB.BLOCK_LIST) {
      const src = parsed.blocks[b.id];
      if (!isRecord(src) || typeof src.unlocked !== 'boolean' || !isCounter(src.count) ||
          !isCounter(src.level) || !isNonnegative(src.progress) || src.progress > 50 ||
          src.unlocked !== (src.count > 0) || (b.id === 'b001' && !src.unlocked)) return null;
      fresh.blocks[b.id] = { unlocked: src.unlocked, count: src.count, level: src.level, progress: src.progress };
    }

    for (const cid of Object.keys(HB.CIV_BLOCKS)) {
      const src = parsed.civBlocks[cid];
      if (!isRecord(src) || typeof src.unlocked !== 'boolean' || !isCounter(src.stacks) ||
          !isCounter(src.level) || !isNonnegative(src.progress) || src.progress >= 1) return null;
      // Early version 1 saves derived convergence tech from their stack count.
      const techLevel = Object.hasOwn(src, 'techLevel') ? src.techLevel : Math.min(10, src.stacks);
      const loopTimer = Object.hasOwn(src, 'loopTimer') ? src.loopTimer : 0;
      if (!isCounter(techLevel) || techLevel > 10 || !isNonnegative(loopTimer) || loopTimer >= LOOP_INTERVAL) return null;
      const automations = fresh.civBlocks[cid].automations;
      if (Object.hasOwn(src, 'automations')) {
        if (!isRecord(src.automations)) return null;
        for (const [key, enabled] of Object.entries(src.automations)) {
          if (!Object.hasOwn(automations, key) || typeof enabled !== 'boolean') return null;
          automations[key] = enabled;
        }
      }
      for (const tech of getConvergenceTechList(cid).slice(0, techLevel)) {
        if (tech.grantAuto) automations[tech.grantAuto] = true;
      }
      fresh.civBlocks[cid] = { unlocked: src.unlocked, stacks: src.stacks, techLevel,
        level: src.level, progress: src.progress, automations, loopTimer };
    }

    const saveMods = {};
    for (const b of HB.BLOCK_LIST) {
      const src = parsed.blocks[b.id];
      if (!Object.hasOwn(src, 'surge')) continue;
      const mods = saveMods[b.layer] ??= getLayerModifiers(b.layer, fresh);
      if (!readSavedSurge(b, fresh.blocks[b.id], fresh.layers[b.layer], src.surge, getBlockCycle(b.id, mods))) return null;
    }

    const { activeLayer, selectedId, buyAmount } = parsed;
    if (!isCounter(activeLayer) || !fresh.layers[activeLayer]?.unlocked ||
        typeof selectedId !== 'string' ||
        (!Object.hasOwn(HB.BLOCKS, selectedId) && !Object.hasOwn(HB.CIV_BLOCKS, selectedId)) ||
        (buyAmount !== 1 && buyAmount !== 10 && buyAmount !== 'max' && buyAmount !== 'milestone')) return null;
    fresh.activeLayer = activeLayer;
    fresh.selectedId = selectedId;
    fresh.buyAmount = isBuyAmountUnlocked(buyAmount, fresh) ? buyAmount : 1;
    return fresh;
  }

  function enqueuePersistence(action) {
    const result = persistQueue.then(action);
    persistQueue = result.catch(() => {});
    return result;
  }

  function checkForSaveConflict() {
    return enqueuePersistence(readSaveConflict);
  }

  async function readSaveConflict() {
    const expected = corruptSnapshot || storageSnapshot;
    if (!expected || saveStatus === 'memory' || saveStatus === 'conflict') return saveStatus;
    try {
      const actual = await withSaveTransaction('readonly', snapshot => snapshot);
      if (actual.backupUnreadable && expected.raw !== null) return saveStatus;
      if (expected === (corruptSnapshot || storageSnapshot) && (!sameSnapshot(actual, expected) ||
          (actual.legacyPending && checkPendingBackup(actual)?.conflict))) saveStatus = 'conflict';
    } catch { /* The next save will report any write failure. */ }
    return saveStatus;
  }

  function serializeSave(candidate, now) {
    const blocks = { ...candidate.blocks };
    for (const def of HB.BLOCK_LIST) {
      if (def.trait?.type !== 'surge') continue;
      const block = blocks[def.id];
      const tracked = block.unlocked && getTrackedSurge(block);
      if (!tracked || tracked.paid !== tracked.expected.completions) continue;
      if (candidate === state && !sameSurgeProduction(tracked, { cyc: getBlockCycle(def.id), baseY: getBlockYield(def.id) })) {
        trackedSurges.delete(block);
        continue;
      }
      const { cyc, baseY, progress, time, clicks, carry } = tracked;
      const surge = { cyc, baseY, progress, time, clicks, carry };
      const credit = tracked.credit;
      if (matchesSurgeCredit(credit, candidate.layers[def.layer])) {
        surge.credit = { completed: credit.completed, ...credit.base };
      }
      blocks[def.id] = { ...block, surge };
    }
    return JSON.stringify({ ...candidate, blocks, lastSaveTime: now });
  }

  function freezeSave(candidate, now) {
    return JSON.parse(serializeSave(candidate, now));
  }

  function persistState(candidate, { now = Date.now(), reset = false, newGeneration = false, signal } = {}) {
    if (benchmarkMode || signal?.aborted) return Promise.resolve('cancelled');
    const frozen = freezeSave(candidate, now);
    return enqueuePersistence(async () => {
      const status = await commitState(candidate, frozen, { now, reset, newGeneration, signal });
      if (reset && (status === 'ok' || status === 'memory') && !benchmarkMode && !signal?.aborted) {
        candidate.lastSaveTime = now;
        corruptSnapshot = null;
        replaceState(candidate);
      }
      return status;
    });
  }

  async function commitState(candidate, frozen, { now, reset, newGeneration, signal }) {
    if (benchmarkMode || signal?.aborted || (!reset && candidate !== state)) return 'cancelled';
    if (saveStatus === 'memory' || saveStatus === 'conflict') return saveStatus;
    if (corruptSnapshot && !reset) return 'corrupt';
    const expected = (reset && corruptSnapshot) || storageSnapshot;
    if (!expected) return 'failed';
    let written;
    try {
      const result = await withSaveTransaction('readwrite', (actual, store) => {
        if (benchmarkMode) return 'cancelled';
        if (actual.backupUnreadable && expected.raw !== null) return 'failed';
        if (!sameSnapshot(actual, expected)) return 'conflict';
        const pending = actual.legacyPending ? checkPendingBackup(actual) : null;
        if (pending?.conflict) return 'conflict';
        const legacyPending = !!(actual.backupUnreadable || (actual.legacyPending && !pending?.matched));
        const localRev = actual.rev ?? expected.localRev ?? 0;
        const renew = newGeneration || (reset && (corruptSnapshot || localRev === Number.MAX_SAFE_INTEGER));
        let epoch = actual.epoch ?? '0';
        if (renew) {
          let latest = BigInt(epoch);
          try {
            const backupEpoch = BigInt(readBackup().epoch);
            if (backupEpoch > latest) latest = backupEpoch;
          } catch { /* The database generation still protects the reset. */ }
          epoch = (latest + 1n).toString();
        }
        const rev = renew ? 1 : (isCounter(localRev) ? localRev : 0) + 1;
        if (!isCounter(rev)) return 'revision';
        const raw = JSON.stringify({ ...frozen, saveRev: rev });
        store.put({ raw, rev, epoch, legacyPending }, SAVE_KEY);
        written = { raw, rev, epoch, legacy: false, legacyPending };
        return 'ok';
      }, signal);
      if (result !== 'ok') {
        if (result !== 'cancelled' && (!corruptSnapshot || result === 'conflict')) saveStatus = result;
        return result;
      }
      storageSnapshot = written;
      corruptSnapshot = null;
      saveStatus = 'ok';
      candidate.lastSaveTime = now;
      candidate.saveRev = written.rev;
      // Serialize the mirror with IndexedDB writers across pages, even without Web Locks.
      const mirror = await withSaveTransaction('readwrite', (actual, store) => {
        if (actual.rev === null || !isEpoch(actual.epoch)) return;
        if (actual.legacyPending) {
          const pending = checkPendingBackup(actual);
          if (!pending) return;
          if (pending.conflict) return 'conflict';
          updateBackup(actual, pending.backup);
          store.put({ raw: actual.raw, rev: actual.rev, epoch: actual.epoch, legacyPending: false }, SAVE_KEY);
        } else {
          updateBackup(actual);
        }
      }).catch(() => {
        if (!written.legacyPending) updateBackup(written);
      });
      if (mirror === 'conflict') return saveStatus = 'conflict';
      return 'ok';
    } catch (err) {
      if (signal?.aborted) return 'cancelled';
      const result = err?.name === 'QuotaExceededError' ? 'quota' : 'failed';
      if (!corruptSnapshot) saveStatus = result;
      return result;
    }
  }

  function saveToStorage(signal) {
    return persistState(state, { signal });
  }

  function simulateElapsed(elapsedSec) {
    return advanceElapsed(elapsedSec, { offline: true });
  }

  function advanceElapsed(elapsedSec, opts) {
    const clamped = Math.min(MAX_OFFLINE_SEC, Math.max(0, Number(elapsedSec) || 0));
    if (clamped <= 0) return 0;
    if (opts.offline) {
      tick(clamped, { ...opts, bulk: {} });
      return clamped;
    }
    const steps = Math.min(360, Math.max(1, Math.ceil(clamped / OFFLINE_STEP_SEC)));
    const stepDt = clamped / steps;
    const options = { ...opts, bulk: clamped > OFFLINE_STEP_SEC ? {} : null };
    for (let i = 0; i < steps; i++) tick(stepDt, options);
    return clamped;
  }

  function settleLoadedSave(fresh, now) {
    const previousState = state;
    state = fresh;
    invalidateMods();
    try {
      const elapsedSec = Math.min(MAX_OFFLINE_SEC, Math.max(0, (now - fresh.lastSaveTime) / 1000));
      if (elapsedSec === 0) {
        refreshLayerRates();
        return null;
      }
      if (elapsedSec < 5) {
        simulateElapsed(elapsedSec);
        return null;
      }
      const before = HB.LAYERS.map(l => fresh.layers[l.id].totalEarned);
      simulateElapsed(elapsedSec);
      const gained = {};
      HB.LAYERS.forEach((l, i) => {
        gained[l.id] = BN.sub(fresh.layers[l.id].totalEarned, before[i]);
      });
      return { elapsedSec, gained };
    } finally {
      state = previousState;
      invalidateMods();
    }
  }

  function replaceState(fresh) {
    state = fresh;
    incomeHistory = { 1: [], 2: [], 3: [], 4: [] };
    historySampleTimer = 0;
    invalidateMods();
  }

  function beginBenchmark() {
    benchmarkMode = true;
    const blocks = HB.BLOCK_LIST.map((block, index) => ({
      ...block, layer: 1, gx: index % 12, gy: Math.floor(index / 12) - 4
    }));
    benchmarkBlocks = Object.fromEntries(blocks.map(block => [block.id, block]));
    benchmarkLayerBlocks = { 1: blocks, 2: [], 3: [], 4: [] };
    replaceState(createInitialState());
    return state;
  }

  async function importSave(str, signal) {
    if (signal?.aborted) return { status: 'cancelled' };
    if (typeof str !== 'string' || !str.trim()) return { status: 'invalid' };
    let fresh;
    try {
      const trimmed = str.trim();
      const json = trimmed.startsWith('{') ? trimmed : decodeURIComponent(escape(atob(trimmed)));
      fresh = readSave(JSON.parse(json));
    } catch { /* Invalid import. */ }
    if (!fresh) return { status: 'invalid' };
    const now = Date.now();
    const report = settleLoadedSave(fresh, now);
    fresh.saveRev = 0;
    const status = await persistState(fresh, { now, reset: true, signal });
    return { status, report };
  }

  function loadFromStorage(options = {}) {
    return enqueuePersistence(() => loadSave(options));
  }

  async function loadSave({ memoryOnly = false, signal }) {
    if (benchmarkMode || signal?.aborted) return null;
    let snapshot;
    try {
      snapshot = await withSaveTransaction('readonly', current => current, signal);
    } catch {
      if (benchmarkMode || signal?.aborted) return null;
      memoryOnly = true;
      try {
        snapshot = readBackup();
      } catch {
        saveStatus = 'memory';
        return null;
      }
    }
    if (benchmarkMode || signal?.aborted) return null;
    storageSnapshot = null;
    corruptSnapshot = null;
    if (snapshot.legacy && snapshot.raw === null) {
      storageSnapshot = snapshot;
      saveStatus = memoryOnly ? 'memory' : 'empty';
      return null;
    }

    let fresh, report;
    const now = Date.now();
    try {
      fresh = readSave(JSON.parse(snapshot.raw));
      if (fresh && ((!snapshot.legacy && !isCounter(snapshot.rev)) || !isEpoch(snapshot.epoch) ||
          (snapshot.rev !== null && fresh.saveRev !== snapshot.rev))) fresh = null;
      if (fresh) report = settleLoadedSave(fresh, now);
    } catch {
      fresh = null;
    }
    if (!fresh) {
      corruptSnapshot = snapshot;
      saveStatus = memoryOnly ? 'memory' : 'corrupt';
      return null;
    }
    snapshot.localRev = fresh.saveRev;
    storageSnapshot = snapshot;
    saveStatus = memoryOnly ? 'memory' : 'ok';
    replaceState(fresh);
    if (report && !memoryOnly) await commitState(fresh, freezeSave(fresh, now), { now, signal });
    return report;
  }

  function hardReset(signal) {
    return persistState(createInitialState(), { reset: true, newGeneration: true, signal });
  }

  HB.Engine = {
    saveKey: SAVE_KEY,
    getState,
    beginBenchmark,
    getBlockDef,
    getLayerBlocks,
    getLayerDef,
    getCivBlockForLayer,
    getOriginIdOfLayer,
    isNodeUnlocked,
    isBlockVisible,
    canUnlockBlock,
    getConvergenceBonuses,
    getEffectiveBlockStats,
    getBlockUnlockCost,
    getExpandCost,
    getUpgradeCost,
    isBuyAmountUnlocked,
    getNextLevelMilestone,
    LEVEL_MILESTONES,
    getBlockMilestoneCount,
    getMilestoneMultiplier,
    getParentChainBonus,
    getExpectedTraitMult,
    getCompressedBoost,
    invalidateMods,
    getLayerModifiers,
    getCachedMods,
    getBlockYield,
    getBlockIncomeRate: id => {
      const def = HB.CIV_BLOCKS[id] || getBlockDef(id);
      return def ? getLayerRates(def.layer).rateById[id] || BN.from(0) : BN.from(0);
    },
    getBlockCycle,
    getDiscoveredCount,
    getLayerIncomeBreakdown,
    getLayerIncomeRate: layerId => getLayerRates(layerId).totalRate,
    getLayerAuraBreakdown,
    getChainEdgePercent,
    getBlockYieldBreakdown,
    getPurchasePreview,
    canReachLockedBlock: id => !!getBlockDef(id) && canReachLockedBlock(getBlockDef(id)),
    clickBlock,
    unlockOrExpandBlock,
    upgradeBlock,
    getConvergenceTechList,
    getIterTechPreview,
    canBuyConvergenceTech,
    buyConvergenceTech,
    canCollapse,
    getCollapseProgress,
    doCollapse,
    tick,
    simulateElapsed,
    on,
    exportSave,
    importSave,
    saveToStorage,
    getSaveStatus,
    getCorruptSave,
    checkForSaveConflict,
    loadFromStorage,
    hardReset
  };
})(typeof window !== 'undefined' ? window : globalThis);
