// Gamepads, and the keyboard by itself, on the page (Conductor holodeck/t-159). What a button
// does comes from the one table in controls.ts: it holds down the key that the keyboard has for
// the same thing, or presses the mouse's button at the middle of the picture, so whatever
// answers keys and clicks answers a gamepad, a new game as well. The sticks walk and look as
// far as they are pushed. Nothing here runs with a headset on, and nothing here needs Babylon.
import { PAD_BUTTONS, actOf, keysOf, padKind, placeMap } from './controls.ts'
import { bindings as shared } from './rebind.ts'
import type { Bindings, Device } from './rebind.ts'
import type { PadButton, PadKind, Place, PlaceId, Scheme } from './controls.ts'
import { Steps } from './tabletInput.ts'
import type { Point, Way } from './tabletInput.ts'

export type PadLike = { index: number; id: string; connected: boolean; mapping: string; axes: readonly number[]; buttons: readonly { pressed: boolean; value: number }[] }
export type PadNow = { kind: PadKind; id: string; down: ReadonlySet<PadButton>; walk: Point; look: Point }
const REST = 0.16
const names = Object.entries(PAD_BUTTONS) as [PadButton, number][]

/** A stick with its rest taken out, so that a worn one does not drift, and gentle near its middle. */
export function stickOf(x = 0, y = 0): Point {
  const far = Math.hypot(x, y)
  if (!(far > REST)) return { x: 0, y: 0 }
  const push = Math.min(1, (far - REST) / (0.95 - REST))
  return { x: x / far * push, y: y / far * push }
}
const touched = (pad: PadLike) => pad.buttons.some(button => button.pressed) || pad.axes.slice(0, 4).some(axis => Math.abs(axis) > 0.35)
/** The gamepad being played with: the one touched last. One the browser has no layout for is left alone, and `unknown` says so. */
export class PadReader {
  private who = -1
  unknown = false
  read(pads: readonly (PadLike | null)[]): PadNow | null {
    const here = pads.filter((pad): pad is PadLike => !!pad?.connected), known = here.filter(pad => pad.mapping === 'standard')
    this.unknown = !known.length && here.length > 0
    const pad = known.find(p => p.index === this.who && touched(p)) ?? known.find(touched) ?? known.find(p => p.index === this.who) ?? known[0]
    this.who = pad?.index ?? -1
    if (!pad) return null
    const down = new Set(names.filter(([, i]) => pad.buttons[i] && (pad.buttons[i]!.pressed || pad.buttons[i]!.value > 0.4)).map(([name]) => name))
    return { kind: padKind(pad.id), id: pad.id, down, walk: stickOf(pad.axes[0], pad.axes[1]), look: stickOf(pad.axes[2], pad.axes[3]) }
  }
}

/** What is pressed on it, as the standard buttons and sticks that it stands for in a place (rebind.ts). */
export function standard(bindings: Bindings, place: PlaceId, pad: PadNow): PadNow {
  if (!bindings.changed(place, 'pad')) return pad
  const crossed = bindings.means(place, 'pad', 'ls') === 'rs'
  return { ...pad, down: new Set([...pad.down].map(button => bindings.means(place, 'pad', button) as PadButton)), ...(crossed ? { walk: pad.look, look: pad.walk } : {}) }
}

export type Sends = { keys: Set<string>; left: boolean; right: boolean }
const DPAD = ['up', 'down', 'left', 'right'] as const
/**
 * The keys and mouse buttons that a gamepad holds down in a place. `spent` buttons were already
 * down as somebody came into it, and count for nothing until they are let go.
 */
export function sendsOf(place: Place, pad: PadNow, spent: ReadonlySet<PadButton> = new Set()): Sends {
  const sends: Sends = { keys: new Set(), left: false, right: false }
  if (place.own) return sends
  const on = (part: string) => pad.down.has(part as PadButton) && !spent.has(part as PadButton)
  for (const row of place.rows) {
    // A row on the cross is its four ways, below.
    const parts = row.pad?.includes('up') && row.pad.includes('down') ? row.pad.filter(part => !(DPAD as readonly string[]).includes(part)) : row.pad
    if (!parts?.some(on)) continue
    if (row.aims) sends[row.aims] = true
    else if (row.keys?.length) sends.keys.add(row.keys[0]!)
  }
  if (place.stickKeys) {
    const cross = place.rows.some(row => row.pad?.includes('up') && row.pad.includes('down')), { x, y } = pad.walk
    const ways = [y < -0.5, y > 0.5, x < -0.5, x > 0.5]
    place.stickKeys.forEach((code, i) => { if (ways[i] || (cross && on(DPAD[i]!))) sends.keys.add(code) })
  }
  return sends
}

