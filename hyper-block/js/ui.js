(function (global) {
  'use strict';
  const HB = (global.HB = global.HB || {});
  const BN = HB.BN;
  const Engine = HB.Engine;
  const ZERO = BN.from(0);
  const FULL_SLOT_MASK = (1 << HB.SLOT_COORDS.length) - 1;
  const slotNodes = new Map(HB.SLOT_COORDS.map((coord, idx) => [
    `slot_${idx}`, { ...coord, slotIdx: idx, id: `slot_${idx}`, name: `子文明槽 #${idx}` }
  ]));
  const slotLabels = { empty: '空槽', live: '建设中', ready: '可固化', solid: '已固化' };

  const TILE_SIZE = 80;
  const GRID_X = 128;
  const GRID_Y = 132;
  const ORIGIN_X = 280;
  const ORIGIN_Y = 620;
  const levelMilestones = Engine.LEVEL_MILESTONES ?? [10, 25, 50, 100];

  function formatSpeed(s) {
    if (!Number.isFinite(s) || s >= 10000) return '×MAX';
    if (s >= 100) return '×' + s.toFixed(0);
    return '×' + s.toFixed(2);
  }

  const viewport = document.getElementById('viewport');
  const canvasWorld = document.getElementById('canvas-world');
  const zonesLayer = document.getElementById('zones-layer');
  const blocksLayer = document.getElementById('blocks-layer');
  const fxLayer = document.getElementById('fx-layer');
  const tooltipEl = document.getElementById('tile-tooltip');
  const perfHudEl = document.getElementById('perf-hud');
  const layerTabsEl = document.getElementById('layer-tabs');
  const breadcrumbEl = document.getElementById('world-breadcrumb');
  const runningWorldEl = document.getElementById('running-world');
  const penetrationBadge = document.getElementById('penetration-badge');
  const eraNavEl = document.getElementById('era-nav');
  const inspectorPanel = document.getElementById('inspector');
  const btnCloseInspector = document.getElementById('btn-close-inspector');
  const inspectorEl = document.getElementById('inspector-content');
  const intelTabs = document.getElementById('intel-tabs');
  const lensControls = document.getElementById('view-lens');
  const intelChain = document.getElementById('intel-chain');
  const intelAuras = document.getElementById('intel-auras');
  const wallet = Object.fromEntries(['caption', 'layer', 'balance', 'unit', 'rate']
    .map(key => [key, document.getElementById('wallet-' + key)]));

  // Stats Panel Elements
  const statsPanel = document.getElementById('stats-panel');
  const btnToggleStats = document.getElementById('btn-toggle-stats');
  const statsLayerTag = document.getElementById('stats-layer-tag');
  const statRateEl = document.getElementById('stat-rate');
  const statPerMinEl = document.getElementById('stat-per-min');
  const statRunEarnedEl = document.getElementById('stat-run-earned');
  const statMultEl = document.getElementById('stat-mult');
  const statMultDetailEl = document.getElementById('stat-mult-detail');
  const chartPeakEl = document.getElementById('chart-peak');
  const chartCanvas = document.getElementById('income-chart');
  const chartCtx = chartCanvas.getContext('2d');
  const rankingEl = document.getElementById('income-ranking');

  const btnCollapse = document.getElementById('btn-collapse');
  const btnCollapseLabel = document.getElementById('btn-collapse-label');
  const collapsePct = document.getElementById('collapse-pct');
  const discoveredEl = document.getElementById('discovered-count');
  const layerBuffBadge = document.getElementById('layer-buff-badge');
  const btnCenter = document.getElementById('btn-center');

  const mobileQuery = window.matchMedia('(max-width: 820px)');
  const coarseQuery = window.matchMedia('(hover: none), (pointer: coarse)');
  function isMobileLayout() {
    return mobileQuery.matches;
  }
  function isTouchDevice() {
    return mobileQuery.matches || coarseQuery.matches;
  }

  function closeMobileInspector() {
    if (isMobileLayout() && inspectorPanel) {
      inspectorPanel.classList.add('mobile-closed');
    }
  }

  function openMobileInspector() {
    if (isMobileLayout() && inspectorPanel) {
      setStatsCollapsed(true);
      inspectorPanel.classList.remove('mobile-closed');
    }
  }

  let lastWasMobile = isMobileLayout();
  let desktopStatsCollapsed = false;
  let viewportRect = null;
  function getViewportRect() {
    if (!viewportRect) viewportRect = viewport.getBoundingClientRect();
    return viewportRect;
  }
  function invalidateViewportLayout() {
    viewportRect = null;
    if (hoveredId) moveTooltip();
    if (HB.TileVFX && typeof ResizeObserver !== 'function') HB.TileVFX.resize();
  }
  window.addEventListener('resize', () => {
    const nowMobile = isMobileLayout();
    if (nowMobile !== lastWasMobile) {
      lastWasMobile = nowMobile;
      if (nowMobile) {
        setStatsCollapsed(true);
        if (inspectorPanel) inspectorPanel.classList.add('mobile-closed');
      } else {
        setStatsCollapsed(desktopStatsCollapsed);
        if (inspectorPanel) inspectorPanel.classList.remove('mobile-closed');
        if (startupComplete) renderStatsPanel(false);
      }
    }
    invalidateViewportLayout();
  });

  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-body');
  const modalFooter = document.getElementById('modal-footer');
  const modalClose = document.getElementById('modal-close');

  const cameras = {
    1: { x: 60, y: -120, scale: 1 },
    2: { x: 60, y: -120, scale: 1 },
    3: { x: 60, y: -120, scale: 1 },
    4: { x: 60, y: -120, scale: 1 }
  };

  let renderedWorldId = null;
  let renderedSceneRev = null;
  let engineSelectedId = null;
  let selectedId = null;
  let slotDefs = [];
  let buyAmount = 1;
  let lens = 'standard';
  let intelTab = 'production';
  let armedTileId = null;
  let revealedTileId = null;
  const roleMarks = {
    global_mult: '产环', global_speed: '提速', synergy: '联动',
    crit: '暴击', surge: '涌动', hub: '枢纽', capstone: '枢纽', final_capstone: '枢纽',
    clicker: '原点', civ: '原点'
  };
  const synergyDependents = new Map();
  for (const def of HB.BLOCK_LIST) {
    if (def.trait?.type !== 'synergy') continue;
    const source = def.trait.target;
    if (!synergyDependents.has(source)) synergyDependents.set(source, []);
    synergyDependents.get(source).push(def.id);
  }
  let sceneDirty = false;
  let feedbackDirty = false;
  const tileDomMap = new Map();
  let lastInspectorSig = '';
  let hoveredId = null;
  let tooltipX = 0, tooltipY = 0;

  // Floating text pool (zero DOM create/destroy churn, zero forced reflow)
  const FLOAT_POOL_SIZE = 14;
  const floatPool = [];
  let floatPoolCursor = 0;
  let lastGlobalFloatAt = 0;
  const lastBlockFloatAt = new Map();

  function initFloatPool() {
    fxLayer.innerHTML = '';
    for (let i = 0; i < FLOAT_POOL_SIZE; i++) {
      const el = document.createElement('div');
      el.className = 'float-text';
      el.style.opacity = '0';
      fxLayer.appendChild(el);
      floatPool.push({ el, anim: null });
    }
  }

  function spawnFloatingText(worldId, id, text, kind, bypassThrottle) {
    if (worldId !== renderedWorldId || worldId !== Engine.getViewingWorld().id || !tileDomMap.has(id)) return;

    const now = performance.now();
    if (!bypassThrottle) {
      if (now - lastGlobalFloatAt < 100) return;
      const prev = lastBlockFloatAt.get(id) || 0;
      if (now - prev < 500) return;
    }
    lastGlobalFloatAt = now;
    lastBlockFloatAt.set(id, now);

    const slot = floatPool[floatPoolCursor];
    floatPoolCursor = (floatPoolCursor + 1) % FLOAT_POOL_SIZE;
    if (!slot) return;

    const pos = getNodePos(id);
    const el = slot.el;
    if (slot.anim) slot.anim.cancel();

    el.className = `float-text ${kind || ''}`;
    el.textContent = text;
    const x = pos.cx + ((floatPoolCursor % 5) - 2) * 5;
    const y = pos.top - 4;

    if (typeof el.animate === 'function') {
      slot.anim = el.animate([
        { opacity: 1, transform: `translate3d(${x}px, ${y}px, 0) translateX(-50%)` },
        { opacity: 1, transform: `translate3d(${x}px, ${y - 10}px, 0) translateX(-50%)`, offset: 0.25 },
        { opacity: 0, transform: `translate3d(${x}px, ${y - 32}px, 0) translateX(-50%)` }
      ], { duration: 780, easing: 'ease-out', fill: 'forwards' });
    } else {
      el.style.transform = `translate3d(${x}px, ${y - 16}px, 0) translateX(-50%)`;
      el.style.opacity = '1';
    }
  }

  let nodePosCache = Object.create(null);

  function getNodePos(id) {
    let pos = nodePosCache[id];
    if (pos) return pos;
    const def = nodeDef(id);
    const { gx, gy } = def;
    const cx = ORIGIN_X + gx * GRID_X;
    const cy = ORIGIN_Y + gy * GRID_Y;
    pos = {
      cx,
      cy,
      left: cx - TILE_SIZE / 2,
      top: cy - TILE_SIZE / 2,
      size: TILE_SIZE,
      gy
    };
    nodePosCache[id] = pos;
    return pos;
  }

  function applyCamera(layerId) {
    const cam = cameras[layerId];
    canvasWorld.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.scale})`;
    viewport.classList.toggle('zoom-lod', cam.scale < 0.8);
    btnCenter.textContent = Math.round(cam.scale * 100) + '%';

  }

  function centerOnNode(id) {
    const def = nodeDef(id);
    if (!def) return;
    const pos = getNodePos(id);
    const rect = getViewportRect();
    const layerId = Engine.getViewingWorld().layer;
    const cam = cameras[layerId];
    cam.x = rect.width * 0.5 - pos.cx * cam.scale;
    cam.y = rect.height * (isMobileLayout() ? 0.29 : 0.48) - pos.cy * cam.scale;
    applyCamera(layerId);
  }

  function getTierForCount(count) {
    if (count >= 5) return 5;
    if (count >= 4) return 4;
    if (count >= 3) return 3;
    if (count >= 2) return 2;
    return 1;
  }

  // ==================== SCENE & URBAN CLUSTER ====================
  function getViewingScene(world = Engine.getViewingWorld()) {
    return Engine.getSceneView(world.id);
  }

  function originId(layer) {
    return layer === 1 ? 'b001' : `civ_l${layer - 1}`;
  }

  function canReachBlock(id, world, scene) {
    if (!scene.blocks[id]) return false;
    if (scene.blocks[id].unlocked) return true;
    return (nodeDef(id).parents || []).every(parent => parent === originId(scene.layer) && scene.layer > 1
      ? (scene.slots ?? world.slots)?.solidMask === FULL_SLOT_MASK
      : scene.blocks[parent]?.unlocked);
  }

  function clearSceneFeedback() {
    armedTileId = hoveredId = null;
    tooltipEl.classList.add('hidden');
    lastGlobalFloatAt = 0;
    lastBlockFloatAt.clear();
    for (const slot of floatPool) {
      slot.anim?.cancel();
      slot.anim = null;
      slot.el.style.opacity = '0';
    }
  }

  function rebuildLayerScene(force = false, world = Engine.getViewingWorld(), scene = getViewingScene(world)) {
    sceneDirty = false;
    const worldChanged = renderedWorldId !== world.id;
    if (force || worldChanged) {
      renderedWorldId = world.id;
      document.body.className = `layer-${scene.layer}`;
      clearSceneFeedback();
      revealedTileId = null;
      isDragging = false;
      touchMode = 'none';
      nodePosCache = Object.create(null);
      blocksLayer.replaceChildren();
      tileDomMap.clear();
      renderEraNav(world);
    }
    if (force || worldChanged || engineSelectedId !== scene.selectedId) {
      engineSelectedId = scene.selectedId;
      selectedId = scene.blocks[engineSelectedId] || (scene.layer > 1 && slotNodes.has(engineSelectedId))
        ? engineSelectedId : originId(scene.layer);
      if (revealedTileId !== selectedId) revealedTileId = null;
    }
    renderedSceneRev = scene.sceneRev;
    slotDefs = world.layer > 1 ? Engine.getSlotDefs(world.id) : [];
    const visibleIds = slotDefs.map(slot => `slot_${slot.slotIdx}`);
    if (scene.layer > 1) visibleIds.push(originId(scene.layer));
    for (const def of HB.BLOCKS_BY_LAYER[scene.layer]) {
      if (canReachBlock(def.id, world, scene) || def.id === revealedTileId) visibleIds.push(def.id);
    }
    if (isBenchMode) {
      for (const id of Object.keys(scene.blocks)) {
        if (scene.blocks[id].unlocked && !visibleIds.includes(id)) visibleIds.push(id);
      }
    }
    const visibleSet = new Set(visibleIds);
    for (const [id, rec] of tileDomMap) {
      if (!visibleSet.has(id)) {
        rec.el.remove();
        tileDomMap.delete(id);
      }
    }
    for (const id of visibleIds) {
      if (!tileDomMap.has(id)) createTileElement(world.id, id);
    }
    renderZonePlates(scene, visibleIds);
    HB.TileVFX?.invalidateGraph?.();
    applyCamera(scene.layer);
    updateTilesMeta(world, scene, false);
  }

  function renderZonePlates(scene, visibleIds) {
    const layerId = scene.layer;
    zonesLayer.innerHTML = '';
    if (visibleIds.length === 0) {
      if (HB.TileVFX && HB.TileVFX.setZones) HB.TileVFX.setZones([]);
      return;
    }

    if (isBenchMode) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const id of visibleIds) {
        const p = getNodePos(id);
        if (p.left < minX) minX = p.left;
        if (p.top < minY) minY = p.top;
        if (p.left + TILE_SIZE > maxX) maxX = p.left + TILE_SIZE;
        if (p.top + TILE_SIZE > maxY) maxY = p.top + TILE_SIZE;
      }
      const plate = document.createElement('div');
      plate.className = 'zone-plate';
      plate.style.left = (minX - 14) + 'px';
      plate.style.top = (minY - 14) + 'px';
      plate.style.width = (maxX - minX + 28) + 'px';
      plate.style.height = (maxY - minY + 28) + 'px';

      const lbl = document.createElement('div');
      lbl.className = 'zone-label';
      lbl.textContent = '压测矩阵';
      plate.appendChild(lbl);
      zonesLayer.appendChild(plate);
      if (HB.TileVFX && HB.TileVFX.setZones) {
        HB.TileVFX.setZones([{ eraId: 0, color: '#D99B38', minX: minX - 14, minY: minY - 14, maxX: maxX + 14, maxY: maxY + 14, isBench: true }]);
      }
      return;
    }

    const eras = HB.ERAS.filter(e => e.layer === layerId);
    const padX = 14;
    const padY = 14;
    const occupiedCells = new Set();
    for (const id of visibleIds) {
      const d = nodeDef(id);
      if (d) occupiedCells.add(`${d.gx},${d.gy}`);
    }

    const zoneList = [];
    for (const era of eras) {
      const eraBlocks = visibleIds.filter(id => nodeDef(id).era === era.id && scene.blocks[id]?.unlocked);

      if (eraBlocks.length === 0) continue;

      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      let minGx = Infinity, minGy = Infinity;
      for (const id of eraBlocks) {
        const d = nodeDef(id);
        const p = getNodePos(id);
        if (p.left < minX) minX = p.left;
        if (p.top < minY) minY = p.top;
        if (p.left + TILE_SIZE > maxX) maxX = p.left + TILE_SIZE;
        if (p.top + TILE_SIZE > maxY) maxY = p.top + TILE_SIZE;
        if (d.gx < minGx) minGx = d.gx;
        if (d.gy < minGy) minGy = d.gy;
      }

      const x0 = minX - padX;
      const y0 = minY - padY;
      const x1 = maxX + padX;
      const y1 = maxY + padY;

      const plate = document.createElement('div');
      plate.className = 'zone-plate';
      plate.style.left = x0 + 'px';
      plate.style.top = y0 + 'px';
      plate.style.width = (x1 - x0) + 'px';
      plate.style.height = (y1 - y0) + 'px';

      const hasTopNeighbor = occupiedCells.has(`${minGx},${minGy - 1}`) || occupiedCells.has(`${minGx + 1},${minGy - 1}`);
      const lbl = document.createElement('div');
      lbl.className = hasTopNeighbor ? 'zone-label bottom-tab' : 'zone-label';
      lbl.textContent = `${era.zoneCode} // ${era.zoneTitle}`;
      plate.appendChild(lbl);

      zonesLayer.appendChild(plate);
      zoneList.push({ eraId: era.id, color: era.color, minX: x0, minY: y0, maxX: x1, maxY: y1, isBench: false });
    }
    if (HB.TileVFX && HB.TileVFX.setZones) HB.TileVFX.setZones(zoneList);
  }

  let suppressClickUntil = 0;

  function nodeDef(id) {
    return slotNodes.get(id) || HB.CIV_BLOCKS[id] || Engine.getBlockDef?.(id) || HB.BLOCKS[id];
  }

  function setStatsCollapsed(collapsed) {
    if (!isMobileLayout()) desktopStatsCollapsed = collapsed;
    statsPanel.classList.toggle('collapsed', collapsed);
    btnToggleStats.setAttribute('aria-expanded', String(!collapsed));
  }

  function selectNode(worldId, id, { center = false, open = true, arm = false } = {}) {
    const world = Engine.getViewingWorld();
    if (worldId !== world.id || !nodeDef(id)) return;
    const scene = getViewingScene(world);
    if (!(scene.blocks[id] || id === originId(scene.layer) || (slotNodes.has(id) && scene.layer > 1))) return;
    if (id !== selectedId) worldActionResult.hidden = true;
    selectedId = id;
    armedTileId = arm ? id : null;
    if (open) openMobileInspector();
    const previousReveal = revealedTileId;
    revealedTileId = scene.blocks[id] && !canReachBlock(id, world, scene) ? id : null;
    if (!tileDomMap.has(id) || previousReveal !== revealedTileId) rebuildLayerScene(false, world, scene);
    else updateTilesMeta(world, scene);
    renderInspector(false);
    if (intelTab === 'chain') renderStatsPanel(false);
    if (center) centerOnNode(id);
  }

  function performAction(worldId, id, action) {
    if (Engine.getViewingWorld().id !== worldId) return;
    const result = Engine.act(worldId, id, action, action === 'upgrade' ? buyAmount : 1);
    if (Engine.getViewingWorld().id !== worldId) return;
    if (!result?.ok) {
      if (result?.reason) completeWorldCommand(result);
      return;
    }
    worldActionResult.hidden = true;
    if (action === 'upgrade') HB.TileVFX?.triggerPulse?.(id, 'stack', worldId);
    const tile = tileDomMap.get(id);
    if (tile && worldId === renderedWorldId) bounceTile(tile.el);
    if (!sceneDirty) updateTilesMeta();
    updateHud();
    renderInspector(false);
  }

  function createTileElement(worldId, id) {
    const def = nodeDef(id);
    const slotIdx = def.slotIdx;
    const isSlot = slotIdx != null;
    const isCiv = isSlot || !!HB.CIV_BLOCKS[id];
    const pos = getNodePos(id);

    const el = document.createElement('button');
    el.type = 'button';
    el.className = `tile ${isSlot ? 'civ-slot' : isCiv ? 'civ-origin' : ''}`;
    el.style.left = pos.left + 'px';
    el.style.top = pos.top + 'px';
    el.style.zIndex = String(10 + pos.gy + 10);
    el.dataset.id = id;
    el.dataset.worldId = worldId;
    if (isSlot) el.dataset.slot = String(slotIdx);
    el.dataset.era = isCiv ? '0' : String(def.era);

    const role = isCiv ? 'civ' : def.trait?.type || 'production';
    el.dataset.role = role;

    el.innerHTML = `
      <span class="tile-role">${isSlot ? '#' + slotIdx : roleMarks[role] || ''}</span>
      <span class="tile-badge"></span>
      <span class="tile-name">${isSlot ? '' : isCiv ? '文明汇流' : def.name}</span>
      <span class="tile-cost"></span>
      <span class="tile-bar"><span class="tile-bar-fill"></span></span>
      <span class="tile-lens"></span>
      <span class="tile-selection"></span>
    `;

    el.addEventListener('click', event => {
      const world = Engine.getViewingWorld();
      if (world.id !== worldId || performance.now() < suppressClickUntil) return;
      event.stopPropagation();
      const block = getViewingScene(world).blocks[id];
      const freeClick = id === 'b001' && block?.unlocked;
      const repeat = selectedId === id && armedTileId === id;
      const touch = event.pointerType === 'touch' || event.sourceCapabilities?.firesTouchEvents;
      const canArm = !!block && !freeClick && !touch && (event.pointerType === 'mouse' || !coarseQuery.matches);
      selectNode(worldId, id, { arm: canArm });
      if (freeClick) performAction(worldId, id, 'click');
      else if (canArm && repeat) performAction(worldId, id, block.unlocked ? 'upgrade' : 'build');
    });
    el.addEventListener('contextmenu', event => {
      event.preventDefault();
      event.stopPropagation();
      selectNode(worldId, id, { center: true });
    });
    el.addEventListener('mouseenter', event => {
      if (isTouchDevice() || worldId !== Engine.getViewingWorld().id) return;
      hoveredId = id;
      renderTooltipContent();
      moveTooltip(event);
    });
    el.addEventListener('mousemove', moveTooltip);
    el.addEventListener('mouseleave', () => {
      if (hoveredId !== id || worldId !== renderedWorldId) return;
      hoveredId = null;
      tooltipEl.classList.add('hidden');
    });

    blocksLayer.appendChild(el);
    tileDomMap.set(id, {
      el,
      isCiv,
      slotIdx,
      nameEl: el.querySelector('.tile-name'),
      barFill: el.querySelector('.tile-bar-fill'),
      badge: el.querySelector('.tile-badge'),
      costEl: el.querySelector('.tile-cost'),
      lensEl: el.querySelector('.tile-lens'),
      selectionEl: el.querySelector('.tile-selection'),
      lastBarPct: -1,
      cache: {}
    });
  }

  function moveTooltip(e) {
    if (!hoveredId || isTouchDevice()) return;
    if (e) {
      tooltipX = e.clientX;
      tooltipY = e.clientY;
    }
    const vRect = getViewportRect();
    let tx = tooltipX - vRect.left + 14;
    let ty = tooltipY - vRect.top - 64;
    if (tx + 220 > vRect.width) tx = tooltipX - vRect.left - 210;
    if (tx < 8) tx = 8;
    if (ty < 8) ty = tooltipY - vRect.top + 16;
    tooltipEl.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
  }

  function renderTooltipContent() {
    if (!hoveredId || isTouchDevice()) return;
    const rec = tileDomMap.get(hoveredId);
    const world = Engine.getViewingWorld();
    if (!rec || rec.el.dataset.worldId !== world.id) {
      hoveredId = null;
      tooltipEl.classList.add('hidden');
      return;
    }
    const block = getViewingScene(world).blocks[hoveredId];
    const title = rec.isCiv && rec.slotIdx == null ? '文明汇流' : nodeDef(hoveredId).name;
    const hint = rec.isCiv ? [rec.nameEl.textContent, rec.costEl.textContent].filter(Boolean).join(' · ') :
      hoveredId === 'b001' ? '点击免费产出' :
      armedTileId === hoveredId ? (block?.unlocked ? '再次左键升级' : '再次左键建造') : '左键选择 · 右键定位';
    tooltipEl.innerHTML = `<strong>${title}</strong><div class="tooltip-hint">${hint}</div>`;
    tooltipEl.classList.remove('hidden');
  }

  function bounceTile(el) {
    if (typeof el.animate === 'function') {
      el.animate(
        [{ transform: 'translateY(1px) scale(0.95)' }, { transform: '' }],
        { duration: 110, easing: 'ease-out' }
      );
      return;
    }
    el.classList.add('click-bounce');
    setTimeout(() => el.classList.remove('click-bounce'), 100);
  }

  function flashTile(worldId, id) {
    const rec = tileDomMap.get(id);
    if (!rec || rec.cache.hyper || Engine.getBlockCycle(id, undefined, worldId) < 0.8) return;
    rec.el.classList.add('produce-flash');
    setTimeout(() => rec.el.classList.remove('produce-flash'), 110);
  }

  function updateTileProgressOnly(scene) {
    const cam = cameras[scene.layer];
    const rect = getViewportRect();
    const scale = cam.scale;
    const minWX = -cam.x / scale - TILE_SIZE;
    const minWY = -cam.y / scale - TILE_SIZE;
    const maxWX = (rect.width - cam.x) / scale + TILE_SIZE;
    const maxWY = (rect.height - cam.y) / scale + TILE_SIZE;
    const steps = tileDomMap.size > 48 || scale < 0.8 ? 50 : 100;

    for (const [id, rec] of tileDomMap) {
      if (rec.isCiv || !scene.blocks[id]?.unlocked) continue;
      const pos = getNodePos(id);
      if (rect.width > 0 && rect.height > 0 && (pos.left > maxWX || pos.left + TILE_SIZE < minWX ||
          pos.top > maxWY || pos.top + TILE_SIZE < minWY)) continue;
      const progress = nodeDef(id).cycle === 0 ? 1 : scene.blocks[id].progress;
      setTileBar(rec, progress, steps);
    }
  }

  function setTileBar(rec, progress, steps = 100) {
    const value = Math.round(Math.max(0, Math.min(1, progress || 0)) * steps) / steps;
    if (value === rec.lastBarPct) return;
    rec.lastBarPct = value;
    rec.barFill.style.transform = `scaleX(${value})`;
  }

  function percent(value) {
    return Number(value.toFixed(2)) + '%';
  }

  function incomeShare(value) {
    return value > 0 && value < 0.1 ? '<0.1%' : value.toFixed(1) + '%';
  }

  function updateSlotTile(rec, slot, solidCount, unit, selected) {
    const status = slot?.status ?? 'hub';
    const unlocked = status !== 'empty';
    const weight = slot?.weight ?? solidCount / HB.SLOT_COORDS.length;
    const badge = slot ? percent(weight * 100) : `${solidCount}/${HB.SLOT_COORDS.length}`;
    const name = slot ? (slot.canOpen ? '可开启' : slotLabels[status]) : '文明汇流';
    const cost = !slot ? '固化进度' : status === 'empty' ? `${BN.format(slot.openCost)} ${unit}` :
      status === 'solid' ? '晶体碑' : `${BN.format(slot.localRate)}/s`;
    const signature = [status, badge, name, cost, selected].join('|');
    if (rec.cache.signature === signature) return false;
    const graphChanged = rec.cache.status !== status;
    rec.cache = { signature, status, unlocked, hyper: false, dim: false, tier: status === 'solid' ? 5 : 1 };
    rec.el.dataset.slotStatus = status;
    rec.el.classList.toggle('selected', selected);
    rec.el.classList.toggle('locked', !unlocked);
    rec.el.classList.toggle('unlocked', unlocked);
    rec.el.classList.toggle('affordable', !!slot?.canOpen);
    rec.el.setAttribute('aria-pressed', String(selected));
    rec.el.setAttribute('aria-label', `${slot ? '槽 #' + slot.slotIdx + ' · ' : ''}${name} · ${badge} · ${cost}`);
    rec.nameEl.textContent = name;
    rec.badge.textContent = status === 'empty' ? '' : badge;
    rec.costEl.textContent = cost;
    setTileBar(rec, weight);
    return graphChanged;
  }

  function updateTilesMeta(world = Engine.getViewingWorld(), scene = getViewingScene(world), refreshSlots = true) {
    if (world.id !== renderedWorldId) return;
    const selected = selectedId;

    const selectedDef = nodeDef(selected);
    const linked = new Set([selected, ...(selectedDef?.parents || []), ...(HB.CHILDREN[selected] || []),
      ...(synergyDependents.get(selected) || [])]);
    if (selectedDef?.trait?.type === 'synergy') linked.add(selectedDef.trait.target);
    const rates = lens === 'production' ? Engine.getLayerIncomeBreakdown(world.id).items : [];
    const mainShare = rates[0]?.pct || 0;
    const shares = new Map(rates.map(item => [item.id, item.pct]));
    const auras = new Map();
    if (lens === 'auras') {
      const { production, speed } = Engine.getLayerAuraBreakdown(world.id);
      for (const item of [...production, ...speed]) auras.set(item.id, item.current);
    }

    if (refreshSlots && world.layer > 1) slotDefs = Engine.getSlotDefs(world.id);
    const solidCount = slotDefs.filter(slot => slot.status === 'solid').length;
    const unit = HB.LAYERS[world.layer - 1].currencyUnit;
    let graphChanged = false;
    for (const [id, rec] of tileDomMap) {
      const isSelected = id === selected;
      if (rec.isCiv) {
        graphChanged = updateSlotTile(rec, slotDefs[rec.slotIdx], solidCount, unit, isSelected) || graphChanged;
        continue;
      }
      const def = nodeDef(id);
      const block = scene.blocks[id];
      if (!block) continue;
      const unlocked = block.unlocked;
      const yieldValue = unlocked ? Engine.getBlockYield(id, undefined, world.id) : Engine.getBlockUnlockCost(id, world.id);
      const affordable = !unlocked && canReachBlock(id, world, scene) && BN.gte(world.currency, yieldValue ?? ZERO);
      const tier = unlocked ? getTierForCount(block.count) : 0;
      const hyper = unlocked && def.cycle > 0 && Engine.getBlockCycle(id, undefined, world.id) < 0.45;
      const badge = unlocked && id !== 'b001' ? '×' + block.count : '';
      const cost = (unlocked ? '+' : '') + BN.format(yieldValue ?? ZERO);

      let emphasis = false;
      let dim = false;
      let mark = '';
      let share = 0;
      if (lens === 'standard') {
        dim = !!selected && !linked.has(id);
      } else if (lens === 'auras') {
        const isAura = def.trait?.type === 'global_mult' || def.trait?.type === 'global_speed';
        emphasis = isAura && unlocked;
        dim = !isAura;
        if (isAura) mark = unlocked ? '+' + percent((auras.get(id) || 0) * 100) : '未建';
      } else if (lens === 'production') {
        share = shares.get(id) || 0;
        emphasis = share > 0 && share >= mainShare * 0.15;
        dim = !emphasis;
        if (unlocked) mark = incomeShare(share);
      } else {
        const next = unlocked ? levelMilestones.find(level => level > block.level) : null;
        const closeMilestone = next != null && next - block.level <= 3;
        emphasis = affordable || closeMilestone;
        dim = !emphasis;
        if (affordable) mark = '可建造';
        else if (closeMilestone) mark = 'Lv.' + next + ' · 差' + (next - block.level);
      }
      const selection = isSelected ? (id === armedTileId ?
        '已选中 · 再点' + (unlocked ? '升级' : '建造') : '已选中') : '';
      const signature = [lens, isSelected, unlocked, affordable, tier, hyper, badge, cost, emphasis, dim, mark, share, selection].join('|');
      if (rec.cache.signature === signature) continue;
      const dimmed = dim && !isSelected;
      graphChanged ||= rec.cache.unlocked !== unlocked || rec.cache.tier !== tier ||
        rec.cache.hyper !== hyper || rec.cache.dim !== dimmed;
      rec.cache = { signature, unlocked, tier, hyper, dim: dimmed };
      rec.el.classList.toggle('selected', isSelected);
      rec.el.classList.toggle('locked', !unlocked);
      rec.el.classList.toggle('unlocked', unlocked);
      rec.el.classList.toggle('affordable', affordable);
      rec.el.classList.toggle('lens-dim', rec.cache.dim);
      rec.el.classList.toggle('lens-highlight', emphasis);
      rec.el.setAttribute('aria-pressed', String(isSelected));
      rec.el.dataset.tier = tier;
      rec.el.style.setProperty('--share', (Math.sqrt(share / 100) * 75).toFixed(1) + '%');
      rec.badge.textContent = badge;
      rec.costEl.textContent = cost;
      rec.lensEl.textContent = mark;
      rec.selectionEl.textContent = selection;
    }
    if (hoveredId) renderTooltipContent();
    if (graphChanged) HB.TileVFX?.invalidateGraph?.();
  }

  function drawIncomeChart(history, accentColor) {
    const w = chartCanvas.width;
    const h = chartCanvas.height;
    chartCtx.clearRect(0, 0, w, h);

    chartCtx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    chartCtx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const gy = (h / 4) * i;
      chartCtx.beginPath();
      chartCtx.moveTo(0, gy);
      chartCtx.lineTo(w, gy);
      chartCtx.stroke();
    }

    if (!history || history.length === 0) {
      chartPeakEl.textContent = '采样中...';
      return;
    }

    let minLog = Infinity;
    let maxLog = -Infinity;
    let peakRate = BN.from(0);
    for (let i = 0; i < history.length; i++) {
      const pt = history[i];
      if (pt.logVal < minLog) minLog = pt.logVal;
      if (pt.logVal > maxLog) maxLog = pt.logVal;
      if (BN.gt(pt.rate, peakRate)) peakRate = pt.rate;
    }
    chartPeakEl.textContent = `峰值 ${BN.format(peakRate)}/s`;

    const span = Math.max(0.5, maxLog - minLog);
    const baseMin = maxLog - span * 1.1;
    const topMax = maxLog + span * 0.12;
    const range = Math.max(0.5, topMax - baseMin);

    const pts = [];
    for (let idx = 0; idx < history.length; idx++) {
      const pt = history[idx];
      const x = history.length === 1 ? w : (idx / (history.length - 1)) * (w - 4) + 2;
      const norm = (pt.logVal - baseMin) / range;
      const y = h - 6 - Math.max(0, Math.min(1, norm)) * (h - 14);
      pts.push({ x, y });
    }

    chartCtx.beginPath();
    chartCtx.moveTo(pts[0].x, h);
    for (let i = 0; i < pts.length; i++) chartCtx.lineTo(pts[i].x, pts[i].y);
    chartCtx.lineTo(pts[pts.length - 1].x, h);
    chartCtx.closePath();
    chartCtx.fillStyle = '#4EA87E20';
    chartCtx.fill();

    chartCtx.beginPath();
    chartCtx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      chartCtx.lineTo(pts[i].x, pts[i].y);
    }
    chartCtx.strokeStyle = accentColor;
    chartCtx.lineWidth = 2;
    chartCtx.stroke();

    const last = pts[pts.length - 1];
    chartCtx.beginPath();
    chartCtx.arc(last.x, last.y, 3, 0, Math.PI * 2);
    chartCtx.fillStyle = '#fff';
    chartCtx.fill();
  }

  // Pooled ranking DOM nodes (zero innerHTML churn per second)
  const RANK_POOL_SIZE = 15;
  const rankPool = [];
  let rankEmptyEl = null;

  function initRankingPool() {
    rankingEl.innerHTML = '';
    for (let i = 0; i < RANK_POOL_SIZE; i++) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'rank-item';
      item.style.display = 'none';
      item.innerHTML = `
        <div class="rank-fill"></div>
        <div class="rank-row">
          <span class="rank-name"></span>
          <span class="rank-val"></span>
        </div>
        <div class="rank-sub">
          <span class="rank-sub-left"></span>
          <span class="rank-sub-right"></span>
        </div>
      `;
      rankingEl.appendChild(item);
      rankPool.push({
        el: item,
        fill: item.querySelector('.rank-fill'),
        name: item.querySelector('.rank-name'),
        val: item.querySelector('.rank-val'),
        subLeft: item.querySelector('.rank-sub-left'),
        subRight: item.querySelector('.rank-sub-right')
      });
    }
    rankEmptyEl = document.createElement('div');
    rankEmptyEl.className = 'rank-empty';
    rankEmptyEl.style.display = 'none';
    rankingEl.appendChild(rankEmptyEl);
  }

  // Event delegation once on ranking container
  rankingEl.addEventListener('click', (e) => {
    const item = e.target.closest('.rank-item');
    if (!item) return;
    const targetId = item.dataset.id;
    if (!targetId) return;
    selectNode(item.dataset.worldId, targetId, { center: true });
  });

  function jumpRow(worldId, id, description, value, tone = '') {
    const def = nodeDef(id);
    return `<button class="jump-row ${tone}" data-jump="${id}" data-world-id="${worldId}"><span><strong>${def.name}</strong><small>${description}</small></span><span class="jump-value">${value} <b>↗</b></span></button>`;
  }

  function renderAuraDetails(worldId) {
    const { production, speed, nearest, speedPool, milestoneCount, milestonePercent } = Engine.getLayerAuraBreakdown(worldId);
    const buildRows = (items, isSpeed) => items.map(item => {
      const current = '+' + percent(item.current * 100);
      const next = '+' + percent(item.delta * 100);
      const note = item.unlocked ? (isSpeed ? `扩建 ${item.expansions} 次 · 速度池贡献` :
        `扩建 ${item.expansions} 次 · 下次扩建 ${next}`) : `未建造 · 建成 ${next}`;
      return jumpRow(worldId, item.id, note, current, item.unlocked ? (isSpeed ? 'clay' : 'green') : 'is-planned');
    }).join('') || '<p class="empty-note">本层无此类光环</p>';
    return `
      <section class="intel-section"><h2>产出光环</h2>${buildRows(production, false)}</section>
      <section class="intel-section"><h2>速度光环</h2>
        <div class="gauge-caption"><span>速度池</span><strong>${speedPool.toFixed(2)}× / 3.00×</strong></div>
        <div class="speed-gauge" role="meter" aria-label="速度光环倍率" aria-valuemin="1" aria-valuemax="3" aria-valuenow="${speedPool}">
          <span style="width:${(speedPool - 1) * 50}%"></span>
        </div><div class="gauge-ticks"><span>1.00×</span><span>2.00×</span><span>3.00×</span></div>
        ${buildRows(speed, true)}
      </section>
      <section class="intel-section"><h2>里程碑底蕴</h2>
        <div class="gauge-caption"><span>已达 ${milestoneCount} 项</span><strong class="green">全层 +${milestonePercent}%</strong></div>
        ${nearest ? jumpRow(worldId, nearest.id, '距下一档最近', `Lv.${nearest.level} · 差 ${nearest.remaining} 级`) :
          '<p class="empty-note">当前无待达成等级里程碑</p>'}
      </section>`;
  }

  function chainRows(scene, id, upstream, deep) {
    const rows = [];
    const queue = [id];
    const visited = new Set([id]);
    for (const entry of queue) {
      const links = upstream ? nodeDef(entry)?.parents : HB.CHILDREN[entry];
      for (const link of links || []) {
        const source = upstream ? link : entry;
        const target = upstream ? entry : link;
        if (!scene.blocks[link] && link !== originId(scene.layer)) continue;
        const delta = '+' + percent(Engine.getChainEdgePercent?.(source, target, scene.worldId) ?? 0);
        const direction = upstream ? '供给 ' : '来自 ';
        const status = scene.blocks[link]?.unlocked ? '' : scene.blocks[link] ? ' · 未建' : ' · 十槽汇流';
        rows.push(jumpRow(scene.worldId, link, direction + nodeDef(entry).name + status, delta, upstream ? 'blue' : 'green'));
        if (deep && !visited.has(link)) {
          visited.add(link);
          queue.push(link);
        }
      }
    }
    return rows.join('') || '<p class="empty-note">无</p>';
  }

  function synergyRows(scene, id) {
    const def = nodeDef(id);
    const links = [];
    if (def?.trait?.type === 'synergy') links.push({ source: def.trait.target, target: id });
    for (const target of synergyDependents.get(id) || []) links.push({ source: id, target });
    return links.filter(({ source, target }) => scene.blocks[source] && scene.blocks[target]).map(({ source, target }) => {
      const count = Engine.getBlockYieldBreakdown(source, scene.worldId)?.effCount ?? scene.blocks[source].count;
      const delta = count * nodeDef(target).trait.perCount;
      return jumpRow(scene.worldId, source === id ? target : source, source === id ? '联动受惠' : '联动来源', '+' + percent(delta * 100), 'gold');
    }).join('');
  }

  function renderChain(scene, id, deep) {
    const synergy = synergyRows(scene, id);
    return `<section class="intel-section"><h2>上游供给</h2>${chainRows(scene, id, true, deep)}</section>
      <section class="intel-section"><h2>下游受惠</h2>${chainRows(scene, id, false, deep)}</section>
      ${synergy ? `<section class="intel-section"><h2>方块联动</h2>${synergy}</section>` : ''}`;
  }

  function setPanelMarkup(element, markup) {
    if (element.renderedMarkup !== markup) {
      element.renderedMarkup = markup;
      element.innerHTML = markup;
    }
  }

  function renderStatsPanel(force) {
    if (!force && statsPanel.classList.contains('collapsed')) return;
    if (rankPool.length === 0) initRankingPool();

    const world = Engine.getViewingWorld();
    if (world.id !== renderedWorldId) return;
    const scene = getViewingScene(world);
    const lDef = HB.LAYERS[scene.layer - 1];
    statsLayerTag.textContent = `${lDef.code} ${lDef.shortName} #${world.ordinal}`;
    if (intelTab === 'auras') {
      setPanelMarkup(intelAuras, renderAuraDetails(world.id));
      return;
    }
    if (intelTab === 'chain') {
      const id = selectedId;
      setPanelMarkup(intelChain, slotNodes.has(id)
        ? '<p class="chain-rule">子文明槽汇入本层文明汇流点。固化十槽后可建造本层首栋主线建筑。</p>'
        : `<p class="chain-rule">每多 1 座上游建筑，直接下游产出 +12%。上游每 5 级再 +4%。多路输入相加。</p>
          <div class="chain-subject">${nodeDef(id).name}</div>${renderChain(scene, id, true)}`);
      return;
    }
    const data = Engine.getLayerIncomeBreakdown(world.id);

    statRateEl.textContent = `${BN.format(data.totalRate)}/s`;
    statPerMinEl.textContent = `${BN.format(data.perMin)}/m`;
    statRunEarnedEl.textContent = `${BN.format(data.runEarned)} ${lDef.currencyUnit}`;
    statMultEl.textContent = `×${BN.format(data.mods.prodMult)}`;
    const compPart = BN.gt(data.mods.compressedBoost, BN.from(1))
      ? ` · 压缩 ×${BN.format(data.mods.compressedBoost)}`
      : '';
    statMultDetailEl.textContent = `光环 ×${BN.format(data.mods.auraMult)} · 底蕴 ×${BN.format(data.mods.msLayerMult)}(${data.mods.totalMilestones}项)${compPart} · 速度 ${formatSpeed(data.mods.speedMult)}`;

    drawIncomeChart(data.history ?? [], '#4EA87E');

    if (data.items.length === 0) {
      for (let i = 0; i < RANK_POOL_SIZE; i++) rankPool[i].el.style.display = 'none';
      rankEmptyEl.textContent = scene.layer === 1 ? '点击【手动点击】积攒点数，建造【伐木】' : '开启子文明槽，或推进当前活体槽';
      rankEmptyEl.style.display = '';
      return;
    }

    const count = Math.min(RANK_POOL_SIZE, data.items.length);
    for (let i = 0; i < RANK_POOL_SIZE; i++) {
      const slot = rankPool[i];
      if (i < count) {
        const it = data.items[i];
        slot.el.style.display = '';
        slot.el.dataset.id = it.id;
        slot.el.dataset.worldId = world.id;
        slot.el.disabled = !nodeDef(it.id) || !(scene.blocks[it.id] || tileDomMap.has(it.id));
        slot.fill.style.transform = `scaleX(${(Math.max(0, Math.min(100, it.pct)) / 100).toFixed(3)})`;
        slot.name.textContent = it.name;
        slot.val.textContent = `${it.pct.toFixed(1)}%`;
        slot.subLeft.textContent = it.isCiv || slotNodes.has(it.id) ? '子文明供币' : `×${it.count} · Lv.${it.level}`;
        slot.subRight.textContent = `+${BN.format(it.rate)}/s`;
      } else {
        slot.el.style.display = 'none';
      }
    }

    if (data.items.length > RANK_POOL_SIZE) {
      rankEmptyEl.textContent = `另有 ${data.items.length - RANK_POOL_SIZE} 条低占比产线运行中`;
      rankEmptyEl.style.display = '';
    } else {
      rankEmptyEl.style.display = 'none';
    }
  }

  // ==================== HUD & NAVIGATION ====================
  function worldLabel(world) {
    return world ? `L${world.layer} ${HB.LAYERS[world.layer - 1].shortName} #${world.ordinal}` : '—';
  }

  function renderWorldNavigation(world) {
    const { rootId, runningWorldId } = Engine.getState();
    const root = Engine.getWorld(rootId);
    const running = Engine.getWorld(runningWorldId);
    const crumbs = Engine.getBreadcrumb(world.id);
    const availableLayers = new Set();
    for (let node = root; node;) {
      availableLayers.add(node.layer);
      const childId = node.slots?.liveIds.find(Boolean);
      node = childId ? Engine.getWorld(childId) : null;
    }
    setPanelMarkup(layerTabsEl, HB.LAYERS.map(layer => {
      const active = world.layer === layer.id;
      const unlocked = active || availableLayers.has(layer.id);
      return `<button class="layer-tab ${active ? 'active' : ''}" data-layer="${layer.id}" aria-pressed="${active}" ${unlocked ? '' : 'disabled'}>
        <span class="layer-code">${layer.code}</span><strong>${layer.shortName}</strong>
        ${running?.layer === layer.id ? '<span class="running-dot" title="运行目标位于本维度"></span>' : unlocked ? '' : '<small>锁定</small>'}
      </button>`;
    }).join(''));
    setPanelMarkup(breadcrumbEl, `<span class="world-nav-label">正在浏览</span>${crumbs.map((crumb, i) => {
      const label = `L${crumb.layer} #${crumb.ordinal}${crumb.slotIdx == null ? '' : ' · 槽 #' + crumb.slotIdx}`;
      const segment = crumb.worldId === world.id
        ? `<span class="world-crumb current" aria-current="location">${label}</span>`
        : `<button class="world-crumb" data-world-id="${crumb.worldId}" type="button">${label}</button>`;
      return (i ? '<span class="crumb-divider" aria-hidden="true">›</span>' : '') + segment;
    }).join('')}`);
    setPanelMarkup(runningWorldEl, `<span class="running-dot" aria-hidden="true"></span><span>后台运行 <strong>${worldLabel(running)}</strong></span>`);
    runningWorldEl.title = '后台运行世界 · ' + (runningWorldId ?? '—');
  }

  layerTabsEl.addEventListener('click', event => {
    const button = event.target.closest('[data-layer]');
    if (button && !button.disabled) completeWorldCommand(Engine.switchRootLayer(Number(button.dataset.layer)));
  });

  breadcrumbEl.addEventListener('click', event => {
    const button = event.target.closest('button[data-world-id]');
    if (!button) return;
    const worldId = button.dataset.worldId;
    const result = Engine.getViewingWorld().parentId === worldId ? Engine.exitToParent() : Engine.selectWorld(worldId);
    completeWorldCommand(result);
  });

  function renderEraNav(world) {
    const eras = HB.ERAS.filter(e => e.layer === world.layer);
    const matrix = world.layer > 1 ? `<button class="era-pill" data-focus="${originId(world.layer)}">文明汇流</button>` : '';
    eraNavEl.innerHTML = matrix + eras.map(e =>
      `<button class="era-pill" data-focus="${e.focusId}">${e.zoneTitle}</button>`
    ).join('');
    for (const button of eraNavEl.querySelectorAll('[data-focus]')) {
      button.addEventListener('click', () => {
        if (Engine.getViewingWorld().id !== world.id) return;
        const id = button.dataset.focus;
        if (tileDomMap.has(id)) selectNode(world.id, id, { center: true, open: false });
        else centerOnNode(id);
      });
    }
  }

  function updateHud(world = Engine.getViewingWorld(), scene = getViewingScene(world)) {
    const lDef = HB.LAYERS[scene.layer - 1];
    const count = Engine.getDiscoveredCount();
    discoveredEl.textContent = count;
    const penetration = Engine.getPenetrationSummary(scene.layer);
    layerBuffBadge.textContent = `穿透 ×${penetration.mult.toFixed(2)}`;
    penetrationBadge.textContent = `穿透 ×${penetration.mult.toFixed(2)}`;
    penetrationBadge.title = '查看 L2–L4 穿透明细';
    renderWorldNavigation(world);
    renderWallet(world);
    btnCollapse.dataset.worldId = world.id;

    const isChild = world.parentId !== null;
    const solid = isChild ? Engine.canSolidify(world.id) : null;
    const ready = isChild ? solid.ok : scene.canCollapse;
    const pct = isChild
      ? (BN.isZero(solid.threshold) ? 0 : Math.floor(Math.min(1, BN.toNumber(BN.div(solid.localRate, solid.threshold))) * 100))
      : lDef.collapseTarget ? Math.floor(Engine.getCollapseProgress(world.id) * 100) : 0;
    btnCollapse.disabled = !ready;
    btnCollapse.classList.toggle('ready', !!ready);
    btnCollapseLabel.textContent = isChild ? '固化' : lDef.collapseTarget ? lDef.collapseName : '永恒创世';
    const complete = !isChild && !lDef.collapseTarget && scene.blocks.b108?.unlocked;
    collapsePct.textContent = complete ? '100%' : !lDef.collapseTarget ? '终层' :
      ready ? (isChild ? '可固化' : '可坍缩') : `${pct}%`;
    btnCollapse.style.setProperty('--collapse-progress', (complete ? 100 : pct) + '%');
    btnCollapse.title = isChild ? '达成终章与本地秒产门槛后可固化' : '达成终章与本层能量阈值后可升维';
  }

  function renderWallet(world) {
    const layer = HB.LAYERS[world.layer - 1];
    wallet.caption.textContent = layer.currencyName + '余额';
    wallet.layer.textContent = layer.code + ' · #' + world.ordinal;
    wallet.balance.textContent = BN.format(world.currency);
    wallet.unit.textContent = layer.currencyUnit;
    wallet.rate.textContent = BN.format(world.ratePerSec) + '/s';
  }

  function actionButton(action, primary) {
    return `<button id="insp-${action === 'build' ? 'unlock' : action}" data-action="${action}" class="purchase-btn ${primary ? 'btn-primary' : 'btn-secondary'}">
      <span class="purchase-head"><strong data-action-label></strong><span data-action-cost class="cost-tag"></span></span>
      <span class="purchase-meta"><span data-action-balance></span><span data-action-preview class="green"></span></span>
      <span class="purchase-track" hidden><span></span></span>
    </button>`;
  }

  function buyControlsHtml() {
    return `<div class="seg-group inspector-buy" data-buy-controls aria-label="操作台升级倍率">
      ${Object.keys(BUY_AMOUNT_META).map(key => `<button class="seg-btn" data-amt="${key}"></button>`).join('')}
    </div>`;
  }

  function inspectorHeading(def, description) {
    return `<div class="insp-header"><span class="insp-icon">${def.id.toUpperCase().replace('CIV_', '')}</span>
      <div><h1 class="insp-title">${def.name}</h1><div class="insp-sub">${description}</div></div></div>`;
  }

  function statBox(label, value, tone = '', id = '') {
    return `<div class="stat-box"><div class="stat-label">${label}</div><strong class="stat-val ${tone}" ${id ? `id="${id}"` : ''}>${value}</strong></div>`;
  }

  const autoGrantLabels = {
    auto_click: '自动点击', auto_upgrade: '自动升级', auto_expand: '自动扩建',
    auto_unlock: '自动拓荒', hyper_boost: '超速推进', auto_solidify: '自动固化'
  };

  function worldButton(label, command, worldId, value = '', options = {}) {
    return `<button type="button" class="btn ${options.primary ? 'btn-primary' : 'btn-secondary'}"
      data-world-command="${command}" data-world-id="${worldId}" data-value="${value}"
      ${options.disabled ? 'disabled' : ''}>${label}</button>`;
  }

  function automationCard(world, profile, contextId) {
    const grants = world?.auto?.grants ?? profile.grants;
    const stage = world?.auto?.stage ?? profile.stage;
    const granted = Object.entries(autoGrantLabels).filter(([key]) => grants[key]).map(([, label]) => label);
    const authorized = !!world?.auto?.authorized;
    return `<section class="insp-card automation-card">
      <h2>阶段 ${stage} · 自动化特权</h2>
      <div class="world-grants">${granted.map(label => `<span class="ms-chip done">${label}</span>`).join('') ||
        '<span class="empty-note">手动推进</span>'}</div>
      ${profile.speedBoostMult > 1 || profile.freeLevel || profile.freeCount ?
        `<p class="formula">阶段提速 ${formatSpeed(profile.speedBoostMult)} · 初始等级 +${profile.freeLevel} · 初始扩建 +${profile.freeCount}</p>` : ''}
      ${grants.auto_unlock ? `<p class="empty-note">授权后按预算自动建造可达建筑，并为拓荒保留资金。</p>
        ${world ? `<label class="world-auto-switch"><input type="checkbox" data-auto-world="${world.id}"
          data-world-id="${contextId}" ${authorized ? 'checked' : ''}>授权自动拓荒</label>` :
          '<p class="empty-note">开启槽位后可授权</p>'}` : ''}
    </section>`;
  }

  function getSlotOpenHint(slot, world) {
    if (slot.canOpen) return '';
    if (slotDefs.some(entry => entry.status === 'live' || entry.status === 'ready')) return '先固化当前活体槽';
    if (BN.lt(world.currency, slot.openCost)) return '父世界余额不足';
    return '当前无法开启此槽';
  }

  function renderSlotInspector(world, slot, child, profile, check) {
    const idx = slot.slotIdx;
    const live = !!child;
    const solid = slot.status === 'solid';
    const lDef = HB.LAYERS[world.layer - 1];
    const childUnit = HB.LAYERS[world.layer - 2].currencyUnit;
    const running = child?.id === Engine.getState().runningWorldId;
    const hasLiveChild = child?.slots?.liveIds.some(Boolean);
    const controls = live
      ? worldButton('进入内部', 'enter', world.id, idx) +
        (!hasLiveChild || running ? worldButton(running ? '正在运行推进' : '设为运行目标', 'run', world.id, child.id, {
          disabled: running
        }) : '') + (slot.status === 'ready' ? worldButton('固化', 'solidify', world.id, child.id, { primary: true }) : '')
      : !solid ? worldButton('开启子槽', 'create', world.id, idx, { primary: true, disabled: !slot.canOpen }) : '';
    const detail = live ? `<div class="stat-grid">
      ${statBox('临时权重', '', 'green', 'insp-slot-weight')}
      ${statBox('本地秒产 · ' + childUnit, '', 'green', 'insp-slot-rate')}
      ${statBox('固化门槛 · ' + childUnit, BN.format(slot.threshold) + '/s')}
      </div>${slot.status === 'ready' ? '<p class="trait-box">可固化为永久晶体，锁定 100% 供币权重。</p>' :
        `<p class="empty-note">${worldActionReasons[check?.reason] || '推进终章并达到本地秒产门槛'}</p>`}` :
      solid ? `<div class="stat-grid">${statBox('永久权重', '100%', 'green')}</div><p class="trait-box">晶体碑持续向父世界供币，并计入全维度穿透。</p>` :
        `<div class="stat-grid">${statBox('开启费用', BN.format(slot.openCost) + ' ' + lDef.currencyUnit)}</div>
        <p class="empty-note">${getSlotOpenHint(slot, world)}</p>`;
    return `<section class="insp-card slot-card" data-slot-status="${slot.status}">
      ${inspectorHeading(slotNodes.get(`slot_${idx}`), `${child ? worldLabel(child) : 'L' + (world.layer - 1)} · ${slotLabels[slot.status]}`)}
      ${detail}${controls ? `<div class="action-stack">${controls}</div>` : ''}
      </section>${!solid ? automationCard(child, profile, world.id) : ''}`;
  }

  function renderHubInspector(world) {
    const count = slotDefs.filter(slot => slot.status === 'solid').length;
    const first = HB.BLOCKS_BY_LAYER[world.layer][0];
    return `<section class="insp-card slot-card">
      ${inspectorHeading({ id: 'civ_l' + (world.layer - 1), name: '文明汇流' }, worldLabel(world))}
      <div class="stat-grid">${statBox('直属晶体', `${count} / ${HB.SLOT_COORDS.length}`, 'green')}</div>
      <p class="trait-box">${count === HB.SLOT_COORDS.length ? `「${first.name}」已开放建造。` :
        `固化全部直属子文明后，即可建造「${first.name}」。`}</p>
    </section>`;
  }

  function renderNormalInspector(world, scene, def, block, detail) {
    const id = def.id;
    const era = HB.ERAS[def.era - 1];
    const y = block.unlocked ? Engine.getBlockYield(id, undefined, world.id) : ZERO;
    const cycle = block.unlocked ? Engine.getBlockCycle(id, undefined, world.id) : 0;
    const rate = block.unlocked
      ? Engine.getLayerIncomeBreakdown(world.id).items.find(item => item.id === id)?.rate ?? ZERO : ZERO;
    const isOrigin = id === 'b001';
    const effCount = detail?.effCount ?? block.count;
    const effLevel = detail?.effLevel ?? block.level;
    const status = block.unlocked ? `×${effCount} · Lv.${effLevel}` : '待建造';
    const formula = detail && `上游 ×${detail.parent.toFixed(2)} · 自身里程碑 ×${detail.milestone.toFixed(2)} · 联动 ×${detail.synergy.toFixed(2)} · 特性期望 ×${detail.trait.toFixed(2)} · 全层 ×${BN.format(detail.production)} · 速度 ${formatSpeed(detail.speed)}`;
    const levelMarks = levelMilestones.map(level => [`Lv.${level}`, effLevel >= level]);
    const milestones = [...[2, 3, 5].map(count => [`×${count}`, effCount >= count]), ...levelMarks]
      .map(([label, done]) => `<span class="ms-chip ${done ? 'done' : ''}">${label}</span>`).join('');
    const controls = block.unlocked ?
      `${isOrigin ? `<button class="btn-secondary free-action" data-action="click"><strong>手动点击</strong><span>+${BN.format(y)} / 次</span></button>` : ''}
        ${buyControlsHtml()}${actionButton('upgrade', true)}${isOrigin ? '' : actionButton('expand', false)}` :
      actionButton('build', true);
    return `<section class="insp-card">${inspectorHeading(def, era.name + ' · ' + status)}
      ${block.unlocked ? `<div class="stat-grid">
        ${statBox(cycle ? '周期产出 · ' + cycle.toFixed(2) + 's' : '单次点击', BN.format(y))}
        ${statBox('净秒产', BN.format(rate) + '/s', 'green')}
      </div>${formula ? `<p class="formula" aria-label="倍率构成">${formula}</p>` : ''}` : ''}
      ${def.trait?.label ? `<div class="trait-box">${def.trait.label}</div>` : ''}
      <div class="action-stack">${controls}</div>
      ${block.unlocked ? `<div class="milestone-row" aria-label="方块里程碑">${milestones}</div>` : ''}
      </section><section class="insp-card inspector-chain">${renderChain(scene, id, false)}</section>`;
  }

  let actionRefs = [];
  let previewCache = new Map();

  function renderInspector(force = false) {
    const world = Engine.getViewingWorld();
    if (world.id !== renderedWorldId) return;
    const scene = getViewingScene(world);
    const id = selectedId;
    const def = nodeDef(id);
    const block = scene.blocks[id];
    const slot = slotDefs[def?.slotIdx];
    const child = slot?.worldId ? Engine.getWorld(slot.worldId) : null;
    const check = child ? Engine.canSolidify(child.id) : null;
    const activeId = Engine.getState().runningWorldId;
    const profile = HB.WorldAuto.computeAutoProfile(
      slot ? child ?? { layer: world.layer - 1, slotIdx: slot.slotIdx } : world,
      slot ? world : Engine.getWorld(world.parentId), Engine.getState()
    );
    const detail = block ? Engine.getBlockYieldBreakdown(id, world.id) : null;
    const links = [...(def?.parents || []), ...(HB.CHILDREN[id] || []), ...(synergyDependents.get(id) || []),
      ...(def?.trait?.type === 'synergy' ? [def.trait.target] : [])];
    const signature = [
      world.id, id, block?.unlocked, block?.level, block?.count, detail?.effLevel, detail?.effCount,
      detail?.parent, detail?.synergy, detail?.speed, detail ? BN.format(detail.production) : '',
      slot?.status, slot?.canOpen, child?.id, child?.slots?.liveIds.some(Boolean),
      check?.reason, slot?.status === 'empty' ? getSlotOpenHint(slot, world) : '',
      activeId, profile.stage, profile.speedBoostMult, profile.freeLevel, profile.freeCount,
      (child ?? world).auto?.stage, (child ?? world).auto?.authorized,
      ...Object.keys(autoGrantLabels).map(key => (child ?? world).auto?.grants?.[key]),
      ...slotDefs.map(entry => entry.status),
      ...links.map(link => {
        const entry = scene.blocks[link];
        return entry ? `${entry.unlocked}/${entry.count}/${entry.level}` : '';
      })
    ].join('|');
    if (force || signature !== lastInspectorSig) {
      if (!lastInspectorSig.startsWith(world.id + '|' + id + '|')) inspectorEl.scrollTop = 0;
      lastInspectorSig = signature;
      previewCache.clear();
      const body = slot ? renderSlotInspector(world, slot, child, profile, check) :
        block ? renderNormalInspector(world, scene, def, block, detail) : renderHubInspector(world);
      const running = !world.slots?.liveIds?.some(Boolean) && activeId !== world.id
        ? worldButton('设本世界为运行目标', 'run', world.id, world.id) : '';
      inspectorEl.innerHTML = `${body}
        ${!slot ? automationCard(world, profile, world.id) : ''}
        ${running ? `<section class="insp-card world-run-card">${running}</section>` : ''}
        <section class="insp-card" id="penetration-details" tabindex="-1"></section>`;
      for (const button of inspectorEl.querySelectorAll('[data-action]')) {
        button.dataset.worldId = world.id;
        button.dataset.blockId = id;
      }
      actionRefs = [...inspectorEl.querySelectorAll('.purchase-btn')].map(button => ({
        button,
        action: button.dataset.action,
        label: button.querySelector('[data-action-label]'),
        cost: button.querySelector('[data-action-cost]'),
        balance: button.querySelector('[data-action-balance]'),
        preview: button.querySelector('[data-action-preview]'),
        track: button.querySelector('.purchase-track')
      }));
      syncBuyAmountButtons();
    }
    if (child) {
      inspectorEl.querySelector('#insp-slot-weight').textContent = percent(slot.weight * 100);
      inspectorEl.querySelector('#insp-slot-rate').textContent = BN.format(slot.localRate) + '/s';
    }
    renderPenetrationDetails(scene.layer);
    updateInspectorDynamic(world, scene);
  }

  function renderPenetrationDetails(layer) {
    const card = document.getElementById('penetration-details');
    const rows = HB.LAYERS.slice(1).map(target => {
      const summary = Engine.getPenetrationSummary(target.id);
      const sources = summary.bySource.map(source => `<div class="penetration-source">
        <span>L${source.sourceLayer} · 晶体 ${source.solidCount} · 活体权重 ${Number(source.liveWeight.toFixed(3))}</span>
        <strong>+${percent((source.mult - 1) * 100)}</strong></div>`).join('');
      return `<div class="penetration-target${layer === target.id ? ' current' : ''}">
        <div class="penetration-heading"><strong>${target.code} ${target.shortName}</strong><strong>×${summary.mult.toFixed(3)}</strong></div>
        ${sources}</div>`;
    }).join('');
    setPanelMarkup(card, '<h2>全维度穿透增幅</h2>' + rows);
  }

  function getActionQuote(world, scene, id, action) {
    const block = scene.blocks[id];
    if (action === 'build') {
      return {
        label: '建造', cost: Engine.getBlockUnlockCost(id, world.id) ?? ZERO,
        ready: canReachBlock(id, world, scene), reason: '前置方块或直属十槽固化尚未完成'
      };
    }
    if (action === 'expand') {
      const cost = Engine.getExpandCost(id, world.id);
      const ready = cost != null && block.count < Number.MAX_SAFE_INTEGER;
      return { label: ready ? `扩建 · ×${block.count} → ×${block.count + 1}` : '扩建', cost: cost ?? ZERO, ready, reason: '已达扩建上限' };
    }
    const quote = Engine.getUpgradeCost(id, buyAmount, world.id);
    const next = buyAmount === 'max' && !quote.count ? Engine.getUpgradeCost(id, 1, world.id) : quote;
    const label = next.targetLevel ? `升级 · 直达 Lv.${next.targetLevel}` : `升级 · +${next.count} 级`;
    return { label, cost: next.cost, ready: next.count > 0, levels: next.count, reason: '已达等级上限' };
  }

  function previewText(worldId, id, action, quote) {
    if (quote.preview) return quote.preview;
    const key = action + ':' + (quote.levels || 1);
    if (previewCache.has(key)) return previewCache.get(key);
    const preview = Engine.getPurchasePreview(id, action, quote.levels, worldId);
    if (!preview) return '';
    const fragments = [];
    if (BN.gt(preview.rate, BN.from(0))) fragments.push('+' + BN.format(preview.rate) + '/s');
    else if (preview.perClick) fragments.push('+' + BN.format(preview.perClick) + '/次');
    if (preview.auraPoints > 0) fragments.push('全层产环 +' + percent(preview.auraPoints));
    if (preview.speed > 0) fragments.push('全层速度 +' + preview.speed.toFixed(2) + '×');
    if (preview.milestonePoints > 0) fragments.push('全层底蕴 +' + percent(preview.milestonePoints));
    const value = fragments.join(' · ') || '秒产 +0/s';
    previewCache.set(key, value);
    return value;
  }

  function updateInspectorDynamic(world = Engine.getViewingWorld(), scene = getViewingScene(world)) {
    if (!actionRefs.length || actionRefs[0].button.dataset.worldId !== world.id) return;
    const id = actionRefs[0].button.dataset.blockId;
    if (!scene.blocks[id]) return;
    const currency = HB.LAYERS[world.layer - 1].currencyUnit;
    const rate = world.ratePerSec;

    for (const ref of actionRefs) {
      const quote = getActionQuote(world, scene, id, ref.action);
      const affordable = BN.gte(world.currency, quote.cost);
      const funding = !affordable;
      const ratio = funding ? BN.toNumber(BN.div(world.currency, quote.cost)) : 1;
      ref.button.disabled = !quote.ready || funding;
      ref.label.textContent = quote.label;
      ref.cost.textContent = '费用 ' + BN.format(quote.cost) + ' ' + currency;
      ref.track.hidden = !funding;
      ref.track.firstElementChild.style.width = Math.max(0, Math.min(100, ratio * 100)) + '%';
      if (funding) {
        const shortfall = BN.sub(quote.cost, world.currency);
        const eta = BN.isZero(rate) ? '暂无自动产出' : '约 ' + BN.format(BN.ceil(BN.div(shortfall, rate))) + 's 可买';
        ref.balance.textContent = '还差 ' + BN.format(shortfall) + ' · ' + (quote.ready ? eta : quote.reason);
      } else if (quote.ready) {
        const share = BN.isZero(world.currency) ? 0 : BN.toNumber(BN.div(quote.cost, world.currency)) * 100;
        ref.balance.textContent = '占余额 ' + (share > 0 && share < 0.01 ? '<0.01%' : percent(share));
      } else {
        ref.balance.textContent = quote.reason;
      }
      ref.preview.textContent = quote.ready && affordable ? previewText(world.id, id, ref.action, quote) : '';
    }
  }

  function openModal(title, bodyHtml, footerHtml) {
    collapseModalWorldId = null;
    modalTitle.textContent = title;
    modalBody.innerHTML = bodyHtml;
    modalFooter.innerHTML = footerHtml || '<button class="btn" id="m-ok">关闭</button>';
    modalBackdrop.classList.remove('hidden');
    const okBtn = document.getElementById('m-ok');
    if (okBtn) okBtn.onclick = closeModal;
  }

  function closeModal() {
    collapseModalWorldId = null;
    modalBackdrop.classList.add('hidden');
  }

  modalClose.onclick = closeModal;
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  let collapseModalWorldId = null;

  function showCollapseModal() {
    const world = Engine.getViewingWorld();
    const worldId = btnCollapse.dataset.worldId;
    if (world.id !== worldId) return;
    const child = world.parentId !== null;
    const layer = HB.LAYERS[world.layer - 1];
    const label = child ? '固化' : layer.collapseName;
    if (child ? !Engine.canSolidify(worldId).ok : !Engine.canCollapse(worldId)) return;
    const nextLayer = HB.LAYERS[world.layer];
    openModal(label,
      child
        ? `<p>${worldLabel(world)} 将化为父世界 ${worldLabel(Engine.getWorld(world.parentId))} 的 #${world.slotIdx} 号晶体，锁定 100% 供币权重。</p>`
        : `<p>${worldLabel(world)} 将固化为 ${nextLayer.name} 的 #0 号晶体，并获得 1 ${nextLayer.currencyUnit} 启动资金。</p>`,
      `<button class="btn" id="m-cancel">稍后再说</button>
       <button class="btn btn-collapse ready" id="m-confirm">确认${label}</button>`);
    collapseModalWorldId = worldId;
    document.getElementById('m-cancel').onclick = closeModal;
    document.getElementById('m-confirm').onclick = () => {
      if (Engine.getViewingWorld().id !== worldId) return closeModal();
      const result = child ? Engine.solidifyWorld(worldId) : Engine.collapseWorld(worldId);
      closeModal();
      completeWorldCommand(result);
    };
  }

  function showSaveModal() {
    if (!startupComplete) return;
    if (isBenchMode) {
      openModal(
        '当前处于 108 方块压测模式',
        '<p>压测模式仅使用内存模拟数据（不会覆盖你的本地真实存档）。请点击「退出压测」返回正常游戏后再进行存档导出、导入或重置。</p>',
        `
          <button class="btn" id="m-ok">关闭</button>
          <button class="btn btn-primary" style="width:auto" id="m-exit-bench">退出压测</button>
        `
      );
      document.getElementById('m-exit-bench').onclick = () => { location.href = location.pathname; };
      return;
    }

    const code = Engine.exportSave();
    const issue = saveMessages[Engine.getSaveStatus()];
    const corrupt = Engine.getCorruptSave();
    openModal(
      '存档管理',
      `
        <p>复制下方存档码可跨设备备份，或粘贴存档码点击导入：</p>
        ${issue ? `<p>${issue}</p>` : '<p>游戏每 10 秒自动保存到本地。</p>'}
        <textarea id="save-code-box" class="save-textarea">${code}</textarea>
        ${corrupt === null ? '' : `<p>下方保留了无法读取的原始存档，可选中后复制备份。</p>
          <textarea id="corrupt-save-box" class="save-textarea" aria-label="原始坏档备份" readonly></textarea>`}
      `,
      `
        <button class="btn" id="m-bench" style="border-color:rgba(var(--accent-rgb),0.55)">108方块满载压测</button>
        <button class="btn" id="m-reset" style="color:#ef4444;border-color:rgba(239,68,68,0.5)">重置全部进度</button>
        <button class="btn" id="m-copy">复制存档码</button>
        <button class="btn btn-primary" style="width:auto" id="m-import">导入存档</button>
      `
    );
    if (corrupt !== null) document.getElementById('corrupt-save-box').value = corrupt;
    document.getElementById('m-bench').onclick = () => {
      closeModal();
      startBench108Mode();
    };
    document.getElementById('m-copy').onclick = () => {
      const box = document.getElementById('save-code-box');
      box.select();
      if (navigator.clipboard) navigator.clipboard.writeText(box.value);
    };
    document.getElementById('m-import').onclick = () => {
      const val = document.getElementById('save-code-box').value;
      runSaveOperation(signal => Engine.importSave(val, signal));
    };
    document.getElementById('m-reset').onclick = () => {
      if (confirm('确定要清空所有维度、叠层与 108 方块进度重新开始吗？')) {
        runSaveOperation(async signal => ({ status: await Engine.hardReset(signal) }));
      }
    };
  }

  function showCodexModal() {
    const st = Engine.getState();
    let html = `<p>当前已探索点亮 <strong>${Engine.getDiscoveredCount()} / 108</strong> 种微缩建筑方块。贯穿凡世启蒙到高维创世神座：</p>`;
    for (const era of HB.ERAS) {
      const list = HB.BLOCK_LIST.filter(b => b.era === era.id);
      html += `<div class="codex-era-title">${era.name}（${list.filter(b => st.discovered[b.id]).length}/${list.length}）</div>`;
      html += '<div class="codex-grid">';
      for (const b of list) {
        const known = !!st.discovered[b.id];
        html += `
          <div class="codex-item ${known ? '' : 'unknown'}">
            <div style="font-size:20px">${known ? b.id.toUpperCase() : '—'}</div>
            <div style="font-weight:700;margin-top:2px">${known ? b.name : '未探索'}</div>
          </div>
        `;
      }
      html += '</div>';
    }
    openModal('高维方块全图鉴（108 格）', html);
  }

  function showOfflineModal(report) {
    const mins = Math.floor(report.elapsedSec / 60);
    const secs = Math.floor(report.elapsedSec % 60);
    const lines = HB.LAYERS
      .filter(l => !BN.isZero(report.gained?.[l.id] ?? ZERO))
      .map(l => `<li>${l.name}：<strong>+${BN.format(report.gained[l.id])} ${l.currencyName}</strong></li>`)
      .join('');
    if (!lines) return;
    openModal(
      '欢迎回到高维方块纪元',
      `<p>在你离开的 <strong>${mins} 分 ${secs} 秒</strong>内，各维度微缩建筑群持续运转并结算了以下离线收益：</p><ul>${lines}</ul>`
    );
  }

  // ==================== PAN & ZOOM (Desktop + Mobile Touch) ====================
  let isDragging = false;
  let dragStart = { x: 0, y: 0, camX: 0, camY: 0 };

  viewport.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !startupComplete) return;
    if (e.target.closest('.tile') || e.target.closest('#viewport-dock') || e.target.closest('#view-lens') || e.target.closest('#perf-hud')) return;
    isDragging = true;
    const cam = cameras[Engine.getViewingWorld().layer];
    dragStart = { x: e.clientX, y: e.clientY, camX: cam.x, camY: cam.y };
  });

  window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const lid = Engine.getViewingWorld().layer;
    const cam = cameras[lid];
    cam.x = dragStart.camX + (e.clientX - dragStart.x);
    cam.y = dragStart.camY + (e.clientY - dragStart.y);
    applyCamera(lid);
  });

  window.addEventListener('mouseup', () => { isDragging = false; });

  viewport.addEventListener('wheel', (e) => {
    if (!startupComplete || e.target.closest('#viewport-dock') || e.target.closest('#view-lens')) return;
    e.preventDefault();
    const lid = Engine.getViewingWorld().layer;
    const cam = cameras[lid];
    const rect = viewport.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const nextScale = Math.max(0.35, Math.min(2.0, cam.scale * factor));
    const worldX = (mx - cam.x) / cam.scale;
    const worldY = (my - cam.y) / cam.scale;

    cam.scale = nextScale;
    cam.x = mx - worldX * nextScale;
    cam.y = my - worldY * nextScale;
    applyCamera(lid);
  }, { passive: false });

  // Touch single-finger pan & two-finger pinch zoom
  let touchMode = 'none'; // 'none' | 'pan' | 'pinch'
  let touchMoved = false;
  let touchStartTargetTile = false;
  let touchPan = { x: 0, y: 0, camX: 0, camY: 0 };
  let touchPinch = { dist: 1, scale: 1, worldX: 0, worldY: 0 };

  function getTouchDist(t1, t2) {
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.hypot(dx, dy);
  }

  function startTouchPinch(t1, t2) {
    const lid = Engine.getViewingWorld().layer;
    const cam = cameras[lid];
    const rect = getViewportRect();
    const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
    const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
    touchMode = 'pinch';
    touchMoved = true;
    touchPinch = {
      dist: Math.max(10, getTouchDist(t1, t2)),
      scale: cam.scale,
      worldX: (midX - cam.x) / cam.scale,
      worldY: (midY - cam.y) / cam.scale
    };
  }

  viewport.addEventListener('touchstart', (e) => {
    if (
      !startupComplete ||
      e.target.closest('#viewport-dock') ||
      e.target.closest('#view-lens') ||
      e.target.closest('#perf-hud') ||
      e.target.closest('#stats-panel') ||
      e.target.closest('#inspector')
    ) {
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      const cam = cameras[Engine.getViewingWorld().layer];
      touchMode = 'pan';
      touchMoved = false;
      touchStartTargetTile = !!e.target.closest('.tile');
      touchPan = { x: t.clientX, y: t.clientY, camX: cam.x, camY: cam.y };
    } else if (e.touches.length === 2) {
      e.preventDefault();
      startTouchPinch(e.touches[0], e.touches[1]);
      suppressClickUntil = performance.now() + 400;
    }
  }, { passive: false });

  viewport.addEventListener('touchmove', (e) => {
    if (touchMode === 'none') return;
    const lid = Engine.getViewingWorld().layer;
    const cam = cameras[lid];

    if (touchMode === 'pan' && e.touches.length === 1) {
      const t = e.touches[0];
      const dx = t.clientX - touchPan.x;
      const dy = t.clientY - touchPan.y;
      if (!touchMoved && Math.hypot(dx, dy) > 8) {
        touchMoved = true;
      }
      if (touchMoved) {
        e.preventDefault();
        suppressClickUntil = performance.now() + 350;
        cam.x = touchPan.camX + dx;
        cam.y = touchPan.camY + dy;
        applyCamera(lid);
      }
    } else if (e.touches.length === 2) {
      e.preventDefault();
      if (touchMode !== 'pinch') {
        startTouchPinch(e.touches[0], e.touches[1]);
      }
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.max(10, getTouchDist(t1, t2));
      const rect = getViewportRect();
      const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
      const midY = (t1.clientY + t2.clientY) / 2 - rect.top;

      const nextScale = Math.max(0.35, Math.min(2.0, touchPinch.scale * (dist / touchPinch.dist)));
      cam.scale = nextScale;
      cam.x = midX - touchPinch.worldX * nextScale;
      cam.y = midY - touchPinch.worldY * nextScale;
      suppressClickUntil = performance.now() + 400;
      applyCamera(lid);
    }
  }, { passive: false });

  viewport.addEventListener('touchend', (e) => {
    if (touchMode === 'none') return;
    if (e.touches.length === 1) {
      // Smoothly transition from 2-finger pinch back to 1-finger pan
      const t = e.touches[0];
      const cam = cameras[Engine.getViewingWorld().layer];
      touchMode = 'pan';
      touchMoved = true;
      touchPan = { x: t.clientX, y: t.clientY, camX: cam.x, camY: cam.y };
      return;
    }
    if (e.touches.length === 0) {
      if (!touchMoved && !touchStartTargetTile && isMobileLayout()) {
        setStatsCollapsed(true);
        closeMobileInspector();
      }
      touchMode = 'none';
      touchMoved = false;
      touchStartTargetTile = false;
    }
  }, { passive: true });

  viewport.addEventListener('touchcancel', () => {
    touchMode = 'none';
    touchMoved = false;
    touchStartTargetTile = false;
  }, { passive: true });

  // Controls & Dock bindings
  btnToggleStats.addEventListener('click', () => {
    const willOpen = statsPanel.classList.contains('collapsed');
    setStatsCollapsed(!willOpen);
    if (willOpen) {
      if (isMobileLayout()) closeMobileInspector();
      renderStatsPanel(true);
    }
    invalidateViewportLayout();
  });

  if (btnCloseInspector) {
    btnCloseInspector.addEventListener('click', () => {
      armedTileId = null;
      closeMobileInspector();
    });
  }

  intelTabs.addEventListener('click', event => {
    const button = event.target.closest('[data-intel]');
    if (!button || !startupComplete) return;
    intelTab = button.dataset.intel;
    for (const tab of intelTabs.querySelectorAll('[data-intel]')) {
      const active = tab === button;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-pressed', String(active));
      document.getElementById('intel-' + tab.dataset.intel).hidden = !active;
    }
    renderStatsPanel(true);
  });

  lensControls.addEventListener('click', event => {
    const button = event.target.closest('[data-lens]');
    if (!button || !startupComplete) return;
    lens = button.dataset.lens;
    viewport.dataset.lens = lens;
    for (const tab of lensControls.querySelectorAll('[data-lens]')) {
      tab.classList.toggle('active', tab === button);
      tab.setAttribute('aria-pressed', String(tab === button));
    }
    updateTilesMeta();
  });

  function handleJump(event) {
    const target = event.target.closest('[data-jump]');
    if (target) selectNode(target.dataset.worldId, target.dataset.jump, { center: true });
  }

  const worldActionReasons = {
    world_missing: '该世界已退场',
    invalid_parent: '父世界已退场',
    invalid_parent_slot: '该槽位已退场',
    invalid_slot: '该槽位已退场',
    slot_solid: '该槽位已固化',
    live_slot_exists: '先固化当前活体槽',
    insufficient_currency: '余额不足',
    capstone_locked: '先解锁终章方块',
    solidify_threshold: '本地秒产尚未达到固化门槛',
    collapse_threshold: '尚未达到升维能量阈值'
  };
  const worldActionResult = document.getElementById('world-action-result');

  function completeWorldCommand(result) {
    const ok = result?.ok === true;
    worldActionResult.textContent = ok ? '' : worldActionReasons[result?.reason] || '当前无法执行此操作';
    worldActionResult.hidden = ok;
    if (ok) refreshWorldScene();
    else if (isMobileLayout()) openMobileInspector();
  }

  intelAuras.addEventListener('click', handleJump);
  intelChain.addEventListener('click', handleJump);
  inspectorEl.addEventListener('click', event => {
    if (event.target.closest('[data-jump]')) return handleJump(event);
    const button = event.target.closest('button[data-action], button[data-world-command]');
    if (!button || button.disabled) return;
    const { worldId, action, blockId, worldCommand, value } = button.dataset;
    if (worldId !== Engine.getViewingWorld().id) return;
    if (action) return performAction(worldId, blockId, action);

    const slot = worldCommand === 'enter' || worldCommand === 'create'
      ? Engine.getSlotDefs(worldId).find(entry => entry.slotIdx === Number(value))
      : null;
    let result;
    switch (worldCommand) {
      case 'enter':
        if (!slot?.worldId) return;
        result = Engine.enterSlot(worldId, slot.slotIdx);
        break;
      case 'create':
        if (slot?.status !== 'empty' || !slot.canOpen) return;
        result = Engine.createSlot(worldId, slot.slotIdx);
        break;
      case 'run':
        result = Engine.setRunningWorld(value);
        break;
      case 'solidify':
        result = Engine.solidifyWorld(value);
        break;
    }
    completeWorldCommand(result);
  });

  inspectorEl.addEventListener('change', event => {
    const input = event.target.closest('input[data-auto-world]');
    if (!input || input.dataset.worldId !== Engine.getViewingWorld().id) return;
    const result = Engine.toggleAutoAuth(input.dataset.autoWorld, input.checked);
    if (!result?.ok) input.checked = !input.checked;
    completeWorldCommand(result);
  });

  penetrationBadge.addEventListener('click', () => {
    if (!startupComplete) return;
    openMobileInspector();
    renderInspector();
    const details = document.getElementById('penetration-details');
    details?.scrollIntoView({ block: 'nearest' });
    details?.focus({ preventScroll: true });
  });

  const BUY_AMOUNT_META = {
    '1': {
      label: '×1',
      unlockTitle: '每次升级 1 级',
      lockTitle: ''
    },
    '10': {
      label: '×10',
      unlockTitle: '每次升级 10 级',
      lockTitle: '首次开启【城邦街区】后解锁'
    },
    max: {
      label: 'MAX',
      unlockTitle: '升级至当前货币可负担的最高等级',
      lockTitle: '开启【工业重区】后解锁'
    },
    milestone: {
      label: '成就',
      unlockTitle: '自动识别下一个等级里程碑（Lv.10/25/50/100）并直达升级',
      lockTitle: '开启【赛博核心】后解锁'
    }
  };
  let prevBuyUnlocked = null;

  function parseBuyAmount(raw) {
    return (raw === 'max' || raw === 'milestone') ? raw : Number(raw);
  }

  function syncBuyAmountButtons(notifyNodeId, worldId) {
    if (!Engine.isBuyAmountUnlocked(buyAmount)) buyAmount = 1;
    const curAmt = String(buyAmount);
    const nextUnlocked = {};
    document.querySelectorAll('[data-buy-controls] [data-amt]').forEach(b => {
      const key = b.dataset.amt;
      const amt = parseBuyAmount(key);
      const unlocked = Engine.isBuyAmountUnlocked(amt);
      const meta = BUY_AMOUNT_META[key] || { label: key, unlockTitle: '', lockTitle: '' };
      nextUnlocked[key] = unlocked;

      b.disabled = !unlocked;
      b.classList.toggle('locked', !unlocked);
      b.classList.toggle('active', unlocked && key === curAmt);
      b.setAttribute('aria-pressed', String(unlocked && key === curAmt));
      b.setAttribute('aria-label', unlocked ? meta.label : meta.label + ' · ' + meta.lockTitle);
      b.textContent = meta.label;
      b.title = unlocked ? meta.unlockTitle : meta.lockTitle;

      if (b.closest('#buy-amount-group') && notifyNodeId && prevBuyUnlocked && !prevBuyUnlocked[key] && unlocked) {
        spawnFloatingText(worldId, notifyNodeId, `解锁 ${meta.label} 升级!`, 'stack', true);
      }
    });
    prevBuyUnlocked = nextUnlocked;
  }

  document.getElementById('app').addEventListener('click', event => {
    const btn = event.target.closest('[data-buy-controls] [data-amt]');
    if (!btn || !startupComplete) return;
    const amt = parseBuyAmount(btn.dataset.amt);
    if (!Engine.isBuyAmountUnlocked(amt)) return;
    buyAmount = amt;
    Engine.setBuyAmount?.(amt);
    syncBuyAmountButtons();
    updateInspectorDynamic();
  });

  document.getElementById('btn-zoom-in').onclick = () => {
    const lid = Engine.getViewingWorld().layer;
    cameras[lid].scale = Math.min(2.0, cameras[lid].scale + 0.15);
    applyCamera(lid);
  };
  document.getElementById('btn-zoom-out').onclick = () => {
    const lid = Engine.getViewingWorld().layer;
    cameras[lid].scale = Math.max(0.35, cameras[lid].scale - 0.15);
    applyCamera(lid);
  };
  document.getElementById('btn-center').onclick = () => {
    const lid = Engine.getViewingWorld().layer;
    cameras[lid].scale = 1;
    centerViewingWorld(Engine.getViewingWorld());
  };

  btnCollapse.onclick = showCollapseModal;
  const btnSave = document.getElementById('btn-save');
  btnSave.disabled = true;
  btnSave.onclick = showSaveModal;
  document.getElementById('btn-codex').onclick = showCodexModal;

  const saveMessages = {
    corrupt: '本地存档无法读取，自动保存已暂停。请先复制原始存档备份，再导入有效存档或重置。',
    conflict: '本地存档已由另一个标签页更新。请先导出当前进度，或刷新页面以继续保存。',
    memory: '本地存储不可用，游戏已在内存模式运行。请导出存档码备份当前进度。',
    quota: '本地存储空间不足，保存失败。请导出存档码备份当前进度。',
    failed: '本地保存失败。请导出存档码备份当前进度。',
    revision: '存档修订号已达上限，无法保存。请导出存档码备份当前进度。',
    invalid: '存档码无效，请检查复制的内容。'
  };
  let saveLockQueue = Promise.resolve();
  let saveInProgress = false;
  let saveOperationGeneration = 0;
  const saveSession = new AbortController();
  let startupComplete = false;

  function refreshSaveStatus() {
    const status = Engine.getSaveStatus();
    btnSave.title = saveMessages[status] || '导出 / 导入 / 重置存档';
    const labels = { corrupt: '保存已暂停', conflict: '存档冲突', memory: '内存模式',
      quota: '保存失败', failed: '保存失败', revision: '保存失败' };
    btnSave.textContent = labels[status] || '存档';
  }

  function withSaveLock(action, onLockFailure = action) {
    saveLockQueue = saveLockQueue.then(async () => {
      let started = false;
      const run = () => {
        started = true;
        return action();
      };
      try {
        const locks = navigator.locks;
        return await (locks?.request ? locks.request(Engine.saveKey, run) : run());
      } catch (err) {
        if (started) throw err;
        return onLockFailure();
      }
    }).catch(err => console.error('[HYPER-BLOCK save error]', err));
    return saveLockQueue;
  }

  function runSaveOperation(action) {
    const generation = ++saveOperationGeneration;
    const isCurrent = () => !isBenchMode && generation === saveOperationGeneration;
    withSaveLock(async () => {
      if (!isCurrent()) return;
      const { status, report } = await action(saveSession.signal);
      if (!isCurrent()) return;
      refreshSaveStatus();
      if (status !== 'ok' && status !== 'memory') {
        if (status !== 'cancelled') alert(saveMessages[status]);
        return;
      }
      closeModal();
      buyAmount = Engine.getState().buyAmount ?? 1;
      syncBuyAmountButtons();
      refreshWorldScene(true);
      lastWallTime = Date.now();
      lastFrameTime = lastSaveTime = performance.now();
      if (report) showOfflineModal(report);
    });
  }

  async function checkSaveStatus() {
    if (isBenchMode) return;
    await Engine.checkForSaveConflict();
    if (!isBenchMode) refreshSaveStatus();
  }

  window.addEventListener('storage', event => {
    if (event.key === Engine.saveKey || event.key === null) checkSaveStatus();
  });
  window.addEventListener('focus', checkSaveStatus);

  function centerViewingWorld(world) {
    const cam = cameras[world.layer];
    if (world.layer > 1) {
      const rect = getViewportRect();
      cam.scale = Math.max(0.35, Math.min(cam.scale, (rect.width - 20) / (3 * GRID_X + TILE_SIZE),
        (rect.height - 100) / (4 * GRID_Y + TILE_SIZE)));
      cam.x = rect.width * 0.5 - (ORIGIN_X - GRID_X / 2) * cam.scale;
      cam.y = rect.height * 0.5 - ORIGIN_Y * cam.scale;
      applyCamera(world.layer);
    } else {
      centerOnNode(selectedId);
    }
  }

  function refreshWorldScene(force = false, world = Engine.getViewingWorld(), scene = getViewingScene(world)) {
    const changed = world.id !== renderedWorldId;
    if (feedbackDirty && !changed && !force) clearSceneFeedback();
    feedbackDirty = false;
    if (changed || force || renderedSceneRev !== scene.sceneRev || engineSelectedId !== scene.selectedId) {
      rebuildLayerScene(force, world, scene);
    } else {
      sceneDirty = false;
      updateTilesMeta(world, scene);
    }
    if (changed || force) {
      worldActionResult.hidden = true;
      if (collapseModalWorldId && collapseModalWorldId !== world.id) closeModal();
      if (!isBenchMode) centerViewingWorld(world);
    }
    updateHud(world, scene);
    renderInspector(changed || force);
    if (changed || force) {
      renderStatsPanel(false);
      lastStatsTime = performance.now();
    }
  }

  // Queue one rebuild after the engine finishes settling the current transaction.
  function queueSceneRefresh() {
    sceneDirty = true;
    feedbackDirty = true;
  }

  Engine.on('worldChanged', queueSceneRefresh);
  Engine.on('collapse', queueSceneRefresh);
  Engine.on('solidify', ev => {
    const world = Engine.getViewingWorld();
    if (ev.parentId === world.id && getViewingScene(world).selectedId === `slot_${ev.slotIdx}`) {
      engineSelectedId = null;
    }
    queueSceneRefresh();
  });

  Engine.on('produce', ev => {
    const id = ev.blockId ?? ev.id;
    const world = Engine.getViewingWorld();
    if (feedbackDirty || ev.worldId !== world.id || ev.worldId !== renderedWorldId || !tileDomMap.has(id)) return;
    if (getViewingScene(world).sceneRev !== renderedSceneRev) return;
    HB.TileVFX?.triggerPulse?.(id, ev.kind, ev.worldId);
    const isClick = ev.kind === 'click' && !ev.isAuto;
    if (!isClick) flashTile(world.id, id);
    if (ev.kind === 'crit') {
      spawnFloatingText(world.id, id, `CRIT +${BN.format(ev.amount)}!`, 'crit', true);
    } else if (ev.kind === 'surge') {
      spawnFloatingText(world.id, id, `富矿 +${BN.format(ev.amount)}!`, 'surge', true);
    } else {
      spawnFloatingText(world.id, id, `+${BN.format(ev.amount)}`, '', isClick);
    }
  });

  Engine.on('unlock', ev => {
    if (!startupComplete) return;
    const viewing = Engine.getViewingWorld();
    const id = ev.blockId ?? ev.id;
    syncBuyAmountButtons(ev.worldId === viewing.id ? id : null, ev.worldId);
    if (ev.worldId === viewing.id) sceneDirty = true;
  });

  // ==================== 108-BLOCK STRESS BENCHMARK MODE ====================
  let isBenchMode = false;
  const benchFrameDeltas = [];
  const benchJsDeltas = [];
  let lastPerfHudAt = 0;
  let skipBenchFrame = false;
  let benchPeakMs = 0;
  document.addEventListener('visibilitychange', () => { skipBenchFrame = true; });

  function startBench108Mode() {
    if (!startupComplete || isBenchMode) return;
    isBenchMode = true;
    saveOperationGeneration++;
    saveSession.abort();
    benchFrameDeltas.length = 0;
    benchJsDeltas.length = 0;
    benchPeakMs = 0;
    lastPerfHudAt = 0;
    Engine.beginBenchmark();

    const rect = viewport.getBoundingClientRect();
    cameras[1].scale = Math.max(0.22, Math.min(0.52, (rect.width - 36) / (12 * GRID_X), (rect.height - 130) / (9 * GRID_Y)));
    syncBuyAmountButtons();
    refreshWorldScene(true);

    // Center on the middle of the 12x9 block grid
    const midCx = ORIGIN_X + 5.5 * GRID_X;
    const midCy = ORIGIN_Y + 0 * GRID_Y;
    cameras[1].x = rect.width * 0.5 - midCx * cameras[1].scale;
    cameras[1].y = rect.height * 0.48 - midCy * cameras[1].scale;
    applyCamera(1);

    perfHudEl.classList.remove('hidden');
    updatePerfHud(true);
  }

  function recordBenchFrame(frameMs, jsMs, now) {
    if (!isBenchMode || document.visibilityState === 'hidden') return;
    if (skipBenchFrame) {
      skipBenchFrame = false;
      return;
    }
    if (frameMs <= 0) return;
    benchPeakMs = Math.max(benchPeakMs, frameMs);
    benchFrameDeltas.push(frameMs);
    if (benchFrameDeltas.length > 120) benchFrameDeltas.shift();
    benchJsDeltas.push(jsMs);
    if (benchJsDeltas.length > 120) benchJsDeltas.shift();
    if (now - lastPerfHudAt >= 400) {
      lastPerfHudAt = now;
      updatePerfHud(false);
    }
  }

  let perfRefs = null;
  function updatePerfHud(initOnly) {
    if (initOnly || benchFrameDeltas.length === 0) {
      perfRefs = null;
      perfHudEl.innerHTML = `
        <div class="perf-hud-title">
          <span>108方块压测采样中...</span>
          <button class="perf-exit-btn" id="btn-exit-bench">退出压测</button>
        </div>
        <div class="perf-row"><span>同屏方块</span><span>${tileDomMap.size}</span></div>
      `;
      const exitBtn = document.getElementById('btn-exit-bench');
      if (exitBtn) exitBtn.onclick = () => { location.href = location.pathname; };
      return;
    }

    if (!perfRefs) {
      perfHudEl.innerHTML = `
        <div class="perf-hud-title">
          <span>108方块满载压测</span>
          <button class="perf-exit-btn" id="btn-exit-bench">退出压测</button>
        </div>
        <div class="perf-row"><span>平均帧率</span><span id="perf-fps"></span></div>
        <div class="perf-row"><span>平均帧间隔</span><span id="perf-avg"></span></div>
        <div class="perf-row"><span>P95 / 峰值</span><span id="perf-p95"></span></div>
        <div class="perf-row"><span>JS 单帧耗时</span><span id="perf-js"></span></div>
        <div class="perf-row"><span>同屏 .tile</span><span id="perf-tiles"></span></div>
        <div class="perf-row"><span>飘字对象池</span><span id="perf-fx"></span></div>
      `;
      const exitBtn = document.getElementById('btn-exit-bench');
      if (exitBtn) exitBtn.onclick = () => { location.href = location.pathname; };
      perfRefs = {
        fps: document.getElementById('perf-fps'),
        avg: document.getElementById('perf-avg'),
        p95: document.getElementById('perf-p95'),
        js: document.getElementById('perf-js'),
        tiles: document.getElementById('perf-tiles'),
        fx: document.getElementById('perf-fx')
      };
    }

    const sorted = benchFrameDeltas.slice().sort((a, b) => a - b);
    const avg = sorted.reduce((s, v) => s + v, 0) / sorted.length;
    const p95 = sorted[Math.floor(sorted.length * 0.95)];
    const fps = avg > 0 ? Math.min(240, 1000 / avg) : 60;
    const sortedJs = benchJsDeltas.slice().sort((a, b) => a - b);
    const avgJs = sortedJs.length ? sortedJs.reduce((s, v) => s + v, 0) / sortedJs.length : 0;
    const p95Js = sortedJs.length ? sortedJs[Math.floor(sortedJs.length * 0.95)] : 0;
    let hyperCount = 0;
    for (const rec of tileDomMap.values()) {
      if (rec.cache && rec.cache.hyper) hyperCount++;
    }

    perfRefs.fps.className = fps >= 50 ? 'perf-good' : 'perf-warn';
    perfRefs.fps.textContent = `${fps.toFixed(1)} FPS`;
    perfRefs.avg.textContent = `${avg.toFixed(2)} ms`;
    perfRefs.p95.textContent = `${p95.toFixed(2)} / ${benchPeakMs.toFixed(2)} ms`;
    perfRefs.js.textContent = `${avgJs.toFixed(2)} / ${p95Js.toFixed(2)} ms`;
    perfRefs.tiles.textContent = `${tileDomMap.size} (高速 ${hyperCount})`;
    perfRefs.fx.textContent = `${fxLayer.childElementCount} / ${FLOAT_POOL_SIZE}`;
  }

  // ==================== MAIN LOOP ====================
  initFloatPool();
  if (HB.TileVFX) HB.TileVFX.init(document.getElementById('tile-vfx-canvas'), document.getElementById('tile-bg-canvas'));
  if (isMobileLayout()) {
    setStatsCollapsed(true);
    if (inspectorPanel) inspectorPanel.classList.add('mobile-closed');
  }
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(invalidateViewportLayout).observe(viewport);
  let lastMetaTime, lastSaveTime, lastStatsTime, lastFrameTime, lastWallTime;

  function loop(now) {
    try {
      const loopStart = performance.now();
      const frameMs = now - lastFrameTime;
      lastFrameTime = now;

      const nowWall = Date.now();
      const wallElapsed = (nowWall - lastWallTime) / 1000;
      lastWallTime = nowWall;

      const catchUp = wallElapsed > 2;
      if (catchUp) {
        Engine.simulateElapsed(wallElapsed);
        sceneDirty = true;
      } else {
        let remaining = wallElapsed > 0.5 ? wallElapsed : Math.min(0.5, Math.max(0, frameMs / 1000));
        while (remaining > 0) {
          const dt = Math.min(0.5, remaining);
          Engine.tick(dt);
          remaining -= dt;
        }
      }

      const world = Engine.getViewingWorld();
      const scene = getViewingScene(world);
      const sceneUpdated = sceneDirty || world.id !== renderedWorldId || scene.sceneRev !== renderedSceneRev ||
        engineSelectedId !== scene.selectedId;
      if (sceneUpdated) refreshWorldScene(false, world, scene);

      HB.TileVFX?.render(now, tileDomMap, getNodePos, cameras[world.layer], scene, TILE_SIZE, lens);

      if (now - lastMetaTime > 250) {
        if (!sceneUpdated) {
          updateTilesMeta(world, scene);
          updateHud(world, scene);
          renderInspector(false);
        }
        lastMetaTime = now;
      }
      updateTileProgressOnly(scene);

      if (now - lastStatsTime > 1000) {
        renderStatsPanel(false);
        lastStatsTime = now;
      }

      const saveStatus = Engine.getSaveStatus();
      if (!isBenchMode && !saveInProgress && (saveStatus === 'ok' || saveStatus === 'empty' ||
          saveStatus === 'quota' || saveStatus === 'failed') && now - lastSaveTime > 10000) {
        saveInProgress = true;
        withSaveLock(async () => {
          if (isBenchMode) return;
          await Engine.saveToStorage(saveSession.signal);
          if (!isBenchMode) refreshSaveStatus();
        }).finally(() => { saveInProgress = false; });
        lastSaveTime = now;
      }

      const jsMs = performance.now() - loopStart;
      recordBenchFrame(frameMs, jsMs, now);
    } catch (err) {
      console.error('[HYPER-BLOCK loop error]', err);
    } finally {
      requestAnimationFrame(loop);
    }
  }

  async function startGame(bench, memoryOnly = false) {
    const offlineReport = bench ? null : await Engine.loadFromStorage({ memoryOnly, signal: saveSession.signal });
    startupComplete = true;
    btnSave.disabled = false;
    buyAmount = Engine.getState().buyAmount ?? 1;
    syncBuyAmountButtons();
    if (bench) {
      startBench108Mode();
    } else {
      refreshSaveStatus();
      refreshWorldScene(true);
      if (offlineReport) showOfflineModal(offlineReport);
    }

    lastMetaTime = lastSaveTime = lastStatsTime = lastFrameTime = performance.now();
    lastWallTime = Date.now();
    requestAnimationFrame(loop);
  }

  if (typeof Engine.beginBenchmark === 'function' && typeof location !== 'undefined' &&
      new URLSearchParams(location.search).get('bench') === '1') {
    startGame(true);
  } else {
    withSaveLock(() => startGame(false), () => startGame(false, true));
  }
})(typeof window !== 'undefined' ? window : globalThis);
