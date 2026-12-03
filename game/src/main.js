// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between six screens:
// title, countdown, race, paused, results and game over.
//
// ?shot=start|play|surge|finish (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady.

import { BEST_KEY, STEP } from './config.js';
import {
  SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_RACE,
  SCREEN_RESULTS, SCREEN_TITLE, createRace, nextHeat, playerPlace,
  startRace, stepRace, toTitle,
} from './race.js';
import { createInput, takePress, clearPresses, ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE } from './input.js';
import { createRenderer, draw, VIEW_H, VIEW_W } from './render.js';
import {
  createAudio, unlockAudio, updateEngine, setMuted,
  playCountBeep, playGoBeep, playLapBeep, playPickupBeep, playCrashBeep,
} from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace();
const renderer = createRenderer(canvas);
const audio = createAudio();

/**
 * Responsiveness: fit the 1280×800 view into the window at its own aspect
 * ratio, centred, with letterbox bars instead of a stretch. Nothing is ever
 * clipped or squashed, from a phone-sized window up to a wide monitor.
 * Mouse clicks keep working because input maps through getBoundingClientRect.
 */
function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  const w = Math.max(1, Math.floor(VIEW_W * scale));
  const h = Math.max(1, Math.floor(VIEW_H * scale));
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.style.left = `${Math.floor((window.innerWidth - w) / 2)}px`;
  canvas.style.top = `${Math.floor((window.innerHeight - h) / 2)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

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
    // Storage can be off (private windows): the best then lasts one visit.
  }
}

race.best = readBest();

function runShot(name) {
  stageShot(name, race);
  let painted = 0;
  function paint() {
    draw(renderer, race, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let lastBeepSecond = -1;
  let lastLap = 1;
  let lastLives = race.lives;
  let lastScore = race.score;
  let accumulator = 0;
  let last = performance.now();

  // Any gesture may unlock audio and starts the title music state.
  const unlock = () => unlockAudio(audio);
  window.addEventListener('keydown', unlock);
  window.addEventListener('pointerdown', unlock);

  function frame(now) {
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += elapsed;
    const screen = race.screen;

    // Screen transitions from keys and mouse buttons.
    if (takePress(input, ACTION_MUTE)) {
      setMuted(audio, !audio.muted);
    }
    if (screen === SCREEN_TITLE) {
      if (takePress(input, ACTION_CONFIRM) || takePress(input, 'start')) {
        startRace(race);
        lastBeepSecond = -1;
        clearPresses(input);
      }
    } else if (screen === SCREEN_COUNTDOWN) {
      const second = Math.ceil(race.countdown);
      if (second !== lastBeepSecond && second >= 1) {
        playCountBeep(audio);
        lastBeepSecond = second;
      }
    } else if (screen === SCREEN_RACE) {
      if (takePress(input, ACTION_PAUSE)) {
        race.screen = SCREEN_PAUSED;
      }
      if (race.player && race.player.lap !== lastLap) {
        if (race.player.lap > 1) playLapBeep(audio);
        lastLap = race.player.lap;
      }
      if (race.lives < lastLives) {
        playCrashBeep(audio);
        lastLives = race.lives;
      }
      if (race.score > lastScore) {
        playPickupBeep(audio);
        lastScore = race.score;
      }
    } else if (screen === SCREEN_PAUSED) {
      if (takePress(input, ACTION_PAUSE) || takePress(input, 'resume')) {
        race.screen = SCREEN_RACE;
      } else if (takePress(input, 'restart')) {
        startRace(race);
        lastBeepSecond = -1;
      } else if (takePress(input, 'quit')) {
        toTitle(race);
      }
    } else if (screen === SCREEN_RESULTS) {
      if (takePress(input, ACTION_CONFIRM) || takePress(input, 'next')) {
        nextHeat(race);
        lastBeepSecond = -1;
        lastLap = 1;
        clearPresses(input);
      }
    } else if (screen === SCREEN_OVER) {
      if (takePress(input, ACTION_CONFIRM) || takePress(input, 'retry')) {
        race.best = Math.max(race.best, race.score);
        saveBest(race.best);
        startRace(race);
        lastBeepSecond = -1;
        lastLap = 1;
        lastLives = 3;
        clearPresses(input);
      } else if (takePress(input, 'quit')) {
        race.best = Math.max(race.best, race.score);
        saveBest(race.best);
        toTitle(race);
      }
    }

    // The lights going out is the one transition the loop itself makes.
    const before = race.screen;
    while (accumulator >= STEP) {
      stepRace(race, input, STEP);
      accumulator -= STEP;
    }
    if (before === SCREEN_COUNTDOWN && race.screen === SCREEN_RACE) {
      playGoBeep(audio);
      lastLap = 1;
      lastLives = race.lives;
      lastScore = race.score;
    }
    if (race.screen === SCREEN_RESULTS && race.score > race.best) {
      race.best = race.score;
      saveBest(race.best);
    }

    // Engine hum and skid hiss follow the player's car.
    const p = race.player;
    updateEngine(audio, p ? p.speed : 0,
      Boolean(p && p.drift !== 0 && Math.abs(p.speed) > 300),
      screen === SCREEN_RACE);

    draw(renderer, race, input);
    const statusText = screen === SCREEN_RACE && p
      ? `Lap ${Math.min(Math.max(p.lap, 1), 3)} of 3, position ${playerPlace(race)} of 6, ${Math.round(Math.abs(p.speed) * 0.55)} kilometres per hour, score ${race.score}`
      : screen === SCREEN_TITLE ? 'Crescent Bay Grand Prix. Press Enter to start.'
        : screen === SCREEN_RESULTS ? `Finished. Score ${race.score}.`
          : screen === SCREEN_OVER ? `Game over. Score ${race.score}.` : '';
    if (status.textContent !== statusText) status.textContent = statusText;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
