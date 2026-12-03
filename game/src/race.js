// The race itself: screens, laps, lives, heats, score and pickups. One
// race is 3 laps against 5 rivals; finishing opens the next heat with a
// faster field, and the score carries across heats until lives run out.

import { BEST_LAP_BONUS, BOLT_POINTS, BOLT_SPOTS, CAR_DEFS, FINISH_POINTS,
  HEAT_PACE, LAPS, LIVES, NITRO_PADS, SURGE_POINTS,
} from './config.js';
import { buildTrack, pointAt, signedDelta } from './track.js';
import { createCar, driveAI, separateCars, stepCar } from './car.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';
export const SCREEN_OVER = 'over';

/** Countdown length in seconds before the lights go out. */
export const COUNTDOWN = 3.2;
/** Seconds of invulnerability after a barrier hit costs a life. */
const HIT_COOLDOWN = 1.6;

export function createRace() {
  const track = buildTrack();
  return {
    track,
    screen: SCREEN_TITLE,
    heat: 1,
    score: 0,
    lives: LIVES,
    cars: [],
    particles: [],
    skidMarks: [],
    bolts: [],
    pads: [],
    countdown: 0,
    raceTime: 0,
    message: '',
    messageTime: 0,
    results: null,
    lapBannerLap: 0,
    lapBannerTime: 0,
    best: 0,
    muted: false,
    player: null,
  };
}

/** Lay out the grid and the pickups for a heat. */
export function setupHeat(race) {
  const track = race.track;
  race.cars = [];
  const lanes = [-24, 24, -24, 24, -24, 24];
  const rows = [0, 0, -70, -70, -140, -140];
  CAR_DEFS.forEach((def, i) => {
    const car = createCar(def, track, rows[i] - 30, lanes[i], i === 0);
    car.pace = i === 0 ? 1 : 0.96 + (i % 3) * 0.02;
    car.aiLane = lanes[i];
    race.cars.push(car);
  });
  race.player = race.cars[0];
  race.bolts = BOLT_SPOTS.map((b) => ({ ...b, taken: false }));
  race.pads = NITRO_PADS.map((p) => ({ ...p, cooldown: 0 }));
  race.particles = [];
  race.skidMarks = [];
  race.raceTime = 0;
  race.results = null;
  race.message = '';
}

/** Start the lights: title -> countdown -> race. */
export function startRace(race) {
  setupHeat(race);
  race.screen = SCREEN_COUNTDOWN;
  race.countdown = COUNTDOWN;
}

function flash(race, text, seconds = 2) {
  race.message = text;
  race.messageTime = seconds;
}

/** Points for a finish place, plus the best-lap bonus for the player. */
function finishPoints(place, bestLap) {
  const base = FINISH_POINTS[Math.min(place - 1, FINISH_POINTS.length - 1)];
  // A lap here runs about 10 s; the bonus fades out over the next 12 s.
  const bonus = bestLap === Infinity ? 0
    : Math.round(BEST_LAP_BONUS * Math.max(0, Math.min(1, 1 - (bestLap - 10) / 12)));
  return { base, bonus, total: base + bonus };
}

/** Current running order, best progress first. */
export function raceOrder(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.s - a.s;
  });
}

export function playerPlace(race) {
  return raceOrder(race).indexOf(race.player) + 1;
}

function lapOf(car, track) {
  return Math.floor(car.s / track.length) + 1;
}

