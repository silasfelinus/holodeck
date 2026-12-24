import { readFile } from 'node:fs/promises'
import { goTo, tablet, press } from './page-tools.mjs'
import { playWithToys, playWithToysInXR } from './toys.mjs'
export async function diag(browser, origin) {
  const teller = (page, sel) => async name => { const b = await (sel ? page.locator(sel) : page).screenshot({ type: 'jpeg', quality: 72 }); console.log('SHOT ' + name + ' ' + b.toString('base64')) }
  const open = async (init, path) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 810 } })
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
    if (init) await context.addInitScript({ content: init })
    const page = await context.newPage()
    page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 600)))
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', m.text().slice(0, 500)) })
    await page.goto(origin + path, { waitUntil: 'load' })
    return page
  }
  try {
    const page = await open('', '/?start=hall')
    await page.waitForFunction(() => document.querySelector('#world')?.dataset.renderedFrames === '10', undefined, { timeout: 90000 })
    const shot = teller(page)
    try { await playWithToys(page, shot) } catch (e) { console.log('FLAT FAILED', e.message.slice(0, 600), await page.evaluate(() => document.querySelector('#world').dataset.toys)); await shot('flat-failed') }
    await goTo(page, 'city')
    await page.waitForFunction(() => document.querySelector('#world').dataset.superfamous === 'built', undefined, { timeout: 90000 })
    try { await playWithToys(page, name => shot('city-' + name)) } catch (e) { console.log('CITY FAILED', e.message.slice(0, 600)); await shot('city-failed') }
    const { toySpots } = await import('../src/toyTablet.ts'), { TABLET_TABS, TAB_WIDTH, TAB_X } = await import('../src/toolkitState.ts')
    const spot = key => toySpots({ cards: [{ id: 'superball' }], horde: {}, limit: 24, out: 1 }, false).find(spot => spot.key === key)
    await tablet(page, true)
    await press(page, { x: TAB_X(TABLET_TABS.findIndex(([t]) => t === 'items')), y: 85, width: TAB_WIDTH, height: 64 })
    await press(page, spot('item-superball')); await press(page, spot('horde')); await tablet(page, false)
    const box = await page.locator('#world').boundingBox()
    await page.locator('#world').focus()
    for (let k = 0; k < 9; k++) { await page.waitForTimeout(3500); if (k === 5) await page.keyboard.press('t'); await page.mouse.move(box.x + box.width * (0.4 + 0.05 * k), box.y + box.height * 0.55); if (k > 2) { await page.mouse.down(); await page.waitForTimeout(1200) } await shot('fight-' + k); await page.mouse.up(); console.log('CONSOLE toys', await page.evaluate(() => document.querySelector('#world').dataset.toys)) }
    await page.context().close()
  } catch (e) { console.log('OUTER FAILED', e.message.slice(0, 600)) }
  const bundle = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
  const page = await open(bundle + `
    ;(() => { const device = new IWER.XRDevice(IWER.metaQuest3); device.stereoEnabled = true; device.installRuntime({ forceInstall: true }); window.__holodeckTestDevice = device
      const requestSession = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (...args) => { const session = await requestSession(...args); if (args[0] === 'immersive-vr') window.__holodeckTestSession = session; return session } })()`, '/?start=hall')
  await page.waitForFunction(() => document.querySelector('#enter') && !document.querySelector('#enter').disabled, undefined, { timeout: 90000 })
  await page.locator('#enter').evaluate(b => b.click())
  await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.xrFrames) >= 5, undefined, { timeout: 60000 })
  await page.evaluate(() => {
    const device = window.__holodeckTestDevice, session = window.__holodeckTestSession, { left, right } = device.controllers
    const frames = async count => { while (count--) await new Promise(resolve => session.requestAnimationFrame(resolve)) }
    window.__hands = { frames, async button(hand, name) { device.controllers[hand].updateButtonValue(name, 1); await frames(1); device.controllers[hand].updateButtonValue(name, 0); await frames(3) },
      ready() { const { x, y, z } = device.position; device.quaternion.set(0, 0, 0, 1); left.position.set(x - 0.15, y - 0.35, z - 0.35); left.quaternion.set(0, 0, 0, 1); right.position.set(x + 0.2, y - 0.25, z - 0.35); right.quaternion.set(0, 0, 0, 1) } }
  })
  const shot = teller(page)
  try { await playWithToysInXR(page, shot) } catch (e) { console.log('XR FAILED', e.message.slice(0, 800), await page.evaluate(() => document.querySelector('#world').dataset.toys)); await shot('xr-failed') }
}
