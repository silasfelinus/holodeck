// How the bridge and everything outside it are drawn, twice over. The finished pieces (`painted`
// and the three after it) have their color, folds and shade in a picture, and here get a warm
// light, a cool moon, a thin bright edge and, once free, every color there is. What is built in
// code when those do not come is bold light and violet shadow with an ink edge, worked out from
// the corners alone. No lamps, no shadows and one picture each, so a Quest 2 has little to do.
import { Constants, ShaderMaterial, Vector3, Vector4 } from '@babylonjs/core'
import type { Scene, Texture } from '@babylonjs/core'
import { DANCE_BONES } from '../../../packages/choreography/rig.ts'
import { RAINBOW } from '../../../packages/space-princess/shapes.ts'

const HEAD = `precision highp float;
#include<instancesDeclaration>
uniform mat4 viewProjection;`
const BOW = `vec3 bow(float t) { t = fract(t) * 7.0; ${RAINBOW.map((hex, i) => `vec3 r${i} = vec3(${[1, 3, 5].map(k => (parseInt(hex.slice(k, k + 2), 16) / 255).toFixed(3)).join(', ')});`).join(' ')}
  vec3 a = t < 1.0 ? r0 : t < 2.0 ? r1 : t < 3.0 ? r2 : t < 4.0 ? r3 : t < 5.0 ? r4 : t < 6.0 ? r5 : r6, b = t < 1.0 ? r1 : t < 2.0 ? r2 : t < 3.0 ? r3 : t < 4.0 ? r4 : t < 5.0 ? r5 : t < 6.0 ? r6 : r0; return mix(a, b, smoothstep(0.3, 0.7, fract(t))); }`
/** What is far off goes the color of the horizon behind it. */
const HAZE = `uniform vec4 haze; uniform vec3 air; vec3 hazed(vec3 c, float far) { return mix(c, air, haze.x * smoothstep(haze.y, haze.z, far)); }`

const toon = (many: boolean, parts: boolean) => ({ vertex: `${HEAD}
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 color;${many ? ' attribute vec4 tint;' : ''}
uniform vec4 swim; varying vec3 vN; varying vec4 vC; varying vec3 vP; varying float vU;${many ? ' varying vec4 vT;' : ''}
void main() {
  #include<instancesVertex>
  vec3 p = position; float u = uv.x, t = swim.z;
  p += swim.x * mix(1.0, u, swim.w) * vec3(sin(t * 1.3 + u * swim.y), 0.6 * cos(t * 1.1 + u * swim.y * 0.8), 0.5 * sin(t * 0.9 + u * swim.y * 1.2));
  vec4 at = finalWorld * vec4(p, 1.0); gl_Position = viewProjection * at; vN = mat3(finalWorld) * normal; vC = color; vP = at.xyz; vU = u;${many ? ' vT = tint;' : ''}
}`, fragment: `precision highp float;
varying vec3 vN; varying vec4 vC; varying vec3 vP; varying float vU;${many ? ' varying vec4 vT;' : ''}
uniform vec3 eye; uniform vec4 flash; uniform vec3 lamp; uniform float ink; uniform float time;${parts ? ' uniform vec3 back; uniform vec3 belly; uniform vec3 fin; uniform float happy;' : ''}
${BOW} ${HAZE}
void main() {
  vec3 to = eye - vP; float far = length(to); vec3 v = to / far, n = normalize(vN); float face = dot(n, v); if (face < 0.0) { n = -n; face = -face; }
  vec3 c = vC.rgb; float glow = vC.a;
  ${parts ? `float white = step(2.5, c.r + c.g + c.b); float joy = ${many ? 'vT.w' : 'happy'}; vec3 own = c.r * ${many ? 'mix(back, vT.rgb, 0.55)' : 'back'} + c.g * belly + c.b * fin;
  // Woken up, it has every color there is.
  own = mix(own, bow(vU * 1.6 + n.y * 0.16 + time * 0.12) * (0.75 + 0.35 * c.g) + 0.1, joy); c = mix(own, vec3(1.0), white);
  float seam = smoothstep(0.05, 0.0, abs(fract(vU * 34.0) - 0.5)) * c.r * 0.0; c += seam;` : many ? 'c *= vT.rgb; glow = max(glow, vT.w);' : ''}
  float key = dot(n, lamp), light = 0.5 * smoothstep(-0.06, 0.06, key) + 0.5 * smoothstep(0.46, 0.54, key);
  vec3 dark = c * vec3(0.60, 0.44, 0.84) + vec3(0.05, 0.0, 0.10), lit = c * 1.06 + vec3(0.05, 0.03, 0.05);
  vec3 k = mix(dark, lit, light);
  float rim = smoothstep(0.58, 0.80, 1.0 - face); k += rim * mix(vec3(0.75, 0.10, 0.55), vec3(0.12, 0.62, 0.95), 0.5 + 0.5 * n.y) * 0.42;
  k += smoothstep(0.955, 0.975, dot(n, normalize(lamp + v))) * 0.55 * step(n.y, 0.995);
  k = mix(k, c * 1.12 + 0.06, glow);
  // The line that a pen would put round it.
  k = mix(k, vec3(0.075, 0.03, 0.17), ink * (1.0 - glow * 0.85) * smoothstep(0.27, 0.19, face));
  k = mix(k, flash.rgb, flash.a);
  gl_FragColor = vec4(hazed(k, far), 1.0);
}` })

