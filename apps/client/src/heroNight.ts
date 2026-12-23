// Triangle Hero: Nam Edition in the headset (Conductor holodeck m14). The hall,
// the jungle, the marsh and the village stand around the player; the triangle
// hangs in reach, or overhead in the marsh. They duck, lean and go under with
// their own body. The night itself (what is played, what lands, what Sully
// says) is packages/hero/nam, shared with the Kind Robots play page.
import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Texture, TransformNode, Vector3, VertexBuffer, VertexData } from '@babylonjs/core'
import type { AbstractMesh, Camera, InstancedMesh, Node, Observer, Scene } from '@babylonjs/core'
import { HERO_INSTRUMENTS } from '../../../packages/hero/instruments.ts'
import type { HeroLevel } from '../../../packages/hero/instruments.ts'
import { GRANDEUR_READY } from '../../../packages/hero/run.ts'
import { StageClock } from '../../../packages/hero/stage-clock.ts'
import type { StageMusic } from '../../../packages/hero/stage-clock.ts'
import { SPEAKER_NAMES, spokenSeconds } from '../../../packages/hero/nam/line.ts'
import type { FriendLine } from '../../../packages/hero/nam/line.ts'
import { MOVEMENTS } from '../../../packages/hero/nam/night.ts'
import type { BodyMove, NamPlace, NightResult, Pose } from '../../../packages/hero/nam/night.ts'
import type { Lamp, SceneId } from '../../../packages/hero/nam/scenes.ts'
import { RoomMic } from '../../../packages/hero/nam/listen.ts'
import { UNSURE } from '../../../packages/hero/nam/stakes.ts'
import type { Build } from '../../../packages/hero/nam/stakes.ts'
import { NightOrchestra, soundFrom } from '../../../packages/hero/nam/recordings.ts'
import { NightShow } from '../../../packages/hero/nam/show.ts'
import type { PopTone, StrikeLook } from '../../../packages/hero/nam/show.ts'
import { NamSynth } from '../../../packages/hero/nam/sound.ts'
import { NightVoices, VOICE_LEVEL, VOICE_RATE, speakerOf, speakerPan } from '../../../packages/hero/nam/voices.ts'
import { nightReview } from '../../../packages/hero/nam/words.ts'
import { TRIANGLE_AT, TRIANGLE_BARS, nearestBar, triangleStrike } from './heroStageLayout.ts'
import { LAMPS, MOVE_WORDS, NIGHT_BOARDS, VOLLEY_SECONDS, flight, headPose, triangleAt, volley, waterLevel } from './heroNightLayout.ts'
import { NIGHT_LAYER, NightWorld } from './heroNightWorld.ts'
import { fillWith } from './theatrePictures.ts'
import type { NamPicture } from '../../../packages/media-catalog/hero-pictures.ts'

type Vec3 = [number, number, number]
type Side = 'left' | 'right'
type Ctx = CanvasRenderingContext2D
export type NightHooks = {
  context(): AudioContext
  haptic(side: Side, strength: number): void
  /** Hands and tools that stay in sight. */
  hands(): Node[]
  /** The desk beside the player stays too. */
  desk: AbstractMesh
  /** Scenes between the acts that have been seen to the end, on any night. */
  heard(): readonly SceneId[]
  remember(scene: SceneId): void
  finished(result: NightResult, review: readonly [string, string]): void
  /** A painting, or null until it has arrived. */
  picture(name: NamPicture): ImageBitmap | null
}

/** The strings carry the tune; a headset's processor leaves out what doubles them. */
class LightClock extends StageClock {
  override start(music: StageMusic, lead: number) { super.start(music.kind === 'song' ? { ...music, light: true } : music, lead) }
}

const LEAD: Record<HeroLevel, number> = { easy: 2.6, medium: 2.3, hard: 2 }
const POOL = 14
const ROUNDS = 4
const SPARKS = 48
/** How soon after an act stops the two hands up are an answer to that. */
const ANSWER_AFTER = 3
const WARN = 1.6
const SEATING = 9000
const loadSound = soundFrom(['/kr-sound/share/', '/kr-sound/app/'])
const DISPLAY = 'Georgia, "Times New Roman", serif'
const FLAT_KEYS: Record<string, BodyMove> = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyS: 'duck', ArrowDown: 'duck' }
const FLAT_STRIKES: Record<string, number> = { KeyJ: 0, KeyK: 1, KeyL: 2, Space: 1 }

type BoardName = keyof typeof NIGHT_BOARDS
/** How the player wants the night to go. */
export type NightWishes = { gentle: boolean; falls: boolean; build: Build; room: boolean }
type Spark = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number }
type Board = { mesh: Mesh; texture: DynamicTexture; key: string }

