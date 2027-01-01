// What the party items leave in the air (Conductor resonance-worlds/t-031): sparks,
// confetti, bubbles and spots of light in one draw, and ribbons of paint and light in
// another. A spark is told once where it starts and how fast; where it is by now the
// graphics chip works out for itself, so a thousand of them cost the headset's processor
// nothing. Both have room for so many and no more: the oldest make way.
import { Buffer, Constants, Mesh, ShaderMaterial, Vector3, VertexBuffer } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { PIECE, ROOM, Ribbons } from '../../../packages/toys/ribbons.ts'
import { bandsOf } from '../../../packages/toys/song.ts'
import type { PartySong } from '../../../packages/toys/song.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'
import type { Rgb } from './toyFx'

/** What a bit is. The first four fly by themselves; the others are said anew each frame. */
export const BIT = { spark: 0, paper: 1, glitter: 2, twirl: 3, bubble: 4, fire: 5, core: 6, spot: 7, beam: 8 } as const
export type BitKind = keyof typeof BIT
const FLOATS = 16
export const BITS = { flying: 1300, live: 96 } as const

const BIT_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position; attribute vec4 origin; attribute vec4 going; attribute vec4 tint; attribute vec4 what;
uniform mat4 view; uniform mat4 viewProjection; uniform vec3 eye; uniform float now;
varying vec2 vOn; varying vec4 vTint; varying vec4 vWhat;
void main() {
  float kind = floor(tint.a + 0.5), t = now - origin.w, life = going.w, age = t / max(life, 0.001), seed = fract(origin.w * 7.13 + tint.r * 3.7 + going.x * 1.31 + going.z * 2.17), size = what.x, seen = 1.0;
  vOn = position.xy; vTint = vec4(tint.rgb, 1.0); vWhat = vec4(kind, clamp(age, 0.0, 1.0), seed, 0.0);
  if (t < 0.0 || age >= 1.0 || size <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 right = vec3(view[0][0], view[1][0], view[2][0]), up = vec3(view[0][1], view[1][1], view[2][1]), at = origin.xyz; vec2 q = position.xy;
  if (kind < 3.5) {
    float k = max(what.y, 0.01), e = (1.0 - exp(-k * t)) / k; vec3 v = going.xyz * exp(-k * t); v.y -= what.z * e;
    at += going.xyz * e; at.y -= what.z * (t - e) / k;
    bool lies = at.y < what.w + 0.012; if (lies) at.y = what.w + 0.012 + seed * 0.006;
    if (kind < 0.5) {
      // Drawn out along its way, thinner as it goes.
      vec3 to = lies ? vec3(v.x, 0.0, v.z) : v; float fast = length(to); to = fast > 0.01 ? to / fast : up; vec3 over = cross(to, eye - at); over /= max(length(over), 1e-5);
      float longer = clamp(fast * 0.028, size * 1.5, 0.16); at += to * (q.x * 0.5 - 0.5) * longer + over * q.y * size * (1.0 - 0.6 * age);
      vTint.a = 1.0 - age * age;
    } else if (kind < 1.5 || kind > 2.5) {
      // Paper turns over as it falls, and lies flat where it lands.
      float spin = (3.0 + 6.0 * seed) * t + seed * 40.0, a = seed * 6.2831853, shrink = 1.0 - smoothstep(0.86, 1.0, age); if (!lies) at += vec3(sin(t * 2.1 + seed * 30.0), 0.0, cos(t * 1.7 + seed * 50.0)) * 0.05 * min(1.0, t);
      vec3 x = vec3(cos(a), 0.0, sin(a)), y = lies ? vec3(-sin(a), 0.0, cos(a)) : vec3(-sin(a) * cos(spin), sin(spin), cos(a) * cos(spin)), n = cross(x, y);
      float curl = kind > 2.5 ? 3.4 : 1.0; q.x *= curl; at += (x * q.x + y * q.y * (kind > 2.5 ? 0.55 : 1.0)) * size * shrink; if (kind > 2.5) at += n * sin(q.x * 2.6 + t * 5.0) * size * 0.8;
      vWhat.w = 0.62 + 0.38 * abs(n.y) + 0.5 * pow(abs(dot(n, normalize(eye - at))), 14.0);
    } else { size *= 1.0 - age; at += (right * q.x + up * q.y) * size; vWhat.w = 0.5 + 0.5 * sin(t * 9.0 + seed * 40.0); }
  } else if (kind < 4.5) {
    float squash = going.x; vWhat.w = going.y; vWhat.z = going.z; vWhat.y = t; float far = length(eye - at); seen = smoothstep(0.10, 0.5, far - size * 0.5);
    at += (right * q.x * (1.0 + 0.18 * squash * sin(t * 19.0)) + up * q.y * (1.0 - 0.18 * squash * sin(t * 19.0))) * size * 1.05;
  } else if (kind < 5.5) { // Fire leans away from where it is going.
    vec3 lean = vec3(0.0, 1.0, 0.0) - going.xyz * 0.16; float l = length(lean); lean /= max(l, 0.001); vec3 over = cross(lean, eye - at); over /= max(length(over), 1e-5); vWhat.y = t; vWhat.z = what.y;
    at += lean * (q.y * 0.5 + 0.34) * size * 2.5 + over * q.x * size; seen = smoothstep(0.15, 0.5, length(eye - at));
  } else if (kind < 6.5) { float far = length(eye - at); size = min(size, far * 0.35); at += (right * q.x + up * q.y) * size; seen = smoothstep(0.08, 0.4, far); vWhat.w = what.y; }
  else if (kind < 7.5) { // A spot of light, flat on what it fell on.
    vec3 n = going.xyz, r = normalize(abs(n.y) > 0.9 ? cross(n, vec3(0.0, 0.0, 1.0)) : cross(vec3(0.0, 1.0, 0.0), n)), u = cross(n, r); at += (r * q.x + u * q.y) * size + n * 0.03; vWhat.w = what.y;
  } else { vec3 to = going.xyz; float l = length(to); vec3 over = cross(to / max(l, 0.001), eye - at); over /= max(length(over), 1e-5); float along = q.x * 0.5 + 0.5; at += to * along + over * q.y * size * mix(0.12, 1.0, along); vWhat.w = what.y; }
  vTint.a *= seen; gl_Position = viewProjection * vec4(at, 1.0);
}`
const BIT_FRAGMENT = /* glsl */ `
#extension GL_OES_standard_derivatives : enable
precision highp float;
varying vec2 vOn; varying vec4 vTint; varying vec4 vWhat;
uniform float now;
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7)), dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
void main() {
  float kind = vWhat.x, r = dot(vOn, vOn); vec3 c = vTint.rgb;
  if (kind < 0.5) { float x = vOn.x * 0.5 + 0.5, k = clamp(1.0 - abs(vOn.y) / mix(0.12, 1.0, x), 0.0, 1.0); float core = smoothstep(0.45, 0.7, k) * x, body = k * x; gl_FragColor = vec4(mix(c, vec3(1.0, 0.96, 0.80), 0.75 * core) * body * 1.25, 0.75 * body) * vTint.a; return; }
  if (kind < 1.5) { if (vWhat.z > 0.72 && r > 0.8) discard; gl_FragColor = vec4(c * vWhat.w, 1.0); return; }
  if (kind < 2.5) { float star = max(0.0, 1.0 - abs(vOn.x * vOn.y) * 26.0 - r); gl_FragColor = vec4((c * star + vec3(1.0) * pow(star, 4.0)) * (0.35 + 0.65 * vWhat.w), 0.0); return; }
  if (kind < 3.5) { gl_FragColor = vec4(c * vWhat.w, 1.0); return; }
  if (r > 1.0 && kind < 7.5 && kind != 5.0) discard;
  if (kind < 4.5) { // Soap: colours that slide over a skin, two windows, and its note as a light inside.
    float z = sqrt(max(0.0, 1.0 - r)), rim = 1.0 - z; vec3 n = vec3(vOn, z), skin = 0.5 + 0.5 * cos(6.2831853 * (vec3(0.0, 0.33, 0.67) + rim * 1.6 + 0.13 * sin(n.y * 5.0 + vWhat.y * 0.8 + vWhat.z * 20.0) + 0.09 * n.x));
    vec2 a = vOn - vec2(-0.38, 0.44), b = vOn - vec2(0.40, -0.46); float shine = smoothstep(0.045, 0.02, dot(a, a)) + 0.6 * smoothstep(0.016, 0.006, dot(b, b)), edge = smoothstep(1.0, 0.93, r);
    c = mix(skin, c, 0.42) * (0.10 + 1.05 * pow(rim, 1.35)) + c * (0.14 + 0.9 * vWhat.w) * exp(-r * 4.0) + vec3(shine) * 0.8; gl_FragColor = vec4(c, min(1.0, 0.10 + 0.55 * rim * rim + 0.8 * shine)) * edge * vTint.a; return; }
  if (kind < 5.5) { // A cartoon flame, in three steps.
    vec2 p = vec2(vOn.x, vOn.y * 0.5 + 0.5); float wide = 0.80 * sqrt(max(0.0, sin(3.1415927 * pow(clamp(p.y, 0.0, 1.0), 0.62)))) * (1.0 - 0.25 * p.y), n = lump(vec2(p.x * 2.6 + vWhat.z * 9.0, p.y * 3.0 - now * 4.6)) - 0.5, body = wide - abs(p.x + n * 0.55 * p.y) + n * 0.28 * p.y;
    float a = smoothstep(0.0, 0.05, body); if (a < 0.01) discard; vec3 f = mix(c * 0.92, mix(c, vec3(1.0, 0.70, 0.16), 0.7), step(0.24, body)); f = mix(f, vec3(1.0, 0.94, 0.62), step(0.50, body)); gl_FragColor = vec4(f * a, 0.86 * a) * vTint.a; return; }
  if (kind < 6.5) { float k = 1.0 - sqrt(r); gl_FragColor = vec4((c * k * k + vec3(1.0, 0.97, 0.88) * smoothstep(0.74, 0.92, k)) * vWhat.w * vTint.a, 0.0); return; }
  if (kind < 7.5) { float k = smoothstep(1.0, 0.55, r); gl_FragColor = vec4(c * k * vWhat.w * vTint.a, 0.0); return; }
  float x = vOn.x * 0.5 + 0.5, k = 1.0 - abs(vOn.y); gl_FragColor = vec4(c * k * k * (1.0 - x) * vWhat.w, 0.0);
}`
const RIBBON_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position; attribute vec4 one; attribute vec4 two; attribute vec4 sideOne; attribute vec4 sideTwo; attribute vec4 tint; attribute vec4 what;
uniform mat4 viewProjection; uniform vec3 eye; uniform float now; uniform float low;
uniform vec4 struck[4];
varying vec2 vOn; varying vec4 vTint; varying vec3 vAge; varying float vRing;
void main() {
  float k = position.x * 0.5 + 0.5, across = position.y, born = mix(sideOne.w, sideTwo.w, k), age = now - born, stays = what.z, wide = mix(what.x, what.y, k), style = tint.a; vec3 at = mix(one.xyz, two.xyz, k), side = mix(sideOne.xyz, sideTwo.xyz, k);
  vOn = vec2(across, mix(one.w, two.w, k)); vTint = tint; vAge = vec3(age / max(stays, 0.001), age, what.w); vRing = 0.0;
  if (stays <= 0.0 || age >= stays || wide <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (style > 2.5) { vec3 over = cross(side, eye - at); side = over / max(length(over), 1e-5); }
  else if (style > 0.5) { vec3 over = cross(side, eye - at); side = over / max(length(over), 1e-5); wide *= style > 1.5 ? 1.0 - vAge.x * 0.75 : 1.0 - 0.5 * vAge.x * vAge.x; if (style > 1.5) at.y += age * age * 0.25; }
  else {
    vec3 n = cross(side, two.xyz - one.xyz); n /= max(length(n), 1e-5); side = normalize(side);
    at += n * sin(vOn.y * 5.0 - now * 1.7 + what.w * 6.0) * (0.006 + 0.022 * low) * min(1.0, age); wide *= smoothstep(0.0, 0.12, age) * (1.0 + 0.12 * low);
    for (int i = 0; i < 4; i++) { float t = now - struck[i].w, far = distance(at, struck[i].xyz); if (t < 1.4) { float w = max(0.0, 1.0 - abs(far - t * 1.5) * 5.0) * (1.0 - t / 1.4); vRing = max(vRing, w); at += n * w * 0.03 * sin(t * 30.0); } }
  }
  at += side * across * wide; gl_Position = viewProjection * vec4(at, 1.0);
}`
const RIBBON_FRAGMENT = /* glsl */ `
#extension GL_OES_standard_derivatives : enable
precision highp float;
varying vec2 vOn; varying vec4 vTint; varying vec3 vAge; varying float vRing;
uniform float now; uniform float beats; uniform float high; uniform float playing; uniform float bands[7];
vec3 band(float i) { return i < 0.5 ? vec3(1.0, 0.20, 0.27) : i < 1.5 ? vec3(1.0, 0.52, 0.14) : i < 2.5 ? vec3(1.0, 0.86, 0.22) : i < 3.5 ? vec3(0.28, 0.86, 0.38) : i < 4.5 ? vec3(0.18, 0.74, 0.98) : i < 5.5 ? vec3(0.36, 0.40, 1.0) : vec3(0.74, 0.32, 0.96); }
void main() {
  float x = abs(vOn.x);
  if (vTint.a > 2.5) { float a = 1.0 - smoothstep(0.75, 1.0, x); gl_FragColor = vec4(vTint.rgb * a, a); return; }
  if (vTint.a > 1.5) { float k = clamp(1.0 - x, 0.0, 1.0), left = 1.0 - vAge.x; vec3 c = mix(vTint.rgb, mix(vTint.rgb, vec3(1.0, 0.90, 0.50), 0.8), smoothstep(0.45, 0.85, k * left)); float a = smoothstep(0.0, 0.55, k) * left * sqrt(left); gl_FragColor = vec4(c * a * 1.05, 0.62 * a); return; }
  if (vTint.a > 0.5) { float k = 1.0 - x, left = 1.0 - smoothstep(0.55, 1.0, vAge.x); float core = smoothstep(0.58, 0.74, k), glow = k * k; gl_FragColor = vec4((vTint.rgb * glow * 0.95 * (1.0 - core) + mix(vTint.rgb, vec3(1.0, 0.98, 0.88), 0.66) * core) * left, (0.5 * glow * (1.0 - core) + 0.9 * core) * left); return; }
  // Paint: seven bands, each as bright as its notes are loud, with a light that runs along in time and glitter for the cymbals.
  float u = (vOn.x * 0.5 + 0.5) * 7.0, i = min(6.0, floor(u)), lit = 0.0, edge = fwidth(u) * 0.7; for (int j = 0; j < 7; j++) if (abs(float(j) - i) < 0.5) lit = bands[j];
  vec3 c = mix(band(i), band(min(6.0, i + 1.0)), smoothstep(1.0 - edge, 1.0, fract(u)) * 0.5);
  float run = fract(vOn.y * 0.55 - beats * 0.25), pulse = smoothstep(0.0, 0.10, run) * smoothstep(0.34, 0.10, run), a = smoothstep(1.0, 1.0 - min(0.5, fwidth(vOn.x) * 1.5), x) * smoothstep(1.0, 1.0 - 4.0 / 45.0, vAge.x);
  vec2 cell = vec2(floor(u * 1.6), floor(vOn.y * 46.0)); float h = fract(sin(dot(cell, vec2(41.3, 289.1)) + vAge.z * 77.0) * 43758.5453), glint = step(0.93, h) * pow(0.5 + 0.5 * sin(now * (2.0 + 3.0 * h) + h * 400.0), 8.0) * (0.45 + 0.9 * high);
  c *= 0.62 + 0.16 * (1.0 - playing) + 0.62 * lit + 0.30 * pulse * (0.4 + 0.6 * playing) + 0.75 * vRing; c += vec3(1.0, 0.98, 0.9) * (glint + 0.35 * vRing);
  gl_FragColor = vec4(c, 0.90) * a;
}`

