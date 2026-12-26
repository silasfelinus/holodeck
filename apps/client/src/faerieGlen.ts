// The Faerie Frequency, stood up (Conductor resonance-worlds t-016, t-017; owner design
// 2026-12-24: "An enchanted woodland where music awakens the landscape"). What stands where,
// what the music does and where everybody is at any second are packages/faerie's; this draws it,
// eases it to what a headset can carry, and gives it to the hands, the mouse and the music.
// Local only: nothing here is sent to a room.
import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, Ray, StandardMaterial, TransformNode, Vector3, VertexData } from '@babylonjs/core'
import type { Scene, ShaderMaterial } from '@babylonjs/core'
import { DetailKeeper, abyssalStartingDetail } from '../../../packages/abyssal/detail.ts'
import { boothControls, boothStill } from '../../../packages/faerie/booth.ts'
import { CLOUDS, CLOUD_SPECKS, GLEN_PALETTE } from '../../../packages/faerie/effects.ts'
import { GlenHands, LEAP, PLANTED, aimAt, groundAt, tuning } from '../../../packages/faerie/hands.ts'
import type { GlenBody, GlenEvent } from '../../../packages/faerie/hands.ts'
import { GlenHearing } from '../../../packages/faerie/hearing.ts'
import { FAIRIES, FOLK, LIGHTS, fairyAt, fairyHome, folkAt, mothAt } from '../../../packages/faerie/life.ts'
import { ARCH, BOOTH, BUSHES, CAPS, CROWNS, DAISIES, DOORS, DRUMS, EDGE, EMBERS, FERNS, FLOWERS, FROGS, GLEN, GRASS, HARP, LANTERNS, LEAVES, OAK, POOL, SEATS, SHRUBS, SPIRES, TOADSTOOLS, TREES, VINES, boothPoint, ground, harpString } from '../../../packages/faerie/plan.ts'
import type { Grown, Vec3 } from '../../../packages/faerie/plan.ts'
import { daisy, door, frog, harp, shrub, spire, vine } from '../../../packages/faerie/lush.ts'
import { acornFolk, bellflower, clump, crown, eye, fern, floor, flyer, oak, things, toadstool, trail, tree, tuft, water } from '../../../packages/faerie/shapes.ts'
import type { Shape } from '../../../packages/faerie/shapes.ts'
import { GlenWonders } from '../../../packages/faerie/wonders.ts'
import type { GlenWonderId } from '../../../packages/faerie/wonders.ts'
import { rareCalendar } from './rareCalendar'
import { noteColor } from '../../../packages/resonance/color.ts'
import type { Palette, Rgb } from '../../../packages/resonance/color.ts'
import type { EffectFrame, EffectRack } from '../../../packages/resonance/effects.ts'
import { SILENCE } from '../../../packages/resonance/engine.ts'
import type { Resonance } from '../../../packages/resonance/engine.ts'
import type { FloaterStyle } from '../../../packages/resonance/floaters.ts'
import { SKY_STYLES } from '../../../packages/resonance/skyStyles.ts'
import { aimPoint } from '../../../packages/resonance/motionEffects.ts'
import { paceOf, paletteFor } from '../../../packages/resonance/profiles.ts'
import type { EffectSettings, PresetId } from '../../../packages/resonance/profiles.ts'
import { seeded, smooth } from '../../../packages/space-couch/sculpt.ts'
import { FaerieSound } from './faerieSound'
import { GlenPaint, HALOS } from './faerieShaders'
import { FloaterMesh } from './floaterMesh'
import type { BoothDesk } from './residentDjs'
import { SkyShowMesh } from './skyShow'
import type { MusicDesk } from './musicDesk'
import type { ShowLight } from './theatreLight'
import { WorldPlayer } from './worldPlayer'
import type { Pictures } from './worldPlayer'
import type { PlayerBody } from './worldPlayerBody'

/** How high the page's eyes are, standing and sat down. */
const STANDS = 1.65, SITS = 1.12, TAU = Math.PI * 2
type Side = 'left' | 'right'
/** The player's sheet of light over the altar, and the three crystals that work it. */
const ALTAR: PlayerBody = {
  face: { width: 1.04, at: [0, 1.68, -.30], opens: 3.5, lean: -.12, look: {
    ground: ['#1b2c22', '#2a1c33'], rim: '#b4dc7f', corner: 28, title: '#fff6d1', text: '#e6edd3', soft: '#a9c9a2', key: '#2a5138', off: '#15261d', lit: '#b4dc7f',
    mark: '#d8ffb7', litMark: '#172612', bar: '#fcb373', barBack: '#354438', font: 'system-ui, sans-serif', titleFont: 'Georgia, serif',
  } },
  knobs: (['previous', 'toggle', 'next'] as const).map((does, i) => ({ does, at: [(i - 1) * .32, 1.06, -.38], radius: .12 })),
}
/** The boards by the altar: three ways to have the place, and two things to ask of it. */
const BOARDS = [
  { id: 'whisper', text: 'Whisper', preset: 'ambient' }, { id: 'glow', text: 'Glow', preset: 'immersive' }, { id: 'revel', text: 'Revel', preset: 'rave' }, { id: 'gather', text: 'Call the fairies' }, { id: 'oak', text: 'Wake the oak' },
] as const satisfies readonly { id: string; text: string; preset?: PresetId }[]
type Board = typeof BOARDS[number]['id'] | 'out'
const POST = { at: [1.86, 0, -0.35] as Vec3, yaw: 0.42, width: 0.86, high: 1.16, up: 1.13 }, OUT = { at: [2.5, 1.5, ARCH.at[2] + 0.7] as Vec3, yaw: Math.PI + 0.35, width: 1.3, high: 0.3 }
/** How much there is of everything, by how the frames come (abyssal's DetailKeeper): shares of the most. */
const DETAILS = [{ motes: 1, grass: 1, ferns: 1, leaves: 1, bloom: 1 }, { motes: 0.7, grass: 0.72, ferns: 0.8, leaves: 0.9, bloom: 0.8 }, { motes: 0.45, grass: 0.45, ferns: 0.6, leaves: 0.75, bloom: 0.55 }, { motes: 0.25, grass: 0.22, ferns: 0.4, leaves: 0.6, bloom: 0.35 }] as const
type Share = keyof typeof DETAILS[number]
/** Dandelion clocks to bat about, round the clearing and at the height of a hand. */
const CLOCKS: FloaterStyle = { look: 'puff', many: 15, size: [0.13, 0.25], middle: [0, -1.5], ring: [2.7, 9], high: [1.0, 2.2], glides: 1.6, lifts: 0.7, ground }
/** How many sectors far things are drawn in, so that nothing behind somebody is. */
const SECTORS = 5
const REST: Rgb[] = [[1, 0.86, 0.60], [0.78, 0.98, 0.92], [1, 0.76, 0.90], [0.86, 0.82, 1]]

export type GlenHost = {
  desk: MusicDesk; pictures: Pictures
  /** Back to Overflow Wood. */
  leave(): void
  /** One of the presets everybody knows from the tablet, and which one it is now. */
  use(id: PresetId): void; preset(): PresetId | null
  haptic(side: Side, strength: number): void
  /** Puts them down here, eyes and what they look at. */
  put(eyes: Vec3, look: Vec3): void
  /** On the page, back on their feet: how high their eyes are. */
  rise(high: number): void
}

