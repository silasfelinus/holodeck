// The show overhead, drawn (Conductor resonance-worlds t-030). What goes off, where and how
// brightly is packages/resonance/skyShow.ts; this is one mesh and one shader for all of it, in one
// draw that only adds light. The corners know what they belong to (`kind`), and the graphics
// chip puts them there, so nothing is sent each frame but a few numbers.
import { Constants, Mesh, ShaderMaterial, Vector3, Vector4, VertexBuffer } from '@babylonjs/core'
import type { Scene, TransformNode } from '@babylonjs/core'
import { noteColor } from '../../../packages/resonance/color.ts'
import type { Palette } from '../../../packages/resonance/color.ts'
import type { EffectRack } from '../../../packages/resonance/effects.ts'
import { BALL, BLOOM_SPARKS } from '../../../packages/resonance/skyFigures.ts'
import { SKY, SKY_TRIANGLES, SkyShow } from '../../../packages/resonance/skyShow.ts'
import type { V3 as Vec3 } from '../../../packages/resonance/motion.ts'
import { SPARK_LOOKS, VEILS } from '../../../packages/resonance/skyStyles.ts'
import type { SkyStyle } from '../../../packages/resonance/skyStyles.ts'
import type { WorldColor } from '../../../packages/resonance/worldColor.ts'
import { DARK, SHOW, SHOW_UNIFORMS, showOn } from './theatreLight'
import type { ShowLight } from './theatreLight'

/** Of everything, how much a slower headset draws: whole veils, stars and blooms are left out, never half a one. */
const SHARES = [1, 0.75, 0.5, 0.34] as const

