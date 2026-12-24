// How Zuzu's wasteland is drawn: like the plates of his gamebook, by night. Flat paint,
// a broken moon, shadows that are nearly all ink, and a pen line round every edge. The
// light is worked out beforehand and arrives with each point (packages/wasteland/
// cast.ts, tools/wasteland-set), so nothing is lit live. Only the shaders are here,
// so that a tool can run them without a browser.

/**
 * The night all the way round, by the way somebody looks: a dead red line where the
 * sun went, a broken moon, cloud like torn cloth, and something behind it all that is
 * only there while nobody looks straight at it (`gaze`: which way they do).
 */
export const NIGHT_GLSL = /* glsl */ `
const vec3 INK = vec3(0.030, 0.024, 0.042);
const vec3 MOON = vec3(-0.0745, 0.3591, 0.9303);
uniform vec3 gaze; uniform float now;
float roll(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(roll(i), roll(i + vec2(1.0, 0.0)), f.x), mix(roll(i + vec2(0.0, 1.0)), roll(i + vec2(1.0, 1.0)), f.x), f.y); }
/** What far things sink into: grey milk toward the moon, plum behind, and the last of the red in the west. */
vec3 hazeAt(vec3 d) {
  vec2 flat_ = normalize(d.xz + 1e-5); float toward = dot(flat_, normalize(MOON.xz));
  vec3 c = mix(vec3(0.105, 0.078, 0.128), vec3(0.345, 0.350, 0.405), smoothstep(-0.35, 1.0, toward));
  return c + vec3(0.36, 0.070, 0.030) * smoothstep(0.45, 1.0, dot(flat_, vec2(-0.96, -0.28)));
}
/** Hills are cut from paper: flat on top as often as not. Counted round the compass, so that they meet behind. */
float ridge(float turn, float count, float seed) {
  float x = turn * count, a = lump(vec2(mod(floor(x), count) + seed, seed)), b = lump(vec2(mod(floor(x) + 1.0, count) + seed, seed)), f = fract(x);
  float h = mix(a, b, smoothstep(0.38, 0.62, f)), y = turn * count * 7.0;
  return h * h + 0.07 * mix(roll(vec2(mod(floor(y), count * 7.0), seed)), roll(vec2(mod(floor(y) + 1.0, count * 7.0), seed)), fract(y));
}
float limb(vec2 p, vec2 a, vec2 b, float ra, float rb) { vec2 v = b - a; float t = clamp(dot(p - a, v) / dot(v, v), 0.0, 1.0); return length(p - a - v * t) - mix(ra, rb, t); }
/** Something as tall as weather, wading behind the hills. Below nought is it; the second number is its eyes. */
vec2 wader(vec2 p, float t) {
  float s = sin(t * 0.23) * 0.02, r = sin(t * 0.31 + 1.0) * 0.03;
  float d = limb(p, vec2(0.0, -0.05), vec2(s, 0.30), 0.055, 0.030);
  d = min(d, limb(p, vec2(s, 0.29), vec2(s - 0.13, 0.25), 0.020, 0.013)); d = min(d, limb(p, vec2(s - 0.13, 0.25), vec2(s - 0.17 + r, 0.08), 0.013, 0.007));
  d = min(d, limb(p, vec2(s, 0.29), vec2(s + 0.14, 0.27), 0.020, 0.013)); d = min(d, limb(p, vec2(s + 0.14, 0.27), vec2(s + 0.20 - r, 0.12), 0.013, 0.007));
  for (int i = 0; i < 4; i++) { float k = float(i) - 1.5; d = min(d, limb(p, vec2(s - 0.17 + r, 0.085), vec2(s - 0.17 + r + k * 0.022, 0.015 + abs(k) * 0.008), 0.0045, 0.001)); d = min(d, limb(p, vec2(s + 0.20 - r, 0.125), vec2(s + 0.20 - r + k * 0.022, 0.05 + abs(k) * 0.008), 0.0045, 0.001)); }
  vec2 h = p - vec2(s * 1.6, 0.345); d = min(d, limb(h, vec2(0.0, -0.02), vec2(0.0, 0.012), 0.013, 0.023));
  // Antlers, or the limbs of something riding on it.
  for (int i = 0; i < 2; i++) { vec2 q = vec2(i == 0 ? h.x : -h.x, h.y); d = min(d, limb(q, vec2(0.010, 0.02), vec2(0.075, 0.075), 0.007, 0.004)); d = min(d, limb(q, vec2(0.075, 0.075), vec2(0.085, 0.135), 0.004, 0.0005)); d = min(d, limb(q, vec2(0.045, 0.05), vec2(0.035, 0.105), 0.004, 0.0005)); d = min(d, limb(q, vec2(0.075, 0.075), vec2(0.125, 0.085), 0.004, 0.0005)); }
  return vec2(d, min(length(h - vec2(0.008, 0.004)), length(h - vec2(-0.008, 0.004))) - 0.0028);
}
vec3 skyAt(vec3 d) {
  float up = d.y, toward = max(0.0, dot(d, MOON)), turn = atan(d.x, d.z) / 6.2831853 + 0.5;
  vec3 milk = hazeAt(d), c = mix(milk, vec3(0.150, 0.112, 0.190), smoothstep(0.0, 0.34, up));
  c = mix(c, vec3(0.058, 0.040, 0.088), smoothstep(0.24, 0.80, up));
  c += vec3(0.20, 0.215, 0.255) * pow(toward, 7.0) * smoothstep(1.0, 0.1, up) * 0.75;
  vec2 cell = floor(d.xz / (abs(up) + 0.4) * 230.0); c += vec3(0.62, 0.66, 0.80) * roll(cell) * step(0.9975, roll(cell + 3.0)) * smoothstep(0.30, 0.60, up);
  // The moon: cracked through, and a piece of it gone adrift.
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), MOON)), over = cross(MOON, right); vec2 m = vec2(dot(d, right), dot(d, over)) / 0.205;
  if (toward > 0.6) {
    float rim = length(m), wander = (lump(vec2(m.y * 4.0, 2.0)) - 0.5) * 0.34, crack = m.x - 0.36 - m.y * 0.32 - wander, dark = lump(m * 2.3 + 4.0) * 0.6 + lump(m * 5.1 + 9.0) * 0.4;
    vec3 bone = mix(vec3(0.94, 0.93, 0.86), vec3(0.66, 0.66, 0.68), smoothstep(0.50, 0.54, dark)); bone = mix(bone, vec3(0.44, 0.44, 0.50), smoothstep(0.64, 0.67, dark)); bone = mix(bone, vec3(0.60, 0.60, 0.66), smoothstep(0.70, 0.98, rim) * 0.75);
    vec2 n = m - vec2(0.13, 0.05); float slid = length(n), piece = n.x - 0.36 - n.y * 0.32 - (lump(vec2(n.y * 4.0, 2.0)) - 0.5) * 0.34;
    c = mix(c, c + vec3(0.17, 0.18, 0.21), smoothstep(1.9, 1.0, rim) * 0.7);
    float whole = smoothstep(1.0, 0.985, rim) * smoothstep(0.0, -0.02, crack), loose = smoothstep(1.0, 0.985, slid) * smoothstep(0.0, 0.02, piece);
    c = mix(c, bone, max(whole, loose));
    vec2 g = m * 9.0; float bit = roll(floor(g) + 5.0); c = mix(c, vec3(0.72, 0.72, 0.74), step(0.72, bit) * smoothstep(0.34, 0.26, length(fract(g) - 0.5) * (0.6 + bit)) * smoothstep(1.02, 1.12, rim) * smoothstep(1.75, 1.2, rim) * step(0.2, m.x) * step(abs(m.y - 0.15), 0.8));
  }
  // Cloud, long and torn, black with a silver edge.
  vec2 at = d.xz / (max(up, 0.0) + 0.16) + vec2(now * 0.004, 0.0); float cloud = lump(at * vec2(0.8, 2.6) + 7.0) * 0.50 + lump(at * vec2(2.3, 7.3)) * 0.30 + lump(at * vec2(6.1, 17.0)) * 0.20, bank = smoothstep(0.555, 0.585, cloud) * smoothstep(0.05, 0.16, up) * smoothstep(0.85, 0.42, up);
  float thin = smoothstep(0.66, 0.56, cloud);
  c = mix(c, mix(vec3(0.052, 0.042, 0.074), vec3(0.50, 0.51, 0.57), thin * (0.10 + 0.90 * pow(toward, 5.0))), bank * 0.94);
  // Where the sky has been scratched from the other side.
  vec2 e = vec2(atan(d.x, d.z) - 0.92, up - 0.36); float jag = (lump(vec2(e.y * 16.0, 3.0)) - 0.5) * 0.17 + (lump(vec2(e.y * 53.0, 8.0)) - 0.5) * 0.05, wide = 0.012 * smoothstep(0.27, 0.0, abs(e.y)), gash = abs(e.x - e.y * 0.35 - jag) - wide * (0.75 + 0.25 * sin(now * 0.7));
  c += vec3(0.26, 0.07, 0.42) * exp(-max(gash, 0.0) * 26.0) * smoothstep(0.34, 0.10, abs(e.y)); c = mix(c, gash < -wide * 0.45 ? vec3(0.93, 0.80, 1.0) : vec3(0.62, 0.20, 0.95), step(gash, 0.0));
  // Whoever waits for it to open is seen from the corner of an eye, or not at all.
  for (int i = 0; i < 2; i++) {
    float where = i == 0 ? 0.62 : -2.05, big = i == 0 ? 1.0 : 1.35; vec2 w = vec2(atan(sin(atan(d.x, d.z) - where), cos(atan(d.x, d.z) - where)), up) / big;
    if (abs(w.x) < 0.35 && up < 0.8) { vec3 way = vec3(sin(where) * 0.96, 0.28, cos(where) * 0.96); float shy = smoothstep(0.955, 0.86, dot(gaze, way)); vec2 it = wader(w, now + where * 9.0); c = mix(c, mix(c * 0.42, vec3(0.045, 0.036, 0.066), 0.7), smoothstep(0.003, -0.002, it.x) * shy * smoothstep(0.02, 0.20, up + 0.02)); c = mix(c, vec3(0.95, 0.86, 0.62), smoothstep(0.0012, -0.0008, it.y) * shy); }
  }
  float far = 0.026 + 0.095 * ridge(turn, 19.0, 3.0), mid = 0.010 + 0.060 * ridge(turn, 27.0, 11.0), near = -0.004 + 0.034 * ridge(turn, 41.0, 23.0);
  c = mix(c, mix(milk, vec3(0.085, 0.072, 0.115), 0.50), step(up, far)); c = mix(c, mix(milk, vec3(0.060, 0.050, 0.082), 0.55), step(up, mid)); c = mix(c, mix(milk, vec3(0.045, 0.036, 0.062), 0.45), step(up, near));
  return mix(c, milk, smoothstep(0.055, -0.01, up) * 0.85);
}
/** Fog. Things go into it in steps, like cut paper; it lies deepest on the ground, and does not lie still. */
vec3 distant(vec3 c, vec3 way, float d, vec3 place) {
  float f = 1.0 - exp(-max(d - 14.0, 0.0) * 0.0145); f = mix(f, floor(f * 7.0 + 0.5) / 7.0, 0.45);
  vec2 at = (place.xz + place.y * 0.6) * 0.055; float bank = lump(at + vec2(now * 0.045, now * 0.02)) * 0.65 + lump(at * 2.7 - vec2(now * 0.06, 0.0)) * 0.35;
  float low = smoothstep(2.9, 0.0, place.y) * smoothstep(5.0, 30.0, d) * (0.28 + 0.85 * smoothstep(0.30, 0.72, bank)); low = mix(low, floor(low * 5.0 + 0.5) / 5.0, 0.4);
  return mix(c, hazeAt(way) * (1.0 + 0.10 * low), min(max(f, low * 0.86), 0.92));
}`
/** Light arrives as its root, as a share of LIGHT_MOST (packages/superfamous/shape.ts). */
const LIGHT_GLSL = /* glsl */ `
vec3 unpack(vec3 l) { return l * l * 6.0; }
/** Paint in light: three flat tones with torn edges, warm where it is lit and ink where it is not. */
vec3 painted(vec3 paint, vec3 lit, vec3 tile, float near) {
  float most = max(lit.r, max(lit.g, lit.b)), bright = 1.0 - exp(-most * 1.25), torn = (tile.b - 0.5) * 0.30 * near;
  float value = 0.115 + 0.30 * smoothstep(0.20, 0.27, bright + torn) + 0.36 * smoothstep(0.44, 0.52, bright + torn) + 0.42 * smoothstep(0.70, 0.80, bright + torn);
  value = mix(value, 0.10 + bright * 1.12, 0.36);
  vec3 hue = lit / (most + 1e-4); hue = mix(vec3(dot(hue, vec3(0.333))), hue, 0.86);
  vec3 c = paint * mix(vec3(1.0), hue, 0.72) * value * 1.22;
  // Where it is dark the pen has been busy.
  float stroke = smoothstep(0.02, 0.10, smoothstep(0.46, 0.08, bright) * 0.92 - tile.b) * near;
  c = mix(c, INK * (0.75 + paint * 0.35), stroke * 0.86);
  return mix(c, INK, 1.0 - smoothstep(0.03, 0.42, tile.r)) * (0.70 + 0.44 * tile.r);
}`

