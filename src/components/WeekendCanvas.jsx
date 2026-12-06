import { useEffect, useRef } from 'react';

// The weekend picture on Home, drawn in WebGL so it looks like a real place:
// the sky (real volumetric clouds, as in the weather band, after
// beginor/webgl-clouds), mountains far off in the haze, a meadow of real
// grass, trees, someone resting under the nearest one, and birds.
//
// It follows the clock: day, then evening from 5 (the sun goes down to the
// hills and the light turns gold, held from 5:30 to 7), then night coming
// slowly from 7 to 7:45 (moon and stars) until dawn at 5 to 6.
//
// All plain WebGL:
//   1. one quad for the sky, clouds, birds, mountains and the ground;
//   2. the grass: thousands of single blades in 3D, each facing the camera and
//      bent by the wind in the vertex shader, with broad bands of light over
//      the field and the distance soft, after webglsamples.org/field, in
//      perspective, so near blades are big and far ones small, far to near;
//   3. the trees one by one, far to near, each followed by the grass in front
//      of it, so the grass hides its foot; the nearest has the person.
//
// Kept light for old laptops: at most 30 frames a second, only on screen with
// the tab open; the clouds are worked out only in the sky; at most 1.5 pixels
// per screen pixel, lowered by itself when frames come slow; one still frame
// with reduced motion. Without WebGL, onFail lets the page draw a plain
// picture instead.

// The camera: eye height, focal length, and where the horizon sits (in clip
// space, -1 bottom to 1 top). The shaders and the tree placement share it.
const CAMERA = { height: 1.0, focal: 1.6, horizon: -0.42 };
// How far off the nearest tree stands; grass nearer than this is drawn over it.
const TREE_Z = 5.5;
const BLADE_CLUMPS = 2600;
const BLADES_PER_CLUMP = 5;

const COMMON = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uResolution;
uniform float uTime, uNight, uDusk;
uniform vec2 uSun;
uniform vec3 uLight;

