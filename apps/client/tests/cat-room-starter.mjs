import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { tabletAway } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_CAT_TEST_ORIGIN ?? 'http://127.0.0.1:5196')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const scenarios = process.env.HOLODECK_CAT_SCENARIO ? [process.env.HOLODECK_CAT_SCENARIO] : ['desktop','mobile','quest']
for (const scenario of scenarios) {
  const browser = await chromium.launch({ executablePath: process.env.HOLODECK_TEST_CHROMIUM,
    args: ['--enable-unsafe-swiftshader','--use-angle=swiftshader'] })
  try {
    const mobile = scenario === 'mobile'
    const context = await browser.newContext({ viewport: mobile ? { width:390,height:844 } : { width:1120,height:720 }, isMobile:mobile, hasTouch:mobile })
    await tabletAway(context)
    await context.route('**/*', route => new URL(route.request().url()).origin === origin.origin ? route.continue() : route.abort())
    if (scenario === 'quest') await context.addInitScript({ content: await readFile(process.env.HOLODECK_IWER_BUNDLE,'utf8') + '\nnew IWER.XRDevice(IWER.metaQuest3).installRuntime({forceInstall:true})' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const zone = value => page.waitForFunction(z => document.querySelector('#world')?.dataset.zone===z, value, { timeout:45000 })
    const clip = value => page.waitForFunction(c => document.querySelector('#world')?.dataset.catResident===c, value, { timeout:45000 })
    await page.goto(new URL('/?start=cat-room', origin).href, {timeout:90000})
    await zone('cat-room-starter').catch(async error => { console.error(scenario, errors, await page.locator('#world').getAttribute('data-zone')); throw error })
    assert.equal(await page.locator('#room-title').textContent(), 'Cat Room')
    await clip('Idle')
    await clip('Walk')
    if (process.env.HOLODECK_CAT_SCREENSHOT && scenario === 'desktop') await page.screenshot({ path:process.env.HOLODECK_CAT_SCREENSHOT })
    if (scenario === 'quest') {
      await page.locator('#enter').click()
      await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrPresentation==='vr', null, { timeout:35000 })
      await zone('cat-room-starter').catch(async error => { console.error(scenario, errors, await page.locator('#world').getAttribute('data-zone')); throw error })
      await clip('Walk')
    } else {
      await page.locator('#go-back').click({force:true})
      await zone('superfamous')
      assert.equal(await page.locator('#world').getAttribute('data-cat-resident'), null)
    }
    assert.deepEqual(errors, [])
    console.log('PASS cat-room starter:',scenario)
    await context.close()
  } finally { await browser.close() }
}
