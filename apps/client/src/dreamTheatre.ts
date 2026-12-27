// The Dream Theatre, stood up (Conductor resonance-worlds t-021, owner design 2026-12-24). What
// stands where, what it is made of and what music does to it are packages/dream-theatre's; this
// draws it, sits people down in it, and stands the one music player in its hi-fi. The screens
// are the ones that every world can have (theatre.ts), and hang here from the first visit.
// Local only: nothing here is sent to a room.
import { DynamicTexture, Mesh, MeshBuilder, Quaternion, TransformNode, Vector3, VertexData } from '@babylonjs/core'
import type { Ray, Scene, ShaderMaterial } from '@babylonjs/core'
import { DetailKeeper } from '../../../packages/abyssal/detail.ts'
import { DREAM_PALETTE } from '../../../packages/dream-theatre/effects.ts'
import { DreamHearing } from '../../../packages/dream-theatre/hearing.ts'
import { ARRIVAL, DECK, DOORS, DREAM, HIFI, MOON, ORRERY, SEATS, eyesIn, leaves, seatOf } from '../../../packages/dream-theatre/plan.ts'
import type { SeatId, Vec3 } from '../../../packages/dream-theatre/plan.ts'
import * as shapes from '../../../packages/dream-theatre/shapes.ts'
import type { Shape } from '../../../packages/dream-theatre/shapes.ts'
import { walls as playWalls } from '../../../packages/dream-theatre/playShapes.ts'
import type { EffectRack } from '../../../packages/resonance/effects.ts'
import { smooth } from '../../../packages/space-couch/sculpt.ts'
import { paceOf, paletteFor } from '../../../packages/resonance/profiles.ts'
import type { EffectSettings } from '../../../packages/resonance/profiles.ts'
import { DreamToys, models } from './dreamPlay'
import { DreamPaint } from './dreamShaders'
import type { MusicDesk } from './musicDesk'
import type { ShowLight } from './theatreLight'
import { WorldPlayer } from './worldPlayer'
import type { Pictures } from './worldPlayer'
import type { PlayerBody } from './worldPlayerBody'

const STANDS = 1.65
/** How far off a seat or the doors still answer to a click or a ray. */
const REACH = 14
const DUST = 260
/** The doors behind somebody who came in stay shut until they have stood still for so many milliseconds, or walked on. */
const SETTLES = 400
/** How much of the cranes, the stars and the dust is drawn, as frames get late. */
const SHARES = [1, 0.7, 0.45, 0.25]
const ease = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds)

/** The hi-fi as the music player's body: its programme stands beside it like a lit page, and its keys, its record and its reels are its own. */
export const CONSOLE: PlayerBody = {
  face: { at: [1.92, 1.52, -0.3], width: 1.16, turn: 0.42, lean: -0.04, opens: 4.6, look: {
    ground: ['#3a1622', '#1c1230'], rim: '#e2a33a', corner: 20, title: '#fff0d2', text: '#f0d8b8', soft: '#c8a08a', key: '#5a2a30', off: '#2c1826', lit: '#f0b04a',
    mark: '#ffe9c4', litMark: '#2a1020', bar: '#f0b04a', barBack: '#5a3038', font: 'system-ui, sans-serif', titleFont: 'Georgia, serif' } },
  knobs: (['previous', 'toggle', 'next'] as const).map((does, i) => ({ does, at: shapes.HIFI_KEYS[i]!, radius: 0.115 })),
  cover: { at: [shapes.TURNTABLE[0], shapes.TURNTABLE[1] + 0.004, shapes.TURNTABLE[2]], radius: 0.25, lean: Math.PI / 2, record: true },
}
type Side = 'left' | 'right'
type Host = {
  /** Puts them down here, eyes and what they look at; `floor` is what they stand or sit on. */
  put(eyes: Vec3, look: Vec3, floor: number): void
  /** Out by the doors, back to the street. */
  leave(): void
  haptic(side: Side, strength: number): void
  music: { desk: MusicDesk; pictures: Pictures }
}

