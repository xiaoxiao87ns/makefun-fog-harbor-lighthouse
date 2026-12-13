// Settlement screens: pause panel, clear results (stars, floor rating,
// score arithmetic) and the storm-lost panel.
import { SERIF_FONT, UI_FONT } from './theme.js';
import { coverageOf } from './world.js';
import { drawToggleRow } from './render-screens.js';
import { GOLD, INK, MUTED, PANEL, button, formatTime, glowCircle, hash2, layout, roundRect, text } from './render-shared.js';

export function drawPause(R, view, now) {
  R.ctx.fillStyle = 'rgba(4, 9, 15, 0.66)';
  R.ctx.fillRect(0, 0, R.viewW, R.viewH);
  const w = Math.min(380, R.viewW - 40);
  const h = Math.min(380, R.viewH - 24);
  const cx0 = layout(R).mazeW / 2;
  const x = cx0 - w / 2;
  const y = (R.viewH - h) / 2;
  roundRect(R, x, y, w, h, 16);
  R.ctx.fillStyle = PANEL;
  R.ctx.fill();
  R.ctx.strokeStyle = 'rgba(232,179,75,0.6)';
  R.ctx.lineWidth = 1.5;
  R.ctx.stroke();
  text(R, 'PAUSED', cx0, y + 44, 26, '#f3e9d2', 'center', 700, SERIF_FONT);
  text(R, `${view.session?.label ?? ''} - ${view.state.level.en ?? view.state.level.name}`, cx0, y + 78, 14, MUTED);
  const bw = 220;
  const bx = cx0 - bw / 2;
  button(R, 'resume', 'Resume Sailing', bx, y + 108, bw, 44, true);
  button(R, 'restart', 'Restart Night', bx, y + 164, bw, 42);
  button(R, 'quit-title', 'Back to Title', bx, y + 218, bw, 42);
  const toggleW = Math.min(462, R.viewW - 24);
  drawToggleRow(R, Math.max(12, cx0 - toggleW / 2), Math.min(y + 282, y + h - 64), view.settings, toggleW);
  text(R, 'Esc / P to resume', cx0, y + h - 22, 12.5, MUTED);
  void now;
}

