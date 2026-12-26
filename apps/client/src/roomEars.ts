// What the Resonance Engine listens to in the browser (Conductor holodeck
// t-105, resonance-worlds t-002). Each frame it finds what is audibly playing
// and followed (the music player, film and shared video sound,
// or the band) and reads its spectra.
//
// Analysis happens on this client only. Where an element already has the
// spatial Web Audio graph, the analyser hangs off that graph; otherwise it
// listens to a capture of the element in an analysis-only context that is
// never connected to the speakers. Either way the sound keeps its one playback
// route, and no audio or analysis data leaves the browser. Microphones are
// never a source: the band's, the city's and the hero games' measure a person
// to score them, and stay where they are.
import { CAREFUL_EVERY_MS, CAREFUL_FFT, CAREFUL_MAX_DB, CAREFUL_MIN_DB, QUICK_FFT, QUICK_MAX_DB, QUICK_MIN_DB, QUICK_SMOOTHING } from '../../../packages/resonance/index.ts'
import type { SkyFollow } from '../../../packages/scene-protocol/sky.ts'

/** Set up an analyser as the engine's quick ear. */
export function quickEar(analyser: AnalyserNode) {
  analyser.fftSize = QUICK_FFT
  analyser.minDecibels = QUICK_MIN_DB
  analyser.maxDecibels = QUICK_MAX_DB
  analyser.smoothingTimeConstant = QUICK_SMOOTHING
  return analyser
}

type Tap = { analyser(): AnalyserNode | undefined; dispose(): void }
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
          node ??= quickEar(context.createAnalyser())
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

export type Source = 'music' | 'video' | 'band'
export type Heard = {
  kind: Source
  /** Seconds into what is playing. */
  position: number
  /** Everyone in the room hears this at the same place. */
  shared: boolean
  /** Changes with the piece. */
  piece: string
  sampleRate: number
  /** Both null when this browser cannot listen to it. */
  quick: Uint8Array | null
  careful: Uint8Array | null
}

export function createRoomEars(options: {
  /** The music player: the element that plays, and its own analyser once it has one. */
  music: () => { element: HTMLMediaElement; node?: AnalyserNode; position: number; piece: string } | null; video: HTMLVideoElement | null
  /** The shared media element's spatial graph analyser, when that graph is attached. */
  roomAnalyser: () => AnalyserNode | undefined
  videoShared?: () => boolean
  /** What the shared media element plays, by a name that stays the same the next time. */
  videoPiece?: () => string | null
  /** The Band Stage's own sound while the band plays (t-111): its analyser and clock. */
  band?: () => { node: AnalyserNode; position: number } | null
  /** A film plays on a world's own theatre screen (theatre.ts): there it is what one listens to, so it counts as the music. */
  onStage?: () => boolean
  /** The speed test's own song (worldSpeedTest.ts): while it runs, nothing else is listened to. */
  test?: () => { node: AnalyserNode; position: number; piece: string } | null
}) {
  const { music, video, roomAnalyser, band, onStage } = options
  // Only until the player has an analyser of its own.
  const musicTaps = new Map<HTMLMediaElement, Tap>()
  const tapped = (element: HTMLMediaElement) => { let tap = musicTaps.get(element); if (!tap) musicTaps.set(element, tap = captureTap(element)); return tap.analyser() }
  const videoTap = video ? captureTap(video) : undefined
  // The careful ear hangs off whichever quick ear is in use. An analyser passes sound through
  // unchanged, and this one leads nowhere, so nothing is heard twice.
  const careful = new WeakMap<AnalyserNode, AnalyserNode>()
  let quickBuffer = new Uint8Array(QUICK_FFT / 2)
  const carefulBuffer = new Uint8Array(CAREFUL_FFT / 2)
  let carefulAt = -Infinity
  let bandRun = 0, bandWas = false

  // The band and the hero games keep analysers set up for themselves, so the engine listens beside them with its own.
  const beside = new WeakMap<AnalyserNode, AnalyserNode>()
  function ownEar(node: AnalyserNode) {
    let ear = beside.get(node)
    if (!ear) { ear = quickEar(node.context.createAnalyser()); node.connect(ear); beside.set(node, ear) }
    return ear
  }
  function carefulEar(node: AnalyserNode) {
    let ear = careful.get(node)
    if (!ear) {
      ear = node.context.createAnalyser()
      ear.fftSize = CAREFUL_FFT
      ear.minDecibels = CAREFUL_MIN_DB
      ear.maxDecibels = CAREFUL_MAX_DB
      ear.smoothingTimeConstant = 0
      node.connect(ear)
      careful.set(node, ear)
    }
    return ear
  }
  function pick(follow: SkyFollow): { kind: Source; position: number; shared: boolean; piece: string; node: AnalyserNode | undefined } | null {
    const tested = options.test?.()
    if (tested) return { kind: 'music', shared: false, ...tested }
    if (audible(video)) {
      const kind = video.videoWidth > 0 ? 'video' : 'music'
      if (follow[kind] || (follow.music && onStage?.())) return { kind, position: video.currentTime, shared: options.videoShared?.() ?? true, piece: options.videoPiece?.() ?? video.currentSrc, node: roomAnalyser() ?? videoTap?.analyser() }
    }
    const own = follow.music ? music() : null
    if (own && audible(own.element)) return { kind: 'music', position: own.position, shared: false, piece: own.piece, node: own.node ?? tapped(own.element) }
    // The band counts as music.
    const playing = follow.music ? band?.() : null
    if (playing && !bandWas) bandRun++
    bandWas = !!playing
    if (playing) return { kind: 'band', position: playing.position, shared: false, piece: 'band-' + bandRun, node: ownEar(playing.node) }
    return null
  }

  return {
    /** What is playing and followed now, with this frame's spectra; null when nothing is. The buffers are reused. */
    hear(follow: SkyFollow, nowMs: number): Heard | null {
      const source = pick(follow)
      if (!source) return null
      const { node, ...rest } = source
      if (!node) return { ...rest, sampleRate: 48000, quick: null, careful: null }
      if (quickBuffer.length !== node.frequencyBinCount) quickBuffer = new Uint8Array(node.frequencyBinCount)
      node.getByteFrequencyData(quickBuffer)
      const due = nowMs - carefulAt >= CAREFUL_EVERY_MS
      if (due) { carefulAt = nowMs; carefulEar(node).getByteFrequencyData(carefulBuffer) }
      return { ...rest, sampleRate: node.context.sampleRate, quick: quickBuffer, careful: due ? carefulBuffer : null }
    },
    dispose() { for (const tap of musicTaps.values()) tap.dispose(); videoTap?.dispose() },
  }
}