export class DreamTheatre {
  /** Where teleports and taps land. */
  readonly floor: Mesh
  readonly player: WorldPlayer
  readonly dream = new DreamHearing()
  private readonly root: TransformNode
  private readonly home = new Vector3(...DREAM.origin)
  private paint!: DreamPaint
  /** What there is to play with, and the show overhead (dreamPlay.ts). */
  toys: DreamToys | null = null
  private work: Generator<void> | null = null
  private built = false
  private inside = false
  private running = false
  private seconds = 0
  private drift = 0
  private readonly reels = new Vector3(0, 0.75, 0.75)
  private reelSpeed = 0
  private readonly needles = { left: 0, right: 0 }
  private moon!: { node: TransformNode; paint: ShaderMaterial }
  private ship!: Mesh
  private readonly seats = new Map<SeatId, { paint: ShaderMaterial; glow: number; wall: Mesh }>()
  private aimed: SeatId | 'doors' | null = null
  private sat: { id: SeatId; eyes: Vec3 } | null = null
  private keeper = new DetailKeeper()
  /** The speed test holds the detail here, 0 to 3; null leaves it to the frames. */
  hold: number | null = null
  /** What this device was tested to begin with (worldStart.ts). */
  begins: () => number | undefined = () => undefined
  private drawn = -1
  private wish = { motes: 1, creatures: 1, pace: 1, palette: '' }
  private light: ShowLight | null = null
  private film = false
  /** How far the house is hushed for a film, and how long ago they came in. */
  private hush = 0
  private since = 0
  private shut: { z: number; at: number } | null = null
  private said = ''
  private saidAt = -Infinity
  private readonly calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly host: Host) {
    this.root = new TransformNode('dream-theatre', scene); this.root.position.copyFrom(this.home)
    this.floor = new Mesh('walkable-floor-dream-theatre', scene)
    const data = new VertexData(), positions = [0, 0, 0], indices: number[] = [], sides = 40
    for (let k = 0; k <= sides; k++) { const a = k / sides * Math.PI * 2; positions.push(Math.sin(a) * DECK.walk, 0, Math.min(Math.cos(a) * DECK.walk, 9)); if (k) indices.push(0, k, k + 1) }
    data.positions = positions; data.indices = indices; data.applyToMesh(this.floor); this.floor.parent = this.root; this.floor.visibility = 0; this.floor.checkCollisions = true
    this.player = new WorldPlayer(scene, host.music.desk, host.music.pictures, CONSOLE, 'dream-hifi', () => ({ beat: (_now, running) => { this.running = running }, dispose() {} }))
    this.root.setEnabled(false); this.floor.setEnabled(false)
    canvas.dataset.dreamTheatre = 'ready'
  }

  // --- making it ---------------------------------------------------------
  private mesh(name: string, s: Shape, material: ShaderMaterial, still = true, own = 4): Mesh {
    const mesh = new Mesh('dream-' + name, this.scene), data = new VertexData()
    data.positions = s.positions; data.indices = s.indices; if (s.normals.length) data.normals = s.normals; if (s.colors.length) data.colors = s.colors; data.applyToMesh(mesh); if (s.own.length) mesh.setVerticesData('own', s.own, false, own)
    mesh.hasVertexAlpha = false; mesh.material = material; mesh.parent = this.root; mesh.isPickable = false; mesh.metadata = { seenFrom: 400 }
    // What the shaders move is not where its corners say.
    if (!still) mesh.alwaysSelectAsActiveMesh = true
    return mesh
  }
  private *build(): Generator<void> {
    const { scene } = this, paint = this.paint = new DreamPaint(scene, this.home), { solid } = paint
    paint.tones(DREAM_PALETTE); yield
    const dome = MeshBuilder.CreateSphere('dream-evening', { diameter: 700, segments: 12 }, scene)
    dome.material = paint.dome; dome.parent = this.root; dome.isPickable = false; dome.infiniteDistance = true; dome.metadata = { seenFrom: 900, after: 9e6 }; dome.alwaysSelectAsActiveMesh = true
    this.mesh('sea', shapes.cloudSea(), paint.sea, false).metadata = { seenFrom: 400, after: 5e6 }; yield
    this.mesh('heaps', shapes.heaps(), paint.heap, false); yield
    const deck = MeshBuilder.CreateDisc('dream-deck', { radius: DECK.radius + 0.28, tessellation: 72 }, scene)
    deck.rotation.x = Math.PI / 2; deck.bakeCurrentTransformIntoVertices(); deck.material = paint.floor; deck.parent = this.root; deck.isPickable = false; deck.metadata = { seenFrom: 400 }
    this.mesh('house', shapes.house(), solid.still); yield
    // Petals lie back to back, and what turns lies close before its dial: neither may flicker from across the hall.
    const petals = paint.furniture('still'); petals.backFaceCulling = true; solid.turns.zOffset = -1
    this.mesh('bells', shapes.bells(), petals, false); this.mesh('projector', shapes.projector(), solid.still); yield
    this.mesh('arch', shapes.arch(), solid.arch, false); yield
    this.mesh('curtain', shapes.curtain(), paint.curtain, false); yield
    this.mesh('flats', shapes.flats(), solid.flat, false); yield
    this.mesh('boxes', shapes.boxes(), solid.box, false); yield
    this.mesh('orrery', shapes.orrery(), solid.orrery, false).position.set(...ORRERY); yield
    this.mesh('stars', shapes.stars(), solid.star, false); this.mesh('cranes', shapes.cranes(), solid.crane, false); yield
    this.ship = this.mesh('ship', shapes.ship(), solid.ship, false); this.ship.setEnabled(false)
    // The hi-fi and what turns on it. Every player's body looks to the south.
    const hifi = new TransformNode('dream-hifi-body', scene); hifi.parent = this.root; hifi.position.set(...HIFI.at); hifi.rotation.y = HIFI.yaw
    for (const mesh of [this.mesh('hifi', shapes.hifi(), solid.still), this.mesh('hifi-turns', shapes.hifiTurns(), solid.turns, false)]) mesh.parent = hifi
    yield
    for (const { id } of SEATS) {
      const own = paint.furniture('still'), mesh = this.mesh('seat-' + id, shapes.seat(id), own), { at, yaw } = shapes.seatPlace(id); mesh.position.set(...at); mesh.rotation.y = yaw
      const [wide, high, deep] = seatOf(id)!.box
      this.seats.set(id, { paint: own, glow: 0, wall: this.wall('seat-' + id, [at[0], high / 2, at[2], wide, high, deep, yaw]) }); yield
    }
    const toys = new DreamToys(scene, this.root, this.home, paint, this.dream, yield* models(), (...what) => this.mesh(...what), (side, strength) => this.host.haptic(side, strength)); yield
    [...shapes.walls(), ...playWalls()].forEach((w, i) => this.wall('wall-' + i, w))
    this.hangMoon(); this.signs(); yield
    this.air(); yield
    this.toys = toys; this.built = true; this.detail(); this.canvas.dataset.dreamTheatre = 'built'
  }
  /** Something to bump into, that nobody sees. */
  private wall(name: string, [x, y, z, width, height, depth, yaw]: readonly [number, number, number, number, number, number, number]) {
    const mesh = MeshBuilder.CreateBox('dream-' + name, { width, height, depth }, this.scene)
    mesh.parent = this.root; mesh.position.set(x, y, z); mesh.rotation.y = yaw; mesh.isVisible = false; mesh.isPickable = false; mesh.checkCollisions = true
    return mesh
  }
  private hangMoon() {
    const { scene } = this, picture = new DynamicTexture('dream-moon', { width: 1024, height: 512 }, scene, true); picture.hasAlpha = true
    const ink = picture.getContext() as unknown as CanvasRenderingContext2D; ink.clearRect(0, 0, 1024, 512); paintMoon(ink, 0, false); paintMoon(ink, 512, true); picture.update()
    const node = new TransformNode('dream-moon', scene), paint = this.paint.moon(picture), face = MeshBuilder.CreatePlane('dream-moon-face', { size: MOON.size }, scene), halo = MeshBuilder.CreatePlane('dream-moon-halo', { size: MOON.size * 2.3 }, scene)
    node.parent = this.root; node.position.set(...MOON.at)
    for (const [mesh, material, z] of [[face, paint, 0], [halo, this.paint.halo, 0.6]] as const) { mesh.parent = node; mesh.position.z = z; mesh.material = material; mesh.isPickable = false; mesh.metadata = { seenFrom: 400 } }
    // Her ropes go up to wherever ropes on a stage go.
    for (const x of [-1.5, 1.2]) { const rope = MeshBuilder.CreateBox('dream-moon-rope', { width: 0.05, height: 24, depth: 0.05 }, scene); rope.parent = node; rope.position.set(x, 12 + MOON.size * 0.38, 0.05); rope.material = this.rope(); rope.isPickable = false; rope.metadata = { seenFrom: 400 } }
    this.moon = { node, paint }
  }
  private ropes: ShaderMaterial | null = null
  private rope() {
    if (this.ropes) return this.ropes
    const picture = new DynamicTexture('dream-rope', { width: 4, height: 32 }, this.scene, true), ink = picture.getContext() as unknown as CanvasRenderingContext2D
    for (let i = 0; i < 32; i++) { ink.fillStyle = i % 4 < 2 ? '#8a5a34' : '#5a3622'; ink.fillRect(0, i, 4, 1) } picture.update()
    return this.ropes = this.paint.sign('rope', picture)
  }
  private signs() {
    const board = (name: string, says: string, at: Vec3, width: number, height: number, turned: boolean, small = '') => {
      const picture = new DynamicTexture('dream-sign-' + name, { width: 1024, height: Math.round(1024 * height / width) }, this.scene, true), ink = picture.getContext() as unknown as CanvasRenderingContext2D, W = 1024, H = Math.round(1024 * height / width)
      const back = ink.createLinearGradient(0, 0, 0, H); back.addColorStop(0, '#5a1838'); back.addColorStop(1, '#2c1030'); ink.fillStyle = back; ink.fillRect(0, 0, W, H); ink.strokeStyle = '#e2a33a'; ink.lineWidth = 10; ink.strokeRect(12, 12, W - 24, H - 24)
      ink.textAlign = 'center'; ink.textBaseline = 'middle'; ink.fillStyle = '#ffe9c4'; ink.font = `italic 700 ${Math.round(H * (small ? 0.42 : 0.52))}px Georgia, serif`; ink.fillText(says, W / 2, H * (small ? 0.42 : 0.54), W - 90)
      if (small) { ink.fillStyle = '#f0b04a'; ink.font = `600 ${Math.round(H * 0.19)}px Georgia, serif`; ink.fillText(small, W / 2, H * 0.77, W - 90) }
      picture.update()
      const mesh = MeshBuilder.CreatePlane('dream-sign-' + name, { width, height }, this.scene); mesh.parent = this.root; mesh.position.set(...at); mesh.rotation.y = turned ? Math.PI : 0; mesh.material = this.paint.sign(name, picture); mesh.isPickable = false; mesh.metadata = { seenFrom: 200 }
    }
    const [x, , z] = DOORS.at
    this.street([x, DOORS.high / 2, z - 0.2])
    board('out', 'Way out', [x, DOORS.high + 0.29, z + 0.17], 1.9, 0.46, true, 'to Fuse Street'); board('name', 'The Dream Theatre', [x, DOORS.high + 0.29, z - 0.17], 2.2, 0.46, false)
  }
  /** What one sees through the doors: Fuse Street at night. */
  private street([x, y, z]: Vec3) {
    const W = 512, H = 672, picture = new DynamicTexture('dream-street', { width: W, height: H }, this.scene, true), c = picture.getContext() as unknown as CanvasRenderingContext2D, far = [W / 2, H * 0.6] as const
    const sky = c.createLinearGradient(0, 0, 0, H * 0.62); sky.addColorStop(0, '#170f38'); sky.addColorStop(1, '#8a3a78'); c.fillStyle = sky; c.fillRect(0, 0, W, H)
    const road = c.createLinearGradient(0, H * 0.6, 0, H); road.addColorStop(0, '#6a3a6e'); road.addColorStop(1, '#1c1430'); c.fillStyle = road; c.fillRect(0, H * 0.6, W, H * 0.4)
    const fronts = ['#ff5fa2', '#ffd23f', '#5fe0e6', '#ff9a3b', '#b06cff', '#7dff9a']
    for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
      const near = 0.80 ** i, next = 0.80 ** (i + 1), at = (k: number, u: number) => far[0] + side * k * W * 0.62 * u, high = (k: number, v: number) => far[1] - k * H * v, tone = fronts[(i * 2 + (side > 0 ? 3 : 0)) % 6]!, top = 0.62 + 0.16 * ((i * 7 + side + 1) % 3)
      const wall = (a: number, b: number, low: number, up: number, color: string) => { const p = near + (next - near) * a, q = near + (next - near) * b; c.beginPath(); c.moveTo(at(p, 1), high(p, low)); c.lineTo(at(q, 1), high(q, low)); c.lineTo(at(q, 1), high(q, up)); c.lineTo(at(p, 1), high(p, up)); c.closePath(); c.fillStyle = color; c.fill() }
      wall(0, 1, -0.30, top, i % 2 ? '#2a1a4c' : '#33205a'); wall(0.12, 0.88, 0.10, 0.17, tone); wall(0.2, 0.8, -0.24, 0.06, '#ffcf8a'); for (let k = 0; k < 6; k++) if ((k * 5 + i) % 4) wall(0.14 + (k % 3) * 0.27, 0.32 + (k % 3) * 0.27, 0.24 + Math.floor(k / 3) * 0.15, 0.33 + Math.floor(k / 3) * 0.15, k % 2 ? '#ffb95e' : '#8f6ad0')
      const [px, , ] = [at(near * 0.9, 0.82)], g = c.createRadialGradient(px, high(near, 0.2), 2, px, high(near, 0.2), 60 * near); g.addColorStop(0, 'rgba(255,226,160,0.9)'); g.addColorStop(1, 'rgba(255,190,110,0)'); c.fillStyle = g; c.fillRect(px - 70, high(near, 0.2) - 70, 140, 140)
    }
    for (let i = 0; i < 10; i++) { c.fillStyle = `rgba(255,${170 + i * 6},150,0.10)`; c.beginPath(); c.ellipse(W / 2 + Math.sin(i * 2.4) * 130, H * (0.68 + 0.028 * i), 90 + 8 * i, 5 + i, 0, 0, 7); c.fill() }
    picture.update()
    const mesh = MeshBuilder.CreatePlane('dream-street', { width: DOORS.half * 2, height: DOORS.high }, this.scene); mesh.parent = this.root; mesh.position.set(x, y, z); mesh.rotation.y = Math.PI; mesh.material = this.paint.sign('street', picture); mesh.isPickable = false; mesh.metadata = { seenFrom: 200 }
  }
  /** Dust, the light of the projector and the hoops of the horns. */
  private air() {
    const { paint } = this, positions: number[] = [], own: number[] = [], kinds: number[] = [], indices: number[] = [], lose = (i: number) => { const s = Math.sin(i * 78.233 + 1.7) * 43758.5453; return s - Math.floor(s) }
    for (let i = 0; i < DUST; i++) { const a = lose(i) * Math.PI * 2, r = 11 * Math.sqrt(lose(i + 0.3)), first = i * 4; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { positions.push(Math.sin(a) * r, 0.6 + 7.5 * lose(i + 0.6), Math.cos(a) * r); own.push(x, y); kinds.push(0.012 + 0.030 * lose(i * 3) ** 3, lose(i * 5), i / DUST) } indices.push(first, first + 1, first + 2, first, first + 2, first + 3) }
    const dust = this.mesh('dust', { positions, normals: [], colors: [], own, indices }, paint.dust, false, 2); dust.setVerticesData('kind', kinds, false, 3); dust.alphaIndex = 30
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const, beam: Shape = { positions: [], normals: [], colors: [], own: [], indices: [] }
    // Three pyramids, one inside another, so that the light has an inside.
    for (const [k, inner] of [1, 0.66, 0.33].entries()) for (let i = 0; i < 4; i++) { const a = corners[i]!, b = corners[(i + 1) % 4]!, first = k * 40 + i * 10; for (let t = 0; t <= 4; t++) for (const c of [a, b]) beam.positions.push(c[0] * inner, c[1] * inner, t / 4); for (let t = 0; t < 4; t++) { const n = first + t * 2; beam.indices.push(n, n + 1, n + 3, n, n + 3, n + 2) } }
    this.mesh('beam', beam, paint.beam, false).alphaIndex = 11
    this.mesh('hoops', shapes.hoops(), paint.hoop, false).alphaIndex = 28
  }

  // --- being there -------------------------------------------------------
  get isBuilt() { return this.built }
  /** A step of making it: while somebody is on their way to its doors. */
  prepare() { if (this.built) return; this.work ??= this.build(); if (this.work.next().done) this.work = null }
  local(eyes: Vector3): Vec3 { return [eyes.x - this.home.x, eyes.y - this.home.y, eyes.z - this.home.z] }
  point([x, y, z]: Vec3): Vec3 { return [this.home.x + x, this.home.y + y, this.home.z + z] }
  arrival() { const { feet, look } = ARRIVAL; return { position: this.point([feet[0], STANDS, feet[2]]), target: this.point(look), floor: 0 } }
  /** They were put somewhere by something else: a teleport, the Places list, a tap. */
  arrived() { this.sat = null; this.toys?.arrived() }

  /** Down on a seat. On the page they sit; whoever wears a headset is as high over this floor as over their own. */
  private settle(id: SeatId, worn: boolean) {
    const seat = seatOf(id)!, eyes = eyesIn(seat); if (worn) eyes[1] = STANDS
    this.sat = worn ? null : { id, eyes: this.point(eyes) }
    this.host.put(this.point(eyes), this.point(seat.look), 0)
    this.canvas.dataset.dreamSeat = id; this.toys?.arrived()
  }
  /** The page, after its keys: whoever sits stays there until they mean to walk, and then stands in front of the seat. True when it has put them somewhere. */
  desktop(position: Vector3): boolean {
    const { sat } = this
    // Whoever backed in from the street is not carried straight out again by the same stride.
    if (this.shut) {
      const step = this.home.z + DOORS.at[2] + 0.35, z = Math.max(position.z, step), now = performance.now()
      if (Math.abs(position.z - this.shut.z) > 0.004) this.shut = { z: position.z = z, at: now }
      if (now - this.shut.at > SETTLES || z > this.home.z + ARRIVAL.feet[2] + 0.5) this.shut = null
    }
    // The floor is level: whoever walks looking up does not climb.
    if (!sat) { position.y = STANDS; return false }
    const moved = Math.hypot(position.x - sat.eyes[0], position.z - sat.eyes[2])
    if (moved > 3) { this.sat = null; return false }
    if (moved < 0.012) { position.set(...sat.eyes); return true }
    const { out } = seatOf(sat.id)!
    this.sat = null; delete this.canvas.dataset.dreamSeat; position.set(...this.point([out[0], STANDS, out[2]]))
    return true
  }
  /** What a ray points at that would answer: the nearest seat, or the doors. */
  private find(ray: Ray): SeatId | 'doors' | null {
    this.far = Infinity; if (!this.built || !this.inside) return null
    const from = this.local(ray.origin), way = ray.direction; let best: SeatId | 'doors' | null = null, least = REACH
    const ball = (x: number, y: number, z: number, r: number, id: SeatId | 'doors') => { const ox = x - from[0], oy = y - from[1], oz = z - from[2], along = ox * way.x + oy * way.y + oz * way.z, miss = Math.hypot(ox - way.x * along, oy - way.y * along, oz - way.z * along); if (along > 0.3 && along < least && miss < r) { least = along; best = id } }
    for (const { id, at, box: [wide] } of SEATS) if (this.sat?.id !== id) for (const k of wide > 2 ? [-0.32, 0, 0.32] : [0]) ball(at[0] + k * wide, id === 'cushions' ? 0.25 : 0.62, at[2], id === 'cushions' ? 0.6 : 0.62, id)
    ball(DOORS.at[0], 1.4, DOORS.at[2], 1.15, 'doors')
    if (best) this.far = least
    return best
  }
  /** How far off what `find` found is. */
  private far = Infinity
  /** Lights up what a ray points at. `screen`: how far along it a theatre screen hangs, which hides what is behind it. */
  aim(ray: Ray | null, screen = Infinity): boolean {
    const free = ray && !this.player.aim(ray) ? ray : null; this.aimed = free ? this.find(free) : null
    if (this.built && this.inside && this.toys!.aim(free, free ? this.local(free.origin) : [0, 0, 0], Math.min(this.far, screen))) this.aimed = null
    return this.aimed !== null || !!this.toys?.aims
  }
  /** A click, a trigger or a pinch. `worn`: with a headset on. */
  press(ray: Ray, worn: boolean, side: Side | null = null, screen = Infinity): boolean {
    if (!this.inside) return false
    if (this.player.press(ray)) return true
    const target = this.find(ray)
    if (this.built && this.toys!.press(ray, this.local(ray.origin), side, Math.min(this.far, screen))) return true
    if (!target) return false
    if (target === 'doors') this.host.leave(); else this.settle(target, worn)
    return true
  }

  /** A press at nothing else, up over the hall: a light of their own goes there. */
  send(ray: Ray, side: Side | null = null): boolean { return this.built && this.inside && this.toys!.send(ray, this.local(ray.origin), side) }
  /** Fingertips, in the world. */
  touch(tips: readonly { side: Side; at: Vector3 }[]) { if (this.built && this.inside) this.toys!.touch(tips.map(t => ({ side: t.side, at: this.local(t.at) }))) }

  /** The film's own light, and how far the house lights are down. `film`: something comes out of the projector. */
  show(light: ShowLight, film: boolean) { this.light = light; this.film = film; if (this.built && this.inside) { const lit = { ...light, down: light.down * this.hush }; this.paint.show(lit, film); this.toys!.light(lit) } }
  private follow(settings: EffectSettings) {
    const { wish } = this; wish.pace = paceOf(settings, this.calm)
    if (wish.palette !== settings.palette) { wish.palette = settings.palette; this.paint.tones(paletteFor(settings, DREAM_PALETTE)) }
    const motes = Math.sqrt(settings.particles)
    if (motes !== wish.motes || settings.creatures !== wish.creatures) { wish.motes = motes; wish.creatures = settings.creatures; this.detail() }
  }
  private detail() { this.paint.all('share', SHARES[this.drawn = this.hold ?? this.keeper.level]! * this.wish.motes); this.toys?.detail(this.drawn, this.wish.motes, this.wish.creatures); this.canvas.dataset.dreamDetail = String(this.drawn) }

  /** Once a frame. `eyes` in the world; `target`: how many milliseconds a frame may take. */
  update(on: boolean, rack: EffectRack, eyes: Vector3 | undefined, deltaMs: number, target: number) {
    if (on !== this.inside) {
      this.inside = on; this.root.setEnabled(on); this.floor.setEnabled(on)
      this.since = 0; this.hush = 0.3; this.shut = { z: eyes?.z ?? 0, at: performance.now() }
      if (on) { while (!this.built) this.prepare(); const level = this.begins(); if (level !== undefined) this.keeper = new DetailKeeper(level); this.player.stand(new Vector3(...this.point(HIFI.at)), Quaternion.RotationAxis(Vector3.UpReadOnly, HIFI.yaw)) }
      else { this.player.away(); this.toys?.listen(rack, false); this.toys?.quiet(); this.dream.leave(); this.sat = null; this.aimed = null; delete this.canvas.dataset.dreamSeat }
    }
    if (!on || !eyes) return
    if (!this.dream.on) { this.dream.mount(rack, settings => this.follow(settings)); this.toys!.listen(rack, true); this.toys!.arrived() }
    const { dream, reels, needles } = this, { now } = dream, dt = Math.max(0, Math.min(100, deltaMs)) / 1000, here = this.local(eyes)
    // Music alone leaves the lamps their light; only a film gets the dark.
    this.hush += ((this.film ? 1 : 0.3) - this.hush) * ease(dt, 1.2); this.since += Math.min(1, deltaMs / 1000)
    // The curtain draws half open for whoever comes in, and the rest of the way for something to hear or see.
    this.paint.curtain.setFloat('open', Math.max(0.62 * smooth(1.4, 5.4, this.since), now.open, this.film ? 1 : 0))
    this.seconds += dt * (0.25 + 0.75 * this.wish.pace); this.drift += dt * this.wish.pace
    if (this.hold === null) this.keeper.frame(deltaMs, target)
    if ((this.hold ?? this.keeper.level) !== this.drawn) this.detail()
    // The doors: through them is the street.
    if (leaves(here[0], here[2]) && Math.abs(here[1]) < 4) { this.host.leave(); return }
    this.reelSpeed += ((this.running ? 2.4 : 0) - this.reelSpeed) * ease(dt, 0.7); reels.x = (reels.x + this.reelSpeed * dt) % (Math.PI * 200)
    // A needle has a little weight.
    needles.left += (now.left - needles.left) * ease(dt, 0.07); needles.right += (now.right - needles.right) * ease(dt, 0.07); reels.y = -0.75 + 1.5 * needles.left; reels.z = -0.75 + 1.5 * needles.right
    const view = this.scene.activeCamera!.getWorldMatrix(), toys = this.toys!, house = (1 - 0.72 * (this.light?.down ?? 0) * this.hush) * (1 - 0.8 * toys.play.lampsDown) * (1 - 0.18 * now.dusk) + 0.35 * toys.play.lamp, look = this.scene.activeCamera!.getForwardRay(1).direction
    toys.update(deltaMs, this.seconds, here, [look.x, look.y, look.z], this.wish.pace, now.rise * MOON.up)
    this.paint.frame(this.seconds, here, house, this.film, dream, reels, this.drift, Vector3.TransformNormal(Vector3.RightReadOnly, view), Vector3.TransformNormal(Vector3.UpReadOnly, view), toys.play)
    const { node, paint } = this.moon, up = now.rise * MOON.up
    node.position.set(MOON.at[0] + 0.25 * Math.sin(this.seconds * 0.23), MOON.at[1] + up, MOON.at[2]); node.rotation.z = 0.035 * Math.sin(this.seconds * 0.41); paint.setFloat('wake', Math.min(1, Math.max(0, now.wake * 1.8 - 0.35 + toys.play.moon * 1.6))); paint.setFloat('lit', now.rise); this.paint.halo.setFloat('lit', now.rise)
    const sails = dream.sailing(); this.ship.setEnabled(sails !== null)
    if (sails !== null) { this.ship.position.set(sails * 19, 3.4 + 0.35 * Math.sin(this.seconds * 0.9), 27.2); this.ship.rotation.z = 0.06 * Math.sin(this.seconds * 0.7) }
    for (const [id, seat] of this.seats) {
      seat.glow += ((this.aimed === id ? 1 : 0) - seat.glow) * ease(dt, 0.12); seat.paint.setFloat('glow', seat.glow)
      // Nobody is walled in by the seat they are in.
      const { at, box: [wide, , deep] } = seatOf(id)!; seat.wall.checkCollisions = Math.hypot(here[0] - at[0], here[2] - at[2]) > Math.max(wide, deep) / 2 + 0.4
    }
    this.player.update(eyes, performance.now()); this.say(here)
  }
  /** For the browser smoke and support. */
  private say(here: Vec3) {
    const now = performance.now()
    if (now - this.saidAt < 250) return
    this.saidAt = now
    const { now: d, went } = this.dream, two = (v: number) => Math.round(v * 100) / 100
    const said = JSON.stringify({ at: here.map(two), sat: this.sat?.id ?? null, doors: !this.shut, open: two(d.open), effects: this.dream.on, went, player: this.player.points(this.canvas), broken: this.paint.broken() || this.toys!.broken(), toys: this.toys!.says(here) })
    if (said !== this.said) this.canvas.dataset.dream = this.said = said
  }
  dispose() { this.dream.leave(); this.toys?.dispose(); this.player.dispose(); if (this.paint) this.paint.dispose(); this.root.dispose() }
}