/** A finished piece. Its picture has the folds in it; a piece that never turns has its light in it as well (`plain`). `swim` is how far what sways goes, how much later the far end does, when it is, and how far all of it bends. `fill` is how much light comes from wherever somebody looks, for faces that are turned to the captain. For many of one, `tint` is how bright, when it began to sway, nothing, and how free it is. */
const painted = (many: boolean, plain: boolean, bones = 0) => ({ vertex: `${HEAD}
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 color;${many ? ' attribute vec4 tint;' : ''}${bones ? ` attribute vec4 joint; attribute vec4 much; uniform vec4 bones[${bones * 3}];` : ''}
uniform vec4 swim; uniform vec4 home; uniform vec3 eye; varying vec3 vN; varying vec2 vU; varying vec4 vC; varying vec3 vV;${many ? ' varying vec2 vT;' : ''}
vec3 own(vec3 v) { return vec3(v.x * home.x - v.z * home.y, v.y, v.x * home.y + v.z * home.x); }
void main() {
  #include<instancesVertex>
  float t = swim.z${many ? ' + tint.y * 6.28' : ''}, u = color.x * swim.y;
  vec3 p = position + (swim.x * color.w + swim.w * color.x) * vec3(sin(t * 1.3 + u), 0.6 * cos(t * 1.1 + u * 0.8), 0.5 * sin(t * 0.9 + u * 1.2)), n = normal;${bones ? `
  ivec4 j = ivec4(joint + 0.5) * 3; vec4 r[3]; for (int k = 0; k < 3; k++) r[k] = much.x * bones[j.x + k] + much.y * bones[j.y + k] + much.z * bones[j.z + k] + much.w * bones[j.w + k];
  p = vec3(dot(r[0], vec4(p, 1.0)), dot(r[1], vec4(p, 1.0)), dot(r[2], vec4(p, 1.0))); n = vec3(dot(r[0].xyz, n), dot(r[1].xyz, n), dot(r[2].xyz, n));` : ''}
  vec4 at = finalWorld * vec4(p, 1.0); gl_Position = viewProjection * at; vN = own(mat3(finalWorld) * n); vV = own(eye - at.xyz); vU = uv; vC = color;${many ? ' vT = tint.xw;' : ''}
}`, fragment: `precision highp float;
varying vec3 vN; varying vec2 vU; varying vec4 vC; varying vec3 vV;${many ? ' varying vec2 vT;' : ''}
uniform sampler2D page; uniform vec4 flash; uniform float happy; uniform float time; uniform float edge;${plain ? '' : ' uniform float fill;'}
${BOW} ${HAZE}
void main() {
  float far = length(vV); vec3 v = vV / far, n = normalize(vN); float face = dot(n, v); if (face < 0.0) { n = -n; face = -face; }
  vec3 c = texture2D(page, vU).rgb; float joy = vC.y * ${many ? 'vT.y' : 'happy'};
  if (joy > 0.01) c = mix(c, bow(vC.x * 1.5 + n.y * 0.10 - time * 0.05) * (0.35 + 1.1 * dot(c, vec3(0.30, 0.55, 0.15))), joy);
  vec3 k = ${plain ? 'c' : `c * (vec3(0.30, 0.20, 0.38) * (0.75 + 0.25 * n.y) + vec3(1.02, 0.80, 0.76) * pow(clamp(dot(n, vec3(-0.6226, 0.5222, -0.5825)) * 0.72 + 0.28, 0.0, 1.0), 1.3) + vec3(0.20, 0.36, 0.42) * pow(clamp(dot(n, vec3(-0.4521, 0.3416, 0.8239)) * 0.7 + 0.3, 0.0, 1.0), 1.6) + fill * (0.35 + 0.65 * face) * vec3(0.68, 0.50, 0.45))`};
  float rim = 1.0 - face; k += rim * rim * rim * edge * mix(vec3(0.42, 0.12, 0.34), vec3(0.16, 0.42, 0.50), 0.5 + 0.5 * n.y);
  k = mix(k, c * 1.25 + 0.05, vC.z);${many ? ' k *= vT.x;' : ''} k = mix(k, flash.rgb, flash.a);
  gl_FragColor = vec4(hazed(k, far), 1.0);
}` })

