import assert from 'node:assert/strict'
import test from 'node:test'
import { PAD_KINDS, PLACES, SCHEMES, actOf, bareParts, holds, keyNames, keysOf, motionParts, padKind, padLabel, placeMap, rowsFor } from '../apps/client/src/controls.ts'
import type { PadButton, PlaceId } from '../apps/client/src/controls.ts'
import { BOARD_KEYS, CONTROLS_BACK, ControlsPages, bareCards, controlsSpots, drawControls, motionSpot, padSpot } from '../apps/client/src/controlsMap.ts'
import type { ControlsNow } from '../apps/client/src/controlsMap.ts'
import { PadPlay, PadReader, sendsOf, stickOf } from '../apps/client/src/padPlay.ts'
import type { PadLike, PadNow } from '../apps/client/src/padPlay.ts'
import { PAD_BUTTONS } from '../apps/client/src/controls.ts'
import { Bindings, REBIND_KEY, parseMoves } from '../apps/client/src/rebind.ts'
import { WizPadReader } from '../apps/client/src/wizPad.ts'
import { TabletKeys } from '../apps/client/src/tabletKeys.ts'

const HANDS = { walk: 'left', tablet: 'left' } as const
const NOW: ControlsNow = { ...HANDS, place: 'walk', used: 'pad', pad: 'xbox', stranger: false, bare: false }
const held = (...down: PadButton[]): PadNow => ({ kind: 'xbox', id: '', down: new Set(down), walk: { x: 0, y: 0 }, look: { x: 0, y: 0 } })

test('nothing in a place is on one key, button or finger twice', () => {
  for (const place of PLACES) {
    assert.equal(new Set(place.rows.map(row => row.act)).size, place.rows.length, place.name + ': each thing to do is there once')
    for (const what of ['keys', 'pad'] as const) {
      const all = place.rows.flatMap(row => [...row[what] ?? []])
      assert.equal(new Set(all).size, all.length, `${place.name}: one ${what} does two things: ${all}`)
    }
    const mouse = place.rows.flatMap(row => row.mouse ?? []), touch = place.rows.flatMap(row => row.touch ?? [])
    assert.equal(new Set(mouse).size, mouse.length, place.name + ' mouse'); assert.equal(new Set(touch).size, touch.length, place.name + ' touch')
  }
})

test('a gamepad does everything that the keyboard does, but for the keys that pick one of many', () => {
  // What a gamepad has another way to: the next one along, or the middle of the picture.
  const without: Partial<Record<PlaceId, string[]>> = { city: ['pick', 'fire'], couch: ['on', 'answer'], tablet: ['scroll-up', 'scroll-down'], ward: ['turn'] }
  for (const place of PLACES.filter(place => !place.own)) assert.deepEqual(place.rows.filter(row => row.keys?.length && !row.pad?.length).map(row => row.act), without[place.id] ?? [], place.name)
})

test('each button holds down the key of what the map says it does, or clicks at the middle', () => {
  for (const place of PLACES.filter(place => !place.own && place.id !== 'tablet')) for (const row of place.rows) for (const part of row.pad ?? []) {
    if (part === 'ls' || part === 'rs') continue
    const { keys, left, right } = sendsOf(place, held(part))
    if (row.aims) { assert.ok(row.aims === 'left' ? left && !right : right && !left, `${place.name} ${part}`); assert.equal(keys.size, 0) }
    else { assert.equal(keys.size, 1, `${place.name} ${part}: ${[...keys]}`); assert.equal(actOf(place.id, [...keys][0]!), row.act) }
    assert.equal(sendsOf(place, held(part), new Set([part])).keys.size, 0, 'a button still down from the place before does nothing')
  }
  assert.deepEqual(sendsOf(placeMap('wizbattle'), held('a', 'rt')), { keys: new Set(), left: false, right: false }, 'WizBattle reads a gamepad by itself')
  const fly = { ...held(), walk: { x: 0.9, y: -0.9 } }
  assert.deepEqual([...sendsOf(placeMap('couch'), fly).keys].sort(), ['KeyD', 'KeyW'], 'the couch flies by the stick')
  assert.equal(sendsOf(placeMap('walk'), fly).keys.size, 0, 'walking is not by keys')
})

test('the game asks the same table', () => {
  assert.equal(actOf('city', 'KeyP'), 'deck'); assert.equal(actOf('walk', 'KeyP'), null)
  assert.ok(holds(new Set(['KeyQ']), 'city', 'down')); assert.ok(!holds(new Set(['KeyQ']), 'city', 'up'))
  assert.equal(keysOf('city', 'pick').length, 13); assert.equal(keysOf('city', 'fire').length, 3)
  assert.deepEqual(keyNames(keysOf('couch', 'answer')), ['1–8'])
})

