/**
 * The sky as a loom: indigo night, bare warp threads, and plain-weave cloth with a real over-under
 * structure where it has been mended. Drawn into a texture, a rectangle at a time (see ./sky.ts).
 * The same maths twice (WGSL for WebGPU, GLSL for WebGL): change both together.
 *
 * Modes: 0 crossing (cloth below the fell line), 1 torn (cloth with a hole in it),
 * 2 isles (fell line plus woven patches), 3 cloth everywhere.
 */

export const PATCHES = 12;
/** Extra px drawn past each edge, so the picture can shake without showing a gap. */
export const MARGIN = 12;
/** Size of one warp/weft crossing, px at a 900 px tall window. */
const PITCH_X = 12;
export const PITCH_Y = 10;

export const WGSL = /* wgsl */ `
struct Sky {
  uRes: vec2<f32>,
  uFlip: f32,
  uRect: vec4<f32>,
  uBand: vec4<f32>,
  uCalm: vec4<f32>,
  uTear: vec4<f32>,
  uGlow: vec4<f32>,
  uPatch: array<vec4<f32>, ${PATCHES}>,
  uFell: f32,
  uMode: f32,
  uTime: f32,
  uDim: f32,
  uLight: f32,
}

@group(0) @binding(0) var<uniform> sky: Sky;

struct VertexOut {
  @builtin(position) position: vec4<f32>,
  @location(0) px: vec2<f32>,
}

@vertex
fn mainVert(@location(0) aPosition: vec2<f32>) -> VertexOut {
  var o: VertexOut;
  o.px = mix(sky.uRect.xy, sky.uRect.zw, aPosition);
  let ndc = (o.px + ${MARGIN}.0) / (sky.uRes + 2.0 * ${MARGIN}.0) * 2.0 - 1.0;
  o.position = vec4<f32>(ndc.x, ndc.y * sky.uFlip, 0.0, 1.0);
  return o;
}

fn hash(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(0.1031, 0.1137));
  q = q + dot(q, q.yx + 33.33);
  return fract((q.x + q.y) * q.x);
}

fn noise(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2<f32>(1.0, 0.0)), s.x),
    mix(hash(i + vec2<f32>(0.0, 1.0)), hash(i + vec2<f32>(1.0, 1.0)), s.x),
    s.y);
}

fn fbm(p: vec2<f32>) -> f32 {
  return noise(p) * 0.55 + noise(p * 2.03 + 17.0) * 0.3 + noise(p * 4.1 + 5.0) * 0.15;
}

// Bare sky: gradient, dye wash, cross-stitch stars and the loose warp.
fn bare(p: vec2<f32>, s: f32) -> vec3<f32> {
  let v = p.y / sky.uRes.y;
  var col = mix(vec3<f32>(0.043, 0.063, 0.125), vec3<f32>(0.094, 0.133, 0.251), smoothstep(0.0, 0.9, v));
  let wash = fbm(p * vec2<f32>(0.0022, 0.0046) / s + vec2<f32>(sky.uTime * 0.004, 0.0));
  col = col + vec3<f32>(0.05, 0.105, 0.14) * smoothstep(0.45, 0.85, wash);
  col = col + vec3<f32>(0.055, 0.02, 0.05) * smoothstep(0.55, 0.9, fbm(p * 0.003 / s + 40.0));

  let cell = floor(p / (46.0 * s));
  let h = hash(cell + 3.1);
  if (h > 0.83) {
    let c = (cell + vec2<f32>(0.2) + 0.6 * vec2<f32>(hash(cell + 9.0), hash(cell + 21.0))) * 46.0 * s;
    let d = p - c;
    let arm = (1.4 + 2.4 * hash(cell + 5.0)) * s;
    let cross = max(
      (1.0 - smoothstep(0.5, 1.3, abs(d.x - d.y))),
      (1.0 - smoothstep(0.5, 1.3, abs(d.x + d.y))));
    let star = cross * (1.0 - smoothstep(arm, arm + 1.0, max(abs(d.x), abs(d.y))));
    let tw = 0.75 + 0.25 * sin(sky.uTime * 0.6 + h * 80.0);
    col = mix(col, vec3<f32>(0.86, 0.8, 0.64), star * tw * (0.25 + 0.45 * hash(cell + 13.0)));
  }

  let pitch = 2.0 * ${PITCH_X}.0 * s;
  let x = p.x / pitch + 0.25;
  let i = floor(x);
  let hi = hash(vec2<f32>(i, 4.7));
  let wob = (noise(vec2<f32>(i * 7.31, p.y * 0.005 / s)) - 0.5) * 0.09;
  let u = fract(x) - 0.5 - wob;
  let r = 0.052 + 0.016 * hi;
  let px = 1.0 / pitch;
  var cov = 1.0 - smoothstep(r - px, r + px, abs(u));
  // Moth-bitten: now and then a thread has parted, its ends thinning to nothing.
  if (hi > 0.84) {
    let gap = noise(vec2<f32>(i * 3.7, p.y * 0.004 / s + hi * 9.0));
    cov = cov * (1.0 - smoothstep(0.54, 0.7, gap));
  }
  let round = sqrt(max(0.0, 1.0 - (u / r) * (u / r)));
  let twist = 0.93 + 0.07 * sin((p.y + u * pitch * 2.2) * 0.7 / s + hi * 6.28);
  let thread = vec3<f32>(0.92, 0.88, 0.79) * (0.55 + 0.45 * round) * twist;
  return mix(col, thread, cov * (0.15 + 0.07 * hi));
}

// The mended sky is a picture in thread: night blue above, paler towards the horizon, with woven
// clouds and stars, and one border along the bottom like any good tapestry.
fn dyeAt(i: f32, j: f32, x: f32, y: f32, s: f32) -> vec3<f32> {
  let h = y / sky.uRes.y;
  var col = mix(vec3<f32>(0.13, 0.17, 0.33), vec3<f32>(0.25, 0.43, 0.59), smoothstep(0.05, 0.85, h + (noise(vec2<f32>(j * 0.17, 2.0)) - 0.5) * 0.35));
  let swirl = fbm(vec2<f32>(i * 0.055 + sin(j * 0.11) * 0.9, j * 0.15));
  if (swirl > 0.6) { col = mix(col, vec3<f32>(0.43, 0.6, 0.71), 0.45); }
  if (swirl > 0.7) { col = mix(col, vec3<f32>(0.78, 0.76, 0.69), 0.4); }
  if (swirl < 0.3) { col = mix(col, vec3<f32>(0.28, 0.19, 0.36), 0.45); }
  let cell = floor(vec2<f32>(i, j) / 15.0);
  let pick = hash(cell + 7.7);
  if (pick > 0.6 && h < 0.82) {
    let c = cell * 15.0 + 4.0 + floor(7.0 * vec2<f32>(hash(cell + 1.0), hash(cell + 2.0)));
    let dx = abs(i - c.x);
    let dy = abs(j - c.y);
    let thread = select(vec3<f32>(0.9, 0.85, 0.72), vec3<f32>(0.86, 0.68, 0.32), pick > 0.8);
    if (dx + dy == 0.0) { col = thread; }
    else if (dx + dy == 1.0) { col = mix(col, thread, 0.62); }
    else if (pick > 0.9 && dx * dy == 0.0 && dx + dy == 2.0) { col = mix(col, thread, 0.3); }
  }
  let row = j - floor(sky.uRes.y * 0.9 / (${PITCH_Y}.0 * s));
  if (row == 0.0 || row == 6.0) { col = vec3<f32>(0.6, 0.28, 0.22); }
  if (row >= 1.0 && row <= 5.0) {
    let d = abs((i % 10.0) - 5.0) + abs(row - 3.0);
    col = vec3<f32>(0.15, 0.2, 0.36);
    if (d <= 1.0) { col = vec3<f32>(0.76, 0.6, 0.3); }
    else if (d == 2.0) { col = vec3<f32>(0.32, 0.55, 0.46); }
  }
  // Hand dyed: every pass of the shuttle took the colour a little differently.
  let lot = noise(vec2<f32>(x * 0.004 / s + j * 5.3, j * 0.37));
  return col * (0.84 + 0.32 * lot) * (0.94 + 0.12 * hash(vec2<f32>(j, 7.0)));
}

// Plain weave: warp over weft on every other cell, each thread a lit cylinder that dips at crossings.
fn weave(p: vec2<f32>, s: f32, dye: vec3<f32>) -> vec3<f32> {
  let pitch = vec2<f32>(${PITCH_X}.0, ${PITCH_Y}.0) * s;
  let cell = floor(p / pitch);
  var u = fract(p.x / pitch.x) - 0.5;
  var v = fract(p.y / pitch.y) - 0.5;
  u = u + (noise(vec2<f32>(cell.x * 3.1, p.y * 0.04)) - 0.5) * 0.12;
  v = v + (noise(vec2<f32>(p.x * 0.05, cell.y * 5.3)) - 0.5) * 0.12;
  let slub = noise(vec2<f32>(p.x * 0.022 / s + cell.y * 13.7, cell.y * 3.1));
  let wr = 0.39 + 0.16 * smoothstep(0.55, 0.9, slub);
  let ur = 0.34;
  let over = (i32(cell.x) + i32(cell.y)) % 2 == 0;

  var col = vec3<f32>(0.04, 0.055, 0.105);
  let warp = vec3<f32>(0.5, 0.52, 0.56) * (0.85 + 0.3 * hash(vec2<f32>(cell.x, 2.0)));
  if (abs(u) < ur) {
    col = mix(dye, warp, 0.35) * 0.5 * sqrt(1.0 - (u / ur) * (u / ur));
  }
  if (abs(v) < wr) {
    let round = sqrt(1.0 - (v / wr) * (v / wr));
    // Lit from above: each weft pick is brighter on its upper shoulder.
    let lit = 0.45 + 0.55 * round - 0.28 * v / wr;
    var lift = 0.8;
    if (!over) { lift = 0.82 + 0.3 * cos(u * 3.14159); }
    let fibre = 0.88 + 0.24 * noise(vec2<f32>(p.x * 0.45 / s + p.y * 0.3 / s + cell.y * 31.0, p.y * 1.1 / s));
    col = dye * lit * lift * fibre * (1.0 + 0.2 * smoothstep(0.6, 0.9, slub));
  }
  if (over && abs(u) < ur) {
    let round = sqrt(1.0 - (u / ur) * (u / ur));
    let dip = 1.0 - smoothstep(0.24, 0.5, abs(v)) * 0.6;
    let twist = 0.9 + 0.1 * sin((p.y + u * pitch.x * 3.0) * 1.4 / s);
    col = mix(dye, warp, 0.3) * (0.5 + 0.62 * round - 0.22 * u / ur) * dip * twist;
  }
  return col;
}

// 1 cloth, 0.5 a single loose weft thread past the edge, 0 bare. Edges follow the threads: the
// shape is sampled once per weft row, shifted a little per row, so threads stick out as they would.
fn woven(p: vec2<f32>, s: f32) -> f32 {
  let mode = i32(sky.uMode);
  if (mode == 3) { return 1.0; }
  let pitch = vec2<f32>(${PITCH_X}.0, ${PITCH_Y}.0) * s;
  let j = floor(p.y / pitch.y);
  let q = vec2<f32>(p.x + (hash(vec2<f32>(j, 5.0)) - 0.5) * 34.0 * s, (j + 0.5) * pitch.y);
  if (mode == 1) {
    let d = length((q - sky.uTear.xy) / sky.uTear.zw) + (fbm(q * 0.007 / s) - 0.5) * 1.0;
    let holes = fbm(q * 0.0052 / s + 71.0);
    let reach = min(d - 1.0, (0.67 - holes) * 2.0);
    if (reach >= 0.0) { return 1.0; }
    return select(0.0, 0.5, reach > -0.09 * hash(vec2<f32>(j, 9.0)));
  }
  let i = floor(p.x / pitch.x);
  let ragged = (noise(vec2<f32>(i * 0.05, 1.3)) - 0.5) * 22.0 * s
    + (noise(vec2<f32>(i * 0.47, 8.0)) - 0.5) * 7.0 * s;
  if (p.y >= sky.uFell + ragged) { return 1.0; }
  var w = 0.0;
  if (p.y >= sky.uFell + ragged - 16.0 * s && noise(vec2<f32>(p.x * 0.012 / s + j * 7.0, j)) > 0.6) { w = 0.5; }
  if (mode == 2) {
    for (var k = 0; k < ${PATCHES}; k = k + 1) {
      let patchAt = sky.uPatch[k];
      let near = length((q - patchAt.xy) * vec2<f32>(1.0, 1.3)) / patchAt.z;
      // The ragged edge reaches no further than this, so most of the sky skips the noise.
      if (patchAt.w > 0.0 && near < patchAt.w + 0.75) {
        let d = near + (fbm(q * 0.022 / s + f32(k) * 9.0) - 0.5) * 0.8;
        let reach = patchAt.w - d;
        if (reach >= 0.0) { return 1.0; }
        if (reach > -0.34 * hash(vec2<f32>(j, f32(k)))) { w = 0.5; }
      }
    }
  }
  return w;
}

@fragment
fn mainFrag(@location(0) px: vec2<f32>) -> @location(0) vec4<f32> {
  let s = clamp(sky.uRes.y / 900.0, 0.8, 1.6);
  let p = px;
  let pitch = vec2<f32>(${PITCH_X}.0, ${PITCH_Y}.0) * s;

  let w = woven(p, s);
  var col: vec3<f32>;
  var clothy = 0.0;
  let loose = w > 0.25 && w < 0.75 && abs(fract(p.y / pitch.y) - 0.5) < 0.26;
  if (w > 0.75 || loose) {
    clothy = 1.0;
    var cloth = weave(p, s, dyeAt(floor(p.x / pitch.x), floor(p.y / pitch.y), p.x, p.y, s));
    // Folds in the hanging cloth, lit from the upper left.
    let fold = fbm(p * vec2<f32>(0.0035, 0.0016) / s + 3.0);
    cloth = cloth * (0.62 + 0.62 * fold);
    if (i32(sky.uMode) == 0 || i32(sky.uMode) == 2) {
      let depth = clamp((p.y - sky.uFell) / (sky.uRes.y - sky.uFell + 1.0), 0.0, 1.0);
      cloth = cloth * (1.12 - 0.34 * depth);
    }
    if (i32(sky.uMode) == 0 || i32(sky.uMode) == 2) {
      // The fell: the newest rows catch the light.
      cloth = cloth * (1.0 + 0.4 * (1.0 - smoothstep(0.0, 34.0 * s, abs(p.y - sky.uFell))));
    }
    if (i32(sky.uMode) == 2 && p.y < sky.uFell - 30.0 * s) { cloth = cloth * 0.64; }
    col = cloth;
  } else {
    // The cloth throws a little shadow onto the threads above its edge.
    col = bare(p, s) * (1.0 - 0.14 * step(0.75, woven(p + vec2<f32>(0.0, 6.0 * s), s)));
  }

  var justWoven = 0.0;
  // The pull: a band of new weft, laid thread by thread and alternating like a shuttle.
  let by = p.y - sky.uBand.x;
  if (sky.uBand.w > 0.0 && by >= 0.0 && by < sky.uBand.y) {
    let row = floor(by / pitch.y);
    let rows = max(1.0, floor(sky.uBand.y / pitch.y));
    let order = (rows - 1.0 - row) / rows;
    let t = clamp(sky.uBand.z * 1.75 - order * 0.75, 0.0, 1.0);
    let head = (1.0 - (1.0 - t) * (1.0 - t)) * (sky.uRes.x + 80.0) - 40.0;
    var x = p.x;
    if (i32(row) % 2 == 1) { x = sky.uRes.x - p.x; }
    x = x + (noise(vec2<f32>(row * 4.0, p.x * 0.01)) - 0.5) * 26.0;
    if (x < head) {
      var dye = mix(vec3<f32>(0.2, 0.36, 0.52), vec3<f32>(0.34, 0.52, 0.66), hash(vec2<f32>(row, 3.0)));
      let h = hash(vec2<f32>(row, 41.0));
      if (h > 0.8) { dye = vec3<f32>(0.66, 0.53, 0.29); }
      else if (h > 0.68) { dye = vec3<f32>(0.31, 0.54, 0.45); }
      let fresh = 1.0 - smoothstep(0.0, 260.0 * s, head - x);
      // A shade darker in the row the letters sit on, so the next line can be read at once.
      let ink = 1.0 - 0.34 * (1.0 - smoothstep(20.0 * s, 44.0 * s, abs(p.y - sky.uCalm.x)));
      let band = weave(p, s, dye * (1.0 + 0.25 * fresh)) * ink;
      let tip = sky.uLight * fresh * fresh * fresh * step(t, 0.999);
      col = mix(col, band + vec3<f32>(0.5, 0.4, 0.18) * tip, sky.uBand.w);
      justWoven = sky.uBand.w;
    }
  }

  // Lamplight.
  if (sky.uGlow.w > 0.0) {
    let g = max(0.0, 1.0 - length(p - sky.uGlow.xy) / sky.uGlow.z);
    col = col + vec3<f32>(0.3, 0.21, 0.08) * g * g * sky.uGlow.w;
  }

  // Quiet behind the typing line.
  if (sky.uCalm.z > 0.0) {
    let across = 1.0 - smoothstep(0.34, 0.48, abs(p.x / sky.uRes.x - 0.5));
    let k = (1.0 - smoothstep(sky.uCalm.y * 0.8, sky.uCalm.y * 2.4, abs(p.y - sky.uCalm.x))) * sky.uCalm.z * across * (1.0 - 0.65 * justWoven);
    col = mix(col, mix(vec3<f32>(0.072, 0.102, 0.19), col * 0.46, max(clothy, justWoven)), k);
  }

  let q = px / sky.uRes - 0.5;
  col = col * (1.0 - 0.36 * smoothstep(0.34, 0.8, length(q * vec2<f32>(0.9, 1.1))));
  col = col * sky.uDim + (hash(px) - 0.5) / 160.0;
  return vec4<f32>(col, 1.0);
}
`;

