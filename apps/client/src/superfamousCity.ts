// Slime City in the headset and on the page (t-053; the owner on 2026-12-23: "the
// city in Superfamous should be slime city"): six crews' streets of screens, slime
// and bad ideas (docs/slime-city-streets.md), with Superfamous far above the smog,
// where it need not look. Every visitor has powers: the grip moves you and the trigger does things. What stands where, how
// each power behaves and what has been found are pure packages
// (packages/superfamous); this file draws them and passes input in.
// Nothing here is sent to a room: the city is each visitor's own.
import { bindings } from './rebind'
import { Buffer, Color3, DynamicTexture, Mesh, MeshBuilder, Quaternion, Ray, StandardMaterial, Texture, TransformNode, Vector3, VertexBuffer, VertexData } from '@babylonjs/core'
import type { SubMesh, AbstractMesh, BaseTexture, InstancedMesh, Node, PickingInfo, Scene, ShaderMaterial } from '@babylonjs/core'
import { OUCH } from '../../../packages/superfamous/brands.ts'
import { AIRSHIP, CAFE, CITY, EYE, HEART, HEIGHTS, RAIL, cityPlan, dice, liftAt } from '../../../packages/superfamous/plan.ts'
import type { CityPlan, Gate, Panel, Part, Power, Vec3 } from '../../../packages/superfamous/plan.ts'
import { castCity, castGround, castThing } from '../../../packages/superfamous/shape.ts'
import type { Cast } from '../../../packages/superfamous/shape.ts'
import { STREET_LIGHT } from '../../../packages/superfamous/set.ts'
import type { Square } from '../../../packages/superfamous/set.ts'
import { Solids } from '../../../packages/superfamous/solids.ts'
import { FLY, fistWish, glide, reachOf, stickWish, tunnel } from '../../../packages/superfamous/flight.ts'
import { FireField, Palm, airshipAt } from '../../../packages/superfamous/fire.ts'
import type { FireEvent } from '../../../packages/superfamous/fire.ts'
import { BLOCK, BREATH, Critics, CRITICS, Kit, POWERS, Quarry, SPELLS, atMouth, breathInto, breathOn } from '../../../packages/superfamous/powers.ts'
import type { Block } from '../../../packages/superfamous/powers.ts'
import type { Spell } from '../../../packages/superfamous/runes.ts'
import { Body, Course, GAMES, units, JET, MOVES, MOVE_ORDER, RING, RUN, SWING, Scores, Streak, flyOn, shoot, thrust, yank } from '../../../packages/superfamous/moves.ts'
import type { Game, Move, Push, Rope } from '../../../packages/superfamous/moves.ts'
import { ARMS, Carry, Spares } from '../../../packages/superfamous/arms.ts'
import { CitySpares } from './citySpares'
import { bow, clear, perch, spring, LEAP, Steady } from '../../../packages/superfamous/leap.ts'
import type { Perch } from '../../../packages/superfamous/leap.ts'
import { FAME, Loadout, SLOTS, SLOT_OF, ACT_ORDER, inSlot } from '../../../packages/superfamous/slots.ts'
import type { Act, Slot } from '../../../packages/superfamous/slots.ts'
import { BLINK, SIZE, Stretch, blinkBeside, blinkTo, dash, dashOf, roomFor } from '../../../packages/superfamous/wild.ts'
import { GIANT, SPURTS, Stride, grow, handsOf, heightOf, paceOf } from '../../../packages/superfamous/giant.ts'
import { EPITAPHS, placeAt, places } from '../../../packages/superfamous/places.ts'
import { WHEEL, WISPS, outskirts } from '../../../packages/superfamous/outskirts.ts'
import { curio } from '../../../packages/superfamous/curio.ts'
import { pond } from '../../../packages/superfamous/pond.ts'
import { observatory } from '../../../packages/superfamous/observatory.ts'
import { outfall } from '../../../packages/superfamous/outfall.ts'
import { sluice } from '../../../packages/superfamous/sluice.ts'
import type { Place } from '../../../packages/superfamous/places.ts'
import { LAB_RIFT, TOWN_RIFT } from '../../../packages/wasteland/rift.ts'
import { WasteRift } from './wasteRift'
import { ARRIVAL, AVENUES, PLACES, placeOf, spotOf } from '../../../packages/superfamous/town.ts'
import type { Avenue, Spot, TownPlace } from '../../../packages/superfamous/town.ts'
import { RUSH } from '../../../packages/superfamous/rush.ts'
import { GRAB, Hunt } from '../../../packages/superfamous/hunt.ts'
import { DUSK, GROUND, PLACES_SHEET, TICKER_SIZE, paintDusk, paintGround, paintPlaces, paintTicker, placeCell } from './cityArt'
import { AD_CELLS, AD_COUNT, BIG_ADS, DISPLAY, FINALE_CELL, FRONTS, PAPERS, SHEET, SHOUT_CELL, billCell, bladeCell, civicCell, drawShout, frontCell, paintAds, paintFronts, paintPapers, paintSigns, signCell } from './streetArt'
import type { Cell, Ctx } from './streetArt'
import { cityMovers } from './cityMovers'
import { OUTSKIRTS_SHEET, outskirtCell, paintOutskirts, wheelParts, wispParts } from './outskirtsArt'
import { drawnTiles, plainTiles } from './streetTiles'
import { cityNoticePose } from './cityNoticePose'
import { flameMaterial, glowMaterial, groundMaterial, paperMaterial, screenMaterial, skyMaterial, smogMaterial, wallMaterial } from './cityShaders'
import { CityAudio } from './cityAudio'
import { ACTS, BOUTS, CityActs, SPELL_TONES, stretch } from './cityActs'
import type { BoutName } from './cityActs'
import { CityBillboards } from './cityBillboards'
import type { CityArt } from './cityBillboards'
import { CityDeck } from './cityDeck'
import { GiantBody } from './cityGiant'
import type { GiantHand } from './cityGiant'
import { FameMeter } from './cityMeter'
import type { MeterState } from './cityMeter'
import type { DeckPage, Tile } from './cityDeck'
import { CityTown } from './cityTown'
import type { PowerId, PowersView } from './powersTablet'
import { RushHour } from './rushHour'
import { ComfortVignette } from './comfortVignette'
import type { CityPictures } from './cityPictures'
import type { CitySet } from './citySet'
import { CITY_SPACE, SLIME_STAGE, cityPoint } from './spaceLayout'
import { HOUSE_SHUT } from '../../../packages/superfamous/townHouse.ts'
import { MANHOLE, cutShaft } from '../../../packages/superfamous/manhole.ts'
import type { Cut } from '../../../packages/superfamous/manhole.ts'
import { shaftMesh } from './manholeRide'

/** One tracked hand this frame, in world metres. `busy` is a hand holding the tablet or pointing at something that answers a trigger; `squeeze` is a grip that has hold of nothing else. */
export type CityHand = { side: 'left' | 'right'; at: Vector3; point: Vector3; squeeze: boolean; trigger: boolean; busy: boolean; /** Which way its back is up, and the end of its first finger. */ up?: Vector3; tip?: Vector3 | null }
export type CityStick = { x: number; y: number }
/** A on the right controller jumps; X on the left opens the powers with a tap and uses the big one when held. */
export type CityButtons = { a: boolean; deck: boolean; big: boolean; /** The hand that has the tablet out. */ tablet: 'left' | 'right' | null }
export type CityKeys = { up: boolean; down: boolean; fast: boolean; line: boolean }
/** `admin` is whether this visitor may switch the hidden powers on. */
/** `face` turns the visitor to a heading, and `enter` takes them through the door of a room. */
export type CityTravel = { leave(): void; face(yaw: number): void; enter(place: TownPlace): void; haptic(side: 'left' | 'right', strength: number): void; admin(): boolean; tablet(): void }
type Holder = 'left' | 'right' | 'page'
/** What a held trigger is doing. */
type Doing = { kind: 'fire' } | { kind: 'stone'; block: Block; from: number } | { kind: 'ice' }

const SPARKS = 420
/** Nearest first, then the ground, the skyline and the sky: what a wall hides is then never painted. */
const later = (one: SubMesh) => (one.getMesh().metadata as { after?: number } | null)?.after ?? 0
export const nearFirst = (a: SubMesh, b: SubMesh) => later(a) - later(b)
const TRAIL: readonly Vec3[] = [[1, 0.85, 0.35], [1, 0.45, 0.75], [0.45, 0.85, 1]]
type Spark = { at: Vec3; way: Vec3; tone: Vec3; size: number; born: number; life: number; drag: number }
/** `own` is until when it shows something that no picture may cover. */
type Show = { ad: number; until: number; changed: number; hit: number; own: number }
type Tab = 'places' | 'powers' | 'games' | 'art'
const HOVER_KEY = 'holodeck-superfamous-hover'
/** While the powers are being tried out every one is switched on for everybody (owner direction 2026-12-23: "on by default for testing"), until an admin's All powers is turned off on this device. */
const ALL_POWERS_KEY = 'holodeck-superfamous-all-powers'
const TONES: readonly Vec3[] = [[1, 0.22, 0.62], [0.72, 1, 0.14], [0.24, 0.78, 1], [1, 0.52, 0.16], [0.7, 0.3, 1]]

/** How far off a tap on the page's picture still means the ground there, in metres. */
/** A leap to somewhere, `over` the higher end of its way. */
type Leap = Perch & { over: number }
const REACH_ON_PAGE = 40
/** How fast an arm comes back on a line to be reeled in, in metres a second. */
const PULL = 1.5

