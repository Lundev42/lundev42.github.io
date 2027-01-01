/*
 * The Wilson cycle in 3D (geologi.html).
 *
 * A block of the Earth's crust, cut open at the front, in which one ocean
 * opens, grows old and closes again. The mountains it leaves behind are then
 * a map to look around in. wilson.js (the page) decides the time and the
 * camera's turn, and draws the text; this file only draws the picture.
 *
 * Plain WebGL2, no library. Two landscapes come from the file
 * assets/3d/wilson-land.bin (worn down by water and ice in a program of their
 * own): the old plain and the finished mountains. Everything between them is
 * worked out here from one number, the width of the ocean.
 *
 *   X runs across the plates (left plate X < 0, right plate X > 0, they meet
 *   at X = 0), Y up with the sea at 0, Z along the coast. The cut face is the
 *   plane Z = 5. "d" is the distance from a plate's edge once the continent has
 *   been pulled apart, "s" the distance along the sea floor past the trench
 *   (so s > 0 has gone down).
 *
 * How a picture is made:
 *   shape    the height of every point of the land at this moment, into a texture
 *   skin     how that land slopes, into another one
 *   shade    the block as the sun sees it: what the sun cannot see lies in shadow
 *   scene    land, sea floor, cut faces, trees, water, smoke
 *   haze     mist along every line of sight, with the shadows in it
 *   keep     while the model turns: mixed with the pictures just before it
 *   print    all of it put together, as film would show it
 * Shape and skin are only made again when the time has moved, shade when the
 * time or the sun has.
 *
 * Where the plates are is worked out twice: in GLSL for the drawing and in JS
 * ("the same sums in JS") for the camera, the light and the names. Change both.
 */
(function () {
"use strict";

const FRONT = 5, BACK = -10;
const INNER = 6;      // the belt that is squeezed in the collision, per plate
const BELT = [3.4, 1.4];             // how much wider it was before (left, right): the plate that goes under is squeezed most
const VENT = 2.55;    // the volcanoes, X as in the finished mountains, where the granite comes out later
const BEND = 1.7;     // the sea floor starts to bend this far from the trench
const STEP = 0.5, POINTS = 24;   // the points the sinking plate is drawn through
const STEEP = 0.72;   // how steeply it goes down in the end (radians)
const TAIL = 3.1;     // the plates come apart along a slope through the stiff mantle under the right-hand coast: so far the left one reaches along it, to a point
const LOW = -2.6, SPAN = 6.4;    // the heights the shape texture can hold

/* The rift. The middle of the continent is pulled apart along four rows of faults on each plate, out by STRETCH. The first row, next to the
   middle, runs right through. In the others a fault bows, dies out at both ends, and the next one takes over beside it. Between them lie stiff
   blocks that sink and lean back. */
const STRETCH = 1.5, HILL = 0.30;    // HILL: the old land's height, on the whole
const FAULTS = [[0.09, 0.356, 0.635, 1.24], [0.15, 0.396, 0.785, 1.08]], BOWS = [0.05, 0.09, 0.13, 0.20];     // where the rows cut the old land, left and right, and how far a fault bows
const PIECES = [[[1.15, 1.146, 1.126, 1.087], [0.421, 0.308, 2.705, 3.831]], [[1.05, 1.172, 1.050, 1.149], [-0.421, 5.991, 3.246, 2.055]]];     // how often a row begins anew, and where
const SLIPS = [[[0.46, 1.12], [0.12, 1.00], [0.07, 0.84], [0.09, 0.72]], [[0.46, 1.12], [0.13, 0.98], [0.09, 0.88], [0.04, 0.76]]];   // from when to when each slips
const LEANS = [[0.26, 0.40, 0.38], [0.28, 0.36, 0.46]];                  // how far the blocks between them lean back in the end
// The lakes at the foot of the outer faults: plate, Z of their middle
const LAKES = [[-1, 2.7], [-1, -2.8], [1, -1], [1, -6.5]];
// 1 in the middle of a fault, -1 in the middle of a gap in its row
function pieces(side, z) { const p = PIECES[side < 0 ? 0 : 1], q = z - FRONT; return p[0].map((k, i) => Math.sin(k * q + p[1][i] + 0.5 * Math.sin(0.6 * q + side))); }
// How much new width each row makes: together always STRETCH
function heaves(side, z) {
  const s = pieces(side, z), w = s.map((v) => Math.max(v + 0.95, 0)), first = 0.45 + 0.07 * s[0], k = (STRETCH - first) / (w[1] + w[2] + w[3]);
  return w.map((v, i) => i ? v * k : first);
}
// Where the tops of their slopes lie in the end, as distances from the plate's edge
function crests(side, z, h) {
  const at = pieces(side, z).map((s, i) => FAULTS[side < 0 ? 0 : 1][i] + BOWS[i] * s + 0.018 * Math.sin(3.1 * z + 2 * i + side));
  at[2] = Math.max(at[2], at[1] + 0.16); at[3] = Math.max(at[3], at[2] + 0.24);
  let sum = 0; return at.map((m, i) => m + (sum += h[i]));
}

/* ── Small tools ── */
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ramp = (a, b, x) => clamp((x - a) / (b - a), 0, 1);
const smooth = (a, b, x) => { const k = ramp(a, b, x); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => a + (b - a) * k;

// A curve through points [t, value] that never swings past a point.
function curve(points) {
  const n = points.length, slope = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) slope[i] = (points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]);
  for (let i = 1; i < n - 1; i++) m[i] = slope[i - 1] * slope[i] <= 0 ? 0 : 2 / (1 / slope[i - 1] + 1 / slope[i]);
  return function (t) {
    if (t <= points[0][0]) return points[0][1];
    let i = 0;
    while (i < n - 1 && t > points[i + 1][0]) i++;
    if (i === n - 1) return points[n - 1][1];
    const w = points[i + 1][0] - points[i][0], k = (t - points[i][0]) / w, a = points[i][1], b = points[i + 1][1];
    const k2 = k * k, k3 = k2 * k;
    return a * (2 * k3 - 3 * k2 + 1) + m[i] * w * (k3 - 2 * k2 + k) + b * (3 * k2 - 2 * k3) + m[i + 1] * w * (k3 - k2);
  };
}

// Colours are written as on screen and mixed as light.
const light = (v) => Math.pow(v, 2.2);
const rgb = (hex) => [1, 3, 5].map((i) => light(parseInt(hex.substr(i, 2), 16) / 255));

// Random numbers that are the same on every visit.
function dice(seed) {
  return function () {
    seed = (seed + 0x6d2b79f5) | 0;
    let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/* ── The course of time (t = 0..7) ── */
const WIDTH = curve([[1.12, 0], [1.21, 0.008], [2, 0.30], [3, 1], [3.12, 1], [4, 0.92], [4.5, 0.65], [5, 0.24], [5.7, 0]]);
const TRENCH = curve([[3.12, 1], [4, 0.84], [5, 0.19], [5.7, 0]]);   // where the trench lies, share of half the greatest width
// The ridge goes on making sea floor while the old floor on the other side of it sinks, until it comes to the trench itself: how much each side has made, share of half the greatest width
const MADE = curve([[3, 1], [3.12, 1.014], [3.55, 1.17], [4, 1.33], [4.5, 1.41]]), MOST = 1.41;
const RIFTING = curve([[0.12, 0], [1, 1]]);
const PASSIVE = curve([[1.12, 0], [2, 1]]);
const SHOULDER = curve([[1.12, 0.26], [2, 0.20], [3, 0.03]]);   // the high edges of the rift wear down
const ACTIVE = curve([[3.2, 0], [4, 1]]);
const SEABED = curve([[1.05, 0], [1.5, 1]]);
const SQUEEZE = curve([[5.25, 1], [6.28, 0]]);
// How far each of the four thrusts has carried its slice, the outermost first: one after the other, from the seam outwards (all together
// about as much as the left plate comes nearer). Then: how far the old land in front is bent down, the plate's edge gone under, the slices
// thickened, and how far the back thrust has come.
const PUSH = [curve([[5.86, 0], [6.28, 0.50]]), curve([[5.72, 0], [6.12, 0.85]]), curve([[5.56, 0], [5.98, 0.95]]), curve([[5.42, 0], [5.85, 1.10]])];
const LOAD = [curve([[5.45, 0], [6, 0.86], [6.35, 1]]), curve([[5.42, 0], [6.12, 1]]), curve([[5.42, 0], [6.18, 1]]), curve([[5.86, 0], [6.28, 0.70]])];
const SHELVES = curve([[1.7, 0], [3, 0.55], [4.6, 1]]);        // the shallow sea on the left-hand continent leaves its beds far inland
const TONGUE = curve([[5.45, -1.5], [6, 2.6]]);             // slices of ocean floor are squeezed up along the seam: as high as this
const COAST = curve([[5.5, 1], [6.5, 0]]);
const GROW = curve([[5.4, 0], [5.6, 0.12], [5.8, 0.32], [6, 0.59], [6.35, 1]]);
const COOL = curve([[4.42, 0], [5, 2.9], [5.5, 3.9]]);      // the floor goes on cooling and sinking when no ridge makes new floor any more
const ALIVE = curve([[1.74, 0], [1.93, 1], [4.32, 1], [4.50, 0]]);      // the ridge, until it has come to the trench itself
const WEDGE = curve([[4.05, 0], [5, 0.94], [5.45, 1]]);
const LEVEL = curve([[0.35, -1.1], [0.8, -0.53], [1, -0.46], [1.15, -0.39], [1.75, 0], [5.76, 0], [6, -0.6]]);
const DRY = 5.95;               // from here on no water is left between the continents
const DIP = curve([[3.2, 0], [3.8, 1]]);
const BREAK = curve([[5.93, 0], [6.8, 1]]);
const HANG = curve([[5.72, 1], [6.15, 0]]);
const STAND = curve([[5.55, 0], [6.05, 1]]);                   // the seam between the plates, at first the sinking plate's upper side, is squeezed until it stands
const VOLCANO = curve([[3.77, 0], [4.02, 1], [5.45, 1], [5.7, 0.80], [5.86, 0.47], [6, 0]]);      // (when the melt is gone they are worn down, while the mountains rise)
const PLUTON = curve([[4.2, 0], [5.6, 1]]);      // melt that stays down in the crust turns to granite
const MELTING = curve([[3.55, 0], [3.95, 1]]);      // how far the melt over the sinking plate has come on its way up to the volcanoes, which wait for it
const CHILL = curve([[4.7, 0], [5.5, 1]]);       // and how much of it has gone cold again
const RIFTFIRE = curve([[0.55, 0], [1, 1], [1.5, 1], [2.3, 0]]);
const CAVED = [curve([[1.30, 0], [1.84, 1]]), curve([[1.22, 0], [1.74, 1]])];      // the two volcanoes on the shoulders of the rift go out quietly; then their tops sink in and leave a caldera,
const WORN = curve([[2.1, 0], [2.9, 1]]);              // which rain wears down to a ring of low hills
const LAKE = curve([[1.76, 0], [1.96, 1], [2.25, 1], [2.65, 0]]);
const HOMES = curve([[6.35, 0], [6.8, 1]]);
// Where the block is sawn off, left and right, as a place in the finished mountains. The ends belong to the plates and move with them: a continent keeps
// its length while an ocean opens beside it. When the ocean closes a little more is taken, and in the collision the ends stand still while the land comes in through them.
const ENDS = [curve([[3.12, 6], [4, 6.1], [5, 7.1], [5.3, 7.7], [6.2, 11.2], [6.35, 11.2], [6.8, 12]]), curve([[3.12, 6], [4, 6.25], [5, 6.6], [6.2, 7.5], [6.35, 7.5], [6.8, 12]])];
const DEEP = curve([[0, -5.9], [1, -5.3], [2, -4.9], [3, -4.7], [4, -5.9], [5, -6.0], [6, -5.7], [7, -5.7]]);   // where the block is lost in the dark

// The volcanoes: X and Z as in the finished mountains, height, radius. The first one stands in the cut.
const COASTFIRE = [[VENT, 5, 0.86, 1.80], [2.36, 2.25, 0.60, 1.40], [2.82, -0.55, 0.90, 1.95], [2.36, -3.2, 0.52, 1.30], [2.80, -5.9, 0.84, 1.80], [2.45, -8.6, 0.58, 1.40]];
const RIFTCONES = [[2.70, 0.2, 0.22, 0.52], [0.13, 1.75, 0.27, 0.54], [-2.12, -3.4, 0.20, 0.48], [-0.08, -0.3, 0.21, 0.46], [-0.11, -8.9, 0.18, 0.40], [-0.08, -5.3, 0.23, 0.48]];
const CONES = COASTFIRE.length + RIFTCONES.length;
const OLDFIRE = [COASTFIRE.length, COASTFIRE.length + 2];      // the two on the shoulders of the rift, which become calderas: on the right plate one with a lake, on the left one that is open to one side

const LASTPUFF = [COASTFIRE.length + 1, COASTFIRE.length + 5];      // two in the valley that smoke hard while the continent breaks

// The islands of the open sea: distance from their coast (left plate: below 0), Z, radius, height, map, born when, turned by, how green, and
// where it is welded on in the end, X as in the finished mountains (see 13; the pile that grows before the coast pushes it further in).
const ISLES = [
  [-4.10, 2.95, 0.84, 1.10, 7, 2.70, 0.4, 0.20, 1.02], [-2.50, 0.45, 0.94, 1.15, 9, 2.42, 2.2, 0.90, 0.62], [-3.35, 1.85, 0.62, 0.82, 8, 2.55, 4.0, 0.85, 1.08],
  [-1.60, -1.90, 0.92, 1.05, 10, 2.26, 1.0, 1, 1.02], [2.45, 0.20, 0.78, 1.05, 8, 2.46, 0.9, 1, 0.88],
];
const ISLES_BACK = ISLES.map((_, k) => k).sort((a, b) => ISLES[a][1] - ISLES[b][1]), ISLES_FRONT = [...ISLES_BACK].reverse();      // their feet are see-through: the farthest is drawn first

// What lies under the volcanoes: X from the vent, height, half width, half height, shape (0 a chamber, 1 a lens along the Moho or the
// deep crust, 2 a sill in steps, 3 a saucer, 4 a laccolith), when it fills (0..1 of MELTING), how hot it is at its best, when it
// starts to go cold (0..1 of CHILL; below 0: it was there before, and is cold). Deep ones first, later ones lie over earlier ones.
const DEPTHS = [
  [-0.62, -1.88, 0.56, 0.055, 1, 0.22, 0, -1], [0.74, -1.64, 0.42, 0.045, 1, 0.26, 0, -1],
  [-0.06, -2.19, 1.12, 0.100, 1, 0.30, 0.92, 0.30], [0.38, -1.94, 0.62, 0.060, 1, 0.42, 0.78, 0.20],
  [-0.02, -1.70, 0.44, 0.050, 1, 0.48, 0.72, 0.10], [-0.46, -1.54, 0.30, 0.035, 1, 0.50, 0.42, 0.00],
];
const CHAMBERS = [
  [1.00, -0.66, 0.38, 0.30, 0, 0.35, 0, -1], [-1.10, -0.96, 0.28, 0.23, 0, 0.31, 0, -1], [0.42, -0.26, 0.16, 0.10, 0, 0.56, 0, -1],
  [0.00, -0.98, 0.54, 0.29, 0, 0.58, 1.00, 0.42], [-0.56, -0.56, 0.24, 0.12, 0, 0.66, 0.64, 0.05], [0.66, -1.26, 0.22, 0.10, 0, 0.60, 0.70, 0.10],
  [0.06, -0.30, 0.20, 0.10, 0, 0.74, 1.00, 0.34], [0.62, 0.06, 0.38, 0.026, 2, 0.84, 0.72, 0.00], [-0.68, 0.00, 0.34, 0.026, 3, 0.80, 0.60, 0.00], [1.06, 0.20, 0.26, 0.13, 4, 0.86, 0.62, 0.00],
];
// Dikes: X from the vent and height of both ends, half width, how far they bow out, when they open, how hot (below 0: cold again before the others fill)
const DIKES = [
  [-0.44, -2.14, -0.24, -1.16, 0.018, 0.06, 0.50, 0.60], [-0.12, -2.14, -0.03, -1.18, 0.026, -0.05, 0.46, 0.84], [0.32, -1.95, 0.20, -1.16, 0.017, 0.04, 0.52, 0.62],
  [0.70, -2.10, 0.65, -1.28, 0.015, 0.03, 0.52, 0.55], [-0.90, -2.14, -0.78, -1.34, 0.014, -0.05, 0.55, 0.36],
  [-0.02, -0.78, 0.05, -0.36, 0.026, 0.03, 0.66, 0.86], [-0.28, -0.84, -0.50, -0.58, 0.018, 0.03, 0.62, 0.62], [0.30, -0.84, 0.36, 0.05, 0.016, 0.06, 0.72, 0.62],
  [-0.58, -0.50, -0.68, 0.01, 0.015, -0.04, 0.74, 0.55], [-0.22, -0.76, -0.27, 0.26, 0.013, 0.05, 0.70, 0.42], [0.05, -0.26, 0.00, 0.80, 0.022, -0.02, 0.82, 0.90],
  [0.13, -0.24, 0.40, 0.74, 0.015, 0.05, 0.86, 0.70], [0.88, -1.64, 0.98, -0.80, 0.016, 0.05, 0.24, -0.6], [-0.92, -1.90, -1.06, -1.04, 0.015, 0.04, 0.20, -0.6], [0.80, -0.56, 0.46, -0.32, 0.013, 0.04, 0.48, -0.6],
];
// The same under the rift, and from t = 1.2 on under the ridge of the new sea, X from their middle: first when they come and go
// (t itself; 9: they live and die with the ridge, see ALIVE), then how hot. The rift: lenses along the Moho, a chamber in the thinned crust, a sill just under the lake. The ridge: a thin
// lens of melt over a mush of crystals.
const RIFTED = [
  [0.00, -1.13, 0.46, 0.055, 1, 0.62, 1.24, 0.85], [0.38, -0.97, 0.20, 0.032, 1, 0.80, 1.22, 0.70], [-0.40, -0.93, 0.18, 0.030, 1, 0.84, 1.22, 0.60],
  [0.02, -0.80, 0.29, 0.095, 0, 0.70, 1.26, 1.00], [0.16, -0.600, 0.28, 0.018, 1, 0.92, 1.18, 0.80],
  [0.00, -0.80, 0.10, 0.130, 0, 1.76, 9, 0.66], [0.00, -0.665, 0.15, 0.034, 1, 1.76, 9, 1.00],
];
const RIFTDIKES = [
  [-0.30, -2.40, -0.10, -0.86, 0.019, 0.05, 0.56, 1.24, 0.80], [0.24, -2.40, 0.10, -0.86, 0.017, -0.05, 0.60, 1.24, 0.75], [0.02, -0.76, 0.00, -0.51, 0.015, 0.01, 0.82, 1.26, 0.95],
  [-0.16, -0.80, -0.46, -0.44, 0.013, -0.05, 0.84, 1.20, 0.68], [0.20, -0.80, 0.52, -0.40, 0.013, 0.05, 0.88, 1.20, 0.68], [0.36, -2.00, 0.76, -0.52, 0.012, 0.12, 0.92, 1.20, 0.50], [-0.38, -2.00, -0.74, -0.56, 0.012, -0.11, 0.90, 1.20, 0.45],
  [0.00, -1.40, 0.00, -0.86, 0.024, 0.01, 1.74, 9, 0.80], [0.00, -0.68, 0.00, -0.53, 0.012, 0.00, 1.80, 9, 1.00], [-0.05, -0.68, -0.06, -0.56, 0.006, 0.00, 1.84, 9, 0.80], [0.06, -0.68, 0.07, -0.55, 0.006, 0.00, 1.86, 9, 0.75],
];
// Drops of melt that rise through the hot mantle: X from the vent where they come loose and where they arrive, size, seconds on the way, how far
// they have come at second 0. (The clock starts again after 7200 seconds, so the times must go into that.)
const DROPS = [
  [0.10, -0.06, 0.140, 120, 0.62], [-0.46, -0.36, 0.100, 96, 0.40], [0.46, 0.30, 0.110, 144, 0.34], [-0.16, -0.20, 0.075, 80, 0.14], [0.28, 0.12, 0.065, 90, 0.86],
  [-0.72, -0.66, 0.060, 100, 0.74], [0.70, 0.66, 0.060, 120, 0.80], [-0.30, -0.02, 0.055, 72, 0.88], [0.02, 0.06, 0.085, 90, 0.36],
  [-0.40, -0.22, 0.070, 144, 0.66], [0.36, 0.22, 0.075, 120, 0.10],
];

/* ── Shaders ──
   #rrggbb in a shader is a colour as on screen; it is turned into light when the shader is made */
// One block of numbers shared by all programs, filled once per frame (see fill, further down).
const SLOTS = ["uCam", "uSun", "uSunC", "uSkyA", "uGndA", "uDusk", "uTop", "uHor", "uLow", "uGlow", "uMist", "uMistA", "uMistB", "uFog",
  "uEdge", "uForm", "uPush", "uLoad", "uPlate", "uSlipA", "uSlipB", "uAge", "uGrow", "uSea", "uFire", "uArc", "uMelt", "uOld", "uLandA", "uLandB", "uWood", "uSand", "uStone", "uView", "uMore",
  "uLens", "uRift",
  "uSize", "uAhead", "uAside", "uAbove", "uTexel"];
// The melt under the volcanoes and that under the rift and the ridge are there at the same time (t 3.6 to 4.5), so each has its own places in these tables, one after the other.
const BODIES = DEPTHS.length + CHAMBERS.length;
const ARRAYS = [["uShade", 6], ["uSlab", POINTS], ["uCone", CONES], ["uTip", CONES], ["uBody", BODIES + RIFTED.length], ["uBodyIs", BODIES + RIFTED.length], ["uDike", DIKES.length + RIFTDIKES.length], ["uDikeIs", DIKES.length + RIFTDIKES.length], ["uDrop", DROPS.length * 2], ["uDart", 5], ["uDock", ISLES.length]];
const FRAME = `layout(std140) uniform Frame { mat4 uVP; ${SLOTS.map((s) => "vec4 " + s + ";").join(" ")} ${ARRAYS.map(([s, n]) => `vec4 ${s}[${n}];`).join(" ")} };`;
const MAPS = ["uNoise", "uBump", "uWave", "uHigh", "uShape", "uSkin", "uSpread", "uKindA", "uKindB", "uGrid", "uShadow", "uScene", "uDepth", "uHaze", "uBloom", "uCones", "uPast", "uFarm", "uTable", "uRows", "uFloors", "uVeil"];

const NUMBERS = { FRONT, BACK, LEFT: BELT[0], RIGHT: BELT[1], BEND, STEP, LOW, SPAN, STRETCH, HILL, TAIL, STEEP };
const HEAD = `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp usampler2D;
precision highp sampler2DArrayShadow;
${Object.keys(NUMBERS).map((k) => `#define ${k} (${NUMBERS[k].toFixed(3)})`).join("\n")}
#define POINTS ${POINTS}
#define CONES ${CONES}
#define OLDRIGHT ${OLDFIRE[0]}
#define OLDLEFT ${OLDFIRE[1]}
#define VALLEY(i) ((i) > OLDRIGHT && (i) != OLDLEFT)          // a volcano on the floor of the rift valley
#define OLDFIRE(i) ((i) == OLDRIGHT ? 0 : (i) == OLDLEFT ? 1 : -1)
#define DEEPEST ${DEPTHS.length}
#define BODIES ${BODIES}
#define ALLBODIES ${BODIES + RIFTED.length}
#define DIKES ${DIKES.length}
#define ALLDIKES ${DIKES.length + RIFTDIKES.length}
#define DROPS ${DROPS.length}
${FRAME}
uniform sampler2D uNoise, uBump, uWave, uShape, uSkin, uSpread, uKindA, uKindB, uGrid, uCones;
uniform int uSeam;           // the column of the shape texture where X = 0 on the left plate
#define RAW (soft(4.5, 1.0, uEdge.z) * (1.0 - uSea.y))        // 1: the sea has only just opened
float ramp(float a, float b, float x) { return clamp((x - a) / (b - a), 0.0, 1.0); }
// One number out of four, by its place. Never v[i] on a vector when i is a variable: for that Chrome on Windows (152 and later) writes a helper of its
// own, and writes it twice when one of the vectors comes from the shared numbers and another does not. Direct3D then refuses the program, and the first
// drawing with it shuts the whole graphics process down. (An array, v[4], is fine.) tests/wilson.spec.js looks for it.
float pick(vec4 v, int i) { return i < 2 ? (i < 1 ? v.x : v.y) : (i < 3 ? v.z : v.w); }
float soft(float a, float b, float x) { float k = ramp(a, b, x); return k * k * (3.0 - 2.0 * k); }
// a height is kept in three bytes
vec3 packed(float y) {
  float v = floor(clamp((y - LOW) / SPAN, 0.0, 1.0) * 16777215.0), a = floor(v / 65536.0), b = floor((v - a * 65536.0) / 256.0);
  return vec3(a, b, v - a * 65536.0 - b * 256.0) / 255.0;
}
float unpacked(vec3 v) { return dot(floor(v * 255.0 + 0.5), vec3(65536.0, 256.0, 1.0)) / 16777215.0 * SPAN + LOW; }
float height(ivec2 i) { return unpacked(texelFetch(uShape, i, 0).rgb); }
// t: column and row of the shape texture
float tall(vec2 t) {
  ivec2 i = ivec2(t); vec2 f = t - vec2(i);
  return mix(mix(height(i), height(i + ivec2(1, 0)), f.x), mix(height(i + ivec2(0, 1)), height(i + ivec2(1, 1)), f.x), f.y);
}
`;

/* The two edges of the continent after it has broken: conjugate rifted margins (t 1.12 on). Lecture 5 p 21-26 and Péron-Pinvidic et al. 2013: seen from the land,
     proximal     the old rift: thick crust, steep faults, tilted blocks (14, 33b; nothing here)
     necking      the crust thins fast: its top comes down along a great fault, the Moho comes up (`mohoOf` in 14)
     distal       hyperextended: a last thin wedge of crust under one flat fault, small tilted blocks (allochthons) and sand on it; then only mantle, on the sea floor
     outer        the change from mantle to sea floor: first thin veins and lenses of new rock in the mantle and a skin of lava on it, then more and more, until it is crust as everywhere
   u: distance from the edge of the land (d = 0), out to sea; on the land below 0. It is the m of the sea floor: every piece keeps it for ever.
   h: height over the line the sea floor has there (floorY, on the land -0.64 before it sank), so that all of it sinks with its plate.
   Left the lower plate (long and gentle), right the upper plate (short and steep). The same numbers go to the ground, the sea floor and the paint of the cut. */
const MARGINS = [
  // fault: where the great fault comes out on the land (u), its height there, how far down it goes, how soon it is flat. ends: where the crust ends
  { fault: [-0.95, 0.62, 0.62, 3.6], ends: 0.52,
    // the tilted blocks: foot on the side of the land, crest, foot on the side of the sea, height of the crest | how high the sand lies between it and the block before
    blocks: [[-0.87, -0.67, -0.56, 0.52, 9], [-0.56, -0.35, -0.22, 0.30, 9], [0.02, 0.20, 0.31, 0.085, 0.0], [0.31, 0.46, 0.55, 0.045, -0.035], [0.62, 0.74, 0.81, 0.0, -0.13]] },
  { fault: [-0.62, 0.40, 0.46, 4.2], ends: 0.36,
    blocks: [[9, 9.1, 9.2, 0, 9], [-0.46, -0.21, -0.08, 0.19, 9], [0.02, 0.21, 0.32, 0.08, 0.0], [0.45, 0.56, 0.64, 0.0, -0.12], [9, 9.1, 9.2, 0, 9]] },
];
const LAVA = [0.82, 1.52];           // from where on lava lies on the mantle, and where the new crust is as thick as everywhere: a long way, there is no edge where the sea floor begins
const FLAT = 1.05, CALM = 1.95;      // where the floor is as high as the sea floor everywhere, and from where on there is nothing of all this any more
const CRUSTED = 0.33;                // the crust of the sea floor
// The mud that has come since (post-rift). Its clock is the root of how far the ridge has got from the coast: the floor sinks by the same root. It starts when the ridge is `from` away (t 2.2).
// falls: how much comes down far out, how much more at the coast, how fast that ends, for one unit of the clock. bed: how long a bed takes, first: the number of the first one (as in later(), 32).
// cold: how much of the clock goes on when the ridge is dead (the floor goes on sinking, see COOL).
// spread: how soon, going out, the rock sinks under it as much as it is thick: near the coast the sea bed rises (the continental rise), farther out it stays where it was.
const MUD = { from: 1.9, falls: [0.112, 0.143, 0.9], bed: 0.17, first: 2, spread: [0.5, 0.8], cold: 0.35 };
const MUDLEANS = (MUD.falls[1] / MUD.falls[2] / (MUD.falls[0] + MUD.falls[1]) + MUD.spread[0]).toFixed(3);          // how steeply its surface falls right at the coast, as a share of its height there
// the flat fault under all the blocks (from the end of the crust on: the bare mantle)
function detached(k, u) {
  const { fault: [at, high, down, soon], ends } = MARGINS[k], x = u - at;
  return mix(high - down * (1 - Math.exp(-soon * x)) - 0.12 * x, 0, smooth(ends, FLAT, u));
}
// (two of the five of a side stand on the land, three on the bottom of the sea; 9: not there) For the shaders: every block as (feet and crest) and (their heights, how high its flat back lies where there is hardly any block left), the sand before it as (from, to, height, 0)
const listed = (what) => `vec4[10](${MARGINS.flatMap((m, k) => m.blocks.map((b, i) => {
  const [p, c, q, high, sand] = b, before_ = i ? m.blocks[i - 1][1] : 9;
  return "vec4(" + (what === 0 ? [p, c, q, before_ < 0 || before_ > 8 ? -1 : before_] : what === 1 ? p > 8 ? [9, 9, 9, 9] : [detached(k, p), high, detached(k, q), mix(detached(k, p), detached(k, q), (c - p) / (q - p))] : [p > 8 ? -9 : sand, 0, 0, 0]).map((v) => v.toFixed(4)).join(", ") + ")";
})).join(", ")})`;
const both_ = (name) => `(side < 0.0 ? ${MARGINS.map((m) => Array.isArray(m[name]) ? `vec${m[name].length}(${m[name].map((v) => v.toFixed(3))})` : m[name].toFixed(3)).join(" : ")})`;
const MARGIN = `
const vec4 BLOCKS[10] = ${listed(0)}, TOPS[10] = ${listed(1)}, SANDS[10] = ${listed(2)};
float ending(float side) { return ${both_("ends")}; }
// the blocks are no ruled lines: along the coast they wander and get lower or higher. (All of it is 0 at the cut in front.)
float stray(float side, float u, float z) { float w = z - FRONT; return (0.075 * sin(w * (0.92 + 0.13 * side)) + 0.03 * sin(w * 2.3)) * soft(0.0, 0.18, abs(u)) * soft(1.5, 1.0, u); }
// (sprung: first each of them lies flat on the thinned crust it is a part of; only as the plates draw away from it does it come loose, slide down and lean back, and sand fills the room behind it)
float sprung(int i) { return soft(0.0, 0.62, uEdge.w - max(BLOCKS[i].y, 0.0)); }
float stands(int i, float z) { return (0.62 + 0.38 * cos((z - FRONT) * (0.55 + 0.19 * float(i % 5)))) * sprung(i); }
float detach(float side, float u) {
  vec4 n = ${both_("fault")}; float x = u - n.x;
  return x < 0.0 ? n.y - n.z * n.w * x : mix(n.y - n.z * (1.0 - exp(-n.w * x)) - 0.12 * x, 0.0, soft(ending(side), ${FLAT.toFixed(3)}, u));
}
// the upper side of block i at u: its old top, that leans back towards the land, then the fault it slid on. up: how much of its height it has here
float blockTop(int i, float u, float up) {
  vec4 B = BLOCKS[i], T = TOPS[i]; float high = mix(T.w, T.y, up);
  return u < B.y ? mix(T.x, high, (u - B.x) / (B.y - B.x)) : mix(high, T.z, (u - B.y) / (B.z - B.y));
}
// What the bottom of the sea is made of, before any mud lies on it: the flat fault, or a block on it, or the sand between them
float basement(float side, float u, float z) {
  float y = detach(side, u); int first = side < 0.0 ? 2 : 7;          // (the first two of each side stand on the land)
  for (int i = first; i < first + 3; i++) {
    vec4 B = BLOCKS[i];
    if (u > B.x && u < B.z) y = max(y, blockTop(i, u, stands(i, z)));
    if (u > B.w && u < B.y) y += max(SANDS[i].x - y, 0.0) * max(sprung(i), B.w < 0.0 ? soft(B.y, 0.0, u) : 0.0);          // (some of it lies there by the land from the start)
  }
  return y;
}
// the foot of the crust: the Moho under the last of the continent, under the bare mantle the sea floor itself, then the foot of the new crust
float made(float u) { float x = clamp((u - ${LAVA[0].toFixed(3)}) / ${(LAVA[1] - LAVA[0]).toFixed(3)}, 0.0, 1.0); return x * (1.0 + x * (1.0 - x)); }          // how much of the new crust there is here: from a skin of lava to all of it
float footOf(float side, float u) {
  float e = ending(side), y = detach(side, u), k = max(u / e, 0.0);
  if (u < e) y -= (${CRUSTED.toFixed(3)} + detach(side, 0.0)) * (1.0 - k * sqrt(k));
  return min(y, -${CRUSTED.toFixed(3)} * made(u));
}
// The mud on it, bed by bed. A bed lies on all floor that is older than it, so it ends on the rock towards the ridge, the oldest one nearest the coast; and the most comes down by the land.
// Everything counts from the same two sums: how much falls at m, and since when. y: height over the rock's own line (0: the sea floor's crust, before the mud has pressed it down)
#define MUDFROM ${Math.sqrt(MUD.from).toFixed(4)}
float clockOf(float ridge) { return sqrt(ridge + ${MUD.cold.toFixed(2)} * uGrow.y); }          // ridge: how far it is from the coast
float falls(float m) { return ${MUD.falls[0].toFixed(3)} + ${MUD.falls[1].toFixed(3)} * exp(-m / ${MUD.falls[2].toFixed(3)}); }
float since_(float m) { return sqrt(max(m, ${MUD.from.toFixed(3)})); }
float bedAt(float m, float y) { return ${MUD.first.toFixed(1)} + (since_(m) - MUDFROM + (y < 0.0 ? y : y / falls(m))) / ${MUD.bed.toFixed(3)}; }          // (the hollows between the blocks fill up first)
float mudTo(float m, float clock) { float x = clock - since_(m); return x < 0.0 ? x : x * falls(m); }          // how high it has come. clock: see clockOf
float level(float s) { return 1.0 - uSea.y * soft(-0.55, -0.05, s); }          // at the trench (s = 0) all goes down to the line of the sea floor, so that the land lies close on it
float risen(float m) { return exp(-${MUD.spread[0].toFixed(2)} * m) / (1.0 + ${MUD.spread[1].toFixed(2)} * m * m); }          // which part of it stands over that line
// ... and up the slope of the land, d: from its edge. steepness: how high the coast's own beds lie there when the mud starts, how fast they grow
float upSlope(float d) { float k = 1.0 - soft(0.05, 1.05, d); return k + ${MUDLEANS} * d * k * k; }          // (from the sea floor to the slope without a bend)
float bedOn(float d, float h) {
  float grows = 0.27 * (soft(3.8, 0.0, d) - 1.0 + soft(0.05, 1.05, d)) + falls(0.0) * upSlope(d);
  return ${MUD.first.toFixed(1)} + (h - 0.67 * soft(0.05, 1.05, d)) / max(grows, 0.05) / ${MUD.bed.toFixed(3)};
}
struct Margin { float base, foot, mud, sag; };       // heights over the rock's own line: basement, foot of the crust; the mud on top (its thickness); how far all of it has sunk under the mud
// (beside the ridge, where the two sides are still one, both go over into their mean)
Margin marginAt(float side, float m, float q, float z) {
  Margin r = Margin(0.0, -${CRUSTED.toFixed(3)}, 0.0, 0.0); if (m > ${CALM.toFixed(2)}) return r;
  float u = m + stray(side, m, z), own = max(soft(0.0, 0.14, q), soft(0.05, 0.0, m)), n = m + q;
  r.base = basement(side, u, z); r.foot = footOf(side, u);
  if (own < 1.0) { r.base = mix(0.5 * (basement(-1.0, n, z) + basement(1.0, n, z)), r.base, own); r.foot = mix(0.5 * (footOf(-1.0, n) + footOf(1.0, n)), r.foot, own); }
  return r;
}
// how much of the last blocks on the land has come: they slide down as the plates begin to part
float calved() { return soft(0.0, 0.40, uEdge.w); }
`;
// Where everything is. The same sums stand in JS further down.
// The old land on the left plate, by the place on it (u, see BUILT in 24): its surface, and how it bends down under the weight of the mountains: a basin in
// front of them, a faint swell before it, and its edge goes in under the other continent.
const SHORE = `
float shelf(float u) { return 0.10 - 0.12 * soft(1.0, 2.2, u) - 0.75 * soft(2.4, 3.4, u); }
float flexed(float u) { return uLoad.x * (0.05 * exp(-(u + 10.4) * (u + 10.4) / 0.8) - 0.68 * soft(-9.8, -4.8, u)) - uLoad.y * 0.85 * soft(-4.0, 3.2, u); }
`;
const sided = (i) => `(side < 0.0 ? vec4(${PIECES[0][i]}) : vec4(${PIECES[1][i]}))`;
const PLACE = SHORE + MARGIN + `
// how thick young sand and mud lie at a column and row of the shape texture, 0..1
float youth(vec2 t) {
  ivec2 i = ivec2(t); vec2 f = t - vec2(i);
#define YOUNG(x, y) texelFetch(uShape, i + ivec2(x, y), 0).a
  return mix(mix(YOUNG(0, 0), YOUNG(1, 0), f.x), mix(YOUNG(0, 1), YOUNG(1, 1), f.x), f.y);
}
// both coasts follow the same wavy line, so they fit each other
float wave(float z) { return uForm.z * (0.40 * sin(z * 0.62 + 0.9) + 0.18 * sin(z * 1.43 + 2.2)); }

// distance from the plate's edge (d0: in the finished mountains) with the belt this wide
float spread(float side, float d0, float belt) { return d0 + belt * (side < 0.0 ? LEFT : RIGHT) * soft(0.0, 5.0, d0); }
float away(float side, float d0) { return spread(side, d0, uForm.x); }      // at this moment

// The numbers of the rift for every row of the file (row: may lie between two of them), out of a table that is made when the time has moved: see F_ROWS in 14.
// k: 0 where the faults' crests lie in the end, 1 how much new width each has made by then, 2 .. 4 see rift() in 14
uniform highp usampler2D uRows;
vec4 rowOf(float side, int k, float row) {
  int i = min(int(row), int(uSize.y) - 2); if (side > 0.0) k += 5;
  return mix(uintBitsToFloat(texelFetch(uRows, ivec2(k, i), 0)), uintBitsToFloat(texelFetch(uRows, ivec2(k, i + 1), 0)), row - float(i));
}
vec4 slips(float side) { return side < 0.0 ? uSlipA : uSlipB; }              // how much of it has come, 0..1
// The distance now of a point that lies at d when the continent has been pulled apart. The slope of a fault has no width before it slips.
float sofar(float side, float d, float row) {
  if (uForm.y <= 0.0) return d;
  vec4 h = rowOf(side, 1, row);
  return d - dot(1.0 - slips(side), clamp(d - rowOf(side, 0, row) + h, vec4(0.0), h));
}

// the plate on its way down: along, down, angle
vec3 slab(float s) {
  float k = clamp((s + BEND) / STEP, 0.0, float(POINTS) - 1.001);
  int i = int(k);
  return mix(uSlab[i].xyz, uSlab[i + 1].xyz, k - float(i));
}
float along(float s) { return s < -BEND ? s : slab(s).x; }
// how much the rock leans, this far down (0 at the Moho, 1 at the plate's lower side, which bends more gently)
float lean(float s, float down) { return mix(slab(s).z, 0.5 * (slab(s - 1.4).z + slab(s + 1.4).z), soft(0.0, 1.0, down)); }

// X of a point of the land, d: its distance now
float acrossX(float side, float d, float z) {
  float x;
  if (side > 0.0) x = uEdge.y + d + slab(0.0).x * uSea.w;
  else { float s = -uEdge.z - d; x = uEdge.y + mix(s, along(s), uSea.w); }
  return x + wave(z) * (1.0 - soft(0.0, 7.0, d));
}
float plateX(float side, float d, float z, float row) { return acrossX(side, sofar(side, d, row), z); }

// the ridge steps aside along three long cracks (transform faults)
float offs(float z) { return 0.55 * soft(1.28, 1.12, z) - 0.95 * soft(-2.22, -2.38, z) + 0.7 * soft(-5.92, -6.08, z); }

// depth of the sea floor, q = distance from the ridge, s = distance past the trench
float dent(float s) { return uSea.y * (0.05 * exp(-(s + 1.5) * (s + 1.5) * 4.0) - 0.16 * exp(-s * s * 2.5)); }          // a low swell, then the trench. (Only the upper side of the plate has them, its lower side runs on evenly)
float floorY(float q, float s) {
  q = max(q, 0.0);          // (the floor of the valley along the ridge is flat, not a sharp edge that the columns of the cut and of the sea cannot both follow)
  float y = -(0.44 + 0.27 * sqrt(sqrt(q * q + 0.0009) + uGrow.y)) - 0.10 * uGrow.z * exp(-q * q * 60.0);
  return mix(-0.5, y, uAge.w) + dent(s);
}
// the floor of the rift valley falls towards the front: from there the sea comes in
float lows(float z) { return (1.0 - uAge.w) * (0.07 * sin(z * 0.8 + 0.7) - 0.011 * (z + 2.5)); }
float edgeQ(float side, float z) { return abs((side > 0.0 ? uEdge.z : 0.0) - uEdge.w - uForm.w * offs(z)); }
float edgeY(float side, float z) {
  if (side > 0.0) return floorY(edgeQ(side, z), 0.0) + slab(0.0).y + lows(z);
  return floorY(edgeQ(side, z), -uEdge.z) + slab(-uEdge.z).y + lows(z);
}
// How high the mud lies over that at the edge of the land: what has come there (x), and what lies before it now (y): when the plate goes down it takes its mud along, and other mud comes
vec2 foothill(float side, float z) {
  float clock = clockOf(uEdge.w - side * uForm.w * offs(z)), gone = side > 0.0 ? max(2.0 * uEdge.w - uEdge.z, 0.0) : 0.0;
  return max(vec2(mudTo(0.0, clock), mudTo(gone, clock) * risen(gone)), 0.0);
}
// ... and on the slope, d from the edge, s past the trench
float foothill(vec2 k, float d, float s) { return (k.x * upSlope(d) - (k.x - k.y) * soft(0.5, 0.0, d)) * level(s); }
// How far the old land at u has come down, s past the trench: with the plate that bends there, at its thin edge to the level of the sea floor, and in the end
// only under the weight of the mountains.
float lowered(float u, float s) { return uSea.w * ((s > -BEND ? slab(s).y : 0.0) + (floorY(uEdge.w, s) - shelf(LEFT)) * soft(1.2, LEFT, u)) + flexed(u); }
// The edge of a plate at the bottom of the sea. When the old land itself comes into the trench it is thicker than the sea floor before it, and lifts all that lies over it.
float brink(float side, float z) {
  float u = min(LEFT * uForm.x + (side > 0.0 ? uEdge.z : 0.0), LEFT);
  return edgeY(side, z) + shelf(u) - shelf(LEFT) + (shelf(LEFT) - floorY(uEdge.w, 0.0)) * (1.0 - soft(1.2, LEFT, u));
}
// how far the mountains have come here: they start where the plates meet, and at first they stay there
float grown(float d0) { return soft(0.0, 1.0, (uGrow.x - (0.07 + 0.15 * soft(0.52, 0.20, uGrow.x)) * min(d0, 6.0)) / 0.58); }

// The volcanoes of the file, side by side in a texture: three, then a caldera and what rain leaves of it, twice; last four islands.
// In the first three stand beside the height: the height with streams of lava on it, how far a place is from a stream's edge, how far down the stream (see 51).
vec4 heaped(vec2 e, int which) { return textureLod(uCones, vec2((float(which) + 0.5 + e.x * 0.4717) / 11.0, 0.5 + e.y * 0.4717), 0.0); }
float heap(vec2 e, int which) { return heaped(e, which).r; }
float sunk;                  // how much of this place has gone down with the top of an old volcano, 0..1
// All that stand here, each turned its own way
float cones(vec2 w) {
  float y = 0.0; sunk = 0.0;
  for (int i = 0; i < CONES; i++) {
    vec4 c = uCone[i];
    vec2 e = (w - c.xy) / c.w;
    if (c.z <= 0.0 || dot(e, e) >= 1.0) continue;
    vec2 t = vec2(cos(float(i) * 2.4), sin(float(i) * 2.4)); e = vec2(e.x * t.x - e.y * t.y, e.x * t.y + e.y * t.x);
    vec4 k = heaped(e, i % 3); float h = VALLEY(i) ? k.g : k.r; int old = OLDFIRE(i);
    // The top sinks in one piece into the emptied chamber, along a crack that runs all round it, and leaves a caldera
    if (old >= 0 && pick(uOld, old) > 0.0) {
      float hole = heap(e, 3 + old * 2), down = pick(uOld, old); sunk = soft(0.04, 0.22, h - hole) * soft(0.0, 0.5, down);
      h = mix(max(min(hole, h + 0.4 * down), h - down), heap(e, 4 + old * 2), uOld.z);
    }
    y = max(y, c.z * h);
  }
  return y;
}

// A point of the sea floor. right: 0 left half, 1 right half, row: the file's row at z
struct Sea { vec3 at; float q; float s; float m; Margin edge; };
// the piece of sea floor that was born m from the coast
Sea seaAt(float m, float right, float z, float row) {
  float o = offs(z) * (right > 0.5 ? -1.0 : 1.0);
  float ridge = uEdge.w + uForm.w * o;                  // the ridge, seen from this coast
  float p = min(m, ridge);                              // m belongs to this piece of floor for ever. Not born yet: still at the ridge
  float a = right > 0.5 ? 2.0 * uEdge.w - p : p;
  Sea r;
  r.m = p; r.q = ridge - p; r.s = a - uEdge.z; r.edge = marginAt(right * 2.0 - 1.0, p, r.q, z);
  // (past the trench more than half of the mud is scraped off, at the end of the floor all of it: it is in the pile in front of the land)
  float s = r.s + uPlate.y, mud = mudTo(p, clockOf(ridge)), left = max(mud, 0.0) * (1.0 - 0.6 * soft(0.0, 0.7, s)) * (1.0 - mix(1.0 - level(s), soft(0.0, 0.4, s), right) * soft(0.4, 0.0, p));
  r.edge.mud = max((mud < 0.0 ? mud : left) - r.edge.base, 0.0); r.edge.sag = left - max(mud, 0.0) * risen(p) * level(s);
  vec3 c = slab(r.s);
  r.at = vec3(uEdge.y + (r.s < -BEND ? r.s : c.x) + wave(z), floorY(r.q, r.s) + r.edge.base + r.edge.mud - r.edge.sag + c.y + lows(z), z);
  // when the plates meet, their edges take the last of the sea floor with them on their way up
  float a0 = tall(vec2(uSeam, row)) - edgeY(-1.0, z) - foothill(-1.0, z).y * level(uPlate.y - uEdge.z), a1 = tall(vec2(uSeam + 1, row)) - edgeY(1.0, z) - foothill(1.0, z).y * level(0.0);
  r.at.y += mix(a0, a1, ramp(-max(uEdge.z, 1e-4), 0.0, r.s)) * ramp(0.35, 0.08, r.s);
  return r;
}
// f: 0 at the coast .. 1 at the ridge when the ocean is widest. The columns lie closest where the blocks of the margin are, and follow them where they wander
Sea sea(float f, float right, float z, float row) {
  float m = f * (0.36 + f * (0.18 + f * (1.96 - 1.5 * f))) * (uMore.x + offs(z) * (right > 0.5 ? -1.0 : 1.0));
  return seaAt(m - stray(right * 2.0 - 1.0, m, z), right, z, row);
}
`;

/* ── Where the volcanic islands are welded on (NOTES-islands.md, "At the trench") ──
   An island is too thick and light to go down whole: its foot stays with the sinking plate, its upper part is scraped off, jacked up and welded to the edge of the
   other continent. The land gives way for it: the pile before the coast is pressed up round it, to a low point of land. docks() in 71 fills uDock:
   distance from the right plate's edge, Z, radius, how much of this has come. Nothing is asked where no island is near. */
const DOCKS = `
float docked(float y, float d, float z, float rough) {
  if (d > 3.2) return y;
  for (int i = 0; i < ${ISLES.length}; i++) if (uDock[i].w > 0.0) {
    // a low point of land, longer towards the coast so that it is joined to it. Out at sea it falls off about as gently as the pile it lies on, and runs out into it
    vec4 k = uDock[i]; float r = length((vec2(d, z) - k.xy) * vec2(d < k.x ? 1.0 : 0.6, 1.0)) + 0.40 * rough + 0.05 * sin(5.0 * z + 4.0 * d);
    float top = mix(-0.95, 0.05, k.w) + 0.09 * soft(0.6 * k.z, 0.0, r) - 0.80 * max(r - 0.40 * k.z, 0.0), h = max(0.24 - abs(top - y), 0.0);
    y = mix(y, max(y, top) + h * h, soft(0.0, 0.4, d));
  }
  return y;
}
`;
// The blocks of the rift: stiff pieces of crust between the faults, that slide down, lean back and take the old land on top of them along.
const RIFT = `
// how far a fault has gone down at a distance u in front of its crest: steep above, flat where the crust gets soft. sunk: how far its crest has sunk
float slide(float u, float sunk) { float deep = max(HILL + 0.90 + sunk, 0.2); return deep * (1.0 - exp(-2.0 * u / deep)); }

struct Rift {
  vec4 c, h, e;      // the faults, from the middle outwards: crest in the end, new width in the end, how much of it has come
  vec4 sunk, lean;   // the blocks behind them: how far each has sunk at its crest, how much it leans back
  vec4 was, now;     // where these faults cut the old land, and where their crests are now
  float low, mid;    // how far the piece in the middle has sunk, at its edge and at its own middle: it lies askew between the two sides
  float broad;       // the deep crust is drawn out smoothly: over how wide a zone. It grows with the rift and fits the other side's in the middle
};
void placeFaults(inout Rift r) {
  r.was = r.c - vec4(r.h.x, r.h.x + r.h.y, r.h.x + r.h.y + r.h.z, STRETCH);
  vec4 u = r.h * r.e; r.now = r.was + vec4(u.x, u.x + u.y, u.x + u.y + u.z, u.x + u.y + u.z + u.w);
}
Rift rift(float side, float row) {
  Rift r; vec4 a = rowOf(side, 3, row), b = rowOf(side, 4, row);
  r.c = rowOf(side, 0, row); r.h = rowOf(side, 1, row); r.e = slips(side); r.sunk = rowOf(side, 2, row); r.lean = vec4(a.xyz, 0.0); r.low = a.w; r.mid = b.x; r.broad = b.y;
  placeFaults(r); return r;
}
float nowAt(Rift r, float d) { return uForm.y <= 0.0 ? d : d - dot(1.0 - r.e, clamp(d - r.c + r.h, vec4(0.0), r.h)); }          // the same as sofar() in 12

float shoulder(Rift r, float d) { return r.sunk.w * exp(-max(d - r.c.w, 0.0) / 1.1); }
// How far the rock at d has moved up or down with its block (x), and how far the ground there lies under the old land of that block:
// on the slope of a fault, which is new, it counts from the crest (y)
vec2 moved(Rift r, float d) {
  vec2 y = vec2(mix(r.mid, r.low, clamp(d / r.was.x, 0.0, 1.0)), 0.0);
  for (int i = 0; i < 4; i++) {
    float u = pick(r.c, i) - d, e = pick(r.e, i), low = pick(r.sunk, i);
    if (u < pick(r.h, i)) y = vec2(i == 3 ? shoulder(r, d) : low + pick(r.lean, i) * u * (u > 0.0 ? e : 1.0), u > 0.0 ? slide(u * e, low) : 0.0);
  }
  return y;
}
float ground(Rift r, float d) { vec2 y = moved(r, d); return y.x - y.y; }
// the same without the steps between the blocks, n: the distance now
float smoothed(Rift r, float d, float n) {
  vec4 u = r.h * r.e, m = vec4(r.sunk.xyz - 0.5 * r.lean.xyz * (r.was.yzw - r.was.xyz), shoulder(r, d)); float y = r.mid, last = y;
  for (int i = 0; i < 4; i++) { float at = pick(r.now, i) - 0.5 * pick(u, i), none = soft(at - 1.0, at + 1.0, 0.0), next = pick(m, i); y += (next - last) * (soft(at - 1.0, at + 1.0, n) - none) / (1.0 - none); last = next; }
  return y;
}
// The foot of the crust (Moho) as high as it lies now. It rises evenly from the thick land to the middle, or to the sea, and never dips on the way: the crust only gets thinner (the user, 1 January 2027, about a
// bump where the margin begins: "it should follow the trend"). n: distance from the middle or the edge, e: how high that edge lies
float mohoOf(Rift r, float n, float e) {
  float all = r.now.w - r.was.w, t = tanh(n / r.broad);
  return -2.0 + (2.0 + mix(HILL + r.mid - (HILL + 2.0) * (1.0 - all / r.broad), e - 0.33, soft(0.0, 0.1, uEdge.z))) * (1.0 - t * t);
}
// The room over the sunken side of a block fills with sand as fast as it opens, level from the fault to where the block comes out of it,
// never over the crest it ends at. b: height of the old land
float filled(Rift r, float d, float z, float b) {
  if (d > r.c.w) return -9.0;
  float y = mix(HILL + r.mid - 0.35 * (1.0 - soft(0.0, 0.5, r.e.y)), -0.5 + lows(z), soft(0.0, 1.0, r.e.x)), edge = r.c.x - r.h.x * soft(0.5, 0.05, r.e.x), near = soft(edge - 0.15, edge, d), top = r.sunk.x;
  for (int i = 0; i < 3; i++) if (d > pick(r.c, i)) {
    float out_ = (pick(r.was, i + 1) - pick(r.was, i)) * mix(1.0, 0.35 + 0.25 * soft(0.3, 1.5, min(FRONT - z, z - BACK)), soft(0.0, 0.16, pick(r.h, i + 1)));
    top = pick(r.sunk, i); y = HILL + top - pick(r.lean, i) * out_ - 0.35 * (1.0 - soft(0.0, 0.5, pick(r.e, i + 1))); near = soft(1.2 * out_, 0.0, d - pick(r.c, i));
    if (i < 2) y = max(y, min(uSea.x + 0.012, -0.375));          // (no ponds)
  }
  return y - near * max(y - b - top + 0.03, 0.0);
}
// how far the quiet coast has sunk since: most by the sea floor, which cools and sinks beside it
float settled(float d, float e) { return uAge.y * 0.17 * soft(0.0, 0.9, d) * soft(4.4, 2.0, d) + max(-0.64 - e, 0.0) * soft(3.8, 0.0, d); }
`;

// The land before the collision, RIFTED: the rift is long over (see F_SHAPE). H: final height, b: old height, r: how far the final land rises over its surroundings.
const EARLY = DOCKS + `
// rain cuts gullies into the slopes of the rift. d: the distance in the end, so that they stay where they are while the slope grows
float worn(float side, float d, float z) {
  float w = soft(0.0, 0.3, d) * soft(3.2, 2.6, d);
  if (w <= 0.0) return d;
  float a = textureLod(uNoise, vec2(z * 0.11 + side * 0.31, d * 0.05), 1.0).b, b = textureLod(uNoise, vec2(z * 0.31, d * 0.15 + side * 0.2), 2.5).b;
  return d + w * (0.4 + 0.6 * uAge.x) * (0.22 * (a - 0.45) + 0.15 * (b - 0.45));
}
uniform vec4 uLakeRows;      // the lakes' rows in the file
float pooled = 0.0;          // 1: a lake
// young: how much sand and mud lies on the old land here
float riftY(Rift k, float side, float d, float z, float b, float r, out float young) {
  float n = worn(side, d, z), y = b + ground(k, n), f = filled(k, n, z, b);
  // Level lakes at the foot of the great faults, with a low bank at the block's crest. When the sea comes they are full of sand
  if (n > k.c.z && n < k.c.w) {
    int i = (side < 0.0 ? 0 : 2) + (z < (side < 0.0 ? 0.0 : -3.9) ? 1 : 0);
    float w = max(HILL + rowOf(side, 2, pick(uLakeRows, i)).z - 0.08 - 0.3 * soft(0.75, 0.25, k.e.w), uAge.y > 0.1 ? uSea.x + 0.012 : -9.0), bank = 0.15 * (k.was.w - k.was.z); f = mix(f, min(f, w - 0.08), soft(2.4, 1.7, abs(z - pick(vec4(${LAKES.map((l) => l[1])}), i))));
    if (w > max(f, y)) { pooled = n < k.c.z + bank || w - max(f, y) < 0.09 * textureLod(uNoise, vec2(d * 0.5, z * 0.3), 2.0).r - 0.02 ? 0.0 : 1.0; f = w + 0.01 - 0.01 * pooled; }
  }
  young = max(f - y, 0.0);
  return y + young + r * 0.22 * uAge.x * soft(k.c.w - 0.3, k.c.w + 0.25, d) * soft(5.2, 3.2, d);
}

float before(Rift k_, float side, float d, float z, float b, float r, out float young) {
  float e = brink(side, z), bend = 0.0, near = d;
  if (side < 0.0 && uEdge.z + d < BEND) bend = slab(-uEdge.z - d).y - slab(-uEdge.z).y * (1.0 - ramp(0.0, BEND - uEdge.z, d));
  if (side < 0.0) d += uPlate.y;          // from the collision on the left coast comes to the seam and goes in under the other continent, with its shallow sea
  float rough = textureLod(uNoise, vec2(z, d) * 0.21 + side * 0.17, 0.0).r - 0.5;
  float y = RIFTED ? 0.0 : riftY(k_, side, d, z, b, r, young);
  // a quiet coast: steep foot, wide shallow shelf, low shore; the edges of the old rift stand behind it as hills
  float k = d + (0.13 * sin(z * 1.7 + side) + 0.12 * sin(z * 0.63 + side * 2.0) + 0.42 * rough) * soft(0.5, 1.6, d);
  float p = mix(e, -0.30, soft(0.05, 1.05, k));
  p = mix(p, -0.045, soft(0.7, 2.0, k));
  p = mix(p, b * mix(0.45, 1.0, soft(2.4, 4.4, d)) + uRift.x * (1.0 - ramp(2.5, 4.4, d)) * (1.0 + 1.9 * r), soft(1.85, 2.7, k));
  vec2 mud = foothill(side, z); float s = side < 0.0 ? -uEdge.z : 0.0; p += foothill(mud, d, side < 0.0 ? s - near : s); e += foothill(mud, side < 0.0 ? uPlate.y : 0.0, s);          // the mud of the deep sea reaches up its foot (see 11)
  if (side < 0.0) p = mix(e, p, max(soft(0.0, 0.5, near), soft(0.1, 0.0, uPlate.y)));      // (the front of what lies over it)
  y = RIFTED ? p : mix(y, p, uAge.y);
  if (near < 0.001 && uAge.w > 0.0) y = e;
  if (uAge.y > 0.0) young = d < 3.2 ? max(y - b - ground(k_, d) + settled(d, edgeY(side, z)), 0.0) : 0.0;
  if (RIFTED && side > 0.0 && uAge.z > 0.0) {
    // the coast above the sinking plate: trench wall, narrow shelf, a high rim with volcanoes
    float a = mix(e, -0.62, ramp(0.0, 0.3, d)), w = uGrow.w;
    a = mix(a, -0.10, ramp(0.3, 0.8, k));
    // what the sinking plate loses is scraped off and piled up in front: a wedge that climbs from the trench to the coast
    a = mix(a, mix(e, -0.12, pow(ramp(0.0, 1.15 + 0.6 * w, d + 0.3 * rough * soft(0.0, 0.4, d)), 0.8)), w);
    a = mix(a, b + 0.20, soft(0.75 + 0.75 * w, 1.5 + 0.6 * w, k));
    a = mix(a, b + 0.08, ramp(1.5 + 0.5 * w, 2.1 + 0.3 * w, d));
    a = mix(a, b + 0.36, soft(2.1, 2.9, d));
    a = mix(a, b, soft(3.5, 5.2, d));
    a += r * 0.42 * soft(0.9, 1.7, d) * soft(6.0, 3.6, d);
    // here and there the pile stands out of the water, as a row of long, low islands
    float g = (d - 0.78 - 0.35 * w - 0.30 * rough) / 0.21;
    a += w * exp(-g * g) * (0.37 + 0.27 * sin(z * 2.2 + 0.4) + 0.6 * rough);
    y = mix(y, docked(a, d, z, rough), uAge.z);
  }
  // (the sea floor starts level with the land it was torn from)
  if (!RIFTED && uEdge.w > 0.0) y = mix(y, mix(e, y, soft(0.0, 0.22, d)), soft(0.0, 0.16, uEdge.w));
  // the last blocks of the thinned edge stand out of the slope a little (see 11), until mud has buried them
  if (uEdge.w > 0.0 && uAge.z < 1.0 && uPlate.y <= 0.0 && d < 1.0) {
    int i = side < 0.0 ? 0 : 5; float u = -d + stray(side, -d, z); if (u > BLOCKS[i].z) i++;
    if (u > BLOCKS[i].x && u < BLOCKS[i].z) y = mix(y, max(y, blockTop(i, u, stands(i, z)) - 0.64 - settled(d, edgeY(side, z))), calved() * (1.0 - uAge.z));
  }
  // the last of the sea between the continents fills with what both sides shed into it
  return uPlate.y > 0.0 && near < 2.8 ? max(y + bend, mix(-2.0, 0.05, soft(0.2, 2.6, uPlate.y)) + 0.05 * rough) : y + bend;
}
`;


// The table itself: a row of the file per line, five places of four numbers for the left plate and five for the right one. The same sums stand in 10.
const F_ROWS = HEAD + PLACE + RIFT + `
out uvec4 o;
vec4 pieces(float side, float z) { z -= FRONT; return sin(z * ${sided(0)} + ${sided(1)} + 0.5 * sin(0.6 * z + side)); }
vec4 heaves(float side, float z) {
  vec4 s = pieces(side, z), w = max(s + 0.95, 0.0); float first = 0.45 + 0.07 * s.x;
  w *= (STRETCH - first) / (w.y + w.z + w.w); w.x = first; return w;
}
vec4 crests(float side, float z, vec4 h) {
  vec4 at = (side < 0.0 ? vec4(${FAULTS[0]}) : vec4(${FAULTS[1]})) + vec4(${BOWS}) * pieces(side, z) + 0.018 * sin(3.1 * z + vec4(0.0, 2.0, 4.0, 6.0) + side);
  at.z = max(at.z, at.y + 0.16); at.w = max(at.w, at.z + 0.24);
  return at + vec4(h.x, h.x + h.y, h.x + h.y + h.z, STRETCH);
}
// how high the next block hangs: from the one behind it, u down the fault between them, and then across its own top, wide_ wide
float hung(float from, float u, float lean, float own, float wide_) { return from - slide(u, from) + lean * u + own * wide_; }
Rift half_(float side, float z) {
  Rift r; r.h = heaves(side, z); r.c = crests(side, z, r.h); r.e = slips(side);
  // (with no fault between them two blocks are one)
  vec3 own = (side < 0.0 ? vec3(${LEANS[0]}) : vec3(${LEANS[1]})) * (1.0 + 0.25 * sin(z * vec3(0.93, 0.71, 0.55) + side * vec3(0.8, -0.9, 0.7) + vec3(3.2, 4.3, 5.1))) * r.e.yzw;
  r.lean.w = 0.0; r.lean.z = own.z * soft(0.0, 0.2, r.h.w); r.lean.y = mix(r.lean.z, own.y, soft(0.0, 0.2, r.h.z)); r.lean.x = mix(r.lean.y, own.x, soft(0.0, 0.2, r.h.y));
  // the high shoulder first, then down, fault by fault: a block hangs on the one behind it
  r.sunk.w = (0.18 + 0.10 * sin(z * 0.55 + side * 0.7 + 5.1)) * (0.35 + 0.65 * soft(0.0, 0.26, r.h.w)) * r.e.w;
  r.sunk.z = hung(r.sunk.w, r.h.w * r.e.w, r.lean.w, r.lean.z, r.c.w - r.h.w - r.c.z);
  r.sunk.y = hung(r.sunk.z, r.h.z * r.e.z, r.lean.z, r.lean.y, r.c.z - r.h.z - r.c.y);
  r.sunk.x = hung(r.sunk.y, r.h.y * r.e.y, r.lean.y, r.lean.x, r.c.y - r.h.y - r.c.x);
  float u = r.h.x * r.e.x; r.low = r.sunk.x - slide(u, r.sunk.x) + r.lean.x * u;
  placeFaults(r); return r;
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); int k = at.x % 5; float side = at.x > 4 ? 1.0 : -1.0, z = texelFetch(uGrid, ivec2(at.y, 4), 0).x;
  Rift r = half_(side, z), other = half_(-side, z);
  float mine = dot(r.h, r.e), both_ = 0.5 * (mine + dot(other.h, other.e));
  r.mid = mix(r.low, other.low, r.was.x / (r.was.x + other.was.x));
  r.broad = both_ > 0.0 ? max(mine / both_, 0.1) * (1.0 + 0.533 * both_) : 1.0;
  o = floatBitsToUint(k == 0 ? r.c : k == 1 ? r.h : k == 2 ? r.sunk : k == 3 ? vec4(r.lean.xyz, r.low) : vec4(r.mid, r.broad, 0.0, 0.0));
}`;
// Light: the sun and its shadow, the sky, the air behind the block.
const LIGHT = `
uniform sampler2DArrayShadow uShadow;

// the dark air behind the block, with light standing in it (n: -1..1 on the screen)
vec3 air(vec2 n) {
  vec3 c = mix(uLow.rgb, uTop.rgb, soft(-1.0, 1.0, n.y));
  vec2 g = (n - uGlow.xy) * uGlow.zw;
  return c + uHor.rgb * exp(-dot(g, g));
}
vec2 spot() { return gl_FragCoord.xy * uView.xy - 1.0; }
vec3 dome(vec3 n) { return mix(uGndA.rgb, uSkyA.rgb, n.y * 0.5 + 0.5); }              // light from the sky and the ground
float grain() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }

// what still water sees when it looks up along d
vec3 heaven(vec3 d) {
  float up = clamp(d.y, 0.0, 1.0), low = pow(1.0 - up, 4.0), to = max(dot(d, uSun.xyz), 0.0);
  vec3 c = mix(uSkyA.rgb * 0.80, uSkyA.rgb * 1.5 + uSunC.rgb * 0.05, low);
  return c + uDusk.rgb * low * (0.3 + 1.5 * max(dot(d.xz, uTexel.zw), 0.0)) + uSunC.rgb * 0.22 * pow(to, 12.0);
}

// The shadow map holds two pictures from the sun: 0 close around what we look at, 1 the whole block.
vec3 inShade(int m, vec3 p) { vec4 q = vec4(p, 1.0); return vec3(dot(uShade[m * 3], q), dot(uShade[m * 3 + 1], q), dot(uShade[m * 3 + 2], q)); }
float tap(vec3 q, float m, vec2 o) { return LOOK(vec4(q.xy + o, m, q.z)); }
// Four by four points of the map, the middle ones count most. The card mixes four points at a time, so four looks do,
// each at the place and with the weight that give every point its share.
float tent(vec3 q, float m) {
  vec2 at = q.xy * uAhead.w - 0.5, f = fract(at), wa = 3.0 - 2.0 * f, wb = 1.0 + 2.0 * f, a = ((2.0 - f) / wa - 1.0 - f) / uAhead.w, b = (f / wb + 1.0 - f) / uAhead.w;
  return (wa.y * (wa.x * tap(q, m, a) + wb.x * tap(q, m, vec2(b.x, a.y))) + wb.y * (wa.x * tap(q, m, vec2(a.x, b.y)) + wb.x * tap(q, m, b))) / 16.0;
}
float inside(vec3 q) { vec2 e = abs(q.xy - 0.5); return soft(0.49, 0.44, max(e.x, e.y)); }
// 0 in shadow, 1 in the sun. n: the broad form of the ground, to stand a little off it
float sunlit(vec3 p, vec3 n) {
  float slope = 1.0 - clamp(dot(n, uSun.xyz), 0.0, 1.0);
  vec3 q = inShade(0, p + n * uTexel.x * (0.6 + 2.0 * slope));
  float near = inside(q), a = 1.0, b = 1.0;
  if (near > 0.0) a = tent(q, 0.0);
  if (near < 1.0) { q = inShade(1, p + n * uTexel.y * (0.6 + 2.0 * slope)); b = mix(1.0, tent(q, 1.0), inside(q)); }
  return mix(b, a, near);
}
// the shadows of small clouds that drift between the sun and the land
float clouds(vec3 p) {
  vec2 w = (p.xz + uSun.xz / max(uSun.y, 0.16) * (1.8 - p.y)) * 0.075 + uMistB.xy * 2.0;
  return 1.0 - 0.50 * soft(uMistB.w, uMistB.w + 0.26, textureLod(uNoise, w, 0.0).r * 0.85 + textureLod(uNoise, w * 3.1 + 0.31, 0.0).r * 0.15);
}

// at the far end of the block the land goes over into the air
float far(vec3 p) { float a = max(dot(p - uCam.xyz, uAhead.xyz) - uFog.x, 0.0) * uFog.y; return 1.0 - exp(-a * a); }
vec4 give(vec3 c, vec3 p) { return vec4(clamp(mix(c, air(spot()), far(p)), 0.0, 12.0), 1.0); }
`;

/* ── Patterns, heights and slopes, made on the graphics card ── */
const V_FULL = `
precision highp float;
precision highp int;
out vec2 vN;
void main() { vN = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(vN, 1.0, 1.0); }`;

// Tiles that repeat without a seam. 0: clouds, fine clouds, ridges, cells | 1: broken rock, its slope and height | 2: ripples on water
const F_TILE = `
precision highp float;
precision highp int;
in vec2 vN;
out vec4 o;
uniform int uKind;
uint stir(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; return x ^ (x >> 16); }
float roll(ivec2 p, int n, int s) { p = ((p % n) + n) % n; return float(stir(uint(p.x) + stir(uint(p.y) + stir(uint(s))))) / 4294967295.0; }
float knob(vec2 p, int n, int s) {
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); ivec2 k = ivec2(i);
  float v[4];
  for (int j = 0; j < 4; j++) { ivec2 c = ivec2(j & 1, j >> 1); float a = 6.28318 * roll(k + c, n, s); v[j] = dot(vec2(cos(a), sin(a)), f - vec2(c)); }
  return mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y);
}
float cloud(vec2 p, int n, int rounds, float keep, int s) {
  float a = 0.62, v = 0.0;
  for (int i = 0; i < rounds; i++) { v += a * knob(p * float(n), n, s + i); n *= 2; a *= keep; }
  return v;
}
float ridges(vec2 p, int n, int rounds, float keep, int s) {
  float a = 0.5, v = 0.0, w = 1.0;
  for (int i = 0; i < rounds; i++) { float k = 1.0 - abs(knob(p * float(n), n, s + i)) * 2.0; k *= k; v += a * k * w; w = clamp(k * 1.6, 0.0, 1.0); n *= 2; a *= keep; }
  return v;
}
vec2 cells(vec2 p, int n, int s) {
  p *= float(n); vec2 i = floor(p), best = vec2(9.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 k = ivec2(i) + ivec2(x, y);
    float d = length(vec2(k) + vec2(roll(k, n, s), roll(k, n, s + 7)) - p);
    if (d < best.x) best = vec2(d, best.x); else if (d < best.y) best.y = d;
  }
  return best;
}
float open_(float x) { return clamp(x * 5.0, 0.0, 1.0); }
float crag(vec2 p) {
  p += 0.035 * vec2(cloud(p, 4, 4, 0.5, 50), cloud(p, 4, 4, 0.5, 60));
  vec2 c = cells(p, 13, 70), d = cells(p + 0.02, 41, 80);
  return 0.55 * ridges(p, 5, 6, 0.52, 40) + 0.10 * min(c.x, 0.9) + 0.045 * open_(c.y - c.x) + 0.03 * open_(d.y - d.x);
}
float ripple(vec2 p) {
  float v = 0.0;
  for (int i = 0; i < 34; i++) {
    float r = roll(ivec2(i, 1), 97, 3), a = (roll(ivec2(i, 2), 97, 3) - 0.5) * 2.6 + 0.5, k = 9.0 + 40.0 * r;
    vec2 w = floor(vec2(cos(a), sin(a)) * k + 0.5);
    v += sin(6.28318 * (dot(w, p) + roll(ivec2(i, 3), 97, 3))) / (length(w) + 2.0);
  }
  return v;
}
void main() {
  vec2 p = vN * 0.5 + 0.5;
  if (uKind == 0) {
    o = vec4(0.5 + 0.95 * cloud(p, 4, 7, 0.5, 1), 0.5 + 0.9 * cloud(p, 17, 5, 0.62, 11), ridges(p, 6, 6, 0.55, 21) * 0.95, cells(p, 37, 31).x);
  } else if (uKind == 1) {
    float e = 1.0 / 512.0, h = crag(p);
    vec2 s = vec2(crag(p + vec2(e, 0.0)) - h, crag(p + vec2(0.0, e)) - h) / e;
    o = vec4(0.5 + s * 0.09, h, 0.5 + 0.9 * cloud(p, 32, 4, 0.7, 90));
  } else {
    float e = 1.0 / 512.0, h = ripple(p);
    o = vec4(0.5 + vec2(ripple(p + vec2(e, 0.0)) - h, ripple(p + vec2(0.0, e)) - h) / e * 0.022, 0.5 + h * 0.5, 0.5 + 0.9 * cloud(p, 12, 5, 0.55, 95));
  }
}`;

// The height of every point of the land now, and how thick young sand and mud lie on it (0..0.8 for 0..0.08, 1: a lake). Left plate in the columns up to
// uSeam, right plate after it; X = 0 is there twice.
// There are two of it. later: 0 while the continent is torn apart and its edges sink, 1 from then on, with the coast over the sinking plate and the mountains
const F_SHAPE = (later) => HEAD + PLACE + RIFT + `const bool RIFTED = bool(${later});` + EARLY + `
uniform usampler2D uHigh;    // final height, old height, how far the final land rises over its surroundings
uniform bool uFirst;         // only the floors of the two calderas are asked for ...
uniform sampler2D uFloors;   // ... which are here after that, left and right
out vec4 o;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); int right = at.x > uSeam ? 1 : 0; at.x -= right;
  // The floor of a caldera and its lake are level: as high as the ground is on its side towards the sea, some columns on, where it is lowest.
  if (uFirst) { right = at.x; at = ivec2(uTip[right == 1 ? OLDRIGHT : OLDLEFT].xy + 0.5) - (right == 1 ? ivec2(11, 0) : ivec2(-11, 0)); }
  float side = right == 1 ? 1.0 : -1.0, d0 = abs(texelFetch(uGrid, ivec2(at.x, 3), 0).x), z = texelFetch(uGrid, ivec2(at.y, 4), 0).x, d = away(side, d0), g = grown(d0), young = 0.0;
  Rift k = rift(side, float(at.y));
  vec3 h = vec3(texelFetch(uHigh, at, 0).rgb) / 65535.0;
  float y = h.x * 4.0;                             // the ground without its volcanoes
  if (!RIFTED) y = before(k, side, d, z, h.y, h.z * 8.0 - 4.0, young);
  else if (g < 0.999) y = mix(before(k, side, d, z, h.y, h.z * 8.0 - 4.0, young), y, g);
  if (!uFirst) { float hill = cones(vec2(acrossX(side, nowAt(k, d), z), z)); y = mix(y, unpacked(texelFetch(uFloors, ivec2(right, 0), 0).rgb), sunk) + hill; }
  o = vec4(packed(y), max(min(young * 10.0, 0.8), pooled));
}`;

// How the land slopes, as the world sees it, and its height again for a wider look around.
const F_SKIN = HEAD + PLACE + `
out vec4 o;
vec2 close2(vec2 s) { return s / (1.0 + abs(s)) * 0.5 + 0.5; }                               // a slope, any size, into 0..1
float row(int j) { return texelFetch(uGrid, ivec2(j, 4), 0).x; }
float far_(float side, int i) { return away(side, abs(texelFetch(uGrid, ivec2(i, 3), 0).x)); }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), size = textureSize(uShape, 0) - 1;
  int right = at.x > uSeam ? 1 : 0, first = right * (uSeam + 1), last = right == 1 ? size.x : uSeam;
  ivec3 i = clamp(at.x + ivec3(-1, 0, 1), first, last), j = clamp(at.y + ivec3(-1, 0, 1), 0, size.y);
  float side = right == 1 ? 1.0 : -1.0; vec3 d = vec3(far_(side, i.x - right), far_(side, i.y - right), far_(side, i.z - right));
  float z = row(at.y), za = row(j.x), zb = row(j.z), now = float(at.y), run = plateX(side, d.z, z, now) - plateX(side, d.x, z, now);
  float sx = (height(ivec2(i.z, at.y)) - height(ivec2(i.x, at.y))) / (abs(run) < 0.0008 ? 9.0 : run);
  float sz = (height(ivec2(at.x, j.z)) - height(ivec2(at.x, j.x)) - sx * (plateX(side, d.y, zb, float(j.z)) - plateX(side, d.y, za, float(j.x)))) / (zb - za);
  o = vec4(close2(vec2(sx, sz)), (height(at) - LOW) / SPAN, 1.0);
}`;

/* ── The land ── */
// Vertices hold nothing: their number says which column and row of the grid they are.
const CAST = `
uniform int uInto;           // 0 the picture, 1 and 2 the two shadow maps
vec4 toView(vec3 p) {
  if (uInto == 0) return uVP * vec4(p, 1.0);
  vec4 q = vec4(p, 1.0); int k = uInto * 3 - 3;
  return vec4(dot(uShade[k], q) * 2.0 - 1.0, dot(uShade[k + 1], q) * 2.0 - 1.0, max(dot(uShade[k + 2], q) * 2.0 - 1.0, -0.9999), 1.0);
}`;
const V_LAND = HEAD + PLACE + RIFT + CAST + `
uniform ivec4 uPart;         // right plate?, columns
centroid out vec3 vW; centroid out vec2 vT; centroid out vec4 vM;   // place, column and row, then: X and Z in the finished mountains, how finished, X before the collision
centroid out vec4 vF;        // distance from the plate's edge when the rift is done, and now, how thick young sand lies here (0..1), how far the rock has sunk
void main() {
  vec4 c = texelFetch(uGrid, ivec2(gl_VertexID % uPart.y, uPart.x), 0), r = texelFetch(uGrid, ivec2(gl_VertexID / uPart.y, 2), 0);
  float right = float(uPart.x), side = right * 2.0 - 1.0, d0 = abs(c.x);
  vT = vec2(c.y, r.y);
  Rift k = rift(side, r.y);
  vW = vec3(acrossX(side, nowAt(k, away(side, d0)), r.x), tall(vec2(c.y + right, r.y)), r.x);
  float d = spread(side, d0, 1.0);
  vM = vec4(c.x, r.x, grown(d0), side * d);
  vF = vec4(d, nowAt(k, d), youth(vec2(c.y + right, r.y)), uAge.x > 0.0 && uAge.y < 1.0 && d < 5.0 ? moved(k, d).x * (1.0 - uAge.y) : 0.0);
  gl_Position = toView(vW);
}`;
const F_NONE = `precision mediump float; void main() {}`;

// How the mountain belt is built. Places are those on the left plate as it lies in front of the mountains, where nothing moves:
// u along it (the same as X there), v the height the rock had before the continents met. The land, the cut face and its layers share this.
const BUILT = `
// how far the thrusts, the suture and the mountain fronts stray from their X at the cut face (the same sum in terrain/src/plan3.py)
float wander(float z) { float w = 5.0 - z; return 0.30 * sin(0.55 * w + 0.4) + 0.16 * sin(1.27 * w + 1.9) - 0.2682; }
// the right plate bends down under the mountains too, less (the left one: flexed() in 12)
float sagged(float r) { return -0.42 * uLoad.x * soft(7.6, 4.4, r); }
// how much thicker the squeezed slices have become
float swell(float u) { return 1.0 + 1.9 * uLoad.z * soft(-5.6, 0.6, u); }
// The four great thrusts, as they cut the old land: steep near the ground, then flat along one common sole that dips gently in under the mountains.
// (Their places are found backwards: from where each comes out at the ground, with bending and slips undone.) The last is the main central thrust, which goes deepest.
const vec4 CUTS = vec4(-4.48, -3.06, -1.31, 0.55), RAMPS = vec4(1.0, 1.0, 1.0, 1.6);
float fault(int i, float u) { float d = u - pick(CUTS, i), r = pick(RAMPS, i); return d < 0.0 ? 0.1 - 1.05 * d : 0.1 - r * (1.0 - exp(-0.99 * d / r)) - 0.06 * d; }
// the back thrust on the other side, along the right plate; it comes out at the ground at X = 4.6, for the plate is bent down there
float backfault(float r) { float d = 4.2 - r; return d < 0.0 ? 0.15 - 1.1 * d : 0.15 - 1.0 * (1.0 - exp(-d)) - 0.08 * d; }
// the foot of the beds on the old land (its surface: shelf() in 12), the foot of the crust
float footing(float u) { return -0.10 - 0.32 * soft(-12.5, -2.0, u) - 0.62 * soft(2.4, 3.4, u); }
float crustFoot(float u) { return -2.0 + 0.70 * soft(-0.4, 3.4, u) + 0.20 * soft(2.6, 3.4, u); }          // (at its edge as high as the foot of the sea floor's crust)
// The suture: how high the seam between the plates lies, x from where it comes out at the ground. Steep above, then flatter, down to the Moho.
float seamY(float x) { return x > -0.2 ? 1.55 - log(1.0 + x / 0.30) / 0.63 - 0.46 * soft(1.7, 3.3, x) : 3.294 - (x + 0.2) * 15.9; }
`;
// each: what else to do at every thrust (the cut face draws a line along it). i: which one, h: how high over it the place is, d: how far in from where it cut the old land
const carrying = (each) => `Carried carried(vec2 q, float z${each && ", inout float line"}) {
  Carried c; c.slice = 0; c.calm = q; float thick = 1.0;          // thick: how much thicker it has been squeezed
  // near the core all of it has been folded once more: no thrust and no bed there runs straight
  float lie = soft(-3.2, 0.4, q.x) * soft(0.2, 0.9, uPush[3]) * (0.10 * sin(q.y * 4.6 + 1.3 * sin(q.x * 1.1 + z)) + 0.035 * sin(q.y * 11.0 + 2.0 * q.x)); q.x += lie;
  for (int i = 0; i < 4; i++) {
    float f = fault(i, q.x), h = q.y - f, d = q.x - pick(CUTS, i), push = pick(uPush, i);
    ${each}
    // close to a thrust the beds are dragged along or held back
    float drag = 0.25 * push * exp(-abs(h) / 0.07);
    if (h <= 0.0) { q.x += drag; q.y = fault(i, q.x) + h; break; }
    if (i == 0) { thick = swell(q.x); h /= thick; }
    q.x += push * (1.0 - 0.25 * exp(-h / 0.07)); c.calm += push * vec2(1.0, -0.3); q.y = fault(i, q.x) + h; c.slice = i + 1;
  }
  if (c.slice > 0) {
    // the slices are folded, each in its own way, and their folds lean forward; those of the crystalline core lie down
    int i = c.slice - 1; float w = 5.0 - z, tilt = pick(vec4(1.05, 0.70, 0.95, 0.46), i), tight = pick(vec4(4.6, 5.6, 6.6, 8.4), i), h = q.y - fault(i, q.x);
    vec2 e = vec2(-cos(tilt), sin(tilt)); float b = (q.x * e.y - q.y * e.x) * tight + 0.22 * w + 0.35 * sin(0.7 * w);
    q -= e * pick(vec4(0.07, 0.25, 0.12, 0.22), i) * soft(0.02, 0.45, h) * soft(0.0, 0.4, pick(uPush, i)) * (sin(b + pick(vec4(0.4, 1.5, 0.9, 0.0), i)) + 0.35 * sin(b * 2.3 + 1.7 * float(i)));
  }
  c.from = q;
  return c;
}`;
// Rock: beds, folds and the great thrusts. The land and the cut face share them, so that a bed runs on from one to the other.
const ROCK = `
float shade(float i) { return fract(sin(i * 91.7) * 437.5); }
// beds of rock, each its own shade; faded out where they get finer than the screen can show. y: 1 at the edge between two beds
vec2 beds(float x) {
  float w = max(fwidth(x), 1e-5), i = floor(x), f = x - i;
  float a = shade(i), b = f < 0.5 ? shade(i - 1.0) : shade(i + 1.0), e = min(f, 1.0 - f) / w, gone = soft(0.35, 0.9, w);
  return vec2(mix(mix(0.5 * (a + b), a, soft(0.0, 0.7, e)), 0.45, gone), (1.0 - soft(0.4, 1.4, e)) * (1.0 - gone));
}
// Undo the collision for a place on the left plate (u, v as above, z along the coast): through every thrust it lies over, the outermost first,
// back down the way it came, and then the folds.
struct Carried {
  vec2 from;           // where the rock was before
  vec2 calm;           // and where its grain hangs: each slice goes back in one piece, without folds and drag, neither pulled long nor pressed
  int slice;           // how many thrusts have carried it (0: it lies where it always lay)
};
${carrying("")}
// The beds of the old shelf, from below: sandstone, two of slate, two of limestone, marl. The same six come again in every slice. k: 0 at their foot .. 1
const vec3 SHELF[6] = vec3[6](#a3835a, #524e4a, #6d675d, #c9bfa4, #d8cfb5, #81766a);
vec3 strata(float k) {
  float x = clamp(k, 0.001, 0.999) * 6.0, w = max(fwidth(k) * 6.0, 1e-5), f = fract(x), e = min(f, 1.0 - f) / w; int i = int(x);
  vec3 c = SHELF[i], n = SHELF[clamp(f < 0.5 ? i - 1 : i + 1, 0, 5)];
  return mix(0.5 * (c + n), c, soft(0.0, 0.7, e)) * (0.88 + 0.24 * beds(x * 4.0).x) * (1.0 - 0.45 * soft(1.4, 0.4, e) * soft(0.9, 0.4, w));
}
`;
// What people have made of the ground (needs HEAD before it); farmland (52) draws the map of it from village.py's lists.
// Pasture, ripe grain, oats, meadow, mown grass, stubble, potatoes, bare earth, orchard, garden, yard, churchyard: colour, how far apart the rows are, how clear
const CROPS = [["#5c6236", 1, 0], ["#a3864a", 0.0045, 0.10], ["#8f8752", 0.0045, 0.10], ["#545f30", 0.011, 0.05], ["#7b7f45", 0.0115, 0.17], ["#a7925f", 0.005, 0.16], ["#465330", 0.0056, 0.42], ["#66503b", 0.005, 0.22], ["#5b6636", 0.011, 0.04], ["#5e693a", 0.007, 0.03], ["#8d8069", 1, 0], ["#5b6a39", 1, 0]];
// The map: its first point (X, Z), how far its points are apart, how far from an edge it can tell, columns, rows
const PLOT = [-9.5, -1.7, 0.004, 0.016, 1600, 1670];
const FARMS = `
uniform sampler2D uFarm;     // how far inside a road and a field (0.5: on the edge), what grows there, which way its rows run
const vec4 MAP = vec4(${PLOT.slice(0, 4)});
const vec3 CROP[] = vec3[](${CROPS.map((c) => c[0])});
const vec2 ROWS[] = vec2[](${CROPS.map((c) => `vec2(${c[1]}, ${c[2]})`)});
// one look at the map: colour times cover, cover. mx, my, wide: how far a point of the screen reaches
vec4 plot(vec2 m, vec2 mx, vec2 my, float wide, float fine) {
  vec2 at = (m - MAP.xy) / MAP.z; vec4 k = textureLod(uFarm, (at + 0.5) / vec2(textureSize(uFarm, 0)), 0.0);
  if (k.r + k.g <= 0.0) return vec4(0.0);
  vec2 inside = (k.rg * 2.0 - 1.0) * MAP.w, is = texelFetch(uFarm, ivec2(at + 0.5), 0).ba; int kind = int(is.x * 255.0 + 0.5); vec2 row = ROWS[kind], over = vec2(-sin(is.y * 3.14159), cos(is.y * 3.14159));
  if (kind == 10) inside.y -= 0.018 * fine;      // (grass grows into a yard from its sides)
  vec3 c = CROP[kind] * (0.78 + 0.44 * fine) * (1.0 + row.y * sin(dot(m, over) / row.x * 6.28318) * soft(0.6, 0.2, (abs(dot(mx, over)) + abs(dot(my, over))) / row.x));
  // long grass between the fields; over all of it the road, with a ditch on both sides
  float h = 0.5 * wide, cover = soft(-0.0022 - h, 0.0006 + h, inside.y), road = soft(-0.0006 - h, 0.0007 + h, inside.x), ditch = 0.5 * soft(0.0032, 0.0, abs(inside.x + 0.0026)) * soft(0.006, 0.002, wide) * (1.0 - road);
  c = mix(#5a6135 * (0.6 + 0.6 * fine), c, soft(0.0008 - h, (kind == 10 ? 0.008 : 0.003) + h, inside.y)) * cover;
  c = mix(mix(c, #998a70 * (0.80 + 0.40 * fine), road), #474a2c * (0.7 + 0.6 * fine), ditch);
  return vec4(c, mix(mix(cover, 1.0, road), 1.0, ditch));
}
// m: X and Z in the finished mountains, mead: how open the ground is kept. From afar one point holds several strips of land, one behind the other, so three places in it are asked.
vec4 farmed(vec2 m, vec2 mx, vec2 my, float fine, float broad, float mead) {
  vec4 all = vec4(mix(#535e31, #75704a, soft(0.36, 0.66, broad)) * (0.74 + 0.52 * fine), 1.0) * mead, sum = vec4(0.0);
  vec2 deep = dot(mx, mx) > dot(my, my) ? mx : my; float wide = length(deep), n = abs(m.x + 6.3) > 3.2 || abs(m.y - 1.64) > 3.34 ? 0.0 : wide > 0.0025 ? 3.0 : 1.0;      // (off the map: none)
  for (float i = 0.5; i < n; i++) sum += plot(m + deep * (i / n - 0.5), mx, my, wide / n, fine) * uRift.w / n;
  return sum + all * (1.0 - sum.a);
}
`;
// What lies under water: the water takes the light, red first, and scatters it, so that shadows go soft.
const WET = `
float softened(float lit, float w) { return mix(lit, 0.75, soft(0.0, 0.5, w)); }
vec3 drowned(vec3 c, float w, float sun, vec2 at) {
  w = max(w, 0.0);
  // sunlight drawn together into bright lines on the shallow bottom
  vec2 k = at * 2.7; float s = uCam.w * 0.018;
  float net = texture(uWave, k + vec2(s, s * 0.7)).b * texture(uWave, k * 1.31 - vec2(s * 0.8, -s)).b;
  c *= 1.0 + sun * 2.0 * (net * 4.0 - 1.0) * soft(0.0, 0.03, w) * exp(-w * 9.0) * soft(0.016, 0.004, fwidth(at.x) + fwidth(at.y));
  vec3 through = exp(-w * vec3(5.2, 1.75, 1.35) - vec3(0.22, 0.05, 0.04));
  vec3 deep = mix(#2f7f86, #0c2f44, soft(0.03, 0.95, w));
  return c * through + deep * (1.0 - through) * (uSkyA.rgb * 0.75 + uSunC.rgb * sun * 0.16);
}
`;

// Paint for the land, every pixel by itself. There are two of it, so that no pixel pays for what is not there yet or no more:
// late: 0 until the mountains begin to rise, with the young rift, 1 from then on, with the mountains, ice and farms
const F_LAND = (late) => HEAD + PLACE + LIGHT + BUILT + ROCK + WET + FARMS + `
const bool LATE = bool(${late});
// (centroid: taken inside the triangle also where that covers only a corner of the pixel. The pixel's middle may lie far off on the other side of a ridge)
uniform ivec4 uPart;         // right plate?
#define RIGHTHAND float(uPart.x)
centroid in vec3 vW; centroid in vec2 vT; centroid in vec4 vM, vF;
out vec4 o;
// A pattern belongs to the ground: every block of the rift has its own part of the old land's map, and sand lies over all of them.
float mark(float m) { return m + STRETCH * soft(0.0, 4.5, m); }
// sand, pool: 1 on the sand, on a lake of the rift
float most(vec4 v) { return max(max(v.x, v.y), max(v.z, v.w)); }
float drained = 0.0, rubble = 0.0, face = 1.0;          // 1: the old lakes have run out; at the foot of a fault; on its slope
float rooted(float side, out float sand, out float pool) {
  sand = pool = 0.0;
  if (vF.x > 3.2) return mark(vF.x - STRETCH);
  vec4 h = rowOf(side, 1, vT.y), c = rowOf(side, 0, vT.y);
  sand = soft(0.35, 0.60, vF.z + 0.5 * (texture(uNoise, vF.xy * vec2(1.1, 0.0) + vec2(0.0, vM.y * 1.1)).g - 0.5)) * soft(0.0, 0.1, vF.z);
  vec4 e = slips(side), foot = c - h - vF.x;
  if (!LATE) {
    pool = soft(0.84, 0.92, vF.z) * soft(0.25, 0.05, uAge.y);
    foot = clamp(1.0 - foot / 0.15, 0.0, 1.0) * step(-0.03, foot) * clamp(h * e * 6.0 - 0.5, 0.0, 1.0); rubble = most(foot) * soft(0.5, 0.0, uAge.y);
    foot = c - vF.x; face = max(most(clamp(min(foot, h - foot) / 0.08 + 1.5, 0.0, 1.0) * clamp(h * e * 12.0 - 0.3, 0.0, 1.0)), uAge.y);
  }
  drained = soft(0.02, 0.25, e.w) * soft(c.w + 0.1, c.w - 0.1, vF.x);
  if (sand > 0.5) return vF.x < c.w ? mark(c.w - STRETCH) * vF.x / c.w : mark(vF.x - STRETCH);
  return mark(vF.y - dot(h * slips(side), step(c - h, vec4(vF.x))));
}
vec3 upright(vec2 k) { k = clamp(k * 2.0 - 1.0, -0.985, 0.985); k /= 1.0 - abs(k); return normalize(vec3(-k.x, 1.0, -k.y)); }      // a slope back from 0..1, as the way the ground looks
float edge(float w, float n) { return soft(0.38, 0.62, w + (n - 0.5) * 0.55); }                // a border the grain of the ground decides
float share(float a, float b, vec4 x) { vec4 k = clamp((x - a) / (b - a), 0.0, 1.0); return dot(k * k * (3.0 - 2.0 * k), vec4(0.25)); }      // soft for each of four, and their mean
const vec2 SPOTS[4] = vec2[4](vec2(-0.125, -0.375), vec2(0.375, -0.125), vec2(0.125, 0.375), vec2(-0.375, 0.125));      // four places in a pixel, none under or beside another
void main() {
  vec3 p = vW, v = normalize(uCam.xyz - p);
  float X = vM.x, g = LATE ? vM.z : 0.0, side = RIGHTHAND * 2.0 - 1.0, wet = uSea.x - p.y;
  float sand, pool, own = side * rooted(side, sand, pool);
  vec2 q = vec2(own, vM.y), uv = (vT + vec2(RIGHTHAND + 0.5, 0.5)) / uSize.xy, uh = (vT * 0.5 + 0.5) / uSize.zw;     // q belongs to the rock and moves with it
  vec4 more = texture(uSpread, uh);                       // water runs, loose ground, open sky, old lakes
  vec4 ka = vec4(0.0), kb = ka;
  if (LATE) { ka = texture(uKindA, uh) * g; ka.r *= soft(0.6, 1.0, g); kb = texture(uKindB, uh) * g; }      // ice, sea floor, limestone, granite | meadow, moraine, old sheet, water
  // How the ground slopes. From afar one pixel holds several slopes, some with snow on them and some without. Asked at one place only it would answer now
  // the one, now the other while the model turns, and flicker. So four places in it are asked, and further down each of them decides for itself whether
  // it carries snow or shows its rock; the pixel gets the mean of the four. Close by, where they would all be the same, one is enough.
  vec2 gx = dFdx(uv), gy = dFdy(uv); float much = max(length(gx * uSize.xy), length(gy * uSize.xy)), crack = 0.0;
  vec3 n0 = vec3(0.0), form = n0; vec4 steeps = vec4(0.0);
  if (much > 0.5) for (int i = 0; i < 4; i++) {
    vec3 f = upright(textureLod(uSkin, uv + gx * SPOTS[i].x + gy * SPOTS[i].y, log2(max(much * 0.4, 1.0))).xy);
    n0 += f; steeps = vec4(steeps.yzw, 1.0 - f.y);
  } else { n0 = upright(textureLod(uSkin, uv, 0.0).xy); steeps = vec4(1.0 - n0.y); }
  n0 = normalize(n0);
  float steep = dot(steeps, vec4(0.25));

  // hollow or open? the land around, at three distances
  vec3 around = vec3(textureLod(uSkin, uv, 2.6).b, textureLod(uSkin, uv, 4.6).b, textureLod(uSkin, uv, 6.4).b) * SPAN + LOW - p.y;
  float hollow = clamp(dot(around, vec3(5.0, 2.2, 0.8)), -1.6, 1.6), open = 1.0 - 0.78 * max(hollow, 0.0) / (0.6 + max(hollow, 0.0));
  open = mix(mix(open, more.z * more.z, g * 0.85), 1.0, soft(0.0, 0.25, wet));

  vec4 wide = texture(uNoise, q * 0.055 + 0.13), a = texture(uNoise, q * 0.27), b = texture(uNoise, q * 1.3 + 0.37), e = texture(uNoise, q * 5.3 + 0.71);
  float mid = a.r * 0.5 + b.g * 0.5, fine = b.g * 0.55 + e.g * 0.45;

  // small forms that the height map cannot hold, seen from above and from the sides
  float yr = mix(p.y - vF.w * (1.0 - sand), (p.y - (1.0 - g) * 0.2) / max(g, 0.3), step(0.3, g));           // height that stays with the rock while it moves up or down
  vec3 r = vec3(q.x, yr, q.y), w = n0 * n0; w *= w; w /= w.x + w.y + w.z;
  vec3 rx = dFdx(r), ry = dFdy(r);
  // close by, where a step on the screen is this short, finer grain is needed
  vec2 qx = dFdx(q), qy = dFdy(q), mx = dFdx(vM.xy), my = dFdy(vM.xy); float near = soft(0.0026, 0.0009, sqrt(length(qx) * length(qy)));
  for (float k = 0.9, m = 1.0; k < 4.0; k *= 4.1, m *= 0.8) {
    vec4 u = texture(uBump, r.xz * k); form += vec3(u.x - 0.5, 0.0, u.y - 0.5) * w.y * m; crack += (u.b - 0.4) * w.y * m;
    if (w.x > 0.04) { u = textureGrad(uBump, r.zy * k, rx.zy * k, ry.zy * k); form += vec3(0.0, u.y - 0.5, u.x - 0.5) * w.x * m; crack += (u.b - 0.4) * w.x * m; }
    if (w.z > 0.04) { u = textureGrad(uBump, r.xy * k, rx.xy * k, ry.xy * k); form += vec3(u.x - 0.5, u.y - 0.5, 0.0) * w.z * m; crack += (u.b - 0.4) * w.z * m; }
  }

  if (near > 0.0) { vec4 u = textureGrad(uBump, q * 14.0, qx * 14.0, qy * 14.0); form += vec3(u.x - 0.5, 0.0, u.y - 0.5) * 0.8 * near; }

  // What grows here depends on how damp the ground is: wetter in hollows and along streams, drier on high, steep and windy ground.
  float damp = 0.50 + 0.70 * (wide.r - 0.5) + 0.48 * (a.r - 0.5) + 0.40 * (b.r - 0.5) + 0.34 * (fine - 0.5) + 0.20 * clamp(hollow, -1.0, 1.0) + (0.25 * more.x - 0.20 * soft(0.4, 1.2, p.y)) * g - 0.8 * steep;
  vec3 c = mix(uLandB.rgb, uLandA.rgb, soft(0.30, 0.70, damp));
  c = mix(c, uSand.rgb, soft(0.24, -0.24, damp - 0.20 - 0.50 * uSand.w) * (0.85 - 0.45 * g));
  c *= (0.80 + 0.40 * fine) * mix(vec3(1.09, 0.97, 0.86), vec3(0.92, 1.01, 1.06), soft(0.30, 0.70, a.r * 0.4 + wide.g * 0.6));      // warmer here, cooler there
  c *= mix(vec3(1.0), vec3(0.62, 0.68, 0.58), g * soft(0.08, 0.24, steep) * soft(1.0, 0.6, p.y + (b.r - 0.5) * 0.4));      // heather and low bushes on the valley sides
  // Trees, crown by crown: scattered where it is dry, closed forest where it is not. Each crown is a small dome,
  // light on the side of the sun, with a shadow on the ground behind it. The forest does not outlive the squeeze.
  float cover = soft(-0.32, 0.32, damp - 0.80 + 0.56 * uWood.w) * soft(uMore.y - 0.10, uMore.y - 0.45, p.y) * soft(0.30, 0.18, steep) * soft(0.0, 0.02, -wet) * soft(0.03, 0.25, abs(g - 0.5)), wood = 0.0;
  vec2 tree = (g > 0.5 ? vM.xy : q) * 1.3, tx = dFdx(tree), ty = dFdy(tree); float calm = 0.0;
  if (cover > 0.0) {
    float crown = textureGrad(uNoise, tree, tx, ty).a, next = textureGrad(uNoise, tree + uSun.xz * 0.010, tx, ty).a, reach = 0.92 * sqrt(cover) - 0.06;
    // from afar, where a crown is smaller than a pixel, only the share of ground they cover is left
    float size = 37.0 * max(length(tx), length(ty)), blur = soft(0.25, 0.9, size);
    // close by, real trees stand on a dark forest floor instead
    float close_ = soft(0.36, 0.17, 37.0 * sqrt(length(tx) * length(ty))) * g;
    if (close_ > 0.0) {
      // bushes and young trees, in small domes
      float bush = textureGrad(uNoise, tree * 2.6 + 0.31, tx * 2.6, ty * 2.6).a;
      calm = soft(0.05, 0.5, cover + (fine - 0.5) * 0.6) * close_;
      c = mix(c, uWood.rgb * (0.52 + 0.24 * soft(0.75, 0.05, bush)) * (0.80 + 0.35 * fine), calm * 0.95);
    }
    cover *= 1.0 - close_;
    wood = mix(soft(-0.10, 0.12, reach - crown), soft(0.06, 0.95, cover + (fine - 0.5) * 0.5), blur);
    c *= 1.0 - 0.55 * soft(-0.05, 0.15, reach - next) * uSun.w * (1.0 - blur);
    c = mix(c, uWood.rgb * mix((1.30 - 0.85 * crown) * (1.0 + 2.6 * clamp(next - crown, -0.25, 0.35) * uSun.w), 0.92, blur) * (0.75 + 0.5 * a.g), wood);
  }
  float rough = 0.10 + 0.25 * wood;

  // Rock where it is steep, darker in the cracks. In the mountains grass holds on to steep slopes low down, and gives up on the heights.
  float limit = mix(0.11, mix(0.30, 0.045, soft(0.45, 1.20, p.y + (a.r - 0.5) * 0.5)), g), bare = share(limit, limit + 0.13, steeps + (fine - 0.5) * 0.17 + 0.06 * (crack - 0.1) - 0.16 * (1.0 - face));
  vec3 stone = uStone.rgb * (0.70 + 0.6 * mid);
  // In the mountains the walls show the same rock as the cut: the beds of the old shelf, folded and carried up in slices, and banded gneiss.
  float x = X < 0.0 ? -away(-1.0, -X) : away(1.0, X), u = LEFT * uForm.x + x - wander(vM.y), up_ = -1.0, line_ = yr * 26.0 + a.r * 5.0; bool home = u < LEFT * uForm.x;
  if (LATE && g > 0.0 && bare > 0.0 && home) {
    Carried t = carried(vec2(u, p.y - lowered(u, x - uEdge.z)), vM.y);
    float foot = footing(t.from.x), k = (t.from.y - foot) / (shelf(t.from.x) - foot);
    if (t.slice < 4) up_ = k;
    line_ = mix(line_, (up_ > 0.0 ? k * 12.0 : t.from.y * 14.0) + 40.0 + (b.r - 0.5) * 1.5 + (e.r - 0.5) * 0.6, soft(0.3, 0.6, g));
  }
  vec2 bed = beds(line_);
  if (home || g < 0.5) {
    float k = 0.35 + (0.12 + 0.36 * b.b) * bed.x + 0.6 * (mid - 0.5);
    vec3 slate = mix(mix(#48433e, #827970, k), mix(#43464b, #888989, k), soft(0.20, 0.62, a.r)) * mix(0.74, 1.0, soft(0.35, 1.0, p.y + (b.r - 0.5) * 0.3));      // darker low down, with moss and lichen
    if (up_ > 0.0) { vec3 bright = strata(up_ + (b.r - 0.5) * 0.10); slate = mix(slate, mix(vec3(dot(bright, vec3(0.3, 0.5, 0.2))), bright, 0.65) * (0.55 + 0.6 * mid), 0.55 * soft(0.0, 0.05, up_)); }      // (weathered)
    float show = mix(1.0 - 0.75 * uAge.z * RIGHTHAND, 0.5, g);
    stone = mix(stone * (1.0 + 0.5 * (bed.x - 0.5) * show), slate, g) * (1.0 - 0.35 * show * bed.y);
    form.y += 0.33 * show * (bed.x - 0.5) * bare;
  } else stone = mix(#565350, #86817c, mid);
  // the young faults show the rock of the cut: beds of the old land, under them gneiss in bands
  float fresh = LATE || vF.x > 3.2 ? 0.0 : 1.0 - uAge.y;
  if (fresh > 0.0) {
    float x = (yr - 0.135) / 0.034 + (b.r - 0.5) * 0.7; vec2 k = beds(x + 21.0);
    float band = texture(uNoise, vec2(q.y * 0.045 + 0.2, (yr * 1.45 + (a.r - 0.5) * 0.28 + (b.r - 0.5) * 0.12) * 0.62)).g;
    vec3 old_ = mix(mix(#5d5244, #a48f70, soft(0.0, 0.6, k.x)), #cfc09c, soft(0.55, 1.0, k.x)) * (1.0 - 0.45 * k.y);
    stone = mix(stone, mix(mix(#5b5048, #a59686, soft(0.1, 0.9, band)), old_, soft(-0.5, 0.5, x / max(fwidth(x), 0.2))) * (0.78 + 0.44 * fine), fresh);
  }
  if (LATE) {
    stone = mix(stone, mix(#857872, #c0b0a6, fine), edge(ka.a, a.g));
    // old ocean floor: serpentine, grey-green, and brown as rust where it has weathered
    stone = mix(stone, mix(mix(#2c3230, #6a736c, fine), mix(#3f3730, #7d6c5e, fine), soft(0.46, 0.64, 0.6 * a.g + 0.4 * b.b)), edge(ka.g, b.g));
    stone = mix(stone, mix(#968f82, #cdc5b3, fine) * (0.80 + 0.40 * bed.x), edge(ka.b, b.g) * 0.92);
    stone = mix(stone, mix(#2b2826, #57504a, fine), edge(kb.b, b.g));
  }
  c = mix(c, stone * (0.74 + 1.05 * crack * (1.0 - 0.5 * fresh)), bare); rough = mix(rough, 1.0, bare);
  rubble *= soft(0.35, 0.75, rubble + 0.9 * (a.g - 0.5) + 0.7 * (fine - 0.5)) * (1.0 - pool); c = mix(c, mix(#75675a, #b3a28b, e.g), rubble * 0.6); rough = mix(rough, 0.6, rubble);          // loose stones
  // scree and gravel under the cliffs, the wall of stones along the ice, the meadow
  float loose = edge(more.y * 1.6, fine) * g * soft(0.36, 0.22, steep) * soft(0.30, 0.95, p.y + (a.r - 0.5) * 0.6 - 0.3 * (damp - 0.5)), wall = LATE ? edge(kb.g, fine) : 0.0;
  vec2 mild = LATE ? textureLod(uKindB, uh, 1.4).ra * g : vec2(0.0);           // the meadow and the water with softer borders
  float mead = !LATE ? 0.0 : uRift.w * soft(0.40, 0.60, mild.x + (b.r - 0.5) * 0.45 + (fine - 0.5) * 0.25);          // (forest, until people come and clear it)
  c = mix(c, mix(#5d5954, #8b857b, fine), loose * 0.8);
  c = mix(c, mix(#66635e, #8f8a82, fine), wall); rough = max(rough, 0.8 * wall);
  // gravel along the rivers
  float stream = mix(kb.a, mild.y, 0.45);
  c = mix(c, mix(#5f5c56, #9a958b, fine), soft(0.10, 0.40, stream + (fine - 0.5) * 0.16 + (a.b - 0.4) * 0.10) * (1.0 - mead * 0.4));
  if (LATE && uRift.w + mead > 0.0 && g > 0.0) {
    vec4 made = farmed(vM.xy, mx, my, fine, b.r, mead);
    c = c * (1.0 - made.a) + made.rgb; rough = mix(rough, 0.08, made.a); calm *= 1.0 - made.a;
  }

  // sand along the water, mud further down
  float shore = max(soft(uSea.x + 0.050, uSea.x + 0.018, p.y + (fine - 0.5) * 0.045) * uGndA.w, soft(0.0, 0.03, wet) * 0.8);
  c = mix(c, mix(#c9b48c, #5d6d66, soft(0.0, 0.42, wet)) * (0.86 + 0.28 * fine), shore);
  // what has just come up out of the sea is bare mud
  c = mix(c, mix(#5f5747, #85795f, fine), (RIGHTHAND > 0.5 ? uGrow.w * soft(1.35, 1.0, abs(X)) : soft(0.05, 0.4, uPlate.y) * soft(2.5, 2.1, uPlate.y - x)) * soft(0.75, 0.25, g) * 0.9);
  rough = mix(rough, 0.15, shore);


  // volcanoes: ash and lava, light from the crater
  float ash = 0.0, high = 0.0, tarn = 0.0, dry = 1.0; vec3 glow = vec3(0.0); vec4 stream_ = vec4(9.0, 1.0, 0.0, 0.0); float foot_ = 1.0, drowned_ = 0.0;
  vec2 wx = dFdx(p.xz), wy = dFdy(p.xz); float step_ = max(length(wx), length(wy)), grain = fine * 0.7 + crack * 0.5;
  // (those over the sinking plate come first in the list, and are only looked at while they are there; the same goes for those of the rift)
  int from_ = uCone[0].z > 0.0 ? 0 : OLDRIGHT, to_ = uFire.w + uCone[OLDRIGHT].z > 0.0 ? CONES : OLDRIGHT;
  for (int i = from_; i < to_; i++) {
    float k = length(p.xz - uCone[i].xy) / uCone[i].w;
    if (uCone[i].z <= 0.0 || k > 1.25) continue;
    float in_ = soft(1.12, 0.62, k + (fine - 0.5) * 0.5) * uTip[i].z; int old = OLDFIRE(i);
    if (!LATE && VALLEY(i)) {
      vec2 at = (p.xz - uCone[i].xy) / uCone[i].w; float s = sin(float(i) * 2.4), t = cos(float(i) * 2.4);
      vec4 f = heaped(vec2(at.x * t - at.y * s, at.x * s + at.y * t), i % 3);
      stream_ = vec4(f.b, f.a, at + float(i)); foot_ = uCone[i].w;
      in_ = soft(1.06, 0.70, k + 0.36 * (textureLod(uNoise, at * 0.8, log2(max(410.0 * step_ / foot_, 1.0))).g - 0.5)) * uTip[i].z * soft(0.10, 0.03, p.y - tall(uTip[i].xy) - uCone[i].z * (f.g - 0.82));          // (not up the wall of the valley beside it)
      drowned_ = max(drowned_, in_);
    }
    // a caldera: pale ash on its floor, later silt and grass, dark rock in the ring round it; and no lake of the plain climbs up its foot
    if (old >= 0) { in_ *= 1.0 - max(0.42 * soft(0.5, 1.0, pick(uOld, old)), uOld.z) * soft(0.50, 0.40, k); dry = 1.0 - soft(1.02, 0.94, k - 0.2 * float(old) + 0.10 * (fine - 0.5)) * min(3.0 * uTip[i].z, 1.0); }
    if (old == 0) tarn = uOld.w * soft(0.50, 0.46, k) * soft(0.0010, 0.0002, steep);        // the lake in a caldera: the only quite level ground there
    ash = max(ash, in_); high = max(high, (1.0 - k) * in_);
    glow += #ff5a1c * min(uTip[i].w, 1.0) * (exp(-k * k * 330.0) * (VALLEY(i) ? 6.0 : 9.0) * (0.8 + 0.35 * sin(uCam.w * 1.3 + float(i) * 2.0)) + 0.10 * exp(-k * k * 38.0));
  }
  glow *= soft(0.05, 0.0, wet);
  ash = max(ash * soft(0.05, 0.0, wet), mix(0.45, 0.85, soft(0.0, 0.4, uAge.w)) * drowned_);          // (those in the valley stay dark when the sea comes over them)
  if (drowned_ > 0.0) {          // (they have a grain of their own: the sand of the valley floor is drawn out)
    float s = 1.6 / foot_; vec4 u = textureGrad(uBump, stream_.zw * 1.6, wx * s, wy * s), k = textureGrad(uNoise, stream_.zw * 2.7, wx * s * 1.7, wy * s * 1.7);
    form = mix(form, vec3(u.x - 0.5, 0.0, u.y - 0.5) * 1.7, drowned_); crack = mix(crack, u.b - 0.4, drowned_); grain = mix(grain, 0.75 * k.g + 0.55 * crack, drowned_);
  }
  c = mix(c, mix(#2c2725, #5b4d45, grain), ash); rough = mix(rough, 0.8, ash);
  // Streams of lava on the volcanoes of the valley: they run out as the rift opens, bright at the crater and along their edges, where the crust is torn,
  // dark further down with glowing cracks, and go out when the sea comes
  if (!LATE && stream_.x < 0.15) {
    float s = 1.0 / foot_, px = 0.7 * s * step_, l = stream_.y, come = 1.15 * soft(0.5, 1.0, uFire.w), life = soft(0.5, 0.05, uAge.w) * soft(0.03, 0.0, wet);
    vec4 u = textureGrad(uNoise, stream_.zw * 0.55, wx * s * 0.55, wy * s * 0.55), k = textureGrad(uNoise, stream_.zw * 4.0, wx * s * 4.0, wy * s * 4.0);
    float d = stream_.x + 0.026 * (k.r - 0.5) + 0.25 * max(l - come + 0.10, 0.0), lava = soft(px + 0.002, -px - 0.002, d);
    lava *= 1.0 - 0.85 * soft(0.0, 0.025, wet);
    float hot = clamp(1.12 - 0.85 * l + 0.8 * (textureLod(uNoise, vec2(l * 0.35 - uCam.w * 0.00125, 0.37 * foot_), 3.0).r - 0.5), 0.0, 1.2);          // (hotter places drift down slowly)
    float crust = soft(0.12, 0.62, l + 0.9 * (u.g - 0.5) + 0.35 * (k.g - 0.5)), torn = max(0.75 * soft(0.42, 0.80, k.b), 0.85 * soft(-0.028, -0.006, d) * soft(0.42, 0.66, k.r));
    float heat = clamp(mix(0.80 + 0.7 * (k.g - 0.5), torn, crust) * hot, 0.0, 1.0) * life;
    c = mix(c, mix(#15110f, #453b36, fine), lava); rough = mix(rough, 1.0, lava);
    glow += uView.w * (lava * heat * (0.6 + 2.8 * heat) * mix(#a81804, #ff8430, heat) + c * #ff5a1c * 0.9 * life * hot * exp(-max(d, 0.0) * 22.0) * (1.0 - lava) * soft(come + 0.05, come - 0.1, l));
  }

  if (near > 0.0) { vec4 u = textureGrad(uNoise, q * 19.0 + 0.17, qx * 19.0, qy * 19.0); c *= 1.0 + near * (0.9 * (u.g - 0.5) + 0.5 * (u.b - 0.5)); }

  // snow: from a wavering line upwards, in hollows and on gentle ground, thin on ridges and steep faces towards the sun
  float line = uMore.y + (a.r - 0.5) * 0.6 + (b.r - 0.5) * 0.25 - 0.26 * hollow - 0.12 * ka.r, up = p.y - line;
  // on the highest faces it clings to every ledge and stands in flutes down the wall
  float flute = 0.38, alp = soft(0.4, 1.3, up); vec2 fk = vec2(1.5, 0.20);
  if (alp > 0.0) flute = mix(textureGrad(uNoise, r.zy * fk, rx.zy * fk, ry.zy * fk).b, textureGrad(uNoise, r.xy * fk + vec2(0.0, 0.3), rx.xy * fk, ry.xy * fk).b, w.z / (w.x + w.z + 0.001));
  float hold = mix(0.24, 0.60, soft(0.0, 1.0, up)) + 0.10 * hollow - 0.55 * (1.0 - alp) * soft(0.15, 0.80, -hollow) - 0.05 * n0.z - mix(0.12, 0.45, alp) * (crack - 0.05) + alp * (1.1 * (flute - 0.38));
  float snow = soft(-0.05, 0.12, up + (fine - 0.5) * 0.22) * share(hold + 0.05, hold - 0.05, steeps + (fine - 0.5) * 0.15);
  high *= max(soft(0.30, 1.0, uMore.z), soft(0.0, 0.05, uRift.z));          // (a volcano that is still growing is bare; then the snow comes down from its top)
  snow = max(snow, uAge.z * (1.0 - g) * soft(0.44, 0.60, high + (fine - 0.5) * 0.35 + 0.35 * hollow - crack * 0.25) * 0.92);
  snow *= (1.0 - mead) * (LATE ? 1.0 - 0.75 * edge(ka.g, b.g) * soft(1.0, 0.5, up) : 1.0) * soft(0.0, 0.03, -wet);

  // ice: blue in the cracks that open across the flow
  float ice = LATE ? edge(ka.r, fine) : 0.0;
  if (ice > 0.0) {
    float y = textureLod(uSkin, uv, 3.0).b * SPAN * 34.0 + 1.6 * b.r + 0.9 * e.r;
    float split = soft(0.62, 0.95, abs(fract(y) - 0.5) * 2.0) * soft(0.9, 0.3, fwidth(y)) * soft(0.35, 0.6, b.g);
    c = mix(mix(c, mix(#a9c3cf, #dfe9ee, fine), ice), #3f7d99, ice * split * 0.8);
    snow = mix(snow, snow * (1.0 - split) * 0.7, ice); rough = mix(rough, 0.35, ice);
  }
  c = mix(c, #e6ecf3, snow); rough = mix(rough, 0.10 + 0.25 * soft(0.2, 0.45, steep), snow);

  // light
  if (calm > 0.0) n0 = normalize(mix(n0, upright(textureLod(uSkin, uv, 3.0).xy), 0.8 * calm));
  vec3 n = normalize(n0 + (form - n0 * dot(form, n0)) * rough * 1.7);
  float lit = 0.0, high_ = max(uSun.y, 0.0);
  if (dot(n0, uSun.xyz) > -0.05 || wet > 0.0) lit = softened(sunlit(p, n0), wet) * clouds(p);        // (dry ground that looks away from the sun gets none)
  lit *= 1.0 - 0.72 * calm;          // little sun gets down between the trees
  vec3 sun = uSunC.rgb * lit, sky = open * (dome(n) + uDusk.rgb * max(0.35 + 0.65 * dot(n.xz, uTexel.zw), 0.0) + uSkyA.rgb * 0.22 * max(dot(n, v), 0.0));
  if (!LATE && vF.x < 3.2) sky += uSunC.rgb * #c8a584 * 0.36 * (1.0 - uAge.y) * (max(-side * n.x, 0.0) * soft(0.0, 0.3, side * uSun.x) + 0.35 * (1.0 - lit) * soft(0.05, 0.3, steep));        // the sunny side of the rift lights up the one in shade
  vec3 seen = c * (sun * mix(max(dot(n, uSun.xyz), 0.0) * soft(-0.05, 0.12, dot(n0, uSun.xyz)), high_, soft(0.0, 0.15, wet)) + sky);

  // lakes and rivers hold the light of the air above them, young lakes and those below ice are milky with mud
  float still = max(soft(0.45, 0.60, more.w * uStone.w * (1.0 - max(sand, drained)) + (fine - 0.5) * 0.10), pool) * (1.0 - g) * soft(0.10, 0.03, steep) * step(wet, 0.0) * (1.0 - ash) * dry;
  float lake = max(max(tarn, still), soft(0.50, 0.62, stream + (b.g - 0.5) * 0.16 * soft(0.95, 0.5, stream)));
  if (lake > 0.0) {
    vec2 k = (texture(uWave, p.xz * 4.1 + uCam.w * 0.010).xy + texture(uWave, p.zx * 7.3 - uCam.w * 0.013).xy - 1.0) * 0.035;
    vec3 m = normalize(vec3(-k.x, 1.0, -k.y)), d = reflect(-v, m); d.y = abs(d.y);
    vec3 under = mix(#17333a, #6f8f8d, max(g * 0.8, pool * 0.7)) * (uSkyA.rgb * 0.7 + sun * 0.17);
    seen = mix(seen, mix(under, heaven(d) * 1.2, 0.07 + 0.93 * pow(1.0 - clamp(dot(m, v), 0.0, 1.0), 4.5)) + sun * 0.6 * pow(max(dot(d, uSun.xyz), 0.0), 420.0), lake);
  }

  if (wet > 0.0) seen = drowned(seen, wet, lit * high_, p.xz);
  else if (uGndA.w > 0.0) {
    // waves break in thin lines and run up the sand
    float reach = -wet + (b.g - 0.5) * 0.010, beat = fract(uCam.w * 0.10 + a.r * 3.0);
    float px = 1.2 * length(vec2(rx.y, ry.y)), foam = (soft(0.0035 + px, 0.0, abs(reach - 0.006 * beat)) * (1.0 - beat * 0.6) + soft(0.004 + px, 0.0, reach)) * 0.0035 / (0.0035 + px);
    seen = mix(seen, #e8efee * (sky + sun * high_), clamp(foam, 0.0, 1.0) * 0.8 * uGndA.w * (1.0 - g));
  }
  o = give(seen + glow, p);
}`;

/* ── The sea floor ── */
const V_SEABED = HEAD + PLACE + CAST + `
uniform ivec4 uPart;         // right half?, columns
out vec3 vW; out vec3 vN; out vec2 vD; out vec4 vM;       // then: distance from the coast it was born at and from the ridge, Z, past the trench
Sea one;
// the floor with its long hills, side by side with the ridge
vec3 floorAt(float f, float right, float z, float row) {
  one = sea(f, right, z, row);
  float n = textureLod(uNoise, vec2(one.m * 0.31 + right * 0.4, z * 0.05), 0.0).b * 0.6 + textureLod(uNoise, vec2(one.m * 0.90, z * 0.17 + right * 0.3), 0.0).b * 0.4;
  // (at first it is rough right up to the land)
  float raw = RAW * soft(0.95, 1.25, one.m); one.at.y += ((n - 0.5) * 0.05 * (1.0 + 1.6 * exp(-one.q * 1.4)) * soft(0.0, 0.2, one.q) + raw * 0.03) * soft(0.0, 1.8 - 1.7 * raw, one.m) * uAge.w * soft(0.02, 0.4, min(FRONT - z, z - BACK));
  return one.at;
}
void main() {
  int i = gl_VertexID % uPart.y;
  vec2 r = texelFetch(uGrid, ivec2(gl_VertexID / uPart.y, 2), 0).xy; float z = r.x, right = float(uPart.x), f = max(float(i - 1), 0.0) / float(uPart.y - 2);
  // the slope, from four points around it, and last the point itself (in a loop: written out five times it takes Windows a second longer to get ready)
  vec3 a = vec3(0.0), b = a;
  for (int k = 0; k < 5; k++) {
    vec2 d = vec2(k == 0 ? 1.0 : k == 1 ? -1.0 : 0.0, k == 2 ? 1.0 : k == 3 ? -1.0 : 0.0);
    vW = floorAt(clamp(f + 0.006 * d.x, 0.0, 1.0), right, z - 0.03 * d.y, r.y); a += vW * d.x; b += vW * d.y;
  }
  vN = cross(a, b); vN *= vN.y < 0.0 ? -1.0 : 1.0;
  vN = length(vN) < 1e-7 ? vec3(0.0, 1.0, 0.0) : normalize(vN);
  vN = normalize(mix(vec3(0.0, 1.0, 0.0), vN, soft(0.0, 0.03, one.q)));          // (on the ridge itself the points on one side are missing)
  vM = vec4(one.m, one.q, z, one.s);
  // near the land it is something else (see 11): 1 where there is lava, 1 where the bare mantle lies on the bottom
  float side = right * 2.0 - 1.0, u = one.m + stray(side, one.m, z), last = ending(side), bare = detach(side, u);
  vD = vec2(soft(${(LAVA[0] - 0.05).toFixed(3)}, ${(LAVA[0] + 0.55).toFixed(3)}, u), soft(last - 0.02, last + 0.03, u) * soft(0.05, 0.02, abs(one.edge.base - bare)) * soft(0.08, 0.0, one.edge.mud));
  if (i == 0 && !(right > 0.5 && uSea.z > 0.0)) { vW.x += right > 0.5 ? 0.12 : -0.12; vW.y -= 0.10; }     // tucked in under the coast
  gl_Position = toView(vW);
}`;
const F_SEABED = HEAD + LIGHT + WET + `
in vec3 vW; in vec3 vN; in vec2 vD; in vec4 vM;
out vec4 o;
void main() {
  if (vM.w > 0.6) discard;                                    // under the land
  vec2 q = vM.xz; float m = vM.x, r = vM.y;
  vec4 a = texture(uNoise, q * vec2(1.7, 0.30)), b = texture(uNoise, q * vec2(3.1, 0.9) + 0.4);
  vec2 k = texture(uBump, q * vec2(3.3, 0.7)).xy - 0.5;
  vec3 n = normalize(normalize(vN) + vec3(k.x * 0.8, 0.0, k.y * 0.4)), c = mix(#4b575c, #75838a, a.b * 0.4 + b.g * 0.6);
  float lump = texture(uBump, q * vec2(2.1, 1.7)).b, lava = soft(0.25, 0.60, vD.x * 1.3 + 0.8 * (b.g - 0.5) * soft(1.0, 0.6, vD.x)), raw = RAW * lava; c =          // (lava in patches first)
    mix(c, mix(#1f2325, #5a5f5f, 0.5 * b.g + 0.7 * lump), raw);
  float bare = vD.y * (1.0 - lava) * soft(0.25, 0.45, b.g + 0.5 * lump); c = mix(c, mix(#4b4c44, #7f8073, 0.4 * b.g + 0.6 * lump) * 0.85, 1.0 - lava);          // (olive-green mantle, or old rock)
  float stripe = sin(m * 6.0 + 1.6 * sin(m * 2.7 + 0.8));
  c *= 1.0 + 0.24 * soft(-0.25, 0.25, stripe) * uGrow.z;                                        // magnetic stripes, the same on both sides
  c = mix(c, #5d6d66 * (0.86 + 0.28 * b.g), max((1.0 - bare) * max(soft(2.2, 0.0, m + (a.r - 0.5)) * mix(1.0, soft(0.25, 1.1, r + 0.5 * (b.r - 0.5)), raw), 0.3 * soft(0.5, 5.0, r)), uSea.y * soft(-0.9, 0.0, vM.w)));     // sand and mud from the land and in the trench, and what sinks down with time
  float wet = uSea.x - vW.y; c = mix(#c9b48c * (0.86 + 0.28 * b.g), c, max(soft(0.15, 0.75, wet), raw));       // (the last of it lies as shallow as the beaches beside it)
  float lit = softened(sunlit(vW, normalize(vN)), wet) * clouds(vW), high = max(uSun.y, 0.0);
  c *= uSunC.rgb * lit * mix(max(dot(n, uSun.xyz), 0.0), high, 0.5) + dome(n);
  c = drowned(c, wet, lit * high, vW.xz);
  c += #ff6a2c * uGrow.z * mix(1.0, 1.7 * soft(0.50, 0.68, texture(uNoise, vec2(0.3, vM.z * 0.21)).r + 0.25 * (b.r - 0.5)), raw) * (exp(-r * r * 420.0) * 0.20 * (0.25 + soft(0.35, 0.75, b.r)) + exp(-r * r * 40.0) * 0.020);
  o = give(c, vW);
}`;

// The layers under the mountain belt (t 5.2 to 7). The layers before that are in 32.
const LAYERBELT = BUILT + `
// The left plate, also where it goes in under the right one. seam: how high its upper side lies here, bent: how far the old land has come down,
// at: which place on the plate this is (u), pile: how deep the scraped-off pile reaches over the seam
struct Under { float seam, bent, at, pile; };
// how far past the trench, along the plate, lies what is at x from the trench
float pastAt(float x) {
  if (x < -BEND) return x;
  for (int i = 0; i < POINTS - 1; i++) if (uSlab[i + 1].x > x) return (float(i) + ramp(uSlab[i].x, uSlab[i + 1].x, x)) * STEP - BEND;
  return 99.0;
}
// Where the old land's own edge has got to under the right plate, from the trench, and how far it has moved the sea floor that went down before it and hangs on to it
vec4 tip() {
  float s = uPlate.y - uEdge.z; vec2 now = vec2(mix(s, along(s), uSea.w), shelf(LEFT) + lowered(LEFT, s));
  return vec4(now, now - vec2(along(s), slab(s).y + floorY(uEdge.w, s)));
}
// How thick the stiff mantle is under the old land: thickest at its edge, where it is as cold as that under the sea floor. The sinking plate has pulled it thin there when it is gone.
float keel(float u) {
  float edge = 0.03 + 0.62 * sqrt(uEdge.w + uGrow.y);
  return (crustFoot(u) - mix(crustFoot(LEFT) - edge, -3.35, soft(0.0, 4.5, LEFT - u))) * (1.0 - 0.3 * soft(0.0, 0.5, uMore.w) * soft(0.6, 3.2, u));
}
`;
/* ── The cut faces ── */
// The layers under the land, from the surface down to the dark.
const LAYERS = LAYERBELT + `
uniform usampler2D uHigh;
// final and old height at a column and row of the file
vec2 both(vec2 t) {
  ivec2 i = min(ivec2(t), textureSize(uHigh, 0) - 2); vec2 f = t - vec2(i);
#define AT(x, y) vec2(texelFetch(uHigh, i + ivec2(x, y), 0).rg)
  return mix(mix(AT(0, 0), AT(1, 0), f.x), mix(AT(0, 1), AT(1, 1), f.x), f.y) / 65535.0 * vec2(4.0, 1.0);
}
// Cold sea floor is thick. (Before the ridge is there, the mantle that comes up between the continents is stiff and cold too. And where the ridge was it soon gets
// as thick as beside it when the ridge is dead: no notch is left there.)
float stiff(float q) {
  q = max(q, 0.0); return 0.03 + 0.62 * sqrt(q + uGrow.y * (1.0 + 0.5 * exp(-2.0 * q / max(uGrow.y, 1e-3)))) + 0.30 * (1.0 - uGrow.z) * uAge.w * soft(1.6, 1.2, uEdge.w) * exp(-3.0 * q);
}

// upper side of the plate that has gone down under the right-hand land, x from the trench
float slabTop(float x, float z) {
  float s = pastAt(x);
  float m = max(2.0 * uEdge.w - uEdge.z - s, 0.0), mud = uSea.y < 1.0 ? mudTo(m, clockOf(uEdge.w - uForm.w * offs(z))) * risen(m) * level(s) : 0.0;          // (until all is level at the trench)
  return s > 90.0 ? -9.0 : mud + floorY(abs(min(uEdge.z + s - uPlate.y - uForm.w * offs(z), 2.0 * uEdge.w - 2.0 * uForm.w * offs(z)) - uEdge.w), s) + slab(s).y - 9.0 * soft(-0.05, 0.3, s - uSea.z);
}

float behind;                // how high the hot mantle reaches behind the other layers: a little further than the end of the sinking plate
float even, thick;           // the old crust with the steps between its blocks smoothed out: its surface, its thickness
float since, laid;           // how far the quiet coast has sunk since the rift was done; how thick the beds are that a shallow sea has left on the old land
Under under = Under(-9.0, 0.0, 99.0, 0.0);
// The beds of the quiet coast, counted from below: each lies on the one before and gets thicker towards the sea. y: height before the coast sank
float later(float d, float y) {
  float end = mix(mix(-1.04, -0.30, soft(0.05, 1.05, d)), -0.045, soft(0.7, 2.0, d)) + 0.17 * soft(0.0, 0.9, d) * soft(4.4, 2.0, d) + 0.40 * soft(3.8, 0.0, d);
  return 7.0 * (y - even - 0.05) / max(end - even - 0.05, 0.35);
}
// which place on its plate lies at the distance d now: the rock under the land stays stiff while the land itself is squeezed
float placeOn(float side, float d) { return d + (side < 0.0 ? LEFT : RIGHT) * (1.0 - uForm.x); }
// X, z: as in the finished mountains, hb: final and old height
void layers(float side, float x, float d, float X, float z, vec2 hb, float top, float g, Rift k, out float y[6]) {
  float b = hb.y, e = edgeY(side, z), w = placeOn(side, d), n = nowAt(k, w);
  float deep = e - 0.33 - dent(side > 0.0 ? 0.0 : -uEdge.z), foot = deep - stiff(edgeQ(side, z));
  // What is pulled out gets thinner by as much as it gets longer, so there is as much crust as before: the deep crust and the stiff mantle
  // are drawn out smoothly, most in the middle, under the blocks. Their lower sides rise and hot mantle fills the room.
  float all = k.now.w - k.was.w, t = tanh(n / k.broad), left = 1.0 - all / k.broad * (1.0 - t * t);
  even = HILL + smoothed(k, w, n); since = settled(w, e);
  laid = side < 0.0 ? uPlate.x * (0.25 - footing(LEFT - w)) * soft(1.5, 3.5, w) : 0.0;
  float sed = b + ground(k, w) - 0.03 - 0.55 * b - since - laid, moho = mohoOf(k, n, e), base = moho - 1.35 * left;
  thick = max(even - since - moho, 0.1);
  // a quiet coast: the sea floor joins the thin end of the crust, and as it cools the stiff mantle gets thick again
  float brim = soft(0.8, 0.0, d) * soft(0.0, 0.1, uEdge.z);
  base = mix(mix(base, foot, brim), mix(deep - stiff(edgeQ(side, z) + 0.8 * d), -3.35, soft(0.0, 4.5, d)), uAge.w);
  if (side > 0.0) {
    // (the pile that is scraped off the sinking plate leans on the slope of the old land)
    sed = mix(sed, mix(min(e, top) - 0.10, top - 0.10, soft(0.35 - 0.25 * uGrow.w, 0.95 + 0.95 * uGrow.w, d)), uAge.z);
    moho = mix(moho, mix(e - 0.33, -2.1, soft(0.0, 1.7, d)), uAge.z);
    // a corner of hot mantle reaches in between this plate and the sinking one
    // (as evenly as the time runs, or the stiff mantle would be gone all at once)
    base = mix(base, mix(mix(foot, -3.35, soft(0.0, 3.0, d)), -2.32, soft(0.8, 1.8, d) * soft(6.4, 4.0, d)), 0.5 - sin(asin(1.0 - 2.0 * uAge.z) / 3.0));
  }
  // From the collision on: the left plate is one piece, from the old land over its thin edge to the sea floor that went down before it (see V_SEACUT). The right
  // one lies on it and is cut off by it from below; where the old land has come in under it, its columns go on down to the foot of that crust.
  float from = x - uEdge.y - wave(z), at = LEFT * uForm.x + uEdge.z, cut = 0.0;
  if (side < 0.0) {
    float s = -uEdge.z - d, u = at + s, now = soft(0.0, 0.1, uPlate.y);
    under = Under(shelf(u) + lowered(u, s) + foothill(foothill(-1.0, z), max(LEFT - u, 0.0), s) + 3.0 * d, lowered(u, s), u, top - 1.6);
    moho = mix(moho, crustFoot(u) + under.bent, now); base = mix(base, moho - keel(u) - dent(s) * uSea.w * soft(1.2, LEFT, u), now);
  } else if (uSea.z > 0.0) {
    float s = mix(from, pastAt(from), uSea.w); vec4 end = tip(); at += s;
    moho = mix(moho, mix(-2.83, -2.1, soft(3.2, 7.0, X)), g); base = mix(base, -3.35 - 1.05 * soft(7.4, 1.6, X), g);
    if (at <= LEFT) { under = Under(shelf(at) + lowered(at, s), lowered(at, s), at, sed); moho = base = crustFoot(at) + under.bent; }
    else {
      // (the corner of hot mantle between the plates begins where the old land's edge has got to)
      float slab_ = slabTop(from - end.z, z) + end.w;
      cut = 1.0 - soft(0.0, 0.2, uMore.w); under = Under(slab_, 0.0, at, sed);
      base = mix(base, moho, (1.0 - ramp(0.0, 1.7, at - LEFT)) * (1.0 - cut));          // (it lies on that of the left one, along a slope)
      float tip_ = 2.0 * uEdge.w - uEdge.z - 0.14 + TAIL * soft(0.0, 0.6, uSea.y); cut *= soft(tip_, tip_ - 0.4, from);          // (the plate does not cut into this one all at once, but as far as its end has come)
      sed = mix(sed, max(sed, slab_), cut); moho = mix(moho, max(moho, slab_), cut);
      base = mix(base, slab_ + (max(base, slab_) - slab_) * soft(end.x, end.x + 0.9, from), cut);
    }
  }
  y[0] = top;
  y[1] = min(sed, top - 0.004);
  y[3] = min(moho, y[1] - 0.004);
  y[2] = mix(y[1], y[3], 0.47);
  y[4] = min(base, y[3] - 0.004);
  behind = cut > 0.0 ? mix(y[4], max(y[4], slabTop(from - 0.35 * soft(0.0, 0.8, from), z) - 0.05), cut) : y[4];
  y[5] = uRift.y - 0.02;
}
`;
// Six corners a quad, counted by the vertex number alone.
const QUADS = `
uniform ivec4 uPart;
void corner(out int i, out int row, out float v) {
  int q = gl_VertexID / 6, k = gl_VertexID % 6;
  i = q % uPart.z + (k == 1 || k == 2 || k == 4 ? 1 : 0); row = q / uPart.z; v = k == 2 || k == 4 || k == 5 ? 1.0 : 0.0;
}
`;

/* The corners of the cut faces. They are worked out only when the time has moved, and kept in a table: every program that paints on the cut looks them up there (see V_FACE),
   so the long sums stand in two programs only. A corner takes six places of four numbers, one above the other: where it is and which layer | way down through
   the layer times its thickness, the thickness, surface, ground without volcanoes (on the sea floor: see there) | X in the finished mountains, distance from the edge (below 0; on the sea floor 1 + past the
   trench), along the old land, how finished | the old crust's surface without its steps, its thickness, how far under 0 its edge lay before the coast sank | for the rift, see CUTRIFT | for the left plate under the right one, see CUTBELT.
   Each of the five layers has a line of corners along its upper side and one along its lower side; then come six places with the numbers of the rift at this face, see CUTRIFT. */
const LINES = 66;
const CORNERS = `
out uvec4 o;
int i, band, place_; float v;            // which corner along the face, which layer, which of the six places, 0 upper side, 1 lower side
bool faults;                             // the numbers of the rift are asked for
void corner(int from) {
  int line = int(gl_FragCoord.y) - from; i = int(gl_FragCoord.x);
  faults = line > 59; place_ = line % 6; band = faults ? 0 : line / 12; v = !faults && line % 12 > 5 ? 1.0 : 0.0;
}
void keep(vec4 a, vec4 b, vec4 c, vec4 d, vec4 e, vec4 f) { o = floatBitsToUint(place_ == 0 ? a : place_ == 1 ? b : place_ == 2 ? c : place_ == 3 ? d : place_ == 4 ? e : f); }
void keep(Rift r) { keep(r.now, r.was, r.sunk, vec4(r.lean.xyz, r.low), r.e, vec4(r.mid, r.broad, 0.0, 0.0)); }
`;
const F_CORNERS = HEAD + PLACE + RIFT + LAYERS + CORNERS + `
uniform ivec4 uPart;         // 0 front, 1 back, 2 outer end | right plate? | its first line in the table | last column (of an end) or last row (of the back)
void main() {
  corner(uPart.z);
  vec4 c = texelFetch(uGrid, ivec2(uPart.x == 2 ? uPart.w : i, uPart.y), 0), r = texelFetch(uGrid, ivec2(uPart.x == 2 ? i : uPart.x * uPart.w, 2), 0);
  float side = uPart.y == 1 ? 1.0 : -1.0, X = c.x, z = r.x, d = away(side, abs(X)), g = grown(abs(X)), y[6];
  Rift k = rift(side, r.y);
  if (faults) { keep(k); return; }
  vec3 at = vec3(acrossX(side, nowAt(k, d), z), tall(vec2(c.y + float(uPart.y), r.y)), z);
  float hill = cones(at.xz), ground = at.y - hill;
  vec2 hb = both(vec2(c.y, r.y));
  layers(side, at.x, d, X, z, hb, ground, g, k, y);
  y[0] = at.y;
  float into = 0.0, above = y[band], below = y[band + 1], here = mix(above, below, v);
  if (band == 4) { at.y = mix(behind + min(0.3, 0.5 * (y[0] - behind)) * mix(1.0, soft(0.0, 0.6, d), side > 0.0 ? uAge.z : 0.0), y[5], v); into = 0.18; }     // hot mantle, a little behind the rest
  else {
    // the left plate leans on its way down; from the collision on its crust, where every pixel asks which rock it is, stands upright
    float deep = y[0] - here, a = side < 0.0 ? lean(-uEdge.z - d, (deep - y[0] + y[3]) / (y[3] - y[4])) * uSea.w : 0.0, crust = min(deep, y[0] - y[3]) * soft(0.0, 0.1, uPlate.y);
    at.x -= sin(a) * (deep - crust); at.y += 0.002 - crust - cos(a) * (deep - crust);          // a hair over the edge of the land, so that no light comes through
  }
  if (uPart.x == 2) at.x -= side * into; else at.z += uPart.x == 0 ? -into : into;
  // (a bed laid on the old land has pressed the crust under it together, less and less down to the Moho)
  // (and the coast over the sinking plate has risen with all its old blocks and beds since)
  float w = placeOn(side, d), quiet = mix(mix(mix(edgeY(side, z), -0.30, soft(0.05, 1.05, d)), -0.045, soft(0.7, 2.0, d)), hb.y * mix(0.45, 1.0, soft(2.4, 4.4, d)), soft(1.85, 2.7, d)) + foothill(foothill(side, z), d, 0.0);
  float flat_ = here + since + laid * ramp(y[3], y[0] - laid, here) - (side > 0.0 ? uAge.z * (ground - quiet) * ramp(y[3], ground, here) : 0.0), bed = later(w, flat_), deep_ = max(above - below, 1e-4);
  if (side < 0.0) bed = mix(bed * 6.0 / 7.0, 6.0 * (flat_ - hb.y) / max(y[0] + since + laid - hb.y, 0.05), soft(2.2, 3.4, w));
  bed = mix(bedOn(w, flat_ + 0.64), bed, soft(0.6, 1.2, w));          // at the foot of the slope they are those of the sea floor
  keep(vec4(at, band), vec4(v * deep_, deep_, y[0], ground), vec4(X, -d, uPart.x == 2 ? z : side * (w - STRETCH * soft(0.0, 4.0, w)), g), vec4(even, thick, -max(edgeY(side, z), -0.64), 0.0),
    vec4(nowAt(k, w), flat_, hb.y, bed), vec4(under.seam, under.bent, under.at, under.pile));
}`;

const F_SEACORNERS = HEAD + PLACE + RIFT + LAYERS + CORNERS + `
uniform ivec4 uPart;         // 0 front, 1 back | right half? | its first line in the table | how many columns lie before the sea floor begins
uniform int uAcross;         // all of them
// The block whose rock lies under the flat fault at the torn edge: how far it has moved out, and down there (the same sums as rooted(), see 33b)
vec2 lowest(Rift r) {
  int j = 0;
  for (int i = 0; i < 4; i++) {
    float u = pick(r.now, i), low = pick(r.sunk, i), deep = max(HILL + 0.90 + low, 0.2);
    if (-0.80 < HILL + low - deep * (1.0 - exp(-2.0 * u / deep)) + (i < 3 ? pick(r.lean, i) * u : 0.0)) j = i;
  }
  return vec2(pick(r.now, j) - pick(r.was, j), pick(r.sunk, j) + (j < 3 ? pick(r.lean, j) * pick(r.now, j) : 0.0));
}
void main() {
  corner(uPart.z);
  float right = float(uPart.y), z = uPart.x == 0 ? FRONT : BACK, into = 0.008, n = float(uAcross), row = uPart.x == 0 ? uSize.y - 1.0 : 0.0;
  Rift r = rift(right * 2.0 - 1.0, row);
  if (faults) { keep(r); return; }
  vec2 under = lowest(r);
  if (band > 1) band++;                                          // no lower crust under the sea
  // Before the sea floor begins (m < 0) there are some columns more. Left: the old land's edge, which comes after the sea floor and goes down with it.
  // Right: the pointed end of the stiff mantle, along the slope where the plates came apart. (Where they meet the sea floor there are two corners, one for each side.)
  bool old = i <= uPart.w, home = old && right < 0.5; if (!old) i--;
  float more = right > 0.5 ? (uSea.z > 0.0 ? TAIL : 0.0) : uPlate.y, first = float(uPart.w), m = more * (min(float(i) / max(first, 1.0), 1.0) - 1.0);
  Sea p = sea(max(float(i) - first, 0.0) / (n - first), right, z, row);
  float s = p.s + uPlate.y + (right > 0.5 ? -m : m), u = LEFT + m; vec3 plate = slab(s);
  float steep = plate.z, on = s < -BEND ? s : plate.x, y1 = p.edge.mud;
  // c, k: how thick the crust and the stiff mantle are
  float now = soft(0.0, 0.1, uPlate.y), up_ = p.edge.base + p.edge.mud, c = max(up_ - p.edge.foot, y1 + 0.001) * mix(1.0, 1.0 / cos(steep), now * soft(0.0, 0.8, p.m)), k = max(stiff(p.q) + ${CRUSTED.toFixed(3)} + p.edge.foot - p.edge.sag, 0.0), top = shelf(u) + (home ? foothill(foothill(-1.0, z), -m, s) : 0.0), sag = lowered(u, s);
  vec4 end = tip();
  vec3 at = vec3(uEdge.y + wave(z) + on + end.z, floorY(p.q, s) + up_ - p.edge.sag + plate.y + end.w, z);
  if (home) { at.xy = vec2(uEdge.y + wave(z) + mix(s, on, uSea.w), top + sag); c = mix(c, top - crustFoot(u), now); k = mix(k, keel(u), now); steep *= uSea.w; y1 = 0.0; }
  else if (right > 0.5 && uSea.z > 0.0) { k += c + (old ? stiff(p.q - 0.8 * m) - stiff(p.q) : 0.0); c *= mix(1.0, soft(0.0, 0.35, p.m), soft(0.0, 0.4, 2.0 * uEdge.w - uEdge.z)) * (old ? 0.0 : 1.0); float long_ = mix(1.3, TAIL, soft(0.0, 0.7, uSea.y)), end_ = 1.0 - clamp((m + p.m + long_) / (long_ - 0.3), 0.0, 1.0); k = max(mix(max(k + min(plate.y, 0.0), 0.0), k * (1.0 - end_ * end_ * (0.4 + 0.6 * end_)), soft(0.0, 0.2, uSea.y)) - c, 0.0); y1 = min(y1, c); }          // (at first a wedge over the slope, then a tongue that comes out from under the land longer and longer)
  // mud lies between it and the bottom of the sea
  float up = 0.0;
  if (s < 0.3) { float bottom = right > 0.5 ? p.at.y : seaAt(s + uEdge.z, 0.0, z, row).at.y, open_ = ramp(0.3, 0.0, s); at.y -= max(at.y - bottom, 0.0) * open_; up = max(bottom - at.y, 0.0) * open_; }
  // where it tears off later, the sinking plate gets thin first
  float torn = m + p.m - 0.55, thin_ = 1.0 - (right > 0.5 ? 0.0 : soft(0.0, 0.22, uMore.w) * exp(-torn * torn * (torn < 0.0 ? 9.0 : 0.15)));
  float from = band == 0 ? -up : band == 1 ? y1 : c, to = band == 0 ? y1 : band == 1 ? c : c + k, deep = mix(0.2 * (c + k), mix(from, to, v), thin_);
  if (home && band < 3 && s > 0.3 && m < -0.4) deep = c;            // (this far in the cut of the other continent hides it: nothing to paint)
  if (band == 4) {
    k += c; at.y += min(0.3, 0.5 * k) - k + (k - 0.35) * soft(-1.4, -0.2, s);         // up behind the plate that starts to sink, to fill the wedge at its end
    if (s > 0.0) { vec3 edge = slab(0.0); at.xy = vec2(uEdge.y + edge.x + wave(z), floorY(p.q, 0.0) + up_ - p.edge.sag + edge.y - 0.30); }   // no own mantle past the trench: close up against the right-hand land's
    at.y = mix(at.y, uRift.y - 0.02, v); into = 0.18;
  } else {
    // (the pointed end stands upright at first, and leans over as the plate bends)
    float a = lean(s, (deep - c) / max(k, 0.01)) * (home ? uSea.w : right > 0.5 ? mix(uSea.y, 1.0, soft(c, 0.0, deep)) : mix(uSea.w, 1.0, soft(0.0, 0.7, p.m))), crust = min(deep, c) * now;
    float down = clamp((deep - c) / max(k, 0.01), 0.0, 1.0), thick_ = deep - crust + dent(s) * (home ? uSea.w * soft(1.2, LEFT, u) : 1.0) * down; at.x -= sin(a) * thick_; at.y -= crust + cos(a) * thick_;
    float under_ = soft(0.0, 0.3, s); into += 0.02 * under_; at.y += 0.05 * under_ * (1.0 - ramp(0.0, c, deep));     // past the trench: a hair behind the land, and reaching up behind it
    at.xy += vec2(0.5, -2.2) * uMore.w * (right > 0.5 ? 1.0 : soft(0.35, 0.75, m + p.m));        // broken off, the old floor sinks away
  }
  float over = home && band == 3 ? (0.06 + 0.12 * soft(0.0, 0.2, uMore.w)) * soft(-0.3, 0.0, m) * float(i) / max(first, 1.0) * (1.0 - 0.9 * v) : 0.0; at.x += over;          // (no chink where the old land ends)
  // when the old floor has broken off, the stiff mantle of the left plate reaches on in under that of the right one
  if (right < 0.5 && band == 3) at.x += 1.7 * clamp((deep - c) / max(k, 0.01), 0.0, 1.0) * soft(0.0, 0.2, uMore.w) * soft(-1.2, 0.0, m) * soft(0.75, 0.35, m + p.m);
  float tuck = i == 0 ? mix(0.015, 0.10, soft(1.5, 2.6, uEdge.z)) : 0.0; at.x += right > 0.5 ? tuck : -tuck; at.y += tuck * ${MUDLEANS} * foothill(right * 2.0 - 1.0, z).x * level(s);   // tucked in behind the land
  if (right > 0.5 && uSea.z > 0.0) tuck = 0.0;          // (there its floor and the count of places go on, so that the patterns run straight across the coast)
  at.y += floorY(p.q + tuck, s) - floorY(p.q, s);
  if (old && right > 0.5) { at.x -= 0.04 * soft(-0.3, 0.0, m) * (1.0 - 0.9 * clamp((deep - c) / max(k, 0.01), 0.0, 1.0)); into += 0.002; }          // (and none between the two pieces of the right-hand one: they overlap, this one behind)
  at.z = z + (uPart.x == 0 ? -into : into); float flat_ = top + sag - deep + settled(-m, edgeY(-1.0, z));          // (as on the land beside it)
  float own = max(up_ - p.edge.foot, y1 + 0.001), rock = home || right > 0.5 ? deep : deep - (c - own) * ramp(y1, c, deep);          // (on the slope the crust reaches farther down than it is thick: the paint counts in its own thickness)
  keep(vec4(at, float(band) + (home ? 0.0 : 8.0)), vec4(v * (to - from), max(to - from, 1e-4), home ? 9.0 : p.at.y, home ? 0.0 : -max(edgeY(right * 2.0 - 1.0, z), -0.64)),          // (last: how far under 0 the edge of the land lay before its coast sank)
    home ? vec4(-1e-3, s + uEdge.z, u - LEFT - tuck, 0.0) : vec4(p.q, 1.0 + s, right > 0.5 ? tuck - p.m - m : p.m - tuck, right * 2.0 - 1.0),          // (the land's own count goes on here)
    vec4(HILL + r.mid - max(edgeY(right * 2.0 - 1.0, z), -0.64) - (home ? 0.64 : 0.0), HILL + r.mid - max(-0.64 - edgeY(right * 2.0 - 1.0, z), 0.0) - mohoOf(r, 0.0, edgeY(right * 2.0 - 1.0, z)), under.x, under.y - max(edgeY(right * 2.0 - 1.0, z), -0.64)),       // the continent's crust at its edge, seen from the sea floor there; how far its lowest block has moved out and down
    home ? vec4(tuck - m - over, flat_, HILL, bedOn(-m, flat_ + 0.64)) : vec4(up_, -rock, 0.0, 0.0), home ? vec4(top + sag, sag, u, -9.0) : vec4(0.0));      // (the rock goes down with its plate)
}`;

// A cut face, put together from the table: six corners a quad, counted by the vertex number alone.
const V_FACE = HEAD + `
uniform highp usampler2D uTable;
uniform ivec4 uPart;         // first line in the table | quads across | first column | first layer
invariant gl_Position;       // (several programs paint the same face)
out vec4 vP, vL, vM, vO, vR, vI;
vec4 kept(int i, int line) { return uintBitsToFloat(texelFetch(uTable, ivec2(i, line), 0)); }
void main() {
  int q = gl_VertexID / 6, k = gl_VertexID % 6, i = uPart.z + q % uPart.y + (k == 1 || k == 2 || k == 4 ? 1 : 0), line = uPart.x + (uPart.w + q / uPart.y) * 12 + (k == 2 || k == 4 || k == 5 ? 6 : 0);
  vP = kept(i, line); vL = kept(i, line + 1); vM = kept(i, line + 2); vO = kept(i, line + 3); vR = kept(i, line + 4); vI = kept(i, line + 5);
  gl_Position = uVP * vec4(vP.xyz, 1.0);
}`;
// The rocks of the cut face, shared by everything that paints on it (needs HEAD, LIGHT, ROCK before it).
const CUTROCKS = `
// a bed of sand, mud, limestone or slate: k its shade
vec3 sediment(float k) { return mix(mix(#5d5244, #917f65, soft(0.0, 0.45, k)), #c9b793, soft(0.55, 1.0, k)); }
// beds: the shade and the edge of a bed, then the thin leaves within it
vec3 bedded(vec2 bed, float leaf) { return sediment(bed.x) * (0.86 + 0.28 * beds(leaf).x) * (1.0 - 0.5 * bed.y) * mix(vec3(1.12, 0.97, 0.84), vec3(0.93, 1.0, 1.08), fract(bed.x * 7.3)); }
// Every rock wears the same even grain, however far it has been pulled, pressed or folded (the user, 1 January 2027: "it should look like this for everything in the mantle and crust. no
// stretching"). So a pattern hangs on a place that is only moved and turned with its piece of the plate and never drawn out: one step along the face is one step in the pattern, everywhere.
// Where the rock flows apart, or changes the piece it goes with, two such places count and one goes over softly into the other. share: how much of the second shows, slip: how far that is from the first one.
// jumps: here the place changes from one piece to another between two pixels, and the card would take a step that is far too long and draw a blurred line: then the sharpness of a pattern is worked out
// from the face itself (hang: how the place on it, along and up, changes from one pixel to the next, to the right and upwards; it is told the place of the pattern as well, and sees the jumps in that).
float share = 0.0; vec2 slip = vec2(0.0); bool jumps = false; vec2 stepRight = vec2(0.0), stepUp = vec2(0.0);
void hang(vec2 face, vec2 at) { stepRight = dFdx(face); stepUp = dFdy(face); vec2 w = fwidth(at); jumps = jumps || w.x + w.y > 3.0 * (length(stepRight) + length(stepUp)); }
void settle(inout vec2 at) { if (share > 0.99) { at += slip; share = 0.0; } }          // (only the second is left)
// A pattern of 512 points at a place, k times as fast: which of its sizes fits, and the pattern itself. add: where it begins, mean: its middle
// (two places mixed are flatter than each by itself, the more the farther apart they are: that is made good again)
float fitting(vec2 k) { vec2 a = stepRight * k, b = stepUp * k; return 9.0 + 0.5 * log2(max(max(dot(a, a), dot(b, b)), 1e-12)); }
vec4 joined(vec4 first, vec4 second, vec4 mean, vec2 k) { k *= slip; return mean + (mix(first, second, share) - mean) / sqrt(1.0 - 2.0 * share * (1.0 - share) * (1.0 - exp(-500.0 * dot(k, k)))); }
vec4 grain(sampler2D map, vec2 at, vec2 k, vec2 add, vec4 mean) {
  vec4 c = texture(map, at * k + add); if (jumps) c = textureLod(map, at * k + add, fitting(k));
  return share <= 0.0 ? c : joined(c, textureLod(map, (at + slip) * k + add, fitting(k)), mean, k);
}
// The card works out how fast something changes from a square of four pixels. Where only some of the four go into a branch the answer is anything at all: thin dark streaks on some cards, and none
// on others. So a branch that asks for it is entered one pixel sooner than its paint begins to show. k: how much of it shows here
bool soon(float k) { return k > 0.0 || fwidth(k) > 0.0; }
const vec4 NOISE = vec4(0.5, 0.5, 0.4, 0.43), BUMP = vec4(0.5, 0.5, 0.32, 0.5);          // the middle of each of their four patterns
// The clouds and ridges and the fine grain that every rock is painted with
void clouds(vec2 f, out vec4 a, out vec4 b) { a = grain(uNoise, f, vec2(0.17, -0.394), vec2(0.0, 0.471), NOISE); b = grain(uNoise, f, vec2(0.62, -1.22), vec2(0.3, 0.759), NOISE); }
void grains(vec2 f, out vec4 a, out vec4 b, out vec4 e, out float grit) {
  clouds(f, a, b); e = grain(uNoise, f, vec2(2.6), vec2(0.6), NOISE); grit = e.g * 0.5 + grain(uNoise, f, vec2(9.0), vec2(0.0), NOISE).g * 0.5;
}
// The crust of the sea floor: lava on top, darker below where melt froze in upright walls. up: 0 at the bottom of the sea, 1 at its foot
vec3 basalt(float up, vec4 a, vec4 e) { return mix(#565d5f, #30393c, up) * (0.80 + 0.45 * (0.45 * a.g + 0.55 * e.g)); }
// The crust: the same grain as the stiff mantle (see stiff() in 34), in its own greys and browns; the lower half is darker. down: 1 at the top of the crust to 3 at its foot, this is what tells the halves apart
// other: how much of the other continent's rock, which is not quite the same
vec3 gneiss(vec2 f, float down, vec4 a, vec4 b, float other, out float relief) {
  relief = grain(uBump, f, vec2(0.45, 0.6), vec2(0.2), BUMP).b;
  float k = clamp(0.5 + 1.15 * (0.4 * (a.g - 0.5) + 0.25 * (b.g - 0.5) + 0.6 * (relief - 0.32)), 0.0, 1.0), lower = soft(1.9, 2.15, down + (b.r - 0.5) * 0.3);
  return mix(mix(mix(#574c45, #a59686, k), mix(#332d2b, #75675d, k), lower), mix(mix(#4d4a48, #a19c96, k), mix(#2d2b2b, #6a6562, k), lower), other);
}
`;
// The cut face, 1: the continent as it is pulled apart (t 0 to 3).
const CUTRIFT = `
// The faults of this plate, from the middle outwards: crest now, on the old land, how far the blocks behind them have sunk, how much these
// lean back (w: how far the piece in the middle has sunk at its edge), how much of each fault's slip has come. mid: how far the very middle has sunk,
// broad: how wide the zone is in which the deep crust is drawn out. They stand in the table under the corners of the face (see 32).
uniform highp usampler2D uTable;
uniform int uFaults;         // their first line there
vec4 now, was, sunk, tilt, come; float mid, broad;
vec4 number(int k) { return uintBitsToFloat(texelFetch(uTable, ivec2(0, uFaults + k), 0)); }
void faults() { now = number(0); was = number(1); sunk = number(2); tilt = number(3); come = number(4); vec2 m = number(5).xy; mid = m.x; broad = m.y; }

// What is at a point of the cut, and where that rock was before the continent was pulled apart.
struct Rock {
  vec2 from;       // along the old land, height there
  float young;     // 1: sand and mud that has come since
  float wedge;     // 1: laid down while the rift opened
  float bed;       // which bed of these
  float cover;     // 1: the old beds that lie on the old crust
  float crack;     // 1 on a fault
  float deep;      // 1: the deep crust
  float down;      // the height it had as a part of its layer: this is what tells the lower crust from the upper one
};
// Every block is a stiff piece: find out which one this is, push it back up its fault and turn it back.
// n: distance from the middle now, y: height as if the coast had not sunk since, b: height of the old land; even, thick: surface and thickness of the crust without the steps
// Where the patterns of the deep crust and the stiff mantle hang (see 33a). They flow apart smoothly, the faster the farther from the middle. So their grain goes along in three pieces: one stays with the
// middle, one goes half as far as the plate, one goes with the plate; and a place belongs to the one that moves most as it does. whole: 1: all goes with the plate
vec2 flowing(float n, float y, float whole) {
  float all = now.w - was.w, k = 2.0 * mix(tanh(n / max(broad, 0.1)), 1.0, whole), i = k < 1.0 ? 0.0 : 1.0;
  share = soft(0.25, 0.75, k - i); slip = vec2(-0.5 * all, 0.0); return vec2(n - 0.5 * all * i, y);
}
Rock rooted(float n, float y, float b, float even, float thick) {
  float open_ = 0.0;
  vec2 dn = vec2(dFdx(n), dFdy(n)), dy = vec2(dFdx(y), dFdy(y)); float px = max(length(dy), 1e-5);
  Rock r; r.crack = 0.0; int j = 0;                    // which block: 0 the middle, 4 the stiff land outside
  for (int i = 0; i < 4; i++) {
    // (the innermost fault grows up from the deep; before that the piece in the middle hangs together with the blocks beside it)
    float at = pick(now, i), low = pick(sunk, i), gone = at - pick(was, i) - open_, u = max(at - n, 0.0), deep = max(HILL + 0.90 + low, 0.2), k = exp(-2.0 * u / deep), lean = i < 3 ? pick(tilt, i) : 0.0;
    float over = y - (mix(b, HILL, soft(0.0, 0.45, u - gone)) + low - deep * (1.0 - k) + lean * u) + (i == 0 ? 2.0 * soft(0.1, 0.0, gone) : 0.0), wide = max(length(dy - (2.0 * k - lean) * dn), 1e-5), in_ = u > 0.0 ? soft(0.5, -0.5, over / wide) : 1.0;
    open_ += gone; if (in_ > 0.5) j = i + 1;
    r.crack = max(r.crack * (1.0 - in_), step(1e-4, u) * soft(1.7, 0.5, abs(over) / wide) * soft(0.0, 0.08, gone) * soft(0.0, 0.35, n + max(gone - u, 0.0)));
  }
  int h = max(j - 1, 0); float before = pick(was, h), leans = pick(tilt, h), m = j > 0 ? n - pick(now, h) + before : n;          // (h: the block this one hangs on)
  r.from = vec2(m, y - (j == 0 ? mix(mid, tilt.w, clamp(m / was.x, 0.0, 1.0)) : j == 4 ? sunk.w * exp(-max(m - was.w, 0.0) / 1.1) : pick(sunk, h) - leans * (m - before)));
  float up = r.from.y - b;
  r.young = soft(-0.5, 0.5, up / px);
  // the wedge of sand on its sunken side: its beds fan out towards the fault
  float full = j == 0 ? 0.22 : j == 4 ? 0.0 : HILL - b + leans / max(pick(come, j), 0.01) * (m - before - 0.35 * (pick(was, j) - before)), part = up / max(full, 0.01);
  r.wedge = j < 4 ? soft(1.02, 0.98, part) : 0.0;
  r.bed = mix(vR.w, part * 6.0, step(0.5, r.wedge));
  r.cover = soft(-0.5, 0.5, (r.from.y - 0.45 * b + 0.03) / px) * (1.0 - r.young);
  // the deep crust, drawn out thin under the stiff blocks
  float y0 = HILL - (even - y) / thick * (HILL + 2.0), low = soft(-0.86, -0.90, y0);
  r.down = y0; r.deep = step(0.5, low);
  r.crack *= 1.0 - low; r.cover *= 1.0 - low;
  return r;
}
// The beds that came after the old crust, each in its own colours: the old ones, whole before the rift and broken with their blocks,
// the yellow sand and gravel of the rift, the mud and limestone of the quiet coast. bed: shade and edge of the bed
vec3 rifted(Rock r, float b, float grit, out vec2 bed) {
  float old_ = (r.from.y - 0.45 * b) / 0.034 + 21.0, x = r.cover > 0.5 ? old_ : r.bed + 40.0;
  bed = beds(x);
  vec3 c = bedded(bed, x * 4.0);
  if (r.cover > 0.5) return mix(c * vec3(0.80, 0.74, 0.72), #cbbd9c, step(0.5, shade(floor(x) + 0.5)) * 0.35);
  return mix(c, mix(#8d6c43, #cfab72, bed.x * 0.7 + 0.3 * grit) * (1.0 - 0.45 * bed.y), r.wedge);
}
`;
// The cut face, 2: what lies on the sinking plate and in the old land over it (from t 3.7), and the mountain belt (t 5.2 to 7).
const CUTBEDS = `
// the last of the bodies is the laccolith: how far it has lifted the rock over it
float lifted(vec2 at) {
  vec4 B = uBody[BODIES - 1]; vec2 q = at - vec2(uArc.x, 0.0) - B.xy;
  return uArc.y > 0.0 && q.y > 0.0 ? uBodyIs[BODIES - 1].z * B.w * 0.55 * exp(-q.x * q.x / (B.z * B.z) * 1.4) : 0.0;
}

// What is scraped off the sinking plate: slices of mud and sand, each new one pushed in under the pile at its toe. The cracks between them start flat on the plate and
// bend up towards the sea; the old ones at the back stand steepest. c: what lay there before, at: from the trench, over the plate
// pileTo: how far its back still is
float pileTo(vec2 at) { float h = max(at.y, 0.0); return 2.7 * uGrow.w - at.x - 0.62 * (1.0 - exp(-h / 0.34)) - h * mix(0.62, 0.05, soft(0.1, 1.7, at.x)); }
vec3 scraped(vec3 c, vec2 at, float grit) {
  float h = max(at.y, 0.0), x = -pileTo(at) / 0.29, w = max(fwidth(x), 1e-5);
  if (x > 2.5 * w) return c;
  x += 0.22 * sin(x * 2.3) + 0.05 * sin(h * 9.0 + x);
  float i = floor(x), f = x - i, e = min(f, 1.0 - f) / w; vec2 bed = beds(f * (3.0 + floor(3.0 * shade(i))) + 7.0 * i);
  vec3 s = bedded(vec2(0.15 + 0.7 * bed.x, 0.6 * bed.y), f * 19.0 + 7.0 * i);
  s = mix(s, mix(#4b443b, #6f675a, grit), soft(0.30, 0.10, f)) * (1.0 - 0.62 * soft(1.7, 0.6, e));
  return mix(s, c, soft(-0.5, 0.5, x / w));
}
`;
const CUTGRANITE = `
vec2 stepX, stepY;           // how the place on the face (along, up) changes from one pixel to the next
void measure(vec2 at) { stepX = vec2(dFdx(at.x), dFdy(at.x)); stepY = vec2(dFdx(at.y), dFdy(at.y)); }
// The granite of the old volcanoes: melt that came up in several pushes, each into the one before, and thin dikes from it into the rock around
const vec4 PUSHES[4] = vec4[4](vec4(2.46, 0.36, 0.62, 1.22), vec4(1.96, -0.24, 0.40, 0.66), vec4(2.94, -0.42, 0.42, 0.60), vec4(2.34, -0.98, 0.36, 1.04));
const vec4 CRACKS[5] = vec4[5](vec4(2.0, 0.55, 1.36, 1.05), vec4(2.8, 0.45, 3.46, 0.66), vec4(1.7, -0.45, 1.16, 0.02), vec4(3.2, -0.60, 3.80, -0.24), vec4(2.2, -1.00, 1.62, -1.12));
// (it begins as the largest of the old chambers and swells as long as melt still comes, wide and deep down; then the collision presses it together and lifts it)
vec3 pluton(vec3 c, vec2 at, vec4 a, vec4 b, float grit, inout float relief) {
  float full = uPlate.z; if (at.x < min(0.9, uArc.x - 2.0) || at.x > max(4.2, uArc.x + 2.0)) return c;
  vec2 out_ = normalize(at - vec2(2.46, 0.36) + 1e-4); float px = max(length(out_.x * stepX + out_.y * stepY), 1e-5), body = 9.0, rim = 0.0, crumpled = (0.20 * (a.r - 0.5) + 0.07 * (b.r - 0.5) + 0.03 * (b.g - 0.5)) * (0.5 + 0.5 * full);
  for (int i = 0; i < 4; i++) {
    vec4 e = PUSHES[i]; vec2 m = e.xy - vec2(2.46, 0.36);
    e = mix(mix(vec4(uArc.x + 0.2 * m.x, -0.98, 0.34, 0.19), vec4(uArc.x + 1.45 * m.x, -0.96 + 0.42 * m.y, 1.35 * e.z, 0.42 * e.w), soft(0.60, 1.0, uRift.z)), e, full); float f = (length((at - e.xy) / e.zw) - 1.0) * min(e.z, e.w) + crumpled, h = max(0.30 - abs(f - body), 0.0) / 0.30;
    rim = max(rim * (f < 0.0 ? 0.0 : 1.0), body < 0.0 ? 0.55 * soft(1.5, 0.5, abs(f) / px) : 0.0); body = min(body, f) - h * h * 0.075;
  }
  float in_ = soft(0.7, -0.7, body / px); rim = max(rim, soft(1.7, 0.6, abs(body) / px)) * soft(0.0, 0.1, uRift.z);
  if (in_ < 1.0 && full > 0.3) for (int i = 0; i < 5; i++) {
    vec4 e = CRACKS[i]; vec2 l = (e.zw - e.xy) * soft(0.3, 1.0, full); float k = clamp(dot(at - e.xy, l) / dot(l, l), 0.0, 1.0);
    in_ = max(in_, soft(0.7, -0.7, (length(at - e.xy - l * k + 0.07 * vec2(-l.y, l.x) * sin(k * 5.0 + float(i))) - 0.026 * (1.0 - 0.7 * k)) / px));
  }
  in_ *= soft(0.0, 0.1, uRift.z); relief = mix(relief, 0.5, in_);
  return mix(c, mix(#93695c, #dcbfb0, 0.6 * grit + 0.4 * a.g), in_) * (1.0 - 0.6 * rim);
}
`;
const CUTBELT = `
// A line of a fixed width on the screen where f = 0. slope: how fast f changes along the face and upwards. (Asking the card for that itself
// would go wrong beside a thrust, where the rock jumps from one pixel to the next.)
float drawn_(float f, vec2 slope, float wide) { return soft(wide, wide * 0.35, abs(f) / max(length(slope.x * stepX + slope.y * stepY), 1e-5)); }
// The seam between the plates, seen from a place on the face.
struct Seam {
  float x, stray;  // how far past the place where it comes out at the ground, without its windings; how far these reach here
  float u;         // which place on the left plate this is
  float off, over; // how far over the seam it lies, and over the suture on it; below 0: under them
  vec2 up;         // how fast off changes along the face and upwards
};
Seam seam(vec3 p, float x) {
  Seam e; e.stray = wander(p.z); e.x = x - e.stray; e.u = vI.z - e.stray;
  // At first it is the upper side of the sinking plate. Then the ocean between the continents is gone, and its upper end is squeezed until it stands.
  float stand = uPlate.z, lean = 1.0 / (0.63 * (max(e.x, -0.2) + 0.30)), norm = 1.0 / sqrt(1.0 + lean * lean), upright = (p.y - seamY(e.x + 0.03 * sin(p.y * 5.0))) * norm;
  float wide = 0.86 * pow(ramp(-2.0, 1.7, p.y), 1.25), still = stand * mix(soft(0.0, 1.2, LEFT - e.u), 1.0, soft(0.8, 1.0, stand));        // (a wedge: wide where it comes out on the mountains, pinched shut at the foot of the crust | at the old land's edge it lies on the plate longest)
  e.off = mix((p.y - vI.x) * 0.75, upright, still); e.over = mix(min((p.y - vI.w) * 0.70, pileTo(vec2(p.x - uEdge.y, p.y - vI.x))), wide - upright, stand) + 0.9 * stand * (1.0 - stand) * sin(p.y * 2.7 + 0.8);      // (and never a straight edge while it turns upright)
  e.off = max(e.off, (p.y - vI.x) * 0.6 - (e.u < LEFT ? 0.9 : 4.0) * abs(LEFT - e.u));                // (the old land runs out in a point, however the seam stands, and the suture ends in one there)
  e.up = mix(vec2(0.65, 0.75), vec2(lean, 1.0) * norm, stand);
  return e;
}
// What rivers bring from the young mountains: sand and mud, and gravel near them (near: 0..1). x: which bed
vec3 molasse(float x, vec2 at, float near, float grit) {
  vec2 bed = beds(x + 30.0);
  vec3 c = mix(#8d7247, #c9ae78, 0.75 * bed.x + 0.25 * grit) * (0.90 + 0.20 * beds(x * 4.0).x) * (1.0 - 0.40 * bed.y);
  float stone = texture(uNoise, at * vec2(0.85, 1.25)).a, coarse = near * soft(0.30, 0.55, shade(floor(x) + 33.0) + 0.35 * near);
  return mix(c, mix(#6f5b41, #d9c9a4, soft(0.42, 0.20, stone)), 0.85 * coarse * soft(0.030, 0.012, fwidth(at.x) + fwidth(at.y)));
}
`;
// What lies under the seam: the left plate, cut into slices by the great thrusts.
const CUTTHRUSTS = `
${carrying(`line = max(line, drawn_(h * thick, vec2(d < 0.0 ? 1.05 : 0.06 + 0.99 * (1.0 - (0.1 - 0.06 * d - f) / pick(RAMPS, i)), 1.0), i == 3 ? 2.1 : 1.7) * soft(0.0, 0.1, push) * soft(5.6 - 0.4 * float(i), 3.4, d));`)}

// The left plate's rock at the place where it lay before the collision: the blocks that the rift left there, and the beds on them (see CUTRIFT). They go
// down into the trench and come up again in the innermost slice, until heat has turned them into gneiss.
float heat() { return soft(0.40, 1.05, uPush[3]); }
// (highOf: how much higher a place lay before its coast sank and before any beds had pressed it down)
float highOf(vec2 at) {
  float n = LEFT - at.x, foot = footing(at.x);
  return 0.17 * soft(0.0, 0.9, n) * soft(4.4, 2.0, n) + 0.70 * soft(3.8, 0.0, n) - 0.56 * soft(1.2, LEFT, at.x) + (0.25 - foot) * soft(1.5, 3.5, n) * ramp(crustFoot(at.x), foot, at.y);
}
// the old crust's surface without its steps (the same sums as smoothed() in 14)
float evened(float n) {
  vec4 to = now - was, m = vec4(sunk.xyz - 0.5 * tilt.xyz * (was.yzw - was.xyz), sunk.w * exp(-max(n - now.w, 0.0) / 1.1)), at = now - 0.5 * (to - vec4(0.0, to.xyz)); float y = HILL + mid, last = mid;
  for (int i = 0; i < 4; i++) { float a = pick(at, i), none = soft(a - 1.0, a + 1.0, 0.0), next = pick(m, i); y += (next - last) * (soft(a - 1.0, a + 1.0, n) - none) / (1.0 - none); last = next; }
  return y;
}
Rock early(vec2 at) {
  float n = LEFT - at.x, t = tanh(n / max(broad, 0.1)), even = evened(n);          // (the foot of the crust: as in mohoOf() in 14, when the plates meet)
  return rooted(n, at.y, HILL, even, even - 0.17 * soft(0.0, 0.9, n) * soft(4.4, 2.0, n) - 0.70 * soft(3.8, 0.0, n) + 2.0 - 0.33 * (1.0 - t * t));
}

const vec4 LENSES[3] = vec4[3](vec4(2.12, -0.93, 0.34, 0.045), vec4(2.84, -0.70, 0.32, 0.040), vec4(2.66, -1.14, 0.40, 0.050));      // place before, half length, half thickness
// the left plate's rock, by the place it came from and how many thrusts have carried it. k: what the rift had made of it
vec3 homeland(vec2 from, int slice, Rock k, vec2 f, float down, vec4 a, vec4 b, float grit, out float relief) {
  float u = from.x, v = from.y, top = shelf(u), foot = footing(u), w = max(fwidth(v), 1e-5), young = v - top;
  bool blocks = uPush[3] < 1.05 && u > 0.2; float cooked = blocks ? heat() : 1.0;
  vec3 c = gneiss(f, down, a, b, 0.0, relief);
  if (slice == 4) {
    // the core: gneiss that was deep down and hot, in light and dark bands. Some of it has melted: lenses of pale granite along the bands
    float s = beds(v * 11.0 + (a.r - 0.5) * 2.2 + (b.r - 0.5) * 0.5).x, hot = soft(0.25, 1.0, uPush[3]), old_;
    vec3 core = mix(gneiss(f, 1.5, a, b, 0.0, old_), mix(#4a413c, #c0ae9b, s), 0.62);
    for (int i = 0; i < 3; i++) {
      vec4 e = LENSES[i]; vec2 l = from - e.xy; l.y += 0.10 * l.x; float k = (length(l / e.zw) - 1.0 + 0.7 * (b.r - 0.5)) * e.w;
      k = max(k, v - foot + 0.035 + 0.02 * (b.r - 0.5)); core = mix(core, mix(#a5776a, #dcbcae, grit), soft(0.7, -0.7, k / w)) * (1.0 - 0.4 * soft(1.5, 0.5, abs(k) / w));
    }
    c = mix(c, core, hot); relief = mix(relief, s, 0.5 * hot);
  }
  // the beds of the old shelf; out at its edge there was only the mud of the deep sea
  float laid = soft(-0.7, 0.7, (v - foot) / w);
  if (blocks) {
    vec2 bed; float in_ = soft(0.2, 0.5, u) * (1.0 - cooked);
    c = mix(c, rifted(k, HILL, grit, bed), max(k.cover, k.young * k.wedge) * in_) * (1.0 - 0.75 * k.crack * in_);
    laid = mix(laid, k.young * (1.0 - k.wedge), in_);
  }
  if (soon(laid)) {
    vec3 s = strata((v - foot) / (top - foot)); float deep = soft(2.3, 2.9, u) * cooked;
    if (soon(deep)) s = mix(s, mix(#33302f, #6d665b, beds(v * 30.0).x), deep);
    c = mix(c, s, laid); relief = mix(relief, dot(s, vec3(0.5)), laid);
  }
  // On top of them what the young mountains have shed: dark flysch while there was still sea, then the yellow molasse of the rivers.
  // (before that the old hills reach a little higher than the beds are counted here)
  float hill = 0.45 * (1.0 - uLoad.x) * soft(2.0, 1.0, u);
  if (young > hill - 2.5 * w) {
    float fan = max(soft(-10.4, -5.0, u), 0.08), x = young / fan, dark = soft(-0.7, 0.7, (0.17 - x) / max(w / fan, 1e-5));
    vec3 s = mix(#3d3b39, #86806f, beds(x * 46.0).x);
    dark = max(dark, soft(1.6, 2.2, u));
    if (dark < 1.0) s = mix(molasse(x * 11.0, f, soft(-8.6, -5.6, u), grit), s, dark);
    c = mix(c, s, soft(-0.7, 0.7, (young - hill) / w)); relief = mix(relief, 0.5, 0.5);
  }
  return c;
}
`;
// What lies over it: the suture between the plates, the other continent, and the stiff mantle under both.
const CUTOVER = `
// The suture. First the pile of mud and sand that was scraped off the sinking plate, in slices that lean towards the land. Then it is squeezed
// together with slices of the ocean floor itself: serpentine, grey-green from the water that has gone through it, dark lava and gabbro, a little red
// chert and pale limestone, all torn into lenses that lie along the seam, in dark sheared mud.
// off: how far over the lower side of it, part: 0 there, 1 at the upper one
vec3 suture(float off, float part, vec3 p, vec4 b, float grit) {
  vec2 l = vec2(off + 0.10 * (b.r - 0.5) + 0.05 * sin(p.y * 3.1), p.y); float w = 0.5 * (length(stepX) + length(stepY));
  float cell = texture(uNoise, l * vec2(0.095, 0.026) + 0.37).a, kind = textureLod(uNoise, l * vec2(0.40, 0.095) + 0.7, 3.0).g, grain = texture(uNoise, l * vec2(2.4, 0.42)).g;
  float lens = soft(0.62, 0.55, cell), rim = soft(0.50, 0.58, cell) * lens, green = soft(0.10, -0.10, p.y - uPlate.w + 0.9 * abs(part - 0.35) + 0.25 * (b.r - 0.5));
  vec3 mud = mix(#2f2b27, #5d5549, 0.6 * beds(l.x * 21.0 + grain * 1.6).x + 0.4 * grit), rock = mix(#454b36, #8d9479, 0.55 * grain + 0.45 * grit);
  rock = mix(rock, mix(#3b3b36, #787567, 0.5 * grain + 0.5 * grit), soft(0.52, 0.56, kind));
  rock = mix(rock, mix(#54423a, #86695b, grit), soft(0.64, 0.66, kind)); rock = mix(rock, mix(#8f8772, #bfb69f, grit), soft(0.33, 0.31, kind));
  vec3 c = mix(mud, rock, lens * soft(0.10, 0.02, w)) * (1.0 - 0.45 * rim);
  return green < 1.0 ? mix(scraped(c, vec2(p.x - uEdge.y, p.y - vI.x), grit), c, green) : c;
}
`;
// The cut face, 3: melt in all its forms.
const CUTMELT = `
// The noise tile at p, finer the closer we are (px: size of a pixel). The level is said out loud, so that every card can leave the look out
// where there is no melt.
vec4 speck(vec2 p, float px) { return textureLod(uNoise, p, log2(max(px * 512.0, 1.0))); }
// How melt looks by its heat. 0: just about solid, a dark red mush of crystals with a little melt between them, then orange; yellow only in the hottest hearts
vec3 ember(float t) {
  return mix(mix(#2c120d, #7b3220, soft(0.0, 0.40, t)), mix(#c9622c, #ffc072, soft(0.80, 1.0, t)), soft(0.36, 0.78, t)) * (0.62 + 0.58 * t);
}
`;
const CUTPLUMBING = `
uniform int uRidge;          // 1: what lies under the rift and the ridge, 0: under the volcanoes
// How far inside a body of melt a place is, in units; below 0 outside. d: from its middle, in half sizes, s: half sizes, wob: noise
float within(vec2 d, vec2 s, float shape, float wob) {
  if (shape < 0.5) { d.x /= 1.0 + 0.24 * clamp(d.y, -1.2, 1.2); return (1.0 - mix(length(d), max(abs(d.x), abs(d.y)), 0.35) - 0.85 * (wob - 0.5)) * min(s.x, s.y); }      // widest under its roof
  float x = abs(d.x), y = d.y * s.y;
  if (shape < 1.5) return s.y * (1.0 - x * x * sqrt(x)) * (0.55 + 0.9 * wob) - abs(y - 0.030 * sin(d.x * s.x * 7.0 + s.y * 90.0));
  if (shape < 2.5) {
    // along the beds, then up to the next one, three times
    vec3 k = vec3(-0.45, 0.10, 0.55), up = smoothstep(k - 0.07, k + 0.07, vec3(d.x));
    float rise = dot(up * (1.0 - up), vec3(1.0)) * 3.6 / s.x;
    return s.y * (1.0 - x * x * x * x) - abs(y - 0.085 * dot(up, vec3(1.0))) / sqrt(1.0 + rise * rise);
  }
  if (shape < 3.5) { float k = max(x - 0.50, 0.0) / 0.50; return (s.y * (1.0 - 0.6 * k) - abs(y - 0.17 * k) / (k > 0.0 ? 1.5 : 1.0)) - 9.0 * max(x - 1.0, 0.0); }
  return min(y, s.y * (1.0 - d.x * d.x) - y);         // a flat floor and a domed roof
}
void over(inout vec4 under, vec3 c, float k) { under = mix(under, vec4(c, 1.0), k); }
// The crust under the volcanoes, the rift and the ridge: melt gathers under it and in it, dikes carry it on. q: from the vent, a: noise that belongs to the rock, px: size of a pixel.
// It lies over the rock that is painted already. rock: what it has turned into, to be lit afterwards, fire: the light of the melt in front of that; both already mixed with how much they hide
void plumbing(vec2 q, vec4 a, float grit, float px, out vec4 rock, out vec4 fire) {
  rock = fire = vec4(0.0);
  bool rift = uRidge > 0, deep = q.y < -1.42 && !rift;
  vec4 fine = speck(q * 3.1, px * 3.1), grain = speck(q * 1.25 + 0.5, px * 1.25);
  float xtal = soft(0.46, 0.24, grain.a) * soft(0.016, 0.006, px), warm = 0.0;         // crystals, once they are big enough to see
  float one = rift ? 0.0 : soft(0.55, 0.90, uRift.z);          // in the end all the granite is one body with one colour, and only the seams between its parts show
  // old dikes, long cold: thin, dark, steep, each as long as it got
  float x = (q.x * (1.0 + 0.10 * q.y) + 0.06 * (grain.g - 0.5) + 0.14 * sin(q.y * 0.9)) * 6.5, i_ = floor(x), r = shade(i_ + 3.0), r2 = shade(i_ + 57.0);
  float line = abs(x - i_ - 0.25 - 0.5 * r2) / 6.5, ends = soft(0.0, 0.12, q.y + 2.0 - 1.1 * r) * soft(0.0, 0.25, 0.2 - 1.3 * r2 - q.y);
  over(rock, mix(#2b2725, #575049, grit), soft(0.7, -0.7, (line - 0.0025 - 0.006 * r) / px) * ends * (rift ? 0.0 : uArc.y) * step(0.25, r) * soft(1.5, 1.1, abs(q.x)));
  for (int i = rift ? BODIES : deep ? 0 : DEEPEST; i < (rift ? ALLBODIES : deep ? DEEPEST : BODIES); i++) {
    vec4 B = uBody[i], I = uBodyIs[i]; vec2 d = (q - B.xy) / B.zw;
    if (I.z <= 0.0 || abs(d.x) > 1.6 || abs(d.y) > 9.0) continue;
    float wob = mix(grain.r, fine.r, 0.10 + 0.16 * I.y), in_ = within(d, B.zw, I.x, wob), cover = soft(-0.6, 0.6, in_ / px) * I.z;
    warm = max(warm, max(I.y, 0.45) * I.z * exp(min(in_, 0.0) / 0.045) * soft(1.6, 1.2, abs(d.x)));
    if (cover <= 0.0) continue;
    float to = clamp(in_ / (0.70 * min(B.z, B.w)), 0.0, 1.0);
    // the rock it turns into, finer and darker along its edge: granite, or down at the Moho and under the rift heavy, dark gabbro
    vec3 c = i < DEEPEST || rift ? mix(#1f2624, #4d5a54, grit) : I.x < 1.5 || I.x > 3.5 ? mix(mix(#6e5b54, #93695c, one), mix(#bca59a, #dcbfb0, one), 0.6 * grit + 0.4 * a.g) * (0.90 + 0.30 * xtal + 0.06 * one) : mix(#3b3735, #6d6662, grit);
    over(rock, c * (1.0 - (I.x < 0.5 && !rift ? 0.62 - 0.40 * one : 0.62) * exp(-in_ / 0.030)), cover);
    // hot: a mush of crystals along the edge, melt inside it, and in the big ones a pool of clear melt under the roof
    float t = I.y * (0.20 + 0.48 * to + 0.14 * clamp(d.y, -1.0, 1.0) + 0.55 * (grain.r - 0.5));
    if (I.x < 0.5) t = mix(t, 0.94 * I.y, soft(0.35, -0.30, length((d - vec2(0.05, 0.42)) / vec2(0.47, 0.17)) - 1.0 + 0.6 * (fine.r - 0.5)) * soft(0.7, 0.95, I.y));
    float hot = soft(0.10, 0.26, t);
    fire = mix(fire, vec4(mix(ember(t), #a8705c * 0.45, xtal * 0.55 * soft(0.72, 0.45, t)), 1.0) * hot, cover);
  }
  // rock that has baked beside the melt
  rock = vec4(rock.rgb, rock.a - 1.0) * (1.0 - 0.45 * warm) + vec4(0.0, 0.0, 0.0, 1.0); fire.rgb += #7a2c14 * 0.22 * warm * warm * step(0.46, warm) * (1.0 - fire.a);
  for (int i = rift ? DIKES : 0; i < (rift ? ALLDIKES : DIKES); i++) {
    vec4 D = uDike[i], I = uDikeIs[i]; vec2 ab = D.zw - D.xy, ap = q - D.xy; float l = length(ab);
    if (I.x <= 0.0 || l < 0.01) continue;
    float k = dot(ap, ab) / (l * l), n = clamp(k, 0.0, 1.0), bow = sin(3.1416 * n);
    float off = (ab.x * ap.y - ab.y * ap.x) / l + bow * (I.y + 0.10 * (grain.r - 0.5) + 0.03 * (grain.g - 0.5)), out_ = abs(k - n) * l;
    float wide = max(I.x * (1.15 - 0.80 * n * n) * (0.60 + 0.8 * fine.r), 0.6 * px), in_ = wide - length(vec2(off, out_)), cover = soft(-0.6, 0.6, in_ / px);
    if (cover <= 0.0) continue;
    float t = I.z * (0.45 + 0.55 * soft(0.0, 0.9, in_ / wide)) * (0.80 + 0.45 * (grain.r - 0.3));
    over(rock, mix(#2b2725, #575049, grit), cover);
    fire += vec4(ember(t), 1.0) * soft(0.10, 0.28, t) * cover * (1.0 - fire.a);
  }
}
`;
const CUTRISING = `
// Drops of melt on their way up through the hot mantle, each with a tail. grain: noise, from: where theirs stand in the table
vec4 rising(vec2 q, vec2 grain, float px, vec4 fire, int from) {
  for (int i = from; i < from + DROPS; i++) {
    vec4 D = uDrop[i];
    if (D.z <= 0.0) continue;
    vec2 d = q - D.xy; float r = D.z, long_ = r * 5.0;
    if (abs(d.x) > r * 1.6 + 0.06 || d.y > r * 1.5 || d.y < -long_) continue;
    d.x += 0.30 * r * sin(d.y / r * 1.1 + D.w * 9.0) * soft(0.0, -2.0 * r, d.y);           // the tail winds
    float wide = d.y > 0.0 ? r * sqrt(max(1.0 - d.y * d.y / (r * r), 0.0)) : r * pow(max(1.0 + d.y / long_, 0.0), 2.6);
    float in_ = (d.y > 0.0 ? r - length(d) : wide - abs(d.x)) + 0.5 * r * (grain.x - 0.5), cover = soft(-0.6, 0.6, in_ / px);
    float heat = 0.36 + 0.44 * soft(0.0, 0.9, in_ / r) + 0.10 * clamp(d.y / r, -1.0, 1.0) + 0.3 * (grain.y - 0.5);
    fire = mix(fire, vec4(ember(heat), 1.0), cover * soft(-long_, -0.35 * long_, d.y));
    fire.rgb += #7a2c14 * 0.18 * exp(min(in_, 0.0) / (0.4 * r)) * (1.0 - cover);
  }
  return fire;
}

// The hot mantle over the sinking plate. Water that the plate sweats out melts a little of it, first between the grains and in veins that
// run together on their way up. Drops come loose from them and rise, because melt is lighter than the rock round it.
// (drops: may there be some here? grain: the noise for them)
vec4 wedge(vec2 at, float slow, float px, out bool drops, inout vec2 grain) {
  vec2 q = vec2(at.x - uArc.x, at.y);
  float over = q.y - uArc.z - uArc.w * q.x;                     // how high over the plate
  drops = abs(q.x) < 1.9 && over > 0.0; if (!drops) return vec4(0.0);
  float along = soft(-1.45, -0.85, q.x) * soft(1.35, 0.55, q.x) * soft(uMelt.x + 0.35, uMelt.x - 0.20, at.x) * uMelt.y, up = clamp(over / 1.2, 0.0, 1.0);
  vec2 k = vec2((q.x + 0.05) / (1.0 - 0.45 * up) + 0.30 * (slow - 0.5), q.y);
  vec4 n = speck(vec2(k.x * 0.55, k.y * 0.30 - uCam.w / 1800.0), px), m = speck(vec2(k.x * 1.25 + 0.3, k.y * 0.70 - uCam.w / 900.0), px * 1.8), f = speck(q * 1.2, px * 1.2);
  float share = along * soft(0.10, 0.36, over + 0.30 * (m.r - 0.5)) * soft(1.50, 0.30, over + 0.35 * abs(q.x + 0.1) + 0.9 * (n.r - 0.5));
  float vein = max(soft(0.50, 0.90, n.b), 0.6 * soft(0.50, 0.90, m.b)), pocket = soft(0.42, 0.20, f.a) * soft(0.45, 0.6, f.r);
  float t = share * (0.48 + 0.34 * vein + 0.14 * pocket);
  grain = vec2(f.r, m.g); return vec4(ember(t), 1.0) * soft(0.03, 0.42, t);
}

// The hot mantle that rises under the rift and the ridge. The less weight there is on it, the more of it melts: a triangle, whose melt runs
// together towards its top.
vec4 upwelling(vec2 at, float slow, float px, out bool drops, inout vec2 grain) {
  float down = uFire.z - at.y, wide = 0.12 + 0.72 * down; vec2 q = vec2(at.x - uFire.x, at.y);
  drops = uFire.y > 0.0 && down > 0.0 && abs(q.x) < 1.5 * wide; if (!drops) return vec4(0.0);
  vec2 k = vec2(q.x / wide + 0.25 * (slow - 0.5), down);
  vec4 n = speck(vec2(k.x * 0.50 + 0.1, k.y * 0.26 + uCam.w / 1800.0), px / wide), m = speck(vec2(k.x * 1.10 + 0.4, k.y * 0.62 + uCam.w / 900.0), px * 1.1 / wide), f = speck(q * 1.2, px * 1.2);
  float share = uFire.y * soft(1.25, 0.30, abs(k.x) + 0.8 * (n.r - 0.5)) * exp(-0.70 * down) * 1.6;
  float vein = max(soft(0.50, 0.90, n.b), 0.6 * soft(0.50, 0.90, m.b)), pocket = soft(0.42, 0.20, f.a) * soft(0.45, 0.6, f.r);
  float t = min(share, 1.0) * (0.50 + 0.34 * vein + 0.12 * pocket);
  grain = vec2(f.r, m.g); return vec4(ember(t), 1.0) * soft(0.03, 0.42, t);
}
`;
// The cut face, 4: arrows painted on it, as in a lecturer's drawing (which way the plates go). Where they are comes from 75-ways.js.
const CUTSIGNS = `
// A flat arrow that points along +x, its middle at 0: how far outside it a place is, below 0 inside. slim: 1 the white ones, less for a stouter one
float dart(vec2 q, float slim) {
  float y = abs(q.y) * slim, neck = 0.18;
  return min(max(neck - q.x, 0.865 * (y - 0.58 * (0.62 - q.x))), max(y - 0.092, abs(q.x + 0.21) - 0.41));
}
// c: the bare rock, not lit yet. band: which layer, up: how high over the middle of it, along: on the sea floor the distance from where its ridge was
vec3 signs(vec3 c, vec3 p, float band, bool sea, float up, float along) {
  if (band > 3.5) {
    // Hot mantle on its way up under the rift and the ridge: softer, in its own warm light, and its tail comes out of the dark
    vec4 D = uDart[4]; vec2 q = vec2(p.y - D.y, p.x - D.x);
    if (D.w <= 0.0 || abs(q.y) > 1.8 || abs(q.x) > 0.8) return c;
    float slim = 0.62, on = D.w;
    if (abs(q.y) > 0.46) {
      // beside it two more, as long as the ridge spreads while the ocean closes: they turn aside under both plates, away from each other
      if (D.z <= 0.0) return c;
      vec2 k = vec2(1.24 - abs(q.y), q.x + 0.34); q = vec2((atan(k.y, k.x) - 0.84) * 0.68, length(k) - 0.68); slim = 0.85; on = D.z;
    }
    return mix(c, mix(#8a3d22, #e8a070, soft(-0.62, 0.55, q.x)) * uView.w, 0.55 * on * soft(0.025, -0.035, dart(q, slim)) * soft(-0.62, 0.05 - 0.3 * D.z, q.x));
  }
  for (int i = sea ? 2 : 0; i < (sea ? 4 : 2); i++) {
    vec4 D = uDart[i]; vec2 q = sea ? vec2((along - D.x) * D.y, up) : vec2((p.x - D.x) * D.z, p.y - D.y);
    float out_ = dart(q, 1.0), thin = max(fwidth(out_), 1e-5);          // (in a loop with "continue" or "break" Chrome on Windows makes every fwidth 0)
    if (D.w > 0.0 && (!sea || band > 2.5) && abs(q.x) < 0.8 && abs(q.y) < 0.4) c = mix(c, #efeadf, 0.78 * D.w * soft(0.6, -0.6, out_ / thin));      // (a little of the rock shows through)
  }
  return c;
}
`;
// The cut face, 6: the thinned edges of the continent, the bare mantle and the first lava on it (t 1.12 on; the shape of it all: 11-margin.js, needs MARGIN and CUTROCKS before it).
const CUTMARGIN = `
// Everything that lies on the flat fault: blocks of old crust with the old beds on their backs, sand between them that came while they slid. c, relief: what is painted so far.
// u: along the margin, h: height over the line of the sea floor, high: where the sand ends above, px: size of a pixel, clear: where something younger lies already.
void onFault(inout vec3 c, inout float relief, float side, float u, float h, float high, float px, float z, float grit, vec4 a, vec4 b, float other, float clear) {
  float fault = detach(side, u), over = h - fault, crack = 0.0, in_ = 0.0, down = 0.0, low = fault; int which = 0, first = side < 0.0 ? 0 : 5;
  float steep = (detach(side, u + 0.01) - fault) * 100.0, wide = px * sqrt(1.0 + steep * steep);
  vec2 at = vec2(0.0);
  for (int i = first; i < first + 5; i++) {
    vec4 B = BLOCKS[i], T = TOPS[i]; float up = stands(i, z), y = mix(T.w, T.y, up), back = (y - T.x) / (B.y - B.x), front = (T.z - y) / (B.z - B.y);
    if (u > B.y - 0.03 && u < B.w + 0.0) low = fault;
    if (u < B.x - 0.02 || u > B.z + 0.02) continue;
    float n = 1.0 / sqrt(1.0 + back * back), m = 1.0 / sqrt(1.0 + front * front), top = (y + back * (u - B.y) - h) * n, face = (y + front * (u - B.y) - h) * m;          // how deep under its old top, and behind the fault in front of it
    float inside = soft(-0.6, 0.6, min(top, face) / px);
    if (inside > in_) { in_ = inside; down = top; at = vec2((u - B.y) * n + (h - y) * back * n, -top); which = i; }
    crack = max(crack, soft(1.7, 0.5, abs(face) / px) * soft(-1.0, 1.0, top / px) * soft(-1.0, 1.0, over / px));
    if (u < B.y) low = max(low, y + back * (u - B.y));
  }
  float lies = soft(-0.6, 0.6, over / wide); crack = max(crack, soft(1.9, 0.5, abs(over) / wide) * soft(1.04, 0.9, u));
  // one look at the beds serves all: the old ones on the back of a block, the fan of sand behind it
  float skin = 0.062, old_ = soft(-0.6, 0.6, (skin - down) / px), part = (h - low) / max(high - low, 0.05), x = in_ > 0.5 ? 25.0 - 4.0 * down / skin : 40.0 + 5.0 * part;
  vec2 bed = beds(x); vec3 laid = bedded(bed, x * 4.0);
  vec3 sand = mix(laid, mix(#8d6c43, #cfab72, bed.x * 0.7 + 0.3 * grit) * (1.0 - 0.45 * bed.y), 0.94);
  vec3 beds_ = mix(laid * vec3(0.80, 0.74, 0.72), #cbbd9c, step(0.5, shade(floor(x) + 0.5)) * 0.35);
  float hard; vec3 rock = gneiss(at + vec2(3.7 * float(which), 0.0), 1.3, a, b, other, hard);
  vec3 lying = mix(sand, mix(rock, beds_, old_), in_); float dent = mix(0.35 + 0.5 * bed.x, hard, in_ * (1.0 - old_));
  float show = lies * max(in_, 1.0 - clear);
  c = mix(c, lying, show); relief = mix(relief, dent, show);
  c *= 1.0 - 0.75 * max(crack, 0.0) * max(in_, 1.0 - clear);
}
// The mud on it all, in its beds (see bedAt)
vec3 muddy(float m, float y, vec4 a, out float x, out vec2 bed) { x = 40.0 + bedAt(m, y) + (a.r - 0.5) * 0.35 * soft(0.0, 0.6, m); bed = beds(x); return bedded(bed, x * 4.0); }
// The land's side of it. n: distance from the edge, y: height as if the coast had not sunk since, to: from here up to the ground, young: mud that has come since
vec3 calving(vec3 c, inout float relief, float side, float n, float y, float to, float z, float grit, vec4 a, vec4 b, float young, float bed) {
  float h = y + 0.64, come = calved(), px = max(length(vec2(dFdx(y), dFdy(y))), 1e-5), here = soft(1.16, 1.08, n), plain = relief; vec3 bare = c;
  if (n > 1.2 || come < 0.01) return c;
  h += to - to / come; px /= come;
  // (the mud of the deep sea reaches up the slope, over the sand; bed: which one)
  float high = 0.67 * soft(0.05, 1.05, n), over = soft(0.0, 1.2, (h - high) / px) * soft(1.0, 0.85, n) * soft(0.95, 1.0, uAge.y); vec2 own = beds(40.0 + bed);
  c = mix(c, bedded(own, 160.0 + bed * 4.0), over); relief = mix(relief, 0.35 + 0.5 * own.x, over); young = max(young, over);
  onFault(c, relief, side, -n + stray(side, -n, z), h, high, px, z, grit, a, b, side < 0.0 ? 0.0 : uAge.y, young);
  relief = here > 0.0 ? mix(plain, relief, here) : plain; return here > 0.0 ? mix(bare, c, here) : bare;          // (nothing of it at the edge of this branch, see soon() in 33a)
}
// The sea's side: deep: how far under the bottom of the sea. down: which layer of the crust, see gneiss(), v: how far down through the stiff mantle, light: how bright that is
vec3 margin(vec3 c, inout float relief, float side, float m, float q, float y, float deep, float z, vec2 f, float down, vec4 a, vec4 b, vec4 e, float grit, float v, float light) {
  float px = max(length(vec2(dFdx(deep), dFdy(deep))), 1e-5), wide;
  if (m > ${CALM.toFixed(2)}) return c;
  vec4 open_sea = vec4(c, relief); float here = m < 0.0 ? 0.0 : soft(${(CALM - 0.04).toFixed(2)}, ${(CALM - 0.10).toFixed(2)}, m); m = max(m, 0.0);          // (nothing of it at the edge of this branch, see soon() in 33a)
  Margin k = marginAt(side, m, q, z); float u = m + stray(side, m, z), own = basement(side, u, z), h = y + own - k.base, foot = k.foot + own - k.base;          // (beside the ridge the whole column is moved a little)
  // (when the right-hand floor begins to sink, the end of its crust is pointed)
  if (side > 0.0) { float fault = detach(side, u); foot = mix(foot, min(fault, fault - (fault - foot) * soft(0.0, 0.35, m)), soft(0.0, 0.4, 2.0 * uEdge.w - uEdge.z) * step(m, ending(side))); }
  // under the fault: crust, mantle, the first lava
  float lava = soft(${(LAVA[0] - 0.02).toFixed(3)}, ${(LAVA[0] + 0.01).toFixed(3)}, u), hard, below = (foot - h) / px, up = clamp((own - h) / ${CRUSTED.toFixed(3)}, 0.0, 1.0), much = made(u);
  vec3 mantle = stiff(f, a, e, v, soft(2.2, 0.6, abs(below)) * (u > ending(side) ? max(soft(0.85, 1.0, much), soft(0.16, 0.10, q) * (1.0 - lava)) : 1.0), hard) * mix(mix(0.80, 1.0, much), 1.0, soft(0.0, 0.20, foot - h)) * light;
  vec3 lavas = basalt(up, a, e), crust = gneiss(f, down, a, b, side < 0.0 ? 0.0 : uAge.y * soft(0.0, 0.25, q), relief);
  float in_ = soft(-0.6, 0.6, below);
  // From mantle to sea floor there is no edge: melt freezes in the mantle, first as thin upright veins and small lenses, then more and more, until all of it is new rock. So the foot of the crust is uneven here,
  // pieces of the one lie in the other, and it all gets calmer out to sea
  float wild = soft(${(LAVA[0] - 0.22).toFixed(2)}, ${(LAVA[0] + 0.10).toFixed(2)}, u) * soft(0.95, 0.60, much), new_ = lava;          // new_: how much of it is new rock, not the last of the old crust
  if (wild > 0.0) {
    float cell = grain(uNoise, f, vec2(0.42, 0.84), vec2(0.15, 0.62), NOISE).a, lens = (0.43 - cell) * 0.34 + (b.r - 0.5) * 0.42, x = f.x * 8.0 + 1.5 * (b.r - 0.5) + 0.5 * sin(f.y * 7.0), i = floor(x), r = shade(i + 11.0), under = foot - h;
    float vein = (0.010 + 0.016 * r) * soft(0.10 + 0.30 * r, 0.0, under) * step(0.30, r) - abs(x - i - 0.5) / 8.0, fresh = (lens * soft(0.50, 0.0, under) + 0.05 * much - under) / (px + 0.035);
    float is = soft(-0.5, 0.5, max(fresh, vein / px)); in_ = mix(in_, in_ * (1.0 - is), wild * (1.0 - lava)); in_ = mix(in_, 1.0 - is, wild * lava); new_ = max(new_, is);
  }
  c = mix(mix(crust, lavas, new_), mantle, in_); relief = mix(mix(relief, 0.5, new_), hard, in_);
  float come = max(calved(), 0.02), roof = h + deep; onFault(c, relief, side, u, roof - (roof - h) / come, own, px / come, z, grit, a, b, side < 0.0 ? 0.0 : uAge.y * soft(0.0, 0.25, q), soft(${(LAVA[0] - 0.02).toFixed(3)}, ${(LAVA[0] + 0.01).toFixed(3)}, u));
  // the mud on it all
  float x; vec2 bed; vec3 lies_ = muddy(m, y, a, x, bed); float mud = soft(0.0, 1.2, (y - k.base) / px);
  c = mix(c, lies_, mud); relief = mix(relief, 0.35 + 0.5 * bed.x, mud);
  open_sea = here > 0.0 ? mix(open_sea, vec4(c, relief), here) : open_sea; relief = open_sea.a;          // (no seam where this ends)
  return open_sea.rgb;
}
`;
// The cut face is painted by several small programs, and not by one that can do everything: a graphics card takes many seconds to get a very long program ready,
// and may give up over it. They all find the corners of the face in the same table (V_FACE in 32).
//   F_CUT     the land until the plates meet, all but the hot mantle
//   F_THRUSTS the same from then on: the left plate, pushed up in slices. While the plates meet it comes over the picture of F_CUT
//   F_OVER    ... and what lies over that plate: the suture, the other continent, the stiff mantle
//   F_SEACUT  the sea floor and its plate
//   F_DEEP    the hot mantle under them all
//   F_MELT    chambers, sills and dikes, over the rock that is painted already
const CUTFACE = HEAD + LIGHT + SHORE + BUILT + ROCK + CUTROCKS + `
in vec4 vP, vL, vM, vO, vR, vI;          // see 32
out vec4 o;
uniform vec3 uFace;          // which way this face looks
// hot mantle: solid rock that creeps, only just glowing
float creep(vec3 p) {
  float slow = texture(uNoise, vec2(p.x * 0.05, p.y * 0.075 + uCam.w * 0.0035)).r;
  return texture(uNoise, vec2(p.x * 0.11 + slow * 0.12, p.y * 0.05 + uCam.w * 0.002)).r * 0.6 + slow * 0.4;
}
vec3 mantle(vec3 p, float slow) { return mix(#140d0b, #46302a, soft(uRift.y, -1.9, p.y)) * (0.25 + 1.4 * slow) * uView.w; }
// a place seen from where the melt is: the coast and the ridge lie elsewhere at the back of the block
vec2 heart(vec3 p) { return vec2(p.x - (p.z < 0.0 ? uMelt.w : 0.0), p.y); }           // the volcanoes
vec2 hearth(vec3 p) { return vec2(p.x - (p.z < 0.0 ? uMelt.z : 0.0), p.y); }          // the rift and the ridge
// stiff mantle: heavy olive-green rock with cracks. down: how far below the Moho, line: the thin dark line there
vec3 stiff(vec2 at, vec4 a, vec4 e, float down, float line, out float relief) {
  relief = grain(uBump, at, vec2(0.45, 0.6), vec2(0.7), BUMP).b;
  return mix(#4b4c44, #7f8073, 0.4 * a.g + 0.3 * e.g + 0.5 * (relief - 0.2)) * mix(1.0, 0.78, down) * (1.0 - 0.65 * line);
}
// It gets a little lighter past the trench (s), so that the eye can follow it on its way down: the same on the old land, the sea floor and the pointed end, or a border would show between them. deep: how far below the Moho
float sinking(float s, float deep) { return 1.0 + 0.45 * uSea.y * uSea.w * soft(-0.6, 1.4, s) * soft(0.0, 0.35, deep); }
// a volcano is built of ash and lava, with a pipe in the middle
vec3 cone(vec3 p, float n) {
  float up = p.x - uArc.x, h = p.y - vL.w, pipe = 0.020 + 0.030 * soft(0.6, 1.1, h);
  return mix(#3b3330, #7a675a, beds((h + abs(up) * 0.80) * 13.0 + n * 1.5).x) + #ff5a1c * 6.0 * uMore.z * (0.9 * soft(pipe, pipe * 0.4, abs(up)) + 0.10 * exp(-up * up / 0.012));
}
// a thin skin of soil and roots: how much of it is here, x: with roots, y: its green edge
vec2 soil(vec3 p, float e) {
  float t = vL.z - p.y, skin = 0.022 + 0.018 * (e - 0.5), g = vM.w;
  return (1.0 - soft(0.9, 0.0, -vM.y) * soft(uSea.x - 0.25, uSea.x - 0.5, vL.z)) * vec2(soft(skin, skin * 0.6, t) * (1.0 - g * 0.6) * (1.0 - uAge.z * step(0.0, vM.x) * 0.5), soft(0.010, 0.004, t) * (1.0 - g));
}
// The face is sawn and a little rough: the sun rakes over it, and there is always some light from where we stand. f: the place its patterns hang on
vec3 lamp(vec3 p, vec2 f, float relief, float grit, float deep) {
  const mat2 TURNED = mat2(0.8, 0.6, -0.6, 0.8);
  vec4 cut = grain(uBump, f, vec2(0.55), vec2(0.0), BUMP), cut2 = texture(uBump, TURNED * f * 1.9 + 0.4);
  if (jumps) cut2 = textureLod(uBump, TURNED * f * 1.9 + 0.4, fitting(vec2(1.9)));
  if (share > 0.0) cut2 = joined(cut2, textureLod(uBump, TURNED * (f + slip) * 1.9 + 0.4, fitting(vec2(1.9))), BUMP, vec2(1.9));
  vec2 k = (cut.xy - 0.5) * 0.31 + (cut2.xy - 0.5) * 0.22;
  vec3 n = normalize(uFace + vec3(uFace.z * k.x, k.y, -uFace.x * k.x)), eye = normalize(uCam.xyz - p);
  float to = max(dot(n, eye), 0.0);
  vec3 blue = mix(uSkyA.rgb, vec3(dot(uSkyA.rgb, vec3(0.30, 0.45, 0.25))), 0.45);          // (rock from inside the ground looks wrong in a very blue light)
  vec3 l = uSunC.rgb * uSun.w * 0.75 * max(dot(n, uSun.xyz), 0.0) * soft(-0.05, 0.30, dot(uFace, uSun.xyz)) + uDusk.rgb * 0.30 + vec3(0.055, 0.058, 0.066) * to
    + blue * (0.42 + 0.30 * n.y + 0.55 * to + 0.27 * max(dot(n, vec3(-0.60, 0.70, 0.40 * uFace.z)), 0.0));
  return l * mix(1.0, deep, soft(0.2, -3.6, p.y)) * (0.86 + 0.28 * soft(0.1, 0.8, cut.b * 0.6 + relief * 0.4)) * (0.84 + 0.32 * grit);
}
float lost(vec3 p) { return soft(uRift.y + 2.0, uRift.y + 0.1, p.y); }              // far down the block goes over into the dark
vec4 shown(vec3 c, vec3 p) { return give(mix(c, air(spot()), lost(p)), p); }
`;

const F_CUT = CUTFACE + CUTRIFT + MARGIN + CUTMARGIN + CUTBEDS + CUTGRANITE + CUTSIGNS + `
void main() {
  vec3 p = vP.xyz, c;
  if (p.y < uRift.y) discard;
  faults(); measure(p.xy);
  bool side = abs(uFace.z) < 0.5;
  float band = floor(vP.w + 0.5), v = vL.x / vL.y, X = vM.x, d = -vM.y, relief;
  // patterns that belong to the rock: along the layer and down through it
  float lift = X > 0.0 ? lifted(heart(p)) : 0.0;        // rock that melt has pushed up
  // When the plates meet, the blocks of the right-hand edge are pushed back up their great fault, out of the ground, where rain and ice take them away. up: how far
  float up = X > 0.0 ? 2.3 * soft(0.0, 0.62, uPlate.z) * soft(now.w + 0.15, now.w - 0.75, vR.x) : 0.0, y_ = vR.y - up, per = dFdy(vR.w), of = dFdy(vR.y);
  float sunk_ = vR.w - up * clamp(per * of / max(of * of, 1e-9), 0.0, 9.0);
  Rock k = rooted(vR.x, y_, vR.z, vO.x, vO.y); k.bed += (1.0 - k.wedge) * (sunk_ - vR.w); k.down = mix(k.down + up * (HILL + 2.0) / vO.y, p.y, X > 0.0 ? soft(0.0, 0.62, uPlate.z) : 0.0); k.from.y += up; jumps = band < 2.5 && fwidth(k.deep) > 0.0;
  vec2 f = k.from; if (band > 2.5) jumps = false;
  if (band > 2.5 || k.deep > 0.5) f = flowing(vR.x, vR.y, 0.0);
  // (in the middle the blocks of the two sides meet: until the sea comes in, the grain there goes over into one that belongs to neither)
  else if (vR.x < now.x) { slip = vec2(vR.x, vR.y - mid) - f; share = soft(0.55, 0.05, vR.x) * soft(0.12, 0.0, uEdge.w); }
  if (side) { f = vec2(vM.z, vR.y); share = 0.0; } else if (vM.z < 0.0) { f.x = -f.x; slip.x = -slip.x; }
  settle(f); hang(side ? p.zy : p.xy, f);
  vec4 a, b, e; float grit; grains(f, a, b, e, grit);

  if (band < 2.5) {
    // Beds of sand, mud and limestone, or the old crust under them?
    float laid = k.young + k.cover;
    c = gneiss(f, 1.0 + (0.13 - k.down) / 1.065 + lift, a, b, X < 0.0 ? 0.0 : uAge.y, relief);
    if (soon(laid)) {
      vec2 bed; vec3 rift = rifted(k, vR.z, grit, bed);
      // the shallow sea on the left plate leaves the six beds that end up in the mountains
      if (X < 0.0) rift = mix(rift, strata(k.bed / 6.0), uPlate.x * k.young * (1.0 - k.wedge) * soft(0.6, 1.1, d));
      c = mix(c, rift, laid); relief = mix(relief, 0.35 + 0.5 * bed.x, laid);
    }
    if (!side) c *= 1.0 - 0.75 * k.crack;
    if (!side && uEdge.w > 0.0) c = calving(c, relief, X < 0.0 ? -1.0 : 1.0, vR.x, y_ + vO.z - 0.64, vL.z - p.y, p.z, grit, a, b, k.young, sunk_);          // the last blocks of the thinned edge, see 33f
    // (the old blocks stay where they are while the other plate sinks: what is scraped off it comes to lie in front of them and over them)
    if (X > 0.0 && band < 0.5 && uGrow.w > 0.0) c = mix(c, scraped(c, vec2(p.x - uEdge.y, p.y - vI.x), grit), soft(-0.7, 0.7, ((1.0 - v) * vL.y - up) / max(fwidth(vR.y), 1e-5)));
    if (!side && X > 0.0 && uRift.z > 0.0) c = pluton(c, vec2(p.x - wander(p.z), p.y), a, b, grit, relief);
    if (band < 0.5 && p.y > vL.w - 0.03) { vec3 hill = cone(p, a.r); c = p.y > vL.w ? hill : c; }
  } else {
    c = stiff(f, a, e, v, soft(2.2, 0.6, v / max(fwidth(v), 1e-5)), relief);
    if (X < 0.0) c *= sinking(vM.y - uEdge.z, vL.x);
  }
  if (!side) c = signs(c, p, band, false, 0.0, 0.0);          // (paint is lit like the rock)
  vec2 skin = soil(p, e.r);
  o = shown(mix(mix(c, #6b5c48, skin.x), uLandA.rgb, skin.y) * lamp(p, f, relief, grit, 0.60), p);
}`;

// The mountain belt: which piece of it is this, and where did its rock come from? Each program paints its own side of the seam between the plates and leaves the other alone.
const BELTFACE = CUTFACE + CUTBEDS + CUTGRANITE + CUTBELT;
const F_THRUSTS = BELTFACE + CUTRIFT + MARGIN + CUTMARGIN + CUTTHRUSTS + CUTSIGNS + `
void main() {
  vec3 p = vP.xyz; bool right = vM.x > 0.0;
  Seam e_ = seam(p, right ? -vM.y : vM.y - uEdge.z);
  if (p.y < uRift.y || e_.off > 0.0 || e_.u > LEFT) discard;
  faults(); measure(p.xy);
  float line = 0.9 * drawn_(e_.off, e_.up, 1.7) * soft(3.3, 2.6, e_.x) * (right ? 1.0 : uPlate.z), relief;
  Carried m = carried(vec2(e_.u, p.y - vI.y), p.z, line);
  vec2 q = m.from + vec2(-1.9, highOf(m.from)); Rock old; float was_ = q.y; bool edge = uPush[3] < 1.05 && m.from.x > LEFT - 1.2;
  bool side = abs(uFace.z) < 0.5; float down = q.y, deep = 0.0; vec2 f = q;
  if (uPush[3] < 1.05 && m.from.x > 0.2) {          // (the old blocks and beds are there until they are crushed too; then all is one piece)
    float warm = mix(1.0, heat(), soft(0.2, 1.0, m.from.x)); old = early(q + vec2(1.9, 0.0)); down = mix(old.down, down, warm); deep = old.deep;
    if (deep > 0.5) { f = flowing(LEFT - m.from.x, q.y, heat()); f.x = -f.x; slip.x = -slip.x; }
    else { f = vec2(-old.from.x, old.from.y); slip = q - f; share = heat(); }
    settle(f);
  }
  // (the beds are folded and dragged along the thrusts; the grain of the rock only goes with its slice, or it would be combed out like hair)
  f += m.calm + vec2(-1.9, highOf(m.calm)) - q; if (side) { f = vec2(p.z, q.y); share = 0.0; }
  jumps = true; hang(side ? p.zy : p.xy, f);
  vec4 a, b, e; float grit; grains(f, a, b, e, grit);
  vec3 c = homeland(m.from, m.slice, old, f, 1.0 + (0.13 - down) / 1.065, a, b, grit, relief);
  if (edge) c = mix(calving(c, relief, -1.0, LEFT - m.from.x, was_, 0.0, p.z, grit, a, b, old.young, bedOn(LEFT - m.from.x, was_ + 0.64)), c, heat());          // (and the last blocks of the thinned edge, see 33f)
  c *= 1.0 - 0.80 * line;
  if (!side) c = signs(c, p, 0.0, false, 0.0, 0.0);
  vec2 skin = soil(p, e.r);
  o = shown(mix(mix(c, #6b5c48, skin.x), uLandA.rgb, skin.y) * lamp(p, f, relief, grit, 0.60), p) * soft(0.0, 0.1, uPlate.y);
}`;

const F_OVER = BELTFACE + CUTRIFT + CUTOVER + CUTSIGNS + `
void main() {
  vec3 p = vP.xyz; bool side = abs(uFace.z) < 0.5, right = vM.x > 0.0;
  float band = floor(vP.w + 0.5), v = vL.x / vL.y, d = -vM.y, s = vM.y - uEdge.z, rise = soft(0.0, 0.1, uPlate.y), relief = 0.5, line = 0.0, deep = -1.0;      // s: past the trench, along the left plate, deep: how far below the Moho
  bool whole = !right && band > 2.5;          // the stiff mantle of the left plate goes down whole
  Seam e_ = seam(p, right ? d : s);
  if (p.y < uRift.y || !whole && e_.off <= 0.0 && e_.u <= LEFT) discard;
  measure(p.xy);
  vec2 q; bool torn = false; float slice = 0.0;
  if (whole) { faults(); q = flowing(vR.x, vR.y, 0.0); q.x = -q.x; slip.x = -slip.x; deep = 1.3 * v; }
  else {
    // over the seam: what is left of the ocean, then the other continent
    float wide = 0.86 * pow(ramp(-2.0, 1.7, p.y), 1.25);
    line = 0.9 * max(drawn_(e_.off, e_.up, 1.7) * soft(3.3, 2.6, e_.x), 0.6 * drawn_(e_.over, mix(vec2(0.8, 0.35), e_.up, uPlate.z), 1.4) * step(0.01, wide) * step(-0.01, e_.off));
    line *= 1.0 - soft(LEFT, LEFT + 0.3, e_.u) * soft(0.0, 0.3, uMore.w);          // (where the plate has broken off and sunk away nothing is left of the seam)
    torn = e_.off > 0.0 && e_.over > 0.0;
    float r = d - RIGHT * uForm.x - e_.stray, low = mix(-2.1, mix(-2.83 + 0.11 * soft(0.0, 0.3, uMore.w) * soft(2.5, 0.5, r), -2.1, soft(3.2, 7.0, r)), uPlate.z), y = p.y - sagged(r), h = y - backfault(r);
    if (torn) q = vec2(e_.off, p.y);
    else if (p.y < low) { deep = low - p.y; q = vec2(r, p.y); }
    else {
      line = max(line, drawn_(h, vec2((backfault(r) - backfault(r + 0.01)) * 100.0, 1.0), 1.6) * soft(2.6, 3.4, r) * soft(0.0, 0.1, uLoad.w));
      if (h > 0.0) { slice = 1.0; r -= uLoad.w; y = backfault(r) + h; }
      q = vec2(r, y); if (band < 2.5) rise = max(uPlate.z * soft(1.8, 2.6, r), soft(0.62, 0.80, uPlate.z));          // (it keeps its old blocks and beds until they have been lifted and worn away, see F_CUT)
    }
  }
  bool land = deep < 0.0 && !torn;
  vec2 f = vec2(whole ? q.x : q.x - 0.1, q.y); if (side) { f.x = p.z; share = 0.0; }
  settle(f); hang(side ? p.zy : p.xy, f);
  vec4 a, b, e; float grit; vec3 c; grains(f, a, b, e, grit);
  if (deep >= 0.0) {
    c = stiff(f, a, e, ramp(0.0, 1.3, deep), soft(2.4, 0.7, deep / max(length(stepY), 1e-5)), relief);
    if (whole) c *= sinking(s, vL.x);
  } else if (torn) c = suture(e_.off, e_.off / (e_.off + e_.over), p, b, grit);
  else {
    // In front of the mountains the old beds are still there, and a smaller basin on top of them.
    float w = max(abs(stepY.x) + abs(stepY.y), 1e-5), top = 0.10 + 0.55 * (1.0 - uLoad.x), thick = 0.02 + 0.18 * soft(0.0, 0.6, uLoad.x), k = (q.y - top + thick) / w, m = (q.y - top) / w;
    c = gneiss(f, 1.0 + (0.13 - q.y) / 1.065, a, b, 1.0, relief);
    if (k > -1.0 && slice < 0.5) c = mix(c, strata(k * w / thick), soft(-0.7, 0.7, k));
    if (m > -1.0 && slice < 0.5) c = mix(c, molasse(m * w / max(soft(7.9, 4.4, q.x), 0.08) * 13.0, f, soft(6.6, 4.8, q.x), grit), soft(-0.7, 0.7, m));
  }
  c *= 1.0 - 0.80 * line;
  if (!side && band < 2.5 && right && uRift.z > 0.0 && land) c = pluton(c, vec2(p.x - wander(p.z), p.y), a, b, grit, relief);
  if (band < 0.5 && p.y > vL.w - 0.03) { vec3 hill = cone(p, a.r); c = p.y > vL.w ? hill : c; }
  if (!side) c = signs(c, p, band, false, 0.0, 0.0);
  vec2 skin = soil(p, e.r);
  o = shown(mix(mix(c, #6b5c48, skin.x), uLandA.rgb, skin.y) * lamp(p, f, relief, grit, 0.60), p) * rise;
}`;

const F_SEACUT = CUTFACE + MARGIN + CUTMARGIN + CUTSIGNS + `
void main() {
  vec3 p = vP.xyz, c;
  if (p.y < uRift.y || uMore.w > 0.22 && abs(vM.z - 0.35) < 0.25) discard;
  float band = floor(vP.w + 0.5) - 8.0, v = vL.x / vL.y, s = vM.y - 1.0, relief;          // s: past the trench
  // (the same patterns run on across the coast, see flowing() in 33b: the land counts from its edge, and the height there is so much less, mostly 0.64)
  float side = vM.w, m = side > 0.0 && uSea.z > 0.0 ? -vM.z : max(side * -vM.z, 0.0), last = ending(side);
  float h = vR.x + vR.y, down = h;          // height over the line of the sea floor (from the top of the rock down, not from that of the mud)
  vec2 f = vec2(vM.z, h - vL.w); vec2 place = f; bool crust = band > 0.5 && band < 2.5, rock = band > 2.5; float deep = 0.0;
  if (crust && m >= 0.0 && m < ${LAVA[0].toFixed(3)}) {
    // the last of the continent's crust (past its end the same goes on: there it is bare mantle, see footOf()). The soft deep crust ends first; over it lies a last piece of the upper crust, as in rooted(), see 33b
    float flat_ = detach(side, m), top = vO.x - (HILL + 0.88) / (HILL + 2.0) * vO.y, first = detach(side, 0.0), up = (first - top) / (first + ${CRUSTED.toFixed(3)}), k = clamp(m / (0.9 * last), 0.0, 1.0);
    top = mix(flat_, footOf(side, m), mix(up, 1.0, k * sqrt(k))); rock = true; down = -0.88 - (top - h) / vO.y * (HILL + 2.0);
    if (down < -0.88) deep = 1.0;
    else f = vec2(vM.z - side * vO.z, h - vO.w);
  }
  if (!crust && band > 0.5) { down = band > 2.5 ? -1.5 : -0.5; rock = true; }
  // (where the two plates are made their grain goes over into one that belongs to the ridge)
  float young = soft(0.24, 0.0, vM.x) * soft(0.0, 0.15, m);
  if (young > 0.0) { slip = vec2(side * vM.x, h - vL.w) - f; share = young; }
  else if (deep > 0.5 || f.x != place.x) { slip = deep > 0.5 ? vec2(-side * vO.z, vL.w - vO.w) : place - f; share = 0.5 * soft(0.10, 0.0, abs(down + 0.88)); }          // (and no line between the upper and the lower crust)
  settle(f);
  jumps = fwidth(deep) > 0.0; hang(p.xy, f);
  vec4 a, b, e; float grit; grains(f, a, b, e, grit);
  float light = band > 2.5 ? sinking(s, vL.x) : 1.0;
  if (band < 0.5) {
    float x; vec2 bed; c = muddy(m, vR.x + vR.y, a, x, bed); relief = 0.35 + 0.5 * bed.x;
  } else if (band < 2.5) {
    // sea floor: lava on top, upright walls of rock that rose along the ridge below it
    c = basalt(v, a, e); relief = 0.5;
  } else {
    c = stiff(f, a, e, v, soft(2.2, 0.6, v / max(fwidth(v), 1e-5)), relief);
    c *= light;
  }
  c = margin(c, relief, side, m, vM.x, vR.x + vR.y, -vR.y, p.z, f, 1.0 + (0.13 - down) / 1.065, a, b, e, grit, band < 2.5 ? 0.0 : v, light);          // (near the land it is not yet sea floor, see 33f)
  float middle = band > 2.5 && m >= 0.0 && m < ${CALM.toFixed(2)} ? 0.5 * (vR.x + vR.y - vL.x + vL.y + 0.33) : (0.5 - v) * vL.y;          // (the arrows run on straight where the foot of the crust goes up and down)
  c = signs(c, p, band, true, middle, side > 0.0 ? vM.x : -vM.x) * lamp(p, f, relief, grit, 0.60 + 0.12 * soft(0.0, 1.5, abs(vM.z)));
  // what sinks goes soft and hot in the deep, and what has broken off is soon lost to sight
  if (s > 0.0) {
    float slow = creep(p);
    c = mix(c, mantle(p, slow), max(max(soft(-4.4, -5.9, p.y), soft(0.10, 0.42, uMore.w)), soft(uSea.z - 0.7, uSea.z - 0.05, s + (slow - 0.5) * 0.7) * soft(-1.7, -2.8, p.y) * uAge.z) * 0.85);
  }
  o = shown(c, p);
}`;

const F_DEEP = CUTFACE + CUTMELT + CUTRISING + CUTSIGNS + `
void main() {
  vec3 p = vP.xyz;
  if (p.y < uRift.y || vP.w > 7.5 && uMore.w > 0.22 && abs(vM.z - 0.35) < 0.25) discard;
  float slow = creep(p); vec3 c = mantle(p, slow); vec4 fire = vec4(0.0);
  if (abs(uFace.z) > 0.5) {
    if (uArc.y + uFire.y > 0.0) {
      vec2 at = hearth(p), grain; bool drops; float px = 0.5 * (fwidth(p.x) + fwidth(p.y));
      fire = upwelling(at, slow, px, drops, grain);
      if (drops) fire = rising(at - vec2(uFire.x, 0.0), grain, px, fire, DROPS);
      if (uMelt.y > 0.0) {
        at = heart(p); vec4 more = wedge(at, slow, px, drops, grain);
        if (drops) more = rising(at - vec2(uArc.x, 0.0), grain, px, more, 0);
        fire = fire * (1.0 - more.a) + more;
      }
    }
    c = signs(c, p, 4.0, false, 0.0, 0.0);          // (the melt lies over the paint)
  }
  o = shown(c * (1.0 - fire.a) + fire.rgb * uView.w, p);
}`;

// (what comes out hides as much of the rock behind it as its fourth number says)
const F_MELT = CUTFACE + CUTMELT + CUTPLUMBING + `
void main() {
  vec3 p = vP.xyz; vec2 f = uRidge > 0 ? hearth(p) - vec2(uFire.x, 0.0) : heart(p) - vec2(uArc.x, 0.0);
  if (p.y < uRift.y || abs(f.x) > (uRidge > 0 && uFire.w < 0.02 ? 0.45 : 1.7)) discard;
  vec4 rock, fire, e = texture(uNoise, f * 2.6 + 0.6);
  float grit = e.g * 0.5 + texture(uNoise, f * 9.0).g * 0.5;
  plumbing(f, texture(uNoise, f * vec2(0.17, -0.40)), grit, 0.5 * (fwidth(p.x) + fwidth(p.y)), rock, fire);
  // (the soil lies over it all, but the glow comes through)
  if (vP.w < 7.5) { vec2 skin = soil(p, e.r); rock *= (1.0 - skin.x) * (1.0 - skin.y); }
  float seen = (1.0 - rock.a) * (1.0 - fire.a), clear = (1.0 - lost(p)) * (1.0 - far(p));
  if (seen > 0.999) discard;
  vec3 c = rock.rgb * lamp(p, f, 0.5, grit, 0.60) * (1.0 - fire.a) + fire.rgb * uView.w;
  o = vec4(min(c * clear + air(spot()) * (1.0 - clear) * (1.0 - seen), 12.0), 1.0 - seen);
}`;
/* ── The sea: its surface, and the clear pane where the block is cut ── */
const V_WATER = HEAD + PLACE + QUADS + `
out vec3 vW;
void main() {
  int i, row; float v; corner(i, row, v);
  float z = mix(FRONT, BACK, (float(row) + v) / float(uPart.w));
  vW = vec3(mix(uEdge.x - 3.4, uEdge.y + 3.4, float(i)) + wave(z), uSea.x, z);
  gl_Position = uVP * vec4(vW, 1.0);
}`;
const F_WATER = HEAD + LIGHT + `
in vec3 vW;
out vec4 o;
void main() {
  vec3 v = uCam.xyz - vW; float dist = length(v); v /= dist;
  float s = uCam.w;
  // ripples of three sizes, each turned its own way; from afar only their spread is left, and it makes the path of light on the water wide
  vec2 w = vW.xz, w2 = mat2(0.82, 0.57, -0.57, 0.82) * w, w3 = mat2(0.31, -0.95, 0.95, 0.31) * w;
  vec2 a = texture(uWave, w * 0.83 + s * vec2(0.0060, 0.0034)).xy, b = texture(uWave, w2 * 1.97 - s * vec2(0.0100, 0.0062)).xy, c = texture(uWave, w3 * 5.30 + s * vec2(0.020, -0.013)).xy;
  // the wind draws smooth and rough fields on the sea
  float calm = 0.35 + 0.9 * soft(0.3, 0.7, texture(uNoise, w * 0.075 + uMistB.xy).r * 0.6 + texture(uNoise, w2 * vec2(0.05, 0.16) + 0.4).g * 0.4);
  vec2 e = ((a - 0.5) * 0.40 + (b - 0.5) * 0.45 + (c - 0.5) * 0.45) * 0.20 * calm;
  vec3 n = normalize(vec3(-e.x, 1.0, -e.y)), r = reflect(-v, n);
  r.y = abs(r.y) + 0.02;
  float f = 0.02 + 0.98 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0) * 0.72;
  vec3 h = normalize(uSun.xyz + v); float k = max(dot(n, h), 0.1), wide = 0.030 * calm, k2 = k * k;
  float glint = exp((k2 - 1.0) / (k2 * wide)) / (3.14 * wide * k2 * k2) * 0.022;
  float lit = sunlit(vW, vec3(0.0, 1.0, 0.0)) * clouds(vW);
  vec3 top = heaven(r) * f + uSunC.rgb * lit * glint * (0.02 + 0.98 * pow(1.0 - clamp(dot(v, h), 0.0, 1.0), 5.0)) * 9.0 * soft(0.0, 0.06, uSun.y);
  float away_ = far(vW);
  o = vec4(mix(top, air(spot()) * f, away_), f);
}`;

const V_PANE = HEAD + PLACE + QUADS + `
// uPart: 0, 1 left and right land, 2, 3 left and right sea floor | 0 front, 1 back | quads across | last row
out vec3 vW; out float vD;
void main() {
  int i, row; float v; corner(i, row, v);
  bool front = uPart.y == 0;
  float z = front ? FRONT : BACK; vec3 at;
  if (uPart.x > 1) {
    Sea p = sea(float(i) / float(uPart.z), float(uPart.x - 2), z, front ? uSize.y - 1.0 : 0.0); at = p.at;
    if (p.s > 0.0) at = vec3(uEdge.y + slab(0.0).x + wave(z), tall(vec2(uSeam + 1, front ? uSize.y - 1.0 : 0.0)), z);
  } else {
    vec4 c = texelFetch(uGrid, ivec2(i, uPart.x), 0), r = texelFetch(uGrid, ivec2(front ? 0 : uPart.w, 2), 0);
    float side = uPart.x == 1 ? 1.0 : -1.0;
    at = vec3(plateX(side, away(side, abs(c.x)), z, r.y), tall(vec2(c.y + float(uPart.x), r.y)), z);
  }
  float low = min(at.y, uSea.x);
  vD = v > 0.5 ? uSea.x - low : 0.0; at.y = v > 0.5 ? low - (at.y < uSea.x ? 0.004 : 0.0) : uSea.x;
  vW = at;
  gl_Position = uVP * vec4(at, 1.0);
}`;
const F_PANE = HEAD + LIGHT + `
in vec3 vW; in float vD;
uniform float uFar;          // 1: the far side of the sea, seen through all of its water
out vec4 o;
void main() {
  if (uFar > 0.5) {
    vec3 c = mix(#1d5a6e, #0c2f44, soft(0.0, 0.8, uSea.x - vW.y)) * (uSkyA.rgb * 0.75 + uSunC.rgb * uSun.w * max(uSun.y, 0.0) * 0.16);
    o = vec4(mix(c, air(spot()), far(vW)), 1.0); return;
  }
  float y = uSea.x - vW.y, n = texture(uNoise, vec2(vW.x * 0.16 + uCam.w * 0.002, y * 0.5)).r;
  vec3 c = mix(#5fa0a8, #0d3145, soft(0.0, 0.95, y + (n - 0.5) * 0.25)) * (uSkyA.rgb * 1.15 + uSunC.rgb * uSun.w * 0.13);
  // light that falls in from above, in slanting beams
  float beam = texture(uNoise, vec2((vW.x + y * uSun.x / max(uSun.y, 0.25)) * 0.55 + uCam.w * 0.004, 0.3)).g;
  c *= 1.0 + 0.7 * (beam - 0.5) * exp(-y * 2.4) * uSun.w;
  float rim = soft(2.4, 0.8, y / max(fwidth(y), 1e-5));
  c += #cfe6ea * rim * 0.45 * uSkyA.rgb;
  float a = 0.50 + 0.18 * soft(0.0, 0.8, y) + 0.25 * rim;
  o = vec4(mix(c, air(spot()), far(vW)) * a, a);
}`;


/* ── Volcanic islands: sheets that lie on the sea floor and ride, bend and sink with it (NOTES-islands.md) ── */
const ISLE = `
uniform vec4 uIsle[6];       // see isle()
// under water the flanks run out much wider than on the map (their shore is at 0.3 or so), gentle as those of real islands
float wide(vec2 e) { return 1.0 + 1.15 * max(length(e) - 0.28, 0.0); }
float map_(vec2 e) { vec4 k = uIsle[1]; return heap(mat2(k.y, k.z, -k.z, k.y) * e, int(k.w)) * 1.3048 * uIsle[2].x; }
// how high it stands on a floor this deep; h is 1 at the shore
float built(vec2 e, float deep, float h) {
  float u = clamp(1.0 - h, 0.0, 1.0);
  return deep * (1.0 - u * mix(1.0, sqrt(u), 0.5)) + max(h - 1.0, 0.0) * uIsle[1].x - uIsle[0].w * soft(0.0, 1.0, h);
}
float built(vec2 e, float deep) { return built(e, deep, map_(e)); }
// welded on: a low, broad hill that lies on the land, askew, with a wandering outline and deep gullies. Its foot has gone down with the plate
float hill(vec2 e, float h) {
  vec2 u = sin(e.yx * vec2(6.1, 7.7) + uIsle[0].z * 43.0), v = sin(e * vec2(9.3, 8.1) + uIsle[0].z * 31.0); float l = length(e + 0.095 * u) / 0.80;
  return mix(h, h * h, 0.5) * max(1.0 - l, 0.0) * (1.0 + 0.6 * l) * (1.0 + 0.28 * v.x * v.y) * 0.165 * uIsle[1].x * (1.0 - 0.3 * e.x);
}
// where on its map a corner is laid, X and Z from its middle; squeezed as it is welded on
vec2 laid_(vec2 e) { return e * wide(e) * uIsle[0].z * (1.0 + uIsle[3].x * vec2(-0.25, 0.20)); }
// the column and row of the shape texture there, when it lies on the land
vec2 under_(vec2 p) { vec4 c = uIsle[4], r = uIsle[5]; return vec2(max(c.x + p.x * (c.y + p.x * c.z), float(uSeam + 1)), clamp(r.x + p.y * (r.y + p.y * r.z), 0.0, uSize.y - 1.001)); }
`;
const V_ISLE = HEAD + PLACE + ISLE + `
uniform ivec4 uPart;
centroid out vec3 vW; centroid out vec4 vE;
void main() {
  vec2 e = vec2(gl_VertexID % uPart.x, gl_VertexID / uPart.x) / float(uPart.x - 1) * 2.0 - 1.0; e *= 0.45 + 0.55 * abs(e);
  vec2 p = laid_(e); float on = uIsle[3].x, coast = on > 0.0 ? tall(under_(p)) : 0.0, land = clamp(coast, -0.10, 0.12 - 0.10 * max(e.x, 0.0));          // (where the coast behind it is higher it stands before that)
  p += uIsle[0].xy;
  float s = p.x - uEdge.z, q = abs(p.x - uEdge.w - uForm.w * offs(p.y)), deep = -floorY(q, -9.0), m = map_(e), h = built(e, deep, m);
  vec4 c = mix(vec4(s < -BEND ? vec3(s, 0.0, 0.0) : slab(s), floorY(q, s)), vec4(s, 0.0, 0.1, -deep), uIsle[2].y);
  vW = vec3(uEdge.y + c.x + wave(p.y) + h * sin(c.z), c.w + c.y + h * cos(c.z), p.y);
  if (on > 0.0) vW = mix(vW, vec3(uEdge.y + s + slab(0.0).x * uSea.w + wave(p.y) * (1.0 - soft(0.0, 7.0, s)), land + hill(e, m) - uIsle[3].y, p.y), on);
  vE = vec4(e, deep, vW.y - coast);
  gl_Position = uVP * vec4(vW, 1.0);
}`;
const F_ISLE = HEAD + PLACE + LIGHT + WET + ISLE + `
centroid in vec3 vW; centroid in vec4 vE;
out vec4 o;
void main() {
  vec2 e = vE.xy, p = (e + uIsle[1].w) * uIsle[0].z, d = vec2(max(0.6 * max(length(dFdx(e)), length(dFdy(e))), 0.012), 0.0);
  float green = uIsle[2].z, on = uIsle[3].x, deep = vE.z, h = built(e, deep), wet = uSea.x - vW.y, dim = soft(0.05, 0.40, wet), high = max(uSun.y, 0.0), w = 0.004 + 0.6 * fwidth(wet);
  vec4 r = vec4(built(e - d, deep), built(e + d, deep), built(e - d.yx, deep), built(e + d.yx, deep)); vec2 slope = vec2(0.0);
  if (on > 0.0) {
    r = mix(r, vec4(hill(e - d, map_(e - d)), hill(e + d, map_(e + d)), hill(e - d.yx, map_(e - d.yx)), hill(e + d.yx, map_(e + d.yx))), on);
    slope = textureLod(uSkin, (under_(laid_(e)) + 0.5) / uSize.xy, 0.0).xy * 2.0 - 1.0; slope *= on / (1.0 - min(abs(slope), 0.98));          // that of the land it lies on
  }
  vec4 a = texture(uNoise, p * 0.9), b = texture(uNoise, p * 3.7);
  // Out at sea its flank fades into the water on its way down, so that no edge shows where the sheet ends. Near the trench other things lie behind it, and it fades into them;
  // welded on it runs out over the sand of the coast, torn at the edge
  float there = mix(soft(0.55, 0.22, wet), soft(0.30, 0.0, wet), uIsle[2].w); there = mix(there, soft(0.010, 0.045, vE.w + 0.07 * (b.g - 0.5) + 0.05 * (a.g - 0.5)) * soft(0.10, 0.0, wet), on);
  if (h < 0.004 || wet > 0.55 || there < 0.02 || vW.z > 4.99) discard;          // (its lost corners reach out past the front: they would hide the water there)
  float run = 2.0 * d.x * uIsle[0].z * wide(e); vec3 n = normalize(vec3(r.x - r.y - slope.x * run, run, r.z - r.w - slope.y * run)), k = texture(uBump, p * 2.3).xyz - 0.5;
  h = on > 0.0 ? -wet : h - deep;
  // lava, green, sand; further down it looks like the floor. (Welded on the lava shows wherever it is steep)
  vec3 c = mix(#2c2725, #6a5a4f, 0.6 * b.g + 0.9 * k.z);
  float bare = 1.0 - n.y + 0.5 * (b.r - 0.5); c *= 1.0 + on * soft(0.06, 0.25, bare) * (0.9 * k.z + 0.8 * (b.g - 0.5) - 0.12);
  c = mix(c, mix(uWood.rgb, uLandA.rgb, 0.3 + 0.5 * b.r) * (0.75 + 0.5 * b.g), soft(mix(0.55, 0.20, on), mix(0.30, 0.02, on), bare) * soft(-0.05, 0.30, green - 0.6 * a.g));
  c = mix(c, mix(#6b5d49, #a8966f, b.g), on * 0.6 * soft(0.075, 0.015, vE.w + 0.10 * (b.g - 0.5) + 0.06 * (a.g - 0.5)));          // stones and sand at its foot
  c = mix(c, mix(#5e544a, #bfae88, green), soft(0.016, 0.004, h + 0.03 * (b.g - 0.5)));
  c = mix(c, mix(#75826a, #64767e * (0.7 + 0.6 * b.g) * mix(1.0, 0.86, soft(0.10, 0.45, wet)), soft(0.02, 0.12, wet)), soft(0.002, 0.012, wet));
  n = normalize(mix(n + (0.45 + 0.5 * on) * k.xzy * vec3(1.0, 0.0, 1.0), vec3(0.0, 1.0, 0.0), dim));
  float lit = softened(sunlit(vW, n), wet) * clouds(vW);
  c *= uSunC.rgb * lit * mix(max(dot(n, uSun.xyz), 0.0), high, soft(0.0, 0.15, wet)) + dome(n);
  if (wet > 0.0) c = drowned(c, mix(min(wet * 3.4 + 0.06, max(wet, deep + 0.04)), wet, 0.35 * uIsle[2].w), lit * high, vW.xz);
  // surf
  c = mix(c, #e8efee * (dome(n) + uSunC.rgb * lit * high), soft(w, 0.0, abs(wet - 0.003)) * min(0.008 / w, 1.0) * (0.5 + 0.2 * sin(uCam.w * 0.6 + 9.0 * a.r)));
  o = give(c, vW) * there;
}`;
/* ── Small things: spruces, houses, and all that stands round them ── */
const V_SMALL = HEAD + CAST + `
layout(location = 0) in vec4 aP;   // from the foot: x, y, z; skirt of branches and way up it
layout(location = 1) in vec4 aT;   // foot, size
flat out vec3 vC; out vec3 vW, vN; out vec4 vB;
void main() {
  vB = aP;
  float r = fract(aT.x * 57.1 + aT.z * 31.7), a = r * 6.283, size = aT.w * uRift.w * soft(0.0, 0.25, uRift.w * 1.25 - r); vec3 q = aP.xyz;
  q.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz;
  vN = vec3(q.x, 0.30, q.z); vC = mix(#1b281c, #3a452a, fract(r * 7.3)); vW = aT.xyz + q * size;
  gl_Position = size <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : toView(vW);
}`;
const F_SMALL = HEAD + LIGHT + `
flat in vec3 vC; in vec3 vW, vN; in vec4 vB;
out vec4 o;
void main() {
  // the rim of every skirt is frayed into branches; light reaches their tips, the wood behind lies in the dark
  float up = fract(vB.w), skirt = floor(vB.w), px = fwidth(vB.w), twig = abs(fract(atan(vB.z, vB.x) * (1.75 - 0.16 * skirt) + skirt * 0.37 + vC.g * 40.0) - 0.5) * 2.0;
  if (up < 0.46 * twig * soft(0.30, 0.10, px)) discard;
  vec3 n = normalize(vN), c = vC * mix(1.25 - 0.45 * twig * soft(0.30, 0.10, px), 0.30, soft(0.20, 0.72, up) * step(skirt, 3.5)) * (0.62 + 0.38 * vB.y);
  o = give(c * (uSunC.rgb * (0.25 + 0.75 * max(dot(n, uSun.xyz), 0.0)) * sunlit(vW, vec3(0.0, 1.0, 0.0)) * clouds(vW) + dome(n) + uDusk.rgb * 0.3), vW);
}`;

// The models from Blender, in metres (see homes, 52).
const V_HOME = HEAD + CAST + `
layout(location = 0) in vec3 aP;   // a corner: along the house, up, out to its front
layout(location = 1) in vec3 aN;   // the way its face looks
layout(location = 2) in vec4 aC;   // colour; what it is made of (and the number of a window), 16 more: painted as the single house is
layout(location = 3) in vec4 aT;   // where the house stands, how large a metre is
layout(location = 4) in vec4 aI;   // its paint; its turn, 8 more for every step of light in it
flat out vec4 vC; flat out float vLit; out vec3 vW, vN, vU;      // (vU: along the face, up the face, over the ground)
void main() {
  vLit = floor(aI.w / 8.0); float a = aI.w - vLit * 8.0, f = length(aN.xz); mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a));
  vec2 h = f > 0.1 ? vec2(aN.z, -aN.x) / f : vec2(1.0, 0.0); vU = vec3(dot(aP.xz, h), aN.y * (aP.x * h.y - aP.z * h.x) + aP.y * f, aP.y);
  vC = aC.w < 16.0 ? aC : vec4(aI.rgb, aC.w - 16.0);
  vec3 q = aP; q.xz = turn * q.xz; vN = aN; vN.xz = turn * vN.xz; vW = aT.xyz + q * aT.w * uRift.w;
  gl_Position = toView(vW);
}`;
const F_HOME = HEAD + LIGHT + `
flat in vec4 vC; flat in float vLit; in vec3 vW, vN, vU;
out vec4 o;
// lines every w metres along x: 1 in the middle of one. They go where a point of the screen (px) reaches too far to show them
float seam(float x, float px, float w, float thick) { float p = px / w; return soft(1.0 - thick - 2.0 * p, 1.0, abs(fract(x / w) - 0.5) * 2.0) * soft(0.55, 0.2, p); }
void main() {
  float x = vU.x, y = vU.y, a = fwidth(x), b = fwidth(y), row = floor(y / 0.66), thin = soft(0.5, 0.15, max(a, b)), sky = 0.66 + 0.34 * soft(-0.3, 2.6, vU.z);      // (little sky at the foot of a wall)
  vec3 c = vC.rgb, v = normalize(uCam.xyz - vW), n = normalize(vN), own = vec3(0.0); vec4 u = texture(uNoise, vec2(x, y) * 0.05 + vW.xz * 3.0); int is = int(vC.w);
  if (is != 8 && dot(n, v) < 0.0) n = -n;
  float to = max(dot(n, uSun.xyz), 0.0);
  switch (is) {
    case 0: if (c.b > 0.55) c *= 0.30 + 0.70 * thin; break;      // white edges would glitter from afar
    case 1: c *= 1.0 - 0.30 * seam(y, b, 0.42, 0.30); break;      // boards that lie, boards that stand, logs, slate, turf, stones
    case 2: c *= (1.0 - 0.32 * seam(x, a, 0.46, 0.22)); break;
    case 3: c *= 1.12 - 0.55 * seam(y, b, 0.46, 0.65); break;
    case 4: c *= (1.0 - 0.30 * max(seam(y, b, 0.66, 0.16), seam(x + 0.35 * row, a, 0.7, 0.14))) * (0.85 + 0.30 * u.g); break;
    case 5: c *= mix(vec3(0.62, 0.66, 0.55), vec3(1.36, 1.22, 0.98), u.g); break;
    case 6: c *= 0.44 + 0.40 * soft(0.0, 0.6, u.a); break;
    case 7:      // glass: the sky in it, and light in some of the rooms
      own = mix(heaven(reflect(-v, n)) * (0.10 + 0.9 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0)), #ffa851 * 0.16, step(fract(vC.w), vLit * 0.6 - 0.04) * 0.35); break;
    case 8:      // leaves, with holes at the rim
      if (abs(dot(n, v)) < 0.55 * u.a * u.g + 0.05) discard;
      c *= 0.55 + 0.9 * u.g * (0.5 + 0.5 * soft(1.0, 7.0, vU.z)); to = 0.25 + 0.75 * to; sky = 1.0; break;
    case 9: c *= 0.60 + 0.45 * u.g; break;      // hay, tin
    case 10: c *= 1.0 + 0.22 * seam(x, a, 0.95, 0.16) - 0.10 * u.g;
  }
  o = give(c * (uSunC.rgb * to * sunlit(vW, n) * clouds(vW) + dome(n) * sky + uDusk.rgb * 0.3) + own, vW);
}`;
const V_PUFF = HEAD + QUADS + `
// uPart: puffs in each column of smoke
uniform vec4 uAt;            // a crater out at sea, and how much it smokes
out vec2 vU; out vec4 vK; out vec3 vW;
void main() {
  int k = gl_VertexID % 6, n = gl_VertexID / 6, who = n / uPart.x;
  vec2 u = vec2(k == 1 || k == 2 || k == 4 ? 1.0 : -1.0, k == 2 || k == 4 || k == 5 ? 1.0 : -1.0);
  vec4 c = uCone[who], tip = uTip[who]; float low = tall(tip.xy); if (uAt.w > 0.0) { c = vec4(uAt.xz, 0.22, 0.0); low = uAt.y; tip.w = uAt.w; }
  float burst = max(tip.w - 1.0, 0.0), r = fract(sin(float(n) * 12.9898) * 43758.5453), life = fract((float(n % uPart.x) + r * 0.6) / float(uPart.x) + uCam.w * 0.022 + float(who) * 0.37), big = c.z;
  vec3 at = vec3(c.x, low + 1.05 * pow(life, 0.75) * (0.55 + 0.5 * big + 0.6 * burst), c.y);
  at.x += 0.95 * life * life + 0.10 * life * sin(r * 40.0 + life * 5.0);
  at.z += -0.30 * life + 0.10 * life * sin(r * 90.0 + life * 4.0);
  float size = (0.035 + 0.36 * life) * (0.4 + 0.65 * big + 0.5 * burst);
  vec4 q = uVP * vec4(at, 1.0);
  q.xy += u * size * uLens.xy;
  vU = u; vW = at + (uAside.xyz * u.x + uAbove.xyz * u.y) * size;
  vK = vec4(step(0.001, big) * tip.w * soft(0.0, 0.05, life) * soft(1.0, 0.25, life), life, r, burst);
  gl_Position = vK.x <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : q;
}`;
const F_PUFF = HEAD + LIGHT + `
in vec2 vU; in vec4 vK; in vec3 vW;
out vec4 o;
void main() {
  float r = length(vU);
  vec4 k = texture(uNoise, vU * 0.13 + vK.z * 7.0 + vK.y * 0.12);
  float a = soft(1.0, 0.10, r + (k.r - 0.5) * 1.1 + (k.g - 0.5) * 0.35) * min(0.42 * vK.x, 0.9);
  if (a < 0.003) discard;
  // a round ball of smoke, lit from the side of the sun
  vec3 n = normalize(uAside.xyz * vU.x + uAbove.xyz * vU.y - uAhead.xyz * sqrt(max(1.0 - r * r, 0.0)) + (k.r - 0.5) * 0.8);
  vec3 c = mix(mix(#8b837e, #5c5757, k.g), #a89a8c, min(0.5 * vK.w, 0.7)) * (uSunC.rgb * uSun.w * (0.30 + 0.55 * max(dot(n, uSun.xyz) * 0.6 + 0.4, 0.0)) + uSkyA.rgb * (0.7 + 0.3 * n.y) + uDusk.rgb * 0.5);
  c += #ff5a1c * 1.6 * soft(0.20, 0.0, vK.y);
  o = vec4(mix(c, air(spot()), far(vW)) * a, a);
}`;

/* ── The air ── */
const F_SKY = HEAD + LIGHT + `
in vec2 vN;
out vec4 o;
void main() {
  o = vec4(air(spot()), 1.0);
}`;

// Mist, at half size: along every line of sight, brighter towards the sun, dark where a ridge stands in the way.
const F_HAZE = HEAD + LIGHT + `
uniform sampler2D uDepth;
uniform int uSteps;
out vec4 o;
float thick(vec3 p) {
  vec2 w = p.xz * uMistB.z;
  float n = textureLod(uNoise, w + uMistB.xy, 0.0).r * 0.54 + textureLod(uNoise, w * 2.3 - uMistB.yx * 1.6, 0.0).r * 0.30 + textureLod(uNoise, w * 6.1 + p.y * 0.35 + uMistB.xy * 3.0, 0.0).r * 0.16, top = uMistA.x + (n - 0.5) * uMistA.y;
  float side = min(min(p.x - uFog.z, uFog.w - p.x), min(p.z + 10.0, 5.0 - p.z)), bank = 0.0;
  // clouds that hang on the high mountains
  if (uGrow.x > 0.5 && p.y > 0.9) {
    // (they change faster upwards than sideways, so they lie in sheets)
    float k = textureLod(uNoise, p.xz * 0.13 + p.y * vec2(0.42, -0.33) + uMistB.xy * 1.7 + 0.21, 0.0).r * 0.52 + textureLod(uNoise, p.xz * 0.38 + p.y * vec2(-0.92, 0.78) - uMistB.xy * 2.0, 0.0).r * 0.30 + textureLod(uNoise, p.xz * 1.05 + p.y * vec2(1.9, 1.6) + uMistB.yx * 4.0, 0.0).r * 0.18;
    bank = 0.75 * (2.0 * uGrow.x - 1.0) * soft(0.50, 0.74, k - 0.22 * abs(p.y - 1.45)) * soft(6.5, 3.0, abs(p.x)) * soft(1.0, 1.4, p.y) * soft(2.1, 1.6, p.y);
  }
  return (soft(top, top - uMistA.z, p.y) * soft(0.36, 0.66, n) * uMist.w + bank + uDusk.w * exp(-max(p.y, 0.0) * 1.25)) * soft(-0.05, 1.3, side) * soft(max(-0.9, uSea.x - 0.05), max(-0.1, uSea.x + 0.02), p.y);          // (none under water)
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy) * 2;
  vec2 n = (vec2(at) + 1.0) * uView.xy - 1.0;
  vec3 ray = uAhead.xyz + uAside.xyz * (n.x - uLens.z) / uLens.x + uAbove.xyz * (n.y - uLens.w) / uLens.y;
  float z = texelFetch(uDepth, at, 0).r, end = uAbove.w / (uAside.w - (z * 2.0 - 1.0));
  if (z > 0.99999) end = 1e4;
  // from where the line of sight goes into the air over the block to where it leaves it or meets the ground
  vec3 lo = (vec3(uFog.z, -0.9, -10.0) - uCam.xyz) / ray, hi = (vec3(uFog.w, 2.1, 5.0) - uCam.xyz) / ray;
  vec3 near = min(lo, hi), away_ = max(lo, hi);
  float a = max(max(near.x, max(near.y, near.z)), 0.02), b = min(min(away_.x, min(away_.y, away_.z)), end), clear = 1.0;
  vec3 sum = vec3(0.0);
  if (b > a) {
    float dt = (b - a) / float(uSteps), len = length(ray), to = max(dot(ray, uSun.xyz) / len, 0.0), g = grain();
    vec3 glow = uSunC.rgb * (0.11 + 0.55 * pow(to, 5.0) + 0.9 * pow(to, 24.0)), dim = uSkyA.rgb * 1.35 + uDusk.rgb * 0.25;
    for (int i = 0; i < uSteps; i++) {
      vec3 p = uCam.xyz + ray * (a + dt * (float(i) + g));
      float k = 1.0 - exp(-thick(p) * dt * len);
      if (k < 0.0004) continue;
      vec3 q = inShade(1, p); float l = mix(1.0, tap(q, 1.0, vec2(0.0)), inside(q));
      sum += clear * k * (glow * l + dim) * uMist.rgb;
      clear *= 1.0 - k;
    }
  }
  o = vec4(sum, clear);
}`;
// Smooths the mist, but not across the edge of a ridge.
const F_SOFTEN = HEAD + `
uniform sampler2D uHaze, uDepth;
uniform vec2 uStep;
out vec4 o;
float deep(ivec2 i) { return uAbove.w / (uAside.w - (texelFetch(uDepth, i * 2, 0).r * 2.0 - 1.0)); }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), top = textureSize(uHaze, 0) - 1; float d = deep(at), w = 0.0; vec4 sum = vec4(0.0);
  for (int i = -3; i <= 3; i++) {
    ivec2 k = clamp(at + ivec2(uStep) * i, ivec2(0), top);
    float g = exp(-float(i * i) * 0.13) / (0.02 + abs(deep(k) - d) / d);
    sum += texelFetch(uHaze, k, 0) * g; w += g;
  }
  o = sum / w;
}`;
// While the model turns, what is finer than a pixel shows in one picture and is gone in the next. So every point is looked up in the picture before, where
// it stood then, and most of what was there is kept: the eye sees the mean of the last pictures, which is calm and still sharp.
const F_KEEP = HEAD + `
uniform sampler2D uScene, uHaze, uDepth, uPast;
uniform mat4 uWas;           // the view of the picture before
uniform float uKeep;         // how much of it is kept
out vec4 o;                  // light with the mist in it, and how far away it is
// very bright points count less, or one of them would outshine all the others
vec3 tame(vec3 c) { return c / (1.0 + uView.z * max(c.r, max(c.g, c.b))); }
vec3 wild(vec3 c) { return c / max(1.0 - uView.z * max(c.r, max(c.g, c.b)), 0.01); }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), top = textureSize(uScene, 0) - 1;
  vec2 u = gl_FragCoord.xy * uView.xy * 0.5; vec4 h = texture(uHaze, u);
  vec3 c = texelFetch(uScene, at, 0).rgb * h.a + h.rgb;
  // the nearest of this point and the four beside it, so that an edge moves with what stands in front
  float z = texelFetch(uDepth, at, 0).r, off = 1e4;
  for (int i = 0; i < 4; i++) z = min(z, texelFetch(uDepth, clamp(at + ivec2(i < 2 ? i * 2 - 1 : 0, i < 2 ? 0 : i * 2 - 5), ivec2(0), top), 0).r);
  if (z < 0.99999) {          // (the air behind the block stands still, there is nothing to do)
    // the same point in the picture before
    vec2 n = u * 2.0 - 1.0; off = uAbove.w / (uAside.w - (z * 2.0 - 1.0));
    vec4 q = uWas * vec4(uCam.xyz + off * (uAhead.xyz + uAside.xyz * (n.x - uLens.z) / uLens.x + uAbove.xyz * (n.y - uLens.w) / uLens.y), 1.0);
    vec2 was = q.xy / q.w * 0.5 + 0.5;
    // nothing is kept where something else stood then: this was hidden until now, or outside the picture
    float keep = was == clamp(was, 0.0, 1.0) ? uKeep * soft(0.08, 0.03, abs(textureLod(uPast, was, 0.0).a / q.w - 1.0)) : 0.0;
    if (keep > 0.0) {
      // Looked up through a curve over four points each way, a little sharper than it need be: this is done again and again, and would go soft otherwise.
      // (the card mixes the two in the middle; five looks do, the corners count for nothing)
      vec2 size = vec2(top + 1), p = was * size - 0.5, f = fract(p), a = -0.7 * f * (1.0 + f * (f - 2.0)), d = -0.7 * f * f * (1.0 - f), b1 = 1.0 + f * f * (1.3 * f - 2.3), b = 1.0 - a - d;
      vec2 m = (p - f + 0.5 + (b - b1) / b) / size, l = (p - f - 0.5) / size, r = (p - f + 2.5) / size;
      float wl = a.x * b.y, wr = d.x * b.y, wd = b.x * a.y, wu = b.x * d.y, wm = b.x * b.y;
      vec3 past = textureLod(uPast, m, 0.0).rgb * wm + textureLod(uPast, vec2(l.x, m.y), 0.0).rgb * wl + textureLod(uPast, vec2(r.x, m.y), 0.0).rgb * wr
        + textureLod(uPast, vec2(m.x, l.y), 0.0).rgb * wd + textureLod(uPast, vec2(m.x, r.y), 0.0).rgb * wu;
      past = tame(max(past / (wm + wl + wr + wd + wu), 0.0));
      // never far from what is around the point now, so that smoke, waves and moving shadows leave no trail
      vec3 mean = vec3(0.0), more = mean;
      for (int i = 0; i < 9; i++) { vec3 k = tame(texelFetch(uScene, clamp(at + ivec2(i % 3, i / 3) - 1, ivec2(0), top), 0).rgb * h.a + h.rgb); mean += k / 9.0; more += k * k / 9.0; }
      vec3 wide = 1.5 * sqrt(max(more - mean * mean, 0.0)) + 0.002;
      c = wild(mix(tame(c), clamp(past, mean - wide, mean + wide), keep));
    }
  }
  o = vec4(c, off);
}`;
// Bright things shine a little into what stands around them, as in a lens.
const F_SHINE = HEAD + `
uniform sampler2D uScene;
uniform vec4 uStep;          // size of a pixel of the source, first round?, strength
in vec2 vN;
out vec4 o;
void main() {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 9; i++) { vec2 k = vec2(i % 3, i / 3) - 1.0; c += texture(uScene, vN * 0.5 + 0.5 + k * uStep.xy).rgb * (2.0 - abs(k.x)) * (2.0 - abs(k.y)) / 16.0; }
  float l = max(c.r, max(c.g, c.b));
  if (uStep.z > 0.5) c = min(c * max(l - 1.3 / uView.z, 0.0) / max(l, 0.001) * 0.7, 6.0);
  o = vec4(c * uStep.w, 1.0);
}`;

// A picture with fewer points than the canvas (while something moves, see quality and rest), enlarged to it. Stretched evenly every slanting edge would show
// its steps. So every point first asks the twelve around it which way an edge goes there, and then looks along it: further along the edge than across it.
const F_ENLARGE = HEAD + `
uniform sampler2D uScene;
in vec2 vN;
out vec4 o;
vec3 look(ivec2 i) { return texelFetch(uScene, clamp(i, ivec2(0), textureSize(uScene, 0) - 1), 0).rgb; }
float grey(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
vec3 way = vec3(0.0), sum = vec3(0.0); float all = 0.0;
// what one of the four points around says: how it gets brighter to the right and upwards, and how much like an edge (and not like a line or a dot) that is
void ask(float w, float m, float l, float r, float d, float u) {
  vec2 k = vec2(r - l, u - d), most = max(abs(vec2(r, u) - m), abs(vec2(l, d) - m)) + 1e-4, e = min(abs(k) / most, 1.0);
  way += w * vec3(k, dot(e, e) * 0.5);
}
void add(vec2 off, vec2 dir, vec2 wide, float lobe, vec3 c) {
  vec2 p = vec2(dot(off, dir), dot(off, vec2(-dir.y, dir.x))) * wide;
  float d = min(dot(p, p), 4.0), w = (1.0 - d * 0.25) * (1.0 - d * 0.25) * (1.0 - lobe * d);
  sum += c * w; all += w;
}
void main() {
  vec2 p = (vN * 0.5 + 0.5) * vec2(textureSize(uScene, 0)) - 0.5, f = fract(p); ivec2 i = ivec2(floor(p));
  vec3 a = look(i + ivec2(0, -1)), b = look(i + ivec2(1, -1)), c = look(i + ivec2(-1, 0)), d = look(i), e = look(i + ivec2(1, 0)), g = look(i + ivec2(2, 0)),
    h = look(i + ivec2(-1, 1)), j = look(i + ivec2(0, 1)), k = look(i + ivec2(1, 1)), l = look(i + ivec2(2, 1)), m = look(i + ivec2(0, 2)), n = look(i + ivec2(1, 2));
  float D = grey(d), E = grey(e), J = grey(j), K = grey(k);
  ask((1.0 - f.x) * (1.0 - f.y), D, grey(c), E, grey(a), J); ask(f.x * (1.0 - f.y), E, D, grey(g), grey(b), K);
  ask((1.0 - f.x) * f.y, J, grey(h), K, D, grey(m)); ask(f.x * f.y, K, J, grey(l), E, grey(n));
  float s = length(way.xy); bool flat_ = s < 0.002; vec2 dir = flat_ ? vec2(1.0, 0.0) : way.xy / s;
  s = flat_ ? 0.0 : way.z * way.z;
  vec2 wide = vec2(1.0 + (1.0 / max(abs(dir.x), abs(dir.y)) - 1.0) * s, 1.0 - 0.5 * s); float lobe = mix(0.8, 0.55, s);
  add(vec2(0.0, -1.0) - f, dir, wide, lobe, a); add(vec2(1.0, -1.0) - f, dir, wide, lobe, b); add(vec2(-1.0, 0.0) - f, dir, wide, lobe, c); add(-f, dir, wide, lobe, d);
  add(vec2(1.0, 0.0) - f, dir, wide, lobe, e); add(vec2(2.0, 0.0) - f, dir, wide, lobe, g); add(vec2(-1.0, 1.0) - f, dir, wide, lobe, h); add(vec2(0.0, 1.0) - f, dir, wide, lobe, j);
  add(vec2(1.0, 1.0) - f, dir, wide, lobe, k); add(vec2(2.0, 1.0) - f, dir, wide, lobe, l); add(vec2(0.0, 2.0) - f, dir, wide, lobe, m); add(vec2(1.0, 2.0) - f, dir, wide, lobe, n);
  // never brighter or darker than the four around it, so no edge gets a rim
  o = vec4(clamp(sum / max(all, 1e-3), min(min(d, e), min(j, k)), max(max(d, e), max(j, k))), 1.0);
}`;

// The print: mist over the picture, then light to colour as film does it.
const F_PRINT = HEAD + LIGHT + `
uniform sampler2D uScene, uHaze, uBloom, uVeil;
in vec2 vN;
out vec4 o;
vec3 film(vec3 c) {
  c = mat3(0.842479, 0.042328, 0.042376, 0.078434, 0.878469, 0.078434, 0.079224, 0.079166, 0.879143) * c;
  c = clamp((log2(max(c, 1e-6)) + 12.47393) / 16.5, 0.0, 1.0);
  vec3 a = c * c, b = a * a;
  c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + 0.4298 * a + 0.1191 * c - 0.00232;
  c = pow(max(c, 0.0), vec3(1.16));                                               // a little more depth
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.14);                    // and colour
  return mat3(1.196879, -0.052897, -0.052972, -0.098021, 1.151903, -0.098043, -0.099030, -0.098961, 1.151074) * c;
}
void main() {
  vec2 u = vN * 0.5 + 0.5;
  vec4 h = texture(uHaze, u);
  vec3 c = texelFetch(uScene, ivec2(gl_FragCoord.xy), 0).rgb * h.a + h.rgb + texture(uBloom, u).rgb;
  c *= uView.z * (1.0 - 0.34 * soft(0.5, 1.75, length(vN * vec2(0.95, 1.0))));    // the corners a little darker
  c = clamp(film(c) + (grain() - 0.5) / 180.0, 0.0, 1.0);
  // The ground under the page's words (see veil in 80-api.js). x: how much of the picture is left over a dark ground. y and z: how firmly it is held
  // under a ceiling, so that no snow is as bright as the words. There are two of them, the second for white words only.
  vec3 v = texture(uVeil, vec2(u.x, 1.0 - u.y)).xyz;
  c = mix(vec3(8.0, 10.0, 13.0) / 255.0, c, v.x);
  c = mix(c, min(c, vec3(94.0, 94.0, 98.0) / 255.0), v.y);
  o = vec4(mix(c, min(c, vec3(112.0, 112.0, 118.0) / 255.0), v.z), 1.0);
}`;

/* ── The land from the file ── */
// Long work is cut in slices, so that the page stays awake.
const breathe = () => new Promise((go) => setTimeout(go, 0));
const tick = () => new Promise((go) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); go(); }; c.port2.postMessage(0); });          // (a timer waits four thousandths of a second or more)

async function readLand(buffer) {
  const n = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n)));
  const stream = new Blob([new Uint8Array(buffer, 4 + n)]).stream().pipeThrough(new DecompressionStream("gzip"));
  const raw = new Uint8Array(await new Response(stream).arrayBuffer()), r = { x: Float64Array.from(head.x), z: Float64Array.from(head.z), places: head.places || {}, starts: head.starts, paint: head.paint };
  let at = 0;
  for (const { name, nx, nz, bytes, scale, add } of head.layers) {
    await breathe();
    // every value was stored as its difference from what its neighbours to the left and above promise
    const size = nx * nz, v = bytes === 2 ? new Uint16Array(size) : new Uint8Array(size);
    for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
      const d = bytes === 2 ? raw[at + k] | (raw[at + size + k] << 8) : raw[at + k];
      v[k] = d + (i ? v[k - 1] : 0) + (j ? v[k - nx] : 0) - (i && j ? v[k - nx - 1] : 0);
    }
    at += size * bytes;
    r[name] = { v, nx, nz, step: (r.x.length - 1) / (nx - 1), scale: scale === undefined ? 1 : scale, add: add || 0 };
  }
  r.seam = nearest(r.x, 0);
  return r;
}
function nearest(axis, x) { let k = 0; for (let i = 1; i < axis.length; i++) if (Math.abs(axis[i] - x) < Math.abs(axis[k] - x)) k = i; return k; }
// where x lies on an axis of rising positions, in steps (3.5: halfway between the fourth and the fifth)
function seat(axis, x) {
  let a = 0, b = axis.length - 1;
  if (x <= axis[0]) return 0;
  if (x >= axis[b]) return b;
  while (b - a > 1) { const m = (a + b) >> 1; if (axis[m] <= x) a = m; else b = m; }
  return a + (x - axis[a]) / (axis[b] - axis[a]);
}
// a layer's value at a column and row of the file
function sample(l, c, r) {
  c = clamp(c / l.step, 0, l.nx - 1.001); r = clamp(r / l.step, 0, l.nz - 1.001);
  const i = c | 0, j = r | 0, a = c - i, b = r - j, k = j * l.nx + i, v = l.v;
  return ((v[k] * (1 - a) + v[k + 1] * a) * (1 - b) + (v[k + l.nx] * (1 - a) + v[k + l.nx + 1] * a) * b) * l.scale + l.add;
}
const OLD = 1.5;        // the old hills stand a little higher than in the file, or the plain looks empty
// The file's old land is a map of the continent before it was pulled apart. For every column of the finished mountains and one row:
// from which column of that map its ground came. The slope of a fault is new rock: it gets the ground at its crest.
function origins(r, z, out) {
  const n = r.x.length;
  for (const side of [-1, 1]) {
    const h = heaves(side, z), c = crests(side, z, h);
    for (let i = r.seam, k = r.seam; i >= 0 && i < n; i += side) {
      const d0 = Math.abs(r.x[i]), d = d0 + BELT[side < 0 ? 0 : 1] * smooth(0, 5, d0), m = h.reduce((s, w, j) => s - clamp(d - c[j] + w, 0, w), d);
      const x = side * (m < 8 ? m : 8 + (m - 8) * 0.72);          // (the file ends at 12)
      while (k + side > 0 && k + side < n - 1 && (r.x[k + side] - x) * side < 0) k += side;
      out[i] = clamp(k + side * (x - r.x[k]) / (r.x[k + side] - r.x[k]), 0, n - 1);
    }
  }
}
const lookNew = (r, x, z) => sample(r.new, seat(r.x, x), seat(r.z, z));

// the mean of 15 neighbours along every line of a grid
function smear(v, lines, jump, len, hop) {
  const out = new Float32Array(v.length), at = (l, i) => v[l * jump + clamp(i, 0, len - 1) * hop];
  for (let l = 0; l < lines; l++) {
    let sum = 0;
    for (let i = -8; i < 7; i++) sum += at(l, i);
    for (let i = 0; i < len; i++) { sum += at(l, i + 7) - at(l, i - 8); out[l * jump + i * hop] = sum / 15; }
  }
  return out;
}
// Final height, old height, and how far the final land rises over its surroundings, as whole numbers for the graphics card.
async function heights(r) {
  const { nx, nz, v, scale, add } = r.new, W = 1 + ((nx - 1) >> 2), D = 1 + ((nz - 1) >> 2), out = new Uint16Array(nx * nz * 4);
  let broad = new Float32Array(W * D);
  for (let k = 0; k < W * D; k++) broad[k] = v[((k / W) | 0) * 4 * nx + (k % W) * 4] * scale + add;
  for (let round = 0; round < 2; round++) broad = smear(smear(broad, D, W, W, 1), W, 1, D, W);
  broad = { v: broad, nx: W, nz: D, step: 4, scale: 1, add: 0 };
  const from = new Float32Array(nx);
  for (let j = 0, k = 0; j < nz; j++) {
    if (j % 100 === 0) await breathe();
    origins(r, r.z[j], from);
    for (let i = 0; i < nx; i++, k += 4) {
      const h = v[k >> 2] * scale + add;
      out[k] = h / 4 * 65535; out[k + 1] = sample(r.old, from[i], j) * OLD * 65535; out[k + 2] = clamp((h - sample(broad, i, j) + 4) / 8, 0, 1) * 65535;
    }
  }
  return out;
}
// What lies on the ground, four things to a texture: running water, loose ground, open sky, old lakes; then
// the kinds of rock and ground, each with a channel of its own so that borders can be soft.
const KINDS = { 1: [1, 0], 2: [2, 3], 3: [2, 3], 4: [1, 1], 5: [1, 2], 6: [1, 3], 7: [2, 0], 8: [2, 1], 9: [2, 2] };   // number in the file: texture, channel
function covers(r) {
  const n = r.rock.v.length, wide = r.rock.nx, step = r.rock.step, out = [0, 1, 2].map(() => new Uint8Array(n * 4)), first = [r.flow.v, r.loose.v, r.sky.v], from = new Float32Array(r.x.length);
  for (let i = 0; i < n; i++) {
    const k = KINDS[r.rock.v[i]], a = i % wide, j = (i / wide) | 0;
    if (a === 0) origins(r, r.z[j * step], from);
    for (let c = 0; c < 3; c++) out[0][i * 4 + c] = first[c][i];
    out[0][i * 4 + 3] = sample(r.lake, from[a * step], j * step);
    if (k) out[k[0]][i * 4 + k[1]] = 255;
  }
  // The water is there or not, cell by cell. Smoothed, so that no bank shows the steps of the grid, and lifted again, so that no brook breaks off.
  const water = out[2], tall_ = n / wide, now = new Float32Array(n), next = new Float32Array(n);
  for (let i = 0; i < n; i++) now[i] = water[i * 4 + 3];
  for (const hop of [1, wide, 1, wide]) {
    for (let i = 0; i < n; i++) { const c = hop === 1 ? i % wide : (i / wide) | 0, last = (hop === 1 ? wide : tall_) - 1; next[i] = 0.5 * now[i] + 0.25 * (now[c ? i - hop : i] + now[c < last ? i + hop : i]); }
    now.set(next);
  }
  for (let i = 0; i < n; i++) water[i * 4 + 3] = water[i * 4 + 3] && now[i] < 120 ? 240 : Math.min(255, now[i] * 1.5);          // (a brook is one cell wide)
  return out;
}

// From the distance before the collision back to the place in the finished mountains.
function finished(side, d, belt) {
  let a = 0, b = INNER;
  for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (m + BELT[side < 0 ? 0 : 1] * belt * smooth(0, 5, m) < d) a = m; else b = m; }
  return b;
}

/* ── Meshes ── */
// The corners of a grid's triangles, in strips that are kind to the card's memory.
function weave(cols, rows, step) {
  const out = new Uint32Array(((cols - 1) / step) * ((rows - 1) / step) * 6), BAND = 14 * step;
  let k = 0;
  for (let from = 0; from < cols - 1; from += BAND) for (let j = 0; j < rows - 1; j += step) for (let i = from; i < Math.min(from + BAND, cols - 1); i += step) {
    const a = j * cols + i, b = a + step, c = a + step * cols, d = c + step;
    out[k++] = a; out[k++] = b; out[k++] = c; out[k++] = b; out[k++] = d; out[k++] = c;
  }
  return out;
}

// Spruce trees where they would grow: low and gentle ground, not in the river, on fields, roads or pasture, more of them by the water.
// Closest together where the reader comes close: round the village, on the plain by the river, below the ice, at the dark nappe, then everywhere.
// Each wood: middle, width, share of the trees.
const WOODS = [[-4.6, 0, 3.0, 2.5, 0.44], [-6.8, 0.7, 2.7, 2.8, 0.28], [-2.9, -0.6, 1.8, 1.8, 0.07], [-2.8, 1.5, 2.6, 2.2, 0.09], [-2.5, -0.5, 9, 11, 0.12]];
function plant(r, [cx, cz, wx, wz, share], many) {
  const roll = dice(29 + cx * 10), out = [], rock = r.rock, [x0, z0, step, , nx, nz] = PLOT;
  // a road, a field or the river within reach of the branches?
  const open = (x, z, c, w) => {
    const i = Math.round((x - x0) / step), j = Math.round((z - z0) / step), k = (j * nx + i) * 4, at = (w / rock.step | 0) * rock.nx + (c / rock.step | 0);
    return i >= 0 && j >= 0 && i < nx && j < nz && (r.farms[k] > 45 || r.farms[k + 1] > 80) || [0, 1, rock.nx, rock.nx + 1].some((q) => (rock.v[at + q] & 14) === 2);
  };
  for (let tries = 0; tries < share * many * 40 && out.length < share * many * 4; tries++) {
    const x = cx + (roll() - 0.5) * wx, z = cz + (roll() - 0.5) * wz;
    const c = seat(r.x, x), w = seat(r.z, z), h = sample(r.new, c, w), k = rock.v[Math.round(w / rock.step) * rock.nx + Math.round(c / rock.step)];
    if (h < 0.10 || h > 0.86 || k === 1 || k === 7 || open(x, z, c, w)) continue;
    const slope = Math.hypot(lookNew(r, x + 0.03, z) - lookNew(r, x - 0.03, z), lookNew(r, x, z + 0.03) - lookNew(r, x, z - 0.03)) / 0.06;
    const clump = Math.sin(x * 5.1 + 2 * Math.sin(z * 2.3)) * Math.sin(z * 4.7 + 1.5 * Math.sin(x * 3.1));
    if (roll() < (0.55 + 0.6 * clump + 0.8 * sample(r.flow, c, w) / 255) * smooth(1.0, 0.45, slope) * smooth(0.90, 0.5, h)) out.push(x, h - 0.003, z, 0.0135 + 0.017 * roll() * roll());
  }
  return new Float32Array(out);
}
// One spruce: skirts of branches (radius, from, to, sides, which one of five). From afar three do. Fourth number of a corner: which skirt, and how far up it, 0 .. 0.98
const CLOSE = [[0.36, 0.08, 0.54, 6, 0], [0.31, 0.29, 0.76, 6, 1], [0.25, 0.52, 0.97, 5, 2], [0.18, 0.75, 1.17, 5, 3], [0.11, 0.98, 1.40, 4, 4]];
const AFAR = [[0.36, 0.08, 0.82, 4, 0], [0.27, 0.44, 1.12, 4, 2], [0.15, 0.86, 1.40, 3, 4]];
function spruce(skirts) {
  const out = [];
  skirts.forEach(([r, low, high, n, s]) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832 + low * 3, b = a + 6.2832 / n;
      out.push(Math.cos(b) * r, low, Math.sin(b) * r, s, Math.cos(a) * r, low, Math.sin(a) * r, s, 0, high, 0, s + 0.98);
    }
  });
  return new Float32Array(out);
}
/* ── The streams of lava on the volcanoes in the rift valley ──
   Found once, at the start, on the maps of the volcanoes themselves: each spills over the lowest place of the crater's rim nearby and then runs where the
   ground falls, a little to and fro, slower and broader further down, to a round tongue at the foot. STREAMS: for each of the three maps its streams, where
   on the rim they leave (angle on the map), how far out they come and how wide they are (both in foot radii).
   What comes back goes with the maps to the graphics card. For every place: the height, the height with the streams on it, how far it is from the nearest
   stream's edge (below 0: inside), and how far down that stream it lies (0 in the crater, 1 at the tongue's end). */
const STREAMS = [
  [[5.10, 0.74, 0.046], [3.40, 0.58, 0.032]],
  [[5.75, 0.82, 0.045], [1.25, 0.62, 0.032]],
  [[2.35, 0.76, 0.042], [3.90, 0.66, 0.038]],
];
async function lavaMaps(fire) {
  const { nx, nz, v, scale } = fire, W = nz, out = new Float32Array(nx * nz * 4), REACH = 0.16, cell = 2.12 / W, SOFT = [0.042, 0.113, 0.207, 0.276, 0.207, 0.113, 0.042];
  for (let k = 0; k < nx * nz; k++) { out[k * 4] = out[k * 4 + 1] = v[k] * scale; out[k * 4 + 2] = REACH; }
  for (const [m, list] of STREAMS.entries()) {
    await breathe();
    const map = new Float32Array(W * W), half = new Float32Array(W * W), low = new Float32Array(W * W);
    for (let k = 0; k < W * W; k++) map[k] = v[((k / W) | 0) * nx + m * W + k % W] * scale;
    // the slope a stream feels, without the smallest gullies
    for (const [from, to, hop] of [[map, half, 1], [half, low, W]]) for (let k = 0; k < W * W; k++) { const c = hop === 1 ? k % W : (k / W) | 0; let s = 0; for (let a = -3; a <= 3; a++) s += SOFT[a + 3] * from[k + (clamp(c + a, 0, W - 1) - c) * hop]; to[k] = s; }
    const at = (q, x, z) => {
      const c = clamp((x + 1.06) / cell - 0.5, 0, W - 1.001), r = clamp((z + 1.06) / cell - 0.5, 0, W - 1.001), i = c | 0, j = r | 0, a = c - i, b = r - j, k = j * W + i;
      return (q[k] * (1 - a) + q[k + 1] * a) * (1 - b) + (q[k + W] * (1 - a) + q[k + W + 1] * a) * b;
    };
    // they stand on a low, broad base of older lava and ash
    const base = (x, z) => { const r = Math.hypot(x, z), a = Math.atan2(z, x); return 0.12 * smooth(1.0, 0.70, r * (1.10 + 0.05 * Math.sin(3 * a + m) + 0.04 * Math.sin(5 * a + 2 * m) + 0.025 * Math.sin(11 * a))); };
    const drop = new Float32Array(W * W).fill(1e3), bed = new Float32Array(W * W);
    list.forEach(([turn_, far, wide], n) => {
      // the lowest way over the rim
      let best = 9, a0 = turn_;
      for (let a = turn_ - 0.45; a <= turn_ + 0.45; a += 0.03) { let top = 0; for (let r = 0.04; r < 0.2; r += 0.01) top = Math.max(top, at(map, r * Math.cos(a), r * Math.sin(a))); top += 0.06 * (a - turn_) ** 2; if (top < best) { best = top; a0 = a; } }
      const way = [], step = 0.010; let x = 0, z = 0, dx = Math.cos(a0), dz = Math.sin(a0), level = Math.min(best, 1) - 0.05;
      for (let i = 0; i < 260; i++) {
        const r = Math.hypot(x, z);
        if (r > far) break;
        level = Math.min(level, Math.max(at(low, x, z), base(x, z)) + 0.004); way.push([x, z, level]);
        if (r > 0.13) {
          const e = 0.02, gx = at(low, x - e, z) - at(low, x + e, z), gz = at(low, x, z - e) - at(low, x, z + e), g = Math.hypot(gx, gz) || 1, s = 0.34 * Math.sin(i * 0.115 + 2.1 * n + 1.7 * m) + 0.22 * Math.sin(i * 0.23 + 4.0 * n + m);
          dx = dx * 0.86 + 0.14 * (gx / g - 1.5 * s * gz / g) + 0.02 * x / r; dz = dz * 0.86 + 0.14 * (gz / g + 1.5 * s * gx / g) + 0.02 * z / r;
          const l = Math.hypot(dx, dz); dx /= l; dz /= l;
        }
        x += dx * step; z += dz * step;
      }
      way.forEach(([px, pz, y], i) => {
        const l = i / (way.length - 1), w = wide * (0.80 + 0.45 * smooth(0.2, 0.7, l) + 0.16 * Math.sin(i * 0.31 + n) * smooth(0.15, 0.4, l) + 0.75 * smooth(0.66, 0.92, l)), thick = 0.018 + 0.045 * smooth(0.55, 0.95, l), R = w + REACH;
        const a = Math.max(0, Math.floor((px - R + 1.06) / cell)), b = Math.min(W - 1, Math.ceil((px + R + 1.06) / cell)), c = Math.max(0, Math.floor((pz - R + 1.06) / cell)), d = Math.min(W - 1, Math.ceil((pz + R + 1.06) / cell));
        for (let j = c; j <= d; j++) for (let k = a; k <= b; k++) {
          const q = j * W + k, ex = (k + 0.5) * cell - 1.06 - px, ez = (j + 0.5) * cell - 1.06 - pz, e = Math.sqrt(ex * ex + ez * ez) - w, o = (j * nx + m * W + k) * 4;
          if (e < out[o + 2]) { out[o + 2] = e; out[o + 3] = l; }
          if (e < drop[q]) { drop[q] = e; bed[q] = y + thick; }
        }
      });
    });
    // the bed: cut through the rim, and lava heaped up on the slope, a little higher at its edges
    for (let q = 0; q < W * W; q++) {
      const o = (((q / W) | 0) * nx + m * W + q % W) * 4, b = base((q % W + 0.5) * cell - 1.06, (((q / W) | 0) + 0.5) * cell - 1.06), own = map[q] + b * (1 - Math.min(map[q] * 1.6, 1));
      out[o + 1] = drop[q] > 0.05 ? own : mix(own, Math.max(bed[q], own - 0.25), smooth(0.045, -0.006, drop[q]));
    }
  }
  return out;
}
/* ── The farm district (models: terrain/src/homes_blend.py, places: village.py) ── */
const METRE = 0.0028;        // a metre of a house: about six times too large, or nobody would see it
const spot_ = (v) => v * 0.0005 - 12;
// Roads or fields: [what stands at the first corner, [x, z, x, z, ...]]
function outlines({ v }) {
  const out = [];
  for (let k = 0; k < v.length; k += 3) { if (v[k + 2]) out.push([v[k + 2], []]); out[out.length - 1][1].push(spot_(v[k]), spot_(v[k + 1])); }
  return out;
}
// Their map, for F_LAND (see 25) and for plant.
function farmland(r) {
  const [x0, z0, step, reach, nx, nz] = PLOT, out = new Uint8Array(nx * nz * 4), edge = (d) => 128 + clamp(d / reach, -1, 1) * 127;
  const off = (x, z, a, b, c, d) => { const u = c - a, w = d - b, k = clamp(((x - a) * u + (z - b) * w) / (u * u + w * w || 1), 0, 1); return Math.hypot(a + k * u - x, b + k * w - z); };
  // all points of the map near these corners
  function near(p, by, paint) {
    const a = [1e9, 1e9], b = [0, 0];
    p.forEach((v, i) => { const s = i % 2, k = (v - PLOT[s]) / step; a[s] = Math.max(0, Math.min(a[s], Math.ceil(k - by / step))); b[s] = Math.max(b[s], Math.min(k + by / step, PLOT[4 + s] - 1)); });
    for (let j = a[1]; j <= b[1]; j++) for (let i = a[0]; i <= b[0]; i++) paint(x0 + i * step, z0 + j * step, (j * nx + i) * 4);
  }
  for (const [kind, p] of outlines(r.fields)) near(p, 2 * step, (x, z, k) => {
    let odd = false, d = 1e9;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      if (p[i + 1] > z !== p[j + 1] > z && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) odd = !odd;
      d = Math.min(d, off(x, z, p[i], p[i + 1], p[j], p[j + 1]));
    }
    const v = edge(odd ? d : -d);
    if (v > out[k + 1]) { out[k + 1] = v; out[k + 2] = kind >> 8; out[k + 3] = kind & 255; }
  });
  for (const [wide, p] of outlines(r.roads)) for (let i = 2; i < p.length; i += 2) {
    const q = p.slice(i - 2, i + 2);
    near(q, wide * 1e-4 + reach, (x, z, k) => { out[k] = Math.max(out[k], edge(wide * 1e-4 - off(x, z, ...q))); });
  }
  return out;
}
// The models as V_HOME reads them, and where they stand; for each kind: first corner, how many, first place, how many.
function homes(r) {
  const m = r.models.v, s = r.stands.v, n = m.length / 4, corners = new Float32Array(n * 10), stands = new Float32Array(s.length), kinds = r.starts.slice(1).map((end, i) => [r.starts[i], end - r.starts[i], 0, 0]);
  for (let k = 0; k < n; k += 3) {
    const [a, b, c] = [0, 1, 2].map((i) => [0, 1, 2].map((q) => m[(k + i) * 4 + q] / 100 - 40)), u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), of = m[k * 4 + 3], [hex, is] = r.paint[of & 31];
    const N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...N) || 1;
    [a, b, c].forEach((p, i) => corners.set([...p, ...((is & 15) === 8 ? [p[0], p[1] * 0.7 - 1.8, p[2]] /* a round crown */ : N.map((v) => v / l)), ...rgb(hex), is + (of >> 5) / 100], (k + i) * 10));
  }
  for (let k = 0; k < s.length; k += 8) {
    const c = s[k + 6], kind = kinds[s[k]]; if (!kind[3]++) kind[2] = k / 8;
    stands.set([spot_(s[k + 1]), s[k + 2] * 1e-4, spot_(s[k + 3]), s[k + 5] * 1e-4 * METRE, light((c >> 11) / 31), light(((c >> 5) & 63) / 63), light((c & 31) / 31), s[k + 4] * 1e-4 + 8 * s[k + 7]], k);
  }
  return { corners, stands, kinds };
}

/* ── Light ──
   It stands still: the sun as it is at HOUR, in every step (see 74-daylight.js; the user's wish of 2027-01-01). To try another one, change HOUR, between 6 and 18.
   By the height of the sun over the horizon, in degrees: how much red, green and blue light there is */
const HOUR = 10;
const bySun = (...rows) => [1, 2, 3].map((k) => curve(rows.map((r) => [r[0], r[k]])));
const SUNLIGHT = bySun([0.6, 0.60, 0.26, 0.10], [3, 1.60, 0.96, 0.52], [8, 2.9, 1.95, 1.15], [16, 3.5, 2.65, 1.75], [30, 3.4, 3.05, 2.62], [55, 3.5, 3.3, 3.0]);
const SKYLIGHT = bySun([1, 0.135, 0.165, 0.245], [8, 0.165, 0.25, 0.42], [20, 0.205, 0.32, 0.53], [55, 0.24, 0.32, 0.45]);
const DUSKLIGHT = bySun([4, 0.26, 0.150, 0.085], [12, 0.11, 0.075, 0.045], [26, 0, 0, 0]);
// the dark air behind the block: overhead, the light in it, below
const AIRTOP = bySun([2, 0.0125, 0.0145, 0.0230], [12, 0.0145, 0.0195, 0.0280], [55, 0.0150, 0.0210, 0.0290]);
const AIRGLOW = bySun([5, 0.150, 0.106, 0.078], [12, 0.108, 0.103, 0.102], [22, 0.086, 0.098, 0.111], [55, 0.066, 0.092, 0.118]);
const AIRLOW = bySun([0, 0.0036, 0.0034, 0.0050], [15, 0.0036, 0.0044, 0.0058], [55, 0.0036, 0.0046, 0.0060]);
const EXPOSE = curve([[0, 1.3], [8, 1.05], [20, 0.88], [55, 0.74]]);

/* ── Colours of the land through the cycle, one for each whole t, as on screen; then how much of it ── */
const TONES = {
  uLandA: [["#4e553a", "#7f7755", "#8d7e60", "#545d3e", "#696450", "#65684a", "#50583c", "#4d563a"]],     // low, gentle ground
  uLandB: [["#6a684e", "#8f8562", "#a39178", "#74764f", "#80755f", "#817e62", "#6b6b54", "#6b6a55"]],     // dry or high ground
  uWood:  [["#353f2c", "#474a34", "#565340", "#36402f", "#424735", "#454c38", "#343f2f", "#323c2d"], [0.62, 0.30, 0.05, 0.85, 0.25, 0.55, 0.75, 0.85]],     // heather, bush, forest
  uSand:  [["#7b7465", "#8c745c", "#a98b6b", "#a59a7a", "#7f7061", "#9d9279", "#776f63", "#6e6a61"], [0.08, 0.30, 0.55, 0.06, 0.45, 0.22, 0.24, 0.20]],     // bare soil
  uStone: [["#7a7873", "#76604f", "#94745a", "#77736b", "#5f5753", "#948b7c", "#77736d", "#77736d"], [1, 0.4, 0, 1, 0.3, 0.3, 1, 1]],     // bare rock early on; how many of the old lakes hold water
  uAir:   [["#e6ecf0", "#ffe6cc", "#dcf0ee", "#dbe8f8", "#f6e4d8", "#e6e2f2", "#dce8f6", "#f2f0f2"]],     // the tint of the air
};
const TONE = {};
for (const name in TONES) {
  const [hex, much] = TONES[name], c = hex.map(rgb);
  TONE[name] = [0, 1, 2].map((k) => curve(c.map((v, t) => [t, v[k]]))).concat(curve((much || [0, 1]).map((v, t) => [t, v])));
}
const line = (...v) => curve(v.map((x, t) => [t, x]));
const LIFT = line(1.8, 1.12, 1.05, 2.0, 1.3, 1.25, 1.5, 1.1);          // how brightly each step is printed
const DAY = line(0.9, 0.95, 1, 1, 0.8, 0.9, 1, 1);
const SNOWLINE = curve([[0, 0.62], [1, 3], [3, 3], [3.88, 1.85], [4, 1.35], [5.6, 1.35], [5.85, 1.36], [6.1, 1.05]]);      // (young mountains are bare until they are high; the old volcanoes keep their snow until they are low)
const MISTTOP = line(0.30, 0.02, 0.22, 0.26, 0.24, 0.30, 0.62, 0.58), MISTWAVE = line(0.35, 0.3, 0.4, 0.4, 0.4, 0.5, 0.8, 0.9);
const MISTDEEP = line(0.35, 0.35, 0.35, 0.35, 0.4, 0.4, 0.5, 0.45), MISTMUCH = line(0.55, 0.10, 0.10, 0.07, 0.08, 0.14, 0.40, 0.42);
const HAZE = line(0.020, 0.036, 0.014, 0.010, 0.017, 0.020, 0.030, 0.055);
const AIR = line(1, 1, 1, 1, 1, 1, 1.25, 2.6);          // how bright the air behind the block is: in the end the block opens into a landscape with a sky
const CLOUDS = line(0.54, 0.60, 0.62, 0.54, 0.60, 0.56, 0.56, 0.60);      // less is more clouds
const FOGFROM = line(3.5, 3.5, 3.5, 4, 3.5, 3.5, 3.5, 2.0), FOGMUCH = line(0.24, 0.24, 0.25, 0.26, 0.25, 0.25, 0.17, 0.115);

/* ── The director's camera ──
   what it looks at (x, y, z), from which side, how high (degrees), how
   much must fit across and up (units), lens (degrees). */
const WIDE = [
  [0.0, -1.65, -0.8, -18, 20, 21.0, 11.0, 25],
  [0.0, -1.60, 0.4, -18, 24, 17.0, 10.4, 26],
  [-0.4, -1.65, 0.2, -21, 23, 20.5, 10.8, 26],
  [-0.4, -1.75, 0.0, -24, 21, 28.0, 12.0, 26],
  [-0.4, -1.75, 0.2, -22, 20.5, 28.0, 12.6, 26],
  [-0.9, -1.65, 0.2, -20, 21, 23.5, 11.8, 26],
  [0.5, -0.90, -0.6, -24, 18, 22.0, 13.0, 28],
  [-2.2, 0.85, -0.8, -55, 14, 7.4, 4.1, 38],
];
const TALL = [
  [0.0, -1.10, 0.4, -34, 22, 12.5, 11.0, 26],
  [0.0, -0.80, 1.2, -32, 28, 10.6, 9.6, 28],
  [0.0, -0.85, 1.0, -34, 27, 11.8, 10.2, 28],
  [0.2, -1.00, 0.5, -34, 28, 15.6, 11.8, 28],
  [2.8, -1.20, 0.8, -33, 25, 15.8, 11.8, 28],
  [1.5, -1.05, 1.0, -34, 25, 14.2, 11.0, 28],
  [0.5, -0.25, 0.0, -40, 24, 13.6, 11.4, 30],
  [-2.6, 0.75, -0.6, -72, 27, 5.0, 6.0, 38],
];
const keys = (rows) => rows[0].map((_, k) => curve(rows.map((r, t) => [t, r[k]])));
const CAMWIDE = keys(WIDE), CAMTALL = keys(TALL);
// For each place: side, height, how much must fit across and up, lens, how far over the ground the camera looks, share of the mist.
const VISITS = {
  river: [-83, 7, 1.7, 1.45, 42, 0.42, 0.05], village: [-63, 7.5, 1.35, 1.14, 46, 0.41, 0.8], nappe: [-80, 12, 1.9, 1.7, 36, 0.0, 0.7], glacier: [-62, 12, 2.5, 2.2, 40, 0.42, 1],
  summit: [-60, 5, 2.6, 2.3, 38, -0.35, 1], suture: [-18, 19, 2.2, 1.9, 38, 0.12, 1], granite: [-74, 18, 1.95, 1.7, 38, 0.06, 1],
};
// How fine everything is. grid: columns and rows of each half of the land, sea: columns of each half of the sea floor
const TIERS = {
  high: { grid: [256, 320], sea: 88, shade: 2048, trees: 26000, haze: 26, smooth: 4 },
  mid: { grid: [192, 240], sea: 66, shade: 1536, trees: 15000, haze: 16, smooth: 4 },
  low: { grid: [128, 160], sea: 48, shade: 1024, trees: 5000, haze: 10, smooth: 2 },
};
/* ── The scene ── */
async function create(canvas, options) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
  const float = gl && gl.getExtension("EXT_color_buffer_float");                   // room for light brighter than white
  if (!gl || !(float || gl.getExtension("EXT_color_buffer_half_float")) || typeof DecompressionStream === "undefined") return null;
  // The browser can take the drawing surface away at any time, and may give it back a second later. By then all that was made here is gone, so it never counts again.
  let taken = false;
  canvas.addEventListener("webglcontextlost", () => { taken = true; }, { once: true });
  const gone = () => taken || gl.isContextLost();
  const tier = TIERS[options.tier] || TIERS.high, still = !!options.reduced;
  // One value for a whole triangle (the colours of the houses) comes from its last corner here and from its first in Direct3D, where turning them round costs a program more.
  const turned = gl.getExtension("WEBGL_provoking_vertex");
  if (turned) turned.provokingVertexWEBGL(turned.FIRST_VERTEX_CONVENTION_WEBGL);
  const range = await readLand(options.data);

  /* Programs */
  const together = gl.getExtension("KHR_parallel_shader_compile"), finer = gl.getExtension("EXT_texture_filter_anisotropic"), made = [];
  // Direct3D (all browsers on Windows) cannot leave out an ordinary look at the shadow map inside an "if"; with the size said, it can.
  const card = gl.getExtension("WEBGL_debug_renderer_info"), d3d = /Direct3D/.test(gl.getParameter(card ? card.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const LOOK = "#define LOOK(p) " + (d3d ? "textureGrad(uShadow, p, vec2(0.0), vec2(0.0))" : "texture(uShadow, p)") + "\n";
  function program(vs, fs) {
    const p = { id: gl.createProgram(), at: {} };
    for (const [type, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, "#version 300 es\n" + LOOK + text.replace(/#[0-9a-f]{6}/g, (hex) => `vec3(${rgb(hex).map((v) => v.toFixed(5))})`));
      gl.compileShader(s); gl.attachShader(p.id, s);
    }
    gl.linkProgram(p.id); made.push(p);
    return p;
  }
  const P = {
    tile: program(V_FULL, F_TILE), rows: program(V_FULL, F_ROWS), shape: program(V_FULL, F_SHAPE(0)), shapelater: program(V_FULL, F_SHAPE(1)), skin: program(V_FULL, F_SKIN),
    landshade: program(V_LAND, F_NONE), smallshade: program(V_SMALL, F_NONE),
    land: program(V_LAND, F_LAND(0)), mountains: program(V_LAND, F_LAND(1)), seabed: program(V_SEABED, F_SEABED),
    corners: program(V_FULL, F_CORNERS), seacorners: program(V_FULL, F_SEACORNERS),
    cut: program(V_FACE, F_CUT), thrusts: program(V_FACE, F_THRUSTS), over: program(V_FACE, F_OVER), seacut: program(V_FACE, F_SEACUT), deep: program(V_FACE, F_DEEP), melt: program(V_FACE, F_MELT),
    isle: program(V_ISLE, F_ISLE), water: program(V_WATER, F_WATER), pane: program(V_PANE, F_PANE), small: program(V_SMALL, F_SMALL), home: program(V_HOME, F_HOME), homeshade: program(V_HOME, F_NONE), puff: program(V_PUFF, F_PUFF),
    sky: program(V_FULL, F_SKY), haze: program(V_FULL, F_HAZE), soften: program(V_FULL, F_SOFTEN), keep: program(V_FULL, F_KEEP), shine: program(V_FULL, F_SHINE), print: program(V_FULL, F_PRINT), enlarge: program(V_FULL, F_ENLARGE),
  };
  let sound = true;
  for (const p of made) {
    while (together && !gone() && !gl.getProgramParameter(p.id, together.COMPLETION_STATUS_KHR)) await new Promise((go) => setTimeout(go, 15));
    await breathe();
    if (gone()) return null;
    if (!gl.getProgramParameter(p.id, gl.LINK_STATUS)) {
      if (window.console) console.error("The 3D scene could not start: " + gl.getProgramInfoLog(p.id) + gl.getAttachedShaders(p.id).map((s) => gl.getShaderInfoLog(s) || "").join("\n"));
      sound = false; continue;
    }
    const n = gl.getProgramParameter(p.id, gl.ACTIVE_UNIFORMS), frame = gl.getUniformBlockIndex(p.id, "Frame");
    gl.useProgram(p.id);
    for (let i = 0; i < n; i++) {
      const { name } = gl.getActiveUniform(p.id, i) || {}, at = name && gl.getUniformLocation(p.id, name);
      if (at) { p.at[name] = at; if (MAPS.includes(name)) gl.uniform1i(at, MAPS.indexOf(name)); }
    }
    if (frame !== gl.INVALID_INDEX) gl.uniformBlockBinding(p.id, frame, 0);
    if (p.at.uSeam) gl.uniform1i(p.at.uSeam, range.seam);
    if (p.at.uSteps) gl.uniform1i(p.at.uSteps, tier.haze);
    if (p.at.uAcross) gl.uniform1i(p.at.uAcross, tier.sea);
    if (p.at.uLakeRows) gl.uniform4fv(p.at.uLakeRows, LAKES.map(([, z]) => seat(range.z, z)));
  }
  if (!sound) return null;
  // the block of numbers all programs share
  const F = new Float32Array(16 + (SLOTS.length + ARRAYS.reduce((n, a) => n + a[1], 0)) * 4), SLOT = {};
  SLOTS.forEach((s, i) => { SLOT[s] = 16 + i * 4; });
  ARRAYS.reduce((o, [s, n]) => { SLOT[s] = o; return o + n * 4; }, 16 + SLOTS.length * 4);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, gl.createBuffer());
  gl.bufferData(gl.UNIFORM_BUFFER, F.byteLength, gl.DYNAMIC_DRAW);

  /* Textures */
  const NX = range.x.length, NZ = range.z.length, HX = range.rock.nx, HZ = range.rock.nz, RGBA = gl.RGBA, U8 = gl.UNSIGNED_BYTE, BLUR = gl.LINEAR_MIPMAP_LINEAR;
  const bind = (name, tex, kind) => { gl.activeTexture(gl.TEXTURE0 + MAPS.indexOf(name)); gl.bindTexture(kind || gl.TEXTURE_2D, tex); };
  function texture(name, inside, w, h, format, type, data, filter, wrap, layers) {
    const kind = layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, tex = gl.createTexture(), levels = filter === BLUR ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    bind(name, tex, kind);
    if (layers) gl.texStorage3D(kind, 1, inside, w, h, layers); else gl.texStorage2D(kind, levels, inside, w, h);
    if (data) gl.texSubImage2D(kind, 0, 0, 0, w, h, format, type, data);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_S, wrap || gl.CLAMP_TO_EDGE); gl.texParameteri(kind, gl.TEXTURE_WRAP_T, wrap || gl.CLAMP_TO_EDGE);
    if (finer && levels > 1 && wrap !== gl.REPEAT) gl.texParameterf(kind, finer.TEXTURE_MAX_ANISOTROPY_EXT, 4);      // (the patterns look the same without, and cost much less)
    if (data && levels > 1) gl.generateMipmap(kind);
    return tex;
  }
  function drawTo(tex, layer) {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    if (layer === undefined) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    else gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, tex, 0, layer);
    return f;
  }
  const nothing = gl.createVertexArray();
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.disable(gl.DITHER);          // (dithering would spoil the heights that are kept in three bytes)
  for (let k = 0; k < 3; k++) {
    const f = drawTo(texture(MAPS[k], gl.RGBA8, 512, 512, RGBA, U8, null, BLUR, gl.REPEAT));
    gl.useProgram(P.tile.id); gl.uniform1i(P.tile.at.uKind, k);
    gl.bindVertexArray(nothing); gl.viewport(0, 0, 512, 512); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.generateMipmap(gl.TEXTURE_2D); gl.deleteFramebuffer(f);
    await breathe();
  }
  texture("uHigh", gl.RGBA16UI, NX, NZ, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT, await heights(range), gl.NEAREST);
  await breathe();
  const ground = covers(range);
  for (let k = 0; k < 3; k++) { await breathe(); texture(["uSpread", "uKindA", "uKindB"][k], gl.RGBA8, HX, HZ, RGBA, U8, ground[k], BLUR); }
  const fire = range.fire; texture("uCones", gl.RGBA16F, fire.nx, fire.nz, RGBA, gl.FLOAT, await lavaMaps(fire), gl.LINEAR);
  await breathe(); range.farms = farmland(range); texture("uFarm", gl.RGBA8, PLOT[4], PLOT[5], RGBA, U8, range.farms, gl.LINEAR);
  const faultsTo = drawTo(texture("uRows", gl.RGBA32UI, 10, NZ, gl.RGBA_INTEGER, gl.UNSIGNED_INT, null, gl.NEAREST));          // the numbers of the rift, see 14
  const floorsTex = texture("uFloors", gl.RGBA8, 2, 1, RGBA, U8, null, gl.NEAREST), floorsTo = drawTo(floorsTex);
  const shape = drawTo(texture("uShape", gl.RGBA8, NX + 1, NZ, RGBA, U8, null, gl.NEAREST));
  const skinTex = texture("uSkin", gl.RGB10_A2, NX + 1, NZ, RGBA, gl.UNSIGNED_INT_2_10_10_10_REV, null, BLUR), skin = drawTo(skinTex);
  // rows 0 and 1: the columns of the grid, left and right, 2: its rows, 3 and 4: the file's own X and Z. Each: position, place in the file
  let [cols, rows] = tier.grid; const GW = Math.max(NX, NZ, cols + 1, rows + 1), grid = new Float32Array(GW * 4);
  texture("uGrid", gl.RGBA32F, GW, 5, RGBA, gl.FLOAT, null, gl.NEAREST);
  const lineUp = (row) => { bind("uGrid", gridTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, GW, 1, RGBA, gl.FLOAT, grid); }, gridTex = gl.getParameter(gl.TEXTURE_BINDING_2D);
  range.x.forEach((v, i) => { grid[i * 4] = v; }); lineUp(3);
  range.z.forEach((v, i) => { grid[i * 4] = v; }); lineUp(4);
  // the corners of the cut faces, see 32: the front and the back, left and right, both ends, and the sea floor in front and at the back
  const table = drawTo(texture("uTable", gl.RGBA32UI, Math.max(cols, rows, tier.sea + 1) + 1, LINES * 10, gl.RGBA_INTEGER, gl.UNSIGNED_INT, null, gl.NEAREST)), cornered = new Uint8Array(6);
  const N = tier.shade, shadeTex = texture("uShadow", gl.DEPTH_COMPONENT24, N, N, 0, 0, null, gl.LINEAR, 0, 2), shades = [drawTo(shadeTex, 0), drawTo(shadeTex, 1)];
  bind("uShadow", shadeTex, gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  await breathe();

  /* Meshes */
  function woven(c, r, step) {
    const vao = gl.createVertexArray(), i = weave(c, r, step), index = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW);
    return { vao, index, count: i.length, strip: 84 * ((r - 1) / step) };          // (a strip is 14 squares wide, see weave)
  }
  const filled = (v) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); return b; };
  // Something in many places. at: buffer, how many numbers, how far apart, from where, 1 when they belong to a place and not to a corner
  function mesh(at, first, count, each) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    at.forEach(([b, n, stride, off, place], i) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(i, place || 0); });
    return { vao, first, count, each };
  }
  const SEA = tier.sea, ISLET = SEA * 0.58 | 0, PUFFS = 14, WAVES = 60, M = {};
  // The grids of the land and the sea floor. A triangle of three pixels costs as much paint as one of ten, so when
  // the page asks for fewer pixels (see quality) the grid gets coarser too, or little would be won.
  function weaveAll() {
    const c = tier.grid[0] * (q < 0.9 ? 0.75 : 1);
    if (M.land && c === cols) return;
    for (const k of ["land", "coarse", "sea"]) if (M[k]) { gl.deleteVertexArray(M[k].vao); gl.deleteBuffer(M[k].index); }
    cols = c; rows = c * 1.25;
    M.land = woven(cols + 1, rows + 1, 1); M.coarse = woven(cols + 1, rows + 1, 2); M.sea = woven(SEA + 2, rows + 1, 1);
    laid.fill(NaN); shaded.fill(NaN); cornered.fill(0);
  }
  M.isle = woven(ISLET, ISLET, 1); M.woods = [];
  for (const wood of WOODS) {
    const trees = plant(range, wood, tier.trees), t = filled(trees), [close, afar] = [CLOSE, AFAR].map((s) => { const v = spruce(s); return mesh([[filled(v), 4, 16, 0], [t, 4, 16, 0, 1]], 0, v.length / 4, trees.length / 4); });
    M.woods.push({ at: wood, close, afar }); await breathe();
  }
  range.farms = null;
  const farm = homes(range), c = filled(farm.corners), f = filled(farm.stands);
  M.homes = farm.kinds.map(([first, count, from, each]) => mesh([[c, 3, 40, 0], [c, 3, 40, 12], [c, 4, 40, 24], [f, 4, 32, from * 32, 1], [f, 4, 32, from * 32 + 16, 1]], first, count, each));

  /* What is drawn into: the scene with smooth edges, its mist, its shine. There are two sets of it, a small one for while something moves and a large one for
     the picture at rest (see rest in 80-api.js), so that nothing has to be made when one follows the other. */
  const HDR = float ? gl.R11F_G11F_B10F : gl.RGBA16F, HDRF = float ? gl.RGB : RGBA, HDRT = float ? gl.UNSIGNED_INT_10F_11F_11F_REV : gl.HALF_FLOAT;
  const rooms = []; let room = null;
  const noMist = texture("uHaze", gl.RGBA8, 1, 1, RGBA, U8, new Uint8Array([0, 0, 0, 255]), gl.NEAREST);
  const veil = { w: 1, h: 1, tex: texture("uVeil", gl.RGBA8, 1, 1, RGBA, U8, new Uint8Array([255, 0, 0, 255]), gl.LINEAR) };
  const target = (name, inside, a, b, format, type) => { const t = texture(name, inside, a, b, format, type, null, gl.LINEAR), f = drawTo(t); room.tex.push(t); room.fbo.push(f); return { t, f, w: a, h: b }; };
  // the memory of the last pictures (see keeping), which the large set does without
  function remember() { for (let k = 0; k < 2; k++) room.past.push(target("uPast", gl.RGBA16F, room.w, room.h, RGBA, gl.HALF_FLOAT)); }
  // the set for pictures of w x h points. wide: how many points the canvas has across. Bright things shine as far in a small picture as in a large one.
  function build(w, h, wide) {
    weaveAll();
    if (room && room.w === w && room.h === h && room.wide === wide) return;
    kept = false;
    room = rooms.find((r) => r.w === w && r.h === h && r.wide === wide);
    if (room) { bind("uDepth", room.depth); return; }
    for (let k = rooms.length - 1; k >= 0; k--) {
      const r = rooms[k];
      if (r.wide === wide && ((r.w === want[0] && r.h === want[1]) || (r.w === full[0] && r.h === full[1]))) continue;          // (the other one of the two)
      r.tex.forEach((t) => gl.deleteTexture(t)); r.fbo.forEach((f) => gl.deleteFramebuffer(f)); r.rbo.forEach((b) => gl.deleteRenderbuffer(b)); rooms.splice(k, 1);
    }
    room = { w, h, wide, tex: [], fbo: [], rbo: [], haze: [], shine: [], past: [], soft: null, shown: null }; rooms.push(room);
    const most = gl.getInternalformatParameter(gl.RENDERBUFFER, HDR, gl.SAMPLES), many = Math.min(tier.smooth, most && most.length ? most[0] : 0);
    room.smooth = gl.createFramebuffer(); room.fbo.push(room.smooth); gl.bindFramebuffer(gl.FRAMEBUFFER, room.smooth);
    for (const [inside, at] of [[HDR, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      const r = gl.createRenderbuffer(); room.rbo.push(r);
      gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, many, inside, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r);
    }
    room.scene = target("uScene", HDR, w, h, HDRF, HDRT);
    room.depth = texture("uDepth", gl.DEPTH_COMPONENT24, w, h, 0, 0, null, gl.NEAREST);
    room.tex.push(room.depth); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, room.depth, 0);
    for (let k = 0; k < 2; k++) room.haze.push(target("uHaze", gl.RGBA16F, Math.ceil(w / 2), Math.ceil(h / 2), RGBA, gl.HALF_FLOAT));
    for (let k = 0, a = wide / 2, b = a * h / w; k < 4; k++) room.shine.push(target("uBloom", HDR, a = Math.max(1, Math.ceil(a / 2)), b = Math.max(1, Math.ceil(b / 2)), HDRF, HDRT));
    if (w < wide) room.soft = target("uScene", gl.RGBA8, w, h, RGBA, U8);          // (a small picture, before it is enlarged)
    if (room.soft || !restful) remember();
  }

  /* ── The same sums in JS ── */
  const S = { t: NaN, W: 0, wide: 10, half: 5, xL: 0, xR: 0, mid: 0, belt: 1, slips: [[0, 0, 0, 0], [0, 0, 0, 0]], left: 0, right: 0, coast: 1, offs: 0, seabed: 0, grow: 0, cool: 0, alive: 0, dip: 0, hang: 1 };
  const path = new Float32Array(POINTS * 4), bent = [0, 0, 0];
  const wave = (z) => S.coast * (0.40 * Math.sin(z * 0.62 + 0.9) + 0.18 * Math.sin(z * 1.43 + 2.2));
  const away = (side, d0) => d0 + S.belt * BELT[side < 0 ? 0 : 1] * smooth(0, 5, d0);
  function sofar(side, d, z) {
    const h = heaves(side, z), c = crests(side, z, h), e = S.slips[side < 0 ? 0 : 1];
    return h.reduce((n, w, i) => n - (1 - e[i]) * clamp(d - c[i] + w, 0, w), d);
  }
  const offs = (z) => 0.55 * (1 - smooth(1.12, 1.28, z)) - 0.95 * (1 - smooth(-2.38, -2.22, z)) + 0.7 * (1 - smooth(-6.08, -5.92, z));
  function slab(s) {
    const k = clamp((s + BEND) / STEP, 0, POINTS - 1.001), i = k | 0, a = i * 4;
    for (let c = 0; c < 3; c++) bent[c] = mix(path[a + c], path[a + 4 + c], k - i);
    return bent;
  }
  function plateX(side, d, z) {
    d = sofar(side, d, z);
    const s = -S.W - d;
    return S.xR + wave(z) * (1 - smooth(0, 7, d)) + (side > 0 ? d + slab(0)[0] * S.hang : mix(s, s < -BEND ? s : slab(s)[0], S.hang));
  }
  function floorY(q, s) {
    q = Math.max(q, 0);
    return mix(-0.5, -(0.44 + 0.27 * Math.sqrt(Math.sqrt(q * q + 0.0009) + S.cool)) - 0.10 * S.alive * Math.exp(-q * q * 60), S.seabed) + S.dip * (0.05 * Math.exp(-(s + 1.5) * (s + 1.5) * 4) - 0.16 * Math.exp(-s * s * 2.5));
  }

  // where the ridge is now: across, and how much lower than at first (it bends down with its plate just before the trench)
  const ridgeX = (z) => { const s = S.mid + S.offs * offs(z) - S.W; return S.xR + (s < -BEND ? s : slab(s)[0]) + wave(z); };
  const ridgeSink = () => { const s = S.mid - S.W; return S.dip * 0.05 * Math.exp(-(s + 1.5) * (s + 1.5) * 4) + (s < -BEND ? 0 : slab(s)[1]); };

  // the numbers that a moment t is made of. narrow: 1 for a tall window, where the ocean is not opened as wide
  const cone = new Float32Array(CONES * 4), tip = new Float32Array(CONES * 4), VOLCANOES = COASTFIRE.concat(RIFTCONES);
  VOLCANOES.forEach((v, i) => { cone[i * 4 + 1] = v[1]; tip[i * 4] = seat(range.x, v[0]) + (v[0] > 0 ? 1 : 0); tip[i * 4 + 1] = seat(range.z, v[1]); });
  function settle(t, narrow) {
    const wide = mix(10, 8.4, narrow), W = WIDTH(t) * wide, late = t > 3.12;
    S.t = t; S.W = W; S.wide = wide; S.half = MOST * wide / 2; S.mid = t > 3 ? MADE(t) * wide / 2 : W / 2;
    S.xR = late ? TRENCH(t) * wide / 2 : W / 2; S.xL = S.xR - W;
    S.belt = SQUEEZE(t); S.coast = COAST(t); S.offs = late ? 1 : smooth(0.5, 3, W);
    for (let k = 0; k < 2; k++) SLIPS[k].forEach(([a, b], i) => { const u = ramp(a, b, t); S.slips[k][i] = i ? smooth(a, b, t) : u * u * (1.8 - 0.8 * u); });          // (the new sea floor goes on as fast as the innermost fault stops)
    S.left = S.xL - sofar(-1, away(-1, ENDS[0](t)), FRONT); S.right = S.xR + sofar(1, away(1, ENDS[1](t)), FRONT);
    S.seabed = SEABED(t); S.grow = GROW(t); S.cool = COOL(t); S.alive = ALIVE(t); S.dip = DIP(t); S.hang = HANG(t);
    // the bend: from flat to steep, added up in small steps. (Past the trench the way down is there from the start, the break between the plates;
    // before it the sea floor only learns to bend. As long as the plates move apart nothing is bent.)
    const deep = late ? 0.5 * smooth(3.12, 3.35, t) : 0;          // (at first it starts just past the trench, so that the coast does not drop all at once)
    const down = (s) => late ? STEEP * mix(smooth(0.3 - deep, 1.1 - deep, s), smooth(-BEND, 1.3, s), S.dip) : 0;
    let x = 0, y = 0, a = 0;
    for (let i = 0; i < POINTS; i++) {
      const s = i * STEP - BEND, k = i * 4;
      path[k] = x - BEND; path[k + 1] = y; path[k + 2] = a; path[k + 3] = floorY(Math.abs(W + s - S.mid - S.offs * offs(FRONT)), s) + y;
      for (let j = 0; j < 5; j++) { a = down(s + (j + 0.5) * STEP / 5); x += Math.cos(a) * STEP / 5; y -= Math.sin(a) * STEP / 5; }
      a = down(s + STEP);
    }
    // the volcanoes stand on the land wherever it is now
    const coast = VOLCANO(t), rift = RIFTFIRE(t);
    for (let i = 0; i < CONES; i++) {
      const v = VOLCANOES[i], k = i * 4, first = i < COASTFIRE.length, up = first ? coast : rift, side = Math.sign(v[0]);
      cone[k] = plateX(side, away(side, Math.abs(v[0])), v[1]); cone[k + 2] = up < 0.004 ? 0 : v[2] * up; cone[k + 3] = v[3] * (0.35 + 0.65 * up);
      tip[k + 2] = smooth(0.15, 0.6, up); tip[k + 3] = smooth(0.5, 1, up) * (first ? 1 - smooth(5.2, 5.5, t) : 0.8 * (OLDFIRE.includes(i) ? 1 : 1 - smooth(1.18, 1.32, t)));          // (then the sea runs into those in the valley)
      // Two in the valley let out a last cloud of ash as the continent breaks, then they are quiet
      if (LASTPUFF.includes(i)) tip[k + 3] *= 1 + 1.7 * smooth(0.98, 1.08, t) * (1 - smooth(1.14, 1.32, t));
      if (!OLDFIRE.includes(i)) continue;
      // Those on the shoulders are not drowned and do not shrink: they go out without a last cloud, then their tops sink in (CAVED). Later grass grows on them; after t = 3 little is left to see.
      const big = t < 1.2 ? up : 1 - smooth(3.05, 3.7, t);
      cone[k + 2] = big < 0.004 ? 0 : v[2] * big; cone[k + 3] = v[3] * (0.35 + 0.65 * big);
      tip[k + 2] = smooth(0.15, 0.6, big) * (1 - 0.62 * smooth(1.75, 2.35, t)); tip[k + 3] *= 1 - smooth(1.02, 1.24, t);
    }
  }
  // An island now, for its shader: distance from the left coast, Z, radius, how far sunk | height, turned, map | grown, off the sinking plate, green, near the trench |
  // welded on (0..1), how far the mountains have buried it | the column of the file under it, how many more a unit further on, and how that changes | the same for the row.
  // dock: for the land under it (see 71). Gives how high its top stands over the floor, 0: not there
  const island = new Float32Array(24), dock = { at: 0, up: 0 };
  function isle(k) {
    const [m, z, r, high_, map, from, turn_, green, home] = ISLES[k], t = S.t, up_ = smooth(from, from + 0.33, t), a = (m > 0 ? 2 * S.mid : 0) - m * S.wide / 10, buried = smooth(0.18, 0.45, S.grow);
    if (up_ <= 0 || buried >= 1) return 0;
    // It rides with its plate until its foot catches in the trench. Then the coast slows it down, and there it stops
    const s0 = a - S.W, to = away(1, home + 0.32 * WEDGE(t)), s = s0 < 0.2 ? s0 : to - (to - 0.2) * Math.exp(-(s0 - 0.2) / (to - 0.2)), on = smooth(0.0, 1.3, s0) * S.dip;
    dock.at = s; dock.up = smooth(-0.8, 1.2, s0) * S.dip;
    const sunk_ = (0.03 + 0.05 * green) * smooth(2.7, 4.5, t);
    island.set([s + S.W, z, r * (0.35 + 0.65 * up_), sunk_, 1.05 * high_, Math.cos(turn_ + 0.4 * on), Math.sin(turn_ + 0.4 * on), map,
      up_, smooth(-1.65, -0.4, s0), mix(green * smooth(from, from + 0.7, t), 0.42, on), smooth(-2.6, -1.0, s0), on, 0.5 * buried, 0, 0]);
    if (on > 0) {
      const line = (i, a, b, c, w) => { island[i] = b; island[i + 1] = (c - a) / 2 / w; island[i + 2] = (a + c - 2 * b) / 2 / w / w; };
      line(16, ...[-0.5, 0, 0.5].map((v) => seat(range.x, homeOf(Math.max(s, 0.5) + v)) + 1), 0.5); island[16] += island[17] * Math.min(s - 0.5, 0);
      line(20, ...[-0.8, 0, 0.8].map((v) => seat(range.z, z + v)), 0.8);
    }
    return 0.25 * high_ - sunk_ - floorY(Math.abs(a - S.mid - S.offs * offs(z)), -9);
  }
  /* ── The docks of the volcanic islands, for the shape of the land (see 13) ── */
  // the place in the finished mountains of what lies at d now, on the right plate
  function homeOf(d) { let a = 0, b = 4; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (away(1, m) < d) a = m; else b = m; } return a; }
  function docks() {
    const o = SLOT.uDock;
    ISLES.forEach((v, k) => { const on = isle(k) ? dock.up : 0; F[o + k * 4] = dock.at; F[o + k * 4 + 1] = v[1]; F[o + k * 4 + 2] = 0.30 + 0.85 * v[2]; F[o + k * 4 + 3] = on; });
  }
  /* ── The camera ── */
  let cssW = 1, cssH = 1, dpr = 1, q = 1, time = 0, yaw = 0, pitch = 0, near = 1;
  const want = [2, 2], full = [2, 2], size = [2, 2];         // the size of a picture while something moves, of one at rest and of the canvas, and of this one
  let atRest = 0, restful = false, resting = false, restFrom = NaN, fade = 0;         // points to a px at rest, whether that makes a larger picture, whether it is asked for, since when, and how much of the last small one is still seen
  let visit = null, flight = -1, flying = false;    // flight: when it began, -1 = not yet
  let left = null, flown = 1;                       // the place it came from, how far it has come
  const cover = [0, 0, 0, 0], view = new Float64Array(9), goal = new Float64Array(9), from = new Float64Array(9);      // place, side, height, across, up, lens, mist
  const eye = [0, 0, 0], ahead = [0, 0, 0], right = [0, 0, 0], up = [0, 0, 0], VP = new Float32Array(16), point = [0, 0, 0], lens = [1, 1, 0, 0], zed = [0, 0], free = [1, 1];
  const DEG = Math.PI / 180, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  // moves the camera to where it belongs now and returns its distance
  function aim(now, t, narrow) {
    const close = visit ? smooth(6.4, 6.75, t) : 0;
    for (let k = 0; k < 8; k++) goal[k] = mix(CAMWIDE[k](t), CAMTALL[k](t), narrow);
    goal[8] = 1;
    if (close > 0) {
      const { x, z } = range.places[visit], v = VISITS[visit];
      for (let k = 0; k < 8; k++) goal[k] = mix(goal[k], k === 0 ? x : k === 1 ? lookNew(range, x, z) + v[5] : k === 2 ? z : v[k - 3], close);
      goal[8] = mix(1, v[6], close);
    }
    const over = visit ? close * VISITS[visit][5] * Math.max(1 - 1 / near, 0) : 0;          // the camera looks a little over or under a place; who goes closer comes to the place itself
    if (flying) {
      if (flight < 0) flight = now;
      const k = clamp((now - flight) / (still ? 1 : 1700), 0, 1), e = k * k * k * (k * (6 * k - 15) + 10), hop = Math.sin(Math.PI * e);
      flown = e;
      for (let i = 0; i < 9; i++) view[i] = mix(from[i], goal[i], e);
      view[4] += 7 * hop; view[5] *= 1 + 0.35 * hop; view[6] *= 1 + 0.35 * hop;
      if (k >= 1) flying = false;
    } else view.set(goal);
    view[1] -= over;

    const az = view[3] * DEG + yaw, el = clamp(view[4] * DEG + pitch, 0.07, 1.35), T = Math.tan(view[7] * DEG / 2);
    const D = Math.max(view[5] * cssH / (2 * T * free[0]), view[6] * cssH / (2 * T * free[1])) / near;
    eye[0] = view[0] + D * Math.sin(az) * Math.cos(el); eye[1] = view[1] + D * Math.sin(el); eye[2] = view[2] + D * Math.cos(az) * Math.cos(el);
    if (t > 6 && Math.abs(eye[0]) < 12 && eye[2] < FRONT && eye[2] > BACK) eye[1] = Math.max(eye[1], lookNew(range, eye[0], eye[2]) + 0.16);     // never into a hillside
    const l = Math.hypot(view[0] - eye[0], view[1] - eye[1], view[2] - eye[2]);
    for (let k = 0; k < 3; k++) ahead[k] = (view[k] - eye[k]) / l;
    const flat = Math.hypot(ahead[0], ahead[2]);
    right[0] = -ahead[2] / flat; right[2] = ahead[0] / flat;
    up[0] = -right[2] * ahead[1]; up[1] = flat; up[2] = right[0] * ahead[1];
    // the lens, with its middle moved to the free part of the window
    const f = 1 / T, a = f * cssH / cssW, n = Math.max(0.06, D - 26), r = D + 60;
    lens[0] = a; lens[1] = f; lens[2] = (2 * cover[3] + free[0]) / cssW - 1; lens[3] = 1 - (2 * cover[0] + free[1]) / cssH;
    zed[0] = (r + n) / (r - n); zed[1] = (2 * r * n) / (r - n);
    for (let c = 0; c < 4; c++) {
      const i = c < 3 ? right[c] : -dot(right, eye), u = c < 3 ? up[c] : -dot(up, eye), d = c < 3 ? ahead[c] : -dot(ahead, eye), k = c * 4;
      VP[k] = a * i + lens[2] * d; VP[k + 1] = f * u + lens[3] * d; VP[k + 2] = zed[0] * d - (c === 3 ? zed[1] : 0); VP[k + 3] = d;
    }
    return D;
  }
  // where a point of the world is on the screen, -1..1; false when it is behind the eye
  const seen = [0, 0];
  function project(p) {
    const w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15];
    if (w < 0.05) return false;
    for (let k = 0; k < 2; k++) seen[k] = (VP[k] * p[0] + VP[4 + k] * p[1] + VP[8 + k] * p[2] + VP[12 + k]) / w;
    return true;
  }

  // true when one of a row of numbers has changed since the last time
  function changed(was, now) {
    let news = false;
    for (let i = 0; i < now.length; i++) if (!(Math.abs(was[i] - now[i]) < 1e-6)) { was[i] = now[i]; news = true; }
    return news;
  }

  // The columns and rows of the grid lie closest together where the camera looks.
  const laid = new Float64Array(7).fill(NaN), lie = new Float64Array(7);
  function lay(D) {
    const w = clamp(D * 0.30, 1, 9), z = clamp(view[2], BACK, FRONT);
    lie[0] = view[0]; lie[1] = z; lie[2] = w; lie[3] = S.belt; lie[4] = S.xR;
    for (let k = 0; k < 2; k++) lie[5 + k] = ENDS[k](S.t);
    if (!changed(laid, lie)) return;
    for (let k = 0; k < 2; k++) {
      const end = lie[5 + k], inner = Math.round(cols * (1 - (end > INNER ? Math.max(0.02, 0.17 * (end - INNER) / (12 - INNER)) : 0)));      // the outer land needs few columns
      const s = k ? 1 : -1, c = finished(s, clamp(k ? view[0] - S.xR : S.xL - view[0], 0, 20), S.belt), low = Math.asinh(-c / w), high = Math.asinh((INNER - c) / w);
      for (let i = 0; i <= cols; i++) {
        const X = i === 0 ? 0 : i <= inner ? c + w * Math.sinh(mix(low, high, i / inner)) : mix(INNER, end, (i - inner) / (cols - inner));
        grid[i * 4] = s * X; grid[i * 4 + 1] = i ? seat(range.x, s * X) : range.seam;
      }
      lineUp(k);
    }
    const low = Math.asinh((z - FRONT) / w), high = Math.asinh((z - BACK) / w);
    for (let i = 0; i <= rows; i++) { const Z = i === 0 ? FRONT : i === rows ? BACK : z - w * Math.sinh(mix(low, high, i / rows)); grid[i * 4] = Z; grid[i * 4 + 1] = seat(range.z, Z); }
    lineUp(2);
  }

  /* ── Light ── */
  // The sun comes up at the back to the right at 6, stands in front at 12 and goes down at the back to the left at 18. Here it stands still at HOUR (see 54-tones.js);
  // only the test page asks for another one. high: how many degrees it stands over the horizon, sun: towards it, glare: the same on the ground
  const dayGone = ((options.hour || HOUR) - 6) / 12, high = 55 * Math.sin(Math.PI * dayGone), glare = [Math.sin((115 - 230 * dayGone) * DEG), Math.cos((115 - 230 * dayGone) * DEG)];
  const sun = [glare[0] * Math.cos(high * DEG), Math.sin(high * DEG), glare[1] * Math.cos(high * DEG)];

  // The two pictures from the sun. Both stand on a fixed net of points, so that shadows do not crawl when the camera moves.
  const low = [0, 0, 0], top_ = [0, 0, 0], corner = [0, 0, 0], across = [0, 0, 0], over = [0, 0, 0], cell = [0, 0];
  const net = (v, r) => { const s = (2 * r) / N; return Math.round(v / s) * s; };
  // one row of a picture's matrix: along which direction, half of what fits, the middle
  function shadeRow(o, d, r, mid) { for (let k = 0; k < 3; k++) F[o + k] = d[k] / (2 * r); F[o + 3] = 0.5 - mid / (2 * r); }
  function frameShade(D) {
    const l = Math.hypot(sun[0], sun[2]), o = SLOT.uShade;
    across[0] = sun[2] / l; across[2] = -sun[0] / l;
    over[0] = sun[1] * across[2]; over[1] = l; over[2] = -sun[1] * across[0];
    low.fill(1e9); top_.fill(-1e9);
    for (let i = 0; i < 8; i++) {
      corner[0] = i & 1 ? S.right + 0.6 : S.left - 0.2; corner[1] = i & 2 ? 2.9 : -1.6; corner[2] = i & 4 ? FRONT + 0.05 : BACK - 0.05;
      for (let k = 0; k < 3; k++) { const v = dot(corner, k === 0 ? across : k === 1 ? over : sun); low[k] = Math.min(low[k], v); top_[k] = Math.max(top_[k], v); }
    }
    const wa = Math.ceil((top_[0] - low[0]) * 2 + 0.5) / 4, wb = Math.ceil((top_[1] - low[1]) * 4 + 0.5) / 8, deep = (top_[2] - low[2] + 1) / 2;
    const wide = 2 * D * Math.tan(view[7] * DEG / 2) * Math.max(0.55, cssW / cssH * 0.42), r = Math.pow(2, Math.ceil(Math.log2(clamp(wide, 0.8, 12)) * 3 - 1e-6) / 3);
    const ra = Math.min(r, wa), rb = Math.min(r, wb);
    corner[0] = view[0]; corner[1] = clamp(view[1], 0, 1.2); corner[2] = view[2];
    shadeRow(o, across, ra, net(dot(corner, across), ra)); shadeRow(o + 4, over, rb, net(dot(corner, over), rb));
    shadeRow(o + 12, across, wa, net((low[0] + top_[0]) / 2, wa)); shadeRow(o + 16, over, wb, net((low[1] + top_[1]) / 2, wb));
    for (let m = 0; m < 2; m++) shadeRow(o + 8 + m * 12, sun, -deep, top_[2] + 0.5 - deep);
    cell[0] = (2 * ra) / N; cell[1] = (2 * Math.max(wa, wb)) / N;
  }


  /* ── The melt under the volcanoes at a moment: which chambers, dikes and drops there are, how big and how hot ── */
  // height of the sinking plate's upper side, x from the trench
  function slabTop(x) {
    let k = 1; while (k < POINTS - 1 && path[k * 4] < x) k++;
    return mix(path[k * 4 - 1], path[k * 4 + 3], ramp(path[k * 4 - 4], path[k * 4], x));
  }
  function pour(t) {
    const body = SLOT.uBody, is = SLOT.uBodyIs, dike = SLOT.uDike, of = SLOT.uDikeIs, drop = SLOT.uDrop, seconds = F[SLOT.uCam + 3];
    F.fill(0, body, drop + DROPS.length * 8);
    const put = (i, x, y, wide, high, shape, heat, there) => { F.set([x, y, wide, high], body + i * 4); F.set([shape, heat, there, 0], is + i * 4); };
    // up to here it has opened: k = 0..1
    const crack = (i, [x, y, x2, y2, wide, bow], k, heat, there) => { F.set([x, y, mix(x, x2, k), mix(y, y2, k)], dike + i * 4); F.set([wide * k * there, bow * k, heat, 0], of + i * 4); };
    const float = (i, x, y, size, k) => F.set([x, y, size * smooth(0, 0.22, k) * (1 - 0.5 * smooth(0.86, 1, k)), k], drop + i * 4);
    const way = ([, , , time, from]) => (seconds / time + from) % 1;

    // the rift and the ridge: they stand behind those of the volcanoes in the tables, and go with the ridge until it comes into the trench
    const hearth = F[SLOT.uFire + 1], lives = t < 3 ? 1 : S.alive, sink = t > 3 ? F[SLOT.uFire + 2] + 0.62 : 0;
    if (hearth > 0) {
      // (nothing fades in or out. A body of melt swells from a small one, and when no more melt comes it is pressed flat while it cools; the first of the ridge comes loose from the tip of the
      // hot mantle and rises to its place. A dike opens from below; when it is over the melt in those of the rift sinks back, and the last of the ridge's goes up)
      const tip_ = -1.02;
      RIFTED.forEach(([x, y, wide, high, shape, from, to, hot], i) => {
        const k = smooth(from, from + 0.16, t), left = to > 8 ? smooth(0, 0.7, lives) : 1 - smooth(to - 0.10, to + 0.20, t), size = (0.15 + 0.85 * k) * (0.35 + 0.65 * left), from_ = to > 8 && t < 3 ? Math.min(tip_, y) : y;
        put(BODIES + i, x, mix(from_, y, k) + sink, wide * size, high * (0.15 + 0.85 * k) * left, shape, hot * (0.45 + 0.55 * left), smooth(0, 0.05, k) * smooth(0, 0.06, left));
      });
      RIFTDIKES.forEach((d, i) => {
        const open_ = smooth(d[6], d[6] + 0.10, t), left = d[7] > 8 ? smooth(0, 0.6, lives) : 1 - smooth(d[7] - 0.06, d[7] + 0.18, t), up_ = d[7] > 8 ? 1 - left : 0;
        crack(DIKES.length + i, [mix(d[0], d[2], up_), mix(d[1], d[3], up_) + sink, d[2], d[3] + sink, d[4], d[5]], open_ * (d[7] > 8 ? 1 : left), d[8], smooth(0, 0.3, left));
      });
      const foot = -2.7 + 0.35 * S.seabed, top = mix(-1.46, -1.0, S.seabed) + sink;
      DROPS.forEach((d, i) => { const k = way(d), y = mix(foot, top, k * (0.6 + 0.4 * k)); float(DROPS.length + i, 1.1 * d[0] * (F[SLOT.uFire + 2] - y + 0.1), y, 0.75 * d[2] * (t > 3 && hearth < 0.2 ? 0 : hearth), k); });
    }
    // the volcanoes over the sinking plate
    const start = MELTING(t), up = ramp(0.30, 1, start), chill = CHILL(t), gone = 1 - smooth(5.3, 5.65, t), vent = cone[0], sea = S.xR + wave(FRONT), end = sea + slab(S.mid * 2 - S.W)[0];
    const a = slabTop(vent - 0.7 - sea), slope = (slabTop(vent + 0.5 - sea) - a) / 1.2, wet = smooth(0, 0.30, start) * (1 - smooth(0.25, 1, chill));       // wet: how much the hot mantle over the plate melts; up: how far that has come in the crust
    set("uArc", vent, start * gone, a + 0.7 * slope, slope);
    set("uMelt", end, wet, ridgeX(BACK) - F[SLOT.uFire], 0.6 * (wave(BACK) - wave(FRONT)));
    DEPTHS.concat(CHAMBERS).forEach(([x, y, wide, high, shape, from, hot, cold], i) => {
      // (each swells from a small one where its dike ends. In the end the great granite swallows those beside it, and what lies at the Moho is pressed flat)
      const old = cold < 0, big = smooth(from, from + (old ? 0.26 : 0.18), up), k = 0.12 + 0.88 * big, lump = shape === 0;
      put(i, lump ? x * (0.55 + 0.45 * gone) : x, lump ? mix(-0.80, y, gone) : y, wide * k * (0.4 + 0.6 * gone), high * k * (lump ? 0.3 + 0.7 * gone : gone), shape, old ? 0.8 * (1 - smooth(0.45, 1, up)) : hot * (1 - smooth(cold, cold + 0.6, chill)), smooth(0, 0.05, big) * smooth(0, 0.08, gone));
    });
    DIKES.forEach((d, i) => crack(i, d, smooth(d[6], d[6] + 0.12, up), d[7] < 0 ? -d[7] * (1 - smooth(0.55, 0.9, up)) : d[7] * (1 - smooth(0.05 + 0.06 * i, 0.45 + 0.05 * i, chill)), gone));
    DROPS.forEach((d, i) => { const k = way(d); float(i, mix(d[0], d[1], k), mix(a + (d[0] + 0.7) * slope + 0.30, -2.30, k * (0.6 + 0.4 * k)), d[2] * wet * smooth(-0.25, 0.10, end - vent - d[0]), k); });
  }
  /* ── The arrows on the cut face: where they are at a moment ──
     Each lies at a fixed place of its plate and goes with it. They change their way while nobody sees them. */
  const PULLED = 3.0;          // as long as the plates part: this far from the edge of each
  // when they come together: these places of the finished mountains, left and right. (The right one slides a little: the block's end stands close behind it at
  // t = 4, and from t = 5.5 on its plate is too thin for it further in.)
  const PRESSED = [() => 3.1, curve([[4.6, 5.4], [5.5, 6.1]])];
  // how high the middle of the stiff mantle lies there, left and right
  const PULLEDY = [curve([[0, -2.66], [1, -2.36], [2, -2.36], [3, -2.50]]), curve([[0, -2.66], [1, -2.36], [2, -2.36], [3, -2.50]])];
  const PRESSEDY = [curve([[4.4, -2.55], [5.2, -2.60], [6, -3.30]]), curve([[3.3, -2.72], [5.2, -2.75], [6.2, -3.10]])];
  function point_(t) {
    const z = eye[2] < BACK ? BACK : FRONT, wide = S.wide, under = BELT[0] * (1 - S.belt), apart = t < 3.25, gone = 1 - smooth(6.05, 6.3, t);
    // (place, height or how much it is drawn out, which way, how strong)
    const put = (i, a, b, way, on) => F.set([a, b, way, on], SLOT.uDart + i * 4);
    for (let i = 0; i < 2; i++) {
      const side = i * 2 - 1, d = apart ? PULLED : away(side, PRESSED[i](t));
      put(i, plateX(side, d, z), (apart ? PULLEDY : PRESSEDY)[i](t), apart ? side : -side, apart ? smooth(0.12, 0.4, t) * (1 - smooth(2.85, 3.15, t)) : gone * (i ? smooth(3.35, 3.6, t) : smooth(4.45, 4.8, t)));
    }
    // Two on the floor of the old sea, each in its own half, so that at t = 4 and at t = 5 one of them lies where the plate has just bent down. The first
    // is on the left plate, which lies nearly still while the ridge is alive: it shows only when the ridge is gone, with the one on its land. The second is on the
    // floor between ridge and trench, made while the sea opened: a = its distance from the left coast grows with what the ridge makes. s: how far past the trench
    for (let i = 0; i < 2; i++) {
      const a = i ? 2 * S.mid - 0.32 * wide : 1.0 + WIDTH(5) * wide, s = a - S.W + under, k = ramp(-BEND, 1.3, s);
      put(2 + i, a - S.mid - S.offs * offs(z), 1 - 1.1 * S.dip * STEEP * 2 * k * (1 - k), 1, apart ? 0 : (i ? smooth(3.35, 3.6, t) : smooth(4.45, 4.7, t)) * (1 - smooth(2.4, 3.4, s)) * (1 - smooth(5.25, 5.5, t)));
    }
    // hot mantle: straight up, and from t = 3.3 on (when the plates' own arrows no longer say that the ridge spreads) aside under both plates
    const on = smooth(3.3, 3.6, t) * (1 - smooth(4.22, 4.4, t));
    put(4, F[SLOT.uFire] + (z < 0 ? F[SLOT.uMelt + 2] : 0), DEEP(Math.min(t, 3)) + 2.0, on * (1 - smooth(4.08, 4.28, t)), smooth(0.5, 0.85, t) * (1 - smooth(2.85, 3.1, t)) + on);
  }
  /* ── The numbers for the shaders ── */
  function set(name, a, b, c, d) { const o = SLOT[name]; F[o] = a; F[o + 1] = b; F[o + 2] = c; F[o + 3] = d; }
  const WHITE = [1, 1, 1], tint = [1, 1, 1], tinted = (t, k) => { for (let c = 0; c < 3; c++) tint[c] = Math.pow(TONE.uAir[c](t), k); };
  const bySky = (name, table, k, tint, w) => set(name, table[0](high) * k * tint[0], table[1](high) * k * tint[1], table[2](high) * k * tint[2], w);
  function fill(now, t, D) {
    const s = still ? 0 : (now / 1000) % 7200, day = DAY(t), g = SLOT.uSkyA, w = SLOT.uSunC, bright = EXPOSE(high) * LIFT(t), fire = RIFTFIRE(t);
    F.set(VP, 0);
    set("uCam", eye[0], eye[1], eye[2], s);
    set("uSun", sun[0], sun[1], sun[2], 1);
    tinted(t, 0.4);
    bySky("uSunC", SUNLIGHT, day, tint, 0); bySky("uSkyA", SKYLIGHT, day, tint, 0);
    // light thrown back by the ground
    set("uGndA", F[g] * 0.22 + F[w] * 0.045, F[g + 1] * 0.22 + F[w + 1] * 0.040, F[g + 2] * 0.20 + F[w + 2] * 0.032, smooth(1.15, 1.6, t) * (1 - smooth(5.6, 5.9, t)));
    bySky("uDusk", DUSKLIGHT, day, WHITE, HAZE(t) * (0.2 + 0.8 * view[8]));
    tinted(t, 0.7);
    bySky("uTop", AIRTOP, AIR(t), tint, 0); bySky("uHor", AIRGLOW, AIR(t), tint, 0); bySky("uLow", AIRLOW, AIR(t), tint, 0);
    set("uMist", tint[0], tint[1], tint[2], MISTMUCH(t) * view[8]);
    for (const name in TONE) if (name !== "uAir") set(name, TONE[name][0](t), TONE[name][1](t), TONE[name][2](t), TONE[name][3](t));
    // the light behind the block: just over its far edge, a little towards the sun
    const flat = Math.hypot(ahead[0], ahead[2]);
    point[0] = view[0] + ahead[0] / flat * 9; point[1] = mix(0.5, 1.1, S.grow); point[2] = view[2] + ahead[2] / flat * 9; project(point);
    set("uGlow", mix(seen[0], lens[2], 0.5) + 0.5 * (glare[0] * right[0] + glare[1] * right[2]), clamp(seen[1], -0.2, 0.9), 0.80, mix(2.3, 1.7, S.grow));
    set("uMistA", MISTTOP(t), MISTWAVE(t), MISTDEEP(t), 0); set("uMistB", s * 0.0030, s * 0.0011, 0.055, CLOUDS(t));
    set("uFog", D + FOGFROM(t), FOGMUCH(t), S.left, S.right);
    set("uEdge", S.xL, S.xR, S.W, S.mid); set("uForm", S.belt, S.slips[0][0] < 1 ? 1 : 0, S.coast, S.offs);
    set("uSlipA", ...S.slips[0]); set("uSlipB", ...S.slips[1]);
    set("uPush", ...PUSH.map((c) => c(t))); set("uLoad", ...LOAD.map((c) => c(t)));
    // the left plate: beds on the old land, how far its edge has gone in under the right one, how far the seam has stood up, how high ocean floor is squeezed
    const under_ = BELT[0] * (1 - S.belt); set("uPlate", SHELVES(t), under_, STAND(t), TONGUE(t));
    set("uAge", RIFTING(t), PASSIVE(t), ACTIVE(t), S.seabed); set("uGrow", S.grow, S.cool, S.alive, WEDGE(t));
    set("uSea", LEVEL(t), S.dip, t > 3.12 ? S.mid * 2 - S.W + under_ + TAIL : 0, S.hang);
    set("uFire", ridgeX(FRONT), Math.min(Math.max(S.alive, fire * 0.8 * smooth(0.55, 1, t)), 1) * smooth(0.45, 1, t),
      mix(-0.72, -0.62, S.seabed) - 0.30 * S.seabed * (1 - S.alive) * smooth(1.6, 1.2, S.mid) + (t > 3 ? ridgeSink() : 0), fire);
    pour(t); point_(t); docks();
    set("uOld", CAVED[0](t), CAVED[1](t), WORN(t), LAKE(t));
    set("uRift", SHOULDER(t), DEEP(t), PLUTON(t), HOMES(t)); set("uMore", S.half, SNOWLINE(t), VOLCANO(t) * (1 - smooth(5.2, 5.5, t)), BREAK(t));
    set("uView", 2 / size[0], 2 / size[1], bright, 0.85 / bright);          // what glows by itself stays as bright in every step
    set("uLens", lens[0], lens[1], lens[2], lens[3]); set("uSize", NX + 1, NZ, HX, HZ);
    set("uAhead", ahead[0], ahead[1], ahead[2], N); set("uAside", right[0], right[1], right[2], zed[0]); set("uAbove", up[0], up[1], up[2], zed[1]);
    frameShade(D);
    set("uTexel", cell[0], cell[1], glare[0], glare[1]);
    F.set(path, SLOT.uSlab); F.set(cone, SLOT.uCone); F.set(tip, SLOT.uTip);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, F);
  }

  /* ── One frame ── */
  const count = { tris: 0, calls: 0 };
  function did(corners) { count.calls++; count.tris += corners / 3; }
  // While the scene is made ready only one program draws at a time (see the end of create), and all that a picture needs are noted down.
  let alone = null, needed = null, idle = false;
  function on(p) { gl.useProgram(p.id); idle = alone !== null && alone !== p; if (needed) needed.add(p); }
  function use(p, a, b, c, d) { on(p); if (p.at.uPart) gl.uniform4i(p.at.uPart, a, b || 0, c || 0, d || 0); }
  // turned: the last strip first
  function sheet(m, turned) {
    if (idle) return;
    gl.bindVertexArray(m.vao);
    if (!turned) gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
    else for (let k = Math.ceil(m.count / m.strip) - 1; k >= 0; k--) gl.drawElements(gl.TRIANGLES, Math.min(m.strip, m.count - k * m.strip), gl.UNSIGNED_INT, k * m.strip * 4);
    did(m.count);
  }
  function quads(n) { if (idle) return; gl.bindVertexArray(nothing); gl.drawArrays(gl.TRIANGLES, 0, n * 6); did(n * 6); }
  function whole(p, to, w, h) { on(p); if (idle) return; if (to !== undefined) { gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.viewport(0, 0, w, h); } gl.bindVertexArray(nothing); gl.drawArrays(gl.TRIANGLES, 0, 3); did(3); }
  // trees and houses, into the picture (0) or the close shadow (1)
  function small(p, m, into) { on(p); if (idle) return; gl.uniform1i(p.at.uInto, into); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, m.first, m.count, m.each); did(m.count * m.each); }
  function pane(back, far, parts) {
    gl.useProgram(P.pane.id); gl.uniform1f(P.pane.at.uFar, far);
    for (let k = 0; k < parts; k++) { const n = k > 1 ? SEA : cols; use(P.pane, k, back, n, rows); quads(n); }
  }
  /* The cut faces that look one way: 0 front, 1 back, 2 the left end, 3 the right end. k: 0 the left plate, 1 the right one */
  const lines = (way, k, sea) => LINES * (way > 1 ? way + 2 : way * 2 + k + (sea ? 6 : 0));          // where their corners stand in the table
  // so many columns of the sea floor's cut come before the sea floor itself begins (see F_SEACORNERS)
  function edge(k) { const more = k ? (F[SLOT.uSea + 2] > 0 ? TAIL : 0) : F[SLOT.uPlate + 1]; return more > 0 ? Math.ceil(SEA * more / (more + F[SLOT.uMore])) : 0; }
  function corners(way, sea) {
    const mark = way + (sea ? 4 : 0);
    if (cornered[mark]) return;
    cornered[mark] = 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, table); gl.bindVertexArray(nothing);
    for (let k = way === 3 ? 1 : 0; k < (way === 2 ? 1 : 2); k++) {
      if (sea) use(P.seacorners, way, k, lines(way, k, sea), edge(k)); else use(P.corners, Math.min(way, 2), k, lines(way, k), way > 1 ? cols : rows);
      if (idle) continue;
      gl.viewport(0, lines(way, k, sea), (sea ? SEA + 1 : way > 1 ? rows : cols) + 1, LINES); gl.drawArrays(gl.TRIANGLES, 0, 3); did(3);
    }
  }
  function faces(way, sea) {
    const x = way < 2 ? 0 : way * 2 - 5, z = way === 0 ? 1 : way === 1 ? -1 : 0, met = F[SLOT.uPlate + 1], stands = F[SLOT.uPlate + 2];
    // some layers of a face (from .. to), between two columns. faults: where the numbers of the rift stand that its rock was broken by
    const paint = (p, line, a, b, from, to, faults) => {
      if (b <= a) return;
      use(p, line, b - a, a, from); gl.uniform3f(p.at.uFace, x, 0, z); if (p.at.uFaults) gl.uniform1i(p.at.uFaults, faults + 60);
      quads((b - a) * (to - from));
    };
    // what comes over a face that is painted already
    const above = (on) => { if (on) { gl.enable(gl.BLEND); gl.enable(gl.POLYGON_OFFSET_FILL); } else { gl.disable(gl.BLEND); gl.disable(gl.POLYGON_OFFSET_FILL); } };
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.polygonOffset(-1, -1);
    // the rock of plate k: first as it was before the plates met, then as the mountain belt
    const land = (k, line, n, to) => {
      const own = lines(way, k), left = way > 1 ? own : lines(way, 0), before = met < 0.1 || (k && stands < 1);
      if (before) paint(P.cut, line, 0, n, 0, to, own);
      if (met > 0) { above(before); paint(P.thrusts, line, 0, n, 0, k ? to : to - 1, left); paint(P.over, line, 0, n, 0, to, left); above(false); }
      paint(P.deep, line, 0, n, to, to + 1);
    };
    const n = way > 1 ? rows : cols;
    for (let k = way === 3 ? 1 : 0; k < (way === 2 ? 1 : 2); k++) {
      land(k, lines(way, k), n, 4);
      if (sea) {
        const line = lines(way, k, sea), first = edge(k);
        if (k) paint(P.seacut, line, 0, first, 0, 3); else land(k, line, first, 3);
        if (k) paint(P.deep, line, 0, first, 3, 4);
        paint(P.seacut, line, first + 1, SEA + 1, 0, 3); paint(P.deep, line, first + 1, SEA + 1, 3, 4);
      }
    }
    if (way > 1) return;
    // the melt in the crust: under the rift and the ridge (which has the land's edge beside it as long as the sea is narrow), then under the volcanoes
    above(true);
    const from = (ridge) => { gl.useProgram(P.melt.id); gl.uniform1i(P.melt.at.uRidge, ridge); };
    if (F[SLOT.uFire + 1] > 0) {
      from(1);
      for (let k = 0; k < 2; k++) { if (S.mid < 1.2) paint(P.melt, lines(way, k), 0, n, 0, 4); if (sea) paint(P.melt, lines(way, k, sea), edge(k) + 1, SEA + 1, 0, 3); }
    }
    if (F[SLOT.uArc + 1] > 0) { from(0); paint(P.melt, lines(way, 1), 0, n, 0, 4); }
    above(false);
  }
  function shineStep(from, to, first, much) { bind("uScene", from.t); gl.useProgram(P.shine.id); gl.uniform4f(P.shine.at.uStep, 1 / from.w, 1 / from.h, first, much); whole(P.shine, to.f, to.w, to.h); }

  // How much of the last pictures is kept (see F_KEEP). Only while the view moves and nothing else does: when the time runs or the sun moves, what a point
  // looked like before is no longer true. When the view has come to rest it fades out, and the picture is again the one that was just drawn.
  let keep = 0, kept = false;
  const was = new Float32Array(16), eyeWas = [NaN, 0, 0];
  function keeping(D, other) {
    const jump = Math.hypot(eye[0] - eyeWas[0], eye[1] - eyeWas[1], eye[2] - eyeWas[2]);
    for (let k = 0; k < 3; k++) eyeWas[k] = eye[k];
    if (other || still || !(jump < D * 0.25)) keep = 0;
    else if (VP.some((v, k) => Math.abs(v - was[k]) > 1e-6)) keep = 0.85;
    else keep = keep > 0.05 ? keep * 0.8 : 0;
    return keep > 0;
  }

  // the picture that was drawn last, from light to the canvas
  function show() {
    const { soft, shown, shine } = room, enlarge = (t) => { bind("uScene", t); whole(P.enlarge, null, full[0], full[1]); };
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    bind("uScene", shown[0]); bind("uHaze", shown[1]); bind("uBloom", shine[0].t);
    whole(P.print, soft ? soft.f : null, size[0], size[1]);
    if (soft || needed) enlarge((soft || room.scene).t);
    const last = fade > 0 && rooms.find((r) => r.soft && r.shown);
    if (last) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, fade); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); enlarge(last.soft.t); gl.disable(gl.BLEND); }
  }

  let shapeDue = false, skinDue = false;
  const ready = new Float64Array(2).fill(NaN), moment = [0, 0], shaded = new Float32Array(25).fill(NaN), shadeNow = new Float32Array(25), GONE = [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT];
  function frame(now) {
    if (gone()) return false;
    // a new size empties the canvas, so it waits for the picture that fills it again
    if (canvas.width !== full[0] || canvas.height !== full[1]) { canvas.width = full[0]; canvas.height = full[1]; }
    const large = resting && restful, [W, H] = large ? full : want, t = time, narrow = smooth(1.45, 0.95, free[0] / free[1]);
    size[0] = W; size[1] = H;
    build(W, H, full[0]);
    // the large picture comes out of the last small one within a moment
    if (!large) restFrom = NaN; else if (isNaN(restFrom)) restFrom = now;
    fade = large ? clamp(1 - (now - restFrom + 50) / 220, 0, 1) : 0;
    settle(t, narrow);
    const D = aim(now, t, narrow);
    lay(D); fill(now, t, D);
    count.tris = count.calls = 0;
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);

    // The land's shape and skin, only when the time has moved. While it runs they are made in turns, a picture apart, for they take the card the longest
    // and nobody sees that the heights are one picture old.
    moment[0] = t; moment[1] = narrow;
    const atOnce = still || needed || isNaN(ready[0]), later = changed(ready, moment), anew = later || shapeDue || skinDue, skinNow = atOnce ? later : skinDue;
    if (later) { whole(P.rows, faultsTo, 10, NZ); shapeDue = true; }
    if (shapeDue && (atOnce || !skinNow)) {
      const p = F[SLOT.uAge + 1] < 1 ? P.shape : P.shapelater;
      // (the floors of the calderas first; what is drawn into must not be looked at meanwhile)
      bind("uFloors", skinTex); gl.useProgram(p.id); gl.uniform1i(p.at.uFirst, 1); whole(p, floorsTo, 2, 1);
      bind("uFloors", floorsTex); gl.uniform1i(p.at.uFirst, 0); whole(p, shape, NX + 1, NZ);
      shapeDue = false; skinDue = true;
    }
    if (skinNow) { whole(P.skin, skin, NX + 1, NZ); bind("uSkin", skinTex); if (!idle) gl.generateMipmap(gl.TEXTURE_2D); skinDue = false; }
    if (anew) { shaded[0] = NaN; cornered.fill(0); }
    const open = t > 1.12, sea = open && t < 5.72, front = eye[2] > FRONT, back = eye[2] < BACK, ways = [front, back, eye[0] < F[SLOT.uFog + 2] + 1, eye[0] > F[SLOT.uFog + 3] - 1];
    ways.forEach((seen_, way) => { if (seen_) { corners(way); if (open && way < 2) corners(way, true); } });
    // the shadows, only when the land or the sun's pictures have moved
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const homes = HOMES(t) > 0;
    for (let k = 0; k < 24; k++) shadeNow[k] = F[SLOT.uShade + k];
    if (changed(shaded, shadeNow)) {
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 2); gl.viewport(0, 0, N, N);
      for (let m = 0; m < 2; m++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, shades[m]); on(P.landshade); if (!idle) gl.clear(gl.DEPTH_BUFFER_BIT);
        for (let k = 0; k < 2; k++) { use(P.landshade, k, cols + 1); gl.uniform1i(P.landshade.at.uInto, m + 1); sheet(m ? M.coarse : M.land); }
        if (homes && m === 0) { for (const w of M.woods) small(P.smallshade, w.afar, 1); for (const h of M.homes) small(P.homeshade, h, 1); }
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, room.smooth); gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    // The land, nearest strips first and without the sides of hills that look away, so that what a ridge hides is not painted.
    // Both plates count their columns from the middle, so they are mirrored.
    const first = ahead[0] > 0 ? 0 : 1, paint = F[SLOT.uGrow] > 0 ? P.mountains : P.land;
    gl.enable(gl.CULL_FACE);
    for (const k of [first, 1 - first]) { gl.frontFace(k ? gl.CCW : gl.CW); use(paint, k, cols + 1); sheet(M.land, k === first); }
    gl.disable(gl.CULL_FACE); gl.frontFace(gl.CCW);
    if (sea) for (let k = 0; k < 2; k++) { use(P.seabed, k, SEA + 2); sheet(M.sea); }
    ways.forEach((seen_, way) => { if (seen_) faces(way, open && way < 2); });
    if (homes) { for (const w of M.woods) small(P.small, Math.hypot(eye[0] - w.at[0], eye[2] - w.at[1]) < 2.6 ? w.close : w.afar, 0); for (const h of M.homes) small(P.home, h, 0); }
    whole(P.sky);

    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const wet = LEVEL(t) > -1 && t < DRY;
    if (wet) { if (!front) pane(0, 1, open ? 4 : 2); if (!back) pane(1, 1, open ? 4 : 2); }         // the far wall of the sea
    // the islands come over all that lies behind them: their foot fades (welded on they stay until the mountains have buried them)
    if (open && S.grow < 0.45) { use(P.isle, ISLET); for (const k of eye[2] > 0 ? ISLES_BACK : ISLES_FRONT) if (isle(k)) { gl.uniform4fv(P.isle.at["uIsle[0]"], island); sheet(M.isle); } }
    if (wet) {
      use(P.water, 0, 0, 1, WAVES); quads(WAVES);
      gl.depthMask(false);
      if (front) pane(0, 0, open ? 4 : 2); if (back) pane(1, 0, open ? 4 : 2);           // the clear cut through it
    }
    gl.depthMask(false);
    if (VOLCANO(t) + RIFTFIRE(t) > 0.01) { use(P.puff, PUFFS); gl.uniform4f(P.puff.at.uAt, 0, 0, 0, 0); quads(PUFFS * CONES); }
    const smoke = 0.6 * smooth(2.9, 3.05, t) * (1 - smooth(3.5, 4, t));
    if (smoke > 0) { peak(0); use(P.puff, PUFFS); gl.uniform4f(P.puff.at.uAt, point[0], point[1] - 0.06, point[2], smoke); quads(PUFFS); }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, room.smooth); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, room.scene.f);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, GONE);

    const haze = room.haze, shine = room.shine;
    whole(P.haze, haze[0].f, haze[0].w, haze[0].h);
    for (let k = 0; k < 2; k++) { bind("uHaze", haze[k].t); gl.useProgram(P.soften.id); gl.uniform2f(P.soften.at.uStep, 1 - k, k); whole(P.soften, haze[1 - k].f, haze[0].w, haze[0].h); }
    bind("uHaze", haze[0].t);
    for (let k = 0; k < 4; k++) shineStep(k ? shine[k - 1] : room.scene, shine[k], k ? 0 : 1, 1);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let k = 3; k > 0; k--) shineStep(shine[k], shine[k - 1], 0, 0.8);
    gl.disable(gl.BLEND);
    bind("uScene", room.scene.t); room.shown = [room.scene.t, haze[0].t];
    if ((keeping(D, anew) && !large) || needed) {
      if (!room.past.length) remember();
      const [past, next] = room.past;
      bind("uScene", room.scene.t); bind("uPast", past.t); gl.useProgram(P.keep.id); gl.uniformMatrix4fv(P.keep.at.uWas, false, was); gl.uniform1f(P.keep.at.uKeep, kept ? keep : 0);
      whole(P.keep, next.f, W, H);
      room.shown = [next.t, noMist]; room.past.reverse();
      kept = true;
    } else kept = false;
    was.set(VP);
    show();
    gl.bindVertexArray(null);
    scene.stats.calls = count.calls; scene.stats.tris = Math.round(count.tris);
    return flying || !still;
  }

  /* ── Places of the names ── */
  // when a name shows: [from, to], fading over 0.2 at each end
  const SHOWN = {
    crustparts: [-1, 0.08], layers: [-1, 0.25], riftvalley: [0.75, 1.3], faults: [0.75, 1.3], thinned: [0.75, 1.3], melt: [0.75, 1.35],
    caldera: [1.75, 2.5], neck: [1.75, 2.3], baremantle: [1.75, 2.3], blocks: [1.75, 2.3], newcrust: [1.95, 2.4], sediment: [2.75, 3.3], islands: [2.85, 4.4], ridge: [2.6, 4.25], shelf: [2.6, 3.4], trench: [3.7, 5.2], slab: [3.75, 5.2], arc: [3.8, 5.2],
    chamber: [3.85, 5.2], dikes: [3.85, 5.2], wedge: [4.6, 5.4], terrane: [4.95, 5.35], suture2: [5.85, 6.4], root: [5.85, 6.4], pluton: [5.85, 6.4], foreland: [5.9, 6.4],
  };
  const shows = (id, t) => smooth(SHOWN[id][0] - 0.2, SHOWN[id][0], t) * (1 - smooth(SHOWN[id][1], SHOWN[id][1] + 0.2, t));
  function at(x, y, z) { point[0] = x; point[1] = y; point[2] = z; }
  // a point of the sea floor: a = distance from the left coast now, down: how far under its surface
  function seabed(a, z, down) {
    const s = a - S.W, c = slab(s), bend = s < -BEND ? 0 : c[2];
    at(S.xR + (s < -BEND ? s : c[0]) + wave(z) - Math.sin(bend) * down, floorY(Math.abs(a - S.mid - S.offs * offs(z)), s) + c[1] - Math.cos(bend) * down, z);
  }
  function peak(k) { const h = isle(k); seabed(island[0], island[1], -h); }
  function locate(id) {
    const p = range.places[id];
    switch (id) {
      case "riftvalley": return at(plateX(-1, 0, 0.4), -0.42, 0.4);
      case "faults": return at(plateX(1, 2.42, FRONT), 0.18, FRONT);
      case "thinned": return at(plateX(1, 1.50, FRONT), -0.92, FRONT);
      case "melt": return at(F[SLOT.uFire] + 0.05, F[SLOT.uFire + 2] - 0.10, FRONT);
      // the margins (11-margin.js): where the crust of the lower plate gets thin, the bare mantle past the last block of the other, and one of its blocks on the land
      case "neck": return seabed(-0.35, FRONT, 0.15);
      case "baremantle": return seabed(S.W - Math.min(0.80, S.W / 2), FRONT, 0.07);
      case "blocks": return at(S.xR + wave(FRONT) + 1.70, -0.62, FRONT);
      case "newcrust": return seabed(S.mid + clamp(S.W / 2 - 1.09, 0.03, 0.3), FRONT, 0.18);          // (at first there is little of it)
      case "sediment": return seabed(0.95, FRONT, -0.04);
      case "ridge": return seabed(S.mid + S.offs * offs(0.2), 0.2, 0);
      case "islands": return peak(1);
      case "terrane": { isle(0); const z = ISLES[0][1], s = dock.at; return at(S.xR + s + slab(0)[0] * S.hang + wave(z) * (1 - smooth(0, 7, s)), 0.34, z); }          // the nearest
      case "caldera": return at(cone[OLDFIRE[0] * 4], 0.22, cone[OLDFIRE[0] * 4 + 1]);
      case "shelf": return at(plateX(-1, 1.45, 0.6), -0.12, 0.6);
      case "trench": return seabed(S.W, FRONT, 0);
      case "slab": return seabed(S.W + 2.4, FRONT, 0.17);
      case "arc": return at(cone[8], 0.42 + 0.86 * cone[10], cone[9]);
      case "chamber": return at(cone[0] + 0.12, -0.96, FRONT);
      case "dikes": return at(cone[0] - 0.26, -0.12, FRONT);
      case "wedge": return at(plateX(1, 0.62, FRONT), -0.92, FRONT);
      case "suture2": return at(S.xR + 0.70, -0.12, FRONT);
      case "root": return at(S.xR + 0.55, -2.68, FRONT);
      case "pluton": return at(S.xR + 2.45, 0.42, FRONT);
      case "foreland": return at(plateX(-1, away(-1, 6.6), FRONT), -0.12, FRONT);
    }
    if (!p) return;
    // the river is a long one: on the map its name stands further up, where there is room for it
    const k = id === "river" ? 1 - mix(left === id, visit === id, flown) : 0, x = mix(p.x, -5.5, k), z = mix(p.z, 0.115, k);
    at(x, lookNew(range, x, z) + 0.04, z);
  }
  // is the view from the eye to a place in the mountains free?
  function clear(p) {
    let worst = 1;
    for (let i = 1; i < 40; i++) {
      const k = (i / 40) ** 1.5, x = mix(p[0], eye[0], k), y = mix(p[1] + 0.03, eye[1], k), z = mix(p[2], eye[2], k);
      if (z > FRONT || Math.abs(x) > 12 || y > 3.2) break;
      worst = Math.min(worst, 1 - smooth(0.0, 0.08, lookNew(range, x, z) - y));
    }
    return worst;
  }

  /* The layers of the old continent, for the names and the brackets beside them. They lie flat all the way round the block, so they are the same on every
     side of it. The names stand at the right end of the side that is seen to the right on the screen, for beside that there is only air; if that side is seen
     very much from the end, on the one to the left of it. While they change sides they fade. */
  const LAYERS = [0.27, -0.95, -2, -3.35, -3.95];          // the surface, the lower crust, the Moho, the foot of the stiff mantle, and well down in the hot one
  const ring = [[0, 0], [0, 0], [0, 0], [0, 0]], ringAt = [0, 0, 0, 0], AMID = -1.6;
  const acrossOf = (p, y) => VP[0] * p[0] + VP[4] * y + VP[8] * p[1] + VP[12], depthOf = (p, y) => VP[3] * p[0] + VP[7] * y + VP[11] * p[1] + VP[15];
  // Where the layers are on the screen, x (px) to the right of the right end of that side: beside it as at the end itself, to the left of it (x < 0) where they
  // are seen there. out.x, out.y: the upper side of each layer, straight down through them all; out.corner: where the side ends, out.end: where the block does,
  // out.within: 1 when there is so much of the next side to the right of it that brackets do not belong there.
  function section(x, out) {
    out.on = out.parts = 0;
    if (time > 0.5) return out;
    ring[0][0] = ring[3][0] = S.right; ring[1][0] = ring[2][0] = S.left; ring[0][1] = ring[1][1] = FRONT; ring[2][1] = ring[3][1] = BACK;
    for (let k = 0; k < 4; k++) {
      const w = depthOf(ring[k], AMID);
      if (w < 0.3) return out;           // (behind the eye)
      ringAt[k] = (acrossOf(ring[k], AMID) / w + 1) * 0.5 * cssW;
    }
    let k = ringAt.indexOf(Math.max(...ringAt));
    const end = out.end = ringAt[k], first = end - ringAt[(k + 1) % 4], share = first / (end - Math.min(...ringAt)), past = share < 0.33;
    if (past) k = (k + 1) % 4;
    const corner = out.corner = ringAt[k], beside = Math.max(x, 0), goal = corner + x - beside;
    out.within = past ? smooth(12, 60, first) : 0;
    out.on = (past ? 1 - smooth(0.29, 0.325, share) : smooth(0.335, 0.37, share)) * shows("layers", time);
    out.parts = out.on * shows("crustparts", time);
    for (let n = 0; n < 2 && goal < ringAt[(k + 1) % 4] && ringAt[(k + 2) % 4] < ringAt[(k + 1) % 4]; n++) k = (k + 1) % 4;          // round the next corner
    const a = ring[k], b = ring[(k + 1) % 4], X = goal / cssW * 2 - 1, n = acrossOf(a, AMID), w = depthOf(a, AMID);
    const s = clamp((X * w - n) / (acrossOf(b, AMID) - n - X * (depthOf(b, AMID) - w)), 0, 1);
    for (let i = 0; i < LAYERS.length; i++) {
      at(mix(a[0], b[0], s), LAYERS[i], mix(a[1], b[1], s)); project(point);
      out.x[i] = (seen[0] + 1) * 0.5 * cssW + beside; out.y[i] = (1 - seen[1]) * 0.5 * cssH;
    }
    return out;
  }

  function fit() {
    want[0] = Math.max(2, Math.round(cssW * dpr * q)); want[1] = Math.max(2, Math.round(cssH * dpr * q));
    restful = atRest > dpr * q * 1.06;          // (a few points more are not worth two sizes)
    full[0] = restful ? Math.max(2, Math.round(cssW * atRest)) : want[0]; full[1] = restful ? Math.max(2, Math.round(cssH * atRest)) : want[1];
    free[0] = Math.max(cssW - cover[1] - cover[3], 1); free[1] = Math.max(cssH - cover[0] - cover[2], 1);
  }
  const scene = {
    stats: { tris: 0, calls: 0 },
    // ratio: points to a px while something moves (quality takes some of them away). calm: points to a px when nothing does; then the canvas has so many,
    // and the pictures with fewer are enlarged to it.
    resize(w, h, ratio, calm) { cssW = Math.max(w, 1); cssH = Math.max(h, 1); dpr = ratio || 1; atRest = calm || 0; fit(); },
    quality(k) { q = clamp(k, 0.4, 1); fit(); },
    // nothing moves but the mist, the smoke and the water: from the next picture on they have all their points, until it is told otherwise
    rest(on) { resting = !!on; },
    time(t) { time = clamp(+t || 0, 0, 7); },
    orbit(a, b) { yaw = a || 0; pitch = b || 0; },
    zoom(k) { near = clamp(+k || 1, 0.3, 6); },
    insets(top, r, bottom, left) { cover[0] = top || 0; cover[1] = r || 0; cover[2] = bottom || 0; cover[3] = left || 0; fit(); },
    place(id) {
      const to = VISITS[id] && range.places[id] ? id : null;
      if (to === visit) return;
      from.set(view); left = visit; visit = to; flight = -1; flying = true; flown = 0;
    },
    // The ground under the words that stand on the picture, as a small map of the whole of it: w x h points of four bytes, the top row first. What the
    // bytes say is in F_PRINT. again: the picture that was drawn last is printed once more with it, which costs next to nothing.
    veil(map, w, h, again) {
      if (gone()) return;
      if (w === veil.w && h === veil.h) { bind("uVeil", veil.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, RGBA, U8, map); }
      else { gl.deleteTexture(veil.tex); Object.assign(veil, { w, h, tex: texture("uVeil", gl.RGBA8, w, h, RGBA, U8, map, gl.LINEAR) }); }
      if (again && room.shown) { gl.bindVertexArray(nothing); show(); }
    },
    // How long a picture of this size takes here while the time runs, in ms: some are drawn, and the card is waited for. Of two moments that ask for much,
    // the slower one counts. NaN: the card has let go of the scene. calm: how long a picture at rest takes.
    async cost(calm) {
      const run = async (n) => {
        const from = performance.now();
        for (let k = 0; k < n; k++) { if (!calm) time += 1e-4; frame(from); }
        await caughtUp(true);
        return (performance.now() - from) / n;
      };
      let most = 0;
      if (calm) { const was = resting; resting = true; time = 3; await run(1); most = await run(1); resting = was; }
      else for (const t of [1.5, 5.9]) if (most < 60) {
        time = t; await run(2);          // (the first ones are always slower)
        const ms = await run(2);
        most = Math.max(most, ms < 60 ? Math.min(ms, await run(4)) : ms);
      }
      ready[0] = NaN;
      return gone() ? NaN : most;
    },
    // ends every easing and flight at once, for still pictures
    still() { flying = false; flown = 1; eyeWas[0] = NaN; },
    frame,
    anchor(id, out) {
      const span = SHOWN[id], t = time, on = span ? shows(id, t) : range.places[id] ? smooth(6.65, 6.95, t) : 0;
      out.on = 0;
      if (on <= 0) return out;
      locate(id);
      if (!project(point)) return out;
      out.x = (seen[0] + 1) * 0.5 * cssW; out.y = (1 - seen[1]) * 0.5 * cssH;
      out.on = Math.abs(seen[0]) > 1.05 || Math.abs(seen[1]) > 1.05 ? 0 : span ? on : on * clear(point);
      return out;
    },
    section,
    destroy() { const l = gl.getExtension("WEBGL_lose_context"); if (l) l.loseContext(); },
  };
  // until the card has done all that it was asked for. quick: asks for it all the time
  async function caughtUp(quick) {
    const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), from = performance.now();
    gl.flush();
    do await (quick ? tick() : breathe()); while (mark && !gone() && gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - from < 20000);
    gl.deleteSync(mark);
  }
  // A card makes a program ready the first time it draws with it, and that takes a while. So all of them draw now, on a picture of two by two points, and not
  // when the reader scrolls to the sea, the first volcano or the village. One at a time, and each waits for the one before it: a browser that hears nothing
  // from the card for some seconds takes it for hung, and then the whole scene is gone.
  const known = new Set();
  for (const t of [1, 4.5, 5.6, 7]) {
    time = t; needed = new Set(); alone = 0; frame(0);
    for (const p of [...needed]) if (!known.has(p)) {
      known.add(p); alone = p; ready[0] = NaN; frame(0);
      await caughtUp();
      if (options.told) options.told(known.size / made.length);
    }
  }
  alone = needed = null; ready[0] = NaN;
  time = 0;
  return gone() ? null : scene;
}

window.WilsonScene = { create };
})();