/** The painted sky. A star is four corners of its own in the same mesh: its `color` is where in itself a corner is, which star, and how bright. */
const HEAVEN = { vertex: `${HEAD} attribute vec3 position; attribute vec2 uv; attribute vec4 color; varying vec2 vU; varying vec4 vC; void main() {
  #include<instancesVertex>
  vU = uv; vC = color; gl_Position = viewProjection * finalWorld * vec4(position, 1.0); gl_Position.z = gl_Position.w * (color.w > 0.0 ? 0.99998 : 0.99999); }`, fragment: `precision highp float;
varying vec2 vU; varying vec4 vC; uniform sampler2D page; uniform float time; uniform float calm;
void main() { vec3 c = texture2D(page, vU).rgb; if (vC.w > 0.0) { vec2 q = abs(vC.xy); float r = length(q), beat = 1.0 - 0.3 * (1.0 - calm) * (0.5 + 0.5 * sin(time * (0.6 + vC.z * 1.7) + vC.z * 90.0)); c += vC.w * beat * mix(vec3(1.0, 0.84, 0.76), vec3(0.76, 0.92, 1.0), fract(vC.z * 7.0)) * (smoothstep(0.34, 0.0, r) + 0.5 * smoothstep(0.10, 0.0, min(q.x, q.y)) * smoothstep(1.0, 0.1, r)); }
  gl_FragColor = vec4(c, 1.0); }` }

/** Dark water that has the whole sky in it, a road of moonlight, and a pale line along the near waves. */
const MIRROR = { vertex: `${HEAD} attribute vec3 position; uniform vec4 home; uniform vec3 eye; varying vec3 vP; varying vec3 vV; void main() {
  #include<instancesVertex>
  vec4 at = finalWorld * vec4(position, 1.0); vec3 d = at.xyz - eye; vP = position; vV = vec3(d.x * home.x - d.z * home.y, d.y, d.x * home.y + d.z * home.x); gl_Position = viewProjection * at; }`, fragment: `precision highp float;
varying vec3 vP; varying vec3 vV; uniform sampler2D page; uniform vec3 drift; uniform float time; uniform vec3 moon; ${HAZE}
void main() {
  float far = length(vV); vec3 v = vV / far; vec2 w = vP.xz - drift.xz; float near = smoothstep(420.0, 10.0, far), slow = time * 0.35;
  // Three swells across each other, and a ripple that is only there close by.
  vec2 a = vec2(0.20, 0.97), b = vec2(-0.86, 0.51), d = vec2(0.72, 0.69); float p = dot(w, a) * 0.11 + slow, q = dot(w, b) * 0.19 - slow * 1.3 + sin(p) * 0.8, s = dot(w, d) * 0.47 + slow * 2.1 + sin(q) * 1.1;
  vec2 lean = a * cos(p) * 0.055 + b * cos(q) * 0.060 + d * cos(s) * 0.050 * near + vec2(cos(w.x * 1.7 + sin(w.y * 1.1 + slow * 3.0)), cos(w.y * 1.9 - slow * 4.0 + sin(w.x * 0.9))) * 0.035 * near * near; lean *= mix(0.45, 1.0, near);
  vec3 n = normalize(vec3(-lean.x, 1.0, -lean.y)), r = reflect(v, n); r.y = abs(r.y) + 0.005; r = normalize(r);
  vec3 sky = texture2DLodEXT(page, vec2(atan(r.x, r.z) / 6.2831853 + 0.5, (90.0 - asin(r.y) * 57.29578) / ${(90 + 12).toFixed(1)}), 2.0).rgb;
  float glance = 1.0 - max(0.0, dot(-v, n)); glance *= glance; glance = 0.10 + 0.86 * glance * glance;
  vec3 c = mix(mix(vec3(0.055, 0.045, 0.125), vec3(0.07, 0.17, 0.23), 0.5 + 0.5 * sin(q)), sky * vec3(0.86, 0.82, 0.96), glance);
  float road = max(0.0, dot(r, moon)); road *= road; road *= road; road *= road; road *= road; c += vec3(0.34, 0.78, 0.84) * (road * road * 0.16 + pow(road, 9.0) * 0.9);
  c += vec3(0.50, 0.36, 0.48) * smoothstep(0.93, 1.0, sin(s)) * smoothstep(90.0, 12.0, far) * 0.30;
  gl_FragColor = vec4(mix(c, air, smoothstep(180.0, 860.0, far) * 0.96), 1.0);
}` }