export function drawClear(R, view, now) {
  R.ctx.fillStyle = 'rgba(4, 9, 15, 0.55)';
  R.ctx.fillRect(0, 0, R.viewW, R.viewH);
  const stats = view.state.winStats;
  if (!stats) return;
  const session = view.session ?? { mode: 'campaign', score: 0, lastBonus: 0, label: '' };
  const w = Math.min(470, R.viewW - 40);
  const h = Math.min(500, R.viewH - 24);
  const cx0 = layout(R).mazeW / 2;
  const x = cx0 - w / 2;
  const y = (R.viewH - h) / 2;
  roundRect(R, x, y, w, h, 16);
  R.ctx.fillStyle = PANEL;
  R.ctx.fill();
  R.ctx.strokeStyle = 'rgba(232,179,75,0.75)';
  R.ctx.lineWidth = 1.8;
  R.ctx.stroke();
  R.ctx.save();
  roundRect(R, x + 10, y + 10, w - 20, 54, 10);
  R.ctx.clip();
  const ribbon = R.ctx.createLinearGradient(x, y, x, y + 64);
  ribbon.addColorStop(0, '#e08a2e');
  ribbon.addColorStop(1, '#b45a1b');
  R.ctx.fillStyle = ribbon;
  R.ctx.fillRect(x + 10, y + 10, w - 20, 54);
  R.ctx.restore();
  const titles = { campaign: 'NIGHT COMPLETE', daily: 'DAILY COMPLETE', endless: `DEPTH ${session.depth} CLEARED`, timeattack: `STAGE ${session.stage + 1} CLEARED` };
  text(R, titles[session.mode] ?? 'NIGHT COMPLETE', cx0, y + 38, 28, '#fff6e0', 'center', 900, SERIF_FONT);
  // Deterministic confetti over the ribbon: celebration without randomness per frame.
  for (let i = 0; i < 36; i++) {
    const cfx = x + 24 + hash2(i, 211) * (w - 48);
    const cfy = y + 16 + hash2(i, 223) * 44;
    R.ctx.save();
    R.ctx.translate(cfx, cfy);
    R.ctx.rotate(hash2(i, 227) * Math.PI);
    R.ctx.fillStyle = ['#ffe29a', '#9fe870', '#7fd4f2', '#ffb08a'][i % 4];
    R.ctx.globalAlpha = 0.85;
    R.ctx.fillRect(-3, -1.4, 6, 2.8);
    R.ctx.restore();
  }
  if (view.floorSettlement?.complete && view.floorSettlement.floor < 7) {
    const label = `FLOOR ${view.floorSettlement.floor + 2} UNLOCKED`;
    R.ctx.font = `800 11px ${UI_FONT}`;
    const pw = R.ctx.measureText(label).width + 22;
    roundRect(R, x + w - pw - 14, y + 72, pw, 22, 11);
    R.ctx.fillStyle = 'rgba(30,58,24,0.95)';
    R.ctx.fill();
    R.ctx.strokeStyle = '#9fe870';
    R.ctx.lineWidth = 1.3;
    R.ctx.stroke();
    text(R, label, x + w - pw / 2 - 14, y + 84, 11, '#c9f7a3', 'center', 800);
  }
  text(R, view.state.level.en ?? view.state.level.name, x + 30, y + 82, 14.5, MUTED, 'left', 600);
  if (view.floorSettlement) {
    const fs = view.floorSettlement;
    text(R, fs.complete
      ? `FLOOR ${fs.floor + 1} CLEAR - RATING ${fs.rating} - ${fs.stars}/${fs.maxStars} STARS`
      : `FLOOR ${fs.floor + 1} - ${fs.stars}/${fs.maxStars} STARS - ${fs.remaining} NIGHTS TO UNLOCK NEXT FLOOR`,
    cx0, y + 102, 13.5, fs.complete ? '#c9f7a3' : GOLD, 'center', 800);
  }
  // Score is the big number of the settlement (nudged down when the floor line shows).
  const dy = view.floorSettlement ? 16 : 0;
  text(R, String(session.score ?? 0), cx0 - 34, y + 128 + dy, 52, GOLD, 'center', 900);
  if (view.floorSettlement) {
    const gx = cx0 + 118;
    const gy = y + 126 + dy;
    glowCircle(R, gx, gy, 44, 'rgba(255,205,105,0.9)', 0.35);
    R.ctx.fillStyle = 'rgba(58,38,8,0.95)';
    R.ctx.beginPath();
    R.ctx.arc(gx, gy, 27, 0, Math.PI * 2);
    R.ctx.fill();
    R.ctx.strokeStyle = GOLD;
    R.ctx.lineWidth = 2.4;
    R.ctx.stroke();
    R.ctx.strokeStyle = 'rgba(255,240,200,0.6)';
    R.ctx.lineWidth = 1.2;
    R.ctx.beginPath();
    R.ctx.arc(gx, gy, 21.5, 0, Math.PI * 2);
    R.ctx.stroke();
    text(R, view.floorSettlement.rating, gx, gy + 1, 28, '#ffe29a', 'center', 900, SERIF_FONT);
  }
  text(R, session.mode === 'campaign' ? 'SCORE' : `SCORE - BEST ${session.best ?? session.score}`, cx0 - 34, y + 158 + dy, 12, MUTED, 'center', 800);
  const elapsed = Math.max(0, now - (view.clearAt ?? now));
  for (let i = 0; i < 3; i++) {
    const earned = i < stats.stars;
    const tIn = Math.max(0, Math.min(1, (elapsed - 0.25 - i * 0.22) / 0.3));
    const scale = earned ? 0.4 + 0.6 * (1 - (1 - tIn) * (1 - tIn)) : 1;
    R.ctx.save();
    R.ctx.translate(cx0 + (i - 1) * 52, y + 196 + dy);
    R.ctx.scale(scale, scale);
    R.ctx.font = `40px ${UI_FONT}`;
    R.ctx.textAlign = 'center';
    R.ctx.textBaseline = 'middle';
    if (earned) { R.ctx.shadowColor = 'rgba(255,205,105,0.9)'; R.ctx.shadowBlur = 14; }
    R.ctx.fillStyle = earned ? GOLD : 'rgba(140,155,168,0.4)';
    R.ctx.fillText(earned ? '\u2605' : '\u2606', 0, 0);
    R.ctx.restore();
  }
  const litTotal = view.state.beacons.length;
  const rows = [
    ['Clear Bonus', `+${session.lastBonus ?? 0}`, null],
    ['Beacons Lit', `${litTotal}/${litTotal}`, 1],
    ['Time', formatTime(stats.time), null],
    ['Steps', String(stats.steps), null],
    ['Oil Left', `${Math.round(stats.oil)}%`, Math.max(0, Math.min(1, stats.oil / 100))],
    ['Wake Charted', `${Math.round(stats.coverage * 100)}%`, Math.max(0, Math.min(1, stats.coverage))],
  ];
  let ry = y + (h >= 500 ? 232 : 208) + dy;
  for (const [label, value, frac] of rows) {
    text(R, label, x + 54, ry, 15, MUTED, 'left', 600);
    if (frac !== null && w > 340) {
      const bx = x + 190;
      const bw2 = w - 190 - 120;
      roundRect(R, bx, ry - 5, bw2, 10, 5);
      R.ctx.fillStyle = 'rgba(255,255,255,0.10)';
      R.ctx.fill();
      if (frac > 0) {
        roundRect(R, bx, ry - 5, Math.max(10, bw2 * frac), 10, 5);
        R.ctx.fillStyle = GOLD;
        R.ctx.fill();
      }
    }
    text(R, value, x + w - 54, ry, 17, INK, 'right', 700);
    ry += h >= 500 ? 26 : 20;
  }
  const bw = Math.min(196, (w - 36) / 2);
  const bx = cx0 - bw / 2;
  const nextLabel = { campaign: 'Next Night', daily: 'Back to Title', endless: `Descend to Depth ${session.depth + 1}`, timeattack: `Stage ${session.stage + 2}` }[session.mode] ?? 'Next';
  const nextY = h >= 500 ? y + 396 : y + h - 104;
  const replayY = h >= 500 ? y + 450 : y + h - 54;
  button(R, 'next', nextLabel, bx - 20, nextY, bw + 40, 44, true);
  const replayLabel = session.mode === 'endless' || session.mode === 'timeattack' ? 'New Run' : 'Replay';
  button(R, 'replay', replayLabel, cx0 - bw - 6, replayY, bw, 40);
  button(R, 'to-select', session.mode === 'campaign' ? 'Choose Night' : 'Title', cx0 + 6, replayY, bw, 40);
}

