// Draws one library tile on a canvas: a picture edge to edge with its name
// laid over the foot of it, the same on the tablet and on the wall.
import type { SurfaceRow, TileSource } from './mediaBrowser'
import type { LibrarySurface, Rect } from './librarySurface'

type Ctx = CanvasRenderingContext2D
export type TileLook = { corners?: boolean; text: number; radius: number; lit?: boolean; /** Under a line of an album. */ ground?: string }
const GLYPH: Record<SurfaceRow['kind'], string> = { folder: '', video: '▶', audio: '♪', image: '', model: '◆', comic: '', book: '' }
const FACE = 'system-ui, sans-serif'

export function fitText(ctx: Ctx, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text
  let low = 0, high = text.length
  while (low < high) { const mid = (low + high + 1) >> 1; if (ctx.measureText(text.slice(0, mid) + '…').width <= width) low = mid; else high = mid - 1 }
  return text.slice(0, low).trimEnd() + '…'
}
export function wrapText(ctx: Ctx, text: string, width: number, limit: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? line + ' ' + word : word
    if (line && ctx.measureText(next).width > width) { lines.push(line); line = word } else line = next
  }
  if (line) lines.push(line)
  if (lines.length > limit) lines.splice(limit - 1, lines.length, lines.slice(limit - 1).join(' '))
  return lines.map(row => fitText(ctx, row, width))
}
export function roundBox(ctx: Ctx, rect: Rect, radius: number) { ctx.beginPath(); ctx.roundRect(rect.x, rect.y, rect.width, rect.height, radius) }

/** Models are shown whole on a plain ground; everything else fills its tile. */
const whole = (row: SurfaceRow) => row.kind === 'model' || (row.kind === 'folder' && !!row.art && 'art' in row.art && row.art.art.source === 'model')

export function drawPicture(ctx: Ctx, picture: ImageBitmap, rect: Rect, contain: boolean) {
  const scale = (contain ? Math.min : Math.max)(rect.width / picture.width, rect.height / picture.height)
  const w = picture.width * scale, h = picture.height * scale
  // A tall picture in a wide tile keeps its upper part, where faces and titles are.
  ctx.drawImage(picture, rect.x + (rect.width - w) / 2, rect.y + (rect.height - h) / (contain ? 2 : 3), w, h)
}

export function drawTile(ctx: Ctx, row: SurfaceRow | undefined, picture: ImageBitmap | undefined, rect: Rect, look: TileLook) {
  const { text } = look
  ctx.save()
  roundBox(ctx, rect, look.radius); ctx.clip()
  if (!row) {
    // A placeholder the size of the tile to come.
    ctx.fillStyle = '#1d3346'; ctx.fillRect(rect.x, rect.y, rect.width, rect.height)
    ctx.fillStyle = '#2b475d'
    ctx.fillRect(rect.x + text, rect.y + rect.height - text * 2.6, rect.width * .6, text * .8)
    ctx.fillRect(rect.x + text, rect.y + rect.height - text * 1.4, rect.width * .35, text * .6)
    ctx.restore()
    return
  }
  const tint = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.width, rect.y + rect.height)
  if (whole(row) && picture) { tint.addColorStop(0, '#31475a'); tint.addColorStop(1, '#16222e') }
  else { tint.addColorStop(0, 'hsl(' + row.hue + ' 55% 34%)'); tint.addColorStop(1, 'hsl(' + ((row.hue + 40) % 360) + ' 55% 13%)') }
  ctx.fillStyle = tint; ctx.fillRect(rect.x, rect.y, rect.width, rect.height)
  if (picture) drawPicture(ctx, picture, rect, whole(row))
  ctx.textBaseline = 'alphabetic'
  const inner = rect.width - text * 1.2
  if (!picture) {
    ctx.textAlign = 'center'
    if (GLYPH[row.kind]) { ctx.fillStyle = '#ffffff38'; ctx.font = '400 ' + text * 3.4 + 'px ' + FACE; ctx.fillText(GLYPH[row.kind], rect.x + rect.width / 2, rect.y + rect.height * .4) }
    ctx.fillStyle = '#ffffff'; ctx.font = '700 ' + text * 1.25 + 'px ' + FACE
    const lines = wrapText(ctx, row.label, inner, Math.max(1, Math.floor(rect.height * .42 / (text * 1.5))))
    lines.forEach((line, i) => ctx.fillText(line, rect.x + rect.width / 2, rect.y + rect.height - text * 2.4 - (lines.length - 1 - i) * text * 1.5))
    if (row.detail) { ctx.fillStyle = '#ffffffc0'; ctx.font = '500 ' + text * .85 + 'px ' + FACE; ctx.fillText(fitText(ctx, row.detail, inner), rect.x + rect.width / 2, rect.y + rect.height - text * .85) }
  } else {
    // Large tiles have room for the second line; a poster already says most of it.
    const large = rect.width > text * 12
    const foot = text * (large && row.detail ? 3.6 : 2.4)
    const shade = ctx.createLinearGradient(0, rect.y + rect.height - foot * 1.5, 0, rect.y + rect.height)
    shade.addColorStop(0, '#00000000'); shade.addColorStop(.55, '#000000a0'); shade.addColorStop(1, '#000000d8')
    ctx.fillStyle = shade; ctx.fillRect(rect.x, rect.y + rect.height - foot * 1.5, rect.width, foot * 1.5)
    ctx.textAlign = 'left'
    ctx.fillStyle = '#ffffff'; ctx.font = '700 ' + text + 'px ' + FACE
    // A long name gets smaller before it gets cut.
    const size = Math.max(text * .78, Math.min(text, text * inner / Math.max(1, ctx.measureText(row.label).width)))
    ctx.font = '700 ' + size + 'px ' + FACE
    ctx.fillText(fitText(ctx, row.label, inner), rect.x + text * .6, rect.y + rect.height - text * (large && row.detail ? 1.75 : .7))
    if (large && row.detail) { ctx.fillStyle = '#ffffffc8'; ctx.font = '500 ' + text * .8 + 'px ' + FACE; ctx.fillText(fitText(ctx, row.detail, inner), rect.x + text * .6, rect.y + rect.height - text * .65) }
  }
  if (row.watched) {
    // Seen to the end: a tick above the name.
    const r = text * .75, x = rect.x + rect.width - r - text * .5, y = rect.y + rect.height - text * 3.2 - r
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = '#0c1b2ae0'; ctx.fill()
    ctx.beginPath(); ctx.moveTo(x - r * .45, y + r * .02); ctx.lineTo(x - r * .1, y + r * .38); ctx.lineTo(x + r * .48, y - r * .34)
    ctx.lineWidth = text * .18; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = '#65e6cf'; ctx.stroke()
  }
  if (row.resume && row.progress) {
    ctx.fillStyle = '#00000090'; ctx.fillRect(rect.x, rect.y + rect.height - text * .35, rect.width, text * .35)
    ctx.fillStyle = '#65e6cf'; ctx.fillRect(rect.x, rect.y + rect.height - text * .35, rect.width * row.progress, text * .35)
  }
  if (row.read) {
    ctx.font = '700 ' + text * .8 + 'px ' + FACE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    const badge = { x: rect.x + text * .4, y: rect.y + text * .4, width: ctx.measureText('✓ Read').width + text * .9, height: text * 1.4 }
    roundBox(ctx, badge, text * .7); ctx.fillStyle = '#0b0a14e0'; ctx.fill()
    ctx.fillStyle = '#8ff0dc'; ctx.fillText('✓ Read', badge.x + badge.width / 2, badge.y + badge.height / 2 + 1)
  }
  ctx.restore()
  if (look.lit) { roundBox(ctx, { x: rect.x + 2, y: rect.y + 2, width: rect.width - 4, height: rect.height - 4 }, look.radius); ctx.lineWidth = text * .25; ctx.strokeStyle = '#ffd98a'; ctx.stroke() }
}