test('the sticks on the motion map are the ones that were chosen', () => {
  const row = (act: string, place: PlaceId = 'walk') => placeMap(place).rows.find(row => row.act === act)!
  assert.deepEqual(motionParts(row('walk'), HANDS), ['left-stick']); assert.deepEqual(motionParts(row('teleport'), HANDS), ['right-stick'])
  const right = { walk: 'right', tablet: 'right' } as const, off = { walk: 'off', tablet: 'left' } as const
  assert.deepEqual(motionParts(row('walk'), right), ['right-stick']); assert.deepEqual(motionParts(row('move', 'tablet'), right), ['right-stick']); assert.deepEqual(motionParts(row('across', 'tablet'), right), ['left-grip'])
  assert.deepEqual(motionParts(row('walk'), off), []); assert.deepEqual(motionParts(row('teleport'), off), ['left-stick', 'right-stick'])
})

test('gamepads are told apart by what the browser calls them', () => {
  for (const [id, kind] of [
    ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'xbox'], ['Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', 'xbox'],
    ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'playstation'], ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', 'playstation'], ['Wireless Controller', 'playstation'],
    ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'switch'], ['Steam Deck Controller (STANDARD GAMEPAD Vendor: 28de Product: 1205)', 'deck'], ['8BitDo Ultimate (Vendor: 2dc8 Product: 3106)', 'other'],
  ] as const) assert.equal(padKind(id), kind, id)
  assert.equal(padLabel('xbox', 'a'), 'A'); assert.equal(padLabel('switch', 'a'), 'B', 'the lowest button of a Switch controller is its B'); assert.equal(padLabel('playstation', 'a'), 'cross')
})

const plugged = (index: number, id = 'xbox', mapping = 'standard') => ({ index, id, connected: true, mapping, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }) satisfies PadLike as PadLike & { axes: number[]; buttons: { pressed: boolean; value: number }[] }
test('of two gamepads the one touched last is played with, and one without a layout is left alone', () => {
  const reader = new PadReader(), one = plugged(0), two = plugged(1, 'Pro Controller 057e')
  assert.equal(reader.read([null, null]), null); assert.equal(reader.unknown, false)
  assert.equal(reader.read([one, two])!.kind, 'xbox')
  two.buttons[0]!.pressed = true
  assert.equal(reader.read([one, two])!.kind, 'switch'); two.buttons[0]!.pressed = false
  assert.equal(reader.read([one, two])!.kind, 'switch', 'and goes on being')
  assert.equal(reader.read([plugged(2, 'Old stick', '')]), null); assert.equal(reader.unknown, true)
  one.buttons[7]!.value = 0.6
  assert.ok(reader.read([one])!.down.has('rt'), 'a trigger is pulled before it is all the way in')
  assert.deepEqual(stickOf(0.1, 0.08), { x: 0, y: 0 }); assert.ok(stickOf(0.5, 0).x < 0.5); assert.equal(stickOf(0, -1).y, -1)
})

