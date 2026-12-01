(function (global) {
  'use strict';
  const HB = (global.HB = global.HB || {});
  const BN = HB.BN;
  const { Date, Math, Number, Object, WeakMap } = global;

  const SLOT_COUNT = 10;
  const FULL_MASK = (1 << SLOT_COUNT) - 1;
  const FIRST_BLOCK = [null, 'b001', 'b043', 'b067', 'b089'];
  const CAPSTONE = [null, 'b042', 'b066', 'b088', 'b108'];
  const ZERO = BN.from(0);
  const ONE = BN.from(1);
  const penetrationCache = new WeakMap();

  function getLayerDef(layer) {
    const layers = HB.LAYERS;
    return Array.isArray(layers) ? layers[layer - 1] : layers?.[layer];
  }

  function getLayerConfig(layer) {
    const configs = HB.LAYER_SOLIDIFY_CFG;
    return Array.isArray(configs) ? configs[layer - 1] : configs?.[layer];
  }

  function getLayerBlocks(layer) {
    return HB.BLOCKS_BY_LAYER?.[layer] ?? [];
  }

  function getBlockDef(layer, id) {
    return HB.BLOCKS?.[id] ?? getLayerBlocks(layer).find(block => block.id === id);
  }

  function validSlot(slotIdx) {
    return Number.isInteger(slotIdx) && slotIdx >= 0 && slotIdx < SLOT_COUNT;
  }

  function getWorld(state, worldId) {
    const worlds = state?.worlds;
    return worlds && typeof worldId === 'string' && Object.hasOwn(worlds, worldId)
      ? worlds[worldId] : null;
  }

  function getLiveChild(state, parent, slotIdx) {
    const slots = parent?.slots;
    if (!slots || !validSlot(slotIdx) || (slots.solidMask & (1 << slotIdx))) return null;
    const child = getWorld(state, slots.liveIds?.[slotIdx]);
    return child && child.parentId === parent.id && child.slotIdx === slotIdx &&
      child.layer === parent.layer - 1 ? child : null;
  }

  function getLiveParent(state, world) {
    const parent = getWorld(state, world.parentId);
    return getLiveChild(state, parent, world.slotIdx) === world ? parent : null;
  }

  function getSlotCost(parentLayer, slotIdx) {
    const configured = getLayerConfig(parentLayer - 1)?.slotOpenCosts?.[slotIdx];
    if (configured != null) return BN.from(configured);
    const firstCost = getBlockDef(parentLayer, FIRST_BLOCK[parentLayer])?.baseCost ?? 10;
    return BN.from(Math.ceil(firstCost * slotIdx / SLOT_COUNT));
  }

  function getCapstoneId(layer) {
    return getLayerConfig(layer)?.capstoneId ?? getLayerDef(layer)?.capstoneId ?? CAPSTONE[layer];
  }

  function getSolidThreshold(layer) {
    return BN.from(getLayerConfig(layer)?.solidThreshold ?? getBlockDef(layer, getCapstoneId(layer))?.baseYield ?? 1);
  }

  function nextOrdinal(state, layer) {
    const created = state.createdByLayer?.[layer - 1];
    if (!Number.isSafeInteger(created) || created < 0 || created === Number.MAX_SAFE_INTEGER) return 0;
    const ordinal = created + 1;
    return getWorld(state, `w_${layer}_${ordinal}`) ? 0 : ordinal;
  }

  function actionResult(ok, reason = '', worldId = null) {
    return { ok, reason, worldId };
  }

  function createWorldNode({ layer, ordinal, parentId = null, slotIdx = null }) {
    const blocks = {};
    for (const block of getLayerBlocks(layer)) {
      const starter = layer === 1 && block.id === 'b001';
      blocks[block.id] = { unlocked: starter, count: starter ? 1 : 0, level: 0, progress: 0 };
    }
    if (layer === 1 && !blocks.b001) {
      blocks.b001 = { unlocked: true, count: 1, level: 0, progress: 0 };
    }
    return {
      id: `w_${layer}_${ordinal}`,
      layer,
      ordinal,
      parentId,
      slotIdx,
      currency: ZERO,
      runEarned: ZERO,
      totalEarned: ZERO,
      collapseCount: 0,
      ratePerSec: ZERO,
      localRatePerSec: ZERO,
      selectedId: layer === 1 ? 'b001' : `civ_l${layer - 1}`,
      blocks,
      auto: {
        stage: 0,
        grants: {
          auto_click: false,
          auto_upgrade: false,
          auto_expand: false,
          auto_unlock: false,
          hyper_boost: false,
          auto_solidify: false
        },
        authorized: false,
        queueSlot: null,
        phaseSec: 0
      },
      slots: layer === 1 ? null : {
        liveIds: Array(SLOT_COUNT).fill(null), solidMask: 0, solidSubtotal: [0, 0, 0]
      }
    };
  }

  function createInitialState() {
    const root = createWorldNode({ layer: 1, ordinal: 1 });
    return {
      version: 2,
      saveRev: 0,
      lastSaveTime: Date.now(),
      rootId: root.id,
      viewingWorldId: root.id,
      runningWorldId: root.id,
      createdByLayer: [1, 0, 0, 0],
      worlds: { [root.id]: root },
      discovered: { b001: true },
      buyAmount: 1,
      autoTimer: 0,
      stats: { totalClicks: 0, totalCollapses: 0, playTimeSec: 0 }
    };
  }

  function log10PlusOne(amount) {
    if (BN.lt(amount, ONE)) return Math.log1p(BN.toNumber(amount)) * Math.LOG10E;
    return BN.log10(BN.add(ONE, amount));
  }

  function calcSlotWeight(localRateBN, sourceLayer) {
    if (!Number.isInteger(sourceLayer) || sourceLayer < 1 || sourceLayer > 3) return 0;
    const rate = BN.from(localRateBN);
    if (BN.isZero(rate)) return 0;
    const ref = BN.from(getLayerConfig(sourceLayer)?.rRef ?? getSolidThreshold(sourceLayer));
    if (BN.isZero(ref)) return 0;
    const u = log10PlusOne(rate) / log10PlusOne(ref);
    if (u <= 0.25) return 0.05 * (u / 0.25) ** 2;
    if (u <= 1) return Math.min(0.85, 0.05 + 0.80 * (u - 0.25) / 0.75);
    return Math.min(0.95, 0.85 + 0.10 * -Math.expm1(-1.5 * (u - 1)));
  }

  function getSlotOpenReason(parent, slotIdx, openCost) {
    if (!Array.isArray(parent?.slots?.liveIds) || parent.layer < 2 || parent.layer > 4) return 'invalid_parent';
    if (!validSlot(slotIdx)) return 'invalid_slot';
    if (parent.slots.solidMask & (1 << slotIdx)) return 'slot_solid';
    if (parent.slots.liveIds.some(Boolean)) return 'live_slot_exists';
    if (!BN.gte(parent.currency, openCost)) return 'insufficient_currency';
    return '';
  }

  function canCreateSlot(state, parentId, slotIdx) {
    const parent = getWorld(state, parentId);
    const openCost = parent?.slots && validSlot(slotIdx) ? getSlotCost(parent.layer, slotIdx) : ZERO;
    const reason = getSlotOpenReason(parent, slotIdx, openCost) ||
      (nextOrdinal(state, parent.layer - 1) ? '' : 'invalid_ordinal');
    return { ...actionResult(!reason, reason), openCost };
  }

  function createSlot(state, parentId, slotIdx) {
    const check = canCreateSlot(state, parentId, slotIdx);
    if (!check.ok) return actionResult(false, check.reason);
    const parent = getWorld(state, parentId);
    const layer = parent.layer - 1;
    const ordinal = state.createdByLayer[layer - 1] + 1;
    const child = createWorldNode({ layer, ordinal, parentId, slotIdx });
    parent.currency = BN.sub(parent.currency, check.openCost);
    state.createdByLayer[layer - 1] = ordinal;
    state.worlds[child.id] = child;
    parent.slots.liveIds[slotIdx] = child.id;
    return actionResult(true, '', child.id);
  }

  function hasCapstone(world) {
    return world.blocks?.[getCapstoneId(world.layer)]?.unlocked === true;
  }

  function getAscendReason(state, world) {
    if (world.id !== state.rootId || world.parentId !== null || world.slotIdx !== null ||
        world.layer < 1 || world.layer >= 4) return 'cannot_ascend';
    const target = getLayerDef(world.layer)?.collapseTarget;
    if (target == null) return 'cannot_ascend';
    if (!hasCapstone(world)) return 'capstone_locked';
    if (!BN.gte(world.runEarned, BN.from(target))) return 'collapse_threshold';
    return nextOrdinal(state, world.layer + 1) ? '' : 'invalid_ordinal';
  }

  function canSolidify(state, worldId, forceAuto = false) {
    const world = getWorld(state, worldId);
    const localRate = world?.localRatePerSec ?? ZERO;
    const threshold = world && world.layer < 4 ? getSolidThreshold(world.layer) : ZERO;
    const weight = world ? calcSlotWeight(localRate, world.layer) : 0;
    let reason = '';
    if (!world) reason = 'world_missing';
    else if (world.parentId != null) {
      if (!getLiveParent(state, world)) reason = 'invalid_parent_slot';
    } else reason = getAscendReason(state, world);
    if (!reason && forceAuto !== true) {
      if (!hasCapstone(world)) reason = 'capstone_locked';
      else if (!BN.gte(localRate, threshold)) reason = 'solidify_threshold';
    }
    return { ok: !reason, reason, localRate, threshold, weight };
  }

  function countSolidSlots(mask) {
    let count = 0;
    for (let bits = mask & FULL_MASK; bits; bits &= bits - 1) count++;
    return count;
  }

  function addSolidCounts(counts, world) {
    if (!world.slots) return;
    const directSource = world.layer - 2;
    const directCount = countSolidSlots(world.slots.solidMask);
    for (let i = 0; i < counts.length; i++) {
      const subtotal = world.slots.solidSubtotal?.[i] ?? 0;
      // The parent records each direct crystal in both its bitmask and its subtotal.
      counts[i] += i === directSource ? Math.max(subtotal, directCount) : subtotal;
    }
  }

  function foldWorldIntoSlot(state, world, parent, slotIdx, ascending = false) {
    const removed = [world];
    const totals = [0, 0, 0];
    addSolidCounts(totals, parent);
    for (let i = 0; i < removed.length; i++) {
      const node = removed[i];
      addSolidCounts(totals, node);
      if (!node.slots) continue;
      for (let idx = 0; idx < SLOT_COUNT; idx++) {
        const child = getLiveChild(state, node, idx);
        if (child) removed.push(child);
      }
    }
    totals[world.layer - 1]++;

    if (ascending) {
      state.worlds[parent.id] = parent;
      state.createdByLayer[parent.layer - 1] = parent.ordinal;
      state.rootId = parent.id;
      world.parentId = parent.id;
      world.slotIdx = slotIdx;
      parent.slots.liveIds[slotIdx] = world.id;
      state.stats.totalCollapses = Math.min(Number.MAX_SAFE_INTEGER, state.stats.totalCollapses + 1);
    }
    parent.slots.solidSubtotal = totals;
    parent.slots.solidMask |= 1 << slotIdx;
    parent.slots.liveIds[slotIdx] = null;
    if (parent.auto?.queueSlot === slotIdx) parent.auto.queueSlot = null;

    const removedWorldIds = [];
    let selectCrystal = false;
    for (const node of removed) {
      removedWorldIds.push(node.id);
      delete state.worlds[node.id];
      if (state.viewingWorldId === node.id) {
        state.viewingWorldId = parent.id;
        selectCrystal = true;
      }
      if (state.runningWorldId === node.id) {
        state.runningWorldId = parent.id;
        selectCrystal = true;
      }
    }
    if (selectCrystal) parent.selectedId = `slot_${slotIdx}`;
    return {
      ...actionResult(true, '', ascending ? parent.id : world.id),
      parentId: parent.id,
      slotIdx,
      solidifiedWorldId: world.id,
      removedWorldIds
    };
  }

  function ascend(state, world) {
    const layer = world.layer + 1;
    const ordinal = state.createdByLayer[layer - 1] + 1;
    const parent = createWorldNode({ layer, ordinal });
    parent.currency = ONE;
    parent.runEarned = ONE;
    parent.totalEarned = ONE;
    return foldWorldIntoSlot(state, world, parent, 0, true);
  }

  function solidifyWorld(state, worldId, opts) {
    const check = canSolidify(state, worldId, opts?.forceAuto);
    if (!check.ok) return actionResult(false, check.reason);
    const world = getWorld(state, worldId);
    return world.parentId == null
      ? ascend(state, world)
      : foldWorldIntoSlot(state, world, getLiveParent(state, world), world.slotIdx);
  }

  function collapseAscend(state, worldId, opts) {
    const world = getWorld(state, worldId);
    if (!world) return actionResult(false, 'world_missing');
    if (world.parentId != null) return solidifyWorld(state, worldId, opts);
    const reason = getAscendReason(state, world);
    return reason ? actionResult(false, reason) : ascend(state, world);
  }

  function solidifyAllUnfrozen(state, targetSourceLayer) {
    if (!Number.isInteger(targetSourceLayer) || targetSourceLayer < 1 || targetSourceLayer > 3) return [];
    const candidates = [];
    for (const world of Object.values(state.worlds)) {
      if (world.layer !== targetSourceLayer || world.parentId == null) continue;
      const parent = getLiveParent(state, world);
      if (parent) candidates.push({ world, parentOrdinal: parent.ordinal });
    }
    candidates.sort((a, b) => a.world.layer - b.world.layer || a.parentOrdinal - b.parentOrdinal ||
      a.world.slotIdx - b.world.slotIdx || a.world.ordinal - b.world.ordinal);
    const results = [];
    for (const { world } of candidates) {
      const result = solidifyWorld(state, world.id, { forceAuto: true });
      if (result.ok) results.push(result);
    }
    return results;
  }

  function getPenetrationBonus(sourceLayer, targetLayer, count) {
    const config = getLayerConfig(sourceLayer);
    const route = (config?.penetrationWeights ?? config?.penetration)?.[targetLayer];
    const capacity = route?.capacity ?? 10 ** (4 - sourceLayer);
    const maxBonus = route?.maxBonus ?? (typeof route === 'number' ? route : 0.5 / (targetLayer - sourceLayer));
    const weight = route?.weight ?? maxBonus / capacity;
    if (!(capacity > 0 && maxBonus > 0 && weight > 0)) return 0;
    return Math.min(maxBonus, weight * Math.min(capacity, count));
  }

  function rebuildPenetration(state) {
    const previous = penetrationCache.get(state);
    const solidCount = [0, 0, 0];
    const liveWeight = [0, 0, 0];
    for (const id in state.worlds) {
      const world = getWorld(state, id);
      if (!world) continue;
      addSolidCounts(solidCount, world);
      if (getLiveParent(state, world)) {
        liveWeight[world.layer - 1] += calcSlotWeight(world.localRatePerSec, world.layer);
      }
    }

    const multByLayer = [1, 1, 1, 1];
    const bySource = [[], [], [], []];
    let changed = false;
    for (let targetLayer = 2; targetLayer <= 4; targetLayer++) {
      const target = targetLayer - 1;
      for (let sourceLayer = 1; sourceLayer < targetLayer; sourceLayer++) {
        const source = sourceLayer - 1;
        const solid = solidCount[source];
        const live = liveWeight[source];
        const bonus = getPenetrationBonus(sourceLayer, targetLayer, solid + live);
        multByLayer[target] += bonus;
        bySource[target].push({ sourceLayer, solidCount: solid, liveWeight: live, mult: 1 + bonus });
      }
      changed ||= multByLayer[target] !== (previous?.multByLayer[target] ?? 1);
    }
    const rev = (previous?.rev ?? 0) + Number(changed);
    const pen = { rev, solidCount, liveWeight, multByLayer, bySource };
    penetrationCache.set(state, pen);
    return pen;
  }

  function getPenetrationForLayer(pen, targetLayer) {
    const index = targetLayer - 1;
    return { rev: pen?.rev ?? 0, mult: pen?.multByLayer?.[index] ?? 1, bySource: pen?.bySource?.[index] ?? [] };
  }

  function getAncestors(state, worldId, outArray = []) {
    outArray.length = 0;
    for (let world = getWorld(state, worldId); world; world = getLiveParent(state, world)) {
      outArray.push(world);
    }
    return outArray;
  }

  function getBreadcrumb(state, worldId) {
    return getAncestors(state, worldId).reverse().map(world => {
      const layer = getLayerDef(world.layer);
      return {
        worldId: world.id,
        layer: world.layer,
        ordinal: world.ordinal,
        slotIdx: world.slotIdx,
        label: `${layer?.shortName ?? layer?.name ?? `L${world.layer}`} #${world.ordinal}`
      };
    });
  }

  function getSlotDefs(state, parentId) {
    const parent = getWorld(state, parentId);
    if (!Array.isArray(parent?.slots?.liveIds)) return [];
    const defs = [];
    const threshold = getSolidThreshold(parent.layer - 1);
    const hasLive = parent.slots.liveIds.some(Boolean);
    const serialAvailable = nextOrdinal(state, parent.layer - 1) !== 0;
    for (let slotIdx = 0; slotIdx < SLOT_COUNT; slotIdx++) {
      const solid = Boolean(parent.slots.solidMask & (1 << slotIdx));
      const child = getLiveChild(state, parent, slotIdx);
      const check = child ? canSolidify(state, child.id) : null;
      const openCost = getSlotCost(parent.layer, slotIdx);
      let status = 'empty';
      if (solid) status = 'solid';
      else if (check) status = check.ok ? 'ready' : 'live';
      defs.push({
        slotIdx, status, worldId: child?.id ?? null,
        weight: solid ? 1 : check?.weight ?? 0,
        localRate: check?.localRate ?? ZERO,
        threshold, openCost,
        canOpen: !solid && !hasLive && serialAvailable && BN.gte(parent.currency, openCost)
      });
    }
    return defs;
  }

  HB.Multiverse = {
    createInitialState, createWorldNode, calcSlotWeight, canCreateSlot, createSlot, canSolidify,
    solidifyWorld, collapseAscend, solidifyAllUnfrozen, rebuildPenetration, getPenetrationForLayer,
    getBreadcrumb, getSlotDefs, getAncestors
  };
})(typeof window !== 'undefined' ? window : globalThis);
