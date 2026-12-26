// Actual Quest emulator input: one thumbstick clicked twice, across headset frames, and never as the second of an earlier click.
export const stickTwice = (page, hand = 'left') => page.evaluate(async hand => {
  const stick = window.__holodeckTestDevice.controllers[hand], session = window.__holodeckTestSession
  const frames = async count => { while (count--) await new Promise(resolve => session.requestAnimationFrame(resolve)) }
  await new Promise(resolve => setTimeout(resolve, 500)); await frames(4)
  for (let click = 0; click < 2; click++) {
    stick.updateButtonValue('thumbstick', 1)
    try { await frames(1) } finally { stick.updateButtonValue('thumbstick', 0) }
    await frames(1)
  }
  await frames(3)
  const { xrTool, xrTabletHolder } = document.querySelector('#world').dataset
  return xrTool === 'tablet' ? xrTabletHolder : xrTool
}, hand)
