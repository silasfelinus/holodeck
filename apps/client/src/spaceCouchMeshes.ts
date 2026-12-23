// The solar system's meshes for the Space Couch, made in a worker while
// someone crosses the living room; where a worker cannot run, one a frame.
import { SKY_MAKERS, packed } from '../../../packages/space-couch/sky.ts'
import type { PackedMesh } from '../../../packages/space-couch/sky.ts'

export class SkyMeshes {
  readonly #made = new Map<string, PackedMesh>()
  #worker: Worker | null = null
  constructor() {
    if (typeof Worker !== 'function') return
    try {
      const worker = this.#worker = new Worker(new URL('./spaceCouch.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (event: MessageEvent<{ name: string; mesh: PackedMesh } | { done: true }>) => { if ('done' in event.data) this.#stop(); else this.#made.set(event.data.name, event.data.mesh) }
      worker.onerror = () => this.#stop()
    } catch { this.#stop() }
  }
  #stop() { this.#worker?.terminate(); this.#worker = null }
  /** Everything is modelled. Without a worker, each call models one thing more. */
  ready() {
    if (this.#worker) return false
    const next = Object.keys(SKY_MAKERS).find(name => !this.#made.has(name))
    if (next) this.#made.set(next, packed(SKY_MAKERS[next]!()))
    return !next
  }
  has(name: string) { return this.#made.has(name) }
  take(name: string): PackedMesh {
    const mesh = this.#made.get(name)
    if (!mesh) throw Error('Not modelled: ' + name)
    return mesh
  }
  dispose() { this.#stop() }
}
