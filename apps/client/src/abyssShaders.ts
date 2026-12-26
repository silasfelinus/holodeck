// How the Abyssal Symphony is drawn. Nothing is lit live: daylight comes down from the
// north through forty metres of water and is broken up by the waves on the way (one small
// picture, made here, laid over everything twice); red goes first with every metre, then all
// the rest, into the colour of the water that way. What lives there brings its own light.
import { Constants, RawTexture, ShaderMaterial, Texture, Vector2, Vector3, Vector4 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { PUFFS } from '../../../packages/abyssal/effects.ts'
import { AWAKE, HEART, PUFF_LIFE, TUNE } from '../../../packages/abyssal/hearing.ts'
import type { SeaHearing } from '../../../packages/abyssal/hearing.ts'
import { BURST_LIFE, RING_LIFE, drifting, flungAt, flungLit, ringGoes, ringLit, ringWide } from '../../../packages/abyssal/seaHands.ts'
import type { SeaHands } from '../../../packages/abyssal/seaHands.ts'
import { TRAIL } from '../../../packages/abyssal/leviathan.ts'
import { SCHOOLS, STAGES, figureSize } from '../../../packages/abyssal/life.ts'
import { noise } from '../../../packages/abyssal/plan.ts'
import { RISES } from '../../../packages/abyssal/wonders.ts'
import type { SeaWonders } from '../../../packages/abyssal/wonders.ts'
import { DARK, SHOW, SHOW_UNIFORMS, showOn } from './theatreLight'
import type { ShowLight } from './theatreLight'

export const DAYLIGHT = new Vector3(0.14, 0.8, 0.58).normalize()
const f3 = (v: Vector3) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`

/** The water that way, and what is left of a colour by the time it has come through it. */
export const SEA = `
const vec3 DAY = ${f3(DAYLIGHT)};
// The colour of the song, with no light of its own.
uniform vec3 tide; uniform vec3 songTone;
// The rare events (wonders.ts): how much of the coral moon's night there is, and the Leviathan's shadow, a line on the ground of the hall with how wide it is and how dark.
// While music plays the day draws in, and what gives light of its own comes out: dusk, 0 to 1.
uniform float night; uniform float dusk; uniform vec4 under; uniform vec2 cast_;
/** What they leave of the daylight there. */
vec3 dark(vec3 p) {
  vec2 q = p.xz - DAY.xz / DAY.y * p.y, a = under.xy, b = under.zw - a; float k = clamp(dot(q - a, b) / max(dot(b, b), 0.01), 0.0, 1.0);
  return mix(vec3(1.0), vec3(0.26, 0.36, 0.60), max(night, dusk * 0.74)) * (1.0 - cast_.y * smoothstep(cast_.x, cast_.x * 0.3, length(q - a - b * k)));
}
vec3 water(vec3 d) {
  float up = d.y, day = max(0.0, dot(d, DAY));
  vec3 c = mix(vec3(0.016, 0.150, 0.262), vec3(0.030, 0.330, 0.440), smoothstep(-0.06, 0.50, up));
  c = mix(c, vec3(0.085, 0.560, 0.620), smoothstep(0.42, 0.98, up) * 0.85);
  c = mix(c, vec3(0.012, 0.024, 0.100), smoothstep(0.06, -0.62, up));
  // Violet behind, where the day does not reach.
  c += vec3(0.060, 0.000, 0.085) * smoothstep(0.35, -0.75, d.z) * smoothstep(0.9, 0.0, abs(up));
  c = max(vec3(0.0), c + tide * dot(c, vec3(0.2126, 0.7152, 0.0722)) * 1.0);
  float low = max(night, dusk * 0.74); c *= mix(vec3(1.0), vec3(0.22, 0.27, 0.50), low); day *= 1.0 - 0.8 * low;
  // The song's own colour stands in the water then, most of all along the horizon.
  c += songTone * dusk * (0.035 + 0.125 * exp(-abs(up - 0.10) * 4.0));
  float d2 = day * day, d4 = d2 * d2;
  return c + vec3(0.16, 0.42, 0.38) * d4 * d2 * 0.34 + vec3(0.62, 0.80, 0.62) * d4 * d4 * d4 * d4 * d4 * 0.34;
}
vec3 sunk(vec3 colour, vec3 p, vec3 from) {
  vec3 way = p - from; float far = length(way);
  return mix(colour * exp(-far * vec3(0.030, 0.007, 0.003)), water(way / max(far, 0.001)), 1.0 - exp(-far * 0.0130 - far * far * 0.00017));
}`
/** What the waves make of the light on whatever faces them. */
export const NET = `
uniform sampler2D waves; uniform float day_;
float net(vec2 p, float t) { float a = texture2D(waves, p * 0.071 + vec2(t * 0.0052, t * 0.0037)).r, b = texture2D(waves, p.yx * 0.083 + vec2(-t * 0.0043, t * 0.0049)).r; float k = min(a, b); return k * k * k * 5.2 * (1.0 + day_); }`
/** Rings of light that run out from the shell: metres run and brightness, four at once. One distance does for all of them. `mine` is one that somebody struck: where from, how far, how bright. */
export const RINGS = `uniform vec4 mine; uniform vec4 ringsAt; uniform vec4 ringsLit; uniform vec3 heart;
float ringed(vec2 p, float wide) { vec4 k = max(vec4(0.0), 1.0 - abs(vec4(length(p - heart.xz)) - ringsAt) / wide); float own = max(0.0, 1.0 - abs(length(p - mine.xy) - mine.z) / wide); return dot(k * k, ringsLit) + own * own * mine.w; }`
/** And the ball of light that a drop sets off. */
const WAVE = `uniform vec2 wave;
float waved(vec3 p, float wide) { float k = max(0.0, 1.0 - abs(length(p - heart) - wave.x) / wide); return k * k * wave.y; }`
const SHARED = ['mine', 'dusk', 'world', 'viewProjection', 'home', 'eye', 'time', 'lamp', 'tide', 'ringsAt', 'ringsLit', 'heart', 'songTone', 'wave', 'awake', 'day_', 'night', 'under', 'cast_', ...SHOW_UNIFORMS]
export const TWELVE = `uniform vec3 noteTones[12]; uniform float notes[12];`

const STONE_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own;
uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform float open; uniform float awake; uniform float dusk;
uniform vec4 ruinA; uniform vec4 ruinB; uniform vec3 ruinToneA; uniform vec3 ruinToneB;
${TWELVE}
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit; varying vec3 vSeam;
void main() {
  vec4 at = world * vec4(position, 1.0); vP = at.xyz - home; vN = normalize(mat3(world) * normal); vC = color;
  int which = int(max(0.0, own.x) + 0.5);
  // In silence a slow light goes round the twelve by itself; music has them to itself.
  float rest = mix(0.52 + 0.55 * pow(0.5 + 0.5 * sin(time * 0.42 - own.x * 0.5236), 3.0), 0.34, awake);
  // Light in the seams of the ruin that is awake, and going out in the one before it.
  vSeam = own.y * (ruinToneA * ruinA.w * smoothstep(ruinA.z, ruinA.z * 0.82, length(vP.xz - ruinA.xy)) + ruinToneB * ruinB.w * smoothstep(ruinB.z, ruinB.z * 0.82, length(vP.xz - ruinB.xy)));
  vLit = own.x < -0.5 ? color.rgb * (0.62 + 0.16 * sin(time * 0.5 + position.x) + open) : mix(color.rgb, noteTones[which], 0.78) * (rest * (1.0 - 0.35 * dusk) + notes[which] * (1.1 + 0.9 * dusk) + open);
  // Brighter than bright keeps its colour.
  vLit /= max(1.0, max(vLit.r, max(vLit.g, vLit.b)) * 0.94);
  gl_Position = viewProjection * at;
}`
const STONE = `precision highp float;
uniform vec3 eye; uniform float time; uniform vec4 lamp;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit; varying vec3 vSeam;
${SEA}${NET}${RINGS}${WAVE}${SHOW}
void main() {
  vec3 n = normalize(vN); float day = max(0.0, dot(n, DAY)), up = n.y * 0.5 + 0.5;
  // Grain of the stone, read along whichever side it is.
  vec3 a = abs(n); vec2 q = a.y > 0.6 ? vP.xz : a.x > a.z ? vP.zy : vP.xy;
  vec4 weave = texture2D(waves, q * 0.19); vec2 grain = weave.gb; float fine = texture2D(waves, q * 0.93 + 0.37).g;
  vec3 own = vC.rgb * (0.46 + 0.74 * grain.x + 0.62 * fine * grain.y);
  float deep = exp(-max(0.0, 22.0 - vP.y) * 0.012);
  vec3 light = mix(vec3(0.200, 0.330, 0.400), vec3(0.330, 0.560, 0.640), up) + vec3(0.10, 0.10, 0.20) * (1.0 - a.y) + (vec3(0.42, 0.60, 0.52) * day + vec3(0.72, 0.90, 0.76) * net(vP.xz + n.xz * vP.y * 0.4, time) * smoothstep(0.02, 0.6, day)) * deep; light *= dark(vP);
  vec3 to = lamp.xyz - vP; float near = dot(to, to); light += vec3(1.35, 0.98, 0.62) * lamp.w * max(0.0, dot(n, to) / sqrt(near + 0.01) * 0.7 + 0.3) / (1.0 + near * 0.32) + fromShow(vP, n);
  vec3 colour = mix(own * light, vLit, clamp(vC.a, 0.0, 1.0)) + vLit * vC.a * 0.45;
  float seam = smoothstep(0.30, 0.95, weave.a) * max(step(0.6, a.y), smoothstep(0.02, 0.16, abs(a.x - a.z))); colour += vSeam * (seam * (0.8 + 0.3 * sin(vP.y * 1.6 - time * 1.3)) + 0.05) * (1.0 - 0.6 * smoothstep(0.6, 0.95, n.y));
  // In the evening the sand itself is awake, in patches: what lives between its grains, brightest where a ring goes over it.
  float outside = smoothstep(14.4, 17.5, length(vP.xz)) * smoothstep(0.45, 0.9, n.y) * dusk; if (outside > 0.01) { float patch_ = smoothstep(0.42, 0.66, texture2D(waves, vP.xz * 0.021 + 0.13).g), grain_ = texture2D(waves, vP.xz * 0.31 + time * 0.002).r, tint_ = texture2D(waves, vP.xz * 0.013 + 0.61).b; colour += mix(vec3(0.05, 0.62, 0.66), songTone * 1.1, smoothstep(0.40, 0.60, tint_)) * outside * patch_ * (0.26 + 3.0 * grain_ * grain_ * grain_); }
  colour += (songTone * (1.0 + 0.9 * dusk) + 0.10) * ringed(vP.xz, 1.7) * smoothstep(0.35, 0.95, n.y) * (0.6 + 1.5 * weave.r) + (songTone * 0.7 + 0.25) * waved(vP, 2.4) * 0.55;
  colour /= max(1.0, max(colour.r, max(colour.g, colour.b)) * 0.96);
  gl_FragColor = vec4(sunk(colour, vP, eye) * houseLights(vP, eye), 1.0);
}`

/** The pieces that were modelled for this place: their own colours in this light, with the shine of the inside of a shell. */
const PIECE_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute float slot;
uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform vec3 tones[6]; uniform float lits[6];
varying vec3 vP; varying vec3 vN; varying vec2 vUV; varying vec4 vG;
void main() {
  vec4 at = world * vec4(position, 1.0); vP = at.xyz - home; vN = normalize(mat3(world) * normal); vUV = uv;
  int which = int(max(0.0, slot) + 0.5); vG = slot < -0.5 ? vec4(0.0) : vec4(tones[which], lits[which]);
  gl_Position = viewProjection * at;
}`
const PIECE = `precision highp float;
uniform vec3 eye; uniform float time; uniform vec4 lamp; uniform sampler2D picture; uniform float open;
varying vec3 vP; varying vec3 vN; varying vec2 vUV; varying vec4 vG;
${SEA}${NET}${SHOW}
void main() {
  vec3 n = normalize(vN), v = normalize(eye - vP), own = texture2D(picture, vUV).rgb; own *= own;
  float day = max(0.0, dot(n, DAY)), up = n.y * 0.5 + 0.5, turned = 1.0 - max(0.0, dot(n, v)), deep = exp(-max(0.0, 22.0 - vP.y) * 0.012);
  vec3 light = mix(vec3(0.17, 0.25, 0.36), vec3(0.36, 0.56, 0.62), up) + (vec3(0.42, 0.55, 0.46) * day + vec3(0.90, 1.10, 0.88) * net(vP.xz + n.xz * vP.y * 0.4, time) * smoothstep(0.02, 0.6, day)) * deep; light *= dark(vP);
  vec3 to = lamp.xyz - vP; float near = dot(to, to); light += vec3(1.9, 1.4, 0.9) * lamp.w * max(0.0, dot(n, to) / sqrt(near + 0.01) * 0.7 + 0.3) / (1.0 + near * 0.32);
  vec3 h = normalize(v + DAY); float shine = pow(max(0.0, dot(n, h)), 34.0) * deep;
  // Mother of pearl turns green, then rose, as it turns away.
  vec3 pearl = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + turned * 5.0 + vP.y * 2.0);
  vec3 colour = own * light + (pearl * 0.16 + vec3(0.04, 0.10, 0.11)) * turned * turned * (0.4 + 0.6 * up) + vec3(0.7, 0.95, 0.85) * shine * 0.28;
  float lit = vG.a + open * 0.35; vec3 glow = vG.rgb * (0.35 + 1.3 * sqrt(own)) * lit * (0.75 + 0.35 * (1.0 - turned));
  colour = colour * (1.0 - 0.45 * min(1.0, lit * step(0.001, vG.a))) + glow; colour /= max(1.0, max(colour.r, max(colour.g, colour.b)) * 0.96);
  gl_FragColor = vec4(sunk(sqrt(max(colour, 0.0)), vP, eye) * houseLights(vP, eye), 1.0);
}`

/** Copies of what grows, each with `tint`: its colour, and the note that lights it. */
const LIVING_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own; attribute vec4 tint;
#include<instancesDeclaration>
uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform float time; uniform float swell; uniform vec2 dance; uniform float awake; uniform float night; uniform vec2 pearls; uniform vec3 songTone; uniform float glitter; uniform float dusk;
${TWELVE}${RINGS}
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit;
void main() {
  #include<instancesVertex>
  vec3 at = (finalWorld * vec4(position, 1.0)).xyz - home, foot = finalWorld[3].xyz - home; float tall = length(finalWorld[1].xyz);
  // The whole sea leans one way and then the other, and everything in it a little later than its neighbour.
  float t = time * 0.62 + foot.x * 0.11 + foot.z * 0.07 + own.y * 0.35, reach = own.x * tall;
  at.x += reach * (sin(t) * (0.55 + 1.3 * swell) + 0.22 * sin(t * 2.7 + own.y)); at.z += reach * (cos(t * 0.8 + 1.0) * (0.34 + 0.9 * swell) + 0.18 * sin(t * 3.1 + own.y * 2.0));
  // From side to side with the beat, each bed a little after the one before it; and up on every ring that comes through.
  float step_ = sin(dance.x * 6.2831853 - foot.x * 0.09 + foot.z * 0.06), lift = ringed(foot.xz, 1.8); at.x += min(reach, 1.1) * step_ * dance.y * 0.85; at.y += min(reach, 0.9) * (0.55 * lift - 0.16 * step_ * step_ * dance.y);
  // It gives way to whoever comes through.
  vec3 off = at - eye + vec3(0.0, 0.5, 0.0); float d = length(off.xz) + 0.01; at.xz += off.xz / d * min(1.0, own.x * 6.0) * smoothstep(1.3, 0.2, d) * smoothstep(2.0, 0.6, abs(off.y)) * 0.5;
  vP = at; vN = normalize(mat3(finalWorld) * normal);
  int which = int(max(0.0, tint.a) + 0.5);
  float breath = 0.74 + 0.34 * sin(time * 0.5 + foot.x * 0.35 + foot.z * 0.27);
  vC = vec4(color.rgb * tint.rgb, min(1.0, color.a * (1.0 + 0.8 * dusk) + step(-0.5, tint.a) * notes[which] * 0.80));
  // With no music all of them breathe as one; with it they burn low, and what is played stands out.
  breath = mix(0.62 + 0.36 * sin(time * 0.8), breath * mix(0.58, 0.95, dusk), awake);
  // Under the moon every one of them is awake, and a wave of light goes out over the beds as they let their pearls go.
  float letting = length(foot.xz) * 0.22 + 2.0 - pearls.y; breath += night * 0.70 + pearls.x * 0.9 * exp(-letting * letting * 0.35); vC.a = min(1.0, vC.a + night * 0.25 * step(0.05, color.a));
  // Cymbals run over the tips of what grows, a plant here and a plant there.
  float chance = fract(sin(dot(foot.xz, vec2(12.9898, 78.233))) * 43758.5453), wink = max(0.0, sin(time * (3.0 + 2.0 * chance) + chance * 40.0)); breath += glitter * wink * wink * 1.5 * smoothstep(0.2, 0.9, color.a);
  vLit = (tint.rgb * 0.85 + 0.20) * breath + noteTones[which] * notes[which] * (1.35 + 0.65 * dusk) + (songTone * 0.8 + 0.1) * lift * 1.1; vC.a = min(1.0, vC.a + lift * 0.35); vLit /= max(1.0, max(vLit.r, max(vLit.g, vLit.b)) * 0.94);
  gl_Position = viewProjection * vec4(at + home, 1.0);
}`
const LIVING = `precision highp float;
uniform vec3 eye; uniform float time; uniform vec4 lamp;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit;
${SEA}${NET}${SHOW}
void main() {
  vec3 n = normalize(vN); float day = max(0.0, dot(n, DAY)), up = n.y * 0.5 + 0.5, through = max(0.0, dot(normalize(vP - eye), DAY));
  float deep = exp(-max(0.0, 22.0 - vP.y) * 0.012);
  vec3 light = mix(vec3(0.230, 0.330, 0.430), vec3(0.460, 0.680, 0.720), up) + (vec3(0.42, 0.56, 0.48) * day + vec3(0.80, 0.95, 0.78) * net(vP.xz, time) * smoothstep(0.0, 0.5, day) + vec3(0.30, 0.42, 0.30) * through * through) * deep; light *= dark(vP);
  vec3 to = lamp.xyz - vP; float near = dot(to, to); light += vec3(1.35, 0.98, 0.62) * lamp.w * max(0.0, dot(n, to) / sqrt(near + 0.01) * 0.6 + 0.4) / (1.0 + near * 0.32) + fromShow(vP, n);
  vec2 grain = texture2D(waves, vec2(vP.x * 0.7 + vP.y * 0.9, vP.z * 0.8 - vP.y * 0.7) * 0.9).rb; vec3 own = vC.rgb * (0.62 + 0.46 * grain.y + 0.34 * smoothstep(0.35, 0.75, grain.x));
  vec3 colour = mix(own * light, vLit * (0.75 + 0.5 * grain.y), clamp(vC.a, 0.0, 1.0) * 0.86) + vLit * vC.a * 0.40;
  gl_FragColor = vec4(sunk(colour, vP, eye) * houseLights(vP, eye), 1.0);
}`

