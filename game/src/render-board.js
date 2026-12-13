// Board painting: the pre-rendered masonry/water static layer, route pricing
// (BFS distances to next beacon / exit) and the dotted route overlay.
import { drawLandmark, drawPaperGrain, drawWatercolorWashes } from './art.js';
import { bfsDistances, bfsPath } from './solver.js';
import { PALETTE, floorIndexForLevel, floorThemeForLevel } from './theme.js';
import { hash2 } from './render-shared.js';

export function buildStaticLayer(R, level, rect) {
  const theme = floorThemeForLevel(level);
  const key = `${level.id}|f${floorIndexForLevel(level)}|${Math.round(rect.cell)}|${level.rows.join('/')}`;
  if (R.staticKey === key && R.staticLayer) return R.staticLayer;
  R.staticKey = key;
  const c = rect.cell;
  const scale = 2;
  R.staticLayer = document.createElement('canvas');
  R.staticLayer.width = Math.max(2, Math.round(rect.wpx * scale));
  R.staticLayer.height = Math.max(2, Math.round(rect.hpx * scale));
  const g = R.staticLayer.getContext('2d');
  g.scale(scale, scale);
  // Deep water base.
  const baseGrad = g.createLinearGradient(0, 0, 0, rect.hpx);
  baseGrad.addColorStop(0, theme.water);
  baseGrad.addColorStop(1, theme.waterDeep);
  g.fillStyle = baseGrad;
  g.fillRect(0, 0, rect.wpx, rect.hpx);
  // Hand-painted depth: soft watercolor pools under the masonry (art.js).
  drawWatercolorWashes(g, rect.wpx, rect.hpx, level.id + 1);
  // Floor accent wash: two soft pigment pools tint the whole harbor to its floor.
  for (const [fx, fy] of [[0.16, 0.12], [0.86, 0.9]]) {
    const wash = g.createRadialGradient(rect.wpx * fx, rect.hpx * fy, 0, rect.wpx * fx, rect.hpx * fy, rect.wpx * 0.55);
    wash.addColorStop(0, theme.accent + '2e');
    wash.addColorStop(1, theme.accent + '00');
    g.fillStyle = wash;
    g.fillRect(0, 0, rect.wpx, rect.hpx);
  }

  const chAt = (x, y) => (x < 0 || y < 0 || x >= level.w || y >= level.h ? '#' : level.rows[y][x]);

  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      const ch = level.rows[y][x];
      const px = x * c;
      const py = y * c;
      const h1 = hash2(x, y);
      if (ch === 'W') {
        g.fillStyle = '#08141f';
        g.fillRect(px, py, c, c);
        g.strokeStyle = 'rgba(120,170,200,0.16)';
        g.lineWidth = 1;
        for (let i = 0; i < 2; i++) {
          const yy = py + c * (0.3 + 0.35 * i + h1 * 0.1);
          g.beginPath();
          g.moveTo(px + c * 0.12, yy);
          g.bezierCurveTo(px + c * 0.4, yy - c * 0.08, px + c * 0.6, yy + c * 0.08, px + c * 0.88, yy);
          g.stroke();
        }
        continue;
      }
      if (ch === '#') {
        // Cast shadow first (south-east), then the dark side, then the pale top:
        // three luminance steps are what make the maze lanes readable at a glance.
        g.fillStyle = PALETTE.wallShadow;
        g.fillRect(px + c * 0.1, py + c * 0.14, c, c);
        g.fillStyle = theme.wallSide;
        g.fillRect(px, py, c, c);
        // Top face, offset up-left for a raised-block read.
        const off = c * 0.13;
        g.fillStyle = theme.wallTop;
        g.beginPath();
        g.moveTo(px + off, py + off);
        g.lineTo(px + c - off * 0.4, py + off);
        g.lineTo(px + c - off * 0.4, py + c - off);
        g.lineTo(px + off, py + c - off);
        g.closePath();
        g.fill();
        g.fillStyle = theme.wallRim;
        g.fillRect(px + off, py + off, c - off * 1.4, c * 0.16);
        // Brick courses.
        g.strokeStyle = 'rgba(18,26,34,0.55)';
        g.lineWidth = Math.max(1, c * 0.03);
        for (let i = 1; i <= 2; i++) {
          const yy = py + (c * i) / 3;
          g.beginPath();
          g.moveTo(px + off, yy);
          g.lineTo(px + c - off * 0.4, yy);
          g.stroke();
        }
        const vx = px + c * (0.3 + h1 * 0.4);
        g.beginPath();
        g.moveTo(vx, py + off);
        g.lineTo(vx, py + c / 3);
        g.stroke();
        // Moss and water stains.
        if (h1 < 0.4) {
          g.fillStyle = theme.moss;
          g.beginPath();
          g.ellipse(px + c * (0.25 + h1), py + c * 0.82, c * 0.16, c * 0.09, 0, 0, Math.PI * 2);
          g.fill();
        }
        if (hash2(x * 3 + 1, y * 7 + 2) < 0.35) {
          g.fillStyle = 'rgba(150,190,210,0.10)';
          g.fillRect(px + off, py + c - off - c * 0.12, c - off * 1.4, c * 0.12);
        }
        continue;
      }
      // Floor: stone lane slabs or open water sheen between the masonry.
      if (h1 < 0.55) {
        g.fillStyle = theme.floorSlab;
        const inset = c * 0.045;
        g.fillRect(px + inset, py + inset, c - inset * 2, c - inset * 2);
        g.fillStyle = PALETTE.floorSheen;
        g.fillRect(px + inset, py + inset, c - inset * 2, c * 0.14);
        if (hash2(x + 9, y + 4) < 0.3) {
          g.strokeStyle = 'rgba(10,16,22,0.5)';
          g.lineWidth = Math.max(1, c * 0.025);
          g.beginPath();
          g.moveTo(px + c * 0.2, py + c * 0.3);
          g.lineTo(px + c * 0.55, py + c * 0.62);
          g.lineTo(px + c * 0.8, py + c * 0.55);
          g.stroke();
        }
      } else {
        g.fillStyle = theme.water;
        g.fillRect(px, py, c, c);
        g.strokeStyle = 'rgba(140,185,210,0.13)';
        g.lineWidth = Math.max(1, c * 0.03);
        g.beginPath();
        g.arc(px + c * (0.3 + h1 * 0.4), py + c * 0.5, c * 0.16, Math.PI * 0.15, Math.PI * 0.85);
        g.stroke();
      }
      if (ch === 'S') {
        // Starting dock: warm planks across the cell.
        g.fillStyle = '#5d4630';
        for (let i = 0; i < 3; i++) g.fillRect(px + c * 0.08, py + c * (0.18 + i * 0.24), c * 0.84, c * 0.17);
        g.fillStyle = 'rgba(0,0,0,0.25)';
        for (let i = 0; i < 3; i++) g.fillRect(px + c * 0.08, py + c * (0.35 + i * 0.24), c * 0.84, c * 0.03);
      }
      if (ch === 'G') {
        g.fillStyle = 'rgba(90,140,170,0.18)';
        g.fillRect(px, py + c * 0.4, c, c * 0.2);
      }
      void chAt;
    }
  }
  // Tower stone base.
  const tx = (level.tower.x + 0.5) * c;
  const ty = (level.tower.y + 0.5) * c;
  g.fillStyle = '#3d4954';
  g.beginPath();
  g.ellipse(tx, ty + c * 0.1, c * 0.62, c * 0.4, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#4d5b67';
  g.beginPath();
  g.ellipse(tx, ty, c * 0.55, c * 0.34, 0, 0, Math.PI * 2);
  g.fill();
  drawLandmarks(g, level, (v) => v * c, (v) => v * c, c);
  // Floor accent trim around the chart edge.
  g.strokeStyle = theme.accent + '8c';
  g.lineWidth = 3;
  g.strokeRect(1.5, 1.5, rect.wpx - 3, rect.hpx - 3);
  g.strokeStyle = 'rgba(240,248,252,0.35)';
  g.lineWidth = 1;
  g.strokeRect(5.5, 5.5, rect.wpx - 11, rect.hpx - 11);
  // Cold-press paper surface over the whole painted board.
  drawPaperGrain(g, 0, 0, rect.wpx, rect.hpx, 0.9);
  return R.staticLayer;
}

