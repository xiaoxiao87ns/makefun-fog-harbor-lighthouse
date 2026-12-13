// Timing rules shared by the world and the solvability checker, plus a BFS solver that proves
// every level can be finished: from the start cell, visiting every beacon (the exit only opens
// then) and reaching the exit, waiting out tide gates, riding the moving bridge, fetching the
// brass key before its chain gate, and sailing currents / whirlpools (which push but never
// block) if needed.
// Time is stepped at 1 s in the solver (an approximation of the continuous game clock), so the
// phase count is the lcm of the gate period and the bridge cycle, both whole seconds here.

export const GATE_OPEN_FRACTION = 0.55;
export const SOLVER_DT = 1;

export function gateOpenAt(gate, t) {
  const period = gate.period;
  const phase = (((t + gate.offset) % period) + period) % period;
  return phase < period * (gate.openFraction ?? GATE_OPEN_FRACTION);
}

export function bridgeCycleSteps(bridge) {
  return Math.max(1, 2 * (bridge.cells.length - 1));
}

export function bridgeIndexAt(bridge, t) {
  const n = bridge.cells.length;
  if (n <= 1) return 0;
  const cycle = bridgeCycleSteps(bridge);
  const k = Math.floor(t / bridge.stepDur) % cycle;
  return k < n ? k : cycle - k;
}

export function bridgeCellAt(bridge, t) {
  return bridge.cells[bridgeIndexAt(bridge, t)];
}

function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}
function lcm(a, b) {
  return (a / gcd(a, b)) * b;
}

export function cellChar(level, x, y) {
  if (x < 0 || y < 0 || x >= level.w || y >= level.h) return '#';
  return level.rows[y][x];
}

export function gateAt(level, x, y) {
  return level.gates.find((g) => g.x === x && g.y === y) ?? null;
}

/** Can the boat occupy (x,y) at time t? Walls, the tower and open water block; a tide gate
 *  blocks only while closed; the bridge deck cell is solid ground under the player's feet. */
export function passableAt(level, x, y, t, hasKey = false) {
  const ch = cellChar(level, x, y);
  if (ch === '#' || ch === 'T') return false;
  if (ch === 'K') return hasKey; // chain gate: locked until the brass key is carried in
  if (ch === 'W') {
    if (!level.bridge) return false;
    const c = bridgeCellAt(level.bridge, t);
    return c.x === x && c.y === y;
  }
  if (ch === 'G') {
    const g = gateAt(level, x, y);
    return g ? gateOpenAt(g, t) : true;
  }
  return true;
}

function phaseCountFor(level) {
  let phases = 1;
  for (const g of level.gates) phases = lcm(phases, Math.round(g.period / SOLVER_DT));
  if (level.bridge) {
    phases = lcm(phases, bridgeCycleSteps(level.bridge) * Math.round(level.bridge.stepDur / SOLVER_DT));
  }
  return Math.min(phases, 720);
}

/**
 * Breadth-first search over (cell, time phase, beacon mask). Fog wraiths are treated as
 * passable (they can always be lit to stone or walked around), mirrors are not needed for
 * reachability. Returns { solvable, path } where path is a list of {x, y, t} when asked.
 */
