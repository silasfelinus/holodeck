// What the glen sounds like with no music in it (Conductor resonance-worlds t-016, t-017): air
// in a great many leaves, crickets, water somewhere, and now and then an owl. All of it steps
// back when music plays, because the music is what one came for. What answers a hand does so in
// the notes of one scale, so nothing that is brushed in passing is ever wrong. Made on the spot;
// no recordings.
import type { Vec3 } from '../../../packages/faerie/plan.ts'
import type { GlenWonderId } from '../../../packages/faerie/wonders.ts'

const NOTE = (note: number, octave: number) => 440 * 2 ** ((note - 9) / 12 + octave - 4)
export class FaerieSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private night: GainNode | null = null
  private room: AudioNode | null = null
  private level = 0
  private next = 5
  /** `level` 0 away to 1 there; `music` how much of it there is, 0 to 1; `at` in the glen's metres. */
  update(level: number, music: number, at: Vec3, look: Vec3 = [0, 0, 1]) {
    this.level = level
    if (!this.context) { if (level <= 0 || !navigator.userActivation?.hasBeenActive) return; this.start() }
    const { context, master, night } = this
    if (!context || !master || !night) return
    if (level > 0 && context.state === 'suspended') void context.resume().catch(() => {})
    master.gain.setTargetAtTime(level, context.currentTime, 0.5); night.gain.setTargetAtTime(1 - 0.92 * Math.min(1, music), context.currentTime, 1.2)
    const ears = context.listener, [x, y, z] = at, [fx, fy, fz] = look
    // Web Audio's ears are right-handed: its z runs the other way.
    if (ears.positionX) { ears.positionX.value = x; ears.positionY.value = y; ears.positionZ.value = -z; ears.forwardX.value = fx; ears.forwardY.value = fy; ears.forwardZ.value = -fz } else { ears.setPosition(x, y, -z); ears.setOrientation(fx, fy, -fz, 0, 1, 0) }
    if (level <= 0 && context.state === 'running' && master.gain.value < 0.004) void context.suspend().catch(() => {})
    if (level > 0 && context.currentTime > this.next) { this.next = context.currentTime + 7 + Math.random() * 16; if (music < 0.3) { if (Math.random() < 0.45) this.owl(); else this.drip([-10 + Math.random() * 3, 0.2, 2 + Math.random() * 3], 0.05) } }
  }
  private start() {
    try {
      const context = this.context = new AudioContext(), master = this.master = context.createGain(), night = this.night = context.createGain()
      master.gain.value = 0; master.connect(context.destination); night.connect(master)
      const long = context.sampleRate * 6, noise = context.createBuffer(2, long, context.sampleRate), song = context.createBuffer(2, long, context.sampleRate)
      for (let side = 0; side < 2; side++) {
        const d = noise.getChannelData(side), s = song.getChannelData(side); let pink = 0
        for (let i = 0; i < long; i++) { pink = 0.96 * pink + 0.04 * (Math.random() * 2 - 1); d[i] = pink * 2.4 }
        const seam = context.sampleRate >> 1; for (let i = 0; i < seam; i++) { const k = i / seam; d[i] = d[i]! * k + d[long - seam + i]! * (1 - k) }
        // Crickets: each its own pitch and patience.
        for (let c = 0; c < 4; c++) { const pitch = (3900 + 420 * c + side * 90) * Math.PI * 2 / context.sampleRate, every = 0.62 + 0.17 * c; for (let t = 0.1 * c + side * 0.2; t < 5.3; t += every) for (let k = 0; k < 3; k++) { const at = Math.floor((t + k * 0.055) * context.sampleRate); for (let i = 0; i < 1500; i++) s[at + i]! += Math.sin(i * pitch) * Math.sin(Math.PI * i / 1500) ** 2 * (0.4 - 0.07 * c) } }
      }
      const bed = (from: AudioBuffer, low: number, high: number, loud: number, slow: number) => { const s = context.createBufferSource(), a = context.createBiquadFilter(), b = context.createBiquadFilter(), g = context.createGain(), sway = context.createOscillator(), deep = context.createGain(); s.buffer = from; s.loop = true; s.loopEnd = 5.5; a.type = 'highpass'; a.frequency.value = low; b.type = 'lowpass'; b.frequency.value = high; g.gain.value = loud; sway.frequency.value = slow; deep.gain.value = loud * 0.55; sway.connect(deep); deep.connect(g.gain); s.connect(a); a.connect(b); b.connect(g); g.connect(night); s.start(); sway.start() }
      bed(noise, 180, 900, 0.16, 0.07); bed(noise, 1400, 5200, 0.05, 0.11); bed(song, 2500, 9000, 0.010, 0.05)
      const echo = context.createConvolver(), tail = context.createBuffer(2, context.sampleRate * 2.4, context.sampleRate), wet = context.createGain()
      for (let side = 0; side < 2; side++) { const d = tail.getChannelData(side); let smooth = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; smooth += ((Math.random() * 2 - 1) - smooth) * (0.6 - 0.4 * t); d[i] = smooth * (1 - t) ** 3 } }
      echo.buffer = tail; wet.gain.value = 0.38; echo.connect(wet); wet.connect(master); this.room = echo
    } catch { this.context = this.master = this.night = null }
  }
  private get ready() { const { context, master } = this; return context && master && this.level > 0 && context.state === 'running' ? { context, master, now: context.currentTime } : null }
  private from(on: { context: AudioContext; master: GainNode }, at: Vec3, into: AudioNode = on.master): AudioNode {
    const place = on.context.createPanner(); place.panningModel = 'HRTF'; place.distanceModel = 'inverse'; place.refDistance = 3; place.rolloffFactor = 0.8
    if (place.positionX) { place.positionX.value = at[0]; place.positionY.value = at[1]; place.positionZ.value = -at[2] } else place.setPosition(at[0], at[1], -at[2])
    place.connect(into); if (this.room) place.connect(this.room)
    return place
  }
  private tone(out: AudioNode, pitch: number, to: number, start: number, long: number, loud: number, attack = 0.004, type: OscillatorType = 'sine') {
    const on = this.ready; if (!on) return
    const t = on.now + start, tone = on.context.createOscillator(), g = on.context.createGain()
    tone.type = type; tone.frequency.setValueAtTime(pitch, t); if (to !== pitch) tone.frequency.exponentialRampToValueAtTime(to, t + long * 0.8)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + long)
    tone.connect(g); g.connect(out); tone.onended = () => g.disconnect(); tone.start(t); tone.stop(t + long + 0.05)
  }
  /** A cap of the trail: hollow, round, and soon over. */
  cap(note: number, at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = NOTE(note, 4); this.tone(out, p, p, 0, 1.1, 0.2); this.tone(out, p * 3.93, p * 3.93, 0, 0.26, 0.06); this.tone(out, p * 0.5, p * 0.5, 0, 0.5, 0.07, 0.004, 'triangle') }
  /** A flower opens for a hand, and is let go. */
  flower(note: number, at: Vec3, gone: boolean) { const on = this.ready; if (!on) return; const out = this.from(on, at); ;(gone ? [0, 7, 12, 16] : [0, 4]).forEach((n, i) => { const p = NOTE(note + n, 5); this.tone(out, p, p, i * 0.07, 1.4, 0.045, 0.02) }) }
  drip(at: Vec3, loud = 0.12) { const on = this.ready; if (!on) return; const out = this.from(on, at), p = 420 + Math.random() * 260; this.tone(out, p, p * 2.1, 0, 0.16, loud); this.tone(out, p * 1.5, p * 2.6, 0.09, 0.12, loud * 0.5) }
  /** Blossom shaken. */
  blossom(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); for (let i = 0; i < 9; i++) { const p = NOTE([0, 2, 4, 7, 9][i % 5]!, 6 + (i > 4 ? 1 : 0)); this.tone(out, p, p, i * 0.045 + Math.random() * 0.03, 0.9, 0.022) } }
  /** Something very old clears its throat. */
  oak(at: Vec3) { const on = this.ready; if (!on) return; const out = this.from(on, at); for (let i = 0; i < 7; i++) this.tone(out, 62 + Math.random() * 22, 48, 0.1 + i * 0.16 + Math.random() * 0.08, 0.16, 0.14, 0.01, 'sawtooth'); for (const [n, loud] of [[0, 0.16], [7, 0.1], [12, 0.05]] as const) this.tone(out, NOTE(n, 2) * 0.97, NOTE(n, 2), 0.9, 4.2, loud, 0.9) }
  private owl() { const on = this.ready, night = this.night; if (!on || !night) return; const a = Math.random() * 6.28, out = this.from(on, [Math.sin(a) * 26, 11, Math.cos(a) * 26], night); for (const [t, long] of [[0, 0.34], [0.62, 0.16], [0.84, 0.16], [1.12, 0.62]] as const) this.tone(out, 392, 372, t, long, 0.24, 0.05) }
  /** The rare events: bells far off that come nearer, small feet, and the oak. */
  wonder(id: GlenWonderId, part: number) {
    const on = this.ready; if (!on) return
    if (id === 'faerie-grove-wakes') { this.oak([0, 4, 16]); return }
    if (id === 'faerie-lantern-migration') { const out = this.from(on, [-4, 0.4, 16]); for (let i = 0; i < 26; i++) this.tone(out, 300 + 90 * (i % 3), 210, 0.6 + i * 0.29 + Math.random() * 0.05, 0.07, 0.045, 0.004, 'triangle'); [4, 7, 9, 7, 12, 9, 7, 4].forEach((n, i) => this.tone(out, NOTE(n, 5), NOTE(n, 5), 1 + i * 0.58, 0.6, 0.03, 0.08)); return }
    const out = this.from(on, [0, 5, 1]); [0, 2, 4, 7, 9, 12, 14, 16, 19, 21].forEach((n, i) => { const p = NOTE(n + part * 2, 5); this.tone(out, p, p, i * (0.22 - 0.05 * part), 2.2, 0.03, 0.01) })
  }
  dispose() { void this.context?.close().catch(() => {}); this.context = this.master = this.night = null }
}
