(function (global) {
  'use strict';
  const HB = (global.HB = global.HB || {});
  const TAU = Math.PI * 2;
  const GOLD = '#D99B38', BLUE = '#5B8FD9', GREEN = '#4EA87E', CLAY = '#D97348';
  const SLOT = '#121417', BEVEL = '#3F4552';
  const ERA_PALETTES = [
    null,
    ['#5EB88D', '#B6E6CE'], [BLUE, '#BFD6F6'], [CLAY, '#F2C09E'],
    [GREEN, '#A8E0C6'], ['#4CA69E', '#A8DFD9'], [GOLD, '#F2D091'],
    ['#8A7FD9', '#C8C2F2'], ['#C96D9A', '#EEBDD4'], ['#6A9AD9', '#C0D7F5'],
    ['#E0AD4A', '#F7DFAC']
  ];
  const CIV_ERAS = { civ_l1: 4, civ_l2: 8, civ_l3: 10 };
  const SLOT_DRAWERS = [null, null, 'civ_l1', 'civ_l2', 'civ_l3'];
  const SLOT_EXITS = [null, null, 'b043', 'b067', 'b089'];
  const SLOT_COUNT = 10;
  const SLOT_IDS = Array.from({ length: SLOT_COUNT }, (_, i) => 'slot_' + i);
  const SLOT_INDEX = Object.create(null);
  for (let i = 0; i < SLOT_COUNT; i++) SLOT_INDEX[SLOT_IDS[i]] = i;
  const SLOT_GRID_X = 128, SLOT_GRID_Y = 132;
  const SLOT_ORIGIN_X = 280, SLOT_ORIGIN_Y = 620;
  const DRAWERS = Object.create(null);
  const crystalFrames = Object.create(null);
  const visualMeta = Object.create(null);
  const primaryAlpha = [8, 13, 14, 16, 20, 24, 26, 40, 42, 45, 48, 55, 65, 75, 85, 88];
  const secondaryAlpha = [22, 28, 30, 32, 34, 42, 44, 45, 52, 55, 62, 68, 80];
  const SOLID = [];
  const BLUEPRINT_DASH = [2, 3];
  const TRACK_DASH = [5, 5];
  const SYNERGY_DASH = [4, 3];

  function registerDrawers(drawerMap) {
    for (const id of Object.keys(drawerMap)) {
      if (typeof drawerMap[id] === 'function') {
        DRAWERS[id] = drawerMap[id];
        delete crystalFrames[id];
      }
    }
  }

  function hasDrawer(id) {
    return Object.hasOwn(DRAWERS, id);
  }

  function getRegisteredIds() {
    return Object.keys(DRAWERS);
  }

  function getDef(id) {
    return HB.Engine?.getBlockDef?.(id) || HB.BLOCKS?.[id] || HB.CIV_BLOCKS?.[id];
  }

  function getRole(id, type) {
    if (Object.hasOwn(CIV_ERAS, id) || type === 'clicker') return 'core';
    if (type === 'hub' || type === 'capstone' || type === 'final_capstone') return 'hub';
    if (type === 'global_mult' || type === 'global_speed') return 'aura';
    if (type === 'crit' || type === 'surge') return 'burst';
    return 'prod';
  }

  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function getVisualMeta(id, def = getDef(id)) {
    const era = def?.era || (Object.hasOwn(CIV_ERAS, id) ? CIV_ERAS[id] : 0);
    const role = getRole(id, def?.trait?.type);
    const cached = visualMeta[id];
    if (cached?.era === era && cached.role === role) return cached;
    let hash = 2166136261;
    for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
    const seed = ((hash >>> 0) % 10000) / 10000;
    const [primary, secondary] = ERA_PALETTES[era] || ERA_PALETTES[2];
    const pRgb = rgb(primary), sRgb = rgb(secondary);
    const meta = { id, era, role, seed, phase: seed * TAU, primary, secondary, pRgb, sRgb };
    const p = pRgb.join(','), s = sRgb.join(',');
    for (const a of primaryAlpha) meta['p' + String(a).padStart(2, '0')] = 'rgba(' + p + ',' + a / 100 + ')';
    for (const a of secondaryAlpha) meta['s' + a] = 'rgba(' + s + ',' + a / 100 + ')';
    return (visualMeta[id] = meta);
  }

  let fgCanvas = null;
  let bgCanvas = null;
  let ctx = null;
  let bgCtx = null;
  let grid16 = null;
  let grid64 = null;
  let viewW = 0;
  let viewH = 0;
  let dpr = 1;
  let resizeObserver = null;
  let resizeFallback = null;
  let dprQuery = null;

  function bakeGrid(c, size, arm, color) {
    const sheet = (c.canvas?.ownerDocument || global.document)?.createElement('canvas');
    if (!sheet) return null;
    sheet.width = sheet.height = size;
    const pen = sheet.getContext('2d');
    if (!pen) return null;
    const center = size / 2;
    pen.fillStyle = color;
    pen.fillRect(center - arm, center, arm * 2 + 1, 1);
    pen.fillRect(center, center - arm, 1, arm * 2 + 1);
    return c.createPattern(sheet, 'repeat');
  }

  function resize() {
    const parent = fgCanvas?.parentElement;
    if (!parent) return;
    const w = parent.clientWidth, h = parent.clientHeight;
    const nextDpr = Math.min(global.devicePixelRatio || 1, 2);
    if (w <= 0 || h <= 0 || (w === viewW && h === viewH && nextDpr === dpr)) return;
    viewW = w;
    viewH = h;
    dpr = nextDpr;
    resizeCanvas(fgCanvas);
    if (bgCanvas) resizeCanvas(bgCanvas);
  }

  function resizeCanvas(canvas) {
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    canvas.style.width = viewW + 'px';
    canvas.style.height = viewH + 'px';
  }

  function watchDpr() {
    dprQuery?.removeEventListener?.('change', onDprChange);
    dprQuery = global.matchMedia?.('(resolution: ' + (global.devicePixelRatio || 1) + 'dppx)');
    dprQuery?.addEventListener?.('change', onDprChange);
  }

  function onDprChange() {
    watchDpr();
    resize();
  }

  function init(canvas, background) {
    resizeObserver?.disconnect();
    resizeFallback?.disconnect();
    resizeObserver = resizeFallback = null;
    global.removeEventListener?.('resize', resize);
    dprQuery?.removeEventListener?.('change', onDprChange);
    dprQuery = null;
    fgCanvas = canvas;
    bgCanvas = background;
    ctx = fgCanvas?.getContext('2d', { alpha: true });
    bgCtx = bgCanvas?.getContext('2d', { alpha: true });
    grid16 = bgCtx ? bakeGrid(bgCtx, 16, 1, 'rgba(145,159,179,0.14)') : null;
    grid64 = bgCtx ? bakeGrid(bgCtx, 64, 3, 'rgba(145,159,179,0.26)') : null;
    viewW = viewH = 0;
    lastFrameNow = 0;
    resetScene();
    if (!fgCanvas) return;
    resize();
    watchDpr();
    global.addEventListener?.('resize', resize);
    if (!fgCanvas.parentElement) return;
    if (typeof global.ResizeObserver === 'function') {
      resizeObserver = new global.ResizeObserver(resize);
      resizeObserver.observe(fgCanvas.parentElement);
    } else if (typeof global.MutationObserver === 'function') {
      resizeFallback = new global.MutationObserver(resize);
      resizeFallback.observe(fgCanvas.parentElement, { attributes: true });
    }
  }

  let animTime = 0;
  let lastFrameNow = 0;
  let pulseOrder = 0;
  const PULSE_COLORS = Object.assign(Object.create(null), {
    click: GOLD, auto: BLUE, crit: CLAY, surge: CLAY, stack: GOLD
  });
  const MAX_PULSES = 28;
  const activePulses = [];
  for (let i = 0; i < MAX_PULSES; i++) {
    activePulses.push({ id: null, kind: '', startMs: 0, duration: 0, order: 0, progress: 0, next: null });
  }

  let renderedWorldId = null;
  let renderedLayer = null;

  function triggerPulse(id, kind, worldId = renderedWorldId) {
    if (!id || !ctx || worldId !== renderedWorldId) return;
    const nowMs = animTime * 1000;
    let available = null;
    let oldest = activePulses[0];
    for (const p of activePulses) {
      if (p.id === null || nowMs - p.startMs >= p.duration) {
        available ||= p;
      } else if (p.id === id && p.kind === kind && nowMs - p.startMs < 65) {
        return;
      }
      if (p.order < oldest.order) oldest = p;
    }
    const p = available || oldest;
    p.id = id;
    p.kind = kind;
    p.startMs = nowMs;
    p.duration = kind === 'stack' || kind === 'crit' ? 500 : 360;
    p.order = ++pulseOrder;
  }

  const zones = [];
  const zonesByEra = Object.create(null);
  let benchZone = null;
  let graphDirty = true;
  let graphMap = null;
  let graphGetPos = null;
  let graphSize = 0;
  let graphTileSize = 0;
  let graphSceneRev = null;
  let graphRevision = 0;
  let graphCache = null;
  let nodesById = Object.create(null);
  const nodes = [];
  const keyNodes = [];
  const visibleNodes = [];
  const slotNodes = [];
  const slotsByIndex = new Array(SLOT_COUNT);
  const connections = [];
  const synergies = [];
  const view = { left: 0, top: 0, right: 0, bottom: 0 };

  function invalidateGraph() {
    graphDirty = true;
    graphCache = null;
  }

  function resetScene(worldId = null, layer = null) {
    renderedWorldId = worldId;
    renderedLayer = layer;
    for (const pulse of activePulses) {
      pulse.id = null;
      pulse.next = null;
    }
    pulseOrder = 0;
    graphMap = graphGetPos = null;
    graphSceneRev = null;
    nodesById = Object.create(null);
    nodes.length = keyNodes.length = visibleNodes.length = slotNodes.length = 0;
    slotsByIndex.fill(null);
    connections.length = synergies.length = 0;
    invalidateGraph();
  }

  function setZones(list) {
    zones.length = 0;
    for (const era of Object.keys(zonesByEra)) delete zonesByEra[era];
    benchZone = null;
    if (Array.isArray(list)) {
      for (const z of list) {
        if (z.maxX <= z.minX || z.maxY <= z.minY) continue;
        const code = z.isBench ? '00' : String(z.eraId).padStart(2, '0');
        const coordinates = Math.round(z.minX) + ' / ' + Math.round(z.minY);
        const zone = {
          left: z.minX, top: z.minY, right: z.maxX, bottom: z.maxY,
          color: ERA_PALETTES[z.eraId]?.[0] || GOLD,
          label: code + ' · ' + coordinates, focused: false
        };
        zones.push(zone);
        if (z.isBench) benchZone = zone;
        else zonesByEra[z.eraId] = zone;
      }
    }
    invalidateGraph();
  }

  function addPoint(route, x, y) {
    const last = route.points[route.points.length - 1];
    if (last && x === last.x && y === last.y) return;
    if (last) {
      const length = Math.hypot(x - last.x, y - last.y);
      last.ux = (x - last.x) / length;
      last.uy = (y - last.y) / length;
      route.length += length;
    }
    route.points.push({ x, y, distance: route.length, ux: 0, uy: 0, nx: 0, ny: 0 });
  }

  function buildRoute(from, to, half) {
    const dx = to.cx - from.cx, dy = to.cy - from.cy;
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    if (Math.max(Math.abs(dx), Math.abs(dy)) <= 2 * half) return null;
    // If the straight lead ends inside the card, the trace exits on its diagonal.
    const corner = Math.max(0, half - Math.abs(Math.abs(dx) - Math.abs(dy)) / 2);
    const padX = Math.sign(dx) * (horizontal ? half : corner);
    const padY = Math.sign(dy) * (horizontal ? corner : half);
    const x1 = from.cx + padX, y1 = from.cy + padY;
    const x2 = to.cx - padX, y2 = to.cy - padY;
    const ax = Math.abs(x2 - x1), ay = Math.abs(y2 - y1);
    const diagonal = Math.min(ax, ay);
    const leadX = (ax - diagonal) * Math.sign(dx) / 2;
    const leadY = (ay - diagonal) * Math.sign(dy) / 2;
    const route = { points: [], length: 0 };
    addPoint(route, x1, y1);
    addPoint(route, x1 + leadX, y1 + leadY);
    addPoint(route, x2 - leadX, y2 - leadY);
    addPoint(route, x2, y2);

    const points = route.points;
    for (let i = 0; i < points.length; i++) {
      const incoming = points[Math.max(0, i - 1)];
      const outgoing = points[Math.min(i, points.length - 2)];
      const miter = 1 + incoming.ux * outgoing.ux + incoming.uy * outgoing.uy;
      points[i].nx = -(incoming.uy + outgoing.uy) / miter;
      points[i].ny = (incoming.ux + outgoing.ux) / miter;
    }
    return route;
  }

  // Intersect a parallel offset with the tile's square border.
  function portDistance(ux, uy, ox, oy, half) {
    const x = ux ? (half - Math.sign(ux) * ox) / Math.abs(ux) : Infinity;
    const y = uy ? (half - Math.sign(uy) * oy) / Math.abs(uy) : Infinity;
    return Math.min(x, y);
  }

  function buildChord(from, to, half, offset) {
    const dx = to.cx - from.cx, dy = to.cy - from.cy;
    const length = Math.hypot(dx, dy);
    if (!length) return null;
    const ux = dx / length, uy = dy / length;
    const ox = -uy * offset, oy = ux * offset;
    const start = portDistance(ux, uy, ox, oy, half);
    const end = length - portDistance(-ux, -uy, ox, oy, half);
    if (end <= start) return null;
    return {
      x1: from.cx + ox + ux * start, y1: from.cy + oy + uy * start,
      x2: from.cx + ox + ux * end, y2: from.cy + oy + uy * end,
      ux, uy, length: end - start
    };
  }

  function refreshNode(id, rec, pos, slotIdx = -1, drawerId = id) {
    const node = nodesById[id] || (nodesById[id] = {
      id, inputs: Object.create(null), synergy: null, hyperTime: 0,
      info: { unlocked: false, selected: false, hyper: false, progress: 0, techLevel: 0, dim: false, lens: 'standard' }
    });
    node.rec = rec;
    node.pos = pos;
    node.slotIdx = slotIdx;
    node.drawerId = drawerId;
    node.def = getDef(drawerId);
    node.meta = getVisualMeta(drawerId, node.def);
    node.key = slotIdx < 0 && (node.meta.role === 'core' || node.meta.role === 'hub');
    node.generation = graphRevision;
    node.zone = benchZone || zonesByEra[node.meta.era];
    if (rec?.isCiv && !benchZone) {
      node.zone = zones.find(z => pos.cx >= z.left && pos.cx <= z.right && pos.cy >= z.top && pos.cy <= z.bottom);
    }
    return node;
  }

  function samePorts(edge, from, to, half) {
    return edge && edge.fromX === from.pos.cx && edge.fromY === from.pos.cy &&
      edge.toX === to.pos.cx && edge.toY === to.pos.cy && edge.half === half;
  }

  function optionalNodePos(getNodePos, id) {
    // Older position callbacks assume every requested id has a block definition.
    try {
      const pos = getNodePos(id);
      return Number.isFinite(pos?.cx) && Number.isFinite(pos.cy) ? pos : null;
    } catch {
      return null;
    }
  }

  function addSlotNodes(tileDomMap, getNodePos, tileSize, layer) {
    const drawerId = SLOT_DRAWERS[layer];
    const exitId = SLOT_EXITS[layer];
    const exit = optionalNodePos(getNodePos, exitId);
    const origin = optionalNodePos(getNodePos, drawerId);
    const positions = new Array(SLOT_COUNT);
    let anchor = null, anchorCoord = null;
    let stepX = 0, stepY = 0;
    for (let i = 0; i < SLOT_COUNT; i++) {
      const coord = HB.SLOT_COORDS[i];
      if (!coord) continue;
      const pos = positions[i] = optionalNodePos(getNodePos, SLOT_IDS[i]);
      if (!pos) continue;
      if (!anchor) {
        anchor = pos;
        anchorCoord = coord;
        continue;
      }
      if (stepX <= 0 && coord.gx !== anchorCoord.gx) stepX = (pos.cx - anchor.cx) / (coord.gx - anchorCoord.gx);
      if (stepY <= 0 && coord.gy !== anchorCoord.gy) stepY = (pos.cy - anchor.cy) / (coord.gy - anchorCoord.gy);
    }
    if (stepX <= 0) stepX = origin && exit && exit.cx > origin.cx ? exit.cx - origin.cx : SLOT_GRID_X;
    if (stepY <= 0) stepY = SLOT_GRID_Y;
    const originX = origin?.cx ?? (exit ? exit.cx - stepX : anchor ? anchor.cx - anchorCoord.gx * stepX : SLOT_ORIGIN_X);
    const originY = origin?.cy ?? exit?.cy ?? (anchor ? anchor.cy - anchorCoord.gy * stepY : SLOT_ORIGIN_Y);
    const half = tileSize / 2;
    for (let i = 0; i < SLOT_COUNT; i++) {
      const coord = HB.SLOT_COORDS[i];
      if (!coord) continue;
      const id = SLOT_IDS[i];
      const rec = tileDomMap.get(id);
      let pos = positions[i];
      if (!pos) {
        const cx = originX + coord.gx * stepX, cy = originY + coord.gy * stepY;
        pos = { cx, cy, left: cx - half, top: cy - half };
      }
      const node = refreshNode(id, rec, pos, i, drawerId);
      nodes.push(node);
      slotNodes.push(node);
    }
    if (slotNodes.length) {
      graphCache = bakeSlotGraph(originX, originY, exit?.left ?? originX + stepX - half,
        exit?.cy ?? originY, tileSize);
    }
  }

  function ensureGraph(tileDomMap, getNodePos, tileSize, scene) {
    const sceneRev = scene?.sceneRev ?? null;
    if (!graphDirty && graphMap === tileDomMap && graphGetPos === getNodePos &&
        graphTileSize === tileSize && graphSize === tileDomMap.size && graphSceneRev === sceneRev) return;
    graphDirty = false;
    graphMap = tileDomMap;
    graphGetPos = getNodePos;
    graphTileSize = tileSize;
    graphSize = tileDomMap.size;
    graphSceneRev = sceneRev;
    graphRevision++;
    graphCache = null;
    nodes.length = keyNodes.length = slotNodes.length = connections.length = synergies.length = 0;
    const half = tileSize / 2;
    const slotDrawer = !benchZone && Array.isArray(scene?.slotDefs) && HB.SLOT_COORDS && SLOT_DRAWERS[scene.layer];

    for (const [id, rec] of tileDomMap) {
      if (slotDrawer && (id === slotDrawer || SLOT_INDEX[id] !== undefined)) continue;
      const pos = getNodePos(id);
      if (!pos) continue;
      const node = refreshNode(id, rec, pos);
      nodes.push(node);
      if (node.key) keyNodes.push(node);
    }

    for (const to of nodes) {
      const parents = to.def?.parents;
      if (parents) {
        for (const id of parents) {
          const from = nodesById[id];
          if (from?.generation !== graphRevision) continue;
          let edge = to.inputs[id];
          if (!samePorts(edge, from, to, half)) {
            edge = to.inputs[id] = { from, to, half,
              fromX: from.pos.cx, fromY: from.pos.cy, toX: to.pos.cx, toY: to.pos.cy,
              route: buildRoute(from.pos, to.pos, half), boost: 0 };
          }
          if (edge.route) {
            // The benchmark rearranges neighboring cells and omits its synthetic long traces.
            edge.onBoard = !benchZone || Math.abs(from.def?.gx - to.def.gx) + Math.abs(from.def?.gy - to.def.gy) <= 2;
            connections.push(edge);
          }
        }
      }

      const trait = to.def?.trait;
      if (trait?.type !== 'synergy') continue;
      const from = nodesById[trait.target];
      if (from?.generation !== graphRevision) continue;
      const shared = !!(parents?.includes(from.id) || from.def?.parents?.includes(to.id));
      let edge = to.synergy;
      if (!samePorts(edge, from, to, half) || edge.from !== from || edge.shared !== shared) {
        const arc = buildChord(from.pos, to.pos, half + 2, 0);
        if (arc) {
          const bow = Math.min(38, Math.max(12, arc.length * 0.26));
          arc.mx = (arc.x1 + arc.x2) / 2 - arc.uy * bow;
          arc.my = (arc.y1 + arc.y2) / 2 + arc.ux * bow;
        }
        edge = to.synergy = { from, to, half, shared, arc,
          fromX: from.pos.cx, fromY: from.pos.cy, toX: to.pos.cx, toY: to.pos.cy,
          overlay: shared ? buildChord(from.pos, to.pos, half + 2, 14) : arc };
      }
      edge.perCount = trait.perCount;
      if (edge.arc || edge.overlay) synergies.push(edge);
    }
    if (slotDrawer) addSlotNodes(tileDomMap, getNodePos, tileSize, scene.layer);
  }

  function inView(left, top, right, bottom, pad = 0) {
    return right + pad >= view.left && left - pad <= view.right &&
      bottom + pad >= view.top && top - pad <= view.bottom;
  }

  function segmentInView(x1, y1, x2, y2, pad) {
    if (!inView(Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2), pad)) return false;
    const dx = x2 - x1;
    if (!dx) return true;
    const t1 = (view.left - pad - x1) / dx;
    const t2 = (view.right + pad - x1) / dx;
    const dy = y2 - y1;
    const ya = y1 + dy * Math.max(0, Math.min(t1, t2));
    const yb = y1 + dy * Math.min(1, Math.max(t1, t2));
    return Math.max(ya, yb) >= view.top - pad && Math.min(ya, yb) <= view.bottom + pad;
  }

  function routeInView(route, pad) {
    const points = route.points;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      if (segmentInView(a.x, a.y, b.x, b.y, pad)) return true;
    }
    return false;
  }

  function clamp01(value) {
    return value > 0 ? Math.min(value, 1) : 0;
  }

  function prepareFrame(dt, tileSize, st, scene) {
    if (slotNodes.length) {
      slotsByIndex.fill(null);
      const slots = scene.slotDefs;
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        const index = slot?.slotIdx;
        if (Number.isInteger(index) && index >= 0 && index < SLOT_COUNT) slotsByIndex[index] = slot;
      }
    }
    visibleNodes.length = 0;
    for (const zone of zones) zone.focused = false;
    for (const node of nodes) {
      node.pulseHead = null;
      node.pulseStrength = 0;
      const cache = node.rec?.cache;
      const info = node.info;
      if (node.slotIdx >= 0) {
        const slot = slotsByIndex[node.slotIdx];
        node.slotStatus = slot?.status ?? 'empty';
        info.unlocked = node.slotStatus === 'live' || node.slotStatus === 'ready';
        info.progress = clamp01(slot?.weight);
      } else {
        const block = scene || !node.rec?.isCiv ? st?.blocks?.[node.id] : st?.civBlocks?.[node.id];
        const unlocked = scene ? (block?.unlocked ?? cache?.unlocked) : (cache?.unlocked ?? block?.unlocked);
        node.block = block;
        info.unlocked = !!unlocked;
        info.hyper = info.unlocked && !!cache?.hyper;
        if (info.hyper) node.hyperTime += dt * 0.85;
      }
      info.selected = node.id === st?.selectedId;
      info.dim = !!cache?.dim;
      if (node.zone && !info.dim && (info.unlocked || benchZone)) node.zone.focused = true;
      const { left, top } = node.pos;
      if (inView(left, top, left + tileSize, top + tileSize)) visibleNodes.push(node);
    }

    let hasPulses = false;
    const nowMs = animTime * 1000;
    for (const p of activePulses) {
      if (p.id === null) continue;
      const age = nowMs - p.startMs;
      if (age >= p.duration) {
        p.id = null;
        continue;
      }
      const node = nodesById[p.id];
      if (node?.generation !== graphRevision) continue;
      if (node.slotIdx >= 0 && !node.info.unlocked) {
        p.id = null;
        continue;
      }
      p.progress = clamp01(age / p.duration);
      p.next = node.pulseHead;
      node.pulseHead = p;
      node.pulseStrength = Math.max(node.pulseStrength, 1 - p.progress);
      hasPulses = true;
    }

    // Integrate extra distance so the packet stays in phase as the pulse fades.
    if (hasPulses) {
      for (const edge of connections) {
        const strength = Math.max(edge.from.pulseStrength, edge.to.pulseStrength);
        if (strength) edge.boost = (edge.boost + dt * 96 * strength) % edge.route.length;
      }
    }
  }

  function drawGrid(c, isLod) {
    const w = view.right - view.left, h = view.bottom - view.top;
    if (!isLod && grid16) {
      c.fillStyle = grid16;
      c.fillRect(view.left, view.top, w, h);
    }
    if (grid64) {
      c.fillStyle = grid64;
      c.fillRect(view.left, view.top, w, h);
    }
  }

  function traceCorners(c, left, top, right, bottom, arm) {
    c.moveTo(left, top + arm); c.lineTo(left, top); c.lineTo(left + arm, top);
    c.moveTo(right - arm, top); c.lineTo(right, top); c.lineTo(right, top + arm);
    c.moveTo(left, bottom - arm); c.lineTo(left, bottom); c.lineTo(left + arm, bottom);
    c.moveTo(right - arm, bottom); c.lineTo(right, bottom); c.lineTo(right, bottom - arm);
  }

  function drawZoneAmbience(c, lowDetail) {
    const prevAlpha = c.globalAlpha;
    c.font = '9px monospace';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    for (const z of zones) {
      const { left, top, right, bottom } = z;
      if (!inView(left, top, right, bottom)) continue;
      const w = right - left, h = bottom - top;
      if (z.focused && grid64) {
        c.globalAlpha = prevAlpha * 0.34;
        c.fillStyle = grid64;
        const x = Math.max(left, view.left), y = Math.max(top, view.top);
        c.fillRect(x, y, Math.min(right, view.right) - x, Math.min(bottom, view.bottom) - y);
      }
      c.globalAlpha = prevAlpha * (z.focused ? 0.36 : 0.17);
      c.strokeStyle = z.color;
      c.lineWidth = 0.65;
      c.strokeRect(left + 2, top + 2, w - 4, h - 4);
      c.globalAlpha = prevAlpha * (z.focused ? 0.72 : 0.26);
      c.lineWidth = 1.1;
      c.beginPath();
      traceCorners(c, left, top, right, bottom, Math.min(12, w / 3, h / 3));
      c.stroke();

      if (!lowDetail && z.focused) {
        c.fillStyle = z.color;
        c.fillText(z.label, left + 14, top + 5);
        const sweep = (animTime * 22) % (2 * w);
        const x = left + Math.min(sweep, 2 * w - sweep);
        c.globalAlpha = prevAlpha * 0.52;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x, top + 2); c.lineTo(x, top + 10);
        c.moveTo(x, bottom - 2); c.lineTo(x, bottom - 10);
        for (let i = -2; i <= 2; i++) {
          const tick = x + i * 4;
          if (!i || tick < left + 2 || tick > right - 2) continue;
          c.moveTo(tick, bottom - 2); c.lineTo(tick, bottom - 5);
        }
        c.stroke();
      }
    }
    c.globalAlpha = prevAlpha;
  }

  function radialTick(c, x, y, angle, inside, outside) {
    const ux = Math.cos(angle), uy = Math.sin(angle);
    c.moveTo(x + ux * inside, y + uy * inside);
    c.lineTo(x + ux * outside, y + uy * outside);
  }

  function drawKeyBlockFields(c, tileSize, lens, lowDetail) {
    const prevAlpha = c.globalAlpha;
    const half = tileSize / 2;
    const r = half + 16;
    for (const node of keyNodes) {
      if (!node.info.unlocked) continue;
      const { cx, cy } = node.pos;
      if (!inView(cx - r, cy - r, cx + r, cy + r, 6)) continue;
      const dim = node.info.dim ? (lens === 'standard' ? 0.55 : 0.27) : 1;
      const color = node.meta.role === 'core' ? GOLD : node.meta.primary;
      c.strokeStyle = color;
      c.globalAlpha = prevAlpha * dim * (0.33 + 0.25 * node.pulseStrength);
      c.lineWidth = 0.9;
      c.beginPath();
      c.arc(cx, cy, half + 6, 0, TAU);
      c.stroke();
      c.beginPath();
      c.arc(cx, cy, r, 0, TAU);
      c.stroke();

      c.globalAlpha = prevAlpha * dim * (0.55 + 0.24 * node.pulseStrength);
      c.lineWidth = 1.1;
      c.beginPath();
      const count = lowDetail ? 8 : 24;
      const angle = animTime * (node.meta.role === 'core' ? 0.30 : -0.23) + node.meta.phase;
      for (let i = 0; i < count; i++) {
        radialTick(c, cx, cy, angle + i * TAU / count, r - (i % 3 ? 2 : 5), r + 2);
      }
      for (let i = 0; i < 4; i++) radialTick(c, cx, cy, i * TAU / 4, r - 8, r + 5);
      c.stroke();
    }
    c.globalAlpha = prevAlpha;
  }

  function traceRoute(c, route, offset) {
    const points = route.points;
    c.moveTo(points[0].x + points[0].nx * offset, points[0].y + points[0].ny * offset);
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      c.lineTo(p.x + p.nx * offset, p.y + p.ny * offset);
    }
  }

  const routeSample = { x: 0, y: 0, ux: 0, uy: 0 };

  function sampleRoute(route, distance) {
    const points = route.points;
    let i = 0;
    while (i < points.length - 2 && distance >= points[i + 1].distance) i++;
    const p = points[i];
    const run = distance - p.distance;
    routeSample.x = p.x + p.ux * run;
    routeSample.y = p.y + p.uy * run;
    routeSample.ux = p.ux;
    routeSample.uy = p.uy;
    return routeSample;
  }

  function drawPackets(c, edge, speed, lowDetail, trunk) {
    const route = edge.route;
    const travel = animTime * speed + edge.boost + edge.to.meta.seed * route.length;
    const count = !lowDetail && route.length > 170 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const distance = (travel + i * route.length / count) % route.length;
      const p = sampleRoute(route, distance);
      if (!inView(p.x, p.y, p.x, p.y, 4)) continue;
      const arm = trunk ? 3 : 2;
      c.moveTo(p.x - p.ux * arm, p.y - p.uy * arm);
      c.lineTo(p.x + p.ux * arm, p.y + p.uy * arm);
    }
  }

  function drawConnections(c, lens, lowDetail) {
    const prevAlpha = c.globalAlpha;
    for (const edge of connections) {
      const { from, to, route } = edge;
      if (!edge.onBoard || !routeInView(route, 5)) continue;
      const a = from.info, b = to.info;
      const powered = a.unlocked && b.unlocked;
      const trunk = from.key || to.key;
      const pulse = Math.max(from.pulseStrength, to.pulseStrength);
      const dim = lens === 'standard' ? (a.dim && b.dim ? 0.64 : 1) : (a.dim && b.dim ? 0.29 : 0.94);
      const alpha = prevAlpha * dim * (powered ? 1 : 0.56);
      c.globalAlpha = alpha * ((trunk ? 0.60 : 0.39) + pulse * 0.24);
      c.strokeStyle = trunk ? GOLD : to.meta.primary;
      c.lineWidth = trunk ? 1.1 : 0.9;
      c.beginPath();
      traceRoute(c, route, trunk ? -2 : 0);
      if (trunk) traceRoute(c, route, 2);
      if (!powered) c.setLineDash(TRACK_DASH);
      c.stroke();
      if (!powered) resetDash(c);

      const first = route.points[0], last = route.points[route.points.length - 1];
      c.fillStyle = SLOT;
      c.fillRect(first.x - 2, first.y - 2, 4, 4);
      c.fillRect(last.x - 2, last.y - 2, 4, 4);
      c.strokeRect(first.x - 2, first.y - 2, 4, 4);
      c.strokeRect(last.x - 2, last.y - 2, 4, 4);

      if (powered && (!lowDetail || trunk || pulse > 0)) {
        c.globalAlpha = alpha * (0.63 + pulse * 0.30);
        c.strokeStyle = trunk ? GOLD : to.meta.secondary;
        c.lineWidth = trunk ? 2.5 : 1.7;
        c.beginPath();
        drawPackets(c, edge, trunk ? 66 : 49, lowDetail, trunk);
        c.stroke();
      }
    }
    c.globalAlpha = prevAlpha;
  }

  function resetDash(c) {
    c.setLineDash(SOLID);
    c.lineDashOffset = 0;
  }

  function drawSynergyArcs(c, lowDetail) {
    const prevAlpha = c.globalAlpha;
    c.strokeStyle = GOLD;
    for (const { from, to, arc } of synergies) {
      const a = from.info, b = to.info;
      if (!arc || !a.unlocked || !b.unlocked) continue;
      const { x1, y1, x2, y2, mx, my, ux, uy } = arc;
      if (!inView(Math.min(x1, x2, mx), Math.min(y1, y2, my),
                  Math.max(x1, x2, mx), Math.max(y1, y2, my), 4)) continue;
      const pulse = Math.max(from.pulseStrength, to.pulseStrength);
      c.globalAlpha = prevAlpha * (a.dim && b.dim ? 0.44 : 1) * (0.42 + pulse * 0.30);
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x1, y1);
      c.quadraticCurveTo(mx, my, x2, y2);
      c.setLineDash(TRACK_DASH);
      c.lineDashOffset = -animTime * 18 % 10;
      c.stroke();
      resetDash(c);

      if (!lowDetail) {
        const phase = 0.2 + 0.14 * Math.sin(animTime * 2.2 + to.meta.phase);
        c.beginPath();
        traceCursor(c, arc, ux, uy, phase);
        traceCursor(c, arc, ux, uy, 1 - phase);
        c.stroke();
      }
    }
    c.globalAlpha = prevAlpha;
  }

  function traceCursor(c, arc, ux, uy, t) {
    const inv = 1 - t;
    const x = inv * inv * arc.x1 + 2 * inv * t * arc.mx + t * t * arc.x2;
    const y = inv * inv * arc.y1 + 2 * inv * t * arc.my + t * t * arc.y2;
    c.moveTo(x + uy * 3, y - ux * 3);
    c.lineTo(x - uy * 3, y + ux * 3);
  }

  function traceDiamond(c, x, y, r) {
    c.moveTo(x, y - r);
    c.lineTo(x + r, y);
    c.lineTo(x, y + r);
    c.lineTo(x - r, y);
    c.closePath();
  }

  function createSheet(width, height) {
    const sheet = (fgCanvas?.ownerDocument || global.document)?.createElement?.('canvas') ||
      (typeof global.OffscreenCanvas === 'function' ? new global.OffscreenCanvas(width, height) : null);
    if (!sheet) return null;
    sheet.width = width;
    sheet.height = height;
    return sheet;
  }

  function bakeSlotGraph(originX, originY, exitX, exitY, tileSize) {
    let left = Math.min(originX, exitX), right = Math.max(originX, exitX);
    let top = Math.min(originY, exitY), bottom = Math.max(originY, exitY);
    let innerX = -Infinity;
    const branchDrop = Math.min(10, tileSize / 8);
    for (const { pos } of slotNodes) {
      const branchY = pos.top + tileSize + branchDrop;
      innerX = Math.max(innerX, pos.cx);
      left = Math.min(left, pos.cx);
      right = Math.max(right, pos.cx);
      top = Math.min(top, pos.top + tileSize);
      bottom = Math.max(bottom, branchY);
    }
    left = Math.floor(left - 8);
    top = Math.floor(top - 8);
    const width = Math.ceil(right + 8) - left, height = Math.ceil(bottom + 8) - top;
    const canvas = createSheet(width * 2, height * 2);
    const c = canvas?.getContext('2d');
    if (!c) return null;
    c.setTransform(2, 0, 0, 2, -left * 2, -top * 2);
    // Leads merge in the gaps between rows and the bus runs beside the inner column.
    const busX = (innerX + originX) / 2;
    let busTop = originY, busBottom = originY;
    c.strokeStyle = 'rgba(217,155,56,0.31)';
    c.lineWidth = 1;
    c.beginPath();
    for (const { pos } of slotNodes) {
      const branchY = pos.top + tileSize + branchDrop;
      busTop = Math.min(busTop, branchY);
      busBottom = Math.max(busBottom, branchY);
      c.moveTo(pos.cx, pos.top + tileSize);
      c.lineTo(pos.cx, branchY);
      c.lineTo(busX, branchY);
    }
    c.moveTo(busX, busTop);
    c.lineTo(busX, busBottom);
    c.stroke();
    c.strokeStyle = 'rgba(217,155,56,0.60)';
    c.lineWidth = 1.25;
    const turnX = (originX + exitX) / 2;
    c.beginPath();
    c.moveTo(busX, originY);
    c.lineTo(turnX, originY);
    c.lineTo(turnX, exitY);
    c.lineTo(exitX, exitY);
    c.stroke();
    c.fillStyle = SLOT;
    c.beginPath();
    traceDiamond(c, originX, originY, 5);
    c.fill();
    c.stroke();
    return { canvas, left, top, width, height };
  }

  function drawSlotGraph(c) {
    if (!graphCache || typeof c.drawImage !== 'function') return;
    const { canvas, left, top, width, height } = graphCache;
    if (inView(left, top, left + width, top + height)) c.drawImage(canvas, left, top, width, height);
  }

  function drawBadge(c, edge, x, y, color, synergy) {
    if (!inView(x, y, x, y, 30)) return;
    if (edge.labelRevision !== graphRevision) {
      let pct;
      if (synergy) {
        const count = HB.Engine?.getEffectiveBlockStats?.(edge.from.id, renderedWorldId ?? undefined)?.effCount || 0;
        pct = edge.perCount * count * 100;
      } else {
        pct = HB.Engine?.getChainEdgePercent?.(edge.from.id, edge.to.id, renderedWorldId ?? undefined);
      }
      edge.label = '+' + (Number.isFinite(pct) ? Number(pct.toFixed(2)) : 0) + '%';
      edge.labelW = Math.ceil(c.measureText(edge.label).width) + 8;
      edge.labelRevision = graphRevision;
    }
    const halfW = edge.labelW / 2;
    c.fillStyle = SLOT;
    c.fillRect(x - halfW, y - 7, edge.labelW, 14);
    c.strokeStyle = BEVEL;
    c.lineWidth = 1;
    c.strokeRect(x - halfW, y - 7, edge.labelW, 14);
    c.fillStyle = color;
    c.fillText(edge.label, x, y);
  }

  function drawSelectedChainOverlay(c, selected, lowDetail) {
    if (!selected || nodesById[selected]?.generation !== graphRevision) return;
    c.font = '600 10px monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const edge of connections) {
      if (!edge.onBoard) continue;
      const upstream = edge.to.id === selected;
      if (!upstream && edge.from.id !== selected) continue;
      const route = edge.route;
      if (!routeInView(route, 30)) continue;
      const color = upstream ? BLUE : GREEN;
      c.strokeStyle = color;
      c.lineWidth = 1.65;
      c.beginPath();
      traceRoute(c, route, 0);
      c.stroke();

      const p = sampleRoute(route, Math.max(0, route.length - 3));
      const { x, y, ux, uy } = p;
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x - ux * 7 - uy * 3.5, y - uy * 7 + ux * 3.5);
      c.lineTo(x - ux * 7 + uy * 3.5, y - uy * 7 - ux * 3.5);
      c.closePath();
      c.fill();

      c.strokeStyle = upstream ? '#BFD6F6' : '#A8E0C6';
      c.lineWidth = 2.4;
      c.beginPath();
      drawPackets(c, edge, 76, lowDetail, true);
      c.stroke();
      const mid = sampleRoute(route, route.length / 2);
      drawBadge(c, edge, mid.x, mid.y, color, false);
    }
    for (const edge of synergies) {
      if (edge.to.id !== selected && edge.from.id !== selected) continue;
      const line = edge.overlay;
      if (!line) continue;
      const { x1, y1, x2, y2 } = line;
      if (!segmentInView(x1, y1, x2, y2, 30)) continue;
      c.strokeStyle = GOLD;
      c.lineWidth = 1.35;
      c.beginPath();
      c.moveTo(x1, y1); c.lineTo(x2, y2);
      c.setLineDash(SYNERGY_DASH);
      c.lineDashOffset = -animTime * 23 % 7;
      c.stroke();
      resetDash(c);
      c.fillStyle = GOLD;
      c.beginPath();
      traceDiamond(c, x1, y1, 3);
      traceDiamond(c, x2, y2, 3);
      c.fill();
      drawBadge(c, edge, (x1 + x2) / 2, (y1 + y2) / 2, GOLD, true);
    }
  }

  function drawCube(c, x, y, w, depth, height, leftFill, rightFill, edgeColor) {
    const top = y - height / 2;
    const bottom = top + height;
    c.fillStyle = leftFill;
    c.beginPath();
    c.moveTo(x - w, top); c.lineTo(x, top + depth);
    c.lineTo(x, bottom + depth); c.lineTo(x - w, bottom);
    c.closePath(); c.fill();
    c.fillStyle = rightFill;
    c.beginPath();
    c.moveTo(x + w, top); c.lineTo(x, top + depth);
    c.lineTo(x, bottom + depth); c.lineTo(x + w, bottom);
    c.closePath(); c.fill();

    c.strokeStyle = edgeColor;
    c.beginPath();
    c.moveTo(x - w, top); c.lineTo(x, top - depth); c.lineTo(x + w, top);
    c.lineTo(x + w, bottom); c.lineTo(x, bottom + depth); c.lineTo(x - w, bottom);
    c.closePath();
    c.moveTo(x - w, top); c.lineTo(x, top + depth); c.lineTo(x + w, top);
    c.moveTo(x, top + depth); c.lineTo(x, bottom + depth);
    c.stroke();
  }

  function drawFallbackCube(c, cx, cy, t, tier, meta, lowDetail) {
    const w = 11 + tier * 1.2;
    const height = 7 + tier * 0.95;
    const y = cy + Math.sin(t * 2) * 0.65;
    c.fillStyle = SLOT;
    c.fillRect(cx - w + 2, cy + 11, (w - 2) * 2, 1);
    c.lineWidth = 1.05;
    drawCube(c, cx, y, w, 4, height, meta.p24, meta.p40, meta.primary);

    const top = y - height / 2;
    c.strokeStyle = meta.secondary;
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(cx - w, top); c.lineTo(cx, top - 4); c.lineTo(cx + w, top);
    if (!lowDetail) {
      for (let i = 0; i < tier; i++) {
        const x = cx - w + 3 + i * 2;
        const tickY = top + 4 * (x - cx + w) / w + 2;
        c.moveTo(x, tickY); c.lineTo(x, tickY + 2);
      }
    }
    c.stroke();
  }

  const blueprint = getVisualMeta('');

  function drawBlueprintCube(c, cx, cy, t, affordable, lowDetail) {
    c.lineWidth = 0.85;
    drawCube(c, cx, cy, 12, 4.5, 8, blueprint.p08, blueprint.p14, blueprint.p55);
    if (!lowDetail) {
      c.strokeStyle = blueprint.p45;
      c.beginPath();
      c.moveTo(cx - 17, cy); c.lineTo(cx + 17, cy);
      c.moveTo(cx, cy - 11); c.lineTo(cx, cy + 11);
      c.setLineDash(BLUEPRINT_DASH);
      c.stroke();
      resetDash(c);
    }
    if (affordable) {
      const prevAlpha = c.globalAlpha;
      c.globalAlpha = prevAlpha * (0.60 + 0.23 * Math.sin(t * 3));
      c.strokeStyle = BLUE;
      c.lineWidth = 1;
      c.beginPath();
      traceCorners(c, cx - 21, cy - 11, cx + 21, cy + 11, 5);
      c.stroke();
      c.globalAlpha = prevAlpha;
    }
  }

  function drawPulses(c, cx, cy, head) {
    const prevAlpha = c.globalAlpha;
    for (let p = head; p; p = p.next) {
      const t = p.progress;
      c.globalAlpha = prevAlpha * (1 - t) * 0.78;
      c.strokeStyle = PULSE_COLORS[p.kind] || BLUE;
      c.lineWidth = 1.25 - t * 0.45;
      c.beginPath();
      if (p.kind === 'stack' || p.kind === 'click') {
        const w = 8 + t * 16;
        const h = 4 + t * 8;
        traceCorners(c, cx - w, cy - h, cx + w, cy + h, 3 + t * 3);
      } else {
        const r = 4 + t * 6.5;
        c.arc(cx, cy, r, 0, TAU);
        if (p.kind === 'crit' || p.kind === 'surge') {
          for (let i = 0; i < 4; i++) radialTick(c, cx, cy, i * TAU / 4, r + 1, r + 2);
        }
      }
      c.stroke();
    }
    c.globalAlpha = prevAlpha;
  }

  function drawTileProgressBar(c, x, y, info, meta, t) {
    if (!info.unlocked || !info.progress) return;
    const prevAlpha = c.globalAlpha;
    if (info.hyper) c.globalAlpha = prevAlpha * (0.76 + 0.20 * Math.sin(t * 5));
    c.fillStyle = meta.primary;
    c.fillRect(x + 4, y + 74, 72 * info.progress, 3);
    c.globalAlpha = prevAlpha;
  }

  function drawCrystal(c, cx, cy, meta) {
    c.fillStyle = meta.p65;
    c.strokeStyle = meta.secondary;
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(cx, cy - 14);
    c.lineTo(cx + 20, cy - 4);
    c.lineTo(cx + 17, cy + 6);
    c.lineTo(cx, cy + 14);
    c.lineTo(cx - 17, cy + 6);
    c.lineTo(cx - 20, cy - 4);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = meta.p85;
    c.beginPath();
    c.moveTo(cx, cy - 14);
    c.lineTo(cx + 20, cy - 4);
    c.lineTo(cx, cy + 14);
    c.closePath();
    c.fill();
  }

  const CRYSTAL_HALF_W = 28, CRYSTAL_HALF_H = 18;
  const crystalInfo = { unlocked: true, selected: false, hyper: false, progress: 1, techLevel: 10, dim: false, lens: 'standard' };

  function getCrystalFrame(drawerId, meta) {
    if (Object.hasOwn(crystalFrames, drawerId)) return crystalFrames[drawerId];
    const sheet = createSheet(CRYSTAL_HALF_W * 4, CRYSTAL_HALF_H * 4);
    const c = sheet?.getContext('2d');
    if (!c) return (crystalFrames[drawerId] = null);
    c.scale(2, 2);
    drawCrystal(c, CRYSTAL_HALF_W, CRYSTAL_HALF_H, meta);
    const drawer = DRAWERS[drawerId];
    if (drawer) drawer(c, CRYSTAL_HALF_W, CRYSTAL_HALF_H, meta.phase, 5, meta, true, crystalInfo);
    return (crystalFrames[drawerId] = sheet);
  }

  function drawSlot(c, node, tileSize, lens, isLod, lowDetail, readyAlpha) {
    const { meta, info, slotStatus } = node;
    const cx = node.pos.cx, cy = node.pos.top + tileSize * (isLod ? 0.375 : 0.34375);
    c.save();
    try {
      if (info.dim) c.globalAlpha *= lens === 'standard' ? 0.56 : 0.30;
      if (slotStatus === 'solid') {
        const frame = typeof c.drawImage === 'function' && getCrystalFrame(node.drawerId, meta);
        if (frame) {
          c.drawImage(frame, cx - CRYSTAL_HALF_W, cy - CRYSTAL_HALF_H, CRYSTAL_HALF_W * 2, CRYSTAL_HALF_H * 2);
        } else {
          drawCrystal(c, cx, cy, meta);
        }
        return;
      }
      if (!info.unlocked) {
        c.strokeStyle = meta.p40;
        c.lineWidth = 0.9;
        c.setLineDash(BLUEPRINT_DASH);
        c.strokeRect(cx - 23, cy - 11, 46, 22);
        return;
      }

      const drawer = DRAWERS[node.drawerId] || drawFallbackCube;
      info.lens = lens;
      info.techLevel = Math.floor(info.progress * 10);
      const tier = Math.min(5, 1 + Math.floor(info.progress * 5));
      drawer(c, cx, cy, animTime + meta.phase, tier, meta, lowDetail, info);
      const start = -Math.PI / 2;
      c.lineWidth = 0.85;
      c.strokeStyle = meta.p24;
      c.beginPath();
      c.ellipse(cx, cy, 29, 15, 0, 0, TAU);
      c.stroke();
      if (info.progress > 0) {
        c.strokeStyle = meta.primary;
        c.lineWidth = 1.4;
        c.beginPath();
        c.ellipse(cx, cy, 29, 15, 0, start, start + TAU * info.progress);
        c.stroke();
      }
      if (node.pulseHead) drawPulses(c, cx, cy, node.pulseHead);
      if (slotStatus === 'ready') {
        c.globalAlpha *= readyAlpha;
        c.strokeStyle = meta.secondary;
        c.lineWidth = 1.2;
        c.beginPath();
        traceCorners(c, cx - 33, cy - 18, cx + 33, cy + 18, 6);
        c.stroke();
      }
    } finally {
      c.restore();
    }
  }

  function drawTile(c, node, lens, isLod, lowDetail) {
    const { rec, id, meta, info, block } = node;
    const cache = rec?.cache;
    info.progress = info.unlocked ? clamp01(node.def?.cycle === 0 ? 1 : block?.progress) : 0;
    info.techLevel = rec?.isCiv ? block?.techLevel || 0 : 0;
    info.lens = lens;
    const x = node.pos.left, y = node.pos.top;
    const cx = x + 40, cy = y + (isLod ? 30 : 27.5);
    const t = animTime + node.hyperTime + meta.phase;
    const prevAlpha = c.globalAlpha;
    c.globalAlpha = info.dim ? prevAlpha * (lens === 'standard' ? 0.56 : 0.30) : prevAlpha;
    try {
      c.save();
      try {
        const top = Math.max(y + 11, cy - 14);
        const bottom = Math.min(y + 43, cy + 14);
        c.beginPath();
        c.rect(cx - 26, top, 52, bottom - top);
        c.clip();
        if (!info.unlocked) {
          const affordable = cache?.affordable ?? rec?.el?.classList?.contains('affordable');
          drawBlueprintCube(c, cx, cy, t, affordable, lowDetail);
        } else {
          const drawer = DRAWERS[id] || drawFallbackCube;
          const tier = Math.min(5, Math.max(1, Math.trunc(cache?.tier ?? block?.count) || 1));
          drawer(c, cx, cy, t, tier, meta, lowDetail, info);
        }
      } finally {
        c.restore();
      }
      if (node.pulseHead) drawPulses(c, cx, cy, node.pulseHead);
      drawTileProgressBar(c, x, y, info, meta, t);
    } finally {
      c.globalAlpha = prevAlpha;
    }
  }

  function setWorldTransform(c, cam, scale) {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, viewW, viewH);
    c.translate(cam.x, cam.y);
    c.scale(scale, scale);
  }

  function render(now, tileDomMap, getNodePos, cam, st, tileSize = 80, lens = 'standard') {
    if (!ctx || !cam || !tileDomMap || typeof getNodePos !== 'function' || !Number.isFinite(now)) return;
    // Accept a SceneView directly, a world id to query, or the old state argument.
    const requestedWorldId = typeof st === 'string' ? st : st?.viewingWorldId;
    const scene = st?.worldId != null && st.layer != null && st.blocks ? st :
      (requestedWorldId != null ? HB.Engine?.getSceneView?.(requestedWorldId) : null);
    const worldId = scene?.worldId ?? requestedWorldId ?? null;
    const layer = scene?.layer ?? st?.activeLayer ?? null;
    if (worldId !== renderedWorldId || layer !== renderedLayer) resetScene(worldId, layer);
    if (viewW <= 0 || viewH <= 0) return;
    if (scene) st = scene;
    const rawDt = lastFrameNow === 0 ? 0.016 : (now - lastFrameNow) * 0.001;
    const dt = rawDt <= 0 ? 0 : (rawDt > 0.05 ? 0.05 : rawDt);
    animTime += dt;
    lastFrameNow = Math.max(Number.MIN_VALUE, lastFrameNow, now);

    const scale = cam.scale || 1;
    const isLod = scale < 0.8;
    view.left = -cam.x / scale;
    view.top = -cam.y / scale;
    view.right = (viewW - cam.x) / scale;
    view.bottom = (viewH - cam.y) / scale;
    ensureGraph(tileDomMap, getNodePos, tileSize, scene);
    prepareFrame(dt, tileSize, st, scene);
    const lowDetail = isLod || visibleNodes.length > 48;
    const readyAlpha = slotNodes.length ? 0.53 + 0.27 * Math.sin(animTime * 3) : 0;

    if (bgCtx) {
      bgCtx.save();
      try {
        setWorldTransform(bgCtx, cam, scale);
        drawGrid(bgCtx, isLod);
        drawZoneAmbience(bgCtx, lowDetail);
        drawKeyBlockFields(bgCtx, tileSize, lens, lowDetail);
        drawSlotGraph(bgCtx);
        drawConnections(bgCtx, lens, lowDetail);
      } finally {
        bgCtx.restore();
      }
    }

    ctx.save();
    try {
      setWorldTransform(ctx, cam, scale);
      if (!bgCtx) drawSlotGraph(ctx);
      const selected = lens === 'standard' ? st?.selectedId : null;
      const showResonance = synergies.length > 0 && lens !== 'auras' && lens !== 'build';
      // Keep crossing routes out of card content, even when both endpoints are offscreen.
      if (showResonance || (selected && connections.length > 0)) {
        ctx.save();
        try {
          ctx.beginPath();
          ctx.rect(view.left, view.top, view.right - view.left, view.bottom - view.top);
          for (const { pos } of visibleNodes) ctx.rect(pos.left, pos.top, tileSize, tileSize);
          ctx.clip('evenodd');
          if (showResonance) drawSynergyArcs(ctx, lowDetail);
          if (selected) drawSelectedChainOverlay(ctx, selected, lowDetail);
        } finally {
          ctx.restore();
        }
      }
      for (const node of visibleNodes) {
        if (node.slotIdx >= 0) drawSlot(ctx, node, tileSize, lens, isLod, lowDetail, readyAlpha);
        else drawTile(ctx, node, lens, isLod, lowDetail);
      }
    } finally {
      ctx.restore();
    }
  }

  HB.TileVFX = {
    init, resize, setZones, invalidateGraph, render, triggerPulse, getVisualMeta,
    registerDrawers, hasDrawer, getRegisteredIds
  };
})(typeof window !== 'undefined' ? window : globalThis);
