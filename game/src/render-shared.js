// Shared render kit: layout geometry, text/button primitives and the render
// context (R) every painter receives. R carries the canvas ctx, viewport size,
// button hit-rects and transient FX/route caches; painters never own state.
import { LAYOUT, PALETTE, UI_FONT } from './theme.js';

export const { gold: GOLD, warm: WARM, ink: INK, muted: MUTED, panel: PANEL } = PALETTE;
export const HUD_H = LAYOUT.hudH;
export const STRIP_H = LAYOUT.stripH; // mechanism banner under the HUD: LIGHT IS YOUR MAP
export const BANNER_H = LAYOUT.bannerH; // bottom route arithmetic + tool bar
export const COUNT_H = LAYOUT.countH; // bottom count strip: 124 NIGHTS / 4 MODES / 15 MECHANISMS
export const TITLE_LINE = 'Fog Harbor Lighthouse \u2014 light is your map: 124 nights, 4 modes, 15 mechanisms';

export function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export function formatTime(seconds) {
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

// Front-row layout: the readable maze takes ~68% of the width, a dense right rail
// (~30%: harbor chart + charted %, goal, tools, legend) takes the rest, with the
// mechanism banner on top and the tool bar + count strip along the bottom.
export function layout(R) {
  const railW = R.viewW >= 980 ? Math.round(Math.min(400, Math.max(300, R.viewW * 0.3))) : 0;
  return {
    railW,
    railX: R.viewW - railW,
    mazeW: R.viewW - railW,
    top: HUD_H + STRIP_H,
    bottom: R.viewH - BANNER_H - COUNT_H,
  };
}

export function cellPxFor(R, level) {
  const L = layout(R);
  const availW = L.mazeW - 20;
  const availH = L.bottom - L.top - 12;
  // No 16px floor: on a narrow frame the whole maze must still fit, even small.
  return Math.max(4, Math.min(availW / level.w, availH / level.h));
}

export function mazeRect(R, level) {
  const L = layout(R);
  const cell = cellPxFor(R, level);
  const wpx = cell * level.w;
  const hpx = cell * level.h;
  const ox = Math.round((L.mazeW - wpx) / 2);
  const oy = Math.round(L.top + Math.max(4, (L.bottom - L.top - hpx) / 2));
  return { ox, oy, cell, wpx, hpx };
}

export function text(R, str, x, y, size, color = INK, align = 'center', weight = 600, font = UI_FONT) {
  R.ctx.font = `${weight} ${size}px ${font}`;
  R.ctx.textAlign = align;
  R.ctx.textBaseline = 'middle';
  R.ctx.fillStyle = color;
  R.ctx.fillText(str, x, y);
}

export function roundRect(R, x, y, w, h, r) {
  R.ctx.beginPath();
  R.ctx.moveTo(x + r, y);
  R.ctx.arcTo(x + w, y, x + w, y + h, r);
  R.ctx.arcTo(x + w, y + h, x, y + h, r);
  R.ctx.arcTo(x, y + h, x, y, r);
  R.ctx.arcTo(x, y, x + w, y, r);
  R.ctx.closePath();
}

export function button(R, id, label, x, y, w, h, primary = false) {
  R.buttons.push({ id, x, y, w, h });
  roundRect(R, x, y, w, h, 10);
  R.ctx.fillStyle = primary ? 'rgba(122,84,20,0.85)' : 'rgba(16,28,39,0.88)';
  R.ctx.fill();
  R.ctx.strokeStyle = primary ? GOLD : 'rgba(157,179,193,0.55)';
  R.ctx.lineWidth = primary ? 2 : 1.2;
  R.ctx.stroke();
  text(R, label, x + w / 2, y + h / 2 + 1, Math.min(17, h * 0.42), primary ? '#fff3d6' : INK);
}

export function glowCircle(R, x, y, r, color, alpha) {
  const grad = R.ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  R.ctx.globalAlpha = alpha;
  R.ctx.fillStyle = grad;
  R.ctx.beginPath();
  R.ctx.arc(x, y, r, 0, Math.PI * 2);
  R.ctx.fill();
  R.ctx.globalAlpha = 1;
}
