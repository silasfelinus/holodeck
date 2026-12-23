// The Superfamous city in the headset and on the page (t-053): a fame-mad city of
// screens, cat shops and stores for heroes and villains. A visitor starts on foot
// and finds fire, stone, air and ice. What stands where, how each power behaves
// and what has been found are pure packages (packages/superfamous); this file
// draws them and passes input in.
// Nothing here is sent to a room: the city is each visitor's own.
import { Buffer, DynamicTexture, Mesh, MeshBuilder, Quaternion, Texture, TransformNode, Vector3, VertexBuffer, VertexData } from '@babylonjs/core'
import type { AbstractMesh, InstancedMesh, Node, PickingInfo, Ray, Scene, ShaderMaterial } from '@babylonjs/core'
import { OUCH } from '../../../packages/superfamous/brands.ts'
import { AIRSHIP, CAFE, CITY, RAIL, cityPlan, dice } from '../../../packages/superfamous/plan.ts'
import type { CityPlan, Gate, Panel, Part, Power, Vec3 } from '../../../packages/superfamous/plan.ts'
import { castCity, castGround, castThing } from '../../../packages/superfamous/shape.ts'
import type { Cast } from '../../../packages/superfamous/shape.ts'
import { STREET_LIGHT } from '../../../packages/superfamous/set.ts'
import type { Square } from '../../../packages/superfamous/set.ts'
import { Solids } from '../../../packages/superfamous/solids.ts'
import { FLY, fistWish, glide, reachOf, reachesOut, stickWish, tunnel } from '../../../packages/superfamous/flight.ts'
import { FireField, Palm, airshipAt } from '../../../packages/superfamous/fire.ts'
import type { FireEvent } from '../../../packages/superfamous/fire.ts'
import { BLOCK, BREATH, Critics, CRITICS, Feet, Kit, POWERS, POWER_ORDER, Quarry, atMouth, breathInto, breathOn } from '../../../packages/superfamous/powers.ts'
import type { Block } from '../../../packages/superfamous/powers.ts'
import { GRAB, Hunt } from '../../../packages/superfamous/hunt.ts'
import { AD_CELLS, AD_COUNT, BIG_ADS, DUSK, FINALE_CELL, FRONTS, GROUND, SHEET, SHOUT_CELL, TICKER_SIZE, bladeCell, drawShout, frontCell, paintAds, paintDusk, paintFronts, paintGround, paintSigns, paintTicker, signCell } from './cityArt'
import type { Cell, Ctx } from './cityArt'
import { flameMaterial, glowMaterial, groundMaterial, paperMaterial, screenMaterial, skyMaterial, wallMaterial } from './cityShaders'
import { CityAudio } from './cityAudio'
import { ComfortVignette } from './comfortVignette'
import type { CityPictures } from './cityPictures'
import type { CitySet } from './citySet'
import { CITY_SPACE, cityPoint } from './spaceLayout'

/** One tracked hand this frame, in world metres. `busy` is a hand holding the tablet or pointing at something that answers a trigger. */
export type CityHand = { side: 'left' | 'right'; at: Vector3; point: Vector3; squeeze: boolean; trigger: boolean; busy: boolean }
export type CityStick = { x: number; y: number }
/** `admin` is whether this visitor may switch every power on at once. */
export type CityTravel = { leave(): void; haptic(side: 'left' | 'right', strength: number): void; admin(): boolean }
/** What a held trigger is doing. */
type Doing = { kind: 'fire' } | { kind: 'stone'; block: Block; from: number } | { kind: 'ice' } | { kind: 'nothing' }

const SPARKS = 260
const TRAIL: readonly Vec3[] = [[1, 0.85, 0.35], [1, 0.45, 0.75], [0.45, 0.85, 1]]
type Spark = { at: Vec3; way: Vec3; tone: Vec3; size: number; born: number; life: number; drag: number }
type Show = { ad: number; until: number; changed: number; hit: number }
const TONES: readonly Vec3[] = [[1, 0.35, 0.72], [0.36, 0.72, 1], [1, 0.74, 0.3], [0.66, 0.4, 1], [0.34, 1, 0.7]]

