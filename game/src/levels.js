// The eighteen fog-harbor levels: seeded maze carving, feature placement (tower, beacons, tide
// gates, the moving bridge, wraith lairs, oil), and a solve-and-repair loop so every shipped
// maze is proven finishable by solver.js before it is ever played. Each level introduces one
// new mechanism; the last mixes them all under the storm.
import { bfsDistances, solveLevel } from './solver.js';

export const LEVEL_CONFIGS = [
  { name: 'Night 1: First Crossing', en: 'First Crossing', hint: 'Light every beacon buoy so the exit buoy wakes. Your bow lantern lights the fog.', w: 15, h: 13, seed: 1101, beacons: 2, oils: 4, mirrors: 0, gates: 0, wraiths: 0, par: 90 },
  { name: 'Night 2: Hold the Light', en: 'Hold the Light', hint: 'Press Space (or tap Hold) to freeze the rotating beam for a few seconds. It burns oil.', w: 15, h: 13, seed: 2202, beacons: 2, oils: 5, mirrors: 0, gates: 0, wraiths: 0, par: 105 },
  { name: 'Night 3: Mirrorworks', en: 'Mirrorworks', hint: 'Q places a bronze mirror, E turns it. The beam refracts 90 degrees off the mirror face.', w: 17, h: 15, seed: 3303, beacons: 3, oils: 5, mirrors: 2, gates: 0, wraiths: 0, par: 140 },
  { name: 'Night 4: Refracted Lanes', en: 'Refracted Lanes', hint: 'Hold the beam onto a mirror and the light runs the whole lane. Wraiths fear light; stone does not.', w: 17, h: 15, seed: 4404, beacons: 3, oils: 5, mirrors: 3, gates: 0, wraiths: 0, par: 165 },
  { name: 'Night 5: Tide Gates', en: 'Tide Gates', hint: 'Tide gates open and close on a beat. The ring on each gate counts down to the next swing.', w: 17, h: 15, seed: 5505, beacons: 3, oils: 5, mirrors: 2, gates: 2, wraiths: 0, gatePeriod: 8, par: 175 },
  { name: 'Night 6: Tide Channel', en: 'Tide Channel', hint: 'Three tide gates, three different beats. A lit gate shows its ring early, so count ahead.', w: 19, h: 15, seed: 6606, beacons: 3, oils: 6, mirrors: 2, gates: 3, wraiths: 0, gatePeriod: 7, par: 200 },
  { name: 'Night 7: Wraiths in the Fog', en: 'Wraiths in the Fog', hint: 'Wraiths move only in darkness. Beam-light turns them to stone. Never touch an active wraith!', w: 17, h: 15, seed: 7707, beacons: 3, oils: 6, mirrors: 2, gates: 1, wraiths: 2, gatePeriod: 8, par: 200 },
  { name: 'Night 8: The Stone Choir', en: 'The Stone Choir', hint: 'Three wraiths drift the lanes. Where your held beam sweeps, they stand in a stone row: that is the safe road.', w: 19, h: 17, seed: 8808, beacons: 4, oils: 6, mirrors: 3, gates: 2, wraiths: 3, gatePeriod: 8, par: 255 },
  { name: 'Night 9: Prism Lights', en: 'Prism Lights', hint: 'The prism tower casts two beams at right angles. Mirror refraction works on both: double the lit dead ends.', w: 19, h: 17, seed: 9909, beacons: 4, oils: 6, mirrors: 2, gates: 2, wraiths: 2, gatePeriod: 8, dualBeam: true, par: 255 },
  { name: 'Night 10: The Moving Bridge', en: 'The Moving Bridge', hint: 'The ferry bridge rides the water channel back and forth. Step aboard and it carries you; no deck, no crossing.', w: 19, h: 17, seed: 1010, beacons: 4, oils: 6, mirrors: 3, gates: 1, wraiths: 2, gatePeriod: 8, bridge: true, par: 280 },
  { name: 'Night 11: Storm\'s Edge', en: "Storm's Edge", hint: 'Storm closing in: twin beams, tide gates and wraiths share one night. Spend oil sparingly, cut corners.', w: 21, h: 17, seed: 1111, beacons: 4, oils: 7, mirrors: 3, gates: 2, wraiths: 2, gatePeriod: 7, dualBeam: true, par: 305 },
  { name: 'Night 12: The Storm Night', en: 'The Storm Night', hint: 'The last storm night of the first crossing. Light every beacon, ride the bridge home to the tower.', w: 21, h: 19, seed: 1212, beacons: 5, oils: 7, mirrors: 3, gates: 3, wraiths: 3, gatePeriod: 7, dualBeam: true, bridge: true, par: 385 },
  { name: 'Night 13: Refracted Tide', en: 'Refracted Tide', hint: 'Mirrors bend the beam into the tide channel. Light a gate before its ring runs out and slip through.', w: 19, h: 17, seed: 1313, beacons: 4, oils: 6, mirrors: 3, gates: 3, wraiths: 1, gatePeriod: 7, par: 285 },
  { name: 'Night 14: Twin Stone Choir', en: 'Twin Stone Choir', hint: 'Twin beams sweep the choir of wraiths. Hold one beam steady and both lanes turn to stone at once.', w: 19, h: 17, seed: 1414, beacons: 4, oils: 6, mirrors: 2, gates: 2, wraiths: 3, gatePeriod: 8, dualBeam: true, par: 285 },
  { name: 'Night 15: Ferry and Floodgate', en: 'Ferry and Floodgate', hint: 'Ride the ferry between floodgates. Time the deck, mind the rings, and keep one mirror for the dark lane.', w: 19, h: 17, seed: 1515, beacons: 4, oils: 6, mirrors: 3, gates: 3, wraiths: 2, gatePeriod: 7, bridge: true, par: 300 },
  { name: 'Night 16: Prism Storm', en: 'Prism Storm', hint: 'Prism storm: twin beams, three gates, a choir of wraiths. Every tool you own, one black night.', w: 21, h: 19, seed: 1616, beacons: 5, oils: 7, mirrors: 3, gates: 3, wraiths: 3, gatePeriod: 7, dualBeam: true, par: 360 },
  { name: 'Night 17: The Long Crossing', en: 'The Long Crossing', hint: 'The longest reach yet: ferry, prism and wraiths over open fog water. Chart wide, sail home narrow.', w: 21, h: 19, seed: 1717, beacons: 5, oils: 7, mirrors: 3, gates: 2, wraiths: 3, gatePeriod: 8, dualBeam: true, bridge: true, par: 400 },
  { name: 'Night 18: Home Through the Storm', en: 'Home Through the Storm', hint: 'Final night. Everything at once, oil low and storm high. Light the beacons and come home to the tower.', w: 23, h: 21, seed: 1818, beacons: 5, oils: 8, mirrors: 4, gates: 3, wraiths: 4, gatePeriod: 7, dualBeam: true, bridge: true, par: 470 },
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function carveMaze(w, h, rng) {
  const grid = Array.from({ length: h }, () => Array(w).fill('#'));
  const stack = [{ x: 1, y: 1 }];
  grid[1][1] = '.';
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && grid[ny][nx] === '#') options.push({ x: nx, y: ny });
    }
    if (!options.length) {
      stack.pop();
      continue;
    }
    const next = options[Math.floor(rng() * options.length)];
    grid[(cur.y + next.y) / 2][(cur.x + next.x) / 2] = '.';
    grid[next.y][next.x] = '.';
    stack.push(next);
  }
  // Knock out a few extra walls so the lanes loop instead of being one long tree.
  const loops = Math.round((w * h) / 16);
  for (let i = 0; i < loops; i++) {
    const x = 1 + Math.floor(rng() * (w - 2));
    const y = 1 + Math.floor(rng() * (h - 2));
    if (grid[y][x] !== '#') continue;
    const horizontal = grid[y][x - 1] === '.' && grid[y][x + 1] === '.';
    const vertical = grid[y - 1][x] === '.' && grid[y + 1][x] === '.';
    if (horizontal || vertical) grid[y][x] = '.';
  }
  return grid;
}

