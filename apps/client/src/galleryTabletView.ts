// Draws the gallery tablet's pages (galleryTablet.ts) on the tablet's whole
// 768 x 512 face. Only drawing: no state, no presses.
import type { GalleryTabletView } from './galleryTablet.ts'

/** The Gallery button in the tablet's header, there on every other page while the visitor is in the gallery. */
export const GALLERY_HEADER = { x: 32, y: 18, width: 210, height: 54 } as const
/** From the gallery's pages to the rest of the tablet. */
export const GALLERY_EXIT = { x: 532, y: 18, width: 204, height: 54 } as const

export function drawGalleryTablet(context: CanvasRenderingContext2D, view: GalleryTabletView) {
  const alignment = context.textAlign, baseline = context.textBaseline
  for (const b of view.buttons) {
    context.fillStyle = b.disabled ? '#1c2f3d' : b.active ? '#23796f' : '#28566a'
    context.fillRect(b.x, b.y, b.width, b.height)
    context.fillStyle = b.disabled ? '#7d93a1' : '#ffffff'
    context.font = 'bold ' + (b.size ?? 25) + 'px sans-serif'
    context.textBaseline = 'middle'
    const middle = b.y + b.height / 2 + 1
    if (b.align === 'center') {
      context.textAlign = 'center'
      context.fillText(b.label, b.x + b.width / 2, middle, b.width - 12)
    } else {
      context.textAlign = 'left'
      context.fillText(b.label, b.x + 14, middle, b.width - 24)
    }
    context.textAlign = 'left'; context.textBaseline = 'alphabetic'
  }
  for (const t of view.texts) {
    context.fillStyle = t.tone === 'quiet' ? '#a6c5d8' : t.tone === 'notice' ? '#ffd287' : '#ffffff'
    context.font = (t.bold ? 'bold ' : '') + t.size + 'px sans-serif'
    context.fillText(t.text, t.x, t.y, t.width)
  }
  context.textAlign = alignment; context.textBaseline = baseline
}
