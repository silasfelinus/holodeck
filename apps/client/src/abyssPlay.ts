// What there is to play with in the sanctuary, drawn (Conductor resonance-worlds t-030): beds of
// fan worms, five coral drums, seahorses, a wedge of squid, and strings of lamps on the
// stones. Where they are and what they answer to is packages/abyssal/play.ts. Seven draws for
// all of it; the pillars, the pipes, the jellyfish and the mantas are drawn where they were.
import { Matrix, Mesh, Quaternion, Vector2, Vector3, Vector4, VertexData } from '@babylonjs/core'
import type { Ray, Scene, ShaderMaterial, TransformNode } from '@babylonjs/core'
import { DRUMS, MY_RING, SEAHORSES, SQUAD, SQUID, SeaPlay, garlands, meadows } from '../../../packages/abyssal/play.ts'
import type { Found, Hand } from '../../../packages/abyssal/play.ts'
import { drum, garland, seahorse, squid, tuft, worm } from '../../../packages/abyssal/playShapes.ts'
import type { SeaHearing } from '../../../packages/abyssal/hearing.ts'

import { MANTAS, roundAt } from '../../../packages/abyssal/life.ts'
import { PILLARS } from '../../../packages/abyssal/plan.ts'
import type { Vec3 } from '../../../packages/abyssal/plan.ts'
import type { Shape } from '../../../packages/abyssal/shapes.ts'
import type { Resonance } from '../../../packages/resonance/engine.ts'
import { NET, SEA, TWELVE } from './abyssShaders'
import type { AbyssPaint } from './abyssShaders'
import type { AbyssSound } from './abyssSound'
import { SHOW } from './theatreLight'

