// The light that hands and bodies make, drawn (Conductor resonance-worlds
// t-006, t-008). It mounts its effects on the rack beside those that follow
// music, so any world has them: packages/resonance/motionEffects.ts declares
// them, motion.ts says what somebody does. Four draws at most, none while
// nothing happens, and nothing is made before a hand has first done something.
import { Buffer, Mesh, Vector2, Vector3, VertexBuffer, VertexData } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import {
  DANCING_FLOOR, FIELDS_OF_LIGHT, FIELD_MS, FOOTPRINTS, GATHERING_SPARKS, GUIDE_LIGHTS, HAND_RIBBONS, MAGIC, MOTES, SPIRALS, SpiralBook, WAVE_MS, WAVE_WIDE,
  TILE, aimPoint, betweenNotes, ease, fieldGlow, fieldReach, handColor, lattice, nearestTile, placeHeight, placeNote, sizeOf, tileGlow, tileMiddles, trailMs, unit, waveReach,
} from '../../../packages/resonance/index.ts'
import type { BodyMotion, EffectFrame, EffectRack, MotionMark, MotionStyle, PointMotion, Rgb, V3, WorldColor } from '../../../packages/resonance/index.ts'
import { motionMaterials } from './motionShaders.ts'

const STRIDE = 16
const RIBBON = 11
/** Metres a hand goes before its ribbon has another point. */
const SPACING = 0.018
const SPIRAL_AT = MAGIC.loose, GUIDE_AT = SPIRAL_AT + MAGIC.spirals * MAGIC.spiralSparks, CORE_AT = GUIDE_AT + MAGIC.guides
const SIDES = ['left', 'right'] as const

type Point = { at: V3; along: V3; color: Rgb; alpha: number; wide: number; born: number }
type Ribbon = { points: Point[]; most: number; stroke: number; used: boolean }
type Field = { at: V3; strength: number; age: number; color: Rgb }
type Wave = { x: number; z: number; strength: number; age: number; color: Rgb }

export type MagicScene = {
  style: MotionStyle
  /** The world's colours this frame. */
  colors: WorldColor
  /** A small buzz in the visitor's own hand. */
  haptic?: (side: 'left' | 'right', strength: number) => void
}

export class MotionMagic {
  private readonly scene: Scene
  private readonly unmount: (() => void)[]
  private set: ReturnType<MotionMagic['make']> | undefined
  private place!: MagicScene
  /** Seconds since the first light of this lot; begins again when all of it has gone, so a long visit loses no precision. */
  private now = 0
  private next = 0
  private changed = false
  private rebuilt = false
  private looseUntil = 0
  private readonly motes = new Float32Array(MOTES * STRIDE)
  private readonly ribbons = new Map<string, Ribbon>()
  private readonly fields: Field[] = []
  private readonly waves: Wave[] = []
  private readonly spirals = new SpiralBook()
  private readonly path: V3[] = Array.from({ length: 6 }, () => [0, 0, 0])
  private guide = 0
  private wander = 0
  private readonly guideColor: Rgb = [1, 1, 1]
  private owed = 0
  private readonly cores = new Float32Array(MAGIC.bodies * 4)
  /** What copies stand round: x, z, and how many there are. */
  private readonly around = new Vector3(0, 0, 1)
  private readonly air = new Vector3()
  private readonly eye = new Vector3()
  private readonly tile = new Vector3()
  /** What was done since the page opened, for whoever checks. */
  readonly done: Record<MotionMark['kind'], number> = { together: 0, apart: 0, circle: 0, 'dance-step': 0, step: 0, point: 0 }

  constructor(scene: Scene, rack: EffectRack) {
    this.scene = scene
    this.unmount = [
      rack.mount(HAND_RIBBONS, frame => this.ribbon(frame)),
      rack.mount(GATHERING_SPARKS, frame => this.gather(frame)),
      rack.mount(FIELDS_OF_LIGHT, frame => this.field(frame)),
      rack.mount(SPIRALS, frame => this.spiral(frame)),
      rack.mount(DANCING_FLOOR, frame => this.dance(frame)),
      rack.mount(GUIDE_LIGHTS, frame => this.lead(frame)),
      rack.mount(FOOTPRINTS, frame => this.walk(frame)),
    ]
  }

