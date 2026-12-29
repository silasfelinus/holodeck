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
import type { EffectRack } from '../../../packages/resonance/effects.ts'
import { SILENCE } from '../../../packages/resonance/engine.ts'
import type { Resonance } from '../../../packages/resonance/engine.ts'
import type { FloaterStyle } from '../../../packages/resonance/floaters.ts'
import { paceOf, paletteFor } from '../../../packages/resonance/profiles.ts'
import type { EffectSettings, PresetId } from '../../../packages/resonance/profiles.ts'
import { SKY_STYLES } from '../../../packages/resonance/skyStyles.ts'
import { seeded } from '../../../packages/space-couch/sculpt.ts'
import { SUNSET_PALETTE } from '../../../packages/sunset/effects.ts'
import { BREAKERS, BURSTS, BeachHearing, SPRAY } from '../../../packages/sunset/hearing.ts'
import { ISOTOPES, mixLight } from '../../../packages/sunset/isotopes.ts'
import type { IsotopeId, Light } from '../../../packages/sunset/isotopes.ts'
import { LIT } from '../../../packages/sunset/kit.ts'
import type { Kitted } from '../../../packages/sunset/kit.ts'
import { ANEMONES, BALLS, BEACH, BOOTH, CABANA, CABANAS, CASTLE, CLIFF, FIRE, GRILL, RADIO, ROCKS, TOWER, WALK, WAGON, ground } from '../../../packages/sunset/plan.ts'
import type { Vec3 } from '../../../packages/sunset/plan.ts'
import { Cast, PERFORMERS, PLACES, PUPPETS } from '../../../packages/sunset/dance.ts'
import type { Asked, Performer } from '../../../packages/sunset/dance.ts'
import { CRABIGAIL } from '../../../packages/sunset/puppets.ts'
import * as shapes from '../../../packages/sunset/shapes.ts'
import { FloaterMesh } from './floaterMesh'
import type { MusicDesk } from './musicDesk'
import type { BoothDesk } from './residentDjs'
import { SkyShowMesh } from './skyShow'
import { BeachPaint } from './sunsetShaders'
import type { ShowLight } from './theatreLight'
import { WorldPlayer } from './worldPlayer'
import type { Pictures } from './worldPlayer'
import type { PlayerBody } from './worldPlayerBody'

const STANDS = 1.65, TAU = Math.PI * 2
type Side = 'left' | 'right'
/** The player's face on the front of the radio, and its three knobs. */
const SET: PlayerBody = {
  face: { width: 1.16, at: [0, 1.56, -.32], opens: 3.5, lean: -.05, look: {
    ground: ['#123a4a', '#3b1546'], rim: '#ffc83d', corner: 22, title: '#fff1cf', text: '#ffe3c0', soft: '#8fe0d2', key: '#0f6d78', off: '#143040', lit: '#ff5a7d',
    mark: '#fff1cf', litMark: '#2a0f1c', bar: '#ff7a2e', barBack: '#1c4452', font: 'system-ui, sans-serif', titleFont: '"Trebuchet MS", system-ui, sans-serif',
  } },
  knobs: (['previous', 'toggle', 'next'] as const).map((does, i) => ({ does, at: [(i - 1) * .34, 1.02, -.36], radius: .12 })),
}
const DETAILS = [{ motes: 1 }, { motes: 0.7 }, { motes: 0.45 }, { motes: 0.25 }] as const
/** Beach balls, at the height of a hand. */
const BALLOONS: FloaterStyle = { look: 'beachball', many: 14, size: [0.20, 0.34], middle: BALLS.middle, ring: BALLS.ring, high: [0.7, 2.1], glides: 1.5, lifts: 0.55, ground }

export type BeachHost = {
  desk: MusicDesk; pictures: Pictures
  /** Back through the drain, to Slime City. */
  leave(): void
  use(id: PresetId): void; preset(): PresetId | null
  haptic(side: Side, strength: number): void
  put(eyes: Vec3, look: Vec3, floor?: number): void
  rise(high: number): void
}

