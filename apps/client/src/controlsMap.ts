// The Controls page of the tablet's settings (Conductor holodeck/t-159): a drawn picture of
// whatever is played with, and what each part of it does in the place chosen. Everything on it
// comes from the table in controls.ts. Original drawings, with no maker's marks. Layout,
// drawing and hit test only, on the 768 x 512 face under the tabs.
import { GESTURES, PAD_BUTTONS, PAD_KINDS, PAD_NAMES, PLACES, SCHEMES, SCHEME_NAMES, bareParts, keyName, keyNames, motionParts, padLabel, placeMap, rowsFor, words } from './controls.ts'
import type { Gesture, HandsNow, MotionPart, PadKind, PadPart, Place, PlaceId, Row, Scheme } from './controls.ts'
import { KEYS, STICKS, bindings as shared } from './rebind.ts'
import type { Bindings, Device } from './rebind.ts'
import type { Rect, Side, Spot } from './tabletInput.ts'

export type ControlsNow = HandsNow & {
  /** Where the visitor is, and what they play with, as the page opens. */
  place: PlaceId; used: Scheme; pad: PadKind | null
  /** A gamepad is plugged in that the browser has no layout for. */
  stranger: boolean
  /** The controllers are down, and the headset follows the hands. */
  bare: boolean
}
/** `place` is as it is played now, with whatever has been changed. */
export type ControlsView = { place: Place; scheme: Scheme; kind: PadKind; bare: boolean; now: ControlsNow; bindings: Bindings
  /** Something is being given another key or button: what (a row, and the standard key or button of it), and what the page says about it. */
  change: { pick: Pick | null; say: string } | null }
type Pick = { act: string; standard: string }
/** What a map is played with, where that can be changed: a hand's own buttons and fingers cannot. */
export const deviceOf = (scheme: Scheme): Device | null => scheme === 'pad' ? 'pad' : scheme === 'keys' || scheme === 'mouse' ? 'keys' : null
type C = CanvasRenderingContext2D
type P = readonly [number, number]

/** What is open on the page. Until somebody turns a page it follows where they are and what they hold. */
export class ControlsPages {
  private scheme: Scheme | null = null
  private place: PlaceId | null = null
  private kind: PadKind | null = null
  private bare: boolean | null = null
  private change: ControlsView['change'] = null
  private readonly bindings: Bindings
  constructor(bindings: Bindings = shared) { this.bindings = bindings }
  open() { this.scheme = this.place = this.kind = this.bare = this.change = null }
  view(now: ControlsNow): ControlsView { return { place: this.bindings.map(placeMap(this.place ?? now.place)), scheme: this.scheme ?? now.used, kind: this.kind ?? now.pad ?? 'xbox', bare: this.bare ?? now.bare, now, bindings: this.bindings, change: this.change } }
  press(now: ControlsNow, x: number, y: number): 'turned' | 'back' | null {
    const view = this.view(now), key = controlsSpots(view).find(spot => within(spot, x, y))?.key
    if (!key) return null
    if (key === 'back') { this.change = null; return 'back' }
    const device = deviceOf(view.scheme)
    if (key === 'change') { if (view.change) this.change = null; else this.begin(view) }
    else if (key === 'reset' && device) {
      const here = this.bindings.changed(view.place.id, device)
      this.bindings.reset(here ? view.place.id : null, device)
      this.change = { pick: null, say: (device === 'pad' ? 'The buttons' : 'The keys') + ' are the standard ones again' + (here ? ' here.' : ' everywhere.') }
    } else if (key.startsWith('row-')) this.choose(view, key.slice(4))
    else if (key.startsWith('part-') && device) {
      const part = key.slice(5), row = this.bindings.row(view.place.id, device, part)
      if (view.change?.pick) this.take(now, device, part)
      else if (row) this.pick(view, { act: row.act, standard: this.bindings.means(view.place.id, device, part) })
      else this.change = { pick: null, say: partName(view, part) + ' does nothing here. Choose what to change first.' }
    } else if (key === 'place-1' || key === 'place+1') this.turn(now, key === 'place+1' ? 1 : -1)
    else if (key === 'kind' && view.scheme === 'motion') this.bare = !view.bare
    else if (key === 'kind') this.kind = PAD_KINDS[(PAD_KINDS.indexOf(view.kind) + 1) % PAD_KINDS.length]!
    else { this.scheme = key.slice(7) as Scheme; this.again(now) }
    return 'turned'
  }
  turn(now: ControlsNow, by: 1 | -1) { this.place = PLACES[(indexOf(this.view(now).place.id) + by + PLACES.length) % PLACES.length]!.id; this.again(now) }
  signature(now: ControlsNow) { const { place, scheme, kind, bare, change } = this.view(now); return [place.id, scheme, kind, bare, now.used, now.walk, now.tablet, now.stranger, this.bindings.version, change?.pick?.standard, change?.say].join('|') }

