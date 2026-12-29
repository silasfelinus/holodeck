// Finding one's way in a music world (Conductor resonance-worlds t-029). In each of them: a guide board beside
// the way in, with a picture of every other world to go there by, a map with the music player on it, and the
// theatre screen; a mark that hangs over the music player and is seen from anywhere; and the corners
// of the screen where it would hang, with a sign to open it, and a bar under it once it is open. What is on
// the board and the map is wayDraw.ts, where it all stands is packages/resonance/wayfinding.ts.
// Local only: a room is told nothing about it.
import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, StandardMaterial, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core'
import type { Ray, Scene } from '@babylonjs/core'
import type { SurfacePose } from '../../../packages/gallery-core/screens.ts'
import { axes, hangScreens, spotFor } from '../../../packages/resonance/screens.ts'
import type { EffectWorld, ResolvedSettings } from '../../../packages/resonance/profiles.ts'
import { wayWorld } from '../../../packages/resonance/wayfinding.ts'
import type { Vec3, WayId, WayWorld } from '../../../packages/resonance/wayfinding.ts'
import { pagePoint } from './posterWall'
import { BOARD, SHUT, SIGN, STRIP, boardAt, boardSigned, boardSpots, drawBoard, drawShut, drawSign, drawStrip, inside, mapSpots, BOARD_MAP, stripSpots } from './wayDraw'
import type { Rect, StripKey, WayKey, WayNow, WayPicture } from './wayDraw'

type Ctx = CanvasRenderingContext2D
export type WayHost = {
  go(id: WayId): void
  /** Before the music player of this world. */
  toPlayer(feet: Vec3, look: Vec3): void
  /** The library, to choose something to watch. */
  choose(): void
  join(): void
  toggle(): void
  next(): void
  change(patch: Partial<ResolvedSettings>): void
  /** Hang the screen before me. */
  here(): void
  picture: WayPicture
  /** Counts up as pictures come. */
  pictures(): number
}
export type WayInput = {
  zone: string
  world: EffectWorld
  settings: ResolvedSettings
  /** The pose of the big screen while it is up, in the metres of the world. */
  screen: SurfacePose | null
  eyes: Vector3 | undefined
  joined: boolean
  playing: string
  /** A film is on a screen here, and whether it is paused. */
  film: boolean; paused: boolean
  ground?: (x: number, z: number) => number
  now: number
}
/** How far off its things still answer. */
const REACH = 70
const BOARD_SIZE = { width: 2.4, height: 1.6, middle: 1.56 }
/** The bar goes away while a film runs and nobody points at it. */
const STAYS = 6000

/** A flat thing in the world that can be pointed at. */
class Panel {
  pose: SurfacePose = { id: 'way', tier: 'giant', position: [0, 0, 0], yaw: 0, pitch: 0, width: 1, height: 1 }
  constructor(readonly mesh: Mesh) {}
  put(position: Vec3, yaw: number, pitch: number, width: number, height: number, origin: Vec3) {
    this.pose = { ...this.pose, position, yaw, pitch, width, height }
    this.mesh.position.set(origin[0] + position[0], origin[1] + position[1], origin[2] + position[2]); this.mesh.rotation.set(-pitch, yaw, 0); this.mesh.scaling.set(width, height, 1)
  }
  /** Where a ray meets it: how far off, and across and down it from 0 to 1. */
  meets(ray: Ray, origin: Vec3): { far: number; u: number; v: number } | null {
    if (!this.mesh.isEnabled()) return null
    const { position, width, height } = this.pose, { across, up, face } = axes(this.pose), way = ray.direction.asArray() as Vec3, to = position.map((p, i) => p + origin[i]! - ray.origin.asArray()[i]!) as Vec3
    const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!, by = dot(way, face)
    if (by >= -1e-6) return null
    const far = dot(to, face) / by, hit = way.map((w, i) => w * far - to[i]!), u = 0.5 + dot(hit, across) / width, v = 0.5 - dot(hit, up) / height
    return far > 0 && far < REACH && u >= 0 && u <= 1 && v >= 0 && v <= 1 ? { far, u, v } : null
  }
}
type Found = { on: 'board'; key: WayKey; far: number } | { on: 'sign'; far: number } | { on: 'shut'; far: number } | { on: 'strip'; key: StripKey | null; far: number }

