// Alchemy Lab on stage (projects/alchemy-lab in Conductor; docs/alchemy-lab.md). What can be
// found and how a globe behaves is packages/alchemy-lab, which knows nothing of engines: this
// file gives it hands, a pointer and a page, and puts what it answers on the screen, in the ears
// and in the controllers. Everything that stands on shelves is drawn in five calls however much
// has been found; only the collections somebody can see are in them.
import { Constants, DynamicTexture, Mesh, Quaternion, TransformNode, Vector3, Vector4, VertexData } from '@babylonjs/core'
import type { Camera, Scene, ShaderMaterial } from '@babylonjs/core'
import { MOST, far, turnBy, yawTurn } from '../../../packages/alchemy-lab/globes.ts'
import type { Hand, Loose, Side, Turn } from '../../../packages/alchemy-lab/globes.ts'
import { Keeper } from '../../../packages/alchemy-lab/keep.ts'
import type { Ask } from '../../../packages/alchemy-lab/keep.ts'
import { Laboratory } from '../../../packages/alchemy-lab/lab.ts'
import type { Aside } from '../../../packages/alchemy-lab/lab.ts'
import { HOME_POT, TRAY } from '../../../packages/alchemy-lab/home.ts'
import type { HomeStage } from '../../../packages/alchemy-lab/home.ts'
import { rackPoint, racksInView } from '../../../packages/alchemy-lab/stage.ts'
import type { Target } from '../../../packages/alchemy-lab/lab.ts'
import { Grimoire, keyAt, roomWords, setOut } from '../../../packages/alchemy-lab/pages.ts'
import type { Spot, Wish } from '../../../packages/alchemy-lab/pages.ts'
import { BOOK, CANDLES, LAB, PLAN, SEAT, STATION, alcoveSide, alcoveStand, sideYaw } from '../../../packages/alchemy-lab/plan.ts'
import type { Stand, Vec3 } from '../../../packages/alchemy-lab/plan.ts'
import { COLLECTIONS, ELEMENTS } from '../../../packages/alchemy-lab/rules/catalog/index.ts'
import { elementOf } from '../../../packages/alchemy-lab/rules/engine.ts'
import { LAB_ACHIEVEMENTS } from '../../../packages/alchemy-lab/rules/achievements.ts'
import { lookOf } from '../../../packages/alchemy-lab/rules/looks.ts'
import { Wonders } from '../../../packages/alchemy-lab/wonders.ts'
import { LabSounds } from '../../../packages/alchemy-lab/rules/sound.ts'
import { Crowd, OUT, placed } from './labCrowd'
import { LabPage } from './labPage'
import { BOOK_SIZE, paintBook, paintPlace, paintSaying, paintSign, paintWindow, rgb } from './labPaint'
import { picturesOf, tileOf } from './labPictures'
import type { LabPictures } from './labPictures'
import { LabLooks, WORDS } from './labShaders'
import { LabWonders } from './labWonders'
import { HOME_CANDLES, bindingShape, boardShape, cabinetOf, cauldronShape, discShape, domeShape, floorShape, footShape, meshOf, plainRoom, roomOf, shardShape, solidShape, squareShape, trayShape } from './labShapes'
import type { RoomSet, Shape } from './labShapes'

export const LAB_KEY = 'holodeck.alchemy-lab.v1'
const EMPTY: Turn = [0, 0, 0, 1]
/** What a laboratory in somebody's own room is given instead of the tower: the same record and sounds, and where everything goes there. */
export type AtHome = {
  keeper: Keeper; sounds: LabSounds; laid: HomeStage
  /** The ingredient box beside the cauldron, pressed somewhere. */
  aside: Aside & { press(u: number, v: number, side: Side): void }
  /** Somebody else's music is playing. */
  quiet(): boolean
}
/** Something is being put somewhere else: where it would go from this hand, as a row of lights, and then that it goes there. */
export type Placing = { outline(from: Vec3, way: Vec3): { lights: readonly Vec3[]; fits: boolean }; put(from: Vec3, way: Vec3): boolean }
/** The wood of each collection's globes, as the browser has it. */
const TINTS = ['#8a4b1f', '#24508a', '#3f7a35', '#8a6a24', '#7a5a45', '#3f7382', '#7a3f6d', '#5a3a92', '#94402f', '#33336f'].map(rgb)
const SIGN = { wide: 0.86, high: 0.085, px: 1024, py: 101 } as const
export const SHARDS = 96, SPARKS = 72
/** A string for every shelf, a fall of snow, and somebody passing through. */
const LIGHTS = 110 + 120 + 6, GHOST = 44, Q = new Quaternion()
/** `at` is the palm; `from` and `ahead` are the line it points along. */
export type LabHand = { side: Side; at: Vector3; from: Vector3; ahead: Vector3; up: Vector3; grip: boolean; trigger: boolean; busy: boolean }
type Actions = { leave(): void; haptic(side: Side, strength: number): void; stand(at: Vec3, yaw: number, down?: number): void; worn(): boolean; store: Storage | null; calm(): boolean }

const mixed = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
type Bit = { at: Vec3; v: Vec3; turn: Turn; spin: Vec3; size: number; tint: readonly number[]; left: number; foot: boolean }
type Spark = { at: Vec3; v: Vec3; tint: Vec3; left: number; all: number; size: number }
type Card = { mesh: Mesh; page: DynamicTexture; material: ShaderMaterial; told: string }

export class LabRoom {
  readonly keeper: Keeper; readonly lab: Laboratory; readonly book: Grimoire; readonly wonders: Wonders; readonly sounds: LabSounds
  readonly root: TransformNode
  /** What feet and a teleport may stand on, and what stops them; neither is seen. */
  readonly floor: Mesh | null
  private readonly scene: Scene; private readonly canvas: HTMLCanvasElement; private readonly origin: Vec3; private readonly acts: Actions
  private readonly home: AtHome | null; private readonly middle = new Vector3(); placing: Placing | null = null; private turnedAt = -9
  private looks!: LabLooks; pictures!: LabPictures; private page: LabPage | null = null; private built = false; private readonly parts: { mesh: Mesh; of: 'wedge' | 'shelves' | 'things'; crowd: Crowd | null }[] = []
  private feet!: Crowd; private glass!: Crowd; private plates!: Crowd; private slabs!: Crowd; private signs!: Crowd; private freeFeet!: Crowd; private freeGlass!: Crowd; private shardCrowd!: Crowd; private bitFeet!: Crowd; private dabs!: Crowd
  private brew!: { mesh: Mesh; material: ShaderMaterial }; private leaves!: Card; private saying!: Card; private cards!: Record<Side, Card>; private signPage!: DynamicTexture; private window: { page: DynamicTexture } | null = null; private binding: Crowd | null = null; private tray: Crowd | null = null; private vessel: Crowd | null = null; private extras!: LabWonders
  private set: RoomSet | null = null; private coming: Promise<void> | null = null; private state: 'waiting' | 'fetching' | 'made' | 'plain' = 'waiting'
  private isIn = false; private worn = false; private time = 0; private seen = 0; private stamp = ''; private get wordsDone() { return this.pictures.told } private signsDone: number[] = []; private spots: Spot[] = []; private bookStamp = ''
  private readonly bits: Bit[] = []; private readonly sparks: Spark[] = []; private ring = { x: 0, z: 0, t: 9 }; private bright: Vec3 = [0.35, 0.85, 0.42]; private deep: Vec3 = [0.05, 0.22, 0.12]; private glow = 0.34; private life = 0; private toast: { line: string; more: string; left: number } | null = null; private readonly later: { line: string; more: string }[] = []; private readonly spread = new Vector4(0, 0, 0, 99); private readonly filled = new Set<number>()
  private readonly aims: Record<Side, { target: Target | null; key: string | null; grip: boolean; trigger: boolean; poke: number; hold: number }> = { left: { target: null, key: null, grip: false, trigger: false, poke: 1, hold: 0 }, right: { target: null, key: null, grip: false, trigger: false, poke: 1, hold: 0 } }
  hands: LabHand[] = []; private readonly base: { feet: Float32Array; plate: Float32Array; slab: Float32Array }[] = []; private riddle: number | null = null; private lastBeat = 0
  /** What a pointer on the page is doing. */
  private mouse: { from: Vec3; way: Vec3; target: Target | null; down: { place: Target; x: number; y: number; held: boolean } | null } | null = null

