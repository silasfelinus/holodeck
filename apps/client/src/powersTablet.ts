// The tablet's Powers tab (Conductor holodeck/t-152; the owner on 2026-12-23: "We
// need superpowers, with pictures on a dedicated tab on the tablet. Primary tab"):
// a picture for each power, on the tab for the input that uses it. The layout, the drawing and
// the hit test share one table here. Nothing in it touches the city or the page.
import type { Move } from '../../../packages/superfamous/moves.ts'
import type { Act, Slot } from '../../../packages/superfamous/slots.ts'

export type PowerId = Move | Act
/** One power as the tab shows it. `hidden` is one still to be found. */
export type PowerCard = { id: PowerId; name: string; color: string; slot: Slot; picked: boolean; hidden: boolean; tutorial?: string }
export type PowersView = {
  cards: readonly PowerCard[]
  /** What uses each slot: a hand's button in the headset, keys on the page. */
  slots: Readonly<Record<Slot, { name: string; by: string }>>
  /** How the power chosen last is used. */
  how: string
  controller?: boolean
  /** Whether powers work where the visitor is now. */
  works: boolean
  wings?: { available: boolean; equipped: boolean; easy: boolean }
}
export type PowersControls = { view(): PowersView; choose(id: PowerId): void; go(): void; wings?(action: 'equip' | 'range'): void }
/** A picture that can be drawn, or null while there is none. */
export type PowerPicture = (id: PowerId) => CanvasImageSource & { width: number; height: number } | null
export type Rect = { x: number; y: number; width: number; height: number }

export const POWER_TABS = ['mobility', 'speed', 'attack', 'utility', 'big', 'lab', 'wings'] as const
export type PowerTab = typeof POWER_TABS[number]
const XR_TAB: Record<PowerTab, string> = { mobility: 'Grip', speed: 'Stick + A', attack: 'R Trigger', utility: 'L Trigger', big: 'R B / Wrist', lab: 'Ideas Lab', wings: 'Wings' }
export const POWERS_GO: Rect = { x: 520, y: 456, width: 216, height: 48 }
const LEFT = 32, WIDE = 704
const within = ({ x, y, width, height }: Rect, px: number, py: number) => px >= x && px < x + width && py >= y && py < y + height
const tabs = POWER_TABS.map((tab, i) => ({ tab, x: LEFT + i * 100.8, y: 154, width: 97, height: 48 }))
const WING_EQUIP = { x: 32, y: 412, width: 270, height: 44 }
const WING_RANGE = { x: 314, y: 412, width: 260, height: 44 }
export const tabOf = (card: Pick<PowerCard, 'id' | 'slot'>): PowerTab => card.id === 'speed' ? 'speed' : card.slot
export function powerLayout(cards: readonly PowerCard[], tab: PowerTab) {
  const group = cards.filter(card => tabOf(card) === tab)
  const width = (WIDE - (group.length - 1) * 8) / Math.max(group.length, 1)
  return group.map((card, i) => ({ card, rect: { x: LEFT + i * (width + 8), y: 244, width, height: 124 } }))
}
type TabKey = `tab:${PowerTab}`
export function powerAt(view: PowersView, tab: PowerTab, x: number, y: number): PowerId | 'go' | 'wing:equip' | 'wing:range' | TabKey | null {
  if (!view.works && within(POWERS_GO, x, y)) return 'go'
  const button = tabs.find(rect => within(rect, x, y))
  if (button) return `tab:${button.tab}`
  if (tab === 'wings') {
    if (view.wings?.available && within(WING_EQUIP, x, y)) return 'wing:equip'
    if (within(WING_RANGE, x, y)) return 'wing:range'
    return null
  }
  const on = powerLayout(view.cards, tab).find(({ rect }) => within(rect, x, y))?.card
  return on && !on.hidden ? on.id : null
}
export const powersSpots = (view: PowersView, tab: PowerTab) => [
  ...tabs.map(({ tab, ...rect }) => ({ ...rect, key: `tab:${tab}` })),
  ...powerLayout(view.cards, tab).filter(({ card }) => !card.hidden).map(({ card, rect }) => ({ ...rect, key: card.id })),
  ...(tab === 'wings' ? [...(view.wings?.available ? [{ ...WING_EQUIP, key: 'wing:equip' }] : []), { ...WING_RANGE, key: 'wing:range' }] : []),
  ...(view.works ? [] : [{ ...POWERS_GO, key: 'go' }]),
]
export const powersSignature = (view: PowersView | undefined, tab: PowerTab, pictures: number) => view ? JSON.stringify([tab, view.works, view.controller, view.slots, view.how, view.wings, pictures, view.cards]) : ''

function lines(c: CanvasRenderingContext2D, content: string, x: number, y: number, width: number) {
  let line = ''
  for (const word of content.split(' ')) {
    if (line && c.measureText(line + ' ' + word).width > width) { c.fillText(line, x, y, width); y += 25; line = '' }
    line += (line ? ' ' : '') + word
  }
  if (line) c.fillText(line, x, y, width)
}