  // ----- what is drawn with -----
  private make() {
    const { scene } = this, engine = scene.getEngine(), materials = motionMaterials(scene)
    const plain = (name: string, material: (typeof materials)[keyof typeof materials]) => {
      const mesh = new Mesh('motion-' + name, scene)
      mesh.material = material; mesh.isPickable = false; mesh.checkCollisions = false; mesh.alwaysSelectAsActiveMesh = true; mesh.setEnabled(false)
      return mesh
    }
    const instanced = (mesh: Mesh, data: Float32Array, stride: number, kinds: readonly (readonly [string, number])[]) => {
      const buffer = new Buffer(engine, data, true, stride, false, true)
      let at = 0
      for (const [kind, size] of kinds) { mesh.setVerticesBuffer(buffer.createVertexBuffer(kind, at, size, stride, true)); at += size }
      return buffer
    }
    const four = [0, 1, 2, 0, 2, 3]
    // Sparks: eight squares, of which as many are drawn as there are copies.
    const motes = plain('motes', materials.motes), corners: number[] = [], squares: number[] = []
    for (let copy = 0; copy < MAGIC.copies; copy++) { corners.push(-1, -1, copy, 1, -1, copy, 1, 1, copy, -1, 1, copy); squares.push(...four.map(i => i + copy * 4)) }
    motes.setVerticesData(VertexBuffer.PositionKind, corners); motes.setIndices(squares)
    const moteBuffer = instanced(motes, this.motes, STRIDE, [['from', 4], ['way', 4], ['tint', 4], ['what', 4]])
    motes.forcedInstanceCount = MOTES
    // Ribbons: one strip for each hand, the visitor's own two the longest.
    const ribbons = plain('ribbons', materials.ribbons), points = 2 * MAGIC.ownPoints + MAGIC.otherRibbons * MAGIC.otherPoints, strip = new Float32Array(points * 2 * RIBBON), joins: number[] = []
    let first = 0
    for (let one = 0; one < 2 + MAGIC.otherRibbons; one++) { const many = one < 2 ? MAGIC.ownPoints : MAGIC.otherPoints; for (let i = 0; i < many - 1; i++) { const a = (first + i) * 2; joins.push(a, a + 1, a + 3, a, a + 3, a + 2) } first += many }
    const ribbonBuffer = new Buffer(engine, strip, true, RIBBON)
    ribbons.setVerticesBuffer(ribbonBuffer.createVertexBuffer(VertexBuffer.PositionKind, 0, 3, RIBBON))
    ribbons.setVerticesBuffer(ribbonBuffer.createVertexBuffer('along', 3, 3, RIBBON))
    // How strong a point is, is in its colour already.
    ribbons.setVerticesBuffer(ribbonBuffer.createVertexBuffer('tint', 6, 3, RIBBON))
    ribbons.setVerticesBuffer(ribbonBuffer.createVertexBuffer('when', 9, 2, RIBBON))
    ribbons.setIndices(joins)
    const copies = instanced(ribbons, Float32Array.from({ length: MAGIC.copies }, (_, i) => i), 1, [['copy', 1]])
    ribbons.forcedInstanceCount = 1
    // The lattice.
    const fields = plain('fields', materials.fields), { ends } = lattice(), from: number[] = [], to: number[] = [], end: number[] = [], bars: number[] = []
    ends.forEach(([a, b], i) => { for (const [near, far, along, side] of [[a, b, 1, -1], [a, b, 1, 1], [b, a, -1, 1], [b, a, -1, -1]] as const) { from.push(...near); to.push(...far); end.push(along, side) } bars.push(...four.map(k => k + i * 4)) })
    fields.setVerticesData(VertexBuffer.PositionKind, from); fields.setVerticesData('other', to, false, 3); fields.setVerticesData('end', end, false, 2); fields.setIndices(bars)
    const places = new Float32Array(MAGIC.fields * MAGIC.copies * 8), fieldBuffer = instanced(fields, places, 8, [['place', 4], ['tint', 4]])
    fields.forcedInstanceCount = 1
    // The floor.
    const tiles = plain('tiles', materials.tiles), data = new VertexData(), spots: number[] = [], cells: number[] = [], rims: number[] = [], fans: number[] = []
    tileMiddles(MAGIC.tileRings).forEach(([x, z], i) => {
      spots.push(x, 0, z); cells.push(x, z); rims.push(0)
      for (let k = 0; k < 6; k++) { const a = (k + 0.5) * Math.PI / 3; spots.push(x + Math.sin(a + Math.PI / 6) * TILE * 0.93, 0, z + Math.cos(a + Math.PI / 6) * TILE * 0.93); cells.push(x, z); rims.push(1); fans.push(i * 7, i * 7 + 1 + k, i * 7 + 1 + (k + 1) % 6) }
    })
    data.positions = spots; data.indices = fans; data.applyToMesh(tiles)
    tiles.setVerticesData('cell', cells, false, 2); tiles.setVerticesData('rim', rims, false, 1)
    materials.tiles.setVector2('wide', new Vector2(WAVE_WIDE, MAGIC.tileRings * TILE * Math.sqrt(3)))
    // After what the room draws with glass and light of its own.
    for (const [i, mesh] of [tiles, fields, motes, ribbons].entries()) mesh.alphaIndex = 5000 + i
    return { materials, motes, moteBuffer, ribbons, strip, ribbonBuffer, copies, fields, places, fieldBuffer, tiles }
  }

