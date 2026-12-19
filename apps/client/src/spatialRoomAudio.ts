// Client-local, deterministic room source. Protocol coordinates are RH;
// an unrotated spawn looks along -Z. No pose or media data is transmitted.
import type { Pose, Vec3 } from '../../../packages/scene-protocol/index.ts'
import { directionalPan, proximityVolume } from './voiceProximity.ts'
import { PULSE_FFT_SIZE, PULSE_MAX_DB, PULSE_MIN_DB, PULSE_SMOOTHING } from './soundPulse.ts'
export function roomSpeakerPosition(spawn: Pose): Vec3 {
  const [x, y, z, w] = spawn.rotation
  return [spawn.position[0] - 4 * (2 * (x * z + w * y)),
    spawn.position[1] - 4 * (2 * (y * z - w * x)),
    spawn.position[2] - 4 * (1 - 2 * (x * x + y * y))]
}
export function spatialRoomMix(listener: Pose | null, source: Vec3 | null, enabled: boolean) {
  if (!enabled || !listener || !source) return { attenuation: 1, pan: 0 }
  return { attenuation: proximityVolume(listener.position, source), pan: directionalPan(listener, source) }
}

// A media element may only be associated with one source node. Retain the
// single graph for this element, even when spatial mode is disabled. Mute
// is enforced on both the element and the graph; no second playback route.
export class SpatialRoomAudio {
  private context?: AudioContext
  private source?: MediaElementAudioSourceNode
  private panner?: StereoPannerNode
  private gain?: GainNode
  private analyserNode?: AnalyserNode
  private busy = false
  private readonly media: HTMLMediaElement
  constructor(media: HTMLMediaElement) { this.media = media }
  get attached() { return !!this.source }
  get running() { return this.context?.state === 'running' }
  get pending() { return this.busy }
  get supported() {
    return typeof AudioContext !== 'undefined' && typeof AudioContext.prototype.createStereoPanner === 'function'
  }
  async enable(stillCurrent: () => boolean) {
    if (!this.supported || this.busy) return false
    this.busy = true
    try {
      const context = this.context ??= new AudioContext()
      if (context.state !== 'running') await context.resume()
      if (!stillCurrent() || context.state !== 'running') return false
      if (!this.source) {
        const panner = context.createStereoPanner()
        const gain = context.createGain()
        gain.gain.value = 0
        panner.connect(gain); gain.connect(context.destination)
        try {
          const source = context.createMediaElementSource(this.media)
          this.source = source; this.panner = panner; this.gain = gain
          source.connect(panner)
        } catch {
          panner.disconnect(); gain.disconnect()
          throw Error('Spatial graph unavailable')
        }
      }
      return true
    } catch { return false }
    finally { this.busy = false }
  }
  apply(gain: number, pan: number, muted: boolean) {
    if (!this.source || !this.gain || !this.panner || !this.context) return
    // The graph is the single volume control after attachment. Keep the
    // native element at unity rather than applying the chosen volume twice.
    this.media.volume = 1
    const now = this.context.currentTime
    this.gain.gain.cancelScheduledValues(now)
    this.panner.pan.cancelScheduledValues(now)
    this.gain.gain.setValueAtTime(muted ? 0 : Math.max(0, Math.min(1, gain)), now)
    this.panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now)
  }
  /**
   * An analyser on this element's existing graph, for the sky's music pulse
   * (t-105). It only listens: it is never connected to the speakers, so the
   * element still has exactly one playback route.
   */
  analyser(): AnalyserNode | undefined {
    if (!this.source || !this.context || this.context.state !== 'running') return undefined
    if (!this.analyserNode) {
      const analyser = this.context.createAnalyser()
      analyser.fftSize = PULSE_FFT_SIZE
      analyser.minDecibels = PULSE_MIN_DB
      analyser.maxDecibels = PULSE_MAX_DB
      analyser.smoothingTimeConstant = PULSE_SMOOTHING
      this.source.connect(analyser)
      this.analyserNode = analyser
    }
    return this.analyserNode
  }
  dispose() {
    this.apply(0, 0, true)
    this.analyserNode?.disconnect()
    this.source?.disconnect(); this.panner?.disconnect(); this.gain?.disconnect()
    if (this.context) void this.context.close().catch(() => {})
  }
}
