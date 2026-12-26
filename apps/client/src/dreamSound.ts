// What the Dream Theatre sounds like (Conductor resonance-worlds t-030). With no music in it: a
// little wind between the clouds, the projector ticking over, and now and then a music box a
// long way off. And what answers a hand: seven toys on their own instruments, bells, a whale. All of
// it made on the spot and kept under the music; no recordings, and nothing until somebody has
// touched the page.
import type { Vec3 } from '../../../packages/dream-theatre/plan.ts'
import type { PlayerId } from '../../../packages/dream-theatre/plan.ts'

const NOTE = (note: number, octave: number) => 440 * 2 ** ((note - 9) / 12 + octave - 4)
type On = { context: AudioContext; master: GainNode; now: number }
export class DreamSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private house: GainNode | null = null
  private hall: AudioNode | null = null
  private hiss: AudioBuffer | null = null
  private level = 0
  private next = 6
  /** `level` 0 away to 1 there; `music` 0 to 1, how much of it there is; `at` in the hall's metres. */
  update(level: number, music: number, at: Vec3, look: Vec3) {
    this.level = level
    if (!this.context) { if (level <= 0 || !navigator.userActivation?.hasBeenActive) return; this.start() }
    const { context, master, house } = this; if (!context || !master || !house) return
    if (level > 0 && context.state === 'suspended') void context.resume().catch(() => {})
    master.gain.setTargetAtTime(level, context.currentTime, 0.4); house.gain.setTargetAtTime(1 - Math.min(1, music * 1.2), context.currentTime, 1.2)
    const ears = context.listener, [x, y, z] = at, [fx, fy, fz] = look
    // Web Audio's ears are right-handed: its z runs the other way.
    if (ears.positionX) { ears.positionX.value = x; ears.positionY.value = y; ears.positionZ.value = -z; ears.forwardX.value = fx; ears.forwardY.value = fy; ears.forwardZ.value = -fz } else { ears.setPosition(x, y, -z); ears.setOrientation(fx, fy, -fz, 0, 1, 0) }
    if (level <= 0 && context.state === 'running' && master.gain.value < 0.004) void context.suspend().catch(() => {})
    if (level > 0 && context.currentTime > this.next) { this.next = context.currentTime + 9 + Math.random() * 14; if (music < 0.2) this.musicBox(house) }
  }
  private start() {
    try {
      const context = this.context = new AudioContext(), master = this.master = context.createGain(), house = this.house = context.createGain(), rate = context.sampleRate
      master.gain.value = 0; master.connect(context.destination); house.connect(master)
      const hiss = this.hiss = context.createBuffer(1, rate * 4, rate), h = hiss.getChannelData(0); for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1
      for (let i = 0, seam = rate >> 1; i < seam; i++) { const k = i / seam; h[i] = h[i]! * k + h[h.length - seam + i]! * (1 - k) }
      const wind = (pitch: number, loud: number, slow: number) => { const s = context.createBufferSource(), band = context.createBiquadFilter(), g = context.createGain(), sway = context.createOscillator(), deep = context.createGain(); s.buffer = hiss; s.loop = true; s.loopEnd = 3.5; band.type = 'bandpass'; band.frequency.value = pitch; band.Q.value = 0.8; g.gain.value = loud; sway.frequency.value = slow; deep.gain.value = loud * 0.7; sway.connect(deep); deep.connect(g.gain); s.connect(band); band.connect(g); g.connect(house); s.start(); sway.start() }
      wind(210, 0.040, 0.07); wind(520, 0.012, 0.11)
      // The projector, over everybody's heads: a small tick, and another.
      const reel = context.createBuffer(1, Math.round(rate / 9), rate), r = reel.getChannelData(0); for (const [at, loud] of [[0, 1], [0.055, 0.55]] as const) for (let k = 0; k < 90; k++) r[Math.round(at * rate) + k]! += (Math.random() * 2 - 1) * loud * Math.exp(-k / 16)
      const ticks = context.createBufferSource(), soft = context.createGain(), place = context.createPanner(); ticks.buffer = reel; ticks.loop = true; soft.gain.value = 0.05; place.refDistance = 3; if (place.positionX) { place.positionX.value = 0; place.positionY.value = 7.3; place.positionZ.value = 12.6 } else place.setPosition(0, 7.3, 12.6); ticks.connect(soft); soft.connect(place); place.connect(house); ticks.start()
      // A hall hung with velvet: short, and dark at its end.
      const echo = context.createConvolver(), room = context.createBuffer(2, rate * 2, rate), wet = context.createGain()
      for (let side = 0; side < 2; side++) { const d = room.getChannelData(side); let smooth = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; smooth += ((Math.random() * 2 - 1) - smooth) * (0.6 - 0.45 * t); d[i] = smooth * (1 - t) ** 3 } }
      echo.buffer = room; wet.gain.value = 0.34; echo.connect(wet); wet.connect(master); this.hall = echo
    } catch { this.context = this.master = this.house = null }
  }
  private get ready(): On | null { const { context, master } = this; return context && master && this.level > 0 && context.state === 'running' ? { context, master, now: context.currentTime } : null }
  private from(on: On, at: Vec3, near = 3.5, into: AudioNode = on.master): AudioNode {
    const place = on.context.createPanner(); place.panningModel = 'HRTF'; place.distanceModel = 'inverse'; place.refDistance = near; place.rolloffFactor = 0.7
    if (place.positionX) { place.positionX.value = at[0]; place.positionY.value = at[1]; place.positionZ.value = -at[2] } else place.setPosition(at[0], at[1], -at[2])
    place.connect(into); if (this.hall) place.connect(this.hall)
    return place
  }
  private tone(out: AudioNode, pitch: number, to: number, start: number, long: number, loud: number, attack = 0.005, type: OscillatorType = 'sine') {
    const on = this.ready; if (!on) return
    const t = on.now + start, tone = on.context.createOscillator(), g = on.context.createGain()
    tone.type = type; tone.frequency.setValueAtTime(pitch, t); if (to !== pitch) tone.frequency.exponentialRampToValueAtTime(to, t + long * 0.8)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + long)
    tone.connect(g); g.connect(out); tone.onended = () => g.disconnect(); tone.start(t); tone.stop(t + long + 0.05)
  }
  /** Air: brushes, paper, applause. */
  private air(out: AudioNode, pitch: number, start: number, long: number, loud: number, attack = 0.004, sharp = 0.9) {
    const on = this.ready; if (!on || !this.hiss) return
    const t = on.now + start, s = on.context.createBufferSource(), band = on.context.createBiquadFilter(), g = on.context.createGain()
    s.buffer = this.hiss; band.type = 'bandpass'; band.frequency.value = pitch; band.Q.value = sharp; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + long)
    s.connect(band); band.connect(g); g.connect(out); s.onended = () => g.disconnect(); s.start(t, Math.random() * 3); s.stop(t + long + 0.05)
  }
  private bell(out: AudioNode, note: number, octave: number, start: number, loud: number, long = 1.6) { const p = NOTE(note, octave); this.tone(out, p, p, start, long, loud, 0.003); this.tone(out, p * 3.01, p * 3.01, start, long * 0.35, loud * 0.28, 0.002); this.tone(out, p * 5.4, p * 5.4, start, long * 0.12, loud * 0.12, 0.002) }

  /** A toy has the solo. `chord`: notes that fit what is playing, the first its own. */
  solo(who: PlayerId, chord: readonly number[], at: Vec3) {
    const on = this.ready; if (!on) return
    const out = this.from(on, at), n = (i: number) => chord[i % chord.length]!
    if (who === 'bass') [0, 1, 2, 1, 0].forEach((k, i) => { const p = NOTE(n(k), 2), t = i * 0.36; this.tone(out, p, p, t, 0.7, 0.30, 0.006, 'triangle'); this.tone(out, p * 2, p * 2, t, 0.35, 0.08, 0.004); this.air(out, 700, t, 0.04, 0.05) })
    else if (who === 'drums') { for (const t of [0, 0.5, 1, 1.25, 1.75]) { this.tone(out, 130, 46, t, 0.32, 0.42, 0.003); this.air(out, 180, t, 0.08, 0.12) } for (const t of [0.25, 0.75, 1.5, 1.625, 2]) { this.air(out, 1900, t, 0.16, 0.20); this.tone(out, 240, 170, t, 0.12, 0.12, 0.002, 'triangle') } }
    else if (who === 'squeezebox') [0, 1].forEach(half => { const t = half * 0.95; for (const k of [0, 1, 2]) for (const off of [0.996, 1.004]) this.tone(out, NOTE(n(k + half), 4) * off, NOTE(n(k + half), 4) * off, t, 0.92, 0.042, 0.09, 'sawtooth'); this.tone(out, NOTE(n(half), 3), NOTE(n(half), 3), t, 0.92, 0.07, 0.08, 'triangle') })
    else if (who === 'fiddle') [0, 1, 2, 3, 2, 4].forEach((k, i) => { const p = NOTE(n(k), k > 2 ? 5 : 4), t = i * 0.3; for (const [h, loud] of [[1, 0.075], [2, 0.045], [3, 0.030], [4, 0.014]] as const) this.tone(out, p * h * 0.985, p * h, t, i === 5 ? 0.9 : 0.34, loud, 0.05, h === 1 ? 'triangle' : 'sine') })
    else if (who === 'cymbals') for (const [t, loud] of [[0, 0.22], [0.66, 0.16], [1.33, 0.26]] as const) { this.air(out, 7200, t, 1.1, loud, 0.003, 0.4); this.air(out, 4100, t, 0.6, loud * 0.6, 0.003, 0.7); for (const p of [2930, 4270, 5610]) this.tone(out, p, p, t, 0.5, loud * 0.07, 0.003) }
    else if (who === 'trumpet') [0, 0, 1, 2].forEach((k, i) => { const p = NOTE(n(k), i > 1 ? 5 : 4), t = [0, 0.16, 0.32, 0.5][i]!; for (const [h, loud] of [[1, 0.10], [2, 0.08], [3, 0.055], [4, 0.03], [5, 0.018]] as const) this.tone(out, p * h * 0.97, p * h, t, i === 3 ? 1.5 : 0.15, loud, 0.025) })
    // He taps his desk for silence, and everybody plays one chord.
    else { for (const t of [0, 0.18, 0.36]) { this.tone(out, 1250, 900, t, 0.05, 0.12, 0.001, 'triangle') } chord.slice(0, 4).forEach((k, i) => { this.tone(out, NOTE(k, 4), NOTE(k, 4), 0.75, 2, 0.08, 0.12, 'triangle'); this.bell(out, k, 5, 0.75 + i * 0.03, 0.05, 1.8) }) }
  }
  footlight(note: number, at: Vec3) { const on = this.ready; if (on) this.bell(this.from(on, at), note, 5, 0, 0.16, 2) }
  /** One ray of the floor, under somebody's foot. */
  ray(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, 2.4), p = NOTE(note, 4); this.tone(out, p, p, 0, 1.5, 0.09, 0.006, 'triangle'); this.tone(out, p * 2, p * 2, 0, 1, 0.05, 0.004) }
  horn(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, 5), p = NOTE(note, 2); for (const [h, loud] of [[1, 0.24], [2, 0.15], [3, 0.09], [4, 0.04]] as const) this.tone(out, p * h * 0.9, p * h, 0, 1.0, loud, 0.05, h === 1 ? 'triangle' : 'sine'); this.air(out, 900, 0, 0.3, 0.05, 0.03) }
  planet(note: number, which: number, at: Vec3) { const on = this.ready; if (on) this.bell(this.from(on, at, 5), note, which < 3 ? 6 : 5, 0, 0.12, 2.6) }
  /** The moon does not much care to be woken. */
  yawn(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, 12), p = NOTE(note, 4); this.tone(out, p * 0.75, p * 1.12, 0, 0.9, 0.10, 0.3); this.tone(out, p * 1.12, p * 0.5, 0.75, 1.5, 0.12, 0.12); for (let i = 0; i < 5; i++) this.bell(out, note + [0, 4, 7, 12, 16][i]!, 5, 1.2 + i * 0.13, 0.07) }
  applause(at: Vec3, hard = 1) { const on = this.ready; if (!on) return; const out = this.from(on, at, 7); for (let i = 0; i < 34; i++) { const t = Math.random() ** 0.8 * 1.9; this.air(out, 900 + Math.random() * 1500, t, 0.05, 0.13 * hard * (1 - t / 2.3), 0.002, 1.4) } for (const [t, p] of [[0.15, 520], [0.5, 640]] as const) { this.tone(out, p, p * 1.35, t, 0.24, 0.035, 0.05, 'triangle'); this.tone(out, p * 1.35, p, t + 0.2, 0.28, 0.035, 0.04, 'triangle') } }
  /** The burner of a balloon, and its note. */
  burner(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, 14); this.air(out, 260, 0, 1.5, 0.30, 0.12, 0.5); this.tone(out, NOTE(note, 3), NOTE(note, 3), 0.1, 2.4, 0.14, 0.2); this.tone(out, NOTE(note, 4), NOTE(note, 4), 0.1, 2, 0.08, 0.25) }
  whale(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, 14), p = NOTE(note, 3); for (const [k, loud] of [[1, 0.20], [2, 0.08], [3, 0.03]] as const) { this.tone(out, p * k, p * k * 1.5, 0, 1.6, loud, 0.35); this.tone(out, p * k * 1.5, p * k, 1.25, 2.4, loud * 0.9, 0.3) } }
  flutter(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, 7); for (let i = 0; i < 16; i++) this.air(out, 1500 + 900 * Math.random(), i * 0.055 + 0.02 * Math.random(), 0.05, 0.09 * (1 - i / 20), 0.008, 1.2); [0, 7, 12].forEach((k, i) => this.bell(out, note + k, 5, i * 0.1, 0.05)) }
  lever(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, 2.6); this.tone(out, 210, 120, 0, 0.09, 0.20, 0.002, 'triangle'); this.air(out, 2600, 0, 0.05, 0.12); this.tone(out, 330, 300, 0.10, 0.05, 0.08, 0.001, 'square'); this.bell(out, note, 5, 0.12, 0.09) }
  popcorn(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, 2.2); for (let i = 0; i < 13; i++) { const t = i * 0.055 + Math.random() * 0.05; this.tone(out, 380 + 520 * Math.random(), 900 + 700 * Math.random(), t, 0.05, 0.10, 0.001, 'triangle'); this.air(out, 1800, t, 0.03, 0.06) } }
  rustle(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, 2.4); this.air(out, 3200, 0, 0.45, 0.07, 0.05); [0, 4, 7].forEach((k, i) => this.bell(out, note + k, 6, i * 0.07, 0.035, 0.9)) }
  /** A cannon that somebody fired; the music's own are silent. */
  cannon(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, 5); this.tone(out, 170, 40, 0, 0.42, 0.40, 0.002); this.air(out, 1100, 0, 0.35, 0.22) }
  /** A balloon that was hit: rubber, and a note in it. */
  boing(note: number, at: Vec3, hard: number) { const on = this.ready; if (!on) return; const out = this.from(on, at, 2.6), p = NOTE(note, 4); this.tone(out, p * 0.8, p, 0, 0.7, 0.12 + 0.12 * hard, 0.006, 'triangle'); this.tone(out, p * 2.02, p * 2, 0, 0.35, 0.05); this.tone(out, 180, 90, 0, 0.10, 0.18 * hard, 0.002) }
  /** Something goes up on its wire, and opens there. */
  whoosh(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); this.air(out, 900, 0, 0.8, 0.10, 0.2, 0.7); this.tone(out, 300, 1300, 0, 0.75, 0.035, 0.15) }
  opens(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, 12); this.tone(out, 120, 50, 0, 0.3, 0.14, 0.003); [0, 7, 12, 16, 19, 24].forEach((step, i) => this.bell(out, note + step, 4, i * 0.06, 0.085 - i * 0.009, 2.2)) }
  /** Eight notes from somewhere, when it has been quiet. */
  private musicBox(into: AudioNode) { const on = this.ready; if (!on) return; const a = Math.random() * 6.28, out = this.from(on, [Math.sin(a) * 16, 7, Math.cos(a) * 16], 7, into), from = [0, 2, 4, 5, 7, 9][Math.floor(Math.random() * 6)]!; let t = 0; for (const step of [0, 4, 7, 12, 11, 7, 9, 4]) { this.bell(out, from + step, 5, t, 0.035, 1.8); t += 0.34 + 0.03 * Math.random() } }
  dispose() { void this.context?.close().catch(() => {}); this.context = this.master = this.house = null }
}
