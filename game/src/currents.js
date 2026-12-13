// Ocean currents: marked lanes of open water that push the diver one extra cell
// when swimming with the flow. A lane is a straight run of open cells; its
// direction is constant. Currents are stored as a Map from cell index to
// direction name, and slideCells walks a slide step by step.
import { DIR_ORDER, DIRS } from './config.js';
import { cellIndex, isOpen } from './maze.js';
import { shuffleItems } from './rng.js';

/**
 * Pick up to `count` lanes on straight open runs of at least 4 cells, avoiding every
 * cell in `reserved` (start, exit, keys). Returns a Map of cell index to direction.
 */
export function placeCurrents(grid, size, random, count, reserved) {
  const currents = new Map();
  const runs = [];
  for (let y = 1; y < size - 1; y += 1) {
    let run = [];
    for (let x = 1; x < size - 1; x += 1) {
      if (isOpen(grid, size, x, y)) run.push({ x, y });
      else {
        if (run.length >= 4) runs.push({ cells: run, dir: 'right' });
        run = [];
      }
    }
    if (run.length >= 4) runs.push({ cells: run, dir: 'right' });
  }
  for (let x = 1; x < size - 1; x += 1) {
    let run = [];
    for (let y = 1; y < size - 1; y += 1) {
      if (isOpen(grid, size, x, y)) run.push({ x, y });
      else {
        if (run.length >= 4) runs.push({ cells: run, dir: 'down' });
        run = [];
      }
    }
    if (run.length >= 4) runs.push({ cells: run, dir: 'down' });
  }
  shuffleItems(runs, random);
  let placed = 0;
  for (const run of runs) {
    if (placed >= count) break;
    const middle = run.cells.slice(1, -1);
    if (middle.some((cell) => reserved.has(cellIndex(size, cell.x, cell.y)))) continue;
    if (middle.some((cell) => currents.has(cellIndex(size, cell.x, cell.y)))) continue;
    for (const cell of middle) currents.set(cellIndex(size, cell.x, cell.y), run.dir);
    placed += 1;
  }
  return currents;
}

/** The direction a current pushes from this cell, or null when there is none. */
export function currentDirection(currents, size, x, y) {
  return currents.get(cellIndex(size, x, y)) ?? null;
}

/**
 * Walk a slide starting on `from` (already stepped onto, moving in `stepDir`):
 * while the current cell's current flows the same way the diver is swimming,
 * move one more cell that way. Swimming across or against a lane leaves the
 * diver standing on the lane cell, so a current never seals a corridor off.
 * Returns every cell the slide passes through, starting with `from`, so the
 * world can collect and reveal each one in order. At most 6 pushes.
 */
export function slideCells(grid, size, currents, from, stepDir) {
  const cells = [{ x: from.x, y: from.y }];
  let at = { x: from.x, y: from.y };
  for (let push = 0; push < 6; push += 1) {
    const dir = currentDirection(currents, size, at.x, at.y);
    if (dir === null || dir !== stepDir) break;
    const step = DIRS[dir];
    const nx = at.x + step.x;
    const ny = at.y + step.y;
    if (!isOpen(grid, size, nx, ny)) break;
    at = { x: nx, y: ny };
    cells.push(at);
  }
  return cells;
}

/** All open neighbours of a cell, in a fixed order, for pathfinding. */
export function openNeighbours(grid, size, x, y) {
  const found = [];
  for (const name of DIR_ORDER) {
    const step = DIRS[name];
    if (isOpen(grid, size, x + step.x, y + step.y)) found.push({ name, x: x + step.x, y: y + step.y });
  }
  return found;
}
