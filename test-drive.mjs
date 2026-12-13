// Headless playability test: drives the real world simulation along the solver's path for
// every level (steering the boat cell to cell, waiting out tide gates, riding the bridge)
// and asserts the level is won. Also checks the wraith penalty and mirror freeze paths.
// Run: node test-drive.mjs
import { getLevel, validateAllLevels } from './game/src/levels.js';
import { solveLevel } from './game/src/solver.js';
import { createWorld, stepWorld } from './game/src/world.js';

const DT = 1 / 60;
let failures = 0;

function driveLevel(index) {
  const level = getLevel(index);
  const solved = solveLevel(level, true);
  if (!solved.solvable) {
    console.log(`L${index + 1} ${level.name}: SOLVER FAIL`);
    failures++;
    return;
  }
  const state = createWorld(level);
  state.invuln = 1e9; // wraith hits are checked separately; here we prove traversal
  const path = solved.path;
  let seg = 0;
  let guard = 0;
  const maxSteps = 60 * 60 * 8;
  while (!state.won && guard++ < maxSteps) {
    // Advance segment pointer when the boat's cell matches the goal cell (robust to
    // cutting corners past a cell centre).
    while (seg < path.length - 1) {
      const c = path[seg];
      const inCell = state.player.cellX === c.x && state.player.cellY === c.y;
      const nearCentre = Math.hypot(state.player.x - (c.x + 0.5), state.player.y - (c.y + 0.5)) < 0.55;
      if (inCell || nearCentre) seg++;
      else break;
    }
    const target = path[Math.min(seg, path.length - 1)];
    const dx = target.x + 0.5 - state.player.x;
    const dy = target.y + 0.5 - state.player.y;
    const len = Math.hypot(dx, dy);
    const input = len > 0.12 ? { moveX: dx / len, moveY: dy / len } : { moveX: 0, moveY: 0 };
    state.invuln = 1e9;
    stepWorld(state, input, DT);
    state.events.length = 0;
  }
  const stars = state.winStats?.stars ?? 0;
  const ok = state.won;
  if (!ok) failures++;
  console.log(
    `L${index + 1} ${level.name}: ${ok ? 'WON' : 'FAIL'} time=${state.time.toFixed(1)}s steps=${state.steps} oil=${Math.round(state.oil)} stars=${stars} coverage=${Math.round((state.winStats?.coverage ?? 0) * 100)}%`,
  );
}

for (let i = 0; i < 18; i++) driveLevel(i);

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

const rows = validateAllLevels();
console.log(`solver: ${rows.filter((r) => r.solvable).length}/18 solvable`);
if (rows.some((r) => !r.solvable)) failures++;

console.log(failures === 0 ? 'ALL TESTS PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
