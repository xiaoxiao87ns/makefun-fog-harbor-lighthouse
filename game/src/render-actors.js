// Living actors: the keeper sailboat, fog wraiths, the lighthouse tower and
// its beam casts, and storm crows — skeletal procedural rigs from art.js poses.
import { beamPose, crowPose, sailPose, wraithPose } from './art.js';
import { LANTERN_RADIUS } from './world.js';
import { WARM, glowCircle } from './render-shared.js';

export function drawBoat(R, state, X, Y, c, now, reduceFlicker) {
  const p = state.player;
  const px = X(p.x);
  const py = Y(p.y);
  // Wake ripples.
  for (const r of state.ripples) {
    const life = 1 - r.age / 1.4;
    R.ctx.strokeStyle = `rgba(170,210,230,${0.28 * life})`;
    R.ctx.lineWidth = 1.4;
    R.ctx.beginPath();
    R.ctx.ellipse(X(r.x), Y(r.y), c * (0.2 + r.age * 0.35), c * (0.12 + r.age * 0.2), p.angle, 0, Math.PI * 2);
    R.ctx.stroke();
  }
  // Hero ring: the boat is the subject; it must survive a thumbnail.
  const ringPulse = reduceFlicker ? 1 : 0.9 + 0.1 * Math.sin(now * 3.2);
  R.ctx.strokeStyle = `rgba(255,224,150,${0.75 * ringPulse})`;
  R.ctx.lineWidth = 2.2;
  R.ctx.beginPath();
  R.ctx.ellipse(px, py + c * 0.08, c * 0.62 * ringPulse, c * 0.4 * ringPulse, 0, 0, Math.PI * 2);
  R.ctx.stroke();
  R.ctx.save();
  const speed = Math.hypot(p.vx ?? 0, p.vy ?? 0);
  const pose = sailPose(now, speed, reduceFlicker);
  R.ctx.translate(px, py + pose.bob * c);
  R.ctx.rotate(p.angle + pose.roll + pose.pitch);
  const L = c * 1.34; // hero subject: bigger hull survives the thumbnail
  const Wd = c * 0.56;
  // Hull.
  R.ctx.beginPath();
  R.ctx.moveTo(L * 0.55, 0);
  R.ctx.bezierCurveTo(L * 0.3, -Wd, -L * 0.45, -Wd * 0.8, -L * 0.55, 0);
  R.ctx.bezierCurveTo(-L * 0.45, Wd * 0.8, L * 0.3, Wd, L * 0.55, 0);
  R.ctx.closePath();
  R.ctx.fillStyle = '#7c5330';
  R.ctx.fill();
  R.ctx.strokeStyle = '#ffd98a';
  R.ctx.lineWidth = Math.max(1.6, c * 0.055);
  R.ctx.stroke();
  R.ctx.beginPath();
  R.ctx.moveTo(L * 0.42, 0);
  R.ctx.bezierCurveTo(L * 0.2, -Wd * 0.62, -L * 0.35, -Wd * 0.55, -L * 0.48, 0);
  R.ctx.bezierCurveTo(-L * 0.35, Wd * 0.55, L * 0.2, Wd * 0.62, L * 0.42, 0);
  R.ctx.closePath();
  R.ctx.fillStyle = '#8a6238';
  R.ctx.fill();
  R.ctx.strokeStyle = 'rgba(46,30,16,0.7)';
  R.ctx.lineWidth = 1;
  for (const f of [-0.25, 0, 0.25]) {
    R.ctx.beginPath();
    R.ctx.moveTo(L * f, -Wd * 0.7);
    R.ctx.lineTo(L * f, Wd * 0.7);
    R.ctx.stroke();
  }
  // Keeper: coat, head, hat — leans against the hull roll (secondary motion).
  R.ctx.save();
  R.ctx.translate(-L * 0.05, 0);
  R.ctx.rotate(pose.keeperLean);
  R.ctx.translate(L * 0.05, 0);
  R.ctx.fillStyle = '#26313c';
  R.ctx.beginPath();
  R.ctx.ellipse(-L * 0.05, 0, c * 0.16, c * 0.13, 0, 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.fillStyle = '#d9a877';
  R.ctx.beginPath();
  R.ctx.arc(-L * 0.02, 0, c * 0.09, 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.fillStyle = '#1d2733';
  R.ctx.beginPath();
  R.ctx.ellipse(-L * 0.02, -c * 0.015, c * 0.16, c * 0.05, 0, 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.fillRect(-L * 0.02 - c * 0.08, -c * 0.11, c * 0.16, c * 0.09);
  R.ctx.restore();
  // Cream sail on a flexing mast: belly deepens with speed and gust, the mast
  // tip lags the hull roll, and a sewn seam + reef band give it cloth structure.
  const mastTipX = L * 0.08 + pose.mastFlex * c;
  const bellyX = -L * (0.2 + pose.belly * 0.22);
  R.ctx.strokeStyle = '#3d2a18';
  R.ctx.lineWidth = Math.max(1.6, c * 0.05);
  R.ctx.beginPath();
  R.ctx.moveTo(L * 0.08, 0);
  R.ctx.quadraticCurveTo(L * 0.08 + pose.mastFlex * c * 0.4, -c * 0.32, mastTipX, -c * 0.66);
  R.ctx.stroke();
  const sailGrad = R.ctx.createLinearGradient(mastTipX, -c * 0.66, -L * 0.36, -c * 0.05);
  sailGrad.addColorStop(0, '#f7efdb');
  sailGrad.addColorStop(0.65, '#eadfc4');
  sailGrad.addColorStop(1, '#d9c9a4');
  R.ctx.fillStyle = sailGrad;
  R.ctx.beginPath();
  R.ctx.moveTo(mastTipX, -c * 0.66);
  R.ctx.quadraticCurveTo(bellyX, -c * 0.38, -L * 0.36, -c * 0.05);
  R.ctx.quadraticCurveTo(-L * 0.12, -c * (0.02 + pose.belly * 0.05), L * 0.08, -c * 0.05);
  R.ctx.closePath();
  R.ctx.fill();
  R.ctx.strokeStyle = 'rgba(122,84,20,0.85)';
  R.ctx.lineWidth = 1.3;
  R.ctx.stroke();
  R.ctx.strokeStyle = 'rgba(150,120,70,0.55)';
  R.ctx.lineWidth = 1;
  for (const f of [0.38, 0.62]) {
    R.ctx.beginPath();
    R.ctx.moveTo(mastTipX + (L * 0.08 - mastTipX) * f, -c * (0.66 - 0.61 * f));
    R.ctx.quadraticCurveTo(bellyX + c * 0.06, -c * (0.42 - 0.3 * f), -L * 0.36 + L * 0.44 * f, -c * 0.05);
    R.ctx.stroke();
  }
  // Pennant: three chained segments, each lagging the one before it.
  R.ctx.fillStyle = '#c73e2c';
  R.ctx.beginPath();
  let penX = mastTipX;
  let penY = -c * 0.66;
  R.ctx.moveTo(penX, penY);
  const penPts = [];
  for (let i = 0; i < 3; i++) {
    penX += L * 0.11;
    penY += c * 0.045 + Math.sin(pose.pennant[i]) * c * 0.05;
    penPts.push([penX, penY]);
    R.ctx.lineTo(penX, penY);
  }
  for (let i = 2; i >= 0; i--) R.ctx.lineTo(penPts[i][0], penPts[i][1] + c * (0.1 - i * 0.025));
  R.ctx.lineTo(mastTipX, -c * 0.55);
  R.ctx.closePath();
  R.ctx.fill();
  // Bow lantern on a pole: a pendulum that lags the hull.
  const sway = pose.lanternSwing;
  R.ctx.save();
  R.ctx.translate(L * 0.38, 0);
  R.ctx.rotate(sway);
  R.ctx.strokeStyle = '#3d2a18';
  R.ctx.lineWidth = Math.max(1.5, c * 0.05);
  R.ctx.beginPath();
  R.ctx.moveTo(0, 0);
  R.ctx.lineTo(c * 0.1, -c * 0.3);
  R.ctx.stroke();
  R.ctx.fillStyle = '#2c2114';
  R.ctx.fillRect(c * 0.02, -c * 0.44, c * 0.16, c * 0.2);
  R.ctx.fillStyle = WARM;
  R.ctx.fillRect(c * 0.05, -c * 0.4, c * 0.1, c * 0.12);
  R.ctx.restore();
  R.ctx.restore();
  // Lantern light pool (unrotated, above hull).
  const flick = reduceFlicker ? 1 : 0.94 + 0.06 * Math.sin(now * 9.3);
  glowCircle(R, px, py, LANTERN_RADIUS * c * 0.55, 'rgba(255,190,90,0.5)', 0.16 * flick);
}

export function drawWraith(R, wr, X, Y, c, now, reduceFlicker) {
  const px = X(wr.x);
  const py = Y(wr.y);
  const pose = wraithPose(now, wr.seedOff ?? 0, reduceFlicker);
  R.ctx.save();
  R.ctx.translate(px + pose.driftX * c, py + pose.bob * c);
  R.ctx.scale(1.18, 1.18 * pose.breathe);
  if (wr.petrified) {
    R.ctx.rotate(0.06);
    R.ctx.fillStyle = '#8b96a1';
    R.ctx.beginPath();
    R.ctx.moveTo(-c * 0.3, c * 0.35);
    R.ctx.bezierCurveTo(-c * 0.34, -c * 0.1, -c * 0.18, -c * 0.34, 0, -c * 0.42);
    R.ctx.bezierCurveTo(c * 0.2, -c * 0.32, c * 0.32, -c * 0.05, c * 0.28, c * 0.35);
    R.ctx.lineTo(c * 0.18, c * 0.3);
    R.ctx.lineTo(c * 0.08, c * 0.38);
    R.ctx.lineTo(-c * 0.04, c * 0.3);
    R.ctx.lineTo(-c * 0.16, c * 0.38);
    R.ctx.closePath();
    R.ctx.fill();
    R.ctx.strokeStyle = 'rgba(24,30,38,0.9)';
    R.ctx.lineWidth = 1.6;
    R.ctx.stroke();
    R.ctx.fillStyle = 'rgba(140,40,34,0.85)';
    R.ctx.fillRect(-c * 0.16, -c * 0.22, c * 0.1, c * 0.035);
    R.ctx.fillRect(c * 0.06, -c * 0.22, c * 0.1, c * 0.035);
    R.ctx.strokeStyle = 'rgba(30,36,42,0.8)';
    R.ctx.lineWidth = 1.2;
    R.ctx.beginPath();
    R.ctx.moveTo(-c * 0.05, -c * 0.3);
    R.ctx.lineTo(c * 0.02, -c * 0.05);
    R.ctx.lineTo(-c * 0.08, c * 0.15);
    R.ctx.moveTo(c * 0.14, -c * 0.18);
    R.ctx.lineTo(c * 0.08, c * 0.05);
    R.ctx.stroke();
  } else {
    const flick = reduceFlicker ? 0.92 : 0.82 + 0.14 * Math.sin(now * 11 + wr.seedOff * 5);
    R.ctx.globalAlpha = flick;
    const grad = R.ctx.createLinearGradient(0, -c * 0.45, 0, c * 0.4);
    grad.addColorStop(0, 'rgba(38,52,66,0.95)');
    grad.addColorStop(1, 'rgba(20,30,42,0.75)');
    R.ctx.fillStyle = grad;
    R.ctx.beginPath();
    R.ctx.moveTo(-c * 0.32, c * 0.38);
    R.ctx.bezierCurveTo(-c * 0.36, -c * 0.12, -c * 0.16, -c * 0.4, 0, -c * 0.46);
    R.ctx.bezierCurveTo(c * 0.18, -c * 0.38, c * 0.34, -c * 0.1, c * 0.3, c * 0.38);
    // Tattered hem: a travelling wave along the bottom edge, plus lagging sleeves.
    for (let i = 0; i <= 4; i++) {
      const hx = c * (0.3 - i * 0.15);
      const hy = c * (0.34 + Math.sin(pose.hemPhase - i * 1.15) * 0.055);
      R.ctx.lineTo(hx, hy);
    }
    R.ctx.closePath();
    R.ctx.fill();
    R.ctx.fillStyle = 'rgba(30,44,58,0.9)';
    for (const side of [-1, 1]) {
      R.ctx.save();
      R.ctx.translate(side * c * 0.3, -c * 0.05);
      R.ctx.rotate(side * (0.5 + pose.sleeve));
      R.ctx.beginPath();
      R.ctx.moveTo(0, 0);
      R.ctx.quadraticCurveTo(side * c * 0.16, c * 0.12, side * c * 0.1, c * 0.3);
      R.ctx.quadraticCurveTo(side * c * 0.02, c * 0.2, -side * c * 0.04, c * 0.26);
      R.ctx.closePath();
      R.ctx.fill();
      R.ctx.restore();
    }
    // Big red eyes: the one saturated danger signal in the fog, readable at thumbnail size.
    glowCircle(R, 0, -c * 0.2, c * 0.42, 'rgba(255,60,45,0.85)', 0.4);
    // Eyes blink: eyelids squash the eye height on a per-wraith cycle.
    const eyeH = Math.max(0.12, 1 - pose.lid * 0.92);
    R.ctx.fillStyle = '#ff4b3e';
    R.ctx.beginPath();
    R.ctx.ellipse(-c * 0.11, -c * 0.2, c * 0.078, c * 0.078 * eyeH, 0, 0, Math.PI * 2);
    R.ctx.ellipse(c * 0.11, -c * 0.2, c * 0.078, c * 0.078 * eyeH, 0, 0, Math.PI * 2);
    R.ctx.fill();
    if (eyeH > 0.35) {
      R.ctx.fillStyle = '#ffd9d2';
      R.ctx.beginPath();
      R.ctx.arc(-c * 0.11, -c * 0.2, c * 0.032, 0, Math.PI * 2);
      R.ctx.arc(c * 0.11, -c * 0.2, c * 0.032, 0, Math.PI * 2);
      R.ctx.fill();
    }
    R.ctx.globalAlpha = 1;
  }
  R.ctx.restore();
}

export function drawTower(R, state, X, Y, c, now, reduceFlicker) {
  const t = state.level.tower;
  const px = X(t.x + 0.5);
  const py = Y(t.y + 0.5);
  const lampY = py - c * 1.18;
  // Tapered striped shaft.
  const wBase = c * 0.66;
  const wTop = c * 0.38;
  const shaftH = c * 1.42;
  R.ctx.beginPath();
  R.ctx.moveTo(px - wBase / 2, py + c * 0.18);
  R.ctx.lineTo(px - wTop / 2, lampY + c * 0.28);
  R.ctx.lineTo(px + wTop / 2, lampY + c * 0.28);
  R.ctx.lineTo(px + wBase / 2, py + c * 0.18);
  R.ctx.closePath();
  R.ctx.fillStyle = '#b5ac9c';
  R.ctx.fill();
  R.ctx.save();
  R.ctx.clip();
  R.ctx.fillStyle = '#7d4238';
  for (let i = 0; i < 3; i++) {
    const yy = lampY + c * (0.45 + i * 0.34);
    R.ctx.fillRect(px - wBase, yy, wBase * 2, c * 0.17);
  }
  R.ctx.fillStyle = 'rgba(255,255,255,0.13)';
  R.ctx.fillRect(px - wBase / 2, lampY, c * 0.12, shaftH);
  R.ctx.restore();
  R.ctx.strokeStyle = 'rgba(40,34,28,0.7)';
  R.ctx.lineWidth = 1.2;
  R.ctx.beginPath();
  R.ctx.moveTo(px - wBase / 2, py + c * 0.18);
  R.ctx.lineTo(px - wTop / 2, lampY + c * 0.28);
  R.ctx.lineTo(px + wTop / 2, lampY + c * 0.28);
  R.ctx.lineTo(px + wBase / 2, py + c * 0.18);
  R.ctx.stroke();
  // Gallery and lamp room.
  R.ctx.fillStyle = '#3a3230';
  R.ctx.fillRect(px - c * 0.3, lampY + c * 0.18, c * 0.6, c * 0.12);
  const flick = reduceFlicker ? 1 : 0.93 + 0.07 * Math.sin(now * 13);
  glowCircle(R, px, lampY, c * 0.75, 'rgba(255,214,130,0.95)', 0.6 * flick);
  R.ctx.fillStyle = '#ffe2a0';
  R.ctx.beginPath();
  R.ctx.arc(px, lampY, c * 0.17, 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.strokeStyle = '#2c2622';
  R.ctx.lineWidth = 1.6;
  R.ctx.beginPath();
  R.ctx.arc(px, lampY, c * 0.2, 0, Math.PI * 2);
  R.ctx.stroke();
  // Roof cone.
  R.ctx.fillStyle = '#4c3a34';
  R.ctx.beginPath();
  R.ctx.moveTo(px - c * 0.3, lampY - c * 0.18);
  R.ctx.lineTo(px, lampY - c * 0.52);
  R.ctx.lineTo(px + c * 0.3, lampY - c * 0.18);
  R.ctx.closePath();
  R.ctx.fill();
  return { x: px, y: lampY };
}

export function drawBeamCast(R, cast, lamp, X, Y, c, now, reduceFlicker, power, held = false) {
  if (!cast) return;
  const segments = cast.segments ?? [cast.points];
  const pose = beamPose(now, held, reduceFlicker);
  const flick = pose.core;
  power *= pose.power;
  R.ctx.save();
  R.ctx.globalCompositeOperation = 'lighter';
  R.ctx.lineCap = 'round';
  R.ctx.lineJoin = 'round';
  segments.forEach((seg, segIdx) => {
    if (!seg || seg.length < 2) return;
    const pts = seg.map((pt, i) => (segIdx === 0 && i === 0 ? { x: lamp.x, y: lamp.y } : { x: X(pt.x), y: Y(pt.y) }));
    // Sweep afterglow: a wider, fainter pass trailing the moving beam edge.
    if (pose.lagAlpha > 0) {
      R.ctx.strokeStyle = `rgba(255, 190, 90, ${pose.lagAlpha * power})`;
      R.ctx.lineWidth = c * 1.35;
      R.ctx.beginPath();
      R.ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) R.ctx.lineTo(pts[i].x, pts[i].y);
      R.ctx.stroke();
    }
    const passes = [
      [c * 0.9, 0.13],
      [c * 0.5, 0.22],
      [c * 0.22, 0.38],
    ];
    for (const [width, alpha] of passes) {
      R.ctx.strokeStyle = `rgba(255, 205, 105, ${alpha * flick * power})`;
      R.ctx.lineWidth = width;
      R.ctx.beginPath();
      R.ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) R.ctx.lineTo(pts[i].x, pts[i].y);
      R.ctx.stroke();
    }
    R.ctx.strokeStyle = `rgba(255, 236, 170, ${0.85 * flick * power})`;
    R.ctx.lineWidth = Math.max(2.2, c * 0.075);
    R.ctx.beginPath();
    R.ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) R.ctx.lineTo(pts[i].x, pts[i].y);
    R.ctx.stroke();
    for (let i = 1; i < pts.length - 1; i++) glowCircle(R, pts[i].x, pts[i].y, c * 0.5, 'rgba(255,220,140,0.9)', 0.3 * flick * power);
    const end = pts[pts.length - 1];
    glowCircle(R, end.x, end.y, c * 0.7, 'rgba(255,210,110,0.9)', 0.18 * flick * power);
  });
  R.ctx.restore();
}

export function drawCrowShape(R, px, py, c, now, dirSign = 1, diving = false) {
  // Two-bone wings: shoulder drives, forearm lags (whip), feather fingers fan at
  // the tip; tail counter-rotates and the head bobs against the flap.
  const pose = crowPose(now, diving, false);
  R.ctx.save();
  R.ctx.translate(px, py + pose.headBob * c);
  R.ctx.scale(dirSign >= 0 ? 1 : -1, 1);
  R.ctx.fillStyle = '#1c2430';
  for (const side of [-1, 1]) {
    R.ctx.save();
    R.ctx.translate(c * 0.02, side * c * 0.06);
    R.ctx.rotate(side * pose.shoulder);
    // Upper wing (shoulder -> wrist).
    R.ctx.beginPath();
    R.ctx.ellipse(c * 0.02, side * c * 0.2, c * 0.2, c * 0.24, side * 0.25, 0, Math.PI * 2);
    R.ctx.fill();
    // Forearm + primary feathers, lagging the shoulder.
    R.ctx.translate(0, side * c * 0.38);
    R.ctx.rotate(side * pose.forearm);
    R.ctx.beginPath();
    R.ctx.ellipse(-c * 0.04, side * c * 0.16, c * 0.16, c * 0.2, side * 0.35, 0, Math.PI * 2);
    R.ctx.fill();
    R.ctx.strokeStyle = '#141c28';
    R.ctx.lineWidth = Math.max(1.4, c * 0.045);
    R.ctx.lineCap = 'round';
    for (let f = 0; f < 3; f++) {
      R.ctx.beginPath();
      R.ctx.moveTo(-c * 0.08, side * c * 0.3);
      R.ctx.lineTo(-c * (0.2 + f * 0.07), side * c * (0.44 - f * 0.05));
      R.ctx.stroke();
    }
    R.ctx.restore();
  }
  // Tail fan, counter-rotating against the wingbeat.
  R.ctx.save();
  R.ctx.translate(-c * 0.28, 0);
  R.ctx.rotate(pose.tail);
  R.ctx.fillStyle = '#141a24';
  for (let f = -1; f <= 1; f++) {
    R.ctx.save();
    R.ctx.rotate(f * 0.22);
    R.ctx.beginPath();
    R.ctx.moveTo(0, 0);
    R.ctx.lineTo(-c * 0.34, -c * 0.05);
    R.ctx.lineTo(-c * 0.36, c * 0.06);
    R.ctx.closePath();
    R.ctx.fill();
    R.ctx.restore();
  }
  R.ctx.restore();
  R.ctx.fillStyle = '#1c2430';
  R.ctx.beginPath();
  R.ctx.ellipse(0, 0, c * 0.34, c * 0.18, 0, 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.fillStyle = 'rgba(120,150,180,0.35)';
  R.ctx.beginPath();
  R.ctx.ellipse(c * 0.05, -c * 0.06, c * 0.2, c * 0.07, -0.2, 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.fillStyle = '#1c2430';
  R.ctx.beginPath();
  R.ctx.arc(c * 0.3, -c * 0.08 + pose.headBob * c, c * 0.15, 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.fillStyle = '#e8b34b';
  R.ctx.beginPath();
  R.ctx.moveTo(c * 0.42, -c * 0.1 + pose.headBob * c);
  R.ctx.lineTo(c * 0.62, -c * 0.04 + pose.headBob * c);
  R.ctx.lineTo(c * 0.42, c * 0.02 + pose.headBob * c);
  R.ctx.closePath();
  R.ctx.fill();
  R.ctx.fillStyle = diving ? '#ff5a3c' : '#ffb04d';
  R.ctx.beginPath();
  R.ctx.arc(c * 0.34, -c * 0.12 + pose.headBob * c, Math.max(1.8, c * 0.045), 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.restore();
}
