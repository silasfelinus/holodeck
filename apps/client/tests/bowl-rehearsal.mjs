import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const origin = new URL(process.argv[2] ?? 'http://127.0.0.1:5297')
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname))
assert.ok(process.env.BOWL_REHEARSAL_PACK, 'Supply the extracted verified oval rehearsal pack.')
const paths = ['Autonomous Bowl - Oval Breaches.glb', 'Takeoff-Fin-Flick.wav', 'Reentry-Water-Slap.wav']
  .map(file => resolve(process.env.BOWL_REHEARSAL_PACK, file))
const browser = await chromium.launch({
  executablePath: process.env.PLUMBER_CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 700 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(90000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  // Verify actual splash audio starts in the renderer, not just an animation-group name.
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start
    window.startedBowlSoundLengths = []
    AudioBufferSourceNode.prototype.start = function (...args) {
      const duration = this.buffer?.duration
      if (duration && document.querySelector('#stage')?.dataset.bowlState === 'active')
        window.startedBowlSoundLengths.push(duration)
      return start.apply(this, args)
    }
  })
  const stage = page.locator('#stage')
  const outcome = outcome => page.waitForFunction(outcome =>
    document.querySelector('#stage').dataset.diveOutcome === outcome &&
    document.querySelector('#stage').dataset.apparatus === 'pool', outcome)
  const board = () => page.waitForFunction(() => document.querySelector('#stage').dataset.divePhase === 'board')
  await page.goto(new URL('/plumber.html?start=cat-room&course=cat-room-playground&rehearsal=high-dive', origin).href)
  if (process.env.DEBBIE_REHEARSAL_FILE) {
    await page.locator('details').filter({ hasText: 'Debbie character preview' }).locator('summary').click()
    await page.locator('#debbie-file').setInputFiles(process.env.DEBBIE_REHEARSAL_FILE)
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatar === 'debbie')
  }
  await board()
  console.log('Reached board with', await stage.getAttribute('data-avatar'))
  assert.ok(await page.locator('#bowl-enter').isDisabled())
  await page.locator('#high-dive-clean').click()
  await outcome('clean')
  assert.ok(await page.locator('#bowl-enter').isDisabled(), 'Missing pack preserves the pool')
  console.log('Clean dive without a pack returned to the pool.')
  await page.locator('#maker-retry').click()
  await board()
  const corrupt = paths.map(file => ({
    name: file.split(/[\\/]/).pop(), mimeType: 'application/octet-stream', buffer: readFileSync(file),
  }))
  corrupt[0].buffer[0] ^= 1
  await page.locator('#bowl-files').setInputFiles(corrupt)
  await page.waitForFunction(() => document.querySelector('#bowl-status').textContent.includes('original files'))
  assert.ok(await page.locator('#bowl-enter').isDisabled(), 'Wrong digest cannot enable rehearsal')
  await page.locator('#bowl-files').setInputFiles(paths)
  await page.waitForFunction(() => document.querySelector('#bowl-status').textContent.includes('Possums are ready'))
  console.log('Private pack validated and five skeletons loaded.')
  await page.locator('#high-dive-flop').click()
  await outcome('flop')
  assert.ok(await page.locator('#bowl-enter').isDisabled(), 'A belly flop cannot unlock rehearsal')
  await page.locator('#maker-retry').click()
  await board()
  await page.locator('#high-dive-clean').click()
  await outcome('clean')
  const x = await stage.getAttribute('data-actor-x')
  const z = await stage.getAttribute('data-actor-z')
  await page.locator('#bowl-enter').click()
  await page.waitForFunction(() => document.querySelector('#stage').dataset.bowlState === 'active')
  console.log('Clean dive opened the live 3D rehearsal.')
  assert.equal(await stage.getAttribute('data-bowl-time'), '0.000')
  assert.equal(await page.locator('#bowl-pause').textContent(), 'Play rehearsal')
  assert.equal(await page.locator('#high-dive-controls').evaluate(node => node.inert), true)
  await page.locator('#bowl-view').click()
  assert.equal(await page.locator('#bowl-view').textContent(), 'Switch to overhead view')
  await page.locator('#bowl-pause').click()
  await page.waitForFunction(() => window.startedBowlSoundLengths.some(s => s > .84 && s < .89))
  assert.ok(await page.evaluate(() => window.startedBowlSoundLengths.some(s => s > .28 && s < .32)))
  await page.locator('#bowl-pause').click()
  const frozen = await stage.getAttribute('data-bowl-time')
  assert.ok(Number(frozen) >= 1.9)
  await page.waitForTimeout(180)
  assert.equal(await stage.getAttribute('data-bowl-time'), frozen)
  await page.locator('#bowl-replay').click()
  assert.equal(await stage.getAttribute('data-bowl-time'), '0.000')
  await page.keyboard.press('Escape')
  assert.equal(await stage.getAttribute('data-bowl-state'), null)
  assert.equal(await stage.getAttribute('data-apparatus'), 'pool')
  assert.equal(await stage.getAttribute('data-actor-x'), x)
  assert.equal(await stage.getAttribute('data-actor-z'), z)
  await page.locator('#maker-retry').click()
  assert.ok(await page.locator('#bowl-enter').isDisabled())
  assert.deepEqual(errors, [])
  console.log('Built Chromium: private pack accepted, wrong digest/missing pack keep the pool, flop does not unlock, clean dive opens the scene on request, both real WAVs play, and escape/retry restore the practice flow.')
} finally {
  await browser.close()
}
