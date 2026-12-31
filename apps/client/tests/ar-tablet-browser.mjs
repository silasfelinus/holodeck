import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { AR_BUTTON } from '../src/arControl.ts'
import { press, tablet, tabletAway } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_AR_TEST_ORIGIN ?? 'http://127.0.0.1:5195')
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname))
const iwer = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
const browser = await chromium.launch({
  executablePath: process.env.HOLODECK_TEST_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  for (const scenario of ['unsupported', 'denied', 'available']) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 760 } })
    await tabletAway(context)
    await context.route('**/*', route => new URL(route.request().url()).origin === origin.origin ? route.continue() : route.abort())
    await context.addInitScript({ content: iwer + `
      ;(() => {
        const scenario = ${JSON.stringify(scenario)}
        const device = new IWER.XRDevice(scenario === 'unsupported' ? { ...IWER.metaQuest3, supportedSessionModes: ['inline', 'immersive-vr'] } : IWER.metaQuest3)
        device.installRuntime({ forceInstall: true })
        const request = navigator.xr.requestSession.bind(navigator.xr)
        window.xrRequests = []
        navigator.xr.requestSession = async (mode, options) => {
          window.xrRequests.push({ mode, options })
          if (scenario === 'denied' && mode === 'immersive-ar') throw new DOMException('Denied in fixture', 'NotAllowedError')
          return request(mode, options)
        }
      })()
    ` })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(new URL('/?start=hall', origin).href, { waitUntil: 'load', timeout: 100000 })
    await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.renderedFrames) >= 10, null, { timeout: 95000 })
    await tablet(page, true)
    const see = state => page.waitForFunction(s => document.querySelector('#world')?.dataset.tabletAr === s, state, { timeout: 35000 })
    const requests = () => page.evaluate(() => window.xrRequests.filter(r => r.mode !== 'inline'))
    if (scenario === 'unsupported') {
      await see('unavailable')
      await press(page, AR_BUTTON)
      assert.deepEqual(await requests(), [])
      assert.equal(await page.locator('#enter').isVisible(), true)
    } else {
      await see('ready')
      const at = await page.locator('#world').getAttribute('data-zone')
      await press(page, AR_BUTTON)
      if (scenario === 'denied') {
        await see('failed')
        assert.equal(await page.locator('#enter').isVisible(), true)
      } else {
        await see('active')
        await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrPresentation === 'ar')
        assert.equal(await page.locator('#world').getAttribute('data-zone'), at)
        // The standard XR exit uses the same AR exit action as the tablet.
        await page.locator('#enter').evaluate(button => button.click())
        await see('ready')
        assert.equal(await page.locator('#world').getAttribute('data-zone'), at)
        await page.locator('#enter').evaluate(button => button.click())
        await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrPresentation === 'vr')
        await page.locator('#enter').evaluate(button => button.click())
      }
      const req = (await requests())[0]
      assert.equal(req.mode, 'immersive-ar')
      assert.ok(!JSON.stringify(req.options).includes('camera-access'))
      assert.ok(!JSON.stringify(req.options).includes('plane-detection'))
    }
    assert.deepEqual(errors, [])
    console.log('PASS AR tablet entry:', scenario)
    await context.close()
  }
} finally { await browser.close() }
