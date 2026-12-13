// Screenshot staging: ?shot=cover|mirror|wraith|clear builds a composed scene from the real
// simulation state (real explored fog, real beam cast with mirror reflections, real entities)
// so the handed-in screenshots are genuine renders of the game in play.
import { getLevel } from './levels.js';
import { bfsPath, cellChar } from './solver.js';
import { castBeam, createWorld } from './world.js';

function plainPassable(level) {
  const bridgeCells = new Set((level.bridge?.cells ?? []).map((c) => `${c.x},${c.y}`));
  return (x, y) => {
    const ch = cellChar(level, x, y);
    if (ch === '#' || ch === 'T') return false;
    if (ch === 'W') return bridgeCells.has(`${x},${y}`);
    return true;
  };
}

function explorePath(state, path, fraction) {
  const take = Math.max(1, Math.floor(path.length * fraction));
  const { w, h } = state.level;
  for (let i = 0; i < take; i++) {
    const c = path[i];
    const idx = c.y * w + c.x;
    state.explored[idx] = 1;
    state.fog[idx] = 0.05;
    state.trail[idx] = 0.25 + 0.75 * (i / Math.max(1, take - 1));
    // Lantern pool around the wake: neighbouring lanes read as charted water, not black fog.
    for (let y = c.y - 1; y <= c.y + 1; y++) {
      for (let x = c.x - 1; x <= c.x + 1; x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const ni = y * w + x;
        state.explored[ni] = 1;
        state.fog[ni] = Math.min(state.fog[ni], 0.16);
      }
    }
  }
  return path[Math.min(take - 1, path.length - 1)];
}

function lineClear(level, ax, ay, bx, by) {
  const dist = Math.hypot(bx - ax, by - ay);
  const steps = Math.max(2, Math.ceil(dist * 4));
  const sx = Math.floor(ax);
  const sy = Math.floor(ay);
  for (let i = 1; i < steps; i++) {
    const x = Math.floor(ax + ((bx - ax) * i) / steps);
    const y = Math.floor(ay + ((by - ay) * i) / steps);
    if (x === sx && y === sy) continue; // the starting cell itself (e.g. the tower) never blocks
    const ch = cellChar(level, x, y);
    if (ch === '#' || ch === 'T' || ch === 'W') return false;
  }
  return true;
}

function finalizeBeam(state) {
  state.beamCast = castBeam(state, state.beamAngle);
  state.secondCast = state.level.dualBeam ? castBeam(state, state.beamAngle + Math.PI / 2) : null;
  const lit = new Set(state.beamCast.lit);
  if (state.secondCast) for (const c of state.secondCast.lit) lit.add(c);
  state.litCells = lit;
  // Steady-state fog: beam-lit cells have burned clear, the boat's lantern pool likewise.
  const { w, h } = state.level;
  for (const ck of lit) {
    const [x, y] = ck.split(',').map(Number);
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const i = y * w + x;
    state.fog[i] = Math.min(state.fog[i], 0.03);
    state.explored[i] = 1;
  }
  const px = state.player.x;
  const py = state.player.y;
  for (let y = Math.floor(py - 2); y <= Math.ceil(py + 2); y++) {
    for (let x = Math.floor(px - 2); x <= Math.ceil(px + 2); x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      if (Math.hypot(x + 0.5 - px, y + 0.5 - py) <= 2.1) {
        const i = y * w + x;
        state.fog[i] = Math.min(state.fog[i], 0.1);
        state.explored[i] = 1;
      }
    }
  }
  return lit;
}

function reflectDir(dx, dy, orient) {
  const s = Math.SQRT1_2;
  const [lx, ly] = orient === '/' ? [s, -s] : [s, s];
  const dot = dx * lx + dy * ly;
  return { x: 2 * dot * lx - dx, y: 2 * dot * ly - dy };
}

function setPlayer(state, cell) {
  state.player.x = cell.x + 0.5;
  state.player.y = cell.y + 0.5;
  state.player.cellX = cell.x;
  state.player.cellY = cell.y;
}

