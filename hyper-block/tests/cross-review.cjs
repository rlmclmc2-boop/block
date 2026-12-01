const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { existsSync, readFileSync } = require('node:fs');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');

const root = path.resolve(__dirname, '..');
const engineFiles = ['bignum.js', 'data-blocks.js', 'multiverse.js', 'world-auto.js', 'world-save.js', 'engine.js'];
const scriptText = file => readFileSync(path.join(root, 'js', file), 'utf8');
const compile = file => new vm.Script(scriptText(file), { filename: file });
const sources = engineFiles.map(compile);
const fast = process.argv.includes('--fast');
const now = 1800000000000;
const fullMask = 1023;
const day = 86400;
const firstBlock = [null, 'b001', 'b043', 'b067', 'b089'];

function fixture(extra = {}) {
  const entries = new Map();
  const localStorage = {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: key => entries.delete(key)
  };
  class FixedDate extends Date {
    static now() { return now; }
  }
  const context = vm.createContext({ console, Date: FixedDate, localStorage,
    setTimeout, clearTimeout, performance, ...extra });
  for (const script of sources) script.runInContext(context);
  return { ...context.HB, context, localStorage };
}

const plain = value => JSON.parse(JSON.stringify(value));

function closeTo(actual, expected, tolerance = 1e-8, label = '') {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ' expected ' + expected + ', got ' + actual);
}

