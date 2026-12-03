// The screenshot scenes behind ?shot=race|start|drift|finish. Each one plays the real rules
// forward from the grid for a fixed number of steps, steered by the same AI driver the rivals
// use, so the frame is what a real race looks like and the same seed always gives the same
// frame. The cover (race) is a mid-race battle on lap 2: the whole track, the cars, the lap
// counter, the speed readout and the finish line, all in one shot.
import { STEP } from './config.js';
import { EVENT_FINISH } from './world.js';
import { aiInput } from './cars.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const DRIFT_SECONDS = 200;
const FINISH_LIMIT_SECONDS = 320;

/** The player's autopilot: the AI driver, with the player's own pace (a touch quicker). */
function heroInput(world, pace) {
  const state = world.state;
  const player = state.cars[state.playerIndex];
  player.pace = pace;
  return aiInput(player, state.track, null, STEP);
}

function runSteps(world, seconds, pace, stopWhen) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, heroInput(world, pace));
    if (stopWhen && stopWhen(world)) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best time to
 * show. Unknown names stage the race scene.
 */
export function stageShot(name, world) {
  if (name === 'start') {
    world.reset(0);
    // The grid under the lights: one red light left, the field lined up behind the line.
    for (let i = 0; i < 2.3 / STEP; i += 1) world.step(STEP, { throttle: 0, steer: 0, drift: false });
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'drift') {
    world.reset(0);
    // Drive to lap 2, then hunt the hairpin: kerbs[2] is the top-left hairpin (kerbs[0] is the
    // bottom-left corner); each corner gets two kerb runs, one per side, so the hairpin's
    // peak index is kerbs[2].indices[9].
    const hairpin = world.state.track.kerbs[2].indices[9];
    let waited = 0;
    while (waited < DRIFT_SECONDS / STEP) {
      world.step(STEP, heroInput(world, 1));
      waited += 1;
      const player = world.state.cars[world.state.playerIndex];
      const near = Math.min(
        Math.abs(player.trackIndex - hairpin),
        world.state.track.count - Math.abs(player.trackIndex - hairpin),
      );
      if (player.lap >= 2 && near < 14 && player.speed > 150) break;
    }
    // Throw it in sideways: the racing line's own steering, plus drift, for a visible
    // slide with smoke and tyre marks — a short burst, so the frame still catches the car
    // at the corner rather than at the exit.
    for (let i = 0; i < 0.45 / STEP; i += 1) {
      const drive = heroInput(world, 1);
      world.step(STEP, { throttle: 0.7, steer: drive.steer, drift: true });
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'finish') {
    world.reset(0);
    for (let i = 0; i < FINISH_LIMIT_SECONDS / STEP; i += 1) {
      const events = world.step(STEP, heroInput(world, 1.08));
      if (events & EVENT_FINISH) break;
    }
    return { screen: SCREEN_OVER, best: world.state.cars[world.state.playerIndex].finishTime };
  }
  // race (the cover): race on to the middle of lap 2, the field still close, then freeze
  // the frame mid-battle — never past the finish, so the cars are all still racing.
  world.reset(0);
  runSteps(world, 120, 1, (w) => {
    const p = w.state.cars[w.state.playerIndex];
    return p.lap === 2 && p.totalForward > w.state.track.length * 1.5;
  });
  return { screen: SCREEN_PLAY, best: 0 };
}
