// Fetches what Blender made of the wasteland (tools/wasteland-set), kept with Kind
// Robots' public files, each file checked against its digest. The pictures are used
// whenever they come. The town itself is used only when it comes in time and was
// made from this very plan; otherwise it builds itself from the plan, plainer.
import { fetchRoomSet } from './roomSet'
import { planMark, readSquares } from '../../../packages/wasteland/set.ts'
import type { Square } from '../../../packages/wasteland/set.ts'
import type { WastePlan } from '../../../packages/wasteland/plan.ts'

/** How long a visitor who is already there waits for it. */
const PATIENCE = 9000
const bitmap = (data: ArrayBuffer | undefined) => data ? createImageBitmap(new Blob([data], { type: 'image/webp' })).catch(() => null) : Promise.resolve(null)
export class WasteSet {
  squares: Square[] | null = null
  sand: ImageBitmap | null = null
  /** The drawn tiles, as they came; whoever takes them leaves null. */
  tiles: ArrayBuffer | null = null
  /** What is seen through the tear: the desert from the laboratory, and the laboratory from the desert. */
  views: { waste: ImageBitmap | null; lab: ImageBitmap | null } = { waste: null, lab: null }
  private state: 'idle' | 'waiting' | 'over' = 'idle'
  private since = 0
  start(plan: WastePlan) {
    if (this.state !== 'idle') return
    this.state = 'waiting'; this.since = performance.now()
    void fetchRoomSet('zuzu-wasteland').then(async files => {
      this.tiles = files?.get('waste-tiles.webp') ?? null
      const [waste, lab, sand] = await Promise.all([bitmap(files?.get('view-waste.webp')), bitmap(files?.get('view-lab.webp')), bitmap(files?.get('waste-light.webp'))])
      this.views = { waste, lab }
      const town = files?.get('waste-town.glb'), read = town ? readSquares(town, planMark(plan)) : null
      // Too late: the plain one already stands.
      if (read && sand && this.state === 'waiting') { this.squares = read; this.sand = sand }
    }).then(() => { this.state = 'over' }, () => { this.state = 'over' })
  }
  get coming() { if (this.state === 'waiting' && performance.now() - this.since > PATIENCE) this.state = 'over'; return this.state === 'waiting' }
}
