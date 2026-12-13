// Headless playability test: drives the real world simulation along the solver's path for
// all 124 campaign nights (8 floors) — steering the boat cell to cell along corridor
// centrelines, waiting out tide gates, riding the bridge, fighting currents and whirlpools,
// fetching the brass key before its chain gate — and asserts every night is won. The driver
// is invulnerable to wraith washback (contact rules are checked separately below) so the
// traversal proof is deterministic; it still fires flares/anchors en route like a keeper.
// Also drives Daily / Endless / Time Attack harbors and checks every mechanism, pickup,
// settlement and failure path. Run: node test-drive.mjs
import { FLOORS, LEVEL_CONFIGS, buildLevelFromConfig, dailyConfig, endlessConfig, floorOf, getLevel, timeAttackConfig, validateAllLevels } from './game/src/levels.js';
import { solveLevel } from './game/src/solver.js';
import { castBeam, createWorld, stepWorld } from './game/src/world.js';
import { FLOOR_AMBIENCE, beaconChordFor, createAudio } from './game/src/audio.js';
import { FLOOR_THEMES, floorIndexForLevel } from './game/src/theme.js';
import { readFileSync } from 'node:fs';
import { buildBundle } from './build-bundle.mjs';

const DT = 1 / 60;
let failures = 0;

function driveLevel(index, levelOverride = null, label = null) {
  const level = levelOverride ?? getLevel(index);
  const solved = solveLevel(level, true);
  if (!solved.solvable) {
    console.log(`${label ?? `L${index + 1}`} ${level.name}: SOLVER FAIL`);
    failures++;
    return;
  }
  const state = createWorld(level);
  let path = solved.path;
  let seg = 0;
  let guard = 0;
  let stuckT = 0;
  let recover = 0;
  let lastX = state.player.x;
  let lastY = state.player.y;
  const maxSteps = 60 * 60 * 6;
  const mask = () => state.beacons.reduce((m, b, i) => m | (b.lit ? 1 << i : 0), 0);
  while (!state.won && !state.lost && guard++ < maxSteps) {
    while (seg < path.length - 1) {
      const c = path[seg];
      const inCell = state.player.cellX === c.x && state.player.cellY === c.y;
      const nearCentre = Math.hypot(state.player.x - (c.x + 0.5), state.player.y - (c.y + 0.5)) < 0.45;
      if (inCell || nearCentre) seg++;
      else break;
    }
    const target = path[Math.min(seg, path.length - 1)];
    let tx = target.x + 0.5;
    let ty = target.y + 0.5;
    if (recover > 0) {
      tx = state.player.cellX + 0.5;
      ty = state.player.cellY + 0.5;
      recover--;
    }
    const dx = tx - state.player.x;
    const dy = ty - state.player.y;
    // Axis-dominant steering along corridor centrelines, like a keeper: diagonal corner
    // cutting wedges the hull against masonry when a current pushes sideways.
    let mx = 0;
    let my = 0;
    if (Math.abs(dx) > Math.abs(dy)) {
      mx = Math.sign(dx);
      my = Math.max(-0.45, Math.min(0.45, dy * 1.6));
    } else {
      my = Math.sign(dy);
      mx = Math.max(-0.45, Math.min(0.45, dx * 1.6));
    }
    if (Math.hypot(dx, dy) < 0.1) { mx = 0; my = 0; }
    const input = { moveX: mx, moveY: my };
    const nearWraith = state.wraiths.some((w) => !w.petrified
      && Math.hypot(w.x - state.player.x, w.y - state.player.y) < 3);
    if (nearWraith && state.flaresCarried > 0) input.flare = true;
    else if (nearWraith && state.anchorsCarried > 0 && !state.anchorWard) input.anchor = true;
    state.invuln = 1e9; // washback rules checked separately; here we prove traversal
    stepWorld(state, input, DT);
    if (state.events.includes('hurt')) {
      const r = solveLevel(level, true, {
        from: { x: state.player.cellX, y: state.player.cellY },
        mask: mask(),
        hasKey: state.hasKey || state.chainOpen,
        phase0: Math.floor(state.t),
      });
      if (r.solvable) { path = r.path; seg = 0; }
    }
    state.events.length = 0;
    if (guard % 60 === 0) {
      const moved = Math.hypot(state.player.x - lastX, state.player.y - lastY);
      lastX = state.player.x;
      lastY = state.player.y;
      if (moved < 0.08 && recover <= 0) {
        stuckT++;
        if (stuckT >= 2) { recover = 45; stuckT = 0; }
      } else stuckT = 0;
    }
  }
  const stars = state.winStats?.stars ?? 0;
  const ok = state.won && state.winStats && stars >= 1;
  if (!ok) failures++;
  console.log(
    `${label ?? `L${index + 1}`} ${level.name}: ${ok ? 'WON' : 'FAIL'} time=${state.time.toFixed(1)}s steps=${state.steps} oil=${Math.round(state.oil)} stars=${stars} coverage=${Math.round((state.winStats?.coverage ?? 0) * 100)}%`,
  );
}

