// What stands and moves round the player's floor in each location of Finders Keepers.
// huntRoom.ts asks a set for its ground, its flats and what dresses a heap, and tells it
// once a frame who is looking where; everything in here may be missed without missing the game.
import { DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core'
import type { BaseTexture, Scene, ShaderMaterial } from '@babylonjs/core'
import type { HuntItem, HuntRoom, Shape, Vec3 } from '../../../packages/finders-keepers/contract.ts'
import type { Heap } from '../../../packages/finders-keepers/heap.ts'
import type { Population } from '../../../packages/finders-keepers/place.ts'
import { build, empty } from '../../../packages/finders-keepers/shape.ts'
import type { Geometry } from '../../../packages/finders-keepers/shape.ts'
import { BATH, BIG_ONE, BUBBLE, DROP, FAR_DUCK, NEAR_DUCK, NOTICES, PERISCOPE, RIPPLE, TAP_AT, bath, slab, sticks, tub, wander, water } from './huntBath'
import { MILL, cowBody, cowHead, farm, flat, millSails, saucer, saucerBeam } from './huntFarm'
import type { HuntPaint } from './huntShaders'
import { BANG, BOMB, CRUMBS, EVERYBODY, FUSE, GLOBE, PUFF, SPARK, STICK, UMBRELLA, at as around, clod, farmBelow, globe, hill } from './huntNight'
import { EARTH } from '../../../packages/finders-keepers/rooms/stars.ts'
import { Batch } from './huntBatch'
import { INK } from '../../../packages/finders-keepers/shape.ts'
import { fit, rounded } from './huntBoard'
import { FLAME, FLAMES, LAMP, PENDULUM, PORTRAITS, PUPILS, SHOP, SHOP_NOTICES, TALL_CLOCK, shelving, shop } from './huntShop'

export type Stage = {
  scene: Scene; root: TransformNode; paint: HuntPaint; room: HuntRoom
  mesh(name: string, shapes: readonly Shape[], material: ShaderMaterial, ink?: boolean): Mesh
  solid(name: string, g: Geometry, material: ShaderMaterial): Mesh
  /** The sheet of pictures for kinds that have one: the ducks', or another by its name. */
  skins(which?: string): BaseTexture
  /** What the night hangs on, where there is one that can be turned. */
  dome: TransformNode | null
}
/** One frame, as a set sees it. Positions are the location's own. */
export type Moment = { dt: number; time: number; eyes: Vector3; ahead: Vector3; running: boolean; gentle: boolean; /** Somebody left: the ear hears where. */ sound(what: SetSound, at: Vec3): void; /** Seconds since the Earth began to be seen to: -1 before that, and endless once it is over. */ earth: number }
export type SetSound = 'drip' | 'plink' | 'tock' | 'step' | 'sign' | 'leaving' | 'fuse' | 'fizzle' | 'pop' | 'boom'
/** Any point of a heap's slope, a little past its ends too. */
export type SlopePoint = (bearing: number, y: number) => Vec3

export abstract class HuntSet {
  protected readonly stage: Stage
  private readonly made: Mesh[] = []
  /** The bearings its notices hang at. */
  abstract readonly notices: readonly number[]
  /** What a heap's slope is made of, and its colour where the paint takes one. */
  abstract readonly slope: ShaderMaterial
  constructor(stage: Stage) {
    this.stage = stage
    const sky = this.backdrop(stage); stage.paint.lamp(null); stage.paint.dusk(0, 0); sky.material = stage.dome ? stage.paint.night() : stage.paint.sky; sky.parent = stage.dome ?? stage.root; sky.isPickable = false; if (stage.dome) this.keep(sky); else this.still(sky)
  }
  /** What the painted surroundings are painted on. */
  protected backdrop(stage: Stage): Mesh { return MeshBuilder.CreateSphere('hunt-sky', { diameter: 240, segments: 12 }, stage.scene) }
  protected still(mesh: Mesh) { mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true; return this.keep(mesh) }
  protected keep(mesh: Mesh) { this.made.push(mesh); return mesh }
  /** Presentation only; no effect on collision or challenge selection. */
  fullDome(_on: boolean) {}
  /** How high the slope is drawn at a bearing, over what can be reached. */
  abstract crest(heap: Heap, bearing: number): number
  /** Handfuls of the heap that nobody can reach: over the top, along the foot and round the ends. */
  abstract dress(heap: Heap, point: SlopePoint): Mesh[]
  /** The shelves of a location that has them, with whatever stands on them that is nobody's. */
  shelve(_pop: Population): Mesh[] { return [] }
  abstract flat(id: string, width: number, deep: number, high: number): Shape[]
  abstract update(now: Moment): void
  /** A hunt is laid out here. */
  lay(_pop: Population) {}
  /** Whether there is anything to hang its notices on, and ground for the mat to lie on. */
  get grounded() { return true }
  /** Something was found that has somewhere to go. */
  freed(_item: HuntItem) {}
  dispose() { for (const mesh of this.made) mesh.dispose() }
}

class Farm extends HuntSet {
  readonly notices = [-32, 24, 58, 150, 205]
  readonly slope: ShaderMaterial
  private readonly sails: Mesh; private readonly cow: Mesh; private readonly head: Mesh; private readonly saucer: Mesh; private readonly beam: Mesh
  constructor(stage: Stage) {
    super(stage)
    const { paint } = stage
    paint.outdoors(); this.slope = paint.straw
    this.still(stage.mesh('field', farm(1.5), paint.scenery))
    this.sails = this.keep(stage.mesh('sails', millSails, paint.scenery)); this.sails.position.set(...MILL.hub); this.sails.rotation.y = MILL.yaw * Math.PI / 180
    this.cow = this.keep(stage.mesh('cow', cowBody, paint.scenery)); this.head = stage.mesh('cow-head', cowHead, paint.scenery); this.head.parent = this.cow; this.head.position.set(0, 1.5, 0.72)
    this.cow.position.set(4.6, 0, -8.4)
    this.saucer = this.keep(stage.mesh('saucer', saucer, paint.scenery)); this.beam = stage.mesh('beam', saucerBeam, paint.scenery); this.beam.parent = this.saucer; this.beam.setEnabled(false)
  }
  crest(heap: Heap, bearing: number) { const side = Math.abs(bearing - (heap.span[0] + heap.span[1]) / 2) / ((heap.span[1] - heap.span[0]) / 2); return heap.top * 1.85 * (1 - 0.42 * Math.max(0, side - 0.45)) }
  dress(heap: Heap, point: SlopePoint) {
    const high = heap.top * 1.85, hay = this.stage.room.items.find(item => item.cover)!, lumps: Shape[] = []
    const put = (b: number, y: number, size: number, i: number) => { const p = point(b, y); lumps.push({ form: 'ball', at: [p[0] * 1.03, y, p[2] * 1.03], size: [size, size * 0.62, size * 0.9], color: hay.tints![i % hay.tints!.length]!.color, sides: 7, turn: [i * 37 % 40, i * 71 % 360, i * 53 % 50 - 25] }); for (let k = 0; k < 3; k++) lumps.push({ form: 'tube', at: [p[0] * 0.97, y + size * 0.1 * (k - 1), p[2] * 0.97], size: [0.012, size * 1.1, 0.006], color: k % 2 ? '#c98524' : '#ffe9a0', sides: 3, bare: true, turn: [50 + (i * 29 + k * 50) % 80, i * 47 + k * 120, 0] }) }
    let i = 0
    for (let y = heap.top + 0.14; y < high * 0.98; y += 0.2) for (let b = heap.span[0] * 0.92; b <= heap.span[1] * 0.92; b += 13) { const out = Math.abs(b) / heap.span[1]; if (y < high * (1 - 0.42 * Math.max(0, out - 0.45)) - 0.06) put(b + (i * 5 % 9) - 4, y + (i * 7 % 5) * 0.02, 0.36 + (i * 3 % 5) * 0.03, i); i++ }
    for (let b = heap.span[0] - 3; b <= heap.span[1] + 3; b += 8) put(b, 0.03, 0.19 + (i * 3 % 4) * 0.02, i++)
    return [this.stage.mesh('stack', lumps, this.stage.paint.stack)]
  }
  flat(id: string, width: number, deep: number, high: number) { return flat(id, width, deep, high) }
  /** Everything that goes on whether or not anybody is looking. In the cow's case, only if nobody is. */
  update({ dt, time: t, eyes, ahead, running }: Moment) {
    const cow = this.cow.position, to = cow.subtract(eyes), far = Math.hypot(to.x, to.z), seen = (to.x * ahead.x + to.z * ahead.z) / (far || 1) > 0.45
    this.sails.rotation.z = t * 0.35
    if (!seen && running && far > 3.7) { cow.x -= to.x / far * dt * 0.34; cow.z -= to.z / far * dt * 0.34 }
    this.cow.rotation.y = Math.atan2(-to.x, -to.z) + 0.42; this.head.rotation.set(0.05 + Math.sin(t * 0.7) * 0.03, -0.42, Math.sin(t * 2.6) * 0.035)
    const a = t * 0.06 + 2, visit = Math.sin(t * 0.09) > 0.55; this.saucer.position.set(Math.sin(a) * 26, 11 + Math.sin(t * 1.3) * 0.5, Math.cos(a) * 26); this.saucer.rotation.set(Math.sin(t * 1.1) * 0.08, t * 0.8, Math.cos(t * 0.9) * 0.08); if (this.beam.isEnabled(false) !== visit) this.beam.setEnabled(visit)
  }
}

const BUBBLES = 14, TINTS: readonly Vec3[] = [[0.98, 0.86, 0.93], [0.82, 0.95, 0.97], [1, 0.95, 0.8]]
class Bath extends HuntSet {
  readonly notices = NOTICES
  readonly slope: ShaderMaterial
  private readonly big: Mesh; private readonly scope: Mesh; private readonly drop: Mesh; private readonly ripple: Mesh; private readonly bubbles: Mesh
  private readonly places = new Float32Array(16 * BUBBLES)
  /** Seconds since the last drop let go. */
  private fell = -4
  private guest: Mesh | null = null
  private readonly duck: HuntItem
  constructor(stage: Stage) {
    super(stage)
    const { paint } = stage
    paint.indoors(); this.slope = paint.foam; this.duck = stage.room.items.find(item => item.skin)!
    this.still(stage.solid('tub', tub(), paint.scenery)); this.still(stage.solid('water', water(), paint.water)); this.still(stage.mesh('bath', [...bath(), ...sticks()], paint.scenery))
    // Hundreds more that nobody has to find: near ones drawn with a line, the rest without.
    const floating = paint.skinned('floating', this.duck, stage.skins(), 0.022), at = (n: number, from: number, to: number, seed: number) => Array.from({ length: n }, (_, i) => { const b = i * 137.508 + wander(i + seed) * 30, far = from + (to - from) * ((i + 0.5) / n) ** 0.7; return { at: [Math.sin(b * Math.PI / 180) * far, BATH.water + 0.045, Math.cos(b * Math.PI / 180) * far] as Vec3, yaw: wander(i + seed + 0.3) * 6.28 } })
    this.still(this.flock('floating', NEAR_DUCK, floating, at(64, 2.75, 8, 100))); this.still(this.flock('adrift', FAR_DUCK, floating, at(150, 8, 27, 400), 1.5))
    this.big = this.keep(stage.mesh('big-one', BIG_ONE, paint.scenery)); this.big.scaling.setAll(96); this.big.position.set(17, 4.6, 24); this.big.rotation.y = Math.atan2(-17, -24)
    this.scope = this.keep(stage.mesh('periscope', PERISCOPE, paint.near)); this.scope.position.set(3.4, BATH.water, 3.1)
    this.drop = this.keep(stage.mesh('drop', DROP, paint.scenery)); this.ripple = this.keep(stage.mesh('ripple', RIPPLE, paint.scenery)); this.ripple.setEnabled(false); this.ripple.position.set(TAP_AT.drop[0], BATH.water + 0.03, TAP_AT.drop[2])
    this.bubbles = this.keep(stage.mesh('bubbles', BUBBLE, paint.things)); const tints = new Float32Array(4 * BUBBLES); for (let i = 0; i < BUBBLES; i++) tints.set([...TINTS[i % 3]!, 0], i * 4)
    this.bubbles.thinInstanceSetBuffer('matrix', this.places, 16, false); this.bubbles.thinInstanceSetBuffer('paint', tints, 4, true); this.bubbles.alwaysSelectAsActiveMesh = true
  }
  /** Ducks that are scenery, as different from each other as any. */
  private flock(name: string, shapes: readonly Shape[], material: ShaderMaterial, where: readonly { at: Vec3; yaw: number; lean?: number }[], size = 1): Mesh {
    const mesh = this.stage.solid(name, build(shapes, empty()), material), n = where.length, places = new Float32Array(16 * n), paint = new Float32Array(4 * n), skin = new Float32Array(2 * n), m = new Matrix(), q = new Quaternion(), tints = this.duck.tints!, [coats, faces] = this.duck.traits!
    where.forEach(({ at, yaw, lean = 0 }, i) => {
      const k = size * (0.94 + wander(i + 7) * 0.16); Quaternion.RotationYawPitchRollToRef(yaw, lean, (wander(i + 3) - 0.5) * 0.2, q); Matrix.ComposeToRef(new Vector3(k, k, k), q, new Vector3(...at), m); m.copyToArray(places, i * 16)
      // Mostly yellow, out here. This dimension did have a license.
      const hex = tints[wander(i + 11) < 0.55 ? 0 : Math.floor(wander(i + 12) * tints.length)]!.color; paint.set([1, 3, 5].map(j => parseInt(hex.slice(j, j + 2), 16) / 255), i * 4)
      skin.set([coats!.options[wander(i + 13) < 0.6 ? 0 : Math.floor(wander(i + 14) * coats!.options.length)]!.cell!, faces!.options[Math.floor(wander(i + 15) * faces!.options.length)]!.cell!], i * 2)
    })
    mesh.thinInstanceSetBuffer('matrix', places, 16, true); mesh.thinInstanceSetBuffer('paint', paint, 4, true); mesh.thinInstanceSetBuffer('skin', skin, 2, true); mesh.alwaysSelectAsActiveMesh = true
    return mesh
  }
  crest(heap: Heap, bearing: number) { return heap.tall(bearing) * 1.1 + 0.05 }
  dress(heap: Heap, point: SlopePoint) {
    const lumps: Shape[] = [], ducks: { at: Vec3; yaw: number; lean: number }[] = [], seed = Math.round((heap.span[0] + heap.span[1]) / 2)
    let i = 0
    // Suds along the foot and over the top, and ducks up there out of anybody's reach.
    for (let b = heap.span[0] - 4; b <= heap.span[1] + 4; b += 7, i++) { const p = point(b, 0.02), s = 0.16 + wander(i + seed) * 0.13; lumps.push({ form: 'ball', at: [p[0], 0.02, p[2]], size: [s * 1.3, s * 0.8, s], color: i % 4 ? '#fff7f0' : '#fbe3e8', sides: 8, turn: [0, i * 67, 0] }) }
    // And round both ends, where the slope would otherwise stop like a cut cake.
    for (const end of [heap.span[0] - 5, heap.span[1] + 5]) for (let y = 0.08; y < this.crest(heap, end) + 0.04; y += 0.1, i++) { const p = point(end, y), s = 0.17 + wander(i + seed) * 0.12; lumps.push({ form: 'ball', at: [p[0] * (0.98 + wander(i) * 0.08), y, p[2] * (0.98 + wander(i) * 0.08)], size: [s, s * 0.86, s], color: i % 4 ? '#fff7f0' : '#fbe3e8', sides: 8, turn: [0, i * 67, 0] }) }
    // Over the top, following it down at the ends, with ducks looking out between.
    const puff = (b: number, y: number, s: number, out = 1.02) => { const p = point(b, y); lumps.push({ form: 'ball', at: [p[0] * out, y, p[2] * out], size: [s * 1.12, s * 0.84, s], color: i % 4 ? '#fff7f0' : '#fbe3e8', sides: 9, turn: [0, i * 67, 0] }) }
    for (let b = heap.span[0] - 5; b <= heap.span[1] + 5; b += 5.5, i++) {
      const at = b + (wander(i + seed) - 0.5) * 3, y = this.crest(heap, at); puff(at, y - 0.02 + wander(i + 2) * 0.05, 0.15 + wander(i + seed + 1) * 0.13, 1.03)
      if (wander(i + 5) < 0.4) puff(at + wander(i) * 5, y - 0.08 - wander(i + 9) * 0.2, 0.07 + wander(i + 3) * 0.09, 1.0)
      if (wander(i + seed + 8) < 0.42) { const p = point(at + 2, y); ducks.push({ at: [p[0] * 1.05, y + 0.1, p[2] * 1.05], yaw: Math.atan2(-p[0], -p[2]) + (wander(i + 4) - 0.5) * 1.8, lean: 0.12 }) }
    }
    const { stage } = this
    return [stage.mesh('suds', lumps, stage.paint.near), this.flock('watching', this.duck.model as Shape[], stage.paint.skinned('watching', this.duck, stage.skins()), ducks)]
  }
  flat(_id: string, width: number, deep: number, high: number) { return slab(width, deep, high) }
  freed(item: HuntItem) {
    if (this.guest || !item.alive || !Array.isArray(item.model)) return
    // Its new pond is this one. It has been told nobody will ask again.
    this.guest = this.keep(this.stage.mesh('guest', item.model, this.stage.paint.near)); this.guest.scaling.setAll(1.6)
  }
  update({ dt, time: t, eyes, ahead, running, gentle, sound }: Moment) {
    // The big one drifts closer when nobody watches it, and never quite arrives.
    const big = this.big.position, to = big.subtract(eyes), far = Math.hypot(to.x, to.z), seen = (to.x * ahead.x + to.z * ahead.z) / (far || 1) > 0.3
    if (!seen && running && far > 13) { big.x -= to.x / far * dt * 0.55; big.z -= to.z / far * dt * 0.55 }
    if (!seen) this.big.rotation.y = Math.atan2(-to.x, -to.z)
    big.y = 4.5 + Math.sin(t * 0.5) * 0.12 * (gentle ? 0.3 : 1); this.big.rotation.z = Math.sin(t * 0.43) * 0.02
    // Somebody down there is taking notes.
    const dive = Math.max(0, Math.sin(t * 0.17) - 0.55) * 3.4, scope = this.scope.position; scope.y = BATH.water - dive; this.scope.rotation.y = Math.atan2(eyes.x - scope.x, eyes.z - scope.z) + Math.sin(t * 0.6) * 0.5
    if (dive > 1.3) { const a = Math.floor(t / 37) * 2.4 + 0.8; scope.x = Math.sin(a) * 4.4; scope.z = Math.cos(a) * 4.4 }
    // One drop, hanging on; then not.
    const [x, y, z] = TAP_AT.drop, before = this.fell; this.fell += dt
    const fall = Math.max(0, this.fell), high = y - 4.9 * fall * fall, long = Math.sqrt((y - BATH.water) / 4.9)
    if (before < 0 && this.fell >= 0) sound('drip', [x, y, z])
    if (before < long && this.fell >= long) sound('plink', [x, 0, z])
    if (this.fell > long + 2.6) this.fell = -4 - (Math.floor(t) % 5)
    const grown = this.fell < 0 ? Math.min(1, Math.max(0.01, 1 + this.fell / 4)) : 1; this.drop.setEnabled(this.fell < long); this.drop.position.set(x, Math.max(BATH.water, high), z); this.drop.scaling.setAll(1.5 * grown)
    const wide = (this.fell - long) * 4.5; this.ripple.setEnabled(wide > 0); if (wide > 0) this.ripple.scaling.set(wide, 1, wide)
    for (let i = 0; i < BUBBLES; i++) { const k = (t * 0.045 * (1 + (i % 3) * 0.3) + i / BUBBLES) % 1, a = i * 2.4 + Math.floor(t * 0.045 * (1 + (i % 3) * 0.3) + i / BUBBLES) * 1.7, r = 2.7 + (i % 5) * 1.1, s = (0.07 + (i % 4) * 0.045) * Math.min(1, k * 12) * (k > 0.985 ? 1.25 : 1); Matrix.ComposeToRef(new Vector3(s, s, s), Quaternion.Identity(), new Vector3(Math.sin(a) * r + Math.sin(t * 0.8 + i) * 0.12, BATH.water + k * 5.5, Math.cos(a) * r + Math.cos(t * 0.7 + i) * 0.12), M); M.copyToArray(this.places, i * 16) }
    this.bubbles.thinInstanceBufferUpdated('matrix')
    if (this.guest) { const a = t * 0.16; this.guest.position.set(Math.sin(a) * 3.5, BATH.water + 0.09 + Math.sin(t * 1.6) * 0.012, Math.cos(a) * 3.5); this.guest.rotation.set(0, a + Math.PI / 2, Math.sin(t * 1.3) * 0.05) }
  }
}
const M = new Matrix()

/** Round this it may not come nearer: beyond the shelves, and the largest floor there is. */
const KEPT = 2.35
class Shop extends HuntSet {
  readonly notices = SHOP_NOTICES
  readonly slope: ShaderMaterial
  private readonly clock: Mesh; private readonly swing: Mesh; private readonly lamp: Mesh; private readonly flames: Mesh; private readonly pupils: Mesh[]
  private readonly places = new Float32Array(16 * FLAMES.length)
  private tick = 0
  constructor(stage: Stage) {
    super(stage)
    const { paint, root } = stage, [x, y, z] = SHOP.lamp
    paint.upstairs(); this.slope = paint.straw; paint.lamp(new Vector3(x, y, z).addInPlace(root.absolutePosition))
    this.still(stage.mesh('shop', shop(), paint.near))
    this.clock = this.keep(stage.mesh('tall-clock', TALL_CLOCK, paint.near)); this.clock.position.set(-2.62, 0, 2.02); this.clock.rotation.y = Math.atan2(2.62, -2.02)
    this.swing = stage.mesh('pendulum', PENDULUM, paint.near); this.swing.parent = this.clock; this.swing.position.set(0, 1.26, 0.14)
    this.lamp = this.keep(stage.mesh('lamp', LAMP, paint.near)); this.lamp.position.set(x, y, z)
    this.pupils = PORTRAITS.map(({ at, yaw }) => { const mesh = this.keep(stage.mesh('pupils', PUPILS, paint.near)); mesh.position.set(...at); mesh.rotation.y = yaw * Math.PI / 180; return mesh })
    this.flames = this.keep(stage.mesh('flames', FLAME, paint.things)); const tints = new Float32Array(4 * FLAMES.length).fill(1).map((n, i) => i % 4 === 3 ? 0 : n)
    this.flames.thinInstanceSetBuffer('matrix', this.places, 16, false); this.flames.thinInstanceSetBuffer('paint', tints, 4, true); this.flames.alwaysSelectAsActiveMesh = true
  }
  /** The room itself, at the size it was painted for: near enough that a step to the side has to show. */
  protected override backdrop(stage: Stage) { const box = MeshBuilder.CreateBox('hunt-sky', { width: SHOP.wide * 2, depth: SHOP.long * 2, height: SHOP.high + 0.2 }, stage.scene); box.bakeTransformIntoVertices(Matrix.Translation(0, SHOP.high / 2 - 0.1 - SHOP.eye, 0)); box.position.y = SHOP.eye; return box }
  crest() { return 0 }
  dress() { return [] }
  flat(_id: string, width: number, deep: number, high: number): Shape[] { return [{ form: 'box', at: [0, -0.03, 0], size: [width, 0.06, deep], color: '#8a4f34' }, { form: 'tube', at: [0, -high / 2 - 0.03, 0], size: [0.16, high - 0.06, 0.1], color: '#c9922e', sides: 8 }] }
  override shelve(pop: Population) { return pop.racks.map(rack => this.stage.mesh('rack-' + rack.zone, shelving(rack, pop.books.filter(book => rack.places.includes(book))), this.stage.paint.near)) }
  update({ dt, time: t, eyes, ahead, running, gentle, sound }: Moment) {
    // The clock has feet, and manners: it comes to look at the list too, but only when it is not looked at.
    const clock = this.clock.position, dx = clock.x - eyes.x, dz = clock.z - eyes.z, far = Math.hypot(dx, dz) || 1, seen = (dx * ahead.x + dz * ahead.z) / far > 0.35, out = Math.hypot(clock.x, clock.z)
    if (!seen && running) {
      if (out > KEPT) { clock.x -= clock.x / out * dt * 0.09; clock.z -= clock.z / out * dt * 0.09 }
      this.clock.rotation.y = Math.atan2(-dx, -dz)
      if ((this.tick += dt) > 7) { this.tick = 0; sound('step', [clock.x, 0, clock.z]) }
    }
    const sway = Math.sin(t * Math.PI), before = Math.sin((t - dt) * Math.PI); this.swing.rotation.z = sway * 0.16
    if (Math.sign(sway) !== Math.sign(before)) sound('tock', [clock.x, 1.7, clock.z])
    this.lamp.rotation.z = Math.sin(t * 0.9) * (gentle ? 0.01 : 0.035)
    for (const [i, mesh] of this.pupils.entries()) {
      // Everybody on the walls follows the job with interest.
      const { at, yaw } = PORTRAITS[i]!, a = yaw * Math.PI / 180, x = eyes.x - at[0], z = eyes.z - at[2], side = x * Math.cos(a) - z * Math.sin(a), front = Math.max(0.3, x * Math.sin(a) + z * Math.cos(a)), look = Math.max(-1, Math.min(1, side / front * 1.4)) * 0.017
      mesh.position.set(at[0] + Math.cos(a) * look, at[1] + Math.max(-0.011, Math.min(0.011, (eyes.y - at[1] - 0.08) / front * 0.012)), at[2] - Math.sin(a) * look)
    }
    FLAMES.forEach(([x, y, z], i) => { const k = gentle ? 1 : 1 + Math.sin(t * 9 + i * 2) * 0.12 + Math.sin(t * 23 + i) * 0.06; Matrix.ComposeToRef(new Vector3(1.1, 1.2 * k, 1.1), Quaternion.RotationYawPitchRoll(0, 0, Math.sin(t * 5 + i) * (gentle ? 0.02 : 0.12)), new Vector3(x, y, z), M); M.copyToArray(this.places, i * 16) })
    this.flames.thinInstanceBufferUpdated('matrix')
  }
}

/** The four things the Department has had printed for the occasion. */
const PRINTED = 1024
function paintPrinted(ctx: CanvasRenderingContext2D) {
  const half = PRINTED / 2, fat = '900 {}px "Cooper Black", "Souvenir", Georgia, "Noto Serif", serif', type = '700 {}px "Courier New", "Cutive Mono", "Noto Sans Mono", monospace'
  const board = (x: number, y: number, h: number, paper: string, edge: string) => { ctx.fillStyle = INK; rounded(ctx, x + 6, y + 6, half - 12, h - 12, 26); ctx.fill(); ctx.fillStyle = paper; rounded(ctx, x + 16, y + 16, half - 32, h - 32, 18); ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = 8; rounded(ctx, x + 30, y + 30, half - 60, h - 60, 10); ctx.stroke() }
  ctx.clearRect(0, 0, PRINTED, PRINTED)
  board(0, 0, half, '#fff1cf', '#d8402f'); ctx.fillStyle = '#d8402f'; fit(ctx, 'NOTICE OF OBSTRUCTION', fat, [50, 56, half - 100, 130], 62, 'center'); ctx.fillStyle = INK; fit(ctx, 'Object: Earth (1). In front of: the stars. To be removed by: Thursday.', type, [54, 206, half - 108, 190], 36, 'center'); ctx.fillStyle = '#2f9f98'; fit(ctx, 'Signed: nobody would', type, [54, 410, half - 108, 40], 27, 'center')
  board(half, 0, half, '#a9d6c8', INK); ctx.fillStyle = INK; fit(ctx, 'BACK IN\n5 MINUTES', fat, [half + 50, 70, half - 100, 220], 84, 'center'); fit(ctx, 'If you are the postman: please do not leave it with the volcano again.', type, [half + 56, 316, half - 112, 130], 28, 'center')
  board(0, half, 300, '#fffbe0', '#d8402f'); ctx.fillStyle = '#d8402f'; fit(ctx, 'pop.', fat, [50, half + 60, half - 100, 170], 120, 'center')
  // As loud as it gets.
  ctx.save(); ctx.translate(half * 1.5, half * 1.5); ctx.rotate(-0.09); ctx.font = fat.replace('{}', '150'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
  for (const [text, y] of [['KA-', -76], ['BOOM', 70]] as const) { const k = Math.min(1, 440 / ctx.measureText(text).width); ctx.save(); ctx.translate(0, y); ctx.scale(k * 1.05, 1.15); ctx.strokeStyle = INK; ctx.lineWidth = 40; ctx.strokeText(text, 0, 0); ctx.strokeStyle = '#fffbe0'; ctx.lineWidth = 16; ctx.strokeText(text, 0, 0); ctx.fillStyle = '#d8402f'; ctx.fillText(text, 0, 0); ctx.restore() }
  ctx.restore()
}
const eased = (k: number) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t) }
/** Up from nothing, a little too far, and back. */
const sprung = (k: number) => k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2
const HILL_NOTICES = [30, -38, 96, 150, 205], SMOKE = 26
type Prop = { node: TransformNode; far: number }
class Night extends HuntSet {
  readonly notices = HILL_NOTICES
  readonly slope: ShaderMaterial
  private open = true
  private domeOnly = false
  private readonly hill: Mesh[]
  /** Made when an Earth is first wanted. */
  private earth: { pieces: { mesh: Mesh; way: Vector3; cap: boolean; about: Vector3 }[]; signs: Record<'notice' | 'back' | 'pop', Prop>; bomb: Mesh; spark: Mesh; bang: Mesh; boom: Mesh; everybody: Mesh; cow: TransformNode; crumbs: Mesh[]; smoke: Batch } | null = null
  private patches: Mesh[] = []; private patched = ''
  private age = -1
  constructor(stage: Stage) {
    super(stage)
    const { paint } = stage
    this.slope = paint.straw
    this.hill = [stage.mesh('below', farmBelow(), paint.scenery), stage.mesh('hill', hill(HILL_NOTICES), paint.near)]; for (const mesh of this.hill) this.still(mesh)
  }
  override get grounded() { return this.open }
  override fullDome(on: boolean) {
    this.domeOnly = on
    // Keep the hill underfoot in either view. Clear the surrounding farm and
    // horizon, not the lawn, notices, targets, or the later Earth puzzle.
    this.hill[0]!.setEnabled(this.open && !on)
  }
  override lay(pop: Population) {
    this.open = pop.challenge.sky?.view !== 'earth'; this.age = -1
    // By starlight, on the hill; in front of the whole sky it is a good deal brighter.
    this.stage.paint.dusk(this.open ? 0.94 : 0.3, this.open ? 0.42 : 0.12)
    this.hill[0]!.setEnabled(this.open && !this.domeOnly)
    this.hill[1]!.setEnabled(this.open)
    if (!this.open && !this.earth) this.earth = this.build()
    const { stance, size } = pop.space, wide = stance === 'walk' && size > 2 ? size * 0.54 : 0.98, key = this.open ? '' : [wide, ...pop.board.at, ...pop.mouth.at].join()
    if (key !== this.patched) {
      this.patched = key; for (const mesh of this.patches) mesh.dispose()
      this.patches = this.open ? [] : [[0, 0, wide, 1, true], [pop.board.at[0], pop.board.at[2], 0.34, 40, false], [pop.mouth.at[0], pop.mouth.at[2], 0.47, 80, false]].map(([x, z, r, seed, lawn], i) => { const mesh = this.stage.mesh('patch-' + i, clod(r as number, seed as number, lawn as boolean), this.stage.paint.near); mesh.position.set(x as number, i ? -0.012 : 0, z as number); return mesh })
    }
    this.pose({ gentle: false, time: 0, dt: 0 })
  }
  private build() {
    const { stage } = this, { paint, scene, root } = stage, own = (mesh: Mesh) => this.keep(mesh)
    const pieces = globe().map(({ way, geometry, cap }, i) => ({ mesh: own(stage.solid('earth-' + i, geometry, paint.scenery)), way: new Vector3(...way), cap, about: new Vector3(Math.sin(i * 2.1), Math.cos(i * 1.3) * 0.6, Math.cos(i * 2.1)).normalize() }))
    const paper = new DynamicTexture('hunt-printed', { width: PRINTED, height: PRINTED }, scene, true, Texture.TRILINEAR_SAMPLINGMODE); paper.hasAlpha = true; paintPrinted(paper.getContext() as unknown as CanvasRenderingContext2D); paper.update(true); this.paper = paper
    const printed = paint.picture('printed', paper)
    /** One of the four, `wide` metres across with its middle at the origin. */
    const card = (name: string, [x, y, w, h]: readonly [number, number, number, number], wide: number) => {
      const mesh = new Mesh('hunt-' + name, scene), data = new VertexData(), a = wide / 2, b = a * h / w
      data.positions = [-a, -b, 0, a, -b, 0, a, b, 0, -a, b, 0]; data.uvs = [x, 1 - y - h, x + w, 1 - y - h, x + w, 1 - y, x, 1 - y]; data.indices = [0, 1, 2, 0, 2, 3]; data.applyToMesh(mesh); mesh.material = printed; mesh.parent = root; mesh.isPickable = false; return own(mesh)
    }
    const sign = (name: string, cell: readonly [number, number, number, number], wide: number, post: Mesh, up: number, bearing: number, far: number): Prop => { const node = new TransformNode('hunt-' + name, scene); node.parent = root; const board = card(name, cell, wide); board.parent = node; board.position.set(0, up, -0.03); post.parent = node; const [x, , z] = around(bearing, far); node.position.set(x, -far * far / 2 / GLOBE.round - 0.04, z); node.rotation.y = bearing * Math.PI / 180; this.nodes.push(node); return { node, far } }
    const post = (name: string, high: number) => own(stage.mesh(name, [{ form: 'tube', at: [0, high / 2, 0], size: [0.09, high, 0.08], color: '#a5673a', sides: 6 }], paint.near))
    const bomb = own(stage.mesh('bomb', BOMB, paint.near)), [x, , z] = around(-34, 2.75); bomb.position.set(x, -0.13, z); bomb.rotation.y = (-34 + 180) * Math.PI / 180
    const spark = own(stage.mesh('spark', SPARK, paint.near)); spark.parent = bomb
    const cow = new TransformNode('hunt-cow', scene); cow.parent = root; this.nodes.push(cow); const body = own(stage.mesh('cow', cowBody, paint.scenery)), head = own(stage.mesh('cow-head', cowHead, paint.scenery)), umbrella = own(stage.mesh('umbrella', UMBRELLA, paint.scenery)); body.parent = head.parent = umbrella.parent = cow; head.position.set(0, 1.5, 0.72); umbrella.position.set(0, 1.7, -0.2); umbrella.rotation.x = 0.16
    const pop = sign('pop', [0, 0.5, 0.5, 300 / 1024], 0.42, own(stage.mesh('stick', STICK, paint.near)), 0.33, 0, 0); pop.node.parent = bomb; pop.node.position.set(-0.03, 0.96, 0); pop.node.rotation.y = Math.PI
    return {
      pieces, bomb, spark, cow, signs: { notice: sign('notice', [0, 0, 0.5, 0.5], 1.05, post('post-a', 1.0), 1.42, 31, 3.1), back: sign('back', [0.5, 0, 0.5, 0.5], 0.9, post('post-b', 0.8), 1.2, 62, 3.3), pop },
      bang: own(stage.mesh('bang', BANG, paint.near)), boom: card('boom', [0.5, 0.5, 0.5, 0.5], 1), everybody: own(stage.mesh('everybody', EVERYBODY, paint.scenery)),
      crumbs: CRUMBS.map(([b, up, far], i) => { const mesh = own(stage.mesh('crumb-' + i, clod(0.7 + (i % 3) * 0.25, i * 9 + 5), paint.near)), r = up * Math.PI / 180, [cx, , cz] = around(b, Math.cos(r) * far); mesh.position.set(cx, 1.6 + Math.sin(r) * far, cz); return mesh }),
      smoke: new Batch(own(stage.mesh('smoke', PUFF, paint.things)), SMOKE),
    }
  }
  private readonly nodes: TransformNode[] = []
  private paper: DynamicTexture | null = null
  crest() { return 0 }
  dress() { return [] }
  flat() { return [] }
  update({ dt, time, gentle, earth, sound }: Moment) {
    if (this.open || !this.earth) return
    const before = this.age
    // Whoever comes in later, or has seen it, finds it done: there is only a little smoke left.
    if (earth < 0) this.age = -1; else if (Number.isFinite(earth)) this.age = earth; else this.age = before < 0 ? 99 : before < EARTH.goes ? EARTH.goes + 1.7 : before + dt
    if (this.age >= 0 && this.age < EARTH.goes + 1) for (const [when, what] of [[0.35, 'sign'], [5.4, 'leaving'], [7.1, 'sign'], [EARTH.lit, 'fuse'], [EARTH.fizzles, 'fizzle'], [EARTH.fizzles + 0.35, 'pop'], [EARTH.goes, 'boom']] as const) if (before < when && this.age >= when) sound(what, what === 'boom' ? [0, 0, 1] : tuple3(this.earth.bomb.position))
    this.pose({ gentle, time, dt })
  }
  private pose({ gentle, time: t }: { gentle: boolean; time: number; dt: number }) {
    const { earth, age } = this, there = !this.open && !!earth
    if (!earth) return
    const { pieces, signs, bomb, spark, bang, boom, everybody, cow, crumbs, smoke } = earth, since = age - EARTH.goes, whole = there && since < (gentle ? 0.75 : 0), show = (node: TransformNode, on: boolean) => { if (node.isEnabled(false) !== on) node.setEnabled(on) }
    for (const { mesh, way, cap, about } of pieces) {
      const flies = there && !gentle && since >= 0 && since < 4.6; show(mesh, whole || flies)
      const out = whole ? 0 : 74 * (1 - Math.exp(-1.25 * since)), far = GLOBE.round * GLOBE.middle; mesh.position.copyFrom(way).scaleInPlace(far); mesh.position.y -= GLOBE.round + 0.045; if (out) { mesh.position.x += cap ? 0 : way.x * out; mesh.position.y += cap ? -out * 0.5 : way.y * out; mesh.position.z += cap ? 0 : way.z * out }
      mesh.scaling.setAll(whole ? 1 : Math.max(0.001, (0.94 - 0.34 * eased(since / 0.5)) * (1 - eased((since - 0.5) / 3.9)))); mesh.rotationQuaternion ??= Quaternion.Identity(); Quaternion.RotationAxisToRef(about, whole ? 0 : since * 0.75, mesh.rotationQuaternion)
    }
    const put = (prop: Prop, from: number) => { const k = (age - from) / 0.35; show(prop.node, whole && age >= from); prop.node.scaling.set(1, Math.max(0.01, gentle ? 1 : sprung(k)), 1) }
    put(signs.notice, 0.35); put(signs.back, 7.1); put(signs.pop, EARTH.fizzles + 0.35)
    show(bomb, whole && age >= 5.9); bomb.scaling.setAll(Math.max(0.01, gentle ? 1 : sprung((age - 5.9) / 0.4))); if (since > -0.5 && since < 0 && !gentle) bomb.scaling.scaleInPlace(1 + 0.28 * eased((since + 0.5) / 0.5))
    const lit = age >= EARTH.lit && age < EARTH.fizzles; show(spark, whole && lit)
    if (lit) { const k = (age - EARTH.lit) / (EARTH.fizzles - EARTH.lit) * (FUSE.length - 1), i = Math.min(FUSE.length - 2, Math.floor(k)), a = FUSE[i]!, b = FUSE[i + 1]!, f = k - i; spark.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + 0.03, a[2] + (b[2] - a[2]) * f); spark.rotation.z = Math.floor(t * 8) * 0.7; spark.rotation.y = Math.PI }
    // Everybody goes up from behind the houses, waving, and is a small light by the time it matters.
    const u = (age - 4.2) / 7.6, up = there && u > 0 && u < 1; show(everybody, up)
    if (up) { const [x, , z] = around(-20 - u * 34, 17 + u * 34); everybody.position.set(x, -3.5 + 26 * u * u + 6 * u, z); everybody.rotation.set(Math.sin(t * 2.1) * 0.12, t * 0.7, Math.cos(t * 1.7) * 0.1); everybody.scaling.setAll(1.25 * (1 - eased((u - 0.7) / 0.3)) + 0.001) }
    const big = there && !gentle && since >= 0 && since < 1.05; show(bang, big); if (big) { bang.position.set(0, -5, 30); bang.scaling.setAll(34 * eased(since / 0.3) * (1 - 0.35 * eased((since - 0.5) / 0.55)) + 0.01); if (since > 0.85) bang.scaling.scaleInPlace(1 - eased((since - 0.85) / 0.2)) }
    const loud = there && !gentle && since >= 0.12 && since < 2.1; show(boom, loud); if (loud) { boom.position.set(0, 2.75, 5.6); boom.rotation.z = 0.05; boom.scaling.setAll(4.6 * sprung((since - 0.12) / 0.32) * (1 - eased((since - 1.75) / 0.35)) + 0.01) }
    // The cow had been told it might rain.
    const v = (since - 1.5) / 19, drifts = there && v > 0 && v < 1; show(cow, drifts); if (drifts) { const [x, , z] = around(-78 + v * 150, 7.6 + v * 3); cow.position.set(x, -4.4 + 3.9 * Math.sin(Math.min(1, v * 1.7) * Math.PI / 2) - 26 * Math.max(0, v - 0.62) ** 1.4, z); cow.rotation.set(0.1 * Math.sin(t * 0.7), (-78 + v * 150 + 118) * Math.PI / 180, 0.14 * Math.sin(t * 0.9)); cow.scaling.setAll(0.85) }
    crumbs.forEach((mesh, i) => { show(mesh, there && since > (gentle ? 0.8 : 2.4)); mesh.scaling.setAll(gentle ? 1 : 0.001 + eased((since - 2.4) / 1.2)); mesh.rotation.set(0.25 * Math.sin(i * 2), i * 1.9 + (gentle ? 0 : t * 0.05), 0.2 * Math.cos(i * 3)) })
    // Smoke: a ring of it, all round and never on the lawn itself.
    const smokes = there && since >= 0 && since < 3.4
    if (smokes || smoke.count) {
      for (let i = 0; i < SMOKE; i++) {
        const size = 3.2 + (i * 7 % 5) * 0.9, k = since < 0.45 ? eased(since / 0.45) : 1 - eased((since - (gentle ? 1.5 : 0.9) - (i % 4) * 0.16) / 1.5), s = size * k
        if (!smokes || s < 0.02) { smoke.drop(i); continue }
        const [x, , z] = around(i * 360 / SMOKE * 3 + i * 5, 6.4 + (i % 3) * 2.6 + since * (gentle ? 0 : 1.6)); Matrix.ComposeToRef(new Vector3(s, s, s), Quaternion.RotationYawPitchRoll(i * 1.3 + (gentle ? 0 : since * 0.3), 0, i), new Vector3(x, -2.4 + (i % 4) * 0.8 + since * (gentle ? 0.1 : 0.5), z), M)
        smoke.put(i, M, SMOKES[i % 3]!, false)
      }
      smoke.flush()
    }
  }
  override dispose() { super.dispose(); for (const mesh of this.patches) mesh.dispose(); for (const node of this.nodes) node.dispose(); this.paper?.dispose() }
}
const SMOKES: readonly Vec3[] = [[0.98, 0.93, 0.84], [0.86, 0.80, 0.84], [1, 0.72, 0.46]]
const tuple3 = (v: Vector3): Vec3 => [v.x, v.y, v.z]

export const setFor = (stage: Stage): HuntSet => stage.room.scenery === 'night' ? new Night(stage) : stage.room.scenery === 'bath' ? new Bath(stage) : stage.room.scenery === 'shop' ? new Shop(stage) : new Farm(stage)
