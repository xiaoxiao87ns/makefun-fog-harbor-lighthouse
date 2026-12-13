// Fog Harbor Lighthouse — light is your map: 124 nights across 8 floors, 4 modes, 15 mechanisms.
// The campaign is a harbor tower climbed floor by floor (plus Daily / Endless / Time Attack
// generators): seeded maze carving, feature placement (tower, beacons, tide gates, the moving
// bridge, wraith lairs, current channels, whirlpools, braziers, storm-crow perches, prism
// crystals, a brass key and its chain gate, oil), and a solve-and-repair loop so every shipped
// maze is proven finishable by solver.js before it is ever played. Each floor introduces or
// combines mechanisms; the top floor mixes them all under the storm.
import { bfsDistances, solveLevel } from './solver.js';

export const LEVEL_CONFIGS = [
  { name: 'Night 1: First Crossing', en: 'First Crossing', hint: 'Light every beacon buoy so the exit buoy wakes. Your bow lantern lights the fog.', w: 21, h: 13, seed: 1101, beacons: 2, oils: 4, mirrors: 0, gates: 0, wraiths: 0, par: 110 },
  { name: 'Night 2: Hold the Light', en: 'Hold the Light', hint: 'Press Space (or tap Hold) to freeze the rotating beam for a few seconds. It burns oil.', w: 21, h: 13, seed: 2202, beacons: 2, oils: 5, mirrors: 0, gates: 0, wraiths: 0, par: 125 },
  { name: 'Night 3: Mirrorworks', en: 'Mirrorworks', hint: 'Q places a bronze mirror, E turns it. The beam refracts 90 degrees off the mirror face.', w: 23, h: 15, seed: 3303, beacons: 3, oils: 5, mirrors: 2, gates: 0, wraiths: 0, par: 170 },
  { name: 'Night 4: Refracted Lanes', en: 'Refracted Lanes', hint: 'Hold the beam onto a mirror and the light runs the whole lane. Wraiths fear light; stone does not.', w: 23, h: 15, seed: 4404, beacons: 3, oils: 5, mirrors: 3, gates: 0, wraiths: 0, par: 195 },
  { name: 'Night 5: Tide Gates', en: 'Tide Gates', hint: 'Tide gates open and close on a beat. The ring on each gate counts down to the next swing.', w: 23, h: 15, seed: 5505, beacons: 3, oils: 5, mirrors: 2, gates: 2, wraiths: 0, gatePeriod: 8, par: 210 },
  { name: 'Night 6: Tide Channel', en: 'Tide Channel', hint: 'Three tide gates, three different beats. A lit gate shows its ring early, so count ahead.', w: 25, h: 15, seed: 6606, beacons: 3, oils: 6, mirrors: 2, gates: 3, wraiths: 0, gatePeriod: 7, par: 240 },
  { name: 'Night 7: Wraiths in the Fog', en: 'Wraiths in the Fog', hint: 'Wraiths move only in darkness. Beam-light turns them to stone. Never touch an active wraith!', w: 23, h: 15, seed: 7707, beacons: 3, oils: 6, mirrors: 2, gates: 1, wraiths: 2, gatePeriod: 8, par: 240 },
  { name: 'Night 8: The Stone Choir', en: 'The Stone Choir', hint: 'Three wraiths drift the lanes. Where your held beam sweeps, they stand in a stone row: that is the safe road.', w: 25, h: 17, seed: 8808, beacons: 4, oils: 6, mirrors: 3, gates: 2, wraiths: 3, gatePeriod: 8, par: 300 },
  { name: 'Night 9: Prism Lights', en: 'Prism Lights', hint: 'The prism tower casts two beams at right angles. Mirror refraction works on both: double the lit dead ends.', w: 25, h: 17, seed: 9909, beacons: 4, oils: 6, mirrors: 2, gates: 2, wraiths: 2, gatePeriod: 8, dualBeam: true, par: 300 },
  { name: 'Night 10: The Moving Bridge', en: 'The Moving Bridge', hint: 'The ferry bridge rides the water channel back and forth. Step aboard and it carries you; no deck, no crossing.', w: 25, h: 17, seed: 1010, beacons: 4, oils: 6, mirrors: 3, gates: 1, wraiths: 2, gatePeriod: 8, bridge: true, par: 330 },
  { name: 'Night 11: Storm\'s Edge', en: "Storm's Edge", hint: 'Storm closing in: twin beams, tide gates and wraiths share one night. Spend oil sparingly, cut corners.', w: 27, h: 17, seed: 1111, beacons: 4, oils: 7, mirrors: 3, gates: 2, wraiths: 2, gatePeriod: 7, dualBeam: true, par: 360 },
  { name: 'Night 12: The Storm Night', en: 'The Storm Night', hint: 'The last storm night of the first crossing. Light every beacon, ride the bridge home to the tower.', w: 27, h: 19, seed: 1212, beacons: 5, oils: 7, mirrors: 3, gates: 3, wraiths: 3, gatePeriod: 7, dualBeam: true, bridge: true, par: 450 },
  { name: 'Night 13: Refracted Tide', en: 'Refracted Tide', hint: 'Mirrors bend the beam into the tide channel. Light a gate before its ring runs out and slip through.', w: 25, h: 17, seed: 1313, beacons: 4, oils: 6, mirrors: 3, gates: 3, wraiths: 1, gatePeriod: 7, par: 340 },
  { name: 'Night 14: Twin Stone Choir', en: 'Twin Stone Choir', hint: 'Twin beams sweep the choir of wraiths. Hold one beam steady and both lanes turn to stone at once.', w: 25, h: 17, seed: 1414, beacons: 4, oils: 6, mirrors: 2, gates: 2, wraiths: 3, gatePeriod: 8, dualBeam: true, par: 340 },
  { name: 'Night 15: Ferry and Floodgate', en: 'Ferry and Floodgate', hint: 'Ride the ferry between floodgates. Time the deck, mind the rings, and keep one mirror for the dark lane.', w: 25, h: 17, seed: 1515, beacons: 4, oils: 6, mirrors: 3, gates: 3, wraiths: 2, gatePeriod: 7, bridge: true, par: 355 },
  { name: 'Night 16: Prism Storm', en: 'Prism Storm', hint: 'Prism storm: twin beams, three gates, a choir of wraiths. Every tool you own, one black night.', w: 27, h: 19, seed: 1616, beacons: 5, oils: 7, mirrors: 3, gates: 3, wraiths: 3, gatePeriod: 7, dualBeam: true, par: 425 },
  { name: 'Night 17: The Long Crossing', en: 'The Long Crossing', hint: 'The longest reach yet: ferry, prism and wraiths over open fog water. Chart wide, sail home narrow.', w: 27, h: 19, seed: 1717, beacons: 5, oils: 7, mirrors: 3, gates: 2, wraiths: 3, gatePeriod: 8, dualBeam: true, bridge: true, par: 470 },
  { name: 'Night 18: Home Through the Storm', en: 'Home Through the Storm', hint: 'Floor 1 finale. Everything so far at once, oil low and storm high. Light the beacons and come home.', w: 29, h: 19, seed: 1818, beacons: 5, oils: 8, mirrors: 4, gates: 3, wraiths: 4, gatePeriod: 7, dualBeam: true, bridge: true, par: 550 },
  { name: 'Night 19: Signal Flares', en: 'Signal Flares', hint: 'F fires a signal flare: it burns the fog back in a wide ring and stones every wraith it touches.', w: 25, h: 17, seed: 1919, beacons: 4, oils: 6, mirrors: 2, gates: 2, wraiths: 3, gatePeriod: 8, flares: 3, par: 380 },
  { name: 'Night 20: Anchor Ward', en: 'Anchor Ward', hint: 'G drops an anchor ward: inside its teal ring wraiths turn to stone and cannot wash you back.', w: 25, h: 17, seed: 2020, beacons: 4, oils: 6, mirrors: 2, gates: 2, wraiths: 4, gatePeriod: 8, anchors: 2, par: 400 },
  { name: 'Night 21: The Brass Compass', en: 'The Brass Compass', hint: 'Find the brass compass and the gold route to your next beacon draws itself across the whole harbor.', w: 27, h: 17, seed: 2121, beacons: 5, oils: 7, mirrors: 3, gates: 2, wraiths: 3, gatePeriod: 7, dualBeam: true, par: 450 },
  { name: 'Night 22: Flare and Ferry', en: 'Flare and Ferry', hint: 'Ride the ferry, then flare the far shore clear before the wraiths close in.', w: 27, h: 17, seed: 2222, beacons: 5, oils: 7, mirrors: 3, gates: 2, wraiths: 3, gatePeriod: 8, bridge: true, flares: 3, par: 470 },
  { name: 'Night 23: Wardens of the Gate', en: 'Wardens of the Gate', hint: 'Anchor wards hold the gate mouths. Drop one, count the ring, and slip through in safety.', w: 27, h: 19, seed: 2323, beacons: 5, oils: 7, mirrors: 3, gates: 3, wraiths: 4, gatePeriod: 7, anchors: 3, par: 510 },
  { name: 'Night 24: Compass Storm', en: 'Compass Storm', hint: 'Twin beams and a compass route through the storm lanes. Trust the gold dots, watch the red eyes.', w: 27, h: 19, seed: 2424, beacons: 5, oils: 7, mirrors: 3, gates: 3, wraiths: 4, gatePeriod: 7, dualBeam: true, par: 530 },
  { name: 'Night 25: The Red-Eyed Choir', en: 'The Red-Eyed Choir', hint: 'Five wraiths, red eyes in the fog. Flare them to stone or anchor a safe island and breathe.', w: 29, h: 19, seed: 2525, beacons: 5, oils: 8, mirrors: 3, gates: 2, wraiths: 5, gatePeriod: 8, flares: 3, anchors: 2, par: 560 },
  { name: 'Night 26: Mirror Meridian', en: 'Mirror Meridian', hint: 'Four mirrors, twin beams, one meridian of light. Bend both beams and chart the whole width.', w: 29, h: 19, seed: 2626, beacons: 6, oils: 8, mirrors: 4, gates: 3, wraiths: 3, gatePeriod: 8, dualBeam: true, par: 590 },
  { name: 'Night 27: Floodgate Run', en: 'Floodgate Run', hint: 'Four floodgates on two beats and a ferry between them. The compass route prices every lane.', w: 29, h: 19, seed: 2727, beacons: 6, oils: 8, mirrors: 3, gates: 4, wraiths: 4, gatePeriod: 7, bridge: true, par: 620 },
  { name: 'Night 28: The Long Dark', en: 'The Long Dark', hint: 'The widest harbor yet. Spend flares to buy sight, anchors to buy time, oil to buy light.', w: 31, h: 19, seed: 2828, beacons: 6, oils: 9, mirrors: 4, gates: 3, wraiths: 5, gatePeriod: 8, dualBeam: true, flares: 3, anchors: 2, par: 660 },
  { name: 'Night 29: Stone Garden', en: 'Stone Garden', hint: 'A garden of petrified wraiths marks the safe road — if your held beam keeps them stone.', w: 29, h: 19, seed: 2929, beacons: 6, oils: 8, mirrors: 4, gates: 3, wraiths: 5, gatePeriod: 7, dualBeam: true, anchors: 3, par: 650 },
  { name: 'Night 30: Ferry of Embers', en: 'Ferry of Embers', hint: 'Flare-light on the water, wraiths on both banks, and the ferry deck between. Time every crossing.', w: 31, h: 19, seed: 3030, beacons: 6, oils: 9, mirrors: 3, gates: 3, wraiths: 5, gatePeriod: 8, bridge: true, flares: 4, par: 690 },
  { name: 'Night 31: The Ninth Bell', en: 'The Ninth Bell', hint: 'Every tool so far, one bell. Mirrors, gates, ferry, flare, anchor and compass — use them all.', w: 31, h: 21, seed: 3131, beacons: 6, oils: 9, mirrors: 4, gates: 4, wraiths: 5, gatePeriod: 7, dualBeam: true, bridge: true, flares: 3, anchors: 2, par: 730 },
  { name: 'Night 32: Wraithfall', en: 'Wraithfall', hint: 'Six red-eyed wraiths hunt the dark lanes. No lane is safe until your light makes it stone.', w: 31, h: 19, seed: 3232, beacons: 6, oils: 9, mirrors: 4, gates: 3, wraiths: 6, gatePeriod: 8, dualBeam: true, flares: 4, anchors: 3, par: 720 },
  { name: 'Night 33: The Cartographer', en: 'The Cartographer', hint: 'Chart ninety percent of the harbor for the cartographer star. The compass draws, you sail.', w: 31, h: 21, seed: 3333, beacons: 6, oils: 10, mirrors: 4, gates: 4, wraiths: 4, gatePeriod: 8, bridge: true, par: 740 },
  { name: 'Night 34: Ember Meridian', en: 'Ember Meridian', hint: 'Twin beams over ember water. Hold one beam, flare the other shore, anchor the crossing.', w: 31, h: 21, seed: 3434, beacons: 6, oils: 9, mirrors: 4, gates: 4, wraiths: 5, gatePeriod: 7, dualBeam: true, flares: 4, anchors: 2, par: 760 },
  { name: 'Night 35: The Keeper\'s Trial', en: "The Keeper's Trial", hint: 'The keeper trial: every mechanism at full strength, oil counted to the last drop.', w: 31, h: 21, seed: 3535, beacons: 6, oils: 10, mirrors: 4, gates: 4, wraiths: 6, gatePeriod: 7, dualBeam: true, bridge: true, flares: 3, anchors: 3, par: 800 },
  { name: 'Night 36: Dawn Through the Storm', en: 'Dawn Through the Storm', hint: 'A rehearsal dawn at the top of Floor 2. Above you, the current channels begin.', w: 33, h: 21, seed: 3636, beacons: 6, oils: 10, mirrors: 4, gates: 4, wraiths: 6, gatePeriod: 8, dualBeam: true, bridge: true, flares: 4, anchors: 3, par: 840 },
];