const VERTEX = /* glsl */ `precision highp float;
// own: across and along, -1 to 1 or 0 to 1. kind.x: 0 veil, 1 spark, 2 the glow in a bloom, 3 comet, 4 ring, 5 star, 6 the line; kind.y: which; kind.z: how far along; kind.w: its own number.
attribute vec3 position; attribute vec2 own; attribute vec4 kind; attribute vec3 figA; attribute vec3 figB; attribute vec3 figC; attribute vec3 figD;
uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform vec3 across; uniform vec3 above; uniform float time; uniform float share;
// place: the middle and how far out; span: lowest, highest, which way it faces, how far round. now_: veils, their height, awake, sparkle. much: stars, line, strength, rises.
uniform vec4 place; uniform vec4 span; uniform vec4 now_; uniform vec4 much; uniform float veil; uniform float grain;
uniform vec3 tones[12]; uniform float notes[12]; uniform vec3 rest_;
uniform vec4 bloomAt[${SKY.blooms}]; uniform vec4 bloomTone[${SKY.blooms}]; uniform vec4 bloomHow[${SKY.blooms}];
uniform vec4 cometFrom[${SKY.comets}]; uniform vec4 cometTo[${SKY.comets}]; uniform vec4 cometTone[${SKY.comets}];
uniform vec4 rings[${SKY.rings}]; uniform vec4 line_[${SKY.line}]; uniform vec3 haze;
varying vec4 vC; varying vec4 vU; varying float vKind;
${SHOW}
const float TAU = 6.2831853;
vec3 onDome(float yaw, float up, float r) { return vec3(place.x + sin(yaw) * r, mix(span.x, span.y, up), place.z + cos(yaw) * r); }
/** How strong the notes are at a place between two of them, 0 to 12. */
float sounding(float at) { float n = mod(at, 12.0), i = floor(n); int a = int(i), b = int(mod(i + 1.0, 12.0)); return mix(notes[a], notes[b], smoothstep(0.0, 1.0, n - i)); }
vec3 toned(float at) { float n = mod(at, 12.0), i = floor(n); int a = int(i), b = int(mod(i + 1.0, 12.0)); return mix(tones[a], tones[b], smoothstep(0.0, 1.0, n - i)); }
void main() {
  vec3 at = vec3(0.0, -999.0, 0.0), tone = vec3(1.0); float light = 0.0; int which = int(kind.y + 0.5); vU = vec4(own, 0.0, kind.w); vKind = kind.x;
  if (kind.x < 0.5) {
    // A veil: three deep, each with all twelve notes in it, some way further round than the last.
    float cut = veil > 3.5 ? 1.0 : veil, x = kind.z, n = x * 12.0 + kind.y * 4.0, level = cut > 1.5 && cut < 2.5 ? notes[int(mod(floor(n), 12.0))] : sounding(n), far = place.w * (0.98 - 0.13 * kind.y);
    float yaw = span.z + (x - 0.5) * span.w * (1.0 - 0.10 * kind.y) + 0.16 * sin(time * 0.05 + kind.y * 2.0), fold = cut > 1.5 && cut < 2.5 ? 0.0 : cut > 2.5 ? 0.6 * sin(x * 150.0) : sin(x * 23.0 + time * 0.21 + kind.y * 1.7) + 0.55 * sin(x * 51.0 - time * 0.33);
    float high = cut > 1.5 && cut < 2.5 ? 0.06 + 0.86 * level * (0.45 + 0.55 * now_.y) : 0.30 + 0.12 * sin(x * 9.0 + time * 0.13 + kind.y) + 0.50 * level * (0.4 + 0.6 * now_.y);
    vec3 foot = onDome(yaw, 0.0, far + fold * 1.9); float room = (span.y - span.x) * high, base = cut < 0.5 || cut > 2.5 ? span.y - room * (1.0 - own.y) : span.x + (cut > 1.5 ? 0.0 : (span.y - span.x) * (0.16 + 0.05 * sin(x * 13.0 + time * 0.11))) + room * own.y;
    at = vec3(foot.x, base, foot.z); if (cut < 1.5) at.xz += vec2(sin(time * 0.17 + own.y * 2.2 + x * 7.0), cos(time * 0.14 + own.y * 2.0 + x * 6.0)) * 1.1 * (cut < 0.5 ? 1.0 - own.y : own.y);
    tone = mix(rest_, toned(veil > 1.5 && veil < 2.5 ? floor(n) : n), clamp(0.25 + level * 1.6, 0.0, 1.0) * now_.z);
    light = (mix(0.11, 0.09, now_.z) + 0.62 * level) * mix(0.75, 1.0, now_.x) * mix(1.0, now_.x + 0.25, now_.z) * smoothstep(0.0, 0.06, x) * smoothstep(1.0, 0.94, x) * step(kind.y / 3.0, share - 0.01);
    vU = vec4(x, own.y, level, kind.y);
  } else if (kind.x < 2.5) {
    vec4 b = bloomAt[which], how = bloomHow[which];
    if (how.x > 0.002) {
      vec3 to = normalize(eye - b.xyz), side = normalize(cross(vec3(0.0, 1.0, 0.0), to) + vec3(0.0001, 0.0, 0.0)), up = cross(to, side); float size = b.w * how.y;
      if (kind.x < 1.5) {
        vec3 f = how.w < -0.5 ? position : how.w < 0.5 ? figA : how.w < 1.5 ? figB : how.w < 2.5 ? figC : figD, loose = position;
        at = b.xyz + (side * f.x + up * f.y + to * (f.z + loose.z * 0.10)) * size;
        // Then it comes apart, each spark its own way.
        at += (side * loose.x + up * loose.y + to * loose.z) * how.z * b.w * 0.55 + vec3(0.0, much.w * how.z * b.w * 0.45 * (0.6 + 0.8 * kind.w), 0.0);
        float wink = 0.72 + 0.28 * sin(time * (3.0 + 4.0 * kind.w) + kind.w * 60.0); tone = mix(bloomTone[which].rgb, vec3(1.0), 0.18 + 0.22 * fract(kind.w * 7.0));
        light = how.x * wink * 2.2; float wide = (0.034 + 0.024 * fract(kind.w * 13.0)) * b.w * (1.0 - 0.45 * how.z); wide = max(wide, length(at - eye) * 0.0042); at += (across * own.x + above * own.y) * wide;
      } else { at = b.xyz + (across * own.x + above * own.y) * b.w * (0.5 + 0.9 * how.y); tone = bloomTone[which].rgb; light = how.x * 0.30 * (1.0 - how.z); }
    }
  } else if (kind.x < 3.5) {
    vec4 a = cometFrom[which], b = cometTo[which];
    if (b.w > 0.002) {
      // The head is where it has come to, and the tail is where it was.
      float u = clamp(a.w - kind.z * 0.30, 0.0, 1.0); vec3 way = b.xyz - a.xyz, p = a.xyz + way * u; float bow = length(way) * 0.10; p.y += bow * 4.0 * u * (1.0 - u) * step(0.0, much.w + 9.0);
      vec3 side = normalize(cross(way, p - eye) + vec3(0.0, 0.0001, 0.0)); float wide = max(0.13 + 0.10 * b.w, length(p - eye) * 0.0042) * (1.0 - kind.z);
      at = p + side * own.x * wide; tone = mix(cometTone[which].rgb, vec3(1.0), 0.55 * (1.0 - kind.z)); light = b.w * (1.0 - kind.z) * (1.0 - kind.z) * 1.4;
    }
  } else if (kind.x < 4.5) {
    vec4 r = rings[which];
    if (r.y > 0.002) {
      // Out from straight overhead, down to where the sky begins.
      float yaw = kind.z * TAU, out_ = clamp(r.x + own.x * (0.018 + 0.030 * r.x), 0.0, 1.2), up = sqrt(max(0.0, 1.0 - out_ * out_ * 0.96)); at = onDome(yaw, up, place.w * min(1.04, out_));
      tone = toned(r.z); light = r.y * (0.55 + 0.45 * sin(yaw * 3.0 + r.z)) * smoothstep(0.02, 0.16, r.x) * smoothstep(1.15, 0.8, r.x) * 0.8;
    }
  } else if (kind.x < 5.5) {
    at = onDome(position.x * TAU, position.y, place.w * sqrt(max(0.08, 1.0 - position.y * position.y * 0.92)) * 0.99); float near = length(at - eye), note = notes[which];
    float wink = 0.5 + 0.5 * sin(time * (0.5 + 1.7 * kind.w) + kind.w * 50.0), quick = step(0.62, fract(kind.w * 17.0 + floor(time * 6.0) * 0.317));
    tone = mix(rest_ * 0.5 + 0.5, tones[which], clamp(note * 1.6, 0.0, 0.9)); light = much.x * step(position.z, share) * (0.16 + 0.34 * wink * wink + 0.95 * note + 0.9 * now_.w * quick);
    at += (across * own.x + above * own.y) * near * (0.0026 + 0.0030 * kind.w * kind.w + 0.0042 * note + 0.0016 * now_.w * quick) * (grain > 2.5 ? 1.7 : 1.0);
  } else {
    // The tune: newest at the left, and carried off to the right.
    vec4 p = line_[which]; float u = kind.z, yaw = span.z + (u - 0.5) * 1.9, y = 0.42 + 0.30 * p.x + 0.02 * sin(u * 9.0 - time * 1.3); at = onDome(yaw, y, place.w * 0.80);
    at.y += own.x * (0.16 + 0.30 * p.y * (1.0 - u) + 0.22 * p.w) * (1.0 - 0.6 * u); tone = mix(tones[int(p.z + 0.5)], vec3(1.0), 0.25); light = much.y * p.y * smoothstep(0.0, 0.05, u) * smoothstep(1.0, 0.55, u) * 1.1;
  }
  float far = length(at - eye); vec3 left = exp(-far * haze);
  light *= much.z * clearOfShow(at, eye) * houseLights(at, eye) * smoothstep(0.6, 2.4, far);
  vC = vec4(tone * left, light); gl_Position = light > 0.002 ? viewProjection * vec4(at + home, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`
