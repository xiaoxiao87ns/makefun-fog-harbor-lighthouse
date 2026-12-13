// Procedural hand-painted art layer: paper grain, watercolor washes and skeletal
// pose rigs, all generated at runtime (no image files, fully offline, ~0 bytes shipped).
// Design intent (huashu_design / design_aesthetics): one calm deep-water palette with a
// single saturated gold focus; texture comes from pigment pooling and paper fiber, not
// from extra colors. Animation intent (game_feel / impeccable animate): every moving
// subject is a small bone chain with lagged secondary motion (sail belly after hull roll,
// pennant segments after mast flex, wraith hem after drift, crow forearm after shoulder),
// eased with summed sines at unrelated rates so motion never buzzes or loops visibly.
// Reduce Flicker collapses every pose to its rest value.

// Deterministic PRNG so the painted texture is identical on every load / screenshot.
function artRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let paperTile = null;

// One 256px tile of cold-press paper: fiber strokes, pigment speckle, soft blotches.
// Cached; tiled as a pattern at very low alpha so it reads as surface, not noise.
export function getPaperTile() {
  if (paperTile) return paperTile;
  const S = 256;
  paperTile = document.createElement('canvas');
  paperTile.width = S;
  paperTile.height = S;
  const g = paperTile.getContext('2d');
  const rnd = artRng(20261213);
  g.clearRect(0, 0, S, S);
  // Watercolor blotches: irregular pooled-pigment pools with darker rims.
  for (let i = 0; i < 26; i++) {
    const cx = rnd() * S;
    const cy = rnd() * S;
    const r = 18 + rnd() * 52;
    const warm = rnd() > 0.72;
    const grad = g.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
    grad.addColorStop(0, warm ? 'rgba(232,179,75,0.05)' : 'rgba(120,170,205,0.055)');
    grad.addColorStop(0.82, warm ? 'rgba(232,179,75,0.028)' : 'rgba(120,170,205,0.03)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath();
    for (let k = 0; k <= 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      const rr = r * (0.78 + rnd() * 0.34);
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (k === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
  }
  // Paper fibers: short pale strokes at random angles.
  g.lineCap = 'round';
  for (let i = 0; i < 900; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const a = rnd() * Math.PI;
    const len = 2 + rnd() * 5;
    g.strokeStyle = rnd() > 0.5 ? 'rgba(238,244,248,0.05)' : 'rgba(4,10,16,0.06)';
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  // Pigment speckle.
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = rnd() > 0.55 ? 'rgba(238,244,248,0.045)' : 'rgba(2,8,14,0.07)';
    g.fillRect(rnd() * S, rnd() * S, 1.1, 1.1);
  }
  return paperTile;
}

// Tile the paper surface over a rect. Alpha stays low: texture, never fog.
export function drawPaperGrain(ctx, x, y, w, h, alpha = 1) {
  const tile = getPaperTile();
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = pattern;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// A few large, very soft watercolor washes that break the flat board into painted
// depth zones (cool shallows, one warm pool near the lamp side). Static-layer only.
export function drawWatercolorWashes(g, w, h, seed = 7) {
  const rnd = artRng(seed * 7919 + 13);
  const pools = [
    { x: 0.22, y: 0.3, r: 0.52, c: 'rgba(64,120,160,0.10)' },
    { x: 0.78, y: 0.66, r: 0.58, c: 'rgba(38,84,120,0.12)' },
    { x: 0.55, y: 0.18, r: 0.4, c: 'rgba(94,180,190,0.06)' },
    { x: 0.36, y: 0.82, r: 0.44, c: 'rgba(232,179,75,0.045)' },
  ];
  for (const p of pools) {
    const cx = p.x * w + (rnd() - 0.5) * w * 0.06;
    const cy = p.y * h + (rnd() - 0.5) * h * 0.06;
    const r = p.r * Math.max(w, h);
    const grad = g.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    grad.addColorStop(0, p.c);
    grad.addColorStop(0.75, p.c.replace(/[\d.]+\)$/, '0.03)'));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath();
    for (let k = 0; k <= 11; k++) {
      const a = (k / 11) * Math.PI * 2;
      const rr = r * (0.82 + rnd() * 0.3);
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr * 0.78;
      if (k === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
  }
}

// ---- skeletal pose rigs (secondary motion lags its parent bone) ----

const REST = { roll: 0, pitch: 0, bob: 0, belly: 0.35, mastFlex: 0, pennant: [0, 0, 0], keeperLean: 0, lanternSwing: 0 };

// Boat rig: hull roll -> mast flex (lagged) -> sail belly (speed + gust) -> pennant
// segments (each lags the one before). Keeper leans into the roll; lantern pendulums.
export function sailPose(now, speed, reduceFlicker) {
  if (reduceFlicker) return REST;
  const gust = 0.5 + 0.5 * Math.sin(now * 0.9 + Math.sin(now * 0.37) * 1.6);
  const roll = Math.sin(now * 2.6) * 0.045 + Math.sin(now * 1.7 + 1.2) * 0.025;
  return {
    roll,
    pitch: Math.sin(now * 2.1 + 0.6) * 0.02 + Math.min(0.05, speed * 0.01),
    bob: Math.sin(now * 2.6 + 0.4) * 0.032,
    belly: 0.3 + Math.min(0.55, speed * 0.16) + gust * 0.3,
    mastFlex: Math.sin(now * 2.6 - 0.55) * 0.05, // lags hull roll
    pennant: [0, 1, 2].map((i) => Math.sin(now * 6.5 - i * 0.85) * (0.16 + i * 0.1) * (0.5 + gust)),
    keeperLean: -roll * 0.7 + Math.sin(now * 1.3) * 0.02,
    lanternSwing: Math.sin(now * 2.9 - 0.8) * 0.16, // pendulum lags the hull
  };
}

// Wraith rig: slow breathe (scale), lateral drift, eyelid blink, hem wave phase.
// Blink is a short eyelid close every ~3.4 s, offset per wraith so they never sync.
export function wraithPose(now, seedOff, reduceFlicker) {
  if (reduceFlicker) return { breathe: 1, driftX: 0, bob: 0, lid: 0, hemPhase: 0, sleeve: 0 };
  const cycle = (now * 0.29 + seedOff * 0.37) % 1;
  const lid = cycle > 0.94 ? Math.sin(((cycle - 0.94) / 0.06) * Math.PI) : 0;
  return {
    breathe: 1 + Math.sin(now * 1.9 + seedOff) * 0.035,
    driftX: Math.sin(now * 0.8 + seedOff * 2.1) * 0.05,
    bob: Math.sin(now * 2.4 + seedOff) * 0.04,
    lid,
    hemPhase: now * 5.2 + seedOff,
    sleeve: Math.sin(now * 2.2 + seedOff - 0.7) * 0.14, // sleeves lag the drift
  };
}

// Crow rig: shoulder bone drives, forearm bone lags by ~0.5 rad (the whip that sells
// a wingbeat); tail fan counter-rotates; head bobs against the flap. Diving tucks.
export function crowPose(now, diving, reduceFlicker) {
  if (reduceFlicker) return { shoulder: diving ? 0.85 : 0.25, forearm: 0.1, tail: 0, headBob: 0 };
  const rate = diving ? 15 : 8.5;
  const phase = now * rate;
  const amp = diving ? 0.32 : 0.62;
  return {
    shoulder: (diving ? 0.72 : 0.18) + Math.sin(phase) * amp,
    forearm: Math.sin(phase - 0.55) * amp * 0.9, // lagged whip
    tail: Math.sin(phase - 0.9) * 0.14,
    headBob: Math.sin(phase - 1.2) * 0.035,
  };
}

// Beam rig: the sweep leaves a faint lagging afterglow edge and breathes in power;
// frozen (held) beams steady out instead of flickering.
export function beamPose(now, held, reduceFlicker) {
  if (reduceFlicker) return { power: 1, lagAlpha: 0, core: 1 };
  return {
    power: held ? 1.04 : 0.95 + 0.05 * Math.sin(now * 3.1 + Math.sin(now * 7.3) * 0.6),
    lagAlpha: held ? 0 : 0.1 + 0.05 * Math.sin(now * 2.2),
    core: 0.92 + 0.08 * Math.sin(now * 11.7),
  };
}

// ---- Floor landmark entities: one recognizable stone-and-accent prop per floor ----
// Drawn on wall tops in the board's static layer, on Atlas floor tabs/cards and in
// the rail floor chip, so the floor you are on reads from the picture, not a label.
// (x, y) is the center, s the half-size in px; accent is the floor theme color.
export function drawLandmark(g, kind, x, y, s, accent) {
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const stone = '#2c3944';
  const stoneLight = '#54656f';
  const outline = 'rgba(6,12,18,0.85)';
  const lw = Math.max(1.2, s * 0.09);
  if (kind === 'arch') {
    // First Crossing: twin gate pillars under a lintel, lantern hanging in the gap.
    for (const dir of [-1, 1]) {
      g.fillStyle = stone;
      g.strokeStyle = outline; g.lineWidth = lw;
      g.beginPath(); g.rect(dir * s * 0.72 - s * 0.2, -s * 0.55, s * 0.4, s * 1.35); g.fill(); g.stroke();
      g.fillStyle = stoneLight;
      g.fillRect(dir * s * 0.72 - s * 0.2, -s * 0.55, s * 0.4, s * 0.16);
    }
    g.fillStyle = stone;
    g.beginPath(); g.rect(-s * 0.98, -s * 0.92, s * 1.96, s * 0.42); g.fill(); g.stroke();
    g.fillStyle = accent;
    g.fillRect(-s * 0.98, -s * 0.92, s * 1.96, s * 0.13);
    g.strokeStyle = outline; g.lineWidth = lw * 0.8;
    g.beginPath(); g.moveTo(0, -s * 0.5); g.lineTo(0, -s * 0.18); g.stroke();
    g.fillStyle = '#ffd98a';
    g.beginPath(); g.arc(0, 0, s * 0.2, 0, Math.PI * 2); g.fill(); g.stroke();
  } else if (kind === 'anchor') {
    // Keeper Tools: the keeper's anchor on a rope ring.
    g.strokeStyle = 'rgba(190,160,110,0.8)'; g.lineWidth = lw;
    g.beginPath(); g.arc(0, -s * 0.68, s * 0.2, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = accent; g.lineWidth = Math.max(2, s * 0.17);
    g.beginPath(); g.moveTo(0, -s * 0.5); g.lineTo(0, s * 0.72); g.stroke();
    g.beginPath(); g.moveTo(-s * 0.5, -s * 0.22); g.lineTo(s * 0.5, -s * 0.22); g.stroke();
    g.beginPath(); g.arc(0, s * 0.05, s * 0.72, Math.PI * 0.18, Math.PI * 0.82); g.stroke();
    for (const dir of [-1, 1]) {
      g.fillStyle = accent;
      g.beginPath();
      g.moveTo(dir * s * 0.72, s * 0.28);
      g.lineTo(dir * s * 0.42, s * 0.34);
      g.lineTo(dir * s * 0.62, s * 0.62);
      g.closePath(); g.fill();
    }
  } else if (kind === 'mill') {
    // Current Channels: a tide-mill wheel the channels turn.
    g.strokeStyle = stoneLight; g.lineWidth = Math.max(2, s * 0.14);
    g.beginPath(); g.arc(0, 0, s * 0.78, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = accent; g.lineWidth = Math.max(1.6, s * 0.11);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      g.beginPath();
      g.moveTo(Math.cos(a) * s * 0.16, Math.sin(a) * s * 0.16);
      g.lineTo(Math.cos(a) * s * 0.78, Math.sin(a) * s * 0.78);
      g.stroke();
      const px = Math.cos(a + 0.5) * s * 0.78;
      const py = Math.sin(a + 0.5) * s * 0.78;
      g.fillStyle = accent;
      g.beginPath(); g.arc(px, py, s * 0.1, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#e8f6f2';
    g.beginPath(); g.arc(0, 0, s * 0.17, 0, Math.PI * 2); g.fill();
    g.strokeStyle = outline; g.lineWidth = lw; g.stroke();
  } else if (kind === 'spiral') {
    // Whirlpool Reach: a carved spiral stone.
    g.fillStyle = stone;
    g.strokeStyle = outline; g.lineWidth = lw;
    g.beginPath(); g.arc(0, 0, s * 0.88, 0, Math.PI * 2); g.fill(); g.stroke();
    g.strokeStyle = accent; g.lineWidth = Math.max(2, s * 0.15);
    g.beginPath();
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const a = t * Math.PI * 4.6;
      const r = s * 0.74 * t;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.stroke();
    g.fillStyle = '#efeaff';
    g.beginPath(); g.arc(0, 0, s * 0.11, 0, Math.PI * 2); g.fill();
  } else if (kind === 'brazier') {
    // Brazier Isles: a tripod fire bowl, flame always lit.
    g.strokeStyle = stoneLight; g.lineWidth = Math.max(2, s * 0.13);
    for (const dir of [-1, 0, 1]) {
      g.beginPath();
      g.moveTo(dir * s * 0.34, s * 0.34);
      g.lineTo(dir * s * 0.58, s * 0.92);
      g.stroke();
    }
    g.fillStyle = stone;
    g.strokeStyle = outline; g.lineWidth = lw;
    g.beginPath();
    g.moveTo(-s * 0.82, -s * 0.05);
    g.quadraticCurveTo(0, s * 0.62, s * 0.82, -s * 0.05);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = accent;
    g.beginPath(); g.ellipse(0, -s * 0.05, s * 0.82, s * 0.14, 0, 0, Math.PI * 2); g.fill();
    const flame = g.createLinearGradient(0, -s * 0.95, 0, -s * 0.05);
    flame.addColorStop(0, '#ffe9a8');
    flame.addColorStop(0.55, accent);
    flame.addColorStop(1, 'rgba(200,70,30,0.9)');
    g.fillStyle = flame;
    g.beginPath();
    g.moveTo(0, -s * 0.98);
    g.quadraticCurveTo(s * 0.42, -s * 0.45, s * 0.3, -s * 0.08);
    g.quadraticCurveTo(0, s * 0.08, -s * 0.3, -s * 0.08);
    g.quadraticCurveTo(-s * 0.42, -s * 0.45, 0, -s * 0.98);
    g.fill();
  } else if (kind === 'crow') {
    // Crow Storm: a perched storm crow, wings folded, eye on the beam.
    g.strokeStyle = stoneLight; g.lineWidth = Math.max(2, s * 0.12);
    g.beginPath(); g.moveTo(-s * 0.85, s * 0.78); g.quadraticCurveTo(0, s * 0.6, s * 0.85, s * 0.8); g.stroke();
    g.fillStyle = '#141c22';
    g.strokeStyle = outline; g.lineWidth = lw;
    g.beginPath(); // body + tail
    g.moveTo(-s * 0.75, s * 0.72);
    g.quadraticCurveTo(-s * 0.5, -s * 0.1, s * 0.05, -s * 0.42);
    g.quadraticCurveTo(s * 0.55, -s * 0.62, s * 0.72, -s * 0.3);
    g.quadraticCurveTo(s * 0.6, s * 0.25, s * 0.18, s * 0.55);
    g.quadraticCurveTo(-s * 0.3, s * 0.78, -s * 0.75, s * 0.72);
    g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.arc(s * 0.52, -s * 0.52, s * 0.3, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = accent; // beak
    g.beginPath();
    g.moveTo(s * 0.76, -s * 0.62); g.lineTo(s * 1.02, -s * 0.44); g.lineTo(s * 0.74, -s * 0.34);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(200,220,205,0.55)'; g.lineWidth = lw; // folded wing
    g.beginPath();
    g.moveTo(-s * 0.42, s * 0.5);
    g.quadraticCurveTo(s * 0.05, -s * 0.25, s * 0.42, -s * 0.3);
    g.stroke();
    g.fillStyle = '#ff5a3c';
    g.beginPath(); g.arc(s * 0.58, -s * 0.56, Math.max(1.4, s * 0.07), 0, Math.PI * 2); g.fill();
  } else if (kind === 'crystal') {
    // Prism Deep: a crystal cluster splitting light.
    const shards = [[-0.48, 0.55, 0.95, -0.18], [0.02, 0.85, 1.5, 0.05], [0.52, 0.5, 1.05, 0.22]];
    for (const [ox, wHalf, hgt, lean] of shards) {
      const grad = g.createLinearGradient(0, -s * hgt, 0, s * 0.8);
      grad.addColorStop(0, '#e6fbff');
      grad.addColorStop(0.5, accent);
      grad.addColorStop(1, 'rgba(70,90,190,0.9)');
      g.fillStyle = grad;
      g.strokeStyle = outline; g.lineWidth = lw;
      g.beginPath();
      g.moveTo(s * (ox - wHalf * 0.42), s * 0.8);
      g.lineTo(s * (ox + lean - wHalf * 0.2), -s * (hgt - 0.35));
      g.lineTo(s * (ox + lean), -s * hgt);
      g.lineTo(s * (ox + lean + wHalf * 0.24), -s * (hgt - 0.42));
      g.lineTo(s * (ox + wHalf * 0.42), s * 0.8);
      g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = lw * 0.8;
      g.beginPath();
      g.moveTo(s * (ox + lean), -s * hgt);
      g.lineTo(s * ox, s * 0.8);
      g.stroke();
    }
  } else if (kind === 'dawn') {
    // The Hundredfold Dawn: sun rising over the harbor gate.
    g.strokeStyle = accent; g.lineWidth = Math.max(2, s * 0.13);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      g.beginPath();
      g.moveTo(Math.cos(a) * s * 0.62, s * 0.42 + Math.sin(a) * s * 0.62);
      g.lineTo(Math.cos(a) * s * 0.92, s * 0.42 + Math.sin(a) * s * 0.92);
      g.stroke();
    }
    const sun = g.createRadialGradient(0, s * 0.42, s * 0.05, 0, s * 0.42, s * 0.58);
    sun.addColorStop(0, '#fff3c4');
    sun.addColorStop(0.7, accent);
    sun.addColorStop(1, 'rgba(240,140,60,0.95)');
    g.fillStyle = sun;
    g.beginPath(); g.arc(0, s * 0.42, s * 0.56, Math.PI, 0); g.closePath(); g.fill();
    g.strokeStyle = outline; g.lineWidth = lw; g.stroke();
    g.fillStyle = stone;
    g.beginPath(); g.rect(-s * 0.98, s * 0.42, s * 1.96, s * 0.34); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,220,150,0.8)'; g.lineWidth = lw;
    for (const dir of [-1, 1]) {
      g.beginPath();
      g.moveTo(dir * s * 0.55, s * 0.86);
      g.quadraticCurveTo(dir * s * 0.72, s * 0.78, dir * s * 0.9, s * 0.86);
      g.stroke();
    }
  }
  g.restore();
}
