// Music pulse in the room (Conductor holodeck t-105, part 2). Each frame it
// finds what is audibly playing and followed (the music player, or the
// jukebox, film and shared video sound), reads its spectrum, and drives the
// sky, the lights, the glowing trim and a floor ripple from it.
//
// Analysis happens on this client only. Where an element already has the
// spatial Web Audio graph, the analyser hangs off that graph; otherwise it
// listens to a capture of the element in an analysis-only context that is
// never connected to the speakers. Either way the sound keeps its one playback
// route, and no audio or analysis data leaves the browser.
import { Color3, MeshBuilder, StandardMaterial } from '@babylonjs/core'
import type { HemisphericLight, Mesh, Scene } from '@babylonjs/core'
import type { RoomSky } from './roomSky'
import { FLASH_LEVEL, FlashGuard, PULSE_FFT_SIZE, PULSE_MAX_DB, PULSE_MIN_DB, PULSE_SMOOTHING, PulseAnalyser, guardedDrive, pulseBrightness } from './soundPulse'

type Tap = { analyser(): AnalyserNode | undefined; dispose(): void }

function configure(analyser: AnalyserNode) {
  analyser.fftSize = PULSE_FFT_SIZE
  analyser.minDecibels = PULSE_MIN_DB
  analyser.maxDecibels = PULSE_MAX_DB
  analyser.smoothingTimeConstant = PULSE_SMOOTHING
  return analyser
}

/**
 * Listens to an element through captureStream(). Firefox's mozCaptureStream is
 * deliberately not used: it takes the element's sound away from the speakers.
 */
function captureTap(element: HTMLMediaElement): Tap {
  let context: AudioContext | undefined
  let stream: MediaStream | undefined
  let source: MediaStreamAudioSourceNode | undefined
  let track: MediaStreamTrack | undefined
  let node: AnalyserNode | undefined
  let failed = false
  const capture = (element as HTMLMediaElement & { captureStream?: () => MediaStream }).captureStream
  return {
    analyser() {
      if (failed || typeof capture !== 'function' || typeof AudioContext === 'undefined') return undefined
      try {
        stream ??= capture.call(element)
        context ??= new AudioContext()
        if (context.state === 'suspended') void context.resume().catch(() => {})
        if (context.state !== 'running') return undefined
        const current = stream.getAudioTracks().find(t => t.readyState === 'live')
        if (!current) return undefined
        if (current !== track) {
          source?.disconnect()
          node ??= configure(context.createAnalyser())
          source = context.createMediaStreamSource(new MediaStream([current]))
          source.connect(node)
          track = current
        }
        return node
      } catch { failed = true; return undefined }
    },
    dispose() {
      source?.disconnect(); node?.disconnect()
      if (context) void context.close().catch(() => {})
    },
  }
}

const audible = (element: HTMLMediaElement | null): element is HTMLMediaElement =>
  !!element && !element.paused && !element.ended && !element.muted && element.volume > 0 && element.readyState >= 2

/** Floor ripples: a small pool of thin rings that spread out from the listener on strong beats. */
class FloorRipples {
  private readonly rings: { mesh: Mesh; material: StandardMaterial; age: number; strength: number }[] = []
  private next = 0
  constructor(scene: Scene) {
    for (let i = 0; i < 3; i++) {
      const mesh = MeshBuilder.CreateTorus('sky-pulse-ripple-' + i, { diameter: 1, thickness: 0.025, tessellation: 48 }, scene)
      const material = new StandardMaterial('sky-pulse-ripple-' + i, scene)
      material.disableLighting = true
      material.diffuseColor = Color3.Black()
      material.specularColor = Color3.Black()
      material.alpha = 0
      mesh.material = material
      mesh.isPickable = false
      mesh.checkCollisions = false
      mesh.setEnabled(false)
      this.rings.push({ mesh, material, age: Infinity, strength: 0 })
    }
  }
  trigger(x: number, z: number, strength: number, color: Color3) {
    const ring = this.rings[this.next++ % this.rings.length]!
    ring.mesh.position.set(x, 0.03, z)
    ring.material.emissiveColor.copyFrom(color)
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
      const scale = 1 + 11 * (1 - (1 - t) * (1 - t))
      ring.mesh.scaling.set(scale, 1, scale)
      ring.material.alpha = 0.6 * ring.strength * (1 - t)
    }
  }
  clear() { for (const ring of this.rings) { ring.age = Infinity; ring.mesh.setEnabled(false) } }
  dispose() { for (const ring of this.rings) { ring.material.dispose(); ring.mesh.dispose() } }
}

/** Something whose glowing trim pulses: the launch hub and the media station. */
export type PulseTrim = { setPulse(level: number): void }

