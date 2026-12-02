// The Crescent Bay circuit: a closed Catmull-Rom spline through the control
// points, sampled into a dense ribbon so cars can ask "where am I on the
// track?" every frame. All distances are arc length along the centreline.

import { TRACK_POINTS, TRACK_HALF } from './config.js';

/** Samples per spline segment; 14 segments gives about 840 ribbon points. */
const SAMPLES_PER_SEGMENT = 60;

/**
 * Build the sampled track once. Returns the points, the tangent at each
 * point, the arc length at each point and the total length.
 */
export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const xs = [];
  const ys = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let t = 0; t < SAMPLES_PER_SEGMENT; t++) {
      const u = t / SAMPLES_PER_SEGMENT;
      const u2 = u * u;
      const u3 = u2 * u;
      xs.push(0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * u
        + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2
        + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3));
      ys.push(0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * u
        + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2
        + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3));
    }
  }
  const count = xs.length;
  const tx = new Float64Array(count);
  const ty = new Float64Array(count);
  const arc = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    const a = i;
    const b = (i + 1) % count;
    let dx = xs[b] - xs[a];
    let dy = ys[b] - ys[a];
    const len = Math.hypot(dx, dy) || 1;
    tx[i] = dx / len;
    ty[i] = dy / len;
    arc[i + 1] = arc[i] + len;
  }
  return {
    xs, ys, tx, ty, arc,
    count,
    length: arc[count],
    half: TRACK_HALF,
  };
}

/** Signed distance along the track from a to b, in (-L/2, L/2]. */
export function signedDelta(track, a, b) {
  const L = track.length;
  let d = (a - b) % L;
  if (d > L / 2) d -= L;
  if (d <= -L / 2) d += L;
  return d;
}

/** Wrap an arc distance onto [0, length). */
export function wrapS(track, s) {
  const L = track.length;
  s %= L;
  return s < 0 ? s + L : s;
}

/** Point on the centreline at arc distance s (wrapped). */
export function pointAt(track, s) {
  s = wrapS(track, s);
  const arc = track.arc;
  let lo = 0;
  let hi = track.count;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (arc[mid] <= s) lo = mid; else hi = mid;
  }
  const seg = Math.max(arc[lo + 1] - arc[lo], 0.0001);
  const f = (s - arc[lo]) / seg;
  const a = lo;
  const b = (lo + 1) % track.count;
  return {
    x: track.xs[a] + (track.xs[b] - track.xs[a]) * f,
    y: track.ys[a] + (track.ys[b] - track.ys[a]) * f,
    tx: track.tx[a],
    ty: track.ty[a],
    index: a,
  };
}

/**
 * Nearest centreline sample to (x, y). `hint` is the last known index, so
 * the search walks a window around it and only falls back to a full scan
 * when the car has jumped (a reset). Returns arc distance, lateral offset
 * (positive to the left of travel) and the sample index.
 */
export function nearestOnTrack(track, x, y, hint) {
  let best = -1;
  let bestD2 = Infinity;
  const count = track.count;
  const scan = (i) => {
    const dx = track.xs[i] - x;
    const dy = track.ys[i] - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  };
  if (Number.isInteger(hint) && hint >= 0 && hint < count) {
    for (let k = -48; k <= 48; k++) scan((hint + k + count) % count);
    // The window only trusts a close hit; a far one means a jump.
    if (bestD2 > 220 * 220) { best = -1; bestD2 = Infinity; }
  }
  if (best < 0) {
    for (let i = 0; i < count; i += 2) scan(i);
    for (let k = -2; k <= 2; k++) scan((best + k + count) % count);
  }
  const i = best;
  const j = (i + 1) % count;
  // Project onto the segment for a smooth arc distance.
  const ex = track.xs[j] - track.xs[i];
  const ey = track.ys[j] - track.ys[i];
  const segLen = Math.hypot(ex, ey) || 1;
  let f = ((x - track.xs[i]) * ex + (y - track.ys[i]) * ey) / (segLen * segLen);
  f = Math.max(0, Math.min(1, f));
  const px = track.xs[i] + ex * f;
  const py = track.ys[i] + ey * f;
  // Lateral: cross product of tangent and offset, positive left of travel.
  const lateral = (x - px) * (-track.ty[i]) + (y - py) * track.tx[i];
  return { s: track.arc[i] + segLen * f, lateral, index: i, dist: Math.hypot(x - px, y - py) };
}

/** Is (x, y) on the asphalt? True within the ribbon half-width. */
export function onTrack(track, x, y, hint) {
  return nearestOnTrack(track, x, y, hint).dist <= track.half;
}

/** Heading of the centreline at arc distance s, in radians. */
export function headingAt(track, s) {
  const p = pointAt(track, s);
  return Math.atan2(p.ty, p.tx);
}
