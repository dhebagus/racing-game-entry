// Crescent Bay Grand Prix — tuning, track shape and the six cars.
// Everything here is original: the circuit is my own layout, the cars are
// my own silhouettes, and no name, colour or shape copies a real series.
// The twist is Drift Surge: hard cornering charges a meter, and a full
// meter turns SPACE into a surge boost no pad can give.

/** Fixed physics step, seconds. */
export const STEP = 1 / 60;
/** World size in pixels; the camera follows the player inside it. */
export const WORLD_W = 2400;
export const WORLD_H = 1700;
/** Half the drivable width of the ribbon, in pixels. */
export const TRACK_HALF = 48;
/** How far past the ribbon edge the barrier sits. */
export const BARRIER_PAD = 16;
/** Laps in one heat. */
export const LAPS = 3;
/** Lives in one run. */
export const LIVES = 3;
/** Rivals on the grid besides the player. */
export const RIVALS = 5;
/** Points for finishing 1st..6th. */
export const FINISH_POINTS = [100, 75, 60, 45, 30, 15];
/** Score for one collected spark bolt. */
export const BOLT_POINTS = 10;
/** Best-lap bonus at most this many points. */
export const BEST_LAP_BONUS = 50;
/**
 * Drift Surge — the game's twist. Holding a hard turn at speed charges the
 * drift meter; this many seconds of drifting fills it. Pressing SPACE with
 * a full meter fires a surge boost that lasts this long and pays this many
 * points. Nitro pads refill nitro; only drifting earns a surge.
 */
export const DRIFT_CHARGE_TIME = 1.2;
export const SURGE_SECONDS = 1.6;
export const SURGE_POINTS = 15;

/**
 * Control points of the Crescent Bay circuit, a closed loop. The bottom
 * straight runs west to east, a hairpin turns the field at the east end, a
 * long top straight runs back west, and an S-curve drops down the west side.
 * The start line sits on the bottom straight, at the first point.
 */
export const TRACK_POINTS = [
  [420, 1290], [900, 1340], [1420, 1310], [1780, 1220], [2030, 1000],
  [2080, 760], [1900, 560], [1560, 470], [1120, 460], [760, 520],
  [560, 680], [430, 900], [330, 1080], [330, 1220],
];

/** Nitro pads: distance along the track (metres of arc) and lateral offset. */
export const NITRO_PADS = [
  { s: 620, lateral: -20 },
  { s: 1480, lateral: 18 },
  { s: 2360, lateral: -18 },
  { s: 3120, lateral: 20 },
];

/** Spark bolts: arc distance and lateral offset; each is worth BOLT_POINTS. */
export const BOLT_SPOTS = [
  { s: 300, lateral: 0 }, { s: 900, lateral: -24 }, { s: 1250, lateral: 24 },
  { s: 1750, lateral: 0 }, { s: 2100, lateral: -22 }, { s: 2600, lateral: 22 },
  { s: 2950, lateral: 0 }, { s: 3400, lateral: -24 }, { s: 3750, lateral: 24 },
];

/**
 * One car definition: how it looks and how it drives. The player car is
 * first; the rivals follow in grid order. Top speed is pixels per second.
 */
export const CAR_DEFS = [
  { name: 'Comet', color: '#2dd4bf', dark: '#0f766e', nose: 'dart', topSpeed: 640, accel: 430, grip: 1.0, length: 46, width: 24 },
  { name: 'Vex', color: '#fb923c', dark: '#9a3412', nose: 'wedge', topSpeed: 628, accel: 415, grip: 0.97, length: 48, width: 22 },
  { name: 'Pip', color: '#facc15', dark: '#854d0e', nose: 'hatch', topSpeed: 612, accel: 440, grip: 1.04, length: 40, width: 24 },
  { name: 'Rook', color: '#f87171', dark: '#991b1b', nose: 'coupe', topSpeed: 622, accel: 420, grip: 0.99, length: 47, width: 23 },
  { name: 'Sable', color: '#c084fc', dark: '#6b21a8', nose: 'open', topSpeed: 636, accel: 400, grip: 0.95, length: 50, width: 20 },
  { name: 'Moss', color: '#4ade80', dark: '#166534', nose: 'box', topSpeed: 600, accel: 450, grip: 1.06, length: 44, width: 26 },
];

/** AI pace multiplier per heat: later heats run a faster field. */
export const HEAT_PACE = [0.93, 1.0, 1.07, 1.12];

/** Best key for the run's best score, kept in local storage. */
export const BEST_KEY = 'crescent-bay-best-score';