export const GLSL_VERTEX = `#version 300 es
in vec2 aPosition;
uniform vec2 uRes;
uniform float uFlip;
uniform vec4 uRect;
out vec2 vPx;
void main() {
  vPx = mix(uRect.xy, uRect.zw, aPosition);
  vec2 ndc = (vPx + ${MARGIN}.0) / (uRes + 2.0 * ${MARGIN}.0) * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, ndc.y * uFlip, 0.0, 1.0);
}
`;

export const GLSL_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;

in vec2 vPx;
out vec4 finalColor;

uniform vec2 uRes;
uniform vec4 uBand;
uniform vec4 uCalm;
uniform vec4 uTear;
uniform vec4 uGlow;
uniform vec4 uPatch[${PATCHES}];
uniform float uFell;
uniform float uMode;
uniform float uTime;
uniform float uDim;
uniform float uLight;

float hash(vec2 p) {
  vec2 q = fract(p * vec2(0.1031, 0.1137));
  q += dot(q, q.yx + 33.33);
  return fract((q.x + q.y) * q.x);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 s = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), s.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), s.x),
    s.y);
}

float fbm(vec2 p) {
  return noise(p) * 0.55 + noise(p * 2.03 + 17.0) * 0.3 + noise(p * 4.1 + 5.0) * 0.15;
}