  // --- giving something another key or button ---------------------------------------------
  /** Another map is open: changing goes on there, where it can. */
  private again(now: ControlsNow) { if (this.change) this.begin(this.view(now)) }
  private begin(view: ControlsView) { this.change = changeable(view) ? { pick: null, say: 'Press what you want to change.' } : null }
  /** A row, and pressed again the next of its keys. */
  private choose(view: ControlsView, act: string) {
    const all = slots(view, act)
    if (!all.length) return
    const at = view.change?.pick?.act === act ? all.indexOf(view.change.pick.standard) : -1
    this.pick(view, { act, standard: all[(at + 1) % all.length]! })
  }
  private pick(view: ControlsView, pick: Pick) {
    if (!slots(view, pick.act).includes(pick.standard)) { this.change = { pick: null, say: partName(view, pick.standard) + ' always stays where it is.' }; return }
    const what = STICKS.has(pick.standard) ? 'Push the other stick' : deviceOf(view.scheme) === 'pad' ? 'Press the new button' : 'Press the new key'
    this.change = { pick, say: `${slotName(view, pick)} is on ${partName(view, this.bindings.at(view.place.id, deviceOf(view.scheme)!, pick.standard))}. ${what}, or tap it on the picture.` }
  }
  /** Whether the next key, button or stick is waited for. */
  asks(now: ControlsNow): Device | 'stick' | null {
    const pick = this.change?.pick
    return !pick ? null : STICKS.has(pick.standard) ? 'stick' : deviceOf(this.view(now).scheme)
  }
  /** There it is, or null where they think better of it. */
  take(now: ControlsNow, device: Device, what: string | null) {
    const view = this.view(now), pick = view.change?.pick
    if (!pick || device !== deviceOf(view.scheme)) return
    if (what === null) { this.begin(view); return }
    const moved = this.bindings.move(view.place.id, device, pick.standard, what)
    if (!moved) { this.change = { pick, say: `${partName(view, what)} can’t be used for that. ${device === 'pad' ? 'Try another.' : 'Press another key.'}` }; return }
    const name = slotName(view, pick)
    if (moved.from === moved.to) { this.change = { pick: null, say: `${name} stays on ${partName(view, moved.to)}.` }; return }
    this.change = { pick: null, say: `${name} is on ${partName(view, moved.to)} now${moved.along ? ', in other places too' : ''}.${moved.other ? ` ${slotName(view, { act: moved.other.row.act, standard: moved.other.standard })} took ${partName(view, moved.from)}.` : ''}` }
  }
  /** The keys have gone back to the picture: nothing is waited for any more. */
  drop() { if (!this.change?.pick) return false; this.change = { pick: null, say: 'Press what you want to change.' }; return true }
}
const indexOf = (id: PlaceId) => PLACES.findIndex(place => place.id === id)
const changeable = (view: ControlsView) => { const device = deviceOf(view.scheme); return !!device && view.bindings.can(view.place.id, device) && placeMap(view.place.id).rows.some(row => slots(view, row.act).length) }
/** The standard keys or buttons of a row that can go somewhere else. On the mouse's map the keys that it does better are not shown, and not changed. */
function slots(view: ControlsView, act: string): string[] {
  const device = deviceOf(view.scheme), row = placeMap(view.place.id).rows.find(row => row.act === act)
  if (!row || !device || (view.scheme === 'mouse' && mouseOnly(row))) return []
  return (row[device] ?? []).filter(part => device === 'pad' || KEYS.has(part))
}
const mouseOnly = (row: Row) => !!row.mouse && (row.stick === 'look' || !!row.aims)
const WAYS: Readonly<Record<string, string>> = { KeyW: 'ahead', KeyA: 'left', KeyS: 'back', KeyD: 'right', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', up: 'up', down: 'down', left: 'left', right: 'right' }
/** What one key of a row is for: of the four that walk, which way. */
function slotName(view: ControlsView, { act, standard }: Pick): string {
  const row = placeMap(view.place.id).rows.find(row => row.act === act), device = deviceOf(view.scheme)!
  if (!row) return ''
  const parts = row[device] ?? [], many = parts.filter(part => WAYS[part]).length > 1, does = words(row, view.scheme).split(' · ')[0]!
  return many && WAYS[standard] ? `${does.split(':')[0]}: ${WAYS[standard]}` : /^Digit|^Minus|^Equal|^Backslash/.test(standard) && parts.length > 4 ? `${does} (${parts.indexOf(standard as never) + 1})` : does
}
const CALLED: Readonly<Record<string, string>> = { up: 'up on the cross', down: 'down on the cross', left: 'left on the cross', right: 'right on the cross', ls: 'the left stick', rs: 'the right stick', cross: '✕', circle: '○', square: '□', triangle: '△' }
/** A key or button as it is written in a sentence. */
function partName(view: ControlsView, part: string): string {
  if (deviceOf(view.scheme) !== 'pad') return KEYS.has(part) || part === 'Escape' ? keyName(part) : 'That key'
  if (view.kind === 'other' && part in FACE_AT) return { a: 'the lowest button', b: 'the right button', x: 'the left button', y: 'the top button' }[part as 'a']
  return CALLED[part] ?? CALLED[padLabel(view.kind, part as PadPart)] ?? padLabel(view.kind, part as PadPart)
}

const TILE = { x: 32, y: 158, width: 86, height: 50, gap: 9 }
const LEFT = 130, RIGHT = 736, TOP = 158, BAR = 38, MAP = { top: 206, foot: 482 }
export const CONTROLS_BACK: Rect = { x: TILE.x, y: TILE.y + SCHEMES.length * (TILE.height + TILE.gap), width: TILE.width, height: TILE.height }
const within = ({ x, y, width, height }: Rect, px: number, py: number) => px >= x && px < x + width && py >= y && py < y + height
const KIND: Rect = { x: 560, y: TOP, width: 176, height: BAR }
/** A gamepad has its kinds, and so do hands: with a controller in them, or bare. */
const kinds = (view: ControlsView) => view.scheme === 'pad' || view.scheme === 'motion'
const NEXT: Rect = { x: 442, y: TOP, width: 110, height: BAR }
/** The button that begins and ends changing stays where it is; the one for the standard ones comes beside it, never under the same finger. */
const changeRect = (view: ControlsView) => view.scheme === 'pad' ? NEXT : KIND
const resetRect = (view: ControlsView) => view.scheme === 'pad' ? KIND : NEXT
const resets = (view: ControlsView) => { const device = deviceOf(view.scheme); return !view.change || !device ? null : view.bindings.changed(view.place.id, device) ? 'here' : view.bindings.any(device) ? 'everywhere' : null }
const barWide = (view: ControlsView) => ((view.change || (view.scheme === 'pad' && changeable(view)) ? NEXT.x - 8 : kinds(view) || changeable(view) ? KIND.x - 8 : RIGHT) - LEFT)
export function controlsSpots(view: ControlsView): Spot[] {
  const wide = barWide(view)
  return [
    ...SCHEMES.map((scheme, i) => ({ x: TILE.x, y: TILE.y + i * (TILE.height + TILE.gap), width: TILE.width, height: TILE.height, key: 'scheme-' + scheme })),
    { ...CONTROLS_BACK, key: 'back' },
    { x: LEFT, y: TOP, width: 52, height: BAR, key: 'place-1' }, { x: LEFT + wide - 52, y: TOP, width: 52, height: BAR, key: 'place+1' },
    ...(kinds(view) && !view.change ? [{ ...KIND, key: 'kind' }] : []),
    ...(changeable(view) ? [{ ...changeRect(view), key: 'change' }] : []),
    ...(resets(view) ? [{ ...resetRect(view), key: 'reset' }] : []),
    ...(view.change ? changeSpots(view) : []),
  ]
}

const INK = { ground: '#102438', plate: '#1a3550', body: '#d9e4ee', shade: '#a9bccd', dark: '#24384c', line: '#7fa3bf', text: '#ffffff', dim: '#a6c5d8', on: '#23796f', off: '#28566a', lit: '#65e6cf', gold: '#ffd287' }
/** One colour for each thing to do, on a key and beside its words. */
const HUES = ['#65e6cf', '#ffd23f', '#ff9fc4', '#8fbcff', '#b8f26a', '#ffb35c', '#c9a8ff', '#ff8b78', '#8fe4ff', '#e8dc9a', '#7fd68f', '#f0a6ff'] as const
const font = (size: number, bold = true) => `${bold ? 'bold ' : ''}${size}px sans-serif`

function round(c: C, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.min(r, w / 2, h / 2)
  c.beginPath(); c.moveTo(x + k, y); c.arcTo(x + w, y, x + w, y + h, k); c.arcTo(x + w, y + h, x, y + h, k); c.arcTo(x, y + h, x, y, k); c.arcTo(x, y, x + w, y, k); c.closePath()
}
const disc = (c: C, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.closePath() }
/** Breaks words over lines no wider than `wide`. */
export function wrap(measure: (text: string) => number, text: string, wide: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) { const next = line ? line + ' ' + word : word; if (line && measure(next) > wide) { lines.push(line); line = word } else line = next }
  if (line) lines.push(line)
  return lines
}

