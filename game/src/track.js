// The circuit: a Catmull-Rom spline through TRACK_POINTS, sampled into a dense centreline.
// Every query the race needs — where the road is, which way it points, how sharp it is, how far
// along it a car has travelled — is answered from that one list of points.

import { ROAD_HALF, TRACK_POINTS, TRACK_SAMPLES_PER_SEGMENT } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/**
 * Build the track once: dense centreline points with a direction, a cumulative distance, a
 * curvature (radians of turn per pixel, signed), and the index of the point a car nearest to.
 * The start/finish line sits at centreline index 0, on the bottom straight.
 */
export function buildTrack() {
  const n = TRACK_POINTS.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    for (let s = 0; s < TRACK_SAMPLES_PER_SEGMENT; s += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, s / TRACK_SAMPLES_PER_SEGMENT));
    }
  }
  const count = raw.length;
  const points = [];
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const seg = Math.hypot(dx, dy);
    points.push({ x: a.x, y: a.y, angle: Math.atan2(dy, dx), dist: length, curve: 0 });
    length += seg;
  }
  // Curvature from the change of direction between neighbours, smoothed over a few points.
  for (let i = 0; i < count; i += 1) {
    const before = points[(i - 3 + count) % count];
    const after = points[(i + 3) % count];
    let turn = after.angle - before.angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    points[i].curve = turn / 6;
  }
  // Kerbs on the two sharpest corners (the hairpin and the fast right-hander): red/white
  // blocks along both road edges, so the corners read at a glance.
  const kerbs = [];
  const ranked = points
    .map((p, i) => ({ i, c: Math.abs(p.curve) }))
    .sort((a, b) => b.c - a.c);
  const peaks = [];
  for (const cand of ranked) {
    if (peaks.every((pk) => Math.min(Math.abs(cand.i - pk), count - Math.abs(cand.i - pk)) > 60)) {
      peaks.push(cand.i);
    }
    if (peaks.length === 2) break;
  }
  for (const peak of peaks) {
    for (const side of [1, -1]) {
      const indices = [];
      for (let k = -9; k <= 9; k += 1) indices.push((peak + k + count) % count);
      kerbs.push({ indices, side });
    }
  }
  return { points, count, length, roadHalf: ROAD_HALF, kerbs };
}

/**
 * Find the centreline index nearest to (x, y), searching only around `hint` (the last known
 * index) so a car is never teleported across the map. Returns { index, lateral, along } where
 * lateral is the signed distance off the centreline (positive = left of travel) and along is the
 * distance along the track at that point.
 */
export function nearestPoint(track, x, y, hint) {
  const { points, count } = track;
  let best = hint;
  let bestD2 = Infinity;
  const WINDOW = 24;
  for (let off = -WINDOW; off <= WINDOW; off += 1) {
    const i = (hint + off + count) % count;
    const dx = points[i].x - x;
    const dy = points[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const p = points[best];
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  const lateral = (x - p.x) * nx + (y - p.y) * ny;
  return { index: best, lateral, along: p.dist };
}

/** The centreline point `ahead` pixels past `index` (wraps around the loop). */
export function pointAhead(track, index, ahead) {
  const { points, count, length } = track;
  const target = (points[index].dist + ahead) % length;
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (points[mid].dist <= target) lo = mid;
    else hi = mid - 1;
  }
  return points[lo];
}

/** The sharpest curvature in the `ahead` pixels past `index`: what the driver must slow for. */
export function maxCurveAhead(track, index, ahead) {
  const { points, count, length } = track;
  let max = 0;
  let d = 0;
  let i = index;
  while (d < ahead) {
    const next = points[(i + 1) % count];
    d += Math.hypot(next.x - points[i].x, next.y - points[i].y);
    const c = Math.abs(points[i].curve);
    if (c > max) max = c;
    i = (i + 1) % count;
    if (i === index) break;
  }
  return max;
}

/** Distance along the track from centreline index `from` to `to`, going forward (0..length). */
export function forwardDistance(track, from, to) {
  const { points, length } = track;
  let d = points[to].dist - points[from].dist;
  if (d < 0) d += length;
  return d;
}