function sameAmount(BN, actual, expected, label) {
  assert.equal(BN.cmp(actual, expected), 0,
    label + ': expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
}

function nearAmount(BN, actual, expected, label) {
  if (BN.lt(expected, 1)) return closeTo(BN.toNumber(actual), BN.toNumber(expected), 1e-8, label);
  // BigNum subtraction clamps negatives, so compare smaller/larger.
  const ratio = BN.lt(actual, expected) ? BN.div(actual, expected) : BN.div(expected, actual);
  closeTo(BN.toNumber(ratio), 1, 1e-8, label);
}

function accepted(result, label) {
  assert.equal(result?.ok, true, label + ': ' + JSON.stringify(result));
  assert.equal(typeof result.reason, 'string', label + ' reason');
  assert.equal(typeof result.worldId, 'string', label + ' worldId');
  return result.worldId;
}

function rejected(result, label) {
  assert.equal(result?.ok, false, label + ': ' + JSON.stringify(result));
  assert.ok(typeof result.reason === 'string' && result.reason.length, label + ' reason');
  assert.ok(result.worldId === null || typeof result.worldId === 'string', label + ' worldId');
}

function makeTree(hb, layer = 1, ordinal = 1) {
  const state = hb.Multiverse.createInitialState();
  const rootWorld = hb.Multiverse.createWorldNode({ layer, ordinal });
  state.rootId = state.viewingWorldId = state.runningWorldId = rootWorld.id;
  state.worlds = { [rootWorld.id]: rootWorld };
  state.createdByLayer = [0, 0, 0, 0];
  state.createdByLayer[layer - 1] = ordinal;
  return { state, rootWorld };
}

function seedCrystals(state, world, mask, folded = []) {
  assert.ok(world.slots);
  const counts = [0, 0, 0];
  for (let slot = 0; slot < 10; slot++) {
    if (mask & (1 << slot)) counts[world.layer - 2]++;
  }
  folded.forEach((count, i) => { counts[i] += count; });
  for (let i = 0; i < counts.length; i++) {
    state.createdByLayer[i] += counts[i] - world.slots.solidSubtotal[i];
  }
  world.slots.solidMask = mask;
  world.slots.solidSubtotal = counts;
}

function seedChild(hb, state, parent, slotIdx) {
  assert.equal(parent.slots.liveIds.filter(Boolean).length, 0);
  assert.equal(parent.slots.solidMask & (1 << slotIdx), 0);
  const layer = parent.layer - 1;
  const child = hb.Multiverse.createWorldNode({
    layer, ordinal: ++state.createdByLayer[layer - 1], parentId: parent.id, slotIdx
  });
  state.worlds[child.id] = child;
  parent.slots.liveIds[slotIdx] = child.id;
  return child;
}

function unlockSeed(state, world, id, level = 0) {
  Object.assign(world.blocks[id], { unlocked: true, count: 1, level });
  state.discovered[id] = true;
}

function seedCapstone(hb, state, world, level = 1000) {
  const cfg = hb.LAYER_SOLIDIFY_CFG[world.layer];
  unlockSeed(state, world, cfg.capstoneId, level);
  world.runEarned = world.totalEarned = hb.BN.from(hb.LAYERS[world.layer - 1].collapseTarget);
}

async function loadTree(hb, state) {
  assert.ok(hb.WorldSave.validateWorldTree(state), 'fixture must be a valid v2 tree');
  hb.localStorage.setItem(hb.Engine.saveKey, JSON.stringify(hb.WorldSave.encode(state, now)));
  await hb.Engine.loadFromStorage();
  const loaded = hb.Engine.getState();
  assert.equal(loaded.version, 2);
  assert.equal(loaded.rootId, state.rootId, 'engine must load the supplied tree');
  assert.equal(loaded.runningWorldId, state.runningWorldId);
  assert.equal(loaded.viewingWorldId, state.viewingWorldId);
  return loaded;
}

function recordEvents(Engine, names) {
  const events = [];
  for (const name of names) {
    Engine.on(name, event => events.push({ name, worldId: event.worldId, id: event.blockId ?? event.id }));
  }
  return events;
}

function coreBulk(Engine, seconds) {
  if (typeof Engine.tickBulk === 'function') return Engine.tickBulk(seconds, { offline: true });
  // The legacy public offline entry delegates to the engine's bulk scheduler.
  assert.equal(typeof Engine.simulateElapsed, 'function', 'missing offline bulk entry');
  return Engine.simulateElapsed(seconds);
}

function bnChecks() {
  const { BN } = fixture();
  const price = 8649097483010881;
  const balance = BN.sub(price, 0.25);
  assert.deepEqual([balance.d, balance.s], ['864909748301088075', 2]);
  for (const value of [
    '8649097483010880.75e0', '+864909748301088075e-2',
    '864909748301088.075E+1', '0.864909748301088075e16'
  ]) {
    assert.equal(BN.cmp(value, '8649097483010880.75'), 0);
    assert.equal(BN.cmp(value, price), -1);
  }
  assert.equal(BN.cmp('+9.007199254740993e15', '9007199254740993'), 0);
  assert.equal(BN.cmp('.25e-2', '0.0025'), 0);
  assert.equal(BN.cmp('-8649097483010880.75e0', 0), 0);
  assert.equal(BN.cmp(BN.add(0.25, balance), price), 0);
  const product = BN.mul(price, 0.25);
  assert.deepEqual([product.d, product.s], ['216227437075272025', 2]);
  const extended = BN.add('9007199254740993', 0.25);
  assert.deepEqual([extended.d, extended.s], ['900719925474099325', 2]);
  assert.equal(BN.toNumber(BN.pow(8, 11)), 8589934592);
  for (const delta of [-1, 0, 1]) {
    const exact = BN.from(price + delta);
    assert.equal(BN.toNumber(BN.from(plain(BN.clone(exact)))), price + delta);
    assert.equal(BN.cmp(exact, price), delta);
  }
  for (const initial of [0, '0.75', '999999999999999998', '1e30']) {
    const terms = [[1, 0.25], ['0.125', 2], ['1e-80', 0.5], ['999999999999999999', 2], ['2e30', 1]];
    const base = BN.from(initial);
    const expected = terms.reduce((acc, [amount, factor]) => BN.add(acc, BN.mul(amount, factor)), base);
    const actual = BN.sumProducts(base, terms.flatMap(([amount, factor]) => [BN.from(amount), factor]));
    assert.equal(JSON.stringify(actual), JSON.stringify(expected));
  }
  console.log('P2.3 PASS | fused production arithmetic matches ordered BigNum operations');

  {
    const base = BN.from('1e999999967');
    const zero = BN.from(0);
    const carryTerms = [BN.from('1e999999984'), 1, BN.from('9e1000000000'), 1, BN.from('9e1000000000'), 1];
    const smallTerm = BN.from('5e999999993');
    const maxExp = 1000000000;
    const saturated = { m: 9.999999, e: maxExp };
    const afterSmallTerm = { m: 9.999999500000001, e: maxExp };
    for (const [label, initial, terms, expected] of [
      ['sum carry over MAX_EXP', base, carryTerms, saturated],
      ['term after saturated sum', base, [...carryTerms, smallTerm, 1], afterSmallTerm],
      ['product carry to MAX_EXP', zero, [BN.from('9e999999999'), 2], { m: 1.8, e: maxExp }],
      ['product carry over MAX_EXP', zero, [BN.from('9e999999999'), 20], saturated],
      ['product exponent over MAX_EXP', zero, [BN.from('2e999999999'), 100], saturated],
      ['term after saturated product', base, [BN.from('2e999999999'), 100, smallTerm, 1], afterSmallTerm],
      ['BigNum factor over MAX_EXP', base, [BN.from('2e999999985'), BN.from('1e16')], saturated]
    ]) {
      let ordered = initial;
      for (let i = 0; i < terms.length; i += 2) {
        ordered = BN.add(ordered, BN.mul(terms[i], terms[i + 1]));
      }
      assert.deepEqual({ ...ordered }, expected, label + ' (ordered)');
      assert.deepEqual({ ...BN.sumProducts(initial, terms) }, expected, label);
    }
  }
  {
    const max = Number.MAX_SAFE_INTEGER;
    assert.equal(BN.toNumber(BN.div(8649097483010881, 1)), 8649097483010881);
    assert.equal(BN.toNumber(BN.div(8649097483010880, 2)), 4324548741505440);
    assert.equal(BN.toNumber(BN.div(8649097483010881, 2)), 4324548741505440.5);
    assert.equal(BN.toNumber(BN.floor(10000000000004)), 10000000000004);
    const roundTrip = amount => BN.from(JSON.parse(JSON.stringify(BN.clone(amount))));
    for (const n of [1, 2, 17]) {
      const big = roundTrip(BN.add(max, n));
      assert.equal(BN.toNumber(BN.sub(big, max)), n);
      assert.equal(BN.cmp(big, max), 1);
    }
    for (const n of [100000000000004.125, 1000000000000001.875, 7999999999999999.5]) {
      const exact = roundTrip(BN.from(n));
      assert.equal(BN.toNumber(exact), n);
      assert.equal(BN.toNumber(BN.floor(exact)), Math.floor(n));
      assert.equal(BN.toNumber(BN.ceil(exact)), Math.ceil(n));
    }
  }
  console.log('R2.8 PASS | exact division, rounding and arithmetic across MAX_SAFE_INTEGER');
  assert.equal(BN.cmp(BN.pow(2, 53), '9007199254740992'), 0);
  assert.equal(BN.toNumber(BN.sub(BN.pow(2, 53), Number.MAX_SAFE_INTEGER)), 1);
  {
    const q = BN.from(JSON.parse(JSON.stringify(BN.div(8649097483010881, 2))));
    assert.equal(BN.toNumber(BN.sub(q, 4324548741505440)), 0.5);
    assert.equal(BN.toNumber(BN.mul(q, 2)), 8649097483010881);
    assert.equal(BN.toNumber(BN.add(q, 1)), 4324548741505441.5);
    assert.equal(BN.toNumber(BN.add(0.5, q)), 4324548741505441);
    assert.equal(BN.toNumber(BN.sub('9007199254740993', q)), 4682650513235552.5);
    console.log('R3.5 PASS | mixed arithmetic preserves serialized half-unit precision');
    const roundTrip = value => BN.from(JSON.parse(JSON.stringify(value)));
    const above = roundTrip(BN.add(q, 0.25));
    const below = roundTrip(BN.sub(q, 0.25));
    assert.equal(BN.toNumber(BN.sub(above, q)), 0.25);
    assert.equal(BN.toNumber(BN.sub(q, below)), 0.25);
    assert.equal(BN.cmp(above, q), 1);
    assert.equal(BN.cmp(below, q), -1);
    assert.equal(BN.mul(above, 4).x, '17298194966021763');
    assert.equal(BN.mul(below, 4).x, '17298194966021761');
    const product = roundTrip(BN.mul(roundTrip(BN.mul(q, 3)), 2));
    assert.equal(product.x, '25947292449032643');
    assert.equal(BN.cmp(product, 25947292449032643n), 0);
    console.log('Final P1.3 PASS | quarter-unit arithmetic, scaled integers and serialized exact product');
  }
}

async function precisePurchases() {
  const hb = fixture();
  const { Engine, BN } = hb;
  for (const [id, action, level, count, price] of [
    ['b001', 'upgrade', 229, 1, '8649097483010881'],
    ['b002', 'build', 0, 11, '85899345920'],
    ['b002', 'build', 0, 18, '180143985094819840']
  ]) {
    for (const delta of [-1n, 0n, 1n]) {
      const { state, rootWorld } = makeTree(hb);
      unlockSeed(state, rootWorld, id, level);
      rootWorld.blocks[id].count = count;
      const balance = String(BigInt(price) + delta);
      rootWorld.currency = BN.from(balance);
      await loadTree(hb, state);
      const world = Engine.getWorld(rootWorld.id);
      const quote = action === 'upgrade' ? Engine.getUpgradeCost(id, 1, world.id).cost :
        Engine.getExpandCost(id, world.id);
      sameAmount(BN, quote, price, id + ' exact quote');
      const result = Engine.act(world.id, id, action, 1);
      if (delta < 0n) rejected(result, id + ' one unit short');
      else accepted(result, id + ' purchase at exact precision');
      sameAmount(BN, world.currency, delta < 0n ? balance : Number(delta), id + ' exact post-purchase amount');
    }
  }
}


function checkCrystal(Engine, parentId, slotIdx) {
  const slot = Engine.getSlotDefs(parentId)[slotIdx];
  assert.equal(slot.status, 'solid');
  assert.equal(slot.worldId, null);
  assert.equal(slot.weight, 1);
  assert.equal(slot.canOpen, false);
  rejected(Engine.enterSlot(parentId, slotIdx), 'crystal entry');
}

async function firstAscension() {
  for (let layer = 1; layer <= 3; layer++) {
    const hb = fixture();
    const { Engine, BN } = hb;
    const { state, rootWorld: child } = makeTree(hb, layer);
    if (layer > 1) seedCrystals(state, child, fullMask, layer === 3 ? [100] : []);
    const before = await loadTree(hb, state);
    rejected(Engine.collapseWorld(child.id), 'premature collapse');
    assert.equal(Engine.getState().rootId, before.rootId);

    seedCapstone(hb, state, child);
    await loadTree(hb, state); // Reload the prepared save before submitting.
    const subtotal = child.slots ? [...child.slots.solidSubtotal] : [0, 0, 0];
    subtotal[layer - 1]++;
    let commits = 0;
    Engine.on('collapse', event => {
      commits++;
      assert.ok(event.worldId, 'collapse event carries its worldId');
      const committed = Engine.getState();
      const parent = Engine.getWorld(committed.rootId);
      assert.equal(parent.layer, layer + 1);
      assert.equal(parent.slots.solidMask, 1);
      assert.equal(parent.slots.liveIds[0], null);
      assert.deepEqual([...parent.slots.solidSubtotal], subtotal);
      sameAmount(BN, parent.currency, 1, 'first ascension reward');
      assert.equal(committed.viewingWorldId, parent.id);
      assert.equal(committed.runningWorldId, parent.id);
      assert.equal(parent.selectedId, 'slot_0');
      assert.ok(!Engine.getWorld(child.id));
      rejected(Engine.collapseWorld(child.id), 'reentrant duplicate submission during event');
    });
    const events = recordEvents(Engine, ['solidify']);
    accepted(Engine.collapseWorld(child.id), 'first collapse');
    assert.equal(commits, 1);
    assert.equal(events.length, 1);
    assert.ok(events[0].worldId, 'solidify event carries its worldId');
    const after = Engine.getState();
    assert.equal(after.createdByLayer[layer], 1);
    assert.equal(after.stats.totalCollapses, 1);
    assert.deepEqual(Object.keys(after.worlds), [after.rootId]);
    checkCrystal(Engine, after.rootId, 0);
    rejected(Engine.collapseWorld(child.id), 'repeated collapse');
    await loadTree(hb, after);
    rejected(Engine.collapseWorld(child.id), 'stale collapse after reload');
    sameAmount(BN, Engine.getWorld(after.rootId).currency, 1, 'reward after reload');
    assert.equal(Engine.getState().createdByLayer[layer], 1);
    assert.equal(Engine.getState().stats.totalCollapses, 1);
    assert.equal(commits, 1);
  }
}

function canReach(Engine, id, worldId) {
  if (typeof Engine.canReachLockedBlock === 'function') return Engine.canReachLockedBlock(id, worldId);
  const preview = Engine.getPurchasePreview(id, 'build', 1, worldId);
  return preview?.reachable ?? preview?.canReach ?? (preview != null && preview.ok !== false);
}

async function openingGates() {
  for (let layer = 2; layer <= 4; layer++) {
    const hb = fixture();
    const { Engine, BN } = hb;
    const id = firstBlock[layer];
    const { state, rootWorld } = makeTree(hb, layer);
    const worldId = rootWorld.id;
    seedCrystals(state, rootWorld, 511);
    rootWorld.currency = BN.from('1e9');
    rootWorld.auto.grants.auto_unlock = true;
    await loadTree(hb, state);
    accepted(Engine.selectWorld(worldId), id + ' select parent');
    accepted(Engine.toggleAutoAuth(worldId, true), id + ' auth');
    assert.equal(canReach(Engine, id, worldId), false, id + ' nine slots, rich');
    const locked = Engine.getPurchasePreview(id, 'build', 1, worldId);
    assert.ok(locked == null || (locked.reachable ?? locked.canReach ?? locked.ok) === false,
      id + ' preview must share the nine-slot lock');
    rejected(Engine.act(worldId, id, 'build', 1), id + ' nine-slot manual purchase');
    coreBulk(Engine, 12);
    assert.equal(Engine.getWorld(worldId).blocks[id].unlocked, false, id + ' nine-slot auto purchase');
    sameAmount(BN, Engine.getWorld(worldId).currency,
      BN.add(rootWorld.currency, 12 * 9 * hb.LAYER_SOLIDIFY_CFG[layer - 1].directIncomePerSec),
      id + ' nine-slot direct income');

    seedCrystals(state, rootWorld, fullMask);
    rootWorld.currency = BN.from(0);
    await loadTree(hb, state);
    assert.equal(canReach(Engine, id, worldId), true, id + ' ten slots are reachable');
    const preview = Engine.getPurchasePreview(id, 'build', 1, worldId);
    assert.ok(preview, id + ' has a purchase preview after opening');
    assert.notEqual(preview.affordable ?? preview.canAfford ?? preview.canBuy, true);
    rejected(Engine.act(worldId, id, 'build', 1), id + ' ten slots without funds');
    const cost = Engine.getBlockUnlockCost(id, worldId);
    assert.ok(BN.gt(cost, 0), id + ' positive unlock quote');
    sameAmount(BN, cost, [null, null, 100, 200, 450][layer], id + ' unlock price');
    rootWorld.currency = cost;
    await loadTree(hb, state);
    const events = recordEvents(Engine, ['unlock']);
    accepted(Engine.act(worldId, id, 'build', 1), id + ' ten slots at exact price');
    const world = Engine.getWorld(worldId);
    assert.equal(world.blocks[id].unlocked, true);
    sameAmount(BN, world.currency, 0, id + ' exact unlock debit');
    assert.deepEqual(events, [{ name: 'unlock', worldId, id }]);
  }
}

function checkCounts(hb, state, expected) {
  for (let layer = 2; layer <= 4; layer++) {
    const summary = hb.Multiverse.getPenetrationForLayer(hb.Multiverse.rebuildPenetration(state), layer);
    assert.deepEqual(Array.from(summary.bySource, row => row.solidCount), expected.slice(0, layer - 1));
  }
  assert.ok(hb.WorldSave.validateWorldTree(state), 'post-transaction tree is valid');
}

async function globalAccounting() {
  const hb = fixture();
  const { Engine, Multiverse, BN } = hb;
  const { state, rootWorld } = makeTree(hb, 3);
  seedCrystals(state, rootWorld, 1, [10]);
  const parent = seedChild(hb, state, rootWorld, 1);
  const parentId = parent.id;
  state.createdByLayer[1] = 3; // A third L2 was created historically.
  seedCrystals(state, parent, 5);
  parent.currency = BN.from('1e12');
  const child = seedChild(hb, state, parent, 4);
  const childId = child.id;
  state.runningWorldId = childId;
  seedCapstone(hb, state, child);
  checkCounts(hb, state, [12, 1, 0]);

  const pureState = hb.WorldSave.decode(hb.WorldSave.encode(state));
  const orphan = Multiverse.createWorldNode({ layer: 1, ordinal: 999, parentId, slotIdx: 9 });
  pureState.worlds[orphan.id] = orphan; // A malformed, unlinked candidate must never be consumed.
  assert.deepEqual(Array.from(Multiverse.solidifyAllUnfrozen(pureState, 1), row => row.solidifiedWorldId), [childId]);
  assert.equal(pureState.worlds[orphan.id], orphan);
  delete pureState.worlds[orphan.id];
  assert.equal(Multiverse.solidifyAllUnfrozen(pureState, 1).length, 0);
  assert.equal(pureState.worlds[parentId].slots.solidMask, 21);
  checkCounts(hb, pureState, [13, 1, 0]);

  // Use an earlier ordinal for the concurrency check so the first slot stays alive.
  const early = hb.WorldSave.decode(hb.WorldSave.encode(state));
  early.createdByLayer[1] = 2;
  const live = await loadTree(hb, early);
  const before = live.worlds[parentId].currency;
  const ordinal = live.createdByLayer[0];
  rejected(Engine.createSlot(parentId, 3), 'parallel live slot');
  assert.equal(live.worlds[parentId].slots.liveIds[3], null);
  assert.equal(live.createdByLayer[0], ordinal);
  sameAmount(BN, live.worlds[parentId].currency, before, 'no parallel-slot fee');

  await loadTree(hb, state);
  coreBulk(Engine, 4);
  const settled = Engine.getState();
  assert.equal(settled.worlds[parentId].slots.solidMask, 21);
  checkCounts(hb, settled, [13, 1, 0]);
  for (const slot of [1, 3, 5, 6, 7, 8, 9]) {
    const def = Engine.getSlotDefs(parentId)[slot];
    assert.equal(def.status, 'empty', '#'+slot+' stays empty under global auto');
    assert.equal(def.weight, 0);
  }
  coreBulk(Engine, 4);
  assert.equal(settled.worlds[parentId].slots.solidMask, 21);
  assert.equal(settled.createdByLayer[0], ordinal);
  checkCounts(hb, settled, [13, 1, 0]);

  const openedId = accepted(Engine.createSlot(parentId, 3), 'open one new global-auto slot');
  assert.equal(Engine.getState().createdByLayer[0], ordinal + 1, 'only one new L1 is created');
  if (Engine.getWorld(openedId)) {
    const created = hb.WorldSave.decode(hb.WorldSave.encode(Engine.getState()));
    seedCapstone(hb, created, created.worlds[openedId]);
    created.runningWorldId = openedId;
    await loadTree(hb, created);
    coreBulk(Engine, 4);
  }
  assert.equal(Engine.getWorld(parentId).slots.solidMask, 29);
  assert.ok(!Engine.getWorld(openedId));
  checkCounts(hb, Engine.getState(), [14, 1, 0]);
  const ready = hb.WorldSave.decode(hb.WorldSave.encode(Engine.getState()));
  const readyParent = ready.worlds[parentId];
  seedCrystals(ready, readyParent, fullMask);
  seedCapstone(hb, ready, readyParent);
  await loadTree(hb, ready);
  accepted(Engine.solidifyWorld(parentId), 'fold parent');
  const folded = Engine.getState();
  assert.equal(folded.worlds[rootWorld.id].slots.solidMask, 3);
  assert.deepEqual([...folded.worlds[rootWorld.id].slots.solidSubtotal], [20, 2, 0]);
  checkCounts(hb, folded, [20, 2, 0]);
  rejected(Engine.solidifyWorld(parentId), 'repeat parent fold');
  await loadTree(hb, folded);
  checkCounts(hb, Engine.getState(), [20, 2, 0]);
}

async function safeRetirement() {
  for (const retiringIsViewed of [true, false]) {
    const hb = fixture();
    const { Engine, BN } = hb;
    const { state, rootWorld } = makeTree(hb, 3);
    const middle = seedChild(hb, state, rootWorld, 2);
    seedCrystals(state, middle, 1);
    const leaf = seedChild(hb, state, middle, 5);
    seedCapstone(hb, state, leaf);
    middle.currency = rootWorld.currency = BN.from('1e10');
    await loadTree(hb, state);

    // A parent can be viewed while its leaf runs, or the leaf can be viewed while its ancestor runs.
    const preserved = rootWorld.id;
    accepted(Engine.selectWorld(retiringIsViewed ? leaf.id : preserved), 'set viewing world');
    accepted(Engine.setRunningWorld(retiringIsViewed ? preserved : leaf.id), 'set running world');
    assert.equal(Engine.getViewingWorld().id, retiringIsViewed ? leaf.id : preserved);
    assert.equal(Engine.getActiveWorld().id, retiringIsViewed ? preserved : leaf.id);
    const breadcrumb = Engine.getBreadcrumb(leaf.id);
    assert.deepEqual(Array.from(breadcrumb, crumb => crumb.worldId), [rootWorld.id, middle.id, leaf.id]);
    accepted(Engine.solidifyWorld(leaf.id), 'retire selected world');
    assert.equal(Engine.getViewingWorld().id, retiringIsViewed ? middle.id : preserved);
    assert.equal(Engine.getActiveWorld().id, retiringIsViewed ? preserved : middle.id);
    assert.equal(Engine.getWorld(middle.id).selectedId, 'slot_5');
    assert.ok(!Engine.getWorld(leaf.id));
    const balances = [middle.id, rootWorld.id].map(id => Engine.getWorld(id).currency);
    for (const [id, action] of [['b001', 'click'], ['b001', 'upgrade'], ['b043', 'build']]) {
      rejected(Engine.act(leaf.id, id, action, 1), 'delayed ' + action + ' with retired worldId');
    }
    for (const [i, id] of [middle.id, rootWorld.id].entries()) {
      sameAmount(BN, Engine.getWorld(id).currency, balances[i], 'unchanged ancestor balance');
    }
  }
}


function checkPenetration(hb, expectedCounts, expectedWeights) {
  const totals = [];
  for (let target = 2; target <= 4; target++) {
    const summary = hb.Engine.getPenetrationSummary(target);
    assert.deepEqual(Array.from(summary.bySource, row => row.sourceLayer),
      Array.from({ length: target - 1 }, (_, i) => i + 1));
    let expectedMult = 1;
    for (const row of summary.bySource) {
      const source = row.sourceLayer;
      const route = hb.LAYER_SOLIDIFY_CFG[source].penetrationWeights[target];
      const solid = expectedCounts[source - 1];
      const live = expectedWeights[source - 1];
      assert.equal(row.solidCount, solid, 'L' + source + ' crystal count');
      closeTo(row.liveWeight, live, 1e-8, 'L' + source + ' live weight');
      const bonus = Math.min(route.maxBonus, route.weight * Math.min(route.capacity, solid + live));
      closeTo(row.mult, 1 + bonus, 1e-8, 'L' + source + ' → L' + target);
      assert.ok(row.mult <= 1 + route.maxBonus, 'source path exceeded its cap');
      expectedMult += bonus;
    }
    closeTo(summary.mult, expectedMult, 1e-8, 'L' + target + ' additive penetration');
    totals.push(summary.mult);
  }
  return totals;
}

async function penetrationAndFingertip() {
  const hb = fixture();
  const { Engine, Multiverse, BN } = hb;
  for (let layer = 1; layer <= 3; layer++) {
    const rateAt = u => (1 + hb.LAYER_SOLIDIFY_CFG[layer].rRef) ** u - 1;
    assert.equal(Multiverse.calcSlotWeight(BN.from(0), layer), 0);
    for (const [u, expected] of [[0.25, 0.05], [1, 0.85]]) {
      const weight = x => Multiverse.calcSlotWeight(BN.from(rateAt(x)), layer);
      closeTo(weight(u), expected);
      assert.ok(weight(u - 1e-6) < weight(u) && weight(u + 1e-6) > weight(u));
    }
    closeTo(Multiverse.calcSlotWeight(BN.from('1e1000'), layer), 0.95);
  }

  const { state, rootWorld } = makeTree(hb, 4);
  seedCrystals(state, rootWorld, 1, [1]);
  const l3 = seedChild(hb, state, rootWorld, 2);
  seedCrystals(state, l3, 1, [1]);
  const l2 = seedChild(hb, state, l3, 2);
  seedCrystals(state, l2, 1);
  const l1 = seedChild(hb, state, l2, 2);
  for (const world of [l3, l2, l1]) {
    unlockSeed(state, world, world.layer === 1 ? 'b002' : firstBlock[world.layer]);
  }
  unlockSeed(state, rootWorld, 'b105');
  rootWorld.currency = BN.from('1e30');
  state.runningWorldId = l1.id;
  const noCrystals = hb.WorldSave.decode(hb.WorldSave.encode(state));
  for (const world of Object.values(noCrystals.worlds)) {
    if (world.slots) {
      world.slots.solidMask = 0;
      world.slots.solidSubtotal.fill(0);
    }
  }
  const receiving = [[l2.id, 'b043'], [l3.id, 'b067'], [rootWorld.id, 'b105']];
  await loadTree(hb, noCrystals);
  const unscaled = receiving.map(([worldId, id], i) => ({
    yield: Engine.getBlockYield(id, undefined, worldId),
    local: Engine.getWorld(worldId).localRatePerSec,
    mult: Engine.getPenetrationSummary(i + 2).mult
  }));
  await loadTree(hb, state);
  const local = [l1, l2, l3].map(w => Engine.canSolidify(w.id));
  assert.ok(local.every(row => BN.gt(row.localRate, 0)), 'fixture must have three producing live sources');
  assert.equal(local[0].ok, false);
  const weights = local.map((row, index) => Multiverse.calcSlotWeight(row.localRate, index + 1));
  const baseline = checkPenetration(hb, [3, 1, 1], weights);
  for (const [i, [worldId, id]] of receiving.entries()) {
    const control = unscaled[i];
    assert.ok(BN.gt(control.yield, 0), 'nonzero control yield ' + id);
    sameAmount(BN, Engine.getWorld(worldId).localRatePerSec, control.local, 'penetration-free local rate ' + id);
    nearAmount(BN, Engine.getBlockYield(id, undefined, worldId), BN.mul(control.yield, baseline[i] / control.mult),
      'apply additive penetration exactly once to ' + id);
  }
  const yields = [l1, l2, l3].map(world =>
    Engine.getBlockYield(world.layer === 1 ? 'b001' : firstBlock[world.layer], undefined, world.id));
  const revision = Engine.getPenetrationSummary(4).rev;
  accepted(Engine.act(rootWorld.id, 'b107', 'build', 1), 'buy primordial fingertip');
  const verify = () => {
    for (const [i, world] of [l1, l2, l3].entries()) {
      const current = Engine.canSolidify(world.id);
      sameAmount(BN, Engine.getWorld(world.id).localRatePerSec, local[i].localRate, 'stored local rate');
      sameAmount(BN, current.localRate, local[i].localRate, 'eligibility local rate');
      sameAmount(BN, current.threshold, local[i].threshold, 'eligibility threshold');
      assert.equal(current.ok, local[i].ok);
      assert.equal(current.reason, local[i].reason);
      closeTo(current.weight, local[i].weight);
      const yieldAfter = Engine.getBlockYield(world.layer === 1 ? 'b001' : firstBlock[world.layer], undefined, world.id);
      nearAmount(BN, yieldAfter, BN.mul(yields[i], i === 0 ? 10 : 1), 'b107 effective yield');
    }
    assert.deepEqual(checkPenetration(hb, [3, 1, 1], weights), baseline);
  };
  verify();
  assert.equal(Engine.getPenetrationSummary(4).rev, revision, 'a local/external aura is not penetration');
  accepted(Engine.selectWorld(l1.id), 'switch to boosted world');
  const beforeClick = Engine.getWorld(l1.id).currency;
  accepted(Engine.act(l1.id, 'b001', 'click', 1), 'boosted click');
  nearAmount(BN, BN.sub(Engine.getWorld(l1.id).currency, beforeClick), BN.mul(yields[0], 10),
    'b107 applies once on the actual click');
  accepted(Engine.selectWorld(rootWorld.id), 'switch back');
  await loadTree(hb, Engine.getState());
  verify();

  const capTree = makeTree(hb, 4);
  seedCrystals(capTree.state, capTree.rootWorld, fullMask, [1000, 100]);
  await loadTree(hb, capTree.state);
  const capped = checkPenetration(hb, [1000, 100, 10], [0, 0, 0]);
  assert.ok(capped.every((mult, i) => mult > baseline[i]));
  console.log('  penetration L2/L3/L4: ' + baseline.map((value, i) =>
    value.toFixed(4) + 'x → ' + capped[i].toFixed(4) + 'x').join(' | '));
}

function legacyFixture(hb, tier, lastSaveTime = now) {
  const highestLayer = tier === 10 ? 4 : 2;
  const layers = Object.fromEntries(hb.LAYERS.map(({ id }) => [id, {
    unlocked: id <= highestLayer, collapseCount: id,
    currency: hb.BN.from(id === 1 ? '8649097483010880.75' : id * 100),
    runEarned: hb.BN.from(id * 100), totalEarned: hb.BN.from(id * 200)
  }]));
  const blocks = Object.fromEntries(hb.BLOCK_LIST.map(({ id }) => {
    const unlocked = id === 'b001' || id === 'b002' || (tier === 10 && firstBlock.slice(2).includes(id));
    return [id, { unlocked, count: unlocked ? 1 : 0, level: unlocked ? 5 : 0, progress: unlocked ? 0.125 : 0 }];
  }));
  const civBlocks = Object.fromEntries(Object.values(hb.CIV_BLOCKS).map(({ id, sourceLayer }) => [id, {
    unlocked: sourceLayer < highestLayer, stacks: tier === 10 ? 50000 : tier, level: 0, progress: 0,
    ...(tier === 10 ? { techLevel: 10, loopTimer: 5.75 } : {}),
    automations: { auto_click: true, auto_loop: tier === 10 }
  }]));
  const discovered = Object.fromEntries(Object.entries(blocks).filter(([, block]) => block.unlocked).map(([id]) => [id, true]));
  return { version: 1, saveRev: 7, lastSaveTime, activeLayer: 1, selectedId: 'b001',
    layers, blocks, civBlocks, discovered, buyAmount: 1, autoTimer: 0,
    stats: { totalClicks: 8, totalCollapses: 3, playTimeSec: 15 } };
}

async function migration() {
  for (const tier of [1, 10]) {
    const hb = fixture();
    const { WorldSave, Engine, BN } = hb;
    const legacy = legacyFixture(hb, tier);
    const migrated = WorldSave.decode(plain(legacy));
    assert.ok(migrated && WorldSave.isMigratedFromV1(migrated), 'decode v1 tier ' + tier);
    assert.equal(migrated.saveRev, 7);
    assert.equal(migrated.lastSaveTime, now);
    assert.deepEqual(plain(migrated.stats), legacy.stats);
    assert.equal(migrated.viewingWorldId, 'w_1_1');
    assert.equal(migrated.runningWorldId, 'w_1_1');
    for (const world of Object.values(migrated.worlds)) {
      const old = legacy.layers[world.layer];
      for (const key of ['currency', 'runEarned', 'totalEarned']) sameAmount(BN, world[key], old[key], key);
      assert.equal(world.collapseCount, old.collapseCount);
      for (const [id, block] of Object.entries(world.blocks)) assert.deepEqual(plain(block), legacy.blocks[id], id);
      if (world.slots) {
        assert.equal(world.slots.solidMask, 0);
        assert.deepEqual([...world.slots.solidSubtotal], [0, 0, 0]);
        assert.equal(world.slots.liveIds[0], 'w_' + (world.layer - 1) + '_1');
      }
      assert.ok(!Object.hasOwn(world.auto.grants, 'auto_loop'));
      assert.equal(world.auto.grants.auto_solidify, false);
    }
    const grants = migrated.worlds.w_1_1.auto.grants;
    assert.equal(grants.auto_click, true);
    for (const name of ['auto_upgrade', 'auto_expand', 'auto_unlock', 'hyper_boost']) {
      assert.equal(grants[name], tier === 10, 'legacy entitlement ' + name);
    }
    assert.equal(migrated.worlds.w_1_1.auto.authorized, false);
    const encoded = WorldSave.encode(migrated);
    for (const removed of ['techLevel', 'auto_loop', 'stacks', 'loopTimer']) {
      assert.ok(!JSON.stringify(encoded).includes('"' + removed + '"'));
    }

    hb.localStorage.setItem(Engine.saveKey, JSON.stringify(legacy));
    await Engine.loadFromStorage();
    assert.equal(Engine.getState().version, 2);
    checkCounts(hb, Engine.getState(), [0, 0, 0]);
    sameAmount(BN, Engine.getWorld('w_1_1').currency, legacy.layers[1].currency, 'engine-loaded exact balance');
    if (tier === 10) {
      // Test each migrated grant set in a pre-purchase parent with nine solid slots.
      for (let layer = 2; layer <= 4; layer++) {
        const { state: preGate, rootWorld: world } = makeTree(hb, layer);
        const worldId = world.id;
        seedCrystals(preGate, world, 511);
        world.currency = BN.from('1e8');
        world.auto = WorldSave.decode(encoded).worlds[worldId].auto;
        world.auto.authorized = true;
        await loadTree(hb, preGate);
        const before = Engine.getWorld(worldId).currency;
        assert.equal(canReach(Engine, firstBlock[layer], worldId), false);
        rejected(Engine.act(worldId, firstBlock[layer], 'build', 1), 'max legacy tech cannot bypass nine slots');
        rejected(Engine.act(worldId, 'civ_l' + (layer - 1), 'upgrade', 1), 'legacy crystal command is retired');
        coreBulk(Engine, 12);
        const settled = Engine.getWorld(worldId);
        const due = 9 * hb.LAYER_SOLIDIFY_CFG[layer - 1].directIncomePerSec * 12;
        closeTo(BN.toNumber(BN.sub(settled.currency, before)), due, 1e-7,
          'max-tech legacy save earns only actual slot income over two former loop intervals');
        assert.equal(settled.slots.solidMask, 511);
        assert.equal(settled.blocks[firstBlock[layer]].unlocked, false);
      }
    }
  }
}

function offlineTree(hb, firstBeat) {
  const { state, rootWorld } = makeTree(hb, 3);
  seedCrystals(state, rootWorld, 1, [10]);
  const parent = seedChild(hb, state, rootWorld, 1);
  seedCrystals(state, parent, 511);
  const leaf = seedChild(hb, state, parent, 9);
  const capstone = hb.LAYER_SOLIDIFY_CFG[1].capstoneId;
  for (const def of hb.BLOCKS_BY_LAYER[1]) {
    if (def.id !== capstone) unlockSeed(state, leaf, def.id, 100);
  }
  leaf.currency = hb.BN.from('1e40');
  const profile = hb.WorldAuto.computeAutoProfile(leaf, parent, state);
  leaf.auto.phaseSec = 1 / profile.autoSolidifyRatePerSec - firstBeat;
  parent.currency = hb.BN.from(100);
  parent.auto.grants.auto_unlock = parent.auto.authorized = true;
  state.runningWorldId = state.viewingWorldId = leaf.id;
  return { state, parentId: parent.id, leafId: leaf.id };
}

function compareSettlements(hb, actual, expected, label) {
  assert.deepEqual([actual.rootId, actual.viewingWorldId, actual.runningWorldId, ...actual.createdByLayer],
    [expected.rootId, expected.viewingWorldId, expected.runningWorldId, ...expected.createdByLayer], label);
  assert.deepEqual(Object.keys(actual.worlds).sort(), Object.keys(expected.worlds).sort(), label);
  for (const [id, world] of Object.entries(actual.worlds)) {
    const reference = expected.worlds[id];
    assert.deepEqual(plain(world.slots), plain(reference.slots), label + ' slots ' + id);
    for (const field of ['currency', 'runEarned', 'totalEarned', 'localRatePerSec', 'ratePerSec']) {
      nearAmount(hb.BN, world[field], reference[field], label + ' ' + id + ' ' + field);
    }
    for (const [blockId, block] of Object.entries(world.blocks)) {
      const peer = reference.blocks[blockId];
      assert.deepEqual([block.unlocked, block.count, block.level], [peer.unlocked, peer.count, peer.level],
        label + ' building ' + blockId);
      closeTo(block.progress, peer.progress, 1e-7, label + ' progress ' + blockId);
    }
  }
}

async function offlineSettlement() {
  const hb = fixture();
  const { Engine, BN } = hb;
  const firstBeat = 0.25;
  const { state, parentId, leafId } = offlineTree(hb, firstBeat);
  const seconds = 7 * day;
  await loadTree(hb, state);
  const bulkEvents = recordEvents(Engine, ['solidify', 'unlock']);
  const start = performance.now();
  coreBulk(Engine, seconds);
  const elapsed = performance.now() - start;
  console.log('  7-day offline core: ' + elapsed.toFixed(3) + ' ms (budget < 50 ms)');
  const whole = Engine.getState();
  const wholeEvents = bulkEvents.slice();
  const initial = await loadTree(hb, state);
  assert.equal(Engine.canSolidify(leafId).ok, false);
  assert.equal(canReach(Engine, 'b043', parentId), false);
  assert.ok(initial.worlds[leafId]);
  const events = recordEvents(Engine, ['solidify', 'unlock']);
  const checkBoundary = () => {
    assert.equal(Engine.getWorld(parentId).slots.solidMask, fullMask);
    assert.equal(Engine.getWorld(parentId).blocks.b043.unlocked, true);
    assert.ok(!Engine.getWorld(leafId));
    assert.deepEqual(events, [
      { name: 'unlock', worldId: leafId, id: 'b042' },
      { name: 'solidify', worldId: leafId, id: undefined },
      { name: 'unlock', worldId: parentId, id: 'b043' }
    ]);
  };
  const weight = Engine.getSlotDefs(parentId)[9].weight;
  assert.ok(weight > 0 && weight < 1);
  Engine.tick(firstBeat);
  checkBoundary();
  const oldIncome = (9 + weight) * hb.LAYER_SOLIDIFY_CFG[1].directIncomePerSec * firstBeat;
  nearAmount(BN, Engine.getWorld(parentId).totalEarned, BN.from(oldIncome), 'old live weight through the event beat');
  rejected(Engine.solidifyWorld(leafId), 'manual submit racing with completed auto-solidify');
  const onlineBoundary = Engine.getState();

  await loadTree(hb, state);
  events.length = 0;
  coreBulk(Engine, firstBeat);
  checkBoundary();
  compareSettlements(hb, Engine.getState(), onlineBoundary, 'online and offline event beat');
  await loadTree(hb, Engine.getState()); // Save/reload exactly at solidify → gate → parent buy.
  coreBulk(Engine, seconds - firstBeat);
  const split = Engine.getState();
  const splitEvents = events.slice();

  compareSettlements(hb, whole, split, 'whole vs save/reload at the event boundary');
  assert.deepEqual(wholeEvents, splitEvents, 'bulk and segmented purchase order');
  assert.equal(wholeEvents.filter(row => row.name === 'unlock' && row.id === 'b043').length, 1);

  await loadTree(hb, state);
  events.length = 0;
  Engine.tick(firstBeat);
  checkBoundary();
  for (let elapsedSec = firstBeat; elapsedSec < seconds;) {
    const span = Math.min(fast ? 6 * 3600 : 3600, seconds - elapsedSec);
    coreBulk(Engine, span);
    elapsedSec += span;
  }
  compareSettlements(hb, whole, Engine.getState(), 'whole vs continuous chronological windows');
  assert.deepEqual(events, splitEvents);
  assert.ok(elapsed < 50, 'seven-day core settlement exceeded 50 ms');
}


function progressionTree(hb, layer, ordinal, endgame = false) {
  const tree = makeTree(hb, layer < 4 && ordinal > 1 ? layer + 1 : layer, layer === 4 ? ordinal : 1);
  const { state, rootWorld } = tree;
  let parent = rootWorld;
  if (rootWorld.layer !== layer) {
    seedCrystals(state, rootWorld, (1 << (ordinal - 1)) - 1);
    parent = seedChild(hb, state, rootWorld, ordinal - 1);
  }
  if (endgame) unlockSeed(state, parent, 'b098');
  parent.currency = hb.BN.from('1e12');
  return { state, parent };
}

function assertCoreGrants(profile) {
  for (const grant of ['auto_click', 'auto_expand', 'auto_upgrade']) assert.equal(profile.grants[grant], true, grant);
}

async function progression() {
  for (let layer = 2; layer <= 4; layer++) {
    const hb = fixture();
    const { Engine, WorldAuto, BN } = hb;
    const samples = [];
    for (const ordinal of [1, 2]) {
      let prior;
      for (let slot = 0; slot < 10; slot++) {
        const { state, parent } = progressionTree(hb, layer, ordinal);
        const child = seedChild(hb, state, parent, slot);
        const profile = WorldAuto.computeAutoProfile(child, parent, state);
        if (ordinal === 1) {
          assert.equal(profile.stage, slot === 0 ? 0 : slot === 1 ? 1 : 2);
          assert.equal(profile.grants.auto_unlock, slot >= 2);
          assert.equal(profile.grants.auto_solidify, false);
          if (slot > 0) assertCoreGrants(profile);
          if (prior) {
            assert.ok(profile.speedBoostMult > prior.speedBoostMult);
            assert.ok(profile.freeLevel >= prior.freeLevel && profile.freeCount >= prior.freeCount);
          }
        } else {
          assertCoreGrants(profile);
          assert.equal(profile.grants.hyper_boost, true);
          assert.equal(profile.stage, slot < 2 ? 2 : 3);
          assert.equal(profile.grants.auto_unlock, slot > 0);
          assert.equal(profile.grants.auto_solidify, slot >= 2);
          assert.equal(profile.autoSolidifyRatePerSec > 0, slot >= 2);
          if (prior) {
            assert.ok(slot < 3 ? profile.speedBoostMult > prior.speedBoostMult :
              profile.speedBoostMult === prior.speedBoostMult);
          } else {
            assert.ok(profile.speedBoostMult > 1);
          }
        }
        prior = profile;
        if ([0, 1, 2, 9].includes(slot)) {
          samples.push('#' + ordinal + '/slot' + slot + ' ' + profile.speedBoostMult + 'x');
        }

        // For upper-layer samples, the child's own gate is earned before sampling its main line.
        if (ordinal === 2 && (slot < 2 || !fast || slot === 2 || slot === 9)) {
          if (child.slots) seedCrystals(state, child, fullMask);
          child.currency = BN.from('1e40');
          if (slot >= 2) {
            const capstone = hb.LAYER_SOLIDIFY_CFG[child.layer].capstoneId;
            for (const def of hb.BLOCKS_BY_LAYER[child.layer]) {
              if (def.id !== capstone) unlockSeed(state, child, def.id, 100);
            }
          }
          state.runningWorldId = state.viewingWorldId = child.id;
          await loadTree(hb, state);
          const first = firstBlock[child.layer];
          const frontier = child.layer === 1 ? 'b002' : first;
          if (slot === 0) {
            accepted(Engine.act(child.id, frontier, 'build', 1), 'fast manual starting purchase');
            assert.equal(Engine.getWorld(child.id).blocks[frontier].unlocked, true);
            assert.equal(Engine.getWorld(parent.id).slots.solidMask, 0);
          } else if (slot === 1) {
            coreBulk(Engine, 1);
            assert.equal(Engine.getWorld(child.id).blocks[frontier].unlocked, false,
              'assisted frontier waits for authorization');
            accepted(Engine.toggleAutoAuth(child.id, true), 'assisted authorization');
            coreBulk(Engine, 4);
            assert.equal(Engine.getWorld(child.id).blocks[frontier].unlocked, true);
            assert.equal(Engine.getWorld(parent.id).slots.solidMask, 0);
          } else {
            coreBulk(Engine, 120);
            assert.ok(!Engine.getWorld(child.id), 'full auto must retire occupied slot #' + slot);
            checkCrystal(Engine, parent.id, slot);
            assert.equal(Engine.getWorld(parent.id).slots.solidMask, 1 << slot);
          }
        }
      }
    }

    const endgame = layer === 4;
    const { state, parent } = progressionTree(hb, layer, endgame ? 1 : 3, endgame);
    const child = seedChild(hb, state, parent, 0);
    if (child.slots) seedCrystals(state, child, fullMask);
    seedCapstone(hb, state, child);
    const global = WorldAuto.computeAutoProfile(child, parent, state);
    assert.equal(global.stage, 4);
    assert.equal(global.grants.auto_solidify, true);
    assert.equal(WorldAuto.shouldTriggerGlobalAutoSolidify(state)[layer - 1], true);
    assert.ok(global.speedBoostMult > 48, 'global speed increases at the milestone');
    state.runningWorldId = child.id;
    await loadTree(hb, state);
    const before = Engine.getPenetrationSummary(layer).mult;
    coreBulk(Engine, 4);
    assert.equal(Engine.getWorld(parent.id).slots.solidMask, 1);
    assert.ok(!Engine.getWorld(child.id));
    assert.ok(Engine.getSlotDefs(parent.id).slice(1).every(slot => slot.status === 'empty'));
    const after = Engine.getPenetrationSummary(layer).mult;
    assert.ok(after > before, 'live slot to crystal increases the multiplier');
    console.log('  L' + layer + ' ' + samples.join(' | ') +
      ' | ' + (endgame ? 'b098' : '#3') + ' global ' + global.speedBoostMult + 'x' +
      ' | penetration ' + before.toFixed(4) + 'x → ' + after.toFixed(4) + 'x');
  }
}

function canvasProbe() {
  const arcs = [];
  const blits = [];
  const gradient = { addColorStop() {} };
  const canvas = {
    width: 0, height: 0, style: {}, parentElement: { clientWidth: 800, clientHeight: 600 },
    getContext: () => context
  };
  const context = new Proxy({
    canvas, globalAlpha: 1, lineWidth: 1,
    arc: (...args) => arcs.push(args),
    drawImage: (...args) => blits.push(args),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => ({}),
    measureText: text => ({ width: text.length * 8 }),
    getLineDash: () => []
  }, {
    get: (target, key) => key in target ? target[key] : (() => {})
  });
  return { canvas, arcs, blits };
}

function vfxSceneSwitch() {
  const hb = fixture({ document: { createElement: () => canvasProbe().canvas } });
  compile('tile-vfx.js').runInContext(hb.context);
  const { TileVFX } = hb.context.HB;
  const fg = canvasProbe();
  const bg = canvasProbe();
  TileVFX.init(fg.canvas, bg.canvas);
  const first = makeTree(hb, 2, 1);
  const second = makeTree(hb, 2, 2);
  const leaf = makeTree(hb);
  seedCrystals(first.state, first.rootWorld, 1);
  seedCrystals(second.state, second.rootWorld, 2);
  const views = new Map([
    [first.rootWorld.id, first], [second.rootWorld.id, second], [leaf.rootWorld.id, leaf]
  ]);
  for (const { state, rootWorld } of views.values()) {
    if (rootWorld.layer === 2) unlockSeed(state, rootWorld, 'b043');
  }
  const getSceneView = worldId => {
    const { state, rootWorld } = views.get(worldId);
    return { worldId, sceneRev: 1, layer: rootWorld.layer, selectedId: rootWorld.selectedId,
      unlocked: true, blocks: rootWorld.blocks, slots: rootWorld.slots,
      slotDefs: hb.Multiverse.getSlotDefs(state, worldId), canCollapse: false };
  };
  hb.context.HB.Engine = { getSceneView };
  let posReads = 0;
  const tileMap = new Map([['b043', { cache: { unlocked: true } }]]);
  const getPos = id => {
    posReads++;
    const cx = id === 'b043' ? 500 : 400;
    return { cx, cy: 300, left: cx - 40, top: 260 };
  };
  const frame = (ms, worldId) => {
    fg.arcs.length = bg.blits.length = 0;
    TileVFX.render(ms, tileMap, getPos, { x: 0, y: 0, scale: 0.75 }, worldId);
    // The graph is blitted with destination coordinates and dimensions.
    return bg.blits.find(args => args.length === 5)?.[0];
  };
  // At scale 0.75 the tile draws its pulse 30 px below the top, in its decoration area.
  const pulseAt = () => fg.arcs.some(([x, y, radius]) => x === 500 && y === 290 && radius >= 4 && radius < 10.5);
  const a = first.rootWorld.id;
  const b = second.rootWorld.id;
  const firstGraph = frame(100, a);
  assert.ok(firstGraph, 'first scene baked slot graph');
  assert.equal(pulseAt(), false, 'baseline probe must distinguish the pulse');
  const firstReads = posReads;
  TileVFX.triggerPulse('b043', 'auto', a);
  assert.equal(frame(116, a), firstGraph, 'same-scene graph reuse');
  assert.equal(posReads, firstReads);
  assert.equal(pulseAt(), true, 'current-scene pulse reaches canvas');
  const secondGraph = frame(132, b);
  assert.ok(secondGraph && secondGraph !== firstGraph, 'same layout and sceneRev with new worldId rebakes graph');
  assert.ok(posReads > firstReads, 'new identity recomputes positions');
  assert.equal(pulseAt(), false, 'old pulse cleared on same-layer switch');
  TileVFX.triggerPulse('b043', 'auto', a);
  assert.equal(frame(148, b), secondGraph);
  assert.equal(pulseAt(), false, 'delayed old-world pulse ignored');
  TileVFX.triggerPulse('b043', 'auto', b);
  frame(164, b);
  assert.equal(pulseAt(), true);
  tileMap.clear();
  assert.equal(frame(180, leaf.rootWorld.id), undefined, 'leaving upper layer drops old slot graph');
  assert.equal(pulseAt(), false);
  tileMap.set('b043', { cache: { unlocked: true } });
  const returnedGraph = frame(196, a);
  assert.ok(returnedGraph && returnedGraph !== firstGraph && returnedGraph !== secondGraph);
}

const indexPath = path.join(root, 'index.html');
const bundlePath = path.join(root, '..', 'index_2.html');

function htmlScripts(html) {
  return Array.from(html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi), ([, attrs, body]) => ({
    src: attrs.match(/\bsrc=["']([^"']+)["']/i)?.[1],
    body: body.trim()
  }));
}