export function drawControls(c: C, view: ControlsView) {
  const { place, scheme, kind, now } = view
  c.save()
  c.textBaseline = 'middle'
  SCHEMES.forEach((one, i) => {
    const y = TILE.y + i * (TILE.height + TILE.gap), on = one === scheme
    c.fillStyle = on ? INK.on : INK.off; round(c, TILE.x, y, TILE.width, TILE.height, 8); c.fill()
    c.save(); c.translate(TILE.x + TILE.width / 2, y + 19); drawIcon(c, one); c.restore()
    c.fillStyle = INK.text; c.font = font(13); c.textAlign = 'center'; c.fillText(SCHEME_NAMES[one], TILE.x + TILE.width / 2, y + 41, TILE.width - 6)
    // What is in their hands now.
    if (one === now.used) { c.fillStyle = INK.gold; disc(c, TILE.x + TILE.width - 9, y + 9, 4.5); c.fill() }
  })
  c.fillStyle = INK.off; round(c, CONTROLS_BACK.x, CONTROLS_BACK.y, CONTROLS_BACK.width, CONTROLS_BACK.height, 8); c.fill()
  c.fillStyle = INK.text; c.font = font(17); c.textAlign = 'center'; c.fillText('← Back', CONTROLS_BACK.x + CONTROLS_BACK.width / 2, CONTROLS_BACK.y + CONTROLS_BACK.height / 2 + 1)
  const wide = barWide(view)
  for (const [x, mark] of [[LEFT, '◀'], [LEFT + wide - 52, '▶']] as const) { c.fillStyle = INK.off; round(c, x, TOP, 52, BAR, 8); c.fill(); c.fillStyle = INK.text; c.font = font(18); c.fillText(mark, x + 26, TOP + BAR / 2 + 1) }
  c.font = font(21); c.fillStyle = INK.text; c.fillText(place.name, LEFT + wide / 2, TOP + 12, wide - 120)
  c.font = font(13, false); c.fillStyle = place.id === now.place ? INK.gold : INK.dim
  c.fillText((place.id === now.place ? 'You are here · ' : '') + (indexOf(place.id) + 1) + ' of ' + PLACES.length, LEFT + wide / 2, TOP + 33, wide - 120)
  const plain = ({ x, y, width, height }: Rect, text: string, on: boolean) => { c.fillStyle = on ? INK.on : INK.off; round(c, x, y, width, height, 8); c.fill(); c.fillStyle = INK.text; c.font = font(17); c.textAlign = 'center'; c.fillText(text, x + width / 2, y + height / 2 + 1, width - 12) }
  if (changeable(view)) plain(changeRect(view), view.change ? 'Done' : scheme === 'pad' ? 'Change ▸' : 'Change keys ▸', !!view.change)
  const back = resets(view)
  if (back) plain(resetRect(view), back === 'here' ? 'Reset here' : 'Reset all', false)
  if (kinds(view) && !view.change) { c.fillStyle = INK.off; round(c, KIND.x, KIND.y, KIND.width, KIND.height, 8); c.fill(); c.fillStyle = INK.text; c.font = font(17); c.fillText((scheme === 'pad' ? PAD_NAMES[kind] : view.bare ? 'Bare hands' : 'Controllers') + ' ▸', KIND.x + KIND.width / 2, KIND.y + BAR / 2 + 1, KIND.width - 14) }

  const rows = rowsFor(place, scheme, now)
  let note = place.note?.[scheme === 'motion' && view.bare ? 'bare' : scheme] ?? ''
  if (scheme === 'pad' && now.stranger) note = 'This browser does not know the gamepad that is plugged in. Try Chrome or Edge.'
  if (view.change) note = view.change.say
  if (!rows.length) {
    c.fillStyle = INK.dim; c.font = font(21, false); c.textAlign = 'center'
    c.fillText('Nothing here is played with ' + { motion: 'motion controllers', touch: 'touch alone', keys: 'the keyboard', mouse: 'a mouse', pad: 'a gamepad' }[scheme] + ' yet.', (LEFT + RIGHT) / 2, 340, RIGHT - LEFT - 40)
  } else if (scheme === 'pad') drawPad(c, kind, rows, view)
  else if (scheme === 'motion' && view.bare) drawBare(c, place, now)
  else if (scheme === 'motion') drawMotion(c, rows, now)
  else if (scheme === 'touch') drawTouch(c, rows)
  else drawKeys(c, rows, scheme === 'mouse', view)
  if (note) { c.fillStyle = view.change ? INK.gold : INK.dim; c.font = font(15, !!view.change); c.textAlign = 'center'; c.fillText(note, (LEFT + RIGHT) / 2, 496, RIGHT - LEFT) }
  c.restore()
}

// --- words with a line to the part they are about ----------------------------------------
/** `round` is how large the part is: the line ends at its rim, and leaves what is printed on it to be read. */
type Call = { side: Side; at: P; round: number; badges: readonly string[]; text: string; act?: string; own?: readonly boolean[] }
const COLUMN = 172
const badgeWide = (c: C, text: string) => SHAPES[text] ? 20 : Math.max(20, c.measureText(text).width + 10)
/** `own`: somebody chose this one. */
function badge(c: C, text: string, x: number, y: number, own = false): number {
  c.font = font(12)
  const wide = badgeWide(c, text)
  c.fillStyle = own ? INK.gold : INK.body; round(c, x, y - 9, wide, 18, SHAPES[text] ? 9 : 5); c.fill()
  c.fillStyle = c.strokeStyle = INK.dark
  if (SHAPES[text]) { c.lineWidth = 2; SHAPES[text]!(c, x + 10, y, 5) } else { c.textAlign = 'center'; c.fillText(text, x + wide / 2, y + 1) }
  return wide
}
type Laid = { call: Call; lines: readonly string[]; x: number; y: number; high: number; bend: number; to: P; wide?: number }
/** Where the words go: down each side in the order of their parts, evenly, with room for two lines each. */
function lay(c: C, calls: readonly Call[]): Laid[] {
  return (['left', 'right'] as const).flatMap(side => {
    const mine = calls.filter(call => call.side === side).sort((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0])
    const set = mine.map(call => {
      c.font = font(12)
      const marks = call.badges.reduce((sum, text) => sum + badgeWide(c, text) + 4, 0)
      c.font = font(15)
      const lines = wrap(text => c.measureText(text).width, call.text, COLUMN - marks)
      return { call, lines, high: Math.min(2, lines.length) * 17 + 4 }
    })
    const room = MAP.foot - MAP.top, all = set.reduce((sum, { high }) => sum + high, 0), gap = Math.max(0, Math.min(22, (room - all) / Math.max(1, set.length)))
    let y = MAP.top + Math.max(0, (room - all - gap * (set.length - 1)) / 2)
    return set.map(({ call, lines, high }) => {
      const middle = y + high / 2, bend = side === 'left' ? LEFT + COLUMN + 16 : RIGHT - COLUMN - 18, far = Math.hypot(bend - call.at[0], middle - call.at[1]) || 1
      const laid = { call, lines, x: side === 'left' ? LEFT : RIGHT - COLUMN, y, high, bend, to: [call.at[0] + (bend - call.at[0]) / far * call.round, call.at[1] + (middle - call.at[1]) / far * call.round] as const }
      y += high + gap
      return laid
    })
  })
}
/** The lines go under the buttons, so that what is printed on those can be read. */
function drawLines(c: C, laid: readonly Laid[]) {
  for (const { call, y, high, bend, to } of laid) {
    c.beginPath(); c.moveTo(bend + (call.side === 'left' ? -12 : 12), y + high / 2); c.lineTo(bend, y + high / 2); c.lineTo(...(to as [number, number]))
    c.strokeStyle = INK.ground; c.lineWidth = 4; c.stroke(); c.strokeStyle = INK.line; c.lineWidth = 1.6; c.stroke()
  }
}
function drawWords(c: C, laid: readonly Laid[]) {
  for (const { call, lines, x, y, to, wide = COLUMN } of laid) {
    c.fillStyle = INK.gold; c.strokeStyle = INK.ground; c.lineWidth = 1; disc(c, to[0], to[1], 3); c.fill(); c.stroke()
    let at = x
    call.badges.forEach((text, i) => { at += badge(c, text, at, y + 10, call.own?.[i]) + 4 })
    c.textAlign = 'left'; c.font = font(15); c.fillStyle = INK.text
    lines.slice(0, 2).forEach((line, n) => c.fillText(line, at, y + 11 + n * 17, x + wide - at))
  }
}
type Shape = (c: C, x: number, y: number, r: number) => void
const four = (lit: number): Shape => (c, x, y) => { ([[0, 5], [5, 0], [-5, 0], [0, -5]] as const).forEach(([dx, dy], i) => { disc(c, x + dx, y + dy, i === lit ? 3.2 : 1.4); c.fill() }) }
/** Marks that are drawn and not written. */
const SHAPES: Readonly<Record<string, Shape>> = {
  cross: (c, x, y, r) => { c.beginPath(); c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); c.stroke() },
  circle: (c, x, y, r) => { disc(c, x, y, r); c.stroke() },
  square: (c, x, y, r) => { c.strokeRect(x - r + 0.5, y - r + 0.5, r * 2 - 1, r * 2 - 1) },
  triangle: (c, x, y, r) => { c.beginPath(); c.moveTo(x, y - r - 0.5); c.lineTo(x + r + 0.5, y + r - 1); c.lineTo(x - r - 0.5, y + r - 1); c.closePath(); c.stroke() },
  1: four(0), 2: four(1), 3: four(2), 4: four(3),
  '✚': (c, x, y) => { c.fillRect(x - 6, y - 2, 12, 4); c.fillRect(x - 2, y - 6, 4, 12) },
}

