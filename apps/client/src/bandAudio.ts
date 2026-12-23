// The Band Stage's sound: every instrument is synthesised in the headset with
// Web Audio (owner direction 2026-12-21; no paid or account-bound sound
// source, and no sample file shipped or fetched). One context, one master
// bus with a limiter, one bus per instrument for its volume and mute, and an
// analyser tap that the sky's music pulse can follow. Notes are scheduled on
// the context clock, so everything lands on the band's one beat.
import { midiToHz } from '../../../packages/band/theory.ts'
import { pluckSamples } from '../../../packages/band/pluck.ts'
import type { VoiceSound, DrumVoice } from '../../../packages/band/kits.ts'
import type { SynthPatch } from '../../../packages/band/song.ts'

export type ToneKind = 'piano' | 'electric' | 'organ' | 'sax' | 'accordion'
/** A sounding note that can be let go: a held key, a blown sax note. */
export type HeldNote = { release(at?: number): void; level(value: number): void; bend(midi: number): void }

const SILENT = 0.0001

export class BandAudio {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private zoneGain: GainNode | null = null
  private tap: AnalyserNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private readonly buses = new Map<string, GainNode>()
  private readonly plucks = new Map<number, AudioBuffer>()
  private zoneLevel = 1

  /** Starts (or resumes) sound. Call it from a press: browsers start audio only after the player does something. */
  start(): AudioContext {
    if (!this.context) {
      const context = new AudioContext({ latencyHint: 'interactive' })
      const limiter = context.createDynamicsCompressor()
      limiter.threshold.value = -10
      limiter.knee.value = 6
      limiter.ratio.value = 12
      limiter.attack.value = 0.003
      limiter.release.value = 0.15
      this.zoneGain = context.createGain()
      this.zoneGain.gain.value = this.zoneLevel
      this.master = context.createGain()
      this.master.gain.value = 0.7
      this.tap = context.createAnalyser()
      this.tap.fftSize = 2048
      this.tap.smoothingTimeConstant = 0.2
      this.master.connect(limiter).connect(this.zoneGain).connect(context.destination)
      this.zoneGain.connect(this.tap)
      const noise = context.createBuffer(1, context.sampleRate, context.sampleRate)
      const data = noise.getChannelData(0)
      let seed = 22695477
      for (let i = 0; i < data.length; i++) { seed = (seed * 1103515245 + 12345) >>> 0; data[i] = (seed / 4294967296) * 2 - 1 }
      this.noiseBuffer = noise
      this.context = context
    }
    if (this.context.state === 'suspended') void this.context.resume()
    return this.context
  }
  get started() { return this.context !== null }
  get running() { return this.context?.state === 'running' }
  now() { return this.context?.currentTime ?? 0 }
  /** Output latency in seconds, for reporting: what a live hit waits before it is heard. */
  latency() { const c = this.context; return c ? (c.baseLatency ?? 0) + ((c as AudioContext & { outputLatency?: number }).outputLatency ?? 0) : 0 }
  analyser(): AnalyserNode | undefined { return this.tap ?? undefined }
  /** The master input, for sources the client mixes in itself (the microphone). */
  input(): GainNode | null { return this.master }

  /** Quieter outside the stage, as music through an open door. */
  setZoneLevel(level: number) {
    this.zoneLevel = level
    const c = this.context, g = this.zoneGain
    if (c && g) g.gain.setTargetAtTime(level, c.currentTime, 0.25)
  }

  bus(id: string): GainNode {
    const c = this.start()
    let bus = this.buses.get(id)
    if (!bus) { bus = c.createGain(); bus.connect(this.master!); this.buses.set(id, bus) }
    return bus
  }
  setPart(id: string, volume: number, muted: boolean) {
    const c = this.context
    if (!c) return
    this.bus(id).gain.setTargetAtTime(muted ? 0 : volume, c.currentTime, 0.02)
  }
  dropPart(id: string) {
    const bus = this.buses.get(id)
    if (bus) { bus.disconnect(); this.buses.delete(id) }
  }

  private envelope(at: number, peak: number, attack: number, decay: number, sustain: number) {
    const c = this.context!
    const gain = c.createGain()
    gain.gain.setValueAtTime(SILENT, at)
    gain.gain.exponentialRampToValueAtTime(Math.max(SILENT, peak), at + Math.max(0.002, attack))
    gain.gain.setTargetAtTime(Math.max(SILENT, peak * sustain), at + Math.max(0.002, attack), Math.max(0.01, decay) / 3)
    return gain
  }
  private noiseSource(at: number, seconds: number) {
    const source = this.context!.createBufferSource()
    source.buffer = this.noiseBuffer
    source.loop = true
    source.start(at, Math.random() * 0.5)
    source.stop(at + seconds + 0.05)
    return source
  }