function htmlChecks() {
  const html = readFileSync(indexPath, 'utf8');
  const scripts = htmlScripts(html);
  const vfx = ['tile-vfx.js', 'vfx/vfx-pack-l1a.js', 'vfx/vfx-pack-l1b.js', 'vfx/vfx-pack-l2.js', 'vfx/vfx-pack-l34.js'];
  const expected = [...engineFiles, ...vfx, 'ui.js'].map(file => 'js/' + file);
  assert.deepEqual(scripts.filter(script => script.src).map(script => script.src), expected,
    'source page scripts must use the VM dependency order and put UI last');
  const css = readFileSync(path.join(root, 'styles.css'), 'utf8');
  assert.match(html, /\bhref=["']styles\.css["']/);
  if (!existsSync(bundlePath)) {
    console.log('  index_2.html missing — packaged page checks skipped');
    return;
  }
  const bundle = readFileSync(bundlePath, 'utf8');
  const inline = source => source.replace(/<\/script/gi, '<\\/script').trim();
  assert.deepEqual(htmlScripts(bundle), scripts.map(script => ({
    src: undefined,
    body: script.src ? inline(readFileSync(path.join(root, script.src), 'utf8')) : script.body
  })), 'index_2.html must contain the current scripts in source order');
  assert.ok(bundle.includes(css.replace(/<\/style/gi, '<\\/style').trim()), 'bundle embeds current stylesheet');
}

function browserPath() {
  const candidates = [process.env.HB_TEST_BROWSER, ...[process.env['ProgramFiles(x86)'], process.env.ProgramFiles]
    .filter(Boolean).flatMap(dir => [
      path.join(dir, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(dir, 'Google', 'Chrome', 'Application', 'chrome.exe')
    ]), '/usr/bin/chromium', '/usr/bin/google-chrome'];
  const browser = candidates.find(candidate => candidate && existsSync(candidate));
  assert.ok(browser, 'Set HB_TEST_BROWSER to a Chromium browser executable');
  return browser;
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitFor(check, label) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const result = await check();
    if (result) return result;
    await delay(25);
  }
  throw new Error('Timed out: ' + label);
}

async function openDevTools(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  socket.addEventListener('message', ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    const call = pending.get(id);
    if (!call) return;
    pending.delete(id);
    if (error) call.reject(new Error(error.message));
    else call.resolve(result);
  });
  socket.addEventListener('close', () => {
    for (const call of pending.values()) call.reject(new Error('DevTools closed during ' + call.method));
    pending.clear();
  });
  return {
    send(method, params, sessionId) {
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          pending.delete(id);
          reject(new Error('DevTools timed out: ' + method + (params?.expression ? ' ' + params.expression.slice(0, 180) : '')));
        }, 10000);
        pending.set(id, {
          method,
          resolve(value) { clearTimeout(timeout); resolve(value); },
          reject(error) { clearTimeout(timeout); reject(error); }
        });
        socket.send(JSON.stringify({ id, method, params, sessionId }));
      });
    },
    close: () => socket.close()
  };
}


