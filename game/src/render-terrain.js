// Terrain mechanisms: current chevrons, whirlpools, braziers, prism crystals,
// the brass key, chain gates and the small exit icon used in legends.
import { GOLD, glowCircle, roundRect } from './render-shared.js';

// ---- new-mechanism entities: currents, whirlpools, braziers, crows, crystals, key/chain ----
export function drawCurrentChevron(R, px, py, c, dx, dy, now) {
  const phase = ((now * 0.9) % 1) - 0.5;
  R.ctx.save();
  R.ctx.translate(px + dx * phase * c * 0.5, py + dy * phase * c * 0.5);
  R.ctx.rotate(Math.atan2(dy, dx));
  R.ctx.strokeStyle = 'rgba(94, 234, 212, 0.9)';
  R.ctx.lineWidth = Math.max(2.4, c * 0.1);
  R.ctx.lineCap = 'round';
  for (const off of [-0.16, 0.14]) {
    R.ctx.beginPath();
    R.ctx.moveTo((off - 0.14) * c, -0.22 * c);
    R.ctx.lineTo((off + 0.14) * c, 0);
    R.ctx.lineTo((off - 0.14) * c, 0.22 * c);
    R.ctx.stroke();
  }
  R.ctx.restore();
}

export function drawCurrents(R, state, X, Y, c, now, reduceFlicker) {
  for (const cur of state.level.currents ?? []) {
    const px = X(cur.x + 0.5);
    const py = Y(cur.y + 0.5);
    R.ctx.fillStyle = 'rgba(20, 90, 92, 0.4)';
    R.ctx.fillRect(X(cur.x), Y(cur.y), c, c);
    drawCurrentChevron(R, px, py, c, cur.dx, cur.dy, reduceFlicker ? 0.25 : now + (cur.x + cur.y) * 0.13);
  }
}

export function drawWhirlpools(R, state, X, Y, c, now, reduceFlicker) {
  for (const wp of state.level.whirlpools ?? []) {
    const px = X(wp.x + 0.5);
    const py = Y(wp.y + 0.5);
    glowCircle(R, px, py, c * 1.15, 'rgba(70, 160, 200, 0.8)', 0.22);
    R.ctx.save();
    R.ctx.translate(px, py);
    R.ctx.rotate(reduceFlicker ? 0.6 : now * 1.6 + wp.x);
    for (let arm = 0; arm < 3; arm++) {
      R.ctx.save();
      R.ctx.rotate((arm * Math.PI * 2) / 3);
      R.ctx.strokeStyle = 'rgba(165, 225, 245, 0.9)';
      R.ctx.lineWidth = Math.max(2, c * 0.08);
      R.ctx.lineCap = 'round';
      R.ctx.beginPath();
      R.ctx.arc(0, 0, c * 0.42, 0.2, 2.1);
      R.ctx.stroke();
      R.ctx.strokeStyle = 'rgba(94, 234, 212, 0.65)';
      R.ctx.beginPath();
      R.ctx.arc(0, 0, c * 0.24, 0.6, 2.6);
      R.ctx.stroke();
      R.ctx.restore();
    }
    R.ctx.fillStyle = '#0b1c2a';
    R.ctx.beginPath();
    R.ctx.arc(0, 0, c * 0.13, 0, Math.PI * 2);
    R.ctx.fill();
    R.ctx.strokeStyle = 'rgba(220,245,255,0.9)';
    R.ctx.lineWidth = 1.6;
    R.ctx.stroke();
    R.ctx.restore();
  }
}