export const WALL_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position; attribute vec4 color; attribute vec4 lights; attribute vec4 face; attribute vec2 rim;
uniform mat4 viewProjection;
#include<instancesDeclaration>
varying vec3 vPaint; varying vec3 vLight; varying vec2 vOn; varying vec2 vRim; varying float vLook; varying float vSeed; varying float vDeep; varying vec3 vAt;
void main() {
#include<instancesVertex>
  vAt = (finalWorld * vec4(position, 1.0)).xyz; vPaint = color.rgb; vLight = lights.rgb; vOn = face.xy; vRim = rim; vLook = face.z; vSeed = face.w;
  gl_Position = viewProjection * finalWorld * vec4(position, 1.0); vDeep = gl_Position.w;
}`
export const WALL_FRAGMENT = /* glsl */ `
precision highp float; precision highp sampler2DArray;
varying vec3 vPaint; varying vec3 vLight; varying vec2 vOn; varying vec2 vRim; varying float vLook; varying float vSeed; varying float vDeep; varying vec3 vAt;
uniform sampler2DArray tiles; uniform float drawn; uniform vec3 eye; uniform float flash;
${NIGHT_GLSL}${LIGHT_GLSL}
void main() {
  float look = floor(vLook + 0.5), seed = floor(vSeed + 0.5);
  vec2 px = fwidth(vOn) + 1e-5; vec3 way = vAt - eye;
  float ink = 0.0;
  if (vRim.x > 0.0) {
    float least = min(vRim.x, vRim.y), pen = clamp(0.035 * least, 0.004, 0.045);
    vec2 wide = max(vec2(pen), px * 0.75), in_ = min(vOn, vRim - vOn), line = 1.0 - smoothstep(wide, wide + px, in_);
    ink = max(line.x * smoothstep(4.0, 12.0, vRim.x / px.x), line.y * smoothstep(4.0, 12.0, vRim.y / px.y)) * smoothstep(75.0, 35.0, vDeep);
  } else if (abs(look - 5.0) > 0.5) {
    vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt)) + 1e-9);
    ink = smoothstep(0.30, 0.17, abs(dot(n, normalize(way)))) * smoothstep(60.0, 25.0, vDeep);
  }
  if (abs(look - 4.0) < 0.5) { vec3 c = mix(vPaint * 1.16, INK, ink * 0.8); gl_FragColor = vec4(mix(c, distant(c, way, vDeep, vAt), 0.5) + flash, 1.0); return; }
  float span = look < 0.5 ? 2.6 : look < 1.5 ? 2.4 : look < 2.5 ? 2.6 : look < 3.5 ? 4.0 : look < 5.5 ? 7.0 : look < 6.5 ? 2.2 : 1.8;
  float near = smoothstep(80.0, 22.0, vDeep);
  vec3 tile = vec3(0.86, 0.0, 0.5);
  // Boards run the long way of whatever they are nailed to.
  vec2 on = look > 0.5 && look < 1.5 && vRim.y > vRim.x * 1.6 ? vOn.yx : vOn;
  if (drawn > 0.5 && vDeep < 110.0) { vec2 ox = dFdx(on) / span, oy = dFdy(on) / span; tile = mix(tile, textureGrad(tiles, vec3(on / span + vec2(seed * 0.37, seed * 0.61), look), ox, oy).rgb, near); }
  vec3 c = painted(vPaint, unpack(vLight), tile, near);
  c = mix(c, INK, ink * 0.94);
  gl_FragColor = vec4(distant(c, way, vDeep, vAt) + flash * vec3(1.0, 0.9, 0.7), 1.0);
}`

export const GROUND_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position; attribute vec4 lights;
uniform mat4 world; uniform mat4 viewProjection;
varying vec3 vLight; varying vec3 vOn; varying vec3 vAt; varying float vDeep;
void main() { vLight = lights.rgb; vOn = position; vAt = (world * vec4(position, 1.0)).xyz; gl_Position = viewProjection * vec4(vAt, 1.0); vDeep = gl_Position.w; }`
/** Dead ground: ash over clay, cracked where water was, and trodden to mud in the street. `lit` says whether Blender's light picture is there, how many metres it spans and what its numbers mean. */
export const GROUND_FRAGMENT = /* glsl */ `
precision highp float; precision highp sampler2DArray;
varying vec3 vLight; varying vec3 vOn; varying vec3 vAt; varying float vDeep;
uniform sampler2D light; uniform sampler2DArray tiles; uniform float drawn; uniform vec4 lit; uniform vec3 eye;
${NIGHT_GLSL}${LIGHT_GLSL}
void main() {
  vec3 on = unpack(vLight), way = vAt - eye; vec2 p = vOn.xz;
  if (lit.x > 0.5) { vec2 at = (p - lit.yz) / lit.w + 0.5; vec3 baked = texture2D(light, at).rgb * 1.6; on = mix(on, baked * baked, smoothstep(0.5, 0.44, max(abs(at.x - 0.5), abs(at.y - 0.5)))); }
  float near = smoothstep(70.0, 16.0, vDeep);
  // Cracked, where there was water once; and two ruts, where there was somewhere to go.
  vec2 bent = p + 1.4 * vec2(lump(p * 0.7), lump(p * 0.7 + 31.0)); vec2 px = fwidth(p) * 1.2 + 1e-4;
  float web = min(abs(lump(bent * 0.85) - 0.5) / 0.85, abs(lump(bent * 1.9 + 17.0) - 0.5) / 1.5), thin = 0.014 + 0.018 * lump(p * 0.4), dry = smoothstep(0.40, 0.58, lump(p * 0.09 + 3.0));
  float crack = (1.0 - smoothstep(thin, thin + 0.012 + max(px.x, px.y) * 0.8, web)) * dry * near;
  float rut = abs(abs(p.x + 0.22 * sin(p.y * 0.21)) - 0.86), worn = (1.0 - smoothstep(0.10, 0.17, rut + 0.05 * lump(p * 3.0))) * smoothstep(-44.0, -38.0, p.y) * smoothstep(40.0, 34.0, p.y) * near;
  vec3 tile = vec3(0.86, 0.0, 0.5);
  if (drawn > 0.5 && vDeep < 70.0) { vec2 ox = dFdx(p) / 5.4, oy = dFdy(p) / 5.4; tile = mix(tile, textureGrad(tiles, vec3(p / 5.4, 0.0), ox, oy).rgb, near * 0.8); }
  vec3 paint = mix(vec3(0.40, 0.355, 0.345), vec3(0.56, 0.505, 0.465), smoothstep(0.32, 0.68, lump(p * 0.07 + 9.0)));
  // The street has been walked on; the rest has not.
  paint = mix(paint, vec3(0.335, 0.295, 0.300), smoothstep(7.4, 5.2, abs(p.x)) * smoothstep(-52.0, -44.0, p.y) * smoothstep(36.0, 30.0, p.y));
  vec3 c = painted(paint, on, tile, near);
  c = mix(c, INK, max(crack * 0.72, worn * 0.42));
  gl_FragColor = vec4(distant(c, way, vDeep, vAt), 1.0);
}`

