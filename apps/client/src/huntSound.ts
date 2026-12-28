// Everything Finders Keepers can be heard doing: made on the spot, no recordings.
// CHOMP's voice is a mumble that goes along with its bubble, and the music is
// the Department's hold music in the arrangement for this location.
import { ownMusic } from './ownMusic.ts'
import type { SetSound } from './huntSets'
import type { SoundTag } from '../../../packages/finders-keepers/contract.ts'

type Voice = { wave?: OscillatorType; from: number; to?: number; long: number; loud?: number; late?: number; wobble?: [number, number] }
type Tune = { kind: 'hoedown' | 'bossa' | 'waltz' | 'lullaby'; /** One bar to a line, in steps of an eighth: degrees above G, or a rest. */ notes: readonly (number | null)[]; bass: readonly number[]; eighth: number; swing: number; wave: OscillatorType; soft: number }
const HOEDOWN: readonly (number | null)[] = [
  7, 9, 11, 14, 11, 9, 7, 4, 7, 9, 11, 14, 16, 14, 11, null, 12, 11, 9, 7, 9, 11, 9, 7, 4, 7, 9, 7, 7, null, 7, null,
  14, 16, 14, 11, 14, 16, 19, 16, 14, 11, 9, 11, 14, null, 14, 13, 12, 14, 12, 9, 11, 9, 7, 4, 2, 4, 6, 9, 7, null, 2, null,
]
const BASS = [0, 0, 0, 7, 5, 5, 0, 0, 0, 0, 4, 7, 5, 5, 2, 0]
/** The same department on hold, by the pool. */
const BOSSA: readonly (number | null)[] = [
  16, null, null, 14, null, null, 12, null, 14, null, 11, null, null, 7, null, null, 14, null, null, 12, null, null, 11, null, 9, null, null, null, null, null, 7, 9,
  12, null, null, 14, null, null, 16, null, 19, null, 18, null, 16, null, null, 14, 11, null, null, 12, null, 14, null, 11, 7, null, null, null, 6, null, 7, null,
]
/** And after closing time, on something that needs winding. Three in a bar, in a key that knows something. */
const WALTZ: readonly (number | null)[] = [
  12, null, 15, null, 19, null, 18, null, 15, null, 12, null, 17, null, 20, null, 24, null, 23, null, null, null, 19, null,
  15, null, 14, null, 15, null, 20, null, 19, null, 15, null, 14, null, 17, null, 11, null, 12, null, null, null, null, null,
  24, null, 23, 24, 27, null, 24, null, 19, null, 15, null, 22, null, 20, 22, 25, null, 20, null, 17, null, 13, null,
  19, null, 18, 19, 23, null, 20, null, 17, null, 14, null, 15, null, 11, null, 14, null, 12, null, null, null, null, null,
]
/** And when it is long past everybody's bedtime, on something small and glass. */
const LULLABY: readonly (number | null)[] = [
  16, null, 19, null, null, 14, 12, null, 14, null, null, null, 16, null, 19, null, null, 21, 19, null, null, null, null, null,
  16, null, 19, null, null, 24, 23, null, 21, null, 21, null, 19, null, 14, null, 16, null, 17, null, null, null, null, null,
  21, null, 17, null, null, 24, 23, null, 21, null, 19, null, 16, null, 12, null, 14, null, 16, null, 14, null, 11, null,
  12, null, 16, null, 19, null, 24, null, 23, 21, 19, null, 18, null, 19, null, null, null, 12, null, null, null, null, null,
]
const TUNES: Readonly<Record<string, Tune>> = {
  'hold-hoedown': { kind: 'hoedown', notes: HOEDOWN, bass: BASS, eighth: 0.19, swing: 0.03, wave: 'sawtooth', soft: 1 },
  'hold-waltz': { kind: 'waltz', notes: WALTZ, bass: [0, 0, 5, 7, 8, 0, 7, 0, 0, 0, 1, 1, 7, 7, 7, 0], eighth: 0.21, swing: 0, wave: 'sine', soft: 1.5 },
  'hold-lullaby': { kind: 'lullaby', notes: LULLABY, bass: [0, 9, 0, 0, 0, 5, 7, 7, 5, 0, 2, 7, 0, 0, 7, 0], eighth: 0.27, swing: 0, wave: 'sine', soft: 1.3 },
  'hold-bossa': { kind: 'bossa', notes: BOSSA, bass: [0, 7, 0, 7, 9, 4, 9, 4, 5, 0, 2, 9, 0, 7, 2, 2], eighth: 0.215, swing: 0, wave: 'triangle', soft: 1.5 },
}