export class SuperfamousCity {
  readonly root: TransformNode
  /** The street: teleport and picks land on it. */
  readonly floor: Mesh
  readonly plan: CityPlan = cityPlan()
  readonly solids = new Solids(this.plan.solids)
  readonly hunt: Hunt
  readonly kit: Kit
  readonly quarry = new Quarry(this.solids)
  readonly critics = new Critics(this.plan.critics, this.solids)
  private readonly feet = new Feet()
  private readonly doing: { left: Doing | null; right: Doing | null; page: Doing | null } = { left: null, right: null, page: null }
  private readonly chill = new Map<string, number>()
  private breath: { from: Vec3; way: Vec3 } | null = null
  private shove = { until: 0, x: 0, z: 0 }
  private stood: Vec3 | null = null
  private immersive = false
  private pageRay: Ray | null = null
  private pageHeld = 0
  /** The power a click uses on the page; the newest one found, or the one a number key chose. */
  private chosen: Power = 'fire'
  private sure = -9
  readonly field = new FireField(this.solids)
  readonly audio = new CityAudio()
  private readonly vignette: ComfortVignette
  private readonly palms = { left: new Palm(), right: new Palm() }
  private readonly flying = { left: false, right: false }
  private readonly squeezed = { left: false, right: false }
  private speed: Vec3 = [0, 0, 0]
  private inside = false
  private built = false
  private work?: Generator<void>
  private seconds = 0
  private readonly still: Mesh[] = []
  private readonly textures: DynamicTexture[] = []
  private wall!: ShaderMaterial
  private screens?: { mesh: Mesh; material: ShaderMaterial; uv: Float32Array; show: Float32Array; state: Show[] }
  private ads: DynamicTexture[] = []
  private ticker?: ShaderMaterial
  private sparks: Spark[] = []
  private sparkMesh?: { mesh: Mesh; positions: Float32Array; colors: Float32Array }
  private elements?: { shrines: Map<Power, TransformNode>; gates: Map<string, Mesh>; flames: ShaderMaterial; blocks: AbstractMesh[]; tomatoes: AbstractMesh[] }
  private moving?: { train: AbstractMesh[]; taxis: AbstractMesh[]; ship: TransformNode; drones: AbstractMesh[]; balls: AbstractMesh[]; orbs: AbstractMesh[]; beams: TransformNode[] }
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

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly pictures: CityPictures, private readonly set: CitySet, private readonly travel: CityTravel, storage?: Storage) {
    this.hunt = new Hunt(this.plan.orbs, storage)
    this.kit = new Kit(storage, this.plan.gates)
    this.shutGates()
    this.chosen = this.newest()
    this.root = new TransformNode('superfamous-city', scene)
    this.root.position.set(...CITY_SPACE.origin)
    this.floor = this.meshOf(castGround(this.plan, CITY_SPACE.ground, 68), 'walkable-floor-superfamous')
    this.floor.isPickable = true
    this.vignette = new ComfortVignette(scene)
    const panel = (name: string, place: Panel, width: number, height: number) => {
      const texture = new DynamicTexture(name, { width, height }, scene, true), mesh = this.quads(name, [{ panel: place, cell: [0, 0, width, height] }], width, height)
      const material = paperMaterial(scene, name)
      material.setTexture('picture', texture); material.setVector2('shift', { x: 0, y: 0 } as never); material.backFaceCulling = false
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
    canvas.dataset.superfamous = 'ready'
  }

  // --- making it ---------------------------------------------------------
  private meshOf(cast: Cast, name: string) {
    const mesh = new Mesh(name, this.scene), data = new VertexData()
    data.positions = cast.positions; data.indices = cast.indices; data.colors = cast.colors
    data.applyToMesh(mesh)
    mesh.setVerticesData('face', cast.faces, false, 4)
    mesh.parent = this.root
    mesh.isPickable = false
    return mesh
  }
  /** One square as it came: its numbers go to the graphics chip as they are. */
  private squareOf({ name, positions, colors, faces, indices }: Square) {
    const mesh = new Mesh('city-' + name, this.scene), engine = this.scene.getEngine(), data = new VertexData()
    data.positions = positions; data.indices = indices
    data.applyToMesh(mesh)
    mesh.setVerticesData('face', faces, false, 4)
    mesh.setVerticesBuffer(new VertexBuffer(engine, new Buffer(engine, colors, false, 4, false, false, true), VertexBuffer.ColorKind, { size: 4, type: VertexBuffer.UNSIGNED_BYTE, normalized: true, useBytes: true, stride: 4 }))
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
    sky.material = dusk; sky.parent = this.root; sky.isPickable = false; sky.infiniteDistance = true
    yield
    const ground = groundMaterial(scene, GROUND)
    ground.setTexture('streets', this.sheet('streets', SHEET, SHEET, paintGround))
    this.floor.material = ground
    this.floor.metadata = { seenFrom: 400 }
    yield
    this.wall = wallMaterial(scene)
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
    signs.material = this.paper('signs', this.sheet('signs', SHEET, SHEET, paintSigns), 1.08)
    yield
    const fronts = this.quads('city-fronts', plan.fronts.map(panel => ({ panel, cell: frontCell(panel.trade, panel.art) })), FRONTS.width, FRONTS.height)
    fronts.material = this.paper('fronts', this.sheet('fronts', FRONTS.width, FRONTS.height, paintFronts))
    yield
    const strip = this.sheet('ticker', TICKER_SIZE.width, TICKER_SIZE.height, paintTicker, true)
    const tickers = this.quads('city-tickers', plan.tickers.map(panel => { const long = panel.width / panel.height * TICKER_SIZE.height; return { panel, cell: [panel.offset * TICKER_SIZE.width, 0, long, TICKER_SIZE.height] as Cell } }), TICKER_SIZE.width, TICKER_SIZE.height)
    tickers.material = this.ticker = this.paper('ticker', strip, 1.1)
    this.still.push(signs, fronts, tickers)
    yield
    for (const sheet of [0, 1] as const) { this.ads.push(this.sheet('ads-' + sheet, SHEET, SHEET, c => { paintAds(c, sheet, name => this.pictures.get(name)); if (sheet) this.shout(c, OUCH[0]!, SHOUT_CELL) })); yield }
    this.makeScreens()
    this.makeHalos()
    yield
    this.makeMoving()
    yield
    this.makeElements()
    yield
    this.makeSparks()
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
    const state = list.map((screen, i) => ({ ad: screen.giant ? i % BIG_ADS : Math.floor(roll() * AD_COUNT), until: 3 + roll() * 9, changed: -99, hit: -99 }))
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
    // The monorail is a cat: ears on every roof and a face on the front.
    const face = (z: number, turn: number) => [-1, 1].flatMap(s => [p('ball', [s * 0.62, 1.5, z], [0.6, 0.66, 0.2], '#b8ff6a', 'glow'), p('ball', [s * 0.62, 1.53, z + turn * 0.1], [0.16, 0.56, 0.1], '#120626')]).concat(p('ball', [0, 1.05, z + turn * 0.04], [0.34, 0.24, 0.2], '#ff5f8a'))
    const train = this.thing('train', [
      p('box', [0, 0.35, 0], [2.6, 2.3, 7.4], '#fff0dc'), p('box', [0, 1.35, 0], [2.66, 0.85, 6.6], '#ffe0a0', 'glow'), p('box', [0, 0.3, 0], [2.7, 0.35, 7.5], '#ff4f9a'), p('box', [0, 2.62, 0], [2.1, 0.2, 6.8], '#ff4f9a'),
      ...[-1, 1].flatMap(z => [-1, 1].map(s => p('cone', [s * 0.8, 2.6, z * 3.2], [0.9, 0.9, 0.5], '#fff0dc', 'plain', { top: 0 }))), ...face(3.72, 1), ...face(-3.72, -1),
    ], RAIL.cars)
    const taxis = this.thing('taxi', [
      p('box', [0, 0.35, 0], [1.8, 0.62, 4.2], '#ffc832'), p('box', [0, 0.95, -0.2], [1.6, 0.62, 2.2], '#3a2c58'), p('box', [0, 1.56, -0.2], [1.5, 0.1, 2], '#ffc832'),
      ...[-1, 1].flatMap(s => [p('cone', [s * 0.5, 1.64, -0.2], [0.5, 0.52, 0.3], '#ffc832', 'plain', { top: 0 }), p('ball', [s * 0.6, 0.5, 2.05], [0.36, 0.26, 0.2], '#fff6d0', 'glow'), p('ball', [s * 0.65, 0.5, -2.06], [0.36, 0.2, 0.14], '#ff2b3d', 'glow')]),
      p('box', [0, 0.18, 0], [1.4, 0.1, 3.4], '#5fe0e6', 'glow'),
    ], 18)
    const { length: long, width: wide } = AIRSHIP
    const hull = this.thing('airship', [
      p('ball', [0, 0, 0], [wide, wide, long], '#ff86b8'), p('box', [0, wide / 2 - 0.16, -long * 0.02], [wide * 1.0, 0.3, long * 0.72], '#ffd23f'),
      p('box', [0, -1.7, 1], [2.3, 1.9, 6], '#fff0dc'), p('box', [0, -1.05, 1], [2.36, 0.7, 5.4], '#ffe0a0', 'glow'),
      ...[-1, 1].flatMap(s => [p('cone', [s * 2.2, wide - 1.5, long * 0.26], [2.6, 3.4, 1.4], '#ff86b8', 'plain', { top: 0, roll: -s * 0.25 }), p('box', [s * 3.4, wide / 2 - 0.2, -long * 0.42], [4.6, 0.3, 3.4], '#ffd23f')]),
      p('box', [0, wide / 2, -long * 0.42], [0.3, 4.8, 3.4], '#ffd23f'),
      ...[-1, 1].map(s => p('ball', [s * 1.5, wide / 2 + 0.4, long * 0.46], [1.2, 1.4, 0.7], '#b8ff6a', 'glow')),
    ], 1)[0]!
    const ship = new TransformNode('city-ship', this.scene)
    ship.parent = this.root; hull.parent = ship
    const sides = this.quads('city-ship-ads', [Math.PI / 2, -Math.PI / 2].map(yaw => ({ panel: { at: [Math.sin(yaw) * (wide / 2 + 0.12), wide / 2, 0], yaw, width: 13, height: 4.6 } as Panel, cell: [0, 110, 1024, 362] as Cell })), SHEET, SHEET)
    sides.parent = ship; sides.material = this.paper('ship-ads', this.ads[0]!, 1.05); sides.metadata = { seenFrom: 400 }
    const drones = this.thing('drone', [
      p('ball', [0, -0.35, 0], [0.9, 0.7, 0.9], '#2a2140'), p('ball', [0, -0.22, 0.4], [0.42, 0.42, 0.3], '#5fe0e6', 'glow'), p('ball', [0, -0.12, 0.53], [0.2, 0.2, 0.12], '#120626'), p('box', [0.28, 0.3, 0.2], [0.2, 0.14, 0.2], '#ffffff', 'glow'),
      ...[-1, 1].flatMap(s => [-1, 1].flatMap(z => [p('box', [s * 0.5, 0.08, z * 0.5], [0.5, 0.06, 0.08], '#8d8aa8', 'plain', { yaw: -s * z * Math.PI / 4 }), p('tube', [s * 0.72, 0.14, z * 0.72], [0.66, 0.03, 0.66], '#ff4f9a')])),
    ], this.field.drones.length)
    const balls = this.thing('fireball', [p('ball', [0, -0.5, 0], [1, 1, 1], '#fff2b8', 'glow')], 14)
    const orbs = this.thing('orb', [p('ball', [0, -0.34, 0], [0.68, 0.68, 0.68], '#fff3b0', 'glow'), p('ring', [0, -0.03, 0], [1.05, 0.06, 0], '#ff7ac0', 'glow', { tip: 0.5 }), p('ring', [0, -0.03, 0], [1.05, 0.06, 0], '#5fe0e6', 'glow', { tip: -0.7, yaw: 1.2 })], this.plan.orbs.length)
    this.plan.orbs.forEach(([x, y, z], i) => { orbs[i]!.position.set(x, y, z); orbs[i]!.setEnabled(!this.hunt.found.has(i)) })
    for (const ball of balls) ball.setEnabled(false)
    // Searchlights, for whoever is arriving tonight.
    const beams = ([[-59, 59, 0.2], [59, -22, 1.9], [23, 94, 3.4], [-94, 23, 4.6]] as const).map(([x, z, phase], i) => {
      const node = new TransformNode('city-beam-' + i, this.scene), mesh = new Mesh('city-beam', this.scene), data = new VertexData()
      const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = []
      for (let k = 0; k <= 10; k++) for (const top of [0, 1]) { const a = k / 10 * Math.PI * 2, r = top ? 9 : 0.9; positions.push(Math.sin(a) * r, top * 130, Math.cos(a) * r); colors.push(1, 0.86, 0.62, top ? 0 : 0.12); uvs.push(0.2, 0) }
      for (let k = 0; k < 10; k++) indices.push(k * 2, k * 2 + 2, k * 2 + 3, k * 2, k * 2 + 3, k * 2 + 1)
      data.positions = positions; data.colors = colors; data.uvs = uvs; data.indices = indices; data.applyToMesh(mesh)
      mesh.parent = node; mesh.isPickable = false; mesh.material = this.scene.getMaterialByName('city-beam') ?? glowMaterial(this.scene, 'beam'); mesh.metadata = { seenFrom: 400 }
      node.parent = this.root; node.position.set(x, z === 59 ? 0 : 20, z); node.metadata = { phase }
      return node
    })
    this.moving = { train, taxis, ship, drones, balls, orbs, beams }
  }
  /** The four powers on their stands, each under its own column of light; the gates; and what stone and critics throw about. */
  private makeElements() {
    const p = (shape: Part['shape'], at: Vec3, size: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}): Part => ({ shape, at, size, color, look, seed: 3, ...more })
    const looks: Record<Power, Part[]> = {
      fire: [p('ball', [0, -0.42, 0], [0.8, 0.8, 0.8], '#ff7a2b', 'glow'), p('cone', [0, 0.05, 0], [0.76, 0.95, 0.76], '#ff9a3b', 'glow', { top: 0 }), p('cone', [0.2, 0.1, 0.1], [0.4, 0.6, 0.4], '#ffd23f', 'glow', { top: 0, roll: -0.3 }), p('cone', [-0.22, 0.06, -0.08], [0.38, 0.55, 0.38], '#ffd23f', 'glow', { top: 0, roll: 0.35 })],
      stone: [p('box', [0, -0.45, 0], [0.75, 0.75, 0.75], '#d9b27a', 'plain', { yaw: 0.5, tip: 0.5 }), p('box', [0.42, 0.2, 0.1], [0.34, 0.34, 0.34], '#efd09a', 'plain', { yaw: 1, roll: 0.6 }), p('box', [-0.4, 0.28, -0.12], [0.26, 0.26, 0.26], '#c9965a', 'plain', { yaw: 0.2, tip: 0.8 }), p('ball', [0, -0.2, 0], [0.95, 0.12, 0.95], '#ffe0a0', 'glow')],
      air: [0, 1, 2].map(i => p('ring', [0, -0.36 + i * 0.34, 0], [0.55 + i * 0.32, 0.11, 0], i % 2 ? '#ffffff' : '#9ff3ff', 'glow', { tip: 0.18, yaw: i * 2 })),
      ice: [p('cone', [0, -0.1, 0], [0.42, 0.9, 0.42], '#bfe4ff', 'glow', { top: 0 }), p('cone', [0, -0.95, 0], [0.42, 0.9, 0.42], '#7ab8ff', 'glow', { top: 0, tip: Math.PI }), p('cone', [0.32, -0.35, 0.1], [0.26, 0.6, 0.26], '#7ab8ff', 'glow', { top: 0, roll: -0.7 }), p('cone', [-0.32, -0.35, -0.1], [0.26, 0.6, 0.26], '#ffffff', 'glow', { top: 0, roll: 0.7 })],
    }
    const beam = this.scene.getMaterialByName('city-beam') ?? glowMaterial(this.scene, 'beam'), shrines = new Map<Power, TransformNode>()
    for (const { power, at } of this.plan.shrines) {
      const node = new TransformNode('city-shrine-' + power, this.scene), body = this.thing('power-' + power, looks[power], 1)[0]!, tone = tint(POWERS[power].color)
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
      c.textAlign = 'center'; c.textBaseline = 'middle'; const say = (text: string, y: number, size: number, color: string) => { c.fillStyle = color; c.font = `900 ${size}px Impact, "Arial Narrow Bold", sans-serif`; c.fillText(text, 512, y, 880) }
      say('CLOSED', 190, 210, '#c02a4a'); say('FOR OUR GRAND RE-OPENING', 340, 78, '#2a1650'); say('THIS WALL IS ONLY PAPER', 500, 84, '#2a1650'); say('NO OPEN FLAMES', 640, 118, '#c02a4a'); say('THE MANAGEMENT IS A CAT', 780, 56, '#2a1650')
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
  private newest(): Power { return [...POWER_ORDER].reverse().find(power => power !== 'air' && this.kit.has(power)) ?? 'fire' }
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
  arrival(): { position: Vec3; target: Vec3 } {
    const [x, , z] = CAFE.arrival
    return { position: cityPoint([x, 1.65, z]), target: cityPoint(CAFE.look) }
  }
  private local(v: { x: number; y: number; z: number }): Vec3 { const [ox, oy, oz] = CITY_SPACE.origin; return [v.x - ox, v.y - oy, v.z - oz] }

  /** A squeeze from a hand held out belongs to flight; from a hand near the body it stays the tablet's. */
  takesSqueeze(side: 'left' | 'right', head: Vector3, hand: Vector3): boolean {
    if (!this.inside || !this.kit.has('air') || !reachesOut([head.x, head.y, head.z], [hand.x, hand.y, hand.z])) return false
    this.flying[side] = true
    return true
  }
  /** One headset frame: moves the head, throws what was thrown. `tall` is how high these eyes are above their own floor. */
  headset(head: Vector3, look: Vector3, tall: number, hands: readonly CityHand[], stick: CityStick, rise: number, stickSpeed: number, seconds: number, gentle: boolean) {
    const eyes: Vec3 = [head.x, head.y, head.z], pulls = []
    for (const hand of hands) {
      if (!hand.squeeze || hand.busy) this.flying[hand.side] = false
      this.squeezed[hand.side] = hand.squeeze
      const at: Vec3 = [hand.at.x, hand.at.y, hand.at.z]
      if (this.flying[hand.side]) { const pull = reachOf(eyes, at); if (pull) pulls.push(pull) }
    }
    const here = this.local(head), flies = this.kit.has('air'), was = this.stood
    // A teleport stops at the first wall, as walking would.
    if (was && Math.hypot(here[0] - was[0], here[2] - was[2]) > 0.9) {
      const wall = this.solids.trace([was[0], was[1] - 0.6, was[2]], [here[0], here[1] - 0.6, here[2]], 0.3)
      if (wall?.solid) { here[0] = was[0]; here[1] = was[1]; here[2] = was[2] }
    }
    const fists = fistWish(pulls, gentle), feet = here[1] - tall, onGround = !flies || feet - this.solids.under(here[0], here[2], feet) < 0.12, lift = flies ? rise : 0
    // On the street the stick walks, at a hero's pace; in the air it flies where the eyes look.
    const sticks = stickWish(stick, onGround ? [look.x, 0, look.z] : [look.x, look.y, look.z], onGround ? stickSpeed * 1.6 : stickSpeed * 4, lift)
    this.go(here, [fists[0] + sticks[0], fists[1] + sticks[1], fists[2] + sticks[2]], tall, seconds, onGround && !pulls.length && !lift)
    this.stood = [...here]
    head.set(...cityPoint(here))
    for (const hand of hands) this.palm(hand, here, look, feet)
  }
  /** Eases toward a wish, moves, and stops at walls. Writes the new place into `here`. */
  private go(here: Vec3, wish: Vec3, tall: number, seconds: number, walking: boolean) {
    const dt = Math.min(0.1, seconds)
    if (this.seconds < this.shove.until) wish = [this.shove.x, 0, this.shove.z]
    if (walking) {
      const to = this.feet.move(this.solids, here, [wish[0] * dt, 0, wish[2] * dt], tall, dt, !this.kit.has('air'))
      this.speed = [wish[0], (to[1] - here[1]) / Math.max(dt, 1e-3), wish[2]]
      here[0] = to[0]; here[1] = to[1]; here[2] = to[2]
      return
    }
    this.speed = glide(this.speed, wish, seconds)
    const step = this.speed.map(v => v * dt) as Vec3
    if (!step[0] && !step[1] && !step[2]) return
    const to = this.solids.slide(here, step, tall)
    // What a wall stopped does not push on.
    for (let i = 0; i < 3; i++) if (Math.abs(to[i]! - here[i]! - step[i]!) > Math.abs(step[i]!) * 0.5 + 1e-4) this.speed[i] = 0
    here[0] = to[0]; here[1] = to[1]; here[2] = to[2]
  }
  /** The flat page: turns the camera's own small step into flight. */
  desktop(position: Vector3, before: Vector3, keys: { up: boolean; down: boolean; fast: boolean }, seconds: number) {
    const dt = Math.min(0.1, Math.max(0.001, seconds)), want: Vec3 = [(position.x - before.x) / dt, (position.y - before.y) / dt, (position.z - before.z) / dt], push = Math.hypot(...want)
    const here = this.local(before), feet = here[1] - 1.65, up = Number(keys.up) - Number(keys.down)
    // On foot until the air is found, and again whenever someone who can fly has landed.
    const walking = !this.kit.has('air') || (!up && feet - this.solids.under(here[0], here[2], feet) < 0.12), level = Math.hypot(want[0], want[2])
    const speed = Math.min(1, push / 4) * (walking ? keys.fast ? 7.5 : 4.2 : keys.fast ? FLY.boost : FLY.cruise)
    const wish: Vec3 = push <= 0.05 ? [0, 0, 0] : walking ? level > 1e-3 ? [want[0] / level * speed, 0, want[2] / level * speed] : [0, 0, 0] : [want[0] / push * speed, want[1] / push * speed, want[2] / push * speed]
    if (!walking) wish[1] += up * FLY.rise * (keys.fast ? 2 : 1)
    this.go(here, wish, 1.65, dt, walking)
    this.stood = [...here]
    position.set(...cityPoint(here))
  }
  private palm(hand: CityHand, eyes: Vec3, look: Vector3, feet: number) {
    const { side } = hand, palm = this.palms[side], at: Vec3 = this.local(hand.at), point: Vec3 = [hand.point.x, hand.point.y, hand.point.z], doing = this.doing[side]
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
      this.spark(from, [0, 0.5, 0], [1, 0.5 + 0.3 * Math.random(), 0.14], 0.1 + heat * 0.16, 0.18)
      if (heat < 1) this.travel.haptic(side, heat * 0.25)
    }
    if (shot) { this.throwFire([at[0] + point[0] * 0.2, at[1] + point[1] * 0.2, at[2] + point[2] * 0.2], shot.way, shot.size); this.travel.haptic(side, 0.9) }
  }
  /** What a trigger starts, by where the hand is: at the mouth it breathes, pointed at the street it lifts, anywhere else it burns. */
  private begin(at: Vec3, point: Vec3, eyes: Vec3, look: Vec3, feet: number): Doing {
    if (this.kit.has('ice') && atMouth(eyes, look, at)) { this.audio.breath(); return { kind: 'ice' } }
    if (this.kit.has('stone')) { const block = this.dig(at, point, [eyes[0], feet, eyes[2]]); if (block) return { kind: 'stone', block, from: at[1] } }
    if (this.kit.has('fire')) return { kind: 'fire' }
    if (!this.kit.found.size) this.say('Nothing happens. Yet.')
    return { kind: 'nothing' }
  }
  private dig(hand: Vec3, point: Vec3, feet: Vec3): Block | null {
    const spot = this.quarry.aim(hand, point, feet), block = spot && this.quarry.raise(spot)
    if (block) { this.audio.rumble(); this.canvas.dataset.superfamousStones = String(this.quarry.blocks.length) }
    return block
  }
  private throwFire(from: Vec3, way: Vec3, size: number) {
    this.field.cast(from, way, size, this.seconds, this.speed)
    this.audio.cast(size)
    this.canvas.dataset.superfamousCasts = String(Number(this.canvas.dataset.superfamousCasts ?? 0) + 1)
  }
  /** Which power the page's clicks use. */
  choose(number: number) {
    const power = POWER_ORDER[number - 1]
    if (!power) return
    if (!this.kit.has(power)) { this.say('Not found yet.'); return }
    if (power !== 'air') this.chosen = power
    this.say(`${POWERS[power].name}. ${POWERS[power].keys}`)
  }
  /** The page's button goes down: stone and ice work while it is held. */
  press(ray: Ray, info: PickingInfo | null | undefined) {
    this.pageRay = ray; this.pageHeld = this.seconds
    if (info?.pickedMesh === this.arch || info?.pickedMesh === this.board || !this.kit.has(this.chosen) || this.chosen === 'fire') return
    const from = this.local(ray.origin), way: Vec3 = [ray.direction.x, ray.direction.y, ray.direction.z]
    if (this.chosen === 'ice') { this.doing.page = { kind: 'ice' }; this.audio.breath(); return }
    const block = this.dig(from, way, [from[0], from[1] - 1.65, from[2]])
    if (block) this.doing.page = { kind: 'stone', block, from: 0 }
  }
  release() { this.doing.page = null }
  /** A click on the page. True when it was for the city. */
  pick(info: PickingInfo | null | undefined, ray?: Ray | null): boolean {
    if (this.answers(info)) return true
    if (!ray || this.chosen !== 'fire') return false
    if (!this.kit.has('fire')) { this.say('Nothing happens. Yet.'); return false }
    const way = ray.direction.normalizeToNew()
    this.throwFire(this.local(ray.origin.add(way.scale(1.4)).add(new Vector3(0, -0.45, 0))), [way.x, way.y, way.z], 1)
    return true
  }
  private answers(info: PickingInfo | null | undefined) {
    if (info?.pickedMesh === this.arch) { this.travel.leave(); return true }
    if (info?.pickedMesh !== this.board) return false
    const x = (info.getTextureCoordinates()?.x ?? 0) * BOARD.width, button = BOARD.buttons.find(b => x >= b[0] && x < b[0] + b[1])
    if (!button) return true
    if (button[2] === 'corners') this.vignette.enabled = !this.vignette.enabled
    else if (button[2] === 'powers') {
      if (!this.travel.admin()) return true
      this.kit.all = !this.kit.all; this.chosen = this.newest()
      this.say(this.kit.all ? 'Every power is yours.' : 'Back to the ones you found.')
    } else if (this.seconds - this.sure < 5) {
      this.hunt.again(); this.kit.again(); this.quarry.clear(); this.shutGates(); this.showElements(); this.chosen = 'fire'; this.sure = -9
      this.moving?.orbs.forEach(orb => orb.setEnabled(true)); this.say('Hidden again. Off you go.')
    } else { this.sure = this.seconds; this.say('Press again to hide it all again.', 5) }
    return true
  }
  /** Whether this ray points at the way out or the board: then a trigger is a press and not a power. */
  aimsAt(ray: Ray): PickingInfo | null {
    for (const mesh of [this.arch, this.board]) { const hit = mesh.isEnabled() ? ray.intersectsMesh(mesh as never) : null; if (hit?.hit) { hit.pickedMesh ??= mesh; return hit } }
    return null
  }
  pickRay(ray: Ray) { return this.answers(this.aimsAt(ray)) }

  // --- a frame -----------------------------------------------------------
  /** Begin making the city before anyone steps in: called while they are near its gate. */
  prepare() { this.set.start(); if (!this.built) { this.work ??= this.build(); if (this.work.next().done) this.work = undefined } }
  update(inside: boolean, eyes: Vector3 | undefined, look: Vector3 | undefined, camera: Node | null, deltaMs: number, immersive: boolean) {
    if (inside !== this.inside) {
      this.inside = inside
      this.root.setEnabled(inside)
      this.canvas.dataset.superfamousInside = String(inside)
      this.speed = [0, 0, 0]; this.lastEyes = this.stood = null; this.quarry.clear(); this.critics.tomatoes.length = 0; this.doing.left = this.doing.right = this.doing.page = null
      if (inside) { this.pictures.start(); if (this.hunt.found.size) this.say(`${this.hunt.found.size} of ${this.hunt.total} found so far`) } else { this.audio.quiet(); this.toast.setEnabled(false); this.palms.left.put(); this.palms.right.put(); this.field.balls.length = 0; this.vignette.update(null, 0, 1) }
    }
    if (!inside || !eyes) return
    if (!this.built) { const until = performance.now() + 14; do this.prepare(); while (!this.built && !this.set.coming && performance.now() < until) }
    const dt = Math.min(0.1, deltaMs / 1000)
    this.seconds += dt
    const here = this.local(eyes)
    this.lastEyes = here; this.immersive = immersive
    const speed = Math.hypot(...this.speed)
    this.vignette.update(immersive ? camera : null, tunnel(this.speed), dt)
    this.drawBoard()
    if (!this.built) return
    if (this.pictures.revision !== this.picturesDrawn && this.pictures.settled) this.repaintAds()
    this.collect(here)
    this.runScreens()
    this.ticker?.setVector2('shift', { x: this.seconds * 0.012 % 1, y: 0 } as never)
    this.runMoving()
    this.runElements(here, look, dt)
    for (const event of this.field.step(this.seconds, dt)) this.struck(event, here)
    // Whoever has found all twelve leaves stars behind them.
    if (this.hunt.done && speed > 5 && this.seconds - this.trailAt > 0.03) { this.trailAt = this.seconds; this.spark([here[0] - this.speed[0] * 0.05 + (Math.random() - 0.5) * 0.5, here[1] - 0.9, here[2] - this.speed[2] * 0.05 + (Math.random() - 0.5) * 0.5], [0, 0, 0], TRAIL[Math.floor(Math.random() * 3)]!, 0.2, 1.4) }
    this.drawSparks(eyes, dt)
    const hum = this.hunt.hum(here)
    let side = 0
    if (hum && look) { const o = this.plan.orbs[hum.orb]!, dx = o[0] - here[0], dz = o[2] - here[2], far = Math.hypot(dx, dz) || 1; side = (dx * look.z - dz * look.x) / far }
    this.audio.air(speed, hum?.near ?? 0, side)
    if (this.toast.isEnabled(false)) this.placeToast(eyes, look)
    this.canvas.dataset.superfamousAt = here.map(v => v.toFixed(1)).join(',')
    this.canvas.dataset.superfamousFound = String(this.hunt.found.size)
    this.canvas.dataset.superfamousFires = String(this.field.balls.length)
  }
  private collect(here: Vec3) {
    const found = this.hunt.reach([here, [here[0], here[1] - 0.8, here[2]]])
    if (found === null) return
    this.moving?.orbs[found]?.setEnabled(false)
    const count = this.hunt.found.size, [x, y, z] = this.plan.orbs[found]!
    for (let i = 0; i < 40; i++) { const a = i * 2.4, r = 1.5 + (i % 5); this.spark([x, y, z], [Math.cos(a) * r, 1 + i % 4, Math.sin(a) * r], TRAIL[i % 3]!, 0.24, 0.9 + i % 3 * 0.3) }
    this.audio.chime(count)
    this.travel.haptic('left', 0.8); this.travel.haptic('right', 0.8)
    if (!this.hunt.done) { this.say(`${count} of ${this.hunt.total}. ${['The crowd noticed.', 'Somebody asked for a photo.', 'You are trending.', 'A cat looked at you.', 'Your agent called.'][count % 5]}`); return }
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
    one.ad = SHOUT_CELL; one.hit = this.seconds; one.changed = -99; one.until = this.seconds + 2.6
    this.canvas.dataset.superfamousScreensHit = String(Number(this.canvas.dataset.superfamousScreensHit ?? 0) + 1)
    this.showAds()
  }
  private runMoving() {
    const m = this.moving!, t = this.seconds
    m.train.forEach((car, i) => { const { at, yaw } = railAt(t * 11 - i * 7.9); car.position.set(...at); car.rotation.y = yaw })
    m.taxis.forEach((taxi, i) => { const { at, yaw } = taxiAt(i, t); taxi.position.set(...at); taxi.rotation.y = yaw })
    const ship = airshipAt(t)
    m.ship.position.set(...ship.at); m.ship.rotation.y = ship.yaw
    const here = this.lastEyes!
    m.drones.forEach((mesh, i) => {
      const drone = this.field.drones[i]!, up = t >= drone.downUntil
      if (mesh.isEnabled(false) !== up) mesh.setEnabled(up)
      if (!up) return
      mesh.position.set(...drone.at)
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
    this.say(hot ? 'The management is a cat. The cat is furious.' : 'Cool.')
    this.canvas.dataset.superfamousOpened = [...this.kit.opened].join(',')
  }
  /** Shrines, stones, breath and critics, one frame of each. */
  private runElements(here: Vec3, look: Vector3 | undefined, dt: number) {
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
    for (const event of this.critics.step(t, dt, [here[0], here[1] - 0.4, here[2]])) {
      const [x, y, z] = event.at
      for (let i = 0; i < 14; i++) this.spark([x, y, z], [(Math.random() - 0.5) * 5, Math.random() * 3, (Math.random() - 0.5) * 5], [1, 0.16, 0.1], 0.2, 0.5, 1)
      this.audio.splat()
      if (event.kind !== 'you') continue
      const long = Math.hypot(event.way[0], event.way[2]) || 1
      this.shove = { until: t + CRITICS.shove / 7.5, x: event.way[0] / long * 7.5, z: event.way[2] / long * 7.5 }
      this.travel.haptic('left', 0.7); this.travel.haptic('right', 0.7)
      this.say(['The critics are unmoved.', 'One star.', 'Derivative.', 'We have seen it before.', this.kit.has('stone') ? 'Put something between you and them.' : 'You need something solid to hide behind.'][Math.floor(Math.random() * 5)]!)
      this.canvas.dataset.superfamousSplats = String(Number(this.canvas.dataset.superfamousSplats ?? 0) + 1)
    }
    e.tomatoes.forEach((mesh, i) => { const tomato = this.critics.tomatoes[i]; if (mesh.isEnabled(false) !== !!tomato) mesh.setEnabled(!!tomato); if (tomato) { mesh.position.set(...tomato.at); mesh.rotation.x = t * 9 } })
  }
  private takePower(power: Power, at: Vec3) {
    if (!this.kit.take(power)) return
    const { name, color, how, keys, shout } = POWERS[power], tone = tint(color)
    this.showElements()
    if (power !== 'air') this.chosen = power
    for (let i = 0; i < 60; i++) { const a = i * 2.4, r = 2 + (i % 5) * 1.3; this.spark(at, [Math.cos(a) * r, (i % 7) * 0.9, Math.sin(a) * r], tone, 0.34, 1 + i % 4 * 0.3) }
    this.audio.fanfare(); this.travel.haptic('left', 1); this.travel.haptic('right', 1)
    this.say(`${name}. ${this.immersive ? how : keys}`, 9)
    this.canvas.dataset.superfamousPowers = [...this.kit.found].join(',')
    // The whole city hears about it.
    const c = this.ads[1]!.getContext() as Ctx
    this.shout(c, shout, SHOUT_CELL); this.ads[1]!.update(true); this.shoutUntil = this.seconds + 6
    for (const one of this.screens!.state) { one.ad = SHOUT_CELL; one.hit = -99; one.changed = this.seconds + Math.random() * 0.8; one.until = this.seconds + 5 + Math.random() * 2 }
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
    for (const drone of this.field.drones) if (this.seconds >= drone.downUntil && breathOn(from, way, drone.at)) { drone.downUntil = this.seconds + 9; this.field.hits++; for (let i = 0; i < 24; i++) this.spark(drone.at, [(Math.random() - 0.5) * 5, -Math.random() * 6, (Math.random() - 0.5) * 5], [0.7, 0.9, 1], 0.24, 1, 1); this.audio.pop() }
    for (const seat of this.plan.critics) if (breathOn(from, way, seat)) { if (this.seconds >= this.critics.quietUntil) this.say('The critics have gone cold.'); this.critics.quietUntil = this.seconds + 12 }
  }
  private spark(at: Vec3, way: Vec3, tone: Vec3, size: number, life: number, drag = 0) {
    if (this.sparks.length >= SPARKS) this.sparks.shift()
    this.sparks.push({ at: [...at], way: [...way], tone, size, born: this.seconds, life, drag })
  }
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
    const c = this.toastTexture.getContext() as Ctx
    c.fillStyle = '#1a0a34'; c.fillRect(0, 0, 1024, 256)
    c.strokeStyle = '#ffd23f'; c.lineWidth = 12; c.strokeRect(6, 6, 1012, 244)
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 ${text.length > 34 ? 56 : 72}px Impact, "Arial Narrow Bold", sans-serif`
    const half = text.length > 34 ? text.lastIndexOf(' ', Math.ceil(text.length * 0.56)) : -1
    if (half < 0) c.fillText(text, 512, 132, 960); else { c.fillText(text.slice(0, half), 512, 92, 960); c.fillText(text.slice(half + 1), 512, 168, 960) }
    this.toastTexture.update(true)
    this.toastUntil = this.seconds + seconds
    this.toast.setEnabled(true)
    this.canvas.dataset.superfamousSays = text
  }
  private placeToast(eyes: Vector3, look: Vector3 | undefined) {
    if (this.seconds > this.toastUntil || !look) { this.toast.setEnabled(false); return }
    const flat = Math.hypot(look.x, look.z) || 1, x = look.x / flat, z = look.z / flat
    this.toast.position.set(eyes.x + x * 2.1, eyes.y - 0.52, eyes.z + z * 2.1)
    this.toast.rotationQuaternion = Quaternion.RotationYawPitchRoll(Math.atan2(x, z), 0.2, 0)
  }
  private drawBoard() {
    const count = this.hunt.found.size, admin = this.travel.admin(), key = [count, this.vignette.enabled, admin, this.kit.all, this.immersive, ...this.kit.found].join('|')
    if (key === this.drawnBoard) return
    this.drawnBoard = key
    const c = this.boardTexture.getContext() as Ctx, w = BOARD.width
    c.fillStyle = '#23104a'; c.fillRect(0, 0, w, BOARD.height); c.strokeStyle = '#ffd23f'; c.lineWidth = 12; c.strokeRect(6, 6, w - 12, BOARD.height - 12)
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffd23f'; c.font = '900 58px Impact, "Arial Narrow Bold", sans-serif'; c.fillText('HOW TO BE SUPER', w / 2, 54, 700)
    // Four powers: what each does once it is yours, and a light to walk toward until then.
    POWER_ORDER.forEach((power, i) => {
      const { name, color, how, keys } = POWERS[power], mine = this.kit.has(power), y = 120 + i * 62
      c.fillStyle = mine ? color : '#3a1f70'; c.beginPath(); c.arc(58, y, 22, 0, Math.PI * 2); c.fill()
      c.textAlign = 'left'; c.fillStyle = mine ? color : '#8f7cc0'; c.font = '900 34px Impact, "Arial Narrow Bold", sans-serif'; c.fillText(mine ? name : '???', 96, y, 110)
      c.fillStyle = mine ? '#ffffff' : '#8f7cc0'; c.font = '600 25px "Trebuchet MS", Arial, sans-serif'; c.fillText(mine ? this.immersive ? how : keys : 'Look for its light in the sky.', 214, y, 520)
    })
    c.fillStyle = '#3a1f70'; c.fillRect(28, 356, w - 56, 74)
    for (let i = 0; i < this.hunt.total; i++) { c.beginPath(); c.arc(78 + i * 55.6, 393, 20, 0, Math.PI * 2); c.fillStyle = i < count ? '#ffe27a' : '#120626'; c.fill(); c.strokeStyle = '#ffd23f'; c.lineWidth = 4; c.stroke() }
    for (const [x, wide, id] of BOARD.buttons) {
      if (id === 'powers' && !admin) continue
      const on = id === 'corners' ? this.vignette.enabled : id === 'powers' ? this.kit.all : false
      c.fillStyle = on ? '#5fe0e6' : '#5a2ad0'; c.fillRect(x, 448, wide, 64); c.textAlign = 'center'; c.fillStyle = on ? '#120626' : '#ffffff'; c.font = '700 25px "Trebuchet MS", Arial, sans-serif'
      c.fillText(id === 'corners' ? `Soft corners: ${on ? 'on' : 'off'}` : id === 'powers' ? `All powers: ${on ? 'on' : 'off'}` : 'Start over', x + wide / 2, 481, wide - 16)
    }
    this.boardTexture.update(true)
    this.canvas.dataset.superfamousBoard = key
  }
  private drawArch(texture: DynamicTexture) {
    const c = texture.getContext() as Ctx, g = c.createLinearGradient(0, 0, 0, 674)
    g.addColorStop(0, '#5fe0e6'); g.addColorStop(1, '#5a2ad0'); c.fillStyle = g; c.fillRect(0, 0, 512, 674)
    c.strokeStyle = '#ffd23f'; c.lineWidth = 26; c.strokeRect(13, 13, 486, 648)
    c.fillStyle = '#120626'; c.fillRect(26, 40, 460, 150)
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffffff'; c.font = '900 64px Impact, "Arial Narrow Bold", sans-serif'; c.fillText('BACK TO', 256, 82, 440); c.fillText('THE HUB', 256, 150, 440)
    for (let i = 0; i < 5; i++) { c.strokeStyle = `rgba(255,255,255,${0.7 - i * 0.12})`; c.lineWidth = 10; c.beginPath(); c.ellipse(256, 440, 40 + i * 38, 46 + i * 40, 0, 0, Math.PI * 2); c.stroke() }
    texture.update(true)
  }
  /** For the page's picture of how it is going. */
  get counted() { return { meshes: this.still.length, triangles: this.still.reduce((n, m) => n + m.getTotalIndices() / 3, 0) } }
  dispose() { this.audio.dispose(); this.vignette.dispose(); for (const texture of this.textures) texture.dispose(); this.root.dispose(false, true); this.toast.dispose() }
}

/** The board at the cafe: its picture, and its buttons as left edge, width and what they do. The last is for admins. */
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