vec3 bare(vec2 p, float s) {
  float v = p.y / uRes.y;
  vec3 col = mix(vec3(0.043, 0.063, 0.125), vec3(0.094, 0.133, 0.251), smoothstep(0.0, 0.9, v));
  float wash = fbm(p * vec2(0.0022, 0.0046) / s + vec2(uTime * 0.004, 0.0));
  col += vec3(0.05, 0.105, 0.14) * smoothstep(0.45, 0.85, wash);
  col += vec3(0.055, 0.02, 0.05) * smoothstep(0.55, 0.9, fbm(p * 0.003 / s + 40.0));

  vec2 cell = floor(p / (46.0 * s));
  float h = hash(cell + 3.1);
  if (h > 0.83) {
    vec2 c = (cell + vec2(0.2) + 0.6 * vec2(hash(cell + 9.0), hash(cell + 21.0))) * 46.0 * s;
    vec2 d = p - c;
    float arm = (1.4 + 2.4 * hash(cell + 5.0)) * s;
    float cross_ = max(
      (1.0 - smoothstep(0.5, 1.3, abs(d.x - d.y))),
      (1.0 - smoothstep(0.5, 1.3, abs(d.x + d.y))));
    float star = cross_ * (1.0 - smoothstep(arm, arm + 1.0, max(abs(d.x), abs(d.y))));
    float tw = 0.75 + 0.25 * sin(uTime * 0.6 + h * 80.0);
    col = mix(col, vec3(0.86, 0.8, 0.64), star * tw * (0.25 + 0.45 * hash(cell + 13.0)));
  }

  float pitch = 2.0 * ${PITCH_X}.0 * s;
  float x = p.x / pitch + 0.25;
  float i = floor(x);
  float hi = hash(vec2(i, 4.7));
  float wob = (noise(vec2(i * 7.31, p.y * 0.005 / s)) - 0.5) * 0.09;
  float u = fract(x) - 0.5 - wob;
  float r = 0.052 + 0.016 * hi;
  float px = 1.0 / pitch;
  float cov = 1.0 - smoothstep(r - px, r + px, abs(u));
  if (hi > 0.84) {
    float gap = noise(vec2(i * 3.7, p.y * 0.004 / s + hi * 9.0));
    cov *= 1.0 - smoothstep(0.54, 0.7, gap);
  }
  float round_ = sqrt(max(0.0, 1.0 - (u / r) * (u / r)));
  float twist = 0.93 + 0.07 * sin((p.y + u * pitch * 2.2) * 0.7 / s + hi * 6.28);
  vec3 thread = vec3(0.92, 0.88, 0.79) * (0.55 + 0.45 * round_) * twist;
  return mix(col, thread, cov * (0.15 + 0.07 * hi));
}

