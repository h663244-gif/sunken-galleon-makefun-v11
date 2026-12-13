// The game's rules and state, with no drawing and no browser in it: the diver, the
// maze, treasure keys gating the sunken exit, air bubbles that refill oxygen, ocean
// currents that slide the diver, and the sonar map that fills as cells are explored.
// stepPlayer advances one grid step (plus any current slide) and returns what
// happened as bit flags, so the caller can react without the world knowing about
// screens or sound. findPath uses the same step-plus-slide transitions the player
// uses, so a path it returns is always a path the diver can really swim.
import {
  DIRS,
  EXPLORE_RADIUS,
  LEVELS,
  OXYGEN_BUBBLE_REFILL,
  OXYGEN_BUMP_COST,
  OXYGEN_MAX,
  OXYGEN_STEP_COST,
  OXYGEN_TICK_SECONDS,
  SONAR_PING_COST,
  SONAR_REVEAL_RADIUS,
} from './config.js';
import { createRng, shuffleItems } from './rng.js';
import { bfsDistances, cellIndex, generateMaze, isOpen, plainPath } from './maze.js';
import { currentDirection, placeCurrents, slideCells } from './currents.js';

export const EVENT_BUMP = 1;
export const EVENT_KEY = 2;
export const EVENT_BUBBLE = 4;
export const EVENT_CURRENT = 8;
export const EVENT_WIN = 16;
export const EVENT_DEAD = 32;
export const EVENT_PING = 64;

function keyOf(x, y) {
  return `${x},${y}`;
}

