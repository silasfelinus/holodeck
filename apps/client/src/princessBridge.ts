// The captain's bridge of Rainbow Bullet Hell Space Princess (docs/space-princess.md). What
// happens is packages/space-princess, which knows nothing of engines; this file builds it, and
// gives it a headset's hands or the page's pointer.
//
// The bridge never moves: the estuary comes to it. Whoever sits in it has nothing turning round
// them but what swims.
import { BoundingInfo, DynamicTexture, Matrix, Mesh, Quaternion, Texture, TransformNode, Vector3, Vector4, VertexData } from '@babylonjs/core'
import type { Camera, Scene, ShaderMaterial } from '@babylonjs/core'
import { FACES, MOON, SIZES, WING, estuary } from '../../../packages/space-princess/pieces.ts'
import type { PieceName, Place } from '../../../packages/space-princess/pieces.ts'
import { Flat } from '../../../packages/space-princess/flat.ts'
import { Flight, LIVES, SHIELD_REST, TOUGH, betterSave, keepSave, recallSave } from '../../../packages/space-princess/flight.ts'
import type { Event, Input } from '../../../packages/space-princess/flight.ts'
import { SAYS } from '../../../packages/space-princess/lines.ts'
import type { Line } from '../../../packages/space-princess/lines.ts'
import { AtWork } from '../../../packages/space-princess/pilots.ts'
import type { PilotId } from '../../../packages/space-princess/pilots.ts'
import { CREW, DESK, EYE, EYES, LILT, PAWS, SCALE, WINDOW_SIDE, buttonAt, crewPlace, deskHit, deskPoint, shellPoint, windowAt } from '../../../packages/space-princess/plan.ts'
import type { ButtonId, V3 } from '../../../packages/space-princess/plan.ts'
import { guided3dPoint, offsetAlongRail } from '../../../packages/space-princess/rules/path.ts'
import { GUIDED3D_PATH_TICKS, GUIDED3D_STATION_TICK } from '../../../packages/space-princess/rules/types.ts'
import type { Guided3dSave } from '../../../packages/space-princess/rules/types.ts'
import { BOSS, BOSS_EYES, COLLAR_AT, JAW, PICKET_EYES, RAINBOW, along, archShape, ball, bossShape, bridgeShape, burrShape, buoyShape, collarShape, coralShape, dice, facing, headShape, heartShape, hullShape, jawShape, palaceShape, picketShape, podShape, pupilShape, rgba, stationShape, tailShape } from '../../../packages/space-princess/shapes.ts'
import type { Shape } from '../../../packages/space-princess/shapes.ts'
import { BridgeSound } from '../../../packages/space-princess/sound.ts'
import { DESK_SIZE, paintDesk } from './princessPaint'
import type { DeskLook } from './princessPaint'
import { dressMesh, finishedSet, heavenShape } from './princessSet'
import type { Finished } from './princessSet'
import { PrincessLooks } from './princessShaders'
import type { Look } from './princessShaders'

export type BridgeHand = { side: 'left' | 'right'; from: Vector3; ahead: Vector3; grip: boolean; trigger: boolean; /** The lower of the two face buttons. */ shield: boolean; busy: boolean }
type Actions = { leave: () => void; haptic: (side: 'left' | 'right', strength: number) => void; store: Storage | null; calm: () => boolean }
const KEY = 'holodeck.space-princess.v1', AT = 'space-princess-vr/bridge/', FROM = ['/kr-play/' + AT, 'https://raw.githubusercontent.com/silasfelinus/kind_robots/main/public/' + AT]
const IDENTITY: [V3, V3, V3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], UP: V3 = [0, 1, 0], LEVEL = -3.1
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], minus = (a: V3, b: V3): V3 => plus(a, b, -1), soft = (k: number) => k * k * (3 - 2 * k), rgb = (hex: string): V3 => rgba(hex).slice(0, 3) as unknown as V3
const PALETTE = { asleep: { back: rgb('#6a35d8'), belly: rgb('#ff8fd8'), fin: rgb('#9dff3a') }, boss: { back: rgb('#7b3ff0'), belly: rgb('#ffc2ee'), fin: rgb('#ff3fa6') } }

/** Many of one thing, each where it is put this frame. */
class Crowd {
  readonly mesh: Mesh; n = 0; private readonly at: Float32Array; private readonly tint: Float32Array; private readonly how: Float32Array | null; private readonly most: number
  constructor(mesh: Mesh, most: number, how = false) { this.mesh = mesh; this.most = most; this.at = new Float32Array(most * 16); this.tint = new Float32Array(most * 4); this.how = how ? new Float32Array(most * 4) : null; mesh.thinInstanceSetBuffer('matrix', this.at, 16, false); mesh.thinInstanceSetBuffer('tint', this.tint, 4, false); if (this.how) mesh.thinInstanceSetBuffer('how', this.how, 4, false); mesh.thinInstanceCount = 0; mesh.setEnabled(false) }
  begin() { this.n = 0 }
  add(p: V3, axes: readonly [V3, V3, V3], size: number, tint: readonly number[], amount = 1, kind = 0, turn = 0, full = 0) {
    if (this.n >= this.most) return; const o = this.n * 16, { at, tint: t } = this; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) at[o + i * 4 + j] = axes[i]![j]! * size; at[o + 3] = at[o + 7] = at[o + 11] = 0; at[o + 12] = p[0]; at[o + 13] = p[1]; at[o + 14] = p[2]; at[o + 15] = 1
    const q = this.n * 4; t[q] = tint[0]!; t[q + 1] = tint[1]!; t[q + 2] = tint[2]!; t[q + 3] = amount; if (this.how) { this.how[q] = kind; this.how[q + 1] = turn; this.how[q + 2] = full } this.n++
  }
  end() { const { mesh, n } = this; if (mesh.isEnabled(false) !== n > 0) mesh.setEnabled(n > 0); mesh.thinInstanceCount = n; if (!n) return; mesh.thinInstanceBufferUpdated('matrix'); mesh.thinInstanceBufferUpdated('tint'); if (this.how) mesh.thinInstanceBufferUpdated('how') }
}
/** How wide the great collar is where it is worn. */
const NECK = along(BOSS, COLLAR_AT).r * 1.32
type Dab = { at: V3; go: V3; age: number; life: number; size: number; grow: number; kind: number; color: V3; turn: number; spin: number }
/** Somebody who was let out of a collar, or went by in one. */
type Friend = { at: V3; way: V3; joy: number; slot: number; age: number; awake: boolean }
type Made = { [K in 'bridge' | 'hull' | 'tail' | 'desk' | 'sky' | 'water' | 'boss' | 'head' | 'jaw' | 'bossCollar' | 'pod' | 'station' | 'stationCollar']: Mesh } & { bossPupils: Mesh | null; pickets: Crowd; pupils: Crowd | null; hearts: Crowd; burrs: Crowd; dabs: Crowd; aim: Crowd; crew: Mesh[] }
/** What only the finished bridge has (princessSet.ts). */
type Fine = { far: Crowd; harness: Crowd; reef: Crowd[]; reefFar: Crowd; kelp: Crowd; buoys: Crowd; arches: Crowd; leviathan: Mesh; wing: { mesh: Mesh; at: V3 }[]; /** The crew in the round, if they came. */ pilots: { id: PilotId; mesh: Mesh; paint: ShaderMaterial; work: AtWork; last: number }[]; cats: Mesh | null; laid: number }
/** What both of them have. */
const KEPT = ['desk', 'azure', 'maribel', 'solenne', 'vivi', 'lilt', 'hearts', 'burrs', 'dabs', 'aim']
const ESTUARY = estuary(z => guided3dPoint(z * 15))