/** One draw of squares, each with its own numbers; whoever fills it says which of them changed. */
class Sheet {
  readonly mesh: Mesh
  readonly material: ShaderMaterial
  private readonly buffer: Buffer
  constructor(scene: Scene, name: string, sources: [string, string], names: readonly string[], uniforms: string[], readonly data: Float32Array, readonly floats: number) {
    const engine = scene.getEngine(), mesh = this.mesh = new Mesh('party-' + name, scene)
    mesh.setVerticesData(VertexBuffer.PositionKind, [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]); mesh.setIndices([0, 1, 2, 0, 2, 3])
    this.buffer = new Buffer(engine, data, true, floats, false, true)
    names.forEach((kind, i) => mesh.setVerticesBuffer(this.buffer.createVertexBuffer(kind, i * 4, 4, floats, true)))
    const material = this.material = new ShaderMaterial('party-' + name, scene, { vertexSource: sources[0], fragmentSource: sources[1] }, { attributes: ['position', ...names], uniforms, needAlphaBlending: true })
    material.alphaMode = Constants.ALPHA_PREMULTIPLIED; material.disableDepthWrite = true; material.backFaceCulling = false
    mesh.material = material; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.forcedInstanceCount = 0; mesh.isVisible = false
  }
  /** Sends on so many, from this one. */
  send(from: number, many: number) { if (many > 0) this.buffer.updateDirectly(this.data.subarray(from * this.floats, (from + many) * this.floats), from * this.floats, many) }
  show(many: number) { this.mesh.isVisible = many > 0; this.mesh.forcedInstanceCount = many }
  dispose() { this.mesh.dispose(false, true); this.buffer.dispose() }
}

