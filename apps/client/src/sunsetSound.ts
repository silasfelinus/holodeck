// What Nuclear Sunset sounds like by itself (Conductor resonance-worlds t-033): surf on a long
// beach, gulls that have been at the wrong lunch, a buoy, and a counter that ticks now and then.
// All of it steps back when music plays. What answers a hand does so in the notes of the song.
// And The Half-Lifes: with nothing on, the drummer can be asked to count in a tune of their own
// (packages/sunset/tune.ts), which the Resonance Engine then hears like any band. Made on the
// spot; no recordings.
import type { Vec3 } from '../../../packages/sunset/plan.ts'
import { AGAIN, LENGTH, TEMPO, score, seconds } from '../../../packages/sunset/tune.ts'
import type { BeachWonderId } from '../../../packages/sunset/wonders.ts'

const NOTE = (note: number, octave: number) => 440 * 2 ** ((note - 9) / 12 + octave - 4), RATE = 32_000
const pitch = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
/** One string, plucked near the bridge: a burst of noise that goes round and round and loses its edge. */
function pluck(midi: number, long: number, bright: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(long * RATE)), loop = RATE / pitch(midi), n = Math.floor(loop), over = loop - n, ring = new Float32Array(n + 2); let seed = midi * 7919 + 13
  for (let i = 0; i < n; i++) { seed = seed * 16807 % 2147483647; ring[i] = seed / 1073741823.5 - 1 } for (let i = n - 1, k = Math.floor(n * 0.13); i >= k; i--) ring[i] = ring[i]! - ring[i - k]!
  let last = 0; for (let i = 0, at = 0; i < out.length; i++) { const next = (at + 1) % n, value = ring[at]! * (1 - over) + ring[next]! * over; last = value * bright + last * (1 - bright); out[i] = ring[at]!; ring[at] = last * 0.9965; at = next }
  return out
}
/** The tune, played through once into one long buffer, off to one side of everything else. */
export async function perform(): Promise<AudioBuffer> {
  const off = new OfflineAudioContext(1, Math.ceil((seconds(LENGTH) + 0.02) * RATE), RATE), strings = new Map<string, AudioBuffer>(), string = (midi: number, long: number, bright: number) => { const key = midi + '/' + bright; let b = strings.get(key); if (!b) { const d = pluck(midi, long, bright); b = off.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); strings.set(key, b) } return b }
  const noise = off.createBuffer(1, RATE, RATE); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }
  const master = off.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 5; master.attack.value = 0.004; master.release.value = 0.12; const up = off.createGain(); up.gain.value = 1.15; master.connect(up); up.connect(off.destination)
  // The tank: three springs, more drip than hall.
  const spring = off.createConvolver(), tank = off.createBuffer(1, Math.floor(RATE * 1.5), RATE); { const d = tank.getChannelData(0); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / RATE; low += (Math.random() * 2 - 1 - low) * 0.45; d[i] = low * Math.exp(-t * 3.6) * (0.35 + 0.65 * Math.max(0, Math.sin(t * 190 + 60 * Math.exp(-t * 5)) * Math.sin(t * 143))) } } spring.buffer = tank; const wet = off.createGain(); wet.gain.value = 0.42; spring.connect(wet); wet.connect(master)
  const amp = (gain: number, low: number, peak: number, lift: number, send: number) => { const g = off.createGain(), a = off.createBiquadFilter(), b = off.createBiquadFilter(); g.gain.value = gain; a.type = 'highpass'; a.frequency.value = low; b.type = 'peaking'; b.frequency.value = peak; b.gain.value = lift; b.Q.value = 0.9; g.connect(a); a.connect(b); b.connect(master); if (send) { const s = off.createGain(); s.gain.value = send; b.connect(s); s.connect(spring) } return g }
  const lead = amp(0.62, 170, 2600, 7, 0.9), chop = amp(0.20, 260, 3200, 5, 0.7), bass = amp(0.72, 34, 700, 3, 0), sax = amp(0.115, 160, 1150, 6, 0.35), kit = amp(1, 20, 5000, 0, 0.10)
  const shake = off.createOscillator(), deep = off.createGain(); shake.frequency.value = 7.2; deep.gain.value = 0.11; shake.connect(deep); deep.connect(lead.gain); shake.start()
  const env = (t: number, long: number, loud: number, to: AudioNode, attack = 0.002) => { const g = off.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, loud), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + long); g.connect(to); return g }
  const hiss = (t: number, long: number, loud: number, kind: BiquadFilterType, at: number, q = 0.8) => { const s = off.createBufferSource(), f = off.createBiquadFilter(); s.buffer = noise; s.loop = true; f.type = kind; f.frequency.value = at; f.Q.value = q; s.connect(f); f.connect(env(t, long, loud, kit)); s.start(t, (t * 7.3) % 0.8); s.stop(t + long + 0.02) }
  const thud = (t: number, from: number, to: number, long: number, loud: number) => { const o = off.createOscillator(); o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + long * 0.45); o.connect(env(t, long, loud, kit)); o.start(t); o.stop(t + long + 0.02) }
  const play = (n: ReturnType<typeof score>[number]) => {
    const t = seconds(n.at), long = seconds(n.long)
    if (n.voice === 'lead' || n.voice === 'chop' || n.voice === 'bass') { const s = off.createBufferSource(), g = off.createGain(), hold = n.voice === 'lead' ? Math.max(0.16, long) : long; s.buffer = n.voice === 'bass' ? string(n.note, 1.1, 0.42) : string(n.note, 1.6, n.voice === 'chop' ? 0.72 : 0.82); g.gain.setValueAtTime(n.loud, t); g.gain.setValueAtTime(n.loud, t + hold * 0.86); g.gain.linearRampToValueAtTime(0, t + hold + 0.05); s.connect(g); g.connect(n.voice === 'lead' ? lead : n.voice === 'chop' ? chop : bass); if (n.voice === 'bass') { const o = off.createOscillator(); o.type = 'triangle'; o.frequency.value = pitch(n.note); o.connect(env(t, long + 0.06, 0.55 * n.loud, bass, 0.006)); o.start(t); o.stop(t + long + 0.1) } s.start(t); s.stop(t + hold + 0.08) }
    else if (n.voice === 'sax') { const g = off.createGain(), f = off.createBiquadFilter(), way = off.createOscillator(), wide = off.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(3000, t + 0.08); f.Q.value = 2; way.frequency.value = 5.4; wide.gain.setValueAtTime(0, t); wide.gain.linearRampToValueAtTime(pitch(n.note) * 0.013, t + 0.3); way.connect(wide); for (const [type, off_] of [['sawtooth', 0.997], ['square', 1.003]] as const) { const o = off.createOscillator(); o.type = type; o.frequency.setValueAtTime(pitch(n.note) * 0.94, t); o.frequency.exponentialRampToValueAtTime(pitch(n.note) * off_, t + 0.05); wide.connect(o.frequency); o.connect(f); o.start(t); o.stop(t + long + 0.05) } g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(n.loud, t + 0.035); g.gain.setValueAtTime(n.loud * 0.85, t + Math.max(0.04, long * 0.82)); g.gain.linearRampToValueAtTime(0, t + long + 0.02); f.connect(g); g.connect(sax); way.start(t); way.stop(t + long + 0.05) }
    else if (n.voice === 'kick') { thud(t, 150, 48, 0.26, 0.85 * n.loud); hiss(t, 0.012, 0.18, 'highpass', 2500) } else if (n.voice === 'snare') { thud(t, 240, 170, 0.11, 0.34 * n.loud); hiss(t, 0.17, 0.42 * n.loud, 'bandpass', 2600, 0.5); hiss(t, 0.09, 0.2 * n.loud, 'highpass', 5200) }
    else if (n.voice === 'tom') thud(t, pitch(n.note) * 1.5, pitch(n.note), 0.24, 0.55 * n.loud); else if (n.voice === 'hat') hiss(t, 0.05, 0.10 * n.loud, 'highpass', 8200); else if (n.voice === 'crash') { hiss(t, 1.5, 0.20 * n.loud, 'highpass', 4800); hiss(t, 0.5, 0.10 * n.loud, 'bandpass', 3100, 2) } else { thud(t, 2200, 1700, 0.05, 0.3 * n.loud); hiss(t, 0.02, 0.15, 'bandpass', 3000) }
  }
  // Two seconds of notes are laid out at a time, just before they are due: every note that waits costs the
  // render as much as one that sounds, and all of them at once took it twenty seconds.
  const notes = score().map(n => [seconds(n.at), n] as const).sort((a, b) => a[0] - b[0]), PAGE = 2, EARLY = 0.1; let next = 0
  const turn = (until: number) => { for (; next < notes.length && notes[next]![0] < until; next++) play(notes[next]![1]) }
  if (!off.suspend) turn(Infinity); else { turn(PAGE); for (let at = PAGE; at < seconds(LENGTH); at += PAGE) void off.suspend(at - EARLY).then(() => { turn(at + PAGE); return off.resume() }) }
  return off.startRendering()
}

