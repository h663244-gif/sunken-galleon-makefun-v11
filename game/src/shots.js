// The screenshot scenes behind ?shot=start|play|map|win. Each one plays the real
// rules forward from a fresh world, steered by the game's own findPath, so the
// frame is what a short game really looks like and the same seed always gives the
// same frame. Oxygen is watched: the pilot detours to a bubble when air runs low.
import { EVENT_CURRENT } from './world.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { bfsDistances, cellIndex, isOpen } from './maze.js';

const MAX_STEPS = 600;

/** One autopilot step toward `target`, detouring to air when oxygen is low. */
function stepToward(world, target) {
  const state = world.state;
  let goal = target;
  if (state.oxygen < 45) {
    let bestBubble = null;
    let bestPath = null;
    for (const b of state.bubbles) {
      if (b.taken) continue;
      const path = world.findPath(state.player, b);
      if (path !== null && (bestPath === null || path.length < bestPath.length)) {
        bestPath = path;
        bestBubble = b;
      }
    }
    if (bestPath !== null) goal = bestBubble;
  }
  const path = world.findPath(state.player, goal);
  if (path === null || path.length === 0) return 0;
  return world.stepPlayer(path[0]);
}

function nearestUntakenKey(world) {
  const state = world.state;
  let best = null;
  let bestPath = null;
  for (const k of state.keys) {
    if (k.taken) continue;
    const path = world.findPath(state.player, k);
    if (path !== null && (bestPath === null || path.length < bestPath.length)) {
      bestPath = path;
      best = k;
    }
  }
  return best;
}

/** Solve the level: every key, then the exit. Returns the step count. */
function solveLevel(world, stopBeforeExit) {
  let steps = 0;
  while (steps < MAX_STEPS && !world.state.won && !world.state.dead) {
    const key = nearestUntakenKey(world);
    if (key !== null) {
      stepToward(world, key);
    } else {
      const path = world.findPath(world.state.player, world.state.exit);
      if (path === null) break;
      if (stopBeforeExit > 0 && path.length <= stopBeforeExit) break;
      stepToward(world, world.state.exit);
    }
    steps += 1;
  }
  return steps;
}

/** Wander toward the nearest uncharted open cell until the map is this full. */
function exploreUntil(world, percent) {
  let steps = 0;
  while (steps < MAX_STEPS && world.exploredPercent() < percent && !world.state.won && !world.state.dead) {
    const state = world.state;
    const dist = bfsDistances(state.grid, state.size, state.player);
    let target = null;
    let targetDist = Infinity;
    for (let y = 0; y < state.size; y += 1) {
      for (let x = 0; x < state.size; x += 1) {
        const index = cellIndex(state.size, x, y);
        if (!isOpen(state.grid, state.size, x, y) || state.explored[index] === 1) continue;
        const d = dist[index];
        if (d >= 0 && d < targetDist) {
          targetDist = d;
          target = { x, y };
        }
      }
    }
    if (target === null) break;
    for (let leg = 0; leg < 8; leg += 1) {
      if (world.exploredPercent() >= percent || world.state.won || world.state.dead) break;
      stepToward(world, target);
      steps += 1;
      if (world.state.player.x === target.x && world.state.player.y === target.y) break;
    }
  }
  return steps;
}

/** The staged run's clock: steps taken at the game's play pace, so the HUD's
 * timed run reads as the real play that produced the scene. */
function stampTime(world, steps) {
  world.state.elapsed = steps * 0.4;
}

/**
 * Set `world` to the named scene (start, play, map or win; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    world.loadLevel(1);
    let slid = false;
    let steps = 0;
    while (steps < MAX_STEPS && !world.state.won && !world.state.dead) {
      const state = world.state;
      if (state.keysHeld >= 1 && slid && state.moves >= 8) break;
      let target = nearestUntakenKey(world);
      if (target === null) target = state.exit;
      if (state.keysHeld >= 1 && !slid) {
        for (const [index] of state.currents) {
          const cell = { x: index % state.size, y: Math.floor(index / state.size) };
          if (world.findPath(state.player, cell) !== null) {
            target = cell;
            break;
          }
        }
      }
      const events = stepToward(world, target);
      if (events & EVENT_CURRENT) slid = true;
      steps += 1;
    }
    stampTime(world, steps);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'map') {
    world.loadLevel(3);
    const explored = exploreUntil(world, 62);
    const solved = solveLevel(world, 3);
    stampTime(world, explored + solved);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'win') {
    world.loadLevel(0);
    const solved = solveLevel(world, 0);
    stampTime(world, solved);
    return { screen: SCREEN_WIN, best: 0 };
  }
  world.loadLevel(0);
  // Chart some of the reef first, so the title screen sits over a visible
  // maze and a filling sonar map rather than mostly dark water.
  const charted = exploreUntil(world, 30);
  stampTime(world, charted);
  return { screen: SCREEN_TITLE, best: 0 };
}