function floorCells(grid, w, h) {
  const out = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (grid[y][x] === '.') out.push({ x, y });
  return out;
}

function distancesOnGrid(grid, w, h, from) {
  const dist = new Map();
  const q = [from];
  dist.set(`${from.x},${from.y}`, 0);
  let head = 0;
  while (head < q.length) {
    const c = q[head++];
    const d = dist.get(`${c.x},${c.y}`);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (grid[ny][nx] === '#') continue;
      const k = `${nx},${ny}`;
      if (dist.has(k)) continue;
      dist.set(k, d + 1);
      q.push({ x: nx, y: ny });
    }
  }
  return dist;
}

function farthestCell(dist) {
  let best = null;
  let bestD = -1;
  for (const [k, d] of dist) {
    if (d > bestD) {
      bestD = d;
      const [x, y] = k.split(',').map(Number);
      best = { x, y };
    }
  }
  return best;
}

function shuffle(items, rng) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildOnce(cfg, rng) {
  const { w, h } = cfg;
  const grid = carveMaze(w, h, rng);
  const floors = () => floorCells(grid, w, h);
  const isFree = (x, y) => grid[y][x] === '.';
  const taken = new Set();
  const claim = (c) => taken.add(`${c.x},${c.y}`);
  const isTaken = (x, y) => taken.has(`${x},${y}`);

  // Tower: a floor cell near the middle with at least three open neighbours, so the beam
  // can leave in most directions. It stays impassable once claimed.
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  const towerCandidates = floors()
    .filter((c) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => isFree(c.x + dx, c.y + dy)).length >= 3)
    .sort((a, b) => (Math.abs(a.x - cx) + Math.abs(a.y - cy)) - (Math.abs(b.x - cx) + Math.abs(b.y - cy)));
  const tower = towerCandidates[0] ?? floors()[0];
  grid[tower.y][tower.x] = 'T';
  claim(tower);

  const distFromTower = distancesOnGrid(grid, w, h, tower);
  // distancesOnGrid treats 'T' as floor-ish start only; recompute blocked-by-tower distances
  // from the tower cell itself by temporarily treating neighbours as the frontier.
  const openDist = (from) => {
    const dist = new Map();
    const q = [from];
    dist.set(`${from.x},${from.y}`, 0);
    let head = 0;
    while (head < q.length) {
      const c = q[head++];
      const d = dist.get(`${c.x},${c.y}`);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = c.x + dx;
        const ny = c.y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (grid[ny][nx] === '#' || grid[ny][nx] === 'T') continue;
        const k = `${nx},${ny}`;
        if (dist.has(k)) continue;
        dist.set(k, d + 1);
        q.push({ x: nx, y: ny });
      }
    }
    return dist;
  };
  void distFromTower;
  const start = farthestCell(openDist(tower));
  claim(start);
  const distFromStart = openDist(start);
  const exit = farthestCell(distFromStart);
  claim(exit);
  const maxDist = distFromStart.get(`${exit.x},${exit.y}`) ?? 1;

  // Beacons by farthest-point sampling so they spread across the maze.
  const beacons = [];
  const anchors = [start, exit];
  for (let i = 0; i < cfg.beacons; i++) {
    let best = null;
    let bestScore = -1;
    for (const c of floors()) {
      if (isTaken(c.x, c.y)) continue;
      const dStart = distFromStart.get(`${c.x},${c.y}`);
      if (dStart === undefined || dStart < 3) continue;
      let score = dStart;
      for (const a of anchors) score = Math.min(score, Math.abs(c.x - a.x) + Math.abs(c.y - a.y) * 2);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (!best) break;
    beacons.push(best);
    anchors.push(best);
    claim(best);
  }
  for (const b of beacons) grid[b.y][b.x] = 'B';
  grid[start.y][start.x] = 'S';
  grid[exit.y][exit.x] = 'E';

  // Moving bridge: a three-cell water channel cut across a lane, with carved landings.
  let bridge = null;
  if (cfg.bridge) {
    const spots = [];
    for (let x = 2; x < w - 2; x++) {
      for (let y = 2; y < h - 4; y++) spots.push({ x, y });
    }
    for (const spot of shuffle(spots, rng)) {
      const { x, y } = spot;
      const cells = [{ x, y }, { x, y: y + 1 }, { x, y: y + 2 }];
      if (cells.some((c) => isTaken(c.x, c.y))) continue;
      const landings = [{ x, y: y - 1 }, { x, y: y + 3 }];
      if (landings.some((c) => grid[c.y][c.x] === 'T' || grid[c.y][c.x] === 'B' || grid[c.y][c.x] === 'E' || grid[c.y][c.x] === 'S')) continue;
      for (const c of cells) grid[c.y][c.x] = 'W';
      for (const c of landings) if (grid[c.y][c.x] === '#') grid[c.y][c.x] = '.';
      bridge = { cells, stepDur: 2 };
      break;
    }
    if (!bridge) return null;
  }

  // Tide gates on straight corridor cells, spaced out, away from the start.
  const gates = [];
  if (cfg.gates > 0) {
    const period = cfg.gatePeriod ?? 8;
    const corridor = floors().filter((c) => {
      if (isTaken(c.x, c.y)) return false;
      const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => isFree(c.x + dx, c.y + dy)).length;
      const d = distFromStart.get(`${c.x},${c.y}`) ?? 0;
      return open === 2 && d > maxDist * 0.2;
    });
    for (const c of shuffle(corridor, rng)) {
      if (gates.length >= cfg.gates) break;
      if (gates.some((g) => Math.abs(g.x - c.x) + Math.abs(g.y - c.y) < 4)) continue;
      grid[c.y][c.x] = 'G';
      gates.push({ x: c.x, y: c.y, period, offset: (gates.length * period) / Math.max(1, cfg.gates) });
      claim(c);
    }
    if (gates.length < cfg.gates) return null;
  }

  // Oil lamps scattered on free floor.
  const oils = [];
  const oilSpots = shuffle(floors().filter((c) => !isTaken(c.x, c.y)), rng);
  for (const c of oilSpots) {
    if (oils.length >= cfg.oils) break;
    if (oils.some((o) => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) < 3)) continue;
    oils.push(c);
    claim(c);
  }
  for (const o of oils) grid[o.y][o.x] = 'o';

  // Wraith lairs: deep cells far from the start and from each beacon.
  const wraithSpawns = [];
  if (cfg.wraiths > 0) {
    const lairs = floors().filter((c) => {
      if (isTaken(c.x, c.y)) return false;
      const d = distFromStart.get(`${c.x},${c.y}`) ?? 0;
      if (d < maxDist * 0.4) return false;
      return beacons.every((b) => Math.abs(b.x - c.x) + Math.abs(b.y - c.y) >= 2);
    });
    for (const c of shuffle(lairs, rng)) {
      if (wraithSpawns.length >= cfg.wraiths) break;
      if (wraithSpawns.some((s) => Math.abs(s.x - c.x) + Math.abs(s.y - c.y) < 4)) continue;
      wraithSpawns.push(c);
    }
    if (wraithSpawns.length < cfg.wraiths) return null;
  }

  const rows = grid.map((row) => row.join(''));
  return {
    id: LEVEL_CONFIGS.indexOf(cfg),
    name: cfg.name,
    en: cfg.en,
    hint: cfg.hint,
    w,
    h,
    rows,
    start,
    exit,
    tower,
    beacons,
    oils,
    gates,
    bridge,
    wraithSpawns,
    mirrors: cfg.mirrors,
    dualBeam: Boolean(cfg.dualBeam),
    par: cfg.par,
    seed: cfg.seed,
    timeLimit: cfg.par * 2.5,
  };
}