export class Wayfinder {
  private world: WayWorld | null = null
  private readonly root: TransformNode
  private readonly board: Panel; private readonly shine: Mesh; private stand: Mesh | null = null
  private readonly sign: Panel; private readonly beam: Mesh; private readonly shut: Panel; private corners: Mesh | null = null; private readonly strip: Panel
  private readonly pictures = new Map<string, DynamicTexture>()
  private readonly paints = new Map<string, StandardMaterial>()
  private painted = ''; private stripAs = ''; private cornersAs = ''
  private at: WayInput | null = null
  private aimed: Found | null = null
  private woke = -Infinity
  private wasUp = false
  private said = ''; private saidAt = -Infinity; private did = ''; private count = 0

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly host: WayHost) {
    this.root = new TransformNode('way', scene)
    const plane = (name: string, { width, height }: { width: number; height: number }, clear: boolean, order: number) => {
      const picture = new DynamicTexture('way-' + name, { width, height }, scene, true); picture.wrapU = picture.wrapV = Texture.CLAMP_ADDRESSMODE; picture.anisotropicFilteringLevel = 8; picture.hasAlpha = clear
      const mesh = MeshBuilder.CreatePlane('way-' + name, { size: 1 }, scene); mesh.parent = this.root; mesh.material = this.paint(name, picture, clear); mesh.isPickable = false; mesh.checkCollisions = false; mesh.applyFog = false; mesh.alphaIndex = order; mesh.metadata = { seenFrom: 200 }
      this.pictures.set(name, picture); return mesh
    }
    this.board = new Panel(plane('board', BOARD, false, 0)); this.sign = new Panel(plane('sign', SIGN, true, 41)); this.shut = new Panel(plane('shut', SHUT, true, 40)); this.strip = new Panel(plane('strip', STRIP, true, 40))
    this.shine = plane('shine', { width: 64, height: 64 }, true, 42); this.shine.parent = this.board.mesh
    const c = this.ink('shine'); c.clearRect(0, 0, 64, 64); c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(0, 0, 64, 64); c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(1, 1, 62, 62); this.pictures.get('shine')!.update()
    // A thread of light from the mark down to the player it belongs to.
    this.beam = MeshBuilder.CreateCylinder('way-beam', { diameter: 0.035, height: 1, tessellation: 8 }, scene); this.beam.parent = this.root; this.beam.material = this.paint('beam', null, true); this.beam.isPickable = false; this.beam.applyFog = false; this.beam.alphaIndex = 39; this.beam.metadata = { seenFrom: 200 }
    this.root.setEnabled(false)
    canvas.dataset.way = '{}'
  }
  private ink(name: string) { return this.pictures.get(name)!.getContext() as unknown as Ctx }
  private paint(name: string, picture: DynamicTexture | null, clear: boolean) {
    const m = new StandardMaterial('way-' + name, this.scene); m.disableLighting = true; m.diffuseColor = m.specularColor = Color3.Black(); m.emissiveColor = picture ? Color3.Black() : Color3.White()
    if (picture) { m.emissiveTexture = picture; if (clear) m.opacityTexture = picture }
    if (clear) { m.disableDepthWrite = true; m.alpha = 0.999 }
    m.backFaceCulling = name !== 'beam'; m.fogEnabled = false; this.paints.set(name, m); return m
  }

  /** Puts everything of this world in its place. */
  private enter(world: WayWorld) {
    this.world = world; this.root.setEnabled(true); this.painted = this.stripAs = this.cornersAs = ''; this.aimed = null; this.wasUp = false
    const { at, yaw, hangs } = world.board, { origin, look } = world, size = hangs?.size ?? 1
    // One over people's heads leans down to them, one on legs leans back.
    this.board.put([at[0], at[1] + (hangs?.high ?? BOARD_SIZE.middle), at[2]], yaw, hangs ? 0.18 : -0.06, BOARD_SIZE.width * size, BOARD_SIZE.height * size, origin)
    this.stand?.dispose(); this.stand = buildStand(this.scene, world); this.stand.parent = this.root; this.stand.position.copyFrom(this.board.mesh.position); this.stand.rotation.copyFrom(this.board.mesh.rotation); this.stand.scaling.setAll(size); this.stand.material = this.paints.get('wood') ?? this.wood()
    drawSign(this.ink('sign'), look); this.pictures.get('sign')!.update(); drawShut(this.ink('shut'), look); this.pictures.get('shut')!.update()
    this.paints.get('beam')!.emissiveColor = Color3.FromHexString(look.mark); (this.paints.get('corner') ?? this.paint('corner', null, true)).emissiveColor = Color3.FromHexString(look.mark)
  }
  private wood() { const m = this.paint('wood', null, false); m.disableDepthWrite = false; return m }
  private leave() { this.world = null; this.aimed = null; this.root.setEnabled(false); this.did = '' }

  private now(input: WayInput, world: WayWorld): WayNow {
    const spot = input.world.screens && spotFor(input.world.screens, input.world.id, input.settings.screenSpot)
    return { screen: { at: spot ? [spot.at[0], spot.at[2]] : [0, 0], on: input.settings.screen }, joined: input.joined, playing: input.playing, film: input.film }
  }
  /** Once a frame. */
  update(input: WayInput) {
    const world = wayWorld(input.zone)
    if (world !== this.world) { if (world) this.enter(world); else this.leave() }
    this.at = input
    if (!world || !input.eyes || input.world.id !== world.effects) { if (world) this.say(input.now); return }
    const now = this.now(input, world), as = world.id + '|' + boardSigned(now, this.host.pictures())
    if (as !== this.painted) { this.painted = as; drawBoard(this.ink('board'), world, now, this.host.picture); this.pictures.get('board')!.update() }
    const eyes: Vec3 = [input.eyes.x - world.origin[0], input.eyes.y - world.origin[1], input.eyes.z - world.origin[2]]
    this.overPlayer(world, eyes, input); this.screenHere(world, input); this.lightUp(world, now); this.say(input.now)
  }
  /** The mark over the player: as large to the eye from across the world as from near by, gone for whoever stands there, and only a glimmer while music plays or a film is on. */
  private overPlayer(world: WayWorld, eyes: Vec3, input: WayInput) {
    const { at, mark } = world.player, far = Math.hypot(eyes[0] - at[0], eyes[2] - at[2]), near = Math.max(0, Math.min(1, (far - 4.2) / 1.6)), size = Math.max(0.55, Math.min(2.6, far * 0.075))
    const strong = near * (input.film || this.beforeScreen(world, eyes, input.screen, size) ? 0 : input.playing ? 0.45 : 1), on = strong > 0.01, y = at[1] + mark + size * 0.3 + 0.08 * Math.sin(input.now / 700)
    this.sign.mesh.setEnabled(on); this.beam.setEnabled(on)
    if (!on) return
    this.sign.put([at[0], y, at[2]], Math.atan2(at[0] - eyes[0], at[2] - eyes[2]), Math.atan2(y - eyes[1], Math.max(0.1, far)), size, size, world.origin)
    this.paints.get('sign')!.alpha = strong * (this.aimed?.on === 'sign' ? 1 : 0.92)
    const foot = Math.min(at[1] + 1.5, y - size * 0.42 - 0.3), top = y - size * 0.42, high = Math.max(0.05, top - foot); this.beam.position.set(world.origin[0] + at[0], world.origin[1] + foot + high / 2, world.origin[2] + at[2]); this.beam.scaling.set(1, high, 1); this.paints.get('beam')!.alpha = strong * 0.5
  }
  /** True when the mark would hang before an open screen or its bar, for eyes that are here. */
  private beforeScreen(world: WayWorld, eyes: Vec3, screen: WayInput['screen'], size: number): boolean {
    if (!screen) return false
    const { at, mark } = world.player, { across, up, face } = axes(screen), way = [at[0] - eyes[0], at[1] + mark + size * 0.3 - eyes[1], at[2] - eyes[2]] as Vec3, to = screen.position.map((p, i) => p - eyes[i]!) as Vec3
    const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!, by = dot(way, face)
    if (by >= -1e-6) return false
    const far = dot(to, face) / by, hit = way.map((w, i) => w * far - to[i]!), room = size * far * 0.5
    return far > 1 && Math.abs(dot(hit, across)) < screen.width / 2 + room && Math.abs(dot(hit, up)) < screen.height / 2 + 1.6 + room
  }
  private screenHere(world: WayWorld, input: WayInput) {
    const { screen, settings, now } = input, up = !!screen && settings.screen, shut = !settings.screen && !screen && !!input.world.screens
    this.shut.mesh.setEnabled(shut); this.corners?.setEnabled(shut)
    if (shut) {
      const spot = spotFor(input.world.screens!, input.world.id, settings.screenSpot), as = [world.id, spot.id, spot.at, settings.screenSize].join('|')
      if (as !== this.cornersAs) {
        this.cornersAs = as
        const [pose] = hangScreens(spot, { screenShape: 'one', screenSize: settings.screenSize }, 16 / 9, input.ground) as [SurfacePose], wide = pose.width * 0.62
        this.shut.put(pose.position as Vec3, pose.yaw, pose.pitch, wide, wide * SHUT.height / SHUT.width, world.origin)
        this.corners?.dispose(); const mesh = this.corners = cornersOf(this.scene, pose); mesh.parent = this.root; mesh.position.set(...world.origin); mesh.material = this.paints.get('corner')!
      }
      // While music plays the scenery is what there is to look at.
      const quiet = input.playing ? 0.4 : 1, lit = this.aimed?.on === 'shut'
      this.paints.get('shut')!.alpha = lit ? 1 : 0.85 * quiet; this.paints.get('corner')!.alpha = lit ? 0.9 : 0.5 * quiet
    }
    if (up && !this.wasUp) this.woke = now + 4000
    this.wasUp = up
    const stays = !input.film || input.paused || now - this.woke < STAYS
    this.strip.mesh.setEnabled(up && stays)
    if (!up) return
    const high = Math.min(screen.width * 0.86, 11) * STRIP.height / STRIP.width, wide = high * STRIP.width / STRIP.height, { up: top, face } = axes(screen), below = -(screen.height / 2 + high / 2 + 0.16)
    const at = (by: number) => screen.position.map((p, i) => p + top[i]! * by + face[i]! * 0.05) as Vec3
    let to = at(below); if (to[1] - high / 2 < (input.ground?.(to[0], to[2]) ?? 0) + 0.12) to = at(-below)
    this.strip.put(to, screen.yaw, screen.pitch, wide, high, world.origin)
    const as = world.id + input.paused; if (as !== this.stripAs) { this.stripAs = as; drawStrip(this.ink('strip'), world.look, input.paused); this.pictures.get('strip')!.update() }
    this.paints.get('strip')!.alpha = 0.96
  }
  private lightUp(world: WayWorld, now: WayNow) {
    const key = this.aimed?.on === 'board' ? this.aimed.key : null, spot = key && (boardSpots(world, now).find(s => s.key === key) ?? mapSpots(world, now, BOARD_MAP).find(s => s.key === key))
    this.shine.setEnabled(!!spot); if (spot) lay(this.shine, spot, BOARD)
  }

  // ----- pointing and pressing -----
  private find(ray: Ray): Found | null {
    const { world, at } = this
    if (!world || !at) return null
    const found: Found[] = [], board = this.board.meets(ray, world.origin), sign = this.sign.meets(ray, world.origin), shut = this.shut.meets(ray, world.origin), strip = this.strip.meets(ray, world.origin)
    if (board) { const key = boardAt(world, this.now(at, world), board.u * BOARD.width, board.v * BOARD.height); if (key) found.push({ on: 'board', key, far: board.far }) }
    if (sign) found.push({ on: 'sign', far: sign.far })
    if (shut) found.push({ on: 'shut', far: shut.far })
    if (strip) found.push({ on: 'strip', far: strip.far, key: stripSpots(at.paused).find(s => inside(s, strip.u * STRIP.width, strip.v * STRIP.height))?.key ?? null })
    // The board is a solid thing: what is behind it is not pressed through it.
    const nearest = found.sort((a, b) => a.far - b.far)[0] ?? null
    return board && (!nearest || nearest.far > board.far) ? null : nearest
  }
  /** Lights up what a ray points at. True when it would answer. */
  aim(ray: Ray | null): boolean {
    this.aimed = ray && this.find(ray)
    // Whoever points at where the bar was gets it back.
    if (ray && this.wasUp && this.world && !this.strip.mesh.isEnabled()) { this.strip.mesh.setEnabled(true); if (this.strip.meets(ray, this.world.origin)) this.woke = performance.now(); else this.strip.mesh.setEnabled(false) }
    if (this.aimed?.on === 'strip') this.woke = performance.now()
    return !!this.aimed
  }
  /** A click, a trigger or a pinch. True when something here answered. */
  press(ray: Ray): boolean {
    const found = this.find(ray), { world, at, host } = this
    if (!found || !world || !at) return false
    this.count++; this.did = found.on === 'board' ? found.key : found.on === 'strip' ? 'strip-' + found.key : found.on
    this.woke = performance.now()
    if (found.on === 'sign') { this.act('player'); return true }
    if (found.on === 'shut') { host.change({ screen: true }); return true }
    if (found.on === 'board') { this.act(found.key); return true }
    if (found.key === 'choose') host.choose()
    else if (found.key === 'toggle') host.toggle()
    else if (found.key === 'next') host.next()
    else if (found.key === 'smaller' || found.key === 'larger') host.change({ screenSize: Math.round(Math.max(0, Math.min(1, at.settings.screenSize + (found.key === 'larger' ? 0.2 : -0.2))) * 100) / 100 })
    else if (found.key === 'here') host.here()
    else if (found.key === 'close') host.change({ screen: false })
    else if (found.key === 'place') { const { spots } = at.world.screens!, on = spotFor(at.world.screens!, at.world.id, at.settings.screenSpot); host.change({ screenSpot: spots[(spots.findIndex(s => s.id === on.id) + 1) % spots.length]!.id }) }
    return true
  }
  /** What the board and the tablet's map both do. */
  act(key: WayKey) {
    const { host, at, world } = this
    if (key === 'choose') host.choose()
    else if (key === 'join') host.join()
    else if (key === 'screen') { if (at) host.change({ screen: !at.settings.screen }) }
    else if (key === 'player') { if (world) { const { feet, at: to } = world.player, p = ([x, y, z]: Vec3): Vec3 => [world.origin[0] + x, world.origin[1] + y, world.origin[2] + z]; host.toPlayer(p(feet), p([to[0], to[1] + 1.4, to[2]])) } }
    else host.go(key.slice(3) as WayId)
  }
  /** For the tablet's map: the world somebody is in, and what there is to say of it. */
  here(): { world: WayWorld; now: WayNow; you: { x: number; z: number } | null } | null {
    const { world, at } = this
    return world && at ? { world, now: this.now(at, world), you: at.eyes ? { x: at.eyes.x - world.origin[0], z: at.eyes.z - world.origin[2] } : null } : null
  }

  /** For the browser smoke and support: what answers, where it is in the world and where on the page. */
  private say(now: number) {
    if (now - this.saidAt < 250) return
    this.saidAt = now
    const { world, at } = this, places: Record<string, string> = {}, points: Record<string, string> = {}
    if (world && at) {
      const add = (name: string, panel: Panel, u: number, v: number) => {
        if (!panel.mesh.isEnabled()) return
        const p = new Vector3(u - 0.5, 0.5 - v, 0), m = panel.mesh.computeWorldMatrix(true); places[name] = Vector3.TransformCoordinates(p, m).asArray().map(n => n.toFixed(2)).join(); points[name] = pagePoint(this.scene, this.canvas, m, p)
      }
      const what = this.now(at, world), of = (r: Rect, w: number, h: number) => [(r.x + r.width / 2) / w, (r.y + r.height / 2) / h] as const
      for (const s of boardSpots(world, what)) add('board-' + s.key, this.board, ...of(s, BOARD.width, BOARD.height)); for (const s of mapSpots(world, what, BOARD_MAP)) add('map-' + s.key, this.board, ...of(s, BOARD.width, BOARD.height))
      add('sign', this.sign, 0.5, 0.4); add('shut', this.shut, 0.5, 0.5); for (const s of stripSpots(at.paused)) add('strip-' + s.key, this.strip, ...of(s, STRIP.width, STRIP.height))
    }
    const said = JSON.stringify({ world: world?.id ?? null, did: this.did, count: this.count, joined: at?.joined ?? false, pictures: this.host.pictures(), places, points })
    if (said !== this.said) this.canvas.dataset.way = this.said = said
  }
  dispose() { this.root.dispose(false, true) }
}

