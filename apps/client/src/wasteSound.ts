// What the wasteland sounds like: wind, something under the wind, dead grain, a fire by
// the road, far off a bell that nobody rings, and whatever is behind you. Each comes from
// where it is, round the head of whoever hears it. Made on the spot; no recordings.
import type { Vec3 } from '../../../packages/wasteland/cast.ts'
import type { Noise } from '../../../packages/wasteland/haunts.ts'

export class WasteSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private noise: AudioBuffer | null = null
  private fire: GainNode | null = null
  private dry: GainNode | null = null
  private next = 0
  private level = 0
  /** `level` 0 away to 1 there; `at` where they are, in the town's metres. */
  update(level: number, at: Vec3, look: Vec3 = [0, 0, 1]) {
    this.level = level
    if (!this.context) { if (level <= 0 || !navigator.userActivation?.hasBeenActive) return; this.start() }
    const { context, master } = this
    if (!context || !master) return
    if (level > 0 && context.state === 'suspended') void context.resume().catch(() => {})
    master.gain.setTargetAtTime(level, context.currentTime, 0.4)
    // Web Audio's ears are right-handed: its z runs the other way.
    const ears = context.listener, [x, y, z] = at, [fx, fy, fz] = look
    if (ears.positionX) { ears.positionX.value = x; ears.positionY.value = y; ears.positionZ.value = -z; ears.forwardX.value = fx; ears.forwardY.value = fy; ears.forwardZ.value = -fz } else { ears.setPosition(x, y, -z); ears.setOrientation(fx, fy, -fz, 0, 1, 0) }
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
      // Under the wind, two notes that do not agree; and the grain, when somebody is by it.
      const under = context.createGain(); under.gain.value = 0.05; under.connect(master)
      for (const pitch of [41.2, 43.6, 61.9]) { const tone = context.createOscillator(); tone.type = 'triangle'; tone.frequency.value = pitch; tone.connect(under); tone.start() }
      const husk = context.createBufferSource(), thin = context.createBiquadFilter(), dry = this.dry = context.createGain(), hush = context.createGain(); husk.buffer = noise; husk.loop = true; husk.playbackRate.value = 0.83; thin.type = 'highpass'; thin.frequency.value = 3400; hush.gain.value = 0.55; lift.connect(hush.gain); dry.gain.value = 0; husk.connect(thin); thin.connect(hush); hush.connect(dry); dry.connect(master); husk.start()
      wind.start(); sway.start(); gust.start(); burn.start()
    } catch { this.context = this.master = null }
  }
  private get ready() { const { context, master } = this; return context && master && this.level > 0 && context.state === 'running' ? { context, master, now: context.currentTime } : null }
  /** Where a sound comes from; without a place it is in their own head. */
  private from(on: { context: AudioContext; master: GainNode }, at?: Vec3): AudioNode {
    if (!at) return on.master
    const place = on.context.createPanner(); place.panningModel = 'HRTF'; place.distanceModel = 'inverse'; place.refDistance = 3; place.rolloffFactor = 1
    if (place.positionX) { place.positionX.value = at[0]; place.positionY.value = at[1]; place.positionZ.value = -at[2] } else place.setPosition(at[0], at[1], -at[2])
    place.connect(on.master)
    return place
  }
  /** `much` of the grain is close by. */
  grain(much: number) { if (this.context) this.dry?.gain.setTargetAtTime(much * 0.075, this.context.currentTime, 0.6) }
  /** What nobody saw. */
  haunt(kind: Noise['kind'], at: Vec3, here: Vec3) {
    const on = this.ready
    if (!on || !this.noise) return
    const { context, now } = on, out = this.from(on, at), breath = (start: number, long: number, loud: number, pitch: number, q: number, end = pitch) => {
      const air = context.createBufferSource(), band = context.createBiquadFilter(), gain = context.createGain(), t = now + start
      air.buffer = this.noise; band.type = 'bandpass'; band.frequency.setValueAtTime(pitch, t); band.frequency.linearRampToValueAtTime(end, t + long); band.Q.value = q; gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(loud, t + long * 0.35); gain.gain.linearRampToValueAtTime(0, t + long)
      air.connect(band); band.connect(gain); gain.connect(out); air.onended = () => gain.disconnect(); air.start(t, Math.random() * 4); air.stop(t + long + 0.02)
    }
    if (kind === 'rustle') for (let i = 0; i < 9; i++) breath(i * 0.13 + Math.random() * 0.06, 0.16, 0.5, 3600 + Math.random() * 2400, 0.8)
    else if (kind === 'step') { this.burst(0.34, 0.09, 900, 160, at, here); breath(0.03, 0.13, 0.16, 2600, 0.7) }
    // Words, nearly.
    else if (kind === 'whisper') { let t = 0; for (let i = 0; i < 7; i++) { const long = 0.09 + Math.random() * 0.16; breath(t, long, 0.5, 1300 + Math.random() * 1900, 6, 1300 + Math.random() * 1900); t += long + Math.random() * 0.07 } }
    else if (kind === 'breath') { breath(0, 0.7, 0.8, 900, 1.6, 1500); breath(0.85, 1.1, 0.7, 1200, 1.6, 500) }
    else if (kind === 'knock') for (const t of [0, 0.34, 0.68]) { this.note('triangle', 170, 90, 0.09, 0.4, at, here, t); this.burst(0.2, 0.05, 1600, 300, at, here, t) }
    else if (kind === 'caw') for (const t of [0, 0.42, 0.8]) this.note('sawtooth', 620 + Math.random() * 60, 390, 0.24, 0.1, at, here, t)
    else if (kind === 'creak') { this.note('sawtooth', 210, 320, 0.9, 0.045, at, here); this.note('square', 640, 470, 0.7, 0.012, at, here, 0.2) }
    // Seen, and it knows.
    else for (const pitch of [233, 247, 466]) { const tone = context.createOscillator(), gain = context.createGain(); tone.type = 'sine'; tone.frequency.setValueAtTime(pitch, now); tone.frequency.linearRampToValueAtTime(pitch * 0.94, now + 2.6); gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(0.045, now + 0.9); gain.gain.linearRampToValueAtTime(0, now + 2.7); tone.connect(gain); gain.connect(on.master); tone.onended = () => gain.disconnect(); tone.start(now); tone.stop(now + 2.8) }
  }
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
  hum() {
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
    const { context } = on, now = on.now + late, much = loud * (at && here ? 1.5 : 1)
    const source = context.createBufferSource(), band = context.createBiquadFilter(), gain = context.createGain()
    source.buffer = this.noise; band.type = 'lowpass'; band.frequency.setValueAtTime(from, now); band.frequency.exponentialRampToValueAtTime(to, now + long)
    gain.gain.setValueAtTime(much, now); gain.gain.exponentialRampToValueAtTime(0.0008, now + long); source.connect(band); band.connect(gain); gain.connect(this.from(on, at))
    source.onended = () => gain.disconnect(); source.start(now, Math.random() * 4); source.stop(now + long + 0.02)
  }
  private note(kind: OscillatorType, from: number, to: number, long: number, loud: number, at?: Vec3, here?: Vec3, late = 0) {
    const on = this.ready
    if (!on) return
    const now = on.now + late, tone = on.context.createOscillator(), gain = on.context.createGain()
    tone.type = kind; tone.frequency.setValueAtTime(from, now); tone.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + long); gain.gain.setValueAtTime(loud * (at && here ? 1.5 : 1), now); gain.gain.exponentialRampToValueAtTime(0.0006, now + long)
    tone.connect(gain); gain.connect(this.from(on, at)); tone.onended = () => gain.disconnect(); tone.start(now); tone.stop(now + long + 0.02)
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
  /** Something comes up, and it is hungry. */
  snarl(at: Vec3, here: Vec3) { const low = 62 + Math.random() * 40; this.note('sawtooth', low * 2.6, low, 0.55, 0.13, at, here); this.note('square', low * 1.03, low * 0.6, 0.6, 0.07, at, here, 0.03); this.burst(0.2, 0.4, 2400, 300, at, here) }
  /** A lid, thrown back. */
  lid(at: Vec3, here: Vec3) { this.note('triangle', 210, 80, 0.1, 0.36, at, here); this.burst(0.26, 0.09, 1700, 260, at, here); this.note('sawtooth', 500, 760, 0.16, 0.025, at, here, 0.02) }
  /** What the hands were holding, let go of. */
  magic(at: Vec3, here: Vec3) { for (let i = 0; i < 7; i++) this.note('sine', 220 * 2 ** (i * 5 / 12), 110 * 2 ** (i * 5 / 12), 0.9, 0.07, at, here, i * 0.05); this.burst(0.4, 0.8, 5200, 200, at, here) }
  /** The barrel organ, by itself, for as long as everything is worth shooting. */
  organ() { [0, 3, 7, 12, 11, 7, 3, 7, 0, 3, 8, 12, 11, 8, 7, 3, 0].forEach((n, i) => { const pitch = 294 * 2 ** (n / 12); this.note('square', pitch, pitch * 0.997, 0.2, 0.028, undefined, undefined, i * 0.17); if (i % 3 === 0) this.note('triangle', pitch / 4, pitch / 4, 0.3, 0.09, undefined, undefined, i * 0.17) }) }
  glass(at: Vec3, here: Vec3) { for (let i = 0; i < 6; i++) this.note('sine', 2400 + Math.random() * 2600, 2000 + Math.random() * 1500, 0.12, 0.06, at, here, i * 0.022) }
  dispose() { void this.context?.close().catch(() => {}); this.context = this.master = this.noise = null }
}
