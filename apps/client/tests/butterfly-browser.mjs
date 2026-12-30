/** Targeted real-entry check: run with a local Holodeck Vite origin and optional IWER UMD bundle. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { SHELVES, shelfOf } from '../../../packages/toys/items.ts'
import { toySpots } from '../src/toyTablet.ts'
import { openTab, press, tablet, tabletAway } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_TOY_TEST_ORIGIN ?? 'http://127.0.0.1:5191')
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname))
const browser = await chromium.launch({
  executablePath: process.env.HOLODECK_TEST_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const spots = toySpots({ shelves: SHELVES, cards: shelfOf('party').map(id => ({ id })), out: 1 }, false)
const at = key => { const one = spots.find(spot => spot.key === key); assert.ok(one, key); return one }
const state = page => page.locator('#world').evaluate(world => {
  const data = JSON.parse(world.dataset.toys)
  return { flight: data.butterfly[1], hand: data.right, bubbles: data.party.bubbleToys }
})
const check = (page, fn, arg = null) => page.waitForFunction(new Function('arg', `
  const data = JSON.parse(document.querySelector('#world').dataset.toys ?? 'null')
  return !!data && (${fn})({ flight: data.butterfly[1], hand: data.right, bubbles: data.party.bubbleToys }, arg)
`), arg, { timeout: 120000, polling: 200 })
async function context(xr = false) {
  const context = await browser.newContext({ viewport: { width: 1024, height: 700 } })
  await tabletAway(context)
  await context.route('**/*', route => new URL(route.request().url()).origin === origin.origin ? route.continue() : route.abort())
  if (xr) await context.addInitScript({ content: await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8') + `
    ;(() => {
      const device = new IWER.XRDevice(IWER.metaQuest2)
      device.installRuntime({ forceInstall: true })
      window.__holodeckTestDevice = device
      const request = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (...args) => {
        const session = await request(...args)
        if (args[0] === 'immersive-vr') window.__holodeckTestSession = session
        return session
      }
    })()
  ` })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(new URL('/?start=hall', origin).href, { waitUntil: 'load' })
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.renderedFrames === '10', null, { timeout: 150000 }).catch(async error => { console.error({errors, body: (await page.locator('body').innerText()).slice(0,500), frames: await page.locator('#world').getAttribute('data-rendered-frames')}); throw error })
  return { page, context, errors }
}
async function enterShelf(page, tap) {
  await tablet(page, true)
  await tap(await openTab(page, 'items'))
  await tap(at('shelf-party'))
}
async function play(page, tap, trigger) {
  await enterShelf(page, tap)
  await tap(at('item-bubble-machine'))
  await check(page, 's => s.bubbles.running && s.bubbles.placed && s.bubbles.live > 0')
  await tap(at('item-bubble-machine'))
  await check(page, 's => s.bubbles.placed && !s.bubbles.running')
  await tap(at('item-butterfly'))
  await check(page, 's => s.hand === "butterfly" && s.flight === "rest"')
  await trigger(1)
  await check(page, 's => s.flight === "flying"')
  await page.waitForTimeout(500)
  assert.equal((await state(page)).flight, 'flying')
  await trigger(0)
  await page.waitForTimeout(400)
  await trigger(1)
  await check(page, 's => s.flight !== "flying"')
  await trigger(0)
  await check(page, 's => s.flight === "rest"')
  await trigger(1)
  await check(page, 's => s.flight === "flying"')
  await trigger(0)
  await tap(at('item-bubble-gun'))
  await check(page, 's => s.hand === "bubble-gun" && s.flight === "rest"')
  const emitted = (await state(page)).bubbles.emitted
  await trigger(1)
  await check(page, '(s, n) => s.bubbles.emitted > n && s.flight === "rest"', emitted)
  await trigger(0)
  await tap(at('away'))
  await check(page, 's => s.flight === "rest" && s.hand === "none"')
}
try {
  const desktop = await context()
  await play(desktop.page, spot => press(desktop.page, spot), async value => {
    if (value) { await desktop.page.mouse.move(390, 320); await desktop.page.mouse.down() }
    else await desktop.page.mouse.up()
  })
  assert.deepEqual(desktop.errors, [])
  await desktop.context.close()
  console.log('PASS desktop Assets / Party: select, machine, release, sustained press, recall, gun switch and put away')
  if (process.env.HOLODECK_IWER_BUNDLE) {
    const xr = await context(true), page = xr.page
    await page.locator('#enter').evaluate(button => button.click())
    await page.waitForFunction(() => !!window.__holodeckTestSession)
    const tap = ({x,y,width,height}) => page.locator('#tablet-face').evaluate((face,[x,y]) => {
      const box = face.getBoundingClientRect()
      const at = { button:0,isPrimary:true,pointerId:1,pointerType:'mouse',clientX:box.left+x/768*box.width,clientY:box.top+y/512*box.height }
      for (const type of ['pointerdown','pointerup']) face.dispatchEvent(new PointerEvent(type,at))
    }, [x+width/2,y+height/2])
    await play(page, tap, value => page.evaluate(value => window.__holodeckTestDevice.controllers.right.updateButtonValue('trigger', value), value))
    await page.evaluate(() => window.__holodeckTestSession.end())
    assert.deepEqual(xr.errors, [])
    await xr.context.close()
    console.log('PASS emulated Quest 2 Assets / Party: select, machine, release, sustained squeeze, recall, gun switch and cleanup')
  }
} finally { await browser.close() }