// ---------- route hint: BFS distances to the next beacon and the exit (calculable on screen) ----------
export function hintPassable(R, level, state = null) {
  return (x, y) => {
    if (x < 0 || y < 0 || x >= level.w || y >= level.h) return false;
    const ch = level.rows[y][x];
    if (ch === 'K') return Boolean(state?.chainOpen || state?.hasKey);
    return ch !== '#' && ch !== 'T' && ch !== 'W';
  };
}

export function routeInfo(R, state) {
  const level = state.level;
  const litMask = state.beacons.map((b) => (b.lit ? '1' : '0')).join('');
  const from = { x: state.player.cellX, y: state.player.cellY };
  const key = `${level.id}|${from.x},${from.y}|${litMask}|${state.exitActive ? 1 : 0}|${state.chainOpen ? 1 : 0}|${state.hasKey ? 1 : 0}`;
  if (R.routeCache.key === key && R.routeCache.path) return R.routeCache;
  const pass = hintPassable(R, level, state);
  const dist = bfsDistances(level, from, pass);
  const distExit = dist.get(`${level.exit.x},${level.exit.y}`) ?? null;
  let target = null;
  let distBeacon = null;
  if (!state.exitActive) {
    for (const b of state.beacons) {
      if (b.lit) continue;
      const d = dist.get(`${b.x},${b.y}`);
      if (d !== undefined && (distBeacon === null || d < distBeacon)) { distBeacon = d; target = { x: b.x, y: b.y }; }
    }
  }
  if (state.exitActive) target = { x: level.exit.x, y: level.exit.y };
  // Locked chain and no key yet: the honest next goal is the brass key itself.
  if (!state.chainOpen && !state.hasKey && (state.keys?.length ?? 0) > 0) {
    const kItem = state.keys.find((k) => !k.taken);
    if (kItem) {
      const dKey = dist.get(`${kItem.x},${kItem.y}`);
      if (dKey !== undefined && (distBeacon === null || dKey < distBeacon)) {
        target = { x: kItem.x, y: kItem.y };
      }
    }
  }
  const path = target ? bfsPath(level, from, target, pass) : null;
  let arrow = '';
  if (path && path.length > 1) {
    const dx = path[1].x - path[0].x;
    const dy = path[1].y - path[0].y;
    arrow = dx > 0 ? '→' : dx < 0 ? '←' : dy > 0 ? '↓' : dy < 0 ? '↑' : '';
  }
  R.routeCache = { key, path, distExit, distBeacon, arrow, target };
  return R.routeCache;
}

