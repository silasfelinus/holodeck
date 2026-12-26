// What the sanctuary sounds like with no music in it: the weight of the water, something
// clicking in the reef, bubbles, and a long way off somebody large, singing. All of it steps
// back when music plays, because the music is what one came for. Made on the spot; no
// recordings. The pieces that can be struck and blown sound through the same water.
import type { Vec3 } from '../../../packages/abyssal/plan.ts'

const NOTE = (note: number, octave: number) => 440 * 2 ** ((note - 9) / 12 + octave - 4)
export class AbyssSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private sea: GainNode | null = null
  private hall: AudioNode | null = null
  private level = 0
  private next = 4
  /** `level` 0 away to 1 there; `music` 0 to 1, how much of it there is; `at` in the sanctuary's metres. */
  update(level: number, music: number, at: Vec3, look: Vec3 = [0, 0, 1]) {
    this.level = level
    if (!this.context) { if (level <= 0 || !navigator.userActivation?.hasBeenActive) return; this.start() }
    const { context, master, sea } = this
    if (!context || !master || !sea) return
    if (level > 0 && context.state === 'suspended') void context.resume().catch(() => {})
    master.gain.setTargetAtTime(level, context.currentTime, 0.5); sea.gain.setTargetAtTime(1 - 0.9 * Math.min(1, music), context.currentTime, 1.2)
    const ears = context.listener, [x, y, z] = at, [fx, fy, fz] = look
    // Web Audio's ears are right-handed: its z runs the other way.
    if (ears.positionX) { ears.positionX.value = x; ears.positionY.value = y; ears.positionZ.value = -z; ears.forwardX.value = fx; ears.forwardY.value = fy; ears.forwardZ.value = -fz } else { ears.setPosition(x, y, -z); ears.setOrientation(fx, fy, -fz, 0, 1, 0) }
    if (level <= 0 && context.state === 'running' && master.gain.value < 0.004) void context.suspend().catch(() => {})
    if (level > 0 && context.currentTime > this.next) { this.next = context.currentTime + 5 + Math.random() * 12; if (music < 0.3) { if (Math.random() < 0.4) this.song(sea); else this.bubbles(sea, [(Math.random() - 0.5) * 40, 3, (Math.random() - 0.2) * 40]) } }
  }
  private start() {
    try {
      const context = this.context = new AudioContext(), master = this.master = context.createGain(), sea = this.sea = context.createGain()
      master.gain.value = 0; master.connect(context.destination); sea.connect(master)
      const long = context.sampleRate * 6, noise = context.createBuffer(2, long, context.sampleRate)
      for (let side = 0; side < 2; side++) { const d = noise.getChannelData(side); let brown = 0; for (let i = 0; i < long; i++) { brown = (brown + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = brown * 3 } const seam = context.sampleRate >> 1; for (let i = 0; i < seam; i++) { const k = i / seam; d[i] = d[i]! * k + d[long - seam + i]! * (1 - k) } }
      const bed = (rate: number, pitch: number, loud: number, slow: number) => { const s = context.createBufferSource(), low = context.createBiquadFilter(), g = context.createGain(), sway = context.createOscillator(), deep = context.createGain(); s.buffer = noise; s.loop = true; s.loopEnd = 5.5; s.playbackRate.value = rate; low.type = 'lowpass'; low.frequency.value = pitch; g.gain.value = loud; sway.frequency.value = slow; deep.gain.value = loud * 0.5; sway.connect(deep); deep.connect(g.gain); s.connect(low); low.connect(g); g.connect(sea); s.start(); sway.start() }
      bed(0.5, 150, 0.42, 0.06); bed(1, 620, 0.075, 0.13)
      // Two fifths so low and so slow that they are more a mood than a chord.
      for (const [pitch, loud, slow] of [[55, 0.03, 0.041], [82.4, 0.022, 0.057], [110, 0.012, 0.073], [164.8, 0.007, 0.031]] as const) { const tone = context.createOscillator(), g = context.createGain(), sway = context.createOscillator(), deep = context.createGain(); tone.type = 'sine'; tone.frequency.value = pitch; g.gain.value = loud; sway.frequency.value = slow; deep.gain.value = loud * 0.8; sway.connect(deep); deep.connect(g.gain); tone.connect(g); g.connect(sea); tone.start(); sway.start() }
      // The reef never stops clicking.
      const reef = context.createBuffer(2, long, context.sampleRate)
      for (let side = 0; side < 2; side++) { const d = reef.getChannelData(side); for (let i = 0; i < 190; i++) { const at = Math.floor(Math.random() * (long - 400)), loud = 0.1 + Math.random() ** 4, w = 0.35 + Math.random() * 0.5; for (let k = 0; k < 160; k++) d[at + k]! += Math.sin(k * w) * loud * Math.exp(-k / 22) } }
      const click = context.createBufferSource(), thin = context.createGain(); click.buffer = reef; click.loop = true; thin.gain.value = 0.012; click.connect(thin); thin.connect(sea); click.start()
      // A hall of water: long and dark.
      const echo = context.createConvolver(), room = context.createBuffer(2, context.sampleRate * 3.4, context.sampleRate), wet = context.createGain()
      for (let side = 0; side < 2; side++) { const d = room.getChannelData(side); let smooth = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; smooth += ((Math.random() * 2 - 1) - smooth) * (0.5 - 0.42 * t); d[i] = smooth * (1 - t) ** 2.6 } }
      echo.buffer = room; wet.gain.value = 0.5; echo.connect(wet); wet.connect(master); this.hall = echo
    } catch { this.context = this.master = this.sea = null }
  }
  private get ready() { const { context, master } = this; return context && master && this.level > 0 && context.state === 'running' ? { context, master, now: context.currentTime } : null }
  private from(on: { context: AudioContext; master: GainNode }, at: Vec3, into: AudioNode = on.master): AudioNode {
    const place = on.context.createPanner(); place.panningModel = 'HRTF'; place.distanceModel = 'inverse'; place.refDistance = 4; place.rolloffFactor = 0.7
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
  /** One tube of the singing coral. */
  chime(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, 5); this.tone(out, p, p, 0, 3.4, 0.2); this.tone(out, p * 2.76, p * 2.76, 0, 1.3, 0.05); this.tone(out, p * 5.4, p * 5.4, 0, 0.4, 0.025) }
  bell(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(2, 3); for (const [k, loud, long] of [[0.5, 0.2, 7], [1, 0.22, 6], [1.19, 0.12, 4.6], [1.5, 0.09, 4], [2, 0.1, 3.4], [2.74, 0.05, 2], [4.1, 0.025, 1]] as const) this.tone(out, p * k * (1 + 0.001 * k), p * k, 0, long, loud, 0.008) }
  /** Blown once; after a while something answers, from further out than anybody goes. */
  conch(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(9, 2); for (const [k, loud] of [[1, 0.16], [2, 0.1], [3, 0.06], [4, 0.03]] as const) this.tone(out, p * k * 0.94, p * k, 0, 2.6, loud, 0.35, k === 1 ? 'triangle' : 'sine'); this.song(on.master, 3.6, [10, 6, 90], 1.6) }
  clam(at: Vec3, opens: boolean) { const on = this.ready; if (!on) return; this.bubbles(on.master, at); const out = this.from(on, at); ;(opens ? [4, 7, 11] : [11, 4]).forEach((n, i) => this.tone(out, NOTE(n, 4), NOTE(n, 4), i * 0.12, 1.8, 0.07, 0.03)) }
  /** Taken along, or left behind. */
  lantern(at: Vec3, taken: boolean) { const on = this.ready; if (!on) return; const out = this.from(on, at); ;(taken ? [0, 7] : [7, 0]).forEach((n, i) => this.tone(out, NOTE(n, 5), NOTE(n, 5), i * 0.1, 1.1, 0.08, 0.01)) }
  /** A bubble that was hit: round and short, and a small one after it. */
  drop(note: number, at: Vec3, hard: number) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, 4 + (hard > 0.55 ? 1 : 0)); this.tone(out, p * 0.72, p, 0, 0.9, 0.12 + 0.14 * hard, 0.012); this.tone(out, p * 2, p * 2.02, 0.03, 0.5, 0.05); this.tone(out, p * 1.5, p * 3, 0.09, 0.09, 0.04) }
  /** Something goes up through the water. */
  whoosh(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); this.tone(out, 180, 720, 0, 0.8, 0.06, 0.12, 'triangle'); this.bubbles(on.master, at, 6) }
  /** And opens there: a handful of pearls, in the key of the song. */
  pearls(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); [0, 7, 12, 16, 19].forEach((step, i) => { const p = NOTE(note, 5) * 2 ** (step / 12); this.tone(out, p, p, i * 0.07, 2.2 - i * 0.25, 0.11 - i * 0.014, 0.006) }) }
  /** A coral drum: a skin over water, `low` 0 to 1 for the smallest to the largest. */
  drum(note: number, at: Vec3, hard: number, low: number) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, low > 0.5 ? 2 : 3); this.tone(out, p * 2.4, p, 0, 0.5 + 0.7 * low, 0.24 + 0.2 * hard, 0.003); this.tone(out, p * 3.1, p * 1.5, 0, 0.22, 0.12 * hard, 0.002, 'triangle'); this.tone(out, 900, 240, 0, 0.05, 0.08 * hard, 0.001, 'triangle') }
  /** One of the twelve pillars: the stone itself, hummed. */
  pillar(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, 3); for (const [k, loud, long] of [[1, 0.2, 3.6], [2, 0.1, 2.8], [3, 0.05, 2], [4, 0.03, 1.4]] as const) this.tone(out, p * k, p * k, 0, long, loud, 0.05) }
  /** A pipe of the organ: a breath, and then the note. */
  pipe(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, 2); for (const [k, loud] of [[1, 0.24], [2, 0.14], [3, 0.09], [5, 0.03]] as const) this.tone(out, p * k * 0.99, p * k, 0, 3.4, loud, 0.16, k > 1 ? 'sine' : 'triangle'); this.bubbles(on.master, at, 8) }
  /** A jellyfish that was touched: the large ones hum and the small ones ring like glasses. */
  jelly(note: number, at: Vec3, large: boolean) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, large ? 3 : 6); if (large) for (const off of [0.994, 1, 1.007]) this.tone(out, p * off * 0.97, p * off, 0, 4.2, 0.12, 0.35); else { this.tone(out, p, p, 0, 1.6, 0.09, 0.01); this.tone(out, p * 1.5, p * 1.5, 0.05, 1.1, 0.04, 0.01) } }
  /** A manta or a turtle, answering. */
  call(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, 3); this.tone(out, p, p * 1.5, 0, 0.9, 0.16, 0.12); this.tone(out, p * 1.5, p * 2, 0.55, 1.3, 0.12, 0.15) }
  /** Squid, off in all directions. */
  squirt(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); [0, 7, 12, 19].forEach((step, i) => { const p = NOTE(note, 4) * 2 ** (step / 12); this.tone(out, p * 1.8, p * 0.9, i * 0.06, 0.32, 0.1, 0.006, 'triangle') }); this.bubbles(on.master, at, 12) }
  /** A seahorse that likes it. */
  purr(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); for (let i = 0; i < 5; i++) { const p = NOTE(note, 5) * [1, 1.25, 1.5, 2, 2.5][i]!; this.tone(out, p, p * 1.02, i * 0.075, 0.4, 0.075, 0.008) } }
  /** A fan worm that closes: hardly more than a drop. */
  pluck(note: number, high: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, 5 + high); this.tone(out, p, p, 0, 0.5, 0.075, 0.003); this.tone(out, p * 3, p * 3, 0, 0.12, 0.02, 0.002) }
  /** Through the skin of water. */
  through() { const on = this.ready; if (on) this.bubbles(on.master, null, 22) }
  private bubbles(into: AudioNode, at: Vec3 | null, many = 9) { const on = this.ready; if (!on) return; const out = at ? this.from(on, at, into) : into; for (let i = 0; i < many; i++) { const p = 260 + Math.random() * 620; this.tone(out, p, p * 1.9, Math.random() * many * 0.06, 0.05 + Math.random() * 0.08, 0.05 + Math.random() * 0.05) } }
  /** Whoever that is. They are not in any hurry. */
  private song(into: AudioNode, start = 0, at: Vec3 = [(Math.random() - 0.5) * 80, 12, 70 + Math.random() * 40], loud = 1) {
    const on = this.ready; if (!on) return
    const out = this.from(on, at, into); let t = start
    for (let i = 0; i < 3; i++) { const p = 90 + Math.random() * 130, to = p * (0.6 + Math.random() * 1.1), long = 1.8 + Math.random() * 2.2; this.tone(out, p, to, t, long, 0.3 * loud, 0.5); this.tone(out, p * 2.01, to * 2.01, t, long, 0.09 * loud, 0.6); t += long * 0.75 + Math.random() * 0.8 }
  }
  /** The Leviathan, once as it comes and once as it goes: two long notes of the song's own, so low that they lie under it. */
  leviathan(at: Vec3, going: boolean, note: number | null) {
    const on = this.ready; if (!on) return
    const out = this.from(on, at), p = NOTE(note ?? 9, 1)
    for (const [k, loud] of [[1, 0.2], [2, 0.13], [3, 0.045], [4.02, 0.02]] as const) { this.tone(out, p * k * (going ? 1 : 0.75), p * k, 0, 5, loud, 1.1); this.tone(out, p * k * 1.5, p * k * (going ? 0.75 : 1.5), 4.2, 5.5, loud * 0.8, 1.3) }
  }
  dispose() { void this.context?.close().catch(() => {}); this.context = this.master = this.sea = null }
}