// ----- the drawings -----
/** Enough of a canvas to draw on: it remembers the words and how wide letters are, about. */
function paper() {
  const said: { text: string; x: number; y: number; wide: number }[] = [], moved: [number, number][] = [[0, 0]]
  const size = { font: '' }
  const wide = (text: string) => [...text].length * Number(/(\d+)px/.exec(size.font)?.[1] ?? 10) * 0.52
  const c = new Proxy({} as Record<string, unknown>, {
    get: (_, name) => name === 'measureText' ? (text: string) => ({ width: wide(text) }) : name === 'createLinearGradient' ? () => ({ addColorStop() {} })
      : name === 'save' ? () => moved.push([...moved.at(-1)!]) : name === 'restore' ? () => moved.pop() : name === 'translate' ? (x: number, y: number) => { moved.at(-1)![0] += x; moved.at(-1)![1] += y }
        : name === 'fillText' ? (text: string, x: number, y: number, most = Infinity) => said.push({ text, x: x + moved.at(-1)![0], y: y + moved.at(-1)![1], wide: Math.min(most, wide(text)) }) : () => {},
    set: (_, name, value) => { if (name === 'font') size.font = value; return true },
  })
  return { c: c as unknown as CanvasRenderingContext2D, said }
}
test('every map is drawn on the face, under the tabs, with all its words', () => {
  for (const place of PLACES) for (const used of SCHEMES) for (const pad of used === 'pad' ? PAD_KINDS : ['xbox'] as const) {
    const now = { ...NOW, place: place.id, used, pad }, view = new ControlsPages().view(now), { c, said } = paper(), name = `${place.name} ${used} ${pad}`
    assert.deepEqual([view.place.id, view.scheme, view.kind], [place.id, used, pad], 'it opens where they are, on what they hold')
    drawControls(c, view)
    for (const { text, x, y } of said) assert.ok(x >= 30 && x <= 740 && y >= 150 && y <= 508, `${name}: "${text}" at ${x}, ${y}`)
    const all = said.map(({ text }) => text).join(' ')
    for (const row of rowsFor(place, used, now)) for (const word of (row.say?.[used] ?? row.does).split(' ')) assert.ok(all.includes(word), `${name}: "${word}" of "${row.does}" is written`)
    if (used === 'pad' || used === 'motion') {
      const labels = said.filter(({ x, y }) => (x < 330 || x > 562) && y > 206 && x > 120).sort((a, b) => a.y - b.y)
      for (const side of [labels.filter(({ x }) => x < 330), labels.filter(({ x }) => x > 562)]) for (let i = 1; i < side.length; i++) assert.ok(Math.abs(side[i]!.y - side[i - 1]!.y) < 3 || side[i]!.y - side[i - 1]!.y > 14, `${name}: "${side[i]!.text}" lies on "${side[i - 1]!.text}"`)
    }
  }
})
test('bare hands have a card for each gesture, with what it does where they are', () => {
  const said = (place: PlaceId, now = NOW) => Object.fromEntries(bareCards(placeMap(place), now).map(({ gesture, said }) => [gesture, said.map(({ hands, text }) => hands + ': ' + text).join(' / ')]))
  assert.equal(said('walk').pull, 'Left: Walk / Right: Ahead: teleport · sideways: turn'); assert.equal(said('walk').swipe, 'Right: Turn')
  // Where triggers cast, the hand that walks only walks.
  assert.equal(said('city').pull, 'Left: Walk and steer'); assert.equal(said('city').pinch, 'Right: Attack / press a target'); assert.equal(said('city', { ...NOW, walk: 'right' }).pinch, 'Left: Utility / press a target')
  assert.equal(said('guns').pull, undefined); assert.equal(said('guns').pinch, 'Both: Shoot'); assert.equal(said('guns').palm, 'Both: Tablet · Hold: talk')
  assert.ok(!bareParts(placeMap('walk'), placeMap('walk').rows.find(row => row.act === 'controls')!, NOW).length, 'no stick to click')
  for (const place of PLACES) {
    const now = { ...NOW, place: place.id, used: 'motion' as const, bare: true }, view = new ControlsPages().view(now), { c, said } = paper(), cards = bareCards(place, now)
    assert.ok(cards.length >= 1 && cards.length <= 6, place.name)
    drawControls(c, view)
    for (const { text, x, y } of said) assert.ok(x >= 30 && x <= 740 && y >= 150 && y <= 508, `${place.name}: "${text}" at ${x}, ${y}`)
    const all = said.map(({ text }) => text).join(' ')
    for (const card of cards) for (const { text } of card.said) for (const word of text.split(' ')) assert.ok(all.includes(word), `${place.name}: "${word}" is written`)
  }
})
test('every key and button that does something is on the drawing', () => {
  for (const place of PLACES) for (const row of place.rows) {
    for (const code of row.keys ?? []) assert.ok(code === 'F9' || BOARD_KEYS.includes(code), code)
    for (const kind of PAD_KINDS) for (const part of row.pad ?? []) { const [x, y] = padSpot(kind, part); assert.ok(x > 300 && x < 566 && y > 206 && y < 470, `${kind} ${part}`) }
    for (const part of motionParts(row, HANDS)) { const [x, y] = motionSpot(part); assert.ok(x > 300 && x < 566 && y > 206 && y < 470, part) }
  }
})
test('the page is turned by its buttons, and what there is to press lies apart', () => {
  const pages = new ControlsPages(), middle = (key: string) => { const { x, y, width, height } = controlsSpots(pages.view(NOW)).find(spot => spot.key === key)!; return [x + width / 2, y + height / 2] as const }
  const spots = controlsSpots(pages.view(NOW))
  for (const [i, a] of spots.entries()) {
    assert.ok(a.x >= 32 && a.x + a.width <= 736 && a.y >= 150 && a.y + a.height <= 512, a.key)
    for (const b of spots.slice(i + 1)) assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, a.key + ' and ' + b.key)
  }
  assert.equal(pages.press(NOW, ...middle('kind')), 'turned'); assert.equal(pages.view(NOW).kind, 'playstation')
  pages.press(NOW, ...middle('place+1')); assert.equal(pages.view(NOW).place.id, 'tablet')
  pages.press(NOW, ...middle('place-1')); pages.press(NOW, ...middle('place-1')); assert.equal(pages.view(NOW).place.id, PLACES.at(-1)!.id, 'round to the last')
  pages.press(NOW, ...middle('scheme-motion')); assert.equal(pages.view(NOW).bare, false); pages.press(NOW, ...middle('kind')); assert.equal(pages.view(NOW).bare, true)
  pages.press(NOW, ...middle('scheme-touch')); assert.equal(pages.view(NOW).scheme, 'touch')
  assert.equal(pages.press(NOW, CONTROLS_BACK.x + 5, CONTROLS_BACK.y + 5), 'back'); assert.equal(pages.press(NOW, 400, 350), null)
  pages.open(); assert.deepEqual([pages.view(NOW).place.id, pages.view(NOW).scheme], ['walk', 'pad'])
})

