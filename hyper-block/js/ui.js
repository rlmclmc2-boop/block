(function (global) {
  'use strict';
  const HB = (global.HB = global.HB || {});
  const BN = HB.BN;
  const Engine = HB.Engine;

  const TILE_SIZE = 80;
  const GRID_X = 128;
  const GRID_Y = 132;
  const ORIGIN_X = 280;
  const ORIGIN_Y = 620;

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

  let renderedLayer = 0;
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
      fxLayer.appendChild(el);
      floatPool.push({ el, anim: null });
    }
  }

  function spawnFloatingText(id, text, kind, bypassThrottle) {
    const def = HB.CIV_BLOCKS[id] || Engine.getBlockDef(id);
    if (!def || def.layer !== Engine.getState().activeLayer) return;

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
    const def = HB.CIV_BLOCKS[id] || Engine.getBlockDef(id);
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
    const def = HB.CIV_BLOCKS[id] || Engine.getBlockDef(id);
    if (!def) return;
    const pos = getNodePos(id);
    const rect = getViewportRect();
    const layerId = Engine.getState().activeLayer;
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
  function rebuildLayerScene(force) {
    sceneDirty = false;
    const st = Engine.getState();
    const layerId = st.activeLayer;

    document.body.className = `layer-${layerId}`;

    if (force || renderedLayer !== layerId) {
      renderedLayer = layerId;
      hoveredId = null;
      tooltipEl.classList.add('hidden');
      nodePosCache = Object.create(null);
      blocksLayer.innerHTML = '';
      zonesLayer.innerHTML = '';
      tileDomMap.clear();
      renderEraNav();
    }

    const visibleIds = [];
    for (const cid of isBenchMode && layerId === 1 ? [] : Object.keys(HB.CIV_BLOCKS)) {
      const cDef = HB.CIV_BLOCKS[cid];
      if (cDef.layer === layerId && st.civBlocks[cid].unlocked) {
        visibleIds.push(cid);
      }
    }
    const layerBlocks = Engine.getLayerBlocks(layerId);
    for (let i = 0; i < layerBlocks.length; i++) {
      const b = layerBlocks[i];
      if (Engine.isBlockVisible(b.id) || b.id === revealedTileId) {
        visibleIds.push(b.id);
      }
    }

    const visibleSet = new Set(visibleIds);
    for (const [id, rec] of tileDomMap.entries()) {
      if (!visibleSet.has(id)) {
        rec.el.remove();
        tileDomMap.delete(id);
      }
    }

    for (const id of visibleIds) {
      if (!tileDomMap.has(id)) {
        createTileElement(id);
      }
    }

    renderZonePlates(layerId, visibleIds);
    if (HB.TileVFX && HB.TileVFX.invalidateGraph) HB.TileVFX.invalidateGraph();
    applyCamera(layerId);
    updateTilesMeta();
  }

  function renderZonePlates(layerId, visibleIds) {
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
      const d = HB.CIV_BLOCKS[id] || Engine.getBlockDef(id);
      if (d) occupiedCells.add(`${d.gx},${d.gy}`);
    }

    const zoneList = [];
    const st = Engine.getState();
    for (const era of eras) {
      const eraBlocks = visibleIds.filter(id => {
        const b = Engine.getBlockDef(id);
        return b && b.era === era.id && st.blocks[id] && st.blocks[id].unlocked;
      });
      if (era.id === eras[0].id) {
        for (const id of visibleIds) {
          if (HB.CIV_BLOCKS[id]) eraBlocks.push(id);
        }
      }
      if (eraBlocks.length === 0) continue;

      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      let minGx = Infinity, minGy = Infinity;
      for (const id of eraBlocks) {
        const d = HB.CIV_BLOCKS[id] || Engine.getBlockDef(id);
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
    return HB.CIV_BLOCKS[id] || Engine.getBlockDef(id);
  }

  function setStatsCollapsed(collapsed) {
    if (!isMobileLayout()) desktopStatsCollapsed = collapsed;
    statsPanel.classList.toggle('collapsed', collapsed);
    btnToggleStats.setAttribute('aria-expanded', String(!collapsed));
  }

  function selectNode(id, { center = false, open = true, arm = false } = {}) {
    const def = nodeDef(id);
    const st = Engine.getState();
    if (!def || !st.layers[def.layer].unlocked) return;
    armedTileId = arm ? id : null;
    const crossLayer = st.activeLayer !== def.layer;
    if (crossLayer) {
      st.activeLayer = def.layer;
      renderLayerTabs();
    }
    st.selectedId = id;
    if (open) openMobileInspector();
    const previousReveal = revealedTileId;
    revealedTileId = !Engine.isBlockVisible(id) && !HB.CIV_BLOCKS[id] ? id : null;
    if (renderedLayer !== st.activeLayer || !tileDomMap.has(id) || (previousReveal && previousReveal !== revealedTileId)) {
      rebuildLayerScene(renderedLayer !== st.activeLayer);
    } else {
      updateTilesMeta();
    }
    renderInspector(false);
    renderStatsPanel(false);
    if (center) centerOnNode(id);
  }

  function performAction(id, action) {
    let changed;
    if (action === 'upgrade') changed = Engine.upgradeBlock(id);
    else if (action === 'tech') changed = Engine.buyConvergenceTech(id);
    else if (action === 'pulse') {
      Engine.clickBlock(id, false);
      changed = true;
    }
    else changed = Engine.unlockOrExpandBlock(id);
    if (!changed) return;
    if (action === 'upgrade') HB.TileVFX?.triggerPulse?.(id, 'stack');
    const tile = tileDomMap.get(id);
    if (tile) bounceTile(tile.el);
    if (action === 'tech') renderLayerTabs();
    updateTilesMeta();
    updateHud();
    renderInspector(false);
    if (action !== 'pulse') renderStatsPanel(false);
  }

  function createTileElement(id) {
    const isCiv = !!HB.CIV_BLOCKS[id];
    const def = isCiv ? HB.CIV_BLOCKS[id] : Engine.getBlockDef(id);
    const pos = getNodePos(id);

    const el = document.createElement('button');
    el.type = 'button';
    el.className = `tile ${isCiv ? 'civ-origin' : ''}`;
    el.style.left = pos.left + 'px';
    el.style.top = pos.top + 'px';
    el.style.zIndex = String(10 + pos.gy + 10);
    el.dataset.id = id;
    el.dataset.era = isCiv ? '0' : String(def.era);

    const role = isCiv ? 'civ' : def.trait?.type || 'production';
    el.dataset.role = role;

    el.innerHTML = `
      <span class="tile-role">${roleMarks[role] || ''}</span>
      <span class="tile-badge"></span>
      <span class="tile-name">${def.name}</span>
      <span class="tile-cost"></span>
      <span class="tile-bar"><span class="tile-bar-fill"></span></span>
      <span class="tile-lens"></span>
      <span class="tile-selection"></span>
    `;

    el.addEventListener('click', event => {
      if (performance.now() < suppressClickUntil) return;
      event.stopPropagation();
      const st = Engine.getState();
      const freePulse = id === 'b001' || (isCiv && st.civBlocks[id].techLevel >= 10);
      const repeat = st.selectedId === id && armedTileId === id;
      const touch = event.pointerType === 'touch' || event.sourceCapabilities?.firesTouchEvents;
      const canArm = !isCiv && !freePulse && !touch && (event.pointerType === 'mouse' || !coarseQuery.matches);
      selectNode(id, { arm: canArm });
      if (freePulse) performAction(id, 'pulse');
      else if (canArm && repeat) performAction(id, st.blocks[id].unlocked ? 'upgrade' : 'build');
    });
    el.addEventListener('contextmenu', event => {
      event.preventDefault();
      event.stopPropagation();
      selectNode(id, { center: true });
    });
    el.addEventListener('mouseenter', event => {
      if (isTouchDevice()) return;
      hoveredId = id;
      renderTooltipContent();
      moveTooltip(event);
    });
    el.addEventListener('mousemove', moveTooltip);
    el.addEventListener('mouseleave', () => {
      hoveredId = null;
      tooltipEl.classList.add('hidden');
    });

    blocksLayer.appendChild(el);
    tileDomMap.set(id, {
      el,
      isCiv,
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
    const id = hoveredId;
    const def = nodeDef(id);
    const st = Engine.getState();
    const isCiv = !!HB.CIV_BLOCKS[id];
    const free = id === 'b001' || (isCiv && st.civBlocks[id].techLevel >= 10);
    const unlocked = Engine.isNodeUnlocked(id);
    const hint = free ? '点击免费产出' : isCiv ? '在操作台研发收敛科技' :
      armedTileId === id ? (unlocked ? '再次左键升级' : '再次左键建造') : '左键选择 · 右键定位';
    tooltipEl.innerHTML = `<strong>${def.name}</strong><div class="tooltip-hint">${hint}</div>`;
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

  function flashTile(id) {
    const rec = tileDomMap.get(id);
    if (!rec || rec.cache.hyper) return;
    const def = HB.CIV_BLOCKS[id] || Engine.getBlockDef(id);
    if (!def) return;
    const mods = Engine.getCachedMods(def.layer);
    if (Engine.getBlockCycle(id, mods) < 0.8) return;
    rec.el.classList.add('produce-flash');
    setTimeout(() => rec.el.classList.remove('produce-flash'), 110);
  }

  // Hot 60fps function: touches ONLY barFill transform when changed & visible
  function updateTileProgressOnly() {
    const st = Engine.getState();
    const cam = cameras[st.activeLayer];
    const rect = getViewportRect();
    const scale = cam ? (cam.scale || 1) : 1;
    const hasCull = cam && rect && rect.width > 0 && rect.height > 0;
    const minWX = hasCull ? -cam.x / scale - TILE_SIZE : -Infinity;
    const minWY = hasCull ? -cam.y / scale - TILE_SIZE : -Infinity;
    const maxWX = hasCull ? (rect.width - cam.x) / scale + TILE_SIZE : Infinity;
    const maxWY = hasCull ? (rect.height - cam.y) / scale + TILE_SIZE : Infinity;
    const step = tileDomMap.size > 48 ? 2 : 1;

    for (const [id, rec] of tileDomMap.entries()) {
      if (hasCull) {
        const pos = getNodePos(id);
        if (pos && (pos.left > maxWX || pos.left + TILE_SIZE < minWX ||
                    pos.top > maxWY || pos.top + TILE_SIZE < minWY)) {
          continue;
        }
      }

      let progress = 0;

      if (rec.isCiv) {
        progress = st.civBlocks[id].progress;
      } else {
        const bState = st.blocks[id];
        if (!bState.unlocked) continue;
        const def = Engine.getBlockDef(id);
        progress = def.cycle === 0 ? 1 : bState.progress;
      }

      const clamped = progress <= 0 ? 0 : (progress >= 1 ? 1 : progress);
      const q = step === 2 ? Math.round(clamped * 50) * 2 : Math.round(clamped * 100);
      if (q !== rec.lastBarPct) {
        rec.lastBarPct = q;
        rec.barFill.style.transform = `scaleX(${(q / 100).toFixed(2)})`;
      }
    }
  }

  function percent(value) {
    return Number(value.toFixed(2)) + '%';
  }

  function incomeShare(value) {
    return value > 0 && value < 0.1 ? '<0.1%' : value.toFixed(1) + '%';
  }

  function updateTilesMeta() {
    const st = Engine.getState();
    const selected = st.selectedId;
    const selectedDef = nodeDef(selected);
    const linked = new Set([selected, ...(selectedDef?.parents || []), ...(HB.CHILDREN[selected] || []),
      ...(synergyDependents.get(selected) || [])]);
    if (selectedDef?.trait?.type === 'synergy') linked.add(selectedDef.trait.target);
    const rates = lens === 'production' ? Engine.getLayerIncomeBreakdown(st.activeLayer).items : [];
    const mainShare = rates[0]?.pct || 0;
    const shares = new Map(rates.map(item => [item.id, item.pct]));
    const auras = new Map();
    if (lens === 'auras') {
      const { production, speed } = Engine.getLayerAuraBreakdown(st.activeLayer);
      for (const item of [...production, ...speed]) auras.set(item.id, item.current);
    }

    for (const [id, rec] of tileDomMap) {
      const def = nodeDef(id);
      const block = rec.isCiv ? st.civBlocks[id] : st.blocks[id];
      const unlocked = block.unlocked;
      const mods = Engine.getCachedMods(def.layer);
      const isSelected = id === selected;
      const affordable = !rec.isCiv && !unlocked && Engine.canUnlockBlock(id);
      const eff = rec.isCiv ? null : Engine.getEffectiveBlockStats(id);
      const converged = rec.isCiv && block.techLevel >= 10;
      const tier = unlocked ? getTierForCount(rec.isCiv ? Math.ceil(block.stacks / 2) : eff.effCount) : 0;
      const hyper = unlocked && (rec.isCiv ? converged : def.cycle > 0) && Engine.getBlockCycle(id, mods) < 0.45;
      const badge = rec.isCiv ? (converged ? '×' + block.stacks : block.techLevel + '/10') :
        unlocked && id !== 'b001' ? '×' + eff.effCount : '';
      const yieldValue = unlocked ? Engine.getBlockYield(id, mods) : Engine.getBlockUnlockCost(id);
      const cost = rec.isCiv ? (converged ? '+' + BN.format(yieldValue.auto) : '收敛中') :
        (unlocked ? '+' : '') + BN.format(yieldValue);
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
        const next = !rec.isCiv && unlocked ? Engine.getNextLevelMilestone(id) : null;
        const closeMilestone = next != null && next - eff.effLevel <= 3;
        emphasis = affordable || closeMilestone;
        dim = !emphasis;
        if (affordable) mark = '可建造';
        else if (closeMilestone) mark = 'Lv.' + next + ' · 差' + (next - eff.effLevel);
      }
      const selection = isSelected ? (id === armedTileId ?
        '已选中 · 再点' + (unlocked ? '升级' : '建造') : '已选中') : '';
      const signature = [lens, isSelected, unlocked, affordable, tier, hyper, badge, cost, emphasis, dim, mark, share, selection].join('|');
      if (rec.cache.signature === signature) continue;
      rec.cache = { signature, unlocked, tier, hyper, dim: dim && !isSelected };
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
    HB.TileVFX?.invalidateGraph();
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
    selectNode(targetId, { center: true });
  });

  function jumpRow(id, description, value, tone = '') {
    const def = nodeDef(id);
    return `<button class="jump-row ${tone}" data-jump="${id}"><span><strong>${def.name}</strong><small>${description}</small></span><span class="jump-value">${value} <b>↗</b></span></button>`;
  }

  function renderAuraDetails(layerId) {
    const { production, speed, nearest, speedPool, milestoneCount, milestonePercent } = Engine.getLayerAuraBreakdown(layerId);
    const buildRows = (items, isSpeed) => items.map(item => {
      const current = '+' + percent(item.current * 100);
      const next = '+' + percent(item.delta * 100);
      const note = item.unlocked ? (isSpeed ? `扩建 ${item.expansions} 次 · 速度池贡献` :
        `扩建 ${item.expansions} 次 · 下次扩建 ${next}`) : `未建造 · 建成 ${next}`;
      return jumpRow(item.id, note, current, item.unlocked ? (isSpeed ? 'clay' : 'green') : 'is-planned');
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
        ${nearest ? jumpRow(nearest.id, '距下一档最近', `Lv.${nearest.level} · 差 ${nearest.remaining} 级`) :
          '<p class="empty-note">当前无待达成等级里程碑</p>'}
      </section>`;
  }

  function chainRows(id, upstream, deep) {
    const rows = [];
    const queue = [id];
    const visited = new Set([id]);
    for (const entry of queue) {
      const links = upstream ? nodeDef(entry)?.parents : HB.CHILDREN[entry];
      for (const link of links || []) {
        const source = upstream ? link : entry;
        const target = upstream ? entry : link;
        const delta = '+' + percent(Engine.getChainEdgePercent(source, target));
        const direction = upstream ? '供给 ' : '来自 ';
        const status = Engine.isNodeUnlocked(link) ? '' : ' · 未建';
        rows.push(jumpRow(link, direction + nodeDef(entry).name + status, delta, upstream ? 'blue' : 'green'));
        if (deep && !visited.has(link)) {
          visited.add(link);
          queue.push(link);
        }
      }
    }
    return rows.join('') || '<p class="empty-note">无</p>';
  }

  function synergyRows(id) {
    const def = nodeDef(id);
    const links = [];
    if (def?.trait?.type === 'synergy') links.push({ source: def.trait.target, target: id });
    for (const target of synergyDependents.get(id) || []) links.push({ source: id, target });
    return links.map(({ source, target }) => {
      const delta = Engine.getEffectiveBlockStats(source).effCount * nodeDef(target).trait.perCount;
      return jumpRow(source === id ? target : source, source === id ? '联动受惠' : '联动来源', '+' + percent(delta * 100), 'gold');
    }).join('');
  }

  function renderChain(id, deep) {
    const synergy = synergyRows(id);
    return `<section class="intel-section"><h2>上游供给</h2>${chainRows(id, true, deep)}</section>
      <section class="intel-section"><h2>下游受惠</h2>${chainRows(id, false, deep)}</section>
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

    const st = Engine.getState();
    const lDef = Engine.getLayerDef(st.activeLayer);
    statsLayerTag.textContent = `${lDef.code} ${lDef.shortName}`;
    if (intelTab === 'auras') {
      setPanelMarkup(intelAuras, renderAuraDetails(st.activeLayer));
      return;
    }
    const data = Engine.getLayerIncomeBreakdown(st.activeLayer);
    if (intelTab === 'chain') {
      const id = st.selectedId || data.items[0]?.id || Engine.getOriginIdOfLayer(st.activeLayer);
      setPanelMarkup(intelChain, `<p class="chain-rule">每多 1 座上游建筑，直接下游产出 +12%。上游每 5 级再 +4%。多路输入相加，再乘收敛传导倍率。</p>
        <div class="chain-subject">${nodeDef(id).name}</div>${renderChain(id, true)}`);
      return;
    }
    statRateEl.textContent = `${BN.format(data.totalRate)}/s`;
    statPerMinEl.textContent = `${BN.format(data.perMin)}/m`;
    statRunEarnedEl.textContent = `${BN.format(data.runEarned)} ${lDef.currencyUnit}`;
    statMultEl.textContent = `×${BN.format(data.mods.prodMult)}`;
    const compPart = BN.gt(data.mods.compressedBoost, BN.from(1))
      ? ` · 压缩 ×${BN.format(data.mods.compressedBoost)}`
      : '';
    statMultDetailEl.textContent = `光环 ×${BN.format(data.mods.auraMult)} · 底蕴 ×${BN.format(data.mods.msLayerMult)}(${data.mods.totalMilestones}项)${compPart} · 速度 ${formatSpeed(data.mods.speedMult)}`;

    drawIncomeChart(data.history, '#4EA87E');

    if (data.items.length === 0) {
      for (let i = 0; i < RANK_POOL_SIZE; i++) rankPool[i].el.style.display = 'none';
      rankEmptyEl.innerHTML = '尚未建造自动产线<br/>先点击【手动点击】积攒点数并建造【伐木】';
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
        slot.fill.style.transform = `scaleX(${(Math.max(0, Math.min(100, it.pct)) / 100).toFixed(3)})`;
        slot.name.textContent = it.name;
        slot.val.textContent = `${it.pct.toFixed(1)}%`;
        slot.subLeft.textContent = it.isCiv ? `叠层 ×${it.count}` : `×${it.count} · Lv.${it.level}`;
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
  function renderLayerTabs() {
    const st = Engine.getState();
    layerTabsEl.innerHTML = HB.LAYERS.map(layer => {
      const unlocked = st.layers[layer.id].unlocked;
      const active = st.activeLayer === layer.id;
      const core = Engine.getCivBlockForLayer(layer.id - 1);
      const looping = core && st.civBlocks[core.id].automations.auto_loop;
      return `<button class="layer-tab ${active ? 'active' : ''}" data-layer="${layer.id}" aria-pressed="${active}" ${unlocked ? '' : 'disabled'}>
        <span class="layer-code">${layer.code}</span><strong>${layer.shortName}</strong>
        ${looping ? '<span class="auto-loop-dot" title="自循环运行中"></span>' : unlocked ? '' : '<small>锁定</small>'}
      </button>`;
    }).join('');
  }
  layerTabsEl.addEventListener('click', event => {
    const button = event.target.closest('[data-layer]');
    if (button) switchLayer(Number(button.dataset.layer));
  });

  function switchLayer(layerId) {
    const st = Engine.getState();
    if (!st.layers[layerId].unlocked) return;
    armedTileId = revealedTileId = null;
    st.activeLayer = layerId;
    st.selectedId = Engine.getOriginIdOfLayer(layerId);
    rebuildLayerScene(true);
    renderLayerTabs();
    renderStatsPanel();
    renderInspector(true);
    centerOnNode(st.selectedId);
  }

  function renderEraNav() {
    const st = Engine.getState();
    const eras = HB.ERAS.filter(e => e.layer === st.activeLayer);
    eraNavEl.innerHTML = eras.map(e =>
      `<button class="era-pill" data-focus="${e.focusId}">${e.zoneTitle}</button>`
    ).join('');

    eraNavEl.querySelectorAll('.era-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const fid = btn.dataset.focus;
        centerOnNode(fid);
        if (Engine.isBlockVisible(fid)) selectNode(fid, { center: true, open: false });
      });
    });
  }

  function updateHud() {
    const st = Engine.getState();
    discoveredEl.textContent = Engine.getDiscoveredCount();
    const mods = Engine.getCachedMods(st.activeLayer);
    layerBuffBadge.textContent = `产出 ×${BN.format(mods.prodMult)} · 速度 ${formatSpeed(mods.speedMult)}`;

    const lDef = Engine.getLayerDef(st.activeLayer);
    renderWallet();
    if (!lDef.collapseTarget) {
      const complete = Engine.isNodeUnlocked('b108');
      btnCollapse.disabled = true;
      btnCollapse.classList.remove('ready');
      btnCollapseLabel.textContent = '永恒创世';
      collapsePct.textContent = complete ? '100%' : '终层';
      btnCollapse.style.setProperty('--collapse-progress', complete ? '100%' : '0%');
    } else {
      const ready = Engine.canCollapse(st.activeLayer);
      const pct = Math.floor(Engine.getCollapseProgress(st.activeLayer) * 100);
      btnCollapse.style.setProperty('--collapse-progress', pct + '%');
      btnCollapse.disabled = !ready;
      btnCollapse.classList.toggle('ready', ready);
      btnCollapseLabel.textContent = lDef.collapseName;
      collapsePct.textContent = ready ? '可坍缩!' : `${pct}%`;
    }

  }

  function renderWallet() {
    const st = Engine.getState();
    const layer = Engine.getLayerDef(st.activeLayer);
    const account = st.layers[layer.id];
    wallet.caption.textContent = layer.currencyName + '余额';
    wallet.layer.textContent = layer.code + ' ' + layer.shortName;
    wallet.balance.textContent = BN.format(account.currency);
    wallet.unit.textContent = layer.currencyUnit;
    wallet.rate.textContent = BN.format(Engine.getLayerIncomeRate(layer.id)) + '/s';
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

  function renderCivInspector(def, block, unit) {
    const tech = Engine.getIterTechPreview(def.id);
    const converged = block.techLevel >= 10;
    const y = Engine.getBlockYield(def.id);
    const cycle = Engine.getBlockCycle(def.id);
    const currentRate = Engine.getBlockIncomeRate(def.id);
    const detail = Engine.getBlockYieldBreakdown(def.id);
    const formula = `叠层 ×${detail.stacks.toFixed(2)} · 自动升级 ×${detail.automatic.toFixed(2)} · 全层 ×${BN.format(detail.production)} · 速度 ${formatSpeed(detail.speed)}`;
    const techRows = Engine.getConvergenceTechList(def.id).map(item => {
      const complete = item.tier <= block.techLevel;
      return `<div class="auto-item ${complete ? 'active' : ''}"><div class="auto-item-top">
        <strong>${item.tier}. ${item.name}</strong><span>${complete ? '已完成' : item.cost + ' ' + unit}</span>
        </div><div class="auto-desc">${item.desc}</div></div>`;
    }).join('');
    const controls = converged ?
      `<button class="btn-secondary free-action" data-action="pulse"><strong>脉冲充能</strong><span>+${BN.format(y.click)} ${unit} / 次</span></button>
        ${buyControlsHtml()}${actionButton('upgrade', true)}` : actionButton('tech', true);
    return `<section class="insp-card">${inspectorHeading(def, `收敛 ${block.techLevel}/10 · 叠层 ×${block.stacks} · Lv.${block.level}`)}
      <div class="stat-grid">${statBox('净秒产', '+' + BN.format(currentRate) + '/s', 'green', 'insp-civ-rate')}
      ${converged ? statBox('周期产出 · ' + cycle.toFixed(2) + 's', BN.format(y.auto)) : statBox('下一阶科技', tech.nextName)}</div>
      ${converged ? `<p class="formula" aria-label="倍率构成">${formula}</p>` : ''}
      <div class="trait-box">L${def.sourceLayer} 反哺 · ${tech.summary}</div>
      <div class="action-stack">${controls}
        <button class="btn-secondary free-action" data-layer-jump="${def.sourceLayer}"><strong>返回 L${def.sourceLayer} 文明</strong><span>${converged ? '自动循环' : '+1 ' + unit + ' / 轮'}</span></button>
      </div></section>
      <section class="insp-card"><h2>十阶文明收敛科技</h2>
        <p class="empty-note">完成十阶后，下层自循环，本层开启自动产出与后续建筑。</p>
        <div class="auto-list">${techRows}</div></section>
      <section class="insp-card inspector-chain">${renderChain(def.id, false)}</section>`;
  }

  function renderNormalInspector(def, block, detail) {
    const id = def.id;
    const era = HB.ERAS[def.era - 1];
    const y = Engine.getBlockYield(id);
    const cycle = Engine.getBlockCycle(id);
    const rate = Engine.getBlockIncomeRate(id);
    const isOrigin = id === 'b001';
    const status = block.unlocked ? `×${detail.effCount} · Lv.${detail.effLevel}` : '待建造';
    const formula = `上游 ×${detail.parent.toFixed(2)} · 自身里程碑 ×${detail.milestone.toFixed(2)} · 联动 ×${detail.synergy.toFixed(2)} · 特性期望 ×${detail.trait.toFixed(2)} · 全层 ×${BN.format(detail.production)} · 速度 ${formatSpeed(detail.speed)}`;
    const levelMarks = Engine.LEVEL_MILESTONES.map(level => [`Lv.${level}`, detail.effLevel >= level]);
    const milestones = [...[2, 3, 5].map(count => [`×${count}`, detail.effCount >= count]), ...levelMarks]
      .map(([label, done]) => `<span class="ms-chip ${done ? 'done' : ''}">${label}</span>`).join('');
    const controls = block.unlocked ?
      `${isOrigin ? `<button class="btn-secondary free-action" data-action="pulse"><strong>手动点击</strong><span>+${BN.format(y)} / 次</span></button>` : ''}
        ${buyControlsHtml()}${actionButton('upgrade', true)}${isOrigin ? '' : actionButton('expand', false)}` :
      actionButton('build', true);
    return `<section class="insp-card">${inspectorHeading(def, era.name + ' · ' + status)}
      ${block.unlocked ? `<div class="stat-grid">
        ${statBox(cycle ? '周期产出 · ' + cycle.toFixed(2) + 's' : '单次点击', BN.format(y))}
        ${statBox('净秒产', BN.format(rate) + '/s', 'green')}
      </div><p class="formula" aria-label="倍率构成">${formula}</p>` : ''}
      ${def.trait?.label ? `<div class="trait-box">${def.trait.label}</div>` : ''}
      <div class="action-stack">${controls}</div>
      ${block.unlocked ? `<div class="milestone-row" aria-label="方块里程碑">${milestones}</div>` : ''}
      </section><section class="insp-card inspector-chain">${renderChain(id, false)}</section>`;
  }

  let actionRefs = [];
  let previewCache = new Map();

  function renderInspector(force) {
    const st = Engine.getState();
    const id = st.selectedId;
    const def = nodeDef(id);
    if (!def) return;
    const civ = HB.CIV_BLOCKS[id];
    const block = civ ? st.civBlocks[id] : st.blocks[id];
    const detail = civ ? null : Engine.getBlockYieldBreakdown(id);
    const mods = Engine.getCachedMods(def.layer);
    const links = [...(def.parents || []), ...(HB.CHILDREN[id] || []), ...(synergyDependents.get(id) || []),
      ...(def.trait?.type === 'synergy' ? [def.trait.target] : [])];
    const signature = [id, block.unlocked, block.level, block.count, block.techLevel, block.stacks,
      detail?.effLevel, detail?.effCount, detail?.parent, detail?.synergy, mods.speedMult,
      BN.format(mods.prodMult), BN.format(Engine.getBlockIncomeRate(id)),
      ...links.map(link => {
        const entry = st.blocks[link] || st.civBlocks[link];
        return [entry.unlocked, entry.count, entry.level, entry.techLevel].join('/');
      })].join('|');
    if (force || signature !== lastInspectorSig) {
      if (!lastInspectorSig.startsWith(id + '|')) inspectorEl.scrollTop = 0;
      lastInspectorSig = signature;
      previewCache = new Map();
      inspectorEl.innerHTML = civ ? renderCivInspector(def, block, Engine.getLayerDef(def.layer).currencyUnit) :
        renderNormalInspector(def, block, detail);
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
    renderWallet();
    updateInspectorDynamic();
  }

  function getActionQuote(id, action) {
    const st = Engine.getState();
    if (action === 'build') {
      return { label: '建造', cost: Engine.getBlockUnlockCost(id), ready: Engine.canReachLockedBlock(id), reason: '前置方块或文明收敛尚未完成' };
    }
    if (action === 'expand') {
      const count = st.blocks[id].count;
      const ready = count < Number.MAX_SAFE_INTEGER;
      return { label: ready ? `扩建 · ×${count} → ×${count + 1}` : '扩建', cost: Engine.getExpandCost(id), ready, reason: '已达扩建上限' };
    }
    if (action === 'tech') {
      const tech = Engine.getIterTechPreview(id);
      return { label: `研发 ${tech.level + 1}/10 · ${tech.nextName}`, cost: BN.from(1), ready: true, preview: '提升下层反哺' };
    }
    const quote = Engine.getUpgradeCost(id, st.buyAmount);
    // MAX returns a zero quote when one level is unaffordable. Show that next level's funding target.
    const next = st.buyAmount === 'max' && !quote.count ? Engine.getUpgradeCost(id, 1) : quote;
    const label = next.targetLevel ? `升级 · 直达 Lv.${next.targetLevel}` : `升级 · +${next.count} 级`;
    return { label, cost: next.cost, ready: next.count > 0, levels: next.count, reason: '已达等级上限' };
  }

  function previewText(id, action, quote) {
    if (quote.preview) return quote.preview;
    const key = action + ':' + (quote.levels || 1);
    if (previewCache.has(key)) return previewCache.get(key);
    const preview = Engine.getPurchasePreview(id, action, quote.levels);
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

  function updateInspectorDynamic() {
    const st = Engine.getState();
    const id = st.selectedId;
    const def = nodeDef(id);
    if (!def) return;
    const layer = st.layers[def.layer];
    const currency = Engine.getLayerDef(def.layer).currencyUnit;
    const rate = Engine.getLayerIncomeRate(def.layer);
    for (const ref of actionRefs) {
      const quote = getActionQuote(id, ref.action);
      const affordable = BN.gte(layer.currency, quote.cost);
      const funding = !affordable;
      const ratio = funding ? BN.toNumber(BN.div(layer.currency, quote.cost)) : 1;
      ref.button.disabled = !quote.ready || funding;
      ref.label.textContent = quote.label;
      ref.cost.textContent = '费用 ' + BN.format(quote.cost) + ' ' + currency;
      ref.track.hidden = !funding;
      ref.track.firstElementChild.style.width = Math.max(0, Math.min(100, ratio * 100)) + '%';
      if (funding) {
        const shortfall = BN.sub(quote.cost, layer.currency);
        const noRate = ref.action === 'tech' ? '可通过下层坍缩获取' : '暂无自动产出';
        const eta = BN.isZero(rate) ? noRate : '约 ' + BN.format(BN.ceil(BN.div(shortfall, rate))) + 's 可买';
        ref.balance.textContent = '还差 ' + BN.format(shortfall) + ' · ' + (quote.ready ? eta : quote.reason);
      } else if (quote.ready) {
        const share = BN.isZero(layer.currency) ? 0 : BN.toNumber(BN.div(quote.cost, layer.currency)) * 100;
        ref.balance.textContent = '占余额 ' + (share > 0 && share < 0.01 ? '<0.01%' : percent(share));
      } else {
        ref.balance.textContent = quote.reason;
      }
      ref.preview.textContent = quote.ready && affordable ? previewText(id, ref.action, quote) : '';
    }
  }

  function openModal(title, bodyHtml, footerHtml) {
    modalTitle.textContent = title;
    modalBody.innerHTML = bodyHtml;
    modalFooter.innerHTML = footerHtml || '<button class="btn" id="m-ok">关闭</button>';
    modalBackdrop.classList.remove('hidden');
    const okBtn = document.getElementById('m-ok');
    if (okBtn) okBtn.onclick = closeModal;
  }

  function closeModal() {
    modalBackdrop.classList.add('hidden');
  }

  modalClose.onclick = closeModal;
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  function showCollapseModal() {
    const st = Engine.getState();
    const lid = st.activeLayer;
    const lDef = Engine.getLayerDef(lid);
    const civDef = Engine.getCivBlockForLayer(lid);
    if (!Engine.canCollapse(lid) || !civDef) return;

    const currentStacks = st.civBlocks[civDef.id].stacks;
    const nextLayerDef = Engine.getLayerDef(lid + 1);
    openModal(
      `${lDef.collapseName} · 递归压缩`,
      `
        <p>${lDef.collapseDesc}</p>
        <div class="trait-box">
          <strong>本次收益：</strong>【${civDef.name}】叠层 <strong>×${currentStacks} → ×${currentStacks + 1}</strong>，并获得 <strong>+1 ${nextLayerDef.currencyName}</strong><br/>
          <strong>收敛流程：</strong>前 10 次坍缩获得的 ${nextLayerDef.currencyName} 用于研发 10 阶收敛科技（附带本层提速与自动化）；点满 10 阶后，下层彻底自动化并正式解锁 ${nextLayerDef.name} 建筑群！
        </div>
      `,
      `
        <button class="btn" id="m-cancel">稍后再说</button>
        <button class="btn btn-collapse ready" id="m-confirm">确认执行 ${lDef.collapseName}</button>
      `
    );
    document.getElementById('m-cancel').onclick = closeModal;
    document.getElementById('m-confirm').onclick = () => {
      Engine.doCollapse(lid);
      armedTileId = revealedTileId = null;
        closeModal();
      rebuildLayerScene(true);
      renderLayerTabs();
      renderStatsPanel();
      renderInspector(true);
      centerOnNode(Engine.getState().selectedId);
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
      .filter(l => !BN.isZero(report.gained[l.id]))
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
    if (e.button !== 0) return;
    if (e.target.closest('.tile') || e.target.closest('#viewport-dock') || e.target.closest('#view-lens') || e.target.closest('#perf-hud')) return;
    isDragging = true;
    const cam = cameras[Engine.getState().activeLayer];
    dragStart = { x: e.clientX, y: e.clientY, camX: cam.x, camY: cam.y };
  });

  window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const lid = Engine.getState().activeLayer;
    const cam = cameras[lid];
    cam.x = dragStart.camX + (e.clientX - dragStart.x);
    cam.y = dragStart.camY + (e.clientY - dragStart.y);
    applyCamera(lid);
  });

  window.addEventListener('mouseup', () => { isDragging = false; });

  viewport.addEventListener('wheel', (e) => {
    if (e.target.closest('#viewport-dock') || e.target.closest('#view-lens')) return;
    e.preventDefault();
    const lid = Engine.getState().activeLayer;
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
    const lid = Engine.getState().activeLayer;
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
      const cam = cameras[Engine.getState().activeLayer];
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
    const lid = Engine.getState().activeLayer;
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
      const cam = cameras[Engine.getState().activeLayer];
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
    if (target) selectNode(target.dataset.jump, { center: true });
  }
  intelAuras.addEventListener('click', handleJump);
  intelChain.addEventListener('click', handleJump);
  inspectorEl.addEventListener('click', event => {
    handleJump(event);
    const action = event.target.closest('[data-action]');
    const layerJump = event.target.closest('[data-layer-jump]');
    if (action) performAction(Engine.getState().selectedId, action.dataset.action);
    if (layerJump) switchLayer(Number(layerJump.dataset.layerJump));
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

  function syncBuyAmountButtons(notifyNodeId) {
    const st = Engine.getState();
    if (!Engine.isBuyAmountUnlocked(st.buyAmount)) {
      st.buyAmount = 1;
    }
    const curAmt = String(st.buyAmount);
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
        spawnFloatingText(notifyNodeId, `解锁 ${meta.label} 升级!`, 'stack', true);
      }
    });
    prevBuyUnlocked = nextUnlocked;
  }

  document.getElementById('app').addEventListener('click', event => {
    const btn = event.target.closest('[data-buy-controls] [data-amt]');
    if (!btn || !startupComplete) return;
    const amt = parseBuyAmount(btn.dataset.amt);
    if (!Engine.isBuyAmountUnlocked(amt)) return;
    Engine.getState().buyAmount = amt;
    syncBuyAmountButtons();
    updateInspectorDynamic();
  });

  document.getElementById('btn-zoom-in').onclick = () => {
    const lid = Engine.getState().activeLayer;
    cameras[lid].scale = Math.min(2.0, cameras[lid].scale + 0.15);
    applyCamera(lid);
  };
  document.getElementById('btn-zoom-out').onclick = () => {
    const lid = Engine.getState().activeLayer;
    cameras[lid].scale = Math.max(0.35, cameras[lid].scale - 0.15);
    applyCamera(lid);
  };
  document.getElementById('btn-center').onclick = () => {
    const lid = Engine.getState().activeLayer;
    cameras[lid].scale = 1;
    centerOnNode(Engine.getOriginIdOfLayer(lid));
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
      armedTileId = revealedTileId = null;
      closeModal();
      syncBuyAmountButtons();
      rebuildLayerScene(true);
      renderLayerTabs();
      renderStatsPanel();
      renderInspector(true);
      centerOnNode(Engine.getState().selectedId);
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

  // Engine events
  Engine.on('produce', (ev) => {
    if (ev.layer !== Engine.getState().activeLayer && !isBenchMode) return;
    if (HB.TileVFX && HB.TileVFX.triggerPulse) HB.TileVFX.triggerPulse(ev.id, ev.kind);
    const isClick = ev.kind === 'click' && !ev.isAuto;
    if (!isClick) flashTile(ev.id);

    if (ev.kind === 'crit') {
      spawnFloatingText(ev.id, `CRIT +${BN.format(ev.amount)}!`, 'crit', true);
    } else if (ev.kind === 'surge') {
      spawnFloatingText(ev.id, `富矿 +${BN.format(ev.amount)}!`, 'surge', true);
    } else {
      spawnFloatingText(ev.id, `+${BN.format(ev.amount)}`, '', isClick);
    }
  });

  Engine.on('stackUp', (ev) => {
    if (ev.layer === Engine.getState().activeLayer) {
      if (HB.TileVFX && HB.TileVFX.triggerPulse) HB.TileVFX.triggerPulse(ev.civId, 'stack');
      spawnFloatingText(ev.civId, `叠层 +1 (×${ev.stacks})!`, 'stack', true);
    }
    renderLayerTabs();
  });

  Engine.on('unlock', (ev) => {
    syncBuyAmountButtons(ev.layer === Engine.getState().activeLayer ? ev.id : null);
    if (ev.layer === Engine.getState().activeLayer) {
      sceneDirty = true;
    }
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
    const st = Engine.beginBenchmark();

    // Unlock all 4 layers, all 108 blocks, all 3 civ origins, and all automations (in-memory only!)
    for (let lid = 1; lid <= 4; lid++) {
      st.layers[lid].unlocked = true;
      st.layers[lid].currency = BN.from('1e50');
    }
    for (const cid of Object.keys(HB.CIV_BLOCKS)) {
      st.civBlocks[cid].unlocked = true;
      st.civBlocks[cid].stacks = 10;
      st.civBlocks[cid].techLevel = 10;
      st.civBlocks[cid].level = 10;
      for (const k of Object.keys(st.civBlocks[cid].automations)) {
        st.civBlocks[cid].automations[k] = true;
      }
    }

    // Arrange all 108 blocks into a compact 12x9 miniature grid on Layer 1
    for (const b of Engine.getLayerBlocks(1)) {
      st.blocks[b.id].unlocked = true;
      st.blocks[b.id].count = 3;
      st.blocks[b.id].level = 20;
      st.discovered[b.id] = true;
    }

    // Recompute mods cleanly
    nodePosCache = Object.create(null);
    if (Engine.invalidateMods) Engine.invalidateMods();
    Engine.getLayerModifiers(1);
    st.activeLayer = 1;
    st.selectedId = 'b001';

    const rect = viewport.getBoundingClientRect();
    cameras[1].scale = Math.max(0.22, Math.min(0.52, (rect.width - 36) / (12 * GRID_X), (rect.height - 130) / (9 * GRID_Y)));
    syncBuyAmountButtons();
    rebuildLayerScene(true);
    renderLayerTabs();
    renderStatsPanel(true);
    renderInspector(true);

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

      const sceneUpdated = sceneDirty;
      if (sceneUpdated) {
        rebuildLayerScene(false);
        updateHud();
        renderStatsPanel(false);
        renderInspector(true);
        lastStatsTime = now;
      }

      if (HB.TileVFX) {
        const stNow = Engine.getState();
        HB.TileVFX.render(now, tileDomMap, getNodePos, cameras[stNow.activeLayer], stNow, TILE_SIZE, lens);
      }

      if (now - lastMetaTime > 250) {
        if (!sceneUpdated) {
          updateTilesMeta();
          updateHud();
        }
        renderInspector(false);
        lastMetaTime = now;
      }
      updateTileProgressOnly();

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
    syncBuyAmountButtons();
    if (bench) {
      startBench108Mode();
    } else {
      refreshSaveStatus();
      renderLayerTabs();
      rebuildLayerScene(true);
      renderStatsPanel(true);
      renderInspector(true);
      centerOnNode(Engine.getState().selectedId);
      if (offlineReport) showOfflineModal(offlineReport);
    }
    lastMetaTime = lastSaveTime = lastStatsTime = lastFrameTime = performance.now();
    lastWallTime = Date.now();
    requestAnimationFrame(loop);
  }

  if (typeof location !== 'undefined' && location.search.indexOf('bench=1') !== -1) {
    startGame(true);
  } else {
    withSaveLock(() => startGame(false), () => startGame(false, true));
  }
})(typeof window !== 'undefined' ? window : globalThis);
