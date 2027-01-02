import { EffectRegistry } from '../../../packages/hidden-worlds/effect-registry.ts'
import type { ComfortSettings, Effect, Point } from '../../../packages/hidden-worlds/effect-registry.ts'

/** First renderer in the room register: Holodeck's transient toy sprites, not held/placed props. */
type WallMarkView = { policy(opacity: number, motion: number): void; clear(): void }
type ArEffectView = { arEffectPolicy(opacity: number, motion: number): void; clearArEffects(): void }
const HORROR: ComfortSettings['horror'][] = ['off', 'eerie', 'frightening']
const DENSITY = [0.25, 0.5, 0.75, 1]

export class ArEffects {
  private registry?: EffectRegistry
  private readonly view: ArEffectView
  private readonly wallMarks?: WallMarkView
  private comfort: ComfortSettings
  private tracked = false
  private feet?: Point
  constructor(view: ArEffectView, reducedMotion: boolean, wallMarks?: WallMarkView) {
    this.wallMarks = wallMarks
    this.view = view
    this.comfort = { reducedMotion, creatureDensity: 1, horror: 'off', flashes: true }
  }
  settings(): ComfortSettings { return { ...this.comfort } }
  setSettings(value: Partial<ComfortSettings>) {
    if (typeof value.reducedMotion === 'boolean') this.comfort.reducedMotion = value.reducedMotion
    if (typeof value.creatureDensity === 'number' && Number.isFinite(value.creatureDensity)) {
      this.comfort.creatureDensity = Math.max(0, Math.min(1, value.creatureDensity))
    }
    if (value.horror && HORROR.includes(value.horror)) this.comfort.horror = value.horror
    if (typeof value.flashes === 'boolean') this.comfort.flashes = value.flashes
    this.registry?.setSettings(this.comfort)
    if (this.registry) this.registry.tick({ seconds: 0, tracked: this.tracked, feet: this.feet })
  }
  cycleDensity() {
    const next = DENSITY.find(step => step > this.comfort.creatureDensity + 1e-6) ?? DENSITY[0]!
    this.setSettings({ creatureDensity: next })
  }
  cycleHorror() {
    const at = HORROR.indexOf(this.comfort.horror)
    this.setSettings({ horror: HORROR[(at + 1) % HORROR.length] })
  }
  start() {
    if (this.registry) return
    const registry = this.registry = new EffectRegistry()
    registry.setSettings(this.comfort)
    this.view.clearArEffects()
    this.bind()
    registry.tick({ seconds: .25, tracked: false, feet: this.feet })
  }
  private bind() {
    this.registry?.register({
      id: 'transient-toy-sprites', kind: 'effect', cost: 1,
      apply: policy => this.view.arEffectPolicy(policy.opacity, policy.motionScale),
      remove: () => this.view.clearArEffects(),
    })
    this.registry?.register({
      id: 'cartoon-wall-marks', kind: 'effect', cost: 1,
      apply: policy => this.wallMarks?.policy(policy.opacity, policy.motionScale),
      remove: () => this.wallMarks?.clear(),
    })
  }
  /** A larger thing signs in with all its parts: the same Clear all, comfort and fading hold for it. False, and nothing is kept, when they do not fit. */
  join(parts: readonly Effect[]): boolean {
    const { registry } = this, done: Effect[] = []
    if (!registry) return false
    for (const part of parts) { if (registry.register(part)) { done.push(part); continue } for (const p of done) registry.remove(p.id); return false }
    registry.tick({ seconds: 0, tracked: this.tracked, feet: this.feet })
    return true
  }
  /** It has gone by itself. */
  part(ids: readonly string[]) { for (const id of ids) this.registry?.remove(id) }
  clear() {
    if (!this.registry) return
    this.registry.clear()
    this.bind()
    this.registry.tick({ seconds: 0, tracked: this.tracked, feet: this.feet })
  }
  track(seconds: number, tracked: boolean, feet?: Point) {
    this.tracked = tracked
    if (feet) this.feet = feet
    this.registry?.tick({ seconds, tracked, feet: this.feet })
  }
  stop() {
    if (!this.registry) return
    this.registry.clear()
    this.registry = undefined
    this.tracked = false
    this.feet = undefined
    this.view.arEffectPolicy(1, 1)
  }
}
