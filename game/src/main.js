// Boot, screen state machine (title / select / play / pause / clear / lost) and the four modes the fixed-step loop,
// click + keyboard routing, progress persistence, and world-event → sound/message mapping.
// ?shot=cover|atlas|reward|clear stages a scene for screenshots instead of running the loop.
import { FLOORS, LEVEL_CONFIGS, buildLevelFromConfig, dailyConfig, endlessConfig, floorOf, getLevel, timeAttackConfig } from './levels.js';
import { createAudio } from './audio.js';
import {
  ACTION_ANCHOR,
  ACTION_CONFIRM,
  ACTION_FLARE,
  ACTION_FREEZE,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_PLACE,
  ACTION_RESTART,
  ACTION_ROTATE,
  createInput,
} from './input.js';
import { createRenderer } from './render.js';
import { applyShot } from './shots.js';
import { floorIndexForLevel } from './theme.js';
import { createWorld, stepWorld } from './world.js';

const PROGRESS_KEY = 'fogharbor-progress-v1';
const MAX_FRAME = 0.05;
const STEP = 1 / 60;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

function loadProgress() {
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Storage off: progress lasts this visit only.
  }
  return null;
}

// A hand-edited or half-written save must never brick the title screen: anything
// that is not a plain object with sane field types falls back to a fresh harbor,
// star counts clamp to 0-3, and the resume night clamps into the campaign.
function sanitizeProgress(raw) {
  const fallback = {
    stars: {}, current: 0, muted: false, musicMuted: false, reduceFlicker: false,
    dailyBest: {}, endlessBest: 0, timeBest: 0,
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const plain = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const stars = {};
  for (const [key, value] of Object.entries(plain(raw.stars))) {
    const idx = Number(key);
    if (Number.isInteger(idx) && idx >= 0 && idx < LEVEL_CONFIGS.length && Number.isFinite(value)) {
      stars[idx] = Math.max(0, Math.min(3, Math.floor(value)));
    }
  }
  const dailyBest = {};
  for (const [key, value] of Object.entries(plain(raw.dailyBest))) {
    if (Number.isFinite(value) && value >= 0) dailyBest[key] = Math.floor(value);
  }
  const best = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return {
    stars,
    current: Number.isInteger(raw.current)
      ? Math.max(0, Math.min(LEVEL_CONFIGS.length - 1, raw.current))
      : 0,
    muted: raw.muted === true,
    musicMuted: raw.musicMuted === true,
    reduceFlicker: raw.reduceFlicker === true,
    dailyBest,
    endlessBest: best(raw.endlessBest),
    timeBest: best(raw.timeBest),
  };
}

const progress = sanitizeProgress(loadProgress());

function saveProgress() {
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Private window: ignore.
  }
}

const settings = {
  get muted() { return progress.muted; },
  get reduceFlicker() { return progress.reduceFlicker; },
};
audio.setSfxMuted(progress.muted);
audio.setMusicMuted(progress.musicMuted);

let screen = 'title';
let showHelp = false;
let selectFloor = 0;
let state = createWorld(getLevel(Number.isInteger(progress.current) ? progress.current : 0));
let message = null;
let messageUntil = 0;
let clearAt = 0;
let foghornAt = 18;
let wasWon = false;

function announce(text) {
  status.textContent = text;
}

function setMessage(text, seconds = 3) {
  message = text;
  messageUntil = performance.now() / 1000 + seconds;
}

// ---- Modes: Campaign (124 nights across 8 floors) / Daily (date seed) / Endless (scaling depths, score
// carries) / Time Attack (short clock, +12 s per beacon). One session object drives the
// HUD label, scoring and settlement panels for all four.
let session = { mode: 'campaign', label: 'CAMPAIGN', score: 0, scoreAtStart: 0, depth: 0, stage: 0, dateStr: '', runSeed: 0, lastBonus: 0, best: 0 };

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---- Floors: clear every night of a floor to unlock the next. A floor the keeper has
// already earned stars on (older saves) stays unlocked. Rating grades the floor's stars.
function floorStars(floorIdx) {
  const f = FLOORS[floorIdx];
  let stars = 0;
  let cleared = 0;
  for (let i = f.from; i <= f.to; i++) {
    const st = progress.stars[i] ?? 0;
    stars += st;
    if (st > 0) cleared++;
  }
  return { stars, maxStars: (f.to - f.from + 1) * 3, cleared, count: f.to - f.from + 1 };
}

