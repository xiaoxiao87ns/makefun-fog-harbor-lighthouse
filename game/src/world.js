// The simulation: boat movement with collision, the rotating lighthouse beam (with bronze
// mirror reflections), creeping fog, tide gates, the moving bridge, fog wraiths that stone
// in light, oil, beacons and the star rating. Pure state + step function — no DOM — so the
// same code is driven by the browser loop and by the headless test script.
import { bridgeCellAt, bridgeIndexAt, gateAt, gateOpenAt } from './solver.js';

export const PLAYER_RADIUS = 0.3;
export const PLAYER_SPEED = 3.4;
export const WRAITH_SPEED = 1.15;
export const BEAM_ROT_SPEED = 0.5;
export const FREEZE_SECONDS = 3.5;
export const LANTERN_RADIUS = 2.1;
export const PETRIFY_RADIUS = 1.7;

const key = (x, y) => `${x},${y}`;

export function createWorld(level) {
  const { w, h } = level;
  const state = {
    level,
    t: 0,
    time: 0,
    steps: 0,
    oil: 100,
    won: false,
    lost: false,
    winStats: null,
    fx: [],
    player: {
      x: level.start.x + 0.5,
      y: level.start.y + 0.5,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      cellX: level.start.x,
      cellY: level.start.y,
      moving: false,
      speed: 0,
    },
    startCell: { x: level.start.x, y: level.start.y },
    mirrorsCarried: level.mirrors,
    mirrorsPlaced: new Map(),
    fog: new Float32Array(w * h).fill(1),
    explored: new Uint8Array(w * h),
    trail: new Float32Array(w * h),
    beacons: level.beacons.map((b) => ({ x: b.x, y: b.y, lit: false })),
    oils: level.oils.map((o) => ({ x: o.x, y: o.y, taken: false })),
    exitActive: false,
    wraiths: level.wraithSpawns.map((s, i) => ({
      x: s.x + 0.5,
      y: s.y + 0.5,
      petrified: false,
      seedOff: i * 1.7,
      wanderA: i * 2.3,
    })),
    beamAngle: -Math.PI / 2,
    beamFrozen: 0,
    beamCast: null,
    secondCast: null,
    litCells: new Set(),
    ripples: [],
    rippleTimer: 0,
    invuln: 0,
    hintTimer: 9,
    exitTouchCooldown: 0,
    events: [],
    totalFloor: 0,
    prevGateOpen: new Map(),
    oilEmptyFired: false,
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = level.rows[y][x];
      if (ch !== '#' && ch !== 'T' && ch !== 'W') state.totalFloor += 1;
    }
  }
  revealAt(state, state.player.x, state.player.y, 1.6);
  return state;
}

export function cellAt(state, x, y) {
  const { w, h } = state.level;
  if (x < 0 || y < 0 || x >= w || y >= h) return '#';
  return state.level.rows[y][x];
}

/** Is this cell solid for the boat right now? `forBeam` lets the ray through open gates and
 *  the bridge deck but not closed gates, walls or the tower. */
export function solidAt(state, x, y, forBeam = false) {
  const ch = cellAt(state, x, y);
  if (ch === '#' || ch === 'T') return true;
  if (ch === 'W') {
    if (!state.level.bridge) return true;
    const c = bridgeCellAt(state.level.bridge, state.t);
    return !(c.x === x && c.y === y);
  }
  if (ch === 'G') {
    const g = gateAt(state.level, x, y);
    if (!g) return false;
    if (gateOpenAt(g, state.t)) return false;
    if (forBeam) return true;
    // A closed gate the boat already stands in does not push it out.
    const pcx = Math.floor(state.player.x);
    const pcy = Math.floor(state.player.y);
    return !(pcx === x && pcy === y);
  }
  return false;
}

