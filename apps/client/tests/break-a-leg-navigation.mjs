import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { placeGroups } from '../src/placesList.ts'
import { placesCatalog } from '../src/placesTablet.ts'
import { placeOf, spotOf } from '../../../packages/superfamous/town.ts'
import { goTo, tabletAway, tablet, press, openTab } from './page-tools.mjs'
import { until, tileTo } from './city-town.mjs'

const origin = new URL(process.env.HOLODECK_BAL_TEST_ORIGIN ?? 'http://127.0.0.1:5197')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const browser = await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try {
  for (const scenario of (process.env.HOLODECK_BAL_SCENARIO?.split(',') ?? ['city','slime','tablet','quest'])) {
    const context = await browser.newContext({viewport:{width:1280,height:880}})
    await tabletAway(context)
    await context.route('**/*', route => new URL(route.request().url()).origin===origin.origin ? route.continue() : route.abort())
    if(scenario==='quest') await context.addInitScript({content:await readFile(process.env.HOLODECK_IWER_BUNDLE,'utf8')+'\n;new IWER.XRDevice(IWER.metaQuest3).installRuntime({forceInstall:true})'})
    const page = await context.newPage()
    const errors=[];page.on('pageerror',error=>errors.push(error.message))
    await page.goto(new URL('./',origin).href,{timeout:90000})
    const world=page.locator('#world')
    page.on('console',m=>{if(m.type()==='error'&&!m.text().startsWith('Failed to load resource')) console.error(m.text())})
    console.log('Checking',scenario, page.url())
    const choose = page.locator('#start-mode-browser')
    await choose.waitFor({timeout:90000})
    await page.locator('#room-opening').waitFor({state:'hidden',timeout:90000})
    await choose.click()
    const enterDemo=()=>page.waitForURL(url=>url.pathname.endsWith('/plumber.html'),{timeout:45000,waitUntil:'domcontentloaded'}).catch(async error=>{ console.error(page.url(),errors,await world.evaluate(w=>({...w.dataset})));throw error })
    if (scenario==='city') {
      await until(page,'city ready',()=>document.querySelector('#world')?.dataset.zone==='superfamous'&&!!document.querySelector('#world')?.dataset.town)
      await world.focus()
      await page.keyboard.press('p')
      await tileTo(page,'break-a-leg',Math.atan2(.95,20))
      await until(page,'Movement Studio door',()=>document.querySelector('#world')?.dataset.superfamousPlace==='break-a-leg')
      await world.focus()
      await page.keyboard.down('w')
      try { await enterDemo() } finally { await page.keyboard.up('w') }
    } else {
      await until(page,'city ready',()=>document.querySelector('#world')?.dataset.zone==='superfamous')
      if(scenario==='slime') {
        await goTo(page,'slime-city')
        await until(page,'Slime City ready',()=>document.querySelector('#world')?.dataset.zone==='slime-city')
        await page.getByRole('button',{name:'Break a Leg! Movement Studio'}).click()
        await enterDemo()
      } else {
      await tablet(page,true)
      console.log('Tablet visible', await world.getAttribute('data-tablet-tabs'))
      const place=placesCatalog(placeGroups(),0).catalog.tiles.find(({place})=>place.id==='break-a-leg').rect
      if (scenario==='quest') {
        await page.locator('#enter').click()
        await until(page,'VR active',()=>document.querySelector('#world')?.dataset.xrPresentation==='vr')
        const tapXR=rect=>page.locator('#tablet-face').evaluate((face,{x,y,width,height})=>{
          const box=face.getBoundingClientRect()
          const at={button:0,isPrimary:true,pointerId:1,pointerType:'mouse',clientX:box.left+(x+width/2)/768*box.width,clientY:box.top+(y+height/2)/512*box.height}
          for(const type of ['pointerdown','pointerup']) face.dispatchEvent(new PointerEvent(type,at))
        },rect)
        await tapXR(await openTab(page,'places'));await tapXR(place)
        await page.getByRole('button',{name:'Play Break a Leg!'}).waitFor()
        assert.notEqual(await world.getAttribute('data-xr-presentation'),'vr')
        assert.ok(!page.url().includes('plumber.html'))
        await page.getByRole('button',{name:'Play Break a Leg!'}).click()
      } else {
        await press(page,await openTab(page,'places'));
        console.log('Tablet places',await world.getAttribute('data-xr-tablet-page'),JSON.stringify(place));await press(page,place)
      }
      await enterDemo()
      }
    }
    await page.getByRole('heading',{name:'Break a Leg!',exact:true}).waitFor()
    await page.waitForFunction(()=>document.querySelector('#stage')?.dataset.avatar==='debbie',null,{timeout:45000})
    await page.getByRole('button',{name:'Wall-to-Pad'}).click()
    await page.getByRole('button',{name:'Retry course'}).click()
    await page.getByRole('link',{name:'Back to Holodeck'}).click()
    await page.waitForURL(url=>!url.pathname.includes('plumber.html'))
    if(scenario==='city'){
      const {feet}=spotOf(placeOf('break-a-leg'))
      await until(page,'back outside the studio',([x,z])=>{const p=document.querySelector('#world')?.dataset.superfamousAt?.split(',').map(Number);return !!p&&Math.hypot(p[0]-x,p[2]-z)<1},[feet[0],feet[2]])
    } else {
      const zone = scenario==='slime'?'slime-city':'superfamous'
      await until(page,'returned to '+zone,zone=>document.querySelector('#world')?.dataset.zone===zone,zone)
    }
    assert.deepEqual(errors,[])
    console.log('PASS Movement Studio navigation:',scenario)
    await context.close()
  }
} finally { await browser.close() }
