// Canvas renderer composition root. Painting lives in focused modules, each
// taking the shared render context R (ctx, viewport, buttons, FX caches):
//   render-shared  layout + text/button primitives    render-board  static masonry + route pricing
//   render-fx      particles/rings/floaters/shake     render-actors boat, wraiths, tower, beam, crows
//   render-props   beacons, EXIT/NEXT markers, gates, mirrors, pickups
//   render-terrain currents, whirlpools, braziers, crystals, key, chain gates
//   render-hud     stat bar, mechanism strip, bottom arithmetic + tool bar
//   render-rail    harbor chart, CHARTED, goal chips, tools
//   render-screens backdrop, title, help, Atlas       render-results pause / clear / lost panels
// This file owns only the canvas, resize, scene layering order and hit-testing.
// Buttons drawn by painters register rectangles in R.buttons for the main loop.
import { drawBeamCast, drawBoat, drawCrowShape, drawTower, drawWraith } from './render-actors.js';
import { buildStaticLayer, drawLandmarks, drawRouteDots } from './render-board.js';
import { drawFx, spawnFx, stepFx } from './render-fx.js';
import { drawBottomBanner, drawClimaxBanner, drawCountStrip, drawHUD, drawMechanismStrip, drawToast, drawTouchControls } from './render-hud.js';
import { drawAnchorPickup, drawAnchorWard, drawBeacon, drawBridge, drawCompassPickup, drawExit, drawExitMarker, drawFlareFx, drawFlarePickup, drawGate, drawMirror, drawNextMarker, drawOilCan } from './render-props.js';
import { drawRail } from './render-rail.js';
import { drawClear, drawLost, drawPause } from './render-results.js';
import { drawHarborBackdrop, drawSelect, drawTitle } from './render-screens.js';
import { BANNER_H, COUNT_H, button, formatTime, glowCircle, hash2, layout, mazeRect, text } from './render-shared.js';
import { drawBrazier, drawChainGate, drawCrystalShape, drawCurrents, drawKeyShape, drawWhirlpools } from './render-terrain.js';
import { drawPaperGrain } from './art.js';

export { formatTime } from './render-shared.js';

