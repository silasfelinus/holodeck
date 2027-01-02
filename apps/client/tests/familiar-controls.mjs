import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { stickTwice } from './stick-twice.mjs'
import { FAMILIAR_CARDS, FAMILIAR_SPOTS } from '../src/familiarTablet.ts'
import { press, openTab, tablet, tabletAway, familiarRoams, familiarSpot, goTo } from './page-tools.mjs'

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
    const see=(field,value,timeout=45000)=>page.waitForFunction(([k,v])=>document.querySelector('#world')?.dataset[k]===v,[field,value],{timeout}).catch(async error=>{console.error(field,value,await page.locator('#world').evaluate((node,key)=>node.dataset[key],field),errors);throw error})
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
    const spot=name=>familiarSpot(FAMILIAR_SPOTS[name])
    await tap(await openTab(page,'familiar'))
    await see('xrTabletPage','familiar')
    await see('familiarPortrait','debbie')
    await tap(familiarSpot(FAMILIAR_CARDS.debbie))
    await familiarRoams(page)
    await tap(spot('larger'))
    await see('familiarHeight','24')
    await tap(spot('smaller'))
    await see('familiarHeight','18')
    // Left alone she walks somewhere by herself, and does more than one thing. She may sit or dance for
    // half a minute first, and a headset drawn without a graphics card runs in slow motion besides.
    const patient=scenario==='quest'?240000:90000
    await see('familiarMotion','run',patient)
    await page.waitForFunction(most=>{const done=window.__familiarDone??=new Set();done.add(document.querySelector('#world').dataset.familiarDoing);return done.size>=most},scenario==='quest'?2:5,{timeout:patient})
    await tap(spot('call'))
    await see('familiar','Greeting',patient)
    if(scenario==='quest'){await page.evaluate(()=>{const q=window.__holodeckTestDevice.quaternion,a=-.45;q.set(Math.sin(a),0,0,Math.cos(a))});await page.waitForTimeout(3000);const b=(await page.screenshot({type:'jpeg',quality:60})).toString('base64');for(let i=0;i*3000<b.length;i++)console.log('SHOT','headset',i,b.slice(i*3000,i*3000+3000));await page.evaluate(()=>window.__holodeckTestDevice.quaternion.set(0,0,0,1))}
    await tap(spot('control'))
    await see('familiar','Manual control')
    await tap(spot('left'))
    await see('familiarMotion','run')
    await tap(spot('control'))
    await familiarRoams(page)
    await goTo(page,'hall')
    await see('zone','hub')
    await familiarRoams(page)
    await tap(await openTab(page,'familiar'))
    await tap(spot('home'))
    await see('familiar','Off')
    assert.deepEqual(errors,[])
    console.log('PASS Familiar tablet:',scenario)
  }finally{await browser.close()}
}