async function serve() {
  const enginePage = engineFiles.map(file => '<script src="/js/' + file + '"></script>').join('');
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    if (['/', '/engine', '/index_2.html'].includes(url.pathname)) {
      const prologue = [
        'window.reviewErrors = []; window.reviewNow = ' + now + '; Date.now = () => window.reviewNow;',
        'window.addEventListener("error", event => reviewErrors.push(event.message));',
        'window.addEventListener("unhandledrejection", event => reviewErrors.push(String(event.reason)));',
        'window.alert = () => {}; window.confirm = () => true;',
        url.searchParams.has('noLocks') ? 'Object.defineProperty(navigator, "locks", {value: undefined});' : '',
        url.searchParams.has('abortMigration') ? [
          'window.abortedMigrations = 0;',
          'const originalPut = IDBObjectStore.prototype.put;',
          'IDBObjectStore.prototype.put = function (record, ...args) {',
          '  const request = originalPut.call(this, record, ...args);',
          '  if (!abortedMigrations && typeof record?.raw === "string" && JSON.parse(record.raw).version === 2) {',
          '    request.addEventListener("success", () => { abortedMigrations++; this.transaction.abort(); });',
          '  }',
          '  return request;',
          '};'
        ].join('\n') : ''
      ].join('\n');
      const injected = '<script>' + prologue + '</script>';
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      if (url.pathname === '/engine') {
        response.end('<!doctype html><head>' + injected + enginePage + '</head>');
        return;
      }
      const file = url.pathname === '/' ? indexPath : bundlePath;
      if (!existsSync(file)) {
        response.writeHead(404).end();
        return;
      }
      response.end(readFileSync(file, 'utf8').replace('<head>', '<head>' + injected));
      return;
    }
    const file = url.pathname.slice(1);
    if (!/^(styles\.css|js\/(?:vfx\/)?[a-z0-9-]+\.js)$/.test(file) || !existsSync(path.join(root, file))) {
      response.writeHead(404).end();
      return;
    }
    response.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : 'text/css');
    response.end(readFileSync(path.join(root, file)));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    origin: 'http://127.0.0.1:' + server.address().port,
    close: () => new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    })
  };
}