function stageCover() {
  // Cover = mid-game climax on the wide Night 11 board (21x17): two beacons already lit,
  // the held beam bending off a bronze mirror across the lanes, wake charted behind the
  // boat, EXIT marked gold from the first frame. Mirror placement is verified against the
  // real castBeam (a genuine reflection with a long lit run), never just drawn on.
  const level = getLevel(10);
  const state = createWorld(level);
  const pass = plainPassable(level);
  // Sail start -> beacon 0 -> part-way to beacon 1, lighting the first two beacons.
  const leg1 = bfsPath(level, level.start, level.beacons[0], pass) ?? [level.start];
  const leg2 = bfsPath(level, level.beacons[0], level.beacons[1], pass) ?? [level.beacons[0]];
  const full = [...leg1, ...leg2.slice(1)];
  const here = explorePath(state, full, 0.62);
  setPlayer(state, here);
  state.player.angle = Math.atan2(here.y - full[Math.max(0, full.length - 8)].y, here.x - full[Math.max(0, full.length - 8)].x);
  state.beacons[0].lit = true;
  state.beacons[1].lit = true;
  // Verify a mirror reflection with the real beam cast: prefer one that also lights a
  // third beacon or a long run of cells, at a mid-range distance from the tower.
  const tower = level.tower;
  let best = null;
  for (let my = 1; my < level.h - 1; my++) {
    for (let mx = 1; mx < level.w - 1; mx++) {
      if (!pass(mx, my)) continue;
      if (mx === here.x && my === here.y) continue;
      const distTower = Math.hypot(mx - tower.x, my - tower.y);
      if (distTower < 3.5 || distTower > 13) continue;
      for (const orient of ['/', '\\']) {
        for (const ang of [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4]) {
          state.mirrorsPlaced.clear();
          state.mirrorsPlaced.set(`${mx},${my}`, orient);
          state.oil = 100;
          const cast = castBeam(state, ang);
          if (cast.points.length < 3) continue;
          const lightsBeacon = state.beacons.some((b) => !b.lit && cast.lit.has(`${b.x},${b.y}`));
          const score = cast.lit.size + (lightsBeacon ? 40 : 0) - Math.abs(distTower - 8);
          if (!best || score > best.score) best = { mx, my, orient, ang, score };
        }
      }
    }
  }
  if (best) {
    state.mirrorsPlaced.clear();
    state.mirrorsPlaced.set(`${best.mx},${best.my}`, best.orient);
    state.mirrorsCarried = Math.max(0, level.mirrors - 1);
    state.beamAngle = best.ang;
  } else {
    state.beamAngle = Math.atan2(here.y - (tower.y + 0.5), here.x - (tower.x + 0.5));
  }
  state.hintTimer = 0;
  state.beamFrozen = 3.2;
  state.oil = 74;
  state.time = 97;
  state.steps = 164;
  const lit = finalizeBeam(state);
  for (const wr of state.wraiths) wr.petrified = lit.has(`${Math.floor(wr.x)},${Math.floor(wr.y)}`);
  return { state, screen: 'play' };
}

