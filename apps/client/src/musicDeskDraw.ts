// Draws the face of a world's own music player (musicDesk.ts) in that world's colors.
import { COVER, FACE, lettersOn, PAGE_BAR, pageOf, SHELF_TITLE, SHELF_VIEW, TIMELINE, TIMES, WORDS } from './musicDesk.ts'
import type { DeskKey, DeskSpot, MusicDesk, Rect } from './musicDesk.ts'
import { drawPicture, drawTile, drawTrack, fitText, roundBox, wrapText } from './libraryTileDraw.ts'
import { timeLabel } from './mediaTransport.ts'
import type { SurfaceRow } from './mediaBrowser.ts'

type Ctx = CanvasRenderingContext2D
/** A world's colors and letters for the face. */
export type DeskLook = {
  /** Behind everything, from top to foot. Let some of the world through with an alpha, and set `clear`. */
  ground: readonly [string, string]; clear?: boolean
  /** Round the edge. */
  rim: string; corner: number
  title: string; text: string; soft: string
  /** Keys: at rest, that do nothing now, and switched on; `mark` is what stands on them. */
  key: string; off: string; lit: string; mark: string; litMark: string
  /** How far the track is, and the volume. */
  bar: string; barBack: string
  font: string; titleFont: string
}
export type DeskPictures = { get(row: SurfaceRow, width: number): ImageBitmap | undefined }

const middle = ({ x, y, width, height }: Rect) => [x + width / 2, y + height / 2] as const
function star(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, far = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far) }
  ctx.closePath()
}
function arrow(ctx: Ctx, x: number, y: number, r: number, way: 1 | -1) { ctx.beginPath(); ctx.moveTo(x - r * 0.5 * way, y - r * 0.62); ctx.lineTo(x + r * 0.62 * way, y); ctx.lineTo(x - r * 0.5 * way, y + r * 0.62); ctx.closePath(); ctx.fill() }

/** The signs are drawn, not written: a headset turns some of them into pictures of its own. */
export function drawSign(ctx: Ctx, key: DeskKey, x: number, y: number, r: number, { running, repeat, lit }: { running: boolean; repeat: 'off' | 'track' | 'queue'; lit?: boolean }) {
  ctx.lineWidth = r * 0.2; ctx.lineCap = ctx.lineJoin = 'round'
  if (key === 'toggle') { if (running) { ctx.fillRect(x - r * 0.52, y - r * 0.62, r * 0.36, r * 1.24); ctx.fillRect(x + r * 0.16, y - r * 0.62, r * 0.36, r * 1.24) } else arrow(ctx, x, y, r * 1.15, 1) }
  else if (key === 'next' || key === 'previous') { const way = key === 'next' ? 1 : -1; arrow(ctx, x - r * 0.12 * way, y, r, way); ctx.fillRect(x + r * 0.56 * way - r * 0.1, y - r * 0.62, r * 0.2, r * 1.24) }
  else if (key === 'stop') ctx.fillRect(x - r * 0.55, y - r * 0.55, r * 1.1, r * 1.1)
  else if (key === 'quieter' || key === 'louder') { ctx.fillRect(x - r * 0.55, y - r * 0.1, r * 1.1, r * 0.2); if (key === 'louder') ctx.fillRect(x - r * 0.1, y - r * 0.55, r * 0.2, r * 1.1) }
  else if (key === 'favorite') { star(ctx, x, y + r * 0.05, r * 0.85); if (lit) ctx.fill(); else ctx.stroke() }
  else if (key === 'back' || key === 'page-back' || key === 'page-on') { const way = key === 'page-on' ? 1 : -1; ctx.beginPath(); ctx.moveTo(x - r * 0.25 * way, y - r * 0.55); ctx.lineTo(x + r * 0.3 * way, y); ctx.lineTo(x - r * 0.25 * way, y + r * 0.55); ctx.stroke() }
  else if (key === 'shuffle') for (const side of [1, -1]) {
    ctx.beginPath(); ctx.moveTo(x - r * 0.75, y + r * 0.42 * side); ctx.lineTo(x - r * 0.35, y + r * 0.42 * side); ctx.lineTo(x + r * 0.25, y - r * 0.42 * side); ctx.lineTo(x + r * 0.5, y - r * 0.42 * side); ctx.stroke()
    arrow(ctx, x + r * 0.62, y - r * 0.42 * side, r * 0.42, 1)
  } else if (key === 'repeat') {
    ctx.beginPath(); ctx.arc(x, y, r * 0.62, -0.5, Math.PI * 1.55); ctx.stroke()
    arrow(ctx, x + r * 0.12, y - r * 0.64, r * 0.42, 1)
    if (repeat === 'track') { ctx.font = '800 ' + r * 0.75 + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('1', x, y + r * 0.06) }
  }
}

