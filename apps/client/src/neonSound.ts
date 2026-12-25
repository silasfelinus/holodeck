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
  /** Up and down again through a mouth that opens and shuts. */
  meow(at: Vec3, pitch = 1) {
    const on = this.ready; if (!on) return
    const t = on.now, voice = on.context.createOscillator(), mouth = on.context.createBiquadFilter(), g = on.context.createGain(); voice.type = 'sawtooth'
    voice.frequency.setValueAtTime(430 * pitch, t); voice.frequency.exponentialRampToValueAtTime(690 * pitch, t + 0.12); voice.frequency.exponentialRampToValueAtTime(470 * pitch, t + 0.46)
    mouth.type = 'bandpass'; mouth.Q.value = 3.2; mouth.frequency.setValueAtTime(700, t); mouth.frequency.exponentialRampToValueAtTime(1750, t + 0.16); mouth.frequency.exponentialRampToValueAtTime(620, t + 0.46)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5)
    voice.connect(mouth); mouth.connect(g); g.connect(this.from(on, at)); voice.onended = () => g.disconnect(); voice.start(t); voice.stop(t + 0.55)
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