  constructor(scene: Scene, canvas: HTMLCanvasElement, origin: Vec3, acts: Actions, home: AtHome | null = null) {
    this.scene = scene; this.canvas = canvas; this.origin = [...origin]; this.acts = acts; this.home = home
    this.keeper = home?.keeper ?? new Keeper(acts.store); this.sounds = home?.sounds ?? new LabSounds(); this.lab = new Laboratory(this.keeper, home?.laid.stage); this.book = new Grimoire(this.lab); this.wonders = this.book.wonders = new Wonders(this.lab, Math.random, home?.laid.nook); this.lab.extra = this.wonders; this.lab.aside = home?.aside ?? null
    this.root = new TransformNode(home ? 'alchemy-home' : 'alchemy-lab', scene); this.root.position.set(...origin); this.middle.set(...origin); this.root.setEnabled(false)
    // At home the floor is somebody's own, and nobody is moved about on it.
    this.floor = home ? null : this.ghost('floor', floorShape()); if (this.floor) { this.floor.isPickable = true; this.ghost('solid', solidShape()) }
    // For tests and pictures.
    canvas.addEventListener(home ? 'holodeck:home-lab-peek' : 'holodeck:lab-peek', event => { (event as CustomEvent<unknown[]>).detail.push(this) })
  }
  private ghost(name: string, shape: Shape) { const mesh = new Mesh('alchemy-lab-' + name, this.scene), data = new VertexData(); data.positions = shape.positions; data.indices = shape.indices; data.applyToMesh(mesh); mesh.parent = this.root; mesh.visibility = 0; mesh.checkCollisions = true; mesh.isPickable = false; return mesh }
  get inside() { return this.isIn }
  /** The account's shelves, while somebody is signed in. */
  connect(ask: Ask | null) { if (ask) void this.keeper.connect(ask); else this.keeper.disconnect() }
  /** Has the room made while they are still on their way. */
  prepare() { return this.coming ??= this.make() }

  // ---- Making it
  private async make() {
    this.state = 'fetching'; const set = await roomOf(this.scene).catch(() => null); this.set = set; this.state = set ? 'made' : 'plain'
    if (this.built && set) this.raise(set)
  }
  private build() {
    this.built = true; const { scene } = this, { pot } = this.lab.stage; this.looks = new LabLooks(scene, this.middle); this.pictures = picturesOf(scene)
    const own = (mesh: Mesh) => { mesh.parent = this.root; return mesh }, L = this.looks
    const solid = L.make('solid', 'wood'), glass = L.make('globe', 'glass'), plate = L.make('plate', 'words'); glass.setTexture('small_', this.pictures.small.texture); glass.setTexture('large', this.pictures.large.texture); plate.setTexture('words', this.pictures.words.texture)
    this.feet = new Crowd(own(meshOf(scene, 'feet', footShape(12), solid)), 310, ['state', 'tint']); this.glass = new Crowd(own(meshOf(scene, 'globes', domeShape(20, 3), glass)), 310, ['pick', 'state', 'tint'])
    this.freeFeet = new Crowd(own(meshOf(scene, 'free-feet', footShape(26), solid)), MOST + 2, ['state', 'tint']); this.freeGlass = new Crowd(own(meshOf(scene, 'free-globes', domeShape(44, 6), glass)), MOST + 2, ['pick', 'state', 'tint'])
    this.plates = new Crowd(own(meshOf(scene, 'plates', boardShape(0.21, 0.0338), plate)), 310, ['pick', 'state']); this.slabs = new Crowd(own(meshOf(scene, 'slabs', boardShape(0.21, 0.15, 0.022), plate)), 300, ['pick', 'state'])
    this.shardCrowd = new Crowd(own(meshOf(scene, 'shards', shardShape(), solid)), SHARDS, ['state', 'tint']); this.bitFeet = new Crowd(own(meshOf(scene, 'broken-feet', footShape(12), solid)), MOST, ['state', 'tint'])
    const signs = L.make('plate', 'signs'); this.signPage = new DynamicTexture('alchemy-lab-signs', { width: SIGN.px, height: SIGN.py * 10 }, scene, true); signs.setTexture('words', this.signPage); this.signs = new Crowd(own(meshOf(scene, 'signs', boardShape(SIGN.wide, SIGN.high), signs)), 10, ['pick', 'state'])
    this.dabs = new Crowd(own(meshOf(scene, 'dabs', squareShape(), L.make('dab', 'dabs'))), CANDLES.length + 14 + SPARKS + LIGHTS + GHOST, ['dab', 'tint']); this.dabs.mesh.alphaIndex = 20
    const brew = L.make('brew', 'brew'); this.brew = { mesh: own(meshOf(scene, 'brew', discShape(0.374, 28, 9), brew)), material: brew }; this.brew.mesh.position.y = pot.brew; { const k = (pot.inner + 0.004) / 0.374; this.brew.mesh.scaling.set(k, 1, k) }
    // The page of the book, the words over the pot and one card for each hand.
    const card = (name: string, w: number, h: number, px: number, py: number, lies = false): Card => { const page = new DynamicTexture('alchemy-lab-' + name, { width: px, height: py }, scene, lies), material = L.make('page', name, lies); page.hasAlpha = !lies; material.setTexture('page', page); material.setVector4('how', { x: 1, y: 1, z: 1, w: 1 } as never); const mesh = own(meshOf(scene, name, boardShape(w, h, 0, -h / 2), material)); mesh.alphaIndex = lies ? 0 : 30; return { mesh, page, material, told: '' } }
    this.leaves = card('book', BOOK.width, BOOK.height, BOOK_SIZE.wide, BOOK_SIZE.high, true); this.leaves.page.anisotropicFilteringLevel = 4
    this.saying = card('saying', 1.24, 0.42, 1024, 347); this.cards = { left: card('card-left', 0.46, 0.27, 768, 451), right: card('card-right', 0.46, 0.27, 768, 451) }; for (const c of Object.values(this.cards)) { c.mesh.setEnabled(false); /* Nothing on a shelf cuts into it. */ c.material.depthFunction = Constants.ALWAYS }
    if (!this.home) { const window_ = card('window', 1.06, 1.54, 512, 744, true); window_.mesh.position.set(0, 1.85, LAB.apothem + 0.05); paintWindow(window_.page.getContext() as CanvasRenderingContext2D, 512, 744); window_.page.update(false); this.window = { page: window_.page } }
    else {
      const one = (name: string, shape: Shape) => new Crowd(own(meshOf(scene, name, shape, solid)), 1, ['state', 'tint'])
      this.vessel = one('home-cauldron', cauldronShape(HOME_POT)); this.tray = one('home-tray', trayShape(TRAY)); this.binding = one('home-binding', bindingShape(BOOK.width, BOOK.height))
    }
    this.extras = new LabWonders(scene, this.root, L, this.wonders)
    if (!this.home) this.page = new LabPage(this.canvas, this.book, { wish: w => { this.grant(w) }, sound: s => this.sounds.play(s), go: a => this.goTo(a), painting: id => this.pictures.link(id) })
    this.set_(); this.raise(this.set ?? plainRoom(scene))
  }
  /** Everything that stands still, worked out once. */
  private set_() {
    this.base.length = 0; this.stamp = ''; this.seen = -1
    this.lab.globes.places.forEach(({ at, yaw, size = 1 }, i) => {
      const shelf = i < ELEMENTS.length, turn = yawTurn(yaw), face = yawTurn(yaw + Math.PI), lies = turnBy(face, [Math.sin(0.42), 0, 0, Math.cos(0.42)]), out = (d: number, y: number): Vec3 => [at[0] + Math.sin(yaw) * d, at[1] + y, at[2] + Math.cos(yaw) * d]
      this.base.push({ feet: placed(at, turn, size, new Float32Array(16)), plate: placed(shelf ? out((PLAN.shelf.depth - PLAN.shelf.back + 0.017) * size, (-PLAN.shelf.thick / 2 - 0.0169) * size) : out(0.088, 0.003), shelf ? face : lies, shelf ? size : 0.66, new Float32Array(16)), slab: placed(out(0.02 * size, 0.001), face, size, new Float32Array(16)) })
    })
    const { page } = this.lab.stage, { mesh } = this.leaves; mesh.position.set(...page.at); mesh.rotation.set(Math.PI / 2 - page.lean, page.yaw, 0); mesh.scaling.setAll(page.size); this.saying.mesh.position.set(0, 1.62, 0.18)
    if (this.home) {
      Quaternion.FromEulerAnglesToRef(Math.PI / 2 - page.lean, page.yaw, 0, Q); const lies: Turn = [Q.x, Q.y, Q.z, Q.w]
      for (const [crowd, at, turn, size] of [[this.vessel!, [0, 0, 0], yawTurn(this.facing), 1], [this.binding!, page.at, lies, page.size], [this.tray!, [0, 0, 0], EMPTY, 1]] as [Crowd, Vec3, Turn, number][]) { crowd.begin(); if (crowd !== this.tray || this.laid?.tray) crowd.add(placed(at, turn, size), 0, [1, 0, 0, 0], [0, 0, 0, 0]); crowd.end() }
    }
  }
  private laid: HomeStage | null = null; private facing = 0
  /** At home everything is set out afresh whenever the room is read again or somebody wants it elsewhere. What is brewing goes on. */
  lay(laid: HomeStage, facing: number) {
    const open = this.lab.stage.racks[0]; if (this.laid && open) laid.stage.racks[0]!.alcove = open.alcove
    this.laid = laid; this.facing = facing; laid.origin.forEach((v, i) => { this.origin[i] = v }); this.middle.set(...laid.origin); this.root.position.set(...laid.origin)
    this.lab.move(laid.stage); this.wonders.nook = laid.nook; this.bits.length = 0; this.sparks.length = 0; this.riddle = null
    if (this.built) { this.set_(); this.extras.lay() }
  }
  /** At home there is one set of shelves: this puts another collection on them. */
  turnTo(alcove: number) { const rack = this.lab.stage.racks[0]; if (!this.home || !rack || rack.alcove === alcove) return; rack.alcove = (alcove + 10) % 10; this.turnedAt = this.time; this.stamp = ''; this.seen = -1; this.riddle = null }
  get alcove() { return this.lab.stage.racks[0]!.alcove }
  /** Out of sight for a moment, and exactly as it was after that. */
  veil(on: boolean) { if (this.isIn) this.root.setEnabled(!on) }
  /** Puts the room itself up, or a better one in its place. */
  private raise(set: RoomSet) {
    for (const { mesh } of this.parts) { mesh.material?.dispose(); mesh.dispose() } this.parts.length = 0
    for (const of of this.home ? ['shelves'] as const : ['wedge', 'shelves', 'things'] as const) {
      const material = this.looks.make('room', 'room-' + of); material.setTexture('bake', set.bakes[of]); material.setTexture('glows', set.glows); material.setVector3('which', new Vector3(...(set.made ? { wedge: [1, 0, 0], shelves: [0, 1, 0], things: [0, 0, 1] }[of] : [1, 0, 0]) as Vec3))
      const mesh = meshOf(this.scene, of, this.home ? cabinetOf(set.shapes[of]) : set.shapes[of], material); mesh.parent = this.root; this.parts.push({ mesh, of, crowd: of === 'things' ? null : new Crowd(mesh, 12, []) })
    }
    const wedges = this.parts.find(p => p.of === 'wedge')?.crowd; if (wedges) { wedges.begin(); for (let side = 0; side < PLAN.sides; side++) wedges.add(placed([0, 0, 0], yawTurn(sideYaw(side)), 1), 0); wedges.end() } this.seen = -1; this.stamp = ''
  }

