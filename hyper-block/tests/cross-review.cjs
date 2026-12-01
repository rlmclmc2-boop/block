const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { existsSync, readFileSync } = require('node:fs');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const engineFiles = ['bignum.js', 'data-blocks.js', 'engine.js'];
const sources = engineFiles.map(file => new vm.Script(readFileSync(path.join(root, 'js', file), 'utf8'), { filename: file }));
const saveKey = 'hyper_block_save_v1';

function fixture(globals = {}) {
  const context = vm.createContext(globals);
  for (const source of sources) source.runInContext(context);
  return { ...context.HB, state: context.HB.Engine.getState() };
}

function closeTo(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance, String(actual) + ' != ' + expected);
}

function clickProduction(seconds, bulk) {
  const { Engine, BN, state } = fixture();
  state.civBlocks.civ_l1.unlocked = true;
  state.civBlocks.civ_l1.automations.auto_click = true;
  state.blocks.b001.level = 5;
  Object.assign(state.blocks.b002, { unlocked: true, count: 1, level: 5 });
  assert.equal(BN.toNumber(Engine.getBlockYield('b001')), 6);
  assert.equal(BN.toNumber(Engine.getBlockYield('b002')), 10.4);
  if (bulk) {
    Engine.simulateElapsed(seconds);
  } else {
    for (let time = 0; time < seconds; time += 0.25) Engine.tick(0.25, { offline: true });
  }
  return [BN.toNumber(state.layers[1].totalEarned), state.blocks.b002.progress];
}

