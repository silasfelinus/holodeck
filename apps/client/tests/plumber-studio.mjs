// Run against a local dev or built preview server, e.g.
// node apps/client/tests/plumber-studio.mjs http://localhost:5173
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const origin = new URL(process.argv[2] ?? 'http://localhost:5173')
const browser = await chromium.launch({
  executablePath: process.env.PLUMBER_CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(new URL('/plumber.html', origin).href)
  await page.waitForFunction(() => document.querySelector('#clip').options.length === 34)
  assert.equal(await page.locator('#error').isVisible(), false)
  await page.keyboard.down('KeyW')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Run')
  await page.keyboard.up('KeyW')
  await page.locator('#rope').click()
  await page.keyboard.down('ArrowRight')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Rope Balance')
  await page.keyboard.up('ArrowRight')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Rope Transfer Flip')
  await page.keyboard.up('Space')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Rope Idle')
  await page.locator('#free').click()
  await page.keyboard.down('KeyC')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Crouch')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Backflip')
  await page.keyboard.up('Space')
  await page.keyboard.up('KeyC')
  await page.locator('#clip').selectOption('ceilingEnter')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Ceiling Enter')
  await page.locator('#pause').click()
  assert.equal(await page.locator('#pause').getAttribute('aria-pressed'), 'true')
  await page.locator('#gallery').click()
  assert.equal(await page.locator('#mode').textContent(), 'Transition gallery')
  await page.locator('#reset').click()
  assert.equal(await page.locator('#mode').textContent(), 'Free play')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.deepEqual(errors, [])
  console.log('Plumber studio: desktop controls, clip preview, reset and mobile width passed.')
} finally {
  await browser.close()
}