const SIGNED: ReadonlySet<string> = new Set(['toggle', 'next', 'previous', 'stop', 'quieter', 'louder', 'favorite', 'back', 'page-back', 'page-on', 'shuffle', 'repeat'])
function drawKey(ctx: Ctx, spot: DeskSpot, look: DeskLook, signs: Parameters<typeof drawSign>[5]) {
  const lit = spot.on && spot.lit, main = spot.key === 'toggle' && spot.on
  roundBox(ctx, spot, Math.min(spot.height / 2, 28))
  ctx.fillStyle = !spot.on ? look.off : main ? look.lit : look.key; ctx.fill()
  ctx.globalAlpha = spot.on ? 1 : 0.35
  ctx.fillStyle = ctx.strokeStyle = main ? look.litMark : lit ? look.lit : look.mark
  // Switched on is said twice, by the color and by a bar under the sign.
  if (lit) { roundBox(ctx, { x: spot.x + spot.width / 2 - 20, y: spot.y + spot.height - 16, width: 40, height: 6 }, 3); ctx.fill() }
  const [x, y] = middle(spot)
  if (SIGNED.has(spot.key)) drawSign(ctx, spot.key, x, y, Math.min(spot.height * 0.34, 34), { ...signs, lit: spot.lit })
  else if (spot.key === 'together') {
    // In two lines where it is narrow.
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 27px ' + look.font
    const lines = wrapText(ctx, spot.label!, spot.width - 16, 2), up = lit ? 5 : 0
    lines.forEach((line, i) => ctx.fillText(line, x, y + 1 - up + (i - (lines.length - 1) / 2) * 31))
  } else if (spot.label) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; 
    const size = spot.key === 'shuffle-all' ? 38 : 29, room = spot.width - 16
    ctx.font = '700 ' + size + 'px ' + look.font
    // A long word gets smaller before it gets cut.
    const fits = Math.max(size * 0.75, Math.min(size, size * room / Math.max(1, ctx.measureText(spot.label).width)))
    ctx.font = '700 ' + fits + 'px ' + look.font; ctx.fillText(fitText(ctx, spot.label, room + 1), x, y + 1) }
  ctx.globalAlpha = 1
}