// ----- played -----
class Key extends Event { code: string; key: string; repeat: boolean; ctrlKey = false; metaKey = false; altKey = false; constructor(type: string, of: { code: string; key?: string; repeat?: boolean; cancelable?: boolean }) { super(type, { cancelable: true }); this.code = of.code; this.key = of.key ?? ''; this.repeat = of.repeat ?? false } }
class Press extends Event { button: number; clientX: number; pointerType = 'mouse'; constructor(type: string, of: { button: number; clientX: number }) { super(type); this.button = of.button; this.clientX = of.clientX } }
function stage(t: test.TestContext, bindings = new Bindings(), more: { asks?(): 'keys' | 'pad' | 'stick' | null; take?(device: 'keys' | 'pad', what: string | null): void } = {}) {
  const pads: (PadLike | null)[] = [], world = Object.assign(new EventTarget(), { dataset: {} as Record<string, string>, getBoundingClientRect: () => ({ left: 100, top: 0, width: 800, height: 600 }) }), face = new EventTarget(), windowed = new EventTarget(), ring = { hidden: true }
  const put = (name: string, value: unknown) => { const was = Object.getOwnPropertyDescriptor(globalThis, name); Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); t.after(() => { if (was) Object.defineProperty(globalThis, name, was); else delete (globalThis as Record<string, unknown>)[name] }) }
  put('KeyboardEvent', Key); put('PointerEvent', Press); put('window', windowed); put('matchMedia', () => ({ matches: false })); put('navigator', { getGamepads: () => pads })
  const told: string[] = [], eyes = { yaw: 0, tilt: 0, walked: [0, 0] }
  for (const type of ['keydown', 'keyup']) world.addEventListener(type, event => { if (!(event as Key & { mine?: true }).mine) told.push(type.slice(3) + ' ' + (event as Key).code) })
  for (const type of ['pointerdown', 'pointerup']) world.addEventListener(type, event => { const { button, clientX } = event as Press; assert.equal(clientX, 500, 'at the middle of the picture'); told.push(type.slice(7) + ' ' + button) })
  const at = { place: 'walk' as PlaceId }, acts: string[] = [], tablet: string[] = []
  const play = new PadPlay(world as never, face as never, ring as never, {
    place: () => at.place, eyes: () => ({ turn: (yaw, tilt) => { eyes.yaw += yaw; eyes.tilt += tilt }, walk: (side, ahead) => { eyes.walked = [side, ahead] } }),
    act: name => { acts.push(name); return true },
    tablet: { step: way => tablet.push('step ' + way), press: () => tablet.push('press'), tab: by => tablet.push('tab ' + by), scroll: () => {}, list: by => tablet.push('list ' + by), leave: () => { tablet.push('leave'); at.place = 'walk' } },
    ...more,
  }, bindings)
  const take = (list: string[]) => list.splice(0), type = (target: EventTarget, code: string, up = false) => { const event = Object.assign(new Key(up ? 'keyup' : 'keydown', { code }), { mine: true }); target.dispatchEvent(event); return event }
  return { pads, play, at, told, acts, tablet, eyes, ring, take, world, face, windowed, type, frame: (away = false) => play.step(1 / 60, away) }
}
test('a gamepad walks, looks, presses, and holds the city\'s keys, and nothing stays down', t => {
  const { pads, play, at, told, acts, eyes, ring, take, frame, world } = stage(t), pad = plugged(0)
  frame(); assert.equal(ring.hidden, true, 'no ring for a mouse'); assert.equal(play.used, 'mouse')
  pads[0] = pad
  pad.axes.splice(0, 4, 0, -1, 1, 0); frame()
  assert.deepEqual(eyes.walked.map(v => v + 0), [0, 1]); assert.ok(eyes.yaw > 0.03 && eyes.yaw < 0.06); assert.equal(play.used, 'pad'); assert.equal(ring.hidden, false); assert.equal(world.dataset.playedBy, 'pad xbox')
  assert.equal(play.walking, true); pad.axes.fill(0); frame(); assert.equal(play.walking, false)
  const push = (button: PadButton, down: boolean) => { pad.buttons[PAD_BUTTONS[button]]!.pressed = down; frame() }
  push('a', true); assert.deepEqual(take(told), ['down 0']); frame(); assert.deepEqual(take(told), [], 'once'); push('a', false); assert.deepEqual(take(told), ['up 0'])
  push('x', true); push('x', false); assert.deepEqual(take(acts), ['play']); push('menu', true); push('menu', false); assert.deepEqual(take(acts), ['tablet']); take(told)
  at.place = 'city'; frame()
  push('a', true); push('lt', true); assert.deepEqual(take(told), ['down Space', 'down KeyF'])
  push('a', false); assert.deepEqual(take(told), ['up Space'])
  // Into another place with a button down: it is let go, and does nothing there until it is pressed again.
  at.place = 'guns'; frame(); assert.deepEqual(take(told), ['up KeyF']); frame(); assert.deepEqual(take(told), [])
  push('lt', false); push('lt', true); assert.deepEqual(take(told), ['down KeyC'])
  frame(true); assert.deepEqual(take(told), ['up KeyC'], 'a headset going on lets go of everything'); assert.equal(ring.hidden, true)
  frame(); assert.deepEqual(take(told), [], 'and what was held then stays let go')
})
test('the keyboard alone looks, presses what is in the middle, and works the tablet', t => {
  const { at, told, acts, tablet, eyes, take, frame, world, face, windowed, type } = stage(t)
  type(world, 'ArrowRight'); frame(); assert.ok(eyes.yaw > 0); type(windowed, 'ArrowRight', true); const yaw = eyes.yaw; frame(); assert.equal(eyes.yaw, yaw)
  type(world, 'KeyE'); assert.deepEqual(take(told), ['down 0']); type(windowed, 'KeyE', true); assert.deepEqual(take(told), ['up 0'])
  type(world, 'KeyM'); type(world, 'Slash'); type(world, 'Period'); assert.deepEqual(take(acts), ['tablet', 'controls', 'page-on'])
  world.dataset.zone = 'space-couch'; type(world, 'Enter'); assert.deepEqual(take(told), [], 'by the couch Enter sits down'); delete world.dataset.zone
  assert.equal(type(world, 'KeyW').defaultPrevented, false, 'the camera has its own keys')
  at.place = 'wizbattle'; type(world, 'KeyE'); type(world, 'KeyM'); assert.deepEqual([take(told), take(acts)], [[], []], 'WizBattle has the keys to itself')
  for (const code of ['ArrowDown', 'Enter', 'KeyE', 'KeyQ', 'PageDown', 'Escape']) type(face, code)
  assert.deepEqual(tablet, ['step down', 'press', 'tab 1', 'tab -1', 'list 1', 'leave'])
})
test('a gamepad on the tablet: each press once, and back out', t => {
  const { pads, at, told, tablet, take, frame } = stage(t), pad = plugged(0)
  pads[0] = pad; at.place = 'tablet'; frame()
  const push = (button: PadButton) => { pad.buttons[PAD_BUTTONS[button]]!.pressed = true; frame(); frame(); pad.buttons[PAD_BUTTONS[button]]!.pressed = false; frame() }
  push('down'); push('a'); push('rb'); push('b')
  assert.deepEqual(tablet, ['step down', 'press', 'tab 1', 'leave']); assert.deepEqual(take(told), [], 'and B did not press anything in the picture')
})
test('the highlight on the page\'s tablet goes where a thumbstick\'s would, and finds its place on a new page', () => {
  const pressed: [number, number][] = [], mark = { hidden: true, style: {} as Record<string, string> }
  let spots = [{ x: 32, y: 85, width: 98, height: 64, key: 'tab' }, { x: 32, y: 200, width: 100, height: 50, key: 'one' }, { x: 200, y: 200, width: 100, height: 50, key: 'two' }]
  const face = { focus() { (globalThis as { document?: unknown }).document = { activeElement: face } }, clientWidth: 384, clientHeight: 256, offsetLeft: 10, offsetTop: 10, dataset: {} as Record<string, string> }
  ;(globalThis as { document?: unknown }).document = { activeElement: null }
  const keys = new TabletKeys({ face: face as never, page: () => 'powers', wall: () => undefined, spots: () => spots, press: (x, y) => { pressed.push([x, y]) }, tab: () => true, list: () => true, reveal() {}, scroll() {} }, mark as never, () => {})
  keys.update(true); assert.equal(mark.hidden, true)
  keys.take(); keys.update(true); assert.equal(face.dataset.on, 'one', 'it begins under the tabs'); assert.deepEqual(mark.style, { left: '26px', top: '110px', width: '50px', height: '25px' })
  keys.step('right'); keys.press(); assert.deepEqual(pressed, [[250, 225]])
  spots = [{ x: 210, y: 210, width: 80, height: 40, key: 'new' }]; keys.update(true); assert.equal(face.dataset.on, 'new')
  keys.update(false); assert.equal(mark.hidden, true, 'a mouse needs no mark')
  delete (globalThis as { document?: unknown }).document
})

