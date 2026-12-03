// The race: the grid, the countdown, laps, positions, boost pads, smoke and tyre marks.
// step() advances one fixed step and returns what happened as bit flags, so the caller can
// react without the world knowing about screens or sound. Nothing here allocates after
// createWorld returns, except the smoke puffs and tyre marks it recycles.

import { BOOST_PADS, CARS, DRIVE, FIELD, LAPS, RIVALS, TREES } from './config.js';
import { buildTrack, nearestPoint } from './track.js';
import { aiInput, createCar, separateCars, stepCar } from './cars.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_BOOST = 4;

/** Seconds the start lights hold before GO. */
export const COUNTDOWN = 3.2;

function mulberry32(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld(random) {
  const track = buildTrack();
  const cars = [];
  const smoke = [];
  const marks = [];
  for (let i = 0; i < 160; i += 1) smoke.push({ x: 0, y: 0, life: 0, max: 1, size: 6 });
  for (let i = 0; i < 220; i += 1) marks.push({ x: 0, y: 0, angle: 0, life: 0 });

  // Trees on the grass, kept off the road and off the start straight's sightline.
  const trees = [];
  const rng = random;
  let guard = 0;
  while (trees.length < TREES.count && guard < 900) {
    guard += 1;
    const x = 30 + rng() * (FIELD.width - 60);
    const y = 30 + rng() * (FIELD.height - 60);
    const near = nearestPoint(track, x, y, 0);
    if (Math.abs(near.lateral) < TREES.minGapFromRoad + 30) continue;
    let ok = true;
    for (const t of trees) {
      if (Math.hypot(t.x - x, t.y - y) < 42) {
        ok = false;
        break;
      }
    }
    if (ok) trees.push({ x, y, r: 13 + rng() * 9 });
  }

  const state = {
    track,
    cars,
    trees,
    smoke,
    marks,
    playerIndex: 0,
    running: false,
    countdown: COUNTDOWN,
    raceMs: 0,
    finished: false,
    winner: null,
    positions: [],
    boostFlash: 0,
  };

  function gridSpot(slot) {
    // Two abreast, just behind the start line (centreline index 0), facing down the straight.
    const p = track.points[0];
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const back = 26 + row * 46;
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    return {
      x: p.x - Math.cos(p.angle) * back + nx * side * 26,
      y: p.y - Math.sin(p.angle) * back + ny * side * 26,
      angle: p.angle,
    };
  }

  function reset(carIndex) {
    cars.length = 0;
    const chosen = CARS[carIndex];
    const grid = [chosen, ...RIVALS];
    // The player starts last (P6) so the race is a fight forward, not a parade.
    const order = [grid[1], grid[2], grid[3], grid[4], grid[5], grid[0]];
    for (let slot = 0; slot < order.length; slot += 1) {
      const spot = gridSpot(slot);
      const car = createCar(order[slot], spot.x, spot.y, spot.angle);
      car.lane = (slot % 2 === 0 ? -1 : 1) * (8 + (slot % 3) * 9);
      car.trackIndex = nearestPoint(track, spot.x, spot.y, 0).index;
      car.totalForward = -((slot / 2) * 46 + 26);
      cars.push(car);
    }
    state.playerIndex = 5;
    state.running = false;
    state.countdown = COUNTDOWN;
    state.raceMs = 0;
    state.finished = false;
    state.winner = null;
    state.boostFlash = 0;
    for (const s of smoke) s.life = 0;
    for (const m of marks) m.life = 0;
    updatePositions();
  }

  function updatePositions() {
    const ranked = [...cars].sort((a, b) => {
      // Finished cars rank by who crossed the line first; the rest by lap, then distance.
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.lap !== b.lap) return b.lap - a.lap;
      return b.totalForward - a.totalForward;
    });
    state.positions = ranked;
  }

  function onBoostPad(car) {
    const along = track.points[car.trackIndex].dist;
    for (const pad of BOOST_PADS) {
      const at = pad.at * track.length;
      let d = along - at;
      if (d < 0) d += track.length;
      if (d < pad.length) return true;
    }
    return false;
  }

  function puff(x, y) {
    for (const s of smoke) {
      if (s.life <= 0) {
        s.x = x;
        s.y = y;
        s.life = s.max = 0.55;
        s.size = 7 + rng() * 6;
        return;
      }
    }
  }

  function mark(x, y, angle) {
    for (const m of marks) {
      if (m.life <= 0) {
        m.x = x;
        m.y = y;
        m.angle = angle;
        m.life = 5;
        return;
      }
    }
  }

  /**
   * One fixed step. `input` is the player's { throttle, steer, drift }. Before GO the cars
   * sit on the grid; after the flag, the race runs until every car has done its laps.
   */
  function step(dt, input) {
    let events = 0;
    if (!state.running) {
      state.countdown -= dt;
      if (state.countdown <= 0) state.running = true;
      return events;
    }
    state.raceMs += dt * 1000;
    const player = cars[state.playerIndex];

    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      if (car.finished) continue;
      const drive = i === state.playerIndex ? input : aiInput(car, track, player, dt);
      const beforeLap = car.lap;
      stepCar(car, drive, track, dt);
      // Lap counting: a lap is a full loop of forward travel, never a shortcut.
      const lap = Math.floor(car.totalForward / track.length) + 1;
      if (lap > car.lap) {
        car.lap = lap;
        const now = state.raceMs;
        car.lastLapMs = now - car.lapStart;
        if (car.bestLapMs === 0 || car.lastLapMs < car.bestLapMs) car.bestLapMs = car.lastLapMs;
        car.lapStart = now;
        if (i === state.playerIndex) events |= EVENT_LAP;
      }
      if (car.lap > LAPS) {
        car.finished = true;
        car.finishTime = state.raceMs;
        if (!state.winner) state.winner = car;
        if (i === state.playerIndex) events |= EVENT_FINISH;
      }
      if (onBoostPad(car) && car.boosting === 0 && car.speed > 60) {
        car.boosting = DRIVE.boostSeconds;
        if (i === state.playerIndex) events |= EVENT_BOOST;
      }
      if (car.drifting) {
        puff(car.x - Math.cos(car.angle) * 14, car.y - Math.sin(car.angle) * 14);
        mark(car.x, car.y, car.angle);
      }
      if (car.offTrack && car.speed > 120) {
        puff(car.x, car.y);
      }
    }

    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        separateCars(cars[i], cars[j]);
      }
    }
    for (const s of smoke) if (s.life > 0) s.life -= dt;
    for (const m of marks) if (m.life > 0) m.life -= dt * 0.4;
    if (state.boostFlash > 0) state.boostFlash -= dt;
    if (events & EVENT_BOOST) state.boostFlash = 0.35;
    updatePositions();

    if (player.finished && !state.finished) {
      state.finished = true;
    }
    return events;
  }

  reset(0);
  return { state, reset, step };
}