/** Fish work out for themselves where their school is: \`place\` is where in it they swim, and which school. */
const FISH_VERTEX = (schools: number) => `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own; attribute vec4 place;
#include<instancesDeclaration>
uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform float time;
uniform vec4 middles[${schools}]; uniform vec4 rounds[${schools}]; uniform vec4 looks[${schools}];
uniform vec4 handCurrent[${schools}];
uniform vec4 figures[${schools}]; uniform vec4 wears[${schools}]; uniform vec4 spreads[${schools}]; uniform vec4 stages[${schools}]; uniform float tune[${TUNE}]; uniform float startle; uniform float spiral; uniform float turned;
varying vec3 vP; varying vec3 vN; varying vec4 vC;
vec3 along(int s, float now) { vec4 m = middles[s], r = rounds[s]; float t = (now / r.w + m.w) * 6.2831853; return vec3(m.x + sin(t) * r.x + sin(t * 2.0 + 1.0) * r.x * 0.12, m.y + sin(t * 3.0 + m.w * 9.0) * r.z, m.z + cos(t) * r.y + cos(t * 3.0) * r.y * 0.07); }
/** The tune as it was a moment ago: newest at the head of the ribbon. */
float tuned(float u) { float at = clamp(1.0 - u, 0.0, 0.999) * ${(TUNE - 1).toFixed(1)}, rise = 0.0; int i = int(at); for (int k = 0; k < ${TUNE - 1}; k++) if (k == i) rise = mix(tune[k], tune[k + 1], fract(at)); return rise; }
// figureAt of packages/abyssal/life.ts.
vec3 figure(float which, float u, float v, float now) {
  if (which < 0.5) return vec3((u * 2.0 - 1.0) * 1.45, tuned(u) * 0.6, sin(u * 7.0 + now * 0.5) * 0.14);
  if (which < 1.5) { float a = u * 6.2831853 + now * 0.42; return vec3(cos(a), sin(a), 0.0); }
  if (which < 2.5) { float y = 1.0 - 2.0 * v, r = sqrt(max(0.0, 1.0 - y * y)), a = u * 6.2831853 + now * 0.9; return vec3(r * cos(a), y, r * sin(a)) * 0.72; }
  if (which < 3.5) { float h = u * 2.0 - 1.0, a = h * 5.0 + floor(v * 2.0) * 3.1415927 + now * 0.9; return vec3(cos(a) * 0.45, h, sin(a) * 0.45); }
  if (which < 4.5) { float a = u * 6.2831853 + now * 0.3, r = 0.68 + 0.36 * sin(a * 5.0); return vec3(cos(a) * r, sin(a) * r, 0.0); }
  float a = u * 6.2831853 + now * 0.45; return vec3(sin(a) * 1.3, sin(a * 2.0) * 0.55, cos(a) * 0.25);
}
/** Where a fish of this school is at a time: in its line on the round, or in a figure on its stage, which faces the hall. */
vec3 swum(int s, float now, float lag, vec2 off) {
  vec4 g = figures[s]; vec3 c = along(s, now), p = vec3(0.0);
  if (g.w < 1.0) { vec3 a = along(s, now - lag), way = normalize(along(s, now - lag + 0.4) - a); p = a + normalize(vec3(way.z, 0.0, -way.x)) * off.x + vec3(0.0, off.y, 0.0); }
  if (g.w > 0.0) {
    float u = place.z / spreads[s].x * 0.5 + 0.5; vec3 f = figure(g.y, u, place.w, now); if (g.z < 1.0) f = mix(figure(g.x, u, place.w, now), f, g.z); f = f * spreads[s].y + vec3(off * 0.15, off.x * off.y * 0.2);
    c = mix(c, stages[s].xyz + vec3(sin(now * 0.21), sin(now * 0.33) * 0.5, cos(now * 0.17)) * 0.7, smoothstep(0.1, 1.0, g.w));
    // Across is to the left of whoever looks at it from the hall, so that a head comes first.
    p = mix(p, c + vec3(f.x, f.y, -f.z), smoothstep(0.0, 0.55, g.w));
  }
  // The great spiral: strandAt of packages/abyssal/wonders.ts. They come to it one after another, the lowest first.
  if (spiral > 0.0) {
    float u = place.z / spreads[s].x * 0.5 + 0.5, high = 3.6 + u * 9.6, r = 8.9 + off.x * 0.3 + max(0.0, high - 8.6) * 0.75, a = float(s) * 2.0943951 + high * 0.62 - turned + off.x * 0.06;
    float k = smoothstep(u * 0.5, u * 0.5 + 0.5, spiral); p = mix(p, vec3(sin(a) * r, high + off.y * 0.5, cos(a) * r), k); c = mix(c, vec3(0.0, high, 0.0), k);
  }
  // A drop sends them off in all directions.
  if (startle > 0.001) { vec3 away = p - c; p += (away / (length(away) + 0.6) + 0.5 * sin(place.w * vec3(40.0, 71.0, 97.0))) * startle * (1.6 + 2.4 * fract(place.w * 5.3)); }
  return p + handCurrent[s].xyz * (1.0 - max(startle, spiral));
}
void main() {
  // Only so that Babylon counts the copies; each one's matrix says its size and nothing else.
  #include<instancesVertex>
  int s = int(finalWorld[3].x - home.x + 0.5); float size = looks[s].w * (0.8 + 0.4 * fract(place.w * 7.31)), fast = length(rounds[s].xy) * 4.4 / abs(rounds[s].w);
  size *= 1.0 + 0.8 * smoothstep(0.0, 0.5, max(figures[s].w, spiral)) + 0.9 * spiral; float w = place.w * 6.2831853, lag = place.z / fast; vec2 aside = place.xy + vec2(0.22 * sin(time * 0.9 + w) + 0.5 * sin(time * 0.31 + place.z * 0.6), 0.16 * sin(time * 1.13 + w * 3.0) + 0.35 * sin(time * 0.27 + place.z * 0.8 + 2.0));
  vec3 at = swum(s, time, lag, aside), way = swum(s, time + 0.3, lag, aside) - at; way = normalize(way + vec3(0.4, 0.0, 0.0) * figures[s].w * (step(figures[s].x, 0.5) * (1.0 - figures[s].z) + step(figures[s].y, 0.5) * figures[s].z) + vec3(0.0, 0.0, 0.0001)); vec3 side = normalize(vec3(way.z, 0.0, -way.x) + vec3(0.0001, 0.0, 0.0)), up = cross(way, side);
  // They part round whoever is among them.
  vec3 off = at - eye; float d = length(off) + 0.01; at += off / d * smoothstep(2.2, 0.3, d) * 1.5;
  vec3 p = position * size; p.x += sin(time * (9.0 + 3.0 * fract(place.w * 3.7)) - own.x * 4.2 + w) * own.x * own.x * 0.16 * size;
  vP = at + side * p.x + up * p.y + way * p.z; vN = normalize(side * normal.x + up * normal.y + way * normal.z);
  vC = vec4(mix(color.rgb * looks[s].rgb, wears[s].rgb, wears[s].w * 0.75), max(color.a, max(wears[s].w * 1.15, spiral * (0.58 + 0.14 * sin(vP.y * 0.9 - time * 2.2)))));
  gl_Position = viewProjection * vec4(vP + home, 1.0);
}`
/** The large slow ones: a manta's wings and a turtle's flippers, by \`tint.a\`: 0 the one, 1 the other. For a manta \`tint\` also says where in its stroke it is, how lit and how strong. */
const SWIMMER_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own; attribute vec4 tint;
#include<instancesDeclaration>
uniform mat4 viewProjection; uniform vec3 home; uniform float time;
varying vec3 vP; varying vec3 vN; varying vec4 vC;
void main() {
  #include<instancesVertex>
  vec3 p = position; float t = tint.a < 0.5 ? tint.r * 6.2831853 : time * 1.15 + tint.r * 6.28;
  if (tint.a < 0.5) { float a = own.x; p.y += sin(t - a * 1.5 - p.z * 0.35) * a * a * (0.95 + 0.5 * tint.b) + 0.12 * a; p.x *= 1.0 - 0.10 * a * a * (0.5 + 0.5 * sin(t - a)); if (own.y > 1.0) p.x += sin(t * 0.8 - own.y * 2.0) * (own.y - 1.0) * 0.22; }
  else if (own.x > 0.0) { float beat = own.y < 0.5 ? sin(t * 1.1 - own.x * 0.9) : sin(t * 1.1 + 2.0) * 0.4; p.y += beat * own.x * 0.42; p.z -= (0.5 + 0.5 * beat) * own.x * 0.22; }
  vP = (finalWorld * vec4(p, 1.0)).xyz - home; vN = normalize(mat3(finalWorld) * normal); vC = vec4(color.rgb, color.a * (0.7 + 0.3 * sin(time * 0.7 + position.x * 3.0)) + (tint.a < 0.5 ? tint.g * (color.a + 0.9 * smoothstep(0.55, 1.0, own.x)) : 0.0));
  gl_Position = viewProjection * vec4(vP + home, 1.0);
}`
const SWIMMER = `precision highp float;
uniform vec3 eye; uniform float time;
varying vec3 vP; varying vec3 vN; varying vec4 vC;
${SEA}${NET}${SHOW}
void main() {
  if (goneForShow(vP, eye, gl_FragCoord.xy)) discard;
  vec3 n = normalize(vN); float day = max(0.0, dot(n, DAY)), up = n.y * 0.5 + 0.5, rim = 1.0 - abs(dot(n, normalize(eye - vP)));
  vec3 light = mix(vec3(0.110, 0.190, 0.330), vec3(0.460, 0.720, 0.760), up) + vec3(0.50, 0.62, 0.52) * day + vec3(0.80, 0.95, 0.78) * net(vP.xz, time) * smoothstep(0.1, 0.6, day); light *= dark(vP);
  vec3 colour = vC.rgb * light + vec3(0.05, 0.26, 0.32) * rim * rim; vec3 lit = mix(vC.rgb, vec3(0.45, 0.95, 1.0), 0.45);
  float a = min(1.0, vC.a); gl_FragColor = vec4(sunk(mix(colour, lit, a * 0.6) + lit * max(0.0, a - 0.35) * 0.95, vP, eye) * houseLights(vP, eye), 1.0);
}`

/** A bell that closes and opens. \`tint\`: its colour, and where in its stroke it is; \`lit\`: how brightly. */
const JELLY_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own; attribute vec4 tint; attribute float lit;
#include<instancesDeclaration>
uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform float swell;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying float vT;
void main() {
  #include<instancesVertex>
  vec3 p = position; float down = min(1.0, own.x), hang = max(0.0, own.x - 1.0), s = fract(tint.a - down * 0.10 - hang * 0.55), shut = s < 0.32 ? sin(s / 0.32 * 1.5708) : 0.5 + 0.5 * cos((s - 0.32) / 0.68 * 3.1416);
  p.xz *= 1.0 - shut * (0.05 + 0.27 * down * down) * (1.0 - 0.55 * hang); p.y -= shut * 0.07 * down; p.y *= 1.0 + 0.10 * shut * (1.0 - down);
  float t = time * 0.8 + own.y * 2.0 - hang * 3.4 + tint.r * 5.0; p.x += hang * hang * (0.28 + 0.3 * swell) * sin(t); p.z += hang * hang * (0.24 + 0.3 * swell) * cos(t * 0.83 + 1.0); p.y += hang * 0.10 * shut;
  vP = (finalWorld * vec4(p, 1.0)).xyz - home; vN = normalize(mat3(finalWorld) * normal); vC = vec4(color.rgb * tint.rgb, color.a); vT = lit * (1.0 + 0.5 * shut);
  gl_Position = viewProjection * vec4(vP + home, 1.0);
}`
const JELLY = `precision highp float;
uniform vec3 eye; uniform float time;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying float vT;
${SEA}${SHOW}
void main() {
  vec3 way = vP - eye; float far = length(way), rim = 1.0 - abs(dot(normalize(vN), way / far)), clear = exp(-far * 0.0085 - far * far * 0.00007) * smoothstep(0.25, 1.4, far) * clearOfShow(vP, eye);
  float body = clamp(vC.a * (0.62 + 1.1 * rim * rim), 0.0, 1.0);
  vec3 lit = vC.rgb * (0.52 + 0.95 * rim * rim) * vT + vec3(0.6, 0.85, 0.9) * rim * rim * rim * 0.30;
  lit /= max(1.0, max(lit.r, max(lit.g, lit.b)) * 0.9);
  gl_FragColor = vec4(lit * body * clear * houseLights(vP, eye), body * 0.34 * clear);
}`