for (let i = 0; i < 124; i++) driveLevel(i);

// Modes are real levels, driven the same way: Daily (two dates), Endless depths (including
// depth 8+, where key/chain joins), Time Attack stages (including crystal/key-floor bases).
driveLevel(0, buildLevelFromConfig(dailyConfig('2026-12-13'), 200), 'DAILY-1213');
driveLevel(0, buildLevelFromConfig(dailyConfig('2027-01-01'), 200), 'DAILY-0101');
for (const d of [1, 3, 7, 8, 12]) driveLevel(0, buildLevelFromConfig(endlessConfig(d, 424242), 100 + d), `ENDLESS-${d}`);
for (const st of [0, 2, 5, 18, 23]) driveLevel(0, buildLevelFromConfig(timeAttackConfig(st), 300 + st), `TIMEATK-${st + 1}`);

// Floor structure: 8 floors, 124 nights, unique seeds and names, mechanism ramp per floor.
{
  const total = FLOORS.reduce((n, f) => n + (f.to - f.from + 1), 0);
  const seeds = new Set(LEVEL_CONFIGS.map((c) => c.seed));
  const names = new Set(LEVEL_CONFIGS.map((c) => c.name));
  const ramp = LEVEL_CONFIGS[36].currents > 0 && LEVEL_CONFIGS[52].whirlpools > 0
    && LEVEL_CONFIGS[68].braziers > 0 && LEVEL_CONFIGS[84].crows > 0
    && LEVEL_CONFIGS[100].crystals > 0 && LEVEL_CONFIGS[116].keys === 1
    && floorOf(0) === 0 && floorOf(123) === 7;
  const ok = total === 124 && LEVEL_CONFIGS.length === 124 && seeds.size === 124 && names.size === 124 && ramp;
  console.log(`floors: 8 floors total=${total} uniqueSeeds=${seeds.size} uniqueNames=${names.size} ramp=${ramp}`);
  if (!ok) failures++;
}

// Wraith penalty: an active wraith touching the boat sends it back to start and costs oil.
// The beam is pinned pointing away from the wraith's cell so it stays unlit (active).
{
  const level = getLevel(6); // Night 7: Wraiths in the Fog
  const state = createWorld(level);
  const wr = state.wraiths[0];
  wr.x = state.player.x + 0.4;
  wr.y = state.player.y;
  wr.petrified = false;
  state.invuln = 0;
  const oilBefore = state.oil;
  let hurt = false;
  for (let i = 0; i < 240 && !hurt; i++) {
    const away = Math.atan2(wr.y - (level.tower.y + 0.5), wr.x - (level.tower.x + 0.5)) + Math.PI;
    state.beamAngle = away;
    state.beamFrozen = 5;
    state.invuln = 0;
    stepWorld(state, { moveX: 0, moveY: 0 }, DT);
    if (state.events.includes('hurt')) hurt = true;
    state.events.length = 0;
  }
  const reset = state.player.cellX === level.start.x && state.player.cellY === level.start.y;
  console.log(`wraith-hit: hurtEvent=${hurt} backAtStart=${reset} oilLost=${Math.round(oilBefore - state.oil)}`);
  if (!hurt || !reset) failures++;
}

// Freeze + mirror: frozen beam holds angle; placed mirror reflects into lit set.
{
  const level = getLevel(2); // Night 3: Mirrorworks
  const state = createWorld(level);
  stepWorld(state, { moveX: 0, moveY: 0, freeze: true }, DT);
  const froze = state.beamFrozen > 0;
  const a0 = state.beamAngle;
  stepWorld(state, { moveX: 0, moveY: 0 }, DT);
  const held = Math.abs(state.beamAngle - a0) < 1e-9;
  stepWorld(state, { moveX: 0, moveY: 0, place: true }, DT);
  const placed = state.mirrorsPlaced.size === 1 && state.mirrorsCarried === level.mirrors - 1;
  console.log(`freeze+mirror: froze=${froze} angleHeld=${held} mirrorPlaced=${placed}`);
  if (!froze || !held || !placed) failures++;
}