function moveCircle(state, ent, dx, dy, radius, solidFn = (x, y) => solidAt(state, x, y)) {
  const hits = (cx, cy) => {
    const x0 = Math.floor(cx - radius);
    const x1 = Math.floor(cx + radius);
    const y0 = Math.floor(cy - radius);
    const y1 = Math.floor(cy + radius);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!solidFn(x, y)) continue;
        const nx = Math.max(x, Math.min(cx, x + 1));
        const ny = Math.max(y, Math.min(cy, y + 1));
        if ((cx - nx) ** 2 + (cy - ny) ** 2 < radius * radius) return true;
      }
    }
    return false;
  };
  if (!hits(ent.x + dx, ent.y)) ent.x += dx;
  if (!hits(ent.x, ent.y + dy)) ent.y += dy;
}

/** Wraiths glide over water and through tide gates; only masonry stops them. */
function wraithSolid(state, x, y) {
  const ch = cellAt(state, x, y);
  return ch === '#' || ch === 'T';
}

export function revealAt(state, cx, cy, radius) {
  const { w, h } = state.level;
  const x0 = Math.floor(cx - radius);
  const x1 = Math.floor(cx + radius);
  const y0 = Math.floor(cy - radius);
  const y1 = Math.floor(cy + radius);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy > radius * radius) continue;
      const i = y * w + x;
      state.explored[i] = 1;
      state.fog[i] = Math.max(0, state.fog[i] - 0.35);
    }
  }
}

/** Cast one beam from the tower, reflecting off placed bronze mirrors. Returns the polyline
 *  of points (in cell coordinates) and the set of lit cell keys. */
export function castBeam(state, angle) {
  const tower = state.level.tower;
  let px = tower.x + 0.5;
  let py = tower.y + 0.5;
  let dx = Math.cos(angle);
  let dy = Math.sin(angle);
  const points = [{ x: px, y: py }];
  const lit = new Set();
  lit.add(key(tower.x, tower.y));
  const power = state.oil > 0 ? 1 : 0.38;
  const maxDist = 46 * power;
  const stepLen = 0.07;
  let travelled = 0;
  let lastCell = key(tower.x, tower.y);
  let lastMirror = null;
  let reflections = 0;
  while (travelled < maxDist) {
    px += dx * stepLen;
    py += dy * stepLen;
    travelled += stepLen;
    const cx = Math.floor(px);
    const cy = Math.floor(py);
    const ck = key(cx, cy);
    if (ck !== lastCell) {
      if (solidAt(state, cx, cy, true)) {
        points.push({ x: px - dx * stepLen * 0.5, y: py - dy * stepLen * 0.5 });
        break;
      }
      lit.add(ck);
      const orient = state.mirrorsPlaced.get(ck);
      if (orient && ck !== lastMirror && reflections < 6) {
        const mx = cx + 0.5;
        const my = cy + 0.5;
        points.push({ x: mx, y: my });
        const s = Math.SQRT1_2;
        const [lx, ly] = orient === '/' ? [s, -s] : [s, s];
        const dot = dx * lx + dy * ly;
        dx = 2 * dot * lx - dx;
        dy = 2 * dot * ly - dy;
        const len = Math.hypot(dx, dy) || 1;
        dx /= len;
        dy /= len;
        lastMirror = ck;
        reflections += 1;
        px = mx + dx * 0.08;
        py = my + dy * 0.08;
      }
      lastCell = ck;
    }
  }
  if (points.length === 1) points.push({ x: px, y: py });
  else if (travelled >= maxDist) points.push({ x: px, y: py });
  return { points, lit, angle };
}

function lanternLitCells(state) {
  const out = new Set();
  const { w, h } = state.level;
  const px = state.player.x;
  const py = state.player.y;
  const x0 = Math.floor(px - LANTERN_RADIUS);
  const x1 = Math.floor(px + LANTERN_RADIUS);
  const y0 = Math.floor(py - LANTERN_RADIUS);
  const y1 = Math.floor(py + LANTERN_RADIUS);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const dx = x + 0.5 - px;
      const dy = y + 0.5 - py;
      if (dx * dx + dy * dy <= LANTERN_RADIUS * LANTERN_RADIUS) out.add(key(x, y));
    }
  }
  return out;
}

