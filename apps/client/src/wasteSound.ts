// What the wasteland sounds like: wind, a sign that needs oil, a fire by the road, and
// far off a bell that nobody rings. Made on the spot; no recordings.
import type { Vec3 } from '../../../packages/wasteland/cast.ts'

export class WasteSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private noise: AudioBuffer | null = null
  private fire: GainNode | null = null
  private next = 0
  private level = 0
  /** `level` 0 away to 1 there; `at` where they are, in the town's metres. */
  update(level: number, at: Vec3) {
    this.level = level
    if (!this.context) { if (level <= 0 || !navigator.userActivation?.hasBeenActive) return; this.start() }
    const { context, master } = this
    if (!context || !master) return
    if (level > 0 && context.state === 'suspended') void context.resume().catch(() => {})
    master.gain.setTargetAtTime(level, context.currentTime, 0.4)
    this.fire?.gain.setTargetAtTime(0.5 / (1 + Math.hypot(at[0] + 7, at[2] + 32) ** 2 * 0.09), context.currentTime, 0.3)
    if (level <= 0 && context.state === 'running' && master.gain.value < 0.004) void context.suspend().catch(() => {})
    if (level > 0 && context.currentTime > this.next) { this.next = context.currentTime + 7 + Math.random() * 11; if (Math.random() < 0.7) this.creak(); else this.hum() }
  }
  private start() {
    try {
      const context = this.context = new AudioContext(), master = this.master = context.createGain()
      master.gain.value = 0; master.connect(context.destination)
      const long = context.sampleRate * 5, noise = this.noise = context.createBuffer(1, long, context.sampleRate), data = noise.getChannelData(0)
      for (let i = 0; i < long; i++) data[i] = Math.random() * 2 - 1
      const wind = context.createBufferSource(), band = context.createBiquadFilter(), run = context.createGain(), sway = context.createOscillator(), swing = context.createGain(), gust = context.createOscillator(), lift = context.createGain()
      wind.buffer = noise; wind.loop = true; band.type = 'bandpass'; band.frequency.value = 420; band.Q.value = 1.6; run.gain.value = 0.10
      sway.frequency.value = 0.07; swing.gain.value = 240; sway.connect(swing); swing.connect(band.frequency); gust.frequency.value = 0.11; lift.gain.value = 0.05; gust.connect(lift); lift.connect(run.gain)
      wind.connect(band); band.connect(run); run.connect(master)
      // A fire is small sticks giving up.
      const sticks = context.createBuffer(1, long, context.sampleRate), snap = sticks.getChannelData(0)
      for (let i = 0; i < 130; i++) { const at = Math.floor(Math.random() * (long - 900)), loud = 0.2 + Math.random() ** 3; for (let k = 0; k < 700; k++) snap[at + k]! += (Math.random() * 2 - 1) * loud * Math.exp(-k / 90) }
      const burn = context.createBufferSource(), fire = this.fire = context.createGain(); burn.buffer = sticks; burn.loop = true; fire.gain.value = 0; burn.connect(fire); fire.connect(master)
      wind.start(); sway.start(); gust.start(); burn.start()
    } catch { this.context = this.master = null }
  }
  private get ready() { const { context, master } = this; return context && master && this.level > 0 && context.state === 'running' ? { context, master, now: context.currentTime } : null }
  /** A rusty hinge, somewhere to one side. */
  private creak() {
    const on = this.ready
    if (!on) return
    const { context, now } = on, tone = context.createOscillator(), band = context.createBiquadFilter(), loud = context.createGain(), side = context.createStereoPanner(), low = 300 + Math.random() * 200
    tone.type = 'sawtooth'; tone.frequency.setValueAtTime(low, now); tone.frequency.linearRampToValueAtTime(low * 1.6, now + 0.35); tone.frequency.linearRampToValueAtTime(low * 1.2, now + 0.8)
    band.type = 'bandpass'; band.frequency.value = 1500; band.Q.value = 7; loud.gain.setValueAtTime(0, now); loud.gain.linearRampToValueAtTime(0.045, now + 0.1); loud.gain.linearRampToValueAtTime(0, now + 0.85); side.pan.value = Math.random() * 1.6 - 0.8
    tone.connect(band); band.connect(loud); loud.connect(side); side.connect(on.master); tone.onended = () => side.disconnect(); tone.start(now); tone.stop(now + 0.9)
  }
  /** What the bell does when the wind is right: not a ring. */
  private hum() {
    const on = this.ready
    if (!on) return
    for (const [pitch, much] of [[98, 0.05], [147.5, 0.028], [233, 0.014]] as const) {
      const tone = on.context.createOscillator(), loud = on.context.createGain(); tone.frequency.value = pitch; loud.gain.setValueAtTime(0, on.now); loud.gain.linearRampToValueAtTime(much, on.now + 1.6); loud.gain.exponentialRampToValueAtTime(0.0005, on.now + 6); tone.connect(loud); loud.connect(on.master); tone.onended = () => loud.disconnect(); tone.start(on.now); tone.stop(on.now + 6.1)
    }
  }
  // --- the shooting ----------------------------------------------------------
  /** A burst of noise through a filter that closes: most of what a gun is. */
  private burst(loud: number, long: number, from: number, to: number, at?: Vec3, here?: Vec3, late = 0) {
    const on = this.ready
    if (!on || !this.noise) return
    const far = at && here ? Math.hypot(at[0] - here[0], at[2] - here[2]) : 0, { context } = on, now = on.now + late, much = loud / (1 + far * 0.07)
    const source = context.createBufferSource(), band = context.createBiquadFilter(), gain = context.createGain()
    source.buffer = this.noise; band.type = 'lowpass'; band.frequency.setValueAtTime(from, now); band.frequency.exponentialRampToValueAtTime(to, now + long)
    gain.gain.setValueAtTime(much, now); gain.gain.exponentialRampToValueAtTime(0.0008, now + long); source.connect(band); band.connect(gain); gain.connect(on.master)
    source.onended = () => gain.disconnect(); source.start(now, Math.random() * 4); source.stop(now + long + 0.02)
  }
  private note(kind: OscillatorType, from: number, to: number, long: number, loud: number, at?: Vec3, here?: Vec3, late = 0) {
    const on = this.ready
    if (!on) return
    const far = at && here ? Math.hypot(at[0] - here[0], at[2] - here[2]) : 0, now = on.now + late, tone = on.context.createOscillator(), gain = on.context.createGain()
    tone.type = kind; tone.frequency.setValueAtTime(from, now); tone.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + long); gain.gain.setValueAtTime(loud / (1 + far * 0.07), now); gain.gain.exponentialRampToValueAtTime(0.0006, now + long)
    tone.connect(gain); gain.connect(on.master); tone.onended = () => gain.disconnect(); tone.start(now); tone.stop(now + long + 0.02)
  }
  shot(at: Vec3, here: Vec3, kind: 'mine' | 'theirs' | 'cannon' | 'lob' = 'mine') {
    if (kind === 'lob') { this.note('sine', 300, 900, 0.5, 0.16, at, here); return }
    const big = kind === 'cannon' ? 1.5 : 1
    this.burst((kind === 'mine' ? 0.42 : 0.5) * big, 0.16 * big, 5200, 500, at, here); this.note('triangle', 190 / big, 45, 0.13 * big, 0.4 * big, at, here); this.burst(0.09 * big, 0.9, 1100, 160, at, here, 0.09)
  }
  click() { this.burst(0.09, 0.03, 6000, 2500) }
  load(full: boolean) { this.burst(0.07, 0.035, 5200, 1800); this.note('square', full ? 900 : 620, full ? 700 : 560, 0.035, 0.03) }
  cock(at: Vec3, here: Vec3) { this.burst(0.2, 0.03, 4200, 1500, at, here); this.burst(0.24, 0.04, 3200, 900, at, here, 0.09) }
  ping(at: Vec3, here: Vec3) { this.burst(0.16, 0.06, 4500, 900, at, here); if (Math.random() < 0.4) this.note('sine', 2600, 1300, 0.28, 0.05, at, here) }
  thud(at: Vec3, here: Vec3) { this.note('triangle', 150, 60, 0.12, 0.32, at, here); this.burst(0.16, 0.08, 1400, 300, at, here) }
  falls(at: Vec3, here: Vec3) { for (let i = 0; i < 5; i++) this.note('triangle', 700 + Math.random() * 900, 400, 0.05, 0.12, at, here, i * 0.055 + Math.random() * 0.02); this.thud(at, here) }
  boom(at: Vec3, here: Vec3) { this.burst(0.9, 0.9, 2600, 60, at, here); this.note('sine', 110, 28, 0.8, 0.8, at, here) }
  groan(at: Vec3, here: Vec3) { this.note('sawtooth', 88 + Math.random() * 30, 58, 0.7, 0.07, at, here); this.burst(0.12, 0.5, 700, 150, at, here) }
  ouch() { this.note('square', 200, 70, 0.22, 0.16); this.burst(0.3, 0.2, 1500, 200) }
  /** A bell with no clapper has to be hit with something. */
  toll() { for (const [pitch, loud, long] of [[196, 0.16, 2.6], [392.5, 0.07, 1.8], [531, 0.05, 1.2], [828, 0.03, 0.7]] as const) this.note('sine', pitch, pitch * 0.995, long, loud) }
  slow(on: boolean) { this.note('sine', on ? 420 : 160, on ? 150 : 420, 0.5, 0.16) }
  won() { this.toll(); [294, 392, 494, 587].forEach((pitch, i) => this.note('triangle', pitch, pitch, 0.7, 0.13, undefined, undefined, 0.35 + i * 0.16)) }
  /** Right, and wrong, at the gallery. */
  bell() { this.note('sine', 1760, 1750, 0.5, 0.12); this.note('sine', 3530, 3500, 0.25, 0.05) }
  buzz() { this.note('sawtooth', 130, 110, 0.35, 0.14) }
  flip(at: Vec3, here: Vec3) { this.burst(0.2, 0.06, 1900, 500, at, here); this.note('triangle', 260, 140, 0.07, 0.16, at, here) }
  glass(at: Vec3, here: Vec3) { for (let i = 0; i < 6; i++) this.note('sine', 2400 + Math.random() * 2600, 2000 + Math.random() * 1500, 0.12, 0.06, at, here, i * 0.022) }
  dispose() { void this.context?.close().catch(() => {}); this.context = this.master = this.noise = null }
}
