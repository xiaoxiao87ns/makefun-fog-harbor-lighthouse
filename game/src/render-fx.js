// Juice layer: impact particles, shockwave rings, floating labels and the
// trauma-shake value, all suppressed under Reduce Flicker.
import { UI_FONT, easeOutBack, easeOutCubic } from './theme.js';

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
  flare: { n: 40, color: '255,120,70', trauma: 0.3, label: 'FLARE AWAY!', labelColor: '#ffb08a' },
  anchor: { n: 24, color: '110,230,210', trauma: 0.16, label: 'ANCHOR WARD!', labelColor: '#a8f0e2' },
  flarePickup: { n: 16, color: '255,120,70', trauma: 0.1, label: '+1 FLARE (F)', labelColor: '#ffb08a' },
  anchorPickup: { n: 16, color: '110,230,210', trauma: 0.1, label: '+1 ANCHOR (G)', labelColor: '#a8f0e2' },
  compass: { n: 30, color: '255,214,120', trauma: 0.2, label: 'COMPASS! +150', labelColor: '#ffe29a' },
  lose: { n: 24, color: '255,110,80', trauma: 0.45, label: 'THE STORM BREAKS', labelColor: '#ffab8a' },
  brazier: { n: 22, color: '255,170,80', trauma: 0.14, label: 'BRAZIER LIT!', labelColor: '#ffcf8a' },
  crow: { n: 26, color: '200,210,225', trauma: 0.42, label: 'CROW STRIKE! -10 OIL', labelColor: '#ffb08a' },
  key: { n: 24, color: '255,214,120', trauma: 0.16, label: 'BRASS KEY!', labelColor: '#ffe29a' },
  chain: { n: 30, color: '255,214,120', trauma: 0.24, label: 'CHAIN GATE OPEN!', labelColor: '#ffe29a' },
};

export function spawnFx(R, fx, reduceFlicker) {
  const style = FX_STYLE[fx.kind];
  if (!style) return;
  if (!reduceFlicker) R.trauma = Math.min(1, R.trauma + style.trauma);
  if (reduceFlicker) {
    // Calm mode: a single soft ring label, no shake, no particle spray.
    R.floaters.push({ x: fx.x, y: fx.y, label: style.label, color: style.labelColor, age: 0, calm: true });
    return;
  }
  R.rings.push({ x: fx.x, y: fx.y, age: 0, life: 0.55, color: style.color, big: style.trauma >= 0.28 });
  if (R.rings.length > 24) R.rings.shift();
  for (let i = 0; i < style.n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.6 + Math.random() * 2.4;
    R.particles.push({
      x: fx.x, y: fx.y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6,
      age: 0, life: 0.55 + Math.random() * 0.6,
      color: style.color, size: 0.05 + Math.random() * 0.09,
      spark: i % 3 === 0, // every third particle is a velocity streak, not a dot
    });
  }
  if (R.particles.length > 420) R.particles.splice(0, R.particles.length - 420);
  R.floaters.push({ x: fx.x, y: fx.y, label: style.label, color: style.labelColor, age: 0, calm: false });
}

export function stepFx(R, dt) {
  R.trauma = Math.max(0, R.trauma - dt * 1.6);
  for (const pt of R.particles) {
    pt.age += dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 2.2 * dt;
    pt.vx *= 1 - dt * 1.4;
  }
  R.particles = R.particles.filter((pt) => pt.age < pt.life);
  for (const r of R.rings) r.age += dt;
  R.rings = R.rings.filter((r) => r.age < r.life);
  for (const fl of R.floaters) fl.age += dt;
  R.floaters = R.floaters.filter((fl) => fl.age < (fl.calm ? 1.6 : 1.15));
}

export function drawFx(R, X, Y, c, reduceFlicker) {
  for (const r of R.rings) {
    const t = easeOutCubic(r.age / r.life);
    R.ctx.strokeStyle = `rgba(${r.color},${0.75 * (1 - t)})`;
    R.ctx.lineWidth = Math.max(1.2, c * 0.09 * (1 - t));
    R.ctx.beginPath();
    R.ctx.arc(X(r.x), Y(r.y), c * (0.25 + t * (r.big ? 1.9 : 1.1)), 0, Math.PI * 2);
    R.ctx.stroke();
  }
  for (const pt of R.particles) {
    const t = 1 - pt.age / pt.life;
    if (pt.spark) {
      R.ctx.strokeStyle = `rgba(${pt.color},${0.9 * t})`;
      R.ctx.lineWidth = Math.max(1.2, pt.size * c * 0.7);
      R.ctx.lineCap = 'round';
      R.ctx.beginPath();
      R.ctx.moveTo(X(pt.x - pt.vx * 0.07), Y(pt.y - pt.vy * 0.07));
      R.ctx.lineTo(X(pt.x), Y(pt.y));
      R.ctx.stroke();
      continue;
    }
    R.ctx.fillStyle = `rgba(${pt.color},${0.85 * t})`;
    R.ctx.beginPath();
    R.ctx.arc(X(pt.x), Y(pt.y), Math.max(1, pt.size * c * t), 0, Math.PI * 2);
    R.ctx.fill();
  }
  for (const fl of R.floaters) {
    const t = fl.calm ? Math.min(1, fl.age / 1.6) : fl.age / 1.15;
    const rise = fl.calm ? 0 : t * 0.9;
    const alpha = fl.calm ? 0.9 : Math.min(1, (1 - t) * 1.6);
    R.ctx.save();
    R.ctx.globalAlpha = alpha;
    const pop = fl.calm ? 1 : Math.max(0.2, easeOutBack(Math.min(1, fl.age / 0.22)));
    R.ctx.font = `800 ${Math.max(13, c * 0.46) * pop}px ${UI_FONT}`;
    R.ctx.textAlign = 'center';
    R.ctx.textBaseline = 'middle';
    R.ctx.shadowColor = 'rgba(0,0,0,0.8)';
    R.ctx.shadowBlur = 4;
    R.ctx.fillStyle = fl.color;
    R.ctx.fillText(fl.label, X(fl.x), Y(fl.y - 0.55 - rise));
    R.ctx.restore();
  }
  void reduceFlicker;
}
