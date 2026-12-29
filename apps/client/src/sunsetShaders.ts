// How Nuclear Sunset is drawn (Conductor resonance-worlds t-033): a monster-movie poster from
// 1955 that somebody has walked into. Nothing is lit live. The sun lies on the water and most of
// what is on the beach stands before it, so shadows are violet, never black, with the printer's
// dots still in them; edges burn; and the sky does most of the work, because that is what the
// music plays on. Every colour of it comes from five bands and a sun, which a cabana can change.
import { Constants, ShaderMaterial, Vector3, Vector4 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { BONES } from '../../../packages/sunset/rig.ts'
import { FIRE, RADIO, SEA } from '../../../packages/sunset/plan.ts'
import { LIT } from '../../../packages/sunset/kit.ts'
import { falloutStep } from '../../../packages/sunset/wonders.ts'
import { RIVER_MOUTH_Z } from '../../../packages/sunset/shapes.ts'
import { BREAKERS, BURSTS, BURST_LIFE, KICKS, LAMPS, SHOCKS, SPRAY } from '../../../packages/sunset/hearing.ts'
import type { BeachHearing } from '../../../packages/sunset/hearing.ts'
import type { Light } from '../../../packages/sunset/isotopes.ts'
import { gateWaves } from './abyssShaders'
import { DARK, SHOW, SHOW_UNIFORMS, showOn } from './theatreLight'
import type { ShowLight } from './theatreLight'

const SUN_WIDE = 0.235
const AIR = /* glsl */ `
uniform vec3 bands[5]; uniform vec3 sunTone; uniform vec3 shadeTone;
// The sun's middle, how high over the water; what the rare events do to the sky: x a second sun, y how dim, z green.
uniform vec3 sunAt; uniform vec4 heat; uniform vec4 odd;
uniform vec3 noteTones[12]; uniform vec4 lamps[${LAMPS / 4}];
uniform sampler2D waves; uniform float time; uniform vec3 eye;
float lampOf(int i) { return lamps[i / 4][i % 4]; }
/** The evening that way, without its sun: yellow at the water, red, pink, violet, and green overhead, where the air still has something in it. */
vec3 skyAt(vec3 d) {
  float west = dot(normalize(d.xz + vec2(0.00001, 0.0)), vec2(0.0, 1.0)), up = max(0.0, d.y), h = up + 0.13 * (1.0 - west) * smoothstep(-0.2, 0.4, 1.0 - west);
  vec3 c = mix(bands[0], bands[1], smoothstep(0.0, 0.10, h)); c = mix(c, bands[2], smoothstep(0.07, 0.25, h)); c = mix(c, bands[3], smoothstep(0.20, 0.52, h)); c = mix(c, bands[4], smoothstep(0.46, 0.96, h));
  return c * (0.94 + heat.x) * (1.0 - 0.45 * odd.y);
}
vec2 fromSun(vec3 d) { return d.z > 0.0 ? vec2(d.x - sunAt.x, d.y - sunAt.y) : vec2(9.0); }
vec3 aired(vec3 colour, vec3 p) { vec3 way = p - eye; float far = length(way); vec3 d = way / max(far, 0.001); d.y = max(d.y, 0.0) * 0.6 + 0.02; float glow = exp(-dot(fromSun(d), fromSun(d)) * 9.0); return mix(colour, skyAt(d) * 0.92 + sunTone * glow * 0.3, (1.0 - exp(-max(0.0, far - 16.0) * 0.0062)) * 0.86); }
uniform vec4 lampA; uniform vec4 lampB;
vec3 lampOn(vec4 lamp, vec3 tone, vec3 p, vec3 n) { vec3 to = lamp.xyz - p; float near = dot(to, to); return tone * lamp.w * (0.35 + 0.65 * max(0.0, dot(n, to) / sqrt(near + 0.01))) / (1.0 + near * 0.32); }
const vec3 KEY = vec3(0.0294, 0.2357, 0.9714);
/** What falls on something: x how far it is in the sun, for the printer's dots. */
vec3 lightOn(vec3 p, vec3 n, vec3 v, out float lit) {
  float key = dot(n, KEY), up = n.y * 0.5 + 0.5; lit = smoothstep(-0.28, 0.42, key);
  float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0), back = max(0.0, dot(-v, KEY));
  vec3 light = shadeTone * (0.46 + 0.42 * up) + bands[2] * 0.18 * (1.0 - up) + sunTone * smoothstep(0.02, 0.34, key) * (0.70 + 0.30 * key) + (sunTone * 1.25 + bands[2] * 0.4) * rim * (0.25 + 0.95 * back);
  light *= (1.0 + heat.x * 0.8) * (1.0 - 0.35 * odd.y); light += vec3(0.10, 0.34, 0.12) * odd.z;
  return light + lampOn(lampA, vec3(1.35, 0.66, 0.26), p, n) + lampOn(lampB, vec3(0.55, 1.05, 0.95), p, n);
}
/** The printer's dots, on whichever side of it one looks at; they go before they could shimmer. */
float dots(vec3 p, vec3 n, float fine) { vec3 a = abs(n); vec2 q = a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? p.zy : p.xy; q = mat2(0.866, 0.5, -0.5, 0.866) * q * fine; return length(fract(q) - 0.5); }
vec3 printed(vec3 own, vec3 p, vec3 n, vec3 v, float lit) {
  float far = length(p - eye), fade = smoothstep(11.0, 4.0, far); if (fade < 0.01) return own;
  float r = dots(p, n, 26.0), size = 0.46 * (1.0 - lit); return mix(own, own * vec3(0.74, 0.62, 0.86), smoothstep(size + 0.06, size - 0.06, r) * fade * 0.55 * step(0.03, size));
}
vec3 kept(vec3 c) { return c / max(1.0, max(c.r, max(c.g, c.b)) * 0.97); }`
/** Whose light a glowing point has, and how much of it there is now. */
const GLOWS = /* glsl */ `
vec3 lampLight(vec3 colour, float who, float along) {
  if (who < -0.5) return colour * 0.6;
  int i = int(who + 0.5);
  if (i >= ${LIT.graph}) {
    // Lit from the foot up, as high as its note or its band of the music stands.
    float level = i < ${LIT.bands} ? lampOf(i - ${LIT.graph}) : lampOf(48 + i - ${LIT.bands}); float on = smoothstep(along + 0.02, along + 0.10, level + 0.10); vec3 c = i < ${LIT.bands} ? mix(colour, noteTones[i - ${LIT.graph}], 0.55) : colour; return c * (0.16 + 1.05 * on);
  }
  float on = lampOf(i); if (i < 24) return mix(colour, noteTones[i % 12], 0.62) * (0.30 + 1.15 * on); return colour * on;
}`
const INSTANCES = `#ifdef INSTANCES
attribute vec4 tint;
#endif
#include<instancesDeclaration>`
const PLACED = `#include<instancesVertex>
#ifdef INSTANCES
  vec4 own4 = tint;
#else
  vec4 own4 = vec4(1.0, 1.0, 1.0, -1.0);
#endif`
const BASE = `precision highp float; precision highp int;`

const SOLID_VERTEX = /* glsl */ `${BASE}
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own; attribute vec2 more;
${INSTANCES}
uniform mat4 viewProjection; uniform vec3 home; uniform float wind; uniform float opens; uniform float gardenLight;
${AIR}${GLOWS}
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit; varying float vRough;
void main() {
  ${PLACED}
  vRough = more.x > 0.0 ? 0.0 : more.y; vec3 shape_ = position;
  // An anemone draws its arms in, all but a little of them, until its note is there.
  if (opens > 0.5) { int which = int(own4.a + 0.5); float swell_ = gardenLight * (0.60 + 0.40 * sin(time * 0.55 + float(which) * 0.45)); float open_ = clamp(0.22 + lampOf(which) + swell_, 0.0, 1.0); shape_.xz *= mix(1.0, 0.34 + 0.86 * open_, smoothstep(0.0, 0.3, more.x)); shape_.y *= 0.8 + 0.35 * open_; shape_.xz += vec2(sin(time * 1.4 + more.y), cos(time * 1.2 + more.y * 2.0)) * 0.10 * more.x; }
  vec4 at = finalWorld * vec4(shape_, 1.0); if (opens < 0.5 && more.x > 0.0) { float t = time * 1.15 + more.y * 2.1 + position.x * 0.15; at.xyz += more.x * wind * vec3(sin(t) + 0.4 * sin(t * 2.7), 0.35 * sin(t * 1.9 + 1.0), 0.6 * cos(t * 0.9)); }
  vP = at.xyz - home; vN = normalize(mat3(finalWorld) * normal); vC = vec4(color.rgb * own4.rgb, color.a);
  float who = own.x; if (own4.a > -0.5 && who > -0.5 && who < 11.5) who = mod(who + own4.a, 12.0);
  vLit = lampLight(color.rgb, who, own.y) + color.rgb * gardenLight * (0.10 + 0.48 * vC.a); gl_Position = viewProjection * at;
}`
const SOLID = /* glsl */ `${BASE}
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit; varying float vRough;
${AIR}${SHOW}
uniform float aimed; uniform float monument;
void main() {
  vec3 n = normalize(vN), v = normalize(eye - vP), a = abs(n); vec2 q = a.y > 0.62 ? vP.xz : a.x > a.z ? vP.zy : vP.xy; vec4 grain = texture2D(waves, q * 0.23); vec3 own = vC.rgb * (0.86 + 0.28 * grain.g);
  // Stone: beds of it at a slant, cracks across them, and corners the light catches.
  if (vRough > 0.5) { vec4 big = texture2D(waves, q * vec2(0.055, 0.11) / vRough + 0.2), bed = texture2D(waves, vec2(q.x * 0.03, (q.y + q.x * 0.22) * 0.30) / vRough); n = normalize(n + vec3(big.g - 0.5 + 0.6 * (grain.b - 0.5), 1.1 * (bed.b - 0.5), big.b - 0.5 + 0.6 * (grain.g - 0.5)) * 1.7); own *= 0.70 + 0.62 * smoothstep(0.34, 0.62, bed.g); own *= 1.0 - 0.22 * smoothstep(0.62, 0.98, big.a) * smoothstep(0.35, 0.60, bed.b); }
  float lit; vec3 light = lightOn(vP, n, v, lit);
  vec3 colour = printed(own, vP, n, v, lit) * (light + fromShow(vP, n));
  colour = mix(colour, vLit, clamp(vC.a, 0.0, 1.0)) + vLit * vC.a * 0.22 + vC.rgb * aimed * 0.3;
  // Only the ruins use this material. A slow chromatic light travels up the aerials.
  float climb = smoothstep(vP.y - 1.2, vP.y + 1.2, monument * 22.0);
  colour += mix(vec3(0.16, 0.32, 0.62), vec3(0.5, 0.82, 0.38), smoothstep(0.0, 13.0, vP.y)) * climb * monument * 0.68;
  gl_FragColor = vec4(aired(kept(colour), vP) * houseLights(vP, eye), 1.0);
}`

/** What dances: every point is carried by one bone, or by two that follow each other (packages/sunset/rig.ts). */
/** Long shadows over the sand, since the sun is so low: they take light away and add nothing. */
const SHADE_VERTEX = `precision highp float; attribute vec3 position; attribute vec2 own; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; varying vec3 vP; varying vec2 vU; void main() { vec4 at = world * vec4(position, 1.0); vP = at.xyz - home; vU = own; gl_Position = viewProjection * at; }`
const SHADE = `precision highp float; varying vec3 vP; varying vec2 vU; uniform vec3 eye; uniform sampler2D waves; void main() { float w = texture2D(waves, vP.xz * 0.35).g - 0.5, side = smoothstep(1.0, 0.45 + 0.2 * vU.y, abs(vU.x) + w * 0.35), k = side * smoothstep(0.0, 0.09, vU.y + w * 0.10) * smoothstep(1.0, 0.15, vU.y + w * 0.25) * smoothstep(70.0, 30.0, length(vP - eye)); gl_FragColor = vec4(mix(vec3(1.0), vec3(0.50, 0.40, 0.74), k * 0.86), 1.0); }`

const DANCER_VERTEX = /* glsl */ `${BASE}
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own; attribute vec2 more;
uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform vec4 bones[${BONES * 3}];
${AIR}${GLOWS}
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit;
void main() {
  int i = int(floor(more.x + 0.001)), j = min(i + 1, ${BONES - 1}); float t = clamp(more.x - float(i), 0.0, 1.0);
  vec4 x = mix(bones[i * 3], bones[j * 3], t), y = mix(bones[i * 3 + 1], bones[j * 3 + 1], t), z = mix(bones[i * 3 + 2], bones[j * 3 + 2], t), p = vec4(position, 1.0);
  vec4 at = world * vec4(dot(x, p), dot(y, p), dot(z, p), 1.0); vec3 turned = vec3(dot(x.xyz, normal), dot(y.xyz, normal), dot(z.xyz, normal));
  vP = at.xyz - home; vN = normalize(mat3(world) * turned); vC = color; vLit = lampLight(color.rgb, own.x, own.y); gl_Position = viewProjection * at;
}`
/** Wet skin: as everything else here, and it shines where the sun and the lights catch it. */
const DANCER = /* glsl */ `${BASE}
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit;
${AIR}${SHOW}
uniform float aimed; uniform float wet; uniform float size;
void main() {
  vec3 n = normalize(vN), v = normalize(eye - vP); float lit; vec3 light = lightOn(vP, n, v, lit), r = reflect(-v, n); float turned = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.5);
  vec3 own = vC.rgb; float far = length(vP - eye), d = dots(vP, n, 26.0 / size), s = 0.46 * (1.0 - lit); own = mix(own, own * vec3(0.80, 0.68, 0.92), smoothstep(s + 0.06, s - 0.06, d) * 0.55 * step(0.03, s) * smoothstep(13.0 * size, 5.0 * size, far));
  vec3 colour = own * (light * 1.16 + fromShow(vP, n)); colour = max(vec3(0.0), mix(vec3(dot(colour, vec3(0.30, 0.59, 0.11))), colour, 1.30)); colour += (skyAt(vec3(r.x, abs(r.y), r.z)) * turned * 0.45 + sunTone * pow(max(0.0, dot(r, KEY)), 26.0) * 0.9) * wet;
  colour = mix(colour, vLit, clamp(vC.a, 0.0, 1.0)) + vLit * vC.a * 0.22 + own * aimed * 0.3;
  gl_FragColor = vec4(aired(kept(colour), vP) * houseLights(vP, eye), 1.0);
}`

const SAND = /* glsl */ `${BASE}
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit;
${AIR}${SHOW}
uniform vec2 kicks[${KICKS}]; uniform vec4 glass; uniform float swash; uniform vec3 songTone; uniform float fine;
void main() {
  vec2 p = vP.xz; float far = length(vP - eye); vec3 v = normalize(eye - vP), n = normalize(vN);
  float a = texture2D(waves, p * 0.19).g, b = texture2D(waves, vec2(p.x * 0.30 + a * 0.10, p.y * 0.95)).b, near = smoothstep(26.0, 5.0, far); float comb = sin(p.y * 17.0 + a * 9.0 + sin(p.x * 0.9) * 1.6) * smoothstep(12.0, 3.0, far); n = normalize(n + vec3((a - 0.5) * 0.45, 0.0, (b - 0.5) * 0.55 + comb * 0.10) * near + vec3(0.0, 0.0, (texture2D(waves, p * 0.035).g - 0.5) * 0.7));
  float lit; vec3 light = lightOn(vP, n, v, lit); vec3 own = vC.rgb * (0.66 + 0.30 * a + 0.30 * smoothstep(0.28, 0.66, b) * near + 0.18 * (1.0 - near)), colour = own * mix(vec3(0.86, 0.72, 0.94), vec3(1.0), smoothstep(0.30, 0.62, b + 0.25 * (dots(vP, vec3(0.0, 1.0, 0.0), 26.0) - 0.35) * smoothstep(9.0, 3.0, far))) * (light * 0.94 + fromShow(vP, n)), shine = vec3(0.0);
  // Where the test shots went off the sand is glass, and it has kept some of the light.
  float seam = texture2D(waves, p * 0.055 + 0.13).a, where_ = smoothstep(0.50, 0.66, texture2D(waves, p * 0.017 + 0.4).b), vein = smoothstep(0.62, 0.95, seam) * where_; vec3 green = mix(vec3(0.42, 1.0, 0.30), songTone, 0.45);
  colour = mix(colour, vec3(0.16, 0.42, 0.26), vein * 0.5 * smoothstep(40.0, 14.0, far)); shine += green * vein * (0.10 + 1.0 * glass.x) * smoothstep(46.0, 10.0, far);
  // Grains that glitter, other ones each time.
  if (far < 14.0 * fine) { vec2 g = p * 15.0, cell = floor(g); float k = fract(sin(dot(cell, vec2(269.5, 183.3))) * 43758.5453), on = step(0.93, fract(k * 7.0 + floor(time * 5.0) * 0.377)); int which = int(k * 11.99); shine += mix(noteTones[which], vec3(1.0, 0.95, 0.8), 0.35) * on * smoothstep(0.34, 0.0, length(fract(g) - 0.5)) * (0.10 + glass.y * 1.5) * smoothstep(14.0, 3.0, far); }
  // A kick runs out from the radio, over the beach and into the sea.
  float r = length(p - vec2(${RADIO.at[0].toFixed(2)}, ${RADIO.at[2].toFixed(2)})), w = texture2D(waves, p * 0.13).g; for (int i = 0; i < ${KICKS}; i++) { float off = r - kicks[i].x + (w - 0.5) * 0.9, rim = exp(-off * off * 3.4), wake = smoothstep(-4.6, 0.0, off) * step(off, 0.0); shine += (songTone * 0.72 + vec3(0.30, 0.16, 0.08)) * (rim * 0.95 + wake * 0.16) * kicks[i].y; }
  // Wet sand is a mirror: the sky lies in it, and the last wave's lace is drying.
  float edge = 17.6 - swash * 3.4 + 0.9 * sin(p.x * 0.31) + 0.5 * sin(p.x * 0.83 + 2.0) + (a - 0.5) * 1.4, wetness = smoothstep(edge - 4.6, edge - 0.6, p.y);
  if (wetness > 0.01) { vec3 d = reflect(-v, normalize(vec3((a - 0.5) * 0.10, 1.0, (b - 0.5) * 0.12))); d.y = abs(d.y); vec2 s = fromSun(d); vec3 sky = skyAt(d) + sunTone * (exp(-dot(s, s) * 22.0) * 0.9); int lane = int(clamp((d.x + 0.9) / 1.8, 0.0, 0.999) * 12.0); sky += noteTones[lane] * lampOf(lane) * 0.35 * smoothstep(0.5, 0.1, d.y); colour = mix(colour, sky * 0.92, wetness * (0.42 + 0.38 * pow(1.0 - max(0.0, v.y), 2.0))); }
  float lace = smoothstep(0.55, 0.8, texture2D(waves, p * 0.24 + 0.30 * vec2(a, b)).a) * smoothstep(edge - 2.6, edge - 0.2, p.y); colour = mix(colour, vec3(1.0, 0.86, 0.82), lace * 0.30);
  gl_FragColor = vec4(aired(kept(colour + shine), vP) * houseLights(vP, eye), 1.0);
}`

const SEA_VERTEX = /* glsl */ `${BASE}
attribute vec3 position; attribute vec2 more; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform float swell; uniform float swash; uniform vec4 breakers[${BREAKERS}];
varying vec3 vP; varying vec3 vN; varying vec4 vW;
/** Swell, and the waves on their way in. y: how much of the height is a breaker's; z: how far it has toppled. */
vec3 heave(vec2 p, float free) {
  float far = smoothstep(260.0, 60.0, p.y), h = free * (0.30 + 0.95 * swell) * far * (0.40 * sin(p.y * 0.21 + time * 0.80 + 1.2 * sin(p.x * 0.035)) + 0.20 * sin(p.y * 0.47 + p.x * 0.13 + time * 1.25) + 0.14 * sin(p.x * 0.31 - p.y * 0.17 + time * 0.95)), k = 0.0, over = 0.0;
  for (int i = 0; i < ${BREAKERS}; i++) { vec4 b = breakers[i]; float line_ = b.x + 1.5 * sin(p.x * 0.055 + b.w) + 0.6 * sin(p.x * 0.17 + b.w * 2.0), d = p.y - line_, side = d < 0.0 ? 0.85 : 2.3, one = exp(-d * d / (side * side)) * (0.75 + 0.25 * sin(p.x * 0.09 + b.w * 3.0)); h += b.y * one; k = max(k, one * min(1.0, b.y)); over = max(over, one * b.z); }
  // Keep the shared river/ocean edge fixed; waves regain their full motion just offshore.
  float seam = smoothstep(${RIVER_MOUTH_Z.toFixed(1)}, ${(RIVER_MOUTH_Z + 2).toFixed(1)}, p.y);
  return vec3((h + swash * 0.115 * (1.0 - free)) * seam, k * seam, over * seam);
}
void main() {
  vec3 p = position; vec3 w = vec3(0.0); vec3 n = vec3(0.0, 1.0, 0.0);
  if (more.y < 0.5) { w = heave(p.xz, more.x); float e = 0.35, hx = heave(p.xz + vec2(e, 0.0), more.x).x, hz = heave(p.xz + vec2(0.0, e), more.x).x; n = normalize(vec3(w.x - hx, e, w.x - hz)); p.y += w.x; p.z -= w.z * 0.7; }
  vec4 at = world * vec4(p, 1.0); vP = at.xyz - home; vN = n; vW = vec4(w, more.y); gl_Position = viewProjection * at;
}`
const SEA_LOOK = /* glsl */ `${BASE}
varying vec3 vP; varying vec3 vN; varying vec4 vW;
${AIR}${SHOW}
uniform vec3 songTone; uniform float glitter; uniform float swash; uniform vec4 seaRing;
void main() {
  vec2 p = vP.xz; float far = length(vP - eye), river = vW.w, slow = time * 0.022; vec3 v = normalize(eye - vP);
  vec4 one = texture2D(waves, vec2(p.x * 0.050, p.y * 0.085) + vec2(slow * 0.6, slow)), two = texture2D(waves, vec2(p.x * 0.17, p.y * 0.29) - vec2(slow * 1.1, slow * 1.7)); float fine = smoothstep(160.0, 12.0, far);
  vec3 n = normalize(vN + vec3((one.g - 0.5) * 0.9 + (two.g - 0.5) * 0.55 * fine, 0.0, (one.b - 0.5) * 0.9 + (two.b - 0.5) * 0.55 * fine) * 0.55), d = reflect(-v, n); d.y = abs(d.y) + 0.01;
  float turned = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0), high = vW.x; vec2 s = fromSun(normalize(d)); int lane = int(clamp((d.x + 0.8) / 1.6, 0.0, 0.999) * 12.0); float sung = lampOf(lane);
  vec3 deep = mix(vec3(0.03, 0.26, 0.34), vec3(0.06, 0.44, 0.44), smoothstep(60.0, 22.0, p.y)) + songTone * 0.07, colour = mix(deep, skyAt(d), 0.30 + 0.62 * turned);
  // The sun on the water: a road of it, in pieces, wider when it is loud; and in it, piece by piece, the colours of the chord.
  float road = exp(-s.x * s.x * (26.0 - 14.0 * glitter)) * smoothstep(0.75, 0.0, abs(s.y)), chip = smoothstep(0.60 - 0.16 * glitter, 0.70, 0.5 * one.b + 0.5 * two.g + 0.06 * sin(time * 2.0 + p.x)); colour += (sunTone * 1.15 + vec3(0.25, 0.16, 0.05)) * road * (0.22 + 1.1 * chip);
  // Liquid mercury catches the low sunset in silvery, coloured seams rather than a new light or playback pass.
  float mercury = smoothstep(0.36, 0.68, one.g * 0.62 + two.b * 0.38);
  vec3 metal = mix(vec3(0.46, 0.57, 0.66), sunTone, 0.28 + 0.18 * glitter);
  colour = mix(colour, metal + skyAt(d) * 0.35, mercury * (0.15 + 0.30 * turned) * (1.0 - river));
  float wide = exp(-s.x * s.x * 2.2) * smoothstep(0.9, 0.05, abs(s.y)); colour += noteTones[lane] * sung * wide * (0.12 + 0.95 * chip);
  // The sun comes through a wave that stands up, and what is in the water shines green in it.
  float through_ = smoothstep(0.25, 1.15, high) * max(0.0, dot(-v, KEY)); colour += (vec3(0.16, 0.95, 0.52) * 0.75 + songTone * 0.35) * through_ * (0.55 + 0.6 * one.g) * (0.6 + 0.6 * vW.y);
  float ring = length(p - seaRing.xy) - seaRing.z; colour += (songTone * 0.8 + vec3(0.1, 0.4, 0.2)) * exp(-ring * ring * 0.35) * seaRing.w;
  // Foam: on the lip, down its face, in lace behind it, and at the edge of the sand.
  float depth = vP.y + 0.034 * max(0.0, p.y - 12.0) + 0.10 * max(0.0, p.y - 21.0), lace = smoothstep(0.42, 0.80, texture2D(waves, p * 0.21 + vec2(0.0, slow * 2.0) + 0.22 * vec2(one.g, one.b)).a + 0.25 * two.g);
  float foam = vW.z * (0.45 + 0.9 * two.b) + smoothstep(0.55, 0.95, vW.y) * 0.5 * two.g + (1.0 - river) * smoothstep(0.085, 0.0, depth + (two.g - 0.5) * 0.05) * 0.9 + (1.0 - river) * lace * smoothstep(0.75, 0.05, depth) * 0.55 + lace * smoothstep(0.1, 0.5, vW.z) * 0.6;
  colour = mix(colour, vec3(1.0, 0.84, 0.80) * (0.72 + 0.34 * two.g) + bands[2] * 0.10, clamp(foam, 0.0, 0.92)); colour += fromShow(vP, n) * 0.35;
  // Far out it is all one light.
  vec3 way = normalize(vP - eye); colour = mix(colour, skyAt(vec3(way.x, 0.012, way.z)) * 0.80 + sunTone * exp(-dot(fromSun(way), fromSun(way)) * 9.0) * 0.4, 0.72 * (1.0 - exp(-max(0.0, far - 60.0) * 0.0048)));
  gl_FragColor = vec4(kept(colour) * houseLights(vP, eye), 1.0);
}`

const DOME_VERTEX = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; varying vec3 vP; void main() { vec4 at = world * vec4(position, 1.0); vP = at.xyz - home; gl_Position = viewProjection * at; }`
const DOME = /* glsl */ `${BASE}
varying vec3 vP;
${AIR}${SHOW}
uniform vec2 shocks[${SHOCKS}]; uniform vec4 bolt; uniform vec4 plume; uniform vec4 veil; uniform vec3 songTone; uniform vec4 beatIn; uniform vec4 visitor; uniform vec4 spectacle; uniform vec4 finale;
float puff(vec2 p, vec2 at, vec2 size) { return length((p - at) / size); }
/** A cloud that nobody ordered: how far inside it, and how it is lit. \`g\` is how far it has gone up. */
vec2 mushroom(vec2 p, float g, float w) {
  float neck = 0.030 + 0.016 * sin(p.y * 40.0 - time * 1.4) * g + 0.035 * smoothstep(0.06, 0.0, p.y), top = 0.10 + 0.24 * g, cap = puff(p + (w - 0.5) * 0.028, vec2(0.0, top), vec2(0.105 + 0.075 * g, 0.052 + 0.045 * g)), skirt = puff(p + (w - 0.5) * 0.02, vec2(0.0, top * 0.62), vec2(0.075, 0.014)), stem = p.y < top ? abs(p.x) / (neck * (0.8 + 0.5 * w)) : 9.0, base = puff(p + (w - 0.5) * 0.02, vec2(0.0, 0.012), vec2(0.15 * g + 0.04, 0.026));
  float in_ = min(min(cap, skirt), min(stem, base)); return vec2(smoothstep(1.06, 0.97, in_), cap < 1.0 ? 1.0 - cap + (p.y - top) * 3.0 : 0.3 * (1.0 - min(1.0, in_)));
}
void main() {
  vec3 d = normalize(vP - eye); float up = d.y, west = d.z; vec3 colour = skyAt(d); vec2 s = fromSun(d); float r = length(s), a = atan(s.x, s.y);
  float az = atan(d.x, d.z);
  // Stars, where it is dark enough for them.
  float night = smoothstep(0.35, 0.9, up + 0.55 * max(0.0, -west)); if (night > 0.02) { vec2 g = vec2(az * 25.7831 + 81.0, up * 34.0), cell = floor(g); cell.x = mod(cell.x, 162.0); float k = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453); vec2 q = fract(g) - 0.5 - 0.6 * (vec2(fract(k * 91.0), fract(k * 47.0)) - 0.5); colour += vec3(0.8, 1.0, 0.85) * step(0.80, k) * smoothstep(0.075, 0.0, length(q)) * night * (0.45 + 0.4 * sin(time * (1.0 + 3.0 * fract(k * 13.0)) + k * 40.0) + veil.z); }
  vec4 high = texture2D(waves, vec2(az * 0.47746 + time * 0.0018, up * 1.5 - 0.1 * time * 0.02)), low = texture2D(waves, vec2(az * 0.63662 - time * 0.0026, up * 3.4 + 0.3));
  if (west > -0.1 && r < 1.9) {
    // The sun itself: old gold above, hot pink below, and slits that go down through it in time.
    float disc = smoothstep(${SUN_WIDE.toFixed(3)} + 0.0035, ${SUN_WIDE.toFixed(3)} - 0.0035, r), y = s.y / ${SUN_WIDE.toFixed(3)}, cut = fract((y + beatIn.x) * 4.0), slit = smoothstep(0.0, 0.05, cut - 0.10 - 0.42 * smoothstep(0.35, -0.8, y)) * smoothstep(1.0, 0.95, cut);
    slit = mix(1.0, slit, smoothstep(0.42, 0.20, y)); vec3 face = mix(bands[2] * 1.15 + vec3(0.12, 0.04, 0.0), sunTone * 1.05 + vec3(0.12, 0.18, 0.06), smoothstep(-0.65, 0.75, y)); face = mix(face, vec3(1.0, 1.0, 0.86), 0.30 * smoothstep(0.2, 1.0, y) + 0.20 * beatIn.y);
    // The old warning, three blades and a dot, comes up in it when a rise is at its height.
    float rr = r / ${SUN_WIDE.toFixed(3)}, t = a + beatIn.z, blade = step(0.0, cos(t * 3.0)) * smoothstep(0.28, 0.30, rr) * smoothstep(0.80, 0.78, rr) + smoothstep(0.19, 0.17, rr); face = mix(face, bands[3] * 0.8, blade * beatIn.w);
    float halo = exp(-max(0.0, r - ${SUN_WIDE.toFixed(3)}) * 7.5); colour += (sunTone * 0.62 + bands[1] * 0.25) * halo * (0.55 + 0.5 * beatIn.y);
    // Twelve tongues of fire round it, one for every note, as long as the note is strong.
    float turn = (a / 6.2831853 + 0.5) * 12.0, i = floor(turn), f = fract(turn); int na = int(mod(i, 12.0)), nb = int(mod(i + 1.0, 12.0)); float la = lampOf(na), lb = lampOf(nb), k = smoothstep(0.0, 1.0, f), level = mix(la, lb, k), lick = texture2D(waves, vec2(a * 0.95, r * 1.3 - time * 0.11)).g;
    float reach = ${SUN_WIDE.toFixed(3)} * (0.10 + 1.55 * level * (0.45 + 0.55 * abs(cos(f * 3.14159)))) * (0.45 + 1.15 * lick), tongue = smoothstep(reach, reach * 0.15, r - ${SUN_WIDE.toFixed(3)}) * smoothstep(-0.006, 0.004, r - ${SUN_WIDE.toFixed(3)}); vec3 fire = mix(noteTones[na], noteTones[nb], k); colour = mix(colour, mix(fire * 1.15, sunTone * 1.2, 0.35 * smoothstep(reach * 0.5, 0.0, r - ${SUN_WIDE.toFixed(3)})), tongue * smoothstep(0.02, 0.45, level));
    colour = mix(colour, face, disc * mix(0.55, 1.0, slit));
    // Rings of pressure from every kick: they light what cloud they cross.
    for (int j = 0; j < ${SHOCKS}; j++) { float off = r - shocks[j].x, ring = exp(-off * off * 900.0) + 0.35 * exp(-off * off * 90.0) * step(off, 0.0); colour += (sunTone * 0.6 + songTone * 0.55) * ring * shocks[j].y * (0.35 + 0.9 * high.g); }
  }
  // Long banks of cloud, lit from underneath, each stretch of them by a note of its own.
  if (up > 0.0) {
    float bank = 0.55 * low.g + 0.45 * high.b, cover = smoothstep(0.50 - 0.04 * heat.y, 0.60, bank) * smoothstep(0.02, 0.10, up) * smoothstep(0.78, 0.30, up) * (west > 0.0 ? 0.42 + 0.58 * smoothstep(0.16, 0.40, r) : 1.0), lower = texture2D(waves, vec2(az * 0.63662 - time * 0.0026, up * 3.4 + 0.24)).g; float under = clamp((low.g - lower) * 5.0 + 0.45, 0.0, 1.0), n = clamp((az + 1.6) / 3.2, 0.0, 0.999) * 12.0; int which = int(n), after = int(min(11.0, floor(n) + 1.0)); float sung = mix(lampOf(which), lampOf(after), smoothstep(0.0, 1.0, fract(n)));
    vec3 body = mix(bands[3] * 0.82, bands[2] * 0.95, smoothstep(0.5, 0.05, up)), belly = mix(bands[1] * 1.08, sunTone, 0.55 * exp(-r * 1.2)); belly = mix(belly, mix(noteTones[which], noteTones[after], smoothstep(0.0, 1.0, fract(n))) * 1.15, min(0.80, sung * 0.95)); vec3 cloud = mix(body, belly, smoothstep(0.30, 0.62, under) * (0.70 + 0.30 * smoothstep(-1.0, 0.4, west)) ); colour = mix(colour, cloud, cover * 0.90);
  }
  // What goes up on the horizon while a song is climbing.
  if (plume.x > 0.01 && up < 0.62 && west > 0.0) for (int j = 0; j < 3; j++) { float at = j == 0 ? -0.66 : j == 1 ? 0.60 : 1.02, size = j == 0 ? 1.0 : j == 1 ? 0.74 : 0.56, g = clamp(plume.x * 1.25 - 0.12 * float(j), 0.0, 1.0); vec2 q = vec2(az - at, up) / size; if (g > 0.01 && abs(q.x) < 0.26 && q.y < 0.52) { vec2 m = mushroom(q, g, texture2D(waves, q * 1.5 + vec2(float(j) * 0.3, -time * 0.012)).g); vec3 hot = mix(bands[3] * 0.75, mix(bands[2], sunTone * 1.1, smoothstep(0.10, 0.62, m.y)), smoothstep(-0.10, 0.45, m.y + 0.25 * plume.y)); colour = mix(colour, hot + songTone * 0.25 * plume.y, m.x * smoothstep(0.0, 0.25, g) * 0.94); } }
  // Curtains of what the counters are ticking at: green, with the tune in them.
  if (up > 0.08) { float fold = texture2D(waves, vec2(az * 0.47746 + time * 0.006, 0.17 + time * 0.002)).g, ray = texture2D(waves, vec2(az * 2.54648 + fold * 0.6, 0.63 + time * 0.004)).g, h = up - 0.24 - 0.20 * (fold - 0.5) - 0.20 * veil.y, sheet = smoothstep(0.0, 0.06, h) * exp(-max(0.0, h) * (6.0 - 3.0 * veil.x)) * smoothstep(0.40, 0.66, 0.6 * ray + 0.5 * fold); colour += mix(vec3(0.30, 1.0, 0.42), mix(songTone, bands[2], 0.3), smoothstep(0.0, 0.40, h)) * sheet * veil.x * 0.95; }
  // One crooked line of green for a snare.
  if (bolt.w > 0.01) { float x = az - bolt.x, y = up, path = 0.05 * (texture2D(waves, vec2(bolt.z, y * 1.3)).g - 0.5) * 2.4 + 0.022 * sin(y * 90.0 + bolt.z * 30.0), off = abs(x - path), fork = abs(x + path * 1.6 - (0.42 - y) * 0.22); colour += vec3(0.55, 1.0, 0.45) * (exp(-off * 420.0) + 0.16 * exp(-off * 26.0) + 0.6 * exp(-fork * 500.0) * step(y, 0.30)) * bolt.w * smoothstep(bolt.y, bolt.y - 0.06, y); }
  // Atomic Bloom: a soft twelve-petal corona expands around the sun, tinted by the twelve notes.
  if (spectacle.x > 0.001 && west > 0.0) {
    float phase = (a / 6.2831853 + 0.5) * 12.0, petals = pow(0.5 + 0.5 * cos(6.2831853 * phase), 2.0);
    float radius = 0.30 + spectacle.x * 0.38 + petals * 0.13;
    float off = (r - radius) * 9.0, ring = exp(-off * off) * smoothstep(0.22, 0.30, r);
    int note = int(mod(floor(phase), 12.0));
    colour += mix(vec3(0.62, 0.30, 0.64), noteTones[note], 0.5) * spectacle.x * ring * (0.24 + 0.42 * petals);
  }
  // Migration stays beyond the surf: a mother ray and two smaller silhouettes sweep
  // across the horizon, antialiased and slow enough to read without flicker.
  if (finale.x > 0.001 && west > 0.0 && up < 0.32) for (int j = 0; j < 3; j++) {
    float i = float(j), c = mix(-1.42, 1.47, finale.y) - i * 0.17;
    vec2 q = vec2((az - c) / (0.115 - i * 0.022), (up - 0.14 - 0.024 * sin(time * 0.38 + i)) / (0.042 - i * 0.008));
    if (abs(q.x) < 1.8 && abs(q.y) < 2.0) {
      float wings = abs(q.y + q.x * q.x * 0.49 - 0.23 * sin(time * 0.55 + i)) + 0.38 * q.x * q.x;
      float body = length(q * vec2(2.1, 1.1));
      float tail = max(abs(q.y + 0.77) * 0.72, abs(q.x) * 13.0);
      float ray = min(min(wings, body * 0.74), tail);
      float edge = smoothstep(0.61, 0.49, ray), halo = smoothstep(0.87, 0.53, ray);
      colour = mix(colour, vec3(0.16, 0.26, 0.29), edge * finale.x * 0.85);
      colour += vec3(0.39, 0.72, 0.63) * halo * (1.0 - edge * 0.66) * finale.x * 0.46;
    }
  }
  // Somebody's grandmother, as tall as the weather (the rarest thing here).
  if (visitor.w > 0.005) { vec2 q = vec2(az - visitor.x, up - 0.02) / 0.62; float w = texture2D(waves, q * 0.7).g - 0.5, arm = visitor.y, hem = q.y < 0.40 ? abs(q.x) / (0.30 - 0.36 * q.y + 0.02 * sin(q.x * 40.0)) : 9.0, trunk = puff(q, vec2(0.0, 0.42), vec2(0.17, 0.17)), head = puff(q, vec2(0.01, 0.72), vec2(0.115, 0.125)), bun = puff(q, vec2(-0.02, 0.88), vec2(0.06, 0.055)), ear = min(puff(q, vec2(-0.12, 0.74), vec2(0.05, 0.02)), puff(q, vec2(0.14, 0.74), vec2(0.05, 0.02))); vec2 e = q - vec2(0.15, 0.50); float ang = 1.0 + 0.45 * arm; e = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * e; float limb = max(abs(e.y) / 0.034, abs(e.x - 0.16) / 0.19), hand = puff(e, vec2(0.36, 0.0), vec2(0.055, 0.05)), in_ = min(min(min(hem, trunk), min(head, bun)), min(ear, min(limb, hand))) + w * 0.10, on = smoothstep(1.04, 0.95, in_) * visitor.w; vec3 her = mix(bands[3] * 0.70, bands[2] * 0.75, smoothstep(0.9, 0.0, q.y)) + (sunTone * 0.8) * smoothstep(0.72, 1.0, in_) * 0.8; float spec = min(abs(puff(q, vec2(-0.035, 0.735), vec2(0.038, 0.034)) - 1.0), abs(puff(q, vec2(0.055, 0.735), vec2(0.038, 0.034)) - 1.0)); her = mix(her, sunTone * 1.2, smoothstep(0.22, 0.10, spec)); float smile = abs(length(q - vec2(0.01, 0.70)) - 0.055); her = mix(her, sunTone * 1.1, smoothstep(0.012, 0.004, smile) * step(q.y, 0.672)); float dotted = length(fract(q * 14.0) - 0.5); her = mix(her, her * 1.35 + 0.05, smoothstep(0.30, 0.24, dotted) * step(q.y, 0.52)); colour = mix(colour, her, on * 0.94); }
  // The green flash, and what comes up after it.
  if (odd.x > 0.005) { vec2 q = d.z > 0.0 ? vec2(d.x + 0.62, d.y - 0.36 * odd.x + 0.10) : vec2(9.0); float rr = length(q), glow = exp(-max(0.0, rr - 0.13) * 8.0); colour += vec3(0.30, 1.0, 0.40) * glow * odd.x * 0.55; colour = mix(colour, mix(vec3(0.10, 0.75, 0.42), vec3(0.86, 1.0, 0.55), smoothstep(-0.12, 0.13, q.y)), smoothstep(0.134, 0.128, rr) * odd.x); }
  colour += vec3(0.10, 0.55, 0.20) * odd.z * exp(-max(0.0, up) * 5.0) * smoothstep(-0.5, 1.0, west);
  if (up < 0.0) colour = mix(colour, bands[3] * 0.6, smoothstep(0.0, -0.08, up));
  gl_FragColor = vec4(kept(colour) * houseLights(vP, eye), 1.0);
}`

/** The pictures on the televisions: three channels, and what forty years in the sand have done to the sets. */
const TUBE_VERTEX = /* glsl */ `${BASE}
attribute vec3 position; attribute vec3 normal; attribute vec2 own; attribute vec2 more; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform float snows[12];
varying vec3 vP; varying vec3 vN; varying vec4 vU; varying float vSnow;
void main() { vec4 at = world * vec4(position, 1.0); vP = at.xyz - home; vN = normal; float dial = snows[int(more.y + 0.5)], by = floor(dial * 0.5 + 0.001); vU = vec4(own, mod(more.x + by, 3.0), more.y); vSnow = dial - by * 2.0; gl_Position = viewProjection * at; }`
const TUBE_LOOK = /* glsl */ `${BASE}
varying vec3 vP; varying vec3 vN; varying vec4 vU; varying float vSnow;
${AIR}${SHOW}
uniform sampler2D channelA; uniform sampler2D channelB; uniform sampler2D channelC; uniform vec4 set_; uniform vec3 filmChannels;
void main() {
  vec2 u = vU.xy; float seed = vU.w * 1.7, roll = fract(time * 0.05 + seed), wob = 0.012 * sin(u.y * 9.0 + time * 6.0 + seed) * smoothstep(0.96, 1.0, sin(time * 0.31 + seed)) + 0.05 * vSnow * sin(u.y * 30.0 + time * 40.0); vec2 q = vec2(-u.x + wob, u.y) * 0.5 + 0.5; q.y = fract(q.y + vSnow * 1.7); vec2 e = vec2(0.004 + 0.004 * set_.x, 0.0);
  vec3 c = vU.z < 0.5 || vU.z > 2.5 ? vec3(texture2D(channelA, q + e).r, texture2D(channelA, q).g, texture2D(channelA, q - e).b) : vU.z < 1.5 ? vec3(texture2D(channelB, q + e).r, texture2D(channelB, q).g, texture2D(channelB, q - e).b) : vec3(texture2D(channelC, q + e).r, texture2D(channelC, q).g, texture2D(channelC, q - e).b);
  float hiss = fract(sin(dot(floor(q * vec2(150.0, 110.0)) + floor(time * 14.0), vec2(12.9898, 78.233))) * 43758.5453); c = mix(c, vec3(0.75, 0.85, 0.92) * hiss, clamp(vSnow + 0.05, 0.0, 1.0));
  float film = vU.z < 0.5 || vU.z > 2.5 ? filmChannels.x : vU.z < 1.5 ? filmChannels.y : filmChannels.z;
  // An original station sign-off card, only on idle tubes. No switching or fetching media.
  if (set_.z > 0.001 && film < 0.5) {
    vec2 p = u - vec2(0.0, 0.12); float radius = length(p);
    float grid = smoothstep(0.06, 0.02, abs(fract((u.y + 1.0) * 5.0) - 0.5));
    float lines = smoothstep(0.037, 0.015, abs(radius - 0.51)) + smoothstep(0.023, 0.009, abs(radius - 0.41));
    float mark = smoothstep(0.16, 0.11, radius) + smoothstep(0.29, 0.24, radius) * smoothstep(0.16, 0.19, radius) * smoothstep(0.2, 0.35, cos(atan(p.y, p.x + 0.0001) * 3.0));
    vec3 slate = vec3(0.055, 0.10, 0.075) + vec3(0.50, 0.66, 0.37) * clamp(lines * 0.75 + mark + 0.12 * grid, 0.0, 1.0);
    c = mix(c, slate, set_.z);
  }
  float near = smoothstep(7.0, 2.5, length(vP - eye)); c *= 1.0 - 0.26 * near * (0.5 + 0.5 * sin(q.y * 640.0)); c *= 0.92 + 0.16 * smoothstep(0.10, 0.0, abs(fract(q.y - roll) - 0.5)); c = c * (0.98 + 0.34 * set_.y) + vec3(0.02, 0.045, 0.05); c *= 1.0 - 0.55 * pow(max(abs(u.x), abs(u.y)), 7.0);
  vec3 v = normalize(eye - vP), n = normalize(vN), r = reflect(-v, n); c += skyAt(vec3(r.x, abs(r.y), r.z)) * 0.10 + sunTone * pow(max(0.0, dot(r, KEY)), 30.0) * 0.5;
  gl_FragColor = vec4(kept(c) * houseLights(vP, eye), 1.0);
}`

/** Every small light, and what is only air: \`kind\` says which. */
const MOTE_VERTEX = /* glsl */ `${BASE}
attribute vec3 position; attribute vec4 color; attribute vec2 own; attribute vec4 kind;
uniform mat4 viewProjection; uniform vec3 home; uniform vec3 across; uniform vec3 above; uniform float share; uniform float flakes; uniform float fire; uniform vec4 breakers[${BREAKERS}]; uniform vec4 bursts[${BURSTS}]; uniform vec4 burstTones[${BURSTS}]; uniform vec4 run; uniform vec4 lens; uniform vec4 spectacle; uniform float fallTime;
${AIR}${SHOW}
varying vec2 vUV; varying vec4 vC; varying float vKind;
void main() {
  vec3 at = position, tint = color.rgb; float size = kind.y, light = color.a, seed = kind.w, tall = 1.0;
  if (kind.x < 0.5) {
    // Fallout, and very pretty it is: it comes down slowly, goes with whoever looks, and glitters with everything high.
    vec3 box = vec3(24.0, 9.0, 24.0), mid = vec3(eye.x, 4.3, eye.z); at = position * box + vec3(sin(time * 0.4 + seed * 40.0) * 0.8, -fallTime * (0.16 + 0.22 * fract(seed * 7.0)), cos(time * 0.33 + seed * 31.0) * 0.8); at = mod(at - mid + box * 0.5, box) - box * 0.5; vec3 q = abs(at / box) * 2.0; at += mid; float on = step(0.50, fract(seed * 13.7 + floor(time * 6.0) * 0.317)); int which = int(fract(seed * 91.0) * 11.99); tint = mix(vec3(0.62, 1.0, 0.45), noteTones[which], 0.62 * min(1.0, lampOf(which) * 1.6));
    light *= smoothstep(1.0, 0.7, length(q.xz)) * smoothstep(1.0, 0.85, q.y) * smoothstep(0.6, 1.8, length(at - eye)) * step(seed, share) * (0.22 + 0.14 * sin(time * 2.0 + seed * 90.0) + flakes * on * 1.7 + 0.5 * lampOf(which)); size *= 1.0 + 0.7 * flakes * on;
    // Crystal Rain reshapes the existing budgeted motes; never adds another draw or particle system.
    tint = mix(tint, mix(vec3(0.36, 0.68, 1.0), vec3(0.85, 0.58, 0.96), seed), spectacle.y);
    tall += spectacle.y * 1.9; size *= 1.0 + spectacle.y * 0.4; light += light * spectacle.y * 0.35;
  } else if (kind.x < 1.5) { int which = int(kind.z + 0.5); float on = lampOf(which); light *= on; if (which < 24) tint = noteTones[which % 12]; size *= 0.8 + 0.35 * on; }
  else if (kind.x < 2.5) {
    // Fire: each tongue goes up, thins and is gone; it stands taller the louder it is.
    float t = fract(seed + time * (0.55 + 0.5 * fract(seed * 5.0))), h = t * (0.75 + 1.35 * fire) * (0.6 + 0.8 * fract(seed * 3.0)), a = seed * 40.0, spread = 0.40 * (1.0 - t * 0.8); at = vec3(${FIRE[0].toFixed(2)}, 0.12, ${FIRE[2].toFixed(2)}) + vec3(sin(a) * spread + 0.14 * sin(time * 3.0 + a) * t, h, cos(a) * spread + 0.14 * cos(time * 2.6 + a) * t); light *= smoothstep(0.0, 0.10, t) * (1.0 - t) * (0.55 + 0.6 * fire); size *= (0.50 + 0.65 * (1.0 - t)) * (0.8 + 0.5 * fire); tint = mix(vec3(1.0, 0.78, 0.30), vec3(1.0, 0.26, 0.16), t); tall = 1.7;
  } else if (kind.x < 3.5) {
    // Embers.
    float t = fract(seed * 7.0 + time * 0.16 * (0.6 + seed)); at = vec3(${FIRE[0].toFixed(2)}, 0.5, ${FIRE[2].toFixed(2)}) + vec3(sin(seed * 60.0 + t * 5.0) * (0.3 + 1.6 * t), t * 5.5, cos(seed * 47.0 + t * 4.0) * (0.3 + 1.6 * t)); light *= (1.0 - t) * (0.3 + 1.2 * fire) * (0.6 + 0.4 * sin(time * 9.0 + seed * 70.0));
  } else if (kind.x < 4.5) {
    // Spray off the lip of a wave.
    vec4 b = breakers[int(kind.z + 0.5)]; float t = fract(seed * 11.0 + time * (0.7 + 0.5 * seed)), x = position.x * 74.0, line_ = b.x + 1.5 * sin(x * 0.055 + b.w) + 0.6 * sin(x * 0.17 + b.w * 2.0); at = vec3(x + sin(seed * 90.0) * t, ${SEA.level.toFixed(2)} + b.y * (0.9 + 1.5 * t * (1.1 - t) * (1.0 + seed)), line_ + (0.4 - seed) * 1.2 + t * 1.5); light *= b.z * b.y * smoothstep(0.0, 0.1, t) * (1.0 - t) * step(seed, share + 0.2); tint = mix(vec3(1.0, 0.82, 0.72), noteTones[int(clamp(position.x + 0.5, 0.0, 0.999) * 12.0)], 0.45);
  } else if (kind.x < 5.5) {
    // Whatever goes off: sand, sparks or confetti, all of one burst at once.
    vec4 cloud = bursts[int(kind.z + 0.5)], tone = burstTones[int(kind.z + 0.5)]; float t = cloud.w, go = 1.0 - exp(-t * 2.6); at = cloud.xyz + position * vec3(1.5, 1.0, 1.5) * go * tone.w + vec3(0.0, (1.9 * go - 0.9 * t * t) * (0.4 + 0.9 * seed) * tone.w, 0.0); tint = mix(tone.rgb, vec3(1.0, 0.95, 0.8), 0.4 * fract(seed * 9.0)); light *= smoothstep(0.0, 0.04, t) * smoothstep(${BURST_LIFE.toFixed(1)}, ${(BURST_LIFE * 0.3).toFixed(2)}, t) * step(0.01, tone.w); size *= 0.6 + 0.6 * tone.w;
  } else if (kind.x < 6.5) {
    // The run of the grunion: fish by the hundred, out on the wet sand to dance, and every one of them shines.
    float u = position.x, turn = run.y + u * 6.2831853 * 3.0, ringOf = floor(position.y * 5.0), rr = 2.0 + ringOf * 1.15, hop = abs(sin(run.z * 3.14159 + u * 3.0 + ringOf)); vec3 ring = vec3(sin(turn + ringOf) * rr * 1.5, 0.05 + 0.55 * hop, 15.5 + cos(turn + ringOf) * rr * 0.62), from = vec3((u - 0.5) * 50.0, -0.3, 27.0 + 6.0 * seed); float k = smoothstep(0.0, 1.0, clamp(run.x * 1.5 - 0.5 * fract(seed * 17.0), 0.0, 1.0)); at = mix(from, ring, k); at.y += 1.6 * k * (1.0 - k); int which = int(mod(floor(u * 60.0), 12.0)); tint = mix(vec3(0.55, 1.0, 0.75), noteTones[which], 0.55); light *= smoothstep(0.0, 0.1, run.x) * (0.55 + 0.45 * hop + 0.6 * lampOf(which)) * step(seed, max(0.35, share)); size *= 0.8 + 0.5 * hop; tall = 0.45;
  } else {
    // The beam of the lighthouse, both ways, wider and fainter as it goes.
    float side = kind.z, t = position.x; at = lens.xyz + vec3(sin(lens.w), -0.02, cos(lens.w)) * side * t * 34.0; size *= 0.35 + 3.2 * t; light *= (1.0 - t) * (1.0 - t) * lampOf(33) * smoothstep(0.0, 0.06, t); tint = vec3(1.0, 0.90, 0.58);
  }
  light *= clearOfShow(at, eye); vUV = own; vKind = kind.x; vC = vec4(tint, light); vec3 side = across, up_ = above; if (kind.x > 1.5 && kind.x < 2.5) up_ = vec3(0.0, 1.0, 0.0);
  gl_Position = light < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : viewProjection * vec4(at + home + side * own.x * size + up_ * own.y * size * tall, 1.0);
}`
const MOTE = /* glsl */ `${BASE}
varying vec2 vUV; varying vec4 vC; varying float vKind; uniform vec4 showAcross;
void main() { float r = length(vUV); if (r > 1.0) discard; float soft = 1.0 - r, core = vKind < 0.5 || vKind > 2.5 ? pow(soft, 2.2) + 0.9 * smoothstep(0.30, 0.10, r) : vKind < 1.5 ? pow(soft, 2.6) * 0.8 : pow(soft, 1.3); gl_FragColor = vec4(vC.rgb * core * vC.a * (1.0 - 0.5 * showAcross.w), 1.0); }`

const four = (v: ArrayLike<number>) => new Vector4(v[0], v[1], v[2], v[3])
const SHARED = ['world', 'viewProjection', 'home', 'eye', 'time', 'bands', 'sunTone', 'shadeTone', 'sunAt', 'heat', 'odd', 'noteTones', 'lamps', 'lampA', 'lampB', 'aimed', ...SHOW_UNIFORMS]
type Extra = { attributes: string[]; uniforms?: string[]; samplers?: string[]; blend?: number; both?: boolean }
const STOOD = ['position', 'normal', 'color', 'own', 'more']
export class BeachPaint {
  private readonly made: ShaderMaterial[] = []
  private readonly waves
  readonly solid; readonly monument; readonly opening; readonly garden; readonly sand; readonly sea; readonly dome; readonly tubes; readonly mote; readonly shade
  private readonly dancers: ShaderMaterial[] = []
  private readonly scene: Scene
  private lit: Light | null = null
  private readonly home: Vector3
  private fallTime = 0; private lastFrame: number | null = null; private reverse = 0
  constructor(scene: Scene, home: Vector3) {
    this.scene = scene; this.home = home; this.waves = gateWaves(scene)
    this.solid = this.make('solid', SOLID_VERTEX, SOLID, { attributes: [...STOOD, 'tint'], uniforms: ['wind', 'opens', 'monument'], both: true }); this.solid.setFloat('opens', 0); this.solid.setFloat('monument', 0)
    this.monument = this.make('monument', SOLID_VERTEX, SOLID, { attributes: [...STOOD, 'tint'], uniforms: ['wind', 'opens', 'monument'], both: true }); this.monument.setFloat('opens', 0); this.monument.setFloat('monument', 0)
    this.opening = this.make('opening', SOLID_VERTEX, SOLID, { attributes: [...STOOD, 'tint'], uniforms: ['wind', 'opens', 'monument', 'gardenLight'], both: true }); this.opening.setFloat('opens', 1); this.opening.setFloat('monument', 0); this.opening.setFloat('gardenLight', 0)
    this.garden = this.make('garden', SOLID_VERTEX, SOLID, { attributes: [...STOOD, 'tint'], uniforms: ['wind', 'opens', 'monument', 'gardenLight'], both: true }); this.garden.setFloat('opens', 1); this.garden.setFloat('monument', 0); this.garden.setFloat('gardenLight', 0)
    this.sand = this.make('sand', SOLID_VERTEX, SAND, { attributes: STOOD, uniforms: ['wind', 'opens', 'kicks', 'glass', 'swash', 'songTone', 'fine'] }); this.sand.setFloat('opens', 0); this.sand.setFloat('fine', 1)
    this.sea = this.make('sea', SEA_VERTEX, SEA_LOOK, { attributes: ['position', 'more'], uniforms: ['swell', 'swash', 'breakers', 'songTone', 'glitter', 'seaRing'], both: true })
    this.shade = this.make('shade', SHADE_VERTEX, SHADE, { attributes: ['position', 'own'], blend: Constants.ALPHA_MULTIPLY, both: true })
    this.dome = this.make('dome', DOME_VERTEX, DOME, { attributes: ['position'], uniforms: ['shocks', 'bolt', 'plume', 'veil', 'songTone', 'beatIn', 'visitor', 'spectacle', 'finale'], both: true })
    this.tubes = this.make('tubes', TUBE_VERTEX, TUBE_LOOK, { attributes: ['position', 'normal', 'own', 'more'], uniforms: ['set_', 'snows', 'filmChannels'], samplers: ['channelA', 'channelB', 'channelC'], both: true })
    this.mote = this.make('motes', MOTE_VERTEX, MOTE, { attributes: ['position', 'color', 'own', 'kind'], uniforms: ['across', 'above', 'share', 'flakes', 'fire', 'breakers', 'bursts', 'burstTones', 'run', 'lens', 'spectacle', 'fallTime'], blend: Constants.ALPHA_ONEONE, both: true })
    this.mote.setFloat('share', 1); this.mote.setFloat('fallTime', 0); this.mote.setVector4('spectacle', Vector4.Zero()); this.dome.setVector4('spectacle', Vector4.Zero()); this.mote.setVector4('run', Vector4.Zero()); this.tubes.setFloats('snows', new Array(12).fill(0)); this.tubes.setVector4('set_', Vector4.Zero()); this.tubes.setVector3('filmChannels', Vector3.Zero()); this.dome.setVector4('finale', Vector4.Zero()); this.dome.setVector4('visitor', Vector4.Zero()); this.tones(new Array(36).fill(1)); this.show(DARK)
  }
  private make(name: string, vertexSource: string, fragmentSource: string, { attributes, uniforms = [], samplers = [], blend, both }: Extra) {
    const m = new ShaderMaterial('sunset-' + name, this.scene, { vertexSource, fragmentSource }, { attributes, uniforms: [...SHARED, ...uniforms], samplers: ['waves', ...samplers], needAlphaBlending: blend !== undefined })
    if (blend !== undefined) { m.alphaMode = blend; m.disableDepthWrite = true }
    if (both) m.backFaceCulling = false
    m.setVector3('home', this.home); m.setTexture('waves', this.waves); m.setFloat('time', 0); m.setFloat('aimed', 0); m.setVector3('eye', Vector3.Zero()); m.setVector4('odd', Vector4.Zero()); m.setVector4('heat', Vector4.Zero()); m.setVector4('lampA', new Vector4(0, -99, 0, 0)); m.setVector4('lampB', new Vector4(0, -99, 0, 0)); m.setFloat('wind', 1)
    m.setArray4('lamps', new Array(LAMPS).fill(0)); m.setArray3('noteTones', new Array(36).fill(1)); this.made.push(m)
    return m
  }
  /** A material for one of those who dance, with its own bones. `size`: how large the printer's dots on it are. */
  dancer(name: string, size = 1, wet = 1): ShaderMaterial { const m = this.make('dancer-' + name, DANCER_VERTEX, DANCER, { attributes: STOOD, uniforms: ['bones', 'wet', 'size'], both: true }); m.setFloat('wet', wet); m.setFloat('size', size); m.setArray4('bones', Array.from({ length: BONES * 12 }, (_, i) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0][i % 12]!)); this.dancers.push(m); if (this.lit) this.light(this.lit); if (this.toned) m.setArray3('noteTones', this.toned); return m }
  private toned: number[] | null = null
  tones(tones: number[]) { this.toned = tones; for (const m of this.made) m.setArray3('noteTones', tones) }
  /** The five bands of the sky, its sun, and the colour of its shadows (isotopes.ts). */
  light(light: Light) { this.lit = light; const bands = light.bands.flat(), sun = new Vector3(...light.sun), shade = new Vector3(...light.shade); for (const m of this.made) { m.setArray3('bands', bands); m.setVector3('sunTone', sun); m.setVector3('shadeTone', shade) } }
  frame(time: number, eye: readonly [number, number, number], lampA: readonly number[], lampB: readonly number[]) {
    // Integrate motion rather than switching the sign of absolute time (which teleports flakes).
    const dt = this.lastFrame === null ? 0 : Math.min(0.2, (time - this.lastFrame + 3600) % 3600)
    if (this.lastFrame === null) this.fallTime = time
    this.lastFrame = time; this.fallTime = falloutStep(this.fallTime, dt, this.reverse); this.mote.setFloat('fallTime', this.fallTime)
    const at = new Vector3(...eye), a = four(lampA), b = four(lampB); for (const m of this.made) { m.setFloat('time', time); m.setVector3('eye', at); m.setVector4('lampA', a); m.setVector4('lampB', b) } }
  /** What the music does to all of it, once a frame. */
  hear(h: BeachHearing) {
    const { now } = h, lamps = Array.from(h.lamps), heat = four(now.heat), odd = four(now.odd), sun = new Vector3(0.03, now.sunUp, 0), song = new Vector3(...h.color.mix), breakers = h.breakers.flatMap(b => [b.at, b.high, b.over, b.seed])
    for (const m of this.made) { m.setArray4('lamps', lamps); m.setVector4('heat', heat); m.setVector4('odd', odd); m.setVector3('sunAt', sun) }
    this.solid.setFloat('wind', now.wind)
    this.monument.setFloat('wind', now.wind); this.monument.setFloat('monument', now.spectacle[3])
    this.dome.setVector4('spectacle', four(now.spectacle)); this.mote.setVector4('spectacle', four(now.spectacle)); this.reverse = now.spectacle[2]
    this.sand.setArray2('kicks', h.kicks.flatMap(k => [k.radius, k.lit])); this.sand.setVector4('glass', new Vector4(now.glass, now.grains, 0, 0)); this.sand.setFloat('swash', now.swash); this.sand.setVector3('songTone', song)
    this.sea.setFloat('swell', now.swell); this.sea.setFloat('swash', now.swash); this.sea.setArray4('breakers', breakers); this.sea.setVector3('songTone', song); this.sea.setFloat('glitter', now.glitter); this.sea.setVector4('seaRing', four(now.seaRing))
    this.dome.setArray2('shocks', h.shocks.flatMap(k => [k.radius, k.lit])); this.dome.setVector4('bolt', four(now.bolt)); this.dome.setVector4('plume', four(now.plume)); this.dome.setVector4('veil', four(now.veil)); this.dome.setVector3('songTone', song); this.dome.setVector4('beatIn', four(now.beatIn)); this.dome.setVector4('visitor', four(now.visitor))
    this.mote.setFloat('flakes', now.flakes); this.mote.setFloat('fire', now.fire); this.mote.setArray4('breakers', breakers); this.mote.setArray4('bursts', h.bursts.flatMap(b => [...b.at, b.age])); this.mote.setArray4('burstTones', h.bursts.flatMap(b => [...b.tone, b.size])); this.mote.setVector4('run', four(now.run)); this.mote.setVector4('lens', four(now.lens))
    this.dome.setVector4('finale', four(now.finale)); this.garden.setFloat('gardenLight', now.finale[3]); this.tubes.setVector4('set_', new Vector4(now.flakes, now.tubes, now.finale[2], 0))
  }
  show(light: ShowLight) { showOn(this.made, light) }
  broken(): string { return this.made.filter(m => m.getEffect()?.getCompilationError()).map(m => m.name).join() }
  dispose() { for (const m of this.made) m.dispose() }
}
export { SPRAY }
