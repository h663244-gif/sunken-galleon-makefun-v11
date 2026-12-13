// Every tuning number and colour for Sunken Galleon, in one place. The playfield is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size. Palette: deep teal water, coral, sand and gold.
export const FIELD = { width: 1280, height: 720 };

export const MAZE_AREA = { x: 24, y: 86, width: 884, height: 610 };
export const PANEL_AREA = { x: 932, y: 86, width: 324, height: 610 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One grid step costs this much oxygen; bumping a reef wall costs more. A wrong turn costs air. */
export const OXYGEN_STEP_COST = 1;
export const OXYGEN_BUMP_COST = 2;
export const OXYGEN_BUBBLE_REFILL = 40;
export const OXYGEN_MAX = 100;
/** Slow ambient drain: 1 oxygen every OXYGEN_TICK_SECONDS of real play time. */
export const OXYGEN_TICK_SECONDS = 6;
export const SONAR_PING_COST = 3;
export const SONAR_REVEAL_RADIUS = 4;
export const EXPLORE_RADIUS = 2;

export const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
export const DIR_ORDER = ['up', 'down', 'left', 'right'];

export const LEVELS = [
  { name: 'Wreck Approach', size: 15, keys: 2, bubbles: 7, lanes: 1, pings: 3 },
  { name: 'Coral Gardens', size: 17, keys: 2, bubbles: 8, lanes: 1, pings: 3 },
  { name: 'The Sunken Hold', size: 19, keys: 3, bubbles: 9, lanes: 2, pings: 3 },
  { name: 'Captain\u2019s Quarters', size: 21, keys: 3, bubbles: 10, lanes: 2, pings: 4 },
  { name: 'Treasure Vault Reef', size: 23, keys: 4, bubbles: 11, lanes: 2, pings: 4 },
  { name: 'The Galleon Heart', size: 25, keys: 4, bubbles: 12, lanes: 3, pings: 4 },
];

export const PALETTE = {
  backdrop: '#03222b',
  waterTop: '#0b4a5c',
  waterBottom: '#04222e',
  floor: '#1d7d8a',
  floorDark: '#14616e',
  floorLine: '#0e4d59',
  wall: '#062f3a',
  wallTop: '#0e5566',
  wallCoral: '#ff7a5c',
  wallPink: '#ff9eb5',
  unexplored: '#02161d',
  unexploredLine: '#07303c',
  diver: '#ffd166',
  diverSuit: '#2ec4b6',
  gold: '#ffd166',
  goldDark: '#c9922e',
  key: '#ffd166',
  bubble: '#bfeef7',
  current: '#7fe7f4',
  currentDark: '#1f9db0',
  exit: '#ffd166',
  text: '#eafcff',
  muted: '#9fd4de',
  danger: '#ff6b5e',
  panel: '#07303c',
  panelEdge: '#1f7d8f',
  oxygen: '#7fe7f4',
  oxygenLow: '#ff6b5e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'sunken-galleon.best';

/** Seconds as MM:SS, for the HUD's timed run. */
export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

/** A stable per-cell hash in [0, 1), for speckles and coral that never flicker. */
export function cellHash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
