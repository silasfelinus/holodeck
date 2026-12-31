import { EffectRegistry } from '../../../packages/hidden-worlds/effect-registry.ts'

/** First renderer in the room register: Holodeck's transient toy sprites, not held/placed props. */
type ArEffectView = { arEffectPolicy(opacity: number, motion: number): void; clearArEffects(): void }
export class ArEffects {
  private registry?: EffectRegistry
  private readonly view: ArEffectView
  private readonly reducedMotion: boolean
  constructor(view: ArEffectView, reducedMotion: boolean) { this.view = view; this.reducedMotion = reducedMotion }
  start() {
    if (this.registry) return
    const registry = this.registry = new EffectRegistry()
    registry.setSettings({ reducedMotion: this.reducedMotion })
    this.view.clearArEffects()
    this.bind()
    registry.tick({ seconds: .25, tracked: false })
  }
  private bind() {
    this.registry?.register({
      id: 'transient-toy-sprites', kind: 'effect', cost: 1,
      apply: policy => this.view.arEffectPolicy(policy.opacity, policy.motionScale),
      remove: () => this.view.clearArEffects(),
    })
  }
  clear() {
    if (!this.registry) return
    this.registry.clear()
    this.bind()
    // Keep the last tracking confidence, even when no pose was available.
    this.registry.tick({ seconds: 0, tracked: this.tracked })
  }
  private tracked = false
  track(seconds: number, tracked: boolean) {
    this.tracked = tracked
    this.registry?.tick({ seconds, tracked })
  }
  stop() {
    if (!this.registry) return
    this.registry.clear()
    this.registry = undefined
    this.tracked = false
    this.view.arEffectPolicy(1, 1)
  }
}