export function createWorld(seed) {
  const baseSeed = seed >>> 0;
  const state = {
    levelIndex: 0,
    levelName: LEVELS[0].name,
    size: LEVELS[0].size,
    grid: new Uint8Array(0),
    start: { x: 1, y: 1 },
    exit: { x: 1, y: 1 },
    player: { x: 1, y: 1 },
    facing: 'right',
    keys: [],
    bubbles: [],
    currents: new Map(),
    explored: new Uint8Array(0),
    moves: 0,
    elapsed: 0,
    oxygen: OXYGEN_MAX,
    oxygenClock: 0,
    keysHeld: 0,
    keysNeeded: 2,
    pingsLeft: 3,
    won: false,
    levelWon: false,
    dead: false,
    bumpFlash: 0,
    collectFlash: 0,
    slideTrail: [],
    pingFlash: 0,
    parMoves: 1,
  };

  function revealAround(x, y, radius) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) + Math.abs(dy) > radius) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= state.size || ny >= state.size) continue;
        state.explored[cellIndex(state.size, nx, ny)] = 1;
      }
    }
  }

  function exploredPercent() {
    let seen = 0;
    for (let index = 0; index < state.explored.length; index += 1) seen += state.explored[index];
    return state.explored.length === 0 ? 0 : Math.round((seen / state.explored.length) * 100);
  }

  function loadLevel(levelIndex) {
    const level = LEVELS[levelIndex];
    const random = createRng(baseSeed + levelIndex * 7919 + 101);
    const size = level.size;
    const grid = generateMaze(size, random);
    const start = { x: 1, y: 1 };
    const dist = bfsDistances(grid, size, start);
    let exit = { x: size - 2, y: size - 2 };
    let bestDist = -1;
    for (let y = 1; y < size - 1; y += 1) {
      for (let x = 1; x < size - 1; x += 1) {
        if (!isOpen(grid, size, x, y)) continue;
        const d = dist[cellIndex(size, x, y)];
        if (d > bestDist) {
          bestDist = d;
          exit = { x, y };
        }
      }
    }
    // Treasure keys: far, spread-out open cells, off the direct line where possible.
    const openCells = [];
    for (let y = 1; y < size - 1; y += 1) {
      for (let x = 1; x < size - 1; x += 1) {
        if (!isOpen(grid, size, x, y)) continue;
        if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
        openCells.push({ x, y, d: dist[cellIndex(size, x, y)] });
      }
    }
    openCells.sort((a, b) => b.d - a.d);
    const keys = [];
    const keyStep = Math.max(1, Math.floor(openCells.length / (level.keys + 1)));
    for (let pick = 0; pick < level.keys && pick * keyStep < openCells.length; pick += 1) {
      const cell = openCells[pick * keyStep];
      keys.push({ x: cell.x, y: cell.y, taken: false });
    }
    const reserved = new Set([cellIndex(size, start.x, start.y), cellIndex(size, exit.x, exit.y)]);
    for (const k of keys) reserved.add(cellIndex(size, k.x, k.y));
    const currents = placeCurrents(grid, size, random, level.lanes, reserved);
    // State first: the tour walk below uses findPath, which reads the state.
    state.levelIndex = levelIndex;
    state.levelName = level.name;
    state.size = size;
    state.grid = grid;
    state.start = start;
    state.exit = exit;
    state.player = { x: start.x, y: start.y };
    state.facing = 'right';
    state.keys = keys;
    state.currents = currents;
    state.explored = new Uint8Array(size * size);
    state.moves = 0;
    state.elapsed = 0;
    state.oxygen = OXYGEN_MAX;
    state.oxygenClock = 0;
    state.keysHeld = 0;
    state.keysNeeded = keys.length;
    state.pingsLeft = level.pings;
    state.won = false;
    state.levelWon = false;
    state.dead = false;
    state.bumpFlash = 0;
    state.collectFlash = 0;
    state.slideTrail = [];
    state.pingFlash = 0;
    state.parMoves = Math.max(1, Math.round(bestDist * 1.6));
    // Air bubbles: spaced along the start-to-exit route, then anywhere open and free.
    const route = plainPath(grid, size, start, exit) ?? [];
    const routeCells = [{ x: start.x, y: start.y }];
    {
      let at = { x: start.x, y: start.y };
      for (const name of route) {
        const step = DIRS[name];
        at = { x: at.x + step.x, y: at.y + step.y };
        routeCells.push({ x: at.x, y: at.y });
      }
    }
    const bubbles = [];
    const bubbleTaken = new Set(reserved);
    for (const k of keys) bubbleTaken.add(cellIndex(size, k.x, k.y));
    const tryBubble = (cell) => {
      if (bubbles.length >= level.bubbles) return;
      const index = cellIndex(size, cell.x, cell.y);
      if (bubbleTaken.has(index) || currents.has(index)) return;
      bubbleTaken.add(index);
      bubbles.push({ x: cell.x, y: cell.y, taken: false });
    };
    // Air on every key leg first: a bubble midway along the route to each key.
    for (const k of keys) {
      const keyRoute = plainPath(grid, size, start, k) ?? [];
      const cells = [{ x: start.x, y: start.y }];
      let at = { x: start.x, y: start.y };
      for (const name of keyRoute) {
        const step = DIRS[name];
        at = { x: at.x + step.x, y: at.y + step.y };
        cells.push({ x: at.x, y: at.y });
      }
      if (cells.length > 2) tryBubble(cells[Math.floor(cells.length / 2)]);
    }
    // Air along the whole tour: walk the greedy key tour with the game's own
    // step-plus-slide transitions and drop a bubble every ~22 tour cells, so
    // the route a careful swimmer takes always has air on it.
    {
      const tour = [];
      let tourPos = { x: start.x, y: start.y };
      const remaining = keys.map((k) => ({ x: k.x, y: k.y }));
      const stops = [...remaining, { x: exit.x, y: exit.y }];
      const walkTo = (target) => {
        const path = findPath(tourPos, target);
        if (path === null) return;
        for (const name of path) {
          const step = DIRS[name];
          const next = { x: tourPos.x + step.x, y: tourPos.y + step.y };
          const trail = slideCells(grid, size, currents, next, name);
          for (const cell of trail) tour.push({ x: cell.x, y: cell.y });
          tourPos = trail[trail.length - 1];
        }
      };
      while (stops.length > 0) {
        let bestStop = null;
        let bestPath = null;
        for (const stop of stops) {
          const path = findPath(tourPos, stop);
          if (path !== null && (bestPath === null || path.length < bestPath.length)) {
            bestPath = path;
            bestStop = stop;
          }
        }
        if (bestStop === null) break;
        walkTo(bestStop);
        stops.splice(stops.indexOf(bestStop), 1);
      }
      for (let i = 20; i < tour.length; i += 22) tryBubble(tour[i]);
    }
    const spacing = Math.max(2, Math.floor(routeCells.length / (level.bubbles + 1)));
    for (let i = spacing; i < routeCells.length - 1 && bubbles.length < level.bubbles; i += spacing) {
      tryBubble(routeCells[i]);
    }
    shuffleItems(openCells, random);
    for (const cell of openCells) {
      if (bubbles.length >= level.bubbles) break;
      tryBubble(cell);
    }
    state.bubbles = bubbles;
    revealAround(start.x, start.y, EXPLORE_RADIUS);
  }

  function collectAt(x, y) {
    let events = 0;
    for (const k of state.keys) {
      if (!k.taken && k.x === x && k.y === y) {
        k.taken = true;
        state.keysHeld += 1;
        state.collectFlash = 1;
        events |= EVENT_KEY;
      }
    }
    for (const b of state.bubbles) {
      if (!b.taken && b.x === x && b.y === y) {
        b.taken = true;
        state.oxygen = Math.min(OXYGEN_MAX, state.oxygen + OXYGEN_BUBBLE_REFILL);
        state.collectFlash = 1;
        events |= EVENT_BUBBLE;
      }
    }
    return events;
  }

  function checkExit() {
    if (state.player.x === state.exit.x && state.player.y === state.exit.y && state.keysHeld >= state.keysNeeded) {
      state.won = true;
      state.levelWon = true;
      return EVENT_WIN;
    }
    return 0;
  }

  /**
   * One grid step in `name` (up/down/left/right). A wall bump costs oxygen and
   * moves nowhere; a step onto a current slides one extra cell, collecting and
   * revealing every cell passed through. Oxygen at zero ends the run.
   */
  function stepPlayer(name) {
    if (state.won || state.dead) return 0;
    const step = DIRS[name];
    if (!step) return 0;
    state.facing = name;
    const nx = state.player.x + step.x;
    const ny = state.player.y + step.y;
    if (!isOpen(state.grid, state.size, nx, ny)) {
      state.oxygen -= OXYGEN_BUMP_COST;
      state.bumpFlash = 1;
      if (state.oxygen <= 0) {
        state.oxygen = 0;
        state.dead = true;
        return EVENT_BUMP | EVENT_DEAD;
      }
      return EVENT_BUMP;
    }
    let events = 0;
    state.moves += 1;
    state.oxygen -= OXYGEN_STEP_COST;
    state.player = { x: nx, y: ny };
    events |= collectAt(nx, ny);
    revealAround(nx, ny, EXPLORE_RADIUS);
    const trail = slideCells(state.grid, state.size, state.currents, state.player, name);
    if (trail.length > 1) {
      events |= EVENT_CURRENT;
      state.slideTrail = trail.slice();
      for (let i = 1; i < trail.length; i += 1) {
        state.player = { x: trail[i].x, y: trail[i].y };
        events |= collectAt(trail[i].x, trail[i].y);
        revealAround(trail[i].x, trail[i].y, EXPLORE_RADIUS);
      }
    } else {
      state.slideTrail = [];
    }
    events |= checkExit();
    if (state.oxygen <= 0 && !state.won) {
      state.oxygen = 0;
      state.dead = true;
      events |= EVENT_DEAD;
    }
    return events;
  }

  /** Real-time bookkeeping: the timed run, and the slow ambient oxygen drain. */
  function tick(dt, playing) {
    if (state.bumpFlash > 0) state.bumpFlash = Math.max(0, state.bumpFlash - dt * 3);
    if (state.collectFlash > 0) state.collectFlash = Math.max(0, state.collectFlash - dt * 2);
    if (state.pingFlash > 0) state.pingFlash = Math.max(0, state.pingFlash - dt * 1.5);
    if (!playing || state.won || state.dead) return;
    state.elapsed += dt;
    state.oxygenClock += dt;
    if (state.oxygenClock >= OXYGEN_TICK_SECONDS) {
      state.oxygenClock -= OXYGEN_TICK_SECONDS;
      state.oxygen -= 1;
      if (state.oxygen <= 0) {
        state.oxygen = 0;
        state.dead = true;
      }
    }
  }

  /** Sonar ping: reveal a wide circle around the diver, for a little oxygen. */
  function sonarPing() {
    if (state.won || state.dead || state.pingsLeft <= 0) return 0;
    state.pingsLeft -= 1;
    state.oxygen = Math.max(0, state.oxygen - SONAR_PING_COST);
    revealAround(state.player.x, state.player.y, SONAR_REVEAL_RADIUS);
    state.pingFlash = 1;
    if (state.oxygen <= 0) {
      state.dead = true;
      return EVENT_PING | EVENT_DEAD;
    }
    return EVENT_PING;
  }

  /**
   * Shortest route from `from` to `to` using the player's own step-plus-slide
   * transitions, as direction names, or null when unreachable. A route may pass
   * through `to` mid-slide; stepping that way still collects what is on the way.
   */
  function findPath(from, to) {
    const size = state.size;
    const seen = new Map();
    const queue = [{ x: from.x, y: from.y }];
    seen.set(keyOf(from.x, from.y), null);
    let head = 0;
    while (head < queue.length) {
      const at = queue[head];
      head += 1;
      for (const name of ['up', 'down', 'left', 'right']) {
        const step = DIRS[name];
        const nx = at.x + step.x;
        const ny = at.y + step.y;
        if (!isOpen(state.grid, size, nx, ny)) continue;
        const trail = slideCells(state.grid, size, state.currents, { x: nx, y: ny }, name);
        // Only the slide's final cell is a place the diver can stand and choose
        // from: cells passed through mid-slide are collected on the way, but
        // are never enqueued as states of their own.
        let reached = false;
        for (const cell of trail) {
          if (cell.x === to.x && cell.y === to.y) reached = true;
        }
        const landing = trail[trail.length - 1];
        if (!seen.has(keyOf(landing.x, landing.y))) {
          seen.set(keyOf(landing.x, landing.y), { prev: keyOf(at.x, at.y), dir: name });
          queue.push({ x: landing.x, y: landing.y });
        }
        if (reached) {
          const path = [name];
          let cursor = keyOf(at.x, at.y);
          while (seen.get(cursor) !== null) {
            const link = seen.get(cursor);
            path.unshift(link.dir);
            cursor = link.prev;
          }
          return path;
        }
      }
    }
    return null;
  }

  function reset() {
    loadLevel(state.levelIndex);
  }

  loadLevel(0);
  return {
    state,
    loadLevel,
    reset,
    stepPlayer,
    tick,
    sonarPing,
    findPath,
    revealAround,
    exploredPercent,
    currentDirectionAt: (x, y) => currentDirection(state.currents, state.size, x, y),
  };
}