// ---- Floors 3-8: generated campaign configs (deterministic, seeded, hand-tuned recipes) ----
// Floor 1 (nights 1-18) teaches beam/mirror/gate/wraith/prism/ferry; Floor 2 (19-36) adds
// flare/anchor/compass. Each higher floor introduces one new mechanism family, then combines
// it with everything below: currents, whirlpools, braziers, storm crows, prism crystals, and
// finally the brass key + chain gate. Parameters ramp and rotate by position in the floor so
// no two nights share a recipe, and every seed is unique so layouts never repeat.
export const FLOORS = [
  { name: 'Floor 1: First Crossing', theme: 'Beam, mirrors, tide gates, wraiths, prism, ferry', from: 0, to: 17 },
  { name: 'Floor 2: Keeper Tools', theme: 'Signal flares, anchor wards, brass compass', from: 18, to: 35 },
  { name: 'Floor 3: Current Channels', theme: 'Tidal currents push the hull', from: 36, to: 51 },
  { name: 'Floor 4: Whirlpool Reach', theme: 'Whirlpools swirl the lanes', from: 52, to: 67 },
  { name: 'Floor 5: Brazier Isles', theme: 'Braziers hold permanent safe water', from: 68, to: 83 },
  { name: 'Floor 6: Crow Storm', theme: 'Storm crows hunt in beam-light', from: 84, to: 99 },
  { name: 'Floor 7: Prism Deep', theme: 'Prism crystals split the beam', from: 100, to: 115 },
  { name: 'Floor 8: The Hundredfold Dawn', theme: 'Brass key, chain gates, everything at once', from: 116, to: 123 },
];