/** One fixed step of the race, driven by the main loop. */
export function stepRace(race, input, dt) {
  if (race.messageTime > 0) race.messageTime -= dt;
  if (race.lapBannerTime > 0) race.lapBannerTime -= dt;
  for (const p of race.pads) if (p.cooldown > 0) p.cooldown -= dt;
  updateParticles(race, dt);

  if (race.screen === SCREEN_COUNTDOWN) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.screen = SCREEN_RACE;
      race.raceTime = 0;
      for (const car of race.cars) car.lapStart = 0;
      flash(race, 'GO!', 1);
    }
    return;
  }
  if (race.screen !== SCREEN_RACE) return;

  race.raceTime += dt;
  const heatPace = HEAT_PACE[Math.min(race.heat - 1, HEAT_PACE.length - 1)];
  const player = race.player;

  for (const car of race.cars) {
    if (car.finished) continue;
    const drive = car.isPlayer
      ? {
        throttle: input.up, brake: input.down,
        steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
        nitro: input.nitro,
      }
      : driveAI(car, race.track, heatPace, player.s, race.raceTime);
    const events = stepCar(car, race.track, drive, dt);
    for (const e of events) {
      if (e === 'barrier' && car.isPlayer) loseLife(race, car);
      if (e === 'scrape') spawnSparks(race, car);
      if (e === 'surge' && car.isPlayer) {
        race.score += SURGE_POINTS;
        flash(race, `SURGE! +${SURGE_POINTS}`, 1.6);
      }
    }
    if (car.drift !== 0 && Math.abs(car.speed) > 300) {
      if (car.isPlayer) {
        spawnSmoke(race, car);
        dropSkid(race, car);
      } else if (Math.random() > 0.6) {
        // Rivals smoke and mark the road too, just less often, so a hard
        // corner reads as the whole field fighting for grip.
        spawnSmoke(race, car);
        if (Math.abs(car.drift) > 0.18) dropSkid(race, car);
      }
    }
    if (car.surge > 0) spawnGold(race, car);
    // Lap bookkeeping for every car.
    const lap = lapOf(car, race.track);
    if (lap > car.lap && lap <= LAPS + 1) {
      const lapTime = race.raceTime - car.lapStart;
      car.lapStart = race.raceTime;
      car.lastLap = lapTime;
      if (lapTime < car.bestLap) car.bestLap = lapTime;
      car.lap = lap;
      if (car.isPlayer) {
        if (lap <= LAPS) {
          flash(race, `LAP ${lap}/${LAPS}`, 1.6);
          race.lapBannerLap = lap;
          race.lapBannerTime = 1.8;
        } else finishCar(race, car);
      } else if (lap > LAPS) {
        finishCar(race, car);
      }
    }
    // Pickups: nitro pads refill boost, bolts pay score.
    if (car.isPlayer) {
      for (const pad of race.pads) {
        if (pad.cooldown <= 0 && Math.abs(signedDelta(race.track, car.s, pad.s)) < 26
          && Math.abs(car.lateral - pad.lateral) < 34) {
          car.nitro = Math.min(3, car.nitro + 1);
          pad.cooldown = 6;
          race.score += 5;
          flash(race, 'NITRO +1', 1);
        }
      }
      for (const bolt of race.bolts) {
        if (!bolt.taken && Math.abs(signedDelta(race.track, car.s, bolt.s)) < 24
          && Math.abs(car.lateral - bolt.lateral) < 32) {
          bolt.taken = true;
          race.score += BOLT_POINTS;
          flash(race, `+${BOLT_POINTS} BOLT`, 1);
        }
      }
    }
  }

  // Car-to-car contact.
  for (let i = 0; i < race.cars.length; i++) {
    for (let j = i + 1; j < race.cars.length; j++) {
      separateCars(race.cars[i], race.cars[j]);
    }
  }

  // The player's race is over when they finish or run out of lives.
  if (player.finished && race.screen === SCREEN_RACE) {
    const place = playerPlace(race);
    const pts = finishPoints(place, player.bestLap);
    race.score += pts.total;
    race.results = {
      place, heat: race.heat, bestLap: player.bestLap,
      points: pts, total: race.score, finished: raceOrder(race).slice(0, 3),
    };
    race.screen = SCREEN_RESULTS;
  }
}

/** A hard barrier hit costs the player a life and a brief breather. */
function loseLife(race, car) {
  race.lives -= 1;
  car.invulnerable = HIT_COOLDOWN;
  car.speed *= 0.3;
  spawnSparks(race, car);
  if (race.lives <= 0) {
    race.screen = SCREEN_OVER;
  } else {
    flash(race, `CRASH! ${race.lives} ${race.lives === 1 ? 'LIFE' : 'LIVES'} LEFT`, 2);
  }
}

function finishCar(race, car) {
  car.finished = true;
  car.finishTime = race.raceTime;
  if (car.isPlayer) flash(race, 'FINISH!', 2);
}

/** Next heat: same circuit, faster rivals, score and lives carry over. */
export function nextHeat(race) {
  race.heat += 1;
  startRace(race);
}

/** Back to the title after a game over, keeping the best score. */
export function toTitle(race) {
  race.screen = SCREEN_TITLE;
  race.heat = 1;
  race.score = 0;
  race.lives = LIVES;
  setupHeat(race);
}

// ---- particles: sparks, smoke and skid marks, all drawn, never sprites ----

function spawnSparks(race, car) {
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    race.particles.push({
      kind: 'spark', x: car.x, y: car.y,
      vx: Math.cos(a) * (80 + Math.random() * 160),
      vy: Math.sin(a) * (80 + Math.random() * 160),
      life: 0.4, max: 0.4,
    });
  }
}

/** Gold embers shed by a surging car, two a step, capped with the rest. */
function spawnGold(race, car) {
  const back = 24;
  for (let i = 0; i < 2; i++) {
    race.particles.push({
      kind: 'gold',
      x: car.x - Math.cos(car.heading) * back + (Math.random() - 0.5) * 10,
      y: car.y - Math.sin(car.heading) * back + (Math.random() - 0.5) * 10,
      vx: -Math.cos(car.heading) * 60 + (Math.random() - 0.5) * 40,
      vy: -Math.sin(car.heading) * 60 + (Math.random() - 0.5) * 40,
      life: 0.55, max: 0.55,
    });
  }
  if (race.particles.length > 700) race.particles.splice(0, 100);
}

function spawnSmoke(race, car) {
  if (Math.random() > 0.5) return;
  race.particles.push({
    kind: 'smoke', x: car.x - Math.cos(car.heading) * 20, y: car.y - Math.sin(car.heading) * 20,
    vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
    life: 0.7, max: 0.7,
  });
}

function dropSkid(race, car) {
  const back = 18;
  const side = 9;
  const nx = -Math.sin(car.heading);
  const ny = Math.cos(car.heading);
  race.skidMarks.push({
    x1: car.x - Math.cos(car.heading) * back + nx * side,
    y1: car.y - Math.sin(car.heading) * back + ny * side,
    x2: car.x - Math.cos(car.heading) * back - nx * side,
    y2: car.y - Math.sin(car.heading) * back - ny * side,
    life: 6,
  });
  if (race.skidMarks.length > 400) race.skidMarks.splice(0, 40);
}

function updateParticles(race, dt) {
  for (const p of race.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  race.particles = race.particles.filter((p) => p.life > 0);
  for (const m of race.skidMarks) m.life -= dt;
  race.skidMarks = race.skidMarks.filter((m) => m.life > 0);
}
