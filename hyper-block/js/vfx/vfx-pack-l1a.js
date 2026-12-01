(function (root) {
  'use strict';

  const HB = root.HB;
  const TAU = Math.PI * 2;
  const INSET = '#121417';
  const PANEL = '#252930';
  const STEEL = '#3F4552';
  const COPPER = '#D99B38';
  const WATER = '#5B8FD9';
  const MOSS = '#4EA87E';
  const HEAT = '#D97348';
  const BRICK = 'rgba(217,115,72,0.35)';

  function beginIcon(c, cx, cy) {
    c.save();
    c.translate(cx, cy);
    c.lineCap = 'round';
    c.lineJoin = 'round';
  }

  function stroke(c, color, width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }

  function fill(c, color) {
    c.fillStyle = color;
    c.fill();
  }

  function panel(c, face, edge, width = 1) {
    c.closePath();
    fill(c, face);
    stroke(c, edge, width);
  }

  function line(c, x1, y1, x2, y2, color, width = 1) {
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    stroke(c, color, width);
  }

  function ring(c, x, y, rx, ry, color, width = 1) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, TAU);
    stroke(c, color, width);
  }

  function dot(c, x, y, radius, color) {
    c.beginPath();
    c.arc(x, y, radius, 0, TAU);
    fill(c, color);
  }

  function diamond(c, x, y, rx, ry) {
    c.moveTo(x - rx, y);
    c.lineTo(x, y - ry);
    c.lineTo(x + rx, y);
    c.lineTo(x, y + ry);
    c.closePath();
  }

  function smooth(x) {
    const v = Math.max(0, Math.min(1, x));
    return v * v * (3 - 2 * v);
  }

  function wave(c, left, right, y, t, amplitude, color, steps) {
    c.beginPath();
    for (let i = 0; i <= steps; i++) {
      const x = left + (right - left) * i / steps;
      const height = y + amplitude * Math.sin(x * 0.43 - t);
      if (i === 0) c.moveTo(x, height);
      else c.lineTo(x, height);
    }
    stroke(c, color, 0.85);
  }

  function drawClick(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const beat = (t * 1.45) % 1;
    const press = smooth(beat / 0.27) * (1 - smooth((beat - 0.31) / 0.36));
    const reach = 12 - press * 5;
    const depth = 3.5 - press * 1.3;

    if (beat > 0.29) {
      const travel = (beat - 0.29) / 0.71;
      const rx = 5 + travel * 19;
      const ry = 3 + travel * 8;
      const prevAlpha = c.globalAlpha;
      c.globalAlpha = prevAlpha * (1 - travel) * 0.85;
      ring(c, 0, 0, rx, ry, COPPER);
      if (!lowDetail) {
        c.beginPath();
        const marks = 4 + 2 * tier;
        for (let i = 0; i < marks; i++) {
          const a = i * TAU / marks;
          const dx = Math.cos(a);
          const dy = Math.sin(a);
          c.moveTo(rx * dx, ry * dy);
          c.lineTo((rx + 1.3) * dx, (ry + 1.1) * dy);
        }
        stroke(c, meta.secondary, 0.8);
      }
      c.globalAlpha = prevAlpha;
    }

    c.beginPath();
    for (let side = -1; side <= 1; side += 2) {
      c.moveTo(side * (reach + 5), -3);
      c.lineTo(side * reach, -3);
      c.lineTo(side * (reach - 2), 0);
      c.lineTo(side * reach, 3);
      c.lineTo(side * (reach + 5), 3);
      c.moveTo(0, side * (reach * 0.68 + 2));
      c.lineTo(0, side * reach * 0.68);
    }
    stroke(c, meta.primary, 1.2);
    c.beginPath();
    c.moveTo(-5, 0);
    c.lineTo(0, 3.6);
    c.lineTo(5, 0);
    c.lineTo(5, depth);
    c.lineTo(0, depth + 3.6);
    c.lineTo(-5, depth);
    panel(c, PANEL, meta.p75);
    c.beginPath();
    diamond(c, 0, 0, 5, 3.6);
    fill(c, press > 0.78 ? COPPER : meta.p45);
    stroke(c, meta.secondary, 1);
    c.restore();
  }

  function drawLogging(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const phase = (t * 1.2) % 1;
    const slide = Math.sin(phase * TAU);
    c.beginPath();
    c.moveTo(-8, -2);
    c.lineTo(13, -2);
    c.quadraticCurveTo(20, 4, 13, 11);
    c.lineTo(-8, 11);
    panel(c, PANEL, meta.primary);
    for (let i = 0; i < (lowDetail ? 2 : 2 + tier); i++) {
      const y = -0.4 + i * (lowDetail ? 6 : 1.55);
      line(c, -4 + i * 0.8, y, 14 + (i % 2), y, meta.p45, 0.65);
    }
    c.beginPath();
    c.ellipse(-8, 4.5, 6.5, 6.5, 0, 0, TAU);
    fill(c, INSET);
    stroke(c, COPPER, 1.2);
    for (let i = 0; i < (lowDetail ? 2 : 2 + Math.floor(tier / 2)); i++) {
      const radius = 4.9 - i * 1.08;
      ring(c, -8.4 + i * 0.18, 4.8, radius, radius * 0.89, meta.p75, 0.7);
    }

    const bladeX = slide * 4;
    const bladeY = -5.4 + Math.cos(phase * TAU) * 1.2;
    c.beginPath();
    c.moveTo(bladeX - 13, bladeY - 4.5);
    c.lineTo(bladeX + 10, bladeY - 4.5);
    c.lineTo(bladeX + 9, bladeY);
    for (let i = 0; i < 7; i++) {
      const tooth = bladeX + 9 - i * 3;
      c.lineTo(tooth - 1.2, bladeY + 2);
      c.lineTo(tooth - 3, bladeY);
    }
    c.lineTo(bladeX - 13, bladeY);
    panel(c, STEEL, meta.secondary, 0.9);
    line(c, bladeX + 10, bladeY - 3.1, bladeX + 18, bladeY - 3.1, COPPER, 2.4);
    if (!lowDetail && phase > 0.26 && phase < 0.65) {
      const flight = (phase - 0.26) / 0.39;
      for (let i = 0; i <= tier; i++) {
        const x = -6 - flight * (7 + i * 1.7);
        const y = -2 - (5 + i * 0.8) * Math.sin(Math.PI * flight) + i * 0.75;
        line(c, x, y, x - 1.1, y + 0.65, i % 2 ? meta.secondary : COPPER, 0.85);
      }
    }
    c.restore();
  }

  function drawSplitting(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const phase = (t * 0.86) % 1;
    const fall = smooth((phase - 0.12) / 0.23);
    const split = fall * (1 - smooth((phase - 0.67) / 0.32));
    const gap = split * (4 + tier * 0.45);
    line(c, -19, 12.5, 19, 12.5, STEEL, 1.4);
    for (let side = -1; side <= 1; side += 2) {
      const edge = side * gap;
      c.beginPath();
      c.moveTo(edge, -3);
      c.lineTo(edge + side * 6.7, -5);
      c.lineTo(edge + side * (8 + split), 8);
      c.lineTo(edge + side * 4, 11);
      c.lineTo(edge, 8.5);
      c.lineTo(edge + side * 1.4, 3);
      panel(c, PANEL, meta.primary, 1.2);
      c.beginPath();
      c.moveTo(edge, -3);
      c.lineTo(edge + side * 3, -6.2);
      c.lineTo(edge + side * 6.7, -5);
      c.lineTo(edge + side * 4.1, -2.2);
      panel(c, meta.p24, COPPER, 0.8);
      if (!lowDetail) {
        for (let i = 0; i < tier; i++) {
          const grain = 2 + i * 0.8;
          line(c, edge + side * grain, 0, edge + side * (grain + split), 7, meta.p45, 0.65);
        }
      }
      if (!lowDetail && phase >= 0.31 && phase < 0.67) {
        const flight = (phase - 0.31) / 0.36;
        for (let i = 0; i < 1 + tier; i++) {
          const x = side * (6 + flight * (9 + i * 1.65));
          const y = 1 - Math.sin(flight * Math.PI) * (5 + i * 1.15) + i * 0.75;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + side * 1.8, y - 0.8);
          c.lineTo(x + side * 0.8, y + 0.9);
          c.closePath();
          fill(c, i % 2 ? meta.secondary : COPPER);
        }
      }
    }
    const wedgeY = -11.8 + 8 * split;
    c.beginPath();
    c.moveTo(-4, wedgeY);
    c.lineTo(4, wedgeY);
    c.lineTo(0, wedgeY + 6.4);
    panel(c, STEEL, meta.secondary, 1.15);
    line(c, 0, wedgeY + 0.9, 0, wedgeY + 4.5, COPPER, 0.8);
    c.restore();
  }

  function drawHousing(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    c.beginPath();
    c.moveTo(-14, -1);
    c.lineTo(0, -6);
    c.lineTo(15, -1);
    c.lineTo(15, 7);
    c.lineTo(1, 12.2);
    c.lineTo(-14, 7);
    panel(c, PANEL, meta.primary, 1.15);
    c.beginPath();
    c.moveTo(1, 12.2);
    c.lineTo(1, 2.3);
    c.lineTo(16.8, -2.6);
    stroke(c, meta.p75, 1);
    c.beginPath();
    c.moveTo(-17, -1.5);
    c.lineTo(-9, -10.5);
    c.lineTo(6, -12);
    c.lineTo(17, -2.6);
    c.lineTo(1, 2.5);
    c.lineTo(-9, -5.6);
    panel(c, INSET, meta.secondary, 1.2);
    line(c, -9, -10.5, -9, -5.6, meta.p75);
    if (!lowDetail) {
      for (let i = 0; i < tier; i++) {
        const x = i * 2.1;
        line(c, -6 + x, -8.5 - x * 0.1, 2 + x, -2.1 - x * 0.29, meta.p45, 0.75);
      }
    }
    c.fillStyle = STEEL;
    c.fillRect(8.5, -10.5, 4, 6);
    line(c, 8, -10.7, 13, -10.7, meta.primary);
    c.fillStyle = INSET;
    c.fillRect(-9.4, 1, 6.5, 6.2);
    const prevAlpha = c.globalAlpha;
    c.globalAlpha = prevAlpha * (0.69 + 0.28 * Math.sin(t * 4.1));
    c.fillStyle = COPPER;
    c.fillRect(-8.5, 2.2, 4.6, 3.9);
    line(c, -6.2, 2.2, -6.2, 6.1, INSET, 0.8);
    c.globalAlpha = prevAlpha;
    const rings = lowDetail ? 1 : 2;
    for (let i = 0; i < rings; i++) {
      const smoke = (t * 0.63 + i / rings) % 1;
      c.globalAlpha = prevAlpha * (1 - smoke) * smooth(smoke / 0.16);
      ring(c, 10.5 + smoke * 9, -10.3 - smoke * 2.1,
        1.4 + smoke * (1.2 + tier * 0.24), 0.55 + smoke * 0.47, meta.secondary, 0.75);
    }
    c.globalAlpha = prevAlpha;
    c.restore();
  }

  function drawFishing(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const phase = (t * 0.67) % 1;
    const lift = smooth((phase - 0.58) / 0.16) * (1 - smooth((phase - 0.8) / 0.2));
    const tipX = 9 - 4 * lift;
    const tipY = -8 - 3 * lift;
    const floatX = 13 - 2.5 * lift;
    const floatY = 6.5 + Math.sin(t * 7) * 1.15 - lift * 6;
    wave(c, -23, 23, 9.1, t * 4.2, 0.85, WATER, lowDetail ? 12 : 22);
    if (!lowDetail) wave(c, -19, 22, 12, t * 3.1 + 1, 0.55, meta.p45, 17);
    c.beginPath();
    c.moveTo(-20, 8.3);
    c.quadraticCurveTo(-10, -13 + 2 * lift, tipX, tipY);
    stroke(c, meta.primary, 1.65);
    line(c, -21, 9.5, -16, 2.5, COPPER, 2.25);
    c.beginPath();
    c.moveTo(tipX, tipY);
    c.quadraticCurveTo(14 + (1 - lift) * 2, -3.5, floatX, floatY);
    stroke(c, meta.s55, 0.85);
    c.beginPath();
    c.ellipse(floatX, floatY, 1.45, 2.05, 0, 0, TAU);
    fill(c, COPPER);
    stroke(c, meta.secondary, 0.7);
    ring(c, 13, 8.15, 2.1 + (1 - lift) * 1.4, 0.8, WATER, 0.8);
    if (lift > 0.03) {
      const prevAlpha = c.globalAlpha;
      c.globalAlpha = prevAlpha * lift;
      c.beginPath();
      c.moveTo(18, 3.5);
      c.quadraticCurveTo(19.6, -4, 12.5, -9.5);
      stroke(c, meta.secondary, 1.05);
      if (!lowDetail) {
        for (let i = 0; i < tier; i++) {
          dot(c, 17 + i * 1.4, 7 - i * 1.35 - lift * 2.1, 0.5, meta.secondary);
        }
      }
      c.globalAlpha = prevAlpha;
    }
    c.restore();
  }

  function drawCooking(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    c.beginPath();
    c.moveTo(-16, 12);
    c.lineTo(0, -11.7);
    c.lineTo(16, 12);
    c.moveTo(0, -11.7);
    c.lineTo(2.5, -3);
    stroke(c, meta.primary, 1.4);
    line(c, 0, -9, 0, -4.8, COPPER, 1);
    const flame = 2.8 + 1.2 * Math.sin(t * 13);
    c.beginPath();
    c.moveTo(-6.5, 11.8);
    c.quadraticCurveTo(-6.7, 8.5, -2.5, 7.1);
    c.lineTo(-1.2, 9.4);
    c.lineTo(2.2, 9.2 - flame);
    c.quadraticCurveTo(7.4, 10, 5.5, 11.8);
    panel(c, HEAT, COPPER, 0.8);
    c.beginPath();
    c.moveTo(-9.5, -1.7);
    c.bezierCurveTo(-8.5, 7, 8.5, 7, 9.5, -1.7);
    panel(c, INSET, meta.primary, 1.4);
    c.beginPath();
    c.ellipse(0, -1.7, 9.5, 2.1, 0, 0, TAU);
    fill(c, STEEL);
    stroke(c, meta.secondary, 1.1);
    line(c, -11.8, -1.8, -9.7, -1.8, STEEL, 1.9);
    line(c, 9.7, -1.8, 11.8, -1.8, STEEL, 1.9);

    const prevAlpha = c.globalAlpha;
    const count = lowDetail ? 1 : 2 + tier;
    for (let i = 0; i < count; i++) {
      const rise = (t * 0.62 + i / count) % 1;
      c.globalAlpha = prevAlpha * (1 - rise) * smooth(rise / 0.16);
      ring(c, (i % 3 - 1) * 3.2 + Math.sin(rise * 4 + i) * 1.8, -3.1 - rise * 8.1,
        0.85 + rise * 0.85, 0.6 + rise * 0.7, meta.secondary, 0.8);
    }
    c.globalAlpha = prevAlpha;
    c.restore();
  }

  function drawMining(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const phase = (t * 0.92) % 1;
    const swing = smooth((phase - 0.14) / 0.24) * (1 - smooth((phase - 0.42) / 0.42));
    const flash = 0.58 + 0.24 * Math.sin(t * 6.8) + 0.18 * swing;
    c.beginPath();
    c.moveTo(-21, 8);
    c.lineTo(-14, -1.8);
    c.lineTo(-3, -3);
    c.lineTo(4, 2.7);
    c.lineTo(8, 9);
    c.lineTo(-2, 12.1);
    c.lineTo(-17, 11.1);
    panel(c, PANEL, meta.primary, 1.2);
    c.beginPath();
    c.moveTo(-21, 8);
    c.lineTo(-10, 6.8);
    c.lineTo(-3, -3);
    c.moveTo(-10, 6.8);
    c.lineTo(-2, 12.1);
    c.lineTo(4, 2.7);
    stroke(c, meta.p75, 0.9);

    const prevAlpha = c.globalAlpha;
    c.globalAlpha = prevAlpha * flash;
    const crystals = lowDetail ? 2 : 2 + tier;
    for (let i = 0; i < crystals; i++) {
      const x = -13 + i * 2.45;
      const y = 7 + Math.sin(i * 1.85) * 1.1;
      const height = 2.8 + (i * 3 % 5) * 0.64;
      c.beginPath();
      c.moveTo(x - 1.55, y);
      c.lineTo(x - 0.8, y - height + 1);
      c.lineTo(x + 0.25, y - height);
      c.lineTo(x + 1.45, y - height + 1.4);
      c.lineTo(x + 1.6, y);
      panel(c, meta.p45, meta.secondary, 0.8);
    }
    c.globalAlpha = prevAlpha;

    const headX = 9 - swing * 10.5;
    const headY = -7.3 + swing * 5.6;
    const angle = -0.2 + swing * 0.91;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    line(c, headX + 2 * dy, headY - 2 * dx,
      headX - 12 * dy, headY + 12 * dx, COPPER, 1.9);
    c.beginPath();
    c.moveTo(headX - 8 * dx + 2 * dy, headY - 8 * dy - 2 * dx);
    c.quadraticCurveTo(headX + 4 * dy, headY - 4 * dx,
      headX + 9 * dx - 1.5 * dy, headY + 9 * dy + 1.5 * dx);
    c.quadraticCurveTo(headX + dx - 1.5 * dy, headY + dy + 1.5 * dx,
      headX - 8 * dx + 2 * dy, headY - 8 * dy - 2 * dx);
    panel(c, STEEL, meta.secondary, 1);
    c.restore();
  }

  function drawSmelting(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const tip = 0.5 + 0.5 * Math.sin(t * 2.6);
    const lipY = 0.6 + 1.9 * tip;
    c.beginPath();
    c.moveTo(-20, 12.2);
    c.lineTo(-20, 6.2);
    c.lineTo(-15, 2.5);
    c.lineTo(-3, 2.5);
    c.lineTo(2, 6.2);
    c.lineTo(2, 12.2);
    panel(c, PANEL, meta.primary, 1.1);
    c.beginPath();
    c.moveTo(-16.5, 11);
    c.lineTo(-16.5, 7.1);
    c.quadraticCurveTo(-9, 1.4, -1.5, 7.1);
    c.lineTo(-1.5, 11);
    panel(c, INSET, HEAT, 0.95);
    const prevAlpha = c.globalAlpha;
    for (let i = 0; i < (lowDetail ? 2 : 2 + tier); i++) {
      const x = -15 + i * (lowDetail ? 7 : 2.05);
      const draft = 0.5 + 0.5 * Math.sin(t * 10 - i * 0.95);
      c.globalAlpha = prevAlpha * (0.5 + draft * 0.5);
      line(c, x, 10.2, x + 0.9, 9 - draft * 2.8, draft > 0.52 ? COPPER : HEAT, 1.2);
    }
    c.globalAlpha = prevAlpha;

    c.beginPath();
    c.moveTo(-19, -8.2 - tip);
    c.lineTo(0, -3.7 + tip);
    c.lineTo(6.1, lipY - 0.9);
    c.lineTo(1.4, lipY);
    c.lineTo(-10, -0.4 + tip);
    c.lineTo(-16, -3.1);
    panel(c, STEEL, meta.secondary, 1.15);
    line(c, -22, -10.2, -16.5, -6.4, meta.primary, 1.65);
    c.beginPath();
    c.moveTo(-15, -7.1);
    c.quadraticCurveTo(-3, -5.6, 4.6, lipY - 0.65);
    c.quadraticCurveTo(13.2, lipY + 0.2, 11 + tip, 8.9);
    stroke(c, HEAT, 2.1);
    c.beginPath();
    c.moveTo(-8, -5.8);
    c.quadraticCurveTo(0, -3.5, 4.6, lipY - 0.65);
    c.quadraticCurveTo(13, lipY, 11 + tip, 8.8);
    stroke(c, COPPER, 0.9);
    c.beginPath();
    c.moveTo(7, 9);
    c.lineTo(22, 9);
    c.lineTo(19, 12.2);
    c.lineTo(8, 12.2);
    panel(c, PANEL, meta.primary, 1);
    ring(c, 13, 9, 1.5 + tip * 2.5, 0.8, COPPER, 0.8);
    if (!lowDetail) {
      for (let i = 0; i <= tier; i++) {
        const rise = (t * (0.9 + i * 0.08) + i * 0.31) % 1;
        const x = 12 + Math.sin(i * 2.4 + rise * 3) * (2.7 + rise * 5);
        const y = 8 - rise * (15 + i * 0.8);
        c.globalAlpha = prevAlpha * (1 - rise);
        line(c, x, y, x + 0.65, y - 0.9, i % 2 ? HEAT : COPPER, 0.85);
      }
      c.globalAlpha = prevAlpha;
    }
    c.restore();
  }

  function drawPottery(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const shape = Math.sin(t * 2.55);
    const belly = 6.1 + shape * 1.25;
    const neck = 3.25 - shape * 0.45;
    const rimY = -9.6 + shape * 0.9;
    c.beginPath();
    c.moveTo(11, 10.4);
    c.lineTo(11, -0.2);
    c.quadraticCurveTo(17.5, -9.8, 24, -0.2);
    c.lineTo(24, 10.4);
    panel(c, PANEL, meta.primary, 1.1);
    c.beginPath();
    c.moveTo(14, 8.7);
    c.lineTo(14, 2);
    c.quadraticCurveTo(17.5, -4.1, 21, 2);
    c.lineTo(21, 8.7);
    panel(c, INSET, HEAT, 0.9);
    const trails = lowDetail ? 1 : 2 + Math.floor(tier / 2);
    c.beginPath();
    for (let i = 0; i < trails; i++) {
      const x = 17.5 + (i - (trails - 1) / 2) * 2.15;
      const sway = Math.sin(t * 6 + i * 1.4) * 1.35;
      c.moveTo(x, 6.4);
      c.bezierCurveTo(x + sway, 2, x - sway, -0.8, x + sway, -5.5 - i);
    }
    stroke(c, COPPER, 0.85);

    c.beginPath();
    c.ellipse(-6, 9.2, 12, 3.2, 0, 0, TAU);
    fill(c, PANEL);
    stroke(c, meta.primary, 1.15);
    const slats = lowDetail ? 3 : 4 + tier;
    c.beginPath();
    for (let i = 0; i < slats; i++) {
      const a = t * 4.5 + i * TAU / slats;
      c.moveTo(-6 + Math.cos(a) * 8.2, 9.2 + Math.sin(a) * 1.85);
      c.lineTo(-6 + Math.cos(a) * 10.7, 9.2 + Math.sin(a) * 2.8);
    }
    stroke(c, meta.secondary, 0.85);
    c.beginPath();
    c.moveTo(-6 - neck, rimY);
    c.bezierCurveTo(-6 - neck + 0.5, -3.3, -6 - belly - 2.6, -2.2, -6 - belly, 5.2);
    c.quadraticCurveTo(-6 - belly + 0.6, 8.7, -6, 8.3);
    c.quadraticCurveTo(-6 + belly - 0.6, 8.7, -6 + belly, 5.2);
    c.bezierCurveTo(-6 + belly + 2.6, -2.2, -6 + neck - 0.5, -3.3, -6 + neck, rimY);
    panel(c, BRICK, HEAT, 1.35);
    c.beginPath();
    c.ellipse(-6, rimY, neck + 0.75, 1.45, 0, 0, TAU);
    fill(c, INSET);
    stroke(c, COPPER, 0.95);
    for (let i = 0; i < (lowDetail ? 1 : tier); i++) {
      const y = 6.3 - i * 1.65;
      c.beginPath();
      c.moveTo(-6 - belly + 1.55, y);
      c.quadraticCurveTo(-6, y + 1.4, -6 + belly - 1.55, y);
      stroke(c, i === 0 ? COPPER : meta.s30, 0.75);
    }
    c.restore();
  }

  function drawWorkshop(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const phase = (t * 0.95) % 1;
    const work = 0.5 + 0.5 * Math.cos(phase * TAU);
    c.beginPath();
    c.moveTo(-24, 10.5);
    c.lineTo(-15, 6.6);
    c.lineTo(0, 7.9);
    c.lineTo(15, 6.6);
    c.lineTo(24, 10.5);
    stroke(c, STEEL, 1.1);
    c.beginPath();
    c.moveTo(-11, 6.5);
    c.lineTo(0, -6.7);
    c.lineTo(11, 6.5);
    c.lineTo(4, 6.5);
    c.lineTo(0, 1.1);
    c.lineTo(-4, 6.5);
    panel(c, PANEL, meta.primary, 1.3);
    line(c, -6.4, 3.1, 6.4, 3.1, meta.p75, 0.85);
    line(c, 0, -4.3, 0, 0.9, COPPER, 0.9);

    // The left bench hammers while the right bench turns a workpiece.
    line(c, -23, 7.3, -13, 7.3, meta.primary, 1.3);
    line(c, -21, 7.3, -21, 10.2, meta.p75);
    line(c, -15, 7.3, -15, 9.7, meta.p75);
    line(c, -20, 3.5 - work * 3, -16, 5.6 - work * 3, COPPER, 1.4);
    line(c, -16.6, 4.7 - work * 3, -17.8, 6.3 - work * 3, meta.secondary, 1.5);

    line(c, 13, 7.3, 23, 7.3, meta.primary, 1.3);
    line(c, 15, 7.3, 15, 9.7, meta.p75);
    line(c, 21, 7.3, 21, 10.2, meta.p75);
    ring(c, 18, 4.25, 2.65, 2.65, meta.secondary, 0.95);
    line(c, 18, 4.25, 18 + Math.cos(phase * TAU) * 2.1,
      4.25 + Math.sin(phase * TAU) * 2.1, COPPER, 0.9);
    if (tier >= 3) {
      ring(c, 0, 10.25, 5.5, 1.8, meta.p75, 0.9);
      line(c, -3.2 + work * 4.7, 10.2, -1.8 + work * 4.7, 10.2, COPPER, 1.2);
    }

    const sight = 2.25 + work * 0.55;
    c.beginPath();
    diamond(c, 0, -10, sight, 1.75);
    stroke(c, COPPER, 0.9);
    line(c, -5.5, -10, -3.6, -10, meta.secondary, 0.85);
    line(c, 3.6, -10, 5.5, -10, meta.secondary, 0.85);
    line(c, 0, -13.1, 0, -12.4, meta.secondary, 0.85);
    if (!lowDetail) {
      for (let i = 0; i < tier; i++) {
        const x = -8.5 + i * 4.25;
        dot(c, x, 12.1, 0.47, i === Math.floor(phase * tier) ? COPPER : meta.p45);
      }
    }
    c.restore();
  }
  function drawFarming(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    c.beginPath();
    c.moveTo(-23, 2);
    c.lineTo(-1, -7);
    c.lineTo(23, 2);
    c.lineTo(1, 11);
    panel(c, PANEL, meta.primary, 1.2);

    const furrows = lowDetail ? 4 : 5 + tier;
    c.beginPath();
    for (let i = 1; i < furrows; i++) {
      const row = i / furrows;
      c.moveTo(-23 + 22 * row, 2 - 9 * row);
      c.lineTo(1 + 22 * row, 11 - 9 * row);
    }
    for (let i = 1; i < (lowDetail ? 3 : 5); i++) {
      const col = i / (lowDetail ? 3 : 5);
      c.moveTo(-23 + 24 * col, 2 + 9 * col);
      c.lineTo(-1 + 24 * col, -7 + 9 * col);
    }
    stroke(c, meta.p45, 0.65);

    const stalks = lowDetail ? 5 : 5 + tier;
    for (let i = 0; i < stalks; i++) {
      const x = -17 + i * 34 / (stalks - 1);
      const y = 1.1 + Math.sin(i * 1.91) * 1.55 - x * 0.055;
      const wind = Math.sin(t * 4.4 - x * 0.31);
      const topX = x + wind * 1.8;
      const topY = y - 6.1 - wind * 1.55;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + wind * 0.42, y - 3.2, topX, topY);
      stroke(c, MOSS, 0.9);
      c.beginPath();
      c.moveTo(topX - 1.55, topY - 1.05);
      c.lineTo(topX, topY + 0.9);
      c.lineTo(topX + 1.65, topY - 1.35);
      if (!lowDetail) {
        c.moveTo(topX - 1.3, topY + 0.8);
        c.lineTo(topX - 0.15, topY + 2.3);
        c.lineTo(topX + 1.45, topY + 0.55);
      }
      stroke(c, COPPER, 0.85);
    }
    const plow = (t * 0.52) % 1;
    const x = -14 + 28 * plow;
    const y = 6.9 + 1.6 * Math.sin(plow * Math.PI);
    const prevAlpha = c.globalAlpha;
    c.globalAlpha = prevAlpha * smooth(plow * 10) * smooth((1 - plow) * 10);
    line(c, x - 4.2, y + 1.7, x, y, COPPER, 0.9);
    c.beginPath();
    c.moveTo(x - 1.5, y - 1.6);
    c.lineTo(x + 2.5, y);
    c.lineTo(x - 1.5, y + 1.35);
    c.closePath();
    fill(c, meta.secondary);
    c.globalAlpha = prevAlpha;
    c.restore();
  }

  function drawWatermill(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const turn = t * 2.35;
    line(c, -12, -1, 7, -1, STEEL, 2.2);
    line(c, -1, -1, 7, -1, COPPER, 0.85);
    line(c, 6, -1, 6, 5.5, meta.p75, 1.1);
    c.beginPath();
    c.ellipse(-12, -1, 8.95, 8.95, 0, 0, TAU);
    fill(c, INSET);
    stroke(c, COPPER, 1.3);
    const paddles = lowDetail ? 6 : 6 + tier;
    c.beginPath();
    for (let i = 0; i < paddles; i++) {
      const a = turn + i * TAU / paddles;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const x = -12 + 9.3 * dx;
      const y = -1 + 9.3 * dy;
      c.moveTo(-12 + 2 * dx, -1 + 2 * dy);
      c.lineTo(x, y);
      c.moveTo(x + 2.05 * dy, y - 2.05 * dx);
      c.lineTo(x - 2.05 * dy, y + 2.05 * dx);
    }
    stroke(c, meta.secondary, 1.15);
    dot(c, -12, -1, 2.2, COPPER);
    dot(c, -12, -1, 0.85, INSET);

    c.beginPath();
    c.moveTo(3, 4.4);
    c.lineTo(3, 7.3);
    c.quadraticCurveTo(12, 12.5, 21, 7.3);
    c.lineTo(21, 4.4);
    panel(c, PANEL, meta.primary, 1.05);
    c.beginPath();
    c.ellipse(12, 4.4, 9, 3.35, 0, 0, TAU);
    fill(c, STEEL);
    stroke(c, meta.secondary, 1);
    const channels = lowDetail ? 3 : 3 + tier;
    c.beginPath();
    for (let i = 0; i < channels; i++) {
      const a = -turn * 1.38 + i * TAU / channels;
      c.moveTo(12 + 2.5 * Math.cos(a), 4.4 + 0.9 * Math.sin(a));
      c.lineTo(12 + 7.4 * Math.cos(a + 0.22), 4.4 + 2.6 * Math.sin(a + 0.22));
    }
    stroke(c, meta.s55, 0.8);
    dot(c, 12, 4.4, 1.25, COPPER);
    line(c, 6, -1, 12, 4.4, meta.p75, 0.85);
    wave(c, -24, 23, 10.4, t * 5, 0.8, WATER, lowDetail ? 11 : 20);
    if (!lowDetail) wave(c, -21, 24, 12.4, t * 4.7 + 1.75, 0.6, meta.s55, 17);
    c.restore();
  }

  function drawPlaza(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const angle = t * 0.78;
    c.beginPath();
    c.moveTo(-22, -5.4);
    c.lineTo(0, -12.3);
    c.lineTo(22, -5.4);
    c.lineTo(19, -3.8);
    c.lineTo(-19, -3.8);
    panel(c, PANEL, meta.secondary, 1.15);
    line(c, -21, 7.5, 21, 7.5, meta.primary, 1.25);
    line(c, -23, 10.4, 23, 10.4, STEEL, 1.1);
    for (let side = -1; side <= 1; side += 2) {
      const columns = lowDetail ? 2 : 2 + Math.floor(tier / 2);
      for (let i = 0; i < columns; i++) {
        const x = side * (18 - i * 4);
        line(c, x, -3.15, x, 6.55, meta.primary, 1.55);
        line(c, x - 1.35, -3.25, x + 1.35, -3.25, meta.s55, 0.85);
        line(c, x - 1.35, 6.55, x + 1.35, 6.55, meta.s55, 0.85);
      }
    }
    const expansion = (t * 0.43) % 1;
    const prevAlpha = c.globalAlpha;
    c.globalAlpha = prevAlpha * (1 - expansion) * smooth(expansion * 8);
    ring(c, 0, 8.4, 9.4 + 12.9 * expansion, 1.8 + 2.55 * expansion, meta.secondary, 0.9);
    c.globalAlpha = prevAlpha;
    c.beginPath();
    c.ellipse(0, 7.2, 8.3, 2.8, 0, 0, TAU);
    fill(c, INSET);
    stroke(c, meta.p75, 0.85);
    c.beginPath();
    c.moveTo(-2.25, 7.2);
    c.lineTo(-1.65, -1.9);
    c.lineTo(0, -4.1);
    c.lineTo(1.65, -1.9);
    c.lineTo(2.25, 7.2);
    panel(c, STEEL, meta.secondary, 0.95);
    line(c, 0, -2.15, 0, 6.7, meta.p75, 0.7);
    line(c, 0, 7.2, 7.9 * Math.cos(angle), 7.2 + 2.45 * Math.sin(angle), COPPER, 1.25);
    if (!lowDetail) {
      c.beginPath();
      const marks = 4 + 2 * tier;
      for (let i = 0; i < marks; i++) {
        const a = i * TAU / marks;
        c.moveTo(8.7 * Math.cos(a), 7.2 + 3.15 * Math.sin(a));
        c.lineTo(9.9 * Math.cos(a), 7.2 + 3.65 * Math.sin(a));
      }
      stroke(c, meta.s55, 0.75);
    }
    c.restore();
  }

  function drawBrewing(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const phase = (t * 0.72) % 1;
    line(c, -18, 11.9, 12, 11.9, STEEL, 1.25);
    line(c, -13.5, 7.3, -15.5, 11.9, meta.primary, 1.4);
    line(c, 4.5, 7.3, 6.5, 11.9, meta.primary, 1.4);
    c.beginPath();
    c.moveTo(-15, -7.4);
    c.quadraticCurveTo(-4, -11.2, 8, -7.4);
    c.lineTo(8, 8.1);
    c.quadraticCurveTo(-4, 11.9, -15, 8.1);
    c.bezierCurveTo(-22, 5.4, -22, -4.7, -15, -7.4);
    panel(c, PANEL, COPPER, 1.15);
    for (let i = 0; i < (lowDetail ? 2 : 2 + tier); i++) {
      const y = lowDetail ? -3 + 7 * i : -5.5 + i * 1.9;
      c.beginPath();
      c.moveTo(-18.4, y);
      c.quadraticCurveTo(-6, y + y * 0.27, 7, y);
      stroke(c, meta.p45, 0.65);
    }
    for (let i = 0; i < 2; i++) {
      const x = -12 + i * 14;
      c.beginPath();
      c.moveTo(x, -8.5);
      c.quadraticCurveTo(x - 5, 0.25, x, 9.2);
      stroke(c, meta.primary, 1.25);
    }
    c.beginPath();
    c.ellipse(8, 0.35, 6.15, 7.9, 0, 0, TAU);
    fill(c, INSET);
    stroke(c, meta.secondary, 1);
    c.beginPath();
    c.moveTo(3.3, 2.2);
    c.quadraticCurveTo(8, 0.7 + Math.sin(t * 4.7) * 1.2, 12.7, 2.2);
    c.quadraticCurveTo(12.3, 6.6, 8, 7);
    c.quadraticCurveTo(3.7, 6.6, 3.3, 2.2);
    c.closePath();
    fill(c, BRICK);

    const bubbles = lowDetail ? 1 : 2 + tier;
    const prevAlpha = c.globalAlpha;
    for (let i = 0; i < bubbles; i++) {
      const rise = (t * 0.69 + i / bubbles) % 1;
      const x = 8 + Math.sin(i * 2.3 + rise * 2) * 3;
      c.globalAlpha = prevAlpha * (1 - rise) * smooth(rise * 8);
      ring(c, x, 5 - rise * 9.25, 0.58 + rise * 0.9, 0.6 + rise * 0.75, COPPER, 0.7);
    }
    c.globalAlpha = prevAlpha;
    c.beginPath();
    c.moveTo(11.5, 1.7);
    c.lineTo(17.3, 1.7);
    c.lineTo(17.3, 3.8);
    stroke(c, COPPER, 1.55);
    const drip = (t * 1.65) % 1;
    if (drip < 0.83) {
      const y = 4 + drip * drip * 10;
      c.beginPath();
      diamond(c, 17.3, y, 0.65 + drip * 0.5, 1 + drip * 0.75);
      fill(c, HEAT);
    }
    const flash = smooth((phase - 0.6) * 17) * smooth((0.91 - phase) * 8);
    if (flash > 0) {
      c.globalAlpha = prevAlpha * flash;
      const tip = 2.7 + flash * 1.75;
      c.beginPath();
      c.moveTo(21, -7 - tip);
      c.lineTo(21.9, -7.9);
      c.lineTo(21 + tip, -7);
      c.lineTo(21.9, -6.1);
      c.lineTo(21, -7 + tip);
      c.lineTo(20.1, -6.1);
      c.lineTo(21 - tip, -7);
      c.lineTo(20.1, -7.9);
      c.closePath();
      fill(c, COPPER);
      c.globalAlpha = prevAlpha;
    }
    c.restore();
  }

  function drawLoom(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const beat = t * 10.8;
    const shuttle = Math.sin(beat);
    const shed = Math.cos(beat);
    c.beginPath();
    c.moveTo(-21, 11.8);
    c.lineTo(-19.7, -8.5);
    c.lineTo(-15.7, -11.5);
    c.lineTo(15.7, -11.5);
    c.lineTo(19.7, -8.5);
    c.lineTo(21, 11.8);
    stroke(c, meta.primary, 1.55);
    line(c, -19, -7.5, 19, -7.5, STEEL, 1.6);
    line(c, -20, 8.4, 20, 8.4, meta.primary, 1.4);
    line(c, -22.4, 11.8, 22.4, 11.8, STEEL, 1.3);

    const threads = lowDetail ? 7 : 7 + tier * 2;
    const rows = lowDetail ? 3 : 5;
    c.beginPath();
    for (let i = 0; i < threads; i++) {
      const x = -16 + i * 32 / (threads - 1);
      const lift = (i % 2 ? -1 : 1) * shed;
      c.moveTo(x, -7.1);
      c.lineTo(x + lift, -2.2);
      c.lineTo(x, 8.1);
    }
    stroke(c, meta.p45, 0.8);
    for (let row = 0; row < rows; row++) {
      const y = -4.5 + row * 11.2 / (rows - 1);
      c.beginPath();
      for (let i = 0; i <= threads; i++) {
        const x = -17.5 + i * 35 / threads;
        const height = y + ((i + row) % 2 ? 0.66 : -0.66) * shed;
        if (i === 0) c.moveTo(x, height);
        else c.lineTo(x, height);
      }
      stroke(c, row === 0 ? meta.p75 : meta.s55, 0.8);
      if (!lowDetail) {
        c.beginPath();
        for (let i = row % 2; i < threads; i += 2) {
          const x = -16 + i * 32 / (threads - 1);
          const lift = (i % 2 ? -1 : 1) * shed;
          const weaveX = x + lift * (y < -2.2 ? (y + 7.1) / 4.9 : (8.1 - y) / 10.3);
          c.moveTo(weaveX, y - 0.85);
          c.lineTo(weaveX, y + 0.85);
        }
        stroke(c, STEEL, 1.2);
        stroke(c, meta.p75, 0.8);
      }
    }
    const x = shuttle * 18.9;
    line(c, x - Math.sign(shed) * 6, -0.65, x, -0.65, meta.p75, 1);
    c.beginPath();
    diamond(c, x, -0.65, 4.65, 2.55);
    panel(c, INSET, COPPER, 1.1);
    line(c, x - 1.7, -0.65, x + 1.7, -0.65, meta.secondary, 0.85);
    c.restore();
  }

  function drawMarket(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const lean = Math.sin(t * 2.45) * (1.65 + tier * 0.21);
    line(c, 0, -11.7, 0, 6.4, meta.primary, 1.35);
    line(c, -5.5, 6.4, 5.5, 6.4, meta.p75, 1.2);
    line(c, -16.4, -7.8 - lean, 16.4, -7.8 + lean, meta.secondary, 1.35);
    dot(c, 0, -7.8, 1.75, COPPER);
    for (let side = -1; side <= 1; side += 2) {
      const x = side * 16.4;
      const pivot = -7.8 + side * lean;
      const y = pivot + 8.7;
      c.beginPath();
      c.moveTo(x - 5.55, y);
      c.lineTo(x, pivot);
      c.lineTo(x + 5.55, y);
      stroke(c, meta.p75, 0.85);
      c.beginPath();
      c.moveTo(x - 6.4, y);
      c.lineTo(x + 6.4, y);
      c.quadraticCurveTo(x + 4.6, y + 3.8, x, y + 3.65);
      c.quadraticCurveTo(x - 4.6, y + 3.8, x - 6.4, y);
      panel(c, PANEL, COPPER, 1);
      if (!lowDetail) {
        c.fillStyle = meta.p45;
        for (let i = 0; i < tier; i++) c.fillRect(x - 3.3 + i * 1.35, y + 0.6, 0.9, 0.95);
      }
    }

    line(c, -23, 11.8, 23, 11.8, STEEL);
    if (!lowDetail) {
      for (let i = 0; i < tier + 2; i++) {
        const x = -22 + (i + 1) * 44 / (tier + 3);
        dot(c, x, 11.8, 0.5, meta.s55);
      }
    }
    const route = (t * 0.48) % 1;
    const x = -20 + route * 40;
    const prevAlpha = c.globalAlpha;
    c.globalAlpha = prevAlpha * smooth(route * 10) * smooth((1 - route) * 10);
    c.fillStyle = COPPER;
    c.fillRect(x - 3.2, 7.6, 5.15, 2.65);
    line(c, x + 1.8, 9.45, x + 3.65, 8.85, meta.secondary, 0.85);
    dot(c, x - 2.15, 10.85, 0.85, meta.secondary);
    dot(c, x + 1.25, 10.85, 0.85, meta.secondary);
    c.globalAlpha = prevAlpha;
    c.restore();
  }

  function drawBrickKiln(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const build = (t * 0.38) % 1;
    const rows = lowDetail ? 2 : 3;
    const rise = smooth(build / 0.78) * (1 - smooth((build - 0.87) / 0.13));
    c.beginPath();
    c.moveTo(-7.7, 10.3);
    c.ellipse(0, 10.3, 7.7, 7.4, 0, Math.PI, TAU);
    panel(c, INSET, STEEL, 0.95);
    line(c, -23, 11.8, 23, 11.8, meta.p75, 1.35);

    for (let row = 0; row < rows; row++) {
      const thickness = 13.3 / rows;
      const inner = 7.8 + row * thickness;
      const outer = inner + thickness - 0.6;
      const bricks = (lowDetail ? 5 : 5 + tier) + row;
      for (let i = 0; i < bricks; i++) {
        const first = Math.PI + (i + 0.085) * Math.PI / bricks;
        const last = Math.PI + (i + 0.915) * Math.PI / bricks;
        const courseOrder = row + (Math.min(i, bricks - 1 - i) * 2 + (i >= bricks / 2 ? 1 : 0)) / bricks;
        const laid = rise * rows - courseOrder;
        c.beginPath();
        c.ellipse(0, 10.3, outer, outer * 0.96, 0, first, last);
        c.ellipse(0, 10.3, inner, inner * 0.96, 0, last, first, true);
        panel(c, laid > 0 && laid < 0.25 ? COPPER : BRICK, laid > 0 ? HEAT : meta.p45, 0.7);
      }
    }
    const ember = 3.1 + Math.sin(t * 8.4) * 0.95;
    c.beginPath();
    c.moveTo(-3.7, 9.6);
    c.quadraticCurveTo(-3.8, 7.4, -0.9, 8.2 - ember);
    c.lineTo(0.15, 8.3);
    c.lineTo(1.55, 8.2 - ember * 0.55);
    c.quadraticCurveTo(4, 8.5, 3.7, 9.6);
    c.closePath();
    fill(c, HEAT);
    c.restore();
  }

  function drawSmithy(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    const phase = (t * 1.14) % 1;
    const strike = smooth((phase - 0.15) / 0.25) * (1 - smooth((phase - 0.46) / 0.32));
    const headY = -11.1 + 10.1 * strike;
    c.beginPath();
    c.moveTo(-22, 2.7);
    c.lineTo(-13, 1.3);
    c.lineTo(13.6, 1.3);
    c.lineTo(15.8, 5.1);
    c.lineTo(7.2, 5.1);
    c.lineTo(4.5, 9.5);
    c.lineTo(12.8, 11.7);
    c.lineTo(12.8, 12.7);
    c.lineTo(-10.6, 12.7);
    c.lineTo(-10.6, 11.5);
    c.lineTo(-3.8, 9.4);
    c.lineTo(-5.2, 5.7);
    c.lineTo(-13.4, 5.35);
    panel(c, PANEL, meta.primary, 1.25);
    line(c, -13, 3.7, 11.4, 3.7, meta.p75);
    c.fillStyle = strike > 0.8 ? COPPER : HEAT;
    c.fillRect(-5.5, 0.2, 9.25, 1.95);
    const headX = -2.5 + strike * 1.15;
    line(c, headX + 2.5, headY + 1.4, 15 + strike * 1.45, headY + 5.9, COPPER, 2.15);
    c.beginPath();
    c.moveTo(headX - 4.8, headY - 1.4);
    c.lineTo(headX + 4.25, headY - 1.4);
    c.lineTo(headX + 5.1, headY + 1.9);
    c.lineTo(headX - 5.2, headY + 1.9);
    panel(c, STEEL, meta.secondary, 1.05);

    if (phase >= 0.4 && phase < 0.76) {
      const flight = (phase - 0.4) / 0.36;
      const prevAlpha = c.globalAlpha;
      c.globalAlpha = prevAlpha * (1 - flight);
      for (let side = -1; side <= 1; side += 2) {
        const sparks = lowDetail ? 1 : 2 + tier;
        for (let i = 0; i < sparks; i++) {
          const x = side * (4 + flight * (8.2 + i * 1.45));
          const y = 1.5 + (flight - 1) * flight * (20 + i * 2.6) + i * 0.56;
          line(c, x, y, x + side * (1 + (1 - flight) * 1.15), y - 0.85,
            i % 2 ? HEAT : COPPER, i === 0 ? 1.2 : 0.9);
        }
      }
      c.globalAlpha = prevAlpha;
    }
    c.restore();
  }

  function drawFortress(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    c.beginPath();
    c.moveTo(-20, 9.1);
    c.lineTo(-20, -0.6);
    for (let x = -15; x <= 15; x += 6) {
      c.lineTo(x - 2, -0.6);
      c.lineTo(x - 2, -3.6);
      c.lineTo(x + 2, -3.6);
      c.lineTo(x + 2, -0.6);
    }
    c.lineTo(20, -0.6);
    c.lineTo(20, 9.1);
    panel(c, PANEL, meta.primary, 1.15);
    for (let side = -1; side <= 1; side += 2) {
      const x = side * 17.1;
      c.beginPath();
      c.moveTo(x - 4.35, 10.5);
      c.lineTo(x - 4.35, -6.7);
      c.lineTo(x - 5.65, -6.7);
      c.lineTo(x - 5.65, -10.7);
      c.lineTo(x - 3.35, -10.7);
      c.lineTo(x - 3.35, -8.2);
      c.lineTo(x - 1.15, -8.2);
      c.lineTo(x - 1.15, -10.7);
      c.lineTo(x + 1.15, -10.7);
      c.lineTo(x + 1.15, -8.2);
      c.lineTo(x + 3.35, -8.2);
      c.lineTo(x + 3.35, -10.7);
      c.lineTo(x + 5.65, -10.7);
      c.lineTo(x + 5.65, -6.7);
      c.lineTo(x + 4.35, -6.7);
      c.lineTo(x + 4.35, 10.5);
      panel(c, INSET, meta.secondary, 1.05);
      line(c, x, -5.65, x, -2.8, meta.p75, 1.1);
      const scan = 0.5 + 0.5 * Math.sin(t * 2.3 + side * 0.85);
      const beamX = x - side * (7.5 + scan * 2.15);
      const beamY = -11 + scan * 10;
      if (!lowDetail) {
        c.beginPath();
        c.moveTo(x, -4.4);
        c.lineTo(beamX, beamY - 1.55);
        c.lineTo(beamX, beamY + 1.55);
        c.closePath();
        fill(c, meta.p24);
        for (let i = 0; i < tier; i++) {
          const y = 2.2 + (i % 2) * 3.85;
          const markX = side * (5.4 + i * 1.05);
          line(c, markX, y, markX + side * 1.65, y, meta.p45, 0.75);
        }
      }
      line(c, x, -4.4, beamX, beamY, meta.s55, 0.9);
      dot(c, x, -4.4, 0.8, COPPER);
    }
    c.beginPath();
    c.moveTo(-5.35, 2.1);
    c.lineTo(0, 0.5);
    c.lineTo(5.35, 2.1);
    c.lineTo(4.55, 8.7);
    c.lineTo(0, 12.75);
    c.lineTo(-4.55, 8.7);
    panel(c, PANEL, COPPER, 1.15);
    line(c, 0, 3.3, 0, 9.45, meta.p75, 0.9);
    line(c, -2.4, 5.75, 2.4, 5.75, meta.p75, 0.9);
    c.restore();
  }

  function drawAcademy(c, cx, cy, t, tier, meta, lowDetail, info) {
    beginIcon(c, cx, cy);
    c.beginPath();
    c.moveTo(0, 5.8);
    c.quadraticCurveTo(-9.7, 0.35, -20.6, 3.55);
    c.lineTo(-22.2, 10.65);
    c.quadraticCurveTo(-10, 9.25, 0, 12.65);
    c.quadraticCurveTo(10, 9.25, 22.2, 10.65);
    c.lineTo(20.6, 3.55);
    c.quadraticCurveTo(9.7, 0.35, 0, 5.8);
    panel(c, PANEL, meta.secondary, 1.15);
    line(c, 0, 5.8, 0, 12.65, COPPER, 0.9);
    c.beginPath();
    c.moveTo(-17.7, 7.55);
    c.lineTo(-13.9, 4.1);
    c.lineTo(-10.25, 7.9);
    c.closePath();
    stroke(c, meta.primary, 0.9);
    ring(c, 13.9, 6.7, 3.3, 1.75, meta.primary, 0.9);
    if (!lowDetail) {
      for (let i = 0; i < tier; i++) {
        const y = 6.1 + i * 0.82;
        line(c, -8.5, y - 0.55, -3.55, y + 0.2, meta.s55, 0.6);
        line(c, 3.55, y + 0.2, 8.5, y - 0.55, meta.s55, 0.6);
      }
    }

    const hubY = -6.75;
    const spin = t * 1.45;
    for (let axis = 0; axis < 3; axis++) {
      const turn = spin + axis * TAU / 3;
      const tilt = axis * Math.PI / 3 + Math.sin(spin * 0.6) * 0.32;
      const major = 5.9;
      const minor = 1.15 + 3.8 * Math.abs(Math.cos(turn));
      const color = axis === 0 ? COPPER : axis === 1 ? meta.primary : meta.secondary;
      c.beginPath();
      c.ellipse(0, hubY, major, minor, tilt, 0, TAU);
      stroke(c, color, 0.95);
      if (!lowDetail || axis === 0) {
        const px = major * Math.cos(turn);
        const py = minor * Math.sin(turn);
        dot(c, px * Math.cos(tilt) - py * Math.sin(tilt),
          hubY + px * Math.sin(tilt) + py * Math.cos(tilt), 0.85, color);
      }
    }
    dot(c, 0, hubY, 1.2, COPPER);
    line(c, 0, -0.05, 0, 2.55, meta.p75, 0.85);
    c.restore();
  }

  HB.TileVFX.registerDrawers({
    b001: drawClick,
    b002: drawLogging,
    b003: drawSplitting,
    b004: drawHousing,
    b005: drawFishing,
    b006: drawCooking,
    b007: drawMining,
    b008: drawSmelting,
    b009: drawPottery,
    b010: drawWorkshop,
    b011: drawFarming,
    b012: drawWatermill,
    b013: drawPlaza,
    b014: drawBrewing,
    b015: drawLoom,
    b016: drawMarket,
    b017: drawBrickKiln,
    b018: drawSmithy,
    b019: drawFortress,
    b020: drawAcademy
  });
})(typeof window !== 'undefined' ? window : globalThis);
