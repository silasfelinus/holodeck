// Zuzu's wasteland (owner direction 2026-12-23: "it's a lab accident that opens a
// portal to zuzu's wasteland. We should have the Zuzu content there"): Dustwater
// Crossing by night, on the far side of the tear in Slime City's laboratory. Every one
// of Zuzu's games is played at a place of its own here. packages/wasteland says what
// stands where; Blender's town comes as a checked set and the plain one stands without
// it. Walking is the hall's own. Local only: nothing here is sent to a room.
import { Buffer, DynamicTexture, Mesh, MeshBuilder, Quaternion, Ray, Texture, TransformNode, Vector3, Vector4, VertexBuffer, VertexData } from '@babylonjs/core'
import type { AbstractMesh, BaseTexture, InstancedMesh, PickingInfo, Scene, ShaderMaterial } from '@babylonjs/core'
import { castGround, castParts, LOOKS, packedEvening } from '../../../packages/wasteland/cast.ts'
import type { Cast, Vec3 } from '../../../packages/wasteland/cast.ts'
import { plainFolkCast } from '../../../packages/wasteland/figures.ts'
import { BOUNDS, WATER, wastePlan } from '../../../packages/wasteland/plan.ts'
import type { Folk } from '../../../packages/wasteland/plan.ts'
import { POST, WASTE_PLACES, postBoards, wastePlace } from '../../../packages/wasteland/places.ts'
import type { WastePlace } from '../../../packages/wasteland/places.ts'
import { LAB_RIFT, TOWN_RIFT } from '../../../packages/wasteland/rift.ts'
import { GROUND_LIGHT } from '../../../packages/wasteland/set.ts'
import type { Square } from '../../../packages/wasteland/set.ts'
import { Gallery } from '../../../packages/wasteland/gallery.ts'
import { Shootout } from '../../../packages/wasteland/shootout.ts'
import type { Side } from '../../../packages/wasteland/shootout.ts'
import { Solids } from '../../../packages/superfamous/solids.ts'
import type { GameId } from '../../../packages/scene-protocol/games.ts'
import { captionLines } from './cinemaLayout'
import type { GameCard, GameSurface } from './gameSurface'
import { WASTE_SPACE } from './spaceLayout'
import { blankTiles, drawnTiles } from './streetTiles'
import { nearFirst } from './superfamousCity'
import { playPicture } from './cityTown'
import { wasteFlame, wasteGround, wasteSign, wasteSky, wasteWall, wasteWater } from './wasteMaterials'
import { paintNotice, paintSign, sheetOf } from './wastePaint'
import type { Placed } from './wastePaint'
import { Splinters, WasteGuns, WastePlate } from './wasteGuns'
import type { WasteHand } from './wasteGuns'
import { WasteHaunts } from './wasteHaunts'
import { WasteRift } from './wasteRift'
import type { WasteSet } from './wasteSet'
import { CUTOUT_SHEET } from './wasteCutouts'
import { DustwaterRange, cutoutSheet } from './wasteGallery'
import { BootHill } from './wasteShootout'
import type { WasteStage } from './wasteShootout'
import { WasteSound } from './wasteSound'
import { setType, typeWidth } from './woodType'

type Ctx = CanvasRenderingContext2D
const SHEET = 2048
/** How near somebody comes before they are spoken to. */
const EARSHOT = 3.4
export const WASTE_SCORES = 'holodeck.wasteland-scores.v1'
/** How high the page's eyes are, up and down behind something. */
const UP = 1.65, DUCKED = 0.84
const AHEAD = Vector3.Forward()
type Person = Folk & { mesh: Mesh; yawNow: number; said: number }

