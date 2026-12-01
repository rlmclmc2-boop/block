(function (global) {
  'use strict';
  const HB = (global.HB = global.HB || {});
  const BN = HB.BN;
  const slotCount = 10;
  const fullMask = (1 << slotCount) - 1;
  const amountFields = ['currency', 'runEarned', 'totalEarned'];
  const grantKeys = ['auto_click', 'auto_upgrade', 'auto_expand', 'auto_unlock', 'hyper_boost', 'auto_solidify'];
  const migratedStates = new WeakSet();

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function isCounter(value) {
    return Number.isSafeInteger(value) && value >= 0;
  }

  function isNonnegative(value) {
    return Number.isFinite(value) && value >= 0;
  }

  // Keep the exact representations and decimal limits in sync with the v1 reader.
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

  function requireSave(condition, field) {
    if (!condition) throw new Error('Invalid save field: ' + field);
  }

  function isId(value) {
    return typeof value === 'string' && value.length > 0;
  }

  function isSlot(value) {
    return isCounter(value) && value < slotCount;
  }

  function isCounterArray(value, length) {
    return Array.isArray(value) && value.length === length && Array.from(value).every(isCounter);
  }

  function validateWorldTree(state) {
    if (!isRecord(state) || !isRecord(state.worlds) || !isCounterArray(state.createdByLayer, 4)) return false;
    const { worlds, rootId, viewingWorldId, runningWorldId, createdByLayer } = state;
    const hasWorld = id => isId(id) && Object.hasOwn(worlds, id) && isRecord(worlds[id]);
    if (![rootId, viewingWorldId, runningWorldId].every(hasWorld)) return false;

    const remaining = createdByLayer.slice();
    const ordinals = Array.from({ length: 4 }, () => new Set());
    for (const [id, world] of Object.entries(worlds)) {
      if (!isId(id) || !isRecord(world) || world.id !== id) return false;
      const { layer, ordinal, parentId, slotIdx, slots } = world;
      if (!isCounter(layer) || layer < 1 || layer > 4 || !isCounter(ordinal) || ordinal < 1 ||
          ordinal > createdByLayer[layer - 1] || ordinals[layer - 1].has(ordinal)) return false;
      ordinals[layer - 1].add(ordinal);
      if (--remaining[layer - 1] < 0) return false;

      if (id === rootId) {
        if (parentId !== null || slotIdx !== null) return false;
      } else {
        if (!hasWorld(parentId) || !isSlot(slotIdx)) return false;
        const parent = worlds[parentId];
        // Strictly ascending parent layers give every live node a unique path to the root.
        if (parent.layer !== layer + 1 || parent.slots?.liveIds?.[slotIdx] !== id) return false;
      }

      if (layer === 1) {
        if (slots !== null) return false;
        continue;
      }
      if (!isRecord(slots) || !Array.isArray(slots.liveIds) || slots.liveIds.length !== slotCount ||
          !isCounter(slots.solidMask) || slots.solidMask > fullMask || !isCounterArray(slots.solidSubtotal, 3)) return false;

      let live = 0;
      let solid = 0;
      for (let index = 0; index < slotCount; index++) {
        const childId = slots.liveIds[index];
        const isSolid = (slots.solidMask & (1 << index)) !== 0;
        if (isSolid) solid++;
        if (childId === null) continue;
        if (isSolid || ++live > 1 || !hasWorld(childId)) return false;
        const child = worlds[childId];
        if (child.parentId !== id || child.slotIdx !== index || child.layer !== layer - 1) return false;
      }

      // Direct crystals are already included in the subtotal, along with folded descendants.
      if (slots.solidSubtotal[layer - 2] !== solid) return false;
      for (let index = 0; index < slots.solidSubtotal.length; index++) {
        const subtotal = slots.solidSubtotal[index];
        if (index >= layer - 1 && subtotal !== 0) return false;
        remaining[index] -= subtotal;
        if (remaining[index] < 0) return false;
      }
    }
    return true;
  }

  function readMetadata(source, legacy = false) {
    const { lastSaveTime, stats, discovered, buyAmount } = source;
    const saveRev = legacy && !Object.hasOwn(source, 'saveRev') ? 0 : source.saveRev;
    const autoTimer = legacy && !Object.hasOwn(source, 'autoTimer') ? 0 : source.autoTimer;
    requireSave(isCounter(saveRev) && isCounter(lastSaveTime) && lastSaveTime > 0, 'save revision or time');
    requireSave(isNonnegative(autoTimer) && autoTimer < 0.25, 'autoTimer');
    requireSave([1, 10, 'max', 'milestone'].includes(buyAmount), 'buyAmount');
    requireSave(isRecord(stats) && isCounter(stats.totalClicks) && isCounter(stats.totalCollapses) &&
      isNonnegative(stats.playTimeSec), 'stats');
    requireSave(isRecord(discovered) && discovered.b001 === true, 'discovered');
    for (const [id, value] of Object.entries(discovered)) {
      requireSave(Object.hasOwn(HB.BLOCKS, id) && typeof value === 'boolean', 'discovered block');
    }
    const { totalClicks, totalCollapses, playTimeSec } = stats;
    return { version: 2, saveRev, lastSaveTime, buyAmount, autoTimer,
      discovered: { ...discovered }, stats: { totalClicks, totalCollapses, playTimeSec } };
  }

  function readAmounts(source) {
    return Object.fromEntries(amountFields.map(field => [field, readSavedAmount(source[field])]));
  }

  function readBlock(source, id) {
    requireSave(isRecord(source), id);
    const { unlocked, count, level, progress } = source;
    requireSave(typeof unlocked === 'boolean' && isCounter(count) && isCounter(level) &&
      isNonnegative(progress) && progress <= 50 && unlocked === (count > 0) && (id !== 'b001' || unlocked), id);
    return { unlocked, count, level, progress };
  }

  // v1 convergence offsets avoid replaying a large work history to validate a surge ledger.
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

  function surgeExpectation(trait, progress) {
    if (progress < 1 - 1e-9) return { completions: 0, progress };
    const { chance, refund } = trait;
    const hundredths = Math.round(refund * 100);
    let divisor = 100;
    let remainder = hundredths;
    while (remainder) [divisor, remainder] = [remainder, divisor % remainder];
    const unit = 100 / divisor;
    const assisted = unit - hundredths / divisor;
    const mean = unit - chance * (unit - assisted);
    const work = Math.floor((progress + 1e-9) * unit);
    const [limitAt, limit] = surgeLimits[chance + ':' + refund];
    let offset = limit;
    if (work < limitAt) {
      const offsets = new Float64Array(work + 1);
      for (let index = 0; index < unit; index++) offsets[index] = -index / mean;
      for (let index = unit; index <= work; index++) {
        offsets[index] = (1 - chance) * offsets[index - unit] + chance * offsets[index - assisted];
      }
      offset = offsets[work];
    }
    return { completions: work / mean + offset, progress: Math.max(0, progress - work / unit - offset * mean / unit) };
  }

  function readSavedSurge(def, block, world, source, cycle) {
    requireSave(def.trait?.type === 'surge' && block.unlocked && isRecord(source), 'surge block');
    const { cyc, progress, time, clicks, carry } = source;
    requireSave(Number.isFinite(cyc) && cyc > 0 && (cycle === undefined || cyc === cycle) &&
      isNonnegative(progress) && isNonnegative(time) && isCounter(clicks) &&
      isNonnegative(carry) && carry < 1 && carry <= block.progress, 'surge timing');
    const baseY = readSavedAmount(source.baseY);
    requireSave(!BN.isZero(baseY), 'surge yield');
    const accel = clicks && def.parents.includes('b001') ? HB.BLOCKS.b001.trait.accelSec * clicks : 0;
    const work = progress + (time + accel) / cyc;
    requireSave(isCounter(Math.floor(work * 100)), 'surge work');
    const expected = surgeExpectation(def.trait, work);
    requireSave(expected.progress + carry === block.progress, 'surge progress');

    const surge = { cyc, baseY, progress, time, clicks, carry };
    if (Object.hasOwn(source, 'credit')) {
      const { credit } = source;
      requireSave(isRecord(credit) && isNonnegative(credit.completed) && credit.completed <= expected.completions,
        'surge credit');
      const { chance, mult } = def.trait;
      const multiplier = (expected.completions - credit.completed) * (1 + chance * (mult - 1));
      const gained = BN.mul(baseY, BN.from(Number(multiplier.toPrecision(15))));
      const bases = readAmounts(credit);
      for (const field of amountFields) {
        requireSave(BN.cmp(BN.add(bases[field], gained), world[field]) === 0, 'surge ledger');
      }
      surge.credit = { completed: credit.completed, ...bases };
    }
    return surge;
  }

  function readAuto(source) {
    requireSave(isRecord(source) && isRecord(source.grants), 'auto');
    const { stage, authorized, queueSlot, phaseSec } = source;
    requireSave(isCounter(stage) && stage <= 4 && typeof authorized === 'boolean' &&
      (queueSlot === null || isSlot(queueSlot)) && isNonnegative(phaseSec), 'automation state');
    for (const [key, value] of Object.entries(source.grants)) {
      requireSave(grantKeys.includes(key) && typeof value === 'boolean', 'automation grant');
    }
    const grants = Object.fromEntries(grantKeys.map(key => [key, source.grants[key] ?? false]));
    return { stage, grants, authorized, queueSlot, phaseSec };
  }

  function readWorld(source, serializeSurgeFn, state) {
    const { id, layer, ordinal, parentId, slotIdx, collapseCount, selectedId, slots } = source;
    requireSave(isCounter(collapseCount) && typeof selectedId === 'string' && isRecord(source.blocks), 'world');
    const world = { id, layer, ordinal, parentId, slotIdx, ...readAmounts(source), collapseCount,
      ratePerSec: readSavedAmount(source.ratePerSec), localRatePerSec: readSavedAmount(source.localRatePerSec),
      selectedId, blocks: {}, auto: readAuto(source.auto), slots: null };
    if (slots !== null) {
      world.slots = { liveIds: slots.liveIds.slice(), solidMask: slots.solidMask, solidSubtotal: slots.solidSubtotal.slice() };
    }
    for (const id of Object.keys(source.blocks)) {
      requireSave(Object.hasOwn(HB.BLOCKS, id) && HB.BLOCKS[id].layer === layer, 'block layer');
    }
    for (const def of HB.BLOCKS_BY_LAYER[layer]) {
      const saved = source.blocks[def.id];
      if (!Object.hasOwn(source.blocks, def.id)) {
        const unlocked = def.id === 'b001';
        world.blocks[def.id] = { unlocked, count: unlocked ? 1 : 0, level: 0, progress: 0 };
        continue;
      }
      const block = readBlock(saved, def.id);
      world.blocks[def.id] = block;
      if (serializeSurgeFn) {
        if (def.trait?.type !== 'surge' || !block.unlocked) continue;
        const surge = serializeSurgeFn(saved, def, source, state);
        if (surge != null) block.surge = readSavedSurge(def, block, world, surge);
      } else if (Object.hasOwn(saved, 'surge')) {
        block.surge = readSavedSurge(def, block, world, saved.surge);
      }
    }
    return world;
  }

  function readV2(source, serializeSurgeFn, state) {
    requireSave(validateWorldTree(source), 'world tree');
    const { rootId, viewingWorldId, runningWorldId, createdByLayer } = source;
    const worlds = Object.fromEntries(Object.entries(source.worlds).map(([id, world]) =>
      [id, readWorld(world, serializeSurgeFn, state)]));
    return { ...readMetadata(source), rootId, viewingWorldId, runningWorldId, createdByLayer: createdByLayer.slice(), worlds };
  }

  function legacyAutomation(source, def) {
    requireSave(isRecord(source) && typeof source.unlocked === 'boolean' && isCounter(source.stacks) &&
      isCounter(source.level) && isNonnegative(source.progress) && source.progress < 1, 'v1 civilization');
    // Early v1 saves used stacks as the tech tier. This fallback is only for automation.
    const tier = Object.hasOwn(source, 'techLevel') ? source.techLevel : Math.min(10, source.stacks);
    const loopTimer = Object.hasOwn(source, 'loopTimer') ? source.loopTimer : 0;
    requireSave(isCounter(tier) && tier <= 10 && isNonnegative(loopTimer) && loopTimer < 6, 'v1 civilization tech');
    const grants = Object.fromEntries(grantKeys.map(key => [key, false]));
    if (Object.hasOwn(source, 'automations')) {
      requireSave(isRecord(source.automations), 'v1 automations');
      for (const [key, value] of Object.entries(source.automations)) {
        requireSave((key === 'auto_loop' || (key !== 'auto_solidify' && Object.hasOwn(grants, key))) &&
          typeof value === 'boolean', 'v1 automation grant');
        if (source.unlocked && key !== 'auto_loop') grants[key] = value;
      }
    }
    if (source.unlocked) {
      for (const { grantAuto } of (HB.CONVERGENCE_TECHS?.[def.id] ?? []).slice(0, tier)) {
        if (Object.hasOwn(grants, grantAuto) && grantAuto !== 'auto_solidify') grants[grantAuto] = true;
      }
    }
    return { tier: source.unlocked ? tier : 0, grants };
  }

  function legacySpeed(blocks, defs, tier) {
    let convergenceSpeed = 1;
    if (tier >= 2) convergenceSpeed *= 1.12;
    if (tier >= 5) convergenceSpeed *= 1.15;
    if (tier >= 8) convergenceSpeed *= 1.35;
    if (tier >= 9) convergenceSpeed *= 1.25;
    const freeCount = tier >= 8 ? 2 : tier >= 4 ? 1 : 0;
    let speedAdd = 0;
    for (const def of defs) {
      const block = blocks[def.id];
      if (block.unlocked && def.trait?.type === 'global_speed') {
        speedAdd += def.trait.val * (1 + 0.45 * Math.log2(block.count + freeCount));
      }
    }
    return Math.min(40, Math.min(3, 1 + speedAdd) * convergenceSpeed);
  }

  function migrateV1(source) {
    const state = readMetadata(source, true);
    requireSave(isRecord(source.layers) && isRecord(source.civBlocks) && isRecord(source.blocks), 'v1 state');
    const legacyAutos = {};
    for (const def of Object.values(HB.CIV_BLOCKS)) {
      legacyAutos[def.sourceLayer] = legacyAutomation(source.civBlocks[def.id], def);
    }

    let highest = 0;
    state.createdByLayer = [0, 0, 0, 0];
    state.worlds = {};
    for (const { id: layer } of HB.LAYERS) {
      const saved = source.layers[layer];
      requireSave(isRecord(saved) && typeof saved.unlocked === 'boolean' && isCounter(saved.collapseCount), 'v1 layer');
      const amounts = readAmounts(saved);
      if (Object.hasOwn(saved, 'ratePerSec')) readSavedAmount(saved.ratePerSec);

      const defs = HB.BLOCKS_BY_LAYER[layer];
      const blocks = Object.fromEntries(defs.map(def => [def.id, readBlock(source.blocks[def.id], def.id)]));
      const { tier = 0, grants = Object.fromEntries(grantKeys.map(key => [key, false])) } = legacyAutos[layer] ?? {};
      let speed;
      for (const def of defs) {
        const savedBlock = source.blocks[def.id];
        if (!Object.hasOwn(savedBlock, 'surge')) continue;
        speed ??= legacySpeed(blocks, defs, tier);
        blocks[def.id].surge = readSavedSurge(def, blocks[def.id], amounts, savedBlock.surge,
          Math.max(0.25, def.cycle / speed));
      }
      if (!saved.unlocked) continue;
      requireSave(layer === highest + 1, 'v1 layer unlock order');
      highest = layer;
      state.createdByLayer[layer - 1] = 1;
      const id = `w_${layer}_1`;
      const selectedId = Object.hasOwn(blocks, source.selectedId) ? source.selectedId :
        (defs.find(def => blocks[def.id].unlocked) ?? defs[0]).id;
      const stage = grants.hyper_boost ? 3 : grants.auto_unlock ? 2 : Object.values(grants).some(Boolean) ? 1 : 0;
      const world = { id, layer, ordinal: 1, parentId: null, slotIdx: null, ...amounts,
        collapseCount: saved.collapseCount, ratePerSec: BN.from(0), localRatePerSec: BN.from(0), selectedId, blocks,
        auto: { stage, grants, authorized: false, queueSlot: null, phaseSec: 0 }, slots: null };
      if (layer > 1) {
        const child = state.worlds[`w_${layer - 1}_1`];
        const liveIds = Array(slotCount).fill(null);
        liveIds[0] = child.id;
        world.slots = { liveIds, solidMask: 0, solidSubtotal: [0, 0, 0] };
        child.parentId = id;
        child.slotIdx = 0;
      }
      state.worlds[id] = world;
    }

    const { activeLayer, selectedId } = source;
    requireSave(isCounter(activeLayer) && activeLayer >= 1 && activeLayer <= highest && isId(selectedId) &&
      (Object.hasOwn(HB.BLOCKS, selectedId) || Object.hasOwn(HB.CIV_BLOCKS, selectedId)), 'v1 selection');
    state.rootId = `w_${highest}_1`;
    state.viewingWorldId = state.runningWorldId = `w_${activeLayer}_1`;
    requireSave(validateWorldTree(state), 'migrated world tree');
    migratedStates.add(state);
    return state;
  }

  // serializeSurgeFn(block, def, world, state) returns the saved surge payload, or null/undefined to omit it.
  function encode(state, now = state.lastSaveTime, serializeSurgeFn) {
    const liveWorlds = new Map();
    const pending = [state.rootId];
    while (pending.length) {
      const id = pending.pop();
      if (liveWorlds.has(id) || !Object.hasOwn(state.worlds, id)) continue;
      const world = state.worlds[id];
      liveWorlds.set(id, world);
      if (!world.slots) continue;
      for (let index = 0; index < slotCount; index++) {
        if (world.slots.solidMask & (1 << index)) continue;
        const childId = world.slots.liveIds[index];
        if (isId(childId)) pending.push(childId);
      }
    }
    const snapshot = readV2({ ...state, lastSaveTime: now, worlds: Object.fromEntries(liveWorlds) }, serializeSurgeFn, state);
    // BN's private symbol properties are runtime state, even on otherwise plain amount objects.
    return JSON.parse(JSON.stringify(snapshot));
  }

  function decode(parsed) {
    if (!isRecord(parsed)) return null;
    try {
      if (parsed.version === 2) return readV2(parsed);
      if (parsed.version === 1) return migrateV1(parsed);
    } catch {
      return null;
    }
    return null;
  }

  function isMigratedFromV1(state) {
    return migratedStates.has(state);
  }

  HB.WorldSave = { readSavedAmount, encode, decode, validateWorldTree, isMigratedFromV1 };
})(typeof window !== 'undefined' ? window : globalThis);
