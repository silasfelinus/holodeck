import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lockDesktopLook } from '../apps/client/src/desktopLook.ts'

function fixture() {
  const win = new EventTarget()
  const doc = Object.assign(new EventTarget(), {
    defaultView: win, hidden: false, pointerLockElement: null as EventTarget | null,
    exitPointerLock() {
      this.pointerLockElement = null
      this.dispatchEvent(new Event('pointerlockchange'))
    },
  })
  let requested = 0
  let allowed = true
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument: doc,
    requestPointerLock() { requested++ },
  })
  const update = lockDesktopLook(canvas as unknown as HTMLCanvasElement, () => allowed)
  const pointer = (target: EventTarget, name: string, x: number, type = 'mouse') => {
    target.dispatchEvent(Object.assign(new Event(name), {
      pointerId: 7, pointerType: type, button: 0, buttons: 1, clientX: x, clientY: 0,
    }))
  }
  const grant = () => {
    doc.pointerLockElement = canvas
    doc.dispatchEvent(new Event('pointerlockchange'))
  }
  return {
    canvas, doc, win, pointer, grant, update,
    requested: () => requested,
    disallow: () => { allowed = false },
  }
}

test('a tap and a touch gesture never take the desktop pointer', () => {
  const { canvas, pointer, win, requested } = fixture()
  pointer(canvas, 'pointerdown', 0)
  pointer(canvas, 'pointermove', 10)
  pointer(win, 'pointerup', 10)
  pointer(canvas, 'pointerdown', 0, 'touch')
  pointer(canvas, 'pointermove', 50, 'touch')
  assert.equal(requested(), 0)
})

test('desktop drag requests one lock, and releasing the button frees the cursor', () => {
  const { canvas, doc, pointer, win, grant, requested } = fixture()
  pointer(canvas, 'pointerdown', 0)
  pointer(canvas, 'pointermove', 11)
  pointer(canvas, 'pointermove', 30)
  assert.equal(requested(), 1)
  grant()
  assert.equal(doc.pointerLockElement, canvas)
  pointer(win, 'pointerup', 30)
  assert.equal(doc.pointerLockElement, null)
})

test('a late browser grant is released; dragging outside the desktop view cannot capture', () => {
  const { canvas, doc, pointer, win, grant, requested, disallow } = fixture()
  pointer(canvas, 'pointerdown', 0)
  pointer(canvas, 'pointermove', 11)
  pointer(win, 'pointercancel', 11)
  grant()
  assert.equal(doc.pointerLockElement, null)
  disallow()
  pointer(canvas, 'pointerdown', 0)
  pointer(canvas, 'pointermove', 30)
  assert.equal(requested(), 1)
})

test('leaving desktop releases its lock, but never releases a game lock on the same canvas', () => {
  const { canvas, doc, win, pointer, grant, update, disallow } = fixture()
  pointer(canvas, 'pointerdown', 0)
  pointer(canvas, 'pointermove', 15)
  grant()
  disallow()
  update()
  assert.equal(doc.pointerLockElement, null)
  grant()
  assert.equal(doc.pointerLockElement, canvas)
  win.dispatchEvent(new Event('blur'))
  assert.equal(doc.pointerLockElement, canvas)
})