export class SunsetBeach {
  /** Where teleports and taps land: never drawn, the sand over it is. */
  readonly floor: Mesh
  readonly player: WorldPlayer
  readonly heard = new BeachHearing()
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
  /** Everybody who dances: one mesh and one paint each, its bones worked out in packages/sunset/dance.ts. */
  private readonly cast = new Cast()
  private readonly actors: { id: Performer; mesh: Mesh; paint: ShaderMaterial }[] = []
  private asked: Asked = { hello: Object.fromEntries(PERFORMERS.map(id => [id, 0])) as Asked['hello'], whistle: 0, cage: 0, calls: 0, curtains: [0, 0, 0, 0, 0], fled: [], gig: 0 }
  private towers!: { mesh: Mesh; matrices: Float32Array }
  sky: SkyShowMesh | null = null
  balls: FloaterMesh | null = null
  private sound_: Pick<Resonance, 'harmony' | 'active' | 'hitLow'> = SILENCE

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly host: BeachHost) {
    this.root = new TransformNode('nuclear-sunset', scene); this.root.position.copyFrom(this.home)
    this.floor = MeshBuilder.CreateGround('sunset-path-floor', { width: WALK.north - WALK.south + 4, height: WALK.west - WALK.east + 12 }, scene)
    this.floor.parent = this.root; this.floor.position.set((WALK.north + WALK.south) / 2, 0, (WALK.west + WALK.east) / 2 - 3); this.floor.visibility = 0; this.floor.checkCollisions = true
    this.player = new WorldPlayer(scene, host.desk, host.pictures, SET, 'sunset-radio')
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
    this.mesh('boards', shapes.boards(), paint.solid); this.mesh('wagon', shapes.wagon(), paint.solid); this.mesh('televisions', shapes.televisions(), paint.solid); yield
    this.copies('anemones', shapes.anemone(), ANEMONES.map(a => ({ at: a.at, yaw: a.note, size: a.size, note: a.note })), paint.opening)
    this.towers = this.copies('castle', shapes.castleTower(), CASTLE.towers.map(t => ({ at: [CASTLE.at[0] + t.at[0], 0, CASTLE.at[2] + t.at[2]] as Vec3, yaw: t.note, size: 1, note: t.note })), paint.solid, true); yield
    for (const id of PERFORMERS) { const { at, yaw, size, dots } = PLACES[id], skin = paint.dancer(id, dots, id === 'changing' || id === 'guitarist' ? 0.5 : 1), mesh = this.mesh(id, PUPPETS[id]().shape, skin, false); mesh.position.set(...at); mesh.rotation.y = yaw; mesh.scaling.setAll(size); mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); mesh.alwaysSelectAsActiveMesh = true; this.actors.push({ id, mesh, paint: skin }); yield }
    this.sky = new SkyShowMesh(scene, this.root, this.home, SKY_STYLES.sunset, this.heard.color, 24); this.balls = new FloaterMesh(scene, this.root, this.home, 'sunset', BALLOONS, this.heard.color, 34); yield
    this.motes(); yield
    this.walls()
    this.built = true; this.detail(this.keeper.level, true)
    this.canvas.dataset.sunset = 'built'
  }
  /** What nobody walks through. */
  private walls() {
    const wall = (name: string, [x, , z]: Vec3, radius: number) => { const mesh = MeshBuilder.CreateCylinder('sunset-wall-' + name, { diameter: radius * 2, height: 3, tessellation: 10 }, this.scene); mesh.parent = this.root; mesh.position.set(x, 1.5, z); mesh.visibility = 0; mesh.isPickable = false; mesh.checkCollisions = true }
    wall('radio', RADIO.at, 1.0); wall('castle', CASTLE.at, 1.3); wall('fire', FIRE, 0.8); wall('wagon', WAGON.at, 1.6)
    ROCKS.forEach((r, i) => wall('rock-' + i, r.at, Math.max(r.size[0], r.size[2]) * 0.86))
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
  private follow(settings: Pick<EffectSettings, 'particles' | 'creatures' | 'movement' | 'palette'>) {
    const { wish } = this, motes = Math.sqrt(settings.particles)
    wish.pace = paceOf(settings, this.calm); wish.creatures = Math.sqrt(settings.creatures)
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
    if (on) this.heard.mount(rack, settings => this.follow(settings), frame => { this.sound_ = frame.sound }); else this.heard.leave()
    this.sky?.listen(rack, on)
  }
  /** The sunset burns another way. */
  burn(id: IsotopeId) { const { burns } = this; if (burns.to === id) return; burns.from = mixLight(burns.from, ISOTOPES[burns.to], burns.over); burns.to = id; burns.over = 0; this.canvas.dataset.sunsetBurns = id }
  show(light: ShowLight) { if (this.built) { this.paint.show(light); this.sky!.light(light); this.balls!.light(light) } }

  update(inside: boolean, eyes: Vector3 | undefined, look: Vector3 | undefined, deltaMs: number, immersive: boolean, covered = false, modernQuest = false, hz = 72) {
    if (inside !== this.inside) {
      this.inside = inside; this.root.setEnabled(inside); this.canvas.dataset.sunsetInside = String(inside)
      if (inside) this.player.stand(new Vector3(...this.point(RADIO.at)), Quaternion.RotationAxis(Vector3.Up(), RADIO.yaw)); else this.player.away()
    }
    const here: Vec3 = eyes ? this.local(eyes) : [0, 0, 0]
    if (!inside || !eyes) return
    if (!this.built) { const until = performance.now() + (covered ? 250 : 12); do this.prepare(); while (!this.built && performance.now() < until); if (!this.built) return }
    const dt = Math.min(0.1, deltaMs / 1000), { paint, scene, heard, wish, burns } = this
    if (immersive !== this.worn) { this.worn = immersive; this.keeper = new DetailKeeper(this.begins() ?? abyssalStartingDetail(immersive, modernQuest, matchMedia('(pointer: coarse)').matches)) }
    if (!document.hidden && this.hold === null) this.keeper.frame(deltaMs, 1000 / (immersive && Number.isFinite(hz) && hz > 0 ? hz : immersive ? 72 : 60))
    this.detail(this.hold ?? this.keeper.level)
    const pace = wish.pace * (this.calm ? 0.3 : 1); this.seconds += dt * pace
    const now = this.seconds, wide = scene.activeCamera?.getWorldMatrix()
    if (wide) { paint.mote.setVector3('across', Vector3.TransformNormal(Vector3.RightReadOnly, wide)); paint.mote.setVector3('above', Vector3.TransformNormal(Vector3.UpReadOnly, wide)) }
    if (burns.over < 1) { burns.over = Math.min(1, burns.over + dt / 3.5); const t = burns.over * burns.over * (3 - 2 * burns.over); paint.light(mixLight(burns.from, ISOTOPES[burns.to], t)) }
    heard.step(dt, now, pace); this.castle(); this.dance(dt * pace, here)
    paint.hear(heard); this.sky!.update(deltaMs, here, look ? [look.x, look.y, look.z] : [0, 0, 1], pace)
    this.balls!.floaters.step(deltaMs, here, this.sound_, pace); this.balls!.draw(deltaMs, here, 1, null)
    paint.frame(now % 3600, here, [FIRE[0], 0.9, FIRE[2], (0.9 + 0.12 * Math.sin(now * 11) + 0.10 * Math.sin(now * 17)) * (0.7 + 0.9 * heard.now.fire)], [RADIO.at[0], 1.6, RADIO.at[2] - 1.1, 0.7 + 0.35 * heard.now.neon])
    this.player.update(eyes, performance.now())
  }
  private dance(dt: number, here: Vec3) {
    { const { at, yaw, size } = PLACES.crabigail, [x, y, z] = this.cast.rigs.crabigail.where(CRABIGAIL.lamp, [0.6, 9.25, -0.9]), s = Math.sin(yaw), c = Math.cos(yaw); this.heard.now.lens = [at[0] + (x * c + z * s) * size, at[1] + y * size, at[2] + (z * c - x * s) * size, this.heard.now.light + yaw] }
    this.cast.step(this.heard, this.seconds, dt, here, this.asked); for (const a of this.actors) a.paint.setArray4('bones', this.cast.rigs[a.id].out as unknown as number[])
  }
  /** The sandcastle: twelve towers, up and down. */
  private castle() {
    const { towers, heard } = this, m = new Matrix(), q = Quaternion.Identity(), size = new Vector3(), at = new Vector3()
    CASTLE.towers.forEach((t, i) => { Matrix.ComposeToRef(size.set(1, 0.42 + 1.35 * Math.max(heard.towers[i]!, heard.lamps[i]! * 0.25), 1), q, at.set(CASTLE.at[0] + t.at[0], 0.02, CASTLE.at[2] + t.at[2]), m); m.copyToArray(towers.matrices, i * 16) }); towers.mesh.thinInstanceBufferUpdated('matrix')
  }
  broken(): string { return this.paint.broken() || this.sky!.broken() || this.balls!.broken() }
  dispose() { this.player.dispose(); this.sky?.dispose(); this.balls?.dispose(); if (this.paint) this.paint.dispose(); this.root.dispose() }
}
export const SUNSET_FEET = STANDS, SUNSET_TURN = TAU, SUNSET_BOOTH = BOOTH