// Storm timeout: running the clock past the limit settles the night as lost.
{
  const level = getLevel(0);
  const state = createWorld(level);
  state.time = level.timeLimit - 0.01;
  let lost = false;
  for (let i = 0; i < 120 && !lost; i++) {
    stepWorld(state, { moveX: 0, moveY: 0 }, DT);
    if (state.events.includes('lose')) lost = true;
    state.events.length = 0;
  }
  console.log(`storm-timeout: lostEvent=${lost} lost=${state.lost}`);
  if (!lost || !state.lost) failures++;
}

// Tools: flare stones wraiths + charts fog, anchor ward protects, compass pickup flags.
{
  const level = getLevel(24); // Night 25: The Red-Eyed Choir
  const state = createWorld(level);
  const wr = state.wraiths[0];
  wr.x = state.player.x + 2;
  wr.y = state.player.y;
  const flaresBefore = state.flaresCarried;
  stepWorld(state, { moveX: 0, moveY: 0, flare: true }, DT);
  const flareOk = state.flaresCarried === flaresBefore - 1 && wr.stun > 0 && state.events.includes('flare') && state.banner?.title === 'FLARE AWAY!';
  state.events.length = 0;
  stepWorld(state, { moveX: 0, moveY: 0, anchor: true }, DT);
  const anchorOk = Boolean(state.anchorWard) && state.events.includes('anchor');
  // Compass pickup: teleport onto it and step.
  const cp = state.compassPickups[0];
  state.player.x = cp.x + 0.5;
  state.player.y = cp.y + 0.5;
  state.events.length = 0;
  stepWorld(state, { moveX: 0, moveY: 0 }, DT);
  const compassOk = state.compass && state.events.includes('compass');
  console.log(`tools: flare=${flareOk} anchorWard=${anchorOk} compass=${compassOk}`);
  if (!flareOk || !anchorOk || !compassOk) failures++;
}

