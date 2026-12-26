/*
 * The Wilson cycle in 3D (geologi.html).
 *
 * A block of the Earth's crust, cut open at the front, in which one ocean
 * opens, grows old and closes again. The mountains it leaves behind are then
 * a map to look around in. wilson.js (the page) decides the time, the hour of
 * the day and the camera's turn, and draws the text; this file only draws the
 * picture.
 *
 * Plain WebGL2, no library. Two landscapes come from the file
 * assets/3d/wilson-land.bin (worn down by water and ice in a program of their
 * own): the old plain and the finished mountains. Everything between them is
 * worked out here from one number, the width of the ocean.
 *
 *   X runs across the plates (left plate X < 0, right plate X > 0, they meet
 *   at X = 0), Y up with the sea at 0, Z along the coast. The cut face is the
 *   plane Z = 5. "d" is the distance from a plate's edge, "s" the distance
 *   along the sea floor past the trench (so s > 0 has gone down).
 *
 * How a picture is made:
 *   shape    the height of every point of the land at this moment, into a texture
 *   skin     how that land slopes, into another one
 *   shade    the block as the sun sees it: what the sun cannot see lies in shadow
 *   scene    land, sea floor, cut faces, trees, water, smoke
 *   haze     mist along every line of sight, with the shadows in it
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
const BELT = [3, 0.9];               // how much wider it was before (left, right): the plate that goes under is squeezed most
const VENT = 2.55;    // the volcanoes, X as in the finished mountains, where the granite comes out later
const BEND = 1.7;     // the sea floor starts to bend this far from the trench
const STEP = 0.5, POINTS = 24;   // the points the sinking plate is drawn through
const STEEP = 0.72;   // how steeply it goes down in the end (radians)
const LOW = -2.6, SPAN = 6.4;    // the heights the shape texture can hold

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
const WIDTH = curve([[1.12, 0], [2, 0.17], [3, 1], [3.25, 1], [4, 0.55], [5, 0.2], [5.7, 0]]);
const TRENCH = curve([[3.25, 1], [4, 0.36], [5, 0.17], [5.7, 0]]);   // where the trench lies, share of half the greatest width
const RIFT = curve([[0.12, 0], [1, 1]]);
const PASSIVE = curve([[1.12, 0], [2, 1]]);
const SHOULDER = curve([[1.12, 0.26], [2, 0.20], [3, 0.03]]);   // the high edges of the rift wear down
const ACTIVE = curve([[3.2, 0], [4, 1]]);
const SEABED = curve([[1.05, 0], [1.5, 1]]);
const SQUEEZE = curve([[5.25, 1], [6.25, 0]]);
const UNFOLD = curve([[5.3, 0], [6.3, 1]]);
const COAST = curve([[5.5, 1], [6.5, 0]]);
const GROW = curve([[5.25, 0], [6, 0.72], [6.6, 1]]);
const COOL = curve([[3.25, 0], [4, 4.5], [5, 6]]);
const ALIVE = curve([[1, 0], [1.3, 1], [3.15, 1], [3.9, 0]]);
const WEDGE = curve([[4.1, 0], [5, 0.8], [5.45, 1], [6, 0]]);
const LEVEL = curve([[0.35, -1.1], [0.8, -0.42], [1.15, -0.39], [1.75, 0], [5.6, 0], [6, -0.6]]);
const DIP = curve([[3.2, 0], [3.8, 1]]);
const BREAK = curve([[5.9, 0], [6.8, 1]]);
const HANG = curve([[5.65, 1], [6, 0]]);
const TILT = curve([[5.3, 1], [5.6, 0]]);
const VOLCANO = curve([[3.5, 0], [4, 1], [5.2, 1], [5.75, 0]]);
const PLUTON = curve([[4.2, 0], [5.6, 1]]);      // melt that stays down in the crust turns to granite
const RIFTFIRE = curve([[0.55, 0], [1, 1], [1.5, 1], [2.3, 0]]);
const HOMES = curve([[6.35, 0], [6.8, 1]]);
const DEEP = curve([[0, -5.9], [1, -5.3], [2, -4.9], [3, -4.7], [4, -5.9], [5, -6.0], [6, -5.7], [7, -5.7]]);   // where the block is lost in the dark

// The volcanoes: X and Z as in the finished mountains, height, radius. The first one stands in the cut.
const COASTFIRE = [[VENT, 5, 0.86, 1.80], [2.36, 2.25, 0.60, 1.40], [2.82, -0.55, 0.90, 1.95], [2.36, -3.2, 0.52, 1.30], [2.80, -5.9, 0.84, 1.80], [2.45, -8.6, 0.58, 1.40]];
const RIFTCONES = [[2.05, 0.2, 0.40, 0.95], [-0.52, 2.7, 0.17, 0.42], [-1.95, -3.4, 0.36, 0.85], [0.56, -5.2, 0.15, 0.36]];
const CONES = COASTFIRE.length + RIFTCONES.length;

/* ── Shaders ──
   #rrggbb in a shader is a colour as on screen; it is turned into light when the shader is made */
// One block of numbers shared by all programs, filled once per frame (see fill, further down).
const SLOTS = ["uCam", "uSun", "uSunC", "uSkyA", "uGndA", "uDusk", "uTop", "uHor", "uLow", "uGlow", "uMist", "uMistA", "uMistB", "uFog",
  "uEdge", "uForm", "uAge", "uGrow", "uSea", "uFire", "uArc", "uLandA", "uLandB", "uWood", "uSand", "uStone", "uView", "uMore", "uLens", "uRift",
  "uSize", "uAhead", "uAside", "uAbove", "uTexel"];
const ARRAYS = [["uShade", 6], ["uSlab", POINTS], ["uCone", CONES], ["uTip", CONES]];
const FRAME = `layout(std140) uniform Frame { mat4 uVP; ${SLOTS.map((s) => "vec4 " + s + ";").join(" ")} ${ARRAYS.map(([s, n]) => `vec4 ${s}[${n}];`).join(" ")} };`;
const MAPS = ["uNoise", "uBump", "uWave", "uHigh", "uShape", "uSkin", "uSpread", "uKindA", "uKindB", "uGrid", "uShadow", "uScene", "uDepth", "uHaze", "uBloom", "uCones"];

const NUMBERS = { FRONT, BACK, INNER, LEFT: BELT[0], RIGHT: BELT[1], BEND, STEP, LOW, SPAN };
const HEAD = `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp usampler2D;
precision highp sampler2DArrayShadow;
${Object.keys(NUMBERS).map((k) => `#define ${k} (${NUMBERS[k].toFixed(3)})`).join("\n")}
#define POINTS ${POINTS}
#define CONES ${CONES}
${FRAME}
uniform sampler2D uNoise, uBump, uWave, uShape, uSkin, uSpread, uKindA, uKindB, uGrid, uCones;
uniform ivec4 uSeam;         // columns of the shape texture: X = 0 on the left plate; of the file: X = -6 and 6
float ramp(float a, float b, float x) { return clamp((x - a) / (b - a), 0.0, 1.0); }
float soft(float a, float b, float x) { float k = ramp(a, b, x); return k * k * (3.0 - 2.0 * k); }
// a height is kept in three bytes
vec3 packed(float y) {
  float v = floor(clamp((y - LOW) / SPAN, 0.0, 1.0) * 16777215.0), a = floor(v / 65536.0), b = floor((v - a * 65536.0) / 256.0);
  return vec3(a, b, v - a * 65536.0 - b * 256.0) / 255.0;
}
float height(ivec2 i) {
  return dot(floor(texelFetch(uShape, i, 0).rgb * 255.0 + 0.5), vec3(65536.0, 256.0, 1.0)) / 16777215.0 * SPAN + LOW;
}
// t: column and row of the shape texture
float tall(vec2 t) {
  ivec2 i = ivec2(t); vec2 f = t - vec2(i);
  return mix(mix(height(i), height(i + ivec2(1, 0)), f.x), mix(height(i + ivec2(0, 1)), height(i + ivec2(1, 1)), f.x), f.y);
}
`;

// Where everything is. The same sums stand in JS further down.
const PLACE = `
// both coasts follow the same wavy line, so they fit each other
float wave(float z) { return uForm.z * (0.40 * sin(z * 0.62 + 0.9) + 0.18 * sin(z * 1.43 + 2.2)); }

// distance from the plate's edge (d0: in the finished mountains) with the belt this wide and the outer land folded out this far
float spread(float side, float d0, float belt, float outer) {
  float i = min(d0, INNER);
  return i + belt * (side < 0.0 ? LEFT : RIGHT) * soft(0.0, 5.0, i) + (d0 - i) * outer;
}
float away(float side, float d0) { return spread(side, d0, uForm.x, uForm.y); }      // at this moment

// the plate on its way down: along, down, angle
vec3 slab(float s) {
  float k = clamp((s + BEND) / STEP, 0.0, float(POINTS) - 1.001);
  int i = int(k);
  return mix(uSlab[i].xyz, uSlab[i + 1].xyz, k - float(i));
}
float along(float s) { return s < -BEND ? s : slab(s).x; }
// how much the rock leans, this far down (0 at the Moho, 1 at the plate's lower side, which bends more gently)
float lean(float s, float down) { return mix(slab(s).z, 0.5 * (slab(s - 1.0).z + slab(s + 1.0).z), soft(0.0, 1.0, down)); }

float plateX(float side, float d, float z) {
  float x;
  if (side > 0.0) x = uEdge.y + d + slab(0.0).x * uSea.w;
  else { float s = -uEdge.z - d; x = uEdge.y + mix(s, along(s), uSea.w); }
  return x + wave(z) * (1.0 - soft(0.0, 7.0, d));
}

// the ridge steps aside along three long cracks (transform faults)
float offs(float z) { return 0.55 * soft(1.28, 1.12, z) - 0.95 * soft(-2.22, -2.38, z) + 0.7 * soft(-5.92, -6.08, z); }

// depth of the sea floor, q = distance from the ridge, s = distance past the trench
float floorY(float q, float s) {
  q = max(q, 0.0);
  float y = -(0.44 + 0.27 * sqrt(q + uGrow.y)) - 0.10 * uGrow.z * exp(-q * q * 60.0);
  return mix(-0.5, y, uAge.w) + uSea.y * (0.05 * exp(-(s + 1.5) * (s + 1.5) * 4.0) - 0.16 * exp(-s * s * 2.5));      // a low swell, then the trench
}
// the floor of the rift valley goes up and down: several long lakes
float lows(float z) { return (1.0 - uAge.w) * 0.10 * sin(z * 0.8 + 0.7); }
float edgeQ(float side, float z) { return abs((side > 0.0 ? uEdge.z : 0.0) - uEdge.w - uForm.w * offs(z)); }
float edgeY(float side, float z) {
  if (side > 0.0) return floorY(edgeQ(side, z), 0.0) + slab(0.0).y + lows(z);
  return floorY(edgeQ(side, z), -uEdge.z) + slab(-uEdge.z).y + lows(z);
}
// The old crust under the beds of the finished mountains, before folds and thrusts: flat in front of them, deeper the further in
float bottom(float X) { return X < -5.6 ? -0.42 * ramp(-12.0, -5.6, X) : -0.42 - 0.10 * (X + 5.6); }
// how far the mountains have come here: they start where the plates meet
float grown(float d0) { return soft(0.0, 1.0, (uGrow.x - 0.07 * min(d0, 6.0)) / 0.58); }

// The rift is a valley in steps, blocks that have slid down and tilted: heights at the breaks between them, from the middle outwards
float stairs(float d, vec4 a, vec4 b) {
  float y = mix(mix(a.x, a.y, ramp(0.0, 0.29, d)), a.z, ramp(0.29, 0.47, d));
  y = mix(mix(y, a.w, ramp(0.47, 0.77, d)), b.x, ramp(0.77, 1.01, d));
  return mix(mix(mix(y, b.y, ramp(1.01, 1.29, d)), b.z, ramp(1.29, 1.63, d)), b.w, ramp(1.63, 2.2, d));
}
// The faults of the rift wander, and rain has cut gullies into their steps.
float stray(float side, float d, float z) {
  float w = soft(0.0, 0.3, d) * soft(2.3, 1.6, d);
  if (w <= 0.0) return d;
  float a = textureLod(uNoise, vec2(z * 0.11 + side * 0.31, d * 0.05), 1.0).b, b = textureLod(uNoise, vec2(z * 0.31, d * 0.15 + side * 0.2), 2.5).b;
  return d + w * (0.10 * sin(z * 1.15 + d * 2.6 + side * 1.9) + 0.28 * (a - 0.45) + 0.15 * (b - 0.45));
}

// Volcanoes: three from the file, side by side in a texture, each turned its own way
float cones(vec2 w) {
  float y = 0.0;
  for (int i = 0; i < CONES; i++) {
    vec4 c = uCone[i];
    vec2 e = (w - c.xy) / c.w, t = vec2(cos(float(i) * 2.4), sin(float(i) * 2.4));
    if (c.z > 0.0 && dot(e, e) < 1.0)
      y = max(y, c.z * textureLod(uCones, vec2((float(i % 3) + 0.5 + (e.x * t.x - e.y * t.y) * 0.4717) / 3.0, 0.5 + (e.x * t.y + e.y * t.x) * 0.4717), 0.0).r);
  }
  return y;
}

// A point of the sea floor. f: 0 at the coast .. 1 at the ridge, right: 0 left half, 1 right half, row: the file's row at z
struct Sea { vec3 at; float q; float s; float m; };
Sea sea(float f, float right, float z, float row) {
  float o = offs(z) * (right > 0.5 ? -1.0 : 1.0);
  float ridge = uEdge.w + uForm.w * o;                  // the ridge, seen from this coast
  float m = f * (uMore.x + o);                          // this piece of floor, for ever
  float p = min(m, ridge);                              // not born yet: still at the ridge
  float a = right > 0.5 ? 2.0 * uEdge.w - p : p;
  Sea r;
  r.m = m; r.q = ridge - p; r.s = a - uEdge.z;
  vec3 c = slab(r.s);
  r.at = vec3(uEdge.y + (r.s < -BEND ? r.s : c.x) + wave(z), floorY(r.q, r.s) + c.y + lows(z), z);
  // when the plates meet, their edges take the last of the sea floor with them on their way up
  float a0 = tall(vec2(uSeam.x, row)) - edgeY(-1.0, z), a1 = tall(vec2(uSeam.x + 1, row)) - edgeY(1.0, z);
  r.at.y += mix(a0, a1, ramp(-max(uEdge.z, 1e-4), 0.0, r.s)) * ramp(0.35, 0.08, r.s);
  return r;
}
`;

// The land before the collision. H: final height, b: old height, r: how far the final land rises over its surroundings.
const EARLY = `
float riftY(float side, float d, float z, float b, float r) {
  float low = -0.5 + lows(z); vec3 k = 0.5 + 0.5 * sin(z * vec3(0.93, 0.71, 0.55) + side * vec3(0.8, -0.9, 0.7) + vec3(3.2, 4.3, 5.1));      // no block sinks as far all the way along
  float y = stairs(d, vec4(low, low + 0.05, mix(low + 0.08, -0.20, k.x), mix(-0.38, -0.34, k.x)), vec4(mix(-0.27, 0.0, k.y), mix(-0.24, -0.15, k.y), b + mix(0.02, 0.36, k.z), b + mix(0.08, 0.22, k.z)));
  return mix(y, b, ramp(2.2, 4.2, d)) + r * 0.22 * soft(1.35, 1.9, d) * soft(4.4, 2.4, d);
}