/**
 * Dead grain, taller than most who walk through it. `sway` is how far up its stalk a
 * point is, and whose stalk; `parted` where something goes through it: x, z, how wide.
 */
export const GRAIN_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position; attribute vec4 lights; attribute vec2 sway;
uniform mat4 world; uniform mat4 viewProjection; uniform float blow; uniform vec4 parted; uniform vec3 eye;
varying vec3 vLight; varying vec3 vAt; varying float vDeep; varying vec2 vSway;
void main() {
  vec3 at = position; float up = sway.x * sway.x, gust = sin(blow * 1.1 + at.x * 0.21 + at.z * 0.13) * 0.5 + 0.5;
  at.xz += up * (vec2(0.16, 0.05) * gust * gust + 0.035 * vec2(sin(blow * 2.7 + sway.y * 40.0), cos(blow * 2.1 + sway.y * 57.0)));
  vec2 off = at.xz - parted.xy; float far = length(off) + 1e-3; at.xz += off / far * up * 0.75 * smoothstep(parted.z, 0.0, far) * (0.8 + 0.2 * sin(blow * 23.0 + sway.y * 9.0)); at.y -= up * 0.35 * smoothstep(parted.z, 0.0, far);
  // Nobody has a blade of it in their eye.
  vAt = (world * vec4(at, 1.0)).xyz; vec2 near = vAt.xz - eye.xz; vAt.xz += near / (length(near) + 1e-3) * up * 0.9 * smoothstep(1.3, 0.2, length(near)); vAt.y -= up * 0.8 * smoothstep(1.3, 0.2, length(near)); vLight = lights.rgb; vSway = sway; gl_Position = viewProjection * vec4(vAt, 1.0); vDeep = gl_Position.w;
}`
export const GRAIN_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vLight; varying vec3 vAt; varying float vDeep; varying vec2 vSway; uniform vec3 eye;
${NIGHT_GLSL}
void main() {
  vec3 way = vAt - eye, d = normalize(way), lit = vLight * vLight * 6.0; float up = vSway.x, own = fract(vSway.y * 17.31);
  // Black at the foot, and thin enough at the top for the moon to come through.
  float through = pow(max(0.0, dot(d, MOON)), 3.0), tone = smoothstep(0.25, 0.95, up + (own - 0.5) * 0.35);
  vec3 straw = mix(vec3(0.46, 0.40, 0.33), vec3(0.62, 0.57, 0.48), own), c = mix(INK * 1.2, straw * (0.20 + 0.74 * through), tone * tone);
  c += straw * lit * (0.12 + 0.34 * own) * smoothstep(-0.1, 0.7, up);
  gl_FragColor = vec4(distant(c, way, vDeep, vAt), 1.0);
}`