function floorComplete(floorIdx) {
  const fs = floorStars(floorIdx);
  return fs.cleared >= fs.count;
}

function floorUnlocked(floorIdx) {
  if (floorIdx <= 0) return true;
  if (floorStars(floorIdx).cleared > 0) return true; // grandfathered progress
  return floorComplete(floorIdx - 1);
}

function floorRating(floorIdx) {
  const fs = floorStars(floorIdx);
  const frac = fs.stars / Math.max(1, fs.maxStars);
  return frac >= 0.92 ? 'S' : frac >= 0.75 ? 'A' : frac >= 0.55 ? 'B' : 'C';
}

function floorsView() {
  return FLOORS.map((f, i) => {
    const fs = floorStars(i);
    return {
      ...f,
      stars: fs.stars,
      maxStars: fs.maxStars,
      complete: fs.cleared >= fs.count,
      unlocked: floorUnlocked(i),
      rating: floorRating(i),
    };
  });
}

function beginSession(level, sess, announceText) {
  state = createWorld(level);
  session = { ...sess, scoreAtStart: sess.score ?? 0, lastBonus: 0 };
  screen = 'play';
  showHelp = false;
  wasWon = false;
  message = null;
  foghornAt = state.time + 16 + Math.random() * 10;
  announce(announceText);
  audio.setFloor(floorIndexForLevel(level)); // floor ambience retunes with the harbor
  audio.unlock();
}

function startLevel(index) {
  const clamped = Math.max(0, Math.min(LEVEL_CONFIGS.length - 1, index));
  progress.current = clamped;
  saveProgress();
  selectFloor = floorOf(clamped);
  beginSession(getLevel(clamped),
    { mode: 'campaign', label: `FLOOR ${floorOf(clamped) + 1}/8 - NIGHT ${clamped + 1}/124`, score: 0, depth: 0, stage: clamped, dateStr: '', runSeed: 0, best: 0 },
    `Floor ${floorOf(clamped) + 1}, night ${clamped + 1} of 124: ${LEVEL_CONFIGS[clamped].en}. ${LEVEL_CONFIGS[clamped].hint}`);
}

function startDaily() {
  const dateStr = todayStr();
  const cfg = dailyConfig(dateStr);
  beginSession(buildLevelFromConfig(cfg, 200),
    { mode: 'daily', label: `DAILY ${dateStr}`, score: 0, depth: 0, stage: 0, dateStr, runSeed: 0, best: progress.dailyBest[dateStr] ?? 0 },
    `Daily Night ${dateStr}. ${cfg.hint}`);
}

function startEndless(depth = 1, score = 0, runSeed = Math.floor(Math.random() * 1e9)) {
  const cfg = endlessConfig(depth, runSeed);
  beginSession(buildLevelFromConfig(cfg, 100 + depth),
    { mode: 'endless', label: `ENDLESS DEPTH ${depth}`, score, depth, stage: depth, dateStr: '', runSeed, best: progress.endlessBest },
    `Endless Depth ${depth}. ${cfg.hint}`);
}

function startTimeAttack(stage = 0, score = 0) {
  const cfg = timeAttackConfig(stage);
  beginSession(buildLevelFromConfig(cfg, 300 + stage),
    { mode: 'timeattack', label: `TIME ATTACK ${stage + 1}`, score, depth: 0, stage, dateStr: '', runSeed: 0, best: progress.timeBest },
    `Time Attack Stage ${stage + 1}. ${cfg.hint}`);
}

function restartSession() {
  if (session.mode === 'daily') startDaily();
  else if (session.mode === 'endless') startEndless(session.depth, session.scoreAtStart, session.runSeed);
  else if (session.mode === 'timeattack') startTimeAttack(session.stage, session.scoreAtStart);
  else startLevel(state.level.id);
}

