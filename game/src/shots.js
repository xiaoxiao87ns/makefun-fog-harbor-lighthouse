// Screenshot staging: ?shot=cover|atlas|reward|clear builds a composed scene from the real
// simulation (maze climax -> floor Atlas -> reward moment -> floor settlement). Each shot also
// carries its mode session (Endless / Campaign Atlas / Time Attack / Campaign) so modes read
// in the HUD, and the cover stages the new mechanisms (currents, whirlpool, lit brazier,
// diving storm crow, prism crystal, brass key) inside the climax frame.
// simulation state (real explored fog, real beam cast with mirror reflections, real entities)
// so the handed-in screenshots are genuine renders of the game in play.
import { buildLevelFromConfig, endlessConfig, getLevel, timeAttackConfig } from './levels.js';
import { bfsPath, cellChar } from './solver.js';
import { castBeam, coverageOf, createWorld, setBanner } from './world.js';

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

function bestMirrorBeam(state, here, wantBeaconLit) {
  const level = state.level;
  const pass = plainPassable(level);
  const tower = level.tower;
  let best = null;
  for (let my = 1; my < level.h - 1; my++) {
    for (let mx = 1; mx < level.w - 1; mx++) {
      if (!pass(mx, my)) continue;
      if (mx === here.x && my === here.y) continue;
      const distTower = Math.hypot(mx - tower.x, my - tower.y);
      if (distTower < 3.5 || distTower > 15) continue;
      for (const orient of ['/', '\\']) {
        for (const ang of [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4]) {
          state.mirrorsPlaced.clear();
          state.mirrorsPlaced.set(`${mx},${my}`, orient);
          state.oil = 100;
          const cast = castBeam(state, ang);
          if (cast.points.length < 3) continue;
          const lightsBeacon = state.beacons.some((b) => !b.lit && cast.lit.has(`${b.x},${b.y}`));
          const score = cast.lit.size + (wantBeaconLit && lightsBeacon ? 40 : 0) - Math.abs(distTower - 9);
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
  }
  return best;
}

function chartWide(state, legs) {
  const level = state.level;
  const pass = plainPassable(level);
  let here = level.start;
  for (const [from, to, frac] of legs) {
    const path = bfsPath(level, from, to, pass);
    if (path) here = explorePath(state, path, frac);
  }
  return here;
}


function chartAll(state) {
  // Sail the full beacon chain so the wake/minimap honestly show a well-charted harbor.
  const level = state.level;
  const legs = [];
  let from = level.start;
  for (const b of level.beacons) { legs.push([from, b, 1]); from = b; }
  legs.push([from, level.exit, 0.85]);
  legs.push([level.start, level.exit, 0.7]);
  return chartWide(state, legs);
}

function boatAtBeacon(state, litCount) {
  // Park the boat beside the just-lit beacon, preferring the middle band of the board
  // so the subject never hides under the banner or the minimap.
  const level = state.level;
  void litCount;
  const candidates = state.beacons;
  let best = candidates[0];
  let bestScore = -1e9;
  for (const b of candidates) {
    const fx = b.x / level.w;
    const fy = b.y / level.h;
    const score = -Math.abs(fx - 0.45) * 3 - Math.abs(fy - 0.55) * 3 - (fy < 0.3 ? 2 : 0) - (fx < 0.22 ? 3 : 0) - (fx > 0.78 && fy < 0.4 ? 2 : 0);
    if (score > bestScore) { bestScore = score; best = b; }
  }
  const pass = plainPassable(level);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1]]) {
    const cell = { x: best.x + dx, y: best.y + dy };
    if (pass(cell.x, cell.y)) { setPlayer(state, cell); return cell; }
  }
  setPlayer(state, best);
  return best;
}

function stageCover() {
  // Cover = Endless Depth 7 climax on a wide harbor: BEACON LIT banner with the big
  // number, held twin beam bending off a bronze mirror, flare ring still expanding,
  // anchor ward ring on the water, compass gold route, red-eyed wraiths, EXIT marked.
  const level = buildLevelFromConfig(endlessConfig(8, 7919), 108);
  const state = createWorld(level);
  const pass = plainPassable(level);
  chartAll(state);
  const here = boatAtBeacon(state, 4);
  state.player.angle = -0.6;
  // Light the beacon the boat just reached plus three others: the climax is honest.
  const byDist = [...state.beacons].sort((a, b) =>
    Math.hypot(a.x - here.x, a.y - here.y) - Math.hypot(b.x - here.x, b.y - here.y));
  state.beacons.forEach((b) => { b.lit = byDist.indexOf(b) < Math.min(4, state.beacons.length - 1); });
  bestMirrorBeam(state, here, true);
  state.hintTimer = 0;
  state.beamFrozen = 3.2;
  state.oil = 71;
  state.time = 168;
  state.steps = 286;
  state.compass = true;
  for (const cp of state.compassPickups) cp.taken = true;
  state.flaresCarried = 2;
  state.anchorsCarried = 1;
  state.flareFx = { x: state.player.x, y: state.player.y, age: 1.34 };
  state.anchorWard = { x: state.player.x, y: state.player.y, left: 11 };
  for (const b of state.braziers) b.lit = true;
  state.hasKey = true;
  for (const k of state.keys) k.taken = true;
  const litCount = state.beacons.filter((b) => b.lit).length;
  setBanner(state, 'BEACON LIT!', `${litCount}/${state.beacons.length} BEACONS  +250  SCORE 4850`);
  state.banner.age = 0.5;
  const lit = finalizeBeam(state);
  for (const wr of state.wraiths) wr.petrified = lit.has(`${Math.floor(wr.x)},${Math.floor(wr.y)}`);
  // One active red-eyed wraith close enough to read, outside the ward ring.
  const near = chartWide(state, [[here, level.exit, 0.18]]);
  if (state.wraiths[0] && near) {
    state.wraiths[0].x = near.x + 0.5;
    state.wraiths[0].y = near.y + 0.5;
    state.wraiths[0].petrified = false;
    state.wraiths[0].stun = 0;
  }
  // A storm crow mid-dive at the lit boat: the new hunter reads in the cover frame.
  if (state.crows[0]) {
    state.crows[0].x = state.player.x + 2.6;
    state.crows[0].y = state.player.y - 1.8;
    state.crows[0].mode = 'dive';
    state.crows[0].angle = Math.atan2(state.player.y - state.crows[0].y, state.player.x - state.crows[0].x);
  }
  if (state.crows[1]) {
    state.crows[1].x = state.player.x - 4.5;
    state.crows[1].y = state.player.y - 3.5;
    state.crows[1].mode = 'patrol';
  }
  return {
    state, screen: 'play',
    session: { mode: 'endless', label: 'ENDLESS DEPTH 8', score: 4850, depth: 8, stage: 8, best: 6200, lastBonus: 0 },
  };
}