float hash(float n) { return fract(sin(n) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise1(float x) {
  float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(hash(i), hash(i + 1.0), f);
}
float noise2(vec2 x) {
  vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm2(vec2 p) {
  float s = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise2(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return s;
}
float seg(vec2 p, vec2 a, vec2 b, out float h) {
  vec2 pa = p - a; vec2 ba = b - a;
  h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}
// Where the ground at a distance z meets the screen (0 bottom, 1 top).
float groundY(float z) { return (${CAMERA.horizon.toFixed(3)} - ${CAMERA.height.toFixed(3)} * ${CAMERA.focal.toFixed(3)} / z + 1.0) * 0.5; }
vec3 skyHorizon() { return mix(mix(vec3(0.90, 0.90, 0.86), vec3(0.98, 0.64, 0.40), uDusk), vec3(0.15, 0.19, 0.33), uNight); }
`;

const QUAD = `
attribute vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }`;

// The same quad, shrunk to a box on screen (clip space x0, y0, x1, y1).
const BOX = `
attribute vec2 position;
uniform vec4 uRect;
void main() { gl_Position = vec4(mix(uRect.xy, uRect.zw, position * 0.5 + 0.5), 0.0, 1.0); }`;

// ----- 1. Sky, clouds, birds, mountains and the ground -----------------------

const BACKGROUND = `${COMMON}
const mat3 m3 = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
float noise3(vec3 x) {
  vec3 p = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  float n = p.x + p.y * 57.0 + 113.0 * p.z;
  return mix(mix(mix(hash(n), hash(n + 1.0), f.x), mix(hash(n + 57.0), hash(n + 58.0), f.x), f.y),
             mix(mix(hash(n + 113.0), hash(n + 114.0), f.x), mix(hash(n + 170.0), hash(n + 171.0), f.x), f.y), f.z);
}
float fbm3(vec3 p) {
  float f = 0.5 * noise3(p); p = m3 * p * 2.02;
  f += 0.25 * noise3(p); p = m3 * p * 2.03;
  f += 0.125 * noise3(p); p = m3 * p * 2.01;
  f += 0.0625 * noise3(p);
  return f;
}
float cloud(vec3 p) {
  vec3 q = p * vec3(1.7, 2.3, 1.7) + vec3(uTime * 0.03, 0.0, uTime * 0.008);
  float layer = smoothstep(0.5, 0.68, p.y) * (1.0 - smoothstep(0.98, 1.3, p.y));
  return clamp((fbm3(q) - 0.5 - 0.07 * uNight) * 4.6 * layer, 0.0, 1.0);
}
float ridge(float x) {
  float s = 0.0; float a = 0.5;
  for (int i = 0; i < 5; i++) { float n = 1.0 - abs(noise1(x) * 2.0 - 1.0); s += a * n * n; x = x * 2.13 + 3.1; a *= 0.5; }
  return s;
}
float farH(float x) { float r = ridge(x * 0.75 + 11.3); return 0.36 + 0.5 * r * r; }
float nearH(float x) { float r = ridge(x * 1.2 + 47.1); return 0.31 + 0.2 * r * r; }

vec3 rock(vec2 p, float h, vec3 shade, vec3 lit, float snowLine, float seed) {
  vec2 f = p * vec2(7.0, 11.0) + seed;
  float tilt = fbm2(f + vec2(0.06, 0.0)) - fbm2(f - vec2(0.06, 0.0));
  float l = clamp(0.5 - tilt * 4.5, 0.0, 1.0);
  vec3 c = mix(shade, lit, l) * (0.9 + 0.2 * noise2(p * vec2(40.0, 70.0)));
  float snow = smoothstep(snowLine, snowLine + 0.05, p.y + 0.04 * (noise2(p * vec2(30.0, 18.0)) - 0.5)) * smoothstep(snowLine - 0.02, snowLine + 0.08, h);
  return mix(c, mix(vec3(0.62, 0.69, 0.82), vec3(0.97, 0.98, 1.0), l), snow);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float px = 1.0 / uResolution.y;
  float t = uTime;
  float day = 1.0 - uNight;

  // Sky: blue by day, gold and violet at sunset, deep blue at night.
  vec3 horizon = skyHorizon();
  vec3 zenith = mix(mix(vec3(0.29, 0.53, 0.82), vec3(0.30, 0.33, 0.60), uDusk), vec3(0.04, 0.07, 0.17), uNight);
  vec3 col = mix(horizon, zenith, pow(clamp((uv.y - 0.28) / 0.72, 0.0, 1.0), 0.75));

  // Stars, twinkling, at night.
  if (uNight > 0.01) {
    vec2 cell = floor(p * 70.0);
    float star = step(0.986, hash2(cell));
    float tw = 0.6 + 0.4 * sin(t * (1.5 + hash2(cell + 3.0) * 3.0) + hash2(cell) * 6.28);
    float d = length(fract(p * 70.0) - 0.5);
    col += vec3(0.9, 0.92, 1.0) * star * tw * smoothstep(0.25, 0.0, d) * uNight * smoothstep(0.35, 0.6, uv.y);
  }

  // The sun (or the moon at night) and its glow.
  vec2 sunAt = vec2(uSun.x * aspect, uSun.y);
  float sd = length(p - sunAt);
  vec3 sunCol = mix(mix(vec3(1.0, 0.95, 0.82), vec3(1.0, 0.55, 0.25), uDusk), vec3(0.75, 0.80, 0.95), uNight);
  col += sunCol * exp(-sd * mix(6.0, 3.5, uDusk)) * mix(0.5, 0.7, uDusk) * (1.0 - 0.6 * uNight);
  float disc = smoothstep(0.05 + 0.012 * uDusk, 0.04 + 0.012 * uDusk, sd);
  vec3 discCol = mix(mix(vec3(1.0, 0.99, 0.94), vec3(1.0, 0.72, 0.42), uDusk), vec3(0.93, 0.93, 0.88) * (0.85 + 0.15 * noise2(p * 90.0)), uNight);

  // Clouds, raymarched, only where the sky shows above the mountains.
  float hF = farH(p.x);
  if (uv.y > hF - 0.02) {
    vec2 q = vec2(p.x * 0.85, uv.y);
    vec3 sun = normalize(vec3(uSun.x - 0.5, uSun.y - 0.45, -0.35));
    vec3 litC = mix(mix(vec3(1.0), vec3(1.0, 0.72, 0.52), uDusk), vec3(0.30, 0.35, 0.50), uNight);
    vec3 shadeC = mix(mix(vec3(0.62, 0.69, 0.80), vec3(0.45, 0.36, 0.48), uDusk), vec3(0.05, 0.07, 0.14), uNight);
    float jitter = 0.25 + 0.5 * hash2(gl_FragCoord.xy);
    vec3 sum = vec3(0.0);
    float pass = 1.0;
    for (float i = 0.0; i < 12.0; i++) {
      vec3 pos = vec3(q, (i + jitter) / 12.0);
      float d = cloud(pos);
      if (d > 0.002) {
        float block = cloud(pos + sun * 0.1) + cloud(pos + sun * 0.2);
        float light = exp(-block * 1.25) * (1.0 - exp(-d * 6.0)) * 1.35;
        vec3 c = mix(shadeC, litC, clamp(light, 0.0, 1.0));
        float a = clamp(d * 1.1, 0.0, 1.0);
        sum += pass * a * c;
        pass *= 1.0 - a;
        if (pass < 0.03) break;
      }
    }
    col = col * pass + sum;
    // The disc shows dimly through thin cloud.
    col = mix(col, discCol, disc * (0.3 + 0.7 * pass));
  } else {
    col = mix(col, discCol, disc);
  }

  // Birds crossing, wings beating, by day and at dusk.
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float bx = (fract(t * 0.035 + fi * 0.31) * 1.4 - 0.2) * aspect + fi * 0.06;
    float by = 0.70 + fi * 0.045 + 0.04 * sin(t * 0.4 + fi * 2.0);
    float s = 0.022 - fi * 0.003;
    float flap = sin(t * 9.0 + fi * 1.7);
    vec2 q = p - vec2(bx, by);
    float hh;
    float d = min(seg(q, vec2(0.0), vec2(-s, s * 0.6 * flap), hh), seg(q, vec2(0.0), vec2(s, s * 0.6 * flap), hh)) - 0.002;
    col = mix(col, vec3(0.12, 0.13, 0.17), clamp(0.5 - d / px, 0.0, 1.0) * 0.85 * day);
  }

  // Far mountains in the haze, with snow; then a nearer, forested ridge.
  if (uv.y < hF) {
    vec3 m = rock(p, hF, vec3(0.30, 0.38, 0.52), vec3(0.58, 0.65, 0.78), 0.62, 3.0) * uLight;
    float fog = 0.18 + 0.42 * (1.0 - smoothstep(0.3, hF, uv.y));
    col = mix(col, mix(m, horizon * mix(0.85, 1.0, day), fog), clamp((hF - uv.y) / px + 0.5, 0.0, 1.0));
  }
  float hN = nearH(p.x);
  if (uv.y < hN) {
    vec3 m = rock(p, hN, vec3(0.15, 0.24, 0.19), vec3(0.33, 0.45, 0.30), 9.0, 17.0);
    m *= (0.72 + 0.4 * noise2(p * vec2(140.0, 90.0))) * uLight;
    float fog = 0.18 + 0.4 * (1.0 - smoothstep(0.3, hN, uv.y));
    col = mix(col, mix(m, horizon * mix(0.8, 0.96, day), fog), clamp((hN - uv.y) / px + 0.5, 0.0, 1.0));
  }

  // The meadow: ground between the blades, with the look of grass far off.
  float g = groundY(1000.0) + 0.012 * sin(p.x * 1.9 + 0.6) + 0.01 * noise1(p.x * 2.7);
  if (uv.y < g) {
    float near = pow(clamp((g - uv.y) / g, 0.0, 1.0), 0.6);
    vec3 m = mix(vec3(0.52, 0.64, 0.24), vec3(0.20, 0.33, 0.05), near);
    // Fine stripes of grass, finer the farther off.
    float z = 1.6 / max(0.001, (g - uv.y) * 2.0);
    float blades = noise2(vec2(p.x * 300.0 / max(z, 1.0), uv.y * 40.0));
    m *= (0.8 + 0.3 * fbm2(p * vec2(6.0, 16.0))) * (0.85 + 0.3 * blades);
    m *= uLight;
    col = mix(col, mix(m, horizon * mix(0.8, 1.0, day), 0.3 * (1.0 - near)), clamp((g - uv.y) / px + 0.5, 0.0, 1.0));
  }

  col += (hash2(gl_FragCoord.xy + fract(t)) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

// ----- 2. Grass blades ------------------------------------------------------

const GRASS_VERTEX = `
attribute vec4 aBlade; // x, z, seed, height
attribute vec2 aShape; // along the blade 0 to 1, side -1 or 1
uniform float uTime, uAspect, uNight, uDusk;
uniform vec3 uLight, uFog;
uniform vec4 uShade; // the nearest tree's shadow on the ground: x, z, radius across, radius deep
varying vec3 vColour;

// Each blade turns to face the camera and tapers from root to tip; the tip
// sways the most (as in webglsamples.org/field). Light rolls over the field in
// broad bands, as over gentle slopes; far blades are drawn wider and softer,
// so the distance looks out of focus.
float wave(vec2 p) { return sin(length(p) * 0.95) - sin(length(p - vec2(8.06, 5.02)) * 0.65); }

void main() {
  float x = aBlade.x; float z = aBlade.y; float seed = aBlade.z; float h = aBlade.w;
  float v = aShape.x; float side = aShape.y;
  float r1 = fract(seed * 13.37); float r2 = fract(seed * 7.13); float r3 = fract(seed * 3.71);
  float soft = smoothstep(7.0, 24.0, z);
  float w = mix(0.019, 0.0035, v) * (h / 0.4) * (1.0 + 1.6 * soft);
  // Wind: gusts roll across the field, and every blade sways on its own.
  float gust = 0.55 + 0.45 * sin(uTime * 0.45 - x * 0.25 - z * 0.12);
  float sway = sin(uTime * 2.07 + r1 * 6.28 + x * 0.3 + sin(z)) * 0.09;
  float swayZ = sin(uTime * 0.94 + r2 * 6.28 + z * 0.1 + cos(x) * 1.3) * 0.09;
  float effect = 1.0 - cos(1.5708 * v);
  float lean = (r2 - 0.5) * 0.35 + gust * (0.35 + 0.25 * sin(uTime * 1.3 + x * 0.8 + r3 * 3.0));
  float bx = (lean * 0.55 + sway * 2.2) * h * effect;
  float bz = swayZ * 2.0 * h * effect;
  vec3 pos = vec3(x + side * w + bx, h * v * (1.0 - 0.25 * abs(lean) * v), z + bz);
  gl_Position = vec4(pos.x * ${CAMERA.focal.toFixed(3)} / (pos.z * uAspect), (pos.y - ${CAMERA.height.toFixed(3)}) * ${CAMERA.focal.toFixed(3)} / pos.z + ${CAMERA.horizon.toFixed(3)}, 0.0, 1.0);

  // Dark olive at the root to bright yellow-green at the tip, each blade a
  // little lighter or darker than the next.
  vec3 dark = vec3(0.19, 0.31, 0.03);
  vec3 bright = vec3(0.62, 0.80, 0.16);
  vec3 c = mix(dark, bright, v) + vec3(r3 * 0.16 - 0.06);
  // The light rolling over the field: brighter where the ground faces the sun.
  vec2 g = vec2(x, z);
  float slope = wave(g + vec2(0.35)) - wave(g);
  c = mix(c, dark * 0.5, clamp(0.45 - slope * 0.9, 0.0, 0.75));
  // The tree's shade.
  vec2 sd = (g - uShade.xy) / uShade.zw;
  c *= 1.0 - 0.5 * smoothstep(1.0, 0.25, dot(sd, sd));
  c *= uLight;
  // Low sun shines through the tips at dusk.
  c += vec3(0.40, 0.20, 0.05) * uDusk * v * v * (1.0 - uNight) * (0.5 + 0.5 * r2);
  vColour = mix(c, uFog, soft * 0.5);
}`;

const GRASS_FRAGMENT = `
precision mediump float;
varying vec3 vColour;
void main() { gl_FragColor = vec4(vColour, 1.0); }`;

// ----- 3. Trees and the person ------------------------------------------------

const TREES = `${COMMON}
uniform vec4 uTree; // x on screen (0 to 1), ground y, size, seed (over 10: in flower)
uniform float uNearest; // 1 for the nearest tree, with the person and the fireflies
uniform float uHouse; // 1 when this draw is the house

float crown(vec2 q, float seed) {
  vec2 s = q * vec2(0.82, 1.1);
  float d = length(s) - 0.16;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float a = fi * 1.047 + seed * 2.0;
    vec2 c = vec2(cos(a) * 0.14, sin(a) * 0.08 + 0.015);
    d = min(d, length(s - c) - (0.09 + 0.04 * hash(seed * 7.0 + fi)));
  }
  d += (fbm2(q * 13.0 + seed * 5.0) - 0.5) * 0.09;
  d += (noise2(q * 48.0 + seed) - 0.5) * 0.035;
  // Leaves stirring in the wind: the edge ripples as gusts pass.
  d += (noise2(q * 30.0 + seed + vec2(uTime * 1.7, uTime * 0.9)) - 0.5) * 0.024;
  return d;
}

// Paint c with coverage a over what is already there (premultiplied).
void over(inout vec4 acc, vec3 c, float a) {
  acc.rgb = c * a + acc.rgb * (1.0 - a);
  acc.a = a + acc.a * (1.0 - a);
}

void tree(inout vec4 acc, vec2 p, vec2 base, float size, float seed, float px, bool nearest) {
  vec2 q = (p - base) / size;
  float lpx = px / size;
  if (q.x < -0.48 || q.x > 0.48 || q.y < -0.06 || q.y > 0.86) return;
  float t = uTime;
  vec2 sunDir = normalize(vec2(uSun.x - 0.3, max(uSun.y, 0.2)));

  // Its shadow on the ground where it stands, so it grows out of the meadow.
  float foot = length(q / vec2(0.2, 0.035));
  over(acc, vec3(0.04, 0.07, 0.02) * uLight, 0.5 * smoothstep(1.0, 0.15, foot));

  // Trunk: thick at the base, flaring into the roots, with two main limbs.
  float bendX = 0.012 * sin(q.y * 9.0 + seed * 3.0);
  float h;
  vec2 tq = q - vec2(bendX, 0.0);
  float trunk = seg(tq, vec2(0.0, -0.03), vec2(0.008, 0.34), h);
  float r = mix(0.05, 0.022, smoothstep(0.0, 0.32, h)) + 0.035 * exp(-h * 22.0);
  // The foot swells out in a curve where the roots start, like a real trunk.
  float flare = pow(max(0.0, 1.0 - q.y / 0.13), 3.0);
  r += flare * (nearest ? 0.06 : 0.035);
  float d = trunk - r;
  float hb;
  d = min(d, seg(q, vec2(0.004, 0.22), vec2(-0.1, 0.37), hb) - mix(0.018, 0.007, hb));
  d = min(d, seg(q, vec2(0.006, 0.25), vec2(0.11, 0.36), hb) - mix(0.016, 0.006, hb));
  d = min(d, seg(q, vec2(0.006, 0.30), vec2(0.02, 0.45), hb) - mix(0.013, 0.005, hb));
  if (nearest) {
    // Low roots creeping out from the foot and into the ground.
    d = min(d, seg(q, vec2(-0.05, 0.012), vec2(-0.12, -0.006), hb) - mix(0.012, 0.003, hb));
    d = min(d, seg(q, vec2(0.05, 0.01), vec2(0.11, -0.008), hb) - mix(0.011, 0.003, hb));
  }
  if (d < lpx) {
    // Round: lit on the sun's side, with bark grooves running up.
    float across = clamp((tq.x - 0.004) / max(r, 0.01), -1.0, 1.0);
    float lit = clamp(0.5 + across * 0.55 * sign(sunDir.x), 0.0, 1.0);
    vec3 bark = mix(vec3(0.10, 0.07, 0.05), vec3(0.42, 0.31, 0.21), lit);
    bark *= 0.7 + 0.45 * noise2(vec2(tq.x * 240.0, tq.y * 22.0 + seed));
    // Moss and dark soil at the foot.
    bark = mix(bark, vec3(0.13, 0.15, 0.07), smoothstep(0.05, 0.0, q.y) * 0.6);
    over(acc, bark * uLight, clamp(0.5 - d / lpx, 0.0, 1.0));
  }

  // The crown, swaying a little in the wind.
  vec2 lc = q - vec2(0.01, 0.47);
  float gust = 0.6 + 0.4 * sin(t * 0.45 - base.x * 2.0);
  lc.x += (0.022 * sin(t * 1.1 + seed) + 0.01 * sin(t * 2.7 + seed * 2.0)) * gust * (lc.y + 0.25);
  lc.y += 0.006 * sin(t * 1.9 + seed + lc.x * 6.0) * gust;
  if (abs(lc.x) < 0.42 && abs(lc.y) < 0.36) {
    float c = crown(lc, seed);
    if (c < lpx) {
      // Lit where a step towards the sun leaves the crown; darker deep inside.
      float toSun = crown(lc + sunDir * 0.06, seed);
      float light = smoothstep(-0.07, 0.01, toSun);
      float inside = smoothstep(-0.12, -0.01, c);
      vec3 leaf = mix(vec3(0.03, 0.10, 0.03), vec3(0.36, 0.52, 0.15), light * (0.55 + 0.45 * inside));
      // Each leaf catching the light as it turns in the wind.
      leaf *= 0.7 + 0.6 * noise2(lc * 70.0 + seed + vec2(t * 1.3, t * 0.7) * gust);
      leaf *= 0.7 + 0.3 * smoothstep(-0.22, 0.1, lc.y);
      leaf += vec3(0.30, 0.16, 0.02) * uDusk * light * (1.0 - uNight) * 0.6;
      if (seed > 10.0) {
        // In flower: clusters of blossom, pink or flame red, brighter in the sun.
        vec3 petal = mix(vec3(0.98, 0.60, 0.74), vec3(0.95, 0.36, 0.16), step(0.5, hash(seed)));
        float bloom = smoothstep(0.42, 0.6, noise2(lc * 120.0 + seed * 7.0)) * smoothstep(0.3, 0.55, noise2(lc * 16.0 + seed));
        leaf = mix(leaf, petal * (0.55 + 0.55 * light), bloom * (0.65 + 0.35 * inside));
      }
      // Gaps where the sky shows through near the edge.
      float gap = step(0.82, noise2(lc * 26.0 + seed * 3.0)) * smoothstep(-0.06, -0.015, c);
      over(acc, leaf * uLight, clamp(0.5 - c / lpx, 0.0, 1.0) * (1.0 - gap));
    }
  }

  if (!nearest) return;

  // Someone sitting with their back to the trunk, facing the sun's side,
  // knees up, reading. Measured in the tree's own units.
  vec2 b = vec2(0.05, -0.004);
  float hp;
  vec3 skin = vec3(0.52, 0.36, 0.25);
  vec3 shirt = vec3(0.80, 0.78, 0.72);
  vec3 jeans = vec3(0.16, 0.22, 0.36);
  float shadeSide = clamp(0.55 + (q.x - b.x) * 12.0, 0.45, 1.0);
  // Far leg, then the near leg.
  float leg = min(seg(q, b + vec2(0.008, 0.03), b + vec2(0.06, 0.068), hp) - 0.0135, seg(q, b + vec2(0.06, 0.068), b + vec2(0.074, 0.012), hp) - 0.011);
  over(acc, jeans * 0.75 * shadeSide * uLight, clamp(0.5 - leg / lpx, 0.0, 1.0));
  float shoe = length((q - (b + vec2(0.082, 0.009))) / vec2(0.016, 0.008)) - 1.0;
  over(acc, vec3(0.20, 0.14, 0.10) * uLight, clamp(0.5 - shoe * 0.008 / lpx, 0.0, 1.0));
  // Body, wider at the shoulders.
  float body = seg(q, b + vec2(0.0, 0.03), b + vec2(0.002, 0.092), hp);
  body -= mix(0.016, 0.02, hp);
  over(acc, shirt * shadeSide * uLight, clamp(0.5 - body / lpx, 0.0, 1.0));
  // Neck and head; hair on top and at the back.
  float neck = seg(q, b + vec2(0.003, 0.1), b + vec2(0.005, 0.112), hp) - 0.006;
  over(acc, skin * 0.8 * uLight, clamp(0.5 - neck / lpx, 0.0, 1.0));
  vec2 hc = b + vec2(0.007, 0.126);
  float head = length((q - hc) / vec2(0.016, 0.018)) - 1.0;
  float hair = step(0.0, (q.y - hc.y) - 0.6 * (q.x - hc.x) + 0.003);
  vec3 face = skin * (0.75 + 0.35 * clamp((q.x - hc.x) / 0.016, 0.0, 1.0));
  over(acc, mix(face, vec3(0.07, 0.05, 0.04), hair) * uLight, clamp(0.5 - head * 0.016 / lpx, 0.0, 1.0));
  // Arm to the book on the knees.
  float arm = min(seg(q, b + vec2(0.004, 0.086), b + vec2(0.03, 0.064), hp) - 0.0068, seg(q, b + vec2(0.03, 0.064), b + vec2(0.056, 0.08), hp) - 0.0055);
  over(acc, mix(shirt, skin, step(0.03, q.x - b.x)) * shadeSide * uLight, clamp(0.5 - arm / lpx, 0.0, 1.0));
  vec2 bk = q - (b + vec2(0.062, 0.084));
  bk = vec2(bk.x * 0.94 + bk.y * 0.34, -bk.x * 0.34 + bk.y * 0.94);
  vec2 bb = abs(bk) - vec2(0.013, 0.009);
  float book = length(max(bb, 0.0)) + min(max(bb.x, bb.y), 0.0);
  over(acc, mix(vec3(0.55, 0.16, 0.12), vec3(0.93, 0.91, 0.85), step(-0.006, bk.y)) * uLight, clamp(0.5 - book / lpx, 0.0, 1.0));
}

// Which side of the line a to b the point is on, and how far (left is plus).
float side(vec2 p, vec2 a, vec2 b) {
  vec2 e = b - a;
  return (e.x * (p.y - a.y) - e.y * (p.x - a.x)) / length(e);
}
// Inside a convex shape given anticlockwise: below zero, and how far.
float quad(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d) {
  return -min(min(side(p, a, b), side(p, b, c)), min(side(p, c, d), side(p, d, a)));
}
float box(vec2 p, vec2 lo, vec2 hi) {
  vec2 d = max(lo - p, p - hi);
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

// How much of a pixel a shape covers, from its signed distance: soft, even
// edges instead of hard steps.
float cov(float d, float w) {
  return clamp(0.5 - d / w, 0.0, 1.0);
}

// A window set into a wall: white frame and glazing bars, a sill with its
// shadow, the glass a little recessed (darker under the head), reflecting the
// sky with a soft streak, or lit warm from inside after dark.
vec3 casement(vec3 c, vec2 q, vec2 lo, vec2 hi, float lpx, vec3 glow) {
  vec2 size = hi - lo;
  // The sill's shadow on the wall, then the sill.
  float under = box(q, vec2(lo.x - 0.004, lo.y - 0.018), vec2(hi.x + 0.008, lo.y - 0.012));
  c *= 1.0 - 0.16 * (1.0 - smoothstep(0.0, 0.008, under));
  c *= 1.0 - 0.14 * (1.0 - smoothstep(0.0, 0.006, box(q, lo - 0.006, hi + 0.006)));
  c = mix(c, vec3(0.90, 0.89, 0.85), cov(box(q, lo - 0.0055, hi + 0.0055), lpx));
  float sill = box(q, vec2(lo.x - 0.01, lo.y - 0.012), vec2(hi.x + 0.01, lo.y - 0.004));
  c = mix(c, vec3(0.86, 0.85, 0.81) * (0.9 + 0.1 * smoothstep(lo.y - 0.012, lo.y - 0.006, q.y)), cov(sill, lpx));
  vec2 g = (q - lo) / size;
  vec3 sky = mix(vec3(0.13, 0.18, 0.25), vec3(0.50, 0.60, 0.72), clamp(g.y * 0.8 + 0.1, 0.0, 1.0));
  sky += 0.16 * (1.0 - smoothstep(0.0, 0.09, abs(g.x - g.y * 0.7 - 0.2)));
  sky *= 0.55 + 0.45 * smoothstep(0.0, 0.22, 1.0 - g.y);
  sky *= 0.7 + 0.3 * smoothstep(0.0, 0.15, g.x);
  bool lit = length(glow) > 0.01;
  vec3 warm = glow * (1.15 - 0.35 * g.y) / max(uLight, vec3(0.05));
  vec3 glass = lit ? mix(sky, warm, 0.92) : sky;
  float bars = min(abs(g.x - 0.5) * size.x, abs(g.y - 0.56) * size.y) - 0.0018;
  glass = mix(glass, vec3(0.88, 0.87, 0.83) * (lit ? 0.5 : 1.0), cov(bars, lpx));
  return mix(c, glass, cov(box(q, lo, hi), lpx));
}

// A cottage seen from a corner: the gable end with the door towards the
// person under the tree, the long side going back, a tiled roof and a brick
// chimney with smoke rising and blowing away in the wind. Every part is a
// shape worked out per pixel (signed distances, after iq's articles and the
// hg_sdf library), with soft edges, shade under the eaves and sills, and
// light that falls off towards the ground, so it reads as a solid house
// rather than blocks. The smoke is noise rising from the chimney pot,
// spreading and thinning as it goes, like particle smoke.
void house(inout vec4 acc, vec2 p, vec2 base, float size, float px) {
  vec2 at = (p - base) / size;
  // Drawn turned round: the door faces right and the long side goes back to
  // the left.
  vec2 q = vec2(-at.x, at.y);
  float lpx = px / size;
  float t = uTime;
  vec3 lit = uLight;
  // Warm light in the windows from dusk.
  vec3 glow = vec3(1.0, 0.70, 0.34) * smoothstep(0.2, 0.9, uNight + uDusk * 0.4);
  vec3 plaster = vec3(0.86, 0.81, 0.72);

  // Its shadow on the ground, soft and darkest at the walls.
  over(acc, vec3(0.03, 0.05, 0.02) * uLight, 0.6 * smoothstep(1.0, 0.15, length((q - vec2(0.02, 0.0)) / vec2(0.3, 0.035))));

  // The long side wall, in shade, going back (a little higher at the back).
  float sideWall = quad(q, vec2(-0.02, 0.0), vec2(0.24, 0.014), vec2(0.24, 0.165), vec2(-0.02, 0.17));
  if (sideWall < lpx) {
    vec2 s = vec2(q.x, q.y - q.x * 0.05);
    vec3 c = plaster * (0.95 + 0.07 * noise2(q * 16.0) + 0.025 * noise2(q * 260.0));
    // Stone footing, then dirt splashed up from the ground.
    c = mix(c, vec3(0.52, 0.50, 0.46) * (0.9 + 0.12 * noise2(s * vec2(70.0, 120.0))), cov(s.y - 0.026, lpx));
    c *= 1.0 - 0.18 * smoothstep(0.05, 0.0, s.y);
    for (int i = 0; i < 2; i++) {
      float x0 = 0.035 + float(i) * 0.115;
      c = casement(c, s, vec2(x0, 0.07), vec2(x0 + 0.045, 0.12), lpx, glow);
    }
    // The shade of the eaves along the top, and the ground along the foot.
    c *= 1.0 - 0.42 * smoothstep(0.035, 0.0, 0.165 - s.y);
    c *= 0.72 + 0.28 * smoothstep(0.0, 0.03, s.y);
    over(acc, c * lit * 0.74, cov(sideWall, lpx));
  }

  // The gable end, in the light, with the door, a window and a round vent.
  float gable = quad(q, vec2(-0.22, 0.165), vec2(-0.02, 0.165), vec2(-0.12, 0.285), vec2(-0.121, 0.285));
  float front = min(box(q, vec2(-0.22, 0.0), vec2(-0.02, 0.17)), gable);
  if (front < lpx) {
    vec3 c = plaster * (0.95 + 0.07 * noise2(q * 16.0 + 4.0) + 0.025 * noise2(q * 260.0));
    c = mix(c, vec3(0.55, 0.53, 0.49) * (0.9 + 0.12 * noise2(q * vec2(70.0, 120.0))), cov(q.y - 0.026, lpx));
    c *= 1.0 - 0.18 * smoothstep(0.05, 0.0, q.y);
    // The door: boards with soft joints, a frame, a brass knob, a stone step.
    vec2 dl = vec2(-0.148, 0.0);
    vec2 dh = vec2(-0.098, 0.108);
    c *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.008, box(q, dl - 0.006, dh + 0.006)));
    c = mix(c, vec3(0.90, 0.89, 0.85), cov(box(q, dl - 0.005, dh + 0.005), lpx));
    float board = abs(fract((q.x - dl.x) / 0.0125) - 0.5);
    vec3 wood = vec3(0.34, 0.21, 0.13) * (0.9 + 0.1 * noise2(vec2(q.x * 300.0, q.y * 18.0)));
    wood *= 0.8 + 0.2 * smoothstep(0.0, 0.2, board * 2.0) + 0.06 * smoothstep(0.3, 0.5, board);
    wood *= 0.65 + 0.35 * smoothstep(0.0, 0.02, dh.y - q.y);
    c = mix(c, wood, cov(box(q, dl, dh), lpx));
    c = mix(c, vec3(0.86, 0.68, 0.32), cov(length(q - vec2(-0.107, 0.053)) - 0.0035, lpx));
    c = mix(c, vec3(0.58, 0.56, 0.52), cov(box(q, vec2(-0.156, -0.004), vec2(-0.09, 0.006)), lpx));
    c = casement(c, q, vec2(-0.205, 0.072), vec2(-0.168, 0.122), lpx, glow);
    // A round vent high in the gable.
    float vent = length(q - vec2(-0.12, 0.215)) - 0.014;
    c *= 1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.006, vent - 0.004));
    c = mix(c, vec3(0.88, 0.87, 0.83), cov(vent - 0.004, lpx));
    c = mix(c, length(glow) > 0.01 ? glow / max(uLight, vec3(0.05)) : vec3(0.15, 0.17, 0.2), cov(vent, lpx));
    // The shade the roof edges throw on the gable, and the ground at the foot.
    float underRoof = max(side(q, vec2(-0.22, 0.165), vec2(-0.12, 0.285)), side(q, vec2(-0.12, 0.285), vec2(-0.02, 0.165)));
    c *= 1.0 - 0.4 * smoothstep(-0.03, 0.0, -abs(underRoof)) * step(0.15, q.y);
    c *= 0.72 + 0.28 * smoothstep(0.0, 0.03, q.y);
    // The corner where the two walls meet catches a little light.
    c *= 1.0 + 0.08 * smoothstep(0.012, 0.0, -0.02 - q.x);
    over(acc, c * lit, cov(front, lpx));
  }

  // The chimney: the face towards us in the light, the side in shade, soft
  // mortar lines, a stone cap and a clay pot; drawn before the roof so the
  // roof covers its foot.
  float chimney = box(q, vec2(0.075, 0.2), vec2(0.112, 0.352));
  float cap = box(q, vec2(0.071, 0.352), vec2(0.116, 0.362));
  float pot = box(q, vec2(0.084, 0.362), vec2(0.099, 0.38)) - 0.002;
  if (min(min(chimney, cap), pot) < lpx) {
    vec2 br = vec2(q.x / 0.019, q.y / 0.0095);
    br.x += step(0.5, fract(br.y * 0.5)) * 0.5;
    vec3 c = vec3(0.56, 0.29, 0.21) * (0.93 + 0.08 * hash2(floor(br)) + 0.06 * noise2(q * 40.0));
    vec2 f = abs(fract(br) - 0.5);
    float mortar = max(smoothstep(0.36, 0.5, f.y), smoothstep(0.42, 0.5, f.x));
    c = mix(c, vec3(0.66, 0.62, 0.56), mortar * 0.8);
    c *= q.x < 0.1 ? 1.0 : 0.66;
    c *= 1.0 - 0.35 * smoothstep(0.012, 0.0, 0.352 - q.y);
    vec3 capColor = vec3(0.60, 0.59, 0.56) * (q.y > 0.358 ? 1.0 : 0.8);
    c = mix(c, capColor, cov(cap, lpx));
    vec3 clay = vec3(0.60, 0.33, 0.22) * (0.75 + 0.35 * smoothstep(0.099, 0.086, q.x));
    c = mix(c, clay, cov(pot, lpx));
    over(acc, c * lit, cov(min(min(chimney, cap), pot), lpx));
  }

  // The roof: the long slope over the side wall in rows of rounded clay
  // tiles, each row shading the one below, weathered, with a ridge, a dark
  // eave line, and a wooden barge board along the gable.
  float roof = quad(q, vec2(-0.02, 0.152), vec2(0.265, 0.16), vec2(0.15, 0.305), vec2(-0.13, 0.298));
  float trim = quad(q, vec2(-0.245, 0.152), vec2(-0.215, 0.152), vec2(-0.12, 0.284), vec2(-0.13, 0.298));
  if (min(roof, trim) < lpx) {
    // Up the slope, 0 at the eaves and 1 at the ridge, and along it.
    float up = clamp((q.y - 0.152 - q.x * 0.028) / 0.146, 0.0, 1.0);
    float along = q.x + up * 0.112;
    float rows = up * 11.0;
    float v = fract(rows);
    float u = fract(along * 58.0 + step(0.5, fract(rows * 0.5)) * 0.5);
    vec3 c = vec3(0.56, 0.26, 0.17) * (0.94 + 0.08 * hash2(floor(vec2(along * 58.0 + step(0.5, fract(rows * 0.5)) * 0.5, rows))));
    c = mix(c, vec3(0.36, 0.30, 0.24), 0.3 * smoothstep(0.35, 0.75, fbm2(q * 14.0)));
    // Rounded tiles: lit across the middle, dark in the joints.
    c *= 0.74 + 0.3 * sin(u * 3.14159);
    // Each row's lower edge catches the light; the shade of the next row.
    c *= 0.66 + 0.34 * smoothstep(1.0, 0.62, v);
    c *= 1.0 + 0.12 * smoothstep(0.18, 0.0, v);
    c *= 0.9 + 0.16 * up;
    float ridge = smoothstep(0.93, 0.97, up);
    c = mix(c, vec3(0.42, 0.22, 0.16), ridge * 0.7);
    float eave = smoothstep(0.06, 0.0, up);
    c = mix(c, vec3(0.16, 0.11, 0.08), eave * 0.8);
    vec3 board = vec3(0.36, 0.25, 0.17) * (0.85 + 0.25 * smoothstep(-0.02, -0.006, side(q, vec2(-0.13, 0.298), vec2(-0.245, 0.152))));
    c = mix(c, board, cov(trim, lpx) * step(0.0, roof));
    over(acc, c * lit, cov(min(roof, trim), lpx));
  }

  // Smoke from the chimney pot, rising, spreading and blowing to the right.
  vec2 top = vec2(-0.0915, 0.382);
  vec2 sq = at - top;
  if (sq.y > -0.01 && sq.y < 0.6 && sq.x > -0.15 && sq.x < 0.7) {
    float h = max(sq.y, 0.0);
    // Up first, then bending away with the wind, swaying a little.
    float drift = h * h * 0.9 + h * 0.12 + 0.02 * sin(t * 0.7 + h * 7.0) * (0.2 + h * 2.0);
    float width = 0.018 + h * 0.3;
    float across = (sq.x - drift) / width;
    // Puffs that rise along the plume, growing and breaking up as they go.
    float puff = fbm2(vec2(across * 0.9, h * 7.0 - t * 0.6) * 1.3 + vec2(3.1, t * 0.05));
    float density = exp(-across * across * 1.6) * smoothstep(0.3, 0.72, puff + 0.24 - h * 0.25);
    density *= smoothstep(-0.01, 0.02, sq.y) * (1.0 - smoothstep(0.1, 0.5, h));
    vec3 c = mix(vec3(0.58, 0.58, 0.62), vec3(0.95, 0.95, 0.97), clamp(puff * 1.2 - 0.1 + h, 0.0, 1.0));
    c *= mix(lit, vec3(0.42, 0.45, 0.55), uNight * 0.5);
    over(acc, c, clamp(density * 1.15, 0.0, 0.85));
  }
}

// Leaves (and a few petals) coming off the trees and drifting down in the wind.
void falling(inout vec4 acc, vec2 p, vec2 base, float size, float px) {
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    float period = 7.0 + 5.0 * hash(fi * 1.7);
    float k = fract(uTime / period + hash(fi * 4.1));
    vec2 from = vec2(-0.55 + 0.8 * hash(fi * 2.3), 0.36 + 0.14 * hash(fi * 5.9));
    vec2 at = vec2(from.x + k * (0.22 + 0.15 * hash(fi)) + 0.035 * sin(uTime * 1.8 + fi * 2.0), from.y * (1.0 - k) - 0.01 * k);
    vec2 d = (p - (base + at * size)) / size;
    float a = uTime * (2.0 + hash(fi * 8.3) * 3.0) + fi;
    d = vec2(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a));
    float leaf = length(d / vec2(0.011, 0.005)) - 1.0;
    vec3 c = hash(fi * 6.1) < 0.3 ? vec3(0.96, 0.62, 0.74) : mix(vec3(0.42, 0.55, 0.14), vec3(0.75, 0.55, 0.16), hash(fi * 3.3));
    float fade = smoothstep(0.0, 0.06, k) * (1.0 - smoothstep(0.88, 1.0, k));
    over(acc, c * uLight, clamp(0.5 - leaf * 0.005 / (px / size), 0.0, 1.0) * fade);
  }
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float px = 1.0 / uResolution.y;
  vec4 acc = vec4(0.0);
  vec2 base = vec2(uTree.x * aspect, uTree.y);
  // One tree (or the house) a draw, far to near, with the grass in between
  // drawn over its foot.
  if (uHouse > 0.5) house(acc, p, base, uTree.z, px);
  else tree(acc, p, base, uTree.z, uTree.w, px, uNearest > 0.5);
  if (uNearest > 0.5) falling(acc, p, base, uTree.z, px);
  // Fireflies by the tree at night.
  if (uNight > 0.01 && uNearest > 0.5) {
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      vec2 f = base + vec2((hash(fi * 3.1) - 0.6) * 0.9 + 0.05 * sin(uTime * 0.6 + fi * 2.0), 0.03 + 0.2 * hash(fi * 7.7) + 0.03 * sin(uTime * 0.8 + fi)) * uTree.z;
      float glow = exp(-length(p - f) / (px * 1.6)) * (0.5 + 0.5 * sin(uTime * 2.0 + fi * 1.3)) * uNight;
      acc.rgb += vec3(1.0, 0.92, 0.5) * glow;
      acc.a = max(acc.a, glow);
    }
  }
  if (acc.a < 0.003) discard;
  gl_FragColor = acc;
}`;

// The light of the hour: 0 to 1 for night and for the golden hour, where the
// sun (or moon) is, and the colour the land is lit with. Day until 5, evening
// from 5 (golden from 5:30 to 7), night coming slowly from 7 to 7:45, dawn
// from 5 to 6 in the morning.
function lightAt(hour) {
  const smooth = (a, b, x) => {
    const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  let night;
  let dusk;
  let sunY;
  if (hour >= 17 && hour < 19.75) {
    // From 5 the light turns gold and the sun goes down to the hills by 5:30;
    // it stays a golden evening until 7, then night comes slowly by 7:45.
    const evening = smooth(17, 17.5, hour);
    night = smooth(19, 19.75, hour);
    dusk = evening * (1 - night);
    sunY = 0.8 - 0.62 * evening - 0.1 * night;
  } else if (hour >= 5 && hour < 6) {
    const e = hour - 5;
    night = 1 - smooth(0, 0.7, e);
    dusk = smooth(0, 0.4, e) * (1 - smooth(0.6, 1, e));
    sunY = 0.3 + 0.5 * e;
  } else if (hour >= 6 && hour < 17) {
    night = 0;
    dusk = 0;
    sunY = 0.8;
  } else {
    night = 1;
    dusk = 0;
    sunY = 0.8;
  }
  const mix = (a, b, k) => a.map((value, i) => value + (b[i] - value) * k);
  const light = mix(mix([1.0, 0.98, 0.94], [1.0, 0.66, 0.42], dusk), [0.38, 0.44, 0.64], night);
  const fog = mix(mix([0.62, 0.68, 0.52], [0.78, 0.56, 0.38], dusk), [0.14, 0.18, 0.3], night);
  return { night, dusk, sun: night > 0.5 ? [0.74, 0.74] : [0.8, sunY], light, fog };
}

// In development only, ?hour=18.5 shows that time of day.
function hourNow() {
  if (import.meta.env.DEV) {
    const asked = Number(new URLSearchParams(window.location.search).get('hour'));
    if (window.location.search.includes('hour=') && Number.isFinite(asked)) return asked;
  }
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60;
}

// The blades, far to near, in bands between the trees. Placed in clumps, evenly
// down the screen (so as many near as far), each blade a strip of triangles.
function bladesFor(aspect, spots) {
  // Where the nearest tree stands, on the ground.
  const trunkX = ((nearestOf(spots)[0] - 0.5) * 2 * TREE_Z * aspect) / CAMERA.focal;
  // Band 0 is behind every tree, band 1 between the farthest and the next,
  // and the last band in front of the nearest.
  const bands = spots.map(() => []).concat([[]]);
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const zNear = 1.7;
  const zFar = 26;
  const clumps = [];
  for (let i = 0; i < BLADE_CLUMPS; i++) {
    const z = 1 / (1 / zNear + (1 / zFar - 1 / zNear) * random());
    const reach = (z * aspect) / CAMERA.focal;
    const x = (random() * 2 - 1) * reach * 1.08;
    clumps.push([x, z]);
  }
  clumps.sort((a, b) => b[1] - a[1]);
  const steps = [0, 0.3, 0.58, 0.82];
  for (const [cx, cz] of clumps) {
    const tall = 0.3 + 0.2 * random();
    for (let k = 0; k < BLADES_PER_CLUMP; k++) {
      const x = cx + (random() - 0.5) * 0.09 * Math.min(cz, 6);
      const z = cz + (random() - 0.5) * 0.05 * cz;
      const s = random();
      const foot = Math.hypot(x - trunkX, (z - TREE_Z) * 1.5);
      const h = tall * (0.8 + 0.3 * random()) * (z < 3 ? 1.25 : 1) * (foot < 1.2 ? 0.35 + 0.65 * (foot / 1.2) : 1);
      const out = bands[spots.filter(([, treeZ]) => treeZ > z).length];
      const vertex = (v, side) => out.push(x, z, s, h, v, side);
      for (let j = 0; j < steps.length - 1; j++) {
        const a = steps[j];
        const b = steps[j + 1];
        vertex(a, -1);
        vertex(a, 1);
        vertex(b, -1);
        vertex(b, -1);
        vertex(a, 1);
        vertex(b, 1);
      }
      vertex(steps.at(-1), -1);
      vertex(steps.at(-1), 1);
      vertex(1, 0);
    }
  }
  const counts = bands.map((band) => band.length / 6);
  return { data: new Float32Array(bands.flat()), counts };
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
  return shader;
}

function program(gl, vertex, fragment) {
  const made = gl.createProgram();
  gl.attachShader(made, compile(gl, gl.VERTEX_SHADER, vertex));
  gl.attachShader(made, compile(gl, gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made) ?? 'link');
  return made;
}

// The trees: x on screen (0 to 1), how far off, and a seed for the shape.
// A small grove behind and beside the person, two of the trees in flower; the
// last is the nearest, with someone sitting under it.
const TREE_SPOTS = [
  [0.16, 12, 2.3],
  [0.11, 9.5, 13.7],
  [0.03, 7, 12.4],
  [0.24, TREE_Z, 1.0],
];
// The nearest tree (with the person) by its seed: the house may stand nearer.
const NEAR_SEED = TREE_SPOTS.at(-1)[2];
const nearestOf = (spots) => spots.find(([, , seed]) => seed === NEAR_SEED);
// The house: at the left edge, nearer than the trees, and drawn large; in a
// narrow picture (a phone) no wider than about a quarter of it.
const HOUSE_Z = 4.0;
const houseSize = (aspect) => Math.min(1.9, aspect * 0.5);

// grove moves the trees across the picture (a share of its width), to keep
// them clear of what is written over it.
// house adds a large cottage with its smoking chimney at the left edge.
export function WeekendCanvas({ onFail, grove = 0, house = false, className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext('webgl', { alpha: false, antialias: true, depth: false, powerPreference: 'low-power' });
    if (!gl) {
      onFail?.();
      return undefined;
    }
    let raf = 0;
    let running = true;
    try {
      const background = program(gl, QUAD, BACKGROUND);
      const trees = program(gl, BOX, TREES);
      const grass = program(gl, GRASS_VERTEX, GRASS_FRAGMENT);

      const quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

      // The shape of the picture on the page, for spreading the grass across it.
      const aspect = canvas.clientWidth / canvas.clientHeight || 16 / 9;
      // The trees and the house (seed -1), far to near.
      // With the house the grove is turned round: the nearest tree (and the
      // person) at grove, the other trees off to the right, and the house
      // nearer still, at the left edge.
      const spots = [
        ...TREE_SPOTS.map(([x, z, seed]) => [house ? grove + (TREE_SPOTS.at(-1)[0] - x) : x + grove, z, seed]),
        ...(house ? [[(0.27 * houseSize(aspect)) / aspect + 0.004, HOUSE_Z, -1]] : []),
      ].sort((a, b) => b[1] - a[1]);
      const blades = bladesFor(aspect, spots);
      const bladeBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, bladeBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, blades.data, gl.STATIC_DRAW);

      const groundY = (z) => (CAMERA.horizon - (CAMERA.height * CAMERA.focal) / z + 1) / 2;
      const treeData = spots.map(([x, z, seed]) => [x, groundY(z), seed < 0 ? houseSize(aspect) : Math.min(1, TREE_Z / z), seed]);
      // The nearest tree's shadow on the ground, cast away from the sun.
      const [nearX] = nearestOf(spots);
      const worldX = ((nearX - 0.5) * 2 * TREE_Z * aspect) / CAMERA.focal;
      const shade = [worldX - 1.0, TREE_Z - 0.2, 2.4, 1.3];

      const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      let scale = Math.min(window.devicePixelRatio || 1, 1.5);
      const resize = () => {
        // A wide banner draws at most about 300,000 pixels, however big it is.
        const fit = Math.min(scale, Math.sqrt(300000 / Math.max(1, canvas.clientWidth * canvas.clientHeight)));
        const width = Math.max(1, Math.round(canvas.clientWidth * fit));
        const height = Math.max(1, Math.round(canvas.clientHeight * fit));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        gl.viewport(0, 0, width, height);
        return [width, height];
      };
      const shared = (made, size, time, sky) => {
        const at = (name) => gl.getUniformLocation(made, name);
        gl.uniform2f(at('uResolution'), size[0], size[1]);
        gl.uniform1f(at('uTime'), time);
        gl.uniform1f(at('uNight'), sky.night);
        gl.uniform1f(at('uDusk'), sky.dusk);
        gl.uniform2f(at('uSun'), sky.sun[0], sky.sun[1]);
        gl.uniform3fv(at('uLight'), sky.light);
      };
      const drawQuad = (made, rect = [-1, -1, 1, 1]) => {
        gl.uniform4fv(gl.getUniformLocation(made, 'uRect'), rect);
        gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        const at = gl.getAttribLocation(made, 'position');
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.disableVertexAttribArray(at);
      };
      const bladeAt = gl.getAttribLocation(grass, 'aBlade');
      const shapeAt = gl.getAttribLocation(grass, 'aShape');
      const drawGrass = (first, count) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, bladeBuffer);
        gl.enableVertexAttribArray(bladeAt);
        gl.enableVertexAttribArray(shapeAt);
        gl.vertexAttribPointer(bladeAt, 4, gl.FLOAT, false, 24, 0);
        gl.vertexAttribPointer(shapeAt, 2, gl.FLOAT, false, 24, 16);
        gl.drawArrays(gl.TRIANGLES, first, count);
        gl.disableVertexAttribArray(bladeAt);
        gl.disableVertexAttribArray(shapeAt);
      };

      const frame = (time) => {
        const size = resize();
        const sky = lightAt(hourNow());
        // In a wide banner with the trees moved over, the moon stays clear of them.
        if (grove > 0 && sky.night > 0.5) sky.sun = [0.47, 0.8];
        gl.disable(gl.BLEND);
        gl.useProgram(background);
        shared(background, size, time, sky);
        drawQuad(background);

        gl.useProgram(grass);
        const at = (name) => gl.getUniformLocation(grass, name);
        gl.uniform1f(at('uTime'), time);
        gl.uniform1f(at('uAspect'), size[0] / size[1]);
        gl.uniform1f(at('uNight'), sky.night);
        gl.uniform1f(at('uDusk'), sky.dusk);
        gl.uniform3fv(at('uLight'), sky.light);
        gl.uniform3fv(at('uFog'), sky.fog);
        gl.uniform4fv(at('uShade'), shade);
        // Far to near: the grass behind a tree, then the tree, and so on, so
        // the grass in front of each tree hides its foot.
        const ratio = size[0] / size[1];
        let first = 0;
        blades.counts.forEach((count, band) => {
          if (band > 0) {
            const [x, y, scaleOf, seed] = treeData[band - 1];
            const nearest = seed === NEAR_SEED;
            const isHouse = seed < 0;
            // The box the shape can reach; the house's smoke goes up and to the right.
            const [left, right, up] = isHouse ? [0.3, 0.85, 1.0] : [0.5, 0.5, 0.9];
            const rect = nearest
              ? [-1, -1, 1, 1]
              : [
                  (x - (left * scaleOf) / ratio) * 2 - 1,
                  (y - 0.07 * scaleOf) * 2 - 1,
                  (x + (right * scaleOf) / ratio) * 2 - 1,
                  (y + up * scaleOf) * 2 - 1,
                ];
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            gl.useProgram(trees);
            shared(trees, size, time, sky);
            gl.uniform4fv(gl.getUniformLocation(trees, 'uTree'), treeData[band - 1]);
            gl.uniform1f(gl.getUniformLocation(trees, 'uNearest'), nearest ? 1 : 0);
            gl.uniform1f(gl.getUniformLocation(trees, 'uHouse'), isHouse ? 1 : 0);
            drawQuad(trees, rect);
            gl.disable(gl.BLEND);
            gl.useProgram(grass);
          }
          drawGrass(first, count);
          first += count;
        });
      };

      let visible = true;
      let last = 0;
      let slow = 0;
      const start = performance.now() - 20000;
      const draw = (now) => {
        if (!running) return;
        if (now - last >= 33 || still) {
          // Frames coming far slower than asked: draw fewer pixels.
          if (last && now - last > 60) slow += 1;
          else slow = Math.max(0, slow - 1);
          if (slow > 8 && scale > 0.5) {
            scale = Math.max(0.5, scale * 0.75);
            slow = 0;
          }
          last = now;
          frame((now - start) / 1000);
          // Shown once there is a picture, fading in over what is behind.
          canvas.style.opacity = '1';
        }
        if (!still && visible && !document.hidden) raf = requestAnimationFrame(draw);
      };
      const wake = () => {
        cancelAnimationFrame(raf);
        last = 0;
        if (running) raf = requestAnimationFrame(draw);
      };
      const observer =
        typeof IntersectionObserver !== 'undefined'
          ? new IntersectionObserver(([entry]) => {
              visible = entry.isIntersecting;
              if (visible) wake();
            })
          : null;
      observer?.observe(canvas);
      document.addEventListener('visibilitychange', wake);
      // With reduced motion the one still frame is redrawn now and then, so
      // the day still turns to evening and night.
      const ticker = still ? setInterval(wake, 60000) : 0;
      const lost = (event) => {
        event.preventDefault();
        running = false;
        onFail?.();
      };
      canvas.addEventListener('webglcontextlost', lost);
      raf = requestAnimationFrame(draw);

      return () => {
        running = false;
        cancelAnimationFrame(raf);
        clearInterval(ticker);
        observer?.disconnect();
        document.removeEventListener('visibilitychange', wake);
        canvas.removeEventListener('webglcontextlost', lost);
        [quad, bladeBuffer].forEach((buffer) => gl.deleteBuffer(buffer));
        [background, trees, grass].forEach((made) => gl.deleteProgram(made));
      };
    } catch (error) {
      if (import.meta.env.DEV) console.error(error);
      running = false;
      onFail?.();
      return undefined;
    }
  }, [onFail, grove, house]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`absolute inset-0 h-full w-full opacity-0 transition-opacity duration-500 motion-reduce:transition-none ${className}`}
    />
  );
}