const SKY = { vertex: `${HEAD} attribute vec3 position; varying vec3 vD; void main() {
  #include<instancesVertex>
  vD = position; gl_Position = viewProjection * finalWorld * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }`, fragment: `precision highp float;
varying vec3 vD; uniform float time; uniform float calm; ${BOW}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
// Twinkles with four points, one to a square of the sky and most squares without.
float stars(vec2 p, float many) { vec2 i = floor(p), f = fract(p) - 0.5; float h = hash(i); if (h > many) return 0.0; f -= (vec2(hash(i + 7.0), hash(i + 13.0)) - 0.5) * 0.5; f = abs(f);
  float size = 0.10 + 0.24 * hash(i + 3.0), beat = 0.75 + 0.25 * sin(time * (1.0 + 2.0 * h) * (1.0 - calm) + h * 60.0); return smoothstep(0.0, 0.5, size * beat - sqrt(f.x * size) - sqrt(f.y * size) + f.x * 0.2) * 3.0 + smoothstep(0.05, 0.0, length(f)); }
void main() {
  vec3 d = normalize(vD); float h = d.y; vec2 p = d.xz * 3.0 + vec2(h * 2.1, h * 3.3);
  vec3 c = mix(vec3(1.00, 0.42, 0.55), vec3(0.72, 0.14, 0.72), smoothstep(-0.02, 0.10, h)); c = mix(c, vec3(0.30, 0.09, 0.62), smoothstep(0.06, 0.28, h)); c = mix(c, vec3(0.085, 0.03, 0.26), smoothstep(0.22, 0.75, h));
  float cloud = noise(p * 1.1 + vec2(time * 0.006, 0.0)) * 0.6 + noise(p * 2.7 - vec2(time * 0.01, 0.0)) * 0.4, puff = smoothstep(0.52, 0.56, cloud + 0.10 - h * 0.30) ; c = mix(c, c * 0.72 + vec3(0.30, 0.03, 0.28), puff * 0.55); c = mix(c, vec3(1.0, 0.55, 0.80), smoothstep(0.02, 0.0, abs(cloud + 0.10 - h * 0.30 - 0.54)) * 0.14 * smoothstep(0.5, 0.05, h));
  // One enormous rainbow over the end of the water.
  float a = acos(clamp(dot(d, normalize(vec3(0.0, -0.06, 1.0))), -1.0, 1.0)), b = (a - 0.50) / 0.155; if (b > 0.0 && b < 1.0) c = mix(c, bow((1.0 - b) * 0.86), 0.82 * smoothstep(0.0, 0.05, b) * smoothstep(1.0, 0.95, b) * smoothstep(-0.02, 0.10, h));
  float s = stars(vec2(atan(d.x, d.z) * 7.0, h * 9.0), 0.20) + stars(vec2(atan(d.x, d.z) * 17.0 + 3.0, h * 21.0), 0.14) * 0.7; c += s * mix(vec3(1.0, 0.8, 1.0), vec3(0.6, 0.95, 1.0), hash(floor(p * 3.0))) * smoothstep(0.03, 0.22, h);
  gl_FragColor = vec4(c, 1.0);
}` }

