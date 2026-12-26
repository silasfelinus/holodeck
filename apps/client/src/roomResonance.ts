// The Resonance Engine at work in the rooms (Conductor resonance-worlds
// t-002, t-007): one pair of ears, one engine, and a rack of effects declared in
// packages/resonance. The sky, the lights, the glowing trim and the floor
// ripples of holodeck t-105 are the first four on it; a new world mounts its
// own beside them and never listens to the music by itself.
import { Color3, Mesh, StandardMaterial, VertexBuffer, VertexData } from '@babylonjs/core'
import type { HemisphericLight, Scene } from '@babylonjs/core'
import {
  EffectRack, FLOOR_RIPPLES, GLOWING_TRIM, HueEase, LIVING_SKY, MotionField, PITCH_NAMES, RAINBOW, ROOM_LIGHT, ResonanceEngine, SILENCE, WorldColor, drawFlower, flowerMesh, followsMotion, hueOf, motionStyle, paceOf, paletteFor,
} from '../../../packages/resonance/index.ts'
import type { EffectProfile, FlowerMesh, MotionSamples, Resonance } from '../../../packages/resonance/index.ts'
import type { RoomSky } from './roomSky'
import { createRoomEars } from './roomEars'
import type { Source } from './roomEars'
import { SILENT_DRIVE } from './skyModel'
import type { EffectProfiles } from './effectProfiles'
import { MotionMagic } from './motionMagic'

/** Floor ripples: a small pool of thin rings, each in the shape of the song's flower, that spread out from the listener on strong beats. */
class FloorRipples {
  private readonly rings: { mesh: Mesh; material: StandardMaterial; shape: FlowerMesh; age: number; strength: number }[] = []
  private next = 0
  constructor(scene: Scene) {
    for (let i = 0; i < 3; i++) {
      const mesh = new Mesh('sky-pulse-ripple-' + i, scene), shape = flowerMesh(), data = new VertexData()
      data.positions = shape.positions; data.colors = shape.colors; data.indices = shape.indices
      data.applyToMesh(mesh, true)
      const material = new StandardMaterial('sky-pulse-ripple-' + i, scene)
      material.disableLighting = true
      material.backFaceCulling = false
      material.diffuseColor = Color3.Black()
      material.specularColor = Color3.Black()
      // The corners carry the colours.
      material.emissiveColor = Color3.White()
      material.alpha = 0
      mesh.hasVertexAlpha = true
      mesh.material = material
      mesh.isPickable = false
      mesh.checkCollisions = false
      // Its shape changes with every ring, always inside this one.
      mesh.alwaysSelectAsActiveMesh = true
      mesh.setEnabled(false)
      this.rings.push({ mesh, material, shape, age: Infinity, strength: 0 })
    }
  }
  trigger(x: number, z: number, strength: number, color: WorldColor) {
    const ring = this.rings[this.next++ % this.rings.length]!
    drawFlower(ring.shape, color)
    ring.mesh.updateVerticesData(VertexBuffer.PositionKind, ring.shape.positions)
    ring.mesh.updateVerticesData(VertexBuffer.ColorKind, ring.shape.colors)
    ring.mesh.position.set(x, 0.03, z)
    ring.age = 0
    ring.strength = strength
    ring.mesh.setEnabled(true)
  }
  update(deltaMs: number) {
    for (const ring of this.rings) {
      if (!Number.isFinite(ring.age)) continue
      ring.age += Math.min(deltaMs, 100)
      const t = ring.age / 1400
      if (t >= 1) { ring.age = Infinity; ring.mesh.setEnabled(false); continue }
      const scale = 0.5 + 5.5 * (1 - (1 - t) * (1 - t))
      ring.mesh.scaling.set(scale, 1, scale)
      ring.material.alpha = 0.85 * ring.strength * (1 - t)
    }
  }
  clear() { for (const ring of this.rings) { ring.age = Infinity; ring.mesh.setEnabled(false) } }
  dispose() { for (const ring of this.rings) { ring.material.dispose(); ring.mesh.dispose() } }
}

const belongsToMusicWorld = (id: string) => id === 'abyssal' || id === 'faerie' || id === 'neon' || id === 'theatre'

/** Something whose glowing trim pulses: the launch hub and the media station. */
export type PulseTrim = { setPulse(level: number): void }

