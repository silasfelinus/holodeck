// Nuclear Sunset, stood up (Conductor resonance-worlds t-033; owner design 2026-12-28: "It should
// exist both as an independent soundscape and a connected area of slime city"). What stands where,
// what the music does and how everybody dances are packages/sunset's; this draws it, eases it to
// what a headset can carry, and gives it to the hands, the mouse and the music. Local only:
// nothing here is sent to a room.
import { Matrix, Mesh, MeshBuilder, Quaternion, Ray, TransformNode, Vector3, VertexData } from '@babylonjs/core'
import type { Scene, ShaderMaterial } from '@babylonjs/core'
import { DetailKeeper, abyssalStartingDetail } from '../../../packages/abyssal/detail.ts'
import { noteColor } from '../../../packages/resonance/color.ts'
import type { Palette } from '../../../packages/resonance/color.ts'
import type { EffectFrame, EffectRack } from '../../../packages/resonance/effects.ts'
import { SILENCE } from '../../../packages/resonance/engine.ts'
import type { Resonance } from '../../../packages/resonance/engine.ts'
import type { FloaterStyle } from '../../../packages/resonance/floaters.ts'
import { paceOf, paletteFor } from '../../../packages/resonance/profiles.ts'
import type { EffectSettings, PresetId } from '../../../packages/resonance/profiles.ts'
import { SKY_STYLES } from '../../../packages/resonance/skyStyles.ts'
import { seeded } from '../../../packages/space-couch/sculpt.ts'
import { boothControls, boothStill } from '../../../packages/sunset/booth.ts'
import { SUNSET_PALETTE } from '../../../packages/sunset/effects.ts'
import { BREAKERS, BURSTS, BeachHearing, SPRAY } from '../../../packages/sunset/hearing.ts'
import { ISOTOPES, mixLight } from '../../../packages/sunset/isotopes.ts'
import { SunsetPhases } from '../../../packages/sunset/phases.ts'
import { LastSong } from '../../../packages/sunset/journey.ts'
import type { IsotopeId, Light } from '../../../packages/sunset/isotopes.ts'
import { LIT } from '../../../packages/sunset/kit.ts'
import type { Kitted } from '../../../packages/sunset/kit.ts'
import { ANEMONES, BALLS, BEACH, BEACH_TEAR, BINGO, BOOTH, CABANA, CABANAS, CASTLE, CLIFF, DRAIN, FIRE, GRILL, MONSTERS, RADIO, RESORT_CONSOLE, ROCKS, SEATS, TELEVISIONS, TOWER, WALK, WAGON, boothPoint, ground, resortControlsAt } from '../../../packages/sunset/plan.ts'
import type { Vec3 } from '../../../packages/sunset/plan.ts'
import { loadTsunamona } from './tsunamonaModel.ts'
import { readPrivateTsunamona } from './sunsetAssetGrant'
import type { SunsetAssetGrant } from './sunsetAssetGrant'
import { KaijuStation } from './kaijuStation'
import { loadCrabigail, readCrabigail } from './crabigailModel'
import type { CrabigailGrant } from './crabigailModel'
import type { KaijuPose } from '../../../packages/sunset/kaiju.ts'
import { Cast, PERFORMERS, PLACES, PUPPETS } from '../../../packages/sunset/dance.ts'
import type { Performer } from '../../../packages/sunset/dance.ts'
import { BeachPlay, SEA_MONSTERS, aimAt } from '../../../packages/sunset/play.ts'
import type { BeachBody, BeachEvent } from '../../../packages/sunset/play.ts'
import { CRABIGAIL } from '../../../packages/sunset/puppets.ts'
import * as shapes from '../../../packages/sunset/shapes.ts'
import { GARDEN, RESORT_POSTS, atomicRuins, bloom, gardenCrystals, resort } from '../../../packages/sunset/waterfront.ts'
import { ARCH, CALLS, LAST_SONG, OUT, POST, RULES, signposts } from '../../../packages/sunset/signs.ts'
import { BeachWonders } from '../../../packages/sunset/wonders.ts'
import type { BeachWonderId } from '../../../packages/sunset/wonders.ts'
import { FloaterMesh } from './floaterMesh'
import type { MusicDesk } from './musicDesk'
import type { BoothDesk } from './residentDjs'
import { rareCalendar } from './rareCalendar'
import { SkyShowMesh } from './skyShow'
import { BOARDS, BeachSigns } from './sunsetSigns'
import type { Board } from './sunsetSigns'
import { BeachSound } from './sunsetSound'
import { BeachTv } from './sunsetTv'
import { SunsetGate } from './sunsetGate'
import { BeachPaint } from './sunsetShaders'
import type { ShowLight } from './theatreLight'
import { WorldPlayer } from './worldPlayer'
import type { Pictures } from './worldPlayer'
import type { PlayerBody } from './worldPlayerBody'

const STANDS = 1.65, SITS = 1.12
type Side = 'left' | 'right'
/** The player's face on the front of the radio, and its three knobs. */
const SET: PlayerBody = {
  face: { width: 1.16, at: [0, 1.56, -.32], opens: 3.5, lean: -.05, look: {
    ground: ['#123a4a', '#3b1546'], rim: '#ffc83d', corner: 22, title: '#fff1cf', text: '#ffe3c0', soft: '#8fe0d2', key: '#0f6d78', off: '#143040', lit: '#ff5a7d',
    mark: '#fff1cf', litMark: '#2a0f1c', bar: '#ff7a2e', barBack: '#1c4452', font: 'system-ui, sans-serif', titleFont: '"Trebuchet MS", system-ui, sans-serif',
  } },
  knobs: (['previous', 'toggle', 'next'] as const).map((does, i) => ({ does, at: [(i - 1) * .34, 1.02, -.36], radius: .12 })),
}
const LOUNGE_SET: PlayerBody = {
  face: { ...SET.face, width: 1.16, at: [0, 1.14, -0.25], opens: 4.6, lean: 0, look: {
    ...SET.face.look, ground: ['#112d36', '#28213c'], rim: '#ffd891', lit: '#65e9c0', litMark: '#132933', bar: '#65e9c0',
  } },
}
const DETAILS = [{ motes: 1 }, { motes: 0.7 }, { motes: 0.45 }, { motes: 0.25 }] as const
/** Beach balls, at the height of a hand. */
const BALLOONS: FloaterStyle = { look: 'beachball', many: 14, size: [0.20, 0.34], middle: BALLS.middle, ring: BALLS.ring, high: [0.7, 2.1], glides: 1.5, lifts: 0.55, ground }

/** Where frames come slowly, those out at sea are worked out every other one. */
const NEAR_ONES: ReadonlySet<Performer> = new Set(PERFORMERS.filter(id => !(id in MONSTERS)))