  // ---- Coming and going
  enter() { void this.prepare(); this.page?.open(false); if (!this.isIn) this.life = this.liveliness() }
  private away() { for (const side of ['left', 'right'] as const) { const a = this.aims[side]; a.target = null; a.grip = a.trigger = true } this.hands = []; this.mouse = null; this.bits.length = 0; this.sparks.length = 0; this.toast = null; this.later.length = 0; this.riddle = null; this.wonders.leave(); this.lab.leave(); void this.keeper.save(); this.page?.show(false); this.sounds.hush() }
  /** To where somebody starts, headset or screen. */
  toPot() { if (this.home) return; if (this.acts.worn()) this.acts.stand(STATION.at, STATION.yaw); else this.acts.stand(SEAT.at, SEAT.yaw, SEAT.down) }
  goTo(alcove: number) { if (this.home) { this.turnTo(alcove); this.sounds.play('page'); return } const { at, yaw } = alcoveStand(alcove); this.acts.stand(at, yaw); this.sounds.play('page') }
  private liveliness() { return Math.min(1, Math.max(0, this.keeper.found.size - 4) / 296) }
  private grant(wish: Wish, side: Side = 'right') {
    if (!wish) return
    if (wish.kind === 'go') { if (wish.alcove < 0) this.toPot(); else this.goTo(wish.alcove) }
    else if (wish.kind === 'leave') this.acts.leave()
    else if (wish.kind === 'pot') { if (!this.lab.brewByName(wish.element)) this.acts.haptic(side, 0.2) }
    else if (wish.kind === 'smash') this.lab.smashByName(wish.element)
    else if (wish.kind === 'shake') this.wonders.shake(wish.element)
    else if (wish.kind === 'stir') this.stir()
    else if (wish.kind === 'touch') { this.acts.haptic(side, 0.3); this.wonders.touch(wish.curio) }
    else if (this.worn) this.lab.summon(wish.element, side)
    else this.lab.brewByName(wish.element)
  }

  /** Somebody puts a hand in a cauldron with nothing in it. */
  private stir() { if (this.lab.pot.now.stage !== 'empty') return; this.ring = { x: 0, z: 0, t: 0 }; this.wonders.stir() }

