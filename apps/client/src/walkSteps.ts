/** No single step is longer than this, so nothing solid is stepped over or climbed. */
export const WALK_STEP = 0.2
/** Nor does one frame carry anybody further than this: a doorway answers over 1.7 m. */
export const WALK_FRAME = 1.4

/** How one frame's walk of `length` metres is taken: so many steps, each this share of it. */
export function walkSteps(length: number): { count: number; scale: number } {
  if (!(length > WALK_STEP)) return { count: 1, scale: 1 }
  const walked = Math.min(length, WALK_FRAME), count = Math.ceil(walked / WALK_STEP - 1e-9)
  return { count, scale: walked / length / count }
}
