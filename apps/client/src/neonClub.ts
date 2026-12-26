// Neon Neko Underground (Conductor resonance-worlds t-018, t-022): a club on a roof in a city of
// cats, drawn. Where everything stands is packages/neon/plan.ts, what it all does is live.ts and
// wonders.ts there, and how it looks is neonShaders.ts; this puts them together, and hears
// whoever points at something. The music is the one shared player's.
import { Buffer, Color3, DynamicTexture, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3, VertexBuffer, VertexData } from '@babylonjs/core'
import type { Ray, Scene, ShaderMaterial } from '@babylonjs/core'
import type { Shape } from '../../../packages/abyssal/shapes.ts'
import { boothControls, boothStill, deckButtons, furniture, luckyCat } from '../../../packages/neon/booth.ts'
import type { Vec3 } from '../../../packages/neon/blob.ts'
import { catGod, catHead, kitten } from '../../../packages/neon/cats.ts'
import { CLUB, CLUB_PRESETS } from '../../../packages/neon/club.ts'
import type { ClubPreset } from '../../../packages/neon/club.ts'
import { dancer } from '../../../packages/neon/dancers.ts'
import { BEAMS, ClubLife, PIXELS } from '../../../packages/neon/live.ts'
import { BOOTH, DECKS, HEADS, LUCKY, PODIUMS, TOWERS, godPoint } from '../../../packages/neon/plan.ts'
import { GOD } from '../../../packages/neon/cats.ts'
import { ClubWonders } from '../../../packages/neon/wonders.ts'
import { airship, beatMachine, cannons, drones, edge, lanterns, masts, pawDrum, signs, trees, vines } from '../../../packages/neon/garden.ts'
import { BOARDS, CANNONS, DRONES, GRID, LANES, PAW, ROOF, shipAt } from '../../../packages/neon/plan.ts'
import { BALLS, BURSTS, ClubPlay, bikeAt, bikeLit, ringFar, ringLit } from '../../../packages/neon/play.ts'
import type { Aim, Answer } from '../../../packages/neon/play.ts'
import { DetailKeeper, abyssalStartingDetail } from '../../../packages/abyssal/detail.ts'
import { SKY_STYLES } from '../../../packages/resonance/skyStyles.ts'
import { FloaterMesh } from './floaterMesh'
import { SkyShowMesh } from './skyShow'
import { BITS, GardenPaint, PUFFS } from './neonGardenPaint'
import { rareCalendar } from './rareCalendar'
import type { WonderId } from '../../../packages/neon/wonders.ts'
import type { EffectRack } from '../../../packages/resonance/effects.ts'
import { NeonPaint, four, two } from './neonShaders'
import { NeonSound } from './neonSound'
import type { BoothDesk } from './residentDjs'
import type { ShowLight } from './theatreLight'
import { WorldPlayer } from './worldPlayer'
import type { Pictures } from './worldPlayer'
import type { MusicDesk } from './musicDesk'
import type { PlayerBody } from './worldPlayerBody'

const KEYS = ['previous', 'toggle', 'next'] as const
const KNOBS = KEYS.map((does, i) => ({ does, at: [(i - 1) * .37, 1.09, -.44] as Vec3, radius: .13 }))
const DECK: PlayerBody = {
  face: { width: 1.34, at: [0, 1.68, -.30], opens: 4.5, look: {
    ground: ['#15132c', '#220b35'], rim: '#ec6cbb', corner: 22, title: '#fff3f9',
    text: '#e8def9', soft: '#b6aad5', key: '#4c3164', off: '#201833', lit: '#80e2dc',
    mark: '#e7dbff', litMark: '#162d33', bar: '#f37dbf', barBack: '#453257',
    font: 'system-ui,sans-serif', titleFont: 'system-ui,sans-serif',
  } },
  knobs: KNOBS,
  cover: { at: [1.12, 1.095, .02], radius: .33, lean: Math.PI / 2, record: true },
}
/** Nine that run, and the one that stays. */
const CATS = 10
/** How far down the street is. */
const DOWN = -30
/** What is drawn at each level of detail, 0 all of it to 3 the least: traffic, rain, balls, and the far sides of the garden. */
const DETAILS = [{ cars: 1, rain: 1, balls: 14, vines: true, back: true }, { cars: 0.75, rain: 0.7, balls: 12, vines: true, back: true }, { cars: 0.5, rain: 0.45, balls: 9, vines: false, back: true }, { cars: 0.3, rain: 0.25, balls: 6, vines: false, back: false }] as const
const CARS = 64, DROPS = 1100
type Side = 'left' | 'right'
type Tip = { side: Side; at: Vector3 }
const COLORS = ['#53d5d2', '#b698fa', '#f783b7']
const PRESET_KEY = 'holodeck-neon-preset'
function initialPreset(): ClubPreset {
  try {
    const saved = localStorage.getItem(PRESET_KEY)
    if (saved && Object.hasOwn(CLUB_PRESETS, saved)) return saved as ClubPreset
  } catch { /* keep the default for guests with storage disabled */ }
  return 'groove'
}
export function neonPlaque(scene: Scene, parent: TransformNode, label: string, at: readonly [number, number, number], width: number, color = '#f783b7') {
  const plate = MeshBuilder.CreatePlane('neko-sign-' + label, { width, height: width * .23 }, scene)
  plate.parent = parent; plate.position.set(...at)
  const picture = new DynamicTexture('neko-type-' + label, { width: 512, height: 116 }, scene, false)
  const ink = picture.getContext() as unknown as CanvasRenderingContext2D
  ink.fillStyle = '#181026'; ink.fillRect(0, 0, 512, 116)
  ink.strokeStyle = color; ink.lineWidth = 5; ink.strokeRect(4, 4, 504, 108)
  ink.font = 'bold 44px system-ui'; ink.textAlign = 'center'; ink.textBaseline = 'middle'
  ink.fillStyle = '#ffeaf9'; ink.fillText(label, 256, 56, 472); picture.update()
  const sign = new StandardMaterial('neko-' + label, scene)
  sign.disableLighting = true; sign.backFaceCulling = false
  sign.diffuseColor = sign.specularColor = sign.emissiveColor = Color3.Black(); sign.emissiveTexture = picture
  plate.material = sign
  return plate
}
export type ClubHost = { haptic?: (side: 'left' | 'right', strength: number) => void; canvas?: HTMLCanvasElement }

