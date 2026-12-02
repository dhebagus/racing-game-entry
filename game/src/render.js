// Everything the player sees: the Crescent Bay circuit, the six cars drawn
// as distinct silhouettes, the particles, the HUD that stays off the road,
// the minimap, and the title / countdown / pause / results / game-over
// screens. All art is drawn in code; there are no image assets.

import { LAPS, WORLD_H, WORLD_W } from './config.js';
import { pointAt, wrapS } from './track.js';
import {
  COUNTDOWN, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_RACE,
  SCREEN_RESULTS, SCREEN_TITLE, playerPlace, raceOrder,
} from './race.js';

/** Canvas backing size; the page scales it to the window. */
export const VIEW_W = 1280;
export const VIEW_H = 800;

/** Clickable buttons on the current screen: {x, y, w, h, id}. Rebuilt each frame. */
let buttons = [];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = VIEW_W * dpr;
  canvas.height = VIEW_H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, canvas };
}

/** Which button, if any, sits under canvas point (x, y)? */
export function buttonAt(x, y) {
  for (const b of buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
  }
  return null;
}

function fmtTime(t) {
  if (!Number.isFinite(t) || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function kmh(speed) {
  return Math.round(Math.abs(speed) * 0.55);
}

/** Camera: follow the player, zoomed out a little at speed, clamped to the world. */
function cameraFor(race) {
  const p = race.player ?? race.cars[0];
  const speedRatio = p ? Math.min(Math.abs(p.speed) / 640, 1) : 0;
  const zoom = 0.92 - speedRatio * 0.14;
  const cx = p ? p.x : WORLD_W / 2;
  const cy = p ? p.y : WORLD_H / 2;
  const vw = VIEW_W / zoom;
  const vh = VIEW_H / zoom;
  const x = Math.max(0, Math.min(WORLD_W - vw, cx - vw / 2));
  const y = Math.max(0, Math.min(WORLD_H - vh, cy - vh / 2));
  return { x, y, zoom };
}

/** Draw the whole frame for the race's current screen. */
export function draw(renderer, race, input) {
  const { ctx } = renderer;
  buttons = [];
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (race.screen === SCREEN_TITLE) {
    // The title shows the whole circuit from above, so the track reads in one look.
    const scale = Math.min(VIEW_W / WORLD_W, VIEW_H / WORLD_H);
    ctx.save();
    ctx.scale(scale, scale);
    drawWorld(ctx, race, null);
    ctx.restore();
    drawTitle(ctx, race);
    return;
  }
  const cam = cameraFor(race);
  ctx.save();
  ctx.translate(-cam.x * cam.zoom, -cam.y * cam.zoom);
  ctx.scale(cam.zoom, cam.zoom);
  drawWorld(ctx, race, cam);
  ctx.restore();
  drawHud(ctx, race);
  if (race.screen === SCREEN_COUNTDOWN) drawCountdown(ctx, race);
  if (race.screen === SCREEN_PAUSED) drawPaused(ctx, race);
  if (race.screen === SCREEN_RESULTS) drawResults(ctx, race);
  if (race.screen === SCREEN_OVER) drawGameOver(ctx, race);
  if (race.message && race.messageTime > 0) drawFlash(ctx, race);
}

// ---- the world: grass, ribbon, kerbs, start line, pads, bolts, cars ----

function drawWorld(ctx, race, cam) {
  const track = race.track;
  // Grass with a mown chequer of faint stripes.
  ctx.fillStyle = '#3f7a3a';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let x = 0; x < WORLD_W; x += 160) ctx.fillRect(x, 0, 80, WORLD_H);
  for (let y = 0; y < WORLD_H; y += 160) ctx.fillRect(0, y, WORLD_W, 80);
  drawTrees(ctx, race);
  drawRibbon(ctx, track);
  drawStartLine(ctx, track);
  drawPadsAndBolts(ctx, race);
  drawSkids(ctx, race);
  const order = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of order) drawCar(ctx, car);
  drawParticles(ctx, race);
}

