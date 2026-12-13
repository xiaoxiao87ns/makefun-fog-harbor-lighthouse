// In-play HUD: climax banner, toast, big-number stat bar, mechanism strip,
// bottom route-arithmetic banner + tool bar, count strip and touch controls.
import { UI_FONT, easeOutBack } from './theme.js';
import { coverageOf } from './world.js';
import { routeInfo } from './render-board.js';
import { BANNER_H, COUNT_H, GOLD, HUD_H, INK, MUTED, STRIP_H, button, formatTime, roundRect, text } from './render-shared.js';

// Climax banner: the mid-game high point (beacon lit / exit awake / flare / compass)
// as a big-number ribbon across the top of the board, readable in a thumbnail.
export function drawClimaxBanner(R, state, rect, reduceFlicker) {
  const banner = state.banner;
  if (!banner) return;
  const age = banner.age;
  const inT = Math.min(1, age / 0.22);
  const outT = age > 2.1 ? Math.max(0, 1 - (age - 2.1) / 0.5) : 1;
  const scale = reduceFlicker ? 1 : Math.max(0.3, easeOutBack(inT));
  const w = Math.min(500, rect.wpx * 0.55) * scale;
  const h = 78 * scale;
  const cx = rect.ox + rect.wpx / 2;
  const cy = rect.oy + 54;
  R.ctx.save();
  R.ctx.globalAlpha = Math.min(inT * 1.6, 1) * outT;
  R.ctx.shadowColor = 'rgba(0,0,0,0.55)';
  R.ctx.shadowBlur = 18;
  const grad = R.ctx.createLinearGradient(cx, cy - h / 2, cx, cy + h / 2);
  grad.addColorStop(0, '#f09a34');
  grad.addColorStop(1, '#b45a1b');
  roundRect(R, cx - w / 2, cy - h / 2, w, h, 14);
  R.ctx.fillStyle = grad;
  R.ctx.fill();
  R.ctx.shadowBlur = 0;
  R.ctx.strokeStyle = 'rgba(255,240,200,0.9)';
  R.ctx.lineWidth = 2.4;
  R.ctx.stroke();
  // Sun-ray ticks behind the ribbon corners.
  R.ctx.strokeStyle = 'rgba(255,220,140,0.8)';
  R.ctx.lineWidth = 3;
  R.ctx.lineCap = 'round';
  for (const dir of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      R.ctx.beginPath();
      R.ctx.moveTo(cx + dir * (w / 2 + 8), cy + i * 20 * scale);
      R.ctx.lineTo(cx + dir * (w / 2 + 26), cy + i * 28 * scale);
      R.ctx.stroke();
    }
  }
  text(R, banner.title, cx, cy - 16 * scale, 44 * scale, '#fff6e0', 'center', 900);
  text(R, banner.sub, cx, cy + 24 * scale, 20 * scale, '#ffe9c4', 'center', 800);
  R.ctx.restore();
}

export function drawToast(R, message, cx, cy) {
  // Wrap long messages into the frame instead of clipping them at the edges.
  const size = R.viewW < 560 ? 12 : 14.5;
  R.ctx.font = `600 ${size}px ${UI_FONT}`;
  const maxTextW = R.viewW - 66;
  const lines = [];
  let line = '';
  for (const word of message.split(' ')) {
    const trial = line ? `${line} ${word}` : word;
    if (R.ctx.measureText(trial).width > maxTextW && line) { lines.push(line); line = word; }
    else line = trial;
  }
  if (line) lines.push(line);
  const textW = Math.max(...lines.map((l) => R.ctx.measureText(l).width));
  const w = Math.min(R.viewW - 30, textW + 36);
  const h = lines.length * (size + 5) + 16;
  cx = Math.max(w / 2 + 8, Math.min(R.viewW - w / 2 - 8, cx));
  roundRect(R, cx - w / 2, cy - h / 2, w, h, 16);
  R.ctx.fillStyle = 'rgba(9, 17, 25, 0.82)';
  R.ctx.fill();
  R.ctx.strokeStyle = 'rgba(232,179,75,0.45)';
  R.ctx.lineWidth = 1;
  R.ctx.stroke();
  lines.forEach((l, i) => {
    text(R, l, cx, cy + (i - (lines.length - 1) / 2) * (size + 5), size, '#f0dfb8');
  });
}