/** A crescent in gouache, with a nightcap: asleep, or with an eye open. */
function paintMoon(c: CanvasRenderingContext2D, left: number, awake: boolean) {
  c.save(); c.translate(left + 256, 262); c.lineJoin = c.lineCap = 'round'
  // The outside is a circle; the inside is her profile: brow, nose, lips and chin.
  const outline = () => { c.beginPath(); c.moveTo(58, -212); c.bezierCurveTo(-120, -236, -224, -110, -214, 28); c.bezierCurveTo(-204, 160, -80, 236, 96, 196); c.bezierCurveTo(20, 178, -6, 156, -14, 124); c.quadraticCurveTo(18, 122, 12, 98); c.quadraticCurveTo(4, 90, 16, 80); c.quadraticCurveTo(26, 62, -2, 56); c.quadraticCurveTo(12, 40, 58, 34); c.quadraticCurveTo(70, 22, 46, 6); c.quadraticCurveTo(10, -26, 8, -62); c.bezierCurveTo(8, -130, 22, -178, 58, -212); c.closePath() }
  outline(); const skin = c.createRadialGradient(-120, 0, 30, -70, 0, 250); skin.addColorStop(0, '#ffe9b8'); skin.addColorStop(0.65, '#ffcf83'); skin.addColorStop(1, '#ee9d5c'); c.fillStyle = skin; c.fill()
  c.save(); outline(); c.clip()
  for (let i = 0; i < 70; i++) { const a = i * 2.399, r = 200 * Math.sqrt((i + 0.5) / 70); c.strokeStyle = i % 2 ? 'rgba(255,246,214,0.20)' : 'rgba(206,112,64,0.13)'; c.lineWidth = 5 + i % 5 * 2; c.beginPath(); c.arc(Math.cos(a) * r - 60, Math.sin(a) * r, 34, a, a + 1.1); c.stroke() }
  for (const [x, y, r] of [[-150, -70, 24], [-166, 60, 16], [-110, 140, 20], [-70, -150, 13]] as const) { c.fillStyle = 'rgba(214,128,72,0.28)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,244,206,0.5)'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, r, 0.4, 2.4); c.stroke() }
  const blush = c.createRadialGradient(-62, 78, 4, -62, 78, 46); blush.addColorStop(0, 'rgba(232,92,84,0.55)'); blush.addColorStop(1, 'rgba(232,92,84,0)'); c.fillStyle = blush; c.fillRect(-110, 30, 96, 96); c.restore()
  outline(); c.strokeStyle = '#7a3a34'; c.lineWidth = 7; c.stroke()
  c.strokeStyle = '#5a2432'; c.lineWidth = 7
  if (awake) { c.fillStyle = '#fff6e0'; c.beginPath(); c.ellipse(-34, 2, 27, 20, -0.12, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#2f5a86'; c.beginPath(); c.arc(-24, 2, 13, 0, 7); c.fill(); c.fillStyle = '#1a1030'; c.beginPath(); c.arc(-22, 2, 7, 0, 7); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(-19, -3, 3.4, 0, 7); c.fill() }
  else { c.beginPath(); c.arc(-34, -8, 27, 0.35, 2.75); c.stroke(); for (const a of [0.7, 1.2, 1.7, 2.3]) { c.beginPath(); c.moveTo(-34 + Math.cos(a) * 27, -8 + Math.sin(a) * 27); c.lineTo(-34 + Math.cos(a) * 41, -8 + Math.sin(a) * 41); c.stroke() } }
  c.beginPath(); c.arc(-36, awake ? -10 : -2, 42, -2.5, -0.9); c.stroke(); c.lineWidth = 6; c.beginPath(); c.moveTo(10, 90); c.quadraticCurveTo(-18, awake ? 102 : 98, -40, awake ? 84 : 92); c.stroke()
  // The cap, striped, its tail over the back of her head with a star on the end.
  c.beginPath(); c.moveTo(66, -206); c.bezierCurveTo(10, -262, -120, -262, -190, -180); c.bezierCurveTo(-244, -130, -250, -80, -236, -30); c.bezierCurveTo(-214, -80, -190, -112, -150, -132); c.bezierCurveTo(-90, -168, -20, -166, 30, -150); c.closePath(); c.fillStyle = '#8f1f42'; c.fill(); c.save(); c.clip(); c.strokeStyle = '#e8b45a'; c.lineWidth = 13; for (let i = 0; i < 7; i++) { c.beginPath(); c.moveTo(60 - i * 48, -268 + i * 14); c.quadraticCurveTo(30 - i * 48, -200 + i * 14, 52 - i * 50, -128 + i * 26); c.stroke() } c.restore(); c.strokeStyle = '#5a1230'; c.lineWidth = 7; c.stroke()
  c.beginPath(); c.moveTo(70, -198); c.quadraticCurveTo(-60, -190, -150, -124); c.strokeStyle = '#fff0d0'; c.lineWidth = 22; c.stroke()
  c.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - 0.3, r = k % 2 ? 11 : 25; c.lineTo(-234 + Math.sin(a) * r, -12 - Math.cos(a) * r) } c.closePath(); c.fillStyle = '#ffe08a'; c.fill(); c.strokeStyle = '#7a3a34'; c.lineWidth = 5; c.stroke(); c.restore()
}