export class FaerieGlen {
  /** Where teleports and taps land: never drawn, the moss over it is. */
  readonly floor: Mesh
  readonly player: WorldPlayer
  readonly sound = new FaerieSound()
  readonly hands = new GlenHands()
  readonly wonders = new GlenWonders(undefined, rareCalendar)
  readonly heard = new GlenHearing()
  /** What the sisters' hands move at their booth, once it stands. */
  desk: BoothDesk | null = null
  private readonly root: TransformNode
  private readonly home = new Vector3(...GLEN.origin)
  private paint!: GlenPaint
  private work: Generator<void> | null = null
  private built = false
  private inside = false
  private worn = false
  private seconds = 0
  private level = -1
  private keeper = new DetailKeeper()
  /** The speed test holds the detail here, 0 to 3; null leaves it to the frames. */
  hold: number | null = null
  /** What this device was tested to begin with (worldStart.ts). */
  begins: () => number | undefined = () => undefined
  private readonly calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  private wish = { motes: 1, creatures: 1, pace: 1, palette: '' }
  private palette: Palette = GLEN_PALETTE
  private body: GlenBody | null = null
  private readonly rows: { mesh: Mesh; many: number; of: Share }[] = []
  private fairies!: { mesh: Mesh; matrices: Float32Array; tint: Float32Array }
  private folk!: { mesh: Mesh; matrices: Float32Array; tint: Float32Array }
  private moths!: { mesh: Mesh; matrices: Float32Array; tint: Float32Array }
  private readonly halo = { at: new Array<number>(HALOS * 4).fill(0), tone: new Array<number>(HALOS * 4).fill(0) }
  /** Where each fairy was last, and which way she faces. */
  private readonly flown = Array.from({ length: FAIRIES }, () => ({ at: null as Vec3 | null, yaw: 0 }))
  private eyes = { wake: 0, gaze: [0, 0] as [number, number], blink: 4 }
  /** Toadstools that bounce, frogs that leap, and what somebody has planted: each moved a little every frame. */
  private toads!: { mesh: Mesh; matrices: Float32Array; tint: Float32Array }
  private frogs!: { mesh: Mesh; matrices: Float32Array; tint: Float32Array }
  private planted!: { mesh: Mesh; matrices: Float32Array; tint: Float32Array }
  /** What the music does over the trees, and what somebody sends up there (skyShow.ts). */
  sky: SkyShowMesh | null = null
  /** Dandelion clocks that a hand can bat about. */
  clocks: FloaterMesh | null = null
  private clock: unknown = null
  private touched = 0
  private sound_: Pick<Resonance, 'harmony' | 'active' | 'hitLow'> = SILENCE
  private boards: { mesh: Mesh; picture: DynamicTexture; drawn: string } | null = null
  private readonly inHand: Record<Side, string> = { left: '', right: '' }
  private seated: Vec3 | null = null
  private hover: ReturnType<typeof aimAt> = null

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly host: GlenHost) {
    this.root = new TransformNode('faerie-frequency', scene); this.root.position.copyFrom(this.home)
    this.floor = MeshBuilder.CreateGround('faerie-path-floor', { width: (EDGE + 4) * 2, height: (EDGE + 4) * 2 }, scene)
    this.floor.parent = this.root; this.floor.visibility = 0; this.floor.checkCollisions = true
    this.player = new WorldPlayer(scene, host.desk, host.pictures, ALTAR, 'faerie-altar')
    this.wonders.onVoice = (id, part) => this.sound.wonder(id, part)
    this.root.setEnabled(false)
    canvas.dataset.faerie = 'ready'
  }

  // --- making it ---------------------------------------------------------
  private mesh(name: string, s: Shape, material: ShaderMaterial, still = true): Mesh {
    const mesh = new Mesh('faerie-' + name, this.scene), data = new VertexData()
    data.positions = s.positions; data.normals = s.normals; data.colors = s.colors; data.indices = s.indices; data.applyToMesh(mesh); mesh.setVerticesData('own', s.own, false, 2)
    mesh.hasVertexAlpha = false; mesh.material = material; mesh.parent = this.root; mesh.isPickable = false; mesh.metadata = { seenFrom: 400 }
    if (still) { mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true }
    return mesh
  }
  /** Copies that never move, by sectors when `sectors` says so. */
  private grow(name: string, shape: Shape, list: readonly Grown[], material: ShaderMaterial, of?: Share, sectors = 1, flat = 1) {
    const q = new Quaternion(), size = new Vector3(), at = new Vector3(), m = new Matrix()
    for (let k = 0; k < sectors; k++) {
      const group = list.filter(g => Math.min(sectors - 1, Math.floor(((Math.atan2(g.at[0], g.at[2]) / TAU + 1) % 1) * sectors)) === k)
      if (!group.length) continue
      const matrices = new Float32Array(16 * group.length), tint = new Float32Array(4 * group.length), mesh = this.mesh(name + '-' + k, shape, material, false)
      group.forEach((g, n) => { Quaternion.RotationAxisToRef(Vector3.UpReadOnly, g.yaw, q); Matrix.ComposeToRef(size.set(g.size, g.size * flat, g.size), q, at.set(...g.at), m); m.copyToArray(matrices, n * 16); tint.set([...g.tone, g.note], n * 4) })
      mesh.thinInstanceSetBuffer('matrix', matrices, 16, true); mesh.thinInstanceSetBuffer('tint', tint, 4, true); mesh.thinInstanceRefreshBoundingInfo(true)
      mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true
      if (of) this.rows.push({ mesh, many: group.length, of })
    }
  }
  private many(name: string, shape: Shape, count: number, material: ShaderMaterial) {
    const mesh = this.mesh(name, shape, material, false), matrices = new Float32Array(16 * count), tint = new Float32Array(4 * count).fill(1)
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, false); mesh.thinInstanceSetBuffer('tint', tint, 4, false); mesh.alwaysSelectAsActiveMesh = true
    return { mesh, matrices, tint }
  }
  private *build(): Generator<void> {
    const { scene } = this, paint = this.paint = new GlenPaint(scene, this.home)
    this.tones(this.palette, true); yield
    const dome = MeshBuilder.CreateSphere('faerie-sky', { diameter: 760, segments: 12 }, scene)
    dome.material = paint.dome; dome.parent = this.root; dome.isPickable = false; dome.infiniteDistance = true; dome.metadata = { seenFrom: 900, after: 9e6 }; dome.alwaysSelectAsActiveMesh = true
    this.mesh('ground', floor(), paint.solid).metadata = { seenFrom: 400, after: 5e6 }; yield
    this.mesh('things', things(), paint.solid); yield
    this.mesh('trail', trail(), paint.solid); yield
    this.mesh('oak', oak(), paint.solid); yield
    for (const at of OAK.eyes) { const mesh = this.mesh('oak-eye', eye(), paint.eyes, false); mesh.position.set(...at); mesh.rotation.y = at[0] < 0 ? 0.36 : -0.36; mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix() }
    this.mesh('pool', water(), paint.water); yield
    this.stage(); yield
    this.grow('tree', tree(), TREES.filter(t => !t.far), paint.solid, undefined, 3); this.grow('far-tree', tree(true), TREES.filter(t => t.far), paint.solid, undefined, 3); yield
    this.grow('leaves', clump(), LEAVES, paint.grows.leaves, 'leaves', SECTORS, 0.8); yield
    this.grow('crown', crown(), CROWNS, paint.grows.leaves, undefined, SECTORS, 0.86); yield
    this.grow('bush', clump(56, 11), BUSHES, paint.grows.leaves, 'leaves', SECTORS, 0.86); yield
    this.grow('grass', tuft(), GRASS, paint.grows.grass, 'grass', SECTORS); yield
    this.grow('daisies', daisy(), DAISIES, paint.grows.shrubs, 'grass', SECTORS); yield
    this.grow('fern', fern(), FERNS, paint.grows.ferns, 'ferns', SECTORS); yield
    const flower = bellflower(), n = FLOWERS.length, matrices = new Float32Array(16 * n), tint = new Float32Array(4 * n), beds = this.mesh('flowers', flower, paint.grows.flowers, false), q = new Quaternion(), m = new Matrix()
    beds.setVerticesData('opened', flower.opened, false, 3)
    FLOWERS.forEach((f, i) => { Quaternion.RotationAxisToRef(Vector3.UpReadOnly, f.yaw, q); Matrix.ComposeToRef(new Vector3(f.size, f.size, f.size), q, new Vector3(...f.at), m); m.copyToArray(matrices, i * 16); tint.set([...f.tone, f.note], i * 4) })
    beds.thinInstanceSetBuffer('matrix', matrices, 16, true); beds.thinInstanceSetBuffer('tint', tint, 4, true); beds.thinInstanceRefreshBoundingInfo(true); yield
    this.fairies = this.many('fairies', flyer('fairy'), FAIRIES, paint.fairies); this.moths = this.many('moths', flyer('moth'), 3, paint.moths); this.moths.mesh.setEnabled(false)
    this.folk = this.many('acorn-folk', acornFolk(), FOLK, paint.solid); this.folk.mesh.setEnabled(false); yield
    // The glen as it is since its owner's first visit (lush.ts).
    this.grow('spire', spire(), SPIRES, paint.grows.spires, 'bloom', SECTORS); yield
    this.grow('vine', vine(), VINES, paint.grows.vines, 'bloom', 3); yield
    this.grow('shrub', shrub(), SHRUBS, paint.grows.shrubs, 'bloom', SECTORS); yield
    this.mesh('harp', harp(), paint.solid); this.grow('door', door(), DOORS.map(d => ({ at: d.at, yaw: d.yaw, size: d.size, tone: [1, 1, 1] as Vec3, note: -1 })), paint.solid); yield
    this.toads = this.many('toadstools', toadstool(), TOADSTOOLS.length + DRUMS.length, paint.solid); this.frogs = this.many('frogs', frog(), FROGS.length, paint.solid); yield
    this.planted = this.many('planted', flower, PLANTED, paint.grows.flowers); this.planted.mesh.setVerticesData('opened', flower.opened, false, 3); this.planted.mesh.setEnabled(false); yield
    this.sky = new SkyShowMesh(scene, this.root, this.home, SKY_STYLES.faerie, this.heard.color, 24); this.clocks = new FloaterMesh(scene, this.root, this.home, 'faerie', CLOCKS, this.heard.color, 34); this.joinUp(); yield
    this.motes(); yield
    this.boards = this.board(); this.out(); this.walls()
    this.built = true; this.detail(this.keeper.level, true)
    this.canvas.dataset.faerie = 'built'
  }
  /** What answers in sound and in the hand when something is sent up or batted. */
  private joinUp() {
    const { show } = this.sky!, { floaters } = this.clocks!, ring = (note: number, much: number) => { this.hands.notes[note] = Math.max(this.hands.notes[note]!, much) }
    show.onSend = at => this.sound.whoosh(at); show.onOpen = (at, note) => { this.sound.bloom(note, at); ring(note, 0.8) }
    floaters.onHit = (at, note, hard, side) => { ring(note, 0.4 + 0.4 * hard); this.sound.puff(note, at, hard); this.heard.puff(at, noteColor(note, this.palette, 0.6), 0.35); if (side) this.host.haptic(side as Side, 0.2 + 0.5 * hard) }
    floaters.onOpen = (at, note) => show.hang(at, note)
  }
  /** Serendipity and Sabrina's booth (residentDjs.ts), lit by the runes' notes. */
  private stage() {
    const { shape: controls, parts } = boothControls(), still = this.mesh('booth', boothStill(), this.paint.solid, false), mesh = this.mesh('booth-desk', controls, this.paint.solid, false)
    for (const m of [still, mesh]) { m.position.set(...BOOTH.at); m.rotation.y = BOOTH.yaw; m.computeWorldMatrix(true); m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true }
    this.desk = { mesh, parts }
  }
  /** What nobody walks through. */
  private walls() {
    const wall = (name: string, [x, , z]: Vec3, radius: number) => { const mesh = MeshBuilder.CreateCylinder('faerie-wall-' + name, { diameter: radius * 2, height: 3, tessellation: 10 }, this.scene); mesh.parent = this.root; mesh.position.set(x, 1.5, z); mesh.visibility = 0; mesh.isPickable = false; mesh.checkCollisions = true }
    wall('altar', GLEN.altar, 0.74); wall('oak', OAK.at, OAK.radius * 1.2)
    for (const [i, x] of [-1.7, -0.55, 0.55, 1.7].entries()) wall('booth-' + i, boothPoint([x, 0, 0.1]), 0.85)
    TREES.forEach((t, i) => { if (!t.far) wall('tree-' + i, t.at, 1.05 * t.size) })
  }
  /** Every small light and everything that is only air, as one mesh. */
  private motes() {
    const positions: number[] = [], colors: number[] = [], own: number[] = [], kinds: number[] = [], indices: number[] = [], any = seeded(94)
    const put = (at: Vec3, color: readonly number[], kind: readonly number[]) => { const first = positions.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { positions.push(...at); colors.push(...color); own.push(x, y); kinds.push(...kind) } indices.push(first, first + 1, first + 2, first, first + 2, first + 3) }
    for (const l of LANTERNS) put(l.at, [1, 1, 1, 0.34], [1, 1.15, l.note, 0])
    for (const c of CAPS) put([c.at[0], c.high * 0.8, c.at[2]], [1, 1, 1, 0.4], [1, 0.95, 12 + c.note, 0])
    for (const e of EMBERS) put(e.at, [1, 1, 1, 0.55], [1, e.size, e.note, 0])
    for (let i = 0; i < HARP.strings; i++) { const { foot, top } = harpString(i); put(foot, [1, 1, 1, 0.9], [8, 0.01, i, top[1] - foot[1]]) }
    put([GLEN.altar[0], 1.15, GLEN.altar[2] - 0.3], [1, 0.80, 0.46, 0.20], [1, 1.5, -1, 0.5])
    for (let i = 0; i < HALOS; i++) put([0, 0, 0], [1, 1, 1, 0.55], [4, i < FAIRIES ? 0.42 : i < FAIRIES + FOLK ? 0.75 : 0.3, i, any()])
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + any() * 0.3, r = 12 + any() * 13, x = Math.sin(a) * r, z = Math.cos(a) * r; put([x, ground(x, z) + 0.7 + any() * 1.1, z], [1, 1, 1, 0.16], [5, 2 + any() * 1.6, 0, any()]) }
    for (let i = 0; i < 7; i++) { const [x, z] = ([[-3, 3.6], [2.4, -1], [-7.4, 1], [6, 7], [-1.4, 10], [8, -4], [-10.8, 4.4]] as const)[i]!; put([x, 0, z], [1, 1, 1, 0.085], [6, 0.75 + 0.5 * any(), 15 + 3 * any(), any()]) }
    for (let i = 0; i < CLOUDS * CLOUD_SPECKS; i++) { const a = i * 2.399, r = Math.sqrt(any()), y = any(); put([Math.sin(a) * r, y - 0.2, Math.cos(a) * r], [1, 0.92, 0.7, 0.85], [2, 0.028 + 0.03 * any(), i % CLOUDS, any()]) }
    for (let i = 0; i < LIGHTS; i++) put([(i + 0.5) / LIGHTS, (i * 0.618034) % 1, 0], [1, 1, 1, 0.95], [3, 0.05 + 0.045 * any(), 0, (i * 0.754878) % 1])
    for (let i = 0; i < 160; i++) put([any(), any(), any()], [1, 0.62 + 0.24 * any(), 0.76, 0.7], [7, 0.032 + 0.02 * any(), 0, any()])
    for (let i = 0; i < 520; i++) { const warm = any(); put([any(), any(), any()], [...(warm > 0.5 ? [1, 0.88, 0.44] : warm > 0.2 ? [0.80, 1, 0.52] : [0.66, 0.96, 1]), 0.85], [0, 0.022 + 0.03 * any() ** 2, 0, (i + 0.5) / 520]) }
    const mesh = new Mesh('faerie-motes', this.scene), data = new VertexData(); data.positions = positions; data.colors = colors; data.indices = indices; data.applyToMesh(mesh); mesh.setVerticesData('own', own, false, 2); mesh.setVerticesData('kind', kinds, false, 4)
    mesh.hasVertexAlpha = false; mesh.material = this.paint.mote; mesh.parent = this.root; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.metadata = { seenFrom: 400 }; mesh.alphaIndex = 30
  }
  private plate(name: string, wide: number, high: number, at: Vec3, yaw: number, pixels: readonly [number, number]) {
    const mesh = MeshBuilder.CreatePlane('faerie-' + name, { width: wide, height: high }, this.scene), picture = new DynamicTexture('faerie-' + name, { width: pixels[0], height: pixels[1] }, this.scene, true), material = new StandardMaterial('faerie-' + name, this.scene)
    mesh.parent = this.root; mesh.position.set(...at); mesh.rotation.y = yaw; mesh.isPickable = false; mesh.metadata = { seenFrom: 30 }
    material.disableLighting = true; material.emissiveColor = material.diffuseColor = material.specularColor = Color3.Black(); material.emissiveTexture = picture; picture.hasAlpha = true; material.opacityTexture = picture; material.backFaceCulling = false; mesh.material = material
    return { mesh, picture }
  }
  /** One board of wood with words on it. */
  private plank(ink: CanvasRenderingContext2D, text: string, y: number, w: number, h: number, tilt: number, lit: boolean, off = false) {
    ink.save(); ink.translate(w / 2, y + h / 2); ink.rotate(tilt); const a = w * 0.47, b = h * 0.40
    ink.beginPath(); ink.moveTo(-a, -b * 0.8); ink.lineTo(a * 0.94, -b); ink.lineTo(a, b * 0.1); ink.lineTo(a * 0.95, b); ink.lineTo(-a * 0.97, b * 0.9); ink.closePath()
    ink.fillStyle = lit ? '#7a5a30' : off ? '#3a3128' : '#54402b'; ink.fill(); ink.lineWidth = 5; ink.strokeStyle = lit ? '#ffe7a3' : '#2c2119'; ink.stroke(); ink.clip()
    ink.strokeStyle = 'rgba(30,20,12,.35)'; ink.lineWidth = 2; for (let i = 0; i < 6; i++) { ink.beginPath(); ink.moveTo(-a, -b + i * b * 0.4); ink.bezierCurveTo(-a * 0.3, -b + i * b * 0.4 + 9, a * 0.3, -b + i * b * 0.4 - 9, a, -b + i * b * 0.4 + 3); ink.stroke() }
    ink.font = `600 ${Math.round(h * 0.44)}px Georgia, serif`; ink.textAlign = 'center'; ink.textBaseline = 'middle'; ink.fillStyle = off ? '#8c8171' : lit ? '#fff7d6' : '#f1deb4'; ink.fillText(text, 0, 2, a * 1.8); ink.restore()
  }
  private board() {
    const { mesh, picture } = this.plate('boards', POST.width, POST.high, [POST.at[0], POST.up, POST.at[2]], POST.yaw, [512, 690])
    return { mesh, picture, drawn: '' }
  }
  private drawBoards() {
    const b = this.boards!, now = this.host.preset(), can = this.wonders.canCall, sign = now + ' ' + can
    if (sign === b.drawn) return
    b.drawn = sign
    const ink = b.picture.getContext() as unknown as CanvasRenderingContext2D; ink.clearRect(0, 0, 512, 690); ink.fillStyle = '#3b2b1f'; ink.fillRect(242, 0, 30, 690)
    BOARDS.forEach((row, i) => this.plank(ink, row.text, i * 138, 512, 138, [0.035, -0.03, 0.02, -0.035, 0.025][i]!, 'preset' in row && row.preset === now, row.id === 'gather' && !can)); b.picture.update()
  }
  private out() { const { picture } = this.plate('way-out', OUT.width, OUT.high, OUT.at, OUT.yaw, [640, 148]), ink = picture.getContext() as unknown as CanvasRenderingContext2D; ink.clearRect(0, 0, 640, 148); this.plank(ink, 'Back to Overflow Wood', 0, 640, 148, 0.012, false); picture.update() }

  /** What they chose in Music effects. */
  private follow(settings: Pick<EffectSettings, 'particles' | 'creatures' | 'movement' | 'palette'>) {
    const { wish } = this, motes = Math.sqrt(settings.particles)
    wish.pace = paceOf(settings, this.calm); wish.creatures = Math.sqrt(settings.creatures)
    if (wish.palette !== settings.palette) { wish.palette = settings.palette; this.tones(paletteFor(settings, GLEN_PALETTE)) }
    if (motes !== wish.motes) { wish.motes = motes; this.detail(this.level, true) }
  }
  private tones(palette: Palette, first = false) { this.palette = palette; if (this.built || first) this.paint.tones(Array.from({ length: 12 }, (_, note) => noteColor(note, palette, 0.6)).flat()) }
  private detail(level: number, again = false) {
    if ((level === this.level && !again) || !this.built || level < 0) return
    this.level = level
    const d = DETAILS[level]!
    this.paint.mote.setFloat('share', d.motes * this.wish.motes); this.paint.solid.setFloat('fine', [1, 1, 0.6, 0.3][level]!); this.sky!.detail(level); this.clocks!.floaters.many = [15, 13, 10, 7][level]!
    for (const { mesh, many, of } of this.rows) mesh.thinInstanceCount = Math.max(1, Math.ceil(many * d[of]))
    this.canvas.dataset.faerieDetail = String(level)
  }

  // --- being there -------------------------------------------------------
  get isBuilt() { return this.built }
  get isInside() { return this.inside }
  prepare() { if (this.built) return; this.work ??= this.build(); if (this.work.next().done) this.work = null }
  /** On the way to it, a step a frame; where frames are long already, a share of each. */
  approach(ms: number) { const until = performance.now() + (ms > 100 ? Math.min(250, ms * 0.3) : 0); do this.prepare(); while (!this.built && performance.now() < until) }
  local(eyes: Vector3): Vec3 { return [eyes.x - this.home.x, eyes.y - this.home.y, eyes.z - this.home.z] }
  point([x, y, z]: Vec3): Vec3 { return [this.home.x + x, this.home.y + y, this.home.z + z] }

  /** This world's effects on the rack, or off it again. */
  listen(rack: EffectRack, on: boolean) {
    if (on) { this.heard.mount(rack, settings => this.follow(settings), frame => { this.body = this.feel(frame); this.sound_ = frame.sound }); this.wonders.mount(rack) } else { this.heard.leave(); this.wonders.leave(); this.body = null }
    this.sky?.listen(rack, on)
  }
  /** What the shared recogniser says of whoever is here, in the glen's metres. */
  private feel({ motion }: EffectFrame): GlenBody | null {
    const { me } = motion
    if (me.who === 'nobody') return null
    const to = (p: readonly number[]): Vec3 => [p[0]! - this.home.x, p[1]! - this.home.y, p[2]! - this.home.z], goal = aimPoint(me, 3.4)
    return { eyes: to(me.eyes), yaw: me.yaw, apart: motion.marks.some(m => m.kind === 'apart' && m.who === me.who), pointsAt: goal && to(goal),
      hands: (['left', 'right'] as const).filter(side => me.hands[side].seen).map(side => ({ side, at: to(me.hands[side].at), speed: me.hands[side].speed, sweep: me.hands[side].sweep })) }
  }
  private answer(events: readonly GlenEvent[], side: Side | null = null) {
    for (const e of events) {
      if (e.kind === 'cap') this.sound.cap(e.note, e.at)
      else if (e.kind === 'cup') this.sound.flower(e.note, e.at, false)
      else if (e.kind === 'glow') { this.sound.flower(e.note, e.at, true); this.heard.puff(e.at, e.tone as Rgb) }
      else if (e.kind === 'ripple') { this.heard.ripple(e.at[0], e.at[2], e.strength); this.sound.drip(e.at) }
      else if (e.kind === 'blossom') { this.sound.blossom(e.at); this.heard.puff([e.at[0], e.at[1] - 0.9, e.at[2]], [1, 0.72, 0.84], 0.9) }
      else if (e.kind === 'oak') this.sound.oak(e.at)
      else if (e.kind === 'string') this.sound.string(e.step, e.at, e.hard)
      else if (e.kind === 'drum') { this.sound.drum(e.note, e.at, e.hard); this.heard.thump(e.at, 0.5 + 0.5 * e.hard) }
      else if (e.kind === 'frog') this.sound.frog(e.note, e.at, FROGS[e.index]!.size)
      else if (e.kind === 'bell') { this.sound.bell(e.note, e.at); this.heard.puff([e.at[0], e.at[1] - 0.7, e.at[2]], noteColor(e.note, this.palette, 0.6), 0.6) }
      else if (e.kind === 'door') this.sound.door(e.at)
      else if (e.kind === 'plant') { this.sound.sprout(e.note, e.at); this.heard.puff(e.at, noteColor(e.note, this.palette, 0.6), 0.45) }
      if (side && e.kind !== 'moths') this.host.haptic(side, e.kind === 'oak' || e.kind === 'drum' ? 0.6 : 0.3)
      this.canvas.dataset.faerieAnswer = e.kind + ':' + (this.hands.did[e.kind] ?? 0)
    }
  }
  /** Where a ray meets a plate: which board of it. */
  private boardAt(ray: Ray): Board | null {
    const [x, y, z] = this.local(ray.origin), way = ray.direction
    const meets = (at: Vec3, yaw: number, wide: number, high: number) => { const n = [Math.sin(yaw), 0, Math.cos(yaw)] as const, by = way.x * n[0] + way.z * n[2]; if (Math.abs(by) < 1e-4) return null; const k = ((at[0] - x) * n[0] + (at[2] - z) * n[2]) / by; if (k < 0 || k > 7) return null; const px = x + way.x * k - at[0], py = y + way.y * k - at[1], pz = z + way.z * k - at[2], u = px * n[2] - pz * n[0]; return Math.abs(u) < wide / 2 && Math.abs(py) < high / 2 ? 0.5 - py / high : null }
    const row = meets([POST.at[0], POST.up, POST.at[2]], POST.yaw, POST.width, POST.high)
    if (row !== null) return BOARDS[Math.min(BOARDS.length - 1, Math.floor(row * BOARDS.length))]!.id
    return meets(OUT.at, OUT.yaw, OUT.width, OUT.high) !== null ? 'out' : null
  }
  private choose(id: Board) {
    this.canvas.dataset.faerieBoard = id
    if (id === 'out') { this.host.leave(); return }
    const row = BOARDS.find(b => b.id === id)!
    if ('preset' in row) this.host.use(row.preset); else if (id === 'oak') this.answer(this.hands.wakeOak()); else this.wonders.call()
  }
  /** The nearest seat a ray comes past, and how far off it is. */
  private seatAt(ray: Ray): { id: string; far: number } | null {
    const [x, y, z] = this.local(ray.origin), w = ray.direction
    let best: { id: string; far: number } | null = null
    for (const s of SEATS) { const o = [s.at[0] - x, s.at[1] + 0.3 - y, s.at[2] - z] as const, far = o[0] * w.x + o[1] * w.y + o[2] * w.z; if (far > 0.6 && far < (best?.far ?? 14) && Math.hypot(o[0] - w.x * far, o[1] - w.y * far, o[2] - w.z * far) < 0.5) best = { id: s.id, far } }
    return best
  }
  settle(id: string) {
    const seat = SEATS.find(s => s.id === id)
    if (!seat) return
    // On the page they sit; whoever wears a headset is as high over this floor as over their own.
    this.seated = this.worn ? null : [...seat.at]
    this.host.put(this.point([seat.at[0], this.worn ? STANDS : SITS, seat.at[2]]), this.point(seat.look))
    if (id !== 'pool') this.player.raise()
    this.canvas.dataset.faerieSeat = id
  }
  /** Whether a ray is at the player: then nothing behind it answers. */
  aim(ray: Ray | null): boolean { const at = this.player.aim(ray); this.hover = ray && !at && this.built && this.inside ? aimAt(this.local(ray.origin), [ray.direction.x, ray.direction.y, ray.direction.z]) : null; this.clock = ray && !at && !this.hover && this.built && this.inside ? this.clocks!.floaters.find(this.local(ray.origin), [ray.direction.x, ray.direction.y, ray.direction.z])?.floater ?? null : null; return at }
  /** A click, or a trigger. True when something answered. */
  press(ray: Ray, side: Side | null = null): boolean {
    if (!this.inside || !this.built) return false
    if (this.player.press(ray)) { if (side) this.host.haptic(side, 0.35); return true }
    const board = this.boardAt(ray)
    if (board) { this.choose(board); if (side) this.host.haptic(side, 0.35); return true }
    const seat = this.seatAt(ray), found = aimAt(this.local(ray.origin), [ray.direction.x, ray.direction.y, ray.direction.z])
    if (seat && !(found && found.far < seat.far)) { this.settle(seat.id); return true }
    const from = this.local(ray.origin), way: Vec3 = [ray.direction.x, ray.direction.y, ray.direction.z], ball = this.clocks!.floaters.find(from, way)
    if (ball && !(found && found.far < ball.far)) return this.clocks!.floaters.poke(from, way, side)
    if (!found) return false
    this.answer(this.hands.press(found.what), side)
    return true
  }
  /** A press at nothing else: up between the trees goes a light of their own, and where it meets the moss a flower comes up. */
  send(ray: Ray, side: Side | null = null): boolean {
    if (!this.built || !this.inside || !this.sky!.show.launch(this.local(ray.origin), [ray.direction.x, ray.direction.y, ray.direction.z])) return false
    if (side) this.host.haptic(side, 0.4)
    return true
  }
  plant(ray: Ray, side: Side | null = null): boolean {
    const at = this.built && this.inside ? groundAt(this.local(ray.origin), [ray.direction.x, ray.direction.y, ray.direction.z]) : null, grown = at ? this.hands.plant(...at) : []
    this.answer(grown, side)
    return grown.length > 0
  }
  /** Fingers at the player and the boards; the rest of what hands do comes by the shared recogniser. */
  touch(tips: readonly { side: Side; at: Vector3 }[]) {
    if (!this.built || !this.inside) return
    const used = this.player.touch(tips); for (const side of used) this.host.haptic(side, 0.35)
    this.clocks!.floaters.touch(tips.filter(t => !used.includes(t.side)).map(t => ({ side: t.side, at: this.local(t.at) })), Math.min(0.1, (performance.now() - this.touched) / 1000)); this.touched = performance.now()
    for (const side of ['left', 'right'] as const) {
      const tip = tips.find(t => t.side === side); let on = ''
      if (tip) { const [x, , z] = this.local(tip.at), s = Math.sin(POST.yaw), c = Math.cos(POST.yaw), out = (x - POST.at[0]) * s + (z - POST.at[2]) * c; if (Math.abs(out) < 0.05) on = this.boardAt(new Ray(tip.at.add(new Vector3(-s * 0.2, 0, -c * 0.2)), new Vector3(s, 0, c), 1)) ?? '' }
      if (on && on !== this.inHand[side]) { this.choose(on as Board); this.host.haptic(side, 0.45) }
      this.inHand[side] = on
    }
  }
  /** A theatre screen hangs here, or none does (theatre.ts). */
  show(light: ShowLight) { if (this.built) { this.paint.show(light); this.sky!.light(light); this.clocks!.light(light) } }

  update(inside: boolean, eyes: Vector3 | undefined, look: Vector3 | undefined, deltaMs: number, immersive: boolean, covered = false, modernQuest = false, hz = 72) {
    if (inside !== this.inside) {
      this.inside = inside; this.root.setEnabled(inside); this.canvas.dataset.faerieInside = String(inside)
      this.hands.reset(); this.seated = null; this.inHand.left = this.inHand.right = ''
      if (inside) this.player.stand(new Vector3(...this.point(GLEN.altar)), Quaternion.Identity()); else this.player.away()
    }
    const here: Vec3 = eyes ? this.local(eyes) : [0, 0, 0]
    this.sound.update(inside ? 1 : 0, this.heard.now.music, here, look ? [look.x, look.y, look.z] : undefined)
    if (!inside || !eyes) return
    if (!this.built) { const until = performance.now() + (covered ? 250 : 12); do this.prepare(); while (!this.built && performance.now() < until); if (!this.built) return }
    const dt = Math.min(0.1, deltaMs / 1000), { paint, scene, heard, wonders, hands, wish } = this
    if (immersive !== this.worn) { this.worn = immersive; this.seated = null; this.keeper = new DetailKeeper(this.begins() ?? abyssalStartingDetail(immersive, modernQuest, matchMedia('(pointer: coarse)').matches)) }
    if (!document.hidden && this.hold === null) this.keeper.frame(deltaMs, 1000 / (immersive && Number.isFinite(hz) && hz > 0 ? hz : immersive ? 72 : 60))
    this.detail(this.hold ?? this.keeper.level)
    if (this.seated && Math.hypot(here[0] - this.seated[0], here[2] - this.seated[2]) > 0.06) { this.seated = null; this.host.rise(this.home.y + STANDS) }
    this.seconds += dt * wish.pace * (this.calm ? 0.3 : 1)
    const now = this.seconds, wide = scene.activeCamera?.getWorldMatrix()
    hands.harmony = heard.harmony; this.answer(hands.step(here, this.body, dt, wish.creatures > 0.2))
    // What a mouse is over begins to answer before it is pressed.
    if (this.hover && !immersive && 'object' === typeof this.hover.what && 'cap' in this.hover.what) hands.caps[this.hover.what.cap] = Math.max(hands.caps[this.hover.what.cap]!, 0.38)
    if (wide) { paint.mote.setVector3('across', Vector3.TransformNormal(Vector3.RightReadOnly, wide)); paint.mote.setVector3('above', Vector3.TransformNormal(Vector3.UpReadOnly, wide)) }
    paint.hear(heard, wonders.now, { caps: hands.caps, notes: hands.notes, touched: hands.touched, oak: hands.oak }); paint.point(hands.pointer, hands.pointing); paint.mote.setFloat('creatures', wish.creatures)
    paint.harp(hands.strings, tuning(heard.harmony)); this.fly(now, dt, here, look); this.walk(); this.look(here, dt); this.spring(now)
    const pace = wish.pace * (this.calm ? 0.3 : 1); this.sky!.update(deltaMs, here, look ? [look.x, look.y, look.z] : [0, 0, 1], pace)
    this.clocks!.floaters.step(deltaMs, here, this.sound_, pace); this.clocks!.draw(deltaMs, here, 1, this.clock)
    const booth = boothPoint([0, 2.5, 0.9]), glow = 0.85 + 0.06 * Math.sin(now * 2.1) + 0.25 * heard.now.runes, first = wonders.now.folk >= 0 ? this.halo.at.slice((FAIRIES + 5) * 4, (FAIRIES + 5) * 4 + 3) : hands.pointer && hands.pointing > 0.1 ? hands.pointer : [POOL.at[0], 1.2, POOL.at[2]]
    paint.frame(now % 3600, here, [[GLEN.altar[0], 1.5, GLEN.altar[2] - 0.5, glow], [...booth, 1.1], [...first as Vec3, wonders.now.folk >= 0 ? 1.1 * wonders.now.lanterns : 0.55 * hands.pointing]])
    this.player.update(eyes, performance.now()); this.drawBoards(); this.saying(performance.now(), here, immersive)
  }
  private said = 0
  /** For the browser smoke and support. */
  private saying(now: number, here: Vec3, immersive: boolean) {
    if (now - this.said < 250) return
    this.said = now
    const { dataset } = this.canvas, { available, running } = this.host.desk.now(); dataset.faerieAt = here.map(v => v.toFixed(1)).join(','); dataset.faerieWonder = this.wonders.on ?? ''; dataset.faerieMoths = this.hands.moths.toFixed(1); dataset.faerieOak = this.eyes.wake.toFixed(1); dataset.faerieBroken = this.paint.broken() || this.sky!.broken() || this.clocks!.broken()
    { const { went, blooms } = this.sky!.show, { floaters } = this.clocks!, eyes = this.sky!.eyes; dataset.faerieSky = JSON.stringify({ sent: went.sent ?? 0, hung: blooms.filter(b => b.kept && b.age < b.life).length, hits: floaters.hits, planted: this.hands.planted.length, ball: floaters.shown.filter(f => f.there > 0.9 && !f.flies).map(f => f.at.map((v, i) => Math.round((v - eyes[i]!) * 100) / 100)).sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0] ?? null }) }
    dataset.faeriePlayer = JSON.stringify({ available, running, open: Object.keys(immersive ? this.player.places() : this.player.points(this.canvas)).length > 0 })
  }
  /** Fairies, moths and all the lights that go with somebody. */
  private fly(now: number, dt: number, here: Vec3, look: Vector3 | undefined) {
    const f = this.heard.now.fairies, w = this.wonders.now, { wish, halo, hands } = this, m = new Matrix(), q = new Quaternion(), size = new Vector3(), at = new Vector3(), shown = Math.round(FAIRIES * wish.creatures), come = smooth(0, 1, f.come), turn = smooth(0, 1, f.turn)
    for (let i = 0; i < FAIRIES; i++) {
      const rest = fairyHome(i, now), a = fairyAt(i, f.before, f.beats, now, f.lively), b = fairyAt(i, f.figure, f.beats, now, f.lively), k = come * smooth(0, 1, Math.max(0, Math.min(1, come * 1.6 - i / FAIRIES * 0.6))), goal = [0, 1, 2].map(n => { const dance = a[n]! + (b[n]! - a[n]!) * turn; return rest[n]! + (dance - rest[n]!) * k }) as Vec3
      // Three of them are curious about where somebody points.
      if (i < 3 && hands.pointing > 0.02 && hands.pointer) { const p = hands.pointer, a2 = now * 1.7 + i * 2.1, to: Vec3 = [p[0] + Math.sin(a2) * 0.45, p[1] + 0.2 * Math.sin(now * 2.3 + i), p[2] + Math.cos(a2) * 0.45]; for (let n = 0; n < 3; n++) goal[n] = goal[n]! + (to[n]! - goal[n]!) * smooth(0, 1, hands.pointing) }
      // Nobody flies through whoever is watching.
      const off: Vec3 = [goal[0] - here[0], goal[1] - here[1], goal[2] - here[2]], far = Math.hypot(...off); if (far < 1.3) for (let n = 0; n < 3; n++) goal[n] = here[n]! + off[n]! / (far || 1) * 1.3
      const last = this.flown[i]!; if (last.at) { const dx = goal[0] - last.at[0], dz = goal[2] - last.at[2], fast = Math.hypot(dx, dz) / Math.max(dt, 0.001); if (fast > 0.05) { const yaw = Math.atan2(dx, dz) + Math.PI, by = Math.atan2(Math.sin(yaw - last.yaw), Math.cos(yaw - last.yaw)); last.yaw += by * (1 - Math.exp(-dt * 5)) } }
      last.at = goal
      Quaternion.RotationYawPitchRollToRef(last.yaw, -0.25 - 0.15 * k, 0.14 * Math.sin(now * 1.7 + i), q); Matrix.ComposeToRef(size.setAll(i < shown ? 1.7 : 0), q, at.set(...goal), m); m.copyToArray(this.fairies.matrices, i * 16)
      const tone = k > 0.4 ? this.heard.color.look.colors[i % 3]! : REST[i % 4]!, lit = 0.62 + 0.25 * Math.sin(now * 1.3 + i * 1.9) + 0.45 * f.lively
      this.fairies.tint.set([...tone, Math.min(1.2, lit)], i * 4); halo.at.splice(i * 4, 4, goal[0], goal[1] + 0.15, goal[2], i < shown ? 0.6 * lit * (1 - 0.35 * w.dim) : 0); halo.tone.splice(i * 4, 4, tone[0], tone[1], tone[2], 1)
    }
    this.fairies.mesh.setEnabled(shown > 0); for (const name of ['matrix', 'tint']) this.fairies.mesh.thinInstanceBufferUpdated(name)
    const there = hands.moths > 0.001, yaw = look ? Math.atan2(look.x, look.z) : 0
    if (there !== this.moths.mesh.isEnabled(false)) { this.moths.mesh.setEnabled(there); if (there) this.perch = yaw }
    for (let i = 0; i < 3; i++) {
      const p = there ? mothAt(i, here, this.perch, now, Math.max(0, Math.min(1, hands.moths * 1.3 - i * 0.15))) : [0, -9, 0] as Vec3
      if (there) { Quaternion.RotationYawPitchRollToRef(this.perch + Math.PI + i * 1.3 + 0.2 * Math.sin(now * 0.7 + i), 0.9, 0, q); Matrix.ComposeToRef(size.setAll(0.72 - 0.08 * i), q, at.set(...p), m); m.copyToArray(this.moths.matrices, i * 16); this.moths.tint.set([0.9, 1, 0.95, 0.5 + i * 0.2], i * 4) }
      const h = FAIRIES + FOLK + i; halo.at.splice(h * 4, 4, ...p, there ? 0.4 * hands.moths : 0); halo.tone.splice(h * 4, 4, 0.72, 1, 0.86, 1)
    }
    if (there) for (const name of ['matrix', 'tint']) this.moths.mesh.thinInstanceBufferUpdated(name)
  }
  private perch = 0
  /** The acorn folk, when it is their night. */
  private walk() {
    const { folk, lanterns, sway: rocks } = this.wonders.now, there = folk >= 0 && lanterns > 0.01, home = !there && this.wish.creatures > 0.05 && this.hands.doors.some(d => d.out > 0), { halo } = this, m = new Matrix(), q = new Quaternion(), size = new Vector3()
    if (this.folk.mesh.isEnabled(false) !== (there || home)) this.folk.mesh.setEnabled(there || home)
    if (home) this.atHome(m, q, size)
    for (let i = 0; i < FOLK; i++) {
      const h = (FAIRIES + i) * 4
      if (!there) { if (!(home && i < DOORS.length)) halo.at[h + 3] = 0; continue }
      const w = folkAt(i, folk), big = (0.95 + 0.28 * Math.sin(i * 2.9)) * w.there, sway = 0.09 * rocks * Math.sin(w.step * Math.PI)
      Quaternion.RotationYawPitchRollToRef(w.yaw, 0, sway, q); Matrix.ComposeToRef(size.setAll(big), q, new Vector3(...w.at), m); m.copyToArray(this.folk.matrices, i * 16); this.folk.tint.set([1, 0.92 + 0.08 * Math.sin(i), 0.92, -1], i * 4)
      const s = Math.sin(w.yaw), c = Math.cos(w.yaw), lx = 0.145 * big, lz = -0.21 * big
      halo.at.splice(h, 4, w.at[0] + lx * c + lz * s, w.at[1] + 0.42 * big, w.at[2] - lx * s + lz * c, 0.30 * lanterns * w.there); halo.tone.splice(h, 4, 1, 0.70, 0.32, 0.8)
    }
    if (there || home) for (const name of ['matrix', 'tint']) this.folk.mesh.thinInstanceBufferUpdated(name)
    this.paint.halos(halo.at, halo.tone)
  }
  /** Whoever lives behind a door that was knocked on: out on the step, a bow, a look round with the lantern, and in again. */
  private atHome(m: Matrix, q: Quaternion, size: Vector3) {
    for (let i = 0; i < FOLK; i++) {
      const d = DOORS[i], { out = 0, left = 0 } = this.hands.doors[i] ?? {}, big = d ? 0.92 * smooth(0, 1, out) : 0, t = this.seconds * 1.6 + i, s = Math.sin(d?.yaw ?? 0), c = Math.cos(d?.yaw ?? 0), step = 0.10 + 0.13 * out, bow = left > 6.4 && left < 7.6 ? Math.sin((7.6 - left) / 1.2 * Math.PI) * 0.45 : 0, at: Vec3 = d ? [d.at[0] + s * step, d.at[1] - 0.29 + 0.02 * Math.abs(Math.sin(t * 2)) * out, d.at[2] + c * step] : [0, -9, 0]
      // They look along their own -z, and the door along its +z.
      Quaternion.RotationYawPitchRollToRef((d?.yaw ?? 0) + Math.PI + 0.45 * Math.sin(t * 0.7), -bow, 0.10 * Math.sin(t * 2), q); Matrix.ComposeToRef(size.setAll(big), q, new Vector3(...at), m); m.copyToArray(this.folk.matrices, i * 16); this.folk.tint.set([1, 0.95, 0.92, -1], i * 4)
      if (d) { const h = (FAIRIES + i) * 4; this.halo.at.splice(h, 4, at[0] + s * 0.12, at[1] + 0.42, at[2] + c * 0.12, 0.42 * out); this.halo.tone.splice(h, 4, 1, 0.76, 0.40, 1) }
    }
  }
  /** Toadstools under a kick or a hand, frogs on their pads or in the air, and flowers that somebody planted. */
  private spring(now: number) {
    const { toads, frogs, planted, hands, heard } = this, m = new Matrix(), q = new Quaternion(), size = new Vector3(), at = new Vector3(), { bounce, frogs: hum } = heard.now
    ;[...TOADSTOOLS, ...DRUMS].forEach((t, i) => {
      const own = i >= TOADSTOOLS.length ? hands.drums[i - TOADSTOOLS.length]! : 0, down = Math.min(0.30, bounce * (own ? 0.05 : 0.13) + own * 0.26), wide = 1 + down * 0.55
      Quaternion.RotationYawPitchRollToRef(i * 1.7, 0.02 * Math.sin(now * 0.5 + i), 0.02 * Math.cos(now * 0.4 + i), q); Matrix.ComposeToRef(size.set(t.wide * wide, t.high * (1 - down), t.wide * wide), q, at.set(...t.at), m); m.copyToArray(toads.matrices, i * 16); toads.tint.set([...t.tone, t.note], i * 4)
    })
    FROGS.forEach((f, i) => {
      const t = hands.frogs[i]! / LEAP, up = t < 1 ? 4 * t * (1 - t) * 0.75 : 0, swell = 1 + 0.10 * hum * (0.6 + 0.4 * Math.sin(now * 3 + i * 2)) + 0.015 * Math.sin(now * 1.6 + i * 1.7), long = t < 1 ? 1 + 0.25 * Math.sin(t * Math.PI) : 1
      Quaternion.RotationYawPitchRollToRef(f.yaw + (t < 1 ? Math.PI * 2 * smooth(0.1, 0.9, t) : 0.12 * Math.sin(now * 0.3 + i)), t < 1 ? -0.7 * Math.cos(t * Math.PI) : 0, 0, q); Matrix.ComposeToRef(size.set(f.size * swell, f.size * swell, f.size * long), q, at.set(f.at[0], f.at[1] + up, f.at[2]), m); m.copyToArray(frogs.matrices, i * 16); frogs.tint.set([...f.tone, f.note], i * 4)
    })
    for (const { mesh } of [toads, frogs]) for (const name of ['matrix', 'tint']) mesh.thinInstanceBufferUpdated(name)
    const grown = hands.planted.length; if (planted.mesh.isEnabled(false) !== grown > 0) planted.mesh.setEnabled(grown > 0)
    if (!grown) return
    planted.mesh.thinInstanceCount = grown
    // Up in a second, a little past its own height, and back to it.
    hands.planted.forEach((p, i) => { const t = Math.min(1, p.age / 1.1), tall = p.size * (1 - (1 - t) ** 3 * Math.cos(t * 7)); Quaternion.RotationYawPitchRollToRef(p.yaw, 0, 0, q); Matrix.ComposeToRef(size.setAll(Math.max(0.01, tall)), q, at.set(...p.at), m); m.copyToArray(planted.matrices, i * 16); planted.tint.set([...p.tone, p.note + 24], i * 4) })
    for (const name of ['matrix', 'tint']) planted.mesh.thinInstanceBufferUpdated(name)
  }
  /** The oak: how far its eyes are open, and whom it looks at. */
  private look(here: Vec3, dt: number) {
    const { eyes, heard, hands, wonders } = this, h = heard.now, top = h.topped < 9 ? smooth(9, 6, h.topped) : 0, goal = Math.max(smooth(0.42, 0.85, h.climb), top, hands.oak, wonders.now.grove, 0.10 * hands.moths)
    eyes.wake += (goal - eyes.wake) * (1 - Math.exp(-dt / (goal > eyes.wake ? 0.9 : 1.8)))
    eyes.blink -= dt; if (eyes.blink < -0.24) eyes.blink = 3 + 4 * Math.abs(Math.sin(this.seconds * 1.7))
    const shut = eyes.blink < 0 ? Math.abs(eyes.blink + 0.12) / 0.12 : 1, dx = here[0] - OAK.at[0], dz = OAK.at[2] - OAK.radius - here[2]
    const to: [number, number] = [Math.max(-1, Math.min(1, dx / Math.max(2, dz) * 1.1)), Math.max(-1, Math.min(0.6, (here[1] - 4.5) / Math.max(3, dz) * 1.4))]; for (const i of [0, 1] as const) eyes.gaze[i] += (to[i] - eyes.gaze[i]) * (1 - Math.exp(-dt / 0.35))
    this.paint.eyes.setFloat('wake', eyes.wake * Math.min(1, shut)); this.paint.eyes.setVector2('gaze', { x: eyes.gaze[0], y: eyes.gaze[1] } as never)
  }
  /** Begins a rare event whatever plays, for the page's own checks. */
  showWonder(id: GlenWonderId) { this.wonders.show(id) }
  dispose() { this.player.dispose(); this.sound.dispose(); this.sky?.dispose(); this.clocks?.dispose(); if (this.paint) this.paint.dispose(); this.root.dispose() }
}
