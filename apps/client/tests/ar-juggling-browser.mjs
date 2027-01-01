/** Simulated Quest AR juggling through the actual shared tablet. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { AR_BUTTON } from '../src/arControl.ts'
import { SHELVES, shelfOf } from '../../../packages/toys/items.ts'
import { stickTwice } from './stick-twice.mjs'
import { toySpots } from '../src/toyTablet.ts'
import { openTab, press, tablet, tabletAway } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_AR_TEST_ORIGIN ?? 'http://127.0.0.1:5276')
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname))
assert.ok(process.env.HOLODECK_IWER_BUNDLE)
const iwer = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
const browser = await chromium.launch({ executablePath:process.env.HOLODECK_TEST_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'] })
try {
  const context = await browser.newContext({ viewport: { width:800, height:500 } })
  await tabletAway(context)
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin.origin) return route.abort()
    if (url.pathname.startsWith('/api/art/') || url.pathname.startsWith('/holodeck/sets/'))
      return route.fulfill({ status: 404, body:'Not part of this unauthenticated local test' })
    return route.continue()
  })
  await context.addInitScript({ content: iwer + `
    ;(() => {
      const device = new IWER.XRDevice(IWER.metaQuest3)
      window.juggleDevice = window.__holodeckTestDevice = device
      device.installRuntime({ forceInstall:true })
      const request = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (mode, options) => {
        const session = await request(mode, options)
        if (mode === 'immersive-ar') window.juggleSession = window.__holodeckTestSession = session
        return session
      }
    })()
  ` })
  const page = await context.newPage(), errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(45000)
  await page.goto(new URL('/?start=hall', origin).href, { waitUntil: 'load', timeout: 100000 })
  await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.renderedFrames) >= 10, null, { timeout: 95000 })
    .catch(async err => { console.error('Local startup failed:', errors, await page.locator('#world').getAttribute('data-rendered-frames')); throw err })
  await tablet(page, true)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.tabletAr === 'ready')
  await press(page, AR_BUTTON)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrPresentation === 'ar')
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.arToyContact === 'floor-only')
  console.log('Simulated immersive AR with tracked floor ready.')
  const tap = rect => page.locator('#tablet-face').evaluate((face, { x, y, width, height }) => {
    const box = face.getBoundingClientRect(), at = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse',
      clientX: box.left + (x + width / 2) / 768 * box.width, clientY: box.top + (y + height / 2) / 512 * box.height }
    for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, at))
  }, rect)

  const slots = toySpots({ shelves: SHELVES, cards: shelfOf('toys', true).map(id => ({ id })), out: 1 }, false)
  const key = name => { const slot = slots.find(s => s.key === name); assert.ok(slot, name); return tap(slot) }
  const state = (right, left, loose) => page.waitForFunction(expected => {
    const value = JSON.parse(document.querySelector('#world')?.dataset.toys ?? '{}')
    return [value.right, value.left, value.loose].every((entry, i) => entry === expected[i])
  }, [right, left, loose], { polling: 100, timeout: 45000 }).catch(async error => {
    console.error('Expected', right, left, loose, 'saw', await page.locator('#world').getAttribute('data-toys'))
    throw error
  })
  const frames = n => page.evaluate(async n => {
    for (let i = 0; i < n; i++) await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('No simulated XR frame')), 9000)
      window.juggleSession.requestAnimationFrame(() => { clearTimeout(timeout); resolve() })
    })
  }, n)
  const squeeze = (side, value) => page.evaluate(([side, value]) => window.juggleDevice.controllers[side].updateButtonValue('squeeze', value), [side,value])
  const move = (side, x, y, z) => page.evaluate(([side, x, y, z]) => {
    const d = window.juggleDevice
    d.controllers[side].quaternion.set(0, 0, 0, 1)
    d.controllers[side].position.set(d.position.x + x, y, d.position.z + z)
  }, [side,x,y,z])
  await tap(await openTab(page, 'items'))
  await key('shelf-toys')
  await key('right')
  for (const id of process.argv.includes('--two-hands-only') ? [] : ['juggling-ball', 'juggling-club', 'juggling-torch']) {
    await move('right', .32, .92, -.44)
    await key('item-' + id)
    await state(id, 'none', 0)
    await frames(4)
    await squeeze('right',1); await frames(4); await squeeze('right',0)
    await state('none','none',1)
    // Wait well beyond the hit, so this fails if it falls through instead of resting.
    await page.waitForTimeout(1850)
    await move('right', .32, .10, -.44); await frames(3)
    await squeeze('right',1)
    await state(id,'none',0)
    // Keep the grip held while the other hand uses the tablet. Under software rendering
    // waiting for the throttled telemetry turns a theorized quick click into a long grab.
    await key('item-' + id)
    await state('none','none',0)
    await squeeze('right',0); await frames(2)
    console.log('PASS release, floor regrab, put away:',id)
  }
  await key('item-juggling-ball'); await state('juggling-ball','none',0)
  await key('left'); await key('item-juggling-club')
  const holder = await page.locator('#world').getAttribute('data-xr-tablet-holder')
  if (holder) await stickTwice(page, holder)
  await state('juggling-ball','juggling-club',0)
  await key('away'); await state('none','none',0)
  await key('right'); await key('item-juggling-torch'); await state('juggling-torch','none',0)
  await page.evaluate(() => window.juggleSession.end())
  await state('none','none',0)
  assert.deepEqual(errors, [])
  console.log('PASS simulated Quest 3: both hands, Put away and exit.')
} finally { await browser.close() }