/**
 * Whoever is there and then is not: flat, black, and cut out by hand. `who` is 0 for one
 * that stands, 1 for a shadow with nobody to throw it, and from 2 for a head at a window
 * and whose; `here` how much of it there still is.
 */
export const SHADE_VERTEX = /* glsl */ `
precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 world; uniform mat4 viewProjection; varying vec2 vUV; varying vec3 vAt; varying float vDeep;
void main() { vUV = uv; vAt = (world * vec4(position, 1.0)).xyz; gl_Position = viewProjection * vec4(vAt, 1.0); vDeep = gl_Position.w; }`
export const SHADE_FRAGMENT = /* glsl */ `
precision highp float; varying vec2 vUV; varying vec3 vAt; varying float vDeep; uniform vec3 eye; uniform float who; uniform float here;
${NIGHT_GLSL}
void main() {
  vec2 p = vec2(vUV.x - 0.5, vUV.y); float d, eyes = 1.0;
  if (who < 1.5) {
    // Too tall, too narrow, and its hands come down past its knees. The hem never settles.
    p.x += (lump(vec2(p.y * 5.0, now * 0.5)) - 0.5) * 0.05 * (1.0 - p.y); vec2 q = vec2(abs(p.x), p.y);
    float hem = 0.02 + 0.05 * lump(vec2(p.x * 26.0, now * 0.8)); d = limb(q, vec2(0.0, 0.06), vec2(0.0, 0.70), 0.150, 0.100); d = max(d, hem - p.y);
    d = min(d, limb(q, vec2(0.0, 0.70), vec2(0.0, 0.80), 0.115, 0.075)); d = min(d, limb(p, vec2(0.0, 0.80), vec2(0.025, 0.955), 0.075, 0.008)); d = min(d, limb(q, vec2(0.10, 0.69), vec2(0.185, 0.45), 0.034, 0.022)); d = min(d, limb(q, vec2(0.185, 0.45), vec2(0.165, 0.27), 0.020, 0.010));
    for (int i = 0; i < 3; i++) { float k = float(i) - 1.0; d = min(d, limb(q, vec2(0.165, 0.28), vec2(0.165 + k * 0.030, 0.16 + abs(k) * 0.02), 0.007, 0.001)); }
    eyes = min(length((p - vec2(0.026, 0.785)) * vec2(1.0, 2.2)), length((p - vec2(-0.022, 0.787)) * vec2(1.0, 2.2))) - 0.009;
  } else {
    float kind = floor(who - 1.5), sway = sin(now * 0.4 + kind) * 0.02; p.x = p.x * 0.62 + sway; vec2 q = vec2(abs(p.x), p.y);
    d = limb(q, vec2(0.0, -0.1), vec2(0.26, 0.10), 0.16, 0.10); d = min(d, limb(q, vec2(0.0, -0.1), vec2(0.0, 0.22), 0.30, 0.09)); d = min(d, limb(q, vec2(0.0, 0.1), vec2(0.0, 0.44), 0.10, 0.145));
    // Ears tell who it is: a hare, a jackal, a stag, a pig, somebody in a hat, and one with none at all.
    if (kind < 0.5) d = min(d, limb(q, vec2(0.06, 0.52), vec2(0.13, 0.92), 0.040, 0.012)); else if (kind < 1.5) { d = min(d, limb(q, vec2(0.09, 0.50), vec2(0.16, 0.74), 0.055, 0.004)); d = min(d, limb(p, vec2(0.0, 0.40), vec2(0.22, 0.33), 0.09, 0.035)); }
    else if (kind < 2.5) { d = min(d, limb(q, vec2(0.05, 0.54), vec2(0.24, 0.72), 0.016, 0.010)); d = min(d, limb(q, vec2(0.24, 0.72), vec2(0.27, 0.95), 0.010, 0.002)); d = min(d, limb(q, vec2(0.15, 0.64), vec2(0.13, 0.84), 0.010, 0.002)); } else if (kind < 3.5) d = min(d, limb(q, vec2(0.11, 0.50), vec2(0.19, 0.58), 0.045, 0.015));
    else if (kind < 4.5) { d = min(d, limb(q, vec2(0.0, 0.52), vec2(0.27, 0.51), 0.022, 0.014)); d = min(d, limb(q, vec2(0.0, 0.55), vec2(0.0, 0.68), 0.13, 0.10)); }
  }
  float torn = lump(vUV * vec2(9.0, 17.0) + now * 0.6) * 0.8 + lump(vUV * 43.0) * 0.2;
  if (d > 0.0 || torn > here * 1.25) discard;
  // A shadow is only strokes of the pen.
  if (who > 0.5 && who < 1.5) { if (fract((vAt.x + vAt.z * 0.6) * 5.5) > 0.30 + 0.38 * here) discard; gl_FragColor = vec4(INK * 0.8, 1.0); return; }
  vec3 c = mix(INK * 0.7, INK * 2.0, smoothstep(-0.012, 0.0, d)); if (eyes < 0.0) c = vec3(0.92, 0.88, 0.72);
  gl_FragColor = vec4(who < 0.5 ? mix(c, distant(c, vAt - eye, vDeep, vAt), eyes < 0.0 ? 0.25 : 0.72) : c, 1.0);
}`

