// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred. The maze sits on
// the left, a sonar panel with the live minimap on the right, and a HUD bar on
// top carrying the timed, counted run: TIME, MOVES, MAP %, KEYS and OXYGEN.
import { FIELD, FONT, LEVELS, MAZE_AREA, OXYGEN_MAX, PALETTE, PANEL_AREA, cellHash, formatTime } from './config.js';
import { cellIndex } from './maze.js';
import { drawMinimap } from './minimap.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';
export const SCREEN_ALLWIN = 'allwin';

/** Where the maze grid lands inside the maze area, for drawing and click mapping. */
export function mazeGeometry(size) {
  const cell = Math.min(MAZE_AREA.width / size, MAZE_AREA.height / size);
  const width = cell * size;
  const height = cell * size;
  return { cell, x: MAZE_AREA.x + (MAZE_AREA.width - width) / 2, y: MAZE_AREA.y + (MAZE_AREA.height - height) / 2 };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawWater(time) {
    const grad = context.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.waterTop);
    grad.addColorStop(1, PALETTE.waterBottom);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.save();
    context.globalAlpha = 0.07;
    context.fillStyle = '#dff8ff';
    for (let i = 0; i < 4; i += 1) {
      const rx = 120 + i * 300 + Math.sin(time * 0.2 + i) * 30;
      context.beginPath();
      context.moveTo(rx, 0);
      context.lineTo(rx + 90, 0);
      context.lineTo(rx - 40, FIELD.height);
      context.lineTo(rx - 130, FIELD.height);
      context.closePath();
      context.fill();
    }
    context.restore();
    context.save();
    for (let i = 0; i < 18; i += 1) {
      const bx = cellHash(i, 7, 3) * FIELD.width;
      const speed = 18 + cellHash(i, 2, 9) * 26;
      const by = FIELD.height - ((time * speed + cellHash(i, 5, 1) * FIELD.height) % FIELD.height);
      const r = 2 + cellHash(i, 3, 4) * 4;
      context.globalAlpha = 0.25;
      context.strokeStyle = PALETTE.bubble;
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(bx, by, r, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
  }

  function drawMaze(state, time) {
    const geo = mazeGeometry(state.size);
    const size = state.size;
    context.save();
    context.fillStyle = '#02161d';
    context.fillRect(geo.x - 6, geo.y - 6, geo.cell * size + 12, geo.cell * size + 12);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const index = cellIndex(size, x, y);
        const px = geo.x + x * geo.cell;
        const py = geo.y + y * geo.cell;
        const explored = state.explored[index] === 1;
        if (!explored) {
          context.fillStyle = PALETTE.unexplored;
          context.fillRect(px, py, geo.cell, geo.cell);
          continue;
        }
        if (state.grid[index] === 1) {
          context.fillStyle = PALETTE.wall;
          context.fillRect(px, py, geo.cell, geo.cell);
          context.fillStyle = PALETTE.wallTop;
          context.fillRect(px, py, geo.cell, Math.max(2, geo.cell * 0.14));
          const h = cellHash(x, y, 11);
          if (h > 0.62) {
            context.fillStyle = h > 0.85 ? PALETTE.wallPink : PALETTE.wallCoral;
            const r = Math.max(1.5, geo.cell * 0.13);
            context.beginPath();
            context.arc(px + geo.cell * (0.3 + h * 0.4), py + geo.cell * 0.55, r, 0, Math.PI * 2);
            context.fill();
          }
        } else {
          context.fillStyle = cellHash(x, y, 5) > 0.5 ? PALETTE.floor : PALETTE.floorDark;
          context.fillRect(px, py, geo.cell, geo.cell);
          context.strokeStyle = PALETTE.floorLine;
          context.lineWidth = 1;
          context.strokeRect(px + 0.5, py + 0.5, geo.cell - 1, geo.cell - 1);
          if (cellHash(x, y, 17) > 0.8) {
            context.fillStyle = 'rgba(255, 235, 180, 0.35)';
            context.fillRect(px + geo.cell * 0.4, py + geo.cell * 0.4, 2, 2);
          }
        }
      }
    }
    // Currents: animated chevrons flowing in the lane direction.
    for (const [index, dir] of state.currents) {
      const x = index % size;
      const y = Math.floor(index / size);
      if (state.explored[index] !== 1) continue;
      const px = geo.x + x * geo.cell;
      const py = geo.y + y * geo.cell;
      const slide = (Math.sin(time * 3 + x + y) * 0.18 + 0.18) * geo.cell;
      context.strokeStyle = PALETTE.current;
      context.lineWidth = Math.max(2, geo.cell * 0.12);
      context.lineCap = 'round';
      context.beginPath();
      const cx = px + geo.cell / 2;
      const cy = py + geo.cell / 2;
      const a = geo.cell * 0.26;
      if (dir === 'right') {
        context.moveTo(cx - a + slide * 0.4, cy - a);
        context.lineTo(cx + a * 0.3 + slide * 0.4, cy);
        context.lineTo(cx - a + slide * 0.4, cy + a);
      } else if (dir === 'left') {
        context.moveTo(cx + a - slide * 0.4, cy - a);
        context.lineTo(cx - a * 0.3 - slide * 0.4, cy);
        context.lineTo(cx + a - slide * 0.4, cy + a);
      } else if (dir === 'down') {
        context.moveTo(cx - a, cy - a + slide * 0.4);
        context.lineTo(cx, cy + a * 0.3 + slide * 0.4);
        context.lineTo(cx + a, cy - a + slide * 0.4);
      } else {
        context.moveTo(cx - a, cy + a - slide * 0.4);
        context.lineTo(cx, cy - a * 0.3 - slide * 0.4);
        context.lineTo(cx + a, cy + a - slide * 0.4);
      }
      context.stroke();
    }
    // Air bubbles.
    for (const b of state.bubbles) {
      if (b.taken) continue;
      const px = geo.x + b.x * geo.cell;
      const py = geo.y + b.y * geo.cell;
      const bob = Math.sin(time * 2.4 + b.x) * geo.cell * 0.06;
      const cx = px + geo.cell / 2;
      const cy = py + geo.cell / 2 + bob;
      const r = geo.cell * 0.3;
      context.strokeStyle = PALETTE.bubble;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(cx, cy, r, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = 'rgba(255,255,255,0.85)';
      context.beginPath();
      context.arc(cx - r * 0.35, cy - r * 0.35, Math.max(1.5, r * 0.28), 0, Math.PI * 2);
      context.fill();
    }
    // Treasure keys.
    for (const k of state.keys) {
      if (k.taken) continue;
      const px = geo.x + k.x * geo.cell;
      const py = geo.y + k.y * geo.cell;
      const cx = px + geo.cell / 2;
      const cy = py + geo.cell / 2;
      const r = geo.cell * 0.24;
      context.strokeStyle = PALETTE.key;
      context.fillStyle = PALETTE.key;
      context.lineWidth = Math.max(2, geo.cell * 0.1);
      context.beginPath();
      context.arc(cx - r * 0.5, cy - r * 0.3, r, 0, Math.PI * 2);
      context.stroke();
      context.fillRect(cx + r * 0.2, cy, geo.cell * 0.42, Math.max(2, geo.cell * 0.1));
      context.fillRect(cx + geo.cell * 0.3, cy, Math.max(2, geo.cell * 0.09), geo.cell * 0.24);
      context.fillRect(cx + geo.cell * 0.45, cy, Math.max(2, geo.cell * 0.09), geo.cell * 0.18);
    }
    // The sunken exit: a golden galleon hatch, glowing through the fog so the
    // goal stays findable; locked until every treasure key is held.
    {
      const px = geo.x + state.exit.x * geo.cell;
      const py = geo.y + state.exit.y * geo.cell;
      const explored = state.explored[cellIndex(size, state.exit.x, state.exit.y)] === 1;
      const glow = explored ? 0.55 + 0.25 * Math.sin(time * 3) : 0.3;
      context.save();
      context.globalAlpha = glow;
      context.fillStyle = PALETTE.exit;
      context.beginPath();
      context.arc(px + geo.cell / 2, py + geo.cell / 2, geo.cell * 0.62, 0, Math.PI * 2);
      context.fill();
      context.restore();
      context.fillStyle = '#3a2405';
      context.fillRect(px + geo.cell * 0.18, py + geo.cell * 0.2, geo.cell * 0.64, geo.cell * 0.6);
      context.fillStyle = PALETTE.gold;
      context.fillRect(px + geo.cell * 0.18, py + geo.cell * 0.2, geo.cell * 0.64, geo.cell * 0.1);
      context.strokeStyle = PALETTE.goldDark;
      context.lineWidth = 2;
      context.strokeRect(px + geo.cell * 0.18, py + geo.cell * 0.2, geo.cell * 0.64, geo.cell * 0.6);
      if (state.keysHeld < state.keysNeeded) {
        context.fillStyle = PALETTE.gold;
        context.fillRect(px + geo.cell * 0.42, py + geo.cell * 0.42, geo.cell * 0.16, geo.cell * 0.18);
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = Math.max(2, geo.cell * 0.08);
        context.beginPath();
        context.arc(px + geo.cell / 2, py + geo.cell * 0.42, geo.cell * 0.1, Math.PI, 0);
        context.stroke();
      } else {
        text('OPEN', px + geo.cell / 2, py + geo.cell * 0.58, Math.max(9, geo.cell * 0.26), '#fff7dd', 'center', 'middle');
      }
      text('EXIT', px + geo.cell / 2, py - 3, Math.max(10, geo.cell * 0.3), PALETTE.exit, 'center', 'bottom');
    }
    // The diver, with a bump shake and a collect flash ring.
    {
      const shake = state.bumpFlash > 0 ? Math.sin(time * 40) * 3 * state.bumpFlash : 0;
      const px = geo.x + state.player.x * geo.cell + shake;
      const py = geo.y + state.player.y * geo.cell;
      const cx = px + geo.cell / 2;
      const cy = py + geo.cell / 2;
      if (state.collectFlash > 0) {
        context.save();
        context.globalAlpha = state.collectFlash * 0.7;
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(cx, cy, geo.cell * (0.5 + (1 - state.collectFlash) * 0.4), 0, Math.PI * 2);
        context.stroke();
        context.restore();
      }
      context.fillStyle = PALETTE.diverSuit;
      context.beginPath();
      context.arc(cx, cy, geo.cell * 0.34, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.diver;
      context.beginPath();
      context.arc(cx, cy, geo.cell * 0.22, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#0b3d4a';
      const look = state.facing === 'left' ? -1 : state.facing === 'right' ? 1 : 0;
      context.fillRect(cx + look * geo.cell * 0.06 - 3, cy - 3, 6, 6);
      context.strokeStyle = PALETTE.bubble;
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(cx - geo.cell * 0.28, cy - geo.cell * 0.34, 3, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
  }

  function drawHud(state, extras) {
    context.fillStyle = 'rgba(2, 26, 33, 0.85)';
    context.fillRect(0, 0, FIELD.width, 74);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, 74, FIELD.width, 2);
    text('SUNKEN GALLEON', 24, 44, 26, PALETTE.text, 'left', 'middle');
    const pill = (x, label, value, color) => {
      text(label, x, 28, 15, PALETTE.muted, 'left', 'alphabetic');
      text(value, x, 54, 24, color ?? PALETTE.text, 'left', 'alphabetic');
      return x + 130;
    };
    let x = 330;
    x = pill(x, 'LEVEL', `${state.levelIndex + 1}/6`, PALETTE.text);
    x = pill(x, 'TIME', formatTime(state.elapsed), PALETTE.text);
    x = pill(x, 'MOVES', String(state.moves), PALETTE.text);
    x = pill(x, 'MAP', `${extras.mapPercent}%`, PALETTE.text);
    pill(x, 'KEYS', `${state.keysHeld}/${state.keysNeeded}`, PALETTE.key);
    // Oxygen bar, top right.
    const barX = 1024;
    const barW = 182;
    const barY = 22;
    text('OXYGEN', barX, 18, 15, PALETTE.muted, 'left', 'alphabetic');
    context.fillStyle = '#02161d';
    context.fillRect(barX, barY, barW, 18);
    const frac = Math.max(0, state.oxygen / OXYGEN_MAX);
    context.fillStyle = frac < 0.25 ? PALETTE.oxygenLow : PALETTE.oxygen;
    context.fillRect(barX, barY, barW * frac, 18);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(barX, barY, barW, 18);
    text(`${state.oxygen}%`, barX + barW + 8, 40, 20, frac < 0.25 ? PALETTE.oxygenLow : PALETTE.text, 'left', 'middle');
    if (state.oxygen < 25 && !state.won) {
      text('LOW AIR — FIND A BUBBLE', 330, 70, 14, PALETTE.danger, 'left', 'alphabetic');
    }
  }

  function drawPanel(state, time, extras) {
    const r = PANEL_AREA;
    context.fillStyle = PALETTE.panel;
    context.fillRect(r.x, r.y, r.width, r.height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(r.x, r.y, r.width, r.height);
    text('SONAR MAP', r.x + 18, r.y + 32, 22, PALETTE.text, 'left', 'alphabetic');
    text(`${extras.mapPercent}% charted`, r.x + r.width - 18, r.y + 32, 18, PALETTE.muted, 'right', 'alphabetic');
    drawMinimap(context, state, { x: r.x + 18, y: r.y + 48, width: r.width - 36, height: 240 }, time);
    let ly = r.y + 312;
    const line = (label, value, color) => {
      text(label, r.x + 18, ly, 17, PALETTE.muted, 'left', 'alphabetic');
      text(value, r.x + r.width - 18, ly, 17, color ?? PALETTE.text, 'right', 'alphabetic');
      ly += 24;
    };
    line('Reef', state.levelName);
    line('Par moves', String(state.parMoves));
    line('Sonar pings left', String(state.pingsLeft));
    line('Best run', extras.bestText);
    line('Sound', extras.muted ? 'muted (M)' : 'on (M)');
    ly += 6;
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(r.x + 18, ly, r.width - 36, 1);
    ly += 24;
    text('Find every gold key, then swim', r.x + 18, ly, 17, PALETTE.text, 'left', 'alphabetic');
    ly += 22;
    text('to the golden EXIT hatch.', r.x + 18, ly, 17, PALETTE.text, 'left', 'alphabetic');
    ly += 26;
    text('Currents push you one extra cell.', r.x + 18, ly, 17, PALETTE.current, 'left', 'alphabetic');
    ly += 20;
    text('Bubbles refill oxygen. Walls cost air.', r.x + 18, ly, 17, PALETTE.muted, 'left', 'alphabetic');
    ly += 26;
    text('Beat par moves for 3 stars.', r.x + 18, ly, 17, PALETTE.gold, 'left', 'alphabetic');
    ly += 20;
    text('Arrows / WASD swim · click a cell', r.x + 18, ly, 16, PALETTE.muted, 'left', 'alphabetic');
    ly += 18;
    text('F sonar ping · P pause · R restart', r.x + 18, ly, 16, PALETTE.muted, 'left', 'alphabetic');
  }

  function drawOverlay(title, lines, prompt, titleColor) {
    context.fillStyle = 'rgba(2, 22, 29, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const width = 640;
    const height = 150 + lines.length * 36 + 70;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
    text(title, FIELD.width / 2, y + 72, 44, titleColor ?? PALETTE.text, 'center', 'alphabetic');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 118 + i * 36, 22, PALETTE.muted, 'center', 'alphabetic');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 22, PALETTE.gold, 'center', 'alphabetic');
  }

  function starsFor(state) {
    if (state.moves <= state.parMoves) return 3;
    if (state.moves <= Math.round(state.parMoves * 1.5)) return 2;
    return 1;
  }

  function draw(state, screen, time, extras) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawWater(time);
    drawMaze(state, time);
    drawPanel(state, time, extras);
    drawHud(state, extras);
    if (screen === SCREEN_TITLE) {
      drawOverlay('SUNKEN GALLEON', [
        'Dive the coral reef. Chart the wreck. Find the gold.',
        'Swim with arrows or WASD, or click a cell to swim there.',
        'Currents push you on. Bubbles are air. Keys open the exit.',
        `6 reefs · ${LEVELS.length} levels · sonar map fills as you explore`,
      ], 'Press Space or click to dive');
    } else if (screen === SCREEN_PAUSED) {
      drawOverlay('PAUSED', [`${state.levelName} · ${formatTime(state.elapsed)} · ${state.moves} moves`], 'Press P or Space to keep diving');
    } else if (screen === SCREEN_WIN) {
      const stars = starsFor(state);
      drawOverlay('HATCH OPEN!', [
        `${state.levelName} cleared in ${formatTime(state.elapsed)} · ${state.moves} moves · map ${extras.mapPercent}%`,
        `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}  ·  oxygen left ${state.oxygen}%`,
        state.levelIndex + 1 < LEVELS.length ? 'The next reef is deeper — and hungrier for air.' : 'That was the last reef.',
      ], state.levelIndex + 1 < LEVELS.length ? 'Press Space for the next reef' : 'Press Space to dive again');
    } else if (screen === SCREEN_ALLWIN) {
      drawOverlay('TREASURE RECOVERED!', [
        `All 6 reefs charted · total time ${formatTime(extras.totalElapsed)} · ${extras.totalMoves} moves`,
        `Best run: ${extras.bestText}`,
      ], 'Press Space to dive again');
    } else if (screen === SCREEN_OVER) {
      drawOverlay('OUT OF AIR', [
        `${state.levelName} · ${state.moves} moves · map ${extras.mapPercent}%`,
        'A wrong turn costs oxygen. Bubbles are life — plan the route.',
      ], 'Press Space or R to try this reef again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