float before(float side, float d, float z, float b, float r) {
  float e = edgeY(side, z), bend = 0.0, rough = textureLod(uNoise, vec2(z, d) * 0.21 + side * 0.17, 0.0).r - 0.5;
  if (side < 0.0 && uEdge.z + d < BEND) bend = slab(-uEdge.z - d).y - slab(-uEdge.z).y * (1.0 - ramp(0.0, BEND - uEdge.z, d));
  float y = mix(b, riftY(side, stray(side, d, z), z, b, r), uAge.x);
  // a quiet coast: steep foot, wide shallow shelf, low shore; the edges of the old rift stand behind it as hills
  float k = d + (0.13 * sin(z * 1.7 + side) + 0.12 * sin(z * 0.63 + side * 2.0) + 0.42 * rough) * soft(0.5, 1.6, d);
  float p = mix(e, -0.30, soft(0.05, 1.05, k));
  p = mix(p, -0.045, soft(0.7, 2.0, k));
  p = mix(p, b * mix(0.45, 1.0, soft(2.4, 4.4, d)) + uRift.x * (1.0 - ramp(2.5, 4.4, d)) * (1.0 + 1.9 * r), soft(1.85, 2.7, k));
  y = mix(y, p, uAge.y);
  if (d < 0.001) y = mix(b, e, uAge.x);
  if (side > 0.0 && uAge.z > 0.0) {
    // the coast above the sinking plate: trench wall, narrow shelf, a high rim with volcanoes
    float a = mix(e, -0.62, ramp(0.0, 0.3, d)), w = uGrow.w;
    a = mix(a, -0.10, ramp(0.3, 0.8, k));
    // what the sinking plate loses is scraped off and piled up in front: a wedge that climbs from the trench to the coast
    a = mix(a, mix(e, -0.12, pow(ramp(0.0, 1.15, d + 0.3 * rough * soft(0.0, 0.4, d)), 0.8)), w);
    a = mix(a, b + 0.20, soft(0.75 + 0.35 * w, 1.5 + 0.2 * w, k));
    a = mix(a, b + 0.08, ramp(1.5, 2.1, d));
    a = mix(a, b + 0.36, soft(2.1, 2.9, d));
    a = mix(a, b, soft(3.5, 5.2, d));
    a += r * 0.42 * soft(0.9, 1.7, d) * soft(6.0, 3.6, d);
    // here and there the pile stands out of the water, as a row of long, low islands
    float g = (d - 0.78 - 0.30 * rough) / 0.21;
    a += w * exp(-g * g) * (0.37 + 0.27 * sin(z * 2.2 + 0.4) + 0.6 * rough);
    y = mix(y, a, uAge.z);
  }
  return y + bend;
}
`;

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
  if (uSun.w <= 0.0) return 0.0;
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

// The height of every point of the land now. Left plate in the columns up to uSeam.x, right plate after it; X = 0 is there twice.
const F_SHAPE = HEAD + PLACE + EARLY + `
uniform usampler2D uHigh;    // final height, old height, how far the final land rises over its surroundings
out vec4 o;
float point(float side, float d0, ivec2 at, float z) {
  vec3 h = vec3(texelFetch(uHigh, at, 0).rgb) / 65535.0;
  float d = away(side, d0), g = grown(d0), H = h.x * 4.0;
  return g > 0.999 ? H : mix(before(side, d, z, h.y, h.z * 8.0 - 4.0), H, g);
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  int right = at.x > uSeam.x ? 1 : 0;
  at.x -= right;
  float side = right == 1 ? 1.0 : -1.0, d0 = abs(texelFetch(uGrid, ivec2(at.x, 3), 0).x), z = texelFetch(uGrid, ivec2(at.y, 4), 0).x;
  float y = point(side, d0, at, z);
  // the outer land folds out from the edge at X = 6
  float fold = ramp(INNER, INNER + 0.6, d0) * (1.0 - soft(0.0, 0.7, uForm.y));
  if (fold > 0.0) y = mix(y, point(side, INNER, ivec2(right == 1 ? uSeam.z : uSeam.y, at.y), z), fold);
  y += cones(vec2(plateX(side, away(side, d0), z), z));
  o = vec4(packed(y), 1.0);
}`;

// How the land slopes, as the world sees it, and its height again for a wider look around.
const F_SKIN = HEAD + PLACE + `
out vec4 o;
vec2 close2(vec2 s) { return s / (1.0 + abs(s)) * 0.5 + 0.5; }                               // a slope, any size, into 0..1
float row(int j) { return texelFetch(uGrid, ivec2(j, 4), 0).x; }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), size = textureSize(uShape, 0) - 1;
  int right = at.x > uSeam.x ? 1 : 0, first = right * (uSeam.x + 1), last = right == 1 ? size.x : uSeam.x;
  ivec3 i = clamp(at.x + ivec3(-1, 0, 1), first, last), j = clamp(at.y + ivec3(-1, 0, 1), 0, size.y);
  float side = right == 1 ? 1.0 : -1.0; vec3 d;
  for (int k = 0; k < 3; k++) d[k] = away(side, abs(texelFetch(uGrid, ivec2(i[k] - right, 3), 0).x));
  float z = row(at.y), za = row(j.x), zb = row(j.z), run = plateX(side, d.z, z) - plateX(side, d.x, z);
  float sx = (height(ivec2(i.z, at.y)) - height(ivec2(i.x, at.y))) / (abs(run) < 0.0008 ? 9.0 : run);
  float sz = (height(ivec2(at.x, j.z)) - height(ivec2(at.x, j.x)) - sx * (plateX(side, d.y, zb) - plateX(side, d.y, za))) / (zb - za);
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
const V_LAND = HEAD + PLACE + CAST + `
uniform ivec4 uPart;         // right plate?, columns
flat out float vS; out vec3 vW; out vec2 vT; out vec4 vM;   // right plate?, place, column and row, then: X and Z in the finished mountains, how finished, X before the collision
void main() {
  vec4 c = texelFetch(uGrid, ivec2(gl_VertexID % uPart.y, uPart.x), 0), r = texelFetch(uGrid, ivec2(gl_VertexID / uPart.y, 2), 0);
  vS = float(uPart.x);
  float side = uPart.x == 1 ? 1.0 : -1.0, d0 = abs(c.x);
  vT = vec2(c.y, r.y);
  vW = vec3(plateX(side, away(side, d0), r.x), tall(vec2(c.y + vS, r.y)), r.x);
  vM = vec4(c.x, r.x, grown(d0), side * spread(side, d0, 1.0, uForm.y));
  gl_Position = toView(vW);
}`;
const F_NONE = `precision mediump float; void main() {}`;