export class BeachSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private shore: GainNode | null = null
  private surf: { gain: GainNode; tone: BiquadFilterNode } | null = null
  private room: AudioNode | null = null
  private level = 0
  private next = 4
  private gig_: { source: AudioBufferSourceNode; gain: GainNode; node: AnalyserNode; from: number } | null = null
  private tune: AudioBuffer | null = null
  private learning = false
  private isotopePending = false
  /** Where the band is to play, from when it was asked: a page has no sound until somebody's first press, and that may be this one. */
  private wanted: Vec3 | null = null
  /** `level` 0 away to 1 there; `music` how much of it there is; `at` in the beach's metres; `wash` how far up the sand the last wave is, 0 to 1. */
  update(level: number, music: number, at: Vec3, look: Vec3 = [0, 0, 1], wash = 0) {
    this.level = level
    if (level <= 0 && this.plays) this.rest()
    if (!this.context) { if (level <= 0 || !navigator.userActivation?.hasBeenActive) return; this.start() }
    const { context, master, shore, surf } = this
    if (!context || !master || !shore || !surf) return
    if (level > 0 && context.state === 'suspended') void context.resume().catch(() => {})
    if (this.wanted && !this.gig_ && !this.learning) this.strike()
    const now = context.currentTime; master.gain.setTargetAtTime(level, now, 0.5); shore.gain.setTargetAtTime(1 - 0.90 * Math.min(1, music), now, 1.2); surf.gain.gain.setTargetAtTime(0.10 + 0.34 * wash, now, 0.35); surf.tone.frequency.setTargetAtTime(700 + 2600 * wash, now, 0.4)
    const ears = context.listener, [x, y, z] = at, [fx, fy, fz] = look
    // Web Audio's ears are right-handed: its z runs the other way.
    if (ears.positionX) { ears.positionX.value = x; ears.positionY.value = y; ears.positionZ.value = -z; ears.forwardX.value = fx; ears.forwardY.value = fy; ears.forwardZ.value = -fz } else { ears.setPosition(x, y, -z); ears.setOrientation(fx, fy, -fz, 0, 1, 0) }
    if (level <= 0 && context.state === 'running' && master.gain.value < 0.004) void context.suspend().catch(() => {})
    if (level > 0 && now > this.next) { this.next = now + 5 + Math.random() * 12; if (music < 0.3) { const k = Math.random(); if (k < 0.55) this.gull(); else if (k < 0.8) this.buoy(); else this.counter() } }
  }
  private start() {
    try {
      const context = this.context = new AudioContext(), master = this.master = context.createGain(), shore = this.shore = context.createGain(); master.gain.value = 0; master.connect(context.destination); shore.connect(master)
      const long = context.sampleRate * 6, noise = context.createBuffer(2, long, context.sampleRate); for (let side = 0; side < 2; side++) { const d = noise.getChannelData(side); let pink = 0; for (let i = 0; i < long; i++) { pink = 0.93 * pink + 0.07 * (Math.random() * 2 - 1); d[i] = pink * 1.8 } const seam = context.sampleRate >> 1; for (let i = 0; i < seam; i++) { const k = i / seam; d[i] = d[i]! * k + d[long - seam + i]! * (1 - k) } }
      const bed = (loud: number, high: number, low: number) => { const s = context.createBufferSource(), tone = context.createBiquadFilter(), floor = context.createBiquadFilter(), gain = context.createGain(); s.buffer = noise; s.loop = true; s.loopEnd = 5.5; tone.type = 'lowpass'; tone.frequency.value = high; floor.type = 'highpass'; floor.frequency.value = low; gain.gain.value = loud; s.connect(tone); tone.connect(floor); floor.connect(gain); gain.connect(shore); s.start(0, Math.random() * 4); return { gain, tone } }
      this.surf = bed(0.12, 800, 60); bed(0.05, 240, 30)
      const echo = context.createConvolver(), tail = context.createBuffer(2, Math.floor(context.sampleRate * 1.8), context.sampleRate), wet = context.createGain(); for (let side = 0; side < 2; side++) { const d = tail.getChannelData(side); let smooth = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; smooth += ((Math.random() * 2 - 1) - smooth) * (0.6 - 0.4 * t); d[i] = smooth * (1 - t) ** 3 } } echo.buffer = tail; wet.gain.value = 0.30; echo.connect(wet); wet.connect(master); this.room = echo
    } catch { this.context = this.master = this.shore = this.surf = null }
  }
  private get ready() { const { context, master } = this; return context && master && this.level > 0 && context.state === 'running' ? { context, master, now: context.currentTime } : null }
  private from(on: { context: AudioContext; master: GainNode }, at: Vec3, into: AudioNode = on.master, near = 3): AudioNode {
    const place = on.context.createPanner(); place.panningModel = 'HRTF'; place.distanceModel = 'inverse'; place.refDistance = near; place.rolloffFactor = 0.8
    if (place.positionX) { place.positionX.value = at[0]; place.positionY.value = at[1]; place.positionZ.value = -at[2] } else place.setPosition(at[0], at[1], -at[2])
    place.connect(into); if (this.room) place.connect(this.room)
    return place
  }
  private tone(out: AudioNode, from: number, to: number, start: number, long: number, loud: number, attack = 0.004, type: OscillatorType = 'sine', shake = 0, done?: () => void) {
    const on = this.ready; if (!on) return
    const t = on.now + start, tone = on.context.createOscillator(), g = on.context.createGain()
    tone.type = type; tone.frequency.setValueAtTime(from, t); if (to !== from) tone.frequency.exponentialRampToValueAtTime(to, t + long * 0.8)
    if (shake) { const w = on.context.createOscillator(), d = on.context.createGain(); w.frequency.value = 6.2; d.gain.value = from * shake; w.connect(d); d.connect(tone.frequency); w.start(t); w.stop(t + long + 0.05) }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + long)
    tone.connect(g); g.connect(out); tone.onended = () => { g.disconnect(); done?.() }; tone.start(t); tone.stop(t + long + 0.05)
  }
  private hiss(out: AudioNode, start: number, long: number, loud: number, at: number, to = at, attack = 0.004) {
    const on = this.ready; if (!on) return
    const t = on.now + start, n = Math.floor(on.context.sampleRate * Math.min(2.5, long + 0.05)), b = on.context.createBuffer(1, n, on.context.sampleRate), d = b.getChannelData(0), s = on.context.createBufferSource(), f = on.context.createBiquadFilter(), g = on.context.createGain(); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
    s.buffer = b; f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(at, t); if (to !== at) f.frequency.exponentialRampToValueAtTime(to, t + long * 0.8); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + long); s.connect(f); f.connect(g); g.connect(out); s.onended = () => g.disconnect(); s.start(t); s.stop(t + long + 0.04)
  }

  // --- the band ----------------------------------------------------------
  /** Whether The Half-Lifes play their own tune, or are on their way to it. */
  get plays() { return !!this.wanted }
  /** Counts them in. They learn it the first time, which takes them a moment. */
  gig(at: Vec3) { this.wanted = at; if (!this.gig_ && !this.learning) this.strike() }
  private strike() {
    const at = this.wanted, ready = this.ready; if (!at || !ready) return
    const begin = () => { const on = this.ready, { tune } = this; if (!on || !tune || this.gig_ || !this.wanted) return
      const { context } = on, source = context.createBufferSource(), gain = context.createGain(), node = context.createAnalyser(), place = this.from(on, at, on.master, 11), wide = context.createGain(); source.buffer = tune; source.loop = true; source.loopStart = seconds(AGAIN); source.loopEnd = seconds(LENGTH); wide.gain.value = 0.28; gain.gain.value = 0.55; source.connect(node); source.connect(gain); gain.connect(place); gain.connect(wide); wide.connect(on.master); source.start(); this.gig_ = { source, gain, node, from: context.currentTime } }
    if (this.tune) { begin(); return }
    const sticks = this.from(ready, at, ready.master, 11); for (let i = 0; i < 4; i++) this.hiss(sticks, i * 60 / TEMPO * 2, 0.04, 0.5, 2600)
    this.learning = true; void perform().then(b => { this.tune = b; this.learning = false; begin() }, () => { this.learning = false; this.wanted = null })
  }
  /** They let the last chord ring. */
  rest() { const { gig_: g, context } = this; this.wanted = null; if (!g || !context) return; this.gig_ = null; g.gain.gain.setTargetAtTime(0, context.currentTime, 0.18); g.source.stop(context.currentTime + 1); g.source.onended = () => { g.gain.disconnect(); g.node.disconnect() } }
  /** What the Resonance Engine listens to while they do (roomEars.ts, `band`). */
  pulse(): { node: AnalyserNode; position: number } | null { const { gig_: g, context } = this; return g && context?.state === 'running' && this.level > 0 ? { node: g.node, position: context.currentTime - g.from } : null }

  // --- what answers ------------------------------------------------------
  /** A surfboard, knocked: a marimba with salt in it. */
  board(note: number, at: Vec3, hard: number) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, 4), loud = 0.12 + 0.16 * hard; this.tone(out, p, p, 0, 1.0, loud); this.tone(out, p * 3.98, p * 3.95, 0, 0.18, loud * 0.4); this.hiss(out, 0, 0.03, loud * 0.4, 1800) }
  /** An oil drum with a scale beaten into it. */
  pan(note: number, at: Vec3, hard: number) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, 4), loud = 0.13 + 0.17 * hard; this.tone(out, p * 0.99, p, 0, 1.5, loud, 0.006); this.tone(out, p * 2.01, p * 2, 0.004, 1.0, loud * 0.55, 0.012); this.tone(out, p * 3.02, p * 3, 0.004, 0.45, loud * 0.28, 0.01); this.tone(out, p / 2, p / 2, 0, 0.3, loud * 0.4) }
  /** Clunk, and the hiss between two channels. */
  tube(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); this.tone(out, 190, 90, 0, 0.06, 0.28, 0.002, 'square'); this.hiss(out, 0.03, 0.5, 0.16, 3200, 5200); this.tone(out, NOTE(note, 5), NOTE(note, 5), 0.38, 0.35, 0.05, 0.01, 'triangle') }
  /** Rings along a rail, and somebody who was not expecting that. */
  cabana(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); for (let i = 0; i < 7; i++) this.tone(out, 2600 + i * 210, 2400 + i * 200, i * 0.032, 0.05, 0.03, 0.002, 'triangle'); const p = NOTE(note, 4); this.tone(out, p * 0.8, p * 1.9, 0.34, 0.34, 0.12, 0.03, 'triangle', 0.03); this.tone(out, p * 1.9, p * 0.7, 0.62, 0.5, 0.09, 0.02, 'triangle', 0.05) }
  whistle(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); for (const [t, long] of [[0, 0.22], [0.30, 0.62]] as const) { this.tone(out, 2350, 2420, t, long, 0.07, 0.02, 'triangle', 0.035); this.hiss(out, t, long, 0.03, 2500) } }
  /** What each of the four has to say: a croon, a bark, a horn and eight feet. */
  monster(index: number, note: number, at: Vec3) {
    const on = this.ready; if (!on) return; const out = this.from(on, at, on.master, 16), p = NOTE(note, 3)
    if (index === 0) for (const [k, loud] of [[1, 0.20], [2, 0.12], [3, 0.05]] as const) this.tone(out, p * k * 0.8, p * k, 0, 1.8, loud, 0.14, 'triangle', 0.02); else if (index === 1) for (const t of [0, 0.32]) { this.tone(out, p * 0.75, p * 0.42, t, 0.3, 0.26, 0.02, 'sawtooth'); this.tone(out, p * 0.5, p * 0.3, t, 0.34, 0.24, 0.02) } else if (index === 2) { for (const k of [1, 1.25, 1.5]) this.tone(out, p * 0.5 * k, p * 0.5 * k, 0, 1.5, 0.10, 0.06, 'sawtooth'); this.tone(out, 900, 400, 1.5, 0.05, 0.2, 0.002, 'square') } else [0, 4, 7, 12, 7, 12, 16, 19].forEach((n, i) => this.tone(out, NOTE(note + n, 4), NOTE(note + n, 4), i * 0.075, 0.3, 0.12, 0.01, 'triangle'))
    this.hiss(out, 0.5, 1.4, 0.12, 500, 260, 0.2)
  }
  /** A lick from whoever is asked. */
  player(index: number, note: number, at: Vec3) {
    const on = this.ready; if (!on) return; const out = this.from(on, at)
    if (index === 0) for (let i = 0; i < 9; i++) { const p = 190 - i * 13; this.tone(out, p * 1.5, p, i * 0.075, 0.2, 0.26, 0.002); this.hiss(out, i * 0.075, 0.05, 0.07, 1900) }
    else if (index === 1) [0, 3, 5, 7, 10, 12].forEach((n, i) => { const p = NOTE(note + n, 4); for (let k = 0; k < (i === 5 ? 8 : 1); k++) this.tone(out, p, p, i * 0.09 + k * 0.075, i === 5 ? 0.12 : 0.5, 0.11, 0.002, 'sawtooth') })
    else if (index === 2) [0, 0, 7, 10, 12, 7, 0].forEach((n, i) => { const p = NOTE(note + n, 2); this.tone(out, p, p, i * 0.12, 0.3, 0.32, 0.004, 'triangle'); this.tone(out, p * 2, p * 2, i * 0.12, 0.12, 0.08, 0.003, 'sawtooth') })
    else [0, 4, 7, 9, 12].forEach((n, i) => { const p = NOTE(note + n, 4); this.tone(out, p * 0.95, p, i * 0.11, i === 4 ? 0.9 : 0.16, 0.09, 0.02, 'square', i === 4 ? 0.012 : 0) })
  }
  fire(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); this.hiss(out, 0, 0.9, 0.24, 300, 900, 0.12); for (let i = 0; i < 9; i++) this.hiss(out, 0.1 + Math.random() * 0.9, 0.018, 0.22, 2400 + Math.random() * 2200) }
  anemone(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); [0, 7, 12].forEach((n, i) => { const p = NOTE(note + n, 5); this.tone(out, p * 0.98, p, i * 0.06, 1.2, 0.05, 0.02) }); this.tone(out, 420, 900, 0, 0.1, 0.08) }
  crab(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); for (let i = 0; i < 8; i++) this.tone(out, 1500 + (i % 2) * 500, 1200, i * 0.045, 0.03, 0.08, 0.002, 'triangle') }
  tower(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, 5); this.tone(out, p, p, 0, 1.2, 0.09, 0.004, 'triangle'); this.tone(out, p * 2.76, p * 2.76, 0, 0.4, 0.03); this.hiss(out, 0, 0.2, 0.05, 1200, 500) }
  /** Two horns, a third apart, and neither has ever been in a hurry. */
  wagon(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); for (const [t, long] of [[0, 0.16], [0.24, 0.55]] as const) for (const p of [349, 440, 523]) this.tone(out, p, p * 0.995, t, long, 0.07, 0.015, 'sawtooth') }
  clam(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, on.master, 14); [0, 4, 7, 12].forEach((n, i) => this.tone(out, NOTE(note + n, 5), NOTE(note + n, 5), i * 0.12, 0.6, 0.12, 0.006)); this.tone(out, 120, 118, 0, 0.7, 0.10, 0.02, 'sawtooth') }
  splash(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); this.hiss(out, 0, 0.3, 0.10, 900, 1900, 0.03); this.tone(out, 300, 620, 0.05, 0.12, 0.04) }
  /** A single soft glass note from a bloom, also on the first visitor gesture. */
  isotope(note: number, at: Vec3, hard: number) {
    if (this.level <= 0 || !navigator.userActivation?.hasBeenActive) return
    if (!this.context) this.start()
    const context = this.context
    const ring = () => {
      const on = this.ready
      if (!on || context !== on.context) return
      const pitch = NOTE(note, 5)
      const source = this.from(on, at)
      this.tone(source, pitch, pitch, 0, 0.92, 0.05 + 0.04 * Math.max(0, Math.min(1, hard)), 0.025, 'sine', 0, () => source.disconnect())
    }
    if (context?.state !== 'suspended') { ring(); return }
    if (this.isotopePending) return
    this.isotopePending = true
    void context.resume().then(ring, () => {}).finally(() => { this.isotopePending = false })
  }

  /** A beach ball: rubber, and one note. */
  bounce(note: number, at: Vec3, hard: number) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, 4); this.tone(out, 210 + 80 * hard, 120, 0, 0.16, 0.22 + 0.2 * hard, 0.002); this.tone(out, p * 0.94, p, 0, 0.6, 0.07, 0.008, 'triangle') }
  whoosh(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); this.tone(out, 260, 1500, 0, 0.8, 0.045, 0.1, 'triangle', 0.02); this.hiss(out, 0, 0.7, 0.05, 700, 3200, 0.1) }
  bloom(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, on.master, 12); this.tone(out, 90, 44, 0, 0.5, 0.22, 0.004); [0, 4, 7, 12, 16].forEach((n, i) => { const p = NOTE(note + n, 5); this.tone(out, p, p, 0.03 + i * 0.05, 1.8 - i * 0.2, 0.07 - i * 0.008, 0.006) }) }
  // --- bingo -------------------------------------------------------------
  /** The cage goes round, and one comes out. */
  ball(at: Vec3, last: number) { const on = this.ready; if (!on) return; const out = this.from(on, at); for (let i = 0; i < 12; i++) this.tone(out, 900 + Math.random() * 900, 700, i * 0.05 + Math.random() * 0.02, 0.03, 0.05, 0.001, 'triangle'); const p = NOTE([0, 2, 4, 7, 9][last % 5]!, 5); this.tone(out, p, p, 0.68, 0.5, 0.11, 0.004); this.tone(out, p * 1.5, p * 1.5, 0.8, 0.7, 0.10, 0.004) }
  stamp(at: Vec3, square: number) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE([0, 4, 7, 9, 12][square % 5]!, 4); this.tone(out, 150, 70, 0, 0.12, 0.35, 0.002); this.tone(out, p, p, 0.03, 0.6, 0.12, 0.004, 'triangle'); this.tone(out, p * 2, p * 2, 0.10, 0.6, 0.07) }
  notYet(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); this.tone(out, 240, 200, 0, 0.09, 0.10, 0.004, 'triangle') }
  bingo(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); [[0, 0], [4, 0.13], [7, 0.26], [12, 0.39], [7, 0.58], [12, 0.71], [16, 0.84]].forEach(([n, t]) => { for (const o of [4, 5]) { const p = NOTE(n!, o); this.tone(out, p, p, t!, t! > 0.8 ? 1.4 : 0.22, o === 4 ? 0.13 : 0.07, 0.008, 'sawtooth') } }); this.hiss(out, 0.84, 1.6, 0.14, 5200) }

  private gull() { const on = this.ready, { shore } = this; if (!on || !shore) return; const a = Math.random() * 3 - 1.5, out = this.from(on, [Math.sin(a) * 22, 13, Math.cos(a) * 22], shore, 5), many = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < many; i++) { const t = i * 0.36, p = 1050 + Math.random() * 160; this.tone(out, p, p * 1.45, t, 0.11, 0.07, 0.02, 'triangle', 0.02); this.tone(out, p * 1.45, p * 0.82, t + 0.09, 0.24, 0.07, 0.02, 'triangle', 0.05) } }
  private buoy() { const on = this.ready, { shore } = this; if (!on || !shore) return; const out = this.from(on, [-30, 1, 62], shore, 14); for (const [t, k] of [[0, 1], [0.9, 0.7], [2.3, 0.85]] as const) for (const [r, loud] of [[1, 0.12], [2.4, 0.05], [3.9, 0.025]] as const) this.tone(out, 392 * r, 392 * r, t, 1.9, loud * k, 0.004) }
  private counter() { const on = this.ready, { shore } = this; if (!on || !shore) return; const out = this.from(on, [2.9, 1.2, -9.4], shore); let t = 0; for (let i = 0; i < 22; i++) { t += 0.02 + Math.random() ** 2 * 0.24; this.hiss(out, t, 0.006, 0.20, 3000) } }
  /** The rare events: something very large tunes up; slippers on a wet horizon; small fish. */
  wonder(id: BeachWonderId, part: number) {
    const on = this.ready; if (!on) return
    if (id === 'sunset-green-flash') { const out = this.from(on, [2, 10, 50], on.master, 26); for (const [k, loud] of [[1, 0.12], [1.5, 0.09], [2, 0.08], [3, 0.04], [4.03, 0.03]] as const) this.tone(out, NOTE(part ? 4 : 0, 2) * k * (part ? 1 : 0.7), NOTE(part ? 4 : 0, 2) * k, 0, 6.5, loud, 1.6, 'triangle', 0.006); return }
    if (id === 'sunset-nana') { const out = this.from(on, [part ? 0 : 30, 8, 70], on.master, 30); if (part) [0, 4, 7, 9, 7, 12].forEach((n, i) => this.tone(out, NOTE(n, 3) * 0.96, NOTE(n, 3), i * 0.36, 0.7, 0.11, 0.08, 'triangle', 0.02)); else for (let i = 0; i < 12; i++) { this.tone(out, 74, 34, i * 1.15, 0.6, 0.30, 0.02); this.hiss(out, i * 1.15 + 0.1, 0.6, 0.06, 320, 200, 0.1) } return }
    if (id === 'sunset-atomic-bloom' || id === 'sunset-crystal-rain' || id === 'sunset-reverse-fallout' || id === 'sunset-monument-awakening') {
      const monument = id === 'sunset-monument-awakening', rising = id === 'sunset-reverse-fallout'
      const out = this.from(on, monument ? [-50, 7, 13] : [0, 5, 25], on.master, 22)
      const base = monument ? 2 : id === 'sunset-crystal-rain' ? 5 : 3
      for (const [i, n] of [0, 7, 12].entries()) {
        const p = NOTE(n + (part ? 2 : 0), base)
        this.tone(out, p * (rising ? 0.72 : 0.98), p, i * 0.5, 3.8, monument ? 0.07 : 0.045, 1.0, 'triangle')
      }
      return
    }
    const out = this.from(on, [0, 0.4, 19], on.master, 8); for (let i = 0; i < 30; i++) { const p = NOTE([0, 2, 4, 7, 9][(i * 3) % 5]!, 5 + (i % 3 === 0 ? 1 : 0)); this.tone(out, p * 0.7, p, i * 0.11 + Math.random() * 0.04, 0.12, 0.05, 0.006, 'triangle'); if (i % 3 === 0) this.hiss(out, i * 0.11, 0.08, 0.05, 1500) }
  }
  dispose() { this.rest(); void this.context?.close().catch(() => {}); this.context = this.master = this.shore = this.surf = null }
}
