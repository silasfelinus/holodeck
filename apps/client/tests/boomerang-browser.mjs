/** Local entry-point smoke: Assets -> Toys. No live account or room is used. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { boomerangGrip } from '../src/toyBoomerangGrip.ts'
import { SHELVES, shelfOf } from '../../../packages/toys/items.ts'
import { toySpots } from '../src/toyTablet.ts'
import { AR_BUTTON } from '../src/arControl.ts'
import { goTo, openTab, press, tablet, tabletAway } from './page-tools.mjs'

// Grip offsets are in model space, so test each wrist with the same geometry.
for (const side of ['left', 'right']) {
  const sign = side === 'left' ? -1 : 1
  const held = boomerangGrip(side)
  const pivot = Vector3.TransformCoordinates(new Vector3(sign * 0.146, 0.018, 0.074), held)
  const otherArm = Vector3.TransformCoordinates(new Vector3(-sign * 0.165, 0.018, 0.097), held)
  assert.ok(pivot.length() < 1e-6, 'one end is at the controller, not its center')
  assert.ok(otherArm.y > .25, 'the free arm rises above the hand for either grip')
}

const origin = new URL(process.env.HOLODECK_TOY_TEST_ORIGIN ?? 'http://127.0.0.1:5297')
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname))
const browser = await chromium.launch({
  executablePath: process.env.HOLODECK_TEST_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const at = key => {
  const spot = toySpots({ shelves: SHELVES, cards: shelfOf('toys').map(id => ({ id })), out: 1 }, false).find(spot => spot.key === key)
  assert.ok(spot, key)
  return spot
}
const check = (page, fn, arg = null) => page.waitForFunction(new Function('arg', `
  const data = JSON.parse(document.querySelector('#world')?.dataset?.toys ?? 'null')
  return !!data && (${fn})(data, arg)
`), arg, { timeout: 35000, polling: 100 })
async function context(xr = null) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 760 } })
  await tabletAway(context)
  await context.route('**/*', route => new URL(route.request().url()).origin === origin.origin ? route.continue() : route.abort())
  if (xr) await context.addInitScript({ content: await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8') + `
    ;(() => {
      const mode = ${JSON.stringify(xr)}
      window.testPulses = []
      window.testImpactCount = 0
      const setValue = AudioParam.prototype.setValueAtTime
      AudioParam.prototype.setValueAtTime = function(value, time) {
        if (value === 1450) window.testImpactCount++
        return setValue.call(this, value, time)
      }
      const device = new IWER.XRDevice(mode === 'immersive-ar' ? IWER.metaQuest3 : IWER.metaQuest2)
      device.installRuntime({ forceInstall: true })
      window.__holodeckTestDevice = device
      const request = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (...args) => {
        const session = await request(...args)
        if (args[0] === mode) window.__holodeckTestSession = session
        return session
      }
    })()
  ` })
  const page = await context.newPage(), errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(new URL('/?start=hall', origin).href, { waitUntil: 'load' })
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.renderedFrames === '10', null, { timeout: 60000 })
  return { page, context, errors }
}
async function assets(page, tap) {
  await tablet(page, true)
  await tap(await openTab(page, 'items'))
  await tap(at('shelf-toys'))
  await tap(at('item-boomerang'))
}
async function desktop() {
  const { page, context: session, errors } = await context()
  await assets(page, spot => press(page, spot))
  await tablet(page, false)
  await check(page, 'd => d.right === "boomerang"')
  const box = await page.locator('#world').boundingBox()
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.44)
  for (let i = 1; i <= 2; i++) {
    await page.mouse.down()
    await check(page, '(d,i) => d.boomerang.throws === i', i)
    await page.mouse.up()
    await check(page, '(d,i) => d.boomerang.catches === i && !d.boomerang.side && d.loose === 0', i)
  }
  await goTo(page, 'sunset')
  await check(page, 'd => d.right === "none" && !d.boomerang.side')
  assert.deepEqual(errors, [])
  await session.close()
  console.log('PASS desktop Assets -> Toys, two throws and catches, room exit cleanup')
}
async function quest(mode) {
  const { page, context: session, errors } = await context(mode)
  if (mode === 'immersive-ar') {
    await tablet(page, true)
    await press(page, await openTab(page, 'comfort'))
    await press(page, { x: 392, y: 270, width: 344, height: 50 })
    await page.waitForFunction(() => document.querySelector('#world')?.dataset.toolHaptics === 'true')
    await press(page, AR_BUTTON)
  } else await page.locator('#enter').evaluate(button => button.click())
  await page.waitForFunction(() => !!window.__holodeckTestSession)
  const tap = ({ x, y, width, height }) => page.locator('#tablet-face').evaluate((face, [x, y]) => {
    const box = face.getBoundingClientRect(), at = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: box.left + x / 768 * box.width, clientY: box.top + y / 512 * box.height }
    for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, at))
  }, [x + width / 2, y + height / 2])
  const button = (name, value) => page.evaluate(([name, value]) => window.__holodeckTestDevice.controllers.right.updateButtonValue(name, value), [name, value])
  const frames = n => page.evaluate(async n => { for (let i = 0; i < n; i++) await new Promise(resolve => window.__holodeckTestSession.requestAnimationFrame(resolve)) }, n)
  await assets(page, tap)
  await check(page, 'd => d.right === "boomerang"')
  if (mode === 'immersive-ar') {
    await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrPresentation === 'ar')
    await page.evaluate(() => {
      for (const source of window.__holodeckTestSession.inputSources) {
        if (!source.gamepad) continue
        Object.defineProperty(source.gamepad, 'hapticActuators', {
          configurable: true,
          value: [{ pulse: (strength, ms) => {
            window.testPulses.push({ side: source.handedness, strength, ms })
            return Promise.resolve(true)
          } }],
        })
      }
    })
  }
  await button('squeeze', 1); await frames(3); await button('squeeze', 0)
  await check(page, 'd => d.boomerang.throws === 1 && d.loose === 0')
  await check(page, 'd => d.boomerang.catches === 1')
  await button('trigger', 1); await check(page, 'd => d.boomerang.throws === 2')
  await button('trigger', 0)
  await check(page, 'd => d.boomerang.catches === 2')
  if (mode === 'immersive-ar') {
    const feedback = await page.evaluate(() => ({
      impact: window.testImpactCount,
      catches: window.testPulses.filter(pulse => pulse.strength === 0.64),
    }))
    assert.equal(feedback.impact, 2, 'one impact sound for each true catch')
    assert.deepEqual(feedback.catches, Array.from({ length: 2 }, () => ({ side: 'right', strength: 0.64, ms: 18 })))
  }
  await button('trigger', 1); await check(page, 'd => d.boomerang.throws === 3')
  // AR returns to the desktop with equipped props; VR stows this one.
  await page.evaluate(() => window.__holodeckTestSession.end())
  await check(page, '(d, held) => d.right === held && !d.boomerang.side && d.boomerang.catches === 2', mode === 'immersive-ar' ? 'boomerang' : 'none')
  assert.deepEqual(errors, [])
  await session.close()
  console.log('PASS emulated Quest', mode, 'Assets -> Toys, grip release, trigger assist and XR exit cleanup')
}
try {
  if (!process.argv.includes('--xr-only') && !process.argv.includes('--ar-only')) await desktop()
  if (process.env.HOLODECK_IWER_BUNDLE) {
    if (!process.argv.includes('--ar-only')) await quest('immersive-vr')
    await quest('immersive-ar')
  }
} finally { await browser.close() }