  drum(voice: DrumVoice, sound: VoiceSound, at: number, velocity: number, part: string) {
    const c = this.start()
    const out = this.bus(part)
    const peak = sound.level * (0.25 + 0.75 * velocity)
    const end = at + sound.decay * 1.2 + 0.05
    if (sound.noise < 1) {
      const osc = c.createOscillator()
      osc.type = voice === 'snare' ? 'triangle' : 'sine'
      const sweep = voice === 'kick' ? 3.2 : voice.endsWith('tom') ? 1.6 : 1.2
      osc.frequency.setValueAtTime(sound.pitch * sweep, at)
      osc.frequency.exponentialRampToValueAtTime(sound.pitch, at + Math.min(0.12, sound.decay * 0.35))
      const gain = this.envelope(at, peak * (1 - sound.noise), 0.002, sound.decay, 0)
      osc.connect(gain).connect(out)
      osc.start(at); osc.stop(end)
    }
    if (sound.noise > 0) {
      const source = this.noiseSource(at, sound.decay * 1.2)
      const filter = c.createBiquadFilter()
      if (voice === 'hat' || voice === 'open-hat' || voice === 'crash' || voice === 'ride') { filter.type = 'highpass'; filter.frequency.value = sound.pitch * (0.6 + 0.3 * sound.tone) }
      else { filter.type = 'bandpass'; filter.frequency.value = sound.pitch * (voice === 'snare' ? 8 : 1.4) * (0.5 + sound.tone); filter.Q.value = 0.8 }
      const gain = c.createGain()
      gain.gain.setValueAtTime(SILENT, at)
      if (voice === 'clap') {
        // Three quick slaps and a tail, as a clap does.
        for (let i = 0; i < 3; i++) {
          gain.gain.setValueAtTime(peak * sound.noise, at + i * 0.011)
          gain.gain.exponentialRampToValueAtTime(peak * 0.15, at + i * 0.011 + 0.009)
        }
        gain.gain.setTargetAtTime(SILENT, at + 0.034, sound.decay / 3)
      } else {
        gain.gain.exponentialRampToValueAtTime(Math.max(SILENT, peak * sound.noise), at + 0.002)
        gain.gain.setTargetAtTime(SILENT, at + 0.002, sound.decay / 3)
      }
      source.connect(filter).connect(gain).connect(out)
    }
  }

  /** A keyboard, sax or accordion note; returns the note so it can be held and let go. */
  tone(kind: ToneKind, midi: number, at: number, velocity: number, part: string): HeldNote {
    const c = this.start()
    const out = this.bus(part)
    const hz = midiToHz(midi)
    const nodes: (OscillatorNode | AudioBufferSourceNode)[] = []
    const ratios = new Map<OscillatorNode, number>()
    const osc = (type: OscillatorType, ratio: number, level: number, into: AudioNode, detune = 0) => {
      const o = c.createOscillator()
      ratios.set(o, ratio)
      o.type = type
      o.frequency.value = hz * ratio
      o.detune.value = detune
      const g = c.createGain()
      g.gain.value = level
      o.connect(g).connect(into)
      o.start(at)
      nodes.push(o)
      return o
    }
    const v = 0.2 + 0.8 * velocity
    let env: GainNode
    let release = 0.12
    let pitched: OscillatorNode[] = []
    if (kind === 'piano') {
      const filter = c.createBiquadFilter()
      filter.type = 'lowpass'; filter.frequency.value = Math.min(9000, hz * 6 + 1200)
      const ring = Math.max(0.5, 2.8 - (midi - 48) * 0.035)
      env = this.envelope(at, 0.32 * v, 0.004, ring, 0)
      filter.connect(env)
      pitched = [osc('triangle', 1, 0.8, filter), osc('sine', 2, 0.25, filter), osc('sine', 3, 0.08, filter)]
    } else if (kind === 'electric') {
      env = this.envelope(at, 0.3 * v, 0.003, 1.6, 0.05)
      const carrier = osc('sine', 1, 1, env)
      const mod = c.createOscillator()
      mod.frequency.value = hz * 14
      const depth = c.createGain()
      depth.gain.setValueAtTime(hz * 2.2 * v, at)
      depth.gain.setTargetAtTime(hz * 0.2, at, 0.2)
      mod.connect(depth).connect(carrier.frequency)
      mod.start(at)
      nodes.push(mod)
      pitched = [carrier]
    } else if (kind === 'organ') {
      env = this.envelope(at, 0.16 * v, 0.008, 0.1, 1)
      release = 0.06
      pitched = [osc('sine', 1, 1, env), osc('sine', 2, 0.6, env), osc('sine', 3, 0.35, env), osc('sine', 4, 0.2, env)]
    } else if (kind === 'sax') {
      // A reed: a bright buzz through a soft body, a little vibrato once the note settles, and breath.
      const body = c.createBiquadFilter()
      body.type = 'lowpass'; body.frequency.value = 2400; body.Q.value = 1.2
      const formant = c.createBiquadFilter()
      formant.type = 'peaking'; formant.frequency.value = 1300; formant.gain.value = 6; formant.Q.value = 1.4
      env = this.envelope(at, 0.22 * v, 0.045, 0.3, 0.85)
      body.connect(formant).connect(env)
      const reed = osc('sawtooth', 1, 0.7, body)
      const square = osc('square', 1, 0.18, body)
      const vibrato = c.createOscillator()
      vibrato.frequency.value = 5.3
      const vibratoDepth = c.createGain()
      vibratoDepth.gain.setValueAtTime(0, at)
      vibratoDepth.gain.linearRampToValueAtTime(9, at + 0.45)
      vibrato.connect(vibratoDepth)
      vibratoDepth.connect(reed.detune); vibratoDepth.connect(square.detune)
      vibrato.start(at)
      nodes.push(vibrato)
      const breath = this.noiseSource(at, 30)
      const breathFilter = c.createBiquadFilter()
      breathFilter.type = 'bandpass'; breathFilter.frequency.value = hz * 3; breathFilter.Q.value = 2
      const breathGain = c.createGain()
      breathGain.gain.value = 0.05
      breath.connect(breathFilter).connect(breathGain).connect(env)
      nodes.push(breath)
      pitched = [reed, square]
      release = 0.09
    } else {
      // Accordion: two reeds a few cents apart (the musette shimmer) and a slow bellows swell.
      const body = c.createBiquadFilter()
      body.type = 'lowpass'; body.frequency.value = 3200; body.Q.value = 0.7
      env = this.envelope(at, 0.18 * v, 0.06, 0.2, 0.9)
      body.connect(env)
      pitched = [osc('sawtooth', 1, 0.45, body, -7), osc('sawtooth', 1, 0.45, body, 7), osc('square', 0.5, 0.12, body)]
      release = 0.1
    }
    env.connect(out)
    const longest = at + 30
    for (const node of nodes) node.stop(longest)
    let released = false
    return {
      release: (when = c.currentTime) => {
        if (released) return
        released = true
        const t = Math.max(when, at + 0.01)
        env.gain.cancelScheduledValues(t)
        env.gain.setTargetAtTime(SILENT, t, release / 3)
        for (const node of nodes) node.stop(t + release * 3 + 0.05)
      },
      level: (value: number) => { env.gain.setTargetAtTime(Math.max(SILENT, 0.22 * value), c.currentTime, 0.03) },
      bend: (next: number) => { for (const o of pitched) o.frequency.setTargetAtTime(midiToHz(next) * (ratios.get(o) ?? 1), c.currentTime, 0.015) },
    }
  }