export type BeachHost = {
  desk: MusicDesk; pictures: Pictures
  /** Back through the drain, to Slime City. */
  leave(): void
  use(id: PresetId): void; preset(): PresetId | null
  haptic(side: Side, strength: number): void
  put(eyes: Vec3, look: Vec3, floor?: number): void
  rise(high: number): void
  /** In a headset, down from the tower: the floor under them is the sand again. */
  down?(by: number): void
  /** A film or a music video that plays: what the televisions show. */
  film?(): CanvasImageSource | null
}

export class SunsetBeach {
  /** Where teleports and taps land: never drawn, the sand over it is. */
  readonly floor: Mesh
  private readonly radio: WorldPlayer
  private lounge?: WorldPlayer
  /** The nearby control face; both surfaces share the same MusicDesk and media player. */
  get player() { return this.lounge?.standing ? this.lounge : this.radio }
  readonly heard = new BeachHearing()
  readonly sound = new BeachSound()
  readonly play = new BeachPlay()
  readonly wonders = new BeachWonders(undefined, rareCalendar)
  tv: BeachTv | null = null
  private gate: SunsetGate | null = null
  private signs: BeachSigns | null = null
  private body: BeachBody | null = null
  private seated: { at: Vec3; up: number } | null = null
  private readonly inHand: Record<Side, string> = { left: '', right: '' }
  private touched = 0
  private hover: unknown = null
  private fireworks: { left: number; next: number } = { left: 0, next: 0 }
  desk: BoothDesk | null = null
  private readonly root: TransformNode
  private readonly home = new Vector3(...BEACH.origin)
  private paint!: BeachPaint
  private work: Generator<void> | null = null
  private built = false
  private inside = false
  private worn = false
  private seconds = 0
  private level = -1
  private keeper = new DetailKeeper()
  hold: number | null = null
  begins: () => number | undefined = () => undefined
  private readonly calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  private wish = { motes: 1, creatures: 1, pace: 1, palette: '' }
  private palette: Palette = SUNSET_PALETTE
  /** What the sunset burns like: from one isotope to another, and how far over it is. */
  private burns: { from: Light; to: IsotopeId; over: number } = { from: ISOTOPES.fission, to: 'fission', over: 1 }
  private phases = new SunsetPhases()
  private phaseUpdate = 0
  private readonly lastSong = new LastSong()
  /** Everybody who dances: one mesh and one paint each, its bones worked out in packages/sunset/dance.ts. */
  private readonly cast = new Cast()
  private tsunamona: { model: NonNullable<Awaited<ReturnType<typeof loadTsunamona>>>; mount: TransformNode; fallback: Mesh } | null = null
  private tsunamonaLoading = false

  private tsunamonaGrantEpoch = 0
  /** Invoke on an authorized catalog selection, and again with null on session/room loss. */
  async selectPrivateTsunamona(grant: SunsetAssetGrant | null, fetcher: typeof fetch = fetch): Promise<boolean> {
    const epoch = ++this.tsunamonaGrantEpoch
    if (this.tsunamona) {
      const { model, mount, fallback } = this.tsunamona
      this.tsunamona = null
      model.dispose()
      mount.dispose()
      fallback.setEnabled(true)
    }
    if (!grant || this.root.isDisposed()) return false
    const bytes = await readPrivateTsunamona(grant, fetcher)
    if (!bytes || epoch !== this.tsunamonaGrantEpoch) return false
    return this.installTsunamona(bytes, () => epoch === this.tsunamonaGrantEpoch)
  }

  /** The caller must already be authorized to read the asset. No public fallback URL. */
  private async installTsunamona(bytes: Uint8Array, current: () => boolean): Promise<boolean> {
    const actor = this.actors.find(a => a.id === 'tsunamona')
    if (!actor || this.tsunamona || this.tsunamonaLoading || this.root.isDisposed()) return false
    const mount = new TransformNode('sunset-tsunamona-rig-mount', this.scene)
    const { at, yaw } = PLACES.tsunamona
    mount.parent = this.root
    mount.position.set(...at)
    mount.rotation.y = yaw
    mount.scaling.setAll(5.8)
    this.tsunamonaLoading = true
    try {
      const model = await loadTsunamona(bytes, mount)
      if (!model || !current()) { model?.dispose(); mount.dispose(); return false }
      this.tsunamona = { model, mount, fallback: actor.mesh }
      actor.mesh.setEnabled(false)
      return true
    } catch {
      mount.dispose()
      return false
    } finally { this.tsunamonaLoading = false }
  }

