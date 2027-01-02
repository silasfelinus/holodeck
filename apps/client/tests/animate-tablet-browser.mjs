import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { AR_BUTTON } from '../src/arControl.ts'
import { TabletAnimation } from '../src/animateTablet.ts'
import { FAMILIAR_CARDS } from '../src/familiarTablet.ts'
import { openTab, press, tablet, tabletAway, familiarRoams, familiarSpot } from './page-tools.mjs'
import { stickTwice } from './stick-twice.mjs'

const origin=new URL(process.env.HOLODECK_ANIMATE_ORIGIN??'http://127.0.0.1:5226')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const modes=process.env.HOLODECK_ANIMATE_MODE?[process.env.HOLODECK_ANIMATE_MODE]:['desktop','vr','ar']
const cards=new TabletAnimation();cards.select('actor')
const box=id=>{const b=cards.buttons(true).find(x=>x.id===id);assert.ok(b,id);return {x:b.x,y:b.y,width:b.w,height:b.h}}
for(const mode of modes){
  const browser=await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
  try{
    const context=await browser.newContext({viewport:{width:820,height:520}})
    await tabletAway(context)
    await context.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin!==origin.origin)return route.abort()
      if(/^\/(api|images|holodeck\/sets)\//.test(url.pathname))return route.fulfill({status:404,body:''})
      return route.continue()
    })
    if(mode!=='desktop')await context.addInitScript({content: await readFile(process.env.HOLODECK_IWER_BUNDLE,'utf8')+`
      ;(() => {
        const device=window.__holodeckTestDevice=new IWER.XRDevice(IWER.metaQuest3)
        device.installRuntime({forceInstall:true})
        const request=navigator.xr.requestSession.bind(navigator.xr)
        navigator.xr.requestSession=async (...args)=>{
          const session=await request(...args)
          if(args[0]!=='inline')window.__holodeckTestSession=session
          return session
        }
      })()
    `})
    const page=await context.newPage(),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(60000)
    const see=(key,value)=>page.waitForFunction(([k,v])=>(document.querySelector('#world').dataset[k]??null)===v,[key,value],{timeout:65000}).catch(async cause=>{
      console.log(mode,key,value,await page.locator('#world').evaluate(node=>({page:node.dataset.xrTabletPage,step:node.dataset.familiarMotion,status:node.dataset.familiar,frame:node.dataset.familiarAnimateFrame,clip:node.dataset.familiarAnimateClip})))
      throw cause
    })
    await page.goto(new URL('/?start=cat-room',origin).href,{timeout:90000})
    await see('zone','cat-room-starter')
    await tablet(page,true)
    let tap=rect=>press(page,rect)
    if(mode==='ar'){
      await see('tabletAr','ready')
      await press(page,AR_BUTTON)
      await see('tabletAr','active')
      await see('xrTool','tablet')
    }else if(mode==='vr'){
      await page.locator('#enter').click()
      await see('xrPresentation','vr')
      await stickTwice(page)
      await see('xrTool','tablet')
    }
    if(mode!=='desktop')tap=rect=>page.locator('#tablet-face').evaluate((face,{x,y,width,height})=>{
      const b=face.getBoundingClientRect(),e={button:0,isPrimary:true,pointerId:1,pointerType:'mouse',clientX:b.left+(x+width/2)/768*b.width,clientY:b.top+(y+height/2)/512*b.height}
      for(const type of ['pointerdown','pointerup'])face.dispatchEvent(new PointerEvent(type,e))
    },rect)
    const open=async id=>{await tap(await openTab(page,id));await see('xrTabletPage',id)}
    await open('animate')
    await tap(box('preview'))
    await see('familiarAnimateClip',null)
    await open('familiar')
    await tap(familiarSpot(FAMILIAR_CARDS.debbie))
    await familiarRoams(page)
    await open('animate')
    await tap(box('actor'))
    await tap(box('Walk'))
    await tap(box('preview'))
    await see('familiarAnimateClip','Walk')
    const first=await page.locator('#world').getAttribute('data-familiar-animate-frame')
    await page.waitForFunction(a=>{const b=document.querySelector('#world').dataset.familiarAnimateFrame;return !!b&&b!==a},first)
    await see('familiarAnimateClip',null)
    await tap(box('Idle'))
    await tap(box('play'))
    await see('familiarAnimateClip','Idle')
    await tap(box('stop'))
    await see('familiarAnimateClip',null)
    await tap(box('play'))
    await see('familiarAnimateClip','Idle')
    await open('powers')
    await see('familiarAnimateClip',null)
    await open('animate')
    await tap(box('actor'))
    await tap(box('pose'))
    await see('xrTabletPage','pose-studio')
    await see('familiarMotion','pose')
    await tap({x:32,y:155,width:112,height:43})
    await see('xrTabletPage','familiar')
    await open('animate')
    await tap(box('actor'))
    await tap(box('play'))
    await see('familiarAnimateClip','Idle')
    if(mode==='desktop')await tablet(page,false)
    else await page.evaluate(()=>{void window.__holodeckTestSession.end()})
    await see('familiarAnimateClip',null)
    await page.locator('#kr-sign-out').evaluate(node=>node.click())
    await see('familiar','Off')
    assert.deepEqual(errors,[])
    console.log('PASS Animate: real pinned clips advanced/stopped, safe cleanup and existing Pose Studio handoff ('+mode+')')
  }finally{await browser.close()}
}