function engineChecks() {
  for (const [seconds, expected, progress, tolerance] of [[20, 552.8, 0.2, 1e-8], [172800, 4794163.2, 0, 0.001]]) {
    const bulk = clickProduction(seconds, true);
    const live = clickProduction(seconds, false);
    closeTo(bulk[0], expected, tolerance);
    closeTo(live[0], expected, tolerance);
    closeTo(bulk[1], progress);
    closeTo(live[1], progress);
  }
  console.log('3 PASS | 20s 552.8, 2d 4,794,163.2; bulk equals 0.25s steps');

  function purchase(bulk) {
    const { Engine, BN, state } = fixture();
    state.layers[2].unlocked = true;
    Object.assign(state.civBlocks.civ_l1, { unlocked: true, techLevel: 10, stacks: 10, level: 100 });
    const upper = state.civBlocks.civ_l2;
    Object.assign(upper, { unlocked: true, techLevel: 2, stacks: 2 });
    Object.assign(upper.automations, { auto_click: true, auto_upgrade: true });
    Object.assign(state.blocks.b043, { unlocked: true, count: 1, level: 50 });
    const price = BN.toNumber(Engine.getUpgradeCost('b043', 1).cost);
    const { click, auto } = Engine.getBlockYield('civ_l1');
    const b043Yield = BN.toNumber(Engine.getBlockYield('b043'));
    const autoYield = BN.toNumber(auto);
    const clickYield = BN.toNumber(click);
    const seconds = 20;
    const civCycles = seconds / Engine.getBlockCycle('civ_l1');
    const blockCycles = seconds / Engine.getBlockCycle('b043');
    const clicks = seconds * 4;
    const actualIncome = clicks * clickYield + Math.floor(civCycles) * autoYield + Math.floor(blockCycles) * b043Yield;
    const oldBound = (clicks + Math.ceil(civCycles)) * autoYield + Math.ceil(blockCycles) * b043Yield;
    const balance = price / 0.15 - actualIncome + 1;
    assert.ok((balance + oldBound) * 0.15 < price);
    state.layers[2].currency = BN.from(balance);
    if (bulk) Engine.tick(seconds, { offline: true, bulk: {} });
    else for (let i = 0; i < clicks; i++) Engine.tick(0.25, { offline: true });
    assert.equal(state.blocks.b043.level, 51);
    closeTo(BN.toNumber(state.layers[2].currency), price / 0.15 + 1 - price);
    return { price, autoYield, clickYield, b043Yield };
  }
  assert.deepEqual(purchase(true), purchase(false));
  console.log('4 PASS | civ_l1 click yield buys b043 Lv.50 → 51');

  for (const upperClick of [false, true]) {
    for (const bulk of [false, true]) {
      const { Engine, BN, state } = fixture();
      state.layers[2].unlocked = true;
      Object.assign(state.civBlocks.civ_l1, { unlocked: true, stacks: 10, techLevel: 10 });
      state.civBlocks.civ_l1.automations.auto_loop = true;
      if (upperClick) {
        state.civBlocks.civ_l2.unlocked = true;
        state.civBlocks.civ_l2.automations.auto_click = true;
      }
      if (bulk) Engine.simulateElapsed(60);
      else for (let i = 0; i < 240; i++) Engine.tick(0.25, { offline: true });
      assert.equal(state.civBlocks.civ_l1.stacks, 20);
      closeTo(BN.toNumber(state.layers[2].totalEarned), upperClick ? 565 : 52.5);
    }
  }
  console.log('5 PASS | 60s produces 52.5 without purchase candidates; coincident upper clicks produce 565');

  const upgradePrice = 8649097483010881;
  const expandPrice = 85899345920;
  {
    const { Engine, BN, state } = fixture();
    state.blocks.b001.level = 229;
    const price = Engine.getUpgradeCost('b001', 1).cost;
    assert.equal(BN.toNumber(price), upgradePrice);
    const balance = BN.sub(price, 0.25);
    assert.deepEqual([balance.d, balance.s], ['864909748301088075', 2]);
    assert.equal(BN.cmp(balance, price), -1);
    for (const value of [
      '8649097483010880.75e0', '+864909748301088075e-2',
      '864909748301088.075E+1', '0.864909748301088075e16'
    ]) {
      assert.equal(BN.cmp(value, '8649097483010880.75'), 0);
      assert.equal(BN.cmp(value, upgradePrice), -1);
    }
    assert.equal(BN.cmp('+9.007199254740993e15', '9007199254740993'), 0);
    assert.equal(BN.cmp('.25e-2', '0.0025'), 0);
    assert.equal(BN.cmp('-8649097483010880.75e0', 0), 0);
    assert.equal(BN.cmp(BN.add(0.25, balance), price), 0);
    const product = BN.mul(price, 0.25);
    assert.deepEqual([product.d, product.s], ['216227437075272025', 2]);
    const extended = BN.add('9007199254740993', 0.25);
    assert.deepEqual([extended.d, extended.s], ['900719925474099325', 2]);
    state.layers[1].currency = balance;
    assert.equal(Engine.upgradeBlock('b001', 1), false);
    assert.equal(state.blocks.b001.level, 229);
    assert.equal(state.layers[1].currency, balance);
    console.log('P2.1 PASS | signed scientific decimals preserve precision at the Lv.229 price');
  }
  for (const delta of [-1, 0, 1]) {
    const { Engine, BN, state } = fixture();
    const layer = state.layers[1];
    assert.equal(BN.toNumber(BN.pow(8, 11)), 8589934592);
    const balance = BN.from(upgradePrice + delta);
    assert.equal(BN.toNumber(BN.from(JSON.parse(JSON.stringify(BN.clone(balance))))), upgradePrice + delta);
    assert.equal(BN.cmp(balance, BN.from(upgradePrice)), delta);
    assert.equal(BN.toNumber(BN.add(balance, BN.from(1))), upgradePrice + delta + 1);
    layer.currency = balance;
    state.blocks.b001.level = 229;
    assert.equal(BN.toNumber(Engine.getUpgradeCost('b001', 'max').cost), upgradePrice);
    assert.equal(Engine.upgradeBlock('b001', 'max'), delta >= 0);
    assert.equal(state.blocks.b001.level, delta < 0 ? 229 : 230);
    assert.equal(BN.toNumber(layer.currency), delta < 0 ? upgradePrice - 1 : delta);

    Object.assign(state.blocks.b002, { unlocked: true, count: 11 });
    layer.currency = BN.from(expandPrice + delta);
    assert.equal(BN.toNumber(Engine.getExpandCost('b002')), expandPrice);
    assert.equal(Engine.unlockOrExpandBlock('b002'), delta >= 0);
    assert.equal(state.blocks.b002.count, delta < 0 ? 11 : 12);
    assert.equal(BN.toNumber(layer.currency), delta < 0 ? expandPrice - 1 : delta);
  }
  console.log('6 PASS | MAX upgrade 8,649,097,483,010,881 and expansion 85,899,345,920; -1/exact/+1');

  for (const autoTimer of [0.25 - Number.EPSILON, 0.25, 0.25 + Number.EPSILON]) {
    const { Engine, BN, state } = fixture();
    state.civBlocks.civ_l1.unlocked = true;
    state.civBlocks.civ_l1.automations.auto_click = true;
    state.autoTimer = autoTimer;
    Engine.tick(0.125, { offline: true });
    closeTo(state.stats.playTimeSec, 0.125);
    closeTo(state.autoTimer, 0.125);
    assert.equal(BN.toNumber(state.layers[1].currency), 1);
  }
  console.log('12 PASS | auto timer just below, equal to and above 0.25s');

  for (const [phase, expected] of [[0, 115.25], [0.1, 116], [0.25, 116.75], [5.9, 137]]) {
    for (const bulk of [true, false]) {
      const { Engine, BN, state } = fixture();
      state.layers[2].unlocked = true;
      const lower = state.civBlocks.civ_l1;
      Object.assign(lower, { unlocked: true, stacks: 10, techLevel: 10, loopTimer: phase });
      lower.automations.auto_loop = true;
      state.civBlocks.civ_l2.unlocked = true;
      state.civBlocks.civ_l2.automations.auto_click = true;
      if (bulk) Engine.simulateElapsed(20);
      else for (let i = 0; i < 80; i++) Engine.tick(0.25, { offline: true });
      closeTo(BN.toNumber(state.layers[2].totalEarned), expected);
      closeTo(lower.progress, 2 / 3);
      closeTo(lower.loopTimer, (phase + 20) % 6);
    }
  }
  console.log('R2.6 PASS | four loop phases, including 0.1s → 116.00 and a click/loop tie');

  function fullAutomation(level = 100) {
    const game = fixture();
    for (const layer of Object.values(game.state.layers)) layer.unlocked = true;
    for (const block of Object.values(game.state.blocks)) Object.assign(block, { unlocked: true, count: 8, level });
    Object.values(game.state.civBlocks).forEach((civ, index) => {
      Object.assign(civ, { unlocked: true, stacks: 10, techLevel: 10, level: 10, loopTimer: index / 10, progress: index / 10 });
      for (const key of Object.keys(civ.automations)) civ.automations[key] = true;
    });
    return game;
  }
  const full = fullAutomation();
  const started = performance.now();
  assert.equal(full.Engine.simulateElapsed(604801), 604800);
  const elapsed = performance.now() - started;
  assert.ok(elapsed < 50, 'Seven days took ' + elapsed.toFixed(2) + ' ms');
  assert.equal(full.state.stats.playTimeSec, 604800);
  assert.equal(full.state.stats.totalCollapses, 302400);
  Object.values(full.state.civBlocks).forEach((civ, index) => {
    assert.equal(civ.stacks, 100810);
    closeTo(civ.loopTimer, index / 10);
  });
  for (const layer of Object.values(full.state.layers)) assert.ok(full.BN.gt(layer.totalEarned, 0));
  // Compare irregular civil production cycles and stack thresholds against exact event stepping.
  const bulkFull = fullAutomation(), exactFull = fullAutomation();
  for (const { state } of [bulkFull, exactFull]) {
    state.civBlocks.civ_l1.stacks = 8;
    state.civBlocks.civ_l2.stacks = 0;
    for (const def of bulkFull.BLOCK_LIST) {
      if (def.trait?.type === 'surge') Object.assign(state.blocks[def.id], { unlocked: false, count: 0 });
    }
    for (const civ of Object.values(state.civBlocks)) civ.automations.auto_unlock = false;
  }
  bulkFull.Engine.simulateElapsed(72);
  for (let i = 0; i < 288; i++) exactFull.Engine.tick(0.25, { offline: true });
  for (let layer = 1; layer <= 4; layer++) {
    const actual = bulkFull.state.layers[layer].totalEarned;
    const expected = exactFull.state.layers[layer].totalEarned;
    closeTo(bulkFull.BN.toNumber(bulkFull.BN.div(actual, expected)), 1);
  }
  console.log('R2.2 PASS | seven days, four layers and all automation in ' + elapsed.toFixed(2) + ' ms');
  const timings = [[100, elapsed]];
  for (const level of [99, 90]) {
    const { Engine, state } = fullAutomation(level);
    const start = performance.now();
    Engine.simulateElapsed(604800);
    timings.push([level, performance.now() - start]);
    assert.equal(Object.values(state.blocks).length, 108);
    for (const def of full.BLOCK_LIST) {
      assert.equal(state.blocks[def.id].level, def.layer < 4 ? 100 : level);
      assert.equal(state.blocks[def.id].count, 8);
    }
    assert.equal(state.stats.totalCollapses, 302400);
  }
  for (const [level, ms] of timings) assert.ok(ms < 50, 'Lv.' + level + ' seven days took ' + ms.toFixed(2) + ' ms');
  console.log('R3.1 PASS | ' + timings.map(([level, ms]) => 'Lv.' + level + ' ' + ms.toFixed(2) + ' ms').join(', '));

  function measureSevenDays(level) {
    const { Engine, state } = fullAutomation(level);
    const start = performance.now();
    const duration = Engine.simulateElapsed(604800);
    const ms = performance.now() - start;
    assert.equal(duration, 604800);
    assert.equal(state.stats.totalCollapses, 302400);
    return ms;
  }

  const runs = 30;
  const interleaved = new Map([100, 99, 90].map(level => [level, []]));
  for (let i = 0; i < runs; i++) {
    for (const [level, samples] of interleaved) samples.push(measureSevenDays(level));
  }
  const serial = Array.from({ length: runs }, () => measureSevenDays(90));
  const failures = [];
  for (const [label, samples] of [
    ...Array.from(interleaved, ([level, samples]) => ['interleaved Lv.' + level, samples]),
    ['serial Lv.90', serial]
  ]) {
    const sorted = samples.slice().sort((a, b) => a - b);
    const p95 = sorted[Math.ceil(runs * 0.95) - 1];
    const max = sorted.at(-1);
    const violations = samples.filter(ms => ms >= 50).length;
    const summary = label + ', ' + runs + ' runs, P95 ' + p95.toFixed(2) +
      ' ms, max ' + max.toFixed(2) + ' ms, ' + violations + '/' + runs + ' at or above 50 ms';
    if (violations) failures.push(summary);
    console.log('P2.3 ' + (violations ? 'FAIL' : 'PASS') + ' | ' + summary);
  }
  assert.deepEqual(failures, []);

  {
    const { BN } = fixture();
    for (const initial of [0, '0.75', '999999999999999998', '1e30']) {
      const terms = [[1, 0.25], ['0.125', 2], ['1e-80', 0.5], ['999999999999999999', 2], ['2e30', 1]];
      const base = BN.from(initial);
      const expected = terms.reduce((acc, [amount, factor]) => BN.add(acc, BN.mul(amount, factor)), base);
      const actual = BN.sumProducts(base, terms.flatMap(([amount, factor]) => [BN.from(amount), factor]));
      assert.equal(JSON.stringify(actual), JSON.stringify(expected));
    }
  }
  console.log('P2.3 PASS | fused production arithmetic matches ordered BigNum operations');

  {
    const { BN } = fixture();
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
  console.log('P2.3 PASS | sumProducts MAX_EXP carry and product saturation match ordered BigNum operations');

  for (const level of [100, 99, 90]) {
    const bulk = fullAutomation(level), stepped = fullAutomation(level);
    bulk.Engine.simulateElapsed(72);
    for (let i = 0; i < 288; i++) stepped.Engine.tick(0.25, { offline: true });
    for (const { id } of bulk.BLOCK_LIST) {
      assert.equal(bulk.state.blocks[id].level, stepped.state.blocks[id].level, id + ' Lv.' + level);
      closeTo(bulk.state.blocks[id].progress, stepped.state.blocks[id].progress, 1e-12);
    }
    for (const [id, layer] of Object.entries(bulk.state.layers)) {
      const actual = bulk.BN.div(layer.totalEarned, stepped.state.layers[id].totalEarned);
      closeTo(bulk.BN.toNumber(actual), 1, 1e-13);
    }
  }

  function soloSurge() {
    const game = fixture();
    Object.assign(game.state.blocks.b007, { unlocked: true, count: 1 });
    return game;
  }
  const bulkSurge = soloSurge(), steppedSurge = soloSurge();
  bulkSurge.Engine.simulateElapsed(604800);
  for (let i = 0; i < 2419200; i++) steppedSurge.Engine.tick(0.25, { offline: true });
  assert.equal(bulkSurge.state.blocks.b007.progress, steppedSurge.state.blocks.b007.progress);
  for (const field of ['currency', 'runEarned', 'totalEarned']) {
    assert.equal(JSON.stringify(bulkSurge.state.layers[1][field]), JSON.stringify(steppedSurge.state.layers[1][field]));
  }
  console.log('Final P1.1 PASS | all 108 blocks at Lv.100/99/90 for 72s; solo surge for 2,419,200 ticks');

  for (const [id, cycles, multiplier, remaining] of [['b005', 2, 2.8, 0], ['b007', 1, 1.15, 0.045],
    ['b007', 2, 2.3, 0.09], ['b007', 2.4, 2.325875, 0.4685125]]) {
    const { Engine, BN, state } = fixture();
    Object.assign(state.blocks[id], { unlocked: true, count: 1 });
    const base = Engine.getBlockYield(id);
    Engine.simulateElapsed(Engine.getBlockCycle(id) * cycles);
    closeTo(BN.toNumber(BN.div(state.layers[1].totalEarned, base)), multiplier);
    closeTo(state.blocks[id].progress, remaining);
  }
  console.log('R2.7 PASS | finite crit and surge yields, refund, and an assisted extra completion');

  function isolatedSurge(upgrade) {
    const { Engine, BN, state } = fixture();
    Object.assign(state.blocks.b001, { unlocked: false, count: 0 });
    Object.assign(state.blocks.b007, { unlocked: true, count: 1 });
    state.layers[2].unlocked = true;
    Object.assign(state.blocks.b043, { unlocked: true, count: 1 });
    const civ = state.civBlocks.civ_l2;
    civ.unlocked = true;
    civ.automations.auto_upgrade = upgrade;
    const threshold = BN.div(Engine.getUpgradeCost('b043', 1).cost, BN.from(0.15));
    state.layers[2].currency = BN.sub(threshold, 8);
    const yieldPerCycle = Engine.getBlockYield('b007');
    assert.equal(Engine.getBlockCycle('b007'), 10);
    Engine.simulateElapsed(17);
    assert.equal(state.blocks.b043.level, upgrade ? 1 : 0);
    closeTo(BN.toNumber(BN.div(state.layers[1].totalEarned, yieldPerCycle)), 1.3225);
    closeTo(state.blocks.b007.progress, 0.60175);
    return [JSON.stringify(state.layers[1].totalEarned), state.blocks.b007.progress];
  }
  assert.deepEqual(isolatedSurge(true), isolatedSurge(false));
  console.log('R3.2 PASS | unrelated L2 purchase leaves L1 b007 yield and progress identical');

  function crossLayerSurge(upgrade) {
    const batches = [];
    class PurchaseBatch extends Set {
      constructor() {
        super();
        batches.push(this);
      }
    }
    const { Engine, BN, state } = fixture({ Set: PurchaseBatch });
    state.layers[2].unlocked = true;
    state.civBlocks.civ_l1.unlocked = state.civBlocks.civ_l2.unlocked = true;
    state.civBlocks.civ_l1.automations.auto_upgrade = upgrade;
    state.civBlocks.civ_l2.automations.auto_upgrade = true;
    for (const [layer, id] of [[1, 'b002'], [2, 'b049']]) {
      Object.assign(state.blocks[id], { unlocked: true, count: 1 });
      const threshold = BN.div(Engine.getUpgradeCost(id, 1).cost, 0.15);
      state.layers[layer].currency = BN.sub(threshold, BN.mul(Engine.getBlockYield(id), layer === 1 ? 0.5 : 3));
    }
    Engine.simulateElapsed(120);
    assert.equal(state.blocks.b002.level > 0, upgrade);
    assert.ok(state.blocks.b049.level > 0);
    assert.equal(batches.filter(batch => batch.has(2)).length, 1, 'L2 should scan only at its own purchase tick');
    return JSON.stringify([state.layers[2].totalEarned, state.layers[2].currency, state.blocks.b049]);
  }
  assert.equal(crossLayerSurge(true), crossLayerSurge(false));
  console.log('Final P2.4 PASS | 120s L2 b049 results are identical with L1 b002 auto-upgrade on or off');

  {
    const { BN } = fixture();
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

  {
    const { BN } = fixture();
    assert.equal(BN.cmp(BN.pow(2, 53), '9007199254740992'), 0);
    assert.equal(BN.toNumber(BN.sub(BN.pow(2, 53), Number.MAX_SAFE_INTEGER)), 1);
    const price = 180143985094819840n;
    for (const delta of [-1n, 0n, 1n]) {
      const { Engine, state } = fixture();
      Object.assign(state.blocks.b002, { unlocked: true, count: 18 });
      assert.equal(Engine.getExpandCost('b002').x, String(price));
      state.layers[1].currency = BN.from(String(price + delta));
      assert.equal(Engine.unlockOrExpandBlock('b002'), delta >= 0n);
      assert.equal(BN.cmp(state.layers[1].currency, delta < 0n ? String(price - 1n) : Number(delta)), 0);
    }
    console.log('R3.4 PASS | 2^53 and 18-digit expansion price; -1/exact/+1');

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

  {
    const { Engine, BN, state } = fixture();
    const civ = state.civBlocks.civ_l1;
    civ.unlocked = civ.automations.auto_click = true;
    state.blocks.b001.level = 5;
    Engine.tick(0.25, { offline: true });
    assert.equal(BN.toNumber(state.layers[1].ratePerSec), 24);
    Object.assign(state.blocks.b002, { unlocked: true, count: 1, level: 5 });
    Engine.invalidateMods();
    Engine.tick(0.25, { offline: true });
    const breakdown = Engine.getLayerIncomeBreakdown(1);
    const childRate = 10.4 * 1.8 / Engine.getBlockCycle('b002');
    closeTo(BN.toNumber(breakdown.items.find(item => item.id === 'b001').rate), 24);
    closeTo(BN.toNumber(breakdown.items.find(item => item.id === 'b002').rate), childRate);
    closeTo(BN.toNumber(breakdown.totalRate), 24 + childRate);
    closeTo(BN.toNumber(state.layers[1].ratePerSec), 24 + childRate);
    state.layers[2].unlocked = true;
    civ.automations.auto_loop = true;
    for (const techLevel of [0, 10]) {
      civ.techLevel = techLevel;
      Engine.tick(0.25, { offline: true });
      const coreRate = BN.toNumber(Engine.getBlockYield('civ_l1').auto) / Engine.getBlockCycle('civ_l1') + 1 / 6;
      closeTo(BN.toNumber(Engine.getBlockIncomeRate('civ_l1')), coreRate);
      closeTo(BN.toNumber(Engine.getLayerIncomeBreakdown(2).items.find(item => item.id === 'civ_l1').rate), coreRate);
      closeTo(BN.toNumber(state.layers[2].ratePerSec), coreRate);
    }
  }
  console.log('R2.9 PASS | HUD and breakdown include origin clicks and downstream acceleration');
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
  const index = readFileSync(path.join(root, 'index.html'), 'utf8');
  const enginePage = engineFiles.map(file => '<script src="/js/' + file + '"></script>').join('');
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/' || url.pathname === '/engine') {
      const inject = [
        'Date.now = () => 1800000000000;',
        'const raf = window.requestAnimationFrame.bind(window); window.clockOffset = 0;',
        'window.requestAnimationFrame = callback => raf(t => callback(t + window.clockOffset));',
        'window.alerts = []; window.alert = text => alerts.push(text); window.confirm = () => true;',
        url.searchParams.has('noLocks') ? 'Object.defineProperty(navigator, "locks", {value: undefined});' : '',
        url.searchParams.has('rejectLocks') ? 'Object.defineProperty(navigator, "locks", {value: {request: () => Promise.reject(new DOMException("Denied", "SecurityError"))}});' : '',
        url.searchParams.has('storageGetter') ? 'Object.defineProperty(window, "localStorage", {get() { throw new DOMException("Denied", "SecurityError"); }});' : '',
        url.searchParams.has('denyBackupRead') ? `
          window.denyBackupRead = true;
          const getItem = Storage.prototype.getItem;
          Storage.prototype.getItem = function (key) {
            if (window.denyBackupRead) throw new DOMException("Denied", "SecurityError");
            return getItem.call(this, key);
          };
          window.idbWrites = 0;
          const put = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function (...args) {
            window.idbWrites++;
            return put.apply(this, args);
          };
        ` : '',
        url.searchParams.has('noIDB') ? 'Object.defineProperty(window, "indexedDB", {value: undefined});' : '',
        url.searchParams.has('noResizeObserver') ? 'Object.defineProperty(window, "ResizeObserver", {value: undefined});' : '',
        url.searchParams.has('holdWrites') ? `
          window.holdWrites = true;
          const transact = IDBDatabase.prototype.transaction;
          IDBDatabase.prototype.transaction = function (stores, mode) {
            const tx = transact.call(this, stores, mode);
            if (mode === 'readwrite' && window.holdWrites) {
              window.heldWrite = tx;
              const store = tx.objectStore('saves');
              const keepAlive = () => {
                if (window.holdWrites) store.get('keep-alive').onsuccess = keepAlive;
              };
              keepAlive();
            }
            return tx;
          };
        ` : ''
      ].join('\n');
      const script = '<script>' + inject + '</script>';
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.end(url.pathname === '/engine' ? script + enginePage : index.replace('<head>', '<head>' + script));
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

async function newPage(cdp, url) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Page.navigate', { url }, sessionId);
  const run = async expression => {
    const reply = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }, sessionId);
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text);
    return reply.result.value;
  };
  await waitFor(() => run('Boolean(globalThis.HB?.Engine)'), url);
  return { run, send: (method, params) => cdp.send(method, params, sessionId),
    close: () => cdp.send('Target.closeTarget', { targetId }) };
}

