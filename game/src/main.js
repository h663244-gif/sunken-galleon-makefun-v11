// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps for the timed run, grid steps happen at a steady pace (held keys
// repeat, clicks queue a swim-to-cell route), and the renderer paints what is
// there. Screens: title, play, paused, win, all-win and out-of-air.
//
// ?seed=N fixes the maze layout. ?shot=start|play|map|win (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. window.SUNKEN_MAZE exposes the world for
// scripted play-testing: getWorld, findPath and stepPlayer.
import { BEST_KEY, LEVELS, STEP } from './config.js';
import { createWorld, EVENT_BUBBLE, EVENT_BUMP, EVENT_CURRENT, EVENT_DEAD, EVENT_KEY, EVENT_PING, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_PING, ACTION_RESTART, createInput } from './input.js';
import { SCREEN_ALLWIN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, createRenderer, mazeGeometry } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

const MAX_FRAME = 0.25;
const STEP_INTERVAL_MS = 115;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

window.SUNKEN_MAZE = {
  getWorld: () => world,
  findPath: (from, to) => world.findPath(from, to),
  stepPlayer: (dir) => world.stepPlayer(dir),
  loadLevel: (index) => world.loadLevel(index),
  state: world.state,
};

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best run then lasts this visit only.
  }
}

function bestText(best) {
  return best > 0 ? `${best} moves (full dive)` : 'no full dive yet';
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    const extras = {
      mapPercent: world.exploredPercent(),
      bestText: bestText(readBest()),
      muted: audio.isMuted(),
      totalElapsed: world.state.elapsed,
      totalMoves: world.state.moves,
    };
    renderer.draw(world.state, scene.screen, performance.now() / 1000, extras);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let muted = false;
  let accumulator = 0;
  let last = performance.now();
  let nextStepAt = 0;
  let walkQueue = [];
  const runTotals = { elapsed: 0, moves: 0 };

  function announce(message) {
    status.textContent = message;
  }

  function startRun() {
    world.loadLevel(0);
    runTotals.elapsed = 0;
    runTotals.moves = 0;
    walkQueue = [];
    screen = SCREEN_PLAY;
    announce('Diving. Find the treasure keys, then the exit.');
  }

  function startLevel(index) {
    world.loadLevel(index);
    walkQueue = [];
    screen = SCREEN_PLAY;
  }

  function handleWin() {
    runTotals.elapsed += world.state.elapsed;
    runTotals.moves += world.state.moves;
    audio.play('win');
    if (world.state.levelIndex + 1 >= LEVELS.length) {
      if (best === 0 || runTotals.moves < best) {
        best = runTotals.moves;
        saveBest(best);
      }
      screen = SCREEN_ALLWIN;
      announce(`Treasure recovered. ${runTotals.moves} moves in all.`);
    } else {
      screen = SCREEN_WIN;
      announce(`${world.state.levelName} cleared.`);
    }
  }

  function playStepEvents(events) {
    if (events & EVENT_BUMP) audio.play('bump');
    if (events & EVENT_KEY) audio.play('key');
    if (events & EVENT_BUBBLE) audio.play('bubble');
    if (events & EVENT_CURRENT) audio.play('current');
    if (events & EVENT_PING) audio.play('ping');
    if (events & EVENT_DEAD) {
      audio.play('dead');
      screen = SCREEN_OVER;
      announce('Out of air. Try this reef again.');
    } else if (events & EVENT_WIN) {
      handleWin();
    }
  }

  function handleActions(now) {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
    }
    if (actions & ACTION_PING && screen === SCREEN_PLAY) {
      const events = world.sonarPing();
      if (events) audio.play('ping');
      if (events & EVENT_DEAD) {
        audio.play('dead');
        screen = SCREEN_OVER;
      }
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_OVER || screen === SCREEN_PAUSED)) {
      startLevel(world.state.levelIndex);
      announce('Reef restarted.');
      return;
    }
    if (actions & ACTION_CONFIRM) {
      audio.ensure();
      if (screen === SCREEN_TITLE) startRun();
      else if (screen === SCREEN_WIN) startLevel(world.state.levelIndex + 1);
      else if (screen === SCREEN_ALLWIN) {
        world.loadLevel(0);
        runTotals.elapsed = 0;
        runTotals.moves = 0;
        screen = SCREEN_TITLE;
      } else if (screen === SCREEN_OVER) startLevel(world.state.levelIndex);
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Diving.');
      }
    }
    void now;
  }

  function handleClicks() {
    const clicks = input.takeClicks();
    for (const click of clicks) {
      audio.ensure();
      if (screen === SCREEN_TITLE) {
        startRun();
        continue;
      }
      if (screen === SCREEN_WIN) {
        startLevel(world.state.levelIndex + 1);
        continue;
      }
      if (screen === SCREEN_ALLWIN) {
        world.loadLevel(0);
        runTotals.elapsed = 0;
        runTotals.moves = 0;
        screen = SCREEN_TITLE;
        continue;
      }
      if (screen === SCREEN_OVER) {
        startLevel(world.state.levelIndex);
        continue;
      }
      if (screen !== SCREEN_PLAY) continue;
      const geo = mazeGeometry(world.state.size);
      const cellX = Math.floor((click.x - geo.x) / geo.cell);
      const cellY = Math.floor((click.y - geo.y) / geo.cell);
      if (cellX < 0 || cellY < 0 || cellX >= world.state.size || cellY >= world.state.size) continue;
      if (cellX === world.state.player.x && cellY === world.state.player.y) continue;
      const path = world.findPath(world.state.player, { x: cellX, y: cellY });
      if (path !== null && path.length > 0) walkQueue = path;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions(now);
    handleClicks();
    while (accumulator >= STEP) {
      world.tick(STEP, screen === SCREEN_PLAY);
      accumulator -= STEP;
    }
    if (screen === SCREEN_PLAY && now >= nextStepAt) {
      let dir = walkQueue.length > 0 ? walkQueue.shift() : null;
      if (dir === null) dir = input.takeStepDirection(now);
      if (dir !== null) {
        nextStepAt = now + STEP_INTERVAL_MS;
        playStepEvents(world.stepPlayer(dir));
      }
    }
    const extras = {
      mapPercent: world.exploredPercent(),
      bestText: bestText(best),
      muted,
      totalElapsed: runTotals.elapsed,
      totalMoves: runTotals.moves,
    };
    renderer.draw(world.state, screen, now / 1000, extras);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunken Galleon. Press Space or click to dive.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