vec3 dyeAt(float i, float j, float x, float y, float s) {
  float h = y / uRes.y;
  vec3 col = mix(vec3(0.13, 0.17, 0.33), vec3(0.25, 0.43, 0.59), smoothstep(0.05, 0.85, h + (noise(vec2(j * 0.17, 2.0)) - 0.5) * 0.35));
  float swirl = fbm(vec2(i * 0.055 + sin(j * 0.11) * 0.9, j * 0.15));
  if (swirl > 0.6) col = mix(col, vec3(0.43, 0.6, 0.71), 0.45);
  if (swirl > 0.7) col = mix(col, vec3(0.78, 0.76, 0.69), 0.4);
  if (swirl < 0.3) col = mix(col, vec3(0.28, 0.19, 0.36), 0.45);
  vec2 cell = floor(vec2(i, j) / 15.0);
  float pick = hash(cell + 7.7);
  if (pick > 0.6 && h < 0.82) {
    vec2 c = cell * 15.0 + 4.0 + floor(7.0 * vec2(hash(cell + 1.0), hash(cell + 2.0)));
    float dx = abs(i - c.x);
    float dy = abs(j - c.y);
    vec3 thread = pick > 0.8 ? vec3(0.86, 0.68, 0.32) : vec3(0.9, 0.85, 0.72);
    if (dx + dy == 0.0) col = thread;
    else if (dx + dy == 1.0) col = mix(col, thread, 0.62);
    else if (pick > 0.9 && dx * dy == 0.0 && dx + dy == 2.0) col = mix(col, thread, 0.3);
  }
  float row = j - floor(uRes.y * 0.9 / (${PITCH_Y}.0 * s));
  if (row == 0.0 || row == 6.0) col = vec3(0.6, 0.28, 0.22);
  if (row >= 1.0 && row <= 5.0) {
    float d = abs(mod(i, 10.0) - 5.0) + abs(row - 3.0);
    col = vec3(0.15, 0.2, 0.36);
    if (d <= 1.0) col = vec3(0.76, 0.6, 0.3);
    else if (d == 2.0) col = vec3(0.32, 0.55, 0.46);
  }
  float lot = noise(vec2(x * 0.004 / s + j * 5.3, j * 0.37));
  return col * (0.84 + 0.32 * lot) * (0.94 + 0.12 * hash(vec2(j, 7.0)));
}