export function floorOf(index) {
  const i = FLOORS.findIndex((f) => index >= f.from && index <= f.to);
  return i === -1 ? 0 : i;
}

const FLOOR_NAMES = [
  null, null,
  ['First Current', 'Crosscurrent', 'The Millrace', 'Slack Water', 'Ebb and Flow', 'Current Choir', 'The Fast Lane', 'Against the Tide', 'Millpond Gates', 'Riptide Mirror', 'The Long Push', 'Ferry Current', 'Stone Current', 'Prism Current', 'The Maelstrom Door', 'Current Crown'],
  ['First Whirlpool', 'The Swirl', 'Eddy Garden', 'Vortex Lanes', 'The Spinning Dark', 'Whirlpool Ferry', 'Centrifuge', 'The Drain', 'Swirl and Stone', 'Twin Eddies', 'The Coriolis', 'Whirlpool Choir', 'Eye of the Eddy', 'Prism Vortex', 'The Last Swirl', 'Whirlpool Crown'],
  ['First Brazier', 'Ember Isles', 'The Lit Road', 'Brazier Garden', 'Safe Water', 'Ember Ferry', 'The Warm Dark', 'Brazier Choir', 'Stone and Ember', 'The Lantern Chain', 'Ember Gates', 'Prism Embers', 'The Hearth', 'Brazier Storm', 'Ember Meridian', 'Brazier Crown'],
  ['First Crow', 'Wings in the Beam', 'The Crow Perch', 'Dark Water, Safe Water', 'Crow Choir', 'The Swoop', 'Feather and Stone', 'Crow Ferry', 'The Lit Trap', 'Murder of Crows', 'Crow Gates', 'Prism Wings', 'The Rookery', 'Crow Storm Rising', 'Ember Crows', 'Crow Crown'],
  ['First Crystal', 'Split Light', 'The Prism Garden', 'Twin Rivers of Light', 'Crystal Choir', 'Refraction Deep', 'The Split Dark', 'Crystal Ferry', 'Stone in Two Lights', 'The Kaleidoscope', 'Crystal Gates', 'Crow Crystal', 'The Bright Maze', 'Prism Storm Deep', 'Ember Crystal', 'Crystal Crown'],
  ['The Brass Key', 'Chain Gate', 'Key and Current', 'The Locked Deep', 'Key of Embers', 'Crow and Key', 'Crystal Key', 'The Hundredfold Dawn'],
];

