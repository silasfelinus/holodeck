// The Abyssal Symphony, stood up (Conductor resonance-worlds t-009, owner design 2026-12-24:
// "An underwater sanctuary filled with bioluminescent coral, giant jellyfish, manta rays,
// luminous plankton and submerged ruins"). What stands where, how one swims and where
// everything that lives there is at any second are packages/abyssal's; this draws it, eases
// it to what a headset can carry, and gives it to the hands, the mouse and the music.
// Local only: nothing here is sent to a room.
import { Matrix, Mesh, MeshBuilder, Quaternion, Ray, TransformNode, Vector3, Vector4, VertexData } from '@babylonjs/core'
import type { Scene, ShaderMaterial } from '@babylonjs/core'
import { boothControls, boothStill } from '../../../packages/abyssal/booth.ts'
import { BOOTH } from '../../../packages/abyssal/plan.ts'
import { abyssalStartingDetail, DETAILS, DetailKeeper } from '../../../packages/abyssal/detail.ts'
import { ABYSS_PALETTE, PUFFS, PUFF_BUBBLES } from '../../../packages/abyssal/effects.ts'
import { SeaHearing, keepTime } from '../../../packages/abyssal/hearing.ts'
import { GIANTS, MANTAS, SCHOOLS, SMALL, STAGES, TURTLES, drift, loopAt, poseAt, roundAt } from '../../../packages/abyssal/life.ts'
import { ARRIVAL, FLOOR, GATE, KINDS, PIECES, PILLARS, SEATS, WATERS, ground, growths, under } from '../../../packages/abyssal/plan.ts'
import type { PieceId, Vec3 } from '../../../packages/abyssal/plan.ts'
import { BELL, CLAM, NEEDLES, chimes, fish, hall, jellyfish, manta, organPipes, part, plant, ruins, seaFloor, turtle } from '../../../packages/abyssal/shapes.ts'
import type { PartId, Shape } from '../../../packages/abyssal/shapes.ts'
import { seeded } from '../../../packages/space-couch/sculpt.ts'
import { HandMagic } from '../../../packages/abyssal/handMagic.ts'
import { SeaHands } from '../../../packages/abyssal/seaHands.ts'
import type { HandMagicEvent } from '../../../packages/abyssal/handMagic.ts'
import { Swimmer } from '../../../packages/abyssal/swim.ts'
import type { Push } from '../../../packages/abyssal/swim.ts'
import { noteColor } from '../../../packages/resonance/color.ts'
import type { Palette } from '../../../packages/resonance/color.ts'
import { SILENCE } from '../../../packages/resonance/engine.ts'
import type { Resonance } from '../../../packages/resonance/engine.ts'
import type { EffectRack } from '../../../packages/resonance/effects.ts'
import type { FloaterStyle } from '../../../packages/resonance/floaters.ts'
import { SKY_STYLES } from '../../../packages/resonance/skyStyles.ts'
import { paceOf, paletteFor } from '../../../packages/resonance/profiles.ts'
import type { EffectSettings } from '../../../packages/resonance/profiles.ts'
import { SHELL } from './abyssConsole'
import { AbyssGate } from './abyssGate'
import { RECIPES, fetchPieces } from './abyssModels'
import type { Standing } from './abyssModels'
import type { ShowLight } from './theatreLight'
import { AbyssPaint } from './abyssShaders'
import { AbyssPlay } from './abyssPlay'
import { AbyssSound } from './abyssSound'
import { AbyssWonders } from './abyssWonders'
import type { BoothDesk } from './residentDjs'
import { FloaterMesh } from './floaterMesh'
import { SkyShowMesh } from './skyShow'
import { ABYSS_SPACE } from './spaceLayout'
import type { DeskKnob, MusicDesk } from './musicDesk'
import { nearFirst } from './superfamousCity'
import { WorldPlayer } from './worldPlayer'
import type { Pictures } from './worldPlayer'

/** How high the page's eyes are, standing and sat down. */
const STANDS = 1.65, SITS = 1.12
/** How far off something still answers to a click or a ray. */
const REACH = 16
/** Metres a second on the page, and with Shift. */
const CRUISE = 3, HURRY = 6
const TAU = Math.PI * 2, ease = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds)
type Side = 'left' | 'right'
/** Something that answers: a piece, one tube of the singing coral, or a seat. */
type Target = { what: 'piece'; id: PieceId; tube?: number } | { what: 'seat'; id: string }
type Stood = { id: PieceId; root: TransformNode; paint: ShaderMaterial; /** In plain shapes, until the model is here, and from far off. */ plain: Mesh[]; moving: Mesh | null; model: Standing | null; lit: number; glow: number }
/** Bubbles to bat about, round the middle of the hall and at the height of a hand. */
const BUBBLES: FloaterStyle = { look: 'bubble', many: 16, size: [0.13, 0.3], middle: [0, -1.5], ring: [2.6, 9.5], high: [1.0, 2.3], glides: 1.3, lifts: 0.9, ground: (x, z) => under(x, z, 1.4) }
/** From how near a piece is drawn as it was modelled. */
const CLOSE = 20

export class AbyssalSymphony {
  readonly root: TransformNode
  /** Where teleports and taps land: never drawn, the sand over it is. */
  readonly floor: Mesh
  readonly sound = new AbyssSound()
  readonly swimmer = new Swimmer()
  readonly gate: AbyssGate
  /** What the sisters' hands move at their booth, once it stands. */
  desk: BoothDesk | null = null
  private readonly scene: Scene
  private readonly canvas: HTMLCanvasElement
  private readonly host: { haptic(side: Side, strength: number): void; /** The one music player, which the seashell console works. */ music: { desk: MusicDesk; pictures: Pictures }; /** Puts them down here, eyes and what they look at; `floor` is what they stand or sit on. */ put(eyes: Vec3, look: Vec3, floor: number): void }
  private readonly home = new Vector3(...ABYSS_SPACE.origin)
  private paint!: AbyssPaint
  private work: Generator<void> | null = null
  private built = false
  private gone = false
  private inside = false
  private seconds = 0
  private level = -1
  private keeper = new DetailKeeper()
  /** The speed test holds the detail here, 0 to 3; null leaves it to the frames. */
  hold: number | null = null
  /** What this device was tested to begin with (worldStart.ts). */
  begins: () => number | undefined = () => undefined
  private worn = false
  private tall = STANDS
  private seated: Vec3 | null = null
  private readonly calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  private readonly pieces = new Map<PieceId, Stood>()
  private readonly seats = new Map<string, { mesh: Mesh; paint: ShaderMaterial; glow: number }>()
  private readonly rows: { mesh: Mesh; many: number }[] = []
  private jellies: { mesh: Mesh; all: typeof GIANTS; matrices: Float32Array; tint: Float32Array; lit: Float32Array; stroke: number[]; every: number }[] = []
  private school: Mesh | null = null
  private big: { mesh: Mesh; rounds: typeof MANTAS; matrices: Float32Array; tint: Float32Array; mantas: boolean }[] = []
  private aimed: Target | null = null
  /** The music player in the seashell console: its crystals, the cover and the sheet of light over it. */
  readonly player: WorldPlayer
  private readonly knobs = { running: false, down: undefined as DeskKnob | undefined }
  private clam = 0; private clamOpen = false
  private swing = { angle: 0, speed: 0 }
  private lantern: { at: Vector3; taken: boolean } | null = null
  /** What was struck by hand, by note: it lights its pillar as music does. */
  private readonly struck = new Float32Array(12)
  private readonly magic = new HandMagic()
  private readonly flow = new Array<number>(SCHOOLS.length * 4).fill(0)
  private pull: { school: number; at: Vec3; until: number } | null = null
  private visitors: { at: Vec3; eyes: Vec3; ids: readonly number[]; until: number } | null = null
  private welcome = 0
  private led = false
  private told = ''
  private readonly inHand: Record<Side, string> = { left: '', right: '' }
  /** What the music does here now; the rack writes it. */
  private readonly sea = new SeaHearing()
  /** What the plankton makes of their hands; the rack writes it too. */
  private readonly fingers = new SeaHands(ABYSS_SPACE.origin, this.sea.color, () => this.palette)
  private palette: Palette = ABYSS_PALETTE
  /** The Leviathan and the other rare events. */
  wonders: AbyssWonders | null = null
  /** What the music does high in the water, and what somebody sends up there (skyShow.ts). */
  sky: SkyShowMesh | null = null
  /** Bubbles that a hand can bat about, up into the light if it likes. */
  bubbles: FloaterMesh | null = null
  /** Everything else that answers: drums, pillars, pipes, whatever swims, and the beds that close. */
  toys: AbyssPlay | null = null
  /** Where in its stroke each manta is. */
  private readonly strokes = MANTAS.map(m => m.phase)
  /** Somebody's own settings for this world, as far as they do anything here: shares of what it can draw, its pace, and whose colours. */
  private wish = { motes: 1, creatures: 1, pace: 1, palette: '' }

