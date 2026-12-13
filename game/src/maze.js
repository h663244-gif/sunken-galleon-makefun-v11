// Maze generation and pathfinding on an odd-sized grid: 1 is reef wall, 0 is open
// water. Recursive-backtracker carving, then a braid pass that opens a few dead-end
// walls into loops, so currents and detours always have a way back. No browser in here.
import { DIR_ORDER, DIRS } from './config.js';
import { shuffleItems } from './rng.js';

export const WALL = 1;
export const FLOOR = 0;

export function cellIndex(size, x, y) {
  return y * size + x;
}

export function insideGrid(size, x, y) {
  return x >= 0 && y >= 0 && x < size && y < size;
}

export function isOpen(grid, size, x, y) {
  return insideGrid(size, x, y) && grid[cellIndex(size, x, y)] === FLOOR;
}

/** Carve a maze; start and exit corners are always open. Returns a Uint8Array grid. */
export function generateMaze(size, random) {
  const grid = new Uint8Array(size * size).fill(WALL);
  const stack = [{ x: 1, y: 1 }];
  grid[cellIndex(size, 1, 1)] = FLOOR;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const name of DIR_ORDER) {
      const step = DIRS[name];
      const nx = current.x + step.x * 2;
      const ny = current.y + step.y * 2;
      if (insideGrid(size, nx, ny) && grid[cellIndex(size, nx, ny)] === WALL) {
        options.push({ step, nx, ny });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    shuffleItems(options, random);
    const picked = options[0];
    grid[cellIndex(size, current.x + picked.step.x, current.y + picked.step.y)] = FLOOR;
    grid[cellIndex(size, picked.nx, picked.ny)] = FLOOR;
    stack.push({ x: picked.nx, y: picked.ny });
  }
  braidDeadEnds(grid, size, random);
  return grid;
}

/** Open some dead ends into a neighbouring corridor, so the maze has loops. */
function braidDeadEnds(grid, size, random) {
  for (let y = 1; y < size - 1; y += 1) {
    for (let x = 1; x < size - 1; x += 1) {
      if (grid[cellIndex(size, x, y)] !== FLOOR) continue;
      let openCount = 0;
      for (const name of DIR_ORDER) {
        const step = DIRS[name];
        if (isOpen(grid, size, x + step.x, y + step.y)) openCount += 1;
      }
      if (openCount !== 1 || random() > 0.3) continue;
      const walls = [];
      for (const name of DIR_ORDER) {
        const step = DIRS[name];
        const wx = x + step.x;
        const wy = y + step.y;
        const bx = x + step.x * 2;
        const by = y + step.y * 2;
        if (isOpen(grid, size, bx, by) && grid[cellIndex(size, wx, wy)] === WALL) walls.push({ wx, wy });
      }
      if (walls.length > 0) {
        const picked = walls[Math.floor(random() * walls.length)];
        grid[cellIndex(size, picked.wx, picked.wy)] = FLOOR;
      }
    }
  }
}

/** Breadth-first distances from `from` over open cells; -1 means unreachable. */
export function bfsDistances(grid, size, from) {
  const dist = new Int32Array(size * size).fill(-1);
  const queue = [from];
  dist[cellIndex(size, from.x, from.y)] = 0;
  let head = 0;
  while (head < queue.length) {
    const cell = queue[head];
    head += 1;
    for (const name of DIR_ORDER) {
      const step = DIRS[name];
      const nx = cell.x + step.x;
      const ny = cell.y + step.y;
      if (!isOpen(grid, size, nx, ny)) continue;
      const index = cellIndex(size, nx, ny);
      if (dist[index] !== -1) continue;
      dist[index] = dist[cellIndex(size, cell.x, cell.y)] + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

/**
 * Shortest plain path (ignoring currents) from `from` to `to` as a list of direction
 * names, or null when no route exists. Used to place keys, bubbles and lanes.
 */
export function plainPath(grid, size, from, to) {
  const dist = bfsDistances(grid, size, to);
  if (dist[cellIndex(size, from.x, from.y)] === -1) return null;
  const path = [];
  let at = { x: from.x, y: from.y };
  while (!(at.x === to.x && at.y === to.y)) {
    let moved = false;
    for (const name of DIR_ORDER) {
      const step = DIRS[name];
      const nx = at.x + step.x;
      const ny = at.y + step.y;
      if (isOpen(grid, size, nx, ny) && dist[cellIndex(size, nx, ny)] === dist[cellIndex(size, at.x, at.y)] - 1) {
        path.push(name);
        at = { x: nx, y: ny };
        moved = true;
        break;
      }
    }
    if (!moved) return null;
  }
  return path;
}