export const SKY_VERTEX = /* glsl */ `
precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vWay;
void main() { vWay = position; gl_Position = viewProjection * world * vec4(position, 1.0); }`
export const SKY_FRAGMENT = /* glsl */ `
precision highp float; varying vec3 vWay;
${NIGHT_GLSL}
void main() { gl_FragColor = vec4(skyAt(normalize(vWay)), 1.0); }`

/** Fire as it is drawn in a comic: three flat tongues, one inside another. A card that stands up and turns to face its viewer. */
export const FLAME_VERTEX = /* glsl */ `
precision highp float; attribute vec3 position; attribute vec2 uv;
uniform mat4 viewProjection; uniform vec3 eye;
#include<instancesDeclaration>
varying vec2 vUV; varying float vSeed;
void main() {
#include<instancesVertex>
  vec3 at = finalWorld[3].xyz; float size = length(finalWorld[0].xyz); vec2 to = normalize(eye.xz - at.xz + 1e-4);
  vUV = uv; vSeed = at.x * 3.1 + at.z * 1.7;
  gl_Position = viewProjection * vec4(at + vec3(-to.y, 0.0, to.x) * position.x * size + vec3(0.0, position.y * size * 1.7, 0.0), 1.0);
}`
export const FLAME_FRAGMENT = /* glsl */ `
precision highp float; varying vec2 vUV; varying float vSeed; uniform float now;
float roll(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(roll(i), roll(i + vec2(1.0, 0.0)), f.x), mix(roll(i + vec2(0.0, 1.0)), roll(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  vec2 p = vec2(vUV.x * 2.0 - 1.0, vUV.y); float t = now * 2.6 + vSeed;
  p.x += (lump(vec2(p.y * 3.0 - t, vSeed)) - 0.5) * 0.9 * p.y;
  float lick = lump(vec2(p.x * 3.2 + vSeed, p.y * 2.2 - t * 1.4)), body = (1.0 - p.y) * (0.62 + 0.55 * lick) - abs(p.x) * (0.72 + p.y * 0.8);
  if (body < 0.10) discard;
  vec3 c = body > 0.42 ? vec3(1.0, 0.95, 0.70) : body > 0.27 ? vec3(1.0, 0.74, 0.24) : body > 0.145 ? vec3(0.96, 0.38, 0.10) : vec3(0.16, 0.06, 0.05);
  gl_FragColor = vec4(c, 1.0);
}`

