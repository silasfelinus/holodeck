// What the Space Couch sounds like (t-138), synthesised here like the Band
// Stage's instruments: a rumble, wind, frost, the bubble closing, and a quiet
// hum among the planets. No sample files. Starts on the press that launches,
// because browsers allow sound only after one.
type Levels = { rumble: number; wind: number; frost: number; hum: number; drive: number }

export class SpaceCouchSound {
  private context: AudioContext | null = null
  private out: GainNode | null = null
  private readonly gains = new Map<keyof Levels, GainNode>()
  private noise: AudioBuffer | null = null
  private crackleAt = 0

  start() {
    try {
      if (!this.context) this.build(this.context = new AudioContext({ latencyHint: 'interactive' }))
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
    } catch { this.context = null }
  }
  private build(c: AudioContext) {
    const limit = c.createDynamicsCompressor()
    limit.threshold.value = -12; limit.ratio.value = 10
    this.out = c.createGain(); this.out.gain.value = 0.55
    this.out.connect(limit).connect(c.destination)
    const buffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), data = buffer.getChannelData(0)
    let seed = 9001
    for (let i = 0; i < data.length; i++) { seed = (seed * 1103515245 + 12345) >>> 0; data[i] = seed / 2147483648 - 1 }
    this.noise = buffer
    const bed = (name: keyof Levels, type: BiquadFilterType, frequency: number, q: number) => {
      const source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain()
      source.buffer = buffer; source.loop = true; filter.type = type; filter.frequency.value = frequency; filter.Q.value = q; gain.gain.value = 0
      source.connect(filter).connect(gain).connect(this.out!); source.start()
      this.gains.set(name, gain)
    }
    bed('rumble', 'lowpass', 85, 0.8); bed('wind', 'bandpass', 520, 0.7); bed('frost', 'highpass', 5200, 0.5); bed('drive', 'lowpass', 240, 2)
    const hum = c.createGain(); hum.gain.value = 0; hum.connect(this.out)
    for (const [f, level] of [[73.4, 0.5], [110.3, 0.32], [146.5, 0.2], [220.8, 0.09]] as const) { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.value = level; o.connect(g).connect(hum); o.start() }
    this.gains.set('hum', hum)
  }
  set(levels: Levels) {
    const c = this.context
    if (!c) return
    for (const [name, gain] of this.gains) gain.gain.setTargetAtTime(levels[name] * { rumble: 1.5, wind: 0.42, frost: 0.05, hum: 0.11, drive: 0.5 }[name], c.currentTime, 0.18)
    // Ice settling: a tick now and then, more of them the colder it is.
    if (levels.frost > 0.15 && c.currentTime > this.crackleAt) { this.crackleAt = c.currentTime + 0.05 + 0.4 * Math.random() / levels.frost; this.tick(2600 + 4200 * Math.random(), 0.05 * levels.frost) }
  }
  private tick(frequency: number, level: number) {
    const c = this.context!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = frequency; f.Q.value = 9
    g.gain.setValueAtTime(level * 6, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.05)
    s.connect(f).connect(g).connect(this.out!); s.start(c.currentTime, Math.random()); s.stop(c.currentTime + 0.07)
  }
  /** Notes in hertz, one after another, soft bells. */
  notes(frequencies: readonly number[], gap = 0.12, long = 0.7, level = 0.16) {
    const c = this.context
    if (!c || !this.out) return
    frequencies.forEach((f, i) => {
      if (!f) return
      const at = c.currentTime + 0.02 + i * gap, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain()
      o.frequency.value = f; o2.frequency.value = f * 2.01; o2.type = 'sine'; g2.gain.value = 0.25
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + long)
      o.connect(g); o2.connect(g2).connect(g); g.connect(this.out!)
      for (const x of [o, o2]) { x.start(at); x.stop(at + long + 0.05) }
    })
  }
  click() { if (this.context) this.tick(1500, 0.12) }
  alarm() { this.notes([622, 0, 622, 0, 622], 0.42, 0.3, 0.12) }
  bubble() {
    const c = this.context
    if (!c || !this.out) return
    const o = c.createOscillator(), g = c.createGain(), at = c.currentTime
    o.type = 'sine'; o.frequency.setValueAtTime(130, at); o.frequency.exponentialRampToValueAtTime(1050, at + 1.7)
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.2, at + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, at + 2.3)
    o.connect(g).connect(this.out); o.start(at); o.stop(at + 2.4)
    this.notes([0, 0, 0, 0, 0, 0, 0, 523.3, 659.3, 784, 1046.5], 0.22, 1.8, 0.11)
  }
  /** One armrest going off. */
  blaster() {
    const c = this.context
    if (!c || !this.out) return
    const o = c.createOscillator(), g = c.createGain(), at = c.currentTime
    o.type = 'square'; o.frequency.setValueAtTime(1150 + 120 * Math.random(), at); o.frequency.exponentialRampToValueAtTime(170, at + 0.13)
    g.gain.setValueAtTime(0.055, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.14)
    o.connect(g).connect(this.out); o.start(at); o.stop(at + 0.15)
  }
  /** Something folding, or the bubble taking one. */
  boom(level: number) {
    const c = this.context
    if (!c || !this.out || !this.noise) return
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), at = c.currentTime
    s.buffer = this.noise; f.type = 'lowpass'; f.frequency.setValueAtTime(1300, at); f.frequency.exponentialRampToValueAtTime(90, at + 0.5)
    g.gain.setValueAtTime(0.7 * level, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.65)
    s.connect(f).connect(g).connect(this.out); s.start(at, Math.random()); s.stop(at + 0.7)
  }
  meet() { this.notes([659.3, 880], 0.14, 0.8, 0.13) }
  hoop() { this.notes([880, 1318.5], 0.07, 0.4, 0.13) }
  /** For Mox-9. */
  birthday() { const n = [392, 392, 440, 392, 523.3, 493.9, 0, 392, 392, 440, 392, 587.3, 523.3]; this.notes(n, 0.34, 0.7, 0.15) }
  silence() { this.set({ rumble: 0, wind: 0, frost: 0, hum: 0, drive: 0 }) }
  dispose() { void this.context?.close().catch(() => {}); this.context = null; this.gains.clear() }
}