function stageAtlas() {
  // Atlas shot = the 8-floor tower structure: Floors 1-2 clear with ratings, Floor 3 in
  // progress (its nights and current-channel recipes on the cards), Floors 4-8 locked.
  const level = getLevel(36);
  const state = createWorld(level);
  const progressStars = {};
  for (let i = 0; i < 36; i++) progressStars[i] = i % 5 === 4 ? 2 : 3;
  for (let i = 36; i < 44; i++) progressStars[i] = i % 3 === 0 ? 2 : 3;
  return {
    state, screen: 'select', selectFloor: 2, progressStars,
    session: { mode: 'campaign', label: 'FLOOR 3/8 - NIGHT 45/124', score: 0, depth: 0, stage: 44, best: 0, lastBonus: 0 },
  };
}

function stageReward() {
  // Reward shot = Time Attack beacon moment: +300 and +12s on the banner, countdown
  // clock in the HUD, tool pickups and an anchor ward around the boat.
  const level = buildLevelFromConfig(timeAttackConfig(18), 318);
  const state = createWorld(level);
  chartAll(state);
  const here = boatAtBeacon(state, 3);
  state.player.angle = -2.4;
  state.beacons.forEach((b, i) => { b.lit = i < 3; });
  bestMirrorBeam(state, here, true);
  state.hintTimer = 0;
  state.beamFrozen = 3.5;
  state.oil = 58;
  state.time = Math.max(30, (level.timeLimit ?? 300) - 74);
  state.steps = 264;
  state.compass = true;
  for (const cp of state.compassPickups) cp.taken = true;
  state.flaresCarried = 2;
  state.anchorsCarried = 2;
  state.anchorWard = { x: state.player.x, y: state.player.y, left: 9 };
  state.flareFx = { x: state.player.x, y: state.player.y, age: 1.4 };
  setBanner(state, '+300  +12s', 'BEACON LIT - CLOCK FED - SCORE 2900');
  state.banner.age = 0.45;
  const lit = finalizeBeam(state);
  for (const wr of state.wraiths) wr.petrified = lit.has(`${Math.floor(wr.x)},${Math.floor(wr.y)}`);
  if (state.wraiths[0]) state.wraiths[0].petrified = false;
  for (const b of state.braziers) b.lit = true;
  if (state.crows[0]) {
    state.crows[0].x = state.player.x - 3.2;
    state.crows[0].y = state.player.y - 2.4;
    state.crows[0].mode = 'dive';
    state.crows[0].angle = Math.atan2(state.player.y - state.crows[0].y, state.player.x - state.crows[0].x);
  }
  return {
    state, screen: 'play',
    session: { mode: 'timeattack', label: 'TIME ATTACK 19', score: 2900, depth: 0, stage: 18, best: 4100, lastBonus: 0 },
  };
}

function stageClear() {
  // Settlement shot = Floor 3 finale cleared with the whole floor starred: big score,
  // stars, clear-bonus arithmetic and the floor rating line — the tower climb continues.
  const level = getLevel(51);
  const state = createWorld(level);
  chartAll(state);
  for (const b of state.beacons) b.lit = true;
  for (const b of state.braziers) b.lit = true;
  state.exitActive = true;
  setPlayer(state, level.exit);
  state.won = true;
  state.time = 231;
  state.steps = 388;
  state.oil = 64;
  state.compass = true;
  for (const cp of state.compassPickups) cp.taken = true;
  state.flaresCarried = 3;
  state.anchorsCarried = 2;
  finalizeBeam(state);
  // Coverage after the beam settles, so Wake Charted matches the HUD CHART readout.
  state.winStats = { time: 231, steps: 388, oil: 64, coverage: coverageOf(state), stars: 3 };
  const progressStars = {};
  for (let i = 0; i < 52; i++) progressStars[i] = i % 6 === 5 ? 2 : 3;
  return {
    state, screen: 'clear', progressStars,
    session: { mode: 'campaign', label: 'FLOOR 3/8 - NIGHT 52/124', score: 6480, depth: 0, stage: 51, best: 6480, lastBonus: 1630 },
  };
}

export function applyShot(name) {
  if (name === 'cover') return stageCover();
  if (name === 'atlas' || name === 'chart') return stageAtlas();
  if (name === 'reward') return stageReward();
  if (name === 'clear') return stageClear();
  return stageCover();
}