/** Lays a light over a part of a picture, in the space of the plane that shows it. */
function lay(mesh: Mesh, { x, y, width, height }: Rect, of: { width: number; height: number }) { mesh.position.set((x + width / 2) / of.width - 0.5, 0.5 - (y + height / 2) / of.height, -0.004); mesh.scaling.set(width / of.width, height / of.height, 1) }
/** The four corners of a screen that is not there yet. */
function cornersOf(scene: Scene, pose: SurfacePose): Mesh {
  const { across, up } = axes(pose), w = pose.width / 2, h = pose.height / 2, long = pose.height * 0.2, thick = pose.height * 0.014, positions: number[] = [], indices: number[] = []
  const quad = (x0: number, y0: number, x1: number, y1: number) => { const n = positions.length / 3; for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) for (let i = 0; i < 3; i++) positions.push(pose.position[i]! + across[i]! * x + up[i]! * y); indices.push(n, n + 1, n + 2, n, n + 2, n + 3) }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const [a, b] = sx < 0 ? [-w, -w + long] : [w - long, w], [e, f] = sy < 0 ? [-h, -h + thick] : [h - thick, h], [g, k] = sx < 0 ? [-w, -w + thick] : [w - thick, w], [l, m] = sy < 0 ? [-h, -h + long] : [h - long, h]; quad(a, e, b, f); quad(g, l, k, m) }
  const mesh = new Mesh('way-corners', scene), data = new VertexData(); data.positions = positions; data.indices = indices; data.applyToMesh(mesh); mesh.isPickable = false; mesh.applyFog = false; mesh.alphaIndex = 39; mesh.metadata = { seenFrom: 200 }
  return mesh
}
/** What the board stands on, and what sits on top of it: a shell, blossom, a cat's ears or bulbs. One mesh, its light baked into its corners. */
function buildStand(scene: Scene, world: WayWorld): Mesh {
  const parts: Mesh[] = [], { width: W, height: H } = BOARD_SIZE, middle = 0, { look } = world
  const add = (mesh: Mesh, color: string, x: number, y: number, z: number, glow = 0, turn = 0) => {
    mesh.position.set(x, y, z); mesh.rotation.z = turn; mesh.bakeCurrentTransformIntoVertices(); const { r, g, b } = Color3.FromHexString(color), normals = mesh.getVerticesData('normal')!, colors: number[] = []
    for (let i = 0; i < normals.length; i += 3) { const k = glow || 0.52 + 0.36 * Math.max(0, normals[i + 1]!) + 0.2 * Math.max(0, -normals[i + 2]!); colors.push(r * k, g * k, b * k, 1) }
    mesh.setVerticesData('color', colors); parts.push(mesh)
  }
  const box = (w: number, h: number, d: number) => MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, scene), ball = (d: number, flatten = 1) => { const m = MeshBuilder.CreateSphere('s', { diameter: d, segments: 8 }, scene); m.scaling.z = flatten; return m }
  const tone = { abyssal: ['#d8c490', '#f4ead0'], faerie: ['#7a5632', '#5f9a52'], neon: ['#2a2048', '#ed7abc'], 'dream-theatre': ['#7a2440', '#e2a33a'], sunset: ['#0d6d78', '#ffd23f'] }[world.id] as [string, string]
  // The back of it, a rim and two legs. It leans back a little, as its picture does.
  add(box(W + 0.16, H + 0.16, 0.07), tone[0], 0, middle, 0.1); 
  // Two legs down to the floor, or two cables up to the rail it hangs from.
  const long = world.board.hangs ? 1.5 : BOARD_SIZE.middle + 0.3; for (const s of [-1, 1]) add(box(world.board.hangs ? 0.03 : 0.09, long, world.board.hangs ? 0.03 : 0.09), tone[0], s * W * 0.36, (world.board.hangs ? 1 : -1) * (long / 2 + (world.board.hangs ? H / 2 : -0.05)), 0.14)
  for (const s of [-1, 1]) { add(box(W + 0.2, 0.05, 0.12), look.rim, 0, middle + s * (H / 2 + 0.06), 0.07, world.id === 'neon' ? 1 : 0); add(box(0.05, H + 0.16, 0.12), look.rim, s * (W / 2 + 0.06), middle, 0.07, world.id === 'neon' ? 1 : 0) }
  const top = middle + H / 2 + 0.08
  if (world.id === 'abyssal') for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.33; add(MeshBuilder.CreateCylinder('c', { height: 0.44, diameterTop: 0.15, diameterBottom: 0.03, tessellation: 8 }, scene), i % 2 ? tone[1] : '#ffb8a8', Math.sin(a) * 0.24, top + Math.cos(a) * 0.24, 0.07, 0, -a) }
  if (world.id === 'faerie') for (let i = 0; i < 44; i++) { const u = i / 43 * 2 - 1, k = Math.sin(i * 12.9) * 0.5; add(ball(0.09 + 0.09 * Math.abs(k), 0.8), ['#5f9a52', '#7fb75f', '#4f8a50', '#ffc2d6', '#7fb75f', '#ffe3a0', '#5f9a52'][i * 5 % 7]!, u * (W / 2 + 0.1), top - 0.02 + 0.09 * k + 0.12 * (1 - u * u), 0.05 + 0.07 * Math.cos(i * 7.7)) }
  if (world.id === 'neon') for (const s of [-1, 1]) { add(MeshBuilder.CreateCylinder('e', { height: 0.09, diameter: 0.62, tessellation: 3 }, scene), tone[1], 0, 0, 0, 1); const ear = parts.pop()!; ear.rotation.x = Math.PI / 2; ear.bakeCurrentTransformIntoVertices(); ear.rotation.z = Math.PI / 2; ear.bakeCurrentTransformIntoVertices(); ear.position.set(s * 0.82, top + 0.14, 0.08); ear.bakeCurrentTransformIntoVertices(); parts.push(ear) }
  if (world.id === 'dream-theatre') { for (let i = 0; i < 17; i++) add(ball(0.09), i % 2 ? '#fff2c4' : '#ffc95e', (i / 16 - 0.5) * (W + 0.1), top + 0.03 + 0.2 * Math.sin(i / 16 * Math.PI), 0.02, 1); add(box(W * 0.9, 0.12, 0.05), tone[1], 0, top + 0.02, 0.08) }
  // A sun going down on it, in tin.
  if (world.id === 'sunset') { add(ball(0.62, 0.3), '#ffb52e', 0, top + 0.02, 0.10, 1); for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.36; add(box(0.06, i % 2 ? 0.20 : 0.30, 0.04), i % 2 ? '#ff5a7d' : tone[1], Math.sin(a) * 0.52, top + 0.02 + Math.cos(a) * 0.52, 0.09, 1, -a) } }
  const one = Mesh.MergeMeshes(parts, true, true)!; one.name = 'way-stand'; one.isPickable = false; one.checkCollisions = false; one.metadata = { seenFrom: 120 }; one.applyFog = false; one.hasVertexAlpha = false
  return one
}