export function drawRouteDots(R, state, X, Y, c, now, reduceFlicker) {
  const info = routeInfo(R, state);
  if (!info.path || info.path.length < 2) return;
  const pulse = reduceFlicker ? 0.8 : 0.62 + 0.3 * Math.sin(now * 3.4);
  R.ctx.save();
  if (state.compass) {
    // Brass compass: the whole gold route to the next beacon, drawn as a dotted line.
    R.ctx.strokeStyle = `rgba(255,196,80,${0.75 * pulse})`;
    R.ctx.lineWidth = Math.max(2.4, c * 0.09);
    R.ctx.setLineDash([c * 0.22, c * 0.16]);
    R.ctx.lineCap = 'round';
    R.ctx.beginPath();
    R.ctx.moveTo(X(state.player.x), Y(state.player.y));
    for (let i = 1; i < info.path.length; i++) R.ctx.lineTo(X(info.path[i].x + 0.5), Y(info.path[i].y + 0.5));
    R.ctx.stroke();
    R.ctx.setLineDash([]);
  }
  R.ctx.fillStyle = `rgba(255,214,120,${pulse})`;
  const n = state.compass ? info.path.length - 1 : Math.min(12, info.path.length - 1);
  for (let i = 1; i <= n; i++) {
    const cell = info.path[i];
    R.ctx.beginPath();
    R.ctx.arc(X(cell.x + 0.5), Y(cell.y + 0.5), Math.max(2.4, c * (state.compass ? 0.1 : 0.13 - i * 0.005)), 0, Math.PI * 2);
    R.ctx.fill();
  }
  R.ctx.restore();
}

// Deterministic landmark placement: spaced wall-top cells away from tower/exit/start.
export function landmarkCellsFor(level) {
  const cells = [];
  for (let y = 1; y < level.h - 1; y++) {
    for (let x = 1; x < level.w - 1; x++) {
      if (level.rows[y][x] !== '#') continue;
      const nearKey = [level.tower, level.exit, level.start].some((k) => Math.abs(k.x - x) + Math.abs(k.y - y) <= 3);
      if (nearKey) continue;
      cells.push({ x, y, h: hash2(x * 5 + level.id, y * 11 + 3) });
    }
  }
  cells.sort((a, b) => a.h - b.h);
  const placed = [];
  for (const cell of cells) {
    if (placed.length >= 5) break;
    if (placed.some((q) => Math.abs(q.x - cell.x) + Math.abs(q.y - cell.y) < 7)) continue;
    placed.push(cell);
  }
  return placed;
}

// The floor's landmark entity on its stone plinth. Painted into the static layer
// and redrawn above the fog in the scene, like the tower, so the floor reads
// even in uncharted lanes. X/Y map cell coords to px; c is the cell size.
export function drawLandmarks(g, level, X, Y, c) {
  const theme = floorThemeForLevel(level);
  for (const cell of landmarkCellsFor(level)) {
    const cx = X(cell.x + 0.5);
    const cy = Y(cell.y + 0.5);
    g.fillStyle = 'rgba(2,8,14,0.5)';
    g.beginPath();
    g.ellipse(cx + c * 0.06, cy + c * 0.56, c * 0.58, c * 0.17, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = theme.wallSide;
    g.beginPath();
    g.ellipse(cx, cy + c * 0.5, c * 0.56, c * 0.16, 0, 0, Math.PI * 2);
    g.fill();
    drawLandmark(g, theme.landmark, cx, cy - c * 0.1, c * 0.72, theme.accent);
  }
}
