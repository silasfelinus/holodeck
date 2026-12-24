// The tablet's Powers tab (Conductor holodeck/t-152; the owner on 2026-12-23: "We
// need superpowers, with pictures on a dedicated tab on the tablet. Primary tab"):
// a picture for each power, in rows by what uses it. The layout, the drawing and
// the hit test share one table here. Nothing in it touches the city or the page.
import type { Move } from '../../../packages/superfamous/moves.ts'
import type { Act, Slot } from '../../../packages/superfamous/slots.ts'

export type PowerId = Exclude<Move, 'blink'> | Act
/** One power as the tab shows it. `hidden` is one still to be found. */
export type PowerCard = { id: PowerId; name: string; color: string; slot: Slot; picked: boolean; hidden: boolean }
export type PowersView = {
  cards: readonly PowerCard[]
  /** What uses each slot: a hand's button in the headset, keys on the page. */
  slots: Readonly<Record<Slot, { name: string; by: string }>>
  /** How the power chosen last is used. */
  how: string
  /** Whether powers work where the visitor is now. */
  works: boolean
}
export type PowersControls = { view(): PowersView; choose(id: PowerId): void; go(): void }
/** A picture that can be drawn, or null while there is none. */
export type PowerPicture = (id: PowerId) => CanvasImageSource & { width: number; height: number } | null
export type Rect = { x: number; y: number; width: number; height: number }

/** Two rows on the 768 x 512 face, under the tabs: ways to move, then everything a trigger does. */
export const POWER_ROWS: readonly { slots: readonly Slot[]; label: number; top: number }[] = [
  { slots: ['mobility'], label: 172, top: 180 },
  { slots: ['attack', 'utility', 'big'], label: 326, top: 334 },
]
const LEFT = 32, WIDE = 704, HIGH = 124, GAP = 6, APART = 16
export const POWERS_GO: Rect = { x: 520, y: 466, width: 216, height: 40 }

/** Where each picture is, and where each slot's name starts. */
export function powerLayout(cards: readonly PowerCard[]): { cards: { card: PowerCard; rect: Rect }[]; labels: { slot: Slot; x: number; y: number; width: number }[] } {
  const out: ReturnType<typeof powerLayout> = { cards: [], labels: [] }
  for (const { slots, label, top } of POWER_ROWS) {
    const groups = slots.map(slot => cards.filter(card => card.slot === slot)), count = groups.reduce((n, group) => n + group.length, 0)
    if (!count) continue
    const width = (WIDE - (slots.length - 1) * APART - (count - slots.length) * GAP) / count
    let x = LEFT
    groups.forEach((group, i) => {
      out.labels.push({ slot: slots[i]!, x, y: label, width: group.length * (width + GAP) - GAP })
      for (const card of group) { out.cards.push({ card, rect: { x, y: top, width, height: HIGH } }); x += width + GAP }
      x += APART - GAP
    })
  }
  return out
}
const within = ({ x, y, width, height }: Rect, px: number, py: number) => px >= x && px < x + width && py >= y && py < y + height
/** What a press at this pixel means: a power, the way to where they work, or nothing. */
export function powerAt(view: PowersView, x: number, y: number): PowerId | 'go' | null {
  if (!view.works && within(POWERS_GO, x, y)) return 'go'
  const on = powerLayout(view.cards).cards.find(({ rect }) => within(rect, x, y))?.card
  return on && !on.hidden ? on.id : null
}
/** Everything there is to press, for a highlight a thumbstick moves. */
export const powersSpots = (view: PowersView) => [...powerLayout(view.cards).cards.filter(({ card }) => !card.hidden).map(({ card, rect }) => ({ ...rect, key: card.id as string })), ...(view.works ? [] : [{ ...POWERS_GO, key: 'go' }])]
/** Changes whenever the tab has to be drawn again. */
export const powersSignature = (view: PowersView | undefined, pictures: number) => view ? [view.works, view.how, pictures, ...view.cards.map(card => card.id + Number(card.picked) + Number(card.hidden))].join('|') : ''

const NAMES = 'Impact, "Arial Narrow Bold", sans-serif', BODY = 'sans-serif'
export function drawPowers(c: CanvasRenderingContext2D, view: PowersView, picture: PowerPicture) {
  c.save()
  const { cards, labels } = powerLayout(view.cards)
  c.textBaseline = 'alphabetic'
  for (const { slot, x, y, width } of labels) {
    const { name, by } = view.slots[slot]
    c.textAlign = 'left'
    c.font = 'bold 18px ' + BODY; c.fillStyle = '#ffffff'
    const long = c.measureText(name).width
    c.fillText(name, x, y, width)
    c.font = '17px ' + BODY; c.fillStyle = '#a6c5d8'
    c.fillText(by, x + long + 9, y, Math.max(10, width - long - 9))
  }
  for (const { card, rect: { x, y, width, height } } of cards) {
    const art = card.hidden ? null : picture(card.id)
    c.save()
    c.beginPath(); c.rect(x, y, width, height); c.clip()
    if (art) {
      // The middle of the picture, as large as the tile lets it be, from close to its top: heads are up there, and the name covers the foot.
      const scale = Math.max(width / art.width, height / art.height), w = width / scale, h = height / scale
      c.drawImage(art, (art.width - w) / 2, (art.height - h) * 0.1, w, h, x, y, width, height)
    } else {
      const shade = c.createLinearGradient(x, y, x, y + height)
      shade.addColorStop(0, card.hidden ? '#3a4454' : card.color); shade.addColorStop(1, '#170f24')
      c.fillStyle = shade; c.fillRect(x, y, width, height)
    }
    c.fillStyle = 'rgba(12, 8, 18, 0.82)'; c.fillRect(x, y + height - 25, width, 25)
    c.textAlign = 'center'; c.fillStyle = card.picked ? '#65e6cf' : '#ffffff'; c.font = '18px ' + NAMES
    c.fillText(card.hidden ? '???' : card.name, x + width / 2, y + height - 6, width - (card.picked ? 16 : 8))
    c.restore()
    if (!card.picked) continue
    c.strokeStyle = '#65e6cf'; c.lineWidth = 5; c.strokeRect(x + 1, y + 1, width - 2, height - 2)
    c.fillStyle = '#65e6cf'; c.beginPath(); c.arc(x + width - 15, y + 15, 12, 0, Math.PI * 2); c.fill()
    c.strokeStyle = '#102438'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(x + width - 21, y + 15); c.lineTo(x + width - 16, y + 20); c.lineTo(x + width - 9, y + 10); c.stroke()
  }
  c.textAlign = 'left'
  if (view.works) { c.fillStyle = '#ffffff'; c.font = '20px ' + BODY; c.fillText(view.how, LEFT, 493, WIDE) }
  else {
    c.fillStyle = '#ffd287'; c.font = '20px ' + BODY; c.fillText('Powers work in Slime City. Your choice waits there.', LEFT, 493, POWERS_GO.x - LEFT - 14)
    c.fillStyle = '#23796f'; c.fillRect(POWERS_GO.x, POWERS_GO.y, POWERS_GO.width, POWERS_GO.height)
    c.fillStyle = '#ffffff'; c.font = 'bold 22px ' + BODY; c.textAlign = 'center'; c.fillText('Go there ▸', POWERS_GO.x + POWERS_GO.width / 2, 494, POWERS_GO.width - 16)
  }
  c.restore()
}