/** Every speck, glow and bubble. \`kind\`: 0 drifts with the water round the eyes, 1 stays by its lamp, 2 climbs. */
const MOTE_VERTEX = `precision highp float;
attribute vec3 position; attribute vec4 color; attribute vec2 own; attribute vec4 kind; attribute vec4 bed;
uniform vec4 wonder; uniform vec2 pearls; uniform vec4 trail[${TRAIL}];
uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform vec3 across; uniform vec3 above; uniform float time; uniform float spark; uniform float swell; uniform float share; uniform float awake; uniform vec2 rising; uniform vec4 puffs[${PUFFS}];
// Somebody's hands (seaHands.ts): where specks gather and how many; from where they burst, how far and how brightly; a ring before a push, which way, how wide and how bright; and a whirl, round what, how large and how far round.
uniform vec4 handPull; uniform vec4 handBurst; uniform vec4 handRing; uniform vec4 handRingWay; uniform vec4 handWhirl; uniform vec4 handWhirlWay; uniform vec4 handSigns; uniform vec3 handTone;
${TWELVE}${RINGS}${WAVE}${SHOW}
varying vec2 vUV; varying vec4 vC; varying float vKind;
/** How much of what drifts goes along with a rare event: each by itself, dark for a moment as it goes. Over 0 it has gone. */
float joins(float amount) { return amount > 0.001 ? amount * 1.05 - bed.w : -1.0; }
void main() {
  vec3 at = position, tint = color.rgb; float size = kind.y, light = color.a, seed = kind.w;
  if (kind.x < 0.5) {
    // A box of water nineteen metres wide that goes along with whoever looks, and never seems to.
    // Its bottom stays on the sand, where nobody would see what is under it.
    vec3 box = vec3(19.0, 12.0, 19.0), mid = vec3(eye.x, max(eye.y, 5.7), eye.z); at = position * box + vec3(sin(time * 0.11 + seed * 6.0) * 1.2 + time * 0.05, sin(time * 0.17 + seed * 9.0) * 0.8 + time * 0.03, cos(time * 0.09 + seed * 4.0) * 1.2) + vec3(1.0, 0.3, 0.6) * swell * sin(time * 0.62) + vec3(0.0, rising.x, 0.0);
    at = mod(at - mid + box * 0.5, box) - box * 0.5; vec3 q = abs(at / box) * 2.0; at += mid; light *= smoothstep(1.0, 0.6, length(q.xz)) * smoothstep(1.0, 0.86, q.y) * smoothstep(0.4, 1.2, length(at - eye)) * step(seed, share);
    float wink = 0.5 + 0.5 * sin(time * (0.7 + seed * 1.9) + seed * 40.0); light *= 0.22 + 0.78 * wink * wink + spark * step(0.55, fract(seed * 13.7 + floor(time * 7.0) * 0.317)) * 2.6 + rising.y * 1.1; size *= 1.0 + spark * 0.5;
    // At rest they glow and fade as one.
    light *= mix(0.8 + 0.45 * sin(time * 0.8), 1.0, awake); float hit = waved(at, 2.6); light += hit * 2.4 * step(seed, share); size = max(size, length(at - eye) * 0.0075 * min(1.0, hit + rising.y + spark * step(0.55, fract(seed * 13.7 + floor(time * 7.0) * 0.317))));
    float t = joins(wonder.x), s = joins(wonder.y * 0.75), p = joins(pearls.x * 0.62); light *= smoothstep(0.0, 0.08, abs(t)) * smoothstep(0.0, 0.08, abs(s)) * smoothstep(0.0, 0.08, abs(p));
    if (t > 0.0) {
      // Between the fish of the great spiral, and all the way down to the floor.
      float k = floor(position.x * 3.0), high = 0.7 + position.y * 13.5, a = k * 2.0943951 + high * 0.62 - wonder.z + (position.z - 0.5) * 0.8, r = 8.9 + (position.x * 3.0 - k - 0.5) * 2.4 + max(0.0, high - 8.6) * 0.75;
      at = vec3(sin(a) * r, high, cos(a) * r); light = color.a * smoothstep(0.0, 0.08, t) * step(seed, share) * (0.75 + 0.5 * sin(high * 0.9 - time * 2.2)); size = max(0.06 + 0.07 * fract(seed * 23.0), length(at - eye) * 0.0042);
    } else if (s > 0.0) {
      // Snow from the Leviathan: it leaves the belly as that goes by, and sinks through the hall.
      float u = position.x * ${(TRAIL - 1).toFixed(1)}, left = 0.0; vec4 from = vec4(0.0); for (int i = 0; i < ${TRAIL - 1}; i++) if (i == int(u)) from = mix(trail[i], trail[i + 1], fract(u));
      left = from.w - fract(position.z * 7.3) * 5.0; float gone = max(0.0, left), down = (5.2 * (1.0 - exp(-gone * 0.22)) + gone * 0.30) * (0.55 + 0.75 * fract(seed * 31.0));
      at = from.xyz + vec3((position.z - 0.5) * (7.0 + gone * 0.35) + sin(gone * 0.5 + seed * 40.0) * 0.5, (position.y - 0.5) * 1.6 - down, (fract(position.y * 9.1) - 0.5) * 6.0 + cos(gone * 0.4 + seed * 30.0) * 0.5);
      tint = mix(vec3(0.62, 1.0, 0.92), vec3(1.0, 0.86, 0.62), step(0.72, fract(seed * 57.3))); light = smoothstep(0.0, 0.08, s) * step(seed, share) * smoothstep(0.0, 0.8, left) * smoothstep(0.2, 1.2, at.y) * (1.0 + 0.4 * sin(time * 1.7 + seed * 50.0)); size = max(0.07 + 0.08 * fract(seed * 23.0), length(at - eye) * 0.0058);
    } else if (p > 0.0) {
      // A pearl from its own coral, on its way up, and after a while another.
      float t0 = pearls.y - length(bed.xz) * 0.22 - fract(bed.w * 61.0) * 9.0, turn = mod(max(0.0, t0), ${RISES.toFixed(1)}) / ${RISES.toFixed(1)}, up = turn * (7.0 + 9.0 * fract(seed * 37.0));
      at = bed.xyz * vec3(1.0 - 0.34 * turn, 1.0, 1.0 - 0.34 * turn) + vec3(sin(up * 0.7 + seed * 30.0), 0.0, cos(up * 0.6 + seed * 17.0)) * (0.25 + 0.05 * up); at.y += up;
      tint = mix(vec3(1.0, 0.62, 0.70), vec3(1.0, 0.93, 0.86), fract(seed * 11.0)); light = smoothstep(0.0, 0.08, p) * step(seed, share) * step(0.0, t0) * smoothstep(0.0, 0.05, turn) * smoothstep(1.0, 0.75, turn) * 1.1; size = max(0.06 + 0.06 * fract(seed * 23.0), length(at - eye) * 0.0045);
    } else {
      // A share of them for each thing that hands do; the rest only shine as light goes through them.
      vec3 loose = fract(sin(seed * vec3(1271.7, 3117.3, 747.9) + bed.w * vec3(31.7, 17.3, 53.1)) * 43758.5453), ball = normalize(loose - 0.5 + 0.0001); float mine = step(seed, share);
      if (handBurst.w > 0.0) { float shell = max(0.0, 1.0 - abs(length(at - handBurst.xyz) - handBurst.w) / 0.7) * handSigns.x; light += shell * shell * 1.8 * mine; }
      if (bed.w < 0.16) {
        light *= handSigns.y;
        if (handSigns.x > 0.0) { at = handBurst.xyz + ball * handBurst.w * (0.35 + 0.75 * loose.x) + vec3(0.0, 0.12 * handBurst.w * loose.y, 0.0); tint = mix(handTone, vec3(1.0), 0.25 * loose.z); light = handSigns.x * mine * 1.1; size = 0.012 + 0.030 * loose.y; }
        else if (handPull.w > 0.0) {
          // One after another, from wherever they were, faster the nearer they are; then round and round.
          float k = smoothstep(bed.w * 3.6, bed.w * 3.6 + 0.42, handPull.w); k *= k; float a = time * (1.4 + 1.6 * loose.x) + loose.y * 6.2831853, r = 0.07 + 0.26 * loose.z * loose.z;
          at = mix(at, handPull.xyz + vec3(cos(a) * r, ball.y * r * 0.8, sin(a) * r), k); tint = mix(tint, handTone, k); light = mix(light, 0.60 * mine, smoothstep(0.0, 0.25, k)); size = mix(size, 0.007 + 0.014 * loose.y, k);
        }
      } else if (bed.w < 0.30) {
        light *= handSigns.z;
        if (handRing.w > 0.0) {
          vec3 u = normalize(cross(handRingWay.xyz, vec3(0.12, 1.0, 0.31))), v = cross(handRingWay.xyz, u); float a = loose.x * 6.2831853 + time * 0.5, r = handRingWay.w * (1.0 + 0.22 * (loose.y - 0.5) * (0.4 + loose.z));
          at = handRing.xyz + (u * cos(a) + v * sin(a)) * r + handRingWay.xyz * (loose.z - 0.5) * 0.16 * r; tint = mix(vec3(0.62, 1.0, 0.94), handTone, 0.35); light = handRing.w * mine * (0.30 + 0.75 * loose.x * loose.y); size = 0.010 + 0.016 * loose.y * loose.y + 0.010 * handRingWay.w;
        }
      } else if (bed.w < 0.52 && handWhirl.w > 0.0) {
        float comes = handWhirl.w * 1.05 - (bed.w - 0.30) / 0.22; light *= smoothstep(0.0, 0.06, abs(comes));
        if (comes > 0.0) {
          // A funnel of three arms, open toward whoever drew it and narrow behind.
          vec3 n = handWhirlWay.xyz, u = normalize(cross(n, vec3(0.12, 1.0, 0.31))), v = cross(n, u); float out_ = 0.10 + 0.95 * sqrt(loose.x), a = handSigns.w * (1.5 - 0.75 * out_) + floor(loose.y * 3.0) * 2.0943951 + out_ * 3.4 + (loose.z - 0.5) * 0.7;
          at = handWhirl.xyz + (u * cos(a) + v * sin(a)) * out_ * handWhirlWay.w + n * (out_ - 0.6) * handWhirlWay.w * 0.55 + ball * 0.05; tint = mix(handTone, vec3(0.85, 1.0, 1.0), 0.45 * (1.0 - out_)); light = smoothstep(0.0, 0.06, comes) * mine * (0.95 - 0.35 * out_); size = 0.013 + 0.024 * loose.z;
        }
      }
      // None of them is ever large before somebody's eyes.
      float near = length(at - eye); light *= smoothstep(0.16, 0.42, near); if (bed.w < 0.52) size = min(size, max(0.004, near * 0.020));
    }
  } else if (kind.x < 1.5) { int which = int(max(0.0, kind.z) + 0.5); float rest = mix(0.34 + 0.30 * pow(0.5 + 0.5 * sin(time * 0.42 - kind.z * 0.5236), 3.0), 0.16, awake); light *= kind.z < -0.5 ? 1.1 + 0.3 * sin(time * 0.6 + seed * 20.0) : 1.5 * rest + notes[which] * 1.5; }
  else if (kind.x > 2.5) {
    // Bubbles that a drum lets go: all of a puff at once, the small ones slower.
    vec4 puff = vec4(0.0); for (int i = 0; i < ${PUFFS}; i++) if (i == int(kind.z + 0.5)) puff = puffs[i];
    float t = puff.w, up = t * (1.3 + 1.5 * seed); at = puff.xyz + position * (0.3 + 0.55 * t) + vec3(sin(up * 2.1 + seed * 30.0) * 0.12, up, cos(up * 1.7 + seed * 17.0) * 0.12); size *= 0.7 + 0.35 * t; light *= smoothstep(0.0, 0.05, t) * smoothstep(${PUFF_LIFE.toFixed(1)}, ${(PUFF_LIFE * 0.6).toFixed(2)}, t);
  }
  else { float t = fract(time * (0.045 + 0.02 * seed) + seed), up = t * kind.z; at.y += up; at.x += sin(up * 1.7 + seed * 30.0) * (0.12 + 0.05 * up); at.z += cos(up * 1.3 + seed * 17.0) * (0.12 + 0.05 * up); size *= 0.6 + 0.9 * t; light *= smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.86, t); }
  vec3 tone = kind.x > 0.5 && kind.x < 1.5 && kind.z > -0.5 ? noteTones[int(kind.z + 0.5)] : tint; float far = length(at - eye);
  light *= exp(-far * 0.014) * (kind.x < 0.5 ? 1.0 : smoothstep(0.4, 1.6, far));
  light *= clearOfShow(at, eye) * houseLights(at, eye);
  vC = vec4(tone, light); vUV = own; vKind = kind.x; at += (across * own.x + above * own.y) * size * step(0.004, light);
  gl_Position = viewProjection * vec4(at + home, 1.0);
}`
const MOTE = `precision highp float;
varying vec2 vUV; varying vec4 vC; varying float vKind;
void main() {
  float r = dot(vUV, vUV); if (r > 1.0) discard;
  float soft = (1.0 - r) * (1.0 - r), ring = smoothstep(0.42, 0.86, r) * smoothstep(1.0, 0.9, r) + 0.7 * smoothstep(0.10, 0.02, dot(vUV - vec2(-0.34, 0.38), vUV - vec2(-0.34, 0.38)));
  gl_FragColor = vec4(vC.rgb * vC.a * (vKind > 1.5 ? ring : soft), 1.0);
}`

