// The tablet's Assets tab (Conductor holodeck/t-158; the owner on 2026-12-24: "Our assets
// tab needs to start with actual generatable items"): a picture for every item that does
// something, pressed to have it in the chosen hand, and beside them what the open one
// does, its horde and its leaderboard. The room's 3D models are behind a button at the
// foot. Layout, drawing and hit test only; toyBox.ts does what is asked.
import { isJuggling } from '../../../packages/toys/jugglingKit.ts'
import { BUBBLE_WIND_DIRECTIONS, BUBBLE_WIND_STRENGTHS } from '../../../packages/toys/bubbleToys.ts'
import type { ItemId, Shelf, Side } from '../../../packages/toys/items.ts'
import type { Row } from '../../../packages/toys/scores.ts'
import { itemPicture } from './toyPicture.ts'
import type { CardControls } from './toyDeck.ts'

export type ToyView = {
  /** AR Fire poi equips both hands, then stows the tablet. */
  pairOnSelect?: boolean
  /** The two shelves; the cards are those of the one that is open. */
  shelves: readonly { id: Shelf; name: string; open: boolean }[]
  cards: readonly { id: ItemId; name: string; color: string; chosen: boolean; hands: readonly Side[] }[]
  plain?: boolean; machine?: 'Not placed' | 'Running' | 'Off' | 'Blocked' | null
  wind?: { direction: number; strength: number } | null
  brush?: { color: string; erasing: boolean; saved?: boolean; note?: string }
  name: string; line: string; special: { name: string; line: string }
  side: Side; headset: boolean
  /** They stand somewhere that has toys of its own. */
  away: boolean
  horde: { on: boolean; wave: number; score: number } | null
  /** Null for what nobody keeps count of: then there are tips. */
  board: { kind: 'horde' | 'height'; /** The room's, or this device's. */ room: boolean; rows: readonly Row[] } | null; who: string
  /** What its trigger does, and whether it is waved and not fired. */
  does: string; wand: boolean; tap?: boolean; tips: readonly string[]
  /** The row that was just made. */
  fresh: number | null
  limit: number | null
  /** How many are in hands or lying about. */
  out: number
}
export type ToyAction = ItemId | Side | Shelf | 'horde' | 'away' | 'limit' | 'brush-color' | 'brush-erase' | 'brush-clear' | 'brush-save' | 'brush-open' | 'wind-direction' | 'wind-strength' | { letter: number }
export type ToyControls = { view(): ToyView; press(action: ToyAction): void; inspect?(action: ToyAction): boolean; gripItem?(action: ToyAction): boolean; grab?(action: ToyAction, hand: Side): void; readonly cardTableState?: 'away' | 'placed' | 'blocked'; toggleCardTable?(): void; /** The deck of cards, for its own page. */ readonly deck?: CardControls }
export type ToyPicture = (id: ItemId) => CanvasImageSource & { width: number; height: number } | null
type Rect = { x: number; y: number; width: number; height: number }
type Spot = Rect & { key: string; action: ToyAction | 'models' }

