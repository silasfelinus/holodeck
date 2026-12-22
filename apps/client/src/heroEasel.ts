// What stands on the easel beside the theatre: the show's bill, and afterwards
// the morning paper. The words are set in type over the paintings.
import { fillWith } from './theatrePictures.ts'

type Ctx = CanvasRenderingContext2D
const DISPLAY = 'Georgia, "Times New Roman", serif'
const INK = '#241a14'

export function drawBill(c: Ctx, w: number, h: number, image: ImageBitmap) {
  fillWith(c, image, 0, 0, w, h)
  const shade = c.createLinearGradient(0, 0, 0, h * 0.4)
  shade.addColorStop(0, 'rgba(4,3,4,0.85)'); shade.addColorStop(1, 'rgba(4,3,4,0)')
  c.fillStyle = shade; c.fillRect(0, 0, w, h * 0.4)
  c.textAlign = 'center'; c.textBaseline = 'middle'
  c.fillStyle = '#ffecc8'; c.font = '26px sans-serif'; c.fillText('T R I A N G L E   H E R O', w / 2, 62, w - 60)
  c.fillStyle = '#f2c063'; c.font = `bold 76px ${DISPLAY}`; c.fillText('Nam Edition', w / 2, 126, w - 50)
  c.strokeStyle = '#f2c063'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8)
}

/** Kind words from a friend are not in any paper. */
export function masthead(stars: number, by: string): [string, string] {
  if (stars < 2) return ['Heard in the lobby', by]
  const [paper = '', where = ''] = by.split(', ')
  return [paper, where && where[0]!.toUpperCase() + where.slice(1)]
}

export function drawPaper(c: Ctx, w: number, h: number, image: ImageBitmap | null, stars: number, [quote, by]: readonly [string, string]) {
  const pad = 30, wide = w - pad * 2, [paper, where] = masthead(stars, by)
  c.fillStyle = '#e6dcc6'; c.fillRect(0, 0, w, h)
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK
  c.font = `bold 50px ${DISPLAY}`; c.fillText(paper, w / 2, 58, wide)
  c.fillRect(pad, 96, wide, 4); c.fillRect(pad, 105, wide, 1)
  let y = 128
  if (image) {
    fillWith(c, image, pad, y, wide, 360)
    c.strokeStyle = INK; c.lineWidth = 2; c.strokeRect(pad, y, wide, 360)
    y += 386
  } else y += 120
  c.font = `bold 38px ${DISPLAY}`
  const lines: string[] = []
  for (const word of quote.split(' ')) {
    const last = lines.at(-1)
    if (last !== undefined && c.measureText(last + ' ' + word).width <= wide) lines[lines.length - 1] = last + ' ' + word
    else lines.push(word)
  }
  for (const line of lines) { c.fillText(line, w / 2, y + 22, wide); y += 47 }
  if (where) { c.fillStyle = '#5c4636'; c.font = 'italic 25px ' + DISPLAY; c.fillText(where, w / 2, y + 28, wide) }
}