const FLOOR_INTRO_HINTS = [
  null, null,
  'Teal chevrons are current channels: they push your hull along the arrows. Ride them for speed, thrust across to fight them.',
  'Whirlpools swirl around their hearts. Thrust across the swirl; never drift in the eye while wraiths close in.',
  'Sail over a brazier to light it forever: its ring is permanent safe water where wraiths turn to stone.',
  'Storm crows hunt only a boat caught in beam-light. Go dark, flare them off, or outrun the swoop.',
  'Prism crystals split the beam into two right-angle rays. Crystal-light stones wraiths like tower-light.',
  'Find the brass key, then sail to the chain gate to unlock the way through. Everything you know, one locked deep.',
];

function generatedConfigs() {
  const out = [];
  const sizes = [[25, 17], [27, 17], [27, 19], [29, 19], [25, 15], [29, 17], [31, 19], [27, 17]];
  for (let floor = 2; floor < 8; floor++) {
    const names = FLOOR_NAMES[floor];
    for (let i = 0; i < names.length; i++) {
      const night = FLOORS[floor].from + i + 1;
      const last = i === names.length - 1;
      const [w, h] = last ? [33, 21] : sizes[(i + floor) % sizes.length];
      const ramp = i / Math.max(1, names.length - 1);
      const cfg = {
        name: `Night ${night}: ${names[i]}`,
        en: names[i],
        hint: i === 0 ? FLOOR_INTRO_HINTS[floor] : '',
        w, h,
        seed: 10000 + floor * 1000 + i * 137 + 41,
        beacons: Math.min(6, 4 + Math.floor(ramp * 2) + (i % 3 === 2 ? 1 : 0)),
        oils: 7 + (i % 3),
        mirrors: 2 + (i % 3),
        gates: 1 + ((i + floor) % 4),
        wraiths: Math.min(6, 2 + Math.floor(ramp * 3) + (i % 2)),
        gatePeriod: i % 2 ? 7 : 8,
        dualBeam: i % 3 !== 0,
        bridge: i % 4 === 1 || last,
        flares: 3,
        anchors: 2 + (i % 2),
        currents: 0, whirlpools: 0, braziers: 0, crows: 0, crystals: 0, keys: 0,
        par: 420 + floor * 40 + i * 18,
      };
      // The floor's own mechanism, growing; earlier floors' mechanisms return as combos.
      if (floor >= 2) cfg.currents = 6 + Math.min(i, 9) + (last ? 4 : 0);
      if (floor >= 3) cfg.whirlpools = floor === 3 ? 1 + Math.floor(i / 4) : 2 + (i % 3);
      if (floor >= 4) cfg.braziers = floor === 4 ? 2 + Math.floor(i / 5) : 2 + (i % 3);
      if (floor >= 5) cfg.crows = floor === 5 ? 1 + Math.floor(i / 4) : 2 + (i % 3);
      if (floor >= 6) cfg.crystals = floor === 6 ? 1 + Math.floor(i / 5) : 2 + (i % 2);
      if (floor >= 7) cfg.keys = 1;
      if (!cfg.hint) {
        const bits = [];
        if (cfg.currents) bits.push('ride the currents');
        if (cfg.whirlpools) bits.push('thrust across the whirlpools');
        if (cfg.braziers) bits.push('light braziers for safe water');
        if (cfg.crows) bits.push('stay dark when crows circle');
        if (cfg.crystals) bits.push('let crystals split the beam');
        if (cfg.keys) bits.push('fetch the brass key for the chain gate');
        cfg.hint = `${FLOORS[floor].theme}. Light every beacon: ${bits.slice(0, 3).join(', ')}.`;
      }
      out.push(cfg);
    }
  }
  return out;
}

