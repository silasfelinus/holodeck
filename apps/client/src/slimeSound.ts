// What Slime City sounds like (t-052): water going by under the wall, a pipe
// humming, and every drip as it lands. Made on the spot; no recordings.
export class SlimeSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private plops = 0
  private level = 0

  /** `level` 0 away to 1 inside; the river is louder toward it. */
  update(level: number, depth: number) {
    this.level = level
    if (!this.context) {
      // A page may only make sound once it has been touched.
      if (level <= 0 || !navigator.userActivation?.hasBeenActive) return
      this.start()
    }
    const { context, master } = this
    if (!context || !master) return
    if (level > 0 && context.state === 'suspended') void context.resume().catch(() => {})
    master.gain.setTargetAtTime(level * (0.55 + 0.45 * Math.min(1, Math.max(0, depth / 9))), context.currentTime, 0.4)
    if (level <= 0 && context.state === 'running' && master.gain.value < 0.004) void context.suspend().catch(() => {})
  }

  private start() {
    try {
      const context = this.context = new AudioContext(), master = this.master = context.createGain()
      master.gain.value = 0
      master.connect(context.destination)
      const seconds = 4, buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate), data = buffer.getChannelData(0)
      let brown = 0
      for (let i = 0; i < data.length; i++) { brown = (brown + 0.02 * (Math.random() * 2 - 1)) / 1.02; data[i] = brown * 3.2 }
      // No click where it starts over.
      const seam = Math.floor(context.sampleRate / 4)
      for (let i = 0; i < seam; i++) { const k = i / seam; data[i] = data[i]! * k + data[data.length - seam + i]! * (1 - k) }
      const river = context.createBufferSource(), low = context.createBiquadFilter(), run = context.createGain(), sway = context.createOscillator(), swing = context.createGain()
      river.buffer = buffer; river.loop = true; river.loopEnd = seconds - 0.25
      low.type = 'lowpass'; low.frequency.value = 520
      run.gain.value = 0.30
      sway.frequency.value = 0.13; swing.gain.value = 190
      sway.connect(swing); swing.connect(low.frequency)
      river.connect(low); low.connect(run); run.connect(master)
      const hum = context.createOscillator(), soft = context.createGain()
      hum.type = 'triangle'; hum.frequency.value = 58; soft.gain.value = 0.022
      hum.connect(soft); soft.connect(master)
      river.start(); sway.start(); hum.start()
    } catch { this.context = this.master = null }
  }

  /** A drip lands `right` metres to the side and `far` away. */
  plop(size: number, right: number, far: number) {
    const { context, master } = this
    if (!context || !master || this.level <= 0 || context.state !== 'running' || this.plops > 5) return
    const now = context.currentTime, tone = context.createOscillator(), loud = context.createGain(), side = context.createStereoPanner()
    const pitch = 520 / size * (0.85 + Math.random() * 0.4)
    tone.frequency.setValueAtTime(pitch * 0.7, now)
    tone.frequency.exponentialRampToValueAtTime(pitch * 2.1, now + 0.07)
    loud.gain.setValueAtTime(0, now)
    loud.gain.linearRampToValueAtTime(0.16 / (1 + far * 0.45), now + 0.006)
    loud.gain.exponentialRampToValueAtTime(0.0005, now + 0.16)
    side.pan.value = Math.max(-0.8, Math.min(0.8, right / (1 + far)))
    tone.connect(loud); loud.connect(side); side.connect(master)
    this.plops++
    tone.onended = () => { this.plops--; side.disconnect() }
    tone.start(now); tone.stop(now + 0.18)
  }

  dispose() { void this.context?.close().catch(() => {}); this.context = this.master = null }
}
