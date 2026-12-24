import assert from 'node:assert/strict'
import test from 'node:test'
import { MOVE_BUTTON, PowerButtons } from '../apps/client/src/powerButtons.ts'
import type { PowerButtonState } from '../apps/client/src/powerButtons.ts'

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
      state = { move, big: 'BEAST MODE', on: false }; both.update()
      press(go, 'pointerdown'); assert.deepEqual([...keys], [MOVE_BUTTON[move].key])
      // Another choice while it is held does not leave the first key down.
      state = { move: 'swing', big: 'BEAST MODE', on: true }; press(go, 'pointerup'); assert.equal(keys.size, 0)
    }
    both.update()
    assert.equal(go.textContent, 'Hold: swing'); assert.equal(big.textContent, 'Beast mode'); assert.equal(big.attributes['aria-pressed'], 'true')
    press(big, 'click'); assert.equal(used, 1)
    press(go, 'pointerdown'); state = null; both.update()
    assert.ok(go.hidden && big.hidden && !keys.size, 'out of the city, and nothing stays held')
  } finally { own.window = before }
})