const WATER = { vertex: `${HEAD} attribute vec3 position; varying vec3 vW; varying vec3 vP; uniform vec3 drift; void main() {
  #include<instancesVertex>
  vec4 at = finalWorld * vec4(position, 1.0); vP = at.xyz; vW = at.xyz - drift; gl_Position = viewProjection * at; }`, fragment: `precision highp float;
varying vec3 vW; varying vec3 vP; uniform vec3 eye; uniform float time; ${BOW}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  float far = length(vP - eye); vec2 w = vW.xz * 0.16; w += 0.55 * vec2(sin(w.y * 0.9 + time * 0.5), cos(w.x * 0.8 - time * 0.4));
  float wave = sin(w.x * 1.1 + sin(w.y * 1.7 + time * 0.6) * 1.2) * sin(w.y * 1.5 - time * 0.35), line = smoothstep(0.10, 0.02, abs(wave - 0.28)) * smoothstep(240.0, 30.0, far);
  vec3 c = mix(vec3(0.07, 0.04, 0.34), vec3(0.14, 0.09, 0.55), 0.5 + 0.5 * wave); c = mix(c, vec3(0.25, 0.60, 1.0), line * 0.75);
  // The rainbow lies down on it, broken by the waves.
  float lane = (vP.x - eye.x + wave * 5.0) / (26.0 + far * 0.16); if (abs(lane) < 1.0) c = mix(c, bow(lane * 0.43 + 0.5), (1.0 - abs(lane)) * smoothstep(-0.3, 0.5, wave) * 0.62 * smoothstep(20.0, 120.0, far));
  vec2 g = floor(vW.xz * 0.55); float spark = step(0.985, hash(g)) * smoothstep(0.34, 0.0, length(fract(vW.xz * 0.55) - 0.5)) * (0.5 + 0.5 * sin(time * 2.0 + hash(g + 3.0) * 40.0)); c += spark * smoothstep(160.0, 20.0, far);
  c = mix(c, vec3(0.95, 0.36, 0.62), smoothstep(120.0, 620.0, far)); gl_FragColor = vec4(c, 1.0);
}` }

/** Small bright things that always face somebody: hearts, twinkles, puffs and rings. tint.w is how much of it is there; kind is in `dab.w` past the whole number. */
const DAB = { vertex: `${HEAD} attribute vec3 position; attribute vec2 uv; attribute vec4 tint; attribute vec4 how; uniform mat4 view; varying vec2 vUV; varying vec4 vT; varying vec4 vH; void main() {
  #include<instancesVertex>
  vec3 mid = finalWorld[3].xyz, x = vec3(view[0][0], view[1][0], view[2][0]), y = vec3(view[0][1], view[1][1], view[2][1]); float size = length(finalWorld[0].xyz), c = cos(how.y), s = sin(how.y); vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * size;
  gl_Position = viewProjection * vec4(mid + x * q.x + y * q.y, 1.0); vUV = position.xy * 2.0; vT = tint; vH = how; }`, fragment: `precision highp float; varying vec2 vUV; varying vec4 vT; varying vec4 vH; ${BOW}
void main() { vec2 p = vUV; float a, w = 0.0, r = length(p);
  if (vH.x < 0.5) { vec2 q = vec2(abs(p.x), p.y + 0.12 - 0.72 * sqrt(abs(p.x)) * 0.9); float d = length(vec2(q.x * 1.05, q.y * 1.08)) - 0.72; a = smoothstep(0.03, -0.03, d); w = smoothstep(-0.10, -0.03, d); }
  else if (vH.x < 1.5) { vec2 q = abs(p); float d = sqrt(q.x) + sqrt(q.y) - 0.98; a = smoothstep(0.06, -0.06, d); w = smoothstep(0.25, 0.0, r); }
  else if (vH.x < 2.5) { a = smoothstep(1.0, 0.2, r) * 0.8; }
  // A ring, and round it as much of a rainbow as has been saved up.
  else { float turn = atan(p.x, p.y) / 6.28318 + 0.5; a = smoothstep(0.05, 0.02, abs(r - 0.60)) + smoothstep(0.055, 0.03, r) ; float full = step(turn, vH.z) * smoothstep(0.10, 0.07, abs(r - 0.82)); vec3 c = mix(vT.rgb, bow(turn), full); float edge = smoothstep(0.11, 0.07, abs(r - 0.60)) * 0.75; a = max(max(a, full), edge); if (a < 0.01) discard; gl_FragColor = vec4(mix(vec3(0.08, 0.03, 0.18), c, max(full, smoothstep(0.05, 0.02, abs(r - 0.60)) + smoothstep(0.055, 0.03, r))), a * vT.w); return; }
  a *= vT.w; if (a < 0.01) discard; gl_FragColor = vec4(mix(vT.rgb, vec3(1.0), w * 0.85), a); }` }