// --- gamepads ------------------------------------------------------------------------------
type PadShape = { spots: Readonly<Record<'ls' | 'rs' | 'cross' | 'faces' | 'view' | 'menu' | 'lb' | 'rb' | 'lt' | 'rt', P>>; body: (c: C) => void; extra?: (c: C) => void }
/** Drawn in 240 x 190, wherever that is put. */
const grips = (c: C, top: number, dip: number) => {
  c.beginPath(); c.moveTo(52, top); c.quadraticCurveTo(120, top - 8, 188, top); c.bezierCurveTo(222, top + 4, 232, 92, 238, 142)
  c.bezierCurveTo(242, 176, 212, 188, 194, 164); c.quadraticCurveTo(176, dip, 156, dip); c.lineTo(84, dip); c.quadraticCurveTo(64, dip, 46, 164)
  c.bezierCurveTo(28, 188, -2, 176, 2, 142); c.bezierCurveTo(8, 92, 18, top + 4, 52, top); c.closePath()
}
const APART: PadShape['spots'] = { ls: [58, 78], rs: [150, 118], cross: [90, 118], faces: [182, 78], view: [102, 76], menu: [138, 76], lb: [54, 36], rb: [186, 36], lt: [54, 18], rt: [186, 18] }
const PADS: Readonly<Record<PadKind, PadShape>> = {
  xbox: { spots: APART, body: c => grips(c, 44, 146) },
  other: { spots: APART, body: c => grips(c, 44, 146) },
  switch: { spots: { ...APART, view: [100, 60], menu: [140, 60] }, body: c => grips(c, 42, 150), extra: c => { for (const x of [106, 134]) { c.fillStyle = INK.shade; round(c, x - 5, 78, 10, 10, 3); c.fill() } } },
  playstation: { spots: { ls: [86, 118], rs: [154, 118], cross: [50, 78], faces: [190, 78], view: [76, 56], menu: [164, 56], lb: [50, 36], rb: [190, 36], lt: [50, 18], rt: [190, 18] }, body: c => grips(c, 44, 142), extra: c => { c.fillStyle = INK.shade; round(c, 88, 50, 64, 38, 7); c.fill() } },
  deck: { spots: { ls: [48, 72], rs: [192, 72], cross: [20, 80], faces: [220, 80], view: [34, 50], menu: [206, 50], lb: [30, 32], rb: [210, 32], lt: [30, 16], rt: [210, 16] }, body: c => round(c, 0, 40, 240, 108, 26), extra: c => { c.fillStyle = INK.dark; round(c, 66, 52, 108, 76, 5); c.fill(); c.fillStyle = INK.shade; round(c, 34, 98, 26, 26, 5); c.fill(); round(c, 180, 98, 26, 26, 5); c.fill() } },
}
const MID: P = [LEFT + (RIGHT - LEFT) / 2 - 120, MAP.top + 44]
const FACE_AT: Readonly<Record<'a' | 'b' | 'x' | 'y', P>> = { a: [0, 17], b: [17, 0], x: [-17, 0], y: [0, -17] }
const CROSS_AT: Readonly<Record<'up' | 'down' | 'left' | 'right', P>> = { up: [0, -12], down: [0, 12], left: [-12, 0], right: [12, 0] }
/** Where a part is on a gamepad's drawing. */
export function padSpot(kind: PadKind, part: PadPart): P {
  const { spots } = PADS[kind], small = kind === 'deck' ? 0.72 : 1
  const [on, off]: readonly [P, P] = part in FACE_AT ? [spots.faces, FACE_AT[part as 'a']] : part in CROSS_AT ? [spots.cross, CROSS_AT[part as 'up']] : part === 'l' ? [spots.ls, [0, 0]] : part === 'r' ? [spots.rs, [0, 0]] : [spots[part as 'ls'], [0, 0]]
  return [MID[0] + on[0] + off[0] * small, MID[1] + on[1] + off[1] * small]
}
/** While something is changed each row of a gamepad is a button beside its drawing, and the two sides are about even. */
function padRows(rows: readonly Row[], kind: PadKind): { row: Row; side: Side; rect: Rect }[] {
  const all = rows.map(row => ({ row, side: sideOf(row.pad![0]!), at: padSpot(kind, row.pad![0]!) })), most = Math.max(Math.ceil(rows.length / 2), 8)
  const by = (side: Side) => all.filter(one => one.side === side).sort((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0])
  const left = by('left'), right = by('right')
  while (left.length > most) right.push(left.pop()!)
  while (right.length > most) left.push(right.pop()!)
  return ([['left', left], ['right', right]] as const).flatMap(([side, mine]) => {
    const high = Math.min(34, (MAP.foot - MAP.top) / Math.max(1, mine.length)), start = MAP.top + (MAP.foot - MAP.top - mine.length * high) / 2
    return mine.map(({ row }, i) => ({ row, side, rect: { x: side === 'left' ? LEFT : RIGHT - COLUMN, y: start + i * high, width: COLUMN, height: high - 4 } }))
  })
}
const sideOf = (part: PadPart): Side => ['lt', 'lb', 'view', 'ls', 'l', 'up', 'down', 'left', 'right'].includes(part) ? 'left' : 'right'
/** Everything on the drawings that can be tapped while something is changed. */
function changeSpots(view: ControlsView): Spot[] {
  const { scheme, kind, now } = view, rows = rowsFor(view.place, scheme, now)
  if (scheme === 'pad') {
    const small = kind === 'deck' ? 0.72 : 1, stick = !view.change?.pick || STICKS.has(view.change.pick.standard), round = (part: PadPart, wide: number, high = wide, down = 0): Spot => { const [x, y] = padSpot(kind, part); return { x: x - wide / 2, y: y - high / 2 + down, width: wide, height: high, key: 'part-' + part } }
    return [
      ...padRows(rows, kind).filter(({ row }) => slots(view, row.act).length).map(({ row, rect }) => ({ ...rect, key: 'row-' + row.act })),
      ...(['a', 'b', 'x', 'y'] as const).map(part => round(part, 17 * small)), ...(['up', 'down', 'left', 'right'] as const).map(part => round(part, 12 * small)),
      ...(['lb', 'rb'] as const).map(part => round(part, 58 * (small < 1 ? 0.8 : 1), 16, 3)), ...(['lt', 'rt'] as const).map(part => round(part, 40 * (small < 1 ? 0.8 : 1), 17, -0.5)), ...(['view', 'menu'] as const).map(part => round(part, 18, 13)),
      round(stick ? 'ls' : 'l', small < 1 ? 18 : 34), round(stick ? 'rs' : 'r', small < 1 ? 18 : 34),
    ]
  }
  const { shown, rects } = keyRows(rows, scheme === 'mouse')
  return [
    ...shown.flatMap((row, i) => slots(view, row.act).length ? [{ ...rects[i]!, key: 'row-' + row.act }] : []),
    ...BOARD.filter(([code]) => KEYS.has(code)).map(([code]) => ({ ...keyRect(code, scheme === 'mouse'), key: 'part-' + code })),
  ]
}
function drawPad(c: C, kind: PadKind, rows: readonly Row[], view: ControlsView) {
  const shape = PADS[kind], { spots } = shape, small = kind === 'deck' ? 0.72 : 1, used = new Set(rows.flatMap(row => row.pad ?? []))
  const tone = (...parts: PadPart[]) => parts.some(part => used.has(part)) ? INK.lit : INK.shade
  const call = (row: Row): Call => {
    const parts = row.pad!, cross = parts.includes('up') && parts.includes('down'), at = parts[0]!
    const badges = [...parts.filter(part => !cross || !(part in CROSS_AT)).map(part => padLabel(kind, part)), ...(cross ? ['✚'] : [])].map(text => text.replace('Left stick', 'L').replace('Right stick', 'R'))
    const standard = placeMap(view.place.id).rows.find(({ act }) => act === row.act)?.pad ?? [], own = parts.filter(part => !cross || !(part in CROSS_AT)).map(part => part !== standard[parts.indexOf(part)])
    return { act: row.act, own, side: sideOf(at), at: padSpot(kind, at), round: at in FACE_AT ? 9.5 : at === 'ls' || at === 'rs' ? 13 : at in CROSS_AT ? 3 : 0, badges: at === 'ls' || at === 'rs' ? badges.map((text, i) => i ? text : at === 'ls' ? 'L stick' : 'R stick') : badges, text: words(row, 'pad') }
  }
  const laid: Laid[] = view.change ? padRows(rows, kind).map(({ row, side, rect }) => {
    const one = { ...call(row), side }, middle = rect.y + rect.height / 2, bend = side === 'left' ? LEFT + COLUMN + 16 : RIGHT - COLUMN - 18, far = Math.hypot(bend - one.at[0], middle - one.at[1]) || 1
    c.fillStyle = view.change!.pick?.act === row.act ? INK.on : slots(view, row.act).length ? INK.off : INK.plate; round(c, rect.x, rect.y, rect.width, rect.height, 6); c.fill()
    return { call: one, lines: [one.text], x: rect.x + 4, y: middle - 10, high: 20, bend, to: [one.at[0] + (bend - one.at[0]) / far * one.round, one.at[1] + (middle - one.at[1]) / far * one.round], wide: COLUMN - 8 }
  }) : lay(c, rows.map(call))
  c.save(); c.translate(...(MID as [number, number]))
  for (const [part, wide] of [['lt', 40], ['rt', 40], ['lb', 58], ['rb', 58]] as const) { const [x, y] = spots[part], high = part[1] === 't' ? 24 : 16, w = wide * (kind === 'deck' ? 0.8 : 1); c.fillStyle = tone(part); round(c, x - w / 2, y - high / 2 + 3, w, high, 7); c.fill(); c.strokeStyle = INK.ground; c.lineWidth = 2; c.stroke() }
  const shade = c.createLinearGradient(0, 40, 0, 180); shade.addColorStop(0, '#eef4f9'); shade.addColorStop(1, '#b3c4d3')
  c.fillStyle = shade; shape.body(c); c.fill(); c.strokeStyle = INK.ground; c.lineWidth = 2; c.stroke()
  shape.extra?.(c)
  c.restore(); drawLines(c, laid); c.save(); c.translate(...(MID as [number, number]))
  for (const stick of ['ls', 'rs'] as const) { const [x, y] = spots[stick], r = 19 * small; c.fillStyle = INK.dark; disc(c, x, y, r); c.fill(); c.fillStyle = tone(stick, stick === 'ls' ? 'l' : 'r'); disc(c, x, y, r * 0.68); c.fill(); c.strokeStyle = INK.dark; c.lineWidth = 1.5; disc(c, x, y, r * 0.45); c.stroke() }
  const [dx, dy] = spots.cross, arm = 18 * small, thick = 6 * small
  c.fillStyle = INK.dark; round(c, dx - arm - 1, dy - thick - 1, arm * 2 + 2, thick * 2 + 2, 3); c.fill(); round(c, dx - thick - 1, dy - arm - 1, thick * 2 + 2, arm * 2 + 2, 3); c.fill()
  for (const way of ['up', 'down', 'left', 'right'] as const) { const [ox, oy] = CROSS_AT[way]; c.fillStyle = used.has(way) ? INK.lit : '#4d6377'; disc(c, dx + ox * small, dy + oy * small, 4.2 * small); c.fill() }
  for (const face of ['a', 'b', 'x', 'y'] as const) {
    const [ox, oy] = FACE_AT[face], [x, y] = [spots.faces[0] + ox * small, spots.faces[1] + oy * small], mark = padLabel(kind, face), r = 9.5 * small
    c.fillStyle = used.has(face) ? INK.lit : INK.shade; disc(c, x, y, r); c.fill()
    c.fillStyle = c.strokeStyle = INK.dark; c.lineWidth = 1.8
    if (kind !== 'other') { if (SHAPES[mark]) SHAPES[mark]!(c, x, y, 4.2); else { c.font = font(Math.round(12 * small)); c.textAlign = 'center'; c.fillText(mark, x, y + 1) } }
  }
  for (const part of ['view', 'menu'] as const) { const [x, y] = spots[part]; c.fillStyle = tone(part); round(c, x - 7, y - 4, 14, 8, 4); c.fill() }
  c.restore()
  if (view.change?.pick) { const part = view.bindings.at(view.place.id, 'pad', view.change.pick.standard) as PadPart, [x, y] = padSpot(kind, part); c.strokeStyle = INK.gold; c.lineWidth = 3; disc(c, x, y, part in CROSS_AT ? 7 : 13 * small + 2); c.stroke() }
  drawWords(c, laid)
}

