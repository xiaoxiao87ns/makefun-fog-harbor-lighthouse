// Shared visual theme: one palette, one type pairing, one layout rhythm.
// Renderers import from here so a color or spacing change lands everywhere at once.
// Design intent: deep-water darks, pale masonry tops, and exactly one saturated
// focus at a time (gold beam / beacon / route), with red reserved for danger.
export const PALETTE = {
  gold: '#e8b34b',
  warm: '#ffd98a',
  ink: '#eef4f8',
  muted: '#a8bfce',
  panel: 'rgba(8, 16, 24, 0.92)',
  danger: '#ff5a3c',
  teal: '#5eead4',
  // Maze masonry: floors stay dark water-slate so pale wall tops read as the maze.
  waterDeep: '#122334',
  water: '#1a324a',
  floorSlab: '#23405c',
  floorSheen: 'rgba(190, 220, 240, 0.10)',
  wallSide: '#33434f',
  wallTop: '#7e97ac',
  wallRim: '#b3c9da',
  wallShadow: 'rgba(2, 8, 14, 0.45)',
};

export const UI_FONT = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
export const SERIF_FONT = 'Georgia, "Times New Roman", serif';

// Vertical layout rhythm (px): HUD, mechanism strip, board, tool banner, count strip.
export const LAYOUT = { hudH: 58, stripH: 32, bannerH: 46, countH: 30 };

// Ease-out-back for pops (floaters, stars, banner): overshoots, then settles at 1.
export function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const u = Math.min(1, Math.max(0, t)) - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}
export const easeOutCubic = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

// ---- Floor themes: one palette + one landmark entity per floor ----
// Luminance structure never changes (dark water, mid slab, pale wall top) so the
// maze stays readable and the gold EXIT/beam focus survives; only hue rotates.
// accent = trim/landmark color, chart = minimap + Atlas thumbnail wall color.
export const FLOOR_THEMES = [
  { name: 'First Crossing', landmark: 'arch', accent: '#7fb2d9', water: '#1a324a', waterDeep: '#122334', floorSlab: '#23405c', wallSide: '#33434f', wallTop: '#7e97ac', wallRim: '#b3c9da', moss: 'rgba(63,107,79,0.5)', chart: 'rgba(126,151,172,0.85)' },
  { name: 'Keeper Tools', landmark: 'anchor', accent: '#d9a441', water: '#24302c', waterDeep: '#16211d', floorSlab: '#2f4038', wallSide: '#3d4238', wallTop: '#97a184', wallRim: '#c6cdb0', moss: 'rgba(96,110,58,0.5)', chart: 'rgba(151,161,132,0.85)' },
  { name: 'Current Channels', landmark: 'mill', accent: '#5eead4', water: '#123a3d', waterDeep: '#0b272c', floorSlab: '#1c4a4c', wallSide: '#2c4a4a', wallTop: '#7fa8a4', wallRim: '#b7d8d2', moss: 'rgba(45,120,105,0.5)', chart: 'rgba(127,168,164,0.85)' },
  { name: 'Whirlpool Reach', landmark: 'spiral', accent: '#a78bfa', water: '#232248', waterDeep: '#161433', floorSlab: '#2f2c5c', wallSide: '#3a3860', wallTop: '#8d8fc0', wallRim: '#c2c4e8', moss: 'rgba(84,72,140,0.5)', chart: 'rgba(141,143,192,0.85)' },
  { name: 'Brazier Isles', landmark: 'brazier', accent: '#fb923c', water: '#33231d', waterDeep: '#211511', floorSlab: '#463026', wallSide: '#4a3a32', wallTop: '#a68a76', wallRim: '#d8bfa4', moss: 'rgba(130,84,50,0.5)', chart: 'rgba(166,138,118,0.85)' },
  { name: 'Crow Storm', landmark: 'crow', accent: '#a3c585', water: '#1d2b26', waterDeep: '#121d19', floorSlab: '#2a3d34', wallSide: '#37423c', wallTop: '#8fa398', wallRim: '#c3d2c6', moss: 'rgba(70,105,72,0.5)', chart: 'rgba(143,163,152,0.85)' },
  { name: 'Prism Deep', landmark: 'crystal', accent: '#67e8f9', water: '#1e2a4a', waterDeep: '#131c33', floorSlab: '#2a3a63', wallSide: '#3c4470', wallTop: '#93a3d4', wallRim: '#c7d2f2', moss: 'rgba(72,96,150,0.5)', chart: 'rgba(147,163,212,0.85)' },
  { name: 'The Hundredfold Dawn', landmark: 'dawn', accent: '#fbbf24', water: '#3a2a33', waterDeep: '#271b22', floorSlab: '#4d3742', wallSide: '#54404a', wallTop: '#b5989a', wallRim: '#e3c8bd', moss: 'rgba(140,92,84,0.5)', chart: 'rgba(181,152,154,0.85)' },
];

// Campaign ids map to floors by night range; generated harbors (Daily / Endless /
// Time Attack, id >= 100) take the floor of the deepest mechanism they contain,
// so an Endless depth with key+chain reads as the dawn floor it plays like.
const FLOOR_RANGES = [[0, 17], [18, 35], [36, 51], [52, 67], [68, 83], [84, 99], [100, 115], [116, 123]];
export function floorIndexForLevel(level) {
  if (!level) return 0;
  // Campaign levels are named "Night N: ..." (generated harbors reuse id space).
  if (/^Night \d+:/.test(level.name ?? '') && level.id >= 0 && level.id <= 123) {
    const i = FLOOR_RANGES.findIndex(([a, b]) => level.id >= a && level.id <= b);
    if (i >= 0) return i;
  }
  if (level.chainGates?.length) return 7;
  if (level.crystals?.length) return 6;
  if (level.crowSpawns?.length) return 5;
  if (level.braziers?.length) return 4;
  if (level.whirlpools?.length) return 3;
  if (level.currents?.length) return 2;
  if (level.flarePickups?.length || level.anchorPickups?.length) return 1;
  return 0;
}
export function floorThemeForLevel(level) {
  return FLOOR_THEMES[floorIndexForLevel(level)];
}