export class PartyFx {
  readonly paint = new Ribbons(ROOM.paint)
  readonly trails = new Ribbons(ROOM.trails)
  private readonly bits: Sheet
  private readonly painted: Sheet
  private readonly traced: Sheet
  /** Bits thrown since the beginning, and up to where they were sent on. */
  private thrown = 0
  private sent = 0
  private live = 0
  private until = -1
  private readonly loud = new Float32Array(7)
  private readonly struck = Array.from({ length: 16 }, (_, i): number => i % 4 === 3 ? -9 : 0)
  private hits = 0
  now = 0
  constructor(scene: Scene) {
    const wave = ['view', 'viewProjection', 'eye', 'now'], ribbon = ['viewProjection', 'eye', 'now', 'low', 'high', 'beats', 'playing', 'bands', 'struck'], parts = ['one', 'two', 'sideOne', 'sideTwo', 'tint', 'what']
    this.painted = new Sheet(scene, 'paint', [RIBBON_VERTEX, RIBBON_FRAGMENT], parts, ribbon, this.paint.data, PIECE)
    this.traced = new Sheet(scene, 'trails', [RIBBON_VERTEX, RIBBON_FRAGMENT], parts, ribbon, this.trails.data, PIECE)
    this.bits = new Sheet(scene, 'bits', [BIT_VERTEX, BIT_FRAGMENT], ['origin', 'going', 'tint', 'what'], wave, new Float32Array((BITS.flying + BITS.live) * FLOATS), FLOATS)
    // Paint first, then what shines in front of it.
    this.painted.mesh.alphaIndex = 3; this.traced.mesh.alphaIndex = 4; this.bits.mesh.alphaIndex = 5
  }
  /** Off it goes: from here, this fast, and this long. `drag` slows it, `falls` pulls it down, onto `floor`. */
  fly(kind: 'spark' | 'paper' | 'glitter' | 'twirl', at: Vec3, way: Vec3, tone: Rgb, size: number, life: number, drag: number, falls: number, floor: number, wait = 0) {
    const i = BITS.live + this.thrown++ % BITS.flying
    this.bits.data.set([at[0], at[1], at[2], this.now + wait, way[0], way[1], way[2], life, tone[0], tone[1], tone[2], BIT[kind], size, drag, falls, floor], i * FLOATS)
    this.until = Math.max(this.until, this.now + wait + life)
  }
  /** One that is said anew each frame. `more` and `bright` are the shader's own: see there. */
  draw(kind: 'bubble' | 'fire' | 'core' | 'spot' | 'beam', at: Vec3, size: number, tone: Rgb, more: Vec3 = [0, 0, 0], bright = 1, since = 0) {
    if (this.live >= BITS.live) return
    this.bits.data.set([at[0], at[1], at[2], this.now - since, more[0], more[1], more[2], 1e6, tone[0], tone[1], tone[2], BIT[kind], size, bright, 0, 0], this.live++ * FLOATS)
  }
  /** Somebody ran a hand through the paint here. */
  strike(at: Vec3) { const i = this.hits++ % 4 * 4; this.struck[i] = at[0]; this.struck[i + 1] = at[1]; this.struck[i + 2] = at[2]; this.struck[i + 3] = this.now }
  get busy() { return this.now < this.until || this.paint.busy(this.now) || this.trails.busy(this.now) }
  begin(seconds: number) { this.now += seconds; this.live = 0 }
  end(eye: Vector3, song: PartySong) {
    const { bits, now } = this, flying = now < this.until, fresh = this.thrown - this.sent
    // What was thrown since the last frame, in two pieces where it goes round the end; and the live ones.
    if (fresh >= BITS.flying) bits.send(BITS.live, BITS.flying)
    else if (fresh > 0) { const from = this.sent % BITS.flying, first = Math.min(fresh, BITS.flying - from); bits.send(BITS.live + from, first); bits.send(BITS.live, fresh - first) }
    this.sent = this.thrown
    if (flying) { bits.data.fill(0, this.live * FLOATS, BITS.live * FLOATS); bits.send(0, BITS.live) } else bits.send(0, this.live)
    bits.show(flying ? BITS.live + Math.min(this.thrown, BITS.flying) : this.live)
    bits.material.setVector3('eye', eye); bits.material.setFloat('now', now)
    bandsOf(song.notes, this.loud)
    for (const [sheet, ribbons] of [[this.painted, this.paint], [this.traced, this.trails]] as const) {
      const news = ribbons.changed(); if (news) sheet.send(...news)
      sheet.show(ribbons.busy(now) ? ribbons.filled : 0)
      const { material } = sheet
      material.setVector3('eye', eye); material.setFloat('now', now); material.setFloat('low', song.still ? 0 : song.low); material.setFloat('high', song.still || song.soft ? 0.3 : song.high); material.setFloat('beats', song.still ? 0 : song.beats); material.setFloat('playing', song.on); material.setFloats('bands', Array.from(this.loud, v => v * song.on)); material.setArray4('struck', this.struck)
    }
  }
  clear() { this.paint.clear(); this.trails.clear(); this.until = -1; this.thrown = this.sent = this.live = 0 }
  dispose() { this.bits.dispose(); this.painted.dispose(); this.traced.dispose() }
}