LEVEL_CONFIGS.push(...generatedConfigs());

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

function buildOnce(cfg, rng, idOverride = null) {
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

  // Current channels: runs of chevron cells along straight lanes. They push the hull but
  // never block it, so the solver route stands; the keeper prices the push into every lane.
  const currents = [];
  if ((cfg.currents ?? 0) > 0) {
    const dirs = [[1, 0, '>'], [-1, 0, '<'], [0, 1, 'v'], [0, -1, '^']];
    let guard = 0;
    while (currents.length < cfg.currents && guard++ < 220) {
      const starts = shuffle(floors().filter((c) => !isTaken(c.x, c.y)), rng);
      if (!starts.length) break;
      const startCell = starts[0];
      const [dx, dy, ch] = dirs[Math.floor(rng() * dirs.length)];
      const runLen = 3 + Math.floor(rng() * 4);
      let placedRun = 0;
      for (let k = 0; k < runLen; k++) {
        const x = startCell.x + dx * k;
        const y = startCell.y + dy * k;
        if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) break;
        if (grid[y][x] !== '.' || isTaken(x, y)) break;
        grid[y][x] = ch;
        currents.push({ x, y, dx, dy });
        claim({ x, y });
        placedRun++;
        if (currents.length >= cfg.currents) break;
      }
      if (placedRun === 0) break;
    }
    if (currents.length < Math.min(4, cfg.currents)) return null;
  }

  // Whirlpools, braziers, prism crystals: single-cell entities on free floor, spaced out.
  const placeSingles = (count, ch, minGap, minDistFrac = 0.15) => {
    const out = [];
    if (!count) return out;
    const spots = shuffle(floors().filter((c) => {
      if (isTaken(c.x, c.y)) return false;
      const d = distFromStart.get(`${c.x},${c.y}`) ?? 0;
      return d > maxDist * minDistFrac;
    }), rng);
    for (const c of spots) {
      if (out.length >= count) break;
      if (out.some((o) => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) < minGap)) continue;
      out.push(c);
      claim(c);
      grid[c.y][c.x] = ch;
    }
    return out;
  };
  const whirlpools = placeSingles(cfg.whirlpools ?? 0, 'O', 6);
  if (whirlpools.length < (cfg.whirlpools ?? 0)) return null;
  const braziers = placeSingles(cfg.braziers ?? 0, 'b', 5);
  if (braziers.length < (cfg.braziers ?? 0)) return null;
  // Prism crystals only earn their place where the beam can actually strike them: scan
  // every beam angle from the tower and place crystals on lit floor cells, spaced out.
  const crystals = [];
  if ((cfg.crystals ?? 0) > 0) {
    // Place one at a time and rescan: a placed crystal spends the incoming ray, so a
    // second crystal hiding directly behind it would never split anything.
    for (let n = 0; n < cfg.crystals; n++) {
      const beamCells = new Map();
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 720) {
        const seenThisAngle = new Set();
        let px = tower.x + 0.5;
        let py = tower.y + 0.5;
        const dx = Math.cos(a);
        const dy = Math.sin(a);
        for (let d = 0; d < 46; d += 0.07) {
          px += dx * 0.07;
          py += dy * 0.07;
          const cx = Math.floor(px);
          const cy = Math.floor(py);
          if (cx === tower.x && cy === tower.y) continue;
          const ch = grid[cy]?.[cx];
          if (ch === undefined || ch === '#' || ch === 'T' || ch === 'W' || ch === 'K' || ch === 'G' || ch === 'P') break;
          if (ch === '.' && !isTaken(cx, cy)
            && Math.hypot(px - (cx + 0.5), py - (cy + 0.5)) < 0.36
            && Math.hypot(cx - tower.x, cy - tower.y) >= 3) {
            if (!seenThisAngle.has(`${cx},${cy}`)) {
              seenThisAngle.add(`${cx},${cy}`);
              const prev = beamCells.get(`${cx},${cy}`);
              beamCells.set(`${cx},${cy}`, { x: cx, y: cy, hits: (prev?.hits ?? 0) + 1 });
            }
          }
        }
      }
      // Only cells the sweeping beam dwells on (wide angular window) count: a crystal in
      // a hairline slit between wall corners would never split the beam in real play.
      const candidates = shuffle([...beamCells.values()].filter((c) => c.hits >= 6), rng);
      // A candidate on the tower-to-crystal line would shadow the crystal behind it.
      const shadowsExisting = (c) => crystals.some((o) => {
        const ax = tower.x + 0.5;
        const ay = tower.y + 0.5;
        const bx = o.x + 0.5;
        const by = o.y + 0.5;
        const len2 = (bx - ax) ** 2 + (by - ay) ** 2;
        const t = ((c.x + 0.5 - ax) * (bx - ax) + (c.y + 0.5 - ay) * (by - ay)) / len2;
        if (t <= 0.05 || t >= 0.98) return false;
        const px = ax + t * (bx - ax);
        const py = ay + t * (by - ay);
        return Math.hypot(c.x + 0.5 - px, c.y + 0.5 - py) < 0.55;
      });
      let placed = null;
      for (const minGap of [6, 4, 3, 0]) {
        placed = candidates.find((c) => !shadowsExisting(c) && crystals.every(
          (o) => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) >= minGap,
        )) ?? null;
        if (placed) break;
      }
      if (!placed) return null;
      crystals.push({ x: placed.x, y: placed.y });
      claim(placed);
      grid[placed.y][placed.x] = 'P';
    }
  }

  // Brass key + chain gate: the gate sits on a corridor whose closure truly cuts the harbor
  // (a beacon or the exit becomes unreachable without it), and the key lies on the start side.
  const chainGates = [];
  const keys = [];
  if ((cfg.keys ?? 0) > 0) {
    const reachableAvoiding = (blocked) => {
      const dist = new Map();
      const q = [start];
      dist.set(`${start.x},${start.y}`, 0);
      let head = 0;
      while (head < q.length) {
        const c = q[head++];
        const d = dist.get(`${c.x},${c.y}`);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = c.x + dx;
          const ny = c.y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const ch = grid[ny][nx];
          if (ch === '#' || ch === 'T') continue;
          if (ch === 'W' && !bridge) continue;
          if (blocked && nx === blocked.x && ny === blocked.y) continue;
          const k = `${nx},${ny}`;
          if (dist.has(k)) continue;
          dist.set(k, d + 1);
          q.push({ x: nx, y: ny });
        }
      }
      return dist;
    };
    const corridor = floors().filter((c) => {
      if (isTaken(c.x, c.y)) return false;
      const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => {
        const ch = grid[c.y + dy]?.[c.x + dx];
        return ch !== '#' && ch !== 'T' && ch !== undefined;
      }).length;
      const d = distFromStart.get(`${c.x},${c.y}`) ?? 0;
      return open === 2 && d > maxDist * 0.3;
    });
    let chosen = null;
    for (const c of shuffle(corridor, rng)) {
      const dist = reachableAvoiding(c);
      const cutsExit = !dist.has(`${exit.x},${exit.y}`);
      const cutsBeacon = beacons.some((b) => !dist.has(`${b.x},${b.y}`));
      if (cutsExit || cutsBeacon) { chosen = { gate: c, dist }; break; }
    }
    if (!chosen) return null;
    grid[chosen.gate.y][chosen.gate.x] = 'K';
    chainGates.push(chosen.gate);
    claim(chosen.gate);
    const keySpots = shuffle(floors().filter((c) => !isTaken(c.x, c.y)
      && chosen.dist.has(`${c.x},${c.y}`)
      && (chosen.dist.get(`${c.x},${c.y}`) ?? 0) > 4), rng);
    if (!keySpots.length) return null;
    keys.push(keySpots[0]);
    claim(keySpots[0]);
    grid[keySpots[0].y][keySpots[0].x] = 'k';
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

  // Tool pickups: signal flares (red tubes), anchor wards (teal anchors) and one brass
  // compass. All sit on ordinary floor, so the solver route is unchanged; they are pure
  // player power — sight, safety and a drawn route — scattered off the direct line.
  const toolSpots = () => shuffle(floors().filter((c) => !isTaken(c.x, c.y)), rng);
  const placeTools = (count, ch) => {
    const out = [];
    for (const c of toolSpots()) {
      if (out.length >= count) break;
      if (out.some((o) => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) < 4)) continue;
      out.push(c);
      claim(c);
      grid[c.y][c.x] = ch;
    }
    return out;
  };
  const flarePickups = placeTools(cfg.flarePickups ?? 2, 'f');
  const anchorPickups = placeTools(cfg.anchorPickups ?? 1, 'a');
  const compassPickups = placeTools(cfg.compassPickups ?? 1, 'c');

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

  // Storm-crow perches: high cells far from the start. Crows fly over walls, so the perch
  // cell stays ordinary floor; only their hunting rule (beam-light only) shapes the route.
  const crowSpawns = [];
  if ((cfg.crows ?? 0) > 0) {
    const perches = floors().filter((c) => {
      if (isTaken(c.x, c.y)) return false;
      const d = distFromStart.get(`${c.x},${c.y}`) ?? 0;
      return d > maxDist * 0.35;
    });
    for (const c of shuffle(perches, rng)) {
      if (crowSpawns.length >= cfg.crows) break;
      if (crowSpawns.some((s2) => Math.abs(s2.x - c.x) + Math.abs(s2.y - c.y) < 6)) continue;
      crowSpawns.push(c);
    }
    if (crowSpawns.length < cfg.crows) return null;
  }

  const rows = grid.map((row) => row.join(''));
  return {
    id: idOverride ?? LEVEL_CONFIGS.indexOf(cfg),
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
    flares: cfg.flares ?? 2,
    anchors: cfg.anchors ?? 1,
    flarePickups,
    anchorPickups,
    compassPickups,
    currents,
    whirlpools,
    braziers,
    crystals,
    crowSpawns,
    keys,
    chainGates,
    dualBeam: Boolean(cfg.dualBeam),
    par: cfg.par,
    seed: cfg.seed,
    timeLimit: cfg.timeLimit ?? cfg.par * 2.5,
  };
}

