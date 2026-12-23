// Fetches the Superfamous city that Blender built and lit, which Kind Robots
// serves, through this page's /kr-city proxy. Each file is checked against its
// digest. When it does not come, or not in time, the city builds itself from its
// own plan and looks a little plainer.
import { fetchSet } from '../../../packages/hero/nam/pieces.ts'
import { planMark, readSquares } from '../../../packages/superfamous/set.ts'
import type { CityPlan } from '../../../packages/superfamous/plan.ts'
import type { Square } from '../../../packages/superfamous/set.ts'

/** How long a visitor who is already there waits for it. */
const PATIENCE = 5000
export class CitySet {
  squares: Square[] | null = null
  street: ImageBitmap | null = null
  private state: 'idle' | 'waiting' | 'over' = 'idle'
  private since = 0
  start(plan: CityPlan) {
    if (this.state !== 'idle') return
    this.state = 'waiting'; this.since = performance.now()
    void fetchSet('/kr-city', 'city').then(async files => {
      const squares = files?.get('city-squares.glb'), street = files?.get('city-street.webp')
      if (!squares || !street) return
      const read = readSquares(squares, planMark(plan)), picture = await createImageBitmap(new Blob([street], { type: 'image/webp' }))
      // Too late: the plain one already stands.
      if (this.state === 'waiting') { this.squares = read; this.street = picture }
    }, () => undefined).then(() => { this.state = 'over' }, () => { this.state = 'over' })
  }
  /** Whether it is worth waiting another frame for. */
  get coming() { if (this.state === 'waiting' && performance.now() - this.since > PATIENCE) this.state = 'over'; return this.state === 'waiting' }
}
