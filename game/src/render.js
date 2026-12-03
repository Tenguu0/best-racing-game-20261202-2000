// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop colour.
// The whole circuit is drawn every frame — track, kerbs, start line, boost pads, tyre marks,
// six cars, smoke — and the HUD sits on the edges, off the road.

import { BOOST_PADS, CARS, FIELD, FONT, KMH, LAPS, PALETTE } from './config.js';
import { CAR_LENGTH, CAR_WIDTH, speedKmh } from './cars.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function formatMs(ms) {
  if (!ms) return '--:--.---';
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const rem = total % 1000;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(rem).padStart(3, '0')}`;
}

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const lapLabel = cachedLabel('LAP ');
  const speedLabel = cachedLabel('');
  const posLabel = cachedLabel('');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function pathThrough(points, close) {
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) context.lineTo(points[i].x, points[i].y);
    if (close) context.closePath();
  }

  function drawGrass(state) {
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Mow stripes across the grass, so the green is not one flat slab.
    context.fillStyle = PALETTE.grassLight;
    for (let y = 0; y < FIELD.height; y += 96) context.fillRect(0, y, FIELD.width, 48);
    context.fillStyle = PALETTE.grassDark;
    for (let y = 48; y < FIELD.height; y += 96) context.fillRect(0, y, FIELD.width, 48);
    for (const t of state.trees) {
      context.fillStyle = 'rgba(0,0,0,0.25)';
      context.beginPath();
      context.arc(t.x + 3, t.y + 4, t.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#1d5c22';
      context.beginPath();
      context.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#2f8a35';
      context.beginPath();
      context.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.6, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTrack(state) {
    const track = state.track;
    const pts = track.points;
    // Kerbs on the two sharpest corners: red/white blocks along both road edges.
    for (const kerb of track.kerbs) {
      for (let i = 0; i < kerb.indices.length; i += 1) {
        const p = pts[kerb.indices[i]];
        const nx = -Math.sin(p.angle);
        const ny = Math.cos(p.angle);
        const side = kerb.side;
        const cx = p.x + nx * side * (track.roadHalf + 7);
        const cy = p.y + ny * side * (track.roadHalf + 7);
        context.fillStyle = i % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
        context.save();
        context.translate(cx, cy);
        context.rotate(p.angle);
        context.fillRect(-7, -7, 14, 14);
        context.restore();
      }
    }
    // Asphalt.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = track.roadHalf * 2;
    pathThrough(pts, true);
    context.stroke();
    // Centre dashes down the straights.
    context.strokeStyle = PALETTE.asphaltDark;
    context.lineWidth = 2;
    context.setLineDash([18, 26]);
    pathThrough(pts, true);
    context.stroke();
    context.setLineDash([]);
    // White edges.
    context.strokeStyle = PALETTE.edge;
    context.lineWidth = 3;
    pathThrough(pts, true);
    context.stroke();
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = track.roadHalf * 2 - 6;
    pathThrough(pts, true);
    context.stroke();
    // Start/finish: a chequered band across the road at centreline index 0.
    const p0 = pts[0];
    const nx = -Math.sin(p0.angle);
    const ny = Math.cos(p0.angle);
    const fx = Math.cos(p0.angle);
    const fy = Math.sin(p0.angle);
    for (let row = -2; row < 2; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const dark = (row + col) % 2 === 0;
        context.fillStyle = dark ? PALETTE.startLine : '#f5f5f5';
        const cx = p0.x + nx * (col * 13 - 52) + fx * row * 6;
        const cy = p0.y + ny * (col * 13 - 52) + fy * row * 6;
        context.save();
        context.translate(cx, cy);
        context.rotate(p0.angle);
        context.fillRect(-3, -6.5, 6, 13);
        context.restore();
      }
    }
    // Boost pads: cyan chevrons on the two straights.
    for (const pad of BOOST_PADS) {
      const at = Math.floor(pad.at * track.count);
      for (let k = 0; k < 3; k += 1) {
        const p = pts[(at + k * 12) % track.count];
        context.strokeStyle = PALETTE.boost;
        context.lineWidth = 5;
        context.beginPath();
        const px = Math.cos(p.angle);
        const py = Math.sin(p.angle);
        const qx = -Math.sin(p.angle);
        const qy = Math.cos(p.angle);
        context.moveTo(p.x - px * 10 - qx * 22, p.y - py * 10 - qy * 22);
        context.lineTo(p.x + px * 12, p.y + py * 12);
        context.lineTo(p.x - px * 10 + qx * 22, p.y - py * 10 + qy * 22);
        context.stroke();
      }
    }
    // Tyre marks where cars drifted, fading with age.
    for (const m of state.marks) {
      if (m.life <= 0) continue;
      context.save();
      context.globalAlpha = Math.min(0.5, m.life * 0.12);
      context.translate(m.x, m.y);
      context.rotate(m.angle);
      context.fillStyle = PALETTE.tyre;
      context.fillRect(-14, -8, 28, 4);
      context.fillRect(-14, 4, 28, 4);
      context.restore();
    }
    context.globalAlpha = 1;
  }

  function drawCar(car, isPlayer) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    if (car.boosting > 0) {
      context.fillStyle = '#f97316';
      context.beginPath();
      context.moveTo(-CAR_LENGTH / 2 - 4, -6);
      context.lineTo(-CAR_LENGTH / 2 - 16 - ((car.boosting * 100) % 8), 0);
      context.lineTo(-CAR_LENGTH / 2 - 4, 6);
      context.closePath();
      context.fill();
    }
    // Shadow, body, nose, wing, windshield, stripe, number.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.fillRect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 + 3, CAR_LENGTH, CAR_WIDTH);
    context.fillStyle = car.color;
    roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 6);
    context.fill();
    context.fillStyle = car.dark;
    context.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 + 2, 6, CAR_WIDTH - 4);
    context.fillStyle = 'rgba(10, 14, 20, 0.85)';
    context.fillRect(2, -CAR_WIDTH / 2 + 3, 10, CAR_WIDTH - 6);
    context.fillStyle = 'rgba(255,255,255,0.85)';
    context.fillRect(-2, -3, 4, 6);
    context.fillStyle = '#f4f6f8';
    context.font = `bold 11px ${FONT}`;
    context.textAlign = 'center';
    context.fillText(String(car.number), -CAR_LENGTH / 2 + 11, 4);
    if (isPlayer) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, CAR_LENGTH * 0.72, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawSmoke(state) {
    for (const s of state.smoke) {
      if (s.life <= 0) continue;
      context.fillStyle = PALETTE.smoke;
      context.globalAlpha = Math.max(0, s.life / s.max) * 0.6;
      context.beginPath();
      context.arc(s.x, s.y, s.size * (1.6 - s.life / s.max), 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawHud(state, screen) {
    const player = state.cars[state.playerIndex];
    const rank = state.positions.indexOf(player) + 1;
    context.textBaseline = 'top';
    // Top-left: position and lap, big enough to read at a glance.
    text(`P${rank}`, 24, 14, 44, PALETTE.text, 'left', '800');
    text(`/ ${state.cars.length}`, 92, 30, 20, PALETTE.muted, 'left', '600');
    text(lapLabel(player.finished ? LAPS : Math.min(player.lap, LAPS)) + `/${LAPS}`, 24, 66, 26, PALETTE.text, 'left', '700');
    // Top-centre: race time and best lap.
    text(formatMs(state.raceMs), FIELD.width / 2, 14, 30, PALETTE.text, 'center', '700');
    text(`BEST LAP ${formatMs(player.bestLapMs)}`, FIELD.width / 2, 50, 16, PALETTE.muted, 'center', '600');
    // Top-right: speed, the number that sells the speed.
    text(speedLabel(String(speedKmh(player))), FIELD.width - 24, 8, 46, state.boostFlash > 0 ? PALETTE.boost : PALETTE.text, 'right', '800');
    text('km/h', FIELD.width - 24, 60, 16, PALETTE.muted, 'right', '600');
    if (player.boosting > 0) text('BOOST!', FIELD.width - 24, 84, 20, PALETTE.boost, 'right', '800');
    // Bottom-left: the position tower — who is where, and the gaps.
    const towerX = 24;
    const towerY = FIELD.height - 24 - state.cars.length * 26;
    context.fillStyle = PALETTE.panel;
    roundRect(towerX - 10, towerY - 10, 208, state.cars.length * 26 + 20, 8);
    context.fill();
    for (let i = 0; i < state.positions.length; i += 1) {
      const car = state.positions[i];
      const y = towerY + i * 26;
      context.fillStyle = car.color;
      context.fillRect(towerX, y + 2, 12, 12);
      text(`${i + 1}`, towerX + 20, y, 16, i === rank - 1 ? PALETTE.text : PALETTE.muted, 'left', '700');
      text(car.name, towerX + 44, y, 16, i === rank - 1 ? PALETTE.text : PALETTE.muted, 'left', '700');
      if (i > 0) {
        const gap = (state.positions[0].totalForward - car.totalForward) / 10;
        text(`+${gap.toFixed(1)}m`, towerX + 190, y, 14, PALETTE.muted, 'right', '500');
      }
    }
    // Bottom-right: controls, small.
    text('↑ accelerate · ↓ brake · ← → steer · Shift drift · P pause', FIELD.width - 24, FIELD.height - 30, 14, PALETTE.muted, 'right', '500');
    // Countdown lights over the track.
    if (screen === SCREEN_PLAY && !state.running) {
      const lights = Math.max(0, Math.min(3, Math.ceil(state.countdown)));
      context.fillStyle = 'rgba(10, 12, 16, 0.45)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      for (let i = 0; i < 3; i += 1) {
        context.fillStyle = i < lights ? PALETTE.red : '#3f3f46';
        context.beginPath();
        context.arc(FIELD.width / 2 - 70 + i * 70, FIELD.height / 2 - 40, 26, 0, Math.PI * 2);
        context.fill();
      }
      text(lights > 0 ? String(lights) : 'GO!', FIELD.width / 2, FIELD.height / 2 + 20, 64, PALETTE.text, 'center', '800');
    }
    if (state.boostFlash > 0) {
      context.fillStyle = `rgba(34, 211, 238, ${state.boostFlash * 0.5})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const lineH = 34;
    const height = 150 + lines.length * lineH;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, width, height, 12);
    context.fill();
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, width, height, 12);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 76, 46, PALETTE.text, 'center', '800');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 128 + i * lineH, 21, PALETTE.muted, 'center', '500');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 23, PALETTE.gold, 'center', '700');
  }

  /** Paint one frame: grass, track, cars, smoke, then the HUD or a panel for the screen. */
  function draw(state, screen, best, carIndex) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawGrass(state);
    drawTrack(state);
    for (const car of state.cars) drawCar(car, car === state.cars[state.playerIndex]);
    drawSmoke(state);
    if (screen === SCREEN_TITLE) {
      context.fillStyle = 'rgba(10, 12, 16, 0.55)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.textBaseline = 'alphabetic';
      text('EMBERLINE GP', FIELD.width / 2, 150, 72, PALETTE.text, 'center', '800');
      text('Three laps. Five rivals. One hairpin that bites.', FIELD.width / 2, 196, 22, PALETTE.muted, 'center', '500');
      // Car select: three cards, ← → to pick.
      for (let i = 0; i < CARS.length; i += 1) {
        const car = CARS[i];
        const cx = FIELD.width / 2 + (i - 1) * 230;
        const cy = 300;
        const picked = i === carIndex;
        context.fillStyle = picked ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.05)';
        roundRect(cx - 100, cy - 70, 200, 140, 10);
        context.fill();
        context.strokeStyle = picked ? car.color : PALETTE.panelEdge;
        context.lineWidth = picked ? 3 : 1;
        roundRect(cx - 100, cy - 70, 200, 140, 10);
        context.stroke();
        context.save();
        context.translate(cx, cy - 18);
        context.rotate(-0.5);
        context.fillStyle = car.color;
        roundRect(-34, -9, 68, 18, 5);
        context.fill();
        context.restore();
        text(car.name, cx, cy + 22, 24, picked ? PALETTE.text : PALETTE.muted, 'center', '800');
        text(car.blurb, cx, cy + 48, 14, PALETTE.muted, 'center', '500');
      }
      text('← → choose your car', FIELD.width / 2, 452, 18, PALETTE.muted, 'center', '500');
      text(`Best total time  ${formatMs(best)}`, FIELD.width / 2, 500, 20, PALETTE.gold, 'center', '700');
      text('Press SPACE or click to start', FIELD.width / 2, 560, 26, PALETTE.gold, 'center', '700');
      text('↑ accelerate · ↓ brake · ← → steer · Shift drift · P pause', FIELD.width / 2, 600, 16, PALETTE.muted, 'center', '500');
      return;
    }
    drawHud(state, screen);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The field waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const player = state.cars[state.playerIndex];
      const rank = state.positions.indexOf(player) + 1;
      const lines = [
        `Finished P${rank} of ${state.cars.length} — ${formatMs(player.finishTime)}`,
        `Best lap ${formatMs(player.bestLapMs)}  ·  Best total ${formatMs(best)}`,
        state.winner === player ? 'You won the Emberline Grand Prix!' : `${state.winner.name} takes the win. Rematch?`,
      ];
      drawPanel('RACE COMPLETE', lines, 'Press SPACE or click to race again', PALETTE.gold);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