vec3 weave(vec2 p, float s, vec3 dye) {
  vec2 pitch = vec2(${PITCH_X}.0, ${PITCH_Y}.0) * s;
  vec2 cell = floor(p / pitch);
  float u = fract(p.x / pitch.x) - 0.5;
  float v = fract(p.y / pitch.y) - 0.5;
  u += (noise(vec2(cell.x * 3.1, p.y * 0.04)) - 0.5) * 0.12;
  v += (noise(vec2(p.x * 0.05, cell.y * 5.3)) - 0.5) * 0.12;
  float slub = noise(vec2(p.x * 0.022 / s + cell.y * 13.7, cell.y * 3.1));
  float wr = 0.39 + 0.16 * smoothstep(0.55, 0.9, slub);
  float ur = 0.34;
  bool over = mod(cell.x + cell.y, 2.0) < 0.5;

  vec3 col = vec3(0.04, 0.055, 0.105);
  vec3 warp = vec3(0.5, 0.52, 0.56) * (0.85 + 0.3 * hash(vec2(cell.x, 2.0)));
  if (abs(u) < ur) col = mix(dye, warp, 0.35) * 0.5 * sqrt(1.0 - (u / ur) * (u / ur));
  if (abs(v) < wr) {
    float round_ = sqrt(1.0 - (v / wr) * (v / wr));
    float lit = 0.45 + 0.55 * round_ - 0.28 * v / wr;
    float lift = over ? 0.8 : 0.82 + 0.3 * cos(u * 3.14159);
    float fibre = 0.88 + 0.24 * noise(vec2(p.x * 0.45 / s + p.y * 0.3 / s + cell.y * 31.0, p.y * 1.1 / s));
    col = dye * lit * lift * fibre * (1.0 + 0.2 * smoothstep(0.6, 0.9, slub));
  }
  if (over && abs(u) < ur) {
    float round_ = sqrt(1.0 - (u / ur) * (u / ur));
    float dip = 1.0 - smoothstep(0.24, 0.5, abs(v)) * 0.6;
    float twist = 0.9 + 0.1 * sin((p.y + u * pitch.x * 3.0) * 1.4 / s);
    col = mix(dye, warp, 0.3) * (0.5 + 0.62 * round_ - 0.22 * u / ur) * dip * twist;
  }
  return col;
}

