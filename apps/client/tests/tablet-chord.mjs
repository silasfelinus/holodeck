// Actual Quest emulator inputs: hold both inputs of the same controller across XR frames.
export const tabletChord = page => page.evaluate(async () => {
  const { left } = window.__holodeckTestDevice.controllers
  const session = window.__holodeckTestSession
  const frames = async count => { while (count--) await new Promise(resolve => session.requestAnimationFrame(resolve)) }
  const set = value => { left.updateButtonValue('y-button', value); left.updateButtonValue('thumbstick', value) }
  set(1)
  try { await frames(3) } finally { set(0) }
  await frames(3)
  const { xrTool, xrTabletHolder } = document.querySelector('#world').dataset
  return xrTool === 'tablet' ? xrTabletHolder : xrTool
})