async function withOrigin(cdp, work) {
  const service = await serve();
  const targets = [];
  try {
    await work(async route => {
      const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
      targets.push(targetId);
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
      await cdp.send('Page.navigate', { url: service.origin + route }, sessionId);
      const run = async expression => {
        const reply = await cdp.send('Runtime.evaluate', {
          expression, returnByValue: true, awaitPromise: true, userGesture: true
        }, sessionId);
        if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text);
        return reply.result.value;
      };
      await waitFor(() => run('Boolean(globalThis.HB?.Engine)'), route);
      return { run };
    });
  } finally {
    try {
      await Promise.all(targets.map(targetId => cdp.send('Target.closeTarget', { targetId })));
    } finally {
      await service.close();
    }
  }
}

async function storageBrowserCheck(cdp) {
  await withOrigin(cdp, async page => {
    const hb = fixture();
    const legacy = legacyFixture(hb, 1, now - 60000);
    const raw = JSON.stringify(legacy);
    const failed = await page('/engine?noLocks&abortMigration');
    await failed.run('localStorage.setItem(HB.Engine.saveKey, ' + JSON.stringify(raw) + ')');
    await failed.run('HB.Engine.loadFromStorage()');
    assert.equal(await failed.run('abortedMigrations'), 1, 'migration must attempt a v2 transaction');
    assert.equal(await failed.run('localStorage.getItem(HB.Engine.saveKey)'), raw, 'aborted migration must preserve old mirror');

    const reader = await page('/engine?noLocks');
    const stale = await page('/engine?noLocks');
    await reader.run('HB.Engine.loadFromStorage()');
    const recovered = await reader.run('JSON.parse(JSON.stringify(HB.Engine.getState()))');
    assert.equal(recovered.version, 2);
    assert.equal(recovered.saveRev, 8);
    assert.equal(recovered.lastSaveTime, now);
    const referenceFixture = await loadTree(hb, hb.WorldSave.decode(legacy));
    coreBulk(hb.Engine, 60);
    assert.ok(hb.BN.gt(recovered.worlds.w_1_1.totalEarned, legacy.layers[1].totalEarned), 'offline interval produces');
    for (const [id, world] of Object.entries(recovered.worlds)) {
      nearAmount(hb.BN, world.currency, referenceFixture.worlds[id].currency, 'offline settled once after retry ' + id);
      nearAmount(hb.BN, world.totalEarned, referenceFixture.worlds[id].totalEarned, 'offline earnings ' + id);
    }
    await stale.run('HB.Engine.loadFromStorage()');
    assert.deepEqual(await stale.run('JSON.parse(JSON.stringify(HB.Engine.getState()))'), recovered,
      'same-time reload must neither settle nor bump revision');

    const tabs = [reader, stale];
    const writes = await Promise.all(tabs.map((tab, i) => tab.run(
      'HB.Engine.getState().stats.totalClicks = ' + (41 + i) + '; HB.Engine.saveToStorage()')));
    assert.deepEqual(writes.slice().sort(), ['conflict', 'ok']);
    const winner = 41 + writes.indexOf('ok');
    const fresh = await page('/engine?noLocks');
    await fresh.run('HB.Engine.loadFromStorage()');
    assert.deepEqual(await fresh.run('[HB.Engine.getState().saveRev, HB.Engine.getState().stats.totalClicks]'), [9, winner]);
    const committed = await fresh.run('JSON.parse(JSON.stringify(HB.Engine.getState()))');
    assert.deepEqual(committed.worlds, recovered.worlds, 'cross-tab write preserves one offline settlement');
  });
}