  // ----- each frame: begin, then the rack, then end -----
  begin(place: MagicScene, deltaMs: number) {
    this.place = place
    this.now += Math.max(0, Math.min(250, deltaMs)) / 1000
  }
  private color(hand: PointMotion, side: 'left' | 'right', body: BodyMotion, frame: EffectFrame): Rgb {
    return handColor(frame.profile.settings.handColor, side, hand.at, body.eyes, body.yaw, this.place.colors, this.place.style.palette, this.now * 1000)
  }
  private at(mark: MotionMark, frame: EffectFrame): Rgb {
    const body = frame.motion.me.who === mark.who ? frame.motion.me : frame.motion.others.find(o => o.who === mark.who) ?? frame.motion.me
    const { palette } = this.place.style
    return frame.profile.settings.handColor === 'place' ? betweenNotes(placeNote(mark.at, body.eyes, body.yaw), palette, placeHeight(mark.at, body.eyes))
      : handColor(frame.profile.settings.handColor, mark.side, mark.at, body.eyes, body.yaw, this.place.colors, palette, this.now * 1000)
  }
  /** What both hands make is before the chest every time, so it takes another note each time instead, a fourth on; what flies out is the colour of what had gathered. */
  private pair(body: BodyMotion, frame: EffectFrame): Rgb {
    const { handColor: from } = frame.profile.settings, { palette } = this.place.style
    return from === 'place' ? betweenNotes((this.done.together * 5 + 1) % 12, palette, 0.7) : handColor(from, 'right', body.middle, body.eyes, body.yaw, this.place.colors, palette, this.now * 1000)
  }
  private marks(frame: EffectFrame, kind: MotionMark['kind']) { return frame.motion.marks.filter(m => m.kind === kind) }
  private count(frame: EffectFrame, marks: readonly MotionMark[], strength: number) {
    for (const mark of marks) { if (mark.who !== 'me') continue; this.done[mark.kind]++; if (strength > 0) { this.place.haptic?.(mark.side, strength); if (mark.kind === 'apart' || mark.kind === 'together') this.place.haptic?.('left', strength) } }
  }
  /** Sets one spark; its first four numbers are where and when it begins. */
  private put(i: number, from: V3, born: number, way: V3, life: number, tint: Rgb, bright: number, size: number, kind: number, a: number, b: number, seed: number) {
    const d = this.motes, o = i * STRIDE
    d[o] = from[0]; d[o + 1] = from[1]; d[o + 2] = from[2]; d[o + 3] = born; d[o + 4] = way[0]; d[o + 5] = way[1]; d[o + 6] = way[2]; d[o + 7] = life
    d[o + 8] = tint[0] * bright; d[o + 9] = tint[1] * bright; d[o + 10] = tint[2] * bright; d[o + 11] = size; d[o + 12] = kind; d[o + 13] = a; d[o + 14] = b; d[o + 15] = seed
    this.changed = true
  }
  private loose(from: V3, way: V3, life: number, tint: Rgb, bright: number, size: number, kind = 0, a = 0, b = 0) {
    this.put(this.next, from, this.now, way, life, tint, bright, size, kind, a, b, Math.random())
    this.next = (this.next + 1) % MAGIC.loose
    this.looseUntil = Math.max(this.looseUntil, this.now + life)
  }