export class NeonClub {
  readonly floor: Mesh
  readonly player: WorldPlayer
  /** What the sisters' hands move on their desk; null until the club has been built. */
  desk: BoothDesk | null = null
  readonly life = new ClubLife()
  readonly wonders = new ClubWonders(undefined, rareCalendar)
  /** What there is to play with, and what each part of the music does on the roof (t-030). */
  readonly play = new ClubPlay()
  /** What the music does over the city, and what somebody sends up there (skyShow.ts). */
  sky: SkyShowMesh | null = null
  /** Balls of light that a hand can bat about. */
  balls: FloaterMesh | null = null
  /** The speed test holds the detail here, 0 to 3; null leaves it to the frames. */
  hold: number | null = null
  /** What a headset like this one begins with, if a test has said so. */
  begins: () => number | undefined = () => undefined
  readonly sound = new NeonSound()
  private readonly home = new Vector3(...CLUB.origin)
  private readonly root: TransformNode
  private readonly actions = new Map<Mesh, () => void>()
  private paint: NeonPaint | null = null
  private making: Generator<void> | null = null
  private built = false
  private active = false
  private eyes: Vec3 = [0, 1.65, -11]
  private time = 0
  private palette: unknown = null
  private roof = 0
  private showing = 0
  private garden: GardenPaint | null = null
  private keeper = new DetailKeeper()
  private level = -1
  private worn: boolean | null = null
  private touched = 0
  private aimed: Aim | null = null
  private ball: unknown = null
  private ship!: Mesh; private fogMesh!: Mesh; private bitsMesh!: Mesh; private rainMesh!: Mesh; private hanging!: Mesh; private behind: Mesh[] = []
  private lucky!: Mesh; private marquee!: Mesh; private god!: Mesh; private glitter!: Mesh; private headMesh!: Mesh; private catMesh!: Mesh
  private readonly cats = new Float32Array(CATS * 12)
  private readonly headNow = new Float32Array(HEADS.length * 8)
  private readonly buffers: { cats?: Buffer; heads?: Buffer; pixels?: Buffer } = {}
  private readonly ways = new Float32Array(PODIUMS.length * 8 * 3)
  private felt = 0
  private meowed = -9

  constructor(private readonly scene: Scene, desk: MusicDesk, pictures: Pictures, private readonly leave: () => void, private readonly host: ClubHost = {}) {
    this.root = new TransformNode('neon-neko-underground', scene)
    this.root.position.copyFrom(this.home)
    this.floor = MeshBuilder.CreateGround('neon-neko-collision-floor', { width: ROOF.x * 2, height: ROOF.front - ROOF.back }, scene)
    this.floor.parent = this.root; this.floor.position.z = (ROOF.front + ROOF.back) / 2; this.floor.checkCollisions = true
    this.life.preset = initialPreset()
    this.player = new WorldPlayer(scene, desk, pictures, DECK, 'neko-decks')
    this.wonders.onBell = (note, going) => { this.sound.greatBell(godPoint(GOD.bell), note, going); if (!going) for (const side of ['left', 'right'] as const) this.host.haptic?.(side, 0.35) }
    this.wonders.onLand = (at, hop) => { if (Math.hypot(at[0] - this.eyes[0], at[2] - this.eyes[2]) < 7) { this.sound.chime(hop * 7 % 12, at, 0.05); this.host.haptic?.(hop % 2 ? 'left' : 'right', 0.12) } }
    this.life.cat.onPounce = () => { this.host.haptic?.('right', 0.3); this.say(0.6) }
    this.life.cat.onSettle = () => this.sound.purr(this.life.cat.at, 7)
    this.life.onHands = (what, at) => this.sound.chime(what === 'gather' ? 4 : what === 'throw' ? 11 : 7, at, 0.05)
    this.play.onAnswer = (answer, side) => this.answer(answer, side); this.play.tone = note => this.life.color.note(note)
    this.root.setEnabled(false)
  }
  private say(gap = 0) { if (this.time - this.meowed < 3 + gap) return; this.meowed = this.time; const { at } = this.life.cat; this.sound.meow([at[0], at[1] + 0.4, at[2]], 1.5) }

  // --- making it: a piece a frame while somebody comes in --------------------
  private mesh(name: string, s: Shape, material: ShaderMaterial): Mesh {
    const mesh = new Mesh('neko-' + name, this.scene), data = new VertexData()
    data.positions = s.positions; data.normals = s.normals; data.colors = s.colors; data.indices = s.indices; data.applyToMesh(mesh); mesh.setVerticesData('own', s.own, false, 2)
    mesh.hasVertexAlpha = false; mesh.material = material; mesh.parent = this.root; mesh.isPickable = false; mesh.metadata = { seenFrom: 400 }
    return mesh
  }
  /** Something the graphics chip puts where it belongs: it is never where the mesh itself is. */
  private loose(mesh: Mesh, order = 0) { mesh.alwaysSelectAsActiveMesh = true; mesh.metadata = { seenFrom: 400 }; mesh.alphaIndex = order; mesh.isPickable = false; mesh.parent = this.root; return mesh }
  private bare(name: string, material: ShaderMaterial, data: { positions: number[]; indices: number[]; normals?: number[] }) {
    const mesh = new Mesh('neko-' + name, this.scene); mesh.setVerticesData(VertexBuffer.PositionKind, data.positions); if (data.normals) mesh.setVerticesData(VertexBuffer.NormalKind, data.normals); mesh.setIndices(data.indices); mesh.material = material; mesh.hasVertexAlpha = false
    return this.loose(mesh)
  }
  private copies(mesh: Mesh, data: Float32Array, stride: number, kinds: readonly (readonly [string, number])[], many: number, moves = true) {
    const buffer = new Buffer(this.scene.getEngine(), data, moves, stride, false, true); let at = 0
    for (const [kind, size] of kinds) { mesh.setVerticesBuffer(buffer.createVertexBuffer(kind, at, size, stride, true)); at += size }
    mesh.forcedInstanceCount = many; return buffer
  }
  private solid(name: string, at: Vec3, size: Vec3, yaw = 0) { const box = MeshBuilder.CreateBox('neko-' + name, { width: size[0], height: size[1], depth: size[2] }, this.scene); box.position.set(...at); box.rotation.y = yaw; box.parent = this.root; box.isVisible = false; box.isPickable = false; box.checkCollisions = true }

