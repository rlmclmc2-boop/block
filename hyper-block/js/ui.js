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
  const quickbarEl = document.getElementById('tile-quickbar');
  const perfHudEl = document.getElementById('perf-hud');
  const layerTabsEl = document.getElementById('layer-tabs');
  const eraNavEl = document.getElementById('era-nav');
  const inspectorPanel = document.getElementById('inspector');
  const btnCloseInspector = document.getElementById('btn-close-inspector');
  const inspectorEl = document.getElementById('inspector-content');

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
      statsPanel.classList.add('collapsed');
      inspectorPanel.classList.remove('mobile-closed');
    }
  }

  let lastWasMobile = isMobileLayout();
  let viewportRect = null;
  function getViewportRect() {
    if (!viewportRect) viewportRect = viewport.getBoundingClientRect();
    return viewportRect;
  }
  function invalidateViewportLayout() {
    viewportRect = null;
    positionQuickbar();
    if (hoveredId) moveTooltip();
    if (HB.TileVFX && typeof ResizeObserver !== 'function') HB.TileVFX.resize();
  }
  window.addEventListener('resize', () => {
    const nowMobile = isMobileLayout();
    if (nowMobile !== lastWasMobile) {
      lastWasMobile = nowMobile;
      if (nowMobile) {
        statsPanel.classList.add('collapsed');
        if (inspectorPanel) inspectorPanel.classList.add('mobile-closed');
      } else {
        if (inspectorPanel) inspectorPanel.classList.remove('mobile-closed');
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
  let sceneDirty = false;
  const tileDomMap = new Map();
  let lastInspectorSig = '';
  let inspRefs = null; // Targeted refs for in-place dynamic updates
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
    const cx = ORIGIN_X + def.gx * GRID_X;
    const cy = ORIGIN_Y + def.gy * GRID_Y;
    pos = {
      cx,
      cy,
      left: cx - TILE_SIZE / 2,
      top: cy - TILE_SIZE / 2,
      size: TILE_SIZE,
      gy: def.gy
    };
    nodePosCache[id] = pos;
    return pos;
  }

  function applyCamera(layerId) {
    const cam = cameras[layerId];
    canvasWorld.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.scale})`;
    const cellW = GRID_X * cam.scale;
    const cellH = GRID_Y * cam.scale;
    const ox = cam.x + (ORIGIN_X - GRID_X / 2) * cam.scale;
    const oy = cam.y + (ORIGIN_Y - GRID_Y / 2) * cam.scale;
    viewport.style.setProperty('--grid-w', cellW.toFixed(3) + 'px');
    viewport.style.setProperty('--grid-h', cellH.toFixed(3) + 'px');
    viewport.style.setProperty('--grid-ox', ox.toFixed(3) + 'px');
    viewport.style.setProperty('--grid-oy', oy.toFixed(3) + 'px');
    viewport.classList.toggle('zoom-lod', cam.scale < 0.8);
    btnCenter.textContent = Math.round(cam.scale * 100) + '%';
    if (quickbarId && !quickbarEl.classList.contains('hidden') && !isMobileLayout()) {
      positionQuickbar();
    }
  }

  function centerOnNode(id) {
    const def = HB.CIV_BLOCKS[id] || Engine.getBlockDef(id);
    if (!def) return;
    const pos = getNodePos(id);
    const rect = getViewportRect();
    const cam = cameras[def.layer];
    cam.x = rect.width * (isMobileLayout() ? 0.5 : 0.38) - pos.cx * cam.scale;
    cam.y = rect.height * (isMobileLayout() ? 0.44 : 0.45) - pos.cy * cam.scale;
    applyCamera(def.layer);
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
    for (const cid of Object.keys(HB.CIV_BLOCKS)) {
      const cDef = HB.CIV_BLOCKS[cid];
      if (cDef.layer === layerId && st.civBlocks[cid].unlocked) {
        visibleIds.push(cid);
      }
    }
    const layerBlocks = Engine.getLayerBlocks(layerId);
    for (let i = 0; i < layerBlocks.length; i++) {
      const b = layerBlocks[i];
      if (Engine.isBlockVisible(b.id)) {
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
      plate.style.borderColor = 'rgba(0, 240, 255, 0.25)';

      const lbl = document.createElement('div');
      lbl.className = 'zone-label';
      lbl.style.setProperty('--zone-color', '#00f0ff');
      lbl.textContent = 'BENCH // 108 FULL MATRIX';
      plate.appendChild(lbl);
      zonesLayer.appendChild(plate);
      if (HB.TileVFX && HB.TileVFX.setZones) {
        HB.TileVFX.setZones([{ eraId: 0, color: '#00f0ff', minX: minX - 14, minY: minY - 14, maxX: maxX + 14, maxY: maxY + 14, isBench: true }]);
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

    const st = Engine.getState();
    const zoneList = [];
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
      plate.style.borderColor = era.color + '40';

      const hasTopNeighbor = occupiedCells.has(`${minGx},${minGy - 1}`) || occupiedCells.has(`${minGx + 1},${minGy - 1}`);
      const lbl = document.createElement('div');
      lbl.className = hasTopNeighbor ? 'zone-label bottom-tab' : 'zone-label';
      lbl.style.setProperty('--zone-color', era.color);
      lbl.textContent = `${era.zoneCode} // ${era.zoneTitle}`;
      plate.appendChild(lbl);

      zonesLayer.appendChild(plate);
      zoneList.push({ eraId: era.id, color: era.color, minX: x0, minY: y0, maxX: x1, maxY: y1, isBench: false });
    }
    if (HB.TileVFX && HB.TileVFX.setZones) HB.TileVFX.setZones(zoneList);
  }

  let quickbarId = null;
  let quickbarSig = '';
  let qbRefs = null;
  let quickbarHideTimer = null;
  let suppressClickUntil = 0;

  function createTileElement(id) {
    const isCiv = !!HB.CIV_BLOCKS[id];
    const def = isCiv ? HB.CIV_BLOCKS[id] : Engine.getBlockDef(id);
    const pos = getNodePos(id);

    const el = document.createElement('div');
    el.className = `tile ${isCiv ? 'civ-origin' : ''}`;
    el.style.left = pos.left + 'px';
    el.style.top = pos.top + 'px';
    el.style.zIndex = String(10 + pos.gy + 10);
    el.dataset.id = id;
    el.dataset.era = isCiv ? '0' : String(def.era);

    const tType = def.trait ? def.trait.type : '';
    let role = 'prod';
    if (isCiv || tType === 'clicker') role = 'core';
    else if (tType === 'hub' || id === 'b042' || id === 'b066' || id === 'b088' || id === 'b108') role = 'hub';
    else if (tType === 'global_mult' || tType === 'global_speed') role = 'aura';
    else if (tType === 'crit' || tType === 'surge') role = 'burst';
    else if (tType === 'synergy') role = 'synergy';
    el.dataset.role = role;

    el.innerHTML = `
      <div class="tile-dots"><span class="tile-dot-up"></span><span class="tile-dot-exp"></span></div>
      <div class="tile-liquid"></div>
      <span class="tile-badge"></span>
      <div class="tile-icon">${def.icon}</div>
      <div class="tile-name">${def.name}</div>
      <div class="tile-cost"></div>
      <div class="tile-bar"><div class="tile-bar-fill"></div></div>
    `;

    el.addEventListener('click', (e) => {
      if (performance.now() < suppressClickUntil) return;
      e.stopPropagation();
      const st = Engine.getState();
      st.selectedId = id;

      if (isTouchDevice()) {
        if ((isCiv && st.civBlocks[id].techLevel >= 10) || id === 'b001') {
          Engine.clickBlock(id, false);
          bounceTile(el);
        } else if (!isCiv && !st.blocks[id].unlocked) {
          if (Engine.canUnlockBlock(id) && quickbarId === id) {
            if (Engine.unlockOrExpandBlock(id)) {
              bounceTile(el);
              renderStatsPanel();
            }
          }
        }
        showQuickbar(id, true);
        updateTilesMeta();
        renderInspector(true);
        return;
      }

      // Desktop direct left-click interaction
      if (isCiv) {
        if (st.civBlocks[id].techLevel >= 10) {
          Engine.clickBlock(id, false);
          bounceTile(el);
        } else if (Engine.buyConvergenceTech(id)) {
          bounceTile(el);
          spawnFloatingText(id, '收敛 +1!', 'surge', true);
          renderLayerTabs();
          renderStatsPanel();
        }
      } else if (id === 'b001') {
        Engine.clickBlock(id, false);
        bounceTile(el);
      } else if (!st.blocks[id].unlocked) {
        if (Engine.unlockOrExpandBlock(id)) {
          bounceTile(el);
          renderStatsPanel();
        }
      } else {
        const prevLv = st.blocks[id].level;
        if (Engine.upgradeBlock(id)) {
          const gained = st.blocks[id].level - prevLv;
          bounceTile(el);
          spawnFloatingText(id, `Lv.+${gained}`, 'surge', true);
          renderStatsPanel();
        }
      }

      updateTilesMeta();
      renderInspector(true);
      if (hoveredId === id) {
        renderTooltipContent();
        moveTooltip(e);
      }
      showQuickbar(id, true);
    });

    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const st = Engine.getState();
      st.selectedId = id;

      if (!isCiv && !st.blocks[id].unlocked) {
        if (Engine.unlockOrExpandBlock(id)) {
          bounceTile(el);
          renderStatsPanel();
        }
      } else if (!isCiv && id !== 'b001' && st.blocks[id].unlocked) {
        if (Engine.unlockOrExpandBlock(id)) {
          bounceTile(el);
          spawnFloatingText(id, `扩建 ×${st.blocks[id].count}!`, 'stack', true);
          renderStatsPanel();
        }
      } else if (id === 'b001' || (isCiv && st.civBlocks[id].techLevel >= 10)) {
        const prevLv = isCiv ? st.civBlocks[id].level : st.blocks[id].level;
        if (Engine.upgradeBlock(id)) {
          const curLv = isCiv ? st.civBlocks[id].level : st.blocks[id].level;
          bounceTile(el);
          spawnFloatingText(id, `Lv.+${curLv - prevLv}`, 'surge', true);
          renderStatsPanel();
        }
      }

      updateTilesMeta();
      renderInspector(true);
      if (hoveredId === id) {
        renderTooltipContent();
        moveTooltip(e);
      }
      showQuickbar(id, true);
    });

    el.addEventListener('mouseenter', (e) => {
      if (isTouchDevice()) return;
      hoveredId = id;
      cancelHideQuickbar();
      renderTooltipContent();
      moveTooltip(e);
      showQuickbar(id, false);
    });
    el.addEventListener('mousemove', (e) => {
      if (isTouchDevice()) return;
      moveTooltip(e);
    });
    el.addEventListener('mouseleave', () => {
      if (isTouchDevice()) return;
      hoveredId = null;
      tooltipEl.classList.add('hidden');
      scheduleHideQuickbar();
    });

    blocksLayer.appendChild(el);
    tileDomMap.set(id, {
      el,
      isCiv,
      barFill: el.querySelector('.tile-bar-fill'),
      badge: el.querySelector('.tile-badge'),
      costEl: el.querySelector('.tile-cost'),
      lastBarPct: -1,
      cache: {
        unlocked: null,
        affordable: null,
        selected: null,
        tier: null,
        hyper: null,
        badge: null,
        cost: null,
        canUp: null,
        canExp: null
      }
    });
  }

  function renderTooltipContent() {
    if (!hoveredId || isTouchDevice()) return;
    const st = Engine.getState();
    const isCiv = !!HB.CIV_BLOCKS[hoveredId];
    const def = isCiv ? HB.CIV_BLOCKS[hoveredId] : Engine.getBlockDef(hoveredId);
    if (!def) return;

    const lDef = Engine.getLayerDef(st.activeLayer);
    const mods = Engine.getCachedMods(st.activeLayer);
    let html = '';

    if (isCiv) {
      const cState = st.civBlocks[hoveredId];
      const converged = cState.techLevel >= 10;
      const cyc = Engine.getBlockCycle(hoveredId, mods);
      const y = Engine.getBlockYield(hoveredId, mods);
      if (converged) {
        html = `<strong>${def.icon} ${def.name}</strong> · 叠层 ×${cState.stacks} (Lv.${cState.level})<br/>自动: +${BN.format(y.auto)} / ${cyc.toFixed(1)}s · 点击: +${BN.format(y.click)}<div class="tooltip-hint">左键脉冲充能 · 右键直接升级</div>`;
      } else {
        html = `<strong>${def.icon} ${def.name}</strong> · 收敛进度 ${cState.techLevel}/10<br/>持有: ${BN.format(st.layers[def.layer].currency)} ${lDef.currencyUnit}<div class="tooltip-hint">左键研发下一阶收敛科技</div>`;
      }
    } else {
      const bState = st.blocks[hoveredId];
      if (!bState.unlocked) {
        html = `<strong>🔒 ${def.name}</strong><br/>建造消耗: ${BN.format(Engine.getBlockUnlockCost(hoveredId))} ${lDef.currencyUnit}<div class="tooltip-hint">左键直接建造</div>`;
      } else if (def.cycle === 0) {
        const y = Engine.getBlockYield(hoveredId, mods);
        html = `<strong>${def.icon} ${def.name}</strong> · Lv.${bState.level}<br/>点击产出: +${BN.format(y)} ${lDef.currencyUnit}<div class="tooltip-hint">左键点击产出 · 右键直接升级</div>`;
      } else {
        const y = Engine.getBlockYield(hoveredId, mods);
        const cyc = Engine.getBlockCycle(hoveredId, mods);
        const r = BN.div(y, BN.from(cyc));
        html = `<strong>${def.icon} ${def.name}</strong> ×${bState.count} · Lv.${bState.level}<br/>单次 +${BN.format(y)} (${cyc.toFixed(1)}s) · ${BN.format(r)}/s<div class="tooltip-hint">左键直接升级 · 右键加盖扩建</div>`;
      }
    }

    tooltipEl.innerHTML = html;
    tooltipEl.classList.remove('hidden');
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

  // ==================== FLOATING / BOTTOM TILE QUICK-ACTION BAR ====================
  function cancelHideQuickbar() {
    if (quickbarHideTimer) {
      clearTimeout(quickbarHideTimer);
      quickbarHideTimer = null;
    }
  }

  function scheduleHideQuickbar() {
    cancelHideQuickbar();
    quickbarHideTimer = setTimeout(() => {
      quickbarHideTimer = null;
      if (!hoveredId) hideQuickbar();
    }, 170);
  }

  function hideQuickbar() {
    cancelHideQuickbar();
    quickbarId = null;
    quickbarSig = '';
    qbRefs = null;
    if (quickbarEl) quickbarEl.classList.add('hidden');
  }

  function showQuickbar(id, force) {
    if (!quickbarEl) return;
    const def = HB.CIV_BLOCKS[id] || Engine.getBlockDef(id);
    if (!def || def.layer !== Engine.getState().activeLayer) {
      hideQuickbar();
      return;
    }
    cancelHideQuickbar();
    quickbarId = id;
    renderQuickbar(!!force);
    quickbarEl.classList.remove('hidden');
    positionQuickbar();
  }

  function positionQuickbar() {
    if (!quickbarEl || !quickbarId || quickbarEl.classList.contains('hidden')) return;
    if (isMobileLayout()) {
      quickbarEl.style.transform = '';
      return;
    }
    const def = HB.CIV_BLOCKS[quickbarId] || Engine.getBlockDef(quickbarId);
    const st = Engine.getState();
    if (!def || def.layer !== st.activeLayer) {
      hideQuickbar();
      return;
    }
    const pos = getNodePos(quickbarId);
    const cam = cameras[st.activeLayer];
    const vRect = getViewportRect();

    const tileScreenCx = cam.x + pos.cx * cam.scale;
    const tileScreenTop = cam.y + pos.top * cam.scale;
    const tileScreenBottom = cam.y + (pos.top + TILE_SIZE) * cam.scale;

    const qbWidth = quickbarEl.offsetWidth || 210;
    const qbHeight = quickbarEl.offsetHeight || 36;

    let x = tileScreenCx - qbWidth / 2;
    let y = tileScreenBottom + 8;

    const bottomLimit = vRect.height - 68;
    if (y + qbHeight > bottomLimit) {
      y = tileScreenTop - qbHeight - 8;
    }
    if (x < 8) x = 8;
    if (x + qbWidth > vRect.width - 8) x = Math.max(8, vRect.width - qbWidth - 8);
    if (y < 8) y = 8;

    quickbarEl.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  }

  function quickbarSubtitle(id, st) {
    if (HB.CIV_BLOCKS[id]) {
      const civ = st.civBlocks[id];
      return civ.techLevel >= 10 ? `×${civ.stacks} · Lv.${civ.level}` : `收敛 ${civ.techLevel}/10`;
    }
    const block = st.blocks[id];
    if (!block.unlocked) return '规划地基';
    return id === 'b001' ? `Lv.${block.level}` : `×${block.count} · Lv.${block.level}`;
  }

  function formatQuickbarUpgradeLabel(upInfo) {
    if (upInfo && upInfo.targetLevel != null) {
      return `⬆️ Lv.${upInfo.targetLevel} (+${upInfo.count})`;
    }
    return `⬆️ 升级 +${upInfo.count}`;
  }

  function formatInspectorUpgradeLabel(isCiv, upInfo) {
    if (upInfo && upInfo.targetLevel != null) {
      return `⬆️ 升至 Lv.${upInfo.targetLevel} (+${upInfo.count})`;
    }
    return isCiv ? `⬆️ 升级核心 (+${upInfo.count})` : `⬆️ 升级所有同类 (+${upInfo.count})`;
  }

  function renderQuickbar(force) {
    if (!quickbarEl || !quickbarId) return;
    const st = Engine.getState();
    const id = quickbarId;
    const isCiv = !!HB.CIV_BLOCKS[id];
    const def = isCiv ? HB.CIV_BLOCKS[id] : Engine.getBlockDef(id);
    if (!def || def.layer !== st.activeLayer) {
      hideQuickbar();
      return;
    }

    const lDef = Engine.getLayerDef(st.activeLayer);
    const sig = `${id}|${isCiv ? st.civBlocks[id].techLevel : st.blocks[id].unlocked}`;

    if (!force && sig === quickbarSig && qbRefs) {
      updateQuickbarDynamic();
      return;
    }
    quickbarSig = sig;

    let actionsHtml = '';
    if (isCiv) {
      const cState = st.civBlocks[id];
      if (cState.techLevel < 10) {
        const check = Engine.canBuyConvergenceTech(id);
        actionsHtml = `
          <button class="qb-btn qb-btn--up" id="qb-btn-up" ${check.ok ? '' : 'disabled'}>
            <span>🔬 研发 ${cState.techLevel + 1}/10</span>
            <span class="qb-cost" id="qb-up-cost">1 ${lDef.currencyUnit}</span>
          </button>
          <button class="qb-btn qb-btn--exp" id="qb-btn-exp">
            <span>🔭 返回 L${def.sourceLayer}</span>
          </button>
        `;
      } else {
        const upInfo = Engine.getUpgradeCost(id, st.buyAmount);
        actionsHtml = `
          <button class="qb-btn qb-btn--up" id="qb-btn-up" ${upInfo.affordable ? '' : 'disabled'}>
            <span id="qb-up-lbl">${formatQuickbarUpgradeLabel(upInfo)}</span>
            <span class="qb-cost" id="qb-up-cost">${BN.format(upInfo.cost)}</span>
          </button>
          <button class="qb-btn qb-btn--exp" id="qb-btn-exp">
            <span>🔭 进入 L${def.sourceLayer}</span>
          </button>
        `;
      }
    } else {
      const bState = st.blocks[id];
      if (!bState.unlocked) {
        const can = Engine.canUnlockBlock(id);
        actionsHtml = `
          <button class="qb-btn qb-btn--exp" id="qb-btn-exp" ${can ? '' : 'disabled'}>
            <span>🏗️ 建造</span>
            <span class="qb-cost" id="qb-exp-cost">${BN.format(Engine.getBlockUnlockCost(id))}</span>
          </button>
        `;
      } else {
        const eff = Engine.getEffectiveBlockStats(id);
        const upInfo = Engine.getUpgradeCost(id, st.buyAmount);
        const expCost = id === 'b001' ? null : Engine.getExpandCost(id);
        const canExp = expCost ? BN.gte(st.layers[def.layer].currency, expCost) : false;
        actionsHtml = `
          <button class="qb-btn qb-btn--up" id="qb-btn-up" ${upInfo.affordable ? '' : 'disabled'}>
            <span id="qb-up-lbl">${formatQuickbarUpgradeLabel(upInfo)}</span>
            <span class="qb-cost" id="qb-up-cost">${BN.format(upInfo.cost)}</span>
          </button>
          ${id !== 'b001' ? `
            <button class="qb-btn qb-btn--exp" id="qb-btn-exp" ${canExp ? '' : 'disabled'}>
              <span id="qb-exp-lbl">🏢 扩建 ×${eff.effCount + 1}</span>
              <span class="qb-cost" id="qb-exp-cost">${BN.format(expCost)}</span>
            </button>
          ` : ''}
        `;
      }
    }

    quickbarEl.innerHTML = `
      <div class="qb-header">
        <div class="qb-title">
          <span>${def.icon} ${def.name}</span>
          <span class="qb-sub">${quickbarSubtitle(id, st)}</span>
        </div>
        <div class="qb-header-actions">
          <button class="qb-mini-btn" id="qb-btn-detail">详情</button>
          <button class="qb-mini-btn" id="qb-btn-close" aria-label="关闭快捷栏">✕</button>
        </div>
      </div>
      <div class="qb-actions">${actionsHtml}</div>
    `;

    qbRefs = {
      id,
      isCiv,
      sub: quickbarEl.querySelector('.qb-sub'),
      upBtn: document.getElementById('qb-btn-up'),
      upLbl: document.getElementById('qb-up-lbl'),
      upCost: document.getElementById('qb-up-cost'),
      expBtn: document.getElementById('qb-btn-exp'),
      expLbl: document.getElementById('qb-exp-lbl'),
      expCost: document.getElementById('qb-exp-cost')
    };

    const detailBtn = document.getElementById('qb-btn-detail');
    if (detailBtn) {
      detailBtn.onclick = (e) => {
        e.stopPropagation();
        Engine.getState().selectedId = id;
        renderInspector(true);
        openMobileInspector();
        hideQuickbar();
      };
    }
    const closeBtn = document.getElementById('qb-btn-close');
    if (closeBtn) {
      closeBtn.onclick = (e) => {
        e.stopPropagation();
        hideQuickbar();
      };
    }

    if (qbRefs.upBtn) {
      qbRefs.upBtn.onclick = (e) => {
        e.stopPropagation();
        const curState = Engine.getState();
        curState.selectedId = id;
        const rec = tileDomMap.get(id);
        if (isCiv && curState.civBlocks[id].techLevel < 10) {
          if (Engine.buyConvergenceTech(id)) {
            if (rec) bounceTile(rec.el);
            spawnFloatingText(id, '收敛 +1!', 'surge', true);
            updateTilesMeta();
            renderLayerTabs();
            renderStatsPanel();
            renderInspector(true);
            renderQuickbar(true);
          }
          return;
        }
        const prevLv = isCiv ? curState.civBlocks[id].level : curState.blocks[id].level;
        if (Engine.upgradeBlock(id)) {
          const curLv = isCiv ? curState.civBlocks[id].level : curState.blocks[id].level;
          if (rec) bounceTile(rec.el);
          spawnFloatingText(id, `Lv.+${curLv - prevLv}`, 'surge', true);
          updateTilesMeta();
          renderStatsPanel();
          renderInspector(true);
          renderQuickbar(true);
          positionQuickbar();
        }
      };
    }

    if (qbRefs.expBtn) {
      qbRefs.expBtn.onclick = (e) => {
        e.stopPropagation();
        if (isCiv) {
          hideQuickbar();
          switchLayer(def.sourceLayer);
          return;
        }
        const curState = Engine.getState();
        curState.selectedId = id;
        const wasUnlocked = curState.blocks[id].unlocked;
        if (Engine.unlockOrExpandBlock(id)) {
          const rec = tileDomMap.get(id);
          if (rec) bounceTile(rec.el);
          if (wasUnlocked) {
            spawnFloatingText(id, `扩建 ×${curState.blocks[id].count}!`, 'stack', true);
          }
          updateTilesMeta();
          renderStatsPanel();
          renderInspector(true);
          renderQuickbar(true);
          positionQuickbar();
        }
      };
    }
  }

  function updateQuickbarDynamic() {
    if (!qbRefs || !quickbarId || quickbarEl.classList.contains('hidden')) return;
    const st = Engine.getState();
    const id = qbRefs.id;
    const def = qbRefs.isCiv ? HB.CIV_BLOCKS[id] : Engine.getBlockDef(id);
    if (!def || def.layer !== st.activeLayer) {
      hideQuickbar();
      return;
    }
    const sig = `${id}|${qbRefs.isCiv ? st.civBlocks[id].techLevel : st.blocks[id].unlocked}`;
    if (sig !== quickbarSig) {
      renderQuickbar(false);
      return;
    }
    const subtitle = quickbarSubtitle(id, st);
    if (qbRefs.sub.textContent !== subtitle) qbRefs.sub.textContent = subtitle;

    if (qbRefs.isCiv) {
      const cState = st.civBlocks[id];
      if (cState.techLevel < 10) {
        if (qbRefs.upBtn) qbRefs.upBtn.disabled = !Engine.canBuyConvergenceTech(id).ok;
      } else if (qbRefs.upBtn) {
        const upInfo = Engine.getUpgradeCost(id, st.buyAmount);
        qbRefs.upBtn.disabled = !upInfo.affordable;
        if (qbRefs.upLbl) qbRefs.upLbl.textContent = formatQuickbarUpgradeLabel(upInfo);
        if (qbRefs.upCost) qbRefs.upCost.textContent = BN.format(upInfo.cost);
      }
      return;
    }

    const bState = st.blocks[id];
    if (!bState.unlocked) {
      if (qbRefs.expBtn) qbRefs.expBtn.disabled = !Engine.canUnlockBlock(id);
      return;
    }
    if (qbRefs.upBtn) {
      const upInfo = Engine.getUpgradeCost(id, st.buyAmount);
      qbRefs.upBtn.disabled = !upInfo.affordable;
      if (qbRefs.upLbl) qbRefs.upLbl.textContent = formatQuickbarUpgradeLabel(upInfo);
      if (qbRefs.upCost) qbRefs.upCost.textContent = BN.format(upInfo.cost);
    }
    if (qbRefs.expBtn && id !== 'b001') {
      const expCost = Engine.getExpandCost(id);
      qbRefs.expBtn.disabled = !BN.gte(st.layers[def.layer].currency, expCost);
      if (qbRefs.expCost) qbRefs.expCost.textContent = BN.format(expCost);
      if (qbRefs.expLbl) qbRefs.expLbl.textContent = `🏢 扩建 ×${Engine.getEffectiveBlockStats(id).effCount + 1}`;
    }
  }

  if (quickbarEl) {
    quickbarEl.addEventListener('mouseenter', cancelHideQuickbar);
    quickbarEl.addEventListener('mouseleave', () => {
      if (!isTouchDevice()) scheduleHideQuickbar();
    });
    quickbarEl.addEventListener('click', (e) => e.stopPropagation());
    quickbarEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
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
      if (rec.cache.hyper) continue;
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

  // Dirty-checked metadata update (runs at ~200ms or immediately after user action)
  function updateTilesMeta() {
    const st = Engine.getState();
    const mods = Engine.getCachedMods(st.activeLayer);
    const indicatorAmount = st.buyAmount === 'max' ? 1 : st.buyAmount;

    for (const [id, rec] of tileDomMap.entries()) {
      const c = rec.cache;
      const selected = st.selectedId === id;
      if (c.selected !== selected) {
        c.selected = selected;
        rec.el.classList.toggle('selected', selected);
      }

      if (rec.isCiv) {
        const cState = st.civBlocks[id];
        const converged = cState.techLevel >= 10;
        const tier = getTierForCount(Math.ceil((converged ? cState.stacks : cState.techLevel + 1) / 2));
        const hyper = converged && Engine.getBlockCycle(id, mods) < 0.45;
        const badge = converged ? `×${cState.stacks}` : `收敛${cState.techLevel}/10`;
        const costText = converged ? `+${BN.format(Engine.getBlockYield(id, mods).auto)}` : '收敛中';
        const canUp = converged
          ? Engine.getUpgradeCost(id, indicatorAmount).affordable
          : Engine.canBuyConvergenceTech(id).ok;
        const canExp = false;

        if (c.unlocked !== true) {
          c.unlocked = true;
          rec.el.classList.add('unlocked');
          rec.el.classList.remove('locked', 'affordable');
          rec.costEl.style.color = 'var(--accent)';
        }
        if (c.tier !== tier) { c.tier = tier; rec.el.dataset.tier = tier; }
        if (c.hyper !== hyper) { c.hyper = hyper; rec.el.classList.toggle('hyper-speed', hyper); }
        if (c.converged !== converged) { c.converged = converged; rec.el.classList.toggle('civ-converged', converged); }
        if (c.badge !== badge) { c.badge = badge; rec.badge.textContent = badge; }
        if (c.cost !== costText) { c.cost = costText; rec.costEl.textContent = costText; }
        if (c.canUp !== canUp) { c.canUp = canUp; rec.el.classList.toggle('can-upgrade', canUp); }
        if (c.canExp !== canExp) { c.canExp = canExp; rec.el.classList.toggle('can-expand', canExp); }
        continue;
      }

      const def = Engine.getBlockDef(id);
      const bState = st.blocks[id];

      if (bState.unlocked) {
        const eff = Engine.getEffectiveBlockStats(id);
        const tier = getTierForCount(eff.effCount);
        const hyper = def.cycle > 0 && Engine.getBlockCycle(id, mods) < 0.45;
        const badge = id === 'b001' ? '核心' : `×${eff.effCount}`;
        const costText = `+${BN.format(Engine.getBlockYield(id, mods))}`;
        const canUp = Engine.getUpgradeCost(id, indicatorAmount).affordable;
        const canExp = id !== 'b001' && BN.gte(st.layers[def.layer].currency, Engine.getExpandCost(id));

        if (c.unlocked !== true) {
          c.unlocked = true;
          c.affordable = false;
          rec.el.classList.add('unlocked');
          rec.el.classList.remove('locked', 'affordable');
          rec.costEl.style.color = 'var(--accent)';
        }
        if (c.tier !== tier) { c.tier = tier; rec.el.dataset.tier = tier; }
        if (c.hyper !== hyper) { c.hyper = hyper; rec.el.classList.toggle('hyper-speed', hyper); }
        if (c.badge !== badge) { c.badge = badge; rec.badge.textContent = badge; }
        if (c.cost !== costText) { c.cost = costText; rec.costEl.textContent = costText; }
        if (c.canUp !== canUp) { c.canUp = canUp; rec.el.classList.toggle('can-upgrade', canUp); }
        if (c.canExp !== canExp) { c.canExp = canExp; rec.el.classList.toggle('can-expand', canExp); }
      } else {
        const can = Engine.canUnlockBlock(id);
        const costText = `${BN.format(Engine.getBlockUnlockCost(id))}`;
        if (c.unlocked !== false) {
          c.unlocked = false;
          c.tier = null;
          c.hyper = false;
          rec.el.classList.add('locked');
          rec.el.classList.remove('unlocked', 'hyper-speed');
          delete rec.el.dataset.tier;
          rec.costEl.style.color = '';
          rec.barFill.style.transform = 'scaleX(0)';
          rec.lastBarPct = 0;
        }
        if (c.affordable !== can) {
          c.affordable = can;
          rec.el.classList.toggle('affordable', can);
        }
        if (c.canUp !== false) { c.canUp = false; rec.el.classList.remove('can-upgrade'); }
        if (c.canExp !== false) { c.canExp = false; rec.el.classList.remove('can-expand'); }
        if (c.badge !== '🔒') { c.badge = '🔒'; rec.badge.textContent = '🔒'; }
        if (c.cost !== costText) { c.cost = costText; rec.costEl.textContent = costText; }
      }
    }
  }

  // ==================== LEFT INCOME STATISTICS PANEL ====================
  let cachedChartGrad = null;
  let cachedChartAccent = '';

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

    if (cachedChartAccent !== accentColor || !cachedChartGrad) {
      cachedChartAccent = accentColor;
      cachedChartGrad = chartCtx.createLinearGradient(0, 0, 0, h);
      cachedChartGrad.addColorStop(0, accentColor + '55');
      cachedChartGrad.addColorStop(1, accentColor + '00');
    }

    chartCtx.beginPath();
    chartCtx.moveTo(pts[0].x, h);
    for (let i = 0; i < pts.length; i++) chartCtx.lineTo(pts[i].x, pts[i].y);
    chartCtx.lineTo(pts[pts.length - 1].x, h);
    chartCtx.closePath();
    chartCtx.fillStyle = cachedChartGrad;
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
      const item = document.createElement('div');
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
    Engine.getState().selectedId = targetId;
    centerOnNode(targetId);
    updateTilesMeta();
    renderInspector(true);
    if (isMobileLayout()) {
      statsPanel.classList.add('collapsed');
      showQuickbar(targetId, true);
    }
  });

  function renderStatsPanel(force) {
    if (!force && statsPanel.classList.contains('collapsed')) return;
    if (rankPool.length === 0) initRankingPool();

    const st = Engine.getState();
    const lDef = Engine.getLayerDef(st.activeLayer);
    const data = Engine.getLayerIncomeBreakdown(st.activeLayer);

    statsLayerTag.textContent = `${lDef.code} ${lDef.shortName}`;
    statRateEl.textContent = `${BN.format(data.totalRate)}/s`;
    statPerMinEl.textContent = `${BN.format(data.perMin)}/m`;
    statRunEarnedEl.textContent = `${BN.format(data.runEarned)} ${lDef.currencyUnit}`;
    statMultEl.textContent = `×${BN.format(data.mods.prodMult)}`;
    const compPart = BN.gt(data.mods.compressedBoost, BN.from(1))
      ? ` · 压缩 ×${BN.format(data.mods.compressedBoost)}`
      : '';
    statMultDetailEl.textContent = `光环 ×${BN.format(data.mods.auraMult)} · 底蕴 ×${BN.format(data.mods.msLayerMult)}(${data.mods.totalMilestones}项)${compPart} · 速度 ${formatSpeed(data.mods.speedMult)}`;

    drawIncomeChart(data.history, lDef.accent);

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
        slot.name.textContent = `${i + 1}. ${it.icon} ${it.name}`;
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
  let tabDomCache = [];

  function renderLayerTabs() {
    const st = Engine.getState();
    let html = '';
    for (const l of HB.LAYERS) {
      const lState = st.layers[l.id];
      const active = st.activeLayer === l.id;
      const civDef = Engine.getCivBlockForLayer(l.id - 1);
      const loopActive = civDef && st.civBlocks[civDef.id].automations.auto_loop;

      html += `
        <button class="layer-tab ${active ? 'active' : ''} ${lState.unlocked ? '' : 'locked'}"
          data-layer="${l.id}" style="--tab-color:${l.accent}">
          <div class="layer-tab-top">
            <span>${l.code} ${l.shortName}</span>
            ${loopActive ? '<span class="auto-loop-dot" title="底层自循环协议运行中"></span>' : (!lState.unlocked ? '<span>🔒</span>' : '')}
          </div>
          <div class="layer-tab-val">${lState.unlocked ? BN.format(lState.currency) + ' ' + l.currencyName : '未跃迁'}</div>
          <div class="layer-tab-rate">${lState.unlocked ? '+' + BN.format(lState.ratePerSec) + '/s' : '需要上层坍缩'}</div>
        </button>
      `;
    }
    layerTabsEl.innerHTML = html;

    tabDomCache = [];
    layerTabsEl.querySelectorAll('.layer-tab').forEach(btn => {
      const lid = Number(btn.dataset.layer);
      tabDomCache.push({
        lid,
        tab: btn,
        valEl: btn.querySelector('.layer-tab-val'),
        rateEl: btn.querySelector('.layer-tab-rate')
      });
      btn.addEventListener('click', () => {
        if (!Engine.getState().layers[lid].unlocked) return;
        switchLayer(lid);
      });
    });
  }

  function switchLayer(layerId) {
    const st = Engine.getState();
    if (!st.layers[layerId].unlocked) return;
    hideQuickbar();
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
      `<button class="era-pill" data-focus="${e.focusId}" style="border-left:3px solid ${e.color}">${e.zoneTitle}</button>`
    ).join('');

    eraNavEl.querySelectorAll('.era-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const fid = btn.dataset.focus;
        centerOnNode(fid);
        if (Engine.isBlockVisible(fid)) {
          Engine.getState().selectedId = fid;
          updateTilesMeta();
          renderInspector(true);
        }
      });
    });
  }

  function updateHud() {
    const st = Engine.getState();
    discoveredEl.textContent = Engine.getDiscoveredCount();
    const mods = Engine.getCachedMods(st.activeLayer);
    layerBuffBadge.textContent = `产出 ×${BN.format(mods.prodMult)} · 速度 ${formatSpeed(mods.speedMult)}`;

    const lDef = Engine.getLayerDef(st.activeLayer);
    if (!lDef.collapseTarget) {
      btnCollapse.disabled = true;
      btnCollapse.classList.remove('ready');
      btnCollapseLabel.textContent = '永恒创世';
      collapsePct.textContent = Engine.isNodeUnlocked('b108') ? '100%' : '终层';
    } else {
      const ready = Engine.canCollapse(st.activeLayer);
      const pct = Math.floor(Engine.getCollapseProgress(st.activeLayer) * 100);
      btnCollapse.disabled = !ready;
      btnCollapse.classList.toggle('ready', ready);
      btnCollapseLabel.textContent = lDef.collapseName;
      collapsePct.textContent = ready ? '可坍缩!' : `${pct}%`;
    }

    if (tabDomCache.length !== HB.LAYERS.length) {
      renderLayerTabs();
      return;
    }
    for (let i = 0; i < tabDomCache.length; i++) {
      const item = tabDomCache[i];
      const l = HB.LAYERS[item.lid - 1];
      const lState = st.layers[item.lid];
      item.tab.classList.toggle('active', st.activeLayer === item.lid);
      item.tab.classList.toggle('locked', !lState.unlocked);
      if (lState.unlocked) {
        item.valEl.textContent = `${BN.format(lState.currency)} ${l.currencyName}`;
        item.rateEl.textContent = `+${BN.format(lState.ratePerSec)}/s`;
      }
    }
  }

  // ==================== RIGHT INSPECTOR (Structural Rebuild + In-Place Dynamic Update) ====================
  function getCivIncomeRateText(id) {
    const rate = BN.format(Engine.getBlockIncomeRate(id)).replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1');
    return `+${rate}/s`;
  }

  function getBlockSharePctStr(id) {
    const st = Engine.getState();
    const layerId = st.activeLayer;
    const totalRate = st.layers[layerId].ratePerSec;
    if (BN.isZero(totalRate)) return '0%';
    const rate = Engine.getBlockIncomeRate(id);
    const ratio = BN.toNumber(BN.div(rate, totalRate));
    if (!Number.isFinite(ratio)) return '0%';
    return `${Math.max(0, Math.min(100, ratio * 100)).toFixed(1)}%`;
  }

  function renderInspector(force) {
    const st = Engine.getState();
    const id = st.selectedId;
    const isCiv = !!HB.CIV_BLOCKS[id];
    const lDef = Engine.getLayerDef(st.activeLayer);

    if (isCiv) {
      const cDef = HB.CIV_BLOCKS[id];
      const cState = st.civBlocks[id];
      const converged = cState.techLevel >= 10;
      const mods = Engine.getCachedMods(cDef.layer);
      const lowerBoost = Engine.getCompressedBoost(cDef.sourceLayer);
      const incomeRateText = getCivIncomeRateText(id);
      const sig = [
        id, cState.stacks, cState.techLevel, cState.level, st.buyAmount, converged,
        BN.format(mods.prodMult), mods.speedMult.toFixed(2), BN.format(lowerBoost), incomeRateText
      ].join('|');
      if (!force && sig === lastInspectorSig) return;
      lastInspectorSig = sig;

      const y = Engine.getBlockYield(id, mods);
      const cyc = Engine.getBlockCycle(id, mods);
      const upInfo = Engine.getUpgradeCost(id, st.buyAmount);
      const sharePctStr = getBlockSharePctStr(id);
      const techInfo = Engine.getIterTechPreview(id);
      const techCheck = Engine.canBuyConvergenceTech(id);
      const techList = Engine.getConvergenceTechList(id);
      const curHeld = st.layers[cDef.layer].currency;

      const techListHtml = techList.map(t => {
        const done = cState.techLevel >= t.tier;
        const isNext = cState.techLevel + 1 === t.tier;
        return `
          <div class="auto-item ${done ? 'active' : ''}" style="${isNext ? 'border-color:var(--accent)' : ''}">
            <div class="auto-item-top">
              <span class="auto-name">${t.tier}. ${t.name}</span>
              ${done
                ? '<span class="auto-done-tag">✓ 已点亮</span>'
                : `<span class="cost-tag">${t.cost} ${lDef.currencyName}</span>`
              }
            </div>
            <div class="auto-desc">${t.desc}</div>
          </div>
        `;
      }).join('');

      if (!converged) {
        inspectorEl.innerHTML = `
          <div class="insp-card">
            <div class="insp-header">
              <div class="insp-icon">${cDef.icon}</div>
              <div>
                <div class="insp-title">${cDef.name}</div>
                <div class="insp-sub">阶段一 · 文明收敛中 (${techInfo.level} / 10)</div>
              </div>
            </div>
            <p class="insp-lore">${cDef.lore}</p>
            <div class="stat-grid">
              <div class="stat-box">
                <div class="stat-label">当前持有 ${lDef.currencyName}</div>
                <div class="stat-val" id="insp-civ-cur" style="color:var(--accent)">${BN.format(curHeld)} ${lDef.currencyUnit}</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">每秒等效产出</div>
                <div class="stat-val" id="insp-civ-rate">${incomeRateText}</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">L${cDef.sourceLayer} 结构化反哺</div>
                <div class="stat-val" style="font-size:12px">Lv.+${techInfo.bonuses.freeLevel} · 扩建+${techInfo.bonuses.freeCount}</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">已完成坍缩</div>
                <div class="stat-val">${cState.stacks} 次</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">下一阶研发预览</div>
                <div class="stat-val" style="font-size:12px">${techInfo.nextName}</div>
              </div>
            </div>
            <div class="trait-box">
              <strong>当前反哺明细：</strong>${techInfo.summary}<br/>
              <strong>收敛规则：</strong>每次重建并坍缩 L${cDef.sourceLayer} 可获得 <strong>+1 ${lDef.currencyName}</strong>；点亮全部 10 阶收敛科技后，下层彻底自动化、本方块开始自动产出 ${lDef.currencyName} 并解锁本层后续建筑！
            </div>
            <div class="action-stack">
              <button class="btn-primary" id="insp-buy-tech" ${techCheck.ok ? '' : 'disabled'}>
                <span>🔬 研发 ${techInfo.level + 1}/10【${techInfo.nextName}】</span>
                <span class="cost-tag">1 ${lDef.currencyName}</span>
              </button>
              <button class="btn-secondary" id="insp-enter-lower">
                <span>🔭 返回 L${cDef.sourceLayer} 重建文明 (+1 ${lDef.currencyName}/轮)</span>
                <span class="cost-tag">切换视角</span>
              </button>
            </div>
          </div>

          <div class="insp-card">
            <div class="insp-title" style="font-size:13px">📜 十阶文明收敛科技 (${techInfo.level} / 10)</div>
            <div class="insp-sub">每阶消耗 1 ${lDef.currencyName}，附带提速与自动化</div>
            <div class="auto-list">${techListHtml}</div>
          </div>
        `;

        inspRefs = {
          id,
          isCiv: true,
          converged: false,
          curEl: document.getElementById('insp-civ-cur'),
          rateEl: document.getElementById('insp-civ-rate'),
          techBtn: document.getElementById('insp-buy-tech')
        };

        inspRefs.techBtn.onclick = () => {
          if (Engine.buyConvergenceTech(id)) {
            updateTilesMeta();
            renderLayerTabs();
            renderStatsPanel();
            renderInspector(true);
          }
        };
        document.getElementById('insp-enter-lower').onclick = () => switchLayer(cDef.sourceLayer);
        return;
      }

      // Act 2: Fully Converged (techLevel === 10)
      inspectorEl.innerHTML = `
        <div class="insp-card">
          <div class="insp-header">
            <div class="insp-icon">${cDef.icon}</div>
            <div>
              <div class="insp-title">${cDef.name}</div>
              <div class="insp-sub">✨ 已完全收敛 · 叠层 ×${cState.stacks} · 自循环中</div>
            </div>
          </div>
          <p class="insp-lore">${cDef.lore}</p>
          <div class="stat-grid">
            <div class="stat-box">
              <div class="stat-label">自动产出 (${cyc.toFixed(2)}s)</div>
              <div class="stat-val">+${BN.format(y.auto)} ${lDef.currencyUnit}</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">每秒等效产出</div>
              <div class="stat-val" id="insp-civ-rate">${incomeRateText}</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">收入占比 · Lv.${cState.level}</div>
              <div class="stat-val" id="insp-share-pct">${sharePctStr}</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">L${cDef.sourceLayer} 结构化反哺</div>
              <div class="stat-val" style="font-size:12px">Lv.+${techInfo.bonuses.freeLevel} · 扩建+${techInfo.bonuses.freeCount}</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">收敛科技</div>
              <div class="stat-val" style="color:#34d399">10 / 10 圆满</div>
            </div>
          </div>
          <div class="action-stack">
            <button class="btn-primary" id="insp-click-civ">
              <span>⚡ 脉冲充能</span>
              <span class="cost-tag">+${BN.format(y.click)} ${lDef.currencyUnit}</span>
            </button>
            <button class="btn-primary" id="insp-upgrade" ${upInfo.affordable ? '' : 'disabled'}>
              <span id="insp-upgrade-label">${formatInspectorUpgradeLabel(true, upInfo)}</span>
              <span class="cost-tag" id="insp-upgrade-cost">${BN.format(upInfo.cost)} ${lDef.currencyUnit}</span>
            </button>
            <button class="btn-secondary" id="insp-enter-lower">
              <span>🔭 进入 L${cDef.sourceLayer} 微观视界 (自动自循环)</span>
              <span class="cost-tag">切换视角</span>
            </button>
          </div>
        </div>

        <div class="insp-card">
          <div class="insp-title" style="font-size:13px">✅ 十阶收敛科技 (10 / 10 已圆满)</div>
          <div class="auto-list">${techListHtml}</div>
        </div>
      `;

      inspRefs = {
        id,
        isCiv: true,
        converged: true,
        rateEl: document.getElementById('insp-civ-rate'),
        shareEl: document.getElementById('insp-share-pct'),
        upBtn: document.getElementById('insp-upgrade'),
        upLabel: document.getElementById('insp-upgrade-label'),
        upCost: document.getElementById('insp-upgrade-cost')
      };

      document.getElementById('insp-click-civ').onclick = () => {
        Engine.clickBlock(id, false);
        updateTilesMeta();
        updateInspectorDynamic();
      };
      inspRefs.upBtn.onclick = () => {
        if (Engine.upgradeBlock(id)) {
          updateTilesMeta();
          renderStatsPanel();
          renderInspector(true);
        }
      };
      document.getElementById('insp-enter-lower').onclick = () => switchLayer(cDef.sourceLayer);
      return;
    }

    const def = Engine.getBlockDef(id);
    if (!def) return;
    const bState = st.blocks[id];
    const era = HB.ERAS[def.era - 1];
    const mods = Engine.getCachedMods(def.layer);
    const eff = Engine.getEffectiveBlockStats(id);
    const conv = Engine.getConvergenceBonuses(def.layer);
    const synCount = (def.trait && def.trait.type === 'synergy' && st.blocks[def.trait.target])
      ? Engine.getEffectiveBlockStats(def.trait.target).effCount
      : 0;
    const parentBonus = Engine.getParentChainBonus(id);
    const parentPct = Math.round(parentBonus * 100);
    const incomeRate = Engine.getBlockIncomeRate(id);
    const sig = [
      id, bState.unlocked, bState.count, bState.level, st.buyAmount,
      eff.freeCount, eff.freeLevel, conv.chainMult, conv.blockCostMult, conv.upgradeCostMult,
      bState.unlocked ? BN.format(mods.prodMult) : '',
      bState.unlocked ? mods.speedMult.toFixed(2) : '',
      synCount,
      parentPct,
      mods.totalMilestones, BN.format(incomeRate)
    ].join('|');
    if (!force && sig === lastInspectorSig) return;
    lastInspectorSig = sig;

    if (!bState.unlocked) {
      const can = Engine.canUnlockBlock(id);
      const parentsNames = def.parents.map(pid => (HB.CIV_BLOCKS[pid] || Engine.getBlockDef(pid)).name).join(' + ');
      const blockedByCiv = def.parents.some(pid => HB.CIV_BLOCKS[pid] && st.civBlocks[pid].techLevel < 10);
      inspectorEl.innerHTML = `
        <div class="insp-card">
          <div class="insp-header">
            <div class="insp-icon">🔒</div>
            <div>
              <div class="insp-title">${def.name}</div>
              <div class="insp-sub">${era.name} · 待建造</div>
            </div>
          </div>
          <div class="trait-box">
            <strong>前置要求：</strong>${parentsNames}
            ${blockedByCiv ? `<br/><strong style="color:#fbbf24">需先在【${parentsNames}】点满 10 阶收敛科技</strong>` : ''}
          </div>
          <div class="action-stack">
            <button class="btn-secondary" id="insp-unlock" ${can ? '' : 'disabled'}>
              <span>${blockedByCiv ? '🔒 需先完成 10 阶文明收敛' : '🏗️ 建造'}</span>
              <span class="cost-tag">${BN.format(Engine.getBlockUnlockCost(id))} ${lDef.currencyUnit}</span>
            </button>
          </div>
        </div>
      `;
      inspRefs = {
        id,
        locked: true,
        unlockBtn: document.getElementById('insp-unlock')
      };
      inspRefs.unlockBtn.onclick = () => {
        if (Engine.unlockOrExpandBlock(id)) {
          renderStatsPanel();
          renderInspector(true);
        }
      };
      return;
    }

    const y = Engine.getBlockYield(id, mods);
    const cyc = Engine.getBlockCycle(id, mods);
    const expCost = Engine.getExpandCost(id);
    const canExp = BN.gte(st.layers[def.layer].currency, expCost);
    const upInfo = Engine.getUpgradeCost(id, st.buyAmount);
    const msMult = Engine.getMilestoneMultiplier(bState, eff.effCount, eff.effLevel);
    const sharePctStr = getBlockSharePctStr(id);
    const childIds = (HB.CHILDREN[id] || []).filter(cid => Engine.getBlockDef(cid));
    const outChainPct = Math.round((Math.max(0, eff.effCount - 1) * 0.12 + Math.floor(eff.effLevel / 5) * 0.04) * conv.chainMult * 100);
    const chainLines = [];
    if (parentPct > 0) {
      chainLines.push(`<strong>🔗 产业链传导：</strong>+${parentPct}% 产出（来自上游前置方块扩建与等级）`);
    }
    if (childIds.length > 0) {
      const childNames = childIds.map(cid => Engine.getBlockDef(cid).name).join(' / ');
      const stepNote = conv.chainMult > 1 ? `×${conv.chainMult} 传导倍率` : '每加盖 +12%，每 5 级 +4%';
      chainLines.push(`<strong>📡 下游供给：</strong>向【${childNames}】提供 +${outChainPct}% 产出（${stepNote}）`);
    }

    const msChips = [
      { label: '×2 扩建', done: eff.effCount >= 2 },
      { label: '×3 扩建', done: eff.effCount >= 3 },
      { label: '×5 扩建', done: eff.effCount >= 5 },
      { label: 'Lv.10', done: eff.effLevel >= 10 },
      { label: 'Lv.25', done: eff.effLevel >= 25 },
      { label: 'Lv.50', done: eff.effLevel >= 50 },
      { label: 'Lv.100', done: eff.effLevel >= 100 }
    ].map(m => `<span class="ms-chip ${m.done ? 'done' : ''}">${m.label}</span>`).join('');

    const countTag = eff.freeCount > 0 ? `×${eff.effCount} (含免费+${eff.freeCount})` : `×${eff.effCount}`;
    const levelTag = eff.freeLevel > 0 ? `Lv.${eff.effLevel} (含免费+${eff.freeLevel})` : `Lv.${eff.effLevel}`;

    inspectorEl.innerHTML = `
      <div class="insp-card">
        <div class="insp-header">
          <div class="insp-icon">${def.icon}</div>
          <div>
            <div class="insp-title">${def.name}</div>
            <div class="insp-sub">${era.name} · ${id === 'b001' ? '初始核心' : `建筑层数 ${countTag}`} · ${levelTag}</div>
          </div>
        </div>
        <p class="insp-lore">${def.lore}</p>

        <div class="stat-grid">
          <div class="stat-box">
            <div class="stat-label">${def.cycle === 0 ? '单次点击产出' : `单次产出 (${cyc.toFixed(2)}s)`}</div>
            <div class="stat-val">+${BN.format(y)}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">${def.cycle === 0 ? '里程碑倍率' : '收入占比'}</div>
            <div class="stat-val" id="insp-share-pct">${def.cycle === 0 ? '×' + msMult : sharePctStr}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">升级单格增量</div>
            <div class="stat-val">+${BN.format(BN.from(def.upgradeDelta))} / 级</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">每秒等效产出</div>
            <div class="stat-val">${def.cycle === 0 && BN.isZero(incomeRate) ? '手动' : '+' + BN.format(incomeRate) + '/s'}</div>
          </div>
        </div>

        ${def.trait ? `<div class="trait-box"><strong>⚡ 模块特性：</strong>${def.trait.label}</div>` : ''}
        ${chainLines.length > 0 ? `<div class="trait-box">${chainLines.join('<br/>')}</div>` : ''}

        <div class="action-stack">
          ${id === 'b001' ? `
            <button class="btn-primary" id="insp-click-origin">
              <span>👆 手动点击</span>
              <span class="cost-tag">+${BN.format(y)} ${lDef.currencyUnit}</span>
            </button>
          ` : `
            <button class="btn-secondary" id="insp-expand" ${canExp ? '' : 'disabled'}>
              <span>🏢 加盖扩建 (×${bState.count} → ×${bState.count + 1})</span>
              <span class="cost-tag">${BN.format(expCost)} ${lDef.currencyUnit}</span>
            </button>
          `}
          <button class="btn-primary" id="insp-upgrade" ${upInfo.affordable ? '' : 'disabled'}>
            <span id="insp-upgrade-label">${formatInspectorUpgradeLabel(false, upInfo)}</span>
            <span class="cost-tag" id="insp-upgrade-cost">${BN.format(upInfo.cost)} ${lDef.currencyUnit}</span>
          </button>
        </div>
      </div>

      <div class="insp-card">
        <div class="insp-title" style="font-size:13px">🏆 模块里程碑（自身倍增 + 每项使本层全局 +4%）</div>
        <div class="milestone-row">${msChips}</div>
      </div>
    `;

    inspRefs = {
      id,
      cycle: def.cycle,
      shareEl: def.cycle > 0 ? document.getElementById('insp-share-pct') : null,
      expBtn: document.getElementById('insp-expand'),
      upBtn: document.getElementById('insp-upgrade'),
      upLabel: document.getElementById('insp-upgrade-label'),
      upCost: document.getElementById('insp-upgrade-cost')
    };

    const clickBtn = document.getElementById('insp-click-origin');
    if (clickBtn) {
      clickBtn.onclick = () => {
        Engine.clickBlock('b001', false);
        updateTilesMeta();
        updateInspectorDynamic();
      };
    }
    if (inspRefs.expBtn) {
      inspRefs.expBtn.onclick = () => {
        if (Engine.unlockOrExpandBlock(id)) {
          updateTilesMeta();
          renderStatsPanel();
          renderInspector(true);
        }
      };
    }
    inspRefs.upBtn.onclick = () => {
      if (Engine.upgradeBlock(id)) {
        updateTilesMeta();
        renderStatsPanel();
        renderInspector(true);
      }
    };
  }

  // Targeted in-place updates (zero innerHTML rebuild, zero dropped clicks)
  function updateInspectorDynamic() {
    if (!inspRefs) return;
    const st = Engine.getState();
    const id = inspRefs.id;
    if (id !== st.selectedId) {
      renderInspector(true);
      return;
    }

    const lDef = Engine.getLayerDef(st.activeLayer);

    if (inspRefs.locked) {
      if (st.blocks[id].unlocked) {
        renderInspector(true);
        return;
      }
      if (inspRefs.unlockBtn) {
        inspRefs.unlockBtn.disabled = !Engine.canUnlockBlock(id);
      }
      return;
    }

    if (inspRefs.isCiv) {
      const cDef = HB.CIV_BLOCKS[id];
      const cState = st.civBlocks[id];
      inspRefs.rateEl.textContent = getCivIncomeRateText(id);
      if (!inspRefs.converged) {
        if (cState.techLevel >= 10) {
          renderInspector(true);
          return;
        }
        if (inspRefs.curEl) {
          inspRefs.curEl.textContent = `${BN.format(st.layers[cDef.layer].currency)} ${lDef.currencyUnit}`;
        }
        if (inspRefs.techBtn) {
          inspRefs.techBtn.disabled = !Engine.canBuyConvergenceTech(id).ok;
        }
        return;
      }

      const upInfo = Engine.getUpgradeCost(id, st.buyAmount);
      if (inspRefs.upBtn) inspRefs.upBtn.disabled = !upInfo.affordable;
      if (inspRefs.upLabel) inspRefs.upLabel.textContent = formatInspectorUpgradeLabel(true, upInfo);
      if (inspRefs.upCost) inspRefs.upCost.textContent = `${BN.format(upInfo.cost)} ${lDef.currencyUnit}`;
      if (inspRefs.shareEl) inspRefs.shareEl.textContent = getBlockSharePctStr(id);
      return;
    }

    const def = Engine.getBlockDef(id);
    if (!def) return;
    if (inspRefs.expBtn) {
      const expCost = Engine.getExpandCost(id);
      inspRefs.expBtn.disabled = !BN.gte(st.layers[def.layer].currency, expCost);
    }
    if (inspRefs.upBtn) {
      const upInfo = Engine.getUpgradeCost(id, st.buyAmount);
      inspRefs.upBtn.disabled = !upInfo.affordable;
      if (inspRefs.upLabel) inspRefs.upLabel.textContent = formatInspectorUpgradeLabel(false, upInfo);
      if (inspRefs.upCost) inspRefs.upCost.textContent = `${BN.format(upInfo.cost)} ${lDef.currencyUnit}`;
    }
    if (inspRefs.shareEl) {
      inspRefs.shareEl.textContent = getBlockSharePctStr(id);
    }
  }

  // ==================== MODALS ====================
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
      `🌀 ${lDef.collapseName} · 递归压缩`,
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
      hideQuickbar();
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
        '🚀 当前处于 108 方块压测模式',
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
      '💾 存档管理',
      `
        <p>复制下方存档码可跨设备备份，或粘贴存档码点击导入：</p>
        ${issue ? `<p>${issue}</p>` : '<p>游戏每 10 秒自动保存到本地。</p>'}
        <textarea id="save-code-box" class="save-textarea">${code}</textarea>
        ${corrupt === null ? '' : `<p>下方保留了无法读取的原始存档，可选中后复制备份。</p>
          <textarea id="corrupt-save-box" class="save-textarea" aria-label="原始坏档备份" readonly></textarea>`}
      `,
      `
        <button class="btn" id="m-bench" style="border-color:rgba(var(--accent-rgb),0.55)">🚀 108方块满载压测</button>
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
            <div style="font-size:20px">${known ? b.icon : '❓'}</div>
            <div style="font-weight:700;margin-top:2px">${known ? b.name : '未探索'}</div>
          </div>
        `;
      }
      html += '</div>';
    }
    openModal('📖 高维方块全图鉴（108 格）', html);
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
      '🌙 欢迎回到高维方块纪元',
      `<p>在你离开的 <strong>${mins} 分 ${secs} 秒</strong>内，各维度微缩建筑群持续运转并结算了以下离线收益：</p><ul>${lines}</ul>`
    );
  }

  // ==================== PAN & ZOOM (Desktop + Mobile Touch) ====================
  let isDragging = false;
  let dragStart = { x: 0, y: 0, camX: 0, camY: 0 };

  viewport.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('.tile') || e.target.closest('#viewport-dock') || e.target.closest('#tile-quickbar') || e.target.closest('#perf-hud')) return;
    hideQuickbar();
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
    if (e.target.closest('#viewport-dock') || e.target.closest('#tile-quickbar')) return;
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
      e.target.closest('#tile-quickbar') ||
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
      if (!touchMoved && !touchStartTargetTile) {
        hideQuickbar();
        if (isMobileLayout()) {
          statsPanel.classList.add('collapsed');
          closeMobileInspector();
        }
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
    statsPanel.classList.toggle('collapsed');
    if (willOpen) {
      if (isMobileLayout()) {
        closeMobileInspector();
        hideQuickbar();
      }
      renderStatsPanel(true);
    }
    invalidateViewportLayout();
  });

  if (btnCloseInspector) {
    btnCloseInspector.addEventListener('click', closeMobileInspector);
  }

  const BUY_AMOUNT_META = {
    '1': {
      label: '×1',
      unlockTitle: '每次升级 1 级',
      lockTitle: ''
    },
    '10': {
      label: '×10',
      unlockTitle: '每次升级 10 级',
      lockTitle: '🔒 首次开启【城邦街区】后解锁'
    },
    max: {
      label: 'MAX',
      unlockTitle: '升级至当前货币可负担的最高等级',
      lockTitle: '🔒 开启【工业重区】后解锁'
    },
    milestone: {
      label: '成就',
      unlockTitle: '自动识别下一个等级里程碑（Lv.10/25/50/100）并直达升级',
      lockTitle: '🔒 开启【赛博核心】后解锁'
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
    document.getElementById('buy-amount-group').querySelectorAll('.seg-btn').forEach(b => {
      const key = b.dataset.amt;
      const amt = parseBuyAmount(key);
      const unlocked = Engine.isBuyAmountUnlocked(amt);
      const meta = BUY_AMOUNT_META[key] || { label: key, unlockTitle: '', lockTitle: '' };
      nextUnlocked[key] = unlocked;

      b.disabled = !unlocked;
      b.classList.toggle('locked', !unlocked);
      b.classList.toggle('active', unlocked && key === curAmt);
      b.textContent = unlocked ? meta.label : `🔒${meta.label}`;
      b.title = unlocked ? meta.unlockTitle : meta.lockTitle;

      if (notifyNodeId && prevBuyUnlocked && !prevBuyUnlocked[key] && unlocked) {
        spawnFloatingText(notifyNodeId, `解锁 ${meta.label} 升级!`, 'stack', true);
      }
    });
    prevBuyUnlocked = nextUnlocked;
  }

  document.getElementById('buy-amount-group').querySelectorAll('.seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const amt = parseBuyAmount(btn.dataset.amt);
      if (!Engine.isBuyAmountUnlocked(amt)) return;
      Engine.getState().buyAmount = amt;
      syncBuyAmountButtons();
      updateTilesMeta();
      renderInspector(true);
      if (quickbarId && !quickbarEl.classList.contains('hidden')) {
        renderQuickbar(true);
      }
    });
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
      hideQuickbar();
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
    if (ev.layer !== Engine.getState().activeLayer) return;
    if (HB.TileVFX) HB.TileVFX.triggerPulse(ev.id, ev.kind);
    const isClick = ev.kind === 'click' && !ev.isAuto;
    const isCrit = ev.kind === 'crit' || ev.kind === 'surge';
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
      if (HB.TileVFX) HB.TileVFX.triggerPulse(ev.civId, 'stack');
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

    cameras[1].scale = 0.52;
    syncBuyAmountButtons();
    rebuildLayerScene(true);
    renderLayerTabs();
    renderStatsPanel(true);
    renderInspector(true);

    // Center on the middle of the 12x9 block grid
    const rect = viewport.getBoundingClientRect();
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
          <span>🚀 108方块压测采样中...</span>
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
          <span>🚀 108方块满载压测</span>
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
    statsPanel.classList.add('collapsed');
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
        if (quickbarId) renderQuickbar(false);
        updateHud();
        renderStatsPanel(false);
        renderInspector(true);
        lastStatsTime = now;
      }

      if (HB.TileVFX) {
        const stNow = Engine.getState();
        HB.TileVFX.render(now, tileDomMap, getNodePos, cameras[stNow.activeLayer], stNow, TILE_SIZE);
      }

      if (now - lastMetaTime > 250) {
        if (!sceneUpdated) {
          updateTilesMeta();
          updateHud();
        }
        if (hoveredId) renderTooltipContent();
        renderInspector(false);
        updateInspectorDynamic();
        if (quickbarId && !quickbarEl.classList.contains('hidden')) {
          updateQuickbarDynamic();
        }
        lastMetaTime = now;
      }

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