async function gamePageCheck(cdp, route) {
  await withOrigin(cdp, async page => {
    const game = await page(route);
    const tile = id => '#blocks-layer [data-id="' + id + '"]';
    const starter = JSON.stringify(tile('b001'));
    await waitFor(() => game.run(
      'Boolean(HB.TileVFX && !document.querySelector("#btn-save").disabled && document.querySelector(' + starter + '))'),
    route + ' starter tile');
    const clickResult = await game.run([
      '(() => {',
      '  const { Engine, BN } = HB;',
      '  const world = Engine.getViewingWorld();',
      '  const before = world.currency;',
      '  const events = []; Engine.on("produce", event => events.push(event.worldId));',
      '  document.querySelector(' + starter + ').click();',
      '  return [Engine.getState().version, BN.gt(world.currency, before), world.id, events];',
      '})()'
    ].join('\n'));
    assert.deepEqual(clickResult, [2, true, 'w_1_1', ['w_1_1']], route + ' DOM click and world-tagged production');

    const hb = fixture();
    const { state, rootWorld } = makeTree(hb, 2);
    seedCrystals(state, rootWorld, 1);
    rootWorld.currency = hb.BN.from(1000);
    const child = seedChild(hb, state, rootWorld, 1);
    seedCapstone(hb, state, child);
    const importCode = JSON.stringify(JSON.stringify(hb.WorldSave.encode(state)));
    assert.equal(await game.run('HB.Engine.importSave(' + importCode + ').then(result => result.status)'), 'ok', route);
    const seeded = await page(route);
    const parentId = JSON.stringify(rootWorld.id);
    const childId = JSON.stringify(child.id);
    const nodes = '#blocks-layer [data-id]';
    await waitFor(() => seeded.run([
      'HB.Engine.getViewingWorld().id === ' + parentId,
      'document.querySelectorAll("#blocks-layer [data-slot]").length === 10',
      'document.querySelector(' + JSON.stringify(tile('slot_0')) + ')?.dataset.slotStatus === "solid"'
    ].join(' && ')), route + ' ten-slot scene');
    const parentTiles = await seeded.run('document.querySelectorAll(' + JSON.stringify(nodes) + ').length');
    assert.ok(parentTiles >= 10 && parentTiles < 24, 'closed gate still hides main line');
    assert.ok(await seeded.run('HB.Engine.enterSlot(' + parentId + ', 1).ok'));
    await waitFor(() => seeded.run('document.querySelector(' + starter + ')?.dataset.worldId === ' + childId),
      route + ' child DOM scene');
    assert.equal(await seeded.run('document.querySelectorAll("#blocks-layer [data-slot]").length'), 0);
    await seeded.run('window.reviewRetiredTile = document.querySelector(' + starter + ')');
    assert.ok(await seeded.run('HB.Engine.solidifyWorld(' + childId + ').ok'));
    await waitFor(() => seeded.run('document.querySelector(' + JSON.stringify(tile('slot_1')) +
      ')?.dataset.slotStatus === "solid"'), route + ' automatic scene return on retirement');
    assert.deepEqual(await seeded.run([
      '(() => {',
      '  const { Engine, BN } = HB;',
      '  const world = Engine.getViewingWorld();',
      '  const before = world.currency;',
      '  reviewRetiredTile.click();',
      '  const tiles = [...document.querySelectorAll(' + JSON.stringify(nodes) + ')];',
      '  return [world.id, tiles.length, tiles.every(tile => tile.dataset.worldId === world.id),',
      '    BN.cmp(world.currency, before), reviewRetiredTile.isConnected, reviewErrors];',
      '})()'
    ].join('\n')), [rootWorld.id, parentTiles, true, 0, false, []], route + ' retired DOM and stale click');
    assert.deepEqual(await game.run('reviewErrors'), []);
  });
}

