// Babylon supplies relative deltas under pointer lock. Own only the lock taken
// during a desktop look drag; other modes sharing this canvas keep their own input.
export function lockDesktopLook(canvas: HTMLCanvasElement, canLook: (button: number) => boolean) {
  const doc = canvas.ownerDocument
  const win = doc.defaultView!
  const buttons = [1, 4, 2]
  let drag: { id: number; button: number; x: number; y: number; asked: boolean } | undefined
  let pending = false
  let ownsLock = false

  const stop = () => {
    drag = undefined
    if (!ownsLock) return
    ownsLock = false
    if (doc.pointerLockElement === canvas) doc.exitPointerLock()
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || !buttons[event.button] || pending || doc.pointerLockElement || !canLook(event.button)) return
    drag = { id: event.pointerId, button: event.button, x: event.clientX, y: event.clientY, asked: false }
  })
  canvas.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return
    if (!(event.buttons & buttons[drag.button]!) || !canLook(drag.button)) { stop(); return }
    // Use the same threshold as Babylon's scene picking so a tap is still a tap.
    if (drag.asked || Math.max(Math.abs(event.clientX - drag.x), Math.abs(event.clientY - drag.y)) <= 10 || !canvas.requestPointerLock) return
    drag.asked = pending = true
    try {
      void Promise.resolve(canvas.requestPointerLock()).catch(() => { pending = false })
    } catch {
      pending = false
    }
  })
  doc.addEventListener('pointerlockchange', () => {
    if (doc.pointerLockElement === canvas && pending) {
      pending = false
      ownsLock = true
      // Release a browser grant that arrives after the drag or view has ended.
      if (!drag || !canLook(drag.button)) stop()
    } else if (ownsLock && doc.pointerLockElement !== canvas) stop()
  })
  doc.addEventListener('pointerlockerror', () => { pending = false })
  const finish = (event: PointerEvent) => { if (event.pointerId === drag?.id) stop() }
  win.addEventListener('pointerup', finish)
  win.addEventListener('pointercancel', finish)
  win.addEventListener('blur', stop)
  win.addEventListener('keydown', event => { if (event.key === 'Escape') stop() })
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) stop() })
  return () => { if (drag && !canLook(drag.button)) stop() }
}