const WORM_VERTEX = `precision highp float;
attribute vec3 position; attribute vec4 color; attribute vec2 own; attribute vec4 tint;
#include<instancesDeclaration>
uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform float time; uniform vec4 shy[4]; uniform vec2 dance; uniform float dusk;
${TWELVE}
varying vec3 vP; varying vec3 vN; varying vec3 vU; varying vec3 vOwn; varying vec4 vLit;
void main() {
  #include<instancesVertex>
  vec3 foot = finalWorld[3].xyz - home, up = normalize(finalWorld[1].xyz), x = normalize(finalWorld[0].xyz), z = normalize(finalWorld[2].xyz); float size = length(finalWorld[1].xyz), open = 1.0;
  // SeaPlay.open: whatever comes near closes them.
  for (int i = 0; i < 4; i++) if (shy[i].w > 0.0) open = min(open, smoothstep(0.55, 1.0, length(foot + vec3(0.0, size * 0.7, 0.0) - shy[i].xyz) / shy[i].w));
  int which = int(tint.a + 0.5); float sings = notes[which], breath = 0.5 + 0.5 * sin(time * 0.9 + foot.x * 1.3 + foot.z * 1.7);
  float wide = open * (0.40 + 0.08 * breath + 0.24 * min(1.0, sings)), high = size * mix(0.22, 0.56 + 0.08 * min(1.0, sings), open);
  up = normalize(up + vec3(sin(time * 0.8 + foot.x * 1.1), 0.0, cos(time * 0.7 + foot.z * 1.2)) * 0.12 + vec3(sin(dance.x * 6.2831853 - foot.x * 0.4), 0.0, 0.0) * dance.y * 0.32);
  vec3 at; bool stalk = color.r < 0.8;
  if (stalk) { vec3 side = normalize(cross(up, eye - foot)); at = foot + up * high * own.y + side * position.x * size * 0.045; vN = normalize(eye - foot); }
  else { vec3 out_ = x * position.x + z * position.z; float rim = own.y - 1.0; at = foot + up * (high + rim * size * (0.50 - 0.34 * wide)) + out_ * size * mix(0.045, 0.05 + wide, rim); vN = normalize(out_ * 0.5 - up * 0.2 + vec3(0.0, 0.7, 0.0)); }
  vP = at; vU = vec3(own.x, max(0.0, own.y - 1.0), stalk ? 0.0 : 1.0); vOwn = tint.rgb;
  vLit = vec4(noteTones[which], (sings * (1.1 + 0.5 * dusk) + (1.0 - open) * 0.25 + 0.20 + (0.30 + 0.25 * breath) * dusk));
  gl_Position = viewProjection * vec4(at + home, 1.0);
}`
const WORM = `precision highp float;
uniform vec3 eye; uniform float time;
varying vec3 vP; varying vec3 vN; varying vec3 vU; varying vec3 vOwn; varying vec4 vLit;
${SEA}${NET}${SHOW}
void main() {
  vec3 n = normalize(vN); float up = n.y * 0.5 + 0.5, far = length(vP - eye), near = smoothstep(9.0, 3.0, far);
  vec3 light = mix(vec3(0.23, 0.33, 0.43), vec3(0.50, 0.70, 0.74), up) + vec3(0.80, 0.95, 0.78) * net(vP.xz, time) * 0.8; light *= dark(vP);
  vec3 own = vec3(0.34, 0.30, 0.34), glow = vec3(0.0);
  if (vU.z > 0.5) {
    // Feathers from the middle to the rim, and rings of a paler colour across them.
    float ray = abs(fract(vU.x * 21.0) - 0.5) * 2.0, barb = abs(fract(vU.x * 63.0 + vU.y * 5.0) - 0.5) * 2.0; if (vU.y > 0.22 && ray + barb * 0.22 > mix(2.0, 1.12 - 0.42 * vU.y, near)) discard;
    float ring = smoothstep(0.45, 0.75, abs(fract(vU.y * 1.9 + 0.1) - 0.5) * 2.0); own = mix(vOwn, vec3(1.0, 0.96, 0.92), 0.55 * ring) * (0.55 + 0.55 * vU.y) * (1.12 - 0.30 * ray * near);
    glow = mix(vOwn, vLit.rgb, clamp(vLit.a, 0.0, 0.85)) * vLit.a * (0.25 + 0.95 * vU.y * vU.y + 0.35 * ring);
  }
  vec3 colour = own * light + glow + fromShow(vP, n) * own; colour /= max(1.0, max(colour.r, max(colour.g, colour.b)) * 0.94);
  gl_FragColor = vec4(sunk(colour, vP, eye) * houseLights(vP, eye), 1.0);
}`
/** Drums (mood.w 0), seahorses (1) and squid (2). `tint`: colour, and how lit; `mood`: how far struck or shut, a number of its own, and the colour running along it. */
const BEAST_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own; attribute vec4 tint; attribute vec4 mood;
#include<instancesDeclaration>
uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform float swell; uniform float dusk;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit;
void main() {
  #include<instancesVertex>
  vec3 p = position; float t = time + mood.y * 9.0, glow = color.a * (0.45 + 0.30 * dusk + tint.a);
  if (mood.w < 0.5) { p.y -= own.x * mood.x * 0.16; glow = color.a * (0.35 + 0.25 * dusk + tint.a * (1.0 + 0.6 * sin(own.x * 14.0 - mood.z * 30.0))); }
  else if (mood.w < 1.5) { if (own.x > 2.5) p.x += sin(time * 21.0 + p.y * 90.0) * 0.012; else p.xz += vec2(sin(t * 1.7 + own.y * 4.0), cos(t * 1.3 + own.y * 3.0)) * own.x * 0.035; glow *= 0.85 + 0.35 * sin(own.y * 16.0 - time * 3.0 + mood.y * 20.0); }
  else {
    float mantle = own.y < 1.0 ? sin(own.y * 3.0) : 0.0; p.xy *= 1.0 - 0.36 * mood.x * mantle; p.z += own.y < 1.0 ? mood.x * 0.06 : -mood.x * 0.05 * own.y;
    if (own.x > 2.5) p.y += sin(time * 6.5 - own.y * 6.0 + mood.y * 20.0) * 0.07;
    if (own.y > 1.0) { float k = own.y - 1.0; p.xy *= 1.0 + (1.0 - mood.x) * 0.9 * k; p.x += sin(t * 2.6 - k * 4.0) * 0.05 * k; p.y += cos(t * 2.1 - k * 3.5) * 0.05 * k; }
    // Colours chase one another down its skin.
    float band = 0.5 + 0.5 * sin(own.y * 11.0 - time * 5.0 + mood.y * 20.0 + position.x * 9.0); glow = max(glow, tint.a * band * band * 0.95 * step(own.y, 1.0)) + color.a * tint.a * 0.4;
  }
  vP = (finalWorld * vec4(p, 1.0)).xyz - home; vN = normalize(mat3(finalWorld) * normal); vC = vec4(color.rgb * tint.rgb, clamp(glow, 0.0, 1.6)); vLit = tint.rgb;
  gl_Position = viewProjection * vec4(vP + home, 1.0);
}`
const BEAST = `precision highp float;
uniform vec3 eye; uniform float time; uniform vec4 lamp;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit;
${SEA}${NET}${SHOW}
void main() {
  if (goneForShow(vP, eye, gl_FragCoord.xy)) discard;
  vec3 n = normalize(vN); float day = max(0.0, dot(n, DAY)), up = n.y * 0.5 + 0.5, rim = 1.0 - abs(dot(n, normalize(eye - vP)));
  vec3 light = mix(vec3(0.20, 0.28, 0.42), vec3(0.50, 0.74, 0.78), up) + vec3(0.50, 0.62, 0.52) * day + vec3(0.80, 0.95, 0.78) * net(vP.xz, time) * smoothstep(0.1, 0.6, day); light *= dark(vP);
  vec3 to = lamp.xyz - vP; float close_ = dot(to, to); light += vec3(1.35, 0.98, 0.62) * lamp.w * max(0.0, dot(n, to) / sqrt(close_ + 0.01) * 0.6 + 0.4) / (1.0 + close_ * 0.32) + fromShow(vP, n);
  vec3 colour = vC.rgb * light + (vLit * 0.35 + vec3(0.05, 0.16, 0.20)) * rim * rim + mix(vLit, vec3(1.0), 0.18) * vC.a * (0.75 + 0.35 * rim); colour /= max(1.0, max(colour.r, max(colour.g, colour.b)) * 0.94);
  gl_FragColor = vec4(sunk(colour, vP, eye) * houseLights(vP, eye), 1.0);
}`

type Herd = { mesh: Mesh; matrices: Float32Array; tint: Float32Array; mood: Float32Array }
const NOBODY: readonly Hand[] = []

export class AbyssPlay {
  readonly play = new SeaPlay()
  /** What a ray rests on now. */
  aimed: Found | null = null
  private readonly paint: AbyssPaint
  private readonly wormPaint: ShaderMaterial
  private readonly beastPaint: ShaderMaterial
  private readonly worms: Mesh
  private readonly strings: Mesh
  private readonly meadow: Mesh
  private readonly herds: { drums: Herd; horses: Herd; squid: Herd }
  private readonly tones = Array.from({ length: SQUID }, () => [0.7, 0.6, 1] as Vec3)
  private readonly struck = new Float32Array(DRUMS.length).fill(9)
  private hands: readonly Hand[] = []
  private small = 0

  constructor(scene: Scene, root: TransformNode, home: Vector3, paint: AbyssPaint) {
    this.paint = paint; const { play } = this
    const solid = ['position', 'normal', 'color', 'own', 'tint']
    this.wormPaint = paint.make('worm', WORM_VERTEX, WORM, { attributes: ['position', 'color', 'own', 'tint'], uniforms: ['noteTones', 'notes', 'shy', 'dance'], both: true })
    this.beastPaint = paint.make('beast', BEAST_VERTEX, BEAST, { attributes: [...solid, 'mood'], uniforms: ['swell'], both: true })
    for (const m of [this.wormPaint, this.beastPaint]) paint.ready(m, home)
    this.wormPaint.setArray3('noteTones', new Array(36).fill(1)); this.wormPaint.setFloats('notes', new Array(12).fill(0)); this.wormPaint.setVector2('dance', Vector2.Zero())
    const mesh = (name: string, s: Shape, material: ShaderMaterial, matrices: Float32Array, more: Record<string, [Float32Array, number]>, moving: boolean) => {
      const made = new Mesh('abyss-' + name, scene), data = new VertexData(); data.positions = s.positions; data.normals = s.normals; data.colors = s.colors; data.indices = s.indices; data.applyToMesh(made); made.setVerticesData('own', s.own, false, 2)
      made.hasVertexAlpha = false; made.material = material; made.parent = root; made.isPickable = false; made.metadata = { seenFrom: 400 }
      made.thinInstanceSetBuffer('matrix', matrices, 16, !moving); for (const [key, [values, stride]] of Object.entries(more)) made.thinInstanceSetBuffer(key, values, stride, !moving)
      if (moving) made.alwaysSelectAsActiveMesh = true; else { made.thinInstanceRefreshBoundingInfo(true); made.computeWorldMatrix(true); made.freezeWorldMatrix(); made.doNotSyncBoundingInfo = true }
      return made
    }
    const up = new Vector3(), q = new Quaternion(), turn = new Quaternion(), size = new Vector3(), at = new Vector3(), m = new Matrix()
    const beds = new Float32Array(16 * play.worms.length), tint = new Float32Array(4 * play.worms.length)
    play.worms.forEach((w, i) => { up.set(...w.lean); Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, up, q); Quaternion.RotationAxisToRef(Vector3.UpReadOnly, w.yaw, turn); q.multiplyInPlace(turn); Matrix.ComposeToRef(size.setAll(w.size), q, at.set(...w.at), m); m.copyToArray(beds, i * 16); tint.set([...w.tone, w.note], i * 4) })
    this.worms = mesh('worms', worm(), this.wormPaint, beds, { tint: [tint, 4] }, false)
    const grown = (name: string, s: Shape, all: readonly { at: Vec3; long: number; tone: Vec3; note: number }[]) => {
      const places = new Float32Array(16 * all.length), dyed = new Float32Array(4 * all.length)
      all.forEach((g, i) => { Matrix.ComposeToRef(size.setAll(g.long), Quaternion.RotationAxisToRef(Vector3.UpReadOnly, i * 1.7, q), at.set(...g.at), m); m.copyToArray(places, i * 16); dyed.set([...g.tone, g.note], i * 4) })
      return mesh(name, s, paint.living, places, { tint: [dyed, 4] }, false)
    }
    this.strings = grown('garlands', garland(), garlands()); this.meadow = grown('meadows', tuft(), meadows())
    const herd = (name: string, s: Shape, many: number, kind: number): Herd => { const matrices = new Float32Array(16 * many), tint = new Float32Array(4 * many), mood = new Float32Array(4 * many); for (let i = 0; i < many; i++) mood.set([0, i * 0.37 % 1, 0, kind], i * 4); return { mesh: mesh(name, s, this.beastPaint, matrices, { tint: [tint, 4], mood: [mood, 4] }, true), matrices, tint, mood } }
    this.herds = { drums: herd('drums', drum(4), DRUMS.length, 0), horses: herd('seahorses', seahorse(), SEAHORSES.length, 1), squid: herd('squid', squid(), SQUID, 2) }
    DRUMS.forEach((d, i) => { Matrix.ComposeToRef(size.set(d.radius, d.at[1] / 4, d.radius), Quaternion.RotationAxisToRef(Vector3.UpReadOnly, i * 2, q), at.set(...d.at), m); m.copyToArray(this.herds.drums.matrices, i * 16) })
    this.herds.drums.mesh.thinInstanceBufferUpdated('matrix')
  }
  /** What answers in sound, light and bubbles. */
  join(sound: AbyssSound, sea: SeaHearing, strike: (note: number, how: number) => void, flare: (from: Vec3, note: number) => void) {
    this.play.onPlay = (kind, id, at, note, hard, high) => {
      if (kind === 'worms') { sound.pluck(note, high, at); return }
      strike(note, 0.6 + 0.4 * hard)
      if (kind === 'drum') { this.struck[id] = 0; sound.drum(note, at, hard, 1 - id / (DRUMS.length - 1)) }
      else if (kind === 'pillar') { sound.pillar(note, at); flare([at[0], at[1] + 1, at[2]], note) }
      else if (kind === 'pipe') { sound.pipe(note, at); sea.bubbles(at, 1); flare(at, note) }
      else if (kind === 'jelly') sound.jelly(note, at, high < 0)
      else if (kind === 'squid') { sound.squirt(note, at); sea.bubbles(at, 1) }
      else if (kind === 'seahorse') sound.purr(note, at)
      else { sound.call(note, at); if (kind === 'turtle') sea.bubbles(at, 0.8) }
    }
  }
  tones12(tones: number[]) { this.wormPaint.setArray3('noteTones', tones) }
  /** `small`: how many small jellyfish are shown. */
  detail(level: number, small: number, creatures: number) {
    this.small = small; const n = this.play.many = Math.round(this.play.worms.length * [1, 0.72, 0.5, 0.3][level]!); this.worms.thinInstanceCount = n
    this.strings.thinInstanceCount = [60, 48, 36, 24][level]!; this.meadow.thinInstanceCount = [800, 600, 400, 200][level]!
    const some = (h: Herd, most: number) => { const n = Math.round(most * creatures); h.mesh.setEnabled(n > 0); if (n) h.mesh.thinInstanceCount = n }
    some(this.herds.squid, [8, 7, 5, 3][level]!); some(this.herds.horses, SEAHORSES.length)
  }
  private ray(ray: Ray, from: Vec3) { return this.play.find(from, [ray.direction.x, ray.direction.y, ray.direction.z], this.small) }
  aim(ray: Ray | null, from: Vec3) { return this.aimed = ray ? this.ray(ray, from) : null }
  /** Trigger or click. */
  press(found: Found) { this.play.strike(found) }
  touch(hands: readonly Hand[]) { this.hands = hands; return this.play.touch(hands, this.small) }

  /** For the browser checks: where some of each are, from these eyes. */
  places(eyes: readonly number[]) {
    const { play } = this, now = this.now, from = (at: readonly number[]) => at.map((v, i) => Math.round((v - eyes[i]!) * 100) / 100), few = (many: number, at: (i: number) => readonly number[]) => Array.from({ length: many }, (_, i) => from(at(i)))
    return { drum: DRUMS.map(d => from(d.at)), pillar: PILLARS.filter(p => p.whole).map(p => from([p.at[0], 2.6, p.at[2]])), seahorse: few(2, i => play.seahorse(i, now).at), jelly: few(3, i => play.jelly(i, now).at), squid: few(3, i => play.squid(i, now).at), manta: MANTAS.map(m => from(roundAt(m, now))) }
  }
  private now = 0
  /** Once a frame, after the music. `notes`: how each sounds now, with whatever was struck by hand. */
  update(deltaMs: number, now: number, eyes: Vec3, sea: SeaHearing, sound: Pick<Resonance, 'harmony' | 'active' | 'note'>, notes: readonly number[], lamp: Vector4): string[] {
    const { play, herds, paint, wormPaint, beastPaint, aimed } = this, felt = play.step(deltaMs, now, eyes, this.hands, sound, sea.now.snare), dt = Math.min(0.1, deltaMs / 1000)
    this.now = now
    // A hand is told of anew each frame; one that is not has gone.
    this.hands = NOBODY
    for (const m of [wormPaint, beastPaint]) { m.setFloat('time', now % 3600); m.setVector3('eye', new Vector3(...eyes)) }
    beastPaint.setVector4('lamp', lamp)
    wormPaint.setFloats('notes', notes as number[]); wormPaint.setVector2('dance', new Vector2(sea.now.danceTurn % 1, sea.now.dance)); wormPaint.setArray4('shy', play.shy.flatMap(s => [...s.at, s.radius]))
    paint.mine(play.ring.at, 0.3 + play.ring.age * MY_RING.speed, play.ringLit())
    const q = new Quaternion(), size = new Vector3(), at = new Vector3(), m = new Matrix(), on = (kind: Found['kind'], id: number) => aimed?.kind === kind && aimed.id === id ? 0.45 : 0
    DRUMS.forEach((d, i) => { const age = this.struck[i]! += dt; herds.drums.tint.set([...d.tone, play.drums[i]! * 1.2 + on('drum', i) + 0.35 * sea.now.beat * sea.now.sure], i * 4); herds.drums.mood[i * 4] = Math.exp(-age * 5) * Math.cos(age * 34); herds.drums.mood[i * 4 + 2] = Math.min(9, age) })
    SEAHORSES.forEach((h, i) => {
      const { at: spot, tip } = play.seahorse(i, now, sea.now.beats, sea.now.sure), state = play.horses[i]!
      // They look at whoever comes by.
      const near = Math.hypot(eyes[0] - spot[0], eyes[2] - spot[2]) < 6, yaw = (near ? Math.atan2(eyes[0] - spot[0], eyes[2] - spot[2]) + 0.6 * Math.sin(now * 0.3 + i) : now * 0.2 + i) + play.spin(i)
      Quaternion.RotationYawPitchRollToRef(yaw, tip * 0.6, tip, q); Matrix.ComposeToRef(size.setAll(0.62 * (1 + 0.12 * state.lit)), q, at.set(...spot), m); m.copyToArray(herds.horses.matrices, i * 16)
      herds.horses.tint.set([...h.tone, state.lit * 1.3 + on('seahorse', i) + 0.6 * notes[h.note]!], i * 4)
    })
    // The first wears the note that sings, and it runs down the wedge from one to the next.
    const lead = sound.note === null ? sea.color.look.colors[0] : sea.color.note(sound.note)
    for (let i = 0; i < SQUID; i++) {
      const tone = this.tones[i]!, goal = i ? this.tones[i - 1]! : lead, k = 1 - Math.exp(-dt / 0.22); for (let c = 0; c < 3; c++) tone[c]! += (goal[c]! - tone[c]!) * k
      const pose = play.squid(i, now); Quaternion.RotationYawPitchRollToRef(pose.yaw, pose.pitch, pose.roll, q); Matrix.ComposeToRef(size.setAll(SQUAD.size * (1 + 0.1 * (i % 3))), q, at.set(...pose.at), m); m.copyToArray(herds.squid.matrices, i * 16)
      herds.squid.tint.set([...tone, 0.25 + 0.5 * sea.now.pillars + 0.6 * play.squad.jet * sea.now.awake + play.squad.flush + on('squid', i)], i * 4); herds.squid.mood[i * 4] = Math.max(play.squad.jet, 0.35 + 0.35 * Math.sin(now * 2.2 + i))
    }
    for (const h of Object.values(herds)) for (const name of ['matrix', 'tint', 'mood'] as const) if (h !== herds.drums || name !== 'matrix') h.mesh.thinInstanceBufferUpdated(name)
    return felt
  }
}
