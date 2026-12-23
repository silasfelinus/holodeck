// How Zuzu's wasteland is drawn: like the plates of his gamebook. Flat paint, a low
// red sun, shadows that are nearly all ink, and a pen line round every edge. The
// light is worked out beforehand and arrives with each point (packages/wasteland/
// cast.ts, tools/wasteland-set), so nothing is lit live. Only the shaders are here,
// so that a tool can run them without a browser.

/** The evening all the way round, by the way somebody looks: bands of red, a sun, torn cloud and three rows of hills. */
export const EVENING_GLSL = /* glsl */ `
const vec3 INK = vec3(0.070, 0.050, 0.062);
const vec3 SUNWAY = vec3(-0.1942, 0.1563, 0.9684);
float roll(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(roll(i), roll(i + vec2(1.0, 0.0)), f.x), mix(roll(i + vec2(0.0, 1.0)), roll(i + vec2(1.0, 1.0)), f.x), f.y); }
/** What far things sink into: fire toward the sun, plum behind. */
vec3 hazeAt(vec3 d) { float toward = dot(normalize(d.xz + 1e-5), normalize(SUNWAY.xz)); return mix(vec3(0.34, 0.185, 0.205), vec3(0.93, 0.40, 0.155), smoothstep(-0.6, 1.0, toward)); }
/** Hills are cut from paper: flat on top as often as not. Counted round the compass, so that they meet behind. */
float ridge(float turn, float count, float seed) {
  float x = turn * count, a = lump(vec2(mod(floor(x), count) + seed, seed)), b = lump(vec2(mod(floor(x) + 1.0, count) + seed, seed)), f = fract(x);
  float h = mix(a, b, smoothstep(0.38, 0.62, f)), y = turn * count * 7.0;
  return h * h + 0.07 * mix(roll(vec2(mod(floor(y), count * 7.0), seed)), roll(vec2(mod(floor(y) + 1.0, count * 7.0), seed)), fract(y));
}
vec3 skyAt(vec3 d) {
  float up = d.y, toward = max(0.0, dot(d, SUNWAY)), turn = atan(d.x, d.z) / 6.2831853 + 0.5;
  vec3 warm = hazeAt(d), c = mix(warm, vec3(0.70, 0.215, 0.115), smoothstep(0.02, 0.24, up));
  c = mix(c, vec3(0.335, 0.125, 0.135), smoothstep(0.16, 0.48, up)); c = mix(c, vec3(0.120, 0.082, 0.125), smoothstep(0.40, 0.82, up));
  c = mix(c * vec3(0.78, 0.72, 0.86), c, smoothstep(-0.4, 0.6, dot(normalize(d.xz + 1e-5), normalize(SUNWAY.xz))));
  c += vec3(0.42, 0.20, 0.05) * pow(toward, 9.0) * smoothstep(0.6, 0.0, up);
  float sun = distance(d, SUNWAY);
  c = mix(c, vec3(1.0, 0.56, 0.20), smoothstep(0.235, 0.228, sun) * 0.42);
  c = mix(c, mix(vec3(1.0, 0.90, 0.58), vec3(1.0, 0.70, 0.30), smoothstep(0.10, -0.12, d.y - SUNWAY.y)), smoothstep(0.158, 0.153, sun));
  // Cloud, long and torn, black on top and lit from under.
  vec2 at = d.xz / (max(up, 0.0) + 0.16); float cloud = lump(at * vec2(0.55, 2.1) + 7.0) * 0.62 + lump(at * vec2(1.7, 6.3)) * 0.38, bank = smoothstep(0.60, 0.625, cloud) * smoothstep(0.05, 0.14, up) * smoothstep(0.75, 0.42, up), low = lump((at + vec2(0.0, 0.16)) * vec2(0.55, 2.1) + 7.0) * 0.62 + lump((at + vec2(0.0, 0.16)) * vec2(1.7, 6.3)) * 0.38;
  c = mix(c, mix(vec3(0.215, 0.085, 0.095), vec3(0.98, 0.42, 0.16), step(low, 0.60) * (0.25 + 0.75 * toward)), bank * 0.92);
  vec2 cell = floor(d.xz / (up + 0.4) * 90.0); c += vec3(0.9, 0.85, 0.8) * step(0.9965, roll(cell + 3.0)) * smoothstep(0.42, 0.75, up) * (1.0 - bank);
  float far = 0.030 + 0.085 * ridge(turn, 19.0, 3.0), mid = 0.012 + 0.062 * ridge(turn, 27.0, 11.0), near = -0.004 + 0.036 * ridge(turn, 41.0, 23.0);
  c = mix(c, mix(warm, vec3(0.42, 0.16, 0.13), 0.55), step(up, far)); c = mix(c, mix(warm, vec3(0.24, 0.105, 0.105), 0.72), step(up, mid)); c = mix(c, mix(warm, vec3(0.13, 0.068, 0.078), 0.80), step(up, near));
  return c;
}
/** Dust: things go in steps, like cut paper, into the colour behind them. */
vec3 distant(vec3 c, vec3 way, float d) { float f = 1.0 - exp(-max(d - 24.0, 0.0) * 0.0072); f = mix(f, floor(f * 7.0 + 0.5) / 7.0, 0.5); return mix(c, hazeAt(way) * 0.94, min(f, 0.86)); }`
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
${EVENING_GLSL}${LIGHT_GLSL}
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
  if (abs(look - 4.0) < 0.5) { vec3 c = mix(vPaint * 1.16, INK, ink * 0.8); gl_FragColor = vec4(mix(c, distant(c, way, vDeep), 0.5) + flash, 1.0); return; }
  float span = look < 0.5 ? 2.6 : look < 1.5 ? 2.4 : look < 2.5 ? 2.6 : look < 3.5 ? 4.0 : look < 5.5 ? 7.0 : look < 6.5 ? 2.2 : 1.8;
  float near = smoothstep(80.0, 22.0, vDeep);
  vec3 tile = vec3(0.86, 0.0, 0.5);
  // Boards run the long way of whatever they are nailed to.
  vec2 on = look > 0.5 && look < 1.5 && vRim.y > vRim.x * 1.6 ? vOn.yx : vOn;
  if (drawn > 0.5 && vDeep < 110.0) { vec2 ox = dFdx(on) / span, oy = dFdy(on) / span; tile = mix(tile, textureGrad(tiles, vec3(on / span + vec2(seed * 0.37, seed * 0.61), look), ox, oy).rgb, near); }
  vec3 c = painted(vPaint, unpack(vLight), tile, near);
  c = mix(c, INK, ink * 0.94);
  gl_FragColor = vec4(distant(c, way, vDeep) + flash * vec3(1.0, 0.9, 0.7), 1.0);
}`

export const GROUND_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position; attribute vec4 lights;
uniform mat4 world; uniform mat4 viewProjection;
varying vec3 vLight; varying vec3 vOn; varying vec3 vAt; varying float vDeep;
void main() { vLight = lights.rgb; vOn = position; vAt = (world * vec4(position, 1.0)).xyz; gl_Position = viewProjection * vec4(vAt, 1.0); vDeep = gl_Position.w; }`
/** Sand, combed by the wind and cracked where water was. `lit` says whether Blender's light picture is there, how many metres it spans and what its numbers mean. */
export const GROUND_FRAGMENT = /* glsl */ `
precision highp float; precision highp sampler2DArray;
varying vec3 vLight; varying vec3 vOn; varying vec3 vAt; varying float vDeep;
uniform sampler2D light; uniform sampler2DArray tiles; uniform float drawn; uniform vec4 lit; uniform vec3 eye;
${EVENING_GLSL}${LIGHT_GLSL}
void main() {
  vec3 on = unpack(vLight), way = vAt - eye; vec2 p = vOn.xz;
  if (lit.x > 0.5) { vec2 at = (p - lit.yz) / lit.w + 0.5; vec3 baked = texture2D(light, at).rgb * 1.6; on = mix(on, baked * baked, smoothstep(0.5, 0.44, max(abs(at.x - 0.5), abs(at.y - 0.5)))); }
  float near = smoothstep(70.0, 16.0, vDeep);
  // Ripples, across the way the wind goes, and never quite straight.
  float bend = lump(p * 0.11) * 5.0 + lump(p * 0.31) * 1.4, wave = fract((p.y * 0.92 + p.x * 0.38) * 0.62 + bend), swell = lump(p * 0.045 + 3.0);
  float comb = smoothstep(0.075, 0.0, abs(wave - 0.5) - 0.02 * swell) * smoothstep(0.40, 0.62, swell) * near;
  vec3 tile = vec3(0.86, 0.0, 0.5);
  if (drawn > 0.5 && vDeep < 70.0) { vec2 ox = dFdx(p) / 5.4, oy = dFdy(p) / 5.4; tile = mix(tile, textureGrad(tiles, vec3(p / 5.4, 0.0), ox, oy).rgb, near * 0.8); }
  vec3 paint = mix(vec3(0.70, 0.395, 0.235), vec3(0.83, 0.52, 0.31), smoothstep(0.32, 0.68, lump(p * 0.07 + 9.0)));
  // The street has been walked on; the rest has not.
  paint = mix(paint, vec3(0.62, 0.37, 0.245), smoothstep(7.4, 5.2, abs(p.x)) * smoothstep(-52.0, -44.0, p.y) * smoothstep(36.0, 30.0, p.y));
  vec3 c = painted(paint, on, tile, near);
  c = mix(c, INK, comb * 0.42);
  gl_FragColor = vec4(distant(c, way, vDeep), 1.0);
}`

