// The hero games on the Band Stage (t-127, t-129): the theatre on the left wall.
// Strike the triangle or cowbell with either controller, or bounce a pair of
// spoons between a brass knee and a brass hand; pointing and pulling the
// trigger works too. Notes come down the runway out of the curtain, a small robot
// soloist plays along, and holding a hand above your head unleashes Grandeur.
// Scoring, charts, songs and sound are packages/hero, shared with the 2D game
// on Kind Robots. Drawn as a few merged meshes and instanced notes for Quest 2.
import {
  Color3, Color4, DynamicTexture, Matrix, Mesh, MeshBuilder, ParticleSystem, Quaternion, StandardMaterial, Texture, TransformNode, Vector3, VertexData,
} from '@babylonjs/core'
import type { AbstractMesh, InstancedMesh, Node, PickingInfo, Scene } from '@babylonjs/core'
import { HERO_INSTRUMENTS, soundingLane } from '../../../packages/hero/instruments.ts'
import type { HeroLevel } from '../../../packages/hero/instruments.ts'
import { heroSong, setlistFor } from '../../../packages/hero/songs.ts'
import { SPOON, spoonShape } from '../../../packages/hero/spoon-shape.ts'
import { chartForBeats, chartForSong } from '../../../packages/hero/chart.ts'
import type { HeroChart } from '../../../packages/hero/chart.ts'
import { GRANDEUR_READY, HeroRun, titleFor } from '../../../packages/hero/run.ts'
import { beatTime, timeBeat } from '../../../packages/hero/tempo.ts'
import { findBeats } from '../../../packages/hero/beats.ts'
import type { FoundBeats } from '../../../packages/hero/beats.ts'
import { HeroSynth } from '../../../packages/hero/synth.ts'
import { StageClock } from '../../../packages/hero/stage-clock.ts'
import {
  COWBELL_AT, COWBELL_SIZE, HERO_BOARD, HERO_DESK, HERO_EASEL, HERO_KINDS, HERO_RUNWAY, HERO_SPOT, HERO_THEATRE, NIGHT_SONG, SPOONS_AT, SPOON_FINGERS, SPOON_KNEE, SPOON_PALM,
  TRIANGLE_AT, TRIANGLE_BARS, cowbellLane, cowbellStrike, deskButtonAt, deskButtons, heroLaneX, nearestBar, nearestSpoonPart, runwayPoint, triangleStrike,
} from './heroStageLayout.ts'
import type { DeskView, HeroKind } from './heroStageLayout.ts'
import { SpoonsMotion } from './spoonsMotion.ts'
import { HeroNight } from './heroNight.ts'
import { BUILDS, ENDINGS } from '../../../packages/hero/nam/stakes.ts'
import type { Build, EndingId } from '../../../packages/hero/nam/stakes.ts'
import { ENDING_NAMES } from '../../../packages/hero/nam/words.ts'
import type { SceneId } from '../../../packages/hero/nam/scenes.ts'
import { drawBill, drawPaper } from './heroEasel.ts'
import type { NamPicture } from '../../../packages/media-catalog/hero-pictures.ts'

type Vec3 = [number, number, number]
type Side = 'left' | 'right'
type Ctx = CanvasRenderingContext2D
export type OwnTrack = { id: string; title: string; url: string }
export type HeroHooks = {
  context(): AudioContext
  /** Quiets the band before a show. */
  hush(): void
  haptic(side: Side, strength: number): void
  /** The track open in Music, and a way to pause it there. */
  track(): OwnTrack | null
  pauseMusic(): void
  /** The player's hands and tools, which stay in sight wherever a show takes them. */
  hands(): Node[]
  /** A painting for the theatre, or null until it has arrived. */
  picture(name: NamPicture): ImageBitmap | null
}

const LEAD: Record<HeroLevel, number> = { easy: 2.4, medium: 2, hard: 1.7 }
const SAVE_KEY = 'holodeck-hero-v1'
const POOL = 24
const BARS = 8
const SPARKS = 90
/** From the controller's tip to the bowls of the spoons in its grip. */
const SPOON_AHEAD = 0.1
/** Fingers met this soon after another belong to the same rake. */
const RAKE_MS = 260
/** Between two bounces of a rake held on the trigger. */
const RATTLE_MS = 85
const SOUNDS: Record<HeroKind, string> = { triangle: 'tings', cowbell: 'clonks', spoons: 'clacks' }
const UNLEASHED: Record<HeroKind, string> = { triangle: 'Grandeur!', cowbell: 'More cowbell!', spoons: 'Extra gravy!' }
const HOW: Record<HeroKind, string> = { triangle: 'Strike the bars', cowbell: 'Strike the bell', spoons: 'Bounce: knee, palm. Sweep: fingers' }
const DISPLAY = 'Georgia, "Times New Roman", serif'
const PALETTES: Record<string, [string, string]> = {
  'mountain-king': ['#3fd6a0', '#0c2a3a'], galop: ['#ff6a4d', '#4a0d3f'], 'bovine-intervention': ['#ff8a1f', '#3a0d08'],
  'saturday-night-heifer': ['#b14dff', '#14104a'], 'the-long-rest': ['#5d86d9', '#0b1230'],
  'spoonlight-sonata': ['#6f9bff', '#0a1236'], 'rakes-of-marshmallow': ['#ffa63d', '#0f3a34'], [NIGHT_SONG]: ['#ff7a2e', '#160a08'], recording: ['#e2483d', '#1c0a33'],
}

type Saved = { instrument: HeroKind; song: string; level: HeroLevel; speed: number; nudge: number; best: Record<string, number>; gentle: boolean; heard: SceneId[]; falls: boolean; build: Build; room: boolean; endings: EndingId[] }
function loadSaved(): Saved {
  const fresh: Saved = { instrument: 'triangle', song: 'mountain-king', level: 'easy', speed: 1, nudge: 0, best: {}, gentle: false, heard: [], falls: true, build: 'builds', room: false, endings: [] }
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') as Partial<Saved>
    return {
      instrument: HERO_KINDS.find(kind => kind === raw.instrument) ?? 'triangle',
      song: raw.song && (heroSong(raw.song) || (raw.song === NIGHT_SONG && (raw.instrument ?? 'triangle') === 'triangle')) ? raw.song : fresh.song,
      level: raw.level === 'medium' || raw.level === 'hard' ? raw.level : 'easy',
      speed: raw.speed === 0.5 || raw.speed === 0.75 ? raw.speed : 1,
      nudge: typeof raw.nudge === 'number' && Math.abs(raw.nudge) <= 400 ? raw.nudge : 0,
      best: raw.best && typeof raw.best === 'object' ? raw.best : {},
      gentle: raw.gentle === true,
      heard: Array.isArray(raw.heard) ? raw.heard : [],
      falls: raw.falls !== false,
      build: BUILDS.find(build => build === raw.build) ?? 'builds',
      room: raw.room === true,
      endings: Array.isArray(raw.endings) ? raw.endings : [],
    }
  } catch { return fresh }
}

export class HeroStage {
  private readonly root: TransformNode
  private readonly toLocal = Matrix.Identity()
  private readonly toLocalTurn = Quaternion.Identity()
  private readonly bowlTurn = Quaternion.Identity()
  private readonly meshes: AbstractMesh[] = []
  private readonly textures: DynamicTexture[] = []
  private readonly saved = loadSaved()
  private readonly struck: Record<HeroKind, Mesh>
  private readonly bands: Record<HeroKind, Mesh[]>
  private readonly stands: Record<HeroKind, Mesh>
  private readonly inHand: Record<Side, Mesh>
  private readonly deskMesh: Mesh
  private readonly deskTexture: DynamicTexture
  private readonly boardTexture: DynamicTexture
  private readonly backdrop: DynamicTexture
  private readonly pads: Mesh[] = []
  private readonly glows: Mesh[] = []
  private readonly padMaterials: StandardMaterial[] = []
  private readonly notes: InstancedMesh[][] = []
  private readonly spoonNotes: InstancedMesh[][] = []
  private readonly bars: InstancedMesh[] = []
  private readonly rolls: InstancedMesh[] = []
  private readonly soloist: TransformNode
  private readonly arm: TransformNode
  private readonly soloistWears: Record<'spoons' | 'others', Mesh[]> = { spoons: [], others: [] }
  private readonly crowd: Mesh
  private readonly curtains: Mesh[] = []
  private readonly sparks: ParticleSystem
  private readonly gold: StandardMaterial
  private synth: HeroSynth | null = null
  private clock: StageClock | null = null
  private preparing: Iterator<number> | null = null
  private run: HeroRun | null = null
  private chart: HeroChart | null = null
  private barTimes: number[] = []
  private copy: { id: string; title: string; buffer: AudioBuffer; grid: FoundBeats } | null = null
  private copyState: 'idle' | 'working' | 'failed' = 'idle'
  private copyFailed = ''
  private trackSeen = ''
  private flash = [0, 0, 0]
  private laneColors = [Color3.White(), Color3.White(), Color3.White()]
  private armSwing = 0
  private open = 0
  private ending = 0
  private raised = 0
  private message = ''
  private messageUntil = 0
  private lastBed = 0
  private boardKey = ''
  private drawIn = 0
  private drawTurn = false
  private deskKey = ''
  private readonly lastTip = new Map<Side, { local: Vec3; at: number }>()
  private readonly lastHit = new Map<string, number>()
  private readonly lastFinger = new Map<Side, number>()
  private readonly swings: Record<Side, SpoonsMotion> = { left: new SpoonsMotion(), right: new SpoonsMotion() }
  private readonly heldTriggers = new Set<Side>()
  private lastRattle = 0
  private strikes = 0
  /** The Nam Edition, built the first time its card is chosen so the hub never pays for it. */
  private built: HeroNight | null = null
  private readonly easel: Mesh
  private readonly easelTexture: DynamicTexture
  private easelKey = ''
  private paper: { stars: number; review: readonly [string, string] } | null = null