// --- motion controllers --------------------------------------------------------------------
/** The right one, in 110 x 210; the left is its mirror image. */
const MOTION_AT: Readonly<Record<'stick' | 'click' | 'trigger' | 'grip' | 'lower' | 'upper', P>> = { stick: [34, 60], click: [34, 60], upper: [60, 44], lower: [66, 66], trigger: [22, 22], grip: [30, 112] }
const HANDS_AT = { left: [LEFT + 188, MAP.top + 30] as P, right: [RIGHT - 188 - 110, MAP.top + 30] as P }
export function motionSpot(part: MotionPart): P {
  if (part === 'tablet-chord') return motionSpot('left-upper')
  const [side, what] = part.split('-') as ['left' | 'right', keyof typeof MOTION_AT], [x, y] = MOTION_AT[what], [ox, oy] = HANDS_AT[side]
  return [ox + (side === 'left' ? 110 - x : x), oy + y]
}
function drawMotion(c: C, rows: readonly Row[], now: HandsNow) {
  const parts = rows.map(row => motionParts(row, now)), used = new Set(parts.flat())
  const MARKS = { stick: 'Stick', click: 'Click', trigger: 'Trigger', grip: 'Grip' }
  // One line for a button, though more than one row may have it.
  const calls = new Map<string, Call & { said: string[] }>()
  rows.forEach((row, i) => { for (const part of parts[i]!) {
    const both = part === 'tablet-chord', side = both ? 'left' as const : part.startsWith('left') ? 'left' as const : 'right' as const, what = part.split('-')[1] as keyof typeof MOTION_AT
    const mark = both ? 'Y + L3' : what === 'upper' ? side === 'left' ? 'Y' : 'B' : what === 'lower' ? side === 'left' ? 'X' : 'A' : MARKS[what], had = calls.get(part)
    if (had) { had.said.push(words(row, 'motion')); had.text = had.said.join(' · ') } else calls.set(part, { side, at: motionSpot(part), round: what === 'stick' || both ? 11 : what === 'click' ? 4 : what === 'upper' || what === 'lower' ? 9 : 0, badges: [mark], text: words(row, 'motion'), said: [words(row, 'motion')] })
  } })
  const laid = lay(c, [...calls.values()])
  const on = (side: Side, what: keyof typeof MOTION_AT) => used.has(`${side}-${what}`) || (side === 'left' && (what === 'stick' || what === 'click' || what === 'upper') && used.has('tablet-chord'))
  const turned = (side: Side) => { c.translate(...(HANDS_AT[side] as [number, number])); if (side === 'left') { c.translate(110, 0); c.scale(-1, 1) } }
  for (const side of ['left', 'right'] as const) {
    c.save(); turned(side)
    // The trigger peeks out in front, the grip lies under the middle finger.
    c.fillStyle = on(side, 'trigger') ? INK.lit : INK.shade; round(c, 6, 4, 36, 40, 12); c.fill()
    const shade = c.createLinearGradient(0, 10, 60, 200); shade.addColorStop(0, '#eef4f9'); shade.addColorStop(1, '#a9bccd')
    c.fillStyle = shade; c.strokeStyle = INK.ground; c.lineWidth = 2
    c.beginPath(); c.moveTo(34, 92); c.bezierCurveTo(30, 130, 40, 178, 56, 200); c.bezierCurveTo(68, 210, 86, 202, 84, 186); c.bezierCurveTo(80, 150, 84, 120, 82, 88); c.closePath(); c.fill(); c.stroke()
    c.fillStyle = on(side, 'grip') ? INK.lit : INK.shade; round(c, 25, 98, 13, 34, 6); c.fill(); c.strokeStyle = INK.ground; c.stroke()
    c.fillStyle = shade; c.beginPath(); c.ellipse(50, 58, 42, 43, 0, 0, Math.PI * 2); c.fill(); c.stroke()
    c.restore()
  }
  drawLines(c, laid)
  for (const side of ['left', 'right'] as const) {
    c.save(); turned(side)
    c.fillStyle = INK.dark; disc(c, 34, 60, 17); c.fill(); c.fillStyle = on(side, 'stick') || on(side, 'click') ? INK.lit : INK.shade; disc(c, 34, 60, 11.5); c.fill()
    for (const what of ['upper', 'lower'] as const) { const [x, y] = MOTION_AT[what]; c.fillStyle = on(side, what) ? INK.lit : INK.shade; disc(c, x, y, 9); c.fill() }
    c.fillStyle = INK.dark; disc(c, 50, 88, 3.5); c.fill()
    c.restore()
    c.fillStyle = INK.dark; c.font = font(11); c.textAlign = 'center'
    for (const [what, mark] of [['upper', side === 'left' ? 'Y' : 'B'], ['lower', side === 'left' ? 'X' : 'A']] as const) { const [x, y] = motionSpot(`${side}-${what}`); c.fillText(mark, x, y + 1) }
  }
  drawWords(c, laid)
}