/** Draw all of it but the passing time. True while a picture is still on its way. */
export function drawDesk(ctx: Ctx, desk: MusicDesk, look: DeskLook, pictures: DeskPictures): boolean {
  const { width, height } = FACE, now = desk.now(), signs = { running: now.running, repeat: now.repeat }, spots = desk.spots()
  let waiting = false
  const picture = (row: SurfaceRow | undefined, wide: number) => { const found = row && pictures.get(row, wide); if (row && !found && (row.art || row.picture)) waiting = true; return found }
  ctx.clearRect(0, 0, width, height)
  const back = ctx.createLinearGradient(0, 0, 0, height)
  back.addColorStop(0, look.ground[0]); back.addColorStop(1, look.ground[1])
  roundBox(ctx, { x: 3, y: 3, width: width - 6, height: height - 6 }, look.corner); ctx.fillStyle = back; ctx.fill()
  ctx.lineWidth = 6; ctx.strokeStyle = look.rim; ctx.stroke()
  ctx.textBaseline = 'middle'
  const quiet = !now.available ? now.unavailable ?? 'Join a private room to play music' : !now.music && !now.playing ? 'There is no music library here' : ''
  if (desk.view) {
    const source = desk.source()!, empty = desk.empty()
    ctx.textAlign = 'left'; ctx.fillStyle = look.title; ctx.font = '800 42px ' + look.titleFont
    ctx.fillText(fitText(ctx, desk.heading(), SHELF_TITLE.width), SHELF_TITLE.x, SHELF_TITLE.y + SHELF_TITLE.height / 2)
    for (const { rect, row } of desk.tiles()) (source.layout === 'tracks' ? drawTrack : drawTile)(ctx, row, picture(row, source.layout === 'tracks' ? 96 : 320), rect, { text: source.layout === 'tracks' ? 30 : 24, radius: 16, ground: look.key })
    if (empty) {
      ctx.fillStyle = look.text; ctx.font = '600 34px ' + look.font; ctx.textAlign = 'center'
      wrapText(ctx, empty, SHELF_VIEW.width - 80, 5).forEach((line, i) => ctx.fillText(line, width / 2, SHELF_VIEW.y + 180 + i * 48))
    }
    const { pages } = pageOf(source.layout, source.total)
    if (pages > 1) {
      const { x, y, width: wide, height: high } = PAGE_BAR, thumb = Math.max(44, wide / pages), at = x + (wide - thumb) * desk.page / (pages - 1)
      roundBox(ctx, PAGE_BAR, high / 2); ctx.fillStyle = look.barBack; ctx.fill()
      roundBox(ctx, { x: at, y: y + 6, width: thumb, height: high - 12 }, high / 2 - 6); ctx.fillStyle = look.bar; ctx.globalAlpha = 0.45; ctx.fill(); ctx.globalAlpha = 1
      ctx.fillStyle = look.title; ctx.textAlign = 'center'; ctx.font = '700 26px ' + look.font
      const letters = lettersOn(source)
      if (letters.length) for (const { label, x: place } of letters) ctx.fillText(label, place, y + high / 2 + 1)
      else ctx.fillText('Page ' + (desk.page + 1) + ' of ' + pages, x + wide / 2, y + high / 2 + 1)
    }
  } else {
    const cover = desk.cover(), art = picture(cover, 512)
    ctx.save(); roundBox(ctx, COVER, 22); ctx.clip()
    if (art) drawPicture(ctx, art, COVER, false)
    else {
      const tint = ctx.createLinearGradient(COVER.x, COVER.y, COVER.x + COVER.width, COVER.y + COVER.height)
      tint.addColorStop(0, cover ? 'hsl(' + cover.hue + ' 55% 34%)' : look.key); tint.addColorStop(1, cover ? 'hsl(' + ((cover.hue + 40) % 360) + ' 55% 13%)' : look.off)
      ctx.fillStyle = tint; ctx.fillRect(COVER.x, COVER.y, COVER.width, COVER.height)
      ctx.fillStyle = look.soft; ctx.textAlign = 'center'; ctx.font = '400 170px ' + look.font; ctx.fillText('♪', ...middle(COVER))
    }
    ctx.restore()
    ctx.textAlign = 'left'
    ctx.fillStyle = look.title; ctx.font = '800 54px ' + look.titleFont
    const said = desk.say(), lines = wrapText(ctx, quiet || (now.playing ? now.title : 'Pick some music'), WORDS.width, 2)
    lines.forEach((line, i) => ctx.fillText(line, WORDS.x, WORDS.y + 34 + i * 62))
    ctx.font = '500 32px ' + look.font; ctx.fillStyle = look.text
    const under = WORDS.y + 34 + lines.length * 62
    const small = now.playing ? wrapText(ctx, now.detail, WORDS.width, said ? 1 : 2) : []
    small.forEach((line, i) => ctx.fillText(line, WORDS.x, under + i * 42))
    if (said) {
      const from = under + small.length * 42, room = Math.max(1, Math.floor((WORDS.y + WORDS.height + 6 - from) / 42) + 1)
      ctx.fillStyle = look.soft; wrapText(ctx, now.loading ? 'One moment…' : said, WORDS.width, room).forEach((line, i) => ctx.fillText(line, WORDS.x, from + i * 42))
    }
    if (now.playing) {
      const { x, y, width: wide, height: high } = TIMELINE
      roundBox(ctx, { x, y: y + high / 2 - 9, width: wide, height: 18 }, 9); ctx.fillStyle = look.barBack; ctx.fill()
    }
  }
  for (const spot of spots) {
    if (spot.key.startsWith('tile-') || spot.key === 'seek' || spot.key === 'page-bar') continue
    if (spot.key !== 'volume') { drawKey(ctx, spot, look, signs); continue }
    // Ten bars that grow, as on an old amplifier.
    const bars = 10, wide = spot.width / bars
    for (let i = 0; i < bars; i++) {
      const tall = spot.height * (0.24 + 0.6 * (i + 1) / bars)
      roundBox(ctx, { x: spot.x + i * wide + 5, y: spot.y + spot.height - 8 - tall, width: wide - 10, height: tall }, 6)
      ctx.fillStyle = now.volume * bars > i + 0.25 ? look.bar : look.barBack; ctx.fill()
    }
  }
  return waiting
}

