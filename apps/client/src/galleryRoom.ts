// The Infinite Gallery (t-032): the programmable screen engine shown as the
// Wall of Wonders, the Infinite Museum or the Floating Dreamscape. Every
// screen's still is a layer of one sheet for its size (galleryScreenSheets.ts),
// so the wall costs a draw call a size, not one a screen; live videos draw into
// one shared texture per decoder, so a synchronized group of twelve screens
// costs one decoder and one upload. Screens over the video budget keep a still and say why. Everything
// shown comes through GalleryMedia's authorized catalog reads; nothing is
// sent to the room or other visitors (private viewing only in Phase 1).
import { Color3, DynamicTexture, Mesh, MeshBuilder, Ray, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { AbstractMesh, PickingInfo, Scene } from '@babylonjs/core'
import { EDGE_DETAIL, HEADSET_PACE, PICTURE_DETAIL, ARRANGEMENTS, ARRANGEMENT_LABELS, DREAMSCAPE_LIMITS, ENVIRONMENT_LABELS, GALLERY_ENVIRONMENTS, GALLERY_LAYOUTS, LAYOUT_LABELS, MUSEUM_LIMITS, defaultGalleryConfig, floorShown, galleryScreens, parseGalleryConfig, setGroupAudio, TIER_SPEC, WALL_LIMITS, withFloor, withLayout } from '../../../packages/gallery-core/screens.ts'
import type { GalleryConfig, GalleryProgram, GalleryScreen, GalleryTier, PerformanceSettings, SurfacePose } from '../../../packages/gallery-core/screens.ts'
import { wallOfWonders } from '../../../packages/gallery-core/wall.ts'
import { followGroup, openedHere, ownGroup, sameSetup, withOwnProgram } from '../../../packages/gallery-core/editing.ts'
import { DREAM_BOARD, DREAM_EYE, DREAM_PORTAL, PERCH_RADIUS, clampFlight, clampPerch, floatingDreamscape, flyStep } from '../../../packages/gallery-core/dreamscape.ts'
import type { Perch } from '../../../packages/gallery-core/dreamscape.ts'
import { BODY, WAY_IN } from '../../../packages/gallery-core/museum.ts'
import type { Spot } from '../../../packages/gallery-core/museum.ts'
import { museumSizes } from '../../../packages/gallery-core/museumHang.ts'
import { containRect } from '../../../packages/gallery-core/pictureLevels.ts'
import { planDecoders, videosDue } from '../../../packages/gallery-core/budget.ts'
import type { DecoderCandidate } from '../../../packages/gallery-core/budget.ts'
import { GalleryProgramRunner } from '../../../packages/gallery-core/programs.ts'
import type { ScreenShow } from '../../../packages/gallery-core/programs.ts'
import type { GalleryImage } from '../../../packages/gallery-core/timeline.ts'
import { GalleryDenied } from './galleryMedia'
import type { GalleryMedia, GallerySource, VideoSlot } from './galleryMedia'
import type { GalleryAnimation } from './galleryGif'
import { ScreenSheets } from './galleryScreenSheets'
import type { Paint } from './galleryScreenSheets'
import { FrameMeter, frameJob } from './galleryPerformance'
import { GallerySpeedTest } from './gallerySpeedTest'
import type { SpeedHost } from './gallerySpeedTest'
import { SmoothKeeper, displayRate, frameTimes } from '../../../packages/gallery-core/speedTest.ts'
import type { SpeedResult } from '../../../packages/gallery-core/speedTest.ts'
import { BOARD, BOARD_BUTTONS, FLEET_PRESETS, boardActionAt, fleetPreset, nextSoundFocus } from './galleryBoardLayout'
import type { BoardAction } from './galleryBoardLayout'
import { GalleryEnvironmentView } from './galleryEnvironment'
import { loadGalleryModels } from './galleryModels'
import { PIECES, model, modelsVersion } from '../../../packages/gallery-core/models.ts'
import { GalleryDressing } from './galleryDressing'
import type { FrameSetting } from '../../../packages/gallery-core/frames.ts'
import { dreamStage, wallReach, wallStage } from '../../../packages/gallery-core/stage.ts'
import type { WallStage } from '../../../packages/gallery-core/stage.ts'
import { MuseumView } from './galleryMuseum'
import type { MuseumChange } from './galleryMuseum'
import { GALLERY_ARRIVAL, GALLERY_SPACE, galleryPoint } from './spaceLayout'
import { pagePoint } from './posterWall'
import { CARD_SECONDS, TimedCard } from './timedCard'

type Vec3 = [number, number, number]
const PIXELS: Record<GalleryTier, number> = { giant: 1024, midsize: 640, small: 384, auxiliary: 256 }
const TINT: Record<GalleryTier, string> = { giant: '#ff5fa2', midsize: '#46bfbd', small: '#ffd23f', auxiliary: '#9b6bff' }
const VIDEO_FPS: Record<GalleryTier, number> = { giant: 30, midsize: 24, small: 15, auxiliary: 12 }
const STORE_KEY = 'holodeck:gallery-config'
/** Which saved setup the wall came from, so it can be saved again under its own name next time. */
const SETUP_KEY = 'holodeck:gallery-setup'
/** Museum: the way in, the lectern and the arch home, from the middle of a hall. */
const MUSEUM_ARRIVAL: Vec3 = [WAY_IN, 0, -10.2]
const MUSEUM_BOARD: Vec3 = [WAY_IN, 1.14, -7.5]
const MUSEUM_PORTAL: Vec3 = [WAY_IN, 1.5, -11.6]
/** The board when it is called: this far ahead, this far below the eyes, tipped up like the lectern. Farther off than `reach`, it was left behind. */
const CALLED_BOARD = { ahead: 1.35, below: 0.6, tilt: 0.85, nearest: 0.75, reach: 4 }
const MAX_IMAGE_LOADS = 4
const POOL_REFRESH = 120_000

type View = {
  screen: GalleryScreen; pose: SurfacePose
  /** What a click or a controller's ray meets. It is drawn only while the screen shows a live video; its still is in the sheets. */
  mesh: Mesh; live: StandardMaterial | null
  width: number; height: number
  /** What the still shows now, and what is on its way. */
  drawn: string; wanted: string
  loading?: string
  moving?: { key: string; animation: GalleryAnimation; at: number; frame: number }
  motionAsked?: string
  /** When the floor's picture of its video was last renewed. */
  mirroredAt: number
}
type Decoder = {
  key: string; slot: VideoSlot; texture: DynamicTexture; material: StandardMaterial; width: number; height: number; tier: GalleryTier
  item: string; serial: number; opening: boolean; ready: boolean
  /** When its picture was last copied, the place in the video that was, and how many times a second it may be. */
  drawnAt: number; drawnTime: number; rate: number
  failures: number; retryAt: number
}
export type GalleryDiagnostics = {
  screens: number; placed: number; unplaced: number; videoCapable: number
  videosRequested: number; videosLive: number; videosSuspended: number
  textureMB: number; imagesLoading: number; fps: number
  /** The display's own rate, the slowest one in twenty frames (ms) and the share that came late (percent). */
  target: number; slowMs: number; late: number
  /** The page's own work a frame, and the graphics chip's while it is watched; milliseconds. */
  scriptMs: number; gpuMs: number | null
  drawCalls: number; triangles: number
  /** New video frames a second, all players together. */
  videoFrames: number
  /** Milliseconds until a picture is decoded: the usual one and the slowest of the latest. */
  pictureMs: number; pictureSlowMs: number
  /** Screens that are not being drawn: out of sight in the museum. */
  resting: number
  /** How far the gallery has eased off by itself: 0 not at all, 3 as far as it goes. */
  eased: number
  /** The arrangement as built, in words. */
  note: string
}
/** What the gallery asks the page to do with the visitor and the page's own sky and light. */
export type GalleryTravel = {
  leave(): void
  /** Stand at an eye position, looking at a target, with the floor (or ring of light) at this height. */
  stand(to: Vec3, target: Vec3, floor: number): void
  /** The surfaces a teleport may land on, whenever they change. */
  surfaces(before: readonly AbstractMesh[], after: readonly AbstractMesh[]): void
  /** The environment changed: apply its light and sky. */
  look(): void
  /** Someone clicked or pointed at a screen: open its controls. */
  screen(id: string): void
  /** How high a headset's eyes are above the floor it stands on. */
  eyes(): number
  /** What the picture is shown on: the headset's own rate and size while it is worn, or the page's. */
  display(): { device: SpeedResult['device']; immersive: boolean; rate?: number; pixels: [number, number]; build: string }
  /** How much the headset may blur the corners of the view; null leaves it as it was. */
  edges(amount: number | null): void
  /** How often the headset should draw, times a second; null gives its own rate back. */
  pace(rate: number | null): void
}

function now() { return Math.floor(performance.timeOrigin + performance.now()) }

function setPose(mesh: Mesh, pose: SurfacePose) {
  mesh.position.copyFromFloats(...pose.position)
  mesh.rotation.set(-pose.pitch, pose.yaw, 0)
}

export class GalleryRoom {
  readonly root: TransformNode
  readonly floor: Mesh
  #floorMaterial: StandardMaterial
  #glassMaterial: StandardMaterial
  #scene: Scene
  #canvas: HTMLCanvasElement
  #media: GalleryMedia
  /** Where the screens' pictures and videos come from: the visitor's library, or the speed test's own. */
  #source: GallerySource
  #config: GalleryConfig
  /** While the speed test runs: the visitor's own wall, waiting, and how many videos the step may play. */
  #test?: { before: GalleryConfig; videos: number }
  readonly meter: FrameMeter
  readonly speed: GallerySpeedTest
  readonly #keeper = new SmoothKeeper()
  #lookedAt = 0
  #watchedVideo = { at: 0, frames: 0, rate: 0 }
  #runner: GalleryProgramRunner
  #placed: { poses: readonly SurfacePose[]; unplaced: readonly string[]; note: string; radius?: number | null; farthest?: number } = { poses: [], unplaced: [], note: '' }
  #placedFor?: GalleryConfig
  #environment: GalleryEnvironmentView
  #perches: Perch[] = []
  #perchMeshes: { pad: Mesh; target: Mesh }[] = []
  #perch = 0
  #surfaces: Mesh[] = []
  #views = new Map<string, View>()
  #sheets: ScreenSheets
  #viewsAt = -Infinity
  #boardAt = -Infinity
  #built = false
  /** Frames, furniture, lanterns and markers: everything that stands round the screens. */
  #dressing: GalleryDressing
  #staged = ''
  #museum?: MuseumView
  #fetchingModels = false
  /** Museum: the visitor's feet, gallery-local. On the flat page this is where they stand; in a headset, where the head last was. */
  #at = { x: MUSEUM_ARRIVAL[0], z: MUSEUM_ARRIVAL[2], feet: 0 }
  /** Museum: the hall the lectern and the way home stand in. */
  #hall: Vec3 = [0, 0, 0]
  /** Museum: screens that can be seen, in the visitor's place or through an open door. */
  #seen: ReadonlySet<string> = new Set()
  #decoders = new Map<string, Decoder>()
  #live = new Set<string>()
  #plannedAt = -Infinity
  #tickedAt = 0
  #pools = new Map<string, { requested: number; signature: string }>()
  #loads = 0
  #viewTurn = 0
  #motionTurn = 0
  #motionLoad = 0
  #motionAt = -Infinity
  #motionFrames = 0
  #inside = false
  #board: Mesh
  #boardTexture: DynamicTexture
  #boardDrawn = ''
  /** In a headset the board keeps the help card's hours; on the flat page it goes with the page's other panels. */
  readonly #boardCard = new TimedCard()
  #boardTucked = false
  /** Called to where the visitor stands, it stays there until it is put away. */
  #boardCalled = false
  #immersive = false
  #pressed?: { action: BoardAction; until: number }
  #portal: AbstractMesh[] = []
  #materials: StandardMaterial[] = []
  #listeners = new Set<() => void>()
  #saved: { id: string; name: string; config: GalleryConfig }[] = []
  #savedIndex = 0
  #savedRevision = 0
  #savedHidden = false
  #savedState: 'idle' | 'loading' | 'ready' | 'unavailable' = 'idle'
  #setup: { id: string; name: string } | null = null
  /** The wall as it was before the last setup was opened, for Undo. */
  #beforeLoad?: { config: GalleryConfig; setup: { id: string; name: string } | null }
  /** What a screen was doing before its picture was kept. */
  #beforeKeep = new Map<string, GalleryProgram | null>()
  #outlined: string | null = null
  #fps = 0
  #diagnostics: GalleryDiagnostics
  #travel: GalleryTravel

  constructor(scene: Scene, canvas: HTMLCanvasElement, media: GalleryMedia, travel: GalleryTravel) {
    this.#scene = scene; this.#canvas = canvas; this.#media = this.#source = media; this.#travel = travel
    this.meter = new FrameMeter(scene)
    this.root = new TransformNode('infinite-gallery', scene)
    this.root.position.copyFromFloats(...GALLERY_SPACE.origin)
    this.#sheets = new ScreenSheets(scene, this.root)
    this.#dressing = new GalleryDressing(scene, this.root)
    this.#sheets.onLost = () => { for (const view of this.#views.values()) view.drawn = view.wanted = '' }
    this.speed = new GallerySpeedTest(scene, this.root, this.#speedHost())
    this.speed.onChange = () => { this.#boardAt = -Infinity; canvas.dataset.gallerySpeed = this.speed.view.state; this.#changed() }
    this.speed.onResult = () => { void this.#shareTests() }
    this.#environment = new GalleryEnvironmentView(scene, canvas, this.root)
    this.#config = this.#restore()
    this.#setup = this.#restoreSetup()
    this.#runner = new GalleryProgramRunner(this.#config, 20261221, now())
    const surface = (name: string, hex: string, glow = 0) => {
      const m = new StandardMaterial('gallery-' + name, scene)
      m.diffuseColor = Color3.FromHexString(hex)
      m.specularColor = new Color3(0.05, 0.05, 0.05)
      if (glow) m.emissiveColor = Color3.FromHexString(hex).scale(glow)
      this.#materials.push(m)
      return m
    }
    // An open floor: teleport and placement picks land on it. What is seen of it is the stage's deck; the Dreamscape shows this one, as glass.
    this.floor = MeshBuilder.CreateDisc('walkable-floor-infinite-gallery', { radius: GALLERY_SPACE.floorRadius, tessellation: 64 }, scene)
    this.floor.rotation.x = Math.PI / 2
    this.floor.position.copyFromFloats(...GALLERY_SPACE.origin)
    this.#floorMaterial = surface('floor', '#0d0f1f')
    this.#floorMaterial.emissiveColor = Color3.FromHexString('#06070f')
    // The Dreamscape's, when someone wants one: glass, so the screens below stay in view, from either side.
    this.#glassMaterial = surface('floor-glass', '#0d0f1f')
    this.#glassMaterial.emissiveColor = Color3.FromHexString('#1a2040')
    this.#glassMaterial.alpha = 0.45; this.#glassMaterial.backFaceCulling = false
    this.floor.material = this.#floorMaterial
    this.floor.checkCollisions = true
    this.#surfaces = [this.floor]
    // The way back: a glowing arch behind the arrival spot.
    const arch = this.#hoop('gallery-portal', 1.3, 0.12, 48)
    arch.rotation.x = Math.PI / 2
    arch.position.copyFromFloats(...galleryPoint([0, 1.5, -4.2]))
    arch.material = surface('portal', '#ffdca3', 0.9)
    // One face for each side, so its lettering reads properly from the gallery and from behind.
    const membrane = Mesh.MergeMeshes([Math.PI, 0].map(yaw => {
      const face = MeshBuilder.CreateDisc('gallery-portal-side', { radius: 1.25, tessellation: 48 }, scene)
      face.rotation.y = yaw
      return face
    }), true, true)!
    membrane.name = 'gallery-portal-membrane'
    membrane.position.copyFromFloats(...galleryPoint([0, 1.5, -4.2]))
    const signTexture = new DynamicTexture('gallery-portal-sign', { width: 512, height: 512 }, scene, true)
    signTexture.drawText('Back to', null, 230, 'bold 72px sans-serif', '#ffdca3', '#16182e', true, false)
    // A disc's picture runs the other way up from a plane's.
    signTexture.drawText('the hub', null, 320, 'bold 72px sans-serif', '#ffdca3', null, false, true)
    const signMaterial = surface('portal-sign', '#000000')
    signMaterial.diffuseColor = Color3.Black(); signMaterial.disableLighting = true
    signMaterial.emissiveTexture = signTexture
    membrane.material = signMaterial
    this.#portal = [arch, membrane]
    // The lectern board at the viewing spot, tipped up toward a standing visitor.
    this.#board = MeshBuilder.CreatePlane('gallery-board', { width: BOARD.metres[0], height: BOARD.metres[1] }, scene)
    this.#board.position.copyFromFloats(...galleryPoint([0, 1.22, 1.6]))
    this.#board.rotation.x = 0.85
    this.#boardTexture = new DynamicTexture('gallery-board', { width: BOARD.width, height: BOARD.height }, scene, true)
    const boardMaterial = surface('board', '#000000')
    boardMaterial.diffuseColor = Color3.Black(); boardMaterial.disableLighting = true
    boardMaterial.emissiveTexture = this.#boardTexture
    boardMaterial.backFaceCulling = false
    this.#board.material = boardMaterial
    for (const mesh of [this.floor, arch, membrane, this.#board]) mesh.checkCollisions = mesh === this.floor
    this.#placeFurniture()
    this.#diagnostics = this.#emptyDiagnostics()
    // Screens are built on the first visit, so the hub's start-up never pays for them.
    this.#setEnabled(false)
    canvas.dataset.infiniteGallery = 'ready'
  }

  /** A ring lying flat. Babylon's torus has as many sides round the wire as round the ring: 18,000 triangles for one thin line. Six will do. */
  #hoop(name: string, radius: number, thickness: number, around: number) {
    const path = Array.from({ length: around + 1 }, (_, i) => { const a = i / around * 2 * Math.PI; return new Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius) })
    return MeshBuilder.CreateTube(name, { path, radius: thickness / 2, tessellation: 6 }, this.#scene)
  }
  #emptyDiagnostics(): GalleryDiagnostics {
    return { target: 0, slowMs: 0, late: 0, scriptMs: 0, gpuMs: null, drawCalls: 0, triangles: 0, videoFrames: 0, pictureMs: 0, pictureSlowMs: 0, resting: 0, eased: 0, screens: 0, placed: 0, unplaced: 0, videoCapable: 0, videosRequested: 0, videosLive: 0, videosSuspended: 0, textureMB: 0, imagesLoading: 0, fps: 0, note: '' }
  }
  #restore(): GalleryConfig {
    try {
      const raw = localStorage.getItem(STORE_KEY)
      if (raw) return parseGalleryConfig(JSON.parse(raw))
    } catch { /* an old or damaged copy: start from the default */ }
    return defaultGalleryConfig(navigator.userAgent.includes('OculusBrowser') ? 'quest2' : 'desktop')
  }
  #restoreSetup() {
    try {
      const raw = JSON.parse(localStorage.getItem(SETUP_KEY) ?? 'null')
      if (raw && typeof raw.id === 'string' && typeof raw.name === 'string') return { id: raw.id.slice(0, 36), name: raw.name.slice(0, 80) }
    } catch { /* damaged: the wall is still there, only its name is not */ }
    return null
  }
  #nameSetup(setup: { id: string; name: string } | null) {
    this.#setup = setup
    try { if (setup) localStorage.setItem(SETUP_KEY, JSON.stringify(setup)); else localStorage.removeItem(SETUP_KEY) } catch { /* private mode */ }
  }
  #store() { try { localStorage.setItem(STORE_KEY, JSON.stringify(this.#config)) } catch { /* private mode: kept until the page closes */ } }

  /** The visitor's own wall, also while the speed test shows others. */
  get config(): GalleryConfig { return this.#test?.before ?? this.#config }
  get inside() { return this.#inside }
  /** Seen from inside a headset, not on the page. */
  get immersive() { return this.#immersive }
  get runner() { return this.#runner }
  get diagnostics() { return this.#diagnostics }
  get saved() { return { list: this.#saved.map(g => ({ id: g.id, name: g.name })), index: this.#savedIndex, state: this.#savedState, hidden: this.#savedHidden } }
  /** The saved setup this wall came from, and whether it has changed since. */
  get setup(): { id: string; name: string; changed: boolean } | null {
    if (!this.#setup) return null
    const entry = this.#saved.find(g => g.id === this.#setup!.id)
    return { ...this.#setup, changed: !!entry && !sameSetup(entry.config, this.config) }
  }
  get canUndoLoad() { return !!this.#beforeLoad }
  subscribe(listener: () => void) { this.#listeners.add(listener); return () => { this.#listeners.delete(listener) } }
  #changed() { for (const l of this.#listeners) l() }

  get dreaming() { return this.#config.layout === 'floating-dreamscape' }
  get inMuseum() { return this.#config.layout === 'infinite-museum' }
  /** The floor and room the visitor is in, in words; nothing outside the museum. */
  get whereabouts() { return this.inMuseum && this.#museum?.plan ? this.#museum.plan.whereabouts(this.#museum.place, this.#at.feet) : '' }
  /** How the thumbstick moves a visitor here: walk the floor, fly, or stay put and teleport between the rings of light. */
  get movement(): 'walk' | 'fly' | 'still' { return !this.dreaming ? 'walk' : this.#config.dreamscape.flight ? 'fly' : 'still' }
  /** Where a visitor arrives. */
  arrival(): { position: Vec3; target: Vec3; floor: number } {
    if (this.inMuseum) { const [x, y, z] = MUSEUM_ARRIVAL; return { position: galleryPoint([x, y + BODY.eye, z]), target: galleryPoint([2.4, 4.6, 8]), floor: 0 } }
    if (!this.dreaming) return { ...GALLERY_ARRIVAL, floor: 0 }
    const { distance } = this.#config.dreamscape
    return { position: galleryPoint([0, DREAM_EYE, 0]), target: galleryPoint([0, DREAM_EYE + distance * 0.07, distance]), floor: 0 }
  }
  /** Stand in one of the rings of light. */
  goPerch(index: number) {
    const perch = this.#perches[index]
    if (!perch || !this.#inside) return
    this.#perch = index
    const [x, y, z] = perch.position
    this.#travel.stand(galleryPoint([x, y + DREAM_EYE, z]), galleryPoint(perch.target), y)
    this.#showPerches()
  }
  /** Museum: be set down somewhere, a room not seen yet or the next floor. */
  #stand(spot: Spot | undefined) {
    if (!spot || !this.#inside) return
    const [x, y, z] = spot.position
    this.#at = { x, z, feet: y }
    this.#travel.stand(galleryPoint([x, y + BODY.eye, z]), galleryPoint(spot.target), y)
    this.#showPerches()
    this.#changed()
  }
  nextRoom() { if (this.inMuseum) this.#stand(this.#museum?.nextRoom(this.#at.feet)) }
  nextFloor() { if (this.inMuseum) this.#stand(this.#museum?.nextFloor(this.#at.feet)) }
  /** The floor nextFloor() leads to, counted from 1; 0 outside the museum. */
  get floorAbove() { return this.inMuseum && this.#museum?.plan ? this.#museum.nextLevel(this.#at.feet) + 1 : 0 }
  /** Another building: other rooms, other names, other walls. */
  newMuseum() {
    const next = structuredClone(this.config)
    next.museum.plan = next.museum.plan % MUSEUM_LIMITS.plan[1] + 1
    this.setConfig(next)
  }
  nextPerch() { if (this.#perches.length) this.goPerch((this.#perch + 1) % this.#perches.length) }

  /** Apply a new configuration; the screens are placed again only when their shape changed. */
  setConfig(next: GalleryConfig) {
    const config = parseGalleryConfig(structuredClone(next))
    // Someone changed something themselves: the speed test makes way, and theirs is what counts.
    if (this.#test) this.speed.stop()
    this.#apply(config)
    this.#store()
    this.#changed()
  }
  #apply(config: GalleryConfig) {
    const shape = (c: GalleryConfig) => JSON.stringify([c.tiers, c.layout === 'floating-dreamscape' ? { ...c.dreamscape, flight: false } : c.layout === 'infinite-museum' ? c.museum : c.wall, c.overrides, c.layout, c.groups.map(g => g.members), c.performance.pictures])
    const before = this.#config
    const rebuild = shape(config) !== shape(before)
    const building = (c: GalleryConfig) => c.layout + JSON.stringify([c.museum.plan, c.museum.storeys, c.museum.rooms])
    const moved = config.layout === 'infinite-museum' && building(config) !== building(before)
    if (moved) this.#at = { x: MUSEUM_ARRIVAL[0], z: MUSEUM_ARRIVAL[2], feet: 0 }
    this.#config = config
    this.#runner.configure(config, now())
    this.#pools.clear()
    if (rebuild && this.#built) this.#build()
    else for (const view of this.#views.values()) { view.wanted = ''; this.#dropMotion(view) }
    this.#plannedAt = this.#viewsAt = this.#boardAt = -Infinity
    if (config.performance.edges !== before.performance.edges || config.performance.pace !== before.performance.pace) this.#showEdges()
    if (JSON.stringify(config.performance) !== JSON.stringify(before.performance)) this.#keeper.reset()
    if (config.environment !== before.environment || config.layout !== before.layout) {
      if (this.#built) this.#dress()
      this.#travel.look()
    } else if (this.#built && (config.frames !== before.frames || config.performance.furnishing !== before.performance.furnishing)) this.#frame()
    this.#showFloor()
    if (this.#inside) {
      // A new layout starts at its own arrival spot; a changed one keeps the visitor in the same ring of light.
      if (config.layout !== before.layout || moved) { const a = this.arrival(); this.#perch = 0; this.#travel.stand(a.position, a.target, a.floor); this.#showPerches(); this.#greet() }
      else if (this.dreaming && this.movement === 'still' && (before.dreamscape.flight || (rebuild && this.#perch > 0))) this.goPerch(this.#perch)
    }
  }
  /** Softer corners only while someone is in the gallery: the rest of the Holodeck keeps the headset's own. */
  edgesAgain() { this.#showEdges() }
  #showEdges() {
    this.#travel.edges(this.#inside ? EDGE_DETAIL[this.#config.performance.edges] : null)
    this.#travel.pace(this.#inside ? HEADSET_PACE[this.#config.performance.pace] : null)
  }

  // ----- speed test -----
  #speedHost(): SpeedHost {
    const room = this
    return {
      get config() { return room.config },
      get meter() { return room.meter },
      beginTest(source) {
        room.#test = { before: room.#config, videos: 0 }
        for (const d of [...room.#decoders.values()]) room.#dropDecoder(d)
        room.#source = source
        room.#keeper.reset()
      },
      showTest(config, videos) { room.#test!.videos = videos; room.#apply(config); room.#changed() },
      hung: () => [...room.#views.values()].every(v => v.live || room.#sheets.hung(v.screen.id)),
      endTest() {
        const before = room.#test?.before
        for (const d of [...room.#decoders.values()]) room.#dropDecoder(d)
        room.#test = undefined
        room.#source = room.#media
        if (before) room.#apply(before)
        for (const view of room.#views.values()) view.drawn = view.wanted = ''
      },
      textureMB: () => room.#textureMB(),
      decoders: () => ({ live: [...room.#decoders.values()].filter(d => d.ready).length, frames: room.#videoFrames() }),
      device: () => { const { device, ...rest } = room.#travel.display(); return { name: device, ...rest } },
    }
  }
  #tests: SpeedResult[] = []
  #sharing = false
  /** Speed tests to look at, newest first: this device's, and those of the same account on others. */
  get tests(): SpeedResult[] {
    const mine = this.speed.results, ids = new Set(mine.map(r => r.id))
    return [...mine, ...this.#tests.filter(r => !ids.has(r.id))].sort((a, b) => a.at < b.at ? 1 : -1)
  }
  /** Keep this device's tests with the account, so the desk can read what the headset measured. One that could not be sent goes with the next. */
  async #shareTests() {
    if (this.#sharing || !this.#media.available) return
    this.#sharing = true
    try {
      this.#tests = await this.#media.loadSpeedTests()
      for (const r of this.speed.results) {
        const kept = this.#tests.find(x => x.id === r.id)
        // Not the one still going, and one cut short once more if it got further since.
        if (!(this.speed.running && r.end === 'interrupted') && (!kept || kept.steps.length !== r.steps.length || kept.end !== r.end)) this.#tests = await this.#media.storeSpeedTest(r)
      }
    } catch { /* an older room service, or it is busy: the tests are still on this device */ } finally { this.#sharing = false }
    this.#changed()
  }
  /** Take on the settings a speed test speaks for. */
  useSettings(performance: PerformanceSettings) { this.setConfig({ ...structuredClone(this.config), performance }) }
  /** The most live videos there may be now. */
  get #videoBudget() { return this.#test ? this.#test.videos : this.#keeper.videos(this.#config.performance.maxVideos) }
  #videoFrames() { return [...this.#decoders.values()].reduce((sum, d) => sum + (d.slot.video.getVideoPlaybackQuality?.().totalVideoFrames ?? 0), 0) }
  /** Everything of the gallery's own in graphics memory, smaller copies included. */
  #textureMB() {
    const videos = [...this.#decoders.values()].reduce((sum, d) => sum + d.width * d.height * 4, 0)
    // The lectern's board and the sign on the way home, and the museum's signs and paintings.
    const signs = (BOARD.width * BOARD.height + 512 * 512) * 4 * 4 / 3 + (this.#museum ? 2 * 1024 * 1024 * 4 * 4 / 3 : 0)
    return (this.#sheets.bytes + videos + signs + this.#environment.bytes) / 1048576
  }
  /** After every frame the page drew: when its work began. */
  /** After every frame: when its work began, and the moment a headset means it for. */
  rendered(started: number, stamp?: number) {
    const interval = this.meter.end(started, stamp)
    if (this.#inside) this.speed.frame(interval)
    return interval
  }
  /** Every second: ease off while the frame rate is behind, and come back. */
  #keepSmooth(t: number) {
    const seconds = (t - this.#lookedAt) / 1000
    if (seconds < 1) return
    this.#lookedAt = t
    if (this.speed.running || !this.#config.performance.smooth) return
    if (this.#keeper.look(1000 / this.meter.intervals.mean, this.#target(), seconds)) { this.#plannedAt = -Infinity; this.#canvas.dataset.galleryEased = String(this.#keeper.level); this.#changed() }
  }
  #target() { return displayRate(this.#travel.display().rate, []) }

  /** Access or mature-media settings changed: ask the catalog again and redraw, keeping the same wall. */
  refreshMedia() {
    this.#pools.clear()
    for (const want of this.#runner.wants()) this.#runner.setStatus(want.group, 'loading')
    for (const d of [...this.#decoders.values()]) this.#dropDecoder(d)
    this.#live.clear()
    for (const view of this.#views.values()) {
      this.#dropMotion(view)
      this.#card(view, 'Checking access…', '', 'recheck')
      view.drawn = view.wanted = ''
    }
    this.#plannedAt = -Infinity
    // The saved list is asked for only while someone is in the gallery or has its panel open.
    this.#savedState = 'idle'
    if (this.#inside) void this.#loadSaved()
  }

  #build() {
    this.#built = true
    for (const view of this.#views.values()) { this.#dropMotion(view); view.mesh.dispose() }
    this.#views.clear()
    const screens = this.#place()
    this.#placeFurniture()
    const byId = new Map(screens.map(s => [s.id, s]))
    for (const pose of this.#placed.poses) {
      const screen = byId.get(pose.id)!
      const mesh = MeshBuilder.CreatePlane('gallery-screen-' + pose.id, { width: pose.width, height: pose.height }, this.#scene)
      mesh.parent = this.root
      setPose(mesh, pose)
      mesh.isPickable = true
      mesh.checkCollisions = false
      const aspect = pose.width / pose.height
      // Whole fours, so that every screen of a size and shape shares one sheet whatever its rounding.
      const width = Math.round(PIXELS[screen.tier] * PICTURE_DETAIL[this.#config.performance.pictures] / 4) * 4, height = Math.max(64, Math.round(width / aspect / 4) * 4)
      // Picked, never drawn, until a video is live on it.
      mesh.visibility = 0
      mesh.freezeWorldMatrix()
      this.#views.set(pose.id, { screen, pose, mesh, live: null, width, height, drawn: '', wanted: '', mirroredAt: 0 })
    }
    this.#sheets.build([...this.#views].map(([id, v]) => ({ id, width: v.width, height: v.height })))
    this.#viewsAt = -Infinity
    if (this.inMuseum) this.#seeMuseum()
    else for (const view of this.#views.values()) this.#hangStill(view)
    this.#frame()
    for (const decoder of [...this.#decoders.values()]) this.#dropDecoder(decoder)
    this.#live.clear()
    this.#plannedAt = -Infinity
    const data = this.#canvas.dataset
    data.galleryScreens = String(screens.length)
    data.galleryPlaced = String(this.inMuseum ? this.#museum!.hanging.poses().length : this.#placed.poses.length)
    data.galleryUnplaced = String(this.#placed.unplaced.length)
    data.galleryLayout = this.#config.layout
    data.galleryArrangement = this.dreaming ? this.#config.dreamscape.arrangement : this.inMuseum ? 'museum' : 'wall'
    this.#dress()
    this.#setEnabled(this.#inside)
    const outlined = this.#outlined
    this.#outlined = null
    this.outline(outlined)
  }

  get #frameSetting(): FrameSetting { const c = this.#config; return { choice: c.frames, layout: c.layout, environment: c.environment, spacing: c.wall.spacing } }
  /** Frames round every picture that can be seen, and what carries the floating ones. */
  #frame() {
    const poses = [...this.#views.values()].filter(v => v.mesh.isEnabled(false)).map(v => v.pose)
    this.#dressing.frames(poses, this.#frameSetting, this.dreaming && this.#config.performance.furnishing !== 'none')
  }
  /** The floor and furniture before the Wall, or the lanterns beyond the Dreamscape. Made again only when something about them changed. */
  #furnish() {
    if (!this.#built) return
    const c = this.#config, { furnishing } = c.performance, wall = !this.dreaming && !this.inMuseum, floor = wall && floorShown(c), wanted = this.dreaming || floor
    const key = wanted ? JSON.stringify([c.layout, c.environment, furnishing, modelsVersion(), this.dreaming ? [this.#placed.farthest, this.#perches.map(p => p.position)] : [c.wall, this.#placed.radius, wallReach(this.#wallStage())]]) : ''
    if (key === this.#staged) return
    this.#staged = key
    const mirrored = floor && furnishing === 'full'
    this.#dressing.stage(!wanted ? null : wall ? wallStage(this.#wallStage(), c.environment, furnishing) : dreamStage(this.#placed.farthest ?? 8, this.#perches, c.environment, furnishing), mirrored)
    this.#sheets.mirror = mirrored ? 0.75 : 0
    this.#canvas.dataset.galleryFurnishing = wanted ? furnishing : 'none'
  }
  #wallStage(): WallStage { const { distance, elevation } = this.#config.wall; return { poses: this.#placed.poses, radius: this.#placed.radius ?? null, distance, elevation } }

  /** The museum carried some screens to another room, or a door opened or closed: hang them there and hide what is out of sight. */
  #hang(change: MuseumChange) {
    const hung = new Map(change.hung.map(h => [h.pose.id, h]))
    this.#seen = new Set(change.hung.filter(h => h.seen).map(h => h.pose.id))
    this.#placed = { ...this.#placed, poses: change.hung.map(h => h.pose), unplaced: this.#museum!.hanging.homeless }
    this.#canvas.dataset.galleryPlaced = String(change.hung.length)
    if (!this.#built) return
    for (const [id, view] of this.#views) {
      const h = hung.get(id)
      if (!h || h.pose === view.pose) continue
      view.pose = h.pose
      setPose(view.mesh, h.pose)
      view.mesh.freezeWorldMatrix()
    }
    // A new exhibition, not the last one over again. Screens that show one thing together stay together.
    for (const id of change.moved) {
      const show = this.#runner.show(id)
      if ((show.kind === 'image' || show.kind === 'video') && !this.#config.groups.find(g => g.id === show.group)?.synchronized) this.#runner.nextScreen(id, now())
    }
    this.#seeMuseum()
    this.#frame()
    const outlined = this.#outlined
    if (outlined) { this.#outlined = null; this.outline(outlined) }
    this.#plannedAt = -Infinity
  }
  #seeMuseum() { for (const [id, view] of this.#views) { view.mesh.setEnabled(this.#seen.has(id)); this.#hangStill(view) } }
  /** The screen's still is in its sheet unless it is out of sight or its video is playing. */
  #hangStill(view: View) { const seen = view.mesh.isEnabled(false); this.#sheets.place(view.screen.id, view.pose, seen && !view.live, seen) }
  /** Show a decoder's picture on a screen's own surface, or its still again. */
  #setLive(view: View, material: StandardMaterial | null) {
    if (view.live === material) return
    view.live = material
    view.mesh.material = material
    view.mesh.visibility = material ? 1 : 0
    this.#hangStill(view)
  }

  /** Light the frame of the screen whose controls are open; null for none. */
  outline(screen: string | null) {
    const found = screen ? this.#views.get(screen) : undefined, view = found?.mesh.isEnabled(false) ? found : undefined
    const id = view ? screen : null
    if (id === this.#outlined) return
    this.#outlined = id
    this.#canvas.dataset.galleryOutlined = id ?? 'none'
    this.#dressing.outline(view?.pose ?? null, this.#frameSetting)
  }

  /** Work out where every screen hangs, without building any. */
  #place() {
    this.#placedFor = this.#config
    const screens = galleryScreens(this.#config)
    if (!this.inMuseum) this.#environment.stand([0, 0, 0], true)
    if (this.inMuseum) {
      const museum = this.#museum ??= this.#openMuseum()
      if (museum.configure(this.#config, screens, this.#at)) this.#at = { x: MUSEUM_ARRIVAL[0], z: MUSEUM_ARRIVAL[2], feet: 0 }
      // Every screen is made, the ones in store too: they are carried to the next room, never made again.
      const poses = new Map(museum.hanging.poses().map(p => [p.id, p]))
      this.#placed = {
        poses: museumSizes(this.#config, screens).map(({ screen, width, height }) => poses.get(screen.id) ?? { id: screen.id, tier: screen.tier, position: [0, 0, 0], yaw: 0, pitch: 0, width, height }),
        unplaced: museum.hanging.homeless, note: '',
      }
    } else if (this.dreaming) {
      const d = floatingDreamscape(this.#config, screens)
      const moved = d.distance > this.#config.dreamscape.distance + 0.05 ? ' (moved out from ' + this.#config.dreamscape.distance + ' m so all fit)' : ''
      this.#placed = { poses: d.poses, unplaced: d.unplaced, note: ARRANGEMENT_LABELS[d.arrangement].toLowerCase() + ', ' + d.nearest.toFixed(1) + ' to ' + d.farthest.toFixed(1) + ' m away' + moved, farthest: d.farthest }
      if (this.#built) this.#buildPerches(d.perches)
    } else {
      const w = wallOfWonders(this.#config, screens)
      this.#placed = { poses: w.poses, unplaced: w.unplaced, note: w.columns + ' columns, ' + Math.round(w.sweep) + '° sweep', radius: w.radius }
      if (this.#built) this.#buildPerches([])
    }
    return screens
  }

  #openMuseum() {
    const museum = new MuseumView(this.#scene, this.root)
    museum.onHang = change => this.#hang(change)
    museum.onHall = centre => { this.#hall = centre; this.#placeFurniture() }
    museum.onSurfaces = meshes => { this.#travel.surfaces(this.#surfaces, meshes); this.#surfaces = meshes }
    museum.onPlace = place => {
      this.#buildPerches(museum.plan.spots(place), true)
      // The sky is seen from the halls only, and its islands and jellyfish keep to the hall's own outside.
      this.#environment.stand(place.centre, place.kind === 'hall')
      const data = this.#canvas.dataset
      data.galleryPlace = place.key; data.galleryPlaceName = place.title; data.galleryVisited = String(museum.visited)
      this.#changed()
    }
    museum.showFloor(floorShown(this.#config))
    return museum
  }

  /** The trees, sculptures and whale approved in Kind Robots take the places of the ones made in code. */
  async #loadModels() {
    if (this.#fetchingModels) return
    this.#fetchingModels = true
    try {
      if (await loadGalleryModels(this.#scene) && this.#built) { this.#furnish(); this.#museum?.refresh(); this.#environment.refresh() }
      this.#canvas.dataset.galleryModels = PIECES.filter(p => model(p)).join(' ')
    } finally { this.#fetchingModels = false }
  }
  /** The environment, and everything that takes its colours. */
  #dress() {
    this.#environment.show(this.#config.environment)
    this.#environment.setEnabled(this.#inside)
    this.#frame()
    this.#furnish()
    this.#showPerches()
  }

  /** The lectern and the arch home hang where the layout wants them. */
  #placeFurniture() {
    const dream = this.dreaming, [hx, , hz] = this.#hall, inHall = ([x, y, z]: Vec3): Vec3 => [hx + x, y, hz + z]
    if (!this.#boardCalled) {
      this.#board.position.copyFromFloats(...galleryPoint(dream ? DREAM_BOARD.position : this.inMuseum ? inHall(MUSEUM_BOARD) : [0, 1.14, 1.6]))
      this.#board.rotation.set(dream ? DREAM_BOARD.tilt : 0.85, 0, 0)
      this.#sayBoard()
    }
    for (const mesh of this.#portal) mesh.position.copyFromFloats(...galleryPoint(dream ? DREAM_PORTAL : this.inMuseum ? inHall(MUSEUM_PORTAL) : [0, 1.5, -4.2]))
  }

  /**
   * Rings of light to stand in, the Dreamscape's only footing even with its floor shown: a thin ring at
   * the feet and a small light at chest height that a click or a controller
   * ray can pick from across the space. The invisible pad under each ring is
   * what the thumbstick's teleport arc lands on.
   */
  #buildPerches(perches: Perch[], walked = false) {
    for (const p of this.#perchMeshes) for (const mesh of [p.pad, p.target]) mesh.dispose()
    this.#perchMeshes = []
    this.#perches = perches
    this.#perch = Math.min(this.#perch, Math.max(0, perches.length - 1))
    for (const perch of perches) {
      const [x, y, z] = perch.position
      const pad = MeshBuilder.CreateDisc('gallery-perch-pad', { radius: PERCH_RADIUS, tessellation: 24 }, this.#scene)
      pad.rotation.x = Math.PI / 2
      pad.position.copyFromFloats(...galleryPoint([x, y, z]))
      const target = MeshBuilder.CreateSphere('gallery-perch-target', { diameter: 1.1, segments: 4 }, this.#scene)
      target.position.copyFromFloats(...galleryPoint([x, y + 1.15, z]))
      // Picked but never drawn: what is seen of them is the dressing's.
      pad.visibility = target.visibility = 0
      for (const mesh of [pad, target]) mesh.checkCollisions = false
      this.#perchMeshes.push({ pad, target })
    }
    // The museum has floors of its own to walk on as well.
    if (walked) { this.#showPerches(); return }
    const next = perches.length ? this.#perchMeshes.map(p => p.pad) : [this.floor]
    this.#travel.surfaces(this.#surfaces, next)
    this.#surfaces = next
  }
  /** The ring being stood in keeps its circle and hides its light, which would hang in the visitor's chest. */
  #showPerches() {
    this.#perchMeshes.forEach((p, i) => {
      p.pad.setEnabled(this.#inside)
      p.target.setEnabled(this.#inside && i !== this.#perch)
    })
    this.#dressing.markers(this.#perches, this.#perch, this.inMuseum ? 'inlay' : 'petals', PERCH_RADIUS, this.#config.environment)
    this.#canvas.dataset.galleryPerch = this.#perches[this.#perch]?.id ?? 'none'
  }

  #setEnabled(on: boolean) {
    if (!this.#built) on = false
    this.root.setEnabled(on)
    for (const mesh of this.#portal) mesh.setEnabled(on)
    this.#showBoard()
    this.#showFloor()
    this.#environment.setEnabled(on)
    this.#museum?.setEnabled(on && this.inMuseum)
    this.#showPerches()
  }

  /**
   * The floor and its two rings of light, shown or hidden. The Wall of
   * Wonders is walked on either way: hidden, its floor is only not drawn, so
   * walking and teleporting land on it as before. The Dreamscape's is glass to
   * look at: nobody walks on it, and screens under it can still be picked.
   */
  #showFloor() {
    this.#furnish()
    const shown = floorShown(this.#config), dream = this.dreaming
    if (this.inMuseum) {
      // The museum's floors are its own: hidden, they turn to clear glass that is walked on all the same.
      this.#museum?.showFloor(shown)
      this.floor.setEnabled(false)
      this.#canvas.dataset.galleryFloor = shown ? 'on' : 'off'
      return
    }
    this.floor.setEnabled(!dream || (shown && this.#inside))
    // The Wall's floor is drawn as the stage's deck.
    this.floor.visibility = dream && shown ? 1 : 0
    this.floor.material = dream ? this.#glassMaterial : this.#floorMaterial
    this.floor.isPickable = this.floor.checkCollisions = !dream
    this.#canvas.dataset.galleryFloor = shown ? 'on' : 'off'
  }

  /**
   * Keep the visitor where the Dreamscape can hold them. A headset standing
   * still is only followed, never moved. On the flat page the camera calls
   * this right after it has read the keys, so an outside position is never drawn.
   */
  hold(at: Vector3, immersive: boolean) {
    if (this.#inside && this.inMuseum) { this.#holdInMuseum(at, immersive); return }
    if (!this.#inside || !this.dreaming) return
    const [ox, , oz] = GALLERY_SPACE.origin
    const local: Vec3 = [at.x - ox, at.y, at.z - oz]
    if (this.movement === 'fly') {
      const kept = clampFlight(local)
      if (kept !== local) at.copyFromFloats(kept[0] + ox, kept[1], kept[2] + oz)
    }
    // Whichever ring is nearest is the one stood in: a teleport arc or a flight may have ended there.
    if (immersive || this.movement === 'fly') {
      let best = this.#perch, distance = Infinity
      this.#perches.forEach((p, i) => { const d = Math.hypot(local[0] - p.position[0], local[1] - DREAM_EYE - p.position[1], local[2] - p.position[2]); if (d < distance) { distance = d; best = i } })
      if (best !== this.#perch) { this.#perch = best; this.#showPerches() }
      return
    }
    const perch = this.#perches[this.#perch]
    if (perch) { const kept = clampPerch(local, perch); at.copyFromFloats(kept[0] + ox, kept[1], kept[2] + oz) }
  }
  /**
   * On the flat page the walking keys have just moved the camera: take the same step over the museum's floors, up its
   * ramps and stairs and round its walls. A headset is only followed; its stick goes through stroll().
   */
  #holdInMuseum(at: Vector3, immersive: boolean) {
    const plan = this.#museum?.plan
    if (!plan) return
    const [ox, , oz] = GALLERY_SPACE.origin, x = at.x - ox, z = at.z - oz, from = this.#at
    if (immersive) this.#at = { x, z, feet: at.y - this.#travel.eyes() }
    // Farther than any step: they were set down here.
    else if (Math.hypot(x - from.x, z - from.z) > 3 || Math.abs(at.y - BODY.eye - from.feet) > 3) this.#at = { x, z, feet: plan.ground(x, z, at.y - BODY.eye) ?? from.feet }
    else if (x !== from.x || z !== from.z) this.#at = plan.walk(this.#museum!.open, from, x - from.x, z - from.z)
    if (!immersive) at.copyFromFloats(this.#at.x + ox, this.#at.feet + BODY.eye, this.#at.z + oz)
    const best = this.#perches.findIndex(p => Math.abs(p.position[1] - this.#at.feet) < 1 && Math.hypot(p.position[0] - this.#at.x, p.position[2] - this.#at.z) < 2)
    if (best !== this.#perch) { this.#perch = best; this.#showPerches() }
  }
  /** One frame of a headset's walking stick in the museum: along, and up or down with the floor. */
  stroll(head: Vector3, step: { x: number; z: number }) {
    const museum = this.#museum
    if (!museum?.plan || !this.inMuseum) return
    const [ox, , oz] = GALLERY_SPACE.origin, x = head.x - ox, z = head.z - oz, height = head.y - this.#travel.eyes()
    const from = { x, z, feet: museum.plan.ground(x, z, height) ?? height }, to = museum.plan.stroll(museum.open, from, step.x, step.z)
    head.addInPlaceFromFloats(to.x - x, to.feet - from.feet, to.z - z)
  }
  /** One frame of headset flight, added to the head's position. */
  fly(at: Vector3, axes: { x: number; y: number }, look: Vector3, metresPerSecond: number, seconds: number) {
    const [dx, dy, dz] = flyStep(axes, [look.x, look.y, look.z], metresPerSecond, seconds)
    if (dx || dy || dz) at.addInPlaceFromFloats(dx, dy, dz)
  }

  // ----- per frame -----
  update(inside: boolean, camera: Vector3 | undefined, fps: number, deltaMs: number, immersive: boolean) {
    this.#fps = fps
    if (inside !== this.#inside) {
      this.#inside = inside
      this.#setEnabled(inside)
      this.#canvas.dataset.galleryInside = String(inside)
      if (inside && camera) this.#at = { x: camera.x - GALLERY_SPACE.origin[0], z: camera.z - GALLERY_SPACE.origin[2], feet: camera.y - (immersive ? this.#travel.eyes() : BODY.eye) }
      this.meter.clear(); this.#keeper.reset(); this.#showEdges()
      if (!inside) { this.speed.stop('left'); this.#releaseAll() }
      else { if (!this.#built) this.#build(); this.#plannedAt = -Infinity; void this.#loadSaved(); void this.#loadModels() }
      this.#changed()
      this.#immersive = immersive
      this.#greet()
    } else if (immersive !== this.#immersive) { this.#immersive = immersive; this.#greet() }
    if (!inside) return
    if (this.speed.running) this.#boardCard.keep(1)
    if (this.#boardCard.expire()) this.putBoardAway()
    if (camera && immersive) this.hold(camera, true)
    if (this.inMuseum && this.#museum) {
      this.#museum.update(this.#at, Math.min(deltaMs, 100) / 1000)
      this.#canvas.dataset.galleryStorey = String(this.#museum.plan.storeyAt(this.#at.feet) + 1)
      this.#canvas.dataset.galleryFeet = [this.#at.x, this.#at.feet, this.#at.z].map(v => v.toFixed(2)).join()
    }
    this.#environment.update(deltaMs, this.#config.effects && !this.#keeper.still)
    const t = now(), clock = performance.now()
    // Slideshow deadlines are seconds apart: four checks a second are plenty.
    if (t - this.#tickedAt >= 250) { this.#tickedAt = t; this.#runner.tick(t); this.#refreshPools(t) }
    // What each screen should show changes a few times a second at most; the fades themselves run every frame.
    if (clock - this.#viewsAt >= 100) {
      this.#viewsAt = clock
      const views = [...this.#views.values()]
      // Begin after the last screen admitted, not at the giant screen on every tick.
      // Fast slideshow deadlines must not consume all four slots before later screens get a turn.
      const start = views.length ? this.#viewTurn % views.length : 0
      for (let step = 0; step < views.length; step++) {
        const at = (start + step) % views.length, before = this.#loads
        this.#updateView(views[at]!)
        if (this.#loads > before) this.#viewTurn = at + 1
      }
      this.#canvas.dataset.galleryPicturesReady = String(views.filter(view => view.drawn.startsWith('image:') && this.#sheets.hung(view.screen.id)).length)
    }
    this.#movePictures(clock, immersive)
    this.#sheets.update(deltaMs, immersive)
    if (clock - this.#plannedAt > 500) { this.#plannedAt = clock; this.#planVideos(camera) }
    this.#drawVideos()
    this.#keepSmooth(clock)
    if (this.#board.isEnabled() && clock - this.#boardAt >= 150) { this.#boardAt = clock; this.#drawBoard() }
    this.#canvas.dataset.galleryMovement = this.movement
    // The rest is for a mouse on the flat page: nothing to work out in a headset.
    if (immersive) return
    const say = (name: string, point: string | undefined) => { if (this.#canvas.dataset[name] !== point) { if (point === undefined) delete this.#canvas.dataset[name]; else this.#canvas.dataset[name] = point } }
    // Where the board's "Next on all" button falls on the page, for the browser smoke.
    const next = BOARD_BUTTONS[this.#config.layout].find(b => b.action === 'next')!
    const local = new Vector3(((next.x + next.width / 2) / BOARD.width - 0.5) * BOARD.metres[0], (0.5 - (next.y + next.height / 2) / BOARD.height) * BOARD.metres[1], 0)
    say('galleryNextPoint', pagePoint(this.#scene, this.#canvas, this.#board.getWorldMatrix(), local))
    // And where the first big screen is, clear of the board.
    const big = this.#views.get('giant-0')
    say('galleryScreenPoint', big && pagePoint(this.#scene, this.#canvas, big.mesh.getWorldMatrix(), new Vector3(0, big.pose.height * 0.1, 0)))
    const light = this.#perchMeshes[(this.#perch + 1) % Math.max(1, this.#perchMeshes.length)]
    say('galleryPerchPoint', light && pagePoint(this.#scene, this.#canvas, light.target.getWorldMatrix(), Vector3.Zero()))
  }

  #refreshPools(t: number) {
    for (const want of this.#runner.wants()) {
      const signature = want.kind + JSON.stringify(want.folders)
      const seen = this.#pools.get(want.group)
      if (seen && seen.signature === signature && t - seen.requested < POOL_REFRESH) continue
      this.#pools.set(want.group, { requested: t, signature })
      if (!this.#source.available) { this.#runner.setStatus(want.group, 'loading'); continue }
      const source = this.#source
      source.items(want.folders, want.kind).then(items => {
        if (source === this.#source && this.#pools.get(want.group)?.signature === signature) this.#runner.setPool(want.group, items, now())
      }, error => {
        if (source !== this.#source || this.#pools.get(want.group)?.signature !== signature) return
        this.#runner.setStatus(want.group, error instanceof GalleryDenied ? 'denied' : 'loading')
        // Ask again soon if the service was only busy.
        if (!(error instanceof GalleryDenied)) this.#pools.set(want.group, { requested: t - POOL_REFRESH + 15_000, signature })
      })
    }
  }

  #showKey(show: ScreenShow) {
    if (show.kind === 'image') return 'image:' + show.item.libraryId + ':' + show.item.itemId
    if (show.kind === 'video') return 'video:' + show.key + ':' + show.item.itemId + ':' + show.serial
    if (show.kind === 'waiting') return 'waiting:' + show.status + ':' + this.#source.available
    return show.kind
  }

  #updateView(view: View) {
    const show = this.#runner.show(view.screen.id)
    const key = this.#showKey(show)
    if (view.moving && view.moving.key !== key) this.#dropMotion(view)
    if (show.kind === 'video') {
      const decoder = this.#decoders.get(show.key)
      const live = this.#live.has(show.key) && decoder?.ready && decoder.item === show.item.libraryId + ':' + show.item.itemId
      if (live) { this.#setLive(view, decoder!.material); this.#mirrorVideo(view, decoder!); return }
      this.#setLive(view, null)
      const waitKey = this.#live.has(show.key) ? 'video-starting' : 'video-budget'
      if (view.drawn !== waitKey) this.#card(view, waitKey === 'video-starting' ? 'Starting video…' : 'Video waits for a free player', waitKey === 'video-starting' ? '' : this.#keeper.level > 1 ? 'Easing off to stay smooth' : 'Budget ' + this.#videoBudget + ' live videos', waitKey)
      return
    }
    this.#setLive(view, null)
    if (show.kind === 'image' && view.loading) return
    if (key === view.drawn || key === view.wanted) return
    view.wanted = key
    if (show.kind === 'pattern') this.#pattern(view)
    else if (show.kind === 'off') this.#card(view, '', '', key, '#000000')
    else if (show.kind === 'waiting') {
      const text = !this.#source.available ? ['Join a private room', 'to show your folders'] :
        show.status === 'denied' ? ['Not available', 'on this device'] : show.status === 'empty' ? ['Nothing to show', 'in these folders'] : ['Loading…', '']
      this.#card(view, text[0]!, text[1]!, key)
    } else if (show.kind === 'image') this.#loadImage(view, show.item, key)
  }

  #dropMotion(view: View) {
    view.moving?.animation.frames.forEach(frame => frame.close())
    view.moving = undefined; view.motionAsked = undefined
  }

  #movePictures(t: number, immersive: boolean) {
    const source = this.#source
    if (!source.animation || !source.available || this.allPaused()) return
    const limit = immersive ? 8 : 32, views = [...this.#views.values()]
    const count = views.filter(view => view.moving).length
    // Do not hand a busy headset more uploads per second than it can use.
    if (t - this.#motionAt < (immersive || this.#keeper.level > 1 ? 125 : 60)) return
    this.#motionAt = t
    const start = views.length ? this.#motionTurn % views.length : 0
    let painted = false
    for (let step = 0; step < views.length; step++) {
      const at = (start + step) % views.length, view = views[at]!
      if (!view.mesh.isEnabled(false)) continue
      const show = this.#runner.show(view.screen.id), key = this.#showKey(show)
      if (show.kind !== 'image' || !show.item.gif || view.drawn !== key) continue
      const moving = view.moving
      if (moving?.key === key && t >= moving.at && !painted) {
        const frame = moving.animation.frames[moving.frame]!
        moving.at = t + moving.animation.interval
        moving.frame = (moving.frame + 1) % moving.animation.frames.length
        this.#sheets.paint(view.screen.id, (ctx, W, H) => {
          if (view.moving !== moving) return
          const rect = containRect(frame.width, frame.height, W, H)
          ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H)
          ctx.drawImage(frame, rect.x, rect.y, rect.width, rect.height)
          this.#canvas.dataset.galleryMotionFrames = String(++this.#motionFrames)
        }, false, true)
        this.#motionTurn = at + 1
        painted = true
      } else if (!moving && view.motionAsked !== key && count + this.#motionLoad < limit && this.#motionLoad < 1) {
        view.motionAsked = key; this.#motionLoad++
        void source.animation(show.item).then(animation => {
          if (!animation) return
          if (!this.#inside || source !== this.#source || view.motionAsked !== key || this.#views.get(view.screen.id) !== view || this.#showKey(this.#runner.show(view.screen.id)) !== key) {
            animation.frames.forEach(frame => frame.close()); return
          }
          view.moving = { key, animation, at: 0, frame: 0 }
        }).finally(() => { this.#motionLoad-- })
      }
    }
  }

  /** A mirroring floor shows a playing video too: soft, so a new still every second will do. */
  #mirrorVideo(view: View, decoder: Decoder) {
    const t = performance.now()
    if (!this.#sheets.mirror || t - view.mirroredAt < 1000) return
    view.mirroredAt = t
    const picture = (decoder.texture.getContext() as unknown as CanvasRenderingContext2D).canvas
    this.#sheets.paint(view.screen.id, (ctx, W, H) => { ctx.drawImage(picture, 0, 0, W, H) })
    view.drawn = 'video-mirrored'; view.wanted = ''
  }

  #loadImage(view: View, item: GalleryImage, key: string) {
    if (this.#loads >= MAX_IMAGE_LOADS) { view.wanted = ''; return }
    this.#loads++
    view.loading = key
    const large = view.screen.tier === 'giant' || view.screen.tier === 'midsize'
    void this.#source.picture(item, large, view.width, view.height).then(picture => {
      if (view.wanted !== key || this.#views.get(view.screen.id) !== view) return
      if (!picture) { this.#card(view, 'Picture unavailable', '', key); return }
      view.drawn = key
      // Faded in, never cropped.
      this.#sheets.hang(view.screen.id, picture)
    }).finally(() => { if (view.loading === key) view.loading = undefined; this.#loads-- })
  }
  #card(view: View, title: string, detail: string, key: string, background = '#0c0e1d') {
    this.#sheets.paint(view.screen.id, (ctx, W, H) => {
      ctx.fillStyle = background; ctx.fillRect(0, 0, W, H)
      if (!title) return
      ctx.fillStyle = '#d6d8f0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      const size = Math.max(14, Math.round(H / 9))
      ctx.font = '600 ' + size + 'px sans-serif'
      ctx.fillText(title, W / 2, H / 2 - (detail ? size * 0.7 : 0), W - 20)
      if (detail) { ctx.font = Math.round(size * 0.75) + 'px sans-serif'; ctx.fillStyle = '#9aa0c8'; ctx.fillText(detail, W / 2, H / 2 + size * 0.7, W - 20) }
    })
    view.drawn = key; view.wanted = key
  }
  /** Test pattern: which screen this is, so a layout can be checked before any media is chosen. */
  #pattern(view: View) {
    this.#sheets.paint(view.screen.id, this.#patternOf(view.screen))
    view.drawn = view.wanted = 'pattern'
  }
  #patternOf(screen: GalleryScreen): Paint { return (ctx, W, H) => {
    const tint = TINT[screen.tier]
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#10122a'); g.addColorStop(1, '#1d1238')
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
    const bars = ['#ff5fa2', '#ff7a59', '#ffd23f', '#5fd35f', '#46bfbd', '#4f9dff', '#9b6bff']
    bars.forEach((c, i) => { ctx.fillStyle = c; ctx.globalAlpha = 0.85; ctx.fillRect(i * W / bars.length, H * 0.78, W / bars.length + 1, H * 0.1) })
    ctx.globalAlpha = 1
    ctx.strokeStyle = tint; ctx.lineWidth = Math.max(2, W / 160); ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, W - 2 * ctx.lineWidth, H - 2 * ctx.lineWidth)
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.font = '700 ' + Math.round(H / 4) + 'px sans-serif'
    ctx.fillText(TIER_SPEC[screen.tier].label[0]! + (screen.index + 1), W / 2, H * 0.36, W - 16)
    ctx.font = Math.round(H / 11) + 'px sans-serif'; ctx.fillStyle = tint
    ctx.fillText(TIER_SPEC[screen.tier].label + ' screen' + (screen.group ? ' · ' + screen.group : ''), W / 2, H * 0.62, W - 16)
  } }

  // ----- video decoders -----
  #planVideos(camera: Vector3 | undefined) {
    const candidates: DecoderCandidate[] = []
    const shows = new Map<string, { show: Extract<ScreenShow, { kind: 'video' }>; view: View }>()
    const cam = this.#scene.activeCamera
    for (const view of this.#views.values()) {
      const show = this.#runner.show(view.screen.id)
      if (show.kind !== 'video') continue
      if (!shows.has(show.key)) shows.set(show.key, { show, view })
      else if (TIER_SPEC[view.screen.tier].cells > TIER_SPEC[shows.get(show.key)!.view.screen.tier].cells) shows.set(show.key, { show, view })
      const at = view.mesh.getAbsolutePosition()
      candidates.push({
        screen: view.screen.id, key: show.key, area: view.pose.width * view.pose.height,
        distance: camera ? Vector3.Distance(camera, at) : 10, visible: view.mesh.isEnabled() && (cam ? cam.isInFrustum(view.mesh) : true), videoFirst: view.screen.videoFirst,
      })
    }
    const plan = planDecoders(candidates, this.#source.available ? this.#videoBudget : 0, this.#live)
    this.#live = new Set(plan.live)
    for (const [key, decoder] of [...this.#decoders]) if (!this.#live.has(key)) this.#dropDecoder(decoder)
    for (const key of plan.live) {
      const { show, view } = shows.get(key)!
      const item = show.item.libraryId + ':' + show.item.itemId
      let decoder = this.#decoders.get(key)
      if (!decoder) {
        const slot = this.#source.decoder()
        if (!slot) continue
        const tier = view.screen.tier
        const width = Math.min(PIXELS[tier], 1024), height = Math.max(64, Math.round(width * view.pose.height / view.pose.width))
        const texture = new DynamicTexture('gallery-video-' + key, { width, height }, this.#scene, false), material = new StandardMaterial('gallery-video-' + key, this.#scene)
        material.disableLighting = true; material.backFaceCulling = false
        material.diffuseColor = Color3.Black(); material.specularColor = Color3.Black(); material.emissiveColor = Color3.Black()
        material.emissiveTexture = texture
        decoder = { key, slot, texture, material, width, height, tier,
          item: '', serial: -1, opening: false, ready: false, drawnAt: 0, drawnTime: -1, rate: VIDEO_FPS[tier], failures: 0, retryAt: 0 }
        const d = decoder
        slot.video.addEventListener('ended', () => { if (this.#decoders.get(key) === d) { this.#runner.videoEnded(key, now()); this.#plannedAt = -Infinity } })
        slot.video.addEventListener('error', () => { if (this.#decoders.get(key) === d && d.item) this.#videoFailed(d) })
        this.#decoders.set(key, decoder)
      }
      this.#applyAudio(decoder)
      this.#applyPause(decoder)
      if ((decoder.item !== item || decoder.serial !== show.serial) && !decoder.opening && performance.now() >= decoder.retryAt) {
        const d = decoder
        d.opening = true; d.ready = false; d.item = item; d.serial = show.serial
        const fixed = this.#config.groups.find(g => g.id === show.group)?.program.kind === 'fixed'
        d.slot.open(show.item, fixed).then(() => { d.failures = 0; this.#applyPause(d) }, () => this.#videoFailed(d)).finally(() => { d.opening = false })
      }
    }
    const data = this.#canvas.dataset
    data.galleryVideosRequested = String(plan.requested)
    data.galleryVideosLive = String([...this.#decoders.values()].filter(d => d.ready).length)
    this.#diagnose(plan.requested, plan.suspended.length)
  }
  #videoFailed(d: Decoder) {
    d.ready = false
    d.failures++
    // Skip to the next video; after repeated failures, rest the player for a while.
    if (d.failures >= 3) { d.retryAt = performance.now() + 30_000; d.failures = 0 }
    this.#runner.videoEnded(d.key, now())
    this.#plannedAt = -Infinity
  }
  #groupOf(key: string) {
    if (key.startsWith('group:')) return this.#config.groups.find(g => g.id === key.slice(6))
    const show = this.#runner.show(key.slice(7))
    return 'group' in show ? this.#config.groups.find(g => g.id === show.group) : undefined
  }
  #applyAudio(d: Decoder) {
    const audio = this.#groupOf(d.key)?.audio ?? { muted: true, volume: 0 }
    d.slot.video.muted = audio.muted
    d.slot.video.volume = audio.volume
  }
  /** A paused group's videos hold their frame; everyone else's play. */
  #applyPause(d: Decoder) {
    const group = this.#groupOf(d.key), video = d.slot.video
    if (!group || d.opening || !d.item) return
    const paused = this.#runner.paused(group.id)
    // The first frame is drawn before a pause holds it.
    if (paused && d.ready && !video.paused) video.pause()
    else if (!paused && video.paused && !video.ended && video.readyState >= 2) void video.play().catch(() => {})
  }
  /** The videos whose next frame is due, spread over the display's frames. One that is paused, or has nothing new, keeps the frame it has. */
  #drawVideos() {
    if (!this.#decoders.size) return
    const playing: Decoder[] = []
    for (const d of this.#decoders.values()) {
      const video = d.slot.video
      if (d.opening || video.readyState < 2 || video.videoWidth <= 0 || (d.ready && video.currentTime === d.drawnTime)) continue
      d.rate = this.#keeper.videoRate(Math.min(this.#config.performance.videoRate, VIDEO_FPS[d.tier]))
      playing.push(d)
    }
    for (const d of videosDue(playing, performance.now(), 1000 / this.#target())) this.#drawDecoder(d)
  }
  #drawDecoder(d: Decoder) {
    const video = d.slot.video
    d.drawnAt = performance.now(); d.drawnTime = video.currentTime
    frameJob('videos')
    const ctx = d.texture.getContext() as unknown as CanvasRenderingContext2D
    const r = containRect(video.videoWidth, video.videoHeight, d.width, d.height)
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, d.width, d.height)
    try { ctx.drawImage(video, r.x, r.y, r.width, r.height); d.texture.update(); d.ready = true } catch { /* not ready this frame */ }
  }
  #dropDecoder(d: Decoder) {
    this.#decoders.delete(d.key)
    for (const view of this.#views.values()) if (view.live === d.material) { this.#setLive(view, null); view.drawn = '' }
    void d.slot.stop()
    d.material.dispose(); d.texture.dispose()
    this.#viewsAt = -Infinity
  }
  #releaseAll() {
    for (const d of [...this.#decoders.values()]) this.#dropDecoder(d)
    this.#live.clear()
    this.#media.clearImages()
    for (const view of this.#views.values()) { this.#dropMotion(view); view.drawn = view.wanted = '' }
  }
  #diagnose(requested: number, suspended: number) {
    const target = this.#target(), frames = frameTimes(this.meter.intervals.list, target), pictures = [...this.#source.pictureTimes].sort((a, b) => a - b), clock = performance.now()
    const videoFrames = this.#videoFrames(), since = (clock - this.#watchedVideo.at) / 1000, tenth = (v: number) => Math.round(v * 10) / 10
    // A player that stopped takes its count with it: that second says nothing.
    if (since >= 1) this.#watchedVideo = { at: clock, frames: videoFrames, rate: videoFrames >= this.#watchedVideo.frames && since < 5 ? (videoFrames - this.#watchedVideo.frames) / since : 0 }
    this.#diagnostics = {
      screens: galleryScreens(this.#config).length, placed: this.inMuseum && this.#museum ? this.#museum.hanging.poses().length : this.#placed.poses.length, unplaced: this.#placed.unplaced.length,
      videoCapable: [...this.#views.values()].filter(v => v.screen.videoFirst).length,
      videosRequested: requested, videosLive: [...this.#decoders.values()].filter(d => d.ready).length, videosSuspended: suspended,
      textureMB: tenth(this.#textureMB()), imagesLoading: this.#loads, fps: Math.round(this.#fps),
      target, slowMs: frames.slow, late: frames.late, scriptMs: tenth(this.meter.script.mean), gpuMs: this.meter.gpu.last ? tenth(this.meter.gpu.mean) : null,
      drawCalls: this.meter.drawCalls, triangles: this.meter.triangles, videoFrames: Math.round(this.#watchedVideo.rate),
      pictureMs: Math.round(pictures[pictures.length >> 1] ?? 0), pictureSlowMs: Math.round(pictures.at(-1) ?? 0),
      resting: [...this.#views.values()].filter(v => !v.mesh.isEnabled(false)).length, eased: this.#keeper.level,
      note: this.inMuseum ? this.whereabouts + ', ' + (this.#museum?.visited ?? 0) + ' places visited' : this.#placed.note,
    }
    this.#canvas.dataset.galleryTextureMb = String(this.#diagnostics.textureMB)
    this.#changed()
  }

  // ----- controls (board, panel and tablet share these) -----
  setFleet(index: number) {
    const preset = FLEET_PRESETS[index]
    if (!preset) return
    const next = structuredClone(this.config)
    for (const tier of Object.keys(preset.counts) as GalleryTier[]) next.tiers[tier].count = preset.counts[tier]
    this.setConfig(next)
  }
  pauseAll() {
    const paused = !this.allPaused()
    for (const g of this.#config.groups) this.#runner.pause(g.id, paused, now())
    for (const d of this.#decoders.values()) this.#applyPause(d)
    this.#changed()
  }
  nextGroup(id: string) { this.#runner.next(id, now()); this.#plannedAt = -Infinity; this.#changed() }
  nextScreen(id: string) { this.#runner.nextScreen(id, now()); this.#plannedAt = -Infinity; this.#changed() }
  /** What a screen shows now, in words for its controls. */
  /** Resolve one real catalog item, never a synthetic test surface or the whole wall. */
  depthSelection(id: string) {
    if (!this.inside || this.#test || !this.#source.available) return undefined
    const show = this.#runner.show(id)
    if (show.kind !== 'image' && show.kind !== 'video') return undefined
    const program = this.#config.groups.find(g => g.id === show.group)?.program
    return {
      kind: show.kind,
      item: show.item,
      folders: program?.kind === 'slideshow' ? program.folders : [],
      at: show.kind === 'video' ? this.#decoders.get(show.key)?.slot.video.currentTime ?? 0 : 0,
    }
  }
  showing(id: string): 'picture' | 'video' | 'waiting' | 'pattern' | 'off' {
    const show = this.#runner.show(id)
    return show.kind === 'image' ? 'picture' : show.kind
  }
  /**
   * Keep what a screen shows now: a program of its own that is just that
   * picture or video, saved with the setup. Pressed again, the screen goes
   * back to what it was doing.
   */
  keepScreen(id: string) {
    const own = ownGroup(this.config, id)
    if (own?.program.kind === 'fixed') {
      const before = this.#beforeKeep.get(id)
      this.#beforeKeep.delete(id)
      this.setConfig(before ? withOwnProgram(this.config, id, { program: before }) : followGroup(this.config, id))
      return
    }
    const show = this.#runner.show(id)
    if (show.kind !== 'image' && show.kind !== 'video') throw Error('Nothing on this screen to keep yet')
    const before = own ? structuredClone(own.program) : null
    this.setConfig(withOwnProgram(this.config, id, { program: { kind: 'fixed', item: { libraryId: show.item.libraryId, itemId: show.item.itemId, kind: show.kind } } }))
    this.#beforeKeep.set(id, before)
  }
  allPaused() { return this.#config.groups.length > 0 && this.#config.groups.every(g => this.#runner.paused(g.id)) }
  nextAll() { for (const g of this.#config.groups) this.#runner.next(g.id, now()); this.#plannedAt = -Infinity; this.#changed() }
  reshuffleAll() { for (const g of this.#config.groups) this.#runner.reshuffle(g.id, now()); this.#plannedAt = -Infinity; this.#changed() }
  cycleSound() {
    const target = nextSoundFocus(this.#config.groups.map(g => ({ id: g.id, muted: g.audio.muted })))
    let next = structuredClone(this.config)
    if (target === null) for (const g of next.groups) g.audio.muted = true
    else next = setGroupAudio({ ...next, audio: { focus: true } }, target, { muted: false })
    next.audio.focus = this.#config.audio.focus
    this.setConfig(next)
    for (const d of this.#decoders.values()) this.#applyAudio(d)
  }
  nudgeWall(field: 'curvature' | 'distance', step: number) {
    const next = structuredClone(this.config)
    const [min, max] = WALL_LIMITS[field]
    next.wall[field] = Math.round(Math.min(max, Math.max(min, next.wall[field] + step)) * 1000) / 1000
    this.setConfig(next)
  }
  setLayout(layout: GalleryConfig['layout']) { this.setConfig(withLayout(this.config, layout)) }
  /** The next environment; the Dreamscape skips the plain dark room, which has nothing in it to float in. */
  cycleEnvironment() {
    const list = GALLERY_ENVIRONMENTS.filter(e => !this.dreaming || e !== 'void')
    this.setConfig({ ...structuredClone(this.config), environment: list[(list.indexOf(this.#config.environment) + 1) % list.length]! })
  }
  cycleArrangement() {
    const next = structuredClone(this.config)
    next.dreamscape.arrangement = ARRANGEMENTS[(ARRANGEMENTS.indexOf(next.dreamscape.arrangement) + 1) % ARRANGEMENTS.length]!
    this.setConfig(next)
  }
  nudgeDream(field: 'distance' | 'scale' | 'density', step: number) {
    const next = structuredClone(this.config)
    const [min, max] = DREAMSCAPE_LIMITS[field]
    next.dreamscape[field] = Math.round(Math.min(max, Math.max(min, next.dreamscape[field] + step)) * 1000) / 1000
    this.setConfig(next)
  }
  nudgeMuseum(step: number) {
    const next = structuredClone(this.config), [min, max] = MUSEUM_LIMITS.scale
    next.museum.scale = Math.round(Math.min(max, Math.max(min, next.museum.scale + step)) * 1000) / 1000
    this.setConfig(next)
  }
  #nextLayout() { return GALLERY_LAYOUTS[(GALLERY_LAYOUTS.indexOf(this.#config.layout) + 1) % GALLERY_LAYOUTS.length]! }
  toggleFlight() { const next = structuredClone(this.config); next.dreamscape.flight = !next.dreamscape.flight; this.setConfig(next) }
  toggleFloor() { this.setConfig(withFloor(this.config, !floorShown(this.config))) }
  toggleEffects() { this.setConfig({ ...structuredClone(this.config), effects: !this.#config.effects }) }
  effectsLabel() { return this.#config.effects && this.#environment.reducedMotion ? 'Motion: off (device)' : this.#config.effects ? 'Motion: on' : 'Motion: off' }
  soundLabel() {
    const on = this.#config.groups.find(g => !g.audio.muted)
    return on ? 'Sound: ' + on.name : 'Sound: all muted'
  }

  // ----- saved configurations -----
  async #loadSaved() {
    if (this.#savedState === 'loading' || !this.#media.available) { if (!this.#media.available) this.#savedState = 'unavailable'; return }
    this.#savedState = 'loading'
    try {
      const data = await this.#media.loadSaved()
      this.#saved = data.galleries; this.#savedRevision = data.revision; this.#savedHidden = data.hasHiddenGalleries
      this.#savedIndex = Math.min(this.#savedIndex, Math.max(0, this.#saved.length - 1))
      this.#savedState = 'ready'
      this.#followSetup()
      void this.#shareTests()
    } catch { this.#savedState = 'unavailable' }
    this.#changed()
  }
  refreshSaved() { this.#savedState = 'idle'; return this.#loadSaved() }
  selectSaved(step: number) {
    if (!this.#saved.length) return
    this.#savedIndex = (this.#savedIndex + step + this.#saved.length) % this.#saved.length
    this.#changed()
  }
  loadSaved(id?: string) {
    const gallery = id ? this.#saved.find(g => g.id === id) : this.#saved[this.#savedIndex]
    if (!gallery) return
    const before = { config: this.config, setup: this.#setup }
    this.#savedIndex = this.#saved.indexOf(gallery)
    this.#nameSetup({ id: gallery.id, name: gallery.name })
    this.setConfig(openedHere(gallery.config, this.config))
    this.#beforeLoad = before
    this.#beforeKeep.clear()
    this.#changed()
  }
  /** Back to the wall as it was before the last setup was opened. */
  undoLoad() {
    const before = this.#beforeLoad
    if (!before) return
    this.#nameSetup(before.setup)
    this.setConfig(before.config)
    this.#beforeLoad = undefined
    this.#changed()
  }
  /** The list changed: keep the open setup's name in step, and let go of one that was deleted elsewhere. */
  #followSetup() {
    if (!this.#setup) return
    const entry = this.#saved.find(g => g.id === this.#setup!.id)
    if (entry) { if (entry.name !== this.#setup.name) this.#nameSetup({ id: entry.id, name: entry.name }) }
    // A hidden setup still exists: it only names folders this account cannot open now.
    else if (!this.#savedHidden) this.#nameSetup(null)
  }
  /** Save over the setup this wall came from. */
  async saveSetup() {
    const entry = this.#setup && this.#saved.find(g => g.id === this.#setup!.id)
    if (!entry) throw Error('Name this setup first')
    await this.saveAs(entry.name)
  }
  async renameSaved(id: string, name: string) {
    const trimmed = name.trim().slice(0, 80)
    if (!trimmed) throw Error('Type a name first')
    if (!this.#saved.some(g => g.id === id)) throw Error('That setup is gone')
    if (this.#saved.some(g => g.id !== id && g.name.toLowerCase() === trimmed.toLowerCase())) throw Error('Another setup has that name')
    await this.#commit(this.#saved.map(g => g.id === id ? { ...g, name: trimmed } : g))
  }
  /** Save the wall as it is now under a name: a new entry, or overwrite the one with that name. */
  async saveAs(name: string) {
    const trimmed = name.trim().slice(0, 80)
    if (!trimmed) throw Error('Name the configuration first')
    const existing = this.#saved.find(g => g.name.toLowerCase() === trimmed.toLowerCase())
    const entry = { id: existing?.id ?? crypto.randomUUID(), name: trimmed, config: structuredClone(this.config) }
    const galleries = existing ? this.#saved.map(g => g === existing ? entry : g) : [...this.#saved, entry]
    await this.#commit(galleries)
    this.#savedIndex = Math.max(0, this.#saved.findIndex(g => g.id === entry.id))
    this.#nameSetup({ id: entry.id, name: entry.name })
    this.#changed()
  }
  async deleteSaved(id: string) { await this.#commit(this.#saved.filter(g => g.id !== id)) }
  async #commit(galleries: { id: string; name: string; config: GalleryConfig }[]) {
    try {
      const data = await this.#media.storeSaved(this.#savedRevision, galleries)
      this.#saved = data.galleries; this.#savedRevision = data.revision; this.#savedHidden = data.hasHiddenGalleries
      this.#savedIndex = Math.min(this.#savedIndex, Math.max(0, this.#saved.length - 1))
      this.#followSetup()
    } catch (error) {
      // Someone else (another tab or headset) saved first: show theirs, then let the visitor try again.
      await this.refreshSaved()
      throw error
    } finally { this.#changed() }
  }

  // ----- board -----
  /** Someone arrived, or put a headset on or off: the board stands in its own spot, for a while in a headset. */
  #greet() {
    this.#boardCalled = false
    if (this.#inside && this.#immersive) this.#boardCard.show(CARD_SECONDS.arriving); else this.#boardCard.hide()
    this.#placeFurniture()
    this.#showBoard()
  }
  #showBoard() {
    const on = this.root.isEnabled(false) && this.#inside && (this.#immersive ? this.#boardCard.shown : !this.#boardTucked)
    if (on && !this.#board.isEnabled(false)) this.#boardAt = -Infinity
    this.#board.setEnabled(on)
    this.#sayBoard()
  }
  /** Where the board stands and which way it is turned, for the browser smoke; `away` when it is hidden. */
  #sayBoard() {
    const { position: p, rotation: r } = this.#board
    this.#canvas.dataset.galleryBoardAt = this.#board.isEnabled(false) ? [p.x, p.y, p.z, r.x, r.y].map(v => v.toFixed(3)).join() : 'away'
  }
  /** The flat page's Hide tablet button puts the board away with the page's other panels, and brings it back with them. */
  tuckBoard(away: boolean) { this.#boardTucked = away; this.#showBoard() }
  boardNear(head: { x: number; y: number; z: number }) { const p = this.#board.position; return this.#boardCard.shown && Math.hypot(p.x - head.x, p.y - head.y, p.z - head.z) < CALLED_BOARD.reach }
  /** In a headset: bring the board up in front of a visitor whose head is here, facing this level way. */
  callBoard(head: { x: number; y: number; z: number }, ahead: { x: number; y: number; z: number }) {
    if (!this.#inside || !this.#immersive) return
    let away = CALLED_BOARD.ahead
    // Not inside one of the museum's walls.
    if (this.inMuseum && this.#museum) {
      const walls = new Set<AbstractMesh>(this.#museum.walls), y = head.y - CALLED_BOARD.below
      const wall = this.#scene.pickWithRay(new Ray(new Vector3(head.x, y, head.z), new Vector3(ahead.x, 0, ahead.z), away + 0.5), mesh => walls.has(mesh))
      if (wall?.hit) away = Math.max(CALLED_BOARD.nearest, wall.distance - 0.45)
    }
    this.#boardCalled = true
    this.#board.position.copyFromFloats(head.x + ahead.x * away, head.y - CALLED_BOARD.below, head.z + ahead.z * away)
    this.#board.rotation.set(CALLED_BOARD.tilt, Math.atan2(ahead.x, ahead.z), 0)
    this.#boardCard.show(CARD_SECONDS.called)
    this.#showBoard()
  }
  putBoardAway() { this.#boardCard.hide(); this.#boardCalled = false; this.#showBoard() }
  keepBoard(seconds: number) { this.#boardCard.keep(seconds) }
  #drawBoard() {
    const saved = this.#saved[this.#savedIndex]
    const d = this.#diagnostics
    const pressed = this.#pressed && performance.now() < this.#pressed.until ? this.#pressed.action : ''
    const fleet = fleetPreset(this.#config)
    const labels: Record<string, string> = {
      pause: this.allPaused() ? 'Resume' : 'Pause all', next: 'Next on all', reshuffle: 'Reshuffle', leave: 'Back to the hub',
      sound: this.soundLabel(), 'curve-less': 'Flatter', 'curve-more': 'Curvier', nearer: 'Nearer', farther: 'Farther',
      layout: 'Go to the ' + LAYOUT_LABELS[this.#nextLayout()], room: 'Next room ▸', up: 'To floor ' + this.floorAbove, 'new-museum': 'Another museum', environment: 'Around you: ' + ENVIRONMENT_LABELS[this.#config.environment] + ' ▸',
      effects: this.effectsLabel(), arrangement: ARRANGEMENT_LABELS[this.#config.dreamscape.arrangement] + ' ▸', smaller: 'Smaller', larger: 'Larger', looser: 'Looser', denser: 'Closer',
      flight: this.#config.dreamscape.flight ? 'Flight: on' : 'Flight: off', spot: 'Next spot', floor: floorShown(this.#config) ? 'Floor: on' : 'Floor: off',
      'saved-prev': '◀', 'saved-next': '▶', 'saved-load': saved ? 'Load ' + saved.name : this.#savedState === 'unavailable' ? 'Saved: sign in' : 'No saved walls',
    }
    FLEET_PRESETS.forEach((p, i) => { labels['fleet-' + i] = p.label + ' screens' })
    const status = d.placed + ' screens · ' + d.videosLive + '/' + this.#videoBudget + ' videos live' +
      (d.videosSuspended ? ' · ' + d.videosSuspended + ' waiting' : '') + (this.speed.running ? ' · speed test: press anything here to stop it' : d.eased ? ' · easing off to stay smooth' : '')
    const key = JSON.stringify([this.#config.layout, labels, pressed, fleet, status, this.#immersive])
    if (key === this.#boardDrawn) return
    this.#boardDrawn = key
    const ctx = this.#boardTexture.getContext() as unknown as CanvasRenderingContext2D
    ctx.fillStyle = '#121427'; ctx.fillRect(0, 0, BOARD.width, BOARD.height)
    ctx.fillStyle = '#ffdca3'; ctx.font = '700 40px sans-serif'; ctx.fillText('Infinite Gallery · ' + LAYOUT_LABELS[this.#config.layout], 24, 58)
    for (const b of BOARD_BUTTONS[this.#config.layout]) {
      const active = b.action === 'fleet-' + fleet || b.action === pressed
      ctx.fillStyle = active ? '#46bfbd' : '#23264a'
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.width, b.height, 12); ctx.fill()
      ctx.fillStyle = active ? '#0b0c18' : '#e8e9ff'
      ctx.font = '600 ' + (b.height > 66 ? 30 : 26) + 'px sans-serif'
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText(labels[b.action] ?? b.action, b.x + b.width / 2, b.y + b.height / 2, b.width - 12)
      ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic'
    }
    ctx.fillStyle = '#9aa0c8'; ctx.font = '26px sans-serif'
    ctx.fillText(status, 24, 530, BOARD.width - 48)
    ctx.fillText(this.inMuseum ? 'Doors open as you walk up · pick a floating light to stand there, or any screen to change it' : this.dreaming ? 'Pick any screen to change what it plays, or a floating light to stand there' : 'Pick any screen to change what it plays · more on the tablet', 24, 570, BOARD.width - 48)
    ctx.fillText(this.#immersive ? 'Click the left thumbstick once to hide this board or bring it back' : 'Hide tablet, above the picture, hides this board too', 24, 610, BOARD.width - 48)
    this.#boardTexture.update(); frameJob('board')
    this.#canvas.dataset.galleryBoard = 'drawn'
  }
  activate(action: BoardAction) {
    this.#pressed = { action, until: performance.now() + 300 }
    this.#boardCard.keep(CARD_SECONDS.called)
    this.#boardAt = -Infinity
    this.#canvas.dataset.galleryLastAction = action
    if (this.speed.running) { this.speed.stop(); if (action !== 'leave') return }
    if (action.startsWith('fleet-')) this.setFleet(Number(action.slice(6)))
    else if (action === 'pause') this.pauseAll()
    else if (action === 'next') this.nextAll()
    else if (action === 'reshuffle') this.reshuffleAll()
    else if (action === 'sound') this.cycleSound()
    else if (action === 'curve-less') this.nudgeWall('curvature', -0.15)
    else if (action === 'curve-more') this.nudgeWall('curvature', 0.15)
    else if (action === 'nearer') { if (this.dreaming) this.nudgeDream('distance', -1); else this.nudgeWall('distance', -2) }
    else if (action === 'farther') { if (this.dreaming) this.nudgeDream('distance', 1); else this.nudgeWall('distance', 2) }
    else if (action === 'layout') this.setLayout(this.#nextLayout())
    else if (action === 'room') this.nextRoom()
    else if (action === 'up') this.nextFloor()
    else if (action === 'new-museum') this.newMuseum()
    else if (action === 'environment') this.cycleEnvironment()
    else if (action === 'effects') this.toggleEffects()
    else if (action === 'floor') this.toggleFloor()
    else if (action === 'arrangement') this.cycleArrangement()
    else if (action === 'smaller') { if (this.inMuseum) this.nudgeMuseum(-0.1); else this.nudgeDream('scale', -0.15) }
    else if (action === 'larger') { if (this.inMuseum) this.nudgeMuseum(0.1); else this.nudgeDream('scale', 0.15) }
    else if (action === 'looser') this.nudgeDream('density', -0.2)
    else if (action === 'denser') this.nudgeDream('density', 0.2)
    else if (action === 'flight') this.toggleFlight()
    else if (action === 'spot') this.nextPerch()
    else if (action === 'saved-prev') this.selectSaved(-1)
    else if (action === 'saved-next') this.selectSaved(1)
    else if (action === 'saved-load') this.loadSaved()
    else if (action === 'leave') this.#travel.leave()
  }
  pick(info: PickingInfo | null | undefined) {
    if (!this.#inside || !info?.hit) return false
    // Nothing is picked through one of the museum's walls.
    if (this.inMuseum && info.ray) {
      const walls = new Set<AbstractMesh>(this.#museum?.walls), wall = this.#scene.pickWithRay(new Ray(info.ray.origin, info.ray.direction, info.distance), mesh => walls.has(mesh))
      if (wall?.hit && wall.distance < info.distance - 0.15) return false
    }
    if (this.#portal.includes(info.pickedMesh!)) { this.#travel.leave(); return true }
    const perch = this.#perchMeshes.findIndex(p => p.target === info.pickedMesh || p.pad === info.pickedMesh)
    if (perch >= 0) { this.goPerch(perch); return true }
    const view = info.pickedMesh?.name.startsWith('gallery-screen-') ? this.#views.get(info.pickedMesh.name.slice(15)) : undefined
    if (view) { if (!this.speed.running) this.#travel.screen(view.screen.id); return true }
    if (info.pickedMesh !== this.#board) return false
    const uv = info.getTextureCoordinates()
    const action = uv ? boardActionAt(this.#config.layout, uv.x * BOARD.width, (1 - uv.y) * BOARD.height) : null
    if (action) this.activate(action)
    return true
  }
  pickRay(ray: Ray) {
    if (!this.#inside) return false
    // The far screens and lights are farther than the page's usual reach.
    const far = new Ray(ray.origin, ray.direction, 70)
    const picks = new Set<AbstractMesh>([...this.#board.isEnabled() ? [this.#board] : [], ...[...this.#views.values()].filter(v => v.mesh.isEnabled()).map(v => v.mesh), ...this.#portal, ...this.#perchMeshes.flatMap(p => p.target.isEnabled() ? [p.target, p.pad] : [])])
    return this.pick(this.#scene.pickWithRay(far, mesh => picks.has(mesh)))
  }
  /** Board centre in world metres, for the browser smoke and desktop focus. */
  boardPoint(): Vec3 { const p = this.#board.getAbsolutePosition(); return [p.x, p.y, p.z] }

  dispose() {
    this.speed.dispose()
    this.#releaseAll()
    for (const view of this.#views.values()) view.mesh.dispose()
    this.#sheets.dispose()
    this.#dressing.dispose()
    for (const m of [this.floor, ...this.#portal, this.#board]) m.dispose()
    for (const p of this.#perchMeshes) for (const mesh of [p.pad, p.target]) mesh.dispose()
    this.#environment.dispose()
    this.#museum?.dispose()
    this.#boardTexture.dispose()
    for (const m of this.#materials) m.dispose()
    this.root.dispose()
  }
}
