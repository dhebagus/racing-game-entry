// One racing car: arcade physics for the player and the racing line driver
// for the AI. A car holds a heading and a speed along it; steering bends
// the heading, hard steering at speed breaks traction and the car drifts —
// and drifting charges the Drift Surge meter, the game's twist.

import { BARRIER_PAD, DRIFT_CHARGE_TIME, STEP, SURGE_SECONDS } from './config.js';
import { headingAt, nearestOnTrack, pointAt, signedDelta, wrapS } from './track.js';

/** Create a car on the grid at arc distance `s`, lateral `lateral`. */
export function createCar(def, track, s, lateral, isPlayer) {
  const p = pointAt(track, s);
  const nx = -p.ty;
  const ny = p.tx;
  return {
    def,
    isPlayer,
    x: p.x + nx * lateral,
    y: p.y + ny * lateral,
    heading: Math.atan2(p.ty, p.tx),
    speed: 0,
    s,
    sWrapped: wrapS(track, s),
    lateral,
    hint: p.index,
    drift: 0,
    /** Drift Surge charge, 0..1; a full meter arms the surge on SPACE. */
    driftCharge: 0,
    /** Seconds of surge boost left; 0 means no surge is running. */
    surge: 0,
    nitro: 0,
    boosting: false,
    offTrack: false,
    scrape: 0,
    invulnerable: 0,
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lap: 1,
    bestLap: Infinity,
    lastLap: 0,
    aiTarget: 0,
    aiLane: lateral,
    wobble: Math.random() * Math.PI * 2,
  };
}

/** Normalise an angle to (-PI, PI]. */
function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Advance one car one step. `drive` is {throttle, brake, steer, nitro} for
 * the player; the AI fills it in from the racing line. Returns events the
 * race loop reacts to: 'barrier' on a hard wall hit, 'scrape' on a graze,
 * 'surge' when a full drift meter fires a surge boost on SPACE.
 */
export function stepCar(car, track, drive, dt) {
  const def = car.def;
  const events = [];

  // Drift Surge: a full meter plus SPACE fires the surge. It is the only
  // boost the pads cannot give, and it pays for itself in speed, not nitro.
  if (drive.nitro && car.driftCharge >= 1 && car.surge <= 0) {
    car.surge = SURGE_SECONDS;
    car.driftCharge = 0;
    events.push('surge');
  }
  if (car.surge > 0) car.surge -= dt;
  const surging = car.surge > 0;
  // While surging the car outruns even a nitro boost, and the surge burns
  // no nitro: the meter, not the tank, paid for it.
  const top = def.topSpeed * (car.boosting ? 1.35 : 1) * (surging ? 1.5 : 1);
  const accel = def.accel * (car.boosting ? 1.6 : 1) * (surging ? 1.8 : 1);

  // Throttle, brake and drag.
  if (drive.throttle) car.speed += accel * dt;
  if (drive.brake) car.speed -= 720 * dt;
  car.speed -= car.speed * 0.22 * dt;
  if (!drive.throttle && !drive.brake) car.speed -= car.speed * 0.35 * dt;

  // Steering: sharper at low speed, and hard steering at speed drifts.
  const speedRatio = Math.min(Math.abs(car.speed) / def.topSpeed, 1);
  const steerRate = 2.7 * (1 - 0.45 * speedRatio) * def.grip;
  const steer = drive.steer * steerRate * dt * (car.speed >= 0 ? 1 : -1);
  car.heading += steer * Math.min(speedRatio + 0.25, 1);
  const hardTurn = Math.abs(drive.steer) > 0.7 && speedRatio > 0.55;
  const targetDrift = hardTurn ? drive.steer * 0.5 * speedRatio : 0;
  car.drift += (targetDrift - car.drift) * Math.min(1, dt * 6);
  if (hardTurn) car.speed -= car.speed * 0.25 * dt; // drifting scrubs speed
  // Drifting charges the surge meter; coasting or driving straight lets it
  // bleed away slowly, so the charge is earned corner by corner.
  if (hardTurn && speedRatio > 0.55) {
    car.driftCharge = Math.min(1, car.driftCharge + dt / DRIFT_CHARGE_TIME);
  } else {
    car.driftCharge = Math.max(0, car.driftCharge - dt * 0.3);
  }

  // Nitro burns while held and charged; a surge shows the same flame but
  // burns no nitro, because the drift meter already paid for it.
  car.boosting = Boolean((drive.nitro && car.nitro > 0 && car.speed > 60) || surging);
  if (car.boosting && !surging) car.nitro = Math.max(0, car.nitro - dt * 1.4);

  car.speed = Math.max(-140, Math.min(top, car.speed));
  const vx = Math.cos(car.heading + car.drift * 0.4) * car.speed;
  const vy = Math.sin(car.heading + car.drift * 0.4) * car.speed;
  car.x += vx * dt;
  car.y += vy * dt;

  // Where am I on the track? Off the ribbon the grass drags hard. The arc
  // distance is kept continuous (unwrapped) so laps count past the line:
  // take the wrapped delta from the last sample and add it on.
  const near = nearestOnTrack(track, car.x, car.y, car.hint);
  car.hint = near.index;
  let ds = near.s - car.sWrapped;
  if (ds > track.length / 2) ds -= track.length;
  if (ds < -track.length / 2) ds += track.length;
  car.sWrapped = near.s;
  car.s += ds;
  car.lateral = near.lateral;
  car.offTrack = Math.abs(near.lateral) > track.half;
  if (car.offTrack) {
    car.speed -= car.speed * 1.6 * dt;
    if (Math.abs(car.speed) > 120) car.scrape = Math.min(1, car.scrape + dt * 3);
  } else {
    car.scrape = Math.max(0, car.scrape - dt * 4);
  }

  // The barrier: past the ribbon edge plus padding, bounce back in.
  const limit = track.half + BARRIER_PAD;
  if (Math.abs(near.lateral) > limit) {
    const over = Math.abs(near.lateral) - limit;
    const p = pointAt(track, near.s);
    const nx = -p.ty * Math.sign(near.lateral);
    const ny = p.tx * Math.sign(near.lateral);
    car.x -= nx * (over + 2);
    car.y -= ny * (over + 2);
    // Reflect the heading off the wall and bleed speed.
    const hitSpeed = Math.abs(car.speed);
    const wallAngle = Math.atan2(p.ty, p.tx);
    car.heading = 2 * wallAngle - car.heading;
    car.speed *= 0.45;
    car.scrape = 1;
    if (hitSpeed > 340 && car.invulnerable <= 0) events.push('barrier');
    else if (hitSpeed > 120) events.push('scrape');
  }
  if (car.invulnerable > 0) car.invulnerable -= dt;
  return events;
}

