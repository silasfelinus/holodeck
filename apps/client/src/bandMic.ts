// The Band Stage microphone with voice effects (owner direction 2026-12-21:
// "Microphone(voice modulator)"). The headset's own microphone, through a
// Web Audio effect chain, out of the band's speakers. It opens only when the
// player switches it on, after the browser's own permission prompt, and it
// closes when they switch it off or leave the stage. Nothing is recorded,
// kept or sent anywhere: the sound goes from the microphone to the speakers.
import type { MicPart } from '../../../packages/band/song.ts'

export type MicEffect = MicPart['effect']
export const MIC_EFFECT_LABELS: Record<MicEffect, string> = {
  clean: 'Clean', robot: 'Robot', deep: 'Deep', chipmunk: 'Chipmunk', echo: 'Echo', radio: 'Radio',
}

/** Semitones each pitch effect shifts by. */
export const PITCH_SHIFT: Partial<Record<MicEffect, number>> = { deep: -5, chipmunk: 7 }

/**
 * A delay-line pitch shifter: two delays swept by sawtooth ramps, each faded
 * in while the other wraps, so the voice moves up or down without changing
 * its speed. Classic and cheap, fine for a voice effect.
 */
function pitchShifter(context: AudioContext, semitones: number): { input: GainNode; output: GainNode; stop(): void } {
  const input = context.createGain(), output = context.createGain()
  const span = 0.1
  const ratio = 2 ** (semitones / 12)
  // A delay that changes by -(ratio - 1) seconds a second shifts pitch by `ratio`.
  const sweep = Math.abs(ratio - 1)
  const period = span / sweep
  const rate = context.sampleRate
  const length = Math.round(period * rate)
  const ramp = context.createBuffer(1, length, rate), fade = context.createBuffer(1, length, rate)
  const r = ramp.getChannelData(0), f = fade.getChannelData(0)
  for (let i = 0; i < length; i++) {
    const t = i / length
    r[i] = ratio > 1 ? 1 - t : t
    f[i] = Math.sin(Math.PI * t)
  }
  const sources: AudioBufferSourceNode[] = []
  const start = context.currentTime + 0.05
  for (const offset of [0, period / 2]) {
    const delay = context.createDelay(span * 2)
    delay.delayTime.value = 0
    const rampSource = context.createBufferSource()
    rampSource.buffer = ramp; rampSource.loop = true
    const depth = context.createGain()
    depth.gain.value = span
    rampSource.connect(depth).connect(delay.delayTime)
    const fadeSource = context.createBufferSource()
    fadeSource.buffer = fade; fadeSource.loop = true
    const level = context.createGain()
    level.gain.value = 0
    fadeSource.connect(level.gain)
    input.connect(delay).connect(level).connect(output)
    rampSource.start(start + offset); fadeSource.start(start + offset)
    sources.push(rampSource, fadeSource)
  }
  return { input, output, stop: () => { for (const s of sources) { try { s.stop() } catch { /* already stopped */ } } } }
}

export class BandMic {
  private stream: MediaStream | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private chain: { input: AudioNode; nodes: AudioNode[]; stop(): void } | null = null
  private effect: MicEffect = 'clean'
  private meter: AnalyserNode | null = null
  private level = new Uint8Array(256)
  private opening = false

  get live() { return this.stream !== null }
  get busy() { return this.opening }
  static available() { return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia }

  /** Opens the microphone into `out`. Resolves false if the browser or the player says no. */
  async open(context: AudioContext, out: AudioNode, effect: MicEffect, tempo: number): Promise<boolean> {
    if (this.stream || this.opening) return this.live
    if (!BandMic.available()) return false
    this.opening = true
    try {
      // Echo cancellation keeps the stage speakers out of the microphone.
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } })
      this.source = context.createMediaStreamSource(this.stream)
      this.meter = context.createAnalyser()
      this.meter.fftSize = 512
      this.source.connect(this.meter)
      this.setEffect(context, out, effect, tempo)
      return true
    } catch {
      this.close()
      return false
    } finally { this.opening = false }
  }

  /** Swaps the effect chain while the microphone stays open. */
  setEffect(context: AudioContext, out: AudioNode, effect: MicEffect, tempo: number) {
    this.effect = effect
    if (!this.source) return
    this.chain?.stop()
    this.chain = null
    const nodes: AudioNode[] = []
    const keep = <T extends AudioNode>(node: T) => { nodes.push(node); return node }
    let stop = () => {}
    const input = keep(context.createGain())
    // Shape the voice for a stage: cut rumble, lift presence.
    const low = keep(context.createBiquadFilter())
    low.type = 'highpass'; low.frequency.value = 110
    input.connect(low)
    let tail: AudioNode = low
    if (effect === 'robot') {
      const ring = keep(context.createGain())
      ring.gain.value = 0
      const carrier = context.createOscillator()
      carrier.type = 'square'; carrier.frequency.value = 55
      carrier.connect(ring.gain)
      carrier.start()
      tail.connect(ring)
      tail = ring
      stop = () => { try { carrier.stop() } catch { /* stopped */ } }
    } else if (effect === 'deep' || effect === 'chipmunk') {
      const shifter = pitchShifter(context, PITCH_SHIFT[effect]!)
      nodes.push(shifter.input, shifter.output)
      tail.connect(shifter.input)
      tail = shifter.output
      stop = shifter.stop
    } else if (effect === 'echo') {
      // A dotted eighth at the song's tempo, so the echoes land in time.
      const delay = keep(context.createDelay(2))
      delay.delayTime.value = Math.min(1.9, (60 / tempo) * 0.75)
      const feedback = keep(context.createGain())
      feedback.gain.value = 0.38
      const wet = keep(context.createGain())
      wet.gain.value = 0.6
      const mix = keep(context.createGain())
      tail.connect(mix)
      tail.connect(delay)
      delay.connect(feedback).connect(delay)
      delay.connect(wet).connect(mix)
      tail = mix
    } else if (effect === 'radio') {
      const band = keep(context.createBiquadFilter())
      band.type = 'bandpass'; band.frequency.value = 1700; band.Q.value = 0.9
      const shaper = keep(context.createWaveShaper())
      const curve = new Float32Array(1024)
      for (let i = 0; i < curve.length; i++) { const x = (i / (curve.length - 1)) * 2 - 1; curve[i] = Math.tanh(3 * x) }
      shaper.curve = curve
      tail.connect(band).connect(shaper)
      tail = shaper
    }
    const presence = keep(context.createBiquadFilter())
    presence.type = 'peaking'; presence.frequency.value = 3000; presence.gain.value = 3
    tail.connect(presence).connect(out)
    this.source.connect(input)
    this.chain = { input, nodes, stop }
  }

  /** How loud the voice is right now, 0..1, for the stage's level light. */
  loudness(): number {
    if (!this.meter) return 0
    if (this.level.length !== this.meter.fftSize) this.level = new Uint8Array(this.meter.fftSize)
    this.meter.getByteTimeDomainData(this.level)
    let peak = 0
    for (const v of this.level) peak = Math.max(peak, Math.abs(v - 128))
    return Math.min(1, peak / 100)
  }

  close() {
    this.chain?.stop()
    for (const node of this.chain?.nodes ?? []) node.disconnect()
    this.chain = null
    this.source?.disconnect()
    this.source = null
    this.meter = null
    for (const track of this.stream?.getTracks() ?? []) track.stop()
    this.stream = null
  }
  current() { return this.effect }
}
