import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { stickTwice } from './stick-twice.mjs'
import { FAMILIAR_CARDS } from '../src/familiarTablet.ts'
import { press, openTab, tablet, tabletAway, familiarRoams, familiarSpot } from './page-tools.mjs'
import { POSE_STUDIO_ENTRY, PoseStudio } from '../src/poseStudioTablet.ts'

const origin=new URL(process.env.HOLODECK_FAMILIAR_ORIGIN??'http://127.0.0.1:5197')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const modes=process.env.HOLODECK_FAMILIAR_SCENARIO?[process.env.HOLODECK_FAMILIAR_SCENARIO]:['desktop','quest']
for(const mode of modes){
  const browser=await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
  try{
    const context=await browser.newContext({viewport:{width:1280,height:760}})
    await tabletAway(context)
    await context.route('**/*',r=>new URL(r.request().url()).origin===origin.origin?r.continue():r.abort())
    if(mode==='quest')await context.addInitScript({content:await readFile(process.env.HOLODECK_IWER_BUNDLE,'utf8')+`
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
    page.on('pageerror',e=>errors.push(e.stack??e.message))
    const see=(field,value)=>page.waitForFunction(([k,v])=>document.querySelector('#world')?.dataset[k]===v,[field,value],{timeout:45000})
      .catch(async error=>{console.error(field,value,await page.locator('#world').evaluate(node=>({...node.dataset})),errors);throw error})
    const box=({x,y,w,h})=>({x,y,width:w,height:h})
    const store=()=>page.evaluate(()=>localStorage.getItem('holodeck.familiar.pose-studio.v1'))
    async function enter(){
      await page.goto(new URL('/?start=cat-room',origin).href,{timeout:90000})
      await see('zone','cat-room-starter')
      await tablet(page,true)
      let tap=b=>press(page,b)
      if(mode==='quest'){
        await page.locator('#enter').click()
        await see('xrPresentation','vr')
        await stickTwice(page)
        await see('xrTool','tablet')
        await tablet(page,true)
        tap=({x,y,width,height})=>page.locator('#tablet-face').evaluate((face,{x,y,width,height})=>{
          const b=face.getBoundingClientRect(),e={button:0,isPrimary:true,pointerId:1,pointerType:'mouse',clientX:b.left+(x+width/2)/768*b.width,clientY:b.top+(y+height/2)/512*b.height}
          for(const t of ['pointerdown','pointerup'])face.dispatchEvent(new PointerEvent(t,e))
        },{x,y,width,height})
      }
      await tap(await openTab(page,'familiar'))
      await see('xrTabletPage','familiar')
      await tap(familiarSpot(FAMILIAR_CARDS.debbie))
      await familiarRoams(page)
      await tap(box(POSE_STUDIO_ENTRY))
      await see('xrTabletPage','pose-studio')
      await see('familiarPose','12')
      return tap
    }
    const tap=await enter(), fixture=new PoseStudio({getItem:()=>null,setItem:()=>{}})
    fixture.open()
    const click=async(id,point)=>{
      const b=fixture.view(true).buttons.find(b=>b.id===id)
      assert.ok(b,id)
      const x=point??b.x+b.w/2
      await tap({x:x-2,y:b.y,width:4,height:b.h})
      fixture.press(x,b.y+b.h/2,true)
    }
    await click('capture')
    await click('scrub',214) // 1 second on the four-second timeline
    await click('next-joint');await click('next-joint') // right shoulder
    for(let n=0;n<6;n++)await click('angle:2:1')
    await click('capture')
    await click('scrub',392)
    for(let n=0;n<4;n++)await click('next-joint') // right wrist
    for(let n=0;n<3;n++)await click('angle:1:1')
    await click('capture')
    await click('loop');await click('play')
    await see('familiarMotion','pose')
    await click('play')
    await click('name')
    for(const c of 'WAVE')await click('type:'+c)
    await click('commit')
    const raw=await store(),saved=JSON.parse(raw)
    const clip=saved.sequences[0]
    assert.equal(clip.name,'WAVE')
    assert.equal(clip.loop,true)
    assert.deepEqual(clip.frames.map(f=>f.time),[0,1,2])
    assert.deepEqual(clip.frames[1].pose.RightArm,[0,0,60])
    assert.deepEqual(clip.frames[2].pose.RightHand,[0,30,0])
    await click('cancel')
    await see('xrTabletPage','familiar')
    await see('familiarMotion','idle')
    assert.equal(await store(),raw)
    // Leave the simulated immersive session normally before reloading the app.
    if(mode==='quest')await page.evaluate(()=>window.__holodeckTestSession.end())
    const reopened=await enter()
    await reopened({x:91,y:402,width:341,height:43}) // LOAD WAVE, after reload
    await reopened({x:174,y:346,width:130,height:43}) // preview saved clip
    await see('familiarPose','12')
    await reopened({x:505,y:402,width:231,height:43})
    await see('familiarMotion','idle')
    assert.equal(await store(),raw)
    assert.deepEqual(errors,[])
    console.log('PASS authored, previewed, saved, reopened and discarded a wave on '+mode+' Familiar tablet')
  }finally{await browser.close()}
}