  private ribbon(frame: EffectFrame) {
    const { motion, profile: { settings, strength, reacting } } = frame, on = reacting && settings.ribbons, life = trailMs(settings.handTrail, this.place.style.lingers) / 1000
    for (const ribbon of this.ribbons.values()) ribbon.used = false
    const draw = (id: string, hand: PointMotion, most: number, colour: () => Rgb) => {
      let ribbon = this.ribbons.get(id)
      if (!ribbon) { if (!on || hand.sweep <= 0.08 || this.ribbons.size >= 2 + MAGIC.otherRibbons) return; this.ribbons.set(id, ribbon = { points: [], most, stroke: hand.stroke, used: true }) }
      ribbon.used = true
      if (!on || !hand.seen || hand.sweep <= 0.08) return
      const { points } = ribbon, last = points[points.length - 1], before = points[points.length - 2], begins = !last || ribbon.stroke !== hand.stroke
      // Longer light is laid out more loosely, so that it lasts.
      const spacing = SPACING * (1 + 1.3 * unit(settings.handTrail)) * (most === MAGIC.ownPoints ? 1 : 2.5)
      ribbon.stroke = hand.stroke
      const point: Point = { at: [...hand.at], along: [0, 1, 0], color: colour(), alpha: hand.sweep * strength, wide: 0.026 * sizeOf(settings.handSize) * (0.45 + 0.55 * hand.sweep), born: this.now }
      if (begins) { if (last) last.alpha = 0; point.alpha = 0; points.push(point); points.push({ ...point, at: [...point.at] }) }
      else {
        const from = before ?? last!
        point.along = [point.at[0] - from.at[0], point.at[1] - from.at[1], point.at[2] - from.at[2]]
        if (Math.hypot(...point.along) < 1e-4) point.along = last!.along
        const settled = before && Math.hypot(last!.at[0] - before.at[0], last!.at[1] - before.at[1], last!.at[2] - before.at[2]) >= spacing
        // The end goes with the hand; it stays behind once it is far enough from the one before.
        if (settled) { last!.along = [point.at[0] - before.at[0], point.at[1] - before.at[1], point.at[2] - before.at[2]]; point.along = [point.at[0] - last!.at[0], point.at[1] - last!.at[1], point.at[2] - last!.at[2]]; if (Math.hypot(...point.along) < 1e-4) point.along = last!.along; points.push(point) } else points[points.length - 1] = point
      }
      while (points.length > most) points.shift()
    }
    const { me } = motion
    for (const side of SIDES) draw('me|' + side, me.hands[side], MAGIC.ownPoints, () => this.color(me.hands[side], side, me, frame))
    for (const body of motion.others) for (const side of SIDES) draw(body.who + '|' + side, body.hands[side], MAGIC.otherPoints, () => this.color(body.hands[side], side, body, frame))
    for (const [id, thing] of motion.things) draw('thing|' + id, thing, MAGIC.otherPoints, () => this.color(thing, 'right', me, frame))
    for (const [id, ribbon] of this.ribbons) {
      while (ribbon.points.length && this.now - ribbon.points[0]!.born > life) ribbon.points.shift()
      if (!ribbon.points.length && (!ribbon.used || !on)) this.ribbons.delete(id)
    }
    this.life = life; this.swell = motion.beat.swell * 0.8
  }
  private life = 1
  private swell = 0