const FRAGMENT = /* glsl */ `precision highp float;
uniform float time; uniform float veil; uniform float grain;
varying vec4 vC; varying vec4 vU; varying float vKind;
void main() {
  float a = 0.0; vec3 tone = vC.rgb;
  if (vKind < 0.5) {
    float x = vU.x, y = vU.y, level = vU.z, k = vU.w;
    if (veil < 0.5) {
      // Light that has come down through waves: brightest at the top, in soft shafts that wander.
      float ray = 0.5 + 0.5 * sin(x * 118.0 + sin(x * 31.0 + time * 0.23) * 3.0 + k), fine = 0.5 + 0.5 * sin(x * 267.0 - time * 0.41 + k * 3.0);
      a = y * y * (1.4 - 0.4 * y) * smoothstep(1.0, 0.86, y) * (0.40 + 0.62 * ray * ray + 0.30 * fine * ray);
    } else if (veil < 1.5) {
      // Northern lights: a bright hem, and tall rays that thin out upward.
      float ray = 0.5 + 0.5 * sin(x * 150.0 + sin(x * 37.0 - time * 0.19) * 3.4 + k), fine = 0.5 + 0.5 * sin(x * 340.0 + time * 0.5);
      a = smoothstep(0.0, 0.10, y) * exp(-y * (3.1 - 1.3 * ray)) * smoothstep(1.0, 0.7, y) * (0.55 + 0.55 * ray + 0.25 * fine * ray) * 1.5; tone = mix(tone, tone.brg * 0.8 + 0.1, smoothstep(0.25, 0.95, y) * 0.5);
    } else if (veil < 2.5) {
      // A graph: columns of lit squares, the topmost brightest.
      vec2 cell = vec2(fract(x * 48.0), fract(y * (6.0 + 16.0 * level))); float on = step(0.10, cell.x) * step(cell.x, 0.90) * step(0.16, cell.y) * step(cell.y, 0.86);
      a = on * (0.34 + 0.55 * y + 0.6 * smoothstep(0.90, 1.0, y)) * (0.75 + 0.25 * step(0.5, fract(x * 24.0 + 0.25)));
    } else if (veil > 3.5) {
      // Fallout: threads of it, each with a bright drop that runs down it and leaves some behind.
      float col = floor(x * 190.0), odd = fract(sin(col * 12.9898 + k * 4.1) * 43758.5453), fall = fract(y + time * (0.05 + 0.09 * odd) + odd * 7.0), thread = smoothstep(0.5, 0.12, abs(fract(x * 190.0) - 0.5)) * step(0.30, odd);
      a = thread * (0.16 + 1.5 * pow(1.0 - fall, 7.0)) * smoothstep(0.0, 0.16, y) * smoothstep(1.0, 0.72, y) * (0.5 + 0.9 * level) + 0.16 * smoothstep(0.0, 0.3, y) * smoothstep(1.0, 0.4, y) * level;
    } else {
      // Cloth of light: pleats, and a gold hem along the bottom.
      float pleat = 0.5 + 0.5 * sin(x * 150.0 + 0.8 * sin(y * 3.0 + k)), hem = smoothstep(0.10, 0.03, y) * smoothstep(0.0, 0.02, y);
      a = (0.18 + 0.85 * pleat * pleat * pleat) * smoothstep(1.0, 0.55, y) * (0.55 + 0.45 * (1.0 - y)) + hem * (0.5 + 0.5 * pleat); tone = mix(tone, vec3(1.0, 0.78, 0.36), hem * 0.8);
    }
  } else if (vKind < 1.5 || vKind > 4.5 && vKind < 5.5) {
    vec2 p = vU.xy; float r = dot(p, p);
    if (grain < 0.5) a = (1.0 - r) * (1.0 - r) + 0.55 * smoothstep(0.30, 0.05, r);
    else if (grain < 1.5) { float t = atan(p.y, p.x); a = smoothstep(1.0, 0.1, r * (1.5 + 0.9 * cos(t * 5.0 + vU.w * 9.0))) ; }
    else if (grain < 2.5) a = step(max(abs(p.x), abs(p.y)), 0.72) * (0.7 + 0.5 * step(max(abs(p.x), abs(p.y)), 0.36));
    else if (grain > 3.5) { float ring = abs(length(p * vec2(1.0, 2.3)) - 0.78), other = abs(length(p * vec2(2.3, 1.0)) - 0.78); a = 0.9 * smoothstep(0.16, 0.0, r) + 0.7 * smoothstep(0.22, 0.05, min(ring, other)); }
    else { vec2 q = abs(p); a = smoothstep(0.085, 0.0, q.x * q.y) * (1.0 - r) + 0.8 * smoothstep(0.14, 0.0, r); }
    if (r > 1.0) discard;
  } else if (vKind < 2.5) { float r = dot(vU.xy, vU.xy); if (r > 1.0) discard; a = (1.0 - r) * (1.0 - r); }
  else a = (1.0 - vU.x * vU.x) * (1.0 - vU.x * vU.x * 0.5);
  gl_FragColor = vec4(tone * a * vC.a, 1.0);
}`