async function withOrigin(cdp, run) {
  const service = await serve();
  const pages = [];
  try {
    await run(async route => {
      const page = await newPage(cdp, service.origin + route);
      pages.push(page);
      return page;
    });
  } finally {
    try {
      await Promise.all(pages.map(page => page.close()));
    } finally {
      await service.close();
    }
  }
}

async function browserChecks(cdp) {
  await withOrigin(cdp, async page => {
    const game = await page('/engine');
    assert.deepEqual(await game.run(`(async () => {
      const { Engine, BN } = HB;
      const now = Date.now();
      Date.now = () => now;
      await Engine.loadFromStorage();
      const save = JSON.parse(atob(Engine.exportSave()));
      save.blocks.b001.level = 229;
      save.layers[1].currency = '8649097483010880.75e0';
      const imported = await Engine.importSave(JSON.stringify(save));
      const upgraded = Engine.upgradeBlock('b001', 1);
      const state = Engine.getState();
      return [imported.status, upgraded, state.blocks.b001.level,
        BN.cmp(state.layers[1].currency, '8649097483010880.75')];
    })()`), ['ok', false, 229, 0]);
  });
  console.log('P2.1 PASS | scientific-string save loads and rejects the Lv.229 upgrade');

  await withOrigin(cdp, async page => {
    const game = await page('/engine');
    const importedAmounts = await game.run(`(async () => {
      const { Engine } = HB;
      await Engine.loadFromStorage();
      const save = JSON.parse(atob(Engine.exportSave()));
      const amounts = [];
      for (const value of ['1e20', '1' + '0'.repeat(310) + 'e-290', '0.' + '0'.repeat(310) + '1e331']) {
        save.layers[1].currency = value;
        const { status } = await Engine.importSave(JSON.stringify(save));
        amounts.push([status, Engine.getState().layers[1].currency,
          JSON.parse(atob(Engine.exportSave())).layers[1].currency]);
      }
      return amounts;
    })()`);
    const expected = { m: 1, e: 20 };
    assert.deepEqual(importedAmounts, Array.from({ length: 3 }, () => ['ok', expected, expected]));
  });
  console.log('P2-A PASS | long trailing and leading zeros import and re-export exactly like 1e20');

  await withOrigin(cdp, async page => {
    const game = await page('/engine');
    const result = await game.run(`(async () => {
      const { Engine, BN } = HB;
      await Engine.loadFromStorage();
      Engine.doCollapse(1, { force: true, silent: true });
      const save = JSON.parse(atob(Engine.exportSave()));
      Object.assign(save.blocks.b002, { unlocked: true, count: 1 });
      save.civBlocks.civ_l1.automations.auto_loop = true;
      save.layers[1].ratePerSec = 123;
      const { status, report } = await Engine.importSave(JSON.stringify(save));
      const state = Engine.getState();
      const exported = JSON.parse(atob(Engine.exportSave()));
      const rates = [1, 2].map(id => {
        const expected = Engine.getLayerIncomeRate(id);
        return [BN.toNumber(expected), state.layers[id].ratePerSec, exported.layers[id].ratePerSec, expected];
      });
      return { status, report, sameTimestamp: save.lastSaveTime === Date.now(), rates };
    })()`);
    assert.equal(result.status, 'ok');
    assert.equal(result.report, null);
    assert.equal(result.sameTimestamp, true);
    assert.equal(result.rates[0][0], 1);
    for (const [perSec, live, exported, expected] of result.rates) {
      assert.ok(perSec > 0);
      assert.deepEqual(live, expected);
      assert.deepEqual(exported, expected);
    }
  });
  console.log('P2-B PASS | same-timestamp import and immediate export match both unlocked layer income rates');

  await withOrigin(cdp, async page => {
    const game = await page('/engine');
    assert.deepEqual(await game.run(`(async () => {
      const { Engine } = HB;
      await Engine.loadFromStorage();
      const state = Engine.getState();
      state.blocks.b001.level = 229;
      state.layers[1].currency = '8649097483010882.00000000000000001';
      const imported = await Engine.importSave(JSON.stringify(state));
      const upgraded = Engine.upgradeBlock('b001', 1);
      const saved = await Engine.saveToStorage();
      return [imported.status, upgraded, saved];
    })()`), ['ok', true, 'ok']);
    const reopened = await page('/engine');
    assert.deepEqual(await reopened.run(`(async () => {
      const { Engine, BN } = HB;
      await Engine.loadFromStorage();
      const state = Engine.getState();
      const balance = state.layers[1].currency;
      const conflicting = { ...balance, i: 1 };
      state.layers[1].currency = conflicting;
      const rejected = await Engine.importSave(JSON.stringify(state));
      return [Engine.getSaveStatus(), state.blocks.b001.level, balance.d, balance.s,
        Object.hasOwn(balance, 'i'), BN.cmp(balance, '1.00000000000000001'), BN.cmp(balance, 1), rejected.status];
    })()`), ['ok', 230, '100000000000000001', 17, false, 0, 1, 'invalid']);
  });
  console.log('P1 PASS | decimal import, purchase, save and reopen preserve 1.00000000000000001');

  await withOrigin(cdp, async page => {
    const reference = await page('/engine');
    const game = await page('/engine');
    const uninterrupted = await reference.run(`(() => {
      const { Engine } = HB;
      const state = Engine.getState();
      Object.assign(state.blocks.b007, { unlocked: true, count: 1 });
      Engine.simulateElapsed(17);
      const { currency, runEarned, totalEarned } = state.layers[1];
      return [currency, runEarned, totalEarned, state.blocks.b007.progress];
    })()`);
    assert.deepEqual(await game.run(`(async () => {
      const { Engine, BN } = HB;
      await Engine.loadFromStorage();
      const state = Engine.getState();
      Object.assign(state.blocks.b007, { unlocked: true, count: 1 });
      Engine.simulateElapsed(10);
      return [BN.toNumber(state.layers[1].totalEarned), await Engine.saveToStorage()];
    })()`), [5060, 'ok']);
    const reopened = await page('/engine');
    const resumed = await reopened.run(`(async () => {
      const { Engine, BN } = HB;
      const savedAt = Date.now();
      Date.now = () => savedAt + 7000;
      const raw = JSON.parse(localStorage.getItem(Engine.saveKey)).raw;
      const report = await Engine.loadFromStorage();
      const state = Engine.getState();
      const { currency, runEarned, totalEarned } = state.layers[1];
      const invalid = JSON.parse(raw);
      invalid.blocks.b007.surge.time = -1;
      const rejected = await Engine.importSave(JSON.stringify(invalid));
      const forged = JSON.parse(raw);
      const savedCycle = [forged.blocks.b007.surge.cyc, forged.blocks.b007.surge.time];
      Object.assign(forged.blocks.b007.surge, { cyc: 5, time: 5 });
      const rejectedCycle = await Engine.importSave(JSON.stringify(forged));
      return [Engine.getSaveStatus(), report?.elapsedSec, currency, runEarned, totalEarned,
        state.blocks.b007.progress, BN.toNumber(totalEarned), rejected.status, rejectedCycle.status, savedCycle];
    })()`);
    assert.deepEqual(resumed, ['ok', 7, ...uninterrupted, 5819, 'invalid', 'invalid', [10, 10]]);
    closeTo(resumed[5], 0.60175, 1e-14);
  });
  console.log('P2.2 PASS | b007 rejects the forged cycle and preserves valid surge rewards and progress');

  await withOrigin(cdp, async page => {
    const game = await page('/engine');
    assert.deepEqual(await game.run(`(async () => {
      const { Engine } = HB;
      const now = Date.now();
      Date.now = () => now;
      await Engine.loadFromStorage();
      const state = Engine.getState();
      Object.assign(state.blocks.b007, { unlocked: true, count: 1 });
      Object.assign(state.civBlocks.civ_l1, { unlocked: true, stacks: 2, techLevel: 2 });
      const cycle = Engine.getBlockCycle('b007');
      Engine.simulateElapsed(cycle);
      const save = Engine.exportSave();
      const surge = JSON.parse(atob(save)).blocks.b007.surge;
      await Engine.hardReset();
      const before = Engine.getBlockCycle('b007');
      const imported = await Engine.importSave(save);
      const restored = JSON.parse(atob(Engine.exportSave())).blocks.b007.surge;
      return [before, cycle === 10 / 1.12, surge.cyc === cycle,
        imported.status, JSON.stringify(restored) === JSON.stringify(surge)];
    })()`), [10, true, true, 'ok', true]);
  });
  console.log('P2.2 PASS | a convergence-boosted surge survives import into an unboosted game');

  await withOrigin(cdp, async page => {
    const [a, b] = await Promise.all([page('/engine?noLocks'), page('/engine?noLocks')]);
    await a.run('localStorage.setItem(HB.Engine.saveKey, JSON.stringify({...HB.Engine.getState(), saveRev: 7}))');
    await Promise.all([a, b].map(tab => tab.run('HB.Engine.loadFromStorage()')));
    const results = await Promise.all([a, b].map((tab, i) => tab.run(
      'navigator.locks === undefined && (HB.Engine.getState().stats.totalClicks = ' + (i + 1) + ', HB.Engine.saveToStorage())')));
    assert.deepEqual(results.slice().sort(), ['conflict', 'ok']);
    const winner = results.indexOf('ok') + 1;
    const reader = await page('/engine?noLocks');
    assert.deepEqual(await reader.run('HB.Engine.loadFromStorage().then(() => [HB.Engine.getState().saveRev, HB.Engine.getState().stats.totalClicks])'), [8, winner]);
    console.log('1 PASS | two actual no-Web-Locks tabs, one revision-8 commit and one conflict');
    assert.equal(await reader.run('HB.Engine.getState().layers[1].currency = HB.BN.from(8649097483010881); HB.Engine.importSave(JSON.stringify({...HB.Engine.getState(), saveRev: 250})).then(result => result.status)'), 'ok');
    assert.equal(await reader.run('HB.Engine.getState().saveRev'), 9);
    const stale = winner === 1 ? a : b;
    assert.equal(await stale.run('HB.Engine.importSave("invalid").then(result => result.status)'), 'invalid');
    assert.equal(await stale.run('HB.Engine.importSave(HB.Engine.exportSave()).then(result => result.status)'), 'conflict');
    const game = await page('/');
    await waitFor(() => game.run('HB.Engine.getState().saveRev === 9 && document.querySelector("#blocks-layer [data-id=b001]") !== null'), 'rev 9 reload');
    assert.equal(await game.run('HB.BN.toNumber(HB.Engine.getState().layers[1].currency)'), 8649097483010881);
    assert.equal(await reader.run('HB.Engine.saveToStorage()'), 'ok');
    await game.run('document.querySelector("#btn-save").click(); document.querySelector("#save-code-box").value = "invalid"; document.querySelector("#m-import").click()');
    await waitFor(() => game.run('alerts[0]?.includes("存档码无效")'), 'invalid code message');
    await game.run('document.querySelector("#save-code-box").value = HB.Engine.exportSave(); document.querySelector("#m-import").click()');
    await waitFor(() => game.run('alerts[1]?.includes("另一个标签页")'), 'conflict message');
    console.log('11 PASS | external rev 250 imports as local rev 9 with exact balance; UI distinguishes invalid code and conflict');
  });

  await withOrigin(cdp, async page => {
    const setup = await page('/engine');
    const broken = '</textarea><broken>';
    await setup.run('localStorage.setItem(HB.Engine.saveKey, ' + JSON.stringify(broken) + ')');
    const game = await page('/');
    await waitFor(() => game.run('HB.Engine.getSaveStatus() === "corrupt"'), 'corrupt startup');
    assert.equal(await game.run('HB.Engine.saveToStorage()'), 'corrupt');
    await game.run('clockOffset = 12000; document.querySelector("#btn-save").click()');
    await game.run('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    assert.equal(await game.run('document.querySelector("#corrupt-save-box").value'), broken);
    assert.equal(await setup.run('localStorage.getItem(HB.Engine.saveKey)'), broken);
    assert.equal(await game.run('HB.Engine.getState().saveRev'), 0);
    await game.run('clockOffset = 0; document.querySelector("#save-code-box").value = JSON.stringify({...HB.Engine.getState(), stats: {...HB.Engine.getState().stats, totalClicks: 64}}); document.querySelector("#m-import").click()');
    await waitFor(() => game.run('HB.Engine.getSaveStatus() === "ok" && HB.Engine.getState().stats.totalClicks === 64 && document.querySelector("#modal-backdrop").classList.contains("hidden")'), 'corrupt recovery via import');
    await game.run('document.querySelector("#btn-save").click(); document.querySelector("#m-reset").click()');
    await waitFor(() => game.run('HB.Engine.getState().stats.totalClicks === 0 && HB.Engine.getState().saveRev === 1'), 'manual reset');
    assert.deepEqual(await setup.run('HB.Engine.loadFromStorage().then(() => [HB.Engine.getSaveStatus(), HB.Engine.getState().saveRev])'), ['ok', 1]);
    assert.equal(await game.run('HB.Engine.saveToStorage()'), 'ok');
    console.log('2 / R2.3 PASS | corrupt raw backup, autosave paused, import and reset resume saving');
  });

  await withOrigin(cdp, async page => {
    const game = await page('/');
    await waitFor(() => game.run('HB.Engine.getSaveStatus() === "empty" && document.querySelector("#blocks-layer [data-id=b002]") !== null'), 'scene startup');
    await game.run(`{
      const civ = HB.Engine.getState().civBlocks.civ_l1;
      civ.unlocked = civ.automations.auto_click = true;
    }`);
    await waitFor(() => game.run('document.querySelector("#wallet-rate").textContent === "4/s"'), 'HUD shows initial block auto-clicks');
    await game.run('HB.Engine.getState().civBlocks.civ_l1.automations.auto_click = false');
    assert.match(await game.run('document.querySelector("#blocks-layer [data-id=b002]").click(); document.querySelector("#insp-unlock").textContent'), /建造/);
    await game.run('const st = HB.Engine.getState(); st.layers[1].currency = HB.BN.from(90); st.civBlocks.civ_l1.unlocked = true; st.civBlocks.civ_l1.automations.auto_unlock = true; HB.Engine.tick(0.25)');
    await waitFor(() => game.run('document.querySelector("#insp-expand")?.textContent.includes("扩建")'), 'inspector rebuild after unlock');
    assert.equal(await game.run('document.querySelector("#insp-expand").click(); HB.Engine.getState().blocks.b002.count'), 2);
    await game.run(`{
      const st = HB.Engine.getState();
      st.layers[1].currency = HB.BN.from(1e5);
      const autos = st.civBlocks.civ_l1.automations;
      Object.assign(autos, { auto_unlock: false, auto_expand: true, auto_upgrade: true });
      HB.Engine.tick(0.25);
      autos.auto_expand = autos.auto_upgrade = false;
    }`);
    await waitFor(() => game.run('document.querySelector(".insp-sub")?.textContent.includes("×3 · Lv.1")'), 'inspector subtitle updates');
    assert.match(await game.run('document.querySelector("#insp-expand [data-action-label]").textContent'), /×4/);
    console.log('7 PASS | open b002 inspector switches from 建造 to 扩建 after automatic unlock');

    const malformed = await game.run('Promise.all(["blocks", "civBlocks"].map((key, i) => { const save = JSON.parse(atob(HB.Engine.exportSave())); save[key][i ? "civ_l1" : "b002"].progress = 1e100; return HB.Engine.importSave(JSON.stringify(save)).then(result => result.status); }))');
    assert.deepEqual(malformed, ['invalid', 'invalid']);
    assert.equal(await game.run('const save = JSON.parse(atob(HB.Engine.exportSave())); save.blocks.b002.progress = 50; save.civBlocks.civ_l1.progress = 0.999; HB.Engine.importSave(JSON.stringify(save)).then(result => result.status)'), 'ok');
    console.log('10 PASS | both 1e100 progress values rejected; legacy block cap 50 accepted');

    await game.run(`{
      const st = HB.Engine.getState();
      HB.Engine.doCollapse(1, { force: true, silent: true });
      const civ = st.civBlocks.civ_l1;
      civ.techLevel = 10;
      st.layers[2].currency = HB.BN.from(100);
      document.querySelector('#layer-tabs [data-layer="2"]').click();
      document.querySelector('#blocks-layer [data-id=civ_l1]').click();
      HB.Engine.upgradeBlock('civ_l1', 1);
      civ.loopTimer = 5.9;
      civ.automations.auto_loop = true;
      HB.Engine.tick(0.25, { offline: true });
      civ.automations.auto_loop = false;
    }`);
    await waitFor(() => game.run('document.querySelector(".insp-sub")?.textContent === "收敛 10/10 · 叠层 ×2 · Lv.1"'), 'civilization inspector stack and level update');

    await game.run('IDBObjectStore.prototype.put = () => { throw new DOMException("Full", "QuotaExceededError"); }; clockOffset = 12000');
    await waitFor(() => game.run('HB.Engine.getSaveStatus() === "quota" && document.querySelector("#btn-save").title.includes("空间不足")'), 'quota warning');
    assert.equal(await game.run('document.querySelector("#btn-save").click(); JSON.parse(atob(document.querySelector("#save-code-box").value)).version'), 1);
    assert.equal(await game.run('document.querySelector("#modal-body").textContent.includes("空间不足")'), true);
    for (const route of ['/?rejectLocks', '/?noIDB&noLocks']) {
      const tab = await page(route);
      await waitFor(() => tab.run('HB.Engine.getSaveStatus() === "memory" && document.querySelector("#blocks-layer [data-id=b001]") !== null'), route);
      assert.equal(await tab.run('HB.Engine.saveToStorage()'), 'memory');
    }
  });

  await withOrigin(cdp, async page => {
    const denied = await page('/?storageGetter&noIDB');
    await waitFor(() => denied.run('HB.Engine.getSaveStatus() === "memory" && document.querySelector("#blocks-layer [data-id=b001]") !== null'), 'throwing storage getter');
    assert.equal(await denied.run('HB.Engine.saveToStorage()'), 'memory');
    console.log('9 PASS | throwing storage getter, rejected lock and missing IDB start the game; quota warning keeps export available');
  });

  await withOrigin(cdp, async page => {
    const denied = await page('/engine?denyBackupRead');
    assert.deepEqual(await denied.run(`(async () => {
      const engine = HB.Engine;
      await engine.loadFromStorage();
      const initial = engine.getSaveStatus();
      engine.getState().stats.totalClicks = 39;
      const result = await engine.saveToStorage();
      return [initial, result, engine.getState().saveRev, idbWrites];
    })()`), ['empty', 'ok', 1, 1]);
    const mirror = await page('/engine');
    assert.deepEqual(await mirror.run(`HB.Engine.loadFromStorage().then(() =>
      [localStorage.getItem(HB.Engine.saveKey), HB.Engine.getState().stats.totalClicks])`), [null, 39]);
  });
  await withOrigin(cdp, async page => {
    const game = await page('/engine?denyBackupRead');
    assert.equal(await game.run(`(async () => {
      const engine = HB.Engine;
      localStorage.setItem(engine.saveKey, JSON.stringify(engine.getState()));
      await engine.loadFromStorage();
      denyBackupRead = false;
      return engine.saveToStorage();
    })()`), 'conflict');
    assert.equal(await game.run('idbWrites'), 0);
  });
  console.log('R3.3 PASS | denied backup reads allow an empty writable primary; a recovered legacy save is protected');

  await withOrigin(cdp, async page => {
    const game = await page('/engine?denyBackupRead');
    assert.deepEqual(await game.run(`(async () => {
      const engine = HB.Engine;
      const legacy = JSON.parse(JSON.stringify(engine.getState()));
      legacy.saveRev = 7;
      legacy.stats.totalClicks = 1234;
      localStorage.setItem(engine.saveKey, JSON.stringify(legacy));
      await engine.loadFromStorage();
      engine.getState().stats.totalClicks = 39;
      const first = await engine.saveToStorage();
      denyBackupRead = false;
      const second = await engine.saveToStorage();
      return [first, second, engine.getState().saveRev, idbWrites,
        localStorage.getItem(engine.saveKey) === JSON.stringify(legacy)];
    })()`), ['ok', 'conflict', 1, 1, true]);
    const reopened = await page('/engine?denyBackupRead');
    assert.deepEqual(await reopened.run(`(async () => {
      const engine = HB.Engine;
      await engine.loadFromStorage();
      const whileDenied = await engine.saveToStorage();
      denyBackupRead = false;
      const afterRecovery = await engine.saveToStorage();
      return [whileDenied, afterRecovery, engine.getState().saveRev, idbWrites,
        JSON.parse(localStorage.getItem(engine.saveKey)).stats.totalClicks];
    })()`), ['ok', 'conflict', 2, 1, 1234]);
  });
  await withOrigin(cdp, async page => {
    const game = await page('/engine?denyBackupRead');
    assert.deepEqual(await game.run(`(async () => {
      const { Engine, BN } = HB;
      await Engine.loadFromStorage();
      const q = BN.div(8649097483010881, 2);
      Engine.getState().layers[1].currency = BN.add(q, 0.25);
      const first = await Engine.saveToStorage();
      denyBackupRead = false;
      const second = await Engine.saveToStorage();
      await Engine.loadFromStorage();
      const mirror = JSON.parse(localStorage.getItem(Engine.saveKey));
      return [first, second, mirror.rev, BN.toNumber(BN.sub(Engine.getState().layers[1].currency, q))];
    })()`), ['ok', 'ok', 2, 0.25]);
  });
  console.log('Final P1.2 PASS | pending legacy backup survives reload and recovery; an empty backup is synced');

  await withOrigin(cdp, async page => {
    const game = await page('/engine');
    assert.deepEqual(await game.run(`(async () => {
      const engine = HB.Engine;
      await engine.loadFromStorage();
      await engine.saveToStorage();
      const badMirror = JSON.parse(localStorage.getItem(engine.saveKey));
      badMirror.rev++;
      badMirror.raw = 'broken at the same revision';
      localStorage.setItem(engine.saveKey, JSON.stringify(badMirror));
      engine.getState().stats.totalClicks = 51;
      const result = await engine.saveToStorage();
      const mirror = JSON.parse(localStorage.getItem(engine.saveKey));
      const primary = await new Promise((resolve, reject) => {
        const open = indexedDB.open(engine.saveKey);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('saves');
          const request = tx.objectStore('saves').get(engine.saveKey);
          request.onsuccess = () => resolve(request.result);
          tx.oncomplete = () => db.close();
          tx.onerror = () => reject(tx.error);
        };
      });
      return [result, mirror.epoch, mirror.rev, mirror.raw === primary.raw, JSON.parse(mirror.raw).stats.totalClicks];
    })()`), ['ok', '0', 2, true, 51]);
  });
  console.log('R3.6 PASS | a corrupt mirror with matching epoch/rev is repaired from the committed primary');

  for (const operation of ['import', 'reset']) {
    await withOrigin(cdp, async page => {
      const game = await page('/');
      await waitFor(() => game.run('HB.Engine.getSaveStatus() === "empty" && document.querySelector("#blocks-layer [data-id=b001]") !== null'), 'game before queued ' + operation);
      await game.run('HB.Engine.getState().stats.totalClicks = 28; HB.Engine.saveToStorage()');
      const blocker = await page('/engine');
      await blocker.run('navigator.locks.request(HB.Engine.saveKey, () => new Promise(resolve => { window.releaseLock = resolve; })); true');
      await waitFor(() => blocker.run('Boolean(window.releaseLock)'), 'lock acquired');
      await game.run('document.querySelector("#btn-save").click(); document.querySelector("#save-code-box").value = JSON.stringify({...HB.Engine.getState(), saveRev: 999}); document.querySelector("#m-' + operation + '").click()');
      await waitFor(() => blocker.run('navigator.locks.query().then(result => result.pending.some(item => item.name === HB.Engine.saveKey))'), operation + ' waiting');
      await game.run('document.querySelector("#m-bench").click()');
      await blocker.run('releaseLock()');
      await waitFor(() => blocker.run('navigator.locks.query().then(result => !result.held.some(item => item.name === HB.Engine.saveKey) && !result.pending.some(item => item.name === HB.Engine.saveKey))'), operation + ' released');
      assert.deepEqual(await blocker.run('HB.Engine.loadFromStorage().then(() => [HB.Engine.getState().saveRev, HB.Engine.getState().stats.totalClicks])'), [1, 28]);
    });
  }
  console.log('8 PASS | queued import and reset both cancelled when entering benchmark');

  await withOrigin(cdp, async page => {
    const setup = await page('/engine');
    await setup.run(`{
      const st = HB.Engine.getState();
      st.lastSaveTime = Date.now() - 20000;
      st.saveRev = 7;
      st.stats.totalClicks = 17;
      Object.assign(st.blocks.b002, { unlocked: true, count: 1 });
      localStorage.setItem(HB.Engine.saveKey, JSON.stringify(st));
    }`);
    const game = await page('/?holdWrites');
    await waitFor(() => game.run('Boolean(window.heldWrite)'), 'startup offline write is active');
    assert.deepEqual(await game.run(`[
      document.querySelector('#btn-save').disabled,
      document.querySelector('#btn-save').dispatchEvent(new MouseEvent('click')),
      Boolean(document.querySelector('#m-bench')),
      HB.Engine.getState().blocks.b108.unlocked
    ]`), [true, true, false, false]);
    await game.run('holdWrites = false');
    await waitFor(() => game.run('!document.querySelector("#btn-save").disabled && HB.Engine.getState().saveRev === 8'), 'startup commit finishes and enables save menu');
    await game.run('window.realState = HB.Engine.getState(); realState.stats.totalClicks = 55; heldWrite = null; holdWrites = true; clockOffset = 12000');
    await waitFor(() => game.run('Boolean(window.heldWrite)'), 'autosave write is active');
    await game.run('document.querySelector("#btn-save").click(); document.querySelector("#m-bench").click(); holdWrites = false; clockOffset = 0');
    assert.deepEqual(await game.run(`[
      HB.Engine.getState() !== realState,
      HB.Engine.getState().blocks.b108.unlocked,
      realState.blocks.b108.unlocked,
      HB.BN.lt(realState.layers[1].currency, '1e50')
    ]`), [true, true, false, true]);
    assert.equal(await game.run('HB.Engine.saveToStorage()'), 'cancelled');
    assert.deepEqual(await setup.run(`HB.Engine.loadFromStorage().then(() => {
      const st = HB.Engine.getState();
      return [st.saveRev, st.stats.totalClicks, st.blocks.b108.unlocked, HB.BN.gt(st.layers[1].currency, 0)];
    })`), [8, 17, false, true]);
  });
  console.log('R2.1 PASS | held startup write gates benchmark; held autosave aborts and benchmark uses separate state');

  await withOrigin(cdp, async page => {
    const game = await page('/');
    await waitFor(() => game.run('!document.querySelector("#btn-save").disabled && Boolean(document.querySelector("#blocks-layer [data-id=b001]"))'), 'benchmark scene ready');
    assert.deepEqual(await game.run(`(() => {
      const entries = Object.values(HB.BLOCKS);
      const layers = Object.values(HB.BLOCKS_BY_LAYER);
      const original = JSON.stringify([entries, layers]);
      entries.forEach(Object.freeze);
      layers.forEach(Object.freeze);
      document.querySelector('#btn-save').click();
      document.querySelector('#m-bench').click();
      const b108 = HB.Engine.getBlockDef('b108');
      return [
        original === JSON.stringify([Object.values(HB.BLOCKS), Object.values(HB.BLOCKS_BY_LAYER)]),
        layers.every((layer, index) => layer === HB.BLOCKS_BY_LAYER[index + 1]),
        HB.BLOCKS.b108.layer, b108.layer, b108.gx, b108.gy,
        HB.Engine.getLayerBlocks(1).length, HB.Engine.getLayerBlocks(4).length,
        document.querySelectorAll('#blocks-layer [data-id]').length,
        HB.BN.gt(HB.Engine.getBlockIncomeRate('b108'), 0)
      ];
    })()`), [true, true, 4, 1, 11, 4, 108, 0, 108, true]);
    const links = await game.run(`(() => {
      const { Engine, TileVFX } = HB;
      const canvas = document.querySelector('#tile-vfx-canvas');
      const background = document.querySelector('#tile-bg-canvas');
      const context = background.getContext('2d');
      const foreground = canvas.getContext('2d');
      TileVFX.init(canvas, background);
      const stroke = context.stroke;
      const foregroundStroke = foreground.stroke;
      const fillText = foreground.fillText;
      let connections = 0;
      let routes, badges;
      context.stroke = function (...args) {
        if (this.getLineDash().length > 0) connections++;
        return stroke.apply(this, args);
      };
      foreground.stroke = function (...args) {
        if (Math.abs(this.lineWidth - 1.65) < 0.001) routes.push(this.strokeStyle);
        return foregroundStroke.apply(this, args);
      };
      foreground.fillText = function (label, ...args) {
        if (label.startsWith('+') && label.endsWith('%')) badges.push(label);
        return fillText.call(this, label, ...args);
      };
      const edge = (parent, child, selectedId) => {
        connections = 0;
        routes = [];
        badges = [];
        TileVFX.invalidateGraph();
        const tiles = new Map([[parent, { cache: { unlocked: true } }], [child, { cache: { unlocked: false } }]]);
        const getPos = id => {
          const def = Engine.getBlockDef(id);
          const cx = (def.gx + 1) * 80, cy = (def.gy + 5) * 80;
          return { cx, cy, left: cx - 30, top: cy - 30 };
        };
        TileVFX.render(0, tiles, getPos, { x: 0, y: 0, scale: 0.5 }, { selectedId }, 60);
        const a = Engine.getBlockDef(parent), b = Engine.getBlockDef(child);
        return [Math.abs(a.gx - b.gx) + Math.abs(a.gy - b.gy), connections, routes, badges];
      };
      try {
        return ['b012', 'b013'].map(id => edge('b012', 'b013', id))
          .concat(['b020', 'b021'].map(id => edge('b020', 'b021', id)));
      } finally {
        context.stroke = stroke;
        foreground.stroke = foregroundStroke;
        foreground.fillText = fillText;
      }
    })()`);
    assert.deepEqual(links.slice(0, 2), [[12, 0, [], []], [12, 0, [], []]]);
    for (const [index, color] of ['#4ea87e', '#5b8fd9'].entries()) {
      const [distance, backgroundStrokes, routes, badges] = links[index + 2];
      assert.deepEqual([distance, backgroundStrokes, routes], [1, 1, [color]]);
      assert.equal(badges.length, 1);
      assert.match(badges[0], /^\+\d+(?:\.\d+)?%$/);
    }
  });
  console.log('R3.7 PASS | the 108-tile benchmark renders and produces from an isolated layer view');
  console.log('P2-C PASS | both benchmark canvases omit the 12-cell link for either selection and draw the 1-cell link');

  await withOrigin(cdp, async page => {
    const game = await page('/');
    await waitFor(() => game.run('!document.querySelector("#btn-save").disabled && Boolean(document.querySelector("#blocks-layer [data-id=b002]"))'), 'inspector ready');
    const checks = await game.run(`(() => {
      const { BN, Engine } = HB;
      const state = Engine.getState();
      const core = state.civBlocks.civ_l1;
      core.unlocked = core.automations.auto_click = true;
      state.blocks.b001.level = 5;
      Object.assign(state.blocks.b002, { unlocked: true, count: 1, level: 5 });
      Engine.invalidateMods();
      const readRate = id => {
        document.querySelector('#blocks-layer [data-id=' + id + ']').click();
        return [...document.querySelectorAll('#inspector .stat-box')]
          .find(box => box.querySelector('.stat-label')?.textContent === '净秒产')
          ?.querySelector('.stat-val').textContent;
      };
      return [readRate('b001'), readRate('b002'), BN.format(Engine.getBlockIncomeRate('b002')) + '/s',
        BN.gt(Engine.getBlockIncomeRate('b002'), BN.div(Engine.getBlockYield('b002'), Engine.getBlockCycle('b002')))];
    })()`);
    assert.equal(checks[0], '24/s');
    assert.equal(checks[1], checks[2]);
    assert.equal(checks[3], true);
    assert.deepEqual(await game.run(`(() => {
      const { BN, Engine, TileVFX } = HB;
      const state = Engine.getState();
      const pulses = [];
      const triggerPulse = TileVFX.triggerPulse;
      TileVFX.triggerPulse = (...args) => {
        pulses.push(args);
        triggerPulse(...args);
      };
      try {
        state.layers[1].currency = BN.from(1e5);
        document.querySelector('#insp-upgrade').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        state.layers[1].currency = BN.from(0);
        document.querySelector('#insp-upgrade').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        return [state.blocks.b002.level, pulses];
      } finally {
        TileVFX.triggerPulse = triggerPulse;
      }
    })()`), [6, [['b002', 'stack']]]);
    console.log('UI PASS | successful manual upgrade emits one stack pulse; unaffordable upgrade emits none');
    assert.equal(await game.run(`(() => {
      const state = HB.Engine.getState();
      HB.Engine.doCollapse(1, { force: true, silent: true });
      const core = state.civBlocks.civ_l1;
      Object.assign(core, { techLevel: 0, stacks: 10, level: 0 });
      core.automations.auto_loop = true;
      document.querySelector('[data-layer="2"]').click();
      return document.querySelector('#insp-civ-rate').textContent;
    })()`), '+0.17/s');
    await game.run('HB.Engine.getState().civBlocks.civ_l1.techLevel = 10');
    await waitFor(() => game.run('document.querySelector("#insp-civ-rate")?.textContent === "+0.50/s"'), 'converged core rate');
    await game.run('HB.Engine.getState().civBlocks.civ_l1.automations.auto_loop = false');
    await waitFor(() => game.run('document.querySelector("#insp-civ-rate")?.textContent === "+0.33/s"'), 'updated core loop rate');
  });
  console.log('R3.8 PASS | inspector matches engine click and acceleration rates; loop income is credited to the receiving core');
  console.log('Final P2.5 PASS | core inspector shows equivalent rates before and after convergence and refreshes on auto-loop changes');

  await withOrigin(cdp, async page => {
    const game = await page('/engine?noLocks');
    await game.run('HB.Engine.loadFromStorage()');
    assert.equal(await game.run(`(async () => {
      const st = HB.Engine.getState();
      st.stats.totalClicks = 21;
      const pending = HB.Engine.saveToStorage();
      st.stats.totalClicks = 22;
      return await pending;
    })()`), 'ok');
    assert.equal(await game.run('JSON.parse(JSON.parse(localStorage.getItem(HB.Engine.saveKey)).raw).stats.totalClicks'), 21);
    assert.deepEqual(await game.run(`(async () => {
      const st = HB.Engine.getState();
      const earlier = HB.Engine.saveToStorage();
      st.stats.totalClicks = 23;
      const later = HB.Engine.saveToStorage();
      return [...await Promise.all([earlier, later]), st.saveRev];
    })()`), ['ok', 'ok', 3]);
    const fallback = await page('/?noIDB&noLocks');
    await waitFor(() => fallback.run('HB.Engine.getSaveStatus() === "memory" && !document.querySelector("#btn-save").disabled'), 'backup startup');
    assert.deepEqual(await fallback.run('[HB.Engine.getState().saveRev, HB.Engine.getState().stats.totalClicks]'), [3, 23]);
    await fallback.run(`{
      const st = HB.Engine.getState();
      document.querySelector('#btn-save').click();
      document.querySelector('#save-code-box').value = JSON.stringify({...st, stats: {...st.stats, totalClicks: 31}});
      document.querySelector('#m-import').click();
    }`);
    await waitFor(() => fallback.run('HB.Engine.getState().stats.totalClicks === 31 && document.querySelector("#modal-backdrop").classList.contains("hidden")'), 'memory import closes dialog');
    await fallback.run('document.querySelector("#btn-save").click(); document.querySelector("#m-reset").click()');
    await waitFor(() => fallback.run('HB.Engine.getState().stats.totalClicks === 0 && document.querySelector("#modal-backdrop").classList.contains("hidden")'), 'memory reset closes dialog');
    assert.equal(await fallback.run('document.querySelector("#btn-save").textContent'), '内存模式');
    assert.equal(await fallback.run('alerts.length'), 0);
    assert.deepEqual(await fallback.run('HB.Engine.loadFromStorage().then(() => [HB.Engine.getState().saveRev, HB.Engine.getState().stats.totalClicks])'), [3, 23]);
    assert.equal(await game.run('HB.Engine.hardReset()'), 'ok');
    assert.deepEqual(await fallback.run('HB.Engine.loadFromStorage().then(() => [HB.Engine.getState().saveRev, HB.Engine.getState().stats.totalClicks])'), [1, 0]);
  });
  console.log('R2.3 / R2.4 PASS | immutable queued writes, latest backup, and memory import/reset UI');

  await withOrigin(cdp, async page => {
    const game = await page('/engine');
    await game.run(`localStorage.setItem(HB.Engine.saveKey, JSON.stringify({
      ...HB.Engine.getState(), saveRev: Number.MAX_SAFE_INTEGER
    })); HB.Engine.loadFromStorage()`);
    assert.equal(await game.run('HB.Engine.saveToStorage()'), 'revision');
    assert.equal(await game.run('HB.Engine.hardReset()'), 'ok');
    assert.deepEqual(await game.run(`(async () => {
      const st = HB.Engine.getState(), max = Number.MAX_SAFE_INTEGER;
      st.stats.totalClicks = st.stats.totalCollapses = max - 1;
      st.layers[1].collapseCount = max;
      HB.Engine.clickBlock('b001', false, 2);
      HB.Engine.doCollapse(1, { force: true, silent: true });
      const civ = st.civBlocks.civ_l1;
      Object.assign(civ, { techLevel: 10, stacks: max });
      HB.Engine.clickBlock('civ_l1', false, 2);
      civ.automations.auto_loop = true;
      HB.Engine.simulateElapsed(12);
      st.layers[1].currency = HB.BN.add(max, 2);
      st.layers[2].currency = HB.BN.from(100000000000004.125);
      const code = JSON.stringify({ ...st, saveRev: max });
      const result = await HB.Engine.importSave(code);
      const loaded = HB.Engine.getState();
      return [result.status, loaded.saveRev, loaded.stats.totalClicks, loaded.stats.totalCollapses,
        loaded.layers[1].collapseCount, loaded.civBlocks.civ_l1.stacks,
        HB.BN.toNumber(HB.BN.sub(loaded.layers[1].currency, max)), HB.BN.toNumber(loaded.layers[2].currency)];
    })()`), ['ok', 2, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER,
      Number.MAX_SAFE_INTEGER, 2, 100000000000004.125]);
    const reader = await page('/engine');
    assert.equal(await reader.run('HB.Engine.loadFromStorage().then(() => HB.Engine.getState().saveRev)'), 2);
    assert.equal(await game.run('HB.Engine.hardReset()'), 'ok');
    assert.equal(await reader.run('HB.Engine.saveToStorage()'), 'conflict');

    await game.run(`new Promise((resolve, reject) => {
      const request = indexedDB.open(HB.Engine.saveKey);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('saves', 'readwrite');
        tx.objectStore('saves').put({raw: 'broken', rev: {}, epoch: {}}, HB.Engine.saveKey);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    })`);
    assert.equal(await game.run('HB.Engine.loadFromStorage().then(() => HB.Engine.getSaveStatus())'), 'corrupt');
    assert.equal(await game.run('HB.Engine.importSave(HB.Engine.exportSave()).then(result => result.status)'), 'ok');
    const fallback = await page('/engine?noIDB');
    assert.deepEqual(await fallback.run('HB.Engine.loadFromStorage().then(() => [HB.Engine.getSaveStatus(), HB.Engine.getState().saveRev])'), ['memory', 1]);
    assert.equal(await game.run('JSON.parse(localStorage.getItem(HB.Engine.saveKey)).epoch'), '3');
  });
  console.log('R2.5 PASS | exhausted revision resets, imported MAX revision is ignored, counters and exact amounts reload');

  for (const observe of [true, false]) {
    await withOrigin(cdp, async page => {
      const game = await page(observe ? '/' : '/?noResizeObserver');
      await waitFor(() => game.run('Boolean(HB.TileVFX) && !document.querySelector("#btn-save").disabled'), 'resize fixture');
      const readings = await game.run(`(() => {
        const parent = document.createElement('div');
        const canvas = document.createElement('canvas');
        parent.style.cssText = 'width: 120px; height: 80px';
        parent.append(canvas);
        document.body.append(parent);
        let reads = 0;
        for (const property of ['clientWidth', 'clientHeight']) {
          const getter = Object.getOwnPropertyDescriptor(Element.prototype, property).get;
          Object.defineProperty(parent, property, { get() { reads++; return getter.call(this); } });
        }
        HB.TileVFX.init(canvas);
        const initial = reads;
        for (let i = 0; i < 3; i++) HB.TileVFX.render(0, new Map(), () => null, { x: 0, y: 0, scale: 1 }, HB.Engine.getState(), 60);
        parent.style.width = '180px';
        window.resizeCanvas = canvas;
        return [initial, reads];
      })()`);
      assert.deepEqual(readings, [2, 2]);
      await waitFor(() => game.run('window.resizeCanvas.style.width === "180px"'), 'canvas follows parent size');
    });
  }
  console.log('R2.10 / R2.11 PASS | dynamic quickbar and observed Canvas resize without per-frame layout reads');

  await withOrigin(cdp, async page => {
    const game = await page('/');
    await waitFor(() => game.run('Boolean(HB.TileVFX) && !document.querySelector("#btn-save").disabled'), 'DPR fixture');
    await game.send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 768, deviceScaleFactor: 1, mobile: false });
    assert.deepEqual(await game.run(`(() => {
      window.reviewDprQueries = [];
      const matchMedia = window.matchMedia.bind(window);
      window.matchMedia = query => {
        const media = matchMedia(query);
        if (query.startsWith('(resolution:')) reviewDprQueries.push(media);
        return media;
      };
      const parent = document.createElement('div');
      parent.style.cssText = 'width: 120px; height: 80px';
      const first = document.createElement('canvas');
      parent.append(first);
      document.body.append(parent);
      HB.TileVFX.init(first);
      const second = document.createElement('canvas');
      const bg = document.createElement('canvas');
      first.replaceWith(second, bg);
      HB.TileVFX.init(second, bg);
      window.reviewCanvas = second;
      window.reviewCanvasBg = bg;
      window.reviewCanvasParent = parent;
      return [first.width, first.height, second.width, second.height, bg.width, bg.height];
    })()`), [120, 80, 120, 80, 120, 80]);
    for (const [ratio, width, height] of [[1.5, 180, 120], [2, 240, 160]]) {
      await game.send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 768, deviceScaleFactor: ratio, mobile: false });
      await waitFor(() => game.run(`devicePixelRatio === ${ratio}`), 'emulated DPR ' + ratio);
      assert.deepEqual(await game.run(`(() => {
        const query = reviewDprQueries.at(-1);
        // CDP may update resolution matching without dispatching a MediaQueryList event.
        if (!query.matches) query.dispatchEvent(new MediaQueryListEvent('change', { matches: false, media: query.media }));
        const current = reviewDprQueries.at(-1);
        return [current.media, current.matches, reviewCanvas.width, reviewCanvas.height, reviewCanvasBg.width,
          reviewCanvasBg.height, reviewCanvasParent.clientWidth, reviewCanvasParent.clientHeight];
      })()`), ['(resolution: ' + ratio + 'dppx)', true, width, height, width, height, 120, 80]);
    }
  });
  console.log('R3.9 PASS | same-size Canvas replacement and repeated DPR-only changes refresh both bitmaps');
}

async function main() {
  engineChecks();
  console.log('Running browser regressions with ' + browserPath());
  const temp = path.resolve(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temp, 'hyper-block-review-'));
  try {
    const chrome = spawn(browserPath(), [
      '--headless=new', '--disable-gpu', '--no-proxy-server',
      '--no-first-run', '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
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
      await browserChecks(cdp);
      console.log('All original, round-2 and round-3 review checks passed');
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

const watchdog = setTimeout(() => {
  console.error('Regression run did not finish within 90 seconds');
  process.exitCode = 1;
}, 90000);
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => clearTimeout(watchdog));