  /** A synth note with its own patch. */
  synth(patch: SynthPatch, midi: number, at: number, velocity: number, part: string): HeldNote {
    const c = this.start()
    const hz = midiToHz(midi)
    const filter = c.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = patch.resonance
    filter.frequency.setValueAtTime(Math.min(16000, patch.cutoff * 1.8), at)
    filter.frequency.setTargetAtTime(patch.cutoff, at + patch.attack, Math.max(0.02, patch.decay) / 3)
    const env = this.envelope(at, 0.2 * (0.25 + 0.75 * velocity), patch.attack, patch.decay, patch.sustain)
    filter.connect(env).connect(this.bus(part))
    const oscs: OscillatorNode[] = []
    for (const detune of patch.detune > 0 ? [-patch.detune / 2, patch.detune / 2] : [0]) {
      const o = c.createOscillator()
      o.type = patch.wave
      o.frequency.value = hz
      o.detune.value = detune
      const g = c.createGain()
      g.gain.value = patch.detune > 0 ? 0.6 : 1
      o.connect(g).connect(filter)
      o.start(at)
      o.stop(at + 30)
      oscs.push(o)
    }
    let released = false
    return {
      release: (when = c.currentTime) => {
        if (released) return
        released = true
        const t = Math.max(when, at + 0.01)
        env.gain.cancelScheduledValues(t)
        env.gain.setTargetAtTime(SILENT, t, patch.release / 3)
        for (const o of oscs) o.stop(t + patch.release * 3 + 0.05)
      },
      level: (value: number) => { env.gain.setTargetAtTime(Math.max(SILENT, 0.2 * value * patch.sustain), c.currentTime, 0.03) },
      bend: (next: number) => { for (const o of oscs) o.frequency.setTargetAtTime(midiToHz(next), c.currentTime, 0.015) },
    }
  }

  /** One ukulele string. */
  pluck(midi: number, at: number, velocity: number, part: string) {
    const c = this.start()
    let buffer = this.plucks.get(midi)
    if (!buffer) {
      const samples = pluckSamples(midiToHz(midi), c.sampleRate, 1.8, 0.55, 0.55, midi)
      buffer = c.createBuffer(1, samples.length, c.sampleRate)
      buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0)
      this.plucks.set(midi, buffer)
    }
    const source = c.createBufferSource()
    source.buffer = buffer
    const body = c.createBiquadFilter()
    body.type = 'peaking'; body.frequency.value = 420; body.gain.value = 4
    const gain = c.createGain()
    gain.gain.value = 0.32 * (0.25 + 0.75 * velocity)
    source.connect(body).connect(gain).connect(this.bus(part))
    source.start(at)
  }

  dispose() {
    for (const bus of this.buses.values()) bus.disconnect()
    this.buses.clear()
    void this.context?.close()
    this.context = null
  }
}
