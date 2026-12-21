// Draws the gallery tablet's pages (galleryTablet.ts) under the tablet's own
// header and tabs, on its 768 x 512 face. Only drawing: no state, no presses.
import { GALLERY_MAP } from './galleryTablet.ts'
import type { GalleryTabletView } from './galleryTablet.ts'
import type { GalleryTier } from '../../../packages/gallery-core/screens.ts'

/** The Gallery button in the tablet's header, there on every page while the visitor is in the gallery. */
export const GALLERY_HEADER = { x: 32, y: 18, width: 210, height: 54 } as const
const TIER_COLOUR: Record<GalleryTier, string> = { giant: '#a83d68', midsize: '#2c7d7b', small: '#8a7020', auxiliary: '#5f449c' }

export function drawGalleryTablet(context: CanvasRenderingContext2D, view: GalleryTabletView) {
  const alignment = context.textAlign, baseline = context.textBaseline
  if (view.page === 'map') {
    context.fillStyle = '#0a1a29'
    context.fillRect(GALLERY_MAP.x, GALLERY_MAP.y - 4, GALLERY_MAP.width, GALLERY_MAP.height + 8)
    for (const s of view.map) {
      context.fillStyle = s.active ? '#ffd23f' : TIER_COLOUR[s.tier]
      context.fillRect(s.x, s.y, s.width, s.height)
      // A screen with a program of its own carries a mark.
      if (s.own) { context.fillStyle = s.active ? '#102438' : '#ffffff'; const d = Math.max(3, Math.min(8, s.height / 3)); context.fillRect(s.x + 2, s.y + 2, d, d) }
    }
    if (!view.map.length) { context.fillStyle = '#a6c5d8'; context.font = '24px sans-serif'; context.fillText('No screens: add some under Layout and screens', 52, 340, 664) }
  }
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
      context.fillText(b.label, b.x + 14, middle, b.detail ? b.width * 0.52 : b.width - 24)
      if (b.detail) {
        context.fillStyle = b.disabled ? '#7d93a1' : '#c4dcea'
        context.font = '19px sans-serif'
        context.textAlign = 'right'
        context.fillText(b.detail, b.x + b.width - 14, middle, b.width * 0.42)
      }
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
