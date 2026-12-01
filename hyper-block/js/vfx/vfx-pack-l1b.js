/* HYPER-BLOCK · 蒸汽工业与信息赛博 */
(function (global) {
  'use strict';
  const HB = (global.HB = global.HB || {});

  const TAU = Math.PI * 2;
  const STEEL = '#68707E';
  const EDGE = '#3F4552';
  const PANEL = '#252930';
  const RECESS = '#121417';
  const COPPER = '#D99B38';
  const BLUE = '#5B8FD9';
  const COOLANT = '#315D70';
  const WHITE = '#E3E7EC';
  const VAPOR = 'rgba(227,231,236,0.48)';

  const cycle = value => value - Math.floor(value);
  const mix = (a, b, u) => a + (b - a) * u;
  const ease = u => u * u * (3 - 2 * u);

  function local(draw) {
    return function (c, cx, cy, t, tier, meta, lowDetail, info) {
      c.save();
      try {
        c.translate(cx, cy);
        c.lineCap = 'round';
        c.lineJoin = 'round';
        draw(c, t, tier, meta, lowDetail, info);
      } finally {
        c.restore();
      }
    };
  }

  function ink(c, color, width = 0.8) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }

  function paint(c, color) {
    c.fillStyle = color;
    c.fill();
  }

  function segment(c, x1, y1, x2, y2) {
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
  }

  function line(c, x1, y1, x2, y2, color, width) {
    c.beginPath();
    segment(c, x1, y1, x2, y2);
    ink(c, color, width);
  }

  function rect(c, x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }

  function box(c, x, y, w, h, color, border = STEEL) {
    rect(c, x, y, w, h, color);
    c.strokeStyle = border;
    c.lineWidth = 0.8;
    c.strokeRect(x, y, w, h);
  }

  function oval(c, x, y, rx, ry, color, width, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, TAU);
    ink(c, color, width);
  }

  function dot(c, x, y, r, color) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    paint(c, color);
  }

  function trace(c, points) {
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) {
      c.lineTo(points[i], points[i + 1]);
    }
  }

  function route(points) {
    const distances = [0];
    for (let i = 2; i < points.length; i += 2) {
      distances.push(distances[distances.length - 1]
        + Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]));
    }
    return { points, distances, length: distances[distances.length - 1] };
  }

  function packet(c, track, phase, size, color, reverse = false) {
    const { points, distances, length } = track;
    const head = phase * length;
    const from = reverse ? head : Math.max(0, head - size);
    const to = reverse ? Math.min(length, head + size) : head;
    if (from >= to) return;
    c.beginPath();
    let started = false;
    for (let i = 1; i < distances.length; i++) {
      const start = distances[i - 1];
      const end = distances[i];
      if (end <= from) continue;
      const x = points[i * 2 - 2];
      const y = points[i * 2 - 1];
      const nextX = points[i * 2];
      const nextY = points[i * 2 + 1];
      if (!started) {
        const f = (from - start) / (end - start);
        c.moveTo(mix(x, nextX, f), mix(y, nextY, f));
        started = true;
      }
      const f = (Math.min(to, end) - start) / (end - start);
      c.lineTo(mix(x, nextX, f), mix(y, nextY, f));
      if (to <= end) break;
    }
    ink(c, color, 1.3);
  }

  const COAL_SEAMS = [
    [0, -6, 5, -8, 13, -6, 18, -9, 24, -8],
    [0, -1, 7, -4, 12, -2, 19, -5, 24, -4],
    [1, 3, 8, 0, 13, 2, 20, -1, 24, 0]
  ];

  function drawCoalMine(c, t, tier, m, lowDetail) {
    box(c, -19, -11, 15, 21, RECESS, EDGE);
    c.beginPath();
    segment(c, -16, -12, -16, 9);
    segment(c, -7, -12, -7, 9);
    segment(c, -21, -11, -2, -11);
    for (let y = -8; y <= 7; y += 5) segment(c, -19, y, -16, y + 2);
    ink(c, STEEL);
    const cageY = -8 + (1 - Math.cos(t * 2.1)) * 5.8;
    line(c, -11.5, -12, -11.5, cageY, m.s55);
    box(c, -15.2, cageY, 7.4, 5.1, PANEL, m.primary);
    c.beginPath();
    segment(c, -13, cageY + 0.8, -13, cageY + 4.4);
    segment(c, -10, cageY + 0.8, -10, cageY + 4.4);
    ink(c, m.s55, 0.65);

    c.beginPath();
    for (const seam of COAL_SEAMS) trace(c, seam);
    ink(c, EDGE, 1.25);
    for (let i = 0; i < (lowDetail ? 2 : tier + 1); i++) {
      const x = 2 + i * 3.8;
      const y = -2.5 - (i % 3) * 2;
      c.beginPath();
      c.moveTo(x - 1.4, y);
      c.lineTo(x, y - 1.4);
      c.lineTo(x + 1.5, y - 0.4);
      c.lineTo(x + 0.6, y + 1.2);
      c.closePath();
      paint(c, RECESS);
      ink(c, Math.cos(t * 3.4 - i) > 0.72 ? COPPER : m.p45, 0.6);
    }
    c.beginPath();
    segment(c, -4, 8.5, 23, 8.5);
    segment(c, -8, 12, 24, 12);
    for (let x = -3; x < 22; x += 4) segment(c, x, 8.5, x - 1.7, 12.4);
    ink(c, STEEL);
    const cartX = 7 + Math.sin(t * 1.4) * 3;
    c.beginPath();
    c.moveTo(cartX - 4, 4.2);
    c.lineTo(cartX + 4, 4.2);
    c.lineTo(cartX + 2.8, 7.2);
    c.lineTo(cartX - 2.8, 7.2);
    c.closePath();
    paint(c, PANEL);
    ink(c, m.s55);
    dot(c, cartX - 2.3, 8.1, 0.8, STEEL);
    dot(c, cartX + 2.3, 8.1, 0.8, STEEL);
  }

  function drawSteamEngine(c, t, tier, m, lowDetail) {
    const a = t * 4.6;
    const pinX = 13 + Math.cos(a) * 4;
    const pinY = 2 + Math.sin(a) * 4;
    const slider = pinX - Math.sqrt(18 * 18 - (pinY - 2) ** 2);
    box(c, -23, -3.3, 16, 10.6, PANEL, m.p75);
    box(c, -21, -1, 13, 6, RECESS, EDGE);
    box(c, slider - 10, -0.7, 3, 5.4, m.primary, m.s55);
    line(c, slider - 7, 2, slider, 2, STEEL, 1.5);
    line(c, -7, 5.7, 3, 5.7, EDGE);
    line(c, -24, 11.3, 23, 11.3, STEEL, 1.1);
    oval(c, 13, 2, 8.4, 8.4, m.p75, 1.4);
    oval(c, 13, 2, 6.8, 6.8, EDGE);
    c.beginPath();
    const spokes = lowDetail ? 4 : tier + 3;
    for (let i = 0; i < spokes; i++) {
      const angle = a + i * TAU / spokes;
      segment(c, 13, 2, 13 + Math.cos(angle) * 7.6, 2 + Math.sin(angle) * 7.6);
    }
    ink(c, STEEL);
    dot(c, 13, 2, 1.4, m.primary);
    line(c, slider, 2, pinX, pinY, m.secondary, 1.35);
    dot(c, pinX, pinY, 1, COPPER);

    c.beginPath();
    c.moveTo(-18, -3.5);
    c.lineTo(-18, -7.5);
    c.lineTo(-10, -7.5);
    c.lineTo(-10, -9.2);
    ink(c, STEEL, 1.2);
    const puffs = lowDetail ? 1 : 2 + Math.floor(tier / 2);
    for (let i = 0; i < puffs; i++) {
      const p = cycle(a / TAU + i * 0.23);
      oval(c, -10 + p * 6, -9.6 - p * 2, 0.65 + p * 1.55, 0.45 + p * 0.7,
        p < 0.35 ? WHITE : VAPOR, 0.65);
    }
  }

  function drawBlastFurnace(c, t, tier, m, lowDetail) {
    c.beginPath();
    c.moveTo(-21, 11);
    c.lineTo(-18, -11);
    c.lineTo(-3, -11);
    c.lineTo(0, 9);
    segment(c, -20, 6, -5, -9);
    segment(c, -18, -8, -2, 7);
    segment(c, -22, 11, 24, 11);
    segment(c, -6, 12.6, 23, 12.6);
    ink(c, STEEL);
    const pour = 0.5 + 0.5 * Math.sin(t * 2.35);
    c.save();
    try {
      c.translate(-9, -1);
      c.rotate(mix(-0.28, 0.42, pour));
      c.beginPath();
      c.moveTo(-5.7, -5);
      c.lineTo(2.6, -5);
      c.lineTo(6, -3);
      c.lineTo(6, -0.5);
      c.lineTo(3.7, 1);
      c.lineTo(2.7, 5.5);
      c.lineTo(-4.2, 5.5);
      c.lineTo(-6, 2.5);
      c.closePath();
      paint(c, PANEL);
      ink(c, m.primary, 1.15);
      line(c, -5, 1, 3.7, 1, STEEL);
      dot(c, 0, 0, 1.45, COPPER);
      if (pour > 0.4) {
        const length = (pour - 0.4) * 19;
        c.beginPath();
        c.moveTo(5.8, -2.9);
        c.quadraticCurveTo(8, -4.7, 6 + length, -2.8 + Math.sin(t * 20) * 1.8);
        c.quadraticCurveTo(9.5, -0.2, 5.8, -0.6);
        c.closePath();
        paint(c, m.primary);
        line(c, 6.5, -1.8, 6.5 + length * 0.56, -2.4, m.secondary, 1.05);
      }
    } finally {
      c.restore();
    }
    const sparks = lowDetail ? 1 : tier + 1;
    if (pour > 0.56) {
      for (let i = 0; i < sparks; i++) {
        const p = cycle(t * 2.8 + i / sparks);
        dot(c, -2 + p * (10 + i), -1 + 10 * p * p, 0.5 + 0.35 * (1 - p), COPPER);
      }
    }
    const flow = cycle(t * 0.92);
    line(c, -5, 11.5, 23, 11.5, m.p75, 0.9);
    line(c, -5 + flow * 23, 11.5, flow * 23, 11.5, m.secondary, 1);
  }

  function drawOilPump(c, t, tier, m, lowDetail) {
    const a = t * 3.15;
    const pivotX = -5;
    const pivotY = -5;
    const angle = Math.sin(a) * 0.29;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const tailX = pivotX - 11 * dx;
    const tailY = pivotY - 11 * dy;
    const headX = pivotX + 14 * dx;
    const headY = pivotY + 14 * dy;
    c.beginPath();
    c.moveTo(-12, 10);
    c.lineTo(-5, -5);
    c.lineTo(2, 10);
    segment(c, -9, 4, -1, 4);
    segment(c, -24, 11, 24, 11);
    ink(c, STEEL, 1.1);
    oval(c, -17, 5.1, 3.8, 3.8, EDGE, 1.2);
    const crankX = -17 + Math.cos(a) * 2.7;
    const crankY = 5.1 + Math.sin(a) * 2.7;
    line(c, -17, 5.1, crankX, crankY, m.primary, 1.35);
    line(c, crankX, crankY, tailX, tailY, m.s55, 1.05);
    line(c, tailX, tailY, headX, headY, m.primary, 2);
    dot(c, pivotX, pivotY, 1.4, COPPER);
    c.beginPath();
    c.moveTo(headX - 1.1, headY - 2);
    c.quadraticCurveTo(headX + 4, headY - 1, headX + 2.4, headY + 3.7);
    c.lineTo(headX + 0.8, headY + 2.5);
    c.closePath();
    paint(c, m.primary);
    line(c, headX + 2.3, headY + 2.9, 11, 8.2, m.s55);
    box(c, 8, 8.2, 13, 2.6, RECESS, STEEL);
    box(c, 17.5, 5.8, 2.8, 3, PANEL, m.p75);

    const burst = cycle(t * 0.58);
    if (burst < 0.36) {
      const pressure = Math.sin(burst / 0.36 * Math.PI);
      const height = pressure * 15;
      line(c, 19, 5.5, 19.3, 5.5 - height, COPPER, 2.1);
      line(c, 19, 5.5, 19.3, 5.5 - height, RECESS, 1.3);
      for (let i = 0; i < (lowDetail ? 1 : tier + 1); i++) {
        const p = cycle(burst * 4 + i * 0.27);
        const x = 19.3 + (i % 2 ? -1 : 1) * p * (1.2 + i * 0.53);
        const y = 4.5 - height - 3.1 * p * (1 - p);
        dot(c, x, y, 0.7, COPPER);
        dot(c, x, y, 0.44, RECESS);
      }
    }
  }

  function drawThermalPower(c, t, tier, m, lowDetail) {
    oval(c, -11, 0, 10.8, 10.8, STEEL, 1.15);
    oval(c, -11, 0, 8.7, 8.7, m.p45);
    const spin = t * 13.5;
    const blades = lowDetail ? 4 : 4 + tier;
    c.beginPath();
    for (let i = 0; i < blades; i++) {
      const a = spin + i * TAU / blades;
      c.moveTo(-11 + 2.2 * Math.cos(a), 2.2 * Math.sin(a));
      c.quadraticCurveTo(-11 + 6 * Math.cos(a + 0.22), 6 * Math.sin(a + 0.22),
        -11 + 8.2 * Math.cos(a + 0.6), 8.2 * Math.sin(a + 0.6));
    }
    ink(c, m.primary, 1.25);
    dot(c, -11, 0, 1.7, m.secondary);
    box(c, 0, -2, 7.5, 4, PANEL);
    line(c, 1, 0, 6.5, 0, m.s55);

    c.beginPath();
    c.moveTo(13, 11.5);
    c.lineTo(17, -9.5);
    c.lineTo(21, 11.5);
    segment(c, 12, -5.5, 22, -5.5);
    segment(c, 11, -0.8, 23, -0.8);
    segment(c, 7.5, -2.1, 24, -8.3);
    segment(c, 7.5, 1.3, 24, -3.5);
    ink(c, STEEL);
    for (let i = 0; i < (lowDetail ? 1 : 2); i++) {
      const p = cycle(t * (1.8 + 0.17 * tier) + i * 0.41);
      const x = 8 + 12 * p;
      const y = (i === 0 ? -2.4 : 1.3) - 0.32 * (x - 8);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 1.2, y - 2.1);
      c.lineTo(x + 1.8, y + 1);
      c.lineTo(x + 3.8, y - 1.2);
      ink(c, i === 0 ? m.secondary : COPPER, 1.2);
    }
  }

  function drawRefinery(c, t, tier, m, lowDetail) {
    c.beginPath();
    c.moveTo(-17, 9.5);
    c.lineTo(-17, -7.2);
    c.quadraticCurveTo(-16.5, -10.7, -13.3, -11.3);
    c.lineTo(-6.7, -11.3);
    c.quadraticCurveTo(-3.5, -10.7, -3, -7.2);
    c.lineTo(-3, 9.5);
    c.quadraticCurveTo(-10, 13.3, -17, 9.5);
    c.closePath();
    paint(c, RECESS);
    ink(c, m.p75, 1.05);
    for (let i = 0; i < 3; i++) {
      const y = -4.8 + i * 4.9;
      line(c, -16.5, y, -3.5, y, STEEL, 0.95);
      for (let j = 0; j < (lowDetail ? 1 : 1 + Math.floor(tier / 2)); j++) {
        const p = cycle(t * (0.95 + i * 0.13) + j * 0.36 + i * 0.19);
        const x = -12.5 + j * 2.6 + Math.sin(p * TAU) * 1.05;
        const size = 0.55 + 0.45 * p;
        oval(c, x, y - 0.9 - 3.2 * p, size, size, p < 0.82 ? m.s55 : m.p45, 0.6);
      }
    }
    c.beginPath();
    c.moveTo(-3, -8);
    c.lineTo(8, -8);
    c.quadraticCurveTo(12, -8, 12, -4);
    c.lineTo(12, 7);
    c.quadraticCurveTo(12, 10, 9, 10);
    c.lineTo(-3, 10);
    segment(c, -23, 12.1, 21, 12.1);
    ink(c, STEEL, 1.25);
    box(c, 8.2, -3.7, 7.6, 7.8, PANEL, m.p45);
    line(c, 12, -7.2, 12, 8.4, m.p45, 1.1);
    const drops = lowDetail ? 1 : 1 + Math.floor((tier + 1) / 2);
    for (let i = 0; i < drops; i++) {
      const y = -6 + 13 * cycle(t * 0.93 + i / drops);
      line(c, 12, y, 12, y + 1.4, m.secondary, 1.2);
    }
    if (!lowDetail) {
      c.beginPath();
      for (let i = 0; i < tier; i++) segment(c, -21, -7 + i * 3.5, -19, -7 + i * 3.5);
      ink(c, EDGE);
    }
  }

  function drawSteamRail(c, t, tier, m, lowDetail) {
    const travel = cycle(t * 0.62);
    c.beginPath();
    segment(c, 4, -8, -22, 12.2);
    segment(c, 8, -8, 1, 12.2);
    ink(c, STEEL, 1.05);
    const ties = lowDetail ? 5 : tier + 6;
    c.beginPath();
    for (let i = 0; i < ties; i++) {
      const p = cycle(i / ties + travel * 2);
      const depth = p * p;
      const y = mix(-8, 12.2, depth);
      segment(c, mix(3.6, -24, depth), y, mix(8.4, 3, depth), y);
    }
    ink(c, EDGE, 0.95);

    const depth = travel * travel;
    const scale = 0.33 + 0.75 * depth;
    const x = 6 - 16.4 * depth;
    const y = -7.3 + 15 * depth;
    c.save();
    const prevAlpha = c.globalAlpha;
    try {
      c.globalAlpha = prevAlpha * ease(Math.min(1, travel * 10, (1 - travel) * 8));
      const puffs = lowDetail ? 1 : 1 + Math.ceil(tier / 2);
      for (let i = 0; i < puffs; i++) {
        const p = cycle(t * 2.8 + i / puffs);
        const radius = (0.75 + 1.9 * p) * scale;
        oval(c, x + (3 + 8 * p) * scale, y - (7 + 5 * p) * scale,
          radius, radius * 0.7, p < 0.37 ? WHITE : VAPOR, 0.7);
      }
      c.translate(x, y);
      c.scale(scale, scale);
      box(c, -5.4, -4.8, 12.4, 5.4, PANEL, m.p75);
      box(c, 1.9, -7.3, 5.2, 4.6, RECESS, STEEL);
      box(c, -3.6, -7, 2, 2.3, m.primary, m.p75);
      line(c, 1.3, -7.5, 7.7, -7.5, STEEL, 0.95);
      rect(c, 3.1, -6.4, 2.5, 1.8, m.s55);
      dot(c, -5.5, -2.7, 1.45, m.secondary);
      line(c, -6.5, -2.7, -10.9, -2.2, m.s55, 0.95);
      oval(c, -2.8, 1.2, 1.7, 1.7, m.primary);
      oval(c, 4, 1.2, 1.7, 1.7, m.primary);
      const rod = Math.sin(t * 21) * 0.8;
      line(c, -2.8, 1.2 + rod, 4, 1.2 + rod, STEEL);
    } finally {
      c.globalAlpha = prevAlpha;
      c.restore();
    }
  }

  function cubic(a, b, c, d, t) {
    const s = 1 - t;
    return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d;
  }

  function drawTextileMill(c, t, tier, m, lowDetail) {
    const spin = t * 4.1;
    box(c, -23, 7.2, 46, 4.2, RECESS, EDGE);
    line(c, -23, 7.2, 23, 7.2, STEEL);
    for (let i = 0; i < 4; i++) {
      const x = -18 + i * 12;
      const y = i % 2 === 0 ? 1 : 2.7;
      const a = i % 2 === 0 ? spin : -spin;
      box(c, x - 4.5, y - 3.7, 9, 7.4, PANEL, EDGE);
      oval(c, x, y, 3.65, 3.65, m.p75, 1);
      c.beginPath();
      for (let j = 0; j < 3; j++) {
        const angle = a + j * TAU / 3;
        segment(c, x, y, x + Math.cos(angle) * 3, y + Math.sin(angle) * 3);
      }
      ink(c, STEEL);
      dot(c, x, y, 0.85, COPPER);
    }
    const tension = Math.sin(spin * 0.5) * 0.35;
    c.beginPath();
    c.moveTo(-23.5, -4.6);
    c.bezierCurveTo(-13, -4.6, -13, -0.5 + tension, -6, -0.8);
    c.bezierCurveTo(-1, -1, 1, -4.8 + tension, 6, -4.1);
    c.bezierCurveTo(13, -3.2, 15, -0.9, 23.5, -1.3);
    ink(c, m.p75, 3.4);
    ink(c, m.s55, 0.75);
    const threads = lowDetail ? 3 : tier + 5;
    for (let i = 0; i < threads; i++) {
      const p = 3 * cycle(t * 0.48 + i / threads);
      const u = cycle(p);
      let x;
      let y;
      if (p < 1) {
        x = cubic(-23.5, -13, -13, -6, u);
        y = cubic(-4.6, -4.6, -0.5 + tension, -0.8, u);
      } else if (p < 2) {
        x = cubic(-6, -1, 1, 6, u);
        y = cubic(-0.8, -1, -4.8 + tension, -4.1, u);
      } else {
        x = cubic(6, 13, 15, 23.5, u);
        y = cubic(-4.1, -3.2, -0.9, -1.3, u);
      }
      line(c, x - 0.27, y - 0.95, x + 0.27, y + 0.95, m.secondary, 0.65);
    }
    oval(c, 18, -8.5, 3.6, 3.6, STEEL);
    const beat = -Math.PI / 2 + 0.9 * Math.sin(spin);
    line(c, 18, -8.5, 18 + 2.65 * Math.cos(beat), -8.5 + 2.65 * Math.sin(beat), m.secondary);
  }

  function drawAssemblyLine(c, t, tier, m, lowDetail) {
    const phase = cycle(t * 0.76);
    const step = ease(Math.min(1, phase / 0.4));
    const reach = Math.sin(Math.PI * ease(Math.max(0, (phase - 0.4) / 0.6)));
    box(c, -23.5, 4.4, 47, 7.6, RECESS, STEEL);
    const rollers = lowDetail ? 4 : 5 + Math.floor(tier / 2);
    for (let i = 0; i < rollers; i++) {
      const x = mix(-20.2, 20.2, i / (rollers - 1));
      const a = step * TAU + i;
      oval(c, x, 8.2, 2.3, 2.3, EDGE);
      line(c, x, 8.2, x + 1.8 * Math.cos(a), 8.2 + 1.8 * Math.sin(a), m.p75);
    }
    for (let i = 0; i < 5; i++) {
      const x = -21 + 10 * (i + step);
      if (x > 21) continue;
      box(c, x - 2.5, 2, 5, 2.3, PANEL, m.s55);
      rect(c, x - 1.25, 0.8, 2.5, 1.2, m.p75);
    }
    box(c, 11, -11.7, 12, 3.6, PANEL);
    const elbowX = 5 + 2.5 * reach;
    const elbowY = -7.7 + 1.5 * reach;
    const tipY = -4.2 + 4.3 * reach;
    line(c, 13, -9.5, elbowX, elbowY, m.primary, 2.2);
    line(c, elbowX, elbowY, -1, tipY - 1, STEEL, 1.9);
    dot(c, elbowX, elbowY, 1.35, COPPER);
    line(c, -1, tipY - 1.2, -1, tipY, m.secondary, 1.5);
    if (reach > 0.9) {
      dot(c, -1, 0.45, 0.85, WHITE);
      for (let i = 0; i < (lowDetail ? 2 : tier + 2); i++) {
        const angle = -0.2 - i * 2.7 / (tier + 1);
        const length = 1.7 + 2.65 * cycle(phase * 24 + i * 0.37);
        line(c, -1 + Math.cos(angle), 0.45 + Math.sin(angle),
          -1 + Math.cos(angle) * length, 0.45 + Math.sin(angle) * length, COPPER, 0.8);
      }
    }
  }

  const BUILDINGS = [
    { x: -23.5, y: -3.4, width: 10.8, floors: 4 },
    { x: -10.2, y: -10.2, width: 13, floors: 6 },
    { x: 5.2, y: -6.9, width: 15.5, floors: 5 }
  ];

  function drawSkyscrapers(c, t, tier, m, lowDetail) {
    line(c, -24.5, 12, 24.5, 12, STEEL);
    for (let i = 0; i < BUILDINGS.length; i++) {
      const { x, y, width, floors } = BUILDINGS[i];
      const right = x + width;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 2.8, y - 2.2);
      c.lineTo(right + 2.8, y - 2.2);
      c.lineTo(right + 2.8, 9.5);
      c.lineTo(right, 11.5);
      c.closePath();
      paint(c, RECESS);
      ink(c, EDGE);
      line(c, right, y, right + 2.8, y - 2.2, STEEL);
      box(c, x, y, width, 11.5 - y, PANEL, m.p75);
      const floorHeight = (11.5 - y) / floors;
      const columns = lowDetail ? 2 : 2 + Math.ceil(tier / 2);
      const bay = (width - 1.8) / columns;
      for (let row = 0; row < floors; row++) {
        const fy = 11.5 - (row + 1) * floorHeight;
        const wave = Math.cos(t * 2.2 - row * 0.79 - i * 0.77);
        for (let col = 0; col < columns; col++) {
          const light = wave + 0.21 * Math.cos(col * 2.1 + row);
          const color = light > 0.86 ? m.s68 : light > 0.23 ? m.p45 : RECESS;
          rect(c, x + 0.9 + col * bay, fy + 0.7, bay - 0.65, floorHeight - 1.05, color);
        }
        if (!lowDetail) line(c, right, fy, right + 2.8, fy - 2, EDGE, 0.6);
      }
      line(c, x, y, right, y, m.secondary, 0.65);
    }
  }

  const BUSBARS = [
    route([-24, 3.5, -13.5, 3.5, -9, 8, 0, 8]),
    route([-24, 10.2, -7, 10.2, -4.8, 8, 0, 8]),
    route([24, 7, 11, 7, 8, 10, 4, 10, 2, 8, 0, 8])
  ];
  const TOWER_FEED = route([0, 8, 0, -8.1]);

  function drawIndustrialHub(c, t, tier, m, lowDetail) {
    c.beginPath();
    c.moveTo(-10.3, 12);
    c.lineTo(-4.1, -5.7);
    c.lineTo(4.1, -5.7);
    c.lineTo(10.3, 12);
    segment(c, -9, 8, 9, 8);
    segment(c, -7.1, 3, 7.1, 3);
    segment(c, -5.5, -1.5, 5.5, -1.5);
    segment(c, -8.9, 8, 5.5, -1.5);
    segment(c, 8.9, 8, -5.5, -1.5);
    ink(c, STEEL, 1.0);
    c.beginPath();
    for (const track of BUSBARS) trace(c, track.points);
    trace(c, TOWER_FEED.points);
    ink(c, m.p75, 1.15);
    box(c, -3.2, -7.2, 6.4, 2.6, PANEL, m.s55);
    dot(c, 0, -8.1, 1.05, COPPER);
    const phase = cycle(t * 0.88);
    if (phase < 0.53) {
      for (const track of BUSBARS) packet(c, track, phase / 0.53, 2.9, m.secondary);
      if (!lowDetail && tier > 2 && phase > 0.18) {
        for (const track of BUSBARS) packet(c, track, (phase - 0.18) / 0.53, 1.7, COPPER);
      }
    } else if (phase < 0.77) {
      packet(c, TOWER_FEED, (phase - 0.53) / 0.24, 4, m.secondary);
    } else {
      const wave = (phase - 0.77) / 0.23;
      for (let i = 0; i < (lowDetail ? 1 : Math.ceil(tier / 2)); i++) {
        const p = wave - i * 0.19;
        if (p < 0) continue;
        oval(c, 0, -8.1, 2 + p * 18, 0.7 + p * 3.4, p < 0.69 ? m.s55 : m.p45, 0.75);
      }
    }
  }

  function drawSiliconPuller(c, t, tier, m, lowDetail) {
    const lift = Math.cos(t * 1.9);
    const top = -7.3 + 2 * lift;
    const bottom = 6.4 + 1.25 * lift;
    const face = Math.sin(t * 4.2) * 3.85;
    c.beginPath();
    c.moveTo(-15, 9.3);
    c.lineTo(-15, -10.5);
    c.lineTo(15, -10.5);
    c.lineTo(15, 9.3);
    segment(c, -19, 11.7, 19, 11.7);
    ink(c, STEEL, 1.05);
    oval(c, 0, 6.8, 10.4, 3.25, m.p75, 1);
    c.beginPath();
    c.moveTo(-10.4, 6.8);
    c.quadraticCurveTo(-9.7, 11, 0, 11);
    c.quadraticCurveTo(9.7, 11, 10.4, 6.8);
    ink(c, STEEL, 1.05);
    line(c, 0, -12.2, 0, top, m.s55, 1.4);
    c.beginPath();
    c.moveTo(0, top);
    c.lineTo(4.4, top + 2.5);
    c.lineTo(4.4, bottom - 1.4);
    c.lineTo(0, bottom);
    c.lineTo(-4.4, bottom - 1.4);
    c.lineTo(-4.4, top + 2.5);
    c.closePath();
    paint(c, m.p45);
    ink(c, m.secondary, 0.85);
    c.beginPath();
    c.moveTo(0, top);
    c.lineTo(face, top + 2.9);
    c.lineTo(face, bottom - 0.85);
    c.lineTo(0, bottom);
    c.lineTo(-4.4, bottom - 1.4);
    c.lineTo(-4.4, top + 2.5);
    c.closePath();
    paint(c, m.p75);
    line(c, face, top + 2.9, face, bottom - 0.85, m.s68, 0.8);
    const coils = lowDetail ? 2 : tier + 2;
    for (let i = 0; i < coils; i++) {
      const y = mix(-4.2, 4.2, i / (coils - 1));
      const heat = Math.sin(t * 3.1 + i * 0.46);
      c.beginPath();
      c.ellipse(0, y, 12.1, 1.6, 0, 0.96, 3.05);
      c.moveTo(11.9, y - 0.29);
      c.ellipse(0, y, 12.1, 1.6, 0, 6.1, TAU);
      ink(c, heat > 0.15 ? '#D97348' : '#874E38', heat > 0.15 ? 0.9 : 0.65);
    }
  }

  function drawLithography(c, t, tier, m, lowDetail) {
    const rows = lowDetail ? 4 : 4 + tier;
    const columns = lowDetail ? 5 : 6 + Math.floor(tier / 2);
    const pass = cycle(t * 0.82) * rows;
    const row = Math.floor(pass);
    const sweep = pass - row;
    const fraction = row % 2 === 0 ? sweep : 1 - sweep;
    const scanY = 2 + (row + 0.5) * 9.5 / rows;
    const left = -18 + (scanY - 2) * 0.49;
    const scanX = left + fraction * 34;
    c.beginPath();
    c.moveTo(-18, 2);
    c.lineTo(16, 2);
    c.lineTo(20.65, 11.5);
    c.lineTo(-13.35, 11.5);
    c.closePath();
    paint(c, RECESS);
    ink(c, m.p75, 0.95);
    c.beginPath();
    for (let i = 1; i < rows; i++) {
      const d = i * 9.5 / rows;
      segment(c, -18 + d * 0.49, 2 + d, 16 + d * 0.49, 2 + d);
    }
    for (let i = 1; i < columns; i++) {
      const x = -18 + i * 34 / columns;
      segment(c, x, 2, x + 4.65, 11.5);
    }
    ink(c, EDGE, 0.65);
    c.beginPath();
    for (let i = 0; i < row; i++) {
      const d = (i + 0.5) * 9.5 / rows;
      segment(c, -17.8 + d * 0.49, 2 + d, 15.8 + d * 0.49, 2 + d);
    }
    ink(c, m.p45, 0.65);
    line(c, left + (row % 2 === 0 ? 0 : 34), scanY, scanX, scanY, m.secondary, 0.85);

    line(c, -23, -10.5, 23, -10.5, STEEL, 1.15);
    line(c, -23, -8.3, 23, -8.3, EDGE);
    box(c, scanX - 2.2, -11, 4.4, 5.5, PANEL, m.p75);
    line(c, scanX, -5.4, scanX, scanY, BLUE, 1.25);
    line(c, scanX, -4.7, scanX, scanY, m.s55, 0.65);
    dot(c, scanX, scanY, 0.95, WHITE);
  }

  const FIBER_TRUNKS = [
    route([-24, -10, -14, -10, -14, -3, -4, -3]),
    route([-24, 0, -4, 0]),
    route([-24, 10, -14, 10, -14, 3, -4, 3]),
    route([24, -10, 14, -10, 14, -3, 4, -3]),
    route([24, 0, 4, 0]),
    route([24, 10, 14, 10, 14, 3, 4, 3])
  ];

  function drawFiberBackbone(c, t, tier, m, lowDetail) {
    c.beginPath();
    for (const trunk of FIBER_TRUNKS) trace(c, trunk.points);
    ink(c, EDGE, 2.65);
    ink(c, COOLANT, 1.05);
    for (let i = 0; i < FIBER_TRUNKS.length; i++) {
      const trunk = FIBER_TRUNKS[i];
      const speed = t * (1.15 + tier * 0.15);
      const fwd = cycle(speed + i * 0.13);
      const back = 1 - cycle(speed * 0.77 + i * 0.2 + 0.4);
      packet(c, trunk, fwd, 2.7, m.secondary);
      packet(c, trunk, back, 2.1, BLUE, true);
      if (!lowDetail && i < tier) packet(c, trunk, cycle(fwd + 0.48), 1.1, m.primary);
      rect(c, trunk.points[0] - 0.95, trunk.points[1] - 0.9, 1.9, 1.8, STEEL);
    }
    box(c, -4.5, -6.6, 9, 13.2, RECESS, m.p75);
    c.beginPath();
    segment(c, 0, -4.2, 0, 4.2);
    segment(c, -2.8, 0, 2.8, 0);
    ink(c, BLUE);
    dot(c, 0, 0, 1.35, Math.sin(t * 11) > 0 ? m.secondary : m.primary);
  }

  function drawDataCenter(c, t, tier, m, lowDetail) {
    c.beginPath();
    c.moveTo(-23.5, 11.7);
    c.lineTo(23.5, 11.7);
    segment(c, -23.5, -11.6, 23.5, -11.6);
    ink(c, STEEL);
    const slots = lowDetail ? 4 : tier + 4;
    for (let i = 0; i < 4; i++) {
      const x = -23 + i * 12;
      const liquid = i % 2 === 0 ? COOLANT : m.p45;
      const indicator = i % 2 === 0 ? BLUE : m.primary;
      box(c, x, -9.5, 10, 19.5, RECESS, i % 2 === 0 ? STEEL : m.p75);
      c.beginPath();
      c.moveTo(x + 1, 7.8);
      c.lineTo(x + 1, -7.8);
      c.lineTo(x + 8.9, -7.8);
      c.lineTo(x + 8.9, 7.8);
      ink(c, liquid, 0.85);
      const pulse = Math.floor(cycle(t * 1.15 + i * 0.22) * slots);
      for (let j = 0; j < slots; j++) {
        const y = mix(-6, 7.6, j / (slots - 1));
        const row = i % 2 === 0 ? j : slots - 1 - j;
        rect(c, x + 2.4, y - 0.33, 3.3, 0.65, EDGE);
        dot(c, x + 7.25, y, row === pulse ? 0.72 : 0.42,
          row === pulse ? m.secondary : row % 2 === pulse % 2 ? indicator : liquid);
      }
    }
  }

  const NETWORK_X = [-22, -8, 7, 21];
  const NETWORK_Y = [[-8, 0, 8], [-10, -4, 3, 10], [-9, -2, 5, 11], [-7, 1, 9]];
  const BEST_PATH = [0, -4, -2, 1];

  function drawAlgorithmEngine(c, t, tier, m, lowDetail) {
    c.beginPath();
    for (let i = 0; i < NETWORK_X.length - 1; i++) {
      for (const from of NETWORK_Y[i]) {
        for (const to of NETWORK_Y[i + 1]) {
          if (Math.abs(from - to) <= (lowDetail ? 6 : 5 + tier)) {
            segment(c, NETWORK_X[i], from, NETWORK_X[i + 1], to);
          }
        }
      }
    }
    ink(c, EDGE, 0.65);
    const wave = cycle(t * (0.65 + 0.04 * tier)) * 4;
    for (let i = 0; i < NETWORK_X.length - 1; i++) {
      const step = Math.min(1, Math.max(0, wave - i));
      if (step === 0) continue;
      const x = mix(NETWORK_X[i], NETWORK_X[i + 1], step);
      const y = mix(BEST_PATH[i], BEST_PATH[i + 1], step);
      line(c, NETWORK_X[i], BEST_PATH[i], x, y, wave < i + 1 ? m.secondary : m.p45, 1.2);
      if (step < 1) dot(c, x, y, 1.05, m.secondary);
    }
    for (let i = 0; i < NETWORK_X.length; i++) {
      for (const y of NETWORK_Y[i]) {
        const active = BEST_PATH[i] === y && wave >= i;
        dot(c, NETWORK_X[i], y, active ? 1.5 : 1.0, active ? m.primary : STEEL);
        if (active && wave < i + 1) oval(c, NETWORK_X[i], y, 2.25, 2.25, m.s55, 0.7);
      }
    }
  }

  function drawQubitArray(c, t, tier, m, lowDetail) {
    line(c, -23, 10.4, 23, 10.4, EDGE);
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 16;
      const r = i === 1 ? 7.6 : 6.45;
      const phase = t * (2.4 + tier * 0.22) + i * TAU / 3;
      oval(c, x, -0.5, r, r, STEEL, 0.85);
      oval(c, x, -0.5, r, r * 0.32, m.p45, 0.72);
      oval(c, x, -0.5, r * 0.39, r, COOLANT, 0.72, i % 2 ? -0.48 : 0.48);
      line(c, x, -r - 1.2, x, r + 0.6, EDGE, 0.65);
      const px = x + Math.cos(phase) * r * 0.76;
      const py = -0.5 + Math.sin(phase) * r * 0.57 - Math.cos(phase) * r * 0.25;
      line(c, x, -0.5, px, py, m.secondary, 1.05);
      dot(c, px, py, 0.9, i === 1 ? m.secondary : m.primary);
      if (!lowDetail) {
        for (let j = 0; j < tier; j++) {
          const angle = j * TAU / tier + i * 0.37;
          dot(c, x + r * Math.cos(angle), -0.5 + r * Math.sin(angle), 0.5, BLUE);
        }
      }
      line(c, x, r - 0.3, x, 10.4, EDGE);
    }
  }

  const DENDRITES = [
    route([-24, -10, -18, -8, -14, -4.2, -9, -1, -4, -4]),
    route([-24, 0, -17, 1, -13, -1, -9, -1, -4, 0]),
    route([-24, 9, -18, 6, -14, 2.6, -9, -1, -4, 4])
  ];
  const SYNAPSE_CIRCUITS = [
    route([1.5, -4, 8, -4, 12, -9, 24, -9]),
    route([1.5, 0, 24, 0]),
    route([1.5, 4, 8, 4, 12, 9, 24, 9])
  ];

  function drawNeuralInterface(c, t, tier, m, lowDetail) {
    c.beginPath();
    for (const branch of DENDRITES) trace(c, branch.points);
    if (!lowDetail) {
      segment(c, -18, -8, -16, -11.5);
      segment(c, -18, 6, -17, 10.8);
      if (tier >= 3) {
        segment(c, -17, 1, -20, 3.8);
        segment(c, -14, -4.2, -13, -8);
      }
    }
    ink(c, m.p75, 1.15);
    dot(c, -9, -1, 1.9, m.primary);
    c.beginPath();
    for (const circuit of SYNAPSE_CIRCUITS) trace(c, circuit.points);
    ink(c, COOLANT, 1.05);
    const phase = cycle(t * (0.95 + 0.08 * tier));
    for (let i = 0; i < SYNAPSE_CIRCUITS.length; i++) {
      const y = (i - 1) * 4;
      dot(c, -4, y, 0.95, m.primary);
      rect(c, 0.8, y - 0.85, 1.65, 1.7, BLUE);
      rect(c, 22.1, (i - 1) * 9 - 0.9, 2.5, 1.8, STEEL);
      if (phase < 0.42) {
        packet(c, DENDRITES[i], phase / 0.42, 2.8, m.secondary);
      } else if (phase < 0.55) {
        c.beginPath();
        c.moveTo(-4, y);
        c.lineTo(-1.8, y - 0.7);
        c.lineTo(-1.3, y + 0.65);
        c.lineTo(1.5, y);
        ink(c, m.secondary, 1.1);
      } else {
        packet(c, SYNAPSE_CIRCUITS[i], (phase - 0.55) / 0.45, 3.3, BLUE);
      }
    }
  }

  function drawProstheticWorkshop(c, t, tier, m, lowDetail) {
    const phase = t * 2.7;
    const upper = -0.9 + Math.cos(phase) * 0.27;
    const lower = 0.15 + Math.sin(phase) * 0.35;
    const elbowX = -13 + Math.cos(upper) * 13;
    const elbowY = 5 + Math.sin(upper) * 13;
    const wristX = elbowX + Math.cos(lower) * 13;
    const wristY = elbowY + Math.sin(lower) * 13;
    box(c, -21, 8.6, 16, 3.4, RECESS);
    line(c, -13, 8.6, -13, 5, STEEL, 2.65);
    line(c, -13, 5, elbowX, elbowY, STEEL, 4.1);
    line(c, -13, 5, elbowX, elbowY, RECESS, 2.75);
    line(c, elbowX, elbowY, wristX, wristY, m.p75, 3.45);
    line(c, elbowX, elbowY, wristX, wristY, RECESS, 2.1);
    const cable = lowDetail ? 1 : tier;
    for (let i = 0; i < cable; i++) {
      const p = (i + 1) / (cable + 1);
      dot(c, mix(elbowX, wristX, p), mix(elbowY, wristY, p), 0.47, m.s55);
    }
    oval(c, -13, 5, 2.4, 2.4, m.primary, 1);
    oval(c, elbowX, elbowY, 2.65, 2.65, m.secondary, 1);
    oval(c, wristX, wristY, 1.7, 1.7, m.secondary, 0.85);
    const grip = 1.15 + 1.35 * (1 + Math.cos(phase + 1)) / 2;
    c.beginPath();
    c.moveTo(wristX + 1.6, wristY);
    c.lineTo(wristX + 4.8, wristY);
    c.lineTo(wristX + 6.1, wristY - grip);
    c.lineTo(wristX + 8.4, wristY - grip);
    c.moveTo(wristX + 4.8, wristY);
    c.lineTo(wristX + 6.1, wristY + grip);
    c.lineTo(wristX + 8.4, wristY + grip);
    ink(c, m.primary, 1);

    const sight = 3.9 + 0.45 * Math.sin(phase * 2);
    c.beginPath();
    segment(c, elbowX - sight - 1.15, elbowY, elbowX - sight, elbowY);
    segment(c, elbowX + sight, elbowY, elbowX + sight + 1.15, elbowY);
    segment(c, elbowX, elbowY - sight - 1.15, elbowX, elbowY - sight);
    segment(c, elbowX, elbowY + sight, elbowX, elbowY + sight + 1.15);
    ink(c, BLUE, 0.75);
  }

  function drawCyberTower(c, t, tier, m, lowDetail) {
    c.beginPath();
    c.moveTo(-17, 11.9);
    c.lineTo(-17, 5.2);
    c.lineTo(-12.5, 5.2);
    c.lineTo(-12.5, -0.8);
    c.lineTo(-8.5, -0.8);
    c.lineTo(-8.5, -6.8);
    c.lineTo(8.5, -6.8);
    c.lineTo(8.5, -0.8);
    c.lineTo(12.5, -0.8);
    c.lineTo(12.5, 5.2);
    c.lineTo(17, 5.2);
    c.lineTo(17, 11.9);
    c.closePath();
    paint(c, PANEL);
    ink(c, STEEL, 1);
    line(c, -12.5, 0.3, 12.5, 0.3, COOLANT);
    line(c, -17, 6.3, 17, 6.3, COOLANT);
    const columns = lowDetail ? 3 : tier + 4;
    for (let i = 0; i < columns; i++) {
      const x = mix(-14.5, 14.5, i / (columns - 1));
      const top = Math.abs(x) > 11.5 ? 6.8 : Math.abs(x) > 7.5 ? 0.8 : -5.5;
      line(c, x, top, x, 11, EDGE, 0.65);
      const flow = cycle(t * (1.15 + tier * 0.09) + i * 0.34);
      const y = mix(10.5, top + 0.9, flow);
      line(c, x, y, x, Math.min(11, y + 2.25), i % 2 === 0 ? m.secondary : BLUE, 0.95);
      if (!lowDetail) {
        for (let j = 1; j <= 3; j++) {
          const bitY = mix(10.65, top + 0.8, cycle(flow + j * 0.23));
          if ((i + j) % 2) rect(c, x - 0.32, bitY, 0.64, 1.2, m.s55);
          else oval(c, x, bitY, 0.55, 0.7, m.p75, 0.5);
        }
      }
    }
    oval(c, 0, -8.8, 10.7, 2.25, m.p75, 0.95);
    const scan = cycle(t * 1.55);
    const crownX = mix(-8.5, 8.5, scan);
    line(c, crownX - 1.7, -9.5, crownX + 1.7, -9.5, m.secondary, 0.9);
    line(c, -6.2, -9.6, -3.8, -12.2, COOLANT);
    line(c, 6.2, -9.6, 3.8, -12.2, COOLANT);
    line(c, -3.8, -12.2, 3.8, -12.2, m.s55);
  }

  function logicOrbit(c, t, rx, ry, tilt, count, color) {
    c.beginPath();
    for (let i = 0; i < count; i++) {
      const angle = t + i * TAU / count;
      const x = rx * Math.cos(angle);
      const y = ry * Math.sin(angle);
      c.moveTo(x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt));
      c.ellipse(0, 0, rx, ry, tilt, angle, angle + 0.22);
    }
    ink(c, color, 0.95);
  }

  function drawAiCore(c, t, tier, m, lowDetail) {
    oval(c, 0, 0, 19, 5, EDGE, 0.65, 0.27);
    oval(c, 0, 0, 16, 5.6, COOLANT, 0.65, -0.32);
    logicOrbit(c, t * 8.8, 19, 5, 0.27, lowDetail ? 4 : tier + 5, m.s55);
    logicOrbit(c, -t * 10.3, 16, 5.6, -0.32, lowDetail ? 3 : tier + 4, BLUE);
    const angle = t * 2.75;
    const x = 8.5 * Math.cos(angle);
    const y = 3.35 * Math.sin(angle);
    const nextX = -8.5 * Math.sin(angle);
    const nextY = 3.35 * Math.cos(angle);
    c.beginPath();
    c.moveTo(0, -8.6);
    c.lineTo(x, y);
    c.lineTo(0, 8.6);
    c.lineTo(-x, -y);
    c.closePath();
    paint(c, RECESS);
    ink(c, m.p75, 1.05);
    c.beginPath();
    c.moveTo(0, -8.6);
    c.lineTo(nextX, nextY);
    c.lineTo(0, 8.6);
    c.lineTo(-nextX, -nextY);
    c.closePath();
    paint(c, m.p45);
    ink(c, m.s55, 0.8);
    c.beginPath();
    segment(c, x, y, nextX, nextY);
    segment(c, -x, -y, -nextX, -nextY);
    segment(c, 0, -5.6, 0, 5.6);
    ink(c, m.primary, 0.65);
    dot(c, 0, 0, 1.5, m.secondary);

    const rays = lowDetail ? 2 : tier + 2;
    for (let i = 0; i < rays; i++) {
      const a = i * TAU / rays + 0.18;
      const p = cycle(t * 1.9 + i * 0.36);
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      line(c, dx * (10 + 10 * p), dy * (5.1 + p * 4.5),
        dx * (13.2 + 10 * p), dy * (6.2 + p * 4.5), p < 0.62 ? m.secondary : m.p45, 0.75);
    }
  }

  function portalFrame(c, rx, ry, phase, color, width) {
    c.beginPath();
    c.moveTo(rx * Math.cos(phase), ry * Math.sin(phase));
    for (let i = 1; i < 16; i++) {
      const a = phase + i * TAU / 16;
      const fold = i % 2 === 0 ? 1 : 0.76;
      c.lineTo(fold * rx * Math.cos(a), fold * ry * Math.sin(a));
    }
    c.closePath();
    ink(c, color, width);
  }

  function drawSingularityGate(c, t, tier, m, lowDetail) {
    const rock = Math.sin(t * 1.58) * 0.1;
    portalFrame(c, 23.5, 12.4, rock, m.p75, 1.2);
    portalFrame(c, 18.3, 9.6, -rock + TAU / 16, STEEL, 0.85);
    const filaments = lowDetail ? 3 : tier + 4;
    for (let i = 0; i < filaments; i++) {
      const anchor = i * TAU / filaments;
      const lead = cycle(t * 0.86 + i / filaments);
      const tail = Math.max(0, lead - 0.48);
      c.beginPath();
      const steps = lowDetail ? 6 : 12;
      for (let j = 0; j <= steps; j++) {
        const p = mix(tail, lead, j / steps);
        const angle = anchor + t * 0.75 + p * 4.5;
        const scale = (1 - p) ** 1.35;
        const x = (2.7 + 17.6 * scale) * Math.cos(angle);
        const y = (1.6 + 8.6 * scale) * Math.sin(angle);
        if (j === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      ink(c, i % 3 === 0 ? m.secondary : m.p75, i % 3 === 0 ? 1 : 0.7);
    }
    const horizon = 0.5 + 0.5 * Math.sin(t * 3.8);
    c.beginPath();
    c.ellipse(0, 0, 4.1 + horizon * 0.75, 2.25 + horizon * 0.48, -0.19, 0, TAU);
    paint(c, RECESS);
    ink(c, m.secondary, 1.05);
    if (!lowDetail) oval(c, 0, 0, 5.7 + horizon, 3.4 + horizon * 0.48, m.p45, 0.7, -0.19);
    dot(c, 0, 0, 0.65, COPPER);
  }

  HB.TileVFX.registerDrawers({
    b021: local(drawCoalMine),
    b022: local(drawSteamEngine),
    b023: local(drawBlastFurnace),
    b024: local(drawOilPump),
    b025: local(drawThermalPower),
    b026: local(drawRefinery),
    b027: local(drawSteamRail),
    b028: local(drawTextileMill),
    b029: local(drawAssemblyLine),
    b030: local(drawSkyscrapers),
    b031: local(drawIndustrialHub),
    b032: local(drawSiliconPuller),
    b033: local(drawLithography),
    b034: local(drawFiberBackbone),
    b035: local(drawDataCenter),
    b036: local(drawAlgorithmEngine),
    b037: local(drawQubitArray),
    b038: local(drawNeuralInterface),
    b039: local(drawProstheticWorkshop),
    b040: local(drawCyberTower),
    b041: local(drawAiCore),
    b042: local(drawSingularityGate)
  });
})(typeof window !== 'undefined' ? window : globalThis);
