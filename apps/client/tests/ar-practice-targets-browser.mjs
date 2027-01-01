/** Desktop-hosted simulated Quest AR tablet. No real rooms, targets or accounts. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { AR_BUTTON } from '../src/arControl.ts'
import { AR_TARGETS_CONTROLS, AR_TARGETS_ENTRY } from '../src/arTargetsTablet.ts'
import { DESKTOP_TABLET_ENTRY } from '../src/desktopLayout.ts'
import { openTab, press, tablet, tabletAway } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_AR_TEST_ORIGIN ?? 'http://127.0.0.1:5276')
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname))
assert.ok(process.env.HOLODECK_IWER_BUNDLE)
const iwer = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
const browser = await chromium.launch({ executablePath:process.env.HOLODECK_TEST_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'] })
try {
  const context = await browser.newContext({ viewport: { width:1280, height:760 } })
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
      device.installRuntime({ forceInstall:true })
      const request = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (mode, options) => {
        const session = await request(mode, options)
        if (mode === 'immersive-ar') window.targetsTestSession = session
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
  const tap = rect => page.locator('#tablet-face').evaluate((face, { x, y, width, height }) => {
    const box = face.getBoundingClientRect(), at = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse',
      clientX: box.left + (x + width / 2) / 768 * box.width, clientY: box.top + (y + height / 2) / 512 * box.height }
    for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, at))
  }, rect)
  const tool = action => tap(AR_TARGETS_CONTROLS.find(found => found.action === action).rect)
  const active = type => page.waitForFunction(expected => {
    const data = document.querySelector('#world')?.dataset.arPractice
    return expected ? data && JSON.parse(data).style === expected : !data
  },type)
  await active(null)
  await tap(await openTab(page, 'comfort'))
  await tap({x:32,y:462,width:704,height:42})
  await tap(AR_TARGETS_ENTRY)
  await tool('toggle')
  await active('bullseye')
  const first = JSON.parse(await page.locator('#world').getAttribute('data-ar-practice'))
  await tool('mosquito'); await active('mosquito')
  const second = JSON.parse(await page.locator('#world').getAttribute('data-ar-practice'))
  assert.notEqual(first.id, second.id)
  assert.ok(Math.hypot(...second.at.map((v,i) => v - first.at[i])) > .42)
  await tool('balloon'); await active('balloon')
  await tool('toggle'); await active(null)
  await tool('toggle'); await active('balloon')
  await tap(DESKTOP_TABLET_ENTRY); await active(null)
  for (let i = 0; i < 3; i++) await page.evaluate(() => new Promise(resolve => window.targetsTestSession.requestAnimationFrame(resolve)))
  await active(null)
  await tool('toggle'); await active('balloon')
  await page.evaluate(() => window.targetsTestSession.end())
  await active(null)
  assert.deepEqual(errors, [])
  console.log('PASS emulated Quest 3: optional AR tablet targets, 3 changing silhouettes/locations, off, clear and exit.')
} finally { await browser.close() }