function placeOrRetrieveMirror(state) {
  const cx = Math.floor(state.player.x);
  const cy = Math.floor(state.player.y);
  const ck = key(cx, cy);
  if (state.mirrorsPlaced.has(ck)) {
    state.mirrorsPlaced.delete(ck);
    state.mirrorsCarried += 1;
    state.events.push('retrieve');
    state.fx.push({ kind: 'retrieve', x: cx + 0.5, y: cy + 0.5 });
    return;
  }
  const ch = cellAt(state, cx, cy);
  if (state.mirrorsCarried > 0 && (ch === '.' || ch === 'o' || ch === 'B' || ch === 'S')) {
    state.mirrorsPlaced.set(ck, '/');
    state.mirrorsCarried -= 1;
    state.events.push('place');
    state.fx.push({ kind: 'place', x: cx + 0.5, y: cy + 0.5 });
  } else {
    state.events.push('deny');
  }
}

function rotateMirror(state) {
  const cx = Math.floor(state.player.x);
  const cy = Math.floor(state.player.y);
  const ck = key(cx, cy);
  if (state.mirrorsPlaced.has(ck)) {
    state.mirrorsPlaced.set(ck, state.mirrorsPlaced.get(ck) === '/' ? '\\' : '/');
    state.events.push('rotate');
    state.fx.push({ kind: 'rotate', x: cx + 0.5, y: cy + 0.5 });
  } else if (state.mirrorsCarried > 0) {
    const ch = cellAt(state, cx, cy);
    if (ch === '.' || ch === 'o' || ch === 'B' || ch === 'S') {
      state.mirrorsPlaced.set(ck, '\\');
      state.mirrorsCarried -= 1;
      state.events.push('place');
      state.fx.push({ kind: 'place', x: cx + 0.5, y: cy + 0.5 });
    } else {
      state.events.push('deny');
    }
  } else {
    state.events.push('deny');
  }
}

function computeStars(state) {
  const { par } = state.level;
  if (state.time <= par && state.oil >= 20) return 3;
  if (state.time <= par * 1.7) return 2;
  return 1;
}

export function coverageOf(state) {
  const { w, h } = state.level;
  let n = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = state.level.rows[y][x];
      if (ch === '#' || ch === 'T' || ch === 'W') continue;
      if (state.explored[y * w + x]) n += 1;
    }
  }
  return Math.min(1, n / Math.max(1, state.totalFloor));
}

/**
 * Advance the world by dt seconds. input: { moveX, moveY, freeze, place, rotate } where the
 * last three are edge-triggered booleans for this step. Events accumulate in state.events.
 */