let treeSpots = null;
function drawTrees(ctx, race) {
  if (!treeSpots) {
    // Deterministic scatter: a fixed seed so the world never reshuffles.
    let seed = 1234567;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    treeSpots = [];
    for (let i = 0; i < 90; i++) {
      const x = 60 + rnd() * (WORLD_W - 120);
      const y = 60 + rnd() * (WORLD_H - 120);
      treeSpots.push([x, y]);
    }
  }
  ctx.fillStyle = '#2c5d2a';
  for (const [x, y] of treeSpots) {
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#3c7a35';
  for (const [x, y] of treeSpots) {
    ctx.beginPath();
    ctx.arc(x - 4, y - 4, 10, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The asphalt ribbon with edge lines and red-white kerbs on the bends. */
function drawRibbon(ctx, track) {
  const n = track.count;
  const trace = (half, close) => {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const k = i % n;
      const x = track.xs[k] + -track.ty[k] * half;
      const y = track.ys[k] + track.tx[k] * half;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    if (close) ctx.closePath();
  };
  // Outer grass verge, then asphalt.
  trace(track.half + 14, true);
  ctx.fillStyle = '#5d8a4a';
  ctx.fill();
  trace(track.half, true);
  ctx.fillStyle = '#3a3f47';
  ctx.fill();
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const k = i % n;
    if (i === 0) ctx.moveTo(track.xs[k], track.ys[k]); else ctx.lineTo(track.xs[k], track.ys[k]);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Edge lines.
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 2.5;
  trace(track.half - 3, true);
  ctx.stroke();
  trace(-track.half + 3, true);
  ctx.stroke();
  // Kerbs on the tight bends: red-white blocks along both edges.
  drawKerbs(ctx, track);
}

function drawKerbs(ctx, track) {
  const n = track.count;
  for (let i = 0; i < n; i += 6) {
    const j = (i + 3) % n;
    const bend = Math.abs(track.tx[i] * track.ty[j] - track.ty[i] * track.tx[j]);
    if (bend < 0.16) continue; // straight: no kerb
    const red = Math.floor(i / 6) % 2 === 0;
    ctx.fillStyle = red ? '#d33' : '#f2f2f2';
    for (const side of [-1, 1]) {
      const x = track.xs[i] + -track.ty[i] * side * (track.half - 2);
      const y = track.ys[i] + track.tx[i] * side * (track.half - 2);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(track.ty[i], track.tx[i]));
      ctx.fillRect(-7, -4, 14, 8);
      ctx.restore();
    }
  }
}

/** The chequered start/finish line across the ribbon at arc 0. */
function drawStartLine(ctx, track) {
  const p = pointAt(track, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(p.ty, p.tx));
  const half = track.half;
  const rows = 2;
  const cols = 8;
  const cw = (half * 2) / cols;
  const ch = 14 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-half + c * cw, -7 + r * ch, cw, ch);
    }
  }
  ctx.restore();
}

function drawPadsAndBolts(ctx, race) {
  const track = race.track;
  for (const pad of race.pads) {
    if (pad.cooldown > 0) continue;
    const p = pointAt(track, pad.s);
    const nx = -p.ty;
    const ny = p.tx;
    ctx.save();
    ctx.translate(p.x + nx * pad.lateral, p.y + ny * pad.lateral);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.fillStyle = 'rgba(34,211,238,0.85)';
    ctx.beginPath();
    ctx.moveTo(-16, -12); ctx.lineTo(16, 0); ctx.lineTo(-16, 12); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0e7490';
    ctx.beginPath();
    ctx.moveTo(-8, -7); ctx.lineTo(10, 0); ctx.lineTo(-8, 7); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  for (const bolt of race.bolts) {
    if (bolt.taken) continue;
    const p = pointAt(track, bolt.s);
    const nx = -p.ty;
    const ny = p.tx;
    const x = p.x + nx * bolt.lateral;
    const y = p.y + ny * bolt.lateral;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#a16207';
    ctx.lineWidth = 2;
    ctx.fillRect(-9, -9, 18, 18);
    ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();
    ctx.fillStyle = '#713f12';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', x, y + 1);
  }
}

function drawSkids(ctx, race) {
  ctx.strokeStyle = 'rgba(20,20,20,0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (const m of race.skidMarks) {
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
  }
  ctx.stroke();
}