  private gather(frame: EffectFrame) {
    const { motion, profile: { settings, strength, reacting }, deltaMs } = frame, on = reacting && settings.sparks, bodies = [motion.me, ...motion.others]
    this.count(frame, this.marks(frame, 'together'), on ? 0.3 : 0)
    for (let i = 0; i < MAGIC.bodies; i++) {
      const body = bodies[i], o = i * 4, pull = on && body ? body.levels.gather * (0.25 + 0.75 * body.charge) : 0
      if (body && pull > 0) for (let k = 0; k < 3; k++) this.cores[o + k] = body.middle[k]!
      this.cores[o + 3] = pull > this.cores[o + 3]! ? ease(this.cores[o + 3]!, pull, deltaMs, 200) : ease(this.cores[o + 3]!, pull, deltaMs, 140)
      if (!body || pull < 0.05) continue
      const tint = this.pair(body, frame)
      this.put(CORE_AT + i, body.middle, 0, [0, 0, 0], 1, tint, 0.8 * strength, 0.1 * sizeOf(settings.handSize), 5, i, 0, 0)
      // From all round, faster the longer they are held together.
      this.owed += (i ? 0.4 : 1) * (18 + 46 * body.charge) * (0.25 + settings.particles) * deltaMs / 1000
      while (this.owed >= 1) {
        this.owed--
        const turn = Math.random() * 6.283, up = Math.random() * 2 - 1, flat = Math.sqrt(1 - up * up), far = 0.45 + Math.random() * 0.75
        this.loose([body.middle[0] + Math.sin(turn) * flat * far, body.middle[1] + up * far, body.middle[2] + Math.cos(turn) * flat * far], [0, 0, 0], 0.7 + Math.random() * 0.7, tint, 0.9 * strength, 0.022 * sizeOf(settings.handSize), 1, i)
      }
    }
    if (!bodies.some(b => b.levels.gather > 0.05)) this.owed = 0
  }

  private field(frame: EffectFrame) {
    const { profile: { settings, strength, reacting }, deltaMs } = frame, on = reacting && settings.fields, marks = this.marks(frame, 'apart')
    this.soft = settings.soft
    for (const field of this.fields) field.age += deltaMs
    while (this.fields.length && this.fields[0]!.age >= FIELD_MS) this.fields.shift()
    this.count(frame, marks, on ? 0.7 : 0)
    if (!on) { this.fields.length = 0; return }
    for (const mark of marks) {
      const color = this.pair(frame.motion.others.find(o => o.who === mark.who) ?? frame.motion.me, frame), size = sizeOf(settings.handSize)
      if (this.fields.length >= MAGIC.fields) this.fields.shift()
      this.fields.push({ at: [...mark.at], strength: mark.strength * strength, age: 0, color })
      // What had gathered goes with it.
      for (let i = Math.round((14 + 60 * mark.strength) * (0.25 + settings.particles)); i > 0; i--) {
        const turn = Math.random() * 6.283, up = Math.random() * 2 - 1, flat = Math.sqrt(1 - up * up), speed = (1 + 3.4 * mark.strength) * (0.5 + Math.random() * 0.5)
        this.loose(mark.at, [Math.sin(turn) * flat * speed, up * speed, Math.cos(turn) * flat * speed], (0.5 + trailMs(settings.handTrail) / 2500) * (0.6 + Math.random() * 0.6), color, strength, 0.024 * size)
      }
    }
  }
  private soft = false

  private spiral(frame: EffectFrame) {
    const { motion, profile: { settings, strength, reacting }, values, deltaMs } = frame, on = reacting && settings.spirals, marks = this.marks(frame, 'circle'), size = sizeOf(settings.handSize)
    this.count(frame, marks, on ? 0.45 : 0)
    if (!on) this.spirals.clear()
    else for (const mark of marks) {
      const { place } = this.spirals.draw(mark, settings.handTrail, this.at(mark, frame)), one = this.spirals.list[place]!, many = Math.round(MAGIC.spiralSparks * Math.min(1, 0.4 + settings.particles * 0.6))
      for (let i = 0; i < MAGIC.spiralSparks; i++) this.put(SPIRAL_AT + place * MAGIC.spiralSparks + i, one.center, 0, [0, 0, 0], 1, one.color, i < many ? strength : 0, 0.028 * size * (0.6 + (i * 0.37) % 1 * 0.8), 2, place, 0, (i * 0.6180339) % 1)
    }
    this.spirals.update(deltaMs, values.calm ?? 0)
    this.breathe = 1 + 0.18 * motion.beat.swell
  }
  private breathe = 1