export function createRenderer(canvas) {
  const R = {
    ctx: canvas.getContext('2d'),
    viewW: 960,
    viewH: 600,
    dpr: 1,
    buttons: [],
    staticLayer: null,
    staticKey: '',
    fogCanvas: document.createElement('canvas'),
    fogCtx: null,
    // Juice state: particles, floating labels and trauma shake (suppressed under Reduce Flicker).
    particles: [],
    floaters: [],
    rings: [], // expanding shockwave rings, one per impact event
    trauma: 0,
    lastNow: 0,
    routeCache: { key: '', path: null, distExit: null, distBeacon: null, arrow: '', target: null },
  };
  R.fogCtx = R.fogCanvas.getContext('2d');

  function resize() {
    R.dpr = Math.min(2, window.devicePixelRatio || 1);
    R.viewW = canvas.clientWidth || window.innerWidth;
    R.viewH = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(R.viewW * R.dpr);
    canvas.height = Math.round(R.viewH * R.dpr);
    R.staticKey = '';
  }
  window.addEventListener('resize', resize);
  resize();

  function drawScene(view, now) {
    const state = view.state;
    const level = state.level;
    const rect = mazeRect(R, level);
    const c = rect.cell;
    const X = (cx) => rect.ox + cx * c;
    const Y = (cy) => rect.oy + cy * c;
    const reduceFlicker = view.settings.reduceFlicker;

    // Backdrop behind the maze board (kept dark so the board fills the frame).
    drawHarborBackdrop(R, now, 0.52, reduceFlicker);

    // Trauma shake: decays with stepFx; never under Reduce Flicker.
    const shakeAmt = reduceFlicker || view.screen !== 'play' ? 0 : R.trauma * R.trauma * 14;
    const shX = shakeAmt ? (Math.random() * 2 - 1) * shakeAmt : 0;
    const shY = shakeAmt ? (Math.random() * 2 - 1) * shakeAmt : 0;
    R.ctx.save();
    R.ctx.translate(shX, shY);

    const layer = buildStaticLayer(R, level, rect);
    R.ctx.imageSmoothingEnabled = true;
    R.ctx.drawImage(layer, rect.ox, rect.oy, rect.wpx, rect.hpx);
    // Board frame.
    R.ctx.strokeStyle = 'rgba(232,179,75,0.35)';
    R.ctx.lineWidth = 2;
    R.ctx.strokeRect(rect.ox - 1, rect.oy - 1, rect.wpx + 2, rect.hpx + 2);

    R.ctx.save();
    R.ctx.beginPath();
    R.ctx.rect(rect.ox, rect.oy, rect.wpx, rect.hpx);
    R.ctx.clip();

    // Glowing travelled trail.
    R.ctx.save();
    R.ctx.globalCompositeOperation = 'lighter';
    for (let y = 0; y < level.h; y++) {
      for (let x = 0; x < level.w; x++) {
        const i = y * level.w + x;
        const tr = state.trail[i];
        if (tr < 0.04) continue;
        R.ctx.fillStyle = `rgba(255, 190, 90, ${0.1 * tr})`;
        R.ctx.fillRect(X(x), Y(y), c, c);
      }
    }
    R.ctx.restore();

    drawCurrents(R, state, X, Y, c, now, reduceFlicker);
    drawWhirlpools(R, state, X, Y, c, now, reduceFlicker);
    // Gates under everything else.
    for (const g of level.gates) drawGate(R, state, g, X, Y, c, now, reduceFlicker);
    for (const gate of level.chainGates ?? []) drawChainGate(R, state, gate, X, Y, c, now);
    for (const b of state.braziers ?? []) drawBrazier(R, b, X, Y, c, now, reduceFlicker);
    for (const cry of level.crystals ?? []) {
      const hot = state.litCells?.has(`${cry.x},${cry.y}`);
      drawCrystalShape(R, X(cry.x + 0.5), Y(cry.y + 0.5), c, now, hot);
    }
    for (const kItem of state.keys ?? []) if (!kItem.taken) drawKeyShape(R, X(kItem.x + 0.5), Y(kItem.y + 0.5), c, now);
    drawBridge(R, state, X, Y, c, now);
    drawExit(R, state, X, Y, c, now, reduceFlicker);
    for (const b of state.beacons) drawBeacon(R, b.x, b.y, b.lit, X, Y, c, now, reduceFlicker);
    for (const o of state.oils) if (!o.taken) drawOilCan(R, o.x, o.y, X, Y, c, now);
    for (const f of state.flarePickups ?? []) if (!f.taken) drawFlarePickup(R, f.x, f.y, X, Y, c, now);
    for (const a of state.anchorPickups ?? []) if (!a.taken) drawAnchorPickup(R, a.x, a.y, X, Y, c, now);
    for (const cp of state.compassPickups ?? []) if (!cp.taken) drawCompassPickup(R, cp.x, cp.y, X, Y, c, now);
    drawAnchorWard(R, state, X, Y, c, now, reduceFlicker);
    for (const [k, orient] of state.mirrorsPlaced) {
      const [mx, my] = k.split(',').map(Number);
      drawMirror(R, mx, my, orient, state.litCells.has(k), X, Y, c);
    }
    for (const wr of state.wraiths) drawWraith(R, wr, X, Y, c, now, reduceFlicker);
    drawBoat(R, state, X, Y, c, now, reduceFlicker);

    // Fog layer at cell resolution, scaled soft.
    R.fogCanvas.width = level.w;
    R.fogCanvas.height = level.h;
    const img = R.fogCtx.createImageData(level.w, level.h);
    for (let i = 0; i < state.fog.length; i++) {
      const f = state.fog[i];
      const a = Math.round(Math.pow(f, 1.7) * 196);
      img.data[i * 4] = 7;
      img.data[i * 4 + 1] = 16;
      img.data[i * 4 + 2] = 27;
      img.data[i * 4 + 3] = a;
    }
    R.fogCtx.putImageData(img, 0, 0);
    R.ctx.imageSmoothingEnabled = true;
    R.ctx.drawImage(R.fogCanvas, rect.ox, rect.oy, rect.wpx, rect.hpx);

    // Floor landmarks stand above the fog like the tower: floor identity at a glance.
    drawLandmarks(R.ctx, level, X, Y, c);

    // The tower is the harbor's landmark: it stays visible above the fog, lamp first.
    const lamp = drawTower(R, state, X, Y, c, now, reduceFlicker);

    // Beam above the fog so the sweep always reads.
    const power = state.oil > 0 ? 1 : 0.45;
    drawBeamCast(R, state.beamCast, lamp, X, Y, c, now, reduceFlicker, power, state.beamFrozen > 0);
    if (state.secondCast) drawBeamCast(R, state.secondCast, lamp, X, Y, c, now, reduceFlicker, power * 0.85, state.beamFrozen > 0);

    // Drifting mist R.particles.
    R.ctx.save();
    for (let i = 0; i < 26; i++) {
      const drift = ((now * (0.012 + hash2(i, 71) * 0.02) + hash2(i, 73)) % 1.15) - 0.07;
      const px = rect.ox + drift * rect.wpx;
      const py = rect.oy + hash2(i, 79) * rect.hpx + Math.sin(now * 0.4 + i * 2.1) * 6;
      glowCircle(R, px, py, c * (1.2 + hash2(i, 83) * 1.6), 'rgba(190,215,235,0.8)', 0.045);
    }
    R.ctx.restore();

    // Bioluminescent plankton: sparse teal sparkles that breathe in the dark water,
    // plus dust motes drifting inside the beam so the light feels volumetric.
    if (!reduceFlicker) {
      R.ctx.save();
      R.ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 70; i++) {
        const px = rect.ox + hash2(i, 101) * rect.wpx;
        const py = rect.oy + hash2(i, 103) * rect.hpx;
        const tw = 0.5 + 0.5 * Math.sin(now * (1.1 + hash2(i, 107)) + i * 2.7);
        R.ctx.fillStyle = `rgba(94,234,212,${0.16 * tw})`;
        R.ctx.beginPath();
        R.ctx.arc(px, py, 1.4 + tw * 1.3, 0, Math.PI * 2);
        R.ctx.fill();
      }
      const casts = [state.beamCast, state.secondCast].filter(Boolean);
      for (const cast of casts) {
        for (const seg of cast.segments ?? [cast.points]) {
          if (!seg || seg.length < 2) continue;
          for (let i = 0; i < 14; i++) {
            const t = (hash2(i, 109) + now * 0.03) % 1;
            const total = seg.length - 1;
            const fi = t * total;
            const i0 = Math.floor(fi);
            const f = fi - i0;
            const a = seg[i0];
            const b = seg[Math.min(total, i0 + 1)];
            const mx = X(a.x + (b.x - a.x) * f) + Math.sin(now * 2 + i * 3.1) * c * 0.12;
            const my = Y(a.y + (b.y - a.y) * f) + Math.cos(now * 1.7 + i * 2.3) * c * 0.12;
            R.ctx.fillStyle = 'rgba(255,236,180,0.5)';
            R.ctx.beginPath();
            R.ctx.arc(mx, my, 1.6, 0, Math.PI * 2);
            R.ctx.fill();
          }
        }
      }
      R.ctx.restore();
    }

    // Vignette.
    const vg = R.ctx.createRadialGradient(
      rect.ox + rect.wpx / 2, rect.oy + rect.hpx / 2, Math.min(rect.wpx, rect.hpx) * 0.45,
      rect.ox + rect.wpx / 2, rect.oy + rect.hpx / 2, Math.max(rect.wpx, rect.hpx) * 0.75,
    );
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(2,6,10,0.30)');
    R.ctx.fillStyle = vg;
    R.ctx.fillRect(rect.ox, rect.oy, rect.wpx, rect.hpx);
    drawPaperGrain(R.ctx, rect.ox, rect.oy, rect.wpx, rect.hpx, 0.55);

    // Storm crows fly above the fog: the threat you must read even in the dark lanes.
    for (const crow of state.crows ?? []) {
      const px = X(crow.x);
      const py = Y(crow.y) + Math.sin(now * 3 + crow.seedOff) * c * 0.06;
      R.ctx.fillStyle = 'rgba(0,0,0,0.3)';
      R.ctx.beginPath();
      R.ctx.ellipse(px + c * 0.12, py + c * 0.34, c * 0.3, c * 0.1, 0, 0, Math.PI * 2);
      R.ctx.fill();
      if (crow.mode === 'dive') {
        glowCircle(R, px, py, c * 0.8, 'rgba(255, 110, 70, 0.9)', 0.3);
        if (!reduceFlicker) {
          R.ctx.strokeStyle = 'rgba(255,180,140,0.65)';
          R.ctx.lineWidth = 2;
          R.ctx.lineCap = 'round';
          for (let i = -1; i <= 1; i++) {
            const bx = px - Math.cos(crow.angle) * c * 0.55 - Math.sin(crow.angle) * i * c * 0.22;
            const by = py - Math.sin(crow.angle) * c * 0.55 + Math.cos(crow.angle) * i * c * 0.22;
            R.ctx.beginPath();
            R.ctx.moveTo(bx, by);
            R.ctx.lineTo(bx - Math.cos(crow.angle) * c * 0.5, by - Math.sin(crow.angle) * c * 0.5);
            R.ctx.stroke();
          }
        }
      }
      drawCrowShape(R, px, py, c * 1.05, now + crow.seedOff, Math.cos(crow.angle), crow.mode === 'dive');
    }
    // Route dots + R.particles/R.floaters ride above the fog with the EXIT marker.
    drawRouteDots(R, state, X, Y, c, now, reduceFlicker);
    drawFlareFx(R, state, X, Y, c, now, reduceFlicker);
    drawFx(R, X, Y, c, reduceFlicker);
    drawNextMarker(R, state, X, Y, c, now, reduceFlicker, rect);
    if (view.screen === 'play') drawClimaxBanner(R, state, rect, reduceFlicker);

    // EXIT marker sits on top of fog/mist/vignette: always findable, even unexplored.
    drawExitMarker(R, state, X, Y, c, now, reduceFlicker, rect);
    R.ctx.restore();
    R.ctx.restore(); // R.trauma shake frame

    // Last-10% urgency: breathing amber/red edge glow (static frame when reduced flicker is on).
    {
      const limit = level.timeLimit ?? level.par * 2.5;
      const urgent = state.oil <= 10 || state.time >= limit * 0.9;
      if (urgent && view.screen === 'play') {
        if (reduceFlicker) {
          R.ctx.strokeStyle = 'rgba(255,150,70,0.9)';
          R.ctx.lineWidth = 6;
          R.ctx.strokeRect(3, 3, R.viewW - 6, R.viewH - 6);
        } else {
          const pulse = 0.5 + 0.5 * Math.sin(now * 5.2);
          const eg = R.ctx.createRadialGradient(R.viewW / 2, R.viewH / 2, Math.min(R.viewW, R.viewH) * 0.42, R.viewW / 2, R.viewH / 2, Math.max(R.viewW, R.viewH) * 0.72);
          eg.addColorStop(0, 'rgba(255,80,40,0)');
          eg.addColorStop(1, `rgba(255,${90 + Math.round(60 * pulse)},40,${0.16 + 0.2 * pulse})`);
          R.ctx.fillStyle = eg;
          R.ctx.fillRect(0, 0, R.viewW, R.viewH);
        }
      }
    }
    drawHUD(R, view, rect, c, now);
    drawMechanismStrip(R, view);
    drawRail(R, view, rect, now);
    if (view.screen === 'play') drawBottomBanner(R, view);
    else drawCountStrip(R);
    if (view.touchMode && view.screen === 'play') drawTouchControls(R, view);
    if (state.hintTimer > 0 && view.screen === 'play') {
      drawToast(R, level.hint, rect.ox + rect.wpx / 2, R.viewH - BANNER_H - COUNT_H - 24);
    }
    if (view.message) drawToast(R, view.message, rect.ox + rect.wpx / 2, rect.oy + 30);
  }

  function hitTest(x, y) {
    for (let i = R.buttons.length - 1; i >= 0; i--) {
      const b = R.buttons[i];
      if (b.circle) {
        if (Math.hypot(x - b.cx, y - b.cy) <= b.r + 6) return b.id;
      } else if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        return b.id;
      }
    }
    return null;
  }

  function draw(view) {
    R.buttons = [];
    const now = view.now;
    const dt = R.lastNow ? Math.min(0.05, Math.max(0, now - R.lastNow)) : 0;
    R.lastNow = now;
    stepFx(R, dt);
    R.ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    R.ctx.imageSmoothingEnabled = true;
    if (view.screen === 'title') drawTitle(R, view, now);
    else if (view.screen === 'select') drawSelect(R, view, now);
    else {
      drawScene(view, now);
      if (view.screen === 'pause') drawPause(R, view, now);
      else if (view.screen === 'clear') drawClear(R, view, now);
      else if (view.screen === 'lost') drawLost(R, view, now);
    }
  }

  return {
    draw,
    hitTest,
    resize,
    spawnFx: (fx, reduceFlicker) => spawnFx(R, fx, reduceFlicker),
    get buttons() { return R.buttons; },
  };
}
