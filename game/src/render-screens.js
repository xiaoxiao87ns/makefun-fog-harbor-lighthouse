// Full screens: harbor backdrop, title, help panel and the 8-floor Atlas
// select screen (floor tabs, maze-thumbnail cards, icon legend strip).
import { drawLandmark } from './art.js';
import { FLOOR_THEMES, SERIF_FONT, UI_FONT } from './theme.js';
import { drawCrowShape, drawWraith } from './render-actors.js';
import { drawBeacon, drawMirror } from './render-props.js';
import { drawCrystalShape, drawCurrentChevron, drawExitIcon, drawKeyShape } from './render-terrain.js';
import { drawCountStrip } from './render-hud.js';
import { COUNT_H, GOLD, INK, MUTED, PANEL, button, glowCircle, hash2, roundRect, text } from './render-shared.js';

export function drawHarborBackdrop(R, now, dim = 0, reduceFlicker = false) {
  const grad = R.ctx.createLinearGradient(0, 0, 0, R.viewH);
  grad.addColorStop(0, '#081422');
  grad.addColorStop(0.55, '#16303f');
  grad.addColorStop(0.72, '#1d3d4c');
  grad.addColorStop(1, '#0d1c28');
  R.ctx.fillStyle = grad;
  R.ctx.fillRect(0, 0, R.viewW, R.viewH);
  // Stars.
  R.ctx.fillStyle = 'rgba(220,235,250,0.8)';
  for (let i = 0; i < 90; i++) {
    const sx = hash2(i, 7) * R.viewW;
    const sy = hash2(i, 13) * R.viewH * 0.5;
    const tw = 0.4 + 0.6 * hash2(i, 29);
    R.ctx.globalAlpha = tw * (reduceFlicker ? 0.75 : 0.5 + 0.5 * Math.sin(now * 0.8 + i));
    R.ctx.fillRect(sx, sy, 1.6, 1.6);
  }
  R.ctx.globalAlpha = 1;
  // Moon.
  const mx = R.viewW * 0.12;
  const my = R.viewH * 0.16;
  glowCircle(R, mx, my, 46, 'rgba(230,240,255,0.9)', 0.35);
  R.ctx.fillStyle = '#e8eef4';
  R.ctx.beginPath();
  R.ctx.arc(mx, my, 21, 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.fillStyle = '#0d1c2c';
  R.ctx.beginPath();
  R.ctx.arc(mx + 9, my - 5, 17, 0, Math.PI * 2);
  R.ctx.fill();
  // Far shore silhouette with lit windows.
  const horizon = R.viewH * 0.66;
  R.ctx.fillStyle = '#0a1826';
  R.ctx.beginPath();
  R.ctx.moveTo(0, horizon);
  for (let x = 0; x <= R.viewW; x += 40) {
    R.ctx.lineTo(x, horizon - 14 - hash2(x, 3) * 26);
  }
  R.ctx.lineTo(R.viewW, horizon + 4);
  R.ctx.closePath();
  R.ctx.fill();
  R.ctx.fillStyle = 'rgba(255,190,90,0.75)';
  for (let i = 0; i < 46; i++) {
    const wx = hash2(i, 41) * R.viewW;
    const wy = horizon - 4 - hash2(i, 43) * 22;
    R.ctx.fillRect(wx, wy, 2.4, 3);
  }
  // Water with moon glitter.
  R.ctx.fillStyle = '#10222f';
  R.ctx.fillRect(0, horizon + 3, R.viewW, R.viewH - horizon);
  R.ctx.strokeStyle = 'rgba(200,225,245,0.35)';
  for (let i = 0; i < 60; i++) {
    const wy = horizon + 8 + hash2(i, 53) * (R.viewH - horizon - 16);
    const spread = 30 + (wy - horizon) * 0.5;
    const wx = mx + (hash2(i, 59) - 0.5) * spread * 2 + Math.sin(now * 1.4 + i * 1.7) * 4;
    const len = 5 + hash2(i, 61) * 14;
    R.ctx.globalAlpha = 0.25 + 0.3 * hash2(i, 67);
    R.ctx.beginPath();
    R.ctx.moveTo(wx - len / 2, wy);
    R.ctx.lineTo(wx + len / 2, wy);
    R.ctx.stroke();
  }
  R.ctx.globalAlpha = 1;
  if (dim > 0) {
    R.ctx.fillStyle = `rgba(4, 9, 15, ${dim})`;
    R.ctx.fillRect(0, 0, R.viewW, R.viewH);
  }
}

export function drawBackdropLighthouse(R, now, reduceFlicker) {
  const baseX = R.viewW * 0.8;
  const baseY = R.viewH * 0.78;
  const topY = R.viewH * 0.2;
  const wBase = 54;
  const wTop = 30;
  // Rotating beams behind the tower.
  const ang = reduceFlicker ? 0.6 : now * 0.35;
  R.ctx.save();
  R.ctx.globalCompositeOperation = 'lighter';
  for (const [a, alpha] of [[ang, 0.16], [ang + Math.PI, 0.16], [ang + Math.PI / 2, 0.07], [ang - Math.PI / 2, 0.07]]) {
    const len = R.viewW * 0.42;
    const spread = 0.09;
    R.ctx.fillStyle = `rgba(255, 210, 110, ${alpha})`;
    R.ctx.beginPath();
    R.ctx.moveTo(baseX, topY + 26);
    R.ctx.lineTo(baseX + Math.cos(a - spread) * len, topY + 26 + Math.sin(a - spread) * len * 0.32);
    R.ctx.lineTo(baseX + Math.cos(a + spread) * len, topY + 26 + Math.sin(a + spread) * len * 0.32);
    R.ctx.closePath();
    R.ctx.fill();
  }
  R.ctx.restore();
  // Striped shaft.
  R.ctx.beginPath();
  R.ctx.moveTo(baseX - wBase / 2, baseY);
  R.ctx.lineTo(baseX - wTop / 2, topY + 34);
  R.ctx.lineTo(baseX + wTop / 2, topY + 34);
  R.ctx.lineTo(baseX + wBase / 2, baseY);
  R.ctx.closePath();
  R.ctx.fillStyle = '#c9c0ae';
  R.ctx.fill();
  R.ctx.save();
  R.ctx.clip();
  R.ctx.fillStyle = '#8a4a3d';
  for (let i = 0; i < 4; i++) R.ctx.fillRect(baseX - wBase, topY + 60 + i * (baseY - topY) * 0.2, wBase * 2, 22);
  R.ctx.restore();
  // Lamp room and roof.
  const flick = reduceFlicker ? 1 : 0.94 + 0.06 * Math.sin(now * 11);
  glowCircle(R, baseX, topY + 26, 60, 'rgba(255,214,130,0.95)', 0.5 * flick);
  R.ctx.fillStyle = '#ffe2a0';
  R.ctx.beginPath();
  R.ctx.arc(baseX, topY + 26, 13, 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.fillStyle = '#33291f';
  R.ctx.beginPath();
  R.ctx.moveTo(baseX - 26, topY + 12);
  R.ctx.lineTo(baseX, topY - 22);
  R.ctx.lineTo(baseX + 26, topY + 12);
  R.ctx.closePath();
  R.ctx.fill();
  R.ctx.fillStyle = '#241d16';
  R.ctx.fillRect(baseX - 30, baseY - 8, 60, 12);
}

export function drawToggleRow(R, x, y, settings, totalW = 462) {
  const w = Math.max(72, (totalW - 24) / 3);
  const h = 34;
  const flickerLabel = w < 120 ? `Calm ${settings.reduceFlicker ? 'On' : 'Off'}` : `Reduce Flicker ${settings.reduceFlicker ? 'On' : 'Off'}`;
  button(R, 'toggle-flicker', flickerLabel, x, y, w, h);
  button(R, 'toggle-music', `Music ${settings.musicMuted ? 'Off' : 'On'}`, x + w + 12, y, w, h);
  button(R, 'toggle-sound', `SFX ${settings.muted ? 'Off' : 'On'}`, x + (w + 12) * 2, y, w, h);
}

export function drawTitle(R, view, now) {
  drawHarborBackdrop(R, now, 0, view.settings.reduceFlicker);
  drawBackdropLighthouse(R, now, view.settings.reduceFlicker);
  // Wide frames keep the composed left-of-lighthouse layout; narrow or short
  // frames center the column, drop the side notes and compress the stack so
  // every mode button and toggle stays on screen and clickable.
  const narrow = R.viewW < 900;
  const short = R.viewH < 700;
  const cx = narrow ? R.viewW / 2 : R.viewW * 0.35;
  const titleY = short ? 46 : R.viewH * 0.15;
  const titleScale = short ? 0.78 : 1;
  text(R, 'FOG HARBOR', cx, titleY, Math.min(56, R.viewW * (narrow ? 0.11 : 0.055)) * titleScale, '#f3e9d2', 'center', 700, SERIF_FONT);
  text(R, 'LIGHTHOUSE', cx, titleY + 56 * titleScale, Math.min(40, R.viewW * (narrow ? 0.08 : 0.04)) * titleScale, GOLD, 'center', 700, SERIF_FONT);
  text(R, 'LIGHT IS YOUR MAP', cx, titleY + 94 * titleScale, 19 * titleScale, '#ffd98a', 'center', 900);
  text(R, '124 NIGHTS \u00b7 8 FLOORS \u00b7 4 MODES \u00b7 15 MECHANISMS', cx, titleY + 120 * titleScale, Math.min(17, R.viewW * 0.042) * titleScale, GOLD, 'center', 900);
  if (!short) text(R, 'Campaign - Daily - Endless - Time Attack', cx, titleY + 144, 14.5, '#c7d6df', 'center', 700);
  const bw = Math.min(252, R.viewW - 32);
  const bx = cx - bw / 2;
  let by = short ? titleY + 142 : R.viewH * 0.40;
  const step = Math.max(38, Math.min(52, (R.viewH - by - 92) / 6));
  const modeBtn = (id, label, sub, primary = false) => {
    button(R, id, label, bx, by, bw, step - 10, primary);
    if (sub && !narrow) text(R, sub, bx + bw + 14, by + 22, 13, MUTED, 'left', 600);
    by += step;
  };
  modeBtn('start', 'Campaign: Set Sail', '124 nights, 8 floors', true);
  modeBtn('select', 'Choose Night', 'all 124 harbors');
  modeBtn('daily', `Daily Night ${view.todayStr ?? ''}`, view.bests?.daily ? `best ${view.bests.daily}` : 'one shared maze');
  modeBtn('endless', 'Endless Nights', view.bests?.endless ? `best ${view.bests.endless}` : 'descend, score carries');
  modeBtn('timeattack', 'Time Attack', view.bests?.timeattack ? `best ${view.bests.timeattack}` : '+12s per beacon');
  modeBtn('help', 'How to Play', 'flare F - anchor G');
  const toggleW = Math.min(462, R.viewW - 24);
  drawToggleRow(R, Math.max(12, cx - toggleW / 2), by + 2, view.settings, toggleW);
  text(R, narrow ? 'WASD move - Space hold - Q/E mirror - F/G tools - Esc pause'
    : 'WASD move - Space hold beam - Q/E mirror - F flare - G anchor - R restart - Esc pause - M mute',
  cx, R.viewH - 18, narrow ? 12 : 13, MUTED);
  if (view.showHelp) drawHelpPanel(R);
}

export function drawHelpPanel(R) {
  const w = Math.min(700, R.viewW - 40);
  const h = w < 640 ? R.viewH - 16 : Math.min(600, R.viewH - 40);
  const x = (R.viewW - w) / 2;
  const y = (R.viewH - h) / 2;
  R.buttons.push({ id: 'help-close', x, y, w, h });
  roundRect(R, x, y, w, h, 14);
  R.ctx.fillStyle = PANEL;
  R.ctx.fill();
  R.ctx.strokeStyle = 'rgba(232,179,75,0.6)';
  R.ctx.lineWidth = 1.5;
  R.ctx.stroke();
  text(R, 'How to Play', R.viewW / 2, y + 34, 22, GOLD, 'center', 700);
  const lines = [
    ['Move', 'WASD / Arrow keys (touch: left-half joystick)'],
    ['Hold beam (Space)', 'Freeze the rotating beam for 3.5 s to keep a lane lit. Burns oil.'],
    ['Mirrors (Q / E)', 'Q places / retrieves a bronze mirror on your cell, E rotates its face.'],
    ['Flare (F)', 'Fire a signal flare: burns fog back in a wide ring, stones wraiths inside.'],
    ['Anchor (G)', 'Drop an anchor ward: 14 s of safe water, wraiths inside turn to stone.'],
    ['Compass', 'Pick up the brass compass and the gold route draws itself. +150.'],
    ['Currents / Whirlpools', 'Teal chevrons push your hull; whirlpools swirl it. Thrust across both.'],
    ['Braziers', 'Sail over one to light it forever: permanent safe water, wraiths stone inside.'],
    ['Storm crows', 'They hunt only a boat in beam-light. Go dark or flare them off.'],
    ['Prism crystals', 'The beam splits into two right-angle rays at a crystal.'],
    ['Key + chain gate', 'Fetch the brass key, then unlock the chain gate to pass.'],
    ['Floors', '124 nights across 8 floors. Clear every night of a floor to unlock the next.'],
    ['Modes', 'Campaign 124 / Daily date-seed / Endless / Time Attack +12s beacons.'],
    ['Restart (R)', 'Back to this night\'s start dock.'],
    ['Pause (Esc/P)', 'Pause menu. M mutes sound. Music and SFX toggle separately.'],
    ['', ''],
    ['Goal', 'Light every beacon buoy, wake the exit buoy, and sail home.'],
    ['', 'Wraiths move only in darkness and stone in beam-light. Touching one washes you back, -15 oil.'],
    ['', 'Tide gates swing on a beat (ring = countdown). The ferry bridge rides its channel; step aboard to cross.'],
    ['', 'Your wake glows as you travel; fog creeps back, but charted outlines stay on the minimap.'],
    ['', 'Stars reward fast times, oil in reserve, and wide charting.'],
  ];
  let ly = y + (w < 640 ? 48 : 68);
  const headW = w < 640 ? 92 : 150;
  const bodySize = w < 640 ? 10.5 : 13.5;
  for (const [head, body] of lines) {
    const shortHeads = { 'Hold beam (Space)': 'Hold (Space)', 'Currents / Whirlpools': 'Currents', 'Key + chain gate': 'Key + gate', 'Prism crystals': 'Crystals' };
    if (head) text(R, w < 640 ? (shortHeads[head] ?? head) : head, x + (w < 640 ? 16 : 28), ly, w < 640 ? 11 : 14, GOLD, 'left', 700);
    if (body) {
      // Wrap the body into the panel instead of painting past its edge.
      const bodyX = x + (w < 640 ? 16 : 28) + (head ? headW : 0);
      const maxW = x + w - 20 - bodyX;
      R.ctx.font = `400 ${bodySize}px ${UI_FONT}`;
      const words = body.split(' ');
      let line = '';
      for (const word of words) {
        const trial = line ? `${line} ${word}` : word;
        if (R.ctx.measureText(trial).width > maxW && line) {
          text(R, line, bodyX, ly, bodySize, INK, 'left', 400);
          ly += w < 640 ? 13.5 : 19;
          line = word;
        } else line = trial;
      }
      if (line) text(R, line, bodyX, ly, bodySize, INK, 'left', 400);
    }
    ly += head === '' && body === '' ? 6 : w < 640 ? 16.5 : 25;
    if (ly > y + h - 28) break;
  }
  text(R, 'Click anywhere to close', R.viewW / 2, y + h - (w < 640 ? 13 : 24), w < 640 ? 11 : 13, MUTED);
}

export function starRow(R, x, y, stars, size) {
  R.ctx.font = `${size}px ${UI_FONT}`;
  R.ctx.textAlign = 'center';
  R.ctx.textBaseline = 'middle';
  for (let i = 0; i < 3; i++) {
    R.ctx.fillStyle = i < stars ? GOLD : 'rgba(140,155,168,0.45)';
    R.ctx.fillText(i < stars ? '★' : '☆', x + (i - 1) * size * 1.15, y);
  }
}

export function drawSelect(R, view, now) {
  drawHarborBackdrop(R, now, 0.35, view.settings.reduceFlicker);
  const floors = view.floors ?? [];
  const sel = Math.max(0, Math.min(floors.length - 1, view.selectFloor ?? 0));
  const fitSize = (str, size, weight, font) => {
    R.ctx.font = `${weight} ${size}px ${font}`;
    const w = R.ctx.measureText(str).width;
    return w > R.viewW - 16 ? Math.max(9, (size * (R.viewW - 16)) / w) : size;
  };
  text(R, 'HARBOR ATLAS - CHOOSE YOUR NIGHT', R.viewW / 2, 38,
    fitSize('HARBOR ATLAS - CHOOSE YOUR NIGHT', 29, 700, SERIF_FONT), '#f3e9d2', 'center', 700, SERIF_FONT);
  text(R, 'LIGHT IS YOUR MAP - 124 NIGHTS ACROSS 8 FLOORS - 4 MODES - 15 MECHANISMS', R.viewW / 2, 66,
    fitSize('LIGHT IS YOUR MAP - 124 NIGHTS ACROSS 8 FLOORS - 4 MODES - 15 MECHANISMS', 14.5, 800, UI_FONT), GOLD, 'center', 800);
  // Floor tabs: the tower structure at a glance, with stars and locks.
  const shortSelect = R.viewH < 640;
  const tabY = shortSelect ? 76 : 84;
  const tabH = shortSelect ? 46 : 58;
  const tabW = Math.min(148, (R.viewW - 48) / Math.max(1, floors.length));
  const tabsW = tabW * floors.length;
  const tx0 = (R.viewW - tabsW) / 2;
  floors.forEach((floor, i) => {
    const tx = tx0 + i * tabW;
    const ty = tabY;
    R.buttons.push({ id: `floor:${i}`, x: tx + 3, y: ty, w: tabW - 6, h: tabH });
    roundRect(R, tx + 3, ty, tabW - 6, tabH, 10);
    R.ctx.fillStyle = i === sel ? 'rgba(122,84,20,0.92)' : floor.unlocked ? 'rgba(13, 24, 35, 0.9)' : 'rgba(10, 14, 20, 0.75)';
    R.ctx.fill();
    const ftheme = FLOOR_THEMES[i];
    R.ctx.strokeStyle = i === sel ? ftheme.accent : floor.complete ? 'rgba(159,232,112,0.7)' : 'rgba(157,179,193,0.4)';
    R.ctx.lineWidth = i === sel ? 2.4 : 1.2;
    R.ctx.stroke();
    // Floor accent bar + landmark glyph: each floor's identity on its tab.
    R.ctx.fillStyle = ftheme.accent;
    R.ctx.fillRect(tx + 10, ty + 5, tabW - 26, 3);
    R.ctx.save();
    if (!floor.unlocked) R.ctx.globalAlpha = 0.45;
    const narrowTab = tabW < 92;
    drawLandmark(R.ctx, ftheme.landmark, tx + (narrowTab ? 15 : 24), ty + tabH / 2 + 4, narrowTab ? 11 : 15, ftheme.accent);
    R.ctx.restore();
    const tabTextX = tx + tabW / 2 + (narrowTab ? 8 : 14);
    text(R, narrowTab ? `${i + 1}` : `FLOOR ${i + 1}`, tabTextX, ty + (shortSelect ? 16 : 20), 13, floor.unlocked ? '#ffd98a' : MUTED, 'center', 900);
    const sub = !floor.unlocked ? 'LOCKED' : floor.complete ? `CLEAR ${floor.rating} - ${floor.stars}/${floor.maxStars}` : `${floor.stars}/${floor.maxStars} stars`;
    text(R, narrowTab ? (floor.unlocked ? `${floor.stars}/${floor.maxStars}` : 'lock') : sub, tabTextX, ty + (shortSelect ? 33 : 38), 11, floor.complete ? '#c9f7a3' : '#c7d6df', 'center', 700);
    if (!shortSelect && !narrowTab) text(R, `nights ${floor.from + 1}-${floor.to + 1}`, tabTextX, ty + 51, 10.5, MUTED, 'center', 600);
  });
  const floor = floors[sel];
  if (!floor) return;
  const selTheme = FLOOR_THEMES[sel];
  const nameY = shortSelect ? 140 : 162;
  if (R.viewW >= 640) {
    drawLandmark(R.ctx, selTheme.landmark, R.viewW / 2 - 252, nameY - 2, 20, selTheme.accent);
    drawLandmark(R.ctx, selTheme.landmark, R.viewW / 2 + 252, nameY - 2, 20, selTheme.accent);
  }
  text(R, floor.name.toUpperCase(), R.viewW / 2, nameY, Math.min(21, R.viewW * 0.052), INK, 'center', 800);
  text(R, floor.unlocked ? floor.theme : `Clear every night of Floor ${sel} to unlock this floor.`, R.viewW / 2, nameY + 23, Math.min(14, R.viewW * 0.037), MUTED, 'center', 600);
  // Floor star progress bar: the tower climb, priced at a glance.
  const barW = Math.min(520, R.viewW - (R.viewW < 700 ? 176 : 120));
  const barX = (R.viewW - barW) / 2;
  const barY = shortSelect ? 174 : 196;
  roundRect(R, barX, barY, barW, 9, 4.5);
  R.ctx.fillStyle = 'rgba(255,255,255,0.10)';
  R.ctx.fill();
  const frac = floor.maxStars ? floor.stars / floor.maxStars : 0;
  if (frac > 0) {
    roundRect(R, barX, barY, Math.max(9, barW * frac), 9, 4.5);
    R.ctx.fillStyle = floor.complete ? '#9fe870' : selTheme.accent;
    R.ctx.fill();
  }
  text(R, `${floor.stars}/${floor.maxStars} STARS`, barX + barW + 12, barY + 5, 12, GOLD, 'left', 800);
  const count = floor.to - floor.from + 1;
  const cols = R.viewW < 560 ? 3 : count > 16 ? 6 : 4;
  const rows = Math.ceil(count / cols);
  const gap = 10;
  const cardW = Math.min(cols === 6 ? 198 : 272, (R.viewW - 48 - gap * (cols - 1)) / cols);
  const cardH = Math.max(46, Math.min(112, (R.viewH - (shortSelect ? 300 : 448)) / rows));
  const gridW = cols * cardW + (cols - 1) * gap;
  const gridH = rows * cardH + (rows - 1) * gap;
  const ox = (R.viewW - gridW) / 2;
  const oy = shortSelect ? 192 : 216;
  for (let k = 0; k < count; k++) {
    const i = floor.from + k;
    const cx = ox + (k % cols) * (cardW + gap);
    const cy = oy + Math.floor(k / cols) * (cardH + gap);
    if (floor.unlocked) R.buttons.push({ id: `level:${i}`, x: cx, y: cy, w: cardW, h: cardH });
    roundRect(R, cx, cy, cardW, cardH, 10);
    R.ctx.fillStyle = !floor.unlocked ? 'rgba(10, 14, 20, 0.8)' : selTheme.waterDeep + 'e6';
    R.ctx.fill();
    R.ctx.strokeStyle = !floor.unlocked ? 'rgba(120,135,150,0.3)' : selTheme.accent + '99';
    R.ctx.lineWidth = 1.2;
    R.ctx.stroke();
    if (cardW >= 130) text(R, `NIGHT ${i + 1}`, cx + 12, cy + 15, 11, floor.unlocked ? GOLD : MUTED, 'left', 800);
    R.ctx.save();
    R.ctx.globalAlpha = floor.unlocked ? 0.5 : 0.25;
    drawLandmark(R.ctx, selTheme.landmark, cx + cardW - 22, cy + cardH - 20, 14, selTheme.accent);
    R.ctx.restore();
    const stars = view.progress.stars[i] ?? 0;
    if (stars > 0) starRow(R, cx + cardW - 34, cy + 15, stars, 13);
    if (!floor.unlocked) {
      text(R, 'LOCKED', cx + cardW / 2, cy + cardH * 0.55, 15, MUTED, 'center', 800);
      continue;
    }
    // Real maze thumbnail: the harbor you are about to sail, beacons and exit marked.
    const thumb = view.levelThumbs?.[i];
    let textX = cx + cardW / 2;
    if (thumb && cardW > 190) {
      const tw = 92;
      const th = cardH - 38;
      const tx = cx + 12;
      const ty = cy + 28;
      const cell = Math.min(tw / thumb.w, th / thumb.h);
      const mw = cell * thumb.w;
      const mh = cell * thumb.h;
      const mx = tx + (tw - mw) / 2;
      const my = ty + (th - mh) / 2;
      roundRect(R, tx - 3, ty - 3, tw + 6, th + 6, 6);
      R.ctx.fillStyle = 'rgba(6,14,22,0.85)';
      R.ctx.fill();
      for (let yy = 0; yy < thumb.h; yy++) {
        for (let xx = 0; xx < thumb.w; xx++) {
          const ch = thumb.rows[yy][xx];
          R.ctx.fillStyle = ch === '#' || ch === 'T' ? selTheme.chart : selTheme.floorSlab;
          R.ctx.fillRect(mx + xx * cell, my + yy * cell, Math.max(1, cell - 0.4), Math.max(1, cell - 0.4));
        }
      }
      R.ctx.fillStyle = GOLD;
      for (const b of thumb.beacons) {
        R.ctx.beginPath();
        R.ctx.arc(mx + (b.x + 0.5) * cell, my + (b.y + 0.5) * cell, 2.2, 0, Math.PI * 2);
        R.ctx.fill();
      }
      R.ctx.fillStyle = '#eef6fb';
      R.ctx.beginPath();
      R.ctx.arc(mx + (thumb.exit.x + 0.5) * cell, my + (thumb.exit.y + 0.5) * cell, 2.6, 0, Math.PI * 2);
      R.ctx.fill();
      textX = cx + 116 + (cardW - 116) / 2;
    }
    const cardLabel = cardW < 130 ? `${i + 1}. ${view.levelNames[i]}` : view.levelNames[i];
    let nameSize = cardW < 130 ? 11 : view.levelNames[i].length > 16 ? 13 : 16;
    R.ctx.font = `700 ${nameSize}px ${UI_FONT}`;
    const labelW = R.ctx.measureText(cardLabel).width;
    const labelAvail = cardW >= 130 && thumb && cardW > 190 ? cardW - 124 : cardW - 14;
    if (labelW > labelAvail) nameSize = Math.max(8.5, (nameSize * labelAvail) / labelW);
    text(R, cardLabel, textX, cy + cardH * 0.35, nameSize, INK, 'center', 700);
    const metaBits = (view.levelMeta?.[i] ?? '').split(' - ');
    if (cardH > 64) text(R, metaBits.slice(0, 3).join(' - '), textX, cy + cardH * 0.35 + 19, 10.5, MUTED, 'center', 500);
    if (metaBits.length > 3 && cardH > 84) text(R, metaBits.slice(3).join(' - '), textX, cy + cardH * 0.35 + 34, 10.5, '#ffd98a', 'center', 600);
    if (stars === 0 && cardH > 96) text(R, 'NOT SAILED YET', textX, cy + cardH - 12, 9.5, 'rgba(157,179,193,0.65)', 'center', 700);
  }
  // Icon legend strip (moved off the in-play rail): the full reference set,
  // drawn by the same entity painters the board uses.
  const legend = [
    { name: 'Beacon', draw: (cx, cy) => drawBeacon(R, 0, 0, true, (v) => cx + (v - 0.5) * 34, (v) => cy + (v - 0.5) * 34, 34, now, view.settings.reduceFlicker) },
    { name: 'Exit', draw: (cx, cy) => drawExitIcon(R, cx, cy, 34, true) },
    { name: 'Wraith', draw: (cx, cy) => drawWraith(R, { x: 0.5, y: 0.5, petrified: false, seedOff: 0 }, (v) => cx + (v - 0.5) * 34, (v) => cy + (v - 0.5) * 34, 34, now, true) },
    { name: 'Mirror', draw: (cx, cy) => drawMirror(R, 0, 0, '\\', true, (v) => cx + (v - 0.5) * 34, (v) => cy + (v - 0.5) * 34, 34) },
    { name: 'Crow', draw: (cx, cy) => drawCrowShape(R, cx, cy, 34, now, 1, true) },
    { name: 'Crystal', draw: (cx, cy) => drawCrystalShape(R, cx, cy, 34, now, true) },
    { name: 'Key', draw: (cx, cy) => drawKeyShape(R, cx, cy, 34, now) },
    { name: 'Current', draw: (cx, cy) => drawCurrentChevron(R, cx, cy, 34, 1, 0, now) },
  ];
  const legY = oy + gridH + 12;
  const showLegend = !shortSelect && legY + 62 <= R.viewH - COUNT_H - 54;
  const legW = Math.min(1080, R.viewW - 64);
  const legX = (R.viewW - legW) / 2;
  if (showLegend) {
  roundRect(R, legX, legY, legW, 62, 10);
  R.ctx.fillStyle = 'rgba(8, 16, 24, 0.88)';
  R.ctx.fill();
  R.ctx.strokeStyle = selTheme.accent + '77';
  R.ctx.lineWidth = 1.2;
  R.ctx.stroke();
  text(R, 'LEGEND', legX + 16, legY + 31, 12, GOLD, 'left', 900);
  legend.forEach((item, i) => {
    const cx = legX + 92 + ((legW - 110) / legend.length) * (i + 0.5);
    item.draw(cx - 26, legY + 31);
    text(R, item.name, cx + 4, legY + 31, 13.5, '#c7d6df', 'left', 700);
  });
  }
  button(R, 'back-title', 'Back to Title', R.viewW / 2 - 80,
    Math.min(R.viewH - COUNT_H - 46, showLegend ? legY + 72 : oy + gridH + 10), 160, 38);
  drawCountStrip(R);
}
