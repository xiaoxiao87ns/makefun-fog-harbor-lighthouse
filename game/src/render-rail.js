// Right rail: the harbor chart (minimap), CHARTED readout, goal arithmetic
// chips, threat readout and tool cards. The icon legend lives in the Atlas.
import { drawLandmark } from './art.js';
import { floorIndexForLevel, floorThemeForLevel } from './theme.js';
import { coverageOf } from './world.js';
import { routeInfo } from './render-board.js';
import { mechanismLine } from './render-hud.js';
import { drawAnchorShape, drawCompassPickup, drawFlarePickup, drawMirror } from './render-props.js';
import { GOLD, INK, MUTED, layout, roundRect, text } from './render-shared.js';

export function drawChartMap(R, view, mx, my, cell) {
  const state = view.state;
  const level = state.level;
  const theme = floorThemeForLevel(level);
  const mw = cell * level.w;
  const mh = cell * level.h;
  roundRect(R, mx - 6, my - 6, mw + 12, mh + 12, 8);
  R.ctx.fillStyle = 'rgba(10, 20, 30, 0.92)';
  R.ctx.fill();
  R.ctx.strokeStyle = theme.accent + '99';
  R.ctx.lineWidth = 1.4;
  R.ctx.stroke();
  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      const i = y * level.w + x;
      if (!state.explored[i]) continue;
      const ch = level.rows[y][x];
      const fogDim = 1 - state.fog[i] * 0.55;
      R.ctx.fillStyle = ch === '#' || ch === 'T' ? theme.chart : `rgba(150,180,200,${0.55 + fogDim * 0.45})`;
      R.ctx.fillRect(mx + x * cell, my + y * cell, cell - 0.5, cell - 0.5);
    }
  }
  R.ctx.fillStyle = GOLD;
  R.ctx.beginPath();
  R.ctx.arc(mx + (level.tower.x + 0.5) * cell, my + (level.tower.y + 0.5) * cell, Math.max(2, cell * 0.4), 0, Math.PI * 2);
  R.ctx.fill();
  for (const b of state.beacons) {
    R.ctx.fillStyle = b.lit ? GOLD : 'rgba(200,215,225,0.85)';
    R.ctx.beginPath();
    R.ctx.arc(mx + (b.x + 0.5) * cell, my + (b.y + 0.5) * cell, Math.max(1.8, cell * 0.34), 0, Math.PI * 2);
    R.ctx.fill();
  }
  const ex = mx + (level.exit.x + 0.5) * cell;
  const ey = my + (level.exit.y + 0.5) * cell;
  R.ctx.save();
  R.ctx.translate(ex, ey);
  R.ctx.rotate(Math.PI / 4);
  const s = Math.max(4.5, cell * 0.95);
  R.ctx.fillStyle = state.exitActive ? GOLD : '#eef6fb';
  R.ctx.strokeStyle = state.exitActive ? '#7a5a12' : '#10202e';
  R.ctx.lineWidth = 1.4;
  R.ctx.beginPath();
  R.ctx.rect(-s / 2, -s / 2, s, s);
  R.ctx.fill();
  R.ctx.stroke();
  R.ctx.restore();
  R.ctx.strokeStyle = state.exitActive ? 'rgba(255,214,120,0.95)' : 'rgba(220,235,245,0.75)';
  R.ctx.lineWidth = 1.2;
  R.ctx.beginPath();
  R.ctx.arc(ex, ey, Math.max(4, cell * 0.85), 0, Math.PI * 2);
  R.ctx.stroke();
  const info = routeInfo(R, state);
  if (info.path && info.path.length > 1) {
    R.ctx.strokeStyle = 'rgba(255,196,80,0.85)';
    R.ctx.lineWidth = Math.max(1.6, cell * 0.28);
    R.ctx.setLineDash([cell * 0.7, cell * 0.5]);
    R.ctx.beginPath();
    R.ctx.moveTo(mx + state.player.x * cell, my + state.player.y * cell);
    for (let i = 1; i < info.path.length; i++) R.ctx.lineTo(mx + (info.path[i].x + 0.5) * cell, my + (info.path[i].y + 0.5) * cell);
    R.ctx.stroke();
    R.ctx.setLineDash([]);
  }
  if (info.target && !state.exitActive) {
    R.ctx.strokeStyle = 'rgba(255,214,120,0.95)';
    R.ctx.lineWidth = 1.8;
    R.ctx.beginPath();
    R.ctx.arc(mx + (info.target.x + 0.5) * cell, my + (info.target.y + 0.5) * cell, Math.max(4, cell * 0.95), 0, Math.PI * 2);
    R.ctx.stroke();
  }
  R.ctx.strokeStyle = '#ffd98a';
  R.ctx.lineWidth = 1.8;
  R.ctx.beginPath();
  R.ctx.arc(mx + state.player.x * cell, my + state.player.y * cell, Math.max(3.4, cell * 0.62), 0, Math.PI * 2);
  R.ctx.stroke();
  R.ctx.fillStyle = '#ffffff';
  R.ctx.beginPath();
  R.ctx.arc(mx + state.player.x * cell, my + state.player.y * cell, Math.max(2, cell * 0.36), 0, Math.PI * 2);
  R.ctx.fill();
  return { mw, mh };
}

