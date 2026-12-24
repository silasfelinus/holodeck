// The city's sounds, made on the spot: wind that rises with speed, the whoosh
// and thump of a fireball, a hum that says one of the twelve is near, and a chime
// for finding it. Nothing plays before the visitor has touched something.
export class CityAudio {
  private context?: AudioContext
  private out?: GainNode
  private wind?: { gain: GainNode; filter: BiquadFilterNode }
  private hum?: { gain: GainNode; pan: StereoPannerNode; tone: OscillatorNode; over: OscillatorNode }
  private noise?: AudioBuffer
  private level = 0.5

  private ready(): AudioContext | null {
    if (this.context) { if (this.context.state === 'suspended') void this.context.resume().catch(() => {}); return this.context }
    if (typeof AudioContext === 'undefined' || !navigator.userActivation?.hasBeenActive) return null
    const c = this.context = new AudioContext()
    this.out = c.createGain(); this.out.gain.value = this.level; this.out.connect(c.destination)
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain()
    source.buffer = this.noise; source.loop = true; filter.type = 'bandpass'; filter.Q.value = 0.6; gain.gain.value = 0
    source.connect(filter).connect(gain).connect(this.out); source.start()
    this.wind = { gain, filter }
    const tone = c.createOscillator(), over = c.createOscillator(), hum = c.createGain(), pan = c.createStereoPanner()
    tone.frequency.value = 330; over.frequency.value = 495.6; tone.type = over.type = 'sine'; hum.gain.value = 0
    tone.connect(hum); over.connect(hum); hum.connect(pan).connect(this.out); tone.start(); over.start()
    this.hum = { gain: hum, pan, tone, over }
    return c
  }
  /** Every frame inside: speed in metres a second, and how near the nearest ball is (0 to 1) and on which side. */
  air(speed: number, near: number, side: number) {
    const c = this.ready()
    if (!c || !this.wind || !this.hum) return
    const t = c.currentTime, k = Math.min(1, speed / 26)
    this.wind.gain.gain.setTargetAtTime(0.02 + k * k * 0.34, t, 0.15); this.wind.filter.frequency.setTargetAtTime(240 + k * 1100, t, 0.15)
    const beat = 0.6 + 0.4 * Math.sin(t * (3 + near * 9))
    this.hum.gain.gain.setTargetAtTime(near * near * 0.12 * beat, t, 0.06); this.hum.pan.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, side)), t, 0.08)
    this.hum.tone.frequency.setTargetAtTime(330 + near * 110, t, 0.1); this.hum.over.frequency.setTargetAtTime(495 + near * 165, t, 0.1)
  }
  private hiss(seconds: number, from: number, to: number, volume: number) {
    const c = this.ready()
    if (!c || !this.noise || !this.out) return
    const source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain(), t = c.currentTime
    source.buffer = this.noise; filter.type = 'lowpass'; filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(to, t + seconds)
    gain.gain.setValueAtTime(volume, t); gain.gain.exponentialRampToValueAtTime(0.0008, t + seconds)
    source.connect(filter).connect(gain).connect(this.out); source.start(t, Math.random()); source.stop(t + seconds)
  }
  private note(frequency: number, after: number, seconds: number, volume: number, type: OscillatorType = 'sine', bend = 1) {
    const c = this.ready()
    if (!c || !this.out) return
    const tone = c.createOscillator(), gain = c.createGain(), t = c.currentTime + after
    tone.type = type; tone.frequency.setValueAtTime(frequency, t); tone.frequency.exponentialRampToValueAtTime(frequency * bend, t + seconds)
    gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(volume, t + 0.012); gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
    tone.connect(gain).connect(this.out); tone.start(t); tone.stop(t + seconds)
  }
  private burn?: { gain: GainNode; filter: BiquadFilterNode }
  private burning = 0
  /** How many hands are firing the jetpack. */
  jet(hands: number) {
    if (hands === this.burning) return
    this.burning = hands
    const c = this.ready()
    if (!c || !this.noise || !this.out) return
    if (!this.burn) {
      const source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain()
      source.buffer = this.noise; source.loop = true; filter.type = 'lowpass'; filter.frequency.value = 420; gain.gain.value = 0
      source.connect(filter).connect(gain).connect(this.out); source.start()
      this.burn = { gain, filter }
    }
    this.burn.gain.gain.setTargetAtTime(hands ? 0.2 + hands * 0.12 : 0, c.currentTime, 0.05); this.burn.filter.frequency.setTargetAtTime(380 + hands * 240, c.currentTime, 0.08)
  }
  /** A shout, and the windows that did not like it. */
  shout(power: number, windows: number) {
    this.hiss(0.9, 1400, 90, 0.5 + power * 0.4); this.note(110, 0, 0.8, 0.4 * power, 'sawtooth', 0.35)
    for (let i = 0; i < Math.min(14, Math.ceil(windows / 6)); i++) this.note(2200 + Math.random() * 3600, 0.12 + i * 0.05 + Math.random() * 0.08, 0.2 + Math.random() * 0.25, 0.05, 'triangle', 0.8)
  }
  /** Seams giving way and bones getting longer: the larger, the lower. */
  grow(size: number) { const low = 150 / Math.sqrt(size); this.note(low * 1.5, 0, 0.55, 0.34, 'sawtooth', 0.45); this.note(low, 0.03, 0.6, 0.3, 'triangle', 0.5); this.hiss(0.16, 5200, 1500, 0.3) }
  /** One step of somebody large. */
  stomp(size: number) { const v = Math.min(1, 0.32 + size * 0.09); this.hiss(0.55, 420, 45, v); this.note(74 - size * 4, 0, 0.5, v * 0.9, 'sine', 0.42); this.note(48, 0.02, 0.28, v * 0.4, 'triangle', 0.6) }
  boing() { this.note(150, 0, 0.35, 0.3, 'triangle', 3.2) }
  /** Gone from here and there already. */
  zip() { this.hiss(0.26, 900, 7000, 0.4); this.note(240, 0, 0.2, 0.22, 'sawtooth', 5); this.note(1200, 0.16, 0.16, 0.12, 'triangle', 0.4) }
  /** A line running in fast. */
  reel() { this.hiss(0.34, 5200, 1400, 0.3); this.note(210, 0, 0.32, 0.2, 'sawtooth', 2.6) }
  stick() { this.hiss(0.12, 900, 300, 0.4); this.note(240, 0, 0.1, 0.2, 'triangle', 0.5) }
  puff() { this.hiss(0.4, 1800, 120, 0.5); this.note(330, 0, 0.3, 0.2, 'sine', 0.3) }
  growl() { this.note(70, 0, 0.9, 0.35, 'sawtooth', 0.7); this.note(76, 0.02, 0.9, 0.3, 'sawtooth', 0.65); this.hiss(0.8, 500, 120, 0.3) }
  /** A fist on the end of four metres of arm. */
  punch() { this.hiss(0.16, 2600, 500, 0.4); this.note(130, 0, 0.16, 0.4, 'triangle', 0.4) }
  /** A large hand taking hold of a wall. */
  slap(hard: number) { this.hiss(0.09, 1500, 240, 0.12 + 0.12 * hard); this.note(170, 0, 0.08, 0.07 + 0.06 * hard, 'sine', 0.5) }
  /** Something heavy turning in a hand, and it opening, swallowing, regretting it and bringing it all up. */
  brew() { this.note(46, 0, 1.2, 0.3, 'sawtooth', 2.4); this.note(92, 0.05, 1.1, 0.12, 'sine', 2.6) }
  hole(size: number) { this.note(170, 0, 1.3, 0.42, 'sawtooth', 0.2); this.note(58, 0.1, 2.2, 0.4 * size, 'sine', 0.55); this.hiss(1.6, 300, 3200, 0.36 * size) }
  gulp(large: boolean) { const f = large ? 210 : 380; this.note(f, 0, 0.16, 0.34, 'sine', 0.3); this.note(f * 1.3, 0.1, 0.1, 0.2, 'sine', 0.5) }
  belly() { for (let i = 0; i < 4; i++) this.note(70 + i * 16, i * 0.12, 0.15, 0.3, 'triangle', 1.7) }
  burp(size: number) { this.note(118, 0, 0.75, 0.5, 'sawtooth', 0.55); this.note(86, 0.02, 0.8, 0.42 * size, 'square', 0.6); this.hiss(0.6, 1500, 90, 0.7) }
  squeak() { this.note(2400, 0, 0.09, 0.08, 'triangle', 1.5) }
  ping() { this.note(1760, 0, 0.3, 0.14, 'triangle', 1.5) }
  zap(spell: 'fire' | 'stone' | 'ice') { this.hiss(0.5, spell === 'ice' ? 7000 : 2400, spell === 'stone' ? 60 : 400, 0.35); this.note({ fire: 260, stone: 90, ice: 880 }[spell], 0, 0.5, 0.2, 'triangle', spell === 'ice' ? 0.5 : 2) }
  /** Time slowing down, or catching up. */
  bend(slower: boolean) { this.note(slower ? 440 : 110, 0, 0.5, 0.22, 'sine', slower ? 0.25 : 4) }
  line() { this.hiss(0.22, 7000, 1200, 0.26); this.note(1400, 0, 0.16, 0.08, 'triangle', 0.35) }
  cast(size: number) { this.hiss(0.32, 2600, 300, 0.2 + 0.2 * size); this.note(190, 0, 0.25, 0.12, 'triangle', 0.4) }
  thump(size: number, metres: number) { const v = 0.55 * size / (1 + metres * 0.06); this.hiss(0.5, 900, 70, v); this.note(92, 0, 0.4, v * 0.8, 'sine', 0.4) }
  breath() { this.hiss(1.1, 6200, 1800, 0.22) }
  rumble() { this.hiss(0.9, 240, 60, 0.6); this.note(48, 0, 0.9, 0.3, 'triangle', 0.7) }
  splat() { this.hiss(0.16, 1500, 200, 0.35); this.note(150, 0, 0.12, 0.16, 'triangle', 0.5) }
  pop() { this.hiss(0.18, 5000, 900, 0.3); for (const [i, f] of [880, 1175, 1568].entries()) this.note(f, i * 0.05, 0.22, 0.1, 'triangle') }
  chime(found: number) { const root = 523.25 * 2 ** (Math.min(found, 12) / 12); for (const [i, k] of [1, 1.25, 1.5, 2, 2.5].entries()) this.note(root * k, i * 0.075, 0.9, 0.16) }
  fanfare() { for (const [i, f] of [523, 659, 784, 1047, 784, 1047, 1319].entries()) this.note(f, i * 0.16, i === 6 ? 1.8 : 0.3, 0.16, 'triangle') }
  /** Someone left: the wind drops. */
  quiet() { const c = this.context; if (!c) return; this.wind?.gain.gain.setTargetAtTime(0, c.currentTime, 0.1); this.hum?.gain.gain.setTargetAtTime(0, c.currentTime, 0.05); this.burn?.gain.gain.setTargetAtTime(0, c.currentTime, 0.05); this.burning = 0 }
  dispose() { void this.context?.close().catch(() => {}); this.context = undefined }
}
