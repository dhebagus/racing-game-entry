// Screenshot staging: ?shot=start|play|finish (with &seed=N) puts a
// chosen scene on screen instead of running the loop, paints it twice and
// sets window.__shotReady so an automated capture knows when to shoot.
// The scenes are built from the real race state, never from still images.

import { pointAt } from './track.js';
import {
  SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE,
  setupHeat, startRace,
} from './race.js';

/**
 * Stage one scene. Returns the screen the renderer should draw, or null
 * when no ?shot= is present.
 */
export function stageShot(name, race, seed) {
  if (name === 'start') {
    setupHeat(race);
    race.screen = SCREEN_TITLE;
    race.best = 1250;
    return SCREEN_TITLE;
  }
  if (name === 'play') {
    setupHeat(race);
    startRace(race);
    // Fast-forward: the player is mid-pack on lap 2, deep in the S-curve,
    // with a rival alongside and nitro charged, at racing speed.
    race.screen = SCREEN_RACE;
    race.countdown = 0;
    const track = race.track;
    const mid = Math.floor(track.length * 0.42);
    race.cars.forEach((car, i) => {
      // Lap 2, so the arc distance sits one full lap past the start line.
      const s = track.length + mid - i * 55 + (i === 0 ? 20 : 0);
      const p = pointAt(track, s);
      const nx = -p.ty;
      const ny = p.tx;
      const lane = i === 0 ? -14 : (i % 2 === 0 ? 22 : -26);
      car.x = p.x + nx * lane;
      car.y = p.y + ny * lane;
      car.heading = Math.atan2(p.ty, p.tx);
      car.s = s;
      car.sWrapped = s % track.length;
      car.hint = p.index;
      car.lateral = lane;
      car.speed = 420 + (i % 3) * 30;
      car.lap = 2;
      car.lapStart = 0;
      car.bestLap = 11.482;
      car.nitro = i === 0 ? 2 : 0;
      car.drift = i === 0 ? 0.3 : 0;
      // The player has just drifted the S-curve, so the drift meter is full
      // and SURGE READY shows in the HUD — the twist, visible in one look.
      car.driftCharge = i === 0 ? 1 : 0;
    });
    race.player.bestLap = 11.482;
    race.player.lastLap = 11.482;
    race.raceTime = 24.6;
    race.score = 145;
    return SCREEN_RACE;
  }
  if (name === 'finish') {
    setupHeat(race);
    startRace(race);
    race.screen = SCREEN_RESULTS;
    race.raceTime = 36.4;
    // The field as it crossed the line: Rook just ahead of the player, the
    // rest behind, so the HUD's P2 and LAP 3/3 match the results panel.
    const L = race.track.length;
    const finishS = [3 * L + 40, 3 * L - 120, 3 * L - 260, 3 * L + 110, 3 * L - 380, 3 * L - 500];
    race.cars.forEach((car, i) => {
      const p = pointAt(race.track, finishS[i]);
      const nx = -p.ty;
      const ny = p.tx;
      const lane = i === 0 ? -12 : (i % 2 === 0 ? 20 : -22);
      car.x = p.x + nx * lane;
      car.y = p.y + ny * lane;
      car.heading = Math.atan2(p.ty, p.tx);
      car.s = finishS[i];
      car.sWrapped = finishS[i] % L;
      car.hint = p.index;
      car.lateral = lane;
      car.speed = 0;
      car.lap = i === 0 || i === 3 ? 4 : 3;
      car.finished = i === 0 || i === 3;
      car.finishTime = i === 3 ? 35.9 : 36.4;
    });
    race.player.bestLap = 10.931;
    race.player.lastLap = 10.931;
    race.results = {
      place: 2,
      heat: 1,
      bestLap: 10.931,
      points: { base: 75, bonus: 46, total: 121 },
      total: 266,
      // The top 3 in finishing order: the winner ahead of the player.
      finished: [race.cars[3], race.cars[0], race.cars[1]],
    };
    race.score = 266;
    return SCREEN_RESULTS;
  }
  return null;
}