export class PrincessBridge {
  readonly flight: Flight
  private readonly root: TransformNode; private readonly world: TransformNode; private readonly looks: PrincessLooks; private paints = new Map<string, ShaderMaterial>()
  private made: Made | null = null; private fine: Fine | null = null; private asked = false; private fitting: (() => void)[] = []; private finished: Finished | null = null; private gone = false; private stood: Mesh[] = []; private queue: (() => void)[] = []; private readonly textures: Texture[] = []; private readonly urls: string[] = []
  private readonly flat: Flat; private inside = false; private worn = false; private time = 0; private frame = 0; private turn = 0
  private hands: BridgeHand[] = []; private settled = 0; private turned = false; private gun: 'left' | 'right' = 'right'; private held = { trigger: false }; private pressing = false; private deskOver: ButtonId | null = null
  private readonly dabs: Dab[] = []; private friends: Friend[] = []; private readonly ages = new Map<string, number>(); private readonly jolts = new Map<string, number>()
  private line: Line | null = null; private lineFor = 0; /** What is said next: the newest only, since an old word is no use in a fight. */
  private lines: Line[] = []; private joy = 0; private mouth = 0; private hurt = 0; private podFree = 0; private stationFree = 0; private collarOff = 0; private bossHit = 0; private shake = 0
  private picture: DynamicTexture | null = null; private drawn = ''; private best: Guided3dSave; private kept: { calm: boolean; sound: boolean }
  private context: AudioContext | null = null; private sound: BridgeSound | null = null
  private readonly hud = document.createElement('div'); private lookBack: HTMLButtonElement | null = null; private tips: HTMLElement | null = null
  private readonly scene: Scene; private readonly canvas: HTMLCanvasElement; private readonly origin: V3; private readonly acts: Actions; private lens: { camera: Camera; fov: number } | null = null

  constructor(scene: Scene, canvas: HTMLCanvasElement, origin: V3, acts: Actions) {
    this.scene = scene; this.canvas = canvas; this.origin = origin; this.acts = acts; this.best = recallSave(acts.store); this.kept = { calm: acts.calm(), sound: true }
    try { const told = JSON.parse(acts.store?.getItem(KEY) ?? 'null') as Partial<typeof this.kept> | null; if (typeof told?.calm === 'boolean') this.kept.calm = told.calm; if (typeof told?.sound === 'boolean') this.kept.sound = told.sound } catch { /* as it comes, then */ }
    this.flight = new Flight(this.kept.calm); this.root = new TransformNode('space-princess', scene); this.root.position.set(...origin); this.root.setEnabled(false); this.world = new TransformNode('space-princess-world', scene); this.world.parent = this.root; this.world.scaling.setAll(SCALE)
    this.looks = new PrincessLooks(scene); this.flat = new Flat(canvas); this.dress(); this.say(SAYS.welcome)
    canvas.addEventListener('holodeck:princess-peek', event => { (event as CustomEvent<unknown[]>).detail.push(this.flight, this.flat, this) })
  }
  get inPlay() { return this.inside }