/** Shafts of light: long cards that turn about their own length to face whoever looks. \`own.x\` across, \`own.y\` down. */
const SHAFT_VERTEX = `precision highp float;
attribute vec3 position; attribute vec2 own; attribute vec4 kind;
uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform float time; uniform float share; uniform vec2 opened;
varying vec2 vUV; varying vec3 vP; varying float vK; varying float vS;
const vec3 DAY = ${f3(DAYLIGHT)};
void main() {
  vec3 top = position + vec3(sin(time * 0.031 + kind.w * 7.0) * 2.4, 0.0, cos(time * 0.027 + kind.w * 5.0) * 2.0), at = top - DAY * own.y * kind.x, side = normalize(cross(DAY, at - eye));
  at += side * own.x * kind.y * (0.7 + 0.9 * own.y) * (1.0 + 1.1 * opened.x); vUV = own; vP = at; vS = kind.w;
  vK = step(kind.z, share) * (1.0 + opened.y) * (0.55 + 0.45 * sin(time * 0.23 + kind.w * 11.0)) * smoothstep(2.0, 9.0, length((at - eye) - DAY * dot(at - eye, DAY)));
  gl_Position = viewProjection * vec4(at + home, 1.0);
}`
const SHAFT = `precision highp float;
uniform sampler2D waves; uniform float time; uniform vec3 eye;
varying vec2 vUV; varying vec3 vP; varying float vK; varying float vS; uniform float night; uniform float dusk; uniform vec3 songTone;
${SHOW}
void main() {
  float x = vUV.x, edge = 1.0 - x * x, streak = texture2D(waves, vec2(x * 0.21 + vS * 3.7 + time * 0.0021, vS * 5.1 + time * 0.0032)).g;
  float k = edge * edge * smoothstep(0.30, 0.78, streak) * smoothstep(0.0, 0.12, vUV.y) * (1.0 - vUV.y) * vK * exp(-length(vP - eye) * 0.010) * clearOfShow(vP, eye) * houseLights(vP, eye);
  gl_FragColor = vec4(mix(vec3(0.30, 0.62, 0.58), vec3(0.34, 0.40, 0.62), night) * mix(vec3(1.0), songTone * 1.5 + 0.12, dusk * 0.8) * k * 0.62, 1.0);
}`