  constructor(scene: Scene, canvas: HTMLCanvasElement, host: AbyssalSymphony['host']) {
    this.scene = scene; this.canvas = canvas; this.host = host
    this.root = new TransformNode('abyssal', scene); this.root.position.copyFrom(this.home)
    // Coarser than the sand, and only as far as anybody goes.
    const data = new VertexData(), positions: number[] = [], indices: number[] = [], sides = 44, rings = 20
    for (let r = 0; r <= rings; r++) for (let k = 0; k <= sides; k++) { const far = r / rings * WATERS.radius, a = k / sides * TAU, x = Math.sin(a) * far, z = Math.cos(a) * far; positions.push(x, ground(x, z), z); if (r && k) { const w = sides + 1, i = r * w + k; indices.push(i - w - 1, i - 1, i, i - w - 1, i, i - w) } }
    data.positions = positions; data.indices = indices
    this.floor = new Mesh('walkable-floor-abyssal', scene); data.applyToMesh(this.floor); this.floor.parent = this.root; this.floor.visibility = 0
    this.gate = new AbyssGate(scene, 1, GATE, this.root)
    this.player = new WorldPlayer(scene, host.music.desk, host.music.pictures, SHELL, 'shell', () => ({ beat: (_now, running, down) => { this.knobs.running = running; this.knobs.down = down }, dispose() {} }))
    this.root.setEnabled(false)
    canvas.dataset.abyssal = 'ready'
  }