// New mechanisms, each exercised in the real simulation.
{
  // Current channel pushes the hull along its chevrons with no input.
  const level = getLevel(36);
  const state = createWorld(level);
  const cur = level.currents[0];
  state.player.x = cur.x + 0.5;
  state.player.y = cur.y + 0.5;
  state.player.vx = 0;
  state.player.vy = 0;
  for (let i = 0; i < 30; i++) { stepWorld(state, { moveX: 0, moveY: 0 }, DT); state.events.length = 0; }
  const pushed = (state.player.vx * cur.dx + state.player.vy * cur.dy) > 0.3;
  console.log(`current: pushed=${pushed} v=(${state.player.vx.toFixed(2)},${state.player.vy.toFixed(2)}) dir=(${cur.dx},${cur.dy})`);
  if (!pushed) failures++;
}
{
  // Whirlpool swirls the hull tangentially.
  const level = getLevel(52);
  const state = createWorld(level);
  const wp = level.whirlpools[0];
  state.player.x = wp.x + 1.5;
  state.player.y = wp.y + 0.5;
  state.player.vx = 0;
  state.player.vy = 0;
  for (let i = 0; i < 20; i++) { stepWorld(state, { moveX: 0, moveY: 0 }, DT); state.events.length = 0; }
  const swirled = Math.abs(state.player.vy) > 0.25;
  console.log(`whirlpool: swirled=${swirled} v=(${state.player.vx.toFixed(2)},${state.player.vy.toFixed(2)})`);
  if (!swirled) failures++;
}
{
  // Brazier lights on touch and stones a wraith inside its ring.
  const level = getLevel(68);
  const state = createWorld(level);
  const b = state.braziers[0];
  state.player.x = b.x + 0.5;
  state.player.y = b.y + 0.5;
  stepWorld(state, { moveX: 0, moveY: 0 }, DT);
  const lit = b.lit && state.events.includes('brazier');
  state.events.length = 0;
  const wr = state.wraiths[0];
  wr.x = b.x + 1.5;
  wr.y = b.y + 0.5;
  state.beamAngle = Math.atan2(wr.y - (level.tower.y + 0.5), wr.x - (level.tower.x + 0.5)) + Math.PI;
  state.beamFrozen = 5;
  stepWorld(state, { moveX: 0, moveY: 0 }, DT);
  console.log(`brazier: lit=${lit} wraithStoneInRing=${wr.petrified}`);
  if (!lit || !wr.petrified) failures++;
}
{
  // Storm crow hunts beam-light, strikes for oil, and loses a dark boat.
  const level = getLevel(84);
  const state = createWorld(level);
  const crow = state.crows[0];
  // Park the boat in a lane the beam actually reaches, then pin the beam onto it.
  let aim = 0;
  outer: for (let a = 0; a < Math.PI * 2; a += 0.02) {
    const cast = castBeam(state, a);
    for (const ck of cast.lit) {
      const [cx, cy] = ck.split(',').map(Number);
      const ch = level.rows[cy][cx];
      if ((ch === '.' || ch === 'o') && Math.hypot(cx - level.tower.x, cy - level.tower.y) > 2.5) {
        state.player.x = cx + 0.5;
        state.player.y = cy + 0.5;
        state.player.cellX = cx;
        state.player.cellY = cy;
        aim = a;
        break outer;
      }
    }
  }
  crow.x = state.player.x + 3;
  crow.y = state.player.y;
  crow.ax = crow.x;
  crow.ay = crow.y;
  crow.mode = 'patrol';
  crow.cooldown = 0;
  let dove = false;
  let struck = false;
  const oilBefore = state.oil;
  for (let i = 0; i < 60 * 6 && !struck; i++) {
    state.beamAngle = aim;
    state.beamFrozen = 5;
    state.invuln = 0;
    stepWorld(state, { moveX: 0, moveY: 0 }, DT);
    if (crow.mode === 'dive') dove = true;
    if (state.events.includes('crow')) struck = true;
    state.events.length = 0;
  }
  console.log(`crow: doveAtLitBoat=${dove} struck=${struck} oilLost=${Math.round(oilBefore - state.oil)}`);
  if (!dove || !struck) failures++;
}
{
  // Prism crystal splits the beam into two right-angle rays.
  const level = getLevel(100);
  const state = createWorld(level);
  const cry = level.crystals[0];
  void cry;
  let split = false;
  for (let a = 0; a < Math.PI * 2 && !split; a += 0.001) {
    const cast = castBeam(state, a);
    if (cast.segments.length >= 3 && cast.lit.has(`${cry.x},${cry.y}`)) split = true;
  }
  console.log(`crystal: beamSplits=${split} crystals=${level.crystals.length}`);
  if (!split) failures++;
}
{
  // Brass key unlocks the chain gate; without it the gate stays shut and solid.
  const level = getLevel(116);
  const state = createWorld(level);
  const gate = level.chainGates[0];
  state.player.x = gate.x + 0.5;
  state.player.y = gate.y + 1.5;
  stepWorld(state, { moveX: 0, moveY: 0 }, DT);
  const lockedMsg = state.events.includes('chainlocked') && !state.chainOpen;
  state.events.length = 0;
  const k = state.keys[0];
  state.player.x = k.x + 0.5;
  state.player.y = k.y + 0.5;
  stepWorld(state, { moveX: 0, moveY: 0 }, DT);
  const gotKey = state.hasKey && state.events.includes('key');
  state.events.length = 0;
  state.player.x = gate.x + 0.5;
  state.player.y = gate.y + 1.5;
  stepWorld(state, { moveX: 0, moveY: 0 }, DT);
  const opened = state.chainOpen && state.events.includes('chain');
  console.log(`key+chain: lockedWithoutKey=${lockedMsg} gotKey=${gotKey} opened=${opened}`);
  if (!lockedMsg || !gotKey || !opened) failures++;
}
{
  // Pickups: oil, flare, anchor all collect by sailing over them.
  const level = getLevel(24);
  const state = createWorld(level);
  const take = (item) => {
    state.player.x = item.x + 0.5;
    state.player.y = item.y + 0.5;
    state.events.length = 0;
    stepWorld(state, { moveX: 0, moveY: 0 }, DT);
    return [...state.events];
  };
  state.oil = 40;
  const oilEv = take(state.oils[0]);
  const flareEv = take(state.flarePickups[0]);
  const anchorEv = take(state.anchorPickups[0]);
  const ok = oilEv.includes('pickup') && state.oil > 40
    && flareEv.includes('flarePickup') && anchorEv.includes('anchorPickup');
  console.log(`pickups: oil=${oilEv.includes('pickup')} flare=${flareEv.includes('flarePickup')} anchor=${anchorEv.includes('anchorPickup')}`);
  if (!ok) failures++;
}
{
  // Mirror rotate/retrieve cycle, empty-tool denies, exit locked, oil-empty bell.
  const level = getLevel(2);
  const state = createWorld(level);
  stepWorld(state, { moveX: 0, moveY: 0, place: true }, DT);
  const placed = state.mirrorsPlaced.size === 1;
  state.events.length = 0;
  stepWorld(state, { moveX: 0, moveY: 0, rotate: true }, DT);
  const rotated = state.events.includes('rotate');
  state.events.length = 0;
  stepWorld(state, { moveX: 0, moveY: 0, place: true }, DT);
  const retrieved = state.mirrorsPlaced.size === 0 && state.events.includes('retrieve');
  state.flaresCarried = 0;
  state.anchorsCarried = 0;
  state.events.length = 0;
  stepWorld(state, { moveX: 0, moveY: 0, flare: true }, DT);
  const flareDeny = state.events.includes('deny');
  state.events.length = 0;
  stepWorld(state, { moveX: 0, moveY: 0, anchor: true }, DT);
  const anchorDeny = state.events.includes('deny');
  state.player.x = level.exit.x + 0.5;
  state.player.y = level.exit.y + 0.5;
  state.player.cellX = level.exit.x;
  state.player.cellY = level.exit.y;
  state.events.length = 0;
  stepWorld(state, { moveX: 0, moveY: 0 }, DT);
  const exitLocked = state.events.includes('exitlocked') && !state.won;
  state.oil = 0.001;
  state.events.length = 0;
  let oilEmpty = false;
  for (let i = 0; i < 120 && !oilEmpty; i++) {
    stepWorld(state, { moveX: 0, moveY: 0 }, DT);
    if (state.events.includes('oilEmpty')) oilEmpty = true;
    state.events.length = 0;
  }
  const ok = placed && rotated && retrieved && flareDeny && anchorDeny && exitLocked && oilEmpty;
  console.log(`mirror-cycle: placed=${placed} rotated=${rotated} retrieved=${retrieved} flareDeny=${flareDeny} anchorDeny=${anchorDeny} exitLocked=${exitLocked} oilEmpty=${oilEmpty}`);
  if (!ok) failures++;
}