/** All the water there is, from the inside; overhead, the underside of the waves. */
const DOME_VERTEX = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vD; void main() { vD = position; gl_Position = viewProjection * world * vec4(position, 1.0); }`
const DOME = `precision highp float;
uniform float time; uniform vec3 eye; uniform vec4 moon; uniform float surface; varying vec3 vD;
${SEA}${NET}${RINGS}${SHOW}
void main() {
  vec3 d = normalize(vD); vec3 c = water(d);
  if (moon.w > 0.0) {
    // The water it is seen through is never still, so neither is its edge.
    vec2 lap = (texture2D(waves, d.xy * 1.7 + time * 0.006).gb - 0.5) * 0.013; vec3 q = d - moon.xyz + vec3(lap, 0.0); float r = length(q) / 0.115, face = smoothstep(1.0, 0.94, r);
    float seas = smoothstep(0.42, 0.72, texture2D(waves, q.xy * 1.9 + 0.31).g); c += moon.w * (vec3(0.95, 0.93, 0.86) * face * (0.92 - 0.26 * seas - 0.18 * r * r) + vec3(0.34, 0.42, 0.62) * (1.0 - face) * (0.55 * exp(-(r - 1.0) * 1.5) + 0.20 * exp(-(r - 1.0) * 0.36)));
    // And a road of light under it.
    c += moon.w * vec3(0.30, 0.38, 0.55) * exp(-pow(q.x / 0.09, 2.0)) * smoothstep(moon.y, moon.y - 0.3, d.y) * smoothstep(-0.5, 0.1, d.y) * (0.25 + 0.9 * texture2D(waves, vec2(d.x * 1.2, d.y * 7.0 - time * 0.02)).g) * 0.5;
  }
  if (d.y > 0.12) { vec2 p = eye.xz + d.xz / d.y * (42.0 - eye.y); float n = net(p * 0.42, time * 1.4), day = max(0.0, dot(d, DAY)); c += vec3(0.30, 0.62, 0.58) * n * smoothstep(0.16, 0.85, d.y) * (0.16 + 0.9 * pow(day, 5.0)) * (1.0 - 0.85 * max(night, dusk * 0.85)) + songTone * n * smoothstep(0.16, 0.7, d.y) * dusk * (0.10 + 2.75 * surface);
    // Every kick runs out along the skin of the water as well.
    c += (songTone * 0.8 + 0.12) * ringed(eye.xz * 0.6 + d.xz / d.y * 11.0, 2.2) * smoothstep(0.2, 0.6, d.y) * (0.25 + n) * 0.5; }
  gl_FragColor = vec4(c * houseLights(eye + d, eye), 1.0);
}`

/** The skin of water in a gate. \`side\` 0: the sea, seen from the street. 1: the street, seen from the sea. */
const GATE_VERTEX = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec2 vUV; varying vec3 vW; void main() { vUV = position.xy / 2.52; vec4 at = world * vec4(position, 1.0); vW = at.xyz; gl_Position = viewProjection * at; }`
const GATE = `precision highp float;
uniform float time; uniform vec3 eye; uniform float side; uniform vec2 facing; uniform sampler2D waves; uniform float touch;
varying vec2 vUV; varying vec3 vW;
${SEA}
void main() {
  float r = length(vUV); if (r > 1.0) discard;
  // Rings run out from the middle, and the whole of it shivers.
  vec2 shiver = (texture2D(waves, vUV * 0.21 + time * 0.011).gb - 0.5) * 0.34 + vUV / max(r, 0.02) * sin(r * 21.0 - time * 2.1) * 0.022 * (1.0 + 4.0 * touch) * (1.0 - r);
  // A street has straight edges, and it takes little to make soup of them.
  shiver *= side < 0.5 ? 1.0 : 0.3;
  vec3 d = normalize(vW - eye), out_ = vec3(facing.x, 0.0, facing.y), across = vec3(-facing.y, 0.0, facing.x);
  // What lies behind it, by the way it is looked through: walking past shows more of it.
  vec3 look = vec3(dot(d, across) + shiver.x + vUV.x * 0.62, d.y + shiver.y + vUV.y * 0.62, max(0.12, -dot(d, out_))); look = normalize(look);
  vec3 c;
  if (side < 0.5) {
    c = water(look) * 1.12; vec2 q = look.xy / look.z;
    float ray = texture2D(waves, vec2(q.x * 0.13 + q.y * 0.05 + time * 0.002, 0.3)).g; c += vec3(0.20, 0.48, 0.44) * smoothstep(0.45, 0.8, ray) * smoothstep(-0.3, 0.9, q.y) * 0.55;
    // Two jellyfish, a row of pillars, and sand.
    for (int i = 0; i < 3; i++) { float k = float(i); vec2 j = q - vec2(-0.55 + k * 0.62 + 0.06 * sin(time * 0.2 + k * 2.0), 0.42 - 0.16 * k * (2.0 - k) + 0.05 * sin(time * 0.5 + k)); float s = 0.15 + 0.05 * k, beat = 0.92 + 0.08 * sin(time * 1.6 + k * 2.0); j /= s; float bell = length(j * vec2(1.0 / beat, j.y > 0.0 ? 1.15 : 3.4)); vec3 tone = i == 1 ? vec3(1.0, 0.56, 0.80) : vec3(0.55, 0.75, 1.0); c += tone * (smoothstep(1.0, 0.86, bell) * (0.16 + 0.5 * smoothstep(0.3, 1.0, bell)) + smoothstep(0.10, 0.0, abs(fract(j.x * 2.2 + 0.12 * sin(j.y * 3.0 + time)) - 0.5)) * step(abs(j.x), 0.8) * smoothstep(-3.4, -0.2, j.y) * step(j.y, -0.2) * 0.26); }
    for (int i = 0; i < 4; i++) { float x = (float(i) - 1.5) * 0.52, w = 0.050; float stand = smoothstep(w, w * 0.8, abs(q.x - x)) * step(q.y, 0.34 - 0.18 * mod(float(i), 2.0)); c = mix(c, vec3(0.10, 0.27, 0.34), stand * 0.85); c += vec3(0.5, 0.95, 0.9) * stand * smoothstep(0.02, 0.0, abs(q.y - 0.12)) * 0.6; }
    c = mix(c, vec3(0.16, 0.36, 0.38) * (0.7 + 0.6 * texture2D(waves, vec2(q.x, 1.0) / min(-0.05, q.y + 0.25) * 0.05 + time * 0.004).r), smoothstep(-0.36, -0.42, q.y));
  } else {
    // A street at night, wet, with too many signs: two rows of houses that go away from here, and the crossing's glow at the end.
    vec2 q = look.xy / look.z; float far = clamp(1.0 - abs(q.x) * 1.15, 0.0, 1.0);
    c = mix(vec3(0.95, 0.42, 0.62), vec3(0.17, 0.07, 0.30), smoothstep(-0.1, 0.75, q.y + abs(q.x) * 0.25));
    // Along a side everything is as big as it is near.
    float near = max(0.16, abs(q.x)), along = 1.0 / near, high = q.y / near, col = floor(along * 1.6 + step(0.0, q.x) * 31.0), top = 1.0 + 0.9 * fract(sin(col * 91.7) * 43.1);
    float wall = smoothstep(0.02, -0.02, high - top) * smoothstep(0.17, 0.2, abs(q.x)); vec2 pane = vec2(fract(along * 6.4), fract(high * 4.0)), which = vec2(floor(along * 6.4) + step(0.0, q.x) * 57.0, floor(high * 4.0));
    float lit = step(0.56, fract(sin(dot(which, vec2(12.9, 78.2))) * 437.5)) * smoothstep(0.18, 0.3, pane.x) * smoothstep(0.95, 0.83, pane.x) * smoothstep(0.24, 0.34, pane.y) * smoothstep(0.92, 0.8, pane.y) * step(-0.2, high) * smoothstep(7.0, 2.0, along);
    c = mix(c, mix(vec3(0.10, 0.05, 0.18), vec3(0.42, 0.16, 0.36), smoothstep(1.5, 5.5, along)), wall);
    c += mix(vec3(1.0, 0.72, 0.30), vec3(0.95, 0.35, 0.70), fract(col * 0.37)) * lit * wall * 0.62;
    // The street, with slime in its puddles and the sky in the rest.
    float road = smoothstep(-0.17, -0.2, q.y), wet_ = texture2D(waves, vec2(q.x, 0.6) / min(-0.05, q.y) * 0.12).g;
    c = mix(c, mix(vec3(0.13, 0.08, 0.22), vec3(0.62, 0.30, 0.50), far * far * 0.7) + vec3(0.30, 0.44, 0.06) * smoothstep(0.52, 0.66, wet_), road);
  }
  float rim = smoothstep(0.80, 1.0, r), foam = texture2D(waves, vUV * 0.8 + time * 0.02).r;
  c += (side < 0.5 ? vec3(0.45, 0.95, 0.95) : vec3(1.0, 0.55, 0.85)) * (rim * rim * 0.75 * (0.6 + foam) + pow(texture2D(waves, vUV * 0.33 - time * 0.008).r, 5.0) * 0.55 + 0.5 * touch * (1.0 - r));
  gl_FragColor = vec4(c, 1.0);
}`