export function drawHUD(R, view, rect, c, now) {
  const state = view.state;
  const level = state.level;
  const session = view.session ?? { mode: 'campaign', label: 'CAMPAIGN', score: 0 };
  R.ctx.fillStyle = 'rgba(7, 13, 20, 0.95)';
  R.ctx.fillRect(0, 0, R.viewW, HUD_H);
  R.ctx.fillStyle = 'rgba(232,179,75,0.35)';
  R.ctx.fillRect(0, HUD_H, R.viewW, 2);
  const limit = level.timeLimit ?? level.par * 2.5;
  const urgentHud = state.oil <= 10 || state.time >= limit * 0.9;
  const compact = R.viewW < 1050;
  const narrowHud = R.viewW < 700;
  // Mode + night label (the mode is always on screen, not just in the menu).
  const hudLabel = narrowHud && session.label.includes(' - NIGHT ')
    ? session.label.split(' - ')[1] : session.label;
  text(R, hudLabel, 14, narrowHud ? 14 : 17, narrowHud ? 11 : compact ? 12 : 13, GOLD, 'left', 900);
  if (!compact) text(R, level.en ?? level.name, 14, 40, 15, INK, 'left', 700);
  // Oil: bar + big percent. Narrow frames stack it under the label.
  const gx = narrowHud ? 14 : compact ? 196 : 238;
  const gy = narrowHud ? 34 : 22;
  const gw = narrowHud ? 64 : compact ? 54 : 112;
  if (!narrowHud) text(R, 'OIL', gx, 13, 10.5, MUTED, 'left', 700);
  roundRect(R, gx, gy, gw, 15, 7);
  R.ctx.fillStyle = 'rgba(255,255,255,0.09)';
  R.ctx.fill();
  const low = state.oil < 25;
  const grad = R.ctx.createLinearGradient(gx, 0, gx + gw, 0);
  if (low) { grad.addColorStop(0, '#ff7a4d'); grad.addColorStop(1, '#ffb04d'); }
  else { grad.addColorStop(0, '#c98f2e'); grad.addColorStop(1, '#ffd98a'); }
  if (state.oil > 0.5) {
    roundRect(R, gx, gy, Math.max(10, (gw * state.oil) / 100), 15, 7);
    R.ctx.fillStyle = grad;
    R.ctx.fill();
  }
  R.ctx.strokeStyle = 'rgba(8,16,24,0.55)';
  R.ctx.lineWidth = 1.4;
  for (let i = 1; i < 4; i++) {
    R.ctx.beginPath();
    R.ctx.moveTo(gx + (gw * i) / 4, gy + 2);
    R.ctx.lineTo(gx + (gw * i) / 4, gy + 13);
    R.ctx.stroke();
  }
  text(R, `${Math.round(state.oil)}%`, gx + gw + 8, narrowHud ? 42 : 30, narrowHud ? 16 : 20, low ? '#ff9a5c' : INK, 'left', 800);
  if (!compact && state.beamFrozen > 0) text(R, `HELD ${state.beamFrozen.toFixed(1)}s`, gx + gw + 66, 30, 14, '#bfe8ff', 'left', 800);
  // Pause/mute anchor the right edge; stats fill what is left and drop the
  // least critical readouts (chart, steps, score) before they can overlap.
  const pauseX = compact ? R.viewW - 52 : R.viewW - 124;
  const showMute = R.viewW >= 560;
  const muteX = compact ? pauseX - 78 : R.viewW - 78;
  const statsRight = (compact && showMute ? muteX : pauseX) - 10;
  let hx = narrowHud ? 150 : gx + gw + (!compact && state.beamFrozen > 0 ? 168 : compact ? 96 : 104);
  const statSize = narrowHud ? 20 : 25;
  const stat = (label, value, color, w) => {
    if (hx + w > statsRight) return false;
    R.ctx.fillStyle = 'rgba(157,179,193,0.22)';
    R.ctx.fillRect(hx - 12, 12, 1.5, 36);
    text(R, label, hx, 13, 11, MUTED, 'left', 700);
    text(R, value, hx, 37, statSize, color, 'left', 800);
    hx += w;
    return true;
  };
  if (session.mode === 'timeattack') {
    stat('CLOCK', formatTime(Math.max(0, limit - state.time)), urgentHud ? '#ff9a5c' : '#ffd98a', compact ? 76 : 96);
  } else {
    stat('TIME', formatTime(state.time), urgentHud ? '#ff9a5c' : INK, compact ? 76 : 92);
  }
  const litCount = state.beacons.filter((b) => b.lit).length;
  const drawSteps = () => stat('STEPS', String(state.steps), INK, compact ? 64 : 88);
  const drawScore = () => stat('SCORE', String(session.score ?? 0), GOLD, compact ? 76 : 104);
  const drawBeacons = () => {
    const beaconX = hx;
    if (stat('BEACONS', `${litCount}/${state.beacons.length}`, litCount === state.beacons.length ? GOLD : INK, compact ? 76 : 98)) {
      state.beacons.forEach((b, i) => {
        R.ctx.fillStyle = b.lit ? GOLD : 'rgba(157,179,193,0.4)';
        R.ctx.beginPath();
        R.ctx.arc(beaconX + 6 + i * Math.min(15, 64 / Math.max(1, state.beacons.length)), 52, 4.4, 0, Math.PI * 2);
        R.ctx.fill();
      });
    }
  };
  // Wide frames keep TIME/STEPS/SCORE/BEACONS; compact frames price beacons first.
  if (compact) { drawBeacons(); drawScore(); drawSteps(); }
  else { drawSteps(); drawScore(); drawBeacons(); }
  const chartPct = Math.round(coverageOf(state) * 100);
  stat('CHART', `${chartPct}%`, INK, compact ? 68 : 88);
  if (!compact && state.hasKey) text(R, 'KEY', hx + 6, 36, 20, GOLD, 'left', 900);
  button(R, 'pause-btn', 'II', pauseX, 11, 40, 36);
  if (showMute) button(R, 'mute-btn', view.settings.muted ? 'SFX Off' : 'SFX On', muteX, 11, 70, 36);
  void rect;
  void c;
  void now;
}

