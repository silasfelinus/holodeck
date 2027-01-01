import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { SHELVES, shelfOf } from '../../../packages/toys/items.ts'
import { toySpots } from '../src/toyTablet.ts'
import { AR_BUTTON } from '../src/arControl.ts'
import { openTab, press, tablet, tabletAway } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_AR_TEST_ORIGIN ?? 'http://127.0.0.1:5195')
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname))
const at = (key, ar = true) => {
  const spot = toySpots({ shelves: SHELVES, cards: shelfOf('toys', ar).map(id => ({ id })), out: 1 }, false)
    .find(spot => spot.key === key)
  assert.ok(spot, key)
  return spot
}
const browser = await chromium.launch({
  executablePath: process.env.HOLODECK_TEST_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 760 } })
  await tabletAway(context)
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    return url.origin === origin.origin && !url.pathname.startsWith('/api/') && !url.pathname.startsWith('/holodeck/sets/')
      ? route.continue() : route.abort()
  })
  await context.addInitScript({ content: await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8') + `
    ;(() => { const device = new IWER.XRDevice(IWER.metaQuest3); device.installRuntime({ forceInstall: true }); window.__holodeckTestDevice = device })()
  ` })
  const page = await context.newPage(), errors = []
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  page.setDefaultTimeout(60000)
  await page.goto(new URL('/?start=hall', origin).href, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.renderedFrames) >= 10)
  const world = page.locator('#world')
  const hands = (left, right) => page.waitForFunction(([left,right]) => {
    const state = JSON.parse(document.querySelector('#world')?.dataset.toys ?? '{}')
    return [state.left, state.right].every((value, i) => (value?.replace(/ waits$/, '') ?? 'none') === [left,right][i])
  }, [left,right], { timeout: 30000 })
  await tablet(page, true)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.tabletAr === 'ready')
  await press(page, AR_BUTTON)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.tabletAr === 'active')
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrTool === 'tablet')
    .catch(async error => {
      console.error('AR tablet:', await world.evaluate(({ dataset: d }) => ({ mode: d.tabletAr, tool: d.xrTool, presentation: d.xrPresentation, frames: d.renderedFrames })))
      throw error
    })
  const tap = ({ x, y, width, height }) => page.locator('#tablet-face').evaluate((face, [u,v]) => {
    const box = face.getBoundingClientRect()
    const input = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: box.left + u / 768 * box.width, clientY: box.top + v / 512 * box.height }
    for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, input))
  }, [x + width / 2, y + height / 2])
  await tap(await openTab(page, 'items'))
  assert.ok(!shelfOf('toys').includes('plunger'))
  await tap(at('shelf-toys'))
  await tap(at('item-plunger'))
  await hands('none', 'plunger')
  const read = (predicate) => page.waitForFunction(predicate)
  await read(() => {
    const state = JSON.parse(document.querySelector('#world')?.dataset.toys ?? '{}')
    return state.plunger?.active && state.plunger?.panel && state.plunger.shots === 0
  })
  const trigger = value => page.evaluate(value => window.__holodeckTestDevice.controllers.right.updateButtonValue('trigger',value),value)
  await trigger(1)
  await read(() => JSON.parse(document.querySelector('#world')?.dataset.toys ?? '{}').plunger?.shots > 0)
  await trigger(0)
  await tap(at('item-plunger'))
  await hands('none','none')
  await read(() => {
    const p = JSON.parse(document.querySelector('#world')?.dataset.toys ?? '{}').plunger
    return p && !p.active && !p.shots
  })
  assert.deepEqual(errors, [])
  console.log('PASS AR-only suction-cup launcher picker, transparent fallback, tracked trigger, and cleanup.')
  await context.close()
} finally { await browser.close() }
