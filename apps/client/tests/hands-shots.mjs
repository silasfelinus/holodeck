import { readFile } from 'node:fs/promises'
import { useBareHands } from './bare-hands.mjs'
export async function handShots(browser, origin) {
  const bundle = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const RAW = 'https://raw.githubusercontent.com/silasfelinus/kind_robots/worker/holodeck-hands-set-9b2e/public/holodeck/sets/hands/'
  await context.route('**/kr-room/hands/**', async route => { const name = new URL(route.request().url()).pathname.split('/').pop(); const r = await fetch(RAW + name); console.log('set', name, r.status); await route.fulfill({ status: r.status, body: Buffer.from(await r.arrayBuffer()) }) })
  await context.addInitScript({ content: bundle + `
    ;(() => { const device = new IWER.XRDevice(IWER.metaQuest2); device.stereoEnabled = false; device.installRuntime({ forceInstall: true }); window.__holodeckTestDevice = device
      const requestSession = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (...args) => { const session = await requestSession(...args); if (args[0] === 'immersive-vr') window.__holodeckTestSession = session; return session } })()` })
  const page = await context.newPage(), errors = []
  page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message.slice(0, 600)) })
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log('CONSOLE', m.text().slice(0, 700)) })
  await page.goto(origin + '/?start=hall', { waitUntil: 'load' })
  await page.waitForFunction(() => document.querySelector('#enter') && !document.querySelector('#enter').disabled, undefined, { timeout: 90000 })
  await page.locator('#enter').evaluate(b => b.click())
  await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.xrFrames) >= 5, undefined, { timeout: 60000 })
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.handModel, undefined, { timeout: 30000 })
  const data = () => page.evaluate(() => { const d = document.querySelector('#world').dataset; return JSON.stringify({ model: d.handModel, bare: d.bareHands, gloves: d.xrHands, look: d.handLook, tablet: d.xrTabletHolder, at: [d.xrPoseX, d.xrPoseY, d.xrPoseZ], help: d.xrHelpTeleport, zone: d.zone }) })
  console.log('DATA', await data())
  const shot = async name => { const png = await page.locator('#world').screenshot({ type: 'jpeg', quality: 82 }); console.log('SHOT ' + name + ' ' + png.toString('base64')) }
  await page.waitForTimeout(1000)
  await page.evaluate(() => {
    const device = window.__holodeckTestDevice, session = window.__holodeckTestSession
    window.__frames = count => new Promise(resolve => { const tick = () => --count > 0 ? session.requestAnimationFrame(tick) : resolve(); session.requestAnimationFrame(tick) })
    window.__put = (o, x, y, z, q = [0, 0, 0, 1]) => { o.position.set(device.position.x + x, device.position.y + y, device.position.z - z); o.quaternion.set(...q) }
    for (const [s, x] of [['left', -0.13], ['right', 0.13]]) window.__put(device.controllers[s], x, -0.12, 0.42, [0.35, 0, 0, 0.94])
  })
  const look = async l => { await page.evaluate(async l => { window.__look(l); await window.__frames(6) }, l) }
  for (const l of ['mesh', 'smooth', 'glove']) { await look(l); await shot('controllers-' + l) }
  await page.evaluate(async () => { const c = window.__holodeckTestDevice.controllers; c.right.updateButtonValue('trigger', 1); c.left.updateButtonValue('squeeze', 1); await window.__frames(5) })
  await look('mesh'); await shot('controllers-mesh-closed')
  await page.evaluate(async () => { const c = window.__holodeckTestDevice.controllers; c.right.updateButtonValue('trigger', 0); c.left.updateButtonValue('squeeze', 0); await window.__frames(5)
    const device = window.__holodeckTestDevice, { left, right } = device.hands; device.primaryInputMode = 'hand'
    window.__put(left, -0.1, -0.06, 0.28, [0.6, 0, 0, 0.8]); window.__put(right, 0.1, -0.06, 0.28, [0.6, 0, 0, 0.8]); left.poseId = right.poseId = 'open'; await window.__frames(10) })
  for (const l of ['mesh', 'smooth', 'bones']) { await look(l); await shot('bare-' + l) }
  await look('mesh')
  await page.evaluate(async () => { const { left, right } = window.__holodeckTestDevice.hands; left.poseId = 'fist'; right.poseId = 'point'; await window.__frames(10) }); await shot('bare-fist-point')
  await page.evaluate(async () => { const { left, right } = window.__holodeckTestDevice.hands; left.poseId = 'open'; right.poseId = 'default'; right.updatePinchValue(1); await window.__frames(10) }); await shot('bare-pinch')
  await page.evaluate(async () => { const { left, right } = window.__holodeckTestDevice.hands; right.updatePinchValue(0); await window.__frames(5); left.setPin({ anchor: 'wrist', target: [window.__holodeckTestDevice.position.x - 0.08, window.__holodeckTestDevice.position.y - 0.14, window.__holodeckTestDevice.position.z - 0.36], wristRotation: [0, Math.SQRT1_2, -Math.SQRT1_2, 0] }); await window.__frames(40) }); console.log('WRIST', await page.evaluate(() => document.querySelector('#world').dataset.wristButton)); await shot('palm')
  await page.evaluate(async () => { window.__holodeckTestDevice.hands.left.setPin(null); await window.__frames(3) })
  // teleport and turn with the right hand
  const go = (dx, dz, hold) => page.evaluate(async ([dx, dz, hold]) => { const right = window.__holodeckTestDevice.hands.right, d = document.querySelector('#world').dataset, tilt = [-0.3, 0, 0, 0.954]
    right.poseId = 'default'; window.__put(right, 0.2, -0.3, 0.35, tilt); await window.__frames(4); const from = [d.xrPoseX, d.xrPoseZ].map(Number)
    right.updatePinchValue(1); await window.__frames(4); window.__put(right, 0.2 + dx, -0.3, 0.35 + dz, tilt); await window.__frames(hold); window.__mid = 1; if (hold > 20) await new Promise(r => setTimeout(r, 200)); right.updatePinchValue(0); await window.__frames(6); return [from, [d.xrPoseX, d.xrPoseZ].map(Number)] }, [dx, dz, hold])
  console.log('TELEPORT', JSON.stringify(await go(0, 0.15, 12)))
  console.log('SIDE', JSON.stringify(await go(0.15, 0, 8)))
  await page.evaluate(async () => { const right = window.__holodeckTestDevice.hands.right; window.__put(right, 0.15, -0.2, 0.35, [-0.2, 0, 0, 0.98]); await window.__frames(4); right.updatePinchValue(1); await window.__frames(4); window.__put(right, 0.15, -0.2, 0.5, [-0.2, 0, 0, 0.98]); await window.__frames(12) }); await shot('teleport-aim')
  await page.evaluate(async () => { window.__holodeckTestDevice.hands.right.updatePinchValue(0); window.__holodeckTestDevice.position.x += 0; await window.__frames(6) })
  await page.reload({ waitUntil: 'load' }).catch(() => {})
  await page.waitForFunction(() => document.querySelector('#enter') && !document.querySelector('#enter').disabled, undefined, { timeout: 90000 }); await page.locator('#enter').evaluate(b => b.click()); await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.xrFrames) >= 5 && document.querySelector('#world')?.dataset.handModel, undefined, { timeout: 90000 })
  try { await useBareHands(page); console.log('BARE ok') } catch (e) { console.log('BARE failed', e.message, await data()) }
  await page.evaluate(async () => { const device = window.__holodeckTestDevice, d = document.querySelector('#world').dataset, { left, right } = device.hands, from = (x, y, z) => [device.position.x + x, device.position.y + y, device.position.z - z]
    window.__put = (o, x, y, z, q = [0, 0, 0, 1]) => { o.position.set(device.position.x + x, device.position.y + y, device.position.z - z); o.quaternion.set(...q) }
    device.primaryInputMode = 'hand'; left.poseId = 'open'; right.poseId = 'point'; window.__put(right, 0.3, -0.3, 0.3)
    window.__pin = () => left.setPin({ anchor: 'wrist', target: from(-0.09, -0.12, 0.3), wristRotation: [0, Math.SQRT1_2, -Math.SQRT1_2, 0] }); window.__pin(); await window.__frames(30)
    window.__touch = at => right.setPin({ anchor: 'index-tip', target: from(...at) }); window.__at = d.wristButton.split(',').map(Number) })
  await page.evaluate(async () => { const at = window.__at; window.__touch([at[0] + 0.03, at[1] - 0.02, at[2] - 0.03]); await window.__frames(8) }); await shot('wrist-reach')
  await page.evaluate(async () => { window.__touch(window.__at); await window.__frames(8); window.__touch([0.02, -0.02, 0.24]); await window.__frames(12) }); await shot('tablet'); console.log('DATA', await data())
  await page.evaluate(async () => { const { left, right } = window.__holodeckTestDevice.hands; right.setPin(null); left.setPin(null); left.poseId = right.poseId = 'default'; window.__put(left, -0.16, -0.16, 0.3, [0.2, -0.1, 0, 0.97]); window.__put(right, 0.16, -0.16, 0.3, [0.2, 0.1, 0, 0.97]); await window.__frames(20) }); await shot('at-rest')
  console.log('ERRORS', JSON.stringify(errors))
}