/** A picture that stands where it is put; `how` is how lit it is, how much of a hologram, and how much is there. */
const PAGE = { vertex: `${HEAD} attribute vec3 position; attribute vec2 uv; varying vec2 vUV; void main() {
  #include<instancesVertex>
  vUV = uv; gl_Position = viewProjection * finalWorld * vec4(position, 1.0); }`, fragment: `precision highp float; varying vec2 vUV; uniform sampler2D page; uniform vec4 how; uniform float time;
void main() { vec4 c = texture2D(page, vUV); float line = 0.86 + 0.14 * sin(vUV.y * 150.0 - time * 5.0); c.rgb = mix(c.rgb * how.x, c.rgb * line + vec3(0.02, 0.10, 0.16), how.y); c.a *= how.z * mix(1.0, 0.93 * smoothstep(0.0, 0.16, 1.0 - vUV.y + 0.02) , how.y); if (c.a < 0.02) discard; gl_FragColor = c; }` }

export type Look = 'toon' | 'many' | 'creature' | 'creatures' | 'sky' | 'water' | 'dab' | 'page' | 'aim' | 'painted' | 'paintedMany' | 'plain' | 'plainMany' | 'heaven' | 'mirror' | 'crewed'
const SOURCE = { painted: painted(false, false), paintedMany: painted(true, false), crewed: painted(false, false, DANCE_BONES.length), plain: painted(false, true), plainMany: painted(true, true), heaven: HEAVEN, mirror: MIRROR, toon: toon(false, false), many: toon(true, false), creature: toon(false, true), creatures: toon(true, true), sky: SKY, water: WATER, dab: DAB, aim: DAB, page: PAGE }
const LAMP = new Vector3(-0.38, 0.72, -0.34).normalize()

/** Every material of the place, and the few numbers that all of them want each frame. */
export class PrincessLooks {
  readonly all: ShaderMaterial[] = []; time = 0; calm = 0; /** Where the chair is and how far it is turned, so that the light keeps its side. */ readonly home = new Vector4(1, 0, 0, 0); readonly air = new Vector3(0.47, 0.13, 0.55)
  private readonly scene: Scene
  constructor(scene: Scene) { this.scene = scene }
  make(look: Look, name: string, inside = false, picture: Texture | null = null): ShaderMaterial {
    const { scene } = this, paged = look === 'page' || picture !== null, attributes = ['position', 'normal', 'uv', 'color', ...(look === 'many' || look === 'creatures' || look === 'paintedMany' || look === 'plainMany' ? ['tint'] : look === 'dab' || look === 'aim' ? ['tint', 'how'] : look === 'crewed' ? ['joint', 'much'] : [])], blend = look === 'dab' || look === 'aim' || look === 'page'
    const m = new ShaderMaterial('princess-' + name, scene, { vertexSource: SOURCE[look].vertex, fragmentSource: SOURCE[look].fragment }, { attributes, uniforms: ['world', 'view', 'viewProjection', 'eye', 'swim', 'flash', 'lamp', 'ink', 'time', 'haze', 'back', 'belly', 'fin', 'happy', 'calm', 'drift', 'how', 'home', 'air', 'edge', 'moon', 'fill', 'bones'], samplers: paged ? ['page'] : [], needAlphaBlending: blend })
    if (blend) m.disableDepthWrite = true; if (look === 'aim') m.depthFunction = Constants.ALWAYS
    m.backFaceCulling = look !== 'page' && look !== 'sky' && look !== 'dab' && look !== 'aim' && look !== 'heaven' && look !== 'mirror' && look !== 'crewed' && !look.startsWith('pa') && !look.startsWith('plain'); if (picture) m.setTexture('page', picture)
    m.setVector3('lamp', LAMP).setVector4('flash', new Vector4(0, 0, 0, 0)).setVector4('swim', new Vector4(0, 0, 0, 0)).setFloat('ink', inside ? 0.35 : 1).setVector4('haze', inside ? new Vector4(0, 1, 2, 0) : new Vector4(0.82, 70, 420, 0)).setVector4('how', new Vector4(1, 0, 1, 0)).setVector3('drift', Vector3.Zero()).setFloat('edge', 0.55).setFloat('happy', 0).setFloat('fill', 0)
    m.onBindObservable.add(() => { const effect = m.getEffect(), at = scene.activeCamera?.globalPosition; if (at) effect.setVector3('eye', at); effect.setFloat('time', this.time); effect.setFloat('calm', this.calm); effect.setVector4('home', this.home); effect.setVector3('air', this.air) })
    this.all.push(m); return m
  }
  dispose() { for (const m of this.all) m.dispose(); this.all.length = 0 }
}