/** `turn` is in radians, to the right and down; `walk` a push of a stick, to the right and ahead. */
export type PadEyes = { turn(yaw: number, tilt: number): void; walk(side: number, ahead: number): void }
export type PadHost = {
  place(): PlaceId
  /** The page's own eyes, while they are what is looked through and may be moved and turned. */
  eyes(): PadEyes | null
  /** What the table calls by name and no game listens for: the tablet, this map, playing and pausing, and so on. */
  act(name: string): boolean
  /** Somebody has chosen what to change on the map of the controls, and the next key, button or stick is the one it goes to. */
  asks?(): Device | 'stick' | null
  /** That one; null where they think better of it. */
  take?(device: Device, what: string | null): void
  /** The keys are being typed somewhere else: on the PC's own desktop. */
  typing?(): boolean
  /** The tablet beside the picture, worked without a mouse. */
  tablet: { step(way: Way | null): void; press(): void; tab(by: 1 | -1): void; scroll(tilt: number, seconds: number): void; list(by: 1 | -1): void; leave(): void }
}
/** Radians a second with the stick all the way over, or an arrow key down. */
const TURN = 2.5, TILT = 1.7

export class PadPlay {
  /** What was played with last, for the map that opens first. */
  used: Scheme = 'mouse'
  pad: PadNow | null = null
  /** The mouse button that is held at the middle now was not a tap at the ground. */
  middle = false
  private readonly reader = new PadReader()
  private readonly steps = new Steps()
  private readonly repeats = new Steps()
  private readonly keys = new Set<string>()
  /** Keys that press at the middle, while they are down. */
  private readonly aiming = new Set<string>()
  private sent: Sends = { keys: new Set(), left: false, right: false }
  private spent = new Set<PadButton>()
  private before: PlaceId = 'walk'
  private readonly undo: (() => void)[] = []

  private readonly canvas: HTMLCanvasElement
  private readonly ring: HTMLElement
  private readonly host: PadHost
  private readonly bindings: Bindings
  /** Keys that this class pressed itself: they are standard already. */
  private readonly ours = new WeakSet<Event>()
  /** What somebody's own keys are holding down in the place of others. */
  private readonly changed = new Map<string, { code: string; target: EventTarget }>()
  /** The gamepad's own buttons and sticks a frame ago. */
  private touched: ReadonlySet<string> = new Set()
  constructor(canvas: HTMLCanvasElement, face: HTMLElement, ring: HTMLElement, host: PadHost, bindings = shared) {
    this.canvas = canvas; this.ring = ring; this.host = host; this.bindings = bindings
    const on = <E extends Event>(target: EventTarget, type: string, act: (event: E) => void, options?: AddEventListenerOptions) => { target.addEventListener(type, act as EventListener, options); this.undo.push(() => target.removeEventListener(type, act as EventListener, options)) }
    if (matchMedia('(pointer: coarse)').matches) this.used = 'touch'
    // Before anybody else hears them.
    on<KeyboardEvent>(window, 'keydown', event => this.first(event, face), { capture: true })
    on<KeyboardEvent>(window, 'keyup', event => this.firstUp(event), { capture: true })
    on<KeyboardEvent>(canvas, 'keydown', event => this.key(event))
    on<KeyboardEvent>(window, 'keyup', event => this.keyUp(event.code))
    on(window, 'blur', () => { this.rest(); this.changed.clear() })
    on<KeyboardEvent>(face, 'keydown', event => this.faceKey(event))
    // A real hand on the mouse or the glass takes over from the ring in the middle.
    on<PointerEvent>(canvas, 'pointermove', event => { if (event.isTrusted && event.pointerType === 'mouse' && Math.abs(event.movementX) + Math.abs(event.movementY) > 2) this.used = 'mouse' })
    on<PointerEvent>(canvas, 'pointerdown', event => { if (event.isTrusted) this.used = event.pointerType === 'touch' ? 'touch' : 'mouse' }, { capture: true })
  }