  constructor(private readonly scene: Scene, stage: TransformNode, private readonly canvas: HTMLCanvasElement, private readonly hooks: HeroHooks) {
    this.root = new TransformNode('hero-stage', scene)
    this.root.parent = stage
    this.root.position.copyFromFloats(...HERO_SPOT.at)
    this.root.rotation.y = HERO_SPOT.yaw
    this.root.computeWorldMatrix(true)
    this.root.getWorldMatrix().invertToRef(this.toLocal)
    this.toLocal.decompose(undefined, this.toLocalTurn)

    // A texture's strength is its own, so each strength of shine gets one.
    const shines = new Map<number, DynamicTexture>()
    const surface = (name: string, hex: string, glow: number, reflect = 0) => {
      const m = new StandardMaterial('hero-' + name, scene)
      m.diffuseColor = Color3.FromHexString(hex)
      m.emissiveColor = m.diffuseColor.scale(glow)
      m.specularColor = new Color3(0.25, 0.22, 0.18)
      if (reflect) m.reflectionTexture = shines.get(reflect) ?? this.shine(reflect, shines)
      return m
    }
    this.gold = surface('gold', '#b9822b', 0.22, 0.7)
    const chrome = surface('chrome', '#343a46', 0.1, 1.5)
    const velvet = surface('velvet', '#8c1022', 0.24)
    const lacquer = surface('lacquer', '#150b0f', 0.3, 0.16)
    const cream = surface('cream', '#efe2c4', 0.4)
    const silver = surface('silver', '#8b93a1', 0.22, 0.95)

    const merge = (name: string, material: StandardMaterial, parts: Mesh[], pickable = false) => {
      const mesh = Mesh.MergeMeshes(parts, true, true, undefined, false, false)!
      mesh.name = 'hero-' + name
      mesh.material = material
      mesh.parent = this.root
      mesh.isPickable = pickable
      this.meshes.push(mesh)
      return mesh
    }
    const box = (size: Vec3, at: Vec3) => { const m = MeshBuilder.CreateBox('b', { width: size[0], height: size[1], depth: size[2] }, scene); m.position.copyFromFloats(...at); return m }
    const ball = (diameter: number, at: Vec3, segments = 10) => { const m = MeshBuilder.CreateSphere('s', { diameter, segments }, scene); m.position.copyFromFloats(...at); return m }
    const tube = (path: Vec3[], radius: number, tessellation = 10) => MeshBuilder.CreateTube('t', { path: path.map(p => new Vector3(...p)), radius, tessellation, cap: Mesh.CAP_ALL }, scene)
    const cyl = (diameter: number, height: number, at: Vec3, top = diameter) => { const m = MeshBuilder.CreateCylinder('c', { diameterBottom: diameter, diameterTop: top, height, tessellation: 18 }, scene); m.position.copyFromFloats(...at); return m }

    // ---- The playhouse ----
    const { z, base, width, height } = HERO_THEATRE
    const top = base + height, side = width / 2
    const arch: Vec3[] = []
    for (let i = 0; i <= 24; i++) { const a = Math.PI * (1 - i / 24); arch.push([Math.cos(a) * (side + 0.05), top - 0.28 + Math.sin(a) * 0.4, z]) }
    const frame: Mesh[] = [tube(arch, 0.055), tube(arch.map(([x, y]) => [x * 1.09, y + 0.05, z + 0.03] as Vec3), 0.03)]
    for (const s of [-1, 1]) {
      frame.push(cyl(0.12, height - 0.24, [s * (side + 0.05), base + (height - 0.28) / 2, z]))
      for (const y of [base + 0.03, top - 0.3]) frame.push(cyl(0.2, 0.07, [s * (side + 0.05), y, z]))
      frame.push(ball(0.1, [s * (side + 0.05), top - 0.23, z]))
    }
    frame.push(box([width + 0.42, 0.05, 0.1], [0, base - 0.02, z - 0.02]), cyl(0.26, 0.05, [0, top + 0.13, z]))
    frame.at(-1)!.rotation.x = Math.PI / 2
    merge('frame', this.gold, frame)
    merge('house', lacquer, [box([width + 0.34, base - 0.06, 0.5], [0, (base - 0.06) / 2, z + 0.27]), box([width + 0.3, 0.04, 0.5], [0, base - 0.04, z + 0.25])])
    const lamps: Mesh[] = []
    for (let i = 1; i < 24; i += 1) lamps.push(ball(0.032, [arch[i]![0], arch[i]![1], z - 0.06], 6))
    for (let i = 0; i < 11; i++) lamps.push(ball(0.04, [-side + 0.1 + i * (width - 0.2) / 10, base + 0.02, z - 0.08], 6))
    const bulb = surface('bulb', '#ffd68a', 1)
    bulb.disableLighting = true
    merge('lamps', bulb, lamps)

    this.backdrop = this.texture('hero-backdrop', 512, 320, () => {})
    const sky = MeshBuilder.CreatePlane('hero-backdrop', { width: width + 0.05, height: height - 0.12 }, scene)
    sky.position.copyFromFloats(0, base + height / 2 - 0.12, z + 0.42)
    sky.parent = this.root
    sky.material = this.glowing('backdrop', this.backdrop)
    this.meshes.push(sky)

    // Curtains drawn to the sides, and a swag across the top.
    const folds = (from: number, to: number, y0: number, y1: number, depth: number, waves: number) => {
      const upper: Vector3[] = [], lower: Vector3[] = []
      for (let i = 0; i <= 40; i++) {
        const t = i / 40, x = from + (to - from) * t, wave = Math.cos(t * Math.PI * 2 * waves) * 0.035
        upper.push(new Vector3(x, y1, depth + wave)); lower.push(new Vector3(x, y0, depth + wave * 1.5))
      }
      return MeshBuilder.CreateRibbon('r', { pathArray: [lower, upper], sideOrientation: Mesh.DOUBLESIDE }, scene)
    }
    for (const s of [-1, 1]) {
      // Built from its own outer edge, so opening is one scale.
      const curtain = merge('curtain' + s, velvet, [folds(0, -s * side, base, top - 0.24, 0, 6)])
      curtain.position.copyFromFloats(s * side, 0, z + 0.1)
      this.curtains.push(curtain)
    }
    const crown: Vector3[] = [], hem: Vector3[] = []
    for (let i = 0; i <= 80; i++) {
      const t = i / 80, x = side * (2 * t - 1), wave = Math.cos(t * Math.PI * 18) * 0.03
      crown.push(new Vector3(x, top - 0.28 + 0.39 * Math.sqrt(1 - (x / (side + 0.05)) ** 2), z + 0.05 + wave))
      hem.push(new Vector3(x, top - 0.3 - Math.abs(Math.sin(t * Math.PI * 5)) * 0.12, z + 0.04 + wave * 1.4))
    }
    merge('valance', velvet, [MeshBuilder.CreateRibbon('r', { pathArray: [hem, crown], sideOrientation: Mesh.DOUBLESIDE }, scene)])
    merge('fringe', this.gold, [tube(hem.map(p => [p.x, p.y, p.z - 0.012] as Vec3), 0.011, 6)])

    // ---- The runway ----
    const runwayTexture = this.texture('hero-runway', 256, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, '#0b0a1c'); g.addColorStop(1, '#1b1c44')
      c.fillStyle = g; c.fillRect(0, 0, w, h)
      for (let lane = 0; lane < 3; lane++) { c.fillStyle = lane % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.015)'; c.fillRect(lane * w / 3, 0, w / 3, h) }
      c.fillStyle = 'rgba(242,192,99,0.75)'
      for (const x of [w / 3, w * 2 / 3]) c.fillRect(x - 1, 0, 2, h)
    })
    const { near, far, laneWidth } = HERO_RUNWAY
    const start = near[2] - 0.12, rise = (far[1] - near[1]) / (far[2] - near[2]), w = laneWidth * 3
    const edge = (x: number, zed: number): Vec3 => [x, near[1] + (zed - near[2]) * rise, zed]
    const runway = MeshBuilder.CreateRibbon('hero-runway', { pathArray: [[...[edge(-w / 2, start), edge(-w / 2, far[2])]].map(p => new Vector3(...p)), [edge(w / 2, start), edge(w / 2, far[2])].map(p => new Vector3(...p))], sideOrientation: Mesh.DOUBLESIDE, invertUV: true }, scene)
    runway.parent = this.root
    runway.material = this.glowing('runway', runwayTexture)
    this.meshes.push(runway)
    const rails: Mesh[] = []
    for (const s of [-1, 1]) rails.push(tube([edge(s * (w / 2 + 0.02), start), edge(s * (w / 2 + 0.02), far[2])], 0.022))
    rails.push(tube([edge(-w / 2, start), edge(w / 2, start)], 0.016))
    merge('rails', this.gold, rails)
    merge('trestle', lacquer, [1.1, 2.1, 3].flatMap(zed => [-1, 1].map(s => box([0.05, edge(0, zed)[1] - 0.03, 0.05], [s * w * 0.36, (edge(0, zed)[1] - 0.03) / 2, zed]))))

    const tilt = -Math.atan(rise)
    const light = (hex: string, strength: number) => { const m = new StandardMaterial('hero-light', scene); m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.emissiveColor = Color3.FromHexString(hex).scale(strength); m.disableLighting = true; return m }
    const halo = this.texture('hero-halo', 128, 128, (c, wide) => {
      const g = c.createRadialGradient(wide / 2, wide / 2, 2, wide / 2, wide / 2, wide / 2)
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)')
      c.clearRect(0, 0, wide, wide); c.fillStyle = g; c.fillRect(0, 0, wide, wide)
    })
    halo.hasAlpha = true
    // Lamplight on the wall around the playhouse.
    const wash = MeshBuilder.CreatePlane('hero-wash', { width: 5.6, height: 4.4 }, scene)
    wash.position.copyFromFloats(0, 1.9, HERO_BOARD.at[2] + 0.2)
    wash.parent = this.root
    const washMaterial = light('#a8501c', 0.75)
    washMaterial.opacityTexture = halo
    wash.material = washMaterial
    this.meshes.push(wash)
    for (let lane = 0; lane < 3; lane++) {
      const pad = MeshBuilder.CreateTorus('hero-pad', { diameter: 0.21, thickness: 0.03, tessellation: 28 }, scene)
      const at = runwayPoint(lane, 0)
      pad.position.copyFromFloats(at[0], at[1] + 0.02, at[2])
      pad.rotation.x = tilt
      pad.parent = this.root
      const material = light('#ffffff', 0.5)
      pad.material = material
      this.padMaterials.push(material)
      this.pads.push(pad)
      const glow = MeshBuilder.CreatePlane('hero-glow', { size: 0.5 }, scene)
      glow.position.copyFromFloats(at[0], at[1] + 0.05, at[2])
      glow.billboardMode = Mesh.BILLBOARDMODE_ALL
      glow.parent = this.root
      const glowMaterial = light('#ffffff', 1)
      glowMaterial.opacityTexture = halo
      glowMaterial.alphaMode = 1
      glow.material = glowMaterial
      glow.setEnabled(false)
      this.glows.push(glow)
      this.meshes.push(pad, glow)
    }
    /** The shared soup spoon: handle up, its hollow toward the player. */
    const spoonMesh = (name: string, detail = 1) => {
      const shape = spoonShape('whole', detail)
      const data = new VertexData()
      // The shape is written for a right-handed space; this one is left-handed.
      data.positions = shape.positions.map((value, i) => i % 3 === 2 ? -value : value)
      data.indices = shape.indices
      data.uvs = shape.uvs
      data.normals = []
      VertexData.ComputeNormals(data.positions, data.indices, data.normals)
      const mesh = new Mesh(name, scene)
      data.applyToMesh(mesh)
      return mesh
    }
    const instanced = (source: Mesh, count: number) => {
      source.parent = this.root
      source.isPickable = false
      source.isVisible = false
      this.meshes.push(source)
      return Array.from({ length: count }, (_, i) => {
        const copy = source.createInstance(source.name + i)
        copy.parent = this.root
        copy.isPickable = false
        copy.setEnabled(false)
        return copy
      })
    }
    for (let kind = 0; kind < 4; kind++) {
      const gem = MeshBuilder.CreatePolyhedron('hero-gem' + kind, { type: 1, sizeX: 0.075, sizeY: 0.038, sizeZ: 0.06 }, scene)
      gem.material = surface('gem' + kind, '#ffffff', 0.6, 0.35)
      this.notes.push(instanced(gem, POOL))
      // The same colours on a spoon, lying bowl first; wider than any real one.
      const spoon = spoonMesh('hero-spoon-note' + kind, 0.55)
      spoon.bakeTransformIntoVertices(Matrix.Scaling(0.52, 0.21, 0.36).multiply(Matrix.RotationX(Math.PI / 2 - 0.25)))
      // Less shine than a gem: from above, a mirror finish would wash the lane's colour out.
      spoon.material = surface('spoon-note' + kind, '#ffffff', 0.3, 0.1)
      this.spoonNotes.push(instanced(spoon, POOL))
    }
    const beatBar = box([w - 0.02, 0.004, 0.012], [0, 0, 0])
    beatBar.name = 'hero-beat'
    beatBar.material = light('#f2c063', 0.5)
    this.bars.push(...instanced(beatBar, BARS))
    const rollBar = box([0.06, 0.008, 1], [0, 0, 0])
    rollBar.name = 'hero-roll'
    rollBar.material = light('#fff0c8', 0.8)
    this.rolls.push(...instanced(rollBar, 5))

    // ---- The instruments ----
    const bars = TRIANGLE_BARS.map(([a, b], lane) => lane === 1
      ? tube([a, [b[0] - 0.07, b[1], 0]], 0.0125, 14)
      : tube([a, b], 0.0125, 14))
    const corners = [TRIANGLE_BARS[0]![0], TRIANGLE_BARS[1]![0], TRIANGLE_BARS[1]![1]].map(p => ball(0.025, p, 8))
    const triangle = merge('triangle', chrome, [...bars, ...corners], true)
    triangle.position.copyFromFloats(...TRIANGLE_AT)
    const [bw, bh, bd] = COWBELL_SIZE
    const bell = MeshBuilder.CreateCylinder('c', { diameterTop: bh * 0.82, diameterBottom: bh * 1.28, height: bw, tessellation: 4, subdivisions: 1 }, scene)
    bell.rotation.y = Math.PI / 4
    bell.bakeCurrentTransformIntoVertices()
    bell.rotation.z = Math.PI / 2
    bell.scaling.y = 1
    const cowbell = merge('cowbell', this.gold, [bell, tube([[bw / 2, -bh * 0.45, bd * 0.45], [bw / 2, bh * 0.45, bd * 0.45], [bw / 2, bh * 0.45, -bd * 0.45], [bw / 2, -bh * 0.45, -bd * 0.45], [bw / 2, -bh * 0.45, bd * 0.45]], 0.008)], true)
    cowbell.position.copyFromFloats(...COWBELL_AT)
    // A brass knee on its shin, and an open brass hand a short swing above it, palm down.
    const [, ky, kz] = SPOON_KNEE.at, [px, py, pz] = SPOON_PALM.at
    const palm = ball(SPOON_PALM.radius * 2, SPOON_PALM.at, 16)
    palm.scaling.y = SPOON_PALM.thick / (SPOON_PALM.radius * 2)
    const spoons = merge('spoons', surface('brass', '#a9772c', 0.24, 0.7), [
      ball(SPOON_KNEE.radius * 2, SPOON_KNEE.at, 18),
      tube([[0, ky, kz], [0, ky - 0.03, kz + 0.1], [0, ky - 0.1, kz + 0.2]], 0.062, 16), ball(0.124, [0, ky - 0.1, kz + 0.2], 12),
      tube([[0, ky - 0.03, kz], [0, ky - 0.16, kz + 0.012], [0, ky - 0.3, kz + 0.02]], 0.05, 16),
      palm,
      ...SPOON_FINGERS.flatMap(([a, b]) => [tube([a, b], 0.0135, 12), ball(0.029, b, 10), ball(0.031, a, 8)]),
      // The thumb to one side, the wrist to the other, and an arm down to its foot, all out of the way of a swing.
      tube([[px + 0.05, py, pz - 0.01], [px + 0.1, py + 0.012, pz + 0.035], [px + 0.115, py + 0.01, pz + 0.085]], 0.0145, 10), ball(0.03, [px + 0.115, py + 0.01, pz + 0.085], 10),
      tube([[px - 0.045, py, pz - 0.01], [px - 0.13, py + 0.008, pz], [px - 0.22, py - 0.02, pz + 0.02], [px - 0.26, py - 0.12, pz + 0.05]], 0.029, 14),
    ], true)
    spoons.position.copyFromFloats(...SPOONS_AT)
    this.struck = { triangle, cowbell, spoons }
    // Each bar, and each part of the bell, wears its lane's colour, and lights with it.
    this.bands = { triangle: [], cowbell: [], spoons: [] }
    TRIANGLE_BARS.forEach(([a, b], lane) => {
      const at = (t: number) => a.map((value, i) => value + (b[i]! - value) * t) as Vec3
      const sleeve = merge('sleeve' + lane, this.padMaterials[lane]!, [tube([at(0.36), at(0.64)], 0.0175, 12)])
      sleeve.position.copyFromFloats(...TRIANGLE_AT)
      this.bands.triangle.push(sleeve)
    })
    for (const lane of [0, 1, 2]) {
      const band = merge('band' + lane, this.padMaterials[lane]!, [box([0.035, 0.012, bd * 0.9], [(lane - 1) * bw * 0.31, bh * (0.4 + lane * 0.082), 0])])
      band.position.copyFromFloats(...COWBELL_AT)
      this.bands.cowbell.push(band)
    }
    const ring = (diameter: number, thickness: number, at: Vec3) => { const m = MeshBuilder.CreateTorus('o', { diameter, thickness, tessellation: 22 }, scene); m.position.copyFromFloats(...at); return m }
    // Targets: one laid over the kneecap, one worn round the hand.
    const round = (r: number, level: number) => 2 * Math.sqrt(r * r - level * level)
    const kneeRings = [[0.045, 0.014], [0.076, 0.012]].map(([level, thick]) => ring(round(SPOON_KNEE.radius, level!), thick!, [0, ky + level!, kz]))
    const palmRings = [ring(SPOON_PALM.radius * 2, 0.013, SPOON_PALM.at), ring(0.07, 0.011, [px, py + SPOON_PALM.thick / 2 - 0.004, pz]), ring(0.07, 0.011, [px, py - SPOON_PALM.thick / 2 + 0.004, pz])]
    const between = ([a, b]: readonly [Vec3, Vec3], t: number) => a.map((value, i) => value + (b[i]! - value) * t) as Vec3
    for (const [lane, parts] of [kneeRings, SPOON_FINGERS.map(finger => tube([between(finger, 0.42), between(finger, 0.8)], 0.0175, 12)), palmRings].entries()) {
      const band = merge('spoon-band' + lane, this.padMaterials[lane]!, parts)
      band.position.copyFromFloats(...SPOONS_AT)
      this.bands.spoons.push(band)
    }
    // A pair for each hand, bowls at the tip and handles back toward the grip.
    const hold = (side: Side) => {
      const pair = merge('spoons-' + side, silver, [-1, 1].map(s => {
        const spoon = spoonMesh('h')
        const size = 0.2
        // Bowl to the origin, handle along -z, back to back.
        spoon.bakeTransformIntoVertices(Matrix.Translation(0, -(SPOON.tip + SPOON.shoulder) / 2, 0).multiply(Matrix.Scaling(size, size, size * (s > 0 ? 1 : -1))).multiply(Matrix.RotationX(-Math.PI / 2 + s * 0.045)).multiply(Matrix.Translation(0, s * 0.007, 0)))
        if (s < 0) spoon.flipFaces(false)
        return spoon
      }))
      pair.rotationQuaternion = Quaternion.Identity()
      pair.setEnabled(false)
      return pair
    }
    this.inHand = { left: hold('left'), right: hold('right') }
    const [, ty, tz] = TRIANGLE_AT
    this.stands = {
      triangle: merge('triangle-stand', this.gold, [
        cyl(0.018, ty + 0.27, [-0.44, (ty + 0.27) / 2, tz + 0.12]), cyl(0.28, 0.025, [-0.44, 0.013, tz + 0.12]),
        tube([[-0.44, ty + 0.26, tz + 0.12], [-0.38, ty + 0.3, tz + 0.09], [0, ty + 0.3, tz]], 0.007), tube([[0, ty + 0.3, tz], [0, ty + 0.23, tz]], 0.003, 5),
      ]),
      cowbell: merge('cowbell-stand', this.gold, [
        cyl(0.03, COWBELL_AT[1] - 0.1, [0, (COWBELL_AT[1] - 0.1) / 2, COWBELL_AT[2]]), cyl(0.34, 0.025, [0, 0.013, COWBELL_AT[2]]),
      ]),
      spoons: merge('spoons-stand', this.gold, [
        ...[[0, ky - 0.3, kz + 0.02], [px - 0.26, py - 0.12, pz + 0.05]].flatMap(([x, y, dz]) => {
          const foot = SPOONS_AT[1] + y!, deep = SPOONS_AT[2] + dz!
          return [cyl(0.028, foot, [x!, foot / 2, deep]), cyl(0.11, 0.025, [x!, foot, deep], 0.12), cyl(0.24, 0.025, [x!, 0.013, deep])]
        }),
        tube([[0, 0.24, SPOONS_AT[2] + kz + 0.02], [px - 0.26, 0.24, SPOONS_AT[2] + pz + 0.05]], 0.009, 8),
      ]),
    }

    // ---- The soloist, a hand puppet with a career ----
    this.soloist = new TransformNode('hero-soloist', scene)
    this.soloist.parent = this.root
    this.soloist.position.copyFromFloats(0, base, z + 0.26)
    const figure = (name: string, material: StandardMaterial, parts: Mesh[], parent: TransformNode) => { const m = merge(name, material, parts); m.parent = parent; return m }
    figure('soloist-coat', lacquer, [cyl(0.2, 0.26, [0, 0.29, 0], 0.15), cyl(0.06, 0.18, [-0.05, 0.09, 0]), cyl(0.06, 0.18, [0.05, 0.09, 0])], this.soloist)
    figure('soloist-skin', cream, [ball(0.19, [0, 0.54, 0], 14), box([0.07, 0.15, 0.02], [0, 0.31, -0.085])], this.soloist)
    figure('soloist-trim', this.gold, [ball(0.03, [-0.04, 0.565, -0.088]), ball(0.03, [0.04, 0.565, -0.088]), tube([[-0.075, 0.53, -0.085], [-0.03, 0.505, -0.1], [0, 0.515, -0.1], [0.03, 0.505, -0.1], [0.075, 0.53, -0.085]], 0.009, 6), cyl(0.125, 0.02, [0, 0.67, 0])], this.soloist)
    const hat = figure('soloist-hat', lacquer, [cyl(0.19, 0.02, [0, 0.655, 0]), cyl(0.12, 0.13, [0, 0.72, 0])], this.soloist)
    // For spoons, a chef's hat with ambitions.
    const puff: Mesh[] = [cyl(0.128, 0.09, [0, 0.67, 0], 0.136)]
    for (let i = 0; i < 9; i++) { const a = i * Math.PI * 2 / 9; puff.push(ball(0.082, [Math.cos(a) * 0.062, 0.75 + (i % 3) * 0.006, Math.sin(a) * 0.062], 8)) }
    puff.push(ball(0.13, [0, 0.77, 0], 10))
    const toque = figure('soloist-toque', cream, puff, this.soloist)
    const prop = figure('soloist-prop', chrome, [tube([[-0.2, 0.42, -0.1], [-0.27, 0.27, -0.1], [-0.12, 0.27, -0.1], [-0.2, 0.42, -0.1]], 0.007, 6)], this.soloist)
    figure('soloist-left', lacquer, [tube([[-0.08, 0.39, 0], [-0.15, 0.36, -0.06], [-0.2, 0.43, -0.1]], 0.022, 8)], this.soloist)
    this.arm = new TransformNode('hero-soloist-arm', scene)
    this.arm.parent = this.soloist
    this.arm.position.copyFromFloats(0.08, 0.39, 0)
    figure('soloist-right', lacquer, [tube([[0, 0, 0], [0.05, 0.06, -0.08], [0, 0.1, -0.15]], 0.022, 8)], this.arm)
    const beater = figure('soloist-beater', chrome, [tube([[0, 0.1, -0.15], [-0.13, 0.12, -0.17]], 0.006, 6)], this.arm)
    const cutlery = figure('soloist-spoons', silver, [-1, 1].map(s => { const m = spoonMesh('s', 0.5); m.scaling.setAll(0.2); m.rotation.copyFromFloats(0, s > 0 ? 0 : Math.PI, Math.PI / 2 + s * 0.12); m.position.copyFromFloats(-0.07, 0.11 + s * 0.012, -0.17); return m }), this.arm)
    this.soloistWears.spoons.push(toque, cutlery)
    this.soloistWears.others.push(hat, prop, beater)

    // An audience along both sides of the runway: the backs of many small heads.
    const heads: Mesh[] = []
    for (const s of [-1, 1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 7; i++) {
      const x = s * (w / 2 + 0.18 + row * 0.2 + (i % 2) * 0.06), zed = 1.75 + i * 0.24 + row * 0.07
      const y = edge(0, zed)[1] - 0.16 + row * 0.05 + ((i * 7 + row * 3) % 5) * 0.012
      const shoulders = ball(0.2, [x, y - 0.1, zed], 6)
      shoulders.scaling.y = 0.6
      heads.push(ball(0.105, [x, y, zed], 6), shoulders)
      if ((i * 5 + row * 7 + s) % 3 === 0) heads.push(tube([[x + 0.08, y - 0.08, zed], [x + 0.12, y + 0.02, zed - 0.02], [x + 0.09, y + 0.13, zed]], 0.016, 5))
    }
    // The pit they stand in, stepped like a parterre.
    merge('pit', lacquer, [-1, 1].flatMap(s => [0, 1, 2].map(i => { const h = 0.6 + i * 0.045; return box([0.66, h, 0.62], [s * (w / 2 + 0.42), h / 2, 1.9 + i * 0.62]) })))
    merge('pit-rail', this.gold, [-1, 1].map(s => tube([[s * (w / 2 + 0.75), 0.74, 1.6], [s * (w / 2 + 0.75), 0.84, 3.42]], 0.016)))
    this.crowd = merge('crowd', surface('crowd', '#0a0710', 0.4), heads)

    // ---- The score board and the desk ----
    this.boardTexture = this.texture('hero-board', 960, 200, () => {})
    const board = MeshBuilder.CreatePlane('hero-board', { width: HERO_BOARD.width, height: HERO_BOARD.height }, scene)
    board.position.copyFromFloats(...HERO_BOARD.at)
    board.parent = this.root
    board.material = this.glowing('board', this.boardTexture)
    const desk = HERO_DESK
    this.deskTexture = this.texture('hero-desk', desk.pixels[0], desk.pixels[1], () => {})
    this.deskMesh = MeshBuilder.CreatePlane('hero-desk', { width: desk.width, height: desk.height }, scene)
    this.deskMesh.position.copyFromFloats(...desk.at)
    this.deskMesh.rotation.copyFromFloats(desk.tilt, desk.turn, 0)
    this.deskMesh.parent = this.root
    this.deskMesh.material = this.glowing('desk', this.deskTexture)
    this.easelTexture = this.texture('hero-easel', HERO_EASEL.pixels[0], HERO_EASEL.pixels[1], () => {})
    this.easel = MeshBuilder.CreatePlane('hero-easel', { width: HERO_EASEL.width, height: HERO_EASEL.height }, scene)
    this.easel.position.copyFromFloats(...HERO_EASEL.at)
    this.easel.rotation.y = Math.atan2(HERO_EASEL.at[0], HERO_EASEL.at[2])
    this.easel.parent = this.root
    this.easel.material = this.glowing('easel', this.easelTexture)
    this.easel.setEnabled(false)
    this.meshes.push(board, this.deskMesh, this.easel)
    merge('desk-post', this.gold, [cyl(0.05, desk.at[1] - 0.06, [desk.at[0] + 0.06, (desk.at[1] - 0.06) / 2, desk.at[2] + 0.1]), cyl(0.34, 0.03, [desk.at[0] + 0.06, 0.015, desk.at[2] + 0.1])])

    this.sparks = new ParticleSystem('hero-sparks', SPARKS, scene)
    this.sparks.particleTexture = halo.clone()
    this.sparks.emitter = Vector3.Zero()
    this.sparks.minEmitBox = this.sparks.maxEmitBox = Vector3.Zero()
    this.sparks.minSize = 0.012; this.sparks.maxSize = 0.045
    this.sparks.minLifeTime = 0.25; this.sparks.maxLifeTime = 0.7
    this.sparks.minEmitPower = 0.6; this.sparks.maxEmitPower = 2
    this.sparks.direction1 = new Vector3(-1, 1.6, -1); this.sparks.direction2 = new Vector3(1, 2.4, 1)
    this.sparks.gravity = new Vector3(0, -4, 0)
    this.sparks.blendMode = ParticleSystem.BLENDMODE_ADD
    this.sparks.emitRate = 0
    this.sparks.manualEmitCount = 0
    this.sparks.start()

    for (const mesh of this.meshes) {
      mesh.checkCollisions = false
      if (!this.ours(mesh)) mesh.isPickable = false
    }
    this.dress()
    this.drawDesk()
    this.drawBoard()
    canvas.dataset.hero = 'ready'
  }

  private get night(): HeroNight {
    return this.built ??= new HeroNight(this.scene, this.root, {
      context: () => this.hooks.context(), haptic: (side, strength) => this.hooks.haptic(side, strength), hands: () => this.hooks.hands(), desk: this.deskMesh, picture: name => this.hooks.picture(name),
      heard: () => this.saved.heard,
      remember: scene => { if (!this.saved.heard.includes(scene)) { this.saved.heard.push(scene); this.save() } },
      finished: (result, review) => {
        const [quote] = review
        const { ending, score } = result, left = ending === 'curtain'
        if (!this.saved.endings.includes(ending)) this.saved.endings.push(ending)
        this.save()
        this.paper = { stars: result.stars, review }
        const key = this.bestKey()
        if (!left && score > (this.saved.best[key] ?? 0)) { this.saved.best[key] = score; this.save() }
        this.say(ENDING_NAMES[ending] + ' · ' + (left ? quote : '★'.repeat(result.stars) + '☆'.repeat(5 - result.stars) + ` · ending ${this.saved.endings.length} of ${ENDINGS.length}`), 12)
        this.canvas.dataset.hero = 'done:' + result.stars
        this.deskKey = ''
      },
    })
  }

  // ---- Materials and pictures ----
  private texture(name: string, width: number, height: number, draw: (c: Ctx, w: number, h: number) => void) {
    const texture = new DynamicTexture(name, { width, height }, this.scene, true)
    draw(texture.getContext() as Ctx, width, height)
    texture.update(true)
    this.textures.push(texture)
    return texture
  }
  /** A lamplit room to reflect: a bright ceiling, a dark horizon, a warm floor. */
  private shine(level: number, made: Map<number, DynamicTexture>) {
    const shine = this.texture('hero-shine', 128, 128, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h)
      for (const [at, color] of [[0, '#fff8e6'], [0.3, '#c9b78f'], [0.48, '#4c3a24'], [0.55, '#0e0a08'], [0.72, '#6b4a26'], [1, '#d9a860']] as const) g.addColorStop(at, color)
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      c.fillStyle = 'rgba(255,255,255,0.9)'
      c.beginPath(); c.ellipse(w * 0.36, h * 0.2, w * 0.13, h * 0.06, -0.4, 0, Math.PI * 2); c.fill()
    })
    shine.coordinatesMode = Texture.SPHERICAL_MODE
    shine.level = level
    made.set(level, shine)
    return shine
  }
  private glowing(name: string, texture: DynamicTexture) {
    const m = new StandardMaterial('hero-' + name, this.scene)
    m.emissiveTexture = texture
    m.diffuseColor = Color3.Black()
    m.specularColor = Color3.Black()
    m.disableLighting = true
    m.backFaceCulling = false
    return m
  }
  /** Sets the house for the chosen instrument and song. */
  private dress() {
    const { instrument, song, level } = this.saved
    const playing = this.chart?.lanes ?? (level === 'easy' ? [1] : level === 'medium' ? [0, 2] : [0, 1, 2])
    const spoons = instrument === 'spoons'
    for (const kind of HERO_KINDS) {
      this.struck[kind].setEnabled(instrument === kind)
      this.stands[kind].setEnabled(instrument === kind)
      // On Easy the spoons still bounce from knee to palm, so all of it stays lit.
      this.bands[kind].forEach((band, lane) => band.setEnabled(instrument === kind && (playing.includes(lane) || (spoons && playing.length === 1))))
    }
    for (const mesh of this.soloistWears.spoons) mesh.setEnabled(spoons)
    for (const mesh of this.soloistWears.others) mesh.setEnabled(!spoons)
    if (!spoons) for (const pair of Object.values(this.inHand)) pair.setEnabled(false)
    const lanes = HERO_INSTRUMENTS[instrument].lanes
    lanes.forEach((lane, i) => {
      const color = Color3.FromHexString(lane.color)
      this.laneColors[i] = color
      this.pads[i]!.setEnabled(playing.includes(i))
      ;(this.glows[i]!.material as StandardMaterial).emissiveColor = color
      this.paintNotes(i, color, color)
    })
    this.paintNotes(3, Color3.FromHexString('#d99a2b'), Color3.FromHexString('#ffb52e'))
    const [inner, outer] = PALETTES[song] ?? PALETTES.recording!
    const c = this.backdrop.getContext() as Ctx
    const W = 512, H = 320
    c.fillStyle = outer; c.fillRect(0, 0, W, H)
    c.save(); c.translate(W / 2, H * 0.56)
    for (let i = 0; i < 28; i++) {
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, W, i * Math.PI / 14, (i + 0.5) * Math.PI / 14); c.closePath()
      const g = c.createRadialGradient(0, 0, 10, 0, 0, W * 0.6)
      g.addColorStop(0, '#fff2c8'); g.addColorStop(0.25, inner); g.addColorStop(1, outer)
      c.fillStyle = g; c.fill()
    }
    c.restore()
    if (song === 'spoonlight-sonata') {
      // Moonlight tonight, over a darker sky.
      c.fillStyle = 'rgba(6,10,34,0.62)'; c.fillRect(0, 0, W, H)
      const glow = c.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.42, 210)
      glow.addColorStop(0, 'rgba(150,180,255,0.75)'); glow.addColorStop(1, 'rgba(110,150,255,0)')
      c.fillStyle = glow; c.fillRect(0, 0, W, H)
      const moon = c.createRadialGradient(W / 2 - 30, H * 0.36, 10, W / 2, H * 0.42, 100)
      moon.addColorStop(0, '#f6f8ff'); moon.addColorStop(1, '#a9b8dc')
      c.fillStyle = moon; c.beginPath(); c.arc(W / 2, H * 0.42, 96, 0, Math.PI * 2); c.fill()
      c.fillStyle = 'rgba(120,136,176,0.4)'
      for (const [x, y, r] of [[-34, -22, 20], [22, -40, 13], [30, 18, 25], [-22, 34, 15], [-58, 14, 10]] as const) { c.beginPath(); c.ellipse(W / 2 + x, H * 0.42 + y, r, r * 0.8, 0.3, 0, Math.PI * 2); c.fill() }
    }
    this.backdrop.update(true)
  }

  private paintNotes(kind: number, body: Color3, glow: Color3) {
    const gem = this.notes[kind]![0]!.sourceMesh.material as StandardMaterial
    gem.diffuseColor = body; gem.emissiveColor = glow.scale(0.62)
    const spoon = this.spoonNotes[kind]![0]!.sourceMesh.material as StandardMaterial
    spoon.diffuseColor = body.scale(0.8); spoon.emissiveColor = glow.scale(0.26)
  }

  private view(): DeskView {
    const track = this.hooks.track()
    const state = this.copyState === 'working' ? 'working' : !track && !this.copy ? 'none'
      : this.copy && (!track || track.id === this.copy.id) ? 'done' : this.copyFailed && this.copyFailed === track?.id ? 'failed' : 'ready'
    const { instrument, song, level, speed, nudge } = this.saved
    const { gentle, falls, build, room } = this.saved
    return { instrument, song, level, speed, nudge, playing: this.playing, gentle, falls, build, room, stopped: !!this.built?.stopped, songs: setlistFor(instrument), copy: { title: track?.title ?? this.copy?.title ?? '', state } }
  }
  private drawDesk() {
    const view = this.view()
    const key = JSON.stringify([view, this.playing && this.ready()])
    if (key === this.deskKey) return
    this.deskKey = key
    const c = this.deskTexture.getContext() as Ctx
    const [W, H] = HERO_DESK.pixels
    c.fillStyle = '#1a0a10'; c.fillRect(0, 0, W, H)
    c.strokeStyle = '#f2c063'; c.lineWidth = 5; c.strokeRect(4, 4, W - 8, H - 8)
    c.textAlign = 'center'; c.textBaseline = 'middle'
    for (const b of deskButtons(view)) {
      const go = b.go || (b.id === 'grandeur' && this.ready())
      c.globalAlpha = b.disabled ? 0.5 : 1
      c.fillStyle = go ? '#e9b04a' : b.active ? '#8f1c2e' : '#2c1a20'
      c.fillRect(b.x, b.y, b.w, b.h)
      c.strokeStyle = b.active || go ? '#ffe3a0' : '#6d4c2a'; c.lineWidth = b.active ? 4 : 2
      c.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2)
      c.fillStyle = go ? '#2b0d08' : '#fff3dc'
      c.font = `bold ${b.h > 75 ? 38 : b.w < 150 ? 19 : b.label.length > 24 ? 21 : 25}px ${b.h > 75 ? DISPLAY : 'sans-serif'}`
      c.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.w - 16)
      c.globalAlpha = 1
    }
    if (this.playing) {
      const night = !!this.built?.playing
      c.fillStyle = '#fff3dc'; c.font = `bold 34px ${DISPLAY}`
      c.fillText(view.stopped ? 'The act stopped' : night ? 'Strike, lean and duck' : HOW[this.saved.instrument], W / 2, 48, W - 40)
      c.font = '24px sans-serif'; c.fillStyle = '#e8cfa0'
      c.fillText(view.stopped ? 'Ring the triangle to go again' : night ? 'Both hands up: breathe' : 'Hand above your head: Grandeur', W / 2, 100, W - 40)
    }
    this.deskTexture.update(true)
  }
  private drawBoard() {
    const run = this.run
    const now = performance.now()
    const message = now < this.messageUntil ? this.message : ''
    const rest = run && !this.ending ? run.untilNext(this.time()) : 0
    const quiet = Number.isFinite(rest) && rest > 3.2 && this.time() > 1 ? Math.ceil(rest) : 0
    const key = JSON.stringify([run?.tally.score, run?.tally.combo, run?.multiplier, Math.round((run?.grandeur ?? 0) * 30), Math.round((run?.mood ?? 0) * 20), message, quiet, this.saved.song, this.saved.instrument, this.copy?.title])
    if (key === this.boardKey) return
    this.boardKey = key
    const c = this.boardTexture.getContext() as Ctx
    const W = 960, H = 200
    c.fillStyle = '#14070c'; c.fillRect(0, 0, W, H)
    c.strokeStyle = '#f2c063'; c.lineWidth = 6; c.strokeRect(4, 4, W - 8, H - 8)
    c.textBaseline = 'middle'
    const foil = (y: number, h: number) => { const g = c.createLinearGradient(0, y - h / 2, 0, y + h / 2); g.addColorStop(0, '#fff6d8'); g.addColorStop(0.45, '#f2c063'); g.addColorStop(0.55, '#a8691f'); g.addColorStop(1, '#ffe9ab'); return g }
    c.textAlign = 'center'
    if (!run) {
      const best = this.saved.best[this.bestKey()]
      c.fillStyle = foil(72, 80); c.font = `bold 76px ${DISPLAY}`
      c.fillText(message || HERO_INSTRUMENTS[this.saved.instrument].game, W / 2, 72, W - 60)
      c.fillStyle = '#fff3dc'; c.font = '34px sans-serif'
      const title = this.saved.song === NIGHT_SONG ? 'Nam Edition: gunfire, shellfire, a burning village' : heroSong(this.saved.song)?.title ?? this.copy?.title ?? 'Your own copy'
      c.fillText(title + (best ? ' · best ' + best.toLocaleString('en-US') : ''), W / 2, 146, W - 60)
      this.boardTexture.update(true)
      return
    }
    if (message || quiet) {
      c.fillStyle = foil(72, 80); c.font = `bold 72px ${DISPLAY}`
      c.fillText(message || 'Rest', W / 2, 72, W - 60)
    } else {
      c.textAlign = 'left'; c.fillStyle = foil(68, 80); c.font = `bold 78px ${DISPLAY}`
      c.fillText(run.tally.score.toLocaleString('en-US'), 34, 70, 480)
      c.textAlign = 'right'; c.fillStyle = '#fff3dc'; c.font = 'bold 46px sans-serif'
      c.fillText(run.multiplier + '×   ' + run.tally.combo + ' in a row', W - 34, 70, 420)
    }
    if (quiet && !message) { c.textAlign = 'center'; c.fillStyle = '#fff3dc'; c.font = 'bold 40px sans-serif'; c.fillText(String(quiet), W / 2, 146) }
    else {
      const meter = (x: number, w: number, value: number, color: string, name: string) => {
        c.fillStyle = '#000'; c.fillRect(x, 124, w, 26)
        c.fillStyle = color; c.fillRect(x + 3, 127, (w - 6) * Math.min(1, value), 20)
        c.strokeStyle = '#f2c063'; c.lineWidth = 2; c.strokeRect(x, 124, w, 26)
        c.textAlign = 'left'; c.fillStyle = '#e8cfa0'; c.font = '22px sans-serif'; c.fillText(name, x, 172)
      }
      meter(34, 420, run.grandeur, '#5fd4ff', run.unleashed ? 'GRANDEUR!' : this.ready() ? 'Raise a hand!' : 'Grandeur')
      meter(506, 420, run.mood, '#ff5f6e', 'The house')
    }
    this.boardTexture.update(true)
  }
  private drawEasel() {
    const { paper } = this
    const shown = this.saved.song === NIGHT_SONG && !this.playing
    const image = shown ? this.hooks.picture(paper ? `papers/stars-${paper.stars}` as NamPicture : 'title-tall') : null
    const key = !shown || (!paper && !image) ? '' : (paper ? 'paper' + paper.stars : 'bill') + !!image
    if (key === this.easelKey) return
    this.easelKey = key
    this.easel.setEnabled(key !== '')
    if (!key) return
    const c = this.easelTexture.getContext() as Ctx, [w, h] = HERO_EASEL.pixels
    if (paper) drawPaper(c, w, h, image, paper.stars, paper.review)
    else drawBill(c, w, h, image!)
    this.easelTexture.update(true)
  }
  private say(text: string, seconds = 2) { this.message = text; this.messageUntil = performance.now() + seconds * 1000 }

  // ---- What the Band Stage asks ----
  get playing() { return this.run !== null || !!this.built?.playing }
  /** Hero Night, which the page plays with keys of its own. */
  get nightOn() { return !!this.built?.playing }
  ours(mesh: AbstractMesh | null | undefined) { return mesh === this.deskMesh || (!!mesh && mesh === this.built?.target) || HERO_KINDS.some(kind => mesh === this.struck[kind]) }
  analyser(): AnalyserNode | null { return this.built?.analyser() ?? (this.run && this.synth ? this.synth.meter : null) }
  private ready() { return !!this.built?.ready || !!this.run && !this.run.unleashed && this.run.grandeur >= GRANDEUR_READY }
  private time() { return this.clock?.heard ?? 0 }
  private bestKey() { return this.saved.song + ':' + this.saved.instrument + ':' + this.saved.level }
  private local(world: Vector3): Vec3 { const v = Vector3.TransformCoordinates(world, this.toLocal); return [v.x, v.y, v.z] }

  press(info: PickingInfo, side: Side | null) {
    if (info.pickedMesh === this.deskMesh) {
      const uv = info.getTextureCoordinates()
      const id = uv && deskButtonAt(this.view(), uv.x, 1 - uv.y)
      if (id) { this.act(id); if (side) this.hooks.haptic(side, 0.2) }
      return
    }
    if (!info.pickedPoint) return
    if (this.built?.playing) { this.built.press(info.pickedPoint); if (side) this.hooks.haptic(side, 0.4); return }
    const at = this.local(info.pickedPoint)
    const { instrument } = this.saved
    this.strike(instrument === 'triangle' ? nearestBar(at) : instrument === 'cowbell' ? cowbellLane(at[0] - COWBELL_AT[0]) : nearestSpoonPart(at), 0.9)
    if (side) { this.heldTriggers.add(side); this.hooks.haptic(side, 0.4) }
  }
  /** A trigger let go: a rake held on it stops. */
  release(source: string) { this.heldTriggers.delete(source as Side) }

  /** Controller tips every frame: strike the instrument, or raise a hand for Grandeur. */
  touch(tips: { side: Side; position: Vector3; rotation?: Quaternion | null }[]) {
    if (this.built?.playing) { this.built.touch(tips); return }
    const now = performance.now()
    const eyes = this.scene.activeCamera?.globalPosition.y ?? 1.65
    let up = false
    const spoons = this.saved.instrument === 'spoons'
    if (spoons) for (const side of ['left', 'right'] as const) if (!tips.some(tip => tip.side === side)) this.inHand[side].setEnabled(false)
    for (const tip of tips) {
      const at = this.local(tip.position)
      const last = this.lastTip.get(tip.side)
      this.lastTip.set(tip.side, { local: at, at: now })
      if (tip.position.y > eyes + 0.1) up = true
      if (spoons) {
        // The bowls are ahead of the hand, so a turn of the wrist swings them.
        const bowl = this.bowlOf(at, tip.rotation)
        this.holdSpoons(tip.side, bowl, tip.rotation)
        for (const hit of this.swings[tip.side].move([bowl[0] - SPOONS_AT[0], bowl[1] - SPOONS_AT[1], bowl[2] - SPOONS_AT[2]], now / 1000)) this.spoonHit(tip.side, hit.lane, hit.speed, now)
        continue
      }
      if (!last || now - last.at > 100) continue
      const speed = Math.hypot(at[0] - last.local[0], at[1] - last.local[1], at[2] - last.local[2]) / Math.max(0.004, (now - last.at) / 1000)
      if (speed < 0.25) continue
      const lane = this.saved.instrument === 'triangle' ? triangleStrike(last.local, at) : cowbellStrike(last.local, at)
      if (lane === undefined) continue
      const velocity = Math.min(1, 0.45 + speed / 4)
      const key = tip.side + lane
      if (now - (this.lastHit.get(key) ?? 0) < 60) continue
      this.lastHit.set(key, now)
      this.strike(lane, velocity)
      this.hooks.haptic(tip.side, 0.3 + velocity * 0.5)
    }
    this.raised = up ? this.raised || now : 0
    if (this.raised && now - this.raised > 180 && this.ready()) this.unleash()
  }

  private bowlOf(at: Vec3, rotation?: Quaternion | null): Vec3 {
    if (!rotation) return at
    this.toLocalTurn.multiplyToRef(rotation, this.bowlTurn)
    const ahead = Vector3.Forward().scaleInPlace(SPOON_AHEAD).applyRotationQuaternionInPlace(this.bowlTurn)
    return [at[0] + ahead.x, at[1] + ahead.y, at[2] + ahead.z]
  }
  /** One clack of the pair: louder and with a firmer kick in the grip the faster it swings. */
  private spoonHit(side: Side, lane: number, speed: number, now: number) {
    const velocity = Math.min(1, 0.28 + speed * 0.3)
    if (lane === 1) {
      // A sweep strikes a finger note if one is there; every other finger is its rattle.
      const raking = now - (this.lastFinger.get(side) ?? -RAKE_MS) < RAKE_MS
      this.lastFinger.set(side, now)
      const strikes = this.run && !this.ending && !this.chart?.longRest ? this.run.awaits(1, this.time()) : !raking
      if (!strikes) { this.rattle(velocity); this.hooks.haptic(side, 0.2 + velocity * 0.2); return }
    }
    this.strike(lane, velocity)
    this.hooks.haptic(side, 0.25 + velocity * 0.6)
  }

  /** The pair rides on the controller while it is near the knee and the hand. */
  private holdSpoons(side: Side, at: Vec3, rotation?: Quaternion | null) {
    const pair = this.inHand[side]
    const near = Math.hypot(at[0] - SPOONS_AT[0], at[1] - SPOONS_AT[1], at[2] - SPOONS_AT[2]) < 0.95
    if (near !== pair.isEnabled(false)) pair.setEnabled(near)
    if (!near) return
    pair.position.copyFromFloats(...at)
    if (rotation) this.toLocalTurn.multiplyToRef(rotation, pair.rotationQuaternion!)
  }

  /** One more bounce along the fingers: it pays while a caught roll lasts, and is only a sound otherwise. */
  private rattle(velocity: number) {
    this.wake()
    this.synth!.rattle(velocity)
    this.armSwing = 1
    const { run, chart } = this
    if (!run || !chart || this.ending || !run.rattle(this.time())) return
    const lane = chart.notes[run.rollingNote(this.time())]?.lane ?? chart.lanes[0]!
    this.flash[lane] = 1
    this.burst([lane], 3)
  }

  private wake() {
    if (!this.synth) {
      const context = this.hooks.context()
      this.synth = new HeroSynth(context)
      this.synth.setLevels(0.75, 1, 0.65)
      this.clock = new StageClock(context, this.synth)
      this.preparing = this.synth.prepare()
    } else void this.hooks.context().resume()
  }
  private act(id: string) {
    this.wake()
    const [verb, value = ''] = id.split(':')
    if (verb === 'instrument') {
      const kind = HERO_KINDS.find(one => one === value) ?? 'triangle'
      // A new instrument brings a song that was written for it.
      if (kind !== this.saved.instrument && this.saved.song !== 'recording' && heroSong(this.saved.song)?.bestOn !== kind) this.saved.song = setlistFor(kind)[0]!.id
      this.saved.instrument = kind
    }
    else if (verb === 'song') {
      this.paper = null
      this.saved.song = value
      if (value === 'recording') void this.listen()
    } else if (verb === 'level') this.saved.level = value as HeroLevel
    else if (verb === 'speed') this.saved.speed = Number(value)
    else if (verb === 'nudge') this.saved.nudge = value === '0' ? 0 : Math.max(-400, Math.min(400, this.saved.nudge + Number(value)))
    else if (verb === 'gentle') this.saved.gentle = value === 'on'
    else if (verb === 'falls') this.saved.falls = value === 'on'
    else if (verb === 'build') this.saved.build = BUILDS.find(build => build === value) ?? 'builds'
    else if (verb === 'room') {
      this.saved.room = false
      if (value === 'on') void this.askForRoom()
    }
    else if (verb === 'start') { this.start(); return }
    else if (verb === 'stop') { this.stop(); return }
    else if (verb === 'grandeur') { this.unleash(); return }
    if (this.saved.song === NIGHT_SONG) this.night.prepare()
    this.save()
    this.dress()
    this.boardKey = ''
  }
  /** The browser asks the player for the microphone itself, and lets go of it again until Sully wants quiet. */
  private async askForRoom() {
    this.say('May Sully hear your room?', 20)
    const answer = await this.night.askForRoom()
    this.saved.room = answer === 'yes'
    this.say(answer === 'yes' ? 'Sully will hear your room' : answer === 'flat' ? 'Leave VR, allow the microphone, and come back' : 'No microphone. It plays without', 6)
    this.save()
    this.deskKey = this.boardKey = ''
  }
  private save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.saved)) } catch { /* storage is optional */ } }

  /**
   * Finds the beat in the track open in Music. The signed-in grant that plays
   * it there is read once more here; the sound stays in this page's memory and
   * is dropped when another track is read or the page closes.
   */
  private async listen() {
    const track = this.hooks.track()
    if (!track || this.copyState === 'working' || this.copy?.id === track.id) return
    this.copyState = 'working'
    this.copyFailed = ''
    this.copy = null
    this.saved.nudge = 0
    try {
      const response = await fetch(track.url, { credentials: 'include' })
      if (!response.ok) throw new Error('refused')
      const buffer = await this.hooks.context().decodeAudioData(await response.arrayBuffer())
      const mono = new Float32Array(buffer.length)
      for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const samples = buffer.getChannelData(channel)
        for (let i = 0; i < mono.length; i++) mono[i]! += samples[i]! / buffer.numberOfChannels
      }
      this.copy = { id: track.id, title: track.title, buffer, grid: await findBeats(mono, buffer.sampleRate) }
      this.say('Beat found', 2.5)
    } catch {
      this.copyFailed = track.id
      this.say('No beat found', 2.5)
    }
    this.copyState = 'idle'
    this.boardKey = ''
  }

  // ---- The show ----
  private start() {
    if (this.saved.song === NIGHT_SONG) {
      this.hooks.hush()
      this.hooks.pauseMusic()
      const { level, gentle, falls, build, room } = this.saved
      this.night.start(level, { gentle, falls, build, room })
      this.say('Setting the stage', 60)
      this.canvas.dataset.hero = 'playing:' + NIGHT_SONG
      return
    }
    const song = heroSong(this.saved.song) ?? null
    if (!song && !this.copy) { void this.listen(); return }
    this.hooks.hush()
    this.hooks.pauseMusic()
    let lead = 3
    if (song) {
      this.chart = chartForSong(song, this.saved.level, this.saved.speed, this.saved.instrument)
      this.barTimes = Array.from({ length: Math.ceil(song.beats / 2) }, (_, i) => beatTime(song.tempo, i * 2) / this.saved.speed)
      lead = Math.max(lead, 240 / song.tempo[0]!.bpm / this.saved.speed + 0.4)
    } else {
      this.chart = chartForBeats(this.copy!.grid, this.saved.level, { nudge: this.saved.nudge / 1000, instrument: this.saved.instrument })
      this.barTimes = this.copy!.grid.beats.filter((_, i) => i % 2 === 0)
    }
    this.run = new HeroRun(this.chart)
    this.strikes = 0
    this.ending = 0
    this.synth!.setHall(song?.hall ?? 'arena')
    this.clock!.start(song ? { kind: 'song', song, speed: this.saved.speed, light: true } : { kind: 'recording', buffer: this.copy!.buffer, from: 0, to: this.copy!.buffer.duration }, lead)
    this.synth!.crowd('applause', 0.7, 2)
    this.say(song?.title ?? this.copy!.title, 2.8)
    this.dress()
    this.canvas.dataset.hero = 'playing:' + this.saved.song
  }
  stop() {
    if (this.built?.playing) {
      // Leaving with the curtain down is an ending of its own.
      if (this.built.leave()) return
      this.built.stop()
      this.messageUntil = 0
      this.canvas.dataset.hero = 'ready'
      this.deskKey = this.boardKey = ''
    }
    if (!this.run) return
    this.clock?.stop()
    this.synth?.stopBed()
    this.run = null
    this.chart = null
    this.canvas.dataset.hero = 'ready'
    this.dress()
    this.boardKey = ''
  }
  private unleash() {
    if (this.built?.playing) { this.built.breathe(); return }
    if (!this.run?.unleash()) return
    this.synth?.crowd('cheer', 1, 4)
    this.burst([0, 1, 2], 14)
    this.say(UNLEASHED[this.saved.instrument], 1.6)
  }
  private strike(lane: number, velocity: number) {
    this.wake()
    const { run, chart } = this
    const only = chart?.lanes.length === 1 ? chart.lanes[0]! : lane
    this.armSwing = 1
    if (!run || !chart || this.ending) { this.synth!.strike(this.saved.instrument, lane, velocity); return }
    const played = chart.lanes.includes(only) ? only : chart.lanes.reduce((a, b) => Math.abs(b - only) < Math.abs(a - only) ? b : a)
    const outcome = run.strike(played, this.time())
    // With one lane in play any part counts, and sounds like the part it is.
    const sounding = this.saved.instrument !== 'spoons' ? played : lane === 1 ? soundingLane('spoons', chart.lanes, played, this.strikes) : lane
    if (outcome.kind === 'stray') {
      // A clack more than the part asks for, in the middle of a run: heard, and forgiven.
      if (outcome.ghost) { this.synth!.strike(this.saved.instrument, sounding, velocity * 0.6); return }
      this.synth!.strike(this.saved.instrument, sounding, velocity * 0.7, undefined, !outcome.duringRest)
      if (outcome.duringRest && this.time() > 0) { this.synth!.crowd('gasp', 1); this.say('The house gasps', 1.2) }
      return
    }
    if (outcome.kind === 'roll' && this.saved.instrument === 'spoons') this.synth!.rattle(velocity)
    else this.synth!.strike(this.saved.instrument, sounding, outcome.kind === 'roll' ? velocity * 0.8 : velocity)
    this.lastRattle = performance.now()
    this.flash[played] = 1
    if (outcome.kind === 'roll') { this.burst([played], 3); return }
    this.strikes++
    this.burst([played], outcome.judgement === 'perfect' ? 12 : 6)
    const combo = run.tally.combo
    if (combo === 25 || (combo > 0 && combo % 50 === 0)) { this.say(combo + ' ' + SOUNDS[this.saved.instrument], 1.4); this.synth!.crowd('cheer', 0.7, 2.4) }
    if (chart.longRest) { this.synth!.crowd('cheer', 1.2, 7); this.synth!.crowd('applause', 1.2, 8); this.burst([0, 1, 2], 20) }
  }
  private burst(lanes: number[], count: number) {
    const color = Color3.FromHexString(HERO_INSTRUMENTS[this.saved.instrument].lanes[lanes[lanes.length >> 1]!]!.color)
    this.sparks.color1 = new Color4(color.r, color.g, color.b, 1)
    this.sparks.color2 = new Color4(1, 0.92, 0.7, 1)
    this.sparks.colorDead = new Color4(color.r * 0.3, color.g * 0.2, color.b * 0.2, 0)
    const at = runwayPoint(lanes[lanes.length >> 1]!, 0)
    this.sparks.emitter = Vector3.TransformCoordinates(new Vector3(at[0], at[1] + 0.05, at[2]), this.root.getWorldMatrix())
    this.sparks.manualEmitCount = Math.max(0, this.sparks.manualEmitCount) + count
  }
  private finish(run: HeroRun) {
    const result = run.result()
    this.ending = performance.now()
    this.synth!.stopBed()
    if (result.stars > 0) this.synth!.crowd('applause', 0.3 + result.stars * 0.17, 3 + result.stars)
    if (result.stars >= 3) this.synth!.crowd('cheer', 0.5 + result.stars * 0.14, 5)
    const key = this.bestKey()
    if (this.saved.song !== 'recording' && result.score > (this.saved.best[key] ?? 0)) { this.saved.best[key] = result.score; this.save() }
    this.say('★'.repeat(result.stars) + '☆'.repeat(5 - result.stars) + ' ' + titleFor(this.saved.instrument, result.stars), 9)
    this.canvas.dataset.hero = 'done:' + result.stars
  }

  /** Every frame while the visitor is on the Band Stage. */
  update(inside: boolean, delta: number) {
    // Away from the room it is not drawn at all; the doorway shows it a few steps before you walk in.
    const eye = this.scene.activeCamera?.globalPosition
    const near = inside || (!!eye && Vector3.DistanceSquared(eye, this.root.absolutePosition) < 49)
    if (near !== this.root.isEnabled(false)) this.root.setEnabled(near)
    if (!inside) { if (this.playing) this.stop(); return }
    this.built?.update(delta)
    this.drawEasel()
    // One sound is worked out per frame, so the first press never drops frames for long.
    if (this.preparing && this.preparing.next().done) this.preparing = null
    const track = this.hooks.track()?.id ?? ''
    if (track !== this.trackSeen) { this.trackSeen = track; this.deskKey = '' }
    const { run, chart } = this
    const time = this.time()
    let beat = performance.now() / 600
    if (run && chart) {
      this.clock!.pump()
      const song = heroSong(this.saved.song)
      beat = song ? timeBeat(song.tempo, time * this.saved.speed) : this.beatOf(time)
      run.tick(time)
      if (!this.ending) {
        const now = performance.now()
        // Holding the trigger on through a roll keeps the spoons going.
        if (this.saved.instrument === 'spoons' && this.heldTriggers.size && now - this.lastRattle > RATTLE_MS && run.rollingNote(time) >= 0) { this.lastRattle = now; this.rattle(0.9) }
        if (now - this.lastBed > 500) { this.lastBed = now; if (!chart.longRest) this.synth!.setBed(run.mood) }
        if (time > chart.duration + 0.6) this.finish(run)
      } else if (performance.now() - this.ending > 8000) this.stop()
    }
    const pulse = Math.exp(-(beat - Math.floor(beat)) * 4)
    this.open += ((run ? 1 : 0.35) - this.open) * Math.min(1, delta * 2.4)
    for (const curtain of this.curtains) curtain.scaling.x = 1 - this.open * 0.72
    this.armSwing *= Math.exp(-delta * 9)
    this.soloist.position.y = HERO_THEATRE.base + pulse * 0.018
    this.soloist.rotation.z = Math.sin(beat * Math.PI) * 0.05
    this.arm.rotation.x = -this.armSwing * 0.7
    this.arm.rotation.y = this.armSwing * 0.5
    this.crowd.position.y = pulse * 0.03 * (run?.mood ?? 0.3)
    this.gold.emissiveColor.copyFromFloats(0.18 + pulse * 0.05, 0.13 + pulse * 0.035, 0.045)
    for (let lane = 0; lane < 3; lane++) {
      this.flash[lane]! *= Math.exp(-delta * 8)
      const f = this.flash[lane]!
      this.laneColors[lane]!.scaleToRef(0.5 + f * 0.5 + (run?.unleashed ? 0.25 * pulse : 0), this.padMaterials[lane]!.emissiveColor)
      this.pads[lane]!.scaling.setAll(1 + f * 0.16)
      this.glows[lane]!.setEnabled(f > 0.03)
      if (f > 0.03) this.glows[lane]!.scaling.setAll(0.6 + f)
    }
    this.placeNotes(run, chart, time)
    // Pictures are checked a dozen times a second at most, one per frame.
    this.drawIn -= delta
    if (this.drawIn > 0) return
    this.drawIn = 0.04
    this.drawTurn = !this.drawTurn
    if (this.drawTurn) this.drawBoard()
    else this.drawDesk()
  }
  private beatOf(time: number) {
    const beats = this.copy?.grid.beats ?? []
    let low = 0, high = beats.length
    while (low < high) { const middle = (low + high) >> 1; if (beats[middle]! <= time) low = middle + 1; else high = middle }
    const from = beats[low - 1] ?? 0, to = beats[low] ?? from + 0.5
    return low - 1 + Math.min(1, Math.max(0, (time - from) / Math.max(0.1, to - from)))
  }
  private placeNotes(run: HeroRun | null, chart: HeroChart | null, time: number) {
    const used = [0, 0, 0, 0]
    const pools = this.saved.instrument === 'spoons' ? this.spoonNotes : this.notes
    let bars = 0, rolls = 0
    if (run && chart && !this.ending) {
      const lead = LEAD[this.saved.level]
      for (let i = 0; i < chart.notes.length; i++) {
        const note = chart.notes[i]!
        const along = (note.time - time) / lead
        if (along > 1) break
        const tail = (note.time + note.roll - time) / lead
        if (tail < -0.05) continue
        if (note.roll && run.judged[i] !== 'miss' && rolls < this.rolls.length) {
          const a = runwayPoint(note.lane, Math.max(0, along)), b = runwayPoint(note.lane, Math.min(1, Math.max(0, tail)))
          const strip = this.rolls[rolls++]!
          strip.setEnabled(true)
          strip.position.copyFromFloats(a[0], (a[1] + b[1]) / 2 + 0.012, (a[2] + b[2]) / 2)
          strip.scaling.z = Math.max(0.001, b[2] - a[2])
          strip.rotation.x = -Math.atan((HERO_RUNWAY.far[1] - HERO_RUNWAY.near[1]) / (HERO_RUNWAY.far[2] - HERO_RUNWAY.near[2]))
        }
        if (run.judged[i] || along < -0.08) continue
        const kind = run.isGoldenAlive(note.golden) ? 3 : note.lane
        const gem = pools[kind]![used[kind]!]
        if (!gem) continue
        used[kind]!++
        gem.setEnabled(true)
        const at = runwayPoint(note.lane, along)
        gem.position.copyFromFloats(at[0], at[1] + 0.045, at[2])
        gem.rotation.y = kind !== 3 ? 0 : pools === this.notes ? time * 3 : Math.sin(time * 6) * 0.3
      }
      for (const at of this.barTimes) {
        const along = (at - time) / lead
        if (along < 0) continue
        if (along > 1 || bars >= this.bars.length) break
        const mesh = this.bars[bars++]!
        mesh.setEnabled(true)
        const p = runwayPoint(1, along)
        mesh.position.copyFromFloats(0, p[1] + 0.004, p[2])
      }
    }
    for (const group of [this.notes, this.spoonNotes]) group.forEach((pool, kind) => { for (let i = group === pools ? used[kind]! : 0; i < pool.length; i++) if (pool[i]!.isEnabled()) pool[i]!.setEnabled(false) })
    for (let i = bars; i < this.bars.length; i++) this.bars[i]!.setEnabled(false)
    for (let i = rolls; i < this.rolls.length; i++) this.rolls[i]!.setEnabled(false)
  }

  dispose() {
    this.stop()
    this.built?.dispose()
    this.sparks.dispose()
    for (const pool of [...this.notes, ...this.spoonNotes, this.bars, this.rolls]) for (const mesh of pool) mesh.dispose()
    for (const texture of this.textures) texture.dispose()
    for (const mesh of this.meshes) mesh.dispose(false, true)
    this.root.dispose()
  }
}