function nextSession() {
  if (session.mode === 'endless') startEndless(session.depth + 1, session.score, session.runSeed);
  else if (session.mode === 'timeattack') startTimeAttack(session.stage + 1, session.score);
  else if (session.mode === 'daily') { screen = 'title'; announce('Daily complete. Back to title.'); }
  else if (state.level.id < LEVEL_CONFIGS.length - 1) {
    const next = state.level.id + 1;
    if (floorUnlocked(floorOf(next))) startLevel(next);
    else {
      selectFloor = floorOf(state.level.id);
      screen = 'select';
      announce(`Floor ${floorOf(next) + 1} is locked. Clear every night of Floor ${floorOf(state.level.id) + 1} to unlock it.`);
    }
  } else { screen = 'select'; announce('The Hundredfold Dawn is yours. Choose any night to sail again.'); }
}

function replaySession() {
  if (session.mode === 'endless') startEndless(1, 0);
  else if (session.mode === 'timeattack') startTimeAttack(0, 0);
  else restartSession();
}

function firstUnfinished() {
  for (let i = 0; i < LEVEL_CONFIGS.length; i++) {
    if (!progress.stars[i]) return i;
  }
  return 0;
}

function handleWorldEvents() {
  for (const fx of state.fx) renderer.spawnFx(fx, progress.reduceFlicker);
  state.fx.length = 0;
  for (const ev of state.events) {
    if (ev === 'beacon') {
      const lit = state.beacons.filter((b) => b.lit).length;
      audio.play('beacon', { lit, total: state.beacons.length }); // chord grows per beacon
      session.score += session.mode === 'timeattack' ? 300 : 250;
      if (session.mode === 'timeattack') {
        state.level.timeLimit += 12;
        setMessage(`Beacon lit! ${lit}/${state.beacons.length}  +300  +12s on the clock`);
      } else {
        setMessage(`Beacon lit! ${lit}/${state.beacons.length}  +250`);
      }
    } else if (ev === 'exitopen') {
      audio.play('exitopen');
      setMessage('All beacons lit — the exit buoy is awake!', 4);
    } else if (ev === 'exitlocked') {
      audio.play('exitlocked');
      setMessage('Not all beacons are lit yet; the exit buoy stays dark.');
    } else if (ev === 'hurt') {
      audio.play('hurt');
      setMessage('An active wraith washed you back to the dock. Oil -15. Beam-light turns it to stone.', 4);
    } else if (ev === 'flarePickup') {
      audio.play('flarePickup');
      setMessage(`Signal flare +1 (F to fire, ${state.flaresCarried} carried)`);
    } else if (ev === 'anchorPickup') {
      audio.play('anchorPickup');
      setMessage(`Anchor ward +1 (G to drop, ${state.anchorsCarried} carried)`);
    } else if (ev === 'compass') {
      audio.play('compass');
      session.score += 150;
      setMessage('Brass compass found! The gold route draws itself. +150', 4);
    } else if (ev === 'win') {
      audio.play('win');
      const remaining = Math.max(0, (state.level.timeLimit ?? 0) - state.time);
      session.lastBonus = session.mode === 'timeattack'
        ? Math.round(remaining * 15)
        : 1000 + Math.round(state.oil * 5) + Math.round(Math.max(0, state.level.par - state.time) * 2);
      session.score += session.lastBonus;
      if (session.mode === 'campaign') {
        const id = state.level.id;
        progress.stars[id] = Math.max(progress.stars[id] ?? 0, state.winStats.stars);
      } else if (session.mode === 'daily') {
        progress.dailyBest[session.dateStr] = Math.max(progress.dailyBest[session.dateStr] ?? 0, session.score);
        session.best = progress.dailyBest[session.dateStr];
      } else if (session.mode === 'endless') {
        progress.endlessBest = Math.max(progress.endlessBest, session.score);
        session.best = progress.endlessBest;
      } else if (session.mode === 'timeattack') {
        progress.timeBest = Math.max(progress.timeBest, session.score);
        session.best = progress.timeBest;
      }
      saveProgress();
      clearAt = performance.now() / 1000;
      screen = 'clear';
      announce(`Night complete. ${state.winStats.stars} star(s). See the results panel.`);
    } else if (ev === 'lose') {
      audio.play('lose');
      if (session.mode === 'endless') { progress.endlessBest = Math.max(progress.endlessBest, session.score); session.best = progress.endlessBest; }
      if (session.mode === 'timeattack') { progress.timeBest = Math.max(progress.timeBest, session.score); session.best = progress.timeBest; }
      saveProgress();
      screen = 'lost';
      announce(`The storm broke over ${session.label}. Final score ${session.score}.`);
    } else if (ev === 'brazier') {
      audio.play('brazier');
      setMessage('Brazier lit! Its ring is permanent safe water; wraiths stone inside.');
    } else if (ev === 'crow') {
      audio.play('crow');
      setMessage('A storm crow struck in the beam-light! Oil -10. Go dark to lose them.');
    } else if (ev === 'key') {
      audio.play('key');
      setMessage('Brass key found! Sail to the chain gate to unlock it.');
    } else if (ev === 'chain') {
      audio.play('chain');
      setMessage('Chain gate open! The way through is yours.', 4);
    } else if (ev === 'chainlocked') {
      audio.play('chainlocked');
      setMessage('The chain gate is locked. Find the brass key first.');
    } else if (ev === 'oilEmpty') {
      audio.play('lose');
      setMessage('Oil is gone — the beam dims to an ember. Sail by lantern light!', 4);
    } else if (audio.play) {
      audio.play(ev);
    }
  }
  state.events.length = 0;
}