const WIND_ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'] as const
const CARDS: Rect = { x: 32, y: 206, width: 356, height: 240 }, GAP = 8, PANEL = { x: 404, width: 332 }
const FOOT = (i: number): Rect => ({ x: 32 + i * 182, y: 456, width: 174, height: 46 })
/** Use three columns for the fuller Party shelf without shrinking its rows. */
export function toyCards(view: ToyView): { id: ItemId; rect: Rect }[] {
  const many = view.cards.length, columns = many > 6 ? 3 : many > 1 ? 2 : 1, rows = Math.ceil(many / columns), width = (CARDS.width - (columns - 1) * GAP) / columns, height = (CARDS.height - (rows - 1) * GAP) / rows
  return view.cards.map(({ id }, i) => ({ id, rect: { x: CARDS.x + i % columns * (width + GAP), y: CARDS.y + Math.floor(i / columns) * (height + GAP), width, height } }))
}
/** Everything there is to press. `models`: whether this person may place the room's 3D models. */
export function toySpots(view: ToyView, models: boolean): Spot[] {
  const half = (PANEL.width - GAP) / 2, part = (CARDS.width - (view.shelves.length - 1) * GAP) / view.shelves.length, spots: Spot[] = [
    ...view.shelves.map(({ id }, i): Spot => ({ x: CARDS.x + i * (part + GAP), y: 158, width: part, height: 42, key: 'shelf-' + id, action: id })),
    ...toyCards(view).map(({ id, rect }): Spot => ({ ...rect, key: 'item-' + id, action: id })),
    { x: PANEL.x, y: 158, width: half, height: 42, key: 'left', action: 'left' }, { x: PANEL.x + half + GAP, y: 158, width: half, height: 42, key: 'right', action: 'right' },
  ]
  if (view.brush) spots.push(
    { x: PANEL.x, y: 332, width: half, height: 42, key: 'brush-color', action: 'brush-color' },
    { x: PANEL.x + half + GAP, y: 332, width: half, height: 42, key: 'brush-erase', action: 'brush-erase' },
    { x: PANEL.x, y: 376, width: half, height: 35, key: 'brush-save', action: 'brush-save' },
    ...(view.brush.saved ? [{ x: PANEL.x + half + GAP, y: 376, width: half, height: 35, key: 'brush-open', action: 'brush-open' } as const] : []),
    { x: PANEL.x, y: 412, width: PANEL.width, height: 34, key: 'brush-clear', action: 'brush-clear' },
  )
  if (view.horde) {
    spots.push({ x: PANEL.x, y: 284, width: PANEL.width, height: 42, key: 'horde', action: 'horde' })
  }
  if (view.wind) {
    spots.push({ x: PANEL.x, y: 361, width: half, height: 42, key: 'wind-direction', action: 'wind-direction' },
      { x: PANEL.x + half + GAP, y: 361, width: half, height: 42, key: 'wind-strength', action: 'wind-strength' })
  }
  if (view.board) for (let i = 0; i < 3; i++) spots.push({ x: PANEL.x + PANEL.width - 114 + i * 40, y: 332, width: 34, height: 32, key: 'letter-' + i, action: { letter: i } })
  if (view.out) spots.push({ ...FOOT(0), key: 'away', action: 'away' })
  if (view.limit !== null) spots.push({ ...FOOT(1), key: 'limit', action: 'limit' })
  if (models) spots.push({ ...FOOT(2), width: 174, key: 'models', action: 'models' })
  return spots
}
export function toyAt(view: ToyView, models: boolean, x: number, y: number): Spot['action'] | null {
  return toySpots(view, models).find(spot => x >= spot.x && x < spot.x + spot.width && y >= spot.y && y < spot.y + spot.height)?.action ?? null
}
/** A row of either kind of board, in words. */
export const toyRow = (kind: 'horde' | 'height', { score, wave }: Pick<Row, 'score' | 'wave'>) => kind === 'height' ? { much: (score / 100).toFixed(1) + ' m', how: wave === 1 ? '1 bounce' : wave + ' bounces' } : { much: score.toLocaleString('en-US'), how: 'wave ' + wave }
/** Under the open item: what a press has done, or would. */
export function toyLine(view: ToyView): string {
  if (view.away) return 'Not in here: this place has its own toys.'
  if (view.machine === 'Blocked') return 'Face a clear spot and try again.'
  if (view.machine) return view.machine === 'Not placed' ? 'Press to place and start.' : view.machine === 'Running' ? 'Running · press to stop.' : 'Off · press to start.'
  const card = view.cards.find(one => one.chosen)
  if (view.headset && card && isJuggling(card.id)) return card.hands.length > 1 ? 'One in each hand. Release grip to toss.' : 'Aim at the picture and squeeze grip to take one.'
  if (view.pairOnSelect && (card?.hands.length ?? 0) < 2) return 'Equip both and stow the tablet.'
  if (!card?.hands.length) return `Press the picture to have it in your ${view.side} hand.`
  return card.hands.length > 1 ? 'One in each hand.' : `In your ${card.hands[0]} hand.` + (view.headset ? ' It shows once the tablet is away.' : view.tap ? ' Click once in the picture.' : view.wand ? ' Hold the button in the picture and move.' : ' Click in the picture: ' + view.does + '.')
}

