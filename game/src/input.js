// Keyboard and mouse input. The keyboard drives the car; the mouse works
// the menus. Both feed the same action object the race loop reads.

import { buttonAt } from './render.js';

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';

/** Fresh input state for one session. */
export function createInput(canvas) {
  const input = {
    up: false, down: false, left: false, right: false, nitro: false,
    pressed: new Set(),
    mouse: { x: 0, y: 0 },
    canvas,
  };
  const keys = new Set();
  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'nitro',
  };
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) {
      if (e.code === 'Enter') input.pressed.add(ACTION_CONFIRM);
      if (e.code === 'KeyP' || e.code === 'Escape') input.pressed.add(ACTION_PAUSE);
      if (e.code === 'KeyM') input.pressed.add(ACTION_MUTE);
      if (e.code === 'KeyR') input.pressed.add(ACTION_CONFIRM);
    }
    keys.add(e.code);
    sync();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    sync();
  });
  function sync() {
    input.up = keys.has('ArrowUp') || keys.has('KeyW');
    input.down = keys.has('ArrowDown') || keys.has('KeyS');
    input.left = keys.has('ArrowLeft') || keys.has('KeyA');
    input.right = keys.has('ArrowRight') || keys.has('KeyD');
    input.nitro = keys.has('Space');
  }
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width) / (window.devicePixelRatio || 1);
    input.mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height) / (window.devicePixelRatio || 1);
  });
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const x = (e.clientX - rect.left) * (canvas.width / rect.width) / dpr;
    const y = (e.clientY - rect.top) * (canvas.height / rect.height) / dpr;
    const id = buttonAt(x, y);
    if (id) input.pressed.add(id);
  });
  return input;
}

/** Take and clear one pressed action (button id or named action). */
export function takePress(input, action) {
  if (input.pressed.has(action)) {
    input.pressed.delete(action);
    return true;
  }
  return false;
}

/** Clear every queued press, e.g. after a screen change. */
export function clearPresses(input) {
  input.pressed.clear();
}
