// Emberline GP — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the whole circuit is visible at once, so the
// track, the cars, the lap counter, the speed readout and the finish line are all in every frame.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** 3 laps to the chequered flag. */
export const LAPS = 3;

/** Half the road's width, in pixels. */
export const ROAD_HALF = 52;

/**
 * The circuit's control points, in order of travel (counter-clockwise): a long bottom straight
 * with the start/finish line, a fast right-hander, an S-curve across the top, and a tight
 * hairpin at the bottom left that rewards braking early. A Catmull-Rom spline turns them into
 * the dense centreline track.js walks.
 */
export const TRACK_POINTS = [
  { x: 250, y: 598 },
  { x: 700, y: 612 },
  { x: 1020, y: 580 },
  { x: 1155, y: 478 },
  { x: 1120, y: 300 },
  { x: 985, y: 178 },
  { x: 760, y: 222 },
  { x: 560, y: 138 },
  { x: 300, y: 158 },
  { x: 150, y: 282 },
  { x: 182, y: 458 },
  { x: 122, y: 558 },
];

/** How many spline samples each control segment is cut into. */
export const TRACK_SAMPLES_PER_SEGMENT = 42;

/** The three cars the title screen offers: same top speed family, different handling. */
export const CARS = [
  {
    id: 'ember',
    name: 'EMBER',
    blurb: 'Balanced — quick everywhere',
    color: '#ff7a1a',
    dark: '#b34d00',
    number: 7,
    accel: 300,
    topSpeed: 300,
    grip: 5.2,
    turn: 4.2,
  },
  {
    id: 'volt',
    name: 'VOLT',
    blurb: 'Grippy — sticks to the line',
    color: '#22d3ee',
    dark: '#0e7490',
    number: 22,
    accel: 270,
    topSpeed: 292,
    grip: 7.5,
    turn: 4.5,
  },
  {
    id: 'drift',
    name: 'DRIFT',
    blurb: 'Slidey — fast through corners',
    color: '#e879f9',
    dark: '#a21caf',
    number: 13,
    accel: 320,
    topSpeed: 308,
    grip: 3.4,
    turn: 4.8,
  },
];

/** The five rivals: name, colour, number and skill (0..1, higher is faster and braver). */
export const RIVALS = [
  { name: 'NOVA', color: '#34d399', dark: '#047857', number: 4, skill: 0.97 },
  { name: 'ORCA', color: '#818cf8', dark: '#4338ca', number: 9, skill: 0.93 },
  { name: 'LUMEN', color: '#facc15', dark: '#a16207', number: 27, skill: 0.89 },
  { name: 'ROOK', color: '#f472b6', dark: '#be185d', number: 31, skill: 0.85 },
  { name: 'ASH', color: '#94a3b8', dark: '#475569', number: 55, skill: 0.8 },
].map((r) => ({
  ...r,
  accel: 250 + r.skill * 50,
  topSpeed: 268 + r.skill * 32,
  grip: 4.6 + r.skill * 1.4,
  turn: 4.0 + r.skill * 0.5,
}));

/** Brake / reverse / drag numbers shared by every car. */
export const DRIVE = {
  brake: 600,
  reverseTop: 130,
  drag: 0.18,
  grassDrag: 1.9,
  grassTop: 150,
  boostAccel: 380,
  boostSeconds: 1.5,
  boostTop: 400,
};

/** Speed shown to the player: pixels per second times this reads as km/h. */
export const KMH = 0.55;

/** Boost pads: where they sit on the track (distance along the centreline, in pixels) and how long each one is. */
export const BOOST_PADS = [
  { at: 0.31, length: 130 },
  { at: 0.68, length: 130 },
];

/** Scenery: trees dotted around the grass, placed by the seeded random at boot. */
export const TREES = { count: 46, minGapFromRoad: 78 };

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'emberline-gp.best-ms';

export const PALETTE = {
  backdrop: '#0d130c',
  grass: '#2f7a33',
  grassDark: '#2a6e2e',
  grassLight: '#35873a',
  asphalt: '#3a3f4a',
  asphaltDark: '#323743',
  edge: '#e8e8e8',
  kerbRed: '#d43d2a',
  kerbWhite: '#f2f2f2',
  startLine: '#111111',
  boost: '#22d3ee',
  smoke: 'rgba(226, 232, 240, 0.55)',
  tyre: 'rgba(10, 10, 14, 0.35)',
  panel: 'rgba(12, 16, 22, 0.88)',
  panelEdge: '#4b5563',
  text: '#f4f6f8',
  muted: '#9aa5b1',
  gold: '#f2c94c',
  red: '#ef4444',
  green: '#22c55e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