  private dance(frame: EffectFrame) {
    const { motion, profile: { settings, strength, reacting }, deltaMs } = frame, on = reacting && settings.dance > 0 && motion.me.floor !== null, marks = this.marks(frame, 'dance-step')
    for (const wave of this.waves) wave.age += deltaMs
    while (this.waves.length && this.waves[0]!.age >= WAVE_MS) this.waves.shift()
    this.count(frame, marks, 0)
    if (!on) { this.waves.length = 0; return }
    const { me } = motion
    const wave = (x: number, z: number, much: number, color: Rgb) => { if (this.waves.length >= MAGIC.waves) this.waves.shift(); this.waves.push({ x, z, strength: much * strength * settings.dance, age: 0, color }) }
    if (frame.fired) for (const mark of marks.slice(0, 1)) {
      // Every step has the next note; with music, the chord's own.
      const note = this.done['dance-step'] * 5 % 12
      wave(mark.at[0], mark.at[2], 0.5 + 0.4 * mark.strength, settings.handColor === 'music' && this.place.colors.amount > 0.05 ? [...this.place.colors.voices[this.done['dance-step'] % 3]!.color] : betweenNotes(note, this.place.style.palette, 0.6))
    }
    // The slow inner beat is felt underfoot too, faintly, for as long as somebody moves.
    else if (settings.handTiming === 'inner' && motion.beat.struck && motion.still < 0.5 && !this.waves.length) wave(me.eyes[0], me.eyes[2], 0.2, betweenNotes(motion.beat.count % 12, this.place.style.palette, 0.5))
    if (this.waves.length) { const [x, z] = nearestTile(me.eyes[0], me.eyes[2]); this.tile.set(x, me.floor!, z) }
  }

  private lead(frame: EffectFrame) {
    const { motion, values, profile: { settings, strength, reacting }, deltaMs } = frame, { me } = motion, marks = this.marks(frame, 'point').filter(m => m.who === 'me'), to = aimPoint(me)
    this.count(frame, marks, reacting && settings.guides ? 0.2 : 0)
    const was = this.guide
    this.guide = reacting && settings.guides ? values.here! * strength : 0
    if (this.guide < 0.01) return
    if (to && me.pointing) {
      const hand = me.hands[me.pointing]
      if (was < 0.05) for (const p of this.path) for (let k = 0; k < 3; k++) p[k] = hand.at[k]!
      this.wander = 0
      this.follow(to, deltaMs, 300)
      const tint = this.color(hand, me.pointing, me, frame)
      for (let k = 0; k < 3; k++) this.guideColor[k] = ease(this.guideColor[k]!, tint[k]!, deltaMs, 250)
      const size = sizeOf(settings.handSize), many = MAGIC.guides * (0.4 + 0.6 * settings.particles)
      for (let i = 0; i < MAGIC.guides; i++) this.put(GUIDE_AT + i, [0, 0, 0], 0, [0, 0, 0], 1, this.guideColor, i < many ? 0.95 : 0, 0.05 * size * (0.6 + (i * 0.71) % 1 * 0.7), 3, 0, (i / MAGIC.guides) ** 1.3 * 4.9, (i * 0.6180339) % 1)
      return
    }
    // Nobody leads them: they drift about where they were left.
    this.wander += deltaMs / 1000
    const head = this.path[0]!, w = this.wander
    this.follow([head[0] + Math.sin(w * 0.9) * 0.5, head[1] + Math.sin(w * 0.6 + 1) * 0.25, head[2] + Math.cos(w * 0.7) * 0.5], deltaMs, 700)
  }
  private follow(to: V3, deltaMs: number, ms: number) {
    this.path.forEach((p, i) => { const goal = i ? this.path[i - 1]! : to; for (let k = 0; k < 3; k++) p[k] = ease(p[k]!, goal[k]!, deltaMs, i ? 95 : ms) })
  }