function handleButton(id) {
  audio.unlock();
  if (id === 'toggle-sound' || id === 'mute-btn') {
    progress.muted = !progress.muted;
    saveProgress();
    audio.setSfxMuted(progress.muted);
    return;
  }
  if (id === 'toggle-music') {
    progress.musicMuted = !progress.musicMuted;
    saveProgress();
    audio.setMusicMuted(progress.musicMuted);
    return;
  }
  if (id === 'pause-btn' && (screen === 'play' || screen === 'pause')) {
    screen = screen === 'play' ? 'pause' : 'play';
    announce(screen === 'pause' ? 'Paused.' : 'Sailing on.');
    return;
  }
  if (id === 'toggle-flicker') {
    progress.reduceFlicker = !progress.reduceFlicker;
    saveProgress();
    return;
  }
  if (screen === 'title') {
    if (id === 'start') startLevel(firstUnfinished());
    else if (id === 'daily') startDaily();
    else if (id === 'endless') startEndless(1, 0);
    else if (id === 'timeattack') startTimeAttack(0, 0);
    else if (id === 'select') { screen = 'select'; announce('Choose a night.'); }
    else if (id === 'help') showHelp = true;
    else if (id === 'help-close') showHelp = false;
  } else if (screen === 'select') {
    if (id === 'back-title') { screen = 'title'; announce('Back to title.'); }
    else if (id?.startsWith('floor:')) {
      selectFloor = Number(id.split(':')[1]);
      announce(floorsView()[selectFloor].unlocked
        ? `${FLOORS[selectFloor].name}. ${FLOORS[selectFloor].theme}.`
        : `Floor ${selectFloor + 1} is locked. Clear every night of Floor ${selectFloor} first.`);
    } else if (id?.startsWith('level:')) {
      const idx = Number(id.split(':')[1]);
      if (floorUnlocked(floorOf(idx))) startLevel(idx);
      else announce(`That floor is locked. Clear every night of Floor ${floorOf(idx)} first.`);
    }
  } else if (screen === 'play') {
    if (id === 'pause-btn') {
      screen = 'pause';
      announce('Paused.');
    } else if (id === 'mute-btn') handleButton('toggle-sound');
    else if (id === 'touch-freeze') input.queueEdge(ACTION_FREEZE);
    else if (id === 'touch-place') input.queueEdge(ACTION_PLACE);
    else if (id === 'touch-rotate') input.queueEdge(ACTION_ROTATE);
    else if (id === 'touch-flare') input.queueEdge(ACTION_FLARE);
    else if (id === 'touch-anchor') input.queueEdge(ACTION_ANCHOR);
  } else if (screen === 'pause') {
    if (id === 'resume') { screen = 'play'; announce('Sailing on.'); }
    else if (id === 'restart') restartSession();
    else if (id === 'quit-title') { screen = 'title'; showHelp = false; announce('Back to title.'); }
  } else if (screen === 'clear') {
    if (id === 'next') nextSession();
    else if (id === 'replay') replaySession();
    else if (id === 'to-select') { screen = session.mode === 'campaign' ? 'select' : 'title'; announce(session.mode === 'campaign' ? 'Choose a night.' : 'Back to title.'); }
  } else if (screen === 'lost') {
    if (id === 'restart') replaySession();
    else if (id === 'retry') restartSession();
    else if (id === 'to-select') { screen = session.mode === 'campaign' ? 'select' : 'title'; announce(session.mode === 'campaign' ? 'Choose a night.' : 'Back to title.'); }
    else if (id === 'quit-title') { screen = 'title'; showHelp = false; announce('Back to title.'); }
  }
  if (id && !id.startsWith('toggle') && id !== 'mute-btn') audio.play('click');
}

