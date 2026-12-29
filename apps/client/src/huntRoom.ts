// Finders Keepers on stage (docs/finders-keepers.md): the location round the
// player's own floor, what lies in it, CHOMP, the clerk's board, and the hands, rays
// and mouse that work them. What may lie where, what counts and how a throw flies
// is packages/finders-keepers'; nothing in here knows one location from another.
import { DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core'
import type { Camera, Ray, Scene, ShaderMaterial } from '@babylonjs/core'
import type { HuntItem, HuntRoom, Shape, Vec3 } from '../../../packages/finders-keepers/contract.ts'
import type { RunResult } from '../../../packages/finders-keepers/contract.ts'
import { HUNT_VERSION, describe } from '../../../packages/finders-keepers/contract.ts'
import { FLIGHT, lob } from '../../../packages/finders-keepers/loose.ts'
import { ends, over, populate, roundOf } from '../../../packages/finders-keepers/place.ts'
import type { Population, Thing } from '../../../packages/finders-keepers/place.ts'
import { counts, endedOf, jobOf, pointsFor } from '../../../packages/finders-keepers/records.ts'
import type { BoardKind, Filed, Job, RecordRow } from '../../../packages/finders-keepers/records.ts'
import { answerOf, better, medalFor } from '../../../packages/finders-keepers/run.ts'
import { ROOMS } from '../../../packages/finders-keepers/rooms/index.ts'
import type { HuntId } from '../../../packages/finders-keepers/rooms/index.ts'
import { HAYSTACK } from '../../../packages/finders-keepers/rooms/haystack.ts'
import { freshSeed } from '../../../packages/finders-keepers/seed.ts'
import { build, empty } from '../../../packages/finders-keepers/shape.ts'
import type { Geometry } from '../../../packages/finders-keepers/shape.ts'
import { Shift } from '../../../packages/finders-keepers/shift.ts'
import type { Bump, Fed, Happening } from '../../../packages/finders-keepers/shift.ts'
import { SIZES, STANCES, clearHalf, facing, fetches, playSpace, sizeWithin, squareIn, walks } from '../../../packages/finders-keepers/space.ts'
import type { Ground, PlaySpace, Stance } from '../../../packages/finders-keepers/space.ts'
import { bindings } from './rebind'
import { CHOMP, LESSONS, LESSON_ORDER, Lines, SKY_LESSONS, SKY_LESSON_ORDER, briefing, fill, lower, numberWord, remark } from '../../../packages/finders-keepers/words.ts'
import type { Lesson } from '../../../packages/finders-keepers/words.ts'
import { inRange } from '../../../packages/finders-keepers/wire.ts'
import type { HuntSend, HuntTell, Pose, Spot, TableView } from '../../../packages/finders-keepers/wire.ts'
import type { Turn } from '../../../packages/finders-keepers/turn.ts'
import { Batch } from './huntBatch'
import { BOARD, BOARD_NAMES, BUBBLE, CARD, CLOCK, MAT, SIGNS, paintBoard, paintBubble, paintCard, paintClock, paintMat, paintSigns, under } from './huntBoard'
import type { BoardView, Button, ChartView, OrderView, Row, Settings } from './huntBoard'
import { Chomp } from './huntChomp'
import { easel } from './huntFarm'
import { setFor } from './huntSets'
import type { HuntSet } from './huntSets'
import { HuntPaint } from './huntShaders'
import { huntMesh, skinSheet } from './huntFlock'
import { HuntLink } from './huntLink'
import { Nooks } from './huntNooks'
import { Partner } from './huntPartner'
import { HuntSound } from './huntSound'
import { CHART, SkyDome } from './huntSky'
import { lineCode } from '../../../packages/finders-keepers/sky.ts'
import { figureOf } from '../../../packages/finders-keepers/figures.ts'
import { EARTH, STARS, WRONG_LINES } from '../../../packages/finders-keepers/rooms/stars.ts'
import { SHOW } from '../../../packages/finders-keepers/shift.ts'

export { ROOMS }
export type { HuntId }

export type HuntSide = 'left' | 'right'
/** One hand of a headset, as it is this frame. */
export type HuntHand = { side: HuntSide; at: Vector3; turn: Quaternion; origin: Vector3; ahead: Vector3; /** What pokes. */ tip: Vector3; grip: boolean; trigger: boolean; /** It has the tablet, or points at it. */ busy: boolean }
export type HuntPlayer = {
  /** Turns whoever wears the headset about a point of the world, then moves them. */
  move(turn: number, about: Vec3, step: Vec3): void
  /** The headset's own play boundary in the world, where there is one. */
  ground(): Ground | null
}
/** Places, seconds apart, at which others are told where somebody's hands are. */
const TOLD = 1 / 18
type Told<T extends HuntTell['type']> = Extract<HuntTell, { type: T }>
const ORDINAL = ['th', 'st', 'nd', 'rd'], nth = (n: number) => n + (ORDINAL[n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th')
type Held = { thing: Thing; off: Vector3; turn: Quaternion; by: 'grip' | 'trigger' | 'mouse'; since: number; first: Quaternion; read: boolean; coming: number }
type Hand = { held: Held | null; near: Thing | null; /** The drawer, lid or curtain it is at. */ at: number | null; grip: boolean; trigger: boolean; poked: boolean; trail: { at: Vector3; turn: Quaternion; t: number }[]; sorry: number }
/** `under`: the plainer mesh for copies that lie beneath others. `worn`: what some have on, by trait and option. */
type Kind = { item: HuntItem; /** Which of its traits say what is painted on it. */ coat: number; face: number; fine: Batch; under: Batch | null; worn: Map<string, Batch>; tints: Vec3[] }
type Saved = { settings: Partial<Settings> & { fit?: boolean }; best: Record<string, { medal: RunResult['medal']; found: number; seconds: number; seed: number }>; /** Has seen the Earth go once. */ seen?: boolean }

const KEY = 'holodeck.finders-keepers.v1', EYES = 1.6, REACH = 0.075
/** A page has no hands to take hold of a sky with, and looks round it instead. */
const PAGE_ORDERS = STARS.words.orders.filter(line => !line.includes('take hold'))
const WHITE: Vec3 = [1, 1, 1], NOWHERE: Vec3 = [0, 0, 0]
const v3 = ([x, y, z]: Vec3) => new Vector3(x, y, z), tuple = (v: Vector3): Vec3 => [v.x, v.y, v.z]
const hand = (): Hand => ({ held: null, near: null, at: null, grip: false, trigger: false, poked: false, trail: [], sorry: 0 })
const sideOf = (x: number) => Math.max(-0.7, Math.min(0.7, x * 0.6))

export class FindersKeepers {
  readonly root: TransformNode
  inside = false
  private readonly paint: HuntPaint
  private readonly sound = new HuntSound()
  private readonly scene: Scene
  private readonly canvas: HTMLCanvasElement
  private readonly origin: Vector3
  private room: HuntRoom = HAYSTACK
  private items = new Map<string, HuntItem>()
  private readonly models = new Map<string, Geometry>()
  private readonly do_: { leave(): void; /** Moves whoever is on a page this far. */ step(x: number, z: number): void; haptic(side: HuntSide, strength: number): void; store: Storage | null }
  player: HuntPlayer | null = null
  private saved: Saved = { settings: {}, best: {} }
  private settings: Settings = { size: 2, stance: 'walk', crouch: true, sound: true, music: true }
  private built = false
  // What stands there: the location's own set, and what hangs on whose floor it is.
  private scenery: HuntSet | null = null
  private signs: Mesh | null = null
  private set: Mesh[] = []
  private readonly sheets = new Map<string, DynamicTexture>()
  private nooks: Nooks | null = null
  /** How far a thing that watches has turned from where the seed set it, in radians. */
  private readonly gaze = new Map<number, number>()
  private kinds = new Map<string, Kind>()
  private readonly moved = new Set<Thing>()
  private readonly lit = new Set<Thing>()
  /** Just squeezed: seconds since. */
  private readonly squish = new Map<number, number>()
  private chomp!: Chomp
  /** The stars, where lines are drawn between them. */
  private night: SkyDome | null = null
  private get sky() { return this.pop?.sky ? this.night : null }
  /** How far the board is from lying low, out of the way of the sky: 1 stands up. */
  private rise = 1
  /** What is still to be said about the Earth. */
  private speech = 0
  private mat!: Mesh; private matPaint!: DynamicTexture
  private board!: Mesh; private boardPaint!: DynamicTexture; private boardStand!: Mesh
  private clock!: Mesh; private clockPaint!: DynamicTexture; private clockSays = ''
  private bubble!: Mesh; private bubblePaint!: DynamicTexture; private bubbleShown!: ShaderMaterial
  private card!: Mesh; private cardPaint!: DynamicTexture; private cardOf = -1
  private bits!: Mesh; private readonly bitMatrices = new Float32Array(16 * 90); private readonly bitPaint = new Float32Array(4 * 90)
  private flecks: { at: Vector3; way: Vector3; turn: number; spin: number; age: number; long: number; color: Vec3; size: number }[] = []
  // What is going on.
  private pop: Population | null = null
  /** What goes on: run here for one, and for two a mirror of what the room service runs. */
  private shift: Shift | null = null
  private get run() { return this.shift?.run ?? null }
  private get loose() { return this.shift?.loose ?? null }
  // Hunting with somebody else, and the records: both need the Holodeck room.
  readonly link = new HuntLink()
  private get table() { return this.link.table }
  private get me() { return this.table?.you ?? 1 }
  private get other() { return this.table?.people.find(p => p.id !== this.me) ?? null }
  private partner!: Partner
  /** The hunt this visitor was asked to, until they are in it. */
  private seek: string | null = null
  /** Which room of the table has been laid out here, and what was last done here to each thing in it. */
  private round = 0; private deeds = 0
  private readonly mine = new Map<number, number>()
  /** Where the colleague's hands have what they carry. */
  private readonly carried = new Map<number, { at: Vector3; turn: Quaternion }>()
  private toldIn = 0
  private readonly gloves: Record<HuntSide, Spot | null> = { left: null, right: null }
  /** What was sent back, and why. */
  private readonly refused = new Map<number, Fed>()
  /** What CHOMP was given and when, for whoever checks it afterwards. */
  private receipt: [number, number][] = []
  private filing: { state: 'no' | 'sent' | 'done'; filed: Filed | null } = { state: 'no', filed: null }
  private records: { job: Job; board: BoardKind; rows: RecordRow[] | null; of: number; listed: boolean } | null = null
  private challenge = HAYSTACK.challenges[0]!
  private seed = 1
  private page: BoardView['page'] = 'memo'
  private lines = new Lines(1)
  private buttons: Button[] = []
  private hot: string | null = null
  private stale = true
  private hold = false
  private lesson = 0
  private readonly slip = new Map<number, Vector3>()
  private gone: { thing: Thing; age: number }[] = []
  private later: { at: number; do: () => void }[] = []
  private report: Extract<BoardView, { page: 'report' }> | null = null
  private said = { text: '', until: 0 }
  private hungry = 20
  /** Seconds until something that is alive says so, and how still it holds itself just now. */
  private quack = 6; private shy = 0
  private lastWhole = -1
  private time = 0
  private readonly hands = { left: hand(), right: hand(), mouse: hand() }
  private inHeadset = false
  private readonly eyes = new Vector3(0, EYES, 0)
  private readonly ahead = new Vector3(0, 0, 1)
  private snapped = false
  private looked: { camera: Camera; fov: number } | null = null
  private landing = 0
  /** How high the eyes are when nobody is bending down. */
  private tall = EYES
  private spots: readonly number[] = []
  private leaveLabel = 'Back to the hub'

  constructor(scene: Scene, canvas: HTMLCanvasElement, origin: Vec3, actions: FindersKeepers['do_']) {
    this.scene = scene; this.canvas = canvas; this.origin = v3(origin); this.do_ = actions
    this.root = new TransformNode('finders-keepers', scene); this.root.position.copyFrom(this.origin); this.root.setEnabled(false)
    this.paint = new HuntPaint(scene)
    try { const raw = JSON.parse(actions.store?.getItem(KEY) ?? '{}') as Partial<Saved>; this.saved = { settings: raw.settings ?? {}, best: raw.best ?? {}, ...(raw.seen ? { seen: true } : {}) } } catch { /* a fresh start */ }
    const s = this.saved.settings
    this.settings = { size: SIZES.find(n => n === s.size) ?? 2, stance: STANCES.find(n => n === s.stance) ?? 'walk', crouch: s.crouch !== false, sound: s.sound !== false, music: s.music !== false }
    this.listen(); this.dial()
    this.captions.className = 'hunt-caption'; this.captions.hidden = true; this.captions.setAttribute('role', 'status'); canvas.parentElement?.append(this.captions)
    // For tests and pictures.
    canvas.addEventListener('holodeck:hunt-peek', event => {
      const { detail } = event as CustomEvent<unknown[] & { look?: [number, number, number?] }>, camera = scene.activeCamera as { fov: number; rotation?: Vector3; rotationQuaternion?: Quaternion | null } | null
      if (detail.look && camera?.rotation && !this.inHeadset) { camera.rotationQuaternion = null; camera.rotation.set(detail.look[1], detail.look[0], 0); if (detail.look[2]) camera.fov = detail.look[2] }
      detail.push(this.peek())
    })
  }
  private save() { try { this.do_.store?.setItem(KEY, JSON.stringify({ ...this.saved, settings: { ...this.saved.settings, ...this.settings } })) } catch { /* it is not kept */ } }
  private listen() { this.sound.effects = this.settings.sound ? 0.8 : 0; this.sound.music = this.settings.music ? 0.45 : 0 }

  // ---- Making it

  private mesh(name: string, shapes: readonly Shape[], material: ShaderMaterial, ink = true): Mesh { return this.solid(name, build(shapes, empty(), {}, ink), material) }
  private solid(name: string, g: Geometry, material: ShaderMaterial): Mesh {
    return huntMesh(name, g, material, this.scene, this.root)
  }
  private sheet(name: string, width: number, height: number, wide: number): { mesh: Mesh; paint: DynamicTexture; material: ShaderMaterial } {
    const paint = new DynamicTexture('hunt-' + name, { width, height }, this.scene, true, Texture.TRILINEAR_SAMPLINGMODE); paint.hasAlpha = true; paint.anisotropicFilteringLevel = 8
    const mesh = MeshBuilder.CreatePlane('hunt-' + name, { width: wide, height: wide * height / width }, this.scene), material = this.paint.picture(name, paint)
    mesh.material = material; mesh.parent = this.root; mesh.isPickable = false
    return { mesh, paint, material }
  }
  private ctx(texture: DynamicTexture) { return texture.getContext() as unknown as CanvasRenderingContext2D }
  /** Made once, the first time somebody comes in. */
  prepare() {
    if (this.built) return
    this.built = true
    const { paint } = this
    this.root.computeWorldMatrix(true)
    const mat = this.sheet('mat', MAT, MAT, 1); this.mat = mat.mesh; this.matPaint = mat.paint; this.mat.rotation.x = Math.PI / 2; this.mat.position.y = 0.012
    const board = this.sheet('board', BOARD.width, BOARD.height, BOARD.wide); this.board = board.mesh; this.boardPaint = board.paint
    const clock = this.sheet('clock', CLOCK.width, CLOCK.height, CLOCK.wide); this.clock = clock.mesh; this.clockPaint = clock.paint; this.clock.parent = this.board; this.clock.position.set(0, BOARD.wide * BOARD.height / BOARD.width / 2 + 0.14, -0.01)
    const bubble = this.sheet('bubble', BUBBLE.width, BUBBLE.height, BUBBLE.wide); this.bubble = bubble.mesh; this.bubblePaint = bubble.paint; this.bubbleShown = bubble.material; this.bubble.setEnabled(false)
    const card = this.sheet('card', CARD.width, CARD.height, CARD.wide); this.card = card.mesh; this.cardPaint = card.paint; this.card.setEnabled(false)
    this.bits = this.mesh('bits', [{ form: 'box', at: [0, 0, 0], size: [1, 0.12, 0.42], color: 'tint', bare: true }], paint.things)
    this.bits.thinInstanceSetBuffer('matrix', this.bitMatrices, 16, false); this.bits.thinInstanceSetBuffer('paint', this.bitPaint, 4, false); this.bits.thinInstanceCount = 0; this.bits.alwaysSelectAsActiveMesh = true
    this.partner = new Partner({ mesh: (name, shapes) => this.mesh(name, shapes, paint.near), sheet: (...a) => this.sheet(...a) })
    this.move(this.room)
  }
  /** Puts up another location where this one stands: only one is ever there. */
  private move(room: HuntRoom) {
    this.letGoOfAll(); this.quiet()
    this.scenery?.dispose(); this.signs?.dispose(false, true); if (this.scenery) this.chomp.root.dispose(); this.pop = null
    this.shift = null; this.room = room; this.items = new Map(room.items.map(item => [item.id, item])); this.sound.tune = room.tune
    const { paint, scene, root } = this
    const dark = room.challenges.some(c => c.sky)
    if (dark) this.night ??= new SkyDome(scene, root, paint, { line: (a, b) => this.link_(a, b), ting: n => this.sound.ting(n), haptic: (side, strength) => { if (side !== 'mouse') this.do_.haptic(side, strength) } })
    this.night?.dome.setEnabled(dark); if (!dark) this.night?.hang(null, this.eyes, this.eyes)
    this.scenery = setFor({ scene, root, paint, room, dome: dark ? this.night!.dome : null, mesh: (...a) => this.mesh(...a), solid: (...a) => this.solid(...a), skins: which => this.skins(which) })
    this.chomp = new Chomp(scene, (name, shapes) => this.mesh(name, shapes, paint.near), root, room.costume)
    this.signs = this.notices()
    if (!this.table) this.open(room.challenges.find(c => !this.saved.best[this.key(c.id)]) ?? room.challenges[0]!)
  }
  /** What copies of one kind have painted on them, on one sheet. */
  private skins(which = '') { let sheet = this.sheets.get(which); if (!sheet) this.sheets.set(which, sheet = skinSheet(this.scene, which || undefined)); return sheet }
  /** The Department's notices, hung where the set has room for them. */
  private notices(): Mesh {
    const { mesh, paint } = this.sheet('signs', SIGNS.width, SIGNS.height, 1), data = new VertexData(), positions: number[] = [], uvs: number[] = [], indices: number[] = [], w = 0.62, h = 0.31
    ;this.scenery!.notices.forEach((bearing, i) => {
      const a = bearing * Math.PI / 180, far = 3.02 * Math.cos(0.12), at = [Math.sin(a) * far, 0.86 + (i % 2) * 0.05, Math.cos(a) * far] as const, c = Math.cos(a), s = Math.sin(a), roll = (i % 2 ? 1 : -1) * 0.05, first = positions.length / 3
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const dx = x * w / 2 - y * h / 2 * roll * 2, dy = y * h / 2 + x * w / 2 * roll; positions.push(at[0] + c * dx, at[1] + dy, at[2] - s * dx); uvs.push((i % 2 + (x + 1) / 2) / 2, 1 - (Math.floor(i / 2) + (1 - y) / 2) / 3) }
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
    })
    data.positions = positions; data.uvs = uvs; data.indices = indices; data.applyToMesh(mesh)
    paintSigns(this.ctx(paint), this.room.words.notices); paint.update(); mesh.freezeWorldMatrix()
    return mesh
  }
  private model(item: HuntItem): Geometry {
    let made = this.models.get(this.room.id + '/' + item.id)
    if (!made) this.models.set(this.room.id + '/' + item.id, made = build(Array.isArray(item.model) ? item.model : [{ form: 'box', at: [0, 0, 0], size: [item.round, item.long * 2, item.round], color: '#d9d3e6' }]))
    return made
  }
  /** Everything whose size hangs on whose floor it is. */
  private furnish(pop: Population) {
    for (const mesh of this.set) mesh.dispose(); this.set = []
    const { space } = pop, { paint } = this, scenery = this.scenery!, still = (mesh: Mesh) => { mesh.freezeWorldMatrix(); this.set.push(mesh) }
    for (const heap of pop.heaps.values()) {
      // The slope itself, and the rest of the stack going up behind it.
      const g = empty(), bearings: number[] = [], rows = 22
      for (let b = heap.span[0] - 5; b <= heap.span[1] + 5.01; b += 3) bearings.push(b)
      const point = (b: number, y: number) => heap.point(Math.max(heap.span[0] - 6, Math.min(heap.span[1] + 6, b)), y)
      for (let r = 0; r <= rows; r++) for (const b of bearings) {
        const y = scenery.crest(heap, b) * r / rows, p = point(b, y), n = heap.normal(Math.max(heap.span[0], Math.min(heap.span[1], b)), Math.min(y, heap.top))
        g.positions.push(p[0], p[1], p[2]); g.normals.push(...n); g.colors.push(0.93, 0.68, 0.24, 1)
      }
      const across = bearings.length
      for (let r = 0; r < rows; r++) for (let i = 0; i < across - 1; i++) { const a = r * across + i, b = a + 1, c = a + across, d = c + 1; g.indices.push(a, c, b, b, c, d) }
      const slope = this.solid('slope', g, scenery.slope); (slope.material as ShaderMaterial).backFaceCulling = false; still(slope)
      for (const mesh of scenery.dress(heap, point)) still(mesh)
    }
    for (const mesh of scenery.shelve(pop)) still(mesh)
    for (const top of pop.tops) { const mesh = this.mesh('top-' + top.zone, scenery.flat(top.zone, top.width + 0.12, top.deep + 0.06, top.at[1]), paint.near); mesh.position.set(...top.at); mesh.rotation.y = top.yaw; still(mesh) }
    const { at, yaw } = pop.board, high = BOARD.wide * BOARD.height / BOARD.width, y = Math.max(high / 2 + 0.22, Math.min(at[1], space.eye * 0.86)), tilt = 0.12
    this.board.position.set(at[0], y, at[2]); this.board.rotation.set(tilt, yaw + Math.PI, 0)
    if (this.room.board.desk) {
      // One that lies down: its back goes with it, on a post that does not.
      const back = this.boardStand = this.mesh('easel', easel(BOARD.wide, high, 0.02), paint.near); back.parent = this.root; this.set.push(back)
      const post = this.mesh('post', [{ form: 'tube', at: [0, 0.5, 0], size: [0.09, 1, 0.08], color: '#6d4030', sides: 8 }, { form: 'tube', at: [0, 0.03, 0], size: [0.34, 0.06, 0.26], color: '#a5673a', sides: 10 }], paint.near); this.post = post; this.set.push(post); this.rise = 1; this.recline(0)
    } else { const stand = this.mesh('easel', easel(BOARD.wide, high, y - high / 2), paint.near); stand.position.set(at[0], y, at[2]); stand.rotation.set(-tilt, yaw, 0); this.boardStand = stand; still(stand) }
    this.chomp.stand(pop.mouth)
    const walk = space.stance === 'walk', wide = walk ? space.size : 1.1
    this.mat.setEnabled(scenery.grounded); this.mat.scaling.set(wide, wide, 1); paintMat(this.ctx(this.matPaint), walk, space.size, this.room.scenery); this.matPaint.update()
  }
  private post: Mesh | null = null
  /** Lays the board down while there is a sky to see, and puts it up when it has something to say. */
  private recline(dt: number) {
    if (!this.room.board.desk || !this.pop) return
    const up = this.page === 'manifest' && this.run?.phase !== 'over' ? 0 : 1; this.rise += Math.max(-dt * 2.6, Math.min(dt * 2.6, up - this.rise)); if (!dt) this.rise = up
    const { at, yaw } = this.pop.board, eye = this.pop.space.eye, k = this.rise * this.rise * (3 - 2 * this.rise), high = Math.max(0.68, Math.min(at[1], eye * 0.8)) * k + Math.max(0.42, eye * 0.38) * (1 - k), far = 1 - 0.1 * (1 - k), x = at[0] * far, z = at[2] * far
    // Its face looks at whoever stands in the middle.
    const tilt = Math.atan2(eye - high, Math.hypot(x, z)) * (0.86 - 0.42 * k); this.board.position.set(x, high, z); this.board.rotation.set(tilt, yaw + Math.PI, 0); this.boardStand.position.set(x, high, z); this.boardStand.rotation.set(-tilt, yaw, 0)
    if (this.post) { this.post.position.set(x + Math.sin(yaw) * -0.07, 0, z - Math.cos(yaw) * 0.07); this.post.scaling.y = Math.max(0.1, high - 0.06) }
  }
  private stock(pop: Population) {
    for (const kind of this.kinds.values()) for (const batch of [kind.fine, kind.under, ...kind.worn.values()]) batch?.mesh.dispose()
    this.kinds.clear(); this.moved.clear(); this.lit.clear(); this.squish.clear(); this.gaze.clear()
    this.nooks?.dispose(); this.nooks = pop.nooks.length ? new Nooks(pop, (name, shapes) => this.mesh(name, shapes, this.paint.things)) : null; this.nooks?.set(this.shift!.open)
    for (const item of this.room.items) {
      const things = pop.things.filter(t => t.item === item.id)
      if (!things.length) continue
      const material = item.skin ? this.paint.skinned(item.id, item, this.skins(item.sheet)) : item.cover ? this.paint.hay : this.paint.things, worn: Kind['worn'] = new Map()
      item.traits?.forEach((trait, i) => trait.options.forEach((option, k) => { const count = option.model ? things.filter(t => t.traits[i] === k).length : 0; if (count) worn.set(i + '/' + k, new Batch(this.mesh('worn-' + option.id, option.model!, this.paint.things), count)) }))
      const painted = (id: string) => item.traits?.findIndex(t => t.id === id) ?? -1
      this.kinds.set(item.id, { item, worn, coat: painted('coat'), face: painted('face'), fine: new Batch(this.solid('kind-' + item.id, this.model(item), material), things.length, !!item.skin), under: item.coarse ? new Batch(this.mesh('under-' + item.id, item.coarse, material), things.length, !!item.skin) : null, tints: (item.tints ?? [{ color: '#ffffff' }]).map(({ color }) => [1, 3, 5].map(j => parseInt(color.slice(j, j + 2), 16) / 255) as Vec3) })
    }
    for (const thing of pop.things) this.moved.add(thing)
  }

  // ---- An assignment, from the memo to the report

  private key(id: string) { return this.room.id + '/' + id }
  /** What the hunt is fitted to: the measured floor in a headset, the smallest on a page. */
  private space(): PlaySpace {
    if (!this.inHeadset) return playSpace({ stance: 'walk', size: 2, eye: EYES })
    return playSpace({ ...this.settings, eye: this.tall })
  }
  /** Fills the room for an assignment and puts its memo up; with a colleague, asks for that. */
  open(challenge = this.challenge, seed?: number, room = this.room) {
    if (this.table) { this.link.say({ type: 'job', job: { room: room.id, job: challenge.id }, seed: seed ?? null }); return }
    this.prepare(); this.letGoOfAll()
    this.challenge = challenge; this.seed = seed ?? freshSeed()
    this.lay(new Shift(populate(this.room, challenge, this.space(), this.seed)))
  }
  /** Sets out what a hunt is played with. */
  private lay(shift: Shift) {
    const before = this.pop?.space, { pop } = shift, at = pop.space
    this.shift = shift; this.pop = pop; this.lines = new Lines(this.seed)
    shift.onLift = thing => this.lifted(thing)
    this.lesson = 0; this.hungry = 24; this.lastWhole = -1; this.report = null; this.hold = false; this.sound.hurry = false; this.seeing = false
    this.slip.clear(); this.gone = []; this.later = []; this.refused.clear(); this.carried.clear(); this.mine.clear(); this.receipt = []; this.filing = { state: 'no', filed: null }; this.spots = pop.things.filter(t => t.wanted).map(t => t.id)
    const put = !!pop.sky && this.gone_; this.gone_ = false
    if (!before || before.size !== at.size || before.eye !== at.eye || before.stance !== at.stance || before.crouch !== at.crouch || pop.racks.length) this.furnish(pop)
    this.speech = 0; this.nudge = -1; this.scenery!.lay(pop); this.signs?.setEnabled(this.scenery!.grounded); this.mat.setEnabled(this.scenery!.grounded)
    if (pop.sky) this.night!.lay(pop.sky, pop.challenge.sky!.lines, this.asked())
    else this.night?.drop()
    this.stock(pop); this.chomp.filled(0); this.chomp.feel('idle'); this.show('memo'); this.quiet(); if (put && pop.challenge.sky!.view === 'earth') this.say(this.lines.next(EARTH.back), 5)
  }
  /** The Earth has been removed at least once since it was last put back. */
  private gone_ = false
  /** The charts this player is shown: all of them, or half when each has a list of their own. */
  private asked() { const all = this.pop!.orders.map((_, i) => i); return this.halves ? all.filter(i => i % 2 === this.table!.people.find(p => p.id === this.me)!.kit) : all }
  private show(page: BoardView['page']) { this.page = page; this.hot = null; this.stale = true }
  private start() {
    if (this.run?.phase !== 'ready') return
    if (this.table) this.link.say({ type: 'start' }); else { this.shift!.start(); this.catchUp() }
  }
  private began() {
    if (!this.table) this.link.say({ type: 'alone' })
    this.stale = true
    if (this.page === 'memo' || this.page === 'crew') this.show('manifest'); this.sound.stamp()
    if (this.challenge.lessons) this.teach(); else this.say(fill(this.lines.next(this.pop!.sky && !this.inHeadset ? PAGE_ORDERS : this.room.words.orders), { n: '', what: '' }))
  }
  private teach() {
    const said = this.pop?.sky ? SKY_LESSONS[SKY_LESSON_ORDER[this.lesson] ?? 'turn'] : LESSON_ORDER[this.lesson] && LESSONS[LESSON_ORDER[this.lesson]!]
    if (this.challenge.lessons && said && this.lesson < this.steps.length && this.run?.phase === 'running') this.say(this.inHeadset ? said.hands : bindings.words('hunt', said.page), 600)
  }
  private get steps(): readonly Lesson[] { return this.pop?.sky ? SKY_LESSON_ORDER : LESSON_ORDER }
  private learned(step: Lesson) {
    if (!this.challenge.lessons || this.run?.phase !== 'running') return
    const at = this.steps.indexOf(step)
    if (at === this.lesson) { this.lesson++; this.wait(step === 'wrong' ? 2.4 : step === 'join' || step === 'next' ? 4.2 : 0.5, () => this.teach()) }
  }
  private wait(seconds: number, act: () => void) { this.later.push({ at: this.time + seconds, do: act }) }
  private say(text: string, seconds = 1.8 + text.length * 0.055) {
    this.said = { text, until: this.time + seconds }
    paintBubble(this.ctx(this.bubblePaint), text); this.bubblePaint.update(); this.bubble.setEnabled(true)
    this.sound.mumble(text, sideOf(this.pop?.mouth.at[0] ?? 0)); this.canvas.dataset.huntSays = text; this.caption(text)
  }
  private quiet() { this.said = { text: '', until: 0 }; this.bubble.setEnabled(false); this.caption('') }
  /** On a page CHOMP is often out of sight: its words stand under the picture too. */
  private readonly captions = document.createElement('div')
  private caption(text: string) { this.captions.textContent = text && !this.inHeadset && this.inside ? CHOMP.name + ': ' + text : ''; this.captions.hidden = !this.captions.textContent }

  // ---- What happens, whoever did it

  /** What the hunt has come to since it was last asked, when it is run here. */
  private catchUp() { for (const h of this.shift?.drain() ?? []) this.happens(h) }
  /** Does something with a hand here at once and, with a colleague, says so. False when it cannot be done. */
  private act(id: number, done: boolean, message: { type: 'take'; how: 'reach' | 'point' } | { type: 'fling' } | { type: 'feed' } | { type: 'let'; at: Vec3; turn: Turn; push: Vec3; spin: Vec3; help: number } | { type: 'over' | 'home'; at: Vec3; turn: Turn }) {
    if (!done) return false
    if (this.table) { this.mine.set(id, ++this.deeds); this.link.say({ ...message, round: this.round, n: this.deeds, id } as HuntSend) } else this.catchUp()
    return true
  }
  private happens(h: Happening) {
    const thing = 'id' in h ? this.pop!.things[h.id]! : null, item = thing && this.items.get(thing.item)!, who = 'who' in h ? h.who : null
    if (thing) {
      this.touch(thing)
      // Something else has become of what a hand here still held: a colleague has it, or it has flown.
      if (h.kind !== 'took' || who !== this.me) for (const hand of Object.values(this.hands)) if (hand.held?.thing === thing) hand.held = null
      if (h.kind !== 'took') this.carried.delete(thing.id)
    }
    if (h.kind === 'show') { this.gone_ = true; this.speech = 0; this.show('manifest'); this.sound.stamp() }
    if (h.kind === 'start') { if (this.pop!.challenge.sky?.view === 'earth') { this.gone_ = true; if (!this.saved.seen) { this.saved.seen = true; this.save() } } this.began() }
    if (h.kind === 'lined') this.lined(h)
    if (h.kind === 'hold') { this.hold = h.on; this.stale = true; if (h.on) for (const hand of Object.values(this.hands)) hand.held = null }
    if (h.kind === 'took' && who !== this.me) { this.slip.delete(thing!.id); this.voice(thing!, 0.35); this.learned('grab') }
    // Taken after all, when the hand that wanted it had been told otherwise.
    if (h.kind === 'took' && who === this.me && this.shift!.mirror && !Object.values(this.hands).some(hand => hand.held?.thing === thing)) this.put(thing!)
    if (h.kind === 'fed') this.fed(thing!, item!, h.verdict, h.who, h.sneeze)
    if (h.kind === 'flew' && h.why === 'let' && Math.hypot(...h.flight.way) > 1.4) this.sound.whoosh()
    if (h.kind === 'flew' && h.why === 'spat') this.spat(thing!, item!)
    if (h.kind === 'pulled' && h.on) this.hungry = Math.max(this.hungry, 6)
    if (h.kind === 'poof') { this.scatter(v3(thing!.at), [0.95, 0.75, 0.3], 5, 0.8); this.sound.poof() }
    if (h.kind === 'splash') { this.sound.splash(sideOf(h.at[0])); this.scatter(v3(h.at), [0.7, 0.95, 0.95], 14, 2.2); if (h.gone) this.stale = true; else this.say('It came back. Things that are wanted do that.') }
    if (h.kind === 'returned' && !item!.cover && this.time > this.said.until) this.say(this.lines.next(CHOMP.returned))
  }
  /** A hand or a mouse here has drawn a line between two stars. */
  private link_(a: number, b: number) {
    if (!this.shift?.line(this.me, a, b)) return
    if (this.table) this.link.say({ type: 'line', round: this.round, n: ++this.deeds, a, b }); else this.catchUp()
  }
  private lined({ who, a, b, verdict }: Extract<Happening, { kind: 'lined' }>) {
    const { run, pop, night } = this, own = who === this.me, kit = this.table?.people.find(p => p.id === who)?.kit ?? 0, chart = pop!.sky!.charts.findIndex(c => c.answer === answerOf(a, b))
    this.stale = true; this.hungry = 20; this.nudge = -1
    if (verdict === 'again') { if (own) this.say('That one is done. It is very happy.'); return }
    if (!this.challenge.lessons) this.receipt.push([Math.round(run!.seconds * 1000) / 1000, lineCode(a, b)])
    if (verdict === 'wrong') {
      night!.wrong(a, b, kit); this.sound.wrong(); if (own) this.buzz(0.4); this.chomp.feel('spit')
      if (run!.outcome) { this.seeing = true; this.wait(1.2, () => this.finish()); return }
      const among = night!.among(a, b); this.say(this.lines.next(among?.forged ? WRONG_LINES.forged : WRONG_LINES.plain)); return
    }
    const figure = figureOf(pop!.sky!.charts[chart]!.figure), left = run!.wanted - run!.found.size, was = night!.chart
    night!.has(chart, kit, true); this.sound.joined(run!.streak); if (own) this.buzz(0.8); this.chomp.feel('proud'); this.learned('join')
    // The chart stays up for a moment, with its picture as it now is up there.
    if (was === chart) this.wait(1.9, () => { if (night!.chart === chart) night!.next() })
    if (run!.outcome) { this.seeing = true; this.say(figure.name + '! ' + figure.note, 3.6); this.wait(3.4, () => this.finish()); return }
    if (this.challenge.lessons) { this.say(figure.name + '! ' + figure.note, 4); return }
    // Now and then it is told off for hurrying; mostly it says what there is to know about this one.
    this.say(left === 1 ? this.lines.next(CHOMP.last) : run!.streak > 1 && run!.streak % 3 === 0 ? this.lines.nth(this.room.words.streak!, run!.streak - 2) : figure.name + '! ' + figure.note)
  }
  /** The chart whose stars wave, for somebody who has been looking for a good while. */
  private nudge = -1
  private fed(thing: Thing, item: HuntItem, verdict: Fed, who: number | null, sneeze: boolean) {
    const { run, pop } = this, side = sideOf(pop!.mouth.at[0]), own = who === null || who === this.me
    if (verdict === 'full') { this.refused.set(thing.id, verdict); return }
    if (item.alive && thing.wanted) this.sound.stamp(); else this.sound.chomp(side)
    if (own) this.buzz(0.7)
    if (!item.cover && !this.challenge.lessons) this.receipt.push([Math.round(run!.seconds * 1000) / 1000, thing.id])
    if (verdict === 'cover') {
      this.swallow(thing); this.chomp.feel('chew')
      if (sneeze) this.sneeze(); else this.say(this.lines.next(this.room.words.cover))
      this.hungry = 18
      return
    }
    if (verdict !== 'right') {
      this.chomp.feel('chew'); this.refused.set(thing.id, verdict); this.stale = true
      if (verdict === 'lesson') this.learned('wrong')
      if (run!.outcome) { this.seeing = true; this.wait(1.1, () => this.finish()) }
      return
    }
    this.swallow(thing); this.chomp.feel(item.alive ? 'proud' : 'chew'); this.sound.right(run!.streak, side); if (item.pile) this.wait(0.3, () => this.squeak(thing, 0.9, true))
    if (item.alive) { this.say('A real one! I did not chew. It is being walked to a pond. Hand in wing.', 5); this.scenery!.freed(item) }
    this.chomp.filled(run!.found.size / run!.wanted); this.hungry = 18; this.stale = true
    const left = run!.wanted - run!.found.size
    if (run!.outcome) { if (item.alive) { this.seeing = true; this.wait(3.4, () => this.finish()) } else this.finish(); return }
    const lent = this.halves && this.table!.people.find(p => p.id === who)?.kit !== thing.order % 2
    this.wait(0.55, () => this.say(left === 1 ? this.lines.next(CHOMP.last) : lent ? this.lines.next(CHOMP.lent) : run!.streak > 1 && run!.streak % 2 === 0 ? this.lines.nth(this.room.words.streak ?? CHOMP.streak, run!.streak - 2) : fill(this.lines.next(this.room.words.right), { n: numberWord(left) })))
  }
  /** Tasted, thought about, and sent back. */
  private spat(thing: Thing, item: HuntItem) {
    const why = this.refused.get(thing.id); this.refused.delete(thing.id)
    this.chomp.feel('spit')
    if (why === 'full') return
    this.sound.wrong(sideOf(this.pop!.mouth.at[0])); this.voice(thing, 0.8); this.say(item.refusal ?? this.nearly(thing, item) ?? this.lines.next(CHOMP.wrong)); this.hungry = 20
  }
  /** What was wrong with something that is one of the pile: the one thing that kept it from being right, if it was only one. */
  private nearly(thing: Thing, item: HuntItem): string | undefined {
    const { nearly } = this.room.words
    if (!item.pile || !nearly) return
    let off = 'other'
    for (const want of this.pop!.wants) {
      if (want.item !== item.id) continue
      const wrong = [...(want.tint && item.tints![thing.tint]!.name !== want.tint ? ['tint'] : []), ...Object.entries(want.traits ?? {}).flatMap(([id, value]) => { const i = item.traits!.findIndex(t => t.id === id); return item.traits![i]!.options[thing.traits[i]!]!.id === value ? [] : [id] })]
      if (wrong.length === 1) off = wrong[0]!
    }
    return this.lines.next(nearly[off] ?? nearly.other!)
  }
  /** A thing as the manifest would put it, every last thing about it. */
  private titleOf(thing: Thing, item: HuntItem) {
    if (!item.traits) return item.name
    const said = describe(item, { ...(item.tints ? { tint: item.tints[thing.tint]!.name } : {}), traits: Object.fromEntries(item.traits.map((t, i) => [t.id, t.options[thing.traits[i]!]!.id])) })
    return said.charAt(0).toUpperCase() + said.slice(1)
  }
  /** What a thing has to say when something happens to it. */
  private voice(thing: Thing, loud: number, out = false) {
    const item = this.items.get(thing.item)!
    if (item.sound === 'squeak') this.squeak(thing, loud, out); else this.sound.thing(item.sound, loud, sideOf(thing.at[0]))
  }
  /** Squeezes it. Every duck has a voice of its own; not all of them are suitable. */
  private squeak(thing: Thing, loud: number, out = false) { this.squish.set(thing.id, 0); this.sound.squeak(thing.id * 31 + this.seed, loud, sideOf(thing.at[0]), out) }
  private swallow(thing: Thing) {
    this.gone.push({ thing, age: 0 }); this.touch(thing)
    const kind = this.kinds.get(thing.item)!, tint = kind.tints[thing.tint] ?? [1, 1, 1], color: Vec3 = tint[0] + tint[1] + tint[2] < 2.99 ? tint : [0.76, 0.82, 0.9]
    const [x, y, z] = this.pop!.mouth.at
    this.scatter(new Vector3(x, y - 0.1, z), color, 16, 1.6)
  }
  private sneeze() {
    this.chomp.feel('sneeze'); this.sound.sneeze(sideOf(this.pop!.mouth.at[0])); this.say(this.lines.next(CHOMP.sneeze), 3)
    // What it blows up in the air is the hunt's own business.
    this.wait(1.05, () => { this.buzz(1); this.scatter(this.chomp.mouth.subtract(this.origin), [0.95, 0.75, 0.3], 40, 3.4) })
  }
  /** It is over, but something is still being said or seen before the report comes up. */
  private seeing = false
  private finish() {
    this.seeing = false
    const { run, pop } = this
    if (!run || !pop || this.report) return
    const outcome = run.outcome ?? 'left', { classification, window } = this.challenge, medal = medalFor({ classification, outcome, found: run.found.size, wrong: run.wrong, seconds: run.seconds, window })
    const own = this.key(this.challenge.id), now = { medal, found: run.found.size, seconds: Math.round(run.seconds * 10) / 10, seed: this.seed }, was = this.saved.best[own] ?? null, record = !this.other && outcome === 'complete' && better(now, was)
    const ended = endedOf(run), worth = counts(ended)
    if (worth && !this.table) this.filing.state = this.link.say({ type: 'file', receipt: { room: this.room.id, job: this.challenge.id, seed: this.seed, space: pop.space, device: this.inHeadset ? 'headset' : 'page', seconds: Math.round(run.seconds * 1000) / 1000, outcome: ended.outcome as 'complete' | 'expired', fed: this.receipt } }) ? 'sent' : 'no'
    else if (worth && this.filing.state === 'no') this.filing.state = 'sent'
    if (record) { this.saved.best[own] = now; this.save() }
    const at = this.room.challenges.indexOf(this.challenge), next = outcome === 'complete' ? this.room.challenges[at + 1]?.id ?? null : null
    this.report = { page: 'report', sky: !!pop.sky, charts: [], turned: false, settings: this.settings, floor: '', leave: '', partner: null, points: window === null ? null : worth ? pointsFor(ended) : 0, filed: '', row: this.row(this.challenge), incident: briefing(pop).incident, outcome, medal, record: record && !!was, found: run.found.size, wanted: run.wanted, wrong: run.wrong, cleared: this.room.words.cleared, gone: run.cleared, seconds: run.seconds, longest: run.longest, remark: remark({ outcome, found: run.found.size, wanted: run.wanted, wrong: run.wrong, cleared: run.cleared, seconds: run.seconds, longest: run.longest }, medal, this.room.words), next }
    const result: RunResult = { version: HUNT_VERSION, room: this.room.id, challenge: this.challenge.id, seed: this.seed, space: { size: pop.space.size, stance: pop.space.stance, device: this.inHeadset ? 'headset' : 'page' }, outcome, found: run.found.size, wanted: run.wanted, wrong: run.wrong, cleared: run.cleared, longest: run.longest, seconds: run.seconds, window, medal }
    globalThis.dispatchEvent(new CustomEvent('holodeck:hunt-result', { detail: result }))
    this.sound.hurry = false; this.stale = true
    if (outcome === 'complete') {
      if (pop.sky) { this.say(this.lines.next(this.room.words.done!), 4.5); this.chomp.feel('proud'); this.wait(3.6, () => { this.show('report'); this.sound.stamp(); this.sound.fanfare(true) }); return }
      this.wait(0.7, () => { this.chomp.feel('sick'); this.say(this.lines.next(CHOMP.done), 2.4) })
      this.wait(2.1, () => { this.chomp.filled(0.2); this.chomp.feel('proud'); this.sound.burp(sideOf(pop.mouth.at[0])); this.buzz(1); this.scatter(v3(pop.mouth.at), [1, 0.95, 0.82], 46, 3) })
      this.wait(3, () => { this.show('report'); this.sound.stamp(); this.sound.fanfare(true) })
    } else { this.chomp.feel('sulk'); this.say(outcome === 'expired' ? this.room.words.expired ?? CHOMP.expired[0] : outcome === 'struck-out' ? this.room.words.struck ?? CHOMP.struck[0] : pop.sky ? 'Fine. I will count them myself. One. Two. Another one.' : 'Fine. FINE. I was not hungry.', 5); this.wait(outcome === 'left' ? 0 : 1.2, () => { this.show('report'); this.sound.stamp(); this.sound.fanfare(false) }) }
  }

  /** What a button on the board does. */
  press(id: string) {
    this.sound.button(); this.stale = true
    const [what, which] = id.split(':') as [string, string | undefined], again = () => { this.save(); if (this.table) this.link.say({ type: 'floor', space: this.space(), device: this.device }); else this.open(this.challenge, this.seed); this.show('floor') }
    const running = this.run?.phase === 'running'
    if (what === 'open') this.open(this.room.challenges.find(c => c.id === which)!)
    else if (what === 'site') { const room = ROOMS.find(x => x.id === which); if (room && room !== this.room) { if (this.table) this.open(room.challenges[0]!, undefined, room); else { this.move(room); this.show('bureau') } } }
    else if (what === 'bureau') { this.letGoOfAll(); this.show('bureau') }
    else if (what === 'floor') this.show('floor')
    else if (what === 'done') { this.saved.settings.fit = true; this.save(); if (this.table) this.show(running ? 'manifest' : 'memo'); else if (!this.seek) this.open(this.challenge); else this.show('crew') }
    else if (what === 'start') this.start()
    else if (what === 'skip') { if (this.table) this.link.say({ type: 'skip' }); else { this.shift?.skip(); this.catchUp() } }
    else if (what === 'level') this.night?.level()
    else if (what === 'chart') { const chart = this.asked()[Number(which)]; if (chart !== undefined && this.night) { this.night.chart = chart; this.learned('next') } }
    else if (what === 'again') this.open(this.challenge)
    else if (what === 'next') this.open(this.room.challenges.find(c => c.id === this.report?.next) ?? this.challenge)
    else if (what === 'pause') { if (this.table) this.link.say({ type: 'hold', on: !this.hold }); else { this.hold = !this.hold; if (this.hold) this.letGoOfAll() } }
    else if (what === 'quit') { if (this.table) this.link.say({ type: 'quit' }); else { this.shift?.end('left'); this.catchUp() } }
    else if (what === 'sound' || what === 'music') { this.settings[what] = !this.settings[what]; this.save(); this.listen() }
    else if (what === 'leave') this.do_.leave()
    else if (what === 'stance') { this.settings.stance = which as Stance; this.tall = this.eyes.y; again() }
    else if (what === 'size') { this.settings.size = Number(which); again() }
    else if (what === 'crouch') { this.settings.crouch = which === 'on'; again() }
    else if (what === 'centre') { this.centre(false); again() }
    // Back to whatever there is to do.
    else if (what === 'job') this.show(this.report ? 'report' : running ? 'manifest' : 'memo')
    else if (what === 'crew') { this.seek = null; this.link.refusal = null; this.link.again(); this.show('crew') }
    else if (what === 'retry') this.link.again()
    else if (what === 'together') this.link.say({ type: 'open', job: { room: this.room.id, job: this.challenge.id }, seed: this.seed, space: this.space(), device: this.device })
    else if (what === 'join') this.join(which!)
    else if (what === 'apart') this.link.say({ type: 'leave' })
    else if (what === 'lists') this.link.say({ type: 'lists', lists: which === 'each' ? 'each' : 'one' })
    else if (what === 'records') this.look(this.challenge.window === null ? this.room.challenges.find(c => c.window !== null)!.id : this.challenge.id, this.other ? 'pair' : this.device)
    else if (what === 'board') this.look(this.records!.job.job, which as BoardKind)
    else if (what === 'turn') { const all = ROOMS.flatMap(room => room.challenges.filter(c => c.window !== null).map(c => ({ room: room.id, job: c.id }))), at = all.findIndex(j => j.room === this.records!.job.room && j.job === this.records!.job.job), next = all[(at + 1) % all.length]!; this.look(next.job, this.records!.board, next.room) }
    else if (what === 'listed') { this.link.say({ type: 'listed', on: which === 'on' }); this.look(this.records!.job.job, this.records!.board, this.records!.job.room) }
    else if (what === 'seed') {
      // The very room somebody else was in.
      const { job, rows } = this.records!, row = rows?.[Number(which)], found = jobOf(job)
      if (row && found && !running) { if (!this.table && found.room !== this.room) this.move(found.room); this.open(found.challenge, row.seed, found.room) }
    }
  }
  private get device() { return this.inHeadset ? 'headset' as const : 'page' as const }
  /** Asks for a board, and shows it when it is there. */
  private look(job: string, board: BoardKind, room: string = this.records && this.page === 'records' ? this.records.job.room : this.room.id) {
    this.records = { job: { room, job }, board, rows: null, of: 0, listed: this.records?.listed ?? true }
    this.link.say({ type: 'records', job: this.records.job, board }); this.show('records')
  }

  // ---- With somebody else

  /** What comes in on the line. */
  private dial() {
    const { link } = this
    link.onNews = () => { this.stale = true }
    link.onUp = () => {
      // Not before they stand on their floor: how large it is goes along.
      if (this.seek && this.inside && !this.landing) { const table = this.seek; this.seek = null; link.say({ type: 'join', table, space: this.space(), device: this.device }) }
      if (this.page === 'records' && this.records && !this.records.rows) link.say({ type: 'records', job: this.records.job, board: this.records.board })
    }
    link.onTable = table => this.seated(table)
    link.onGone = () => {
      this.partner?.be(null); this.round = this.crowd = 0; this.carried.clear()
      // On their own again: a room of the same kind, that is run here.
      if (this.built) { this.letGoOfAll(); this.shift = null; this.open(this.challenge, this.seed) }
    }
    link.onState = told => this.become(told)
    link.onDid = told => this.hear(told)
    link.onThem = ({ id, pose }) => {
      if (id === this.me) return
      this.partner.see(pose)
      for (const [thing, at, turn] of pose.carries) this.carried.set(thing, { at: new Vector3(...at), turn: new Quaternion(...turn) })
    }
    link.onFiled = filed => { this.filing = { state: 'done', filed }; this.stale = true }
    link.onRecords = ({ job, board, rows, of, listed }) => { const now = this.records; if (now && now.job.job === job.job && now.board === board) { this.records = { job, board, rows, of, listed }; this.stale = true } }
  }
  private crowd = 0
  private seated(table: TableView) {
    this.prepare()
    const other = table.people.find(p => p.id !== table.you) ?? null
    this.partner.be(other)
    if (table.people.length > this.crowd && this.crowd) this.say(this.lines.next(CHOMP.joined)); else if (table.people.length < this.crowd) this.say(this.lines.next(CHOMP.left))
    this.crowd = table.people.length
    // On a page both would stand on the same spot: each takes a step to their own side, as far from the board as the other.
    if (other && !this.inHeadset && Math.hypot(this.eyes.x, this.eyes.z) < 0.2) {
      const [x, , z] = this.pop!.board.at, k = (table.people.find(p => p.id === table.you)!.kit ? 0.5 : -0.5) / Math.hypot(x, z)
      this.do_.step(z * k, -x * k)
    }
  }
  /** The room as the service has it: a new one, or this one after something was missed. */
  private become({ round, state }: Told<'state'>) {
    const { table } = this, job = table && jobOf(table)
    if (!table || !job || round !== table.round) return
    for (const h of Object.values(this.hands)) { h.held = null; h.near = null }
    const fresh = round !== this.round
    if (fresh) {
      if (job.room !== this.room) this.move(job.room)
      this.round = round; this.challenge = job.challenge; this.seed = table.seed
    }
    const shift = fresh ? new Shift(populate(job.room, job.challenge, table.space, table.seed), { mirror: true }) : this.shift!, waiting = fresh && this.page === 'crew' && table.people.length < 2
    shift.become(state); this.mine.clear()
    if (!fresh && shift.pop.sky) for (const [chart, who] of shift.found) this.night!.has(chart, table.people.find(p => p.id === who)?.kit ?? 0)
    if (!fresh) this.nooks?.set(shift.open)
    if (fresh) {
      const floor = this.page === 'floor'
      this.lay(shift)
      if (shift.pop.sky) for (const [chart, who] of shift.found) this.night!.has(chart, table.people.find(p => p.id === who)?.kit ?? 0)
      if (floor || waiting) this.show(floor ? 'floor' : 'crew'); else if (state.phase === 'running' || state.show > 0) this.show('manifest')
    } else { this.refused.clear(); this.gone = []; this.carried.clear(); for (const thing of shift.pop.things) this.touch(thing) }
    this.hold = state.paused; this.stale = true
    // It began while the line was down.
    if (state.phase === 'running' && (this.page === 'memo' || this.page === 'crew')) this.show('manifest')
    // Whatever the service has in a hand here is in none any more.
    for (const [id, who] of state.held) if (who === table.you) this.put(shift.pop.things[id]!)
  }
  /** Lets go of something that is in no hand here, where it is. */
  private put(thing: Thing) { const at: Vec3 = [...thing.at], { turn } = thing, none: Vec3 = [0, 0, 0]; this.act(thing.id, this.shift!.let(this.me, thing.id, at, turn, none, none, 0), { type: 'let', at, turn, push: none, spin: none, help: 0 }) }
  private hear({ round, ack, tally, did }: Told<'did'>) {
    const { shift } = this
    if (!shift?.mirror || round !== this.round) return
    // What a hand here has done since is newer than what is said about that thing, and its own throws are in the air already.
    const news = did.filter(h => !('id' in h) || (ack >= (this.mine.get(h.id) ?? 0) && !(h.kind === 'flew' && h.why === 'let' && h.who === this.me)))
    for (const h of news) shift.told(h)
    shift.reckon(tally)
    for (const h of news) this.happens(h)
  }
  /** Goes to a hunt somebody else has opened: at once, or as soon as there is a line. */
  join(table: string) {
    if (this.table || this.link.state !== 'on' || !this.inside || this.landing) { this.seek = table; this.link.again(); if (this.built) this.show('crew'); return }
    this.link.say({ type: 'join', table, space: this.space(), device: this.device })
  }
  /** Tells the other where this one's head and hands are. */
  private wave(dt: number) {
    if (!this.other || (this.toldIn -= dt) > 0) return
    this.toldIn = TOLD
    const { ahead } = this, head = Quaternion.RotationYawPitchRoll(Math.atan2(ahead.x, ahead.z), -Math.asin(Math.max(-1, Math.min(1, ahead.y))), 0), held = Object.values(this.hands).flatMap(h => h.held ?? [])
    const spot = (at: Vector3, q: Quaternion): Spot => [inRange(tuple(at)).map(n => Math.round(n * 1000) / 1000) as Vec3, [q.x, q.y, q.z, q.w].map(n => Math.round(n * 1e4) / 1e4) as Turn]
    const mouse = this.hands.mouse.held, pose: Pose = { head: spot(this.eyes, head), left: this.inHeadset ? this.gloves.left : null, right: this.inHeadset ? this.gloves.right : mouse ? spot(v3(mouse.thing.at), head) : null, carries: held.map(({ thing }) => { const [at, turn] = spot(v3(thing.at), new Quaternion(...thing.turn)); return [thing.id, at, turn] }) }
    this.link.say({ type: 'me', pose })
  }
  /** Each has half of the lines, when they want it so and there is more than one. */
  private get halves() { return this.table?.lists === 'each' && this.table.people.length > 1 && (this.pop?.orders.length ?? 0) > 1 }
  private row(c: HuntRoom['challenges'][number]): Row { const best = this.saved.best[this.key(c.id)]; return { id: c.id, name: c.name, line: c.line, classification: c.classification, medal: best?.medal ?? null, best: best?.seconds ?? null, window: c.window } }
  private orders(): OrderView[] {
    const { pop, run } = this
    if (!pop || pop.sky) return []
    return pop.orders.map((o, i) => {
      const item = this.items.get(o.item)!, tint = Math.max(0, item.tints?.findIndex(t => t.name === o.tint) ?? 0), mark = (t: Thing) => this.table?.people.find(p => p.id === this.shift!.found.get(t.id))?.kit ?? 0, got = pop.things.filter(t => t.order === i && run?.found.has(String(t.id))), asked = o.want?.traits
      // Whatever is not asked for is drawn as plain as can be, and said to be any.
      const open = item.traits && o.want ? [...(o.tint || !item.tints ? [] : ['color']), ...item.traits.flatMap(t => asked?.[t.id] || !t.any ? [] : [t.any])] : []
      // A riddle is one until the first of them has been handed in; a list of whatever does not belong shows what the last one was.
      if (o.clue !== null) {
        const first = got.at(-1), it = first ? this.items.get(first.item)! : item, solved = !!first && !!o.want
        return { item: it, tint: first && !solved ? first.tint : o.tint ? tint : -1, traits: solved ? it.traits?.map(t => Math.max(0, t.options.findIndex(x => x.id === asked?.[t.id]))) ?? [] : first?.traits ?? [], name: o.want && !solved ? '' : o.name, note: solved && open.length ? 'Any ' + open.join(', any ') : o.want ? '' : o.clue, clue: first ? null : o.clue, count: o.count, found: got.length, by: got.map(mark) }
      }
      return { clue: null, item, tint: o.tint || !o.want ? tint : -1, traits: item.traits?.map(t => Math.max(0, t.options.findIndex(x => x.id === asked?.[t.id]))) ?? [], name: o.want ? o.name : lower(o.name).replace(/^./, c => c.toUpperCase()), note: open.length ? 'Any ' + open.join(', any ') : '', count: o.count, found: got.length, by: got.map(mark) }
    }).filter((_, i) => !this.halves || i % 2 === this.table!.people.find(p => p.id === this.me)!.kit)
  }
  private charts(): ChartView[] {
    const { pop, shift } = this
    return pop?.sky ? this.asked().map(i => { const { figure, marks } = pop.sky!.charts[i]!, who = shift!.found.get(i); return { figure: figureOf(figure), marks, found: who !== undefined, by: this.table?.people.find(p => p.id === who)?.kit ?? 0 } }) : []
  }
  private view(): BoardView {
    const { settings, pop, run } = this, space = pop!.space
    const base = { sky: !!(this.page === 'records' && this.records ? jobOf(this.records.job)!.challenge.sky : pop!.sky), charts: this.charts(), turned: this.night?.turned ?? false, cleared: this.room.words.cleared, partner: this.other ? this.other.name + (this.other.here ? '' : ' (away)') : null, settings, floor: !this.inHeadset ? '' : space.stance === 'walk' ? space.size + ' x ' + space.size + ' m, walking' : space.stance === 'sit' ? 'sitting' : 'standing still', leave: this.leaveLabel }
    if (this.page === 'bureau') return { ...base, page: 'bureau', name: this.room.name, sites: ROOMS.map(({ id, name }) => ({ id, name, on: id === this.room.id })), rows: this.room.challenges.map(c => this.row(c)) }
    if (this.page === 'floor') { const ground = this.player?.ground(), most = ground ? sizeWithin(squareIn(ground)?.size ?? 0) ?? 0 : SIZES[2]; return { ...base, page: 'floor', sizes: SIZES.map(size => ({ size, fits: !this.inHeadset || size <= most })), headset: this.inHeadset } }
    if (this.page === 'report' && this.report) return { ...this.report, ...base, filed: this.filedSays() }
    if (this.page === 'crew') return { ...base, page: 'crew', name: this.challenge.name, hitch: this.hitch(), people: this.table?.people.map(p => ({ name: p.name, kit: p.kit, you: p.id === this.me, here: p.here })) ?? null, lists: this.table?.lists ?? 'one', splits: pop!.orders.length > 1, tables: this.link.tables.map(t => ({ id: t.id, host: t.host, job: jobOf(t)!.challenge.name, full: t.full })) }
    if (this.page === 'records' && this.records) { const { job, board, rows, of, listed } = this.records, found = jobOf(job)!; return { ...base, page: 'records', name: found.room.name + '. ' + found.challenge.name, board, rows, of, listed, hitch: rows ? null : this.hitch(true)?.text ?? null, plays: this.run?.phase !== 'running' } }
    if (this.page === 'manifest') return { ...base, page: 'manifest', show: this.shift!.show > 0 ? this.saved.seen ? 'skip' : 'wait' : null, row: this.row(this.challenge), orders: this.orders(), wrong: run!.wrong, chances: run!.chances, gone: run!.cleared, paused: this.hold }
    return { ...base, page: 'memo', row: this.row(this.challenge), ...briefing(pop!), orders: this.orders(), mistakes: this.challenge.mistakes }
  }

  /** Why there is nobody to hunt with, in words. */
  private hitch(records = false): { text: string; again: boolean } | null {
    const { state, refusal } = this.link, what = records ? 'The records are kept in your Holodeck room. ' : 'For two you both need to be in the same Holodeck room. '
    if (state === 'out') return { text: what + 'Sign in and join it on the page. This job will wait.', again: false }
    if (state === 'refused') return { text: 'The room does not know you just now. Join it again on the page.', again: true }
    if (state === 'old') return { text: 'Holodeck has been updated since this page was opened. Load it again.', again: false }
    if (state !== 'on') return { text: this.seek ? 'On the way to your colleague.' : 'Calling the room. It is on hold. We know the tune.', again: false }
    if (records) return null
    return refusal === 'gone' ? { text: 'That hunt is over. They left a note. It says "Thursday".', again: false } : refusal === 'full' ? { text: 'There are two of them already. Any more and it is a meeting.', again: false } : refusal === 'busy' ? { text: 'Too many hunts are going on. Try again when somebody has finished.', again: false } : null
  }
  private filedSays(): string {
    const { state, filed } = this.filing, report = this.report!
    if (report.points === null) return ''
    if (report.outcome === 'left' || report.outcome === 'struck-out' || !report.found) return 'Only finished hunts, and time running out on you, go on file.'
    if (state === 'sent') return 'Being filed.'
    if (state === 'no') return this.link.state === 'on' ? 'Not on file: it began before the room was joined.' : 'Not on file: join your Holodeck room to be on the records.'
    return filed ? (filed.best ? '' : 'Not your best. ') + nth(filed.rank) + ' of ' + filed.of + ' on the ' + BOARD_NAMES[filed.board] + ' board' + (filed.best ? ', and your best yet.' : '.') : 'Not on file.'
  }

  // ---- Coming, going and standing in the right place

  /** The player is set down in the middle of the location. `label`: where leaving goes. */
  enter(where: HuntId | undefined, label = 'Back to the hub', quick = false) {
    const room = ROOMS.find(r => r.id === where) ?? this.room
    this.setFullDome(false)
    this.leaveLabel = label; this.quick = quick; if (!this.built) this.room = room; this.prepare(); if (this.room !== room) this.move(room); this.stale = true
  }
  private quick = false
  private domeOnly = false
  setFullDome(on: boolean) {
    this.domeOnly = on && this.room.id === 'stars'
    this.scenery?.fullDome(this.domeOnly)
    this.canvas.dataset.huntDome = this.domeOnly ? 'full' : 'landscape'
  }
  /** What has been won here so far, for whoever hangs it on a wall. */
  won(where: HuntId) { return { jobs: ROOMS.find(r => r.id === where)!.challenges.map(c => { const best = this.saved.best[where + '/' + c.id]; return { name: c.name, medal: best?.medal ?? null, seconds: best?.seconds ?? null } }) } }
  /** A headset has been put on or taken off, or its own boundary has come in. */
  wear(on: boolean) {
    if (this.inHeadset === on) return
    this.inHeadset = on
    this.letGoOfAll()
    if (this.inside) this.landing = on ? 5 : 1
  }
  private arrive() {
    if (this.inHeadset) this.centre(true)
    if (this.table) { this.link.say({ type: 'floor', space: this.space(), device: this.device }); if (this.inHeadset && !this.player?.ground() && !this.saved.settings.fit) this.show('floor'); return }
    this.open(this.challenge)
    if (this.seek) { this.quick = false; if (this.inHeadset && !this.player?.ground() && !this.saved.settings.fit) this.show('floor'); else this.show('crew'); if (this.link.state === 'on') this.link.onUp(); return }
    // Without a boundary to go by, somebody has to say where the middle is, once.
    if (this.inHeadset && !this.player?.ground() && !this.saved.settings.fit) this.show('floor')
    else if (this.quick) this.start()
    this.quick = false
  }
  /** Lays the location over the real floor: over the largest square in the headset's boundary, or with its middle where they stand. */
  private centre(measure: boolean) {
    const { player } = this
    if (!player || !this.inHeadset) return
    const look = Math.atan2(this.ahead.x, this.ahead.z), ground = player.ground(), o = tuple(this.origin)
    if (measure && this.settings.stance === 'walk' && ground) {
      const square = squareIn(ground)
      if (square) {
        const fits = sizeWithin(square.size)!
        if (!this.saved.settings.fit || this.settings.size > fits) this.settings.size = fits
        player.move(-facing(square, look), [square.x, 0, square.z], [o[0] - square.x, 0, o[2] - square.z])
        return
      }
      // Too small to walk in: everything comes to them instead.
      if (!this.saved.settings.fit) this.settings.stance = 'stand'
    }
    const x = this.eyes.x + o[0], z = this.eyes.z + o[2]
    player.move(-look, [x, 0, z], [o[0] - x, 0, o[2] - z])
  }
  /** The headset's own floor has moved under it. */
  recentred() { if (this.inside && this.inHeadset) { this.letGoOfAll(); this.centre(true); if (this.run?.phase === 'running' && !this.table) this.hold = true; this.stale = true } }
  /** Keeps eyes on a page inside the square. */
  keepIn(position: Vector3) {
    const most = clearHalf(playSpace({ size: 2 })) + 0.12
    position.x = this.origin.x + Math.max(-most, Math.min(most, position.x - this.origin.x)); position.z = this.origin.z + Math.max(-most, Math.min(most, position.z - this.origin.z)); position.y = EYES
  }

  // ---- Hands

  private buzz(strength: number) { if (this.inHeadset) for (const side of ['left', 'right'] as const) this.do_.haptic(side, strength) }
  private touch(thing: Thing) { this.moved.add(thing) }
  private letGoOfAll() { for (const h of Object.values(this.hands)) { if (h.held) this.release(h, Vector3.Zero(), 0); h.near = null } }
  /** `reach`: with a hand, which can also take it from a colleague. */
  private free(thing: Thing, reach = false) { const holder = this.shift!.held.get(thing.id); return this.shift!.free(thing, reach && holder !== this.me ? holder : undefined) }
  /** Something is about to leave its column: what lies on it comes down, and what lay under it is drawn as well as anything. */
  private lifted(thing: Thing) {
    const heap = this.pop!.heaps.get(thing.zone)
    if (heap && thing.cell >= 0) for (const other of this.pop!.things) if (other !== thing && other.cell === thing.cell && other.zone === thing.zone) {
      this.touch(other)
      if (other.layer > thing.layer) { const a = other.at, b = heap.spot(other.cell, other.layer - 1); this.slip.set(other.id, new Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2])) }
    }
  }
  /** The thing nearest a palm, by its whole length and not its middle. Cover gives way to what it covers. */
  private nearest(at: Vector3, most: number): Thing | null {
    let best: Thing | null = null, least = most
    for (const thing of this.pop?.things ?? []) {
      const [x, y, z] = thing.at
      if (Math.abs(x - at.x) + Math.abs(y - at.y) + Math.abs(z - at.z) > 1.1 || !this.free(thing, true)) continue
      const item = this.items.get(thing.item)!, [a, b] = ends(item, thing), d = alongTo(at, a, b) - roundOf(item, thing) + (item.cover ? 0.035 : 0)
      if (d < least) { least = d; best = thing }
    }
    return best
  }
  /** The thing a ray points at most nearly. */
  private aimed(origin: Vector3, ahead: Vector3, loose = 0.035): Thing | null {
    let best: Thing | null = null, least = Infinity
    for (const thing of this.pop?.things ?? []) {
      const x = thing.at[0] - origin.x, y = thing.at[1] - origin.y, z = thing.at[2] - origin.z, along = x * ahead.x + y * ahead.y + z * ahead.z
      // Most of a pile is nowhere near the ray, and costs no more than this.
      if (along < 0.1 || along > 5 || along >= least || x * x + y * y + z * z - along * along > 0.5 || !this.free(thing)) continue
      const item = this.items.get(thing.item)!, [a, b] = ends(item, thing), off = alongTo(origin.add(ahead.scale(along)), a, b) - roundOf(item, thing)
      const score = off > loose + along * 0.012 ? Infinity : along + Math.max(0, off) * 9
      if (score < least) { least = score; best = thing }
    }
    return best
  }
  /** The drawer, lid or curtain a ray falls on, unless it comes to a thing first. */
  private front(origin: Vector3, ahead: Vector3, thing: Thing | null): number | null {
    const on = this.nooks?.aimed(origin, ahead)
    return on && (!thing || on.far < Vector3.Dot(v3(thing.at).subtractInPlace(origin), ahead) - 0.01) ? on.id : null
  }
  private pull(id: number) {
    if (!this.shift?.pull(this.me, id)) return
    if (this.table) this.link.say({ type: 'pull', round: this.round, n: ++this.deeds, id }); else this.catchUp()
  }
  /** Where on the board a ray lands, in its own pixels. */
  private boardAt(origin: Vector3, ahead: Vector3, most = 6): { x: number; y: number; far: number } | null {
    const inverse = this.board.computeWorldMatrix(true).clone().invert(), o = Vector3.TransformCoordinates(origin.add(this.origin), inverse), d = Vector3.TransformNormal(ahead, inverse)
    if (d.z < 0.01) return null
    const far = -o.z / d.z, high = BOARD.wide * BOARD.height / BOARD.width, x = (o.x + d.x * far) / BOARD.wide + 0.5, y = 0.5 - (o.y + d.y * far) / high
    return far > -0.02 && far < most && x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x: x * BOARD.width, y: y * BOARD.height, far } : null
  }
  /** Whether a ray would hit CHOMP. */
  private atChomp(origin: Vector3, ahead: Vector3) {
    const [x, y, z] = this.pop!.mouth.at
    for (const [up, r] of [[0.05, 0.42], [0.6, 0.3], [-0.5, 0.36]] as const) { const to = new Vector3(x, y + up, z).subtractInPlace(origin), along = Vector3.Dot(to, ahead); if (along > 0 && to.subtract(ahead.scale(along)).length() < r) return true }
    return false
  }
  /** With a colleague, or on the clock: no time to be asked to anything else. */
  get takesPart() { return this.inside && (!!this.table || this.inPlay) }
  /** The clock runs, or is only held. */
  get inPlay() { return this.run?.phase === 'running' }
  private get playing() { return !!this.run && this.run.phase !== 'over' && !this.hold && (this.page === 'memo' || this.page === 'manifest') }
  /** Whether stars can be joined up just now. */
  private get stargazing() { return !!this.pop?.sky && !!this.run?.live && !this.hold && this.page === 'manifest' }
  /** Whether a ray comes to something here before it gets to the sky. */
  private blocked(origin: Vector3, ahead: Vector3) { const down = ahead.y < -0.02 ? -origin.y / ahead.y : Infinity, x = origin.x + ahead.x * down, z = origin.z + ahead.z * down; return Number.isFinite(down) && (this.pop!.challenge.sky!.view === 'open' || Math.hypot(x, z) < 1) || !!this.boardAt(origin, ahead) || this.atChomp(origin, ahead) }

  /** Whether somebody here gets at things with a ray. */
  private get rays() { return this.inHeadset && !walks(this.space(), this.pop!.space) }
  private take(h: Hand, thing: Thing, by: Held['by'], at: Vector3, turn: Quaternion, coming = 0) {
    const { shift } = this, item = this.items.get(thing.item)!, how = coming ? 'point' as const : 'reach' as const
    if (!shift || !this.act(thing.id, shift.take(this.me, thing.id, how), { type: 'take', how })) return
    this.slip.delete(thing.id); this.carried.delete(thing.id)
    const inverse = turn.invert(), own = new Quaternion(...thing.turn), off = v3(thing.at).subtract(at).applyRotationQuaternion(inverse)
    // What is fetched ends up in the palm, across it; what is grabbed stays as it was grabbed.
    h.held = { thing, by, off: coming ? new Vector3(0, 0, 0.05) : off, turn: inverse.multiply(own), since: 0, first: turn.clone(), read: false, coming }
    if (coming) this.slip.set(thing.id, v3(thing.at).subtract(at))
    h.near = null; h.trail = []; this.touch(thing)
    if (!item.cover) this.learned('grab')
    this.voice(thing, 0.6); this.sound.grab()
  }
  private release(h: Hand, push: Vector3, help: number, spin = Vector3.Zero()) {
    const { held } = h, { shift } = this
    h.held = null
    if (!held || !shift) return
    const { thing } = held, at: Vec3 = [...thing.at], way = inRange(tuple(push), 30), turns = inRange(tuple(spin), 30)
    this.slip.delete(thing.id); this.touch(thing)
    this.act(thing.id, shift.let(this.me, thing.id, at, thing.turn, way, turns, help), { type: 'let', at, turn: thing.turn, push: way, spin: turns, help })
    if (this.table && push.length() > 1.4) this.sound.whoosh()
  }
  /** How a hand was moving as it let go: the fastest it went for a twentieth of a second just before, since fingers open a little after the throw. */
  private swing(h: Hand): { push: Vector3; spin: Vector3 } {
    let push = Vector3.Zero(), spin = Vector3.Zero(), most = 0
    for (let i = 0; i < h.trail.length; i++) {
      const a = h.trail[i]!, b = h.trail.find((x, k) => k > i && x.t - a.t >= 0.045)
      if (!b) break
      const dt = b.t - a.t, way = b.at.subtract(a.at).scaleInPlace(1.25 / dt), fast = way.length()
      if (fast <= most) continue
      most = fast; push = way
      const turn = b.turn.multiply(a.turn.invert()), angle = 2 * Math.acos(Math.min(1, Math.abs(turn.w))), about = new Vector3(turn.x, turn.y, turn.z).scaleInPlace(Math.sign(turn.w) || 1)
      spin = about.length() > 1e-4 ? about.normalize().scaleInPlace(Math.min(14, angle / dt)) : Vector3.Zero()
    }
    return { push, spin }
  }
  /** Moves what a hand holds along with it, shows its label, and offers it to CHOMP. */
  private carry(h: Hand, at: Vector3, turn: Quaternion, dt: number) {
    const held = h.held!, { thing } = held
    held.since += dt; held.coming = Math.max(0, held.coming - dt)
    const p = at.add(held.off.applyRotationQuaternion(turn)), q = turn.multiply(held.turn)
    thing.at = inRange(tuple(p)); thing.turn = [q.x, q.y, q.z, q.w]; this.touch(thing)
    const mouth = this.pop!.mouth.at, item = this.items.get(thing.item)!, [a, b] = ends(item, thing)
    // Close enough to its teeth is given, whether or not a hand has let go.
    if (held.since > 0.15 && alongTo(v3(mouth), a, b) < 0.13 + roundOf(item, thing) * 0.5) { h.held = null; this.slip.delete(thing.id); this.touch(thing); this.act(thing.id, this.shift!.feed(this.me, thing.id), { type: 'feed' }); return true }
    return false
  }
  private readCard(held: Held | null) {
    const item = held ? this.items.get(held.thing.item)! : null, label = held && item ? item.labels ? item.labels[(held.thing.id * 7 + this.seed) % item.labels.length] : item.label : undefined
    if (!held || !item || !label) { if (this.cardOf >= 0) { this.cardOf = -1; this.card.setEnabled(false) } return }
    if (this.cardOf !== held.thing.id) { this.cardOf = held.thing.id; paintCard(this.ctx(this.cardPaint), this.titleOf(held.thing, item), label); this.cardPaint.update(); this.card.setEnabled(true); this.canvas.dataset.huntCard = label; held.read = true; this.learned('inspect') }
    const up = v3(held.thing.at), to = this.eyes.subtract(up), flat_ = Math.hypot(to.x, to.z) || 1
    this.card.position.set(up.x + to.x / flat_ * 0.06, up.y + (this.inHeadset ? 0.17 + Math.min(0.14, item.long * held.thing.scale * 0.5) : 0.13), up.z + to.z / flat_ * 0.06)
    this.card.rotation.set(Math.atan2(-to.y + 0.2, flat_) * 0.6, Math.atan2(-to.x, -to.z), 0)
  }

  /** A headset's hands, once a frame. Positions are the world's. `stick` turns whoever does not turn themselves. */
  headset(hands: readonly HuntHand[], stick: number, dt: number, tip = 0) {
    if (!this.inside || !this.pop) return
    let hot: string | null = null, read: Held | null = null
    for (const side of ['left', 'right'] as const) {
      const h = this.hands[side], now = hands.find(x => x.side === side)
      // A controller that lies somewhere else is not a hand to show.
      this.gloves[side] = now && Vector3.Distance(now.at.subtract(this.origin), this.eyes) < 2 ? [tuple(now.at.subtract(this.origin)).map(n => Math.round(n * 1000) / 1000) as Vec3, [now.turn.x, now.turn.y, now.turn.z, now.turn.w].map(n => Math.round(n * 1e4) / 1e4) as Turn] : null
      if (!now) { if (h.held) this.release(h, Vector3.Zero(), 0); h.near = h.at = null; h.grip = h.trigger = false; this.sky?.point(side, null, true); this.sky?.hold(side, false, Quaternion.Identity()); continue }
      if (this.pop.sky) this.palms[side] = { at: now.at.subtract(this.origin), turn: now.turn }
      const at = now.at.subtract(this.origin), origin = now.origin.subtract(this.origin), tip = now.tip.subtract(this.origin), grip = now.grip && !now.busy, trigger = now.trigger && !now.busy
      const squeezed = grip && !h.grip, pulled = trigger && !h.trigger, let_ = !trigger && h.trigger
      h.grip = grip; h.trigger = trigger
      h.trail.push({ at: at.clone(), turn: now.turn.clone(), t: this.time }); while (h.trail.length > 3 && this.time - h.trail[0]!.t > 0.15) h.trail.shift()
      if (h.held) {
        const open = h.held.by === 'grip' ? !grip : !trigger
        if (this.carry(h, at, now.turn, dt)) { h.sorry = 2.5; this.do_.haptic(side, 0.8); continue }
        if (open) { const { push, spin } = this.swing(h); this.release(h, push, FLIGHT.helped * (this.rays ? 1.2 : 1), spin); h.trail = []; continue }
        if (h.held.by === 'grip' && pulled && this.items.get(h.held.thing.item)!.sound === 'squeak') { this.squeak(h.held.thing, 1); this.do_.haptic(side, 0.7) }
        // Turned over, or held up to be read.
        const held = h.held, angle = 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(now.turn, held.first)))), close = Vector3.Distance(v3(held.thing.at), this.eyes)
        if (held.read || angle > 1.05 || (held.since > 0.9 && close < 0.42)) read = held
        continue
      }
      // The board: with a ray from anywhere, or a finger on it.
      const land = now.busy ? null : this.boardAt(origin, now.ahead), id = land ? under(this.buttons, land.x, land.y) : null, poke = now.busy ? null : this.boardAt(tip, now.ahead, 0.03), poked = poke ? under(this.buttons, poke.x, poke.y) : null
      if (id) hot = id
      if (poked && !h.poked) { h.poked = true; this.do_.haptic(side, 0.5); this.press(poked); continue }
      if (!poke) h.poked = false
      if (id && pulled) { this.do_.haptic(side, 0.4); this.press(id); continue }
      if (this.sky) { this.gaze_(side, now, origin, { on: !now.busy && !id, squeezed, pulled, let_, grip }); continue }
      if (!this.playing || now.busy) { h.near = h.at = null; continue }
      const was = h.near, was_ = h.at, palm = this.nearest(at, REACH), edge = palm ? null : this.nooks?.nearest(at, REACH) ?? null
      h.near = palm ?? (this.rays && !id && !edge ? this.aimed(origin, now.ahead) : null); h.at = edge?.id ?? null
      // Whoever fetches things with a ray opens things with it too.
      if (this.rays && !id && !palm && !edge) { h.at = this.front(origin, now.ahead, h.near); if (h.at !== null) h.near = null }
      if (h.at !== null && h.at !== was_) this.do_.haptic(side, 0.12)
      if ((squeezed || pulled) && h.at !== null) { this.pull(h.at); this.do_.haptic(side, 0.5); continue }
      if (h.near && h.near !== was) this.do_.haptic(side, 0.12)
      const mouth = v3(this.pop.mouth.at), inMouth = Vector3.Distance(at, mouth) < 0.17
      h.sorry = Math.max(0, h.sorry - dt)
      if (inMouth && !h.sorry) { h.sorry = 6; this.chomp.feel('shut'); this.say(this.lines.next(CHOMP.hand)); this.sound.chomp(); this.do_.haptic(side, 1) }
      if ((squeezed || pulled) && h.near) { const far = Vector3.Distance(v3(h.near.at), at) > 0.3; this.take(h, h.near, squeezed ? 'grip' : 'trigger', at, now.turn, far ? 0.18 : 0); this.do_.haptic(side, 0.6) }
      else if ((squeezed || pulled) && Vector3.Distance(at, mouth) < 0.7 && !h.sorry) { h.sorry = 5; this.say(this.lines.next(CHOMP.empty)) }
    }
    this.readCard(read); this.warm(hot)
    // A turn of the stick, for somebody who stays put.
    if (this.sky) {
      // The sky goes round, and over, and whoever looks at it stays where they are.
      if (this.stargazing && !this.snapped && Math.max(Math.abs(stick), Math.abs(tip)) > 0.7) { this.snapped = true; const round = Math.abs(stick) >= Math.abs(tip); this.sky.spin(round ? -Math.sign(stick) * Math.PI / 6 : 0, round ? 0 : -Math.sign(tip) * Math.PI / 6, this.ahead); this.sound.whoosh(); this.stale = true; this.learned('turn') }
      if (Math.max(Math.abs(stick), Math.abs(tip)) < 0.35) this.snapped = false
    } else if (this.settings.stance !== 'walk' && this.player) {
      if (Math.abs(stick) > 0.7 && !this.snapped) { this.snapped = true; const a = Math.sign(stick) * Math.PI / 6; this.player.move(a, tuple(this.eyes.add(this.origin)), [0, 0, 0]) }
      if (Math.abs(stick) < 0.35) this.snapped = false
    }
  }
  /** One hand of a headset at the sky. The one that last pointed draws and turns; the other has the chart, and squeezing that one brings the next. */
  private gaze_(side: HuntSide, now: HuntHand, origin: Vector3, { on, squeezed, pulled, let_, grip }: { on: boolean; squeezed: boolean; pulled: boolean; let_: boolean; grip: boolean }) {
    const night = this.sky!, live = this.stargazing
    if (live && pulled && on && night.drawing !== side) { night.drawing = side; night.drop() }
    const draws = night.drawing === side
    night.point(side, live && draws ? now.ahead : null, !on || this.blocked(origin, now.ahead))
    if (!live) { night.hold(side, false, now.turn); return }
    if (!draws) { if (squeezed) { night.next(); this.sound.ting(3); this.do_.haptic(side, 0.4); this.learned('next') } return }
    const held = night.held === side; if (grip && (held || squeezed)) { night.hold(side, true, now.turn); if (!held) this.do_.haptic(side, 0.4) } else if (held) { night.hold(side, false, now.turn); this.stale = true; if (night.turned) this.learned('turn') }
    if (pulled) { night.press(side); if (night.from(side) >= 0) this.learned('pick') } else if (let_) night.release(side)
  }
  /** Where the chart is: in the hand that does not draw, or in the corner of a page. */
  private readonly palms: Partial<Record<HuntSide, { at: Vector3; turn: Quaternion }>> = {}
  private hangChart() {
    const night = this.sky
    if (!night || !this.stargazing) { this.night?.hang(null, this.eyes, this.eyes); return }
    if (this.inHeadset) {
      const palm = this.palms[night.drawing === 'right' ? 'left' : 'right']
      if (!palm) { const flat = new Vector3(this.ahead.x, 0, this.ahead.z).normalize(); night.hang(new Vector3(this.eyes.x - flat.x * -0.42 - flat.z * 0.3, this.eyes.y - 0.36, this.eyes.z + flat.z * 0.42 + flat.x * 0.3), this.eyes, Vector3.UpReadOnly as Vector3); return }
      // Upright on the hand, and leaning when the hand leans.
      const up = (Vector3.UpReadOnly as Vector3).applyRotationQuaternion(palm.turn), at = palm.at.add(new Vector3(0, 0.2, 0)); night.hang(at, this.eyes, up.y > -0.2 && Math.abs(Vector3.Dot(up, at.subtract(this.eyes).normalize())) < 0.9 ? up : Vector3.UpReadOnly as Vector3)
      return
    }
    const engine = this.scene.getEngine(), camera = this.scene.activeCamera, wide = camera ? engine.getAspectRatio(camera) : 1.6, far = 0.62, tall = Math.tan((camera?.fov ?? 1.15) / 2) * far, right = Vector3.Cross(Vector3.UpReadOnly as Vector3, this.ahead).normalize(), up = Vector3.Cross(this.ahead, right), scale = Math.min(1, tall * wide * 0.92 / CHART.wide), w = CHART.wide * scale / 2, h = w * CHART.height / CHART.width
    night.hang(this.eyes.add(this.ahead.scale(far)).addInPlace(right.scale(-(tall * wide - w - 0.012))).addInPlace(up.scale(-(tall - h - 0.012))), this.eyes.add(right.scale(-(tall * wide - w - 0.012))).addInPlace(up.scale(-(tall - h - 0.012))), up, scale)
  }
  private warm(hot: string | null) { if (hot !== this.hot) { this.hot = hot; this.stale = true } }

  private turning = false
  /** Which way a mouse points at the board or a thing. */
  private past: Vector3 | null = null
  /** A page's mouse, once a frame: `ray` where it points, `turn` while a thing is looked at more closely. */
  pointer(ray: Ray | null, turning: boolean, dt: number) {
    if (!this.inside || !this.pop || this.inHeadset) return
    const h = this.hands.mouse, origin = ray ? ray.origin.subtract(this.origin) : this.eyes, ahead = ray?.direction ?? this.ahead
    const land = ray ? this.boardAt(origin, ahead) : null, hot = land ? under(this.buttons, land.x, land.y) : null
    this.warm(hot)
    if (this.sky) {
      const night = this.sky, live = this.stargazing, card = live && night.onCard(origin, ahead)
      night.point('mouse', live && ray ? ahead : null, card || this.blocked(origin, ahead)); this.past = land || night.near('mouse') >= 0 ? ahead : null
      if (turning && !this.turning && live) { night.next(); this.sound.ting(3); this.learned('next') }
      this.turning = turning; this.canvas.style.cursor = hot || card || night.near('mouse') >= 0 ? 'pointer' : ''
      return
    }
    h.near = ray && !land && this.playing && !h.held ? this.aimed(origin, ahead, 0.012) : null
    h.at = ray && !land && this.playing && !this.atChomp(origin, ahead) ? this.front(origin, ahead, h.held ? this.aimed(origin, ahead, 0.012) : h.near) : null; if (h.at !== null) h.near = null
    this.past = land || h.near || h.at !== null ? ahead : null
    let read: Held | null = null
    if (h.held) {
      const right = Vector3.Cross(Vector3.UpReadOnly as Vector3, this.ahead).normalize(), held = h.held, item = this.items.get(held.thing.item)!, long = item.long * held.thing.scale
      const at = this.eyes.add(this.ahead.scale(turning ? 0.5 : 0.62 + long * 0.35)).addInPlace(right.scale(turning ? 0 : 0.26)); at.y -= turning ? 0.06 : 0.2
      const q = Quaternion.RotationYawPitchRoll(Math.atan2(this.ahead.x, this.ahead.z) + (turning ? this.time * 1.6 : 0.5), turning ? 0 : 0.25, long > 0.2 ? 0.9 : 0.15)
      held.off = Vector3.Zero(); held.turn = Quaternion.Identity()
      this.carry(h, at, q, dt)
      if (turning) { read = held; if (!this.turning && item.sound === 'squeak') this.squeak(held.thing, 1) }
    }
    this.turning = turning; this.readCard(read)
    this.canvas.style.cursor = hot || h.near || h.at !== null || (h.held && ray && this.atChomp(origin, ahead)) ? 'pointer' : ''
  }
  /** A click on the page. */
  tap(ray: Ray) {
    if (!this.inside || !this.pop || this.inHeadset) return
    const h = this.hands.mouse, origin = ray.origin.subtract(this.origin), ahead = ray.direction, land = this.boardAt(origin, ahead), id = land ? under(this.buttons, land.x, land.y) : null
    if (id) { this.press(id); return }
    if (this.sky) {
      const night = this.sky
      if (this.stargazing && night.onCard(origin, ahead)) { night.next(); this.sound.ting(3); this.learned('next'); return }
      if (this.playing && this.atChomp(origin, ahead)) { this.say(this.lines.next(CHOMP.hand)); this.chomp.feel('shut'); return }
      if (this.stargazing) { night.point('mouse', ahead, this.blocked(origin, ahead)); night.press('mouse'); if (night.from('mouse') >= 0) this.learned('pick') }
      return
    }
    if (!this.playing) return
    if (h.held) {
      const mouth = this.pop.mouth.at, from = h.held.thing.at
      if (this.atChomp(origin, ahead)) { this.release(h, v3(lob(from, mouth, 0.42)), FLIGHT.helped, new Vector3(3, 2, 1)); return }
      const other = this.aimed(origin, ahead, 0.012), front = this.front(origin, ahead, other)
      // A drawer can be opened with the other hand.
      if (front !== null) { this.pull(front); return }
      if (this.pop.racks.length) { this.putBack(h); if (other) this.grabbed(h, other); return }
      // In the bath, what is not wanted goes back in the water.
      if (this.items.get(h.held.thing.item)!.floats) { this.overboard(h); if (other) this.grabbed(h, other); return }
      if (!other) { this.release(h, ahead.scale(3.6).addInPlaceFromFloats(0, 1.2, 0), 0.3, new Vector3(4, 1, 2)); return }
      this.release(h, new Vector3(-this.ahead.x * 0.3, 0.6, -this.ahead.z * 0.3), 0)
      this.grabbed(h, other); return
    }
    const thing = this.aimed(origin, ahead, 0.012), front = this.atChomp(origin, ahead) ? null : this.front(origin, ahead, thing)
    if (front !== null) this.pull(front)
    else if (thing) this.grabbed(h, thing)
    else if (this.atChomp(origin, ahead)) { this.say(this.lines.next(h.sorry > 0 ? CHOMP.empty : CHOMP.hand)); this.chomp.feel('shut') }
  }
  /** On shelves, what a mouse lets go of goes back to where it was. */
  private putBack(h: Hand) {
    const { thing } = h.held!, at: Vec3 = [...thing.at]; h.held = null; this.slip.delete(thing.id); this.touch(thing)
    this.act(thing.id, this.shift!.home(this.me, thing.id, at, thing.turn), { type: 'home', at, turn: thing.turn })
  }
  private overboard(h: Hand) {
    const { thing } = h.held!, at: Vec3 = [...thing.at]; h.held = null; this.slip.delete(thing.id); this.touch(thing)
    if (this.act(thing.id, this.shift!.overboard(this.me, thing.id, at, thing.turn), { type: 'over', at, turn: thing.turn })) this.sound.whoosh()
  }
  private grabbed(h: Hand, thing: Thing) {
    // With a mouse, hay is only ever in the way: it is flung aside at once.
    if (this.items.get(thing.item)!.cover) { if (this.act(thing.id, this.shift!.fling(thing.id), { type: 'fling' })) this.sound.thing('rustle'); return }
    this.take(h, thing, 'mouse', this.eyes.clone(), Quaternion.Identity(), 0.16)
  }

  // ---- Every frame

  /** `eyes` and `ahead` are the player's, in the world. */
  update(inside: boolean, eyes: Vector3 | undefined, ahead: Vector3 | undefined, dt: number, awake = true) {
    if (inside !== this.inside) {
      this.inside = inside; this.link.want(inside)
      if (inside) this.prepare(); else if (this.built) this.letGoOfAll()
      this.root.setEnabled(inside); if (!inside && this.built) this.quiet(); this.canvas.dataset.hunt = inside ? 'in' : 'out'; if (!inside) this.canvas.style.cursor = ''
      // On a page the job is all round: a wider look than the rest of the Holodeck's.
      const camera = this.scene.activeCamera
      if (inside && camera && !this.inHeadset) { this.looked = { camera, fov: camera.fov }; camera.fov = 1.15 } else if (this.looked) { this.looked.camera.fov = this.looked.fov; this.looked = null }
      if (eyes && ahead) { eyes.subtractToRef(this.origin, this.eyes); this.ahead.copyFrom(ahead) }
      // The headset's own floor is only known where it has been set down once it has stood there for a moment.
      this.landing = inside ? this.inHeadset ? 5 : 1 : 0
    }
    if (this.landing > 0) { this.tall = 0; if (--this.landing === 0) { this.tall = this.eyes.y; this.arrive() } }
    else if (inside && eyes) this.tall = Math.max(eyes.y - this.origin.y, this.tall - Math.min(0.1, dt) * 0.004)
    const { run, pop, shift } = this
    this.sound.update(inside && awake, run?.phase === 'running' && !this.hold)
    if (!inside || !run || !pop || !shift) return
    if (eyes) eyes.subtractToRef(this.origin, this.eyes)
    if (ahead) this.ahead.copyFrom(ahead)
    // Alone, the clock waits for whoever looks something up. Two of them have to agree on a break.
    if (!shift.mirror) run.paused = this.hold || !awake || this.page !== 'manifest'
    if (!awake) return
    dt = Math.min(0.1, dt); this.time += dt; this.paint.tick(this.time)
    for (const bump of shift.advance(dt)) this.bumped(bump)
    if (!shift.mirror) this.catchUp()
    if (run.phase === 'over' && !this.report && !this.seeing) this.finish()
    for (const flying of shift.loose.flying) { flying.thing.at = [...flying.at]; flying.thing.turn = flying.turn; this.touch(flying.thing) }
    const due = this.later.filter(l => l.at <= this.time); if (due.length) { this.later = this.later.filter(l => l.at > this.time); for (const l of due) l.do() }
    for (const [id, off] of this.slip) { off.scaleInPlace(Math.exp(-14 * dt)); if (off.lengthSquared() < 1e-6) this.slip.delete(id); this.touch(pop.things[id]!) }
    for (const [id, to] of this.carried) {
      const thing = pop.things[id]!, k = 1 - Math.exp(-18 * dt), q = new Quaternion(...thing.turn)
      if (shift.held.get(id) !== this.other?.id) continue
      thing.at = tuple(Vector3.Lerp(v3(thing.at), to.at, k)); Quaternion.SlerpToRef(q, to.turn, k, q); thing.turn = [q.x, q.y, q.z, q.w]; this.touch(thing)
    }
    this.partner.update(dt, this.eyes, this.past); this.wave(dt)
    for (const g of this.gone) { g.age += dt; this.touch(g.thing) }
    for (const [id, age] of this.squish) { if (age > 0.3) this.squish.delete(id); else this.squish.set(id, age + dt); this.touch(pop.things[id]!) }
    this.living(dt); this.opened(dt); this.watching(dt); this.recline(dt); if (pop.sky) this.stars_(dt)
    this.gone = this.gone.filter(g => g.age <= 0.3)
    this.draw(); this.fly(dt); this.life(dt); this.talk(dt); this.tock(); this.write()
  }
  /** What the sky does by itself, and what is said while the Earth is being removed. */
  private stars_(dt: number) {
    const { run, shift, pop } = this, night = this.night!, gentle = matchMedia('(prefers-reduced-motion: reduce)').matches, on = this.stargazing
    if (shift!.show > 0) { const at = SHOW - shift!.show; while (this.speech < EARTH.lines.length && at >= EARTH.lines[this.speech]![0]) { const [from, text] = EARTH.lines[this.speech++]!; if (at < from + 1) this.say(text) } }
    night.share(this.asked())
    // Half a minute without a line, and two stars begin to wave. Not where that would be telling.
    if (on && !this.challenge.mistakes && run!.idle > 28 && this.nudge < 0) this.nudge = this.asked().includes(night.chart) && !shift!.found.has(night.chart) ? night.chart : -1
    if (this.nudge >= 0 && (this.nudge !== night.chart || shift!.found.has(this.nudge) || !on)) this.nudge = -1
    if (!on) night.drop()
    this.hangChart(); night.update(dt, this.eyes, { gentle, hint: this.nudge, dim: pop!.challenge.sky!.view === 'earth' && run!.phase === 'ready' && !(shift!.show > 0) ? 0.55 : 1 })
  }
  private bumped(event: Bump) {
    const item = this.items.get(event.thing.item)!
    if (item.pile) this.voice(event.thing, 0.25 + event.hard * 0.5); else this.sound.thing((event.what === 'slope' && !this.room.items.some(i => i.pile)) || item.cover ? 'rustle' : item.sound, 0.3 + event.hard * 0.7, sideOf(event.at[0]))
  }
  /** Writes down where every copy of whatever moved is now. */
  private readonly m = new Matrix(); private readonly q = new Quaternion(); private readonly s = new Vector3(); private readonly p = new Vector3()
  private draw() {
    const near = [this.hands.left.near, this.hands.right.near, this.hands.mouse.near]
    for (const thing of this.lit) if (!near.includes(thing)) { this.lit.delete(thing); this.moved.add(thing) }
    for (const thing of near) if (thing && !this.lit.has(thing)) { this.lit.add(thing); this.moved.add(thing) }
    if (!this.moved.size) return
    for (const thing of this.moved) this.place(thing)
    this.moved.clear()
    for (const kind of this.kinds.values()) { kind.fine.flush(); kind.under?.flush(); for (const batch of kind.worn.values()) batch.flush() }
  }
  private place(thing: Thing) {
    const kind = this.kinds.get(thing.item)!, { item, fine, under, worn, tints } = kind, g = this.gone.find(x => x.thing === thing), k = g ? Math.max(0, 1 - g.age / 0.26) : 1
    const on = (item.traits ?? []).flatMap((_, i) => worn.get(i + '/' + thing.traits[i]) ?? [])
    if (k === 0 || (!g && (this.shift!.out.has(thing.id) || this.shift!.chewing.has(thing.id)))) { fine.drop(thing.id); under?.drop(thing.id); for (const batch of on) batch.drop(thing.id); return }
    // Behind something that is shut it is not drawn at all.
    const inside = thing.nook >= 0 && !g ? this.nooks!.off(thing) : NOWHERE
    if (!inside) { fine.drop(thing.id); under?.drop(thing.id); for (const batch of on) batch.drop(thing.id); return }
    const off = this.slip.get(thing.id), pressed = this.squish.get(thing.id), flat = pressed === undefined ? 0 : Math.sin(Math.min(1, pressed / 0.3) * Math.PI) * 0.3
    this.p.set(...thing.at).addInPlaceFromFloats(...inside); if (off) this.p.addInPlace(off)
    if (g) Vector3.LerpToRef(this.p, v3(this.pop!.mouth.at), 1 - k, this.p)
    this.q.set(...thing.turn); const gaze = this.gaze.get(thing.id); if (gaze && !g && thing.home && !this.shift!.held.has(thing.id) && thing.at[0] === thing.home.at[0] && thing.at[2] === thing.home.at[2]) Quaternion.RotationAxis(Vector3.UpReadOnly as Vector3, gaze).multiplyToRef(this.q, this.q)
    if (item.alive && !g) this.q.multiplyInPlace(Quaternion.RotationAxis(Vector3.UpReadOnly as Vector3, Math.sin(this.time * 2.1) * 0.55 * (1 - this.shy)))
    const wide = thing.scale * thing.girth * k * (1 + flat * 0.5); this.s.set(wide, thing.scale * k * (1 - flat), wide)
    Matrix.ComposeToRef(this.s, this.q, this.p, this.m)
    const tint = tints[thing.tint] ?? WHITE, lit = this.lit.has(thing), covered = !!under && thing.cell >= 0 && !lit && over(this.pop!.things, thing).length > 0, cell = (i: number) => i < 0 ? 0 : item.traits![i]!.options[thing.traits[i]!]?.cell ?? 0
    const use = covered ? under! : fine; (covered ? fine : under)?.drop(thing.id)
    use.put(thing.id, this.m, tint, lit, cell(kind.coat), cell(kind.face)); for (const batch of on) batch.put(thing.id, this.m, WHITE, lit)
  }
  /** Drawers on their way out, and what lies in them. */
  private opened(dt: number) {
    const { nooks, shift } = this
    if (!nooks) return
    const were = nooks.all.map(one => one.open), moved = nooks.update(dt, shift!.open, [this.hands.left.at, this.hands.right.at, this.hands.mouse.at])
    for (const { nook, holds } of moved) {
      const was = were[nook.id]!
      if (was === 0 || was === 1) this.sound.pull(nook.form, was === 0, sideOf(nook.at[0]))
      for (const thing of holds) if (thing.nook === nook.id) this.touch(thing)
    }
  }
  /** Things with eyes turn to whoever is there: some openly, the others only while nobody sees it. */
  private watching(dt: number) {
    const { pop, eyes, ahead, shift } = this
    if (!pop!.racks.length) return
    const flat = Math.hypot(ahead.x, ahead.z) || 1, ease = 1 - Math.exp(-5 * dt)
    for (const thing of pop!.things) {
      const watches = this.items.get(thing.item)!.watches, { home } = thing
      if (!watches || !home || shift!.out.has(thing.id) || shift!.held.has(thing.id) || (thing.nook >= 0 && !shift!.open.has(thing.nook))) continue
      const x = eyes.x - home.at[0], z = eyes.z - home.at[2], far = Math.hypot(x, z) || 1, seen = -(x * ahead.x + z * ahead.z) / far / flat > 0.3
      if (watches === 'unseen' && (seen || !this.run!.live)) continue
      const own = 2 * Math.atan2(home.turn[1], home.turn[3]), now = this.gaze.get(thing.id) ?? 0, turn = Math.atan2(Math.sin(Math.atan2(x, z) - own - now), Math.cos(Math.atan2(x, z) - own - now))
      if (Math.abs(turn) < 0.03) continue
      this.gaze.set(thing.id, now + turn * (watches === 'unseen' ? 1 : ease)); this.touch(thing)
    }
  }
  /** Whatever here is alive looks about, unless somebody looks at it, and now and then forgets itself out loud. */
  private living(dt: number) {
    const { pop, run } = this
    for (const thing of pop!.things) {
      const item = this.items.get(thing.item)!
      if (!item.alive || this.shift!.out.has(thing.id)) continue
      const to = v3(thing.at).subtractInPlace(this.eyes), far = to.length() || 1, watched = Vector3.Dot(to, this.ahead) / far > 0.94
      this.shy += ((watched ? 1 : 0) - this.shy) * (1 - Math.exp(-6 * dt)); this.touch(thing)
      if (run!.live && (this.quack -= dt) < 0) { this.quack = 6.5 + Math.random() * 4; const right = this.ahead.z * to.x - this.ahead.x * to.z; this.squish.set(thing.id, 0); this.sound.thing('quack', 0.55 / Math.max(0.7, far), Math.max(-0.8, Math.min(0.8, right / far))) }
    }
  }
  /** Shreds. */
  private scatter(at: Vector3, color: Vec3, count: number, fast: number) {
    for (let i = 0; i < count && this.flecks.length < 90; i++) { const a = Math.random() * 6.28, up = 0.4 + Math.random() * 0.9; this.flecks.push({ at: at.clone(), way: new Vector3(Math.cos(a) * fast * 0.45 * Math.random(), up * fast * 0.7, Math.sin(a) * fast * 0.45 * Math.random()), turn: a, spin: 4 + Math.random() * 14, age: 0, long: 0.7 + Math.random() * 0.7, color: i % 3 ? color : [color[0] * 0.8, color[1] * 0.72, color[2] * 0.8], size: 0.018 + Math.random() * 0.03 }) }
  }
  private fly(dt: number) {
    this.flecks = this.flecks.filter(f => (f.age += dt) < f.long)
    this.flecks.forEach((f, i) => {
      f.way.y -= 5.5 * dt; f.way.scaleInPlace(Math.exp(-1.6 * dt)); f.at.addInPlace(f.way.scale(dt)); if (f.at.y < 0.02) { f.at.y = 0.02; f.way.scaleInPlace(0.2) }
      const a = f.turn + f.spin * f.age, k = f.size * Math.min(1, (f.long - f.age) * 5); Quaternion.RotationYawPitchRollToRef(a, a * 0.7, f.turn, this.q); this.s.setAll(k); Matrix.ComposeToRef(this.s, this.q, f.at, this.m); this.m.copyToArray(this.bitMatrices, i * 16); this.bitPaint.set([...f.color, 0], i * 4)
    })
    this.bits.thinInstanceCount = this.flecks.length; this.bits.setEnabled(this.flecks.length > 0)
    if (this.flecks.length) { this.bits.thinInstanceBufferUpdated('matrix'); this.bits.thinInstanceBufferUpdated('paint') }
  }
  /** Everything that goes on whether or not anybody is looking. */
  private life(dt: number) {
    const gentle = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.scenery!.update({ dt, time: this.time, eyes: this.eyes, ahead: this.ahead, running: this.run?.phase === 'running', gentle, earth: this.shift!.show > 0 ? SHOW - this.shift!.show : this.run?.phase === 'ready' ? -1 : Infinity, sound: (what, at) => this.sound.set(what, sideOf(at[0])) })
    const { run, pop } = this, mouth = v3(pop!.mouth.at)
    let held: Vector3 | null = null
    for (const h of Object.values(this.hands)) if (h.held && (!held || Vector3.Distance(v3(h.held.thing.at), mouth) < Vector3.Distance(held, mouth))) held = v3(h.held.thing.at)
    for (const f of this.loose!.flying) if (f.goes === 'in') held = v3(f.at)
    const left = run!.idle > 22 && run!.phase === 'running' ? pop!.things.find(x => x.wanted && !run!.found.has(String(x.id))) : undefined
    this.chomp.update(dt, { eyes: this.eyes.add(this.origin), held: held?.add(this.origin) ?? null, secret: left ? v3(left.at).add(this.origin) : null, gentle })
  }
  private talk(dt: number) {
    const { run, pop } = this
    if (this.said.text && this.time > this.said.until) { this.quiet(); if (this.challenge.lessons && run?.phase === 'running') this.teach() }
    if (run?.phase === 'running' && !this.hold && !this.challenge.lessons) { this.hungry -= dt; if (this.hungry < 0 && !this.said.text) { this.hungry = 16 + Math.random() * 12; this.say(this.lines.next(this.room.words.hungry)) } }
    if (!this.said.text) return
    // Under the sky it keeps low, and a page has its words below the picture already.
    const under = this.pop!.sky ? -0.42 : 0.22; if (this.pop!.sky && !this.inHeadset) { this.bubble.setEnabled(false); return }
    // Beside CHOMP on the side its player mostly looks, nearer than the hay and never overhead.
    const [x, , z] = pop!.mouth.at, bearing = Math.atan2(x, z), side = bearing - Math.sign(bearing) * 0.66, at = new Vector3(Math.sin(side) * 0.86, Math.max(pop!.mouth.at[1] + (under < 0 ? 0 : 0.7), this.eyes.y + under), Math.cos(side) * 0.86); this.bubble.position.copyFrom(at)
    const to = this.eyes.subtract(at); this.bubble.rotation.set(Math.atan2(-to.y, Math.hypot(to.x, to.z)) * 0.8, Math.atan2(-to.x, -to.z), Math.sin(this.time * 1.4) * 0.015)
    const age = this.said.until - this.time; this.bubbleShown.setFloat('shown', 1); this.bubble.scaling.setAll(Math.min(1, Math.max(0.01, age * 9)))
  }
  private tock() {
    const run = this.run!, whole = run.left === null ? -1 : Math.ceil(run.left), says = whole + '/' + run.paused + '/' + run.phase
    if (says !== this.clockSays) { this.clockSays = says; paintClock(this.ctx(this.clockPaint), run.left, run.phase === 'running' && run.paused); this.clockPaint.update() }
    if (!run.live || whole === this.lastWhole) return
    if (whole === 30 && this.lastWhole > 30) { this.say(this.lines.next(CHOMP.hurry)); this.sound.hurry = true }
    if (whole >= 0 && whole <= 10) this.sound.tick(whole <= 3)
    this.lastWhole = whole
  }
  private wrote = -9
  private write() {
    // Hay is counted on the board too, but not at every handful.
    if (this.page === 'manifest' && this.time - this.wrote > 3 && this.shownCleared !== this.run!.cleared) this.stale = true
    if (this.stale) { this.stale = false; this.wrote = this.time; this.shownCleared = this.run!.cleared; this.buttons = paintBoard(this.ctx(this.boardPaint), this.view(), this.hot); this.boardPaint.update() }
    const d = this.canvas.dataset, run = this.run!
    d.huntShow = this.shift!.show > 0 ? (SHOW - this.shift!.show).toFixed(1) : ''; d.huntPage = this.page; d.huntPhase = run.phase; d.huntFound = run.found.size + '/' + run.wanted; d.huntWrong = String(run.wrong); d.huntJob = this.challenge.id; d.huntRoom = this.room.id; d.huntSpace = this.pop!.space.stance + ' ' + this.pop!.space.size; d.huntWith = this.other ? this.other.name + (this.other.here ? '' : ' (away)') : ''; d.huntLine = this.link.state
  }
  private shownCleared = -1

  /** For tests and pictures: where things are, in the world. */
  peek() {
    const at = (p: Vec3) => tuple(v3(p).addInPlace(this.origin)), high = BOARD.wide * BOARD.height / BOARD.width
    return {
      held: Object.entries(this.hands).flatMap(([side, h]) => h.held ? [{ side, id: h.held.thing.id, item: h.held.thing.item, at: at(h.held.thing.at) }] : []), flying: this.loose?.flying.map(f => ({ item: f.item.id, at: at(f.at), goes: f.goes })) ?? [], drawn: { meshes: this.scene.getActiveMeshes().length, triangles: Math.round(this.scene.getActiveIndices() / 3) }, page: this.page, sky: this.pop?.sky ? this.night!.peek(this.eyes.add(this.origin)) : null, nooks: this.nooks?.peek().map(n => ({ ...n, at: at(n.at), handle: at(n.handle) })) ?? [], wanted: this.spots.filter(id => !this.run?.found.has(String(id))).map(id => ({ id, nook: this.pop!.things[id]!.nook, at: at(this.pop!.things[id]!.at), under: over(this.pop!.things, this.pop!.things[id]!).map(t => at(t.at)) })), hay: this.pop?.things.filter(t => t.cover && this.free(t) && !over(this.pop!.things, t).length).map(t => at(t.at)) ?? [], others: this.pop?.things.filter(t => !t.wanted && !t.cover && this.free(t)).map(t => ({ item: t.item, at: at(t.at) })) ?? [], mouth: this.pop ? at(this.pop.mouth.at) : null, eyes: at(tuple(this.eyes)), colleague: this.partner?.at ? at(tuple(this.partner.at)) : null,
      buttons: Object.fromEntries(this.buttons.map(b => [b.id, tuple(Vector3.TransformCoordinates(new Vector3(((b.x + b.w / 2) / BOARD.width - 0.5) * BOARD.wide, (0.5 - (b.y + b.h / 2) / BOARD.height) * high, 0), this.board.computeWorldMatrix(true)))])),
    }
  }
  dispose() { this.link.signOut(); this.captions.remove(); this.night?.dispose(); this.partner?.dispose(); this.nooks?.dispose(); for (const sheet of this.sheets.values()) sheet.dispose(); this.sound.dispose(); this.root.dispose(false, true); this.paint.dispose() }
}
/** Metres from a point to a length. */
function alongTo(p: Vector3, a: Vec3, b: Vec3) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], long = dx * dx + dy * dy + dz * dz, t = long ? Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy + (p.z - a[2]) * dz) / long)) : 0
  return Math.hypot(p.x - a[0] - dx * t, p.y - a[1] - dy * t, p.z - a[2] - dz * t)
}

