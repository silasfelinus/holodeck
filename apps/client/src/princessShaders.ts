// How the bridge and everything outside it are drawn: bold light and violet shadow with an ink
// edge, like the game's Fever Dream pictures, worked out from the corners alone. No lamps, no
// shadows, no pictures but the crew's own, so a Quest 2 has little to do for each pixel.
import { Constants, ShaderMaterial, Vector3, Vector4 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { RAINBOW } from '../../../packages/space-princess/shapes.ts'

const HEAD = `precision highp float;
#include<instancesDeclaration>
uniform mat4 viewProjection;`
const BOW = `vec3 bow(float t) { t = fract(t) * 7.0; ${RAINBOW.map((hex, i) => `vec3 r${i} = vec3(${[1, 3, 5].map(k => (parseInt(hex.slice(k, k + 2), 16) / 255).toFixed(3)).join(', ')});`).join(' ')}
  vec3 a = t < 1.0 ? r0 : t < 2.0 ? r1 : t < 3.0 ? r2 : t < 4.0 ? r3 : t < 5.0 ? r4 : t < 6.0 ? r5 : r6, b = t < 1.0 ? r1 : t < 2.0 ? r2 : t < 3.0 ? r3 : t < 4.0 ? r4 : t < 5.0 ? r5 : t < 6.0 ? r6 : r0; return mix(a, b, smoothstep(0.3, 0.7, fract(t))); }`
/** What is far off goes the color of the horizon behind it. */
const HAZE = `uniform vec4 haze; vec3 hazed(vec3 c, float far) { return mix(c, vec3(0.47, 0.13, 0.55), haze.x * smoothstep(haze.y, haze.z, far)); }`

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

export type Look = 'toon' | 'many' | 'creature' | 'creatures' | 'sky' | 'water' | 'dab' | 'page' | 'aim'
const SOURCE = { toon: toon(false, false), many: toon(true, false), creature: toon(false, true), creatures: toon(true, true), sky: SKY, water: WATER, dab: DAB, aim: DAB, page: PAGE }
const LAMP = new Vector3(-0.38, 0.72, -0.34).normalize()

/** Every material of the place, and the few numbers that all of them want each frame. */
export class PrincessLooks {
  readonly all: ShaderMaterial[] = []; time = 0; calm = 0
  private readonly scene: Scene
  constructor(scene: Scene) { this.scene = scene }
  make(look: Look, name: string, inside = false): ShaderMaterial {
    const { scene } = this, attributes = ['position', 'normal', 'uv', 'color', ...(look === 'many' || look === 'creatures' ? ['tint'] : look === 'dab' || look === 'aim' ? ['tint', 'how'] : [])], blend = look === 'dab' || look === 'aim' || look === 'page'
    const m = new ShaderMaterial('princess-' + name, scene, { vertexSource: SOURCE[look].vertex, fragmentSource: SOURCE[look].fragment }, { attributes, uniforms: ['world', 'view', 'viewProjection', 'eye', 'swim', 'flash', 'lamp', 'ink', 'time', 'haze', 'back', 'belly', 'fin', 'happy', 'calm', 'drift', 'how'], samplers: look === 'page' ? ['page'] : [], needAlphaBlending: blend })
    if (blend) m.disableDepthWrite = true; if (look === 'aim') m.depthFunction = Constants.ALWAYS
    m.backFaceCulling = look !== 'page' && look !== 'sky' && look !== 'dab' && look !== 'aim'
    m.setVector3('lamp', LAMP).setVector4('flash', new Vector4(0, 0, 0, 0)).setVector4('swim', new Vector4(0, 0, 0, 0)).setFloat('ink', inside ? 0.35 : 1).setVector4('haze', inside ? new Vector4(0, 1, 2, 0) : new Vector4(0.82, 70, 420, 0)).setVector4('how', new Vector4(1, 0, 1, 0)).setVector3('drift', Vector3.Zero())
    m.onBindObservable.add(() => { const effect = m.getEffect(), at = scene.activeCamera?.globalPosition; if (at) effect.setVector3('eye', at); effect.setFloat('time', this.time); effect.setFloat('calm', this.calm) })
    this.all.push(m); return m
  }
  dispose() { for (const m of this.all) m.dispose(); this.all.length = 0 }
}