{
  // Floor ambience + beacon chord progression + floor theme mapping (pure data,
  // headless-safe): 8 distinct ambient tunings, chord grows one tone per beacon.
  const distinct = new Set(FLOOR_AMBIENCE.map((f) => `${f.waveHz}/${f.droneHz}/${f.bellHz}`)).size;
  const gainsOk = FLOOR_AMBIENCE.every((f) => f.waveGain <= 0.16 && f.droneGain <= 0.03);
  const chordLens = [1, 2, 3, 4, 5, 6].map((n) => beaconChordFor(n, 6).length);
  const chordGrows = chordLens.every((v, i) => i === 0 || v > chordLens[i - 1]);
  const audio = createAudio();
  audio.setFloor(7);
  audio.play('beacon', { lit: 4, total: 6 }); // no AudioContext headless: must not throw
  audio.unlock();
  const floorMap = [0, 18, 36, 52, 68, 84, 100, 116].map((i) => floorIndexForLevel(getLevel(i)));
  const mapOk = floorMap.every((v, i) => v === i) && FLOOR_THEMES.length === 8
    && new Set(FLOOR_THEMES.map((f) => f.landmark)).size === 8;
  const ok = FLOOR_AMBIENCE.length === 8 && distinct === 8 && gainsOk && chordGrows
    && audio.floor === 7 && mapOk;
  console.log(`audio-floors: ambience=${FLOOR_AMBIENCE.length} distinct=${distinct} gainsOk=${gainsOk} chord=${chordLens.join('>')} floorMap=${floorMap.join(',')}`);
  if (!ok) failures++;
}

// The shipped classic-script bundle (for file:// opens) must match the modules.
{
  const fresh = readFileSync(new URL('./game/bundle.js', import.meta.url), 'utf8') === buildBundle();
  console.log(`bundle: fresh=${fresh}`);
  if (!fresh) failures++;
}

const rows = validateAllLevels();
console.log(`solver: ${rows.filter((r) => r.solvable).length}/124 solvable`);
if (rows.some((r) => !r.solvable)) failures++;

console.log(failures === 0 ? 'ALL TESTS PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
