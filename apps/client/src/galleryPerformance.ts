// What the gallery costs, measured where it runs (t-032 Phase 5): frame times,
// the page's own work a frame, draw calls and triangles, and the graphics
// chip's time where the browser tells it. The desktop panel and the speed test
// read it. Counting is a few additions a frame; the graphics timer runs only
// while someone is looking or testing.
import { EngineInstrumentation } from '@babylonjs/core'
import type { Engine, Scene } from '@babylonjs/core'

/** A longer pause than this is the headset taken off or the tab put away, not a slow frame. */
export const AWAY_MS = 1_000
const KEPT = 180

/** The last few seconds of a value, without growing. */
class Recent {
  #values = new Float64Array(KEPT)
  #n = 0
  push(value: number) { this.#values[this.#n++ % KEPT] = value }
  /** The newest one; 0 before the first. */
  get last() { return this.#n ? this.#values[(this.#n - 1) % KEPT]! : 0 }
  clear() { this.#n = 0 }
  get list() { return [...this.#values.subarray(0, Math.min(this.#n, KEPT))] }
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
  begin() { this.#engine._drawCalls.fetchNewFrame() }
  /** After a frame: when its work began. The time since the last one, or undefined after a pause. */
  end(started: number): number | undefined {
    const now = performance.now(), interval = started - this.#last, first = !this.#last
    this.#last = started
    this.script.push(now - started)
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