export function railSectionLabel(R, label, x, y) {
  text(R, label, x, y, 12.5, GOLD, 'left', 900);
  R.ctx.fillStyle = 'rgba(232,179,75,0.35)';
  R.ctx.fillRect(x + R.ctx.measureText(label).width + 10, y - 1, 60, 2);
}

export function drawRail(R, view, rect, now) {
  const state = view.state;
  const level = state.level;
  const L = layout(R);
  if (!L.railW) {
    // Narrow frame: chart floats over the maze corner instead of a rail.
    const cell = Math.max(3.5, Math.min(11.5, 192 / Math.max(level.w, level.h), (R.viewW * 0.45) / level.w));
    const mx = R.viewW - cell * level.w - 14;
    const my = L.top + 10;
    const { mw, mh } = drawChartMap(R, view, mx, my, cell);
    const chartPct = Math.round(coverageOf(state) * 100);
    text(R, `CHARTED ${chartPct}%${state.compass ? ' - COMPASS' : ''}`, mx + mw / 2, my + mh + 20, 15, GOLD, 'center', 800);
    return;
  }
  const x = L.railX;
  const w = L.railW;
  const pad = 16;
  R.ctx.fillStyle = 'rgba(7, 13, 20, 0.94)';
  R.ctx.fillRect(x, L.top, w, L.bottom - L.top);
  R.ctx.fillStyle = 'rgba(232,179,75,0.6)';
  R.ctx.fillRect(x, L.top, 2, L.bottom - L.top);
  const session = view.session ?? { label: '' };
  let y = L.top + 20;
  text(R, 'HARBOR CHART', x + pad, y, 15, GOLD, 'left', 900);
  text(R, session.label ?? '', x + w - pad, y, 12, MUTED, 'right', 700);
  y += 16;
  const cell = Math.min((w - pad * 2 - 12) / level.w, 168 / level.h);
  const mx = x + (w - cell * level.w) / 2;
  const { mh } = drawChartMap(R, view, mx, y + 6, cell);
  y += mh + 26;
  const chartPct = Math.round(coverageOf(state) * 100);
  text(R, `CHARTED ${chartPct}%`, x + pad, y, chartPct >= 100 ? 29 : 34, GOLD, 'left', 900);
  text(R, state.compass ? 'COMPASS ON' : 'NO COMPASS', x + w - pad, y, 14, state.compass ? '#ffd98a' : MUTED, 'right', 800);
  y += 18;
  roundRect(R, x + pad, y + 4, w - pad * 2, 12, 6);
  R.ctx.fillStyle = 'rgba(255,255,255,0.1)';
  R.ctx.fill();
  if (chartPct > 0) {
    roundRect(R, x + pad, y + 4, Math.max(12, ((w - pad * 2) * chartPct) / 100), 12, 6);
    R.ctx.fillStyle = GOLD;
    R.ctx.fill();
  }
  y += 30;
  // Goal: the arithmetic a player prices every lane with.
  railSectionLabel(R, 'GOAL', x + pad, y);
  y += 24;
  const litCount = state.beacons.filter((b) => b.lit).length;
  const info = routeInfo(R, state);
  const goalMain = state.exitActive
    ? `Sail home - EXIT ${info.distExit ?? '-'} steps`
    : `Light beacons ${litCount}/${state.beacons.length}`;
  text(R, goalMain, x + pad, y, 24, INK, 'left', 800);
  y += 16;
  // Decision arithmetic as two big-number chips: price every lane before sailing it.
  const chipW = (w - pad * 2 - 10) / 2;
  const chips = state.exitActive
    ? [['EXIT', `${info.distExit ?? '-'} steps`, '#c9f7a3'], ['BEACONS', `${litCount}/${state.beacons.length} lit`, GOLD]]
    : [[`NEXT BEACON ${info.arrow}`, `${info.distBeacon ?? '-'} steps`, '#ffd98a'], ['EXIT', `${info.distExit ?? '-'} steps`, INK]];
  chips.forEach(([label, value, color], i) => {
    const cx0 = x + pad + i * (chipW + 10);
    roundRect(R, cx0, y, chipW, 58, 10);
    R.ctx.fillStyle = 'rgba(16, 28, 39, 0.92)';
    R.ctx.fill();
    R.ctx.strokeStyle = i === 0 ? 'rgba(255,217,138,0.65)' : 'rgba(157,179,193,0.4)';
    R.ctx.lineWidth = i === 0 ? 1.6 : 1;
    R.ctx.stroke();
    text(R, label, cx0 + 12, y + 16, 11.5, MUTED, 'left', 800);
    text(R, value, cx0 + 12, y + 40, 27, color, 'left', 900);
  });
  y += 58 + 18;
  text(R, mechanismLine(R, state), x + pad, y, 13.5, MUTED, 'left', 700);
  y += 20;
  // Threat readout: nearest active wraith / diving crow, in steps the player can price.
  const threats = [];
  for (const wr of state.wraiths ?? []) {
    if (!wr.petrified) threats.push(Math.round(Math.hypot(wr.x - state.player.x, wr.y - state.player.y)));
  }
  const diving = (state.crows ?? []).some((cr) => cr.mode === 'dive');
  const threatText = diving
    ? 'CROW DIVING - GO DARK OR FLARE'
    : threats.length
      ? `NEAREST WRAITH ${Math.min(...threats)} CELLS - BEAM STONES IT`
      : 'NO ACTIVE THREAT IN THE FOG';
  text(R, threatText, x + pad, y, 13.5, diving || (threats.length && Math.min(...threats) <= 4) ? '#ff9a7a' : '#8fb8a8', 'left', 800);
  y += 26;
  // Tools with real icons and counts.
  railSectionLabel(R, 'TOOLS', x + pad, y);
  y += 14;
  const toolCards = [
    { name: 'Flare', count: `x${state.flaresCarried ?? 0} [F]`, draw: (cx, cy) => drawFlarePickup(R, 0, 0, (v) => cx + (v - 0.5) * 46, (v) => cy + (v - 0.5) * 46, 46, now) },
    { name: 'Anchor', count: `x${state.anchorsCarried ?? 0} [G]`, draw: (cx, cy) => drawAnchorShape(R, cx, cy, 46, '#7fe6d2') },
    { name: 'Mirror', count: `x${state.mirrorsCarried} [Q/E]`, draw: (cx, cy) => drawMirror(R, 0, 0, '/', true, (v) => cx + (v - 0.5) * 46, (v) => cy + (v - 0.5) * 46, 46) },
    { name: 'Compass', count: state.compass ? 'ON' : 'find it', draw: (cx, cy) => drawCompassPickup(R, 0, 0, (v) => cx + (v - 0.5) * 46, (v) => cy + (v - 0.5) * 46, 46, now) },
  ];
  const cardW = (w - pad * 2 - 24) / 4;
  toolCards.forEach((card, i) => {
    const cx0 = x + pad + i * (cardW + 8);
    roundRect(R, cx0, y, cardW, 96, 10);
    R.ctx.fillStyle = 'rgba(16, 28, 39, 0.9)';
    R.ctx.fill();
    R.ctx.strokeStyle = 'rgba(157,179,193,0.4)';
    R.ctx.lineWidth = 1;
    R.ctx.stroke();
    card.draw(cx0 + cardW / 2, y + 32);
    text(R, card.name, cx0 + cardW / 2, y + 66, 14, INK, 'center', 700);
    text(R, card.count, cx0 + cardW / 2, y + 84, 15, GOLD, 'center', 800);
  });
  y += 96 + 22;
  // Floor identity chip: landmark entity + floor name in the floor accent.
  // (The icon legend moved to the Atlas, where it is a reference, not clutter.)
  const theme = floorThemeForLevel(level);
  const floorIdx = floorIndexForLevel(level);
  roundRect(R, x + pad, y, w - pad * 2, 62, 10);
  R.ctx.fillStyle = 'rgba(16, 28, 39, 0.9)';
  R.ctx.fill();
  R.ctx.strokeStyle = theme.accent + 'aa';
  R.ctx.lineWidth = 1.4;
  R.ctx.stroke();
  drawLandmark(R.ctx, theme.landmark, x + pad + 34, y + 31, 24, theme.accent);
  text(R, `FLOOR ${floorIdx + 1}/8`, x + pad + 68, y + 22, 13, theme.accent, 'left', 900);
  text(R, theme.name, x + pad + 68, y + 44, 19, INK, 'left', 800);
  y += 62 + 18;
  if (y + 14 < L.bottom) text(R, 'WASD sail · Space hold beam · R restart · Esc pause', x + w / 2, y, 12.5, MUTED, 'center', 600);
  void rect;
}
