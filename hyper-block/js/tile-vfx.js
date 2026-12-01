(function (global) {
  'use strict';
  const HB = (global.HB = global.HB || {});

  // ==================== 18 ARCHETYPE MAPPINGS (b001..b108 + civ_l1..civ_l3) ====================
  const ARCHETYPE_GROUPS = {
    clicker: ['b001', 'b107'],
    forest: ['b002', 'b003', 'b011', 'b048', 'b082'],
    hearth: ['b006', 'b008', 'b017', 'b018', 'b023', 'b049', 'b101'],
    water: ['b005', 'b012', 'b047', 'b074', 'b095', 'b103'],
    mining: ['b007', 'b021', 'b024', 'b032', 'b051', 'b052', 'b078'],
    city: ['b004', 'b010', 'b013', 'b016', 'b019', 'b030', 'b031', 'b040', 'b066', 'b094'],
    craft: ['b009', 'b014', 'b015', 'b020', 'b026', 'b028', 'b102', 'b105'],
    gear: ['b022', 'b027', 'b029', 'b039', 'b050', 'b084', 'b086'],
    lightning: ['b025', 'b055', 'b058', 'b067', 'b075', 'b085'],
    circuit: ['b033', 'b034', 'b035', 'b036', 'b038', 'b041', 'b093'],
    bio: ['b043', 'b044', 'b045', 'b054', 'b100'],
    orbit: ['b053', 'b056', 'b057', 'b059', 'b060', 'b063', 'b064', 'b091', 'b099'],
    vortex: ['b042', 'b046', 'b061', 'b062', 'b065', 'b080', 'b081', 'b088'],
    quantum: ['b037', 'b068', 'b069', 'b072', 'b073', 'b079', 'b083'],
    chrono: ['b070', 'b071', 'b076', 'b104'],
    hypercube: ['b077', 'b087', 'b089', 'b090', 'b092', 'b096', 'b097'],
    divine: ['b098', 'b106', 'b108'],
    civ_core: ['civ_l1', 'civ_l2', 'civ_l3']
  };

  // Cohesive 10 Era Palettes [primary, secondary] matching CSS era bands
  const ERA_PALETTES = {
    1:  ['#34d399', '#a7f3d0'],
    2:  ['#38bdf8', '#bae6fd'],
    3:  ['#fb923c', '#fde047'],
    4:  ['#00f0ff', '#a5f3fc'],
    5:  ['#2dd4bf', '#99f6e4'],
    6:  ['#60a5fa', '#bfdbfe'],
    7:  ['#c084fc', '#e9d5ff'],
    8:  ['#f472b6', '#fbcfe8'],
    9:  ['#818cf8', '#c7d2fe'],
    10: ['#facc15', '#fef08a']
  };

  const ARCHETYPE_FALLBACK = {
    clicker:   ['#00f0ff', '#bae6fd'],
    forest:    ['#34d399', '#a3e635'],
    hearth:    ['#fb923c', '#fde047'],
    water:     ['#38bdf8', '#7dd3fc'],
    mining:    ['#a78bfa', '#38bdf8'],
    city:      ['#38bdf8', '#fde047'],
    craft:     ['#f472b6', '#fbcfe8'],
    gear:      ['#fb923c', '#fed7aa'],
    lightning: ['#38bdf8', '#fde047'],
    circuit:   ['#00f0ff', '#6ee7b7'],
    bio:       ['#2dd4bf', '#a7f3d0'],
    orbit:     ['#60a5fa', '#fde047'],
    vortex:    ['#c084fc', '#f472b6'],
    quantum:   ['#c084fc', '#67e8f9'],
    chrono:    ['#fbbf24', '#7dd3fc'],
    hypercube: ['#818cf8', '#fde047'],
    divine:    ['#facc15', '#ffffff'],
    civ_core:  ['#00f0ff', '#818cf8']
  };

  const ID_TO_ARCHETYPE = Object.create(null);
  for (const arch of Object.keys(ARCHETYPE_GROUPS)) {
    const list = ARCHETYPE_GROUPS[arch];
    for (let i = 0; i < list.length; i++) {
      ID_TO_ARCHETYPE[list[i]] = arch;
    }
  }

  function hashId(id) {
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) {
      h ^= id.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function hexToRgb(hex) {
    const clean = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbaStr(rgb, a) {
    return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
  }

  const VISUAL_META_CACHE = Object.create(null);
  function buildVisualMeta(id) {
    const archetype = ID_TO_ARCHETYPE[id] || 'clicker';
    const h = hashId(id);
    const seed = (h % 10000) / 10000;
    const blockDef = HB.Engine?.getBlockDef?.(id) || HB.BLOCKS?.[id];
    const eraPal = blockDef && ERA_PALETTES[blockDef.era];
    const pair = eraPal || ARCHETYPE_FALLBACK[archetype] || ARCHETYPE_FALLBACK.clicker;

    let primary = pair[0];
    let secondary = pair[1];
    if (id === 'civ_l1') { primary = '#00f0ff'; secondary = '#bae6fd'; }
    else if (id === 'civ_l2') { primary = '#818cf8'; secondary = '#e879f9'; }
    else if (id === 'civ_l3') { primary = '#fde047'; secondary = '#f472b6'; }

    const pr = hexToRgb(primary);
    const sr = hexToRgb(secondary);
    const traitType = blockDef && blockDef.trait ? blockDef.trait.type : '';
    let role = 'prod';
    if (archetype === 'civ_core' || traitType === 'clicker') role = 'core';
    else if (traitType === 'hub' || traitType === 'capstone' || traitType === 'final_capstone' ||
             id === 'b042' || id === 'b066' || id === 'b088' || id === 'b108') role = 'hub';
    else if (traitType === 'global_mult' || traitType === 'global_speed') role = 'aura';
    else if (traitType === 'crit' || traitType === 'surge') role = 'burst';

    const meta = {
      id,
      archetype,
      role,
      seed,
      phase: seed * Math.PI * 2,
      primary,
      secondary,
      pRgb: pr,
      sRgb: sr,
      p08: rgbaStr(pr, 0.08),
      p13: rgbaStr(pr, 0.13),
      p14: rgbaStr(pr, 0.14),
      p16: rgbaStr(pr, 0.16),
      p20: rgbaStr(pr, 0.20),
      p24: rgbaStr(pr, 0.24),
      p26: rgbaStr(pr, 0.26),
      p40: rgbaStr(pr, 0.40),
      p42: rgbaStr(pr, 0.42),
      p45: rgbaStr(pr, 0.45),
      p48: rgbaStr(pr, 0.48),
      p55: rgbaStr(pr, 0.55),
      p65: rgbaStr(pr, 0.65),
      p75: rgbaStr(pr, 0.75),
      p85: rgbaStr(pr, 0.85),
      p88: rgbaStr(pr, 0.88),
      s22: rgbaStr(sr, 0.22),
      s28: rgbaStr(sr, 0.28),
      s30: rgbaStr(sr, 0.30),
      s32: rgbaStr(sr, 0.32),
      s34: rgbaStr(sr, 0.34),
      s42: rgbaStr(sr, 0.42),
      s44: rgbaStr(sr, 0.44),
      s45: rgbaStr(sr, 0.45),
      s52: rgbaStr(sr, 0.52),
      s55: rgbaStr(sr, 0.55),
      s62: rgbaStr(sr, 0.62),
      s68: rgbaStr(sr, 0.68),
      s80: rgbaStr(sr, 0.80)
    };
    VISUAL_META_CACHE[id] = meta;
    return meta;
  }

  function getVisualMeta(id) {
    return VISUAL_META_CACHE[id] || buildVisualMeta(id);
  }

  function isKeyBlock(id) {
    if (!id) return false;
    if (HB.CIV_BLOCKS && HB.CIV_BLOCKS[id]) return true;
    const def = HB.Engine?.getBlockDef?.(id) || HB.BLOCKS?.[id];
    const t = def && def.trait ? def.trait.type : '';
    return t === 'clicker' || t === 'hub' || t === 'capstone' || t === 'final_capstone' ||
           id === 'b042' || id === 'b066' || id === 'b088' || id === 'b108';
  }

  // ==================== CANVAS STATE & RESIZE ====================
  let canvasEl = null;
  let ctx = null;
  let bgCanvasEl = null;
  let bgCtx = null;
  let currentZones = [];
  let viewW = 0;
  let viewH = 0;
  let dpr = 1;
  let resizeObserver = null;
  let resizeFallback = null;
  let dprQuery = null;

  const PULSE_COLORS = {
    click: [0, 240, 255],
    auto: [56, 189, 248],
    crit: [253, 224, 71],
    surge: [52, 211, 153],
    stack: [244, 114, 182]
  };
  const MAX_PULSES = 48;
  const activePulses = [];

  let graphDirty = true;
  let cachedTileCount = -1;
  let cachedIsBench = false;
  let cachedKeyTiles = [];
  let cachedConnEdges = [];
  let cachedSynergyEdges = [];

  function invalidateGraph() {
    graphDirty = true;
  }

  function setZones(list) {
    currentZones = Array.isArray(list) ? list : [];
    graphDirty = true;
  }

  function resize() {
    if (!canvasEl) return;
    const parent = canvasEl.parentElement;
    if (!parent) return;
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    if (w <= 0 || h <= 0) return;

    const nextDpr = Math.min(global.devicePixelRatio || 1, 2);
    if (w === viewW && h === viewH && nextDpr === dpr) return;

    viewW = w;
    viewH = h;
    dpr = nextDpr;
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);

    canvasEl.width = pw;
    canvasEl.height = ph;
    canvasEl.style.width = w + 'px';
    canvasEl.style.height = h + 'px';

    if (bgCanvasEl) {
      bgCanvasEl.width = pw;
      bgCanvasEl.height = ph;
      bgCanvasEl.style.width = w + 'px';
      bgCanvasEl.style.height = h + 'px';
    }
  }

  function watchDpr() {
    dprQuery?.removeEventListener('change', onDprChange);
    dprQuery = global.matchMedia?.(`(resolution: ${global.devicePixelRatio || 1}dppx)`);
    dprQuery?.addEventListener('change', onDprChange);
  }

  function onDprChange() {
    watchDpr();
    resize();
  }

  function init(canvas, bgCanvas) {
    resizeObserver?.disconnect();
    resizeObserver = null;
    resizeFallback?.disconnect();
    resizeFallback = null;
    global.removeEventListener('resize', resize);
    dprQuery?.removeEventListener('change', onDprChange);
    dprQuery = null;
    canvasEl = canvas;
    bgCanvasEl = bgCanvas || null;
    viewW = 0;
    viewH = 0;
    dpr = 0;
    graphDirty = true;
    if (!canvasEl) return;
    ctx = canvasEl.getContext('2d', { alpha: true });
    bgCtx = bgCanvasEl ? bgCanvasEl.getContext('2d', { alpha: true }) : null;
    resize();
    watchDpr();
    global.addEventListener('resize', resize);

    if (typeof ResizeObserver === 'function' && canvasEl.parentElement) {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(canvasEl.parentElement);
    } else if (typeof MutationObserver === 'function' && canvasEl.parentElement) {
      resizeFallback = new MutationObserver(resize);
      resizeFallback.observe(canvasEl.parentElement, { attributes: true });
    }
  }

  function triggerPulse(id, kind) {
    if (!id || !canvasEl) return;
    const now = performance.now();
    const rgb = PULSE_COLORS[kind] || PULSE_COLORS.auto;

    for (let i = activePulses.length - 1; i >= 0; i--) {
      const p = activePulses[i];
      if (p.id === id && now - p.startMs < 65) {
        p.rgb = rgb;
        p.startMs = now;
        return;
      }
    }
    if (activePulses.length >= MAX_PULSES) {
      activePulses.shift();
    }
    activePulses.push({
      id,
      rgb,
      startMs: now,
      duration: kind === 'stack' || kind === 'crit' ? 500 : 360
    });
  }

  // ==================== SHARED VECTOR HELPERS ====================
  function drawHalo(c, x, y, r, meta, lowDetail) {
    if (lowDetail) return;
    c.fillStyle = meta.p14;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  // Minimalist indicator for locked tiles: nothing when non-affordable, static '+' when affordable
  function drawBlueprintCube(c, cx, cy, t, affordable) {
    if (!affordable) return;
    c.strokeStyle = '#34d399';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(cx - 5, cy - 6);
    c.lineTo(cx + 5, cy - 6);
    c.moveTo(cx, cy - 11);
    c.lineTo(cx, cy - 1);
    c.stroke();
  }

  // Role markers (Hub corner anchors, Aura top diamond, Burst diagonal ticks)
  function drawRoleMarker(c, x, y, meta, isLod) {
    const role = meta.role;
    if (role === 'hub') {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 1.5;
      const b = isLod ? 5 : 4;
      c.beginPath();
      // 4 crisp corner brackets inside inner frame
      c.moveTo(x + 7, y + 7 + b); c.lineTo(x + 7, y + 7); c.lineTo(x + 7 + b, y + 7);
      c.moveTo(x + 73 - b, y + 7); c.lineTo(x + 73, y + 7); c.lineTo(x + 73, y + 7 + b);
      c.stroke();
    } else if (role === 'aura') {
      const mx = x + 40;
      const my = y + 10;
      c.fillStyle = meta.secondary;
      c.beginPath();
      c.moveTo(mx, my - 3.5);
      c.lineTo(mx + 3.5, my);
      c.lineTo(mx, my + 3.5);
      c.lineTo(mx - 3.5, my);
      c.closePath();
      c.fill();
    } else if (role === 'burst' && !isLod) {
      c.strokeStyle = meta.secondary;
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(x + 9, y + 43); c.lineTo(x + 13, y + 39);
      c.moveTo(x + 71, y + 43); c.lineTo(x + 67, y + 39);
      c.stroke();
    }
  }

  // Clean 1..5 stack tier pips at bottom of showcase window (never blocks center icon!)
  function drawTierPips(c, x, y, tier, meta) {
    const count = Math.min(5, Math.max(1, tier));
    const pipW = 5;
    const gap = 2.5;
    const totalW = count * pipW + (count - 1) * gap;
    const startX = x + 40 - totalW / 2;
    const py = y + 44.5;
    c.fillStyle = tier >= 5 ? '#fde047' : meta.primary;
    for (let i = 0; i < count; i++) {
      c.fillRect(startX + i * (pipW + gap), py, pipW, 2.2);
    }
  }

  // ==================== 18 BOLD SILHOUETTE GEOMETRIC ARCHETYPES ====================
  function drawClicker(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    const p = (t * 0.85) % 1;
    c.strokeStyle = rgbaStr(meta.pRgb, (1 - p) * 0.8);
    c.lineWidth = 1.8;
    c.beginPath();
    c.arc(cx, cy, 7 + p * 12, 0, Math.PI * 2);
    c.stroke();

    // Bold rotated diamond turret/prism
    const rot = t * 1.4;
    const rad = 9.5;
    c.fillStyle = meta.p42;
    c.strokeStyle = meta.primary;
    c.lineWidth = 2.2;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = rot + (i * Math.PI) / 2;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
    c.stroke();

    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(cx, cy, 2.8, 0, Math.PI * 2);
    c.fill();
  }

  function drawForest(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    const baseY = cy + 12;
    const sway = Math.sin(t * 2.2) * 1.8;

    // Twin bold solid pine silhouettes
    const trees = [[-9, 17, 7], [8, 15, 6.5], [0, 23, 8.5]];
    for (let i = 0; i < trees.length; i++) {
      const [ox, h, hw] = trees[i];
      const sw = sway * (i === 2 ? 1 : 0.7);
      c.fillStyle = i === 2 ? meta.p42 : meta.s22;
      c.strokeStyle = i === 2 ? meta.primary : meta.secondary;
      c.lineWidth = i === 2 ? 2.1 : 1.6;
      c.beginPath();
      c.moveTo(cx + ox + sw, baseY - h);
      c.lineTo(cx + ox - hw, baseY);
      c.lineTo(cx + ox + hw, baseY);
      c.closePath();
      c.fill();
      c.stroke();
    }
    if (!lowDetail) {
      const p = (t * 0.55) % 1;
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(cx + Math.sin(t * 3) * 10, baseY - 4 - p * 18, 1.8, 0, Math.PI * 2);
      c.fill();
    }
  }

  function drawHearth(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 16, meta, lowDetail);
    const baseY = cy + 12;
    const flick = Math.sin(t * 6.5) * 2.2;

    // Outer solid flame
    c.fillStyle = meta.p42;
    c.strokeStyle = meta.primary;
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(cx, baseY - 23 - flick);
    c.quadraticCurveTo(cx + 14, baseY - 9, cx + 9, baseY);
    c.lineTo(cx - 9, baseY);
    c.quadraticCurveTo(cx - 14, baseY - 9, cx, baseY - 23 - flick);
    c.fill();
    c.stroke();

    // Inner bright core
    c.fillStyle = meta.secondary;
    c.beginPath();
    c.moveTo(cx, baseY - 13 + flick * 0.5);
    c.quadraticCurveTo(cx + 6, baseY - 4, cx + 4, baseY);
    c.lineTo(cx - 4, baseY);
    c.quadraticCurveTo(cx - 6, baseY - 4, cx, baseY - 13 + flick * 0.5);
    c.fill();

    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(cx, baseY - 4, 2.5, 0, Math.PI * 2);
    c.fill();
  }

  function drawWater(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    // Bold twin wave ribbons + droplet core
    for (let w = 0; w < 2; w++) {
      const wy = cy + (w === 0 ? -3 : 6);
      const ph = t * (2.4 + w * 0.7) + w * 2.1;
      c.strokeStyle = w === 0 ? meta.primary : meta.secondary;
      c.lineWidth = w === 0 ? 2.4 : 1.9;
      c.beginPath();
      for (let dx = -18; dx <= 18; dx += 6) {
        const py = wy + Math.sin(dx * 0.18 + ph) * 3.5;
        if (dx === -18) c.moveTo(cx + dx, py);
        else c.lineTo(cx + dx, py);
      }
      c.stroke();
    }
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(cx + Math.cos(t * 2) * 8, cy - 3 + Math.sin(t * 2.5) * 2, 2.3, 0, Math.PI * 2);
    c.fill();
  }

  function drawMining(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    const baseY = cy + 12;
    const pulse = 1 + 0.08 * Math.sin(t * 3.5);
    // Chunky crystal cluster
    const shards = [[-7, -14, 5], [7, -13, 5], [0, -23 * pulse, 6.5]];
    for (let i = 0; i < shards.length; i++) {
      const [ox, topOff, hw] = shards[i];
      c.fillStyle = i === 2 ? meta.p42 : meta.s22;
      c.strokeStyle = i === 2 ? meta.primary : meta.secondary;
      c.lineWidth = i === 2 ? 2.2 : 1.7;
      c.beginPath();
      c.moveTo(cx + ox, baseY + topOff);
      c.lineTo(cx + ox + hw, baseY);
      c.lineTo(cx + ox - hw, baseY);
      c.closePath();
      c.fill();
      c.stroke();
    }
    // Bright glint cross
    const gs = 4 + Math.sin(t * 4) * 1.5;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(cx - gs, cy - 7); c.lineTo(cx + gs, cy - 7);
    c.moveTo(cx, cy - 7 - gs); c.lineTo(cx, cy - 7 + gs);
    c.stroke();
  }

  function drawCity(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    const baseY = cy + 12;
    const blds = [[-13, 14, 9], [12, 12, 9], [-1, 22, 11]];
    for (let i = 0; i < blds.length; i++) {
      const [ox, h, w] = blds[i];
      const bx = cx + ox - w / 2;
      const by = baseY - h;
      c.fillStyle = i === 2 ? meta.p42 : '#0c152b';
      c.strokeStyle = i === 2 ? meta.primary : meta.secondary;
      c.lineWidth = i === 2 ? 2.1 : 1.6;
      c.fillRect(bx, by, w, h);
      c.strokeRect(bx, by, w, h);
    }
    // Bold illuminated central spire window + beacon
    c.fillStyle = '#ffffff';
    c.fillRect(cx - 3, baseY - 18, 4, 4);
    if (tier >= 3) {
      c.fillStyle = rgbaStr(meta.pRgb, 0.35 + 0.15 * Math.sin(t * 4));
      c.fillRect(cx - 2.5, cy - 17, 3, 8);
    }
  }

  function drawCraft(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    // Bold infinity / figure-8 shuttle loop
    c.strokeStyle = meta.primary;
    c.lineWidth = 2.2;
    c.beginPath();
    const steps = lowDetail ? 18 : 26;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const px = cx + Math.sin(a) * 16;
      const py = cy + Math.sin(a * 2) * 8;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.stroke();

    const a = t * 2.8;
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(cx + Math.sin(a) * 16, cy + Math.sin(a * 2) * 8, 3.2, 0, Math.PI * 2);
    c.fill();
  }

  function drawBoldGear(c, gx, gy, r, teeth, rot, strokeCol, fillCol) {
    c.fillStyle = fillCol;
    c.strokeStyle = strokeCol;
    c.lineWidth = 2.0;
    c.beginPath();
    const step = (Math.PI * 2) / (teeth * 2);
    for (let i = 0; i < teeth * 2; i++) {
      const a = rot + i * step;
      const rr = i % 2 === 0 ? r + 2.5 : r - 1.5;
      const px = gx + Math.cos(a) * rr;
      const py = gy + Math.sin(a) * rr;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
    c.stroke();

    c.fillStyle = '#080d1a';
    c.beginPath();
    c.arc(gx, gy, r * 0.36, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }

  function drawGear(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    drawBoldGear(c, cx - 5, cy + 2, 9.5, 6, t * 1.3, meta.primary, meta.p42);
    drawBoldGear(c, cx + 10, cy - 5, 6.2, 5, -t * 1.6 + 0.3, meta.secondary, meta.s22);
  }

  function drawLightning(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    // Bold solid thunderbolt + plasma spark
    const pulse = 0.92 + 0.08 * Math.sin(t * 14);
    c.fillStyle = meta.p42;
    c.strokeStyle = meta.primary;
    c.lineWidth = 2.1;
    c.beginPath();
    c.moveTo(cx + 3, cy - 13 * pulse);
    c.lineTo(cx - 8, cy + 1);
    c.lineTo(cx - 1, cy + 1);
    c.lineTo(cx - 4, cy + 13 * pulse);
    c.lineTo(cx + 9, cy - 2);
    c.lineTo(cx + 2, cy - 2);
    c.closePath();
    c.fill();
    c.stroke();

    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(cx, cy, 2.2, 0, Math.PI * 2);
    c.fill();
  }

  function drawCircuit(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    // Thick 4-way bus pins
    c.strokeStyle = meta.secondary;
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(cx - 18, cy); c.lineTo(cx + 18, cy);
    c.moveTo(cx, cy - 14); c.lineTo(cx, cy + 14);
    c.stroke();

    // Solid chip body
    c.fillStyle = '#091124';
    c.strokeStyle = meta.primary;
    c.lineWidth = 2.2;
    c.fillRect(cx - 8, cy - 8, 16, 16);
    c.strokeRect(cx - 8, cy - 8, 16, 16);

    // Pulsing inner core
    const p = 0.6 + 0.4 * Math.sin(t * 4);
    c.fillStyle = rgbaStr(meta.pRgb, p);
    c.fillRect(cx - 3.5, cy - 3.5, 7, 7);
  }

  function drawBio(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    // Bold double-helix wave
    const steps = 6;
    for (let i = 0; i < steps; i++) {
      const f = i / (steps - 1);
      const px = cx - 15 + f * 30;
      const ph = f * Math.PI * 2 + t * 2.5;
      const y1 = cy + Math.sin(ph) * 8;
      const y2 = cy - Math.sin(ph) * 8;
      c.strokeStyle = meta.s45;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(px, y1); c.lineTo(px, y2);
      c.stroke();

      c.fillStyle = meta.primary;
      c.beginPath(); c.arc(px, y1, 2.8, 0, Math.PI * 2); c.fill();
      c.fillStyle = meta.secondary;
      c.beginPath(); c.arc(px, y2, 2.6, 0, Math.PI * 2); c.fill();
    }
  }

  function drawOrbit(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    // Bold tilted ring + solid planet/star
    c.save();
    c.translate(cx, cy);
    c.rotate(-0.42);
    c.strokeStyle = meta.primary;
    c.lineWidth = 2.0;
    c.beginPath();
    c.ellipse(0, 0, 17, 6.5, 0, 0, Math.PI * 2);
    c.stroke();

    const a = t * 2.1;
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(Math.cos(a) * 17, Math.sin(a) * 6.5, 2.8, 0, Math.PI * 2);
    c.fill();
    c.restore();

    c.fillStyle = meta.primary;
    c.strokeStyle = meta.secondary;
    c.lineWidth = 1.8;
    c.beginPath();
    c.arc(cx, cy, 6.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }

  function drawVortex(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    // Twin bold spiral arms around black singularity
    const arms = 2;
    const pts = lowDetail ? 8 : 12;
    for (let a = 0; a < arms; a++) {
      const base = t * 2.4 + a * Math.PI;
      c.strokeStyle = a === 0 ? meta.primary : meta.secondary;
      c.lineWidth = 2.3;
      c.beginPath();
      for (let i = 0; i <= pts; i++) {
        const f = i / pts;
        const rr = 5 + f * 12;
        const ang = base + f * 2.2;
        const px = cx + Math.cos(ang) * rr;
        const py = cy + Math.sin(ang) * rr * 0.75;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke();
    }
    c.fillStyle = '#050812';
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.8;
    c.beginPath();
    c.arc(cx, cy, 4.8, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }

  function drawQuantum(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    const ox = Math.sin(t * 2.6) * 2;
    // Bold entangled twin rings
    c.strokeStyle = meta.primary;
    c.lineWidth = 2.1;
    c.beginPath();
    c.arc(cx - 6 - ox, cy, 7.5, 0, Math.PI * 2);
    c.stroke();

    c.strokeStyle = meta.secondary;
    c.beginPath();
    c.arc(cx + 6 + ox, cy, 7.5, 0, Math.PI * 2);
    c.stroke();

    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(cx - 6 - ox, cy, 2.5, 0, Math.PI * 2);
    c.arc(cx + 6 + ox, cy, 2.5, 0, Math.PI * 2);
    c.fill();
  }

  function drawChrono(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    c.fillStyle = meta.p26;
    c.strokeStyle = meta.primary;
    c.lineWidth = 2.2;
    c.beginPath();
    c.arc(cx, cy, 12.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    const a1 = t * 2.0;
    const a2 = -t * 3.2;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a1) * 9, cy + Math.sin(a1) * 9);
    c.stroke();

    c.strokeStyle = meta.secondary;
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a2) * 6.5, cy + Math.sin(a2) * 6.5);
    c.stroke();
  }

  function drawHypercube(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 15, meta, lowDetail);
    const a1 = t * 0.9;
    const a2 = -t * 1.3;
    const rOut = 12.5;
    const rIn = 6.2;

    c.strokeStyle = meta.primary;
    c.lineWidth = 2.1;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = a1 + (i * Math.PI) / 2;
      const px = cx + Math.cos(a) * rOut;
      const py = cy + Math.sin(a) * rOut * 0.85;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
    c.stroke();

    c.fillStyle = meta.s45;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.7;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = a2 + (i * Math.PI) / 2;
      const px = cx + Math.cos(a) * rIn;
      const py = cy + Math.sin(a) * rIn * 0.85;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
    c.stroke();
  }

  function drawDivine(c, cx, cy, t, tier, meta, lowDetail) {
    drawHalo(c, cx, cy, 16, meta, lowDetail);
    // Bold 4-point star + outer halo
    c.strokeStyle = meta.primary;
    c.lineWidth = 1.8;
    c.beginPath();
    c.arc(cx, cy, 11.5, 0, Math.PI * 2);
    c.stroke();

    const s = 12 + Math.sin(t * 3) * 1.4;
    c.fillStyle = '#ffffff';
    c.strokeStyle = meta.secondary;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(cx, cy - s);
    c.lineTo(cx + 3.5, cy - 3.5);
    c.lineTo(cx + s, cy);
    c.lineTo(cx + 3.5, cy + 3.5);
    c.lineTo(cx, cy + s);
    c.lineTo(cx - 3.5, cy + 3.5);
    c.lineTo(cx - s, cy);
    c.lineTo(cx - 3.5, cy - 3.5);
    c.closePath();
    c.fill();
    c.stroke();
  }

  // L1 凡世文明方块 · 霓虹城市蓝图晶体
  function drawCivL1(c, cx, cy, t, tier, meta, techLevel, lowDetail) {
    const lv = Math.max(0, Math.min(10, techLevel | 0));
    const converged = lv >= 10;
    drawHalo(c, cx, cy, 15.5, meta, lowDetail);

    // 旋转蓝图菱形外框 (保持在 cy ± 15.5 内)
    const outerR = 14.5;
    const rot = t * 0.35;
    c.save();
    c.translate(cx, cy);
    c.rotate(rot);
    c.strokeStyle = converged ? '#bae6fd' : meta.p75;
    c.lineWidth = converged ? 1.8 : 1.5;
    c.beginPath();
    c.moveTo(0, -outerR);
    c.lineTo(outerR * 1.15, 0);
    c.lineTo(0, outerR);
    c.lineTo(-outerR * 1.15, 0);
    c.closePath();
    c.stroke();

    if (converged) {
      // 完美凡世：内嵌金色蓝图辅助线框
      const innerR = 11.2;
      c.strokeStyle = 'rgba(253, 224, 71, 0.72)';
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(0, -innerR);
      c.lineTo(innerR * 1.15, 0);
      c.lineTo(0, innerR);
      c.lineTo(-innerR * 1.15, 0);
      c.closePath();
      c.stroke();
    }
    c.restore();

    // 四角蓝图卡尺刻度
    if (!lowDetail) {
      c.strokeStyle = meta.s45;
      c.lineWidth = 1.2;
      const bx = 21, by = 13.5, bl = 3.5;
      c.beginPath();
      c.moveTo(cx - bx, cy - by + bl); c.lineTo(cx - bx, cy - by); c.lineTo(cx - bx + bl, cy - by);
      c.moveTo(cx + bx - bl, cy - by); c.lineTo(cx + bx, cy - by); c.lineTo(cx + bx, cy - by + bl);
      c.moveTo(cx - bx, cy + by - bl); c.lineTo(cx - bx, cy + by); c.lineTo(cx - bx + bl, cy + by);
      c.moveTo(cx + bx - bl, cy + by); c.lineTo(cx + bx, cy + by); c.lineTo(cx + bx, cy + by - bl);
      c.stroke();
    }

    // 阶3+: 左右反向慢旋工程弧括 (机械/蒸汽演化)
    if (lv >= 3) {
      const arcRot = -t * 0.9;
      c.strokeStyle = meta.secondary;
      c.lineWidth = 1.4;
      for (let s = 0; s < 2; s++) {
        const a0 = arcRot + s * Math.PI - 0.55;
        c.beginPath();
        c.arc(cx, cy, 17.5, a0, a0 + 1.1);
        c.stroke();
      }
    }

    // 核心微型城市天际线（随科技阶数拔节生长）
    const baseY = cy + 10.5;
    const growth = lv * 0.35;
    const towers = [
      [-9, 8 + growth * 0.6, 5],
      [9, 9 + growth * 0.7, 5],
      [0, 14 + growth, 6.5]
    ];
    for (let i = 0; i < towers.length; i++) {
      const [ox, h, w] = towers[i];
      const tx = cx + ox - w * 0.5;
      const ty = baseY - h;
      c.fillStyle = i === 2 ? meta.p42 : '#091526';
      c.strokeStyle = i === 2 ? meta.primary : meta.secondary;
      c.lineWidth = i === 2 ? 1.7 : 1.3;
      c.fillRect(tx, ty, w, h);
      c.strokeRect(tx, ty, w, h);
    }

    // 呼吸窗灯
    const winAlpha = 0.55 + 0.4 * Math.sin(t * 3.8);
    c.fillStyle = `rgba(255, 255, 255, ${winAlpha.toFixed(2)})`;
    c.fillRect(cx - 1.5, baseY - 10 - growth * 0.5, 3, 2.5);
    if (lv >= 2) {
      c.fillStyle = converged ? '#fde047' : meta.secondary;
      c.fillRect(cx - 10, baseY - 5.5, 2, 2);
      c.fillRect(cx + 8, baseY - 6.5, 2, 2);
    }

    // 阶6+: 全息蓝图扫描线 + 4 条短电路脉冲引线
    if (lv >= 6 && !lowDetail) {
      const scanY = cy - 11 + ((t * 14) % 22);
      c.strokeStyle = 'rgba(0, 240, 255, 0.7)';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(cx - 16, scanY);
      c.lineTo(cx + 16, scanY);
      c.stroke();

      c.strokeStyle = meta.p75;
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(cx - 21, cy); c.lineTo(cx - 15, cy);
      c.moveTo(cx + 15, cy); c.lineTo(cx + 21, cy);
      c.stroke();
    }

    // 阶10: 垂直塔尖光柱 + 4 颗晶框巡航数据光点
    if (converged) {
      const topY = baseY - (14 + growth);
      c.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(cx, topY);
      c.lineTo(cx, Math.max(cy - 15.5, topY - 6));
      c.stroke();

      if (!lowDetail) {
        c.fillStyle = '#ffffff';
        for (let k = 0; k < 4; k++) {
          const ang = rot + (k * Math.PI) / 2 + t * 1.4;
          const ox = cx + Math.cos(ang) * outerR * 1.15;
          const oy = cy + Math.sin(ang) * outerR;
          c.beginPath();
          c.arc(ox, oy, 1.8, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
  }

  // L2 星际文明方块 · 戴森星核浑天仪
  function drawCivL2(c, cx, cy, t, tier, meta, techLevel, lowDetail) {
    const lv = Math.max(0, Math.min(10, techLevel | 0));
    const converged = lv >= 10;
    drawHalo(c, cx, cy, 16, meta, lowDetail);

    // 阶6+: 紫红色曲速脉冲涟漪
    if (lv >= 6 && !lowDetail) {
      const wp = (t * 0.75) % 1;
      c.strokeStyle = `rgba(232, 121, 249, ${((1 - wp) * 0.55).toFixed(2)})`;
      c.lineWidth = 1.3;
      c.beginPath();
      c.ellipse(cx, cy, 8 + wp * 15, 5 + wp * 9.5, 0, 0, Math.PI * 2);
      c.stroke();
    }

    // 阶10: 上下相对论极轴喷流光束 (限制在 cy ± 15.5 内)
    if (converged) {
      const jet = 12 + Math.sin(t * 7) * 2.5;
      const grad = c.createLinearGradient(cx, cy - jet, cx, cy + jet);
      grad.addColorStop(0, 'rgba(253, 224, 71, 0)');
      grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.85)');
      grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      c.strokeStyle = grad;
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(cx, cy - jet);
      c.lineTo(cx, cy + jet);
      c.stroke();
    }

    // 1) 主倾斜戴森轨道环 + 巡航星舰
    c.save();
    c.translate(cx, cy);
    c.rotate(-0.42 + Math.sin(t * 0.6) * 0.08);
    c.strokeStyle = meta.primary;
    c.lineWidth = 1.9;
    c.beginPath();
    c.ellipse(0, 0, 21, 7.2, 0, 0, Math.PI * 2);
    c.stroke();

    const s1 = t * 2.2;
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(Math.cos(s1) * 21, Math.sin(s1) * 7.2, 2.2, 0, Math.PI * 2);
    c.fill();
    c.restore();

    // 2) 阶3+: 反向倾角分段戴森捕能云环
    if (lv >= 3) {
      c.save();
      c.translate(cx, cy);
      c.rotate(0.58 - Math.cos(t * 0.5) * 0.06);
      c.strokeStyle = meta.secondary;
      c.lineWidth = 1.7;
      for (let seg = 0; seg < 3; seg++) {
        const a0 = t * 1.1 + (seg * Math.PI * 2) / 3;
        c.beginPath();
        c.ellipse(0, 0, 18.5, 6.8, 0, a0, a0 + 1.25);
        c.stroke();
      }
      if (converged) {
        const s2 = -t * 2.6 + 1.2;
        c.fillStyle = '#fde047';
        c.beginPath();
        c.arc(Math.cos(s2) * 18.5, Math.sin(s2) * 6.8, 2.1, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    // 3) 阶6+: 高倾角陀螺内环
    if (lv >= 6) {
      c.save();
      c.translate(cx, cy);
      c.rotate(1.38 + Math.sin(t * 0.8) * 0.12);
      c.strokeStyle = converged ? 'rgba(253, 224, 71, 0.85)' : 'rgba(199, 210, 254, 0.72)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.ellipse(0, 0, 14.2, 5.2, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // 中央恒星 / 中子星奇点核
    const corePulse = 1 + 0.12 * Math.sin(t * 4.5);
    const coreR = (converged ? 5.6 : 4.8) * corePulse;
    c.fillStyle = converged ? 'rgba(253, 224, 71, 0.42)' : meta.s45;
    c.beginPath();
    c.arc(cx, cy, coreR * 1.45, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = converged ? '#fde047' : meta.secondary;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(cx, cy, coreR, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(cx, cy, 2.1, 0, Math.PI * 2);
    c.fill();
  }

  // L3 宇宙文明方块 · 四维时空超立方织机
  function drawCivL3(c, cx, cy, t, tier, meta, techLevel, lowDetail) {
    const lv = Math.max(0, Math.min(10, techLevel | 0));
    const converged = lv >= 10;
    drawHalo(c, cx, cy, 16, meta, lowDetail);

    // 莫比乌斯时间线 ∞ 无限环 + 流动光珠
    c.strokeStyle = converged ? 'rgba(253, 224, 71, 0.85)' : meta.p75;
    c.lineWidth = converged ? 1.8 : 1.5;
    c.beginPath();
    const infSteps = lowDetail ? 18 : 28;
    for (let i = 0; i <= infSteps; i++) {
      const a = (i / infSteps) * Math.PI * 2;
      const px = cx + Math.sin(a) * 19.5;
      const py = cy + Math.sin(a * 2) * 7.2;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.stroke();

    // 流动时间光珠
    const beadCount = lv >= 3 ? 2 : 1;
    for (let b = 0; b < beadCount; b++) {
      const ba = t * (converged ? 2.8 : 2.1) + b * Math.PI;
      c.fillStyle = b === 0 ? '#ffffff' : meta.secondary;
      c.beginPath();
      c.arc(cx + Math.sin(ba) * 19.5, cy + Math.sin(ba * 2) * 7.2, 2.1, 0, Math.PI * 2);
      c.fill();
    }

    // 4D 超立方体投影 (外框 + 反向内框 + 阶3+连杆)
    const aOut = t * 0.75;
    const aIn = -t * 1.15;
    const rOutX = 14.5, rOutY = 12.5;
    const rInX = 7.4, rInY = 6.4;
    const outPts = [];
    const inPts = [];
    for (let i = 0; i < 4; i++) {
      const ao = aOut + (i * Math.PI) / 2;
      const ai = aIn + (i * Math.PI) / 2;
      outPts.push([cx + Math.cos(ao) * rOutX, cy + Math.sin(ao) * rOutY]);
      inPts.push([cx + Math.cos(ai) * rInX, cy + Math.sin(ai) * rInY]);
    }

    if (lv >= 3) {
      // 维度连杆
      c.strokeStyle = converged ? 'rgba(255, 255, 255, 0.78)' : meta.s45;
      c.lineWidth = converged ? 1.3 : 1.1;
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        c.moveTo(outPts[i][0], outPts[i][1]);
        c.lineTo(inPts[i][0], inPts[i][1]);
      }
      c.stroke();

      // 外超立方面
      c.strokeStyle = meta.primary;
      c.lineWidth = 1.7;
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        if (i === 0) c.moveTo(outPts[i][0], outPts[i][1]);
        else c.lineTo(outPts[i][0], outPts[i][1]);
      }
      c.closePath();
      c.stroke();
    }

    // 内超立方面
    c.fillStyle = converged ? 'rgba(253, 224, 71, 0.24)' : meta.s22;
    c.strokeStyle = converged ? '#ffffff' : meta.secondary;
    c.lineWidth = 1.6;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      if (i === 0) c.moveTo(inPts[i][0], inPts[i][1]);
      else c.lineTo(inPts[i][0], inPts[i][1]);
    }
    c.closePath();
    c.fill();
    c.stroke();

    // 阶6+: 外围 4 颗多元宇宙泡泡微球
    if (lv >= 6 && !lowDetail) {
      for (let m = 0; m < 4; m++) {
        const ma = t * 1.1 + (m * Math.PI) / 2;
        const mx = cx + Math.cos(ma) * 21.5;
        const my = cy + Math.sin(ma) * 13.0;
        c.fillStyle = m % 2 === 0 ? meta.primary : meta.secondary;
        c.beginPath();
        c.arc(mx, my, 2.0, 0, Math.PI * 2);
        c.fill();
      }
    }

    // 阶10: 中央神圣四角星芒; 未满阶则为时空中心核
    if (converged) {
      const s = 7.5 + Math.sin(t * 3.5) * 1.0;
      c.fillStyle = '#ffffff';
      c.strokeStyle = '#fde047';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(cx, cy - s);
      c.lineTo(cx + 2.2, cy - 2.2);
      c.lineTo(cx + s, cy);
      c.lineTo(cx + 2.2, cy + 2.2);
      c.lineTo(cx, cy + s);
      c.lineTo(cx - 2.2, cy + 2.2);
      c.lineTo(cx - s, cy);
      c.lineTo(cx - 2.2, cy - 2.2);
      c.closePath();
      c.fill();
      c.stroke();
    } else {
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(cx, cy, 2.3, 0, Math.PI * 2);
      c.fill();
    }
  }

  function drawCivCore(c, cx, cy, t, tier, meta, techLevel, lowDetail) {
    if (meta.id === 'civ_l1') {
      drawCivL1(c, cx, cy, t, tier, meta, techLevel, lowDetail);
      return;
    }
    if (meta.id === 'civ_l2') {
      drawCivL2(c, cx, cy, t, tier, meta, techLevel, lowDetail);
      return;
    }
    if (meta.id === 'civ_l3') {
      drawCivL3(c, cx, cy, t, tier, meta, techLevel, lowDetail);
      return;
    }

    // 未知 civ_id 兜底
    drawHalo(c, cx, cy, 16, meta, lowDetail);
    const layers = Math.max(1, Math.min(3, Math.ceil((techLevel + 1) / 4) + 1));
    for (let l = 0; l < layers; l++) {
      const r = 6 + l * 4.2;
      const rot = t * (l % 2 === 0 ? 1.0 : -1.25);
      c.strokeStyle = l % 2 === 0 ? meta.primary : meta.secondary;
      c.lineWidth = l === layers - 1 ? 2.2 : 1.7;
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = rot + (i * Math.PI) / 3;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath();
      c.stroke();
    }
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(cx, cy, 2.8, 0, Math.PI * 2);
    c.fill();
  }

  const ARCHETYPE_DRAWERS = {
    clicker: drawClicker,
    forest: drawForest,
    hearth: drawHearth,
    water: drawWater,
    mining: drawMining,
    city: drawCity,
    craft: drawCraft,
    gear: drawGear,
    lightning: drawLightning,
    circuit: drawCircuit,
    bio: drawBio,
    orbit: drawOrbit,
    vortex: drawVortex,
    quantum: drawQuantum,
    chrono: drawChrono,
    hypercube: drawHypercube,
    divine: drawDivine
  };

  // ==================== ZONE-LEVEL AMBIENCE EFFECTS (10 ERAS + BENCH) ====================
  function drawZoneAmbience(c, tSec, minWX, minWY, maxWX, maxWY, lowDetail) {
    if (!currentZones || currentZones.length === 0) return;

    for (let zi = 0; zi < currentZones.length; zi++) {
      const z = currentZones[zi];
      if (z.maxX < minWX || z.minX > maxWX || z.maxY < minWY || z.minY > maxWY) continue;

      const zw = z.maxX - z.minX;
      const zh = z.maxY - z.minY;
      const zcx = (z.minX + z.maxX) * 0.5;
      const zcy = (z.minY + z.maxY) * 0.5;

      c.save();
      c.beginPath();
      c.rect(z.minX, z.minY, zw, zh);
      c.clip();

      if (z.isBench) {
        // Subtle sweeping radar scan across full 108 matrix
        const scanX = z.minX + ((tSec * 90) % (zw + 120)) - 60;
        const grad = c.createLinearGradient(scanX - 40, 0, scanX + 40, 0);
        grad.addColorStop(0, 'rgba(0, 240, 255, 0)');
        grad.addColorStop(0.5, 'rgba(0, 240, 255, 0.06)');
        grad.addColorStop(1, 'rgba(0, 240, 255, 0)');
        c.fillStyle = grad;
        c.fillRect(scanX - 40, z.minY, 80, zh);
        c.restore();
        continue;
      }

      const era = z.eraId;
      if (era === 1) {
        // Era 1: Campfire warm center breath + drifting emerald fireflies
        const pulse = 0.06 + 0.03 * Math.sin(tSec * 1.6);
        c.fillStyle = `rgba(52, 211, 153, ${pulse.toFixed(3)})`;
        c.beginPath();
        c.ellipse(zcx, zcy, zw * 0.42, zh * 0.42, 0, 0, Math.PI * 2);
        c.fill();
        if (!lowDetail) {
          for (let i = 0; i < 8; i++) {
            const p = (tSec * 0.14 + i * 0.125) % 1;
            const fx = z.minX + ((i * 73 + 29) % Math.max(20, zw));
            const fy = z.maxY - p * zh;
            c.fillStyle = `rgba(167, 243, 208, ${(Math.sin(p * Math.PI) * 0.55).toFixed(2)})`;
            c.beginPath();
            c.arc(fx + Math.sin(tSec * 1.5 + i) * 6, fy, 1.5, 0, Math.PI * 2);
            c.fill();
          }
        }
      } else if (era === 2) {
        // Era 2: Stone-grid masonry lines + dual canal shimmer along top/bottom
        c.strokeStyle = 'rgba(56, 189, 248, 0.08)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(z.minX, z.minY + 14); c.lineTo(z.maxX, z.minY + 14);
        c.moveTo(z.minX, z.maxY - 14); c.lineTo(z.maxX, z.maxY - 14);
        c.stroke();
        const flow = (tSec * 42) % 48;
        c.strokeStyle = 'rgba(186, 230, 253, 0.18)';
        c.setLineDash([12, 36]);
        c.lineDashOffset = -flow;
        c.beginPath();
        c.moveTo(z.minX, z.minY + 14); c.lineTo(z.maxX, z.minY + 14);
        c.moveTo(z.maxX, z.maxY - 14); c.lineTo(z.minX, z.maxY - 14);
        c.stroke();
        c.setLineDash([]);
        if (!lowDetail) {
          // 2 cruising micro sailboats along top & bottom city canals
          const pTop = (tSec * 0.08) % 1;
          const pBot = (tSec * 0.08 + 0.5) % 1;
          drawCarrier(c, 2, z.minX + pTop * zw, z.minY + 14, 0, tSec, null, false);
          drawCarrier(c, 2, z.maxX - pBot * zw, z.maxY - 14, Math.PI, tSec, null, false);
        }
      } else if (era === 3) {
        // Era 3: Industrial caution stripes at corners + rising furnace embers
        c.fillStyle = 'rgba(251, 146, 60, 0.055)';
        c.fillRect(z.minX, z.minY, zw, zh);
        c.strokeStyle = 'rgba(251, 146, 60, 0.25)';
        c.lineWidth = 2;
        c.beginPath();
        for (let k = 0; k < 3; k++) {
          const o = k * 8;
          c.moveTo(z.minX + o, z.minY + 18); c.lineTo(z.minX + 18 + o, z.minY);
          c.moveTo(z.maxX - o, z.maxY - 18); c.lineTo(z.maxX - 18 - o, z.maxY);
        }
        c.stroke();
        if (!lowDetail) {
          for (let i = 0; i < 8; i++) {
            const p = (tSec * 0.24 + i * 0.13) % 1;
            const ex = z.minX + ((i * 89 + 41) % Math.max(20, zw));
            const ey = z.maxY - p * zh;
            c.fillStyle = `rgba(253, 224, 71, ${(1 - p) * 0.5})`;
            c.fillRect(ex, ey, 2, 2);
          }
        }
      } else if (era === 4) {
        // Era 4: Cyber full-zone sweeping data scan beam + matrix bits
        const sy = z.minY + ((tSec * 65) % (zh + 40)) - 20;
        const grad = c.createLinearGradient(0, sy - 16, 0, sy + 16);
        grad.addColorStop(0, 'rgba(0, 240, 255, 0)');
        grad.addColorStop(0.5, 'rgba(0, 240, 255, 0.14)');
        grad.addColorStop(1, 'rgba(0, 240, 255, 0)');
        c.fillStyle = grad;
        c.fillRect(z.minX, sy - 16, zw, 32);
        c.strokeStyle = 'rgba(0, 240, 255, 0.35)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(z.minX, sy); c.lineTo(z.maxX, sy);
        c.stroke();
      } else if (era === 5) {
        // Era 5: Planetary bio-forcefield twin dome arcs
        c.strokeStyle = 'rgba(45, 212, 191, 0.16)';
        c.lineWidth = 1.5;
        c.beginPath();
        c.ellipse(zcx, zcy, zw * 0.46, zh * 0.46, 0, 0, Math.PI * 2);
        c.stroke();
        c.strokeStyle = 'rgba(153, 246, 228, 0.28)';
        const a0 = tSec * 0.4;
        c.beginPath();
        c.ellipse(zcx, zcy, zw * 0.42, zh * 0.42, 0, a0, a0 + 1.1);
        c.stroke();
      } else if (era === 6) {
        // Era 6: Dyson Ring central pulsing Star & corona rings (in the hollow center!)
        const sr = 24 + Math.sin(tSec * 2.2) * 2.5;
        c.fillStyle = 'rgba(251, 191, 36, 0.10)';
        c.beginPath(); c.arc(zcx, zcy, sr * 2.2, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(253, 224, 71, 0.20)';
        c.beginPath(); c.arc(zcx, zcy, sr * 1.35, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#fef08a';
        c.beginPath(); c.arc(zcx, zcy, sr * 0.55, 0, Math.PI * 2); c.fill();

        c.strokeStyle = 'rgba(96, 165, 250, 0.35)';
        c.lineWidth = 1.3;
        c.beginPath();
        c.ellipse(zcx, zcy, sr * 2.6, sr * 1.1, tSec * 0.25, 0, Math.PI * 2);
        c.stroke();

        if (!lowDetail) {
          // 2 miniature starships orbiting the central Dyson star
          const orbRot = tSec * 0.25;
          const rx = sr * 2.6, ry = sr * 1.1;
          for (let s = 0; s < 2; s++) {
            const a = tSec * 1.15 + s * Math.PI;
            const lx = Math.cos(a) * rx;
            const ly = Math.sin(a) * ry;
            const tx = -Math.sin(a) * rx;
            const ty = Math.cos(a) * ry;
            const cosR = Math.cos(orbRot), sinR = Math.sin(orbRot);
            const wx = zcx + lx * cosR - ly * sinR;
            const wy = zcy + lx * sinR + ly * cosR;
            const wAng = Math.atan2(tx * sinR + ty * cosR, tx * cosR - ty * sinR);
            drawCarrier(c, 6, wx, wy, wAng, tSec, null, false);
          }
        }
      } else if (era === 7) {
        // Era 7: Quantum standing-wave interference mesh
        c.strokeStyle = 'rgba(192, 132, 252, 0.16)';
        c.lineWidth = 1.2;
        for (let row = -1; row <= 1; row++) {
          const wy = zcy + row * (zh * 0.28);
          c.beginPath();
          for (let dx = 0; dx <= zw; dx += 18) {
            const py = wy + Math.sin(dx * 0.03 + tSec * 2.2 + row) * 8;
            if (dx === 0) c.moveTo(z.minX + dx, py);
            else c.lineTo(z.minX + dx, py);
          }
          c.stroke();
        }
      } else if (era === 8) {
        // Era 8: Cosmic twin-arm spiral galaxy dust & singularity glow
        c.fillStyle = 'rgba(244, 114, 182, 0.08)';
        c.beginPath(); c.arc(zcx, zcy, Math.min(zw, zh) * 0.35, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(244, 114, 182, 0.22)';
        c.lineWidth = 1.5;
        for (let arm = 0; arm < 2; arm++) {
          const base = tSec * 0.35 + arm * Math.PI;
          c.beginPath();
          for (let s = 0; s <= 18; s++) {
            const f = s / 18;
            const r = 12 + f * Math.min(zw, zh) * 0.42;
            const a = base + f * 2.8;
            const px = zcx + Math.cos(a) * r;
            const py = zcy + Math.sin(a) * r * 0.75;
            if (s === 0) c.moveTo(px, py); else c.lineTo(px, py);
          }
          c.stroke();
        }
      } else if (era === 9) {
        // Era 9: Hyper-dimensional rotating nested diamond lattice
        for (let l = 0; l < 2; l++) {
          const r = (l === 0 ? 0.42 : 0.28) * Math.min(zw, zh);
          const rot = tSec * (l === 0 ? 0.25 : -0.35);
          c.strokeStyle = l === 0 ? 'rgba(129, 140, 248, 0.22)' : 'rgba(199, 210, 254, 0.16)';
          c.lineWidth = 1.2;
          c.beginPath();
          for (let i = 0; i < 4; i++) {
            const a = rot + (i * Math.PI) / 2;
            const px = zcx + Math.cos(a) * r * 1.4;
            const py = zcy + Math.sin(a) * r;
            if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
          }
          c.closePath();
          c.stroke();
        }
      } else if (era === 10) {
        // Era 10: Genesis golden aurora rays radiating from apex (right side)
        const apexX = z.maxX - 40;
        const apexY = zcy;
        c.fillStyle = 'rgba(250, 204, 21, 0.08)';
        c.beginPath(); c.arc(apexX, apexY, zh * 0.55, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(254, 240, 138, 0.18)';
        c.lineWidth = 1.5;
        for (let r = -2; r <= 2; r++) {
          const ang = Math.PI + r * 0.22 + Math.sin(tSec + r) * 0.03;
          c.beginPath();
          c.moveTo(apexX, apexY);
          c.lineTo(apexX + Math.cos(ang) * zw, apexY + Math.sin(ang) * zw);
          c.stroke();
        }
      }

      c.restore();
    }
  }

  // ==================== 10-ERA EVOLVING MICRO CARRIERS ====================
  // L1: wooden cart -> canal sailboat -> steam train -> cyber hovercar
  // L2: bio shuttle -> delta starship; L3: quantum dart -> warp ark; L4: hyper prism -> genesis wing
  function drawCarrier(c, era, x, y, ang, tSec, meta, lowDetail, scale) {
    c.save();
    c.translate(x, y);
    if (scale && scale !== 1) c.scale(scale, scale);
    c.rotate(ang);

    if (era === 1) {
      // Era 1: Miniature wooden cart with 2 wheels & warm torchlight
      c.fillStyle = '#34d399';
      c.fillRect(-4.5, -2.5, 7.5, 4.5);
      c.fillStyle = '#fef08a';
      c.fillRect(2.2, -1.2, 2.2, 2.2);
      c.fillStyle = '#a7f3d0';
      c.fillRect(-3.8, 2.0, 2, 1.8);
      c.fillRect(0.2, 2.0, 2, 1.8);
    } else if (era === 2) {
      // Era 2: Canal sailboat (pointed hull + white triangular sail + V-wake)
      if (!lowDetail) {
        c.strokeStyle = 'rgba(186, 230, 253, 0.42)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(-4, 0); c.lineTo(-9, -2.6);
        c.moveTo(-4, 0); c.lineTo(-9, 2.6);
        c.stroke();
      }
      c.fillStyle = '#38bdf8';
      c.beginPath();
      c.moveTo(5.5, 0); c.lineTo(-3.5, -2.6); c.lineTo(-4.5, 0); c.lineTo(-3.5, 2.6);
      c.closePath();
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(2.5, 0); c.lineTo(-2, -3.5); c.lineTo(-2, 0);
      c.closePath();
      c.fill();
    } else if (era === 3) {
      // Era 3: Steam train (locomotive + trailing coal car + puffing steam dots)
      c.fillStyle = '#fb923c';
      c.fillRect(-1.5, -2.6, 6.5, 5.2);
      c.fillStyle = '#fef08a';
      c.fillRect(4.5, -1.4, 1.8, 2.8);
      c.fillStyle = '#fdba74';
      c.fillRect(-8.5, -2.0, 5.5, 4.0);
      if (!lowDetail) {
        const puff = (tSec * 4) % 1;
        c.fillStyle = `rgba(226, 232, 240, ${(1 - puff) * 0.7})`;
        c.beginPath();
        c.arc(-3 - puff * 6, -3 - puff * 3, 1.4 + puff, 0, Math.PI * 2);
        c.fill();
      }
    } else if (era === 4) {
      // Era 4: Cyber neon hovercar with glowing cyan trail
      if (!lowDetail) {
        c.strokeStyle = 'rgba(0, 240, 255, 0.55)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(-11, 0); c.lineTo(-3, 0);
        c.stroke();
      }
      c.fillStyle = '#00f0ff';
      c.beginPath();
      c.moveTo(6, 0); c.lineTo(1, -2.4); c.lineTo(-5, -1.8); c.lineTo(-5, 1.8); c.lineTo(1, 2.4);
      c.closePath();
      c.fill();
      c.fillStyle = '#ffffff';
      c.fillRect(3.2, -1, 2.4, 2);
    } else if (era === 5) {
      // Era 5: Bio-orbital twin-wing shuttlecraft
      c.fillStyle = 'rgba(153, 246, 228, 0.7)';
      c.fillRect(-8, -1, 4, 2);
      c.fillStyle = '#2dd4bf';
      c.beginPath();
      c.moveTo(6, 0); c.lineTo(-3, -4.5); c.lineTo(-1.5, 0); c.lineTo(-3, 4.5);
      c.closePath();
      c.fill();
      c.fillStyle = '#ffffff';
      c.fillRect(1, -1.2, 3, 2.4);
    } else if (era === 6) {
      // Era 6: Delta-wing interstellar starship with ion exhaust
      const flame = 3.5 + Math.sin(tSec * 18) * 1.4;
      c.fillStyle = '#fbbf24';
      c.beginPath();
      c.moveTo(-3.5, -1.4); c.lineTo(-3.5 - flame, 0); c.lineTo(-3.5, 1.4);
      c.closePath();
      c.fill();
      c.fillStyle = '#93c5fd';
      c.strokeStyle = '#ffffff';
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(7, 0); c.lineTo(-4, -4.8); c.lineTo(-2, 0); c.lineTo(-4, 4.8);
      c.closePath();
      c.fill();
      c.stroke();
    } else if (era === 7) {
      // Era 7: Quantum phase-shift diamond dart
      if (!lowDetail) {
        c.fillStyle = 'rgba(192, 132, 252, 0.45)';
        c.beginPath(); c.arc(-6, 0, 2, 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = '#e9d5ff';
      c.beginPath();
      c.moveTo(6, 0); c.lineTo(0, -3.5); c.lineTo(-4.5, 0); c.lineTo(0, 3.5);
      c.closePath();
      c.fill();
    } else if (era === 8) {
      // Era 8: Cosmic warp ring-ark
      c.strokeStyle = '#f472b6';
      c.lineWidth = 1.6;
      c.beginPath();
      c.ellipse(-1, 0, 2.5, 4.5, 0, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = '#ffffff';
      c.fillRect(-3.5, -1.2, 8.5, 2.4);
    } else if (era === 9) {
      // Era 9: Hyper-dimensional geometric light-skiff
      c.strokeStyle = '#818cf8';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(6, 0); c.lineTo(-3, -4.5); c.lineTo(-5, 0); c.lineTo(-3, 4.5); c.closePath();
      c.stroke();
      c.fillStyle = '#ffffff';
      c.beginPath(); c.arc(0, 0, 1.8, 0, Math.PI * 2); c.fill();
    } else {
      // Era 10: Genesis golden winged vessel
      c.fillStyle = '#facc15';
      c.beginPath();
      c.moveTo(7, 0); c.lineTo(-3, -5); c.lineTo(-1, 0); c.lineTo(-3, 5);
      c.closePath();
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath(); c.arc(1.5, 0, 1.8, 0, Math.PI * 2); c.fill();
    }

    c.restore();
  }

  // ==================== 6 ERA-THEMED CONNECTIONS + SYNERGY RESONANCE ARCS ====================
  function getConnectionStyle(era) {
    if (era === 1 || era === 5) return 'organic_trail';
    if (era === 2) return 'stone_canal';
    if (era === 3) return 'steam_rail';
    if (era === 4) return 'cyber_bus';
    if (era === 6 || era === 8) return 'stellar_warp';
    return 'quantum_tether'; // Era 7, 9, 10
  }

  const _pathPt = [0, 0, 0];
  function pointAlongPath(x1, y1, x2, y2, mx, my, isElbow, f, out) {
    const res = out || _pathPt;
    if (!isElbow) {
      res[0] = x1 + (x2 - x1) * f;
      res[1] = y1 + (y2 - y1) * f;
      res[2] = Math.atan2(y2 - y1, x2 - x1);
      return res;
    }
    const len1 = Math.hypot(mx - x1, my - y1);
    const len2 = Math.hypot(x2 - mx, y2 - my);
    const total = len1 + len2 || 1;
    const d = f * total;
    if (d <= len1) {
      const k = d / (len1 || 1);
      res[0] = x1 + (mx - x1) * k;
      res[1] = y1 + (my - y1) * k;
      res[2] = Math.atan2(my - y1, mx - x1);
      return res;
    }
    const k = (d - len1) / (len2 || 1);
    res[0] = mx + (x2 - mx) * k;
    res[1] = my + (y2 - my) * k;
    res[2] = Math.atan2(y2 - my, x2 - mx);
    return res;
  }

  function drawCivOuterField(c, id, cx, cy, half, tSec, meta, hasPulse, pulseBoost, techLevel, lowDetail) {
    const converged = techLevel >= 10;
    const pulseAlpha = hasPulse ? 0.88 : (converged ? 0.65 : 0.45);

    if (id === 'civ_l1') {
      // L1 蓝图方阵场：四角锐利 L 形卡尺 + 45° 旋转蓝图虚线菱框 + 4 个青色电路端点
      c.fillStyle = hasPulse ? meta.p14 : meta.p08;
      c.fillRect(cx - half - 12, cy - half - 12, (half + 12) * 2, (half + 12) * 2);

      const box = half + 9.5;
      const leg = 10;
      c.strokeStyle = hasPulse ? meta.p88 : (converged ? meta.p65 : meta.p45);
      c.lineWidth = hasPulse ? 2.1 : 1.7;
      c.beginPath();
      c.moveTo(cx - box, cy - box + leg); c.lineTo(cx - box, cy - box); c.lineTo(cx - box + leg, cy - box);
      c.moveTo(cx + box - leg, cy - box); c.lineTo(cx + box, cy - box); c.lineTo(cx + box, cy - box + leg);
      c.moveTo(cx - box, cy + box - leg); c.lineTo(cx - box, cy + box); c.lineTo(cx - box + leg, cy + box);
      c.moveTo(cx + box - leg, cy + box); c.lineTo(cx + box, cy + box); c.lineTo(cx + box, cy + box - leg);
      c.stroke();

      if (!lowDetail) {
        c.save();
        c.translate(cx, cy);
        c.rotate(converged ? tSec * 0.18 : 0);
        c.setLineDash([4, 5]);
        c.lineDashOffset = -tSec * 14;
        c.strokeStyle = converged ? meta.s52 : meta.s34;
        c.lineWidth = 1.1;
        const dr = half + 14;
        c.beginPath();
        c.moveTo(0, -dr); c.lineTo(dr, 0); c.lineTo(0, dr); c.lineTo(-dr, 0);
        c.closePath();
        c.stroke();
        c.restore();

        // 4 个角部青色电路端点
        c.fillStyle = converged ? '#fde047' : meta.primary;
        const cr = half + 12;
        c.fillRect(cx - cr - 1.8, cy - cr - 1.8, 3.6, 3.6);
        c.fillRect(cx + cr - 1.8, cy - cr - 1.8, 3.6, 3.6);
        c.fillRect(cx + cr - 1.8, cy + cr - 1.8, 3.6, 3.6);
        c.fillRect(cx - cr - 1.8, cy + cr - 1.8, 3.6, 3.6);
      }
      return;
    }

    if (id === 'civ_l2') {
      // L2 戴森引力星环场：紫靛星云底辉 + 双错角倾斜引力椭圆环 + 巡航星舰光点
      c.fillStyle = hasPulse ? meta.p20 : (converged ? meta.p13 : meta.p08);
      c.beginPath();
      c.arc(cx, cy, half + 14.5, 0, Math.PI * 2);
      c.fill();

      const rx = half + 14.5;
      const ry = half + 5.5;
      const t0 = -0.48 + Math.sin(tSec * 0.35) * 0.05;
      const t1 = 0.52 - Math.cos(tSec * 0.3) * 0.05;
      for (let i = 0; i < 2; i++) {
        c.save();
        c.translate(cx, cy);
        c.rotate(i === 0 ? t0 : t1);
        c.strokeStyle = i === 0 ? (hasPulse ? meta.p88 : (converged ? meta.p65 : meta.p45)) : (converged ? meta.s62 : meta.s42);
        c.lineWidth = i === 0 ? (hasPulse ? 2.0 : 1.5) : 1.25;
        c.beginPath();
        c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        c.stroke();

        if (!lowDetail) {
          const sa = tSec * (i === 0 ? 1.35 : -1.1) + i * 2.1;
          c.fillStyle = i === 0 ? '#ffffff' : (converged ? '#fde047' : meta.secondary);
          c.beginPath();
          c.arc(Math.cos(sa) * rx, Math.sin(sa) * ry, 2.2, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }

      if (converged && !lowDetail) {
        // 第 3 颗巡航星舰光点与紫金外辉
        c.save();
        c.translate(cx, cy);
        c.rotate(Math.PI * 0.5 + tSec * 0.22);
        c.strokeStyle = 'rgba(253, 224, 71, 0.36)';
        c.lineWidth = 1.0;
        c.beginPath();
        c.ellipse(0, 0, rx - 1.5, ry - 1.2, 0, 0, Math.PI * 2);
        c.stroke();
        const s3 = tSec * 1.7;
        c.fillStyle = '#fde047';
        c.beginPath();
        c.arc(Math.cos(s3) * (rx - 1.5), Math.sin(s3) * (ry - 1.2), 2.1, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      return;
    }

    // L3 时空法则星盘场：12 刻度宇宙时钟环 + 双层反向旋转金/粉法则弧 + 四角菱形时空锚点
    c.fillStyle = hasPulse ? meta.p20 : (converged ? meta.p14 : meta.p08);
    c.beginPath();
    c.arc(cx, cy, half + 14.5, 0, Math.PI * 2);
    c.fill();

    // 12 个辐射时钟刻度线
    if (!lowDetail) {
      const rIn = half + 6.5;
      const rOut = half + 11.5;
      c.strokeStyle = converged ? meta.p65 : meta.p40;
      c.lineWidth = 1.2;
      c.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        c.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
        c.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      }
      c.stroke();
    }

    // 双层反向旋转金/粉法则弧段
    const rotA = tSec * 0.42;
    const rotB = -tSec * 0.58;
    c.strokeStyle = hasPulse ? meta.p88 : (converged ? meta.p65 : meta.p45);
    c.lineWidth = hasPulse ? 2.0 : 1.5;
    for (let i = 0; i < 4; i++) {
      const a0 = rotA + (i * Math.PI) / 2;
      c.beginPath();
      c.arc(cx, cy, half + 9.5, a0, a0 + 0.85);
      c.stroke();
    }

    if (!lowDetail) {
      c.strokeStyle = converged ? meta.s68 : meta.s44;
      c.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        const a0 = rotB + (i * Math.PI * 2) / 3;
        c.beginPath();
        c.arc(cx, cy, half + 14, a0, a0 + 1.0);
        c.stroke();
      }

      // 4 颗对角悬停菱形时空锚点
      const rAnchor = half + 12.5;
      c.fillStyle = converged ? '#ffffff' : meta.primary;
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        const ax = cx + Math.cos(a) * rAnchor;
        const ay = cy + Math.sin(a) * rAnchor;
        c.beginPath();
        c.moveTo(ax, ay - 2.6);
        c.lineTo(ax + 2.6, ay);
        c.lineTo(ax, ay + 2.6);
        c.lineTo(ax - 2.6, ay);
        c.closePath();
        c.fill();
      }
    }
  }

  function ensureGraphCache(tileDomMap, getNodePos, tileSize) {
    const isBench = currentZones.length === 1 && currentZones[0].isBench;
    if (!graphDirty && cachedTileCount === tileDomMap.size && cachedIsBench === isBench) return;

    graphDirty = false;
    cachedTileCount = tileDomMap.size;
    cachedIsBench = isBench;
    cachedKeyTiles = [];
    cachedConnEdges = [];
    cachedSynergyEdges = [];

    const blocks = HB.BLOCKS;
    const civBlocks = HB.CIV_BLOCKS;
    const half = (tileSize || 80) * 0.5;

    for (const [id, rec] of tileDomMap.entries()) {
      const pos = getNodePos(id);
      if (!pos) continue;

      if (isKeyBlock(id)) {
        cachedKeyTiles.push({
          id,
          rec,
          pos,
          meta: getVisualMeta(id),
          isCiv: id === 'civ_l1' || id === 'civ_l2' || id === 'civ_l3'
        });
      }

      const def = HB.Engine?.getBlockDef?.(id) || blocks?.[id];
      if (!def) continue;

      // Parent -> child progression edges
      if (def.parents && def.parents.length > 0) {
        for (let i = 0; i < def.parents.length; i++) {
          const pid = def.parents[i];
          const pRec = tileDomMap.get(pid);
          if (!pRec) continue;
          const pDef = HB.Engine?.getBlockDef?.(pid) || blocks?.[pid] || civBlocks?.[pid];
          if (!pDef) continue;

          const manhattan = Math.abs(def.gx - pDef.gx) + Math.abs(def.gy - pDef.gy);
          if (isBench ? manhattan > 2 : manhattan > 4) continue;

          const pPos = getNodePos(pid);
          if (!pPos) continue;

          const dx = pos.cx - pPos.cx;
          const dy = pos.cy - pPos.cy;
          let x1, y1, x2, y2, mx = 0, my = 0;
          let isElbow = false;

          if (dy === 0) {
            const dir = dx > 0 ? 1 : -1;
            x1 = pPos.cx + dir * half; y1 = pPos.cy;
            x2 = pos.cx - dir * half; y2 = pos.cy;
          } else if (dx === 0) {
            const dir = dy > 0 ? 1 : -1;
            x1 = pPos.cx; y1 = pPos.cy + dir * half;
            x2 = pos.cx; y2 = pos.cy - dir * half;
          } else {
            isElbow = true;
            const dirX = dx > 0 ? 1 : -1;
            const dirY = dy > 0 ? 1 : -1;
            x1 = pPos.cx + dirX * half; y1 = pPos.cy;
            mx = pos.cx; my = pPos.cy;
            x2 = pos.cx; y2 = pos.cy - dirY * half;
          }

          const angStart = isElbow ? Math.atan2(my - y1, mx - x1) : Math.atan2(y2 - y1, x2 - x1);
          const angEnd = isElbow ? Math.atan2(y2 - my, x2 - mx) : angStart;
          const isKeyLink = isKeyBlock(pid) || isKeyBlock(id);
          const style = getConnectionStyle(def.era);
          const cpx = isElbow ? mx : (x1 + x2) * 0.5;
          const cpy = isElbow ? my : (y1 + y2) * 0.5 + (dx !== 0 ? Math.sin(def.gx) * 7 : 7);

          cachedConnEdges.push({
            id,
            pid,
            def,
            rec,
            pRec,
            x1, y1, x2, y2, mx, my, isElbow,
            cpx, cpy,
            sMinX: Math.min(pPos.cx, pos.cx),
            sMaxX: Math.max(pPos.cx, pos.cx),
            sMinY: Math.min(pPos.cy, pos.cy),
            sMaxY: Math.max(pPos.cy, pos.cy),
            manhattan,
            isKeyLink,
            style,
            meta: getVisualMeta(id),
            angStart,
            angEnd
          });
        }
      }

      // Synergy resonance edges (non-bench only)
      if (!isBench && def.trait && def.trait.type === 'synergy' && def.trait.target) {
        const tId = def.trait.target;
        const tRec = tileDomMap.get(tId);
        const tPos = tRec ? getNodePos(tId) : null;
        if (tPos) {
          const dx = pos.cx - tPos.cx;
          const dy = pos.cy - tPos.cy;
          const dist = Math.hypot(dx, dy);
          if (dist > 10 && dist < 720) {
            const scaleBox1 = half / Math.max(Math.abs(dx), Math.abs(dy));
            const sx = tPos.cx + dx * scaleBox1;
            const sy = tPos.cy + dy * scaleBox1;
            const ex = pos.cx - dx * scaleBox1;
            const ey = pos.cy - dy * scaleBox1;

            const segLen = Math.hypot(ex - sx, ey - sy) || 1;
            const nx = -(ey - sy) / segLen;
            const ny = (ex - sx) / segLen;
            const bow = Math.min(38, Math.max(24, segLen * 0.34));
            const midX = (sx + ex) * 0.5 + nx * bow;
            const midY = (sy + ey) * 0.5 + ny * bow;
            const subMidX = (sx + ex) * 0.5 + nx * (bow * 0.72);
            const subMidY = (sy + ey) * 0.5 + ny * (bow * 0.72);

            cachedSynergyEdges.push({
              id, tId, rec, tRec,
              sx, sy, ex, ey, midX, midY, subMidX, subMidY,
              sMinX: Math.min(tPos.cx, pos.cx),
              sMaxX: Math.max(tPos.cx, pos.cx),
              sMinY: Math.min(tPos.cy, pos.cy),
              sMaxY: Math.max(tPos.cy, pos.cy)
            });
          }
        }
      }
    }
  }

  function drawKeyBlockFields(c, tSec, minWX, minWY, maxWX, maxWY, tileSize, lowDetail, pulseById, st) {
    const half = (tileSize || 80) * 0.5;
    const pad = 16;

    for (let idx = 0; idx < cachedKeyTiles.length; idx++) {
      const kt = cachedKeyTiles[idx];
      const rec = kt.rec;
      if (!rec.cache.unlocked) continue;
      const pos = kt.pos;
      const cx = pos.cx;
      const cy = pos.cy;

      if (cx + half + pad < minWX || cx - half - pad > maxWX ||
          cy + half + pad < minWY || cy - half - pad > maxWY) {
        continue;
      }

      const id = kt.id;
      const meta = kt.meta;
      const hasPulse = !!(pulseById && pulseById[id]);

      if (kt.isCiv) {
        const techLv = (st && st.civBlocks && st.civBlocks[id]) ? st.civBlocks[id].techLevel : 0;
        drawCivOuterField(c, id, cx, cy, half, tSec, meta, hasPulse, hasPulse ? 0.14 : 0, techLv, lowDetail);
        continue;
      }

      const speed = rec.cache.hyper ? 0.9 : 0.45;
      const rotA = tSec * speed + meta.phase;
      const rotB = -tSec * speed * 0.72 + meta.phase;

      // Soft ambient aura outside tile frame (fits cleanly inside 48-52px gap)
      c.fillStyle = hasPulse ? meta.p14 : meta.p08;
      c.beginPath();
      c.arc(cx, cy, half + 13, 0, Math.PI * 2);
      c.fill();

      // Primary segmented collar ring
      c.strokeStyle = hasPulse ? meta.p85 : meta.p48;
      c.lineWidth = hasPulse ? 2.0 : 1.5;
      const segs = lowDetail ? 2 : 4;
      const arcSpan = lowDetail ? 1.1 : 0.85;
      for (let i = 0; i < segs; i++) {
        const a0 = rotA + (i * Math.PI * 2) / segs;
        c.beginPath();
        c.arc(cx, cy, half + 8.5, a0, a0 + arcSpan);
        c.stroke();
      }

      if (!lowDetail) {
        // Counter-rotating outer thin ring + 4 cardinal emitter nodes
        c.strokeStyle = hasPulse ? meta.s45 : meta.s34;
        c.lineWidth = 1.1;
        for (let i = 0; i < 3; i++) {
          const a0 = rotB + (i * Math.PI * 2) / 3;
          c.beginPath();
          c.arc(cx, cy, half + 13.5, a0, a0 + 0.75);
          c.stroke();
        }

        const rNode = half + 6;
        const nr = hasPulse ? 2.4 : 1.8;
        c.fillStyle = meta.secondary;
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          c.beginPath();
          c.arc(cx + Math.cos(a) * rNode, cy + Math.sin(a) * rNode, nr, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
  }

  function drawDockingSocket(c, x, y, ang, color, size) {
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    c.fillStyle = color;
    c.fillRect(-1.5, -size, 3, size * 2);
    c.restore();
  }

  function prepareConnectionPath(c, edge, key) {
    if (edge[key]) return edge[key];
    const path = typeof global.Path2D === 'function' ? new global.Path2D() : null;
    const target = path || c;
    const { x1, y1, x2, y2, mx, my, isElbow, cpx, cpy } = edge;
    if (!path) c.beginPath();

    if (key === 'ties' || key === 'tiesLod') {
      const step = key === 'tiesLod' ? 0.25 : 0.16;
      for (let s = 0.12; s <= 0.9; s += step) {
        const [sx, sy, ang] = pointAlongPath(x1, y1, x2, y2, mx, my, isElbow, s);
        const nx = -Math.sin(ang) * 3.5;
        const ny = Math.cos(ang) * 3.5;
        target.moveTo(sx - nx, sy - ny);
        target.lineTo(sx + nx, sy + ny);
      }
    } else {
      target.moveTo(x1, y1);
      if (key === 'curve') {
        target.quadraticCurveTo(cpx, cpy, x2, y2);
      } else {
        if (isElbow) target.lineTo(mx, my);
        target.lineTo(x2, y2);
      }
    }

    if (path) edge[key] = path;
    return path;
  }

  function strokeConnectionPath(c, path) {
    if (path) c.stroke(path);
    else c.stroke();
  }

  function drawConnections(c, tSec, minWX, minWY, maxWX, maxWY, lowDetail, pulseById) {
    for (let idx = 0; idx < cachedConnEdges.length; idx++) {
      const e = cachedConnEdges[idx];
      if (e.sMaxX < minWX || e.sMinX > maxWX || e.sMaxY < minWY || e.sMinY > maxWY) continue;

      const cUnlocked = !!e.rec.cache.unlocked;
      const pUnlocked = !!e.pRec.cache.unlocked;
      if (!pUnlocked && !cUnlocked) continue;

      const x1 = e.x1, y1 = e.y1, x2 = e.x2, y2 = e.y2;
      const mx = e.mx, my = e.my, isElbow = e.isElbow;

      if (!cUnlocked || !pUnlocked) {
        const cAfford = !!e.rec.cache.affordable;
        c.setLineDash([5, 5]);
        if (cAfford) c.lineDashOffset = -tSec * 16;
        c.strokeStyle = cAfford ? 'rgba(16, 185, 129, 0.72)' : 'rgba(148, 163, 184, 0.28)';
        c.lineWidth = cAfford ? 1.8 : 1.4;
        strokeConnectionPath(c, prepareConnectionPath(c, e, 'line'));
        c.setLineDash([]);
        c.lineDashOffset = 0;

        if (cAfford && !lowDetail) {
          const pt = pointAlongPath(x1, y1, x2, y2, mx, my, isElbow, 0.5);
          const pulseA = 0.55 + Math.sin(tSec * 5) * 0.35;
          c.fillStyle = `rgba(52, 211, 153, ${pulseA.toFixed(2)})`;
          c.beginPath();
          c.arc(pt[0], pt[1], 2.6, 0, Math.PI * 2);
          c.fill();
        }
        continue;
      }

      const def = e.def;
      const meta = e.meta;
      const style = e.style;
      const isKeyLink = e.isKeyLink;
      const hasPulse = !!(pulseById && (pulseById[e.pid] || pulseById[e.id]));
      const speed = e.rec.cache.hyper ? 1.15 : (isKeyLink ? 0.68 : 0.55);
      const phase = ((tSec * speed + (def.gx * 0.23 + def.gy * 0.37)) % 1 + 1) % 1;
      const carrierCount = (!lowDetail && (e.manhattan >= 2 || isKeyLink)) ? 2 : 1;
      const carrierScale = isKeyLink ? 1.16 : 1.08;

      // Key-block trunk aura ribbon underneath the themed conduit
      if (isKeyLink) {
        c.strokeStyle = hasPulse ? meta.p24 : meta.p13;
        c.lineWidth = hasPulse ? 12 : 10;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        strokeConnectionPath(c, prepareConnectionPath(c, e, 'line'));
        c.lineCap = 'butt';
        c.lineJoin = 'miter';
      }

      if (style === 'organic_trail') {
        const cpx = e.cpx, cpy = e.cpy;
        c.strokeStyle = meta.p14;
        c.lineWidth = 6.5;
        const path = prepareConnectionPath(c, e, 'curve');
        strokeConnectionPath(c, path);

        c.strokeStyle = meta.p55;
        c.lineWidth = 2.2;
        strokeConnectionPath(c, path);

        for (let k = 0; k < carrierCount; k++) {
          const ph = (phase + k * 0.5) % 1;
          const inv = 1 - ph;
          const bx = inv * inv * x1 + 2 * inv * ph * cpx + ph * ph * x2;
          const by = inv * inv * y1 + 2 * inv * ph * cpy + ph * ph * y2;
          const tx = 2 * inv * (cpx - x1) + 2 * ph * (x2 - cpx);
          const ty = 2 * inv * (cpy - y1) + 2 * ph * (y2 - cpy);
          if (isKeyLink && !lowDetail) {
            c.fillStyle = meta.s28;
            c.beginPath(); c.arc(bx, by, 6.5, 0, Math.PI * 2); c.fill();
          }
          drawCarrier(c, def.era, bx, by, Math.atan2(ty, tx), tSec, meta, lowDetail, carrierScale);
        }
      } else if (style === 'stone_canal') {
        c.strokeStyle = 'rgba(148, 163, 184, 0.36)';
        c.lineWidth = 9;
        const path = prepareConnectionPath(c, e, 'line');
        strokeConnectionPath(c, path);
        c.strokeStyle = '#081224';
        c.lineWidth = 5.5;
        strokeConnectionPath(c, path);
        c.strokeStyle = meta.p55;
        c.lineWidth = 2.2;
        c.setLineDash([6, 6]);
        c.lineDashOffset = -tSec * 24;
        strokeConnectionPath(c, path);
        c.setLineDash([]);
        c.lineDashOffset = 0;

        for (let k = 0; k < carrierCount; k++) {
          const ph = (phase + k * 0.5) % 1;
          const pt = pointAlongPath(x1, y1, x2, y2, mx, my, isElbow, ph);
          const px = pt[0], py = pt[1], ang = pt[2];
          if (isKeyLink && !lowDetail) {
            c.fillStyle = meta.s28;
            c.beginPath(); c.arc(px, py, 6.5, 0, Math.PI * 2); c.fill();
          }
          drawCarrier(c, def.era, px, py, ang, tSec, meta, lowDetail, carrierScale);
        }
      } else if (style === 'steam_rail') {
        c.strokeStyle = 'rgba(251, 146, 60, 0.6)';
        c.lineWidth = 8;
        const path = prepareConnectionPath(c, e, 'line');
        strokeConnectionPath(c, path);
        c.strokeStyle = '#0a0d18';
        c.lineWidth = 4.5;
        strokeConnectionPath(c, path);
        c.strokeStyle = 'rgba(253, 224, 71, 0.48)';
        c.lineWidth = 1.4;
        strokeConnectionPath(c, prepareConnectionPath(c, e, lowDetail ? 'tiesLod' : 'ties'));
        for (let k = 0; k < carrierCount; k++) {
          const ph = (phase + k * 0.5) % 1;
          const pt = pointAlongPath(x1, y1, x2, y2, mx, my, isElbow, ph);
          const px = pt[0], py = pt[1], ang = pt[2];
          if (isKeyLink && !lowDetail) {
            c.fillStyle = meta.s28;
            c.beginPath(); c.arc(px, py, 6.5, 0, Math.PI * 2); c.fill();
          }
          drawCarrier(c, def.era, px, py, ang, tSec, meta, lowDetail, carrierScale);
        }
      } else if (style === 'cyber_bus') {
        c.strokeStyle = meta.p20;
        c.lineWidth = 8;
        const path = prepareConnectionPath(c, e, 'line');
        strokeConnectionPath(c, path);
        c.strokeStyle = meta.primary;
        c.lineWidth = 2;
        strokeConnectionPath(c, path);
        c.strokeStyle = meta.secondary;
        c.lineWidth = 1.4;
        c.setLineDash([7, 11]);
        c.lineDashOffset = -tSec * 42;
        strokeConnectionPath(c, path);
        c.setLineDash([]);
        c.lineDashOffset = 0;

        for (let k = 0; k < carrierCount; k++) {
          const ph = (phase + k * 0.5) % 1;
          const pt = pointAlongPath(x1, y1, x2, y2, mx, my, isElbow, ph);
          const px = pt[0], py = pt[1], ang = pt[2];
          if (isKeyLink && !lowDetail) {
            c.fillStyle = meta.s30;
            c.beginPath(); c.arc(px, py, 6.5, 0, Math.PI * 2); c.fill();
          }
          drawCarrier(c, def.era, px, py, ang, tSec, meta, lowDetail, carrierScale);
        }
      } else if (style === 'stellar_warp') {
        c.strokeStyle = meta.p16;
        c.lineWidth = 8;
        const path = prepareConnectionPath(c, e, 'line');
        strokeConnectionPath(c, path);
        c.strokeStyle = meta.p55;
        c.lineWidth = 2.2;
        strokeConnectionPath(c, path);
        if (!lowDetail) {
          c.strokeStyle = meta.s45;
          c.lineWidth = 1.2;
          c.setLineDash([3, 9]);
          c.lineDashOffset = -tSec * 34;
          strokeConnectionPath(c, path);
          c.setLineDash([]);
          c.lineDashOffset = 0;
        }
        for (let k = 0; k < carrierCount; k++) {
          const ph = (phase + k * 0.5) % 1;
          const pt = pointAlongPath(x1, y1, x2, y2, mx, my, isElbow, ph);
          const px = pt[0], py = pt[1], ang = pt[2];
          if (isKeyLink && !lowDetail) {
            c.fillStyle = meta.s30;
            c.beginPath(); c.arc(px, py, 6.5, 0, Math.PI * 2); c.fill();
          }
          drawCarrier(c, def.era, px, py, ang, tSec, meta, lowDetail, carrierScale);
        }
      } else {
        // quantum_tether: dual-phase braided energy waves
        const segs = lowDetail ? 8 : 14;
        c.strokeStyle = meta.p55;
        c.lineWidth = 1.8;
        c.beginPath();
        for (let s = 0; s <= segs; s++) {
          const f = s / segs;
          const pt = pointAlongPath(x1, y1, x2, y2, mx, my, isElbow, f);
          const nx = -Math.sin(pt[2]);
          const ny = Math.cos(pt[2]);
          const wave = Math.sin(f * Math.PI * 3 + tSec * 5) * Math.sin(f * Math.PI) * 4.2;
          const wx = pt[0] + nx * wave;
          const wy = pt[1] + ny * wave;
          if (s === 0) c.moveTo(wx, wy); else c.lineTo(wx, wy);
        }
        c.stroke();

        if (!lowDetail) {
          c.strokeStyle = meta.s55;
          c.lineWidth = 1.2;
          c.beginPath();
          for (let s = 0; s <= segs; s++) {
            const f = s / segs;
            const pt = pointAlongPath(x1, y1, x2, y2, mx, my, isElbow, f);
            const nx = -Math.sin(pt[2]);
            const ny = Math.cos(pt[2]);
            const wave = -Math.sin(f * Math.PI * 3 + tSec * 5) * Math.sin(f * Math.PI) * 4.2;
            const wx = pt[0] + nx * wave;
            const wy = pt[1] + ny * wave;
            if (s === 0) c.moveTo(wx, wy); else c.lineTo(wx, wy);
          }
          c.stroke();
        }

        for (let k = 0; k < carrierCount; k++) {
          const ph = (phase + k * 0.5) % 1;
          const pt = pointAlongPath(x1, y1, x2, y2, mx, my, isElbow, ph);
          const px = pt[0], py = pt[1], ang = pt[2];
          if (isKeyLink && !lowDetail) {
            c.fillStyle = meta.s30;
            c.beginPath(); c.arc(px, py, 6.5, 0, Math.PI * 2); c.fill();
          }
          drawCarrier(c, def.era, px, py, ang, tSec, meta, lowDetail, carrierScale);
        }
      }

      // Docking port sockets anchored at tile borders & elbow relay node
      if (!lowDetail || isKeyLink) {
        const padColor = isKeyLink ? meta.secondary : meta.primary;
        const padSize = isKeyLink ? 5.5 : 4.0;
        drawDockingSocket(c, x1, y1, e.angStart, padColor, padSize);
        drawDockingSocket(c, x2, y2, e.angEnd, padColor, padSize);

        if (isElbow) {
          c.fillStyle = '#080d1a';
          c.strokeStyle = isKeyLink ? meta.secondary : meta.primary;
          c.lineWidth = 1.4;
          c.beginPath();
          c.arc(mx, my, isKeyLink ? 4.2 : 3.2, 0, Math.PI * 2);
          c.fill();
          c.stroke();
        }
      }

      // Key-link directional energy surge comet
      if (isKeyLink && !lowDetail) {
        const surgePh = (tSec * (hasPulse ? 1.5 : 0.95) + meta.seed) % 1;
        const pt = pointAlongPath(x1, y1, x2, y2, mx, my, isElbow, surgePh);
        c.save();
        c.translate(pt[0], pt[1]);
        c.rotate(pt[2]);
        c.fillStyle = hasPulse ? meta.s55 : meta.s32;
        c.beginPath();
        c.ellipse(0, 0, 7, 3, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(2.5, 0, 1.7, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    }
  }

  // ==================== FOREGROUND SYNERGY RESONANCE ARCS ====================
  function drawSynergyArcs(c, tSec, minWX, minWY, maxWX, maxWY, lowDetail, pulseById) {
    if (cachedSynergyEdges.length === 0) return;

    for (let idx = 0; idx < cachedSynergyEdges.length; idx++) {
      const e = cachedSynergyEdges[idx];
      if (!e.rec.cache.unlocked || !e.tRec.cache.unlocked) continue;
      if (e.sMaxX < minWX || e.sMinX > maxWX || e.sMaxY < minWY || e.sMinY > maxWY) continue;

      const sx = e.sx, sy = e.sy, ex = e.ex, ey = e.ey, midX = e.midX, midY = e.midY;
      const hasPulse = !!(pulseById && (pulseById[e.id] || pulseById[e.tId]));

      // 1) Soft golden harmonic outer glow
      c.strokeStyle = hasPulse ? 'rgba(253, 224, 71, 0.29)' : 'rgba(253, 224, 71, 0.16)';
      c.lineWidth = hasPulse ? 8.5 : 6.5;
      c.beginPath();
      c.moveTo(sx, sy);
      c.quadraticCurveTo(midX, midY, ex, ey);
      c.stroke();

      // 2) Crisp animated dashed resonance beam
      c.setLineDash([6, 6]);
      c.lineDashOffset = -tSec * 28;
      c.strokeStyle = hasPulse ? 'rgba(253, 224, 71, 1)' : 'rgba(253, 224, 71, 0.78)';
      c.lineWidth = hasPulse ? 2.2 : 1.8;
      c.beginPath();
      c.moveTo(sx, sy);
      c.quadraticCurveTo(midX, midY, ex, ey);
      c.stroke();
      c.setLineDash([]);
      c.lineDashOffset = 0;

      // 3) Secondary harmonic shimmer curve (cyan/white)
      if (!lowDetail) {
        c.strokeStyle = hasPulse ? 'rgba(165, 243, 252, 0.46)' : 'rgba(165, 243, 252, 0.35)';
        c.lineWidth = 1.0;
        c.beginPath();
        c.moveTo(sx, sy);
        c.quadraticCurveTo(e.subMidX, e.subMidY, ex, ey);
        c.stroke();
      }

      // 4) Diamond perimeter terminal anchors
      c.fillStyle = '#fef08a';
      c.beginPath();
      c.moveTo(sx, sy - 3.6); c.lineTo(sx + 3.6, sy); c.lineTo(sx, sy + 3.6); c.lineTo(sx - 3.6, sy); c.closePath();
      c.moveTo(ex, ey - 3.6); c.lineTo(ex + 3.6, ey); c.lineTo(ex, ey + 3.6); c.lineTo(ex - 3.6, ey); c.closePath();
      c.fill();

      // 5) Twin counter-flowing resonance orbs
      const orbCount = lowDetail ? 1 : 2;
      const orbGlow = hasPulse ? 'rgba(253, 224, 71, 0.42)' : 'rgba(253, 224, 71, 0.28)';
      const orbR1 = hasPulse ? 6.5 : 5.2;
      const orbR2 = hasPulse ? 3.2 : 2.6;
      const orbSpeed = hasPulse ? 0.95 : 0.68;
      for (let k = 0; k < orbCount; k++) {
        const rawPh = (tSec * orbSpeed + k * 0.5) % 1;
        const ph = k === 0 ? rawPh : 1 - rawPh;
        const inv = 1 - ph;
        const ox = inv * inv * sx + 2 * inv * ph * midX + ph * ph * ex;
        const oy = inv * inv * sy + 2 * inv * ph * midY + ph * ph * ey;

        c.fillStyle = orbGlow;
        c.beginPath();
        c.arc(ox, oy, orbR1, 0, Math.PI * 2);
        c.fill();

        c.fillStyle = k === 0 ? '#fde047' : '#a5f3fc';
        c.beginPath();
        c.arc(ox, oy, orbR2, 0, Math.PI * 2);
        c.fill();

        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(ox, oy, 1.3, 0, Math.PI * 2);
        c.fill();
      }
    }
  }

  function drawTileProgressBar(c, id, rec, st, x, y, tSec, meta) {
    if (!rec.cache.unlocked) return;
    const barY = y + 74;
    if (rec.cache.hyper) {
      const prevAlpha = c.globalAlpha;
      c.globalAlpha = prevAlpha * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(tSec * 7)));
      c.fillStyle = meta.primary;
      c.fillRect(x + 4, barY, 72, 3);
      c.globalAlpha = prevAlpha;
      return;
    }

    let progress = 0;
    if (rec.isCiv) {
      progress = st && st.civBlocks && st.civBlocks[id] ? st.civBlocks[id].progress : 0;
    } else if (st && st.blocks && st.blocks[id]) {
      const def = HB.Engine?.getBlockDef?.(id) || HB.BLOCKS?.[id];
      progress = def && def.cycle === 0 ? 1 : st.blocks[id].progress;
    }
    const clamped = progress <= 0 ? 0 : (progress >= 1 ? 1 : progress);
    if (clamped > 0.005) {
      c.fillStyle = meta.primary;
      c.fillRect(x + 4, barY, 72 * clamped, 3);
    }
  }

  function drawTileIcon(c, id, rec, st, x, y, cx, cy, localT, tier, meta, isLod, lowDetail) {
    if (!rec.cache.unlocked) {
      drawBlueprintCube(c, cx, cy, localT, !!rec.cache.affordable);
      return;
    }

    if (isLod) {
      c.save();
      try {
        c.translate(cx, cy);
        c.scale(1.22, 1.22);
        c.translate(-cx, -cy);
        if (meta.archetype === 'civ_core') {
          const techLv = st && st.civBlocks && st.civBlocks[id] ? st.civBlocks[id].techLevel : 0;
          drawCivCore(c, cx, cy, localT, tier, meta, techLv, lowDetail);
        } else {
          const drawer = ARCHETYPE_DRAWERS[meta.archetype] || drawClicker;
          drawer(c, cx, cy, localT, tier, meta, lowDetail);
        }
      } finally {
        c.restore();
      }
    } else {
      if (meta.archetype === 'civ_core') {
        const techLv = st && st.civBlocks && st.civBlocks[id] ? st.civBlocks[id].techLevel : 0;
        drawCivCore(c, cx, cy, localT, tier, meta, techLv, lowDetail);
      } else {
        const drawer = ARCHETYPE_DRAWERS[meta.archetype] || drawClicker;
        drawer(c, cx, cy, localT, tier, meta, lowDetail);
      }
      drawTierPips(c, x, y, tier, meta);
    }
    drawRoleMarker(c, x, y, meta, isLod);
  }

  function drawChainEdgeWithBadge(c, srcPos, dstPos, tileSize, color, label, dashed, offset) {
    const half = (tileSize || 80) * 0.5;
    const sx = srcPos.cx;
    const sy = srcPos.cy;
    const ex = dstPos.cx;
    const ey = dstPos.cy;
    const dx = ex - sx;
    const dy = ey - sy;
    const maxAbs = Math.max(Math.abs(dx), Math.abs(dy));
    if (maxAbs < 1) return;
    const borderScale = (half + 3) / maxAbs;
    if (borderScale >= 0.5) return;
    const length = Math.hypot(dx, dy);
    const ux = dx / length;
    const uy = dy / length;
    const x1 = sx + dx * borderScale - uy * offset;
    const y1 = sy + dy * borderScale + ux * offset;
    const x2 = ex - dx * borderScale - uy * offset;
    const y2 = ey - dy * borderScale + ux * offset;

    c.save();
    c.strokeStyle = color;
    c.lineWidth = 1.6;
    if (dashed) c.setLineDash([4, 3]);
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    if (dashed) c.setLineDash([]);

    // Arrowhead
    c.beginPath();
    c.moveTo(x2 - ux * 7 + uy * 4, y2 - uy * 7 - ux * 4);
    c.lineTo(x2, y2);
    c.lineTo(x2 - ux * 7 - uy * 4, y2 - uy * 7 + ux * 4);
    c.stroke();

    if (label) {
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      c.font = '600 10px "Segoe UI", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const boxW = Math.ceil(c.measureText(label).width) + 8;
      c.fillStyle = '#121417';
      c.fillRect(mx - boxW * 0.5, my - 8, boxW, 16);
      c.strokeStyle = '#3F4552';
      c.lineWidth = 1;
      c.strokeRect(mx - boxW * 0.5, my - 8, boxW, 16);
      c.fillStyle = color;
      c.fillText(label, mx, my);
    }
    c.restore();
  }

  function drawSelectedChainOverlay(c, tileDomMap, getNodePos, st, tileSize) {
    const selectedId = st && st.selectedId;
    if (!selectedId || !tileDomMap.has(selectedId)) return;
    const getDef = HB.Engine?.getBlockDef;
    if (!getDef) return;

    for (const [id] of tileDomMap.entries()) {
      const def = getDef(id);
      if (!def || !def.parents) continue;
      const dstPos = getNodePos(id);
      if (!dstPos) continue;
      for (let i = 0; i < def.parents.length; i++) {
        const pid = def.parents[i];
        if (id !== selectedId && pid !== selectedId) continue;
        if (!tileDomMap.has(pid)) continue;
        const srcPos = getNodePos(pid);
        if (!srcPos) continue;
        const pct = typeof HB.Engine.getChainEdgePercent === 'function'
          ? HB.Engine.getChainEdgePercent(pid, id)
          : 0;
        const label = '+' + Number(pct.toFixed(2)) + '%';
        const color = id === selectedId ? '#5B8FD9' : '#4EA87E';
        drawChainEdgeWithBadge(c, srcPos, dstPos, tileSize, color, label, false, 0);
      }
      if (def.trait && def.trait.type === 'synergy') {
        const targetId = def.trait.target;
        if ((id === selectedId || targetId === selectedId) && tileDomMap.has(targetId)) {
          const srcPos = getNodePos(targetId);
          if (!srcPos) continue;
          const count = typeof HB.Engine.getEffectiveBlockStats === 'function'
            ? HB.Engine.getEffectiveBlockStats(targetId).effCount
            : 0;
          const label = '+' + Number((def.trait.perCount * count * 100).toFixed(2)) + '%';
          const sharedEdge = def.parents.includes(targetId);
          drawChainEdgeWithBadge(c, srcPos, dstPos, tileSize, '#D99B38', label, true, sharedEdge ? 14 : 0);
        }
      }
    }
  }

  // ==================== MAIN RENDER PASS ====================
  function render(now, tileDomMap, getNodePos, cam, st, tileSize, lens = 'standard') {
    if (!canvasEl || !ctx || !cam || !tileDomMap) return;
    if (viewW <= 0 || viewH <= 0) return;

    ensureGraphCache(tileDomMap, getNodePos, tileSize);

    const scale = cam.scale || 1;
    const isLod = scale < 0.8;
    const tSec = now * 0.001;
    const lowDetail = tileDomMap.size > 48;

    const margin = tileSize || 80;
    const connMargin = margin * 2;
    const minWorldX = -cam.x / scale - margin;
    const minWorldY = -cam.y / scale - margin;
    const maxWorldX = (viewW - cam.x) / scale + margin;
    const maxWorldY = (viewH - cam.y) / scale + margin;

    const minConnX = -cam.x / scale - connMargin;
    const minConnY = -cam.y / scale - connMargin;
    const maxConnX = (viewW - cam.x) / scale + connMargin;
    const maxConnY = (viewH - cam.y) / scale + connMargin;

    const pulseNow = performance.now();
    let pulseById = null;
    if (activePulses.length > 0) {
      pulseById = Object.create(null);
      for (let i = activePulses.length - 1; i >= 0; i--) {
        const p = activePulses[i];
        const age = pulseNow - p.startMs;
        if (age >= p.duration) {
          activePulses.splice(i, 1);
          continue;
        }
        if (!pulseById[p.id]) pulseById[p.id] = [];
        pulseById[p.id].push(p);
      }
    }

    // Pass 1: Background canvas (Zone Ambience + Key-Block Energy Fields + 6 Themed Connections)
    if (bgCtx) {
      bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bgCtx.clearRect(0, 0, viewW, viewH);
      bgCtx.save();
      bgCtx.translate(cam.x, cam.y);
      bgCtx.scale(scale, scale);

      drawZoneAmbience(bgCtx, tSec, minWorldX, minWorldY, maxWorldX, maxWorldY, lowDetail);
      drawKeyBlockFields(bgCtx, tSec, minConnX, minConnY, maxConnX, maxConnY, tileSize, lowDetail, pulseById, st);
      drawConnections(bgCtx, tSec, minConnX, minConnY, maxConnX, maxConnY, lowDetail, pulseById);

      bgCtx.restore();
    }

    // Pass 2: Foreground tile showcase canvas (18 bold icons + progress bars + role markers + tier pips + pulse rings + synergy arcs)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);
    ctx.save();
    try {
      ctx.translate(cam.x, cam.y);
      ctx.scale(scale, scale);

      const dimAlpha = lens === 'standard' ? 0.56 : 0.32;
      for (const [id, rec] of tileDomMap.entries()) {
        const pos = getNodePos(id);
        if (!pos) continue;

        if (pos.left > maxWorldX || pos.left + margin < minWorldX ||
            pos.top > maxWorldY || pos.top + margin < minWorldY) {
          continue;
        }

        const tier = rec.cache.tier || 1;
        const x = pos.left;
        const y = pos.top;
        const cx = x + 40;
        const cy = isLod ? y + 30 : y + 25.5;
        const meta = getVisualMeta(id);
        const speedMult = rec.cache.hyper ? 1.85 : 1.0;
        const localT = tSec * speedMult + meta.seed * 17.3;
        const pulses = pulseById && pulseById[id];
        ctx.globalAlpha = rec.cache.dim ? dimAlpha : 1;

        // Only clip showcase window when expanding pulse rings exist
        if (pulses) {
          const wx = x + 6;
          const wy = y + 6;
          const ww = 68;
          const wh = isLod ? 50 : 42;
          ctx.save();
          try {
            ctx.beginPath();
            ctx.rect(wx, wy, ww, wh);
            ctx.clip();

            drawTileIcon(ctx, id, rec, st, x, y, cx, cy, localT, tier, meta, isLod, lowDetail);

            for (let i = 0; i < pulses.length; i++) {
              const p = pulses[i];
              const prog = Math.max(0, Math.min(1, (pulseNow - p.startMs) / p.duration));
              const rr = Math.max(0.5, 6 + prog * 26);
              const alpha = (1 - prog) * 0.85;
              ctx.strokeStyle = rgbaStr(p.rgb, alpha);
              ctx.lineWidth = Math.max(0.2, 2.2 * (1 - prog * 0.5));
              ctx.beginPath();
              ctx.arc(cx, cy, rr, 0, Math.PI * 2);
              ctx.stroke();
            }
          } finally {
            ctx.restore();
          }
        } else {
          drawTileIcon(ctx, id, rec, st, x, y, cx, cy, localT, tier, meta, isLod, lowDetail);
        }

        // Draw progress bar fill outside showcase clip so it aligns cleanly with .tile-bar
        drawTileProgressBar(ctx, id, rec, st, x, y, tSec, meta);
      }
      ctx.globalAlpha = 1;

      drawSynergyArcs(ctx, tSec, minConnX, minConnY, maxConnX, maxConnY, lowDetail, pulseById);
      if (lens === 'standard') {
        drawSelectedChainOverlay(ctx, tileDomMap, getNodePos, st, tileSize);
      }
    } finally {
      ctx.restore();
    }
  }

  HB.TileVFX = {
    init,
    resize,
    setZones,
    invalidateGraph,
    render,
    triggerPulse,
    getVisualMeta,
    ARCHETYPE_GROUPS
  };
})(typeof window !== 'undefined' ? window : globalThis);
