// Boot, screen state machine (title / select / play / pause / clear), the fixed-step loop,
// click + keyboard routing, progress persistence, and world-event → sound/message mapping.
// ?shot=cover|mirror|wraith|clear stages a scene for screenshots instead of running the loop.
import { LEVEL_CONFIGS, getLevel } from './levels.js';
import { createAudio } from './audio.js';
import {
  ACTION_CONFIRM,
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
  return { stars: {}, current: 0, muted: false, musicMuted: false, reduceFlicker: false };
}

const progress = loadProgress();
if (typeof progress.muted !== 'boolean') progress.muted = false;
if (typeof progress.musicMuted !== 'boolean') progress.musicMuted = false;
if (typeof progress.reduceFlicker !== 'boolean') progress.reduceFlicker = false;
if (!progress.stars) progress.stars = {};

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

function startLevel(index) {
  const clamped = Math.max(0, Math.min(LEVEL_CONFIGS.length - 1, index));
  state = createWorld(getLevel(clamped));
  progress.current = clamped;
  saveProgress();
  screen = 'play';
  showHelp = false;
  wasWon = false;
  message = null;
  foghornAt = state.time + 16 + Math.random() * 10;
  announce(`Night ${clamped + 1}: ${LEVEL_CONFIGS[clamped].en}. ${LEVEL_CONFIGS[clamped].hint}`);
  audio.unlock();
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
      audio.play('beacon');
      const lit = state.beacons.filter((b) => b.lit).length;
      setMessage(`Beacon lit! ${lit}/${state.beacons.length}`);
    } else if (ev === 'exitopen') {
      audio.play('exitopen');
      setMessage('All beacons lit — the exit buoy is awake!', 4);
    } else if (ev === 'exitlocked') {
      audio.play('exitlocked');
      setMessage('Not all beacons are lit yet; the exit buoy stays dark.');
    } else if (ev === 'hurt') {
      audio.play('hurt');
      setMessage('An active wraith washed you back to the dock. Oil -15. Beam-light turns it to stone.', 4);
    } else if (ev === 'win') {
      audio.play('win');
      const id = state.level.id;
      progress.stars[id] = Math.max(progress.stars[id] ?? 0, state.winStats.stars);
      saveProgress();
      clearAt = performance.now() / 1000;
      screen = 'clear';
      announce(`Night complete. ${state.winStats.stars} star(s). See the results panel.`);
    } else if (ev === 'lose') {
      audio.play('lose');
      screen = 'lost';
      announce(`The storm broke over Night ${state.level.id + 1}. The night is lost; restart to sail again.`);
    } else if (ev === 'oilEmpty') {
      audio.play('lose');
      setMessage('Oil is gone — the beam dims to a ember. Sail by lantern light!', 4);
    } else if (audio.play) {
      audio.play(ev);
    }
  }
  state.events.length = 0;
}

function handleButton(id) {
  audio.unlock();
  if (id === 'toggle-sound') {
    progress.muted = !progress.muted;
    saveProgress();
    audio.setSfxMuted(progress.muted);
audio.setMusicMuted(progress.musicMuted);
    return;
  }
  if (id === 'toggle-flicker') {
    progress.reduceFlicker = !progress.reduceFlicker;
    saveProgress();
    return;
  }
  if (screen === 'title') {
    if (id === 'start') startLevel(firstUnfinished());
    else if (id === 'select') { screen = 'select'; announce('Choose a night.'); }
    else if (id === 'help') showHelp = true;
    else if (id === 'help-close') showHelp = false;
  } else if (screen === 'select') {
    if (id === 'back-title') { screen = 'title'; announce('Back to title.'); }
    else if (id?.startsWith('level:')) startLevel(Number(id.split(':')[1]));
  } else if (screen === 'play') {
    if (id === 'pause-btn') {
      screen = 'pause';
      announce('Paused.');
    } else if (id === 'mute-btn') handleButton('toggle-sound');
    else if (id === 'touch-freeze') input.queueEdge(ACTION_FREEZE);
    else if (id === 'touch-place') input.queueEdge(ACTION_PLACE);
    else if (id === 'touch-rotate') input.queueEdge(ACTION_ROTATE);
  } else if (screen === 'pause') {
    if (id === 'resume') { screen = 'play'; announce('Sailing on.'); }
    else if (id === 'restart') startLevel(state.level.id);
    else if (id === 'quit-title') { screen = 'title'; showHelp = false; announce('Back to title.'); }
  } else if (screen === 'clear') {
    if (id === 'next') startLevel(state.level.id + 1);
    else if (id === 'replay') startLevel(state.level.id);
    else if (id === 'to-select') { screen = 'select'; announce('Choose a night.'); }
  } else if (screen === 'lost') {
    if (id === 'restart') startLevel(state.level.id);
    else if (id === 'to-select') { screen = 'select'; announce('Choose a night.'); }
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
audio.setMusicMuted(progress.musicMuted);
    return;
  }
  if (screen === 'play') {
    if (edges.has(ACTION_PAUSE)) {
      screen = 'pause';
      announce('Paused.');
    } else if (edges.has(ACTION_RESTART)) {
      startLevel(state.level.id);
      setMessage('Restarting this night.');
    }
  } else if (screen === 'pause') {
    if (edges.has(ACTION_PAUSE) || edges.has(ACTION_CONFIRM)) {
      screen = 'play';
      announce('Sailing on.');
    }
  } else if (screen === 'title') {
    if (edges.has(ACTION_CONFIRM)) startLevel(firstUnfinished());
  } else if (screen === 'clear') {
    if (edges.has(ACTION_CONFIRM) && state.level.id < LEVEL_CONFIGS.length - 1) startLevel(state.level.id + 1);
  } else if (screen === 'lost') {
    if (edges.has(ACTION_CONFIRM) || edges.has(ACTION_RESTART)) startLevel(state.level.id);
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
    levelNamesEn: LEVEL_CONFIGS.map((c) => c.en),
    now,
  };
}

function runShotMode() {
  const staged = applyShot(shot ?? 'cover');
  state = staged.state;
  screen = staged.screen;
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
  window.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
  window.addEventListener('keydown', () => audio.unlock());

  announce('Fog Harbor Lighthouse. Press Enter or tap Set Sail.');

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
