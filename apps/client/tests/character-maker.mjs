import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { build, preview } from 'vite'
import { chromium } from 'playwright'
import { openTab, pageOf, tablet, tabsOf } from './page-tools.mjs'
import { stickTwice } from './stick-twice.mjs'
import { TAB_X, tabWidth } from '../src/toolkitState.ts'
import { AVATAR_PRESETS, BROWSER_AVATAR_KEY } from '../src/avatarWardrobe.ts'

const outDir = await mkdtemp(join(tmpdir(), 'character-maker-browser-'))
const base = 'http://127.0.0.1:5201'
await build({ build: { outDir }, logLevel: 'error' })
const web = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 5201, strictPort: true } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking','--use-angle=swiftshader','--enable-unsafe-swiftshader'] })
  const prepare = async context => {
    await context.route('**/*', route => route.request().url().startsWith(base + '/') ? route.continue() : route.abort())
    await context.addInitScript(() => {
      window.__makerLabels = new Set()
      for (const klass of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) if (klass) {
        const original = klass.prototype.fillText
        klass.prototype.fillText = function (value, ...args) {
          if (['Character','Maker','Your look · this browser only','Head & face · You','Your Kind Robots look'].includes(value)) window.__makerLabels.add(value)
          return original.call(this, value, ...args)
        }
      }
    })
  }
  for (const mobile of [false,true]) {
    const context = await browser.newContext(mobile ? { viewport:{width:390,height:844}, isMobile:true, hasTouch:true } : { viewport:{width:1280,height:800} })
    await prepare(context)
    const page = await context.newPage()
    await page.goto(base)
    await page.waitForFunction(() => document.querySelector('#world')?.dataset.tabletTabs?.includes('avatar-wardrobe'), null, { timeout: 90000 })
    await tablet(page,true)
    const press = async ({x,y,width=0,height=0}) => {
      const face = page.locator('#tablet-face'), box = await face.boundingBox()
      const position = { x: (x + width/2) / 768 * box.width, y: (y + height/2) / 512 * box.height }
      await (mobile ? face.tap({position}) : face.click({position}))
    }
    const maker = async () => {
      assert.ok((await tabsOf(page)).includes('avatar-wardrobe'))
      await press(await openTab(page,'avatar-wardrobe'))
      assert.equal(await pageOf(page),'avatar-wardrobe')
      await page.waitForFunction(() => ['Character','Maker','Your look · this browser only'].every(label => window.__makerLabels.has(label)))
    }
    await maker()
    const graphics = () => page.locator('#tablet-face').evaluate(canvas => {
      const c = canvas.getContext('2d')
      if (!c) return ''
      const pix = c.getImageData(77,204,174,137).data
      return pix.reduce((checksum, byte) => (Math.imul(checksum, 33) + byte) | 0, 5381)
    })
    const picture = await graphics()
    await press({x:160,y:417})
    await press({x:160,y:417})
    assert.notEqual(await graphics(), picture)
    await press({x:591,y:430})
    const saved = async () => JSON.parse(await page.evaluate(key => localStorage.getItem(key),BROWSER_AVATAR_KEY) ?? 'null')
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key) ?? 'null')?.revision === 1, BROWSER_AVATAR_KEY)
    assert.equal((await saved()).appearance.outfit,AVATAR_PRESETS[1].appearance.outfit)
    await press({x:651,y:484})
    assert.equal(await pageOf(page),'avatar-head')
    await press(await openTab(page,'comfort'))
    await press({x:553,y:424})
    assert.equal(await pageOf(page),'looks')
    await press({x:560,y:471})
    assert.equal(await pageOf(page),'sky')
    await page.reload()
    await page.waitForFunction(() => document.querySelector('#world')?.dataset.tabletTabs?.includes('avatar-wardrobe'))
    await tablet(page,true)
    await maker()
    assert.equal((await saved()).appearance.outfit,AVATAR_PRESETS[1].appearance.outfit)
    await context.close()
    console.log('PASS',mobile ? 'touch phone' : 'desktop', 'Character Maker tab, visible preview changes, explicit guest save/reload, and Settings / Looks')
  }

  if (!process.env.HOLODECK_IWER_BUNDLE) throw Error('Set the optional test-only IWER bundle to exercise Quest tablet input')
  const xr = await browser.newContext({viewport:{width:1280,height:730}})
  await prepare(xr)
  const bundle = await readFile(process.env.HOLODECK_IWER_BUNDLE,'utf8')
  await xr.addInitScript({content: bundle + `
    ;(() => {
      const d = new IWER.XRDevice(IWER.metaQuest2); d.stereoEnabled = true; d.installRuntime({forceInstall:true});
      window.__holodeckTestDevice = d;
      const request = navigator.xr.requestSession.bind(navigator.xr);
      navigator.xr.requestSession = async (...args) => {
        const session = await request(...args);
        if (args[0] === 'immersive-vr') window.__holodeckTestSession = session;
        return session;
      };
    })()
  `})
  const page = await xr.newPage()
  await page.goto(base)
  await page.waitForFunction(() => window.__holodeckTestDevice && document.querySelector('#enter')?.textContent === 'Enter VR', null, {timeout:90000})
  await page.locator('#enter').click()
  await page.waitForFunction(() => window.__holodeckTestSession)
  assert.equal(await stickTwice(page),'left')
  const tabs = await tabsOf(page), wide = tabWidth(tabs.length)
  const targetX = TAB_X(tabs.indexOf('avatar-wardrobe'),tabs.length)
  const key = [targetX,85,wide].join()
  const focus = () => page.locator('#world').getAttribute('data-xr-tablet-focus')
  const input = (action, x = 0, y = 0) => page.evaluate(async ([action,x,y]) => {
    const hand = window.__holodeckTestDevice.controllers.left, session = window.__holodeckTestSession
    const frame = () => new Promise(resolve => session.requestAnimationFrame(resolve))
    if (action === 'stick') hand.updateAxes('thumbstick',x,y)
    else hand.updateButtonValue('trigger',1)
    await frame()
    if (action === 'stick') hand.updateAxes('thumbstick',0,0)
    else hand.updateButtonValue('trigger',0)
    for (let i=0;i<3;i++) await frame()
  }, [action,x,y])
  await input('stick',0,1)
  for (let i=0;i<6 && !(await focus()).endsWith(',85,'+wide);i++) await input('stick',0,-1)
  for (let i=0;i<tabs.length && await focus()!==key;i++) {
    const x = Number((await focus()).split(',')[0])
    await input('stick',Math.sign(targetX-x),0)
  }
  assert.equal(await focus(),key,'maker is a reachable physical headset tablet tab')
  await input('trigger')
  assert.equal(await pageOf(page),'avatar-wardrobe')
  await page.waitForFunction(() => window.__makerLabels.has('Your look · this browser only'))
  await page.evaluate(() => window.__holodeckTestSession.end())
  await xr.close()
  console.log('PASS emulated Quest 2 actual left-stick and trigger open the Character Maker with visible own-avatar page')
} finally {
  await browser?.close()
  await new Promise((resolve,reject) => web.httpServer.close(error => error ? reject(error) : resolve()))
}
