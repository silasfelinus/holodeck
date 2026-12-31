import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { openTab, press, tablet, tabletAway } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_DECK_TEST_ORIGIN ?? 'http://127.0.0.1:5198')
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname))
const browser = await chromium.launch({
  executablePath: process.env.HOLODECK_TEST_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  for (const phone of [false, true]) {
    const context = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 760 }, hasTouch: phone, isMobile: phone })
    await tabletAway(context)
    await context.route('**/*', route => new URL(route.request().url()).origin === origin.origin ? route.continue() : route.abort())
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(new URL('/?start=hall', origin).href, { waitUntil: 'load' })
    await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.renderedFrames) >= 10, null, { timeout: 90000 })
    await tablet(page, true)
    const hit = async (x, y, width, height) => {
      if (!phone) return press(page, { x, y, width, height })
      const box = await page.locator('#tablet-face').boundingBox()
      assert.ok(box)
      await page.touchscreen.tap(box.x + (x + width / 2) * box.width / 768, box.y + (y + height / 2) * box.height / 512)
    }
    const assets = await openTab(page, 'items')
    await hit(assets.x, assets.y, assets.width, assets.height)
    await hit(578, 456, 158, 46)
    const state = () => page.locator('#world').evaluate(w => JSON.parse(w.dataset.cardsDeck))
    assert.deepEqual(await state(), ['classic', 52, 0, 0])
    await hit(32, 244, 136, 42)
    assert.deepEqual(await state(), ['classic', 51, 1, 0])
    await hit(174, 244, 136, 42)
    assert.deepEqual(await state(), ['classic', 0, 52, 0])
    await hit(316, 244, 136, 42)
    assert.deepEqual(await state(), ['classic', 0, 0, 52])
    await hit(298, 154, 150, 42)
    assert.deepEqual(await state(), ['robots', 54, 0, 0])
    await hit(456, 154, 170, 42)
    await hit(32, 293, 112, 74)
    await hit(150, 293, 112, 74)
    await hit(456, 154, 170, 42)
    assert.deepEqual(await state(), ['custom', 2, 0, 0])
    await hit(32, 154, 120, 42)
    assert.equal(await page.locator('#world').getAttribute('data-xr-tablet-page'), 'items')
    assert.deepEqual(errors, [])
    await context.close()
    console.log('PASS', phone ? 'phone touch' : 'desktop mouse')
  }
} finally { await browser.close() }