  // --- making it ---------------------------------------------------------
  private mesh(name: string, s: Shape, material: ShaderMaterial, still = true): Mesh {
    const mesh = new Mesh('abyss-' + name, this.scene), data = new VertexData()
    data.positions = s.positions; data.normals = s.normals; data.colors = s.colors; data.indices = s.indices; data.applyToMesh(mesh); mesh.setVerticesData('own', s.own, false, 2)
    mesh.hasVertexAlpha = false; mesh.material = material; mesh.parent = this.root; mesh.isPickable = false; mesh.metadata = { seenFrom: 400 }
    if (still) { mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true }
    return mesh
  }
  private copies(mesh: Mesh, matrices: Float32Array, more: Record<string, [Float32Array, number]>, moving = false) {
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, !moving)
    for (const [name, [data, stride]] of Object.entries(more)) mesh.thinInstanceSetBuffer(name, data, stride, !moving)
    if (moving) mesh.alwaysSelectAsActiveMesh = true; else mesh.thinInstanceRefreshBoundingInfo(true)
  }
  private *build(): Generator<void> {
    const { scene } = this, paint = this.paint = new AbyssPaint(scene, this.home, SCHOOLS.length)
    const tones = PILLARS.flatMap(({ note }) => noteColor(note, ABYSS_PALETTE, 0.55))
    for (const m of [paint.stone, paint.living, paint.mote]) m.setArray3('noteTones', tones)
    yield
    const dome = MeshBuilder.CreateSphere('abyss-water', { diameter: 760, segments: 12 }, scene)
    dome.material = paint.dome; dome.parent = this.root; dome.isPickable = false; dome.infiniteDistance = true; dome.metadata = { seenFrom: 900, after: 9e6 }; dome.alwaysSelectAsActiveMesh = true
    const sand = this.mesh('sand', seaFloor(), paint.stone); sand.metadata = { seenFrom: 400, after: 5e6 }
    yield
    this.mesh('hall', hall(), paint.stone); yield
    this.mesh('ruins', ruins(), paint.stone); yield
    this.stage(); yield
    // What grows: fine near where people are, plainer further out and there by quarters, so that nothing behind them is drawn.
    const all = growths(), q = new Quaternion(), turn = new Quaternion(), up = new Vector3(), size = new Vector3(), at = new Vector3(), m = new Matrix()
    for (const kind of KINDS) {
      const list = all.filter(g => g.kind === kind), near = list.filter(g => Math.hypot(g.at[0], g.at[2]) < 23), rest = list.filter(g => !near.includes(g)), groups = [near, ...[0, 1, 2].map(k => rest.filter(g => Math.floor(((Math.atan2(g.at[0], g.at[2]) / TAU + 1) % 1) * 3) === k))]
      for (const [i, group] of groups.entries()) {
        if (!group.length) continue
        const matrices = new Float32Array(16 * group.length), tint = new Float32Array(4 * group.length)
        group.forEach((g, n) => {
          up.set(...g.lean); Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, up, q); Quaternion.RotationAxisToRef(Vector3.UpReadOnly, g.yaw, turn); q.multiplyInPlace(turn)
          Matrix.ComposeToRef(size.setAll(g.size), q, at.set(...g.at), m); m.copyToArray(matrices, n * 16); tint.set([...g.tone, kind === 'rock' || kind === 'kelp' ? -1 : g.note], n * 4)
        })
        const mesh = this.mesh(`${kind}-${i}`, plant(kind, i > 0), paint.living, false); this.copies(mesh, matrices, { tint: [tint, 4] })
        mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true
        if (i) this.rows.push({ mesh, many: group.length })
      }
      yield
    }
    this.fishes(); yield
    for (const [name, all_, shape_, every] of [['giants', GIANTS, jellyfish(26, 16, 3.2, 9, 20), 2], ['small', SMALL, jellyfish(10, 5, 1.6, 6, 5), 1]] as const) {
      const n = all_.length, matrices = new Float32Array(16 * n), tint = new Float32Array(4 * n), lit = new Float32Array(n), mesh = this.mesh('jelly-' + name, shape_, paint.jelly, false)
      // One mesh for jellyfish near and far has no distance to sort by: before everything else one can see through, or they shine across the music player's sheet of light.
      mesh.alphaIndex = 20
      all_.forEach((d, i) => tint.set([...d.tone, d.phase], i * 4)); this.copies(mesh, matrices, { tint: [tint, 4], lit: [lit, 1] }, true)
      this.jellies.push({ mesh, all: all_, matrices, tint, lit, stroke: all_.map(d => d.phase), every }); yield
    }
    for (const [name, rounds, shape_, which] of [['mantas', MANTAS, manta(), 0], ['turtles', TURTLES, turtle(), 1]] as const) {
      const matrices = new Float32Array(16 * rounds.length), tint = new Float32Array(rounds.flatMap(r => [r.phase, 0, 0, which])), mesh = this.mesh(name, shape_, paint.swimmer, false)
      this.copies(mesh, matrices, { tint: [tint, 4] }, true); this.big.push({ mesh, rounds, matrices, tint, mantas: which === 0 })
    }
    yield
    this.motes(all.filter(g => g.kind === 'lamps' || g.kind === 'table' || g.kind === 'anemone').slice(0, 90).map(g => ({ at: [g.at[0], g.at[1] + g.size * 0.8, g.at[2]] as Vec3, size: 0.5 + g.size * 0.5, tone: g.tone })), all.filter(g => ['branch', 'brain', 'table', 'tubes', 'fan'].includes(g.kind))); yield
    this.shafts(); yield
    this.wonders = new AbyssWonders(scene, this.root, this.home, paint, this.canvas); this.wonders.tones(tones); this.wonders.sea.onVoice = (at, going, note) => this.sound.leviathan(at, going, note); yield
    this.sky = new SkyShowMesh(scene, this.root, this.home, SKY_STYLES.abyssal, this.sea.color, 24); this.bubbles = new FloaterMesh(scene, this.root, this.home, 'abyssal', BUBBLES, this.sea.color, 31); this.toys = new AbyssPlay(scene, this.root, this.home, paint); this.toys.tones12(tones); this.joinUp(); yield
    for (const { id, at: spot, yaw } of PIECES) this.stand(id, spot, yaw)
    for (const seat of SEATS) { const paint_ = paint.another('seat-' + seat.id), mesh = this.mesh('seat-' + seat.id, part('seat'), paint_, false); mesh.position.set(...seat.at); mesh.rotation.y = Math.atan2(seat.look[0] - seat.at[0], seat.look[2] - seat.at[2]); this.seats.set(seat.id, { mesh, paint: paint_, glow: 0 }) }
    for (const { paint: p } of [...this.pieces.values(), ...this.seats.values()]) { p.setVector3('home', this.home); p.setArray3('noteTones', tones); p.setFloats('notes', new Array(12).fill(0)); p.setVector4('lamp', { x: 0, y: -99, z: 0, w: 0 } as never) }
    yield
    this.built = true; this.detail(this.keeper.level)
    void fetchPieces(scene, paint, () => this.gone).then(all => { for (const [id, model] of all) this.dress(id, model); this.canvas.dataset.abyssalModels = [...all.keys()].sort().join() })
    this.canvas.dataset.abyssal = 'built'
  }
  /** Serendipity and Sabrina's booth (residentDjs.ts), lit by the pillars' notes. */
  private stage() {
    const { shape: controls, parts } = boothControls(), still = this.mesh('booth', boothStill(), this.paint.stone, false), mesh = this.mesh('booth-desk', controls, this.paint.stone, false)
    for (const m of [still, mesh]) { m.position.set(...BOOTH.at); m.rotation.y = BOOTH.yaw; m.computeWorldMatrix(true); m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true }
    this.desk = { mesh, parts }
  }
  /** What answers in sound and in the hand when something is sent up or struck. */
  private joinUp() {
    const { show } = this.sky!, { floaters } = this.bubbles!
    show.onSend = at => this.sound.whoosh(at); show.onOpen = (at, note) => this.sound.pearls(note, at)
    floaters.onHit = (at, note, hard, side) => { this.struck[note] = Math.max(this.struck[note]!, 0.5 + 0.5 * hard); this.sound.drop(note, at, hard); if (side) this.host.haptic(side as Side, 0.2 + 0.5 * hard) }
    floaters.onOpen = (at, note) => show.hang(at, note)
    this.toys!.join(this.sound, this.sea, (note, how) => { this.struck[note] = Math.max(this.struck[note]!, how) }, (from, note) => show.flare(from, note))
  }
  /** A press at nothing else, up into the open water: a light of their own goes there. */
  send(ray: Ray, side: Side | null = null): boolean {
    if (!this.built || !this.inside || !this.sky!.show.launch(this.local(ray.origin), [ray.direction.x, ray.direction.y, ray.direction.z])) return false
    if (side) this.host.haptic(side, 0.4)
    return true
  }
  private fishes() {
    const n = SCHOOLS.reduce((sum, s) => sum + s.many, 0), matrices = new Float32Array(16 * n), place = new Float32Array(4 * n), lose = (i: number) => { const s = Math.sin(i * 78.233 + 1.7) * 43758.5453; return s - Math.floor(s) }, order: [number, number][] = []
    // One of each school in turn, so that whatever number is drawn there is some of every one.
    for (let i = 0; order.length < n; i++) SCHOOLS.forEach((s, k) => { if (i < s.many) order.push([k, i]) })
    // Spread evenly along the school and through it, for its figures.
    order.forEach(([k, i], slot) => {
      const { spread } = SCHOOLS[k]!, along = (i * 0.618034 + 0.13) % 1 * 2 - 1, wide = Math.sqrt(1 - along * along * 0.86), a = lose(i * 3 + 1 + k) * TAU, r = Math.sqrt(lose(i * 3 + 2 + k)) * wide
      Matrix.Translation(k, 0, 0).copyToArray(matrices, slot * 16); place.set([Math.cos(a) * r * spread[0], Math.sin(a) * r * spread[1], along * spread[2], (i * 0.754878 + 0.37) % 1], slot * 4)
    })
    const { fish: paint } = this.paint, mesh = this.school = this.mesh('fish', fish(), paint, false); this.copies(mesh, matrices, { place: [place, 4] }); mesh.alwaysSelectAsActiveMesh = true
    paint.setArray4('middles', SCHOOLS.flatMap(s => [...s.at, s.phase])); paint.setArray4('rounds', SCHOOLS.flatMap(s => [...s.wide, s.rise, s.seconds])); paint.setArray4('looks', SCHOOLS.flatMap(s => [...s.tone, s.size]))
  }
  /** Every light that is only a glow in the water, as one mesh: lamps first, then bubbles, then the drifting ones. */
  private motes(lamps: readonly { at: Vec3; size: number; tone: Vec3 }[], corals: readonly { at: Vec3; size: number }[]) {
    const positions: number[] = [], colors: number[] = [], own: number[] = [], kinds: number[] = [], beds: number[] = [], indices: number[] = [], lose = (i: number) => { const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s) }
    const put = (at: Vec3, color: readonly number[], kind: readonly number[]) => { const first = positions.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { positions.push(...at); colors.push(...color); own.push(x, y); kinds.push(...kind) } indices.push(first, first + 1, first + 2, first, first + 2, first + 3) }
    for (const { note, at, tall } of PILLARS) put([at[0], Math.min(tall * 0.6, 3.6), at[2]], [1, 1, 1, 0.34], [1, 3.4, note, 0])
    // The note stands round the foot of its pillar as well, like light on mist.
    for (const { note, at } of PILLARS) put([at[0] * 0.94, 0.5, at[2] * 0.94], [1, 1, 1, 0.3], [1, 2.4, note, 0])
    for (const { at, tall, note } of organPipes()) { put([at[0], at[1] + tall, at[2]], [1, 1, 1, 0.34], [1, 1.5, note, 0]); for (let i = 0; i < 6; i++) put([at[0], at[1] + tall, at[2]], [0.62, 0.9, 1, 0.5], [2, 0.05 + 0.07 * lose(note * 9 + i), 15, lose(note * 13 + i * 3)]) }
    lamps.forEach(({ at, size, tone }, i) => put(at, [...tone, 0.24], [1, size * 1.3, -1, lose(i)]))
    // Somebody has the lights on, far out and far down.
    NEEDLES.forEach(([x, z, y, wide, high], n) => { for (let i = 0; i < 13; i++) { const up = lose(n * 31 + i) ** 1.5 * 0.86, a = Math.PI + (lose(n * 17 + i * 5) - 0.5) * 2.4, r = wide * (1 - up * 8 / 8.4) ** 0.72 * 1.12, warm = lose(n * 7 + i * 3) > 0.7; put([x + Math.sin(a) * r, y + up * high, z + Math.cos(a) * r], warm ? [1, 0.72, 0.4, 0.95] : [0.4, 0.95, 0.9, 0.8], [1, 0.45 + lose(n + i * 11) * 1.1, -1, lose(n * 3 + i)]) } })
    for (let i = 0; i < 9; i++) { const a = i * 2.399, r = 17 + lose(i + 70) * 18, x = Math.sin(a) * r, z = Math.cos(a) * r; for (let k = 0; k < 5; k++) put([x, ground(x, z), z], [0.62, 0.9, 1, 0.42], [2, 0.03 + 0.06 * lose(i * 5 + k), 12, lose(i * 17 + k)]) }
    // Bubbles waiting for a drum: which puff, and where in it.
    for (let i = 0; i < PUFFS * PUFF_BUBBLES; i++) { const a = i * 2.399, r = 0.2 + 0.8 * lose(i * 7 + 2); put([Math.sin(a) * r, lose(i * 5 + 1) * 0.6, Math.cos(a) * r], [0.72, 0.95, 1, 0.85], [3, 0.05 + 0.1 * lose(i * 3 + 8) ** 2, i % PUFFS, lose(i * 11 + 4)]) }
    // Each of what drifts has a coral of its own, whose pearl it is when the moon comes.
    beds.push(...new Array<number>(positions.length / 3 * 4).fill(0))
    const any = seeded(612)
    for (let i = 0; i < DETAILS[0]!.motes; i++) { const bed = corals[Math.floor(any() * corals.length)]!, k = any(); for (let c = 0; c < 4; c++) beds.push(bed.at[0], bed.at[1] + bed.size * 0.7, bed.at[2], k) }
    for (let i = 0; i < DETAILS[0]!.motes; i++) { const warm = lose(i + 0.5), tone = warm > 0.86 ? [1, 0.72, 0.86] : warm > 0.62 ? [0.72, 0.7, 1] : [0.5, 1, 0.94]; put([lose(i * 3), lose(i * 3 + 1), lose(i * 3 + 2)], [...tone, 0.75], [0, 0.022 + 0.075 * lose(i * 5) ** 4, 0, (i + 0.5) / DETAILS[0]!.motes]) }
    const mesh = new Mesh('abyss-motes', this.scene), data = new VertexData(); data.positions = positions; data.colors = colors; data.indices = indices; data.applyToMesh(mesh); mesh.setVerticesData('own', own, false, 2); mesh.setVerticesData('kind', kinds, false, 4); mesh.setVerticesData('bed', beds, false, 4)
    mesh.hasVertexAlpha = false; mesh.material = this.paint.mote; mesh.parent = this.root; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.metadata = { seenFrom: 400 }; mesh.alphaIndex = 30
  }
  private shafts() {
    const positions: number[] = [], own: number[] = [], kinds: number[] = [], indices: number[] = [], spots = [[4, 16, 44], [-13, 22, 40], [15, 6, 42], [-5, -3, 40], [22, 24, 44], [-24, 10, 42], [9, 34, 48], [-18, 34, 46], [0, -22, 38]] as const
    spots.forEach(([x, z, long], i) => { const steps = 6; for (let k = 0; k <= steps; k++) for (const e of [-1, 1]) { positions.push(x, 34, z); own.push(e, k / steps); kinds.push(long, 1.7 + (i * 0.7) % 1.6, (i + 0.5) / spots.length, (i * 0.618) % 1); if (k && e > 0) { const n = positions.length / 3 - 1; indices.push(n - 3, n - 2, n - 1, n - 2, n, n - 1) } } })
    const mesh = new Mesh('abyss-shafts', this.scene), data = new VertexData(); data.positions = positions; data.indices = indices; data.applyToMesh(mesh); mesh.setVerticesData('own', own, false, 2); mesh.setVerticesData('kind', kinds, false, 4)
    mesh.material = this.paint.shaft; mesh.parent = this.root; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.metadata = { seenFrom: 400 }; mesh.alphaIndex = 10
  }
  /** A piece where it belongs, in the plain shape that stands until its model comes. */
  private stand(id: PieceId, at: Vec3, yaw: number) {
    const root = new TransformNode('abyss-piece-' + id, this.scene), paint = this.paint.another(id), plain: Mesh[] = [], put = (which: PartId) => { const mesh = this.mesh(which, part(which), paint, false); mesh.parent = root; plain.push(mesh); return mesh }
    root.parent = this.root; root.position.set(...at); root.rotation.y = yaw
    put(id)
    let moving: Mesh | null = null
    // What the conch lies on is this world's own, whichever conch it is.
    if (id === 'conch') { plain.pop(); put('conch-shell').position.y = 1.02 }
    if (id === 'clam') { moving = put('clam-lid'); moving.position.set(0, 0.42, -0.72) }
    if (id === 'bell') { moving = put('bell-swing'); moving.position.set(0, BELL.hangs, 0) }
    if (id === 'lantern') { root.position.y += 1; this.lantern = { at: root.position.clone(), taken: false } }
    this.pieces.set(id, { id, root, paint, plain, moving, model: null, lit: 0, glow: 0 })
  }
  /** Its model has come. */
  private dress(id: PieceId, model: Standing) {
    const piece = this.pieces.get(id)!, { scale, lift } = RECIPES[id]
    model.still.parent = piece.root; model.still.scaling.setAll(scale); model.still.position.y = lift; model.still.setEnabled(false)
    model.paint.setVector3('home', this.home); model.paint.setVector4('lamp', { x: 0, y: -99, z: 0, w: 0 } as never); piece.model = model
  }
  /** What they chose in Music effects. A little of something is more than a little to look at, hence the roots. */
  private follow(settings: Pick<EffectSettings, 'particles' | 'creatures' | 'movement' | 'palette'>) {
    const { wish } = this, motes = Math.sqrt(settings.particles), creatures = Math.sqrt(settings.creatures)
    wish.pace = paceOf(settings, this.calm)
    if (wish.palette !== settings.palette) { wish.palette = settings.palette; this.palette = paletteFor(settings, ABYSS_PALETTE); this.tones(this.palette) }
    if (motes === wish.motes && creatures === wish.creatures) return
    wish.motes = motes; wish.creatures = creatures; this.detail(this.level, true)
  }
  /** Each note's colour, on everything that has a note. */
  private tones(palette: Palette) {
    if (!this.built) return
    const tones = PILLARS.flatMap(({ note }) => noteColor(note, palette, 0.55))
    for (const m of [this.paint.stone, this.paint.living, this.paint.mote, ...[...this.pieces.values(), ...this.seats.values()].map(p => p.paint)]) m.setArray3('noteTones', tones)
    this.wonders?.tones(tones); this.toys?.tones12(tones)
  }
  private detail(level: number, again = false) {
    if ((level === this.level && !again) || !this.built || level < 0) return
    this.level = level
    const d = DETAILS[level]!, most = DETAILS[0]!, { wish } = this
    this.paint.mote.setFloat('share', d.motes / most.motes * wish.motes); this.paint.shaft.setFloat('share', d.shafts / most.shafts)
    // With none of them left Babylon would draw the one that they are copies of.
    const many = (mesh: Mesh, n: number) => { mesh.setEnabled(n > 0); if (n) mesh.thinInstanceCount = n }
    many(this.school!, Math.round(d.fish * wish.creatures)); many(this.jellies[1]!.mesh, Math.round(d.small * wish.creatures)); many(this.jellies[0]!.mesh, Math.ceil(GIANTS.length * wish.creatures))
    for (const b of this.big) many(b.mesh, Math.round(b.rounds.length * wish.creatures))
    this.sky?.detail(level); if (this.bubbles) this.bubbles.floaters.many = [16, 14, 10, 7][level]!
    this.toys?.detail(level, Math.round(d.small * wish.creatures), wish.creatures)
    for (const { mesh, many } of this.rows) mesh.thinInstanceCount = Math.max(1, Math.ceil(many * d.growth))
    this.canvas.dataset.abyssalDetail = String(level)
  }

  // --- being there -------------------------------------------------------
  get isBuilt() { return this.built }
  get isInside() { return this.inside }
  prepare() { if (this.built) return; this.work ??= this.build(); if (this.work.next().done) this.work = null }
  /** On the way to it, a step a frame; where frames are long already, a share of each. */
  approach(ms: number) { const until = performance.now() + (ms > 100 ? Math.min(250, ms * 0.3) : 0); do this.prepare(); while (!this.built && performance.now() < until) }
  local(eyes: Vector3): Vec3 { return [eyes.x - this.home.x, eyes.y - this.home.y, eyes.z - this.home.z] }
  point([x, y, z]: Vec3): Vec3 { return [this.home.x + x, this.home.y + y, this.home.z + z] }
  arrival() { const { feet, look } = ARRIVAL; return { position: this.point([feet[0], feet[1] + STANDS, feet[2]]), target: this.point(look), floor: feet[1] } }
  /** Where a tap on the page's picture lands, if it is on the ground and near enough. */
  groundAt(ray: Ray): Vec3 | null {
    const from = this.local(ray.origin), way = ray.direction
    for (let far = 0.6; far < 40; far += 0.3) { const x = from[0] + way.x * far, y = from[1] + way.y * far, z = from[2] + way.z * far; if (y <= under(x, z, y + 0.2) && Math.hypot(x, z) < WATERS.radius) return this.point([x, under(x, z, y + 0.6), z]) }
    return null
  }
  /** They were put somewhere by something else: a teleport, the Places list, the gate. */
  arrived() { this.swimmer.still(); this.seated = null; this.tall = STANDS; this.resetMagic() }

  /** The page: `position` is where the camera's own keys have moved it to from `before`. */
  desktop(position: Vector3, before: Vector3, look: Vector3, keys: { up: boolean; down: boolean; fast: boolean }, seconds: number, gentle: boolean, pace = 1, jet = 0) {
    const dt = Math.min(0.1, Math.max(0.001, seconds)), dx = (position.x - before.x) / dt, dz = (position.z - before.z) / dt, dy = (position.y - before.y) / dt, long = Math.hypot(dx, dy, dz), flat = Math.hypot(look.x, look.z) || 1
    // Which way the camera's own step went, as a stick: ahead and to the right.
    const push: Push = { x: 0, y: 0, up: Math.max(Number(keys.up), jet * 1.35) - Number(keys.down) }
    if (long > 0.05) { push.x = (dx * look.z - dz * look.x) / flat / long; push.y = Math.sign(dx * look.x + dy * look.y + dz * look.z) * Math.sqrt(Math.max(0, 1 - push.x * push.x)) }
    const here = this.local(before)
    if (this.seated) { if (long > 0.05 || push.up) { this.seated = null; here[1] += STANDS - SITS; this.tall = STANDS } else { position.copyFrom(before); return } }
    position.set(...this.point(this.swimmer.step(here, this.tall, [look.x, look.y, look.z], push, { speed: (keys.fast ? HURRY : CRUISE) * (gentle ? 0.55 : 1) * pace, gentle }, dt)))
  }
  /** A headset, whose stick says -1 for ahead: it swims the way they look, and a button lifts them. Their own steps are theirs. */
  headset(head: Vector3, look: Vector3, tall: number, stick: { x: number; y: number }, up: number, speed: number, seconds: number, gentle: boolean) {
    // A resting stick is never quite at rest.
    if (Math.hypot(stick.x, stick.y) < 0.2) stick = { x: 0, y: 0 }
    head.set(...this.point(this.swimmer.step(this.local(head), tall, [look.x, look.y, look.z], { x: stick.x, y: -stick.y, up }, { speed: speed * 1.15, gentle }, seconds)))
  }

  /** What a ray points at that would answer. */
  private find(ray: Ray): Target | null {
    if (!this.built || !this.inside) return null
    const from = this.local(ray.origin), way = ray.direction; let best: Target | null = null, least = REACH
    const ball = (x: number, y: number, z: number, r: number, target: Target) => { const ox = x - from[0], oy = y - from[1], oz = z - from[2], along = ox * way.x + oy * way.y + oz * way.z, miss = Math.hypot(ox - way.x * along, oy - way.y * along, oz - way.z * along); if (along > 0 && along < least && miss < r) { least = along; best = target } }
    for (const p of PIECES) {
      if (p.id === 'chimes') { this.tubes().forEach(([x, y, z, tall], tube) => { for (let k = 0.2; k < 1; k += 0.2) ball(x, y + tall * k, z, 0.17, { what: 'piece', id: 'chimes', tube }) }); continue }
      if (p.id === 'lantern') { const at = this.lantern!.at; ball(at.x, at.y, at.z, 0.34, { what: 'piece', id: 'lantern' }); continue }
      ball(p.at[0], p.at[1] + p.tall * (p.id === 'bell' ? 0.5 : p.id === 'conch' ? 0.82 : 0.6), p.at[2], p.id === 'conch' ? 0.5 : Math.max(0.42, Math.min(0.9, p.tall * 0.55)), { what: 'piece', id: p.id })
    }
    for (const s of SEATS) ball(s.at[0], s.at[1] + 0.4, s.at[2], 0.8, { what: 'seat', id: s.id })
    return best
  }
  /** Each tube of the singing coral: its foot, and how tall it is. */
  private tubes(): [number, number, number, number, number][] { const { at, yaw } = PIECES.find(p => p.id === 'chimes')!, s = Math.sin(yaw), c = Math.cos(yaw); return chimes().map(t => [at[0] + t.at[0] * c + t.at[2] * s, at[1] + t.at[1], at[2] - t.at[0] * s + t.at[2] * c, t.tall, t.note]) }
  /** Lights up what is pointed at; null when nothing points. */
  aim(ray: Ray | null) { const atPlayer = this.player.aim(ray); this.aimed = ray && !atPlayer ? this.find(ray) : null; const free = ray && !atPlayer && !this.aimed && this.inside && this.built ? this.meets(ray) : null; this.ball = free?.ball ?? null; if (this.toys) this.toys.aimed = free?.toy ?? null; return atPlayer || !!this.aimed || !!free }
  private ball: unknown = null
  /** What else a ray comes to first: a bubble, or something to play. */
  private meets(ray: Ray) {
    const from = this.local(ray.origin), ball = this.bubbles!.floaters.find(from, [ray.direction.x, ray.direction.y, ray.direction.z]), toy = this.toys!.aim(ray, from)
    return ball && !(toy && toy.far < ball.far) ? { ball: ball.floater, toy: null } : toy ? { ball: null, toy } : null
  }
  /** A click, or a trigger. True when something answered. */
  press(ray: Ray, side: Side | null = null): boolean {
    if (this.player.press(ray)) { if (side) this.host.haptic(side, 0.35); return true }
    const target = this.find(ray)
    if (!target) {
      if (!this.built || !this.inside) return false
      const first = this.meets(ray); if (!first) return false
      if (first.ball) return this.bubbles!.floaters.poke(this.local(ray.origin), [ray.direction.x, ray.direction.y, ray.direction.z], side)
      this.toys!.press(first.toy!); if (side) this.host.haptic(side, 0.35)
      return true
    }
    if (target.what === 'seat') this.settle(target.id); else this.answer(target.id, target.tube)
    if (side) this.host.haptic(side, 0.35)
    return true
  }
  settle(id: string) {
    const seat = SEATS.find(s => s.id === id)
    if (!seat) return
    // On the page they sit; whoever wears a headset is as high over this floor as over their own.
    const { at, look } = seat, eyes: Vec3 = [at[0], at[1] + (this.worn ? STANDS : SITS), at[2]]
    this.arrived(); if (!this.worn) { this.seated = at; this.tall = SITS }
    this.host.put(this.point(eyes), this.point(look), this.home.y + at[1])
    if (id === 'steps') this.player.raise()
    this.canvas.dataset.abyssalSeat = id
  }
  private answer(id: PieceId, tube?: number) {
    const piece = this.pieces.get(id)!, spot = PIECES.find(p => p.id === id)!.at, over: Vec3 = [spot[0], spot[1] + 1, spot[2]]
    piece.lit = 1; this.canvas.dataset.abyssalPiece = id + ':' + (Number(this.canvas.dataset.abyssalPiece?.split(':')[1] ?? 0) + 1)
    if (id === 'console') this.player.raise()
    else if (id === 'chimes') { const [x, y, z, , note] = this.tubes()[tube ?? 0]!; this.struck[note] = 1; this.sound.chime(note, [x, y + 1, z]) }
    else if (id === 'bell') { this.swing.speed += 1.5 * (this.swing.speed < 0 ? -1 : 1); this.struck[2] = 1; this.sound.bell(over) }
    else if (id === 'conch') { this.struck[9] = 1; this.sound.conch(over); this.wonders?.sea.invite() }
    else if (id === 'clam') { this.clamOpen = !this.clamOpen; this.struck[4] = 0.7; this.sound.clam(over, this.clamOpen) }
    else { const l = this.lantern!; l.taken = !l.taken; this.sound.lantern([l.at.x, l.at.y, l.at.z], l.taken) }
  }
  /** Hands in the water: whatever a fingertip comes to answers once, until it has gone again. */
  touch(tips: readonly { side: Side; at: Vector3 }[], eyes: Vector3) {
    if (!this.built || !this.inside) return
    const used = this.player.touch(tips)
    for (const side of used) this.host.haptic(side, 0.35)
    const free: { side: Side; at: Vec3 }[] = [], batted = this.bubbles!.floaters.touch(tips.filter(t => !used.includes(t.side)).map(t => ({ side: t.side, at: this.local(t.at) })), Math.min(0.1, (performance.now() - this.touched) / 1000)); this.touched = performance.now()
    const played = this.toys!.touch(tips.filter(t => !used.includes(t.side) && !batted.includes(t.side)).map(t => ({ side: t.side, at: this.local(t.at) }))); for (const side of played) this.host.haptic(side as Side, 0.6)
    for (const { side, at } of tips) {
      const [x, y, z] = this.local(at); let on = '', tube = 0
      this.tubes().forEach(([a, b, c, tall], i) => { if (Math.hypot(x - a, z - c) < 0.15 && y > b && y < b + tall + 0.08) { on = 'chimes' + i; tube = i } })
      if (!on) for (const p of PIECES) { if (p.id === 'chimes' || p.id === 'console') continue; const l = this.lantern!.at, near = p.id === 'lantern' ? Math.hypot(x - l.x, y - l.y, z - l.z) < 0.2 : p.id === 'bell' ? Math.hypot(x - p.at[0], z - p.at[2]) < 0.52 && y > p.at[1] + 1.1 && y < p.at[1] + BELL.hangs : p.id === 'conch' ? Math.hypot(x - p.at[0], y - p.at[1] - 1.18, z - p.at[2]) < 0.24 : Math.hypot(x - p.at[0], z - p.at[2]) < 1 && y < p.at[1] + 1.1; if (near) on = p.id }
      if (on && on !== this.inHand[side]) { this.answer(on.startsWith('chimes') ? 'chimes' : on as PieceId, tube); this.host.haptic(side, 0.5) }
      this.inHand[side] = on
      if (!on && !used.includes(side) && !batted.includes(side) && !played.includes(side)) free.push({ side, at: [x, y, z] })
    }
    for (const side of ['left', 'right'] as const) if (!tips.some(tip => tip.side === side)) this.inHand[side] = ''
    this.makeMagic(this.magic.hands(free, this.local(eyes), this.magicTime()))
  }

  private touched = 0
  private lamp = new Vector4(0, -99, 0, 0)
  /** The height of the hall's floor for somebody who walks on it, where it is flat enough for light underfoot; null while they swim. */
  flatFloor(eyes: Vector3): number | null {
    const [x, , z] = this.local(eyes)
    return this.inside && this.swimmer.standing && Math.hypot(x, z) < FLOOR.radius - 1.5 && under(x, z, 0) < 0.1 ? this.home.y + 0.05 : null
  }
  private magicTime() { return performance.now() / 1000 }

  private resetMagic() {
    this.magic.reset(); this.fingers.reset(); this.pull = null; this.visitors = null; this.welcome = 0; this.flow.fill(0)
    this.inHand.left = this.inHand.right = ''
    delete this.canvas.dataset.abyssalGesture
    delete this.canvas.dataset.abyssalCurrent
  }

  /** Unclaimed trigger rays (or Shift-click on the page) beckon one school, not the whole sea. */
  pointSchool(ray: Ray) {
    if (!this.inside || !this.built || !this.wish.creatures || this.wish.pace === 0) return false
    const [x, y, z] = this.local(ray.origin.add(ray.direction.scale(6)))
    if (Math.hypot(x, z) >= WATERS.radius - 2) return false
    const event = this.magic.point([x, Math.max(ground(x, z) + 2, Math.min(y, 19)), z], [ray.direction.x, ray.direction.y, ray.direction.z], this.magicTime())
    if (event) this.makeMagic([event])
    return !!event
  }

  private makeMagic(events: readonly HandMagicEvent[], eyes?: Vec3) {
    if (!events.length || this.wish.pace === 0) return
    const now = this.magicTime()
    for (const event of events) {
      if (event.kind === 'fish') {
        this.pull = { school: this.nearestSchool(event.at), at: event.at, until: now + 5.5 }
      }
      if (event.kind === 'still' && eyes && this.wish.creatures) {
        const near = SMALL.slice(0, this.jellies[1]?.mesh.thinInstanceCount ?? 0)
          .map((j, id) => ({ id, distance: Vector3.DistanceSquared(new Vector3(...drift(j, this.seconds, j.phase)), new Vector3(...event.at)) }))
          .filter(j => j.distance < 16 * 16).sort((a, b) => a.distance - b.distance).slice(0, 3)
        this.visitors = { at: event.at, eyes, ids: near.map(j => j.id), until: now + 6 }
      }
      if (event.kind === 'ring') this.fingers.push(event.at, event.direction)
      this.canvas.dataset.abyssalGesture = event.kind
    }
  }

  private nearestSchool(at: Vec3): number {
    let school = 0, best = Infinity
    for (let i = 0; i < SCHOOLS.length; i++) { const d = Vector3.DistanceSquared(new Vector3(...this.schoolCenter(i)), new Vector3(...at)); if (d < best) { school = i; best = d } }
    return school
  }
  private schoolCenter(id: number): Vec3 {
    const base = roundAt(SCHOOLS[id]!, this.seconds), stage = STAGES[id]!, come = this.sea.schools[id]!.come
    return [base[0] + (stage[0] - base[0]) * come, base[1] + (stage[1] - base[1]) * come, base[2] + (stage[2] - base[2]) * come]
  }

  private waterMoves(here: Vec3, ahead: Vector3 | undefined, dt: number, covered: boolean) {
    const now = this.magicTime(), gentle = this.calm || this.wish.pace < 0.75 || this.level > 1
    if (!covered && ahead && !document.hidden) this.makeMagic(this.magic.watch(here, [ahead.x, ahead.y, ahead.z], now), here)
    this.paint.hands(this.fingers)
    const did = Object.entries(this.fingers.did).map(([what, times]) => what + ':' + times).join()
    if (did !== this.told) this.canvas.dataset.abyssalHands = this.told = did
    // A finger leads one school for as long as it points, and for a moment after.
    const { lead } = this.fingers
    if (lead && this.wish.creatures && this.wish.pace) {
      const at: Vec3 = [lead[0], Math.max(ground(lead[0], lead[2]) + 1.4, Math.min(lead[1], 19)), lead[2]]
      this.pull = { school: this.led ? this.pull?.school ?? this.nearestSchool(at) : this.nearestSchool(at), at, until: now + 1.5 }
    }
    this.led = !!lead
    const visitors = this.visitors
    if (visitors && (Vector3.DistanceSquared(new Vector3(...here), new Vector3(...visitors.eyes)) > 0.23 ** 2 || !this.wish.creatures || !this.wish.pace)) visitors.until = Math.min(visitors.until, now)
    this.welcome += ((visitors && now < visitors.until ? (gentle ? 0.45 : 0.8) : 0) - this.welcome) * ease(dt, 1.15)
    if (visitors && now >= visitors.until && this.welcome < 0.005) this.visitors = null
    const pull = this.pull
    if (pull && (now >= pull.until || !this.wish.creatures || !this.wish.pace)) this.pull = null
    for (let i = 0; i < SCHOOLS.length; i++) {
      const delta = this.pull?.school === i ? new Vector3(...this.pull.at).subtractInPlace(new Vector3(...this.schoolCenter(i))) : null
      if (delta) { const n = delta.length(), max = gentle ? 4 : 8; if (n > max) delta.scaleInPlace(max / n) }
      const j = i * 4, t = ease(dt, gentle ? 2.4 : 1.6)
      this.flow[j] = this.flow[j]! + ((delta?.x ?? 0) - this.flow[j]!) * t
      this.flow[j + 1] = this.flow[j + 1]! + ((delta?.y ?? 0) - this.flow[j + 1]!) * t
      this.flow[j + 2] = this.flow[j + 2]! + ((delta?.z ?? 0) - this.flow[j + 2]!) * t
    }
    this.paint.fish.setArray4('handCurrent', this.flow)
    const current = this.flow.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
    if (current > 0.01) this.canvas.dataset.abyssalCurrent = current.toFixed(2)
    else delete this.canvas.dataset.abyssalCurrent
  }

  /** A theatre screen hangs here, or none does (theatre.ts). */
  show(light: ShowLight) { if (this.built) { this.paint.show(light); this.sky?.light(light); this.bubbles?.light(light) } }

  /** What the engine hears now, for what floats about. */
  private heard: Resonance = SILENCE
  /** Puts this world's effects on the rack, or takes them off again. */
  listen(rack: EffectRack, on: boolean) {
    if (on) this.sea.mount(rack, settings => this.follow(settings), sound => { this.heard = sound }); else this.sea.leave()
    this.fingers.listen(rack, on)
    this.sky?.listen(rack, on)
    this.wonders?.listen(rack, on)
  }

  update(inside: boolean, eyes: Vector3 | undefined, look: Vector3 | undefined, deltaMs: number, immersive: boolean, covered = false, modernQuest = false, hz = 72) {
    if (inside !== this.inside) {
      this.inside = inside; this.root.setEnabled(inside); this.scene.setRenderingOrder(0, inside ? nearFirst : null)
      this.canvas.dataset.abyssalInside = String(inside)
      if (inside) this.arrived(); else { this.resetMagic(); if (this.lantern) this.lantern.taken = false }
      const { at, yaw } = PIECES.find(p => p.id === 'console')!
      if (inside) this.player.stand(new Vector3(...this.point(at)), Quaternion.RotationAxis(Vector3.Up(), yaw + Math.PI)); else this.player.away()
    }
    const here: Vec3 = eyes ? this.local(eyes) : [0, 0, 0]
    this.sound.update(inside ? 1 : 0, this.sea.now.music, here, look ? [look.x, look.y, look.z] : undefined)
    if (!inside || !eyes) return
    if (!this.built) { const until = performance.now() + (covered ? 250 : 12); do this.prepare(); while (!this.built && performance.now() < until); if (!this.built) return }
    const dt = Math.min(0.1, deltaMs / 1000), { paint, sea, scene } = this
    if (immersive !== this.worn) { this.worn = immersive; this.keeper = new DetailKeeper(this.begins() ?? abyssalStartingDetail(immersive, modernQuest, matchMedia('(pointer: coarse)').matches)); this.arrived() }
    if (!document.hidden && this.hold === null) this.keeper.frame(deltaMs, 1000 / (immersive && Number.isFinite(hz) && hz > 0 ? hz : immersive ? 72 : 60))
    this.detail(this.hold ?? this.keeper.level)
    // Whoever asked their device for less motion gets a sea that hardly moves, and swims in it as before.
    this.seconds += dt * this.wish.pace * (this.calm ? 0.3 : 1)
    const now = this.seconds, wide = scene.activeCamera?.getWorldMatrix()
    for (const material of [paint.stone, paint.living, paint.fish, paint.swimmer, paint.jelly, paint.mote, paint.shaft, paint.dome, ...this.lone()]) { material.setFloat('time', now % 3600); material.setVector3('eye', new Vector3(...here)) }
    if (wide) { paint.mote.setVector3('across', Vector3.TransformNormal(Vector3.RightReadOnly, wide)); paint.mote.setVector3('above', Vector3.TransformNormal(Vector3.UpReadOnly, wide)) }
    // The fish are off before the Leviathan, as before a drop.
    sea.now.startle = Math.max(sea.now.startle, this.wonders!.sea.now.flee)
    paint.hear(sea)
    const pillars: number[] = [], corals: number[] = []
    const pointed = this.toys!.aimed
    if (pointed?.kind === 'pillar' || pointed?.kind === 'pipe') this.struck[PILLARS[pointed.id]!.note] = Math.max(this.struck[PILLARS[pointed.id]!.note]!, 0.3)
    for (let n = 0; n < 12; n++) { this.struck[n]! *= Math.exp(-dt / 1.1); pillars.push(Math.min(1.4, sea.notes[n]! + this.struck[n]!)); corals.push(Math.min(1.2, sea.chord[n]! + this.struck[n]! * 0.5)) }
    this.wonders!.update(here, now, dt, pillars, immersive ? strength => { for (const side of ['left', 'right'] as const) this.host.haptic(side, strength) } : null)
    paint.stone.setFloats('notes', pillars); paint.mote.setFloats('notes', pillars); paint.living.setFloats('notes', corals)
    this.sky!.update(deltaMs, here, look ? [look.x, look.y, look.z] : [0, 0, 1], this.wish.pace * (this.calm ? 0.3 : 1))
    this.bubbles!.floaters.step(deltaMs, here, this.heard, this.wish.pace * (this.calm ? 0.3 : 1)); this.bubbles!.draw(deltaMs, here, sea.now.pillars, this.ball)
    for (const side of this.toys!.update(deltaMs, now, here, sea, this.heard, corals, this.lamp)) this.host.haptic(side as Side, 0.12)
    this.player.update(eyes, performance.now()); this.saying(performance.now(), immersive)
    this.waterMoves(here, look, dt, covered)
    this.swim(now, dt); this.work_(here, look, dt, pillars)
    this.gate.update(now, here)
    this.canvas.dataset.abyssalAt = here.map(v => v.toFixed(1)).join(','); this.canvas.dataset.abyssalStanding = String(this.swimmer.standing)
    if (this.level >= 0 && Math.floor(now) % 3 === 0) this.canvas.dataset.abyssalBroken = paint.broken() || this.sky!.broken() || this.bubbles!.broken()
  }
  private said = 0
  /** For the browser smoke and support: whether the console's sheet of light is open, what runs, and where its keys fall on the page. */
  private saying(now: number, immersive: boolean) {
    if (now - this.said < 250) return
    this.said = now
    const keys = immersive ? {} : this.player.points(this.canvas), { available, running } = this.host.music.desk.now()
    const { went, blooms } = this.sky!.show, eyes = this.sky!.eyes
    this.canvas.dataset.abyssalSky = JSON.stringify({ sent: went.sent ?? 0, hung: blooms.filter(b => b.kept && b.age < b.life).length, hits: this.bubbles!.floaters.hits, played: this.toys!.play.went, toys: this.toys!.places(eyes), ball: this.bubbles!.floaters.shown.filter(f => f.there > 0.9 && !f.flies).map(f => f.at.map((v, i) => Math.round((v - eyes[i]!) * 100) / 100)).sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0] ?? null })
    this.canvas.dataset.abyssalPlayer = JSON.stringify({ open: Object.keys(immersive ? this.player.places() : keys).length > 0, available, running, view: this.host.music.desk.view?.shelf ?? null, keys })
  }
  /** Everybody gives way to the Leviathan. */
  private past(at: Vec3): Vec3 { const [x, y, z] = this.wonders!.aside(at); return [at[0] + x, at[1] + y, at[2] + z] }
  private swim(now: number, dt: number) {
    const heard = this.sea.now, m = new Matrix(), q = new Quaternion(), size = new Vector3(), at = new Vector3()
    for (const j of this.jellies) {
      j.all.forEach((d, i) => {
        // Each at its own pace; with a beat to go by they come into time with it, the giants at half of it.
        j.stroke[i] = keepTime(j.stroke[i]!, d.seconds, heard.beats + (i % 3) * 0.02 * j.every, j.every, heard.sure, dt, this.wish.pace * (this.calm ? 0.4 : 1))
        const s = ((j.stroke[i]! % 1) + 1) % 1, base = this.past(drift(d, now, s)), guests = this.visitors
        at.set(...base)
        if (j.every === 1 && guests?.ids.includes(i) && this.welcome > 0.005) {
          const shift = guests.ids.indexOf(i) - 1
          const to = new Vector3(guests.at[0] + shift * 0.65, Math.max(ground(guests.at[0], guests.at[2]) + 0.9, guests.at[1] + 0.45 + Math.abs(shift) * 0.23), guests.at[2] + shift * 0.23)
          Vector3.LerpToRef(at, to, this.welcome * (1 - Math.min(1, heard.startle)), at)
        }
        Quaternion.RotationYawPitchRollToRef(d.phase * 6 + now * 0.03, 0.14 * Math.sin(now * 0.13 + i), 0.14 * Math.cos(now * 0.11 + i * 2), q); Matrix.ComposeToRef(size.setAll(d.size), q, at, m); m.copyToArray(j.matrices, i * 16)
        j.tint[i * 4 + 3] = s; j.lit[i] = 0.72 - 0.2 * heard.awake + 0.12 * Math.sin(now * 0.4 + i) + heard.beat * 1.35 + this.struck[d.note]! * 0.45 + this.toys!.play.jellies[(j.every === 1 ? GIANTS.length : 0) + i]! * 1.3
      })
      for (const name of ['matrix', 'tint', 'lit']) j.mesh.thinInstanceBufferUpdated(name)
    }
    for (const b of this.big) {
      if (b.mantas) {
        const { mantas } = heard
        b.rounds.forEach((r, i) => {
          const turn = this.strokes[i] = keepTime(this.strokes[i]!, 5.5, heard.beats + i * 0.25, 4, mantas.sure, dt, this.wish.pace * (this.calm ? 0.4 : 1))
          // The edge lights up as the wings come down.
          b.tint[i * 4] = turn % 1; b.tint[i * 4 + 1] = mantas.power * (0.25 + 0.75 * Math.max(0, Math.cos(turn * TAU)) ** 2); b.tint[i * 4 + 2] = mantas.power
        })
        b.mesh.thinInstanceBufferUpdated('tint')
      }
      b.rounds.forEach((r, i) => { const { at: p, yaw, pitch, roll } = b.mantas ? loopAt(poseAt(r, now), Math.max(this.sea.looping(i), this.toys!.play.looping(i)), r.size) : poseAt(r, now); Quaternion.RotationYawPitchRollToRef(yaw, pitch, roll, q); Matrix.ComposeToRef(size.setAll(r.size), q, at.set(...this.past(p)), m); m.copyToArray(b.matrices, i * 16) })
      b.mesh.thinInstanceBufferUpdated('matrix')
    }
  }
  /** The materials of the pieces and the seats, each its own. */
  private lone(): ShaderMaterial[] { return [...[...this.pieces.values()].flatMap(p => p.model ? [p.paint, p.model.paint] : [p.paint]), ...[...this.seats.values()].map(s => s.paint)] }
  private work_(here: Vec3, look: Vector3 | undefined, dt: number, notes: readonly number[]) {
    const { aimed, paint } = this
    for (const [id, p] of this.pieces) { const on = aimed?.what === 'piece' && aimed.id === id; p.lit *= Math.exp(-dt / 0.6); p.glow += ((on ? 0.45 : 0) - p.glow) * ease(dt, 0.12); p.paint.setFloat('open', p.glow + p.lit * 0.6 + (id === 'clam' ? this.clam * 0.5 : 0) + (id === 'console' ? 0.12 : 0)); p.paint.setFloats('notes', notes as number[]); this.model(p, here, notes) }
    for (const [id, s] of this.seats) { s.glow += ((aimed?.what === 'seat' && aimed.id === id ? 0.7 : 0) - s.glow) * ease(dt, 0.12); s.paint.setFloat('open', s.glow) }
    this.clam += ((this.clamOpen ? 1 : 0) - this.clam) * ease(dt, 0.5); this.pieces.get('clam')!.moving!.rotation.x = -0.16 - this.clam * 0.95
    const s = this.swing; s.speed += (-s.angle * 9 - s.speed * 0.5) * dt; s.angle += s.speed * dt; this.pieces.get('bell')!.moving!.rotation.x = s.angle
    const lid = this.pieces.get('clam')!.model?.moving.get('shell-upper'), bell = this.pieces.get('bell')!.model?.moving
    // Never quite shut: the light gets out.
    if (lid) lid.rotation.x = CLAM.shut * 0.84 * (1 - this.clam)
    // The clapper hangs back, and comes after.
    if (bell) { bell.get('bell')!.rotation.x = s.angle; bell.get('clapper')!.rotation.x = s.angle * 0.55 - s.speed * 0.06 }
    // The lantern hangs where it was left, or swims along at somebody's side.
    const l = this.lantern!, node = this.pieces.get('lantern')!.root, now = this.seconds
    if (l.taken && look) { const flat = Math.hypot(look.x, look.z) || 1, x = look.x / flat, z = look.z / flat; l.at.addInPlace(new Vector3(here[0] + x * 1.05 + z * 0.62, here[1] - 0.34, here[2] + z * 1.05 - x * 0.62).subtractInPlace(l.at).scaleInPlace(ease(dt, 0.45))) }
    node.position.set(l.at.x, l.at.y + Math.sin(now * 0.9) * 0.05, l.at.z); node.rotation.z = Math.sin(now * 0.7) * 0.08
    const lamp = this.lamp.set(node.position.x, node.position.y, node.position.z, 0.95 + 0.08 * Math.sin(now * 2.3) + this.pieces.get('lantern')!.lit * 0.6)
    for (const m of [paint.stone, paint.living, ...this.lone()]) m.setVector4('lamp', lamp)
  }
  /** The console's crystals: brighter while one is pressed, the middle one while music runs, and the ring round the cover with the beat. */
  private lit(slot: number) { const { running, down } = this.knobs, does = (['previous', 'toggle', 'next'] as const)[slot]; return does ? (down === does ? 0.8 : 0) + (does === 'toggle' && running ? 0.25 : 0) : slot === 3 && running ? 0.15 + this.sea.now.beat * 0.4 : 0 }
  /** The model or the plain shape, by how near somebody is; and what of the model glows. */
  private model(p: Stood, here: Vec3, notes: readonly number[]) {
    if (!p.model) return
    const { still, paint, rest, notes: own } = p.model, { x, y, z } = p.root.position, near = Math.hypot(here[0] - x, here[1] - y, here[2] - z) < CLOSE
    if (still.isEnabled(false) !== near) { still.setEnabled(near); for (const mesh of p.plain) mesh.setEnabled(!near) }
    if (!near) return
    paint.setFloat('open', p.glow)
    paint.setFloats('lits', rest.map((r, i) => r * (0.88 + 0.12 * Math.sin(this.seconds * 0.7 + i * 1.7)) + (own[i]! >= 0 ? (notes[own[i]!] ?? 0) * 0.55 : 0) + (r > 0 && p.id !== 'chimes' ? p.lit * 0.35 : 0) + (p.id === 'clam' ? this.clam * 0.3 : 0) + (p.id === 'console' ? this.lit(i) : 0)))
  }
  dispose() { this.gone = true; this.player.dispose(); for (const p of this.pieces.values()) p.model?.picture.dispose(); this.sound.dispose(); this.gate.dispose(); this.wonders?.dispose(); this.sky?.dispose(); this.bubbles?.dispose(); if (this.paint) this.paint.dispose(); this.root.dispose() }
}