  // --- keys that somebody has changed ------------------------------------------
  private first(event: KeyboardEvent, face: HTMLElement) {
    if (this.ours.has(event) || event.defaultPrevented) return
    const { code } = event, stop = () => { event.preventDefault(); event.stopImmediatePropagation() }, asks = this.host.asks?.()
    if (asks && code === 'Escape') { stop(); this.host.take?.(asks === 'keys' ? 'keys' : 'pad', null); return }
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (asks === 'keys') { stop(); if (!event.repeat) this.host.take?.('keys', code); return }
    if (this.host.typing?.()) return
    const target = event.target as HTMLElement, own = target === this.canvas || target === face || target.tagName === 'BODY'
    // A field is written in, and a button of the page's own is pressed by Enter and Space.
    if (!own && (/^(?:INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable || /^(?:Enter|Space|Tab|Arrow)/.test(code))) return
    const to = event.repeat && this.changed.get(code)?.code || this.bindings.means(this.host.place(), 'keys', code)
    if (to === code) return
    stop()
    this.changed.set(code, { code: to, target })
    this.tell(target, 'keydown', to, event)
  }
  private firstUp(event: KeyboardEvent) {
    if (this.ours.has(event)) return
    const held = this.changed.get(event.code)
    if (!held) return
    event.preventDefault(); event.stopImmediatePropagation()
    this.changed.delete(event.code)
    this.tell(held.target, 'keyup', held.code, event)
  }
  /** Presses or lets go of a key, as a keyboard would. `real` is the one that it stands in for. */
  private tell(target: EventTarget, type: 'keydown' | 'keyup', code: string, real?: KeyboardEvent, repeat = real?.repeat ?? false) {
    const event = new KeyboardEvent(type, { code, key: keyOf(code), bubbles: true, cancelable: true, repeat, shiftKey: real?.shiftKey ?? false })
    // The camera's own walk goes by the old numbers, which a made event has not got.
    if (real) { Object.defineProperty(event, 'keyCode', { value: NUMBERS[code] ?? (/^(?:Key|Digit).$/.test(code) ? code.charCodeAt(code.length - 1) : 0) }); if (real.isTrusted) this.hands.add(event) }
    this.ours.add(event)
    target.dispatchEvent(event)
  }
  /** Made for a key that a hand pressed. */
  private readonly hands = new WeakSet<Event>()
  private byHand(event: Event) { return event.isTrusted || this.hands.has(event) }

  // --- the keyboard ---------------------------------------------------------
  private key(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
    const place = placeMap(this.host.place()), { code } = event, row = place.rows.find(row => row.keys?.includes(code))
    if (!row || place.own) return
    // Off the couch Enter sits down, wherever it is looked at from.
    if (code === 'Enter' && this.canvas.dataset.zone === 'space-couch') return
    if (this.byHand(event) && (row.stick === 'look' || row.aims)) this.used = 'keys'
    if (row.stick) { this.keys.add(code); if (row.stick === 'look') event.preventDefault(); return }
    if (row.aims) {
      event.preventDefault()
      if (!event.repeat && !this.aiming.has(code)) { this.aiming.add(code); this.middles() }
      return
    }
    if (!event.repeat && this.host.act(row.act)) event.preventDefault()
  }
  private keyUp(code: string) {
    this.keys.delete(code)
    if (this.aiming.delete(code)) this.middles()
  }
  private faceKey(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const act = actOf('tablet', event.code), { tablet } = this.host
    if (!act) return
    event.preventDefault()
    if (this.byHand(event)) this.used = 'keys'
    if (act === 'move') tablet.step(({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as const)[event.code as 'ArrowUp'])
    else if (act === 'scroll-up' || act === 'scroll-down') tablet.list(act === 'scroll-up' ? -1 : 1)
    else if (event.repeat) return
    else if (act === 'choose') tablet.press()
    else if (act === 'tab-back' || act === 'tab-on') tablet.tab(act === 'tab-on' ? 1 : -1)
    else if (act === 'away') tablet.leave()
    else this.host.act(act)
  }

  // --- the mouse's buttons, at the middle of the picture ----------------------
  private pointer(type: 'pointerdown' | 'pointerup' | 'pointermove', button: number, buttons: number) {
    const box = this.canvas.getBoundingClientRect()
    this.canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button, buttons, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 }))
  }
  private held = { left: false, right: false }
  /** Holds each of the mouse's buttons down for as long as a key or a gamepad's button asks for it. */
  private middles() {
    for (const [side, button, bit] of [['left', 0, 1], ['right', 2, 2]] as const) {
      const want = this.sent[side] || [...this.aiming].some(code => placeMap(this.before).rows.some(row => row.aims === side && row.keys?.includes(code)))
      if (want === this.held[side]) continue
      this.held[side] = want
      this.pointer('pointermove', -1, 0)
      this.middle = true
      this.pointer(want ? 'pointerdown' : 'pointerup', button, want ? bit : 0)
      if (!want) this.middle = false
    }
  }

  // --- every frame ------------------------------------------------------------
  /** `away` while a headset is on or nobody is looking. */
  step(seconds: number, away: boolean) {
    const place = this.host.place()
    let pads: readonly (PadLike | null)[] = []
    // A page inside another may not be let near them.
    try { pads = navigator.getGamepads?.() ?? [] } catch { /* none then */ }
    const read = this.reader.read(pads), pad = this.pad = read && standard(this.bindings, place, read)
    if (away) { this.rest(); this.show(false); return }
    if (pad && (pad.down.size || pad.walk.x || pad.walk.y || pad.look.x || pad.look.y)) this.used = 'pad'
    if (place !== this.before) {
      // What is held from the place before does nothing here until it is let go.
      this.send({ keys: new Set(), left: false, right: false })
      this.aiming.clear(); this.keys.clear(); this.middles()
      this.spent = new Set(pad?.down); this.before = place
    }
    if (this.asked(read, place)) { this.show(this.ring.hidden === false); return }
    for (const button of this.spent) if (!pad?.down.has(button)) this.spent.delete(button)
    const map = placeMap(place)
    if (place === 'tablet') { if (pad) this.onTablet(pad, seconds) } else this.send(pad ? sendsOf(map, pad, this.spent) : { keys: new Set(), left: false, right: false })
    const eyes = map.own || place === 'tablet' ? null : this.host.eyes()
    if (eyes) this.moveEyes(eyes, map, pad, seconds)
    const ringed = (this.used === 'pad' || this.used === 'keys') && !map.own && place !== 'tablet' && place !== 'cube' && map.rows.some(row => row.aims)
    // What lies under the ring is told as it changes, so that things light up as under a mouse.
    if (ringed) this.pointer('pointermove', -1, (this.held.left ? 1 : 0) + (this.held.right ? 2 : 0))
    this.show(ringed)
  }
  /** The next button or stick is waited for: nothing else hears the gamepad until it is there. */
  private asked(read: PadNow | null, place: PlaceId): boolean {
    const far = ({ x, y }: Point) => Math.hypot(x, y) > 0.7, now = new Set<string>(read?.down)
    if (read && far(read.walk)) now.add('ls')
    if (read && far(read.look)) now.add('rs')
    const fresh = [...now].filter(what => !this.touched.has(what)), asks = this.host.asks?.()
    this.touched = now
    if (!asks || asks === 'keys' || !read) return false
    const what = fresh.find(what => (what === 'ls' || what === 'rs') === (asks === 'stick'))
    if (what) this.host.take?.('pad', what)
    // It is let go before it does anything, and by then it may be another one.
    this.spent = new Set(standard(this.bindings, place, read).down)
    return true
  }
  private moveEyes(eyes: PadEyes, map: Place, pad: PadNow | null, seconds: number) {
    const key = (i: number) => this.keys.has(keysOf(map.id, 'look')[i] ?? '') ? 1 : 0, dt = Math.min(seconds, 0.05)
    const turn = (pad?.look.x ?? 0) + key(3) - key(1), tilt = (pad?.look.y ?? 0) + key(2) - key(0)
    if (turn || tilt) eyes.turn(turn * TURN * dt, tilt * TILT * dt)
    // The keys W A S D walk by the camera's own input; a stick walks the same way, as far as it is pushed.
    if (pad && !map.stickKeys && (pad.walk.x || pad.walk.y)) eyes.walk(pad.walk.x, -pad.walk.y)
  }
  private onTablet(pad: PadNow, seconds: number) {
    const { tablet } = this.host, cross = { x: Number(pad.down.has('right')) - Number(pad.down.has('left')), y: Number(pad.down.has('down')) - Number(pad.down.has('up')) }
    const way = this.steps.step(cross.x || cross.y ? cross : pad.walk, performance.now())
    if (way) tablet.step(way)
    tablet.scroll(pad.look.y, seconds)
    for (const button of pad.down) {
      if (this.spent.has(button)) continue
      const row = placeMap('tablet').rows.find(row => row.pad?.includes(button))
      if (!row || row.act === 'move') continue
      this.spent.add(button)
      if (row.act === 'choose') tablet.press()
      else if (row.act === 'tab-back' || row.act === 'tab-on') tablet.tab(row.act === 'tab-on' ? 1 : -1)
      else if (row.act === 'away') { tablet.leave(); return }
      else this.host.act(row.act)
    }
  }
  /** Lets go of the keys that are no longer asked for and presses the new ones, as a keyboard would. */
  private send(next: Sends) {
    const was = this.sent
    this.sent = next
    const tell = (type: 'keydown' | 'keyup', code: string, repeat = false) => this.tell(this.canvas, type, code, undefined, repeat)
    for (const code of was.keys) if (!next.keys.has(code)) tell('keyup', code)
    for (const code of next.keys) if (!was.keys.has(code)) tell('keydown', code)
    if (this.before === 'cube') {
      // Its aim takes a step for each press, and goes on while an arrow is kept down.
      const way = this.repeats.step({ x: Number(next.keys.has('ArrowRight')) - Number(next.keys.has('ArrowLeft')), y: Number(next.keys.has('ArrowDown')) - Number(next.keys.has('ArrowUp')) }, performance.now()), code = way && ({ up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' } as const)[way]
      if (code && was.keys.has(code)) tell('keydown', code, true)
    }
    if (was.left !== next.left || was.right !== next.right) this.middles()
  }
  private rest() {
    this.keys.clear()
    if (this.sent.keys.size || this.sent.left || this.sent.right) this.send({ keys: new Set(), left: false, right: false })
    if (this.aiming.size) { this.aiming.clear(); this.middles() }
    if (this.pad) this.spent = new Set(this.pad.down)
  }
  private shown = ''
  private show(ringed: boolean) {
    if (this.ring.hidden === ringed) this.ring.hidden = !ringed
    const told = this.used + (this.pad ? ' ' + this.pad.kind : '')
    if (told !== this.shown) this.canvas.dataset.playedBy = this.shown = told
  }
  /** Something is plugged in that the browser has no layout for. */
  /** The stick is what walks them now. */
  get walking() { return !!this.pad && (this.pad.walk.x !== 0 || this.pad.walk.y !== 0) && this.before === this.host.place() && !placeMap(this.before).stickKeys && this.before !== 'tablet' }
  get stranger() { return this.reader.unknown }
  dispose() { this.rest(); for (const undo of this.undo) undo() }
}
const PLAIN: Readonly<Record<string, string>> = { Space: ' ', ShiftLeft: 'Shift', ShiftRight: 'Shift', Slash: '/', Comma: ',', Period: '.', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Semicolon: ';', Quote: "'" }
/** What a key writes or is called: `Enter` and `ArrowLeft` are their own names. */
const keyOf = (code: string) => PLAIN[code] ?? (/^(?:Key|Digit)/.test(code) ? code.slice(-1).toLowerCase() : code)
const NUMBERS: Readonly<Record<string, number>> = { Space: 32, Enter: 13, Escape: 27, Backspace: 8, Tab: 9, ShiftLeft: 16, ShiftRight: 16, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, PageUp: 33, PageDown: 34, Comma: 188, Period: 190, Slash: 191, Semicolon: 186, Quote: 222, BracketLeft: 219, Backslash: 220, BracketRight: 221, Minus: 189, Equal: 187 }
