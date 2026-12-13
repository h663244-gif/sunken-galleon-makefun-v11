// The sonar minimap: a small live chart of the reef in the side panel. Explored cells
// show as floor, wall or current; unexplored water stays dark. The diver is a gold
// dot, the sunken exit a gold ring once its cell has been seen, keys as gold specks.
import { PALETTE } from './config.js';
import { cellIndex } from './maze.js';

export function drawMinimap(context, state, rect, time) {
  const size = state.size;
  const cell = Math.min(rect.width / size, rect.height / size);
  const width = cell * size;
  const height = cell * size;
  const ox = rect.x + (rect.width - width) / 2;
  const oy = rect.y + (rect.height - height) / 2;
  context.save();
  context.fillStyle = PALETTE.unexplored;
  context.fillRect(rect.x, rect.y, rect.width, rect.height);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (state.explored[cellIndex(size, x, y)] !== 1) continue;
      const index = cellIndex(size, x, y);
      if (state.grid[index] === 1) context.fillStyle = PALETTE.wallTop;
      else if (state.currents.has(index)) context.fillStyle = PALETTE.currentDark;
      else context.fillStyle = PALETTE.floor;
      context.fillRect(ox + x * cell, oy + y * cell, Math.max(1, cell), Math.max(1, cell));
    }
  }
  for (const k of state.keys) {
    if (k.taken) continue;
    if (state.explored[cellIndex(size, k.x, k.y)] !== 1) continue;
    context.fillStyle = PALETTE.key;
    context.fillRect(ox + k.x * cell + cell * 0.25, oy + k.y * cell + cell * 0.25, Math.max(1, cell * 0.5), Math.max(1, cell * 0.5));
  }
  if (state.explored[cellIndex(size, state.exit.x, state.exit.y)] === 1) {
    const pulse = 1.5 + Math.sin(time * 4) * 0.8;
    context.strokeStyle = PALETTE.exit;
    context.lineWidth = Math.max(1, pulse);
    context.strokeRect(ox + state.exit.x * cell + 1, oy + state.exit.y * cell + 1, cell - 2, cell - 2);
  }
  const pulse = 0.6 + 0.4 * Math.sin(time * 5);
  context.fillStyle = `rgba(255, 209, 102, ${pulse.toFixed(2)})`;
  const px = ox + (state.player.x + 0.5) * cell;
  const py = oy + (state.player.y + 0.5) * cell;
  context.beginPath();
  context.arc(px, py, Math.max(2, cell * 0.55), 0, Math.PI * 2);
  context.fill();
  context.restore();
}