export function drawBrazier(R, b, X, Y, c, now, reduceFlicker) {
  const px = X(b.x + 0.5);
  const py = Y(b.y + 0.5);
  if (b.lit) glowCircle(R, px, py - c * 0.1, c * 1.5, 'rgba(255, 170, 80, 0.9)', 0.34);
  R.ctx.strokeStyle = '#3a2c1c';
  R.ctx.lineWidth = Math.max(2, c * 0.08);
  R.ctx.beginPath();
  R.ctx.moveTo(px, py + c * 0.08);
  R.ctx.lineTo(px - c * 0.2, py + c * 0.38);
  R.ctx.moveTo(px, py + c * 0.08);
  R.ctx.lineTo(px + c * 0.2, py + c * 0.38);
  R.ctx.stroke();
  R.ctx.fillStyle = b.lit ? '#8a5a28' : '#54606a';
  R.ctx.beginPath();
  R.ctx.moveTo(px - c * 0.34, py - c * 0.06);
  R.ctx.lineTo(px + c * 0.34, py - c * 0.06);
  R.ctx.lineTo(px + c * 0.18, py + c * 0.16);
  R.ctx.lineTo(px - c * 0.18, py + c * 0.16);
  R.ctx.closePath();
  R.ctx.fill();
  R.ctx.strokeStyle = '#241a10';
  R.ctx.lineWidth = 1.4;
  R.ctx.stroke();
  if (b.lit) {
    const flick = reduceFlicker ? 1 : 0.88 + 0.12 * Math.sin(now * 9 + b.x * 2 + b.y);
    R.ctx.fillStyle = '#ff9a3c';
    R.ctx.beginPath();
    R.ctx.moveTo(px, py - c * 0.52 * flick);
    R.ctx.quadraticCurveTo(px + c * 0.2, py - c * 0.2, px + c * 0.1, py - c * 0.04);
    R.ctx.lineTo(px - c * 0.1, py - c * 0.04);
    R.ctx.quadraticCurveTo(px - c * 0.2, py - c * 0.2, px, py - c * 0.52 * flick);
    R.ctx.fill();
    R.ctx.fillStyle = '#ffe2a0';
    R.ctx.beginPath();
    R.ctx.ellipse(px, py - c * 0.16, c * 0.09, c * 0.16 * flick, 0, 0, Math.PI * 2);
    R.ctx.fill();
  } else {
    R.ctx.fillStyle = '#2c3842';
    R.ctx.beginPath();
    R.ctx.ellipse(px, py - c * 0.08, c * 0.2, c * 0.07, 0, 0, Math.PI * 2);
    R.ctx.fill();
  }
}

export function drawCrystalShape(R, px, py, c, now, hot = false) {
  glowCircle(R, px, py, c * 0.85, 'rgba(140, 220, 255, 0.9)', hot ? 0.42 : 0.26);
  const bob = Math.sin(now * 2 + px * 0.05) * c * 0.03;
  R.ctx.save();
  R.ctx.translate(px, py + bob);
  const grad = R.ctx.createLinearGradient(-c * 0.2, -c * 0.42, c * 0.2, c * 0.42);
  grad.addColorStop(0, '#dff6ff');
  grad.addColorStop(0.5, '#7fd4f2');
  grad.addColorStop(1, '#8a7fe8');
  R.ctx.fillStyle = grad;
  R.ctx.beginPath();
  R.ctx.moveTo(0, -c * 0.44);
  R.ctx.lineTo(c * 0.24, -c * 0.08);
  R.ctx.lineTo(c * 0.14, c * 0.4);
  R.ctx.lineTo(-c * 0.14, c * 0.4);
  R.ctx.lineTo(-c * 0.24, -c * 0.08);
  R.ctx.closePath();
  R.ctx.fill();
  R.ctx.strokeStyle = 'rgba(240,252,255,0.95)';
  R.ctx.lineWidth = 1.6;
  R.ctx.stroke();
  R.ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  R.ctx.lineWidth = 1.2;
  R.ctx.beginPath();
  R.ctx.moveTo(0, -c * 0.44);
  R.ctx.lineTo(0, c * 0.4);
  R.ctx.moveTo(-c * 0.24, -c * 0.08);
  R.ctx.lineTo(c * 0.24, -c * 0.08);
  R.ctx.stroke();
  R.ctx.restore();
}