function drawParticles(ctx, race) {
  for (const p of race.particles) {
    const a = Math.max(0, p.life / p.max);
    if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(253,224,71,${a})`;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    } else {
      ctx.fillStyle = `rgba(200,200,200,${a * 0.5})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10 + (1 - a) * 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * One car, drawn by silhouette: nose shape, cabin, spoiler and number
 * differ per car, so the field reads apart at a glance. The player carries
 * a white ring so they are findable in a crowd.
 */
function drawCar(ctx, car) {
  const def = car.def;
  const L = def.length;
  const W = def.width;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading + car.drift * 0.35);
  if (car.invulnerable > 0 && Math.floor(performance.now() / 120) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(2, 4, L / 2 + 2, W / 2 + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body by nose shape.
  ctx.fillStyle = def.color;
  ctx.strokeStyle = def.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (def.nose === 'dart') {
    ctx.moveTo(L / 2, 0); ctx.lineTo(L / 2 - 10, -W / 2); ctx.lineTo(-L / 2, -W / 2);
    ctx.lineTo(-L / 2, W / 2); ctx.lineTo(L / 2 - 10, W / 2);
  } else if (def.nose === 'wedge') {
    ctx.moveTo(L / 2, 0); ctx.lineTo(L / 2 - 16, -W / 2); ctx.lineTo(-L / 2 + 4, -W / 2);
    ctx.lineTo(-L / 2, W / 2); ctx.lineTo(L / 2 - 16, W / 2);
  } else if (def.nose === 'open') {
    ctx.moveTo(L / 2, -3); ctx.lineTo(L / 2 - 6, -W / 2); ctx.lineTo(-L / 2, -W / 2);
    ctx.lineTo(-L / 2, W / 2); ctx.lineTo(L / 2 - 6, W / 2); ctx.lineTo(L / 2, 3);
  } else if (def.nose === 'box') {
    ctx.rect(-L / 2, -W / 2, L, W);
  } else {
    // hatch and coupe: rounded nose.
    ctx.moveTo(L / 2 - 8, -W / 2); ctx.quadraticCurveTo(L / 2 + 2, 0, L / 2 - 8, W / 2);
    ctx.lineTo(-L / 2, W / 2); ctx.lineTo(-L / 2, -W / 2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cabin / cockpit.
  ctx.fillStyle = def.dark;
  const cab = def.nose === 'open' ? 10 : 16;
  ctx.beginPath();
  ctx.roundRect(-6, -W / 2 + 4, cab, W - 8, 4);
  ctx.fill();
  // Spoiler on the racier shapes.
  if (def.nose === 'dart' || def.nose === 'wedge' || def.nose === 'open') {
    ctx.fillStyle = def.dark;
    ctx.fillRect(-L / 2 - 2, -W / 2 - 2, 5, W + 4);
  }
  // Wheels.
  ctx.fillStyle = '#111';
  for (const [wx, wy] of [[L / 3, -W / 2 - 2], [L / 3, W / 2 - 2], [-L / 3, -W / 2 - 2], [-L / 3, W / 2 - 2]]) {
    ctx.fillRect(wx - 5, wy - 2, 10, 4);
  }
  // Nitro flame while boosting; a surge burns gold instead of cyan, so a
  // surge reads apart from plain nitro at a glance.
  if (car.boosting) {
    ctx.fillStyle = (car.surge ?? 0) > 0 ? '#fde047' : '#22d3ee';
    ctx.beginPath();
    ctx.moveTo(-L / 2, -6); ctx.lineTo(-L / 2 - 18 - Math.random() * 10, 0); ctx.lineTo(-L / 2, 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Player ring, drawn unrotated so it reads as a marker.
  if (car.isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, def.length * 0.75, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

// ---- HUD: lap, speed, position, score, lives, heat, minimap ----

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,14,20,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHud(ctx, race) {
  const player = race.player;
  if (!player) return;
  const place = playerPlace(race);
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap and position.
  panel(ctx, 16, 14, 250, 64);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'left';
  const lap = Math.min(Math.max(player.lap, 1), LAPS);
  ctx.fillText(`LAP ${lap}/${LAPS}`, 30, 42);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = place === 1 ? '#fde047' : '#fff';
  ctx.fillText(`P${place}/6`, 30, 68);
  ctx.fillStyle = '#9ca3af';
  ctx.font = '14px sans-serif';
  ctx.fillText(`HEAT ${race.heat}`, 170, 42);
  ctx.fillText(`SCORE ${race.score}`, 170, 66);
  // Top-centre: speed.
  panel(ctx, VIEW_W / 2 - 90, 14, 180, 64);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${kmh(player.speed)}`, VIEW_W / 2, 50);
  ctx.fillStyle = '#9ca3af';
  ctx.font = '13px sans-serif';
  ctx.fillText('km/h', VIEW_W / 2, 70);
  // Nitro gauge under the speed.
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(VIEW_W / 2 - 70, 84, 140, 8);
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(VIEW_W / 2 - 70, 84, 140 * (player.nitro / 3), 8);
  // Drift Surge meter: it fills while the player drifts hard, and a full
  // meter means SPACE fires a surge instead of plain nitro.
  const charge = player.driftCharge ?? 0;
  const surging = (player.surge ?? 0) > 0;
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(VIEW_W / 2 - 70, 98, 140, 8);
  ctx.fillStyle = surging ? '#fde047' : charge >= 1 ? '#facc15' : '#a78bfa';
  ctx.fillRect(VIEW_W / 2 - 70, 98, 140 * charge, 8);
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  if (surging) {
    ctx.fillStyle = '#fde047';
    ctx.fillText('SURGE!', VIEW_W / 2, 120);
  } else if (charge >= 1) {
    ctx.fillStyle = '#fde047';
    ctx.fillText('SURGE READY — SPACE!', VIEW_W / 2, 120);
  } else {
    ctx.fillStyle = '#9ca3af';
    ctx.fillText('DRIFT', VIEW_W / 2, 120);
  }
  // Top-right: lives + minimap.
  panel(ctx, VIEW_W - 236, 14, 220, 64);
  ctx.textAlign = 'right';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#f87171';
  ctx.fillText('♥'.repeat(Math.max(0, race.lives)) + '♡'.repeat(Math.max(0, 3 - race.lives)), VIEW_W - 30, 42);
  ctx.fillStyle = '#9ca3af';
  ctx.font = '13px sans-serif';
  ctx.fillText(`BEST LAP ${fmtTime(player.bestLap)}`, VIEW_W - 30, 66);
  drawMinimap(ctx, race);
  // Bottom hint in its own pill, only while racing, so it never sits on the road.
  if (race.screen === SCREEN_RACE || race.screen === SCREEN_COUNTDOWN) {
    ctx.font = 'bold 15px sans-serif';
    const hint = '↑ accelerate · ↓ brake · ← → steer · SPACE nitro / surge · P pause · drift to charge SURGE';
    const tw = ctx.measureText(hint).width;
    panel(ctx, VIEW_W / 2 - tw / 2 - 14, VIEW_H - 36, tw + 28, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.textAlign = 'center';
    ctx.fillText(hint, VIEW_W / 2, VIEW_H - 18);
  }
}

/** The whole circuit shrunk into the corner, with every car as a dot. */
function drawMinimap(ctx, race) {
  const track = race.track;
  const w = 190;
  const h = 130;
  const x0 = VIEW_W - w - 16;
  const y0 = 92;
  const scale = Math.min(w / WORLD_W, h / WORLD_H);
  panel(ctx, x0 - 8, y0 - 8, w + 16, h + 16);
  ctx.save();
  ctx.translate(x0, y0);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 8 / scale;
  ctx.beginPath();
  for (let i = 0; i <= track.count; i++) {
    const k = i % track.count;
    if (i === 0) ctx.moveTo(track.xs[k], track.ys[k]); else ctx.lineTo(track.xs[k], track.ys[k]);
  }
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.isPlayer ? '#fff' : car.def.color;
    ctx.beginPath();
    ctx.arc(car.x, car.y, car.isPlayer ? 26 : 18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---- screens ----

function drawFlash(ctx, race) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, race.messageTime);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 6;
  ctx.strokeText(race.message, VIEW_W / 2, 150);
  ctx.fillText(race.message, VIEW_W / 2, 150);
  ctx.restore();
}

function drawCountdown(ctx, race) {
  const n = Math.ceil(race.countdown);
  const label = race.countdown > 0.2 ? String(n) : 'GO!';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Three lights.
  for (let i = 0; i < 3; i++) {
    const on = race.countdown < COUNTDOWN - i * 1.0;
    ctx.fillStyle = on ? '#ef4444' : '#374151';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2 - 70 + i * 70, 210, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 92px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, VIEW_W / 2, 380);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = '#d1d5db';
  ctx.fillText('Hold ↑ to launch — brake early for the hairpin', VIEW_W / 2, 430);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#9ca3af';
  ctx.fillText('SPACE = nitro · drift hard to charge SURGE · P pauses · M mutes', VIEW_W / 2, 462);
}

function bigButton(ctx, id, label, x, y, w = 260, h = 56) {
  panel(ctx, x, y, w, h);
  ctx.fillStyle = '#2dd4bf';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.fillStyle = '#062f2b';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + 36);
  buttons.push({ x, y, w, h, id });
}

function drawTitle(ctx, race) {
  ctx.fillStyle = 'rgba(6,12,10,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2dd4bf';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('CRESCENT BAY', VIEW_W / 2, 190);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('GRAND PRIX', VIEW_W / 2, 248);
  ctx.fillStyle = '#d1d5db';
  ctx.font = '20px sans-serif';
  ctx.fillText('3 laps · 6 cars · 1 crescent-shaped circuit · brake early, win late', VIEW_W / 2, 292);
  ctx.fillText('Nitro pads glow cyan — grab them, and mind the hairpin wall.', VIEW_W / 2, 322);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('TWIST: drift hard to charge SURGE — SPACE with a full meter fires a gold burst.', VIEW_W / 2, 350);
  bigButton(ctx, 'start', 'START RACE  (Enter)', VIEW_W / 2 - 130, 384);
  drawControlsPanel(ctx, VIEW_W / 2 - 260, 464, 520);
  if (race.best > 0) {
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`BEST SCORE ${race.best}`, VIEW_W / 2, 716);
  }
}

/** The full key map in one boxed panel, so the controls read in one look. */
function drawControlsPanel(ctx, x, y, w) {
  const rows = [
    ['↑ / W', 'Accelerate'],
    ['↓ / S', 'Brake'],
    ['← → / A D', 'Steer'],
    ['SPACE', 'Nitro — or Surge with a full drift meter'],
    ['P', 'Pause'],
    ['M', 'Sound on / off'],
    ['Mouse', 'Menus & buttons — click to start, pause, retry'],
  ];
  const h = 34 + rows.length * 24 + 12;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2dd4bf';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('CONTROLS', x + w / 2, y + 26);
  ctx.textAlign = 'left';
  rows.forEach(([key, action], i) => {
    const ry = y + 54 + i * 24;
    ctx.fillStyle = '#2dd4bf';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(key, x + 24, ry);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = '16px sans-serif';
    ctx.fillText(action, x + 150, ry);
  });
}

function drawPaused(ctx, race) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VIEW_W / 2, 300);
  bigButton(ctx, 'resume', 'RESUME  (P)', VIEW_W / 2 - 130, 360);
  bigButton(ctx, 'restart', 'RESTART RACE', VIEW_W / 2 - 130, 432);
  bigButton(ctx, 'quit', 'QUIT TO TITLE', VIEW_W / 2 - 130, 504);
  ctx.fillStyle = '#d1d5db';
  ctx.font = '16px sans-serif';
  ctx.fillText('↑/W accelerate · ↓/S brake · ←→/A D steer · SPACE nitro / surge · M sound', VIEW_W / 2, 596);
  ctx.fillStyle = '#fde047';
  ctx.fillText('Drift hard to charge SURGE — SPACE fires it when the meter is full.', VIEW_W / 2, 622);
}

function drawResults(ctx, race) {
  const r = race.results;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 260, 130, 520, 430);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText(r.place === 1 ? 'YOU WIN!' : `FINISHED P${r.place}`, VIEW_W / 2, 200);
  ctx.fillStyle = '#fff';
  ctx.font = '22px sans-serif';
  ctx.fillText(`Heat ${r.heat} · Best lap ${fmtTime(r.bestLap)}`, VIEW_W / 2, 244);
  ctx.fillText(`Position ${r.points.base}  +  best lap ${r.points.bonus}  =  ${r.points.total} pts`, VIEW_W / 2, 280);
  ctx.fillStyle = '#d1d5db';
  ctx.font = '20px sans-serif';
  ctx.fillText('Top 3', VIEW_W / 2, 322);
  r.finished.forEach((car, i) => {
    ctx.fillStyle = car.def.color;
    ctx.fillText(`${i + 1}. ${car.def.name}${car.isPlayer ? '  (YOU)' : ''}`, VIEW_W / 2, 352 + i * 30);
  });
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`TOTAL SCORE ${r.total}`, VIEW_W / 2, 470);
  bigButton(ctx, 'next', 'NEXT HEAT  (Enter)', VIEW_W / 2 - 130, 492);
}

function drawGameOver(ctx, race) {
  ctx.fillStyle = 'rgba(20,0,0,0.65)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f87171';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText('GAME OVER', VIEW_W / 2, 260);
  ctx.fillStyle = '#fff';
  ctx.font = '22px sans-serif';
  ctx.fillText(`The wall won this time. Score ${race.score} · Heat ${race.heat}`, VIEW_W / 2, 310);
  ctx.fillStyle = '#d1d5db';
  ctx.font = '18px sans-serif';
  ctx.fillText('Three lives, all spent on the barriers. Brake earlier next time.', VIEW_W / 2, 342);
  bigButton(ctx, 'retry', 'RACE AGAIN  (Enter)', VIEW_W / 2 - 130, 400);
  bigButton(ctx, 'quit', 'QUIT TO TITLE', VIEW_W / 2 - 130, 472);
}
