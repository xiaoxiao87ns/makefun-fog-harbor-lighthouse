// The simulation: boat movement with collision, the rotating lighthouse beam (bronze mirror
// reflections and prism-crystal splits), creeping fog, tide gates, the moving bridge, fog
// wraiths that stone in light, storm crows that hunt in beam-light, current channels and
// whirlpools that push the hull, braziers that hold permanent safe water, a brass key and its
// chain gate, oil, beacons and the star rating. Pure state + step function — no DOM — so the
// same code is driven by the browser loop and by the headless test script.
import { bridgeCellAt, bridgeIndexAt, gateAt, gateOpenAt } from './solver.js';

export const PLAYER_RADIUS = 0.3;
export const PLAYER_SPEED = 3.4;
export const WRAITH_SPEED = 1.15;
export const BEAM_ROT_SPEED = 0.5;
export const FREEZE_SECONDS = 3.5;
export const LANTERN_RADIUS = 2.1;
export const PETRIFY_RADIUS = 1.7;
export const FLARE_RADIUS = 5.2;
export const ANCHOR_RADIUS = 2.3;
export const ANCHOR_SECONDS = 14;
export const CURRENT_PUSH = 8; // hull acceleration inside a current channel (cells/s^2)
export const WHIRLPOOL_PULL = 7; // tangential swirl acceleration near a whirlpool heart
export const BRAZIER_RADIUS = 2.6; // permanent safe-water light once a brazier is lit
export const CROW_SPEED = 2.6; // slower than the boat: outrun it or go dark
export const CROW_SIGHT = 7.5;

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
    flaresCarried: level.flares ?? 2,
    anchorsCarried: level.anchors ?? 1,
    compass: false,
    flarePickups: (level.flarePickups ?? []).map((c) => ({ x: c.x, y: c.y, taken: false })),
    anchorPickups: (level.anchorPickups ?? []).map((c) => ({ x: c.x, y: c.y, taken: false })),
    compassPickups: (level.compassPickups ?? []).map((c) => ({ x: c.x, y: c.y, taken: false })),
    anchorWard: null,
    flareFx: null,
    braziers: (level.braziers ?? []).map((c) => ({ x: c.x, y: c.y, lit: false })),
    crows: (level.crowSpawns ?? []).map((c, i) => ({
      x: c.x + 0.5, y: c.y + 0.5, ax: c.x + 0.5, ay: c.y + 0.5,
      angle: i * 2.1, mode: 'patrol', cooldown: 0, seedOff: i * 1.93, lastSeen: null,
    })),
    keys: (level.keys ?? []).map((c) => ({ x: c.x, y: c.y, taken: false })),
    hasKey: false,
    chainOpen: (level.chainGates?.length ?? 0) === 0,
    chainTouchCooldown: 0,
    banner: null,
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
      stun: 0,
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
  if (ch === 'K') return !state.chainOpen; // chain gate blocks boat and beam until unlocked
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
  const crystalCells = new Set((state.level.crystals ?? []).map((c) => key(c.x, c.y)));
  const lit = new Set([key(tower.x, tower.y)]);
  const segments = [];
  const power = state.oil > 0 ? 1 : 0.38;
  const maxDist = 46 * power;
  const stepLen = 0.07;
  // A beam is a small tree: mirrors bend a ray, a prism crystal ends the ray and throws
  // two new rays out at right angles to it. Each ray marches independently; the lit set
  // is the union, so wraiths stone in crystal-light exactly as in tower-light.
  const rays = [{
    px: tower.x + 0.5, py: tower.y + 0.5,
    dx: Math.cos(angle), dy: Math.sin(angle),
    points: [{ x: tower.x + 0.5, y: tower.y + 0.5 }],
    travelled: 0, lastCell: key(tower.x, tower.y), lastMirror: null,
    reflections: 0, usedCrystals: new Set(),
  }];
  while (rays.length) {
    const ray = rays.shift();
    let { px, py, dx, dy } = ray;
    let travelled = ray.travelled;
    let lastCell = ray.lastCell;
    let lastMirror = ray.lastMirror;
    let reflections = ray.reflections;
    const points = ray.points;
    while (travelled < maxDist) {
      px += dx * stepLen;
      py += dy * stepLen;
      travelled += stepLen;
      const cx = Math.floor(px);
      const cy = Math.floor(py);
      const ck = key(cx, cy);
      if (ck === lastCell) continue;
      if (solidAt(state, cx, cy, true)) {
        points.push({ x: px - dx * stepLen * 0.5, y: py - dy * stepLen * 0.5 });
        break;
      }
      lit.add(ck);
      if (crystalCells.has(ck) && !ray.usedCrystals.has(ck)) {
        const mx = cx + 0.5;
        const my = cy + 0.5;
        points.push({ x: mx, y: my });
        for (const sign of [1, -1]) {
          const ndx = -dy * sign;
          const ndy = dx * sign;
          const used = new Set(ray.usedCrystals);
          used.add(ck);
          rays.push({
            px: mx + ndx * 0.55, py: my + ndy * 0.55, dx: ndx, dy: ndy,
            points: [{ x: mx, y: my }],
            travelled, lastCell: ck, lastMirror: null,
            reflections, usedCrystals: used,
          });
        }
        break; // the incoming ray is spent in the split
      }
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
    if (points.length === 1) points.push({ x: px, y: py });
    else if (travelled >= maxDist) points.push({ x: px, y: py });
    segments.push(points);
    if (segments.length > 24) break; // crystal chains stay bounded
  }
  return { points: segments[0] ?? [], segments, lit, angle };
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
  if (state.mirrorsCarried > 0 && (ch === '.' || ch === 'o' || ch === 'B' || ch === 'S' || ch === 'f' || ch === 'a' || ch === 'c' || ch === 'b' || ch === 'k')) {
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
    if (ch === '.' || ch === 'o' || ch === 'B' || ch === 'S' || ch === 'f' || ch === 'a' || ch === 'c' || ch === 'b' || ch === 'k') {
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


export function setBanner(state, title, sub) {
  state.banner = { title, sub, age: 0 };
}

/** Signal flare (F): a red star-shell over the boat. Burns fog back in a wide ring,
 *  charts everything it touches and stones every wraith inside the light for 4 s. */
function fireFlare(state) {
  if (state.flaresCarried <= 0) { state.events.push('deny'); return; }
  state.flaresCarried -= 1;
  const p = state.player;
  revealAt(state, p.x, p.y, FLARE_RADIUS);
  const { w, h } = state.level;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) <= FLARE_RADIUS) {
        const i = y * w + x;
        state.explored[i] = 1;
        state.fog[i] = Math.min(state.fog[i], 0.04);
      }
    }
  }
  let stoned = 0;
  for (const wr of state.wraiths) {
    if (Math.hypot(wr.x - p.x, wr.y - p.y) <= FLARE_RADIUS - 0.6) { wr.stun = Math.max(wr.stun, 4); stoned += 1; }
  }
  for (const crow of state.crows ?? []) {
    if (Math.hypot(crow.x - p.x, crow.y - p.y) <= FLARE_RADIUS) {
      crow.mode = 'retreat';
      crow.cooldown = Math.max(crow.cooldown, 5);
      crow.lastSeen = null;
    }
  }
  state.flareFx = { x: p.x, y: p.y, age: 0 };
  state.events.push('flare');
  state.fx.push({ kind: 'flare', x: p.x, y: p.y });
  setBanner(state, 'FLARE AWAY!', stoned ? `${stoned} WRAITH${stoned > 1 ? 'S' : ''} TURNED TO STONE` : 'THE FOG BURNS BACK');
}