// ----- changed -----
const shelf = () => { const kept = new Map<string, string>(); return { kept, getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value) } } }
test('a change is a trade: nothing is ever on two keys, and nothing on none', () => {
  const store = shelf(), mine = new Bindings(store)
  assert.deepEqual(mine.map(placeMap('city')), placeMap('city'))
  const moved = mine.move('city', 'keys', 'Space', 'KeyB')!
  assert.equal(moved.other!.row.act, 'big'); assert.equal(mine.means('city', 'keys', 'KeyB'), 'Space'); assert.equal(mine.means('city', 'keys', 'Space'), 'KeyB'); assert.equal(mine.means('walk', 'keys', 'KeyB'), 'KeyB', 'nowhere else')
  mine.move('city', 'keys', 'Space', 'KeyJ')
  assert.equal(mine.row('city', 'keys', 'KeyB'), undefined, 'let go of, for something else'); assert.equal(mine.at('city', 'keys', 'KeyB'), 'Space')
  // A few hundred changes, anyhow: every place still has everything it had, once.
  let seed = 7
  const any = <T,>(list: readonly T[]) => list[(seed = seed * 48271 % 2147483647) % list.length]!
  for (let i = 0; i < 600; i++) {
    const device = any(['keys', 'pad'] as const), place = any(PLACES), what = any(place.rows.flatMap(row => [...row[device] ?? []]).concat('KeyA')), to = any(device === 'keys' ? BOARD_KEYS : [...Object.keys(PAD_BUTTONS), 'ls', 'rs'])
    mine.move(place.id, device, what, to)
  }
  for (const place of PLACES) for (const device of ['keys', 'pad'] as const) {
    const before = place.rows.flatMap(row => [...row[device] ?? []]), after = mine.map(place).rows.flatMap(row => [...row[device] ?? []])
    assert.equal(after.length, before.length); assert.equal(new Set(after).size, after.length, `${place.name} ${device}: ${after}`)
    before.forEach((what, i) => assert.equal(mine.means(place.id, device, after[i]!), what))
    if (device === 'pad') for (const row of mine.map(place).rows) for (const part of row.pad ?? []) assert.equal(part === 'ls' || part === 'rs', !!placeMap(place.id).rows.find(({ act }) => act === row.act)!.pad!.some(own => own === 'ls' || own === 'rs') && (part === 'ls' || part === 'rs'))
  }
  // Kept on the device, and back again.
  const again = new Bindings(store)
  for (const place of PLACES) assert.deepEqual(again.map(place), mine.map(place))
  again.reset('city', 'keys'); assert.equal(again.changed('city', 'keys'), false); assert.equal(again.any('keys'), true); again.reset(null, 'keys'); again.reset(null, 'pad')
  for (const place of PLACES) assert.equal(new Bindings(store).map(place), place, 'the standard ones')
})
test('what cannot be is left alone: a key of the browser\'s own, a stick for a button, and a game with keys of its own', () => {
  const mine = new Bindings()
  for (const [place, device, what, to] of [['city', 'keys', 'Space', 'Escape'], ['city', 'keys', 'Space', 'ControlLeft'], ['city', 'keys', 'Space', 'F5'], ['couch', 'keys', 'Escape', 'KeyJ'], ['city', 'pad', 'a', 'rs'], ['city', 'pad', 'ls', 'a'], ['city', 'keys', 'KeyJ', 'KeyU'], ['wizbattle', 'keys', 'KeyF', 'KeyJ'], ['screen', 'keys', 'Enter', 'KeyJ']] as const) assert.equal(mine.move(place, device, what, to), null, `${place} ${what} ${to}`)
  assert.equal(mine.any('keys') || mine.any('pad'), false)
  // What was kept by hand: only trades that hold.
  const kept = parseMoves({ keys: { city: { Space: 'KeyB', KeyB: 'Space' }, walk: { KeyM: 'KeyJ' }, guns: { KeyC: 'Escape', Escape: 'KeyC' }, toys: { KeyT: 'KeyG', KeyG: 'KeyT' }, hunt: 7 }, pad: { city: { a: 'ls', ls: 'a' }, walk: { a: 'b', b: 'x', x: 'a' } } })
  assert.deepEqual([...kept.keys.keys()], ['city']); assert.deepEqual([...kept.pad.keys()], ['walk'])
  for (const raw of [null, 3, 'x', [], { keys: [] }]) assert.equal(parseMoves(raw).keys.size, 0)
  assert.equal(new Bindings({ getItem: () => '{', setItem: () => { throw new Error('full') } }).move('city', 'keys', 'Space', 'KeyJ')!.to, 'KeyJ', 'for this visit')
})
test('what is the same everywhere goes along, but takes nothing of another place\'s own', () => {
  const mine = new Bindings(), moved = mine.move('walk', 'keys', 'KeyM', 'KeyJ')!
  assert.ok(moved.along >= 5); assert.equal(mine.at('city', 'keys', 'KeyM'), 'KeyJ'); assert.equal(mine.means('tablet', 'keys', 'KeyJ'), 'KeyM', 'and puts it away again'); assert.equal(mine.at('toys', 'keys', 'KeyM'), 'KeyJ')
  assert.equal(mine.at('stage', 'keys', 'KeyM'), 'KeyM', 'J strikes there')
  mine.move('toys', 'keys', 'KeyW', 'KeyI')
  assert.equal(mine.at('walk', 'keys', 'KeyW'), 'KeyI'); assert.equal(mine.at('couch', 'keys', 'KeyW'), 'KeyI'); assert.equal(mine.at('ward', 'keys', 'KeyW'), 'KeyI')
  assert.equal(mine.words('guns', 'Hold C to get down, R to load. A gun. I say WASD.'), 'Hold C to get down, R to load. A gun. I say IASD.')
  mine.move('guns', 'keys', 'KeyC', 'ShiftLeft'); assert.equal(mine.words('guns', 'Hold C to get down.'), 'Hold Shift to get down.'); assert.equal(mine.words('city', 'Hold C'), 'Hold C')
})
test('a changed key is the standard one to whatever listens, down and up', t => {
  const mine = new Bindings(), { at, told, take, tablet, acts, world, face, windowed, frame } = stage(t, mine)
  // As a page would: the window first, then what it is pressed on, unless the window kept it.
  const key = (target: EventTarget, code: string, up = false, more = {}) => { const event = Object.assign(new Key(up ? 'keyup' : 'keydown', { code }), more); Object.defineProperty(event, 'target', { value: target, configurable: true }); windowed.dispatchEvent(event); if (event.defaultPrevented) return false; const plain = Object.assign(new Key(up ? 'keyup' : 'keydown', { code }), { mine: true }); target.dispatchEvent(plain); return true }
  at.place = 'city'; mine.move('city', 'keys', 'Space', 'KeyJ'); frame()
  const heard: Key[] = []; world.addEventListener('keydown', event => heard.push(event as Key))
  key(world, 'KeyJ'); assert.deepEqual(take(told), ['down Space']); assert.equal(heard.at(-1)!.key, ' '); assert.equal((heard.at(-1) as unknown as { keyCode: number }).keyCode, 32)
  mine.reset(null, 'keys'); key(world, 'KeyJ', true); assert.deepEqual(take(told), ['up Space'], 'let go as it was pressed, whatever has changed since')
  mine.move('city', 'keys', 'KeyW', 'KeyI'); key(world, 'KeyI'); assert.equal((heard.at(-1) as unknown as { keyCode: number }).keyCode, 87, 'the camera walks by the numbers'); key(world, 'KeyI', true); take(told)
  assert.equal(key(world, 'KeyI', false, { ctrlKey: true }), true, 'a shortcut is left alone'); assert.equal(key(Object.assign(new EventTarget(), { tagName: 'INPUT' }), 'KeyI'), true, 'and so is writing')
  at.place = 'walk'; mine.move('walk', 'keys', 'KeyM', 'Tab'); take(acts); key(world, 'Tab'); assert.deepEqual(take(acts), ['tablet'])
  at.place = 'tablet'; key(face, 'Tab'); assert.deepEqual(tablet, ['leave'])
})
test('a changed button or stick does the other\'s work, on the page and in WizBattle', t => {
  const mine = new Bindings(), { pads, at, told, eyes, take, frame } = stage(t, mine), pad = plugged(0)
  pads[0] = pad; at.place = 'city'; mine.move('city', 'pad', 'a', 'y'); frame()
  const push = (button: PadButton, down: boolean) => { pad.buttons[PAD_BUTTONS[button]]!.pressed = down; frame() }
  push('y', true); assert.deepEqual(take(told), ['down Space']); push('y', false); push('a', true); push('a', false); assert.deepEqual(take(told), ['up Space', 'down KeyB', 'up KeyB'])
  assert.ok(mine.move('city', 'pad', 'ls', 'rs')!.along > 3)
  pad.axes.splice(0, 4, 0, 0, 0, -1); frame(); assert.deepEqual(eyes.walked.map(v => v + 0), [0, 1], 'the right stick walks')
  const wiz = new WizPadReader(mine), one = plugged(0)
  assert.equal(mine.at('wizbattle', 'pad', 'ls'), 'rs'); mine.move('wizbattle', 'pad', 'rt', 'rb')
  one.axes.splice(0, 4, 0, 0, 1, 0); one.buttons[PAD_BUTTONS.rb]!.pressed = true
  const read = wiz.read([one])!; assert.equal(read.move[0], 1); assert.equal(read.look[0], 0); assert.equal(read.fire, true); assert.equal(read.plant, false)
  one.buttons[PAD_BUTTONS.rb]!.pressed = false; one.buttons[PAD_BUTTONS.x]!.pressed = true; assert.equal(wiz.read([one])!.card, 0, 'a card stays with its own button')
})
test('the next key, button or stick is the one, and it does nothing else', t => {
  const asked = { now: null as 'keys' | 'pad' | 'stick' | null }, taken: string[] = [], { pads, at, windowed, told, tablet, frame, take, face } = stage(t, new Bindings(), { asks: () => asked.now, take: (device, what) => { taken.push(device + ' ' + what); asked.now = null } }), pad = plugged(0)
  pads[0] = pad; at.place = 'tablet'; frame()
  const push = (button: PadButton, down: boolean) => { pad.buttons[PAD_BUTTONS[button]]!.pressed = down; frame() }, key = (code: string) => { const event = new Key('keydown', { code }); Object.defineProperty(event, 'target', { value: face }); windowed.dispatchEvent(event); return event.defaultPrevented }
  push('a', true); assert.deepEqual(take(tablet), ['press']); asked.now = 'pad'; frame(); assert.deepEqual(taken, [], 'the press that asked is not the answer'); push('a', false)
  push('b', true); assert.deepEqual(take(taken), ['pad b']); frame(); push('b', false); assert.deepEqual(take(tablet), [], 'and it put nothing away')
  asked.now = 'stick'; push('x', true); push('x', false); assert.deepEqual(taken, []); pad.axes[0] = 1; frame(); assert.deepEqual(take(taken), ['pad ls']); pad.axes[0] = 0; frame()
  asked.now = 'keys'; assert.equal(key('KeyJ'), true); assert.deepEqual(take(taken), ['keys KeyJ']); asked.now = 'pad'; assert.equal(key('KeyJ'), false); assert.equal(key('Escape'), true); assert.deepEqual(take(taken), ['pad null'])
  assert.deepEqual(take(told), [])
})
test('the page gives a control another key: chosen, pressed, shown, and put back', () => {
  const mine = new Bindings(), pages = new ControlsPages(mine), press = (now: ControlsNow, key: string) => { const spot = controlsSpots(pages.view(now)).find(spot => spot.key === key); assert.ok(spot, key); return pages.press(now, spot.x + spot.width / 2, spot.y + spot.height / 2) }, has = (now: ControlsNow, key: string) => controlsSpots(pages.view(now)).some(spot => spot.key === key)
  const city: ControlsNow = { ...NOW, place: 'city', used: 'keys' }, says = (now: ControlsNow) => pages.view(now).change?.say
  assert.equal(has(city, 'row-up'), false); press(city, 'change'); assert.equal(pages.asks(city), null); assert.equal(has(city, 'reset'), false)
  press(city, 'row-up'); assert.equal(pages.asks(city), 'keys'); assert.equal(says(city), 'Jump is on Space. Press the new key, or tap it on the picture.')
  press(city, 'row-up'); assert.match(says(city)!, /^Jump is on E\./, 'pressed again, its other key'); press(city, 'row-up')
  pages.take(city, 'keys', 'F5'); assert.equal(says(city), 'That key can’t be used for that. Press another key.'); assert.equal(pages.asks(city), 'keys')
  pages.take(city, 'keys', 'KeyB'); assert.equal(says(city), 'Jump is on B now. Big power took Space.'); assert.equal(pages.asks(city), null)
  press(city, 'part-KeyB'); assert.match(says(city)!, /^Jump is on B\./); press(city, 'part-KeyJ'); assert.equal(says(city), 'Jump is on J now.', 'by the picture alone')
  press(city, 'row-up'); assert.ok(pages.drop()); assert.equal(pages.asks(city), null); assert.equal(pages.drop(), false)
  press(city, 'row-walk'); assert.match(says(city)!, /^Walk and steer: ahead is on W/)
  press(city, 'place+1'); assert.equal(pages.asks(city), null); assert.ok(pages.view(city).change, 'goes on in the next place'); press(city, 'place-1')
  press(city, 'reset'); assert.equal(mine.changed('city', 'keys'), false)
  const pad: ControlsNow = { ...NOW, place: 'city' }
  press(pad, 'scheme-pad'); press(pad, 'row-look'); assert.equal(pages.asks(pad), 'stick'); pages.take(pad, 'pad', 'ls'); assert.match(says(pad)!, /^Look round is on the left stick now, in other places too\. Walk and steer took the right stick\./)
  press(pad, 'reset'); assert.match(says(pad)!, /here/); assert.equal(mine.any('pad'), true); press(pad, 'reset'); assert.equal(mine.any('pad'), false)
  press(pad, 'change'); assert.equal(pages.view(pad).change, null); press(pad, 'scheme-touch'); assert.equal(has(pad, 'change'), false)
  for (const place of ['wizbattle', 'screen'] as const) { pages.open(); assert.equal(has({ ...city, place }, 'change'), false, place); assert.equal(has({ ...pad, place }, 'change'), true, place) }
})
test('while something is changed every map still fits, and what there is to press lies apart', () => {
  const mine = new Bindings()
  for (const [what, to] of [['a', 'left'], ['lt', 'down'], ['y', 'l'], ['rb', 'up']] as const) mine.move('city', 'pad', what, to)
  for (const place of PLACES) for (const used of ['keys', 'mouse', 'pad'] as const) for (const pad of used === 'pad' ? PAD_KINDS : ['xbox'] as const) {
    const now = { ...NOW, place: place.id, used, pad }, pages = new ControlsPages(mine), name = `${place.name} ${used} ${pad}`, change = controlsSpots(pages.view(now)).find(spot => spot.key === 'change')
    if (!change) { assert.ok(used !== 'pad' && (place.id === 'wizbattle' || place.id === 'screen'), name); continue }
    pages.press(now, change.x + 5, change.y + 5)
    const pick = controlsSpots(pages.view(now)).find(spot => spot.key.startsWith('row-'))!
    for (const picked of [false, true]) {
      if (picked) pages.press(now, pick.x + 5, pick.y + 5)
      const view = pages.view(now), spots = controlsSpots(view), { c, said } = paper()
      for (const [i, a] of spots.entries()) {
        assert.ok(a.x >= 32 && a.x + a.width <= 736.5 && a.y >= 150 && a.y + a.height <= 512, `${name}: ${a.key}`)
        for (const b of spots.slice(i + 1)) assert.ok(a.x + a.width <= b.x + 0.01 || b.x + b.width <= a.x + 0.01 || a.y + a.height <= b.y + 0.01 || b.y + b.height <= a.y + 0.01, `${name}: ${a.key} and ${b.key}`)
      }
      drawControls(c, view)
      for (const { text, x, y } of said) assert.ok(x >= 30 && x <= 740 && y >= 150 && y <= 508, `${name}: "${text}" at ${x}, ${y}`)
      assert.ok(said.some(({ text }) => text === view.change!.say), name)
    }
  }
})

test('motion power map keeps the tablet and each power on the intended input', () => {
  const place = placeMap('city')
  const parts = (act: string) => motionParts(place.rows.find(row => row.act === act)!, NOW)
  assert.deepEqual(parts('tablet'), ['left-click', 'right-click'])
  assert.deepEqual(parts('use'), ['right-trigger'])
  assert.deepEqual(parts('utility'), ['left-trigger'])
  assert.deepEqual(parts('line'), ['left-grip', 'right-grip'])
  assert.deepEqual(parts('deck'), ['left-lower'])
  assert.deepEqual(parts('big'), ['right-upper'])
})
