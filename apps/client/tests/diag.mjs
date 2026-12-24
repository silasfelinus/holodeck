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
  const { useBareHands } = await import('./bare-hands.mjs')
  try { await useBareHands(page); console.log('BEFORE ok bare hands') } catch (e) { console.log('BEFORE failed', e.message, await data()) }
}