/** Waves in red (light at the seams between them), two sorts of grain, and those seams alone, thin as cracks. It repeats, and is made once. */
function wavePicture(scene: Scene): RawTexture {
  const size = 256, cells = 7, data = new Uint8Array(size * size * 4), points: [number, number][] = [], lose = (n: number) => { const s = Math.sin(n * 127.1 + 11.3) * 43758.5453; return s - Math.floor(s) }
  for (let i = 0; i < cells * cells; i++) points.push([lose(i * 2), lose(i * 2 + 1)])
  /** Noise that meets itself at the edges. */
  const round = (x: number, y: number, n: number, off: number) => { const u = x * n, v = y * n, fx = x, fy = y; return (noise(u + off, v) * (1 - fx) + noise(u - n + off, v) * fx) * (1 - fy) + (noise(u + off, v - n) * (1 - fx) + noise(u - n + off, v - n) * fx) * fy }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size * cells, v = y / size * cells, i = Math.floor(u), k = Math.floor(v); let one = 9, two = 9
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p = points[((k + b + cells) % cells) * cells + (i + a + cells) % cells]!, d = Math.hypot(i + a + p[0] - u, k + b + p[1] - v); if (d < one) { two = one; one = d } else if (d < two) two = d }
    const at = (y * size + x) * 4, s = x / size, t = y / size
    data[at] = 255 * Math.min(1, one * 0.95); data[at + 1] = 255 * Math.min(1, round(s, t, 5, 0) * 0.55 + round(s, t, 13, 40) * 0.3 + round(s, t, 31, 90) * 0.15); data[at + 2] = 255 * Math.min(1, round(s, t, 8, 170) * 0.5 + round(s, t, 22, 210) * 0.5); data[at + 3] = 255 * Math.max(0, 1 - (two - one) / 0.13)
  }
  const texture = RawTexture.CreateRGBATexture(data, size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE)
  texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE; texture.anisotropicFilteringLevel = 4
  return texture
}

