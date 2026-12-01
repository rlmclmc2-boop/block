(function (global) {
  'use strict';
  const HB = (global.HB = global.HB || {});
  const { BN, Multiverse, WorldAuto, WorldSave } = HB;
  const { BigInt, Math, Number, Object, Float64Array, Map, Set, WeakMap } = global;

  // The v1 storage key also locates saves that WorldSave can migrate.
  const SAVE_KEY = 'hyper_block_save_v1';
  const MAX_OFFLINE_SEC = 7 * 24 * 60 * 60;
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
  const FIRST_BLOCK = [null, 'b001', 'b043', 'b067', 'b089'];
  const FULL_MASK = 1023;
  const AUTO_INTERVAL = 0.25;
  const TIME_EPSILON = 1e-9;
  const ZERO = BN.from(0);
  const ONE = BN.from(1);
  const EXPAND_BUDGET = BN.from(0.35);
  const UPGRADE_BUDGET = BN.from(0.15);

  let state = Multiverse.createInitialState();
  let penetration = Multiverse.rebuildPenetration(state);
  let fingertipCount = 0;
  let fingertipMult = ONE;
  let penetrationDirty = false;
  let globalSolidifyPending = true;
  let benchmarkBlocks = null;
  let benchmarkLayerBlocks = null;
  let historySampleTimer = 0;
  let eventQueue = null;
  let suppressEvents = false;
  let settlementGains = null;
  let sceneSerial = 0;

  let cachedMods = new Map();
  let cachedTickPlan = new Map();
  let sceneRevs = new Map();
  let incomeHistory = new Map();
  const path = new Array(4);
  const readySlots = new Array(4);
  const openedGates = new Set();
  const listeners = { produce: [], unlock: [], solidify: [], collapse: [], worldChanged: [] };

  function on(event, fn) {
    const handlers = Object.hasOwn(listeners, event) ? listeners[event] : null;
    if (!handlers || typeof fn !== 'function') return;
    handlers.push(fn);
    return () => {
      const index = handlers.indexOf(fn);
      if (index >= 0) handlers.splice(index, 1);
    };
  }

  function emit(event, payload) {
    if (suppressEvents || listeners[event].length === 0) return;
    if (eventQueue) eventQueue.push(event, payload);
    else for (const fn of listeners[event]) fn(payload);
  }

  function result(ok, reason = '', worldId = null) {
    return { ok, reason, worldId };
  }

  function getState() { return state; }
  function getWorld(worldId) {
    return typeof worldId === 'string' && Object.hasOwn(state.worlds, worldId) ? state.worlds[worldId] : null;
  }
  function getViewingWorld() { return getWorld(state.viewingWorldId); }
  function getActiveWorld() { return getWorld(state.runningWorldId); }

  function getLiveChild(parent, slotIdx) {
    if (!parent?.slots || (parent.slots.solidMask & (1 << slotIdx))) return null;
    const child = getWorld(parent.slots.liveIds[slotIdx]);
    return child?.parentId === parent.id && child.slotIdx === slotIdx &&
      child.layer === parent.layer - 1 ? child : null;
  }

  function getLayerWorld(layerId) {
    let world = getWorld(state.rootId);
    while (world && world.layer > layerId) {
      const slot = world.slots.liveIds.findIndex(Boolean);
      world = slot < 0 ? null : getLiveChild(world, slot);
    }
    return world?.layer === layerId ? world : null;
  }

  function resolveWorld(worldId) {
    return worldId == null ? getViewingWorld()
      : typeof worldId === 'number' ? getLayerWorld(worldId) : getWorld(worldId);
  }

  function getBlockDef(id) { return benchmarkBlocks?.[id] ?? HB.BLOCKS[id]; }
  function getLayerBlocks(layerId) { return (benchmarkLayerBlocks ?? HB.BLOCKS_BY_LAYER)[layerId] ?? []; }
  function getLayerDef(layerId) { return HB.LAYERS[layerId - 1]; }
  function getCivBlockForLayer(layerId) { return HB.CIV_BLOCKS['civ_l' + layerId] ?? null; }
  function getOriginIdOfLayer(layerId) { return layerId === 1 ? 'b001' : 'civ_l' + (layerId - 1); }

  function isWorldOrigin(id, world) {
    return !!world?.slots && id === getOriginIdOfLayer(world.layer);
  }

  function isNodeUnlocked(id, worldId) {
    const world = resolveWorld(worldId);
    return !!(world?.blocks[id]?.unlocked || (isWorldOrigin(id, world) && world.slots.solidMask === FULL_MASK));
  }

  function isBlockVisible(id, worldId) {
    const world = resolveWorld(worldId);
    const def = getBlockDef(id);
    return !!(world && (isWorldOrigin(id, world) || (def?.layer === world.layer &&
      (world.blocks[id]?.unlocked || def.parents.some(parent => isWorldOrigin(parent, world) ||
        world.blocks[parent]?.unlocked)))));
  }

  function canReachLockedBlock(block, worldId) {
    const def = typeof block === 'string' ? getBlockDef(block) : block;
    const world = resolveWorld(worldId);
    if (!world || def?.layer !== world.layer || world.blocks[def.id]?.unlocked || !world.blocks[def.id]) return false;
    if (def.id === FIRST_BLOCK[world.layer] && world.layer > 1 && world.slots.solidMask !== FULL_MASK) return false;
    return def.parents.every(parent => world.blocks[parent]?.unlocked ||
      (isWorldOrigin(parent, world) && world.slots.solidMask === FULL_MASK));
  }

  function canUnlockBlock(id, worldId) {
    return canReachLockedBlock(id, worldId) &&
      BN.gte(resolveWorld(worldId).currency, getBlockUnlockCost(id, worldId));
  }

  function applyAutoProfile(world) {
    const profile = WorldAuto.computeAutoProfile(world, getWorld(world.parentId), state);
    world.auto.stage = Math.max(world.auto.stage, profile.stage);
    for (const key of Object.keys(profile.grants)) {
      // WorldSave preserves the automation entitlements from migrated saves.
      world.auto.grants[key] ||= profile.grants[key];
    }
    if (world.auto.grants.hyper_boost && !profile.grants.hyper_boost && profile.stage === 0) {
      profile.speedBoostMult *= 2;
    }
    return profile;
  }

  function buildMods(world, profile) {
    let auraAdd = 0;
    let speedAdd = 0;
    let totalMilestones = 0;
    for (const def of getLayerBlocks(world.layer)) {
      const block = world.blocks[def.id];
      if (!block?.unlocked || block.count <= 0) continue;
      const count = block.count + (def.id === 'b001' ? 0 : profile.freeCount);
      totalMilestones += getBlockMilestoneCount(block, count, block.level + profile.freeLevel);
      if (def.trait?.type === 'global_mult') auraAdd += getAuraContribution(def.trait, count);
      if (def.trait?.type === 'global_speed') speedAdd += getAuraContribution(def.trait, count);
    }

    const auraMult = BN.from(1 + auraAdd);
    const msLayerMult = BN.from((100 + totalMilestones * MS_LAYER_BONUS_PERCENT) / 100);
    const localProdMult = BN.mul(auraMult, msLayerMult);
    return {
      profile, auraMult, msLayerMult, localProdMult, totalMilestones,
      speedMult: Math.min(3, 1 + speedAdd) * profile.speedBoostMult,
      penRev: -1, fingertipCount: -1, externalMult: ONE, prodMult: localProdMult
    };
  }

  function refreshExternalMods(world, mods) {
    const boost = world.layer === 1 ? fingertipCount : 0;
    if (mods.penRev !== penetration.rev || mods.fingertipCount !== boost) {
      mods.penRev = penetration.rev;
      const multiplier = penetration.multByLayer[world.layer - 1];
      if (mods.fingertipCount !== boost || mods.penMult !== multiplier) {
        mods.fingertipCount = boost;
        mods.penMult = multiplier;
        mods.externalMult = boost ? fingertipMult : multiplier === 1 ? ONE : BN.from(multiplier);
        mods.prodMult = BN.mul(mods.localProdMult, mods.externalMult);
      }
    }
    return mods;
  }

  function getMods(world) {
    let mods = cachedMods.get(world.id);
    if (!mods) {
      mods = buildMods(world, applyAutoProfile(world));
      cachedMods.set(world.id, mods);
    }
    return refreshExternalMods(world, mods);
  }

  function getLayerModifiers(worldId) {
    const world = resolveWorld(worldId);
    return world ? getMods(world) : null;
  }

  function invalidateWorld(worldId) {
    cachedMods.delete(worldId);
    cachedTickPlan.delete(worldId);
  }

  function getEffectiveBlockStats(id, worldId) {
    const world = resolveWorld(worldId);
    return effectiveStats(world?.blocks[id], id, world ? getMods(world).profile : null);
  }

  function effectiveStats(block, id, profile) {
    if (!block?.unlocked) return { count: 0, level: 0, freeCount: 0, freeLevel: 0, effCount: 0, effLevel: 0 };
    const freeCount = id === 'b001' ? 0 : profile.freeCount;
    const { count, level } = block;
    return { count, level, freeCount, freeLevel: profile.freeLevel,
      effCount: count + freeCount, effLevel: level + profile.freeLevel };
  }

  function getConstructionCost(def, count, discount) {
    const base = BN.from(def.baseCost);
    const raw = count === 0 ? base : BN.mul(base, BN.pow(EXPAND_RATIO, count));
    return discount >= 1 ? raw : BN.ceil(BN.mul(raw, BN.from(discount)));
  }

  function getBlockUnlockCost(id, worldId) {
    const def = getBlockDef(id);
    const world = resolveWorld(worldId);
    if (!world || def?.layer !== world.layer) return ZERO;
    return getConstructionCost(def, 0, getMods(world).profile.costDiscountMult);
  }

  function getExpandCost(id, worldId) {
    const def = getBlockDef(id);
    const world = resolveWorld(worldId);
    const block = world?.blocks[id];
    if (!def || !block) return ZERO;
    return getConstructionCost(def, block.count, getMods(world).profile.costDiscountMult);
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

  function isBuyAmountUnlocked(amount) {
    const era = BUY_AMOUNT_UNLOCK_ERA[String(amount)];
    if (!era) return false;
    if (era === 1 || state.createdByLayer[1] > 0) return true;
    return HB.BLOCK_LIST.some(def => def.era >= era && state.discovered[def.id] === true);
  }

  function getNextLevelMilestone(id, worldId) {
    const world = resolveWorld(worldId);
    const block = world?.blocks[id];
    if (!block) return null;
    const level = block.level + getMods(world).profile.freeLevel;
    return LEVEL_MILESTONES.find(milestone => milestone > level) ?? null;
  }

  function getUpgradeCost(id, amount, worldId) {
    const def = getBlockDef(id);
    const world = resolveWorld(worldId);
    const block = world?.blocks[id];
    if (!def || !block || block.level === Number.MAX_SAFE_INTEGER) {
      return { count: 0, cost: ZERO, affordable: false };
    }
    const { freeLevel, costDiscountMult } = getMods(world).profile;
    const base = Math.max(1, Math.round(def.upgradeBase * costDiscountMult));
    const limit = Math.min(MAX_UPGRADES, Number.MAX_SAFE_INTEGER - block.level);
    if (amount === 'max') return getGeometricUpgradeCost(base, block.level, limit, world.currency);
    const targetLevel = amount === 'milestone' ? getNextLevelMilestone(id, world.id) : null;
    const count = targetLevel == null ? Math.max(1, Math.floor(Number(amount) || 1))
      : targetLevel - block.level - freeLevel;
    const quote = getGeometricUpgradeCost(base, block.level, Math.min(count, limit));
    quote.affordable = BN.gte(world.currency, quote.cost);
    if (amount === 'milestone') quote.targetLevel = targetLevel;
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

  function getChainEdgePercent(sourceId, targetId, worldId) {
    const target = getBlockDef(targetId);
    if (!target?.parents.includes(sourceId)) return 0;
    const { effCount, effLevel } = getEffectiveBlockStats(sourceId, worldId);
    return Math.max(0, effCount - 1) * PARENT_PER_COUNT_PERCENT +
      Math.floor(effLevel / 5) * PARENT_PER_5_LV_PERCENT;
  }

  function getParentChainBonusPercent(def, world, profile) {
    let bonus = 0;
    for (const parentId of def.parents) {
      const parent = world.blocks[parentId];
      if (!parent?.unlocked || parent.count <= 0) continue;
      const count = parent.count + (parentId === 'b001' ? 0 : profile.freeCount);
      bonus += Math.max(0, count - 1) * PARENT_PER_COUNT_PERCENT +
        Math.floor((parent.level + profile.freeLevel) / 5) * PARENT_PER_5_LV_PERCENT;
    }
    return bonus;
  }

  const blockYieldInputs = new WeakMap();

  function getLocalBlockYield(def, world, mods) {
    const id = def.id;
    const bState = world.blocks[id];
    if (!bState?.unlocked || bState.count <= 0) return ZERO;
    const { profile } = mods;
    const eff = effectiveStats(bState, id, profile);
    const parentBonus = getParentChainBonusPercent(def, world, profile);
    const synergy = def.trait?.type === 'synergy'
      ? def.trait.perCount * effectiveStats(world.blocks[def.trait.target], def.trait.target, profile).effCount : 0;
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
    total = BN.mul(total, mods.localProdMult);
    return total;
  }

  function getBlockYield(id, mods, worldId) {
    const world = resolveWorld(worldId);
    if (!world) return ZERO;
    if (isWorldOrigin(id, world)) return { click: ZERO, auto: getDirectRate(world) };
    const def = getBlockDef(id);
    if (def?.layer !== world.layer || !world.blocks[id]?.unlocked) return ZERO;
    const plan = getTickPlan(world);
    if (!mods || mods === plan.mods) return plan.effectiveYieldById[id] ?? ZERO;
    const local = getLocalBlockYield(def, world, mods);
    return BN.mul(local, mods.externalMult ?? ONE);
  }

  function getBlockCycle(id, mods, worldId) {
    const world = resolveWorld(worldId);
    const def = getBlockDef(id);
    if (!world || def?.layer !== world.layer || !(def.cycle > 0)) return 0;
    return Math.max(0.25, def.cycle / (mods ?? getMods(world)).speedMult);
  }

  function getDiscoveredCount() {
    return HB.BLOCK_LIST.reduce((count, def) => count + Number(!!state.discovered[def.id]), 0);
  }

  function addCurrency(world, amount) {
    if (BN.isZero(amount)) return;
    if (settlementGains) settlementGains[world.layer] = BN.add(settlementGains[world.layer], amount);
    const { currency, runEarned, totalEarned } = world;
    world.currency = BN.add(currency, amount);
    world.runEarned = runEarned === currency ? world.currency : BN.add(runEarned, amount);
    world.totalEarned = totalEarned === runEarned ? world.runEarned : BN.add(totalEarned, amount);
  }

  function addCounter(value, amount) {
    return Math.min(Number.MAX_SAFE_INTEGER, value + amount);
  }

  function getExpectedTraitMult(trait) {
    if (trait?.type === 'crit') return 1 + trait.chance * (trait.mult - 1);
    if (trait?.type === 'surge') {
      return (1 + trait.chance * (trait.mult - 1)) / Math.max(0.1, 1 - trait.chance * (trait.refund || 0));
    }
    return 1;
  }

  function getClickAcceleration(def, clicks) {
    return clicks && def.parents.includes('b001') ? HB.BLOCKS.b001.trait.accelSec * clicks : 0;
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

  function getTrackedSurge(block, def, world) {
    let tracked = trackedSurges.get(block);
    if (!tracked && block.surge) {
      const { credit, ...saved } = block.surge;
      delete block.surge;
      tracked = { ...saved, def, world };
      tracked.expected = getSurgeExpectation(getSurgeModel(def.trait),
        tracked.progress + (tracked.time + getClickAcceleration(def, tracked.clicks)) / tracked.cyc);
      tracked.paid = tracked.expected.completions;
      if (credit) {
        const { completed, ...base } = credit;
        tracked.credit = { completed, base, currency: world.currency,
          runEarned: world.runEarned, totalEarned: world.totalEarned };
      }
      trackedSurges.set(block, tracked);
    }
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

  function matchesSurgeCredit(credit, layer) {
    return credit && credit.currency === layer.currency &&
      credit.runEarned === layer.runEarned && credit.totalEarned === layer.totalEarned;
  }

  function paySurge(tracked) {
    if (tracked.expected.completions === tracked.paid) return;
    const layer = tracked.world;
    const previousTotal = layer.totalEarned;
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
    if (settlementGains) {
      const amount = BN.sub(layer.totalEarned, previousTotal);
      settlementGains[layer.layer] = BN.add(settlementGains[layer.layer], amount);
    }
  }

  function advanceSurge(world, entry, dt, clicks) {
    const { def, bState, cyc, baseY } = entry;
    let tracked = getTrackedSurge(bState, def, world);
    if (!sameSurgeProduction(tracked, entry)) {
      if (tracked) paySurge(tracked);
      tracked = { def, world, cyc, baseY, progress: bState.progress, time: 0, clicks: 0, carry: 0, paid: 0 };
      trackedSurges.set(bState, tracked);
    }
    tracked.expected = getSurgeExpectation(entry.surge, surgeProgress(tracked, dt, clicks), tracked.expected);
    tracked.progress += tracked.carry;
    tracked.carry = 0;
    tracked.time += dt;
    tracked.clicks += clicks;
    bState.progress = tracked.expected.progress;
    paySurge(tracked);
  }

  function refreshLocalPlan(world, plan) {
    if (plan.dirtyYields.size === 0) return;
    for (const id of plan.dirtyYields) {
      const localYield = getLocalBlockYield(getBlockDef(id), world, plan.mods);
      const entry = plan.entryById[id];
      const effectiveYield = BN.mul(localYield, plan.mods.externalMult);
      plan.localYieldById[id] = localYield;
      plan.effectiveYieldById[id] = effectiveYield;
      if (entry) {
        entry.baseY = effectiveYield;
        const speed = 1 + (plan.autoClick ? entry.clickAccel / AUTO_INTERVAL : 0);
        plan.localRateById[id] = BN.mul(localYield, entry.expectedMult * speed / entry.cyc);
      }
      if (id === 'b001' && plan.autoClick) {
        plan.localRateById.b001 = BN.mul(localYield, 1 / AUTO_INTERVAL);
      }
    }
    plan.dirtyYields.clear();

    const rates = plan.localRateById;
    let rate = rates.b001 ?? ZERO;
    for (const entry of plan.entries) rate = BN.add(rate, rates[entry.def.id]);
    if (world.parentId && BN.cmp(world.localRatePerSec, rate) !== 0) {
      const weight = Multiverse.calcSlotWeight(rate, world.layer);
      penetrationDirty ||= weight !== plan.slotWeight;
      plan.slotWeight = weight;
    }
    world.localRatePerSec = rate;
  }

  function getTickPlan(world) {
    const mods = getMods(world);
    let plan = cachedTickPlan.get(world.id);
    if (!plan) {
      plan = {
        mods, entries: [], entryById: Object.create(null), dirtyYields: new Set(),
        localYieldById: Object.create(null), effectiveYieldById: Object.create(null),
        localRateById: Object.create(null), autoClick: world.layer === 1 && world.auto.grants.auto_click,
        slotWeight: Multiverse.calcSlotWeight(world.localRatePerSec, world.layer)
      };
      cachedTickPlan.set(world.id, plan);
      for (const def of getLayerBlocks(world.layer)) {
        const block = world.blocks[def.id];
        if (!block?.unlocked) continue;
        plan.dirtyYields.add(def.id);
        if (!(def.cycle > 0)) continue;
        const entry = {
          def, bState: block, cyc: getBlockCycle(def.id, mods, world.id), baseY: ZERO,
          clickAccel: getClickAcceleration(def, 1), expectedMult: getExpectedTraitMult(def.trait),
          surge: def.trait?.type === 'surge' ? getSurgeModel(def.trait) : null
        };
        plan.entries.push(entry);
        plan.entryById[def.id] = entry;
      }
      if (plan.dirtyYields.size === 0 && !BN.isZero(world.localRatePerSec)) {
        world.localRatePerSec = ZERO;
        penetrationDirty ||= world.parentId != null && plan.slotWeight !== 0;
        plan.slotWeight = 0;
      }
    }

    if (plan.externalMult !== mods.externalMult) {
      plan.externalMult = mods.externalMult;
      for (const id in plan.localYieldById) {
        const effectiveYield = BN.mul(plan.localYieldById[id], mods.externalMult);
        plan.effectiveYieldById[id] = effectiveYield;
        const entry = plan.entryById[id];
        if (entry) entry.baseY = effectiveYield;
      }
    }
    refreshLocalPlan(world, plan);
    return plan;
  }

  function invalidateUpgrade(world, def, before, after) {
    const plan = cachedTickPlan.get(world.id);
    if (!plan || LEVEL_MILESTONES.some(milestone => before < milestone && after >= milestone)) {
      invalidateWorld(world.id);
      return;
    }
    plan.dirtyYields.add(def.id);
    if (Math.floor(before / 5) !== Math.floor(after / 5)) {
      for (const id of HB.CHILDREN[def.id]) {
        if (world.blocks[id]?.unlocked) plan.dirtyYields.add(id);
      }
    }
    plan.buyQuote = undefined;
    plan.machineBalance = undefined;
  }

  function getDirectRate(world, plan = getTickPlan(world)) {
    if (!world.slots) return ZERO;
    const { solidMask, liveIds } = world.slots;
    let liveWeight = 0;
    for (let slot = 0; slot < liveIds.length; slot++) {
      if (!liveIds[slot]) continue;
      const child = getLiveChild(world, slot);
      if (child) liveWeight = getTickPlan(child).slotWeight;
      break;
    }
    if (plan.directMask !== solidMask || plan.directWeight !== liveWeight) {
      let count = 0;
      for (let bits = solidMask; bits; bits &= bits - 1) count++;
      const perSlot = HB.LAYER_SOLIDIFY_CFG[world.layer - 1].directIncomePerSec;
      plan.directRate = BN.mul(BN.from(perSlot), BN.add(BN.from(count), BN.from(liveWeight)));
      plan.directMask = solidMask;
      plan.directWeight = liveWeight;
    }
    return plan.directRate;
  }

  function refreshPenetration() {
    if (penetrationDirty) {
      penetration = Multiverse.rebuildPenetration(state);
      penetrationDirty = false;
    }
    const block = getLayerWorld(4)?.blocks.b107;
    const count = block?.unlocked ? Math.min(block.count, 20) : 0;
    if (fingertipCount !== count) {
      fingertipCount = count;
      fingertipMult = BN.pow(10, count);
    }
  }

  function refreshRate(world) {
    const plan = getTickPlan(world);
    const direct = getDirectRate(world, plan);
    if (plan.displayLocal !== world.localRatePerSec || plan.displayExternal !== plan.externalMult ||
        plan.displayDirect !== direct || plan.displayRate !== world.ratePerSec) {
      plan.displayLocal = world.localRatePerSec;
      plan.displayExternal = plan.externalMult;
      plan.displayDirect = direct;
      world.ratePerSec = plan.displayRate = BN.add(BN.mul(world.localRatePerSec, plan.externalMult), direct);
    }
    return plan;
  }

  function getLayerIncomeRate(worldId) {
    const world = resolveWorld(worldId);
    if (!world) return ZERO;
    refreshRate(world);
    return world.ratePerSec;
  }

  function getBlockIncomeRate(id, worldId) {
    const world = resolveWorld(worldId);
    if (!world) return ZERO;
    if (isWorldOrigin(id, world)) return getDirectRate(world);
    const plan = getTickPlan(world);
    return BN.mul(plan.localRateById[id] ?? ZERO, plan.externalMult);
  }

  const productionTerms = [];

  function getClockClicks(dt, phase = state.autoTimer) {
    return Math.floor((phase + dt + TIME_EPSILON) / AUTO_INTERVAL);
  }

  function produce(world, plan, dt, clicks, offline, manual = false) {
    const clickYield = clicks ? plan.effectiveYieldById.b001 ?? ZERO : ZERO;
    const direct = getDirectRate(world, plan);
    const notify = !offline && listeners.produce.length > 0;
    const terms = productionTerms;
    terms.length = 0;
    if (clicks && !BN.isZero(clickYield)) {
      terms.push(clickYield, clicks);
      if (notify) emit('produce', { worldId: world.id, id: 'b001', layer: world.layer,
        amount: BN.mul(clickYield, clicks), kind: 'click', isAuto: !manual });
    }
    if (dt > 0 && !BN.isZero(direct)) terms.push(direct, dt);

    for (const entry of plan.entries) {
      if (entry.surge) continue;
      const block = entry.bState;
      const progress = block.progress + (dt + entry.clickAccel * clicks) / entry.cyc;
      const completed = Math.floor(progress + TIME_EPSILON);
      block.progress = Math.max(0, progress - completed);
      if (!completed) continue;
      const multiplier = completed * entry.expectedMult;
      terms.push(entry.baseY, multiplier);
      if (notify) emit('produce', { worldId: world.id, id: entry.def.id, layer: world.layer,
        amount: BN.mul(entry.baseY, multiplier), kind: 'auto' });
    }
    if (terms.length) addCurrency(world, BN.sumProducts(ZERO, terms));

    for (const entry of plan.entries) {
      if (!entry.surge || (dt === 0 && !(entry.clickAccel * clicks))) continue;
      const before = world.totalEarned;
      advanceSurge(world, entry, dt, clicks);
      if (notify && world.totalEarned !== before && BN.gt(world.totalEarned, before)) {
        emit('produce', { worldId: world.id, id: entry.def.id, layer: world.layer,
          amount: BN.sub(world.totalEarned, before), kind: 'auto' });
      }
    }
  }

  function projectedBalance(world, plan, dt, clicks) {
    const terms = productionTerms;
    terms.length = 0;
    const direct = getDirectRate(world, plan);
    if (clicks && plan.effectiveYieldById.b001) terms.push(plan.effectiveYieldById.b001, clicks);
    if (!BN.isZero(direct)) terms.push(direct, dt);
    for (const entry of plan.entries) {
      if (entry.surge) continue;
      const completed = Math.floor(entry.bState.progress + (dt + entry.clickAccel * clicks) / entry.cyc + TIME_EPSILON);
      if (completed) terms.push(entry.baseY, completed * entry.expectedMult);
    }
    let balance = terms.length ? BN.add(world.currency, BN.sumProducts(ZERO, terms)) : world.currency;

    for (const entry of plan.entries) {
      if (!entry.surge) continue;
      const { def, bState, cyc, baseY, surge, clickAccel } = entry;
      const tracked = getTrackedSurge(bState, def, world);
      const same = sameSurgeProduction(tracked, entry);
      const progress = same ? surgeProgress(tracked, dt, clicks) : bState.progress + (dt + clickAccel * clicks) / cyc;
      const completed = getSurgeExpectation(surge, progress).completions;
      if (same && completed === tracked.paid) continue;
      if (same && balance === world.currency && matchesSurgeCredit(tracked.credit, world)) {
        balance = BN.add(tracked.credit.base.currency, surgeIncome(def.trait, baseY, completed - tracked.credit.completed));
      } else {
        balance = BN.add(balance, surgeIncome(def.trait, baseY, completed - (same ? tracked.paid : 0)));
      }
    }
    return balance;
  }

  function bumpScene(world) {
    sceneRevs.set(world.id, { rev: ++sceneSerial, unlocked: null });
  }

  function applyUpgrade(world, def, block, cost, count, freeLevel) {
    world.currency = BN.sub(world.currency, cost);
    const before = block.level + freeLevel;
    block.level += count;
    invalidateUpgrade(world, def, before, block.level + freeLevel);
  }

  function applyAction(world, id, action, amount, offline) {
    const block = world.blocks[id];
    const def = getBlockDef(id);
    if (!block || def?.layer !== world.layer) return result(false, 'block_missing', world.id);
    if (action === 'click') {
      if (id !== 'b001' || !block.unlocked) return result(false, 'not_clickable', world.id);
      const clicks = Math.max(1, addCounter(0, Math.floor(Number(amount) || 1)));
      produce(world, getTickPlan(world), 0, clicks, offline, true);
      state.stats.totalClicks = addCounter(state.stats.totalClicks, clicks);
    } else if (action === 'upgrade') {
      if (!block.unlocked) return result(false, 'block_locked', world.id);
      const quote = getUpgradeCost(id, amount ?? state.buyAmount, world.id);
      if (!quote.affordable || quote.count === 0) return result(false, 'insufficient_currency', world.id);
      applyUpgrade(world, def, block, quote.cost, quote.count, getMods(world).profile.freeLevel);
    } else if (action === 'build' || action === 'unlock' || action === 'expand') {
      const building = !block.unlocked;
      if (building && action === 'expand') return result(false, 'block_locked', world.id);
      if (building && !canReachLockedBlock(def, world.id)) return result(false, 'prerequisites', world.id);
      if (!building && action === 'unlock') return result(false, 'already_unlocked', world.id);
      if (!building && (id === 'b001' || block.count >= Number.MAX_SAFE_INTEGER)) {
        return result(false, 'expand_limit', world.id);
      }
      const cost = building ? getBlockUnlockCost(id, world.id) : getExpandCost(id, world.id);
      if (!BN.gte(world.currency, cost)) return result(false, 'insufficient_currency', world.id);
      world.currency = BN.sub(world.currency, cost);
      block.count++;
      if (building) {
        block.unlocked = true;
        block.progress = 0;
        state.discovered[id] = true;
        if (id === 'b098') globalSolidifyPending = true;
        bumpScene(world);
        emit('unlock', { worldId: world.id, id, blockId: id, layer: world.layer });
      }
      invalidateWorld(world.id);
    } else {
      return result(false, 'invalid_action', world.id);
    }
    return result(true, '', world.id);
  }

  function isAuthorized(world) {
    return world.auto.grants.auto_unlock && world.auto.authorized;
  }

  function getUnlockReserve(world) {
    return isAuthorized(world) ? WorldAuto.getProtectedUnlockReserve(
      world, getBlockDef, canReachLockedBlock, getBlockUnlockCost) : null;
  }

  function getBuyQuote(world, plan) {
    if (plan.buyQuote !== undefined) return plan.buyQuote;
    const grants = world.auto.grants;
    if (!isAuthorized(world) && !grants.auto_expand && !grants.auto_upgrade) return plan.buyQuote = null;
    const unlock = getUnlockReserve(world);
    if (unlock) return plan.buyQuote = { unlock, target: unlock };
    let expand = null;
    let upgrade = null;
    const { costDiscountMult } = plan.mods.profile;
    for (const def of getLayerBlocks(world.layer)) {
      const { id } = def;
      const block = world.blocks[id];
      if (!block?.unlocked) continue;
      if (grants.auto_expand && id !== 'b001' && block.count < 8) {
        const cost = getConstructionCost(def, block.count, costDiscountMult);
        expand = expand ? BN.min(expand, cost) : cost;
      }
      if (grants.auto_upgrade && block.level < 100) {
        const base = Math.max(1, Math.round(def.upgradeBase * costDiscountMult));
        const cost = getSingleUpgradeCost(base, block.level);
        upgrade = upgrade ? BN.min(upgrade, cost) : cost;
      }
    }

    const expandTarget = expand ? BN.div(expand, EXPAND_BUDGET) : null;
    const upgradeTarget = upgrade ? BN.div(upgrade, UPGRADE_BUDGET) : null;
    const target = expandTarget && upgradeTarget ? BN.min(expandTarget, upgradeTarget) : expandTarget ?? upgradeTarget;
    return plan.buyQuote = target ? { expand, upgrade, target } : null;
  }

  function canSpend(balance, quote) {
    if (quote.unlock) return BN.gte(balance, quote.unlock);
    return (quote.expand && BN.gte(BN.mul(balance, EXPAND_BUDGET), quote.expand)) ||
      (quote.upgrade && BN.gte(BN.mul(balance, UPGRADE_BUDGET), quote.upgrade));
  }

  function autoBuy(world, offline) {
    const plan = getTickPlan(world);
    const quote = getBuyQuote(world, plan);
    if (!quote || !canSpend(world.currency, quote)) return;
    const { costDiscountMult, freeLevel } = plan.mods.profile;
    const defs = getLayerBlocks(world.layer);
    let reserve = quote.unlock;
    if (reserve && BN.gte(world.currency, reserve)) {
      const def = defs.find(def => canReachLockedBlock(def, world.id) &&
        BN.cmp(getBlockUnlockCost(def.id, world.id), reserve) === 0);
      if (def) applyAction(world, def.id, 'build', 1, offline);
      reserve = getUnlockReserve(world);
    }

    for (const action of ['expand', 'upgrade']) {
      if (!world.auto.grants['auto_' + action]) continue;
      const expand = action === 'expand';
      const share = expand ? EXPAND_BUDGET : UPGRADE_BUDGET;
      let budget = BN.min(BN.mul(world.currency, share), BN.sub(world.currency, reserve ?? ZERO));
      if (BN.isZero(budget)) continue;
      let expanded = false;
      for (let i = defs.length - 1; i >= 0; i--) {
        const def = defs[i];
        const block = world.blocks[def.id];
        if (!block?.unlocked || (expand ? def.id === 'b001' || block.count >= 8 : block.level >= 100)) continue;
        const cost = expand ? getConstructionCost(def, block.count, costDiscountMult) :
          getSingleUpgradeCost(Math.max(1, Math.round(def.upgradeBase * costDiscountMult)), block.level);
        if (BN.lt(budget, cost)) continue;
        if (expand) {
          world.currency = BN.sub(world.currency, cost);
          block.count++;
          expanded = true;
        } else {
          applyUpgrade(world, def, block, cost, 1, freeLevel);
        }
        budget = BN.sub(budget, cost);
        if (BN.isZero(budget)) break;
      }
      if (expanded) invalidateWorld(world.id);
    }
    getTickPlan(world);
  }

  function isMachine(world, plan) {
    return world.parentId !== null && plan.mods.profile.grants.auto_solidify && world.auto.stage === 3;
  }

  function readyOnPurchaseBeat(world) {
    if (!world.parentId || world.layer >= 4 || world.auto.stage === 0 || world.auto.stage === 4) return false;
    const cfg = HB.LAYER_SOLIDIFY_CFG[world.layer];
    return !!world.blocks[cfg.capstoneId]?.unlocked && Multiverse.canSolidify(state, world.id).ok;
  }

  function machineNeedsSlots(world) {
    return !!world.slots && world.slots.solidMask !== FULL_MASK && !world.blocks[FIRST_BLOCK[world.layer]].unlocked;
  }

  function getQueueSlot(world) {
    if (!machineNeedsSlots(world) || world.slots.liveIds.some(Boolean)) return null;
    for (let slotIdx = 0; slotIdx < world.slots.liveIds.length; slotIdx++) {
      if (world.slots.solidMask & (1 << slotIdx)) continue;
      const check = Multiverse.canCreateSlot(state, world.id, slotIdx);
      return check.ok || check.reason === 'insufficient_currency' ? { slotIdx, ...check } : null;
    }
    return null;
  }

  const machineContext = {
    getBlockDef, getLayerBlocks, canReachLockedBlock, getBlockUnlockCost, getExpandCost, getUpgradeCost,
    canSolidify: worldId => Multiverse.canSolidify(state, worldId),
    act(worldId, id, action, amount) {
      const world = getWorld(worldId);
      if (!world || !machineContext.canPurchase) return result(false, 'waiting_for_purchase', worldId);
      const applied = applyAction(world, id, action, amount, machineContext.offline);
      if (applied.ok) getTickPlan(world);
      return applied;
    }
  };

  function advanceMachine(world, plan, dt, beat, offline) {
    if (machineNeedsSlots(world)) return;
    const parent = getWorld(world.parentId);
    const next = WorldAuto.getNextAutoEventDt(world, parent, state);
    const period = 1 / plan.mods.profile.autoSolidifyRatePerSec;
    if (next > dt + TIME_EPSILON && world.auto.phaseSec + dt < period - TIME_EPSILON) {
      world.auto.phaseSec += dt;
      return;
    }
    if (next === Infinity && plan.machineBalance !== undefined &&
        (!beat || !plan.machineBalance || BN.lt(world.currency, plan.machineBalance))) return;
    machineContext.state = state;
    machineContext.parentWorld = parent;
    machineContext.offline = offline;
    machineContext.canPurchase = beat || next <= dt + TIME_EPSILON;
    const advance = WorldAuto.advanceAutoSolidify(world, dt, machineContext);
    machineContext.state = machineContext.parentWorld = null;
    world.auto.phaseSec = advance.phaseSec;
    getTickPlan(world).machineBalance = advance.nextPurchaseBalance;
    if (advance.ready) readySlots.push(world.id);
  }

  function findPurchaseTick(world, plan, target, last, quote = null) {
    const first = AUTO_INTERVAL - state.autoTimer;
    const isAffordable = balance => quote ? canSpend(balance, quote) : BN.gte(balance, target);
    if (isAffordable(world.currency)) return first;
    const direct = getDirectRate(world, plan);
    if (BN.isZero(world.localRatePerSec) && BN.isZero(direct)) return Infinity;

    const sample = index => projectedBalance(world, plan, first + index * AUTO_INTERVAL,
      plan.autoClick ? index + 1 : 0);
    let low = 0;
    let lower = sample(low);
    if (isAffordable(lower)) return first;
    if (last === 0) return Infinity;
    let high = last;
    let upper = sample(high);
    if (!isAffordable(upper)) return Infinity;
    const threshold = target.m;
    const exp = target.e;
    const normalize = amount => BN.isZero(amount) ? 0 : amount.m * 10 ** (amount.e - exp);
    while (high - low > 1) {
      const width = high - low;
      const below = normalize(lower);
      const fraction = (threshold - below) / (normalize(upper) - below);
      const guard = Math.max(1, Math.floor(width / 8));
      const offset = Number.isFinite(fraction) ? Math.ceil(width * fraction) : Math.floor(width / 2);
      const index = low + Math.max(guard, Math.min(width - guard, offset));
      const balance = sample(index);
      if (isAffordable(balance)) {
        high = index;
        upper = balance;
      } else {
        low = index;
        lower = balance;
      }
    }
    return first + high * AUTO_INTERVAL;
  }

  function nextSegment(remaining) {
    if (globalSolidifyPending) return 0;
    let step = remaining > 0 ? remaining : Infinity;
    for (let i = 0; i < path.length; i++) {
      const world = path[i];
      const plan = getTickPlan(world);
      const machine = isMachine(world, plan);
      let target = null;
      let quote = null;
      if (machine) {
        if (machineNeedsSlots(world)) {
          const slot = i === 0 ? getQueueSlot(world) : null;
          target = slot?.openCost ?? null;
        } else {
          const next = WorldAuto.getNextAutoEventDt(world, getWorld(world.parentId), state);
          if (next === 0) return 0;
          if (!Number.isFinite(next) && plan.machineBalance === undefined) return 0;
          if (remaining > 0) {
            if (Number.isFinite(next)) step = Math.min(step, next);
            else target = plan.machineBalance;
          }
        }
      } else if (remaining > 0 && (i === 0 || world.auto.authorized)) {
        if (i === 0 && readyOnPurchaseBeat(world)) step = Math.min(step, AUTO_INTERVAL - state.autoTimer);
        quote = getBuyQuote(world, plan);
        target = quote?.target ?? null;
      }
      if (remaining > 0 && target) {
        const last = getClockClicks(step) - 1;
        if (last >= 0) step = Math.min(step, findPurchaseTick(world, plan, target, last, quote));
      }
    }
    return step;
  }

  function acceptFold(fold, source, collapse = false) {
    if (!fold.ok) return fold;
    const parent = getWorld(fold.parentId);
    for (const id of fold.removedWorldIds) {
      invalidateWorld(id);
      sceneRevs.delete(id);
      incomeHistory.delete(id);
    }
    const plan = cachedTickPlan.get(parent.id);
    if (plan) {
      plan.buyQuote = undefined;
      plan.machineBalance = undefined;
    }
    bumpScene(parent);
    penetrationDirty = true;
    const gateOpened = parent.slots.solidMask === FULL_MASK;
    if (gateOpened) openedGates.add(parent.id);
    emit('solidify', { worldId: fold.solidifiedWorldId, parentId: parent.id, layer: source.layer,
      slotIdx: fold.slotIdx, gateOpened, removedWorldIds: fold.removedWorldIds });
    if (collapse) emit('collapse', { worldId: source.id, parentId: parent.id,
      fromLayer: source.layer, toLayer: parent.layer, firstCollapse: fold.worldId === parent.id });
    return fold;
  }

  function createChild(parentId, slotIdx, queued = false) {
    const created = Multiverse.createSlot(state, parentId, slotIdx);
    if (!created.ok) return created;
    const parent = getWorld(parentId);
    const child = getWorld(created.worldId);
    getTickPlan(child);
    bumpScene(parent);
    if (queued) parent.auto.queueSlot = slotIdx;
    else state.viewingWorldId = child.id;
    state.runningWorldId = child.id;
    penetrationDirty = globalSolidifyPending = true;
    return created;
  }

  function settleSegment(dt, offline, command) {
    const oldViewing = state.viewingWorldId;
    const oldRunning = state.runningWorldId;
    const clicks = getClockClicks(dt);
    const beat = clicks > 0 && Math.abs(state.autoTimer + dt - clicks * AUTO_INTERVAL) <= TIME_EPSILON;
    readySlots.length = 0;
    openedGates.clear();

    // A. Keep the old modifiers and slot weights until the entire path is paid.
    if (dt > 0) {
      for (const world of path) {
        const plan = getTickPlan(world);
        produce(world, plan, dt, plan.autoClick ? clicks : 0, offline);
      }
      state.autoTimer = Math.max(0, state.autoTimer + dt - clicks * AUTO_INTERVAL);
      state.stats.playTimeSec += dt;
    }

    // B. Process this world's purchase beat and the already-running machine clocks.
    for (let i = 0; i < path.length; i++) {
      const world = path[i];
      const plan = getTickPlan(world);
      if (isMachine(world, plan)) advanceMachine(world, plan, dt, beat, offline);
      else if (i === 0 && beat) {
        autoBuy(world, offline);
        if (readyOnPurchaseBeat(world)) readySlots.push(world.id);
      }
    }
    if (command?.purchase) command.outcome = command.purchase();

    // C. Commit occupied slots in source-layer order. Only a local machine
    // queue opens a slot, using the ordinary creation and price checks.
    if (command?.change && !command.foldId) command.outcome = command.change();
    const running = getActiveWorld();
    if (running && (beat || (command?.startQueue && command.outcome?.ok)) &&
        isMachine(running, getTickPlan(running))) {
      const slot = getQueueSlot(running);
      if (slot?.ok) createChild(running.id, slot.slotIdx, true);
    }

    const sources = globalSolidifyPending ? WorldAuto.shouldTriggerGlobalAutoSolidify(state) : null;
    globalSolidifyPending = false;
    const manual = command?.foldId ? getWorld(command.foldId) : null;
    for (let layer = 1; layer <= 3; layer++) {
      if (manual?.layer === layer) command.outcome = command.change();
      if (sources?.[layer]) {
        for (const fold of Multiverse.solidifyAllUnfrozen(state, layer)) acceptFold(fold, { layer });
      }
      for (const id of readySlots) {
        if (id === command?.foldId) continue;
        const world = getWorld(id);
        if (world?.layer === layer) acceptFold(Multiverse.solidifyWorld(state, id), world);
      }
    }
    if (command?.foldId && !command.outcome) command.outcome = command.change();

    // D. Publish changed penetration before authorized ancestor purchases.
    refreshPenetration();
    for (let i = 1; i < path.length; i++) {
      const world = path[i];
      if (getWorld(world.id) && world.auto.authorized && (openedGates.has(world.id) || beat) &&
          !isMachine(world, getTickPlan(world))) autoBuy(world, offline);
      openedGates.delete(world.id);
    }
    for (const id of openedGates) {
      const world = getWorld(id);
      if (world?.auto.authorized && !isMachine(world, getTickPlan(world))) autoBuy(world, offline);
    }
    refreshPenetration();

    if (oldViewing !== state.viewingWorldId || oldRunning !== state.runningWorldId) {
      emitWorldChanged(oldViewing, oldRunning);
    }
  }

  function updateRateDisplays() {
    const viewing = getViewingWorld();
    const running = getActiveWorld();
    Multiverse.getAncestors(state, running?.id, path);
    if (viewing && !path.includes(viewing)) refreshRate(viewing);
    for (const world of path) refreshRate(world);
  }

  function advanceTransactions(duration, offline, command) {
    const previousQueue = eventQueue;
    const queue = !suppressEvents && (listeners.unlock.length || listeners.solidify.length ||
      listeners.collapse.length || listeners.worldChanged.length || (!offline && listeners.produce.length)) ? [] : null;
    eventQueue = queue;
    try {
      let remaining = duration;
      if (command) {
        Multiverse.getAncestors(state, state.runningWorldId, path);
        settleSegment(0, offline, command);
      }
      while (true) {
        Multiverse.getAncestors(state, state.runningWorldId, path);
        const step = nextSegment(remaining);
        if (step === Infinity) break;
        settleSegment(step, offline);
        remaining = Math.max(0, remaining - step);
      }
      updateRateDisplays();
      return command?.outcome;
    } finally {
      eventQueue = previousQueue;
      if (queue) {
        for (let i = 0; i < queue.length; i += 2) emit(queue[i], queue[i + 1]);
      }
    }
  }

  function tickBulk(duration, options = {}) {
    if (!Number.isFinite(duration) || duration <= 0) return 0;
    const elapsed = Math.min(duration, MAX_OFFLINE_SEC);
    advanceTransactions(elapsed, options.offline !== false);
    if (options.offline === false) sampleIncomeHistory(elapsed);
    return elapsed;
  }

  function tick(dt, options = {}) {
    return tickBulk(dt, { offline: !!options.offline });
  }

  function simulateElapsed(elapsedSec) {
    return tickBulk(Math.min(MAX_OFFLINE_SEC, Number(elapsedSec) || 0));
  }

  function getBreadcrumb(worldId) {
    return Multiverse.getBreadcrumb(state, resolveWorld(worldId)?.id);
  }

  function getSlotDefs(parentId) {
    const parent = resolveWorld(parentId);
    if (!parent?.slots) return [];
    getDirectRate(parent);
    return Multiverse.getSlotDefs(state, parent.id);
  }

  function getPenetrationSummary(layerId) {
    return Multiverse.getPenetrationForLayer(penetration, layerId ?? getViewingWorld()?.layer);
  }

  function canSolidify(worldId) {
    const world = resolveWorld(worldId);
    if (world) getTickPlan(world);
    return Multiverse.canSolidify(state, world?.id);
  }

  function canCollapse(worldId) {
    const world = resolveWorld(worldId);
    if (!world || world.layer >= 4) return false;
    if (world.parentId !== null) return canSolidify(world.id).ok;
    const def = getLayerDef(world.layer);
    return !!def.collapseTarget && !!world.blocks[def.capstoneId]?.unlocked &&
      BN.gte(world.runEarned, BN.from(def.collapseTarget));
  }

  function getCollapseProgress(worldId) {
    const world = resolveWorld(worldId);
    const target = world && getLayerDef(world.layer).collapseTarget;
    if (!target) return 1;
    const log = BN.isZero(world.runEarned) ? 0 : Math.max(0, BN.log10(world.runEarned));
    return Math.min(1, log / BN.log10(BN.from(target)));
  }

  function getSceneView(worldId) {
    const world = resolveWorld(worldId);
    if (!world) return null;
    if (!sceneRevs.has(world.id)) bumpScene(world);
    const scene = sceneRevs.get(world.id);
    if (!scene.unlocked) {
      const unlocked = {};
      for (const [id, block] of Object.entries(world.blocks)) unlocked[id] = block.unlocked;
      if (world.slots) unlocked[getOriginIdOfLayer(world.layer)] = world.slots.solidMask === FULL_MASK;
      scene.unlocked = Object.freeze(unlocked);
    }
    return { worldId: world.id, sceneRev: scene.rev, layer: world.layer,
      selectedId: world.selectedId, unlocked: scene.unlocked, blocks: world.blocks, slots: world.slots,
      slotDefs: getSlotDefs(world.id), canCollapse: canCollapse(world.id) };
  }

  function emitWorldChanged(previousViewingWorldId, previousRunningWorldId) {
    const { viewingWorldId, runningWorldId } = state;
    const worldId = viewingWorldId === previousViewingWorldId && runningWorldId !== previousRunningWorldId
      ? runningWorldId : viewingWorldId;
    emit('worldChanged', { worldId, viewingWorldId, runningWorldId,
      previousViewingWorldId, previousRunningWorldId, layer: getWorld(worldId)?.layer });
  }

  function selectWorld(worldId) {
    const world = getWorld(worldId);
    if (!world) return result(false, 'world_missing', worldId ?? null);
    const previous = state.viewingWorldId;
    state.viewingWorldId = worldId;
    refreshRate(world);
    if (previous !== worldId) emitWorldChanged(previous, state.runningWorldId);
    return result(true, '', worldId);
  }

  function enterSlot(parentId, slotIdx) {
    if (!Number.isInteger(slotIdx) || slotIdx < 0 || slotIdx >= 10) return result(false, 'invalid_slot');
    const parent = getWorld(parentId);
    if (!parent?.slots) return result(false, 'invalid_parent');
    if (parent.slots.solidMask & (1 << slotIdx)) return result(false, 'slot_solid', parentId);
    const child = getLiveChild(parent, slotIdx);
    return child ? selectWorld(child.id) : result(false, 'slot_empty', parentId);
  }

  function exitToParent() {
    const world = getViewingWorld();
    return world?.parentId ? selectWorld(world.parentId) : result(false, 'no_parent', world?.id ?? null);
  }

  function switchRootLayer(layerId) {
    const world = getLayerWorld(layerId);
    return world ? selectWorld(world.id) : result(false, 'layer_unavailable');
  }

  // The caller supplies elapsed time through tick/tickBulk. Commands settle
  // at that same clock boundary before changing the world or its modifiers.
  function setRunningWorld(worldId) {
    if (!getWorld(worldId)) return result(false, 'world_missing', worldId ?? null);
    return advanceTransactions(0, false, { startQueue: true, change() {
      if (!getWorld(worldId)) return result(false, 'world_missing', worldId ?? null);
      state.runningWorldId = worldId;
      return result(true, '', worldId);
    } });
  }

  function createSlot(parentId, slotIdx) {
    if (!getWorld(parentId)) return result(false, 'invalid_parent');
    return advanceTransactions(0, false, { startQueue: true, change: () => createChild(parentId, slotIdx) });
  }

  function solidifyWorld(worldId) {
    return foldWorld(worldId, false);
  }

  function collapseWorld(worldId) {
    return foldWorld(worldId, true);
  }

  function foldWorld(worldId, collapse) {
    if (!getWorld(worldId)) return result(false, 'world_missing', worldId ?? null);
    return advanceTransactions(0, false, { foldId: worldId, change() {
      const world = getWorld(worldId);
      if (!world) return result(false, 'world_missing', worldId ?? null);
      getTickPlan(world);
      const ascending = world.parentId === null;
      const fold = collapse ? Multiverse.collapseAscend(state, worldId) : Multiverse.solidifyWorld(state, worldId);
      if (!fold.ok) return fold;
      if (collapse && !ascending) state.stats.totalCollapses = addCounter(state.stats.totalCollapses, 1);
      acceptFold(fold, world, collapse || ascending);
      if (ascending) globalSolidifyPending = true;
      return result(true, '', fold.worldId);
    } });
  }

  function toggleAutoAuth(worldId, enabled) {
    const world = getWorld(worldId);
    if (!world) return result(false, 'world_missing', worldId ?? null);
    return advanceTransactions(0, false, { purchase() {
      if (!getWorld(worldId)) return result(false, 'world_missing', worldId ?? null);
      const plan = getTickPlan(world);
      if (enabled && !world.auto.grants.auto_unlock) return result(false, 'auto_unlock_locked', worldId);
      world.auto.authorized = !!enabled;
      plan.buyQuote = undefined;
      return result(true, '', worldId);
    } });
  }

  function act(worldId, blockId, action, amount, options = {}) {
    if (!getWorld(worldId)) return result(false, 'world_missing', worldId ?? null);
    return advanceTransactions(0, !!options.offline, { purchase() {
      const world = getWorld(worldId);
      if (!world) return result(false, 'world_missing', worldId ?? null);
      const applied = applyAction(world, blockId, action, amount, !!options.offline);
      if (applied.ok) getTickPlan(world);
      return applied;
    } });
  }

  function selectBlock(worldId, id) {
    const world = getWorld(worldId);
    if (!world) return result(false, 'world_missing', worldId ?? null);
    const slot = /^slot_([0-9])$/.exec(id);
    if (!isBlockVisible(id, worldId) && !(world.slots && slot)) return result(false, 'block_hidden', worldId);
    world.selectedId = id;
    return result(true, '', worldId);
  }

  function setBuyAmount(amount) {
    if (!isBuyAmountUnlocked(amount)) return result(false, 'buy_amount_locked', state.viewingWorldId);
    state.buyAmount = String(amount) === '1' || String(amount) === '10' ? Number(amount) : amount;
    return result(true, '', state.viewingWorldId);
  }

  function sampleIncomeHistory(dt) {
    historySampleTimer += dt;
    if (historySampleTimer < 1) return;
    historySampleTimer %= 1;
    for (const world of path) {
      const rate = world.ratePerSec;
      let history = incomeHistory.get(world.id);
      if (!history) incomeHistory.set(world.id, history = []);
      history.push({ logVal: BN.isZero(rate) ? 0 : BN.log10(BN.add(rate, ONE)), rate: BN.clone(rate) });
      if (history.length > 60) history.shift();
    }
  }

  function getLayerIncomeBreakdown(worldId) {
    const world = resolveWorld(worldId);
    if (!world) return null;
    const plan = refreshRate(world);
    const { mods } = plan;
    const totalRate = world.ratePerSec;
    const items = [];
    if (world.slots) {
      const civ = getCivBlockForLayer(world.layer - 1);
      const activeSlots = getSlotDefs(world.id).filter(slot => slot.status !== 'empty');
      items.push({ id: civ.id, name: civ.name, icon: civ.icon, isCiv: true,
        count: activeSlots.length, level: 0, rate: getDirectRate(world, plan) });
    }
    for (const def of getLayerBlocks(world.layer)) {
      const rate = plan.localRateById[def.id];
      if (!rate) continue;
      const { effCount, effLevel } = effectiveStats(world.blocks[def.id], def.id, mods.profile);
      items.push({ id: def.id, name: def.name, icon: def.icon, isCiv: false,
        count: effCount, level: effLevel, rate: BN.mul(rate, plan.externalMult) });
    }
    for (const item of items) {
      item.pct = BN.isZero(totalRate) ? 0 : Math.min(100, 100 * BN.toNumber(BN.div(item.rate, totalRate)));
    }
    items.sort((a, b) => BN.cmp(b.rate, a.rate));
    return {
      worldId: world.id, totalRate, perMin: BN.mul(totalRate, 60), localRate: world.localRatePerSec,
      runEarned: world.runEarned, totalEarned: world.totalEarned,
      mods: { prodMult: mods.prodMult, speedMult: mods.speedMult, auraMult: mods.auraMult,
        msLayerMult: mods.msLayerMult, totalMilestones: mods.totalMilestones, compressedBoost: mods.externalMult },
      history: incomeHistory.get(world.id) ?? [], items
    };
  }

  function getAuraContribution(trait, count) {
    if (count <= 0) return 0;
    if (trait.type === 'global_speed') return trait.val * (1 + 0.45 * Math.log2(count));
    const weight = trait.mode === 'mul' ? trait.val - 1 : trait.val;
    return weight * (1 + 0.5 * Math.log2(count));
  }

  function getLayerAuraBreakdown(worldId) {
    const world = resolveWorld(worldId);
    if (!world) return null;
    const production = [];
    const speed = [];
    let nearest = null;
    const mods = getMods(world);
    for (const { id, name, trait } of getLayerBlocks(world.layer)) {
      const block = world.blocks[id];
      if (!block) continue;
      const { unlocked, count } = block;
      const { effCount, effLevel } = effectiveStats(block, id, mods.profile);
      if (trait?.type === 'global_mult' || trait?.type === 'global_speed') {
        const current = getAuraContribution(trait, effCount);
        const next = getAuraContribution(trait, unlocked ? effCount + 1 : 1 + mods.profile.freeCount);
        (trait.type === 'global_speed' ? speed : production).push({
          id, name, unlocked, expansions: Math.max(0, count - 1), current, delta: next - current
        });
      }
      if (!unlocked) continue;
      const level = getNextLevelMilestone(id, world.id);
      if (level != null && (!nearest || level - effLevel < nearest.remaining)) {
        nearest = { id, name, level, remaining: level - effLevel };
      }
    }
    return { production, speed, nearest, speedPool: Math.min(3, 1 + speed.reduce((sum, item) => sum + item.current, 0)),
      milestoneCount: mods.totalMilestones, milestonePercent: mods.totalMilestones * MS_LAYER_BONUS_PERCENT };
  }

  function getBlockYieldBreakdown(id, worldId) {
    const world = resolveWorld(worldId);
    const def = getBlockDef(id);
    if (!world) return null;
    const mods = getMods(world);
    if (isWorldOrigin(id, world)) {
      return { rate: getDirectRate(world), production: ONE, speed: 1 };
    }
    if (!def || !world.blocks[id]) return null;
    const eff = effectiveStats(world.blocks[id], id, mods.profile);
    const synergy = def.trait?.type === 'synergy' ? def.trait : null;
    return {
      ...eff,
      parent: 1 + getParentChainBonusPercent(def, world, mods.profile) / 100,
      milestone: getMilestoneMultiplier(world.blocks[id], eff.effCount, eff.effLevel),
      synergy: synergy ? 1 + synergy.perCount *
        effectiveStats(world.blocks[synergy.target], synergy.target, mods.profile).effCount : 1,
      trait: getExpectedTraitMult(def.trait), production: mods.prodMult, speed: mods.speedMult
    };
  }

  function getPurchasePreview(id, action, levels = 1, worldId) {
    const world = resolveWorld(worldId);
    const def = getBlockDef(id);
    const block = world?.blocks[id];
    if (!def || !block || !Number.isSafeInteger(levels) || levels <= 0) return null;
    const upgrade = action === 'upgrade';
    const build = action === 'build' || action === 'unlock';
    if ((!build && !upgrade && action !== 'expand') ||
        (!block.unlocked && (!build || !canReachLockedBlock(def, world.id))) ||
        (block.unlocked && action === 'unlock') ||
        (upgrade && block.level > Number.MAX_SAFE_INTEGER - levels) ||
        (!upgrade && (id === 'b001' || block.count >= Number.MAX_SAFE_INTEGER))) return null;

    const plan = getTickPlan(world);
    const projected = { ...block, unlocked: true, count: block.count + Number(!upgrade),
      level: block.level + (upgrade ? levels : 0) };
    const draft = { ...world, blocks: { ...world.blocks, [id]: projected } };
    const future = refreshExternalMods(draft, buildMods(draft, plan.mods.profile));
    const yieldAmount = BN.mul(getLocalBlockYield(def, draft, future), future.externalMult);
    const cycle = getBlockCycle(id, future, world.id);
    const clickRate = plan.autoClick ? 1 / AUTO_INTERVAL : 0;
    const frequency = cycle > 0
      ? getExpectedTraitMult(def.trait) * (1 + getClickAcceleration(def, 1) * clickRate) / cycle : clickRate;
    return {
      rate: BN.sub(BN.mul(yieldAmount, frequency), getBlockIncomeRate(id, world.id)),
      perClick: cycle === 0 ? BN.sub(yieldAmount, getBlockYield(id, plan.mods, world.id)) : null,
      auraPoints: 100 * BN.toNumber(BN.sub(future.auraMult, plan.mods.auraMult)),
      speed: future.speedMult - plan.mods.speedMult,
      milestonePoints: (future.totalMilestones - plan.mods.totalMilestones) * MS_LAYER_BONUS_PERCENT
    };
  }

  function initializeRuntime() {
    cachedMods.clear();
    cachedTickPlan.clear();
    for (const world of Object.values(state.worlds)) getTickPlan(world);
    penetrationDirty = true;
    refreshPenetration();
    updateRateDisplays();
  }

  function invalidateMods(worldId) {
    if (worldId == null) {
      initializeRuntime();
    } else {
      const world = resolveWorld(worldId);
      if (!world) return;
      invalidateWorld(world.id);
      getTickPlan(world);
      refreshPenetration();
      refreshRate(world);
    }
  }

  initializeRuntime();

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

  function isCounter(value) {
    return Number.isSafeInteger(value) && value >= 0;
  }

  function serializeSurge(block, def, world) {
    const tracked = getTrackedSurge(block, def, world);
    if (!tracked || tracked.paid !== tracked.expected.completions ||
        !isCounter(tracked.clicks) || !isCounter(Math.floor(surgeProgress(tracked, 0, 0) * 100))) return null;
    const { cyc, baseY, progress, time, clicks, carry, credit } = tracked;
    const surge = { cyc, baseY, progress, time, clicks, carry };
    if (matchesSurgeCredit(credit, world)) surge.credit = { completed: credit.completed, ...credit.base };
    return surge;
  }

  function freezeSave(candidate, now) {
    return WorldSave.encode(candidate, now, serializeSurge);
  }

  function serializeSave(candidate, now) {
    return JSON.stringify(freezeSave(candidate, Math.max(now, candidate.lastSaveTime)));
  }

  function persistState(candidate, { now = Date.now(), reset = false, newGeneration = false, signal } = {}) {
    if (benchmarkMode || signal?.aborted) return Promise.resolve('cancelled');
    now = Math.max(now, candidate.lastSaveTime);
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

  function replaceState(fresh, notify = true) {
    const previousViewing = state.viewingWorldId;
    const previousRunning = state.runningWorldId;
    state = fresh;
    penetration = Multiverse.rebuildPenetration(fresh);
    globalSolidifyPending = true;
    historySampleTimer = 0;
    cachedMods = new Map();
    cachedTickPlan = new Map();
    sceneRevs = new Map();
    incomeHistory = new Map();
    for (const world of Object.values(fresh.worlds)) bumpScene(world);
    initializeRuntime();
    if (notify) emitWorldChanged(previousViewing, previousRunning);
  }

  function settleLoadedSave(fresh, now) {
    if (now <= fresh.lastSaveTime) return null;
    const previous = {
      state, penetration, fingertipCount, fingertipMult, penetrationDirty, globalSolidifyPending,
      historySampleTimer, cachedMods, cachedTickPlan, sceneRevs, incomeHistory, suppressEvents
    };
    const elapsedSec = Math.min(MAX_OFFLINE_SEC, Math.max(0, (now - fresh.lastSaveTime) / 1000));
    const gained = { 1: ZERO, 2: ZERO, 3: ZERO, 4: ZERO };
    try {
      replaceState(fresh, false);
      settlementGains = gained;
      suppressEvents = true;
      advanceTransactions(elapsedSec, true);
      return elapsedSec >= 5 ? { elapsedSec, gained } : null;
    } finally {
      settlementGains = null;
      ({ state, penetration, fingertipCount, fingertipMult, penetrationDirty, globalSolidifyPending,
        historySampleTimer, cachedMods, cachedTickPlan, sceneRevs, incomeHistory, suppressEvents } = previous);
      Multiverse.getAncestors(state, state.runningWorldId, path);
    }
  }

  function beginBenchmark() {
    benchmarkMode = true;
    const defs = HB.BLOCK_LIST.map((def, index) => ({
      ...def, layer: 1, gx: index % 12, gy: Math.floor(index / 12) - 4
    }));
    benchmarkBlocks = Object.fromEntries(defs.map(def => [def.id, def]));
    benchmarkLayerBlocks = { 1: defs, 2: [], 3: [], 4: [] };
    const fresh = Multiverse.createInitialState();
    const root = fresh.worlds[fresh.rootId];
    root.currency = BN.from('1e50');
    for (const { id } of defs) {
      root.blocks[id] = { unlocked: true, count: id === 'b001' ? 1 : 3, level: 20, progress: 0 };
      fresh.discovered[id] = true;
    }
    Object.assign(root.auto.grants, { auto_click: true, auto_upgrade: true, auto_expand: true, hyper_boost: true });
    replaceState(fresh);
    return state;
  }

  async function importSave(str, signal) {
    if (signal?.aborted) return { status: 'cancelled' };
    if (typeof str !== 'string' || !str.trim()) return { status: 'invalid' };
    let fresh;
    try {
      const trimmed = str.trim();
      const json = trimmed.startsWith('{') ? trimmed : decodeURIComponent(escape(atob(trimmed)));
      fresh = WorldSave.decode(JSON.parse(json));
    } catch { /* Invalid import. */ }
    if (!fresh) return { status: 'invalid' };
    const now = Math.max(Date.now(), fresh.lastSaveTime);
    const report = settleLoadedSave(fresh, now);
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

    let fresh, report, now, shouldSave;
    try {
      fresh = WorldSave.decode(JSON.parse(snapshot.raw));
      if (fresh && ((!snapshot.legacy && !isCounter(snapshot.rev)) || !isEpoch(snapshot.epoch) ||
          (snapshot.rev !== null && fresh.saveRev !== snapshot.rev))) fresh = null;
      if (fresh) {
        now = Math.max(Date.now(), fresh.lastSaveTime);
        const liveCount = Object.keys(fresh.worlds).length;
        report = settleLoadedSave(fresh, now);
        shouldSave = now > fresh.lastSaveTime || WorldSave.isMigratedFromV1(fresh) ||
          Object.keys(fresh.worlds).length !== liveCount;
      }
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
    if (shouldSave && !memoryOnly) await commitState(fresh, freezeSave(fresh, now), { now, signal });
    return report;
  }

  function hardReset(signal) {
    return persistState(Multiverse.createInitialState(), { reset: true, newGeneration: true, signal });
  }

  // Legacy block helpers forward the resolved world explicitly to the v2 command.
  function clickBlock(id, isAuto, times, options = {}, worldId) {
    if (isAuto) return false;
    return act(resolveWorld(worldId)?.id, id, 'click', times, options).ok;
  }

  function unlockOrExpandBlock(id, options = {}, worldId) {
    return act(resolveWorld(worldId)?.id, id, 'build', 1, options).ok;
  }

  function upgradeBlock(id, amount, worldId) {
    return act(resolveWorld(worldId)?.id, id, 'upgrade', amount).ok;
  }

  function getConvergenceBonuses(worldId) {
    const profile = getLayerModifiers(worldId)?.profile;
    if (!profile) return null;
    const { stage, freeLevel, freeCount, costDiscountMult, speedBoostMult } = profile;
    return { tier: stage, freeLevel, freeCount, upgradeCostMult: costDiscountMult,
      blockCostMult: costDiscountMult, chainMult: 1, speedMult: speedBoostMult };
  }

  HB.Engine = {
    saveKey: SAVE_KEY,
    getState, getViewingWorld, getActiveWorld, getWorld, getBreadcrumb, getSlotDefs,
    getPenetrationSummary, canSolidify, getSceneView, enterSlot, exitToParent, switchRootLayer, selectWorld,
    createSlot, setRunningWorld, solidifyWorld, toggleAutoAuth, act, collapseWorld, doCollapse: collapseWorld,
    selectBlock, setBuyAmount, beginBenchmark,
    getBlockDef, getLayerBlocks, getLayerDef, getCivBlockForLayer, getOriginIdOfLayer,
    isNodeUnlocked, isBlockVisible, canUnlockBlock, canReachLockedBlock, getConvergenceBonuses,
    getEffectiveBlockStats, getBlockUnlockCost, getExpandCost, getUpgradeCost, isBuyAmountUnlocked,
    getNextLevelMilestone, LEVEL_MILESTONES, getBlockMilestoneCount, getMilestoneMultiplier,
    getParentChainBonus: (id, worldId) => getBlockYieldBreakdown(id, worldId)?.parent - 1 || 0,
    getExpectedTraitMult,
    getCompressedBoost: worldId => getLayerModifiers(worldId)?.externalMult ?? ONE,
    invalidateMods, getLayerModifiers, getCachedMods: getLayerModifiers, getBlockYield,
    getBlockIncomeRate, getBlockCycle, getDiscoveredCount, getLayerIncomeBreakdown, getLayerIncomeRate,
    getLayerAuraBreakdown, getChainEdgePercent, getBlockYieldBreakdown, getPurchasePreview,
    clickBlock, unlockOrExpandBlock, upgradeBlock, canCollapse, getCollapseProgress, tick, tickBulk, simulateElapsed,
    on, exportSave, importSave, saveToStorage, getSaveStatus, getCorruptSave, checkForSaveConflict,
    loadFromStorage, hardReset
  };
})(typeof window !== 'undefined' ? window : globalThis);