  private readonly kaiju: KaijuStation
  private crabigailEpoch = 0
  private crabigailRig: { model: NonNullable<Awaited<ReturnType<typeof loadCrabigail>>>; mount: TransformNode; fallback: Mesh } | null = null
  /** Use only a current catalog grant, and call with null when that grant is lost. */
  async selectPrivateCrabigail(grant: CrabigailGrant | null, fetcher: typeof fetch = fetch) {
    const epoch = ++this.crabigailEpoch
    const previous = this.crabigailRig
    this.crabigailRig = null
    if (previous) {
      previous.model.dispose()
      previous.mount.dispose()
      previous.fallback.setEnabled(true)
    }
    if (!grant || this.root.isDisposed()) return false
    const fallback = this.actors.find(actor => actor.id === 'crabigail')?.mesh
    if (!fallback) return false
    const bytes = await readCrabigail(grant, fetcher)
    if (!bytes || epoch !== this.crabigailEpoch || this.root.isDisposed()) return false
    const mount = new TransformNode('sunset-crabigail-rig', this.scene)
    mount.parent = this.root
    mount.position.set(...PLACES.crabigail.at)
    mount.rotation.y = PLACES.crabigail.yaw
    mount.scaling.setAll(12)
    mount.setEnabled(false)
    try {
      const model = await loadCrabigail(bytes, mount)
      if (!model || epoch !== this.crabigailEpoch || this.root.isDisposed()) {
        model?.dispose()
        mount.dispose()
        return false
      }
      this.crabigailRig = { model, mount, fallback }
      return true
    } catch { mount.dispose(); return false }
  }
  private readonly actors: { id: Performer; mesh: Mesh; paint: ShaderMaterial }[] = []
  private towers!: { mesh: Mesh; matrices: Float32Array }
  sky: SkyShowMesh | null = null
  balls: FloaterMesh | null = null
  private sound_: Pick<Resonance, 'harmony' | 'active' | 'hitLow'> = SILENCE

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly host: BeachHost) {
    this.root = new TransformNode('nuclear-sunset', scene); this.root.position.copyFrom(this.home)
    { const at: number[] = [], faces: number[] = []; for (const [x0, x1, z0, z1] of [[WALK.south, WALK.north, WALK.east, WALK.west], [-DRAIN.half + 0.2, DRAIN.half - 0.2, BEACH_TEAR.at[2] - 1.6, WALK.east]] as const) { const n = at.length / 3; at.push(x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1); faces.push(n, n + 2, n + 1, n, n + 3, n + 2) } const data = new VertexData(); data.positions = at; data.indices = faces; data.normals = at.map((_, i) => i % 3 === 1 ? 1 : 0); this.floor = new Mesh('sunset-path-floor', scene); data.applyToMesh(this.floor) }
    this.floor.parent = this.root; this.floor.visibility = 0; this.floor.checkCollisions = true
    this.kaiju = new KaijuStation(canvas)
    this.radio = new WorldPlayer(scene, host.desk, host.pictures, SET, 'sunset-radio')
    this.wonders.onVoice = (id, part) => this.sound.wonder(id, part)
    this.root.setEnabled(false)
    canvas.dataset.sunset = 'ready'
  }

  // --- making it ---------------------------------------------------------
  private mesh(name: string, s: Kitted, material: ShaderMaterial, still = true): Mesh {
    const mesh = new Mesh('sunset-' + name, this.scene), data = new VertexData()
    data.positions = s.positions; data.normals = s.normals; data.colors = s.colors; data.indices = s.indices; data.applyToMesh(mesh); mesh.setVerticesData('own', s.own, false, 2); mesh.setVerticesData('more', s.more, false, 2)
    mesh.hasVertexAlpha = false; mesh.material = material; mesh.parent = this.root; mesh.isPickable = false; mesh.metadata = { seenFrom: 900 }
    if (still) { mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true }
    return mesh
  }
  private copies(name: string, shape: Kitted, list: readonly { at: Vec3; yaw: number; size: number | Vec3; tone?: Vec3; note: number }[], material: ShaderMaterial, moves = false) {
    const mesh = this.mesh(name, shape, material, false), matrices = new Float32Array(16 * list.length), tint = new Float32Array(4 * list.length), q = new Quaternion(), m = new Matrix()
    list.forEach((g, i) => { const [u, v, w] = typeof g.size === 'number' ? [g.size, g.size, g.size] : g.size; Quaternion.RotationAxisToRef(Vector3.UpReadOnly, g.yaw, q); Matrix.ComposeToRef(new Vector3(u, v, w), q, new Vector3(...g.at), m); m.copyToArray(matrices, i * 16); tint.set([...(g.tone ?? [1, 1, 1]), g.note], i * 4) })
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, !moves); mesh.thinInstanceSetBuffer('tint', tint, 4, !moves); mesh.thinInstanceRefreshBoundingInfo(true); if (moves) mesh.alwaysSelectAsActiveMesh = true
    return { mesh, matrices, tint }
  }
  private *build(): Generator<void> {
    const { scene } = this, paint = this.paint = new BeachPaint(scene, this.home)
    this.tones(this.palette, true); paint.light(ISOTOPES.fission); yield
    const dome = MeshBuilder.CreateSphere('sunset-sky', { diameter: 760, segments: 12 }, scene)
    dome.material = paint.dome; dome.parent = this.root; dome.isPickable = false; dome.infiniteDistance = true; dome.metadata = { seenFrom: 900, after: 9e6 }; dome.alwaysSelectAsActiveMesh = true
    this.mesh('sand', shapes.sand(), paint.sand).metadata = { seenFrom: 900, after: 5e6 }; yield
    { const shade = this.mesh('shadows', shapes.shadows(), paint.shade); shade.alphaIndex = 1 }
    const sea = this.mesh('sea', shapes.sea(), paint.sea); sea.metadata = { seenFrom: 900, after: 6e6 }; sea.alwaysSelectAsActiveMesh = true; yield
    this.mesh('cliff', shapes.cliff(), paint.solid); yield
    this.mesh('rocks', shapes.rocks(), paint.solid); yield
    this.mesh('far', shapes.far(), paint.solid); this.mesh('grill', shapes.grill(), paint.solid); yield
    this.mesh('things', shapes.things(), paint.solid); yield
    this.copies('mutant-blooms', bloom(), GARDEN, paint.garden); this.mesh('garden-crystals', gardenCrystals(), paint.solid); yield
    this.mesh('last-resort', resort(), paint.solid); this.mesh('atomic-ruins', atomicRuins(), paint.monument); yield
    this.mesh('boards', shapes.boards(), paint.solid); this.mesh('wagon', shapes.wagon(), paint.solid); this.mesh('televisions', shapes.televisions(), paint.solid); yield
    this.kaiju.hang(scene, this.root); this.stage(); this.mesh('signposts', signposts(), paint.solid); this.signs = new BeachSigns(scene, this.root); yield
    this.tv = new BeachTv(scene); this.tv.channels.forEach((t, i) => paint.tubes.setTexture('channel' + 'ABC'[i], t)); this.mesh('tubes', shapes.tubes(), paint.tubes); yield
    this.copies('anemones', shapes.anemone(), ANEMONES.map(a => ({ at: a.at, yaw: a.note, size: a.size, note: a.note })), paint.opening)
    this.towers = this.copies('castle', shapes.castleTower(), CASTLE.towers.map(t => ({ at: [CASTLE.at[0] + t.at[0], 0, CASTLE.at[2] + t.at[2]] as Vec3, yaw: t.note, size: 1, note: t.note })), paint.solid, true); yield
    for (const id of PERFORMERS) { const { at, yaw, size, dots } = PLACES[id], skin = paint.dancer(id, dots, id === 'changing' || id === 'guitarist' ? 0.5 : 1), mesh = this.mesh(id, PUPPETS[id]().shape, skin, false); mesh.position.set(...at); mesh.rotation.y = yaw; mesh.scaling.setAll(size); mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); mesh.alwaysSelectAsActiveMesh = true; this.actors.push({ id, mesh, paint: skin }); yield }
    this.sky = new SkyShowMesh(scene, this.root, this.home, SKY_STYLES.sunset, this.heard.color, 24); this.balls = new FloaterMesh(scene, this.root, this.home, 'sunset', BALLOONS, this.heard.color, 34); yield
    this.gate = new SunsetGate(scene, 1, BEACH_TEAR, this.root, 1.86)
    this.joinUp(); this.motes(); yield
    this.walls()
    this.built = true; this.detail(this.keeper.level, true)
    this.canvas.dataset.sunset = 'built'
  }
  /** What answers when something is sent up into this sky, or a ball is batted. */
  private joinUp() {
    const { show } = this.sky!, { floaters } = this.balls!, ring = (note: number, much: number) => { this.heard.touched[note] = Math.max(this.heard.touched[note]!, much) }
    show.onSend = at => this.sound.whoosh(at); show.onOpen = (at, note) => { this.sound.bloom(note, at); ring(note, 0.9) }
    floaters.onHit = (at, note, hard, side) => { ring(note, 0.4 + 0.4 * hard); this.sound.bounce(note, at, hard); this.heard.puff(at, noteColor(note, this.palette, 0.6), 0.35); if (side) this.host.haptic(side as Side, 0.2 + 0.5 * hard) }
    floaters.onOpen = (at, note) => show.hang(at, note)
  }
  /** Serendipity and Sabrina's desk among The Half-Lifes (residentDjs.ts). */
  private stage() {
    const { shape: controls, parts } = boothControls(), still = this.mesh('booth', boothStill(), this.paint.solid, false), mesh = this.mesh('booth-desk', controls, this.paint.solid, false)
    for (const m of [still, mesh]) { m.position.set(...BOOTH.at); m.rotation.y = BOOTH.yaw; m.computeWorldMatrix(true); m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true }
    this.desk = { mesh, parts }
  }
  /** What nobody walks through. */
  private walls() {
    const wall = (name: string, [x, , z]: Vec3, radius: number) => { const mesh = MeshBuilder.CreateCylinder('sunset-wall-' + name, { diameter: radius * 2, height: 3, tessellation: 10 }, this.scene); mesh.parent = this.root; mesh.position.set(x, 1.5, z); mesh.visibility = 0; mesh.isPickable = false; mesh.checkCollisions = true }
    wall('radio', RADIO.at, 1.0); wall('castle', CASTLE.at, 1.3); wall('fire', FIRE, 0.8); wall('wagon', WAGON.at, 1.6); wall('rules', RULES.at, 0.6); wall('presets', POST.at, 0.35); wall('caller', BINGO.caller, 0.7)
    for (const s of [-1, 1]) wall('arch-' + s, [s * ARCH.half, 0, ARCH.z], 0.25)
    for (const [i, x] of [-1.7, -0.55, 0.55, 1.7].entries()) wall('booth-' + i, boothPoint([x, 0, 0.1]), 0.85)
    TELEVISIONS.forEach((t, i) => wall('television-' + i, t.at, 0.42 * t.size))
    ROCKS.forEach((r, i) => wall('rock-' + i, r.at, Math.max(r.size[0], r.size[2]) * 0.86))
    GARDEN.forEach((g, i) => wall('mutant-bloom-' + i, g.at, 0.33)); RESORT_POSTS.forEach((at, i) => wall('resort-post-' + i, at, 0.12)); wall('resort-console', RESORT_CONSOLE.at, 0.32)
    for (const c of CABANAS) wall(c.id, [c.at[0], 0, c.at[2] - CABANA.deep / 2 - 0.2], 0.8)
    for (const x of [-1, 1]) for (const z of [-1, 1]) wall('tower-' + x + z, [TOWER.at[0] + x * TOWER.half, 0, TOWER.at[2] + z * TOWER.half], 0.2)
  }
  /** Every small light and everything that is only air, as one mesh. */
  private motes() {
    const positions: number[] = [], colors: number[] = [], own: number[] = [], kinds: number[] = [], indices: number[] = [], any = seeded(94)
    const put = (at: Vec3, color: readonly number[], kind: readonly number[]) => { const first = positions.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { positions.push(...at); colors.push(...color); own.push(x, y); kinds.push(...kind) } indices.push(first, first + 1, first + 2, first, first + 2, first + 3) }
    for (const [i, c] of CABANAS.entries()) put([c.at[0], CABANA.peak + 0.12, c.at[2] - CABANA.deep / 2], [[1, 0.5, 0.2, 0.5], [0.3, 0.6, 1, 0.5], [0.5, 1, 0.3, 0.5], [1, 0.2, 0.2, 0.5], [1, 0.3, 0.6, 0.5]][i]!, [1, 0.8, LIT.cabana + i, 0])
    put([TOWER.at[0], TOWER.high + 3.07, TOWER.at[2]], [1, 0.55, 0.2, 0.7], [1, 1.3, LIT.beacon, 0]); put([RADIO.at[0] + 1.95, 4.45, RADIO.at[2] - 0.1], [1, 0.3, 0.5, 0.8], [1, 0.7, LIT.beacon, 0])
    { const s = Math.sin(GRILL.yaw), c = Math.cos(GRILL.yaw); for (let i = 0; i < 3; i++) put([GRILL.at[0] + 4.6 * c + 1.7 * s, GRILL.at[1] + 7.4, GRILL.at[2] - 4.6 * s + 1.7 * c], [1, 0.35, 0.55, 0.22], [1, 3 + i * 2, LIT.neon, 0]) }
    for (let i = 0; i < 9; i++) { const [x, z, high] = CLIFF[Math.min(CLIFF.length - 1, 3 + i)]!; put([x, high + 4.3, z - 3.4], [0.6, 1, 0.8, 0.4], [1, 1.6, (i * 7) % 12, 0]) }
    put([FIRE[0], 0.6, FIRE[2]], [1, 0.5, 0.2, 0.42], [1, 2.6, LIT.fire, 0])
    for (let i = 0; i < 46; i++) put([0, 0, 0], [1, 1, 1, 0.34], [2, 0.42 + 0.2 * any(), 0, (i + 0.5) / 46]); for (let i = 0; i < 26; i++) put([0, 0, 0], [1, 0.6, 0.25, 0.9], [3, 0.028, 0, any()])
    for (let i = 0; i < SPRAY; i++) put([any() - 0.5, 0, 0], [1, 1, 1, 0.8], [4, 0.10 + 0.14 * any(), i % BREAKERS, any()])
    for (let i = 0; i < BURSTS * 26; i++) { const a = i * 2.399, r = Math.sqrt(any()); put([Math.sin(a) * r, any() - 0.2, Math.cos(a) * r], [1, 1, 1, 0.9], [5, 0.03 + 0.035 * any(), i % BURSTS, any()]) }
    for (let i = 0; i < 300; i++) put([(i + 0.5) / 300, (i * 0.618034) % 1, 0], [1, 1, 1, 0.95], [6, 0.10 + 0.05 * any(), 0, (i * 0.754878) % 1])
    for (const side of [-1, 1]) for (let i = 0; i < 22; i++) put([(i + 0.5) / 22, 0, 0], [1, 1, 1, 0.30], [7, 1, side, 0])
    for (let i = 0; i < 620; i++) put([any(), any(), any()], [0.7, 1, 0.5, 0.85], [0, 0.020 + 0.030 * any() ** 2, 0, (i + 0.5) / 620])
    const mesh = new Mesh('sunset-motes', this.scene), data = new VertexData(); data.positions = positions; data.colors = colors; data.indices = indices; data.applyToMesh(mesh); mesh.setVerticesData('own', own, false, 2); mesh.setVerticesData('kind', kinds, false, 4)
    mesh.hasVertexAlpha = false; mesh.material = this.paint.mote; mesh.parent = this.root; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.metadata = { seenFrom: 900 }; mesh.alphaIndex = 30
  }

  /** What they chose in Music effects. */
  private follow(settings: Pick<EffectSettings, 'particles' | 'creatures' | 'movement' | 'palette' | 'soft'>) {
    const { wish } = this, motes = Math.sqrt(settings.particles)
    wish.pace = paceOf(settings, this.calm); this.soft = settings.soft; wish.creatures = Math.sqrt(settings.creatures)
    if (wish.palette !== settings.palette) { wish.palette = settings.palette; this.tones(paletteFor(settings, SUNSET_PALETTE)) }
    if (motes !== wish.motes) { wish.motes = motes; this.detail(this.level, true) }
  }
  private tones(palette: Palette, first = false) { this.palette = palette; if (this.built || first) this.paint.tones(Array.from({ length: 12 }, (_, note) => noteColor(note, palette, 0.6)).flat()) }
  private detail(level: number, again = false) {
    if ((level === this.level && !again) || !this.built || level < 0) return
    this.level = level
    this.paint.mote.setFloat('share', DETAILS[level]!.motes * this.wish.motes); this.paint.sand.setFloat('fine', [1, 1, 0.6, 0.3][level]!); this.sky!.detail(level); this.balls!.floaters.many = [14, 12, 9, 6][level]!
    this.canvas.dataset.sunsetDetail = String(level)
  }

  // --- being there -------------------------------------------------------
  get isBuilt() { return this.built }
  get isInside() { return this.inside }
  prepare() { if (this.built) return; this.work ??= this.build(); if (this.work.next().done) this.work = null }
  approach(ms: number) { const until = performance.now() + (ms > 100 ? Math.min(250, ms * 0.3) : 0); do this.prepare(); while (!this.built && performance.now() < until) }
  local(eyes: Vector3): Vec3 { return [eyes.x - this.home.x, eyes.y - this.home.y, eyes.z - this.home.z] }
  point([x, y, z]: Vec3): Vec3 { return [this.home.x + x, this.home.y + y, this.home.z + z] }
  listen(rack: EffectRack, on: boolean) {
    if (on) this.heard.mount(rack, settings => this.follow(settings), frame => { this.body = this.feel(frame); this.sound_ = frame.sound; this.reduced = !!frame.profile.reduced; this.phases.step(frame.sound, frame.deltaMs / 1000, frame.profile.reacting, this.calm || this.soft || !!frame.profile.reduced, frame.profile.strength) }); else { this.heard.leave(); this.body = null; this.reduced = false; this.phases = new SunsetPhases(); this.phaseUpdate = 0 }
    if (on) this.wonders.mount(rack); else this.wonders.leave()
    this.sky?.listen(rack, on)
  }
  /** What the shared recogniser says of whoever is here, in the beach's metres. */
  private feel({ motion }: EffectFrame): BeachBody | null {
    const { me } = motion
    if (me.who === 'nobody') return null
    const to = (p: readonly number[]): Vec3 => [p[0]! - this.home.x, p[1]! - this.home.y, p[2]! - this.home.z]
    return { eyes: to(me.eyes), apart: motion.marks.some(m => m.kind === 'apart' && m.who === me.who), hands: (['left', 'right'] as const).filter(side => me.hands[side].seen).map(side => ({ side, at: to(me.hands[side].at), speed: me.hands[side].speed })) }
  }
  /** What each thing does when it is touched, besides moving. */
  private answer(events: readonly BeachEvent[], side: Side | null = null) {
    const { sound, heard } = this, tone = (note: number) => noteColor(note, this.palette, 0.6), light = (lamp: number, much = 1.15) => { heard.touched[lamp] = Math.max(heard.touched[lamp]!, much) }
    for (const e of events) {
      let felt = 0.3
      if (e.kind === 'board') { sound.board(e.note, e.at, e.hard); light(LIT.board + e.index); light(e.index, 0.7); heard.puff([e.at[0], 1.9, e.at[2]], tone(e.note), 0.4) }
      else if (e.kind === 'pan') { sound.pan(e.note, e.at, e.hard); light(LIT.drum + e.index); heard.thump(0.4 + 0.5 * e.hard); felt = 0.6 }
      else if (e.kind === 'tube') { const t = TELEVISIONS[e.index]!; sound.tube(e.note, e.at); this.tv?.turned((t.channel + this.play.turned[e.index]!) % 3) }
      else if (e.kind === 'cabana') { sound.cabana(e.note, e.at); light(LIT.cabana + e.index); this.burn(CABANAS[e.index]!.id as IsotopeId); heard.puff([e.at[0], 2.5, e.at[2] + 0.4], ISOTOPES[CABANAS[e.index]!.id as IsotopeId].sun, 0.7); felt = 0.5 }
      else if (e.kind === 'guard') { sound.whistle(e.at); light(LIT.beacon) }
      else if (e.kind === 'monster') { const m = MONSTERS[SEA_MONSTERS[e.index]!]; sound.monster(e.index, e.note, e.at); heard.slap(m.at[0], m.at[2] - 3, 1); heard.roll(0.9); felt = 0.6 }
      else if (e.kind === 'wave-back') { sound.whistle([TOWER.at[0], TOWER.high + 1.2, TOWER.at[2]]); heard.roll(1.1); heard.slap(0, 44, 1); felt = 0.6 }
      else if (e.kind === 'player') { if (e.index === 0 && !sound.plays && !this.busy) this.strike(true); else sound.player(e.index, e.note, e.at); heard.puff([e.at[0], e.at[1] + 0.8, e.at[2]], tone(e.note), 0.5); felt = 0.45 }
      else if (e.kind === 'fire') { sound.fire(e.at); light(LIT.fire, 1.3); heard.puff([e.at[0], 1.1, e.at[2]], [1, 0.6, 0.2], 0.8) }
      else if (e.kind === 'anemone') { sound.anemone(e.note, e.at); light(e.index); heard.puff(e.at, tone(e.note), 0.35) }
      else if (e.kind === 'isotope-bloom') {
        sound.isotope(e.note, e.at, e.hard)
        light(e.index, this.calm || this.soft ? 0.48 : 0.72)
        felt = 0.20
      }
      else if (e.kind === 'crab') { sound.crab(e.at); felt = 0.15 }
      else if (e.kind === 'tower') { sound.tower(e.note, e.at); light(e.index); heard.puff([e.at[0], 0.5, e.at[2]], [1, 0.8, 0.5], 0.4) }
      else if (e.kind === 'wagon') { sound.wagon(e.at); light(LIT.lamps, 1.3); felt = 0.5 }
      else if (e.kind === 'clam') { sound.clam(e.note, e.at); for (let n = 0; n < 12; n++) light(n, 0.8) }
      else if (e.kind === 'splash') { sound.splash(e.at); heard.slap(e.at[0], e.at[2], 0.35); felt = 0 }
      else if (e.kind === 'ball') { sound.ball(e.at, e.ball); light(LIT.bingo) }
      else if (e.kind === 'stamp') { sound.stamp(e.at, e.square); heard.puff([e.at[0], 0.25, e.at[2]], [1, 0.55, 0.3], 0.6); heard.thump(0.5); if (!side) for (const s of ['left', 'right'] as const) this.host.haptic(s, 0.35); felt = 0.5 }
      else if (e.kind === 'not-yet') { sound.notYet(e.at); felt = 0.1 }
      else if (e.kind === 'bingo') { sound.bingo(e.at); this.fireworks = { left: this.calm || this.soft ? 3 : 9, next: 0.2 }; for (let i = 0; i < 4; i++) heard.puff([BINGO.at[0] + (i % 2 ? 1.4 : -1.4), 1.8, BINGO.at[2] + (i > 1 ? 1.4 : -1.4)], tone(i * 3), 1.2); heard.roll(1.2); felt = 0.9 }
      if (side && felt) this.host.haptic(side, felt)
      this.canvas.dataset.sunsetAnswer = e.kind + ':' + (this.play.did[e.kind] ?? 0)
    }
  }
  private soft = false
  private reduced = false
  /** Somebody else's music plays: then the band follows it and does not start its own. */
  private get busy() { return this.host.desk.now().running }
  /** The Half-Lifes begin their own tune, or stop. */
  strike(on = !this.sound.plays) { if (on && !this.busy) this.sound.gig(boothPoint([0, 1.4, -2])); else this.sound.rest(); this.canvas.dataset.sunsetGig = String(on && !this.busy) }
  /** The sunset burns another way. */
  burn(id: IsotopeId) { const { burns } = this; if (burns.to === id) return; burns.from = mixLight(burns.from, ISOTOPES[burns.to], burns.over); burns.to = id; burns.over = 0; this.canvas.dataset.sunsetBurns = id }
  // --- hands, rays and seats --------------------------------------------
  private boardAt(ray: Ray): Board | null {
    const [x, y, z] = this.local(ray.origin), way = ray.direction
    const meets = (at: Vec3, yaw: number, wide: number, high: number) => { const n = [Math.sin(yaw), 0, Math.cos(yaw)] as const, by = way.x * n[0] + way.z * n[2]; if (Math.abs(by) < 1e-4) return null; const k = ((at[0] - x) * n[0] + (at[2] - z) * n[2]) / by; if (k < 0 || k > 10) return null; const px = x + way.x * k - at[0], py = y + way.y * k - at[1], pz = z + way.z * k - at[2], u = px * n[2] - pz * n[0]; return Math.abs(u) < wide / 2 && Math.abs(py) < high / 2 ? 0.5 - py / high : null }
    if (resortControlsAt([x, y, z], this.lounge?.standing) && meets(LAST_SONG.at, LAST_SONG.yaw, LAST_SONG.width, LAST_SONG.high) !== null) return 'last-song'
    const row = meets(POST.at, POST.yaw, POST.width, POST.high)
    if (row !== null) return BOARDS[Math.min(BOARDS.length - 1, Math.floor(row * BOARDS.length))]!.id
    return meets(OUT.at, OUT.yaw, OUT.width, OUT.high) !== null ? 'out' : null
  }
  private choose(id: Board) {
    this.canvas.dataset.sunsetBoard = id
    if (id === 'last-song') { this.lastSong.select(this.host.desk.songClock()); return }
    if (id === 'out') { this.host.leave(); return }
    const row = BOARDS.find(b => b.id === id)!
    if ('preset' in row) this.host.use(row.preset); else if (id === 'band') this.strike(); else this.wonders.call()
  }
  private seatAt(ray: Ray): { id: string; far: number } | null {
    const [x, y, z] = this.local(ray.origin), w = ray.direction
    let best: { id: string; far: number } | null = null
    for (const s of SEATS) { const o = [s.at[0] - x, s.at[1] + (s.up ?? 0) + 0.3 - y, s.at[2] - z] as const, far = o[0] * w.x + o[1] * w.y + o[2] * w.z; if (far > 0.6 && far < (best?.far ?? 16) && Math.hypot(o[0] - w.x * far, o[1] - w.y * far, o[2] - w.z * far) < 0.55) best = { id: s.id, far } }
    return best
  }
  settle(id: string) {
    const seat = SEATS.find(s => s.id === id)
    if (!seat) return
    const up = seat.up ?? 0; this.seated = { at: [...seat.at], up: this.worn ? up : 0 }
    // On the page they sit; whoever wears a headset is as high over this floor as over their own.
    this.host.put(this.point([seat.at[0], up + (this.worn ? STANDS : SITS), seat.at[2]]), this.point(seat.look), this.home.y + up)
    if (id === 'blanket' || id === 'fire') this.player.raise()
    this.canvas.dataset.sunsetSeat = id
  }
  /** Whether a ray is at the player: then nothing behind it answers. */
  aim(ray: Ray | null): boolean { const at = this.player.aim(ray), free = ray && !at && this.built && this.inside; this.hover = free ? this.balls!.floaters.find(this.local(ray.origin), [ray.direction.x, ray.direction.y, ray.direction.z])?.floater ?? null : null; return at }
  /** A click, or a trigger. True when something answered. */
  press(ray: Ray, side: Side | null = null): boolean {
    if (!this.inside || !this.built) return false
    if (this.player.press(ray)) { if (side) this.host.haptic(side, 0.35); return true }
    if (this.kaiju.press(ray, p => this.local(p))) return true
    const board = this.boardAt(ray)
    if (board) { this.choose(board); if (side) this.host.haptic(side, 0.35); return true }
    const from = this.local(ray.origin), way: Vec3 = [ray.direction.x, ray.direction.y, ray.direction.z], seat = this.seatAt(ray), found = aimAt(from, way), ball = this.balls!.floaters.find(from, way)
    if (seat && !(found && found.far < seat.far)) { this.settle(seat.id); return true }
    if (ball && !(found && found.far < ball.far)) return this.balls!.floaters.poke(from, way, side)
    if (!found) return false
    this.answer(this.play.press(found.what), side)
    return true
  }
  /** A press at nothing else: up over the water goes a light of their own. */
  send(ray: Ray, side: Side | null = null): boolean {
    if (!this.built || !this.inside || !this.sky!.show.launch(this.local(ray.origin), [ray.direction.x, ray.direction.y, ray.direction.z])) return false
    if (side) this.host.haptic(side, 0.4)
    return true
  }
  /** Fingers at the radio, the balls and the board; the rest of what hands do comes by the shared recogniser. */
  touch(tips: readonly { side: Side; at: Vector3 }[]) {
    if (!this.built || !this.inside) return
    this.kaiju.touch(tips, p => this.local(p))
    const used = this.player.touch(tips); for (const side of used) this.host.haptic(side, 0.35)
    this.balls!.floaters.touch(tips.filter(t => !used.includes(t.side)).map(t => ({ side: t.side, at: this.local(t.at) })), Math.min(0.1, (performance.now() - this.touched) / 1000)); this.touched = performance.now()
    for (const side of ['left', 'right'] as const) {
      const tip = tips.find(t => t.side === side); let on = ''
      if (tip) { const [x, , z] = this.local(tip.at), s = Math.sin(POST.yaw), c = Math.cos(POST.yaw), out = (x - POST.at[0]) * s + (z - POST.at[2]) * c; if (Math.abs(out) < 0.05) on = this.boardAt(new Ray(tip.at.add(new Vector3(-s * 0.2, 0, -c * 0.2)), new Vector3(s, 0, c), 1)) ?? '' }
      if (on && on !== this.inHand[side]) { this.choose(on as Board); this.host.haptic(side, 0.45) }
      this.inHand[side] = on
    }
  }
  /** The page's visitor, who goes no further than the sand does. */
  keepIn(eyes: Vector3) {
    const [x, , z] = this.local(eyes), wide = DRAIN.half - 0.35, inDrain = z < WALK.east && Math.abs(x) < wide + 0.6
    eyes.x = this.home.x + (inDrain ? Math.max(-wide, Math.min(wide, x)) : Math.max(WALK.south + 0.3, Math.min(WALK.north - 0.3, x))); if (!inDrain) eyes.z = this.home.z + Math.max(WALK.east + 0.3, Math.min(WALK.west - 0.3, z))
  }
  private placePlayer(here: Vec3) {
    if (resortControlsAt(here, this.lounge?.standing)) {
      this.radio.away()
      this.lounge ??= new WorldPlayer(this.scene, this.host.desk, this.host.pictures, LOUNGE_SET, 'sunset-last-resort')
      if (!this.lounge.standing) this.lounge.stand(new Vector3(...this.point(RESORT_CONSOLE.at)), Quaternion.RotationAxis(Vector3.Up(), RESORT_CONSOLE.yaw))
    } else {
      this.closeLounge()
      if (!this.radio.standing) this.radio.stand(new Vector3(...this.point(RADIO.at)), Quaternion.RotationAxis(Vector3.Up(), RADIO.yaw))
    }
  }
  private closeLounge() { this.lounge?.dispose(); this.lounge = undefined }
  /** A theatre screen hangs here, or none does (theatre.ts). */
  show(light: ShowLight) { if (this.built) { this.paint.show(light); this.sky!.light(light); this.balls!.light(light) } }

  update(inside: boolean, eyes: Vector3 | undefined, look: Vector3 | undefined, deltaMs: number, immersive: boolean, covered = false, modernQuest = false, hz = 72) {
    if (inside !== this.inside) {
      this.inside = inside; this.root.setEnabled(inside); this.canvas.dataset.sunsetInside = String(inside)
      this.kaiju.leave(); this.play.reset(); this.seated = null; this.inHand.left = this.inHand.right = ''; this.fireworks.left = 0
      if (!inside) { this.radio.away(); this.closeLounge(); this.lastSong.stop(true); delete this.canvas.dataset.sunsetJourney }
    }
    const here: Vec3 = eyes ? this.local(eyes) : [0, 0, 0]
    this.sound.update(inside ? 1 : 0, this.heard.now.music, here, look ? [look.x, look.y, look.z] : undefined, this.heard.now.swash)
    if (!inside || !eyes) return
    if (!this.built) { const until = performance.now() + (covered ? 250 : 12); do this.prepare(); while (!this.built && performance.now() < until); if (!this.built) return }
    const dt = Math.min(0.1, deltaMs / 1000), { paint, scene, heard, wish, burns } = this
    if (immersive !== this.worn) { this.worn = immersive; this.seated = null; this.keeper = new DetailKeeper(this.begins() ?? abyssalStartingDetail(immersive, modernQuest, matchMedia('(pointer: coarse)').matches)) }
    if (!document.hidden && this.hold === null) this.keeper.frame(deltaMs, 1000 / (immersive && Number.isFinite(hz) && hz > 0 ? hz : immersive ? 72 : 60))
    this.detail(this.hold ?? this.keeper.level)
    if (this.seated && Math.hypot(here[0] - this.seated.at[0], here[2] - this.seated.at[2]) > (this.worn ? 0.9 : 0.06)) { const { up } = this.seated; this.seated = null; if (!this.worn) this.host.rise(this.home.y + STANDS); else if (up) this.host.down?.(up) }
    if (this.sound.plays && this.busy) this.strike(false)
    const pace = wish.pace * (this.calm ? 0.3 : 1); this.seconds += dt * pace
    const now = this.seconds, wide = scene.activeCamera?.getWorldMatrix()
    if (wide) { paint.mote.setVector3('across', Vector3.TransformNormal(Vector3.RightReadOnly, wide)); paint.mote.setVector3('above', Vector3.TransformNormal(Vector3.UpReadOnly, wide)) }
    const song = this.host.desk.songClock()
    this.lastSong.step(song, dt)
    this.signs!.lastSong(this.lastSong.active, this.lastSong.status, !!song?.running)
    this.phaseUpdate += dt
    if (burns.over < 1 || this.phaseUpdate >= 0.2) {
      this.phaseUpdate = 0; burns.over = Math.min(1, burns.over + dt / 3.5)
      const t = burns.over * burns.over * (3 - 2 * burns.over)
      paint.light(this.lastSong.light(this.phases.light(mixLight(burns.from, ISOTOPES[burns.to], t)), this.calm || this.soft || this.reduced))
    }
    { const { odd, visitor, run, spectacle, finale } = this.wonders.now; heard.now.odd = odd; heard.now.visitor = visitor; heard.now.run = run; heard.now.spectacle = spectacle; heard.now.finale = finale }
    this.play.harmony = heard.harmony; this.answer(this.play.step(here, this.body, dt, wish.creatures > 0.05)); this.celebrate(dt); this.play.asked.gig = this.sound.plays ? 1 : 0
    this.gate!.update(now, here); heard.step(dt, now, pace); this.castle(); this.dance(dt * pace, here, this.kaiju.step(here, look, immersive, this.calm || this.soft, dt))
    { const d = heard.now.dance; this.tv!.update(deltaMs, this.level, { beat: d.sure > 0.3 ? d.beats : now * 2, loud: d.lively, bands: Array.from(heard.lamps.subarray(48, 52)) }, this.host.film?.() ?? null); paint.tubes.setFloats('snows', this.play.snow.map((v, i) => Math.min(0.99, v) + this.play.turned[i]! % 3 * 2)); paint.tubes.setVector3('filmChannels', new Vector3(...this.tv!.on.map(o => o.film ? 1 : 0) as [number, number, number])); this.signs!.presets(this.host.preset(), this.sound.plays, this.wonders.canCall); this.signs!.bingo(this.play.bingo, now) }
    paint.hear(heard); this.sky!.update(deltaMs, here, look ? [look.x, look.y, look.z] : [0, 0, 1], pace)
    this.balls!.floaters.step(deltaMs, here, this.sound_, pace); this.balls!.draw(deltaMs, here, 1, this.hover as never)
    paint.frame(now % 3600, here, [FIRE[0], 0.9, FIRE[2], (0.9 + 0.12 * Math.sin(now * 11) + 0.10 * Math.sin(now * 17)) * (0.7 + 0.9 * heard.now.fire)], [RADIO.at[0], 1.6, RADIO.at[2] - 1.1, 0.7 + 0.35 * heard.now.neon])
    this.placePlayer(here); this.player.update(eyes, performance.now()); this.saying(performance.now(), here, immersive)
  }
  /** Bingo, or anything else worth it: one after another over the water, never more than three in a second. */
  private celebrate(dt: number) {
    const f = this.fireworks; if (f.left <= 0 || (f.next -= dt) > 0) return
    f.left--; f.next = 0.42; const k = f.left; this.sky!.show.flare([-14 + (k * 7.7) % 28, 0.5, 26 + (k * 5) % 9], (k * 5) % 12)
  }
  private said = 0
  /** For the browser smoke and support. */
  private saying(now: number, here: Vec3, immersive: boolean) {
    if (now - this.said < 250) return
    this.said = now
    const { dataset } = this.canvas, { available, running } = this.host.desk.now(), { bingo } = this.play; dataset.sunsetAt = here.map(v => v.toFixed(1)).join(','); dataset.sunsetWonder = this.wonders.on ?? ''; dataset.sunsetPhase = this.phases.phase; dataset.sunsetBroken = this.broken()
    dataset.sunsetTv = JSON.stringify(this.tv!.on.map(o => o.film ? 'film' : o.programme)); dataset.sunsetBingo = JSON.stringify({ called: bingo.called.length, stamped: bingo.stamped.filter(Boolean).length, wins: bingo.wins, waits: bingo.card.findIndex((_, i) => bingo.waits(i)) })
    { const { went } = this.sky!.show, { floaters } = this.balls!, eyes = this.sky!.eyes; dataset.sunsetSky = JSON.stringify({ sent: went.sent ?? 0, hits: floaters.hits, ball: floaters.shown.filter(f => f.there > 0.9 && !f.flies).map(f => f.at.map((v, i) => Math.round((v - eyes[i]!) * 100) / 100)).sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0] ?? null }) }
    dataset.sunsetJourney = this.lastSong.active ? this.lastSong.status : ''
    dataset.sunsetPlayer = JSON.stringify({ available, running, location: this.lounge?.standing ? 'last-resort' : 'radio', open: Object.keys(immersive ? this.player.places() : this.player.points(this.canvas)).length > 0 }); dataset.sunsetPlays = String(!!this.sound.pulse())
  }
  private dance(dt: number, here: Vec3, puppet: KaijuPose | null) {
    if (this.tsunamona) {
      const performed = puppet?.id === 'tsunamona'
      this.tsunamona.mount.setEnabled(!performed)
      this.tsunamona.fallback.setEnabled(performed)
      if (!performed) this.tsunamona.model.step(this.heard.now.dance, this.heard.now.music, this.calm || this.soft || this.reduced)
    }
    const rig = this.crabigailRig
    if (rig) {
      const piloted = puppet?.id === 'crabigail'
      rig.fallback.setEnabled(piloted)
      rig.mount.setEnabled(!piloted)
      if (!piloted) rig.model.step(this.heard.now.dance, this.heard.now.music, this.reduced)
    }
    { const { at, yaw, size } = PLACES.crabigail, [x, y, z] = this.cast.rigs.crabigail.where(CRABIGAIL.lamp, [0.6, 9.25, -0.9]), s = Math.sin(yaw), c = Math.cos(yaw); this.heard.now.lens = [at[0] + (x * c + z * s) * size, at[1] + y * size, at[2] + (z * c - x * s) * size, this.heard.now.light + yaw] }
    this.cast.step(this.heard, this.seconds, dt, here, this.play.asked, this.level > 1 && (this.frames = !this.frames) ? NEAR_ONES : undefined, puppet); for (const a of this.actors) a.paint.setArray4('bones', this.cast.rigs[a.id].out as unknown as number[])
  }
  private frames = false
  /** The sandcastle: twelve towers, up and down. */
  private castle() {
    const { towers, heard } = this, m = new Matrix(), q = Quaternion.Identity(), size = new Vector3(), at = new Vector3()
    CASTLE.towers.forEach((t, i) => { Matrix.ComposeToRef(size.set(1, 0.42 + 1.35 * Math.max(heard.towers[i]!, heard.touched[i]! * 0.8, heard.lamps[i]! * 0.25), 1), q, at.set(CASTLE.at[0] + t.at[0], 0.02, CASTLE.at[2] + t.at[2]), m); m.copyToArray(towers.matrices, i * 16) }); towers.mesh.thinInstanceBufferUpdated('matrix')
  }
  broken(): string { return this.paint.broken() || this.gate!.broken() || this.sky!.broken() || this.balls!.broken() }
  /** Begins a rare event whatever plays, for the page's own checks. */
  showWonder(id: BeachWonderId) { this.wonders.show(id) }
  dispose() { void this.selectPrivateCrabigail(null); this.radio.dispose(); this.closeLounge(); this.sound.dispose(); this.gate?.dispose(); this.tv?.dispose(); this.signs?.dispose(); this.sky?.dispose(); this.balls?.dispose(); if (this.paint) this.paint.dispose(); this.root.dispose() }
}
