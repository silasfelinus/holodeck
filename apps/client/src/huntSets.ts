// What stands and moves round the player's floor in each location of Finders Keepers.
// huntRoom.ts asks a set for its ground, its flats and what dresses a heap, and tells it
// once a frame who is looking where; everything in here may be missed without missing the game.
import { Matrix, Mesh, MeshBuilder, Quaternion, Vector3 } from '@babylonjs/core'
import type { BaseTexture, Scene, ShaderMaterial, TransformNode } from '@babylonjs/core'
import type { HuntItem, HuntRoom, Shape, Vec3 } from '../../../packages/finders-keepers/contract.ts'
import type { Heap } from '../../../packages/finders-keepers/heap.ts'
import type { Population } from '../../../packages/finders-keepers/place.ts'
import { build, empty } from '../../../packages/finders-keepers/shape.ts'
import type { Geometry } from '../../../packages/finders-keepers/shape.ts'
import { BATH, BIG_ONE, BUBBLE, DROP, FAR_DUCK, NEAR_DUCK, NOTICES, PERISCOPE, RIPPLE, TAP_AT, bath, slab, sticks, tub, wander, water } from './huntBath'
import { MILL, cowBody, cowHead, farm, flat, millSails, saucer, saucerBeam } from './huntFarm'
import type { HuntPaint } from './huntShaders'
import { FLAME, FLAMES, LAMP, PENDULUM, PORTRAITS, PUPILS, SHOP, SHOP_NOTICES, TALL_CLOCK, shelving, shop } from './huntShop'

export type Stage = {
  scene: Scene; root: TransformNode; paint: HuntPaint; room: HuntRoom
  mesh(name: string, shapes: readonly Shape[], material: ShaderMaterial, ink?: boolean): Mesh
  solid(name: string, g: Geometry, material: ShaderMaterial): Mesh
  /** The sheet of pictures for kinds that have one: the ducks', or another by its name. */
  skins(which?: string): BaseTexture
}
/** One frame, as a set sees it. Positions are the location's own. */
export type Moment = { dt: number; time: number; eyes: Vector3; ahead: Vector3; running: boolean; gentle: boolean; /** Somebody left: the ear hears where. */ sound(what: 'drip' | 'plink' | 'tock' | 'step', at: Vec3): void }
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
    const sky = this.backdrop(stage); stage.paint.lamp(null); sky.material = stage.paint.sky; sky.parent = stage.root; sky.isPickable = false; this.still(sky)
  }
  /** What the painted surroundings are painted on. */
  protected backdrop(stage: Stage): Mesh { return MeshBuilder.CreateSphere('hunt-sky', { diameter: 240, segments: 12 }, stage.scene) }
  protected still(mesh: Mesh) { mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true; return this.keep(mesh) }
  protected keep(mesh: Mesh) { this.made.push(mesh); return mesh }
  /** How high the slope is drawn at a bearing, over what can be reached. */
  abstract crest(heap: Heap, bearing: number): number
  /** Handfuls of the heap that nobody can reach: over the top, along the foot and round the ends. */
  abstract dress(heap: Heap, point: SlopePoint): Mesh[]
  /** The shelves of a location that has them, with whatever stands on them that is nobody's. */
  shelve(_pop: Population): Mesh[] { return [] }
  abstract flat(id: string, width: number, deep: number, high: number): Shape[]
  abstract update(now: Moment): void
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

export const setFor = (stage: Stage): HuntSet => stage.room.scenery === 'bath' ? new Bath(stage) : stage.room.scenery === 'shop' ? new Shop(stage) : new Farm(stage)