/** Still water: the evening, upside down and darker, in rings. */
export const WATER_FRAGMENT = /* glsl */ `
precision highp float; varying vec3 vAt; varying vec3 vOn; varying vec3 vLight; varying float vDeep; uniform vec3 eye;
${NIGHT_GLSL}
void main() {
  vec3 way = normalize(vAt - eye); float d = length(vOn.xz * vec2(1.0, 1.35) - vec2(2.2, -0.8)), wave = sin(d * 5.2 - now * 1.1), slow = lump(vOn.xz * 0.8 + now * 0.08);
  way.y = abs(way.y) + 0.012 * wave * smoothstep(9.0, 1.0, d); way.x += (slow - 0.5) * 0.08;
  vec3 c = skyAt(normalize(way)) * vec3(0.62, 0.56, 0.66);
  c = mix(c, INK, smoothstep(0.90, 0.97, wave) * smoothstep(8.5, 2.0, d) * 0.55);
  gl_FragColor = vec4(c, 1.0);
}`

/** Boards and paper: what is on the sheet, in the light that falls on that wall. */
export const SIGN_VERTEX = /* glsl */ `
precision highp float; attribute vec3 position; attribute vec2 uv; attribute vec4 lights;
uniform mat4 world; uniform mat4 viewProjection; varying vec2 vUV; varying vec3 vLight; varying vec3 vAt; varying float vDeep;
void main() { vUV = uv; vLight = lights.rgb; vAt = (world * vec4(position, 1.0)).xyz; gl_Position = viewProjection * vec4(vAt, 1.0); vDeep = gl_Position.w; }`
export const SIGN_FRAGMENT = /* glsl */ `
precision highp float; varying vec2 vUV; varying vec3 vLight; varying vec3 vAt; varying float vDeep; uniform sampler2D sheet; uniform vec3 eye;
${NIGHT_GLSL}${LIGHT_GLSL}
void main() {
  vec4 on = texture2D(sheet, vUV); if (on.a < 0.5) discard;
  vec3 lit = unpack(vLight); float most = max(lit.r, max(lit.g, lit.b)); vec3 hue = mix(vec3(1.0), lit / (most + 1e-4), 0.5);
  gl_FragColor = vec4(distant(on.rgb * hue * (0.42 + 0.62 * (1.0 - exp(-most * 1.4))), vAt - eye, vDeep, vAt), 1.0);
}`

