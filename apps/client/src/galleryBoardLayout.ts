// The Infinite Gallery's control board: a lectern at the viewing spot that a
// controller ray or a desktop click works, so the wall can be run in the
// headset before the gallery tablet (roadmap Phase 4). Pure layout and hit
// testing in board pixels; galleryRoom.ts draws it.
import { GALLERY_TIERS } from '../../../packages/gallery-core/screens.ts'
import type { GalleryConfig, GalleryLayout, GalleryTier } from '../../../packages/gallery-core/screens.ts'

export const BOARD = { width: 1024, height: 640, metres: [1.5, 0.9375] as [number, number] }
/** Screen counts per tier for the fleet buttons (owner's stress steps: 16, 36, 64, 100). */
export const FLEET_PRESETS: { label: string; counts: Record<GalleryTier, number> }[] = [
  { label: '16', counts: { giant: 1, midsize: 3, small: 12, auxiliary: 0 } },
  { label: '36', counts: { giant: 1, midsize: 3, small: 12, auxiliary: 20 } },
  { label: '64', counts: { giant: 1, midsize: 4, small: 24, auxiliary: 35 } },
  { label: '100', counts: { giant: 1, midsize: 4, small: 32, auxiliary: 63 } },
]
/** Which preset a wall is, -1 for counts of its own. */
export function fleetPreset(config: Pick<GalleryConfig, 'tiers'>) { return FLEET_PRESETS.findIndex(p => GALLERY_TIERS.every(t => p.counts[t] === config.tiers[t].count)) }
export type BoardAction =
  | `fleet-${number}` | 'pause' | 'next' | 'reshuffle' | 'sound' | 'curve-less' | 'curve-more' | 'nearer' | 'farther'
  | 'saved-prev' | 'saved-next' | 'saved-load' | 'leave'
  | 'layout' | 'environment' | 'floor' | 'effects' | 'arrangement' | 'smaller' | 'larger' | 'looser' | 'denser' | 'flight' | 'spot' | 'room' | 'up' | 'new-museum'
export type BoardButton = { action: BoardAction; x: number; y: number; width: number; height: number }
const row = (y: number, h: number, cells: { action: BoardAction; w: number }[]) => {
  let x = 24
  return cells.map(c => { const b = { action: c.action, x, y, width: c.w, height: h }; x += c.w + 12; return b })
}
/** Buttons that are the same in every layout. */
const SHARED: BoardButton[] = [
  ...row(92, 72, FLEET_PRESETS.map((_, i) => ({ action: ('fleet-' + i) as BoardAction, w: 140 }))),
  ...row(92, 72, [{ action: 'sound', w: 380 }]).map(b => ({ ...b, x: 24 + 4 * 152 })),
  ...row(184, 72, [{ action: 'pause', w: 230 }, { action: 'next', w: 230 }, { action: 'reshuffle', w: 230 }, { action: 'leave', w: 266 }]),
  ...row(276, 64, [{ action: 'saved-prev', w: 72 }, { action: 'saved-load', w: 268 }, { action: 'saved-next', w: 72 }]).map(b => ({ ...b, x: b.x + 4 * 128 })),
  ...row(352, 64, [{ action: 'layout', w: 390 }, { action: 'environment', w: 390 }, { action: 'floor', w: 172 }]),
]
/** The same board for every layout, with each layout's own shape controls. */
export const BOARD_BUTTONS: Record<GalleryLayout, BoardButton[]> = {
  'wall-of-wonders': [...SHARED,
    ...row(276, 64, [{ action: 'curve-less', w: 116 }, { action: 'curve-more', w: 116 }, { action: 'nearer', w: 116 }, { action: 'farther', w: 116 }]),
    ...row(428, 64, [{ action: 'effects', w: 482 }]),
  ],
  'infinite-museum': [...SHARED,
    ...row(276, 64, [{ action: 'room', w: 244 }, { action: 'up', w: 244 }]),
    ...row(428, 64, [{ action: 'smaller', w: 116 }, { action: 'larger', w: 116 }, { action: 'new-museum', w: 372 }, { action: 'effects', w: 336 }]),
  ],
  'floating-dreamscape': [...SHARED,
    ...row(276, 64, [{ action: 'arrangement', w: 244 }, { action: 'nearer', w: 116 }, { action: 'farther', w: 116 }]),
    ...row(428, 64, [{ action: 'smaller', w: 116 }, { action: 'larger', w: 116 }, { action: 'looser', w: 116 }, { action: 'denser', w: 116 }]),
    ...row(428, 64, [{ action: 'flight', w: 146 }, { action: 'spot', w: 146 }, { action: 'effects', w: 146 }]).map(b => ({ ...b, x: b.x + 4 * 128 })),
  ],
}
export function boardActionAt(layout: GalleryLayout, x: number, y: number): BoardAction | null {
  for (const b of BOARD_BUTTONS[layout]) if (x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height) return b.action
  return null
}
/** Sound cycles: everything muted, then each group in turn has the focus. */
export function nextSoundFocus(groups: readonly { id: string; muted: boolean }[]): string | null {
  const playing = groups.findIndex(g => !g.muted)
  const next = playing + 1
  return next < groups.length ? groups[next]!.id : null
}
export { GALLERY_TIERS }