/** Anchor ward (G): drop the keeper's anchor. For 14 s its teal ring is safe water —
 *  wraiths inside turn to stone and the boat cannot be washed back while inside. */
function dropAnchor(state) {
  if (state.anchorsCarried <= 0) { state.events.push('deny'); return; }
  state.anchorsCarried -= 1;
  state.anchorWard = { x: state.player.x, y: state.player.y, left: ANCHOR_SECONDS };
  state.events.push('anchor');
  state.fx.push({ kind: 'anchor', x: state.player.x, y: state.player.y });
  setBanner(state, 'ANCHOR WARD!', 'SAFE WATER FOR 14 SECONDS');
}

export function inAnchorWard(state, x, y) {
  const ward = state.anchorWard;
  return Boolean(ward && ward.left > 0 && Math.hypot(x - ward.x, y - ward.y) <= ANCHOR_RADIUS);
}

export function nearLitBrazier(state, x, y) {
  return (state.braziers ?? []).some((b) => b.lit && Math.hypot(x - (b.x + 0.5), y - (b.y + 0.5)) <= BRAZIER_RADIUS);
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
  state.chainTouchCooldown = Math.max(0, (state.chainTouchCooldown ?? 0) - dt);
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
  if (input.flare) fireFlare(state);
  if (input.anchor) dropAnchor(state);
  if (state.banner) { state.banner.age += dt; if (state.banner.age > 2.6) state.banner = null; }
  if (state.flareFx) { state.flareFx.age += dt; if (state.flareFx.age > 1.6) state.flareFx = null; }
  if (state.anchorWard) { state.anchorWard.left -= dt; if (state.anchorWard.left <= 0) state.anchorWard = null; }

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
  const mx = Number.isFinite(input.moveX) ? input.moveX : 0;
  const my = Number.isFinite(input.moveY) ? input.moveY : 0;
  const mag = Math.hypot(mx, my);
  p.moving = mag > 0.01;
  const wantVx = p.moving ? (mx / mag) * Math.min(1, mag) * PLAYER_SPEED : 0;
  const wantVy = p.moving ? (my / mag) * Math.min(1, mag) * PLAYER_SPEED : 0;
  const ease = Math.min(1, dt * 9);
  p.vx += (wantVx - p.vx) * ease;
  p.vy += (wantVy - p.vy) * ease;
  if (Math.abs(p.vx) < 0.01 && !p.moving) p.vx = 0;
  if (Math.abs(p.vy) < 0.01 && !p.moving) p.vy = 0;
  // Terrain pushes the hull: current channels shove along their chevrons, whirlpools
  // swirl tangentially around their heart. Both are weaker than full thrust, so a keeper
  // can always fight across — at the price of time and oil.
  {
    const cellCh = cellAt(state, Math.floor(p.x), Math.floor(p.y));
    const cur = (level.currents ?? []).find((c) => c.x === Math.floor(p.x) && c.y === Math.floor(p.y));
    if (cur) {
      p.vx += cur.dx * CURRENT_PUSH * dt;
      p.vy += cur.dy * CURRENT_PUSH * dt;
      p.inCurrent = true;
    } else p.inCurrent = false;
    void cellCh;
    for (const wp of level.whirlpools ?? []) {
      const dxw = p.x - (wp.x + 0.5);
      const dyw = p.y - (wp.y + 0.5);
      const dist = Math.hypot(dxw, dyw);
      if (dist < 1.7 && dist > 0.05) {
        const fall = 1 - dist / 1.7;
        p.vx += ((-dyw / dist) * WHIRLPOOL_PULL * fall - (dxw / dist) * 3 * fall) * dt;
        p.vy += ((dxw / dist) * WHIRLPOOL_PULL * fall - (dyw / dist) * 3 * fall) * dt;
        p.inWhirlpool = true;
      }
    }
    if (!(level.whirlpools ?? []).some((wp) => Math.hypot(p.x - (wp.x + 0.5), p.y - (wp.y + 0.5)) < 1.7)) p.inWhirlpool = false;
  }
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
      else if (lantern.has(ck) || nearLitBrazier(state, x + 0.5, y + 0.5)) state.fog[i] = Math.max(0, state.fog[i] - 2.2 * dt);
      else {
        const cap = state.explored[i] ? 0.26 : 1;
        state.fog[i] = Math.min(cap, state.fog[i] + 0.018 * dt);
      }
      if (lit.has(ck) || lantern.has(ck) || nearLitBrazier(state, x + 0.5, y + 0.5)) state.explored[i] = 1;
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
      setBanner(state, 'BEACON LIT!', `${state.beacons.filter((bb) => bb.lit).length}/${state.beacons.length} BEACONS  +250`);
      state.fx.push({ kind: 'beacon', x: b.x + 0.5, y: b.y + 0.5 });
      revealAt(state, b.x + 0.5, b.y + 0.5, 2.4);
      if (state.beacons.every((bb) => bb.lit) && !state.exitActive) {
        state.exitActive = true;
        state.events.push('exitopen');
        setBanner(state, 'EXIT AWAKE!', 'SAIL HOME TO THE GOLD BUOY');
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

  for (const f of state.flarePickups) {
    if (!f.taken && Math.hypot(p.x - (f.x + 0.5), p.y - (f.y + 0.5)) < 0.62) {
      f.taken = true;
      state.flaresCarried += 1;
      state.events.push('flarePickup');
      state.fx.push({ kind: 'flarePickup', x: f.x + 0.5, y: f.y + 0.5 });
    }
  }
  for (const a of state.anchorPickups) {
    if (!a.taken && Math.hypot(p.x - (a.x + 0.5), p.y - (a.y + 0.5)) < 0.62) {
      a.taken = true;
      state.anchorsCarried += 1;
      state.events.push('anchorPickup');
      state.fx.push({ kind: 'anchorPickup', x: a.x + 0.5, y: a.y + 0.5 });
    }
  }
  for (const cItem of state.compassPickups) {
    if (!cItem.taken && Math.hypot(p.x - (cItem.x + 0.5), p.y - (cItem.y + 0.5)) < 0.62) {
      cItem.taken = true;
      state.compass = true;
      state.events.push('compass');
      state.fx.push({ kind: 'compass', x: cItem.x + 0.5, y: cItem.y + 0.5 });
      setBanner(state, 'COMPASS FOUND!', 'THE GOLD ROUTE DRAWS ITSELF');
      revealAt(state, p.x, p.y, 3.2);
    }
  }

  for (const b of state.braziers) {
    if (!b.lit && Math.hypot(p.x - (b.x + 0.5), p.y - (b.y + 0.5)) < 0.7) {
      b.lit = true;
      state.events.push('brazier');
      state.fx.push({ kind: 'brazier', x: b.x + 0.5, y: b.y + 0.5 });
      revealAt(state, b.x + 0.5, b.y + 0.5, BRAZIER_RADIUS);
    }
  }
  for (const kItem of state.keys) {
    if (!kItem.taken && Math.hypot(p.x - (kItem.x + 0.5), p.y - (kItem.y + 0.5)) < 0.62) {
      kItem.taken = true;
      state.hasKey = true;
      state.events.push('key');
      state.fx.push({ kind: 'key', x: kItem.x + 0.5, y: kItem.y + 0.5 });
      setBanner(state, 'BRASS KEY!', 'THE CHAIN GATE WILL OPEN');
    }
  }
  if (!state.chainOpen) {
    for (const gate of level.chainGates ?? []) {
      if (Math.hypot(p.x - (gate.x + 0.5), p.y - (gate.y + 0.5)) < 1.15) {
        if (state.hasKey) {
          state.chainOpen = true;
          state.hasKey = false;
          state.events.push('chain');
          state.fx.push({ kind: 'chain', x: gate.x + 0.5, y: gate.y + 0.5 });
          setBanner(state, 'CHAIN GATE OPEN!', 'THE WAY THROUGH IS YOURS');
        } else if (state.chainTouchCooldown <= 0) {
          state.events.push('chainlocked');
          state.chainTouchCooldown = 4;
        }
      }
    }
  }

  // Wraiths: the lighthouse beam turns them to stone; the boat's own lantern only slows
  // them (they shrink from its glow but can still reach a careless keeper).
  for (const wr of state.wraiths) {
    const wcx = Math.floor(wr.x);
    const wcy = Math.floor(wr.y);
    const inBeam = lit.has(key(wcx, wcy));
    const nearLantern = Math.hypot(wr.x - p.x, wr.y - p.y) <= PETRIFY_RADIUS;
    wr.stun = Math.max(0, (wr.stun ?? 0) - dt);
    const nowStone = inBeam || wr.stun > 0 || inAnchorWard(state, wr.x, wr.y) || nearLitBrazier(state, wr.x, wr.y);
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
    if (!wr.petrified && state.invuln <= 0 && !inAnchorWard(state, p.x, p.y) && !nearLitBrazier(state, p.x, p.y) && Math.hypot(wr.x - p.x, wr.y - p.y) < 0.55) {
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

  // Storm crows: the wraith's mirror image. They fly over walls and hunt only a boat
  // caught in beam-light; go dark (or flare them off) and they lose the scent. A strike
  // costs oil and knocks the hull sideways, then the crow wheels away to its perch.
  {
    const playerLit = lit.has(key(pcx, pcy));
    for (const crow of state.crows) {
      crow.cooldown = Math.max(0, crow.cooldown - dt);
      const distP = Math.hypot(p.x - crow.x, p.y - crow.y);
      if (crow.mode !== 'retreat' && crow.cooldown <= 0 && playerLit && distP < CROW_SIGHT) {
        crow.mode = 'dive';
        crow.lastSeen = { x: p.x, y: p.y };
      } else if (crow.mode === 'dive' && !playerLit && crow.lastSeen
        && Math.hypot(crow.lastSeen.x - crow.x, crow.lastSeen.y - crow.y) < 0.6) {
        crow.mode = 'retreat';
        crow.cooldown = Math.max(crow.cooldown, 2.5);
        crow.lastSeen = null;
      }
      if (crow.mode === 'dive') {
        const target = playerLit ? p : (crow.lastSeen ?? p);
        const dx = target.x - crow.x;
        const dy = target.y - crow.y;
        const len = Math.hypot(dx, dy) || 1;
        crow.x += (dx / len) * CROW_SPEED * dt;
        crow.y += (dy / len) * CROW_SPEED * dt;
        crow.angle = Math.atan2(dy, dx);
        if (distP < 0.55 && state.invuln <= 0 && !inAnchorWard(state, p.x, p.y)) {
          state.oil = Math.max(0, state.oil - 10);
          p.vx += ((p.x - crow.x) / (distP || 1)) * 3.2;
          p.vy += ((p.y - crow.y) / (distP || 1)) * 3.2;
          state.invuln = 2.5;
          crow.mode = 'retreat';
          crow.cooldown = 6;
          crow.lastSeen = null;
          state.events.push('crow');
          state.fx.push({ kind: 'crow', x: p.x, y: p.y });
        }
      } else if (crow.mode === 'retreat') {
        const dx = crow.ax - crow.x;
        const dy = crow.ay - crow.y;
        const len = Math.hypot(dx, dy);
        if (len < 0.4) crow.mode = 'patrol';
        else {
          crow.x += (dx / len) * 2.2 * dt;
          crow.y += (dy / len) * 2.2 * dt;
          crow.angle = Math.atan2(dy, dx);
        }
      } else {
        crow.angle += dt * 0.55;
        const tx = crow.ax + Math.cos(crow.angle + crow.seedOff) * 2.4;
        const ty = crow.ay + Math.sin(crow.angle + crow.seedOff) * 2.4;
        crow.x += (tx - crow.x) * Math.min(1, dt * 2.2);
        crow.y += (ty - crow.y) * Math.min(1, dt * 2.2);
      }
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