export function drawToys(c: CanvasRenderingContext2D, view: ToyView, models: boolean, picture: ToyPicture) {
  c.save()
  c.textBaseline = 'alphabetic'
  const write = (text: string, x: number, y: number, font: string, color = '#ffffff', room = PANEL.width) => { c.textAlign = 'left'; c.font = font; c.fillStyle = color; c.fillText(text, x, y, room) }
  for (const [i, { rect: { x, y, width, height } }] of toyCards(view).entries()) {
    const card = view.cards[i]!, art = picture(card.id) ?? itemPicture(card.id)
    c.save(); c.beginPath(); c.rect(x, y, width, height); c.clip()
    if (art) { const scale = Math.max(width / art.width, height / art.height), w = width / scale, h = height / scale; c.drawImage(art, (art.width - w) / 2, (art.height - h) / 2, w, h, x, y, width, height) }
    else { const shade = c.createLinearGradient(x, y, x + width * 0.4, y + height); shade.addColorStop(0, card.color); shade.addColorStop(1, '#170f24'); c.fillStyle = shade; c.fillRect(x, y, width, height) }
    if (view.away) { c.fillStyle = 'rgba(12, 8, 18, 0.6)'; c.fillRect(x, y, width, height) }
    c.fillStyle = 'rgba(12, 8, 18, 0.8)'; c.fillRect(x, y + height - 32, width, 32)
    c.textAlign = 'center'; c.font = 'bold 21px sans-serif'; c.fillStyle = '#ffffff'; c.fillText(card.name, x + width / 2, y + height - 9, width - 10)
    if (card.hands.length) { c.fillStyle = '#65e6cf'; c.fillRect(x, y, width, 28); c.fillStyle = '#0c2a26'; c.font = 'bold 18px sans-serif'; c.fillText(card.hands.length > 1 ? 'In both hands' : 'In your ' + card.hands[0] + ' hand', x + width / 2, y + 20, width - 10) }
    c.restore()
    if (card.chosen) { c.strokeStyle = '#65e6cf'; c.lineWidth = 5; c.strokeRect(x + 2, y + 2, width - 4, height - 4) }
  }
  const labels: Record<string, [string, boolean]> = {
    left: ['Left hand', view.side === 'left'], right: ['Right hand', view.side === 'right'], away: ['Put away', false], limit: ['Balls: ' + view.limit, false], models: ['3D models ▸', false],
    ...Object.fromEntries(view.shelves.map(({ id, name, open }) => ['shelf-' + id, [name, open]])),
    ...(view.wind ? {
      'wind-direction': ['Wind ' + WIND_ARROWS[view.wind.direction] + ' ' + BUBBLE_WIND_DIRECTIONS[view.wind.direction], true],
      'wind-strength': ['Wind: ' + BUBBLE_WIND_STRENGTHS[view.wind.strength], true],
    } satisfies Record<string, [string, boolean]> : {}),
    'brush-color': ['Ink: ' + (view.brush?.color ?? 'Rainbow'), !view.brush?.erasing], 'brush-erase': [view.brush?.erasing ? 'Eraser on' : 'Eraser', !!view.brush?.erasing], 'brush-clear': ['Clear drawing', false], 'brush-save': [view.brush?.saved ? 'Replace saved' : 'Save on device', false], 'brush-open': ['Open ahead', false],
    horde: [view.horde?.on ? 'Stop the horde · wave ' + view.horde.wave : 'Horde mode: start', !!view.horde?.on], 'letter-0': [view.who[0]!, false], 'letter-1': [view.who[1]!, false], 'letter-2': [view.who[2]!, false],
  }
  for (const { x, y, width, height, key } of toySpots(view, models)) {
    const label = labels[key]
    if (!label) continue
    c.fillStyle = label[1] ? '#23796f' : '#28566a'; c.fillRect(x, y, width, height)
    c.textAlign = 'center'; c.font = `bold ${height > 40 ? 23 : 22}px sans-serif`; c.fillStyle = '#ffffff'; c.fillText(label[0], x + width / 2, y + height / 2 + 8, width - 12)
  }
  write(view.name, PANEL.x, 228, 'bold 25px sans-serif'); write(toyLine(view), PANEL.x, 251, '17px sans-serif', view.away ? '#ffd287' : '#a6c5d8')
  if (!view.plain) write(`${view.headset ? 'A or X' : 'T'}: ${view.special.name}. ${view.special.line}`, PANEL.x, 274, '16px sans-serif', '#d3ecfe')
  if (!view.board) {
    // What else there is to know, a line for each.
    write(view.brush?.note || (view.machine ? 'Automatic bubble stream' : view.brush?.erasing ? (view.headset ? 'Hold trigger and touch ink to erase.' : 'Hold and move over ink to erase.') : `${view.headset ? 'Trigger' : view.tap ? 'Click once' : view.wand ? 'Hold and move' : 'Click'}: ${view.does}.`), PANEL.x, 312, 'bold 19px sans-serif', '#65e6cf')
    if (view.wind) {
      write('Tap to cycle · directions follow room axes', PANEL.x, 433, '15px sans-serif')
      c.restore()
      return
    }
    if (!view.brush) view.tips.slice(0, 4).forEach((tip, i) => write(tip, PANEL.x, 342 + i * 27, '17px sans-serif', '#ffffff'))
    c.restore()
    return
  }
  const { kind, rows, room } = view.board, high = kind === 'height'
  write((high ? 'Highest bounces' : 'Best hordes') + (room ? ' in this room' : ''), PANEL.x, 355, 'bold 21px sans-serif', '#65e6cf', 205)
  if (high) { write('Throw it down, walk onto it, and keep going.', PANEL.x, 304, '17px sans-serif', '#a6c5d8'); write('The roofs are in the city.', PANEL.x, 324, '17px sans-serif', '#a6c5d8') }
  if (!rows.length) write(high ? 'Nobody yet.' : 'Nobody yet. They come in waves.', PANEL.x, 388, '18px sans-serif', '#a6c5d8')
  rows.forEach((row, i) => {
    const y = 385 + i * 16.5, color = view.fresh === i + 1 ? '#ffe14a' : '#ffffff', font = 'bold 16px sans-serif', { much, how } = toyRow(kind, row)
    write(`${i + 1}.  ${row.who}`, PANEL.x, y, font, color, 90); c.textAlign = 'right'; c.fillText(much, PANEL.x + 215, y); c.fillStyle = '#a6c5d8'; c.fillText(how, PANEL.x + PANEL.width, y)
  })
  c.restore()
}