/**
 * The tear itself: a hole with ragged, burning edges, and beyond it another place. What
 * is seen there is that place, drawn once into a picture and looked up by the way
 * somebody looks, so that walking past it shows more of it. The picture has half of
 * all the way round, and three quarters of all the way up: nobody looks back through a
 * hole. `ahead` is which way its middle looks, `turn` how far the other place lies
 * turned; `seen` whether the picture has come.
 */
export const RIFT_VERTEX = /* glsl */ `
precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 world; uniform mat4 viewProjection; varying vec2 vUV; varying vec3 vAt;
void main() { vUV = uv * 2.0 - 1.0; vec4 at = world * vec4(position, 1.0); vAt = at.xyz; gl_Position = viewProjection * at; }`
export const RIFT_FRAGMENT = /* glsl */ `
precision highp float; varying vec2 vUV; varying vec3 vAt; uniform vec3 eye; uniform float turn; uniform float side; uniform float seen; uniform float ahead; uniform sampler2D farSide;
${NIGHT_GLSL}
void main() {
  vec2 p = vUV * 1.32; float a = atan(p.y, p.x), r = length(p);
  // Torn, and never the same twice.
  float tooth = lump(vec2(a * 2.6 + 9.0, now * 0.7)) * 0.5 + lump(vec2(a * 7.0 - 4.0, now * 1.9 + 7.0)) * 0.3 + lump(vec2(a * 19.0, now * 4.3)) * 0.2, edge = 0.80 + 0.30 * tooth, in_ = edge - r;
  float bolt = abs(lump(vec2(a * 5.0 + now * 0.9, r * 3.0 - now * 2.0)) - 0.5);
  if (in_ < -0.17 * smoothstep(0.42, 0.66, tooth) - 0.02) discard;
  vec3 rim = side > 0.5 ? vec3(0.78, 1.0, 0.24) : vec3(1.0, 0.62, 0.20), hot = vec3(0.95, 0.80, 1.0);
  if (in_ < 0.0) { gl_FragColor = vec4(mix(INK, vec3(0.62, 0.28, 0.98), step(bolt, 0.10)), 1.0); return; }
  vec3 way = normalize(vAt - eye); float bend = smoothstep(0.30, 0.0, in_);
  // Near the edge the other place is pulled about like cloth.
  way.xz += vec2(-p.y, p.x) * bend * 0.35 * sin(now * 2.2 + a * 3.0); way.y += bend * 0.20 * sin(now * 3.1 + a * 5.0); way = normalize(way);
  float s = sin(turn), c = cos(turn); vec3 d = vec3(c * way.x + s * way.z, way.y, -s * way.x + c * way.z), beyond;
  if (seen > 0.5) { float k = sin(ahead), l = cos(ahead); beyond = texture2D(farSide, vec2(atan(l * d.x - k * d.z, k * d.x + l * d.z) / 3.14159265 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 2.35619449 + 0.5)).rgb; }
  else if (side > 0.5) beyond = d.y > 0.0 ? skyAt(d) : mix(hazeAt(d), vec3(0.13, 0.115, 0.13), smoothstep(0.0, -0.16, d.y));
  else beyond = mix(vec3(0.34, 0.50, 0.10), mix(vec3(0.62, 0.20, 0.52), vec3(0.16, 0.08, 0.26), smoothstep(0.0, 0.5, d.y)), smoothstep(-0.12, 0.10, d.y));
  beyond = mix(beyond, INK, smoothstep(0.93, 0.97, fract(in_ * 9.0 - now * 0.35)) * bend * 0.8);
  vec3 col = in_ < 0.022 ? hot : in_ < 0.050 ? rim : in_ < 0.062 ? INK : beyond;
  if (bolt < 0.018 && in_ < 0.34) col = mix(col, hot, 1.0 - in_ * 2.4);
  gl_FragColor = vec4(col, 1.0);
}`