  // ---- Hands
  /** What two hands in a headset are doing, in the world's own places. */
  headset(hands: readonly LabHand[]) { this.hands = hands.map(h => ({ ...h, at: h.at.subtract(this.root.position), from: h.from.subtract(this.root.position) })) }
  private handsWork(): Hand[] {
    const out: Hand[] = [], { page } = this.lab.stage, wide = BOOK.width * page.size, tall = BOOK.height * page.size; this.marked = null
    for (const h of this.hands) {
      const mine = this.aims[h.side], at: Vec3 = [h.at.x, h.at.y, h.at.z], way: Vec3 = [h.ahead.x, h.ahead.y, h.ahead.z], held = this.lab.globes.heldBy(h.side)
      Quaternion.FromLookDirectionLHToRef(h.ahead, h.up, Q); out.push({ side: h.side, at, turn: [Q.x, Q.y, Q.z, Q.w], grip: h.grip, busy: h.busy })
      if (h.busy && !held) { mine.target = null; mine.key = null; mine.grip = h.grip; mine.trigger = h.trigger; continue }
      // The keys beside the box still answer: the same one calls it off.
      if (this.placing && !held && !this.home?.aside.aim([h.from.x, h.from.y, h.from.z], way)) {
        // The other hand may be resting: whichever presses decides, and the right one shows.
        const from: Vec3 = [h.from.x + this.origin[0], h.from.y + this.origin[1], h.from.z + this.origin[2]]; if (h.side === 'right' || this.hands.length === 1 || !this.marked) this.marked = this.placing.outline(from, way)
        mine.target = null; mine.key = null; mine.grip = h.grip; if (h.trigger && !mine.trigger) { mine.trigger = true; if (this.placing.put(from, way)) { this.sounds.play('set'); this.acts.haptic(h.side, 0.5) } else { this.sounds.play('nothing'); this.acts.haptic(h.side, 0.2) } return out } mine.trigger = h.trigger; continue
      }
      const near = held ? null : this.lab.near(at), aimed = held ? null : near ?? this.lab.aim([h.from.x, h.from.y, h.from.z], way)?.target ?? null, was = same(mine.target, aimed); mine.target = aimed; if (!was) { mine.hold = 0; if (aimed && aimed.kind !== 'door') this.acts.haptic(h.side, 0.06) }
      // Nobody has to press a cat.
      if (!was && near && (near.kind === 'pet' || near.kind === 'wisp')) { this.acts.haptic(h.side, 0.35); this.wonders.touch(near) }
      const over = aimed?.kind === 'book' ? keyAt(this.spots, aimed.u, aimed.v)?.id ?? null : null; if (over && over !== mine.key) this.acts.haptic(h.side, 0.08); mine.key = over
      // A finger on the page.
      const tip: Vec3 = [at[0] + way[0] * 0.09 - page.at[0], at[1] + way[1] * 0.09 - page.at[1], at[2] + way[2] * 0.09 - page.at[2]], dot = (a: Vec3) => tip[0] * a[0] + tip[1] * a[1] + tip[2] * a[2], u = dot(page.right) / wide + 0.5, v = 0.5 - dot(page.up) / tall, off = dot(cross(page.up, page.right)), on = u > 0 && u < 1 && v > 0 && v < 1 && off > -0.08
      if (on && !held && off < 0.004 && mine.poke > 0.018) { mine.poke = 0; this.turnPage(keyAt(this.spots, u, v)?.id ?? null, h.side) } else if (!on || off > 0.018) mine.poke = Math.max(mine.poke, on ? off : 1)
      if (h.grip && !mine.grip && !held) {
        if (aimed?.kind === 'pot') { const back = this.lab.takeBack(); if (back) { this.lab.summon(back, h.side); this.ring = { x: 0, z: 0, t: 0 } } else this.stir() }
        else if (this.lab.grab(aimed, h.side)) this.riddle = null
      } else if (!h.grip && mine.grip && held) this.lab.letGo(h.side)
      if (h.trigger && !mine.trigger) {
        if (held) { if (this.lab.toPot({ kind: 'loose', globe: held })) this.sounds.play('set'); else this.acts.haptic(h.side, 0.25) }
        else if (aimed) this.use(aimed, h.side, Math.hypot(at[0], at[2]))
      }
      mine.grip = h.grip; mine.trigger = h.trigger
    }
    return out
  }
  private turnPage(key: string | null, side: Side) { if (!key) return; const wish = this.book.press(key); this.sounds.play(key.startsWith('hint') ? 'hint' : 'page'); this.acts.haptic(side, 0.25); this.grant(wish, side) }
  /** A press on something, by a trigger or a click. */
  private use(target: Target, side: Side, far = 0) {
    if (target.kind === 'door') this.acts.leave()
    else if (target.kind === 'aside') this.home?.aside.press(target.u, target.v, side)
    else if (target.kind === 'sign') this.goTo(this.home ? (target.alcove + (target.x < 0 ? 9 : 1)) % 10 : target.alcove)
    else if (target.kind === 'book') this.turnPage(keyAt(this.spots, target.u, target.v)?.id ?? null, side)
    else if (target.kind === 'pot') { if (!this.home && far > (this.acts.worn() ? 1.75 : 3.2)) { this.toPot(); return } const back = this.lab.takeBack(); if (back) { this.sounds.play('set'); this.ring = { x: 0, z: 0, t: 0 }; const e = elementOf(back)!; this.lab.globes.send(this.lab.globes.rise(back, this.lab.globes.isOut(e.slot) ? null : e.slot), 'home') } else this.stir() }
    else if (target.kind === 'portrait' || target.kind === 'pet' || target.kind === 'wisp') this.wonders.touch(target)
    else if (target.kind === 'loose') this.lab.toPot(target)
    else if (this.lab.globes.has(target.place)) { if (this.lab.toPot(target)) this.sounds.play('lift') }
    else if (target.place < ELEMENTS.length) {
      const e = ELEMENTS[target.place]!; if (this.lab.known(e.id)) return
      // The first press reads the riddle and opens the book at it; the next ones ask for its hints.
      if (this.riddle === target.place) { if (this.keeper.hintLevel(e.id) < 3) { this.keeper.hint(e.id); this.sounds.play('hint') } } else { this.riddle = target.place; this.sounds.play('page') }
      this.book.at(e.id); this.page?.read(e.id)
    }
  }

  // ---- A mouse or a finger on the page
  /** Where the pointer is: a ray in the world, and the spot on the canvas. */
  pointer(kind: 'move' | 'down' | 'up' | 'away', from: Vector3, way: Vector3, x: number, y: number): boolean {
    if (!this.isIn || this.worn || !this.built) return false
    if (kind === 'away') { if (this.mouse?.down?.held) this.lab.letGo('right'); this.mouse = null; return false }
    const at: Vec3 = [from.x - this.origin[0], from.y - this.root.position.y, from.z - this.origin[2]], to: Vec3 = [way.x, way.y, way.z], down = this.mouse?.down ?? null, held = down?.held, target = held ? null : this.lab.aim(at, to)?.target ?? null
    this.mouse = { from: at, way: to, target, down }; this.canvas.style.cursor = held ? 'grabbing' : target ? 'pointer' : ''
    if (kind === 'down') { this.sounds.wake(); if (!target) return false; this.mouse.down = { place: target, x, y, held: false }; return true }
    if (kind === 'move') { if (down && !held && Math.hypot(x - down.x, y - down.y) > 9 && (down.place.kind === 'loose' || down.place.kind === 'place' && this.lab.globes.has(down.place.place))) down.held = this.lab.grab(down.place, 'right'); return !!down }
    if (!down) return false
    this.mouse.down = null
    if (held) { const over = this.lab.aim(at, to)?.target, globe = this.lab.globes.heldBy('right'); if (globe && over?.kind === 'pot') this.lab.toPot({ kind: 'loose', globe }); else this.lab.letGo('right') }
    else if (target && same(target, down.place)) this.use(target, 'right', 0)
    return true
  }
  private mouseHand(): Hand[] { const m = this.mouse; if (!m?.down?.held) return []; const reach = Math.min(1.25, Math.max(0.55, (m.from[1] - 1.05) / Math.max(0.05, -m.way[1]))), yaw = Math.atan2(m.way[0], m.way[2]); return [{ side: 'right', at: [m.from[0] + m.way[0] * reach, m.from[1] + m.way[1] * reach, m.from[2] + m.way[2] * reach], turn: yawTurn(yaw), grip: true, busy: false }] }

