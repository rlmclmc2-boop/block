/* HYPER-BLOCK · 纪元 VII–X 与文明核心图标 */
(function (global) {
  'use strict';
  const HB = (global.HB = global.HB || {});

  const TAU = Math.PI * 2;
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  const PHI = (1 + Math.sqrt(5)) / 2;
  const PANEL = '#121417';
  const FRAME = '#3F4552';
  const COPPER = '#D99B38';
  const COBALT = '#5B8FD9';
  const MOSS = '#4EA87E';
  const HEAT = '#D97348';
  const SLIDER_LABELS = ['c', 'ħ', 'G'];

  function cycle(time) {
    return time - Math.floor(time);
  }

  function smooth(p) {
    return p * p * (3 - 2 * p);
  }

  function pen(c, color, width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
  }

  function line(c, x1, y1, x2, y2) {
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
  }

  function ellipse(c, x, y, rx, ry, angle = 0, from = 0, to = TAU) {
    const dx = rx * Math.cos(from);
    const dy = ry * Math.sin(from);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    c.moveTo(x + dx * cos - dy * sin, y + dx * sin + dy * cos);
    c.ellipse(x, y, rx, ry, angle, from, to);
  }

  function dot(c, x, y, size) {
    c.fillRect(x - size * 0.5, y - size * 0.5, size, size);
  }

  function diamond(c, x, y, rx, ry) {
    c.moveTo(x, y - ry);
    c.lineTo(x + rx, y);
    c.lineTo(x, y + ry);
    c.lineTo(x - rx, y);
    c.closePath();
  }

  function polygon(c, x, y, rx, ry, sides, angle) {
    c.moveTo(x + rx * Math.cos(angle), y + ry * Math.sin(angle));
    for (let i = 1; i < sides; i++) {
      const a = angle + i * TAU / sides;
      c.lineTo(x + rx * Math.cos(a), y + ry * Math.sin(a));
    }
    c.closePath();
  }

  function arrowHead(c, x, y, angle, size) {
    c.moveTo(x - size * Math.cos(angle - 0.5), y - size * Math.sin(angle - 0.5));
    c.lineTo(x, y);
    c.lineTo(x - size * Math.cos(angle + 0.5), y - size * Math.sin(angle + 0.5));
  }

  function inFrame(draw) {
    return function (c, cx, cy, t, tier, meta, lowDetail, info) {
      c.save();
      try {
        c.translate(cx, cy);
        c.lineJoin = 'round';
        c.lineCap = 'butt';
        draw(c, t, tier, meta, lowDetail, info);
      } finally {
        c.restore();
      }
    };
  }

  function convergence(c, m, info, t, tier) {
    const level = Math.max(0, Math.min(10, info.techLevel | 0));
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * TAU / 10;
      const x = Math.cos(a);
      const y = Math.sin(a);
      pen(c, i < level ? COPPER : FRAME, i === level - 1 ? 1.55 : 1);
      line(c, (18.5 - tier * 0.25) * x, 8.7 * y, 23 * x, 11.3 * y);
      c.stroke();
    }
    if (level === 10) {
      pen(c, m.s55, 0.65);
      const a = t * 0.75;
      ellipse(c, 0, 0, 20.8, 9.9, 0, a, a + Math.PI / 3);
      ellipse(c, 0, 0, 20.8, 9.9, 0, a + Math.PI, a + Math.PI * 4 / 3);
      c.stroke();
    }
  }

  function civL2(c, t, tier, m, lowDetail, info) {
    pen(c, m.p45, 0.85);
    ellipse(c, 0, 0, 17, 3, -0.32);
    ellipse(c, 0, 0, 16, 2.5, 0.31);
    c.stroke();

    pen(c, m.primary, 0.95);
    c.moveTo(0, -8.2);
    c.lineTo(9, -4.2);
    c.lineTo(9, 3.6);
    c.lineTo(0, 7.6);
    c.lineTo(-9, 3.6);
    c.lineTo(-9, -4.2);
    c.closePath();
    c.fillStyle = PANEL;
    c.fill();
    c.stroke();
    pen(c, m.p45, 0.7);
    c.moveTo(-9, -4.2);
    c.lineTo(0, -0.3);
    c.lineTo(9, -4.2);
    line(c, 0, -0.3, 0, 7.6);
    line(c, -9, 3.6, 0, -0.4);
    line(c, 0, -0.4, 9, 3.6);
    c.stroke();

    const count = lowDetail ? 2 : tier + 2;
    for (let i = 0; i < count; i++) {
      const a = t * (2 - i * 0.18) + i * GOLDEN_ANGLE;
      const r = 2.5 + i * 0.75;
      c.fillStyle = i === 0 ? COPPER : m.secondary;
      dot(c, Math.cos(a) * r, Math.sin(a) * r * 0.47, i === 0 ? 1.8 : 0.9);
    }
    pen(c, m.secondary, 1);
    const a = t * 1.04;
    ellipse(c, 0, 0, 17, 3, -0.32, a, a + 0.72);
    ellipse(c, 0, 0, 16, 2.5, 0.31, -a, -a + 0.62);
    c.stroke();
    convergence(c, m, info, t, tier);
  }

  function civL3(c, t, tier, m, lowDetail, info) {
    const count = lowDetail ? 2 : tier + 1;
    for (let i = 0; i < count; i++) {
      const twist = t * (0.55 + i * 0.08) + i * 0.63;
      pen(c, i === 0 ? m.primary : m.p40, i === 0 ? 0.95 : 0.65);
      c.moveTo(-8, -6);
      c.quadraticCurveTo(0, -9 + Math.sin(twist) * 1.4, 8, -6);
      c.bezierCurveTo(8, -2, -8, 2, -8, 6);
      c.quadraticCurveTo(0, 9 + Math.sin(twist) * 1.4, 8, 6);
      c.bezierCurveTo(8, 2, -8, -2, -8, -6);
      ellipse(c, 0, 0, 13.5 + i * 0.75, 2.8, Math.sin(twist) * 0.32);
      c.stroke();
    }
    pen(c, m.secondary, 0.85);
    diamond(c, 0, 0, 4.7, 5.2);
    c.fillStyle = PANEL;
    c.fill();
    line(c, 0, -5.2, Math.sin(t * 1.7) * 3, 0);
    line(c, Math.sin(t * 1.7) * 3, 0, 0, 5.2);
    line(c, -4.7, 0, 4.7, 0);
    c.stroke();
    c.fillStyle = COPPER;
    const a = t * 1.45;
    dot(c, Math.cos(a) * 14, Math.sin(a * 2) * 4.7, 1.5);
    convergence(c, m, info, t, tier);
  }

  // VII · 量子时空
  function zeroPoint(c, t, tier, m, lowDetail) {
    const columns = lowDetail ? 5 : 7 + tier * 2;
    const rows = lowDetail ? 3 : 5;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        const phase = t * 5 + col * 2.31 + row * 1.43;
        const x = -20 + col * 40 / (columns - 1);
        const y = -8 + row * 16 / (rows - 1);
        c.fillStyle = Math.sin(phase) > 0.48 ? m.p55 : m.p24;
        dot(c, x, y + Math.sin(phase) * 0.72, 0.85);
      }
    }

    const pairs = lowDetail ? 1 : tier + 1;
    for (let i = 0; i < pairs; i++) {
      const tick = t * (0.83 + i * 0.042) + i * 0.37;
      const p = cycle(tick);
      if (p > 0.63) continue;
      const event = Math.floor(tick) + i * 7;
      const x = Math.sin(event * 7.17) * 15;
      const y = Math.cos(event * 3.23) * 5.8;
      const spread = 3.25 * Math.sin(Math.PI * p / 0.63);
      pen(c, m.s55, 0.65);
      line(c, x - spread, y + spread * 0.4, x + spread, y - spread * 0.4);
      c.stroke();
      c.fillStyle = m.secondary;
      dot(c, x - spread, y + spread * 0.4, 1.35);
      c.fillStyle = COBALT;
      dot(c, x + spread, y - spread * 0.4, 1.35);
    }
    pen(c, COPPER, 1);
    c.moveTo(6, -10.7);
    c.lineTo(2.4, -10.7);
    c.lineTo(0, -3);
    c.moveTo(-2, -2.4);
    c.lineTo(0, -0.7);
    c.lineTo(2, -2.4);
    c.stroke();
  }

  function entanglement(c, t, tier, m, lowDetail) {
    const spin = t * 4;
    const amplitude = 1.5 + 1.25 * Math.sin(spin);
    pen(c, m.primary, 0.95);
    for (let i = 0; i <= 28; i++) {
      const x = -10 + i * 20 / 28;
      const y = amplitude * Math.sin(x * (0.55 + tier * 0.045)) * Math.cos(x * 0.14);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    for (let side = -1; side <= 1; side += 2) {
      const x = side * 15;
      const a = side * spin + (side > 0 ? Math.PI : 0);
      pen(c, m.p55, 0.8);
      ellipse(c, x, 0, 6.3, 6.3);
      if (!lowDetail) ellipse(c, x, 0, 7.5, 2.9, Math.sin(a) * 0.52);
      c.stroke();
      pen(c, m.secondary, 1.1);
      const dx = Math.cos(a) * 4.7;
      const dy = Math.sin(a) * 4.7;
      line(c, x - dx, -dy, x + dx, dy);
      arrowHead(c, x + dx, dy, a, 2.4);
      c.stroke();
    }
  }

  function probability(c, t, tier, m, lowDetail) {
    const p = cycle(t * 0.46);
    const collapse = smooth(Math.min(1, p * 1.85));
    const spread = 1 - collapse;
    pen(c, FRAME, 0.75);
    line(c, -22, 8.6, 22, 8.6);
    line(c, -22, 8.6, -22, -8.2);
    for (let x = -18; x <= 18; x += 6) line(c, x, 8.6, x, 10.5);
    c.stroke();
    const states = lowDetail ? 2 : tier + 2;
    if (spread > 0.01) {
      pen(c, m.p40, 0.7);
      for (let j = 0; j < states; j++) {
        const peak = (j / (states - 1) - 0.5) * 28 * spread;
        const width = 3.6 + j * 0.66;
        const height = (8.6 + (j % 3) * 2) * spread;
        for (let i = 0; i <= 36; i++) {
          const x = i - 18;
          const y = 8 - height * Math.exp(-(((x - peak) / width) ** 2));
          if (i === 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
      }
      c.stroke();
    }
    pen(c, m.secondary, 1.25);
    for (let x = -20; x <= 20; x++) {
      const y = 8 - (5 + collapse * 13) * Math.exp(-((x / (5.8 - collapse * 3.9)) ** 2));
      if (x === -20) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    c.fillStyle = COPPER;
    dot(c, 0, 3 - collapse * 13, 1.5);
  }

  function timeDilation(c, t, tier, m, lowDetail) {
    pen(c, m.p55, 0.85);
    ellipse(c, 0, 0, 18.4, 11.2);
    ellipse(c, 0, 0, 10.7, 7.6);
    c.stroke();
    pen(c, m.p45, 0.7);
    const ticks = lowDetail ? 8 : 8 + tier * 4;
    for (let i = 0; i < ticks; i++) {
      const a = i * TAU / ticks;
      const x = Math.cos(a);
      const y = Math.sin(a);
      line(c, 16.5 * x, 9.4 * y, 18.3 * x, 11.1 * y);
    }
    c.stroke();
    pen(c, m.primary, 0.9);
    c.moveTo(-4.6, 9);
    c.lineTo(-2.8, -4);
    c.lineTo(0, -10.8);
    c.lineTo(2.8, -4);
    c.lineTo(4.6, 9);
    c.closePath();
    c.fillStyle = PANEL;
    c.fill();
    c.stroke();
    pen(c, COPPER, 1.25);
    const slow = t * 0.33;
    line(c, 0, 0, 16 * Math.cos(slow), 9.6 * Math.sin(slow));
    c.stroke();
    pen(c, m.secondary, 1.15);
    const fast = -t * 4.2;
    line(c, 0, 0, 9 * Math.cos(fast), 6.3 * Math.sin(fast));
    c.stroke();
  }

  function causalRewind(c, t, tier, m, lowDetail) {
    pen(c, m.primary, 0.95);
    line(c, -19, -4.8, 16, 4.2);
    arrowHead(c, 16, 4.2, 0.25, 3.2);
    c.stroke();
    pen(c, m.s55, 0.9);
    c.moveTo(16, 4.2);
    c.bezierCurveTo(25, 11.2, -8, 12.3, -19, -4.8);
    arrowHead(c, -19, -4.8, -2.14, 3.2);
    c.stroke();
    const count = lowDetail ? 1 : tier + 1;
    for (let i = 0; i < count; i++) {
      const p = cycle(t * 0.55 - i * 0.1);
      if (p < 0.53) {
        const u = p / 0.53;
        pen(c, m.secondary, 1);
        arrowHead(c, -19 + u * 35, -4.8 + u * 9, 0.25, 2.7);
        c.stroke();
      } else {
        const u = (p - 0.53) / 0.47;
        const v = 1 - u;
        c.fillStyle = COPPER;
        dot(c,
          16 * v ** 3 + 75 * v * v * u - 24 * v * u * u - 19 * u ** 3,
          4.2 * v ** 3 + 33.6 * v * v * u + 36.9 * v * u * u - 4.8 * u ** 3, 1.4);
      }
    }
    pen(c, COPPER, 0.75);
    const r = 1.6 + Math.max(0, 1 - cycle(t * 0.55) * 7) * 3;
    ellipse(c, -19, -4.8, r, r);
    c.stroke();
  }

  function parallelBranches(c, t, tier, m, lowDetail) {
    pen(c, m.primary, 1.05);
    line(c, -22, 0, -6, 0);
    for (let branch = -1; branch <= 1; branch++) {
      c.moveTo(0, 0);
      c.lineTo(8, branch * 7.6);
      c.lineTo(22, branch * 7.6);
      arrowHead(c, 22, branch * 7.6, 0, 2.8);
    }
    c.stroke();
    pen(c, m.secondary, 0.95);
    polygon(c, -3, 0, 5.3, 6.6, 3, 0);
    c.fillStyle = PANEL;
    c.fill();
    c.stroke();
    const count = lowDetail ? 1 : tier + 1;
    c.fillStyle = COPPER;
    for (let i = 0; i < count; i++) {
      const p = cycle(t * 0.65 - i * 0.13);
      if (p < 0.39) {
        dot(c, -22 + p * 44, 0, 1.5);
      } else {
        const x = (p - 0.39) * 35;
        for (let branch = -1; branch <= 1; branch++) {
          dot(c, x, branch * Math.min(x / 8, 1) * 7.6, 1.25);
        }
      }
    }
  }

  function entropy(c, t, tier, m, lowDetail) {
    const size = lowDetail ? 3 : tier < 3 ? 4 : 5;
    pen(c, m.p40, 0.7);
    c.rect(-10, -9, 20, 18);
    c.stroke();
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        const index = row * size + col;
        const p = cycle(t * 0.64 + index * 0.117);
        const absorb = smooth(Math.max(0, Math.min(1, (p - 0.19) / 0.55)));
        const side = index % 2 === 0 ? 1 : -1;
        const x = (col / (size - 1) - 0.5) * 14;
        const y = (row / (size - 1) - 0.5) * 12;
        const startX = side * (16 + Math.sin(t * 9 + index * 2.3) * 5);
        const startY = Math.cos(t * 7 + index * 4.7) * 9.2;
        const aligned = absorb > 0.92;
        c.fillStyle = aligned ? m.secondary : m.p75;
        dot(c, startX + (x - startX) * absorb, startY + (y - startY) * absorb,
          aligned ? 1.25 + tier * 0.12 : 1.5);
      }
    }
    pen(c, m.s55, 0.65);
    line(c, -14, 0, -10, 0);
    arrowHead(c, -10, 0, 0, 2.5);
    line(c, 14, 0, 10, 0);
    arrowHead(c, 10, 0, Math.PI, 2.5);
    c.stroke();
  }

  function gravityLoom(c, t, tier, m, lowDetail) {
    const rows = lowDetail ? 5 : tier + 5;
    const cols = lowDetail ? 5 : tier + 6;
    const phase = t * 2.8;
    pen(c, m.p55, 0.72);
    // Plus polarization stretches one axis while contracting the other.
    for (let i = 0; i < rows; i++) {
      const y = -8 + i * 16 / (rows - 1);
      for (let j = 0; j <= 16; j++) {
        const x = -18 + j * 36 / 16;
        const strain = 0.155 * Math.sin(x * 0.19 - phase);
        if (j === 0) c.moveTo(x * (1 + strain), y * (1 - strain));
        else c.lineTo(x * (1 + strain), y * (1 - strain));
      }
    }
    for (let i = 0; i < cols; i++) {
      const x = -18 + i * 36 / (cols - 1);
      const strain = 0.155 * Math.sin(x * 0.19 - phase);
      line(c, x * (1 + strain), -8 * (1 - strain), x * (1 + strain), 8 * (1 - strain));
    }
    c.stroke();
    const x = Math.asin(Math.sin(phase * 0.47)) * 11.7;
    pen(c, m.secondary, 1);
    diamond(c, x, Math.sin(x * 0.19 - phase) * 3.1, 3.7, 1.65);
    c.fillStyle = PANEL;
    c.fill();
    c.stroke();
  }

  function lightCone(c, t, tier, m, lowDetail) {
    const spread = 7 + (9 + tier) * (0.5 + 0.5 * Math.sin(t * 2.1));
    pen(c, FRAME, 0.8);
    line(c, -23, 0, 23, 0);
    line(c, 0, 11.8, 0, -11.8);
    arrowHead(c, 0, -11.8, -Math.PI / 2, 2);
    c.stroke();
    pen(c, m.primary, 0.95);
    for (let side = -1; side <= 1; side += 2) {
      c.moveTo(-spread, side * 8.9);
      c.lineTo(0, 0);
      c.lineTo(spread, side * 8.9);
      ellipse(c, 0, side * 8.9, spread, 2.05);
      if (!lowDetail) {
        for (let i = 1; i <= tier; i++) {
          const k = i / (tier + 1);
          ellipse(c, 0, side * 8.9 * k, spread * k, 2.05 * k);
        }
      }
    }
    c.stroke();
    c.fillStyle = COPPER;
    dot(c, 0, 0, 2.15);
  }

  function spacetimeAnchor(c, t, tier, m, lowDetail) {
    const rows = lowDetail ? 3 : tier + 4;
    pen(c, m.p40, 0.75);
    for (let row = 0; row < rows; row++) {
      const base = -8 + row * 16 / (rows - 1);
      for (let x = -22; x <= 22; x += 2) {
        const y = base + Math.sin(x * 0.31 - t * 3 + row * 0.71) * 1.9;
        if (x === -22) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    for (let col = -3; col <= 3; col++) {
      for (let y = -8; y <= 8; y += 2) {
        const x = col * 6 + Math.sin(y * 0.29 - t * 3 + col) * 1.35;
        if (y === -8) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    c.stroke();

    pen(c, m.secondary, 0.8);
    ellipse(c, 0, 0, 10.5, 9.1);
    line(c, -12, 0, -9, 0);
    line(c, 9, 0, 12, 0);
    line(c, 0, -10.7, 0, -7.8);
    line(c, 0, 7.8, 0, 10.7);
    c.stroke();
    pen(c, m.primary, 1.35);
    diamond(c, 0, 0, 3.8, 3.2);
    c.fillStyle = PANEL;
    c.fill();
    for (let sx = -1; sx <= 1; sx += 2) {
      for (let sy = -1; sy <= 1; sy += 2) {
        c.moveTo(sx * 2, sy);
        c.lineTo(sx * 6, sy * 2.4);
        c.lineTo(sx * 7.6, sy * 5.4);
        c.lineTo(sx * 5.3, sy * 5);
      }
    }
    c.stroke();
    c.fillStyle = COPPER;
    dot(c, 0, 0, 1.75);
  }

  const tesseractX = new Float64Array(16);
  const tesseractY = new Float64Array(16);

  function tesseract(c, t, tier, m, lowDetail) {
    const xw = t * 0.79;
    const yz = t * 0.61 + 0.37;
    const cosXW = Math.cos(xw);
    const sinXW = Math.sin(xw);
    const cosYZ = Math.cos(yz);
    const sinYZ = Math.sin(yz);
    // Rotate in two orthogonal 4D planes, then project 4D → 3D → 2D.
    for (let i = 0; i < 16; i++) {
      const x = i & 1 ? 1 : -1;
      const y = i & 2 ? 1 : -1;
      const z = i & 4 ? 1 : -1;
      const w = i & 8 ? 1 : -1;
      const x1 = x * cosXW - w * sinXW;
      const w1 = x * sinXW + w * cosXW;
      const y1 = y * cosYZ - z * sinYZ;
      const z1 = y * sinYZ + z * cosYZ;
      const scale4 = 3.8 / (3.8 - w1);
      const depth = (z1 * 0.86 - x1 * 0.45) * scale4;
      const scale = scale4 * 7 / (7 - depth);
      tesseractX[i] = (x1 * 0.86 + z1 * 0.45) * scale * 7.5;
      tesseractY[i] = (y1 * 0.97 + z1 * 0.18 - x1 * 0.13) * scale * 3.75;
    }
    for (let axis = 1; axis <= 8; axis *= 2) {
      pen(c, axis === 8 ? m.secondary : m.primary, axis === 8 ? 1.05 : 0.75);
      for (let i = 0; i < 16; i++) {
        if (i & axis) continue;
        const other = i | axis;
        line(c, tesseractX[i], tesseractY[i], tesseractX[other], tesseractY[other]);
      }
      c.stroke();
    }
    c.fillStyle = COPPER;
    const count = lowDetail ? 1 : tier + 2;
    for (let i = 0; i < count; i++) {
      const vertex = (Math.floor(t * 3) + i * 5) & 15;
      dot(c, tesseractX[vertex], tesseractY[vertex], 1.25);
    }
  }

  // VIII · 宇宙工程
  function darkMatter(c, t, tier, m, lowDetail) {
    const count = lowDetail ? 3 : tier + 4;
    pen(c, m.p40, 0.8);
    ellipse(c, -4, 0, 15, 4.3, -0.35, 0.25, 2.85);
    ellipse(c, -4, 0, 15, 4.3, -0.35, 3.38, 5.89);
    ellipse(c, -4, 0, 11.5, 2.8, -0.35, 3.9, 5.5);
    c.stroke();
    for (let i = 0; i < count; i++) {
      const p = cycle(t * 0.51 + i / count);
      const a = i * GOLDEN_ANGLE;
      const pull = smooth(Math.max(0, (p - 0.25) / 0.75));
      const x = -4 + Math.cos(a + p) * (8 + (i % 3) * 2.7);
      const y = Math.sin(a + p) * 5.4;
      c.fillStyle = pull > 0.5 ? m.s68 : m.p24;
      dot(c, x + (15 - x) * pull, y * (1 - pull), 1.15);
    }
    pen(c, m.secondary, 1);
    c.moveTo(14, -4.7);
    c.lineTo(19, -2.5);
    c.lineTo(22, -2.5);
    c.lineTo(22, 2.5);
    c.lineTo(19, 2.5);
    c.lineTo(14, 4.7);
    c.stroke();
    pen(c, COPPER, 0.8);
    const jaw = 2.2 + Math.sin(t * 3.2) * 0.55;
    line(c, 13, -jaw, 17, -jaw * 0.55);
    line(c, 13, jaw, 17, jaw * 0.55);
    c.stroke();
  }

  function darkEnergy(c, t, tier, m, lowDetail) {
    const rows = lowDetail ? 3 : 5;
    const cols = lowDetail ? 3 : tier + 3;
    pen(c, m.p45, 0.7);
    for (let i = 0; i < cols; i++) {
      const p = cycle(t * 0.62 + i / cols);
      const x = 5 + p * p * 17;
      const h = 3.6 + p * p * 6.8;
      for (let side = -1; side <= 1; side += 2) {
        line(c, side * x, -h, side * x, h);
        c.fillStyle = p > 0.62 ? m.s55 : m.primary;
        for (let row = 0; row < rows; row++) {
          const y = h * (2 * row / (rows - 1) - 1);
          dot(c, side * x, y, 1.15);
        }
      }
    }
    for (let row = 0; row < rows; row++) {
      const slope = 2 * row / (rows - 1) - 1;
      line(c, 5, slope * 3.6, 22, slope * 10.4);
      line(c, -5, slope * 3.6, -22, slope * 10.4);
    }
    c.stroke();
    pen(c, m.secondary, 0.95);
    c.rect(-5, -6.2, 10, 12.4);
    c.fillStyle = PANEL;
    c.fill();
    c.stroke();
    const piston = Math.sin(t * 3.9) * 2.7;
    pen(c, HEAT, 1.25);
    line(c, -3.6, piston, 3.6, piston);
    line(c, 0, piston, 0, -5);
    c.stroke();
  }

  function wormhole(c, t, tier, m, lowDetail) {
    const rings = lowDetail ? 2 : tier + 2;
    pen(c, m.p45, 0.8);
    for (let i = 0; i < rings; i++) {
      const k = i / rings;
      const rx = 5.5 - 2 * k;
      const ry = 9 - 5 * k;
      ellipse(c, -14 + 5 * k, -1 + 2.7 * k, rx, ry, -0.25);
      ellipse(c, 14 - 5 * k, 1 - 2.7 * k, rx, ry, -0.25);
    }
    c.stroke();
    pen(c, m.s55, 0.9);
    ellipse(c, -14, -1, 5.5, 9, -0.25);
    ellipse(c, 14, 1, 5.5, 9, -0.25);
    c.moveTo(-9, 1.7);
    c.bezierCurveTo(-5, 1.7, -5, -5.8, 0, 0);
    c.bezierCurveTo(5, 5.8, 5, -1.7, 9, -1.7);
    c.stroke();
    const count = lowDetail ? 1 : 2 + tier;
    for (let i = 0; i < count; i++) {
      const p = cycle(t * 0.7 - i * 0.14);
      c.fillStyle = p < 0.5 ? m.secondary : COPPER;
      if (p < 0.5) {
        const u = 2 * p;
        dot(c, -24 + 15 * u, -5.5 + 7.2 * u, 1.65);
      } else {
        const u = 2 * p - 1;
        dot(c, 9 + 15 * u, -1.7 + 7.2 * u, 1.65);
      }
    }
  }

  function whiteHole(c, t, tier, m, lowDetail) {
    const count = lowDetail ? 7 : 8 + tier * 3;
    for (let i = 0; i < count; i++) {
      const p = cycle(t * (1.2 + i % 4 * 0.16) + i * 0.37);
      const a = i * TAU / count;
      const start = Math.max(0, p - 0.23);
      pen(c, p < 0.5 ? m.secondary : m.p45, p < 0.5 ? 0.95 : 0.65);
      for (let j = 0; j <= 4; j++) {
        const u = start + (p - start) * j / 4;
        const bend = a + u * 0.64;
        const r = 0.14 + 0.86 * u;
        const x = 23 * r * Math.cos(bend);
        const y = 11 * r * Math.sin(bend);
        if (j === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
    pen(c, m.primary, 0.85);
    ellipse(c, 0, 0, 4.35, 3.2);
    c.stroke();
    c.fillStyle = m.secondary;
    c.beginPath();
    diamond(c, 0, 0, 2.85, 2.35);
    c.fill();
  }

  function galaxySeeder(c, t, tier, m, lowDetail) {
    pen(c, m.p55, 0.7);
    const turn = t * 0.35;
    for (let arm = 0; arm < 2; arm++) {
      for (let i = 0; i <= 26; i++) {
        const u = i / 26;
        const a = turn + arm * Math.PI + u * TAU * 0.82;
        const x = (2 + 17 * u) * Math.cos(a);
        const y = (1 + 7 * u) * Math.sin(a);
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    c.stroke();
    const seeds = lowDetail ? 2 : tier + 3;
    for (let i = 0; i < seeds; i++) {
      const p = cycle(t * 0.37 + i / seeds);
      const u = Math.min(1, p / 0.67);
      const dropTime = Math.max(0, p - 0.67) / 0.37;
      const a = turn - dropTime * 0.35 + i % 2 * Math.PI + u * TAU * 0.82;
      const x = (2 + 17 * u) * Math.cos(a);
      const y = (1 + 7 * u) * Math.sin(a);
      c.fillStyle = p < 0.67 ? COPPER : m.secondary;
      dot(c, x, y, 1.3);
      if (p < 0.67) continue;
      const bloom = Math.sin(Math.PI * (p - 0.67) / 0.33) * 0.9 + 0.1;
      pen(c, m.s55, 0.7);
      for (let arm = 0; arm < 2; arm++) {
        c.moveTo(x, y);
        for (let j = 1; j <= 7; j++) {
          const angle = a + arm * Math.PI + j * 0.4 + t * 2;
          lineToSpiral(c, x, y, angle, 3.4 * j * bloom / 7, 0.63);
        }
      }
      c.stroke();
    }
  }

  function lineToSpiral(c, x, y, angle, radius, flatten) {
    c.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius * flatten);
  }

  function microwave(c, t, tier, m, lowDetail) {
    const rings = lowDetail ? 3 : tier + 3;
    for (let ring = 1; ring <= rings; ring++) {
      const r = ring / rings;
      pen(c, ring % 2 === 0 ? m.p75 : m.p45, 0.75);
      for (let i = 0; i <= 40; i++) {
        const a = i * TAU / 40;
        const anisotropy = 1 + 0.1 * Math.sin(3 * a + r * 14) * Math.cos(t * 3.1);
        const x = 20 * r * Math.cos(a) * anisotropy;
        const y = 9.5 * r * Math.sin(a) * anisotropy;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI - 4.2) / 3;
      c.fillStyle = Math.sin(t * 3.1) * Math.cos(3 * a + 4.2) > 0 ? m.secondary : m.p55;
      dot(c, 14 * Math.cos(a), 6.65 * Math.sin(a), 1.2);
    }
  }

  function physicalConstants(c, t, tier, m, lowDetail) {
    const sweep = cycle(t * 0.46);
    const motion = Math.sin(TAU * sweep) * (1 - smooth(Math.max(0, (sweep - 0.45) / 0.55)));
    const lock = Math.abs(motion) < 0.13;
    c.font = '7px monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let row = 0; row < 3; row++) {
      const y = (row - 1) * 7.4;
      const x = motion * (row === 1 ? -10 : 7 + row * 2);
      c.fillStyle = m.secondary;
      c.fillText(SLIDER_LABELS[row], -20.5, y);
      pen(c, m.p55, 0.65);
      c.rect(-15.5, y - 2.35, 35, 4.7);
      const ticks = lowDetail ? 4 : tier + 5;
      for (let i = 0; i < ticks; i++) {
        const tick = -13 + i * 30 / (ticks - 1);
        line(c, tick, y + 2.35, tick, y + (i % 2 === 0 ? 0 : 0.85));
      }
      c.stroke();
      c.fillStyle = lock ? COPPER : m.primary;
      c.fillRect(x - 2.3, y - 2, 4.6, 4);
    }
    pen(c, lock ? COPPER : m.s55, 0.65);
    line(c, 0, -11.5, 0, 11.5);
    c.stroke();
  }

  function vacuumDecay(c, t, tier, m, lowDetail) {
    const p = cycle(t * 0.57);
    const front = Math.min(1, p * 2.25);
    const radius = 0.05 + 0.95 * front * front;
    pen(c, m.p55, 0.9);
    c.rect(-22, -10.7, 44, 21.4);
    c.stroke();
    const rows = lowDetail ? 2 : tier + 2;
    pen(c, m.p24, 0.65);
    for (let i = 1; i <= rows; i++) {
      const y = -10.7 + i * 21.4 / (rows + 1);
      line(c, -22, y, 22, y);
    }
    c.stroke();
    if (p < 0.72) {
      pen(c, p < 0.42 ? m.secondary : m.p55, 1.1);
      ellipse(c, 0, 0, 20.8 * radius, 9.35 * radius);
      c.fillStyle = p < 0.42 ? m.p24 : m.p14;
      c.fill();
      c.stroke();
      const shock = Math.min(1, radius + p * 0.6);
      pen(c, m.s55, 0.7);
      ellipse(c, 0, 0, 21.9 * shock, 10.45 * shock);
      c.stroke();
    }
    c.beginPath();
    c.fillStyle = p < 0.12 ? m.secondary : HEAT;
    diamond(c, 0, 0, 1.7, 1.7);
    c.fill();
  }

  function bigRip(c, t, tier, m, lowDetail) {
    const count = lowDetail ? 3 : tier + 3;
    for (let side = -1; side <= 1; side += 2) {
      const pull = 0.5 + Math.sin(t * 2.9 + side * 0.35) * 0.5;
      const end = side * (20.4 + 2.1 * pull);
      pen(c, m.primary, 0.75);
      for (let i = 0; i < count; i++) {
        const y = -9.6 + i * 19.2 / (count - 1);
        c.moveTo(side * 4, y * 0.24);
        c.quadraticCurveTo(side * (10 + pull * 5), y * 0.28, end, y);
      }
      line(c, end, -10.1, end, 10.1);
      c.stroke();
      c.fillStyle = HEAT;
      dot(c, end, -9.6, 1.45);
      dot(c, end, 9.6, 1.45);
    }
    pen(c, m.secondary, 1.15);
    ellipse(c, 0, 0, 6.1, 6.5);
    ellipse(c, 0, 0, 7.7, 4.35, 0.18);
    diamond(c, 0, 0, 4.6, 4.5);
    c.fillStyle = PANEL;
    c.fill();
    c.stroke();
    pen(c, COPPER, 1.3);
    line(c, -2.35, 0, 2.35, 0);
    line(c, 0, -2.35, 0, 2.35);
    c.stroke();
  }

  function multiverseBridge(c, t, tier, m, lowDetail) {
    pen(c, m.primary, 0.95);
    ellipse(c, -14, 0, 9.1, 8.9);
    ellipse(c, 14, 0, 9.1, 8.9);
    line(c, -10, -2.35, 10, -2.35);
    line(c, -10, 2.35, 10, 2.35);
    c.stroke();
    pen(c, m.s55, 0.65);
    ellipse(c, -14, 0, 7, 2.25, -0.45);
    ellipse(c, 14, 0, 7, 2.25, 0.45);
    for (let i = 0; i <= tier + 2; i++) {
      const x = -9 + i * 18 / (tier + 2);
      line(c, x, 2.35, x + 1, -2.35);
    }
    c.stroke();
    c.fillStyle = COPPER;
    const count = lowDetail ? 1 : tier + 1;
    for (let i = 0; i < count; i++) {
      const p = cycle(t * 0.49 - i * 0.19);
      dot(c, -14 + 28 * p, 0, 1.45);
    }
    c.fillStyle = m.secondary;
    dot(c, -14, 0, 1.75);
    dot(c, 14, 0, 1.75);
  }

  function genesis(c, t, tier, m, lowDetail) {
    const p = cycle(t * 0.34);
    const charge = smooth(Math.min(1, p / 0.57));
    pen(c, m.p55, 0.8);
    const arcs = lowDetail ? 2 : tier + 2;
    for (let i = 0; i < arcs; i++) {
      const a = i * TAU / arcs - t * (0.45 + charge * 0.37);
      ellipse(c, 0, 0, 18 - charge * 9, 8.9 - charge * 4.2, 0, a, a + 0.52);
    }
    c.stroke();
    if (p > 0.57) {
      const burst = (p - 0.57) / 0.43;
      const rings = lowDetail ? 2 : tier + 2;
      for (let i = 0; i < rings; i++) {
        const r = burst * 1.35 - i * 0.12;
        if (r <= 0 || r >= 1) continue;
        pen(c, r < 0.48 ? m.secondary : m.p55, 0.7 + (1 - r) * 0.55);
        ellipse(c, 0, 0, 2 + 21.5 * r, 1 + 10.4 * r);
        c.stroke();
      }
    }
    const r = p < 0.57
      ? 2.7 - charge * 1.35 + 0.4 * Math.sin(t * (9 + charge * 3))
      : 1.25 + 3.1 * Math.max(0, 1 - (p - 0.57) * 7);
    pen(c, COPPER, 1.05);
    polygon(c, 0, 0, r * 1.45, r, 6, t * 0.8);
    c.fillStyle = m.secondary;
    c.fill();
    c.stroke();
  }

  // IX · 高维概念
  function manifold(c, t, tier, m, lowDetail) {
    const bands = lowDetail ? 3 : tier + 3;
    const steps = lowDetail ? 24 : 40;
    for (let band = 0; band < bands; band++) {
      const v = -1 + band * 2 / (bands - 1);
      pen(c, band === 0 || band === bands - 1 ? m.primary : m.p55, 0.75);
      // A Möbius band closes after two turns away from its centerline.
      for (let i = 0; i <= steps; i++) {
        const u = i * TAU / steps + t * 0.65;
        const half = u * 0.5;
        const radial = 14 + 4.7 * v * Math.cos(half);
        const x = radial * Math.cos(u);
        const y = radial * Math.sin(u) * 0.42 + 3.25 * v * Math.sin(half);
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
    pen(c, m.s55, 0.65);
    const ribs = lowDetail ? 4 : tier + 5;
    for (let i = 0; i < ribs; i++) {
      const u = i * TAU / ribs + t * 0.65;
      const radius = 4.7 * Math.cos(u * 0.5);
      const lift = 3.25 * Math.sin(u * 0.5);
      line(c,
        (14 - radius) * Math.cos(u), (14 - radius) * Math.sin(u) * 0.42 - lift,
        (14 + radius) * Math.cos(u), (14 + radius) * Math.sin(u) * 0.42 + lift);
    }
    c.stroke();
  }

  function stringHarp(c, t, tier, m, lowDetail) {
    const cursor = Math.sin(t * 1.6) * 8.5;
    pen(c, m.secondary, 0.95);
    line(c, -19, -10.6, -19, 10.6);
    line(c, 19, -10.6, 19, 10.6);
    c.stroke();
    const steps = lowDetail ? 24 : 26 + tier * 4;
    for (let string = 0; string < 5; string++) {
      const base = (string - 2) * 4.25;
      const harmonic = string + 1;
      const amplitude = (0.8 + Math.max(0, 1 - Math.abs(cursor - base) / 6) * 1.55)
        * Math.cos(t * (2.2 + harmonic * 0.9));
      pen(c, Math.abs(cursor - base) < 1.8 ? m.secondary : m.primary, 0.8);
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = -19 + u * 38;
        const y = base + amplitude * Math.sin(Math.PI * harmonic * u);
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
    pen(c, COPPER, 0.95);
    line(c, -4, cursor, 4, cursor);
    diamond(c, 0, cursor, 1.7, 1.35);
    c.stroke();
  }

  function braneCollision(c, t, tier, m, lowDetail) {
    const p = cycle(t * 0.53);
    const distance = Math.abs(Math.cos(p * Math.PI)) ** 1.45 * 7.2;
    pen(c, m.primary, 0.9);
    const strands = lowDetail ? 2 : tier + 2;
    for (let side = -1; side <= 1; side += 2) {
      const y = side * distance;
      c.moveTo(-21, y + 2.5);
      c.lineTo(-11, y - 3.8);
      c.lineTo(21, y - 2.5);
      c.lineTo(11, y + 3.8);
      c.closePath();
      for (let i = 1; i <= strands; i++) {
        const q = i / (strands + 1);
        line(c, -21 + q * 32, y + 2.5 + q * 1.3, -11 + q * 32, y - 3.8 + q * 1.3);
      }
    }
    c.stroke();
    const wave = (p - 0.45) / 0.39;
    if (wave < 0 || wave > 1) return;
    pen(c, wave < 0.45 ? m.secondary : m.s55, 0.9);
    const r = 1.5 + wave * 17;
    ellipse(c, 0, 0, r, r * 0.3, -0.07);
    if (!lowDetail && tier > 2) ellipse(c, 0, 0, r * 0.77, r * 0.23, 0.1);
    c.stroke();
    c.fillStyle = COPPER;
    const sparks = lowDetail ? 2 : tier + 3;
    for (let i = 0; i < sparks; i++) {
      const a = i * GOLDEN_ANGLE;
      dot(c, Math.cos(a) * r, Math.sin(a) * r * 0.54, 1.4 - wave * 0.6);
    }
  }

  function axioms(c, t, tier, m, lowDetail) {
    const spin = t * 0.58;
    pen(c, m.p45, 0.7);
    ellipse(c, 0, 0, 20.5, 11);
    polygon(c, 0, 0, 20.5, 11, 5, spin);
    c.stroke();
    pen(c, m.primary, 0.85);
    const constructions = lowDetail ? 1 : tier;
    for (let i = 0; i < constructions; i++) {
      polygon(c, 0, 0, 17 - i * 2.45, 9.35 - i * 1.27, 3 + i, -spin + i * 0.36);
    }
    c.stroke();
    pen(c, m.secondary, 1.03);
    for (let i = 0; i <= 46; i++) {
      const a = i * TAU * 1.4 / 46;
      const r = 17.4 * PHI ** (-a / (Math.PI / 2));
      const x = r * Math.cos(a + spin);
      const y = r * Math.sin(a + spin) * 0.59;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    c.fillStyle = COPPER;
    dot(c, 17.4 * Math.cos(spin), 10.266 * Math.sin(spin), 1.4);
  }

  function logicMatrix(c, t, tier, m, lowDetail) {
    const phase = cycle(t * 0.36);
    const step = Math.min(16, Math.floor(phase * 20));
    let inputs = (Math.floor(t * 0.36) + 5) & 15;
    pen(c, m.p40, 0.65);
    for (let row = 0; row < 4; row++) {
      const y = (row - 1.5) * 5.35;
      line(c, -21, y, 13.5, y);
      line(c, 13.5, y, 21, 0);
    }
    c.stroke();
    for (let col = 0; col < 4; col++) {
      let outputs = 0;
      const x = -15 + col * 9;
      for (let row = 0; row < 4; row++) {
        const y = (row - 1.5) * 5.35;
        const a = (inputs >> row) & 1;
        const b = (inputs >> ((row + 1) % 4)) & 1;
        let bit;
        switch ((row + col) % 4) {
          case 0: bit = a & b; break;
          case 1: bit = a ^ b; break;
          case 2: bit = a | b; break;
          default: bit = 1 - (a & b);
        }
        outputs |= bit << row;
        const ready = col * 4 + row < step;
        c.fillStyle = ready && bit ? m.p45 : PANEL;
        c.fillRect(x - 3, y - 2, 6, 4);
        c.strokeStyle = ready ? m.primary : FRAME;
        c.lineWidth = 0.7;
        c.strokeRect(x - 3, y - 2, 6, 4);
        if (!lowDetail || ready) {
          c.fillStyle = ready && bit ? m.secondary : m.p40;
          dot(c, x, y, bit && ready ? 1.6 : 0.82);
        }
        if (tier > 1 && col <= tier - 2) {
          c.fillStyle = ready ? m.s55 : FRAME;
          const nextY = (((row + 3) % 4) - 1.5) * 5.35;
          dot(c, x + 4.4, (nextY + y) * 0.5, 0.9);
        }
      }
      inputs = outputs;
    }
    pen(c, step === 16 ? COPPER : FRAME, 0.85);
    diamond(c, 21, 0, 2.35, 2.5);
    c.fillStyle = step === 16 && inputs !== 0 ? m.secondary : PANEL;
    c.fill();
    c.stroke();
  }

  const TETRA = [
    [1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]
  ];
  const OCTA = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]
  ];
  const ICOSA = [
    [0, 1, PHI], [0, -1, PHI], [0, 1, -PHI], [0, -1, -PHI],
    [1, PHI, 0], [-1, PHI, 0], [1, -PHI, 0], [-1, -PHI, 0],
    [PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, 1], [-PHI, 0, -1]
  ];

  function makeSolid(points, edgeLengthSquared, radius) {
    const edges = [];
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const a = points[i];
        const b = points[j];
        const lengthSquared = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
        if (Math.abs(lengthSquared - edgeLengthSquared) < 0.0001) edges.push(i, j);
      }
    }
    return { points, edges, radius };
  }

  const SOLIDS = [
    makeSolid(TETRA, 8, Math.sqrt(3)),
    makeSolid(OCTA, 2, 1),
    makeSolid(ICOSA, 4, Math.hypot(1, PHI))
  ];
  const solidX = new Float64Array(12);
  const solidY = new Float64Array(12);
  const solidDepth = new Float64Array(12);

  function wireSolid(c, solid, angle, tilt, rx, ry, m, joints) {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    const { points, edges, radius } = solid;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const x = (p[0] * ca - p[2] * sa) / radius;
      const y = p[1] / radius;
      const z = (p[0] * sa + p[2] * ca) / radius;
      const depth = y * st + z * ct;
      const perspective = 4.4 / (4.4 - depth);
      solidX[i] = x * rx * perspective;
      solidY[i] = (y * ct - z * st) * ry * perspective;
      solidDepth[i] = depth;
    }
    for (let front = 0; front < 2; front++) {
      pen(c, front ? m.secondary : m.p55, front ? 0.95 : 0.68);
      for (let i = 0; i < edges.length; i += 2) {
        const a = edges[i];
        const b = edges[i + 1];
        if ((solidDepth[a] + solidDepth[b] >= 0) !== Boolean(front)) continue;
        line(c, solidX[a], solidY[a], solidX[b], solidY[b]);
      }
      c.stroke();
    }
    c.fillStyle = COPPER;
    for (let i = 0; i < joints && i < points.length; i++) {
      if (solidDepth[i] > 0) dot(c, solidX[i], solidY[i], 1.3);
    }
  }

  function platonic(c, t, tier, m, lowDetail) {
    const time = t * 0.54;
    const index = (Math.floor(time) % SOLIDS.length + SOLIDS.length) % SOLIDS.length;
    const blend = smooth(Math.max(0, (cycle(time) - 0.65) / 0.35));
    pen(c, m.p40, 0.7);
    ellipse(c, 0, 0, 20, 9.8);
    c.stroke();
    const alpha = c.globalAlpha;
    c.globalAlpha = alpha * (1 - blend);
    wireSolid(c, SOLIDS[index], t * 1.25, 0.47, 11.8 - 2 * blend, 9 - blend, m, lowDetail ? 0 : tier + 1);
    if (blend > 0) {
      c.globalAlpha = alpha * blend;
      wireSolid(c, SOLIDS[(index + 1) % SOLIDS.length], t * 1.25, 0.47,
        9.8 + 2 * blend, 8 + blend, m, lowDetail ? 0 : tier + 1);
    }
    c.globalAlpha = alpha;
  }

  function consciousness(c, t, tier, m, lowDetail) {
    pen(c, COBALT, 0.8);
    const waves = lowDetail ? 2 : 4;
    for (let row = 0; row < waves; row++) {
      for (let i = 0; i <= 30; i++) {
        const x = -22 + i * 44 / 30;
        const y = 4 + row * 1.6 + Math.sin(x * 0.41 - t * 3.5 + row * 0.75) * 1.42;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    c.stroke();
    pen(c, m.primary, 0.85);
    c.moveTo(-11, -4.1);
    c.lineTo(-6.5, -8.35);
    c.lineTo(4, -10.6);
    c.lineTo(11, -7);
    c.lineTo(7.2, -3.2);
    c.lineTo(-5, -1.8);
    c.closePath();
    line(c, -6.5, -8.35, 7.2, -3.2);
    line(c, -11, -4.1, 11, -7);
    line(c, -5, -1.8, 4, -10.6);
    c.stroke();
    const count = lowDetail ? 3 : tier * 2 + 4;
    for (let i = 0; i < count; i++) {
      const p = cycle(t * 0.57 + i / count);
      const x = Math.sin(i * GOLDEN_ANGLE) * (17 - 13 * p) + Math.sin(t * 4 + i) * (1 - p);
      const y = 7.4 - 14.3 * p;
      c.fillStyle = p > 0.65 ? m.secondary : m.p75;
      dot(c, x, y, p > 0.65 ? 1.45 : 1.05);
    }
  }

  const dataX = new Float64Array(22);
  const dataY = new Float64Array(22);

  function information(c, t, tier, m, lowDetail) {
    const count = lowDetail ? 9 : 12 + tier * 2;
    for (let i = 0; i < count; i++) {
      const a = i * GOLDEN_ANGLE + t * (i % 2 ? -2.4 : 2.8);
      const radius = 0.41 + 0.55 * Math.sin(i * 2.21 + t * 1.9) ** 2;
      dataX[i] = Math.cos(a) * (radius * 22);
      dataY[i] = Math.sin(a) * radius * 8.1 + Math.sin(a * 2 + i) * 2.15;
    }
    pen(c, m.p55, 0.68);
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const dx = dataX[i] - dataX[j];
        const dy = (dataY[i] - dataY[j]) * 1.75;
        const d = dx * dx + dy * dy;
        if (d > 12 && d < 66 + tier * 7) line(c, dataX[i], dataY[i], dataX[j], dataY[j]);
      }
    }
    c.stroke();
    for (let i = 0; i < count; i++) {
      const tracked = i % 5 === Math.floor(t * 5) % 5;
      c.fillStyle = tracked ? m.secondary : m.primary;
      dot(c, dataX[i], dataY[i], tracked ? 1.85 : 1);
    }
  }

  function recursion(c, t, tier, m, lowDetail) {
    const count = lowDetail ? 4 : tier + 4;
    const p = cycle(t * 0.54);
    const alpha = c.globalAlpha;
    for (let i = 0; i <= count; i++) {
      const depth = i + p;
      const scale = 0.737 ** depth;
      const orbit = 1 - scale;
      const x = 8.5 * orbit;
      const y = -3.8 * orbit;
      const rx = 21 * scale;
      const ry = 10.3 * scale;
      c.globalAlpha = alpha * Math.min(1, depth * 2.4, (count + 1 - depth) * 1.4);
      pen(c, i < 3 ? m.secondary : m.primary, 0.8);
      c.rect(x - rx, y - ry, rx * 2, ry * 2);
      c.moveTo(x - rx, y - ry + 2.3 * scale);
      c.lineTo(x - rx + 3.1 * scale, y - ry);
      c.stroke();
    }
    c.globalAlpha = alpha;
    c.fillStyle = COPPER;
    dot(c, 8.5, -3.8, 1);
  }

  function observatory(c, t, tier, m, lowDetail) {
    const scan = t * 0.77;
    const angle = Math.sin(scan) * 1.2;
    const y = -5 - 3.5 * Math.cos(scan);
    const x = 20 * Math.sin(scan);
    pen(c, m.p45, 0.75);
    c.moveTo(0, -7.2);
    c.lineTo(x - 3.5 * Math.cos(angle), y - 3.5 * Math.sin(angle));
    c.quadraticCurveTo(x, y - 0.5, x + 3.5 * Math.cos(angle), y + 3.5 * Math.sin(angle));
    c.closePath();
    c.fillStyle = m.p14;
    c.fill();
    c.stroke();
    pen(c, m.secondary, 0.96);
    c.moveTo(-8, 10.45);
    c.lineTo(-4, 7.8);
    c.lineTo(-1.9, -5.95);
    c.lineTo(0, -11.6);
    c.lineTo(1.9, -5.95);
    c.lineTo(4, 7.8);
    c.lineTo(8, 10.45);
    c.closePath();
    c.fillStyle = PANEL;
    c.fill();
    c.stroke();
    pen(c, m.primary, 0.75);
    ellipse(c, 0, -6.1, 6.3, 1.8);
    const count = lowDetail ? 2 : tier + 2;
    for (let i = 0; i < count; i++) {
      const h = -3 + i * 10 / (count - 1);
      const w = 1.5 + i * 1.55 / (count - 1);
      line(c, -w, h, w, h);
    }
    c.stroke();
    c.fillStyle = COPPER;
    dot(c, x, y, 1.45);
  }

  // X · 创世神殿
  function lightLaw(c, t, tier, m, lowDetail) {
    const rays = lowDetail ? 2 : 2 + Math.ceil(tier / 2);
    const aperture = 0.46 + 0.11 * Math.sin(t * 1.6);
    pen(c, m.p45, 0.7);
    line(c, -9, -10.6, -9, 10.6);
    line(c, 9, -10.6, 9, 10.6);
    c.stroke();
    for (let i = 0; i < rays; i++) {
      const incident = aperture * (i + 1) / rays;
      const refracted = Math.asin(Math.sin(incident) / 1.48);
      const hitY = 9 * Math.tan(incident);
      const outY = hitY + 13 * Math.tan(refracted);
      pen(c, i === rays - 1 ? m.secondary : m.primary, 0.72);
      for (let sx = -1; sx <= 1; sx += 2) {
        for (let sy = -1; sy <= 1; sy += 2) {
          c.moveTo(0, 0);
          c.lineTo(sx * 9, sy * hitY);
          c.lineTo(sx * 22, sy * outY);
          if (i === rays - 1) arrowHead(c, sx * 22, sy * outY, Math.atan2(sy * refracted, sx), 2.3);
        }
      }
      c.stroke();
    }
    pen(c, COPPER, 0.8);
    for (let i = 0; i < 16; i++) {
      const a = i * TAU / 16;
      const r = i % 2 === 0 ? 4.5 + Math.sin(t * 3.4) * 0.55 : 1.6;
      if (i === 0) c.moveTo(Math.cos(a) * r, 0);
      else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fillStyle = m.secondary;
    c.fill();
    c.stroke();
  }

  function branch(c, x, y, dx, dy, level, maxLevel, growth, sway) {
    const active = smooth(Math.max(0, Math.min(1, growth - level)));
    if (active <= 0) return;
    const tipX = x + dx * active;
    const tipY = y + dy * active;
    line(c, x, y, tipX, tipY);
    if (level === maxLevel) return;
    branch(c, tipX, tipY, dx * 0.62 + dy * (0.49 + sway), dy * 0.56,
      level + 1, maxLevel, growth, sway);
    branch(c, tipX, tipY, dx * 0.62 - dy * (0.49 - sway), dy * 0.56,
      level + 1, maxLevel, growth, sway);
  }

  function lifeBlueprint(c, t, tier, m, lowDetail) {
    const p = cycle(t * 0.31);
    const unfold = Math.sin(Math.PI * p) ** 0.76;
    const depth = lowDetail ? 2 : 2 + Math.floor(tier / 2);
    pen(c, m.primary, 0.9);
    branch(c, 0, 10.6, 0, -9.3, 0, depth, 1 + unfold * depth, Math.sin(t * 1.6) * 0.12);
    c.stroke();
    pen(c, m.p45, 0.65);
    line(c, -10, 10.6, 10, 10.6);
    c.stroke();
    const leaves = lowDetail ? 6 : tier * 3 + 5;
    for (let i = 0; i < leaves; i++) {
      const emerge = smooth(Math.max(0, Math.min(1, unfold * 1.55 - i / leaves)));
      if (emerge < 0.08) continue;
      const a = i * GOLDEN_ANGLE + t * 0.47;
      const r = Math.sqrt((i + 0.5) / leaves);
      const x = Math.cos(a) * 15.5 * r * emerge;
      const y = -4.8 + Math.sin(a) * 6.5 * r * emerge;
      c.fillStyle = i % 4 === 0 ? MOSS : m.secondary;
      c.beginPath();
      diamond(c, x, y, emerge * 1.25, emerge * 0.68);
      c.fill();
    }
  }

  function soulSpark(c, t, tier, m, lowDetail) {
    const beat = cycle(t * 0.82);
    const pulse = Math.sin(Math.PI * Math.min(1, beat * 2.8));
    for (let layer = 0; layer < 2; layer++) {
      const a = layer === 0 ? t * 1.9 : -t * 2.3;
      const width = layer === 0 ? 6.8 + pulse * 1.4 : 4.8 + pulse * 0.75;
      const height = layer === 0 ? 8.2 + pulse * 1.35 : 6 + pulse * 0.65;
      pen(c, layer === 0 ? m.primary : m.secondary, layer === 0 ? 1.02 : 0.82);
      for (let i = 0; i < 4; i++) {
        const theta = i * Math.PI / 2;
        const x = width * Math.cos(theta) * Math.cos(a) - height * Math.sin(theta) * Math.sin(a) * 0.69;
        const y = width * Math.cos(theta) * Math.sin(a) * 0.78 + height * Math.sin(theta) * Math.cos(a);
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      if (layer === 0) {
        c.fillStyle = m.p14;
        c.fill();
      }
      c.stroke();
    }
    c.fillStyle = COPPER;
    dot(c, 0, 0, 1.8 + pulse * 0.55);
    const count = lowDetail ? 3 : tier + 5;
    for (let i = 0; i < count; i++) {
      const u = (beat - i * 0.044) / 0.63;
      if (u <= 0 || u >= 1) continue;
      const a = i * GOLDEN_ANGLE + Math.floor(t * 0.82) * 0.8;
      const outward = 1 - (1 - u) ** 2;
      const x = Math.cos(a + u * 0.39) * (4 + 15 * outward);
      const y = Math.sin(a) * (2.8 + 6.7 * outward) - Math.sin(Math.PI * u) * 1.4;
      c.fillStyle = i % 2 === 0 ? HEAT : m.secondary;
      dot(c, x, y, 1.75 - u);
    }
  }

  const CONSTELLATION = [
    [-22, 5], [-16, 0], [-10, 3.4], [-4, -4.2], [3, -1.4], [10, -5], [17, 0.8]
  ];

  function starBrush(c, t, tier, m, lowDetail) {
    const segments = CONSTELLATION.length - 1;
    const progress = cycle(t * 0.32) * segments;
    const index = Math.floor(progress);
    const u = progress - index;
    const a = CONSTELLATION[index];
    const b = CONSTELLATION[index + 1];
    const x = a[0] + (b[0] - a[0]) * u;
    const y = a[1] + (b[1] - a[1]) * u;
    pen(c, m.p40, 0.65);
    for (let i = 0; i < CONSTELLATION.length; i++) {
      const point = CONSTELLATION[i];
      if (i === 0) c.moveTo(point[0], point[1]);
      else c.lineTo(point[0], point[1]);
    }
    c.stroke();
    pen(c, m.secondary, 0.93);
    c.moveTo(CONSTELLATION[0][0], CONSTELLATION[0][1]);
    for (let i = 1; i <= index; i++) c.lineTo(CONSTELLATION[i][0], CONSTELLATION[i][1]);
    c.lineTo(x, y);
    c.stroke();
    const sparks = lowDetail ? 3 : tier * 2 + 4;
    for (let i = 0; i < sparks; i++) {
      const trail = progress - (i + 1) * 0.075;
      if (trail < 0) continue;
      const part = Math.floor(trail);
      const q = trail - part;
      const p1 = CONSTELLATION[part];
      const p2 = CONSTELLATION[part + 1];
      const spread = (i + 1) / sparks * 2.5;
      c.fillStyle = i % 3 === 0 ? m.s55 : m.primary;
      dot(c, p1[0] + (p2[0] - p1[0]) * q + Math.cos(i * 5.7) * spread,
        p1[1] + (p2[1] - p1[1]) * q + Math.sin(i * 8.3) * spread, 1.27 - i * 0.045);
    }
    pen(c, COPPER, 1.05);
    c.moveTo(x, y);
    c.lineTo(x + 3.4, y - 4.1);
    c.lineTo(x + 6.5, y - 6.1);
    c.lineTo(x + 5.5, y - 2.8);
    c.closePath();
    c.fillStyle = PANEL;
    c.fill();
    c.stroke();
  }

  function riverY(x, lane, t) {
    return Math.sin(x * 0.141 + 0.34 * Math.sin(t * 0.65)) * 5.45 + lane * 1.75;
  }

  function timeRiver(c, t, tier, m, lowDetail) {
    const lanes = lowDetail ? 3 : 3 + Math.floor(tier * 0.8);
    for (let i = 0; i < lanes; i++) {
      const lane = i - (lanes - 1) * 0.5;
      pen(c, i % 2 === 0 ? m.primary : m.p55, 0.8);
      for (let x = -23; x <= 23; x += 2) {
        const y = riverY(x, lane, t);
        if (x === -23) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
    const count = lowDetail ? 3 : tier + 5;
    for (let i = 0; i < count; i++) {
      const p = cycle(t * (0.19 + i % 3 * 0.035) + i / count);
      const x = -23 + p * 46;
      const y = riverY(x, i % lanes - (lanes - 1) * 0.5, t);
      c.fillStyle = i % 3 === 0 ? COPPER : m.secondary;
      c.beginPath();
      diamond(c, x, y, 1.45, 1.05);
      c.fill();
    }
  }

  function gear(c, x, radius, teeth, angle, m, tier, lowDetail) {
    pen(c, m.primary, 0.9);
    for (let i = 0; i < teeth * 4; i++) {
      const a = angle + i * TAU / (teeth * 4);
      const tooth = i % 4;
      const r = tooth === 1 || tooth === 2 ? radius : radius - 1.28;
      const px = x + Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) c.moveTo(px, y);
      else c.lineTo(px, y);
    }
    c.closePath();
    c.fillStyle = PANEL;
    c.fill();
    c.stroke();
    pen(c, m.s55, 0.67);
    ellipse(c, x, 0, radius * 0.31, radius * 0.31);
    const spokes = lowDetail ? 2 : tier + 2;
    for (let i = 0; i < spokes; i++) {
      const a = angle + i * TAU / spokes;
      line(c, x + radius * 0.31 * Math.cos(a), radius * 0.31 * Math.sin(a),
        x + radius * 0.68 * Math.cos(a), radius * 0.68 * Math.sin(a));
    }
    c.stroke();
  }

  function causalEngine(c, t, tier, m, lowDetail) {
    const x = 11.5;
    const r = 7.9;
    pen(c, m.p45, 0.85);
    line(c, -x, -r, x, -r);
    line(c, -x, r, x, r);
    ellipse(c, x, 0, r, r, 0, -Math.PI / 2, Math.PI / 2);
    ellipse(c, -x, 0, r, r, 0, Math.PI / 2, Math.PI * 1.5);
    c.stroke();
    gear(c, -x, 5.35, 8, -t * 1.3 + Math.PI / 8, m, tier, lowDetail);
    gear(c, 0, 6.85, 10, t * 1.04, m, tier, lowDetail);
    gear(c, x, 5.35, 8, -t * 1.3 + Math.PI / 8, m, tier, lowDetail);
    const links = lowDetail ? 8 : 10 + tier * 2;
    const halfTurn = Math.PI * r;
    const perimeter = 4 * x + 2 * halfTurn;
    for (let i = 0; i < links; i++) {
      let distance = cycle(-t * 0.1 + i / links) * perimeter;
      let px;
      let py;
      if (distance < 2 * x) {
        px = -x + distance;
        py = -r;
      } else if ((distance -= 2 * x) < halfTurn) {
        const a = distance / r - Math.PI / 2;
        px = x + Math.cos(a) * r;
        py = Math.sin(a) * r;
      } else if ((distance -= halfTurn) < 2 * x) {
        px = x - distance;
        py = r;
      } else {
        const a = (distance - 2 * x) / r + Math.PI / 2;
        px = -x + Math.cos(a) * r;
        py = Math.sin(a) * r;
      }
      c.fillStyle = i === 0 ? COPPER : m.s55;
      dot(c, px, py, i === 0 ? 1.65 : 1.12);
    }
  }

  function chronicle(c, t, tier, m, lowDetail) {
    pen(c, m.p45, 0.8);
    c.moveTo(-20, -6);
    c.quadraticCurveTo(0, -11.4, 20, -6);
    line(c, 20, -6, 20, 6);
    c.moveTo(-20, 6);
    c.quadraticCurveTo(0, 11.4, 20, 6);
    line(c, -20, -6, -20, 6);
    ellipse(c, -21, 0, 2.25, 7.2);
    ellipse(c, 21, 0, 2.25, 7.2);
    c.stroke();
    pen(c, m.primary, 0.85);
    ellipse(c, 0, 0, 15.8, 7);
    ellipse(c, 0, 0, 11.4, 4.5);
    c.stroke();
    const epoch = Math.floor(cycle(t * 0.38) * 10);
    for (let i = 0; i < 10; i++) {
      const a = i * TAU / 10 - Math.PI / 2;
      const x = 13.5 * Math.cos(a);
      const y = 5.8 * Math.sin(a);
      pen(c, i === epoch ? COPPER : i < epoch ? m.secondary : m.p45, 0.7);
      diamond(c, x, y, i === epoch ? 1.9 : 1.15, i === epoch ? 1.55 : 0.88);
      if (i === epoch) {
        c.fillStyle = m.secondary;
        c.fill();
      }
      c.stroke();
    }
    if (!lowDetail) {
      pen(c, m.p55, 0.65);
      for (let i = 0; i < tier; i++) {
        const y = -3.25 + i * 1.6;
        line(c, -18.7, y, -15.8, y);
        line(c, 15.8, y, 18.7, y);
      }
      c.stroke();
    }
  }

  function sandbox(c, t, tier, m, lowDetail) {
    pen(c, m.primary, 0.88);
    diamond(c, 0, 6.4, 22, 4.65);
    c.fillStyle = m.p14;
    c.fill();
    c.moveTo(-22, 6.4);
    c.lineTo(-22, 8);
    c.lineTo(0, 12.5);
    c.lineTo(22, 8);
    c.lineTo(22, 6.4);
    c.stroke();
    const a = t * 0.88;
    const mountains = lowDetail ? 2 : 2 + Math.ceil(tier / 2);
    for (let i = 0; i < mountains; i++) {
      const b = a + i * TAU / mountains;
      const x = Math.cos(b) * 10.5;
      const y = 0.8 + Math.sin(b) * 2.9;
      const height = 4.15 + i % 2 * 2.45;
      const half = 4.1 + i % 3 * 0.55;
      pen(c, i % 2 === 0 ? MOSS : m.secondary, 0.82);
      c.moveTo(x - half, y);
      c.lineTo(x + Math.sin(b) * 2.15, y - height);
      c.lineTo(x + half, y);
      c.lineTo(x + 1.6 * Math.cos(b), y + 1.8);
      c.closePath();
      line(c, x + Math.sin(b) * 2.15, y - height, x + 1.6 * Math.cos(b), y + 1.8);
      c.stroke();
    }
    const stars = lowDetail ? 3 : tier + 3;
    for (let i = 0; i < stars; i++) {
      const b = a + i * GOLDEN_ANGLE;
      const r = 5.5 + (i % 4) * 3.45;
      c.fillStyle = i === 0 ? COPPER : m.secondary;
      dot(c, Math.cos(b) * r, -7 + Math.sin(b) * 3.65, i === 0 ? 1.65 : 1.05);
    }
  }

  function fingertip(c, t, tier, m, lowDetail) {
    const p = cycle(t * 0.44);
    const press = p < 0.44 ? smooth(p / 0.44) : 1 - smooth(Math.min(1, (p - 0.44) / 0.36));
    const y = -1.8 + press * 6.1;
    pen(c, m.p45, 0.7);
    ellipse(c, 0, 4.3, 22, 7.45);
    c.stroke();
    const waves = lowDetail ? 2 : tier + 2;
    for (let i = 0; i < waves; i++) {
      const wave = (p - 0.44) / 0.56 - i * 0.082;
      if (wave <= 0) continue;
      pen(c, i % 2 === 0 ? m.secondary : m.p55, 0.65 + (1 - wave) * 0.4);
      ellipse(c, 0, 4.3, 1.8 + 19.8 * wave, 0.6 + 6.4 * wave);
      c.stroke();
    }
    pen(c, m.secondary, 1.02);
    c.moveTo(0.4, y - 10);
    c.lineTo(7.8, y - 8.8);
    c.lineTo(4.85, y - 4.75);
    c.lineTo(1.8, y - 1.2);
    c.lineTo(0, y);
    c.lineTo(-1.7, y - 1.8);
    c.lineTo(-0.5, y - 5.2);
    c.closePath();
    c.fillStyle = PANEL;
    c.fill();
    c.stroke();
    if (press > 0.95) {
      c.fillStyle = COPPER;
      dot(c, 0, 4.3, 1.7);
    }
  }

  function throne(c, t, tier, m, lowDetail) {
    const layers = lowDetail ? 2 : 2 + Math.ceil(tier / 2);
    for (let i = 0; i < layers; i++) {
      const k = i / (layers - 1);
      const a = (i % 2 === 0 ? t : -t) * (0.31 + k * 0.29) + k * 0.57;
      const rx = 24 - k * 10.8;
      const ry = 11.6 - k * 5.7;
      pen(c, i % 2 === 0 ? m.primary : m.s55, i === 0 ? 0.95 : 0.7);
      ellipse(c, 0, 0, rx, ry);
      polygon(c, 0, 0, rx, ry, i % 2 === 0 ? 6 : 8, a);
      if (i === 0 || !lowDetail) {
        for (let j = 0; j < 6; j++) {
          const b = a + j * TAU / 6;
          line(c, (rx - 2.4) * Math.cos(b), (ry - 1.25) * Math.sin(b),
            rx * Math.cos(b), ry * Math.sin(b));
        }
      }
      c.stroke();
    }
    c.beginPath();
    diamond(c, 0, 0, 8.7, 8.25);
    c.fillStyle = PANEL;
    c.fill();
    wireSolid(c, SOLIDS[1], t * 1.13, 0.39, 8.8, 8.3, m, lowDetail ? 0 : tier + 1);
    pen(c, COPPER, 0.8);
    line(c, -4.2, 9.6, 4.2, 9.6);
    line(c, -2.2, 10.9, 2.2, 10.9);
    c.stroke();
  }

  HB.TileVFX.registerDrawers({
    civ_l2: inFrame(civL2),
    civ_l3: inFrame(civL3),
    b067: inFrame(zeroPoint),
    b068: inFrame(entanglement),
    b069: inFrame(probability),
    b070: inFrame(timeDilation),
    b071: inFrame(causalRewind),
    b072: inFrame(parallelBranches),
    b073: inFrame(entropy),
    b074: inFrame(gravityLoom),
    b075: inFrame(lightCone),
    b076: inFrame(spacetimeAnchor),
    b077: inFrame(tesseract),
    b078: inFrame(darkMatter),
    b079: inFrame(darkEnergy),
    b080: inFrame(wormhole),
    b081: inFrame(whiteHole),
    b082: inFrame(galaxySeeder),
    b083: inFrame(microwave),
    b084: inFrame(physicalConstants),
    b085: inFrame(vacuumDecay),
    b086: inFrame(bigRip),
    b087: inFrame(multiverseBridge),
    b088: inFrame(genesis),
    b089: inFrame(manifold),
    b090: inFrame(stringHarp),
    b091: inFrame(braneCollision),
    b092: inFrame(axioms),
    b093: inFrame(logicMatrix),
    b094: inFrame(platonic),
    b095: inFrame(consciousness),
    b096: inFrame(information),
    b097: inFrame(recursion),
    b098: inFrame(observatory),
    b099: inFrame(lightLaw),
    b100: inFrame(lifeBlueprint),
    b101: inFrame(soulSpark),
    b102: inFrame(starBrush),
    b103: inFrame(timeRiver),
    b104: inFrame(causalEngine),
    b105: inFrame(chronicle),
    b106: inFrame(sandbox),
    b107: inFrame(fingertip),
    b108: inFrame(throne)
  });
})(typeof window !== 'undefined' ? window : globalThis);