export class SuperfamousCity {
  readonly root: TransformNode
  /** The street: teleport and picks land on it. */
  readonly floor: Mesh
  readonly plan: CityPlan = cityPlan()
  /** Three places to fight in, apart from the plan the Blender set is made of. */
  readonly places = places()
  /** The farm and the wood, where nobody fights. */
  readonly outskirts = [...outskirts(), pond(), curio(), observatory()]
  /** Those, and the two that lead to no hunt: the sluice where the drains end, and the drain that ends at a beach. */
  private readonly edges = [...this.outskirts, sluice(), outfall()]
  /** Every game and room of the Holodeck, each at its own address. */
  readonly town: CityTown
  readonly solids = new Solids([...this.plan.solids, ...this.places.flatMap(place => place.solids), ...this.edges.flatMap(place => place.solids)])
  /** Where they are, once its fight has begun, and since when they have been away from it. */
  private visited: Place | null = null
  private strayed = -1
  /** Where the next frame puts them, feet. */
  private carried: Vec3 | null = null
  readonly hunt: Hunt
  readonly kit: Kit
  readonly quarry = new Quarry(this.solids)
  readonly critics = new Critics(this.plan.critics, this.solids)
  private readonly body = new Body()
  readonly scores: Scores
  /** One power for each slot. */
  readonly loadout: Loadout
  private picked: Move = 'jet'
  /** What the grip does: spare arms leap, and everybody else moves the way they chose. */
  private get move(): Move { return this.borne ? 'leap' : this.picked }
  /** Whether four more arms are doing the walking. */
  private get borne() { return this.acts?.big === 'arms' && this.size === 1 && !this.race }
  private readonly carry = new Carry()
  private readonly spares = new Spares()
  private limbs?: CitySpares
  private wasBorne = false
  private readonly ropes: Record<Holder, Rope | null> = { left: null, right: null, page: null }
  private readonly gripped = { left: false, right: false, page: false }
  private readonly from: Record<Holder, Vec3> = { left: [0, 0, 0], right: [0, 0, 0], page: [0, 0, 0] }
  private readonly tapped = { a: false, deck: false, big: false }
  /** How high these eyes are above their floor, in the headset's metres. */
  private tall = 1.65
  private hits = 0
  private wrist: { at: Vec3; way: Vec3 } | null = null
  /** The other hand's fingertip, and whether that hand is at something. */
  private finger: { at: Vec3; busy: boolean } | null = null
  /** A leap under way, the wall somebody hangs on, and the leap to make on landing. */
  private springing: { wall: Vec3 | null; at: Vec3; until: number } | null = null
  private clinging = -9
  private next: Leap | null = null
  private pace = 0
  private readonly course: Course
  private readonly streak = new Streak()
  private readonly deck: CityDeck
  /** Pictures from the visitor's folders, over the ads. */
  private readonly art: CityBillboards | null
  /** Whether letting go of the jetpack hangs still, and whether it has carried them up this time. */
  private hovers = false
  private aloft = false
  private hung = false
  private readonly rush: RushHour
  private readonly acts: CityActs
  /** The city's own time, which a visitor can slow. */
  private world = 0
  private tab: Tab = 'places'
  private street: Avenue = 'north'
  /** The room whose door they are in, until they have stepped out of it. */
  private doorway: TownPlace | null = null
  /** A run in progress: the floor it began on, the way across, the runner's own height, and how far off the street or down they are. */
  private race: { base: Vec3; right: Vec3; ahead: Vec3; high: number; up: number; rising: number; low: number; x: number; hidden: Node[]; cry: string; until: number } | null = null
  private ended: { game: Game; score: number; place: number | null } | null = null
  private missedAt = -9
  private dusk?: Mesh
  private ground?: ShaderMaterial
  private smog?: Mesh
  /** The lift they are standing in, until they have stepped out of it. */
  private lift: 'up' | 'down' | null = null
  private signPaper?: ShaderMaterial
  private adPaper?: ShaderMaterial
  private frontPaper?: ShaderMaterial
  /** How many times their own size the visitor is, and is becoming. The city stays as it is: their eyes go up and down in it. */
  private size = 1
  /** How high these eyes were when they were last their own size, and how high they are now, in the city's metres. */
  private stands = 1.65
  private stature = 1.65
  private readonly stride = new Stride()
  private giant?: GiantBody
  private readonly fists: GiantHand[] = []
  /** Whether the hand with the tablet needs the headset's own hands. */
  private handsFull = false
  private spurt: { from: number; next: number } | null = null
  /** How fast the eyes are going up or down by growing. */
  private rise = 0
  private readonly quakes: { at: Vec3; born: number; much: number }[] = []
  private meter?: FameMeter
  private wish = 1
  private readonly pull = new Stretch()
  private cramped = -9
  /** Where a squeezed hand would take them, how high a leap there goes, and the hand without its tremble. */
  private readonly walls: Record<Holder, Vec3 | null> = { left: null, right: null, page: null }
  private readonly aims: Record<Holder, Vec3 | null> = { left: null, right: null, page: null }
  private readonly overs: Record<Holder, number> = { left: 1, right: 1, page: 1 }
  private readonly steady: Record<Holder, Steady<Leap>> = { left: new Steady(), right: new Steady(), page: new Steady() }
  /** A zip under way, and until when somebody who came out of one in the air stays there. */
  private dashing: { from: Vec3; to: Vec3; since: number; long: number; side: Holder } | null = null
  private zipped = -9
  /** What each line would catch now, when each one was shot, and where its hand was a moment ago. */
  private readonly catches: Record<Holder, Vec3 | null> = { left: null, right: null, page: null }
  private readonly shotAt: Record<Holder, number> = { left: -9, right: -9, page: -9 }
  private readonly arms: Record<Holder, { at: number; hand: Vec3 }[]> = { left: [], right: [], page: [] }
  private readonly doing: { left: Doing | null; right: Doing | null; page: Doing | null } = { left: null, right: null, page: null }
  private readonly chill = new Map<string, number>()
  private breath: { from: Vec3; way: Vec3 } | null = null
  private shove = { until: 0, x: 0, z: 0 }
  private stood: Vec3 | null = null
  private immersive = false
  private pageRay: Ray | null = null
  private pageHeld = 0
  private pageDown = false
  /** The spell a click uses on the page. */
  private chosen: Power = 'fire'
  private sure = -9
  readonly field = new FireField(this.solids)
  readonly audio = new CityAudio()
  private readonly vignette: ComfortVignette
  private readonly palms = { left: new Palm(), right: new Palm() }
  private inside = false
  private built = false
  private work?: Generator<void>
  private seconds = 0
  private readonly still: Mesh[] = []
  private readonly textures: BaseTexture[] = []
  private wall!: ShaderMaterial
  private screens?: { mesh: Mesh; material: ShaderMaterial; uv: Float32Array; show: Float32Array; state: Show[] }
  private ads: DynamicTexture[] = []
  private ticker?: ShaderMaterial
  private sparks: Spark[] = []
  private sparkMesh?: { mesh: Mesh; positions: Float32Array; colors: Float32Array }
  private elements?: { shrines: Map<Power, TransformNode>; gates: Map<string, Mesh>; flames: ShaderMaterial; blocks: AbstractMesh[]; tomatoes: AbstractMesh[] }
  private moving?: { train: AbstractMesh[]; taxis: AbstractMesh[]; ship: TransformNode; drones: AbstractMesh[]; balls: AbstractMesh[]; orbs: AbstractMesh[]; beams: TransformNode[]; lines: AbstractMesh[]; hooks: AbstractMesh[]; hoops: AbstractMesh[]; spots: AbstractMesh[]; iris: AbstractMesh; heart: AbstractMesh; wheel: AbstractMesh; wisps: AbstractMesh[] }
  private readonly board: Mesh
  private readonly boardTexture: DynamicTexture
  private readonly arch: Mesh
  private readonly toast: Mesh
  private readonly toastTexture: DynamicTexture
  private toastUntil = 0
  private party = 0
  private shoutUntil = 0
  private lastEyes: Vec3 | null = null
  private trailAt = 0
  private drawnBoard = ''
  private picturesDrawn = -1

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly pictures: CityPictures, private readonly set: CitySet, private readonly travel: CityTravel, private readonly storage?: Storage, art?: CityArt) {
    this.hunt = new Hunt(this.plan.orbs, storage)
    this.kit = new Kit(storage, this.plan.gates)
    this.loadout = new Loadout(storage)
    this.shutGates()
    this.scores = new Scores(storage)
    this.course = new Course(this.plan.rings)
    this.root = new TransformNode('superfamous-city', scene)
    this.root.position.set(...CITY_SPACE.origin)
    this.floor = this.meshOf(cutShaft(castGround(this.plan, CITY_SPACE.ground, 68) as Cast & Cut, MANHOLE.city, MANHOLE.radius), 'walkable-floor-superfamous')
    // The same way round as in the room below, so that nobody is turned on the way.
    shaftMesh(scene, 'city', this.root, [MANHOLE.city[0], 0, MANHOLE.city[1]], SLIME_STAGE.yaw)
    this.floor.isPickable = true
    this.town = new CityTown({ scene, root: this.root, plan: this.plan, wall: () => this.wall, mesh: (cast, name) => this.meshOf(cast, name), thing: (name, parts) => this.thing(name, parts, 1)[0] as Mesh })
    for (const solid of this.town.plan.solids) this.solids.add(solid)
    this.vignette = new ComfortVignette(scene)
    this.deck = new CityDeck(scene)
    this.hovers = storage?.getItem(HOVER_KEY) === 'on'
    this.kit.all = storage?.getItem(ALL_POWERS_KEY) !== 'off'
    this.art = art ? new CityBillboards(scene, this.root, this.plan, art, storage) : null
    if (this.art) this.art.onChange = () => { if (this.deck.open && this.tab === 'art' && !this.ended) this.redeck(this.powerPage()) }
    this.rush = new RushHour(scene, (name, parts, count) => this.thing(name, parts, count), (name, list, sheet) => {
      const windows = sheet === 'fronts', mesh = this.quads('city-' + name, list, windows ? FRONTS.width : SHEET, windows ? FRONTS.height : SHEET)
      mesh.material = sheet === 'signs' ? this.signPaper! : windows ? this.frontPaper! : this.adPaper ??= this.paper('rush-ads', this.ads[1]!, 1.05)
      return mesh
    })
    this.rush.root.parent = this.root
    this.acts = new CityActs({
      scene, root: this.root, plan: this.plan, solids: this.solids, field: this.field, audio: this.audio,
      thing: (name, parts, count) => this.thing(name, parts, count), spark: (at, way, tone, size, life, drag) => this.spark(at, way, tone, size, life, drag),
      say: (text, seconds) => this.say(text, seconds), haptic: (side, strength) => travel.haptic(side, strength),
      crash: (at, normal) => this.struck({ kind: 'wall', at, normal, size: 1.5 }, this.lastEyes ?? at),
      quake: (at, much) => this.quake(at, much),
      tear: at => { for (const gate of this.plan.gates) if (gate.kind === 'paper' && !this.kit.opened.has(gate.id) && gate.solid.min.every((low, i) => at[i]! > low - 1.6 && at[i]! < gate.solid.max[i]! + 1.6)) this.openGate(gate) },
      places: this.places, famous: much => this.famous(much),
      shove: from => { const at = this.lastEyes, x = at ? at[0] - from[0] : 0, z = at ? at[2] - from[2] : 1, long = Math.hypot(x, z) || 1; if (this.size < 1.5) this.shove = { until: this.seconds + 0.25, x: x / long * 5, z: z / long * 5 } },
      finish: (game, score) => this.finish(game, score), taxis: () => this.moving?.taxis ?? [],
      // A shout in the air is also a way to go backwards.
      recoil: (way, power) => { if (!this.body.grounded) for (let i = 0; i < 3; i++) this.body.speed[i]! -= way[i]! * power * 7 },
    }, this.loadout, () => this.wall)
    this.acts.fame.endless = this.kit.all
    const panel = (name: string, place: Panel, width: number, height: number) => {
      const texture = new DynamicTexture(name, { width: 1024, height: height > 256 ? 1024 : 256 }, scene, true), mesh = this.quads(name, [{ panel: place, cell: [0, 0, width, height] }, ...(name === 'city-board' ? [{ panel: { ...place, yaw: place.yaw + Math.PI }, cell: [1, 1, 3, 3] as Cell }] : [])], 1024, height > 256 ? 1024 : 256)
      const material = paperMaterial(scene, name)
      material.setTexture('picture', texture); material.setVector2('shift', { x: 0, y: 0 } as never); material.backFaceCulling = name === 'city-board'
      mesh.material = material
      this.textures.push(texture)
      return { mesh, texture }
    }
    const board = panel('city-board', CAFE.board, 768, 540), arch = panel('city-arch', CAFE.arch, 512, 674), toast = panel('city-toast', { at: [0, 0, 0], yaw: Math.PI, width: 1.5, height: 0.375 }, 1024, 256)
    this.board = board.mesh; this.boardTexture = board.texture; this.arch = arch.mesh; this.toast = toast.mesh; this.toastTexture = toast.texture
    this.board.isPickable = this.arch.isPickable = true
    this.toast.parent = null; this.toast.renderingGroupId = 2; this.toast.setEnabled(false)
    this.drawArch(arch.texture)
    this.root.setEnabled(false)
    canvas.dataset.superfamous = 'ready'; canvas.dataset.superfamousMove = this.move
  }

  // --- making it ---------------------------------------------------------
  private meshOf(cast: Cast, name: string) {
    const mesh = new Mesh(name, this.scene), data = new VertexData()
    data.positions = cast.positions; data.indices = cast.indices; data.colors = cast.colors
    data.applyToMesh(mesh)
    mesh.setVerticesData('lights', cast.lights, false, 4); mesh.setVerticesData('face', cast.faces, false, 4); mesh.setVerticesData('rim', cast.rims, false, 2)
    mesh.parent = this.root
    mesh.isPickable = false
    return mesh
  }
  /** One square as it came: its numbers go to the graphics chip as they are. */
  private squareOf({ name, positions, colors, lights, faces, rims, indices }: Square) {
    const mesh = new Mesh('city-' + name, this.scene), engine = this.scene.getEngine(), data = new VertexData()
    data.positions = positions; data.indices = indices
    data.applyToMesh(mesh)
    mesh.setVerticesData('face', faces, false, 4); mesh.setVerticesData('rim', rims, false, 2)
    for (const [kind, bytes] of [[VertexBuffer.ColorKind, colors], ['lights', lights]] as const) mesh.setVerticesBuffer(new VertexBuffer(engine, new Buffer(engine, bytes, false, 4, false, false, true), kind, { size: 4, type: VertexBuffer.UNSIGNED_BYTE, normalized: true, useBytes: true, stride: 4 }))
    mesh.parent = this.root; mesh.isPickable = false
    return mesh
  }
  /** Flat panels as one mesh, each showing a cell of a sheet. */
  private quads(name: string, list: readonly { panel: Panel; cell: Cell }[], width: number, height: number) {
    const positions: number[] = [], uvs: number[] = [], indices: number[] = []
    for (const { panel: { at, yaw, width: w, height: h }, cell } of list) {
      const rx = -Math.cos(yaw), rz = Math.sin(yaw), base = positions.length / 3
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) positions.push(at[0] + rx * a * w / 2, at[1] + b * h / 2, at[2] + rz * a * w / 2)
      uvs.push(...corners(cell, width, height))
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
    const mesh = new Mesh(name, this.scene), data = new VertexData()
    data.positions = positions; data.uvs = uvs; data.indices = indices
    data.applyToMesh(mesh, true)
    mesh.parent = this.root
    mesh.isPickable = false
    return mesh
  }
  private sheet(name: string, width: number, height: number, paint: (c: Ctx) => void, wrap = false) {
    const texture = new DynamicTexture('city-' + name, { width, height }, this.scene, true)
    paint(texture.getContext() as Ctx)
    texture.update(true)
    texture.anisotropicFilteringLevel = 4
    texture.wrapU = texture.wrapV = wrap ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE
    this.textures.push(texture)
    return texture
  }
  private paper(name: string, texture: DynamicTexture, bright = 1) {
    const material = paperMaterial(this.scene, name, bright)
    material.setTexture('picture', texture); material.setVector2('shift', { x: 0, y: 0 } as never)
    return material
  }
  private *build(): Generator<void> {
    const { scene, plan } = this
    const sky = MeshBuilder.CreateSphere('city-dusk', { diameter: 900, segments: 12 }, scene)
    const dusk = skyMaterial(scene, DUSK.low)
    dusk.setTexture('dusk', this.sheet('dusk', DUSK.width, DUSK.height, paintDusk, true))
    sky.material = dusk; sky.parent = this.root; sky.isPickable = false; sky.infiniteDistance = true; sky.metadata = { after: 9e6 }; this.dusk = sky
    yield
    const ground = this.ground = groundMaterial(scene, GROUND), tiles = plainTiles(scene)
    ground.setTexture('streets', this.sheet('streets', SHEET, SHEET, paintGround))
    this.floor.material = ground
    this.floor.metadata = { seenFrom: 400, after: 5e6 }
    yield
    this.wall = wallMaterial(scene)
    for (const material of [this.wall, ground]) material.setTexture('tiles', tiles)
    this.textures.push(tiles)
    // The city Blender built, if it comes in time; its own plan otherwise.
    while (this.set.coming) yield
    const { squares, street } = this.set
    if (squares && street) {
      ground.setTexture('light', this.sheet('street-light', street.width, street.height, c => c.drawImage(street, 0, 0)))
      ground.setVector3('lit', new Vector3(1, STREET_LIGHT.metres, STREET_LIGHT.scale))
    } else { ground.setTexture('light', this.sheet('street-light', 4, 4, c => c.fillRect(0, 0, 4, 4))); ground.setVector3('lit', new Vector3(0, 1, 1)) }
    this.canvas.dataset.superfamousSet = squares ? 'blender' : 'plan'
    for (const cast of squares ?? castCity(plan)) {
      const mesh = 'normals' in cast || Array.isArray(cast.positions) ? this.meshOf(cast as Cast, 'city-' + cast.name) : this.squareOf(cast as Square)
      mesh.material = this.wall
      mesh.metadata = { seenFrom: 400 }
      this.still.push(mesh)
      yield
    }
    const signs = this.quads('city-signs', [...plan.signs.map(panel => ({ panel, cell: signCell(panel.shop) })), ...plan.blades.map(panel => ({ panel, cell: bladeCell(panel.blade) }))], SHEET, SHEET)
    signs.material = this.signPaper = this.paper('signs', this.sheet('signs', SHEET, SHEET, paintSigns), 1.08)
    yield
    const fronts = this.quads('city-fronts', plan.fronts.map(panel => ({ panel, cell: frontCell(panel.turf, panel.art) })), FRONTS.width, FRONTS.height)
    fronts.material = this.frontPaper = this.paper('fronts', this.sheet('fronts', FRONTS.width, FRONTS.height, paintFronts))
    yield
    // What the council put up, and what everybody has pasted and painted on it since.
    const papers = this.quads('city-papers', [...plan.civic.map(panel => ({ panel, cell: civicCell(panel.sign) })), ...plan.bills.map(panel => ({ panel, cell: billCell(panel.bill) }))], PAPERS, PAPERS)
    papers.material = this.paper('papers', this.sheet('papers', PAPERS, PAPERS, paintPapers), 1.04)
    this.still.push(papers)
    yield
    // The cemetery, the laboratory and the zoo, lit from their own lamps.
    for (const place of this.places) for (const cast of castCity({ ...plan, parts: place.parts, lamps: place.lamps, screens: [] })) { const mesh = this.meshOf(cast, `city-${place.id}-${cast.name}`); mesh.material = this.wall; mesh.metadata = { seenFrom: 400 }; this.still.push(mesh); yield }
    const boards = this.quads('city-boards', this.places.flatMap(place => place.signs.map(panel => ({ panel, cell: placeCell(panel.cell) }))), PLACES_SHEET, PLACES_SHEET)
    boards.material = this.paper('places', this.sheet('places', PLACES_SHEET, PLACES_SHEET, c => paintPlaces(c, this.places, EPITAPHS)), 1.05); boards.metadata = { seenFrom: 200 }; this.still.push(boards)
    yield
    this.still.push(...yield* this.town.build())
    yield
    for (const place of this.edges) for (const [parts, seenFrom] of [[place.parts, 200], [place.small, 60]] as const) for (const cast of castCity({ ...plan, parts, lamps: place.lamps, screens: [] })) { const mesh = this.meshOf(cast, `city-${place.id}-${seenFrom}-${cast.name}`); mesh.material = this.wall; mesh.metadata = { seenFrom }; this.still.push(mesh); yield }
    const hoardings = this.quads('city-outskirts', this.edges.flatMap(place => place.signs.map(panel => ({ panel, cell: outskirtCell(panel.says) }))), OUTSKIRTS_SHEET.width, OUTSKIRTS_SHEET.height)
    hoardings.material = this.paper('outskirts', this.sheet('outskirts', OUTSKIRTS_SHEET.width, OUTSKIRTS_SHEET.height, paintOutskirts), 1.05); hoardings.metadata = { seenFrom: 120 }; this.still.push(hoardings)
    yield
    const strip = this.sheet('ticker', TICKER_SIZE.width, TICKER_SIZE.height, paintTicker, true)
    const tickers = this.quads('city-tickers', plan.tickers.map(panel => { const long = panel.width / panel.height * TICKER_SIZE.height; return { panel, cell: [panel.offset * TICKER_SIZE.width, 0, long, TICKER_SIZE.height] as Cell } }), TICKER_SIZE.width, TICKER_SIZE.height)
    tickers.material = this.ticker = this.paper('ticker', strip, 1.1)
    this.still.push(signs, fronts, tickers)
    yield
    for (const sheet of [0, 1] as const) { this.ads.push(this.sheet('ads-' + sheet, SHEET, SHEET, c => { paintAds(c, sheet, name => this.pictures.get(name)); if (sheet) this.shout(c, OUCH[0]!, SHOUT_CELL) })); yield }
    this.makeScreens()
    this.makeHalos()
    this.smog = MeshBuilder.CreateDisc('city-smog', { radius: 620, tessellation: 40 }, scene)
    this.smog.rotation.x = Math.PI / 2; this.smog.bakeCurrentTransformIntoVertices(); this.smog.position.y = HEIGHTS.smog
    this.smog.material = smogMaterial(scene); this.smog.parent = this.root; this.smog.isPickable = false; this.smog.metadata = { seenFrom: 9000 }; this.smog.setEnabled(false)
    yield
    this.makeMoving()
    yield
    this.makeElements()
    yield
    this.makeSparks()
    this.rift = new WasteRift(scene, 'lab', LAB_RIFT, TOWN_RIFT, this.root, (cast, name) => { const mesh = this.meshOf(cast, name); mesh.material = this.wall; return mesh })
    for (const mesh of this.still) { mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true }
    this.built = true
    this.canvas.dataset.superfamous = 'built'
    this.canvas.dataset.superfamousScreens = String(plan.screens.length)
  }
  private shout(c: Ctx, text: string, slot: number) {
    const [x, y, w, h] = AD_CELLS[slot]!.cell
    c.save(); c.translate(x, y); drawShout(c, w, h, text, slot === FINALE_CELL ? '#ff3f9a' : '#ff5a1f', slot === FINALE_CELL ? '#ffb52e' : '#ffd23f'); c.restore()
  }
  private makeScreens() {
    const roll = dice(5), list = this.plan.screens
    const mesh = this.quads('city-screens', list.map(panel => ({ panel, cell: [0, 0, 1, 1] as Cell })), SHEET, SHEET)
    const uv = new Float32Array(list.length * 8), show = new Float32Array(list.length * 16)
    const state = list.map((screen, i) => ({ ad: screen.giant ? i % BIG_ADS : Math.floor(roll() * AD_COUNT), until: 3 + roll() * 9, changed: -99, hit: -99, own: -99 }))
    mesh.setVerticesData(VertexBuffer.UVKind, uv, true); mesh.setVerticesData('show', show, true, 4)
    const material = screenMaterial(this.scene)
    material.setTexture('first', this.ads[0]!); material.setTexture('second', this.ads[1]!)
    mesh.material = material
    this.still.push(mesh)
    this.screens = { mesh, material, uv, show, state }
    this.showAds()
  }
  private showAds() {
    const s = this.screens!
    s.state.forEach((one, i) => {
      const { sheet, cell } = AD_CELLS[one.ad]!
      s.uv.set(corners(cell, SHEET, SHEET), i * 8)
      for (let k = 0; k < 4; k++) s.show.set([sheet, one.changed, one.hit, k > 1 ? 1 : 0], i * 16 + k * 4)
    })
    s.mesh.updateVerticesData(VertexBuffer.UVKind, s.uv); s.mesh.updateVerticesData('show', s.show)
  }
  /** Each screen's light on the evening air around it: a frame that fades outward, so nothing is drawn twice over the picture. */
  private makeHalos() {
    const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = []
    this.plan.screens.forEach(({ at, yaw, width, height, giant }, i) => {
      const rx = -Math.cos(yaw), rz = Math.sin(yaw), nx = Math.sin(yaw), nz = Math.cos(yaw), base = positions.length / 3, tone = TONES[i * 2 % TONES.length]!, reach = giant ? 3.6 : 1.8
      for (const out of [0, 1]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const w = a * (width / 2 + out * reach), h = b * (height / 2 + out * reach)
        positions.push(at[0] + rx * w + nx * 0.05, at[1] + h, at[2] + rz * w + nz * 0.05); colors.push(...tone, 0.3); uvs.push(0.25 + out * 0.75, 0)
      }
      for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; indices.push(base + k, base + n, base + 4 + n, base + k, base + 4 + n, base + 4 + k) }
    })
    const mesh = new Mesh('city-halos', this.scene), data = new VertexData()
    data.positions = positions; data.colors = colors; data.uvs = uvs; data.indices = indices
    data.applyToMesh(mesh)
    mesh.parent = this.root; mesh.isPickable = false; mesh.material = glowMaterial(this.scene, 'halo')
    this.still.push(mesh)
  }
  private thing(name: string, parts: readonly Part[], count: number): AbstractMesh[] {
    const first = this.meshOf(castThing(name, parts), 'city-' + name)
    first.material = this.wall
    const all: AbstractMesh[] = [first]
    for (let i = 1; i < count; i++) { const one: InstancedMesh = first.createInstance('city-' + name + '-' + i); one.parent = this.root; one.isPickable = false; all.push(one) }
    for (const one of all) one.metadata = { seenFrom: 400 }
    return all
  }
  private makeMoving() {
    const p = (shape: Part['shape'], at: Vec3, size: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}): Part => ({ shape, at, size, color, look, seed: 5, ...more })
    const { length: long, width: wide } = AIRSHIP, looks = cityMovers()
    const train = this.thing('train', looks.train, RAIL.cars), taxis = this.thing('taxi', looks.taxi, 18), hull = this.thing('airship', looks.airship, 1)[0]!
    const ship = new TransformNode('city-ship', this.scene)
    ship.parent = this.root; hull.parent = ship
    const sides = this.quads('city-ship-ads', [Math.PI / 2, -Math.PI / 2].map(yaw => ({ panel: { at: [Math.sin(yaw) * (wide / 2 + 0.12), wide / 2, 0], yaw, width: 13, height: 4.6 } as Panel, cell: [0, 110, 1024, 362] as Cell })), SHEET, SHEET)
    sides.parent = ship; sides.material = this.paper('ship-ads', this.ads[0]!, 1.05); sides.metadata = { seenFrom: 400 }
    const drones = this.thing('drone', looks.drone, this.field.drones.length)
    // What the city keeps an eye on people with, and what two towers share.
    const iris = this.thing('iris', looks.iris, 1)[0]!, heart = this.thing('heart', looks.heart, 1)[0]!
    iris.position.set(...EYE.at); heart.position.set(...HEART.at)
    const wheel = this.thing('pump-wheel', wheelParts(), 1)[0]!, wisps = WISPS.map(({ at, radius, color }, i) => { const mesh = this.thing('wisps-' + i, wispParts(radius, color), 1)[0]!; mesh.position.set(...at); mesh.metadata = { seenFrom: 60 }; return mesh })
    wheel.position.set(...WHEEL.at); wheel.metadata = { seenFrom: 120 }
    const balls = this.thing('fireball', [p('ball', [0, -0.5, 0], [1, 1, 1], '#fff2b8', 'glow')], 14)
    const orbs = this.thing('orb', [p('ball', [0, -0.34, 0], [0.68, 0.68, 0.68], '#fff3b0', 'glow'), p('ring', [0, -0.03, 0], [1.05, 0.06, 0], '#ff7ac0', 'glow', { tip: 0.5 }), p('ring', [0, -0.03, 0], [1.05, 0.06, 0], '#5fe0e6', 'glow', { tip: -0.7, yaw: 1.2 })], this.plan.orbs.length)
    this.plan.orbs.forEach(([x, y, z], i) => { orbs[i]!.position.set(x, y, z); orbs[i]!.setEnabled(!this.hunt.found.has(i)) })
    for (const ball of balls) ball.setEnabled(false)
    // Searchlights, for whoever is arriving tonight.
    const beams = ([[-59, 59, 0.2], [59, -22, 1.9], [23, 94, 3.4], [-94, 23, 4.6]] as const).map(([x, z, phase], i) => {
      const node = new TransformNode('city-beam-' + i, this.scene), mesh = new Mesh('city-beam', this.scene), data = new VertexData()
      const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = []
      for (let k = 0; k <= 10; k++) for (const top of [0, 1]) { const a = k / 10 * Math.PI * 2, r = top ? 9 : 0.9; positions.push(Math.sin(a) * r, top * 130, Math.cos(a) * r); colors.push(0.86, 1, 0.42, top ? 0 : 0.10); uvs.push(0.2, 0) }
      for (let k = 0; k < 10; k++) indices.push(k * 2, k * 2 + 2, k * 2 + 3, k * 2, k * 2 + 3, k * 2 + 1)
      data.positions = positions; data.colors = colors; data.uvs = uvs; data.indices = indices; data.applyToMesh(mesh)
      mesh.parent = node; mesh.isPickable = false; mesh.material = this.scene.getMaterialByName('city-beam') ?? glowMaterial(this.scene, 'beam'); mesh.metadata = { seenFrom: 400 }
      node.parent = this.root; node.position.set(x, z === 59 ? 0 : 20, z); node.metadata = { phase }
      return node
    })
    // A line to swing on, one metre of it, and the rings of the runway: the one to fly through and the one after it.
    const lines = this.thing('line', [p('tube', [0, 0, 0], [0.045, 1, 0.045], '#d8fbff', 'glow')], 3)
    const hooks = this.thing('hook', [p('ring', [0, 0, 0], [1.3, 0.2, 0], '#5fe0e6', 'glow'), p('ball', [0, -0.14, 0], [0.28, 0.28, 0.28], '#ffffff', 'glow')], 3)
    // Seen over whatever hangs on that wall.
    for (const mesh of hooks) mesh.renderingGroupId = 1
    const hoops = ['#ffd23f', '#8a5ad0'].map((color, i) => this.thing('hoop-' + i, [p('ring', [0, -0.25, 0], [RING * 2, 0.5, 0], color, 'glow', { tip: Math.PI / 2 })], 1)[0]!)
    const spots = this.thing('spot', [p('ring', [0, 0.02, 0], [1.1, 0.07, 0], '#b06cff', 'glow'), p('ring', [0, 0.05, 0], [0.6, 0.05, 0], '#ffffff', 'glow'), ...[-1, 1].map(s => p('cone', [s * 0.36, 0, 0.5], [0.26, 0.34, 0.12], '#b06cff', 'glow', { top: 0 }))], 3)
    // On the left wrist: how famous you are, and the big power that buys. And a body, for whoever outgrows theirs.
    this.meter = new FameMeter(this.scene, this.root, (name, parts, count) => this.thing(name, parts, count), inSlot('big') as PowerId[])
    this.limbs = new CitySpares((name, parts, count) => this.thing(name, parts, count))
    this.giant = new GiantBody(this.scene, this.root, (name, parts, count) => this.thing(name, parts, count))
    for (const mesh of [...lines, ...hooks, ...hoops, ...spots]) mesh.setEnabled(false)
    this.moving = { train, taxis, ship, drones, balls, orbs, beams, lines, hooks, hoops, spots, iris, heart, wheel, wisps }
  }
  /** What is hidden, under its own column of light; the gates; and what stone and critics throw about. */
  private makeElements() {
    const p = (shape: Part['shape'], at: Vec3, size: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}): Part => ({ shape, at, size, color, look, seed: 3, ...more })
    const wings = [0, 1, 2].map(i => p('ring', [0, -0.36 + i * 0.34, 0], [0.55 + i * 0.32, 0.11, 0], i % 2 ? '#ffffff' : '#d9b3ff', 'glow', { tip: 0.18, yaw: i * 2 }))
    const beam = this.scene.getMaterialByName('city-beam') ?? glowMaterial(this.scene, 'beam'), shrines = new Map<Power, TransformNode>()
    for (const { power, at } of this.plan.shrines) {
      const node = new TransformNode('city-shrine-' + power, this.scene), body = this.thing('power-' + power, wings, 1)[0]!, tone = tint(POWERS[power].color)
      const column = new Mesh('city-column-' + power, this.scene), data = new VertexData(), positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = []
      for (let k = 0; k <= 8; k++) for (const top of [0, 1]) { const a = k / 8 * Math.PI * 2; positions.push(Math.sin(a) * 0.5, 1.1 + top * 60, Math.cos(a) * 0.5); colors.push(...tone, top ? 0 : 0.2); uvs.push(0.2, 0) }
      for (let k = 0; k < 8; k++) indices.push(k * 2, k * 2 + 2, k * 2 + 3, k * 2, k * 2 + 3, k * 2 + 1)
      data.positions = positions; data.colors = colors; data.uvs = uvs; data.indices = indices; data.applyToMesh(column)
      column.material = beam; column.isPickable = false; column.metadata = { seenFrom: 400 }
      node.parent = this.root; body.parent = node; column.parent = node; node.position.set(...at)
      shrines.set(power, node)
    }
    // Paper with a poster on both sides, and flames on panels.
    const poster = this.sheet('poster', 1024, 912, c => {
      c.fillStyle = '#f3e3c2'; c.fillRect(0, 0, 1024, 912); c.strokeStyle = '#c02a4a'; c.lineWidth = 34; c.strokeRect(34, 34, 956, 844)
      c.textAlign = 'center'; c.textBaseline = 'middle'; const say = (text: string, y: number, size: number, color: string) => { c.fillStyle = color; c.font = `900 ${size}px ${DISPLAY}`; c.fillText(text, 512, y, 880) }
      say('CLOSED', 190, 210, '#c02a4a'); say('FOR OUR GRAND RE-OPENING', 340, 78, '#2a1650'); say('THIS WALL IS ONLY PAPER', 500, 84, '#2a1650'); say('NO OPEN FLAMES', 640, 118, '#c02a4a'); say('THE MANAGEMENT IS A SLUG', 780, 56, '#2a1650')
    }), paper = this.paper('poster', poster, 0.92), flames = flameMaterial(this.scene), gates = new Map<string, Mesh>()
    for (const gate of this.plan.gates) {
      const { at: [x, y, z], size: [w, h, d] } = gate
      let mesh: Mesh
      if (gate.kind === 'paper') {
        mesh = this.quads('city-gate-' + gate.id, [1, -1].map(s => ({ panel: { at: [x + s * (w / 2 + 0.02), y + h / 2, z], yaw: s * Math.PI / 2, width: d, height: h } as Panel, cell: [0, 0, 1024, 912] as Cell })), 1024, 912)
        mesh.material = paper
      } else {
        mesh = new Mesh('city-gate-' + gate.id, this.scene)
        const data = new VertexData(), positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [], tall = d > 2 ? 5 : h
        // A pit of flames is a few panels across it; a doorway of them is three deep.
        const panels: [number, number, number, number][] = d > 2 ? [-0.36, -0.12, 0.12, 0.36].flatMap(k => [[x - w / 2, z + k * d, x + w / 2, z + k * d], [x + k * w, z - d / 2, x + k * w, z + d / 2]] as [number, number, number, number][]) : [-0.7, 0, 0.7].map(k => [x - w / 2, z + k * d, x + w / 2, z + k * d])
        panels.forEach(([ax, az, bx, bz], i) => {
          const base = positions.length / 3, long = Math.hypot(bx - ax, bz - az), off = i * 5.3, foot = y - (d > 2 ? 2 : 0)
          positions.push(ax, foot, az, bx, foot, bz, bx, foot + tall, bz, ax, foot + tall, az); uvs.push(off, 0, off + long, 0, off + long, 1, off, 1)
          for (let k = 0; k < 4; k++) colors.push(1, 1, 1, tall / 30)
          indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
        })
        data.positions = positions; data.colors = colors; data.uvs = uvs; data.indices = indices; data.applyToMesh(mesh)
        mesh.parent = this.root; mesh.isPickable = false; mesh.material = flames
      }
      mesh.metadata = { seenFrom: 400 }
      gates.set(gate.id, mesh)
    }
    const high = BLOCK.high, wide = BLOCK.wide
    const blocks = this.thing('block', [p('box', [0, -high, 0], [wide, high - 0.4, wide], '#b98a5c', 'brick'), p('box', [0, -0.4, 0], [wide, 0.4, wide], '#efd09a'), p('box', [0, -0.62, 0], [wide + 0.08, 0.12, wide + 0.08], '#ffc27a', 'glow'), p('box', [0, -high * 0.5, 0], [wide + 0.06, 0.08, wide + 0.06], '#ffc27a', 'glow')], BLOCK.most + 4)
    const tomatoes = this.thing('tomato', [p('ball', [0, -CRITICS.radius, 0], [CRITICS.radius * 2, CRITICS.radius * 1.8, CRITICS.radius * 2], '#ff3b30'), p('cone', [0, CRITICS.radius * 0.6, 0], [0.2, 0.1, 0.2], '#4fae4a', 'plain', { top: 0 })], 10)
    for (const mesh of [...blocks, ...tomatoes]) mesh.setEnabled(false)
    this.elements = { shrines, gates, flames, blocks, tomatoes }
    this.showElements()
  }
  private shutGates() { for (const gate of this.plan.gates) { this.solids.remove(gate.solid); if (!this.kit.opened.has(gate.id)) this.solids.add(gate.solid) } }
  private showElements() {
    if (!this.elements) return
    for (const [power, node] of this.elements.shrines) node.setEnabled(!this.kit.found.has(power))
    for (const [id, mesh] of this.elements.gates) mesh.setEnabled(!this.kit.opened.has(id))
  }
  private makeSparks() {
    const mesh = new Mesh('city-sparks', this.scene), data = new VertexData(), positions = new Float32Array(SPARKS * 12), colors = new Float32Array(SPARKS * 16), uvs: number[] = [], indices: number[] = []
    for (let i = 0; i < SPARKS; i++) { uvs.push(-1, -1, 1, -1, 1, 1, -1, 1); indices.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3) }
    data.positions = positions; data.colors = colors; data.uvs = uvs; data.indices = indices
    data.applyToMesh(mesh, true)
    mesh.parent = this.root; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.material = glowMaterial(this.scene, 'spark')
    this.sparkMesh = { mesh, positions, colors }
  }

  // --- the visitor -------------------------------------------------------
  get isInside() { return this.inside }
  get isBuilt() { return this.built }
  /** In a run, where nothing of the city is near, or another size than its tables were made for. */
  get away() { return !!this.race || this.size !== 1 }
  /** One of its games or fights, or Rush Hour. */
  get inPlay() { return !!this.race || !!this.acts?.bout }
  familiarPathClear(from: Vec3, to: Vec3, height: number) {
    const a=this.local(Vector3.FromArray(from)), b=this.local(Vector3.FromArray(to))
    const r=height*.34, base=Math.max(a[1],b[1])
    return [.34,.66].every(level=>{
      a[1]=b[1]=base+height*level
      return !this.solids.trace(a,b,r)?.solid
    })
  }
  arrival(): { position: Vec3; target: Vec3 } {
    return this.pose(ARRIVAL)
  }
  /**
   * The city seen from somewhere else: round the Space Couch's room, turned to fit
   * it, and `below` metres down as the couch goes up. Nobody is in it; its trains,
   * taxis and screens go on. Null puts it back.
   */
  backdrop(round: { at: Vec3; turn: number; below: number } | null, deltaMs = 0) {
    if (!round) { if (this.behind) { this.behind = false; this.lay(CITY_SPACE.origin, 0); if (this.far) this.far.setEnabled(false); if (this.sparkMesh) this.sparkMesh.mesh.setEnabled(true); if (!this.inside) this.root.setEnabled(false) } return }
    if (!this.built || this.inside) return
    if (!this.behind) {
      this.behind = true; this.laid = ''
      this.root.setEnabled(true); this.town.house('round'); this.sparks.length = 0
      this.sparkMesh?.mesh.setEnabled(false)
      if (this.town.surface) { this.town.surface.active = false; this.town.surface.root.setEnabled(false) }
      this.town.leaveArcade()
      this.far ??= this.farLand()
      this.far.setEnabled(true)
    }
    this.lay([round.at[0], round.at[1] - round.below, round.at[2]], round.turn)
    const dt = Math.min(0.1, deltaMs / 1000)
    this.seconds += dt; this.world += dt
    this.runScreens(); this.ticker?.setVector2('shift', { x: this.seconds * 0.012 % 1, y: 0 } as never); this.runMoving(); this.runAir(round.below + 1.65)
  }
  private behind = false
  private laid = ''
  private far?: Mesh
  /** What the city stands on, out to where the evening is: from above it would otherwise end. */
  private farLand() {
    const land = MeshBuilder.CreateDisc('city-far-land', { radius: 1500, tessellation: 48 }, this.scene), paint = new StandardMaterial('city-far-land', this.scene)
    paint.disableLighting = true; paint.emissiveColor = new Color3(0.2, 0.11, 0.24); paint.specularColor = Color3.Black(); paint.fogEnabled = false
    land.material = paint; land.rotation.x = Math.PI / 2; land.position.y = -0.4; land.parent = this.root; land.isPickable = false; land.metadata = { seenFrom: 9000 }; land.alwaysSelectAsActiveMesh = true
    return land
  }
  /** Moves the whole city, whose meshes otherwise never move. */
  private lay(at: Vec3, turn: number) {
    const key = at.map(v => v.toFixed(3)).join() + turn
    if (key === this.laid) return
    this.laid = key
    this.root.position.set(...at); this.root.rotation.y = turn; this.root.computeWorldMatrix(true)
    for (const mesh of this.still) { mesh.unfreezeWorldMatrix(); mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); mesh.getBoundingInfo().update(mesh.getWorldMatrix()) }
  }
  /** The door of the Space Couch's house: shut from far off, open on the room once that is there. */
  openHouse(open: boolean) {
    if (!this.built || this.behind) return
    this.town.house(open ? 'open' : 'shut')
    if (open === this.houseShut) { this.houseShut = !open; if (open) this.solids.remove(this.houseDoor); else this.solids.add(this.houseDoor) }
  }
  private readonly houseDoor = HOUSE_SHUT
  private houseShut = false
  /** Eyes in the city's own metres, for whoever is in it at their own size. */
  within(eyes: Vector3): Vec3 | null { return this.inside && this.built && !this.away ? this.local(eyes) : null }
  /** How fast they go up just now, and whether they stand on something. */
  get rising() { return this.body.speed[1] }
  get onFeet() { return this.body.grounded }
  /** Up from here this fast, as off a trampoline (toyBox.ts), and so far aside a second. */
  launch(up: number, x: number, z: number) { this.body.speed = [x, up, z]; this.body.grounded = false; this.aloft = this.moored = false; this.springing = null }
  /** Somebody else is moving the visitor: they stay where they are put. */
  carriedOff() { this.body.still(); this.letGo(); this.stood = null; this.springing = this.next = this.dashing = null; this.deck.hide() }
  /** How far from the way down to Slime City they are. */
  get toManhole() { return this.lastEyes && this.isInside ? Math.hypot(this.lastEyes[0] - MANHOLE.city[0], this.lastEyes[2] - MANHOLE.city[1]) : Infinity }
  private opening = false
  private welcome() { this.say(`Point at a sign to go there. ${this.immersive ? 'X' : 'P'} opens every place and power.${this.hunt.found.size ? ` ${this.hunt.found.size} of ${this.hunt.total} found so far.` : ''}`, 7) }
  /** Out on the pavement, just come through this door. */
  outside(place: TownPlace) { this.doorway = place; return this.pose(this.town.outside(place)) }
  private pose({ feet: [x, y, z], look }: Spot): { position: Vec3; target: Vec3 } { return { position: cityPoint([x, y + 1.65, z]), target: cityPoint(look) } }
  /** Puts somebody in the city down somewhere else in it, facing what they came for. */
  private visit({ feet, look }: Spot, said: string | null) {
    if (this.race || !this.lastEyes) return
    if (this.acts.bout) this.acts.stop()
    this.deck.hide(); this.ended = null; this.wish = 1
    this.puff([this.lastEyes[0], this.lastEyes[1] - this.tall, this.lastEyes[2]]); this.puff(feet)
    this.letGo(); this.springing = this.next = this.dashing = null; this.clinging = -9; this.streak.going = false; this.course.stop()
    this.carried = [...feet]
    this.travel.face(Math.atan2(look[0] - feet[0], look[2] - feet[2]))
    this.audio.puff(); this.travel.haptic('left', 0.5); this.travel.haptic('right', 0.5)
    if (said) this.say(said, 3); else this.toast.setEnabled(false)
  }
  private puff(feet: Vec3) { for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.8 + (i % 5) * 0.14; this.spark([feet[0] + Math.cos(a) * r, feet[1] + (i / 26) * 1.8, feet[2] + Math.sin(a) * r], [Math.cos(a) * 1.6, 0.8, Math.sin(a) * 1.6], TRAIL[i % 3]!, 0.16, 0.7, 0.5) } }
  goTo(id: string) {
    const place = placeOf(id)
    if (!place) { this.visit(ARRIVAL, 'The middle of everything.'); return }
    if (place.door.kind === 'lift') { this.takeLift('up'); this.canvas.dataset.superfamousPlace = place.id; return }
    this.visit(spotOf(place), place.id === 'arcade' ? null : `${place.name}. ${place.line}`)
    if (place.door.kind === 'rift') this.calm()
    this.canvas.dataset.superfamousPlace = place.id
  }
  private local(v: { x: number; y: number; z: number }): Vec3 { const { x, y, z } = this.root.position; return [v.x - x, v.y - y, v.z - z] }
  /** Where a place in the city is for the headset. */
  private out(at: Vec3): Vec3 { const { x, y, z } = this.root.position; return [x + at[0], y + at[1], z + at[2]] }
  /** Where a hand is in the city: as far from the eyes as arms of this size are long, and never under the street. */
  private reached(hand: { x: number; y: number; z: number }, head: { x: number; y: number; z: number }, eyes: Vec3): Vec3 { const s = handsOf(this.size), y = eyes[1] + (hand.y - head.y) * s; return [eyes[0] + (hand.x - head.x) * s, this.size < 1 ? Math.max(eyes[1] - this.stature + 0.05, y) : y, eyes[2] + (hand.z - head.z) * s] }
  /** Makes the visitor this large. */
  private hold(size: number) { this.size = this.acts.size = size; this.canvas.dataset.superfamousSize = size.toFixed(2) }
  /** One step toward the size asked for. Feet stay where they are; without room to grow, nobody does. */
  private resize(here: Vec3, tall: number, seconds: number, quick: boolean, gentle = false, reads = false) {
    if (this.size === 1) this.stands = tall
    const { spurt } = this
    if (spurt && this.seconds >= spurt.from + (SPURTS[spurt.next]?.[0] ?? Infinity)) { this.wish = SPURTS[spurt.next]![1]; this.swell(here); if (++spurt.next === SPURTS.length) this.spurt = null }
    // Nobody reads a tablet with their nose to the street: with it out they are half their height, and small again afterwards.
    const { size } = this, wish = reads ? Math.max(GIANT.reads, this.wish) : this.wish, before = here[1]
    if (size !== wish) {
      const next = grow(size, wish, this.stands, seconds, quick || !!spurt, gentle), feet: Vec3 = [here[0], here[1] - heightOf(size, tall, this.stands), here[2]], spot = next > size ? roomFor(this.solids, feet, tall, next) : feet
      if (!spot) {
        this.wish = size; this.spurt = null
        if (this.seconds - this.cramped > 4) { this.cramped = this.seconds; this.say('No room to grow in here.', 2) }
      } else { this.hold(next); here[0] = spot[0]; here[1] = spot[1] + heightOf(next, tall, this.stands); here[2] = spot[2] }
    }
    this.stature = heightOf(this.size, tall, this.stands)
    this.rise = (here[1] - before) / Math.max(0.004, seconds)
  }
  /** One spurt of growing, heard and felt: a groan that gets lower, seams that give, and dust knocked out of the street. */
  private swell(here: Vec3) {
    const s = this.wish, feet = here[1] - this.stature
    this.audio.grow(s); this.travel.haptic('left', 0.9); this.travel.haptic('right', 0.9)
    for (let i = 0; i < 30; i++) { const a = i * 2.4, r = 0.5 * s; this.spark([here[0] + Math.sin(a) * r, feet + 0.15, here[2] + Math.cos(a) * r], [Math.sin(a) * 4 * s, 1.2 + Math.random(), Math.cos(a) * 4 * s], i % 3 ? [0.62, 0.5, 0.42] : [1, 0.8, 0.3], 0.16 * s, 0.6, 2) }
    this.quake([here[0], feet, here[2]], 0.5)
  }
  private quake(at: Vec3, much: number) { this.quakes.push({ at, born: this.seconds, much }); if (this.quakes.length > 6) this.quakes.shift() }
  /** How high a step far off throws something this near it. */
  private hop(x: number, z: number) {
    let up = 0
    for (const q of this.quakes) { const far = Math.hypot(x - q.at[0], z - q.at[2]), t = (this.seconds - q.born - far / 45) / 0.42; if (t > 0 && t < 1 && far < 34) up += Math.sin(Math.PI * t) * q.much * (1 - far / 34) }
    return up
  }
  /** Feet the size of a car, one after the other. */
  private march(here: Vec3, seconds: number, look: Vec3) {
    if (this.size < GIANT.shows) { if (this.size < 1 / GIANT.shows && !this.handsFull) this.giant?.small(handsOf(this.size), this.fists); else this.giant?.hide(); return }
    const s = this.size, feet = here[1] - this.stature, { speed, grounded } = this.body, yaw = Math.atan2(look[0], look[2]), own: Vec3 = grounded ? [speed[0] * s * paceOf(s), 0, speed[2] * s * paceOf(s)] : [0, 0, 0]
    const landed = this.stride.step(seconds, [here[0], feet, here[2]], own, yaw, s, grounded, (x, z, high) => { const top = this.solids.under(x, z, high, 0.1 * s, 0.36 * s); return high - top > 0.6 * s ? high : top })
    for (const at of landed) { this.acts.stomp(at); this.quake(at, 0.13 * s); this.canvas.dataset.superfamousSteps = String(Number(this.canvas.dataset.superfamousSteps ?? 0) + 1) }
    this.giant?.show(s, here, feet, look, Math.hypot(own[0], own[2]) > 0.4, this.handsFull ? [] : this.fists, this.stride, grounded)
  }
  /** Whether the headset's own hands are put away for their owner's new ones, larger or smaller and as far off. */
  get ownHands() { return this.inside && Math.abs(Math.log(this.size)) >= Math.log(GIANT.shows) - 1e-6 && !this.handsFull && !this.race }
  private atOnce() { this.wish = 1; this.spurt = null; this.rise = 0; if (this.size !== 1) this.hold(1); this.giant?.hide() }

  /** One headset frame: moves the head, throws what was thrown. `tall` is how high these eyes are above their own floor. */
  headset(head: Vector3, look: Vector3, tall: number, hands: readonly CityHand[], stick: CityStick, buttons: CityButtons, stickSpeed: number, seconds: number, gentle: boolean) {
    const jump = buttons.a && !this.tapped.a, menu = buttons.deck && !this.tapped.deck, star = buttons.big && !this.tapped.big
    this.tapped.a = buttons.a; this.tapped.deck = buttons.deck; this.tapped.big = buttons.big; this.tall = tall; this.stepped = Math.min(0.1, seconds)
    if (menu) this.toggleDeck(head, look)
    const here = this.local(head), was = this.carried ? null : this.stood
    if (this.carried) { [here[0], here[1], here[2]] = [this.carried[0], this.carried[1] + heightOf(this.size, tall, this.stands), this.carried[2]]; this.carried = null; this.body.still(); this.stood = null }
    if (this.race) { this.racing(here, tall, seconds, stick.x, jump, stick.y > 0.6); head.set(...this.out(here)); this.stood = [...here]; return }
    // A teleport stops at the first wall, as walking would.
    if (was && Math.hypot(here[0] - was[0], here[2] - was[2]) > 0.9 * this.size) {
      const wall = this.solids.trace([was[0], was[1] - 0.6, was[2]], [here[0], here[1] - 0.6, here[2]], 0.3)
      if (wall?.solid) { here[0] = was[0]; here[1] = was[1]; here[2] = was[2] }
    }
    if (star) this.bigPower()
    const sizable = this.acts.big === 'size'
    if (!sizable) this.wish = 1
    // Both triggers held: the hands pull their owner larger, or push them smaller.
    const [one, two] = hands, both = sizable && one && two && one.trigger && two.trigger && !one.busy && !two.busy && this.acts.bout?.game !== 'press', before = this.wish
    if (both) this.spurt = null
    if (sizable && !this.spurt) { this.wish = this.pull.step(this.wish, both ? Vector3.Distance(one.at, two.at) : null); if (both && Math.abs(this.wish - before) > 0.004 * before) { this.travel.haptic('left', 0.12); this.travel.haptic('right', 0.12) } this.sizeUp(!!both) }
    this.resize(here, tall, seconds, !!both, gentle, !!buttons.tablet)
    const points: Vec3[] = [], pulls = [], facing: Vec3 = [look.x, look.y, look.z], free = this.size === 1, high = this.stature
    const whence = head.clone()
    for (const hand of hands) {
      const { side } = hand, held = hand.squeeze, at = this.reached(hand.at, head, here), way: Vec3 = [hand.point.x, hand.point.y, hand.point.z]
      if (held) points.push(way)
      if (this.move === 'soar' && held) { const pull = reachOf([head.x, head.y, head.z], [hand.at.x, hand.at.y, hand.at.z]); if (pull) pulls.push(pull) }
      if (this.move === 'jet' && held) { this.exhaust(at, way); this.travel.haptic(side, 0.18) }
      this.hang(side, held && free, here, at, way, facing, hand.busy || !!this.dashing)
      if (free) this.aim(side, held, here, at, way, tall, gentle)
    }
    for (const side of ['left', 'right'] as const) if (!hands.some(hand => hand.side === side)) { this.hang(side, false, here, here, facing, facing, true); this.aims[side] = null; this.steady[side].forget() }
    if (jump) this.reelIn(here)
    if (this.move === 'jet') this.audio.jet(free ? points.length : 0)
    this.springs(here, tall)
    const gone = this.dashed(here)
    const run = this.move === 'speed' && free, push = Math.min(1, Math.hypot(stick.x, stick.y)), top = this.quicken(run, push, seconds, gentle)
    if (gone) { /* on the way, and quicker than any legs */ } else if (free && this.move === 'soar' && (pulls.length || buttons.a || !this.body.grounded)) {
      const fists = fistWish(pulls, gentle), sticks = stickWish(stick, facing, stickSpeed * 4, buttons.a ? 1 : 0)
      this.soar(here, [fists[0] + sticks[0], fists[1] + sticks[1], fists[2] + sticks[2]], tall, seconds)
    } else if (this.borne && !this.springing) this.bear(here, high, seconds, stickWish(stick, [look.x, 0, look.z], ARMS.pace * (gentle ? 0.6 : 1)), facing, jump)
    else {
      const walk = stickWish(stick, [look.x, 0, look.z], run ? top : stickSpeed * 1.6), calm = gentle ? 0.55 : 1
      const jet = free && this.move === 'jet'
      this.travelTo(here, high, seconds, { walk, force: jet ? thrust(points) : [0, 0, 0], hover: this.moor(here, high, buttons.tablet, points.length > 0, jump) ?? this.hover(jet, points.length > 0, jump, 0), ...this.flying(), look: facing, jump, drag: this.move === 'jet' ? JET.drag : this.springing ? 0 : SWING.drag, most: this.springing ? 90 : (this.move === 'jet' ? JET.most : SWING.most) * calm })
    }
    this.stood = [...here]
    head.set(...this.out(here))
    // The hands go along with the body that has just moved.
    this.fists.length = 0; this.handsFull = !!buttons.tablet; this.wrist = this.finger = null
    for (const hand of hands) this.palm(hand, this.reached(hand.at, whence, here), hand.tip ? this.reached(hand.tip, whence, here) : null, here, look, here[1] - high)
    this.march(here, seconds, facing)
    this.runSpares(here, seconds, facing)
  }
  private moored = false
  private unmoored = false
  /** Held in the air by the tablet being out. */
  get hangs() { return this.moored && !this.unmoored }
  /** In a race on the terrace the stick goes sideways, and turning is no use. */
  get sidesteps() { return !!this.race }
  /** The tablet is out, high up: they hang where they are while they use it, unless a grip carries them. `drop` lets go of the sky. */
  private moor(here: Vec3, high: number, out: 'left' | 'right' | null, carried: boolean, drop: boolean) {
    if (!out || this.body.grounded) this.moored = this.unmoored = false
    else if (carried || this.springing) this.moored = this.unmoored = false
    else if (drop) this.unmoored = true
    else if (!this.moored && !this.unmoored) {
      const feet = here[1] - high
      // Not for a hop off the kerb.
      this.moored = feet - this.solids.under(here[0], here[2], feet) > 2
      if (this.moored) this.say(`Hanging here while the tablet is out. ${out === 'left' ? 'A' : 'X'} lets you drop.`, 3)
    }
    const { hangs } = this
    if (hangs !== (this.canvas.dataset.superfamousMoored === 'true')) this.canvas.dataset.superfamousMoored = String(hangs)
    return hangs ? { rise: 0 } : null
  }
  /** Hands off the jetpack, high up: hanging there, if that is wanted. `drop` lets go of the sky. */
  private hover(jet: boolean, firing: boolean, drop: boolean, rise: number) {
    if (!jet || (!firing && this.body.grounded)) this.aloft = false
    else if (firing) this.aloft = true
    else if (drop) this.aloft = false
    const hangs = this.hovers && this.aloft && !firing
    if (hangs && !this.hung) { this.hung = true; this.say(this.immersive ? 'Hovering, hands free. A lets you drop.' : 'Hovering. C takes you down.', 3) }
    this.canvas.dataset.superfamousHover = hangs ? 'hanging' : this.hovers ? 'on' : 'off'
    return hangs ? { rise } : null
  }
  /** The page's H, and a tile on the deck. */
  toggleHover() {
    this.hovers = !this.hovers; this.hung = false
    try { this.storage?.setItem(HOVER_KEY, this.hovers ? 'on' : 'off') } catch { /* for this visit only */ }
    this.canvas.dataset.superfamousHover = this.hovers ? 'on' : 'off'
    this.say(this.hovers ? 'Hover: on. Let go of the jetpack in the air and you stay there.' : 'Hover: off. Let go of the jetpack and you fall.', 4)
  }
  private pulled = false
  /** Says how tall they have become, once they let go. */
  private sizeUp(pulling: boolean) {
    if (pulling === this.pulled) return
    this.pulled = pulling
    if (pulling) return
    const high = 1.75 * this.wish
    this.say(this.wish === 1 ? 'Your own size again.' : `You are ${high < 1 ? Math.round(high * 100) + ' cm' : high.toFixed(1) + ' m'} tall. ${this.wish > 2 ? 'Mind the taxis.' : this.wish < 0.5 ? 'Mind the taxis!' : ''}`, 3)
  }
  /** Whatever carries them besides their own weight. In a leap the stick has no say: it goes where it was aimed. */
  private flying(): Pick<Push, 'ropes' | 'bounce'> & Partial<Push> {
    return { ropes: this.held(), ...(this.move === 'swing' ? { bounce: SWING.bounce } : {}), ...(this.springing ? { weight: LEAP.weight, walk: [0, 0, 0] as Vec3 } : {}) }
  }
  /** Held, a hand shows where it would take you; opened, you are on your way. */
  private aim(side: Holder, held: boolean, here: Vec3, at: Vec3, way: Vec3, tall: number, gentle = false) {
    const { move } = this, steady = this.steady[side]
    if (move !== 'blink' && move !== 'leap') { this.aims[side] = null; steady.forget(); return }
    this.from[side] = at
    if (held) {
      const calm = side === 'page' ? way : steady.ease(way, this.stepped)
      const to: Leap = move === 'leap' ? { ...perch(this.solids, here, at, calm, tall, this.acts.pads()), over: 0 } : { at: blinkBeside(this.solids, at, calm, this.acts.lures(), tall) ?? blinkTo(this.solids, here, at, calm, tall), wall: null, over: 0 }
      if (move === 'leap') to.over = clear(this.solids, here, to.at, tall)
      this.aims[side] = to.at; this.walls[side] = to.wall; this.overs[side] = to.over
      steady.keep(to, this.seconds)
      // Out of one zip and into the next: they stay up while they look for it.
      if (move === 'blink' && !this.body.grounded && this.seconds < this.zipped + 3) this.clinging = Math.max(this.clinging, this.seconds + 0.12)
      return
    }
    const aim = this.aims[side] ? steady.take() : null
    this.aims[side] = null
    if (!aim) { steady.forget(); return }
    if (move === 'leap') { this.next = aim; if (side !== 'page') this.travel.haptic(side, 0.5); return }
    if (this.dashing || this.seconds - this.zipped < BLINK.rest) return
    this.smoke(here, tall)
    this.clinging = -9; this.body.still(); this.body.grounded = false; this.streak.going = false
    this.audio.zip(); if (side !== 'page') this.travel.haptic(side, 0.9)
    this.dashing = { from: [...here], to: aim.at, since: this.seconds, long: gentle ? 0 : dashOf(Math.hypot(aim.at[0] - here[0], aim.at[1] - here[1], aim.at[2] - here[2])), side }
    this.canvas.dataset.superfamousBlinks = String(Number(this.canvas.dataset.superfamousBlinks ?? 0) + 1)
  }
  private smoke(at: Vec3, tall: number) { for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 0.85 + (i % 5) * 0.14; this.spark([at[0] + Math.cos(a) * r, at[1] - tall + (i / 22) * tall, at[2] + Math.sin(a) * r], [Math.cos(a) * 2.2, 0.5, Math.sin(a) * 2.2], i % 4 ? [0.13, 0.04, 0.24] : [0.4, 0.22, 0.55], i % 4 ? 0.3 : 0.07, 0.6, 0.5) } }
  /** One step of a zip: there in a moment, and into whoever was in the way of it. True while it lasts. */
  private dashed(here: Vec3): boolean {
    const d = this.dashing
    if (!d) return false
    const t = d.long ? Math.min(1, (this.seconds + this.stepped - d.since) / d.long) : 1, at = dash(d.from, d.to, t)
    for (let i = 0; i < 6; i++) { const k = Math.random(), a = Math.random() * 6.28, r = 0.7 + Math.random() * 0.8; this.spark([here[0] + (at[0] - here[0]) * k + Math.cos(a) * r, here[1] - 0.6 + (at[1] - here[1]) * k + Math.sin(a) * r, here[2] + (at[2] - here[2]) * k], [0, 0, 0], i % 2 ? [0.69, 0.42, 1] : [0.4, 0.9, 1], 0.1, 0.35) }
    here[0] = at[0]; here[1] = at[1]; here[2] = at[2]
    this.body.still(); this.body.grounded = false
    if (t < 1) return true
    this.dashing = null; this.zipped = this.seconds
    const feet = here[1] - this.tall, high = feet - this.solids.under(here[0], here[2], feet) > 0.3
    if (high) this.clinging = this.seconds + BLINK.hangs
    this.smoke(here, this.tall)
    if (this.acts.bump(here)) { this.travel.haptic('left', 1); this.travel.haptic('right', 1); if (high) this.clinging = this.seconds + BLINK.hangs * 1.6 }
    return true
  }
  /** Quick legs take a moment to get going. */
  private quicken(run: boolean, push: number, seconds: number, gentle: boolean) {
    this.pace = run && push > 0.2 ? Math.min(RUN.most * (gentle ? 0.55 : 1), Math.max(6, this.pace) + RUN.gain * Math.min(0.1, seconds)) : 0
    return this.pace
  }
  /** Legs like springs: off the floor or a wall as soon as there is one underfoot, and stuck to a wall when they meet it. */
  private springs(here: Vec3, tall: number) {
    if (this.move !== 'leap' || this.size !== 1) { this.springing = this.next = null; if (this.move !== 'blink') this.clinging = -9; return }
    const hanging = this.seconds < this.clinging
    if (!this.next || (!this.body.grounded && !hanging && !this.borne)) return
    const { at, wall, over } = this.next, { speed, seconds } = spring(here, at, over)
    this.next = null; this.clinging = -9
    this.body.speed = speed; this.body.grounded = false; this.springing = { wall, at, until: this.seconds + seconds * 1.4 }
    this.audio.boing(); this.travel.haptic('left', 0.7); this.travel.haptic('right', 0.7)
    for (let i = 0; i < 14; i++) { const a = i * 0.45; this.spark([here[0] + Math.sin(a) * 0.5, here[1] - tall + 0.1, here[2] + Math.cos(a) * 0.5], [Math.sin(a) * 3, 0.6, Math.cos(a) * 3], [0.35, 0.8, 0.45], 0.12, 0.5, 1) }
    this.canvas.dataset.superfamousLeaps = String(Number(this.canvas.dataset.superfamousLeaps ?? 0) + 1)
    this.famous(FAME.leap)
  }
  /** One step of a leap: down on something, or against a wall and stuck there. */
  private leapt(from: Vec3, to: Vec3, before: Vec3, tall: number) {
    if (!this.springing) return
    const v = this.body.speed, feet = to[1] - tall
    // Feet that land where they were sent stay there.
    if (this.body.grounded) { this.springing = null; this.body.still(); this.acts.landed = [to[0], feet, to[2]]; this.audio.thump(0.7, 1); return }
    const went = Math.hypot(before[0], before[2]), goes = Math.hypot(v[0], v[2])
    const { at, wall } = this.springing, near = Math.hypot(to[0] - at[0], to[1] - at[1], to[2] - at[2]), there = wall && (near < 0.25 || (near < 1.1 && near > Math.hypot(from[0] - at[0], from[1] - at[1], from[2] - at[2])))
    if (there || (went > 3 && goes < went * 0.5 && feet > this.solids.under(to[0], to[2], feet) + 0.8)) {
      this.springing = null; this.clinging = this.seconds + LEAP.clings; this.body.still(); this.body.grounded = false
      this.audio.stick(); this.travel.haptic('left', 0.9); this.travel.haptic('right', 0.9)
      this.canvas.dataset.superfamousClings = String(Number(this.canvas.dataset.superfamousClings ?? 0) + 1)
    } else if (this.seconds > this.springing.until + 6) this.springing = null
  }
  /** Something worth filming: it charges the big power. */
  private famous(much: number) { if (this.acts.fame.add(much)) this.full() }
  private full() { this.audio.chime(9); this.say(`Fame: full. ${this.immersive ? 'Tap B or touch the left wrist meter' : bindings.words('city', 'Press B')} for ${ACTS[this.loadout.picks.big].name}.`, 5) }
  /** A tap of B in VR or B on the page: the big power, once it is charged, and away with it again. */
  bigPower() {
    if (!this.built || this.race) return
    if (this.acts.lent || this.acts.bout?.game === 'pads') { this.say('Finish this first, or call it off.', 2); return }
    const { fame } = this.acts, big = this.loadout.picks.big, now = fame.toggle()
    if (now === 'empty') { this.say(`Fame: ${Math.floor(fame.charge * 100)}%. Do something worth filming.`, 3); return }
    this.bigTurned(now === 'on')
    if (now === 'off') { this.say('Yourself again.', 2); return }
    this.audio.fanfare()
    // It shows what it does at once: up they go, and their hands take it from there.
    if (big === 'size') this.spurt = { from: this.seconds, next: 0 }
    if (this.meter) this.meter.known = true
    this.say(`${ACTS[big].name}! ${this.immersive ? ACTS[big].how : bindings.words('city', ACTS[big].keys)}`, 6)
  }
  private bigTurned(on: boolean) {
    this.spurt = null
    this.letGo(); this.acts.rest(); this.pageDown = false; this.pace = 0
    this.course.stop(); this.springing = this.next = this.dashing = null
    for (const side of ['left', 'right', 'page'] as const) this.aims[side] = null
    this.canvas.dataset.superfamousBig = on ? this.loadout.picks.big : ''
  }
  private held() { return [this.ropes.left, this.ropes.right, this.ropes.page].filter((rope): rope is Rope => !!rope) }
  private letGo() { this.ropes.left = this.ropes.right = this.ropes.page = null; this.audio.jet(0) }
  /** A closing hand shoots a line, an arm pulled back reels it in, and an opening hand lets it go with a small leap. `idle` hands are at something else. */
  private hang(side: Holder, held: boolean, here: Vec3, at: Vec3, way: Vec3, look: Vec3, idle = false) {
    this.from[side] = at
    const before = this.gripped[side], arm = this.arms[side], rope = this.ropes[side]
    this.gripped[side] = held
    if (rope && (!held || this.move !== 'swing')) { this.ropes[side] = null; arm.length = 0; if (!this.body.grounded && !this.held().length) { flyOn(this.body.speed); if (side !== 'page') this.travel.haptic(side, 0.35) } }
    if (this.move !== 'swing') { this.catches[side] = null; return }
    if (rope && held) {
      this.catches[side] = null
      arm.push({ at: this.seconds, hand: [at[0] - here[0], at[1] - here[1], at[2] - here[2]] })
      while (arm.length > 2 && this.seconds - arm[1]!.at > 0.08) arm.shift()
      const first = arm[0]!, last = arm[arm.length - 1]!, took = last.at - first.at, d = rope.anchor.map((v, i) => v - at[i]!) as Vec3, far = Math.hypot(...d) || 1
      if (took > 0.05 && [0, 1, 2].reduce((n, i) => n - (last.hand[i]! - first.hand[i]!) * d[i]! / far, 0) / took > PULL) this.reel(side, rope, here)
      return
    }
    // A ring shows what the line would catch, looked for every few frames.
    if (!held && !before) { this.looks = (this.looks + 1) % 7; if (idle) this.catches[side] = null; else if (!this.looks || !this.catches[side]) this.catches[side] = shoot(this.solids, at, way, look)?.anchor ?? null }
    if (!held || before) return
    const line = this.ropes[side] = shoot(this.solids, at, way, look)
    this.catches[side] = null; arm.length = 0
    if (!line) { if (this.seconds - this.missedAt > 5) { this.missedAt = this.seconds; this.say('Nothing there to hang from. Look for the ring.') } return }
    this.shotAt[side] = this.seconds
    this.audio.line()
    if (side !== 'page') this.travel.haptic(side, 0.8)
    for (let i = 0; i < 8; i++) this.spark(line.anchor, [(Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4], [0.7, 0.95, 1], 0.22, 0.4, 1)
    this.canvas.dataset.superfamousLines = String(Number(this.canvas.dataset.superfamousLines ?? 0) + 1)
  }
  private looks = 0
  private reel(side: Holder, rope: Rope, here: Vec3) {
    if (rope.yank > 0) return
    yank(rope, here, this.body.speed)
    this.arms[side].length = 0
    this.audio.reel(); if (side !== 'page') this.travel.haptic(side, 1)
    this.canvas.dataset.superfamousReels = String(Number(this.canvas.dataset.superfamousReels ?? 0) + 1)
  }
  /** The jump, on a line: up it. */
  private reelIn(here: Vec3) { for (const side of ['left', 'right', 'page'] as const) { const rope = this.ropes[side]; if (rope) this.reel(side, rope, here) } }
  private exhaust(at: Vec3, way: Vec3) {
    for (let i = 0; i < 2; i++) this.spark([at[0] + way[0] * 0.35, at[1] + way[1] * 0.35, at[2] + way[2] * 0.35], [way[0] * 16 + (Math.random() - 0.5) * 2.4, way[1] * 16 + (Math.random() - 0.5) * 2.4, way[2] * 16 + (Math.random() - 0.5) * 2.4], [1, 0.45 + Math.random() * 0.35, 0.16], 0.2, 0.34)
  }
  /** One step of a body carried by its spare arms: over things, up walls and out of a fall. */
  private bear(here: Vec3, tall: number, seconds: number, walk: Vec3, look: Vec3, push: boolean) {
    const shoved = this.seconds < this.shove.until
    this.clinging = -9
    if (push) { this.audio.boing(); this.travel.haptic('left', 0.7); this.travel.haptic('right', 0.7) }
    const to = this.carry.step(this.solids, here, tall, seconds, shoved ? [this.shove.x, 0, this.shove.z] : walk, look, push)
    this.body.speed = [...this.carry.speed]; this.body.grounded = false
    here[0] = to[0]; here[1] = to[1]; here[2] = to[2]
  }
  /** Where the four hands are. They come and go with the power. */
  private runSpares(here: Vec3, seconds: number, look: Vec3) {
    const { borne } = this
    if (borne !== this.wasBorne) { this.wasBorne = borne; if (borne) { this.carry.begin(this.body.speed); this.spares.begin(); this.audio.stick() } else { this.limbs?.hide(); this.clinging = -9 } }
    if (this.limbs) this.acts.prize(this.limbs)
    if (!borne) return
    // After a leap they take over from where it left off.
    if (this.springing) this.carry.begin(this.body.speed)
    const yaw = Math.atan2(look[0], look[2]), hard = Math.min(1, Math.hypot(...this.carry.speed) / 6), took = this.spares.step(this.solids, seconds, here, yaw, this.carry.speed, this.carry.wall)
    for (const at of took) { this.audio.slap(hard); if (hard > 0.3) { this.travel.haptic('left', 0.12); this.travel.haptic('right', 0.12) } for (let i = 0; i < 5; i++) this.spark([...at], [(Math.random() - 0.5) * 2.4, Math.random() * 1.6, (Math.random() - 0.5) * 2.4], [0.6, 0.5, 0.45], 0.09, 0.5, 2) }
    this.canvas.dataset.superfamousHolds = String(Number(this.canvas.dataset.superfamousHolds ?? 0) + took.length)
    this.limbs?.show(this.spares, here, yaw, this.acts.grabs())
  }
  /** One step of a body with weight. Writes the new place into `here`. */
  private travelTo(here: Vec3, tall: number, seconds: number, push: Push) {
    if (this.seconds < this.clinging && !push.jump) { this.body.still(); this.body.grounded = false; return }
    if (push.jump) this.clinging = -9
    const leaping = !!this.springing, from: Vec3 = [...here], before: Vec3 = [...this.body.speed], shoved = this.seconds < this.shove.until, to = this.body.move(this.solids, here, tall, seconds, shoved ? { ...push, walk: [this.shove.x, 0, this.shove.z], ropes: [], jump: false } : push, this.size), s = this.size
    if (s === 1) { this.arrived(from, to, tall); this.leapt(from, to, before, tall) }
    here[0] = to[0]; here[1] = to[1]; here[2] = to[2]
    if (this.body.landed < (leaping ? 24 : 11)) return
    // A landing worth a photograph.
    for (let i = 0; i < 36; i++) { const a = i * 0.349 * 0.5; this.spark([to[0] + Math.sin(a) * 0.6 * s, to[1] - tall + 0.12 * s, to[2] + Math.cos(a) * 0.6 * s], [Math.sin(a) * 9 * s, 0.8 * s, Math.cos(a) * 9 * s], [1, 0.8, 0.5], 0.3 * s, 0.55, 2) }
    this.audio.thump(1.3, 1); this.travel.haptic('left', 1); this.travel.haptic('right', 1)
  }
  /** True flight: eases toward a wish, hangs still without one, and stops at walls. */
  private soar(here: Vec3, wish: Vec3, tall: number, seconds: number) {
    const dt = Math.min(0.1, seconds), from: Vec3 = [...here]
    if (this.seconds < this.shove.until) wish = [this.shove.x, 0, this.shove.z]
    const speed = this.body.speed = glide(this.body.speed, wish, seconds), step = speed.map(v => v * dt) as Vec3, to = this.solids.slide(here, step, tall)
    // What a wall stopped does not push on.
    for (let i = 0; i < 3; i++) if (Math.abs(to[i]! - here[i]! - step[i]!) > Math.abs(step[i]!) * 0.5 + 1e-4) speed[i] = 0
    this.body.grounded = wish[1] <= 0 && to[1] - tall - this.solids.under(to[0], to[2], to[1] - tall) < 0.06
    this.arrived(from, to, tall)
    here[0] = to[0]; here[1] = to[1]; here[2] = to[2]
  }
  /** The two games that go on by themselves: rings on a jetpack, and metres without touching the street. */
  private arrived(from: Vec3, to: Vec3, tall: number) {
    if (this.move === 'jet') {
      const event = this.course.step(from, to, this.stepped)
      if (event) { this.audio.chime('time' in event ? 12 : event.passed); this.famous(FAME.ring); this.travel.haptic('left', 0.6); this.travel.haptic('right', 0.6); this.burst(to) }
      if (event && 'time' in event) this.scored('rings', event.time)
      else if (event) this.say(event.passed === 1 ? 'The runway is open. Go!' : `${event.passed} of ${this.plan.rings.length} · ${this.course.seconds.toFixed(1)} s`, 1.6)
      if (this.course.seconds > 240) { this.course.stop(); this.say('The runway has closed for the evening.') }
    } else if (this.course.running) this.course.stop()
    const before = Math.floor(this.streak.metres / 250), metres = this.streak.step(from, to, this.held().length > 0, this.body.grounded && to[1] - tall < 0.3)
    if (metres !== null && metres > 60) this.scored('swing', metres)
    else if (this.streak.going && Math.floor(this.streak.metres / 250) > before) { this.famous(FAME.metres); this.say(`${Math.floor(this.streak.metres / 250) * 250} m off the pavement`, 1.6) }
  }
  private burst([x, y, z]: Vec3) { for (let i = 0; i < 24; i++) { const a = i * 2.4; this.spark([x, y - 0.4, z], [Math.cos(a) * 5, Math.sin(a) * 5, Math.sin(a * 1.7) * 5], [1, 0.82, 0.3], 0.24, 0.6, 1) } }
  /** A game has ended: into the book, and out loud. */
  private scored(game: Game, score: number) {
    const place = this.scores.add(game, score), { name } = GAMES[game], said = `${game === 'rings' ? score.toFixed(1) : Math.round(score)} ${units(game, score)}`
    this.canvas.dataset.superfamousScore = `${game}:${said}:${place ?? '-'}`
    if (place === 1) this.audio.fanfare()
    this.say(`${name}: ${said}. ${place === 1 ? 'The best yet!' : place ? `Number ${place} on the board.` : 'Not a record.'}`, 6)
    return place
  }
  private finish(game: Game, score: number) {
    this.canvas.dataset.superfamousBout = `${game}:over`
    this.ended = { game, score, place: this.scored(game, score) }
    this.famous(FAME.game)
    this.redeck(this.endPage())
  }
  private stepped = 1 / 72
  /** The flat page: turns the camera's own small step into the same moves. */
  desktop(position: Vector3, before: Vector3, look: Vector3, keys: CityKeys, seconds: number) {
    const dt = Math.min(0.1, Math.max(0.001, seconds)), want: Vec3 = [(position.x - before.x) / dt, (position.y - before.y) / dt, (position.z - before.z) / dt], push = Math.hypot(...want), facing: Vec3 = [look.x, look.y, look.z]
    const here = this.local(before), jump = keys.up && !this.tapped.a
    this.tapped.a = keys.up; this.stepped = dt
    if (this.carried) { [here[0], here[1], here[2]] = [this.carried[0], this.carried[1] + heightOf(this.size, 1.65, this.stands), this.carried[2]]; this.carried = null; this.body.still() }
    if (this.race) { const { right } = this.race; this.racing(here, 1.65, dt, push > 0.05 ? Math.max(-1, Math.min(1, (want[0] * right[0] + want[2] * right[2]) / push)) : 0, jump, keys.down); this.stood = [...here]; position.set(...this.out(here)); return }
    // The button makes a page's visitor larger for as long as it is held, and with Shift smaller.
    this.tall = 1.65
    const sizable = this.acts.big === 'size', sizing = sizable && this.pageDown && this.acts.bout?.game !== 'press'
    if (sizing) this.spurt = null
    if (sizing) this.wish = Math.max(SIZE.least, Math.min(SIZE.most, this.wish * Math.exp((keys.fast ? -1 : 1) * dt * 1.1)))
    else if (!sizable) this.wish = 1
    else if (!this.spurt && Math.abs(Math.log(this.wish)) < SIZE.own) this.wish = 1
    if (sizable) this.sizeUp(sizing)
    this.resize(here, 1.65, dt, sizing)
    const free = this.size === 1, high = this.stature
    const level = Math.hypot(want[0], want[2]), flat: Vec3 = push > 0.05 && level > 1e-3 ? [want[0] / level, 0, want[2] / level] : [0, 0, 0], going = flat[0] || flat[2] ? 1 : 0
    if (free && this.move === 'soar' && (keys.up || !this.body.grounded)) {
      const speed = Math.min(1, push / 4) * (keys.fast ? FLY.boost : FLY.cruise), wish: Vec3 = push <= 0.05 ? [0, 0, 0] : [want[0] / push * speed, want[1] / push * speed, want[2] / push * speed]
      wish[1] += (Number(keys.up) - Number(keys.down)) * FLY.rise * (keys.fast ? 2 : 1)
      this.soar(here, wish, 1.65, dt)
    } else {
      const jet = free && this.move === 'jet', burn = jet && keys.up, top = this.quicken(free && this.move === 'speed', going, dt, false), pace = free && this.move === 'speed' ? top : keys.fast ? 7.5 : 4.2
      this.hang('page', keys.line && free, here, [here[0] + look.z * 0.25, here[1] - 0.35, here[2] - look.x * 0.25], [look.x, look.y + 0.15, look.z], facing)
      if (jump) this.reelIn(here)
      this.springs(here, 1.65)
      if (free) this.aim('page', keys.line, here, [here[0] + look.z * 0.2, here[1] - 0.4, here[2] - look.x * 0.2], facing, 1.65)
      if (burn) this.exhaust([here[0], here[1] - 1.2, here[2]], [0, -1, 0])
      this.audio.jet(burn ? 2 : 0)
      if (this.borne && !this.springing) { this.dashing = null; this.bear(here, high, dt, [flat[0] * ARMS.pace, 0, flat[2] * ARMS.pace], facing, jump) }
      else if (!this.dashed(here)) this.travelTo(here, high, dt, { walk: [flat[0] * pace, 0, flat[2] * pace], force: burn ? [flat[0] * 11, 16, flat[2] * 11] : [0, 0, 0], hover: this.hover(jet, burn, false, keys.down ? -1 : 0), ...this.flying(), look: facing, jump: jump && !jet, drag: jet ? JET.drag : this.springing ? 0 : SWING.drag, most: this.springing ? 90 : jet ? JET.most : SWING.most })
    }
    this.stood = [...here]
    position.set(...this.out(here))
    this.pageFists(here, facing, going)
    this.march(here, dt, facing)
    this.runSpares(here, dt, facing)
    const reach = this.size, aim = this.acts.on('page') === 'magic' ? null : this.pageAim()
    if (aim) this.acts.hand('page', this.pageDown, [here[0] + aim.way[0] * 0.6 * reach, here[1] - 0.12 * reach + aim.way[1] * 0.6 * reach, here[2] + aim.way[2] * 0.6 * reach], aim.way, here, facing, this.world, dt)
  }

  /** On the page there are no hands to follow: a giant's hang low in the picture, sway as they walk, and one strikes where the button points. */
  private pageFists(here: Vec3, look: Vec3, going: number) {
    this.fists.length = 0; this.handsFull = false; this.wrist = this.finger = null
    if (Math.abs(Math.log(this.size)) < Math.log(GIANT.shows)) return
    const s = handsOf(this.size), flat = Math.hypot(look[0], look[2]) || 1, x = look[0] / flat, z = look[2] / flat, aim = this.pageDown ? this.pageAim() : null
    for (const side of ['left', 'right'] as const) {
      const out = side === 'left' ? -1 : 1, foot = this.stride.feet[side === 'left' ? 1 : 0], swing = foot.t < 1 ? Math.sin(foot.t * Math.PI) * 0.09 * going : 0, strikes = side === 'right' && this.seconds - this.pageHeld < 0.3 && aim
      const at: Vec3 = strikes ? [here[0] + aim.way[0] * 0.6 * s, here[1] + (aim.way[1] * 0.6 - 0.12) * s, here[2] + aim.way[2] * 0.6 * s] : [here[0] + (z * out * 0.27 + x * (0.42 + swing)) * s, here[1] + (-0.3 + swing * 0.5 + look[1] * 0.3) * s, here[2] + (-x * out * 0.27 + z * (0.42 + swing)) * s]
      this.fists.push({ side, at, way: strikes ? aim.way : [x * 0.95 - z * out * 0.12, 0.2, z * 0.95 + x * out * 0.12], up: [-z * out * 0.35, 1, x * out * 0.35], closed: true })
    }
  }

  // --- the deck and Rush Hour ---------------------------------------------
  setMove(move: Move) {
    if (move === 'soar' && !this.kit.has('soar')) { this.say('One way to move is still hidden.'); return }
    this.picked = move; this.latest = move; this.letGo(); this.springing = this.next = this.dashing = null; this.clinging = -9; this.course.stop(); this.pace = 0
    this.canvas.dataset.superfamousMove = move
    this.say(`${MOVES[move].name}. ${this.immersive ? MOVES[move].how : bindings.words('city', MOVES[move].keys)}`, 6)
  }
  /** The power chosen last, whose use the tablet explains. */
  private latest: PowerId | null = null
  get lastPower(): PowerId { return this.latest ?? this.picked as PowerId }
  /** Every power there is, for the tablet's Powers tab and the page's: the same choice as on the deck. */
  powers(hand = this.immersive): PowersView {
    const { picks } = this.loadout, latest = this.latest ?? this.picked, m = MOVES[latest as Move] ?? ACTS[latest as Act]
    return {
      cards: [
        ...MOVE_ORDER.map(id => ({ id, name: MOVES[id].name, color: MOVES[id].color, slot: 'mobility' as const, picked: this.picked === id, hidden: id === 'soar' && !this.kit.has('soar'), tutorial: hand ? MOVES[id].how : bindings.words('city', MOVES[id].keys) })),
        ...ACT_ORDER.map(id => ({ id, name: ACTS[id].name, color: ACTS[id].color, slot: SLOT_OF[id], picked: picks[SLOT_OF[id]] === id, hidden: false, tutorial: hand ? ACTS[id].how : bindings.words('city', ACTS[id].keys) })),
      ],
      slots: { mobility: { name: SLOTS.mobility.name, by: hand ? 'Grip on either free hand' : SLOTS.mobility.page }, attack: { name: SLOTS.attack.name, by: hand ? SLOTS.attack.hands : SLOTS.attack.page }, utility: { name: SLOTS.utility.name, by: hand ? SLOTS.utility.hands : SLOTS.utility.page }, big: { name: SLOTS.big.name, by: hand ? 'When charged: tap right B with tablet stowed, or touch left wrist meter' : bindings.words('city', SLOTS.big.page) } },
      controller: hand,
      how: `${m.name}: ${hand ? m.how : bindings.words('city', m.keys)}`, works: this.inside,
    }
  }
  /** For the page's own buttons: how they move now, and the big power they carry. */
  get equippedMove() { return this.picked }
  get buttons() { return { move: this.move, big: ACTS[this.loadout.picks.big].name, on: this.acts.fame.on, charge: this.acts.fame.charge } }
  /** From the tablet or the page's panel, wherever the visitor is. */
  choosePower(id: PowerId) {
    if ((ACT_ORDER as readonly string[]).includes(id)) this.setAct(id as Act); else this.setMove(id as Move)
  }
  private allPowers() {
    this.kit.all = this.acts.fame.endless = !this.kit.all
    try { this.storage?.setItem(ALL_POWERS_KEY, this.kit.all ? 'on' : 'off') } catch { /* for this visit only */ }
    if (!this.kit.all && !this.kit.has('soar') && this.picked === 'soar') this.picked = 'jet'
    this.say(this.kit.all ? 'Every power is yours.' : 'The hidden ones are hidden again.')
  }
  /** The page's P, and a tap of X on the left controller. */
  toggleDeck(eyes?: Vector3, look?: Vector3) {
    if (!this.inside) return
    if (this.race) { this.leaveRace(); this.say('Back in the city.'); return }
    if (this.acts.bout && !this.acts.fights.run) { this.acts.stop(); this.say('Called off.'); return }
    if (this.deck.open) { this.deck.hide(); this.ended = null; return }
    const at = eyes ?? (this.lastEyes ? new Vector3(...this.out(this.lastEyes)) : null)
    if (at) this.deck.show(this.powerPage(), at, look ?? this.facing)
  }
  private redeck(page: DeckPage) { if (this.lastEyes) this.deck.show(page, new Vector3(...this.out(this.lastEyes)), this.facing) }
  private bestOf(game: Game) { const top = this.scores.best(game)[0]; return top ? `Best: ${top.score} ${units(game, top.score)}, ${top.who}` : 'No record yet' }
  private powerPage(): DeckPage {
    const hand = this.immersive, admin = this.travel.admin(), games = this.tab === 'games', labels: [string, number, number][] = [], tiles: Tile[] = ([['places', 'Places', '#ff5fa2'], ['powers', 'Powers', '#5fe0e6'], ['games', 'Games', '#ffd23f'], ...(this.art ? [['art', 'Billboards', '#ff9a3b']] as const : [])] as const).map(([id, title, color], i, all) => ({ id: 'tab-' + id, x: 28 + i * 978 / all.length, y: 96, w: 978 / all.length - 10, h: 62, title, color, on: this.tab === id }))
    const art = this.tab === 'art' ? this.art?.tiles() : undefined
    if (this.tab === 'places') {
      ;(Object.keys(AVENUES) as Avenue[]).forEach((id, i) => tiles.push({ id: 'street-' + id, x: 28 + i * 243.4, y: 170, w: 236, h: 56, title: AVENUES[id].name, color: AVENUES[id].color, on: this.street === id }))
      const here = [{ id: 'middle', name: 'The middle', line: 'Back where the signs are', color: '#ffffff' }, ...PLACES.filter(place => place.avenue === this.street), ...(this.street === 'east' ? [{ id: 'hall', name: 'The old hall', line: 'Through the arch by the Sommelier', color: '#5fe0e6' }] : [])]
      here.forEach(({ id, name, line, color }, i) => tiles.push({ id: 'place-' + id, x: 28 + (i % 3) * 326, y: 238 + Math.floor(i / 3) * 104, w: 316, h: 96, title: name, line, color }))
    } else if (art) tiles.push(...art.tiles)
    else if (games) PLAYED.forEach(([id, color], i) => tiles.push({ id: 'game-' + id, x: 28 + (i % 3) * 326, y: 172 + Math.floor(i / 3) * 96, w: 316, h: 90, title: GAMES[id].name, line: this.bestOf(id), color }))
    else {
      const by = (slot: Slot) => `${hand ? SLOTS[slot].hands : bindings.words('city', SLOTS[slot].page)}: ${SLOTS[slot].name.toLowerCase()}`, put = (slot: Exclude<Slot, 'mobility'>, x: number, y: number, wide: number) => inSlot(slot).forEach((id, i, all) => { const a = ACTS[id], w = wide / all.length; tiles.push({ id: 'act-' + id, x: x + i * w, y, w: w - 8, h: 114, title: a.name, line: hand ? a.brief[0] : bindings.words('city', a.brief[1]), color: a.color, on: this.loadout.picks[slot] === id }) })
      MOVE_ORDER.forEach((id, i, all) => { const m = MOVES[id], mine = id !== 'soar' || this.kit.has('soar'); tiles.push({ id: 'move-' + id, x: 28 + i * 976 / all.length, y: 198, w: 976 / all.length - 8, h: 142, title: mine ? m.name : '???', line: mine ? hand ? m.brief[0] : bindings.words('city', m.brief[1]) : 'Hidden, where only heroes go.', color: m.color, on: this.picked === id, faint: !mine }) })
      put('attack', 28, 380, 486); put('utility', 518, 380, 486); put('big', 28, 534, 976)
      const { charge, ready, on } = this.acts.fame
      labels.push([by('mobility'), 30, 178], [by('attack'), 30, 360], [by('utility'), 520, 360], [`${by('big')}, ${on ? 'on' : ready ? 'charged' : `${Math.floor(charge * 100)}% charged by fame`}`, 30, 514])
    }
    const fight = !!this.acts.fights.run, last = [{ id: 'close', title: fight ? 'Back to the fight' : 'Close', color: '#ff4f9a' }, ...(fight ? [{ id: 'leave', title: 'Leave the fight', color: '#ffd23f' }] : []), ...(this.tab === 'powers' ? [{ id: 'hover', title: `Hover: ${this.hovers ? 'on' : 'off'}`, color: '#ff9a3b', on: this.hovers }] : []), ...(hand ? [{ id: 'tablet', title: 'Tablet', color: '#7dff9a' }] : []), ...(admin ? [{ id: 'all', title: `All powers: ${this.kit.all ? 'on' : 'off'}`, color: '#d9b3ff', on: this.kit.all }] : [])], wide = 968 / last.length
    last.forEach((t, i) => tiles.push({ ...t, x: 28 + i * wide, y: 660, w: wide - 10, h: 80 }))
    return { title: this.tab === 'places' ? 'GO SOMEWHERE' : art ? 'YOUR ART HERE' : 'YOUR POWERS', tiles, notes: [...labels.map(([text, x, y]) => ({ text, x, y, size: 25, color: '#ffd23f' })), ...art?.notes ?? []] }
  }
  private endPage(): DeckPage {
    const { game, score, place } = this.ended!, unit = units(game, score), list = this.scores.best(game), notes: NonNullable<DeckPage['notes']>[number][] = [{ text: `${score} ${unit}`, x: 512, y: 150, size: 96, align: 'center' }, { text: place === 1 ? 'The best yet' : place ? `Number ${place} on this headset` : 'Not on the board this time', x: 512, y: 226, size: 34, color: '#5fe0e6', align: 'center' }]
    list.forEach((row, i) => notes.push({ text: `${i + 1}   ${row.who}   ${Math.round(row.score)}`, x: 60, y: 300 + i * 56, size: 40, color: place === i + 1 ? '#ffd23f' : '#ffffff' }))
    const tiles: Tile[] = [{ id: 'game-' + game, x: 28, y: 640, w: 480, h: 100, title: 'Once more', color: '#ffd23f' }, { id: 'close', x: 518, y: 640, w: 478, h: 100, title: 'Back to the city', color: '#ff4f9a' }]
    if (place) for (let k = 0; k < 3; k++) { const x = 560 + k * 140; tiles.push({ id: `up-${k}`, x, y: 280, w: 128, h: 80, title: '+', color: '#5fe0e6' }, { id: `down-${k}`, x, y: 500, w: 128, h: 80, title: '-', color: '#5fe0e6' }); notes.push({ text: list[place - 1]!.who[k]!, x: x + 64, y: 432, size: 96, align: 'center' }) }
    return { title: GAMES[game].name, notes, tiles }
  }
  private pressTile(id: string) {
    if (this.art?.press(id)) { this.redeck(this.powerPage()); return }
    if (id === 'hover') { this.toggleHover(); this.redeck(this.powerPage()); return }
    const [kind, what] = id.split('-') as [string, string]
    if (kind === 'move') { this.setMove(what as Move); if (this.picked === what) this.deck.hide(); return }
    if (kind === 'act') { this.setAct(what as Act); this.deck.hide(); return }
    if (kind === 'tab') { this.tab = what as Tab; this.redeck(this.powerPage()); return }
    if (kind === 'street') { this.street = what as Avenue; this.redeck(this.powerPage()); return }
    if (id === 'place-hall') { this.deck.hide(); this.travel.leave(); return }
    if (kind === 'place') { this.goTo(id.slice(6)); return }
    if (kind === 'up' || kind === 'down') { if (this.ended?.place) { this.scores.letter(this.ended.game, this.ended.place, Number(what), kind === 'up' ? 1 : -1); this.redeck(this.endPage()) } return }
    if (id === 'all') { if (this.travel.admin()) { this.allPowers(); this.redeck(this.powerPage()) } return }
    this.deck.hide(); this.ended = null
    if (id === 'tablet') this.travel.tablet()
    else if (id === 'leave') { const { run } = this.acts.fights; this.acts.stop(); if (run?.score) this.scored(run.place.id, run.score); else this.say('Called off.') }
    else if (id === 'game-rush') this.startRace()
    else if ((BOUTS as readonly string[]).includes(what)) this.startBout(what as BoutName)
    else if (id === 'game-rings') { this.setMove('jet'); this.say('Fly through the gold ring over the crossing. The clock starts there.', 8) }
    else if (id === 'game-swing') { this.setMove('swing'); this.say('Swing as far as you can. Touch the street and it ends.', 8) }
  }
  startBout(game: BoutName) {
    if (!this.built || this.race || !this.lastEyes) return
    this.deck.hide(); this.ended = null
    // A game lends the big power it needs, and leaves your own charge alone. A fight is fought with your own.
    const place = this.places.find(p => p.id === game)
    if (!place) { this.acts.fame.refund(); this.bigTurned(false) }
    else { this.visited = place; this.strayed = -1; if (!placeAt([place], this.lastEyes[0], this.lastEyes[2])) { this.carried = [place.gate[0] + place.face[0] * 5, 0, place.gate[2] + place.face[2] * 5]; this.lastEyes = [this.carried[0], 1.65, this.carried[2]] } }
    if (game === 'pads') this.setMove('leap')
    if (game === 'prowl') this.setMove('blink')
    const [x, y, z] = this.lastEyes
    this.acts.start(game, this.lastEyes, [this.facing.x, this.facing.y, this.facing.z], this.solids.under(x, z, y - 1))
    if (this.acts.bout?.game === 'press') this.wish = Math.max(5.5, this.wish)
    this.canvas.dataset.superfamousAct = this.acts.on('right')
  }
  startRace() {
    if (!this.built || this.race || !this.lastEyes) return
    if (this.acts.fame.on) { this.acts.fame.refund(); this.bigTurned(false) }
    if (this.size !== 1) { this.wish = 1; this.say('Your own size first. Once more in a moment.', 2); return }
    const [x, y, z] = this.lastEyes, feet = this.solids.under(x, z, y - 1), flat = Math.hypot(this.facing.x, this.facing.z) || 1, ahead: Vec3 = [this.facing.x / flat, 0, this.facing.z / flat]
    this.deck.hide(); this.letGo(); this.acts.quiet(); this.course.stop(); this.streak.going = false; this.body.still(); this.quarry.clear()
    const hidden: Node[] = []
    for (const node of this.root.getChildren(undefined, true)) if (node !== this.dusk && node !== this.rush.root && node !== this.sparkMesh?.mesh && node.isEnabled(false)) { node.setEnabled(false); hidden.push(node) }
    this.race = { base: [x, feet, z], right: [ahead[2], 0, -ahead[0]], ahead, high: 0, up: 0, rising: 0, low: 0, x: 0, hidden, cry: '', until: 0 }
    this.rush.begin(Math.floor(Math.random() * 1e9), [x, feet, z], Math.atan2(ahead[0], ahead[2]))
    this.canvas.dataset.superfamousRush = 'running'
    this.audio.fanfare()
    this.say(this.immersive ? 'Lean or push the stick to dodge. A jumps. Duck under the banners.' : 'A and D dodge, Space jumps, C ducks. P stops.', 5)
  }
  private leaveRace() {
    const race = this.race
    if (!race) return
    for (const node of race.hidden) node.setEnabled(true)
    this.rush.end(); this.race = null; this.body.still()
    this.canvas.dataset.superfamousRush = 'over'
  }
  /** One frame of a run: where the runner is across the street, off it and down, and what they ran into. */
  private racing(here: Vec3, tall: number, seconds: number, sideways: number, jump: boolean, duck: boolean) {
    const race = this.race!, run = this.rush.run!, dt = Math.min(0.05, seconds), { base, right, ahead } = race
    race.high ||= tall
    let x = (here[0] - base[0]) * right[0] + (here[2] - base[2]) * right[2]
    // A teleport is no way to dodge.
    if (Math.abs(x - race.x) > 0.9) x = race.x
    if (Math.abs(sideways) > 0.15) x += sideways * 7 * dt
    race.x = x = Math.max(-RUSH.half, Math.min(RUSH.half, x))
    const along = Math.max(-0.8, Math.min(0.8, (here[0] - base[0]) * ahead[0] + (here[2] - base[2]) * ahead[2]))
    if (jump && !race.up) race.rising = RUSH.jump
    race.rising -= RUSH.weight * dt; race.up = Math.max(0, race.up + race.rising * dt)
    if (!race.up) race.rising = Math.max(0, race.rising)
    race.low += ((duck ? 0.7 : 0) - race.low) * (1 - Math.exp(-dt / 0.06))
    here[0] = base[0] + right[0] * x + ahead[0] * along; here[1] = base[1] + tall - race.low + race.up; here[2] = base[2] + right[2] * x + ahead[2] * along
    // Whoever is tall or seated ducks by the same share of themselves.
    for (const event of run.step(dt, { x, y: (tall - race.low) * 1.65 / race.high + race.up }, race.up)) {
      if (event.kind === 'close') { race.cry = 'CLOSE! +10'; race.until = this.seconds + 0.5; this.audio.pop(); continue }
      this.audio.thump(1.6, 0); this.travel.haptic('left', 1); this.travel.haptic('right', 1)
      if (event.kind === 'hit') { race.cry = ['OUCH!', 'HEADLINES!', 'WATCH IT!'][Math.floor(Math.random() * 3)]!; race.until = this.seconds + 0.8; continue }
      const score = event.score
      here[0] = base[0]; here[1] = base[1] + tall; here[2] = base[2]
      this.leaveRace()
      this.lastEyes = [...here]; this.finish('rush', score)
      return
    }
    // Wind and road dust rushing by.
    for (let i = 0; i < 2; i++) { const side = (Math.random() < 0.5 ? -1 : 1) * (1.5 + Math.random() * 3.5), out = 22 + Math.random() * 14, at = [0, 1, 2].map(k => base[k]! + right[k]! * side + ahead[k]! * out + (k === 1 ? 0.3 + Math.random() * 4 : 0)) as Vec3; this.spark(at, [-ahead[0] * run.speed * 1.4, 0, -ahead[2] * run.speed * 1.4], [0.5, 0.75, 1], 0.07, 0.8) }
    if (this.seconds > race.until) race.cry = ''
    this.rush.draw(race.cry)
    this.canvas.dataset.superfamousMetres = String(Math.floor(run.metres))
  }
  /** Lines, rings and what quick legs leave behind. */
  private runMoves(here: Vec3) {
    const m = this.moving!, feet: Vec3 = [here[0], here[1] - 1.4, here[2]]
    ;(['left', 'right', 'page'] as const).forEach((side, i) => {
      const rope = this.ropes[side], mesh = m.lines[i]!
      if (mesh.isEnabled(false) !== !!rope) mesh.setEnabled(!!rope)
      if (!rope) return
      // Out it goes, and then it is there.
      const hand = this.from[side], out = Math.min(1, (this.seconds - this.shotAt[side]) / 0.1)
      stretch(mesh, hand, out < 1 ? hand.map((v, k) => v + (rope.anchor[k]! - v) * Math.max(0.02, out)) as Vec3 : rope.anchor)
      mesh.scaling.x = mesh.scaling.z = rope.yank > 0 ? 1.7 : 1
    })
    ;(['left', 'right', 'page'] as const).forEach((side, i) => {
      const at = this.move === 'swing' && this.size === 1 && !this.race ? this.catches[side] : null, mesh = m.hooks[i]!
      if (mesh.isEnabled(false) !== !!at) mesh.setEnabled(!!at)
      if (!at) return
      // As large in the picture from near as from far, and facing them.
      const dx = here[0] - at[0], dy = here[1] - at[1], dz = here[2] - at[2], far = Math.hypot(dx, dy, dz) || 1, off = Math.min(1.6, far * 0.3)
      mesh.position.set(at[0] + dx / far * off, at[1] + dy / far * off, at[2] + dz / far * off); mesh.scaling.setAll(0.3 + far * 0.042)
      mesh.rotation.set(Math.PI / 2 - Math.asin(dy / far), Math.atan2(dx, dz), 0)
    })
    ;(['left', 'right', 'page'] as const).forEach((side, i) => {
      const spot = this.aims[side], mesh = m.spots[i]!
      if (mesh.isEnabled(false) !== !!spot) mesh.setEnabled(!!spot)
      if (!spot) return
      const down = this.solids.under(spot[0], spot[2], spot[1] - 1.2)
      mesh.position.set(spot[0], Math.max(down, spot[1] - 1.7), spot[2]); mesh.rotation.y = Math.atan2(spot[0] - here[0], spot[2] - here[2]); mesh.scaling.setAll((1 + Math.sin(this.seconds * 9) * 0.06) * (0.8 + Math.hypot(spot[0] - here[0], spot[1] - here[1], spot[2] - here[2]) * 0.035))
      if (this.move === 'leap') { const wall = this.walls[side]; if (wall) { mesh.position.set(...spot); mesh.rotation.set(Math.PI / 2, Math.atan2(wall[0], wall[2]), 0) } else mesh.rotation.x = 0; for (let k = 1; k < 13; k++) { const at = bow(here, spot, (k + this.seconds * 2 % 1) / 13, this.overs[side]); this.spark([at[0], at[1] - (wall ? 0.2 : 1.4), at[2]], [0, 0, 0], [0.35, 0.95, 0.5], 0.05 + 0.006 * Math.hypot(at[0] - here[0], at[1] - here[1], at[2] - here[2]), 0.02) } return }
      mesh.rotation.x = 0
      for (let k = 1; k < 9; k++) { const at = this.from[side], t = (k + this.seconds * 3 % 1) / 9; this.spark([at[0] + (spot[0] - at[0]) * t, at[1] + (spot[1] - 1.5 - at[1]) * t, at[2] + (spot[2] - at[2]) * t], [0, 0, 0], [0.8, 0.45, 1], 0.05 + 0.09 * t, 0.02) }
    })
    m.hoops.forEach((hoop, i) => {
      const n = this.course.next + i, ring = this.move === 'jet' && this.size === 1 ? this.plan.rings[n] : undefined
      if (hoop.isEnabled(false) !== !!ring) hoop.setEnabled(!!ring)
      if (!ring) return
      const a = this.plan.rings[Math.max(0, n - 1)]!, b = this.plan.rings[Math.min(this.plan.rings.length - 1, n + 1)]!
      hoop.position.set(...ring); hoop.rotation.y = Math.atan2(b[0] - a[0], b[2] - a[2]); hoop.scaling.setAll(i ? 0.8 : 1 + Math.sin(this.seconds * 5) * 0.03)
    })
    const pace = Math.hypot(this.body.speed[0], this.body.speed[2])
    if (this.move === 'speed' && pace > 10 && this.body.grounded) for (const s of [-1, 1]) this.spark([feet[0] + s * 0.15, feet[1], feet[2]], [0, 0.2, 0], s > 0 ? [1, 0.82, 0.25] : [1, 0.35, 0.7], 0.26, 0.9)
  }
  private palm(hand: CityHand, at: Vec3, tip: Vec3 | null, eyes: Vec3, look: Vector3, feet: number) {
    const { side } = hand, palm = this.palms[side], point: Vec3 = [hand.point.x, hand.point.y, hand.point.z], doing = this.doing[side]
    // A palm turned up has the tablet's own small button by it.
    if (side === 'left') { if (!hand.up || hand.up.y > -0.2) this.wrist = { at, way: point } }
    else this.finger = { at: tip ?? [at[0] + point[0] * 0.09 * handsOf(this.size), at[1] + point[1] * 0.09 * handsOf(this.size), at[2] + point[2] * 0.09 * handsOf(this.size)], busy: hand.trigger || hand.squeeze }
    this.fists.push({ side, at, way: point, up: hand.up ? [hand.up.x, hand.up.y, hand.up.z] : [0, 1, 0], closed: hand.trigger || hand.squeeze })
    const act = this.acts.on(side), facing: Vec3 = [look.x, look.y, look.z], trigger = hand.trigger && !hand.busy
    if (act !== 'magic') { palm.put(); this.doing[side] = null; this.acts.hand(side, trigger, at, point, eyes, facing, this.world, this.stepped); return }
    // Drawn while the trigger was down: the shape is the spell, and nothing is thrown.
    const drawn = this.acts.draw(side, trigger && (this.doing[side]?.kind ?? 'fire') === 'fire', at, eyes, facing)
    if (drawn) { palm.put(); this.doing[side] = null; this.castRune(drawn, [at[0] + point[0] * 0.3, at[1] + point[1] * 0.3, at[2] + point[2] * 0.3], point, eyes); this.travel.haptic(side, 1); return }
    if (hand.busy) { palm.put(); this.doing[side] = null; return }
    if (hand.trigger && !doing) this.doing[side] = this.begin(at, point, eyes, [look.x, look.y, look.z], feet)
    else if (!hand.trigger) this.doing[side] = null
    const now = this.doing[side] ?? doing
    if (now?.kind === 'stone' && hand.trigger) { this.quarry.lift(now.block, at[1] - now.from); if (now.block.solid.max[1] < now.block.want - 0.05) this.travel.haptic(side, 0.35) }
    if (now?.kind === 'ice' && hand.trigger) { this.breath = { from: [eyes[0] + look.x * 0.12, eyes[1] - 0.12, eyes[2] + look.z * 0.12], way: [look.x, look.y, look.z] }; this.travel.haptic(side, 0.15) }
    if (now?.kind !== 'fire') { palm.put(); return }
    // Hands are followed relative to the moving body, or every throw would carry the flight in it.
    const shot = palm.feed(this.seconds, hand.trigger, [at[0] - eyes[0], at[1] - eyes[1], at[2] - eyes[2]], point), heat = palm.heat(this.seconds)
    if (heat) {
      const from: Vec3 = [at[0] + point[0] * 0.12, at[1] + point[1] * 0.12, at[2] + point[2] * 0.12]
      this.spark(from, [0, 0.5, 0], [0.55, 0.26 + 0.16 * Math.random(), 0.07], 0.04 + heat * 0.06, 0.16)
      if (heat < 1) this.travel.haptic(side, heat * 0.25)
    }
    if (shot) { this.throwFire([at[0] + point[0] * 0.2, at[1] + point[1] * 0.2, at[2] + point[2] * 0.2], shot.way, shot.size); this.travel.haptic(side, 0.9) }
  }
  /** A drawn spell: the answer in a duel, and otherwise something bigger than a hand can throw. */
  private castRune(spell: Spell, from: Vec3, way: Vec3, eyes: Vec3) {
    this.canvas.dataset.superfamousRune = spell
    if (this.acts.answer(spell, from)) return
    this.audio.zap(spell)
    const flat = Math.hypot(way[0], way[2]) || 1, ahead: Vec3 = [way[0] / flat, 0, way[2] / flat], tone = SPELL_TONES[spell]
    if (spell === 'fire') { for (const turn of [-0.12, 0, 0.12]) { const c = Math.cos(turn), s = Math.sin(turn); this.throwFire(from, [way[0] * c + way[2] * s, way[1], way[2] * c - way[0] * s], 1.8) } this.say('Three at once.', 1.4); return }
    if (spell === 'stone') {
      let made = 0
      for (const side of [-1, 0, 1]) { const block = this.quarry.raise([eyes[0] + ahead[0] * 3.6 + ahead[2] * side * 2.7, eyes[2] + ahead[2] * 3.6 - ahead[0] * side * 2.7]); if (block) { this.quarry.lift(block, 0.16); this.acts.fights.stone(block.at); made++ } }
      this.audio.rumble(); this.say(made ? 'A wall, right where you wanted one.' : 'Stone needs room to rise.', 1.8)
      return
    }
    for (let i = 0; i < 70; i++) { const a = i * 2.4, up = 1 - i / 35, k = Math.sqrt(Math.max(0, 1 - up * up)); this.spark(eyes, [Math.cos(a) * k * 22, up * 12, Math.sin(a) * k * 22], tone, 0.34, 1.1) }
    for (const gate of this.plan.gates) if (gate.kind === 'flames' && !this.kit.opened.has(gate.id) && Math.hypot(gate.at[0] - eyes[0], gate.at[1] - eyes[1], gate.at[2] - eyes[2]) < 13) this.openGate(gate)
    for (const drone of this.field.drones) if (this.world >= drone.downUntil && Math.hypot(drone.at[0] - eyes[0], drone.at[1] - eyes[1], drone.at[2] - eyes[2]) < 30) { drone.downUntil = this.world + 9; this.field.hits++ }
    this.critics.quietUntil = this.world + 12
    this.acts.fights.frozen(eyes)
    this.say('Everybody freeze.', 1.6)
  }
  /** What a trigger starts, by where the hand is: at the mouth it breathes, pointed at the street it lifts, anywhere else it burns. */
  private begin(at: Vec3, point: Vec3, eyes: Vec3, look: Vec3, feet: number): Doing {
    if (atMouth(eyes, look, at)) { this.audio.breath(); return { kind: 'ice' } }
    const block = this.dig(at, point, [eyes[0], feet, eyes[2]])
    return block ? { kind: 'stone', block, from: at[1] } : { kind: 'fire' }
  }
  private dig(hand: Vec3, point: Vec3, feet: Vec3): Block | null {
    const spot = this.quarry.aim(hand, point, feet), block = spot && this.quarry.raise(spot)
    if (block) { this.audio.rumble(); this.acts.fights.stone(block.at); this.canvas.dataset.superfamousStones = String(this.quarry.blocks.length) }
    return block
  }
  private throwFire(from: Vec3, way: Vec3, size: number) {
    this.field.cast(from, way, size, this.world, this.body.speed)
    this.audio.cast(size)
    this.canvas.dataset.superfamousCasts = String(Number(this.canvas.dataset.superfamousCasts ?? 0) + 1)
  }
  /** Z, X and V on the page: which spell a click is. */
  spell(spell: Spell) { this.loadout.choose('magic'); this.chosen = spell; this.say(`${POWERS[spell].name}. ${bindings.words('city', POWERS[spell].keys)}`) }
  setAct(act: Act) {
    if (this.acts.fights.run) this.acts.rest(); else this.acts.quiet()
    this.latest = act
    const slot = this.loadout.choose(act), { fame } = this.acts, { name, how, keys } = ACTS[act]
    this.canvas.dataset.superfamousAct = act
    if (slot !== 'big') { this.say(`${name}. ${this.immersive ? `${SLOTS[slot].hands}: ${how[0]!.toLowerCase()}${how.slice(1)}` : keys}`, 6); return }
    if (fame.on) { this.bigTurned(true); this.say(`${name}. ${this.immersive ? how : keys}`, 6); return }
    this.say(`${name}. ${fame.ready ? `${this.immersive ? 'Tap B or touch the left wrist meter' : bindings.words('city', 'Press B')} when you want it.` : `Your fame is at ${Math.floor(fame.charge * 100)}%.`}`, 5)
  }
  private readonly aiming = new Ray(new Vector3(), new Vector3(0, 0, 1), 100)
  /** Where the mouse points in the city, on the page. */
  private pageAim(): { from: Vec3; way: Vec3 } | null {
    if (this.immersive || !this.scene.activeCamera) return null
    this.scene.createPickingRayToRef(this.scene.pointerX, this.scene.pointerY, null, this.aiming, this.scene.activeCamera)
    const { origin, direction } = this.aiming
    return { from: this.local(origin), way: [direction.x, direction.y, direction.z] }
  }
  /** The page's number keys: ways to move, then what a click does. */
  choose(number: number) {
    const move = MOVE_ORDER[number - 1], act = ACT_ORDER[number - 1 - MOVE_ORDER.length]
    if (move) this.setMove(move)
    else if (act) this.setAct(act)
  }
  /** The page's button goes down: stone and ice work while it is held. */
  press(ray: Ray, info: PickingInfo | null | undefined) {
    this.pageRay = ray; this.pageHeld = this.seconds
    if (info?.pickedMesh === this.arch || info?.pickedMesh === this.board || info?.pickedMesh === this.deck.mesh || this.race || this.town.signOf(info, this.lastEyes)) return
    if (this.acts.on('page') !== 'magic') { this.pageDown = true; return }
    if (this.chosen === 'fire' || this.acts.bout?.game === 'duel') return
    const from = this.local(ray.origin), way: Vec3 = [ray.direction.x, ray.direction.y, ray.direction.z]
    if (this.chosen === 'ice') { this.doing.page = { kind: 'ice' }; this.audio.breath(); return }
    const block = this.dig(from, way, [from[0], from[1] - 1.65, from[2]])
    if (block) this.doing.page = { kind: 'stone', block, from: 0 }
  }
  release() { this.doing.page = null; this.pageDown = false }
  /** A click on the page. True when it was for the city; 'gone' when `walk` let it take them to the ground it was at. */
  pick(info: PickingInfo | null | undefined, ray?: Ray | null, walk = false): boolean | 'gone' {
    if (this.answers(info)) return true
    if (walk && ray && this.goToGround(ray)) return 'gone'
    if (!ray || this.race || this.acts.on('page') !== 'magic') return false
    const way = ray.direction.normalizeToNew()
    if (this.acts.bout?.game === 'duel') return this.acts.answer(this.chosen as Spell, this.local(ray.origin.add(way)))
    if (this.chosen !== 'fire') return false
    this.throwFire(this.local(ray.origin.add(way.scale(1.4)).add(new Vector3(0, -0.45, 0))), [way.x, way.y, way.z], 1)
    return true
  }
  /** To the street, a roof or a step that this ray meets first, near enough and with room to stand. Not in the middle of a game. */
  private goToGround(ray: Ray): boolean {
    if (!this.built || this.race || this.acts.bout || this.size !== 1 || !this.lastEyes) return false
    const from = this.local(ray.origin), { x, y, z } = ray.direction, far = REACH_ON_PAGE / Math.hypot(x, y, z), hit = this.solids.trace(from, [from[0] + x * far, from[1] + y * far, from[2] + z * far])
    if (!hit || hit.normal[1] < 0.9) return false
    const feet: Vec3 = [hit.point[0], hit.point[1], hit.point[2]]
    // Beside a wall there is a step back to be had; under a ledge there is none.
    if (!this.solids.free([feet[0], feet[1] + 1, feet[2]], 0.45)) {
      const flat = Math.hypot(x, z) || 1
      feet[0] -= x / flat * 0.6; feet[2] -= z / flat * 0.6
      if (!this.solids.free([feet[0], feet[1] + 1, feet[2]], 0.45)) return false
    }
    this.letGo(); this.springing = this.next = this.dashing = null; this.streak.going = false; this.course.stop()
    this.carried = feet
    return true
  }
  private answers(info: PickingInfo | null | undefined) {
    if (info?.pickedMesh === this.deck.mesh) { const tile = this.deck.tile(info); if (tile) this.pressTile(tile.id); return true }
    if (info?.pickedMesh === this.arch) { this.travel.leave(); return true }
    if (info?.pickedMesh && info.pickedMesh === this.meter?.button) { this.pressMeter(); return true }
    const sign = this.race ? null : this.town.signOf(info, this.lastEyes)
    if (sign) { this.goTo(sign.id); return true }
    if (info?.pickedMesh !== this.board) return false
    const x = (info.getTextureCoordinates()?.x ?? 0) * 1024, button = BOARD.buttons.find(b => x >= b[0] && x < b[0] + b[1])
    if (!button) return true
    if (button[2] === 'corners') this.vignette.enabled = !this.vignette.enabled
    else if (button[2] === 'powers') {
      if (!this.travel.admin()) return true
      this.allPowers()
    } else if (this.seconds - this.sure < 5) {
      this.hunt.again(); this.kit.again(); this.quarry.clear(); this.shutGates(); this.showElements(); if (this.picked === 'soar' && !this.kit.has('soar')) this.setMove('jet'); this.sure = -9
      this.moving?.orbs.forEach(orb => orb.setEnabled(true)); this.say('Hidden again. Off you go.')
    } else { this.sure = this.seconds; this.say('Press again to hide it all again.', 5) }
    return true
  }
  /** Whether this ray points at the way out or the board: then a trigger is a press and not a power. */
  aimsAt(ray: Ray): PickingInfo | null {
    const deck = this.deck.aim(ray)
    if (deck) return deck
    if (this.race) return null
    const meter = this.meter?.aim(ray, this.seconds)
    if (meter) return meter
    for (const mesh of [this.arch, this.board]) { const hit = mesh.isEnabled() ? ray.intersectsMesh(mesh as never) : null; if (hit?.hit) { hit.pickedMesh ??= mesh; return hit } }
    const sign = this.town.aim(ray, this.lastEyes)
    this.town.point(sign)
    return sign
  }
  pickRay(ray: Ray) { return this.answers(this.aimsAt(ray)) }

  // --- a frame -----------------------------------------------------------
  /** Begin making the city before anyone steps in: called while they are near its gate. */
  /** The tear in the laboratory, once the city stands. */
  private rift: WasteRift | null = null
  private calmUntil = 0
  /** Somebody comes to the laboratory for the accident and not for a fight, or steps out of it: nobody jumps at them for that. */
  calm() { this.calmUntil = this.seconds + 2.5 }
  /** The desert, for whoever looks in. */
  seeDesert(view: ImageBitmap | null) { this.rift?.look(view) }
  prepare() { this.set.start(this.plan); if (!this.built) { this.work ??= this.build(); if (this.work.next().done) this.work = undefined } }
  update(inside: boolean, eyes: Vector3 | undefined, look: Vector3 | undefined, camera: Node | null, deltaMs: number, immersive: boolean, covered = false, tabletOpen = false) {
    // The tablet always takes precedence over these temporary city notices.
    this.toast.isVisible = !tabletOpen
    const popupLayer = tabletOpen ? 'behind-tablet' : 'over-world'
    if (this.canvas.dataset.cityPopupLayer !== popupLayer) this.canvas.dataset.cityPopupLayer = popupLayer
    if (inside !== this.inside) {
      this.inside = inside
      this.root.setEnabled(inside)
      this.scene.setRenderingOrder(0, inside ? nearFirst : null)
      this.atOnce()
      this.canvas.dataset.superfamousInside = String(inside)
      this.body.still(); this.course.stop(); this.streak.going = false; this.deck.hide(); if (this.race) this.leaveRace(); this.letGo(); this.acts.quiet(); this.pageDown = false; this.lastEyes = this.stood = this.visited = this.carried = null; this.quarry.clear(); this.critics.tomatoes.length = 0; this.doing.left = this.doing.right = this.doing.page = null
      if (inside) { this.pictures.start(); this.immersive = immersive; if (this.built) this.welcome() } else { this.audio.quiet(); this.toast.setEnabled(false); this.palms.left.put(); this.palms.right.put(); this.field.balls.length = 0; this.vignette.update(null, 0, 1) }
    }
    if (!inside || !eyes) return
    // A few pieces between one picture and the next; big bites while a card still hides it all.
    if (!this.built) { const until = performance.now() + (covered ? 250 : 14); do this.prepare(); while (!this.built && !this.set.coming && performance.now() < until) }
    const dt = Math.min(0.1, deltaMs / 1000)
    this.seconds += dt
    const here = this.local(eyes), velocity = this.body.speed
    this.lastEyes = here; this.immersive = immersive
    if (look) this.facing.copyFrom(look)
    this.deck.follow(eyes)
    const speed = this.race ? this.rush.run!.speed : Math.hypot(...velocity)
    this.vignette.update(immersive ? camera : null, this.race ? 0.35 : tunnel([velocity[0], velocity[1] + this.rise, velocity[2]]), dt)
    this.drawBoard()
    if (!this.built) { if (!this.toast.isEnabled(false)) this.say('The city is on its way up...', 30); this.placeToast(eyes, look); this.opening = true; return }
    if (this.opening) { this.opening = false; this.welcome() }
    if (this.race) { this.runAir(here[1]); this.drawSparks(eyes, dt); this.audio.air(speed, 0, 0); this.audio.jet(0); if (this.toast.isEnabled(false)) this.placeToast(eyes, look); return }
    this.rush.prepare()
    this.runMoves(here)
    if (this.pictures.revision !== this.picturesDrawn && this.pictures.settled) this.repaintAds()
    const slowed = dt * this.acts.pace(dt)
    this.world += slowed
    this.collect(here)
    this.runScreens()
    this.art?.update(dt, i => this.screens!.state[i]!.own > this.seconds || this.party > this.seconds)
    if (this.art) this.canvas.dataset.superfamousArt = String(this.art.hung)
    this.ticker?.setVector2('shift', { x: this.seconds * 0.012 % 1, y: 0 } as never)
    this.runMoving()
    this.runAir(here[1])
    this.runElements(here, look, dt, slowed)
    if (Math.hypot(here[0] - LAB_RIFT.at[0], here[2] - LAB_RIFT.at[2]) < 60) this.rift!.update(dt)
    this.acts.update(this.world, slowed, dt, here, [this.facing.x, this.facing.y, this.facing.z], this.pageAim(), this.stature)
    this.town.update(here, dt, this.away)
    this.town.signs(this.size < GIANT.shows)
    if (!immersive && this.pageAim() && !this.deck.open) this.town.point(this.town.aim(this.aiming, here))
    const door = this.away ? null : this.town.entered([here[0], here[1] - this.tall, here[2]])
    if (door !== this.doorway) { this.doorway = door; if (door) { this.travel.enter(door); return } }
    const lift = this.away ? null : liftAt([here[0], here[1] - this.tall, here[2]])
    if (lift !== this.lift) { this.lift = lift; if (lift) { this.takeLift(lift); return } }
    this.acts.fights.paused = this.deck.open
    this.acts.fights.bowled(here, this.body.speed, this.seconds, this.acts.landed)
    this.acts.landed = null
    this.trouble(here)
    if (!this.acts.lent) { const turn = this.acts.fame.step(dt); if (turn === 'full') this.full(); else if (turn === 'over') { this.bigTurned(false); this.say('Back to being merely famous.', 3) } }
    if (this.field.hits > this.hits) this.famous((this.field.hits - this.hits) * FAME.drone)
    this.hits = this.field.hits
    this.runMeter(here, dt)
    if (this.acts.bout) this.canvas.dataset.superfamousBout = `${this.acts.bout.game}:${this.acts.bout.game === 'glass' ? this.acts.bout.broken : this.acts.bout.run.score}`
    for (const event of this.field.step(this.world, slowed)) this.struck(event, here)
    // Whoever has found all twelve leaves stars behind them.
    if (this.hunt.done && speed > 5 && this.seconds - this.trailAt > 0.03) { this.trailAt = this.seconds; this.spark([here[0] - this.body.speed[0] * 0.05 + (Math.random() - 0.5) * 0.5, here[1] - 0.9, here[2] - this.body.speed[2] * 0.05 + (Math.random() - 0.5) * 0.5], [0, 0, 0], TRAIL[Math.floor(Math.random() * 3)]!, 0.2, 1.4) }
    this.drawSparks(eyes, dt)
    const hum = this.hunt.hum(here)
    let side = 0
    if (hum && look) { const o = this.plan.orbs[hum.orb]!, dx = o[0] - here[0], dz = o[2] - here[2], far = Math.hypot(dx, dz) || 1; side = (dx * look.z - dz * look.x) / far }
    this.audio.air(speed, hum?.near ?? 0, side)
    if (this.toast.isEnabled(false)) this.placeToast(eyes, look)
    this.canvas.dataset.town = JSON.stringify({ hung: this.town.hung, front: this.town.playing?.id ?? null })
    this.canvas.dataset.superfamousAt = here.map(v => v.toFixed(1)).join(',')
    this.canvas.dataset.superfamousFound = String(this.hunt.found.size)
    this.canvas.dataset.superfamousFires = String(this.field.balls.length)
  }
  /** Walking in begins a fight, and walking off ends it. */
  private trouble(here: Vec3) {
    const { bout, fights } = this.acts, place = placeAt(this.places, here[0], here[2])
    if (fights.run) {
      if (placeAt([fights.run.place], here[0], here[2], 14)) { this.strayed = -1; return }
      if (this.strayed < 0) { this.strayed = this.seconds; this.say('They are still back there.', 2); return }
      if (this.seconds - this.strayed < 7) return
      const { score } = fights.run, { id } = fights.run.place
      this.acts.stop(); this.visited = null
      if (score) this.scored(id, score); else this.say('You left them to it.')
      return
    }
    if (this.seconds < this.calmUntil) { this.visited = place; return }
    if (!place) { if (this.visited && !placeAt([this.visited], here[0], here[2], 6)) this.visited = null; return }
    if (bout || this.deck.open || this.visited === place) return
    this.startBout(place.id)
  }
  /** What the button on the left wrist says. */
  private meterState(): MeterState {
    const { charge, on, ready, endless } = this.acts.fame, big = this.loadout.picks.big, lent = this.acts.lent ? this.acts.big : null
    return { id: lent ?? big, word: ACTS[lent ?? big].word, color: ACTS[lent ?? big].color, charge, ready, on: on || !!lent, left: lent || endless ? null : charge * FAME.lasts }
  }
  /** The fame meter, in the headset: worn on the left wrist, pressed by the other hand. */
  private runMeter(here: Vec3, dt: number) {
    const { meter, wrist, finger } = this
    if (!meter) return
    if (!this.immersive || !wrist || this.handsFull || this.race) { meter.hide(); return }
    if (!meter.step(this.meterState(), { ...wrist, size: handsOf(this.size) }, here, finger?.at ?? null, finger?.busy ?? true, dt, this.seconds)) return
    this.pressMeter()
  }
  private pressMeter() { this.travel.haptic('left', 0.8); this.travel.haptic('right', 0.8); this.audio.ping(); this.canvas.dataset.superfamousMeter = String(Number(this.canvas.dataset.superfamousMeter ?? 0) + 1); this.bigPower() }
  private collect(here: Vec3) {
    const found = this.hunt.reach([here, [here[0], here[1] - 0.8, here[2]]])
    if (found === null) return
    this.moving?.orbs[found]?.setEnabled(false)
    const count = this.hunt.found.size, [x, y, z] = this.plan.orbs[found]!
    this.famous(FAME.orb)
    for (let i = 0; i < 40; i++) { const a = i * 2.4, r = 1.5 + (i % 5); this.spark([x, y, z], [Math.cos(a) * r, 1 + i % 4, Math.sin(a) * r], TRAIL[i % 3]!, 0.24, 0.9 + i % 3 * 0.3) }
    this.audio.chime(count)
    this.travel.haptic('left', 0.8); this.travel.haptic('right', 0.8)
    if (!this.hunt.done) { this.say(`${count} of ${this.hunt.total}. ${['The crowd noticed.', 'Somebody asked for a photo.', 'You are trending.', 'The Eye looked at you.', 'Your agent called.'][count % 5]}`); return }
    this.party = this.seconds + 26
    this.audio.fanfare()
    this.say('All twelve. You are SUPERFAMOUS.', 9)
    const c = this.ads[1]!.getContext() as Ctx
    this.shout(c, 'YOU ARE SUPERFAMOUS', FINALE_CELL); this.ads[1]!.update(true)
    for (const one of this.screens!.state) { one.ad = FINALE_CELL; one.changed = this.seconds + Math.random() * 1.2; one.until = this.party }
    this.showAds()
  }
  private repaintAds() {
    this.picturesDrawn = this.pictures.revision
    if (!this.pictures.count) return
    this.ads.forEach((texture, sheet) => { const c = texture.getContext() as Ctx; paintAds(c, sheet as 0 | 1, name => this.pictures.get(name)); texture.update(true) })
    this.canvas.dataset.superfamousStars = String(this.pictures.count)
  }
  private runScreens() {
    const s = this.screens!
    let turned = false
    s.material.setFloat('now', this.seconds)
    s.state.forEach((one, i) => {
      if (this.seconds < one.until) return
      const giant = this.plan.screens[i]!.giant
      // The giants keep to the six big pictures; the rest never repeat what they just showed.
      one.ad = giant ? (one.ad >= BIG_ADS ? i % BIG_ADS : (one.ad + 1) % BIG_ADS) : (one.ad + 1 + Math.floor(Math.random() * (AD_COUNT - 1))) % AD_COUNT
      one.changed = this.seconds; one.until = this.seconds + (giant ? 9 : 6) + Math.random() * 7
      turned = true
    })
    if (turned) this.showAds()
    if (this.party > this.seconds && Math.random() < 0.09) {
      const a = Math.random() * 6.28, r = 12 + Math.random() * 50, at: Vec3 = [Math.sin(a) * r, 55 + Math.random() * 35, Math.cos(a) * r], tone = TONES[Math.floor(Math.random() * TONES.length)]!
      for (let i = 0; i < 26; i++) { const t = i * 2.4, up = 1 - 2 * (i + 0.5) / 26, k = Math.sqrt(1 - up * up) * 13; this.spark(at, [Math.cos(t) * k, up * 13, Math.sin(t) * k], tone, 1.1, 1.7, 1.2) }
    }
  }
  private struck(event: FireEvent, here: Vec3) {
    if (event.kind === 'mark') { this.acts.fights.hit(event.mark! < 0 ? { kind: 'animal', index: -1 - event.mark! } : { kind: 'foe', index: event.mark! }, 2 * event.size, event.way!, 'fire'); for (let i = 0; i < 12; i++) this.spark(event.at, [(Math.random() - 0.5) * 7, Math.random() * 5, (Math.random() - 0.5) * 7], [1, 0.4 + Math.random() * 0.4, 0.12], 0.2, 0.5, 1); return }
    const { at: [x, y, z], normal: [nx, ny, nz], size } = event, metres = Math.hypot(x - here[0], y - here[1], z - here[2])
    if (event.kind === 'drone') {
      this.audio.pop()
      for (let i = 0; i < 34; i++) this.spark([x, y, z], [(Math.random() - 0.5) * 9, Math.random() * 7, (Math.random() - 0.5) * 9], TONES[i % TONES.length]!, 0.26, 1.2, 1)
      this.canvas.dataset.superfamousDrones = String(this.field.hits)
      if (this.field.hits === 1 || this.field.hits % 5 === 0) this.say(this.field.hits === 1 ? 'No photos, please.' : `${this.field.hits} camera drones. No comment.`)
      return
    }
    if (event.kind === 'wall') this.audio.thump(size, metres)
    const burnt = event.solid && this.plan.gates.find(gate => gate.solid === event.solid)
    if (burnt?.kind === 'paper') this.openGate(burnt)
    this.spark([x + nx * 0.3, y + ny * 0.3, z + nz * 0.3], [0, 0, 0], [1, 0.62, 0.25], 2.6 * size, 0.28)
    for (let i = 0; i < (event.kind === 'wall' ? 20 : 8); i++) this.spark([x + nx * 0.2, y + ny * 0.2, z + nz * 0.2], [nx * 4 + (Math.random() - 0.5) * 8, ny * 4 + Math.random() * 5, nz * 4 + (Math.random() - 0.5) * 8], [1, 0.35 + Math.random() * 0.45, 0.12], 0.3 * size, 0.5 + Math.random() * 0.4, 1)
    // Straight into somebody's ad.
    const screen = this.plan.screens.findIndex(s => { const dx = x - s.at[0], dy = y - s.at[1], dz = z - s.at[2], out = dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw), along = -dx * Math.cos(s.yaw) + dz * Math.sin(s.yaw); return Math.abs(out) < 1.3 && Math.abs(along) < s.width / 2 && Math.abs(dy) < s.height / 2 && nx * Math.sin(s.yaw) + nz * Math.cos(s.yaw) > 0.5 })
    const one = this.screens?.state[screen]
    if (!one || this.party > this.seconds) return
    if (this.seconds > this.shoutUntil) { const c = this.ads[1]!.getContext() as Ctx; this.shout(c, OUCH[Math.floor(Math.random() * OUCH.length)]!, SHOUT_CELL); this.ads[1]!.update(true) }
    this.shoutUntil = this.seconds + 2.6
    this.famous(FAME.ad)
    one.ad = SHOUT_CELL; one.hit = this.seconds; one.changed = -99; one.until = one.own = this.seconds + 2.6
    this.canvas.dataset.superfamousScreensHit = String(Number(this.canvas.dataset.superfamousScreensHit ?? 0) + 1)
    this.showAds()
  }
  /** Slime runs, ink follows whoever looks, and above the smog it is a different evening. */
  private runAir(high: number) {
    const now = this.seconds % 3600, eye = this.scene.activeCamera?.globalPosition
    if (eye) for (const mesh of this.still) (mesh.metadata ??= {}).after = mesh.name === 'city-far' ? 4e6 : Vector3.DistanceSquared(mesh.getBoundingInfo().boundingBox.centerWorld, eye)
    if (this.set.tiles) { const data = this.set.tiles; this.set.tiles = null; void drawnTiles(this.scene, data).then(tiles => { this.textures.push(tiles); for (const material of [this.wall, this.ground!]) { material.setTexture('tiles', tiles); material.setFloat('drawn', 1) } this.canvas.dataset.superfamousTiles = 'drawn' }, () => undefined) }
    this.wall.setFloat('now', now); this.ground!.setFloat('now', now); if (eye) this.wall.setVector3('eye', eye)
    const above = Math.min(1, Math.max(0, (high - HEIGHTS.smog + 4) / 8)), over = high > HEIGHTS.smog + 0.4
    ;(this.dusk!.material as ShaderMaterial).setFloat('above', above)
    if (this.smog!.isEnabled(false) !== over) this.smog!.setEnabled(over)
    if (over) (this.smog!.material as ShaderMaterial).setFloat('now', now)
  }
  /** Up through the smog to the terrace where the board game is laid, or back down to where people live. */
  private takeLift(way: 'up' | 'down') {
    if (way === 'up') this.visit({ feet: HEIGHTS.arrival, look: HEIGHTS.look }, 'Superfamous. Wipe your feet.')
    else this.visit(spotOf(placeOf('superfamous')!), 'Back down. Nobody waved.')
    this.canvas.dataset.superfamousLift = way
  }
  private runMoving() {
    const m = this.moving!, t = this.world
    m.train.forEach((car, i) => { const { at, yaw } = railAt(t * 11 - i * 7.9); car.position.set(...at); car.rotation.y = yaw })
    m.taxis.forEach((taxi, i) => {
      const loose = this.acts.grip.away('taxi', i), { at, yaw } = taxiAt(i, t)
      const there = (loose?.gone ?? null) === null
      if (taxi.isEnabled(false) !== there) taxi.setEnabled(there)
      if (loose) { taxi.position.set(loose.at[0], loose.at[1] - 0.7, loose.at[2]); taxi.rotation.set(loose.spin * 0.7, yaw + loose.spin, 0); taxi.scaling.setAll(loose.shrink ?? 1) } else { if (taxi.scaling.x !== 1) taxi.scaling.setAll(1); const up = this.quakes.length ? this.hop(at[0], at[2]) : 0; taxi.position.set(at[0], at[1] + up, at[2]); taxi.rotation.set(up * 0.12, yaw, up * (i % 2 ? 0.09 : -0.09)) }
    })
    // The Eye never blinks, and looks at whoever is here; the heart goes twice and waits.
    const watched = this.lastEyes ?? [0, 2, 0], ex = watched[0] - EYE.at[0], ey = watched[1] - EYE.at[1], ez = watched[2] - EYE.at[2]
    m.iris.rotation.set(Math.max(-0.5, Math.min(1.05, -Math.atan2(ey, Math.hypot(ex, ez)))), Math.atan2(ex, ez) + Math.sin(t * 7) * 0.006, 0)
    const beat = t % 1.15, thump = Math.exp(-(((beat - 0.12) / 0.07) ** 2)) + 0.6 * Math.exp(-(((beat - 0.38) / 0.08) ** 2))
    m.wheel.rotation.z = t * 0.7 + Math.sin(t * 0.7) * 0.3
    m.wisps.forEach((mesh, i) => { mesh.rotation.y = t * (i % 2 ? -0.09 : 0.07); mesh.position.y = WISPS[i]!.at[1] + Math.sin(t * 0.5 + i * 2) * 0.5 })
    m.heart.scaling.set(1 + thump * 0.07, 1 - thump * 0.03, 1 + thump * 0.09)
    const ship = airshipAt(t)
    m.ship.position.set(...ship.at); m.ship.rotation.y = ship.yaw
    const here = this.lastEyes ?? [0, 30, 0]
    m.drones.forEach((mesh, i) => {
      const drone = this.field.drones[i]!, loose = this.acts.grip.away('drone', i), up = loose ? loose.gone === null : t >= drone.downUntil
      if (mesh.isEnabled(false) !== up) mesh.setEnabled(up)
      if (!up) return
      if (loose) { mesh.position.set(...loose.at); mesh.rotation.x = loose.spin * 2; mesh.scaling.setAll(loose.shrink ?? 1); return }
      if (mesh.scaling.x !== 1) mesh.scaling.setAll(1)
      mesh.position.set(...drone.at); mesh.rotation.x = 0
      const dx = here[0] - drone.at[0], dz = here[2] - drone.at[2]
      mesh.rotation.y = Math.atan2(dx, dz)
      // They cannot help themselves.
      if (Math.hypot(dx, dz) < 45 && (t * 0.9 + i * 0.37) % 1 < 0.02) this.spark([drone.at[0], drone.at[1] + 0.3, drone.at[2]], [0, 0, 0], [1, 1, 1], 1.5, 0.14)
    })
    m.balls.forEach((mesh, i) => {
      const ball = this.field.balls[i], on = !!ball
      if (mesh.isEnabled(false) !== on) mesh.setEnabled(on)
      if (!ball) return
      // Not in the thrower's own face.
      if (t - ball.born < 0.04) { mesh.position.set(...ball.at); mesh.scaling.setAll(0.2 * ball.size); return }
      mesh.position.set(...ball.at); mesh.scaling.setAll(0.34 * ball.size)
      this.spark([...ball.at], [(Math.random() - 0.5) * 1.5, Math.random(), (Math.random() - 0.5) * 1.5], [1, 0.3 + Math.random() * 0.4, 0.1], 0.6 * ball.size, 0.36)
      this.spark([...ball.at], [0, 0, 0], [1, 0.5, 0.16], 0.9 * ball.size, 0.02)
    })
    m.orbs.forEach((orb, i) => {
      if (!orb.isEnabled(false)) return
      orb.rotation.y = t * 1.4 + i
      const [x, y, z] = this.plan.orbs[i]!, pulse = 0.75 + 0.25 * Math.sin(t * 3 + i)
      orb.position.y = y + Math.sin(t * 1.3 + i) * 0.12
      if (Math.hypot(x - here[0], y - here[1], z - here[2]) < 70) this.spark([x, orb.position.y, z], [0, 0, 0], [pulse, pulse * 0.78, pulse * 0.4], GRAB * 0.9, 0.02)
    })
    m.beams.forEach(beam => { const phase = (beam.metadata as { phase: number }).phase; beam.rotation.set(Math.sin(t * 0.21 + phase) * 0.42, phase, Math.cos(t * 0.16 + phase * 2) * 0.42) })
  }
  private openGate(gate: Gate) {
    if (!this.kit.open(gate.id)) return
    this.solids.remove(gate.solid); this.showElements()
    const { at: [x, y, z], size: [w, h, d] } = gate, hot = gate.kind === 'paper'
    for (let i = 0; i < 70; i++) this.spark([x + (Math.random() - 0.5) * w, y + Math.random() * h, z + (Math.random() - 0.5) * d], [(Math.random() - 0.5) * 3, 1 + Math.random() * 4, (Math.random() - 0.5) * 3], hot ? [1, 0.3 + Math.random() * 0.5, 0.1] : [0.6, 0.85, 1], 0.5, 0.8 + Math.random() * 0.8, 1)
    if (hot) this.audio.thump(1.6, 6); else this.audio.breath()
    this.say(hot ? 'The management is a slug. The slug is furious.' : 'Cool.')
    this.canvas.dataset.superfamousOpened = [...this.kit.opened].join(',')
  }
  /** Shrines, stones, breath and critics, one frame of each. */
  private runElements(here: Vec3, look: Vector3 | undefined, dt: number, slowed: number) {
    const e = this.elements!, t = this.seconds
    e.flames.setFloat('now', t)
    for (const { power, at } of this.plan.shrines) {
      if (this.kit.found.has(power)) continue
      const node = e.shrines.get(power)!, body = node.getChildMeshes(true)[0]!
      body.rotation.y = t * 1.1; body.position.y = Math.sin(t * 1.7) * 0.1
      if (Math.min(Math.hypot(at[0] - here[0], at[1] - here[1], at[2] - here[2]), Math.hypot(at[0] - here[0], at[1] - here[1] + 0.8, at[2] - here[2])) < 1.6) this.takePower(power, at)
    }
    // The page's held button: stone grows for as long as it is down, breath goes where the mouse points.
    const page = this.doing.page
    if (page?.kind === 'stone') this.quarry.lift(page.block, (t - this.pageHeld) * 0.55)
    if (page?.kind === 'ice' && this.pageRay && look) this.breath = { from: [here[0] + look.x * 0.4, here[1] - 0.25, here[2] + look.z * 0.4], way: [look.x, look.y, look.z] }
    this.quarry.step(dt)
    e.blocks.forEach((mesh, i) => {
      const block = this.quarry.blocks[i]
      if (mesh.isEnabled(false) !== !!block) mesh.setEnabled(!!block)
      if (!block) return
      const top = block.solid.max[1]
      mesh.position.set(block.at[0], top, block.at[1])
      if (Math.abs(top - block.want) > 0.1 && !block.sinking) for (let k = 0; k < 2; k++) { const s = Math.random() < 0.5 ? -1 : 1, across = (Math.random() - 0.5) * 2.4, x = Math.random() < 0.5; this.spark([block.at[0] + (x ? s * 1.3 : across), 0.1, block.at[1] + (x ? across : s * 1.3)], [(Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2], [0.8, 0.62, 0.4], 0.3, 0.5) }
    })
    if (this.breath) this.breathe(this.breath, dt)
    this.breath = null
    for (const event of this.critics.step(this.world, slowed, [here[0], here[1] - 0.4, here[2]])) {
      const [x, y, z] = event.at
      for (let i = 0; i < 14; i++) this.spark([x, y, z], [(Math.random() - 0.5) * 5, Math.random() * 3, (Math.random() - 0.5) * 5], [1, 0.16, 0.1], 0.2, 0.5, 1)
      this.audio.splat()
      if (event.kind !== 'you') continue
      const long = Math.hypot(event.way[0], event.way[2]) || 1
      this.shove = { until: t + CRITICS.shove / 7.5, x: event.way[0] / long * 7.5, z: event.way[2] / long * 7.5 }
      this.travel.haptic('left', 0.7); this.travel.haptic('right', 0.7)
      this.say(['The critics are unmoved.', 'One star.', 'Derivative.', 'We have seen it before.', 'Put something solid between you and them.'][Math.floor(Math.random() * 5)]!)
      this.canvas.dataset.superfamousSplats = String(Number(this.canvas.dataset.superfamousSplats ?? 0) + 1)
    }
    e.tomatoes.forEach((mesh, i) => { const tomato = this.critics.tomatoes[i]; if (mesh.isEnabled(false) !== !!tomato) mesh.setEnabled(!!tomato); if (tomato) { mesh.position.set(...tomato.at); mesh.rotation.x = this.world * 9 } })
  }
  private takePower(power: Power, at: Vec3) {
    if (!this.kit.take(power)) return
    const { name, color } = POWERS[power], tone = tint(color)
    this.showElements()
    for (let i = 0; i < 60; i++) { const a = i * 2.4, r = 2 + (i % 5) * 1.3; this.spark(at, [Math.cos(a) * r, (i % 7) * 0.9, Math.sin(a) * r], tone, 0.34, 1 + i % 4 * 0.3) }
    this.audio.fanfare(); this.travel.haptic('left', 1); this.travel.haptic('right', 1)
    if (power === 'soar') this.setMove('soar')
    this.canvas.dataset.superfamousPowers = [...this.kit.found].join(',')
    // The whole city hears about it.
    const c = this.ads[1]!.getContext() as Ctx
    this.shout(c, 'NEW POWER: ' + name, SHOUT_CELL); this.ads[1]!.update(true); this.shoutUntil = this.seconds + 6
    for (const one of this.screens!.state) { one.ad = SHOUT_CELL; one.hit = -99; one.changed = this.seconds + Math.random() * 0.8; one.until = one.own = this.seconds + 5 + Math.random() * 2 }
    this.showAds()
  }
  private breathe({ from, way }: { from: Vec3; way: Vec3 }, dt: number) {
    for (let i = 0; i < 4; i++) { const wide = () => (Math.random() - 0.5) * 3.4; const out = 0.7 + Math.random() * 1.2; this.spark([from[0] + way[0] * out, from[1] + way[1] * out, from[2] + way[2] * out], [way[0] * 13 + wide(), way[1] * 13 + wide(), way[2] * 13 + wide()], [0.2, 0.36, 0.5], 0.3, 0.7) }
    for (const gate of this.plan.gates) {
      if (gate.kind !== 'flames' || this.kit.opened.has(gate.id) || !breathInto(from, way, gate.solid)) continue
      const cold = (this.chill.get(gate.id) ?? 0) + dt
      this.chill.set(gate.id, cold)
      if (cold > BREATH.seconds) this.openGate(gate)
    }
    for (const drone of this.field.drones) if (this.world >= drone.downUntil && breathOn(from, way, drone.at)) { drone.downUntil = this.world + 9; this.field.hits++; for (let i = 0; i < 24; i++) this.spark(drone.at, [(Math.random() - 0.5) * 5, -Math.random() * 6, (Math.random() - 0.5) * 5], [0.7, 0.9, 1], 0.24, 1, 1); this.audio.pop() }
    this.acts.fights.breathed(from, way)
    for (const seat of this.plan.critics) if (breathOn(from, way, seat)) { if (this.world >= this.critics.quietUntil) this.say('The critics have gone cold.'); this.critics.quietUntil = this.world + 12 }
  }
  private spark(at: Vec3, way: Vec3, tone: Vec3, size: number, life: number, drag = 0) {
    if (this.behind) return
    if (this.sparks.length >= SPARKS) this.sparks.shift()
    this.sparks.push({ at: [...at], way: [...way], tone, size, born: this.seconds, life, drag })
  }
  private readonly facing = new Vector3(0, 0, 1)
  private readonly right = new Vector3()
  private readonly up = new Vector3()
  private drawSparks(eyes: Vector3, dt: number) {
    const s = this.sparkMesh!, camera = this.scene.activeCamera
    if (!camera) return
    camera.getDirectionToRef(Vector3.RightReadOnly, this.right); camera.getDirectionToRef(Vector3.UpReadOnly, this.up)
    void eyes
    this.sparks = this.sparks.filter(p => this.seconds - p.born < p.life + 0.001)
    const { right: r, up: u } = this
    for (let i = 0; i < SPARKS; i++) {
      const p = this.sparks[i]
      if (!p) { s.positions.fill(0, i * 12, i * 12 + 12); continue }
      const age = (this.seconds - p.born) / p.life, size = p.size * (p.life < 0.05 ? 1 : 1 - age * 0.6), bright = p.life < 0.05 ? 0.55 : (1 - age) * 0.9
      for (let k = 0; k < 3; k++) p.at[k]! += p.way[k]! * dt
      if (p.drag) { p.way[1] -= 6 * dt; const slow = Math.exp(-p.drag * dt); p.way[0] *= slow; p.way[2] *= slow }
      for (let k = 0; k < 4; k++) {
        const a = (k === 1 || k === 2 ? 1 : -1) * size, b = (k > 1 ? 1 : -1) * size, n = i * 12 + k * 3
        s.positions[n] = p.at[0] + r.x * a + u.x * b; s.positions[n + 1] = p.at[1] + r.y * a + u.y * b; s.positions[n + 2] = p.at[2] + r.z * a + u.z * b
        s.colors.set([p.tone[0], p.tone[1], p.tone[2], bright], i * 16 + k * 4)
      }
    }
    s.mesh.updateVerticesData(VertexBuffer.PositionKind, s.positions); s.mesh.updateVerticesData(VertexBuffer.ColorKind, s.colors)
  }

  // --- words -------------------------------------------------------------
  /** A line of news in front of the visitor for a few seconds. */
  say(text: string, seconds = 4) {
    // A power can be chosen from anywhere; the news only hangs in the city.
    if (!this.inside) return
    const c = this.toastTexture.getContext() as Ctx
    c.fillStyle = '#1a0a34'; c.fillRect(0, 0, 1024, 256)
    c.strokeStyle = '#ffd23f'; c.lineWidth = 12; c.strokeRect(6, 6, 1012, 244)
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 ${text.length > 34 ? 56 : 72}px ${DISPLAY}`
    const half = text.length > 34 ? text.lastIndexOf(' ', Math.ceil(text.length * 0.56)) : -1
    if (half < 0) c.fillText(text, 512, 132, 960); else { c.fillText(text.slice(0, half), 512, 92, 960); c.fillText(text.slice(half + 1), 512, 168, 960) }
    this.toastTexture.update(true)
    this.toastUntil = this.seconds + seconds
    this.toast.setEnabled(true)
    this.canvas.dataset.superfamousSays = text
  }
  private placeToast(eyes: Vector3, look: Vector3 | undefined) {
    if (this.seconds > this.toastUntil || !look) { this.toast.setEnabled(false); return }
    const pose = cityNoticePose(look, this.immersive)
    this.toast.renderingGroupId = pose.group
    this.toast.position.set(eyes.x + pose.x, eyes.y + pose.y, eyes.z + pose.z)
    this.toast.rotationQuaternion = Quaternion.RotationYawPitchRoll(pose.yaw, pose.pitch, 0)
  }
  private drawBoard() {
    const count = this.hunt.found.size, admin = this.travel.admin(), key = [count, this.vignette.enabled, admin, this.kit.all, this.immersive, this.picked, ...Object.values(this.loadout.picks), ...this.kit.found].join('|')
    if (key === this.drawnBoard) return
    this.drawnBoard = key
    const c = this.boardTexture.getContext() as Ctx, w = BOARD.width
    c.fillStyle = '#1b1424'; c.fillRect(0, 0, w, BOARD.height); c.strokeStyle = '#b4ec1e'; c.lineWidth = 12; c.strokeRect(6, 6, w - 12, BOARD.height - 12)
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffd23f'; c.font = `900 58px ${DISPLAY}`; c.fillText('HOW TO GET NOTICED', w / 2, 54, 700)
    const line = (y: number, name: string, color: string, text: string) => { c.textAlign = 'left'; c.fillStyle = color; c.font = `900 30px ${DISPLAY}`; c.fillText(name, 34, y, 132); c.fillStyle = '#ffffff'; c.font = '600 23px "Trebuchet MS", Arial, sans-serif'; c.fillText(text, 176, y, 562) }
    const hand = this.immersive, { picks } = this.loadout
    ;([['mobility', MOVES[this.picked].name, '#5fe0e6'], ['attack', ACTS[picks.attack].name, ACTS[picks.attack].color], ['utility', ACTS[picks.utility].name, ACTS[picks.utility].color], ['big', ACTS[picks.big].name, ACTS[picks.big].color]] as const).forEach(([slot, name, color], i) => line(112 + i * 44, name, color, `${hand ? SLOTS[slot].hands : bindings.words('city', SLOTS[slot].page)}: ${['how you move', 'your attack', 'your utility power', 'your big power, charged by fame'][i]}`))
    line(312, hand ? 'X' : 'P', '#ffd23f', 'Change any of them, or play a game.' + (this.kit.has('soar') ? '' : ' One more is hidden.'))
    c.fillStyle = '#2c2338'; c.fillRect(28, 356, w - 56, 74)
    for (let i = 0; i < this.hunt.total; i++) { c.beginPath(); c.arc(78 + i * 55.6, 393, 20, 0, Math.PI * 2); c.fillStyle = i < count ? '#ffe27a' : '#0c0812'; c.fill(); c.strokeStyle = '#ffd23f'; c.lineWidth = 4; c.stroke() }
    for (const [x, wide, id] of BOARD.buttons) {
      if (id === 'powers' && !admin) continue
      const on = id === 'corners' ? this.vignette.enabled : id === 'powers' ? this.kit.all : false
      c.fillStyle = on ? '#b4ec1e' : '#6a3a86'; c.fillRect(x, 448, wide, 64); c.textAlign = 'center'; c.fillStyle = on ? '#0c0812' : '#ffffff'; c.font = '700 25px "Trebuchet MS", Arial, sans-serif'
      c.fillText(id === 'corners' ? `Soft corners: ${on ? 'on' : 'off'}` : id === 'powers' ? `All powers: ${on ? 'on' : 'off'}` : 'Start over', x + wide / 2, 481, wide - 16)
    }
    this.boardTexture.update(true)
    this.canvas.dataset.superfamousBoard = key
  }
  private drawArch(texture: DynamicTexture) {
    const c = texture.getContext() as Ctx, g = c.createLinearGradient(0, 0, 0, 674)
    g.addColorStop(0, '#b4ec1e'); g.addColorStop(1, '#4a2560'); c.fillStyle = g; c.fillRect(0, 0, 512, 674)
    c.strokeStyle = '#ff299e'; c.lineWidth = 26; c.strokeRect(13, 13, 486, 648)
    c.fillStyle = '#0c0812'; c.fillRect(26, 40, 460, 150)
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffffff'; c.font = `900 64px ${DISPLAY}`; c.fillText('BACK TO', 256, 82, 440); c.fillText('THE OLD HALL', 256, 150, 440)
    for (let i = 0; i < 5; i++) { c.strokeStyle = `rgba(255,255,255,${0.7 - i * 0.12})`; c.lineWidth = 10; c.beginPath(); c.ellipse(256, 440, 40 + i * 38, 46 + i * 40, 0, 0, Math.PI * 2); c.stroke() }
    texture.update(true)
  }
  /** For the page's picture of how it is going. */
  get counted() { return { meshes: this.still.length, triangles: this.still.reduce((n, m) => n + m.getTotalIndices() / 3, 0) } }
  /** Another account, or something else may be shown: the art comes down and is asked for again. */
  artChanged() { this.art?.forget() }
  /** While someone reads a comic here, the billboards leave the media server and the headset to that. */
  artRests(resting: boolean) { if (this.art) this.art.resting = resting }
  artRechecked() { this.art?.recheck() }
  dispose() { this.art?.dispose(); this.meter?.dispose(); this.giant?.dispose(); this.rift?.dispose(); this.town.dispose(); this.acts.dispose(); this.deck.dispose(); this.rush.dispose(); this.audio.dispose(); this.vignette.dispose(); for (const texture of this.textures) texture.dispose(); this.root.dispose(false, true); this.toast.dispose() }
}

/** The games on the deck, in the order they are shown. */
const PLAYED: readonly (readonly [Game, string])[] = [['rush', '#ffd23f'], ['rings', '#ff9a3b'], ['swing', '#5fe0e6'], ['duel', '#ff7a2b'], ['returns', '#b8ff6a'], ['pluck', '#7ab8ff'], ['glass', '#ff4f9a'], ['press', '#ffd23f'], ['prowl', '#b06cff'], ['herd', '#ff9fd0'], ['pads', '#7dff9a'], ['climb', '#8fe04a'], ['graves', '#8fc47c'], ['lab', '#a4ff4a'], ['zoo', '#4fd0c0']]
/** The board on the terrace: its picture, and its buttons as left edge, width and what they do. The last is for admins. */
const BOARD = { width: 768, height: 540, buttons: [[28, 226, 'corners'], [271, 226, 'again'], [514, 226, 'powers']] as const }
const tint = (color: string): Vec3 => { const n = parseInt(color.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255] }
/** The four corners of a cell in a sheet, in the order a panel's points are laid down. */
function corners([x, y, w, h]: Cell, width: number, height: number): number[] {
  const u0 = x / width, u1 = (x + w) / width, v0 = 1 - (y + h) / height, v1 = 1 - y / height
  return [u0, v0, u1, v0, u1, v1, u0, v1]
}
/** The train's place on its loop, this many metres on. */
export function railAt(metres: number): { at: Vec3; yaw: number } {
  const { half, corner, height } = RAIL, straight = (half - corner) * 2, bend = corner * Math.PI / 2, side = straight + bend, all = side * 4
  const m = ((metres % all) + all) % all, leg = Math.floor(m / side), on = m - leg * side
  // One leg going north up the east side, then its corner; the others are the same, turned.
  let x = half, z = on - straight / 2, yaw = 0
  if (on > straight) { const a = (on - straight) / corner; x = half - corner + Math.cos(a) * corner; z = half - corner + Math.sin(a) * corner; yaw = -a }
  const t = leg * Math.PI / 2, c = Math.cos(t), s = Math.sin(t)
  return { at: [x * c - z * s, height + 0.7, x * s + z * c], yaw: yaw - t }
}
/** Taxis that float along the side streets and the avenues, each on its own line. */
export function taxiAt(i: number, seconds: number): { at: Vec3; yaw: number } {
  const lanes = [-77, 0, 77, 0], lane = lanes[i % 4]!, way = i % 2 ? 1 : -1, along = i % 3 === 0, off = lane ? 2 : 4.6 + (i % 2) * 2.4, span = CITY.half * 2 + 30
  const t = ((i * 47.3 + seconds * (6 + i % 4) ) % span) - span / 2, across = lane + way * off * (along ? 1 : -1)
  const y = 0.25 + Math.sin(seconds * 1.6 + i) * 0.07
  return along ? { at: [t * way, y, across], yaw: way * Math.PI / 2 } : { at: [across, y, t * way], yaw: way > 0 ? 0 : Math.PI }
}