  // ---- Every frame
  update(inside: boolean, camera: Camera | null, seconds: number, worn: boolean, awake: boolean) {
    if (inside !== this.isIn) { this.isIn = inside; this.root.setEnabled(inside); if (inside) { void this.prepare(); this.life = this.liveliness() } else this.away() }
    if (!inside || !camera) return
    if (!this.built) this.build()
    this.worn = worn; this.page?.show(!worn); if (!awake) { this.sounds.hush(); return }
    const dt = Math.min(seconds, 0.1), { settings } = this.keeper, calm = settings.motion === 'reduced' || settings.motion === 'system' && this.acts.calm(); this.time += calm ? dt * 0.35 : dt
    if (worn || navigator.userActivation?.hasBeenActive) this.sounds.wake()
    this.sounds.level(settings.muted || this.home?.quiet() ? 0 : settings.music * (this.home ? 0.6 : 1), settings.muted ? 0 : settings.effects); if (this.heard !== this.lab.count()) { this.heard = this.lab.count(); this.sounds.hear(new Set([...this.keeper.found].filter(id => this.lab.known(id)))) }
    if (worn) this.lab.update(dt, this.handsWork()); else { this.hands = []; this.lab.update(dt, this.mouseHand()) }
    const eye = camera.globalPosition, ahead = camera.getForwardRay(1).direction, at: Vec3 = [eye.x - this.origin[0], eye.y - this.origin[1], eye.z - this.origin[2]]
    const held = (['left', 'right'] as const).map(side => this.lab.globes.heldBy(side)).filter(g => g !== null && g !== undefined).sort((a, b) => b.stir - a.stir)[0]
    this.wonders.held(held?.element ?? null, held?.stir ?? 0, dt); this.wonders.update(dt, at, [ahead.x, ahead.y, ahead.z], new Date().getHours()); this.happen(calm); this.fly(dt)
    this.colors(dt, calm); this.write(at, [ahead.x, ahead.y, ahead.z]); this.words(at); this.steam(dt, calm); this.pictures.update(); this.page?.update()
    if (this.home) { this.canvas.dataset.homeLabFound = String(this.lab.count()); this.canvas.dataset.homeLabStage = this.lab.pot.now.stage; return }
    this.canvas.dataset.labFound = String(this.lab.count()); this.canvas.dataset.labStage = this.lab.pot.now.stage; this.canvas.dataset.labRoom = this.state
  }
  private heard = -1
  private say(line: string, more: string, seconds = 6) { this.toast = { line, more, left: seconds }; this.page?.tell(line, more) }
  /** What has just happened, for the eyes, ears and hands. */
  private happen(calm: boolean) {
    const { pot, racks } = this.lab.stage
    for (const hap of this.lab.haps.splice(0)) {
      if (hap.kind === 'answer') {
        const { result } = hap; if (!('element' in result)) { this.sounds.play('nothing'); this.burst([0, pot.brew + 0.05, 0], [0.55, 0.52, 0.5], calm ? 4 : 14, 0.7); this.both(0.3); continue }
        const tone = rgb(lookOf(result.element).bright); this.sounds.play(hap.fresh ? 'discovery' : result.kind === 'recipe' ? 'recipe' : 'again'); if (hap.fresh) this.turnTo(elementOf(result.element)!.alcove); this.burst([0, pot.brew + 0.1, 0], tone, hap.fresh ? calm ? 12 : 54 : 10, hap.fresh ? 1.9 : 0.9); this.both(hap.fresh ? 0.9 : 0.35); if (hap.fresh) this.pictures.want(result.element, true); this.ring = { x: 0, z: 0, t: 0 }
      } else if (hap.kind === 'filled') { this.say(COLLECTIONS[hap.alcove]!.name, 'All thirty are on their shelves.', 7); this.sounds.play('shelf'); this.extras.celebrate(hap.alcove); this.both(0.8); const rack = racks.find(r => r.alcove === hap.alcove); if (rack) this.burst(rackPoint(rack, 0.45, 0, 1.3), TINTS[hap.alcove]!.map(v => Math.min(1, v * 1.8)) as Vec3, calm ? 10 : 40, 1.5) }
      else if (hap.kind === 'break') { this.sounds.play('smash'); this.shatter(hap.at, hap.element, calm); this.both(0.5); this.broke = hap.at; this.wonders.broken(hap.element) }
      else if (hap.kind === 'splash') { this.sounds.play('plop'); this.ring = { x: hap.at[0], z: hap.at[2], t: 0 }; this.burst([hap.at[0], pot.brew + 0.03, hap.at[2]], rgb(lookOf(hap.element).bright), calm ? 3 : 10, 0.8); this.both(0.35) }
      else if (hap.kind === 'full') this.sounds.play('nothing')
      else if (hap.kind === 'take') { this.sounds.play('lift'); if (hap.side) this.acts.haptic(hap.side, 0.3) }
      else if (hap.kind === 'home' || hap.kind === 'rest') this.sounds.play('set')
    }
    for (const news of this.wonders.news.splice(0)) {
      if (news.kind === 'say') this.say(news.line, news.more)
      else if (news.kind === 'sound') this.sounds.play(news.sound)
      else if (news.kind === 'page') this.later.push({ line: 'You found a page', more: news.name + '. It is in the Grimoire, under Notes.' })
      else if (news.kind === 'spell') { this.both(0.6); if (news.spell === 'gold') this.spread.set(...this.broke, 0); else if (news.spell === 'disco') this.sounds.dance(news.seconds) }
      else if (news.kind === 'open') this.both(0.3)
    }
    if (!this.toast) { const next = this.later.shift(); if (next) this.say(next.line, next.more, 5) }
    // An honor waits until what was made has been read.
    const { stage } = this.lab.pot.now, badge = stage === 'brewing' || stage === 'showing' ? undefined : this.keeper.earned.shift(), a = badge ? LAB_ACHIEVEMENTS.find(x => x.id === badge) : null
    if (a) { if (this.toast) this.keeper.earned.unshift(badge!); else { this.toast = { line: a.name, more: a.requirement + '.', left: 5 }; this.sounds.play('badge'); this.page?.tell('You earned ' + a.name) } }
  }
  private both(strength: number) { if (this.worn) for (const h of this.hands) this.acts.haptic(h.side, strength) }
  private burst(at: Vec3, tint: Vec3, n: number, speed: number) { for (let i = 0; i < n; i++) { if (this.sparks.length >= SPARKS) this.sparks.shift(); const a = Math.random() * Math.PI * 2, k = Math.random(), all = 0.7 + Math.random() * 0.9; this.sparks.push({ at: [at[0] + Math.cos(a) * 0.1 * k, at[1], at[2] + Math.sin(a) * 0.1 * k], v: [Math.cos(a) * k * speed * 0.55, speed * (0.7 + Math.random() * 0.7), Math.sin(a) * k * speed * 0.55], tint: mixed(tint, [1, 0.95, 0.8], Math.random() * 0.5), left: all, all, size: 0.02 + Math.random() * 0.03 }) } }
  private shatter(at: Vec3, element: string, calm: boolean) {
    const own = lookOf(element), tone = rgb(own.bright), n = calm ? 8 : 22
    for (let i = 0; i < n; i++) { while (this.bits.filter(b => !b.foot).length >= SHARDS) this.bits.splice(this.bits.findIndex(b => !b.foot), 1); const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), d: Vec3 = [r * Math.cos(a), u, r * Math.sin(a)]; this.bits.push({ at: [at[0] + d[0] * 0.05, at[1] + d[1] * 0.05, at[2] + d[2] * 0.05], v: [d[0] * (0.5 + Math.random()), Math.abs(d[1]) * 1.5 + 0.4, d[2] * (0.5 + Math.random())], turn: [0, 0, 0, 1], spin: [Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 14 - 7], size: 0.03 + Math.random() * 0.045, tint: [...mixed([0.8, 0.88, 0.92], tone, 0.35 + Math.random() * 0.4), 1], left: 2.4 + Math.random() * 0.8, foot: false }) }
    const feet = this.bits.filter(b => b.foot); if (feet.length >= MOST) this.bits.splice(this.bits.indexOf(feet[0]!), 1)
    this.bits.push({ at: [at[0], Math.max(this.under(at) + 0.02, at[1] - 0.12), at[2]], v: [Math.random() - 0.5, 0.9, Math.random() - 0.5], turn: [0, 0, 0, 1], spin: [5, 1, 4], size: 1, tint: [...TINTS[elementOf(element)!.alcove]!, 0.55], left: 2.6, foot: true }); this.burst(at, tone, calm ? 3 : 14, 0.8)
  }
  /** What splinters come to lie on. */
  private under(at: Vec3) { return this.home ? this.lab.stage.ground.floor([at[0], at[1] + 0.06, at[2]]) : 0 }
  private fly(dt: number) {
    for (const s of this.sparks) { s.left -= dt; s.v[1] -= 1.4 * dt; for (let i = 0; i < 3; i++) { s.v[i]! *= 1 - 0.9 * dt; s.at[i]! += s.v[i]! * dt } } for (let i = this.sparks.length; i--;) if (this.sparks[i]!.left <= 0) this.sparks.splice(i, 1)
    for (const b of this.bits) {
      b.left -= dt; b.v[1] -= 7 * dt; for (let i = 0; i < 3; i++) b.at[i]! += b.v[i]! * dt; const low = (b.foot ? 0.05 : 0.006) + this.under(b.at), into = this.home ? this.lab.stage.ground.wall(b.at, 0.03) : null, l = Math.hypot(b.at[0], b.at[2]), wall = LAB.apothem - 0.05
      if (b.at[1] < low) { b.at[1] = low; b.v = [b.v[0] * 0.5, Math.abs(b.v[1]) * 0.25, b.v[2] * 0.5]; b.spin = b.spin.map(v => v * 0.45) as Vec3 } if (into) { const d = b.v[0] * into[0] + b.v[2] * into[2]; if (d < 0) { b.v[0] -= into[0] * d * 1.3; b.v[2] -= into[2] * d * 1.3 } } else if (!this.home && l > wall) { b.at[0] *= wall / l; b.at[2] *= wall / l; b.v[0] *= -0.3; b.v[2] *= -0.3 }
      const q = turnBy([b.spin[0] * dt / 2, b.spin[1] * dt / 2, b.spin[2] * dt / 2, 1], b.turn), k = Math.hypot(...q); b.turn = q.map(v => v / k) as Turn
    }
    for (let i = this.bits.length; i--;) if (this.bits[i]!.left <= 0) this.bits.splice(i, 1)
  }
  private colors(dt: number, calm: boolean) {
    const { now } = this.lab.pot, look = (id: string) => { const l = lookOf(id); return [rgb(l.bright), rgb(l.deep)] as const }; let bright: Vec3 = [0.40, 0.86, 0.42], deep: Vec3 = [0.05, 0.22, 0.12], glow = 0.34
    if (now.stage === 'one') { [bright, deep] = look(now.first).map(v => [...v] as Vec3) as [Vec3, Vec3]; glow = 0.5 } else if (now.stage === 'brewing') { const a = look(now.first), b = look(now.second), k = 0.5 + 0.5 * Math.sin(this.time * 9); bright = mixed(a[0], b[0], k); deep = mixed(a[1], b[1], 1 - k); glow = 0.5 + this.lab.pot.heat * 0.6 } else if (now.stage === 'showing') { if ('element' in now.result) { [bright, deep] = look(now.result.element).map(v => [...v] as Vec3) as [Vec3, Vec3]; glow = 0.8 } else { bright = [0.46, 0.44, 0.42]; deep = [0.13, 0.12, 0.13]; glow = 0.3 } }
    const k = Math.min(1, dt * (calm ? 2 : 5)); this.bright = mixed(this.bright, bright, k); this.deep = mixed(this.deep, deep, k); this.glow += (glow - this.glow) * k; this.life += (this.liveliness() - this.life) * Math.min(1, dt * 0.7); this.ring.t += dt
    const f = calm ? 1 : 1 + 0.018 * Math.sin(this.time * 7.3) + 0.014 * Math.sin(this.time * 12.9 + 1) , m = Math.max(...this.bright, 0.2)
    this.looks.tell(this.time, [this.bright[0] / m, this.bright[1] / m, this.bright[2] / m, this.glow], this.life, f); this.spread.w += dt * (calm ? 9 : 2.1); this.looks.charm(this.spell.set(this.wonders.strength('gold'), this.wonders.strength('snow'), this.wonders.strength('disco'), 0), this.spread)
    const b = this.brew.material; b.setVector3('bright', new Vector3(...this.bright)); b.setVector3('deep', new Vector3(...this.deep)); b.setFloat('heat', calm ? this.lab.pot.heat * 0.3 : this.lab.pot.heat); b.setVector4('ring', { x: this.ring.x, y: this.ring.z, z: this.ring.t, w: 0 } as never)
  }
  private broke: Vec3 = [0, 1, 0]; private readonly spell = new Vector4()
  private write(at: Vec3, ahead: Vec3) {
    const { lab } = this, { globes } = lab, { racks } = lab.stage, seen = racksInView(racks, at, ahead), { settings } = this.keeper
    const lit = new Map<number, number>(), litLoose = new Set<Loose>(); for (const t of this.worn ? [this.aims.left.target, this.aims.right.target] : [this.mouse?.target ?? null]) { if (t?.kind === 'place') lit.set(t.place, 1); else if (t?.kind === 'loose') litLoose.add(t.globe) }
    const since = this.time - this.turnedAt; let growing = since < 0.9; for (let i = 0; i < globes.places.length; i++) if (globes.standing[i] && globes.grown[i]! > 0 && globes.grown[i]! < 1) { growing = true; break }
    // Which are close enough for their large pictures: the ones pointed at, then the workbench's.
    const large = (id: string, want: boolean) => this.pictures.find(id, want)
    const near = [...lit.keys()].join()
    this.filled.clear(); let sides = 0; for (const c of COLLECTIONS) if (c.elementIds.every(id => this.lab.known(id) && globes.standing[elementOf(id)!.slot])) { this.filled.add(c.alcove); sides |= 1 << alcoveSide(c.alcove) }
    for (const { mesh } of this.parts) (mesh.material as ShaderMaterial).setFloat('full', this.home ? 0 : sides)
    const stamp = growing ? '' : [seen, near, this.keeper.version, globes.standing.slice(ELEMENTS.length).join(), sides, this.shelfMask(), settings.contrast, this.wordsLeft].join()
    if (!stamp || stamp !== this.stamp || this.time - this.lastBeat > 0.25) {
      this.stamp = stamp; this.lastBeat = this.time
      if (seen !== this.seen) { this.seen = seen; const shelves = this.parts.find(p => p.of === 'shelves')!.crowd!; shelves.begin(); for (const rack of racks) if (seen >> rack.alcove & 1) shelves.add(placed(rackPoint(rack, LAB.apothem, 0, 0), yawTurn(rack.yaw), rack.size), 0); shelves.end() }
      const { feet, glass, plates, slabs } = this; for (const c of [feet, glass, plates, slabs]) c.begin()
      for (let i = 0; i < globes.places.length; i++) {
        const shelf = i < ELEMENTS.length, alcove = shelf ? ELEMENTS[i]!.alcove : -1; if (shelf && !(seen >> alcove & 1)) continue
        const base = this.base[i]!, id = globes.standing[i], glow = lit.get(i) ?? 0, slot = id ? elementOf(id)!.slot : i, words = tileOf(WORDS, slot), done = this.wordsDone[slot]! >= 0 ? 1 : 0
        if (id) {
          const grown = globes.grown[i]!; this.pictures.want(id, glow > 0)
          if (grown > 0) {
            const look = lookOf(id), tint = [...rgb(look.bright), this.filled.has(alcove) ? 2 : 1], wood = [...TINTS[elementOf(id)!.alcove]!, 0.8], picture = large(id, glow > 0 || !shelf), come = shelf ? Math.min(1, Math.max(0.001, since * 4 - i % 6 * 0.25 - Math.floor(i % 30 / 6) * 0.15)) : 1, size = (1 - (1 - grown) * (1 - grown)) * come; let m: Float32Array = base.feet
            if (size < 1) { m = OUT; for (let k = 0; k < 16; k++) m[k] = base.feet[k]! * (k < 12 ? size : 1) }
            feet.add(m, 0, [1, glow, 0, 0], wood); glass.add(m, 0, picture.pick, [grown, glow, 0, picture.large ? 1 : 0], tint)
          }
          plates.add(base.plate, 0, [words[0], words[1], words[2], words[3] * WORDS.name / WORDS.high], [0, glow, settings.contrast ? 1 : 0, this.wordsDone[slot] === 1 ? 1 : 0])
        } else if (shelf) slabs.add(base.slab, 0, words, [1, glow || (this.riddle === i ? 0.6 : 0), settings.contrast ? 1 : 0, this.wordsDone[slot] === 0 ? done : 0])
      }
      for (const c of [feet, glass, plates, slabs]) c.end()
    }
    // The few that are out of their places, every frame.
    const { freeFeet, freeGlass } = this; freeFeet.begin(); freeGlass.begin()
    for (const g of globes.loose) {
      const look = lookOf(g.element), picture = large(g.element, true), glow = litLoose.has(g) ? 1 : g.going === 'rise' ? 0.35 : 0, wood = [...TINTS[elementOf(g.element)!.alcove]!, 0.8], own = g.from === null ? 1 : globes.places[g.from]!.size ?? 1, size = g.going === 'home' && g.from === null ? Math.max(0.01, 1 - g.t * 1.8) : own < 1 && g.going === 'home' ? 1 - (1 - own) * Math.min(1, g.t * 2.2) : own < 1 && g.going === 'come' && far(g.begin, globes.places[g.from!]!.at) < 0.05 ? own + (1 - own) * Math.min(1, g.t * 4) : g.going === 'rise' ? Math.min(1.35, 0.3 + g.t * 1.2) : 1
      this.pictures.want(g.element, true); placed(g.at, g.turn, size); freeFeet.add(OUT, 0, [1, glow, 0, 0], wood); freeGlass.add(OUT, 0, picture.pick, [g.going === 'rise' ? Math.min(1, 0.35 + g.t * 0.6) : 1, glow, g.stir, picture.large ? 1 : 0], [...rgb(look.bright), 1])
    }
    freeFeet.end(); freeGlass.end()
    this.shardCrowd.begin(); this.bitFeet.begin(); for (const b of this.bits) { placed(b.at, b.turn, b.size * Math.min(1, b.left * 2.5)); (b.foot ? this.bitFeet : this.shardCrowd).add(OUT, 0, [1, 0, 0, 0], b.tint) } this.shardCrowd.end(); this.bitFeet.end()
  }
  private marked: { lights: readonly Vec3[]; fits: boolean } | null = null
  private shelfMask() { const { globes } = this.lab; let h = 0; for (let i = 0; i < globes.places.length; i++) if (globes.grown[i]! >= 1) h = (h * 31 + i + 7) | 0; return h }
  private pointed() { return this.worn ? [this.aims.left.target, this.aims.right.target] : [this.mouse?.target ?? null] }
  private steam(dt: number, calm: boolean) {
    const { dabs } = this, { pot, racks } = this.lab.stage, k = pot.inner / 0.37; dabs.begin();
    // At home the candles turn with the cauldron they hang about.
    const s = Math.sin(this.facing), c = Math.cos(this.facing);
    (this.home ? HOME_CANDLES : CANDLES).forEach(([x, y, z, size], i) => { placed([c * x + s * z, y, c * z - s * x], EMPTY, 1); dabs.add(OUT, 0, [size, 0, i * 1.7, 0.95 + (calm ? 0 : 0.05 * Math.sin(this.time * 11 + i * 2))], [1, 0.8, 0.45, 1]) })
    const heat = this.lab.pot.heat, n = calm ? 4 : 9; for (let i = 0; i < n; i++) { const t = (this.time * (0.13 + heat * 0.25) + i / n) % 1, a = i * 2.4 + this.time * 0.15; placed([Math.cos(a) * (0.10 + t * 0.14) * k, pot.brew + 0.05 + t * 0.62 * k, Math.sin(a) * (0.10 + t * 0.14) * k], EMPTY, 1); dabs.add(OUT, 0, [(0.20 + t * 0.34) * k, 1, i * 3.1, (0.12 + heat * 0.16) * Math.sin(t * Math.PI)], [...mixed(this.bright, [1, 1, 1], 0.45), 1]) }
    for (const s of this.sparks) { placed(s.at, EMPTY, 1); dabs.add(OUT, 0, [s.size * 2.4, 2, 0, Math.min(1, s.left / s.all * 1.6)], [...s.tint, 1]) }
    if (this.marked) { const { lights, fits } = this.marked; for (const at of lights.slice(0, GHOST)) { placed([at[0] - this.origin[0], at[1] - this.origin[1], at[2] - this.origin[2]], EMPTY, 1); dabs.add(OUT, 0, [0.075, 2, 0, 0.9], fits ? [1, 0.82, 0.42, 1] : [0.95, 0.3, 0.25, 1]) } }
    const pointed = this.pointed(); this.extras.update(dt, this.time, calm, what => pointed.some(t => what === 'portrait' ? t?.kind === 'portrait' : t?.kind === 'pet' && t.pet === what), racks.filter(r => this.filled.has(r.alcove)), (at, size, kind, tint, much) => { placed(at, EMPTY, 1); dabs.add(OUT, 0, [size * 2.4, kind, 0, much], [...tint, 1]) }); dabs.end()
  }

  // ---- Words
  private wordsLeft = ELEMENTS.length
  private words(at: Vec3) {
    const { lab, keeper } = this, grow = keeper.settings.textSize === 'huge' ? 1.4 : keeper.settings.textSize === 'large' ? 1.2 : 1
    // A few places a frame, those in sight first.
    if (this.wordsLeft || this.toldVersion !== keeper.version) {
      this.toldVersion = keeper.version; let left = 0, done = 0; const c = this.ink()
      for (const pass of [1, 0]) for (const e of ELEMENTS) { if ((this.seen >> e.alcove & 1) !== pass) continue; const found = lab.known(e.id) ? 1 : 0; if (this.wordsDone[e.slot] === found) continue; if (done >= 10) { left++; continue } done++; paintPlace(c, WORDS.wide, WORDS.high, WORDS.name, e.slot, !!found); const data = c.getImageData(0, 0, WORDS.wide, WORDS.high).data, one = new Uint8Array(WORDS.wide * WORDS.high); for (let i = 0; i < one.length; i++) one[i] = data[i * 4]!; this.pictures.words.write(e.slot, one); this.wordsDone[e.slot] = found } this.wordsLeft = left; if (done) this.stamp = ''
      let changed = false; COLLECTIONS.forEach((c2, a) => { const n = c2.elementIds.filter(id => lab.known(id)).length; if (this.signsDone[a] === n) return; this.signsDone[a] = n; changed = true; paintSign(this.signPage.getContext() as CanvasRenderingContext2D, a * SIGN.py, SIGN.px, SIGN.py, c2.name, n, c2.elementIds.length, !!this.home) }); if (changed) this.signPage.update(false)
    }
    this.signs.begin(); const pointed = this.pointed(); for (const rack of lab.stage.racks) { const a = rack.alcove; placed(rackPoint(rack, PLAN.shelf.depth + 0.0165, 0, 1.925 - SIGN.high / 2), yawTurn(rack.yaw), rack.size); this.signs.add(OUT, 0, [0, a / 10, 1, 1 / 10], [0, pointed.some(t => t?.kind === 'sign' && t.alcove === a) ? 1 : 0, keeper.settings.contrast ? 1 : 0, 1]) } this.signs.end()
    // The book, when it has changed and somebody could read it.
    const over = this.worn ? this.aims.right.key ?? this.aims.left.key : this.mouse?.target?.kind === 'book' ? keyAt(this.spots, this.mouse.target.u, this.mouse.target.v)?.id ?? null : null, stamp = [this.book.turned, keeper.version, over, lab.secret, lab.pot.now.stage === 'brewing', this.pictures.version].join()
    if (stamp !== this.bookStamp && this.time - this.drew > 0.06) { this.bookStamp = stamp; this.drew = this.time; this.spots = setOut(this.book.leaves()); paintBook(this.leaves.page.getContext() as CanvasRenderingContext2D, this.spots, { grow, strong: keeper.settings.contrast, over, picture: id => this.pictures.picture(id) }); this.leaves.page.update(false) }
    // Over the cauldron, turned to whoever reads it.
    const idle = lab.pot.now.stage === 'empty' || lab.pot.now.stage === 'one'; if (this.toast && idle && (this.toast.left -= 1 / 60) <= 0) this.toast = null
    const say = idle ? this.toast ?? roomWords(lab) : roomWords(lab), told = say.line + '|' + say.more + grow + keeper.settings.contrast; if (told !== this.saying.told) { this.saying.told = told; paintSaying(this.saying.page.getContext() as CanvasRenderingContext2D, 1024, 347, say.line, say.more, grow, false, keeper.settings.contrast); this.saying.page.update(false) }
<<<<<<< HEAD
    this.saying.mesh.setEnabled(this.worn); { const up = lab.pot.now.stage === 'showing' && 'element' in lab.pot.now.result; this.saying.mesh.position.y = this.home ? up ? 0.90 : 0.62 : up ? 1.86 : 1.62 } if (this.home) this.saying.mesh.scaling.setAll(0.62); this.toEye(this.saying.mesh, at)
=======
    const made = lab.pot.now.stage === 'showing' && 'element' in lab.pot.now.result; this.saying.mesh.setEnabled(this.worn); this.saying.mesh.position.y = this.home ? made ? 0.90 : 0.62 : made ? 1.86 : 1.62; if (this.home) this.saying.mesh.scaling.setAll(0.62); this.toEye(this.saying.mesh, at)
>>>>>>> worker/alchemy-lab-words-apart
    for (const side of ['left', 'right'] as const) {
      const card = this.cards[side], t = this.worn ? this.aims[side].target : null, words = t && this.cardWords(t); card.mesh.setEnabled(!!words); if (!words || !t) continue
      const text = words.line + '|' + words.more + grow + keeper.settings.contrast; if (text !== card.told) { card.told = text; paintSaying(card.page.getContext() as CanvasRenderingContext2D, 768, 451, words.line, words.more, grow, true, keeper.settings.contrast); card.page.update(false) }
      const p = t.kind === 'place' ? lab.globes.places[t.place]!.at : t.kind === 'loose' ? t.globe.at : this.curioAt(t) ?? [0, lab.stage.pot.top, 0] as Vec3, far = Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]), k = Math.min(0.34, far * 0.25) / far, size = Math.min(1.5, Math.max(0.62, far * 0.85)); card.mesh.position.set(p[0] + (at[0] - p[0]) * k, p[1] + (at[1] - p[1]) * k + 0.20 + 0.135 * size, p[2] + (at[2] - p[2]) * k); card.mesh.scaling.setAll(size); this.toEye(card.mesh, at)
