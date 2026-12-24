import assert from 'node:assert/strict'
import test from 'node:test'
import { MOVE_BUTTON, PowerButtons, forTouch } from '../apps/client/src/powerButtons.ts'
import type { PowerButtonState } from '../apps/client/src/powerButtons.ts'
import { MOVE_ORDER } from '../packages/superfamous/moves.ts'
import { ACT_ORDER, SLOT_OF } from '../packages/superfamous/slots.ts'

const button = () => Object.assign(new EventTarget(), { hidden: true, textContent: '', attributes: {} as Record<string, string>, setAttribute(name: string, value: string) { this.attributes[name] = value }, setPointerCapture() {} })
const press = (target: EventTarget, name: string) => target.dispatchEvent(Object.assign(new Event(name), { pointerId: 2 }))

test('the page\'s button holds the key of the chosen way to move, and lets go of the same key', () => {
  const own = globalThis as { window?: EventTarget }, before = own.window
  own.window = new EventTarget()
  try {
    const go = button(), big = button(), keys = new Set<string>()
    let state: PowerButtonState | null = null, used = 0
    const both = new PowerButtons(go as never, big as never, keys, () => state, () => { used++ })
    both.update(); press(go, 'pointerdown')
    assert.ok(go.hidden && !keys.size, 'nothing to hold away from the city')
    for (const move of Object.keys(MOVE_BUTTON) as (keyof typeof MOVE_BUTTON)[]) {
      state = { move, big: 'BEAST MODE', on: false, charge: 1 }; both.update()
      press(go, 'pointerdown'); assert.deepEqual([...keys], [MOVE_BUTTON[move].key])
      // Another choice while it is held does not leave the first key down.
      state = { move: 'swing', big: 'BEAST MODE', on: true, charge: 1 }; press(go, 'pointerup'); assert.equal(keys.size, 0)
    }
    both.update()
    assert.equal(go.textContent, 'Hold: swing'); assert.equal(big.textContent, 'Beast mode'); assert.equal(big.attributes['aria-pressed'], 'true')
    press(big, 'click'); assert.equal(used, 1)
    press(go, 'pointerdown'); state = null; both.update()
    assert.ok(go.hidden && big.hidden && !keys.size, 'out of the city, and nothing stays held')
  } finally { own.window = before }
})

test('with fingers and no keys the tab names no key for any power', () => {
  const slot = { name: 'x', by: 'Keys 1 to 5' }, ids = [...MOVE_ORDER, ...ACT_ORDER]
  const view = { cards: ids.map(id => ({ id, name: id.toUpperCase(), color: '#fff', slot: id in SLOT_OF ? SLOT_OF[id as 'magic'] : 'mobility' as const, picked: false, hidden: false })), slots: { mobility: slot, attack: slot, utility: slot, big: slot }, how: 'Hold Space.', works: true }
  for (const id of ids) { const touch = forTouch(view, id); assert.match(touch.how, new RegExp('^' + id.toUpperCase() + ': .{12}')); assert.doesNotMatch(JSON.stringify([touch.how, touch.slots]), /Key|Space|Click|Shift/) }
})