/**
 * The AI driver: aim at a point ahead on the racing line, brake early for
 * corners, and keep the field close with a rubber band on the player's
 * progress. Returns a drive object like the player's input.
 */
export function driveAI(car, track, heat, playerS, raceTime) {
  const pace = car.pace ?? 1;
  const ahead = pointAt(track, car.s + 130);
  const targetHeading = Math.atan2(ahead.y - car.y, ahead.x - car.x);
  let steer = angleDiff(targetHeading, car.heading) / 0.9;
  steer = Math.max(-1, Math.min(1, steer));

  // Look further ahead: a sharp bend coming up means brake now, not later.
  const far = pointAt(track, car.s + 320);
  const bend = Math.abs(angleDiff(Math.atan2(far.ty, far.tx), Math.atan2(ahead.ty, ahead.tx)));
  const cornerSlow = bend > 0.55 ? 0.62 : bend > 0.3 ? 0.82 : 1;

  // Rubber band: a rival far behind the player runs a touch quicker, one
  // far ahead eases off, so the field stays close for a whole race.
  const gap = signedDelta(track, playerS, car.s);
  const band = gap > 500 ? 1.06 : gap < -500 ? 0.94 : 1;

  const want = car.def.topSpeed * pace * heat * cornerSlow * band;
  const throttle = car.speed < want;
  const brake = car.speed > want + 60;
  // Lane: each rival holds its own offset so they do not stack up.
  const laneErr = car.aiLane - car.lateral;
  if (Math.abs(laneErr) > 6) steer += Math.max(-0.4, Math.min(0.4, laneErr * 0.02));
  return { throttle, brake, steer: Math.max(-1, Math.min(1, steer)), nitro: false };
}

/** Keep two cars from overlapping: push apart and trade a little speed. */
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = (a.def.length + b.def.length) * 0.42;
  if (d > 0.01 && d < min) {
    const push = (min - d) / 2;
    const nx = dx / d;
    const ny = dy / d;
    a.x -= nx * push;
    a.y -= ny * push;
    b.x += nx * push;
    b.y += ny * push;
    const avg = (a.speed + b.speed) / 2;
    a.speed = avg * 0.92;
    b.speed = avg * 0.92;
  }
}