float woven(vec2 p, float s) {
  int mode = int(uMode);
  if (mode == 3) return 1.0;
  vec2 pitch = vec2(${PITCH_X}.0, ${PITCH_Y}.0) * s;
  float j = floor(p.y / pitch.y);
  vec2 q = vec2(p.x + (hash(vec2(j, 5.0)) - 0.5) * 34.0 * s, (j + 0.5) * pitch.y);
  if (mode == 1) {
    float d = length((q - uTear.xy) / uTear.zw) + (fbm(q * 0.007 / s) - 0.5) * 1.0;
    float holes = fbm(q * 0.0052 / s + 71.0);
    float reach = min(d - 1.0, (0.67 - holes) * 2.0);
    if (reach >= 0.0) return 1.0;
    return reach > -0.09 * hash(vec2(j, 9.0)) ? 0.5 : 0.0;
  }
  float i = floor(p.x / pitch.x);
  float ragged = (noise(vec2(i * 0.05, 1.3)) - 0.5) * 22.0 * s
    + (noise(vec2(i * 0.47, 8.0)) - 0.5) * 7.0 * s;
  if (p.y >= uFell + ragged) return 1.0;
  float w = 0.0;
  if (p.y >= uFell + ragged - 16.0 * s && noise(vec2(p.x * 0.012 / s + j * 7.0, j)) > 0.6) w = 0.5;
  if (mode == 2) {
    for (int k = 0; k < ${PATCHES}; k++) {
      vec4 patchAt = uPatch[k];
      float near = length((q - patchAt.xy) * vec2(1.0, 1.3)) / patchAt.z;
      if (patchAt.w > 0.0 && near < patchAt.w + 0.75) {
        float d = near + (fbm(q * 0.022 / s + float(k) * 9.0) - 0.5) * 0.8;
        float reach = patchAt.w - d;
        if (reach >= 0.0) return 1.0;
        if (reach > -0.34 * hash(vec2(j, float(k)))) w = 0.5;
      }
    }
  }
  return w;
}