const UNIFORMS = ['viewProjection', 'home', 'eye', 'across', 'above', 'time', 'share', 'place', 'span', 'now_', 'much', 'veil', 'grain', 'tones', 'notes', 'rest_', 'bloomAt', 'bloomTone', 'bloomHow', 'cometFrom', 'cometTo', 'cometTone', 'rings', 'line_', 'haze', ...SHOW_UNIFORMS]
const lose = (n: number) => { const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s) }

/** Everything there is to draw, once: which corner belongs to what. */
function corners(style: SkyStyle) {
  const position: number[] = [], own: number[] = [], kind: number[] = [], figs: number[][] = [[], [], [], []], indices: number[] = []
  const put = (p: readonly number[], o: readonly number[], k: readonly number[], f?: readonly (readonly number[])[]) => { position.push(...p); own.push(...o); kind.push(...k); figs.forEach((list, i) => list.push(...(f?.[i] ?? [0, 0, 0]))) }
  const square = (p: readonly number[], k: readonly number[], f?: readonly (readonly number[])[]) => { const first = position.length / 3; for (const o of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) put(p, o, k, f); indices.push(first, first + 1, first + 2, first, first + 2, first + 3) }
  const strip = (type: number, which: number, steps: number, low: number, seed = 0, by: (i: number) => number = () => which) => { for (let i = 0; i <= steps; i++) for (const o of [[low, 0], [1, 1]] as const) { put([0, 0, 0], type === 0 ? [0, o[1]] : [o[0], i / steps], [type, by(i), i / steps, seed]); if (i && o[1]) { const n = position.length / 3 - 1; indices.push(n - 3, n - 2, n - 1, n - 2, n, n - 1) } } }
  for (let v = 0; v < SKY.veils; v++) strip(0, v, SKY.veilSteps, 0)
  for (let b = 0; b < SKY.blooms; b++) { square([0, 0, 0], [2, b, 0, 0]); for (let i = 0; i < BLOOM_SPARKS; i++) square(BALL[i]!, [1, b, i / BLOOM_SPARKS, lose(i + 0.3)], [0, 1, 2, 3].map(n => (style.figures[n % style.figures.length] ?? BALL)[i]!)) }
  for (let c = 0; c < SKY.comets; c++) strip(3, c, SKY.cometSteps, -1)
  for (let r = 0; r < SKY.rings; r++) strip(4, r, SKY.ringSteps, -1)
  // Few low down and few right overhead; the last number says which are left out first.
  for (let i = 0; i < SKY.stars; i++) square([lose(i * 3), 0.12 + 0.86 * lose(i * 3 + 1) ** 1.2, (i + 0.5) / SKY.stars], [5, i % 12, 0, lose(i * 3 + 2)])
  strip(6, 0, SKY.line - 1, -1, 0, i => i)
  return { position, own, kind, figs, indices }
}