export class Wasteland {
  readonly root: TransformNode
  /** Where feet and teleports land: never drawn, the sand over it is. */
  readonly floor: Mesh
  readonly plan = wastePlan()
  /** The real game, at whichever place they are nearest. */
  surface: GameSurface | null = null
  readonly sound = new WasteSound()
  private inside = false
  private built = false
  private checked = -9
  private work: Generator<void> | undefined
  private seconds = 0
  private wall!: ShaderMaterial
  private ground!: ShaderMaterial
  private rift: WasteRift | null = null
  private readonly eyed: ShaderMaterial[] = []
  private readonly still: AbstractMesh[] = []
  private readonly textures: BaseTexture[] = []
  private readonly people: Person[] = []
  /** The pieces of whoever comes up out of Boot Hill, by name, as they came. */
  readonly pieces = new Map<string, Square>()
  private paper: { texture: DynamicTexture; at: Placed[] } | null = null
  private bubble: { mesh: Mesh; texture: DynamicTexture } | null = null
  private speaking: Person | null = null
  private boards: Mesh | null = null
  private mark: AbstractMesh | null = null
  private marked = -9
  private at: WastePlace | null = null
  private poster: { id: string; image: ImageBitmap | null } | null = null
  private here: Vec3 | null = null
  haunts: WasteHaunts | null = null
  private hill: BootHill | null = null
  private alley: DustwaterRange | null = null
  private guns: WasteGuns | null = null
  private splinters: Splinters | null = null
  private hands: readonly WasteHand[] = []
  private readonly pulled: Record<Side, boolean> = { left: true, right: true }
  private readonly down: Record<Side, boolean> = { left: false, right: false }
  /** The page's own: whether they duck, whether they load, and which gun is next. */
  private readonly keys = { duck: false, load: false }
  private turn: Side = 'right'
  private immersive = false
  private tall = UP
  private readonly reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly set: WasteSet, private readonly host: { go(place: WastePlace): void; haptic(side: Side, strength: number, ms: number): void }, private readonly store?: Pick<Storage, 'getItem' | 'setItem'>) {
    this.root = new TransformNode('wasteland', scene)
    this.root.position.set(...WASTE_SPACE.origin)
    const { min: [x0, z0], max: [x1, z1] } = BOUNDS
    this.floor = MeshBuilder.CreateGround('walkable-floor-wasteland', { width: x1 - x0, height: z1 - z0 }, scene)
    this.floor.parent = this.root; this.floor.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); this.floor.visibility = 0
    this.root.setEnabled(false)
    canvas.dataset.wasteland = 'ready'
  }

  // --- making it ---------------------------------------------------------
  meshOf(cast: Cast, name: string) {
    const mesh = new Mesh(name, this.scene), data = new VertexData()
    data.positions = cast.positions; data.indices = cast.indices; data.colors = cast.colors; data.applyToMesh(mesh)
    mesh.setVerticesData('lights', cast.lights, false, 4); mesh.setVerticesData('face', cast.faces, false, 4); mesh.setVerticesData('rim', cast.rims, false, 2)
    return this.placed(mesh)
  }
  squareOf({ name, positions, colors, lights, faces, rims, indices }: Square) {
    const mesh = new Mesh('waste-' + name, this.scene), engine = this.scene.getEngine(), data = new VertexData()
    data.positions = positions; data.indices = indices; data.applyToMesh(mesh)
    mesh.setVerticesData('face', faces, false, 4); mesh.setVerticesData('rim', rims, false, 2)
    for (const [kind, bytes] of [[VertexBuffer.ColorKind, colors], ['lights', lights]] as const) mesh.setVerticesBuffer(new VertexBuffer(engine, new Buffer(engine, bytes, false, 4, false, false, true), kind, { size: 4, type: VertexBuffer.UNSIGNED_BYTE, normalized: true, useBytes: true, stride: 4 }))
    return this.placed(mesh)
  }
  private placed(mesh: Mesh) { mesh.parent = this.root; mesh.isPickable = false; mesh.material = this.wall; mesh.metadata = { seenFrom: 400 }; return mesh }
  private sheet(name: string, width: number, height: number, mips = true) {
    const texture = new DynamicTexture('waste-' + name, { width, height }, this.scene, mips)
    texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE; texture.anisotropicFilteringLevel = 4; this.textures.push(texture)
    return texture
  }
  private *build(): Generator<void> {
    const { scene, plan } = this
    this.wall = wasteWall(scene); this.ground = wasteGround(scene)
    const tiles = blankTiles(scene, 'waste-blank-tiles', LOOKS.length)
    this.textures.push(tiles)
    for (const material of [this.wall, this.ground]) { material.setTexture('tiles', tiles); this.eyed.push(material) }
    const sky = MeshBuilder.CreateSphere('waste-night', { diameter: 900, segments: 10 }, scene)
    const night = wasteSky(scene); this.eyed.push(night); sky.material = night; sky.parent = this.root; sky.isPickable = false; sky.infiniteDistance = true; sky.metadata = { seenFrom: 900, after: 9e6 }
    yield
    this.solids()
    yield
    // The town Blender built, if it comes in time; its own plan otherwise.
    while (this.set.coming) yield
    const { squares, sand: light } = this.set, folk = new Map<string, Mesh>(), picture = this.sheet('sand-light', light?.width ?? 4, light?.height ?? 4)
    const c = picture.getContext(); if (light) c.drawImage(light, 0, 0); else c.fillRect(0, 0, 4, 4)
    picture.update(true); this.ground.setTexture('light', picture); this.ground.setVector4('lit', new Vector4(light ? 1 : 0, GROUND_LIGHT.x, GROUND_LIGHT.z, GROUND_LIGHT.metres))
    // Its lamps are in the picture; without one each point has them.
    const sand = this.placed(this.meshOf(castGround(light ? [] : plan.lamps, 420, 84), 'waste-sand'))
    sand.material = this.ground; sand.metadata = { seenFrom: 400, after: 5e6 }; this.still.push(sand)
    this.canvas.dataset.wastelandSet = squares ? 'blender' : 'plan'
    yield
    if (squares) for (const square of squares) {
      if (square.name.startsWith('foe-')) { this.pieces.set(square.name, square); continue }
      const mesh = this.squareOf(square)
      if (square.name.startsWith('folk-')) folk.set(square.name.slice(5), mesh); else this.still.push(mesh)
      yield
    } else for (const cast of castParts(plan.parts, plan.lamps)) { this.still.push(this.meshOf(cast, 'waste-' + cast.name)); yield }
    for (const one of plan.folk) {
      const mesh = folk.get(one.id) ?? this.meshOf(plainFolkCast(one.id), 'waste-folk-' + one.id)
      mesh.position.set(...one.at); mesh.rotation.y = one.yaw; this.people.push({ ...one, mesh, yawNow: one.yaw, said: -1 })
    }
    yield
    yield* this.hangSigns()
    this.kindle()
    yield
    this.rift = new WasteRift(scene, 'waste', TOWN_RIFT, LAB_RIFT, this.root, (cast, name) => this.meshOf(cast, name))
    this.speech()
    yield
    const haunts = new WasteHaunts({ scene, root: this.root, eyed: this.eyed, sound: this.sound, meshOf: (cast, name) => this.meshOf(cast, name), still: mesh => { this.still.push(mesh) }, calm: this.reducedMotion }, plan.solids, plan.panes)
    yield* haunts.make(plan.lamps)
    this.haunts = haunts
    yield
    const meshOf = (cast: Cast, name: string) => this.meshOf(cast, name)
    this.splinters = new Splinters(meshOf, this.root, this.reducedMotion); this.guns = new WasteGuns(scene, this.root, meshOf)
    const big = new WastePlate('big', this.sheet('plate-big', 1024, 320), scene, this.root, 4.2, this.eyed), small = new WastePlate('small', this.sheet('plate-small', 512, 176), scene, this.root, 0.24, this.eyed)
    yield
    const hill = new BootHill(this.stage('boot-hill', big, small), new Solids(plan.solids)), cutouts = this.sheet('cutouts', CUTOUT_SHEET.width, CUTOUT_SHEET.height)
    yield* hill.make()
    this.hill = hill
    yield* cutoutSheet(cutouts)
    this.alley = new DustwaterRange(this.stage('dustwater-range', big, small), { cutouts, board: this.sheet('range-board', 1536, 256) }, this.eyed, this.best('dustwater-range', 0).best)
    this.alley.update(0, [0, 1.65, 0], this.down)
    yield
    for (const mesh of this.still) { mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true }
    this.built = true
    this.canvas.dataset.wasteland = 'built'
    this.canvas.dataset.wastelandTriangles = String(Math.round(this.still.reduce((n, mesh) => n + mesh.getTotalIndices() / 3, 0)))
  }
  private stage(game: string, big: WastePlate, small: WastePlate): WasteStage {
    const { scene, root, pieces, sound } = this
    return { scene, root, pieces, sound, big, small, splinters: this.splinters!, meshOf: (cast, name) => this.meshOf(cast, name), squareOf: square => this.squareOf(square), haptic: (side, strength, ms) => this.host.haptic(side, strength, ms), best: score => this.best(game, score), page: () => !this.immersive }
  }
  /** The best there has been, this one included. */
  private best(game: string, score: number): { best: number; first: boolean } {
    let book: Record<string, unknown> = {}
    try { book = JSON.parse(this.store?.getItem(WASTE_SCORES) ?? '{}') as Record<string, unknown> } catch { /* a damaged list starts over */ }
    const before = typeof book?.[game] === 'number' ? book[game] as number : 0
    if (score > before) try { this.store?.setItem(WASTE_SCORES, JSON.stringify({ ...book, [game]: score })) } catch { /* kept for this visit */ }
    return { best: Math.max(before, score), first: score > before && score > 0 }
  }
  /** Everything there is to bump into, as one thing that is never drawn. */
  private solids() {
    const boxes = this.plan.solids.map(({ min, max }) => { const box = MeshBuilder.CreateBox('waste-solid', { width: max[0] - min[0], height: max[1] - min[1], depth: max[2] - min[2] }, this.scene); box.position.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2); return box })
    const solid = Mesh.MergeMeshes(boxes, true, true)!
    solid.name = 'waste-solid'; solid.parent = this.root; solid.visibility = 0; solid.checkCollisions = true; solid.isPickable = false; solid.freezeWorldMatrix()
  }
  private *hangSigns(): Generator<void> {
    const { signs, notices, lamps } = this.plan, all = [...signs, ...notices]
    const at = sheetOf([...signs.map(s => { const k = Math.min(150, 1100 / s.width); return [s.width * k, s.height * k] as const }), ...notices.map(n => n.bust ? [230, 330] as const : [126, 168] as const)], SHEET)
    const texture = this.sheet('signs', SHEET, SHEET), c = texture.getContext() as unknown as Ctx
    const cell = (i: number, paint: (w: number, h: number) => void) => { const { x, y, w, h } = at[i]!; c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); paint(w, h); c.restore() }
    for (const [i, sign] of signs.entries()) { cell(i, (w, h) => paintSign(c, sign, w, h, i)); if (i % 6 === 5) yield }
    notices.forEach((notice, i) => cell(signs.length + i, (w, h) => paintNotice(c, notice, w, h, signs.length + i, null)))
    texture.update(true); this.paper = { texture, at }
    yield
    const material = wasteSign(this.scene); material.setTexture('sheet', texture); this.eyed.push(material)
    const light = packedEvening(lamps), boards = new Set(postBoards().map(board => board.text))
    const hang = (name: string, list: readonly number[]) => {
      const positions: number[] = [], uvs: number[] = [], lights: number[] = [], indices: number[] = []
      for (const i of list) {
        const { at: [x, y, z], yaw, width: w, height: h, tilt = 0 } = all[i]! as typeof signs[number], cell = at[i]!, base = positions.length / 3, s = Math.sin(yaw), k = Math.cos(yaw), out = -Math.sin(tilt), up = Math.cos(tilt)
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { positions.push(x - k * a * w / 2 + s * b * h / 2 * out, y + b * h / 2 * up, z + s * a * w / 2 + k * b * h / 2 * out); uvs.push((cell.x + (a > 0 ? cell.w - 1 : 1)) / SHEET, 1 - (cell.y + (b > 0 ? 1 : cell.h - 1)) / SHEET); lights.push(...light([x + s * 0.4, y, z + k * 0.4], [s, 0, k])) }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
      }
      const mesh = new Mesh('waste-' + name, this.scene), data = new VertexData()
      data.positions = positions; data.uvs = uvs; data.indices = indices; data.applyToMesh(mesh); mesh.setVerticesData('lights', lights, false, 4)
      this.placed(mesh); mesh.material = material; this.still.push(mesh)
      return mesh
    }
    const post = signs.map((sign, i) => ({ sign, i })).filter(({ sign }) => sign.kind === 'arrow' && boards.has(sign.text)).map(({ i }) => i)
    hang('signs', all.map((_, i) => i).filter(i => !post.includes(i)))
    // The post's own boards answer to a hand.
    this.boards = hang('post', post)
    this.mark = this.meshOf({ ...[...castParts([{ shape: 'box', at: [0, -POST.tall / 2 - 0.03, 0], size: [POST.wide + 0.08, POST.tall + 0.06, 0.02], color: '#ffd45a', look: 'glow' }], [])][0]! }, 'waste-mark')
    this.mark.setEnabled(false)
    // Faces for the papers, when they come.
    notices.forEach((notice, n) => { if (notice.bust) void playPicture(`zuzu-showdown-portraits/${notice.bust}-bust-hd`).then(image => { if (!image) return; const i = signs.length + n; cell(i, (w, h) => paintNotice(c, notice, w, h, i, image)); image.close(); texture.update(true) }) })
  }
  /** Fires, and the water. */
  private kindle() {
    const { scene, plan } = this, flame = wasteFlame(scene), first = new Mesh('waste-flame', scene), data = new VertexData()
    data.positions = [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]; data.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; data.indices = [0, 1, 2, 0, 2, 3]; data.applyToMesh(first)
    plan.flames.forEach(({ at, size }, i) => { const one: Mesh | InstancedMesh = i ? first.createInstance('waste-flame-' + i) : first; one.parent = this.root; one.position.set(...at); one.scaling.setAll(size); one.isPickable = false; one.alwaysSelectAsActiveMesh = false; one.metadata = { seenFrom: size > 0.2 ? 200 : 30 } })
    first.material = flame; this.eyed.push(flame)
    const water = wasteWater(scene), pool = new Mesh('waste-water', scene), [rx, rz] = WATER.half, around = 40, positions = [0, 0, 0], indices: number[] = [], rim = new VertexData()
    for (let i = 0; i < around; i++) { const a = i / around * Math.PI * 2; positions.push(Math.sin(a) * rx * 1.02, 0, Math.cos(a) * rz * 1.02); indices.push(0, 1 + i, 1 + (i + 1) % around) }
    rim.positions = positions; rim.indices = indices; rim.applyToMesh(pool); pool.setVerticesData('lights', new Array<number>(positions.length / 3 * 4).fill(1), false, 4)
    this.placed(pool); pool.position.set(WATER.at[0], 0.025, WATER.at[2]); pool.material = water; this.eyed.push(water); this.still.push(pool)
  }

  // --- being there -------------------------------------------------------
  get isBuilt() { return this.built }
  get isInside() { return this.inside }
  /** Begin making it before anyone steps in: called while they are near the tear. */
  prepare() { this.set.start(this.plan); if (!this.built) { this.work ??= this.build(); if (this.work.next().done) this.work = undefined } }
  /** On the way to it: a step a frame. Where frames are long already, as on a slow computer, a share of each, or it would take minutes. */
  approach(ms: number) { const until = performance.now() + (ms > 100 ? Math.min(250, ms * 0.3) : 0); do this.prepare(); while (!this.built && !this.set.coming && performance.now() < until) }
  /** The view of the laboratory, for this side of the tear, and of this place for the other. */
  get views() { return this.set.views }
  local(eyes: Vector3): Vec3 { const [x, y, z] = WASTE_SPACE.origin; return [eyes.x - x, eyes.y - y, eyes.z - z] }
  point([x, y, z]: Vec3): Vec3 { const o = WASTE_SPACE.origin; return [o[0] + x, o[1] + y, o[2] + z] }
  /** Eyes where somebody is put down who asked for a place. */
  spot(place: WastePlace): { position: Vec3; target: Vec3 } { const { feet, look } = place; return { position: this.point([feet[0], 1.65, feet[2]]), target: this.point(look) } }
  arrival() { return { position: this.point([0.2, 1.65, -42.6]), target: this.point([0, 2.3, 0]) } }
  /** The page's eyes: at standing height, and on the map. */
  hold(eyes: Vector3) {
    if (!this.inside) return
    const { min, max } = BOUNDS, o = WASTE_SPACE.origin
    eyes.y = o[1] + this.tall; eyes.x = Math.max(o[0] + min[0] + 0.4, Math.min(o[0] + max[0] - 0.4, eyes.x)); eyes.z = Math.max(o[2] + min[1] + 0.4, Math.min(o[2] + max[1] - 0.4, eyes.z))
  }

  update(inside: boolean, eyes: Vector3 | undefined, look: Vector3 | undefined, deltaMs: number, immersive: boolean, covered = false) {
    if (inside !== this.inside) {
      this.inside = inside
      this.root.setEnabled(inside)
      this.scene.setRenderingOrder(0, inside ? nearFirst : null)
      this.canvas.dataset.wastelandInside = String(inside)
      if (!inside) { this.guns?.away(); this.tall = UP; this.hush(); this.open(null); if (this.surface) this.surface.active = false }
    }
    const dt = Math.min(0.1, deltaMs / 1000)
    this.sound.update(inside ? 1 : 0, this.here ?? [0, 0, 0], look ? [look.x, look.y, look.z] : undefined)
    if (!inside || !eyes) return
    if (!this.built) { const until = performance.now() + (covered ? 250 : 12); do this.prepare(); while (!this.built && !this.set.coming && performance.now() < until); if (!this.built) return }
    this.seconds += dt
    const here = this.here = this.local(eyes)
    if (this.set.tiles) { const data = this.set.tiles; this.set.tiles = null; void drawnTiles(this.scene, data, 'waste-tiles', LOOKS.length).then(tiles => { this.textures.push(tiles); for (const material of [this.wall, this.ground]) { material.setTexture('tiles', tiles); material.setFloat('drawn', 1) } this.canvas.dataset.wastelandTiles = 'drawn' }, () => undefined) }
    const gaze = look ?? AHEAD, slow = this.reducedMotion ? this.seconds * 0.15 : this.seconds
    for (const material of this.eyed) { material.setVector3('eye', eyes); material.setVector3('gaze', gaze); material.setFloat('now', slow % 1000) }
    this.rift!.look(this.set.views.lab); this.rift!.update(this.reducedMotion ? dt * 0.2 : dt)
    this.listen(here, eyes, dt)
    this.haunts!.update(dt, here, [gaze.x, gaze.y, gaze.z], this.wide(immersive))
    this.shoot(here, dt, immersive)
    this.attend(here)
    if (this.marked < this.seconds - 0.12) this.mark!.setEnabled(false)
    if (!immersive && look) this.mouse()
    this.canvas.dataset.wastelandAt = here.map(v => v.toFixed(1)).join(',')
    this.canvas.dataset.wastelandFront = this.at?.id ?? ''
    // What the drawing itself could not make of a material; a check asks.
    if (this.seconds - this.checked > 2) { this.checked = this.seconds; this.canvas.dataset.wastelandBroken = [...new Set([this.wall, this.ground, ...this.eyed])].filter(m => m.getEffect()?.getCompilationError()).map(m => m.name).join(); this.canvas.dataset.wastelandHaunts = [this.haunts!.rules.crows.length, this.haunts!.rules.shapes.filter(s => s.here > 0).length, this.haunts!.rules.watchers.filter(w => w.on).length].join() }
  }

  /** How far to the side they could be seeing something, as a cosine, with a little over. */
  private wide(immersive: boolean) {
    if (immersive) return 0.42
    const engine = this.scene.getEngine(), half = Math.tan((this.scene.activeCamera?.fov ?? 0.8) / 2), across = engine.getRenderWidth() / Math.max(1, engine.getRenderHeight())
    return Math.cos(Math.min(1.4, Math.atan(half * Math.hypot(1, across)) + 0.1))
  }

  // --- the shooting --------------------------------------------------------
  /** Whether there are guns in their hands: only where there is something to shoot. */
  get armed() { return this.inside && !!this.here && (Shootout.inside(this.here) || Gallery.inside(this.here)) }
  /** The one they stand in. */
  private get playing() { return this.here && Gallery.inside(this.here) ? this.alley! : this.hill! }
  /** The hands of a headset, every frame, in place of its triggers' own events. */
  holdHands(hands: readonly WasteHand[]) { this.hands = hands }
  /** The page: `duck` is held behind something, `load` to fill the guns. */
  key(what: 'duck' | 'load', held: boolean) { this.keys[what] = held }
  /** A click on the page. True when a gun answered it. */
  click(ray: Ray): boolean {
    if (!this.armed || !this.guns) return false
    const { game } = this.playing, side = game.rounds[this.turn] || !game.rounds[this.turn === 'left' ? 'right' : 'left'] ? this.turn : this.turn === 'left' ? 'right' : 'left'
    this.turn = side === 'left' ? 'right' : 'left'
    this.fire(side, ray)
    return true
  }
  private fire(side: Side, ray: Ray) {
    const from = this.local(ray.origin), shot = this.playing.fire(side, from, [ray.direction.x, ray.direction.y, ray.direction.z])
    if (!shot) return
    this.guns!.shot(side); this.splinters!.line(this.guns!.muzzle(side), shot.to); this.sound.shot(from, from); this.host.haptic(side, 0.8, 45)
    this.canvas.dataset.wastelandShots = String(Number(this.canvas.dataset.wastelandShots ?? 0) + 1)
  }
  private shoot(here: Vec3, dt: number, immersive: boolean) {
    const { guns, hill, alley } = this
    if (!guns || !hill || !alley) return
    const { armed, down, scene } = this
    this.immersive = immersive
    for (const side of ['left', 'right'] as const) {
      const hand = this.hands.find(h => h.side === side)
      down[side] = immersive ? !!hand && hand.way.y < -0.8 : this.keys.load
      // A trigger that was already down when they walked in does not count.
      if (!hand || hand.busy || !armed) { this.pulled[side] = true; continue }
      if (this.playing === alley) alley.touch(this.local(hand.at))
      if (hand.trigger && !this.pulled[side] && !down[side]) this.fire(side, new Ray(hand.from, hand.way, 90))
      this.pulled[side] = hand.trigger
    }
    this.tall += ((!immersive && armed && this.keys.duck ? DUCKED : UP) - this.tall) * (1 - Math.exp(-dt * 14))
    guns.update(dt, armed, this.hands, scene.activeCamera, immersive, down)
    this.splinters!.update(dt)
    const on = armed ? this.playing : null
    // Whoever is not being played puts its things away first: they share the plates.
    for (const one of [hill, alley]) if (one !== on) one.away(here, dt)
    const { small, big } = hill
    if (on) on.update(dt, here, down); else { small.mesh.setEnabled(false); big.mesh.setEnabled(false) }
    // How it goes: on the back of the left gun, or low in front of the page.
    const eye = scene.activeCamera
    if (small.mesh.isEnabled() && eye) {
      if (immersive) { const hand = guns.holds('left') ? guns.node('left') : guns.node('right'); small.mesh.parent = hand; small.mesh.position.set(0, 0.16, -0.03); small.mesh.rotationQuaternion = null; small.mesh.rotation.set(0.35, 0, 0); small.mesh.scaling.setAll(0.8) }
      else { const o = WASTE_SPACE.origin, off = new Vector3(0, -0.79 * 0.4 * Math.tan(eye.fov / 2), 0.4).rotateByQuaternionToRef(eye.absoluteRotation, new Vector3()); small.mesh.parent = this.root; small.mesh.position.set(eye.globalPosition.x + off.x - o[0], eye.globalPosition.y + off.y - o[1], eye.globalPosition.z + off.z - o[2]); small.mesh.rotationQuaternion = eye.absoluteRotation.clone(); small.mesh.scaling.setAll(0.55) }
    }
    const { game } = hill
    this.canvas.dataset.wastelandArmed = String(armed)
    this.canvas.dataset.wastelandHill = [game.phase, game.stretch, game.left, game.hearts, game.score].join()
    this.canvas.dataset.wastelandAlley = [alley.game.phase, alley.game.round, alley.game.hearts, alley.game.score].join()
  }

  /** Whoever is near looks round, and the nearest has something to say. */
  private listen(here: Vec3, eyes: Vector3, dt: number) {
    let near: Person | null = null, least = EARSHOT
    // At the counter there is something better to look at than what anybody says.
    const busy = this.alley?.game.phase === 'on'
    for (const one of this.people) {
      const dx = here[0] - one.at[0], dz = here[2] - one.at[2], far = Math.hypot(dx, dz)
      // A little round from how they were sitting, and only while somebody is there. Zuzu does not look up.
      const off = Math.atan2(Math.sin(Math.atan2(dx, dz) - one.yaw), Math.cos(Math.atan2(dx, dz) - one.yaw)), want = one.yaw + (far < 6 && one.id !== 'zuzu' && one.id !== 'coyote' ? Math.max(-0.5, Math.min(0.5, off)) : 0)
      one.yawNow += (want - one.yawNow) * Math.min(1, dt * 3); one.mesh.rotation.y = one.yawNow
      if (!this.reducedMotion) one.mesh.scaling.y = 1 + 0.006 * Math.sin(this.seconds * 1.7 + one.at[0])
      const reach = one.id === 'mittens' ? Math.hypot(dx, dz, here[1] - one.at[1]) * 0.7 : far
      if (reach < least && !busy) { least = reach; near = one }
    }
    if (near !== this.speaking) { this.speaking = near; if (near) { near.said = (near.said + 1) % near.says.length; this.say(near, near.says[near.said]!) } else this.hush() }
    const bubble = this.bubble!
    if (!this.speaking) return
    const { at, id } = this.speaking, high = { zuzu: 1.62, coyote: 2.12, mittens: 1.2, ash: 2.2 }[id as 'zuzu'] ?? 2.45, x = here[0] - at[0], z = here[2] - at[2], far = Math.hypot(x, z) || 1
    bubble.mesh.position.set(at[0] + x / far * 0.45, at[1] + high, at[2] + z / far * 0.45); bubble.mesh.rotation.set(0, Math.atan2(-x, -z), 0)
    void eyes
  }
  private speech() {
    const texture = this.sheet('bubble', 768, 320), mesh = MeshBuilder.CreatePlane('waste-bubble', { width: 1.5, height: 0.625 }, this.scene), material = wasteSign(this.scene)
    material.setTexture('sheet', texture); mesh.setVerticesData('lights', new Array<number>(16).fill(0.75), false, 4)
    this.eyed.push(material); mesh.parent = this.root; mesh.isPickable = false; mesh.material = material; mesh.metadata = { seenFrom: 60 }; mesh.setEnabled(false)
    this.bubble = { mesh, texture }
  }
  private say(who: Person, text: string) {
    const { mesh, texture } = this.bubble!, c = texture.getContext() as unknown as Ctx
    c.clearRect(0, 0, 768, 320); c.beginPath(); c.moveTo(60, 14); c.lineTo(720, 22); c.quadraticCurveTo(756, 26, 754, 60); c.lineTo(748, 206); c.quadraticCurveTo(746, 240, 712, 240); c.lineTo(424, 240); c.lineTo(384, 306); c.lineTo(362, 240); c.lineTo(52, 236); c.quadraticCurveTo(16, 234, 16, 200); c.lineTo(20, 50); c.quadraticCurveTo(22, 14, 60, 14); c.closePath()
    c.fillStyle = '#fbf0d2'; c.fill(); c.lineWidth = 11; c.strokeStyle = '#1b1214'; c.stroke()
    c.fillStyle = '#1b1214'; c.textAlign = 'center'; c.textBaseline = 'middle'
    let size = 52, lines: string[] = []
    do { size -= 3; c.font = `800 ${size}px "Trebuchet MS", Verdana, sans-serif`; lines = captionLines(text, line => c.measureText(line).width, 650, 9) } while (lines.length * size * 1.18 > 196 && size > 24)
    lines.forEach((line, i) => c.fillText(line, 384, 128 + (i - (lines.length - 1) / 2) * size * 1.18))
    texture.update(true); mesh.setEnabled(true); this.canvas.dataset.wastelandSays = `${who.id}: ${text}`
  }
  private hush() { this.speaking = null; this.bubble?.mesh.setEnabled(false); this.canvas.dataset.wastelandSays = '' }

  /** One screen for all of Zuzu's games: it waits at whichever is nearest. */
  private attend(here: Vec3) {
    const { surface } = this
    if (!surface) return
    const far = (place: WastePlace) => { const { at, yaw, lean } = place.screen!, dx = here[0] - at[0], dz = here[2] - at[2]; return lean < 0.5 && dx * Math.sin(yaw) + dz * Math.cos(yaw) < 0 ? Infinity : Math.hypot(dx, dz) }
    const now = this.at ? far(this.at) : Infinity
    if (!this.at || (now > 8 && !(surface.playing && now < 12))) {
      let best: WastePlace | null = null, least = 7.5
      for (const place of WASTE_PLACES) if (place.screen) { const metres = far(place); if (metres < least) { least = metres; best = place } }
      if (best !== this.at) this.open(best)
    }
    surface.active = !!this.at && far(this.at) < 5
  }
  private open(place: WastePlace | null) {
    const surface = this.surface
    if (!surface || place === this.at) return
    this.at = place
    surface.root.setEnabled(!!place)
    this.poster?.image?.close(); this.poster = null
    if (!place?.screen || !place.game) return
    const { at, yaw, width, lean } = place.screen
    surface.root.position.set(...at); surface.root.scaling.setAll(width / surface.options.width)
    // A surface is seen from its own -z; lying back, its top goes away from whoever stands before it.
    surface.root.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw + Math.PI, lean, 0)
    this.poster = { id: place.id, image: null }
    surface.show(place.game as GameId, (c, card) => this.card(c, place, card))
    if (place.art) void playPicture(place.art).then(image => { if (this.poster?.id !== place.id) { image?.close(); return } this.poster.image = image; if (image) surface.repaint() })
  }
  private card(c: Ctx, place: WastePlace, card: GameCard) {
    const image = this.poster?.image, w = 1280, h = 800
    c.fillStyle = '#7a2c1c'; c.fillRect(0, 0, w, h)
    if (image) { const k = Math.max(w / image.width, h / image.height); c.drawImage(image, (w - image.width * k) / 2, (h - image.height * k) * 0.35, image.width * k, image.height * k) }
    // A torn strip across the foot of the poster.
    c.beginPath(); c.moveTo(0, 548); for (let i = 1; i <= 32; i++) c.lineTo(i * 40, 548 + (i * 37 % 23) - 11); c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.fillStyle = '#e6cd98'; c.fill(); c.lineWidth = 8; c.strokeStyle = '#1b1214'; c.stroke()
    const line = (text: string, y: number, high: number, wide: number, color: string) => { const squeeze = Math.min(1.1, wide / (typeWidth(text) * high)); c.fillStyle = color; setType(c, text, 44, y, high, squeeze) }
    line(card.title, 592, 82, 800, '#1b1214'); line(place.line, 706, 34, 800, '#a5281c')
    const go = card.line.replace('…', ''), high = 46, wide = Math.min(330, typeWidth(go) * high) + 50
    c.fillStyle = '#a5281c'; c.fillRect(w - 40 - wide, 590, wide, 96); c.strokeRect(w - 40 - wide, 590, wide, 96); c.fillStyle = '#fbf0d2'; setType(c, go, w - 40 - wide + 25, 615, high, (wide - 50) / (typeWidth(go) * high))
    c.fillStyle = '#4a342a'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.font = '700 25px "Trebuchet MS", Arial, sans-serif'; captionLines(card.note, text => c.measureText(text).width, 380, 2).forEach((text, i) => c.fillText(text, w - 42, 716 + i * 32))
  }

  // --- hands ---------------------------------------------------------------
  /** The post's board under a ray. */
  aimsAt(ray: Ray): PickingInfo | null {
    const { boards, here } = this
    if (!boards || !here || !this.inside || Math.hypot(here[0] - POST.at[0], here[2] - POST.at[2]) > 14) return null
    const hit = ray.intersectsMesh(boards as never)
    if (!hit.hit) return null
    hit.pickedMesh ??= boards
    const board = postBoards()[Math.floor(hit.faceId / 2)]
    if (board && this.mark) { this.mark.position.set(board.at[0], board.at[1], board.at[2] + 0.012); this.mark.setEnabled(true); this.marked = this.seconds }
    return hit
  }
  /** A click on the page: a shot where there are guns, and a board where there is one. */
  press(ray: Ray) { return this.click(ray) || this.pickRay(ray) }
  /** The ground a tap on the page's picture is at, in the world's metres: near enough, first on the way, and with room to stand. */
  groundAt(ray: Ray): Vec3 | null {
    if (!this.built || this.armed) return null
    const walls = this.walls ??= new Solids(this.plan.solids), from = this.local(ray.origin), { x, y, z } = ray.direction, hit = walls.trace(from, [from[0] + x * 40, from[1] + y * 40, from[2] + z * 40])
    if (!hit || hit.solid || !walls.free([hit.point[0], 1, hit.point[2]], 0.45)) return null
    return this.point([hit.point[0], 0, hit.point[2]])
  }
  private walls?: Solids
  /** Goes where the board under the ray points. */
  pickRay(ray: Ray): boolean {
    const hit = this.aimsAt(ray), board = hit && postBoards()[Math.floor(hit.faceId / 2)]
    if (!board) return false
    this.host.go(board.place)
    return true
  }
  private mouse() { const { scene } = this; if (this.here && Math.hypot(this.here[0] - POST.at[0], this.here[2] - POST.at[2]) < 14) this.aimsAt(scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera)) }
  placeNamed(id: WastePlace['id']) { return wastePlace(id) }

  dispose() { this.rift?.dispose(); this.sound.dispose(); this.poster?.image?.close(); for (const texture of this.textures) texture.dispose(); this.root.dispose(false, true) }
}
