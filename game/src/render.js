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
  if (race.lapBannerTime > 0 && race.screen === SCREEN_RACE) drawLapBanner(ctx, race);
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
  drawScenery(ctx, race);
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
    // Spots too close to the ribbon are rejected, so no tree grows through
    // the asphalt the way the first scatter allowed.
    let seed = 1234567;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const track = race.track;
    const clearOfTrack = (x, y, d) => {
      for (let i = 0; i < track.count; i += 3) {
        const dx = track.xs[i] - x;
        const dy = track.ys[i] - y;
        if (dx * dx + dy * dy < d * d) return false;
      }
      return true;
    };
    treeSpots = [];
    let tries = 0;
    while (treeSpots.length < 110 && tries < 900) {
      tries += 1;
      const x = 50 + rnd() * (WORLD_W - 100);
      const y = 50 + rnd() * (WORLD_H - 100);
      if (!clearOfTrack(x, y, track.half + 34)) continue;
      treeSpots.push([x, y, 0.75 + rnd() * 0.7, rnd()]);
    }
  }
  for (const [x, y, s, tone] of treeSpots) {
    // Trunk, then a two-tone canopy with a sunlit crown.
    ctx.fillStyle = '#5b4632';
    ctx.fillRect(x - 2 * s, y + 6 * s, 4 * s, 9 * s);
    ctx.fillStyle = tone > 0.5 ? '#2c5d2a' : '#27512a';
    ctx.beginPath();
    ctx.arc(x, y, 17 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tone > 0.5 ? '#3f7d34' : '#356b2f';
    ctx.beginPath();
    ctx.arc(x - 5 * s, y - 5 * s, 11 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,220,0.10)';
    ctx.beginPath();
    ctx.arc(x - 8 * s, y - 9 * s, 6 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

let grassPatches = null;
function drawGrassPatches(ctx) {
  if (!grassPatches) {
    let seed = 987654;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    grassPatches = [];
    for (let i = 0; i < 46; i++) {
      grassPatches.push([rnd() * WORLD_W, rnd() * WORLD_H, 40 + rnd() * 90, rnd() > 0.5]);
    }
  }
  for (const [x, y, r, light] of grassPatches) {
    ctx.fillStyle = light ? 'rgba(255,255,200,0.05)' : 'rgba(0,60,0,0.06)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Fixed scenery the scatter cannot place: the bay itself in the infield, a
 * grandstand on the home straight, team tents and floodlights. Every spot
 * is hand-picked clear of the ribbon, so the furniture never touches the
 * racing line.
 */
function drawScenery(ctx, race) {
  drawGrassPatches(ctx);
  drawBay(ctx);
  drawGrandstand(ctx, 820, 1446);
  drawTent(ctx, 1850, 300, '#f87171');
  drawTent(ctx, 1962, 344, '#2dd4bf');
  drawTent(ctx, 700, 252, '#facc15');
  drawTent(ctx, 300, 356, '#c084fc');
  drawTent(ctx, 1052, 1096, '#fb923c');
  drawFloodlight(ctx, 250, 1336);
  drawFloodlight(ctx, 2184, 520);
  drawFloodlight(ctx, 1250, 330);
  drawFloodlight(ctx, 2252, 1150);
}

/** The crescent's water: sandy shore, blue bay, sparkle and one buoy. */
function drawBay(ctx) {
  const cx = 1300;
  const cy = 868;
  const rx = 252;
  const ry = 138;
  ctx.fillStyle = '#d9c28a';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx + 18, ry + 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2e6f9e';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath();
  ctx.ellipse(cx - 60, cy - 34, rx * 0.55, ry * 0.45, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  for (const [dx, dy, len] of [[-150, 30, 44], [-30, 66, 30], [90, -52, 38], [150, 44, 26]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx, cy + dy);
    ctx.lineTo(cx + dx + len, cy + dy);
    ctx.stroke();
  }
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(cx + 120, cy + 10, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillRect(cx + 113, cy + 6, 14, 3);
}

/** A roofed grandstand with tiered rows and a dotted crowd. */
function drawGrandstand(ctx, x, y) {
  const w = 640;
  const rows = 5;
  const rowH = 15;
  ctx.fillStyle = '#374151';
  ctx.fillRect(x - 10, y - 34, w + 20, 12);
  ctx.fillRect(x + 6, y - 22, 8, 22);
  ctx.fillRect(x + w - 14, y - 22, 8, 22);
  ctx.fillStyle = '#2dd4bf';
  ctx.fillRect(x - 10, y - 38, w + 20, 5);
  let seed = 4242;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const crowd = ['#f87171', '#facc15', '#60a5fa', '#f8fafc', '#4ade80', '#fb923c'];
  for (let r = 0; r < rows; r++) {
    const ry = y + r * rowH;
    ctx.fillStyle = r % 2 ? '#4b5563' : '#6b7280';
    ctx.fillRect(x + r * 10, ry, w - r * 20, rowH - 3);
    for (let px = x + r * 10 + 8; px < x + w - r * 10 - 6; px += 11) {
      if (rnd() > 0.78) continue;
      ctx.fillStyle = crowd[Math.floor(rnd() * crowd.length)];
      ctx.beginPath();
      ctx.arc(px + rnd() * 4, ry + 5 + rnd() * 4, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(x, y + rows * rowH, w, 10);
}

/** One team tent: pale walls, a coloured peaked roof, a soft shadow. */
function drawTent(ctx, x, y, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(x, y + 16, 46, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(x - 38, y, 76, 18);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 46, y + 2);
  ctx.lineTo(x, y - 30);
  ctx.lineTo(x + 46, y + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x - 3, y - 30, 6, 32);
}

/** A floodlight pole with a three-lamp head and a pool of light. */
function drawFloodlight(ctx, x, y) {
  ctx.fillStyle = 'rgba(255,255,190,0.05)';
  ctx.beginPath();
  ctx.ellipse(x, y + 26, 90, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#374151';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, y + 24);
  ctx.lineTo(x, y - 30);
  ctx.stroke();
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(x - 24, y - 42, 48, 14);
  ctx.fillStyle = '#fef9c3';
  for (const dx of [-16, 0, 16]) {
    ctx.beginPath();
    ctx.arc(x + dx, y - 35, 4.5, 0, Math.PI * 2);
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

/**
 * The chequered start/finish line across the ribbon at arc 0, bracketed by
 * white lines, with end posts flying chequered flags and the circuit name
 * painted on the asphalt just past it.
 */
function drawStartLine(ctx, track) {
  const p = pointAt(track, 0);
  const half = track.half;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(p.ty, p.tx));
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-half - 4, -13, (half + 4) * 2, 4);
  ctx.fillRect(-half - 4, 9, (half + 4) * 2, 4);
  const rows = 3;
  const cols = 10;
  const cw = (half * 2) / cols;
  const ch = 18 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-half + c * cw, -9 + r * ch, cw, ch);
    }
  }
  // End posts with little chequered flags.
  for (const side of [-1, 1]) {
    const px = side * (half + 12);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(px - 3, -26, 6, 52);
    for (let fr = 0; fr < 2; fr++) {
      for (let fc = 0; fc < 2; fc++) {
        ctx.fillStyle = (fr + fc) % 2 === 0 ? '#111' : '#fff';
        const fx = side > 0 ? px + 3 + fc * 6 : px - 15 + fc * 6;
        ctx.fillRect(fx, -26 + fr * 5, 6, 5);
      }
    }
  }
  ctx.restore();
  // The name painted on the road past the line, in worn white.
  const q = pointAt(track, 150);
  ctx.save();
  ctx.translate(q.x, q.y);
  ctx.rotate(Math.atan2(q.ty, q.tx));
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CRESCENT BAY', 0, 10);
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
  // Marks fade over their six-second life; bucket them by age so the whole
  // set strokes in a handful of paths instead of one path per mark.
  const buckets = [[], [], [], []];
  for (const m of race.skidMarks) {
    const f = Math.max(0, Math.min(1, (m.life ?? 6) / 6));
    buckets[Math.min(3, Math.floor(f * 4))].push(m);
  }
  ctx.lineWidth = 4;
  buckets.forEach((marks, i) => {
    if (!marks.length) return;
    ctx.strokeStyle = `rgba(20,20,20,${0.10 + i * 0.11})`;
    ctx.beginPath();
    for (const m of marks) {
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
    }
    ctx.stroke();
  });
}

function drawParticles(ctx, race) {
  for (const p of race.particles) {
    const a = Math.max(0, p.life / p.max);
    if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(253,224,71,${a})`;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    } else if (p.kind === 'gold') {
      // Surge trail: a hot pale core inside a soft gold halo, so a surging
      // car drags a ribbon of light behind it.
      ctx.fillStyle = `rgba(253,224,71,${a * 0.30})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,247,204,${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(205,205,205,${a * 0.5})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8 + (1 - a) * 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** The body outline for one silhouette, traced as a path (not yet filled). */
function traceBody(ctx, def) {
  const L = def.length;
  const W = def.width;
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
  // Surge glow first, so a surging car sits in a pool of gold light.
  if ((car.surge ?? 0) > 0) {
    ctx.fillStyle = 'rgba(253,224,71,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.95, W * 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(2, 4, L / 2 + 2, W / 2 + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body by nose shape, then light and shade clipped inside the outline,
  // so the silhouette gains a sunlit flank and a shadowed one.
  traceBody(ctx, def);
  ctx.fillStyle = def.color;
  ctx.fill();
  ctx.save();
  traceBody(ctx, def);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.beginPath();
  ctx.ellipse(-2, -W / 2, L / 2, W / 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.ellipse(-2, W / 2, L / 2, W / 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  traceBody(ctx, def);
  ctx.strokeStyle = def.dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Cabin / cockpit with a glass shine and the driver's initial on it.
  const cab = def.nose === 'open' ? 10 : 16;
  ctx.fillStyle = def.dark;
  ctx.beginPath();
  ctx.roundRect(-6, -W / 2 + 4, cab, W - 8, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(191,219,254,0.5)';
  ctx.beginPath();
  ctx.roundRect(-6 + cab * 0.35, -W / 2 + 6, cab * 0.55, W - 12, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(def.name[0], -6 + cab / 2, 1);
  ctx.textBaseline = 'alphabetic';
  // Headlights at the nose.
  ctx.fillStyle = 'rgba(254,249,195,0.95)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(L / 2 - 7, side * (W / 2 - 5), 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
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
  // Nitro flame while boosting; a surge burns longer and gold, with a hot
  // core inside the tongue, so a surge reads apart from plain nitro.
  if (car.boosting) {
    const surging = (car.surge ?? 0) > 0;
    const reach = surging ? 34 : 18;
    ctx.fillStyle = surging ? '#f59e0b' : '#22d3ee';
    ctx.beginPath();
    ctx.moveTo(-L / 2, -7); ctx.lineTo(-L / 2 - reach - Math.random() * 10, 0); ctx.lineTo(-L / 2, 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = surging ? '#fef08a' : '#a5f3fc';
    ctx.beginPath();
    ctx.moveTo(-L / 2, -4); ctx.lineTo(-L / 2 - reach * 0.55 - Math.random() * 6, 0); ctx.lineTo(-L / 2, 4);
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
  ctx.fillStyle = (player.surge ?? 0) > 0 ? '#fde047' : '#fff';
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
  if (race.screen === SCREEN_RACE || race.screen === SCREEN_COUNTDOWN) drawStandings(ctx, race);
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
  ctx.strokeStyle = 'rgba(15,23,42,0.85)';
  ctx.lineWidth = 13 / scale;
  ctx.beginPath();
  for (let i = 0; i <= track.count; i++) {
    const k = i % track.count;
    if (i === 0) ctx.moveTo(track.xs[k], track.ys[k]); else ctx.lineTo(track.xs[k], track.ys[k]);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 8 / scale;
  ctx.beginPath();
  for (let i = 0; i <= track.count; i++) {
    const k = i % track.count;
    if (i === 0) ctx.moveTo(track.xs[k], track.ys[k]); else ctx.lineTo(track.xs[k], track.ys[k]);
  }
  ctx.closePath();
  ctx.stroke();
  // Start-line tick, so the loop's beginning reads on the map too.
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(track.xs[0] - 16, track.ys[0] - 16, 32, 32);
  for (const car of race.cars) {
    ctx.fillStyle = car.isPlayer ? '#fff' : car.def.color;
    ctx.beginPath();
    ctx.arc(car.x, car.y, car.isPlayer ? 26 : 18, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 7 / scale;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Live standings tower: the whole field in running order with the gap back
 * to the leader, so position reads as a story, not just a number.
 */
function drawStandings(ctx, race) {
  const order = raceOrder(race);
  const leader = order[0];
  const x = 16;
  const y = 92;
  const w = 176;
  const rowH = 21;
  panel(ctx, x, y, w, 30 + order.length * rowH);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9ca3af';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('STANDINGS', x + 12, y + 19);
  order.forEach((car, i) => {
    const ry = y + 30 + i * rowH;
    if (car.isPlayer) {
      ctx.fillStyle = 'rgba(45,212,191,0.18)';
      ctx.beginPath();
      ctx.roundRect(x + 5, ry - 1, w - 10, rowH - 2, 5);
      ctx.fill();
    }
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.roundRect(x + 12, ry + 3, 10, 10, 2);
    ctx.fill();
    ctx.fillStyle = car.isPlayer ? '#fff' : '#d1d5db';
    ctx.font = car.isPlayer ? 'bold 13px sans-serif' : '13px sans-serif';
    ctx.fillText(`${i + 1}  ${car.def.name}`, x + 30, ry + 13);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9ca3af';
    ctx.font = '12px sans-serif';
    let gap;
    if (car.finished) gap = 'FIN';
    else if (i === 0) gap = '—';
    else {
      const d = leader.s - car.s;
      gap = d >= race.track.length ? `+${Math.floor(d / race.track.length)} LAP` : `${Math.round(d)}m`;
    }
    ctx.fillText(gap, x + w - 10, ry + 13);
    ctx.textAlign = 'left';
  });
}

/**
 * The big centre banner when the player's lap changes: LAP 2/3, or
 * FINAL LAP! on the last one. The race loop sets lapBannerTime to 1.8 and
 * counts it down; the banner fades in and out over that span.
 */
function drawLapBanner(ctx, race) {
  const t = race.lapBannerTime;
  const alpha = Math.max(0, Math.min(1, t * 2.5, (1.8 - t) * 4));
  if (alpha <= 0) return;
  const finalLap = race.lapBannerLap >= LAPS;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.font = 'bold 58px sans-serif';
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 8;
  const label = finalLap ? 'FINAL LAP!' : `LAP ${race.lapBannerLap}/${LAPS}`;
  ctx.strokeText(label, VIEW_W / 2, 196);
  ctx.fillStyle = finalLap ? '#fde047' : '#fff';
  ctx.fillText(label, VIEW_W / 2, 196);
  if (finalLap) {
    ctx.font = 'bold 19px sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText('Last lap — bring it home', VIEW_W / 2, 228);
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