<<<<<<< HEAD
=======
      // What has just been made has its name and its line over it: nothing at the end of a hand is written across them.
      if (made && Math.abs(card.mesh.rotation.x - this.saying.mesh.rotation.x) < 0.3 && Math.abs(Math.sin((card.mesh.rotation.y - this.saying.mesh.rotation.y) / 2)) < 0.25) card.mesh.setEnabled(false)
>>>>>>> worker/alchemy-lab-words-apart
    }
  }
  private toldVersion = -1; private drew = -1; private inkPaper: CanvasRenderingContext2D | null = null
  private ink() { if (!this.inkPaper) { const c = document.createElement('canvas'); c.width = WORDS.wide; c.height = WORDS.high; this.inkPaper = c.getContext('2d', { willReadFrequently: true })! } return this.inkPaper }
  private toEye(mesh: Mesh, at: Vec3) { const x = mesh.position.x - at[0], y = mesh.position.y - at[1], z = mesh.position.z - at[2]; mesh.rotation.set(-Math.atan2(y, Math.hypot(x, z)), Math.atan2(x, z), 0) }
  private curioAt(t: Target): Vec3 | null { if (t.kind === 'wisp') return this.wonders.lightAt(); const { nook } = this.wonders; if (t.kind === 'pet') { const { at, reach } = nook.perches[t.pet]; return [at[0], at[1] + (t.pet === 'bat' ? 0 : reach), at[2]] } if (t.kind === 'sign') { const rack = this.lab.stage.racks.find(r => r.alcove === t.alcove); return rack ? rackPoint(rack, PLAN.shelf.depth, t.x * 0.3, 1.74) : null } return t.kind === 'portrait' && nook.portrait ? [nook.portrait.at[0], nook.portrait.at[1] - 0.52, nook.portrait.at[2]] : null }
  /** What the card at the end of a hand says. */
  private cardWords(t: Target): { line: string; more: string } | null {
    if (t.kind === 'place') {
      const e = this.lab.elementAt(t.place); if (!e) return null
      if (!this.lab.known(e.id)) { if (t.place >= ELEMENTS.length) return null; const hints = this.keeper.hints(e.id); return { line: e.riddle, more: this.riddle === t.place || hints.length ? hints.length ? hints.at(-1)!.text : 'Press again for a hint.' : '' } }
      return { line: e.name, more: this.riddle === null && this.keeper.newest.length < 6 ? 'Trigger: into the cauldron. Grip: take it.' : '' }
    }
    if (t.kind === 'loose') return { line: elementOf(t.globe.element)?.name ?? '', more: '' }
    if (t.kind === 'portrait' || t.kind === 'pet' || t.kind === 'wisp') return { line: this.wonders.words(t), more: '' }
    if (t.kind === 'sign' && this.home) return { line: COLLECTIONS[(t.alcove + (t.x < 0 ? 9 : 1)) % 10]!.name, more: '' }
    if (t.kind === 'pot' && this.lab.pot.now.stage === 'one') return { line: 'Take ' + (elementOf(this.lab.pot.now.first)?.name ?? 'it') + ' back', more: '' }
    return null
  }
  /** Where a place of the room is on the canvas, from 0 to 1, for its tests: null when it is behind whoever looks. */
  onScreen([x, y, z]: Vec3): { x: number; y: number } | null { const camera = this.scene.activeCamera; if (!camera) return null; const p = Vector3.TransformCoordinates(new Vector3(x + this.origin[0], y + this.origin[1], z + this.origin[2]), camera.getViewMatrix()); if (p.z < 0.05) return null; const q = Vector3.TransformCoordinates(p, camera.getProjectionMatrix()); return { x: 0.5 + q.x / 2, y: 0.5 - q.y / 2 } }
  /** How the room was drawn just now, for its tests and its budget. */
  get drawn() { return { feet: this.feet?.count ?? 0, glass: this.glass?.count ?? 0, plates: this.plates?.count ?? 0, slabs: this.slabs?.count ?? 0, seen: this.seen, bits: this.bits.length, sparks: this.sparks.length, waiting: (this.pictures?.waiting ?? 0) + this.wordsLeft, state: this.state } }
  dispose() { this.away(); if (!this.home) this.sounds.close(); if (this.built) { this.page?.dispose(); this.extras.dispose(); this.looks.dispose(); this.signPage.dispose(); this.window?.page.dispose(); for (const c of [this.leaves, this.saying, this.cards.left, this.cards.right]) c.page.dispose() } this.root.dispose(false, false) }
}
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
function same(a: Target | null, b: Target | null) { return !!a && !!b && a.kind === b.kind && (a.kind !== 'aside' || (a.u < 0.5) === ((b as typeof a).u < 0.5) && Math.floor(a.v * 9) === Math.floor((b as typeof a).v * 9)) && (a.kind !== 'place' || a.place === (b as typeof a).place) && (a.kind !== 'loose' || a.globe === (b as typeof a).globe) && (a.kind !== 'sign' || a.alcove === (b as typeof a).alcove) && (a.kind !== 'pet' || a.pet === (b as typeof a).pet) }
