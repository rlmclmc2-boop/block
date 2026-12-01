(function (global) {
  'use strict';
  const HB = global.HB;
  const colors = {
    line: '#323741', rim: '#3F4552',
    blue: '#5B8FD9', green: '#4EA87E', gold: '#D99B38', clay: '#D97348'
  };
  const synergySources = new Map();
  for (const def of HB.BLOCK_LIST) {
    if (def.trait?.type === 'synergy') synergySources.set(def.id, def.trait.target);
  }

  let foreground, background, front, back;
  let width = 0, height = 0, dpr = 1;
  let rendered = '';
  let sizeObserver, dprQuery;

  function invalidateGraph() {
    rendered = '';
  }

  function resize() {
    if (!foreground) return;
    const parent = foreground.parentElement;
    if (!parent) return;
    const nextWidth = parent.clientWidth;
    const nextHeight = parent.clientHeight;
    const nextDpr = Math.min(2, global.devicePixelRatio || 1);
    if (width === nextWidth && height === nextHeight && dpr === nextDpr) return;
    width = nextWidth;
    height = nextHeight;
    dpr = nextDpr;
    for (const canvas of [foreground, background]) {
      if (!canvas) continue;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
    }
    invalidateGraph();
  }

  function watchDpr() {
    dprQuery?.removeEventListener('change', watchDpr);
    dprQuery = global.matchMedia('(resolution: ' + (global.devicePixelRatio || 1) + 'dppx)');
    dprQuery.addEventListener('change', watchDpr);
    resize();
  }

  function init(canvas, bgCanvas) {
    sizeObserver?.disconnect();
    foreground = canvas;
    background = bgCanvas;
    front = foreground.getContext('2d');
    back = background?.getContext('2d');
    width = height = -1;
    watchDpr();
    if (typeof ResizeObserver === 'function') {
      sizeObserver = new ResizeObserver(resize);
      sizeObserver.observe(canvas.parentElement);
    } else if (typeof MutationObserver === 'function') {
      sizeObserver = new MutationObserver(resize);
      sizeObserver.observe(canvas.parentElement, { attributes: true });
    }
    global.addEventListener('resize', resize);
  }

  function line(ctx, points, close = false) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    if (close) ctx.closePath();
    ctx.stroke();
  }

  function drawTag(ctx, label, x, y, color) {
    ctx.font = '600 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const boxWidth = Math.ceil(ctx.measureText(label).width) + 8;
    ctx.fillStyle = '#121417';
    ctx.fillRect(x - boxWidth / 2, y - 8, boxWidth, 16);
    ctx.strokeStyle = colors.rim;
    ctx.lineWidth = 1;
    ctx.strokeRect(x - boxWidth / 2, y - 8, boxWidth, 16);
    ctx.fillStyle = color;
    ctx.fillText(label, x, y);
  }

  function drawEdge(ctx, source, target, half, color, label, dashed, offset = 0) {
    if (Math.max(source.x, target.x) < -half || Math.min(source.x, target.x) > width + half ||
        Math.max(source.y, target.y) < -half || Math.min(source.y, target.y) > height + half) return;
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const scale = (half + 3) / Math.max(Math.abs(dx), Math.abs(dy));
    if (scale >= 0.5) return;
    const length = Math.hypot(dx, dy);
    const ux = dx / length;
    const uy = dy / length;
    const x1 = source.x + dx * scale - uy * offset;
    const y1 = source.y + dy * scale + ux * offset;
    const x2 = target.x - dx * scale - uy * offset;
    const y2 = target.y - dy * scale + ux * offset;
    ctx.strokeStyle = color;
    ctx.lineWidth = label ? 1.5 : 1;
    if (dashed) ctx.setLineDash(label ? [4, 3] : [5, 5]);
    line(ctx, [x1, y1, x2, y2]);
    if (dashed) ctx.setLineDash([]);
    if (!label) return;
    line(ctx, [x2 - ux * 7 + uy * 4, y2 - uy * 7 - ux * 4, x2, y2,
      x2 - ux * 7 - uy * 4, y2 - uy * 7 + ux * 4]);
    drawTag(ctx, label, (x1 + x2) / 2, (y1 + y2) / 2, color);
  }

  function drawLinks(ctx, nodes, selected, half) {
    const active = [];
    for (const [id, target] of nodes) {
      const def = HB.Engine.getBlockDef(id);
      for (const sourceId of def?.parents || []) {
        const source = nodes.get(sourceId);
        if (!source) continue;
        if (id === selected || sourceId === selected) {
          const bonus = HB.Engine.getChainEdgePercent(sourceId, id);
          active.push({ source, target, color: id === selected ? colors.blue : colors.green,
            label: '+' + Number(bonus.toFixed(2)) + '%' });
        } else if (Math.abs(source.x - target.x) <= half * 10 && Math.abs(source.y - target.y) <= half * 10) {
          drawEdge(ctx, source, target, half, colors.line, '', !target.unlocked);
        }
      }
    }
    for (const edge of active) drawEdge(ctx, edge.source, edge.target, half, edge.color, edge.label, false);
    for (const [id, sourceId] of synergySources) {
      if (id !== selected && sourceId !== selected) continue;
      const source = nodes.get(sourceId);
      const target = nodes.get(id);
      if (!source || !target) continue;
      const { perCount } = HB.Engine.getBlockDef(id).trait;
      const count = HB.Engine.getEffectiveBlockStats(sourceId).effCount;
      const label = '+' + Number((perCount * count * 100).toFixed(2)) + '%';
      const sharedEdge = HB.Engine.getBlockDef(id).parents.includes(sourceId);
      drawEdge(ctx, source, target, half, colors.gold, label, true, sharedEdge ? 13 : 0);
    }
  }

  function drawSymbol(ctx, node, scale, selected) {
    const { x, y, role, unlocked, dim, tier, id } = node;
    const half = 40 * scale;
    if (x + half < 0 || x - half > width || y + half < 0 || y - half > height) return;
    ctx.save();
    ctx.translate(x, y - 11 * scale);
    ctx.scale(scale, scale);
    ctx.globalAlpha = dim ? 0.42 : 1;
    ctx.strokeStyle = !unlocked ? '#77808D' : selected ? colors.gold : '#ACB4C0';
    ctx.lineWidth = 1.2;
    ctx.lineJoin = 'round';
    if (!unlocked) {
      line(ctx, [0, -10, 14, -2, 0, 8, -14, -2], true);
      line(ctx, [-3, -2, 3, -2]);
      line(ctx, [0, -5, 0, 1]);
    } else if (role === 'clicker' || role === 'civ') {
      ctx.strokeRect(-9, -10, 18, 18);
      ctx.strokeRect(-5, -6, 10, 10);
      line(ctx, [-13, -1, 13, -1]);
      line(ctx, [0, -14, 0, 12]);
    } else if (role === 'global_mult' || role === 'global_speed') {
      ctx.strokeStyle = role === 'global_mult' ? colors.green : colors.clay;
      line(ctx, [-13, 6, -13, -4, -7, -10, 7, -10, 13, -4, 13, 6], true);
      line(ctx, [-8, 2, -5, -3, 0, 2, 5, -5, 8, -5]);
    } else {
      const variant = Number(id.slice(1)) % 3;
      const lift = 6 + tier * 1.1;
      line(ctx, [0, -lift, 13, -lift + 7, 0, -lift + 14, -13, -lift + 7], true);
      line(ctx, [-13, -lift + 7, -13, 3, 0, 10, 13, 3, 13, -lift + 7]);
      line(ctx, [0, -lift + 14, 0, 10]);
      if (variant === 0 || role === 'synergy') line(ctx, [-7, -lift + 3.5, 6, -lift + 10.5]);
      if (variant === 1) line(ctx, [6, -lift + 3.5, -7, -lift + 10.5]);
    }
    ctx.restore();
  }

  function render(now, tiles, getNodePos, cam, state, tileSize, lens = 'standard') {
    if (!front || width <= 0 || height <= 0) return;
    const selected = state.selectedId;
    const signature = [cam.x, cam.y, cam.scale, selected, lens].join('|');
    if (signature === rendered) return;
    rendered = signature;
    const nodes = new Map();
    for (const [id, tile] of tiles) {
      const pos = getNodePos(id);
      nodes.set(id, {
        id, role: tile.el?.dataset.role, unlocked: tile.cache.unlocked, dim: tile.cache.dim, tier: tile.cache.tier || 1,
        x: cam.x + pos.cx * cam.scale, y: cam.y + pos.cy * cam.scale
      });
    }
    for (const ctx of [front, back]) {
      if (!ctx) continue;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
    }
    if (back && lens === 'standard') drawLinks(back, nodes, selected, tileSize * cam.scale / 2);
    for (const [id, node] of nodes) drawSymbol(front, node, cam.scale, id === selected);
  }

  HB.TileVFX = { init, resize, invalidateGraph, render };
})(typeof window !== 'undefined' ? window : globalThis);
