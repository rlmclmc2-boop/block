(function (global) {
  'use strict';

  const TAU = Math.PI * 2;
  const { cos, sin } = Math;
  const FRAME = '#3F4552';
  const WELL = '#121417';
  const BLUE = '#5B8FD9';
  const GREEN = '#4EA87E';
  const HEAT = '#D97348';
  const PLANET = '#4CA69E';
  const PLANET_LIGHT = '#A8DFD9';
  const PLANET_TRACE = 'rgba(76,166,158,0.45)';
  const PLANET_FILL = 'rgba(76,166,158,0.14)';
  const COPPER = '#D99B38';
  const GOLD_LIGHT = '#F2D091';
  const GOLD_TRACE = 'rgba(217,155,56,0.46)';
  const GOLD_FILL = 'rgba(217,155,56,0.14)';

  function stroke(c, color, width = 0.8) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }

  function fill(c, color) {
    c.fillStyle = color;
    c.fill();
  }

  function line(c, x1, y1, x2, y2, color, width) {
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    stroke(c, color, width);
  }

  function oval(c, x, y, rx, ry, color, width, tilt = 0, start = 0, end = TAU) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, tilt, start, end);
    stroke(c, color, width);
  }

  function dot(c, x, y, radius, color) {
    c.beginPath();
    c.arc(x, y, radius, 0, TAU);
    fill(c, color);
  }

  function diamond(c, x, y, rx, ry) {
    c.beginPath();
    c.moveTo(x + rx, y);
    c.lineTo(x, y + ry);
    c.lineTo(x - rx, y);
    c.lineTo(x, y - ry);
    c.closePath();
  }

  function cycle(value) {
    return value - Math.floor(value);
  }

  function drawCivilization(c, t, tier, lowDetail, info) {
    const level = Math.max(0, Math.min(10, info?.techLevel | 0));
    const y = -1 + 0.8 * sin(t * 2.1);
    oval(c, 0, 1, 23.1, 10.2, FRAME, 0.7);
    oval(c, 0, 1, 21, 8.6, GOLD_TRACE, 0.65, 0, t * 0.85, t * 0.85 + 1.25);
    for (let i = 0; i < 10; i++) {
      const a = i * TAU / 10 - Math.PI / 2;
      const lit = i < level;
      line(c, 21.2 * cos(a), 1 + 8.7 * sin(a), 24.7 * cos(a), 1 + 11.3 * sin(a),
        lit ? GOLD_LIGHT : FRAME, lit ? 1.45 : 0.85);
    }

    c.beginPath();
    c.moveTo(0, y - 10);
    c.lineTo(12, y - 5);
    c.lineTo(12, y + 4);
    c.lineTo(0, y + 9);
    c.lineTo(-12, y + 4);
    c.lineTo(-12, y - 5);
    c.closePath();
    fill(c, WELL);
    stroke(c, COPPER, 1.05);

    const angle = t * 0.7;
    const buildings = 4 + tier;
    for (let i = 0; i < buildings; i++) {
      const a = angle + i * TAU / buildings;
      const x = 7.2 * cos(a);
      const base = y + 2.3 + 2.4 * sin(a);
      const height = 2.9 + (i * 7 % 5) * 0.62;
      const w = 0.9;
      c.beginPath();
      c.moveTo(x - w, base);
      c.lineTo(x - w, base - height);
      c.lineTo(x, base - height - 0.6);
      c.lineTo(x + w, base - height);
      c.lineTo(x + w, base);
      c.lineTo(x, base + 0.55);
      c.closePath();
      c.moveTo(x, base + 0.55);
      c.lineTo(x, base - height - 0.6);
      stroke(c, i % 3 === 0 ? PLANET_LIGHT : GOLD_LIGHT, 0.63);
      if (!lowDetail && i % 2 === 0) {
        line(c, x - w, base - height * 0.52, x + w, base - height * 0.52, GOLD_TRACE);
      }
    }

    c.beginPath();
    c.moveTo(-12, y - 5);
    c.lineTo(0, y);
    c.lineTo(12, y - 5);
    c.moveTo(0, y);
    c.lineTo(0, y + 9);
    stroke(c, GOLD_LIGHT, 0.95);
    const divisions = lowDetail ? 2 : tier + 2;
    for (let i = 1; i < divisions; i++) {
      const f = i / divisions;
      line(c, -12, y - 5 + f * 9, 0, y + f * 9, GOLD_TRACE, 0.65);
      line(c, 0, y + f * 9, 12, y - 5 + f * 9, GOLD_TRACE, 0.65);
      line(c, -12 + 12 * f, y - 5 + f * 5, -12 + 12 * f, y + 4 + f * 5, GOLD_TRACE, 0.55);
      line(c, 12 - 12 * f, y - 5 + f * 5, 12 - 12 * f, y + 4 + f * 5, GOLD_TRACE, 0.55);
    }
    dot(c, 0, y - 10, 0.9, GOLD_LIGHT);
  }

  function drawSequencer(c, t, tier, lowDetail) {
    const scan = 22 * sin(t * 1.55);
    const rungs = 5 + tier;
    for (let i = 0; i <= rungs; i++) {
      const x = -22 + 44 * i / rungs;
      const twist = 4.6 * sin(x * 0.31 - t * 3.1);
      line(c, x, x * 0.16 - twist, x, x * 0.16 + twist,
        Math.abs(x - scan) < 3 ? PLANET_LIGHT : PLANET_TRACE);
    }
    for (let strand = -1; strand <= 1; strand += 2) {
      c.beginPath();
      const steps = lowDetail ? 18 : 32;
      for (let i = 0; i <= steps; i++) {
        const x = -23 + i * 46 / steps;
        const y = x * 0.16 + strand * 4.6 * sin(x * 0.31 - t * 3.1);
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      stroke(c, strand > 0 ? PLANET : BLUE, 1.05);
    }
    line(c, scan, -10.4, scan, 10.4, GOLD_LIGHT, 0.95);
    line(c, scan - 1.65, -10.4, scan + 1.65, -10.4, COPPER);
    line(c, scan - 1.65, 10.4, scan + 1.65, 10.4, COPPER);
    if (!lowDetail) dot(c, scan, scan * 0.16, 1.15, GOLD_LIGHT);
  }

  function drawIncubator(c, t, tier, lowDetail) {
    c.beginPath();
    c.moveTo(-10, -8.1);
    c.lineTo(-10, 8);
    c.ellipse(0, 8, 10, 2.9, 0, Math.PI, 0, true);
    c.lineTo(10, -8.1);
    c.closePath();
    fill(c, PLANET_FILL);
    stroke(c, PLANET, 1.05);
    oval(c, 0, -8.1, 10, 2.9, PLANET_LIGHT, 0.95);
    oval(c, 0, 8, 10, 2.9, PLANET_TRACE, 0.7, 0, Math.PI, TAU);
    line(c, -12.5, 11.6, 12.5, 11.6, FRAME, 1.2);
    line(c, -7.7, -4.5, -7.7, 6, PLANET_TRACE);
    for (let i = 0; i < tier + 1; i++) {
      line(c, 10, -5 + i * 2.1, 12.5, -5 + i * 2.1, PLANET_TRACE, 0.65);
    }

    const pulse = 0.9 + 0.17 * sin(t * 2.9);
    const y = 0.9 * sin(t * 1.4);
    c.beginPath();
    c.moveTo(2.2 * pulse, y + 4.5 * pulse);
    c.bezierCurveTo(-5.7 * pulse, y + 4.2 * pulse, -5.8 * pulse, y - 3.5 * pulse, -1.8 * pulse, y - 4.9 * pulse);
    c.bezierCurveTo(2.7 * pulse, y - 7 * pulse, 5.9 * pulse, y - 1.1 * pulse, 2.4 * pulse, y + 0.4 * pulse);
    c.quadraticCurveTo(0, y + 1.5 * pulse, 2.2 * pulse, y + 4.5 * pulse);
    c.closePath();
    fill(c, PLANET_TRACE);
    stroke(c, PLANET_LIGHT, 0.95);
    dot(c, 0.35 * pulse, y - 2.45 * pulse, 0.85, PLANET_LIGHT);

    if (!lowDetail) {
      for (let i = 0; i < tier + 2; i++) {
        const p = cycle(t * (0.22 + 0.027 * i) + i * 0.37);
        const x = (i % 2 === 0 ? -1 : 1) * (6 + 0.8 * sin(t * 2 + i));
        dot(c, x, 7.2 - 13.7 * p, 0.72 * sin(Math.PI * p), PLANET_LIGHT);
      }
    }
  }

  function drawEcoDome(c, t, tier, lowDetail) {
    const canopy = 0.5 + 0.5 * sin(t * 2.2);
    oval(c, 0, 5.6, 12 + 5 * canopy, 2.4 + canopy, GREEN, 1.05);
    const crowns = lowDetail ? 4 : 4 + tier;
    for (let i = 0; i < crowns; i++) {
      const x = (i / (crowns - 1) - 0.5) * 26;
      const y = 4.4 - 4.2 * (1 - Math.abs(x) / 16);
      c.beginPath();
      c.moveTo(x - 2.1, y + 2.5);
      c.lineTo(x, y - canopy * 1.8);
      c.lineTo(x + 2.1, y + 2.5);
      stroke(c, GREEN, 0.85);
    }
    oval(c, 0, 7.8, 22, 18.7, PLANET_LIGHT, 1.05, 0, Math.PI, TAU);
    const ribs = lowDetail ? 2 : 2 + tier;
    for (let i = 1; i <= ribs; i++) {
      oval(c, 0, 7.8, 22 * i / (ribs + 1), 18.7, PLANET_TRACE, 0.65, 0, Math.PI, TAU);
    }
    const rows = 2 + Math.floor(tier / 2);
    for (let i = 1; i <= rows; i++) {
      const a = i * Math.PI / (2 * (rows + 1));
      oval(c, 0, 7.8 - 18.7 * sin(a), 22 * cos(a), 1.4 * cos(a), PLANET_TRACE, 0.65);
    }
    oval(c, 0, 7.8, 22, 2.7, PLANET, 0.9);
    line(c, -23.7, 11.5, 23.7, 11.5, FRAME, 0.8);
  }

  function drawAtmosphereTower(c, t, tier, lowDetail) {
    c.beginPath();
    c.moveTo(-5, 10.5);
    c.lineTo(-2.25, -7.4);
    c.lineTo(2.25, -7.4);
    c.lineTo(5, 10.5);
    c.closePath();
    fill(c, WELL);
    stroke(c, PLANET, 1);
    line(c, -8.4, 11.3, 8.4, 11.3, FRAME, 1.1);
    line(c, 0, 9.2, 0, -7.2, PLANET_LIGHT, 0.8);
    for (let i = 0; i < 2 + tier; i++) {
      const y = 8 - i * 2.05;
      const w = 2.25 + (y + 7.4) * 0.15;
      line(c, -w, y, w, y, PLANET_TRACE, 0.72);
    }
    line(c, -3.3, -7.4, 3.3, -7.4, PLANET_LIGHT, 1.1);

    const streams = lowDetail ? 2 : 2 + Math.ceil(tier / 2);
    for (let side = -1; side <= 1; side += 2) {
      const phase = t * 2.7 + side * 0.55;
      for (let i = 0; i < streams; i++) {
        c.beginPath();
        c.moveTo(side * (0.6 + 0.7 * i), -7.9);
        for (let j = 1; j <= 10; j++) {
          const p = j / 10;
          const x = side * (0.6 + 0.7 * i + p * (23 - 1.7 * i));
          const y = -7.9 - (4.4 - 2.05 * i) * sin(Math.PI * p * 0.82)
            + 1.05 * p * sin(9.2 * p - phase - 0.55 * i);
          c.lineTo(x, y);
        }
        stroke(c, i === 0 ? PLANET_LIGHT : PLANET_TRACE, i === 0 ? 0.95 : 0.65);
      }
      if (!lowDetail) {
        const p = cycle(t * 0.73 + side * 0.17);
        const y = -7.9 - 4.4 * sin(Math.PI * p * 0.82) + 1.05 * p * sin(9.2 * p - phase);
        dot(c, side * (0.6 + 23 * p), y, 0.82 * sin(Math.PI * p), PLANET_LIGHT);
      }
    }
  }

  function drawDeepSeaFarm(c, t, tier, lowDetail) {
    const layers = lowDetail ? 3 : 3 + Math.ceil(tier / 2);
    for (let i = 0; i < layers; i++) {
      const y = -9.4 + 18.6 * i / (layers - 1);
      c.beginPath();
      c.moveTo(-23, y);
      c.quadraticCurveTo(0, y + 5.4 - i * 0.35, 23, y);
      stroke(c, i % 2 === 0 ? PLANET_TRACE : FRAME, 0.72);
    }

    const sweep = -Math.PI / 2 + 1.04 * sin(t * 1.8);
    c.beginPath();
    c.moveTo(0, 9.5);
    c.ellipse(0, 9.5, 22.1, 19.8, 0, sweep - 0.18, sweep + 0.18);
    c.closePath();
    fill(c, PLANET_FILL);
    line(c, 0, 9.5, 22.1 * cos(sweep), 9.5 + 19.8 * sin(sweep), BLUE, 0.9);
    for (let i = 1; i <= 2; i++) {
      oval(c, 0, 9.5, 7.2 * i, 6.55 * i, PLANET_TRACE, 0.65, 0, sweep - 0.18, sweep + 0.18);
    }
    diamond(c, 0, 9.5, 2.6, 1.65);
    fill(c, PLANET);

    const fish = 3 + (lowDetail ? Math.floor(tier / 2) : tier);
    for (let i = 0; i < fish; i++) {
      const a = t * (0.88 + 0.04 * (i % 3)) + i * 0.8;
      const x = (17 - 1.6 * (i % 3)) * cos(a);
      const y = -2.2 + 5.1 * sin(a) + 0.55 * (i % 3);
      const heading = sin(a) > 0 ? -1 : 1;
      c.beginPath();
      c.moveTo(x + heading * 2.35, y);
      c.quadraticCurveTo(x, y - 2, x - heading * 1.35, y);
      c.quadraticCurveTo(x, y + 2, x + heading * 2.35, y);
      c.closePath();
      fill(c, i === 0 ? PLANET_LIGHT : PLANET);
      c.beginPath();
      c.moveTo(x - heading * 2.7, y - 0.9);
      c.lineTo(x - heading * 1.35, y);
      c.lineTo(x - heading * 2.7, y + 0.9);
      stroke(c, PLANET, 0.72);
      if (!lowDetail) dot(c, x + 3.4 * cos(a + 0.8), y - 2.25, 0.48, PLANET_LIGHT);
    }
  }

  const NETWORK_LONGITUDES = [-1.08, -0.59, 0.35, 0.92, 0.64, -0.43, -0.9];
  const NETWORK_LATITUDES = [-0.37, 0.54, -0.58, -0.16, 0.5, -0.13, 0.27];

  function drawGlobalMind(c, t, tier, lowDetail) {
    const radius = 11.9;
    oval(c, 0, 0, radius, radius, PLANET, 1.05);
    const turn = 0.24 * sin(t * 0.88);
    const meridians = 2 + (lowDetail ? Math.floor(tier / 2) : tier);
    for (let i = 0; i < meridians; i++) {
      const a = (i + 0.5) * Math.PI / (meridians + 1) + turn;
      oval(c, 0, 0, 0.4 + (radius - 0.4) * Math.abs(cos(a)), radius, PLANET_TRACE, 0.65);
    }
    for (let row = -1; row <= 1; row++) {
      oval(c, 0, row * 5.15, row === 0 ? radius : 10.35, row === 0 ? 3.1 : 2.35, PLANET_TRACE, 0.65);
    }
    line(c, -21, 0, -14, 0, FRAME);
    line(c, 14, 0, 21, 0, FRAME);
    const count = lowDetail ? 4 : 4 + Math.floor((tier + 1) / 2);
    const phase = t * 1.75;
    const active = Math.floor(phase) % count;
    const p = cycle(phase);
    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count;
      const a = NETWORK_LATITUDES[i];
      const b = NETWORK_LATITUDES[next];
      const x1 = radius * cos(a) * sin(NETWORK_LONGITUDES[i] + turn);
      const y1 = radius * sin(a);
      const x2 = radius * cos(b) * sin(NETWORK_LONGITUDES[next] + turn);
      const y2 = radius * sin(b);
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5 - 3.2;
      const on = i === active;
      c.beginPath();
      c.moveTo(x1, y1);
      c.quadraticCurveTo(mx, my, x2, y2);
      stroke(c, on ? BLUE : PLANET_TRACE, on ? 1.15 : 0.65);
      dot(c, x1, y1, on || i === (active + 1) % count ? 1.15 : 0.7,
        on || i === (active + 1) % count ? PLANET_LIGHT : PLANET);
      if (on) {
        const q = 1 - p;
        dot(c, q * q * x1 + 2 * q * p * mx + p * p * x2,
          q * q * y1 + 2 * q * p * my + p * p * y2, 0.9, PLANET_LIGHT);
      }
    }
  }

  function drawCoreDrill(c, t, tier, lowDetail) {
    const strata = 2 + Math.ceil(tier / 2);
    for (let i = 0; i < strata; i++) {
      const y = 1.5 + i * 1.95;
      c.beginPath();
      c.moveTo(-23 + i * 1.75, y);
      c.quadraticCurveTo(-13, y - 4.2, -4, y - 4);
      c.moveTo(4, y - 4);
      c.quadraticCurveTo(13, y - 4.2, 23 - i * 1.75, y);
      stroke(c, i === 0 ? PLANET : (i === strata - 1 ? HEAT : FRAME), i === 0 ? 1.05 : 0.75);
    }
    oval(c, 0, 10.25, 6.3, 2.25, HEAT, 1.1);
    line(c, -6.8, -10.2, 6.8, -10.2, PLANET, 1.15);
    line(c, -5.2, -10.2, -7.2, -4.7, FRAME);
    line(c, 5.2, -10.2, 7.2, -4.7, FRAME);
    const travel = 0.5 - 0.5 * cos(t * 1.65);
    const y = -5.6 + travel * 6.4;
    line(c, 0, -9.7, 0, y, PLANET_LIGHT, 1.4);
    c.beginPath();
    c.moveTo(-3.9, y);
    c.lineTo(3.9, y);
    c.lineTo(0, y + 6);
    c.closePath();
    fill(c, WELL);
    stroke(c, PLANET_LIGHT, 0.95);
    for (let i = 0; i < 3; i++) {
      const p = cycle(t * 4.8 + i / 3);
      const w = 3.9 * (1 - p);
      line(c, -w, y + p * 6, w * 0.84, y + 0.75 + p * 5.25, COPPER, 0.95);
    }
    for (let side = -1; side <= 1; side += 2) {
      const p = cycle(t * 2.5 + side * 0.19);
      line(c, side * 2.35, 9.9, side * (4 + p), 9 - p * (5 + 4 * travel), HEAT, 1.15);
      if (!lowDetail) {
        for (let i = 0; i < tier; i++) {
          const q = cycle(p + i * 0.27);
          dot(c, side * (3 + q * (2.1 + i * 0.35)), 9.1 - 10.2 * q, 0.66 * sin(Math.PI * q), GOLD_LIGHT);
        }
      }
    }
  }

  function drawOrbitalElevator(c, t, tier, lowDetail) {
    c.beginPath();
    c.moveTo(-23.2, 12);
    c.quadraticCurveTo(-10, 6.8, 3, 12);
    stroke(c, PLANET, 0.9);
    line(c, -15, 9.4, -6, 9.4, PLANET_LIGHT, 1.1);
    line(c, -10, 10, 10.5, -10, PLANET_LIGHT, 0.95);
    line(c, -8.6, 10.1, 11.9, -9.9, PLANET_TRACE, 0.65);
    line(c, -0.6, -10.3, 22.4, -10.3, FRAME, 0.75);
    diamond(c, 10.5, -10, 4.3, 2.1);
    fill(c, WELL);
    stroke(c, PLANET, 0.9);
    for (let i = 1; i <= 2 + tier; i++) {
      const q = i / (3 + tier);
      const x = -10 + q * 20.5;
      const y = 10 - q * 20;
      line(c, x + 1.3, y + 1.25, x + 3.3, y + 2.65, FRAME, 0.7);
    }
    const cabins = !lowDetail && tier >= 3 ? 2 : 1;
    for (let i = 0; i < cabins; i++) {
      const p = 0.11 + 0.78 * (0.5 - 0.5 * cos(t * 2 + i * Math.PI));
      const x = -10 + 20.5 * p;
      const y = 10 - 20 * p;
      diamond(c, x, y, 2.65, 2.1);
      fill(c, WELL);
      stroke(c, i === 0 ? GOLD_LIGHT : BLUE, 1.05);
      dot(c, x, y, 0.78, i === 0 ? GOLD_LIGHT : PLANET_LIGHT);
    }
  }

  function drawLunarMine(c, t, tier, lowDetail) {
    c.beginPath();
    c.moveTo(-24, 11.7);
    c.quadraticCurveTo(0, -0.8, 24, 11.7);
    stroke(c, PLANET, 1.05);
    for (let i = 0; i < tier + 2; i++) {
      const x = -19 + 6 * i;
      const y = 7.7 + 0.0075 * x * x;
      const radius = 1.55 + (i * 7 % 4) * 0.43;
      oval(c, x, y, radius, 0.78, FRAME, 0.75);
    }
    const angle = t * 1.55;
    const x = -8.5 + 6.1 * sin(angle);
    const y = 4.5 + 0.0108 * x * x;
    c.beginPath();
    c.moveTo(x - 3.9, y);
    c.lineTo(x - 2.4, y - 3.2);
    c.lineTo(x + 2.1, y - 3.2);
    c.lineTo(x + 3.9, y);
    c.closePath();
    fill(c, WELL);
    stroke(c, PLANET_LIGHT, 0.86);
    line(c, x + 0.4, y - 3.2, x + 2.1, y - 5.5, PLANET, 0.9);
    line(c, x + 2.1, y - 5.5, x + 4.3, y - 4.9, PLANET, 0.9);
    for (let side = -1; side <= 1; side += 2) {
      const wheel = x + 2.5 * side;
      oval(c, wheel, y + 0.85, 1.25, 1.25, PLANET_LIGHT, 0.7);
      const turn = x * 1.15 + side;
      line(c, wheel - 0.92 * cos(turn), y + 0.85 - 0.92 * sin(turn),
        wheel + 0.92 * cos(turn), y + 0.85 + 0.92 * sin(turn), PLANET, 0.63);
    }

    const launches = lowDetail ? 1 : 1 + Math.ceil(tier / 2);
    for (let i = 0; i < launches; i++) {
      const clock = t * 0.8 + i / launches;
      const p = cycle(clock);
      const origin = (Math.floor(clock) - i / launches) / 0.8;
      const startX = -4.2 + 6.1 * sin(origin * 1.55);
      const startY = 0.2 + 0.0108 * (startX - 4.3) ** 2;
      const endX = 20 - i * 1.8;
      const endY = -9.4 + i * 0.85;
      if (i === 0) {
        c.beginPath();
        c.moveTo(startX, startY);
        c.quadraticCurveTo((startX + endX) / 2, (startY + endY) / 2 - 10, endX, endY);
        stroke(c, GOLD_TRACE, 0.66);
      }
      const px = startX + (endX - startX) * p;
      const py = startY + (endY - startY) * p - 20 * p * (1 - p);
      diamond(c, px, py, 1.3, 0.85);
      fill(c, i === 0 ? GOLD_LIGHT : COPPER);
    }
    line(c, 14.3, -9.4, 24, -9.4, FRAME);
    line(c, 20, -11.45, 20, -7.35, PLANET_TRACE);
  }

  const ASTEROID_RADII = [1, 0.82, 1.05, 0.91, 1.08, 0.77, 0.96, 0.78];
  const TRACTOR_X = [23, -15.8, -15.8];
  const TRACTOR_Y = [0, -10.3, 10.3];

  function drawAsteroidCapture(c, t, tier, lowDetail) {
    const pull = cycle(t * 0.53);
    const drift = sin(Math.PI * pull) ** 2 * (1 - pull);
    const x = -11 * drift;
    const y = 5.8 * drift * sin(t * 1.55);
    const angle = t * 1.6;
    oval(c, 0, 0, 12.8, 9.5, PLANET_TRACE, 0.75);
    for (let side = -1; side <= 1; side += 2) {
      line(c, 10.4 * side, 0, 14.7 * side, 0, PLANET_TRACE, 0.65);
      line(c, 0, 8.2 * side, 0, 10.8 * side, PLANET_TRACE, 0.65);
    }
    for (let i = 0; i < 3; i++) {
      const sx = TRACTOR_X[i];
      const sy = TRACTOR_Y[i];
      const reach = 1.1 + drift;
      c.beginPath();
      c.moveTo(sx, sy - 0.85);
      c.lineTo(x, y - reach);
      c.lineTo(x, y + reach);
      c.lineTo(sx, sy + 0.85);
      c.closePath();
      fill(c, PLANET_FILL);
      line(c, sx, sy, x, y, PLANET, 0.85);
      diamond(c, sx, sy, 1.95, 1.35);
      fill(c, PLANET_LIGHT);
      const markers = lowDetail ? 1 : 1 + Math.floor(tier / 2);
      for (let j = 0; j < markers; j++) {
        const q = cycle(t * 1.75 + i * 0.27 + j / markers);
        dot(c, sx + (x - sx) * q, sy + (y - sy) * q, 0.8 * sin(Math.PI * q), PLANET_LIGHT);
      }
    }
    c.beginPath();
    for (let i = 0; i < ASTEROID_RADII.length; i++) {
      const a = angle + i * TAU / ASTEROID_RADII.length;
      const r = ASTEROID_RADII[i] * 7.3;
      if (i === 0) c.moveTo(x + r * cos(a), y + 0.79 * r * sin(a));
      else c.lineTo(x + r * cos(a), y + 0.79 * r * sin(a));
    }
    c.closePath();
    fill(c, WELL);
    stroke(c, PLANET_LIGHT, 1);
    for (let i = 0; i < tier + 1; i++) {
      const a = angle + i * 2.4;
      dot(c, x + 4.2 * cos(a), y + 3.4 * sin(a), 0.62 + 0.12 * (i % 3), i === 0 ? COPPER : PLANET_TRACE);
    }
  }

  function drawPlanetaryShield(c, t, tier, lowDetail) {
    dot(c, 0, 0, 7.4, WELL);
    oval(c, 0, 0, 7.4, 7.4, PLANET, 1);
    oval(c, 0, 0, 7, 2.35, PLANET_TRACE, 0.72, -0.24);
    oval(c, 0, 0, 3.5, 7.05, PLANET_TRACE, 0.72, -0.24);
    const angle = t * 0.92;
    const impact = (0.5 + 0.5 * cos(t * 3.2)) ** 5;
    for (let i = 0; i < 6; i++) {
      const a = angle + i * TAU / 6;
      const b = a + TAU / 6;
      const x = 18.2 * cos(a);
      const y = 10.75 * sin(a);
      const dx = 18.2 * cos(b) - x;
      const dy = 10.75 * sin(b) - y;
      const hit = impact > 0.3 && x + dx * 0.5 > 12;
      line(c, x + dx * 0.073, y + dy * 0.073, x + dx * 0.927, y + dy * 0.927,
        hit ? GOLD_LIGHT : PLANET, hit ? 1.55 : 1.05);
      const subdivisions = lowDetail ? Math.ceil(tier / 2) : tier;
      for (let j = 1; j <= subdivisions; j++) {
        const p = j / (subdivisions + 1);
        const tx = x + dx * p;
        const ty = y + dy * p;
        line(c, tx * 1.055, ty * 1.055, tx * 1.135, ty * 1.135, hit ? COPPER : PLANET_TRACE, 0.65);
      }
    }
    const p = cycle(t * 3.2 / TAU + 0.5);
    const incoming = p < 0.5;
    const distance = Math.abs(2 * p - 1);
    const x = 17.2 + 7 * distance;
    const y = (incoming ? -1 : 1) * (incoming ? 4 : 9) * distance;
    line(c, x, y, x - 2.4, incoming ? y + 1.4 : y - 2.9, incoming ? BLUE : GOLD_LIGHT, 0.85);
    if (impact > 0.26) {
      line(c, 17.2, -3.4 * impact, 17.2, 3.4 * impact, GOLD_LIGHT, 0.9);
      dot(c, 17.2, 0, 1.35 * impact, GOLD_LIGHT);
    }
  }

  function drawGaiaHub(c, t, tier, lowDetail) {
    const radius = 4.3 + 0.6 * sin(t * 2.1);
    dot(c, 0, 0, radius, GREEN);
    oval(c, 0, 0, radius + 1.4, radius + 1.4, PLANET_TRACE, 0.9);
    for (let i = -1; i <= 1; i++) {
      const tau = t * (i === 0 ? -1.2 : 0.82);
      const tilt = i * 0.41 + 0.10 * sin(t * 1.25 + i);
      const ry = 3.6 + 0.92 * cos(t * 1.6 + 2 * i);
      oval(c, 0, 0, 18, ry, PLANET_TRACE, 0.83, tilt);
      oval(c, 0, 0, 18, ry, i === 0 ? PLANET_LIGHT : GREEN, 1.1, tilt, tau, tau + 1.54);
      if (!lowDetail) {
        for (let j = 0; j < tier; j++) {
          const a = tau - (j + 1) * 0.36;
          const x = 18 * cos(a);
          const y = ry * sin(a);
          dot(c, x * cos(tilt) - y * sin(tilt), x * sin(tilt) + y * cos(tilt),
            j === 0 ? 0.84 : 0.54, PLANET_LIGHT);
        }
      }
    }
    for (let sx = -1; sx <= 1; sx += 2) {
      for (let sy = -1; sy <= 1; sy += 2) {
        const x = 23.2 * sx;
        const y = 10.5 * sy;
        c.beginPath();
        c.moveTo(x - 3.7 * sx, y);
        c.lineTo(x, y);
        c.lineTo(x, y - 3 * sy);
        stroke(c, PLANET, 0.85);
        dot(c, x - 2.15 * sx, y - 1.65 * sy, 0.68, PLANET_LIGHT);
        if (tier > 1) line(c, x - 5.2 * sx, y, x - (5.2 + 0.55 * tier) * sx, y, FRAME, 0.72);
      }
    }
  }

  function drawFusion(c, t, tier, lowDetail) {
    oval(c, 0, 0, 20.1, 9.6, COPPER, 1.14, -0.105);
    oval(c, 0, 0, 16.3, 6.9, GOLD_TRACE, 2.15, -0.105);
    oval(c, 0, 0, 12.2, 4.6, COPPER, 0.95, -0.105);
    const tilt = -0.105;
    const ribs = (lowDetail ? 6 : 8) + 2 * tier;
    for (let i = 0; i < ribs; i++) {
      const a = i * TAU / ribs;
      const x = cos(a);
      const y = sin(a);
      line(c, x * 12.2 * cos(tilt) - y * 4.6 * sin(tilt), x * 12.2 * sin(tilt) + y * 4.6 * cos(tilt),
        x * 20.1 * cos(tilt) - y * 9.6 * sin(tilt), x * 20.1 * sin(tilt) + y * 9.6 * cos(tilt), FRAME, 0.72);
    }
    const a = t * 6 - 0.78 * sin(t * 4);
    oval(c, 0, 0, 16.35, 6.95, HEAT, 2.1, tilt, a - 1.77, a);
    oval(c, 0, 0, 16.35, 6.95, GOLD_LIGHT, 1.25, tilt, a - 0.64, a + 0.12);
    const x = 16.35 * cos(a);
    const y = 6.95 * sin(a);
    dot(c, x * cos(tilt) - y * sin(tilt), x * sin(tilt) + y * cos(tilt), 1.04, GOLD_LIGHT);
    const ignition = (0.5 + 0.5 * cos(a)) ** 10;
    if (ignition > 0.17) {
      line(c, 19.1, -1.2 - ignition * 3.7, 19.1, -1.2 + ignition * 3.7, GOLD_LIGHT, 1.15);
      line(c, 19.1 - 3.5 * ignition, -1.2, 19.1 + 3.5 * ignition, -1.2, GOLD_LIGHT, 1.15);
    }
  }

  function drawSolarSails(c, t, tier, lowDetail) {
    const starX = -17.8;
    const starR = 3.3 + 0.34 * sin(t * 3.35);
    dot(c, starX, 0, starR, GOLD_LIGHT);
    oval(c, starX, 0, 5.4, 5.4, GOLD_TRACE, 0.85);
    const winds = lowDetail ? 3 : 3 + tier;
    for (let i = 0; i < winds; i++) {
      const y = (i / (winds - 1) - 0.5) * 21;
      line(c, -12.7, y * 0.37, 24.1, y, GOLD_TRACE, 0.64);
      if (!lowDetail) {
        const p = cycle(t * 0.97 + i * 0.31);
        line(c, -12 + p * 33.8, y * (0.38 + p * 0.58),
          -9.8 + p * 33.8, y * (0.41 + p * 0.58), COPPER, 0.77);
      }
    }
    const columns = tier < 3 ? 2 : 3;
    for (let i = 0; i < columns; i++) {
      const x = -4.4 + 11.4 * i;
      line(c, x, -9, x, 9, FRAME, 0.8);
      for (let row = -1; row <= 1; row += 2) {
        const y = 5.7 * row;
        const trim = 0.5 + 0.5 * sin(t * 1.8 - i * 0.52 + row * 0.62);
        const skew = 1.55 * sin(t * 1.4 + i * 0.44 + row * 0.55);
        const w = 2.6 + 2.4 * trim;
        c.beginPath();
        c.moveTo(x + w, y);
        c.lineTo(x + skew, y + 3.65);
        c.lineTo(x - w, y);
        c.lineTo(x - skew, y - 3.65);
        c.closePath();
        fill(c, WELL);
        stroke(c, trim > 0.61 ? GOLD_LIGHT : COPPER, 0.95);
        line(c, x - skew, y - 3.65, x + skew, y + 3.65, GOLD_TRACE, 0.7);
        if (tier >= 2) line(c, x - w, y, x + w, y, GOLD_TRACE, 0.65);
      }
    }
  }

  const DYSON_INCLINATIONS = [-0.39, 0.37, -0.055, 0.15];

  function drawDysonCloud(c, t, tier, lowDetail) {
    const rings = tier === 5 && !lowDetail ? 4 : 3;
    dot(c, 0, 0, 3.3 + 0.26 * sin(t * 3.15), GOLD_LIGHT);
    oval(c, 0, 0, 5, 5, GOLD_TRACE, 0.78);
    for (let i = 0; i < rings; i++) {
      const rx = 17.6 + i * 1.7;
      const ry = 3.6 + i * 0.91;
      const tilt = DYSON_INCLINATIONS[i] + 0.07 * sin(t * 0.68 + i);
      oval(c, 0, 0, rx, ry, i === 0 ? GOLD_TRACE : FRAME, 0.75, tilt);
      const units = (lowDetail ? 1 : 2) + Math.floor((tier + i - 1) / 2);
      for (let j = 0; j < units; j++) {
        const a = t * (i % 2 === 0 ? 1.25 - i * 0.12 : -1.14) + i + j * TAU / units;
        const u = rx * cos(a);
        const v = ry * sin(a);
        const x = u * cos(tilt) - v * sin(tilt);
        const y = u * sin(tilt) + v * cos(tilt);
        line(c, x - 1.65, y, x + 1.65, y, COPPER, 0.86);
        diamond(c, x, y, 0.88, 0.94);
        fill(c, GOLD_LIGHT);
      }
    }
  }

  function drawAntimatterMine(c, t, tier, lowDetail) {
    for (let side = -1; side <= 1; side += 2) {
      c.beginPath();
      c.moveTo(side * 22, -8.7);
      c.bezierCurveTo(side * 14, -8.7, side * 11, -1.65, side * 2.3, -1.65);
      c.lineTo(side * 2.3, 1.65);
      c.bezierCurveTo(side * 11, 1.65, side * 14, 8.7, side * 22, 8.7);
      stroke(c, COPPER, 1.05);
      oval(c, side * 21.5, 0, 2.9, 8.7, GOLD_TRACE, 0.82);
      const coils = (lowDetail ? 2 : 3) + Math.floor(tier / 2);
      for (let i = 1; i <= coils; i++) {
        const f = i / (coils + 1);
        const x = side * (2.5 + 19 * f);
        oval(c, x, 0, 1.1 + f, 1.5 + 5.7 * f * f, GOLD_TRACE, 0.7);
      }
    }
    const p = cycle(t * 1.95);
    const impact = Math.max(0, 1 - Math.abs(p - 0.83) * 8.8);
    if (p < 0.83) {
      const travel = p / 0.83;
      const gap = 20.2 * (1 - travel ** 1.72);
      line(c, -gap - 3.2, 0, -gap, 0, BLUE, 0.85);
      line(c, gap, 0, gap + 3.2, 0, HEAT, 0.85);
      dot(c, -gap, 0, 1.16, PLANET_LIGHT);
      dot(c, gap, 0, 1.16, GOLD_LIGHT);
    }
    if (impact > 0) {
      const rays = lowDetail ? 4 : 4 + tier * 2;
      dot(c, 0, 0, 1.5 * impact, GOLD_LIGHT);
      for (let i = 0; i < rays; i++) {
        const a = i * TAU / rays + Math.PI / 4;
        const r = (1 - impact) * 3.7;
        const end = r + 5.2 * impact;
        line(c, r * cos(a), r * sin(a), end * cos(a), end * sin(a), i % 2 === 0 ? GOLD_LIGHT : HEAT, 0.83);
      }
    }
  }

  const SHELL_ROWS = [-Math.PI / 2, -0.69, 0, 0.69, Math.PI / 2];

  function drawDysonSphere(c, t, tier, lowDetail) {
    const rx = 12.9;
    const ry = 11.9;
    const aperture = (0.5 + 0.5 * sin(t * 1.75)) ** 2.6;
    for (let side = -1; side <= 1; side += 2) {
      const y = 3.2 * side;
      const reach = 13.6 + 10.3 * aperture;
      c.beginPath();
      c.moveTo(side * 9.7, y);
      c.lineTo(side * reach, y - 2.6 * aperture);
      c.lineTo(side * reach, y + 2.6 * aperture);
      c.closePath();
      fill(c, GOLD_FILL);
      line(c, side * 10, y, side * reach, y, GOLD_TRACE, 0.7 + aperture * 0.55);
    }

    c.beginPath();
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < SHELL_ROWS.length; i++) {
        const lat = SHELL_ROWS[side < 0 ? i : SHELL_ROWS.length - 1 - i];
        const x = side * rx * cos(lat);
        const y = ry * sin(lat);
        if (side < 0 && i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    c.closePath();
    fill(c, WELL);
    stroke(c, COPPER, 1.06);

    const facets = (lowDetail ? 5 : 7) + tier;
    const step = TAU / facets;
    const turn = t * 0.49;
    for (let i = 0; i < facets; i++) {
      const lon = i * step + turn;
      if (cos(lon) < 0) continue;
      c.beginPath();
      c.moveTo(0, -ry);
      for (let row = 1; row < SHELL_ROWS.length; row++) {
        const lat = SHELL_ROWS[row];
        c.lineTo(rx * cos(lat) * sin(lon), ry * sin(lat));
      }
      stroke(c, GOLD_TRACE, 0.72);
      if (!lowDetail && cos(lon + step) >= 0) {
        for (let row = 1; row < SHELL_ROWS.length - 2; row++) {
          const lat = SHELL_ROWS[row];
          const next = SHELL_ROWS[row + 1];
          line(c, rx * cos(lat) * sin(lon), ry * sin(lat),
            rx * cos(next) * sin(lon + step), ry * sin(next), FRAME, 0.65);
        }
      }
    }
    for (let i = 1; i < SHELL_ROWS.length - 1; i++) {
      const lat = SHELL_ROWS[i];
      const x = rx * cos(lat);
      const y = ry * sin(lat);
      c.beginPath();
      c.moveTo(-x, y);
      c.lineTo(-x * 0.54, y + 1.5);
      c.lineTo(x * 0.54, y + 1.5);
      c.lineTo(x, y);
      stroke(c, GOLD_TRACE, 0.76);
    }
    for (let side = -1; side <= 1; side += 2) {
      const x = 8.25 * side;
      const y = 3.2 * side;
      diamond(c, x, y, 3.65, 0.18 + 1.58 * aperture);
      fill(c, WELL);
      stroke(c, aperture > 0.2 ? GOLD_LIGHT : GOLD_TRACE, 0.66);
      if (aperture > 0.3) line(c, x, y, side * (12 + 5 * aperture), y, COPPER, 0.85);
    }
  }

  function drawStellarEngine(c, t, tier, lowDetail) {
    const throttle = 0.5 + 0.5 * sin(t * 2);
    const x = -6.5 - 3.2 * throttle;
    for (let i = 0; i <= tier; i++) {
      const p = cycle(t * 0.78 + i / (tier + 1));
      const start = x + 6.8 + p * 21.4;
      const y = 7.2 - i * 2.28;
      line(c, start, y, Math.min(24.3, start + 2.8 + 2.1 * throttle), y,
        i % 2 === 0 ? GOLD_TRACE : FRAME, 0.68);
    }
    const radius = 4.6 + 0.36 * sin(t * 3.8);
    dot(c, x, 0, radius, GOLD_LIGHT);
    oval(c, x, 0, 6.75, 6.75, GOLD_TRACE, 0.85);
    const reflector = x + 3.4;
    oval(c, reflector, 0, 14, 13.4, COPPER, 1.35, 0, -0.87, 0.87);
    oval(c, reflector - 1.8, 0, 13.3, 12, GOLD_LIGHT, 0.85, 0, -0.78, 0.78);
    for (let side = -1; side <= 1; side += 2) {
      line(c, x + radius * 0.64, side * radius * 0.7, reflector + 9.5, side * 8.7, GOLD_TRACE, 0.76);
      line(c, reflector + 9.5, side * 8.7, reflector + 14, 0, GOLD_TRACE, 0.76);
    }
    const nozzle = reflector + 14;
    const tip = 20 + 4.1 * throttle;
    c.beginPath();
    c.moveTo(nozzle, -1.8);
    c.lineTo(tip, -2.7 - 2.3 * throttle);
    c.lineTo(tip - 2.2, 0);
    c.lineTo(tip, 2.7 + 2.3 * throttle);
    c.lineTo(nozzle, 1.8);
    c.closePath();
    fill(c, GOLD_FILL);
    line(c, nozzle, 0, tip, 0, HEAT, 1.3);
    line(c, nozzle, 0, nozzle + (tip - nozzle) * 0.44, 0, GOLD_LIGHT, 0.9);
    if (!lowDetail) {
      const p = cycle(t * 3.2);
      dot(c, nozzle + (tip - nozzle) * p, 0, sin(Math.PI * p), GOLD_LIGHT);
    }
  }

  function warpOutline(c, front, rear, height, color, width, steps) {
    c.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = i * TAU / steps;
      const projection = cos(a);
      const x = projection * (projection > 0 ? front : rear);
      const y = sin(a) * height * (1 - 0.13 * projection);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
    stroke(c, color, width);
  }

  function drawWarpEngine(c, t, tier, lowDetail) {
    const flex = 0.5 + 0.5 * sin(t * 2.3);
    const steps = lowDetail ? 16 : 26;
    warpOutline(c, 13.3 - flex * 1.4, 21.9 + flex * 2.2, 11.2, COPPER, 1, steps);
    const waves = (lowDetail ? 2 : 3) + Math.floor(tier / 2);
    for (let i = 0; i < waves; i++) {
      const p = cycle(t * 0.87 + i / waves);
      warpOutline(c, 7.65 + p * (4.6 - flex), 7.65 + p * (13.4 + flex * 3), 3.95 + 6.75 * p,
        p > 0.15 && p < 0.79 ? GOLD_TRACE : GOLD_FILL, 0.6 + 0.45 * sin(Math.PI * p), steps);
    }
    const x = 1.7 + 0.65 * sin(t * 2.3);
    diamond(c, x, 0, 6.4, 3.25);
    fill(c, WELL);
    stroke(c, GOLD_LIGHT, 1);
    line(c, x - 3.3, 0, x + 5, 0, COPPER, 0.83);
    line(c, x - 11.8 - 2 * flex, 0, x - 6.4, 0, BLUE, 0.78);
    if (!lowDetail) {
      for (let i = 0; i < tier; i++) {
        const p = cycle(t * 1.45 + i / tier);
        line(c, 14.7 + p * 8.3, -6.4 + i * 3.2, 16.2 + p * 8.3, -6.4 + i * 3.2, GOLD_TRACE, 0.7);
      }
    }
  }

  function drawStargate(c, t, tier, lowDetail) {
    const spin = t * 3.35;
    const tilt = -0.14;
    c.beginPath();
    c.ellipse(0, 0, 17.7, 11.8, tilt, 0, TAU);
    fill(c, WELL);
    stroke(c, GOLD_TRACE, 1);
    oval(c, 0, 0, 13.3, 9.2, GOLD_TRACE, 0.85, -tilt);
    for (let i = 0; i < 4; i++) {
      const a = spin + i * TAU / 4;
      const b = -spin * 1.23 + i * TAU / 4;
      oval(c, 0, 0, 17.7, 11.8, i === 0 ? GOLD_LIGHT : COPPER, 1.35, tilt, a, a + 0.75);
      oval(c, 0, 0, 13.3, 9.2, i === 0 ? GOLD_LIGHT : COPPER, 1.1, -tilt, b, b + 0.68);
    }
    const open = 0.78 + 0.22 * sin(t * 1.97);
    const pulses = (lowDetail ? 2 : 3) + Math.floor(tier / 2);
    for (let i = 0; i < pulses; i++) {
      const p = cycle(t * 1.72 + i / pulses);
      const size = (0.14 + p * 0.86) * open;
      diamond(c, 0, 0, 11.45 * size, 7.75 * size);
      stroke(c, p < 0.72 ? GOLD_LIGHT : GOLD_TRACE, 0.62 + 0.45 * sin(Math.PI * p));
    }
    for (let side = -1; side <= 1; side += 2) {
      const x = 22.15 * side;
      c.beginPath();
      c.moveTo(x - 2.5 * side, -7.4);
      c.lineTo(x, -5.1);
      c.lineTo(x, 5.1);
      c.lineTo(x - 2.5 * side, 7.4);
      stroke(c, FRAME, 0.85);
      dot(c, x, 0, 0.8, COPPER);
    }
  }

  function fleetShip(c, x, y, size, thrust, tier, lowDetail) {
    const exhaust = x - size * 0.76;
    line(c, exhaust - 2.45 - 2.8 * thrust, y, exhaust, y, HEAT, size > 4 ? 1.3 : 0.85);
    if (!lowDetail && tier >= 2) {
      for (let side = -1; side <= 1; side += 2) {
        line(c, exhaust - 1.8 - 2.15 * thrust, y + size * 0.21 * side,
          exhaust + 0.7, y + size * 0.21 * side, GOLD_TRACE, 0.68);
      }
    }
    c.beginPath();
    c.moveTo(x + size, y);
    c.lineTo(x - size * 0.74, y - size * 0.44);
    c.lineTo(x - size * 0.41, y);
    c.lineTo(x - size * 0.74, y + size * 0.44);
    c.closePath();
    fill(c, WELL);
    stroke(c, size > 4 ? GOLD_LIGHT : COPPER, 0.92);
    line(c, x, y, x + size * 0.53, y, GOLD_LIGHT, 0.67);
  }

  function drawColonialFleet(c, t, tier, lowDetail) {
    const thrust = 0.5 + 0.5 * sin(t * 5.4);
    const travel = 2.2 * sin(t * 1.65);
    const y = 0.47 * sin(t * 1.05);
    line(c, -23.8, y, 23.7, y, FRAME, 0.65);
    const wings = 1 + Math.floor(tier / 2);
    for (let i = wings - 1; i >= 0; i--) {
      const x = 7.9 - i * 7.2 + travel;
      const spread = 4 + i * 3.2;
      fleetShip(c, x, y - spread, 3.6 - i * 0.27, thrust, tier, lowDetail);
      fleetShip(c, x, y + spread, 3.6 - i * 0.27, thrust, tier, lowDetail);
    }
    fleetShip(c, 15.2 + travel, y, 5.1, thrust, tier, lowDetail);
  }

  function drawNeutronForge(c, t, tier, lowDetail) {
    const sweep = sin(t * 2.9);
    const beat = (0.5 + 0.5 * cos(t * 9)) ** 2;
    const tipY = -8.2 + 3 * sweep;
    for (let side = -1; side <= 1; side += 2) {
      const x = 21.7 * side;
      const y = tipY * side;
      const neckX = 3.8 * side;
      const neckY = tipY * 0.2 * side;
      const width = 0.88 + 1.05 * beat;
      c.beginPath();
      c.moveTo(neckX, neckY);
      c.lineTo(x, y - width);
      c.lineTo(x, y + width);
      c.closePath();
      fill(c, GOLD_FILL);
      line(c, neckX, neckY, x, y, beat > 0.42 ? GOLD_LIGHT : COPPER, 0.9 + 0.42 * beat);
      const pulses = lowDetail ? 1 : tier + 1;
      for (let i = 0; i < pulses; i++) {
        const p = cycle(t * 3.95 + i / pulses);
        const px = neckX + (x - neckX) * p;
        const py = neckY + (y - neckY) * p;
        line(c, px - side * 1.3, py - side * 1.1, px + side * 1.3, py + side * 1.1,
          i === 0 ? GOLD_LIGHT : GOLD_TRACE, 0.68);
      }
    }
    dot(c, 0, 0, 5.65, WELL);
    oval(c, 0, 0, 5.65, 5.65, GOLD_LIGHT, 1.05);
    const tilt = 0.31 + 0.32 * sweep;
    oval(c, 0, 0, 5.2, 2.3, COPPER, 0.85, tilt);
    const stripes = 1 + Math.ceil(tier / 2);
    for (let i = 0; i < stripes; i++) {
      const x = sin(t * 8.3 + i * TAU / stripes);
      oval(c, 0, 0, 0.28 + 4.7 * Math.abs(x), 5.2, x > 0.63 ? GOLD_LIGHT : GOLD_TRACE, 0.65, tilt);
    }
    dot(c, 0, 0, 1.22 + 0.47 * beat, GOLD_LIGHT);
  }

  function drawBlackHole(c, t, tier, lowDetail) {
    const tilt = -0.25;
    const rings = (lowDetail ? 2 : 3) + Math.floor(tier / 2);
    for (let i = 0; i < rings; i++) {
      const q = i / (rings - 1);
      const rx = 8.1 + 15.7 * q;
      const ry = 2.2 + 2.65 * q;
      oval(c, 0, 0, rx, ry, GOLD_TRACE, 0.8, tilt);
      const a = t * (9.1 - 4.5 * q) + i * 1.4;
      oval(c, 0, 0, rx, ry, i % 2 === 0 ? HEAT : GOLD_LIGHT, 1.03, tilt, a - 0.9, a + 0.48);
    }
    if (!lowDetail) {
      const particles = 3 + tier;
      for (let i = 0; i < particles; i++) {
        const p = cycle(t * 0.93 + i / particles);
        const a = t * 5.8 + i * 2.39 + p * p * 6.1;
        const x = (22.9 - 15.9 * p) * cos(a);
        const y = (4.7 - 2.2 * p) * sin(a);
        dot(c, x * cos(tilt) - y * sin(tilt), x * sin(tilt) + y * cos(tilt),
          0.75 * sin(Math.PI * p), GOLD_LIGHT);
      }
    }
    for (let side = -1; side <= 1; side += 2) {
      const p = cycle(t * 3.65 + side * 0.21);
      const jetY = (10.5 + 1.85 * sin(Math.PI * p)) * side;
      c.beginPath();
      c.moveTo(0, 4.6 * side);
      c.lineTo(-1.55, jetY);
      c.lineTo(1.55, jetY);
      c.closePath();
      fill(c, PLANET_FILL);
      line(c, 0, 5.5 * side, 0, jetY, BLUE, 0.98);
      line(c, 0, (6 + 4.15 * p) * side, 0, (7.55 + 4.6 * p) * side, GOLD_LIGHT, 0.75);
    }
    dot(c, 0, 0, 5.55, '#000000');
    oval(c, 0, 0, 5.55, 5.55, GOLD_LIGHT, 0.95);
  }

  function drawGalacticCouncil(c, t, tier, lowDetail) {
    const turn = t * 0.37;
    const arms = lowDetail || tier < 3 ? 3 : 4;
    const stars = (lowDetail ? 7 : 10) + tier;
    for (let i = 0; i < arms; i++) {
      for (let j = 0; j < stars; j++) {
        const p = j / (stars - 1);
        const a = turn + i * TAU / arms + p * 2.55;
        const r = 7 + p * 16;
        const x = r * cos(a);
        const y = 0.49 * r * sin(a);
        dot(c, x, y, (0.91 - p * 0.42) * (j % 3 === 0 ? 1.12 : 0.8),
          j % 3 === 0 ? GOLD_LIGHT : GOLD_TRACE);
        if (!lowDetail && j % 2 === 0) {
          dot(c, (r + 0.8) * cos(a + 0.18), 0.49 * (r + 0.8) * sin(a + 0.18),
            0.44, j % 4 === 0 ? PLANET : COPPER);
        }
      }
    }
    dot(c, 0, 0, 5.8, WELL);
    oval(c, 0, 0, 8.65, 8.65, GOLD_TRACE, 0.75);
    oval(c, 0, 0, 4.95, 4.95, COPPER, 0.78);
    const seats = (lowDetail ? 7 : 9) + tier;
    const vote = Math.floor(t * 2.25) % seats;
    for (let i = 0; i < seats; i++) {
      const a = i * TAU / seats - Math.PI / 2;
      const lit = i === vote || i === (vote + seats - 1) % seats;
      line(c, 6.01 * cos(a), 6.01 * sin(a), 7.5 * cos(a), 7.5 * sin(a),
        lit ? GOLD_LIGHT : COPPER, lit ? 1.2 : 0.8);
    }
    diamond(c, 0, 0, 3.3, 2.25);
    fill(c, GOLD_FILL);
    stroke(c, GOLD_LIGHT, 0.9);
    dot(c, 0, 0, 0.88, GOLD_LIGHT);
  }

  // Draw in tile-local coordinates and preserve the render pass's canvas state.
  function atTile(draw) {
    return function drawBlock(c, cx, cy, t, tier, meta, lowDetail, info) {
      c.save();
      try {
        c.translate(cx, cy);
        c.lineJoin = 'round';
        c.lineCap = 'round';
        draw(c, t, tier, lowDetail, info);
      } finally {
        c.restore();
      }
    };
  }

  const HB = global.HB;
  HB.TileVFX.registerDrawers({
    civ_l1: atTile(drawCivilization),
    b043: atTile(drawSequencer),
    b044: atTile(drawIncubator),
    b045: atTile(drawEcoDome),
    b046: atTile(drawAtmosphereTower),
    b047: atTile(drawDeepSeaFarm),
    b048: atTile(drawGlobalMind),
    b049: atTile(drawCoreDrill),
    b050: atTile(drawOrbitalElevator),
    b051: atTile(drawLunarMine),
    b052: atTile(drawAsteroidCapture),
    b053: atTile(drawPlanetaryShield),
    b054: atTile(drawGaiaHub),
    b055: atTile(drawFusion),
    b056: atTile(drawSolarSails),
    b057: atTile(drawDysonCloud),
    b058: atTile(drawAntimatterMine),
    b059: atTile(drawDysonSphere),
    b060: atTile(drawStellarEngine),
    b061: atTile(drawWarpEngine),
    b062: atTile(drawStargate),
    b063: atTile(drawColonialFleet),
    b064: atTile(drawNeutronForge),
    b065: atTile(drawBlackHole),
    b066: atTile(drawGalacticCouncil)
  });
})(typeof window !== 'undefined' ? window : globalThis);