export function drawKeyShape(R, px, py, c, now) {
  const bob = Math.sin(now * 2.6 + px * 0.04) * c * 0.04;
  glowCircle(R, px, py + bob, c * 0.7, 'rgba(255, 214, 120, 0.9)', 0.36);
  R.ctx.save();
  R.ctx.translate(px, py + bob);
  R.ctx.rotate(-0.6);
  R.ctx.strokeStyle = GOLD;
  R.ctx.lineWidth = Math.max(2.6, c * 0.11);
  R.ctx.lineCap = 'round';
  R.ctx.beginPath();
  R.ctx.arc(-c * 0.2, 0, c * 0.17, 0, Math.PI * 2);
  R.ctx.stroke();
  R.ctx.beginPath();
  R.ctx.moveTo(-c * 0.04, 0);
  R.ctx.lineTo(c * 0.36, 0);
  R.ctx.moveTo(c * 0.24, 0);
  R.ctx.lineTo(c * 0.24, c * 0.18);
  R.ctx.moveTo(c * 0.36, 0);
  R.ctx.lineTo(c * 0.36, c * 0.24);
  R.ctx.stroke();
  R.ctx.restore();
}

export function drawChainGate(R, state, gate, X, Y, c, now) {
  const px = X(gate.x + 0.5);
  const py = Y(gate.y + 0.5);
  const open = state.chainOpen;
  R.ctx.fillStyle = open ? 'rgba(60, 90, 60, 0.35)' : 'rgba(90, 40, 30, 0.4)';
  R.ctx.fillRect(X(gate.x), Y(gate.y), c, c);
  R.ctx.fillStyle = '#4a3826';
  R.ctx.fillRect(px - c * 0.44, py - c * 0.44, c * 0.14, c * 0.88);
  R.ctx.fillRect(px + c * 0.3, py - c * 0.44, c * 0.14, c * 0.88);
  R.ctx.strokeStyle = open ? 'rgba(160,180,190,0.45)' : '#c8d6e2';
  R.ctx.lineWidth = Math.max(2, c * 0.08);
  for (const yy of [-0.26, 0, 0.26]) {
    R.ctx.beginPath();
    if (open) {
      R.ctx.moveTo(px - c * 0.36, py + yy * c);
      R.ctx.quadraticCurveTo(px - c * 0.1, py + (yy + 0.34) * c, px + c * 0.05, py + (yy + 0.3) * c);
    } else {
      R.ctx.moveTo(px - c * 0.36, py + yy * c);
      R.ctx.quadraticCurveTo(px, py + (yy + 0.12) * c, px + c * 0.36, py + yy * c);
    }
    R.ctx.stroke();
  }
  if (!open) {
    R.ctx.fillStyle = GOLD;
    roundRect(R, px - c * 0.16, py - c * 0.08, c * 0.32, c * 0.3, 4);
    R.ctx.fill();
    R.ctx.strokeStyle = GOLD;
    R.ctx.lineWidth = 2.4;
    R.ctx.beginPath();
    R.ctx.arc(px, py - c * 0.1, c * 0.13, Math.PI, 0);
    R.ctx.stroke();
    R.ctx.fillStyle = '#241a10';
    R.ctx.beginPath();
    R.ctx.arc(px, py + c * 0.05, c * 0.055, 0, Math.PI * 2);
    R.ctx.fill();
  }
  void now;
}

export function drawExitIcon(R, px, py, c, active) {
  R.ctx.save();
  R.ctx.translate(px, py);
  R.ctx.rotate(Math.PI / 4);
  R.ctx.fillStyle = active ? GOLD : '#eef6fb';
  R.ctx.strokeStyle = '#10202e';
  R.ctx.lineWidth = 1.6;
  const s = c * 0.52;
  R.ctx.beginPath();
  R.ctx.rect(-s / 2, -s / 2, s, s);
  R.ctx.fill();
  R.ctx.stroke();
  R.ctx.restore();
  R.ctx.strokeStyle = 'rgba(220,235,245,0.8)';
  R.ctx.lineWidth = 1.4;
  R.ctx.beginPath();
  R.ctx.arc(px, py, c * 0.42, 0, Math.PI * 2);
  R.ctx.stroke();
}