export function mechanismLine(R, state) {
  const level = state.level;
  if ((level.chainGates?.length ?? 0) > 0 && !state.chainOpen) {
    return state.hasKey ? 'BRASS KEY IN HAND - OPEN THE CHAIN GATE' : 'FIND THE BRASS KEY - THE CHAIN GATE IS LOCKED';
  }
  if ((state.crows?.length ?? 0) > 0 && state.litCells?.has(`${state.player.cellX},${state.player.cellY}`)) {
    return 'STORM CROWS HUNT IN BEAM-LIGHT - GO DARK';
  }
  if (state.beamFrozen > 0) return `BEAM HELD ${state.beamFrozen.toFixed(1)}s`;
  if (state.exitActive) return 'EXIT BUOY AWAKE - SAIL HOME';
  if (state.anchorWard) return `ANCHOR WARD ${Math.ceil(state.anchorWard.left)}s - SAFE WATER`;
  if (state.compass) return 'COMPASS ROUTE DRAWN IN GOLD';
  if ((state.flaresCarried ?? 0) > 0 && level.wraithSpawns.length > 0) return 'F FLARE STONES WRAITHS - G ANCHOR WARD';
  if (level.dualBeam) return 'TWIN BEAMS 90 DEGREES APART - MIRRORS BEND BOTH';
  if (level.bridge) return 'FERRY RIDES THE CHANNEL - STEP ABOARD';
  if (level.gates.length > 0) return 'TIDE GATE RING COUNTS DOWN TO THE SWING';
  if (level.wraithSpawns.length > 0) return 'BEAM TURNS WRAITHS TO STONE';
  if ((level.crystals?.length ?? 0) > 0) return 'PRISM CRYSTALS SPLIT THE BEAM IN TWO';
  if ((level.whirlpools?.length ?? 0) > 0) return 'WHIRLPOOLS SWIRL THE BOAT - THRUST ACROSS';
  if ((level.currents?.length ?? 0) > 0) return 'CURRENT CHANNELS PUSH THE BOAT - RIDE OR FIGHT';
  if ((level.braziers?.length ?? 0) > 0) return 'LIGHT BRAZIERS FOR PERMANENT SAFE WATER';
  if (level.mirrors > 0) return 'MIRROR BENDS THE BEAM 90 DEGREES';
  return 'LANTERN LIGHT BURNS THE FOG BACK';
}