export function stepWorld(state, input, dt) {
  if (state.won || state.lost) return;
  const level = state.level;
  const { w, h } = level;
  state.t += dt;
  state.time += dt;
  state.hintTimer = Math.max(0, state.hintTimer - dt);
  state.invuln = Math.max(0, state.invuln - dt);
  state.exitTouchCooldown = Math.max(0, state.exitTouchCooldown - dt);
  // Storm timeout: the night is lost and the results panel settles it.
  const limit = level.timeLimit ?? level.par * 2.5;
  if (state.time >= limit && !state.lost) {
    state.lost = true;
    state.events.push('lose');
    state.fx.push({ kind: 'lose', x: state.player.x, y: state.player.y });
    return;
  }
  if (input.freeze && state.beamFrozen <= 0 && state.oil > 2) {
    state.beamFrozen = FREEZE_SECONDS;
    state.events.push('freeze');
    state.fx.push({ kind: 'freeze', x: state.player.x, y: state.player.y });
  }
  if (input.place) placeOrRetrieveMirror(state);
  if (input.rotate) rotateMirror(state);

  // Bridge carries the boat.
  if (level.bridge) {
    const prevIdx = bridgeIndexAt(level.bridge, state.t - dt);
    const nowIdx = bridgeIndexAt(level.bridge, state.t);
    if (prevIdx !== nowIdx) {
      const a = level.bridge.cells[prevIdx];
      const b = level.bridge.cells[nowIdx];
      const pcx = Math.floor(state.player.x);
      const pcy = Math.floor(state.player.y);
      if (pcx === a.x && pcy === a.y) {
        state.player.x += b.x - a.x;
        state.player.y += b.y - a.y;
        state.events.push('bridge');
      }
    }
  }

  // Boat movement with a touch of inertia: velocity eases toward the helm direction,
  // so the boat glides into stops and swings instead of snapping cell to cell.
  const p = state.player;
  const mx = input.moveX ?? 0;
  const my = input.moveY ?? 0;
  const mag = Math.hypot(mx, my);
  p.moving = mag > 0.01;
  const wantVx = p.moving ? (mx / mag) * Math.min(1, mag) * PLAYER_SPEED : 0;
  const wantVy = p.moving ? (my / mag) * Math.min(1, mag) * PLAYER_SPEED : 0;
  const ease = Math.min(1, dt * 9);
  p.vx += (wantVx - p.vx) * ease;
  p.vy += (wantVy - p.vy) * ease;
  if (Math.abs(p.vx) < 0.01 && !p.moving) p.vx = 0;
  if (Math.abs(p.vy) < 0.01 && !p.moving) p.vy = 0;
  p.speed = Math.hypot(p.vx, p.vy);
  if (p.speed > 0.02) {
    moveCircle(state, p, p.vx * dt, p.vy * dt, PLAYER_RADIUS);
    // Bow turns smoothly toward travel direction (shortest arc).
    const targetAngle = Math.atan2(p.vy, p.vx);
    let diff = targetAngle - p.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.angle += diff * Math.min(1, dt * 10);
    state.rippleTimer -= dt;
    if (state.rippleTimer <= 0) {
      state.ripples.push({ x: p.x, y: p.y, age: 0 });
      state.rippleTimer = 0.22;
    }
  }
  for (const r of state.ripples) r.age += dt;
  state.ripples = state.ripples.filter((r) => r.age < 1.4);

  const pcx = Math.floor(p.x);
  const pcy = Math.floor(p.y);
  if (pcx !== p.cellX || pcy !== p.cellY) {
    p.cellX = pcx;
    p.cellY = pcy;
    state.steps += 1;
  }
  const pi = pcy * w + pcx;
  if (pi >= 0 && pi < state.fog.length) {
    state.explored[pi] = 1;
    state.trail[pi] = 1;
  }

  // Beam.
  if (state.beamFrozen > 0) state.beamFrozen -= dt;
  else state.beamAngle += BEAM_ROT_SPEED * dt;
  state.beamCast = castBeam(state, state.beamAngle);
  state.secondCast = level.dualBeam ? castBeam(state, state.beamAngle + Math.PI / 2) : null;
  const lit = new Set(state.beamCast.lit);
  if (state.secondCast) for (const c of state.secondCast.lit) lit.add(c);
  state.litCells = lit;
  const lantern = lanternLitCells(state);

  // Fog: light burns it away; it creeps back slowly, but explored cells stay silhouetted.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const ck = key(x, y);
      if (lit.has(ck)) state.fog[i] = Math.max(0, state.fog[i] - 3.2 * dt);
      else if (lantern.has(ck)) state.fog[i] = Math.max(0, state.fog[i] - 2.2 * dt);
      else {
        const cap = state.explored[i] ? 0.42 : 1;
        state.fog[i] = Math.min(cap, state.fog[i] + 0.018 * dt);
      }
      if (lit.has(ck) || lantern.has(ck)) state.explored[i] = 1;
      state.trail[i] = Math.max(0, state.trail[i] - 0.05 * dt);
    }
  }

  // Oil.
  const drain = (0.42 + (state.beamFrozen > 0 ? 1.15 : 0)) * (level.dualBeam ? 1.25 : 1);
  state.oil = Math.max(0, state.oil - drain * dt);

  // Tide-gate swings (for the water sound) and the oil-empty bell.
  for (const g of level.gates) {
    const nowOpen = gateOpenAt(g, state.t);
    const was = state.prevGateOpen.get(g.x + ',' + g.y);
    if (was !== undefined && was !== nowOpen) state.events.push('gate');
    state.prevGateOpen.set(g.x + ',' + g.y, nowOpen);
  }
  if (state.oil <= 0 && !state.oilEmptyFired) { state.oilEmptyFired = true; state.events.push('oilEmpty'); }

  // Pickups.
  for (const b of state.beacons) {
    if (!b.lit && Math.hypot(p.x - (b.x + 0.5), p.y - (b.y + 0.5)) < 0.62) {
      b.lit = true;
      state.events.push('beacon');
      state.fx.push({ kind: 'beacon', x: b.x + 0.5, y: b.y + 0.5 });
      revealAt(state, b.x + 0.5, b.y + 0.5, 2.4);
      if (state.beacons.every((bb) => bb.lit) && !state.exitActive) {
        state.exitActive = true;
        state.events.push('exitopen');
        state.fx.push({ kind: 'exitopen', x: level.exit.x + 0.5, y: level.exit.y + 0.5 });
      }
    }
  }
  for (const o of state.oils) {
    if (!o.taken && Math.hypot(p.x - (o.x + 0.5), p.y - (o.y + 0.5)) < 0.62) {
      o.taken = true;
      state.oil = Math.min(100, state.oil + 35);
      state.events.push('pickup');
      state.fx.push({ kind: 'pickup', x: o.x + 0.5, y: o.y + 0.5 });
    }
  }

  // Wraiths: the lighthouse beam turns them to stone; the boat's own lantern only slows
  // them (they shrink from its glow but can still reach a careless keeper).
  for (const wr of state.wraiths) {
    const wcx = Math.floor(wr.x);
    const wcy = Math.floor(wr.y);
    const inBeam = lit.has(key(wcx, wcy));
    const nearLantern = Math.hypot(wr.x - p.x, wr.y - p.y) <= PETRIFY_RADIUS;
    const nowStone = inBeam;
    if (nowStone && !wr.petrified) { state.events.push('petrify'); state.fx.push({ kind: 'petrify', x: wr.x, y: wr.y }); }
    wr.petrified = nowStone;
    if (!wr.petrified) {
      wr.wanderA += dt * 0.9;
      const toPlayer = Math.atan2(p.y - wr.y, p.x - wr.x);
      const wobble = Math.sin(state.t * 1.7 + wr.seedOff) * 0.7;
      const dirx = Math.cos(toPlayer + wobble * 0.4);
      const diry = Math.sin(toPlayer + wobble * 0.4);
      const lanternSlow = nearLantern ? 0.3 : 1;
      const speed = WRAITH_SPEED * lanternSlow * (0.7 + 0.3 * Math.sin(state.t * 2.3 + wr.seedOff));
      const before = { x: wr.x, y: wr.y };
      moveCircle(state, wr, dirx * speed * dt, diry * speed * dt, 0.26, (x, y) => wraithSolid(state, x, y));
      if (wr.x === before.x && wr.y === before.y) wr.wanderA += dt * 3;
    }
    if (!wr.petrified && state.invuln <= 0 && Math.hypot(wr.x - p.x, wr.y - p.y) < 0.55) {
      p.x = state.startCell.x + 0.5;
      p.y = state.startCell.y + 0.5;
      p.cellX = state.startCell.x;
      p.cellY = state.startCell.y;
      state.oil = Math.max(0, state.oil - 15);
      state.invuln = 2.5;
      p.vx = 0;
      p.vy = 0;
      state.events.push('hurt');
      state.fx.push({ kind: 'hurt', x: state.startCell.x + 0.5, y: state.startCell.y + 0.5 });
    }
  }

  // Exit.
  if (pcx === level.exit.x && pcy === level.exit.y) {
    if (state.exitActive) {
      state.won = true;
      state.winStats = {
        time: state.time,
        steps: state.steps,
        oil: state.oil,
        coverage: coverageOf(state),
        stars: computeStars(state),
      };
      state.events.push('win');
      state.fx.push({ kind: 'win', x: level.exit.x + 0.5, y: level.exit.y + 0.5 });
    } else if (state.exitTouchCooldown <= 0) {
      state.events.push('exitlocked');
      state.exitTouchCooldown = 4;
    }
  }
}
