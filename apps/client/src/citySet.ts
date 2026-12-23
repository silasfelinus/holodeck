// Fetches the streets of Slime City that Blender built and lit
// (tools/superfamous-city, tools/slime-streets), kept with Kind Robots' public
// files. Each file is checked against its digest. The inked tiles are used
// whenever they come. The buildings are used only when they come in time and were
// made from this very plan; otherwise the city builds itself from its plan and
// looks a little plainer.
import { fetchRoomSet } from './roomSet'
import { planMark, readSquares } from '../../../packages/superfamous/set.ts'
import type { CityPlan } from '../../../packages/superfamous/plan.ts'
import type { Square } from '../../../packages/superfamous/set.ts'

/** How long a visitor who is already there waits for it. */
const PATIENCE = 5000
export class CitySet {
  squares: Square[] | null = null
  street: ImageBitmap | null = null
  /** The drawn tiles, as they came; whoever takes them leaves null. */
  tiles: ArrayBuffer | null = null
  private state: 'idle' | 'waiting' | 'over' = 'idle'
  private since = 0
  start(plan: CityPlan) {
    if (this.state !== 'idle') return
    this.state = 'waiting'; this.since = performance.now()
    void fetchRoomSet('slime-city-streets').then(async files => {
      this.tiles = files?.get('streets-tiles.webp') ?? null
      const squares = files?.get('streets-squares.glb'), street = files?.get('streets-light.webp')
      if (!squares || !street) return
      const read = readSquares(squares, planMark(plan))
      if (!read) return
      const picture = await createImageBitmap(new Blob([street], { type: 'image/webp' }))
      // Too late: the plain one already stands.
      if (this.state === 'waiting') { this.squares = read; this.street = picture }
    }).then(() => { this.state = 'over' }, () => { this.state = 'over' })
  }
  /** Whether it is worth waiting another frame for. */
  get coming() { if (this.state === 'waiting' && performance.now() - this.since > PATIENCE) this.state = 'over'; return this.state === 'waiting' }
}