// Rock: beds, folds and the great thrusts. The land and the cut face share them, so that a bed runs on from one to the other.
const ROCK = `
float shade(float i) { return fract(sin(i * 91.7) * 437.5); }
// beds of rock, each its own shade; faded out where they get finer than the screen can show. y: 1 at the edge between two beds
vec2 beds(float x) {
  float w = max(fwidth(x), 1e-5), i = floor(x), f = x - i;
  float a = shade(i), b = f < 0.5 ? shade(i - 1.0) : shade(i + 1.0), e = min(f, 1.0 - f) / w, gone = soft(0.35, 0.9, w);
  return vec2(mix(mix(0.5 * (a + b), a, soft(0.0, 0.7, e)), 0.45, gone), (1.0 - soft(0.4, 1.4, e)) * (1.0 - gone));
}
// the three great thrusts, x as in the finished mountains: flat in the deep, steeper on their way up to the ground
float thrust(int i, float x) { float d = x + 5.3 - 1.25 * float(i); return d < 0.0 ? 0.15 - 1.05 * d : 0.15 - 1.1 * (1.0 - exp(-d / 1.1)) - 0.05 * d; }
// How high a place lies in the pile of beds in the left-hand mountains. The beds are folded, and every thrust has carried its
// sheet up over the one before it, so that the same beds come again, a step higher. much: how far this has come, 0..1
float pile(float X, float y, float z, float much) {
  float sheet = 0.0, b = 5.0 - z;
  for (int i = 0; i < 3; i++) sheet += step(thrust(i, X), y);
  float u = X + 0.42 * y + 0.25 * sin(b * 0.7), k = soft(-6.2, -4.4, X) * (sheet > 0.5 ? 1.0 : soft(-2.6, -4.0, X));
  return y - much * (k * (0.30 * sin(u * 2.3 + 0.6 + sheet * 0.9 + 0.22 * b) + 0.10 * sin(u * 5.3 + 1.1 + sheet * 2.0 + 0.5 * b)) + 0.34 * sheet);
}
const float BEDS = 4.6;      // so many beds to a unit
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

// Paint for the land, every pixel by itself.
const F_LAND = HEAD + PLACE + LIGHT + ROCK + WET + `
flat in float vS; in vec3 vW; in vec2 vT; in vec4 vM;
out vec4 o;
vec2 open2(vec2 k) { k = clamp(k * 2.0 - 1.0, -0.985, 0.985); return k / (1.0 - abs(k)); }   // a slope back from 0..1
float edge(float w, float n) { return soft(0.38, 0.62, w + (n - 0.5) * 0.55); }                // a border the grain of the ground decides
void main() {
  vec3 p = vW, v = normalize(uCam.xyz - p);
  float X = vM.x, g = vM.z, side = vS * 2.0 - 1.0, wet = uSea.x - p.y;
  vec2 q = vM.wy, uv = (vT + vec2(vS + 0.5, 0.5)) / uSize.xy, uh = (vT * 0.5 + 0.5) / uSize.zw;     // q belongs to the rock and moves with it
  vec4 skin = texture(uSkin, uv), more = texture(uSpread, uh);                       // slopes, height | water runs, loose ground, open sky, old lakes
  vec4 ka = vec4(0.0), kb = ka;
  if (uGrow.x > 0.0) { ka = texture(uKindA, uh) * g; kb = texture(uKindB, uh) * g; }      // ice, sea floor, limestone, granite | meadow, moraine, old sheet, water
  vec2 s = open2(skin.xy);
  vec3 n0 = normalize(vec3(-s.x, 1.0, -s.y)), form = vec3(0.0);
  float steep = 1.0 - n0.y, crack = 0.0;

  // hollow or open? the land around, at three distances
  vec3 around = vec3(textureLod(uSkin, uv, 2.6).b, textureLod(uSkin, uv, 4.6).b, textureLod(uSkin, uv, 6.4).b) * SPAN + LOW - p.y;
  float hollow = clamp(dot(around, vec3(5.0, 2.2, 0.8)), -1.6, 1.6), open = 1.0 - 0.78 * max(hollow, 0.0) / (0.6 + max(hollow, 0.0));
  open = mix(mix(open, more.z * more.z, g * 0.85), 1.0, soft(0.0, 0.25, wet));

  vec4 wide = texture(uNoise, q * 0.055 + 0.13), a = texture(uNoise, q * 0.27), b = texture(uNoise, q * 1.3 + 0.37), e = texture(uNoise, q * 5.3 + 0.71);
  float mid = a.r * 0.5 + b.g * 0.5, fine = b.g * 0.55 + e.g * 0.45;

  // small forms that the height map cannot hold, seen from above and from the sides
  float yr = mix(p.y, (p.y - (1.0 - g) * 0.2) / max(g, 0.3), step(0.3, g));           // height that stays with the rock while it rises
  vec3 r = vec3(q.x, yr, q.y), w = n0 * n0; w *= w; w /= w.x + w.y + w.z;
  vec3 rx = dFdx(r), ry = dFdy(r);
  // close by, where a step on the screen is this short, finer grain is needed
  vec2 qx = dFdx(q), qy = dFdy(q); float near = soft(0.0026, 0.0009, sqrt(length(qx) * length(qy)));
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
  float limit = mix(0.11, mix(0.30, 0.045, soft(0.45, 1.20, p.y + (a.r - 0.5) * 0.5)), g), bare = soft(limit, limit + 0.13, steep + (fine - 0.5) * 0.17 + 0.06 * (crack - 0.1));
  vec3 stone = uStone.rgb * (0.70 + 0.6 * mid);
  vec2 bed = beds(mix(p.y * 26.0 + a.r * 5.0, ((pile(X, yr, vM.y, 1.0) - bottom(X)) * BEDS + 40.0) * 2.2 + (b.r - 0.5) * 2.4 + (e.r - 0.5) * 0.7, g));
  if (side < 0.0 || g < 0.5) {
    float k = 0.35 + (0.12 + 0.36 * b.b) * bed.x + 0.6 * (mid - 0.5);
    vec3 slate = mix(mix(#48433e, #827970, k), mix(#43464b, #888989, k), soft(0.20, 0.62, a.r)) * mix(0.74, 1.0, soft(0.35, 1.0, p.y + (b.r - 0.5) * 0.3));      // darker low down, with moss and lichen
    float show = mix(1.0 - 0.75 * uAge.z * vS, 0.5, g);
    stone = mix(stone * (1.0 + 0.5 * (bed.x - 0.5) * show), slate, g) * (1.0 - 0.35 * show * bed.y);
    form.y += 0.33 * show * (bed.x - 0.5) * bare;
  } else stone = mix(#565350, #86817c, mid);
  stone = mix(stone, mix(#857872, #c0b0a6, fine), edge(ka.a, a.g));
  stone = mix(stone, mix(#1f2a27, #46544c, fine), edge(ka.g, b.g));
  stone = mix(stone, mix(#968f82, #cdc5b3, fine) * (0.80 + 0.40 * bed.x), edge(ka.b, b.g) * 0.92);
  stone = mix(stone, mix(#2b2826, #57504a, fine), edge(kb.b, b.g));
  c = mix(c, stone * (0.74 + 1.05 * crack), bare); rough = mix(rough, 1.0, bare);
  // scree and gravel under the cliffs, the wall of stones along the ice, the meadow
  float loose = edge(more.y * 1.6, fine) * g * soft(0.36, 0.22, steep) * soft(0.30, 0.95, p.y + (a.r - 0.5) * 0.6 - 0.3 * (damp - 0.5)), wall = edge(kb.g, fine);
  vec2 mild = uGrow.x > 0.0 ? textureLod(uKindB, uh, 1.4).ra * g : vec2(0.0);           // the meadow and the water with softer borders
  float mead = soft(0.40, 0.60, mild.x + (b.r - 0.5) * 0.45 + (fine - 0.5) * 0.25);
  c = mix(c, mix(#5d5954, #8b857b, fine), loose * 0.8);
  c = mix(c, mix(#66635e, #8f8a82, fine), wall); rough = max(rough, 0.8 * wall);
  // gravel along the rivers
  float stream = mix(kb.a, mild.y, 0.6);
  c = mix(c, mix(#5f5c56, #9a958b, fine), soft(0.06, 0.34, stream + (fine - 0.5) * 0.25) * (1.0 - mead * 0.4));
  if (mead > 0.0) {
    // small fields between low walls, each with its own crop, and the road through the village
    vec2 f = mat2(0.97, -0.24, 0.24, 0.97) * vM.xy * vec2(8.0, 17.0); f += vec2(0.55 * sin(f.y * 0.7), 0.4 * sin(f.x * 1.1));
    vec2 i = floor(f), h = (0.5 - abs(f - i - 0.5)) / vec2(8.0, 17.0); float k = shade(i.x * 3.0 + i.y * 17.0), px = fwidth(vM.x) + fwidth(vM.y);
    vec3 crop = k < 0.40 ? #4a5530 : k < 0.66 ? #636839 : k < 0.86 ? #857945 : #5c4a37;
    crop *= (0.80 + 0.40 * fine) * (1.0 + 0.16 * sin((k < 0.5 ? f.x * 95.0 : f.y * 60.0)) * soft(0.004, 0.0015, px));
    crop = mix(crop, #6f6a60, soft(0.0030 + px * 0.4, 0.0012, min(h.x, h.y)) * soft(0.012, 0.004, px) * 0.8);
    float road = abs(vM.y - 0.03 + 0.10 * sin((vM.x + 5.05) * 3.6));
    crop = mix(crop, #83755f, soft(0.0056 + px * 0.5, 0.0032, road) * soft(-5.2, -5.1, vM.x) * soft(-4.18, -4.26, vM.x));
    c = mix(c, crop, mead); rough = mix(rough, 0.08, mead);
  }

  // sand along the water, mud further down
  float shore = max(soft(uSea.x + 0.050, uSea.x + 0.018, p.y + (fine - 0.5) * 0.045) * uGndA.w, soft(0.0, 0.03, wet) * 0.8);
  c = mix(c, mix(#c9b48c, #5d6d66, soft(0.0, 0.42, wet)) * (0.86 + 0.28 * fine), shore);
  c = mix(c, mix(#5f5747, #85795f, fine), uGrow.w * vS * soft(1.35, 1.0, abs(X)) * 0.9);
  rough = mix(rough, 0.15, shore);

  // volcanoes: ash and lava, light from the crater
  float ash = 0.0, high = 0.0; vec3 glow = vec3(0.0);
  if (uMore.z + uFire.w > 0.0) for (int i = 0; i < CONES; i++) {
    float k = length(p.xz - uCone[i].xy) / uCone[i].w, in_ = soft(1.12, 0.62, k + (fine - 0.5) * 0.5) * uTip[i].z;
    if (uCone[i].z <= 0.0 || k > 1.25) continue;
    ash = max(ash, in_); high = max(high, (1.0 - k) * in_);
    glow += #ff5a1c * uTip[i].w * (exp(-k * k * 330.0) * 9.0 * (0.8 + 0.35 * sin(uCam.w * 1.3 + float(i) * 2.0)) + 0.10 * exp(-k * k * 38.0));
  }
  ash *= soft(0.05, 0.0, wet);
  c = mix(c, mix(#2c2725, #5b4d45, fine * 0.7 + crack * 0.5), ash); rough = mix(rough, 0.8, ash);

  if (near > 0.0) { vec4 u = textureGrad(uNoise, q * 19.0 + 0.17, qx * 19.0, qy * 19.0); c *= 1.0 + near * (0.9 * (u.g - 0.5) + 0.5 * (u.b - 0.5)); }

  // snow: from a wavering line upwards, in hollows and on gentle ground, thin on ridges and steep faces towards the sun
  float line = uMore.y + (a.r - 0.5) * 0.6 + (b.r - 0.5) * 0.25 - 0.26 * hollow - 0.12 * ka.r, up = p.y - line;
  // on the highest faces it clings to every ledge and stands in flutes down the wall
  float flute = 0.38, alp = soft(0.4, 1.3, up); vec2 fk = vec2(1.5, 0.20);
  if (alp > 0.0) flute = mix(textureGrad(uNoise, r.zy * fk, rx.zy * fk, ry.zy * fk).b, textureGrad(uNoise, r.xy * fk + vec2(0.0, 0.3), rx.xy * fk, ry.xy * fk).b, w.z / (w.x + w.z + 0.001));
  float hold = mix(0.24, 0.60, soft(0.0, 1.0, up)) + 0.10 * hollow - 0.55 * (1.0 - alp) * soft(0.15, 0.80, -hollow) - 0.05 * n0.z - mix(0.12, 0.45, alp) * (crack - 0.05) + alp * (1.1 * (flute - 0.38));
  float snow = soft(-0.05, 0.12, up + (fine - 0.5) * 0.22) * soft(hold + 0.05, hold - 0.05, steep + (fine - 0.5) * 0.15);
  snow = max(snow, uAge.z * (1.0 - g) * soft(0.44, 0.60, high + (fine - 0.5) * 0.35 + 0.35 * hollow - crack * 0.25) * 0.92);
  snow *= (1.0 - mead) * (1.0 - 0.75 * edge(ka.g, b.g) * soft(0.6, 0.2, up)) * soft(0.0, 0.03, -wet);

  // ice: blue in the cracks that open across the flow
  float ice = edge(ka.r, fine);
  if (ice > 0.0) {
    float y = textureLod(uSkin, uv, 3.0).b * SPAN * 34.0 + 1.6 * b.r + 0.9 * e.r;
    float split = soft(0.62, 0.95, abs(fract(y) - 0.5) * 2.0) * soft(0.9, 0.3, fwidth(y)) * soft(0.35, 0.6, b.g);
    c = mix(mix(c, mix(#a9c3cf, #dfe9ee, fine), ice), #3f7d99, ice * split * 0.8);
    snow = mix(snow, snow * (1.0 - split) * 0.7, ice); rough = mix(rough, 0.35, ice);
  }
  c = mix(c, #e6ecf3, snow); rough = mix(rough, 0.10 + 0.25 * soft(0.2, 0.45, steep), snow);

  // light
  if (calm > 0.0) { vec2 u = open2(textureLod(uSkin, uv, 3.0).xy); n0 = normalize(mix(n0, normalize(vec3(-u.x, 1.0, -u.y)), 0.8 * calm)); }
  vec3 n = normalize(n0 + (form - n0 * dot(form, n0)) * rough * 1.7);
  float lit = 0.0, high_ = max(uSun.y, 0.0);
  if (dot(n0, uSun.xyz) > -0.05 || wet > 0.0) lit = softened(sunlit(p, n0), wet) * clouds(p);        // (dry ground that looks away from the sun gets none)
  lit *= 1.0 - 0.72 * calm;          // little sun gets down between the trees
  vec3 sun = uSunC.rgb * lit, sky = open * (dome(n) + uDusk.rgb * max(0.35 + 0.65 * dot(n.xz, uTexel.zw), 0.0) + uSkyA.rgb * 0.22 * max(dot(n, v), 0.0));
  vec3 seen = c * (sun * mix(max(dot(n, uSun.xyz), 0.0) * soft(-0.05, 0.12, dot(n0, uSun.xyz)), high_, soft(0.0, 0.15, wet)) + sky);

  // lakes and rivers hold the light of the air above them
  float lake = max(soft(0.45, 0.60, more.w * uStone.w + (fine - 0.5) * 0.10) * (1.0 - g) * soft(0.10, 0.03, steep) * step(wet, 0.0) * (1.0 - ash), soft(0.50, 0.62, stream + (b.g - 0.5) * 0.5 * soft(0.95, 0.5, stream)));
  if (lake > 0.0) {
    vec2 k = (texture(uWave, p.xz * 4.1 + uCam.w * 0.010).xy + texture(uWave, p.zx * 7.3 - uCam.w * 0.013).xy - 1.0) * 0.035;
    vec3 m = normalize(vec3(-k.x, 1.0, -k.y)), d = reflect(-v, m); d.y = abs(d.y);
    vec3 under = mix(#17333a, #6f8f8d, g * 0.8) * (uSkyA.rgb * 0.7 + sun * 0.17);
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
out vec3 vW; out vec3 vN; out vec4 vM;       // then: distance from the coast it was born at and from the ridge, Z, past the trench
Sea one;
// the floor with its long hills, side by side with the ridge
vec3 floorAt(float f, float right, float z, float row) {
  one = sea(f, right, z, row);
  float n = textureLod(uNoise, vec2(one.m * 0.31 + right * 0.4, z * 0.05), 0.0).b * 0.6 + textureLod(uNoise, vec2(one.m * 0.90, z * 0.17 + right * 0.3), 0.0).b * 0.4;
  one.at.y += (n - 0.5) * 0.05 * (1.0 + 1.6 * exp(-one.q * 1.4)) * uAge.w * soft(0.0, 0.2, one.q) * soft(0.0, 1.8, one.m) * soft(0.02, 0.4, min(FRONT - z, z - BACK));
  return one.at;
}
void main() {
  int i = gl_VertexID % uPart.y;
  vec2 r = texelFetch(uGrid, ivec2(gl_VertexID / uPart.y, 2), 0).xy; float z = r.x, right = float(uPart.x), f = max(float(i - 1), 0.0) / float(uPart.y - 2);
  vec3 a = floorAt(min(f + 0.006, 1.0), right, z, r.y) - floorAt(max(f - 0.006, 0.0), right, z, r.y), b = floorAt(f, right, z - 0.03, r.y) - floorAt(f, right, z + 0.03, r.y);
  vN = cross(a, b); vN *= vN.y < 0.0 ? -1.0 : 1.0;
  vN = length(vN) < 1e-7 ? vec3(0.0, 1.0, 0.0) : normalize(vN);
  vW = floorAt(f, right, z, r.y);
  vM = vec4(one.m, one.q, z, one.s);
  if (i == 0) { vW.x += right > 0.5 ? 0.12 : -0.12; vW.y -= 0.10; }     // tucked in under the coast
  gl_Position = toView(vW);
}`;
const F_SEABED = HEAD + LIGHT + WET + `
in vec3 vW; in vec3 vN; in vec4 vM;
out vec4 o;
void main() {
  if (vM.w > 0.6) discard;                                    // under the land
  vec2 q = vM.xz; float m = vM.x, r = vM.y;
  vec4 a = texture(uNoise, q * vec2(1.7, 0.30)), b = texture(uNoise, q * vec2(3.1, 0.9) + 0.4);
  vec2 k = texture(uBump, q * vec2(3.3, 0.7)).xy - 0.5;
  vec3 n = normalize(normalize(vN) + vec3(k.x * 0.8, 0.0, k.y * 0.4)), c = mix(#4b575c, #75838a, a.b * 0.4 + b.g * 0.6);
  float stripe = sin(m * 6.0 + 1.6 * sin(m * 2.7 + 0.8));
  c *= 1.0 + 0.24 * soft(-0.25, 0.25, stripe) * uGrow.z;                                        // magnetic stripes, the same on both sides
  c = mix(c, #5d6d66 * (0.86 + 0.28 * b.g), max(max(soft(2.2, 0.0, m + (a.r - 0.5)), 0.3 * soft(0.5, 5.0, r)), uSea.y * soft(-0.9, 0.0, vM.w)));     // sand and mud from the land and in the trench, and what sinks down with time
  float wet = uSea.x - vW.y, lit = softened(sunlit(vW, normalize(vN)), wet) * clouds(vW), high = max(uSun.y, 0.0);
  c *= uSunC.rgb * lit * mix(max(dot(n, uSun.xyz), 0.0), high, 0.5) + dome(n);
  c = drowned(c, wet, lit * high, vW.xz);
  c += #ff6a2c * uGrow.z * (exp(-r * r * 420.0) * 0.20 * (0.25 + soft(0.35, 0.75, b.r)) + exp(-r * r * 40.0) * 0.020);
  o = give(c, vW);
}`;

/* ── The cut faces ── */
// The layers under the land, from the surface down to the dark.
const LAYERS = `
uniform usampler2D uHigh;
// final and old height at a column and row of the file
vec2 both(vec2 t) {
  ivec2 i = min(ivec2(t), textureSize(uHigh, 0) - 2); vec2 f = t - vec2(i);
#define AT(x, y) vec2(texelFetch(uHigh, i + ivec2(x, y), 0).rg)
  return mix(mix(AT(0, 0), AT(1, 0), f.x), mix(AT(0, 1), AT(1, 1), f.x), f.y) / 65535.0 * vec2(4.0, 1.0);
}
float stiff(float q) { return 0.03 + 0.62 * sqrt(max(q, 0.0) + uGrow.y); }   // cold sea floor is thick

// the old rift under the shelf, buried in sand and mud
float basement(float d, float b, float e) {
  return mix(stairs(d, vec4(e - 0.04, e * vec3(1.04, 0.87, 0.98)), e * vec4(0.66, 0.81, 0.36, 0.31)), b - 0.12, ramp(2.2, 3.6, d));
}

// upper side of the plate that has gone down under the right-hand land, x from the trench
float slabTop(float x, float z) {
  for (int i = 0; i < POINTS - 1; i++) if (uSlab[i + 1].x > x) {
    float k = ramp(uSlab[i].x, uSlab[i + 1].x, x), s = (float(i) + k) * STEP - BEND;
    return floorY(abs(uEdge.z + s - uEdge.w - uForm.w * offs(z)), s) + mix(uSlab[i].y, uSlab[i + 1].y, k) - 9.0 * soft(-0.05, 0.3, s - uSea.z);
  }
  return -9.0;
}

float pave;                  // how deep under the surface the filled-up rift ends and the beds of the quiet coast begin
float old;                   // how high the old crust reaches under the beds, before these were folded and pushed over each other
float behind;                // how high the hot mantle reaches behind the other layers: a little further than the end of the sinking plate
// X, z: as in the finished mountains, hb: final and old height
void layers(float side, float x, float d, float X, float z, vec2 hb, float top, float g, out float y[6]) {
  float b = hb.y, e = edgeY(side, z), d0 = abs(X), n = stray(side, d, z);
  float deep = e - 0.33, foot = deep - stiff(edgeQ(side, z));
  float sink = max(0.0, 1.0 - abs(n - 0.79) / 0.36) * step(n, 0.81) + max(0.0, 1.0 - abs(n - 1.31) / 0.36) * step(n, 1.33);
  // an old plain, then the rift: the crust is pulled thin and hot mantle rises
  float sed = mix(b - 0.10, top - 0.03 - 0.11 * sink, uAge.x);
  float moho = -2.0 + 0.95 * uAge.x * exp(-d * d / 2.9);
  float base = -3.35 + 1.95 * uAge.x * exp(-d * d / 4.4);
  // a quiet coast: the crust thins out into the sea floor
  sed = mix(sed, basement(n, b, e), uAge.w);
  moho = mix(moho, mix(deep, -2.0, soft(0.0, 3.8, d)), uAge.w);
  base = mix(base, mix(foot, -3.35, soft(0.0, 4.5, d)), uAge.w);
  // while the sea is young, only the outermost land has thinned as much as the new floor beside it
  float brim = soft(0.9, 0.0, d) * soft(0.0, 0.1, uEdge.z) * (1.0 - uAge.w);
  moho = mix(moho, deep, brim); base = mix(base, foot, brim);
  if (side > 0.0) {
    sed = mix(sed, top - mix(1.6, 0.10, soft(0.35 + 0.3 * uGrow.w, 0.95 + 0.35 * uGrow.w, d)), uAge.z);
    moho = mix(moho, mix(deep, -2.1, soft(0.0, 1.7, d)), uAge.z);
    // a corner of hot mantle reaches in between this plate and the sinking one
    base = mix(base, mix(mix(foot, -3.35, soft(0.0, 3.0, d)), -2.32, soft(0.8, 1.8, d) * soft(6.4, 4.0, d)), uAge.z);
  }
  // The collision: thick folded crust with a root. The left plate has gone in
  // under the right one, so it is thickest a little to the right of the summits.
  float root = soft(-6.4, 0.9, X) * (1.0 - 0.75 * soft(3.6, 11.0, X));
  sed = mix(sed, X < 0.0 ? bottom(X) : hb.x - 0.14, soft(0.0, 0.6, g));
  moho = mix(moho, -2.0 - 1.15 * root, g);
  base = mix(base, -3.35 - 0.55 * root, g);
  float cut = uSea.w * (1.0 - soft(0.25, 0.55, uGrow.x));          // the sinking plate cuts the right-hand one off from below, until it is lost from sight
  if (side > 0.0 && uSea.z > 0.0) {
    float t = slabTop(x - uEdge.y - wave(z), z);
    sed = mix(sed, max(sed, t), cut); moho = mix(moho, max(moho, t), cut); base = mix(base, max(base, t), cut);
  }
  y[0] = top;
  y[1] = min(sed, top - 0.004);
  pave = (top - y[1]) * 0.6;
  pave = mix(pave, max(top - e * (1.0 - 0.69 * soft(0.0, 2.0, n)), 0.02), uAge.w * ramp(3.4, 2.0, d) * (side > 0.0 ? 1.0 - uAge.z : 1.0));
  old = side < 0.0 ? y[1] : bottom(X);
  y[3] = min(moho, y[1] - 0.004);
  y[2] = mix(y[1], y[3], 0.47);
  y[4] = min(base, y[3] - 0.004);
  behind = side > 0.0 && uSea.z > 0.0 ? mix(y[4], max(y[4], slabTop(x - uEdge.y - wave(z) - 0.35, z)), cut) : y[4];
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

const V_CUT = HEAD + PLACE + LAYERS + QUADS + `
// uPart: 0 front, 1 back, 2 outer end | right plate? | quads across | last column (of an end) or last row (of the back)
// out: which layer, place, then: way down through the layer times its thickness, the thickness, surface, ground without volcanoes,
// then: X in the finished mountains, distance from the edge (below 0; on the sea floor 1 + past the trench), along the face, how finished
flat out float vB; out vec3 vW; out vec4 vL; out vec4 vM; out vec2 vO;
void main() {
  int i, band; float v; corner(i, band, v);
  vec4 c = texelFetch(uGrid, ivec2(uPart.x == 2 ? uPart.w : i, uPart.y), 0), r = texelFetch(uGrid, ivec2(uPart.x == 2 ? i : uPart.x * uPart.w, 2), 0);
  float side = uPart.y == 1 ? 1.0 : -1.0, X = c.x, z = r.x, d = away(side, abs(X)), g = grown(abs(X)), y[6];
  vec3 at = vec3(plateX(side, d, z), tall(vec2(c.y + float(uPart.y), r.y)), z);
  float hill = cones(at.xz), ground = at.y - hill;
  layers(side, at.x, d, X, z, both(vec2(c.y, r.y)), ground, g, y);
  y[0] = at.y;
  float into = 0.0, thick = max(y[band] - y[band + 1], 1e-4);
  if (band == 4) { at.y = mix(behind + min(0.3, 0.5 * (y[0] - behind)), y[5], v); into = 0.18; }     // hot mantle, a little behind the rest
  else {
    float deep = y[0] - mix(y[band], y[band + 1], v), a = side < 0.0 ? lean(-uEdge.z - d, (deep - y[0] + y[3]) / (y[3] - y[4])) * uMistA.w : 0.0;
    at.x -= sin(a) * deep; at.y += 0.002 - cos(a) * deep;          // a hair over the edge of the land, so that no light comes through
  }
  if (uPart.x == 2) at.x -= side * into; else at.z += uPart.x == 0 ? -into : into;
  vB = float(band); vW = at; vO = vec2(old, pave);
  vL = vec4(v * thick, thick, y[0], ground);
  vM = vec4(X, -stray(side, d, z), uPart.x == 2 ? z : side * (min(abs(X), INNER) + max(abs(X) - INNER, 0.0) * uForm.y), g);
  gl_Position = uVP * vec4(at, 1.0);
}`;

const V_SEACUT = HEAD + PLACE + LAYERS + QUADS + `
// uPart: 0 front, 1 back | right half? | quads across
flat out float vB; out vec3 vW; out vec4 vL; out vec4 vM; out vec2 vO;
void main() {
  int i, band; float v; corner(i, band, v);
  float right = float(uPart.y), z = uPart.x == 0 ? FRONT : BACK, into = 0.02;
  Sea p = sea(float(i) / float(uPart.z), right, z, uPart.x == 0 ? uSize.y - 1.0 : 0.0);
  if (band > 1) band++;                                          // no lower crust under the sea
  float y1 = 0.015 + 0.09 * soft(0.0, 4.0, p.q) + 0.05 * soft(0.6, 0.0, p.m), y4 = 0.33 + stiff(p.q);
  float from = band == 0 ? 0.0 : band == 1 ? y1 : 0.33, to = band == 0 ? y1 : band == 1 ? 0.33 : y4, deep = mix(from, to, v);
  vec3 at = p.at;
  if (band == 4) {
    at.y += min(0.3, 0.5 * y4) - y4 + (y4 - 0.35) * soft(-1.4, -0.2, p.s);         // up behind the plate that starts to sink, to fill the wedge at its end
    if (p.s > 0.0) {   // no own mantle past the trench: close up against the right-hand land's
      float e = 0.33 + stiff(edgeQ(1.0, z));
      at.x = uEdge.y + slab(0.0).x + wave(z); at.y = edgeY(1.0, z) - 0.05;
    }
    at.y = mix(at.y, uRift.y - 0.02, v); into = 0.18;
  } else {
    float a = lean(p.s, (deep - 0.33) / (y4 - 0.33));
    at.x -= sin(a) * deep; at.y -= cos(a) * deep;
    into += 0.08 * soft(0.0, 0.3, p.s);     // past the trench: behind the land, in front of the hot mantle
    at.xy += vec2(0.5, -2.2) * uMore.w * soft(1.2, 1.6, p.s);        // broken off, the old floor sinks away
  }
  if (i == 0) at.x += (right - 0.5) * mix(0.03, 0.20, soft(1.5, 2.6, uEdge.z));   // tucked in behind the land
  at.z = z + (uPart.x == 0 ? -into : into);
  vB = float(band); vW = at; vO = vec2(0.0);
  vL = vec4(v * (to - from), to - from, p.at.y, 0.0);
  vM = vec4(p.q, 1.0 + max(p.s, 0.0), right > 0.5 ? -p.m : p.m, 0.0);          // (the land's own count goes on here)
  gl_Position = uVP * vec4(at, 1.0);
}`;

const F_CUT = HEAD + LIGHT + ROCK + `
flat in float vB; in vec3 vW; in vec4 vL; in vec4 vM; in vec2 vO;
out vec4 o;
uniform vec3 uFace;          // which way this face looks
// a bed of sand, mud, limestone or slate: k its shade
vec3 sediment(float k) { return mix(mix(#5d5244, #917f65, soft(0.0, 0.45, k)), #c9b793, soft(0.55, 1.0, k)); }
// beds: the shade and the edge of a bed, then the thin leaves within it
vec3 bedded(vec2 bed, float leaf) { return sediment(bed.x) * (0.86 + 0.28 * beds(leaf).x) * (1.0 - 0.5 * bed.y) * mix(vec3(1.12, 0.97, 0.84), vec3(0.93, 1.0, 1.08), fract(bed.x * 7.3)); }
// a line of a fixed width on the screen along f = 0
float thin(float f, float wide) { return soft(wide, wide * 0.35, abs(f) / max(length(vec2(dFdx(f), dFdy(f))), 1e-5)); }
// The deep crust: gneiss, banded and folded, darker and more drawn out further down (r: along, and which layer).
// other: how much of the other continent's rock, which is not quite the same
vec3 gneiss(vec2 r, vec4 a, vec4 b, float other, out float relief) {
  relief = texture(uNoise, vec2(r.x * 0.035 + 0.2, (r.y * 1.55 + (a.r - 0.5) * 1.5 + (b.r - 0.5) * 0.42) * 0.36)).g;
  float lower = soft(1.9, 2.15, r.y + (b.r - 0.5) * 0.3);
  return mix(mix(mix(#574c45, #a59686, relief), mix(#332d2b, #75675d, relief), lower), mix(mix(#4d4a48, #a19c96, relief), mix(#2d2b2b, #6a6562, relief), lower), other);
}
void main() {
  float band = vB, v = vL.x / vL.y, g = vM.w, X = vM.x, d = -vM.y, s = vM.y - 1.0;
  bool sea = vM.y > 0.5, side = abs(uFace.z) < 0.5;
  vec3 p = vW, c = vec3(0.0);
  if (p.y < uRift.y || sea && uMore.w > 0.0 && s > 1.15 && s < 1.65) discard;

  // patterns that belong to the rock: along the layer and down through it
  float met = soft(0.0, 0.35, g);           // the two continents become one piece of rock early, before the mountains stand
  vec2 r = vec2(vM.z, mix(band + v, 0.8 - p.y * 0.72, met)), f = vec2(vM.z, p.y);
  vec4 a = texture(uNoise, r * vec2(0.17, 0.42)), b = texture(uNoise, r * vec2(0.62, 1.30) + 0.3), e = texture(uNoise, f * 2.6 + 0.6);
  vec4 cut = texture(uBump, f * 0.55), cut2 = texture(uBump, mat2(0.8, 0.6, -0.6, 0.8) * f * 1.9 + 0.4);
  float grit = e.g * 0.5 + texture(uNoise, f * 9.0).g * 0.5, relief = 0.5;

  // hot mantle: solid rock that creeps, only just glowing
  float slow = texture(uNoise, vec2(p.x * 0.05, p.y * 0.075 + uCam.w * 0.0035)).r;
  slow = texture(uNoise, vec2(p.x * 0.11 + slow * 0.12, p.y * 0.05 + uCam.w * 0.002)).r * 0.6 + slow * 0.4;
  vec3 mantle = mix(#140d0b, #46302a, soft(uRift.y, -1.9, p.y)) * (0.25 + 1.4 * slow) * uView.w;

  // where the left plate has gone in under the right one
  float seam = p.y - 0.38 + 0.95 * p.x + 0.03 * sin(p.y * 5.0), under = sea || X <= 0.0 ? 0.0 : met * soft(1.0, -1.0, seam / max(fwidth(seam), 1e-5));

  // Beds of sand, mud and limestone, or the old crust under them? In the mountains the thrusts have carried slices of both up
  // over each other, so there the place in the pile decides and not the layer.
  float high = pile(X, p.y, p.z, soft(0.0, 0.6, g)) - vO.x, laid = band < 0.5 ? 1.0 : 0.0; bool left = !sea && band < 2.5 && g > 0.0 && (X <= 0.0 || under > 0.0);
  if (left) laid = mix(laid, soft(-0.7, 0.7, high / max(fwidth(high), 1e-5)), X <= 0.0 ? 1.0 : under);

  if (sea && band > 0.5 && band < 2.5) {
    // sea floor: lava on top, upright walls of rock that rose along the ridge below it
    c = mix(#565d5f, #30393c, v) * (0.80 + 0.45 * texture(uNoise, vec2(vM.z * 2.3, v * 0.05)).g);
    // and the outermost edge of the continent, drawn out thin under the first of the lava
    float lap = 0.32 * soft(0.3, 1.2, uEdge.w) * (vM.z < 0.0 ? 1.0 - uSea.y : 1.0) * v - abs(vM.z), show = soft(-0.7, 0.7, lap / max(fwidth(lap), 1e-5));
    if (show > 0.0) c = mix(c, gneiss(vec2(vM.z, 1.0 + 2.0 * v), a, b, 0.0, relief), show);
  } else if (band < 2.5) {
    if (laid < 1.0) {
      c = gneiss(r, a, b, X < 0.0 ? 0.0 : uAge.y * (1.0 - under), relief);
      // melt that never came up: granite
      if (X > 0.0 && uRift.z > 0.0 && !side) {
        float far = length((p.xy - vec2(uArc.x, mix(-0.98, -0.15, g))) / mix(vec2(0.44, 0.30), vec2(0.60, 1.15), g)) + 0.30 * (b.r - 0.5) - 1.0, in_ = uRift.z * soft(0.7, -0.7, far / max(fwidth(far), 1e-5));
        c = mix(c, mix(#8f7a72, #d3bfb4, grit * 0.7 + 0.3 * a.g), in_) * (1.0 - 0.45 * uRift.z * thin(far, 1.8)); relief = mix(relief, 0.5, in_);
      }
      // the faults of the rift lean in towards the middle and flatten out
      if (uAge.x > 0.0 && g < 1.0 && !side) for (int i = 0; i < 3; i++) {
        float at = vec3(0.38, 0.89, 1.46)[i], rise = mix(vec3(-0.35, -0.17, 0.12), vec3(-1.0, -0.87, -0.62), uAge.w)[i];
        c *= 1.0 - 0.70 * uAge.x * (1.0 - g) * (1.0 - 0.45 * uAge.y) * (X > 0.0 ? 1.0 - uAge.z : 1.0) * thin(p.y - rise + 1.45 * (1.0 - exp(-(at - d) / 0.62)), 1.6) * step(d, at);
      }
    }
    if (laid > 0.0) {
      // on land: first the fill of the old rift, thick against its faults, then even beds over it all
      float x = band > 0.5 ? 1.0 : vL.x < vO.y ? 0.6 * vL.x / vO.y : 0.6 + 0.4 * (vL.x - vO.y) / max(vL.y - vO.y, 1e-4);
      x = (sea ? min(band + v, 1.0) * 1.5 : x * 6.0) + (a.r - 0.5) * 0.8;
      float leaf = x * 5.0, lime = 0.0;
      vec2 bed = beds(x);
      if (left || !sea && X < 0.0) {
        // the shallow shelf gets a bed of limestone, which ends up in the summits
        float k = soft(0.05, 0.45, g), y = high * BEDS + 40.0;
        lime = uAge.y * (1.0 - g) * soft(0.75, 1.1, d) * soft(2.7, 2.2, d) * step(x, 1.45);
        bed = mix(bed, beds(y), k); leaf = mix(leaf, y * 7.0, k);
      } else if (!sea && uGrow.w > 0.0) {
        // scraped up in slices that lean towards the land
        bed = mix(bed, beds((p.y + 0.9 * (p.x - uEdge.y)) * 6.5 + 60.0), uGrow.w * soft(1.35, 1.0, d));
      }
      vec3 new_ = mix(bedded(bed, leaf), #d9cba6, lime);
      // a volcano is built of ash and lava, with a pipe in the middle
      if (!sea && p.y > vL.w) {
        float up = p.x - uArc.x, h = p.y - vL.w, pipe = 0.020 + 0.030 * soft(0.6, 1.1, h);
        new_ = mix(#3b3330, #7a675a, beds((h + abs(up) * 0.80) * 13.0 + a.r * 1.5).x) + #ff5a1c * 6.0 * uMore.z * (0.9 * soft(pipe, pipe * 0.4, abs(up)) + 0.10 * exp(-up * up / 0.012));
      }
      c = mix(c, new_, laid); relief = mix(relief, 0.35 + 0.5 * bed.x, laid);
    }
  } else if (band < 3.5) {
    // stiff mantle: heavy olive-green rock with cracks, under a thin dark line, the Moho
    relief = texture(uBump, f * vec2(0.45, 0.6) + 0.7).b;
    c = mix(#4b4c44, #7f8073, 0.4 * a.g + 0.3 * e.g + 0.5 * (relief - 0.2)) * mix(1.0, 0.78, v) * (1.0 - 0.65 * soft(2.2, 0.6, v / max(fwidth(v), 1e-5)));
    if (sea) c *= 1.0 + 0.45 * soft(-0.6, 1.4, s);               // easier to follow on its way down
  } else c = mantle;

  if (!sea && g > 0.0 && band < 2.5 && !side) {
    // the suture: a sliver of the vanished sea floor, down along the seam, and the great thrusts
    float thick = 0.17 * soft(-2.3, -0.3, p.y) + 0.02 * sin(p.y * 6.0);
    if (X > 0.0) c = mix(c, mix(#1c3a34, #4a6f5f, grit), g * soft(-0.012, 0.012, seam) * soft(thick + 0.012, thick - 0.012, seam) * step(0.001, thick)) * (1.0 - 0.6 * g * thin(seam, 1.6));
    for (int i = 0; i < 3; i++) c *= 1.0 - 0.72 * soft(0.0, 0.6, g) * thin(p.y - thrust(i, X), 1.8) * soft(5.4, 3.6, X + 5.3 - 1.25 * float(i));
  }

  if (band < 3.5) {
    // The face is sawn and a little rough: the sun rakes over it, and there is always some light from where we stand.
    vec2 k = (cut.xy - 0.5) * 0.31 + (cut2.xy - 0.5) * 0.22;
    vec3 n = normalize(uFace + vec3(uFace.z * k.x, k.y, -uFace.x * k.x)), eye = normalize(uCam.xyz - p);
    float to = max(dot(n, eye), 0.0), t = vL.z - p.y, skin = 0.022 + 0.018 * (e.r - 0.5);
    vec3 blue = mix(uSkyA.rgb, vec3(dot(uSkyA.rgb, vec3(0.30, 0.45, 0.25))), 0.45);          // (rock from inside the ground looks wrong in a very blue light)
    vec3 lamp = uSunC.rgb * uSun.w * 0.75 * max(dot(n, uSun.xyz), 0.0) * soft(-0.05, 0.30, dot(uFace, uSun.xyz)) + uDusk.rgb * 0.30 + vec3(0.055, 0.058, 0.066) * to
      + blue * (0.42 + 0.30 * n.y + 0.55 * to + 0.27 * max(dot(n, vec3(-0.60, 0.70, 0.40 * uFace.z)), 0.0));
    lamp *= mix(1.0, 0.60 + 0.12 * (sea ? soft(0.0, 1.5, abs(vM.z)) : 0.0), soft(0.2, -3.6, p.y)) * (0.86 + 0.28 * soft(0.1, 0.8, cut.b * 0.6 + relief * 0.4)) * (0.84 + 0.32 * grit);
    // a thin skin of soil and roots
    if (!sea) { c = mix(c, #6b5c48, soft(skin, skin * 0.6, t) * (1.0 - g * 0.6) * (1.0 - uAge.z * step(0.0, X) * 0.5)); c = mix(c, uLandA.rgb, soft(0.010, 0.004, t) * (1.0 - g)); }
    c *= lamp;
  }
  // what sinks goes soft and hot in the deep
  if (sea && s > 0.0) c = mix(c, mantle, max(soft(-4.4, -5.9, p.y), soft(uSea.z - 0.7, uSea.z - 0.05, s + (slow - 0.5) * 0.7) * soft(-1.7, -2.8, p.y)) * 0.85);
  if (sea && s > 0.3) c = mix(c, mantle, soft(0.25, 0.55, uGrow.x));          // and is lost from sight when the continents have met

  // molten rock: under the rift and the ridge, drawn together from both sides
  if (!side) {
    float x = p.x - uFire.x, down = max(uFire.z - p.y, 0.0), wide = 0.07 + 0.62 * down;
    float heat = uFire.y * exp(-x * x / (wide * wide) - down * 1.55) * (0.50 + 0.8 * texture(uNoise, vec2(x / wide * 0.10, down * 0.10 + uCam.w * 0.004)).r) * (band > 2.5 ? 0.95 : 0.3 * step(p.y, uFire.z + 0.5));
    heat += uFire.y * 0.42 * exp(-x * x / 0.0005) * step(band, 2.5) * soft(uFire.z + 0.42, uFire.z + 0.1, p.y);
    // Water from the sinking plate melts the hot mantle above it. The melt goes
    // almost straight up, gathers in the crust and feeds the volcano.
    if (uArc.y > 0.0) {
      float u = (p.y - uArc.w) / (-0.95 - uArc.w), w = mix(0.40, 0.05, soft(-0.1, 0.72, u));
      float l = p.x - mix(uArc.z, uArc.x, clamp(u, 0.0, 1.0)) - 0.05 * sin(p.y * 4.6 + 1.0) * soft(1.0, 0.6, u) - 0.10 * (slow - 0.5), pipe = p.x - uArc.x - 0.018 * sin(p.y * 11.0);
      heat += uArc.y * (mix(0.42, 0.5, u) * (0.72 + 0.28 * sin(p.y * 8.0 - uCam.w * 0.55)) * exp(-l * l / (w * w)) * soft(-0.16, 0.16, u) * step(p.y, -0.95)
        + 0.62 * soft(1.25, 0.35, length((p.xy - vec2(uArc.x, -0.98)) / vec2(0.34, 0.16)) + 0.5 * (b.r - 0.5))
        + 0.42 * exp(-pipe * pipe / 0.0004) * step(-0.95, p.y) * step(p.y, vL.w));
    }
    heat *= 0.45 + 1.1 * slow;
    c += mix(#8a3018, #ff8a3c, soft(0.05, 0.75, heat)) * heat * 1.1 * uView.w + #ffc070 * pow(max(heat - 0.55, 0.0), 1.5) * 4.0 * sqrt(uView.w);
  }
  o = give(mix(c, air(spot()), soft(uRift.y + 2.0, uRift.y + 0.1, p.y)), p);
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
    if (p.s > 0.0) at = vec3(uEdge.y + slab(0.0).x + wave(z), tall(vec2(uSeam.x + 1, front ? uSize.y - 1.0 : 0.0)), z);
  } else {
    vec4 c = texelFetch(uGrid, ivec2(i, uPart.x), 0), r = texelFetch(uGrid, ivec2(front ? 0 : uPart.w, 2), 0);
    float side = uPart.x == 1 ? 1.0 : -1.0;
    at = vec3(plateX(side, away(side, abs(c.x)), z), tall(vec2(c.y + float(uPart.x), r.y)), z);
  }
  float low = min(at.y, uSea.x);
  vD = v > 0.5 ? uSea.x - low : 0.0; at.y = v > 0.5 ? low - 0.004 : uSea.x;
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

/* ── Small things: spruce trees, houses with light in their windows, smoke ── */
const V_SMALL = HEAD + CAST + `
layout(location = 0) in vec4 aP;   // from the foot: x, y, z, for a tree: skirt of branches and way up it
layout(location = 1) in vec4 aT;   // foot, size
layout(location = 2) in vec4 aC;   // colour of a house, 1 in a lit window, -1 for a tree
flat out vec4 vC; out vec3 vW; out vec3 vN; out vec4 vB;
void main() {
  vB = aP;
  float r = fract(aT.x * 57.1 + aT.z * 31.7), a = r * 6.283, size = aT.w * uRift.w; vec3 q = aP.xyz; vC = aC; vN = vec3(0.0);
  if (aC.a < 0.0) {
    size *= soft(0.0, 0.25, uRift.w * 1.25 - r); q.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz;
    vN = vec3(q.x, 0.30, q.z); vC.rgb = mix(#1b281c, #3a452a, fract(r * 7.3));
  }
  vW = aT.xyz + q * size;
  gl_Position = size <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : toView(vW);
}`;
const F_SMALL = HEAD + LIGHT + `
flat in vec4 vC; in vec3 vW; in vec3 vN; in vec4 vB;
out vec4 o;
void main() {
  bool tree = vC.a < 0.0;
  float leaf = 1.0;
  if (tree) {
    // the rim of every skirt is frayed into branches; light reaches their tips, the wood behind lies in the dark
    float up = fract(vB.w), skirt = floor(vB.w), px = fwidth(vB.w), twig = abs(fract(atan(vB.z, vB.x) * (1.75 - 0.16 * skirt) + skirt * 0.37 + vC.g * 40.0) - 0.5) * 2.0;
    if (up < 0.46 * twig * soft(0.30, 0.10, px)) discard;
    leaf = mix(1.25 - 0.45 * twig * soft(0.30, 0.10, px), 0.30, soft(0.20, 0.72, up) * step(skirt, 3.5)) * (0.62 + 0.38 * vB.y);
  }
  vec3 n = tree ? vN : cross(dFdx(vW), dFdy(vW)); n = normalize(dot(n, uCam.xyz - vW) < 0.0 && !tree ? -n : n);
  float to = max(dot(n, uSun.xyz), 0.0);
  vec3 c = vC.rgb * leaf * (uSunC.rgb * (tree ? 0.25 + 0.75 * to : to) * sunlit(vW, tree ? vec3(0.0, 1.0, 0.0) : n) * clouds(vW) + dome(n) + uDusk.rgb * 0.3);
  o = give(mix(c, #ffa851 * mix(0.55, 2.6, uSunC.w), step(0.5, vC.a)), vW);
}`;

const V_PUFF = HEAD + QUADS + `
// uPart: puffs in each column of smoke
out vec2 vU; out vec4 vK; out vec3 vW;
void main() {
  int k = gl_VertexID % 6, n = gl_VertexID / 6, who = n / uPart.x;
  vec2 u = vec2(k == 1 || k == 2 || k == 4 ? 1.0 : -1.0, k == 2 || k == 4 || k == 5 ? 1.0 : -1.0);
  vec4 c = uCone[who], tip = uTip[who];
  float r = fract(sin(float(n) * 12.9898) * 43758.5453), life = fract((float(n % uPart.x) + r * 0.6) / float(uPart.x) + uCam.w * 0.022 + float(who) * 0.37), big = c.z;
  vec3 at = vec3(c.x, tall(tip.xy) + 1.05 * pow(life, 0.75) * (0.55 + 0.5 * big), c.y);
  at.x += 0.95 * life * life + 0.10 * life * sin(r * 40.0 + life * 5.0);
  at.z += -0.30 * life + 0.10 * life * sin(r * 90.0 + life * 4.0);
  float size = (0.035 + 0.36 * life) * (0.4 + 0.65 * big);
  vec4 q = uVP * vec4(at, 1.0);
  q.xy += u * size * uLens.xy;
  vU = u; vW = at + (uAside.xyz * u.x + uAbove.xyz * u.y) * size;
  vK = vec4(step(0.001, big) * tip.w * soft(0.0, 0.05, life) * soft(1.0, 0.25, life), life, r, size);
  gl_Position = vK.x <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : q;
}`;
const F_PUFF = HEAD + LIGHT + `
in vec2 vU; in vec4 vK; in vec3 vW;
out vec4 o;
void main() {
  float r = length(vU);
  vec4 k = texture(uNoise, vU * 0.13 + vK.z * 7.0 + vK.y * 0.12);
  float a = soft(1.0, 0.10, r + (k.r - 0.5) * 1.1 + (k.g - 0.5) * 0.35) * 0.42 * vK.x;
  if (a < 0.003) discard;
  // a round ball of smoke, lit from the side of the sun
  vec3 n = normalize(uAside.xyz * vU.x + uAbove.xyz * vU.y - uAhead.xyz * sqrt(max(1.0 - r * r, 0.0)) + (k.r - 0.5) * 0.8);
  vec3 c = mix(#8b837e, #5c5757, k.g) * (uSunC.rgb * uSun.w * (0.30 + 0.55 * max(dot(n, uSun.xyz) * 0.6 + 0.4, 0.0)) + uSkyA.rgb * (0.7 + 0.3 * n.y) + uDusk.rgb * 0.5);
  c += #ff5a1c * 1.6 * soft(0.20, 0.0, vK.y);
  o = vec4(mix(c, air(spot()), far(vW)) * a, a);
}`;

/* ── The air ── */
const F_SKY = HEAD + LIGHT + `
in vec2 vN;
out vec4 o;
void main() {
  vec3 c = air(spot());
  // a few stars at night; they stand still when the block turns under them
  if (uSunC.w > 0.01) {
    vec2 k = vN * vec2(uView.y / uView.x, 1.0) * 26.0, i = floor(k); float r = fract(sin(dot(i, vec2(12.99, 78.23))) * 43758.5), s = fract(r * 91.7);
    float l = length(k - i - 0.2 - 0.6 * vec2(fract(r * 17.3), fract(r * 57.1)));
    c += vec3(0.75, 0.85, 1.0) * uSunC.w * step(0.80, r) * (0.03 + 0.40 * s * s * s * s) * soft(0.070, 0.02, l) * soft(-0.6, 0.5, vN.y);
  }
  o = vec4(c, 1.0);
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
  return (soft(top, top - uMistA.z, p.y) * soft(0.36, 0.66, n) * uMist.w + bank + uDusk.w * exp(-max(p.y, 0.0) * 1.25)) * soft(-0.05, 1.3, side) * soft(-0.9, -0.1, p.y);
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
      float l = 0.0;
      if (uSun.w > 0.0) { vec3 q = inShade(1, p); l = mix(1.0, tap(q, 1.0, vec2(0.0)), inside(q)); }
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

// The print: mist over the picture, then light to colour as film does it.
const F_PRINT = HEAD + LIGHT + `
uniform sampler2D uScene, uHaze, uBloom;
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
  o = vec4(film(c) + (grain() - 0.5) / 180.0, 1.0);
}`;

/* ── The land from the file ── */
// Long work is cut in slices, so that the page stays awake.
const breathe = () => new Promise((go) => setTimeout(go, 0));

async function readLand(buffer) {
  const n = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n)));
  const stream = new Blob([new Uint8Array(buffer, 4 + n)]).stream().pipeThrough(new DecompressionStream("gzip"));
  const raw = new Uint8Array(await new Response(stream).arrayBuffer()), r = { x: Float64Array.from(head.x), z: Float64Array.from(head.z), houses: head.houses || [], places: head.places || {} };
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
  for (let j = 0, k = 0; j < nz; j++) {
    if (j % 100 === 0) await breathe();
    for (let i = 0; i < nx; i++, k += 4) {
      const h = v[k >> 2] * scale + add;
      out[k] = h / 4 * 65535; out[k + 1] = sample(r.old, i, j) * OLD * 65535; out[k + 2] = clamp((h - sample(broad, i, j) + 4) / 8, 0, 1) * 65535;
    }
  }
  return out;
}
// What lies on the ground, four things to a texture: running water, loose ground, open sky, old lakes; then
// the kinds of rock and ground, each with a channel of its own so that borders can be soft.
const KINDS = { 1: [1, 0], 2: [2, 3], 3: [2, 3], 4: [1, 1], 5: [1, 2], 6: [1, 3], 7: [2, 0], 8: [2, 1], 9: [2, 2] };   // number in the file: texture, channel
function covers(r) {
  const n = r.rock.v.length, out = [0, 1, 2].map(() => new Uint8Array(n * 4)), first = [r.flow.v, r.loose.v, r.sky.v, r.lake.v];
  for (let i = 0; i < n; i++) {
    const k = KINDS[r.rock.v[i]];
    for (let c = 0; c < 4; c++) out[0][i * 4 + c] = first[c][i];
    if (k) out[k[0]][i * 4 + k[1]] = 255;
  }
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

// Spruce trees where they would grow: low and gentle ground, not in the river, the meadow or the houses, more of them by the water.
// Closest together where the reader comes close: round the village, on the plain by the river, below the ice, then everywhere.
// Each wood: middle, width, share of the trees.
const WOODS = [[-4.6, 0, 3.0, 2.5, 0.46], [-6.8, 0.7, 2.7, 2.8, 0.30], [-2.9, -0.6, 1.8, 1.8, 0.08], [-2.5, -0.5, 9, 11, 0.16]];
function plant(r, [cx, cz, wx, wz, share], many) {
  const roll = dice(29 + cx * 10), out = [], rock = r.rock;
  for (let tries = 0; tries < share * many * 40 && out.length < share * many * 4; tries++) {
    const x = cx + (roll() - 0.5) * wx, z = cz + (roll() - 0.5) * wz;
    const c = seat(r.x, x), w = seat(r.z, z), h = sample(r.new, c, w), k = rock.v[Math.round(w / rock.step) * rock.nx + Math.round(c / rock.step)];
    if (h < 0.10 || h > 0.86 || k === 1 || k === 2 || k === 3 || k === 7 || r.houses.some((e) => Math.hypot(e[0] - x, e[1] - z) < 0.038)) continue;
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
// The houses of the village: four walls, a steep roof, windows. Every corner: place seen from the foot, shade, foot, size, colour, light.
function homeMesh(r) {
  const roll = dice(3), out = [], walls = ["#59362c", "#6a5746", "#a8a297", "#5a4334", "#b5ab9a", "#7c6850", "#9a9387"].map(rgb), roofs = ["#33343a", "#443d39"].map(rgb), pane = rgb("#ffcf8a");
  for (const [x, z, yaw, size] of r.houses) {
    const s = size * 0.026, l = 0.62, w = 0.42, h = 0.46, top = 0.92, low = -0.4, co = Math.cos(yaw), si = Math.sin(yaw), foot = lookNew(r, x, z) + 0.02 * s;
    const wall = walls[(roll() * walls.length) | 0], roof = roofs[(roll() * 2) | 0];
    const face = (c, lit, ...p) => { for (let i = 2; i < p.length; i++) for (const [a, b, d] of [p[0], p[i - 1], p[i]]) out.push(a * co - d * si, b, a * si + d * co, 1, x, foot, z, s, ...c, lit); };
    for (const e of [-1, 1]) {
      face(wall, 0, [-l, low, e * w], [l, low, e * w], [l, h, e * w], [-l, h, e * w]);
      face(wall, 0, [e * l, low, w], [e * l, low, -w], [e * l, h, -w], [e * l, top, 0], [e * l, h, w]);
      face(roof, 0, [-l - 0.1, h - 0.09, e * (w + 0.1)], [l + 0.1, h - 0.09, e * (w + 0.1)], [l + 0.1, top + 0.02, 0], [-l - 0.1, top + 0.02, 0]);
      const g = e * (w + 0.012), k = e * (l + 0.012);
      for (const c of [-0.32, 0.32]) face(pane, 1, [c - 0.1, 0.17, g], [c + 0.1, 0.17, g], [c + 0.1, 0.38, g], [c - 0.1, 0.38, g]);
      face(pane, 1, [k, 0.18, -0.1], [k, 0.18, 0.1], [k, 0.41, 0.1], [k, 0.41, -0.1]);
    }
  }
  return new Float32Array(out);
}

/* ── Light ──
   by the height of the sun over the horizon, in degrees: how much red, green and blue light there is */
const bySun = (...rows) => [1, 2, 3].map((k) => curve(rows.map((r) => [r[0], r[k]])));
const SUNLIGHT = bySun([-1.2, 0, 0, 0], [0.6, 0.60, 0.26, 0.10], [3, 1.60, 0.96, 0.52], [8, 2.9, 1.95, 1.15], [16, 3.5, 2.65, 1.75], [30, 3.4, 3.05, 2.62], [55, 3.5, 3.3, 3.0]);
const SKYLIGHT = bySun([-20, 0.015, 0.025, 0.050], [-9, 0.032, 0.045, 0.085], [-3, 0.080, 0.098, 0.165], [1, 0.135, 0.165, 0.245], [8, 0.165, 0.25, 0.42], [20, 0.205, 0.32, 0.53], [55, 0.24, 0.32, 0.45]);
const DUSKLIGHT = bySun([-15, 0, 0, 0], [-7, 0.035, 0.022, 0.034], [-1, 0.20, 0.105, 0.085], [4, 0.26, 0.150, 0.085], [12, 0.11, 0.075, 0.045], [26, 0, 0, 0]);
const MOONLIGHT = [0.085, 0.118, 0.190];
// the dark air behind the block: overhead, the light in it, below
const AIRTOP = bySun([-18, 0.0032, 0.0050, 0.0100], [-5, 0.0070, 0.0088, 0.0175], [2, 0.0125, 0.0145, 0.0230], [12, 0.0145, 0.0195, 0.0280], [55, 0.0150, 0.0210, 0.0290]);
const AIRGLOW = bySun([-18, 0.006, 0.010, 0.020], [-6, 0.030, 0.026, 0.038], [-1, 0.120, 0.070, 0.058], [5, 0.150, 0.106, 0.078], [12, 0.108, 0.103, 0.102], [22, 0.086, 0.098, 0.111], [55, 0.066, 0.092, 0.118]);
const AIRLOW = bySun([-18, 0.0018, 0.0024, 0.0050], [0, 0.0036, 0.0034, 0.0050], [15, 0.0036, 0.0044, 0.0058], [55, 0.0036, 0.0046, 0.0060]);
const EXPOSE = curve([[-18, 2.3], [-6, 1.75], [0, 1.3], [8, 1.05], [20, 0.88], [55, 0.74]]);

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
const HOUR = line(6.9, 9.2, 9.4, 9.6, 15.2, 15.6, 16.0, 17.0);          // one day from the first step to the last
const LIFT = line(2.2, 1.12, 1.05, 2.0, 1.3, 1.25, 1.5, 1.1);          // flat land catches less of a low sun
const DAY = line(0.9, 0.95, 1, 1, 0.8, 0.9, 1, 1);
const SNOWLINE = line(0.62, 3, 3, 3, 1.35, 1.35, 1.05, 1.05);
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
  [0.0, -1.75, -1.0, -19, 18, 21.5, 11.0, 24],
  [0.0, -1.55, 0.6, -16, 25, 14.5, 9.6, 26],
  [0.0, -1.65, 0.2, -22, 24, 18.0, 10.4, 26],
  [0.0, -1.80, -0.4, -36, 21, 27.0, 12.0, 26],
  [-0.6, -1.75, 0.4, -20, 19, 23.0, 12.8, 26],
  [0.2, -1.55, 0.2, -20, 21, 18.5, 10.4, 26],
  [0.5, -0.90, -0.6, -24, 18, 22.0, 13.0, 28],
  [-2.2, 0.85, -0.8, -55, 14, 7.4, 4.1, 38],
];
const TALL = [
  [0.0, -1.10, 0.4, -34, 22, 12.5, 11.0, 26],
  [0.0, -0.70, 1.4, -30, 29, 9.2, 9.0, 28],
  [0.0, -0.80, 1.0, -34, 28, 10.5, 9.5, 28],
  [0.0, -1.00, 0.4, -36, 30, 15.0, 12.0, 28],
  [1.8, -1.20, 1.4, -36, 23, 11.5, 10.5, 28],
  [0.6, -1.00, 1.2, -38, 26, 11.0, 10.0, 28],
  [-0.6, -0.20, 0.2, -44, 24, 11.5, 11.0, 30],
  [-2.6, 0.75, -0.6, -72, 27, 5.0, 6.0, 38],
];
const keys = (rows) => rows[0].map((_, k) => curve(rows.map((r, t) => [t, r[k]])));
const CAMWIDE = keys(WIDE), CAMTALL = keys(TALL);
// For each place: side, height, how much must fit across and up, lens, how far over the ground the camera looks, share of the mist.
const VISITS = {
  river: [-83, 7, 1.7, 1.45, 42, 0.42, 0.05], village: [-63, 7.5, 1.35, 1.14, 46, 0.41, 0.8], nappe: [-80, 12, 1.9, 1.7, 36, 0.0, 0.7], glacier: [-62, 12, 2.5, 2.2, 40, 0.42, 1],
  summit: [-60, 5, 2.6, 2.3, 38, -0.35, 1], suture: [-18, 19, 2.2, 1.9, 38, 0.12, 1], granite: [-56, 11, 2.4, 2.1, 38, 0.0, 1],
};
// How fine everything is. grid: columns and rows of each half of the land, sea: columns of each half of the sea floor
const TIERS = {
  high: { grid: [256, 320], sea: 72, shade: 2048, trees: 26000, haze: 26, smooth: 4 },
  mid: { grid: [192, 240], sea: 56, shade: 1536, trees: 15000, haze: 16, smooth: 4 },
  low: { grid: [128, 160], sea: 40, shade: 1024, trees: 5000, haze: 10, smooth: 2 },
};
/* ── The scene ── */
async function create(canvas, options) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
  const float = gl && gl.getExtension("EXT_color_buffer_float");                   // room for light brighter than white
  if (!gl || !(float || gl.getExtension("EXT_color_buffer_half_float")) || typeof DecompressionStream === "undefined") return null;
  const tier = TIERS[options.tier] || TIERS.high, still = !!options.reduced;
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
    tile: program(V_FULL, F_TILE), shape: program(V_FULL, F_SHAPE), skin: program(V_FULL, F_SKIN),
    landshade: program(V_LAND, F_NONE), smallshade: program(V_SMALL, F_NONE),
    land: program(V_LAND, F_LAND), seabed: program(V_SEABED, F_SEABED), cut: program(V_CUT, F_CUT), seacut: program(V_SEACUT, F_CUT),
    water: program(V_WATER, F_WATER), pane: program(V_PANE, F_PANE), small: program(V_SMALL, F_SMALL), puff: program(V_PUFF, F_PUFF),
    sky: program(V_FULL, F_SKY), haze: program(V_FULL, F_HAZE), soften: program(V_FULL, F_SOFTEN), shine: program(V_FULL, F_SHINE), print: program(V_FULL, F_PRINT),
  };
  let sound = true;
  for (const p of made) {
    while (together && !gl.isContextLost() && !gl.getProgramParameter(p.id, together.COMPLETION_STATUS_KHR)) await new Promise((go) => setTimeout(go, 15));
    await breathe();
    if (!gl.getProgramParameter(p.id, gl.LINK_STATUS)) {
      if (window.console && !gl.isContextLost()) console.error("The 3D scene could not start: " + gl.getProgramInfoLog(p.id) + gl.getAttachedShaders(p.id).map((s) => gl.getShaderInfoLog(s) || "").join("\n"));
      sound = false; continue;
    }
    const n = gl.getProgramParameter(p.id, gl.ACTIVE_UNIFORMS), frame = gl.getUniformBlockIndex(p.id, "Frame");
    gl.useProgram(p.id);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p.id, i).name, at = gl.getUniformLocation(p.id, name);
      if (at) { p.at[name] = at; if (MAPS.includes(name)) gl.uniform1i(at, MAPS.indexOf(name)); }
    }
    if (frame !== gl.INVALID_INDEX) gl.uniformBlockBinding(p.id, frame, 0);
    if (p.at.uSeam) gl.uniform4i(p.at.uSeam, range.seam, nearest(range.x, -INNER), nearest(range.x, INNER), 0);
    if (p.at.uSteps) gl.uniform1i(p.at.uSteps, tier.haze);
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
  const fire = range.fire; texture("uCones", gl.R16F, fire.nx, fire.nz, gl.RED, gl.FLOAT, Float32Array.from(fire.v, (v) => v * fire.scale), gl.LINEAR);
  const shape = drawTo(texture("uShape", gl.RGBA8, NX + 1, NZ, RGBA, U8, null, gl.NEAREST));
  const skinTex = texture("uSkin", gl.RGB10_A2, NX + 1, NZ, RGBA, gl.UNSIGNED_INT_2_10_10_10_REV, null, BLUR), skin = drawTo(skinTex);
  // rows 0 and 1: the columns of the grid, left and right, 2: its rows, 3 and 4: the file's own X and Z. Each: position, place in the file
  let [cols, rows] = tier.grid; const GW = Math.max(NX, NZ, cols + 1, rows + 1), grid = new Float32Array(GW * 4);
  texture("uGrid", gl.RGBA32F, GW, 5, RGBA, gl.FLOAT, null, gl.NEAREST);
  const lineUp = (row) => { bind("uGrid", gridTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, GW, 1, RGBA, gl.FLOAT, grid); }, gridTex = gl.getParameter(gl.TEXTURE_BINDING_2D);
  range.x.forEach((v, i) => { grid[i * 4] = v; }); lineUp(3);
  range.z.forEach((v, i) => { grid[i * 4] = v; }); lineUp(4);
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
  // sizes: how many numbers each thing about a corner takes; each: four more numbers for every copy of the mesh
  function mesh(data, sizes, each) {
    const vao = gl.createVertexArray(), stride = sizes.reduce((a, b) => a + b, 0) * 4;
    const fillUp = (numbers) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, numbers, gl.STATIC_DRAW); };
    gl.bindVertexArray(vao); fillUp(data);
    sizes.reduce((off, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, off); return off + n * 4; }, 0);
    if (each) { fillUp(each); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1); }
    return { vao, count: data.byteLength / stride, each: each ? each.length / 4 : 1 };
  }
  const SEA = tier.sea, PUFFS = 14, WAVES = 60, M = {};
  // The grids of the land and the sea floor. A triangle of three pixels costs as much paint as one of ten, so when
  // the page asks for fewer pixels (see quality) the grid gets coarser too, or little would be won.
  function weaveAll() {
    const c = tier.grid[0] * (q < 0.9 ? 0.75 : 1);
    if (M.land && c === cols) return;
    for (const k of ["land", "coarse", "sea"]) if (M[k]) { gl.deleteVertexArray(M[k].vao); gl.deleteBuffer(M[k].index); }
    cols = c; rows = c * 1.25;
    M.land = woven(cols + 1, rows + 1, 1); M.coarse = woven(cols + 1, rows + 1, 2); M.sea = woven(SEA + 2, rows + 1, 1);
    laid.fill(NaN); shaded.fill(NaN);
  }
  M.woods = [];
  for (const wood of WOODS) { const trees = plant(range, wood, tier.trees); M.woods.push({ at: wood, close: mesh(spruce(CLOSE), [4], trees), afar: mesh(spruce(AFAR), [4], trees) }); await breathe(); }
  M.homes = mesh(homeMesh(range), [4, 4, 4]); gl.vertexAttrib4f(2, 0, 0, 0, -1);

  /* What is drawn into: the scene with smooth edges, its mist, its shine */
  const HDR = float ? gl.R11F_G11F_B10F : gl.RGBA16F, HDRF = float ? gl.RGB : RGBA, HDRT = float ? gl.UNSIGNED_INT_10F_11F_11F_REV : gl.HALF_FLOAT;
  const room = { w: 0, h: 0, tex: [], fbo: [], rbo: [], haze: [], shine: [] };
  function build(w, h) {
    if (room.w === w && room.h === h) return;
    weaveAll();
    room.tex.forEach((t) => gl.deleteTexture(t)); room.fbo.forEach((f) => gl.deleteFramebuffer(f)); room.rbo.forEach((r) => gl.deleteRenderbuffer(r));
    Object.assign(room, { w, h, tex: [], fbo: [], rbo: [], haze: [], shine: [] });
    const target = (name, inside, a, b, format, type) => { const t = texture(name, inside, a, b, format, type, null, gl.LINEAR), f = drawTo(t); room.tex.push(t); room.fbo.push(f); return { t, f, w: a, h: b }; };
    const most = gl.getInternalformatParameter(gl.RENDERBUFFER, HDR, gl.SAMPLES), many = Math.min(tier.smooth, most && most.length ? most[0] : 0);
    room.smooth = gl.createFramebuffer(); room.fbo.push(room.smooth); gl.bindFramebuffer(gl.FRAMEBUFFER, room.smooth);
    for (const [inside, at] of [[HDR, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      const r = gl.createRenderbuffer(); room.rbo.push(r);
      gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, many, inside, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r);
    }
    room.scene = target("uScene", HDR, w, h, HDRF, HDRT);
    const depth = texture("uDepth", gl.DEPTH_COMPONENT24, w, h, 0, 0, null, gl.NEAREST);
    room.tex.push(depth); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    for (let k = 0; k < 2; k++) room.haze.push(target("uHaze", gl.RGBA16F, Math.ceil(w / 2), Math.ceil(h / 2), RGBA, gl.HALF_FLOAT));
    for (let k = 0, a = w / 2, b = h / 2; k < 4; k++) room.shine.push(target("uBloom", HDR, a = Math.max(1, Math.ceil(a / 2)), b = Math.max(1, Math.ceil(b / 2)), HDRF, HDRT));
  }

  /* ── The same sums in JS ── */
  const S = { t: NaN, W: 0, half: 5, xL: 0, xR: 0, mid: 0, belt: 1, out: 0, coast: 1, offs: 0, seabed: 0, grow: 0, cool: 0, alive: 0, dip: 0, hang: 1 };
  const path = new Float32Array(POINTS * 4), bent = [0, 0, 0];
  const wave = (z) => S.coast * (0.40 * Math.sin(z * 0.62 + 0.9) + 0.18 * Math.sin(z * 1.43 + 2.2));
  const away = (side, d0) => { const i = Math.min(d0, INNER); return i + S.belt * BELT[side < 0 ? 0 : 1] * smooth(0, 5, i) + (d0 - i) * S.out; };
  const offs = (z) => 0.55 * (1 - smooth(1.12, 1.28, z)) - 0.95 * (1 - smooth(-2.38, -2.22, z)) + 0.7 * (1 - smooth(-6.08, -5.92, z));
  function slab(s) {
    const k = clamp((s + BEND) / STEP, 0, POINTS - 1.001), i = k | 0, a = i * 4;
    for (let c = 0; c < 3; c++) bent[c] = mix(path[a + c], path[a + 4 + c], k - i);
    return bent;
  }
  function plateX(side, d, z) {
    const s = -S.W - d;
    return S.xR + wave(z) * (1 - smooth(0, 7, d)) + (side > 0 ? d + slab(0)[0] * S.hang : mix(s, s < -BEND ? s : slab(s)[0], S.hang));
  }
  function floorY(q, s) {
    q = Math.max(q, 0);
    return mix(-0.5, -(0.44 + 0.27 * Math.sqrt(q + S.cool)) - 0.10 * S.alive * Math.exp(-q * q * 60), S.seabed) + S.dip * (0.05 * Math.exp(-(s + 1.5) * (s + 1.5) * 4) - 0.16 * Math.exp(-s * s * 2.5));
  }

  // the numbers that a moment t is made of. narrow: 1 for a tall window, where the ocean is not opened as wide
  const cone = new Float32Array(CONES * 4), tip = new Float32Array(CONES * 4), VOLCANOES = COASTFIRE.concat(RIFTCONES);
  VOLCANOES.forEach((v, i) => { cone[i * 4 + 1] = v[1]; tip[i * 4] = seat(range.x, v[0]) + (v[0] > 0 ? 1 : 0); tip[i * 4 + 1] = seat(range.z, v[1]); });
  function settle(t, narrow) {
    const wide = mix(10, 8.4, narrow), W = WIDTH(t) * wide, late = t > 3.25;
    S.t = t; S.W = W; S.half = wide / 2; S.mid = late ? wide / 2 : W / 2;
    S.xR = late ? TRENCH(t) * wide / 2 : W / 2; S.xL = S.xR - W;
    S.belt = SQUEEZE(t); S.out = UNFOLD(t); S.coast = COAST(t); S.offs = late ? 1 : smooth(0.5, 3, W);
    S.seabed = SEABED(t); S.grow = GROW(t); S.cool = COOL(t); S.alive = ALIVE(t); S.dip = DIP(t); S.hang = HANG(t);
    // the bend: from flat to steep, added up in small steps
    let x = 0, y = 0, a = 0;
    for (let i = 0; i < POINTS; i++) {
      const s = i * STEP - BEND, k = i * 4;
      path[k] = x - BEND; path[k + 1] = y; path[k + 2] = a; path[k + 3] = floorY(Math.abs(W + s - S.mid - S.offs * offs(FRONT)), s) + y;
      for (let j = 0; j < 5; j++) { a = S.dip * STEEP * smooth(-BEND, 1.3, s + (j + 0.5) * STEP / 5); x += Math.cos(a) * STEP / 5; y -= Math.sin(a) * STEP / 5; }
      a = S.dip * STEEP * smooth(-BEND, 1.3, s + STEP);
    }
    // the volcanoes stand on the land wherever it is now
    const coast = VOLCANO(t), rift = RIFTFIRE(t);
    for (let i = 0; i < CONES; i++) {
      const v = VOLCANOES[i], k = i * 4, first = i < COASTFIRE.length, up = first ? coast : rift, side = Math.sign(v[0]);
      cone[k] = plateX(side, away(side, Math.abs(v[0])), v[1]); cone[k + 2] = up < 0.004 ? 0 : v[2] * up; cone[k + 3] = v[3] * (0.35 + 0.65 * up);
      tip[k + 2] = smooth(0.15, 0.6, up); tip[k + 3] = smooth(0.5, 1, up) * (first ? 1 : 0.8);
    }
  }

  /* ── The camera ── */
  let cssW = 1, cssH = 1, dpr = 1, q = 1, time = 0, yaw = 0, pitch = 0, near = 1;
  const want = [2, 2];         // the size the next picture is to have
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
    if (flying) {
      if (flight < 0) flight = now;
      const k = clamp((now - flight) / (still ? 1 : 1700), 0, 1), e = k * k * k * (k * (6 * k - 15) + 10), hop = Math.sin(Math.PI * e);
      flown = e;
      for (let i = 0; i < 9; i++) view[i] = mix(from[i], goal[i], e);
      view[4] += 7 * hop; view[5] *= 1 + 0.35 * hop; view[6] *= 1 + 0.35 * hop;
      if (k >= 1) flying = false;
    } else view.set(goal);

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
  const laid = new Float64Array(6).fill(NaN), lie = new Float64Array(6);
  function lay(D) {
    const w = clamp(D * 0.30, 1, 9), z = clamp(view[2], BACK, FRONT);
    lie[0] = view[0]; lie[1] = z; lie[2] = w; lie[3] = S.belt; lie[4] = S.out; lie[5] = S.xR;
    if (!changed(laid, lie)) return;
    const inner = Math.round(cols * (1 - Math.max(0.02, 0.17 * S.out)));         // the outer land gets its columns as it folds out
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1, c = finished(s, clamp(k ? view[0] - S.xR : S.xL - view[0], 0, 20), S.belt), low = Math.asinh(-c / w), high = Math.asinh((INNER - c) / w);
      for (let i = 0; i <= cols; i++) {
        const X = i === 0 ? 0 : i < inner ? c + w * Math.sinh(mix(low, high, i / inner)) : mix(INNER, 12, (i - inner) / (cols - inner));
        grid[i * 4] = s * X; grid[i * 4 + 1] = i ? seat(range.x, s * X) : range.seam;
      }
      lineUp(k);
    }
    const low = Math.asinh((z - FRONT) / w), high = Math.asinh((z - BACK) / w);
    for (let i = 0; i <= rows; i++) { const Z = i === 0 ? FRONT : i === rows ? BACK : z - w * Math.sinh(mix(low, high, i / rows)); grid[i * 4] = Z; grid[i * 4 + 1] = seat(range.z, Z); }
    lineUp(2);
  }

  /* ── Light ── */
  let wish = null, hour = NaN, clock = NaN;           // the hour asked for, the hour now, when the last picture was made
  let high = 0, power = 0, night = 0;                 // the sun over the horizon in degrees, how strong the light in the sky is (sun or moon), 1 in the night
  const sun = [0, 1, 0], glare = [0, 0];              // towards the light, and on the ground towards the sun even when it is down
  function ease(now, t) {
    const to = wish === null ? HOUR(t) : wish, dt = isNaN(clock) ? 1e9 : Math.max(now - clock, 0);
    clock = now;
    if (isNaN(hour)) hour = to;
    const gap = ((((to - hour) % 24) + 36) % 24) - 12;      // the short way round the clock
    if (Math.abs(gap) < 0.002) { hour = to; return false; }
    hour = (hour + gap * (1 - Math.exp(-dt / 170)) + 24) % 24;
    return true;
  }
  function daylight() {
    // the sun comes up at the back to the right at 6, stands in front at 12 and goes down at the back to the left at 18
    const day = hour >= 6 && hour <= 18, k = day ? (hour - 6) / 12 : ((hour + 6) % 24) / 12, side = day ? 115 - 230 * k : -115 - 130 * k;
    high = (day ? 55 : -32) * Math.sin(Math.PI * k);
    glare[0] = Math.sin(side * DEG); glare[1] = Math.cos(side * DEG);
    const moon = high < -3.2, e = (moon ? 34 : Math.max(high, 0.4)) * DEG, a = (moon ? 58 - 76 * k : side) * DEG;
    sun[0] = Math.sin(a) * Math.cos(e); sun[1] = Math.sin(e); sun[2] = Math.cos(a) * Math.cos(e);
    night = smooth(-3.2, -11, high); power = moon ? night : smooth(-1.2, 1.5, high);
  }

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
      corner[0] = i & 1 ? S.xR + away(1, 12) + 0.6 : S.xL - away(-1, 12) - 0.2; corner[1] = i & 2 ? 2.9 : -1.6; corner[2] = i & 4 ? FRONT + 0.05 : BACK - 0.05;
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

  /* ── The numbers for the shaders ── */
  function set(name, a, b, c, d) { const o = SLOT[name]; F[o] = a; F[o + 1] = b; F[o + 2] = c; F[o + 3] = d; }
  const WHITE = [1, 1, 1], tint = [1, 1, 1], tinted = (t, k) => { for (let c = 0; c < 3; c++) tint[c] = Math.pow(TONE.uAir[c](t), k); };
  const bySky = (name, table, k, tint, w) => set(name, table[0](high) * k * tint[0], table[1](high) * k * tint[1], table[2](high) * k * tint[2], w);
  function fill(now, t, D) {
    const s = still ? 0 : (now / 1000) % 7200, day = DAY(t), g = SLOT.uSkyA, w = SLOT.uSunC, bright = EXPOSE(high) * LIFT(t), fire = RIFTFIRE(t);
    F.set(VP, 0);
    set("uCam", eye[0], eye[1], eye[2], s);
    set("uSun", sun[0], sun[1], sun[2], power);
    tinted(t, 0.4);
    if (high < -3.2) set("uSunC", MOONLIGHT[0] * power, MOONLIGHT[1] * power, MOONLIGHT[2] * power, night); else bySky("uSunC", SUNLIGHT, day, tint, 0);
    bySky("uSkyA", SKYLIGHT, day, tint, 0);
    // light thrown back by the ground
    set("uGndA", F[g] * 0.22 + F[w] * 0.045, F[g + 1] * 0.22 + F[w + 1] * 0.040, F[g + 2] * 0.20 + F[w + 2] * 0.032, smooth(1.15, 1.6, t) * (1 - smooth(5.45, 5.75, t)));
    bySky("uDusk", DUSKLIGHT, day, WHITE, HAZE(t) * (0.2 + 0.8 * view[8]));
    tinted(t, 0.7);
    bySky("uTop", AIRTOP, AIR(t), tint, 0); bySky("uHor", AIRGLOW, AIR(t), tint, 0); bySky("uLow", AIRLOW, AIR(t), tint, 0);
    set("uMist", tint[0], tint[1], tint[2], MISTMUCH(t) * view[8]);
    for (const name in TONE) if (name !== "uAir") set(name, TONE[name][0](t), TONE[name][1](t), TONE[name][2](t), TONE[name][3](t));
    // the light behind the block: just over its far edge, a little towards the sun
    const flat = Math.hypot(ahead[0], ahead[2]);
    point[0] = view[0] + ahead[0] / flat * 9; point[1] = mix(0.5, 1.1, S.grow); point[2] = view[2] + ahead[2] / flat * 9; project(point);
    set("uGlow", mix(seen[0], lens[2], 0.5) + 0.5 * (glare[0] * right[0] + glare[1] * right[2]), clamp(seen[1], -0.2, 0.9), 0.80, mix(2.3, 1.7, S.grow));
    set("uMistA", MISTTOP(t), MISTWAVE(t), MISTDEEP(t), TILT(t)); set("uMistB", s * 0.0030, s * 0.0011, 0.055, CLOUDS(t));
    set("uFog", D + FOGFROM(t), FOGMUCH(t), S.xL - away(-1, 12), S.xR + away(1, 12));
    set("uEdge", S.xL, S.xR, S.W, S.mid); set("uForm", S.belt, S.out, S.coast, S.offs);
    set("uAge", RIFT(t), PASSIVE(t), ACTIVE(t), S.seabed); set("uGrow", S.grow, S.cool, S.alive, WEDGE(t));
    set("uSea", LEVEL(t), S.dip, t > 3.25 ? S.half * 2 - S.W : 0, S.hang);
    set("uFire", S.xL + S.mid + wave(FRONT), Math.min(Math.max(S.alive, fire * 0.8 * smooth(0.55, 1, t)), 1) * smooth(0.45, 1, t), mix(-0.72, -0.62, S.seabed), fire);
    // the melt starts just above the sinking plate, straight under the volcano
    const vent = cone[0], under = vent - 0.1 - S.xR - wave(FRONT);
    let k = 1; while (k < POINTS - 1 && path[k * 4] < under) k++;
    set("uArc", vent, VOLCANO(t), vent - 0.1, mix(path[k * 4 - 1], path[k * 4 + 3], ramp(path[k * 4 - 4], path[k * 4], under)) + 0.24);
    set("uRift", SHOULDER(t), DEEP(t), PLUTON(t), HOMES(t)); set("uMore", S.half, SNOWLINE(t), VOLCANO(t), BREAK(t));
    set("uView", 2 / canvas.width, 2 / canvas.height, bright, 0.85 / bright);          // what glows by itself stays as dim or bright by night as by day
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
  function use(p, a, b, c, d) { gl.useProgram(p.id); if (p.at.uPart) gl.uniform4i(p.at.uPart, a, b || 0, c || 0, d || 0); }
  // turned: the last strip first
  function sheet(m, turned) {
    gl.bindVertexArray(m.vao);
    if (!turned) gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
    else for (let k = Math.ceil(m.count / m.strip) - 1; k >= 0; k--) gl.drawElements(gl.TRIANGLES, Math.min(m.strip, m.count - k * m.strip), gl.UNSIGNED_INT, k * m.strip * 4);
    did(m.count);
  }
  function quads(n) { gl.bindVertexArray(nothing); gl.drawArrays(gl.TRIANGLES, 0, n * 6); did(n * 6); }
  function whole(p, to, w, h) { gl.useProgram(p.id); if (to !== undefined) { gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.viewport(0, 0, w, h); } gl.bindVertexArray(nothing); gl.drawArrays(gl.TRIANGLES, 0, 3); did(3); }
  // trees and houses, into the picture (0) or the close shadow (1)
  function small(p, m, into) { gl.useProgram(p.id); gl.uniform1i(p.at.uInto, into); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, m.each); did(m.count * m.each); }
  function pane(back, far, parts) {
    gl.useProgram(P.pane.id); gl.uniform1f(P.pane.at.uFar, far);
    for (let k = 0; k < parts; k++) { const n = k > 1 ? SEA : cols; use(P.pane, k, back, n, rows); quads(n); }
  }
  // the cut faces that look one way: 0 front, 1 back, 2 the left end, 3 the right end
  function faces(way, sea) {
    const x = way < 2 ? 0 : way * 2 - 5, z = way === 0 ? 1 : way === 1 ? -1 : 0;
    gl.useProgram(P.cut.id); gl.uniform3f(P.cut.at.uFace, x, 0, z);
    if (way > 1) { use(P.cut, 2, way - 2, rows, cols); quads(rows * 5); return; }
    for (let k = 0; k < 2; k++) { use(P.cut, way, k, cols, rows); quads(cols * 5); }
    if (!sea) return;
    gl.useProgram(P.seacut.id); gl.uniform3f(P.seacut.at.uFace, x, 0, z);
    for (let k = 0; k < 2; k++) { use(P.seacut, way, k, SEA); quads(SEA * 4); }
  }
  function shineStep(from, to, first, much) { bind("uScene", from.t); gl.useProgram(P.shine.id); gl.uniform4f(P.shine.at.uStep, 1 / from.w, 1 / from.h, first, much); whole(P.shine, to.f, to.w, to.h); }

  const ready = new Float64Array(2).fill(NaN), moment = [0, 0], shaded = new Float32Array(25).fill(NaN), shadeNow = new Float32Array(25), GONE = [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT];
  function frame(now) {
    if (gl.isContextLost()) return false;
    // a new size empties the canvas, so it waits for the picture that fills it again
    if (canvas.width !== want[0] || canvas.height !== want[1]) { canvas.width = want[0]; canvas.height = want[1]; }
    const W = canvas.width, H = canvas.height, t = time, narrow = smooth(1.45, 0.95, free[0] / free[1]);
    build(W, H);
    settle(t, narrow);
    const turning = ease(now, t);
    daylight();
    const D = aim(now, t, narrow);
    lay(D); fill(now, t, D);
    count.tris = count.calls = 0;
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);

    // the land's shape and skin, only when the time has moved
    moment[0] = t; moment[1] = narrow;
    if (changed(ready, moment)) {
      whole(P.shape, shape, NX + 1, NZ); whole(P.skin, skin, NX + 1, NZ);
      bind("uSkin", skinTex); gl.generateMipmap(gl.TEXTURE_2D);
      shaded[0] = NaN;
    }
    // the shadows, only when the land, the sun or the sun's pictures have moved
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const homes = HOMES(t) > 0;
    for (let k = 0; k < 24; k++) shadeNow[k] = F[SLOT.uShade + k];
    if (power > 0 && changed(shaded, shadeNow)) {
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 2); gl.viewport(0, 0, N, N);
      for (let m = 0; m < 2; m++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, shades[m]); gl.clear(gl.DEPTH_BUFFER_BIT);
        for (let k = 0; k < 2; k++) { use(P.landshade, k, cols + 1); gl.uniform1i(P.landshade.at.uInto, m + 1); sheet(m ? M.coarse : M.land); }
        if (homes && m === 0) { for (const w of M.woods) small(P.smallshade, w.afar, 1); small(P.smallshade, M.homes, 1); }
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, room.smooth); gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    const open = t > 1.12, sea = open && t < 5.72, front = eye[2] > FRONT, back = eye[2] < BACK;
    // The land, nearest strips first and without the sides of hills that look away, so that what a ridge hides is not painted.
    // Both plates count their columns from the middle, so they are mirrored.
    const first = ahead[0] > 0 ? 0 : 1;
    gl.enable(gl.CULL_FACE);
    for (const k of [first, 1 - first]) { gl.frontFace(k ? gl.CCW : gl.CW); use(P.land, k, cols + 1); sheet(M.land, k === first); }
    gl.disable(gl.CULL_FACE); gl.frontFace(gl.CCW);
    if (sea) for (let k = 0; k < 2; k++) { use(P.seabed, k, SEA + 2); sheet(M.sea); }
    if (front) faces(0, open && t < 6.8); if (back) faces(1, open && t < 6.8);
    if (eye[0] < F[SLOT.uFog + 2] + 1) faces(2); if (eye[0] > F[SLOT.uFog + 3] - 1) faces(3);
    if (homes) { for (const w of M.woods) small(P.small, Math.hypot(eye[0] - w.at[0], eye[2] - w.at[1]) < 2.6 ? w.close : w.afar, 0); small(P.small, M.homes, 0); }
    whole(P.sky);

    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (LEVEL(t) > -1 && t < 5.72) {
      if (!front) pane(0, 1, open ? 4 : 2); if (!back) pane(1, 1, open ? 4 : 2);         // the far wall of the sea
      use(P.water, 0, 0, 1, WAVES); quads(WAVES);
      gl.depthMask(false);
      if (front) pane(0, 0, open ? 4 : 2); if (back) pane(1, 0, open ? 4 : 2);           // the clear cut through it
    }
    gl.depthMask(false);
    if (VOLCANO(t) + RIFTFIRE(t) > 0.01) { use(P.puff, PUFFS); quads(PUFFS * CONES); }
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
    bind("uScene", room.scene.t); bind("uBloom", shine[0].t);
    whole(P.print, null, W, H);
    gl.bindVertexArray(null);
    scene.stats.calls = count.calls; scene.stats.tris = Math.round(count.tris);
    return flying || turning || !still;
  }

  /* ── Places of the names ── */
  // when a name shows: [from, to], fading over 0.2 at each end
  const SHOWN = {
    crust: [-1, 0.45], mantle: [-1, 0.45], asthenosphere: [-1, 0.45], riftvalley: [0.75, 1.3], faults: [0.75, 1.3], melt: [0.75, 1.35],
    newcrust: [1.7, 2.4], ridge: [2.6, 3.4], shelf: [2.6, 3.4], trench: [3.7, 4.6], slab: [3.75, 5.2], arc: [3.8, 5.2],
    wedge: [4.6, 5.4], suture2: [5.85, 6.4], root: [5.85, 6.4], pluton: [5.85, 6.4],
  };
  function at(x, y, z) { point[0] = x; point[1] = y; point[2] = z; }
  // a point of the sea floor: a = distance from the left coast now, down: how far under its surface
  function seabed(a, z, down) {
    const s = a - S.W, c = slab(s), bend = s < -BEND ? 0 : c[2];
    at(S.xR + (s < -BEND ? s : c[0]) + wave(z) - Math.sin(bend) * down, floorY(Math.abs(a - S.mid - S.offs * offs(z)), s) + c[1] - Math.cos(bend) * down, z);
  }
  function locate(id) {
    const p = range.places[id], out = plateX(-1, away(-1, 4.2), FRONT);
    switch (id) {
      case "crust": return at(out, -1.1, FRONT);
      case "mantle": return at(out, -2.65, FRONT);
      case "asthenosphere": return at(out, -3.95, FRONT);
      case "riftvalley": return at(plateX(-1, 0, 0.4), -0.42, 0.4);
      case "faults": return at(plateX(1, 1.46, FRONT), 0.02, FRONT);
      case "melt": return at(F[SLOT.uFire], -0.95, FRONT);
      case "newcrust": return seabed(S.mid + 0.3, FRONT, 0.18);
      case "ridge": return seabed(S.mid + S.offs * offs(0.2), 0.2, 0);
      case "shelf": return at(plateX(-1, 1.45, 0.6), -0.12, 0.6);
      case "trench": return seabed(S.W, FRONT, 0);
      case "slab": return seabed(S.W + 2.4, FRONT, 0.17);
      case "arc": return at(cone[8], 0.42 + 0.86 * cone[10], cone[9]);
      case "wedge": return at(plateX(1, 0.62, FRONT), -0.92, FRONT);
      case "suture2": return at(0.94, -0.42, FRONT);
      case "root": return at(-0.3, -2.75, FRONT);
      case "pluton": return at(cone[0], -0.1, FRONT);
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

  function fit() {
    want[0] = Math.max(2, Math.round(cssW * dpr * q)); want[1] = Math.max(2, Math.round(cssH * dpr * q));
    free[0] = Math.max(cssW - cover[1] - cover[3], 1); free[1] = Math.max(cssH - cover[0] - cover[2], 1);
  }
  const scene = {
    stats: { tris: 0, calls: 0 },
    resize(w, h, ratio) { cssW = Math.max(w, 1); cssH = Math.max(h, 1); dpr = ratio || 1; fit(); },
    quality(k) { q = clamp(k, 0.4, 1); fit(); },
    time(t) { time = clamp(+t || 0, 0, 7); },
    sun(h) { wish = h === null || h === undefined || isNaN(h) ? null : ((h % 24) + 24) % 24; },
    hour() { return isNaN(hour) ? HOUR(time) : hour; },
    orbit(a, b) { yaw = a || 0; pitch = b || 0; },
    zoom(k) { near = clamp(+k || 1, 0.3, 6); },
    insets(top, r, bottom, left) { cover[0] = top || 0; cover[1] = r || 0; cover[2] = bottom || 0; cover[3] = left || 0; fit(); },
    place(id) {
      const to = VISITS[id] && range.places[id] ? id : null;
      if (to === visit) return;
      from.set(view); left = visit; visit = to; flight = -1; flying = true; flown = 0;
    },
    // ends every easing and flight at once, for still pictures
    still() { hour = NaN; flying = false; flown = 1; },
    frame,
    anchor(id, out) {
      const span = SHOWN[id], t = time, on = span ? smooth(span[0] - 0.2, span[0], t) * (1 - smooth(span[1], span[1] + 0.2, t)) : range.places[id] ? smooth(6.65, 6.95, t) : 0;
      out.on = 0;
      if (on <= 0) return out;
      locate(id);
      if (!project(point)) return out;
      out.x = (seen[0] + 1) * 0.5 * cssW; out.y = (1 - seen[1]) * 0.5 * cssH;
      out.on = Math.abs(seen[0]) > 1.05 || Math.abs(seen[1]) > 1.05 ? 0 : span ? on : on * clear(point);
      return out;
    },
    destroy() { const l = gl.getExtension("WEBGL_lose_context"); if (l) l.loseContext(); },
  };
  // A card gets a program ready the first time it draws with it, which takes a moment. Three pictures of two by two
  // points do that now, and not when the reader scrolls to the sea, the first volcano or the village.
  for (const t of [1, 4.5, 7]) { time = t; frame(0); await breathe(); }
  time = 0; hour = clock = NaN;
  return gl.isContextLost() ? null : scene;
}

window.WilsonScene = { create };
})();