export function createSkyPulse(options: {
  scene: Scene; canvas: HTMLCanvasElement; sky: RoomSky; ambient: HemisphericLight
  music: HTMLMediaElement | null; video: HTMLVideoElement | null
  /** The shared media element's spatial graph analyser, when that graph is attached. */
  roomAnalyser: () => AnalyserNode | undefined
  trims: PulseTrim[]
  /** The Band Stage's own sound while the band plays (t-111): its analyser and clock. */
  band?: () => { node: AnalyserNode; position: number } | null
}) {
  const { scene, canvas, sky, ambient, music, video, roomAnalyser, trims, band } = options
  const analyser = new PulseAnalyser()
  const guard = new FlashGuard()
  const ripples = new FloorRipples(scene)
  const musicTap = music ? captureTap(music) : undefined
  const videoTap = video ? captureTap(video) : undefined
  let buffer = new Uint8Array(PULSE_FFT_SIZE / 2)
  let wasAbove = false
  let ambientBase = ambient.intensity
  let ambientWritten = ambient.intensity
  let trimLevel = -1
  let listening: 'music' | 'video' | 'band' | null = null
  let bpm: number | null = null
  const rippleColor = new Color3(0.6, 0.9, 1)

  function pick(): { position: number; kind: 'music' | 'video' | 'band'; node: AnalyserNode | undefined } | null {
    const follow = sky.resolved().follow
    if (audible(video)) {
      const kind = video.videoWidth > 0 ? 'video' : 'music'
      if (follow[kind]) return { position: video.currentTime, kind, node: roomAnalyser() ?? videoTap?.analyser() }
    }
    if (audible(music) && follow.music) return { position: music.currentTime, kind: 'music', node: musicTap?.analyser() }
    // The band counts as music.
    const playing = follow.music ? band?.() : null
    if (playing) return { position: playing.position, kind: 'band', node: playing.node }
    return null
  }

  return {
    /** What the sky is listening to, in words. */
    status(): string {
      const resolved = sky.resolved()
      if (!resolved.visible) return ''
      if (!resolved.reactive) return resolved.reduced ? 'Not reacting to sound: reduced effects' : 'Not reacting to sound'
      if (!listening) return 'Reacting to sound when something plays'
      return 'Following the ' + (listening === 'video' ? 'film' : listening === 'band' ? 'band' : 'music') + (bpm ? ' · about ' + Math.round(bpm) + ' beats a minute' : '')
    },
    update(deltaMs: number) {
      const now = performance.now()
      const resolved = sky.resolved()
      const reactive = resolved.visible && resolved.reactive && resolved.intensity > 0
      const source = reactive ? pick() : null
      let spectrum: Uint8Array | null = null
      let sampleRate = 48000
      if (source?.node) {
        if (buffer.length !== source.node.frequencyBinCount) buffer = new Uint8Array(source.node.frequencyBinCount)
        source.node.getByteFrequencyData(buffer)
        spectrum = buffer
        sampleRate = source.node.context.sampleRate
      }
      const position = source?.position ?? 0
      const state = analyser.update({ spectrum, sampleRate, nowMs: now, position, offsetMs: sky.settings().beatOffsetMs })
      const nextListening = spectrum ? source!.kind : null
      if (nextListening !== listening || state.bpm !== bpm) {
        listening = nextListening; bpm = state.bpm
        canvas.dataset.skyListening = listening ?? 'none'
      }
      const drive = guardedDrive(state, guard, now, reactive)
      const glow = pulseBrightness(drive, resolved.intensity)
      sky.setDrive(drive, glow)
      // Lights follow the same capped swing, at half its size; the room's own setting stays the base.
      if (Math.abs(ambient.intensity - ambientWritten) > 1e-6) ambientBase = ambient.intensity
      ambientWritten = ambientBase * (1 + (glow - 1) * 0.5)
      ambient.intensity = ambientWritten
      const level = Math.min(1, resolved.intensity * (0.75 * drive.beat + 0.35 * drive.bass))
      if (Math.abs(level - trimLevel) > 0.01) { trimLevel = level; for (const trim of trims) trim.setPulse(level) }
      const above = drive.beat >= FLASH_LEVEL
      if (above && !wasAbove && resolved.intensity > 0.05) {
        const at = scene.activeCamera?.globalPosition
        if (at) {
          const hue = (state.position * 0.07 + (resolved.seed % 97) / 97) % 1
          Color3.HSVtoRGBToRef(hue * 360, 0.55, 1, rippleColor)
          ripples.trigger(at.x, at.z, resolved.intensity, rippleColor)
        }
      }
      wasAbove = above
      if (!reactive) ripples.clear()
      ripples.update(deltaMs)
    },
    dispose() { ripples.dispose(); musicTap?.dispose(); videoTap?.dispose() },
  }
}
