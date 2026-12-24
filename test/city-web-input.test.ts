import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cityWebInput } from '../apps/client/src/cityWebInput.ts'

test('only a right mouse press starts the city web; releasing left does not stop it', () => {
  const win = new EventTarget()
  const doc = Object.assign(new EventTarget(), { defaultView: win, hidden: false })
  const canvas = Object.assign(new EventTarget(), { ownerDocument: doc })
  let allowed = true
  const held = cityWebInput(canvas as unknown as HTMLCanvasElement, () => allowed)
  const press = (button: number) => canvas.dispatchEvent(Object.assign(new Event('mousedown'), { button }))
  const lift = (button: number) => win.dispatchEvent(Object.assign(new Event('mouseup'), { button }))
  press(0)
  assert.equal(held(), false)
  press(2)
  assert.equal(held(), true)
  lift(0)
  assert.equal(held(), true)
  lift(2)
  assert.equal(held(), false)
  press(2)
  allowed = false
  assert.equal(held(), false)
  allowed = true
  assert.equal(held(), false)
  press(2)
  win.dispatchEvent(new Event('blur'))
  assert.equal(held(), false)
})