/** A bookmark ribbon, filled when the title is on the Plex Watchlist. */
export function drawRibbon(ctx: Ctx, x: number, y: number, tall: number, filled: boolean, colour: string) {
  const w = tall * .32, h = tall / 2
  ctx.beginPath(); ctx.moveTo(x - w, y - h); ctx.lineTo(x + w, y - h); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h * .45); ctx.lineTo(x - w, y + h); ctx.closePath()
  ctx.lineWidth = tall * .12; ctx.lineJoin = 'round'; ctx.strokeStyle = ctx.fillStyle = colour; ctx.stroke()
  if (filled) ctx.fill()
}

/** A line of an album: its number, small cover, name and length. */
export function drawTrack(ctx: Ctx, row: SurfaceRow | undefined, picture: ImageBitmap | undefined, rect: Rect, look: TileLook) {
  const { text } = look
  roundBox(ctx, rect, look.radius); ctx.fillStyle = look.lit ? '#2f6478' : look.ground ?? '#1c3547'; ctx.fill()
  if (!row) return
  const middle = rect.y + rect.height / 2
  ctx.textBaseline = 'middle'
  let x = rect.x + text * .7
  if (picture) {
    const side = rect.height - text * .5
    ctx.save(); roundBox(ctx, { x, y: rect.y + text * .25, width: side, height: side }, 6); ctx.clip()
    drawPicture(ctx, picture, { x, y: rect.y + text * .25, width: side, height: side }, false); ctx.restore()
    x += side + text * .6
  }
  ctx.textAlign = 'left'; ctx.fillStyle = '#9fc3d8'; ctx.font = '600 ' + text * .9 + 'px ' + FACE
  if (row.number) { ctx.fillText(String(row.number), x, middle); x += text * 2.2 }
  // The star and the plus stand at the end of the row where they can be pressed.
  const end = rect.x + rect.width - (look.corners ? (row.favorite || row.remove ? 50 : 0) + (row.queue ? 48 : 0) : 0) - text * .7
  const detail = row.detail ? fitText(ctx, row.detail, rect.width * .3) : ''
  const right = detail ? ctx.measureText(detail).width + text : 0
  if (detail) { ctx.textAlign = 'right'; ctx.fillText(detail, end, middle); ctx.textAlign = 'left' }
  ctx.fillStyle = '#ffffff'; ctx.font = '700 ' + text * 1.1 + 'px ' + FACE
  ctx.fillText(fitText(ctx, row.label, end - right - x), x, middle)
}

export const drawerOf = (layout: TileSource['layout']) => layout === 'tracks' ? drawTrack : drawTile

/** The strip for jumping through a long list: letters where it has them, and the marker. */
export function drawStrip(ctx: Ctx, surface: LibrarySurface, size: number, marker = true) {
  const strip = surface.strip
  if (!strip) return
  ctx.fillStyle = '#ffffff14'; roundBox(ctx, { x: strip.x + strip.width * .2, y: strip.y + 4, width: strip.width * .6, height: strip.height - 8 }, strip.width * .3); ctx.fill()
  const thumb = surface.thumb
  if (marker && thumb) { ctx.fillStyle = '#65e6cf'; roundBox(ctx, { x: thumb.x + thumb.width * .28, y: thumb.y + 4, width: thumb.width * .44, height: thumb.height - 8 }, thumb.width * .22); ctx.fill() }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffffd0'; ctx.font = '700 ' + size + 'px ' + FACE
  for (const { label, y } of surface.letters(size * 1.35)) ctx.fillText(label, strip.x + strip.width / 2, y)
}
