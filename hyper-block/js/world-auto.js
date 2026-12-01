(function (global) {
  'use strict';
  const HB = (global.HB = global.HB || {});
  const ALL_SLOTS = 0b1111111111;
  const TIME_EPSILON = 1e-9;
  const EXPAND_SHARE = 0.35;
  const UPGRADE_SHARE = 0.15;
  const FIRST_BUILDING = [null, 'b001', 'b043', 'b067'];
  const CAPSTONE = [null, 'b042', 'b066', 'b088'];
  const BUILD_COUNT = [0, 41, 24, 22];

  const BASE = {
    stage: 0, speedBoostMult: 1, freeLevel: 0, freeCount: 0,
    costDiscountMult: 1
  };
  const FAST = {
    stage: 2, speedBoostMult: 20, freeLevel: 15, freeCount: 1, costDiscountMult: 0.35
  };
  const ASSISTED = {
    stage: 2, speedBoostMult: 32, freeLevel: 25, freeCount: 2, costDiscountMult: 0.15
  };
  const FULL = {
    stage: 3, speedBoostMult: 48, freeLevel: 35, freeCount: 3,
    costDiscountMult: 0.035, autoSolidifyAfterSec: 20
  };
  const GLOBAL = {
    stage: 4, speedBoostMult: 72, freeLevel: 35, freeCount: 3,
    costDiscountMult: 0.01, autoSolidifyAfterSec: 3
  };
  const DEFAULT_ENDGAME = { ...GLOBAL, requiresBlock: 'b098' };

  function validSlot(world) {
    return world?.layer >= 1 && world.layer <= 3 &&
      Number.isInteger(world.slotIdx) && world.slotIdx >= 0 && world.slotIdx < 10;
  }

  function lastMatching(entries, key, value) {
    if (!entries) return null;
    for (let i = entries.length - 1; i >= 0; i--) {
      if (value >= entries[i][key]) return entries[i];
    }
    return null;
  }

  function globalStage(state, layer, parentWorld) {
    const config = HB.AUTO_STAGES?.[layer + 1];
    const endgame = config?.endgame ?? (layer === 3 ? DEFAULT_ENDGAME : null);
    const created = Math.max(state?.createdByLayer?.[layer] ?? 0, parentWorld?.ordinal ?? 0);
    const milestone = endgame?.requiresBlock;
    const root = state?.worlds?.[state.rootId];
    if (milestone && (parentWorld?.blocks?.[milestone]?.unlocked ||
        (root?.layer === layer + 1 && root.blocks?.[milestone]?.unlocked) ||
        (created > 0 && state?.discovered?.[milestone]))) return endgame;
    const ordinal = lastMatching(config?.ordinalStages, 'minOrdinal', created);
    if (config?.ordinalStages) return ordinal?.slots.find(slot => slot.globalAutoSolidify) ?? null;
    return created >= 3 ? GLOBAL : null;
  }

  // Keys identify the source layer. Callers still check that each slot is live.
  function shouldTriggerGlobalAutoSolidify(state) {
    return { 1: !!globalStage(state, 1), 2: !!globalStage(state, 2), 3: !!globalStage(state, 3) };
  }

  function firstParentSlot(slot) {
    if (slot === 1) return { stage: 1, speedBoostMult: 2.5, freeLevel: 5, freeCount: 0, costDiscountMult: 1 };
    const bonus = Math.max(0, slot - 2);
    return {
      stage: 2,
      speedBoostMult: 4 + bonus * 2,
      freeLevel: 10 + bonus * 3,
      freeCount: 1 + Math.floor(bonus / 3),
      costDiscountMult: 1 - bonus * 0.06
    };
  }

  function computeAutoProfile(world, parentWorld, state) {
    let modifiers = BASE;
    let configured;
    if (validSlot(world) && parentWorld?.layer === world.layer + 1) {
      const slot = world.slotIdx;
      const ordinal = parentWorld.ordinal;
      const universal = globalStage(state, world.layer, parentWorld);
      if (universal) {
        modifiers = GLOBAL;
        configured = universal;
      } else {
        const rules = HB.AUTO_STAGES?.[parentWorld.layer]?.ordinalStages;
        configured = lastMatching(lastMatching(rules, 'minOrdinal', ordinal)?.slots, 'minSlotIdx', slot);
        if (ordinal >= 2) {
          // A second L2/L3 parent can only be created after its upper layer exists.
          modifiers = slot === 0 ? FAST : slot === 1 ? ASSISTED : FULL;
        } else if (ordinal === 1 && slot !== 0) {
          modifiers = firstParentSlot(slot);
        }
      }
    }
    return buildProfile(world?.layer, modifiers, configured);
  }

  function buildProfile(layer, modifiers, configured) {
    const stage = configured?.stage ?? modifiers.stage;
    const speedBoostMult = configured?.speedMult == null ? modifiers.speedBoostMult
      : configured.speedMult * (configured.metaSpeedMult ?? 1);
    const grants = configured?.grants;
    const duration = configured?.autoSolidifyAfterSec ?? modifiers.autoSolidifyAfterSec;
    // This is an action cadence. Production and prerequisites can extend the run.
    const buildCount = (HB.BLOCKS_BY_LAYER?.[layer]?.length ?? 0) - (layer === 1 ? 1 : 0);
    return {
      stage,
      grants: {
        auto_click: grants ? !!grants.auto_click : stage >= 1,
        auto_upgrade: grants ? !!grants.auto_upgrade : stage >= 1,
        auto_expand: grants ? !!grants.auto_expand : stage >= 1,
        auto_unlock: modifiers !== FAST && (grants ? !!grants.auto_unlock : stage >= 2),
        hyper_boost: grants ? !!grants.hyper_boost : stage >= 2 && speedBoostMult >= 20,
        auto_solidify: grants ? !!grants.auto_solidify : stage >= 3
      },
      speedBoostMult,
      freeLevel: configured?.freeLevel ?? modifiers.freeLevel,
      freeCount: configured?.freeCount ?? modifiers.freeCount,
      costDiscountMult: configured?.costDiscountMult ?? modifiers.costDiscountMult,
      autoSolidifyRatePerSec: duration > 0
        ? configured?.autoSolidifyRatePerSec ?? (buildCount > 0 ? buildCount : BUILD_COUNT[layer]) / duration : 0
    };
  }

  function nextUnlock(world, ids, getBlockDef, canReachLockedBlock, getBlockUnlockCost) {
    let cheapest = null;
    const childOrigin = `civ_l${world.layer - 1}`;
    const open = world.slots?.solidMask === ALL_SLOTS;
    for (const id of ids) {
      if (!world.blocks[id] || world.blocks[id].unlocked) continue;
      if (world.layer > 1 && id === FIRST_BUILDING[world.layer] && !open) continue;
      const def = getBlockDef(id);
      if (!def || (def.layer != null && def.layer !== world.layer)) continue;
      if (def.parents?.some(parent => !world.blocks[parent]?.unlocked && !(open && parent === childOrigin))) continue;
      if (!canReachLockedBlock(def, world.id)) continue;
      const cost = getBlockUnlockCost(id, world.id);
      if (cost != null && (cheapest === null || HB.BN.lt(cost, cheapest.cost))) {
        cheapest = { id, action: 'build', cost };
      }
    }
    return cheapest;
  }

  function getProtectedUnlockReserve(world, getBlockDef, canReachLockedBlock, getBlockUnlockCost) {
    if (!world?.blocks) return null;
    return nextUnlock(world, Object.keys(world.blocks),
      getBlockDef, canReachLockedBlock, getBlockUnlockCost)?.cost ?? null;
  }

  function autoProfileForLiveSlot(world, parentWorld, state) {
    if (!validSlot(world) || !world.parentId) return null;
    if (state && (!state.worlds?.[world.id] || !parentWorld || parentWorld.id !== world.parentId ||
        parentWorld.slots?.liveIds?.[world.slotIdx] !== world.id ||
        (parentWorld.slots.solidMask & (1 << world.slotIdx)))) return null;
    const profile = computeAutoProfile(world, parentWorld, state);
    if (profile.grants.auto_solidify) return profile;
    if (!state && !parentWorld && world.auto?.grants?.auto_solidify) {
      return buildProfile(world.layer, world.auto.stage === 4 ? GLOBAL : FULL);
    }
    return null;
  }

  function waitingForChildren(world) {
    return world.layer > 1 && world.slots?.solidMask !== ALL_SLOTS &&
      !world.blocks?.[FIRST_BUILDING[world.layer]]?.unlocked;
  }

  function readyToSolidify(world, canSolidify) {
    const config = HB.LAYER_SOLIDIFY_CFG?.[world.layer];
    if (!world.blocks?.[config?.capstoneId ?? CAPSTONE[world.layer]]?.unlocked) return false;
    if (world.layer > 1 && world.slots?.solidMask !== ALL_SLOTS) return false;
    if (canSolidify) {
      const result = canSolidify(world.id);
      return result === true || result?.ok === true;
    }
    const threshold = config?.solidThreshold;
    return threshold != null && HB.BN.gte(world.localRatePerSec, threshold);
  }

  // A charged phase waits for an actual affordable purchase. The engine's
  // balance forecast schedules that event separately from the phase clock.
  function getNextAutoEventDt(world, parentWorld, state) {
    const profile = autoProfileForLiveSlot(world, parentWorld, state);
    if (!profile || waitingForChildren(world)) return Infinity;
    if (readyToSolidify(world)) return 0;
    const remaining = 1 / profile.autoSolidifyRatePerSec - (world.auto?.phaseSec ?? 0);
    return remaining > TIME_EPSILON ? remaining : Infinity;
  }

  function quotePurchase(world, defs, ctx) {
    const BN = HB.BN;
    const unlock = nextUnlock(world, Object.keys(world.blocks), ctx.getBlockDef ?? (id => HB.BLOCKS?.[id]),
      ctx.canReachLockedBlock, ctx.getBlockUnlockCost);
    if (unlock) return unlock;

    let minimum = null;
    for (const action of ['expand', 'upgrade']) {
      const share = BN.from(action === 'expand' ? EXPAND_SHARE : UPGRADE_SHARE);
      for (let i = defs.length - 1; i >= 0; i--) {
        const { id } = defs[i];
        const block = world.blocks[id];
        if (!block?.unlocked) continue;
        let cost;
        if (action === 'expand') {
          if (id === 'b001' || block.count >= 8) continue;
          cost = ctx.getExpandCost(id, world.id);
        } else {
          if (block.level >= 100) continue;
          const quote = ctx.getUpgradeCost(id, 1, world.id);
          if (quote?.count === 0) continue;
          cost = quote?.cost ?? quote;
        }
        if (cost == null) continue;
        const required = BN.div(cost, share);
        const purchase = { id, action, cost: required };
        if (BN.gte(world.currency, required)) return purchase;
        if (minimum === null || BN.lt(required, minimum.cost)) minimum = purchase;
      }
    }
    return minimum;
  }

  // Engine context supplies reachability, cost queries and act(worldId, id,
  // action, 1). act commits the normal purchase and refreshes the local rate
  // inside the current transaction. The caller persists the returned phaseSec
  // and commits ready slots in the engine's Step C order.
  // Without settleProduction, dt is one engine segment with production already
  // booked. For an unsplit interval, settleProduction(world, maxDt, target,
  // profile) books real production and returns elapsed seconds. It stops at
  // the first balance >= target (or maxDt); null target means advance to maxDt.
  function advanceAutoSolidify(world, dt, ctx) {
    const phaseSec = world?.auto?.phaseSec ?? 0;
    const result = { phaseSec, purchased: 0, ready: false, elapsedSec: 0, nextPurchaseBalance: null };
    if (!Number.isFinite(dt) || dt < 0) return result;
    const state = ctx?.state;
    const parent = ctx?.parentWorld ?? state?.worlds?.[world?.parentId];
    const profile = autoProfileForLiveSlot(world, parent, state);
    if (!profile || waitingForChildren(world)) return result;

    const period = 1 / profile.autoSolidifyRatePerSec;
    if (!(period > TIME_EPSILON) || !Number.isFinite(period)) return result;
    const settle = ctx.settleProduction;
    const defs = ctx.getLayerBlocks?.(world.layer) ?? HB.BLOCKS_BY_LAYER?.[world.layer] ?? [];
    let phase = Math.min(period, Math.max(0, phaseSec));
    let remaining = dt;
    if (!settle) {
      phase = Math.min(period, phase + dt);
      result.elapsedSec = dt;
      remaining = 0;
    }

    while (true) {
      if (readyToSolidify(world, ctx.canSolidify)) {
        result.ready = true;
        break;
      }
      const toPhase = period - phase;
      if (toPhase > TIME_EPSILON) {
        if (remaining === 0) break;
        const span = Math.min(toPhase, remaining);
        settle(world, span, null, profile);
        phase += span;
        result.elapsedSec += span;
        remaining = Math.max(0, remaining - span);
        continue;
      }

      phase = period;
      const purchase = quotePurchase(world, defs, ctx);
      result.nextPurchaseBalance = purchase?.cost ?? null;
      if (purchase && HB.BN.gte(world.currency, purchase.cost)) {
        const applied = ctx.act(world.id, purchase.id, purchase.action, 1);
        if (applied !== true && applied?.ok !== true) break;
        result.purchased++;
        result.nextPurchaseBalance = null;
        phase = 0;
        continue;
      }
      if (remaining === 0) break;
      const span = settle(world, remaining, result.nextPurchaseBalance, profile);
      if (!(span > 0) || span > remaining) break;
      result.elapsedSec += span;
      remaining = Math.max(0, remaining - span);
    }
    result.phaseSec = phase;
    return result;
  }

  HB.WorldAuto = Object.freeze({
    computeAutoProfile,
    getProtectedUnlockReserve,
    shouldTriggerGlobalAutoSolidify,
    advanceAutoSolidify,
    getNextAutoEventDt
  });
})(typeof window !== 'undefined' ? window : globalThis);
