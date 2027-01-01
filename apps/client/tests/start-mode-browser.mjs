import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { tabletAway } from './page-tools.mjs'

const url = new URL(process.env.HOLODECK_MODE_TEST_ORIGIN ?? 'http://127.0.0.1:5198')
assert.ok(['127.0.0.1','localhost'].includes(url.hostname))
const iwer = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
const cases = {
  desktop: { width: 1080, height: 720, flat: 'Desktop' },
  phone: { width: 390, height: 844, flat: 'Mobile', touch: true },
  tablet: { width: 820, height: 980, flat: 'Tablet', touch: true },
  quest: { width: 1024, height: 720, flat: 'Desktop', xr: ['immersive-ar','immersive-vr'], pick: 'ar' },
  vr: { width: 1024, height: 720, flat: 'Desktop', xr: ['immersive-vr'], pick: 'vr' },
}
for (const name of (process.env.HOLODECK_MODE_SCENARIO ?? Object.keys(cases).join(',')).split(',')) {
  const spec = cases[name]
  assert.ok(spec, name)
  const browser = await chromium.launch({ executablePath:process.env.HOLODECK_TEST_CHROMIUM,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader'] })
  try {
    const context = await browser.newContext({
      viewport:{width:spec.width,height:spec.height}, isMobile:!!spec.touch, hasTouch:!!spec.touch,
    })
    await tabletAway(context)
    await context.route('**/*', route => new URL(route.request().url()).origin===url.origin ? route.continue() : route.abort())
    if (spec.xr) await context.addInitScript({content:iwer+';('+((modes)=>{
      const device = new IWER.XRDevice({...IWER.metaQuest3,supportedSessionModes:['inline',...modes]})
      device.installRuntime({forceInstall:true})
      const request=navigator.xr.requestSession.bind(navigator.xr)
      window.immersiveRequests=[]
      navigator.xr.requestSession = async (mode,opts) => {
        if (mode!=='inline') window.immersiveRequests.push(mode)
        return await request(mode,opts)
      }
    }).toString()+')('+JSON.stringify(spec.xr)+')'})
    const page=await context.newPage()
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.goto(new URL('/?start=hall',url).href,{timeout:90000})
    const view=page.locator('#start-mode')
    await view.waitFor({timeout:90000})
    await page.locator('#room-opening').waitFor({state:'hidden',timeout:90000})
    assert.equal(await view.locator('#start-mode-browser').textContent(),spec.flat)
    for(const mode of ['ar','vr']){
      const btn=view.locator('#start-mode-'+mode)
      if(spec.xr?.includes('immersive-'+mode)) await btn.waitFor()
      else assert.equal(await btn.isVisible(),false,mode)
    }
    if(spec.pick){
      assert.deepEqual(await page.evaluate(()=>window.immersiveRequests),[])
      await view.locator('#start-mode-'+spec.pick).click()
      await page.waitForFunction(mode=>document.querySelector('#world')?.dataset.xrPresentation===mode,spec.pick,{timeout:45000})
      assert.deepEqual(await page.evaluate(()=>window.immersiveRequests),['immersive-'+spec.pick])
    }else{
      await view.locator('#start-mode-browser').click()
    }
    assert.equal(await view.isVisible(),false)
    assert.equal(new URL(page.url()).searchParams.get('start'),'hall')
    assert.deepEqual(errors,[])
    console.log('PASS Holodeck start mode:',name)
  } finally { await browser.close() }
}