export function drawLost(R, view, now) {
  R.ctx.fillStyle = 'rgba(10, 6, 4, 0.66)';
  R.ctx.fillRect(0, 0, R.viewW, R.viewH);
  const state = view.state;
  const session = view.session ?? { mode: 'campaign', score: 0, label: '' };
  const w = Math.min(470, R.viewW - 40);
  const h = Math.min(470, R.viewH - 24);
  const cx0 = layout(R).mazeW / 2;
  const x = cx0 - w / 2;
  const y = (R.viewH - h) / 2;
  roundRect(R, x, y, w, h, 16);
  R.ctx.fillStyle = PANEL;
  R.ctx.fill();
  R.ctx.strokeStyle = 'rgba(255,140,90,0.75)';
  R.ctx.lineWidth = 1.8;
  R.ctx.stroke();
  R.ctx.save();
  roundRect(R, x + 10, y + 10, w - 20, 54, 10);
  R.ctx.clip();
  const ribbon = R.ctx.createLinearGradient(x, y, x, y + 64);
  ribbon.addColorStop(0, '#c2543a');
  ribbon.addColorStop(1, '#8a3220');
  R.ctx.fillStyle = ribbon;
  R.ctx.fillRect(x + 10, y + 10, w - 20, 54);
  R.ctx.restore();
  text(R, 'THE STORM BREAKS', cx0, y + 38, 27, '#ffe9dc', 'center', 900, SERIF_FONT);
  text(R, `${session.label} - ${state.level.en ?? state.level.name}`, cx0, y + 86, 15, MUTED);
  text(R, String(session.score ?? 0), cx0, y + 128, 52, '#ffb08a', 'center', 900);
  const reached = session.mode === 'endless' ? `FINAL SCORE - DEPTH ${session.depth} - BEST ${session.best ?? session.score}`
    : session.mode === 'timeattack' ? `FINAL SCORE - STAGE ${session.stage + 1} - BEST ${session.best ?? session.score}`
      : 'FINAL SCORE';
  text(R, reached, cx0, y + 158, 12, MUTED, 'center', 800);
  const litCount = state.beacons.filter((b) => b.lit).length;
  const rows = [
    ['Time Survived', formatTime(state.time)],
    ['Steps', String(state.steps)],
    ['Beacons Lit', `${litCount}/${state.beacons.length}`],
    ['Wake Charted', `${Math.round(coverageOf(state) * 100)}%`],
  ];
  let ry = y + 196;
  for (const [label, value] of rows) {
    text(R, label, x + 54, ry, 15, MUTED, 'left', 600);
    text(R, value, x + w - 54, ry, 17, INK, 'right', 700);
    ry += 32;
  }
  const bw = Math.min(210, w - 60);
  const bx = cx0 - bw / 2;
  const restartY = h >= 470 ? y + 338 : y + h - 132;
  const retryY = h >= 470 ? y + 396 : y + h - 74;
  const halfW = Math.min(196, (w - 36) / 2);
  button(R, 'restart', session.mode === 'endless' || session.mode === 'timeattack' ? 'New Run' : 'Retry This Night', bx, restartY, bw, 46, true);
  button(R, 'retry', 'Retry Same Harbor', cx0 - halfW - 6, retryY, halfW, 40);
  button(R, 'to-select', session.mode === 'campaign' ? 'Choose Night' : 'Title', cx0 + 6, retryY, halfW, 40);
  void now;
}