  private walk(frame: EffectFrame) {
    const { profile: { settings, strength, reacting } } = frame, on = reacting && settings.footprints, marks = this.marks(frame, 'step')
    this.count(frame, marks, 0)
    if (on) for (const mark of marks) {
      // Left and right are neighbours of the way they go: east is another note than north.
      const note = ((mark.turn / (Math.PI * 2) * 12 + (mark.side === 'left' ? 0 : 2)) % 12 + 12) % 12
      const tint = settings.handColor === 'music' && this.place.colors.amount > 0.05 ? this.place.colors.mix : betweenNotes(note, this.place.style.palette, 0.5)
      this.loose(mark.at, [0, 0, 0], 1.5 + trailMs(settings.handTrail, this.place.style.lingers) / 1000 * 1.5, tint, strength, 0.165, 4, mark.turn, mark.side === 'left' ? 1 : -1)
    }
  }

  end(mirror: number, me: BodyMotion, eye: Vector3, deltaMs: number) {
    const loose = this.looseUntil > this.now, ribbons = [...this.ribbons.values()].some(r => r.points.length > 1), spirals = this.spirals.list.some(s => s), cores = [0, 1, 2, 3].some(i => this.cores[i * 4 + 3]! > 0.01)
    const motes = loose || spirals || cores || this.guide >= 0.01, busy = motes || ribbons || this.fields.length > 0 || this.waves.length > 0
    if (!busy) {
      if (this.set) for (const mesh of [this.set.motes, this.set.ribbons, this.set.fields, this.set.tiles]) if (mesh.isEnabled(false)) mesh.setEnabled(false)
      // Nothing is left that knows the time.
      if (this.now > 60) { this.now = 0; this.looseUntil = 0; this.motes.fill(0); this.changed = true }
      this.around.set(me.eyes[0], me.eyes[2], mirror)
      return
    }
    // Copies stand round where they stood when it began, and come along slowly when they walk away.
    const { around, air } = this
    if (Math.hypot(me.eyes[0] - around.x, me.eyes[2] - around.y) > 0.6) { around.x = ease(around.x, me.eyes[0], deltaMs, 1500); around.y = ease(around.y, me.eyes[2], deltaMs, 1500) }
    around.z = mirror; this.eye.copyFrom(eye)
    const { materials, ...set } = this.set ??= this.make(), { style } = this.place, eyes = this.eye
    air.set(style.rises, style.sways, 0)
    set.motes.setEnabled(motes); set.ribbons.setEnabled(ribbons); set.fields.setEnabled(this.fields.length > 0); set.tiles.setEnabled(this.waves.length > 0)
    if (motes) {
      if (this.changed) { set.moteBuffer.updateDirectly(this.motes, 0); this.changed = false }
      if (this.mirrored !== mirror || !this.rebuilt) { this.rebuilt = true; this.mirrored = mirror; set.motes.subMeshes[0]!.indexCount = 6 * mirror }
      const m = materials.motes, at: number[] = [], up: number[] = [], path: number[] = []
      this.spirals.list.forEach((s, i) => { at.push(...(s?.center ?? [0, 0, 0]), (s?.radius ?? 1) * (s?.turn ?? 1) * this.breathe); up.push(...(s?.normal ?? [0, 1, 0]), this.spirals.glow(i)) })
      for (const p of this.path) path.push(...p, this.guide)
      m.setFloat('now', this.now); m.setVector3('eye', eyes); m.setVector3('mirror', around); m.setVector3('air', air)
      m.setArray4('cores', Array.from(this.cores)); m.setArray4('spiralAt', at); m.setArray4('spiralUp', up); m.setArray4('path', path)
    }
    if (ribbons) {
      this.lay(set.strip)
      set.ribbonBuffer.updateDirectly(set.strip, 0)
      set.ribbons.forcedInstanceCount = mirror
      const m = materials.ribbons
      m.setFloat('now', this.now); m.setFloat('life', this.life); m.setFloat('swell', this.swell); m.setVector3('eye', eyes); m.setVector3('mirror', around); m.setVector3('air', air)
    }
    if (this.fields.length) {
      let n = 0
      for (const field of this.fields) for (let copy = 0; copy < mirror; copy++) {
        const a = copy / mirror * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = field.at[0] - around.x, z = field.at[2] - around.y
        set.places.set([around.x + x * c + z * s, field.at[1], around.y - x * s + z * c, fieldReach(field.age, field.strength), ...field.color, fieldGlow(field.age, field.strength, this.soft)], n++ * 8)
      }
      set.fieldBuffer.updateDirectly(set.places, 0)
      set.fields.forcedInstanceCount = n
      materials.fields.setFloat('now', this.now); materials.fields.setVector3('eye', eyes)
    }
    if (this.waves.length) {
      const waves: number[] = [], tints: number[] = []
      for (let i = 0; i < MAGIC.waves; i++) { const w = this.waves[i]; waves.push(w?.x ?? 0, w?.z ?? 0, w ? waveReach(w.age) : 0, w ? tileGlow(waveReach(w.age), w.age, w.strength, this.soft) : 0); tints.push(...(w?.color ?? [0, 0, 0]), 1) }
      materials.tiles.setArray4('waves', waves); materials.tiles.setArray4('waveTints', tints); materials.tiles.setVector3('base', this.tile)
    }
  }
  private mirrored = 0
  private lay(into: Float32Array) {
    let first = 0
    const list = [...this.ribbons.entries()], own = ['me|left', 'me|right'].map(id => this.ribbons.get(id)), others = list.filter(([id]) => !id.startsWith('me|')).map(([, r]) => r)
    for (let one = 0; one < 2 + MAGIC.otherRibbons; one++) {
      const many = one < 2 ? MAGIC.ownPoints : MAGIC.otherPoints, points = (one < 2 ? own[one] : others[one - 2])?.points ?? []
      for (let i = 0; i < many; i++) {
        // What is over stands on the last point, with no width.
        const p = points[Math.min(i, points.length - 1)], shown = p && i < points.length ? p.alpha : 0
        for (const side of [0, 1]) {
          const o = ((first + i) * 2 + side) * RIBBON
          if (!p) { into.fill(0, o, o + RIBBON); continue }
          into[o] = p.at[0]; into[o + 1] = p.at[1]; into[o + 2] = p.at[2]; into[o + 3] = p.along[0]; into[o + 4] = p.along[1]; into[o + 5] = p.along[2]
          into[o + 6] = p.color[0] * shown; into[o + 7] = p.color[1] * shown; into[o + 8] = p.color[2] * shown; into[o + 9] = p.born; into[o + 10] = (side ? 1 : -1) * p.wide * (shown > 0 ? 1 : 0.0001)
        }
      }
      first += many
    }
  }
  /** Everything goes out at once: they went somewhere else. */
  clear() {
    this.ribbons.clear(); this.fields.length = this.waves.length = 0; this.spirals.clear(); this.cores.fill(0); this.guide = 0; this.looseUntil = 0
    this.motes.fill(0); this.changed = true
  }
  /** What is in the air, for whoever checks. */
  get shown() { return { ribbons: [...this.ribbons.values()].filter(r => r.points.length > 1).length, fields: this.fields.length, waves: this.waves.length, spirals: this.spirals.list.filter(s => s).length, guide: this.guide, loose: this.looseUntil > this.now } }
  dispose() {
    for (const off of this.unmount) off()
    if (!this.set) return
    const { materials, motes, ribbons, fields, tiles, moteBuffer, ribbonBuffer, copies, fieldBuffer } = this.set
    for (const mesh of [motes, ribbons, fields, tiles]) mesh.dispose()
    for (const one of Object.values(materials)) one.dispose()
    for (const buffer of [moteBuffer, ribbonBuffer, copies, fieldBuffer]) buffer.dispose()
  }
}