export function solveLevel(level, wantPath = false, opts = {}) {
  const from = opts.from ?? level.start;
  const { w, h } = level;
  const phases = phaseCountFor(level);
  const beaconIndex = new Map(level.beacons.map((b, i) => [`${b.x},${b.y}`, i]));
  const fullMask = (1 << level.beacons.length) - 1;
  let startMask = opts.mask ?? 0;
  if (beaconIndex.has(`${from.x},${from.y}`)) startMask |= 1 << beaconIndex.get(`${from.x},${from.y}`);
  const keyCells = new Set((level.keys ?? []).map((c) => `${c.x},${c.y}`));
  const keyOf = (x, y, phase, mask, hasKey) => ((((mask * 2 + hasKey) * phases) + phase) * h + y) * w + x;
  const seen = new Set();
  const parent = wantPath ? new Map() : null;
  const queue = [];
  const startHasKey = opts.hasKey || keyCells.has(`${from.x},${from.y}`) ? 1 : 0;
  const phase0 = ((opts.phase0 ?? 0) % phases + phases) % phases;
  const startKey = keyOf(from.x, from.y, phase0, startMask, startHasKey);
  seen.add(startKey);
  queue.push({ x: from.x, y: from.y, phase: phase0, mask: startMask, hasKey: startHasKey, key: startKey });
  let head = 0;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]];
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.x === level.exit.x && cur.y === level.exit.y && cur.mask === fullMask) {
      if (!wantPath) return { solvable: true, path: null };
      const path = [];
      let k = cur.key;
      while (k !== undefined) {
        const rec = parent.get(k);
        path.push(rec ? { x: rec.x, y: rec.y, t: rec.t } : { x: from.x, y: from.y, t: phase0 });
        k = rec ? rec.prev : undefined;
      }
      path.reverse();
      return { solvable: true, path };
    }
    const tNext = (cur.phase + 1) * SOLVER_DT;
    const phaseNext = (cur.phase + 1) % phases;
    // Standing on the moving bridge carries the boat with the deck.
    let baseX = cur.x;
    let baseY = cur.y;
    if (level.bridge) {
      const now = bridgeCellAt(level.bridge, cur.phase * SOLVER_DT);
      if (now.x === cur.x && now.y === cur.y) {
        const next = bridgeCellAt(level.bridge, tNext);
        baseX = next.x;
        baseY = next.y;
      }
    }
    for (const [dx, dy] of dirs) {
      const nx = baseX + dx;
      const ny = baseY + dy;
      const isWaitHere = dx === 0 && dy === 0 && (nx !== cur.x || ny !== cur.y);
      if (isWaitHere) continue;
      if (!passableAt(level, nx, ny, tNext, cur.hasKey === 1)) {
        // Waiting inside a gate cell that just closed is allowed; entering it is not.
        const staysPut = nx === cur.x && ny === cur.y;
        if (!staysPut) continue;
      }
      let mask = cur.mask;
      const bi = beaconIndex.get(`${nx},${ny}`);
      if (bi !== undefined) mask |= 1 << bi;
      const hasKey = cur.hasKey === 1 || keyCells.has(`${nx},${ny}`) ? 1 : 0;
      const key = keyOf(nx, ny, phaseNext, mask, hasKey);
      if (seen.has(key)) continue;
      seen.add(key);
      if (parent) parent.set(key, { x: nx, y: ny, t: tNext, prev: cur.key });
      queue.push({ x: nx, y: ny, phase: phaseNext, mask, hasKey, key });
    }
    if (queue.length > 2_000_000) break;
  }
  return { solvable: false, path: null };
}

/** Plain grid BFS (gates treated as open, bridge water treated by its cells) for staging and
 *  for placing features by distance. Returns a Map of "x,y" -> distance, or a path list. */
export function bfsDistances(level, from, passable) {
  const dist = new Map();
  const q = [{ x: from.x, y: from.y }];
  dist.set(`${from.x},${from.y}`, 0);
  let head = 0;
  while (head < q.length) {
    const c = q[head++];
    const d = dist.get(`${c.x},${c.y}`);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      const k = `${nx},${ny}`;
      if (dist.has(k) || !passable(nx, ny)) continue;
      dist.set(k, d + 1);
      q.push({ x: nx, y: ny });
    }
  }
  return dist;
}

export function bfsPath(level, from, to, passable) {
  const prev = new Map();
  const q = [{ x: from.x, y: from.y }];
  prev.set(`${from.x},${from.y}`, null);
  let head = 0;
  while (head < q.length) {
    const c = q[head++];
    if (c.x === to.x && c.y === to.y) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      const k = `${nx},${ny}`;
      if (prev.has(k) || !passable(nx, ny)) continue;
      prev.set(k, c);
      q.push({ x: nx, y: ny });
    }
  }
  if (!prev.has(`${to.x},${to.y}`)) return null;
  const path = [];
  let cur = to;
  while (cur) {
    path.push({ x: cur.x, y: cur.y });
    cur = prev.get(`${cur.x},${cur.y}`);
  }
  return path.reverse();
}
