// Harbor props and markers: beacons, the EXIT buoy and its label, NEXT ring,
// tide gates, ferry bridge, bronze mirrors, pickups, anchor ward and flare FX.
import { gateOpenAt } from './solver.js';
import { UI_FONT } from './theme.js';
import { ANCHOR_RADIUS, FLARE_RADIUS } from './world.js';
import { routeInfo } from './render-board.js';
import { GOLD, WARM, glowCircle, roundRect, text } from './render-shared.js';

export function drawBeacon(R, x, y, lit, X, Y, c, now, reduceFlicker) {
  const px = X(x + 0.5);
  const py = Y(y + 0.5);
  R.ctx.fillStyle = '#4a3826';
  R.ctx.beginPath();
  R.ctx.ellipse(px, py + c * 0.22, c * 0.3, c * 0.14, 0, 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.strokeStyle = '#2e2114';
  R.ctx.lineWidth = Math.max(1.5, c * 0.05);
  R.ctx.beginPath();
  R.ctx.moveTo(px, py + c * 0.22);
  R.ctx.lineTo(px, py - c * 0.18);
  R.ctx.stroke();
  if (lit) {
    const flick = reduceFlicker ? 1 : 0.9 + 0.1 * Math.sin(now * 7 + x * 3 + y);
    // Light column: a lit beacon is a vertical exclamation over the harbor.
    const col = R.ctx.createLinearGradient(px, py - c * 1.5, px, py);
    col.addColorStop(0, 'rgba(255,205,105,0)');
    col.addColorStop(1, `rgba(255,205,105,${0.34 * flick})`);
    R.ctx.fillStyle = col;
    R.ctx.beginPath();
    R.ctx.moveTo(px - c * 0.07, py - c * 0.24);
    R.ctx.lineTo(px - c * 0.2, py - c * 1.5);
    R.ctx.lineTo(px + c * 0.2, py - c * 1.5);
    R.ctx.lineTo(px + c * 0.07, py - c * 0.24);
    R.ctx.closePath();
    R.ctx.fill();
    glowCircle(R, px, py - c * 0.24, c * 0.95, 'rgba(255,196,96,0.85)', 0.46 * flick);
    R.ctx.fillStyle = '#fff0c0';
    R.ctx.beginPath();
    R.ctx.arc(px, py - c * 0.24, c * 0.13, 0, Math.PI * 2);
    R.ctx.fill();
    R.ctx.strokeStyle = '#e8b34b';
    R.ctx.lineWidth = 1.8;
    R.ctx.beginPath();
    R.ctx.arc(px, py - c * 0.24, c * 0.19, 0, Math.PI * 2);
    R.ctx.stroke();
  } else {
    R.ctx.strokeStyle = 'rgba(255,190,90,0.75)';
    R.ctx.lineWidth = 1.8;
    R.ctx.beginPath();
    R.ctx.arc(px, py - c * 0.24, c * 0.17, 0, Math.PI * 2);
    R.ctx.stroke();
    R.ctx.fillStyle = '#8a97a3';
    R.ctx.beginPath();
    R.ctx.arc(px, py - c * 0.24, c * 0.1, 0, Math.PI * 2);
    R.ctx.fill();
  }
  R.ctx.fillStyle = lit ? GOLD : '#77828c';
  R.ctx.beginPath();
  R.ctx.arc(px, py - c * 0.02, c * 0.07, 0, Math.PI * 2);
  R.ctx.fill();
}

export function drawExit(R, state, X, Y, c, now, reduceFlicker) {
  const e = state.level.exit;
  const px = X(e.x + 0.5);
  const py = Y(e.y + 0.5);
  const active = state.exitActive;
  if (active) {
    const pulse = reduceFlicker ? 1 : 0.85 + 0.15 * Math.sin(now * 3.2);
    glowCircle(R, px, py, c * 1.15, 'rgba(255,200,90,0.9)', 0.32 * pulse);
    R.ctx.strokeStyle = `rgba(255,214,120,${0.85 * pulse})`;
    R.ctx.lineWidth = 2.5;
    R.ctx.beginPath();
    R.ctx.arc(px, py, c * 0.42, 0, Math.PI * 2);
    R.ctx.stroke();
  } else {
    R.ctx.strokeStyle = 'rgba(150,170,185,0.55)';
    R.ctx.setLineDash([4, 4]);
    R.ctx.lineWidth = 1.6;
    R.ctx.beginPath();
    R.ctx.arc(px, py, c * 0.4, 0, Math.PI * 2);
    R.ctx.stroke();
    R.ctx.setLineDash([]);
  }
  // Moored buoy with flag.
  R.ctx.fillStyle = active ? '#8a6238' : '#54606a';
  R.ctx.beginPath();
  R.ctx.ellipse(px, py + c * 0.16, c * 0.3, c * 0.15, 0, 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.strokeStyle = '#2c3842';
  R.ctx.lineWidth = Math.max(1.5, c * 0.05);
  R.ctx.beginPath();
  R.ctx.moveTo(px, py + c * 0.16);
  R.ctx.lineTo(px, py - c * 0.34);
  R.ctx.stroke();
  R.ctx.fillStyle = active ? GOLD : '#7d8a94';
  R.ctx.beginPath();
  R.ctx.moveTo(px, py - c * 0.34);
  R.ctx.lineTo(px + c * 0.3, py - c * 0.24);
  R.ctx.lineTo(px, py - c * 0.14);
  R.ctx.closePath();
  R.ctx.fill();
}

// Next-objective marker: a breathing gold ring + step count on the nearest unlit
// beacon (or the brass key), so the decision target reads without opening the rail.
export function drawNextMarker(R, state, X, Y, c, now, reduceFlicker, rect) {
  if (state.exitActive) return;
  const info = routeInfo(R, state);
  if (!info.target) return;
  const px = X(info.target.x + 0.5);
  const py = Y(info.target.y + 0.5);
  const pulse = reduceFlicker ? 1 : 0.86 + 0.14 * Math.sin(now * 3.6);
  glowCircle(R, px, py, c * 1.05, 'rgba(255,205,105,0.9)', 0.30 * pulse);
  R.ctx.strokeStyle = `rgba(255,214,120,${0.95 * pulse})`;
  R.ctx.lineWidth = 2.6;
  R.ctx.beginPath();
  R.ctx.arc(px, py, c * 0.52 * pulse, 0, Math.PI * 2);
  R.ctx.stroke();
  R.ctx.strokeStyle = 'rgba(255,240,200,0.55)';
  R.ctx.lineWidth = 1.4;
  R.ctx.beginPath();
  R.ctx.arc(px, py, c * 0.68 * pulse, now * 0.9, now * 0.9 + Math.PI * 1.35);
  R.ctx.stroke();
  const steps = info.distBeacon;
  if (steps !== null && steps !== undefined) {
    const label = `NEXT ${steps}`;
    const ly = Math.max(rect.oy + 13, py - c * 0.95);
    R.ctx.font = `800 12px ${UI_FONT}`;
    const w = R.ctx.measureText(label).width + 16;
    roundRect(R, px - w / 2, ly - 11, w, 22, 11);
    R.ctx.fillStyle = 'rgba(58,38,8,0.92)';
    R.ctx.fill();
    R.ctx.strokeStyle = 'rgba(255,217,138,0.85)';
    R.ctx.lineWidth = 1.3;
    R.ctx.stroke();
    text(R, label, px, ly + 1, 12, '#ffd98a', 'center', 800);
  }
}

// Permanent EXIT marker, drawn above the fog so the goal is findable from the first frame:
// unexplored = dim pill, explored but locked = grey pill with a padlock, awake = glowing gold/green.
// Static when reduceFlicker is on; otherwise only a gentle breathing glow (never a flash).
export function drawExitMarker(R, state, X, Y, c, now, reduceFlicker, rect) {
  const e = state.level.exit;
  const px = X(e.x + 0.5);
  const py = Y(e.y + 0.5);
  const active = state.exitActive;
  const idx = e.y * state.level.w + e.x;
  const lit = state.litCells?.has(`${e.x},${e.y}`) ?? false;
  const explored = !!state.explored?.[idx] || lit || (state.fog?.[idx] ?? 1) < 0.55;
  const size = Math.max(13, Math.min(22, c * 0.56));
  const label = 'EXIT';
  R.ctx.font = `800 ${size}px ${UI_FONT}`;
  const textW = R.ctx.measureText(label).width;
  const lockW = active ? 0 : size * 0.95;
  const padX = size * 0.62;
  const w = textW + lockW + padX * 2;
  const h = size * 1.55;
  let lx = Math.max(rect.ox + w / 2 + 4, Math.min(rect.ox + rect.wpx - w / 2 - 4, px));
  let ly = Math.max(rect.oy + h / 2 + 4, Math.min(rect.oy + rect.hpx - h / 2 - 4, py - c * 1.05));
  const pulse = reduceFlicker ? 1 : 0.92 + 0.08 * Math.sin(now * 2.4);
  R.ctx.save();
  if (active) {
    R.ctx.shadowColor = 'rgba(255,205,90,0.9)';
    R.ctx.shadowBlur = reduceFlicker ? 0 : 12 * pulse;
  }
  roundRect(R, lx - w / 2, ly - h / 2, w, h, h / 2);
  R.ctx.globalAlpha = active ? 0.97 : explored ? 0.94 : 0.88;
  R.ctx.fillStyle = active ? 'rgba(30,44,18,0.95)' : explored ? 'rgba(58,38,8,0.92)' : 'rgba(46,32,10,0.9)';
  R.ctx.fill();
  R.ctx.shadowBlur = 0;
  R.ctx.strokeStyle = active ? '#9fe870' : explored ? '#ffd98a' : 'rgba(232,179,75,0.8)';
  R.ctx.lineWidth = active ? 2.2 : 1.8;
  R.ctx.stroke();
  // Pointer down toward the buoy.
  R.ctx.beginPath();
  R.ctx.moveTo(lx - 5, ly + h / 2 - 1);
  R.ctx.lineTo(lx + 5, ly + h / 2 - 1);
  R.ctx.lineTo(lx, ly + h / 2 + 6);
  R.ctx.closePath();
  R.ctx.fillStyle = active ? '#9fe870' : 'rgba(255,217,138,0.9)';
  R.ctx.fill();
  // Padlock when the exit has not woken yet.
  if (!active) {
    const kx = lx - w / 2 + padX + size * 0.28;
    const ky = ly;
    R.ctx.strokeStyle = explored ? '#c8d6e2' : 'rgba(180,198,212,0.85)';
    R.ctx.lineWidth = 1.6;
    R.ctx.beginPath();
    R.ctx.arc(kx, ky - size * 0.08, size * 0.26, Math.PI, 0);
    R.ctx.stroke();
    R.ctx.fillStyle = explored ? '#c8d6e2' : 'rgba(180,198,212,0.85)';
    roundRect(R, kx - size * 0.36, ky - size * 0.1, size * 0.72, size * 0.58, 2);
    R.ctx.fill();
    R.ctx.fillStyle = 'rgba(9,17,25,0.9)';
    R.ctx.beginPath();
    R.ctx.arc(kx, ky + size * 0.14, size * 0.1, 0, Math.PI * 2);
    R.ctx.fill();
  }
  R.ctx.globalAlpha = active ? 1 : explored ? 1 : 0.92;
  R.ctx.font = `800 ${size}px ${UI_FONT}`;
  R.ctx.textAlign = 'center';
  R.ctx.textBaseline = 'middle';
  R.ctx.fillStyle = active ? '#ffe29a' : '#ffd98a';
  R.ctx.fillText(label, lx + lockW / 2, ly + 1);
  R.ctx.restore();
}

export function drawOilCan(R, x, y, X, Y, c, now) {
  const px = X(x + 0.5);
  const py = Y(y + 0.5);
  const bob = Math.sin(now * 1.8 + x + y) * c * 0.03;
  R.ctx.fillStyle = '#7a5a24';
  roundRect(R, px - c * 0.16, py - c * 0.18 + bob, c * 0.32, c * 0.38, c * 0.06);
  R.ctx.fill();
  R.ctx.fillStyle = '#a87f33';
  R.ctx.fillRect(px - c * 0.16, py - c * 0.18 + bob, c * 0.32, c * 0.1);
  R.ctx.strokeStyle = '#4a3712';
  R.ctx.lineWidth = 1.4;
  R.ctx.beginPath();
  R.ctx.moveTo(px + c * 0.08, py - c * 0.18 + bob);
  R.ctx.quadraticCurveTo(px + c * 0.26, py - c * 0.3 + bob, px + c * 0.2, py - c * 0.38 + bob);
  R.ctx.stroke();
  glowCircle(R, px, py + bob, c * 0.5, 'rgba(255,190,90,0.8)', 0.12);
}

export function gateOpenAmount(R, gate, t) {
  const period = gate.period;
  const openDur = period * (gate.openFraction ?? 0.55);
  const phase = (((t + gate.offset) % period) + period) % period;
  if (phase < openDur) return Math.min(1, phase / 0.6);
  return Math.max(0, 1 - (phase - openDur) / 0.6);
}

export function drawGate(R, state, gate, X, Y, c, now, reduceFlicker) {
  const px = X(gate.x);
  const py = Y(gate.y);
  const openAmt = gateOpenAmount(R, gate, state.t);
  const open = gateOpenAt(gate, state.t);
  // Posts.
  R.ctx.fillStyle = '#3d2f1e';
  R.ctx.fillRect(px - c * 0.04, py, c * 0.14, c);
  R.ctx.fillRect(px + c * 0.9, py, c * 0.14, c);
  // Sluice planks slide up as the gate opens.
  R.ctx.save();
  R.ctx.beginPath();
  R.ctx.rect(px + c * 0.06, py, c * 0.88, c);
  R.ctx.clip();
  for (let i = 0; i < 3; i++) {
    const yy = py + c * (0.12 + i * 0.3) - openAmt * c * 0.85;
    R.ctx.fillStyle = '#6b5133';
    R.ctx.fillRect(px + c * 0.06, yy, c * 0.88, c * 0.2);
    R.ctx.fillStyle = 'rgba(0,0,0,0.3)';
    R.ctx.fillRect(px + c * 0.06, yy + c * 0.17, c * 0.88, c * 0.03);
  }
  R.ctx.restore();
  // Countdown ring: time to the next toggle.
  const period = gate.period;
  const openDur = period * (gate.openFraction ?? 0.55);
  const phase = (((state.t + gate.offset) % period) + period) % period;
  const toToggle = open ? openDur - phase : period - phase;
  const total = open ? openDur : period - openDur;
  const frac = Math.max(0, Math.min(1, toToggle / total));
  const urgent = toToggle < 1.6;
  R.ctx.strokeStyle = urgent && !reduceFlicker ? (Math.sin(now * 10) > 0 ? '#ff9a6a' : '#ffd98a') : urgent ? '#ff9a6a' : 'rgba(255,217,138,0.85)';
  R.ctx.lineWidth = 2;
  R.ctx.beginPath();
  R.ctx.arc(px + c * 0.5, py + c * 0.5, c * 0.34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
  R.ctx.stroke();
  // Water streaks under an open gate.
  if (openAmt > 0.3) {
    R.ctx.strokeStyle = `rgba(150,200,225,${0.35 * openAmt})`;
    R.ctx.lineWidth = 1.4;
    R.ctx.beginPath();
    R.ctx.moveTo(px + c * 0.2, py + c * 0.85);
    R.ctx.bezierCurveTo(px + c * 0.4, py + c * 0.7, px + c * 0.6, py + c * 1.0, px + c * 0.8, py + c * 0.85);
    R.ctx.stroke();
  }
}

export function drawBridge(R, state, X, Y, c, now) {
  const bridge = state.level.bridge;
  if (!bridge) return;
  const n = bridge.cells.length;
  const cycle = Math.max(1, 2 * (n - 1));
  const k = (state.t / bridge.stepDur) % cycle;
  const idxFloat = k < n ? k : cycle - k;
  const i0 = Math.floor(idxFloat);
  const i1 = Math.min(n - 1, i0 + 1);
  const f = idxFloat - i0;
  const smooth = f * f * (3 - 2 * f);
  const a = bridge.cells[i0];
  const b = bridge.cells[i1];
  const cx = a.x + (b.x - a.x) * smooth;
  const cy = a.y + (b.y - a.y) * smooth;
  const px = X(cx);
  const py = Y(cy);
  R.ctx.fillStyle = '#5d4630';
  roundRect(R, px, py + c * 0.12, c, c * 0.76, c * 0.08);
  R.ctx.fill();
  R.ctx.strokeStyle = '#33241280';
  R.ctx.lineWidth = 1.2;
  for (let i = 1; i < 4; i++) {
    R.ctx.beginPath();
    R.ctx.moveTo(px + (c * i) / 4, py + c * 0.16);
    R.ctx.lineTo(px + (c * i) / 4, py + c * 0.84);
    R.ctx.stroke();
  }
  R.ctx.fillStyle = '#8a6238';
  R.ctx.fillRect(px, py + c * 0.12, c, c * 0.1);
  glowCircle(R, px + c * 0.85, py + c * 0.25, c * 0.4, 'rgba(255,190,90,0.85)', 0.22);
  R.ctx.fillStyle = WARM;
  R.ctx.beginPath();
  R.ctx.arc(px + c * 0.85, py + c * 0.25, c * 0.06, 0, Math.PI * 2);
  R.ctx.fill();
}

export function drawMirror(R, cx, cy, orient, hot, X, Y, c) {
  const px = X(cx + 0.5);
  const py = Y(cy + 0.5);
  // Stand.
  R.ctx.strokeStyle = '#4a3218';
  R.ctx.lineWidth = Math.max(1.5, c * 0.06);
  R.ctx.beginPath();
  R.ctx.moveTo(px, py + c * 0.05);
  R.ctx.lineTo(px, py + c * 0.34);
  R.ctx.moveTo(px - c * 0.22, py + c * 0.38);
  R.ctx.lineTo(px + c * 0.22, py + c * 0.38);
  R.ctx.stroke();
  // Bronze disc.
  const grad = R.ctx.createRadialGradient(px - c * 0.1, py - c * 0.12, c * 0.05, px, py, c * 0.34);
  grad.addColorStop(0, hot ? '#ffe6ae' : '#d9b26a');
  grad.addColorStop(0.7, '#9a7433');
  grad.addColorStop(1, '#6e521f');
  R.ctx.fillStyle = grad;
  R.ctx.beginPath();
  R.ctx.arc(px, py - c * 0.05, c * 0.3, 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.strokeStyle = hot ? '#fff0c0' : '#4a3712';
  R.ctx.lineWidth = hot ? 2.4 : 1.4;
  R.ctx.stroke();
  // Surface direction slash.
  R.ctx.strokeStyle = 'rgba(255,248,220,0.9)';
  R.ctx.lineWidth = Math.max(2, c * 0.07);
  R.ctx.beginPath();
  if (orient === '/') {
    R.ctx.moveTo(px - c * 0.2, py + c * 0.13);
    R.ctx.lineTo(px + c * 0.2, py - c * 0.23);
  } else {
    R.ctx.moveTo(px - c * 0.2, py - c * 0.23);
    R.ctx.lineTo(px + c * 0.2, py + c * 0.13);
  }
  R.ctx.stroke();
}

// ---- tool entities: signal flare, anchor ward, brass compass (real pickups, drawn big) ----
export function drawFlarePickup(R, x, y, X, Y, c, now) {
  const px = X(x + 0.5);
  const py = Y(y + 0.5) + Math.sin(now * 2.4 + x * 2 + y) * c * 0.04;
  glowCircle(R, px, py, c * 0.62, 'rgba(255,110,60,0.85)', 0.3);
  R.ctx.save();
  R.ctx.translate(px, py);
  R.ctx.rotate(-0.5);
  // Red tube with a brass cap and a white star band.
  R.ctx.fillStyle = '#c73e2c';
  roundRect(R, -c * 0.13, -c * 0.34, c * 0.26, c * 0.68, c * 0.07);
  R.ctx.fill();
  R.ctx.fillStyle = '#e8b34b';
  R.ctx.fillRect(-c * 0.13, -c * 0.34, c * 0.26, c * 0.14);
  R.ctx.fillStyle = '#fff3d6';
  R.ctx.fillRect(-c * 0.13, -c * 0.02, c * 0.26, c * 0.12);
  R.ctx.strokeStyle = 'rgba(60,18,10,0.8)';
  R.ctx.lineWidth = 1.4;
  roundRect(R, -c * 0.13, -c * 0.34, c * 0.26, c * 0.68, c * 0.07);
  R.ctx.stroke();
  R.ctx.restore();
  text(R, 'F', px + c * 0.3, py - c * 0.34, Math.max(11, c * 0.34), '#ffb08a', 'center', 800);
}

export function drawAnchorShape(R, px, py, c, color) {
  R.ctx.strokeStyle = color;
  R.ctx.lineWidth = Math.max(2.2, c * 0.09);
  R.ctx.lineCap = 'round';
  R.ctx.beginPath();
  R.ctx.arc(px, py - c * 0.3, c * 0.13, 0, Math.PI * 2);
  R.ctx.moveTo(px, py - c * 0.17);
  R.ctx.lineTo(px, py + c * 0.34);
  R.ctx.moveTo(px - c * 0.24, py - c * 0.02);
  R.ctx.lineTo(px + c * 0.24, py - c * 0.02);
  R.ctx.moveTo(px - c * 0.34, py + c * 0.1);
  R.ctx.quadraticCurveTo(px - c * 0.3, py + c * 0.38, px, py + c * 0.38);
  R.ctx.quadraticCurveTo(px + c * 0.3, py + c * 0.38, px + c * 0.34, py + c * 0.1);
  R.ctx.stroke();
  R.ctx.fillStyle = color;
  for (const dir of [-1, 1]) {
    R.ctx.beginPath();
    R.ctx.moveTo(px + dir * c * 0.34, py + c * 0.02);
    R.ctx.lineTo(px + dir * c * 0.44, py + c * 0.22);
    R.ctx.lineTo(px + dir * c * 0.22, py + c * 0.2);
    R.ctx.closePath();
    R.ctx.fill();
  }
}

export function drawAnchorPickup(R, x, y, X, Y, c, now) {
  const px = X(x + 0.5);
  const py = Y(y + 0.5) + Math.sin(now * 2 + x + y * 2) * c * 0.03;
  glowCircle(R, px, py, c * 0.66, 'rgba(90,220,200,0.8)', 0.28);
  drawAnchorShape(R, px, py, c, '#7fe6d2');
  text(R, 'G', px + c * 0.36, py - c * 0.36, Math.max(11, c * 0.34), '#a8f0e2', 'center', 800);
}

export function drawCompassPickup(R, x, y, X, Y, c, now) {
  const px = X(x + 0.5);
  const py = Y(y + 0.5);
  glowCircle(R, px, py, c * 0.8, 'rgba(255,205,105,0.9)', 0.36);
  R.ctx.fillStyle = '#8a6420';
  R.ctx.beginPath();
  R.ctx.arc(px, py, c * 0.36, 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.fillStyle = '#f3e9d2';
  R.ctx.beginPath();
  R.ctx.arc(px, py, c * 0.3, 0, Math.PI * 2);
  R.ctx.fill();
  const a = now * 0.7 + x;
  for (let i = 0; i < 4; i++) {
    const ang = a + (i * Math.PI) / 2;
    R.ctx.fillStyle = i === 0 ? '#c73e2c' : '#5a4a28';
    R.ctx.beginPath();
    R.ctx.moveTo(px + Math.cos(ang) * c * 0.27, py + Math.sin(ang) * c * 0.27);
    R.ctx.lineTo(px + Math.cos(ang + 2.6) * c * 0.1, py + Math.sin(ang + 2.6) * c * 0.1);
    R.ctx.lineTo(px + Math.cos(ang - 2.6) * c * 0.1, py + Math.sin(ang - 2.6) * c * 0.1);
    R.ctx.closePath();
    R.ctx.fill();
  }
  R.ctx.fillStyle = GOLD;
  R.ctx.beginPath();
  R.ctx.arc(px, py, c * 0.06, 0, Math.PI * 2);
  R.ctx.fill();
}

export function drawAnchorWard(R, state, X, Y, c, now, reduceFlicker) {
  const ward = state.anchorWard;
  if (!ward) return;
  const px = X(ward.x);
  const py = Y(ward.y);
  const pulse = reduceFlicker ? 1 : 0.9 + 0.1 * Math.sin(now * 3);
  glowCircle(R, px, py, ANCHOR_RADIUS * c, 'rgba(90,220,200,0.55)', 0.22 * pulse);
  R.ctx.strokeStyle = `rgba(127,230,210,${0.9 * pulse})`;
  R.ctx.lineWidth = 3;
  R.ctx.setLineDash([10, 7]);
  R.ctx.beginPath();
  R.ctx.arc(px, py, ANCHOR_RADIUS * c, now * 0.4, now * 0.4 + Math.PI * 2);
  R.ctx.stroke();
  R.ctx.setLineDash([]);
  drawAnchorShape(R, px, py, c * 0.9, '#a8f0e2');
  text(R, `WARD ${Math.ceil(ward.left)}s`, px, py - ANCHOR_RADIUS * c - 12, 14, '#a8f0e2', 'center', 800);
}

export function drawFlareFx(R, state, X, Y, c, now, reduceFlicker) {
  const fx = state.flareFx;
  if (!fx) return;
  const px = X(fx.x);
  const py = Y(fx.y);
  const t = Math.min(1, fx.age / 1.6);
  const r = FLARE_RADIUS * c * (0.25 + 0.75 * (1 - (1 - t) * (1 - t)));
  glowCircle(R, px, py, r, 'rgba(255,120,60,0.9)', 0.4 * (1 - t) + 0.08);
  R.ctx.strokeStyle = `rgba(255,150,90,${0.95 * (1 - t)})`;
  R.ctx.lineWidth = 4;
  R.ctx.beginPath();
  R.ctx.arc(px, py, r, 0, Math.PI * 2);
  R.ctx.stroke();
  // Star shell hanging over the boat.
  const sy = py - c * (1.2 + Math.sin(Math.min(1, fx.age * 2) * Math.PI) * 0.8);
  glowCircle(R, px, sy, c * 1.1, 'rgba(255,140,70,0.95)', 0.65 * (1 - t * 0.6));
  R.ctx.fillStyle = '#ffe2c4';
  R.ctx.beginPath();
  R.ctx.arc(px, sy, Math.max(3, c * 0.14), 0, Math.PI * 2);
  R.ctx.fill();
  void now;
  void reduceFlicker;
}