async function withBrowser(work) {
  const executable = browserPath();
  const temp = path.resolve(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temp, 'hyper-block-review-'));
  try {
    const chrome = spawn(executable, [
      '--headless=new', '--disable-gpu', '--no-proxy-server', '--no-first-run',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      ...(process.env.HB_TEST_NO_BROWSER_SANDBOX === '1' ? ['--no-sandbox'] : []),
      '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'
    ], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
    let browserLog = '';
    chrome.stderr.setEncoding('utf8');
    chrome.stderr.on('data', chunk => { browserLog = (browserLog + chunk).slice(-4000); });
    const exited = new Promise(resolve => {
      chrome.once('exit', resolve);
      chrome.once('error', resolve);
    });
    let cdp;
    try {
      const [port, socketPath] = await waitFor(async () => {
        try { return (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).trim().split(/\r?\n/); }
        catch { return null; }
      }, 'headless browser startup');
      cdp = await openDevTools('ws://127.0.0.1:' + port + socketPath);
      await work(cdp);
    } catch (error) {
      if (browserLog) console.error(browserLog.trim());
      throw error;
    } finally {
      if (cdp) {
        await cdp.send('Browser.close').catch(() => {});
        cdp.close();
      }
      if (chrome.exitCode === null) chrome.kill();
      await exited;
      chrome.stderr.destroy();
    }
  } finally {
    assert.equal(path.dirname(profile), temp);
    assert.ok(path.basename(profile).startsWith('hyper-block-review-'));
    await fs.rm(profile, { force: true, recursive: true, maxRetries: 5, retryDelay: 100 });
  }
}