void main() {
  vec2 px = vPx;
  float s = clamp(uRes.y / 900.0, 0.8, 1.6);
  vec2 p = px;
  vec2 pitch = vec2(${PITCH_X}.0, ${PITCH_Y}.0) * s;

  float w = woven(p, s);
  vec3 col;
  float clothy = 0.0;
  bool loose = w > 0.25 && w < 0.75 && abs(fract(p.y / pitch.y) - 0.5) < 0.26;
  if (w > 0.75 || loose) {
    clothy = 1.0;
    vec3 cloth = weave(p, s, dyeAt(floor(p.x / pitch.x), floor(p.y / pitch.y), p.x, p.y, s));
    float fold = fbm(p * vec2(0.0035, 0.0016) / s + 3.0);
    cloth *= 0.62 + 0.62 * fold;
    if (int(uMode) == 0 || int(uMode) == 2) {
      float depth = clamp((p.y - uFell) / (uRes.y - uFell + 1.0), 0.0, 1.0);
      cloth *= 1.12 - 0.34 * depth;
    }
    if (int(uMode) == 0 || int(uMode) == 2) {
      cloth *= 1.0 + 0.4 * (1.0 - smoothstep(0.0, 34.0 * s, abs(p.y - uFell)));
    }
    if (int(uMode) == 2 && p.y < uFell - 30.0 * s) cloth *= 0.64;
    col = cloth;
  } else {
    col = bare(p, s) * (1.0 - 0.14 * step(0.75, woven(p + vec2(0.0, 6.0 * s), s)));
  }

  float justWoven = 0.0;
  float by = p.y - uBand.x;
  if (uBand.w > 0.0 && by >= 0.0 && by < uBand.y) {
    float row = floor(by / pitch.y);
    float rows = max(1.0, floor(uBand.y / pitch.y));
    float order = (rows - 1.0 - row) / rows;
    float t = clamp(uBand.z * 1.75 - order * 0.75, 0.0, 1.0);
    float head = (1.0 - (1.0 - t) * (1.0 - t)) * (uRes.x + 80.0) - 40.0;
    float x = int(row) % 2 == 1 ? uRes.x - p.x : p.x;
    x += (noise(vec2(row * 4.0, p.x * 0.01)) - 0.5) * 26.0;
    if (x < head) {
      vec3 dye = mix(vec3(0.2, 0.36, 0.52), vec3(0.34, 0.52, 0.66), hash(vec2(row, 3.0)));
      float h = hash(vec2(row, 41.0));
      if (h > 0.8) dye = vec3(0.66, 0.53, 0.29);
      else if (h > 0.68) dye = vec3(0.31, 0.54, 0.45);
      float fresh = 1.0 - smoothstep(0.0, 260.0 * s, head - x);
      float ink = 1.0 - 0.34 * (1.0 - smoothstep(20.0 * s, 44.0 * s, abs(p.y - uCalm.x)));
      vec3 band = weave(p, s, dye * (1.0 + 0.25 * fresh)) * ink;
      float tip = uLight * fresh * fresh * fresh * step(t, 0.999);
      col = mix(col, band + vec3(0.5, 0.4, 0.18) * tip, uBand.w);
      justWoven = uBand.w;
    }
  }

  if (uGlow.w > 0.0) {
    float g = max(0.0, 1.0 - length(p - uGlow.xy) / uGlow.z);
    col += vec3(0.3, 0.21, 0.08) * g * g * uGlow.w;
  }

  if (uCalm.z > 0.0) {
    float across = 1.0 - smoothstep(0.34, 0.48, abs(p.x / uRes.x - 0.5));
    float k = (1.0 - smoothstep(uCalm.y * 0.8, uCalm.y * 2.4, abs(p.y - uCalm.x))) * uCalm.z * across * (1.0 - 0.65 * justWoven);
    col = mix(col, mix(vec3(0.072, 0.102, 0.19), col * 0.46, max(clothy, justWoven)), k);
  }

  vec2 q = px / uRes - 0.5;
  col *= 1.0 - 0.36 * smoothstep(0.34, 0.8, length(q * vec2(0.9, 1.1)));
  col = col * uDim + (hash(px) - 0.5) / 160.0;
  finalColor = vec4(col, 1.0);
}
`;