export class HuntSound {
  private context: AudioContext | null = null
  private out: GainNode | null = null
  private band: GainNode | null = null
  private hiss: AudioBuffer | null = null
  private next = 0
  private step = 0
  private busy = 0
  private inside = false
  /** 0 to 1 each. */
  effects = 0.8; music = 0.45
  /** Which of the tunes is on. */
  tune = 'hold-hoedown'
  /** Behind the scenes when the clock runs out. */
  hurry = false

  update(inside: boolean, playing: boolean) {
    this.inside = inside
    if (!this.context) {
      // A page may only make sound once it has been touched.
      if (!inside || !navigator.userActivation?.hasBeenActive) return
      this.start()
    }
    const { context, out, band } = this
    if (!context || !out || !band) return
    if (inside && context.state === 'suspended') void context.resume().catch(() => {})
    out.gain.setTargetAtTime(inside ? 1 : 0, context.currentTime, 0.12)
    band.gain.setTargetAtTime((ownMusic.playing ? 0 : this.music) * (playing ? 0.8 : 0.42), context.currentTime, 0.3)
    if (!inside && context.state === 'running' && out.gain.value < 0.004) void context.suspend().catch(() => {})
    if (inside && context.state === 'running' && this.music > 0) this.play(context)
  }
  private start() {
    try {
      const context = this.context = new AudioContext(), out = this.out = context.createGain(), band = this.band = context.createGain(), squeeze = context.createDynamicsCompressor()
      out.gain.value = 0; band.gain.value = 0; band.connect(out); out.connect(squeeze); squeeze.connect(context.destination)
      const buffer = this.hiss = context.createBuffer(1, context.sampleRate, context.sampleRate), data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    } catch { this.context = this.out = this.band = null }
  }
  /** Written a little ahead of time, a note at a time, for as long as somebody is on hold. */
  private play(context: AudioContext) {
    if (this.next < context.currentTime) this.next = context.currentTime + 0.05
    const tune = TUNES[this.tune] ?? TUNES['hold-hoedown']!, { kind } = tune, bar = kind === 'waltz' || kind === 'lullaby' ? 6 : 4
    while (this.next < context.currentTime + 0.25) {
      const i = this.step++ % tune.notes.length, at = this.next, swing = i % 2 ? tune.swing : 0, note = tune.notes[i]!, root = tune.bass[Math.floor(i / bar)]!
      const hz = (n: number, octave: number) => 98 * 2 ** (n / 12 + octave)
      if (note !== null) this.pluck(context, hz(note, 2), at + swing, 0.16 * tune.soft, kind === 'hoedown' ? 0.24 : kind === 'waltz' ? 0.95 : kind === 'lullaby' ? 1.5 : 0.5, tune.wave)
      if (kind === 'waltz') {
        // A music box: a little of the octave above each note, and a cylinder that is never quite round.
        if (note !== null) this.pluck(context, hz(note, 3) * 1.004, at, 0.05, 0.5, 'sine')
        if (i % 6 === 0) this.pluck(context, hz(root, 0), at, 0.24, 0.6, 'triangle')
        if (i % 6 === 2 || i % 6 === 4) for (const n of root === 7 ? [4, 10] : root === 1 || root === 8 ? [4, 7] : [3, 7]) this.pluck(context, hz(root % 12 + n, 1), at + 0.012 * Math.sin(this.step), 0.06, 0.24, 'triangle')
        if (i % 6 === 0) this.brush(at, 0.02, 5200, 0.02, this.band!, 4)
      } else if (kind === 'lullaby') {
        // A bell or so above each note, a hum under each bar, and three notes going up it in no hurry.
        if (note !== null) this.pluck(context, hz(note, 3), at + 0.01, 0.045, 0.9, 'sine')
        if (i % 6 === 0) this.pluck(context, hz(root, 0), at, 0.2, 1.5, 'triangle')
        if (i % 2 === 0) this.pluck(context, hz(root % 12 + [0, 7, root === 9 || root === 2 ? 15 : 16][i % 6 / 2]!, 1), at, 0.05, 0.9, 'triangle')
      } else if (kind === 'bossa') {
        if (i % 8 === 0 || i % 8 === 3) this.pluck(context, hz(root, 0), at, 0.26, 0.42, 'triangle')
        if ([0, 3, 6, 10, 13].includes(i % 16)) for (const n of [4, 7, 11]) this.pluck(context, hz(root % 12 + n, 1), at, 0.055, 0.2, 'triangle')
        this.brush(at, 0.045, i % 2 ? 6200 : 7400, i % 2 ? 0.02 : 0.034, this.band!)
      } else {
        if (i % 2) this.pluck(context, hz(root + 7, 2), at + swing, 0.05, 0.14)
        if (i % 4 === 0) this.pluck(context, hz(root, 0), at, 0.24, 0.3, 'triangle')
        if (i % 4 === 2) { this.pluck(context, hz(root + 7, 1), at, 0.05, 0.1); this.pluck(context, hz(root + 11, 1), at, 0.05, 0.1); this.brush(at, 0.05, 2600, 0.05, this.band!) }
      }
      this.next += tune.eighth * (this.hurry ? 0.8 : 1)
    }
  }
  private pluck(context: AudioContext, hz: number, at: number, loud: number, long: number, wave: OscillatorType = 'sawtooth') {
    const tone = context.createOscillator(), env = context.createGain(), low = context.createBiquadFilter()
    tone.type = wave; tone.frequency.value = hz; low.type = 'lowpass'; low.frequency.setValueAtTime(Math.min(9000, hz * 9), at); low.frequency.exponentialRampToValueAtTime(hz * 1.6, at + long)
    env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(loud, at + 0.004); env.gain.exponentialRampToValueAtTime(0.0004, at + long)
    tone.connect(low); low.connect(env); env.connect(this.band!); tone.start(at); tone.stop(at + long + 0.02); tone.onended = () => env.disconnect()
  }
  private brush(at: number, long: number, hz: number, loud: number, into: AudioNode, wide = 1) {
    const { context, hiss } = this
    if (!context || !hiss) return
    const noise = context.createBufferSource(), pass = context.createBiquadFilter(), env = context.createGain()
    noise.buffer = hiss; noise.loop = true; pass.type = 'bandpass'; pass.frequency.value = hz; pass.Q.value = wide
    env.gain.setValueAtTime(loud, at); env.gain.exponentialRampToValueAtTime(0.0004, at + long)
    noise.connect(pass); pass.connect(env); env.connect(into); noise.start(at, Math.random() * 0.7); noise.stop(at + long + 0.02); noise.onended = () => env.disconnect()
  }
  private tones(voices: readonly Voice[], loud = 1, side = 0) {
    const { context, out } = this
    if (!context || !out || !this.inside || context.state !== 'running' || this.effects <= 0 || this.busy > 24) return
    const pan = context.createStereoPanner(); pan.pan.value = Math.max(-0.8, Math.min(0.8, side)); pan.connect(out)
    let left = voices.length
    for (const { wave = 'triangle', from, to = from, long, loud: own = 0.2, late = 0, wobble } of voices) {
      const at = context.currentTime + late, tone = context.createOscillator(), env = context.createGain()
      tone.type = wave; tone.frequency.setValueAtTime(from, at); tone.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + long)
      if (wobble) { const slow = context.createOscillator(), deep = context.createGain(); slow.frequency.value = wobble[0]; deep.gain.value = wobble[1]; slow.connect(deep); deep.connect(tone.frequency); slow.start(at); slow.stop(at + long) }
      env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(own * loud * this.effects, at + 0.006); env.gain.exponentialRampToValueAtTime(0.0004, at + long)
      tone.connect(env); env.connect(pan); tone.start(at); tone.stop(at + long + 0.02); this.busy++
      tone.onended = () => { this.busy--; if (!--left) pan.disconnect() }
    }
  }
  private noise(long: number, hz: number, loud: number, late = 0, wide = 1) {
    const { context, out } = this
    if (context && out && this.inside && context.state === 'running' && this.effects > 0) this.brush(context.currentTime + late, long, hz, loud * this.effects, out, wide)
  }
  /** What a thing says when it is picked up or lands. */
  thing(tag: SoundTag, loud = 1, side = 0) {
    const r = 0.94 + Math.random() * 0.12
    switch (tag) {
      case 'rustle': this.noise(0.12, 3400 * r, 0.16 * loud, 0, 0.7); this.noise(0.09, 5200 * r, 0.1 * loud, 0.05, 0.7); return
      case 'clink': return this.tones([{ from: 2300 * r, long: 0.35, loud: 0.1 }, { from: 3750 * r, long: 0.22, loud: 0.06 }], loud, side)
      case 'thud': return this.tones([{ from: 170 * r, to: 70, long: 0.14, loud: 0.34, wave: 'sine' }], loud, side)
      case 'squeak': return this.tones([{ from: 900 * r, to: 1700, long: 0.12, loud: 0.1 }], loud, side)
      case 'squawk': return this.tones([{ from: 620 * r, to: 980, long: 0.16, wave: 'sawtooth', loud: 0.1, wobble: [38, 120] }, { from: 940, to: 420, long: 0.34, late: 0.15, wave: 'sawtooth', loud: 0.1, wobble: [31, 90] }], loud, side)
      case 'bell': return this.tones([{ from: 560 * r, long: 0.7, loud: 0.14 }, { from: 845 * r, long: 0.5, loud: 0.09 }, { from: 1510 * r, long: 0.2, loud: 0.05 }], loud, side)
      case 'alarm': return this.tones([0, 1, 2, 3].map(i => ({ from: i % 2 ? 1450 : 1800, long: 0.07, late: i * 0.08, wave: 'square' as const, loud: 0.05 })), loud, side)
      case 'whinny': return this.tones([{ from: 1150 * r, to: 420, long: 0.75, wave: 'sawtooth', loud: 0.09, wobble: [13, 130] }], loud, side)
      case 'quack': return this.tones([{ from: 520 * r, to: 330, long: 0.13, wave: 'sawtooth', loud: 0.14 }, { from: 480 * r, to: 290, long: 0.16, late: 0.16, wave: 'sawtooth', loud: 0.12 }], loud, side)
      case 'boing': return this.tones([{ from: 130 * r, to: 380, long: 0.42, loud: 0.22, wobble: [17, 40] }], loud, side)
      case 'squelch': this.noise(0.13, 700, 0.24 * loud, 0, 3); return this.tones([{ from: 240 * r, to: 110, long: 0.14, loud: 0.16 }], loud, side)
      case 'snuffle': this.noise(0.07, 1300, 0.16 * loud, 0, 2); this.noise(0.08, 1100, 0.16 * loud, 0.12, 2); return
      case 'mrow': return this.tones([{ from: 470 * r, to: 760, long: 0.13, wave: 'sawtooth', loud: 0.07 }, { from: 760 * r, to: 330, long: 0.4, late: 0.12, wave: 'sawtooth', loud: 0.08, wobble: [6, 22] }], loud, side)
      case 'giggle': return this.tones([0, 1, 2, 3].map(i => ({ from: (1240 - i * 90) * r, to: (980 - i * 90) * r, long: 0.08, late: i * 0.11, loud: 0.09, wobble: [30, 60] as [number, number] })), loud, side)
      case 'glug': return this.tones([0, 1, 2].map(i => ({ from: (210 + i * 60) * r, to: (380 + i * 90) * r, long: 0.09, late: i * 0.1, wave: 'sine' as const, loud: 0.2 })), loud, side)
      case 'tock': this.noise(0.02, 2600 * r, 0.3 * loud, 0, 4); this.noise(0.02, 1700 * r, 0.3 * loud, 0.17, 4); return this.tones([{ from: 1180 * r, long: 0.9, late: 0.3, loud: 0.05, wave: 'sine' }], loud, side)
      case 'creak': this.noise(0.08, 900, 0.1 * loud, 0, 3); return this.tones([{ from: 88 * r, to: 140, long: 0.36, wave: 'sawtooth', loud: 0.1, wobble: [21, 34] }], loud, side)
      case 'crackle': for (let i = 0; i < 6; i++) this.noise(0.012, 3000 + 2500 * Math.random(), 0.2 * loud, i * 0.035 + Math.random() * 0.02, 3); return
    }
  }
  /**
   * A duck, squeezed, and with `out` let go of again. Which voice it has is its own: three
   * in four squeak, high or low, and the fourth does something it should see somebody about.
   */
  squeak(id: number, loud = 1, side = 0, out = false) {
    const n = Math.abs(Math.imul(id, 2654435761) >>> 8), high = 0.72 + (n % 100) / 140, odd = Math.floor(n / 100) % 24, r = 0.98 + Math.random() * 0.04
    switch (odd) {
      // It sighs. It leaks. It clears its throat. It is a kazoo, a foghorn, somebody's telephone.
      case 0: return this.tones([{ from: 620 * r, to: 210, long: 0.7, loud: 0.12, wobble: [5, 18] }], loud, side)
      case 1: this.noise(0.5, 420, 0.2 * loud, 0, 4); return this.tones([{ from: 118 * r, to: 74, long: 0.55, wave: 'sawtooth', loud: 0.2, wobble: [29, 26] }], loud, side)
      case 2: return this.tones([{ from: 190, to: 150, long: 0.12, wave: 'sawtooth', loud: 0.13, wobble: [33, 24] }, { from: 200, to: 140, long: 0.2, late: 0.2, wave: 'sawtooth', loud: 0.14, wobble: [30, 26] }], loud, side)
      case 3: return this.tones([[0, 0], [4, 0.13], [7, 0.26], [12, 0.39]].map(([k, late]) => ({ from: 330 * 2 ** (k! / 12), long: 0.13, late: late!, wave: 'sawtooth' as const, loud: 0.09, wobble: [44, 40] as [number, number] })), loud, side)
      case 4: return this.tones([{ from: 98, to: 94, long: 1, wave: 'sawtooth', loud: 0.22 }, { from: 147, to: 141, long: 1, wave: 'square', loud: 0.08 }], loud, side)
      case 5: return this.tones([0, 1, 2, 3, 4, 5].map(i => ({ from: i % 2 ? 1320 : 1050, long: 0.06, late: i * 0.06, wave: 'square' as const, loud: 0.05 })), loud, side)
    }
    const from = 620 * high * r
    this.tones([{ from, to: from * 1.9, long: 0.09, loud: 0.13 }, { from: from * 2, to: from * 3.7, long: 0.08, loud: 0.04, wave: 'square' }, ...(out ? [{ from: from * 1.5, to: from * 0.8, long: 0.16, late: 0.13, loud: 0.09 }] : [])], loud, side)
  }
  splash(side = 0) { this.noise(0.34, 1500, 0.3, 0, 0.6); this.noise(0.18, 3800, 0.16, 0.05, 0.7); this.tones([{ from: 420, to: 120, long: 0.16, loud: 0.16 }, { from: 300, to: 760, long: 0.1, late: 0.2, loud: 0.07 }], 1, side) }
  /** A star, touched: each has a note of its own, all of them out of one chord or other. */
  ting(n: number) { const from = 784 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.abs(n) % 8]! / 12); this.tones([{ from, long: 0.5, loud: 0.05, wave: 'sine' }, { from: from * 2.01, long: 0.24, loud: 0.02, wave: 'sine' }]) }
  /** A constellation that knows who it is again. */
  joined(streak: number) { const up = 2 ** (Math.min(6, streak) / 12 * 2); this.tones([[0, 0], [4, 0.09], [7, 0.18], [12, 0.27], [16, 0.36], [19, 0.45], [24, 0.6]].map(([n, late]) => ({ from: 523 * up * 2 ** (n! / 12), long: 0.7, late: late!, loud: 0.075, wave: 'sine' as const }))); this.noise(0.7, 7200, 0.035, 0.1, 0.8) }
  /** What the scenery does by itself, or is made to do. */
  set(what: SetSound, side = 0) {
    if (what === 'sign') { this.noise(0.05, 700, 0.3, 0.12, 1.5); return this.tones([{ from: 190, to: 520, long: 0.12, loud: 0.12 }, { from: 150, to: 70, long: 0.16, late: 0.13, wave: 'sine', loud: 0.3 }], 1, side) }
    if (what === 'leaving') { this.noise(1.6, 500, 0.06, 0, 0.8); return this.tones([{ from: 130, to: 620, long: 2.4, loud: 0.08, wobble: [9, 26] }, { from: 520, to: 410, long: 0.16, late: 0.5, wave: 'square', loud: 0.04 }, { from: 520, to: 410, long: 0.3, late: 0.72, wave: 'square', loud: 0.04 }], 1, side) }
    if (what === 'fuse') { for (let i = 0; i < 30; i++) this.noise(0.09, 4200 + 2600 * Math.random(), 0.06, i * 0.1 + Math.random() * 0.03, 1.4); return }
    if (what === 'fizzle') { this.noise(0.5, 2600, 0.12, 0, 0.7); return this.tones([{ from: 640, to: 130, long: 0.75, loud: 0.12, wobble: [14, 50] }], 1, side) }
    if (what === 'pop') { this.noise(0.03, 1500, 0.3, 0, 2); return this.tones([{ from: 420, to: 900, long: 0.05, loud: 0.16 }], 1, side) }
    // Large, round and mostly low, and then somebody drops a tray.
    if (what === 'boom') { this.noise(1.5, 170, 0.75, 0, 0.5); this.noise(0.35, 900, 0.3, 0, 0.5); for (const [i, late] of [0.9, 1.06, 1.18, 1.27, 1.34, 1.4].entries()) this.noise(0.07, 2600 + i * 500, 0.1, late, 5); return this.tones([{ from: 128, to: 30, long: 1.2, wave: 'sine', loud: 0.55 }, { from: 72, to: 34, long: 1.7, wave: 'triangle', loud: 0.25 }, { from: 1900, to: 240, long: 1.3, late: 0.35, wave: 'sine', loud: 0.05 }], 1, side) }
    if (what === 'tock') { this.noise(0.016, 1500, 0.045, 0, 5); return }
    if (what === 'step') return this.tones([{ from: 96, to: 60, long: 0.1, loud: 0.12, wave: 'sine' }, { from: 90, to: 56, long: 0.1, late: 0.34, loud: 0.12, wave: 'sine' }], 1, side)
    if (what === 'drip') this.tones([{ from: 240, to: 520, long: 0.06, loud: 0.05 }], 1, side); else { this.tones([{ from: 520, to: 1650, long: 0.11, loud: 0.13 }, { from: 780, to: 2100, long: 0.08, late: 0.13, loud: 0.05 }], 1, side) }
  }
  /** Something opened, or shut. */
  pull(form: 'drawer' | 'lid' | 'curtain', on: boolean, side = 0) {
    if (form === 'curtain') { this.noise(0.2, on ? 3600 : 3000, 0.14, 0, 0.8); for (const late of [0, 0.05, 0.1]) this.noise(0.02, 6200, 0.08, late, 5); return }
    this.noise(0.18, form === 'drawer' ? 620 : 420, 0.24, 0, 1.4); this.tones([{ from: on ? 74 : 110, to: on ? 128 : 70, long: 0.26, wave: 'sawtooth', loud: 0.05, wobble: [26, 22] }, { from: 130, to: 62, long: 0.09, late: on ? 0.2 : 0.17, wave: 'sine', loud: on ? 0.16 : 0.32 }], 1, side)
  }
  grab() { this.tones([{ from: 420, to: 560, long: 0.05, loud: 0.1 }]) }
  whoosh() { this.noise(0.22, 900, 0.1, 0, 0.8) }
  chomp(side = 0) { for (let i = 0; i < 4; i++) { this.noise(0.06, 1500 - i * 200, 0.34, i * 0.11, 1.2); this.tones([{ from: 150 - i * 12, to: 60, long: 0.09, late: i * 0.11, wave: 'square', loud: 0.12 }], 1, side) } }
  right(streak: number, side = 0) { const up = 2 ** (Math.min(7, streak) / 12 * 2); this.tones([0, 4, 7, 12].map((n, i) => ({ from: 392 * up * 2 ** (n / 12), long: 0.26, late: 0.42 + i * 0.07, loud: 0.13 })), 1, side) }
  wrong(side = 0) { this.tones([{ from: 330, to: 300, long: 0.17, wave: 'sawtooth', loud: 0.09 }, { from: 247, to: 150, long: 0.42, late: 0.17, wave: 'sawtooth', loud: 0.1, wobble: [7, 12] }], 1, side); this.noise(0.1, 420, 0.3, 0.1, 1) }
  sneeze(side = 0) { this.tones([{ from: 300, to: 520, long: 0.9, wave: 'sawtooth', loud: 0.05, wobble: [6, 40] }, { from: 900, to: 160, long: 0.3, late: 1.05, wave: 'sawtooth', loud: 0.16 }], 1, side); this.noise(0.55, 1900, 0.55, 1.05, 0.5) }
  burp(side = 0) { this.tones([{ from: 125, to: 62, long: 0.95, wave: 'sawtooth', loud: 0.3, wobble: [27, 34] }], 1, side) }
  tick(last: boolean) { this.tones([{ from: last ? 1300 : 950, long: 0.04, wave: 'square', loud: 0.05 }]) }
  button() { this.tones([{ from: 640, to: 480, long: 0.05, wave: 'square', loud: 0.06 }]); this.noise(0.03, 2400, 0.12) }
  stamp() { this.tones([{ from: 120, to: 45, long: 0.16, wave: 'sine', loud: 0.5 }]); this.noise(0.05, 900, 0.3) }
  poof() { this.noise(0.2, 2200, 0.1, 0, 0.5) }
  fanfare(good: boolean) { this.tones((good ? [[0, 0], [4, 0.12], [7, 0.24], [12, 0.36], [7, 0.52], [12, 0.62]] : [[7, 0], [6, 0.22], [5, 0.44], [0, 0.7]]).map(([n, late]) => ({ from: 392 * 2 ** (n! / 12), long: good ? 0.34 : 0.4, late: late!, wave: 'sawtooth' as const, loud: 0.08 }))) }
  /** Says something this long without a word in it. */
  mumble(text: string, side = 0) {
    const words = text.split(/\s+/).slice(0, 14), shout = text === text.toUpperCase()
    let late = 0
    this.tones(words.map((word, i) => { const from = (shout ? 210 : 145) * (0.86 + ((word.charCodeAt(0) * 7 + i * 13) % 11) / 26), long = Math.min(0.19, 0.055 + word.length * 0.014), now = late; late += long + (/[.,!?]$/.test(word) ? 0.13 : 0.022); return { from, to: from * (/\?$/.test(word) ? 1.5 : 0.84), long, late: now, wave: 'sawtooth' as const, loud: 0.09, wobble: [24, 22] as [number, number] } }), 1, side)
  }
  dispose() { void this.context?.close().catch(() => {}); this.context = this.out = this.band = null }
}