export class SkyShowMesh {
  readonly show: SkyShow
  private readonly mesh: Mesh
  private readonly paint: ShaderMaterial
  private readonly color: WorldColor
  private palette: Palette | null = null
  private level = 0
  /** Where whoever looks was in the last frame. */
  eyes: Vec3 = [0, 1.6, 0]
  private readonly flat = { bloomAt: new Array<number>(SKY.blooms * 4).fill(0), bloomTone: new Array<number>(SKY.blooms * 4).fill(0), bloomHow: new Array<number>(SKY.blooms * 4).fill(0), cometFrom: new Array<number>(SKY.comets * 4).fill(0), cometTo: new Array<number>(SKY.comets * 4).fill(0), cometTone: new Array<number>(SKY.comets * 4).fill(0), rings: new Array<number>(SKY.rings * 4).fill(0), line_: new Array<number>(SKY.line * 4).fill(0) }

  /** `home`: where the world's own middle stands. `order`: after what is solid, among what only glows. */
  constructor(scene: Scene, parent: TransformNode, home: Vector3, style: SkyStyle, color: WorldColor, order = 6) {
    this.color = color; this.show = new SkyShow(style, color, SKY_TRIANGLES(BLOOM_SPARKS))
    const paint = this.paint = new ShaderMaterial('sky-show-' + style.id, scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, { attributes: ['position', 'own', 'kind', 'figA', 'figB', 'figC', 'figD'], uniforms: UNIFORMS, needAlphaBlending: true })
    paint.alphaMode = Constants.ALPHA_ONEONE; paint.disableDepthWrite = true; paint.backFaceCulling = false
    paint.setVector3('home', home); paint.setVector4('place', new Vector4(...style.middle, style.radius)); paint.setVector4('span', new Vector4(style.low, style.high, style.facing, style.round)); paint.setVector3('haze', new Vector3(...style.haze))
    paint.setFloat('veil', VEILS.indexOf(style.veil)); paint.setFloat('grain', SPARK_LOOKS.indexOf(style.spark)); paint.setFloat('share', 1); showOn([paint], DARK)
    const { position, own, kind, figs, indices } = corners(style), mesh = this.mesh = new Mesh('sky-show-' + style.id, scene)
    mesh.setVerticesData(VertexBuffer.PositionKind, position); mesh.setVerticesData('own', own, false, 2); mesh.setVerticesData('kind', kind, false, 4); figs.forEach((data, i) => mesh.setVerticesData('fig' + 'ABCD'[i], data, false, 3)); mesh.setIndices(indices)
    mesh.material = paint; mesh.parent = parent; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.doNotSyncBoundingInfo = true; mesh.metadata = { seenFrom: 900 }; mesh.alphaIndex = order
  }
  /** Puts its effects on the rack or takes them off. */
  listen(rack: EffectRack, on: boolean) { if (on) this.show.mount(rack); else this.show.leave() }
  /** How much of it this device draws, 0 all to 3 the least. */
  detail(level: number) { if (level === this.level) return; this.level = level; this.paint.setFloat('share', SHARES[Math.max(0, Math.min(3, level))]!) }
  light(light: ShowLight) { showOn([this.paint], light) }
  broken() { return this.paint.getEffect()?.getCompilationError() ? this.paint.name : '' }

