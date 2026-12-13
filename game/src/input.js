// Keyboard and mouse input, with no game rules in it. Arrow keys and WASD queue
// one grid step each; holding a key repeats steps at a steady pace. Clicks are
// reported in logical playfield coordinates for click-to-swim. Space/Enter
// confirms, P or Escape pauses, F pings the sonar, M mutes, R restarts the level.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PING = 4;
export const ACTION_MUTE = 8;
export const ACTION_RESTART = 16;

const KEY_DIRS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  W: 'up',
  S: 'down',
  A: 'left',
  D: 'right',
};

/** Milliseconds between repeated steps while a direction key is held. */
const STEP_REPEAT_MS = 115;

export function createInput(canvas) {
  const queued = [];
  const held = new Set();
  let actions = 0;
  let clicks = [];
  let lastStepAt = 0;

  function onKeyDown(event) {
    const dir = KEY_DIRS[event.key];
    if (dir) {
      event.preventDefault();
      if (!held.has(dir)) {
        held.add(dir);
        queued.push(dir);
        lastStepAt = 0;
      }
      return;
    }
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      actions |= ACTION_CONFIRM;
    } else if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.key === 'f' || event.key === 'F') {
      actions |= ACTION_PING;
    } else if (event.key === 'm' || event.key === 'M') {
      actions |= ACTION_MUTE;
    } else if (event.key === 'r' || event.key === 'R') {
      actions |= ACTION_RESTART;
    }
  }

  function onKeyUp(event) {
    const dir = KEY_DIRS[event.key];
    if (dir) held.delete(dir);
  }

  function onPointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 720 / rect.height;
    clicks.push({ x: (event.clientX - rect.left) * scaleX, y: (event.clientY - rect.top) * scaleY });
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  /** The next queued step, or the held direction when its repeat time is due. */
  function takeStepDirection(now) {
    if (queued.length > 0) {
      lastStepAt = now;
      return queued.shift();
    }
    if (held.size > 0 && now - lastStepAt >= STEP_REPEAT_MS) {
      lastStepAt = now;
      return [...held][held.size - 1];
    }
    return null;
  }

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  function takeClicks() {
    const taken = clicks;
    clicks = [];
    return taken;
  }

  return { takeStepDirection, takeActions, takeClicks };
}
