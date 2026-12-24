import { readFile } from 'node:fs/promises'
export async function diag(browser, origin) {
  const bundle = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  await context.addInitScript({ content: bundle + `
    ;(() => { const device = new IWER.XRDevice(IWER.metaQuest3); device.stereoEnabled = true; device.installRuntime({ forceInstall: true }); window.__holodeckTestDevice = device
      const requestSession = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (...args) => { const session = await requestSession(...args); if (args[0] === 'immersive-vr') window.__holodeckTestSession = session; return session } })()` })
  const page = await context.newPage()
  page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 400)))
  await page.goto(origin + '/?start=hall', { waitUntil: 'load' })
  await page.waitForFunction(() => document.querySelector('#enter') && !document.querySelector('#enter').disabled, undefined, { timeout: 90000 })
  await page.locator('#enter').evaluate(b => b.click())
  await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.xrFrames) >= 5, undefined, { timeout: 60000 })
  const data = () => page.evaluate(() => { const d = document.querySelector('#world').dataset; return JSON.stringify({ zone: d.zone, dest: d.hubDestination, tool: d.xrTool, tablet: d.xrTabletHolder, walk: d.xrWalk, at: [d.xrPoseX, d.xrPoseY, d.xrPoseZ] }) })
  const click = id => page.locator(id).evaluate(b => b.click())
  const zone = z => page.waitForFunction(z => document.querySelector('#world')?.dataset.zone === z, z, { timeout: 30000 }).catch(() => console.log('NO ZONE', z))
  await page.evaluate(() => { const s = window.__holodeckTestSession; window.__frames = n => new Promise(r => { const t = () => --n > 0 ? s.requestAnimationFrame(t) : r(); s.requestAnimationFrame(t) }) })
  console.log('START', await data())
  await click('#gallery-enter'); await zone('infinite-gallery'); await click('#gallery-enter'); await zone('hub'); console.log('AFTER GALLERY', await data())
  await click('#hunt-enter'); await zone('finders-keepers'); await click('#hunt-enter'); await zone('hub'); console.log('AFTER HUNT', await data())
  const trial = async (name, back, tilt) => {
    await page.evaluate(async ({ back }) => {
      const device = window.__holodeckTestDevice, left = device.controllers.left
      device.primaryInputMode = 'controller'; await window.__frames(4)
      if (back) { left.updateAxes('thumbstick', 0, 1); await window.__frames(back); left.updateAxes('thumbstick', 0, 0); await window.__frames(3) }
      device.quaternion.set(0, 0, 0, 1); device.primaryInputMode = 'hand'
      for (const [s, x] of [['left', -0.2], ['right', 0.2]]) { device.hands[s].position.set(device.position.x + x, device.position.y - 0.3, device.position.z - 0.35); device.hands[s].quaternion.set(0, 0, 0, 1) }
      await window.__frames(6)
    }, { back })
    console.log(name, 'BEFORE', await data())
    const trace = await page.evaluate(async tilt => {
      const hand = window.__holodeckTestDevice.hands.left, d = document.querySelector('#world').dataset, out = []
      const note = w => { const line = [w, d.zone, d.hubDestination, d.xrPoseX, d.xrPoseZ].join(' '); if (out.at(-1)?.split(' ').slice(1).join() !== line.split(' ').slice(1).join()) out.push(line) }
      hand.quaternion.set(...tilt); await window.__frames(3); note('rest')
      hand.updatePinchValue(1); for (let i = 0; i < 44; i++) { await window.__frames(1); note('held' + i) }
      hand.updatePinchValue(0); for (let i = 0; i < 12; i++) { await window.__frames(1); note('let' + i) }
      return out
    }, tilt)
    console.log(name, 'TRACE', JSON.stringify(trace)); console.log(name, 'AFTER', await data())
  }
  await page.evaluate(() => { const d = document.querySelector('#world').dataset, { position } = window.__holodeckTestDevice; position.x += -2 - Number(d.xrPoseX); position.z += Number(d.xrPoseZ) + 10.4 })
  await page.evaluate(() => window.__frames(6))
  await trial('GATE-LEVEL', 0, [0, 0, 0, 1])
  await click('#gallery-enter'); await zone('hub'); console.log('BEFORE a', await data())
  await page.evaluate(() => window.__frames(6)); console.log('BEFORE b', await data())
  await page.evaluate(async () => { const device = window.__holodeckTestDevice; device.primaryInputMode = 'controller'; await window.__frames(8) }); console.log('BEFORE c', await data())
  if (!(await data()).includes('"zone":"hub"')) { await click('#gallery-enter'); await page.evaluate(() => window.__frames(8)); console.log('BEFORE d', await data()) }
  const { useBareHands } = await import('./bare-hands.mjs')
  try { await useBareHands(page); console.log('BEFORE ok bare hands') } catch (e) { console.log('BEFORE failed', e.message, await data()) }
}
