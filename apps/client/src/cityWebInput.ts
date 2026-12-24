export function cityWebInput(canvas: HTMLCanvasElement, canUse: () => boolean) {
  const doc = canvas.ownerDocument
  const win = doc.defaultView!
  let held = false
  const release = () => { held = false }
  // Unlike pointerdown, mousedown also reports the right button if the left
  // button is already down and turning the view.
  canvas.addEventListener('mousedown', event => {
    if (event.button === 2 && canUse()) { held = true; event.preventDefault() }
  })
  canvas.addEventListener('contextmenu', event => { if (canUse()) event.preventDefault() })
  win.addEventListener('mouseup', event => { if (event.button === 2) release() })
  win.addEventListener('pointercancel', release)
  win.addEventListener('blur', release)
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) release() })
  return () => {
    if (held && !canUse()) release()
    return held
  }
}
