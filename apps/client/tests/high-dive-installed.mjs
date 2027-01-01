import assert from 'node:assert/strict'
import { realpath, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createRoomService } from '../../room-service/service.ts'
import { highDiveAssets } from '../../room-service/high-dive-assets.ts'

const base = new URL('http://127.0.0.1:5317')
const roomPort = 8796
const token = 'rehearsal.fixture0.admintest'
const root = await mkdtemp(join(tmpdir(), 'holodeck-managed-high-dive-'))
const assets = highDiveAssets(await realpath(process.env.HIGH_DIVE_ASSETS_DIR))
const expected = ['midnight', 'meow', 'bowl', 'flick', 'slap']
const delivered = []
const service = createRoomService({
  root, origins: [base.origin],
  identity: { identify: async bearer => bearer === token ? { id: 1, admin: true } : undefined },
  highDiveAssets: async id => {
    const file = await assets(id)
    delivered.push(id)
    return file
  },
})
let browser
try {
  await service.listen(roomPort)
  browser = await chromium.launch({ executablePath: process.env.PLUMBER_CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 700 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(45000)
  await page.addInitScript(token => {
    localStorage.setItem('holodeck:kr-session', token)
    window.highDiveAudio = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer) window.highDiveAudio.push(this.buffer.duration)
      return start.apply(this, args)
    }
  }, token)
  const wait = (key, value) => page.waitForFunction(([k, v]) => document.querySelector('#stage').dataset[k] === v, [key, value])
  await page.goto(new URL('/plumber.html?start=cat-room&course=cat-room-playground&rehearsal=high-dive', base).href)
  await wait('divePhase', 'board')
  console.log('Board ready; waiting for installed files.'); await wait('midnightAssets', 'ready'); console.log('Midnight loaded.')
  await wait('avatar', 'debbie')
  await page.waitForFunction(() => document.querySelector('#bowl-status').textContent.includes('Possums are ready'))
  assert.deepEqual(delivered.sort(), expected.sort())
  await page.locator('#maker-retry').click()
  await wait('stageFeedSubject', 'midnight'); console.log('Midnight is performing on Stage Cam.')
  await page.waitForFunction(() => window.highDiveAudio.some(time => Math.abs(time - .77) < .005))
  await wait('stageFeedSubject', 'debbie')
  await page.getByRole('button', { name: 'Pike dive', exact: true }).click()
  await wait('diveOutcome', 'clean')
  await page.locator('#bowl-enter').click()
  await wait('bowlState', 'active')
  await page.waitForFunction(() => window.highDiveAudio.some(time => time > .84 && time < .89))
  assert.ok(await page.evaluate(() => window.highDiveAudio.some(time => time > .28 && time < .32)))
  await page.keyboard.press('Escape')
  await wait('apparatus', 'pool')
  assert.equal(await page.locator('#stage').getAttribute('data-bowl-state'), null)
  assert.deepEqual(errors, [])
  console.log('Installed assets: real authenticated downloads, Midnight cutaway and meow, player pike, clean dive, live animated bowl and both splashes, and return passed with no file imports.')
} finally {
  await browser?.close()
  await service.close()
  await rm(root, { recursive: true, force: true })
}
