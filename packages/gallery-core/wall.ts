// Wall of Wonders (t-032 Phase 1): a central giant screen with a curved
// mosaic of smaller screens around it. The mosaic is a grid of 16:9 cells;
// each tier spans a square block of cells (giant 6, midsize 3, small 2,
// auxiliary 1) and screens take the free block nearest the centre in tier
// order, so the giant sits in the middle and the rest grow outward around it.
// The flat mosaic is then bent onto a cylinder around the viewer. Pure and
// deterministic; local metres with the viewer's floor spot at the origin,
// facing +z, y up.
import { aspectRatio, TIER_SPEC, WALL_LIMITS } from './screens.ts'
import type { GalleryConfig, GalleryScreen, GalleryTier } from './screens.ts'

type Vec3 = [number, number, number]
export type ScreenPose = {
  id: string; tier: GalleryTier
  /** Centre of the picture surface. */
  position: Vec3
  /** Radians about +y: 0 faces straight back at the viewer. */
  yaw: number
  /** Radians about the screen's own x axis: positive tips the top toward the viewer. */
  pitch: number
  width: number; height: number
  block: { column: number; row: number; span: number }
}
export type WallLayout = {
  poses: ScreenPose[]
  /** Screens that found no room even at the widest mosaic. */
  unplaced: string[]
  columns: number; rows: number
  radius: number | null
  /** Angle the mosaic sweeps around the viewer, degrees. */
  sweep: number
  width: number; height: number
  /** Where to stand: the viewing spot, local. */
  viewer: Vec3
}
const round = (n: number) => Math.round(n * 1000) / 1000
export const CELL_ASPECT = 16 / 9
const EYE = 1.65
/** How far each screen tips toward the eye (0 none, 1 square on): enough to read the top rows comfortably. */
const TILT = 0.5

function pack(screens: readonly GalleryScreen[], rows: number, columns: number) {
  const grid = new Uint8Array(rows * columns)
  const cx = columns / 2, cy = rows / 2
  const placed = new Map<string, { column: number; row: number; span: number }>()
  const unplaced: string[] = []
  for (const screen of screens) {
    const span = TIER_SPEC[screen.tier].cells
    let best: { column: number; row: number; score: number } | undefined
    // Alternate the preferred side so the mosaic fills both sides evenly.
    const lean = screen.index % 2 === 0 ? -1 : 1
    for (let row = 0; row + span <= rows; row++) {
      for (let column = 0; column + span <= columns; column++) {
        let free = true
        for (let r = row; r < row + span && free; r++) for (let c = column; c < column + span; c++) if (grid[r * columns + c]) { free = false; break }
        if (!free) continue
        const dx = (column + span / 2 - cx), dy = (row + span / 2 - cy)
        // Distance from the centre in metres-like units; a hair of lean breaks left/right ties.
        const score = Math.hypot(dx, dy) + (Math.sign(dx) === lean ? 0 : 1e-6) + Math.abs(dy) * 1e-9
        if (!best || score < best.score - 1e-12) best = { column, row, score }
      }
    }
    if (!best) { unplaced.push(screen.id); continue }
    for (let r = best.row; r < best.row + span; r++) for (let c = best.column; c < best.column + span; c++) grid[r * columns + c] = 1
    placed.set(screen.id, { column: best.column, row: best.row, span })
  }
  return { placed, unplaced }
}

export function wallOfWonders(config: GalleryConfig, screens: readonly GalleryScreen[]): WallLayout {
  const wall = config.wall
  const rows = wall.rows
  // Too narrow for the fleet: widen two columns at a time, keeping the giant centred.
  // A giant spans an even number of cells: keep the column count's parity so it sits dead centre.
  const lead = screens.find(s => s.tier === 'giant') ?? screens[0]
  const leadSpan = lead ? TIER_SPEC[lead.tier].cells : 1
  let columns = wall.columns + ((wall.columns - leadSpan) % 2 === 0 ? 0 : 1)
  let result = pack(screens, rows, columns)
  while (result.unplaced.length && columns + 2 <= WALL_LIMITS.columns[1] + 1) {
    columns += 2
    result = pack(screens, rows, columns)
  }
  const cw = wall.cell, ch = wall.cell / CELL_ASPECT, gap = wall.spacing
  const width = columns * cw + (columns - 1) * gap, height = rows * ch + (rows - 1) * gap
  const half = width / 2
  let radius: number | null = wall.curvature > 0 ? wall.distance / wall.curvature : null
  // Never bend the mosaic further than about 300 degrees round the viewer.
  if (radius !== null) radius = Math.max(radius, half / (0.85 * Math.PI))
  const overrides = new Map(config.overrides.map(o => [o.screen, o]))
  const poses: ScreenPose[] = []
  for (const screen of screens) {
    const block = result.placed.get(screen.id)
    if (!block) continue
    const override = overrides.get(screen.id)
    const blockWidth = block.span * cw + (block.span - 1) * gap, blockHeight = block.span * ch + (block.span - 1) * gap
    // The largest picture of the screen's own aspect inside its block, never cropped.
    const ratio = aspectRatio(screen.aspect)
    let w = blockWidth, h = blockWidth / ratio
    if (h > blockHeight) { h = blockHeight; w = h * ratio }
    const scale = override?.scale ?? 1
    w *= scale; h *= scale
    const [du, dv, dd] = override?.offset ?? [0, 0, 0]
    const u = (block.column + block.span / 2) * (cw + gap) - gap / 2 - half + du
    const y = wall.elevation + height - ((block.row + block.span / 2) * (ch + gap) - gap / 2) + dv
    let x: number, z: number, yaw: number
    if (radius === null) { x = u; z = wall.distance - dd; yaw = 0 }
    else {
      yaw = u / radius
      const r = radius - dd
      x = Math.sin(yaw) * r
      z = wall.distance - radius + Math.cos(yaw) * r
    }
    const reach = Math.hypot(x, z)
    const pitch = Math.atan2(y - EYE, Math.max(reach, 0.5)) * TILT
    poses.push({ id: screen.id, tier: screen.tier, position: [round(x), round(y), round(z)], yaw: round(yaw), pitch: round(pitch), width: round(w), height: round(h), block })
  }
  return {
    poses, unplaced: result.unplaced, columns, rows,
    radius: radius === null ? null : round(radius),
    sweep: round(radius === null ? 0 : (width / radius) * 180 / Math.PI),
    width: round(width), height: round(height), viewer: [0, 0, 0],
  }
}
