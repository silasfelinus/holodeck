import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { stickTwice } from './stick-twice.mjs'
import { press, openTab, tablet, tabletAway } from './page-tools.mjs'
import { placeGroups } from '../src/placesList.ts'
import { placesLayout, placesPages } from '../src/placesTablet.ts'

const origin=new URL(process.env.HOLODECK_FAMILIAR_ORIGIN??'http://127.0.0.1:5197')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const scenarios=process.env.HOLODECK_FAMILIAR_SCENARIO?[process.env.HOLODECK_FAMILIAR_SCENARIO]:['desktop','quest']
for (const scenario of scenarios){
  const browser=await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
  try{
    const context=await browser.newContext({viewport:{width:1280,height:760}})
    await tabletAway(context)
    await context.route('**/*',r=>new URL(r.request().url()).origin===origin.origin?r.continue():r.abort())
    if(scenario==='quest')await context.addInitScript({content:await readFile(process.env.HOLODECK_IWER_BUNDLE,'utf8')+`
;(() => {
      const device=window.__holodeckTestDevice=new IWER.XRDevice(IWER.metaQuest3)
      device.installRuntime({forceInstall:true})
      const request=navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession=async (...args)=>{
        const session=await request(...args)
        if(args[0]!=='inline')window.__holodeckTestSession=session
        return session
      }
    })()`})
    const page=await context.newPage(),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const see=(field,value)=>page.waitForFunction(([k,v])=>document.querySelector('#world')?.dataset[k]===v,[field,value],{timeout:45000}).catch(async error=>{console.error(field,value,await page.locator('#world').evaluate((node,key)=>node.dataset[key],field),errors);throw error})
    await page.goto(new URL('/?start=cat-room',origin).href,{timeout:90000})
    await see('zone','cat-room-starter')
    await tablet(page,true)
    let tap=rect=>press(page,rect)
    if(scenario==='quest'){
      await page.locator('#enter').click()
      await see('xrPresentation','vr')
      await stickTwice(page)
      await see('xrTool','tablet')
      await tablet(page,true)
      tap=({x,y,width,height})=>page.locator('#tablet-face').evaluate((face,{x,y,width,height})=>{
        const box=face.getBoundingClientRect()
        const event={button:0,isPrimary:true,pointerId:1,pointerType:'mouse',clientX:box.left+(x+width/2)/768*box.width,clientY:box.top+(y+height/2)/512*box.height}
        for(const type of ['pointerdown','pointerup'])face.dispatchEvent(new PointerEvent(type,event))
      },{x,y,width,height})
    }
    const enable={x:32,y:211,width:704,height:62}, control={x:32,y:285,width:704,height:62}
    await tap(await openTab(page,'familiar'))
    await see('xrTabletPage','familiar')
    await see('familiarPortrait','debbie')
    await tap(enable)
    await see('familiar','Following')
    await tap({x:572,y:454,width:164,height:49})
    await see('familiarHeight','24')
    await tap({x:32,y:454,width:165,height:49})
    await see('familiarHeight','18')
    await tap(control)
    await see('familiar','Manual control')
    await tap({x:32,y:373,width:165,height:62})
    await see('familiarMotion','run')
    await tap(control)
    await see('familiar','Following')
    await tap(await openTab(page,'places'))
    const hall=placesLayout(placesPages(placeGroups(false,true))[0].places).find(({place})=>place.id==='hall')
    assert.ok(hall)
    await tap(hall.rect)
    await see('zone','hub')
    await see('familiar','Following')
    await see('familiarMotion','idle')
    await tap(await openTab(page,'familiar'))
    await tap(enable)
    await see('familiar','Off')
    assert.deepEqual(errors,[])
    console.log('PASS Familiar tablet:',scenario)
  }finally{await browser.close()}
}