// --- bare hands -----------------------------------------------------------------------------
export type BareCard = { gesture: Gesture; said: readonly { hands: 'Left' | 'Right' | 'Both'; text: string }[] }
/** A card for each gesture that does something there, and what it does with each hand. */
export function bareCards(place: Place, now: HandsNow): BareCard[] {
  const all = place.rows.map(row => ({ row, parts: bareParts(place, row, now) }))
  return GESTURES.flatMap(gesture => {
    const of = (side: Side) => all.filter(({ parts }) => parts.includes(`${side}-${gesture}`)).map(({ row }) => gesture === 'swipe' && row.act !== 'scroll' ? 'Turn' : words(row, 'bare')).join(' · ')
    const left = of('left'), right = of('right')
    if (!left && !right) return []
    return [{ gesture, said: left === right ? [{ hands: 'Both' as const, text: left }] : [...(left ? [{ hands: 'Left' as const, text: left }] : []), ...(right ? [{ hands: 'Right' as const, text: right }] : [])] }]
  })
}
const GESTURE_WORDS: Readonly<Record<Gesture, string>> = { pinch: 'Pinch', pull: 'Pinch the air and pull', swipe: 'Swipe thumb along finger', fist: 'Make a fist', tap: 'Tap thumb on finger', palm: 'Palm up, touch the tablet' }
function drawBare(c: C, place: Place, now: HandsNow) {
  const cards = bareCards(place, now), wide = (RIGHT - LEFT - 12) / 2, lines = Math.max(2, Math.ceil(cards.length / 2)), high = Math.min(110, (MAP.foot - MAP.top - (lines - 1) * 8) / lines), start = MAP.top + (MAP.foot - MAP.top - lines * high - (lines - 1) * 8) / 2
  cards.forEach(({ gesture, said }, i) => {
    const x = LEFT + i % 2 * (wide + 12), y = start + Math.floor(i / 2) * (high + 8)
    c.fillStyle = INK.plate; round(c, x, y, wide, high, 12); c.fill()
    c.save(); c.translate(x + 49, y + high / 2); drawGesture(c, gesture); c.restore()
    c.textAlign = 'left'; c.font = font(15)
    const over = said.flatMap(({ hands, text }) => wrap(text => c.measureText(text).width, (hands === 'Both' ? '' : hands + ': ') + text, wide - 100)).slice(0, 4)
    let at = y + high / 2 - over.length * 8.5
    c.font = font(13, false); c.fillStyle = INK.dim; c.fillText(GESTURE_WORDS[gesture], x + 92, at, wide - 98)
    c.font = font(15); c.fillStyle = INK.text
    for (const text of over) { at += 17; c.fillText(text, x + 92, at, wide - 98) }
  })
}
/** A hand from the back, 70 across, round its middle. */
function drawGesture(c: C, gesture: Gesture) {
  const finger = (...points: P[]) => { c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.lineWidth = 10; c.strokeStyle = INK.plate; c.stroke(); c.lineWidth = 7.5; c.strokeStyle = INK.body; c.stroke() }
  const way = (x: number, y: number, turn: number) => { c.save(); c.translate(x, y); c.rotate(turn); c.fillStyle = INK.lit; c.beginPath(); c.moveTo(0, -7); c.lineTo(6, 2); c.lineTo(-6, 2); c.closePath(); c.fill(); c.restore() }
  c.lineCap = c.lineJoin = 'round'
  c.fillStyle = INK.shade; round(c, -2, 20, 20, 18, 6); c.fill()
  c.fillStyle = INK.body; round(c, -8, -2, 32, 30, 10); c.fill()
  if (gesture === 'palm') {
    finger([-3, 2], [-7, -24]); finger([4, 0], [3, -31]); finger([12, 0], [13, -29]); finger([20, 3], [23, -20]); finger([-4, 18], [-19, 4])
    c.fillStyle = INK.dark; round(c, 22, 12, 20, 26, 4); c.fill(); c.fillStyle = INK.lit; round(c, 24.5, 14.5, 15, 21, 2); c.fill()
    return
  }
  if (gesture === 'pinch' || gesture === 'pull') {
    finger([20, 3], [25, -15], [20, -21]); finger([12, 0], [15, -22], [9, -28]); finger([4, 0], [2, -24], [-5, -28])
    finger([-3, 2], [-13, -15], [-24, -9]); finger([-3, 18], [-18, 12], [-26, -2])
    c.fillStyle = INK.gold; disc(c, -26, -6, 5); c.fill()
    if (gesture === 'pull') { way(-26, -22, 0); way(-26, 16, Math.PI); way(-39, -4, -Math.PI / 2) }
    return
  }
  // Shut: the knuckles, and the thumb over them or on the first finger.
  for (const x of [20, 12.5, 5]) finger([x, 0], [x, 12])
  if (gesture === 'fist') { finger([-2.5, 0], [-2.5, 12]); finger([-6, 21], [10, 20]); return }
  finger([-2, 1], [-31, -3]); finger([-4, 18], [-14, 8], [-21, -2])
  c.fillStyle = INK.gold; disc(c, -21, -3, 4.5); c.fill()
  if (gesture === 'tap') { c.strokeStyle = INK.lit; c.lineWidth = 2.5; for (const r of [10, 15]) { c.beginPath(); c.arc(-21, -5, r, Math.PI * 1.15, Math.PI * 1.85); c.stroke() } } else { way(-31, -17, -Math.PI / 2); way(-9, -17, Math.PI / 2); c.strokeStyle = INK.lit; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-28, -17); c.lineTo(-12, -17); c.stroke() }
}