/** Build (and prove solvable) one level from any config. Deterministic: the same config
 *  always yields the same maze, because failed attempts advance the seed by a fixed stride. */
export function buildLevelFromConfig(cfg, idOverride = null) {
  for (let attempt = 0; attempt < 90; attempt++) {
    const rng = mulberry32(cfg.seed * 1000 + attempt * 7919);
    const level = buildOnce(cfg, rng, idOverride);
    if (!level) continue;
    if (solveLevel(level).solvable) return level;
  }
  throw new Error(`level (${cfg.name}) could not be built solvable`);
}

export function buildLevel(index) {
  return buildLevelFromConfig(LEVEL_CONFIGS[index], index);
}

const cache = new Map();
export function getLevel(index) {
  if (!cache.has(index)) cache.set(index, buildLevel(index));
  return cache.get(index);
}

// ---- Mode generators: Daily (date seed), Endless (scaling depth), Time Attack (stages) ----

function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 900000 + 1000;
}

/** One shared harbor per calendar day: everyone who sails today gets the same maze,
 *  the same mechanisms and the same par. The date string is the seed. */
export function dailyConfig(dateStr) {
  const seed = hashSeed(`daily-${dateStr}`);
  const rng = mulberry32(seed);
  const dualBeam = rng() > 0.45;
  const bridge = rng() > 0.5;
  return {
    name: `Daily Night ${dateStr}`,
    en: `Daily ${dateStr}`,
    hint: 'Today\'s shared harbor: same maze for every keeper. F flare, G anchor ward, find the compass.',
    w: 27, h: 17, seed,
    beacons: 5, oils: 7, mirrors: 3,
    gates: 2 + Math.floor(rng() * 2), wraiths: 3 + Math.floor(rng() * 3),
    gatePeriod: rng() > 0.5 ? 7 : 8, dualBeam, bridge,
    currents: 8, whirlpools: rng() > 0.5 ? 2 : 1, braziers: 2,
    crows: rng() > 0.45 ? 2 : 1, crystals: rng() > 0.5 ? 2 : 1, keys: rng() > 0.6 ? 1 : 0,
    flares: 3, anchors: 2, par: 460,
  };
}