const NOWHERE = new Array<number>(TRAIL * 4).fill(-99)
const RUIN = ['ruinA', 'ruinB', 'ruinToneA', 'ruinToneB']
type Extra = { uniforms?: string[]; samplers?: string[]; attributes: string[]; blend?: number; both?: boolean }
export class AbyssPaint {
  readonly stone: ShaderMaterial
  /** For the pieces: one brightens while somebody points at it. */
  readonly living: ShaderMaterial
  readonly fish: ShaderMaterial
  readonly swimmer: ShaderMaterial
  readonly jelly: ShaderMaterial
  readonly mote: ShaderMaterial
  readonly shaft: ShaderMaterial
  readonly dome: ShaderMaterial
  readonly waves: RawTexture
  private readonly made: ShaderMaterial[] = []
  private readonly scene: Scene
  constructor(scene: Scene, home: Vector3, schools: number) {
    this.scene = scene; this.waves = gateWaves(scene)
    const solid = ['position', 'normal', 'color', 'own'], twelve = ['noteTones', 'notes']
    this.stone = this.make('stone', STONE_VERTEX, STONE, { attributes: solid, uniforms: [...twelve, 'open', ...RUIN] })
    this.living = this.make('living', LIVING_VERTEX, LIVING, { attributes: [...solid, 'tint'], uniforms: [...twelve, 'swell', 'dance', 'pearls', 'glitter'], both: true })
    this.fish = this.make('fish', FISH_VERTEX(schools), SWIMMER, { attributes: [...solid, 'place'], uniforms: ['middles', 'rounds', 'looks', 'handCurrent', 'figures', 'wears', 'spreads', 'stages', 'tune', 'startle', 'spiral', 'turned'], both: true })
    this.swimmer = this.make('swimmer', SWIMMER_VERTEX, SWIMMER, { attributes: [...solid, 'tint'] })
    this.jelly = this.make('jelly', JELLY_VERTEX, JELLY, { attributes: [...solid, 'tint', 'lit'], uniforms: ['swell'], blend: Constants.ALPHA_PREMULTIPLIED, both: true })
    this.mote = this.make('mote', MOTE_VERTEX, MOTE, { attributes: ['position', 'color', 'own', 'kind', 'bed'], uniforms: [...twelve, 'across', 'above', 'spark', 'swell', 'share', 'rising', 'puffs', 'wonder', 'pearls', 'trail', 'handPull', 'handBurst', 'handRing', 'handRingWay', 'handWhirl', 'handWhirlWay', 'handSigns', 'handTone'], blend: Constants.ALPHA_ONEONE, both: true })
    this.shaft = this.make('shaft', SHAFT_VERTEX, SHAFT, { attributes: ['position', 'own', 'kind'], uniforms: ['share', 'opened'], blend: Constants.ALPHA_ONEONE, both: true })
    this.dome = this.make('dome', DOME_VERTEX, DOME, { attributes: ['position'], uniforms: ['moon', 'surface'], both: true })
    for (const material of this.made) { material.setVector3('home', home); material.setTexture('waves', this.waves); material.setVector3('heart', new Vector3(...HEART)); material.setVector4('lamp', { x: 0, y: -99, z: 0, w: 0 } as never) }
    this.show(DARK)
    for (const material of [this.stone, this.living, this.mote]) { material.setArray3('noteTones', new Array(36).fill(1)); material.setFloats('notes', new Array(12).fill(0)) }
    this.stone.setFloat('open', 0); this.all('swell', 0); this.all('spark', 0); this.all('share', 1)
    this.fish.setArray4('spreads', SCHOOLS.flatMap(s => [s.spread[2], figureSize(s), 0, 0])); this.fish.setArray4('stages', STAGES.flatMap(at => [...at, 0]))
  }
  /** A stone of its own, so that it can light up by itself. */
  another(name: string): ShaderMaterial { const m = this.make(name, STONE_VERTEX, STONE, { attributes: ['position', 'normal', 'color', 'own'], uniforms: ['noteTones', 'notes', 'open', ...RUIN] }); m.setTexture('waves', this.waves); m.setFloat('open', 0); for (const ruin of ['ruinA', 'ruinB']) m.setVector4(ruin, Vector4.Zero()); return m }
  /** One of the finished pieces, with its own picture. */
  piece(name: string, picture: Texture): ShaderMaterial { const m = this.make('piece-' + name, PIECE_VERTEX, PIECE, { attributes: ['position', 'normal', 'uv', 'slot'], uniforms: ['tones', 'lits', 'open'], samplers: ['picture'] }); m.setTexture('waves', this.waves); m.setTexture('picture', picture); m.setFloat('open', 0); m.setFloats('lits', [0, 0, 0, 0, 0, 0]); return m }
  /** The same for one that is made later: where the world is, the waves and the house lights. */
  ready(material: ShaderMaterial, home: Vector3) { material.setVector3('home', home); material.setTexture('waves', this.waves); material.setVector3('heart', new Vector3(...HEART)); material.setVector4('lamp', new Vector4(0, -99, 0, 0)); showOn([material], DARK); return material }
  make(name: string, vertexSource: string, fragmentSource: string, { attributes, uniforms = [], samplers = [], blend, both }: Extra) {
    const material = new ShaderMaterial('abyss-' + name, this.scene, { vertexSource, fragmentSource }, { attributes, uniforms: [...SHARED, ...uniforms], samplers: ['waves', ...samplers], needAlphaBlending: blend !== undefined })
    if (blend !== undefined) { material.alphaMode = blend; material.disableDepthWrite = true }
    if (both) material.backFaceCulling = false
    this.made.push(material)
    return material
  }
  /** A ring that runs out from something struck: where from, how far it has come and how bright it is. */
  mine([x, z]: readonly [number, number], radius: number, lit: number) { const ring = new Vector4(x, z, radius, lit); for (const material of this.made) material.setVector4('mine', ring) }
  all(name: string, value: number) { for (const material of this.made) material.setFloat(name, value) }
  /** What the music does to all of it, once a frame. */
  hear(sea: SeaHearing) {
    const { now, rings, ruins, schools, puffs } = sea, four = (v: readonly number[]) => new Vector4(v[0], v[1], v[2], v[3]), tide = new Vector3(...sea.tide()), song = new Vector3(...sea.color.mix), at = four(rings.radius), lit = four(rings.lit)
    for (const material of this.made) { material.setVector3('tide', tide); material.setFloat('awake', now.awake); material.setVector4('ringsAt', at); material.setVector4('ringsLit', lit); material.setVector3('songTone', song); material.setFloat('day_', now.bright); material.setFloat('dusk', now.dusk) }
    const [a, b] = ruins.map(({ ruin, glow }) => { const { at: [x, z], radius } = AWAKE[ruin]!; return new Vector4(x, z, radius, glow) }) as [Vector4, Vector4]
    this.stone.setVector4('ruinA', a); this.stone.setVector4('ruinB', b); this.stone.setVector3('ruinToneA', new Vector3(...ruins[0].tone)); this.stone.setVector3('ruinToneB', new Vector3(...ruins[1].tone))
    this.dome.setFloat('surface', now.surface); this.living.setFloat('glitter', now.spark); this.living.setVector2('dance', new Vector2(now.danceTurn % 1, now.dance))
    this.fish.setArray4('figures', schools.flatMap(s => [s.from, s.to, s.turn * s.turn * (3 - 2 * s.turn), s.come])); this.fish.setArray4('wears', schools.flatMap(s => [...s.tone, s.worn])); this.fish.setFloats('tune', sea.tune); this.fish.setFloat('startle', now.startle)
    this.mote.setVector2('rising', new Vector2(now.risen, now.climb)); for (const material of [this.mote, this.stone]) material.setVector2('wave', new Vector2(now.wave.radius, now.wave.lit)); this.mote.setArray4('puffs', puffs.flatMap(p => [...p.at, p.age]))
    this.shaft.setVector2('opened', new Vector2(now.wide, now.bright))
    this.all('swell', now.swell); this.mote.setFloat('spark', now.spark)
  }
  /** What somebody's hands do to the plankton, once a frame. */
  hands({ pull, burst, ring, whirl, tone, soft }: SeaHands) {
    const four = ([x, y, z]: readonly [number, number, number], w: number) => new Vector4(x, y, z, w), { mote } = this, goes = ringGoes(ring.age)
    mote.setVector4('handPull', four(pull.at, pull.amount)); mote.setVector4('handBurst', four(burst.at, burst.age < BURST_LIFE ? flungAt(burst.age) * (0.5 + 0.7 * burst.strength) : 0))
    mote.setVector4('handRing', four([0, 1, 2].map(i => ring.at[i]! + ring.way[i]! * (ring.age < RING_LIFE ? goes : 0)) as [number, number, number], ringLit(ring.age, soft) * ring.strength)); mote.setVector4('handRingWay', four(ring.way, ringWide(Math.min(ring.age, RING_LIFE))))
    mote.setVector4('handWhirl', four(whirl.at, whirl.amount)); mote.setVector4('handWhirlWay', four(whirl.way, whirl.radius)); mote.setVector3('handTone', new Vector3(...tone))
    mote.setVector4('handSigns', new Vector4(flungLit(burst.age, soft) * Math.min(1, 0.45 + burst.strength), drifting(burst.age, BURST_LIFE), drifting(ring.age, RING_LIFE), whirl.turn))
  }
  /** What a rare event does to what is there already, once a frame. */
  wonder({ now, trail, shadow }: { now: SeaWonders['now']; trail: SeaWonders['trail']; shadow: readonly number[] }) {
    const under = new Vector4(...shadow as [number, number, number, number]), cast = new Vector2(7.5, 0.62 * now.flee), pearls = new Vector2(now.pearls, now.spawned), rise = 0.05 + 0.40 * now.moon, flat = Math.cos(rise)
    for (const material of this.made) { material.setFloat('night', now.night); material.setVector4('under', under); material.setVector2('cast_', cast) }
    this.fish.setFloat('spiral', now.spiral); this.fish.setFloat('turned', now.turned); this.living.setVector2('pearls', pearls); this.dome.setVector4('moon', new Vector4(0.03 * flat, Math.sin(rise), flat, now.night))
    this.mote.setVector4('wonder', new Vector4(now.spiral, now.snow, now.turned, 0)); this.mote.setVector2('pearls', pearls); this.mote.setArray4('trail', trail.length ? trail.flat() : NOWHERE)
  }
  /** A theatre screen, or none: the lights go down round it, its own light falls, and nothing swims across it. */
  show(light: ShowLight) { showOn(this.made, light) }
  /** Whether one of them could not be made on this device, and which. */
  broken(): string { return this.made.filter(m => m.getEffect()?.getCompilationError()).map(m => m.name).join() }
  dispose() { for (const material of this.made) material.dispose() }
}
/** The skin of one gate. `yaw`: the side it is looked at from. */
export function gateSkin(scene: Scene, side: 0 | 1, yaw: number): ShaderMaterial {
  const material = new ShaderMaterial('abyss-gate-' + side, scene, { vertexSource: GATE_VERTEX, fragmentSource: GATE }, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'time', 'eye', 'side', 'facing', 'touch'], samplers: ['waves'] })
  material.setFloat('side', side); material.setVector2('facing', { x: Math.sin(yaw), y: Math.cos(yaw) } as never); material.setFloat('touch', 0); material.setFloat('time', 0)
  material.backFaceCulling = false
  // Each eye looks through it from where it is, or the far side would be a picture on a plate.
  material.onBindObservable.add(() => { const eye = scene.activeCamera?.globalPosition; if (eye) material.getEffect()?.setVector3('eye', eye) })
  return material
}
let sheet: { scene: Scene; texture: RawTexture } | null = null
/** The picture of the waves, one for the sanctuary and both gates. */
export function gateWaves(scene: Scene) { if (sheet?.scene !== scene) sheet = { scene, texture: wavePicture(scene) }; return sheet.texture }