export function drawMechanismStrip(R, view) {
  const state = view.state;
  const level = state.level;
  const y = HUD_H;
  const grad = R.ctx.createLinearGradient(0, y, R.viewW, y);
  grad.addColorStop(0, '#16283a');
  grad.addColorStop(0.55, '#0d1a26');
  grad.addColorStop(1, '#1a2c1e');
  R.ctx.fillStyle = grad;
  R.ctx.fillRect(0, y, R.viewW, STRIP_H);
  R.ctx.fillStyle = 'rgba(232,179,75,0.55)';
  R.ctx.fillRect(0, y + STRIP_H - 2, R.viewW, 2);
  text(R, 'LIGHT IS YOUR MAP', 14, y + STRIP_H / 2, 20, '#ffd98a', 'left', 900);
  const feats = [];
  if (level.dualBeam) feats.push('TWIN BEAM');
  if (level.bridge) feats.push('FERRY');
  if (level.gates.length) feats.push('TIDE GATES');
  if ((level.currents?.length ?? 0) > 0) feats.push('CURRENTS');
  if ((level.whirlpools?.length ?? 0) > 0) feats.push('WHIRLPOOLS');
  if ((level.braziers?.length ?? 0) > 0) feats.push('BRAZIERS');
  if ((level.crowSpawns?.length ?? 0) > 0) feats.push('STORM CROWS');
  if ((level.crystals?.length ?? 0) > 0) feats.push('PRISM CRYSTALS');
  if ((level.chainGates?.length ?? 0) > 0) feats.push('KEY + CHAIN');
  // Thumbnail rule (cover_thumbnail_design): one headline + few large chips.
  // Show the five most distinctive mechanisms; the rest collapse to "+N MORE"
  // (the full set still reads in the rail legend and the Atlas).
  const shown = feats.length > 6 ? [...feats.slice(0, 5), `+${feats.length - 5} MORE`] : feats;
  if (shown.length && R.viewW >= 900) {
    R.ctx.font = `800 13px ${UI_FONT}`;
    let px = R.viewW - 14;
    for (let i = shown.length - 1; i >= 0; i--) {
      const w = R.ctx.measureText(shown[i]).width + 24;
      px -= w;
      if (px < 250) break;
      roundRect(R, px, y + 4, w, STRIP_H - 8, (STRIP_H - 8) / 2);
      R.ctx.fillStyle = 'rgba(232,179,75,0.14)';
      R.ctx.fill();
      R.ctx.strokeStyle = 'rgba(232,179,75,0.45)';
      R.ctx.lineWidth = 1;
      R.ctx.stroke();
      text(R, shown[i], px + w / 2, y + STRIP_H / 2 + 1, 13, '#ffd98a', 'center', 800);
      px -= 8;
    }
  }
  void state;
}

export function drawCountStrip(R) {
  const y = R.viewH - COUNT_H;
  R.ctx.fillStyle = 'rgba(7, 13, 20, 0.97)';
  R.ctx.fillRect(0, y, R.viewW, COUNT_H);
  R.ctx.fillStyle = 'rgba(232,179,75,0.5)';
  R.ctx.fillRect(0, y, R.viewW, 2);
  const main = '124 NIGHTS  ·  8 FLOORS  ·  4 MODES  ·  15 MECHANISMS';
  R.ctx.font = `900 19px ${UI_FONT}`;
  const mainW = R.ctx.measureText(main).width;
  const mainSize = mainW > R.viewW - 16 ? Math.max(10, (19 * (R.viewW - 16)) / mainW) : 19;
  text(R, main, R.viewW / 2, y + COUNT_H / 2 + 1, mainSize, GOLD, 'center', 900);
}

export function toolbarButton(R, id, label, x, y, w, h, enabled = true) {
  R.buttons.push({ id, x, y, w, h });
  roundRect(R, x, y, w, h, 9);
  R.ctx.fillStyle = enabled ? 'rgba(9, 17, 25, 0.88)' : 'rgba(9, 17, 25, 0.45)';
  R.ctx.fill();
  R.ctx.strokeStyle = enabled ? 'rgba(255,240,200,0.75)' : 'rgba(255,240,200,0.3)';
  R.ctx.lineWidth = 1.4;
  R.ctx.stroke();
  text(R, label, x + w / 2, y + h / 2 + 1, Math.min(14.5, w * 0.17), enabled ? '#fff3d6' : 'rgba(233,239,244,0.45)', 'center', 800);
}