/** Endless nights: each depth is a fresh seeded harbor, wider and meaner than the last,
 *  with a tighter storm clock. Score carries across depths until the storm wins. */
export function endlessConfig(depth, runSeed) {
  const d = Math.max(1, depth);
  const seed = hashSeed(`endless-${runSeed}-${d}`);
  return {
    name: `Endless Depth ${d}`,
    en: `Endless Depth ${d}`,
    hint: `Depth ${d}: clear the night to descend. Beacons +250, clear bonus for oil and speed.`,
    w: Math.min(33, 23 + Math.floor(d / 2) * 2), h: Math.min(21, 15 + Math.floor(d / 3) * 2),
    seed,
    beacons: Math.min(6, 3 + Math.floor(d / 2)), oils: 6 + Math.min(4, Math.floor(d / 2)),
    mirrors: Math.min(4, 2 + Math.floor(d / 3)),
    gates: Math.min(4, 1 + Math.floor(d / 2)), wraiths: Math.min(6, 1 + Math.floor(d / 2)),
    gatePeriod: d % 2 ? 8 : 7, dualBeam: d >= 3, bridge: d >= 2 && d % 2 === 0,
    currents: d >= 2 ? Math.min(16, 4 + d) : 0,
    whirlpools: d >= 4 ? Math.min(4, 1 + Math.floor(d / 4)) : 0,
    braziers: d >= 3 ? Math.min(4, 1 + Math.floor(d / 3)) : 0,
    crows: d >= 5 ? Math.min(4, 1 + Math.floor(d / 5)) : 0,
    crystals: d >= 6 ? Math.min(3, 1 + Math.floor(d / 6)) : 0,
    keys: d >= 8 ? 1 : 0,
    flares: 3, anchors: 2,
    par: 300 + d * 45,
    timeLimit: (300 + d * 45) * Math.max(1.15, 2.1 - d * 0.09),
  };
}