// --- the keyboard and the mouse --------------------------------------------------------------
type Key = readonly [code: string, x: number, y: number, wide: number, label?: string]
const line = (y: number, x: number, codes: string): Key[] => codes.split(' ').map((code, i) => [code.length === 1 ? (/\d/.test(code) ? 'Digit' : 'Key') + code : code, x + i, y, 1] as const)
/** In key widths, on five rows. */
const BOARD: readonly Key[] = [
  ['Escape', 0, 0, 1], ...line(0, 1, '1 2 3 4 5 6 7 8 9 0 Minus Equal'), ['Backspace', 13, 0, 2],
  ['Tab', 0, 1, 1.5, ''], ...line(1, 1.5, 'Q W E R T Y U I O P BracketLeft BracketRight'), ['Backslash', 13.5, 1, 1.5, '\\'],
  ['CapsLock', 0, 2, 1.8, ''], ...line(2, 1.8, 'A S D F G H J K L'), ['Semicolon', 10.8, 2, 1, ''], ['Quote', 11.8, 2, 1, ''], ['Enter', 12.8, 2, 2.2],
  ['ShiftLeft', 0, 3, 2.3], ...line(3, 2.3, 'Z X C V B N M Comma Period Slash'), ['ShiftRight', 12.3, 3, 2.7],
  ['ControlLeft', 0, 4, 1.4, ''], ['AltLeft', 1.4, 4, 1.4, ''], ['Space', 2.8, 4, 6.6], ['AltRight', 9.4, 4, 1.4, ''], ['ControlRight', 10.8, 4, 1.4, ''],
  ['PageUp', 15.4, 1, 1.5], ['PageDown', 16.9, 1, 1.5], ['ArrowUp', 16.4, 3, 1], ['ArrowLeft', 15.4, 4, 1], ['ArrowDown', 16.4, 4, 1], ['ArrowRight', 17.4, 4, 1],
]
export const BOARD_KEYS = BOARD.map(([code]) => code)
const BOARD_WIDE = 18.4
const boardOf = (mouse: boolean) => ({ wide: mouse ? 470 : RIGHT - LEFT, high: mouse ? 26 : 29 })
function keyRect(code: string, mouse: boolean): Rect {
  const [, x, y, w] = BOARD.find(key => key[0] === code)!, { wide, high } = boardOf(mouse), unit = wide / BOARD_WIDE
  return { x: LEFT + x * unit, y: MAP.top + 2 + y * high, width: w * unit, height: high }
}
/** The rows under the keyboard, and where each of them is. */
function keyRows(rows: readonly Row[], mouse: boolean): { shown: readonly Row[]; rects: Rect[] } {
  // The arrows only look round, which the mouse does better.
  const shown = mouse ? rows.map(row => mouseOnly(row) ? { ...row, keys: undefined } : row) : rows, top = MAP.top + 5 * boardOf(mouse).high + 12
  const columns = shown.length > 10 ? 3 : 2, each = Math.ceil(shown.length / columns), gap = Math.min(27, (MAP.foot + 3 - top) / each), across = (RIGHT - LEFT) / columns
  return { shown, rects: shown.map((_, i) => ({ x: LEFT + Math.floor(i / each) * across, y: top + i % each * gap, width: across, height: gap })) }
}
function drawKeys(c: C, rows: readonly Row[], mouse: boolean, view: ControlsView) {
  const { wide, high } = boardOf(mouse), unit = wide / BOARD_WIDE, hue = (i: number) => HUES[i % HUES.length]!, { shown, rects } = keyRows(rows, mouse), { change, bindings, place } = view
  const picked = change?.pick ? bindings.at(place.id, 'keys', change.pick.standard) : null, own = (code: string) => bindings.can(place.id, 'keys') && bindings.means(place.id, 'keys', code) !== code
  const tone = new Map<string, string>()
  shown.forEach((row, i) => { for (const code of row.keys ?? []) if (!tone.has(code)) tone.set(code, hue(i)) })
  for (const [code, x, y, w, label] of BOARD) {
    const lit = tone.get(code), left = LEFT + x * unit, top = MAP.top + 2 + y * high
    c.fillStyle = lit ?? '#1d3b56'; round(c, left + 1.5, top + 1.5, w * unit - 3, high - 3, 5); c.fill()
    if (lit && (code === picked || own(code))) { c.strokeStyle = code === picked ? INK.text : INK.gold; c.lineWidth = code === picked ? 3 : 2; c.stroke() }
    const name = (lit && !label ? undefined : label) ?? keyName(code)
    c.fillStyle = lit ? INK.dark : '#6f8fa8'; c.font = font(name.length > 2 ? 11 : 14); c.textAlign = 'center'
    c.fillText(name, left + w * unit / 2, top + high / 2 + 1, w * unit - 6)
  }
  if (mouse) {
    const on = (part: Row['mouse']) => { const i = shown.findIndex(row => row.mouse === part); return i < 0 ? INK.shade : hue(i) }
    const x = LEFT + wide + 74, y = MAP.top + 4
    c.fillStyle = '#d9e4ee'; round(c, x - 36, y + 4, 72, 118, 36); c.fill()
    c.save(); round(c, x - 36, y + 4, 72, 118, 36); c.clip()
    c.fillStyle = on('left'); c.fillRect(x - 36, y + 4, 35, 48); c.fillStyle = on('right'); c.fillRect(x + 1, y + 4, 35, 48); c.restore()
    c.fillStyle = INK.ground; round(c, x - 7, y + 14, 14, 30, 7); c.fill(); c.fillStyle = on('wheel'); round(c, x - 4.5, y + 18, 9, 22, 4.5); c.fill()
    const drag = shown.findIndex(row => row.mouse === 'drag')
    if (drag >= 0) { c.fillStyle = c.strokeStyle = hue(drag); arrows(c, x, y + 84, 24, 8) }
  }
  // What each colour does, with its keys written beside it.
  shown.forEach((row, i) => {
    const { x: left, y: over, width: across, height: gap } = rects[i]!, x = left + (change ? 5 : 0), y = over + gap / 2, marks = [...(mouse && row.mouse ? [{ left: 'Click', right: 'Right click', drag: 'Drag', wheel: 'Wheel' }[row.mouse]] : []), ...keyNames(row.keys ?? [])]
    if (change && slots(view, row.act).length) { c.fillStyle = change.pick?.act === row.act ? INK.on : INK.off; round(c, left, over + 1.5, across - 6, gap - 3, 6); c.fill() }
    let at = x
    c.font = font(12)
    for (const mark of marks.length > 5 ? [...marks.slice(0, 4), '…'] : marks) { const w = Math.max(17, c.measureText(mark).width + 8); c.fillStyle = hue(i); round(c, at, y - 8.5, w, 17, 4); c.fill(); c.fillStyle = INK.dark; c.textAlign = 'center'; c.fillText(mark, at + w / 2, y + 1); at += w + 3 }
    c.textAlign = 'left'; c.fillStyle = INK.text; c.font = font(14, false); c.fillText(words(row, mouse ? 'mouse' : 'keys'), at + 3, y + 1, left + across - at - (change ? 14 : 10))
  })
}
/** Four arrows from the middle: it may go any way. */
function arrows(c: C, x: number, y: number, far: number, head: number) {
  c.lineWidth = 3
  for (let i = 0; i < 4; i++) { c.save(); c.translate(x, y); c.rotate(i * Math.PI / 2); c.beginPath(); c.moveTo(0, -far * 0.35); c.lineTo(0, -far + head * 0.6); c.stroke(); c.beginPath(); c.moveTo(0, -far); c.lineTo(head * 0.7, -far + head); c.lineTo(-head * 0.7, -far + head); c.closePath(); c.fill(); c.restore() }
}

