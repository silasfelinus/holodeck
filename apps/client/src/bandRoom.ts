// The Band Stage (owner direction 2026-12-21): a room south of the launch hub
// with working instruments that all play off one beat. Each can be played
// live (hit a pad, touch a key, point and pull the trigger) or set to auto,
// and the programming screen on the far wall sets and shows it all. Sound is
// made in the headset (bandAudio.ts); nothing is sent to the server.
import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { AbstractMesh, Node, PickingInfo, Ray, Scene } from '@babylonjs/core'
import { autoEvents } from '../../../packages/band/auto.ts'
import { nextBarStep, retime, stepAt, stepPosition, stepSeconds, stepTime, stepsDue, stepsPerBar } from '../../../packages/band/clock.ts'
import { finishRecording, holdNote, loopEventsAt, recordNote, recordingDone, startRecording } from '../../../packages/band/loop.ts'
import type { LoopRecording } from '../../../packages/band/loop.ts'
import { DRUM_VOICES, voiceSound } from '../../../packages/band/kits.ts'
import type { DrumVoice } from '../../../packages/band/kits.ts'
import { editSong, songName } from '../../../packages/band/edit.ts'
import { INSTRUMENT_LABELS, MAX_LOOP_LAYERS, MIC_EFFECTS, defaultSong, parseSong } from '../../../packages/band/song.ts'
import type { Instrument, InstrumentKind, Song } from '../../../packages/band/song.ts'
import { chordAtBar, degreeChord, romanNumeral, ukeShape } from '../../../packages/band/theory.ts'
import { laneFromStick, laneNotes, makeChart, runFinished, runResult, startRun, trainerHit, trainerTick } from '../../../packages/band/trainer.ts'
import type { TrainerLevel, TrainerRun } from '../../../packages/band/trainer.ts'
import { clampBpm } from '../../../packages/band/clock.ts'
import type { Transport } from '../../../packages/band/clock.ts'
import type { NamPicture } from '../../../packages/media-catalog/hero-pictures.ts'
import { BandAudio } from './bandAudio.ts'
import { BandMic, MIC_EFFECT_LABELS } from './bandMic.ts'
import { BandHighway } from './bandHighway.ts'
import { BandSongClient } from './bandSongs.ts'
import type { SongShelf } from '../../../packages/band/shelf.ts'
import type { HeldNote } from './bandAudio.ts'
import { SCREEN, playheadRect, screenActionAt, screenLayout, shownPart } from './bandScreenLayout.ts'
import type { BandTab, ScreenLayout, ScreenView } from './bandScreenLayout.ts'
import { FRONT, KEYBED, KEYBED_WIDTH, LOOPER_PANEL, MIC_HEAD, STAGE_SCREEN, STATIONS, keyAt, keyCentres, looperButtonAt, padFor, padVoice } from './bandStageLayout.ts'
import type { StationId } from './bandStageLayout.ts'
import { BAND_STAGE, bandStagePoint } from './spaceLayout.ts'
import { BandRig } from './bandRig.ts'
import type { RigPlay, RigTip } from './bandRig.ts'
import { RigAccount } from './bandRigStore.ts'
import { RIG_SPOT, RIG_STATIONS, toStation } from './bandRigLayout.ts'
import { WHITE_KEYS, keyMiddles, toPart } from '../../../packages/band/rig.ts'
import type { DrumPart, PadHit, RigStation } from '../../../packages/band/rig.ts'
import { BandPlayAlong } from './bandPlayAlong.ts'
import type { HitBy } from './bandPlayAlong.ts'
import { GearInput } from './gearInput.ts'
import { KIT_NOTES } from '../../../packages/band/gear.ts'
import type { GearEvent } from '../../../packages/band/gear.ts'
import { FINGER_STROKE, STICK_STROKE, StrokeFinder, padStruck, strikeVelocity } from '../../../packages/band/motion.ts'
import type { Strike } from '../../../packages/band/motion.ts'
import { HeroStage } from './heroStage.ts'
import type { OwnTrack } from './heroStage.ts'

type Vec3 = [number, number, number]
type Side = 'left' | 'right'
export type BandTip = { side: Side; position: Vector3; rotation?: Quaternion | null; /** A hand closed round a stick. */ stick?: boolean; end?: Vector3; fingertips?: Vector3[] }
/** The right controller while a lead instrument (sax or accordion) is in hand. */
export type LeadInput = { x: number; y: number; trigger: number; putDown: boolean }

/** Where the player stands over the stage: a turn (radians, clockwise from above) about a world point, then a step across the floor. */
export type PlayerPlace = {
  move(station: RigStation, turn: number, about: Vec3, step: Vec3): void
  canReturn(station: RigStation): boolean
  comeBack(station: RigStation): void
}

const LOOKAHEAD = 0.12
const SAVE_KEY = 'holodeck-band-song-v1'
const CURRENT_KEY = 'holodeck-band-song-id-v1'
const PALETTE = {
  rug: '#1c2342', stand: '#454b59', black: '#1b1b1f', synth: '#cfe0ff',
  brass: '#e0b04a', bellows: '#b8323b', flash: '#9fd0ff', label: '#0d1630', accent: '#4f9dff',
} as const

function surface(scene: Scene, name: string, hex: string, glow = 0) {
  const material = new StandardMaterial('band-' + name, scene)
  material.diffuseColor = Color3.FromHexString(hex)
  material.specularColor = new Color3(0.15, 0.15, 0.15)
  if (glow) material.emissiveColor = Color3.FromHexString(hex).scale(glow)
  return material
}

function loadSong(): Song {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (raw) return parseSong(JSON.parse(raw))
  } catch { /* a bad or missing save starts the default band */ }
  return defaultSong()
}