export function createRoomResonance(options: Parameters<typeof createRoomEars>[0] & {
  scene: Scene; canvas: HTMLCanvasElement; sky: RoomSky; ambient: HemisphericLight; trims: PulseTrim[]; profiles: EffectProfiles
  /** Where hands and bodies are, or null where they have other work (motionBody.ts). */
  motion?: (deltaMs: number) => MotionSamples | null
  haptic?: (side: 'left' | 'right', strength: number) => void
  /** How much of everything shows while a film has the attention, 0 to 1 (theatre.ts). */
  hush?: () => number
  sharedSoundscape?: import('./sharedMediaPanel').SharedMediaPanel

}) {
  const { scene, canvas, sky, ambient, trims, profiles } = options
  const engine = new ResonanceEngine()
  const ears = createRoomEars(options)
  const rack = new EffectRack()
  const ripples = new FloorRipples(scene)
  /** The chord and the song in colour. The rooms use the plain rainbow, unless somebody chose other colours; a world has a palette of its own. */
  const colors = new WorldColor()
  const tone = new HueEase()
  /** What somebody does, and the light they make with it (t-006). */
  const field = new MotionField()
  const magic = new MotionMagic(scene, rack)
  let moving = false, told = ''
  let sound: Resonance = SILENCE
  /** With reduced effects only rare events hear the music, and only where there are any; everybody else is told of silence. */
  let hearing: Resonance = SILENCE
  let listening: Source | null = null
  /** Something followed is playing, but this browser gives no way to listen to it. */
  let deaf = false
  let shared = false
  let sharedSection: { index: number; age: number } | undefined
  let sharedPosition: number | undefined
  let pendingSection = false
  let sentSectionAt = -Infinity
  /** Whether anything heard would move something. */
  let following = false
  let words = ''
  let wordsAt = -Infinity

  rack.mount(LIVING_SKY, ({ values, profile, sound, deltaMs }) => {
    sky.setPace(paceOf(profile.settings, sky.resolved().reduced))
    tone.update(colors.amount > 0.05 ? hueOf(colors.mix) : null, sound.noteSure, profile.reacting ? deltaMs : 0)
    if (!profile.reacting) { sky.setDrive({ ...SILENT_DRIVE, position: sound.position }, 1); return }
    sky.setDrive({
      bass: sound.low, mid: sound.mid, treble: sound.treble, beat: sound.beat, energy: sound.energy, position: sharedPosition ?? sound.position, active: sound.active, surge: sound.surge,
      hue: tone.hue / 360, tone: shared ? 0 : tone.amount,
      song: shared ? undefined : { colors: colors.look.colors, voices: colors.voices.map(voice => voice.color), sure: colors.look.sure },
      // Shared playback keeps to the shared clock, so everyone sees the same sky; your own music changes it where the music changes.
      section: shared ? sharedSection : { index: sound.section, age: sound.sectionAge },
    }, 1 + values.brightness)
  })
  let ambientBase = ambient.intensity
  let ambientWritten = ambient.intensity
  rack.mount(ROOM_LIGHT, ({ values }) => {
    // The room's own setting stays the base.
    if (Math.abs(ambient.intensity - ambientWritten) > 1e-6) ambientBase = ambient.intensity
    ambientWritten = ambientBase * (1 + values.brightness)
    ambient.intensity = ambientWritten
  })
  let trimLevel = -1
  rack.mount(GLOWING_TRIM, ({ values }) => {
    if (Math.abs(values.glow - trimLevel) > 0.01) { trimLevel = values.glow; for (const trim of trims) trim.setPulse(trimLevel) }
  })
  rack.mount(FLOOR_RIPPLES, ({ fired, profile, sound, deltaMs }) => {
    const at = fired ? scene.activeCamera?.globalPosition : undefined
    if (at && profile.settings.dance > 0) ripples.trigger(at.x, at.z, profile.strength * profile.settings.dance, colors)
    if (!profile.reacting) ripples.clear()
    ripples.update(deltaMs)
  })

  /** In words, for the Sky and music page. It changes at most every two seconds, so it can be read. */
  function describe() {
    const parts = ['Following the ' + (listening === 'video' ? 'film' : listening === 'band' ? 'band' : 'music')]
    if (sound.bpm) parts.push('about ' + Math.round(sound.bpm) + ' beats a minute')
    const [first, second, third] = colors.look.pitches
    if (typeof first === 'number' && colors.look.sure > 0.3) parts.push('this song leans on ' + [...new Set([first, second!, third!])].map(pitch => PITCH_NAMES[pitch]).join(', '))
    return parts.join(' · ')
  }

  return {
    /** What the engine is listening to, in words. */
    status(): string {
      const resolved = sky.resolved()
      if (!resolved.visible) return ''
      if (resolved.reduced) return following ? 'Reduced effects: only rare events follow the music, in a calmer version' : 'Not reacting to sound: reduced effects'
      if (!following) return 'Not reacting to sound'
      if (deaf) return 'This browser cannot listen to what is playing, so the sky moves by itself'
      if (!listening && belongsToMusicWorld(profiles.world.id))
        return 'Ambient only. Play your own music or join shared media you can open.'

      return listening ? words : 'Reacting to sound when something plays'
    },
    /** Effects standing now; a world mounts its own on it. */
    rack,
    /** What the engine hears this frame. */
    get sound() { return sound },
    /** Its colours this frame: the chord, the mix and the song's own look. */
    colors,
    update(deltaMs: number) {
      const now = performance.now()
      const resolved = sky.resolved()
      const settings = profiles.resolved()
      // Effects off and reduced effects are this device's own switches, and stop everything in every world.
      const profile: EffectProfile = { reacting: resolved.visible && !resolved.reduced && settings.intensity > 0, reduced: resolved.reduced, strength: resolved.visible ? settings.intensity * (options.hush?.() ?? 1) : 0, bass: settings.bass, settings }
      // With sound off, only hands and bodies move things.
      const gently = resolved.visible && resolved.reduced && settings.intensity > 0 && settings.rare !== 'never' && profiles.world.controls.includes('rare')
      following = (profile.reacting || gently) && settings.music
      const heard = following ? ears.hear(resolved.follow, now) : null
      const session = options.sharedSoundscape?.soundscape()
      const followsSession = session?.kind === 'audio' ? resolved.follow.music
        : resolved.follow.video || (resolved.follow.music && options.onStage?.())
      shared = !!session && !!followsSession && (!heard || heard.shared)
      sharedPosition = shared ? session?.position : undefined
      const section = shared ? session?.cue('section') : undefined
      sharedSection = section && session ? { index: section.serial, age: Math.max(0, session.position - section.position) } : undefined
      if (!shared) pendingSection = false
      hearing = engine.update({ quick: heard?.quick ?? null, careful: heard?.careful ?? null, sampleRate: heard?.sampleRate ?? 48000, nowMs: now,
        position: heard?.position ?? 0, offsetMs: sky.settings().beatOffsetMs, piece: heard?.piece })
      if (shared && session?.author && session.playing && heard?.shared) {
        if (hearing.events.includes('section')) pendingSection = true
        if (pendingSection && now - sentSectionAt > 1200 && (!section || session.position - section.position >= 3)) {
          sentSectionAt = now
          if (options.sharedSoundscape?.soundscapeCue('section')) pendingSection = false
        }
      }
      sound = resolved.reduced ? SILENCE : hearing
      const next = heard?.quick && !resolved.reduced ? heard.kind : null
      deaf = !!heard && !heard.quick
      if (next !== listening || (next && now - wordsAt > 2000)) {
        if (next !== listening) canvas.dataset.skyListening = next ?? 'none'
        listening = next; wordsAt = now; words = describe()
        canvas.dataset.skyNote = sound.home === null ? 'none' : PITCH_NAMES[sound.home]!
      }
      colors.setPalette(paletteFor(settings, RAINBOW))
      colors.update(sound, deltaMs, profile.reacting)
      // Hands go by themselves, with music or without; a world that does not follow them is not asked.
      const samples = profile.reacting && settings.motion > 0 && followsMotion(profiles.world) ? options.motion?.(deltaMs) ?? null : null, style = motionStyle(profiles.world)
      if (!samples && moving) magic.clear()
      moving = !!samples
      const doing = field.update(samples ?? { me: null }, samples ? settings.motion : 0, deltaMs)
      magic.begin({ style: { ...style, palette: paletteFor(settings, style.palette) }, colors, haptic: options.haptic }, deltaMs)
      rack.update(hearing, profile, deltaMs, doing)
      if (scene.activeCamera) magic.end(settings.handMirror, field.now.me, scene.activeCamera.globalPosition, deltaMs)
      const { done } = magic, tell = moving ? [done.together, done.apart, done.circle, done['dance-step'], done.point, done.step].join() : 'off'
      if (tell !== told) canvas.dataset.motionDone = told = tell
    },
    /** What hands and bodies do this frame, for a world's own creatures. */
    motion: field.now,
    magic,
    dispose() { magic.dispose(); ripples.dispose(); ears.dispose() },
  }
}