/** Time Attack stages: a short storm clock, +12 s per beacon, clear bonus = time left.
 *  Stages cycle the campaign's hardest shapes at rising speed. */
export function timeAttackConfig(stage) {
  const base = LEVEL_CONFIGS[(stage * 5 + 10) % LEVEL_CONFIGS.length];
  const par = base.par;
  return {
    ...base,
    name: `Time Attack Stage ${stage + 1}`,
    en: `Stage ${stage + 1}: ${base.en}`,
    hint: 'Beat the storm clock: every beacon adds +12s. Clear bonus is 15 points per second left.',
    seed: base.seed + stage * 131,
    flares: 3, anchors: 2, // new-mechanism fields ride along from the campaign base
    timeLimit: Math.round(par * Math.max(0.62, 0.95 - stage * 0.05)),
  };
}

/** Validate every shipped campaign level once (used by the local test script). */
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
      tools: level.flarePickups.length + level.anchorPickups.length + level.compassPickups.length,
      currents: level.currents.length,
      whirlpools: level.whirlpools.length,
      braziers: level.braziers.length,
      crows: level.crowSpawns.length,
      crystals: level.crystals.length,
      keys: level.keys.length,
      solvable: result.solvable,
      solutionSteps: result.path ? result.path.length : 0,
    };
  });
}
