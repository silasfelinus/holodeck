import type { V3 } from './plumber-motion.ts'

export const STAGE_FEED_FRAME = { width: 1.39, height: .77 }
export const STAGE_FEED_GAP = .085
export const STAGE_FEED_CEILING_GAP = .15
export type StageMount = { center: V3; scale: number; yaw: number; high: boolean; clear: boolean }

/** Pure non-physical placement. The rear screen stands upright, facing the near side. */
export function stageFeedMount(backWall: number, high?: { equipmentTop: number; ceiling: number; boardX: number; /** Hang it beside a tall machine, level with its top. */ beside?: boolean }): StageMount {
  if (!high) return { center: [0,.665,backWall-.05], scale: 1, yaw: 0, high: false, clear: false }
  const { equipmentTop, ceiling, boardX } = high
  if (high.beside) {
    const scale = .64, half = STAGE_FEED_FRAME.height * scale / 2
    return { center: [.97, Math.min(equipmentTop - half, ceiling - STAGE_FEED_CEILING_GAP - half), backWall - .075], scale, yaw: 0, high: true, clear: true }
  }
  const top = ceiling - STAGE_FEED_CEILING_GAP
  const room = top - equipmentTop - STAGE_FEED_GAP
  // Shrink a 16:9 monitor in a tight band, but don't turn it into a postage stamp.
  // With hostile imported geometry, use a high side bay away from the board instead.
  const floor = .50, clear = room >= STAGE_FEED_FRAME.height * floor
  const scale = clear ? Math.min(.88,room / STAGE_FEED_FRAME.height) : floor
  const half = STAGE_FEED_FRAME.height * scale / 2
  return {
    center: [clear ? 0 : boardX < 0 ? .76 : -.76,
      clear ? equipmentTop + STAGE_FEED_GAP + half : top - half,
      backWall - .075],
    scale, yaw: 0, high: true, clear,
  }
}