  /** Once a frame while somebody is there; `eyes` and `look` in the world's own metres. */
  update(deltaMs: number, eyes: Vec3, look: Vec3, pace = 1) {
    const { show, paint, flat, color } = this, { now, style } = show, camera = this.mesh.getScene().activeCamera
    this.eyes = eyes; show.step(deltaMs, eyes, look, pace)
    if (this.palette !== color.palette) { this.palette = color.palette; paint.setArray3('tones', Array.from({ length: 12 }, (_, n) => noteColor(n, color.palette, 0.62)).flat()) }
    paint.setFloat('time', now.time); paint.setVector3('eye', new Vector3(...eyes)); paint.setVector3('rest_', new Vector3(...color.mix)); paint.setFloats('notes', Array.from(show.notes))
    if (camera) { paint.setVector3('across', camera.getDirection(Vector3.RightReadOnly)); paint.setVector3('above', camera.getDirection(Vector3.UpReadOnly)) }
    paint.setVector4('now_', new Vector4(now.veils, now.height, now.awake, now.spark)); paint.setVector4('much', new Vector4(now.stars || 0.3, now.line, style.strength, style.rises))
    show.blooms.forEach((b, i) => { const { lit, open, loose } = show.shows(b); put(flat.bloomAt, i, b.at, style.bloom * b.size); put(flat.bloomTone, i, b.tone, 0); flat.bloomHow.splice(i * 4, 4, lit, open, loose, b.figure) })
    show.comets.forEach((c, i) => { put(flat.cometFrom, i, c.from, Math.max(0, c.age / c.life)); put(flat.cometTo, i, c.to, show.cometLit(c)); put(flat.cometTone, i, c.tone, 0) })
    show.rings.forEach((r, i) => flat.rings.splice(i * 4, 4, r.age / 2.3, show.ringLit(r), r.note, 0))
    show.line.forEach((p, i) => flat.line_.splice(i * 4, 4, p.high, p.sure, p.note, show.notes[p.note] ?? 0))
    for (const [name, data] of Object.entries(flat)) paint.setArray4(name, data)
  }
  dispose() { this.show.leave(); this.paint.dispose(); this.mesh.dispose() }
}
function put(into: number[], i: number, [x, y, z]: readonly number[], w: number) { into[i * 4] = x!; into[i * 4 + 1] = y!; into[i * 4 + 2] = z!; into[i * 4 + 3] = w }
