// Canvas rendering, layered: night-harbor backdrop, pre-rendered maze masonry, glowing
// trail, entities (boat, beacons, gates, bridge, mirrors, wraiths), the lighthouse beam
// with mirror reflections, creeping fog, drifting mist, then HUD / minimap / menus.
// Buttons drawn here register rectangles the main loop hit-tests for clicks.
import { bfsDistances, bfsPath, gateOpenAt } from './solver.js';
import { LANTERN_RADIUS, coverageOf } from './world.js';

const GOLD = '#e8b34b';
const WARM = '#ffd98a';
const INK = '#e9eff4';
const MUTED = '#9db3c1';
const PANEL = 'rgba(9, 17, 25, 0.86)';
const UI_FONT = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const SERIF_FONT = 'Georgia, "Times New Roman", serif';
const HUD_H = 64;
const BANNER_H = 50;

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export function formatTime(seconds) {
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let viewW = 960;
  let viewH = 600;
  let dpr = 1;
  let buttons = [];
  let staticLayer = null;
  let staticKey = '';
  let fogCanvas = document.createElement('canvas');
  let fogCtx = fogCanvas.getContext('2d');
  // Juice state: particles, floating labels and trauma shake (all suppressed under Reduce Flicker).
  let particles = [];
  let floaters = [];
  let trauma = 0;
  let lastNow = 0;
  let routeCache = { key: '', path: null, distExit: null, distBeacon: null, arrow: '' };

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    viewW = canvas.clientWidth || window.innerWidth;
    viewH = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    staticKey = '';
  }
  window.addEventListener('resize', resize);
  resize();

  function cellPxFor(level) {
    const availW = viewW - 20;
    const availH = viewH - HUD_H - BANNER_H - 12;
    return Math.max(18, Math.min(availW / level.w, availH / level.h));
  }

  function mazeRect(level) {
    const cell = cellPxFor(level);
    const wpx = cell * level.w;
    const hpx = cell * level.h;
    const ox = Math.round((viewW - wpx) / 2);
    const oy = Math.round(HUD_H + Math.max(4, (viewH - HUD_H - BANNER_H - hpx) / 2));
    return { ox, oy, cell, wpx, hpx };
  }

  function buildStaticLayer(level, rect) {
    const key = `${level.id}|${Math.round(rect.cell)}|${level.rows.join('/')}`;
    if (staticKey === key && staticLayer) return staticLayer;
    staticKey = key;
    const c = rect.cell;
    const scale = 2;
    staticLayer = document.createElement('canvas');
    staticLayer.width = Math.max(2, Math.round(rect.wpx * scale));
    staticLayer.height = Math.max(2, Math.round(rect.hpx * scale));
    const g = staticLayer.getContext('2d');
    g.scale(scale, scale);
    // Deep water base.
    const baseGrad = g.createLinearGradient(0, 0, 0, rect.hpx);
    baseGrad.addColorStop(0, '#24374a');
    baseGrad.addColorStop(1, '#1b2b3c');
    g.fillStyle = baseGrad;
    g.fillRect(0, 0, rect.wpx, rect.hpx);

    const chAt = (x, y) => (x < 0 || y < 0 || x >= level.w || y >= level.h ? '#' : level.rows[y][x]);

    for (let y = 0; y < level.h; y++) {
      for (let x = 0; x < level.w; x++) {
        const ch = level.rows[y][x];
        const px = x * c;
        const py = y * c;
        const h1 = hash2(x, y);
        if (ch === 'W') {
          g.fillStyle = '#101c26';
          g.fillRect(px, py, c, c);
          g.strokeStyle = 'rgba(120,170,200,0.16)';
          g.lineWidth = 1;
          for (let i = 0; i < 2; i++) {
            const yy = py + c * (0.3 + 0.35 * i + h1 * 0.1);
            g.beginPath();
            g.moveTo(px + c * 0.12, yy);
            g.bezierCurveTo(px + c * 0.4, yy - c * 0.08, px + c * 0.6, yy + c * 0.08, px + c * 0.88, yy);
            g.stroke();
          }
          continue;
        }
        if (ch === '#') {
          // Wall shadow onto the floor below-right neighbours will draw over; block first.
          g.fillStyle = '#46545f';
          g.fillRect(px, py, c, c);
          // Top face, offset up-left for a raised-block read.
          const off = c * 0.13;
          g.fillStyle = '#627384';
          g.beginPath();
          g.moveTo(px + off, py + off);
          g.lineTo(px + c - off * 0.4, py + off);
          g.lineTo(px + c - off * 0.4, py + c - off);
          g.lineTo(px + off, py + c - off);
          g.closePath();
          g.fill();
          g.fillStyle = '#768a9c';
          g.fillRect(px + off, py + off, c - off * 1.4, c * 0.16);
          // Brick courses.
          g.strokeStyle = 'rgba(18,26,34,0.55)';
          g.lineWidth = Math.max(1, c * 0.03);
          for (let i = 1; i <= 2; i++) {
            const yy = py + (c * i) / 3;
            g.beginPath();
            g.moveTo(px + off, yy);
            g.lineTo(px + c - off * 0.4, yy);
            g.stroke();
          }
          const vx = px + c * (0.3 + h1 * 0.4);
          g.beginPath();
          g.moveTo(vx, py + off);
          g.lineTo(vx, py + c / 3);
          g.stroke();
          // Moss and water stains.
          if (h1 < 0.4) {
            g.fillStyle = 'rgba(63,107,79,0.5)';
            g.beginPath();
            g.ellipse(px + c * (0.25 + h1), py + c * 0.82, c * 0.16, c * 0.09, 0, 0, Math.PI * 2);
            g.fill();
          }
          if (hash2(x * 3 + 1, y * 7 + 2) < 0.35) {
            g.fillStyle = 'rgba(150,190,210,0.10)';
            g.fillRect(px + off, py + c - off - c * 0.12, c - off * 1.4, c * 0.12);
          }
          continue;
        }
        // Floor: stone lane slabs or open water sheen between the masonry.
        if (h1 < 0.55) {
          g.fillStyle = '#3d5062';
          const inset = c * 0.045;
          g.fillRect(px + inset, py + inset, c - inset * 2, c - inset * 2);
          g.fillStyle = 'rgba(255,255,255,0.05)';
          g.fillRect(px + inset, py + inset, c - inset * 2, c * 0.14);
          if (hash2(x + 9, y + 4) < 0.3) {
            g.strokeStyle = 'rgba(10,16,22,0.5)';
            g.lineWidth = Math.max(1, c * 0.025);
            g.beginPath();
            g.moveTo(px + c * 0.2, py + c * 0.3);
            g.lineTo(px + c * 0.55, py + c * 0.62);
            g.lineTo(px + c * 0.8, py + c * 0.55);
            g.stroke();
          }
        } else {
          g.fillStyle = '#2a3f52';
          g.fillRect(px, py, c, c);
          g.strokeStyle = 'rgba(140,185,210,0.13)';
          g.lineWidth = Math.max(1, c * 0.03);
          g.beginPath();
          g.arc(px + c * (0.3 + h1 * 0.4), py + c * 0.5, c * 0.16, Math.PI * 0.15, Math.PI * 0.85);
          g.stroke();
        }
        if (ch === 'S') {
          // Starting dock: warm planks across the cell.
          g.fillStyle = '#5d4630';
          for (let i = 0; i < 3; i++) g.fillRect(px + c * 0.08, py + c * (0.18 + i * 0.24), c * 0.84, c * 0.17);
          g.fillStyle = 'rgba(0,0,0,0.25)';
          for (let i = 0; i < 3; i++) g.fillRect(px + c * 0.08, py + c * (0.35 + i * 0.24), c * 0.84, c * 0.03);
        }
        if (ch === 'G') {
          g.fillStyle = 'rgba(90,140,170,0.18)';
          g.fillRect(px, py + c * 0.4, c, c * 0.2);
        }
        void chAt;
      }
    }
    // Tower stone base.
    const tx = (level.tower.x + 0.5) * c;
    const ty = (level.tower.y + 0.5) * c;
    g.fillStyle = '#3d4954';
    g.beginPath();
    g.ellipse(tx, ty + c * 0.1, c * 0.62, c * 0.4, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#4d5b67';
    g.beginPath();
    g.ellipse(tx, ty, c * 0.55, c * 0.34, 0, 0, Math.PI * 2);
    g.fill();
    return staticLayer;
  }

  function text(str, x, y, size, color = INK, align = 'center', weight = 600, font = UI_FONT) {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function button(id, label, x, y, w, h, primary = false) {
    buttons.push({ id, x, y, w, h });
    roundRect(x, y, w, h, 10);
    ctx.fillStyle = primary ? 'rgba(122,84,20,0.85)' : 'rgba(16,28,39,0.88)';
    ctx.fill();
    ctx.strokeStyle = primary ? GOLD : 'rgba(157,179,193,0.55)';
    ctx.lineWidth = primary ? 2 : 1.2;
    ctx.stroke();
    text(label, x + w / 2, y + h / 2 + 1, Math.min(17, h * 0.42), primary ? '#fff3d6' : INK);
  }

  function glowCircle(x, y, r, color, alpha) {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // ---------- juice: particles, floaters, trauma shake ----------
  const FX_STYLE = {
    beacon: { n: 26, color: '255,205,105', trauma: 0.28, label: 'BEACON LIT!', labelColor: '#ffe29a' },
    exitopen: { n: 34, color: '159,232,112', trauma: 0.34, label: 'EXIT AWAKE!', labelColor: '#c9f7a3' },
    pickup: { n: 16, color: '255,190,90', trauma: 0.12, label: '+35 OIL', labelColor: '#ffd98a' },
    freeze: { n: 14, color: '170,220,255', trauma: 0.1, label: 'BEAM HELD', labelColor: '#bfe8ff' },
    place: { n: 12, color: '230,200,120', trauma: 0.08, label: 'MIRROR SET', labelColor: '#f0dfb8' },
    rotate: { n: 10, color: '230,200,120', trauma: 0.06, label: 'MIRROR TURNED', labelColor: '#f0dfb8' },
    retrieve: { n: 8, color: '200,215,225', trauma: 0.05, label: 'MIRROR BACK', labelColor: '#cfdde8' },
    petrify: { n: 12, color: '180,205,225', trauma: 0.1, label: 'STONE!', labelColor: '#d7e9f5' },
    hurt: { n: 30, color: '255,130,90', trauma: 0.55, label: 'WASHED BACK! -15 OIL', labelColor: '#ffb08a' },
    win: { n: 48, color: '255,220,130', trauma: 0.4, label: 'HOME!', labelColor: '#ffe9a8' },
    lose: { n: 24, color: '255,110,80', trauma: 0.45, label: 'THE STORM BREAKS', labelColor: '#ffab8a' },
  };

  function spawnFx(fx, reduceFlicker) {
    const style = FX_STYLE[fx.kind];
    if (!style) return;
    if (!reduceFlicker) trauma = Math.min(1, trauma + style.trauma);
    if (reduceFlicker) {
      // Calm mode: a single soft ring label, no shake, no particle spray.
      floaters.push({ x: fx.x, y: fx.y, label: style.label, color: style.labelColor, age: 0, calm: true });
      return;
    }
    for (let i = 0; i < style.n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.6 + Math.random() * 2.4;
      particles.push({
        x: fx.x, y: fx.y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6,
        age: 0, life: 0.55 + Math.random() * 0.6,
        color: style.color, size: 0.05 + Math.random() * 0.09,
      });
    }
    if (particles.length > 420) particles.splice(0, particles.length - 420);
    floaters.push({ x: fx.x, y: fx.y, label: style.label, color: style.labelColor, age: 0, calm: false });
  }

  function stepFx(dt) {
    trauma = Math.max(0, trauma - dt * 1.6);
    for (const pt of particles) {
      pt.age += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 2.2 * dt;
      pt.vx *= 1 - dt * 1.4;
    }
    particles = particles.filter((pt) => pt.age < pt.life);
    for (const fl of floaters) fl.age += dt;
    floaters = floaters.filter((fl) => fl.age < (fl.calm ? 1.6 : 1.15));
  }

  function drawFx(X, Y, c, reduceFlicker) {
    for (const pt of particles) {
      const t = 1 - pt.age / pt.life;
      ctx.fillStyle = `rgba(${pt.color},${0.85 * t})`;
      ctx.beginPath();
      ctx.arc(X(pt.x), Y(pt.y), Math.max(1, pt.size * c * t), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const fl of floaters) {
      const t = fl.calm ? Math.min(1, fl.age / 1.6) : fl.age / 1.15;
      const rise = fl.calm ? 0 : t * 0.9;
      const alpha = fl.calm ? 0.9 : Math.min(1, (1 - t) * 1.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.max(13, c * 0.42)}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 4;
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.label, X(fl.x), Y(fl.y - 0.55 - rise));
      ctx.restore();
    }
    void reduceFlicker;
  }

  // ---------- route hint: BFS distances to the next beacon and the exit (calculable on screen) ----------
  function hintPassable(level) {
    return (x, y) => {
      if (x < 0 || y < 0 || x >= level.w || y >= level.h) return false;
      const ch = level.rows[y][x];
      return ch !== '#' && ch !== 'T' && ch !== 'W';
    };
  }

  function routeInfo(state) {
    const level = state.level;
    const litMask = state.beacons.map((b) => (b.lit ? '1' : '0')).join('');
    const from = { x: state.player.cellX, y: state.player.cellY };
    const key = `${level.id}|${from.x},${from.y}|${litMask}|${state.exitActive ? 1 : 0}`;
    if (routeCache.key === key && routeCache.path) return routeCache;
    const pass = hintPassable(level);
    const dist = bfsDistances(level, from, pass);
    const distExit = dist.get(`${level.exit.x},${level.exit.y}`) ?? null;
    let target = null;
    let distBeacon = null;
    if (!state.exitActive) {
      for (const b of state.beacons) {
        if (b.lit) continue;
        const d = dist.get(`${b.x},${b.y}`);
        if (d !== undefined && (distBeacon === null || d < distBeacon)) { distBeacon = d; target = { x: b.x, y: b.y }; }
      }
    }
    if (state.exitActive) target = { x: level.exit.x, y: level.exit.y };
    const path = target ? bfsPath(level, from, target, pass) : null;
    let arrow = '';
    if (path && path.length > 1) {
      const dx = path[1].x - path[0].x;
      const dy = path[1].y - path[0].y;
      arrow = dx > 0 ? '→' : dx < 0 ? '←' : dy > 0 ? '↓' : dy < 0 ? '↑' : '';
    }
    routeCache = { key, path, distExit, distBeacon, arrow };
    return routeCache;
  }

  function drawRouteDots(state, X, Y, c, now, reduceFlicker) {
    const info = routeInfo(state);
    if (!info.path || info.path.length < 2) return;
    const pulse = reduceFlicker ? 0.55 : 0.4 + 0.25 * Math.sin(now * 3.4);
    ctx.save();
    ctx.fillStyle = `rgba(255,214,120,${pulse})`;
    const n = Math.min(9, info.path.length - 1);
    for (let i = 1; i <= n; i++) {
      const cell = info.path[i];
      ctx.beginPath();
      ctx.arc(X(cell.x + 0.5), Y(cell.y + 0.5), Math.max(2, c * (0.11 - i * 0.006)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---------- entity painters (maze pixel space via X/Y helpers) ----------

  function drawBoat(state, X, Y, c, now, reduceFlicker) {
    const p = state.player;
    const px = X(p.x);
    const py = Y(p.y);
    // Wake ripples.
    for (const r of state.ripples) {
      const life = 1 - r.age / 1.4;
      ctx.strokeStyle = `rgba(170,210,230,${0.28 * life})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(X(r.x), Y(r.y), c * (0.2 + r.age * 0.35), c * (0.12 + r.age * 0.2), p.angle, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(p.angle);
    const L = c * 0.78;
    const Wd = c * 0.34;
    // Hull.
    ctx.beginPath();
    ctx.moveTo(L * 0.55, 0);
    ctx.bezierCurveTo(L * 0.3, -Wd, -L * 0.45, -Wd * 0.8, -L * 0.55, 0);
    ctx.bezierCurveTo(-L * 0.45, Wd * 0.8, L * 0.3, Wd, L * 0.55, 0);
    ctx.closePath();
    ctx.fillStyle = '#6e4b2e';
    ctx.fill();
    ctx.strokeStyle = '#3d2a18';
    ctx.lineWidth = Math.max(1, c * 0.04);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(L * 0.42, 0);
    ctx.bezierCurveTo(L * 0.2, -Wd * 0.62, -L * 0.35, -Wd * 0.55, -L * 0.48, 0);
    ctx.bezierCurveTo(-L * 0.35, Wd * 0.55, L * 0.2, Wd * 0.62, L * 0.42, 0);
    ctx.closePath();
    ctx.fillStyle = '#8a6238';
    ctx.fill();
    ctx.strokeStyle = 'rgba(46,30,16,0.7)';
    ctx.lineWidth = 1;
    for (const f of [-0.25, 0, 0.25]) {
      ctx.beginPath();
      ctx.moveTo(L * f, -Wd * 0.7);
      ctx.lineTo(L * f, Wd * 0.7);
      ctx.stroke();
    }
    // Keeper: coat, head, hat.
    ctx.fillStyle = '#26313c';
    ctx.beginPath();
    ctx.ellipse(-L * 0.05, 0, c * 0.16, c * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d9a877';
    ctx.beginPath();
    ctx.arc(-L * 0.02, 0, c * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d2733';
    ctx.beginPath();
    ctx.ellipse(-L * 0.02, -c * 0.015, c * 0.16, c * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-L * 0.02 - c * 0.08, -c * 0.11, c * 0.16, c * 0.09);
    // Bow lantern on a pole, swaying.
    const sway = reduceFlicker ? 0 : Math.sin(now * 2.2) * 0.1;
    ctx.save();
    ctx.translate(L * 0.38, 0);
    ctx.rotate(sway);
    ctx.strokeStyle = '#3d2a18';
    ctx.lineWidth = Math.max(1.5, c * 0.05);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(c * 0.1, -c * 0.3);
    ctx.stroke();
    ctx.fillStyle = '#2c2114';
    ctx.fillRect(c * 0.02, -c * 0.44, c * 0.16, c * 0.2);
    ctx.fillStyle = WARM;
    ctx.fillRect(c * 0.05, -c * 0.4, c * 0.1, c * 0.12);
    ctx.restore();
    ctx.restore();
    // Lantern light pool (unrotated, above hull).
    const flick = reduceFlicker ? 1 : 0.94 + 0.06 * Math.sin(now * 9.3);
    glowCircle(px, py, LANTERN_RADIUS * c * 0.55, 'rgba(255,190,90,0.5)', 0.16 * flick);
  }

  function drawBeacon(x, y, lit, X, Y, c, now, reduceFlicker) {
    const px = X(x + 0.5);
    const py = Y(y + 0.5);
    ctx.fillStyle = '#4a3826';
    ctx.beginPath();
    ctx.ellipse(px, py + c * 0.22, c * 0.3, c * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2e2114';
    ctx.lineWidth = Math.max(1.5, c * 0.05);
    ctx.beginPath();
    ctx.moveTo(px, py + c * 0.22);
    ctx.lineTo(px, py - c * 0.18);
    ctx.stroke();
    if (lit) {
      const flick = reduceFlicker ? 1 : 0.9 + 0.1 * Math.sin(now * 7 + x * 3 + y);
      glowCircle(px, py - c * 0.24, c * 0.85, 'rgba(255,196,96,0.85)', 0.4 * flick);
      ctx.fillStyle = '#ffdf9e';
      ctx.beginPath();
      ctx.arc(px, py - c * 0.24, c * 0.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#5a6670';
      ctx.beginPath();
      ctx.arc(px, py - c * 0.24, c * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = lit ? GOLD : '#77828c';
    ctx.beginPath();
    ctx.arc(px, py - c * 0.02, c * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawExit(state, X, Y, c, now, reduceFlicker) {
    const e = state.level.exit;
    const px = X(e.x + 0.5);
    const py = Y(e.y + 0.5);
    const active = state.exitActive;
    if (active) {
      const pulse = reduceFlicker ? 1 : 0.85 + 0.15 * Math.sin(now * 3.2);
      glowCircle(px, py, c * 1.15, 'rgba(255,200,90,0.9)', 0.32 * pulse);
      ctx.strokeStyle = `rgba(255,214,120,${0.85 * pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, py, c * 0.42, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(150,170,185,0.55)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, c * 0.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Moored buoy with flag.
    ctx.fillStyle = active ? '#8a6238' : '#54606a';
    ctx.beginPath();
    ctx.ellipse(px, py + c * 0.16, c * 0.3, c * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2c3842';
    ctx.lineWidth = Math.max(1.5, c * 0.05);
    ctx.beginPath();
    ctx.moveTo(px, py + c * 0.16);
    ctx.lineTo(px, py - c * 0.34);
    ctx.stroke();
    ctx.fillStyle = active ? GOLD : '#7d8a94';
    ctx.beginPath();
    ctx.moveTo(px, py - c * 0.34);
    ctx.lineTo(px + c * 0.3, py - c * 0.24);
    ctx.lineTo(px, py - c * 0.14);
    ctx.closePath();
    ctx.fill();
  }

  // Permanent EXIT marker, drawn above the fog so the goal is findable from the first frame:
  // unexplored = dim pill, explored but locked = grey pill with a padlock, awake = glowing gold/green.
  // Static when reduceFlicker is on; otherwise only a gentle breathing glow (never a flash).
  function drawExitMarker(state, X, Y, c, now, reduceFlicker, rect) {
    const e = state.level.exit;
    const px = X(e.x + 0.5);
    const py = Y(e.y + 0.5);
    const active = state.exitActive;
    const idx = e.y * state.level.w + e.x;
    const lit = state.litCells?.has(`${e.x},${e.y}`) ?? false;
    const explored = !!state.explored?.[idx] || lit || (state.fog?.[idx] ?? 1) < 0.55;
    const size = Math.max(13, Math.min(22, c * 0.56));
    const label = 'EXIT';
    ctx.font = `800 ${size}px ${UI_FONT}`;
    const textW = ctx.measureText(label).width;
    const lockW = active ? 0 : size * 0.95;
    const padX = size * 0.62;
    const w = textW + lockW + padX * 2;
    const h = size * 1.55;
    let lx = Math.max(rect.ox + w / 2 + 4, Math.min(rect.ox + rect.wpx - w / 2 - 4, px));
    let ly = Math.max(rect.oy + h / 2 + 4, Math.min(rect.oy + rect.hpx - h / 2 - 4, py - c * 1.05));
    const pulse = reduceFlicker ? 1 : 0.92 + 0.08 * Math.sin(now * 2.4);
    ctx.save();
    if (active) {
      ctx.shadowColor = 'rgba(255,205,90,0.9)';
      ctx.shadowBlur = reduceFlicker ? 0 : 12 * pulse;
    }
    roundRect(lx - w / 2, ly - h / 2, w, h, h / 2);
    ctx.globalAlpha = active ? 0.97 : explored ? 0.94 : 0.88;
    ctx.fillStyle = active ? 'rgba(30,44,18,0.95)' : explored ? 'rgba(58,38,8,0.92)' : 'rgba(46,32,10,0.9)';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = active ? '#9fe870' : explored ? '#ffd98a' : 'rgba(232,179,75,0.8)';
    ctx.lineWidth = active ? 2.2 : 1.8;
    ctx.stroke();
    // Pointer down toward the buoy.
    ctx.beginPath();
    ctx.moveTo(lx - 5, ly + h / 2 - 1);
    ctx.lineTo(lx + 5, ly + h / 2 - 1);
    ctx.lineTo(lx, ly + h / 2 + 6);
    ctx.closePath();
    ctx.fillStyle = active ? '#9fe870' : 'rgba(255,217,138,0.9)';
    ctx.fill();
    // Padlock when the exit has not woken yet.
    if (!active) {
      const kx = lx - w / 2 + padX + size * 0.28;
      const ky = ly;
      ctx.strokeStyle = explored ? '#c8d6e2' : 'rgba(180,198,212,0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(kx, ky - size * 0.08, size * 0.26, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = explored ? '#c8d6e2' : 'rgba(180,198,212,0.85)';
      roundRect(kx - size * 0.36, ky - size * 0.1, size * 0.72, size * 0.58, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(9,17,25,0.9)';
      ctx.beginPath();
      ctx.arc(kx, ky + size * 0.14, size * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = active ? 1 : explored ? 1 : 0.92;
    ctx.font = `800 ${size}px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = active ? '#ffe29a' : '#ffd98a';
    ctx.fillText(label, lx + lockW / 2, ly + 1);
    ctx.restore();
  }

  function drawOilCan(x, y, X, Y, c, now) {
    const px = X(x + 0.5);
    const py = Y(y + 0.5);
    const bob = Math.sin(now * 1.8 + x + y) * c * 0.03;
    ctx.fillStyle = '#7a5a24';
    roundRect(px - c * 0.16, py - c * 0.18 + bob, c * 0.32, c * 0.38, c * 0.06);
    ctx.fill();
    ctx.fillStyle = '#a87f33';
    ctx.fillRect(px - c * 0.16, py - c * 0.18 + bob, c * 0.32, c * 0.1);
    ctx.strokeStyle = '#4a3712';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px + c * 0.08, py - c * 0.18 + bob);
    ctx.quadraticCurveTo(px + c * 0.26, py - c * 0.3 + bob, px + c * 0.2, py - c * 0.38 + bob);
    ctx.stroke();
    glowCircle(px, py + bob, c * 0.5, 'rgba(255,190,90,0.8)', 0.12);
  }

  function gateOpenAmount(gate, t) {
    const period = gate.period;
    const openDur = period * (gate.openFraction ?? 0.55);
    const phase = (((t + gate.offset) % period) + period) % period;
    if (phase < openDur) return Math.min(1, phase / 0.6);
    return Math.max(0, 1 - (phase - openDur) / 0.6);
  }

  function drawGate(state, gate, X, Y, c, now, reduceFlicker) {
    const px = X(gate.x);
    const py = Y(gate.y);
    const openAmt = gateOpenAmount(gate, state.t);
    const open = gateOpenAt(gate, state.t);
    // Posts.
    ctx.fillStyle = '#3d2f1e';
    ctx.fillRect(px - c * 0.04, py, c * 0.14, c);
    ctx.fillRect(px + c * 0.9, py, c * 0.14, c);
    // Sluice planks slide up as the gate opens.
    ctx.save();
    ctx.beginPath();
    ctx.rect(px + c * 0.06, py, c * 0.88, c);
    ctx.clip();
    for (let i = 0; i < 3; i++) {
      const yy = py + c * (0.12 + i * 0.3) - openAmt * c * 0.85;
      ctx.fillStyle = '#6b5133';
      ctx.fillRect(px + c * 0.06, yy, c * 0.88, c * 0.2);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(px + c * 0.06, yy + c * 0.17, c * 0.88, c * 0.03);
    }
    ctx.restore();
    // Countdown ring: time to the next toggle.
    const period = gate.period;
    const openDur = period * (gate.openFraction ?? 0.55);
    const phase = (((state.t + gate.offset) % period) + period) % period;
    const toToggle = open ? openDur - phase : period - phase;
    const total = open ? openDur : period - openDur;
    const frac = Math.max(0, Math.min(1, toToggle / total));
    const urgent = toToggle < 1.6;
    ctx.strokeStyle = urgent && !reduceFlicker ? (Math.sin(now * 10) > 0 ? '#ff9a6a' : '#ffd98a') : urgent ? '#ff9a6a' : 'rgba(255,217,138,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px + c * 0.5, py + c * 0.5, c * 0.34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.stroke();
    // Water streaks under an open gate.
    if (openAmt > 0.3) {
      ctx.strokeStyle = `rgba(150,200,225,${0.35 * openAmt})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px + c * 0.2, py + c * 0.85);
      ctx.bezierCurveTo(px + c * 0.4, py + c * 0.7, px + c * 0.6, py + c * 1.0, px + c * 0.8, py + c * 0.85);
      ctx.stroke();
    }
  }

  function drawBridge(state, X, Y, c, now) {
    const bridge = state.level.bridge;
    if (!bridge) return;
    const n = bridge.cells.length;
    const cycle = Math.max(1, 2 * (n - 1));
    const k = (state.t / bridge.stepDur) % cycle;
    const idxFloat = k < n ? k : cycle - k;
    const i0 = Math.floor(idxFloat);
    const i1 = Math.min(n - 1, i0 + 1);
    const f = idxFloat - i0;
    const smooth = f * f * (3 - 2 * f);
    const a = bridge.cells[i0];
    const b = bridge.cells[i1];
    const cx = a.x + (b.x - a.x) * smooth;
    const cy = a.y + (b.y - a.y) * smooth;
    const px = X(cx);
    const py = Y(cy);
    ctx.fillStyle = '#5d4630';
    roundRect(px, py + c * 0.12, c, c * 0.76, c * 0.08);
    ctx.fill();
    ctx.strokeStyle = '#33241280';
    ctx.lineWidth = 1.2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(px + (c * i) / 4, py + c * 0.16);
      ctx.lineTo(px + (c * i) / 4, py + c * 0.84);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(px, py + c * 0.12, c, c * 0.1);
    glowCircle(px + c * 0.85, py + c * 0.25, c * 0.4, 'rgba(255,190,90,0.85)', 0.22);
    ctx.fillStyle = WARM;
    ctx.beginPath();
    ctx.arc(px + c * 0.85, py + c * 0.25, c * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMirror(cx, cy, orient, hot, X, Y, c) {
    const px = X(cx + 0.5);
    const py = Y(cy + 0.5);
    // Stand.
    ctx.strokeStyle = '#4a3218';
    ctx.lineWidth = Math.max(1.5, c * 0.06);
    ctx.beginPath();
    ctx.moveTo(px, py + c * 0.05);
    ctx.lineTo(px, py + c * 0.34);
    ctx.moveTo(px - c * 0.22, py + c * 0.38);
    ctx.lineTo(px + c * 0.22, py + c * 0.38);
    ctx.stroke();
    // Bronze disc.
    const grad = ctx.createRadialGradient(px - c * 0.1, py - c * 0.12, c * 0.05, px, py, c * 0.34);
    grad.addColorStop(0, hot ? '#ffe6ae' : '#d9b26a');
    grad.addColorStop(0.7, '#9a7433');
    grad.addColorStop(1, '#6e521f');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py - c * 0.05, c * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hot ? '#fff0c0' : '#4a3712';
    ctx.lineWidth = hot ? 2.4 : 1.4;
    ctx.stroke();
    // Surface direction slash.
    ctx.strokeStyle = 'rgba(255,248,220,0.9)';
    ctx.lineWidth = Math.max(2, c * 0.07);
    ctx.beginPath();
    if (orient === '/') {
      ctx.moveTo(px - c * 0.2, py + c * 0.13);
      ctx.lineTo(px + c * 0.2, py - c * 0.23);
    } else {
      ctx.moveTo(px - c * 0.2, py - c * 0.23);
      ctx.lineTo(px + c * 0.2, py + c * 0.13);
    }
    ctx.stroke();
  }

  function drawWraith(wr, X, Y, c, now, reduceFlicker) {
    const px = X(wr.x);
    const py = Y(wr.y);
    const bob = reduceFlicker ? 0 : Math.sin(now * 2.4 + wr.seedOff) * c * 0.04;
    ctx.save();
    ctx.translate(px, py + bob);
    if (wr.petrified) {
      ctx.rotate(0.06);
      ctx.fillStyle = '#8b96a1';
      ctx.beginPath();
      ctx.moveTo(-c * 0.3, c * 0.35);
      ctx.bezierCurveTo(-c * 0.34, -c * 0.1, -c * 0.18, -c * 0.34, 0, -c * 0.42);
      ctx.bezierCurveTo(c * 0.2, -c * 0.32, c * 0.32, -c * 0.05, c * 0.28, c * 0.35);
      ctx.lineTo(c * 0.18, c * 0.3);
      ctx.lineTo(c * 0.08, c * 0.38);
      ctx.lineTo(-c * 0.04, c * 0.3);
      ctx.lineTo(-c * 0.16, c * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(24,30,38,0.9)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(30,36,42,0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-c * 0.05, -c * 0.3);
      ctx.lineTo(c * 0.02, -c * 0.05);
      ctx.lineTo(-c * 0.08, c * 0.15);
      ctx.moveTo(c * 0.14, -c * 0.18);
      ctx.lineTo(c * 0.08, c * 0.05);
      ctx.stroke();
    } else {
      const flick = reduceFlicker ? 0.92 : 0.82 + 0.14 * Math.sin(now * 11 + wr.seedOff * 5);
      ctx.globalAlpha = flick;
      const grad = ctx.createLinearGradient(0, -c * 0.45, 0, c * 0.4);
      grad.addColorStop(0, 'rgba(38,52,66,0.95)');
      grad.addColorStop(1, 'rgba(20,30,42,0.75)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-c * 0.32, c * 0.38);
      ctx.bezierCurveTo(-c * 0.36, -c * 0.12, -c * 0.16, -c * 0.4, 0, -c * 0.46);
      ctx.bezierCurveTo(c * 0.18, -c * 0.38, c * 0.34, -c * 0.1, c * 0.3, c * 0.38);
      ctx.lineTo(c * 0.16, c * 0.28 + (reduceFlicker ? 0 : Math.sin(now * 6 + wr.seedOff) * c * 0.03));
      ctx.lineTo(c * 0.05, c * 0.4);
      ctx.lineTo(-c * 0.08, c * 0.28);
      ctx.lineTo(-c * 0.2, c * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#bfe8ff';
      ctx.beginPath();
      ctx.arc(-c * 0.09, -c * 0.2, c * 0.045, 0, Math.PI * 2);
      ctx.arc(c * 0.09, -c * 0.2, c * 0.045, 0, Math.PI * 2);
      ctx.fill();
      glowCircle(0, -c * 0.2, c * 0.3, 'rgba(140,200,240,0.7)', 0.25);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawTower(state, X, Y, c, now, reduceFlicker) {
    const t = state.level.tower;
    const px = X(t.x + 0.5);
    const py = Y(t.y + 0.5);
    const lampY = py - c * 0.95;
    // Tapered striped shaft.
    const wBase = c * 0.52;
    const wTop = c * 0.3;
    const shaftH = c * 1.15;
    ctx.beginPath();
    ctx.moveTo(px - wBase / 2, py + c * 0.18);
    ctx.lineTo(px - wTop / 2, lampY + c * 0.28);
    ctx.lineTo(px + wTop / 2, lampY + c * 0.28);
    ctx.lineTo(px + wBase / 2, py + c * 0.18);
    ctx.closePath();
    ctx.fillStyle = '#b5ac9c';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#7d4238';
    for (let i = 0; i < 3; i++) {
      const yy = lampY + c * (0.45 + i * 0.34);
      ctx.fillRect(px - wBase, yy, wBase * 2, c * 0.17);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fillRect(px - wBase / 2, lampY, c * 0.12, shaftH);
    ctx.restore();
    ctx.strokeStyle = 'rgba(40,34,28,0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px - wBase / 2, py + c * 0.18);
    ctx.lineTo(px - wTop / 2, lampY + c * 0.28);
    ctx.lineTo(px + wTop / 2, lampY + c * 0.28);
    ctx.lineTo(px + wBase / 2, py + c * 0.18);
    ctx.stroke();
    // Gallery and lamp room.
    ctx.fillStyle = '#3a3230';
    ctx.fillRect(px - c * 0.3, lampY + c * 0.18, c * 0.6, c * 0.12);
    const flick = reduceFlicker ? 1 : 0.93 + 0.07 * Math.sin(now * 13);
    glowCircle(px, lampY, c * 0.55, 'rgba(255,214,130,0.95)', 0.55 * flick);
    ctx.fillStyle = '#ffe2a0';
    ctx.beginPath();
    ctx.arc(px, lampY, c * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2c2622';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(px, lampY, c * 0.2, 0, Math.PI * 2);
    ctx.stroke();
    // Roof cone.
    ctx.fillStyle = '#4c3a34';
    ctx.beginPath();
    ctx.moveTo(px - c * 0.3, lampY - c * 0.18);
    ctx.lineTo(px, lampY - c * 0.52);
    ctx.lineTo(px + c * 0.3, lampY - c * 0.18);
    ctx.closePath();
    ctx.fill();
    return { x: px, y: lampY };
  }

  function drawBeamCast(cast, lamp, X, Y, c, now, reduceFlicker, power) {
    if (!cast || cast.points.length < 2) return;
    const pts = cast.points.map((pt, i) => (i === 0 ? { x: lamp.x, y: lamp.y } : { x: X(pt.x), y: Y(pt.y) }));
    const flick = reduceFlicker ? 1 : 0.93 + 0.07 * Math.sin(now * 17 + cast.angle * 10);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const passes = [
      [c * 0.6, 0.09],
      [c * 0.32, 0.16],
      [c * 0.14, 0.3],
    ];
    for (const [width, alpha] of passes) {
      ctx.strokeStyle = `rgba(255, 205, 105, ${alpha * flick * power})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
    // Core line.
    ctx.strokeStyle = `rgba(255, 240, 190, ${0.62 * flick * power})`;
    ctx.lineWidth = Math.max(1.5, c * 0.045);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    // Reflection glows and end splash.
    for (let i = 1; i < pts.length - 1; i++) glowCircle(pts[i].x, pts[i].y, c * 0.5, 'rgba(255,220,140,0.9)', 0.3 * flick * power);
    const end = pts[pts.length - 1];
    glowCircle(end.x, end.y, c * 0.7, 'rgba(255,210,110,0.9)', 0.18 * flick * power);
    ctx.restore();
  }

  // ---------- screens ----------

  function drawHarborBackdrop(now, dim = 0) {
    const grad = ctx.createLinearGradient(0, 0, 0, viewH);
    grad.addColorStop(0, '#081422');
    grad.addColorStop(0.55, '#16303f');
    grad.addColorStop(0.72, '#1d3d4c');
    grad.addColorStop(1, '#0d1c28');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);
    // Stars.
    ctx.fillStyle = 'rgba(220,235,250,0.8)';
    for (let i = 0; i < 90; i++) {
      const sx = hash2(i, 7) * viewW;
      const sy = hash2(i, 13) * viewH * 0.5;
      const tw = 0.4 + 0.6 * hash2(i, 29);
      ctx.globalAlpha = tw * (0.5 + 0.5 * Math.sin(now * 0.8 + i));
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
    // Moon.
    const mx = viewW * 0.12;
    const my = viewH * 0.16;
    glowCircle(mx, my, 46, 'rgba(230,240,255,0.9)', 0.35);
    ctx.fillStyle = '#e8eef4';
    ctx.beginPath();
    ctx.arc(mx, my, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0d1c2c';
    ctx.beginPath();
    ctx.arc(mx + 9, my - 5, 17, 0, Math.PI * 2);
    ctx.fill();
    // Far shore silhouette with lit windows.
    const horizon = viewH * 0.66;
    ctx.fillStyle = '#0a1826';
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    for (let x = 0; x <= viewW; x += 40) {
      ctx.lineTo(x, horizon - 14 - hash2(x, 3) * 26);
    }
    ctx.lineTo(viewW, horizon + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,190,90,0.75)';
    for (let i = 0; i < 46; i++) {
      const wx = hash2(i, 41) * viewW;
      const wy = horizon - 4 - hash2(i, 43) * 22;
      ctx.fillRect(wx, wy, 2.4, 3);
    }
    // Water with moon glitter.
    ctx.fillStyle = '#10222f';
    ctx.fillRect(0, horizon + 3, viewW, viewH - horizon);
    ctx.strokeStyle = 'rgba(200,225,245,0.35)';
    for (let i = 0; i < 60; i++) {
      const wy = horizon + 8 + hash2(i, 53) * (viewH - horizon - 16);
      const spread = 30 + (wy - horizon) * 0.5;
      const wx = mx + (hash2(i, 59) - 0.5) * spread * 2 + Math.sin(now * 1.4 + i * 1.7) * 4;
      const len = 5 + hash2(i, 61) * 14;
      ctx.globalAlpha = 0.25 + 0.3 * hash2(i, 67);
      ctx.beginPath();
      ctx.moveTo(wx - len / 2, wy);
      ctx.lineTo(wx + len / 2, wy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (dim > 0) {
      ctx.fillStyle = `rgba(4, 9, 15, ${dim})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }
  }

  function drawBackdropLighthouse(now, reduceFlicker) {
    const baseX = viewW * 0.8;
    const baseY = viewH * 0.78;
    const topY = viewH * 0.2;
    const wBase = 54;
    const wTop = 30;
    // Rotating beams behind the tower.
    const ang = now * 0.35;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [a, alpha] of [[ang, 0.16], [ang + Math.PI, 0.16], [ang + Math.PI / 2, 0.07], [ang - Math.PI / 2, 0.07]]) {
      const len = viewW * 0.42;
      const spread = 0.09;
      ctx.fillStyle = `rgba(255, 210, 110, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(baseX, topY + 26);
      ctx.lineTo(baseX + Math.cos(a - spread) * len, topY + 26 + Math.sin(a - spread) * len * 0.32);
      ctx.lineTo(baseX + Math.cos(a + spread) * len, topY + 26 + Math.sin(a + spread) * len * 0.32);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Striped shaft.
    ctx.beginPath();
    ctx.moveTo(baseX - wBase / 2, baseY);
    ctx.lineTo(baseX - wTop / 2, topY + 34);
    ctx.lineTo(baseX + wTop / 2, topY + 34);
    ctx.lineTo(baseX + wBase / 2, baseY);
    ctx.closePath();
    ctx.fillStyle = '#c9c0ae';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#8a4a3d';
    for (let i = 0; i < 4; i++) ctx.fillRect(baseX - wBase, topY + 60 + i * (baseY - topY) * 0.2, wBase * 2, 22);
    ctx.restore();
    // Lamp room and roof.
    const flick = reduceFlicker ? 1 : 0.94 + 0.06 * Math.sin(now * 11);
    glowCircle(baseX, topY + 26, 60, 'rgba(255,214,130,0.95)', 0.5 * flick);
    ctx.fillStyle = '#ffe2a0';
    ctx.beginPath();
    ctx.arc(baseX, topY + 26, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#33291f';
    ctx.beginPath();
    ctx.moveTo(baseX - 26, topY + 12);
    ctx.lineTo(baseX, topY - 22);
    ctx.lineTo(baseX + 26, topY + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#241d16';
    ctx.fillRect(baseX - 30, baseY - 8, 60, 12);
  }

  function drawToggleRow(x, y, settings) {
    const w = 146;
    const h = 34;
    button('toggle-flicker', `Flicker ${settings.reduceFlicker ? 'On' : 'Off'}`, x, y, w, h);
    button('toggle-music', `Music ${settings.musicMuted ? 'Off' : 'On'}`, x + w + 12, y, w, h);
    button('toggle-sound', `SFX ${settings.muted ? 'Off' : 'On'}`, x + (w + 12) * 2, y, w, h);
  }

  function drawTitle(view, now) {
    drawHarborBackdrop(now);
    drawBackdropLighthouse(now, view.settings.reduceFlicker);
    const cx = viewW * 0.34;
    text('FOG HARBOR', cx, viewH * 0.24, Math.min(54, viewW * 0.055), '#f3e9d2', 'center', 700, SERIF_FONT);
    text('LIGHTHOUSE', cx, viewH * 0.24 + Math.min(58, viewW * 0.06), Math.min(38, viewW * 0.04), GOLD, 'center', 700, SERIF_FONT);
    text('F O G   H A R B O R   L I G H T H O U S E', cx, viewH * 0.24 + Math.min(104, viewW * 0.095), 13, MUTED, 'center', 500);
    text('Light the fog, borrow the beam — light every beacon and sail home through the storm.', cx, viewH * 0.24 + Math.min(136, viewW * 0.12), 15, '#c7d6df');
    text('18 NIGHTS · 6 MECHANISMS · MAZES UP TO 23×21', cx, viewH * 0.24 + Math.min(164, viewW * 0.145), 14, GOLD, 'center', 800);
    const bw = 230;
    const bx = cx - bw / 2;
    let by = viewH * 0.52;
    button('start', 'Set Sail', bx, by, bw, 46, true);
    by += 60;
    button('select', 'Choose Night', bx, by, bw, 42);
    by += 56;
    button('help', 'How to Play', bx, by, bw, 42);
    by += 58;
    drawToggleRow(bx - 104, by, view.settings);
    text('WASD / Arrows move · Space hold beam · Q mirror · E turn · R restart · Esc pause · M mute', cx, viewH - 26, 13, MUTED);
    if (view.showHelp) drawHelpPanel();
  }

  function drawHelpPanel() {
    const w = Math.min(560, viewW - 40);
    const h = Math.min(430, viewH - 60);
    const x = (viewW - w) / 2;
    const y = (viewH - h) / 2;
    buttons.push({ id: 'help-close', x, y, w, h });
    roundRect(x, y, w, h, 14);
    ctx.fillStyle = PANEL;
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,179,75,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text('How to Play', viewW / 2, y + 34, 22, GOLD, 'center', 700);
    const lines = [
      ['Move', 'WASD / Arrow keys (touch: left-half joystick)'],
      ['Hold beam (Space)', 'Freeze the rotating beam for 3.5 s to keep a lane lit. Burns oil.'],
      ['Mirrors (Q / E)', 'Q places / retrieves a bronze mirror on your cell, E rotates its face.'],
      ['Restart (R)', 'Back to this night\'s start dock.'],
      ['Pause (Esc/P)', 'Pause menu. M mutes sound. Music and SFX toggle separately.'],
      ['', ''],
      ['Goal', 'Light every beacon buoy, wake the exit buoy, and sail home.'],
      ['', 'Wraiths move only in darkness and turn to stone in beam-light. Touching an active wraith washes you back to start and costs oil.'],
      ['', 'Tide gates swing on a beat (ring = countdown). The ferry bridge rides its channel; step aboard to cross.'],
      ['', 'Your wake glows as you travel; fog creeps back, but charted outlines stay on the minimap.'],
      ['', 'Stars reward fast times, oil kept in reserve, and wide charting. On touch screens use the Hold / Mirror / Turn buttons.'],
    ];
    let ly = y + 74;
    for (const [head, body] of lines) {
      if (head) text(head, x + 28, ly, 15, GOLD, 'left', 700);
      if (body) text(body, x + 28 + (head ? 118 : 0), ly, 14.5, INK, 'left', 400);
      ly += head === '' && body === '' ? 14 : 30;
    }
    text('Click anywhere to close', viewW / 2, y + h - 24, 13, MUTED);
  }

  function starRow(x, y, stars, size) {
    ctx.font = `${size}px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < stars ? GOLD : 'rgba(140,155,168,0.45)';
      ctx.fillText(i < stars ? '★' : '☆', x + (i - 1) * size * 1.15, y);
    }
  }

  function drawSelect(view, now) {
    drawHarborBackdrop(now, 0.35);
    text('CHOOSE YOUR NIGHT', viewW / 2, 52, 30, '#f3e9d2', 'center', 700, SERIF_FONT);
    text('Eighteen nights of fog. Light the beacons on each night to sail home.', viewW / 2, 86, 14, MUTED);
    const cols = 4;
    const rows = 5;
    const gap = 14;
    const cardW = Math.min(215, (viewW - 60 - gap * (cols - 1)) / cols);
    const cardH = Math.min(118, (viewH - 230) / rows);
    const gridW = cols * cardW + (cols - 1) * gap;
    const gridH = rows * cardH + (rows - 1) * gap;
    const ox = (viewW - gridW) / 2;
    const oy = 112;
    for (let i = 0; i < 18; i++) {
      const cx = ox + (i % cols) * (cardW + gap);
      const cy = oy + Math.floor(i / cols) * (cardH + gap);
      buttons.push({ id: `level:${i}`, x: cx, y: cy, w: cardW, h: cardH });
      roundRect(cx, cy, cardW, cardH, 12);
      ctx.fillStyle = 'rgba(13, 24, 35, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(157,179,193,0.4)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      text(`Night ${i + 1}`, cx + 16, cy + 24, 12, MUTED, 'left', 600);
      text(view.levelNames[i], cx + cardW / 2, cy + cardH * 0.42, 19, INK, 'center', 700);
      text(view.levelNamesEn[i], cx + cardW / 2, cy + cardH * 0.42 + 24, 10.5, MUTED, 'center', 500);
      starRow(cx + cardW / 2, cy + cardH - 26, view.progress.stars[i] ?? 0, 17);
    }
    button('back-title', 'Back to Title', viewW / 2 - 80, oy + gridH + 18, 160, 40);
  }

  function drawScene(view, now) {
    const state = view.state;
    const level = state.level;
    const rect = mazeRect(level);
    const c = rect.cell;
    const X = (cx) => rect.ox + cx * c;
    const Y = (cy) => rect.oy + cy * c;
    const reduceFlicker = view.settings.reduceFlicker;

    // Backdrop behind the maze board (kept dark so the board fills the frame).
    drawHarborBackdrop(now, 0.52);

    // Trauma shake: decays with stepFx; never under Reduce Flicker.
    const shakeAmt = reduceFlicker || view.screen !== 'play' ? 0 : trauma * trauma * 14;
    const shX = shakeAmt ? (Math.random() * 2 - 1) * shakeAmt : 0;
    const shY = shakeAmt ? (Math.random() * 2 - 1) * shakeAmt : 0;
    ctx.save();
    ctx.translate(shX, shY);

    const layer = buildStaticLayer(level, rect);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(layer, rect.ox, rect.oy, rect.wpx, rect.hpx);
    // Board frame.
    ctx.strokeStyle = 'rgba(232,179,75,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(rect.ox - 1, rect.oy - 1, rect.wpx + 2, rect.hpx + 2);

    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.ox, rect.oy, rect.wpx, rect.hpx);
    ctx.clip();

    // Glowing travelled trail.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let y = 0; y < level.h; y++) {
      for (let x = 0; x < level.w; x++) {
        const i = y * level.w + x;
        const tr = state.trail[i];
        if (tr < 0.04) continue;
        ctx.fillStyle = `rgba(255, 190, 90, ${0.1 * tr})`;
        ctx.fillRect(X(x), Y(y), c, c);
      }
    }
    ctx.restore();

    // Gates under everything else.
    for (const g of level.gates) drawGate(state, g, X, Y, c, now, reduceFlicker);
    drawBridge(state, X, Y, c, now);
    drawExit(state, X, Y, c, now, reduceFlicker);
    for (const b of state.beacons) drawBeacon(b.x, b.y, b.lit, X, Y, c, now, reduceFlicker);
    for (const o of state.oils) if (!o.taken) drawOilCan(o.x, o.y, X, Y, c, now);
    for (const [k, orient] of state.mirrorsPlaced) {
      const [mx, my] = k.split(',').map(Number);
      drawMirror(mx, my, orient, state.litCells.has(k), X, Y, c);
    }
    for (const wr of state.wraiths) drawWraith(wr, X, Y, c, now, reduceFlicker);
    drawBoat(state, X, Y, c, now, reduceFlicker);

    // Fog layer at cell resolution, scaled soft.
    fogCanvas.width = level.w;
    fogCanvas.height = level.h;
    const img = fogCtx.createImageData(level.w, level.h);
    for (let i = 0; i < state.fog.length; i++) {
      const f = state.fog[i];
      const a = Math.round(Math.pow(f, 1.35) * 232);
      img.data[i * 4] = 7;
      img.data[i * 4 + 1] = 13;
      img.data[i * 4 + 2] = 21;
      img.data[i * 4 + 3] = a;
    }
    fogCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(fogCanvas, rect.ox, rect.oy, rect.wpx, rect.hpx);

    // The tower is the harbor's landmark: it stays visible above the fog, lamp first.
    const lamp = drawTower(state, X, Y, c, now, reduceFlicker);

    // Beam above the fog so the sweep always reads.
    const power = state.oil > 0 ? 1 : 0.45;
    drawBeamCast(state.beamCast, lamp, X, Y, c, now, reduceFlicker, power);
    if (state.secondCast) drawBeamCast(state.secondCast, lamp, X, Y, c, now, reduceFlicker, power * 0.85);

    // Drifting mist particles.
    ctx.save();
    for (let i = 0; i < 26; i++) {
      const drift = ((now * (0.012 + hash2(i, 71) * 0.02) + hash2(i, 73)) % 1.15) - 0.07;
      const px = rect.ox + drift * rect.wpx;
      const py = rect.oy + hash2(i, 79) * rect.hpx + Math.sin(now * 0.4 + i * 2.1) * 6;
      glowCircle(px, py, c * (1.2 + hash2(i, 83) * 1.6), 'rgba(190,215,235,0.8)', 0.045);
    }
    ctx.restore();

    // Vignette.
    const vg = ctx.createRadialGradient(
      rect.ox + rect.wpx / 2, rect.oy + rect.hpx / 2, Math.min(rect.wpx, rect.hpx) * 0.45,
      rect.ox + rect.wpx / 2, rect.oy + rect.hpx / 2, Math.max(rect.wpx, rect.hpx) * 0.75,
    );
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(2,6,10,0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(rect.ox, rect.oy, rect.wpx, rect.hpx);

    // Route dots + particles/floaters ride above the fog with the EXIT marker.
    drawRouteDots(state, X, Y, c, now, reduceFlicker);
    drawFx(X, Y, c, reduceFlicker);

    // EXIT marker sits on top of fog/mist/vignette: always findable, even unexplored.
    drawExitMarker(state, X, Y, c, now, reduceFlicker, rect);
    ctx.restore();
    ctx.restore(); // trauma shake frame

    // Last-10% urgency: breathing amber/red edge glow (static frame when reduced flicker is on).
    {
      const limit = level.timeLimit ?? level.par * 2.5;
      const urgent = state.oil <= 10 || state.time >= limit * 0.9;
      if (urgent && view.screen === 'play') {
        if (reduceFlicker) {
          ctx.strokeStyle = 'rgba(255,150,70,0.9)';
          ctx.lineWidth = 6;
          ctx.strokeRect(3, 3, viewW - 6, viewH - 6);
        } else {
          const pulse = 0.5 + 0.5 * Math.sin(now * 5.2);
          const eg = ctx.createRadialGradient(viewW / 2, viewH / 2, Math.min(viewW, viewH) * 0.42, viewW / 2, viewH / 2, Math.max(viewW, viewH) * 0.72);
          eg.addColorStop(0, 'rgba(255,80,40,0)');
          eg.addColorStop(1, `rgba(255,${90 + Math.round(60 * pulse)},40,${0.16 + 0.2 * pulse})`);
          ctx.fillStyle = eg;
          ctx.fillRect(0, 0, viewW, viewH);
        }
      }
    }
    drawHUD(view, rect, c, now);
    if (view.screen === 'play') drawBottomBanner(view);
    drawMinimap(view, rect);
    if (view.touchMode && view.screen === 'play') drawTouchControls(view);
    if (state.hintTimer > 0 && view.screen === 'play') {
      drawToast(level.hint, rect.ox + rect.wpx / 2, viewH - BANNER_H - 24);
    }
    if (view.message) drawToast(view.message, rect.ox + rect.wpx / 2, rect.oy + 30);
  }

  function drawToast(message, cx, cy) {
    ctx.font = `600 14.5px ${UI_FONT}`;
    const w = Math.min(viewW - 30, ctx.measureText(message).width + 36);
    roundRect(cx - w / 2, cy - 17, w, 34, 17);
    ctx.fillStyle = 'rgba(9, 17, 25, 0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,179,75,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    text(message, cx, cy + 1, 14.5, '#f0dfb8');
  }

  function drawHUD(view, rect, c, now) {
    const state = view.state;
    const level = state.level;
    ctx.fillStyle = 'rgba(7, 13, 20, 0.95)';
    ctx.fillRect(0, 0, viewW, HUD_H);
    ctx.fillStyle = 'rgba(232,179,75,0.35)';
    ctx.fillRect(0, HUD_H, viewW, 2);
    const urgentHud = state.oil <= 10 || state.time >= (level.timeLimit ?? level.par * 2.5) * 0.9;
    const compact = viewW < 980;
    // Night label.
    text(`NIGHT ${level.id + 1}/18`, 14, 20, 12, GOLD, 'left', 800);
    if (!compact) text(level.en ?? level.name, 14, 44, 16, INK, 'left', 700);
    // Oil: bar + big percent.
    const gx = compact ? 130 : 250;
    const gy = 24;
    const gw = compact ? 90 : 140;
    text('OIL', gx, 20, 11, MUTED, 'left', 700);
    roundRect(gx, gy, gw, 16, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fill();
    const low = state.oil < 25;
    const grad = ctx.createLinearGradient(gx, 0, gx + gw, 0);
    if (low) { grad.addColorStop(0, '#ff7a4d'); grad.addColorStop(1, '#ffb04d'); }
    else { grad.addColorStop(0, '#c98f2e'); grad.addColorStop(1, '#ffd98a'); }
    if (state.oil > 0.5) {
      roundRect(gx, gy, Math.max(10, (gw * state.oil) / 100), 16, 8);
      ctx.fillStyle = grad;
      ctx.fill();
    }
    text(`${Math.round(state.oil)}%`, gx + gw + 10, 33, 21, low ? '#ff9a5c' : INK, 'left', 800);
    if (state.beamFrozen > 0) {
      text(`HELD ${state.beamFrozen.toFixed(1)}s`, gx + gw + 74, 33, 15, '#bfe8ff', 'left', 800);
    }
    // Big-number stats: TIME / STEPS / BEACONS (+ checklist dots) / CHART %.
    let hx = gx + gw + (state.beamFrozen > 0 ? 190 : 118);
    const stat = (label, value, color, w) => {
      text(label, hx, 15, 10.5, MUTED, 'left', 700);
      text(value, hx, 39, 23, color, 'left', 800);
      hx += w;
    };
    stat('TIME', formatTime(state.time), urgentHud ? '#ff9a5c' : INK, compact ? 86 : 104);
    stat('STEPS', String(state.steps), INK, compact ? 76 : 92);
    const litCount = state.beacons.filter((b) => b.lit).length;
    stat('BEACONS', `${litCount}/${state.beacons.length}`, litCount === state.beacons.length ? GOLD : INK, compact ? 86 : 104);
    // Beacon checklist dots under the count.
    const dotY = 58;
    state.beacons.forEach((b, i) => {
      ctx.fillStyle = b.lit ? GOLD : 'rgba(157,179,193,0.4)';
      ctx.beginPath();
      ctx.arc(hx - (compact ? 86 : 104) + 6 + i * 16, dotY, 3.6, 0, Math.PI * 2);
      ctx.fill();
    });
    const chartPct = Math.round(coverageOf(state) * 100);
    stat('CHART', `${chartPct}%`, INK, compact ? 80 : 96);
    if (!compact && level.mirrors > 0) stat('MIRRORS', `×${state.mirrorsCarried}`, INK, 92);
    // Pause and mute buttons at the right edge.
    button('pause-btn', '❚❚', viewW - 124, 14, 40, 36);
    button('mute-btn', view.settings.muted ? 'SFX Off' : 'SFX On', viewW - 78, 14, 70, 36);
    void rect;
    void c;
    void now;
  }

  function mechanismLine(state) {
    const level = state.level;
    if (state.beamFrozen > 0) return `BEAM HELD ${state.beamFrozen.toFixed(1)}s`;
    if (state.exitActive) return 'EXIT BUOY AWAKE — SAIL HOME';
    if (level.dualBeam) return 'TWIN BEAMS 90° APART — MIRRORS BEND BOTH';
    if (level.bridge) return 'FERRY RIDES THE CHANNEL — STEP ABOARD';
    if (level.gates.length > 0) return 'TIDE GATE RING COUNTS DOWN TO THE SWING';
    if (level.wraithSpawns.length > 0) return 'BEAM TURNS WRAITHS TO STONE';
    if (level.mirrors > 0) return 'MIRROR BENDS THE BEAM 90° INTO DEAD ENDS';
    return 'LANTERN LIGHT BURNS THE FOG BACK';
  }

  function drawBottomBanner(view) {
    const state = view.state;
    const y = viewH - BANNER_H;
    const grad = ctx.createLinearGradient(0, y, 0, viewH);
    grad.addColorStop(0, '#e08a2e');
    grad.addColorStop(1, '#b45a1b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, viewW, BANNER_H);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(0, y, viewW, 2);
    const info = routeInfo(state);
    const chartPct = Math.round(coverageOf(state) * 100);
    let main;
    if (state.exitActive) {
      main = `EXIT ${info.distExit ?? '—'} STEPS HOME · CHARTED ${chartPct}%`;
    } else if (info.distBeacon !== null && info.distBeacon !== undefined) {
      main = `NEXT BEACON ${info.distBeacon} STEPS ${info.arrow} · EXIT ${info.distExit ?? '—'} STEPS · CHARTED ${chartPct}%`;
    } else {
      main = `CHARTED ${chartPct}% · ${mechanismLine(state)}`;
    }
    const size = viewW < 900 ? 15 : 19;
    ctx.font = `800 ${size}px ${UI_FONT}`;
    const tw = ctx.measureText(main).width;
    const mech = mechanismLine(state);
    ctx.font = `700 ${Math.max(12, size - 4)}px ${UI_FONT}`;
    const mw = ctx.measureText(mech).width;
    const total = tw + (state.exitActive ? 0 : mw + 22);
    let cx = (viewW - total) / 2;
    text(main, cx, y + BANNER_H / 2 + 1, size, '#fff6e0', 'left', 800);
    cx += tw;
    if (!state.exitActive) {
      text('·', cx + 11, y + BANNER_H / 2 + 1, size, '#ffe2b0', 'center', 800);
      text(mech, cx + 22, y + BANNER_H / 2 + 1, Math.max(12, size - 4), '#ffe9c4', 'left', 700);
    }
  }

  function drawMinimap(view, rect) {
    const state = view.state;
    const level = state.level;
    const cell = Math.max(4, Math.min(11, 176 / Math.max(level.w, level.h)));
    const mw = cell * level.w;
    const mh = cell * level.h;
    const mx = viewW - mw - 14;
    const my = HUD_H + 10;
    roundRect(mx - 8, my - 8, mw + 16, mh + 40, 8);
    ctx.fillStyle = 'rgba(7, 13, 20, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(157,179,193,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let y = 0; y < level.h; y++) {
      for (let x = 0; x < level.w; x++) {
        const i = y * level.w + x;
        if (!state.explored[i]) continue;
        const ch = level.rows[y][x];
        const fogDim = 1 - state.fog[i] * 0.55;
        ctx.fillStyle = ch === '#' || ch === 'T' ? `rgba(70,88,104,${fogDim})` : `rgba(111,150,172,${fogDim})`;
        ctx.fillRect(mx + x * cell, my + y * cell, cell - 0.5, cell - 0.5);
      }
    }
    // Tower, beacons, exit.
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(mx + (level.tower.x + 0.5) * cell, my + (level.tower.y + 0.5) * cell, Math.max(2, cell * 0.4), 0, Math.PI * 2);
    ctx.fill();
    for (const b of state.beacons) {
      ctx.fillStyle = b.lit ? GOLD : 'rgba(200,215,225,0.8)';
      ctx.beginPath();
      ctx.arc(mx + (b.x + 0.5) * cell, my + (b.y + 0.5) * cell, Math.max(1.8, cell * 0.34), 0, Math.PI * 2);
      ctx.fill();
    }
    const ex = mx + (level.exit.x + 0.5) * cell;
    const ey = my + (level.exit.y + 0.5) * cell;
    // Exit is charted from the start: a large diamond (distinct from the round player dot)
    // with a dark outline so it reads even on unexplored minimap background.
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(Math.PI / 4);
    const s = Math.max(4.5, cell * 0.95);
    ctx.fillStyle = state.exitActive ? GOLD : '#eef6fb';
    ctx.strokeStyle = state.exitActive ? '#7a5a12' : '#10202e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.rect(-s / 2, -s / 2, s, s);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = state.exitActive ? 'rgba(255,214,120,0.95)' : 'rgba(220,235,245,0.75)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(4, cell * 0.85), 0, Math.PI * 2);
    ctx.stroke();
    // Player.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mx + state.player.x * cell, my + state.player.y * cell, Math.max(2, cell * 0.36), 0, Math.PI * 2);
    ctx.fill();
    // Charted percentage, big enough to read at thumbnail size.
    const chartPct = Math.round(coverageOf(state) * 100);
    text(`CHARTED ${chartPct}%`, mx + mw / 2, my + mh + 20, 15, GOLD, 'center', 800);
  }

  function drawTouchControls(view) {
    const joy = view.joystick;
    if (joy && joy.active) {
      ctx.strokeStyle = 'rgba(220,235,245,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(joy.ox, joy.oy, 46, 0, Math.PI * 2);
      ctx.stroke();
      const dx = joy.x - joy.ox;
      const dy = joy.y - joy.oy;
      const len = Math.hypot(dx, dy) || 1;
      const cl = Math.min(len, 40);
      ctx.fillStyle = 'rgba(255,217,138,0.75)';
      ctx.beginPath();
      ctx.arc(joy.ox + (dx / len) * cl, joy.oy + (dy / len) * cl, 20, 0, Math.PI * 2);
      ctx.fill();
    }
    const r = 32;
    const bx = viewW - r - 18;
    const by = viewH - r - 22;
    const defs = [
      ['touch-freeze', 'Hold', bx - (r * 2 + 16), by],
      ['touch-place', 'Mirror', bx, by - (r * 2 + 16)],
      ['touch-rotate', 'Turn', bx, by],
    ];
    for (const [id, label, cx, cy] of defs) {
      buttons.push({ id, x: cx - r, y: cy - r, w: r * 2, h: r * 2, circle: true, cx, cy, r });
      ctx.fillStyle = 'rgba(13, 24, 35, 0.72)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,179,75,0.65)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      text(label, cx, cy, 15, '#f0dfb8');
    }
  }

  function drawPause(view, now) {
    ctx.fillStyle = 'rgba(4, 9, 15, 0.66)';
    ctx.fillRect(0, 0, viewW, viewH);
    const w = Math.min(380, viewW - 40);
    const h = 380;
    const x = (viewW - w) / 2;
    const y = (viewH - h) / 2;
    roundRect(x, y, w, h, 16);
    ctx.fillStyle = PANEL;
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,179,75,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text('PAUSED', viewW / 2, y + 44, 26, '#f3e9d2', 'center', 700, SERIF_FONT);
    text(`Night ${view.state.level.id + 1}: ${view.state.level.en ?? view.state.level.name}`, viewW / 2, y + 78, 14, MUTED);
    const bw = 220;
    const bx = viewW / 2 - bw / 2;
    button('resume', 'Resume Sailing', bx, y + 108, bw, 44, true);
    button('restart', 'Restart Night', bx, y + 164, bw, 42);
    button('quit-title', 'Back to Title', bx, y + 218, bw, 42);
    drawToggleRow(viewW / 2 - 231, y + 282, view.settings);
    text('Esc / P to resume', viewW / 2, y + h - 22, 12.5, MUTED);
    void now;
  }

  function drawClear(view, now) {
    ctx.fillStyle = 'rgba(4, 9, 15, 0.62)';
    ctx.fillRect(0, 0, viewW, viewH);
    const stats = view.state.winStats;
    if (!stats) return;
    const w = Math.min(440, viewW - 40);
    const h = 478;
    const x = (viewW - w) / 2;
    const y = (viewH - h) / 2;
    roundRect(x, y, w, h, 16);
    ctx.fillStyle = PANEL;
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,179,75,0.75)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // Victory ribbon across the panel top.
    ctx.save();
    roundRect(x + 10, y + 10, w - 20, 52, 10);
    ctx.clip();
    const ribbon = ctx.createLinearGradient(x, y, x, y + 62);
    ribbon.addColorStop(0, '#e08a2e');
    ribbon.addColorStop(1, '#b45a1b');
    ctx.fillStyle = ribbon;
    ctx.fillRect(x + 10, y + 10, w - 20, 52);
    ctx.restore();
    text('NIGHT COMPLETE', viewW / 2, y + 37, 27, '#fff6e0', 'center', 800, SERIF_FONT);
    text(`Night ${view.state.level.id + 1}: ${view.state.level.en ?? view.state.level.name}`, viewW / 2, y + 82, 15, MUTED);
    // Stars pop in sequence.
    const elapsed = Math.max(0, now - (view.clearAt ?? now));
    for (let i = 0; i < 3; i++) {
      const earned = i < stats.stars;
      const tIn = Math.max(0, Math.min(1, (elapsed - 0.25 - i * 0.22) / 0.3));
      const scale = earned ? 0.4 + 0.6 * (1 - (1 - tIn) * (1 - tIn)) : 1;
      ctx.save();
      ctx.translate(viewW / 2 + (i - 1) * 56, y + 132);
      ctx.scale(scale, scale);
      ctx.font = `44px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = earned ? GOLD : 'rgba(140,155,168,0.4)';
      ctx.fillText(earned ? '★' : '☆', 0, 0);
      ctx.restore();
    }
    const rows = [
      ['Time', formatTime(stats.time)],
      ['Steps', String(stats.steps)],
      ['Oil Left', `${Math.round(stats.oil)}%`],
      ['Wake Charted', `${Math.round(stats.coverage * 100)}%`],
    ];
    let ry = y + 186;
    for (const [label, value] of rows) {
      text(label, x + 54, ry, 15, MUTED, 'left', 600);
      text(value, x + w - 54, ry, 17, INK, 'right', 700);
      ry += 34;
    }
    const bw = 190;
    const bx = viewW / 2 - bw / 2;
    const hasNext = view.state.level.id < 17;
    if (hasNext) button('next', 'Next Night', bx, y + 332, bw, 44, true);
    const row2Y = hasNext ? y + 388 : y + 332;
    button('replay', 'Replay', bx - 102, row2Y, bw, 44, !hasNext);
    button('to-select', 'Choose Night', bx + 102, row2Y, bw, 44, !hasNext);
    if (!hasNext) text('The storm has passed; Fog Harbor burns bright again.', viewW / 2, y + 404, 13, MUTED);
  }

  function drawLost(view, now) {
    ctx.fillStyle = 'rgba(10, 6, 4, 0.72)';
    ctx.fillRect(0, 0, viewW, viewH);
    const state = view.state;
    const w = Math.min(440, viewW - 40);
    const h = 420;
    const x = (viewW - w) / 2;
    const y = (viewH - h) / 2;
    roundRect(x, y, w, h, 16);
    ctx.fillStyle = PANEL;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,140,90,0.75)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.save();
    roundRect(x + 10, y + 10, w - 20, 52, 10);
    ctx.clip();
    const ribbon = ctx.createLinearGradient(x, y, x, y + 62);
    ribbon.addColorStop(0, '#c2543a');
    ribbon.addColorStop(1, '#8a3220');
    ctx.fillStyle = ribbon;
    ctx.fillRect(x + 10, y + 10, w - 20, 52);
    ctx.restore();
    text('THE STORM BREAKS', viewW / 2, y + 37, 26, '#ffe9dc', 'center', 800, SERIF_FONT);
    text(`Night ${state.level.id + 1}: ${state.level.en ?? state.level.name} — lost to the fog.`, viewW / 2, y + 84, 15, MUTED);
    const litCount = state.beacons.filter((b) => b.lit).length;
    const rows = [
      ['Time Survived', formatTime(state.time)],
      ['Steps', String(state.steps)],
      ['Beacons Lit', `${litCount}/${state.beacons.length}`],
      ['Wake Charted', `${Math.round(coverageOf(state) * 100)}%`],
    ];
    let ry = y + 132;
    for (const [label, value] of rows) {
      text(label, x + 54, ry, 15, MUTED, 'left', 600);
      text(value, x + w - 54, ry, 17, INK, 'right', 700);
      ry += 34;
    }
    text('The harbor keeps its secrets tonight. Sail the same night again.', viewW / 2, y + 284, 13.5, '#c7d6df');
    const bw = 200;
    const bx = viewW / 2 - bw / 2;
    button('restart', 'Retry This Night', bx, y + 306, bw, 46, true);
    button('to-select', 'Choose Night', bx, y + 362, bw, 42);
    void now;
  }

  function hitTest(x, y) {
    for (let i = buttons.length - 1; i >= 0; i--) {
      const b = buttons[i];
      if (b.circle) {
        if (Math.hypot(x - b.cx, y - b.cy) <= b.r + 6) return b.id;
      } else if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        return b.id;
      }
    }
    return null;
  }

  function draw(view) {
    buttons = [];
    const now = view.now;
    const dt = lastNow ? Math.min(0.05, Math.max(0, now - lastNow)) : 0;
    lastNow = now;
    stepFx(dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    if (view.screen === 'title') drawTitle(view, now);
    else if (view.screen === 'select') drawSelect(view, now);
    else {
      drawScene(view, now);
      if (view.screen === 'pause') drawPause(view, now);
      else if (view.screen === 'clear') drawClear(view, now);
      else if (view.screen === 'lost') drawLost(view, now);
    }
  }

  return { draw, hitTest, resize, spawnFx, get buttons() { return buttons; } };
}