/** Build (and prove solvable) one level. Deterministic: the same config always yields the
 *  same maze, because failed attempts advance the seed by a fixed stride. */
export function buildLevel(index) {
  const cfg = LEVEL_CONFIGS[index];
  for (let attempt = 0; attempt < 90; attempt++) {
    const rng = mulberry32(cfg.seed * 1000 + attempt * 7919);
    const level = buildOnce(cfg, rng);
    if (!level) continue;
    if (solveLevel(level).solvable) return level;
  }
  throw new Error(`level ${index} (${cfg.name}) could not be built solvable`);
}

const cache = new Map();
export function getLevel(index) {
  if (!cache.has(index)) cache.set(index, buildLevel(index));
  return cache.get(index);
}

/** Validate every shipped level once (used by the local test script). */
export function validateAllLevels() {
  return LEVEL_CONFIGS.map((cfg, index) => {
    const level = getLevel(index);
    const result = solveLevel(level, true);
    return {
      index,
      name: cfg.name,
      w: level.w,
      h: level.h,
      beacons: level.beacons.length,
      gates: level.gates.length,
      bridge: Boolean(level.bridge),
      wraiths: level.wraithSpawns.length,
      solvable: result.solvable,
      solutionSteps: result.path ? result.path.length : 0,
    };
  });
}
