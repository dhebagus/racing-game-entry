// Screenshot staging: ?shot=start|play|surge|finish (with &seed=N) puts a
// chosen scene on screen instead of running the loop, paints it twice and
// sets window.__shotReady so an automated capture knows when to shoot.
// The scenes are built from the real race state, never from still images.

import { pointAt } from './track.js';
import {
  SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE,
  setupHeat, startRace,
} from './race.js';

/** Lay a short pair of skid marks behind a staged car, along the track. */
function stageSkids(race, car, len) {
  const track = race.track;
  const steps = 3;
  for (let k = 0; k < steps; k++) {
    const a = pointAt(track, car.s - (len / steps) * k);
    const b = pointAt(track, car.s - (len / steps) * (k + 1));
    for (const off of [car.lateral - 9, car.lateral + 9]) {
      race.skidMarks.push({
        x1: a.x + -a.ty * off, y1: a.y + a.tx * off,
        x2: b.x + -b.ty * off, y2: b.y + b.tx * off,
        life: 6 - k,
      });
    }
  }
}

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
      const s = track.length + mid - i * 40 + (i === 0 ? 20 : 0);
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
      car.drift = i === 0 ? 0.3 : i === 2 ? 0.28 : i === 4 ? -0.24 : 0;
      // The player has just drifted the S-curve, so the drift meter is full
      // and SURGE READY shows in the HUD — the twist, visible in one look.
      car.driftCharge = i === 0 ? 1 : 0;
    });
    race.player.bestLap = 11.482;
    race.player.lastLap = 11.482;
    race.raceTime = 24.6;
    race.score = 145;
    // The corner just fought over: twin skid arcs behind the player and
    // the drifting rival, and smoke still hanging in the air, so the
    // still breathes instead of posing.
    stageSkids(race, race.player, 130);
    stageSkids(race, race.cars[2], 90);
    for (let i = 0; i < 7; i++) {
      const c = i % 2 === 0 ? race.player : race.cars[2];
      race.particles.push({
        kind: 'smoke',
        x: c.x - Math.cos(c.heading) * (20 + i * 9),
        y: c.y - Math.sin(c.heading) * (20 + i * 9),
        vx: 0, vy: 0, life: 0.35 + (i % 3) * 0.15, max: 0.7,
      });
    }
    return SCREEN_RACE;
  }
  if (name === 'surge') {
    setupHeat(race);
    startRace(race);
    // The twist mid-fire: the player has just spent a full drift meter on
    // the home straight — surge burning, gold embers trailing, a rival
    // alongside, and the SURGE! flash up. This is the one screenshot that
    // sells the mechanic no other entry has.
    race.screen = SCREEN_RACE;
    race.countdown = 0;
    const track = race.track;
    const mid = Math.floor(track.length * 0.08);
    race.cars.forEach((car, i) => {
      const s = track.length + mid - i * 46 + (i === 0 ? 30 : 0);
      const p = pointAt(track, s);
      const nx = -p.ty;
      const ny = p.tx;
      const lane = i === 0 ? -10 : (i % 2 === 0 ? 24 : -28);
      car.x = p.x + nx * lane;
      car.y = p.y + ny * lane;
      car.heading = Math.atan2(p.ty, p.tx);
      car.s = s;
      car.sWrapped = s % track.length;
      car.hint = p.index;
      car.lateral = lane;
      car.speed = i === 0 ? 820 : 430 + (i % 3) * 26;
      car.lap = 2;
      car.lapStart = 0;
      car.bestLap = 11.207;
      car.nitro = i === 0 ? 1 : 0;
      car.drift = 0;
      car.driftCharge = 0;
      car.surge = i === 0 ? 1.25 : 0;
      car.boosting = i === 0;
    });
    race.player.bestLap = 11.207;
    race.player.lastLap = 11.207;
    race.raceTime = 31.8;
    race.score = 230;
    race.message = 'SURGE! +15';
    race.messageTime = 1.3;
    // A ribbon of gold embers behind the player, densest at the exhaust.
    let seed = 777;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const pl = race.player;
    for (let i = 0; i < 22; i++) {
      const back = 26 + i * 6.5;
      race.particles.push({
        kind: 'gold',
        x: pl.x - Math.cos(pl.heading) * back + (rnd() - 0.5) * 12,
        y: pl.y - Math.sin(pl.heading) * back + (rnd() - 0.5) * 12,
        vx: 0, vy: 0,
        life: 0.55 - (i / 22) * 0.35, max: 0.55,
      });
    }
    stageSkids(race, pl, 170);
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
    // Gold sparks over the line, caught mid-celebration behind the panel.
    let seed = 31337;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const lp = pointAt(race.track, 0);
    for (let i = 0; i < 26; i++) {
      race.particles.push({
        kind: rnd() > 0.4 ? 'gold' : 'spark',
        x: lp.x + (rnd() - 0.5) * 320,
        y: lp.y + (rnd() - 0.5) * 200,
        vx: 0, vy: 0, life: 0.2 + rnd() * 0.3, max: 0.5,
      });
    }
    return SCREEN_RESULTS;
  }
  return null;
}