  private *build(): Generator<void> {
    const { scene, root } = this, paint = this.paint = new NeonPaint(scene, this.home); paint.tones(this.life.tones())
    this.floor.material = paint.floor
    const sky = MeshBuilder.CreateSphere('neko-sky', { diameter: 700, segments: 10 }, scene); sky.material = paint.sky; this.loose(sky); sky.infiniteDistance = true; sky.metadata = { seenFrom: 900, after: 9e6 }
    this.city(); yield
    const still = this.mesh('furniture', furniture(), paint.stand); still.freezeWorldMatrix(); yield
    const { shape, parts } = boothControls(), booth = this.mesh('booth', boothStill(), paint.stand), desk = this.mesh('booth-desk', shape, paint.stand)
    for (const m of [booth, desk]) { m.position.set(...BOOTH.at); m.rotation.y = BOOTH.yaw; m.computeWorldMatrix(true); m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true }
    this.desk = { mesh: desk, parts }
    this.solid('booth-solid', [0, .6, 7.05], [3.1, 1.2, 1.7]); this.solid('decks-solid', [DECKS.at[0], .54, DECKS.at[2]], [3.35, 1.08, 1.05], DECKS.yaw); this.solid('wall-solid', [0, 1.6, 9.55], [11.4, 3.2, .3]); this.solid('lucky-solid', [LUCKY.at[0], .5, LUCKY.at[2]], [.7, 1, .7])
    PODIUMS.forEach(({ at, high, radius }, i) => this.solid('podium-' + i, [at[0], high / 2, at[2]], [radius * 1.7, high, radius * 1.7]))
    this.mesh('deck-buttons', deckButtons(KNOBS.map(k => k.at)), paint.stand).freezeWorldMatrix(); yield
    const lucky = this.lucky = this.mesh('lucky-cat', luckyCat(), paint.stand); lucky.position.set(...LUCKY.at); lucky.rotation.y = LUCKY.yaw; lucky.isPickable = true
    this.actions.set(lucky, () => { this.life.wag(); this.wonders.invite(); this.sound.lucky([LUCKY.at[0], 1.2, LUCKY.at[2]]) })
    this.signs(); yield
    // The small cat and the nine; heads; dancers.
    const cats = this.catMesh = this.loose(this.mesh('cats', kitten(), paint.cat), 20); this.buffers.cats = this.copies(cats, this.cats, 12, [['place', 4], ['gait', 4], ['look', 4]], CATS); yield
    const heads = this.headMesh = this.loose(this.mesh('heads', catHead(), paint.head), 14); this.buffers.heads = this.copies(heads, this.headNow, 8, [['place', 4], ['look', 4]], HEADS.length); yield
    const girls = this.loose(this.mesh('dancers', dancer(), paint.dancer), 12); this.copies(girls, Float32Array.from(PODIUMS.keys()), 1, [['who', 1]], PODIUMS.length, false); yield
    this.lights(); yield
    yield* this.grow()
    // Made while the club is still filling up, long before it is ever wanted, or its first frame would be a late one.
    const god = this.god = this.loose(this.mesh('cat-god', catGod(), paint.god), 4); god.setEnabled(false); paint.god.forceCompilation(god); yield
    this.built = true; this.detail(this.hold ?? this.keeper.level)
    if (this.host.canvas) this.host.canvas.dataset.neon = 'built'
  }
  /** Everything that came after its owner's first visit: what grows, what is played on, the great screens, traffic and the sky. */
  private *grow(): Generator<void> {
    const { scene, home, life } = this, engine = scene.getEngine(), garden = this.garden = new GardenPaint(this.paint!), { solid } = garden; this.paint!.tones(life.tones())
    const still = (name: string, s: Shape) => { const mesh = this.mesh(name, s, solid); mesh.freezeWorldMatrix(); return mesh }
    still('trees-left', trees([0, 2, 6])); yield; still('trees-right', trees([1, 3, 7])); yield; this.behind = [still('trees-back', trees([4, 5]))]; yield
    for (const side of [0, 1, 2] as const) { still('edge-' + side, edge(side)); yield } this.behind.push(still('edge-3', edge(3))); yield
    still('signs', signs()); yield; this.loose(still('lanterns', lanterns()), 0); yield; this.hanging = still('vines', vines()); yield
    still('beat-machine', beatMachine()); still('paw-drum', pawDrum()); still('cannons', cannons()); yield; this.loose(still('drones', drones()), 0); yield
    this.ship = this.mesh('airship', airship(), solid); still('masts', masts()); yield
    const { x, front, back, high } = ROOF, deep = front - back
    this.solid('edge-left', [-x - .16, high / 2, (front + back) / 2], [.3, high, deep]); this.solid('edge-right', [x + .16, high / 2, (front + back) / 2], [.3, high, deep]); this.solid('edge-front', [0, high / 2, front + .16], [x * 2, high, .3]); this.solid('edge-back', [0, high / 2, back - .16], [x * 2, high, .3])
    this.solid('beat-solid', [GRID.at[0] + .1, 1.2, GRID.at[2]], [2.8, 2.4, .4], GRID.yaw); this.solid('paw-solid', [PAW.at[0], .5, PAW.at[2]], [.8, 1, 1.3]); CANNONS.forEach((at, i) => this.solid('cannon-' + i, [at[0], .45, at[2]], [.34, .9, .34]))
    // Great screens over the city
    const p: number[] = [], board: number[] = [], joins: number[] = []
    BOARDS.forEach(({ at, yaw, half: [w, h] }, i) => { const s = Math.sin(yaw), c = Math.cos(yaw), first = p.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { p.push(at[0] + u * w * c, at[1] + v * h, at[2] - u * w * s); board.push(-u, v, w / h, i) } joins.push(first, first + 1, first + 2, first, first + 2, first + 3) })
    const screens = this.bare('boards', garden.boards, { positions: p, indices: joins }); screens.setVerticesData('board', board, false, 4); screens.alwaysSelectAsActiveMesh = false; screens.refreshBoundingInfo(); yield
    // Traffic: for each car a small square that is a car, and a long one behind it.
    const lose = (i: number) => { const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s) }, squares = (many: number) => { const at: number[] = [], next: number[] = []; for (let i = 0; i < many; i++) { at.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0); next.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3) } return { positions: at, indices: next } }
    const cars = squares(CARS * 2), lane: number[] = [], car: number[] = []; for (let i = 0; i < CARS * 2; i++) { const n = i >> 1, l = LANES[n % LANES.length]!; for (let k = 0; k < 4; k++) { cars.positions[i * 12 + k * 3 + 2] = (n + 0.5) / CARS; lane.push(l.along === 'x' ? 0 : 1, l.at, l.high, l.way); car.push(lose(n * 3), n * 7 % 12, 0.75 + 0.5 * lose(n * 3 + 1), i % 2) } }
    const traffic = this.bare('traffic', garden.traffic, cars); traffic.setVerticesData('lane', lane, false, 4); traffic.setVerticesData('car', car, false, 4); traffic.alphaIndex = 5; yield
    const seeds = (name: string, material: ShaderMaterial, many: number, seed: (i: number) => number[], order: number) => { const data = squares(many), list: number[] = []; for (let i = 0; i < many; i++) for (let k = 0; k < 4; k++) list.push(...seed(i)); const mesh = this.bare(name, material, data); mesh.setVerticesData('seed', list, false, 4); mesh.alphaIndex = order; mesh.setEnabled(false); return mesh }
    this.fogMesh = seeds('fog', garden.fog, CANNONS.length * PUFFS, i => [Math.floor(i / PUFFS), (i % PUFFS) / PUFFS, lose(i), lose(i + .4)], 36); this.rainMesh = seeds('rain', garden.rain, DROPS, i => [lose(i), lose(i + .2), (i + .5) / DROPS, lose(i + .6)], 42)
    this.bitsMesh = seeds('bits', garden.bits, BURSTS * BITS, i => [lose(i), lose(i + .3), lose(i + .7), lose(i + .9)], 0); this.bitsMesh.setVerticesData('which', Array.from({ length: BURSTS * BITS * 4 }, (_, i) => Math.floor(i / 4 / BITS)), false, 1); yield
    this.sky = new SkyShowMesh(scene, this.root, home, SKY_STYLES.neon, life.color, 6); this.balls = new FloaterMesh(scene, this.root, home, 'neon', BALLS, life.color, 34)
    const { show } = this.sky, { floaters } = this.balls
    show.onSend = at => this.sound.whoosh(at); show.onOpen = (at, note) => this.sound.arcade(note, at)
    floaters.onHit = (at, note, hard, side) => { this.sound.blip(note, at, hard); if (side) this.host.haptic?.(side as Side, 0.2 + 0.5 * hard) }
    floaters.onOpen = (at, note) => show.hang(at, note); void engine; yield
  }
  /** What something played on sounds like, and how a hand feels it. */
  private answer(a: Answer, side: string | null) {
    const { sound } = this, feel = (much: number) => { if (side === 'left' || side === 'right') this.host.haptic?.(side, much) }
    switch (a.kind) {
      case 'step': sound.kit(a.row, a.note, a.at, 0.75 * a.loud); break
      case 'pad': sound.kit(a.row, a.note, a.at, a.on ? 1 : 0.35); feel(0.35); break
      case 'ear': sound.arcade(a.index ? 7 : 0, a.at, a.index ? 4 : 2); feel(0.4); break
      case 'bean': sound.drum(a.note, a.at, a.hard, a.index); feel(0.3 + 0.5 * a.hard); break
      case 'cannon': sound.hiss(a.at); feel(0.7); break
      case 'sign': sound.sign(a.note, a.at, a.on); feel(0.3); break
      case 'tree': sound.petals(a.note, a.at); feel(0.25); break
      case 'lantern': sound.blip(a.note, a.at, 0.6); feel(0.25); break
      case 'drone': sound.beep(a.at); feel(0.3); break
      case 'tile': sound.key(a.note, a.at); this.life.ripple(a.at[0], a.at[2], 0.9); feel(0.25); break
      case 'ship': { sound.horn(a.at); feel(0.5); const { at, yaw } = shipAt(this.play.ownTime); for (let i = 0; i < 3; i++) this.sky?.show.hang([at[0] + (i - 1) * 9 * Math.cos(yaw), at[1] - 6 + (i % 2) * 4, at[2] - 7], (a.note + i * 4) % 12); break }
    }
  }
  /** How much is drawn: fewer cars, drops and balls, a smaller show overhead, and at last the vines and what stands behind whoever comes in. */
  private detail(level: number) {
    if (level === this.level || !this.built || level < 0) return
    this.level = level; const d = DETAILS[level]!
    this.garden!.traffic.setFloat('share', d.cars); this.rainMesh.subMeshes[0]!.indexCount = Math.round(DROPS * d.rain) * 6; this.balls!.floaters.many = d.balls; this.sky!.detail(level); this.hanging.setEnabled(d.vines); for (const m of this.behind) m.setEnabled(d.back)
    if (this.host.canvas) this.host.canvas.dataset.neonDetail = String(level)
  }
  private city() {
    const p: number[] = [], n: number[] = [], face: number[] = [], size: number[] = [], indices: number[] = []
    TOWERS.forEach(({ x, z, wide, deep, high, yaw, band }, id) => {
      const s = Math.sin(yaw), c = Math.cos(yaw), put = (corners: readonly Vec3[], normal: Vec3, w: number, h: number) => { const first = p.length / 3; corners.forEach(([a, b, d], i) => { p.push(x + a * c + d * s, b, z - a * s + d * c); n.push(normal[0] * c + normal[2] * s, normal[1], -normal[0] * s + normal[2] * c); face.push(i === 1 || i === 2 ? w : 0, i > 1 ? h : normal[1] ? 0 : DOWN, id, band); size.push(w, h) }); indices.push(first, first + 2, first + 1, first, first + 3, first + 2) }
      const a = wide / 2, d = deep / 2
      put([[-a, DOWN, -d], [a, DOWN, -d], [a, high, -d], [-a, high, -d]], [0, 0, -1], wide, high); put([[a, DOWN, -d], [a, DOWN, d], [a, high, d], [a, high, -d]], [1, 0, 0], deep, high); put([[-a, DOWN, d], [-a, DOWN, -d], [-a, high, -d], [-a, high, d]], [-1, 0, 0], deep, high); put([[a, DOWN, d], [-a, DOWN, d], [-a, high, d], [a, high, d]], [0, 0, 1], wide, high); put([[-a, high, -d], [a, high, -d], [a, high, d], [-a, high, d]], [0, 1, 0], wide, deep)
    })
    const mesh = this.bare('city', this.paint!.city, { positions: p, normals: n, indices }); mesh.setVerticesData('face', face, false, 4); mesh.setVerticesData('size', size, false, 2); mesh.freezeWorldMatrix()
  }
  private signs() {
    const { scene, root } = this
    this.marquee = neonPlaque(scene, root, 'NEON NEKO UNDERGROUND', [0, 3.72, 9.3], 4.1); this.marquee.isPickable = false
    const back = neonPlaque(scene, root, 'Back to Chimera Heights', [-2.8, 1.5, -12.4], 2.5, COLORS[0]); back.rotation.y = Math.PI
    this.actions.set(back, this.leave)
    const at = new TransformNode('neko-decks-at', scene); at.parent = root; at.position.set(...DECKS.at); at.rotation.y = DECKS.yaw
    for (const [i, preset] of (Object.keys(CLUB_PRESETS) as ClubPreset[]).entries()) {
      const plaque = neonPlaque(scene, at, preset[0]!.toUpperCase() + preset.slice(1), [(i - 1) * 1.03, .24, -.51], .95, COLORS[i]!)
      this.actions.set(plaque, () => { this.life.preset = preset; try { localStorage.setItem(PRESET_KEY, preset) } catch { /* for this visit only */ } })
    }
  }
  private lights() {
    const paint = this.paint!, engine = this.scene.getEngine()
    // Pixels: one small cube, as many times as there are.
    const cube = VertexData.CreateBox({ size: 2 }), pixels = this.bare('pixels', paint.pixel, { positions: Array.from(cube.positions!), normals: Array.from(cube.normals!), indices: Array.from(cube.indices!) })
    this.buffers.pixels = this.copies(pixels, this.life.pixels, 4, [['at', 4]], PIXELS); pixels.setVerticesBuffer(new Buffer(engine, Float32Array.from({ length: PIXELS }, (_, i) => i), false, 1, false, true).createVertexBuffer('which', 0, 1, 1, true))
    const beams: number[] = [], joins: number[] = []; for (let i = 0; i < BEAMS; i++) { const k = i * 4; beams.push(-1, 0, i, 1, 0, i, 1, 1, i, -1, 1, i); joins.push(k, k + 1, k + 2, k, k + 2, k + 3) }
    this.bare('beams', paint.beam, { positions: beams, indices: joins }).alphaIndex = 40
    const rings: number[] = [], loops: number[] = [], around = 60, sides = 5; for (let r = 0; r < 3; r++) for (let i = 0; i <= around; i++) for (let k = 0; k <= sides; k++) { rings.push(i / around * Math.PI * 2, k / sides * Math.PI * 2, r); if (i < around && k < sides) { const w = sides + 1, a = r * (around + 1) * w + i * w + k; loops.push(a, a + 1, a + w + 1, a, a + w + 1, a + w) } }
    this.bare('hoops', paint.hoop, { positions: rings, indices: loops }); paint.hoop.backFaceCulling = false
    const lose = (i: number) => { const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s) }, glitter = this.glitter = this.bare('glitter', paint.glitter, { positions: [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], indices: [0, 1, 2, 0, 2, 3] }); glitter.alphaIndex = 44
    this.copies(glitter, Float32Array.from({ length: 260 * 4 }, (_, i) => lose(i)), 4, [['seed', 4]], 260, false); glitter.setEnabled(false)
  }

  // --- each frame ------------------------------------------------------------
  /** Whether it is all there. `prepare` makes one more piece of it. */
  get isBuilt() { return this.built }
  prepare() { if (this.built) return; this.making ??= this.build(); this.making.next() }
  update(on: boolean, rack: EffectRack, eyes: Vector3 | undefined, deltaMs: number, look?: Vector3, headset: { worn: boolean; modern: boolean; hz: number } = { worn: false, modern: false, hz: 72 }) {
    if (on !== this.active) {
      this.active = on
      if (on) {
        this.prepare(); this.root.setEnabled(true)
        this.player.stand(new Vector3(CLUB.origin[0] + DECKS.at[0], 0, CLUB.origin[2] + DECKS.at[2]), Quaternion.RotationYawPitchRoll(DECKS.yaw, 0, 0))
        this.life.mount(rack, [...CLUB.origin]); this.wonders.mount(rack, () => this.eyes); this.play.mount(rack)
      } else { this.root.setEnabled(false); this.player.away(); this.life.leave(); this.wonders.leave(); this.play.leave(); this.aimed = this.ball = null; this.sound.update(0, this.eyes, [0, 0, 1]) }
    }
    if (this.sky && this.built) this.sky.listen(rack, on)
    if (!on) return
    this.prepare()
    const { worn, modern, hz } = headset
    if (worn !== this.worn) { this.worn = worn; this.keeper = new DetailKeeper(this.begins() ?? abyssalStartingDetail(worn, modern, typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches)) }
    if (this.built) { if (this.hold === null && !(typeof document !== 'undefined' && document.hidden)) this.keeper.frame(deltaMs, 1000 / (worn && Number.isFinite(hz) && hz > 0 ? hz : worn ? 72 : 60)); this.detail(this.hold ?? this.keeper.level) }
    if (eyes) this.eyes = [eyes.x - this.home.x, eyes.y - this.home.y, eyes.z - this.home.z]
    const dt = Math.max(0, Math.min(deltaMs, 100)) / 1000; this.time = (this.time + dt) % 3600
    this.life.step(deltaMs, this.eyes); this.sound.update(1, this.eyes, look ? [look.x, look.y, look.z] : [0, 0, 1])
    this.draw(dt); if (this.built) this.drawPlay(deltaMs, look ? [look.x, look.y, look.z] : [0, 0, 1]); this.player.update(eyes, performance.now()); this.tell()
  }
  private said = ''
  /** For the browser smoke and support: what is going on, and whether anything could not be drawn. */
  private tell() {
    const { canvas } = this.host; if (!canvas || !this.built) return
    canvas.dataset.neonBall = this.nearestBall()
    const { cat, went } = this.life, said = JSON.stringify({ cat: cat.mood, at: [cat.at[0], cat.at[2]].map(v => Math.round(v * 10) / 10), wonder: this.wonders.on ?? '', went: { ...went, ...this.play.went }, preset: this.life.preset, broken: this.paint!.broken() || this.sky!.broken() || this.balls!.broken(), sky: { sent: this.sky!.show.went.sent ?? 0, hung: this.sky!.show.blooms.filter(b => b.kept && b.age < b.life).length }, hits: this.balls!.floaters.hits })
    if (said !== this.said) { this.said = said; canvas.dataset.neonNow = said }
  }
  private draw(dt: number) {
    const { life, wonders: { now }, time } = this, paint = this.paint!, { cat, values } = life
    if (this.palette !== life.color.palette) { this.palette = life.color.palette; paint.tones(life.tones()) }
    paint.hear(time, Array.from(life.notes), life.color.mix, now.hush, now.night)
    this.roof += ((values.roof * 0.35 + values.canopy * 0.2) - this.roof) * (1 - Math.exp(-dt / 0.4))
    paint.stand.setFloat('paw', life.luck); paint.stand.setFloat('roof', this.roof)
    const { floor, city, sky } = paint, bands = Array.from(life.bands)
    floor.setFloats('bands', bands); floor.setFloat('beat', values.floor); floor.setFloat('dance', 0.25 + 0.75 * life.danceFloor); floor.setFloat('runway', values.runway)
    floor.setArray4('waves', life.waves.flatMap(w => { const u = w.age / 1.5; return [w.x, w.z, 0.3 + 5.2 * (1 - (1 - Math.min(1, u)) ** 1.6), u < 1 ? w.much * (1 - u) * Math.min(1, w.age / (life.soft ? 0.6 : 0.12)) : 0] }))
    floor.setVector4('dot_', four(life.dot.at[0], 0, life.dot.at[2], life.dot.much)); floor.setVector4('small', four(cat.at[0], cat.at[1], cat.at[2], life.creatures >= 0.05 ? 1 : 0))
    city.setFloats('bands', bands); city.setFloats('crests', Array.from(life.crests)); city.setFloats('windows', Array.from(this.wonders.windows)); city.setFloat('picture', now.picture); city.setFloat('grow', now.picture ** 0.5 * (1 - this.showing)); city.setFloat('skyline', values.skyline); city.setFloat('beckoned', now.god > 0 ? now.beckoned : 99); city.setVector2('breath', two(0.055 * Math.sin(time * 0.85), 0.35 * Math.max(0, Math.sin(time * 0.61) - 0.86) / 0.14))
    sky.setFloat('lines', now.lines)
    this.drawCats(now.nine); this.drawHeads()
    // The dancers
    const { dancers } = life, { dancer: girls, pixel, beam, hoop, glitter, god } = paint
    dancers.forEach((d, i) => d.figure.ways.forEach((way, k) => this.ways.set(way, (i * 8 + k) * 3)))
    girls.setArray4('stand', dancers.flatMap(d => [...d.at, d.yaw])); girls.setArray4('pose', dancers.flatMap(d => [...d.figure.hips, d.shown])); girls.setArray4('more', dancers.flatMap(d => [d.figure.lean, d.figure.bow, d.figure.yaw, 0])); girls.setArray3('ways', Array.from(this.ways))
    if (this.buffers.pixels) {
      this.buffers.pixels.updateDirectly(life.pixels, 0); pixel.setFloat('drop', life.drop)
      beam.setArray3('from', life.beams.flatMap(b => b.from)); beam.setArray4('to', life.beams.flatMap(b => [...b.to, b.lit]))
      hoop.setArray4('hoopAt', life.hoops.flatMap(h => [...h.at, h.radius])); hoop.setArray4('hoopUp', life.hoops.flatMap(h => [...h.normal, h.come])); hoop.setFloat('sure', values.rings)
    }
    if (!this.god) return
    const there = now.god > 0.002 && now.made > 0.001 && now.kept > 0.001, rises = four(now.sunk, now.made, now.kept, 1)
    if (this.god.isEnabled(false) !== there) { this.god.setEnabled(there); this.glitter.setEnabled(there) }
    if (!there) { this.felt = 0; return }
    // Its pupils go a little ahead of its head.
    god.setVector4('rises', rises); god.setVector4('turns', four(now.yaw, now.pitch, now.paw, now.nod)); god.setVector4('stare', four(now.open, 0.05 * Math.sin(time * 0.37), -0.05, now.god))
    glitter.setVector4('rises', rises); const eye = this.scene.activeCamera
    if (eye) { glitter.setVector3('across', eye.getDirection(Vector3.RightReadOnly)); glitter.setVector3('above', eye.getDirection(Vector3.UpReadOnly)) }
    // So large that one feels it rise.
    this.felt -= dt; if (now.made < 1 && this.felt <= 0 && !this.wonders.director.gentle) { this.felt = 0.8; for (const side of ['left', 'right'] as const) this.host.haptic?.(side, 0.12 + 0.1 * now.made) }
  }
  /** From the eyes to the ball that is nearest, for the browser smoke. */
  private nearestBall() { const near = this.balls!.floaters.shown.filter(b => b.there > 0.9 && !b.flies).map(b => b.at.map((v, i) => Math.round((v - this.eyes[i]!) * 100) / 100)).sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0]; return near?.join() ?? '' }
  /** What is played with, what the music does with the roof, and the show overhead. */
  private drawPlay(deltaMs: number, look: Vec3) {
    const { play, life, garden, balls, sky, wonders, scene } = this, { now } = play, paint = this.paint!, { solid, boards, traffic, fog, bits, rain } = garden!, still = life.pace
    play.step(deltaMs, life.music > 0.5 && play.sound.beatSure > 0.12 ? life.beats : null, life.notes, still)
    paint.stand.setFloat('punch', now.punch)
    paint.floor.setArray2('rings', play.rings.flatMap(r => [ringFar(r.age), ringLit(r)])); paint.floor.setFloat('rains', play.wet)
    paint.sky.setVector4('sweep', four(play.ownTime, 0, 0, (0.30 + 0.55 * life.values.facades) * (1 - wonders.now.night) * (1 - 0.8 * this.showing))); paint.sky.setFloat('breathes', life.values.facades)
    solid.setFloats('pads', Array.from(play.padLit, (lit, i) => (play.pads[i] ? 2 : 0) + Math.min(0.99, lit))); solid.setFloats('beans', Array.from(play.beans)); solid.setFloats('signs', Array.from(play.signs)); solid.setFloats('swings', Array.from(play.lanterns)); solid.setFloats('shakes', Array.from(play.trees)); solid.setFloats('fired', Array.from(play.fired))
    solid.setArray4('bikes', play.bikes.flatMap(b => [bikeAt(b), bikeLit(b), b.note, b.way])); const flying = Array.from({ length: DRONES }, (_, i) => play.drone(i)); solid.setArray4('drones', flying.flatMap(d => [...d.at, d.yaw])); solid.setArray4('rolls', flying.flatMap((d, i) => [d.roll, play.loops[i]! > 0 ? 1 : 0, 0, 0]))
    solid.setVector4('now_', four(now.jump, now.glint, now.garden, play.runs > 0 ? play.step_ : -9)); solid.setFloat('roof', this.roof); solid.setFloat('wind', still); solid.setVector4('aim_', this.aimed ? four(...this.aimed.at, 1) : four(0, -99, 0, 0))
    boards.setVector4('song', four(life.beat, now.mouth, now.awake, play.travel)); boards.setVector4('scene_', four(play.picture % 5, play.turned, 0, 0)); boards.setFloats('bands', Array.from(life.bands))
    traffic.setFloat('travel', play.travel); traffic.setFloat('punch', now.punch)
    // Up and out of the way while a god stands there.
    const { at, yaw } = shipAt(play.ownTime), roll = play.hailed < 2.4 ? 0.28 * Math.sin(play.hailed * Math.PI / 0.6) * (1 - play.hailed / 2.4) : 0.03 * Math.sin(play.ownTime * 0.5); this.ship.position.set(at[0], at[1] + 9 * wonders.now.god, at[2]); this.ship.rotation.set(-0.02, yaw, roll)
    const eye = scene.activeCamera, foggy = play.cannons.some(age => age < 3), flying_ = play.bursts.some(b => b.age < 4.2), raining = play.wet > 0.02
    if (this.fogMesh.isEnabled(false) !== foggy) this.fogMesh.setEnabled(foggy); if (this.bitsMesh.isEnabled(false) !== flying_) this.bitsMesh.setEnabled(flying_); if (this.rainMesh.isEnabled(false) !== raining) this.rainMesh.setEnabled(raining)
    if (foggy && eye) { fog.setVector3('across', eye.getDirection(Vector3.RightReadOnly)); fog.setVector3('above', eye.getDirection(Vector3.UpReadOnly)); fog.setFloats('plumes', Array.from(play.cannons)) }
    if (flying_) { bits.setArray4('burstAt', play.bursts.flatMap(b => [...b.at, b.age])); bits.setArray4('burstHow', play.bursts.flatMap(b => [...b.tone, b.kind])) }
    if (raining) { rain.setFloat('fall', play.ownTime * 0.85 % 1000); rain.setFloat('wet', play.wet) }
    sky!.update(deltaMs, this.eyes, look, still); balls!.floaters.step(deltaMs, this.eyes, play.sound, still); balls!.draw(deltaMs, this.eyes, 1, this.ball)
  }
  private drawCats(nine: number) {
    if (!this.buffers.cats) return
    const { cats, life } = this, { cat } = life, put = (i: number, ...v: number[]) => cats.set(v, i * 12), stars: number[] = []
    const dx = cat.look[0] - cat.at[0], dz = cat.look[2] - cat.at[2], turn = Math.atan2(Math.sin(Math.atan2(dx, dz) - cat.yaw), Math.cos(Math.atan2(dx, dz) - cat.yaw)), jumps = cat.jump >= 0
    put(0, ...cat.at, cat.yaw, cat.stride % 1, jumps ? 1 : cat.low > 0.3 && cat.speed < 0.5 ? -cat.low : Math.min(1, cat.speed / 3.2), cat.sit, jumps ? 0.5 * Math.cos(Math.PI * cat.jump) : 0, 1.35, life.creatures >= 0.05 ? 1 : 0, 0, Math.max(-1.1, Math.min(1.1, turn)))
    for (let i = 0; i < 9; i++) {
      if (nine <= 0.001) { put(i + 1, 0, -99, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0); stars.push(0); continue }
      const r = this.wonders.runner(i); put(i + 1, ...r.at, r.yaw, r.stride * 0.5 + 0.12, 1, 0, r.pitch, r.size, r.shown * nine, i / 9, 0); stars.push(r.star * nine)
    }
    this.buffers.cats.updateDirectly(cats, 0); this.paint!.sky.setFloats('starLit', stars); this.paint!.cat.setVector2('blink', two(cat.mood === 'purrs' ? 0.25 : 1, 0))
    this.catMesh.forcedInstanceCount = nine > 0.001 ? CATS : 1
  }
  private drawHeads() {
    if (!this.buffers.heads) return
    const { heads, creatures } = this.life, awake = 1 - this.wonders.now.night; heads.forEach((h, i) => this.headNow.set([...h.at, h.yaw, creatures >= 0.05 ? 0.62 * awake : 0, h.pitch, h.open, h.spin], i * 8))
    this.buffers.heads.updateDirectly(this.headNow, 0); this.paint!.head.setVector2('winks', two(heads[0]!.wink, heads[1]!.wink))
  }
  /** A theatre screen here, or none. The sign makes room for one that hangs over the booth. */
  show(light: ShowLight) { this.showing = light.on; this.paint?.show(light); this.sky?.light(light); this.balls?.light(light); this.marquee?.setEnabled(!(light.pose && light.on > 0.02 && light.pose.position[2] < 12 && light.pose.position[2] > 6)) }
  /** Begins a rare event whatever plays: for pictures and support. */
  wonder(id: WonderId) { this.wonders.show(id) }

  // --- pointed at ------------------------------------------------------------
  /** What of the club's own a ray meets first: the small cat, a head, or a sign. */
  private find(ray: Ray): { far: number; act: () => void } | null {
    const { life } = this, at = (p: Vec3, up: number, r: number, act: () => void) => { const to = new Vector3(p[0], p[1] + up, p[2]).addInPlace(this.home).subtractInPlace(ray.origin), along = Vector3.Dot(to, ray.direction); return along > 0.1 && to.subtractInPlace(ray.direction.scale(along)).length() < r ? { far: along, act } : null }
    const found = [
      ...(life.creatures >= 0.05 ? [at(life.cat.at, 0.32, 0.32, () => this.pet()), ...life.heads.map((h, i) => at(h.at, 0.1, 0.72, () => { life.boop(i); this.sound.meow(h.at, i ? 0.8 : 1.1) }))] : []),
      ...(this.built ? [(() => { const hit = this.scene.pickWithRay(ray, mesh => this.actions.has(mesh as Mesh)); return hit?.pickedMesh ? { far: hit.distance, act: this.actions.get(hit.pickedMesh as Mesh)! } : null })()] : []),
    ].filter(x => !!x && x.far <= 14)
    return found.sort((a, b) => a!.far - b!.far)[0] ?? null
  }
  private pet() { this.life.cat.pet(); this.sound.purr(this.life.cat.at, 5); this.say(-2); this.host.haptic?.('right', 0.15) }
  press(ray: Ray, side: Side | null = null) {
    if (!this.active) return false
    const hit = this.find(ray), [from, way] = this.own(ray), aim = this.built ? this.play.find(from, way) : null, ball = this.built ? this.balls!.floaters.find(from, way) : null, first = Math.min(hit?.far ?? 99, aim?.far ?? 99, ball?.far ?? 99)
    if (first < 99) {
      // The decks stand before some of this, and are asked first where they do.
      if (this.player.aim(ray) && this.player.press(ray)) return true
      if (hit && hit.far === first) hit.act(); else if (ball && ball.far === first) this.balls!.floaters.poke(from, way, side); else this.play.press(aim!, side)
      return true
    }
    return this.player.press(ray)
  }
  private own({ origin: o, direction: d }: Ray): [Vec3, Vec3] { return [[o.x - this.home.x, o.y - this.home.y, o.z - this.home.z], [d.x, d.y, d.z]] }
  /** A press at nothing else: up, and a light of their own opens over the city; at the glass, and that tile sounds. */
  send(ray: Ray, side: Side | null = null): boolean {
    if (!this.active || !this.built) return false
    const [from, way] = this.own(ray); if (this.sky!.show.launch(from, way)) { if (side) this.host.haptic?.(side, 0.4); return true }
    // On the page a tap at the floor also goes there, for whoever walks by tapping.
    return !!this.play.tile(from, way, side) && !!side
  }
  /** What a hand or a mouse is over begins to answer before it is pressed. True while it is the player's. */
  aim(ray: Ray | null): boolean {
    const at = this.player.aim(ray); this.aimed = this.ball = null
    if (ray && !at && this.active && this.built) { const [from, way] = this.own(ray), aim = this.play.find(from, way), ball = this.balls!.floaters.find(from, way); if (ball && !(aim && aim.far < ball.far)) this.ball = ball.floater; else this.aimed = aim }
    return at
  }
  /** Hands on the pads, the drum, the buttons, the blossom and the balls. */
  touch(tips: readonly Tip[]) {
    const now = performance.now(), dt = Math.min(0.1, (now - this.touched) / 1000); this.touched = now
    if (!this.active || !this.built) return
    const hands = tips.map(t => ({ side: t.side, at: [t.at.x - this.home.x, t.at.y - this.home.y, t.at.z - this.home.z] as Vec3 })), used = this.play.touch(hands, dt)
    this.balls!.floaters.touch(hands.filter(h => !used.includes(h.side)), dt)
  }
  dispose() { this.life.leave(); this.wonders.leave(); this.sound.dispose(); this.sky?.dispose(); this.balls?.dispose(); this.paint?.dispose(); this.root.dispose() }
}
