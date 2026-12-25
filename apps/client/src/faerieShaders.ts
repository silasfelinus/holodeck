// How the Faerie Frequency is drawn (Conductor resonance-worlds t-016, t-017): an evening that
// has gone on for some hundred years. Nothing is lit live. The last of the sun is behind the
// oak, the moon stands over the arch, and everything further off is a little more the colour of
// the air. Surfaces are laid in two tones with a soft edge, as with a brush.
import { Constants, RawTexture, ShaderMaterial, Vector2, Vector3, Vector4 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { CLOUDS } from '../../../packages/faerie/effects.ts'
import { CLOUD_LIFE, HEART, PETAL_LIFE, RING_LIFE, RING_SPEED, RINGS } from '../../../packages/faerie/hearing.ts'
import type { GlenHearing } from '../../../packages/faerie/hearing.ts'
import { FAIRIES, FOLK, LIGHTS } from '../../../packages/faerie/life.ts'
import { OAK, POOL } from '../../../packages/faerie/plan.ts'
import { LIT } from '../../../packages/faerie/shapes.ts'
import type { GlenWonders } from '../../../packages/faerie/wonders.ts'
import { gateWaves } from './abyssShaders'
import { DARK, SHOW, SHOW_UNIFORMS, showOn } from './theatreLight'
import type { ShowLight } from './theatreLight'

const f3 = (v: readonly number[]) => `vec3(${v.map(n => n.toFixed(4)).join(', ')})`
const unit = (v: readonly number[]) => { const l = Math.hypot(...v); return v.map(n => n / l) }
export const MOON = unit([-0.42, 0.80, -0.42]), DUSK = unit([0.10, 0.12, 0.98])
/** Every light with a place of its own: fairies, then the lanterns of the acorn folk, then moths. */
export const HALOS = FAIRIES + FOLK + 3
const AIR = `
const vec3 MOON = ${f3(MOON)}; const vec3 DUSK = ${f3(DUSK)};
// The song's colour without any light of its own; how far the rare events have changed the evening: the Gathering dims it, the Grove lights it.
uniform vec3 tide; uniform float mist; uniform vec2 mood;
/** The air that way, as far as one can see. */
vec3 air(vec3 d) {
  float up = d.y, west = max(0.0, dot(d, DUSK));
  vec3 c = mix(vec3(0.105, 0.225, 0.235), vec3(0.050, 0.105, 0.190), smoothstep(-0.05, 0.75, up));
  c += vec3(0.62, 0.30, 0.20) * pow(west, 5.0) * smoothstep(0.62, -0.05, up) * 0.62 + vec3(0.22, 0.13, 0.17) * pow(west, 1.6) * smoothstep(0.7, 0.0, up) * 0.55;
  c = max(vec3(0.0), c + tide * 0.17); c *= 1.0 - 0.42 * mood.x; return c + vec3(0.09, 0.08, 0.02) * mood.y;
}
vec3 aired(vec3 colour, vec3 p, vec3 from) { vec3 way = p - from; float far = length(way); return mix(colour, air(way / max(far, 0.001)), 1.0 - exp(-max(0.0, far - 3.0) * (0.021 + 0.012 * mist))); }
uniform vec4 lampA; uniform vec4 lampB; uniform vec4 lampC;
vec3 lampOn(vec4 lamp, vec3 tone, vec3 p, vec3 n) { vec3 to = lamp.xyz - p; float near = dot(to, to); return tone * lamp.w * (0.35 + 0.65 * max(0.0, dot(n, to) / sqrt(near + 0.01))) / (1.0 + near * 0.42); }
/** All the light that falls on something: from the sky, from the moss, from the moon in two tones, from the dusk along its edge, and from three lanterns. */
vec3 evening(vec3 p, vec3 n, vec3 v) {
  float up = n.y * 0.5 + 0.5, moon = dot(n, MOON), back = pow(1.0 - max(0.0, dot(n, v)), 3.0) * max(0.0, dot(-v, DUSK));
  vec3 light = mix(vec3(0.200, 0.250, 0.210), vec3(0.400, 0.560, 0.620), up) + vec3(0.40, 0.56, 0.62) * smoothstep(-0.04, 0.30, moon) * (0.72 + 0.28 * moon) + vec3(0.72, 0.40, 0.24) * (max(0.0, dot(n, DUSK)) * 0.36 + back * 0.9);
  light *= 1.0 - 0.40 * mood.x; light += vec3(0.30, 0.26, 0.10) * mood.y;
  return light + lampOn(lampA, vec3(1.25, 0.82, 0.44), p, n) + lampOn(lampB, vec3(1.15, 0.80, 0.52), p, n) + lampOn(lampC, vec3(1.0, 0.86, 0.60), p, n);
}
vec3 kept(vec3 c) { return c / max(1.0, max(c.r, max(c.g, c.b)) * 0.96); }`
const LAMPS = `uniform vec3 noteTones[12]; uniform float notes[12]; uniform float caps[12]; uniform vec3 vein; uniform vec2 stones; uniform float awake; uniform float time;
/** What a glowing vertex shines with: whose light it is, and how far along that light it lies. */
vec3 lamp(vec3 colour, float who, float along, float seed) {
  float rest = mix(0.42 + 0.50 * pow(0.5 + 0.5 * sin(time * 0.42 - who * 0.5236), 3.0), 0.26, awake);
  if (who < -0.5) return colour * 0.55;
  if (who < 11.5) { int i = int(who + 0.5); return mix(colour, noteTones[i], 0.70) * (rest + notes[i] * 1.35); }
  if (who < 23.5) { int i = int(who - 11.5); float low = mix(0.36 + 0.44 * pow(0.5 + 0.5 * sin(time * 0.55 - who * 0.36), 4.0), 0.20, awake); return mix(colour, noteTones[i], 0.82) * (low + caps[i] * 1.6); }
  // Light in the veins: it stands as high as it has climbed, brightest where it is climbing.
  if (who < ${(LIT.vein + 0.5).toFixed(1)}) { float top = vein.x * 1.25 - along, run = exp(-top * top * 60.0); return mix(colour, vec3(1.0, 0.86, 0.52), 0.4) * (0.05 + smoothstep(-0.02, 0.10, top) * (0.55 + 0.45 * sin(along * 14.0 - time * 1.6 + seed)) * vein.y + run * vein.y * 1.3 * step(0.02, vein.x)); }
  if (who < ${(LIT.stone + 0.5).toFixed(1)}) { float d = fract(stones.x - along + 0.5) - 0.5; return colour * (0.10 + 0.10 * rest + stones.y * 1.1 * exp(-d * d * 190.0) + (1.0 - awake) * 0.14 * (0.5 + 0.5 * sin(time * 0.7 - along * 9.0))); }
  return colour * (0.62 + 0.14 * sin(time * 0.8 + seed));
}`
const INSTANCES = `#ifdef INSTANCES
attribute vec4 tint;
#endif
#include<instancesDeclaration>`
/** Whether it is one of many copies or stands alone. */
const PLACED = `#include<instancesVertex>
#ifdef INSTANCES
  vec4 own4 = tint;
#else
  vec4 own4 = vec4(1.0, 1.0, 1.0, -1.0);
#endif`

const SOLID_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own;
${INSTANCES}
uniform mat4 viewProjection; uniform vec3 home;
${LAMPS}
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit;
void main() {
  ${PLACED}
  vec4 at = finalWorld * vec4(position, 1.0); vP = at.xyz - home; vN = normalize(mat3(finalWorld) * normal); vC = vec4(color.rgb * own4.rgb, color.a);
  float who = own.x; if (own4.a > -0.5 && who > -0.5 && who < 11.5) who = mod(who + own4.a, 12.0);
  vLit = lamp(color.rgb, who, own.y, finalWorld[3].x + position.x * 0.3); vLit /= max(1.0, max(vLit.r, max(vLit.g, vLit.b)) * 0.92);
  gl_Position = viewProjection * at;
}`
const SOLID = `precision highp float;
uniform vec3 eye; uniform sampler2D waves; uniform vec2 wave; uniform vec3 songTone; uniform vec4 hand; uniform float aimed;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit;
${AIR}${SHOW}
void main() {
  vec3 n = normalize(vN), v = normalize(eye - vP), a = abs(n); vec2 q = a.y > 0.62 ? vP.xz : a.x > a.z ? vP.zy * vec2(1.0, 0.34) : vP.xy * vec2(1.0, 0.34);
  // Laid on with a wide brush, and gone over with a small one.
  float wide = texture2D(waves, q * 0.11).g, fine = texture2D(waves, q * 0.47 + 0.3).b, cut = texture2D(waves, q * 0.9).g; vec3 own = vC.rgb * (0.70 + 0.44 * smoothstep(0.38, 0.60, wide) + 0.26 * smoothstep(0.42, 0.58, fine)) * (0.90 + 0.2 * cut);
  vec3 colour = own * (evening(vP, n, v) + fromShow(vP, n));
  // Under the leaves the moon comes through in spots, and a wave of the music goes over the ground.
  if (a.y > 0.8) { float spot = texture2D(waves, vP.xz * 0.045 + vec2(0.004 * sin(vP.x), 0.0)).b; colour *= 0.80 + 0.42 * smoothstep(0.42, 0.62, spot); float k = max(0.0, 1.0 - abs(length(vP.xz - ${f3(HEART)}.xz) - wave.x) / 1.3); colour += (songTone * 0.30 + vec3(0.05, 0.07, 0.03)) * k * k * wave.y * (0.4 + wide); }
  colour = mix(colour, vLit, clamp(vC.a, 0.0, 1.0)) + vLit * vC.a * 0.35 + vC.rgb * aimed * 0.35;
  gl_FragColor = vec4(aired(kept(colour), vP, eye) * houseLights(vP, eye), 1.0);
}`

/** What grows, in copies. \`tint\`: its colour, and the note that lights it or -1. \`kind\` 0 leaves, 1 grass, 2 ferns, 3 flowers. */
const GROWS_VERTEX = (opens: boolean) => `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own; ${opens ? 'attribute vec3 opened;' : ''}
${INSTANCES}
uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform float kind; uniform vec2 wave; uniform float ferns; uniform vec3 leaves; uniform float bloom; uniform float blooms[12]; uniform vec4 touched[3]; uniform vec2 mood; uniform float sway;
${LAMPS}
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit;
void main() {
  vec3 shape_ = position; float opening = 0.0;
  ${PLACED}
  vec3 foot = finalWorld[3].xyz - home; float tall = length(finalWorld[1].xyz), seed = fract(foot.x * 3.7 + foot.z * 1.3); int which = int(max(0.0, own4.a) + 0.5);
  float heard = own4.a > -0.5 ? blooms[which] : 0.0, near = 0.0; for (int i = 0; i < 3; i++) near = max(near, touched[i].w * smoothstep(0.75, 0.18, length(foot.xz - touched[i].xz)));
  ${opens ? `// Shut in the quiet, but for one here and there; every note opens its own.
  float quiet = 0.10 + 0.30 * smoothstep(0.72, 0.95, seed) + 0.06 * sin(time * 0.35 + seed * 6.0); opening = clamp(max(mix(quiet, 0.22 + 0.10 * seed, awake) + heard * 1.05, max(near, mood.y * 0.95)), 0.0, 1.0); opening = opening * opening * (3.0 - 2.0 * opening); shape_ = mix(position, opened, opening);` : ''}
  if (kind > 1.5 && kind < 2.5) { float roll = (1.0 - clamp(0.52 + ferns * 0.55 + 0.06 * sin(time * 0.4 + seed * 6.0), 0.0, 1.0)) * own.y; float a = roll * 1.5; shape_.xz *= 1.0 - 0.55 * roll * own.y; shape_.y += 0.34 * roll * (1.0 - own.y) + 0.10 * sin(a * 3.0) * roll; }
  vec3 at = (finalWorld * vec4(shape_, 1.0)).xyz - home;
  float t = time * 0.75 + foot.x * 0.17 + foot.z * 0.11, reach = own.x * tall, gust = (0.5 + 0.5 * sin(time * 0.21 + foot.x * 0.05 - foot.z * 0.08));
  at.x += reach * (sin(t + own.y * 1.3) * (0.30 + 0.5 * gust) + 0.12 * sin(t * 3.7 + own.y * 5.0 + seed * 9.0)) * sway; at.z += reach * (cos(t * 0.83) * 0.26 + 0.11 * sin(t * 4.1 + own.y * 4.0 + seed * 5.0)) * sway;
  if (kind > 1.5 && kind < 2.5) at.x += reach * ferns * 0.9 * sin(time * 1.6 + foot.z * 0.3);
  // The wave that goes through the grass; it bows outward and comes up again.
  vec2 out_ = foot.xz - ${f3(HEART)}.xz; float far = length(out_) + 0.01, k = max(0.0, 1.0 - abs(far - wave.x) / 1.5) * wave.y; at.xz += out_ / far * k * min(reach * 3.4, 0.24); at.y -= k * reach * 0.5;
  // It gives way to whoever comes through.
  if (kind > 0.5) { vec2 off = foot.xz - eye.xz; float d = length(off) + 0.01; at.xz += off / d * min(1.0, own.x * 9.0) * smoothstep(0.75, 0.15, d) * 0.20; }
  vP = at; vN = normalize(mat3(finalWorld) * normal); vC = vec4(color.rgb * (own.y < -0.5 ? vec3(1.0) : own4.rgb), color.a);
  if (kind < 0.5) {
    // The band of light in the leaves, as high as the tune lies; and all of them when the grove wakes.
    float high = (at.y - 8.0) / 8.5, band = exp(-(high - leaves.y) * (high - leaves.y) * 14.0) * leaves.x; vec3 tone = mix(vec3(1.0, 0.92, 0.60), noteTones[which], 0.62);
    vLit = tone * (band * 0.95 + mood.y * (0.35 + 0.25 * sin(time * 1.3 + foot.x * 0.4 + foot.z * 0.3))); vC.a = color.a * 1.6 * min(1.0, band + mood.y) + 0.10 * (band + mood.y);
  } else if (kind < 1.5) { vLit = noteTones[which] * heard + vec3(0.9, 1.0, 0.6) * k; vC.a = own4.a > -0.5 ? smoothstep(0.8, 1.0, own.y) * (0.25 + 0.75 * heard) : 0.0; vC.rgb = mix(vC.rgb, vec3(1.0, 0.94, 0.84), own4.a > -0.5 ? smoothstep(0.85, 1.0, own.y) : 0.0); vC.a = max(vC.a, k * 0.4 * own.y); }
  else if (kind < 2.5) { vLit = mix(vec3(0.6, 1.0, 0.7), noteTones[which], 0.6) * (heard * 0.8 + 0.12); vC.a = smoothstep(0.55, 1.0, own.y) * heard * 0.75; }
  else { float inside = own.y < -0.5 ? 0.0 : 1.0; vLit = mix(own4.rgb, noteTones[which], 0.55 * min(1.0, heard * 1.3)) * (0.34 + 0.40 * opening + heard * 0.55 + near * 0.5); vC.a *= inside * (0.55 + opening * 1.05); if (color.a > 0.95) { vLit = vec3(1.0, 0.92, 0.66) * (0.42 + 0.9 * opening); vC.a = 1.0; } }
  vLit /= max(1.0, max(vLit.r, max(vLit.g, vLit.b)) * 0.92);
  gl_Position = viewProjection * vec4(at + home, 1.0);
}`
const GROWS = `precision highp float;
uniform vec3 eye; uniform float kind; uniform sampler2D waves;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit;
${AIR}${SHOW}
void main() {
  vec3 n = normalize(vN), v = normalize(eye - vP); float through = pow(max(0.0, dot(-v, DUSK)), 3.0);
  // The dabs of a brush, larger on leaves.
  float dab = texture2D(waves, (kind < 0.5 ? vP.xy * vec2(0.17, 0.21) + vP.z * 0.13 : vP.xz * 0.5 + vP.y * 0.4)).b; vec3 own = vC.rgb * (kind < 0.5 ? 0.72 + 0.50 * smoothstep(0.40, 0.58, dab) : 0.88 + 0.24 * dab);
  vec3 light = evening(vP, n, v) + fromShow(vP, n) + vec3(0.80, 0.52, 0.22) * through * (kind < 0.5 ? 0.22 : 0.5);
  vec3 colour = mix(own * light, vLit * (0.8 + 0.4 * dab), clamp(vC.a, 0.0, 1.0) * 0.9) + vLit * vC.a * 0.30;
  gl_FragColor = vec4(aired(kept(colour), vP, eye) * houseLights(vP, eye), 1.0);
}`

/** The oak's eyes. \`own\` is across and up, -1 to 1; \`wake\` how far they are open, \`gaze\` where they look, across and up. */
const EYE_VERTEX = `precision highp float;
attribute vec3 position; attribute vec2 own; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; varying vec3 vP; varying vec2 vUV;
void main() { vec4 at = world * vec4(position, 1.0); vP = at.xyz - home; vUV = own; gl_Position = viewProjection * at; }`
const EYE = `precision highp float;
uniform vec3 eye; uniform float wake; uniform vec2 gaze; uniform float time; uniform sampler2D waves; varying vec3 vP; varying vec2 vUV;
${AIR}${SHOW}
void main() {
  float x = vUV.x, y = vUV.y, edge = 0.80 * (1.0 - x * x * 0.92); if (abs(y) > edge + 0.10 || abs(x) > 0.985) discard;
  vec3 n = normalize(vec3(x * 0.4, y * 0.4 + 0.2, -1.0)), v = normalize(eye - vP), light = evening(vP, n, v) + fromShow(vP, n); float grain = texture2D(waves, vP.xy * vec2(0.5, 0.9)).g;
  // Upper and lower lid come together a little under the middle.
  float shut = -0.16 * (1.0 - x * x), top = mix(shut, edge * 0.62 - 0.06 * x * x, wake), low = mix(shut, -edge * 0.74, wake); vec3 skin = vec3(0.37, 0.38, 0.26) * (0.70 + 0.55 * grain) * light * (0.72 + 0.28 * smoothstep(0.0, 0.25, abs(y - (y > shut ? top : low))));
  vec3 colour = skin;
  if (y < top && y > low) {
    vec2 q = vec2(x * 1.24, y) - gaze * vec2(0.34, 0.22); float r = length(q), a = atan(q.y, q.x), iris = smoothstep(0.50, 0.47, r), pupil = smoothstep(0.215, 0.185, r);
    vec3 ball = vec3(0.98, 0.90, 0.72) * (0.62 + 0.25 * light.g), ring = mix(vec3(1.0, 0.72, 0.26), vec3(0.62, 0.92, 0.42), smoothstep(0.24, 0.46, r)) * (0.82 + 0.26 * sin(a * 22.0 + 3.0 * sin(a * 5.0)) * smoothstep(0.2, 0.3, r)) * (0.75 + 0.45 * wake);
    colour = mix(ball, ring, iris); colour = mix(colour, vec3(0.09, 0.06, 0.05), pupil); colour *= 1.0 - 0.45 * smoothstep(0.46, 0.50, r) * smoothstep(0.55, 0.50, r);
    colour += vec3(1.0, 0.97, 0.88) * (smoothstep(0.105, 0.07, length(q - vec2(-0.13, 0.17))) + 0.6 * smoothstep(0.055, 0.03, length(q - vec2(0.12, -0.13)))); colour *= 0.55 + 0.45 * smoothstep(0.0, 0.20, top - y);
  } else colour *= 1.0 - 0.55 * smoothstep(0.05, 0.0, min(abs(y - top), abs(y - low)));
  gl_FragColor = vec4(aired(kept(colour), vP, eye) * houseLights(vP, eye), 1.0);
}`

/** The pool: the sky lies in it, broken by every ring. */
const WATER_VERTEX = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; varying vec3 vP; void main() { vec4 at = world * vec4(position, 1.0); vP = at.xyz - home; gl_Position = viewProjection * at; }`
const WATER = `precision highp float;
uniform vec3 eye; uniform float time; uniform sampler2D waves; uniform vec4 rings[${RINGS}]; uniform vec3 songTone; uniform vec3 noteTones[12]; uniform float notes[12]; varying vec3 vP;
${AIR}${SHOW}
void main() {
  vec2 p = vP.xz, slope = (vec2(texture2D(waves, p * 0.16 + time * 0.006).g, texture2D(waves, p.yx * 0.19 - time * 0.005).g) - 0.5) * 0.10; float crest = 0.0;
  for (int i = 0; i < ${RINGS}; i++) { vec2 d = p - rings[i].xy; float r = length(d) + 0.001, age = rings[i].z, lit = rings[i].w, off = r - age * ${RING_SPEED.toFixed(2)}, fade = lit * smoothstep(0.0, 0.10, age) * (1.0 - age / ${RING_LIFE.toFixed(2)}); float k = exp(-off * off * 9.0) * fade; slope += d / r * cos(off * 11.0) * k * 0.42; crest += k * (0.5 + 0.5 * sin(off * 11.0 + 1.5)); }
  vec3 v = normalize(eye - vP), n = normalize(vec3(-slope.x, 1.0, -slope.y)), d = reflect(-v, n); d.y = abs(d.y); float turned = pow(1.0 - max(0.0, dot(n, v)), 3.0);
  float moon = max(0.0, dot(d, MOON)); vec3 sky = air(d) * 1.35 + vec3(0.80, 0.90, 1.0) * (pow(moon, 900.0) * 1.6 + pow(moon, 60.0) * 0.16);
  // Trees round it stand on their heads in it.
  float trunk = smoothstep(0.52, 0.60, texture2D(waves, vec2(atan(d.x, d.z) * 0.45, 0.31)).g) * smoothstep(0.75, 0.30, d.y); sky *= 1.0 - 0.55 * trunk;
  float star = step(0.985, fract(sin(dot(floor(d.xz * 70.0), vec2(12.9898, 78.233))) * 43758.5453)) * smoothstep(0.55, 0.9, d.y); sky += vec3(0.7, 0.8, 0.9) * star * 0.6;
  vec3 deep = vec3(0.045, 0.165, 0.175) + songTone * 0.07; int which = int(mod(floor((atan(p.x - ${POOL.at[0].toFixed(2)}, p.y - ${POOL.at[2].toFixed(2)}) / 6.2831853 + 0.5) * 12.0), 12.0));
  vec3 colour = mix(deep, sky, 0.36 + 0.60 * turned) + (songTone * 0.75 + noteTones[which] * notes[which] * 0.6 + vec3(0.14, 0.24, 0.24)) * crest + lampOn(lampC, vec3(1.0, 0.86, 0.6), vP, n) * 0.25 + fromShow(vP, n) * 0.35;
  gl_FragColor = vec4(aired(kept(colour), vP, eye) * houseLights(vP, eye), 1.0);
}`

/** Whoever flies, in copies: \`tint\` is what it is lit with, and how much. */
const FLYER_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own;
${INSTANCES}
uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform float flap; varying vec3 vP; varying vec4 vC;
void main() {
  ${PLACED}
  vec3 p = position; float seed = finalWorld[3].x * 0.7 + own4.a;
  // A wing turns about her back; the lower pair a little after the upper.
  if (own.y > 0.5) { float a = sin(time * flap - own.y * 0.7 + own4.r * 9.0) * (flap > 20.0 ? 0.75 : 0.55 + 0.25 * sin(time * 0.6 + own4.r * 5.0)) - 0.15, side = sign(p.x), r = abs(p.x); p.x = side * r * cos(a); p.z += r * sin(a) * (flap > 20.0 ? 1.0 : -1.0); }
  vP = (finalWorld * vec4(p, 1.0)).xyz - home; vC = vec4(mix(color.rgb, color.rgb * own4.rgb * 1.25, own.y > 0.5 ? 0.85 : 0.35), color.a * (0.55 + 0.6 * own4.a));
  gl_Position = viewProjection * vec4(vP + home, 1.0);
}`
const FLYER = `precision highp float;
uniform vec3 eye; varying vec3 vP; varying vec4 vC;
${AIR}${SHOW}
void main() { if (goneForShow(vP, eye, gl_FragCoord.xy)) discard; gl_FragColor = vec4(aired(kept(vC.rgb * (0.45 + 0.75 * vC.a)), vP, eye) * houseLights(vP, eye), 1.0); }`

/** Every small light, and what is only air: \`kind\` says which. */
const MOTE_VERTEX = `precision highp float;
attribute vec3 position; attribute vec4 color; attribute vec2 own; attribute vec4 kind;
uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform vec3 across; uniform vec3 above; uniform float spark; uniform float share; uniform vec4 clouds[${CLOUDS}]; uniform vec4 cloudTones[${CLOUDS}]; uniform vec4 halos[${HALOS}]; uniform vec4 haloTones[${HALOS}];
uniform vec4 gather; uniform vec2 petals; uniform vec2 opened; uniform vec3 pointer; uniform float pointing; uniform float creatures;
${LAMPS}${AIR}${SHOW}
varying vec2 vUV; varying vec4 vC; varying float vKind;
/** Where a light of the Fairy Gathering is (life.ts, gatherAt). */
vec3 gathered(float u, float v) {
  float lane = floor(v * 3.0), s = lane > 0.5 && lane < 1.5 ? -1.0 : 1.0, turn = gather.w, a = u * 6.2831853 + s * turn * (1.0 - 0.18 * lane), weave = sin(a * 6.0 + lane * 2.1 + turn * 2.0), r0 = 5.6 + lane * 0.95 + 0.5 * weave;
  vec3 ring = vec3(sin(a) * r0, 1.15 + lane * 0.75 + 0.35 * cos(a * 6.0 + turn * 2.0), cos(a) * r0);
  float b = u * 31.415927 + turn * 1.6 + lane * 2.0943951, r = 1.15 + 0.55 * sin(u * 9.0 + turn) + 1.6 * pow(1.0 - u, 3.0); vec3 column = vec3(sin(b) * r, 2.2 + u * 6.4, cos(b) * r);
  float petal = floor(u * 12.0), w = (u * 12.0 - petal) * 2.0 - 1.0, out_ = fract(v * 7.3), c = (petal + 0.5) * 0.52359878 + turn * 0.18 + w * 0.24 * sin(3.1415927 * min(1.0, out_ * 1.02)), R = 0.7 + 6.6 * out_; vec3 flower = vec3(sin(c) * R, 7.3 - 2.6 * out_ * out_ + 1.0 * sin(out_ * 3.1415927), cos(c) * R);
  float k = smoothstep(0.0, 1.0, gather.y * 1.6 - u * 0.6), f = smoothstep(0.0, 1.0, gather.z * 1.5 - out_ * 0.5); vec3 at = mix(mix(ring, column, k), flower, f); at.z += ${HEART[2].toFixed(2)}; return at;
}
void main() {
  vec3 at = position, tint = color.rgb; float size = kind.y, light = color.a, seed = kind.w, long_ = 1.0;
  if (kind.x < 0.5) {
    // Fireflies: a few metres of evening that go along with whoever looks.
    vec3 box = vec3(26.0, 7.0, 26.0), mid = vec3(eye.x, 3.4, eye.z); at = position * box + vec3(sin(time * 0.23 + seed * 6.0) * 1.3, sin(time * 0.37 + seed * 9.0) * 0.5, cos(time * 0.19 + seed * 4.0) * 1.3); at = mod(at - mid + box * 0.5, box) - box * 0.5; vec3 q = abs(at / box) * 2.0; at += mid;
    float wink = 0.5 + 0.5 * sin(time * (0.5 + seed * 1.1) + seed * 40.0), on = step(0.55, fract(seed * 13.7 + floor(time * 6.0) * 0.317)); light *= smoothstep(1.0, 0.7, length(q.xz)) * smoothstep(1.0, 0.8, q.y) * smoothstep(0.5, 1.4, length(at - eye)) * step(seed, share) * (0.08 + 0.92 * wink * wink * wink + spark * on * 2.0);
    // Some of them come to a finger that points.
    float comes = pointing * step(0.55, fract(seed * 31.0)); vec3 to = pointer + vec3(sin(time * 2.0 + seed * 50.0), sin(time * 2.7 + seed * 31.0) * 0.7, cos(time * 1.8 + seed * 17.0)) * (0.16 + 0.35 * fract(seed * 7.0)); at = mix(at, to, comes * smoothstep(5.5, 3.0, length(at - to) * (1.0 - 0.6 * comes))); light += comes * 0.35 * step(length(at - pointer), 0.8) * step(seed, share); size *= 1.0 + spark * 0.5;
  } else if (kind.x < 1.5) { int which = int(max(0.0, kind.z) + 0.5); float rest = mix(0.30 + 0.40 * pow(0.5 + 0.5 * sin(time * 0.42 - kind.z * 0.5236), 3.0), 0.14, awake); if (kind.z > 11.5) { int cap = int(kind.z - 11.5); light *= 0.10 + 1.5 * caps[cap]; tint = noteTones[cap]; } else if (kind.z > -0.5) { light *= rest + notes[which] * 1.3; tint = noteTones[which]; } }
  else if (kind.x < 2.5) {
    // Spores, all of a cloud at once: up, out, and slower and slower.
    vec4 cloud = vec4(0.0); for (int i = 0; i < ${CLOUDS}; i++) if (i == int(kind.z + 0.5)) { cloud = clouds[i]; tint = mix(cloudTones[i].rgb, vec3(1.0, 0.95, 0.8), 0.35 * fract(seed * 9.0)); light *= cloudTones[i].w; }
    float t = cloud.w, go = 1.0 - exp(-t * 2.1); at = cloud.xyz + position * vec3(1.25, 0.5, 1.25) * go + vec3(sin(t * 1.4 + seed * 30.0) * 0.16 * t, (1.15 + 0.9 * seed) * go + 0.10 * t, cos(t * 1.2 + seed * 17.0) * 0.16 * t); light *= smoothstep(0.0, 0.06, t) * smoothstep(${CLOUD_LIFE.toFixed(1)}, ${(CLOUD_LIFE * 0.35).toFixed(2)}, t); size *= 0.8 + 0.5 * go;
  } else if (kind.x < 3.5) {
    // The Fairy Gathering: each comes from between the trees when its turn is there.
    float u = position.x, v = position.y, a = seed * 40.0, here = clamp(gather.x * 1.25 - 0.25 * fract(seed * 17.0) , 0.0, 1.0), k = here * here * (3.0 - 2.0 * here); vec3 home_ = vec3(sin(a) * 21.0, 2.0 + 5.0 * fract(seed * 5.0), cos(a) * 21.0), to = gathered(u, v);
    vec3 way = mix(home_, to, k); way += vec3(sin(time * 1.1 + a), sin(time * 1.7 + a * 2.0) * 0.6, cos(time * 0.9 + a)) * (0.10 + 1.6 * k * (1.0 - k)); at = way; int which = int(mod(floor(u * 12.0), 12.0));
    light *= smoothstep(0.0, 0.12, here) * step(seed, max(0.3, share)) * (0.62 + 0.30 * sin(time * 3.0 + a * 3.0) + notes[which] * 0.9) * step(0.02, creatures); tint = mix(vec3(1.0, 0.90, 0.62), noteTones[which], 0.72); size = max(size, length(at - eye) * 0.0108);
  } else if (kind.x < 4.5) { for (int i = 0; i < ${HALOS}; i++) if (i == int(kind.z + 0.5)) { at = halos[i].xyz; light *= halos[i].w; tint = haloTones[i].rgb; size *= haloTones[i].w; } }
  else if (kind.x < 5.5) { at += vec3(sin(time * 0.05 + seed * 6.0) * 1.8, 0.25 * sin(time * 0.09 + seed * 9.0), cos(time * 0.04 + seed * 3.0) * 1.8); tint = air(normalize(at - eye + vec3(0.0, 0.2, 0.0))) * 1.1 + tide * 0.45; light *= (0.30 + 1.0 * mist) * smoothstep(1.5, 7.0, length(at - eye)); }
  else if (kind.x < 6.5) { light *= (0.42 + 0.8 * opened.x) * (1.0 + opened.y) * (1.0 - 0.5 * mood.x) * smoothstep(1.0, 4.5, length(at.xz - eye.xz)); size *= 0.75 + 0.8 * opened.x; long_ = kind.z; tint = vec3(0.60, 0.80, 0.92) + tide * 0.5; }
  else {
    // Petals let go: at the arch first, and all over the glen.
    float t = petals.x - fract(seed * 7.0) * 2.4, fall = t * (0.85 + 0.5 * seed); at = vec3((position.x - 0.5) * 26.0, 9.5 + 3.0 * position.y - fall, (position.z - 0.5) * 30.0) + vec3(sin(t * 1.3 + seed * 30.0), 0.0, cos(t * 1.1 + seed * 11.0)) * 0.7; light *= petals.y * smoothstep(0.0, 0.7, t) * smoothstep(0.02, 0.5, at.y) * (0.65 + 0.35 * sin(t * 5.0 + seed * 9.0)) * smoothstep(${PETAL_LIFE.toFixed(1)}, ${(PETAL_LIFE - 2).toFixed(1)}, petals.x) * step(seed, max(0.3, share));
  }
  float far = length(at - eye); if (kind.x < 4.5 || kind.x > 6.5) light *= exp(-far * 0.018) * smoothstep(0.25, 0.9, far); light *= clearOfShow(at, eye) * houseLights(at, eye);
  vC = vec4(tint, light); vUV = own; vKind = kind.x;
  // A shaft leans with the moon and turns to the eye about its own length; all else faces the eye.
  if (kind.x > 5.5 && kind.x < 6.5) { vec3 side = normalize(cross(MOON, at - eye)); at += MOON * (own.y * 0.5 + 0.5) * long_ + side * own.x * size * (1.2 - 0.35 * own.y); } else at += (across * own.x * (kind.x > 4.5 && kind.x < 5.5 ? 2.6 : 1.0) + above * own.y) * size * step(0.004, light);
  gl_Position = viewProjection * vec4(at + home, 1.0);
}`
const MOTE = `precision highp float;
varying vec2 vUV; varying vec4 vC; varying float vKind;
void main() {
  if (vKind > 5.5 && vKind < 6.5) { float side = 1.0 - vUV.x * vUV.x, up = vUV.y * 0.5 + 0.5; gl_FragColor = vec4(vC.rgb * vC.a * side * side * smoothstep(0.0, 0.25, up) * smoothstep(1.0, 0.55, up), 1.0); return; }
  float r = dot(vUV, vUV); if (r > 1.0) discard; float soft = (1.0 - r) * (1.0 - r), core = smoothstep(0.10, 0.0, r);
  gl_FragColor = vec4(vC.rgb * vC.a * (vKind > 4.5 && vKind < 5.5 ? soft : soft * 0.75) + vec3(1.0, 0.97, 0.9) * core * vC.a * (vKind > 4.5 && vKind < 5.5 ? 0.0 : 0.55), 1.0);
}`

const DOME_VERTEX = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vD; void main() { vD = position; gl_Position = viewProjection * world * vec4(position, 1.0); }`
const DOME = `precision highp float; uniform sampler2D waves; uniform float time; varying vec3 vD;
${AIR}
void main() {
  vec3 d = normalize(vD), c = air(d); float moon = dot(d, MOON), round_ = atan(d.x, d.z);
  c = mix(c, vec3(0.150, 0.155, 0.300) * (1.0 - 0.4 * mood.x), smoothstep(0.15, 0.85, d.y) * 0.55);
  // Clouds that have caught the last of it.
  vec2 q = d.xz / (0.25 + max(0.0, d.y)) * 0.10; float cloud = smoothstep(0.50, 0.72, texture2D(waves, q + time * 0.0006).g * 0.65 + texture2D(waves, q * 2.3).b * 0.35) * smoothstep(0.02, 0.35, d.y); c = mix(c, vec3(0.34, 0.27, 0.36) + vec3(0.45, 0.22, 0.10) * max(0.0, dot(d, DUSK)), cloud * 0.42);
  vec2 cell = floor(vec2(round_ * 60.0, d.y * 90.0)); float star = step(0.988, fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453)), k = length(fract(vec2(round_ * 60.0, d.y * 90.0)) - 0.5); c += vec3(0.85, 0.90, 1.0) * star * smoothstep(0.30, 0.05, k) * smoothstep(0.2, 0.6, d.y) * (0.6 + 0.4 * sin(time * 1.3 + cell.x)) * (1.0 - cloud);
  float face = smoothstep(0.99805, 0.99825, moon); vec3 pale = vec3(0.98, 0.96, 0.86) * (0.86 + 0.20 * texture2D(waves, (d.xz - MOON.xz) * 4.0).g); c = mix(c, pale, face) + vec3(0.40, 0.50, 0.58) * (pow(max(0.0, moon), 160.0) * 0.40 + pow(max(0.0, moon), 14.0) * 0.14);
  // More wood, as far as there is any.
  float ridge = 0.10 + 0.07 * texture2D(waves, vec2(round_ * 0.32, 0.2)).g + 0.035 * texture2D(waves, vec2(round_ * 1.9, 0.6)).b; c = mix(c, air(normalize(vec3(d.x, 0.02, d.z))) * 0.80, smoothstep(ridge + 0.012, ridge - 0.012, d.y) * 0.85);
  gl_FragColor = vec4(c, 1.0);
}`

const SHARED = ['world', 'viewProjection', 'home', 'eye', 'time', 'tide', 'mist', 'mood', 'lampA', 'lampB', 'lampC', 'awake', 'songTone', 'wave', ...SHOW_UNIFORMS]
const LIT_BY = ['noteTones', 'notes', 'caps', 'vein', 'stones']
type Extra = { uniforms?: string[]; attributes: string[]; blend?: number; both?: boolean }
const four = (v: readonly number[]) => new Vector4(v[0], v[1], v[2], v[3])
export type Growing = 'leaves' | 'grass' | 'ferns' | 'flowers'

export class GlenPaint {
  readonly solid: ShaderMaterial
  readonly grows: Readonly<Record<Growing, ShaderMaterial>>
  readonly eyes: ShaderMaterial
  readonly water: ShaderMaterial
  readonly fairies: ShaderMaterial
  readonly moths: ShaderMaterial
  readonly mote: ShaderMaterial
  readonly dome: ShaderMaterial
  readonly waves: RawTexture
  private readonly made: ShaderMaterial[] = []
  /** Those of them that shine with somebody's note. */
  private readonly noted: ShaderMaterial[]
  private readonly scene: Scene
  private readonly home: Vector3
  constructor(scene: Scene, home: Vector3) {
    this.scene = scene; this.home = home; this.waves = gateWaves(scene)
    const full = ['position', 'normal', 'color', 'own'], growing = (kind: number, opens = false) => { const m = this.make('grows-' + kind, GROWS_VERTEX(opens), GROWS, { attributes: [...full, 'tint', ...(opens ? ['opened'] : [])], uniforms: [...LIT_BY, 'kind', 'ferns', 'leaves', 'bloom', 'blooms', 'touched', 'sway'], both: true }); m.setFloat('kind', kind); m.setFloats('blooms', new Array(12).fill(0)); m.setArray4('touched', new Array(12).fill(0)); m.setFloat('ferns', 0); m.setFloat('bloom', 0); m.setFloat('sway', 1); m.setVector3('leaves', Vector3.Zero()); return m }
    this.solid = this.another('all')
    this.grows = { leaves: growing(0), grass: growing(1), ferns: growing(2), flowers: growing(3, true) }
    this.eyes = this.make('eyes', EYE_VERTEX, EYE, { attributes: ['position', 'own'], uniforms: ['wake', 'gaze'], both: true })
    this.water = this.make('water', WATER_VERTEX, WATER, { attributes: ['position'], uniforms: ['rings', 'noteTones', 'notes'] })
    const flies = (name: string, flap: number) => { const m = this.make(name, FLYER_VERTEX, FLYER, { attributes: [...full, 'tint'], uniforms: ['flap'], both: true }); m.setFloat('flap', flap); return m }
    this.fairies = flies('fairies', 34); this.moths = flies('moths', 6)
    this.mote = this.make('mote', MOTE_VERTEX, MOTE, { attributes: ['position', 'color', 'own', 'kind'], uniforms: [...LIT_BY, 'across', 'above', 'spark', 'share', 'clouds', 'cloudTones', 'halos', 'haloTones', 'gather', 'petals', 'opened', 'pointer', 'pointing', 'creatures'], blend: Constants.ALPHA_ONEONE, both: true })
    this.dome = this.make('dome', DOME_VERTEX, DOME, { attributes: ['position'], both: true })
    this.eyes.setFloat('wake', 0); this.eyes.setVector2('gaze', Vector2.Zero()); this.mote.setFloat('share', 1); this.mote.setFloat('spark', 0); this.mote.setFloat('creatures', 1); this.point(null, 0)
    this.halos(new Array(HALOS * 4).fill(0), new Array(HALOS * 4).fill(0)); this.mote.setVector4('gather', Vector4.Zero()); this.mote.setVector2('petals', Vector2.Zero()); this.mote.setVector2('opened', Vector2.Zero()); this.mote.setArray4('clouds', new Array(CLOUDS * 4).fill(0)); this.mote.setArray4('cloudTones', new Array(CLOUDS * 4).fill(0)); this.water.setArray4('rings', new Array(RINGS * 4).fill(0))
    this.noted = [this.solid, ...Object.values(this.grows), this.water, this.mote]
    for (const m of this.noted) this.dark(m)
    this.show(DARK)
  }
  private dark(m: ShaderMaterial) { m.setArray3('noteTones', new Array(36).fill(1)); m.setFloats('notes', new Array(12).fill(0)); m.setFloats('caps', new Array(12).fill(0)); m.setVector3('vein', Vector3.Zero()); m.setVector2('stones', Vector2.Zero()) }
  /** What stands still, with a material of its own when it has to light up by itself. */
  another(name: string): ShaderMaterial { const m = this.make('solid-' + name, SOLID_VERTEX, SOLID, { attributes: ['position', 'normal', 'color', 'own', 'tint'], uniforms: [...LIT_BY, 'aimed', 'hand'], both: true }); m.setFloat('aimed', 0); this.dark(m); if (this.noted) this.noted.push(m); return m }
  private make(name: string, vertexSource: string, fragmentSource: string, { attributes, uniforms = [], blend, both }: Extra) {
    const m = new ShaderMaterial('faerie-' + name, this.scene, { vertexSource, fragmentSource }, { attributes, uniforms: [...SHARED, ...uniforms], samplers: ['waves'], needAlphaBlending: blend !== undefined })
    if (blend !== undefined) { m.alphaMode = blend; m.disableDepthWrite = true }
    if (both) m.backFaceCulling = false
    m.setVector3('home', this.home); m.setTexture('waves', this.waves); m.setVector3('tide', Vector3.Zero()); m.setFloat('mist', 0); m.setVector2('mood', Vector2.Zero()); m.setFloat('awake', 0); m.setVector3('songTone', Vector3.Zero()); m.setVector2('wave', Vector2.Zero()); m.setFloat('time', 0); m.setVector3('eye', Vector3.Zero())
    for (const lamp of ['lampA', 'lampB', 'lampC']) m.setVector4(lamp, new Vector4(0, -99, 0, 0))
    this.made.push(m)
    return m
  }
  tones(tones: number[]) { for (const m of this.noted) m.setArray3('noteTones', tones) }
  frame(time: number, eye: readonly [number, number, number], lamps: readonly (readonly number[])[]) { const at = new Vector3(...eye), [a, b, c] = lamps.map(four); for (const m of this.made) { m.setFloat('time', time); m.setVector3('eye', at); m.setVector4('lampA', a!); m.setVector4('lampB', b!); m.setVector4('lampC', c!) } }
  /** Lights with a place of their own: x, y, z and how bright; colour and how large. */
  halos(at: number[], tones: number[]) { this.mote.setArray4('halos', at); this.mote.setArray4('haloTones', tones) }
  point(at: readonly [number, number, number] | null, much: number) { if (at) this.mote.setVector3('pointer', new Vector3(...at)); else if (!much) this.mote.setVector3('pointer', new Vector3(0, -50, 0)); this.mote.setFloat('pointing', much) }
  /** What the music, the hands and the rare events do to all of it, once a frame. */
  hear(sound: GlenHearing, wonders: GlenWonders['now'], hands: { caps: ArrayLike<number>; notes: ArrayLike<number>; touched: number[]; oak: number }) {
    const { now, rings, clouds, color } = sound, tide = new Vector3(...sound.tide()), song = new Vector3(...color.mix), mood = new Vector2(wonders.dim, wonders.grove), wave = new Vector2(now.wave.radius, now.wave.lit)
    for (const m of this.made) { m.setVector3('tide', tide); m.setFloat('mist', now.mist); m.setVector2('mood', mood); m.setFloat('awake', now.awake); m.setVector3('songTone', song); m.setVector2('wave', wave) }
    const more = (a: ArrayLike<number>, b: ArrayLike<number>, most: number) => Array.from(a, (v, i) => Math.min(most, v + b[i]!)), notes = more(sound.notes, hands.notes, 1.4), caps = more(sound.caps, hands.caps, 1.3), climb = Math.max(now.climb, hands.oak, wonders.grove), vein = new Vector3(climb, Math.min(1, 0.25 + climb), 0), stones = new Vector2(now.stonesTurn % 1, now.stones)
    for (const m of this.noted) { m.setFloats('notes', notes); m.setFloats('caps', caps); m.setVector3('vein', vein); m.setVector2('stones', stones) }
    const blooms = Array.from(sound.blooms), leaves = new Vector3(now.leaves, now.band, 0)
    for (const m of Object.values(this.grows)) { m.setFloats('blooms', blooms); m.setFloat('bloom', now.bloom); m.setFloat('ferns', now.ferns); m.setVector3('leaves', leaves); m.setArray4('touched', hands.touched) }
    this.water.setArray4('rings', rings.flatMap(r => [...r.at, r.age, r.strength]))
    this.mote.setArray4('clouds', clouds.flatMap(c => [...c.at, c.age])); this.mote.setArray4('cloudTones', clouds.flatMap(c => [...c.tone, c.size])); this.mote.setFloat('spark', now.spark); this.mote.setVector2('opened', new Vector2(now.wide, now.bright))
    const falls = wonders.petals > now.petals.strength * (now.petals.age < PETAL_LIFE ? 1 : 0) ? [wonders.petalAge, wonders.petals] : [now.petals.age, now.petals.strength]
    this.mote.setVector2('petals', new Vector2(falls[0], falls[1])); this.mote.setVector4('gather', new Vector4(wonders.gather.come, wonders.gather.tower, wonders.gather.flower, wonders.gather.turn))
  }
  /** A theatre screen, or none: the lights go down round it, its own light falls, and nothing flies across it. */
  show(light: ShowLight) { showOn(this.made, light) }
  broken(): string { return this.made.filter(m => m.getEffect()?.getCompilationError()).map(m => m.name).join() }
  dispose() { for (const m of this.made) m.dispose() }
}
export const LIGHT_COUNT = LIGHTS, OAK_EYES = OAK.eyes
