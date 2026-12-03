// One car: arcade physics with a drift slide, grass slowdown, boost pads and car-to-car bumps.
// The same step runs the player's car and every rival; only the steering input differs — a
// human's keys for the player, a racing line for the AI.

import { DRIVE, KMH } from './config.js';
import { forwardDistance, maxCurveAhead, nearestPoint, pointAhead } from './track.js';

/** Car body size, in pixels: long enough to read as a car, narrow enough to fit two abreast. */
export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;

export function createCar(spec, x, y, angle) {
  return {
    name: spec.name,
    color: spec.color,
    dark: spec.dark,
    number: spec.number,
    skill: spec.skill ?? 1,
    accel: spec.accel,
    topSpeed: spec.topSpeed,
    grip: spec.grip,
    turn: spec.turn,
    x,
    y,
    angle,
    speed: 0,
    vx: 0,
    vy: 0,
    drifting: false,
    boosting: 0,
    offTrack: false,
    smoke: 0,
    // Race progress, filled in by world.js: centreline index, total forward distance, lap.
    trackIndex: 0,
    totalForward: 0,
    lap: 1,
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    // AI only: where this car aims across the road, and its rubber-band factor.
    lane: 0,
    pace: 1,
  };
}

/**
 * One fixed step of driving. `input` is { throttle: -1..1, steer: -1..1, drift: boolean }.
 * Returns nothing; the car's position, speed and flags are updated in place.
 */
export function stepCar(car, input, track, dt) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const forwardSpeed = car.vx * fx + car.vy * fy;

  // Throttle and brake along the nose.
  if (input.throttle > 0) {
    const top = car.boosting > 0 ? DRIVE.boostTop : car.topSpeed;
    if (forwardSpeed < top) {
      const a = car.boosting > 0 ? DRIVE.boostAccel : car.accel;
      car.vx += fx * a * input.throttle * dt;
      car.vy += fy * a * input.throttle * dt;
    }
  } else if (input.throttle < 0) {
    if (forwardSpeed > 8) {
      car.vx -= fx * DRIVE.brake * dt;
      car.vy -= fy * DRIVE.brake * dt;
    } else if (forwardSpeed > -DRIVE.reverseTop) {
      car.vx += fx * car.accel * 0.55 * input.throttle * dt;
      car.vy += fy * car.accel * 0.55 * input.throttle * dt;
    }
  }

  // Steering bites harder the faster the car goes, then eases off near top speed.
  const speedAbs = Math.hypot(car.vx, car.vy);
  const steerAuthority = Math.min(1, speedAbs / 170) * (1 - Math.min(0.35, (speedAbs / car.topSpeed) * 0.35));
  const turnRate = input.steer * car.turn * steerAuthority;
  car.angle += turnRate * dt * (forwardSpeed < -4 ? -1 : 1);

  // Grip pulls the velocity back toward the nose; less grip (or a drift) lets the tail slide.
  const grip = input.drift ? car.grip * 0.45 : car.grip;
  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  const fwd = car.vx * nx + car.vy * ny;
  const lat = car.vx * -ny + car.vy * nx;
  const latKept = lat * Math.exp(-grip * dt);
  car.vx = nx * fwd + -ny * latKept;
  car.vy = ny * fwd + nx * latKept;
  car.drifting = input.drift && speedAbs > 200 && Math.abs(lat) > 60;

  // Drag and the grass: off the asphalt the car washes wide and slow.
  const drag = car.offTrack ? DRIVE.grassDrag : DRIVE.drag;
  const dragFactor = Math.exp(-drag * dt);
  car.vx *= dragFactor;
  car.vy *= dragFactor;
  if (car.offTrack) {
    const top = DRIVE.grassTop;
    const s = Math.hypot(car.vx, car.vy);
    if (s > top) {
      car.vx *= top / s;
      car.vy *= top / s;
    }
  }
  if (car.boosting > 0) car.boosting = Math.max(0, car.boosting - dt);

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Where the car is on the track now, and whether it is on the grass.
  const near = nearestPoint(track, car.x, car.y, car.trackIndex);
  const before = car.trackIndex;
  car.trackIndex = near.index;
  car.offTrack = Math.abs(near.lateral) > track.roadHalf + 4;
  const moved = forwardDistance(track, before, near.index);
  if (moved < track.length / 2) car.totalForward += moved;
}

/** Speed in km/h, for the HUD. */
export function speedKmh(car) {
  return Math.round(car.speed * KMH);
}

/**
 * The AI driver: pure pursuit of a point ahead on the racing line, slowing for the sharpest
 * corner coming up (braking early is what wins the hairpin), with a rubber band that keeps the
 * field close for a whole race. Returns { throttle, steer, drift } like a human's input.
 */
export function aiInput(car, track, player, dt) {
  const look = 90 + car.speed * 0.45;
  const target = pointAhead(track, car.trackIndex, look);
  const tx = target.x + -Math.sin(target.angle) * car.lane;
  const ty = target.y + Math.cos(target.angle) * car.lane;
  const dx = tx - car.x;
  const dy = ty - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Slow for the corner ahead: the sharper it is, the earlier the brake. Corner speed comes
  // from the lateral grip budget: v = sqrt(aLat / kappa), kappa from the centreline curvature.
  const curve = maxCurveAhead(track, car.trackIndex, 300);
  const spacing = track.length / track.count;
  const kappa = curve / spacing;
  const cornerSpeed = kappa > 0.0006 ? Math.min(car.topSpeed, Math.sqrt(700 / kappa)) : car.topSpeed;
  let top = Math.min(car.topSpeed, cornerSpeed) * car.pace;

  // Rubber band: a rival far ahead of the player eases off, one far behind pushes on.
  if (player && !player.finished) {
    const gap = player.totalForward - car.totalForward;
    if (gap > 500) top *= 1.05;
    else if (gap < -500) top *= 0.96;
  }
  const throttle = car.speed < top ? 1 : 0;
  return { throttle, steer, drift: Math.abs(diff) > 0.55 && car.speed > 260 };
}

/** Push two overlapping cars apart and trade a little speed: a bump, not a pile-up. */
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR_LENGTH * 0.85;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const ux = dx / d;
  const uy = dy / d;
  a.x -= ux * push;
  a.y -= uy * push;
  b.x += ux * push;
  b.y += uy * push;
  const swap = 0.12;
  const avx = a.vx;
  const avy = a.vy;
  a.vx = a.vx * (1 - swap) + b.vx * swap;
  a.vy = a.vy * (1 - swap) + b.vy * swap;
  b.vx = b.vx * (1 - swap) + avx * swap;
  b.vy = b.vy * (1 - swap) + avy * swap;
}
