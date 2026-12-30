import { build, preview } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, realpath, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { glbFixture, publicFixture } from '../../../test/fixtures/public-model.mjs'

const dir = await realpath(await mkdtemp(join(tmpdir(), 'public-model-browser-')))
const drop = join(dir, 'publication'), outDir = join(dir, 'site')
await mkdir(join(drop,'Models'), { recursive: true })
const bytes = glbFixture()
await writeFile(join(drop,'Models','local-triangle.glb'), bytes)
await writeFile(join(drop,'Models','not-published.glb'), bytes)
const ordinary = { id:'ordinary', title:'Ordinary public film', kind:'video', shelf:'Public', visibility:'public', maturity:'general' }
await writeFile(join(drop,'catalog.json'), JSON.stringify({version:1,entries:[publicFixture('local-triangle', bytes), ordinary]}))
process.env.HOLODECK_GUEST_MEDIA_DIR = drop
const marker = '  let mediaBrowserAvailable = false, joining = false'
await build({ build: { outDir }, logLevel: 'error', plugins: [{
  name:'guest-model-fixture-hook', enforce:'pre',
  transform(source, id) {
    if (id.replaceAll('\\','/').endsWith('/src/main.ts')) {
      assert.ok(source.includes(marker))
      return source.replace(marker, '  Object.assign(window, { $guestTest: { guestMedia, guestModel, scene, effects } })\n' + marker)
    }
  },
}] })
const base = 'http://127.0.0.1:5199'
const web = await preview({ build:{outDir}, preview:{port:5199,host:'127.0.0.1',strictPort:true} })
let browser
try {
  browser = await chromium.launch({ channel:'chrome', args:['--disable-background-networking','--use-angle=swiftshader','--enable-unsafe-swiftshader'] })
  for (const mobile of [false, true]) {
    const page = await browser.newPage(mobile ? { viewport:{width:390,height:844}, hasTouch:true, isMobile:true } : { viewport:{width:1200,height:800} })
    const writes = []
    await page.route('**/*', route => {
      const req = route.request()
      if (!['GET','HEAD'].includes(req.method())) writes.push(req.method())
      return req.url().startsWith(base + '/') ? route.continue() : route.abort()
    })
    await page.goto(base)
    await page.waitForFunction(() => window.$guestTest, null, {timeout:90000})
    await page.evaluate(() => { document.getElementById('guest-media-open').click() })
    await page.locator('#guest-media-grid li', {hasText:'Ordinary public film'}).waitFor()
    assert.equal(await page.locator('#guest-media-grid li', {hasText:'Ordinary public film'}).getByRole('button').count(),0)
    const requests = []
    page.on('request', req => { if(req.url().includes('/guest-media/files/')) requests.push(req.headers()) })
    const previewButton = page.getByRole('button',{name:'Preview 3D model'})
    await (mobile ? previewButton.tap() : previewButton.click())
    await page.locator('.guest-local-model').waitFor()
    const state = () => page.evaluate(() => {
      const {guestModel} = window.$guestTest, anchor = guestModel.container?.meshes.find(m => !m.parent)
      return { triangles: guestModel.shown?.triangles, rotation: anchor?.rotationQuaternion?.asArray() ?? anchor?.rotation.asArray(), pickable: guestModel.container?.meshes.some(m => m.isPickable || m.checkCollisions) }
    })
    const before = await state()
    assert.equal(before.triangles,1)
    assert.equal(before.pickable,false)
    const turn = page.getByRole('button',{name:'Rotate preview'})
    await (mobile ? turn.tap() : turn.click())
    assert.notDeepEqual((await state()).rotation,before.rotation)
    const close = page.getByRole('button',{name:'Close preview'})
    await (mobile ? close.tap() : close.click())
    assert.equal((await state()).triangles,undefined)
    assert.equal(requests.length,1)
    assert.equal(requests[0].authorization,undefined)
    const tablet = await page.evaluate(async () => {
      const { guestMedia, effects } = window.$guestTest
      let tiles = guestMedia.tiles()
      tiles.at(0).open()
      tiles = guestMedia.tiles()
      const tile = [...Array(tiles.total)].map((_,i) => tiles.at(i)).find(row => row?.label === 'local-triangle')
      tile.open()
      const before = guestMedia.tabletSnapshot().model?.localPreview
      guestMedia.tabletActivate('lib-model-place')
      const localBefore = effects.resolved().intensity
      effects.change({ intensity: localBefore === .2 ? .4 : .2 })
      return { before, localEffects: effects.resolved().intensity !== localBefore }
    })
    await page.waitForFunction(() => window.$guestTest.guestMedia.modelOpen)
    await page.evaluate(() => window.$guestTest.guestMedia.tabletActivate('lib-model-remove'))
    assert.equal((await state()).triangles,undefined)
    assert.equal(tablet.before,true)
    assert.equal(tablet.localEffects,true)
    assert.equal((await page.request.get(base + '/guest-media/files/not-published')).status(),404)
    assert.equal((await page.request.get(base + '/guest-media/files/ordinary')).status(),404)
    assert.deepEqual(writes,[])
    await page.close()
  }
  console.log('PASS actual desktop and touch Public Media GLB preview/rotate/close, tablet actions, guest effects, and no writes')
} finally {
  await browser?.close()
  await new Promise((resolve,reject) => web.httpServer.close(error => error ? reject(error) : resolve()))
}