export function drawBottomBanner(R, view) {
  const state = view.state;
  const y = R.viewH - COUNT_H - BANNER_H;
  const grad = R.ctx.createLinearGradient(0, y, 0, y + BANNER_H);
  grad.addColorStop(0, '#e08a2e');
  grad.addColorStop(1, '#b45a1b');
  R.ctx.fillStyle = grad;
  R.ctx.fillRect(0, y, R.viewW, BANNER_H);
  R.ctx.fillStyle = 'rgba(255,255,255,0.35)';
  R.ctx.fillRect(0, y, R.viewW, 2);
  const info = routeInfo(R, state);
  const chartPct = Math.round(coverageOf(state) * 100);
  const session = view.session ?? { mode: 'campaign', score: 0 };
  let main;
  if (state.exitActive) {
    main = `EXIT ${info.distExit ?? '-'} STEPS HOME`;
  } else if (info.distBeacon !== null && info.distBeacon !== undefined) {
    main = `NEXT ${info.distBeacon} ${info.arrow}  EXIT ${info.distExit ?? '-'}`;
  } else {
    main = `CHARTED ${chartPct}%`;
  }
  // Narrow frames give the whole banner to the tool buttons (NEXT/EXIT also
  // ride the board markers); wider frames keep the arithmetic readout.
  const showMain = R.viewW >= 760;
  if (showMain) text(R, main, 16, y + BANNER_H / 2 + 1, R.viewW < 1100 ? 19 : 24, '#fff6e0', 'left', 900);
  const shortTools = R.viewW < 900;
  const tools = [
    ['touch-freeze', state.beamFrozen > 0 ? `HELD ${state.beamFrozen.toFixed(1)}s` : shortTools ? 'Hold' : 'Hold [Space]', true],
    ['touch-place', shortTools ? `Mirror x${state.mirrorsCarried}` : `Mirror x${state.mirrorsCarried} [Q]`, state.mirrorsCarried > 0 || state.mirrorsPlaced.size > 0],
    ['touch-rotate', shortTools ? 'Turn' : 'Turn [E]', state.mirrorsCarried > 0 || state.mirrorsPlaced.size > 0],
    ['touch-flare', shortTools ? `Flare x${state.flaresCarried ?? 0}` : `Flare x${state.flaresCarried ?? 0} [F]`, (state.flaresCarried ?? 0) > 0],
    ['touch-anchor', shortTools ? `Anchor x${state.anchorsCarried ?? 0}` : `Anchor x${state.anchorsCarried ?? 0} [G]`, (state.anchorsCarried ?? 0) > 0],
  ];
  const gap = 8;
  const toolsAvail = R.viewW - (showMain ? 250 : 24) - (tools.length - 1) * gap;
  const bw = Math.max(52, Math.min(R.viewW >= 1150 ? 132 : 112, toolsAvail / tools.length));
  let bx = R.viewW - tools.length * bw - (tools.length - 1) * gap - 12;
  if (bx < 560 && R.viewW >= 900) bx = 560;
  for (const [id, label, enabled] of tools) {
    toolbarButton(R, id, label, bx, y + 6, bw, BANNER_H - 12, enabled);
    bx += bw + gap;
  }
  drawCountStrip(R);
}

export function drawTouchControls(R, view) {
  const joy = view.joystick;
  if (joy && joy.active) {
    R.ctx.strokeStyle = 'rgba(220,235,245,0.5)';
    R.ctx.lineWidth = 2;
    R.ctx.beginPath();
    R.ctx.arc(joy.ox, joy.oy, 46, 0, Math.PI * 2);
    R.ctx.stroke();
    const dx = joy.x - joy.ox;
    const dy = joy.y - joy.oy;
    const len = Math.hypot(dx, dy) || 1;
    const cl = Math.min(len, 40);
    R.ctx.fillStyle = 'rgba(255,217,138,0.75)';
    R.ctx.beginPath();
    R.ctx.arc(joy.ox + (dx / len) * cl, joy.oy + (dy / len) * cl, 20, 0, Math.PI * 2);
    R.ctx.fill();
  }
  const r = 32;
  const bx = R.viewW - r - 18;
  const by = R.viewH - COUNT_H - BANNER_H - r - 14;
  const defs = [
    ['touch-freeze', 'Hold', bx - (r * 2 + 16), by],
    ['touch-place', 'Mirror', bx, by - (r * 2 + 16)],
    ['touch-rotate', 'Turn', bx, by],
    ['touch-flare', 'Flare', bx - (r * 2 + 16), by - (r * 2 + 16)],
    ['touch-anchor', 'Anchor', bx - (r * 4 + 32), by],
  ];
  for (const [id, label, cx, cy] of defs) {
    R.buttons.push({ id, x: cx - r, y: cy - r, w: r * 2, h: r * 2, circle: true, cx, cy, r });
    R.ctx.fillStyle = 'rgba(13, 24, 35, 0.72)';
    R.ctx.beginPath();
    R.ctx.arc(cx, cy, r, 0, Math.PI * 2);
    R.ctx.fill();
    R.ctx.strokeStyle = 'rgba(232,179,75,0.65)';
    R.ctx.lineWidth = 1.6;
    R.ctx.stroke();
    text(R, label, cx, cy, 15, '#f0dfb8');
  }
}