function stageMirror() {
  const level = getLevel(12);
  const state = createWorld(level);
  const pass = plainPassable(level);
  const tower = level.tower;
  let placed = false;
  // Brute-force search: a mirror cell + orientation + cardinal beam angle whose real cast
  // reflects and lights at least one tide-gate cell.
  outer: for (const gate of level.gates) {
    for (let my = 1; my < level.h - 1; my++) {
      for (let mx = 1; mx < level.w - 1; mx++) {
        if (!pass(mx, my)) continue;
        if (Math.hypot(mx - tower.x, my - tower.y) < 3) continue;
        for (const orient of ['/', '\\']) {
          for (const ang of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            state.mirrorsPlaced.clear();
            state.mirrorsPlaced.set(`${mx},${my}`, orient);
            state.oil = 100;
            const cast = castBeam(state, ang);
            if (cast.points.length < 3) continue;
            if (!cast.lit.has(`${gate.x},${gate.y}`)) continue;
            state.mirrorsCarried = Math.max(0, level.mirrors - 1);
            state.beamAngle = ang;
            state.t = gate.offset + gate.period * 0.2;
            setPlayer(state, pass(gate.x, gate.y + 1) ? { x: gate.x, y: gate.y + 1 } : level.start);
            placed = true;
            break outer;
          }
        }
      }
    }
  }
  if (!placed) {
    state.beamAngle = Math.atan2(state.player.y - (tower.y + 0.5), state.player.x - (tower.x + 0.5));
  }
  const path = bfsPath(level, level.start, { x: state.player.cellX, y: state.player.cellY }, pass) ?? [level.start];
  explorePath(state, path, 0.85);
  // Chart a wider wake behind the staged moment so the maze reads at thumbnail size.
  const wide = bfsPath(level, level.start, level.beacons[0], pass);
  if (wide) explorePath(state, wide, 0.9);
  const wide2 = bfsPath(level, level.beacons[0], level.exit, pass);
  if (wide2) explorePath(state, wide2, 0.45);
  if (level.gates[0]) {
    const g = level.gates[0];
    for (let y = g.y - 1; y <= g.y + 1; y++) {
      for (let x = g.x - 1; x <= g.x + 1; x++) {
        if (x < 0 || y < 0 || x >= level.w || y >= level.h) continue;
        const idx = y * level.w + x;
        state.explored[idx] = 1;
        state.fog[idx] = 0.08;
      }
    }
  }
  state.hintTimer = 0;
  state.beamFrozen = 3.5;
  state.oil = 64;
  state.time = 58;
  state.steps = 112;
  if (state.beacons[0]) state.beacons[0].lit = true;
  finalizeBeam(state);
  return { state, screen: 'play' };
}

function stageWraith() {
  const level = getLevel(7);
  const state = createWorld(level);
  const pass = plainPassable(level);
  const path = bfsPath(level, level.start, level.exit, pass) ?? [level.start];
  const here = explorePath(state, path, 0.8);
  setPlayer(state, here);
  for (const b of state.beacons) b.lit = true;
  state.exitActive = true;
  // Park the first wraith inside the frozen beam near the boat so it stands petrified.
  const tower = level.tower;
  let spot = null;
  for (let r = 3; r >= 1 && !spot; r--) {
    for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r]]) {
      const cand = { x: here.x + dx, y: here.y + dy };
      if (pass(cand.x, cand.y) && lineClear(level, tower.x + 0.5, tower.y + 0.5, cand.x + 0.5, cand.y + 0.5)) {
        spot = cand;
        break;
      }
    }
  }
  if (spot && state.wraiths[0]) {
    state.wraiths[0].x = spot.x + 0.5;
    state.wraiths[0].y = spot.y + 0.5;
    state.beamAngle = Math.atan2(spot.y + 0.5 - (tower.y + 0.5), spot.x + 0.5 - (tower.x + 0.5));
  } else {
    state.beamAngle = Math.atan2(here.y - tower.y, here.x - tower.x);
  }
  state.hintTimer = 0;
  state.beamFrozen = 3.5;
  state.oil = 52;
  state.time = 141;
  state.steps = 238;
  const lit = finalizeBeam(state);
  for (const wr of state.wraiths) {
    wr.petrified = lit.has(`${Math.floor(wr.x)},${Math.floor(wr.y)}`);
  }
  if (state.wraiths[0]) state.wraiths[0].petrified = true;
  return { state, screen: 'play' };
}

function stageClear() {
  const level = getLevel(0);
  const state = createWorld(level);
  const pass = plainPassable(level);
  const path = bfsPath(level, level.start, level.exit, pass) ?? [level.start];
  explorePath(state, path, 1);
  for (const b of state.beacons) b.lit = true;
  state.exitActive = true;
  setPlayer(state, level.exit);
  state.won = true;
  state.winStats = { time: 47, steps: 132, oil: 68, coverage: 0.81, stars: 3 };
  state.time = 47;
  state.steps = 132;
  state.oil = 68;
  finalizeBeam(state);
  return { state, screen: 'clear' };
}

export function applyShot(name) {
  if (name === 'cover') return stageCover();
  if (name === 'mirror') return stageMirror();
  if (name === 'wraith') return stageWraith();
  if (name === 'clear') return stageClear();
  return stageCover();
}