  // ---- Building it, a piece at a time while somebody is on the way
  prepare() {
    // The finished pieces are sent for once; whoever gets here first flies what is built in code until they come.
    if (!this.asked) { this.asked = true; void finishedSet(this.scene).then(set => { if (this.gone) set?.dispose(); else if (set) { this.finished = set; this.fit(set) } }) }
    if (this.made || this.queue.length) return; this.plan()
  }
  private ready() { this.prepare(); while (this.queue.length) this.queue.shift()!() }
  private mesh(name: string, s: Shape, look: Look, to: TransformNode, own = name, inside = false): Mesh {
    const mesh = new Mesh('princess-' + name, this.scene), data = new VertexData(); data.positions = s.positions; data.normals = s.normals; data.uvs = s.uvs; data.colors = s.colors; data.indices = s.indices; data.applyToMesh(mesh)
    mesh.metadata = { seenFrom: 1000 }; mesh.hasVertexAlpha = false; mesh.isPickable = false; mesh.parent = to; if (!KEPT.includes(name)) this.stood.push(mesh); let paint = this.paints.get(own); if (!paint) { paint = this.looks.make(look, own, inside); this.paints.set(own, paint) } mesh.material = paint; return mesh
  }
  private many(name: string, s: Shape, look: Look, places: readonly { at: V3; axes?: readonly [V3, V3, V3]; size: number; tint: readonly number[] }[]) { const mesh = this.mesh(name, s, look, this.world), c = new Crowd(mesh, places.length); for (const p of places) c.add(p.at, p.axes ?? IDENTITY, p.size, p.tint, p.tint[3] ?? 0); c.end(); mesh.alwaysSelectAsActiveMesh = true }
  private crowd(name: string, s: Shape, look: Look, most: number, how = false) { const mesh = this.mesh(name, s, look, this.world); mesh.alwaysSelectAsActiveMesh = true; return new Crowd(mesh, most, how) }
  private card(wide: number, high: number): Shape { const x = wide / 2; return { positions: [-x, 0, 0, x, 0, 0, x, high, 0, -x, high, 0], normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], uvs: [0, 0, 1, 0, 1, 1, 0, 1], colors: Array<number>(16).fill(1), indices: [0, 1, 2, 0, 2, 3] } }
  private sea(): Shape { const sea: Shape = { positions: [], normals: [], uvs: [], colors: [], indices: [] }, rings = [0, 20, 60, 150, 340, 900], n = 24; for (const r of rings) for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; sea.positions.push(Math.sin(a) * r, 0, Math.cos(a) * r); sea.normals.push(0, 1, 0); sea.uvs.push(0, 0); sea.colors.push(1, 1, 1, 0) } for (let k = 1; k < rings.length; k++) for (let i = 0; i < n; i++) { const a = (k - 1) * (n + 1) + i, b = a + n + 1; sea.indices.push(a, a + 1, b, a + 1, b + 1, b) } return sea }
  private plan() {
    const { root, world, queue } = this, m: Partial<Made> = {}, white = [1, 1, 1, 0]
    queue.push(() => { m.bridge = this.mesh('bridge', bridgeShape(), 'toon', root, 'bridge', true) })
    queue.push(() => { m.hull = this.mesh('hull', hullShape(), 'toon', root); this.paints.get('hull')!.setFloat('ink', 0.12); m.tail = this.mesh('tail', tailShape(), 'toon', root, 'tail') })
    queue.push(() => {
      // The sky goes round the captain, and the water lies under everything and is scrolled.
      const sky = ball(28, 18, white); for (let i = 0; i < sky.positions.length; i++) sky.positions[i]! *= 30; m.sky = this.mesh('sky', sky, 'sky', root); m.sky.position.y = EYE; m.sky.alwaysSelectAsActiveMesh = true
      m.water = this.mesh('water', this.sea(), 'water', root); m.water.alwaysSelectAsActiveMesh = true; (m.water.material as ShaderMaterial).backFaceCulling = false
      const palace = this.mesh('palace', palaceShape(), 'toon', world, 'far'); palace.position.set(0, LEVEL - 0.3, GUIDED3D_PATH_TICKS / 15 + 78); palace.scaling.setAll(1.55)
    })
    queue.push(() => {
      const tick = [290, 560, 870, 1130, 1380, 1630]; this.many('arches', archShape(), 'many', tick.map((t, i) => ({ at: [guided3dPoint(t).x, guided3dPoint(t).y - 0.5, guided3dPoint(t).z] as V3, size: 1.2 + 0.1 * (i % 3), tint: i % 2 ? [1, 0.82, 1.15, 0] : [1, 1, 1, 0] })))
      const reef: { at: V3; axes: [V3, V3, V3]; size: number; tint: number[] }[] = [], hues = ['#ff4fa3', '#ff8a3c', '#a94bff', '#2fd3ff', '#ffd03a', '#ff6fd0'].map(rgb)
      for (let i = 0; i < 96; i++) { const z = -14 + dice(i) * 160, side = i % 2 ? 1 : -1, x = guided3dPoint(z * 15).x + side * (11.5 + dice(i + 40) ** 2 * 38), a = dice(i + 80) * 6.3, c = Math.cos(a), s = Math.sin(a); if (z > 118 && Math.abs(x) < 20) continue; reef.push({ at: [x, LEVEL, z], axes: [[c, 0, s], [0, 1, 0], [-s, 0, c]], size: 0.55 + dice(i + 120) * 1.25, tint: [...hues[i % 6]!, 0.06] }) }
      this.many('coral', coralShape(1), 'many', reef.filter((_, i) => i % 3)); this.many('coral-2', coralShape(23), 'many', reef.filter((_, i) => i % 3 === 0))
      const buoys: typeof reef = []; for (let z = 4; z < 134; z += 6.5) for (const side of [-1, 1]) buoys.push({ at: [guided3dPoint(z * 15).x + side * 6.4, LEVEL + 0.5, z], axes: IDENTITY, size: 0.5, tint: [...rgb(RAINBOW[Math.round(z / 6.5) % 7]!), 0.25] }); this.many('buoys', buoyShape(), 'many', buoys)
    })
    queue.push(() => {
      m.boss = this.mesh('boss', bossShape(), 'creature', world); m.head = this.mesh('head', headShape(), 'creature', m.boss); m.head.position.set(...BOSS[0]!.at); m.jaw = this.mesh('jaw', jawShape(), 'creature', m.head, 'head'); m.jaw.position.set(...JAW); m.bossPupils = this.mesh('boss-pupils', pupilShape(BOSS_EYES, 0.27, 0.41), 'toon', m.head, 'toon')
      const neck = along(BOSS, COLLAR_AT); m.bossCollar = this.mesh('boss-collar', collarShape(neck.r * 1.32), 'toon', m.boss, 'collar'); m.bossCollar.position.set(...neck.at); this.face(m.bossCollar, neck.ahead, [0, 1, 0])
      for (const [look, key] of [['boss', 'boss'], ['head', 'boss']] as const) { const p = this.paints.get(look)!, c = PALETTE[key]; p.setVector3('back', new Vector3(...c.back)); p.setVector3('belly', new Vector3(...c.belly)); p.setVector3('fin', new Vector3(...c.fin)); p.setFloat('happy', 0) }
    })
    queue.push(() => {
      m.pod = this.mesh('pod', podShape(), 'toon', world, 'pod'); m.station = this.mesh('station', stationShape(), 'toon', world, 'toon'); m.stationCollar = this.mesh('station-collar', collarShape(2.1), 'toon', world, 'collar')
      m.pickets = this.crowd('pickets', picketShape(), 'creatures', 72); const p = this.paints.get('pickets')!, c = PALETTE.asleep; p.setVector3('back', new Vector3(...c.back)); p.setVector3('belly', new Vector3(...c.belly)); p.setVector3('fin', new Vector3(...c.fin)); m.pupils = this.crowd('pupils', pupilShape(PICKET_EYES, 0.14, 0.21), 'many', 72); m.hearts = this.crowd('hearts', heartShape(), 'many', 72); m.burrs = this.crowd('burrs', burrShape(), 'many', 72)
      const quad = this.card(1, 1); for (let i = 1; i < 12; i += 3) quad.positions[i]! -= 0.5; m.dabs = this.crowd('dabs', quad, 'dab', 260, true); m.dabs.mesh.alphaIndex = 50; m.aim = this.crowd('aim', quad, 'aim', 6, true); m.aim.mesh.alphaIndex = 90
    })
    queue.push(() => {
      // The picture bends with the desk.
      const s: Shape = { positions: [], normals: [], uvs: [], colors: [], indices: [] }, n = 24; for (let i = 0; i <= n; i++) for (const u of [0.06, 0.94]) { s.positions.push(...deskPoint((i / n * 2 - 1) * DESK.screen, u, 0.006)); s.normals.push(0, 1, 0); s.uvs.push(i / n, (u - 0.06) / 0.88); s.colors.push(1, 1, 1, 1) } for (let i = 0; i < n; i++) { const a = i * 2; s.indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) }
      m.desk = this.mesh('desk', s, 'page', root); this.picture = new DynamicTexture('princess-desk', { width: DESK_SIZE.wide, height: DESK_SIZE.high }, this.scene, true, Texture.TRILINEAR_SAMPLINGMODE); this.picture.anisotropicFilteringLevel = 4; this.paints.get('desk')!.setTexture('page', this.picture); this.textures.push(this.picture); m.desk.alphaIndex = 10
      m.crew = [...CREW, { id: 'lilt', ...LILT }].map(c => { const tall = c.tall * ('at' in c ? 1 : 1.08), mesh = this.mesh(c.id, this.card(tall, tall), 'page', root, c.id); mesh.setEnabled(false); mesh.alphaIndex = 'at' in c ? 30 : 20; if ('at' in c) mesh.position.set(...c.at); else { const at = crewPlace(c); mesh.position.set(at[0], at[1] + c.foot, at[2]) } mesh.rotation.y = Math.atan2(mesh.position.x, mesh.position.z); void this.portrait(mesh, c.id, tall); return mesh }); this.paints.get('lilt')!.setVector4('how', new Vector4(1, 1, 1, 0))
    })
    queue.push(() => { this.made = m as Made; this.still() })
  }
  /** The finished pieces are made a few at a time, out of sight, and then all of them are put on at once. */
  private fit(set: Finished) {
    const { root, world, fitting } = this, f: Partial<Fine> = {}, m: Partial<Made> = {}, paints = new Map<string, ShaderMaterial>(), made: Mesh[] = [], SEEN = new Vector4(0.80, 55, 430, 0)
    const own = (mesh: Mesh, name: string, paint: ShaderMaterial) => { mesh.metadata = { seenFrom: 1000 }; mesh.hasVertexAlpha = false; mesh.isPickable = false; mesh.material = paint; paints.set(name, paint); made.push(mesh); return mesh }
    const piece = (name: PieceName, look: Look, to: TransformNode, inside = false) => { const mesh = new Mesh('princess-fine-' + name, this.scene); dressMesh(mesh, set.shapes.get(name)!); mesh.parent = to; const paint = this.looks.make(look, 'fine-' + name, inside, set.pictures.get(name)!); if (!inside) paint.setVector4('haze', SEEN); mesh.setEnabled(false); return own(mesh, name, paint) }
    const crowd = (name: PieceName, look: Look, most: number) => { const mesh = piece(name, look, world); mesh.alwaysSelectAsActiveMesh = true; return new Crowd(mesh, most) }
    fitting.push(() => { m.bridge = piece('bridge', 'plain', root, true); this.steady(m.bridge); this.steady(piece('deck', 'plain', root, true)) }, () => { const seat = piece('seat', 'plain', root, true); this.steady(seat); piece('posts', 'plain', root, true) }, () => { m.hull = piece('bow', 'plain', root, true); this.steady(m.hull); piece('stern', 'plain', root, true); m.tail = piece('tail', 'painted', root, true) })
    fitting.push(() => {
      const dome = heavenShape(30, 620, dice), sky = new Mesh('princess-fine-sky', this.scene), data = new VertexData(); data.positions = dome.positions; data.uvs = dome.uvs; data.colors = dome.colors; data.indices = dome.indices; data.applyToMesh(sky); sky.parent = root; sky.position.y = EYE; sky.alwaysSelectAsActiveMesh = true; sky.setEnabled(false); m.sky = own(sky, 'sky', this.looks.make('heaven', 'fine-sky', true, set.pictures.get('sky')!))
      const round = MOON.az * Math.PI / 180, up = MOON.el * Math.PI / 180, far: V3 = [Math.sin(round) * Math.cos(up), Math.sin(up), Math.cos(round) * Math.cos(up)], sea = this.sea(), water = new Mesh('princess-fine-water', this.scene), flat = new VertexData(); flat.positions = sea.positions; flat.indices = sea.indices; flat.applyToMesh(water); water.parent = root; water.alwaysSelectAsActiveMesh = true; water.setEnabled(false); m.water = own(water, 'water', this.looks.make('mirror', 'fine-water', false, set.pictures.get('sky')!).setVector3('moon', new Vector3(...far)))
      const moon = piece('moon', 'plain', root, true); moon.position.set(far[0] * MOON.far, EYE + far[1] * MOON.far, far[2] * MOON.far); moon.scaling.setAll(Math.tan(MOON.wide / 2 * Math.PI / 180) * MOON.far); this.face(moon, far)
      f.leviathan = piece('leviathan', 'painted', root, true); f.leviathan.scaling.setAll(26); paints.get('leviathan')!.setFloat('happy', 1).setVector4('haze', new Vector4(0.45, 0, 1, 0))
    })
    fitting.push(() => { f.arches = crowd('arch', 'plainMany', 4); const spans = crowd('span', 'plainMany', 3); spans.begin(); for (const p of ESTUARY.spans) this.stand(spans, p); spans.end(); f.reef = (['reef-a', 'reef-b', 'reef-c'] as const).map(n => crowd(n, 'plainMany', 24)); f.reefFar = crowd('reef-far', 'plainMany', 110); f.kelp = crowd('kelp', 'paintedMany', 48); f.buoys = crowd('buoy', 'paintedMany', 44) })
    fitting.push(() => { m.boss = piece('seahorse', 'painted', world) }, () => {
      m.head = piece('seahorse-head', 'painted', m.boss!); m.head.position.set(...BOSS[0]!.at); m.jaw = piece('seahorse-jaw', 'painted', m.head); m.jaw.position.set(...JAW); const neck = along(BOSS, COLLAR_AT); m.bossCollar = piece('collar', 'painted', m.boss!); m.bossCollar.position.set(...neck.at); this.face(m.bossCollar, neck.ahead, [0, 1, 0])
      m.stationCollar = m.bossCollar.clone('princess-fine-station-collar', world, true); m.stationCollar.rotationQuaternion = null; m.stationCollar.rotation.set(Math.PI / 2, 0, 0); m.stationCollar.setEnabled(false); made.push(m.stationCollar)
      m.pod = piece('pod', 'painted', world); m.station = piece('tower', 'painted', world); m.station.scaling.setAll(SIZES.station); m.pickets = crowd('picket', 'paintedMany', 40); f.far = crowd('picket-far', 'paintedMany', 72); f.harness = crowd('harness', 'paintedMany', 72)
      f.wing = WING.map(w => ({ mesh: piece(w.name, 'painted', world), at: [...w.at] as V3 }))
    })
    f.pilots = []; f.cats = null; if (set.crew) {
      const { crew } = set; for (const c of CREW) fitting.push(() => {
        const p = crew.pilots.get(c.id)!, at = crewPlace(c), mesh = new Mesh('princess-fine-' + c.id, this.scene), paint = this.looks.make('crewed', 'fine-' + c.id, true, set.pictures.get(c.id)!), work = new AtWork(c.id, p.rest); dressMesh(mesh, p); mesh.setVerticesData('joint', p.joints, false, 4); mesh.setVerticesData('much', p.weights, false, 4); mesh.parent = root; mesh.position.set(...at); mesh.rotation.y = Math.atan2(-at[0], -at[2]); mesh.setEnabled(false)
        // Wherever her hands go.
        mesh.setBoundingInfo(new BoundingInfo(new Vector3(-0.9, 0, -0.5), new Vector3(0.9, 2.3, 0.8))); paint.setFloat('fill', 0.8); paint.onBindObservable.add(() => paint.getEffect().setFloatArray4('bones', work.rows)); own(mesh, 'fine-' + c.id, paint); f.pilots!.push({ id: c.id, mesh, paint, work, last: 0 })
      })
      fitting.push(() => { const mesh = new Mesh('princess-fine-cats', this.scene); dressMesh(mesh, crew.cats); mesh.parent = root; mesh.setEnabled(false); f.cats = own(mesh, 'cats', this.looks.make('painted', 'fine-cats', true, set.pictures.get('cats')!).setFloat('fill', 0.8)) })
    }
    let tries = 0; const wear = () => {
      if (!this.made) { this.ready() } if (++tries < 400 && !made.every(mesh => mesh.isReady(true))) { fitting.unshift(wear); return }
      for (const mesh of this.stood) mesh.dispose(); this.stood = []; for (const [name, paint] of this.paints) if (!KEPT.includes(name)) paint.dispose(); else paints.set(name, paint); this.paints = paints
      for (const mesh of made) if (!mesh.hasThinInstances) mesh.setEnabled(true); this.made = { ...this.made!, ...m, bossPupils: null, pupils: null } as Made; this.fine = { ...f, laid: -1000 } as Fine; if (f.pilots!.length) { for (const mesh of this.made.crew) if (!mesh.name.endsWith('lilt')) { paints.delete(mesh.name.slice(9)); mesh.dispose(false, true) } this.made.crew = this.made.crew.filter(mesh => !mesh.isDisposed()) }
      for (const id of FACES) { const mesh = this.made.crew.find(c => c.name === 'princess-' + id); if (!mesh) continue; const face = set.pictures.get(id)!, { width, height } = face.getBaseSize(); (mesh.material as ShaderMaterial).setTexture('page', face); mesh.scaling.x = width / height; mesh.setEnabled(true) }
      this.looks.air.set(0.585, 0.398, 0.540); this.still()
    }; fitting.push(wear)
  }
  private steady(mesh: Mesh) { mesh.alwaysSelectAsActiveMesh = true }
  private stand(crowd: Crowd, p: Place) { const c = Math.cos(p.turn), s = Math.sin(p.turn); crowd.add([...p.at], [[c, 0, -s], [0, 1, 0], [s, 0, c]], p.size, [1, dice(p.at[0] + p.at[2]), 0], 0) }
  /** Only what is near enough is stood in the water, and only what is close has every branch. */
  private lay(z: number) {
    const f = this.fine!; f.laid = z; const all = [f.arches, ...f.reef, f.reefFar, f.kelp, f.buoys]; for (const c of all) c.begin()
    for (const p of ESTUARY.arches) if (p.at[2] > z - 24) this.stand(f.arches, p); for (const p of ESTUARY.buoys) if (p.at[2] > z - 12 && p.at[2] < z + 62) this.stand(f.buoys, p); for (const p of ESTUARY.kelp) if (p.at[2] > z - 12 && p.at[2] < z + 74) this.stand(f.kelp, p)
    for (const p of ESTUARY.reef) { const far = p.at[2] - z; if (far > -14 && far < 120) this.stand(far < 24 ? f.reef[p.kind]! : f.reefFar, p) } for (const c of all) c.end()
  }
  /** What never moves need not be asked where it is. */
  private still() { for (const mesh of [this.made!.bridge, this.made!.hull, this.made!.desk]) mesh.alwaysSelectAsActiveMesh = true }
  /** One of the crew, as Kind Robots drew her, standing where she works. */
  private async portrait(mesh: Mesh, id: string, tall: number) {
    for (const from of FROM) try {
      const answer = await fetch(from + id + '.webp', { credentials: 'omit' }); if (!answer.ok || !/^image\//.test(answer.headers.get('content-type') ?? '')) continue
      const url = URL.createObjectURL(await answer.blob()); this.urls.push(url); if (mesh.isDisposed()) return
      const texture = new Texture(url, this.scene, false, true, Texture.TRILINEAR_SAMPLINGMODE, () => { if (mesh.isDisposed() || this.fine) return; const { width, height } = texture.getBaseSize(); mesh.scaling.x = width / height; mesh.setEnabled(true) }); texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE; texture.anisotropicFilteringLevel = 4; this.textures.push(texture); (mesh.material as ShaderMaterial).setTexture('page', texture); void tall; return
    } catch { /* the next place, then */ }
  }
  private face(mesh: TransformNode, way: V3, up: V3 = UP) { const [x, y, z] = facing(way, up), m = Matrix.FromValues(x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, 0, 0, 0, 1); mesh.rotationQuaternion = Quaternion.FromRotationMatrix(m) }

  // ---- The page's own buttons
  private dress() {
    const { hud } = this; hud.className = 'princess-hud'; hud.hidden = true; const tips = document.createElement('p'); tips.textContent = matchMedia('(pointer: coarse)').matches ? 'Point with a finger to fire' : 'Point and hold to fire · right button charges · X shields · B looks back at the crew'
    const row = document.createElement('div'), button = (label: string, act?: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (act) b.addEventListener('click', () => { act(); this.canvas.focus() }); row.append(b); return b }, hold = (b: HTMLButtonElement, what: 'charge' | 'shield') => { const set = (on: boolean) => () => { this.flat.held[what] = on }; b.addEventListener('pointerdown', set(true)); for (const end of ['pointerup', 'pointercancel', 'pointerleave', 'blur'] as const) b.addEventListener(end, set(false)); b.addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') set(true)() }); b.addEventListener('keyup', set(false)) }
    hold(button('Charge'), 'charge'); hold(button('Shield'), 'shield'); this.lookBack = button('See the crew', () => { this.flat.back = !this.flat.back }); this.lookBack.setAttribute('aria-pressed', 'false'); this.tips = tips; hud.append(tips, row); this.canvas.parentElement?.append(hud)
  }

  // ---- In and out
  enter() { this.ready(); this.flat.home(); this.settled = 0; this.turned = false }
  look(yaw: number, tilt: number) { this.flat.turn(yaw, tilt) }
  /** The headset's own middle moved: the chair goes where they sit now. */
  recentred() { this.settled = 0; this.turned = true }
  headset(hands: readonly BridgeHand[]) { this.hands = [...hands] }
  private press(id: ButtonId) {
    const { flight } = this; if (this.gunSide && this.worn) this.acts.haptic(this.gunSide, 0.5)
    // In the middle of a flight, what would end it is asked about once.
    if ((id === 'go' || id === 'leave') && flight.stage === 'flying' && this.sure?.id !== id) { this.sure = { id, until: this.time + 3 }; return } this.sure = null
    if (id === 'leave') { this.acts.leave(); return }
    if (id === 'calm') { this.kept.calm = !this.kept.calm; flight.setCalm(this.kept.calm); this.keep() } else if (id === 'sound') { this.kept.sound = !this.kept.sound; this.sound?.setOn(this.kept.sound); this.keep() }
    else { this.lines = []; this.line = null; if (flight.stage === 'downed') flight.retry(); else { flight.start(); this.friends = []; this.joy = this.podFree = this.stationFree = this.collarOff = 0 } this.ages.clear(); this.flat.back = false }
  }
  private get gunSide() { return this.hands.find(h => h.side === this.gun)?.side ?? null }
  private keep() { try { this.acts.store?.setItem(KEY, JSON.stringify(this.kept)) } catch { /* for this visit, then */ } }
  private say(line: Line) { if (!this.line) { this.line = line; this.lineFor = 0 } else this.lines = [line] }

  // ---- Every frame
  update(inside: boolean, camera: Camera | null, seconds: number, worn: boolean, awake: boolean) {
    if (inside !== this.inside) { this.inside = inside; this.root.setEnabled(inside); if (inside) this.ready(); else this.away() }
    // Made a piece at a time while they walk up to the gate.
    if (!inside) { if (++this.frame % 4 === 0) { if (this.queue.length) this.queue.shift()!(); else if (this.made) this.fitting.shift()?.() } return }
    if (!camera || !this.made) return; if (this.fitting.length && ++this.frame % 2 === 0) this.fitting.shift()!()
    this.worn = worn; this.hud.hidden = worn; this.flat.awake = !worn
    if (!awake) { void this.context?.suspend(); return } if (this.context?.state === 'suspended') void this.context.resume()
    if (!this.context && (worn || navigator.userActivation?.hasBeenActive)) try { this.context = new AudioContext(); this.sound = new BridgeSound(this.context); this.sound.setOn(this.kept.sound) } catch { /* a quiet flight */ }
    this.time += seconds; this.looks.time = this.time; this.looks.calm = this.kept.calm ? 1 : 0
    const input = worn ? this.wearing(camera, seconds) : this.paging(camera, seconds)
    // On the page, looking back at the crew holds the flight still.
    this.flight.step(!worn && this.flat.back ? 0 : seconds, input); for (const e of this.flight.events.splice(0)) this.hear(e)
    const { flight } = this; this.sound?.update(flight.stage !== 'flying' ? 0 : flight.state.phase === 'boss' ? 2 : 1, flight.stage === 'flying' ? flight.state.charge / 60 : 0)
    this.talk(seconds); this.draw(seconds); this.canvas.dataset.princessStage = flight.stage === 'flying' ? flight.state.phase : flight.stage
  }
  private paging(camera: Camera, seconds: number): Input {
    const near = this.flight.state.phase !== 'flight'; this.flat.bias = near ? 0.2 : 0; this.flat.lift = near ? 0.1 : 0; const s = this.flat.step(seconds); this.lens ??= { camera, fov: camera.fov }; camera.fov = this.flat.fov; this.root.position.set(...this.origin); this.root.rotation.y = 0; this.holdEyes(camera); this.deskOver = s.over; this.lookBack?.setAttribute('aria-pressed', String(this.flat.back)); if (this.lookBack) this.lookBack.textContent = this.flat.back ? 'Eyes ahead' : 'See the crew'
    if (this.tips) this.tips.hidden = this.flight.stage === 'flying' && this.flight.since > 7
    if (s.press) this.press(s.press); return { aim: s.way, fire: s.fire, charge: s.charge, shield: s.shield }
  }
  /** On the page the eyes are the captain's, whatever the camera's keys and mouse just did. */
  holdEyes(camera: Camera) { if (this.worn || !this.inside) return; const eyes = camera as Camera & { rotationQuaternion?: unknown; rotation?: Vector3 }; eyes.position.set(this.origin[0], this.origin[1] + EYE + this.flat.rise * 0.42, this.origin[2] - this.flat.rise * 0.4); if (eyes.rotationQuaternion) eyes.rotationQuaternion = null; eyes.rotation?.set(-this.flat.pitch, this.flat.yaw, 0) }
  private wearing(camera: Camera, seconds: number): Input {
    const at = camera.globalPosition, ahead = camera.getForwardRay(1).direction
    // The chair comes to whoever sits down, however tall they are, and then it stays.
    if (this.settled < 1.2 && at.y - this.origin[1] > 0.3) { const first = this.settled === 0; this.settled += seconds; const k = first ? 1 : Math.min(1, seconds * 5), p = this.root.position; p.x += (at.x - p.x) * k; p.z += (at.z - p.z) * k; p.y += (at.y - EYE - p.y) * k; if (first) this.root.rotation.y = this.turned ? Math.atan2(ahead.x, ahead.z) : 0 }
    const turn = this.root.rotation.y, c = Math.cos(turn), s = Math.sin(turn), p = this.root.position, own = (v: Vector3): V3 => { const x = v.x - p.x, z = v.z - p.z; return [x * c - z * s, v.y - p.y, x * s + z * c] }, way = (v: Vector3): V3 => [v.x * c - v.z * s, v.y, v.x * s + v.z * c]
    const free = this.hands.filter(h => !h.busy); for (const h of free) if ((h.trigger || h.grip) && h.side !== this.gun && !free.some(o => o.side === this.gun && (o.trigger || o.grip))) this.gun = h.side
    const hand = free.find(h => h.side === this.gun) ?? free[0], shield = free.some(h => h.shield); if (!hand) { this.deskOver = null; this.held.trigger = true; return { aim: [0, 0, 1], fire: false, charge: false, shield } }
    const from = own(hand.from), d = way(hand.ahead), over = buttonAt(deskHit(from, d), 0.02); this.deskOver = over
    // What was pressed on a button stays the button's until it is let go.
    if (hand.trigger && !this.held.trigger) { this.pressing = over !== null; if (over) this.press(over) } if (!hand.trigger) this.pressing = false; this.held.trigger = hand.trigger
    return { aim: minus(plus(from, d, 75), EYES), fire: hand.trigger && !this.pressing, charge: hand.grip, shield }
  }

  // ---- What happened, in sparks, words and shakes
  private puff(at: V3, n: number, kind: number | 'mix', colors: readonly string[], speed: number, size: number, life = 0.8) { for (let i = 0; i < n && this.dabs.length < 230; i++) { const r = () => Math.random() * 2 - 1, v: V3 = [r(), r(), r()], l = Math.hypot(...v) || 1, k = speed * (0.35 + Math.random()) / l; this.dabs.push({ at: [...at], go: [v[0] * k, v[1] * k, v[2] * k], age: 0, life: life * (0.6 + Math.random() * 0.7), size: size * (0.6 + Math.random() * 0.8), grow: -0.4, kind: kind === 'mix' ? i % 2 : kind, color: rgb(colors[i % colors.length]!), turn: r() * 0.5, spin: r() * 2.5 }) } }
  private hear(e: Event) {
    this.sound?.hear(e); const buzz = (k: number) => { for (const h of this.hands) this.acts.haptic(h.side, k) }, one = (k: number) => this.acts.haptic(this.gun, k), { flight } = this
    switch (e.kind) {
      case 'say': this.say(e.line); break
      case 'shot': one(e.big ? 0.9 : 0.18); break
      case 'struck': this.puff(e.at, 3, 'mix', ['#ffe23d', '#ffffff', '#ff8fd0'], 5, 0.5, 0.35); if (e.what === 'boss' || e.what === 'boss-collar') this.bossHit = 0.12; for (const t of flight.state.targets) if (t.x === e.at[0] && t.z === e.at[2]) this.jolts.set(t.id, 0.14); break
      case 'blocked': this.puff(e.at, 7, 1, ['#8ff0ff', '#ffffff'], 6, 0.6, 0.4); break
      case 'freed': this.puff(e.at, e.what === 'picket' ? 16 : 34, 'mix', RAINBOW, e.what === 'picket' ? 7 : 11, 0.9, 1); one(0.6); if (e.what === 'picket') this.friends.push({ at: [...e.at], way: [0, 0.4, -1], joy: 0, slot: this.friends.filter(f => f.awake).length, age: 0, awake: true }); break
      case 'hurt': this.hurt = 1; this.shake = this.kept.calm ? 0 : 0.35; buzz(1); break
      case 'shielded': buzz(0.5); break
      case 'boss': case 'phase': buzz(0.7); break
      case 'won': buzz(1); this.best = betterSave(this.best, flight.save()); keepSave(this.acts.store, this.best); for (let i = 0; i < 6; i++) this.puff([flight.state.ship.x + (i - 2.5) * 4, flight.state.ship.y + 3 + i % 2 * 3, flight.state.ship.z + 15], 16, 'mix', RAINBOW, 9, 1.2, 2.2); break
      case 'checkpoint': case 'downed': { const save = betterSave(this.best, { ...flight.save(), checkpoint: this.best.checkpoint }); this.best = save; keepSave(this.acts.store, save); break }
      default: break
    }
  }
  private talk(seconds: number) { this.lineFor += seconds; const { line } = this; if (line && this.lineFor > (this.lines.length ? 2.4 : 0) + Math.min(3.6, line.text.length * 0.035) && this.lines.length) { this.line = this.lines.shift()!; this.lineFor = 0 } }

  // ---- Where everything is
  private draw(seconds: number) {
    const m = this.made!, { flight, time, fine } = this, { state } = flight, ship: V3 = [state.ship.x, state.ship.y, state.ship.z], going = flight.stage === 'flying' && state.phase === 'flight', fade = (v: number, to: number, k: number) => v + (to - v) * (1 - Math.exp(-seconds * k))
    this.shake = Math.max(0, this.shake - seconds); this.hurt = Math.max(0, this.hurt - seconds * 1.6); this.bossHit = Math.max(0, this.bossHit - seconds)
    // The estuary comes past the chair, never turning.
    const w = this.world.position; w.set(EYES[0] - ship[0] * SCALE + Math.sin(time * 71) * this.shake * 0.25, EYES[1] - ship[1] * SCALE + Math.sin(time * 83) * this.shake * 0.25, EYES[2] - ship[2] * SCALE)
    m.water.position.set(0, EYES[1] + (LEVEL - ship[1]) * SCALE, 0); const turn = this.root.rotation.y; this.looks.home.set(Math.cos(turn), Math.sin(turn), 0, 0); this.paints.get('water')!.setVector3('drift', fine ? w : new Vector3(this.root.position.x + w.x, 0, this.root.position.z + w.z))
    const swim = (name: string, far: number, late: number, at: number, bend: number) => this.paints.get(name)!.setVector4('swim', new Vector4(far, late, at, bend)), sore = new Vector4(1, 0.15, 0.35, this.hurt * (this.kept.calm ? 0.16 : 0.38))
    if (!fine) { swim('tail', 1.5, 1.6, time * 1.1, 1); swim('pickets', 0.2, 2.4, time * 5, 1); swim('boss', 0.42, 5, time * 0.9, 1); this.paints.get('bridge')!.setVector4('flash', sore) }
    else {
      swim('tail', 1.5, 1.6, time * 1.1, 0); for (const name of ['picket', 'picket-far']) swim(name, 0.26, 2.4, time * 4.4, 0); swim('seahorse', 0.22, 5, time * 0.9, 0.42); swim('seahorse-head', 0.14, 4, time * 1.2, 0); swim('kelp', 1.5, 0, time * 0.45, 0); swim('leviathan', 0.55, 3, time * 0.4, 0); for (const name of ['bridge', 'deck', 'seat', 'posts', 'bow']) this.paints.get(name)!.setVector4('flash', sore)
      if (Math.abs(ship[2] - fine.laid) > 1.5) this.lay(ship[2]); this.company(fine, ship, time, state.phase !== 'flight')
    }

    // Who is out there.
    m.pickets.begin(); m.pupils?.begin(); fine?.far.begin(); fine?.harness.begin(); const swimmer = (at: V3, way: V3, size: number, joy: number, who = 0) => {
      const axes = facing([-way[0], -way[1], -way[2]]); if (fine) { const tint = [1, dice(who), 0], big = size * SIZES.picket; (Math.hypot(...minus(at, ship)) < 13 ? m.pickets : fine.far).add(at, axes, big, tint, joy); if (joy < 0.02) fine.harness.add(at, axes, big, tint, 0); return }
      m.pickets.add(at, axes, size, joy > 0 ? [1, 1, 1] : rgb('#6a35d8'), joy); if (joy > 0.5) m.pupils?.add(at, axes, size, [1, 1, 1], 0) }
    for (const t of state.targets) {
      if (t.kind !== 'picket') continue; const age = this.ages.get(t.id) ?? 0; this.ages.set(t.id, age + seconds)
      if (!t.alive) { if (age < 900) { this.ages.set(t.id, 1000); if (t.hp > 0) this.friends.push({ at: [t.x, t.y, t.z], way: [Math.sign(t.x - ship[0]) * 0.5, 0.2, -1], joy: 0, slot: 0, age: 0, awake: false }) } continue }
      // They come in from a way off rather than out of nothing.
      const k = (1 - soft(Math.min(1, age / 1.1))) ** 1.5, side = Math.sign(t.x - ship[0]) || 1, jolt = this.jolts.get(t.id) ?? 0; if (jolt > 0) this.jolts.set(t.id, jolt - seconds)
      const at: V3 = [t.x + side * k * 14, t.y + k * 9, t.z + k * 26]; swimmer(at, k > 0.02 ? [-side * 0.6, -0.3, -1] : [ship[0] - t.x, ship[1] - t.y, ship[2] - t.z], 1 + jolt * 2, 0)
    }
    const won = flight.stage === 'freed', boss = state.targets.find(t => t.kind === 'boss'), rest = offsetAlongRail(GUIDED3D_PATH_TICKS, 0, 2.4, 22), here: V3 = boss ? [boss.x, boss.y, boss.z] : [rest.x, rest.y, rest.z]
    this.friends = this.friends.filter(f => f.awake || f.age < 3.5)
    for (const f of this.friends) {
      f.age += seconds; f.joy = f.awake ? Math.min(1, f.age * 2.2) : 0
      // Free, they swim along beside the ship, and at the end round whoever they came for.
      const n = f.slot, a = time * (0.16 + 0.03 * (n % 3)) * (n % 2 ? 1 : -1) + n * 2.4, to: V3 = !f.awake ? [f.at[0] + f.way[0] * 9, f.at[1] + 2, f.at[2] - 12] : won ? [here[0] + Math.sin(a * 2.2) * (11 + n % 4 * 2), here[1] + Math.sin(a * 3 + n) * 4.5 + 1.5, here[2] + 7 + Math.cos(a * 2.2) * (8 + n % 3)] : [ship[0] + (n % 2 ? 1 : -1) * (8.5 + (n * 1.7) % 7 + Math.sin(a * 2) * 1.1), ship[1] - 0.8 + (n * 2.3) % 6 + Math.sin(a * 3) * 0.7, ship[2] + 3.5 + (n * 3.1) % 8 + Math.cos(a * 2) * 1.2]
      const pull = f.awake ? Math.min(1, f.age / 1.2) * 1.5 : 1.2, before = f.at; f.at = before.map((v, i) => fade(v, to[i]!, pull)) as V3; const go = minus(f.at, before), l = Math.hypot(...go); if (l > 1e-5) f.way = f.way.map((v, i) => fade(v, go[i]! / l + (i === 2 && f.awake && !won ? 0.8 : 0), 4)) as V3
      if (Math.hypot(...f.way) < 0.1) f.way = [0, 0, 1]; swimmer(f.at, f.way, 0.72 + 0.1 * (n % 3), f.joy, n)
    }
    m.pickets.end(); m.pupils?.end(); fine?.far.end(); fine?.harness.end()

    // The seahorse waits under the water until the ship is nearly there.
    const near = clamp((state.pathTick - 1380) / 380, 0, 1), up = soft(near); this.joy = won ? Math.min(1, this.joy + seconds * 0.5) : 0; this.collarOff = won ? this.collarOff + seconds : 0
    m.boss.setEnabled(near > 0); if (near > 0) {
      m.boss.position.set(here[0], here[1] - (1 - up) * 15, here[2]); m.boss.rotation.y = Math.sin(time * 0.4) * 0.03; const warn = flight.warned, flash = this.bossHit > 0 && state.bossPhase < 3 ? 0.35 : 0
      const head: V3 = plus([m.boss.position.x, m.boss.position.y, m.boss.position.z], BOSS[0]!.at), way = minus(ship, head), yaw = Math.atan2(way[0], way[2]) + Math.PI, tilt = Math.atan2(way[1], Math.hypot(way[0], way[2])), idle = Math.sin(time * 0.9) * 0.06
      m.head.rotationQuaternion = null; m.head.rotation.set(tilt * 0.8 + idle - this.mouth * 0.16, yaw + 0.62 * (1 - this.mouth) * (won ? 0.5 : 1) + Math.sin(time * 0.55) * 0.07 + (won ? Math.sin(time * 1.7) * 0.06 : 0), won ? Math.sin(time * 1.1) * 0.16 : Math.sin(time * 0.43) * 0.05)
      this.mouth = fade(this.mouth, warn ? 1 : won ? 0.35 + 0.25 * Math.sin(time * 3) : 0.08, 9); m.jaw.rotation.x = this.mouth * 0.52; m.bossPupils?.setEnabled(this.joy > 0.3)
      for (const k of fine ? ['seahorse', 'seahorse-head', 'seahorse-jaw'] : ['boss', 'head']) { const p = this.paints.get(k)!; p.setFloat('happy', soft(this.joy)); p.setVector4('flash', warn ? new Vector4(1, 0.55, 0.9, this.kept.calm ? 0.22 : 0.22 + 0.2 * Math.sin(time * 26)) : new Vector4(1, 1, 1, flash)) }
      const hot = state.bossPhase === 3 && !won; m.bossCollar.setEnabled(this.collarOff < 1.6); m.bossCollar.scaling.setAll(((hot ? 1.06 + 0.06 * Math.sin(time * 7) : 1) + this.collarOff * 1.3) * (fine ? NECK : 1)); this.paints.get('collar')!.setVector4('flash', this.bossHit > 0 && hot ? new Vector4(1, 1, 1, 0.6) : new Vector4(1, 0.95, 0.5, hot ? 0.16 + 0.14 * Math.sin(time * 7) : 0))
    }
    // The pod in its coil, and then beside the ship.
    const pod = state.targets.find(t => t.kind === 'pod'), held: V3 = [here[0] + 2.4, here[1] - 0.4 - (1 - up) * 15, here[2] - 1.2]; this.podFree = state.rescuedPod && flight.stage !== 'ready' ? this.podFree + seconds : 0; const pk = soft(Math.min(1, this.podFree / 2.5)), beside: V3 = [ship[0] - 5.6 + Math.sin(time * 0.7) * 0.5, ship[1] + 0.9 + Math.sin(time * 1.1) * 0.4, ship[2] + 9]
    m.pod.setEnabled(near > 0); m.pod.position.set(...held.map((v, i) => v + (beside[i]! - v) * pk + (i === 1 ? Math.sin(pk * Math.PI) * 4 : 0)) as V3); m.pod.rotation.set(0, Math.sin(time) * 0.2, Math.sin(time * 1.3) * 0.1 + pk * 6.283); m.pod.scaling.setAll(1.35 * (fine ? SIZES.pod : 1) + (this.jolts.get('pearl-pod') ?? 0) * 2); const pj = this.jolts.get('pearl-pod') ?? 0; if (pj > 0) this.jolts.set('pearl-pod', pj - seconds); this.paints.get('pod')!.setVector4('flash', new Vector4(1, 0.6, 0.9, state.bossPhase === 2 && pod?.alive ? 0.16 + 0.14 * Math.sin(time * 6) : 0))
    // The station is where it always was.
    const s0 = offsetAlongRail(GUIDED3D_STATION_TICK, 0, -0.4, 16), station = state.targets.find(t => t.kind === 'station'), sp: V3 = station ? [station.x, station.y, station.z] : [s0.x - 5, s0.y + 0.8, s0.z]; this.stationFree = state.rescuedStation ? this.stationFree + seconds : 0
    m.station.setEnabled(sp[2] > ship[2] - 30); m.station.position.set(sp[0], sp[1] + Math.sin(time * 0.8) * 0.15 + soft(Math.min(1, this.stationFree / 6)) * 3, sp[2]); m.station.rotation.y = time * (this.stationFree ? 0.7 : 0.12); const locked = !state.rescuedStation; m.stationCollar.setEnabled(m.station.isEnabled(false) && this.stationFree < 1.2); m.stationCollar.position.set(sp[0], m.station.position.y + 0.3, sp[2]); m.stationCollar.scaling.setAll((locked ? 1 : 1 + this.stationFree * 1.4) * (fine ? SIZES.stationCollar : 1))

    // Hearts go out from the paws and close in on the line of sight; burrs come the other way.
    m.hearts.begin(); m.burrs.begin()
    if (flight.stage === 'flying') for (const s of state.shots) {
      const at: V3 = [s.x, s.y, s.z], far = Math.hypot(...minus(at, ship)); if (!s.fromPlayer) { if (s.interceptable) m.burrs.add(at, facing([Math.sin(time * 5 + s.id), Math.cos(time * 4 + s.id), 0.6]), s.radius * 1.35, rgb(s.cue === 'diamond' ? '#ff5b3a' : '#ff2f9a'), 1); continue }
      if (far < 1.6) continue; const big = s.cue === 'ring', paw = PAWS[s.id % 2]!, k = Math.max(0, 1 - far / 13) ** 1.5, out: V3 = big ? [0, (PAWS[0]![1] - EYE) / SCALE, 0] : [paw[0] / SCALE, (paw[1] - EYE) / SCALE, 0], where = plus(at, out, k), way: V3 = [s.vx, s.vy, s.vz]
      const [x, y, z] = facing(way), turn = s.id * 0.9 + time * 9, c = Math.cos(turn), n = Math.sin(turn); m.hearts.add(where, [plus(x.map(v => v * c) as V3, y, n), plus(y.map(v => v * c) as V3, x, -n), z], big ? 1.15 : 0.34, big ? rgb(RAINBOW[Math.floor(time * 14) % 7]!) : rgb(['#ff4fa8', '#ffe23d', '#4fe0ff'][s.id % 3]!), fine ? 0.5 : 1)
      if (big && this.dabs.length < 200) this.dabs.push({ at: where, go: [0, 0, 0], age: 0, life: 0.5, size: 1, grow: -1, kind: 1, color: rgb(RAINBOW[s.id % 7]!), turn, spin: 2 })
    }
    m.hearts.end(); m.burrs.end()

    // Sparks, and bubbles that go by so that the ship is felt to move.
    if (going && Math.random() < seconds * 16) { const side = Math.random() < 0.5 ? -1 : 1; this.dabs.push({ at: [ship[0] + side * (3 + Math.random() * 14), ship[1] - 1.5 + Math.random() * 8, ship[2] + 30], go: [0, 0, -4], age: 0, life: 9, size: 0.12 + Math.random() * 0.24, grow: 0, kind: 1, color: rgb(RAINBOW[Math.floor(Math.random() * 7)]!), turn: 0, spin: 0.6 }) }
    if (won && Math.random() < seconds * 9) this.dabs.push({ at: [here[0] + (Math.random() - 0.5) * 14, here[1] - 3, here[2] - 3], go: [(Math.random() - 0.5), 2 + Math.random() * 1.5, -1], age: 0, life: 3.4, size: 0.7 + Math.random() * 0.6, grow: 0, kind: 0, color: rgb(RAINBOW[Math.floor(Math.random() * 7)]!), turn: 0, spin: (Math.random() - 0.5) * 1.5 })
    m.dabs.begin(); for (let i = this.dabs.length - 1; i >= 0; i--) { const d = this.dabs[i]!; d.age += seconds; if (d.age > d.life || d.at[2] < ship[2] - 3) { this.dabs.splice(i, 1); continue } d.at = plus(d.at, d.go, seconds); const k = d.age / d.life; m.dabs.add(d.at, IDENTITY, d.size * (1 + d.grow * k), d.color, Math.min(1, (1 - k) * 2.5) * Math.min(1, d.age * 12), d.kind, d.turn + d.spin * d.age) }
    for (const t of state.targets) if (t.kind === 'picket' && t.alive && flight.stage === 'flying' && state.tick % 48 > 32) m.dabs.add([t.x, t.y, t.z - 1.9], IDENTITY, 0.4 + (state.tick % 48 - 32) * 0.1, rgb('#ff7a3a'), 0.85, 2)
    if (flight.warned) m.dabs.add([here[0] - 2.6, here[1] + 3.9, here[2] - 5], IDENTITY, 5, rgb('#ff6fd8'), 0.55, 2)
    // A shield is a ring of hearts, right round the window.
    const shield = flight.stage === 'flying' ? state.shieldTimer / 40 : 0; if (shield > 0) for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + time * 1.5, side = Math.sin(a) * WINDOW_SIDE * 0.72, edge = windowAt(side)!, p = shellPoint(side, (edge.low + edge.high) / 2 + Math.cos(a) * (edge.high - edge.low) * 0.44, -0.8); m.dabs.add([(p[0] - w.x) / SCALE, (p[1] - w.y) / SCALE, (p[2] - w.z) / SCALE], IDENTITY, 0.24 + 0.05 * Math.sin(a * 3 + time * 8), rgb(RAINBOW[i % 7]!), Math.min(1, shield * 3), 0) }
    m.dabs.end()

    // Where the next one goes.
    m.aim.begin(); if (flight.stage === 'flying' && !this.flat.back) {
      const a = flight.aim, target = state.targets.find(t => t.id === flight.locked), far = target ? Math.hypot(...minus([target.x, target.y, target.z], ship)) : 26, at = plus(ship, a, far), size = far * 0.085, full = clamp(state.charge / 60, 0, 1), c = flight.locked ? '#a6ff4d' : '#ffffff'
      m.aim.add(at, IDENTITY, size * (flight.locked ? 1.15 : 1), rgb(c), 1, 3, full >= 1 ? time * 3 : 0, full)
    }
    m.aim.end()

    // The crew, who cannot quite stand still.
    const speaker = this.line && this.lineFor < 4.5 ? this.line.who : null
    m.crew.forEach(mesh => { const id = mesh.name.slice(9), i = CREW.findIndex(c => c.id === id), own = time * 1.3 + i * 1.7, talks = speaker === id, hop = talks ? Math.abs(Math.sin(time * 7)) * 0.035 * Math.max(0, 1 - this.lineFor / 2.4) : 0, c = i < 0 ? null : CREW[i]!, base = c ? crewPlace(c)[1] + c.foot : LILT.at[1]; mesh.position.y = base + hop + (c ? 0 : Math.sin(own) * 0.02); mesh.scaling.y = 1 + Math.sin(own) * 0.006; mesh.rotation.z = Math.sin(own * 0.5) * 0.012 + (won ? Math.sin(time * 3 + i) * 0.035 : 0); if (c) this.paints.get(id)!.setVector4('how', new Vector4(talks ? 1.1 : 0.97, 0, 1, 0)) })
    // In the round, they are worked out two at a time, and only while somebody looks.
    if (this.fine?.pilots.length) { const seen = this.scene.frustumPlanes; this.turn = 1 - this.turn; this.fine.pilots.forEach((p, i) => { if (i % 2 !== this.turn || seen && !p.mesh.isInFrustum(seen)) return; p.work.update(time, Math.min(0.1, time - p.last), speaker === p.id, won, this.kept.calm); p.last = time; p.paint.setFloat('fill', speaker === p.id ? 0.95 : 0.8) }); (this.fine.cats!.material as ShaderMaterial).setVector4('swim', new Vector4(this.kept.calm ? 0.008 : 0.03, 2, time, 0)) }
    this.write()
  }
  /** The squadron's other ships, holding station, and the great one that crosses the sky and is in no hurry. */
  private company(f: Fine, ship: V3, time: number, near: boolean) {
    const wide = near ? 1.25 : 1; f.wing.forEach(({ mesh, at }, i) => { const own = time * 0.5 + i * 2.1, sway = Math.sin(own) * 0.7; mesh.position.set(ship[0] * 0.9 + at[0] * wide + sway, ship[1] * 0.8 + at[1] + Math.sin(own * 1.37) * 0.35, ship[2] + at[2] + Math.sin(own * 0.6) * 0.8); mesh.rotation.set(Math.sin(own * 1.37 + 1.5) * 0.05, Math.cos(own) * 0.06, -Math.cos(own) * 0.16) })
    const round = (58 - (time * 0.16 + 24) % 120) * Math.PI / 180, far = 760, up = 0.24 + 0.03 * Math.sin(time * 0.05); f.leviathan.position.set(Math.sin(round) * far, EYE + up * far, Math.cos(round) * far); this.face(f.leviathan, [Math.cos(round), -0.10 * Math.cos(time * 0.05), -Math.sin(round) + 0.25]); f.leviathan.setEnabled(Math.abs(round) < 1.1)
  }
  private write() {
    if (this.sure && this.time > this.sure.until) this.sure = null
    const { flight } = this, { state } = flight, l: DeskLook = { stage: flight.stage, hearts: flight.stage === 'ready' ? LIVES : state.lives, of: LIVES, charge: flight.stage === 'flying' ? Math.round(state.charge / 60 * 20) / 20 : 0, freed: flight.freed, boss: state.phase !== 'flight' && flight.stage === 'flying' ? this.bossLeft() : null, phase: state.bossPhase, line: this.line, over: this.deskOver, calm: this.kept.calm, sound: this.kept.sound, shield: Math.ceil(flight.rest / SHIELD_REST * 2), worn: this.worn, best: this.best.cleared ? 'Pearl Seahorse freed! Fly again?' : null, sure: this.sure?.id ?? null }
    const now = JSON.stringify(l); if (now === this.drawn || !this.picture) return; if (this.drawn && this.time - this.wrote < 0.08) return; this.drawn = now; this.wrote = this.time; paintDesk(this.picture.getContext() as CanvasRenderingContext2D, l); this.picture.update(true)
  }
  private wrote = 0; private sure: { id: ButtonId; until: number } | null = null
  /** How much of it there is still to go through, the collar counted as its last third. */
  private bossLeft() { const { state } = this.flight, collar = state.targets.find(t => t.kind === 'boss-collar'); return Math.round((state.bossPhase < 3 ? state.bossHp / state.bossMaxHp : 1 / 3 * (collar ? collar.hp / TOUGH.collar : 1)) * 60) / 60 }

  private away() { this.hud.hidden = true; this.flat.awake = false; this.flat.rest(); this.hands = []; if (this.lens) { this.lens.camera.fov = this.lens.fov; this.lens = null } void this.context?.suspend(); delete this.canvas.dataset.princessStage }
  dispose() { this.gone = true; this.finished?.dispose(); this.away(); this.flat.dispose(); this.sound?.dispose(); void this.context?.close(); this.hud.remove(); for (const t of this.textures) t.dispose(); for (const u of this.urls) URL.revokeObjectURL(u); this.looks.dispose(); this.root.dispose() }
}
