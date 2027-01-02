// What the toys sound like, made on the spot: rubber that goes up a note with every
// bounce, a spring for the hammer, teeth on a hard floor. Nothing plays before a touch.
import type { Voice } from '../../../packages/toys/stuff.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'

type Where = Vec3 | null
export class ToySound {
  private context?: AudioContext
  private out?: GainNode
  private noise?: AudioBuffer
  private ear: { at: Vec3; right: Vec3 } = { at: [0, 0, 0], right: [1, 0, 0] }
  private busy = 0

  private ready(): AudioContext | null {
    if (this.context) { if (this.context.state === 'suspended') void this.context.resume().catch(() => {}); return this.context }
    if (typeof AudioContext === 'undefined' || !navigator.userActivation?.hasBeenActive) return null
    const c = this.context = new AudioContext(), squash = c.createDynamicsCompressor()
    this.out = c.createGain(); this.out.gain.value = 0.55; this.out.connect(squash); squash.connect(c.destination)
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return c
  }
  /** Asleep while nobody holds anything: an open context costs a headset something even when it is silent. */
  rest() { if (this.context?.state === 'running' && !this.busy) void this.context.suspend().catch(() => {}) }
  listen(at: Vec3, right: Vec3) { this.ear = { at, right } }
  private place(where: Where) {
    if (!where) return { loud: 1, side: 0 }
    const { at, right } = this.ear, d: Vec3 = [where[0] - at[0], where[1] - at[1], where[2] - at[2]], far = Math.hypot(...d)
    return { loud: 1 / (1 + far * far * 0.02), side: far < 0.5 ? 0 : Math.max(-0.85, Math.min(0.85, (d[0] * right[0] + d[2] * right[2]) / far)) }
  }
  private play(where: Where, seconds: number, volume: number, after: number, make: (c: AudioContext, to: AudioNode, t: number) => AudioScheduledSourceNode) {
    const c = this.ready(), { loud, side } = this.place(where)
    if (!c || !this.out || volume * loud < 0.008 || this.busy > 30) return
    const gain = c.createGain(), pan = c.createStereoPanner(), t = c.currentTime + after, source = make(c, gain, t)
    gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(volume * loud, t + 0.007); gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds); pan.pan.value = side
    gain.connect(pan).connect(this.out); this.busy++; source.onended = () => { this.busy--; pan.disconnect() }
    source.start(t); source.stop(t + seconds)
  }
  hiss(where: Where, seconds: number, from: number, to: number, volume: number, after = 0) {
    this.play(where, seconds, volume, after, (c, out, t) => {
      const source = c.createBufferSource(), filter = c.createBiquadFilter()
      source.buffer = this.noise!; source.loop = true; filter.type = 'lowpass'; filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(to, t + seconds)
      source.connect(filter).connect(out)
      return source
    })
  }
  note(where: Where, frequency: number, seconds: number, volume: number, type: OscillatorType = 'triangle', bend = 1, after = 0) {
    this.play(where, seconds, volume, after, (c, out, t) => {
      const tone = c.createOscillator()
      tone.type = type; tone.frequency.setValueAtTime(frequency, t); tone.frequency.exponentialRampToValueAtTime(Math.max(20, frequency * bend), t + seconds)
      tone.connect(out)
      return tone
    })
  }
  /** Out of nowhere and into a hand, or back. */
  poof(where: Where) { this.hiss(where, 0.22, 700, 4200, 0.3); this.note(where, 300, 0.2, 0.22, 'sine', 2.6) }
  away(where: Where) { this.hiss(where, 0.2, 3600, 400, 0.22); this.note(where, 700, 0.18, 0.16, 'sine', 0.4) }
  thud(where: Where, hard: number) { this.note(where, 130, 0.14, 0.2 + 0.3 * hard, 'sine', 0.5); this.note(where, 1450, 0.07, 0.09 + 0.1 * hard, 'square', 0.8); this.hiss(where, 0.08, 1600, 300, 0.2 * hard) }
  /** Two toys that run into each other: one short sound, made of what both are made of. */
  knock(where: Vec3, a: Voice, b: Voice, hard: number) {
    const loud = Math.min(1, 0.25 + hard / 9)
    for (const voice of new Set([a, b])) {
      if (voice === 'rubber') this.note(where, 330, 0.1, 0.2 * loud, 'sine', 1.6)
      else if (voice === 'wood') { this.note(where, 980, 0.06, 0.24 * loud, 'triangle', 0.72); this.note(where, 410, 0.07, 0.16 * loud, 'sine', 0.8) }
      else if (voice === 'metal') { this.note(where, 2150, 0.22, 0.1 * loud, 'triangle', 0.98); this.note(where, 640, 0.07, 0.12 * loud, 'square', 0.8) }
      else if (voice === 'soft') { this.hiss(where, 0.07, 900, 240, 0.34 * loud); this.note(where, 150, 0.08, 0.2 * loud, 'sine', 0.6) }
      else { this.note(where, 240, 0.08, 0.2 * loud, 'sine', 0.6); this.note(where, 1450, 0.04, 0.08 * loud, 'square', 0.8) }
    }
  }
  /** Ready for something bigger. */
  charged(where: Where) { for (const [i, f] of [660, 880, 1320].entries()) this.note(where, f, 0.16, 0.14, 'triangle', 1, i * 0.07) }
  empty(where: Where) { this.note(where, 190, 0.07, 0.16, 'square', 0.7) }
  launch(where: Where, warm: number) { this.note(where, 230 + warm * 170, 0.13, 0.34, 'sine', 2.3); this.hiss(where, 0.08, 1700, 300, 0.3); this.note(where, 1700, 0.03, 0.06, 'square', 0.6) }
  bigLaunch(where: Where) { this.note(where, 70, 0.6, 0.6, 'sine', 2.6); this.hiss(where, 0.45, 900, 160, 0.5); for (const [i, f] of [180, 240, 320, 430].entries()) this.note(where, f, 0.12, 0.2, 'triangle', 1.6, i * 0.06) }
  bounce(where: Vec3, times: number, big: boolean, hard: number) {
    if (big) { this.note(where, 62, 0.4, 0.55, 'sine', 1.9); this.note(where, 124, 0.3, 0.3, 'triangle', 1.6); return }
    this.note(where, 250 * 1.122 ** Math.min(times, 14), 0.12, 0.1 + 0.2 * hard, 'sine', 1.75)
  }
  chomp(where: Where) { this.note(where, 900, 0.04, 0.2, 'square', 0.5); this.note(where, 640, 0.05, 0.2, 'square', 0.5, 0.06); this.hiss(where, 0.12, 2400, 400, 0.3, 0.05) }
  bonk(where: Vec3, hard: number) { this.note(where, 340, 0.16, 0.24 + 0.1 * hard, 'triangle', 0.45); this.hiss(where, 0.07, 2600, 500, 0.24) }
  done(where: Vec3, kind: string, combo: number) {
    if (kind === 'gasbag') { this.note(where, 520, 0.9, 0.2, 'sawtooth', 0.35); this.hiss(where, 0.9, 2600, 500, 0.3) }
    else if (kind === 'jack') { this.note(where, 160, 0.5, 0.3, 'triangle', 4); this.note(where, 420, 0.35, 0.18, 'square', 0.4, 0.1) }
    else if (kind === 'boss') { this.note(where, 210, 1.4, 0.5, 'sawtooth', 0.12); this.hiss(where, 1.2, 3000, 120, 0.7); for (const [i, f] of [392, 523, 659, 784, 1046].entries()) this.note(null, f, 0.24, 0.17, 'triangle', 1, 0.5 + i * 0.09) }
    else { this.note(where, 700, 0.1, 0.2, 'square', 0.3); this.hiss(where, 0.14, 1800, 260, 0.34) }
    this.note(null, 520 * 1.0595 ** Math.min(24, combo), 0.14, 0.1, 'triangle', 1, 0.02)
  }
  zap(where: Where, warm: number) { this.note(where, 1500 + warm * 500, 0.13, 0.17, 'sawtooth', 0.16); this.note(where, 2600, 0.05, 0.08, 'square', 0.3) }
  ping(where: Vec3) { this.note(where, 2300 + Math.random() * 900, 0.09, 0.1, 'triangle', 0.9) }
  disco(where: Where) { for (const [i, f] of [262, 392, 523, 784].entries()) this.note(where, f, 0.18, 0.2, 'square', 1, i * 0.08); this.hiss(where, 0.3, 6000, 900, 0.25) }
  /** What a cat makes of leaving a bazooka. */
  pomf(where: Where) { this.note(where, 120, 0.28, 0.5, 'sine', 0.45); this.hiss(where, 0.2, 900, 160, 0.5) }
  /** Up on the me, down on the ow. `high` is whose voice it is. */
  meow(where: Where, high = 1, after = 0) { this.note(where, 520 * high, 0.13, 0.13, 'sawtooth', 1.7, after); this.note(where, 860 * high, 0.3, 0.16, 'sawtooth', 0.52, after + 0.1); this.note(where, 1720 * high, 0.24, 0.05, 'triangle', 0.55, after + 0.1) }
  paws(where: Vec3) { for (const k of [0, 0.05]) this.note(where, 190, 0.06, 0.2, 'sine', 0.6, k) }
  plop(where: Vec3) { this.note(where, 300, 0.12, 0.25, 'sine', 2.4); this.note(where, 900, 0.05, 0.08, 'triangle', 1, 0.09) }
  scratch(where: Vec3) { for (const k of [0, 0.05, 0.1]) this.hiss(where, 0.04, 7000, 2500, 0.2, k) }
  sproing(where: Where, hard: number) { this.note(where, 90 + hard * 60, 0.5, 0.4, 'sine', 3.2); for (const [i, k] of [0, 0.07, 0.13, 0.18, 0.22].entries()) this.note(where, 240 + i * 60 + hard * 160, 0.1, 0.14, 'triangle', 1.5, k) }
  /** What burns on a wire: little cracks, more of them the more it spits. */
  crackle(where: Where, hard: number) { this.hiss(where, 0.03 + Math.random() * 0.04, 9000, 3500, 0.05 + 0.10 * hard); if (Math.random() < 0.4) this.note(where, 3200 + Math.random() * 2600, 0.02, 0.03 + 0.03 * hard, 'square', 0.8) }
  /** Something struck in tune: a small bell. */
  ring(where: Where, pitch: number, loud = 1) { this.note(where, pitch, 0.9, 0.16 * loud, 'sine', 1); this.note(where, pitch * 2, 0.5, 0.07 * loud, 'triangle', 1); this.note(where, pitch * 3.01, 0.16, 0.03 * loud, 'sine', 1) }
  /** Fire that goes past. */
  whoosh(where: Where, hard: number) { this.hiss(where, 0.28, 300 + 900 * hard, 180, 0.12 + 0.22 * hard) }
  pop(where: Where, hard: number) { this.note(where, 210, 0.12, 0.35 + 0.2 * hard, 'sine', 0.35); this.hiss(where, 0.16 + 0.2 * hard, 5200, 600, 0.35 + 0.2 * hard); for (const k of [0.1, 0.18, 0.27]) this.hiss(where, 0.05, 7000, 4000, 0.05, k) }
  blub(where: Where, high: number) { this.note(where, 300 + 500 * high, 0.09, 0.10, 'sine', 1.9) }
  /** A bubble bursts, and its note is free. */
  burst(where: Where, pitch: number, big: boolean) { this.hiss(where, 0.03, 8000, 5000, 0.2); this.ring(where, pitch, big ? 1.5 : 1); if (big) for (const [i, k] of [1.25, 1.5, 2].entries()) this.ring(where, pitch * k, 0.8) }
  /** A floor that comes out of a box. */
  unfold(where: Where) { for (let i = 0; i < 9; i++) this.note(where, 220 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19][i]! / 12), 0.16, 0.14, 'triangle', 1, i * 0.09); this.hiss(where, 0.7, 500, 2600, 0.16) }
  wave(n: number, boss: boolean) { for (const [i, f] of (boss ? [196, 185, 175, 131] : [262, 330, 392]).entries()) this.note(null, f, boss ? 0.34 : 0.17, 0.2, boss ? 'sawtooth' : 'triangle', 1, i * (boss ? 0.2 : 0.09)); if (n === 1) this.chomp(null) }
  heart() { for (const [i, f] of [523, 784].entries()) this.note(null, f, 0.2, 0.17, 'sine', 1.05, i * 0.1) }
  bitten() { this.chomp(null); this.note(null, 180, 0.4, 0.4, 'sawtooth', 0.4) }
  over(best: boolean) { if (best) for (const [i, f] of [392, 523, 659, 784, 659, 1046].entries()) this.note(null, f, 0.22, 0.2, 'triangle', 1, i * 0.12); else for (const [i, f] of [311, 293, 277, 196].entries()) this.note(null, f, i === 3 ? 0.9 : 0.34, 0.24, 'sawtooth', i === 3 ? 0.8 : 0.97, i * 0.3) }
  dispose() { void this.context?.close().catch(() => {}) }
}