async function check(label, test) {
  try {
    await test();
    console.log(label + ' PASS');
  } catch (error) {
    process.exitCode = 1;
    console.error(label + ' FAIL\n' + (error.stack ?? error));
  }
}

async function main() {
  await check('BN | decimal precision, serialization and MAX_EXP', bnChecks);
  await check('BN | v2 upgrade and expansion at exact large balances', precisePurchases);
  await check('P0-01 | first ascension, #0, reward and atomic pointers', firstAscension);
  await check('P0-02 | all three ten-slot purchase gates', openingGates);
  await check('P0-03 | live-slot limit, global auto and folded accounting', globalAccounting);
  await check('P0-04 | retirement and delayed worldId commands', safeRetirement);
  await check('P0-05 | b107 and all six penetration routes', penetrationAndFingertip);
  await check('P0-06 | early and max-tech v1 migration', migration);
  await check('P0-07 | seven-day bulk, exact gate boundary and budget', offlineSettlement);
  await check('Progression | L2, L3 and L4 automation steps and multipliers', progression);
  await check('P1-08 | TileVFX same-layer identity and pulse reset in VM', vfxSceneSwitch);
  await check('P0-09 | source and packaged HTML dependency order', htmlChecks);
  if (fast) {
    console.log('--fast: Chromium cases skipped; seven-day core budget still checked');
    return;
  }
  await check('Chromium | integration', () => withBrowser(async cdp => {
    await check('P0-06 | interrupted migration, offline replay and concurrent saveRev', () => storageBrowserCheck(cdp));
    await check('P1-08 / P0-09 | source page DOM and retirement', () => gamePageCheck(cdp, '/'));
    if (existsSync(bundlePath)) {
      await check('P0-09 | bundled page DOM and retirement', () => gamePageCheck(cdp, '/index_2.html'));
    }
  }));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
