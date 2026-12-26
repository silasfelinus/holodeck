// The few sounds of Neon Neko Underground (Conductor resonance-worlds t-022): a purr, a meow, the
// lucky cat's bell and the great one's, and small chimes for what hands do. All of it made on the
// spot and kept under the music; no recordings, and nothing until somebody has touched the page.
import type { Vec3 } from '../../../packages/neon/blob.ts'

const NOTE = (note: number, octave: number) => 440 * 2 ** ((note - 9) / 12 + octave - 4)
export class NeonSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private level = 0
  /** `level` 0 away to 1 there; `at` in the club's metres. */
  update(level: number, at: Vec3, look: Vec3) {
    this.level = level
    if (!this.context) return
    const { context, master } = this, ears = context.listener, [x, y, z] = at, [fx, fy, fz] = look
    master?.gain.setTargetAtTime(level, context.currentTime, 0.3)
    // Web Audio's ears are right-handed: its z runs the other way.
    if (ears.positionX) { ears.positionX.value = x; ears.positionY.value = y; ears.positionZ.value = -z; ears.forwardX.value = fx; ears.forwardY.value = fy; ears.forwardZ.value = -fz } else { ears.setPosition(x, y, -z); ears.setOrientation(fx, fy, -fz, 0, 1, 0) }
    if (level <= 0 && context.state === 'running' && (master?.gain.value ?? 0) < 0.004) void context.suspend().catch(() => {})
  }
  private get ready() {
    if (this.level <= 0 || typeof navigator === 'undefined' || !navigator.userActivation?.hasBeenActive) return null
    if (!this.context) try { const context = this.context = new AudioContext(); this.master = context.createGain(); this.master.gain.value = this.level; this.master.connect(context.destination) } catch { return null }
    const { context, master } = this; if (!context || !master) return null
    if (context.state === 'suspended') void context.resume().catch(() => {})
    return { context, master, now: context.currentTime }
  }
  private from(on: { context: AudioContext; master: GainNode }, at: Vec3, near = 3): AudioNode {
    const place = on.context.createPanner(); place.panningModel = 'HRTF'; place.distanceModel = 'inverse'; place.refDistance = near; place.rolloffFactor = 0.8
    if (place.positionX) { place.positionX.value = at[0]; place.positionY.value = at[1]; place.positionZ.value = -at[2] } else place.setPosition(at[0], at[1], -at[2])
    place.connect(on.master); return place
  }
  private tone(out: AudioNode, pitch: number, to: number, start: number, long: number, loud: number, attack = 0.005, type: OscillatorType = 'sine') {
    const on = this.ready; if (!on) return
    const t = on.now + start, tone = on.context.createOscillator(), g = on.context.createGain()
    tone.type = type; tone.frequency.setValueAtTime(pitch, t); if (to !== pitch) tone.frequency.exponentialRampToValueAtTime(to, t + long * 0.85)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + long)
    tone.connect(g); g.connect(out); tone.onended = () => g.disconnect(); tone.start(t); tone.stop(t + long + 0.05)
  }
  /** A breath of noise through a filter: claps, hats and fog. */
  private noise(out: AudioNode, start: number, long: number, loud: number, type: BiquadFilterType, from: number, to = from, q = 0.8, attack = 0.002) {
    const on = this.ready; if (!on) return
    const { context } = on, t = on.now + start; if (!this.hush) { this.hush = context.createBuffer(1, context.sampleRate, context.sampleRate); const data = this.hush.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1 }
    const from_ = context.createBufferSource(), filter = context.createBiquadFilter(), g = context.createGain(); from_.buffer = this.hush; from_.loop = true; filter.type = type; filter.Q.value = q; filter.frequency.setValueAtTime(from, t); if (to !== from) filter.frequency.exponentialRampToValueAtTime(to, t + long)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + long); from_.connect(filter); filter.connect(g); g.connect(out); from_.onended = () => g.disconnect(); from_.start(t, Math.random() * 0.5); from_.stop(t + long + 0.05)
  }
  private hush: AudioBuffer | null = null
  /** One sound of the beat machine. */
  kit(row: 'kick' | 'clap' | 'hat' | 'meow' | 'bass', note: number, at: Vec3, loud: number) {
    if (row === 'meow') return this.meow(at, 2 ** ((note - 9) / 12) * (note > 6 ? 0.9 : 1.35), 0.09 * loud, 0.6)
    const on = this.ready; if (!on) return; const out = this.from(on, at, 4)
    if (row === 'kick') { this.tone(out, 150, 46, 0, 0.28, 0.5 * loud, 0.003); this.tone(out, 900, 200, 0, 0.03, 0.12 * loud, 0.001, 'triangle') }
    else if (row === 'clap') for (const t of [0, 0.012, 0.026]) this.noise(out, t, t ? 0.13 : 0.02, 0.2 * loud, 'bandpass', 1500, 1300, 1.1)
    else if (row === 'hat') this.noise(out, 0, 0.05, 0.11 * loud, 'highpass', 7200)
    else { const p = NOTE(note, 2); this.tone(out, p, p, 0, 0.24, 0.2 * loud, 0.006, 'sawtooth'); this.tone(out, p / 2, p / 2, 0, 0.26, 0.24 * loud, 0.006) }
  }
  /** A bean of the paw drum: deep for the great one, rounder and higher for each toe. */
  drum(note: number, at: Vec3, hard: number, bean: number) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = bean ? NOTE(note, 3) : 62, loud = 0.2 + 0.34 * hard; this.tone(out, p * (bean ? 1.35 : 2.4), p, 0, bean ? 0.42 : 0.6, loud, 0.003, bean ? 'triangle' : 'sine'); this.noise(out, 0, 0.03, loud * 0.35, 'lowpass', 1800, 500) }
  /** A ball of light that is batted, or a lantern: short and glassy. */
  blip(note: number, at: Vec3, hard: number) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, hard > 0.55 ? 6 : 5); this.tone(out, p, p, 0, 0.55, 0.07 + 0.08 * hard, 0.003, 'triangle'); this.tone(out, p * 2.01, p * 2, 0, 0.28, 0.04, 0.002); this.tone(out, p * 0.5, p, 0, 0.07, 0.05, 0.002, 'square') }
  /** A light goes up like a rocket in an arcade, and opens there. */
  whoosh(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); this.tone(out, 160, 1250, 0, 0.62, 0.035, 0.03, 'sawtooth'); this.noise(out, 0, 0.6, 0.05, 'bandpass', 500, 3800, 1.4, 0.05) }
  arcade(note: number, at: Vec3, octave = 5) { const on = this.ready; if (!on) return; const out = this.from(on, at, 9); [0, 4, 7, 12, 16].forEach((n, i) => { const p = NOTE(note + n, octave); this.tone(out, p, p, i * 0.055, 0.5 + i * 0.12, 0.055 - i * 0.006, 0.003, 'square') }) }
  /** A neon tube that catches, or goes out, over a chord. */
  sign(note: number, at: Vec3, on_: boolean) { const on = this.ready; if (!on) return; const out = this.from(on, at, 5); for (const t of [0, 0.05, 0.13]) this.noise(out, t, 0.03, 0.07, 'highpass', 3800); (on_ ? [0, 7, 12, 16] : [0, -5]).forEach((n, i) => { const p = NOTE(note + n, 4); this.tone(out, p, p, 0.06 + i * 0.012, on_ ? 1.5 : 0.35, 0.065, 0.02, 'sawtooth') }) }
  /** Blossom that is shaken loose. */
  petals(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); this.noise(out, 0, 0.5, 0.06, 'bandpass', 2600, 5200, 0.7, 0.08); [0, 7, 4, 12, 9, 16].forEach((n, i) => { const p = NOTE(note + n, 6); this.tone(out, p, p, 0.05 + i * 0.075, 0.9, 0.045, 0.004) }) }
  /** Fog out of a cannon. */
  hiss(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, 4); this.noise(out, 0, 1.3, 0.3, 'highpass', 1400, 4200, 0.4, 0.015); this.tone(out, 95, 38, 0, 0.35, 0.3, 0.004) }
  beep(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); [880, 1320, 1760, 1320].forEach((p, i) => this.tone(out, p, p * 1.04, i * 0.085, 0.08, 0.06, 0.004, 'square')) }
  /** One tile of the glass floor: a soft key. */
  key(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, 4); this.tone(out, p, p, 0, 1.2, 0.11, 0.004, 'triangle'); this.tone(out, p * 2, p * 2, 0, 0.6, 0.05, 0.003); this.tone(out, p * 4, p * 4, 0, 0.12, 0.03, 0.002) }
  /** What an airship that is a cat has to say. */
  horn(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at, 30); for (const [k, t] of [[1, 0], [1.26, 0.02], [1.5, 0.04]] as const) this.tone(out, 116 * k, 110 * k, t, 1.5, 0.13, 0.09, 'sawtooth'); this.meow(at, 0.45, 0.4, 1.8, 30) }
  /** Up and down again through a mouth that opens and shuts. */
  meow(at: Vec3, pitch = 1, loud = 0.16, long = 1, near = 3) {
    const on = this.ready; if (!on) return
    const t = on.now, voice = on.context.createOscillator(), mouth = on.context.createBiquadFilter(), g = on.context.createGain(); voice.type = 'sawtooth'
    voice.frequency.setValueAtTime(430 * pitch, t); voice.frequency.exponentialRampToValueAtTime(690 * pitch, t + 0.12 * long); voice.frequency.exponentialRampToValueAtTime(470 * pitch, t + 0.46 * long)
    mouth.type = 'bandpass'; mouth.Q.value = 3.2; mouth.frequency.setValueAtTime(700, t); mouth.frequency.exponentialRampToValueAtTime(1750, t + 0.16 * long); mouth.frequency.exponentialRampToValueAtTime(620, t + 0.46 * long)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.05 * long); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5 * long)
    voice.connect(mouth); mouth.connect(g); g.connect(this.from(on, at, near)); voice.onended = () => g.disconnect(); voice.start(t); voice.stop(t + 0.55 * long)
  }
  /** Breath in and breath out, twenty-six small knocks a second. */
  purr(at: Vec3, long = 5) {
    const on = this.ready; if (!on) return
    const t = on.now, body = on.context.createOscillator(), low = on.context.createBiquadFilter(), g = on.context.createGain(); body.type = 'sawtooth'; body.frequency.setValueAtTime(25.5, t); low.type = 'lowpass'; low.frequency.value = 190
    g.gain.setValueAtTime(0.0001, t); for (let s = 0; s < long; s += 1.25) { body.frequency.setValueAtTime(s % 2.5 < 1 ? 27 : 24, t + s); g.gain.linearRampToValueAtTime(0.2, t + s + 0.4); g.gain.linearRampToValueAtTime(0.06, t + s + 1.2) } g.gain.linearRampToValueAtTime(0.0001, t + long + 0.3)
    body.connect(low); low.connect(g); g.connect(this.from(on, at, 1)); body.onended = () => g.disconnect(); body.start(t); body.stop(t + long + 0.4)
  }
  chime(note: number, at: Vec3, loud = 0.08) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, 5); this.tone(out, p, p, 0, 1.6, loud); this.tone(out, p * 2.76, p * 2.76, 0, 0.6, loud * 0.3) }
  lucky(at: Vec3) { for (const [i, n] of [4, 7, 11, 16].entries()) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(n, 5); this.tone(out, p, p, i * 0.07, 1.2, 0.07); this.tone(out, p * 3.01, p * 3.01, i * 0.07, 0.4, 0.02) } }
  /** The bell on a collar as tall as a house, in the song's own note, so low and slow that it lies under it. */
  greatBell(at: Vec3, note: number | null, going: boolean) { const on = this.ready; if (!on) return; const out = this.from(on, at, 26), p = NOTE(note ?? 9, 2) * (going ? 0.75 : 1); for (const [k, loud, long] of [[0.5, 0.2, 9], [1, 0.2, 8], [1.5, 0.08, 6], [2, 0.09, 5], [2.98, 0.04, 3], [4.16, 0.02, 1.6]] as const) this.tone(out, p * k, p * k, 0, long, loud, 0.02) }
  dispose() { void this.context?.close().catch(() => {}); this.context = this.master = null }
}