export class BandRoom {
  private readonly audio = new BandAudio()
  private readonly root: TransformNode
  private readonly toLocal = Matrix.Identity()
  private readonly meshes: AbstractMesh[] = []
  private readonly textures: DynamicTexture[] = []
  private song: Song = loadSong()
  private view: ScreenView
  private layout: ScreenLayout
  private readonly screen: Mesh
  private readonly screenTexture: DynamicTexture
  private readonly playhead: Mesh
  /** The drums, the keyboard and the ukulele, laid out like the real ones. */
  private readonly rig: BandRig
  private readonly rigAccount = new RigAccount(saved => this.rig.adopt(saved))
  /** Real drums and a real keyboard, played into the game (gearInput.ts). */
  private readonly gear = new GearInput(event => this.gearPlayed(event), () => this.rig.draw())
  private readonly along: BandPlayAlong
  /** The player's own hands: a stroke finder for each stick or first finger, and one for every fingertip over the keys. */
  private readonly sticks = { left: new StrokeFinder(STICK_STROKE), right: new StrokeFinder(STICK_STROKE) }
  private readonly presses = { left: Array.from({ length: 5 }, () => new StrokeFinder(FINGER_STROKE)), right: Array.from({ length: 5 }, () => new StrokeFinder(FINGER_STROKE)) }
  private readonly struck = { left: -Infinity, right: -Infinity }
  private readonly grips = { left: false, right: false }
  private handsAt = -Infinity
  private account: { origin: string; bearer: string } | null = null
  /** Moves the player so the drawn instruments lie over the real ones; main.ts connects it to the headset. */
  player: PlayerPlace = { move: () => {}, canReturn: () => false, comeBack: () => {} }
  private readonly keybeds: { station: 'synth'; corner: Vec3; whites: Mesh; blacks: Mesh; lit: Mesh[] }[] = []
  private readonly ukeChords: Mesh
  private readonly ukeChordTexture: DynamicTexture
  private readonly leads = new Map<'sax' | 'accordion', Mesh>()
  /** The sax and accordion as they look in the hand, built at the origin and carried by the controller while held. */
  private readonly inHand = new Map<'sax' | 'accordion', Mesh>()
  private hand: Node | null = null
  private readonly micHead: Mesh
  private readonly micLight: Mesh
  private readonly micPanel: Mesh
  private readonly micPanelTexture: DynamicTexture
  private readonly looperPanel: Mesh
  private readonly looperTexture: DynamicTexture
  private readonly mic = new BandMic()
  private recording: LoopRecording | null = null
  private looperDrawn = ''
  /** Where each held live note started, for the looper. */
  private readonly heldStarts = new Map<string, { position: number; part: string; note: number }>()
  private readonly highway: BandHighway
  private readonly hero: HeroStage
  /** Hands and tools that stay in sight during Nam Edition; main.ts connects them. */
  hands: () => Node[] = () => []
  /** Paintings for the theatre; main.ts connects them. */
  picture: (name: NamPicture) => ImageBitmap | null = () => null
  /** The track open in Music, for playing the cowbell along to; main.ts connects it. */
  ownTrack: { current(): OwnTrack | null; pause(): void } = { current: () => null, pause: () => {} }
  /** Trainer settings, the run under way (or just finished), and its first step on the band's clock. */
  private trainer: { kind: 'sax' | 'accordion'; level: TrainerLevel; speed: number; loop: boolean; best: Partial<Record<string, number>> } =
    { kind: 'sax', level: 'easy', speed: 0.75, loop: false, best: {} }
  private run: TrainerRun | null = null
  private readonly songs = new BandSongClient()
  private shelf: SongShelf | null = null
  private shelfBusy = false
  private shelfPage = 0
  private confirmDelete: string | null = null
  private currentId: string | null = (() => { try { return localStorage.getItem(CURRENT_KEY) } catch { return null } })()
  private runStart = 0
  private training = false
  private readonly signs = new Map<StationId, { mesh: Mesh; texture: DynamicTexture; drawn: string }>()
  private playing = false
  private origin = 0
  private scheduledUntil = 0
  private metronome = false
  private shownBar = -1
  private drawnKey = ''
  /** Live notes held by a touch or a trigger, by source. */
  private readonly held = new Map<string, { note: HeldNote | null; station: 'keys' | 'synth'; key: number }>()
  private readonly lastTip = new Map<Side, { local: Vec3; at: number }>()
  private readonly lastPadHit = new Map<string, number>()
  private ukeChord: number | null = null
  private lead: { kind: 'sax' | 'accordion'; part: string; lane: number; note: HeldNote | null } | null = null
  private inside = false
  private status = 'Press Play, or play any instrument.'

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly haptic: (side: Side, strength: number) => void = () => {}) {
    this.root = new TransformNode('band-stage', scene)
    this.root.position.copyFromFloats(...bandStagePoint([0, 0, 0]))
    this.root.rotation.y = BAND_STAGE.yaw
    this.root.computeWorldMatrix(true)
    this.root.getWorldMatrix().invertToRef(this.toLocal)
    this.view = { tab: 'mix', song: this.song, selected: {}, playing: false, metronome: false, bar: 0, drumView: 'grid', status: this.status, nameCounter: Math.floor(Math.random() * 144) }
    this.layout = screenLayout(this.view)

    const statics = new Map<string, { hex: string; glow: number; meshes: Mesh[] }>()
    const add = (material: keyof typeof PALETTE, mesh: Mesh, glow = 0) => {
      mesh.parent = this.root
      const group = statics.get(material) ?? { hex: PALETTE[material], glow, meshes: [] }
      group.meshes.push(mesh)
      statics.set(material, group)
    }
    const box = (name: string, size: Vec3, at: Vec3) => {
      const mesh = MeshBuilder.CreateBox('band-' + name, { width: size[0], height: size[1], depth: size[2] }, scene)
      mesh.position.copyFromFloats(...at)
      return mesh
    }
    const cyl = (name: string, diameter: number, height: number, at: Vec3) => {
      const mesh = MeshBuilder.CreateCylinder('band-' + name, { diameter, height, tessellation: 20 }, scene)
      mesh.position.copyFromFloats(...at)
      return mesh
    }
    // A stage rug under the instruments, and a low riser line in front of the screen.
    add('rug', box('rug', [13, 0.02, 3.4], [0.45, 0.011, 6.1]))
    add('accent', box('screen-trim', [STAGE_SCREEN.width + 0.24, 0.08, 0.06], [0, STAGE_SCREEN.center[1] - STAGE_SCREEN.height / 2 - 0.08, STAGE_SCREEN.center[2]]), 0.6)

    // The drums, the keyboard and the ukulele: the owner's own, movable (bandRig.ts).
    this.rig = new BandRig(scene, this.root, canvas, {
      haptic: (side, strength) => this.haptic(side, strength),
      move: (station, move) => {
        const world = this.root.getWorldMatrix(), about = Vector3.TransformCoordinates(new Vector3(...RIG_SPOT[station]), world), step = Vector3.TransformNormal(new Vector3(move.dx, 0, move.dz), world)
        this.player.move(station, move.turn, [about.x, about.y, about.z], [step.x, 0, step.z])
      },
      canReturn: station => this.player.canReturn(station),
      comeBack: station => this.player.comeBack(station),
      saved: saved => this.rigAccount.save(saved),
      head: () => { const eyes = this.scene.activeCamera?.globalPosition; return eyes ? this.local(eyes) : [...RIG_SPOT.drums] },
      play: station => this.along.view(station),
      playAct: (station, action) => this.along.act(station, action),
    })
    this.along = new BandPlayAlong(scene, this.rig, {
      song: () => this.song,
      begin: (station, speed, countIn) => this.beginAlong(station, speed, countIn),
      end: () => this.stopTrainer(''),
      pace: (speed, at) => {
        if (!this.training || this.scheduledUntil > at - 0.01) return null
        this.turn = { speed, at }
        return { ...this.song.transport, bpm: clampBpm(this.song.transport.bpm * speed) }
      },
      cue: (part, at) => this.cue(part, at),
      now: () => this.audio.now(),
      latency: () => this.audio.latency(),
      askGear: station => void this.gear.ask(station),
      hands: () => performance.now() - this.handsAt < 3000,
      gear: station => {
        const way = this.gear.way(station), canAsk = this.gear.canAsk(station)
        if (station === 'uke') return { canAsk, way: !way ? null : way === 'here' ? 'Listening through this microphone. Headphones keep the band out of it.' : 'Your ukulele is heard through the computer.',
          hint: canAsk ? 'Press Listen to it, and this device\'s microphone hears your real one. Or strum this one.' : 'Strum this one, or plug the real one into a computer and open ' + location.host + '/gear.html there.' }
        const its = station === 'drums' ? 'Your kit' : 'Your keyboard'
        const far = this.gear.pageOpen ? 'The instruments page is open, but it does not see this one yet.' : 'To play it on the real one, plug it into a computer by USB and open ' + location.host + '/gear.html there.'
        return { way: way ? its + ' is connected' + (way === 'computer' ? ' through the computer.' : ' right here.') : null, canAsk,
          hint: this.gear.signedIn || this.gear.ports.names.length ? far : 'Play it with your hands. To play it on the real one, sign in to Kind Robots first.' }
      },
    })

    // The synth: a two-octave keybed on a stand.
    for (const station of ['synth'] as const) {
      const [sx, , sz] = STATIONS[station]
      const corner: Vec3 = [sx - KEYBED_WIDTH / 2, KEYBED.height, sz - KEYBED.whiteDepth / 2]
      add('stand', box(station + '-case', [KEYBED_WIDTH + 0.12, 0.08, KEYBED.whiteDepth + 0.12], [sx, KEYBED.height - 0.06, sz + 0.02]))
      add('stand', box(station + '-leg-l', [0.05, KEYBED.height - 0.1, 0.05], [sx - KEYBED_WIDTH / 2 + 0.05, (KEYBED.height - 0.1) / 2, sz]))
      add('stand', box(station + '-leg-r', [0.05, KEYBED.height - 0.1, 0.05], [sx + KEYBED_WIDTH / 2 - 0.05, (KEYBED.height - 0.1) / 2, sz]))
      add('accent', box('synth-panel', [KEYBED_WIDTH + 0.12, 0.1, 0.06], [sx, KEYBED.height + 0.04, sz + KEYBED.whiteDepth / 2 + 0.05]), 0.5)
      const whiteMeshes: Mesh[] = [], blackMeshes: Mesh[] = []
      keyCentres().forEach(k => {
        if (k.black) blackMeshes.push(box('key', [KEYBED.blackWidth, 0.03, KEYBED.blackDepth], [corner[0] + k.x, corner[1] + 0.018, corner[2] + KEYBED.whiteDepth - KEYBED.blackDepth / 2]))
        else whiteMeshes.push(box('key', [KEYBED.whiteWidth - 0.004, 0.02, KEYBED.whiteDepth], [corner[0] + k.x, corner[1], corner[2] + KEYBED.whiteDepth / 2]))
      })
      for (const m of [...whiteMeshes, ...blackMeshes]) m.parent = this.root
      const whites = Mesh.MergeMeshes(whiteMeshes, true, true, undefined, false, false)!
      const blacks = Mesh.MergeMeshes(blackMeshes, true, true, undefined, false, false)!
      whites.name = 'band-' + station + '-whites'; blacks.name = 'band-' + station + '-blacks'
      whites.material = surface(scene, station + '-whites', PALETTE.synth)
      blacks.material = surface(scene, station + '-blacks', PALETTE.black)
      const lit = Array.from({ length: 6 }, () => {
        const m = box('key-lit', [KEYBED.whiteWidth - 0.008, 0.005, KEYBED.whiteDepth * 0.6], [0, 0, 0])
        m.parent = this.root
        m.material = surface(scene, 'key-lit', PALETTE.flash, 1)
        m.isPickable = false
        m.setEnabled(false)
        this.meshes.push(m)
        return m
      })
      this.meshes.push(whites, blacks)
      this.keybeds.push({ station, corner, whites, blacks, lit })
    }

    // The ukulele's chord panel, beside it so the neck stays in view.
    const [ux, , uz] = STATIONS.uke
    this.ukeChordTexture = new DynamicTexture('band-uke-chords', { width: 512, height: 128 }, scene, true)
    this.textures.push(this.ukeChordTexture)
    this.ukeChords = MeshBuilder.CreatePlane('band-uke-chords', { width: 0.8, height: 0.2 }, scene)
    this.ukeChords.parent = this.root
    this.ukeChords.position.copyFromFloats(ux + 0.68, 1.4, uz + 0.1)
    const chordMaterial = new StandardMaterial('band-uke-chords', scene)
    chordMaterial.emissiveTexture = this.ukeChordTexture
    chordMaterial.diffuseColor = Color3.Black()
    chordMaterial.disableLighting = true
    this.ukeChords.material = chordMaterial
    this.meshes.push(this.ukeChords)

    // Sax and accordion on stands: point and pull the trigger to pick one up.
    const [ax, , az] = STATIONS.sax
    const sax = [cyl('sax-tube', 0.07, 0.55, [ax, 1.15, az]), cyl('sax-bell', 0.16, 0.12, [ax + 0.06, 0.88, az]), cyl('sax-neck', 0.03, 0.2, [ax - 0.04, 1.48, az])]
    for (const m of sax) m.parent = this.root
    add('stand', cyl('sax-stand', 0.05, 0.8, [ax, 0.4, az + 0.1]))
    const [cx, , cz] = STATIONS.accordion
    const accordion = [box('accordion-bellows', [0.34, 0.3, 0.2], [cx, 1.1, cz]), box('accordion-keys', [0.06, 0.32, 0.22], [cx - 0.2, 1.1, cz]), box('accordion-buttons', [0.06, 0.32, 0.22], [cx + 0.2, 1.1, cz])]
    for (const m of accordion) m.parent = this.root
    add('stand', cyl('accordion-stand', 0.05, 0.92, [cx, 0.46, cz + 0.1]))
    for (const [kind, parts, hex] of [['sax', sax, PALETTE.brass], ['accordion', accordion, PALETTE.bellows]] as const) {
      const merged = Mesh.MergeMeshes(parts, true, true, undefined, false, false)!
      merged.name = 'band-' + kind
      merged.material = surface(scene, kind, hex, 0.1)
      merged.isPickable = true
      this.meshes.push(merged)
      this.leads.set(kind, merged)
    }

    // The microphone: a stand with the mic on top (point and pull the trigger to switch it on) and the voice panel below it.
    const [mx, , mz] = FRONT.mic
    add('stand', cyl('mic-pole', 0.03, MIC_HEAD.height - 0.1, [mx, (MIC_HEAD.height - 0.1) / 2, mz]))
    add('stand', cyl('mic-base', 0.36, 0.03, [mx, 0.015, mz]))
    this.micHead = MeshBuilder.CreateSphere('band-mic-head', { diameter: MIC_HEAD.radius * 2 + 0.04, segments: 12 }, scene)
    this.micHead.parent = this.root
    this.micHead.position.copyFromFloats(mx, MIC_HEAD.height, mz)
    this.micHead.material = surface(scene, 'mic-head', '#9aa3b5', 0.1)
    this.micLight = MeshBuilder.CreateSphere('band-mic-light', { diameter: 0.05, segments: 8 }, scene)
    this.micLight.parent = this.root
    this.micLight.position.copyFromFloats(mx, MIC_HEAD.height - 0.1, mz - 0.03)
    this.micLight.material = surface(scene, 'mic-light', '#ff4d6d', 1)
    this.micLight.isPickable = false
    this.micLight.setEnabled(false)
    this.micPanelTexture = new DynamicTexture('band-mic-panel', { width: 512, height: 128 }, scene, true)
    this.textures.push(this.micPanelTexture)
    this.micPanel = MeshBuilder.CreatePlane('band-mic-panel', { width: 0.8, height: 0.2 }, scene)
    this.micPanel.parent = this.root
    this.micPanel.position.copyFromFloats(mx, 1.2, mz + 0.05)
    this.micPanel.material = this.panelMaterial('mic-panel', this.micPanelTexture)
    // The looping kit: a desk with a tilted touch panel.
    const [lx, , lz] = FRONT.looper
    add('stand', box('looper-desk', [LOOPER_PANEL.width + 0.1, 0.06, 0.5], [lx, LOOPER_PANEL.height0 - 0.1, lz + 0.05]))
    add('stand', box('looper-leg', [0.08, LOOPER_PANEL.height0 - 0.13, 0.08], [lx, (LOOPER_PANEL.height0 - 0.13) / 2, lz + 0.05]))
    this.looperTexture = new DynamicTexture('band-looper-panel', { width: 512, height: 256 }, scene, true)
    this.textures.push(this.looperTexture)
    this.looperPanel = MeshBuilder.CreatePlane('band-looper-panel', { width: LOOPER_PANEL.width, height: LOOPER_PANEL.height }, scene)
    this.looperPanel.parent = this.root
    this.looperPanel.position.copyFromFloats(lx, LOOPER_PANEL.height0, lz + 0.05)
    // Tilted back like a desk surface, still facing the player.
    this.looperPanel.rotation.x = LOOPER_PANEL.tilt
    this.looperPanel.material = this.panelMaterial('looper-panel', this.looperTexture)
    this.meshes.push(this.micHead, this.micLight, this.micPanel, this.looperPanel)
    this.highway = new BandHighway(scene, this.root)
    this.hero = new HeroStage(scene, this.root, canvas, {
      context: () => { this.startAudio(); return this.audio.start() },
      hush: () => { if (this.playing) this.stop() },
      haptic: (side, strength) => this.haptic(side, strength),
      track: () => this.ownTrack.current(),
      pauseMusic: () => this.ownTrack.pause(),
      hands: () => this.hands(),
      picture: name => this.picture(name),
    })

    // In-hand copies: small enough to hold, pointing away from the palm, with a reminder of the controls.
    const hint = new DynamicTexture('band-hand-hint', { width: 512, height: 128 }, scene, true)
    this.textures.push(hint)
    {
      const ctx = hint.getContext() as CanvasRenderingContext2D
      ctx.fillStyle = 'rgba(13,22,48,0.92)'
      ctx.fillRect(0, 0, 512, 128)
      ctx.fillStyle = '#f4f7fb'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.font = 'bold 30px sans-serif'
      ctx.fillText('Stick: note · Trigger: play', 256, 40, 496)
      ctx.fillStyle = '#ffd166'
      ctx.fillText('A: put it down', 256, 90, 496)
      hint.update(true)
    }
    const hintMaterial = this.panelMaterial('hand-hint', hint)
    for (const [kind, hex] of [['sax', PALETTE.brass], ['accordion', PALETTE.bellows]] as const) {
      const parts = kind === 'sax'
        ? [cyl('hand-sax-tube', 0.05, 0.36, [0, 0, 0.1]), cyl('hand-sax-bell', 0.11, 0.08, [0.04, -0.17, 0.1]), cyl('hand-sax-neck', 0.022, 0.12, [-0.02, 0.22, 0.1])]
        : [box('hand-accordion-bellows', [0.24, 0.2, 0.14], [0, 0, 0.1]), box('hand-accordion-keys', [0.04, 0.22, 0.15], [-0.14, 0, 0.1]), box('hand-accordion-buttons', [0.04, 0.22, 0.15], [0.14, 0, 0.1])]
      const merged = Mesh.MergeMeshes(parts, true, true, undefined, false, false)!
      merged.name = 'band-hand-' + kind
      merged.material = surface(scene, 'hand-' + kind, hex, 0.25)
      merged.isPickable = false
      merged.checkCollisions = false
      // The sax lies along the controller, bell down; the accordion sits across the hand.
      if (kind === 'sax') merged.rotation.x = Math.PI / 2.4
      const label = MeshBuilder.CreatePlane('band-hand-hint-' + kind, { width: 0.2, height: 0.05 }, scene)
      label.parent = merged
      label.position.set(0, kind === 'sax' ? 0.3 : 0.17, 0.1)
      label.billboardMode = Mesh.BILLBOARDMODE_ALL
      label.material = hintMaterial
      label.isPickable = false
      merged.setEnabled(false)
      this.meshes.push(merged, label)
      this.inHand.set(kind, merged)
    }

    for (const [name, group] of statics) {
      const merged = Mesh.MergeMeshes(group.meshes, true, true, undefined, false, false)
      if (!merged) continue
      merged.name = 'band-static-' + name
      merged.material = surface(scene, name, group.hex, group.glow)
      merged.isPickable = false
      this.meshes.push(merged)
    }

    // Station signs.
    for (const station of Object.keys(STATIONS) as StationId[]) {
      const texture = new DynamicTexture('band-sign-' + station, { width: 512, height: 96 }, scene, true)
      const mesh = MeshBuilder.CreatePlane('band-sign-' + station, { width: 1.1, height: 0.2 }, scene)
      mesh.parent = this.root
      const [x, , z] = STATIONS[station]
      mesh.position.copyFromFloats(x, 1.95, z + 0.35)
      const material = new StandardMaterial('band-sign-' + station, scene)
      material.emissiveTexture = texture
      material.diffuseColor = Color3.Black()
      material.disableLighting = true
      mesh.material = material
      mesh.isPickable = false
      this.signs.set(station, { mesh, texture, drawn: '' })
      this.textures.push(texture)
      this.meshes.push(mesh)
    }

    // The programming screen and its playhead.
    this.screenTexture = new DynamicTexture('band-screen', { width: SCREEN.width, height: SCREEN.height }, scene, true)
    this.textures.push(this.screenTexture)
    this.screen = MeshBuilder.CreatePlane('band-screen', { width: STAGE_SCREEN.width, height: STAGE_SCREEN.height }, scene)
    this.screen.parent = this.root
    this.screen.position.copyFromFloats(...STAGE_SCREEN.center)
    const screenMaterial = new StandardMaterial('band-screen', scene)
    screenMaterial.emissiveTexture = this.screenTexture
    screenMaterial.diffuseColor = Color3.Black()
    screenMaterial.disableLighting = true
    this.screen.material = screenMaterial
    this.screen.isPickable = true
    this.playhead = MeshBuilder.CreatePlane('band-playhead', { width: 1, height: 1 }, scene)
    this.playhead.parent = this.screen
    this.playhead.position.z = -0.01
    const playheadMaterial = new StandardMaterial('band-playhead', scene)
    playheadMaterial.emissiveColor = Color3.FromHexString(PALETTE.flash)
    playheadMaterial.diffuseColor = Color3.Black()
    playheadMaterial.disableLighting = true
    playheadMaterial.alpha = 0.28
    this.playhead.material = playheadMaterial
    this.playhead.isPickable = false
    this.playhead.setEnabled(false)
    this.meshes.push(this.screen, this.playhead)
    for (const mesh of this.meshes) mesh.checkCollisions = false
    this.redraw()
    this.drawUkeChords()
    this.drawSigns()
    this.drawMicPanel()
    this.drawLooper()
    canvas.dataset.bandStage = 'ready'
  }

  /** The band's tempo: slowed while a trainer runs at a practice speed. */
  private transport(): Transport {
    const t = this.song.transport
    return this.training && this.speed !== 1 ? { ...t, bpm: clampBpm(t.bpm * this.speed) } : t
  }
  /** The share of the song's tempo a practice runs at. */
  private speed = 1
  /** The speed a practice goes on at from this audio time, which is a bar line. */
  private turn: { speed: number; at: number } | null = null
  private panelMaterial(name: string, texture: DynamicTexture) {
    const material = new StandardMaterial('band-' + name, this.scene)
    material.emissiveTexture = texture
    material.diffuseColor = Color3.Black()
    material.disableLighting = true
    material.backFaceCulling = false
    return material
  }

  // ---- What other parts of the page read ----
  get leadActive() { return this.lead !== null }
  get isPlaying() { return this.playing || this.hero.playing }
  /** A song played for points, and not the band's own playing. */
  get inPlay() { return this.hero.playing }
  get nightOn() { return this.hero.nightOn }
  /** The band's sound for the sky's music pulse, while anything plays. */
  pulseSource(): { node: AnalyserNode; position: number } | null {
    const node = this.hero.analyser() ?? this.audio.analyser()
    if (!node || !this.audio.running) return null
    return { node, position: this.audio.now() }
  }

  // ---- Helpers ----
  private part(kind: InstrumentKind): Instrument | undefined { return shownPart(this.view, kind) }
  private local(world: Vector3): Vec3 {
    const v = Vector3.TransformCoordinates(world, this.toLocal)
    return [v.x, v.y, v.z]
  }
  private localTurn(world: Quaternion | null | undefined) {
    return world ? Quaternion.Inverse(this.root.absoluteRotationQuaternion).multiply(world) : null
  }
  private set(song: Song) {
    const before = this.song
    this.song = song
    if (this.playing && before.transport.bpm !== song.transport.bpm) {
      const now = this.audio.now()
      const scale = (t: Transport): Transport => this.training && this.speed !== 1 ? { ...t, bpm: clampBpm(t.bpm * this.speed) } : t
      this.origin = retime(this.origin, now, scale(before.transport), scale(song.transport))
      this.scheduledUntil = now
      // A trainer's notes follow the band's clock: start the run again from the next bar.
      if (this.training) this.stopTrainer('The tempo changed, so the trainer stopped.')
    }
    if (this.training && (before.key.root !== song.key.root || before.key.mode !== song.key.mode || before.progression !== song.progression)) this.stopTrainer('The song changed, so the trainer stopped.')
    if (this.playing && before.transport.beatsPerBar !== song.transport.beatsPerBar) {
      // A new meter starts at the next bar line of the new grid.
      this.origin = this.audio.now() + 0.05
      this.scheduledUntil = this.origin - 0.001
    }
    for (const part of before.instruments) if (!song.instruments.some(p => p.id === part.id)) this.audio.dropPart(part.id)
    this.syncLevels()
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(song)) } catch { /* storage is optional */ }
    this.redraw()
    this.drawUkeChords()
    this.drawSigns()
    this.drawMicPanel()
    this.drawLooper()
    const mic = this.part('mic')
    if (this.mic.live && mic?.kind === 'mic' && this.audio.started) this.mic.setEffect(this.audio.start(), this.audio.bus(mic.id), mic.effect, song.transport.bpm)
    if (this.mic.live && !mic) this.closeMic()
  }
  private syncLevels() {
    if (!this.audio.started) return
    for (const part of this.song.instruments) this.audio.setPart(part.id, part.volume, part.muted)
  }
  private say(status: string) { this.status = status; this.redraw() }
  private currentBar(): number {
    if (!this.playing) return Math.max(0, this.shownBar)
    return Math.max(0, Math.floor(stepAt(this.origin, this.audio.now(), this.transport()) / stepsPerBar(this.transport())))
  }
  /** The band's place in steps, fractional; before Play it is -1. */
  private position(): number {
    return this.playing ? stepPosition(this.origin, this.audio.now(), this.transport()) : -1
  }
  /** A live note, for the looper while it records. */
  private capture(part: string, note: number, velocity: number, length = 1, at = this.audio.now()) {
    if (!this.recording || !this.playing) return
    this.recording = recordNote(this.recording, stepPosition(this.origin, at, this.transport()), part, note, velocity, length)
  }
  private startAudio() {
    const fresh = !this.audio.started
    this.audio.start()
    if (fresh) { this.syncLevels(); this.canvas.dataset.bandAudio = 'on' }
  }

  // ---- Drawing ----
  private redraw() {
    this.view = { ...this.view, song: this.song, playing: this.playing, metronome: this.metronome, bar: this.currentBar(), status: this.status,
      mic: { available: BandMic.available(), live: this.mic.live },
      recording: this.recording ? { looper: this.recording.looper, waiting: this.position() < this.recording.startStep } : null,
      holding: this.lead?.kind ?? null,
      shelf: { connected: this.songs.connected, busy: this.shelfBusy, songs: (this.shelf?.songs ?? []).map(s => ({ id: s.id, name: s.song.name, savedAt: s.savedAt })),
        currentId: this.currentId, page: this.shelfPage, confirm: this.confirmDelete },
      trainer: { kind: this.trainer.kind, level: this.trainer.level, speed: this.trainer.speed, loop: this.trainer.loop, running: this.training,
        best: this.trainer.best[this.trainer.kind + ':' + this.trainer.level] ?? null } }
    this.layout = screenLayout(this.view)
    const ctx = this.screenTexture.getContext() as CanvasRenderingContext2D
    const { width, height } = SCREEN
    ctx.fillStyle = '#0a1022'
    ctx.fillRect(0, 0, width, height)
    const color = { muted: '#8f9bb8', accent: '#7fb8ff', bright: '#f4f7fb' } as const
    const fills = { note: '#7fd1ff', bar: '#1b2950', 'bar-now': '#2f4f9a', string: '#55617f', dot: '#ffd166', meter: '#4f9dff', track: '#141d38' } as const
    for (const s of this.layout.shapes) { ctx.fillStyle = fills[s.color]; ctx.fillRect(s.x, s.y, s.w, s.h) }
    ctx.textBaseline = 'middle'
    for (const b of this.layout.buttons) {
      if (b.style === 'cell') {
        ctx.fillStyle = (b.value ?? 0) >= 0.9 ? '#ffb347' : (b.value ?? 0) > 0 ? '#a06a2c' : b.active ? '#23305a' : '#18213f'
        ctx.fillRect(b.x, b.y, b.w, b.h)
        continue
      }
      ctx.fillStyle = b.disabled ? '#141b30' : b.active ? (b.style === 'go' ? '#2c9c5a' : '#2f6fd6') : b.style === 'danger' ? '#4a1d2a' : b.style === 'go' ? '#1f5f3a' : '#1d2848'
      ctx.fillRect(b.x, b.y, b.w, b.h)
      ctx.strokeStyle = b.active ? '#9fd0ff' : '#33416b'
      ctx.lineWidth = 2
      ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2)
      ctx.fillStyle = b.disabled ? '#5b6680' : '#f4f7fb'
      ctx.textAlign = 'center'
      ctx.font = (b.style === 'tab' ? 'bold 22px' : b.h >= 60 ? 'bold 28px' : '21px') + ' sans-serif'
      ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.w - 8)
    }
    for (const t of this.layout.texts) {
      ctx.fillStyle = color[t.color ?? 'bright']
      ctx.textAlign = t.align ?? 'left'
      ctx.font = (t.size >= 30 ? 'bold ' : '') + t.size + 'px sans-serif'
      ctx.fillText(t.text, t.x, t.y, 1240)
    }
    this.screenTexture.update(true)
    this.canvas.dataset.bandTab = this.view.tab
    this.canvas.dataset.bandPlaying = String(this.playing)
    this.canvas.dataset.bandSong = JSON.stringify({ bpm: this.song.transport.bpm, key: this.song.key, progression: this.song.progression,
      parts: this.song.instruments.map(i => i.id + ':' + i.mode + (i.muted ? ':muted' : '')) })
  }
  private drawUkeChords() {
    const ctx = this.ukeChordTexture.getContext() as CanvasRenderingContext2D
    ctx.fillStyle = PALETTE.label
    ctx.fillRect(0, 0, 512, 128)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    for (let degree = 1; degree <= 6; degree++) {
      const x = (degree - 1) * 85 + 4
      ctx.fillStyle = this.ukeChord === degree ? '#2f6fd6' : '#1d2848'
      ctx.fillRect(x, 8, 78, 112)
      ctx.fillStyle = '#f4f7fb'
      ctx.font = 'bold 30px sans-serif'
      ctx.fillText(degreeChord(this.song.key, degree).name, x + 39, 50, 74)
      ctx.fillStyle = '#8f9bb8'
      ctx.font = '22px sans-serif'
      ctx.fillText(romanNumeral(this.song.key, degree), x + 39, 92)
    }
    this.ukeChordTexture.update(true)
  }
  private drawSigns() {
    const label: Record<StationId, InstrumentKind> = { drums: 'drums', keys: 'keys', synth: 'synth', uke: 'uke', sax: 'sax', accordion: 'accordion' }
    for (const [station, sign] of this.signs) {
      const part = this.part(label[station])
      const holding = this.lead?.kind === station
      const text = !part ? INSTRUMENT_LABELS[label[station]] + ' · add it on the screen' : INSTRUMENT_LABELS[label[station]] + (holding ? ' · in your hand' : part.mode === 'auto' ? ' · auto' : ' · live') + (part.muted ? ' · muted' : '')
      if (text === sign.drawn) continue
      sign.drawn = text
      const ctx = sign.texture.getContext() as CanvasRenderingContext2D
      ctx.fillStyle = PALETTE.label
      ctx.fillRect(0, 0, 512, 96)
      ctx.fillStyle = part ? '#f4f7fb' : '#7b86a3'
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.font = 'bold 34px sans-serif'
      ctx.fillText(text, 256, 50, 496)
      sign.texture.update(true)
    }
  }
  private drawMicPanel() {
    const ctx = this.micPanelTexture.getContext() as CanvasRenderingContext2D
    const part = this.part('mic')
    ctx.fillStyle = PALETTE.label
    ctx.fillRect(0, 0, 512, 128)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    MIC_EFFECTS.forEach((effect, i) => {
      const x = i * 85 + 4
      ctx.fillStyle = part?.kind === 'mic' && part.effect === effect ? '#2f6fd6' : '#1d2848'
      ctx.fillRect(x, 8, 78, 112)
      ctx.fillStyle = part ? '#f4f7fb' : '#5b6680'
      ctx.font = 'bold 20px sans-serif'
      ctx.fillText(MIC_EFFECT_LABELS[effect], x + 39, 64, 74)
    })
    this.micPanelTexture.update(true)
  }
  private drawLooper() {
    const part = this.part('looper')
    const waiting = this.recording ? this.position() < this.recording.startStep : false
    const key = JSON.stringify([part, this.recording?.looper, waiting])
    if (key === this.looperDrawn) return
    this.looperDrawn = key
    const ctx = this.looperTexture.getContext() as CanvasRenderingContext2D
    ctx.fillStyle = PALETTE.label
    ctx.fillRect(0, 0, 512, 256)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    if (!part || part.kind !== 'looper') {
      ctx.fillStyle = '#7b86a3'; ctx.font = 'bold 30px sans-serif'
      ctx.fillText('Add the looper on the screen', 256, 128)
      this.looperTexture.update(true)
      return
    }
    const recording = this.recording?.looper === part.id
    for (let i = 0; i < 4; i++) {
      const layer = part.layers[i]
      const next = !layer && i === part.layers.length
      const x = i * 128 + 6
      ctx.fillStyle = layer ? (layer.muted ? '#2a3150' : '#2c9c5a') : next && recording ? (waiting ? '#a06a2c' : '#c0392b') : '#1d2848'
      ctx.fillRect(x, 8, 116, 146)
      ctx.fillStyle = '#f4f7fb'
      ctx.font = 'bold 26px sans-serif'
      ctx.fillText(layer ? 'Layer ' + (i + 1) : next ? (recording ? (waiting ? 'Ready' : 'Rec') : 'Record') : '—', x + 58, 64, 110)
      ctx.font = '18px sans-serif'
      ctx.fillStyle = '#c9d2e8'
      ctx.fillText(layer ? (layer.muted ? 'muted' : layer.events.length + ' notes') : next ? (recording ? 'press to stop' : 'next bar') : '', x + 58, 112, 110)
    }
    ctx.fillStyle = '#1d2848'
    ctx.fillRect(6, 166, 244, 82); ctx.fillRect(262, 166, 244, 82)
    ctx.fillStyle = '#f4f7fb'; ctx.font = 'bold 26px sans-serif'
    ctx.fillText('Length: ' + part.bars + (part.bars === 1 ? ' bar' : ' bars'), 128, 207, 236)
    ctx.fillText('Clear all', 384, 207, 236)
    this.looperTexture.update(true)
  }
  private placePlayhead() {
    const step = this.playing ? stepAt(this.origin, this.audio.now(), this.transport()) : -1
    const rect = step >= 0 ? playheadRect(this.view, step) : null
    if (!rect) { this.playhead.setEnabled(false); return }
    const sx = STAGE_SCREEN.width / SCREEN.width, sy = STAGE_SCREEN.height / SCREEN.height
    this.playhead.setEnabled(true)
    this.playhead.scaling.set(rect.w * sx, rect.h * sy, 1)
    this.playhead.position.x = (rect.x + rect.w / 2) * sx - STAGE_SCREEN.width / 2
    this.playhead.position.y = STAGE_SCREEN.height / 2 - (rect.y + rect.h / 2) * sy
  }

  // ---- Playing sounds ----
  private flashPad(voice: DrumVoice) {
    const part = padFor(voice)
    if (part) this.rig.flash(part)
  }
  private hitDrum(voice: DrumVoice, velocity: number, at?: number) {
    const part = this.part('drums')
    if (!part || part.kind !== 'drums') { this.say('The drums are not in this song: add them on the Band tab.'); return }
    this.startAudio()
    this.audio.drum(voice, voiceSound(part.kit, voice, part.tweaks[voice]), at ?? this.audio.now(), velocity, part.id)
    if (at === undefined) { this.flashPad(voice); this.capture(part.id, DRUM_VOICES.indexOf(voice), velocity) }
  }
  /** A pad the game plays for a drummer to follow. The foot's has a knock in it, because a headset's speakers have no bass. */
  private cue(part: DrumPart, at: number) {
    const kit = this.part('drums'), voice = padVoice(part)
    if (part === 'kick') {
      this.audio.drum('kick', { pitch: 110, decay: 0.2, noise: 0.05, tone: 0.4, level: 1 }, at, 1, 'metronome')
      this.audio.drum('high-tom', { pitch: 850, decay: 0.03, noise: 0.35, tone: 0.6, level: 0.5 }, at, 1, 'metronome')
    } else if (kit?.kind === 'drums') this.audio.drum(voice, voiceSound(kit.kit, voice, kit.tweaks[voice]), at, 0.85, 'metronome')
  }
  private keyNote(station: 'keys' | 'synth', key: number): { part: Instrument; midi: number } | null {
    const part = this.part(station)
    if (!part || (part.kind !== 'keys' && part.kind !== 'synth')) return null
    // The keyboard has all 88 keys and names them by their notes; the synth's two octaves are set on the screen.
    return { part, midi: part.kind === 'keys' ? key : 12 * (part.octave + 1) + key }
  }
  private startKey(source: string, station: 'keys' | 'synth', key: number, velocity: number, silent = false) {
    const found = this.keyNote(station, key)
    if (!found) { this.say(INSTRUMENT_LABELS[station] + ' is not in this song: add it on the Band tab.'); return }
    this.startAudio()
    this.stopKey(source)
    const at = this.audio.now()
    const note = silent ? null : found.part.kind === 'synth' ? this.audio.synth(found.part.patch, found.midi, at, velocity, found.part.id)
      : found.part.kind === 'keys' ? this.audio.tone(found.part.sound, found.midi, at, velocity, found.part.id) : null
    this.held.set(source, { note, station, key })
    this.capture(found.part.id, found.midi, velocity)
    if (this.recording) this.heldStarts.set(source, { position: this.position(), part: found.part.id, note: found.midi })
    this.lightKeys()
  }
  private stopKey(source: string) {
    const held = this.held.get(source)
    if (!held) return
    held.note?.release()
    this.held.delete(source)
    const start = this.heldStarts.get(source)
    if (start && this.recording) this.recording = holdNote(this.recording, start.position, start.part, start.note, this.position())
    this.heldStarts.delete(source)
    this.lightKeys()
  }
  private lightKeys() {
    this.rig.lightKeys([...this.held.values()].filter(h => h.station === 'keys').map(h => h.key))
    const keys = keyCentres()
    for (const bed of this.keybeds) {
      const pressed = [...this.held.values()].filter(h => h.station === bed.station).map(h => h.key)
      bed.lit.forEach((mesh, i) => {
        const key = pressed[i]
        if (key === undefined) { mesh.setEnabled(false); return }
        const k = keys[key]!
        mesh.setEnabled(true)
        mesh.position.copyFromFloats(bed.corner[0] + k.x, bed.corner[1] + (k.black ? 0.036 : 0.013), bed.corner[2] + (k.black ? KEYBED.whiteDepth - KEYBED.blackDepth / 2 : KEYBED.whiteDepth * 0.35))
        mesh.scaling.x = k.black ? KEYBED.blackWidth / KEYBED.whiteWidth : 1
      })
    }
  }
  private strum(direction: 'down' | 'up', velocity: number, at?: number, notes?: number[], part = this.part('uke')) {
    if (!part || part.kind !== 'uke') { this.say('The ukulele is not in this song: add it on the Band tab.'); return }
    this.startAudio()
    const bar = this.currentBar()
    const chord = this.ukeChord ? degreeChord(this.song.key, this.ukeChord) : chordAtBar(this.song.key, this.song.progression, bar)
    const strings = notes ?? ukeShape(chord).notes
    const order = direction === 'down' ? strings : [...strings].reverse()
    const start = at ?? this.audio.now()
    order.forEach((midi, i) => this.audio.pluck(midi, start + i * 0.014, velocity * (1 - i * 0.05), part.id))
    if (at === undefined) for (const midi of strings) this.capture(part.id, midi, velocity, 2)
  }
  private scheduleStep(step: number) {
    const t = this.transport()
    const at = stepTime(this.origin, step, t)
    const length = stepSeconds(t)
    // A practice is counted in; a drummer keeps the click, since the drums are theirs.
    if ((this.metronome || (this.training && (step < this.runStart || this.along.playing === 'drums'))) && step % 4 === 0) {
      const downbeat = step % stepsPerBar(t) === 0
      this.audio.drum('hat', { pitch: downbeat ? 2600 : 1800, decay: 0.03, noise: 0, tone: 1, level: downbeat ? 0.5 : 0.3 }, at, 1, 'metronome')
    }
    for (const event of loopEventsAt(this.song, step)) this.playLooped(event.part, event.note, event.velocity, event.length, at)
    for (const part of this.song.instruments) {
      if ((this.lead && this.lead.part === part.id) || this.along.playing === part.kind) continue
      for (const event of autoEvents(this.song, part, step)) {
        if (event.voice) {
          if (part.kind === 'drums') this.audio.drum(event.voice, voiceSound(part.kit, event.voice, part.tweaks[event.voice]), at, event.velocity, part.id)
          continue
        }
        if (part.kind === 'uke') {
          if (event.strum) this.strum(event.strum, event.velocity, at, event.notes, part)
          else for (const midi of event.notes) this.audio.pluck(midi, at, event.velocity, part.id)
          continue
        }
        const end = at + event.length * length * 0.92
        for (const midi of event.notes) {
          const note = part.kind === 'synth' ? this.audio.synth(part.patch, midi, at, event.velocity, part.id)
            : part.kind === 'keys' ? this.audio.tone(part.sound, midi, at, event.velocity, part.id)
            : part.kind === 'sax' || part.kind === 'accordion' ? this.audio.tone(part.kind, midi, at, event.velocity, part.id) : null
          note?.release(end)
        }
      }
    }
  }
  /** A looped note, played on the instrument that first played it. */
  private playLooped(partId: string, note: number, velocity: number, lengthSteps: number, at: number) {
    const part = this.song.instruments.find(i => i.id === partId)
    if (!part || part.muted) return
    const end = at + lengthSteps * stepSeconds(this.transport()) * 0.92
    if (part.kind === 'drums') {
      const voice = DRUM_VOICES[note]
      if (voice) this.audio.drum(voice, voiceSound(part.kit, voice, part.tweaks[voice]), at, velocity, part.id)
    } else if (part.kind === 'uke') this.audio.pluck(note, at, velocity, part.id)
    else if (part.kind === 'synth') this.audio.synth(part.patch, note, at, velocity, part.id).release(end)
    else if (part.kind === 'keys') this.audio.tone(part.sound, note, at, velocity, part.id).release(end)
    else if (part.kind === 'sax' || part.kind === 'accordion') this.audio.tone(part.kind, note, at, velocity, part.id).release(end)
  }
  private play() {
    this.hero.stop()
    this.startAudio()
    this.audio.setPart('metronome', 0.8, false)
    this.playing = true
    this.origin = this.audio.now() + 0.08
    this.scheduledUntil = this.origin - 0.001
    this.shownBar = 0
    this.say('Playing ' + this.song.name + '.')
  }
  private stop() {
    if (this.training) { this.stopTrainer(''); return }
    this.playing = false
    if (this.recording) { this.recording = null; this.heldStarts.clear(); this.drawLooper() }
    this.playhead.setEnabled(false)
    this.say('Stopped.')
  }

  // ---- The screen ----
  private act(action: string) {
    const [verb, a, b] = action.split(':')
    if (verb === 'play') { this.play(); return }
    if (verb === 'stop') { this.stop(); return }
    if (verb === 'metronome') { this.metronome = !this.metronome; this.startAudio(); this.audio.setPart('metronome', 0.8, false); this.redraw(); return }
    if (verb === 'tab') {
      if ((a === 'sax' || a === 'accordion') && !this.training) this.trainer = { ...this.trainer, kind: a }
      this.view = { ...this.view, tab: a as BandTab }; this.redraw(); return
    }
    if (verb === 'open') { this.view = { ...this.view, tab: a as BandTab, selected: { ...this.view.selected, [b!.split('-')[0]!]: b } }; this.redraw(); return }
    if (verb === 'select') { this.view = { ...this.view, selected: { ...this.view.selected, [a as InstrumentKind]: b } }; this.redraw(); this.drawSigns(); return }
    if (verb === 'drum-view') { this.view = { ...this.view, drumView: a === 'sounds' ? 'sounds' : 'grid' }; this.redraw(); return }
    if (verb === 'audition') { this.hitDrum(b as DrumVoice, 0.9); return }
    if (verb === 'mic-toggle') { void this.toggleMic(); return }
    if (verb === 'trainer-level' && (a === 'easy' || a === 'medium' || a === 'hard')) { this.trainer = { ...this.trainer, level: a }; this.redraw(); return }
    if (verb === 'trainer-speed' && ['0.5', '0.75', '1'].includes(a!)) { this.trainer = { ...this.trainer, speed: Number(a) }; this.redraw(); return }
    if (verb === 'trainer-loop') { this.trainer = { ...this.trainer, loop: !this.trainer.loop }; this.redraw(); return }
    if (verb === 'trainer-start' && (a === 'sax' || a === 'accordion')) { this.startTrainer(a); return }
    if (verb === 'trainer-stop') { this.stopTrainer('Trainer stopped.'); return }
    if (verb === 'put-down') { this.putDown(); return }
    if (verb === 'pick-up' && (a === 'sax' || a === 'accordion')) { this.toggleLead(a, 'right'); return }
    if (verb === 'song-save') { void this.saveSong(false); return }
    if (verb === 'song-save-new') { void this.saveSong(true); return }
    if (verb === 'song-new') { this.newSong(); return }
    if (verb === 'songs-refresh') { void this.refreshShelf(); return }
    if (verb === 'songs-page') { this.shelfPage = Math.max(0, this.shelfPage + (a === '+' ? 1 : -1)); this.redraw(); return }
    if (verb === 'song-load') { this.loadSong(a!); return }
    if (verb === 'song-delete') { this.confirmDelete = a!; this.say('Press Delete it? to remove it from your account for good.'); return }
    if (verb === 'song-delete-yes') { void this.deleteSong(a!); return }
    if (this.confirmDelete) this.confirmDelete = null
    if (verb === 'loop-rec') { this.armLoop(a!); return }
    if (verb === 'loop-cancel') { this.recording = null; this.heldStarts.clear(); this.say('Recording stopped; nothing was added.'); this.drawLooper(); return }
    if (verb === 'rename') this.view = { ...this.view, nameCounter: this.view.nameCounter + 1 }
    const next = editSong(this.song, action)
    if (next !== this.song) this.set(next)
  }
  private screenHit(info: PickingInfo | null | undefined): boolean {
    if (!info?.hit || info.pickedMesh !== this.screen) return false
    const uv = info.getTextureCoordinates()
    if (!uv) return true
    const action = screenActionAt(this.layout, uv.x * SCREEN.width, (1 - uv.y) * SCREEN.height)
    if (action) { this.startAudio(); this.act(action) }
    return true
  }

  // ---- Input ----
  private ours(mesh: AbstractMesh | null | undefined) {
    return mesh === this.screen || this.rig.ours(mesh) || mesh === this.ukeChords || mesh === this.micHead || mesh === this.micPanel || mesh === this.looperPanel || this.hero.ours(mesh) ||
      this.keybeds.some(b => b.whites === mesh || b.blacks === mesh) || [...this.leads.values()].includes(mesh as Mesh)
  }
  /** Whether a pick landed on something of the stage: the XR trigger is handled on press, so the click that follows is swallowed. */
  claims(info: PickingInfo | null | undefined) { return !!info?.hit && this.ours(info.pickedMesh) }
  hitsRay(ray: Ray) { return this.claims(this.scene.pickWithRay(ray, mesh => this.ours(mesh))) }

  /** A trigger press or a mouse click on the stage; `source` names the hand, so a held key lets go with it. */
  press(info: PickingInfo | null | undefined, source: string): boolean {
    if (!info?.hit || !this.ours(info.pickedMesh)) return false
    if (this.hero.ours(info.pickedMesh)) { this.hero.press(info, source === 'left' || source === 'right' ? source : null); return true }
    if (this.screenHit(info)) return true
    const point = info.pickedPoint
    if (!point) return true
    const local = this.local(point)
    if (this.rig.ours(info.pickedMesh)) {
      const play = this.rig.press(info, local, source)
      if (play) this.playRig(play, 0.85, source)
      return true
    }
    for (const bed of this.keybeds) {
      if (info.pickedMesh !== bed.whites && info.pickedMesh !== bed.blacks) continue
      const key = keyAt(local[0] - bed.corner[0], local[2] - bed.corner[2])
      if (key !== undefined) this.startKey(source, bed.station, key, 0.8)
      return true
    }
    if (info.pickedMesh === this.ukeChords) {
      const uv = info.getTextureCoordinates()
      if (uv) {
        const degree = Math.min(6, Math.max(1, Math.floor(uv.x * 512 / 85) + 1))
        this.ukeChord = this.ukeChord === degree ? null : degree
        this.drawUkeChords()
        this.say(this.ukeChord ? 'Ukulele holds ' + degreeChord(this.song.key, degree).name + '; press it again to follow the song.' : 'Ukulele follows the song\'s chords.')
      }
      return true
    }
    if (info.pickedMesh === this.micHead) { void this.toggleMic(); return true }
    if (info.pickedMesh === this.micPanel) {
      const uv = info.getTextureCoordinates()
      const part = this.part('mic')
      if (uv && part) this.act('mic-effect:' + part.id + ':' + MIC_EFFECTS[Math.min(5, Math.max(0, Math.floor(uv.x * 512 / 85)))])
      return true
    }
    if (info.pickedMesh === this.looperPanel) {
      const uv = info.getTextureCoordinates()
      const part = this.part('looper')
      if (!uv || !part || part.kind !== 'looper') return true
      const button = looperButtonAt(uv.x, 1 - uv.y)
      if (button === 4) this.act('loop-bars:' + part.id + ':' + (part.bars === 1 ? 2 : part.bars === 2 ? 4 : 1))
      else if (button === 5) this.act('loop-clear:' + part.id + ':all')
      else if (button !== undefined) {
        const layer = part.layers[button]
        if (layer) this.act('loop-mute:' + part.id + ':' + layer.id)
        else if (this.recording?.looper === part.id) this.act('loop-cancel:' + part.id)
        else if (button === part.layers.length) this.armLoop(part.id)
      }
      return true
    }
    for (const [kind, mesh] of this.leads) {
      if (info.pickedMesh !== mesh) continue
      this.toggleLead(kind, source)
      return true
    }
    return true
  }
  /** While an instrument is in hand, the right trigger is the breath: it only puts the instrument back on its stand. */
  private leadPress(info: PickingInfo | null | undefined): boolean {
    if (!info?.hit || !this.lead) return false
    const stand = this.leads.get(this.lead.kind)
    if (info.pickedMesh === stand) { this.putDown(); return true }
    return false
  }
  /** What a hand did to one of the real-kit instruments. */
  private playRig(play: RigPlay, velocity: number, source: string) {
    if (play.kind === 'drum') this.pad(play.part, play.zone, velocity)
    else if (play.kind === 'key') { this.startKey(source, 'keys', play.midi, velocity); this.along.hit('keys', play.midi, this.audio.now(), 'hand') }
    else this.swipe('down', velocity)
  }
  private swipe(direction: 'down' | 'up', velocity: number) { this.strum(direction, velocity); this.along.hit('uke', 'strum', this.audio.now(), 'hand') }
  private pad(part: DrumPart, zone: PadHit['zone'], velocity: number, by: HitBy = 'hand') {
    this.hitDrum(padVoice(part, zone), velocity)
    this.along.hit('drums', part, this.audio.now(), by)
  }
  /** A real pad was hit or a real key pressed: it lights, scores, records into a loop and, if asked to, sounds here too. */
  private gearPlayed(event: GearEvent) {
    if (!this.inside) return
    const at = this.audio.now() - Math.max(0, performance.now() - event.at) / 1000, lining = this.rig.liningUp
    if (event.type === 'strum') { if (!this.rig.busy) this.along.hit('uke', 'strum', at, 'ear', event.notes); return }
    if (event.from === 'drums') {
      const pad = KIT_NOTES[event.note]
      if (event.type !== 'on' || !pad) return
      if (lining) { if (lining === 'drums') this.rig.struckReal(pad.part, event.at); return }
      if (this.rig.busy) { this.rig.flash(pad.part); return }
      const voice = pad.open ? 'open-hat' : padVoice(pad.part), part = this.part('drums')
      if (this.along.sound) this.hitDrum(voice, event.velocity)
      else if (part) this.capture(part.id, DRUM_VOICES.indexOf(voice), event.velocity, 1, at)
      this.rig.flash(pad.part)
      this.along.hit('drums', pad.part, at, 'gear')
      return
    }
    const source = 'gear-' + event.note
    if (event.type === 'off') { this.stopKey(source); return }
    if (lining) { if (lining === 'keys' && (event.note === 21 || event.note === 108)) this.rig.struckReal(event.note === 21 ? 'low' : 'high', event.at); return }
    if (this.rig.busy || !this.part('keys')) return
    this.startKey(source, 'keys', event.note, event.velocity, !this.along.sound)
    this.along.hit('keys', event.note, at, 'gear')
  }
  /** The band starts again for the drums or keyboard part, counted in for some bars: time to pick up the sticks. */
  private beginAlong(station: RigStation, speed: number, countIn: number) {
    if (!this.part(station)) return null
    if (this.training) this.stopTrainer('')
    this.putDown()
    this.startAudio()
    this.training = true
    this.speed = speed
    this.turn = null
    this.playing = false
    this.play()
    const t = this.transport()
    this.runStart = stepsPerBar(t) * countIn
    this.canvas.dataset.bandTrainer = station
    this.say('Playing along on the ' + INSTRUMENT_LABELS[station].toLowerCase() + '.')
    return { origin: stepTime(this.origin, this.runStart, t), transport: t, bar: countIn }
  }
  /** The right controller's A while standing on the stage: the kick, which no hand can reach. */
  kick() { if (this.inside && !this.lead && !this.rig.busy) this.pad('kick', 'head', 0.9) }
  release(source: string) { this.stopKey(source); this.rig.release(source); this.hero.release(source) }
  pick(info: PickingInfo | null | undefined): boolean {
    const handled = this.press(info, 'mouse')
    // A mouse click on a key plays a short note.
    if (handled && this.held.has('mouse')) setTimeout(() => this.stopKey('mouse'), 320)
    return handled
  }
  pressRay(ray: Ray, side: Side) {
    // A hand gripping a stick can look like a pinch: while it is playing it presses nothing.
    if (performance.now() - this.struck[side] < 1500) return true
    const info = this.scene.pickWithRay(ray, mesh => this.ours(mesh))
    // While the layout is being changed, a trigger near a part takes it, and one while lining up measures.
    if (this.rig.busy && !this.rig.onButton(info) && this.rig.trigger(side)) return true
    if (this.lead && side === 'right') return this.leadPress(info)
    return this.press(info, side)
  }

  private toggleLead(kind: 'sax' | 'accordion', source: string) {
    if (this.lead?.kind === kind) { this.putDown(); return }
    const part = this.part(kind)
    if (!part) { this.say(INSTRUMENT_LABELS[kind] + ' is not in this song: add it on the Band tab.'); return }
    if (source === 'mouse') {
      // On a flat screen there is no thumbstick: one note to hear it.
      this.startAudio()
      const note = this.audio.tone(kind, laneNotes(this.song.key, kind)[0]!, this.audio.now(), 0.7, part.id)
      note.release(this.audio.now() + 0.5)
      return
    }
    this.putDown()
    this.startAudio()
    this.lead = { kind, part: part.id, lane: 0, note: null }
    // The stand keeps a faint copy: point at it and pull a trigger to put the instrument back.
    this.leads.get(kind)!.visibility = 0.25
    this.showInHand()
    this.canvas.dataset.bandLead = kind
    this.say(INSTRUMENT_LABELS[kind] + ' in hand: tilt the right stick to pick a note, pull the trigger to play. A, or the trigger at its stand, puts it down.')
    this.drawSigns()
  }
  /** The headset's own idea of the room moved, so a line-up made before it no longer holds. */
  recentred() { this.rig.lost() }
  /** The boards say whether the player can be put back. */
  placed() { this.rig.draw() }
  /** The controller that carries the held instrument (its grip), or null to take it away. */
  holdIn(node: Node | null) {
    if (node === this.hand) return
    this.hand = node
    this.showInHand()
  }
  private showInHand() {
    for (const [kind, mesh] of this.inHand) {
      const held = this.lead?.kind === kind && this.hand !== null
      if (held && mesh.parent !== this.hand) mesh.parent = this.hand
      mesh.setEnabled(held)
    }
  }
  private putDown() {
    if (!this.lead) return
    this.lead.note?.release()
    const stand = this.leads.get(this.lead.kind)
    if (stand) stand.visibility = 1
    this.lead = null
    this.showInHand()
    this.canvas.dataset.bandLead = 'none'
    this.say('Put down.')
    this.drawSigns()
  }
  /** The right controller while holding the sax or accordion: stick picks the lane, trigger pressure is the breath or bellows. */
  leadInput(input: LeadInput) {
    const lead = this.lead
    if (!lead) return
    if (input.putDown) { this.putDown(); return }
    const lane = laneFromStick(input.x, input.y)
    const midi = laneNotes(this.song.key, lead.kind)[lane]!
    if (input.trigger > 0.08) {
      if (!lead.note || lane !== lead.lane) {
        // A new note for the looper: a fresh blow, or a move to another lane while blowing.
        const source = 'lead'
        const start = this.heldStarts.get(source)
        if (start && this.recording) this.recording = holdNote(this.recording, start.position, start.part, start.note, this.position())
        this.capture(lead.part, midi, Math.min(1, input.trigger))
        if (this.recording) this.heldStarts.set(source, { position: this.position(), part: lead.part, note: midi })
        if (this.run && this.trainer.kind === lead.kind) this.run = trainerHit(this.run, lane, this.audio.now())
      }
      if (!lead.note) lead.note = this.audio.tone(lead.kind, midi, this.audio.now(), Math.min(1, input.trigger), lead.part)
      else if (lane !== lead.lane) lead.note.bend(midi)
      lead.note.level(Math.min(1, 0.2 + input.trigger))
    } else if (lead.note) {
      lead.note.release(); lead.note = null
      const start = this.heldStarts.get('lead')
      if (start && this.recording) this.recording = holdNote(this.recording, start.position, start.part, start.note, this.position())
      this.heldStarts.delete('lead')
    }
    lead.lane = lane
  }

  /** Saved songs follow the signed-in account; the bearer never leaves memory. */
  connectSongs(origin: string, bearer: string) {
    this.songs.connect(origin, bearer)
    this.rigAccount.connect(origin, bearer, this.rig.current)
    this.account = { origin, bearer }
    if (this.inside) this.gear.connect(origin, bearer)
    this.shelf = null
    void this.refreshShelf()
  }
  disconnectSongs() {
    this.songs.disconnect()
    this.rigAccount.disconnect()
    this.account = null
    this.gear.disconnect()
    this.shelf = null
    this.shelfBusy = false
    this.redraw()
  }
  private rememberCurrent(id: string | null) {
    this.currentId = id
    try { if (id) localStorage.setItem(CURRENT_KEY, id); else localStorage.removeItem(CURRENT_KEY) } catch { /* optional */ }
  }
  private async refreshShelf() {
    if (!this.songs.connected || this.shelfBusy) return
    this.shelfBusy = true; this.redraw()
    const answer = await this.songs.load()
    this.shelfBusy = false
    if (answer.ok) { this.shelf = answer.shelf; this.redraw() }
    else this.say(answer.reason === 'refused' ? 'Your account did not open the saved songs. Sign in again.' : 'Saved songs are not reachable right now.')
  }
  private async saveSong(copy: boolean) {
    if (!this.songs.connected || this.shelfBusy) return
    if (!this.shelf) { await this.refreshShelf(); if (!this.shelf) return }
    const over = !copy && this.currentId && this.shelf.songs.some(s => s.id === this.currentId) ? this.currentId : null
    // A copy gets its own name, so the two can be told apart.
    const song = copy ? { ...this.song, name: songName(this.view.nameCounter++) } : this.song
    this.shelfBusy = true; this.redraw()
    const answer = await this.songs.change({ baseRevision: this.shelf.revision, action: 'save', id: over, song })
    this.shelfBusy = false
    if (answer.ok) {
      this.shelf = answer.shelf
      this.rememberCurrent(answer.saved)
      if (copy) this.set(song)
      this.say('Saved ' + song.name + ' to your account.')
      return
    }
    if (answer.reason === 'conflict') { await this.refreshShelf(); this.say('Another headset saved first. The list is up to date now: save again to keep this one.'); return }
    this.say(answer.reason === 'full' ? 'Your account holds 24 songs: delete one to save another.' : 'The song did not save. Try again in a moment.')
  }
  private loadSong(id: string) {
    const saved = this.shelf?.songs.find(s => s.id === id)
    if (!saved) return
    if (this.training) this.stopTrainer('')
    this.recording = null
    this.rememberCurrent(id)
    this.set(saved.song)
    this.say('Loaded ' + saved.song.name + '.')
  }
  private async deleteSong(id: string) {
    this.confirmDelete = null
    if (!this.shelf || this.shelfBusy) return
    const name = this.shelf.songs.find(s => s.id === id)?.song.name ?? 'the song'
    this.shelfBusy = true; this.redraw()
    const answer = await this.songs.change({ baseRevision: this.shelf.revision, action: 'delete', id })
    this.shelfBusy = false
    if (answer.ok) {
      this.shelf = answer.shelf
      if (this.currentId === id) this.rememberCurrent(null)
      this.say('Deleted ' + name + ' from your account. The stage still has it until you change it.')
      return
    }
    if (answer.reason === 'conflict') { await this.refreshShelf(); this.say('The list changed on another headset. It is up to date now.'); return }
    this.say('It did not delete. Try again in a moment.')
  }
  private newSong() {
    if (this.training) this.stopTrainer('')
    if (this.playing) this.stop()
    this.recording = null
    this.rememberCurrent(null)
    this.set({ ...defaultSong(), name: songName(this.view.nameCounter++) })
    this.say('A new song with the whole band. Save it when you like it.')
  }
  private startTrainer(kind: 'sax' | 'accordion') {
    const part = this.part(kind)
    if (!part) { this.say(INSTRUMENT_LABELS[kind] + ' is not in this song: add it on the Band tab.'); return }
    if (this.lead?.kind !== kind) this.toggleLead(kind, 'right')
    if (this.lead?.kind !== kind) return
    this.trainer = { ...this.trainer, kind }
    if (this.along.playing) this.stopTrainer('')
    this.training = true
    this.speed = this.trainer.speed
    // Start the band again at the practice speed, with a bar of count-in clicks.
    this.playing = false
    this.play()
    const t = this.transport()
    this.runStart = stepsPerBar(t)
    const chart = makeChart(this.song.key, this.song.progression, t, this.trainer.level, kind === 'sax' ? 7 : 11)
    this.run = startRun(chart, stepTime(this.origin, this.runStart, t), t)
    this.highway.show(true)
    this.canvas.dataset.bandTrainer = kind + ':' + this.trainer.level
    this.say(INSTRUMENT_LABELS[kind] + ' trainer, ' + this.trainer.level + ', ' + Math.round(this.trainer.speed * 100) + '% speed: four clicks, then play the notes as they reach the line.')
  }
  private stopTrainer(message: string) {
    this.training = false
    this.turn = null
    this.run = null
    this.along.stop()
    this.ukeChords.setEnabled(true)
    this.highway.show(false)
    this.canvas.dataset.bandTrainer = 'off'
    this.playing = false
    this.playhead.setEnabled(false)
    if (this.recording) { this.recording = null; this.heldStarts.clear(); this.drawLooper() }
    this.say(message || 'Stopped.')
  }
  private trainerFrame(now: number) {
    if (!this.run) return
    this.run = trainerTick(this.run, now)
    const title = INSTRUMENT_LABELS[this.trainer.kind] + ' trainer · ' + this.trainer.level + ' · ' + Math.round(this.trainer.speed * 100) + '%'
    this.highway.update(this.run, now)
    if (!runFinished(this.run)) { this.highway.draw(this.run, title, ''); return }
    const result = runResult(this.run)
    const key = this.trainer.kind + ':' + this.trainer.level
    const best = Math.max(this.trainer.best[key] ?? 0, this.run.score)
    this.trainer = { ...this.trainer, best: { ...this.trainer.best, [key]: best } }
    this.highway.draw(this.run, title, '')
    if (this.trainer.loop) {
      // Practice loop: the same chart again from the next pass.
      const t = this.transport()
      this.runStart += this.run.chart.bars * stepsPerBar(t)
      this.run = startRun(this.run.chart, stepTime(this.origin, this.runStart, t), t)
      this.say('Again: ' + Math.round(result.accuracy * 100) + '% last pass, best score ' + best + '.')
      return
    }
    const finished = this.run
    this.training = false
    this.playing = false
    this.playhead.setEnabled(false)
    this.canvas.dataset.bandTrainer = 'done:' + result.stars
    this.run = null
    this.highway.update(null, now)
    this.highway.draw(finished, title, '')
    this.say('Done: ' + '★'.repeat(result.stars) + ' ' + Math.round(result.accuracy * 100) + '% · score ' + finished.score + ' (best ' + best + ').')
  }
  private async toggleMic() {
    const part = this.part('mic')
    if (this.mic.live) { this.closeMic(); return }
    if (!part || part.kind !== 'mic') { this.say('The microphone is not in this song: add it on the Band tab.'); return }
    if (!BandMic.available()) { this.say('This browser offers no microphone here.'); return }
    if (this.mic.busy) return
    const context = this.audio.start()
    this.syncLevels()
    this.say('Asking the browser for the microphone…')
    const ok = await this.mic.open(context, this.audio.bus(part.id), part.effect, this.song.transport.bpm)
    this.canvas.dataset.bandMic = ok ? 'on' : 'off'
    this.say(ok ? 'Microphone on: ' + MIC_EFFECT_LABELS[part.effect] + '. Nothing is recorded.' : 'The microphone did not open. The browser may have said no; you can allow it in its site settings.')
  }
  private closeMic() {
    if (!this.mic.live) return
    this.mic.close()
    this.micLight.setEnabled(false)
    this.canvas.dataset.bandMic = 'off'
    this.say('Microphone off.')
  }
  private armLoop(looperId: string) {
    const part = this.song.instruments.find(i => i.id === looperId)
    if (!part || part.kind !== 'looper') return
    if (part.layers.length >= MAX_LOOP_LAYERS) { this.say('All four layers are full: clear one first.'); return }
    if (!this.playing) this.play()
    const start = nextBarStep(this.origin, this.audio.now() + 0.05, this.transport())
    this.recording = startRecording(this.song, looperId, start)
    this.heldStarts.clear()
    this.say('Recording from the next bar: play anything live.')
    this.drawLooper()
  }

  /** Controller tips every frame: strike pads, touch keys, swipe the ukulele. */
  touch(tips: BandTip[], fingers: readonly BandTip[] = []) {
    if (!this.inside) return
    this.rig.follow([...fingers, ...tips].map(tip => ({ side: tip.side, at: this.local(tip.position), rotation: this.localTurn(tip.rotation), stick: tip.stick === true, ...(tip.end ? { end: this.local(tip.end) } : {}) }) satisfies RigTip))
    this.watch(fingers)
    if (this.rig.busy) return
    this.hero.touch(tips)
    const now = performance.now()
    for (const tip of tips) {
      const local = this.local(tip.position)
      const last = this.lastTip.get(tip.side)
      this.lastTip.set(tip.side, { local, at: now })
      if (!last || now - last.at > 100) continue
      const dt = Math.max(1, now - last.at) / 1000
      const vy = (local[1] - last.local[1]) / dt
      const here = this.rig.under(local), before = this.rig.under(last.local)
      // Drums: moving into a pad's face, whichever way it leans.
      if (here.pad) {
        const { part, zone } = here.pad
        const speed = (this.rig.above(part, last.local) - here.pad.out) / dt
        const key = tip.side + part
        if (speed > 0.35 && before.pad?.part !== part && now - (this.lastPadHit.get(key) ?? 0) > 70) {
          this.lastPadHit.set(key, now)
          const velocity = Math.min(1, 0.2 + (speed - 0.35) / 2.6)
          this.pad(part, zone, velocity)
          this.haptic(tip.side, 0.25 + velocity * 0.5)
        }
      }
      // Keys: a tip resting on a key holds it.
      const source = 'touch-' + tip.side
      let touching: { station: 'keys' | 'synth'; key: number } | null = here.key === undefined ? null : { station: 'keys', key: here.key }
      for (const bed of this.keybeds) {
        const y = local[1] - bed.corner[1]
        if (y < -0.03 || y > 0.035) continue
        const key = keyAt(local[0] - bed.corner[0], local[2] - bed.corner[2])
        if (key !== undefined) touching = { station: bed.station, key }
      }
      const held = this.held.get(source)
      if (touching && (!held || held.key !== touching.key || held.station !== touching.station)) {
        this.startKey(source, touching.station, touching.key, 0.75)
        if (touching.station === 'keys') this.along.hit('keys', touching.key, this.audio.now(), 'hand')
        this.haptic(tip.side, 0.2)
      } else if (!touching && held) this.stopKey(source)
      // Ukulele: a swipe through the strum zone strums the chord in that direction.
      if (here.strings !== before.strings && Math.abs(vy) > 0.5) {
        this.swipe(vy < 0 ? 'down' : 'up', Math.min(1, 0.3 + Math.abs(vy) / 4))
        this.haptic(tip.side, 0.3)
      }
    }
  }

  /** The player's own hands every frame: their strokes on the real kit and keys are told by motion alone. */
  private watch(hands: readonly BandTip[]) {
    const now = performance.now(), keys = this.rig.rig.parts.keys
    for (const side of ['left', 'right'] as const) {
      const hand = hands.find(h => h.side === side)
      if (hand) this.handsAt = now
      // Taking up a stick or putting it down moves the end by a stick's length: that is no stroke.
      if (hand && this.grips[side] !== (hand.stick === true)) { this.grips[side] = hand.stick === true; this.sticks[side].reset() }
      const strike = this.sticks[side].feed(now, hand?.end ? this.local(hand.end) : null)
      if (strike) this.stroke(side, strike)
      // Fingers press keys only when they play along: idle ones rest on them.
      const playing = this.along.playing === 'keys' && !this.gear.way('keys')
      this.presses[side].forEach((finger, i) => {
        const tip = playing && !hand?.stick ? hand?.fingertips?.[i] : undefined
        const press = finger.feed(now, tip ? this.local(tip) : null)
        if (!press) return
        const [across, out, far] = toPart(keys, toStation('keys', press.point))
        if (Math.abs(out) > 0.045 || far < -0.03 || far > 0.17) return
        // The nearest key that is asked for: a finger is seen to a centimetre or two, which is a key's width.
        const at = this.audio.now() - (now - press.at) / 1000, middles = keyMiddles(keys.size), reach = keys.size / WHITE_KEYS * 1.8
        const key = this.along.asked('keys', at).filter((k): k is number => typeof k === 'number' && Math.abs(middles[k - 21]!.x - across) < reach)
          .sort((a, b) => Math.abs(middles[a - 21]!.x - across) - Math.abs(middles[b - 21]!.x - across))[0]
        if (key === undefined) return
        this.struck[side] = now
        if (this.along.sound) { const source = 'seen-' + side + i; this.startKey(source, 'keys', key, 0.7); setTimeout(() => this.stopKey(source), 260) }
        this.along.hit('keys', key, at, 'motion')
      })
    }
  }
  private stroke(side: Side, strike: Strike) {
    // Over a cable the kit says itself what was hit.
    const cable = this.gear.way('drums')
    if (this.rig.finds) { this.struck[side] = performance.now(); if (!cable) this.rig.landed(strike.point); return }
    if (this.rig.busy || cable) return
    const at = this.audio.now() - (performance.now() - strike.at) / 1000
    const part = padStruck(this.rig.rig, toStation('drums', strike.point), this.along.asked('drums', at).filter((t): t is DrumPart => typeof t === 'string' && t !== 'strum'))
    if (!part) return
    this.struck[side] = performance.now()
    const voice = padVoice(part), velocity = strikeVelocity(strike.speed), kit = this.part('drums')
    if (this.along.sound) this.hitDrum(voice, velocity)
    else if (kit) this.capture(kit.id, DRUM_VOICES.indexOf(voice), velocity, 1, at)
    this.rig.flash(part)
    this.along.hit('drums', part, at, 'motion')
  }

  /** Every frame: schedule the band ahead of the clock, move the playhead, fade with distance. */
  update(inside: boolean, nearby: boolean) {
    if (inside !== this.inside) {
      this.inside = inside
      // Real instruments are listened to only on the stage.
      if (!inside) { this.gear.disconnect(); this.gear.ear.close() }
      else if (this.account) this.gear.connect(this.account.origin, this.account.bearer)
      if (!inside) { if (this.training) this.stopTrainer(''); this.along.leave(); this.putDown(); this.closeMic(); for (const source of [...this.held.keys()]) this.stopKey(source) }
      this.audio.setZoneLevel(inside ? 1 : nearby ? 0.35 : 0.08)
    }
    this.hero.update(inside, Math.min(0.1, this.scene.getEngine().getDeltaTime() / 1000))
    const camera = this.scene.activeCamera
    this.rig.update(camera && this.rig.liningUp ? { position: camera.globalPosition, forward: camera.getForwardRay(1).direction } : null, this.scene.getEngine().getDeltaTime() / 1000)
    if (this.mic.live) {
      const level = this.mic.loudness()
      this.micLight.setEnabled(true)
      this.micLight.scaling.setAll(0.6 + level * 1.6)
    }
    // The score stands where the instrument's sign is.
    for (const station of RIG_STATIONS) this.signs.get(station)!.mesh.setEnabled(this.along.showing !== station)
    if (!this.playing) return
    if (this.run) this.trainerFrame(this.audio.now())
    this.along.update()
    // The chord picker would hide the strums coming in.
    this.ukeChords.setEnabled(this.along.playing !== 'uke')
    if (!this.playing) return
    if (this.recording) {
      const position = this.position()
      if (recordingDone(this.recording, position)) {
        const rec = this.recording
        this.recording = null
        this.heldStarts.clear()
        const next = finishRecording(this.song, rec)
        this.status = next === this.song ? 'Nothing was played, so no layer was added.' : 'Layer added: it plays on every pass.'
        this.set(next)
      } else this.drawLooper()
    }
    const clock = this.audio.now()
    const horizon = clock + LOOKAHEAD
    if (this.turn && horizon >= this.turn.at) {
      // The tempo changes on the bar line: what is before it at the old one, and the same step counted from there on at the new.
      const { speed, at } = this.turn, before = this.transport(), step = Math.round(stepPosition(this.origin, at, before))
      for (const s of stepsDue(this.origin, this.scheduledUntil, at - 0.001, before)) this.scheduleStep(s)
      this.turn = null
      this.speed = speed
      this.origin = at - step * stepSeconds(this.transport())
      this.scheduledUntil = at - 0.001
    }
    for (const step of stepsDue(this.origin, this.scheduledUntil, horizon, this.transport())) this.scheduleStep(step)
    this.scheduledUntil = horizon
    const bar = Math.max(0, Math.floor(stepPosition(this.origin, clock, this.transport()) / stepsPerBar(this.transport())))
    if (bar !== this.shownBar) {
      this.shownBar = bar
      this.redraw()
      if (!this.ukeChord) this.drawnKey = ''
    }
    const key = this.view.tab + ':' + stepAt(this.origin, clock, this.transport())
    if (key !== this.drawnKey) { this.drawnKey = key; this.placePlayhead() }
  }

  dispose() {
    for (const mesh of this.inHand.values()) mesh.parent = null
    this.rigAccount.disconnect()
    this.gear.dispose()
    this.along.dispose()
    this.rig.dispose()
    this.hero.dispose()
    this.highway.dispose()
    this.mic.close()
    this.audio.dispose()
    for (const texture of this.textures) texture.dispose()
    for (const mesh of this.meshes) mesh.dispose()
    this.root.dispose()
  }
}