function handleClicks() {
  for (const click of input.takeClicks()) {
    audio.unlock();
    const id = renderer.hitTest(click.x, click.y);
    if (id) {
      handleButton(id);
      continue;
    }
    if (screen === 'play') {
      const isJoystickTouch = click.type === 'touch' && click.x < canvas.clientWidth * 0.45;
      if (!isJoystickTouch) input.queueEdge(ACTION_FREEZE);
    } else if (screen === 'title' && showHelp) {
      showHelp = false;
    }
  }
}

function handleKeys(edges) {
  if (edges.has(ACTION_MUTE)) {
    progress.muted = !progress.muted;
    saveProgress();
    audio.setSfxMuted(progress.muted);
    // No early return: M pressed in the same frame as Esc/R must not swallow them.
  }
  if (screen === 'play') {
    if (edges.has(ACTION_PAUSE)) {
      screen = 'pause';
      announce('Paused.');
    } else if (edges.has(ACTION_RESTART)) {
      restartSession();
      setMessage('Restarting this night.');
    }
  } else if (screen === 'pause') {
    if (edges.has(ACTION_PAUSE) || edges.has(ACTION_CONFIRM)) {
      screen = 'play';
      announce('Sailing on.');
    } else if (edges.has(ACTION_RESTART)) {
      restartSession();
      setMessage('Restarting this night.');
    }
  } else if (screen === 'title') {
    if (edges.has(ACTION_CONFIRM)) startLevel(firstUnfinished());
  } else if (screen === 'clear') {
    if (edges.has(ACTION_CONFIRM)) nextSession();
    else if (edges.has(ACTION_RESTART)) replaySession();
  } else if (screen === 'lost') {
    if (edges.has(ACTION_CONFIRM) || edges.has(ACTION_RESTART)) replaySession();
  }
}

