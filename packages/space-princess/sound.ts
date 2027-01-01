// Every sound of the bridge, made as it is needed: no files, nobody else's music. A tune that
// knows whether there is a boss, an engine under it, and a short bright answer to everything
// that happens. Whatever is heard is seen as well.
import type { Event } from './flight.ts'

const A = 220, note = (n: number) => A * 2 ** (n / 12)
/** Four bars of four chords: each its root and what is played over it. */
const CHORDS = [[-12, 0, 3, 7, 12], [-16, -4, 0, 3, 8], [-9, 3, 7, 10, 15], [-14, -2, 2, 5, 10]] as const, FIGHT = [[-12, 0, 3, 7, 12], [-11, 1, 5, 8, 13], [-12, 0, 3, 7, 12], [-13, -1, 2, 5, 11]] as const
const RUN = [1, 2, 3, 4, 3, 2, 4, 3, 1, 3, 2, 4, 3, 4, 2, 3] as const

export class BridgeSound {
  private readonly out: GainNode; private readonly music: GainNode; private readonly fx: GainNode; private readonly hiss: AudioBuffer; private readonly engine: { gain: GainNode; tone: OscillatorNode[] }
  private readonly context: BaseAudioContext; private beat = 0; private next = 0; private busy = 0; on = true
  constructor(context: BaseAudioContext) {
    this.context = context; const gain = (v: number, to: AudioNode) => { const g = context.createGain(); g.gain.value = v; g.connect(to); return g }, press = context.createDynamicsCompressor(); press.threshold.value = -16; press.ratio.value = 5; press.connect(context.destination)
    this.out = gain(0.55, press); this.music = gain(0.34, this.out); this.fx = gain(0.8, this.out)
    this.hiss = context.createBuffer(1, context.sampleRate, context.sampleRate); const d = this.hiss.getChannelData(0); let seed = 7; for (let i = 0; i < d.length; i++) { seed = seed * 16807 % 2147483647; d[i] = seed / 1073741823.5 - 1 }
    const hum = gain(0.05, this.out), low = context.createBiquadFilter(); low.frequency.value = 210; low.connect(hum); this.engine = { gain: hum, tone: [55, 55.6, 110.3].map(f => { const o = context.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(low); o.start(); return o }) }
  }
  setOn(on: boolean) { this.on = on; this.out.gain.setTargetAtTime(on ? 0.55 : 0, this.context.currentTime, 0.05) }
  private tone(at: number, from: number, to: number, long: number, loud: number, type: OscillatorType, into: AudioNode = this.fx) { const { context: c } = this, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + long); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, at + long); o.connect(g).connect(into); o.start(at); o.stop(at + long + 0.02) }
  private puff(at: number, long: number, loud: number, freq: number, q = 0.8, into: AudioNode = this.fx, type: BiquadFilterType = 'bandpass') { const { context: c } = this, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.hiss; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(loud, at); g.gain.exponentialRampToValueAtTime(0.0008, at + long); s.connect(f).connect(g).connect(into); s.start(at, Math.random() * 0.5, long + 0.05) }
  private bells(at: number, notes: readonly number[], gap: number, loud: number) { notes.forEach((n, i) => { this.tone(at + i * gap, note(n), note(n), 0.5, loud, 'triangle'); this.tone(at + i * gap, note(n + 12), note(n + 12), 0.3, loud * 0.35, 'sine') }) }

  hear(event: Event) {
    const t = this.context.currentTime + 0.005; if (!this.on) return
    switch (event.kind) {
      case 'shot': if (event.big) { this.tone(t, 300, 1300, 0.34, 0.20, 'sawtooth'); this.tone(t, 150, 60, 0.4, 0.3, 'sine') } else this.tone(t, 1150, 480, 0.09, 0.055, 'square'); break
      case 'struck': if (t - this.busy > 0.05) { this.busy = t; this.tone(t, event.what === 'boss' ? 240 : 620, event.what === 'boss' ? 170 : 900, 0.07, 0.07, 'triangle') } break
      case 'blocked': this.bells(t, [24], 0, 0.07); this.puff(t, 0.08, 0.10, 4200); break
      case 'freed': if (event.what === 'picket') this.bells(t, [12, 15, 19], 0.055, 0.10); else this.bells(t, [0, 3, 7, 12, 15, 19, 24], 0.06, 0.14); this.puff(t, 0.18, 0.18, 2600); break
      case 'hurt': this.tone(t, 190, 48, 0.45, 0.42, 'sawtooth'); this.puff(t, 0.35, 0.35, 420); break
      case 'shielded': this.tone(t, 420, 840, 0.5, 0.12, 'sine'); this.tone(t, 630, 1260, 0.5, 0.07, 'sine'); break
      case 'warning': this.tone(t, 330, 660, 0.5, 0.10, 'sawtooth'); break
      case 'volley': this.puff(t, 0.3, 0.3, 700); this.tone(t, 130, 70, 0.3, 0.24, 'square'); break
      case 'boss': case 'phase': this.tone(t, 92, 46, 1.5, 0.42, 'sawtooth'); this.tone(t, 97, 51, 1.5, 0.32, 'sawtooth'); this.puff(t, 1.2, 0.26, 260, 0.5); break
      case 'checkpoint': this.bells(t, [7, 12], 0.1, 0.10); break
      case 'won': this.bells(t, [0, 4, 7, 12, 16, 19, 24, 28], 0.1, 0.17); break
      case 'downed': this.bells(t, [12, 8, 5, 0], 0.18, 0.13); break
      case 'say': this.tone(t, 900, 1240, 0.07, 0.04, 'sine'); this.tone(t + 0.08, 1240, 1240, 0.09, 0.04, 'sine'); break
    }
  }
  /** Keeps a little of the tune written ahead. `mood`: 0 waiting, 1 flying, 2 the boss. */
  update(mood: 0 | 1 | 2, charge: number) {
    const now = this.context.currentTime; this.engine.gain.gain.setTargetAtTime(mood ? 0.05 + charge * 0.05 : 0.03, now, 0.1); for (const [i, o] of this.engine.tone.entries()) o.frequency.setTargetAtTime([55, 55.6, 110.3][i]! * (1 + charge * 0.7), now, 0.08)
    if (!this.on) { this.next = 0; return } if (this.next < now) this.next = now + 0.05
    const step = 60 / (mood === 2 ? 138 : mood ? 118 : 92) / 4
    while (this.next < now + 0.25) {
      const i = this.beat++, at = this.next, k = i % 16, chord = (mood === 2 ? FIGHT : CHORDS)[Math.floor(i / 16) % 4]!; this.next += step
      if (k === 0) for (const n of chord.slice(1, 4)) { this.tone(at, note(n), note(n), step * 15, 0.045, 'triangle', this.music); this.tone(at, note(n) * 1.004, note(n) * 1.004, step * 15, 0.03, 'sawtooth', this.music) }
      if (mood || k % 2 === 0) this.tone(at, note(chord[RUN[k]!]! + 12), note(chord[RUN[k]!]! + 12), step * 1.7, mood ? 0.085 : 0.05, 'triangle', this.music)
      if (!mood) continue
      if (k % 4 === 2 || (mood === 2 && k % 2 === 0)) this.tone(at, note(chord[0]! - (k === 14 ? 0 : 12)), note(chord[0]! - 12), step * 1.8, 0.24, 'sawtooth', this.music)
      if (k % 4 === 0) this.tone(at, 150, 44, 0.16, 0.55, 'sine', this.music); if (k % 8 === 4) this.puff(at, 0.14, 0.26, 1900, 0.6, this.music); if (k % 2) this.puff(at, 0.035, 0.09, 8200, 0.8, this.music, 'highpass')
    }
  }
  dispose() { for (const o of this.engine.tone) o.stop(); this.out.disconnect() }
}