/** The passing time, on its own small picture. */
export function drawTimes(ctx: Ctx, position: number, duration: number, look: DeskLook) {
  ctx.clearRect(0, 0, TIMES.width, TIMES.height)
  ctx.textBaseline = 'middle'; ctx.fillStyle = look.text; ctx.font = '600 28px ' + look.font
  ctx.textAlign = 'left'; ctx.fillText(timeLabel(position), 2, TIMES.height / 2)
  if (duration > 0) { ctx.textAlign = 'right'; ctx.fillText('−' + timeLabel(duration - position), TIMES.width - 2, TIMES.height / 2) }
}

/** The round cover on a body: a record with the cover for its label, or the cover alone. */
export function drawDisc(ctx: Ctx, size: number, picture: ImageBitmap | undefined, hue: number | undefined, record: boolean, look: DeskLook) {
  const r = size / 2, label = record ? r * 0.52 : r
  ctx.clearRect(0, 0, size, size)
  if (record) {
    ctx.beginPath(); ctx.arc(r, r, r - 1, 0, Math.PI * 2); ctx.fillStyle = '#0d0b10'; ctx.fill()
    ctx.lineWidth = 1
    for (let ring = label + 5; ring < r - 4; ring += 5) { ctx.beginPath(); ctx.arc(r, r, ring, 0, Math.PI * 2); ctx.strokeStyle = ring % 3 < 1.5 ? '#2a2530' : '#1b1820'; ctx.stroke() }
    // Two gleams, so that one can see it turn.
    for (const turn of [0.4, 0.4 + Math.PI]) { ctx.beginPath(); ctx.moveTo(r, r); ctx.arc(r, r, r - 3, turn, turn + 0.35); ctx.closePath(); ctx.fillStyle = '#ffffff14'; ctx.fill() }
  }
  ctx.save(); ctx.beginPath(); ctx.arc(r, r, label, 0, Math.PI * 2); ctx.clip()
  if (picture) drawPicture(ctx, picture, { x: r - label, y: r - label, width: label * 2, height: label * 2 }, false)
  else { ctx.fillStyle = hue === undefined ? look.key : 'hsl(' + hue + ' 55% 34%)'; ctx.fillRect(0, 0, size, size); ctx.fillStyle = look.soft; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '400 ' + label + 'px ' + look.font; ctx.fillText('♪', r, r) }
  ctx.restore()
  if (record) { ctx.beginPath(); ctx.arc(r, r, r * 0.045, 0, Math.PI * 2); ctx.fillStyle = '#e9dcc0'; ctx.fill() }
}