function currentView(now) {
  if (message && now > messageUntil) message = null;
  return {
    state,
    screen,
    progress: { stars: progress.stars },
    settings: { muted: progress.muted, musicMuted: progress.musicMuted, reduceFlicker: progress.reduceFlicker },
    touchMode: input.touchMode,
    joystick: input.joystick,
    message,
    showHelp,
    clearAt,
    levelNames: LEVEL_CONFIGS.map((c) => c.en),
    levelMeta: LEVEL_CONFIGS.map((c) => {
      const bits = [`${c.w}x${c.h}`, `${c.beacons} beacons`, `${c.wraiths} wraiths`];
      if (c.currents) bits.push('currents');
      if (c.whirlpools) bits.push('whirlpools');
      if (c.braziers) bits.push('braziers');
      if (c.crows) bits.push('crows');
      if (c.crystals) bits.push('crystals');
      if (c.keys) bits.push('key+chain');
      return bits.join(' - ');
    }),
    floors: floorsView(),
    selectFloor,
    // Real maze thumbnails for the selected floor's Atlas cards (levels are cached).
    levelThumbs: (() => {
      const f = FLOORS[Math.max(0, Math.min(FLOORS.length - 1, selectFloor))];
      const thumbs = {};
      for (let i = f.from; i <= f.to; i++) {
        const lv = getLevel(i);
        thumbs[i] = { rows: lv.rows, w: lv.w, h: lv.h, beacons: lv.beacons, exit: lv.exit, tower: lv.tower };
      }
      return thumbs;
    })(),
    floorSettlement: session.mode === 'campaign' ? (() => {
      const f = floorOf(state.level.id);
      const fs = floorStars(f);
      return {
        floor: f,
        stars: fs.stars,
        maxStars: fs.maxStars,
        complete: fs.cleared >= fs.count,
        remaining: fs.count - fs.cleared,
        rating: floorRating(f),
      };
    })() : null,
    session,
    todayStr: todayStr(),
    bests: { endless: progress.endlessBest, timeattack: progress.timeBest, daily: progress.dailyBest[todayStr()] ?? 0 },
    now,
  };
}

function runShotMode() {
  const staged = applyShot(shot ?? 'cover');
  state = staged.state;
  screen = staged.screen;
  if (staged.session) session = { ...session, ...staged.session };
  if (staged.progressStars) progress.stars = staged.progressStars;
  if (typeof staged.selectFloor === 'number') selectFloor = staged.selectFloor;
  if (screen === 'clear') clearAt = performance.now() / 1000 - 2.5;
  let painted = 0;
  function paint() {
    renderer.draw(currentView(performance.now() / 1000));
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let last = performance.now();
  let accumulator = 0;

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'pause';
      announce('Paused.');
    }
  });
  window.addEventListener('blur', () => {
    if (screen === 'play') {
      screen = 'pause';
      announce('Paused.');
    }
  });
  window.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
  window.addEventListener('keydown', () => audio.unlock());

  announce('Fog Harbor Lighthouse. Light is your map: 124 nights across 8 floors. Press Enter or tap Set Sail.');

  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000;
    const dt = Math.min((nowMs - last) / 1000, MAX_FRAME);
    last = nowMs;
    handleClicks();
    const edges = input.takeEdges();
    handleKeys(edges);

    if (screen === 'play') {
      const mv = input.moveVector();
      const stepInput = {
        moveX: mv.x,
        moveY: mv.y,
        freeze: edges.has(ACTION_FREEZE),
        place: edges.has(ACTION_PLACE),
        rotate: edges.has(ACTION_ROTATE),
        flare: edges.has(ACTION_FLARE),
        anchor: edges.has(ACTION_ANCHOR),
      };
      accumulator += dt;
      let first = true;
      while (accumulator >= STEP) {
        stepWorld(state, first ? stepInput : { moveX: mv.x, moveY: mv.y }, STEP);
        first = false;
        accumulator -= STEP;
        if (state.won) break;
      }
      if (accumulator > STEP * 4) accumulator = 0;
      handleWorldEvents();
      // Last-10% heartbeat ticks: faster as the limit (or oil) runs out.
      {
        const limit = state.level.timeLimit ?? state.level.par * 2.5;
        const urgentNow = state.oil <= 10 || state.time >= limit * 0.9;
        if (urgentNow) {
          const frac = Math.max(0, Math.min(1, (limit - state.time) / (limit * 0.1)));
          const interval = 0.9 - 0.55 * (1 - frac);
          if (!state._lastTick || now - state._lastTick >= interval) { audio.play('tick'); state._lastTick = now; }
        }
      }
      if (state.time >= foghornAt) {
        audio.play('foghorn');
        foghornAt = state.time + 20 + Math.random() * 14;
      }
      if (state.won && !wasWon) wasWon = true;
    } else {
      accumulator = 0;
    }
    renderer.draw(currentView(now));
  }
  requestAnimationFrame(frame);
}

if (shot) runShotMode();
else runGame();
