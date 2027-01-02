import type { StuntCue as FloorCue } from '../../../packages/hidden-worlds/plumber-controller.ts'
import type { MachineCue } from '../../../packages/hidden-worlds/machine-run.ts'

export type StuntCue = FloorCue | MachineCue

type Shape = [seconds: number, sweepFrom: number, sweepTo: number, cutoff: number, air: number, body: number, tail: number]
// Single, original foley gestures, not tunes or loops.
const SHAPES: Record<StuntCue, Shape> = {
  jump: [.106, 110, 270, 950, .20, .39, 3.4],
  reversal: [.091, 90, 40, 2200, .68, .12, 4.5],
  wallContact: [.065, 270, 115, 4000, .61, .37, 7],
  kickOff: [.153, 270, 66, 1250, .77, .22, 3.3],
  crashPad: [.231, 79, 37, 450, .46, .74, 4.4],
  windup: [.34, 60, 190, 900, .34, .22, .6],
  launch: [.29, 420, 70, 1800, .42, .62, 3.1],
  gate: [.22, 150, 240, 1400, .5, .3, 2.6],
  lift: [.42, 90, 210, 700, .2, .34, .5],
  pop: [.17, 620, 90, 5200, .7, .5, 6],
  wash: [.62, 120, 90, 3000, .6, .08, .9],
  bumper: [.13, 520, 210, 3800, .22, .7, 3.6],
  flipper: [.06, 190, 120, 3200, .55, .4, 6],
  target: [.44, 880, 1320, 6000, .06, .62, 2.1],
  cleared: [.72, 440, 1180, 4200, .1, .6, 1.2],
  bump: [.12, 330, 140, 2600, .3, .6, 4.2],
}

export function makeStuntCue(cue: StuntCue, rate: number): Float32Array {
  const [length,from,to,cutoff,air,body,tail] = SHAPES[cue]
  const signal = new Float32Array(Math.ceil(rate * length))
  const smooth = 1 - Math.exp(-2 * Math.PI * cutoff/rate)
  let noise = 0x1e35a7bd, filtered = 0, phase = 0
  for (let i = 0; i < signal.length; i++) {
    const t = i / (signal.length - 1)
    noise = (Math.imul(noise,1664525) + 1013904223) >>> 0
    filtered += (noise/2147483648 - 1 - filtered) * smooth
    phase += (from + (to - from) * t) * Math.PI * 2 / rate
    const attack = Math.min(1, i / (rate * .006))
    const envelope = attack * Math.exp(-tail * t) * (1 - t)
    signal[i] = (filtered * air + Math.sin(phase) * body) * envelope * .54
  }
  return signal
}

export class StuntSound {
  private context?: AudioContext
  private out?: GainNode
  private buffers = new Map<StuntCue,AudioBuffer>()
  private active = new Set<AudioBufferSourceNode>()
  private volume = .6
  private muted = false

  // Called synchronously from a trusted browser input, never by the render loop.
  unlock() {
    if (this.muted || this.volume === 0 || this.context?.state === 'running') return
    try {
      if (!this.context) {
        const context = new AudioContext()
        const out = context.createGain()
        out.gain.value = this.volume*.72
        out.connect(context.destination)
        this.context=context; this.out=out
      }
      void this.context.resume().catch(() => {})
    } catch { /* Web Audio unavailable: movement remains playable. */ }
  }

  mix(volume: number, muted: boolean) {
    this.volume = Number.isFinite(volume) ? Math.max(0,Math.min(1,volume)) : 0
    this.muted = muted
    if (this.out && this.context) {
      const now=this.context.currentTime
      this.out.gain.cancelScheduledValues(now)
      this.out.gain.setTargetAtTime(muted ? 0 : this.volume*.72,now,.006)
    }
    if (muted || this.volume===0) this.silence()
  }

  play(cues: readonly StuntCue[]) {
    const { context, out } = this
    if (!context || !out || context.state !== 'running' || this.muted || this.volume === 0) return
    for (const cue of cues) {
      if (this.active.size >= 6) return
      let buffer=this.buffers.get(cue)
      if (!buffer) {
        const samples = makeStuntCue(cue,context.sampleRate)
        buffer = context.createBuffer(1,samples.length,context.sampleRate)
        buffer.getChannelData(0).set(samples)
        this.buffers.set(cue,buffer)
      }
      this.playFoley(buffer)
    }
  }

  playFoley(buffer:AudioBuffer) {
    const {context,out}=this
    if(!context||!out||context.state!=='running'||this.muted||this.volume===0||this.active.size>=6)return
    const source=context.createBufferSource()
    source.buffer=buffer;source.connect(out)
    this.active.add(source)
    source.onended=()=>{this.active.delete(source);source.disconnect()}
    source.start()
  }

  silence() {
    for (const source of this.active) source.stop()
    this.active.clear()
  }

  dispose() {
    this.silence()
    this.buffers.clear()
    if (this.context) void this.context.close().catch(() => {})
    this.context=undefined; this.out=undefined
  }
}