export class HeroNight {
  readonly root: TransformNode
  /** The triangle answers a trigger pulled anywhere at it. */
  readonly target: Mesh
  private readonly world: NightWorld
  private readonly rig: TransformNode
  private readonly toLocal = Matrix.Identity()
  private readonly sleeves: StandardMaterial[] = []
  private readonly echoes: { mesh: Mesh; material: StandardMaterial; age: number }[] = []
  private readonly notes: InstancedMesh[][] = []
  private readonly tails: InstancedMesh[] = []
  private readonly rounds: Mesh[] = []
  private readonly boards: Record<BoardName, Board>
  private readonly owned: { dispose(): void }[] = []
  private readonly flash = [0, 0, 0]
  private readonly colors: Color3[]
  private synth: NamSynth | null = null
  private clock: StageClock | null = null
  private orchestra: NightOrchestra | null = null
  private readonly voices = new NightVoices(loadSound)
  private visits = -1
  /** Set while the first recording is being unpacked; after this moment the synthesizer goes on instead. */
  private seatedBy = 0
  private work: Iterator<number>[] = []
  private show: NightShow | null = null
  private waiting: { level: HeroLevel; wishes: NightWishes } | null = null
  private readonly mic = new RoomMic()
  private roomCounts = false
  private readonly sparks: Mesh
  private readonly sparkAt = new Float32Array(SPARKS * 9)
  private readonly spark: Spark[] = Array.from({ length: SPARKS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0 }))
  private nextSpark = 0
  private drift = 0
  private power = 0
  private gentle = false
  private place: NamPlace = 'hall'
  private cut: { steps: readonly { at: number; place: NamPlace }[]; slow: boolean; age: number; next: number } | null = null
  private blink = 0
  private pose: Pose = { lean: 0, low: false }
  private readonly keys = new Set<BodyMove>()
  private standing = 1.6
  private hoist = 0
  private sweep = 0
  private pop: { text: string; tone: PopTone; until: number } | null = null
  private title: { text: string; until: number; act: number } = { text: '', until: 0, act: 0 }
  private readonly lastTip = new Map<Side, { local: Vec3; at: number }>()
  private readonly lastHit = new Map<string, number>()
  private raised = 0
  private tagged = 0
  private before: Observer<Camera> | null = null
  private after: Observer<Camera> | null = null
  private readonly masks = new Map<Camera, number>()
  private shownScore = 0

  constructor(private readonly scene: Scene, stage: TransformNode, private readonly hooks: NightHooks) {
    this.root = new TransformNode('hero-night', scene)
    this.root.parent = stage
    this.world = new NightWorld(scene, this.root)
    this.rig = new TransformNode('hero-night-rig', scene)
    this.rig.parent = this.root
    const plain = (name: string, color: Color3, alpha = 1) => {
      const m = new StandardMaterial('hero-night-' + name, scene)
      m.disableLighting = true
      m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black()
      m.emissiveColor = color.clone()
      m.alpha = alpha
      m.backFaceCulling = false
      if (alpha < 1) m.alphaMode = 1
      this.owned.push(m)
      return m
    }
    const tube = (a: Vec3, b: Vec3, radius: number, sides = 10) => MeshBuilder.CreateTube('t', { path: [new Vector3(...a), new Vector3(...b)], radius, tessellation: sides, cap: Mesh.CAP_ALL }, scene)
    const keep = (mesh: Mesh, name: string, material: StandardMaterial, parent: TransformNode) => {
      mesh.name = 'hero-night-' + name; mesh.material = material; mesh.parent = parent; mesh.isPickable = false; mesh.layerMask = NIGHT_LAYER
      return mesh
    }
    const bar = (lane: number): [Vec3, Vec3] => { const [a, b] = TRIANGLE_BARS[lane]!; return [[...a], lane === 1 ? [b[0] - 0.07, b[1], 0] : [...b]] }

    // Steel, lit by nothing but its own highlights so it reads in every place.
    const corners = [TRIANGLE_BARS[0]![0], TRIANGLE_BARS[1]![0], TRIANGLE_BARS[1]![1]].map(p => { const m = MeshBuilder.CreateSphere('s', { diameter: 0.0262, segments: 8 }, scene); m.position.copyFromFloats(p[0], p[1], p[2]); return m })
    const steel = Mesh.MergeMeshes([...[0, 1, 2].map(lane => tube(...bar(lane), 0.0125, 14)), ...corners], true, true)!
    const room = new DynamicTexture('hero-night-shine', 128, scene, true)
    {
      const c = room.getContext() as Ctx, g = c.createLinearGradient(0, 0, 0, 128)
      for (const [at, color] of [[0, '#ffffff'], [0.26, '#c8ccd8'], [0.44, '#3b3a42'], [0.56, '#0b0a0d'], [0.74, '#5d4633'], [1, '#caa06a']] as const) g.addColorStop(at, color)
      c.fillStyle = g; c.fillRect(0, 0, 128, 128)
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(44, 30, 17, 8, -0.4, 0, Math.PI * 2); c.fill()
      room.update()
    }
    room.coordinatesMode = Texture.SPHERICAL_MODE
    this.owned.push(room)
    const shine = plain('steel', new Color3(0.07, 0.07, 0.08))
    shine.reflectionTexture = room
    keep(steel, 'triangle', shine, this.rig)
    keep(tube([0, 0.23, 0], [0, 1.4, 0], 0.0018, 5), 'cord', plain('cord', new Color3(0.5, 0.42, 0.3)), this.rig)
    this.colors = HERO_INSTRUMENTS.triangle.lanes.map(lane => Color3.FromHexString(lane.color))
    const golden = Color3.FromHexString('#ffb52e')
    for (let lane = 0; lane < 3; lane++) {
      const [a, b] = bar(lane)
      const at = (t: number) => a.map((value, i) => value + (b[i]! - value) * t) as Vec3
      const material = plain('sleeve' + lane, this.colors[lane]!.scale(0.6))
      keep(tube(at(0.33), at(0.67), 0.0152, 12), 'sleeve' + lane, material, this.rig)
      this.sleeves.push(material)
      // One bright outline runs off each stroke.
      const echo = keep(Mesh.MergeMeshes([0, 1, 2].map(i => { const [p, q] = TRIANGLE_BARS[i]!; return tube([...p], [...q], 0.004, 6) }), true, true)!, 'echo' + lane, plain('echo' + lane, this.colors[lane]!, 0.9), this.rig)
      echo.setEnabled(false)
      this.echoes.push({ mesh: echo, material: echo.material as StandardMaterial, age: 9 })
    }
    // Notes are the sides themselves, coming in out of the dark: one kind for
    // each side, then all three at once for Easy, then the same in gold.
    for (let kind = 0; kind < 8; kind++) {
      const sides = kind % 4 === 3 ? [0, 1, 2] : [kind % 4]
      const color = kind > 3 ? golden : kind === 3 ? this.colors[1]! : this.colors[kind]!
      const source = keep(Mesh.MergeMeshes(sides.map(lane => { const [p, q] = TRIANGLE_BARS[lane]!; return tube([...p], [...q], 0.011, 8) }), true, true)!, 'note' + kind, plain('note' + kind, color), this.rig)
      source.isVisible = false
      this.notes.push(Array.from({ length: POOL }, (_, i) => {
        const copy = source.createInstance('hero-night-note' + kind + '-' + i)
        copy.parent = this.rig; copy.isPickable = false; copy.layerMask = NIGHT_LAYER
        copy.setEnabled(false)
        return copy
      }))
    }
    // One mesh of small slivers, thrown off the steel while he keeps time.
    this.sparks = new Mesh('t', scene)
    const slivers = new VertexData()
    slivers.positions = this.sparkAt
    slivers.indices = Array.from({ length: SPARKS * 3 }, (_, i) => i)
    slivers.applyToMesh(this.sparks, true)
    keep(this.sparks, 'sparks', plain('sparks', new Color3(1, 0.84, 0.5)), this.rig)
    this.sparks.alwaysSelectAsActiveMesh = true
    this.sparks.setEnabled(false)
    const strip = keep(MeshBuilder.CreateBox('t', { width: 0.022, height: 0.022, depth: 1 }, scene), 'tail', plain('tail', new Color3(1, 0.88, 0.55), 0.55), this.rig)
    strip.isVisible = false
    for (let i = 0; i < 9; i++) { const copy = strip.createInstance('hero-night-tail' + i); copy.parent = this.rig; copy.isPickable = false; copy.layerMask = NIGHT_LAYER; copy.setEnabled(false); this.tails.push(copy) }
    const hot = plain('round', new Color3(0.62, 1, 0.6))
    for (let i = 0; i < ROUNDS; i++) { const round = keep(tube([0, 0, 0], [0, 0, 2.6], 0.011, 6), 'round' + i, hot, this.root); round.setEnabled(false); this.rounds.push(round) }
    this.target = MeshBuilder.CreatePlane('hero-night-target', { size: 0.9 }, scene)
    this.target.parent = this.rig
    this.target.layerMask = 0
    this.target.isPickable = true

    const board = (name: BoardName): Board => {
      const { width, height, pixels } = NIGHT_BOARDS[name]
      const texture = new DynamicTexture('hero-night-' + name, { width: pixels[0], height: pixels[1] }, scene, true)
      texture.hasAlpha = true
      const material = plain(name, Color3.Black())
      material.emissiveTexture = texture
      material.opacityTexture = texture
      const mesh = keep(MeshBuilder.CreatePlane('p', { width, height }, scene), name, material, this.root)
      this.owned.push(texture)
      return { mesh, texture, key: '-' }
    }
    this.boards = { words: board('words'), move: board('move'), score: board('score'), lamp: board('lamp'), poster: board('poster') }
    const [px, , pz] = NIGHT_BOARDS.poster.at(0)
    this.boards.poster.mesh.rotation.y = Math.atan2(px, pz)
    this.root.setEnabled(false)
    this.target.setEnabled(false)
  }

  // ---- What the theatre asks ----
  get playing() { return this.show !== null || this.waiting !== null }
  /** An act has stopped: a ting goes again, both hands go again for good. */
  get stopped() { return !!this.show?.offer }
  get ready() { return this.stopped ? this.show!.age > ANSWER_AFTER : !!this.show && (this.show.canSkip || !this.show.scene) && !this.show.breathing && (this.show.canSkip || this.show.night.run.grandeur >= GRANDEUR_READY) }
  analyser(): AnalyserNode | null { return this.show && this.synth ? this.synth.meter : null }
  private wake() {
    if (this.synth) { void this.hooks.context().resume(); return }
    const context = this.hooks.context()
    this.synth = new NamSynth(context)
    this.synth.setLevels(0.75, 1, 0.7)
    this.clock = new LightClock(context, this.synth)
    this.work = [this.world.prepare(), this.synth.prepareNight()]
    const orchestra = this.orchestra = new NightOrchestra(context, loadSound)
    this.seat()
    void orchestra.gather(MOVEMENTS.map(movement => movement.id))
  }
  /** Unpacks the first recording. The curtain waits a little for it, and never for long. */
  private seat() {
    this.seatedBy = performance.now() + SEATING
    const first = MOVEMENTS[0]!.id
    this.orchestra!.keep([first])
    void this.orchestra!.prepare(first).then(() => { this.seatedBy = 0 })
  }
  /** Gets the night ready while the player is still choosing. */
  prepare() { this.wake(); this.hooks.picture('act-1'); void this.voices.prepare(this.visits + 1) }
  get preparing() { return this.work.length > 0 }

  /** Asks for the microphone, and lets go of it again: it is only wanted while Sully wants quiet. */
  async askForRoom(): Promise<'yes' | 'no' | 'flat'> {
    if (!RoomMic.available) return 'no'
    if (this.scene.activeCamera?.getClassName() === 'WebXRCamera') {
      // The browser's question cannot be seen from in here.
      const known = await navigator.permissions?.query({ name: 'microphone' as PermissionName }).catch(() => null)
      if (known?.state === 'prompt') return 'flat'
    }
    this.wake()
    const allowed = await this.mic.open(this.hooks.context(), this.synth!.meter)
    this.mic.close()
    return allowed ? 'yes' : 'no'
  }
  /** Home with the curtain down, if it is down. */
  leave(): boolean {
    if (!this.show?.offer) return false
    this.show.leave()
    return true
  }
  start(level: HeroLevel, wishes: NightWishes) {
    void this.voices.prepare(++this.visits)
    const again = !!this.synth
    this.wake()
    if (again) this.seat()
    this.waiting = { level, wishes }
  }
  private raise() {
    const { level, wishes } = this.waiting!
    const { gentle, falls, build, room } = wishes
    this.waiting = null
    this.gentle = gentle
    this.roomCounts = room
    this.power = 0
    // Everything is measured from where their head is now.
    const eye = this.scene.activeCamera!.globalPosition
    const parent = this.root.parent as TransformNode
    const local = Vector3.TransformCoordinates(eye, Matrix.Invert(parent.getWorldMatrix()))
    this.standing = Math.min(2.1, Math.max(0.95, local.y))
    this.root.position.copyFromFloats(local.x, 0, Math.min(0.35, Math.max(-0.6, local.z)))
    this.root.setEnabled(true)
    this.target.setEnabled(true)
    this.world.root.setEnabled(true)
    this.settle()
    this.world.standing = this.standing
    this.hoist = 0
    this.pose = { lean: 0, low: false }
    this.cut = null
    this.place = 'hall'
    this.world.show('hall')
    this.hooks.desk.layerMask |= NIGHT_LAYER
    this.tagged = 0
    this.before = this.scene.onBeforeCameraRenderObservable.add(camera => { this.masks.set(camera, camera.layerMask); camera.layerMask = NIGHT_LAYER })
    this.after = this.scene.onAfterCameraRenderObservable.add(camera => { const mask = this.masks.get(camera); if (mask !== undefined) camera.layerMask = mask; this.masks.delete(camera) })
    addEventListener('keydown', this.keyDown, true)
    addEventListener('keyup', this.keyUp, true)
    this.show = new NightShow({
      synth: this.synth!, clock: this.clock!,
      say: line => this.speak(line), hush: () => this.hush(),
      place: (place, steps) => this.goTo(place, steps), glimpse: (place, steps) => this.glimpse(place, steps),
      blast: (side, near, glow) => { this.world.blast(side, near, glow); if (near > 0.6) for (const hand of ['left', 'right'] as const) this.hooks.haptic(hand, near * 0.6) },
      flare: glow => this.world.spark(glow ? 0.12 : 0.45),
      flinch: glow => { this.blink = Math.max(this.blink, glow ? 0.4 : 0.75); for (const hand of ['left', 'right'] as const) this.hooks.haptic(hand, 1) },
      struck: (lane, look, glow) => this.struck(lane, look, glow),
      heard: scene => this.hooks.remember(scene),
      surge: step => {
        for (let lane = 0; lane < 3; lane++) { this.flash[lane] = 1; this.echoes[lane]!.age = -0.07 * lane; this.shower(lane, 3 + step * 3) }
        for (const hand of ['left', 'right'] as const) this.hooks.haptic(hand, 0.25 + step * 0.1)
      },
      listen: on => { if (!on) this.mic.close(); else if (this.roomCounts) void this.mic.open(this.hooks.context(), this.synth!.meter).then(allowed => { this.roomCounts = allowed }) },
      room: delta => this.mic.hear(delta),
      pop: (text, tone) => { this.pop = { text, tone, until: performance.now() + 700 } },
      recorded: ({ id, song }) => this.orchestra!.take(id, song),
      scene: movement => {
        // One act in the ear and the next one ready: a headset has no room for all six.
        const next = MOVEMENTS[MOVEMENTS.indexOf(movement) + 1]?.id
        this.orchestra!.keep(next ? [movement.id, next] : [movement.id])
        if (next) void this.orchestra!.prepare(next)
        this.title = { text: movement.song.title + ' · ' + movement.place, until: performance.now() + 5200, act: MOVEMENTS.indexOf(movement) + 1 }
      },
    }, level, MOVEMENTS, { gentle, falls, build, heard: this.hooks.heard() })
  }
  private settle() {
    this.root.computeWorldMatrix(true)
    this.root.getWorldMatrix().invertToRef(this.toLocal)
    this.world.settle()
  }
  /** A step or a thumbstick took them away from the triangle: the night comes along. */
  private follow(eye: Vec3) {
    const { x, z } = this.root.position
    this.root.position.copyFromFloats(x + eye[0], 0, z + eye[2])
    this.settle()
  }
  stop() {
    this.waiting = null
    if (!this.show) return
    this.show.stop()
    this.show = null
    this.mic.close()
    this.sparks.setEnabled(false)
    this.hush()
    this.scene.onBeforeCameraRenderObservable.remove(this.before)
    this.scene.onAfterCameraRenderObservable.remove(this.after)
    removeEventListener('keydown', this.keyDown, true)
    removeEventListener('keyup', this.keyUp, true)
    this.keys.clear()
    this.hooks.desk.layerMask &= ~NIGHT_LAYER
    this.root.setEnabled(false)
    this.target.setEnabled(false)
    this.world.root.setEnabled(false)
    this.world.show('hall')
  }

  // ---- Voices ----
  private speak(line: FriendLine): number {
    const who = speakerOf(line.id), take = this.voices.find(line.id)
    if (take) return this.synth!.speak(take, VOICE_RATE, line.level * VOICE_LEVEL, speakerPan(who))
    // A recording that never came is read by the device, under its caption.
    const seconds = spokenSeconds(line.text, line.speed)
    if (typeof speechSynthesis === 'undefined') return seconds
    // Only a voice that lives on the device: nothing is sent anywhere to be spoken.
    const voices = speechSynthesis.getVoices().filter(voice => voice.localService && voice.lang.toLowerCase().startsWith('en'))
    if (!voices.length) return seconds
    speechSynthesis.cancel()
    const words = new SpeechSynthesisUtterance(line.text)
    words.voice = voices.find(voice => /guy|davis|andrew|\bmale|daniel|fred|aaron/i.test(voice.name)) ?? voices[0]!
    words.volume = Math.min(1, line.level * (1 - 0.45 * line.hush))
    words.rate = line.speed * 1.05
    words.pitch = { sully: 0.85, herman: 0.7, announcer: 0.5 }[who]
    this.synth!.duckMusic(true)
    words.onend = words.onerror = () => this.synth?.duckMusic(false)
    speechSynthesis.speak(words)
    return seconds
  }
  private hush() {
    this.synth?.hush()
    if (typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking) { speechSynthesis.cancel(); this.synth?.duckMusic(false) }
  }

  // ---- Memory ----
  /** The show says when the picture changes; with no times, it is one slow fade. */
  private goTo(place: NamPlace, when: readonly number[] | 'now') {
    // Even in the same hall something goes: the ropes and the lamp, in a blink.
    const from = this.place, steps = when === 'now' ? [0] : when
    this.place = place
    this.cut = steps.length ? { steps: steps.map((at, i) => ({ at: at + 0.05, place: i % 2 ? from : place })), slow: false, age: 0, next: 0 } : { steps: [{ at: 0.45, place }], slow: true, age: 0, next: 0 }
  }
  private glimpse(place: NamPlace, steps: readonly number[]) {
    if (this.cut) return
    this.cut = { steps: steps.map((at, i) => ({ at: at + 0.05, place: i % 2 ? this.place : place })), slow: false, age: 0, next: 0 }
  }
  /** Each cut happens in the dark of a blink, so nothing is seen to jump. */
  private stepCut(delta: number): number {
    const { cut } = this
    if (!cut) return 1
    cut.age += delta
    const step = cut.steps[cut.next]
    if (step && cut.age >= step.at) { cut.next++; this.world.show(step.place) }
    const wide = cut.slow ? 0.45 : 0.055
    let dark = 0
    for (const { at } of cut.steps) dark = Math.max(dark, 1 - Math.abs(cut.age - at) / wide)
    if (cut.next >= cut.steps.length && cut.age > cut.steps.at(-1)!.at + wide) this.cut = null
    return 1 - Math.min(1, Math.max(0, dark) * 1.3)
  }

  // ---- Hands ----
  private struck(lane: number, look: StrikeLook, glow: boolean) {
    if (look === 'stray') return
    this.flash[lane] = 1
    const echo = this.echoes[lane]!
    echo.age = 0
    if (this.power > 0.12) this.shower(lane, Math.round(2 + this.power * (look === 'perfect' ? 12 : 6)))
    if (this.place === 'dark' && !this.show?.scene) { this.world.spark(glow ? 0.12 : 0.5); this.fire(lane) }
  }
  private shots: { mesh: Mesh; age: number; x: number; y: number }[] = []
  /** Out into the dark, at nobody. */
  private fire(lane: number) {
    const mesh = this.rounds[ROUNDS - 1]!
    this.shots = [{ mesh, age: 0, x: (lane - 1) * 0.6, y: 0.4 }]
  }
  private shower(lane: number, count: number) {
    if (this.gentle) count = Math.ceil(count / 3)
    const [a, b] = TRIANGLE_BARS[lane]!
    for (let i = 0; i < count; i++) {
      const one = this.spark[this.nextSpark]!, t = 0.25 + Math.random() * 0.5, way = Math.random() * Math.PI * 2, out = 0.2 + Math.random() * 0.6
      this.nextSpark = (this.nextSpark + 1) % SPARKS
      one.x = a[0] + (b[0] - a[0]) * t; one.y = a[1] + (b[1] - a[1]) * t; one.z = 0.02
      one.vx = one.x * 1.6 + Math.cos(way) * out; one.vy = one.y * 1.6 + Math.sin(way) * out + 0.25; one.vz = 0.1 + Math.random() * 0.5
      one.life = 0.3 + Math.random() * 0.4
    }
  }
  private flySparks(delta: number) {
    if (this.power > 0.3 && !this.gentle) { this.drift += delta * this.power * 16; while (this.drift > 1) { this.drift--; this.shower(Math.floor(Math.random() * 3), 1) } }
    let flying = false
    this.spark.forEach((one, i) => {
      const at = i * 9
      one.life -= delta
      if (one.life <= 0) { this.sparkAt.fill(0, at, at + 9); return }
      flying = true
      one.vy -= 1.6 * delta
      one.x += one.vx * delta; one.y += one.vy * delta; one.z += one.vz * delta
      // A sliver along its own flight, thinner as it cools.
      const w = 0.004 * Math.min(1, one.life * 4), s = 0.03
      this.sparkAt.set([one.x - w, one.y, one.z, one.x + w, one.y, one.z, one.x - one.vx * s, one.y - one.vy * s, one.z - one.vz * s], at)
    })
    if (flying || this.sparks.isEnabled(false)) this.sparks.updateVerticesData(VertexBuffer.PositionKind, this.sparkAt)
    this.sparks.setEnabled(flying)
  }
  strike(lane: number) { this.mic.touched(); this.show?.strike(lane) }
  press(world: Vector3) { this.strike(nearestBar(this.atRig(this.local(world)))) }
  private local(world: Vector3): Vec3 { const v = Vector3.TransformCoordinates(world, this.toLocal); return [v.x, v.y, v.z] }
  /** The theatre's own hit test knows the triangle where it hangs on its stand. */
  private atRig(at: Vec3): Vec3 { const p = this.rig.position; return [at[0] - p.x + TRIANGLE_AT[0], at[1] - p.y + TRIANGLE_AT[1], at[2] - p.z + TRIANGLE_AT[2]] }
  breathe() {
    const { show } = this
    if (!show?.offer) return show?.breathe() ?? false
    if (!this.ready) return false
    show.playOn()
    return true
  }

  touch(tips: { side: Side; position: Vector3; rotation?: Quaternion | null }[]) {
    if (!this.show) return
    const now = performance.now()
    let up = 0
    for (const tip of tips) {
      const raw = this.local(tip.position), at = this.atRig(raw)
      if (raw[1] > this.standing + 0.12) up++
      const last = this.lastTip.get(tip.side)
      this.lastTip.set(tip.side, { local: at, at: now })
      if (!last || now - last.at > 100) continue
      const speed = Math.hypot(at[0] - last.local[0], at[1] - last.local[1], at[2] - last.local[2]) / Math.max(0.004, (now - last.at) / 1000)
      if (speed < 0.22) continue
      const lane = triangleStrike(last.local, at)
      if (lane === undefined) continue
      const key = tip.side + lane
      if (now - (this.lastHit.get(key) ?? 0) < 55) continue
      this.lastHit.set(key, now)
      this.strike(lane)
      this.hooks.haptic(tip.side, Math.min(1, 0.35 + speed / 6))
    }
    // Both hands up is a breath; one is only the marsh.
    this.raised = up > 1 && (this.place !== 'marsh' || !!this.show.scene) ? this.raised || now : 0
    if (this.raised && now - this.raised > 350 && this.ready) this.breathe()
  }
  private readonly keyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || this.scene.activeCamera?.getClassName() === 'WebXRCamera') return
    const move = FLAT_KEYS[event.code], lane = FLAT_STRIKES[event.code]
    if (move === undefined && lane === undefined && event.code !== 'Enter') return
    event.preventDefault(); event.stopImmediatePropagation()
    if (move) this.keys.add(move)
    else if (event.repeat) return
    else if (lane !== undefined) this.strike(lane)
    else this.breathe()
  }
  private readonly keyUp = (event: KeyboardEvent) => { const move = FLAT_KEYS[event.code]; if (move) this.keys.delete(move) }

  // ---- Every frame ----
  update(delta: number) {
    // Work is shared out a few thousandths of a second at a time.
    const from = performance.now()
    while (this.work.length && performance.now() - from < 5) if (this.work[0]!.next().done) this.work.shift()
    if (this.waiting && !this.work.length && performance.now() >= this.seatedBy) this.raise()
    const { show } = this
    if (!show) return
    const now = performance.now()
    if (now - this.tagged > 500) { this.tagged = now; this.tagHands() }

    const camera = this.scene.activeCamera!
    const immersive = camera.getClassName() === 'WebXRCamera'
    let eye = this.local(camera.globalPosition)
    if (Math.hypot(eye[0], eye[2]) > 0.85) { this.follow(eye); eye = this.local(camera.globalPosition) }
    if (immersive) this.pose = headPose({ x: eye[0], y: eye[1] }, this.standing, this.pose)
    else {
      this.pose = { lean: this.keys.has('left') ? -1 : this.keys.has('right') ? 1 : 0, low: this.keys.has('duck') }
      // On a flat screen the world leans instead of the player.
      const p = this.world.root.position, ease = 1 - Math.exp(-delta * 11)
      p.x += (-this.pose.lean * 0.55 - p.x) * ease
      p.y += ((this.pose.low ? 0.5 : 0) - p.y) * ease
    }
    if (this.hooks.context().state === 'running') show.tick(delta, this.pose)
    if (show.done) {
      const { result } = show
      this.stop()
      this.hooks.finished(result, nightReview(result.stars, result.ending))
      return
    }
    const { night, time } = show
    this.blink *= Math.exp(-delta * 3.2)
    const dim = this.stepCut(delta) * show.house * (1 - this.blink * 0.8) * (0.72 + 0.28 * Math.min(1, night.nerve * 1.6 + (show.breathing ? 1 : 0)))
    const coming = show.scene ? null : night.next(time, WARN)
    const lit = coming?.move === 'under' ? Math.min(1, 1 - (coming.time - time) / WARN) : 0
    this.sweep += (lit - this.sweep) * (1 - Math.exp(-delta * 4))
    const wet = this.place === 'marsh' && (immersive ? eye[1] < waterLevel(this.standing) : this.pose.low)
    if (wet) this.world.deepAt(...eye)
    this.world.stage(show.hall, this.place)
    const wanted = show.scene ? 0 : show.glow.power
    this.power += (wanted - this.power) * (1 - Math.exp(-delta * 0.9))
    this.flySparks(delta)
    this.world.update(delta, now / 1000, { energy: show.energy + 0.6 * this.power, dim: dim * (1 + (this.gentle ? 0.12 : 0.3) * this.power), under: wet, sweep: this.sweep, soft: this.gentle, breath: show.breathing ? 1 : 0 })

    // The triangle goes up over the water, and comes down again.
    const [x, y, z] = triangleAt(this.place, this.standing)
    this.hoist += ((this.place === 'marsh' ? 1 : 0) - this.hoist) * (1 - Math.exp(-delta * 3))
    this.rig.position.copyFromFloats(x, this.rig.position.y ? this.rig.position.y + (y - this.rig.position.y) * (1 - Math.exp(-delta * 3)) : y, z)
    this.rig.rotation.z = this.gentle ? 0 : 0.02 * Math.sin(now / 900)
    this.placeNotes(night.chart.lanes.length === 1, time)
    this.placeRounds(coming, time, delta)
    for (let lane = 0; lane < 3; lane++) {
      this.flash[lane]! *= Math.exp(-delta * 7)
      const playing = night.chart.lanes.length === 1 || night.chart.lanes.includes(lane)
      this.colors[night.chart.lanes.length === 1 ? 1 : lane]!.scaleToRef((playing ? 0.5 : 0.12) + this.flash[lane]! * 0.9, this.sleeves[lane]!.emissiveColor)
      const echo = this.echoes[lane]!
      echo.age += delta
      const t = echo.age / 0.42
      echo.mesh.setEnabled(t < 1 && t >= 0)
      if (t < 1 && t >= 0) { echo.mesh.scaling.setAll(1 + t * (0.9 + 0.9 * this.power)); echo.mesh.position.z = -t * 0.05; echo.material.alpha = (1 - t) ** 2 * 0.9 }
    }
    this.shownScore += (show.score - this.shownScore) * (1 - Math.exp(-delta * 12))
    this.drawWords(show); this.drawMove(coming?.move ?? null, coming ? coming.time - time : 0, coming?.state === 'held'); this.drawScore(show, now); this.drawLamp(this.world.furnished && (show.lamp === 'standby' || show.lamp === 'bulb') ? null : show.lamp, now); this.drawPoster(now)
  }
  private tagHands() {
    const roots = this.hooks.hands()
    if (roots.length) for (const mesh of this.scene.meshes) if (!(mesh.layerMask & NIGHT_LAYER) && roots.some(root => mesh === root || mesh.isDescendantOf(root))) mesh.layerMask |= NIGHT_LAYER
  }

  private placeNotes(whole: boolean, time: number) {
    const { run, chart } = this.show!.night
    const lead = LEAD[this.show!.level]
    const used = this.notes.map(() => 0)
    let tails = 0
    for (let i = 0; i < chart.notes.length; i++) {
      const note = chart.notes[i]!, along = (note.time - time) / lead
      if (along > 1) break
      const tail = (note.time + note.roll - time) / lead
      if (tail < -0.06) continue
      if (note.roll && run.judged[i] !== 'miss') {
        const a = flight(Math.max(0, along)), b = flight(Math.min(1, Math.max(0, tail)))
        for (const lane of whole ? [0, 1, 2] : [note.lane]) {
          const strip = this.tails[tails]
          if (!strip) break
          tails++
          const [p, q] = TRIANGLE_BARS[lane]!
          strip.setEnabled(true)
          strip.position.copyFromFloats((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (a + b) / 2)
          strip.scaling.z = Math.max(0.001, b - a)
        }
      }
      if (run.judged[i] || along < -0.06) continue
      const kind = (run.isGoldenAlive(note.golden) ? 4 : 0) + (whole ? 3 : note.lane)
      const mesh = this.notes[kind]![used[kind]!]
      if (!mesh) continue
      used[kind]!++
      mesh.setEnabled(true)
      mesh.position.z = along < 0 ? along * 2 : flight(along)
    }
    this.notes.forEach((pool, kind) => { for (let i = used[kind]!; i < pool.length; i++) if (pool[i]!.isEnabled(false)) pool[i]!.setEnabled(false) })
    for (let i = tails; i < this.tails.length; i++) this.tails[i]!.setEnabled(false)
  }
  /** Rounds cross where the head would be, on the moment; one more goes the other way in the dark. */
  private placeRounds(coming: { move: BodyMove; time: number } | null, time: number, delta: number) {
    const path = coming ? volley(coming.move, this.standing) : []
    const wait = coming ? coming.time + 0.08 - time : 9
    for (let i = 0; i < ROUNDS; i++) {
      const round = this.rounds[i]!, at = path[i]
      const go = at && wait < VOLLEY_SECONDS && wait > -0.3
      round.setEnabled(!!go)
      if (go) { round.position.copyFromFloats(at[0], at[1], wait / VOLLEY_SECONDS * 34 - 1.3 + i * 0.7); round.rotation.set(0, 0, 0) }
    }
    const [shot] = this.shots
    if (!shot || path.length > 3) return
    shot.age += delta
    if (shot.age > 0.4) { this.shots = []; return }
    shot.mesh.setEnabled(true)
    const p = this.rig.position
    shot.mesh.position.copyFromFloats(p.x + shot.x * shot.age * 6, p.y + shot.y * shot.age * 5, p.z + 1 + shot.age * 60)
    shot.mesh.rotation.set(-0.05, shot.x * 0.12, 0)
  }

  // ---- Boards ----
  private board(name: BoardName, key: string, draw: (c: Ctx, w: number, h: number) => void) {
    const board = this.boards[name]
    board.mesh.setEnabled(key !== '')
    if (key === board.key) return
    board.key = key
    if (!key) return
    const { width, height } = board.texture.getSize()
    const c = board.texture.getContext() as Ctx
    c.clearRect(0, 0, width, height)
    c.textAlign = 'center'; c.textBaseline = 'middle'
    draw(c, width, height)
    board.texture.update(true)
  }
  private drawWords(show: NightShow) {
    this.boards.words.mesh.position.copyFromFloats(...NIGHT_BOARDS.words.at(this.standing))
    const said = show.caption, thought = said ? null : show.thought
    this.board('words', said ? 's' + said.text : thought ? 't' + thought.text : '', (c, w, h) => {
      c.fillStyle = 'rgba(5,4,5,0.72)'; c.fillRect(0, 0, w, h)
      if (said) {
        const name = SPEAKER_NAMES[said.who]
        c.textAlign = 'left'; c.fillStyle = '#f2c063'; c.font = 'bold 34px sans-serif'; c.fillText(name, 26, h / 2)
        const from = 52 + c.measureText(name).width
        c.fillStyle = '#fff6e2'; c.font = 'bold 44px sans-serif'
        const room = w - from - 26
        if (c.measureText(said.text).width <= room * 1.15) c.fillText(said.text, from, h / 2 + 1, room)
        else {
          // A long line goes on two, broken at the space nearest its middle.
          const middle = said.text.length / 2, spaces = [...said.text.matchAll(/ /g)].map(match => match.index), at = spaces.reduce((a, b) => Math.abs(b - middle) < Math.abs(a - middle) ? b : a)
          c.font = 'bold 42px sans-serif'
          c.fillText(said.text.slice(0, at), from, h * 0.29, room); c.fillText(said.text.slice(at + 1), from, h * 0.73, room)
        }
      } else { c.fillStyle = '#ffeccb'; c.font = `italic 44px ${DISPLAY}`; c.fillText(thought!.text, w / 2, h / 2 + 14, w - 50); c.fillStyle = '#c9a46a'; c.font = '24px sans-serif'; c.fillText(SPEAKER_NAMES[thought!.who], w / 2, 20) }
    })
  }
  private drawMove(move: BodyMove | null, wait: number, held: boolean) {
    if (move) this.boards.move.mesh.position.copyFromFloats(...NIGHT_BOARDS.move.at(this.standing, move))
    const near = wait < 0.45
    this.board('move', move ? move + held + near : '', (c, w, h) => {
      const color = held ? '#9ff5b4' : near ? '#ff5a3c' : '#ffc04a'
      c.fillStyle = 'rgba(8,5,5,0.7)'; c.fillRect(0, 0, w, h)
      c.fillStyle = color; c.font = 'bold 62px sans-serif'; c.fillText(held ? 'Stay there' : MOVE_WORDS[move!], w / 2, 58, w - 30)
      c.translate(w / 2, 168); c.rotate(move === 'left' ? Math.PI : move === 'right' ? 0 : Math.PI / 2)
      c.beginPath(); for (const [x, y] of [[-70, -22], [8, -22], [8, -58], [76, 0], [8, 58], [8, 22], [-70, 22]] as const) c.lineTo(x, y)
      c.closePath(); c.fill(); c.setTransform(1, 0, 0, 1, 0, 0)
    })
  }
  private drawScore(show: NightShow, now: number) {
    this.boards.score.mesh.position.copyFromFloats(...NIGHT_BOARDS.score.at(this.standing))
    if (show.offer) {
      const { why } = show.offer
      this.board('score', 'stopped' + why, (c, w, h) => {
        c.fillStyle = 'rgba(5,4,5,0.72)'; c.fillRect(0, 0, w, h)
        c.fillStyle = '#f2c063'; c.font = `bold 58px ${DISPLAY}`; c.fillText(why === 'noise' ? 'They heard that' : 'The orchestra stopped', w / 2, 46, w - 40)
        c.fillStyle = '#fff3dc'; c.font = 'bold 36px sans-serif'; c.fillText('Ring the triangle: go again', w / 2, 108, w - 40)
        c.fillStyle = '#e8cfa0'; c.font = '30px sans-serif'; c.fillText('Both hands up: go again, and never stop', w / 2, 156, w - 40)
      })
      return
    }
    if (show.asked) {
      this.board('score', 'asked', (c, w, h) => { c.fillStyle = '#ffe9b8'; c.font = `bold 64px ${DISPLAY}`; c.fillText('Once more', w / 2, h / 2) })
      return
    }
    if (show.scene) {
      this.board('score', show.canSkip ? 'skip' : '', (c, w, h) => { c.fillStyle = '#e8cfa0'; c.font = `34px ${DISPLAY}`; c.fillText('Both hands up: go on', w / 2, h / 2) })
      return
    }
    const { night } = show, { run } = night
    if (this.pop && now > this.pop.until) this.pop = null
    const headline = now < this.title.until ? this.title.text : this.pop?.text ?? ''
    const score = Math.round(this.shownScore)
    const { orchestra, noise } = show, { step } = show.glow
    this.board('score', [score, run.tally.combo, run.multiplier, Math.round(night.nerve * 24), Math.round(orchestra * 40), noise === null ? '' : Math.round(noise * 40), step, this.mic.live, Math.round(run.grandeur * 24), headline, this.ready, show.breathing].join('|'), (c, w, h) => {
      c.fillStyle = 'rgba(5,4,5,0.5)'; c.fillRect(0, 0, w, h)
      c.fillStyle = this.pop && !(now < this.title.until) ? { gold: '#ffe08a', perfect: '#fffaf0', good: '#c8f0e4', miss: '#b9aaa6' }[this.pop.tone] : '#f2c063'
      c.font = `bold 54px ${DISPLAY}`; c.fillText(headline, w / 2, 44, w - 40)
      c.textAlign = 'left'; c.fillStyle = '#fff3dc'; c.font = 'bold 46px sans-serif'; c.fillText(score.toLocaleString('en-US'), 28, 106, 380)
      c.textAlign = 'right'; c.font = 'bold 34px sans-serif'; c.fillText(run.multiplier + '×   ' + run.tally.combo + ' in a row' + (step ? '   ' + '✦'.repeat(step) : ''), w - 28, 106, 520)
      const meter = (x: number, value: number, color: string, name: string) => {
        c.fillStyle = '#000'; c.fillRect(x, 134, 304, 20); c.fillStyle = color; c.fillRect(x + 2, 136, 300 * Math.min(1, value), 16)
        c.textAlign = 'left'; c.fillStyle = '#e8cfa0'; c.font = '25px sans-serif'; c.fillText(name, x, 173, 304)
      }
      meter(28, orchestra, orchestra < UNSURE ? '#ff5a3c' : '#e9b04a', orchestra < UNSURE ? 'Orchestra: losing you' : orchestra < 0.55 ? 'Orchestra: unsure' : 'Orchestra: with you')
      if (noise === null) meter(360, night.nerve, '#8fc0c4', night.nerve < 0.25 ? 'Shaking' : night.nerve < 0.5 ? 'Holding on' : 'Steady')
      else meter(360, noise, noise < 0.35 ? '#5fa86e' : noise < 0.75 ? '#ffc04a' : '#ff4a2c', noise < 0.35 ? (this.mic.live ? 'Noise: your room counts' : 'Noise: hardly any') : noise < 0.75 ? 'Noise: too much' : 'Noise: they can hear you')
      meter(692, run.grandeur, '#ffe2a0', show.breathing ? 'Breathing' : this.ready ? 'Both hands up!' : 'Breath')
    })
  }

  private drawLamp(lamp: Lamp | null, now: number) {
    if (lamp) this.boards.lamp.mesh.position.copyFromFloats(...NIGHT_BOARDS.lamp.at(this.standing, lamp))
    this.boards.lamp.mesh.visibility = lamp === 'road' && !this.gentle ? 0.82 + 0.18 * Math.sin(now / 90) * Math.sin(now / 37) : 1
    this.board('lamp', lamp ?? '', (c, w) => {
      const { color } = LAMPS[lamp!], middle = w / 2, heart = lamp === 'moon' ? 44 : lamp === 'exit' ? 30 : 16
      const glow = c.createRadialGradient(middle, middle, heart * 0.6, middle, middle, middle)
      glow.addColorStop(0, color + '90'); glow.addColorStop(0.35, color + '2c'); glow.addColorStop(1, color + '00')
      c.fillStyle = glow; c.fillRect(0, 0, w, w)
      c.fillStyle = color
      if (lamp === 'exit') { c.font = 'bold 40px sans-serif'; c.fillText('EXIT', middle, middle + 2) }
      else { c.beginPath(); c.arc(middle, middle, heart, 0, Math.PI * 2); c.fill() }
    })
  }
  private drawPoster(now: number) {
    this.boards.poster.mesh.position.copyFromFloats(...NIGHT_BOARDS.poster.at(this.standing))
    const { act, until } = this.title
    // The next act's painting is fetched while this one plays.
    const next = Math.min(MOVEMENTS.length, act + 1)
    if (act && now > until) this.hooks.picture(`act-${next}` as NamPicture)
    const image = act && now < until ? this.hooks.picture(`act-${act}` as NamPicture) : null
    this.board('poster', image ? 'act' + act : '', (c, w, h) => {
      fillWith(c, image!, 0, 0, w, h)
      c.strokeStyle = '#f2c063'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8)
    })
  }

  dispose() {
    this.stop()
    this.world.dispose()
    for (const one of this.owned) one.dispose()
    this.root.dispose(false, false)
  }
}