export const SKY_VERTEX = /* glsl */ `
precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vWay;
void main() { vWay = position; gl_Position = viewProjection * world * vec4(position, 1.0); }`
export const SKY_FRAGMENT = /* glsl */ `
precision highp float; varying vec3 vWay;
${EVENING_GLSL}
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
precision highp float; varying vec3 vAt; varying vec3 vOn; varying vec3 vLight; varying float vDeep; uniform vec3 eye; uniform float now;
${EVENING_GLSL}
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
${EVENING_GLSL}${LIGHT_GLSL}
void main() {
  vec4 on = texture2D(sheet, vUV); if (on.a < 0.5) discard;
  vec3 lit = unpack(vLight); float most = max(lit.r, max(lit.g, lit.b)); vec3 hue = mix(vec3(1.0), lit / (most + 1e-4), 0.5);
  gl_FragColor = vec4(distant(on.rgb * hue * (0.42 + 0.62 * (1.0 - exp(-most * 1.4))), vAt - eye, vDeep), 1.0);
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
precision highp float; varying vec2 vUV; varying vec3 vAt; uniform vec3 eye; uniform float now; uniform float turn; uniform float side; uniform float seen; uniform float ahead; uniform sampler2D farSide;
${EVENING_GLSL}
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
  else if (side > 0.5) beyond = d.y > 0.0 ? skyAt(d) : mix(hazeAt(d), vec3(0.50, 0.24, 0.14), smoothstep(0.0, -0.16, d.y));
  else beyond = mix(vec3(0.34, 0.50, 0.10), mix(vec3(0.62, 0.20, 0.52), vec3(0.16, 0.08, 0.26), smoothstep(0.0, 0.5, d.y)), smoothstep(-0.12, 0.10, d.y));
  beyond = mix(beyond, INK, smoothstep(0.93, 0.97, fract(in_ * 9.0 - now * 0.35)) * bend * 0.8);
  vec3 col = in_ < 0.022 ? hot : in_ < 0.050 ? rim : in_ < 0.062 ? INK : beyond;
  if (bolt < 0.018 && in_ < 0.34) col = mix(col, hot, 1.0 - in_ * 2.4);
  gl_FragColor = vec4(col, 1.0);
}`
