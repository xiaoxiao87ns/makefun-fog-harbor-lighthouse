// Keyboard, mouse and touch for the keeper's boat. Movement is a continuous vector from
// WASD/arrows or the touch joystick; freeze/place/rotate/pause/mute are edge-triggered
// flags the main loop drains each frame. Clicks are reported as canvas coordinates so the
// renderer (which owns the button rectangles) can hit-test them.

export const ACTION_FREEZE = 'freeze';
export const ACTION_PLACE = 'place';
export const ACTION_ROTATE = 'rotate';
export const ACTION_PAUSE = 'pause';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_MUTE = 'mute';
export const ACTION_RESTART = 'restart';
export const ACTION_FLARE = 'flare';
export const ACTION_ANCHOR = 'anchor';

const MOVE_KEYS = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
};

export function createInput(canvas) {
  const held = new Set();
  const edges = new Set();
  const clicks = [];
  const joy = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
  // Touch controls appear only after a real touch, not on every touchscreen laptop.
  let touchMode = false;

  function canvasPos(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  window.addEventListener('keydown', (e) => {
    if (MOVE_KEYS[e.code] || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    if (e.code === 'Space') edges.add(ACTION_FREEZE);
    else if (e.code === 'KeyQ') edges.add(ACTION_PLACE);
    else if (e.code === 'KeyE') edges.add(ACTION_ROTATE);
    else if (e.code === 'Escape' || e.code === 'KeyP') edges.add(ACTION_PAUSE);
    else if (e.code === 'KeyM') edges.add(ACTION_MUTE);
    else if (e.code === 'KeyR') edges.add(ACTION_RESTART);
    else if (e.code === 'KeyF') edges.add(ACTION_FLARE);
    else if (e.code === 'KeyG') edges.add(ACTION_ANCHOR);
    else if (e.code === 'Enter') edges.add(ACTION_CONFIRM);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (e) => {
    const pos = canvasPos(e.clientX, e.clientY);
    touchMode = touchMode || e.pointerType === 'touch';
    clicks.push({ x: pos.x, y: pos.y, type: e.pointerType });
    if (e.pointerType === 'touch' && pos.x < canvas.clientWidth * 0.45 && !joy.active) {
      joy.active = true;
      joy.id = e.pointerId;
      joy.ox = pos.x;
      joy.oy = pos.y;
      joy.x = pos.x;
      joy.y = pos.y;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (joy.active && e.pointerId === joy.id) {
      const pos = canvasPos(e.clientX, e.clientY);
      joy.x = pos.x;
      joy.y = pos.y;
    }
  });
  const endTouch = (e) => {
    if (e.pointerId === joy.id) {
      joy.active = false;
      joy.id = null;
    }
  };
  canvas.addEventListener('pointerup', endTouch);
  canvas.addEventListener('pointercancel', endTouch);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function moveVector() {
    let x = 0;
    let y = 0;
    for (const code of held) {
      const v = MOVE_KEYS[code];
      if (v) {
        x += v[0];
        y += v[1];
      }
    }
    if (joy.active) {
      const dx = joy.x - joy.ox;
      const dy = joy.y - joy.oy;
      const len = Math.hypot(dx, dy);
      if (len > 8) {
        const mag = Math.min(1, len / 55);
        x = (dx / len) * mag;
        y = (dy / len) * mag;
      }
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  return {
    moveVector,
    takeEdges() {
      const out = new Set(edges);
      edges.clear();
      return out;
    },
    takeClicks() {
      const out = clicks.slice();
      clicks.length = 0;
      return out;
    },
    queueEdge(action) {
      edges.add(action);
    },
    joystick: joy,
    get touchMode() {
      return touchMode;
    },
  };
}
