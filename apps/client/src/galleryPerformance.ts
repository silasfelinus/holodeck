// What the gallery costs, measured where it runs (t-032 Phase 5): frame times,
// the page's own work a frame, draw calls and triangles, and the graphics
// chip's time where the browser tells it. The desktop panel and the speed test
// read it. Counting is a few additions a frame; the graphics timer runs only
// while someone is looking or testing.
import { EngineInstrumentation } from '@babylonjs/core'
import type { Engine, Scene } from '@babylonjs/core'
import { FRAME_JOBS } from '../../../packages/gallery-core/speedTest.ts'
import type { FrameJob } from '../../../packages/gallery-core/speedTest.ts'

/** A longer pause than this is the headset taken off or the tab put away, not a slow frame. */
export const AWAY_MS = 1_000
const KEPT = 180

let jobs = 0
/** The page is doing something it does not do every frame: the speed test tells which of these come before a late one. */
export function frameJob(job: FrameJob) { jobs |= 1 << FRAME_JOBS.indexOf(job) }

/** The last few seconds of a value, without growing. */
class Recent {
  #values = new Float64Array(KEPT)
  #n = 0
  push(value: number) { this.#values[this.#n++ % KEPT] = value }
  /** The newest one; 0 before the first. */
  get last() { return this.#n ? this.#values[(this.#n - 1) % KEPT]! : 0 }
  clear() { this.#n = 0 }
  /** Oldest first. */
  get list() { const at = this.#n % KEPT; return this.#n > KEPT ? [...this.#values.subarray(at), ...this.#values.subarray(0, at)] : [...this.#values.subarray(0, this.#n)] }
  get mean() { const l = this.list; return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0 }
}

export class FrameMeter {
  readonly intervals = new Recent()
  readonly script = new Recent()
  readonly gpu = new Recent()
  drawCalls = 0
  triangles = 0
  #engine: Engine
  #scene: Scene
  #last = 0
  #stamp = 0
  #opened = 0
  #before = 0
  #earlier = 0
  /** What the page did in the two frames before the newest interval, a bit for each of FRAME_JOBS: the headset draws a frame while the page is on the next. */
  jobs = 0
  #timer?: EngineInstrumentation
  constructor(scene: Scene) { this.#scene = scene; this.#engine = scene.getEngine() as Engine }
  /** The browser tells how long the graphics chip took. */
  get timesGpu() { return !!this.#engine.getCaps().timerQuery }
  /** Watch the graphics chip as well. */
  watch(on: boolean) {
    if (on === !!this.#timer || (on && !this.timesGpu)) return
    if (!on) { this.#timer!.captureGPUFrameTime = false; this.#timer!.dispose(); this.#timer = undefined; this.gpu.clear(); return }
    this.#timer = new EngineInstrumentation(this.#engine)
    this.#timer.captureGPUFrameTime = true
  }
  /** A headset's frame begins here, with its hands and the tablet, before the room's own work. */
  open() { this.#opened = performance.now() }
  begin() { this.#engine._drawCalls.fetchNewFrame() }
  /**
   * After a frame: when its work began, and in a headset the moment it is meant for, which does not waver with when the
   * page happened to be woken. The time since the last one, or undefined after a pause.
   */
  end(started: number, stamp = 0): number | undefined {
    const now = performance.now(), woken = started - this.#last, meant = stamp - this.#stamp, first = !this.#last
    // A browser whose stamps tell another story than its clock is not believed.
    const interval = stamp && this.#stamp && meant > 0 && Math.abs(meant - woken) < 100 ? meant : woken
    this.#last = started; this.#stamp = stamp
    this.script.push(now - (this.#opened && started - this.#opened < AWAY_MS ? Math.min(this.#opened, started) : started)); this.#opened = 0
    this.jobs = this.#before | this.#earlier; this.#earlier = this.#before; this.#before = jobs; jobs = 0
    this.drawCalls = this.#engine._drawCalls.current
    this.triangles = Math.round(this.#scene.getActiveIndices() / 3)
    const gpu = this.#timer?.gpuFrameTimeCounter.current
    if (gpu) this.gpu.push(gpu / 1e6)
    if (first || interval > AWAY_MS) return undefined
    this.intervals.push(interval)
    return interval
  }
  clear() { this.intervals.clear(); this.script.clear(); this.gpu.clear() }
}