const NAMES = 'Impact, "Arial Narrow Bold", sans-serif', BODY = 'sans-serif'
export function drawPowers(c: CanvasRenderingContext2D, view: PowersView, tab: PowerTab, picture: PowerPicture) {
  c.save()
  const cards = powerLayout(view.cards, tab)
  c.textBaseline = 'alphabetic'
  for (const rect of tabs) {
    c.fillStyle = rect.tab === tab ? '#23796f' : '#182a3c'
    c.fillRect(rect.x, rect.y, rect.width, rect.height)
    c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = 'bold 19px ' + BODY
    c.fillText(view.controller ? XR_TAB[rect.tab] : rect.tab === 'wings' ? 'Wings' : rect.tab === 'lab' ? 'Ideas Lab' : rect.tab === 'speed' ? 'Run / Jump' : view.slots[rect.tab].name, rect.x + rect.width / 2, rect.y + 30, rect.width - 12)
  }
  if (tab === 'wings') {
    c.textAlign = 'left'; c.fillStyle = '#f7afd8'; c.font = 'bold 30px ' + BODY
    c.fillText('Butterfly Wings', LEFT, 252, WIDE)
    for (const side of [-1,1]) {
      c.save(); c.translate(650, 260); c.scale(side, 1);
      c.fillStyle = '#ef8ed8'; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(8, -29, 65, -42, 70, -24); c.bezierCurveTo(74, -7, 45, 5, 0, 0); c.fill();
      c.fillStyle = '#b88cf8'; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(26, -4, 58, 4, 50, 22); c.bezierCurveTo(42, 37, 13, 23, 0, 0); c.fill(); c.restore();
    }
    c.fillStyle = '#fff'; c.font = '21px ' + BODY
    lines(c, view.wings?.available ? view.controller
      ? 'Equip, put the tablet away, spread both arms low, raise them, then flap down. The stick still steers. Use Smaller strokes if seated.'
      : 'Equip and tap Flap wings, or press Space once per flap. Walk to steer. Stop flapping to land.'
      : 'Try the wings in Faerie Glen, Nuclear Sunset or Neon. Your other powers stay as equipped.', LEFT, 290, WIDE)
    const button = (rect: Rect, label: string, active: boolean) => {
      c.fillStyle = active ? '#23796f' : '#283852'; c.fillRect(rect.x, rect.y, rect.width, rect.height)
      c.fillStyle = '#fff'; c.font = 'bold 21px ' + BODY
      c.fillText(label, rect.x + 12, rect.y + 29, rect.width - 24)
    }
    if (view.wings?.available) button(WING_EQUIP, view.wings.equipped ? 'Take wings off' : 'Equip wings', !!view.wings.equipped)
    button(WING_RANGE, view.wings?.easy ? 'Strokes: Smaller / seated' : 'Strokes: Standard', !!view.wings?.easy)
    c.restore()
    return
  }
  c.textAlign = 'left'; c.fillStyle = '#a6e4ed'; c.font = 'bold 22px ' + BODY
  c.fillText(tab === 'lab' ? 'Ideas Lab · no controls assigned' : tab === 'speed' ? view.controller ? 'Walking stick to run; right A to jump' : 'Run and jump' : view.slots[tab].by, LEFT, 230, WIDE)
  if (tab === 'lab') {
    c.fillStyle = '#fff'; c.font = '22px ' + BODY
    lines(c, 'A place for future experiments. Nothing here is equipped or changes your controls.', LEFT, 279, WIDE)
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
  const equipped = cards.find(({ card }) => card.picked && !card.hidden)?.card
  const example = equipped ?? cards.find(({ card }) => !card.hidden)?.card
  if (example) {
    c.fillStyle = '#65e6cf'; c.font = 'bold 20px ' + BODY
    c.fillText(example.name + ' · HOW TO USE', LEFT, 396, WIDE)
    c.fillStyle = '#ffffff'; c.font = '19px ' + BODY
    lines(c, example.tutorial ?? view.how, LEFT, 423, WIDE)
  }
  if (!view.works) {
    c.fillStyle = '#ffd287'; c.font = '19px ' + BODY; c.fillText('Powers work in Slime City.', LEFT, 490, POWERS_GO.x - LEFT - 14)
    c.fillStyle = '#23796f'; c.fillRect(POWERS_GO.x, POWERS_GO.y, POWERS_GO.width, POWERS_GO.height)
    c.fillStyle = '#ffffff'; c.font = 'bold 22px ' + BODY; c.textAlign = 'center'; c.fillText('Go there ▸', POWERS_GO.x + POWERS_GO.width / 2, 494, POWERS_GO.width - 16)
  }
  c.restore()
}