// --- fingers -----------------------------------------------------------------------------------
function drawTouch(c: C, rows: readonly Row[]) {
  const WORDS = { drag: 'One finger, pulled', two: 'Two fingers, up or down', tap: 'A tap', hold: 'A finger kept down', held: 'Under the picture, held', button: 'Under the picture', left: 'Left thumb, on its side', right: 'Right thumb, on its side', shown: 'The buttons shown' }
  const columns = 2, wide = (RIGHT - LEFT - 12) / columns, lines = Math.ceil(rows.length / columns), high = Math.min(132, (MAP.foot - MAP.top - (lines - 1) * 12) / lines), start = MAP.top + (MAP.foot - MAP.top - lines * high - (lines - 1) * 12) / 2
  rows.forEach((row, i) => {
    const x = LEFT + i % columns * (wide + 12), y = start + Math.floor(i / columns) * (high + 12), what = row.touch!, middle = y + high / 2
    c.fillStyle = INK.plate; round(c, x, y, wide, high, 12); c.fill()
    // A little tablet with a hill and a sky on it, and what the fingers do.
    c.save(); c.translate(x + 71, middle); const small = Math.min(1, (high - 10) / 82); c.scale(small, small); c.translate(-x - 71, -middle)
    c.fillStyle = INK.body; round(c, x + 12, middle - 41, 118, 82, 9); c.fill()
    c.save(); round(c, x + 18, middle - 35, 106, 70, 4); c.clip(); c.fillStyle = '#35607f'; c.fillRect(x + 18, middle - 35, 106, 70); c.fillStyle = '#2c7a63'; c.beginPath(); c.ellipse(x + 78, middle + 48, 90, 38, 0, 0, Math.PI * 2); c.fill(); c.restore()
    const at = x + 71
    c.fillStyle = c.strokeStyle = INK.lit
    if (what === 'held' || what === 'button') { c.fillStyle = INK.dark; c.fillRect(x + 18, middle + 9, 106, 26); c.fillStyle = INK.lit; round(c, at - (what === 'held' ? 48 : -2), middle + 13, 46, 18, 5); c.fill(); finger(c, at + (what === 'held' ? -25 : 25), middle + 22) }
    else if (what === 'left' || what === 'right') { const to = at + (what === 'left' ? -26 : 26); c.save(); c.setLineDash([4, 4]); c.lineWidth = 2; c.beginPath(); c.moveTo(at, middle - 33); c.lineTo(at, middle + 33); c.stroke(); c.restore(); arrows(c, to, middle, 23, 7); finger(c, to, middle) }
    else if (what === 'shown') { for (const [dx, dy, r] of [[22, 14, 11], [42, -4, 7], [40, 24, 7], [4, 24, 7], [22, -14, 7], [-44, -26, 5]] as const) { disc(c, at + dx, middle + dy, r); c.fill() } }
    else if (what === 'drag') { arrows(c, at, middle, 30, 9); finger(c, at, middle) }
    else if (what === 'two') { for (const dx of [-13, 13]) finger(c, at + dx, middle); c.fillStyle = c.strokeStyle = INK.lit; c.lineWidth = 3; for (const up of [-1, 1]) { c.beginPath(); c.moveTo(at, middle + up * 14); c.lineTo(at, middle + up * 24); c.stroke(); c.beginPath(); c.moveTo(at, middle + up * 32); c.lineTo(at + 7, middle + up * 23); c.lineTo(at - 7, middle + up * 23); c.closePath(); c.fill() } }
    else { c.lineWidth = 2.5; for (const r of what === 'hold' ? [15, 20, 25] : [18]) { disc(c, at, middle, r); c.stroke() } finger(c, at, middle) }
    c.restore()
    c.textAlign = 'left'; c.font = font(14, false); c.fillStyle = INK.dim; c.fillText(WORDS[what], x + 142, middle - 24, wide - 152)
    c.font = font(18); c.fillStyle = INK.text
    wrap(text => c.measureText(text).width, words(row, 'touch'), wide - 152).slice(0, 3).forEach((text, n) => c.fillText(text, x + 142, middle + n * 21, wide - 152))
  })
}
function finger(c: C, x: number, y: number) { c.fillStyle = INK.gold; disc(c, x, y, 10); c.fill(); c.strokeStyle = INK.dark; c.lineWidth = 2; c.stroke() }

/** The little picture on each scheme's own button, about 40 x 22 round the middle. */
function drawIcon(c: C, scheme: Scheme) {
  c.fillStyle = c.strokeStyle = INK.text; c.lineWidth = 2
  const board = (x: number, wide: number) => { round(c, x, -9, wide, 18, 3); c.stroke(); for (const [dx, dy] of [[4, -4], [9, -4], [14, -4], [4, 0], [9, 0], [14, 0]] as const) if (dx < wide - 3) c.fillRect(x + dx - 1, dy - 1, 3, 2); c.fillRect(x + 6, 4, wide - 12, 2) }
  if (scheme === 'motion') for (const side of [-1, 1]) { disc(c, side * 10, -4, 7); c.stroke(); disc(c, side * 10, -4, 2.5); c.fill(); round(c, side * 10 - 3, 3, 6, 9, 3); c.fill() }
  else if (scheme === 'touch') { round(c, -5, -11, 10, 18, 5); c.fill(); c.beginPath(); c.arc(0, -5, 11, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); round(c, -9, 2, 20, 9, 4); c.fill() }
  else if (scheme === 'keys') { round(c, -19, -9, 38, 18, 3); c.stroke(); for (let i = 0; i < 6; i++) for (const y of [-5, 0]) c.fillRect(-14.5 + i * 5.4, y - 1, 3, 2.4); c.fillRect(-9, 4, 18, 2.4) }
  else if (scheme === 'mouse') { board(-24, 26); round(c, 9, -11, 14, 22, 7); c.stroke(); c.fillRect(15, -8, 2, 6) }
  else { c.beginPath(); c.moveTo(-11, -8); c.lineTo(11, -8); c.bezierCurveTo(20, -8, 21, 4, 19, 9); c.bezierCurveTo(17, 13, 12, 10, 9, 4); c.lineTo(-9, 4); c.bezierCurveTo(-12, 10, -17, 13, -19, 9); c.bezierCurveTo(-21, 4, -20, -8, -11, -8); c.closePath(); c.stroke(); c.fillRect(-12, -3.5, 7, 2); c.fillRect(-9.5, -6, 2, 7); disc(c, 8, -2.5, 2.4); c.fill() }
}
